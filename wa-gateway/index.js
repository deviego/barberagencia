import express from "express";
import QRCode from "qrcode";
import pino from "pino";
import cron from "node-cron";
import PDFDocument from "pdfkit";
import { timingSafeEqual } from "crypto";
import { createClient } from "@supabase/supabase-js";
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  jidNormalizedUser,
} from "@whiskeysockets/baileys";
import { makeSupabaseAuthState } from "./auth-state.js";
import { paceDecision, PACED_MAX_WAIT_MS } from "./pace.js";

/** Compara strings em tempo constante (mitiga timing attack). */
function safeEqual(a, b) {
  if (!a || !b) return false;
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

const PORT = process.env.PORT || 8080;
const TOKEN = process.env.WA_SERVICE_TOKEN;
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

// Relatório mensal (automação): consome o app, gera PDF e envia no WhatsApp.
const REPORT = {
  appUrl: (process.env.APP_REPORT_URL || "").replace(/\/$/, ""), // ex.: https://www.barberagencia.com
  token: process.env.REPORT_TOKEN || "",
  senderSession: process.env.REPORT_SENDER_SESSION || "", // tenant_id da sessão remetente (Barber Agência)
  recipients: (process.env.REPORT_RECIPIENTS || "").split(",").map((s) => s.trim()).filter(Boolean),
};

if (!TOKEN || !SUPABASE_URL || !SERVICE_KEY) {
  console.error("Faltam envs: WA_SERVICE_TOKEN, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const log = pino({ level: process.env.LOG_LEVEL || "info" });

// Rede/Baileys geram rejeições/erros esporádicos. No Node 22 isso encerra o processo
// (crash-loop no Render). Mantemos o gateway VIVO e logamos — o estado vive no Supabase,
// então watchdogs/re-hidratação recuperam a sessão sem derrubar o serviço.
process.on("unhandledRejection", (e) => log.error({ err: e?.message ?? String(e) }, "unhandledRejection"));
process.on("uncaughtException", (e) => log.error({ err: e?.message ?? String(e) }, "uncaughtException"));
const supabase = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
const app = express();
app.use(express.json({ limit: "5mb" })); // relatórios podem ser grandes; evita 100kb default

/** sessions: tenantId -> { sock, status, qr, number, attempts, connectingSince, starting } */
const sessions = new Map();

// Cache das mensagens (por id) para responder aos "retry receipts" do WhatsApp.
// Sem getMessage + este cache, o app do PRÓPRIO remetente pode ficar preso em
// "Aguardando esta mensagem" (não decifra a cópia que o WhatsApp manda aos seus
// outros aparelhos). Ao receber um retry, o Baileys chama getMessage e reenvia.
const msgCache = new Map();
const MSG_CACHE_MAX = 3000;
function cacheMsg(id, message) {
  if (!id || !message) return;
  msgCache.set(id, message);
  if (msgCache.size > MSG_CACHE_MAX) {
    const oldest = msgCache.keys().next().value;
    msgCache.delete(oldest);
  }
}

const MAX_ATTEMPTS = 8; // reconexões seguidas antes de desistir (até novo /connect ou watchdog)
const CONNECTING_TIMEOUT_MS = 60_000; // preso em "connecting" além disso → reinicia
const WATCHDOG_MS = 3 * 60_000; // varredura periódica de auto-cura
let waVersion; // versão web do WhatsApp (fetchLatestBaileysVersion)

function toWhatsPhone(phone) {
  let n = String(phone).replace(/\D/g, "");
  if (n.length <= 11) n = `55${n}`;
  return n;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const backoffMs = (attempts) => Math.min(30_000, 2000 * 2 ** Math.max(0, attempts - 1));

/**
 * Apaga as credenciais salvas (creds + keys, a linha inteira de wa_sessions) do tenant.
 * Atenção: o builder do supabase-js é "thenable", não Promise — NÃO tem .catch(). Chamar
 * .catch() nele lança TypeError ANTES da query rodar, e o DELETE nunca acontecia.
 * Nunca lança: devolve true se apagou.
 */
async function clearSavedSession(tenantId, auth) {
  try { auth?.dispose?.(); } catch {}
  try {
    const { error } = await supabase.from("wa_sessions").delete().eq("tenant_id", tenantId);
    if (error) {
      log.warn({ tenant: tenantId, err: error.message }, "falha ao apagar a sessão salva");
      return false;
    }
    return true;
  } catch (e) {
    log.warn({ tenant: tenantId, err: e?.message }, "falha ao apagar a sessão salva");
    return false;
  }
}

// Falha no LOGIN com credenciais já registradas (antes de abrir a conexão): o WhatsApp recusou a
// sessão salva (aparelho desconectado no celular, sessão expirada/corrompida). Reconectar com as
// mesmas credenciais só repete o erro em loop e o QR nunca aparece.
const INVALID_SESSION_CODES = new Set([
  DisconnectReason.loggedOut, // 401
  DisconnectReason.forbidden, // 403
  DisconnectReason.badSession, // 500
  DisconnectReason.multideviceMismatch, // 411
]);
function isInvalidSavedSession(lastDisconnect, { opened, hadCreds }) {
  if (opened || !hadCreds) return false;
  const err = lastDisconnect?.error;
  const code = err?.output?.statusCode;
  // "Connection Failure" = nó <failure> do servidor (recusa explícita, não queda de rede).
  return err?.message === "Connection Failure" || INVALID_SESSION_CODES.has(code);
}

async function startSession(tenantId, prev, force = false) {
  const existing = sessions.get(tenantId);
  // Single-flight: uma sessão já iniciando impede abrir outra em paralelo.
  // Dois sockets no mesmo tenant disputam as MESMAS chaves Signal no banco e as
  // corrompem → o WhatsApp do destinatário não decifra ("Aguardando a mensagem").
  if (existing?.starting) return existing;
  // Sem force: se já há socket vivo, reutiliza (não reinicia à toa). Os caminhos que
  // QUEREM reiniciar (close/watchdog) passam force=true e caem fora deste atalho.
  if (!force && existing?.sock && (existing.status === "connecting" || existing.status === "qr" || existing.status === "connected")) {
    return existing;
  }

  // Trava SÍNCRONA antes de qualquer await (fecha a janela de corrida entre os
  // vários caminhos que chamam startSession: reconexão, watchdogs, /status, /send).
  const lock = {
    sock: null,
    status: existing?.status === "connected" ? "connecting" : (existing?.status ?? "connecting"),
    qr: null,
    number: prev?.number ?? existing?.number ?? null,
    attempts: (prev?.attempts ?? existing?.attempts ?? 0) + 1,
    connectingSince: Date.now(),
    starting: true,
  };
  sessions.set(tenantId, lock);

  // Encerra qualquer socket anterior para nunca deixar dois vivos ao mesmo tempo.
  try { prev?.sock?.end?.(undefined); } catch {}
  try { if (existing?.sock && existing.sock !== prev?.sock) existing.sock.end?.(undefined); } catch {}
  await sleep(300); // deixa a persistência pendente do socket antigo assentar antes de recarregar as chaves

  const { state, saveCreds, dispose: disposeAuth } = await makeSupabaseAuthState(supabase, tenantId);
  // Havia sessão pareada salva ao iniciar? Mesma regra do Baileys para tentar login: creds.me.
  // (creds.registered só vira true no pareamento por código; no pareamento por QR fica false.)
  const hadCreds = Boolean(state.creds?.me?.id);
  const sock = makeWASocket({
    version: waVersion,
    auth: state,
    browser: ["Barber Agencia", "Chrome", "1.0"],
    logger: log.child({ tenant: tenantId }),
    syncFullHistory: false,
    markOnlineOnConnect: false,
    connectTimeoutMs: 60_000,
    keepAliveIntervalMs: 15_000,
    retryRequestDelayMs: 2000,
    // Responde aos retries (evita "Aguardando esta mensagem" no app do remetente).
    getMessage: async (key) => msgCache.get(key?.id) || undefined,
  });
  const s = {
    sock,
    status: "connecting",
    qr: null,
    number: lock.number,
    attempts: lock.attempts,
    connectingSince: Date.now(),
    starting: false,
    // "Conectar pelo número" (mesmo celular): se pairPhone estiver setado, pedimos
    // um código de pareamento em vez de QR.
    pairPhone: prev?.pairPhone ?? existing?.pairPhone ?? null,
    pairingCode: null,
    opened: false, // este socket chegou a abrir (login aceito)?
    disposeAuth,
  };
  sessions.set(tenantId, s);

  sock.ev.on("creds.update", saveCreds);
  // Guarda toda mensagem (enviada/recebida) para poder reenviar em caso de retry.
  sock.ev.on("messages.upsert", ({ messages }) => {
    for (const m of messages ?? []) {
      if (m?.key?.id && m.message) cacheMsg(m.key.id, m.message);
    }
  });
  sock.ev.on("connection.update", async (u) => {
    const { connection, lastDisconnect, qr } = u;
    if (qr) {
      // Modo "conectar pelo número" (barbearia com um só celular): pede o código de
      // pareamento de 8 dígitos em vez do QR — o dono digita no próprio WhatsApp.
      if (s.pairPhone && !s.pairingCode && !sock.authState?.creds?.registered) {
        try {
          const code = await sock.requestPairingCode(s.pairPhone);
          s.pairingCode = code;
          s.status = "pairing";
          s.qr = null;
          s.connectingSince = Date.now();
          log.info({ tenant: tenantId }, "código de pareamento gerado");
        } catch (e) {
          log.warn({ err: e?.message }, "requestPairingCode falhou — caindo para QR");
          s.status = "qr";
          s.qr = await QRCode.toDataURL(qr);
          s.connectingSince = Date.now();
        }
      } else {
        s.status = "qr";
        s.qr = await QRCode.toDataURL(qr);
        s.connectingSince = Date.now(); // aguardando o scan
      }
    }
    if (connection === "open") {
      s.opened = true;
      s.status = "connected";
      s.qr = null;
      s.pairingCode = null;
      s.pairPhone = null;
      s.attempts = 0;
      s.number = phoneFromUser(sock.user) ?? s.number;
      try {
        await supabase
          .from("wa_sessions")
          .update({ number: s.number, updated_at: new Date().toISOString() })
          .eq("tenant_id", tenantId);
      } catch {}
      log.info({ tenant: tenantId, number: s.number }, "conectado");
    }
    if (connection === "close") {
      const code = lastDisconnect?.error?.output?.statusCode;
      const cur = sessions.get(tenantId);
      // Só age se ainda for esta sessão (evita corrida com um restart mais novo).
      if (cur && cur.sock !== sock) return;

      if (isInvalidSavedSession(lastDisconnect, { opened: s.opened, hadCreds })) {
        // Credenciais salvas recusadas no login: apaga creds + keys e começa do zero (QR novo).
        // O socket novo nasce sem credencial registrada, então não volta a cair aqui (sem loop).
        sessions.set(tenantId, { ...s, sock: null, status: "connecting", qr: null });
        if (!(await clearSavedSession(tenantId, s.disposeAuth))) {
          // Sem conseguir apagar, religar recarregaria as mesmas credenciais mortas: para aqui.
          sessions.set(tenantId, { ...s, sock: null, status: "disconnected", qr: null });
          return;
        }
        log.warn({ tenant: tenantId, code }, "sessão salva recusada no login — apagada, gerando QR novo");
        startSession(tenantId, { attempts: s.attempts }, true).catch((e) => log.error(e, "falha ao gerar QR novo"));
        return;
      }
      if (code === DisconnectReason.loggedOut) {
        sessions.set(tenantId, { ...s, sock: null, status: "disconnected", qr: null });
        await clearSavedSession(tenantId, s.disposeAuth);
        log.warn({ tenant: tenantId }, "logout — sessão removida (precisa novo QR)");
        return;
      }
      if (code === DisconnectReason.connectionReplaced) {
        // Outra conexão assumiu (ex.: mesmo número em 2 lugares). Não brigar.
        sessions.set(tenantId, { ...s, sock: null, status: "disconnected", qr: null });
        log.warn({ tenant: tenantId }, "conexão substituída — parando (número em uso em outro lugar?)");
        return;
      }
      if (s.attempts >= MAX_ATTEMPTS) {
        sessions.set(tenantId, { ...s, sock: null, status: "disconnected", qr: null });
        log.error({ tenant: tenantId, code }, "máx. tentativas — desistindo até novo connect/watchdog");
        return;
      }
      const wait = code === DisconnectReason.restartRequired ? 0 : backoffMs(s.attempts);
      log.warn({ tenant: tenantId, code, wait }, "conexão caiu — reconectando");
      await sleep(wait);
      startSession(tenantId, s, true).catch((e) => log.error(e, "falha ao reconectar"));
    }
  });

  return s;
}

async function ensureSession(tenantId) {
  const s = sessions.get(tenantId);
  if (s && (s.status === "connected" || s.status === "connecting" || s.status === "qr") && s.sock) return s;
  return startSession(tenantId, s);
}

// Aguarda a sessão conectar (usado no /send).
async function waitConnected(tenantId, timeoutMs = 15_000) {
  const step = 400;
  for (let waited = 0; waited < timeoutMs; waited += step) {
    const s = sessions.get(tenantId);
    if (s?.status === "connected") return s;
    if (s?.status === "disconnected") return s; // não adianta esperar (logout/replaced)
    await sleep(step);
  }
  return sessions.get(tenantId);
}

// --- Re-hidratação no boot: religa todas as sessões salvas ---
/** Número de telefone da sessão. No Baileys 7 `user.id` pode ser um LID (`@lid`). */
function phoneFromUser(user) {
  if (!user) return null;
  const candidates = [user.phoneNumber, user.id];
  for (const raw of candidates) {
    if (!raw) continue;
    const value = String(raw);
    if (value.includes("@lid")) continue;
    const digits = value.split(":")[0].split("@")[0].replace(/\D/g, "");
    if (digits) return digits;
  }
  return null;
}

async function resolveWaVersion() {
  // A revisão ao vivo do WhatsApp Web evita login 405 quando o JSON do repositório atrasa.
  try {
    const live = await fetchLatestWaWebVersion();
    if (live?.version) return live.version;
  } catch (e) {
    log.warn({ err: e?.message }, "não obteve a versão ao vivo do WhatsApp Web");
  }
  try {
    return (await fetchLatestBaileysVersion()).version;
  } catch (e) {
    log.warn({ err: e?.message }, "não obteve a versão do WhatsApp (usa a padrão do Baileys)");
    return undefined;
  }
}

async function rehydrate() {
  waVersion = await resolveWaVersion();
  if (waVersion) log.info({ waVersion }, "versão WhatsApp");
  const { data } = await supabase.from("wa_sessions").select("tenant_id");
  const ids = (data ?? []).map((r) => r.tenant_id);
  log.info({ n: ids.length }, "re-hidratando sessões salvas");
  for (const id of ids) startSession(id).catch((e) => log.error(e, "falha ao re-hidratar"));
}

// --- Watchdogs: connecting preso + auto-cura periódica ---
function tickWatchdog() {
  const now = Date.now();
  for (const [tenantId, s] of sessions) {
    const stuck =
      (s.status === "connecting" || s.status === "qr") &&
      s.connectingSince &&
      now - s.connectingSince > CONNECTING_TIMEOUT_MS &&
      s.attempts < MAX_ATTEMPTS;
    if (stuck) {
      log.warn({ tenant: tenantId, status: s.status }, "preso conectando — reiniciando");
      startSession(tenantId, s, true).catch((e) => log.error(e, "watchdog restart"));
    }
  }
}
async function tickReconnectDown() {
  // Religa tenants que têm creds salvas mas estão sem sessão viva.
  // (o builder do supabase-js não tem .catch(): o erro vem em { error })
  const { data, error } = await supabase.from("wa_sessions").select("tenant_id");
  if (error) return log.warn({ err: error.message }, "watchdog: falha ao listar sessões");
  for (const r of data ?? []) {
    const s = sessions.get(r.tenant_id);
    if (!s || (!s.sock && s.status === "disconnected" && (s.attempts ?? 0) < MAX_ATTEMPTS)) {
      startSession(r.tenant_id, s).catch(() => {});
    }
  }
}

// --- auth middleware ---
app.use((req, res, next) => {
  if (req.path === "/health") return next();
  if (!safeEqual(req.get("x-wa-token"), TOKEN)) return res.status(401).json({ error: "unauthorized" });
  next();
});

const BUILD = "baileys-7-lid-v1";
app.get("/health", (_req, res) => res.json({ ok: true, sessions: sessions.size, build: BUILD }));

app.post("/sessions/:tenantId/connect", async (req, res) => {
  try {
    const cur = sessions.get(req.params.tenantId);
    if (cur) cur.attempts = 0; // reset ao pedir conexão manual
    const s = await ensureSession(req.params.tenantId);
    res.json({ status: s.status, qr: s.qr, number: s.number, pairingCode: s.pairingCode ?? null });
  } catch (e) {
    log.error(e, "connect");
    res.status(500).json({ error: "connect_failed" });
  }
});

/**
 * "Conectar pelo número" — para barbearias com UM só celular (não dá pra escanear
 * o QR na mesma tela). Gera o código de pareamento de 8 dígitos que o dono digita
 * no WhatsApp → Aparelhos conectados → Conectar aparelho → Conectar com número.
 */
app.post("/sessions/:tenantId/pair", async (req, res) => {
  const { phone } = req.body || {};
  if (!phone) return res.status(400).json({ error: "phone obrigatório" });
  const number = toWhatsPhone(phone);
  const tenantId = req.params.tenantId;
  try {
    const prev = sessions.get(tenantId);
    if (prev?.status === "connected") return res.json({ status: "connected", number: prev.number });
    // Pareamento exige um socket LIMPO e não registrado — descarta creds antigas.
    if (prev?.sock) { try { prev.sock.end?.(undefined); } catch {} }
    sessions.delete(tenantId);
    await clearSavedSession(tenantId, prev?.disposeAuth);
    const s = await startSession(tenantId, { pairPhone: number, attempts: 0 }, true);
    s.pairPhone = number;
    s.pairingCode = null;
    // Espera o código (o socket precisa conectar ao WS e ficar pronto).
    for (let waited = 0; waited < 25_000; waited += 400) {
      const cur = sessions.get(tenantId);
      if (cur?.pairingCode) return res.json({ status: "pairing", pairingCode: cur.pairingCode, number });
      if (cur?.status === "connected") return res.json({ status: "connected", number: cur.number });
      await sleep(400);
    }
    res.json({ status: sessions.get(tenantId)?.status ?? "connecting", pairingCode: null });
  } catch (e) {
    log.error(e, "pair");
    res.status(500).json({ error: "pair_failed" });
  }
});

app.get("/sessions/:tenantId/status", async (req, res) => {
  let s = sessions.get(req.params.tenantId);
  // Lazy-restore: sem sessão viva mas com creds salvas → tenta religar.
  if (!s || (!s.sock && s.status !== "connected")) {
    const { data } = await supabase.from("wa_sessions").select("tenant_id").eq("tenant_id", req.params.tenantId).maybeSingle();
    if (data) {
      if (s) s.attempts = 0;
      s = await ensureSession(req.params.tenantId).catch(() => s);
    }
  }
  if (!s) return res.json({ status: "disconnected" });
  res.json({ status: s.status, qr: s.qr, number: s.number, pairingCode: s.pairingCode ?? null });
});

/**
 * Resolve o JID REAL de um número no WhatsApp. Números do Brasil têm a ambiguidade
 * do "9º dígito": o JID interno pode ou não conter o 9 após o DDD. Enviar para o JID
 * montado "na mão" faz o sendMessage resolver localmente (ok) mas nunca entregar.
 * onWhatsApp() devolve o jid correto (e diz se o número existe no WhatsApp).
 */
async function resolveJid(sock, phone) {
  const num = toWhatsPhone(phone); // ex.: 5547996595755
  let pnJid = `${num}@s.whatsapp.net`;
  let exists = null;
  try {
    const results = await sock.onWhatsApp(pnJid);
    const hit = Array.isArray(results) ? results.find((r) => r?.exists && r?.jid) : null;
    if (hit) {
      pnJid = hit.jid;
      exists = true;
    } else if (Array.isArray(results)) {
      exists = false;
    }
  } catch (e) {
    log.warn({ err: e?.message, num }, "onWhatsApp falhou — usando jid montado");
    // Se a checagem falhar (rede/rate), cai no jid montado como último recurso.
    exists = null;
  }
  if (exists === false) return { jid: pnJid, exists: false };

  // WhatsApp passou a recusar o IQ de prekey no namespace PN (`@s.whatsapp.net`) com 400.
  // O Baileys 7 busca a sessão pelo LID; se o mapeamento já existir, endereçamos o envio nele.
  if (String(pnJid).includes("@lid")) return { jid: pnJid, exists: exists ?? true };
  try {
    const lid = await sock.signalRepository?.lidMapping?.getLIDForPN(jidNormalizedUser(pnJid), { useUSync: true });
    if (lid) return { jid: lid, exists: exists ?? true };
  } catch (e) {
    log.warn({ err: e?.message, num }, "não resolveu LID — enviando pelo PN");
  }
  return { jid: pnJid, exists };
}

/** Envio imediato. O lembrete automático e os avisos da agenda usam este caminho. */
async function deliverText(tenantId, phone, message) {
  try {
    const cur = sessions.get(tenantId);
    if (cur && cur.status === "disconnected") cur.attempts = 0; // dá nova chance
    await ensureSession(tenantId);
    const s = await waitConnected(tenantId, 15_000);
    if (s?.status !== "connected" || !s.sock) {
      return {
        status: 409,
        body: { error: s?.status === "disconnected" ? "needs_reconnect" : "not_connected", status: s?.status ?? "disconnected" },
      };
    }
    const { jid, exists } = await resolveJid(s.sock, phone);
    if (exists === false) {
      log.warn({ tenant: tenantId, phone }, "número não está no WhatsApp");
      return { status: 422, body: { error: "not_on_whatsapp" } };
    }
    const result = await s.sock.sendMessage(jid, { text: message });
    if (result?.key?.id && result.message) cacheMsg(result.key.id, result.message);
    return { status: 200, body: { ok: true, jid, id: result?.key?.id ?? null } };
  } catch (e) {
    log.error(e, "send");
    return { status: 500, body: { error: "send_failed" } };
  }
}

app.post("/sessions/:tenantId/send", async (req, res) => {
  const { phone, message } = req.body || {};
  if (!phone || !message) return res.status(400).json({ error: "phone/message obrigatórios" });
  const out = await deliverText(req.params.tenantId, phone, message);
  res.status(out.status).json(out.body);
});

/**
 * Disparo do pacote (lembrete sob demanda e massa). Reserva o intervalo na hora,
 * espera no máximo PACED_MAX_WAIT_MS e só então chama o mesmo deliverText.
 * O /send acima não passa por aqui.
 */
const paceLog = new Map();

app.post("/sessions/:tenantId/send-paced", async (req, res) => {
  const { phone, message } = req.body || {};
  if (!phone || !message) return res.status(400).json({ error: "phone/message obrigatórios" });
  const tenantId = req.params.tenantId;
  const now = Date.now();
  const state = paceLog.get(tenantId) ?? { stamps: [], lastAttemptAt: 0 };
  const decision = paceDecision(state, now);
  if (!decision.ok) {
    return res.status(429).json({ error: "paced_limited", reason: decision.reason, retryAfterMs: decision.retryAfterMs });
  }
  if (decision.waitMs > PACED_MAX_WAIT_MS) {
    return res.status(429).json({ error: "paced_gap", reason: "gap", retryAfterMs: decision.waitMs });
  }
  // Reserva síncrona: outro disparo da mesma barbearia espera o intervalo.
  state.lastAttemptAt = now + decision.waitMs;
  paceLog.set(tenantId, state);
  if (decision.waitMs > 0) await sleep(decision.waitMs);
  const out = await deliverText(tenantId, phone, message);
  if (out.status === 200) {
    const saved = paceLog.get(tenantId) ?? state;
    const cutoff = Date.now() - 48 * 60 * 60 * 1000;
    saved.stamps = [...(saved.stamps ?? []), Date.now()].filter((t) => t > cutoff);
    paceLog.set(tenantId, saved);
  }
  res.status(out.status).json(out.body);
});

/** Diagnóstico: confere se um número existe no WhatsApp e qual o JID real. */
app.get("/sessions/:tenantId/check", async (req, res) => {
  const phone = req.query.phone;
  if (!phone) return res.status(400).json({ error: "phone obrigatório" });
  try {
    await ensureSession(req.params.tenantId);
    const s = await waitConnected(req.params.tenantId, 15_000);
    if (s?.status !== "connected" || !s.sock) return res.status(409).json({ error: "not_connected", status: s?.status });
    const { jid, exists } = await resolveJid(s.sock, String(phone));
    res.json({ input: String(phone), normalized: toWhatsPhone(String(phone)), jid, exists });
  } catch (e) {
    log.error(e, "check");
    res.status(500).json({ error: "check_failed" });
  }
});

app.post("/sessions/:tenantId/logout", async (req, res) => {
  const tenantId = req.params.tenantId;
  const s = sessions.get(tenantId);
  // O essencial é limpar creds+keys (para re-parear limpo). O unlink no WhatsApp
  // é best-effort: sock.logout() pode TRAVAR num socket em estado ruim (gera 502),
  // então corre contra um timeout curto e, de qualquer forma, encerra o socket.
  if (s?.sock) {
    try { await Promise.race([Promise.resolve(s.sock.logout()).catch(() => {}), sleep(4000)]); } catch {}
    try { s.sock.end?.(undefined); } catch {}
  }
  sessions.set(tenantId, { sock: null, status: "disconnected", qr: null, number: null, attempts: 0, starting: false });
  const cleared = await clearSavedSession(tenantId, s?.disposeAuth);
  res.json({ ok: true, cleared });
});

// ============================ Relatório (PDF profissional + WhatsApp) =======
const brl = (n) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(n) || 0);
const ACCENT = "#C9A24B";
const PAGE = { margin: 40, top: 40 };

function pdfTitle(doc, title, subtitle) {
  doc.fillColor(ACCENT).font("Helvetica-Bold").fontSize(22).text(title);
  if (subtitle) doc.fillColor("#666").font("Helvetica").fontSize(11).text(subtitle);
  const now = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  doc.fillColor("#999").fontSize(9).text(`Gerado em ${now}`);
  doc.moveDown(0.8);
  const y = doc.y;
  doc.moveTo(PAGE.margin, y).lineTo(doc.page.width - PAGE.margin, y).strokeColor("#E5E0D6").lineWidth(1).stroke();
  doc.moveDown(0.8);
}

function kpiGrid(doc, items) {
  // items: [{label, value}] — 3 por linha, caixas com borda.
  const cols = 3;
  const gap = 10;
  const w = (doc.page.width - PAGE.margin * 2 - gap * (cols - 1)) / cols;
  const h = 46;
  let x = PAGE.margin;
  let y = doc.y;
  items.forEach((it, i) => {
    if (i > 0 && i % cols === 0) {
      y += h + gap;
      x = PAGE.margin;
    }
    doc.roundedRect(x, y, w, h, 6).strokeColor("#E5E0D6").lineWidth(1).stroke();
    doc.fillColor("#888").font("Helvetica").fontSize(8).text(String(it.label).toUpperCase(), x + 10, y + 8, { width: w - 20 });
    doc.fillColor("#111").font("Helvetica-Bold").fontSize(15).text(String(it.value), x + 10, y + 20, { width: w - 20 });
    x += w + gap;
  });
  doc.x = PAGE.margin;
  doc.y = y + h + 16;
}

function table(doc, title, columns, rows) {
  // columns: [{ label, width, align? 'right' }] (widths somam ~ contentWidth); rows: string[][]
  const contentW = doc.page.width - PAGE.margin * 2;
  const totalW = columns.reduce((a, c) => a + c.width, 0);
  const scale = contentW / totalW;
  const w = columns.map((c) => c.width * scale);
  const rowH = 20;

  const ensure = (need) => {
    if (doc.y + need > doc.page.height - PAGE.margin) {
      doc.addPage();
      doc.y = PAGE.top;
    }
  };
  const drawHead = () => {
    if (title) {
      doc.fillColor("#111").font("Helvetica-Bold").fontSize(12).text(title, PAGE.margin, doc.y);
      doc.moveDown(0.3);
    }
    const y = doc.y;
    doc.rect(PAGE.margin, y, contentW, rowH).fill("#F3EFE6");
    let x = PAGE.margin;
    doc.fillColor("#5b5342").font("Helvetica-Bold").fontSize(9);
    columns.forEach((c, i) => {
      doc.text(String(c.label).toUpperCase(), x + 6, y + 6, { width: w[i] - 12, align: c.align || "left" });
      x += w[i];
    });
    doc.y = y + rowH;
  };

  ensure(rowH * 3);
  drawHead();
  doc.font("Helvetica").fontSize(9.5).fillColor("#222");
  rows.forEach((r, idx) => {
    ensure(rowH);
    const y = doc.y;
    if (idx % 2 === 1) doc.rect(PAGE.margin, y, contentW, rowH).fill("#FBFAF7");
    let x = PAGE.margin;
    doc.fillColor("#222");
    columns.forEach((c, i) => {
      doc.text(String(r[i] ?? ""), x + 6, y + 5.5, { width: w[i] - 12, align: c.align || "left", ellipsis: true });
      x += w[i];
    });
    doc.y = y + rowH;
  });
  if (!rows.length) {
    const y = doc.y;
    doc.fillColor("#999").font("Helvetica-Oblique").fontSize(9).text("Sem dados no período.", PAGE.margin + 6, y + 5);
    doc.y = y + rowH;
  }
  doc.moveDown(1);
}

/** Renderiza o PDF profissional (kind: 'platform' | 'barbershop'). Retorna Buffer. */
function renderReportPdf(kind, rep) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: PAGE.margin });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const fmtPct = (g) => {
      if (!g || g.pct == null) return "—";
      const s = g.pct >= 0 ? "+" : "";
      return `${s}${g.pct.toFixed(0)}%`;
    };

    if (kind === "barbershop") {
      pdfTitle(doc, rep.name || "Barbearia", `Relatório detalhado · ${rep.period?.label ?? ""}`);
      kpiGrid(doc, [
        { label: "Entradas", value: brl(rep.entradas) },
        { label: "Saídas", value: brl(rep.saidas) },
        { label: "Resultado", value: brl(rep.liquido ?? (rep.entradas || 0) - (rep.saidas || 0)) },
        { label: "Atendimentos", value: rep.appointments ?? 0 },
        { label: "Ticket médio", value: brl(rep.ticketMedio) },
        { label: "Receita recorrente (MRR)", value: brl(rep.mrr) },
        { label: "Novos clientes", value: rep.newClients ?? 0 },
        { label: "Clientes (total)", value: rep.totalClients ?? 0 },
        { label: "Assinantes ativos", value: rep.subscribers ?? 0 },
        { label: "Atendimentos pela fila", value: rep.queue?.done ?? 0 },
        { label: "Horário de pico", value: rep.peak?.busiestHour ?? "—" },
        { label: "Dia + movimentado", value: rep.peak?.busiestWeekday ?? "—" },
        { label: "Plano da barbearia", value: (rep.saasPlan ?? "—") + (rep.saasTrial ? " (teste)" : "") },
        { label: "Atend. cobertos por plano", value: rep.planCoveredAppts ?? 0 },
      ]);

      if (rep.growth) {
        table(doc, `Crescimento vs. período anterior (${rep.prevPeriodLabel ?? ""})`,
          [{ label: "Indicador", width: 3 }, { label: "Atual", width: 1.6, align: "right" }, { label: "Anterior", width: 1.6, align: "right" }, { label: "Variação", width: 1.2, align: "right" }],
          [
            ["Entradas", brl(rep.growth.entradas?.value), brl(rep.growth.entradas?.prev), fmtPct(rep.growth.entradas)],
            ["Novos clientes", String(rep.growth.newClients?.value ?? 0), String(rep.growth.newClients?.prev ?? 0), fmtPct(rep.growth.newClients)],
            ["Atendimentos", String(rep.growth.appointments?.value ?? 0), String(rep.growth.appointments?.prev ?? 0), fmtPct(rep.growth.appointments)],
          ]);
      }

      table(doc, "Faturamento por método", [{ label: "Método", width: 3 }, { label: "Total", width: 2, align: "right" }],
        (rep.byMethod || []).map((m) => [m.method, brl(m.total)]));
      table(doc, "Faturamento por serviço", [{ label: "Serviço", width: 3 }, { label: "Qtd", width: 1, align: "right" }, { label: "Valor", width: 2, align: "right" }],
        (rep.byService || []).map((s) => [s.name, String(s.qty), brl(s.value)]));
      table(doc, "Produtos vendidos (PDV)", [{ label: "Produto", width: 3 }, { label: "Qtd", width: 1, align: "right" }, { label: "Valor", width: 2, align: "right" }],
        (rep.byProduct || []).map((s) => [s.name, String(s.qty), brl(s.value)]));
      table(doc, "Produtos (catálogo)", [{ label: "Produto", width: 3 }, { label: "Preço", width: 1.4, align: "right" }, { label: "Estoque", width: 1, align: "right" }, { label: "Status", width: 1.2 }],
        (rep.productsCatalog || []).map((p) => [p.name, brl(p.priceBrl), String(p.stock), p.active ? "Ativo" : "Inativo"]));
      table(doc, "Faturamento por dia", [{ label: "Dia", width: 2 }, { label: "Entradas", width: 2, align: "right" }, { label: "Saídas", width: 2, align: "right" }],
        (rep.daily || []).map((d) => [d.date, brl(d.entradas), brl(d.saidas)]));
      table(doc, "Saídas por categoria", [{ label: "Categoria", width: 3 }, { label: "Total", width: 2, align: "right" }],
        (rep.expensesByCategory || []).map((e) => [e.name, brl(e.total)]));
      table(doc, "Atendimentos por barbeiro", [{ label: "Barbeiro", width: 3 }, { label: "Atend.", width: 1, align: "right" }, { label: "Receita", width: 2, align: "right" }],
        (rep.byBarber || []).map((b) => [b.name, String(b.appts), brl(b.revenue)]));
      table(doc, "Fluxo por horário", [{ label: "Horário", width: 2 }, { label: "Atendimentos", width: 2, align: "right" }],
        (rep.peak?.hours || []).map((h) => [h.label, String(h.count)]));
      table(doc, "Fluxo por dia da semana", [{ label: "Dia", width: 2 }, { label: "Atendimentos", width: 2, align: "right" }],
        (rep.peak?.weekdays || []).map((w) => [w.label, String(w.count)]));
      table(doc, "Canal do agendamento", [{ label: "Canal", width: 3 }, { label: "Atendimentos", width: 2, align: "right" }],
        rep.bySource ? [["Pela fila (totem)", String(rep.bySource.fila)], ["App / Balcão", String(rep.bySource.outros)]] : []);
      table(doc, "Campanhas no período", [{ label: "Campanha", width: 2.4 }, { label: "Segmento", width: 1.6 }, { label: "Status", width: 1.2 }, { label: "Alcance", width: 1, align: "right" }, { label: "Data", width: 1.2, align: "right" }],
        (rep.campaigns || []).map((c) => [c.name, c.segment, c.status, String(c.reach), c.date]));
      table(doc, "Melhores clientes (receita)", [{ label: "Cliente", width: 3 }, { label: "Lançam.", width: 1, align: "right" }, { label: "Receita", width: 2, align: "right" }],
        (rep.topClients || []).map((c) => [c.name, String(c.count), brl(c.total)]));
      table(doc, "Planos e assinantes ativos", [{ label: "Plano", width: 3 }, { label: "Assinantes", width: 1.4, align: "right" }, { label: "Mensalidade", width: 1.6, align: "right" }, { label: "MRR", width: 1.6, align: "right" }],
        (rep.plans || []).map((p) => [p.name, String(p.subscribers), brl(p.priceBrl), brl(p.mrr)]));
      table(doc, "Uso dos planos por cliente (cortes)", [{ label: "Cliente", width: 3 }, { label: "Plano", width: 2 }, { label: "Usados/Total", width: 1.4, align: "right" }, { label: "Saldo", width: 1, align: "right" }],
        (rep.subscribersUsage || []).map((s) => [s.clientName, s.planName, `${s.used}/${s.total}`, String(s.saldo)]));
      table(doc, "Assinantes ativos", [{ label: "Cliente", width: 3 }, { label: "Plano", width: 2 }, { label: "Mensalidade", width: 1.6, align: "right" }],
        (rep.subscribersList || []).map((s) => [s.clientName, s.planName, brl(s.priceBrl)]));
      table(doc, "Últimos atendimentos", [{ label: "Data/hora", width: 1.5 }, { label: "Cliente", width: 2 }, { label: "Serviço", width: 1.8 }, { label: "Barbeiro", width: 1.5 }, { label: "Status", width: 1.3 }],
        (rep.recentAppointments || []).map((a) => [a.datetime, a.clientName, a.serviceName, a.barberName, a.status]));
      table(doc, "Novos clientes no período", [{ label: "Nome", width: 3 }, { label: "Telefone", width: 2 }, { label: "Cadastro", width: 1.4, align: "right" }],
        (rep.newClientsList || []).map((c) => [c.name, c.phone || "—", c.date]));
    } else {
      const p = rep.platform || {};
      pdfTitle(doc, "Barber Agência", `Relatório da plataforma · ${rep.period?.label ?? ""}`);
      kpiGrid(doc, [
        { label: "Entradas", value: brl(p.entradas) },
        { label: "Saídas", value: brl(p.saidas) },
        { label: "Resultado", value: brl(p.liquido) },
        { label: "Barbearias", value: `${p.barbershops ?? 0} (${p.activeBarbershops ?? 0} ativas)` },
        { label: "Clientes", value: `${p.clients ?? 0} (+${p.newClients ?? 0})` },
        { label: "Assinantes", value: p.subscribers ?? 0 },
      ]);
      table(doc, "Entradas por método", [{ label: "Método", width: 3 }, { label: "Total", width: 2, align: "right" }],
        (p.byMethod || []).map((m) => [m.method, brl(m.total)]));
      table(doc, "Faturamento por serviço", [{ label: "Serviço", width: 3 }, { label: "Qtd", width: 1, align: "right" }, { label: "Valor", width: 2, align: "right" }],
        (rep.byService || []).map((s) => [s.name, String(s.qty), brl(s.value)]));
      table(doc, "Receita por cliente (top 15)", [{ label: "Cliente", width: 2.4 }, { label: "Barbearia", width: 2.2 }, { label: "Receita", width: 1.4, align: "right" }],
        (p.topClients || []).map((c) => [c.name, c.tenantName, brl(c.total)]));
      table(doc, "Por barbearia", [
        { label: "Barbearia", width: 2.4 }, { label: "Plano", width: 1.2 }, { label: "Clientes", width: 1, align: "right" },
        { label: "Novos", width: 0.9, align: "right" }, { label: "Assin.", width: 0.9, align: "right" }, { label: "Entradas", width: 1.4, align: "right" },
      ], (rep.perBarbershop || []).map((b) => [b.name, b.plan, String(b.clients), String(b.newClients), String(b.subscribers), brl(b.entradas)]));
    }
    doc.end();
  });
}

