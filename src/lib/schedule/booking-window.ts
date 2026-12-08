import { addSaoPauloDays, addSaoPauloMonths, saoPauloDayKey, saoPauloWeekday } from "@/lib/datetime";

/**
 * Janela em que o cliente pode marcar.
 * A unidade não tem prazo de antecedência (nada em tenant_settings). `null` = qualquer data futura.
 * Datas passadas ficam bloqueadas nos dois casos. O fuso dos limites é America/Sao_Paulo.
 */

export const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidDayKey(key: string): boolean {
  const m = DAY_KEY.exec(key);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
  const utc = new Date(Date.UTC(y, mo - 1, d));
  return utc.getUTCFullYear() === y && utc.getUTCMonth() === mo - 1 && utc.getUTCDate() === d;
}

/** Diferença em dias civis (to − from). Independente do fuso da máquina. */
export function dayDiff(fromKey: string, toKey: string): number {
  const ms = Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/**
 * Dias depois de hoje que ainda podem ser marcados.
 * null / vazio / inválido = sem prazo. 0 = só hoje. 6 = a faixa antiga de 7 dias (hoje inclusive).
 */
export function resolveBookingHorizonDays(raw: unknown): number | null {
  if (raw == null || raw === "") return null;
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw.trim()) : Number.NaN;
  if (!Number.isInteger(n) || n < 0 || n > 3660) return null;
  return n;
}

/** Último dia civil inclusive, ou null quando não há prazo. */
export function maxBookableDayKey(todayKey: string, horizonDays: number | null): string | null {
  if (horizonDays == null) return null;
  return addSaoPauloDays(todayKey, horizonDays);
}

export function isBookableDay(dayKey: string, todayKey: string, horizonDays: number | null): boolean {
  if (!isValidDayKey(dayKey) || !isValidDayKey(todayKey)) return false;
  if (dayKey < todayKey) return false;
  const maxDay = maxBookableDayKey(todayKey, resolveBookingHorizonDays(horizonDays));
  if (maxDay && dayKey > maxDay) return false;
  return true;
}

/** Página de 7 dias a partir de hoje. Página 0 é a faixa que a tela mostrava fixa. */
export function weekPageDays(todayKey: string, page: number): string[] {
  const start = addSaoPauloDays(todayKey, Math.max(0, page) * 7);
  return Array.from({ length: 7 }, (_, i) => addSaoPauloDays(start, i));
}

export function pageForDay(todayKey: string, dayKey: string): number {
  const diff = dayDiff(todayKey, dayKey);
  if (diff <= 0) return 0;
  return Math.floor(diff / 7);
}

export function canAdvanceWeek(todayKey: string, page: number, horizonDays: number | null): boolean {
  const maxDay = maxBookableDayKey(todayKey, resolveBookingHorizonDays(horizonDays));
  if (!maxDay) return true;
  return addSaoPauloDays(todayKey, (page + 1) * 7) <= maxDay;
}

export type MonthCell = { dayKey: string; inMonth: boolean };

/** Grade do mês (domingo na primeira coluna), com os dias do mês vizinho só para completar a semana. */
export function monthGrid(monthKey: string): MonthCell[] {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return [];
  const start = `${monthKey}-01`;
  if (!isValidDayKey(start)) return [];
  const cells: MonthCell[] = [];
  const lead = saoPauloWeekday(start);
  for (let i = 0; i < lead; i++) cells.push({ dayKey: addSaoPauloDays(start, i - lead), inMonth: false });
  const nextStart = `${addSaoPauloMonths(monthKey, 1)}-01`;
  let cursor = start;
  while (cursor < nextStart) {
    cells.push({ dayKey: cursor, inMonth: true });
    cursor = addSaoPauloDays(cursor, 1);
  }
  while (cells.length % 7 !== 0) {
    cells.push({ dayKey: cursor, inMonth: false });
    cursor = addSaoPauloDays(cursor, 1);
  }
  return cells;
}

export function canGoPrevMonth(monthKey: string, todayKey: string): boolean {
  return monthKey > todayKey.slice(0, 7);
}

export function canGoNextMonth(monthKey: string, todayKey: string, horizonDays: number | null): boolean {
  const maxDay = maxBookableDayKey(todayKey, resolveBookingHorizonDays(horizonDays));
  if (!maxDay) return true;
  return `${addSaoPauloMonths(monthKey, 1)}-01` <= maxDay;
}

/**
 * Recusa data passada e horário que já passou. Sem prazo (horizonDays null), qualquer futuro vale —
 * inclusive depois dos 7 dias que a faixa antiga mostrava.
 */
export function bookingStartError(startAt: string, now: Date, horizonDays: number | null = null): string | null {
  const start = new Date(startAt);
  if (Number.isNaN(start.getTime())) return "Horário inválido.";
  const todayKey = saoPauloDayKey(now);
  const dayKey = saoPauloDayKey(start);
  if (!isValidDayKey(dayKey)) return "Horário inválido.";
  if (dayKey < todayKey) return "Não é possível agendar em uma data passada.";
  const maxDay = maxBookableDayKey(todayKey, resolveBookingHorizonDays(horizonDays));
  if (maxDay && dayKey > maxDay) return "Essa data passa do prazo de agendamento da barbearia.";
  if (start.getTime() <= now.getTime()) return "Esse horário já passou. Escolha outro.";
  return null;
}
