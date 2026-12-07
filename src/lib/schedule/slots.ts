import { saoPauloDayKey, saoPauloDayRange } from "@/lib/datetime";

/**
 * Motor único de geração de horários da agenda (client + server).
 * Regra de negócio: os slots vão do início até o FECHAMENTO inclusive
 * (`t <= endMin`), permitindo que o serviço passe do fim do expediente —
 * quem decide atender é a barbearia. Passo padrão de 30 min.
 *
 * Ocupação: janelas [start, end) de bloqueios/folgas e de agendamentos
 * (duração do serviço). Um horário só aparece se o intervalo
 * [t, t + needMin) não cruza nenhuma janela ocupada.
 */

export interface SlotWindow {
  startMin: number;
  endMin: number;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const minToHHMM = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
export const hhmmToMin = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** True se o intervalo [start, end) cruza alguma janela bloqueada. */
export function rangeOverlaps(startMin: number, endMin: number, blocked: SlotWindow[]) {
  return blocked.some((b) => startMin < b.endMin && endMin > b.startMin);
}

/** True se o instante `t` cai dentro de alguma janela bloqueada. */
function inBlocked(t: number, blocked: SlotWindow[]) {
  return blocked.some((b) => t >= b.startMin && t < b.endMin);
}

/** Meia-noite de São Paulo do dia civil do instante. Independente do fuso da máquina. */
function saoPauloMidnightMs(day: Date): number {
  return saoPauloDayRange(saoPauloDayKey(day)).start.getTime();
}

/** Converte blocos (timestamptz) para janelas em minutos relativas ao dia de São Paulo. */
export function blocksToWindows(rows: { starts_at: string; ends_at: string }[], day: Date): SlotWindow[] {
  const dayStartMs = saoPauloMidnightMs(day);
  return rows
    .map((r) => ({
      startMin: Math.floor((new Date(r.starts_at).getTime() - dayStartMs) / 60000),
      endMin: Math.ceil((new Date(r.ends_at).getTime() - dayStartMs) / 60000),
    }))
    .filter((b) => b.endMin > b.startMin);
}

/**
 * Gera os horários (HH:MM) de um dia a partir das janelas de trabalho.
 * - `windows`: janelas do barbeiro naquele weekday (1 ou 2 = manhã/tarde com intervalo).
 * - `stepMin`: espaçamento entre horários (default 30).
 * - `needMin`: duração do serviço que se quer encaixar (default = stepMin).
 * - `isToday`/`nowMin`: descarta horários já passados hoje.
 * - `blocked`: janelas ocupadas (folgas + agendamentos com duração), em minutos.
 */
export function buildDaySlots({
  windows,
  stepMin = 30,
  needMin,
  isToday = false,
  nowMin = 0,
  blocked = [],
}: {
  windows: SlotWindow[];
  stepMin?: number;
  needMin?: number;
  isToday?: boolean;
  nowMin?: number;
  blocked?: SlotWindow[];
}): string[] {
  const step = stepMin > 0 ? stepMin : 30;
  const need = needMin && needMin > 0 ? needMin : step;
  const seen = new Set<number>();
  for (const w of windows) {
    if (w.endMin <= w.startMin) continue;
    for (let t = w.startMin; t <= w.endMin; t += step) {
      if (isToday && t <= nowMin) continue;
      if (inBlocked(t, blocked)) continue;
      if (rangeOverlaps(t, t + need, blocked)) continue;
      seen.add(t);
    }
  }
  return [...seen].sort((a, b) => a - b).map(minToHHMM);
}

/** True se [startAt, startAt+needMin) cruza algum bloqueio/agendamento do dia. */
export function slotConflicts(
  startAt: Date,
  needMin: number,
  blocked: SlotWindow[],
  day: Date = startAt
): boolean {
  const dayStartMs = saoPauloMidnightMs(day);
  const startMin = Math.floor((startAt.getTime() - dayStartMs) / 60000);
  const need = needMin > 0 ? needMin : 30;
  return rangeOverlaps(startMin, startMin + need, blocked);
}
