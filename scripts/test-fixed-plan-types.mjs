// Testes sem banco dos rótulos e da validação da frequência do plano fixo (#214). Dados fictícios.
// Roda com: node scripts/test-fixed-plan-types.mjs
import assert from "node:assert/strict";
const { parseEveryWeeks, fixedScheduleLabel, fixedScheduleShort, FIXED_EVERY_WEEKS_OPTIONS, FIXED_PLAN_MESSAGES, fixedAnchorTooFar, saoPauloToday } = await import("../src/features/admin/fixed-plan-types.ts");

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok - ${name}`); };

test("frequência: só 1 a 4 inteiros", () => {
  for (const n of [1, 2, 3, 4]) assert.equal(parseEveryWeeks(n), n);
  for (const v of [0, 5, 2.5, "2", null, undefined, -1]) assert.equal(parseEveryWeeks(v), null, String(v));
});
test("opções na ordem e com o texto da story", () => {
  assert.deepEqual(FIXED_EVERY_WEEKS_OPTIONS.map((o) => o.label), ["Toda semana", "A cada 2 semanas", "A cada 3 semanas", "A cada 4 semanas"]);
});
test("rótulo do cliente", () => {
  assert.equal(fixedScheduleLabel({ weekday: 2, startMin: 600, everyWeeks: 1 }), "toda terça às 10:00");
  assert.equal(fixedScheduleLabel({ weekday: 2, startMin: 600, everyWeeks: 2 }), "a cada 2 semanas, terça às 10:00");
  assert.equal(fixedScheduleLabel({ weekday: 6, startMin: 545 }), "todo sábado às 09:05");
  assert.equal(fixedScheduleLabel({ weekday: 0, startMin: 480 }), "todo domingo às 08:00");
});
test("resumo curto da ficha", () => {
  assert.equal(fixedScheduleShort({ weekday: 2, startMin: 600, everyWeeks: 2 }), "Ter 10:00 · a cada 2 semanas");
  assert.equal(fixedScheduleShort({ weekday: 2, startMin: 600, everyWeeks: 1 }), "Ter 10:00");
});
test("âncora: até 12 semanas (84 dias) à frente; a partir daí recusada", () => {
  assert.equal(fixedAnchorTooFar("2026-12-08", "2026-12-02"), false);
  assert.equal(fixedAnchorTooFar("2027-02-24", "2026-12-02"), false); // 84 dias
  assert.equal(fixedAnchorTooFar("2027-02-25", "2026-12-02"), true); // 85 dias
  assert.equal(FIXED_PLAN_MESSAGES.anchorTooFar, "Escolha uma data nas próximas 12 semanas.");
});
test("hoje em São Paulo (UTC-3): 01:00 UTC ainda é o dia anterior", () => {
  assert.equal(saoPauloToday(new Date("2026-12-03T01:00:00Z")), "2026-12-02");
  assert.equal(saoPauloToday(new Date("2026-12-03T04:00:00Z")), "2026-12-03");
});
console.log(`\n${passed} testes ok`);
