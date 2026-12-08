/** Regras puras do lembrete de horário (sem banco). */

export const REMINDER_LEAD_MINUTES = [60, 120, 1440] as const;
export type ReminderLeadMin = (typeof REMINDER_LEAD_MINUTES)[number];

/** Padrão do produto: cerca de 1 hora antes. A barbearia pode escolher 2 h ou 24 h. */
export const DEFAULT_REMINDER_LEAD_MIN: ReminderLeadMin = 60;

/** Teto de envios por execução, para a função não estourar o tempo. */
export const REMINDER_RUN_CAP = 80;

/** Horário confirmado. Cancelado, concluído, expirado ou só solicitado não entra. */
export const REMINDER_APPOINTMENT_STATUS = "CONFIRMED";

export const REMINDER_BOOKING_ORIGIN = "https://www.barberagencia.com";

export function isReminderLead(value: unknown): value is ReminderLeadMin {
  return (REMINDER_LEAD_MINUTES as readonly number[]).includes(Number(value));
}

export function normalizeReminderLead(value: unknown): ReminderLeadMin {
  return isReminderLead(value) ? value : DEFAULT_REMINDER_LEAD_MIN;
}

/**
 * Horários que ainda vão começar e cabem na antecedência.
 * A faixa é (agora, agora + antecedência]: um cron a cada 10 min pega o horário
 * quando ele entra na janela (cerca de 1 h antes, no padrão) e, se uma execução
 * falhar, a seguinte ainda alcança enquanto o horário não passou.
 */
export function reminderDueRange(now: Date, leadMin: number): { from: Date; to: Date } {
  const lead = isReminderLead(leadMin) ? leadMin : DEFAULT_REMINDER_LEAD_MIN;
  return { from: new Date(now.getTime()), to: new Date(now.getTime() + lead * 60_000) };
}

export function isInsideReminderWindow(startAt: Date, now: Date, leadMin: number): boolean {
  const range = reminderDueRange(now, leadMin);
  const start = startAt.getTime();
  return start > range.from.getTime() && start <= range.to.getTime();
}

/** DDD + número (10 ou 11) ou com DDI 55 (12 ou 13). O gateway prefixa 55 quando falta. */
export function reminderPhone(phone: string | null | undefined): string | null {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length === 10 || digits.length === 11) return digits;
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith("55")) return digits;
  return null;
}

export function reminderFirstName(name: string | null | undefined): string {
  const first = (name ?? "").trim().split(/\s+/)[0] ?? "";
  return first;
}

export function reminderLeadLabel(leadMin: number): string {
  if (leadMin === 60) return "1 hora antes";
  if (leadMin === 1440) return "24 horas antes";
  return "2 horas antes";
}

export function reminderBookingLink(subdomain: string | null | undefined): string | null {
  const slug = (subdomain ?? "").trim();
  if (!/^[a-z0-9-]+$/i.test(slug)) return null;
  return `${REMINDER_BOOKING_ORIGIN}/b/${encodeURIComponent(slug)}`;
}

function oneLine(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

/**
 * Texto curto, em pt-BR. A hora já vem em HH:mm no fuso da barbearia.
 * Não usa "hoje": o cron pode alcançar um horário que não é o dia corrente.
 */
export function buildReminderMessage(input: {
  shop: string;
  firstName: string;
  service: string;
  time: string;
  barber?: string | null;
  address?: string | null;
  link?: string | null;
}): string {
  const shop = oneLine(input.shop) || "barbearia";
  const nome = oneLine(input.firstName);
  const hello = nome ? `Oi, ${nome}!` : "Oi!";
  const service = oneLine(input.service) || "atendimento";
  const time = oneLine(input.time);
  const barber = oneLine(input.barber);
  const withBarber = barber ? ` com ${barber}` : "";
  const lines = [
    `${hello} Lembrete: seu horário na ${shop} é às ${time}${withBarber}. Serviço: ${service}. Te esperamos! ✂️`,
  ];
  const address = oneLine(input.address);
  if (address) lines.push(address);
  const link = oneLine(input.link);
  if (link) lines.push(link);
  return lines.join("\n");
}

export type ReminderClaim = {
  status: string;
  /** start_at para o qual o lembrete foi gravado. Null = schema antiga, sem a coluna. */
  forStartAt: string | null;
};

export type ReminderDecision = "insert" | "retry" | "reset" | "skip";

export function sameInstant(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  if (Number.isNaN(ta) || Number.isNaN(tb)) return a === b;
  return ta === tb;
}

/**
 * insert: ainda não há linha.
 * retry: a tentativa anterior falhou para este mesmo horário (não chegou a enviar).
 * reset: o horário mudou — o lembrete antigo não vale.
 * skip: já enviado ou em envio para este horário.
 */
export function reminderDecision(existing: ReminderClaim | null, startAt: string): ReminderDecision {
  if (!existing) return "insert";
  if (!existing.forStartAt || !sameInstant(existing.forStartAt, startAt)) return "reset";
  if (existing.status === "FAILED") return "retry";
  return "skip";
}

export function isRemindableAppointment(input: {
  status: string;
  startAt: Date;
  now: Date;
  leadMin: number;
  phone: string | null;
  serviceStartedAt?: string | null;
  noShow?: boolean | null;
}): boolean {
  if (input.status !== REMINDER_APPOINTMENT_STATUS) return false;
  if (input.noShow) return false;
  if (input.serviceStartedAt) return false;
  if (!reminderPhone(input.phone)) return false;
  return isInsideReminderWindow(input.startAt, input.now, input.leadMin);
}