/** Envia um documento (PDF) por WhatsApp a partir de uma sessão conectada. */
async function sendDocument(tenantId, phone, buffer, fileName, caption) {
  await ensureSession(tenantId);
  const s = await waitConnected(tenantId, 15_000);
  if (s?.status !== "connected" || !s.sock) return { ok: false, error: "sessão remetente não conectada" };
  const { jid, exists } = await resolveJid(s.sock, phone);
  if (exists === false) return { ok: false, error: "número não está no WhatsApp" };
  const result = await s.sock.sendMessage(jid, { document: buffer, fileName, mimetype: "application/pdf", caption });
  if (result?.key?.id && result.message) cacheMsg(result.key.id, result.message);
  return { ok: true };
}

/** Busca {kind, report} no app. params: {ym?} (plataforma) ou {tenant, from?, to?} (barbearia). */
async function fetchReport(params) {
  if (!REPORT.appUrl || !REPORT.token) throw new Error("APP_REPORT_URL / REPORT_TOKEN ausentes");
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params || {})) if (v) qs.set(k, v);
  const q = qs.toString();
  // Token vai no HEADER (não na query) para não vazar em logs/Referer.
  const res = await fetch(`${REPORT.appUrl}/api/master/report${q ? `?${q}` : ""}`, {
    headers: { "x-report-token": REPORT.token },
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`app respondeu ${res.status}`);
  return res.json(); // { kind, report }
}

