// Testes sem banco dos rótulos e da validação da frequência do plano fixo (#214). Dados fictícios.
// Roda com: node scripts/test-fixed-plan-types.mjs
import assert from "node:assert/strict";
const { parseEveryWeeks, fixedScheduleLabel, fixedScheduleShort, FIXED_EVERY_WEEKS_OPTIONS } = await import("../src/features/admin/fixed-plan-types.ts");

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
console.log(`\n${passed} testes ok`);
