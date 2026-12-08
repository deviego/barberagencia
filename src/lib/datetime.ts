import { formatInTimeZone, fromZonedTime } from "date-fns-tz";
import { ptBR } from "date-fns/locale";

/** Fuso da operação. O servidor (Vercel) roda em UTC; a tela e as mensagens não. */
export const SAO_PAULO_TZ = "America/Sao_Paulo";

type Instant = Date | string | number;

/** Formata um instante em America/Sao_Paulo, com os tokens do date-fns e o locale pt-BR. */
export function formatInSaoPaulo(input: Instant, pattern: string): string {
  return formatInTimeZone(input, SAO_PAULO_TZ, pattern, { locale: ptBR });
}

/** Dia civil yyyy-MM-dd do instante em São Paulo. */
export function saoPauloDayKey(input: Instant = new Date()): string {
  return formatInTimeZone(input, SAO_PAULO_TZ, "yyyy-MM-dd");
}

/** Mês civil yyyy-MM do instante em São Paulo. */
export function saoPauloMonthKey(input: Instant = new Date()): string {
  return formatInTimeZone(input, SAO_PAULO_TZ, "yyyy-MM");
}

/** Soma dias civis a uma chave yyyy-MM-dd. Não depende do fuso da máquina. */
export function addSaoPauloDays(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  const mm = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(utc.getUTCDate()).padStart(2, "0");
  return `${utc.getUTCFullYear()}-${mm}-${dd}`;
}

/** Soma meses civis a uma chave yyyy-MM. */
export function addSaoPauloMonths(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split("-").map(Number);
  const utc = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${utc.getUTCFullYear()}-${String(utc.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** 0 = domingo … 6 = sábado, para um dia civil. */
export function saoPauloWeekday(dayKey: string): number {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** [início, fim) do dia civil em São Paulo, como instantes UTC. */
export function saoPauloDayRange(dayKey: string): { start: Date; end: Date } {
  return {
    start: fromZonedTime(`${dayKey}T00:00:00`, SAO_PAULO_TZ),
    end: fromZonedTime(`${addSaoPauloDays(dayKey, 1)}T00:00:00`, SAO_PAULO_TZ),
  };
}

/** Semana de domingo a domingo (fim exclusivo), no calendário de São Paulo. */
export function saoPauloWeekRange(dayKey: string): { startKey: string; start: Date; end: Date } {
  const startKey = addSaoPauloDays(dayKey, -saoPauloWeekday(dayKey));
  return {
    startKey,
    start: fromZonedTime(`${startKey}T00:00:00`, SAO_PAULO_TZ),
    end: fromZonedTime(`${addSaoPauloDays(startKey, 7)}T00:00:00`, SAO_PAULO_TZ),
  };
}

/** Mês civil que contém o dia, [dia 1, dia 1 do mês seguinte). */
export function saoPauloMonthRange(dayKey: string): { startKey: string; start: Date; end: Date } {
  const monthKey = dayKey.slice(0, 7);
  const startKey = `${monthKey}-01`;
  const endKey = `${addSaoPauloMonths(monthKey, 1)}-01`;
  return {
    startKey,
    start: fromZonedTime(`${startKey}T00:00:00`, SAO_PAULO_TZ),
    end: fromZonedTime(`${endKey}T00:00:00`, SAO_PAULO_TZ),
  };
}

/** Rótulo de um dia civil (não de um instante). Meio-dia evita a virada. */
export function formatSaoPauloDay(dayKey: string, pattern: string): string {
  return formatInTimeZone(fromZonedTime(`${dayKey}T12:00:00`, SAO_PAULO_TZ), SAO_PAULO_TZ, pattern, { locale: ptBR });
}

/** Minutos desde meia-noite em São Paulo (para esconder horário que já passou). */
export function saoPauloNowMinutes(input: Instant = new Date()): number {
  const [h, m] = formatInTimeZone(input, SAO_PAULO_TZ, "H:m").split(":").map(Number);
  return h * 60 + m;
}

/**
 * Instante UTC de um horário de parede em São Paulo.
 * `hhmm` é "HH:MM" (ex.: "09:00" no dia civil `dayKey`).
 */
export function saoPauloDateTime(dayKey: string, hhmm: string): Date {
  return fromZonedTime(`${dayKey}T${hhmm}:00`, SAO_PAULO_TZ);
}