/** Cron/manual: relatório da plataforma para os destinatários fixos. */
async function runMonthlyReport(ym) {
  if (!REPORT.senderSession) throw new Error("REPORT_SENDER_SESSION ausente (sessão remetente)");
  if (!REPORT.recipients.length) throw new Error("REPORT_RECIPIENTS ausente");
  const { kind, report } = await fetchReport({ ym });
  const pdf = await renderReportPdf(kind, report);
  const fileName = `relatorio-plataforma-${(report.period?.label || "mensal").replace(/\s+/g, "-")}.pdf`;
  const caption = `📊 Barber Agência — Relatório da plataforma (${report.period?.label ?? ""})`;
  const out = [];
  for (const phone of REPORT.recipients) {
    try {
      out.push({ phone, ...(await sendDocument(REPORT.senderSession, phone, pdf, fileName, caption)) });
    } catch (e) {
      out.push({ phone, ok: false, error: e?.message });
    }
  }
  log.info({ out }, "relatório da plataforma enviado");
  return out;
}

// Renderiza o PDF a partir de {kind, report} — usado pelo app no "Baixar PDF".
app.post("/render-report", async (req, res) => {
  try {
    const { kind, report } = req.body || {};
    if (!report) return res.status(400).json({ error: "report obrigatório" });
    const pdf = await renderReportPdf(kind === "barbershop" ? "barbershop" : "platform", report);
    res.setHeader("Content-Type", "application/pdf");
    res.send(pdf);
  } catch (e) {
    log.error(e, "render-report");
    res.status(500).json({ error: "render_failed" });
  }
});

