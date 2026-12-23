// Pacote Disparos: direito, confirmação, audiência e ritmo do gateway.
// Sem banco e sem rede. node scripts/test-disparos-entitlement.mjs
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  DISPAROS_ADDON_KEY,
  DISPAROS_PRICE_BRL,
  DISPARO_BATCH,
  DISPARO_DAILY_LIMIT,
  DISPARO_HOURLY_LIMIT,
  DISPARO_MAX_WAIT_MS,
  DISPARO_MIN_GAP_MS,
  appointmentEligible,
  audienceKey,
  broadcastAudience,
  broadcastFilterById,
  canUseDisparos,
  masterActivationDecision,
  masterCancelDecision,
  nextBatch,
  parseExplicitIds,
  quotaDecision,
  reminderCooldownBlocks,
  requestDecision,
  resolveAddonStatus,
  sendGuard,
  validateBroadcastMessage,
} from "../src/features/disparos/logic.mjs";
import {
  PACED_DAILY_LIMIT,
  PACED_HOURLY_LIMIT,
  PACED_MAX_WAIT_MS,
  PACED_MIN_GAP_MS,
  paceDecision,
} from "../wa-gateway/pace.js";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

const active = { active: true, status: "ACTIVE", marketingOptOut: false, phone: "11988887777", name: "Ana" };
const candidate = (client) => client.active && client.status !== "INVITED";
const phoneOk = (phone) => /^\d{10,13}$/.test(String(phone ?? "").replace(/\D/g, ""));

test("só o status active libera o envio", () => {
  assert.equal(canUseDisparos(null), false);
  assert.equal(canUseDisparos("requested"), false);
  assert.equal(canUseDisparos("canceled"), false);
  assert.equal(canUseDisparos("active"), true);
  assert.deepEqual(sendGuard({ status: "requested", confirm: true }), { ok: false, reason: "inactive" });
  assert.deepEqual(sendGuard({ status: null, confirm: true }), { ok: false, reason: "inactive" });
  assert.deepEqual(sendGuard({ status: "active", confirm: false }), { ok: false, reason: "confirm" });
  assert.deepEqual(sendGuard({ status: "active", confirm: true }), { ok: true });
});

test("pedido não ativa e não duplica", () => {
  assert.equal(requestDecision(null), "insert");
  assert.equal(requestDecision("canceled"), "insert");
  assert.equal(requestDecision("requested"), "already_requested");
  assert.equal(requestDecision("active"), "already_active");
  assert.equal(DISPAROS_ADDON_KEY, "whatsapp_disparos");
  assert.equal(DISPAROS_PRICE_BRL, 19.9);
});

test("o master só ativa um pedido aberto", () => {
  assert.equal(masterActivationDecision(null), "needs_request");
  assert.equal(masterActivationDecision("canceled"), "needs_request");
  assert.equal(masterActivationDecision("requested"), "activate");
  assert.equal(masterActivationDecision("active"), "already_active");
  assert.equal(masterCancelDecision(null), "nothing");
  assert.equal(masterCancelDecision("requested"), "cancel");
  assert.equal(masterCancelDecision("active"), "cancel");
  assert.equal(resolveAddonStatus([]), null);
  assert.equal(resolveAddonStatus(["canceled", "requested"]), "requested");
  assert.equal(resolveAddonStatus(["canceled", "active"]), "active");
});

test("confirmação, teto e lote", () => {
  assert.deepEqual(quotaDecision({ hourlyUsed: 29, dailyUsed: 10 }), { ok: true });
  assert.deepEqual(quotaDecision({ hourlyUsed: DISPARO_HOURLY_LIMIT, dailyUsed: 0 }), { ok: false, reason: "hourly" });
  assert.deepEqual(quotaDecision({ hourlyUsed: 0, dailyUsed: DISPARO_DAILY_LIMIT }), { ok: false, reason: "daily" });
  assert.equal(validateBroadcastMessage("  "), `A mensagem precisa ter de 1 a 800 caracteres.`);
  assert.equal(validateBroadcastMessage("Oi"), null);
  const pending = ["a", "b", "c", "d", "e", "f"];
  assert.deepEqual(nextBatch(pending), { batch: ["a", "b", "c", "d", "e"], remaining: 1 });
  assert.equal(DISPARO_BATCH, 5);
  assert.equal(reminderCooldownBlocks(null, 1_000), false);
  assert.equal(reminderCooldownBlocks(new Date(1_000).toISOString(), 30_000), true);
  assert.equal(reminderCooldownBlocks(new Date(1_000).toISOString(), 70_000), false);
});

