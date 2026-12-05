/**
 * Plano fixo com frequência (#214, story #209). Contrato compartilhado entre o back e as telas.
 * Puro: sem servidor nem banco.
 */

export type FixedEveryWeeks = 1 | 2 | 3 | 4;

/** Entrada do horário fixo, usada por activateFixedPlan, approveFixedPlanRequest e changeFixedPlanSlot. */
export type FixedSlotInput = {
  /** 0 = domingo … 6 = sábado. */
  weekday: number;
  /** Minutos desde 00:00. */
  startMin: number;
  barberId: string;
  /** Padrão 1 ("Toda semana"). */
  everyWeeks?: FixedEveryWeeks;
  /** "YYYY-MM-DD" do primeiro horário. Vazio: o servidor usa a próxima ocorrência do dia/hora. */
  anchorDate?: string | null;
};

export const FIXED_EVERY_WEEKS_OPTIONS = [
  { value: 1, label: "Toda semana" },
  { value: 2, label: "A cada 2 semanas" },
  { value: 3, label: "A cada 3 semanas" },
  { value: 4, label: "A cada 4 semanas" },
] as const;

export const FIXED_PLAN_MESSAGES = {
  frequency: "Frequência",
  firstSlot: "Primeiro horário",
  invalidFrequency: "Escolha uma frequência válida.",
  anchorWeekday: "O primeiro horário precisa cair no dia escolhido.",
  anchorPast: "O primeiro horário precisa ser hoje ou depois.",
  invalidDate: "Data inválida.",
  anchorTooFar: "Escolha uma data nas próximas 12 semanas.",
} as const;

const WEEKDAY_LONG = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const WEEKDAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const hhmm = (min: number) => `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** Primeiro horário (âncora) no máximo 12 semanas à frente; conferido só na server action. */
export const FIXED_ANCHOR_MAX_WEEKS = 12;

/** Data de hoje em São Paulo, no formato AAAA-MM-DD. */
export function saoPauloToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Horário fixo já salvo na assinatura (para o aviso da tela). */
export interface SavedFixedSlot {
  weekday: number | null;
  startMin: number | null;
  anchorDate: string | null;
}

/**
 * Primeiro horário que o servidor usa quando o dono não escolhe data (schema-67), em São Paulo:
 * com dia e hora iguais aos salvos, segue a sequência da âncora atual; senão, a próxima ocorrência.
 */
export function fixedFirstYmd(
  slot: { weekday: number; startMin: number; everyWeeks: number },
  saved?: SavedFixedSlot | null,
  now: Date = new Date()
): string {
  const today = saoPauloToday(now);
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .format(now)
    .split(":")
    .map(Number);
  const passed = slot.startMin <= h * 60 + m;
  const day = new Date(`${today}T12:00:00Z`);
  const keep = saved?.anchorDate && saved.weekday === slot.weekday && saved.startMin === slot.startMin;
  const first = keep ? new Date(`${saved.anchorDate}T12:00:00Z`) : new Date(day);
  if (!keep) first.setUTCDate(first.getUTCDate() + ((slot.weekday - day.getUTCDay() + 7) % 7));
  const step = 7 * slot.everyWeeks;
  while (first < day || (first.getTime() === day.getTime() && passed)) first.setUTCDate(first.getUTCDate() + step);
  return first.toISOString().slice(0, 10);
}

/** true se a âncora (AAAA-MM-DD) passa de 12 semanas depois de hoje (AAAA-MM-DD). */
export function fixedAnchorTooFar(anchor: string, today: string): boolean {
  const days = (Date.parse(`${anchor}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000;
  return days > FIXED_ANCHOR_MAX_WEEKS * 7;
}

/** Frequência válida (1 a 4, inteira) ou null. */
export function parseEveryWeeks(v: unknown): FixedEveryWeeks | null {
  return v === 1 || v === 2 || v === 3 || v === 4 ? v : null;
}

/** "toda terça às 10:00" · "todo sábado às 10:00" · "a cada 2 semanas, terça às 10:00" */
export function fixedScheduleLabel(s: { weekday: number; startMin: number; everyWeeks?: number | null }): string {
  const day = WEEKDAY_LONG[s.weekday] ?? "";
  const n = s.everyWeeks ?? 1;
  // "todo" para sábado e domingo, "toda" para os outros dias.
  const every = s.weekday === 0 || s.weekday === 6 ? "todo" : "toda";
  return n > 1 ? `a cada ${n} semanas, ${day} às ${hhmm(s.startMin)}` : `${every} ${day} às ${hhmm(s.startMin)}`;
}

/** "Ter 10:00 · a cada 2 semanas" · "Ter 10:00" */
export function fixedScheduleShort(s: { weekday: number; startMin: number; everyWeeks?: number | null }): string {
  const base = `${WEEKDAY_SHORT[s.weekday] ?? ""} ${hhmm(s.startMin)}`;
  const n = s.everyWeeks ?? 1;
  return n > 1 ? `${base} · a cada ${n} semanas` : base;
}
