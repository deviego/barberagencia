// Regras de campanha e de lembrete de horário. Sem banco e sem rede.
// node scripts/test-marketing-reminders.mjs
import assert from "node:assert/strict";
import {
  campaignDestination,
  clientInSegment,
  isBirthday,
  isCampaignCandidate,
  segmentByIdOrLabel,
  withOptOutLine,
  escapeHtml,
  CAMPAIGN_OPT_OUT_LINE,
} from "../src/features/marketing/rules.ts";
import {
  buildReminderMessage,
  isReminderLead,
  reminderDueRange,
  normalizeReminderLead,
} from "../src/features/reminders/rules.ts";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

const now = new Date("2026-12-05T15:00:00-03:00");

test("aniversário usa o dia em São Paulo", () => {
  assert.equal(isBirthday("1990-12-05", now), true);
  assert.equal(isBirthday("1990-12-06", now), false);
  assert.equal(isBirthday(null, now), false);
});

test("segmentos: assinante, avulso, inativo e aniversariante", () => {
  const base = {
    id: "c1",
    name: "Ana Souza",
    phone: "11999998888",
    email: "ana@example.com",
    marketingOptOut: false,
    birthDate: "1990-12-05",
    active: true,
    status: "ACTIVE",
  };
  const ctx = { now, subscriberIds: new Set(["c1"]), recentIds: new Set(["c1"]) };
  assert.equal(clientInSegment(base, "assinantes", ctx), true);
  assert.equal(clientInSegment(base, "avulsos", ctx), false);
  assert.equal(clientInSegment(base, "inativos_60", ctx), false);
  assert.equal(clientInSegment({ ...base, id: "c2" }, "inativos_60", ctx), true);
  assert.equal(clientInSegment(base, "aniversariantes", ctx), true);
  assert.equal(isCampaignCandidate({ active: false, status: "ACTIVE" }), false);
  assert.equal(isCampaignCandidate({ active: true, status: "INVITED" }), false);
});

test("descadastro e canal", () => {
  const client = { phone: "(11) 98888-7777", email: "a@b.co", marketingOptOut: false };
  assert.deepEqual(campaignDestination(client, true), { kind: "send", channel: "whatsapp", recipient: "11988887777" });
  assert.equal(campaignDestination({ ...client, marketingOptOut: true }, true).kind, "skip");
  assert.deepEqual(campaignDestination({ ...client, phone: "" }, false), { kind: "send", channel: "email", recipient: "a@b.co" });
  assert.equal(campaignDestination({ phone: "123", email: "", marketingOptOut: false }, true).reason, "no_contact");
});

test("confirmação de segmento e rodapé", () => {
  assert.equal(segmentByIdOrLabel("Avulsos")?.id, "avulsos");
  assert.equal(segmentByIdOrLabel("nao-existe"), null);
  const text = withOptOutLine("Oi");
  assert.ok(text.includes(CAMPAIGN_OPT_OUT_LINE));
  assert.equal(withOptOutLine(text), text);
  assert.equal(escapeHtml(`<b>a&b</b>`), "&lt;b&gt;a&amp;b&lt;/b&gt;");
});

test("janela do lembrete e texto", () => {
  assert.equal(isReminderLead(60), true);
  assert.equal(isReminderLead(90), false);
  assert.equal(normalizeReminderLead(90), 120);
  const range = reminderDueRange(now, 120, 20);
  assert.equal(range.to.toISOString(), new Date(now.getTime() + 120 * 60_000).toISOString());
  assert.equal(range.from.toISOString(), new Date(now.getTime() + 100 * 60_000).toISOString());
  const msg = buildReminderMessage({ shop: "Casa", firstName: "Ana", service: "Corte", when: "sábado às 10:00", barber: "Leo" });
  assert.match(msg, /Casa/);
  assert.match(msg, /Ana/);
  assert.match(msg, /Corte/);
  assert.match(msg, /Leo/);
});

console.log(`\n${passed} testes ok`);
