/** Regras puras do lembrete de horário (sem banco). */

export const REMINDER_LEAD_MINUTES = [60, 120, 1440] as const;
export type ReminderLeadMin = (typeof REMINDER_LEAD_MINUTES)[number];

/** Folga da janela: o cron do gateway roda a cada 10 min. */
export const REMINDER_SLACK_MIN = 20;
export const REMINDER_RUN_CAP = 80;

export function isReminderLead(value: unknown): value is ReminderLeadMin {
  return (REMINDER_LEAD_MINUTES as readonly number[]).includes(Number(value));
}

export function normalizeReminderLead(value: unknown): ReminderLeadMin {
  return isReminderLead(value) ? value : 120;
}

/**
 * Horários confirmados cujo início cai na faixa [agora + antecedência − folga, agora + antecedência].
 */
export function reminderDueRange(now: Date, leadMin: number, slackMin = REMINDER_SLACK_MIN): { from: Date; to: Date } {
  const target = now.getTime() + leadMin * 60_000;
  return { from: new Date(target - slackMin * 60_000), to: new Date(target) };
}

export function reminderLeadLabel(leadMin: number): string {
  if (leadMin === 60) return "1 hora antes";
  if (leadMin === 1440) return "24 horas antes";
  return "2 horas antes";
}

export function buildReminderMessage(input: {
  shop: string;
  firstName: string;
  service: string;
  when: string;
  barber?: string | null;
}): string {
  const nome = input.firstName ? `, ${input.firstName}` : "";
  const barber = input.barber ? ` · com ${input.barber}` : "";
  return (
    `✂️ *${input.shop}*\n` +
    `Olá${nome}! Lembrete do seu horário.\n\n` +
    `📋 Serviço: *${input.service}*\n` +
    `📅 ${input.when}${barber}\n\n` +
    `Se não puder vir, cancele pelo app com antecedência.`
  );
}
