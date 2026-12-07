// Horário de tela e limites de dia em America/Sao_Paulo. Sem banco e sem rede.
// node scripts/test-datetime.mjs
import assert from "node:assert/strict";
import {
  addSaoPauloDays,
  formatInSaoPaulo,
  formatSaoPauloDay,
  saoPauloDayKey,
  saoPauloDayRange,
  saoPauloWeekday,
} from "../src/lib/datetime.ts";

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

test("19:30Z é 16:30 de 07/12", () => {
  const iso = "2026-12-07T19:30:00Z";
  assert.equal(formatInSaoPaulo(iso, "HH:mm"), "16:30");
  assert.equal(formatInSaoPaulo(iso, "dd/MM"), "07/12");
  assert.equal(saoPauloDayKey(iso), "2026-12-07");
});

test("01:30Z do dia 8 é 22:30 de 07/12", () => {
  const iso = "2026-12-08T01:30:00Z";
  assert.equal(formatInSaoPaulo(iso, "HH:mm"), "22:30");
  assert.equal(formatInSaoPaulo(iso, "dd/MM"), "07/12");
  assert.equal(saoPauloDayKey(iso), "2026-12-07");
});

test("entre 21:00 e meia-noite o dia não pula", () => {
  const late = "2026-12-08T02:30:00Z";
  assert.equal(saoPauloDayKey(late), "2026-12-07");
  assert.equal(formatInSaoPaulo(late, "EEEE, dd 'de' MMMM"), "segunda-feira, 07 de dezembro");
  assert.equal(saoPauloDayKey("2026-12-08T03:00:00.000Z"), "2026-12-08");
});

test("o dia 07/12 vai de 03:00Z a 03:00Z do dia seguinte", () => {
  const { start, end } = saoPauloDayRange("2026-12-07");
  assert.equal(start.toISOString(), "2026-12-07T03:00:00.000Z");
  assert.equal(end.toISOString(), "2026-12-08T03:00:00.000Z");
  const late = new Date("2026-12-08T01:30:00Z");
  assert.equal(late >= start && late < end, true);
  assert.equal(saoPauloWeekday("2026-12-07"), 1);
  assert.equal(addSaoPauloDays("2026-12-07", 1), "2026-12-08");
  assert.equal(formatSaoPauloDay("2026-12-07", "dd/MM"), "07/12");
});

test("minutos do dia contam a partir da meia-noite de São Paulo", () => {
  const iso = "2026-12-07T22:00:00.000Z";
  assert.equal(formatInSaoPaulo(iso, "HH:mm"), "19:00");
  const start = saoPauloDayRange(saoPauloDayKey(iso)).start.getTime();
  const minutes = Math.floor((new Date(iso).getTime() - start) / 60000);
  assert.equal(minutes, 19 * 60);
});

console.log(`\n${passed} testes ok`);