test("audiência tira descadastro e telefone inválido", () => {
  const clients = [
    { ...active, id: "1" },
    { ...active, id: "2", marketingOptOut: true },
    { ...active, id: "3", phone: "123" },
    { ...active, id: "4", active: false },
    { ...active, id: "5", status: "INVITED" },
  ];
  const all = broadcastAudience(clients, {
    filterId: "todos",
    subscriberIds: new Set(),
    recentIds: new Set(),
    candidate,
    phoneOk,
  });
  assert.equal(all.send.length, 1);
  assert.equal(all.send[0].id, "1");
  assert.equal(all.optOut, 1);
  assert.equal(all.noPhone, 1);

  const subs = broadcastAudience(clients, {
    filterId: "assinantes",
    subscriberIds: new Set(["2"]),
    recentIds: new Set(),
    candidate,
    phoneOk,
  });
  assert.equal(subs.send.length, 0);
  assert.equal(subs.optOut, 1);

  const picked = broadcastAudience(clients, {
    filterId: "escolhidos",
    subscriberIds: new Set(),
    recentIds: new Set(["1"]),
    explicitIds: ["1", "3"],
    candidate,
    phoneOk,
  });
  assert.deepEqual(picked.send.map((c) => c.id), ["1"]);
  assert.equal(picked.noPhone, 1);
  assert.equal(broadcastFilterById("todos")?.label, "Todos com WhatsApp");
  assert.equal(broadcastFilterById("outro"), null);
});

test("a lista confirmada muda se a mensagem ou os ids mudam", () => {
  const a = audienceKey("escolhidos", " Oi ", ["b", "a"]);
  const b = audienceKey("escolhidos", "Oi", ["a", "b"]);
  assert.equal(a, b);
  assert.notEqual(a, audienceKey("todos", "Oi", ["a", "b"]));
  const ids = parseExplicitIds(["not-a-uuid"]);
  assert.equal(ids.ok, false);
  const ok = parseExplicitIds(["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"]);
  assert.equal(ok.ok, true);
  assert.equal(ok.ids.length, 1);
});

test("horário elegível é confirmado e dentro da janela", () => {
  assert.equal(appointmentEligible("CONFIRMED", 1_500, 1_000, 2_000), true);
  assert.equal(appointmentEligible("CANCELLED", 1_500, 1_000, 2_000), false);
  assert.equal(appointmentEligible("CONFIRMED", 500, 1_000, 2_000), false);
  assert.equal(appointmentEligible("CONFIRMED", 2_000, 1_000, 2_000), false);
});

test("o gateway ritma e usa os mesmos tetos do app", () => {
  assert.equal(PACED_HOURLY_LIMIT, DISPARO_HOURLY_LIMIT);
  assert.equal(PACED_DAILY_LIMIT, DISPARO_DAILY_LIMIT);
  assert.equal(PACED_MIN_GAP_MS, DISPARO_MIN_GAP_MS);
  assert.equal(PACED_MAX_WAIT_MS, DISPARO_MAX_WAIT_MS);

  const now = 1_000_000;
  assert.deepEqual(paceDecision({ stamps: [], lastAttemptAt: 0 }, now), { ok: true, waitMs: 0 });
  const gap = paceDecision({ stamps: [], lastAttemptAt: now - 1_000 }, now);
  assert.equal(gap.ok, true);
  assert.equal(gap.waitMs, DISPARO_MIN_GAP_MS - 1_000);

  const stamps = Array.from({ length: DISPARO_HOURLY_LIMIT }, (_, i) => now - i * 1_000);
  const hourly = paceDecision({ stamps, lastAttemptAt: 0 }, now);
  assert.equal(hourly.ok, false);
  assert.equal(hourly.reason, "hourly");

  const old = now - 20 * 60 * 60 * 1000;
  const dailyStamps = Array.from({ length: DISPARO_DAILY_LIMIT }, () => old);
  const daily = paceDecision({ stamps: dailyStamps, lastAttemptAt: 0 }, now);
  assert.equal(daily.ok, false);
  assert.equal(daily.reason, "daily");
});

test("o SQL não entrega o pacote sem status active e não mexe no lembrete automático", () => {
  const sql = fs.readFileSync(new URL("../supabase/schema-76-disparos-whatsapp.sql", import.meta.url), "utf8");
  assert.match(sql, /status in \('requested', 'active', 'canceled'\)/);
  assert.match(sql, /tenant_addon_is_active/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /grant select, insert on table public\.tenant_addon_requests to authenticated/);
  assert.doesNotMatch(sql, /grant (update|delete|, update|, delete)[^;]*tenant_addon_requests to authenticated/i);
  assert.match(sql, /price_brl = 19\.90/);
  assert.doesNotMatch(sql, /alter table public\.appointment_reminders/);
  assert.doesNotMatch(sql, /appointment_reminder_enabled/);
  assert.match(sql, /A barbearia não altera o pacote Disparos/);
});

console.log(`\n${passed} testes`);