// Relatório da plataforma — disparo manual (para os destinatários fixos).
app.post("/report/run", async (req, res) => {
  try {
    res.json({ ok: true, out: await runMonthlyReport(req.query.ym) });
  } catch (e) {
    log.error(e, "report/run");
    res.status(500).json({ ok: false, error: e?.message });
  }
});

// Relatório de UMA barbearia → envia para o telefone dela. body: { tenant, from?, to?, phone? }
app.post("/report/send", async (req, res) => {
  try {
    if (!REPORT.senderSession) throw new Error("REPORT_SENDER_SESSION ausente");
    const { tenant, from, to, phone } = req.body || {};
    if (!tenant) return res.status(400).json({ ok: false, error: "tenant obrigatório" });
    const { report } = await fetchReport({ tenant, from, to });
    const dest = phone || report.phone;
    if (!dest) return res.status(400).json({ ok: false, error: "barbearia sem telefone cadastrado" });
    const pdf = await renderReportPdf("barbershop", report);
    const fileName = `relatorio-${(report.name || "barbearia").replace(/\s+/g, "-")}.pdf`;
    const caption = `📊 ${report.name} — Relatório (${report.period?.label ?? ""})`;
    const r = await sendDocument(REPORT.senderSession, dest, pdf, fileName, caption);
    res.json({ ok: r.ok, error: r.error, phone: dest });
  } catch (e) {
    log.error(e, "report/send");
    res.status(500).json({ ok: false, error: e?.message });
  }
});

