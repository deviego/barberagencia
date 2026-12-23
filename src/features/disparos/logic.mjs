/**
 * Regras puras do pacote Disparos. Sem banco e sem rede.
 * O app importa via rules.ts. Os testes importam este arquivo direto.
 */

export const DISPAROS_ADDON_KEY = "whatsapp_disparos";
export const DISPAROS_PRICE_BRL = 19.9;

/** Cada confirmação manda no máximo este tanto, para a ação não estourar o tempo. */
export const DISPARO_BATCH = 5;
/** Teto de tentativas (enviadas ou com falha) por hora, por barbearia. */
export const DISPARO_HOURLY_LIMIT = 30;
/** Teto em 24 horas. O gateway aplica o mesmo número. */
export const DISPARO_DAILY_LIMIT = 80;
/** Intervalo mínimo entre mensagens no gateway (disparo ritmado). */
export const DISPARO_MIN_GAP_MS = 3000;
/** Se a espera passar disso, o gateway recusa em vez de segurar a requisição. */
export const DISPARO_MAX_WAIT_MS = 8000;
/** Evita dois cliques no mesmo lembrete. Não substitui o lembrete automático. */
export const MANUAL_REMINDER_COOLDOWN_MS = 60_000;
export const BROADCAST_MESSAGE_MAX = 800;
export const AUDIENCE_CAP = 2000;
export const EXPLICIT_ID_CAP = 500;
/** Janela do lembrete sob demanda: do início de hoje até este tanto de dias. */
export const REMINDER_WINDOW_DAYS = 30;

export const BROADCAST_FILTERS = [
  { id: "todos", label: "Todos com WhatsApp" },
  { id: "assinantes", label: "Assinantes" },
  { id: "inativos_60", label: "Inativos há 60 dias" },
  { id: "escolhidos", label: "Lista escolhida" },
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function canUseDisparos(status) {
  return status === "active";
}

/** null ou canceled → novo pedido. requested/active não duplicam. */
export function requestDecision(status) {
  if (status === "active") return "already_active";
  if (status === "requested") return "already_requested";
  return "insert";
}

/** O master só ativa um pedido aberto. Sem pedido, não liga sozinho. */
export function masterActivationDecision(status) {
  if (status === "requested") return "activate";
  if (status === "active") return "already_active";
  return "needs_request";
}

export function masterCancelDecision(status) {
  if (status === "requested" || status === "active") return "cancel";
  return "nothing";
}

/** Active ganha de requested. Os dois não deveriam coexistir (índice único). */
export function resolveAddonStatus(statuses) {
  if (statuses.includes("active")) return "active";
  if (statuses.includes("requested")) return "requested";
  if (statuses.includes("canceled")) return "canceled";
  return null;
}

export function sendGuard(input) {
  if (!canUseDisparos(input.status)) return { ok: false, reason: "inactive" };
  if (input.confirm !== true) return { ok: false, reason: "confirm" };
  return { ok: true };
}

export function quotaDecision(input) {
  if (input.dailyUsed >= DISPARO_DAILY_LIMIT) return { ok: false, reason: "daily" };
  if (input.hourlyUsed >= DISPARO_HOURLY_LIMIT) return { ok: false, reason: "hourly" };
  return { ok: true };
}

export function reminderCooldownBlocks(lastSentAtIso, nowMs) {
  if (!lastSentAtIso) return false;
  const t = Date.parse(lastSentAtIso);
  if (Number.isNaN(t)) return false;
  return nowMs - t < MANUAL_REMINDER_COOLDOWN_MS;
}

export function appointmentEligible(status, startAtMs, windowStartMs, windowEndMs) {
  return status === "CONFIRMED" && startAtMs >= windowStartMs && startAtMs < windowEndMs;
}

export function broadcastFilterById(value) {
  return BROADCAST_FILTERS.find((f) => f.id === value) ?? null;
}

export function validateBroadcastMessage(message) {
  const m = String(message ?? "").trim();
  if (m.length < 1 || m.length > BROADCAST_MESSAGE_MAX) {
    return `A mensagem precisa ter de 1 a ${BROADCAST_MESSAGE_MAX} caracteres.`;
  }
  return null;
}

export function parseExplicitIds(ids) {
  if (!Array.isArray(ids)) return { ok: false, error: "A lista de clientes é inválida." };
  if (ids.length > EXPLICIT_ID_CAP) {
    return { ok: false, error: `Escolha no máximo ${EXPLICIT_ID_CAP} clientes por disparo.` };
  }
  const unique = [];
  const seen = new Set();
  for (const id of ids) {
    if (typeof id !== "string" || !UUID_RE.test(id)) {
      return { ok: false, error: "Há um cliente inválido na lista." };
    }
    if (seen.has(id)) continue;
    seen.add(id);
    unique.push(id);
  }
  return { ok: true, ids: unique };
}

/**
 * audienceKey identifica a lista que o dono confirmou.
 * Mudou a mensagem, o filtro ou os escolhidos → é outro disparo.
 */
export function audienceKey(filterId, message, clientIds) {
  const ids = [...clientIds].sort().join(",");
  return `${filterId}\n${String(message).trim()}\n${ids}`;
}

export function nextBatch(pending, batch = DISPARO_BATCH) {
  const slice = pending.slice(0, batch);
  return { batch: slice, remaining: pending.length - slice.length };
}

/**
 * Quem entra no disparo em massa.
 * optOut e noPhone são contados dentro do filtro, antes de sair da lista.
 * clients: { id, active, status, marketingOptOut, phone }
 * phoneOk(phone) => boolean
 * candidate(client) => boolean (ativo e não convidado)
 */
export function broadcastAudience(clients, ctx) {
  const explicit = ctx.explicitIds ? new Set(ctx.explicitIds) : null;
  let pool = clients.filter((c) => ctx.candidate(c));
  if (ctx.filterId === "assinantes") pool = pool.filter((c) => ctx.subscriberIds.has(c.id));
  else if (ctx.filterId === "inativos_60") pool = pool.filter((c) => !ctx.recentIds.has(c.id));
  else if (ctx.filterId === "escolhidos") pool = pool.filter((c) => explicit?.has(c.id));

  let optOut = 0;
  let noPhone = 0;
  const send = [];
  for (const client of pool) {
    if (client.marketingOptOut) {
      optOut += 1;
      continue;
    }
    if (!ctx.phoneOk(client.phone)) {
      noPhone += 1;
      continue;
    }
    send.push(client);
  }
  return { send, optOut, noPhone };
}
