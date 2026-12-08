// Janela de datas do agendamento do cliente. Sem banco e sem rede.
// Roda com: node --test scripts/lib/booking-window.test.mjs
import { test } from "node:test";
import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src");
registerHooks({
  resolve(specifier, context, next) {
    let target = null;
    if (specifier.startsWith("@/")) target = path.join(SRC, specifier.slice(2));
    else if (specifier.startsWith(".") && context.parentURL?.endsWith(".ts")) {
      target = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    }
    if (target && !path.extname(target)) {
      for (const ext of [".ts", "/index.ts"]) {
        if (existsSync(target + ext)) return next(pathToFileURL(target + ext).href, context);
      }
    }
    return next(specifier, context);
  },
});

const { saoPauloDateTime, saoPauloDayKey, saoPauloWeekday } = await import("@/lib/datetime");
const {
  bookingStartError,
  canAdvanceWeek,
  isBookableDay,
  monthGrid,
  pageForDay,
  resolveBookingHorizonDays,
  weekPageDays,
} = await import("@/lib/schedule/booking-window");

const TODAY = "2026-12-09";
const NOW = new Date("2026-12-09T15:00:00.000Z"); // 12:00 em São Paulo

test("09:00 em São Paulo é 12:00Z", () => {
  assert.equal(saoPauloDateTime("2026-12-09", "09:00").toISOString(), "2026-12-09T12:00:00.000Z");
  assert.equal(saoPauloDayKey(saoPauloDateTime("2026-12-09", "23:30")), "2026-12-09");
});

test("sem prazo, o dia seguinte à faixa antiga de 7 dias continua livre", () => {
  assert.equal(resolveBookingHorizonDays(null), null);
  assert.equal(resolveBookingHorizonDays(""), null);
  assert.equal(resolveBookingHorizonDays("abc"), null);
  assert.equal(isBookableDay("2026-12-08", TODAY, null), false);
  assert.equal(isBookableDay(TODAY, TODAY, null), true);
  // 9 a 15 = os 7 dias de antes; 16 era o primeiro que a faixa escondia.
  assert.equal(isBookableDay("2026-12-15", TODAY, null), true);
  assert.equal(isBookableDay("2026-12-16", TODAY, null), true);
  assert.equal(isBookableDay("2027-03-09", TODAY, null), true);
  assert.equal(bookingStartError(saoPauloDateTime("2026-12-16", "09:30").toISOString(), NOW, null), null);
  assert.equal(bookingStartError(saoPauloDateTime("2027-06-01", "18:00").toISOString(), NOW, null), null);
});

test("prazo configurado corta o futuro e preserva a faixa de 7 dias quando é 6", () => {
  assert.equal(resolveBookingHorizonDays(6), 6);
  assert.equal(resolveBookingHorizonDays("30"), 30);
  assert.equal(isBookableDay("2026-12-15", TODAY, 6), true);
  assert.equal(isBookableDay("2026-12-16", TODAY, 6), false);
  assert.equal(
    bookingStartError(saoPauloDateTime("2026-12-16", "09:00").toISOString(), NOW, 6),
    "Essa data passa do prazo de agendamento da barbearia."
  );
  // Prazo de 6 dias depois de hoje cobre exatamente a página 0; a próxima semana começa no dia 7.
  assert.equal(canAdvanceWeek(TODAY, 0, 6), false);
  assert.equal(canAdvanceWeek(TODAY, 0, 7), true);
  assert.equal(canAdvanceWeek(TODAY, 0, null), true);
  assert.equal(canAdvanceWeek(TODAY, 0, 0), false);
});

test("data passada e horário de hoje que já passou são recusados", () => {
  assert.equal(
    bookingStartError(saoPauloDateTime("2026-12-08", "18:00").toISOString(), NOW, null),
    "Não é possível agendar em uma data passada."
  );
  assert.equal(
    bookingStartError(saoPauloDateTime("2026-12-09", "11:00").toISOString(), NOW, null),
    "Esse horário já passou. Escolha outro."
  );
  assert.equal(bookingStartError("não-é-data", NOW, null), "Horário inválido.");
});

test("a semana anda de 7 em 7 a partir de hoje, inclusive na virada do ano", () => {
  assert.deepEqual(weekPageDays(TODAY, 0), [
    "2026-12-09",
    "2026-12-10",
    "2026-12-11",
    "2026-12-12",
    "2026-12-13",
    "2026-12-14",
    "2026-12-15",
  ]);
  assert.equal(weekPageDays(TODAY, 1)[0], "2026-12-16");
  assert.equal(pageForDay(TODAY, "2026-12-15"), 0);
  assert.equal(pageForDay(TODAY, "2026-12-16"), 1);
  assert.equal(weekPageDays("2026-12-30", 1)[0], "2027-01-06");
});

test("dezembro de 2026 começa na terça e o dia 9 é quarta", () => {
  assert.equal(saoPauloWeekday("2026-12-01"), 2);
  assert.equal(saoPauloWeekday("2026-12-09"), 3);
  const cells = monthGrid("2026-12");
  assert.equal(cells[0].inMonth, false);
  assert.equal(cells[1].inMonth, false);
  assert.equal(cells[2].dayKey, "2026-12-01");
  assert.equal(cells.filter((c) => c.inMonth).length, 31);
  assert.equal(cells.length % 7, 0);
});