app.listen(PORT, () => {
  log.info(`wa-gateway ouvindo na porta ${PORT}`);
  rehydrate().catch((e) => log.error(e, "rehydrate"));
  setInterval(tickWatchdog, 20_000).unref();
  setInterval(() => tickReconnectDown().catch(() => {}), WATCHDOG_MS).unref();

  // Cron mensal: dia 21, 09:00 (America/Sao_Paulo) → gera e envia o relatório.
  if (REPORT.appUrl && REPORT.token && REPORT.senderSession && REPORT.recipients.length) {
    cron.schedule("0 9 21 * *", () => runMonthlyReport().catch((e) => log.error(e, "cron report")), {
      timezone: "America/Sao_Paulo",
    });
    log.info({ recipients: REPORT.recipients.length }, "cron do relatório mensal ativo (dia 21, 09:00 BRT)");
  } else {
    log.info("relatório mensal inativo (defina APP_REPORT_URL, REPORT_TOKEN, REPORT_SENDER_SESSION, REPORT_RECIPIENTS)");
  }

  // Retenção dos registros técnicos (#108): todo dia às 03:30 (America/Sao_Paulo).
  // A função do banco (schema-60) apaga só registros técnicos com mais de 7 dias e zera o
  // telefone pendente vencido dos aparelhos. O log leva só as contagens.
  cron.schedule("30 3 * * *", () => runRetention().catch((e) => log.error({ err: e?.message }, "retenção falhou")), {
    timezone: "America/Sao_Paulo",
  });
  log.info("cron de retenção dos registros técnicos ativo (todo dia, 03:30 BRT)");

  // Lembrete de horário confirmado. A Vercel Hobby recusa cron com intervalo menor que um dia,
  // então este cron (a cada 10 min) é o que dispara a rota do app.
  if (REPORT.appUrl && REPORT.token) {
    cron.schedule("*/10 * * * *", () => runAppointmentReminders().catch((e) => log.error({ err: e?.message }, "lembretes falharam")), {
      timezone: "America/Sao_Paulo",
    });
    log.info("cron de lembrete de horário ativo (a cada 10 min)");
  } else {
    log.info("lembrete de horário inativo (defina APP_REPORT_URL e REPORT_TOKEN)");
  }
});

