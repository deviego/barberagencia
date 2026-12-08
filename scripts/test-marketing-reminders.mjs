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
  isRemindableAppointment,
  isReminderLead,
  reminderBookingLink,
  reminderDecision,
  reminderDueRange,
  reminderPhone,
  normalizeReminderLead,
} from "../src/features/reminders/rules.ts";
import { formatInSaoPaulo } from "../src/lib/datetime.ts";
import { authorizeReminderJob } from "../src/features/reminders/job-auth.ts";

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

test("janela do lembrete, telefone e texto", () => {
  assert.equal(isReminderLead(60), true);
  assert.equal(isReminderLead(90), false);
  assert.equal(normalizeReminderLead(90), 60);
  const range = reminderDueRange(now, 60);
  assert.equal(range.from.toISOString(), now.toISOString());
  assert.equal(range.to.toISOString(), new Date(now.getTime() + 60 * 60_000).toISOString());

  const inOneHour = new Date(now.getTime() + 60 * 60_000);
  const inThirty = new Date(now.getTime() + 30 * 60_000);
  const past = new Date(now.getTime() - 60_000);
  const tooFar = new Date(now.getTime() + 61 * 60_000);
  const base = {
    status: "CONFIRMED",
    now,
    leadMin: 60,
    phone: "(11) 98888-7777",
    serviceStartedAt: null,
    noShow: false,
  };
  assert.equal(isRemindableAppointment({ ...base, startAt: inOneHour }), true);
  assert.equal(isRemindableAppointment({ ...base, startAt: inThirty }), true);
  assert.equal(isRemindableAppointment({ ...base, startAt: past }), false);
  assert.equal(isRemindableAppointment({ ...base, startAt: tooFar }), false);
  assert.equal(isRemindableAppointment({ ...base, startAt: inThirty, status: "CANCELLED" }), false);
  assert.equal(isRemindableAppointment({ ...base, startAt: inThirty, status: "DONE" }), false);
  assert.equal(isRemindableAppointment({ ...base, startAt: inThirty, status: "REQUESTED" }), false);
  assert.equal(isRemindableAppointment({ ...base, startAt: inThirty, noShow: true }), false);
  assert.equal(isRemindableAppointment({ ...base, startAt: inThirty, serviceStartedAt: now.toISOString() }), false);
  assert.equal(reminderPhone("(11) 98888-7777"), "11988887777");
  assert.equal(reminderPhone("123"), null);
  assert.equal(reminderPhone(""), null);
  assert.equal(reminderPhone("5511988887777"), "5511988887777");

  const time = formatInSaoPaulo("2026-12-08T19:30:00.000Z", "HH:mm");
  assert.equal(time, "16:30");
  const msg = buildReminderMessage({
    shop: "Casa",
    firstName: "Ana",
    service: "Corte",
    time,
    barber: "Leo",
    address: "Rua das Flores, 10",
    link: reminderBookingLink("casa-corte"),
  });
  assert.match(msg, /Oi, Ana!/);
  assert.match(msg, /Casa/);
  assert.match(msg, /às 16:30/);
  assert.match(msg, /com Leo/);
  assert.match(msg, /Corte/);
  assert.match(msg, /Te esperamos!/);
  assert.match(msg, /Rua das Flores, 10/);
  assert.match(msg, /https:\/\/www\.barberagencia\.com\/b\/casa-corte/);
  assert.equal(/hoje/i.test(msg), false);
  assert.equal(reminderBookingLink("casa corte"), null);
  const semBarbeiro = buildReminderMessage({ shop: "Casa", firstName: "", service: "Barba", time: "09:00" });
  assert.equal(semBarbeiro, "Oi! Lembrete: seu horário na Casa é às 09:00. Serviço: Barba. Te esperamos! ✂️");
  assert.equal(/hoje/i.test(semBarbeiro), false);

  const start = "2026-12-08T18:00:00.000Z";
  assert.equal(reminderDecision(null, start), "insert");
  assert.equal(reminderDecision({ status: "SENT", forStartAt: start }, start), "skip");
  assert.equal(reminderDecision({ status: "SENDING", forStartAt: start }, start), "skip");
  assert.equal(reminderDecision({ status: "FAILED", forStartAt: start }, start), "retry");
  assert.equal(reminderDecision({ status: "SENT", forStartAt: "2026-12-08T19:00:00.000Z" }, start), "reset");
  assert.equal(reminderDecision({ status: "SENT", forStartAt: "2026-12-08T15:00:00-03:00" }, start), "skip");
});

test("cron do lembrete exige segredo", () => {
  const env = { CRON_SECRET: "cron-secret", JOBS_TOKEN: "jobs-secret", REPORT_TOKEN: "report-secret" };
  assert.equal(authorizeReminderJob({ jobsTokenHeader: null, authorizationHeader: null, env }), false);
  assert.equal(
    authorizeReminderJob({ jobsTokenHeader: "report-secret", authorizationHeader: null, env }),
    true
  );
  assert.equal(
    authorizeReminderJob({ jobsTokenHeader: null, authorizationHeader: "Bearer cron-secret", env }),
    true
  );
  assert.equal(
    authorizeReminderJob({ jobsTokenHeader: "nope", authorizationHeader: "Bearer nope", env }),
    false
  );
  assert.equal(
    authorizeReminderJob({ jobsTokenHeader: null, authorizationHeader: "Bearer cron-secret", env: {} }),
    false
  );
});

console.log(`\n${passed} testes ok`);