async function runAppointmentReminders() {
  const res = await fetch(`${REPORT.appUrl}/api/jobs/appointment-reminders`, {
    method: "POST",
    headers: { "x-jobs-token": REPORT.token },
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.ok === false) {
    log.warn({ status: res.status, reason: body?.reason ?? null }, "lembretes de horário não rodaram");
    return;
  }
  if ((body?.sent ?? 0) > 0 || (body?.failed ?? 0) > 0) {
    log.info({ sent: body.sent ?? 0, failed: body.failed ?? 0 }, "lembretes de horário");
  }
}

async function runRetention() {
  const { data, error } = await supabase.rpc("purge_technical_records");
  if (error) {
    log.error({ code: error.code ?? null }, "retenção indisponível");
    return;
  }
  const row = Array.isArray(data) ? data[0] : data;
  log.info(
    {
      rateLimitEventsDeleted: row?.rate_limit_events_deleted ?? null,
      identifyAttemptsDeleted: row?.identify_attempts_deleted ?? null,
      pendingPhonesCleared: row?.pending_phones_cleared ?? null,
    },
    "retenção dos registros técnicos concluída"
  );
}

// --- Keep-alive: o próprio serviço bate na sua URL pública a cada 10 min ---
// O Render hiberna serviços free após 15 min SEM tráfego de entrada. Como este processo
// fica sempre rodando (Baileys), ele mesmo gera tráfego pingando a própria URL pública
// (RENDER_EXTERNAL_URL é preenchida automaticamente pelo Render). Sem GitHub/serviço externo.
const SELF_URL = process.env.RENDER_EXTERNAL_URL || process.env.SELF_URL;
if (SELF_URL) {
  const KEEP_ALIVE_MS = 10 * 60 * 1000; // 10 min (< 15 min do spin down)
  setInterval(async () => {
    try {
      const r = await fetch(`${SELF_URL.replace(/\/$/, "")}/health`, { signal: AbortSignal.timeout(30000) });
      log.debug({ status: r.status }, "keep-alive");
    } catch (e) {
      log.warn({ err: e?.message }, "keep-alive falhou");
    }
  }, KEEP_ALIVE_MS).unref();
  log.info({ url: SELF_URL }, "keep-alive ativo (auto-ping a cada 10 min)");
}
