/** Regras puras de campanha (sem banco). */

export const MARKETING_BATCH = 15;
export const MARKETING_HOURLY_LIMIT = 30;
export const MARKETING_HOURLY_WINDOW_SECONDS = 60 * 60;
export const MARKETING_MESSAGE_MAX = 800;
export const AUDIENCE_CAP = 2000;

export const CAMPAIGN_OPT_OUT_LINE =
  "Se não quiser receber campanhas, peça à barbearia para descadastrar.";

export const SEGMENTS = [
  { id: "inativos_60", label: "Inativos 60+ dias", segmented: false },
  { id: "assinantes", label: "Assinantes", segmented: false },
  { id: "avulsos", label: "Avulsos", segmented: true },
  { id: "aniversariantes", label: "Aniversariantes", segmented: true },
] as const;

export type SegmentId = (typeof SEGMENTS)[number]["id"];

export type AudienceClient = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  marketingOptOut: boolean;
  birthDate: string | null;
  active: boolean;
  status: string | null;
};

export function segmentByIdOrLabel(value: string) {
  return SEGMENTS.find((s) => s.id === value || s.label === value) ?? null;
}

export function phoneDigits(phone: string | null | undefined): string {
  return (phone ?? "").replace(/\D/g, "");
}

export function saoPauloMonthDay(now: Date): { month: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const month = Number(parts.find((p) => p.type === "month")?.value);
  const day = Number(parts.find((p) => p.type === "day")?.value);
  return { month, day };
}

/** birthDate é YYYY-MM-DD (coluna date). Compara dia e mês em America/Sao_Paulo. */
export function isBirthday(birthDate: string | null | undefined, now: Date): boolean {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}/.test(birthDate)) return false;
  const month = Number(birthDate.slice(5, 7));
  const day = Number(birthDate.slice(8, 10));
  const today = saoPauloMonthDay(now);
  return month === today.month && day === today.day;
}

export function isCampaignCandidate(client: Pick<AudienceClient, "active" | "status">): boolean {
  if (!client.active) return false;
  if (client.status === "INVITED") return false;
  return true;
}

export function clientInSegment(
  client: AudienceClient,
  segment: SegmentId,
  ctx: { now: Date; subscriberIds: ReadonlySet<string>; recentIds: ReadonlySet<string> }
): boolean {
  if (!isCampaignCandidate(client)) return false;
  if (segment === "assinantes") return ctx.subscriberIds.has(client.id);
  if (segment === "avulsos") return !ctx.subscriberIds.has(client.id);
  if (segment === "inativos_60") return !ctx.recentIds.has(client.id);
  return isBirthday(client.birthDate, ctx.now);
}

export type Destination =
  | { kind: "send"; channel: "whatsapp" | "email"; recipient: string }
  | { kind: "skip"; reason: "opt_out" | "no_contact" };

export function campaignDestination(
  client: Pick<AudienceClient, "phone" | "email" | "marketingOptOut">,
  allowWhatsapp: boolean
): Destination {
  if (client.marketingOptOut) return { kind: "skip", reason: "opt_out" };
  const phone = phoneDigits(client.phone);
  if (allowWhatsapp && phone.length >= 10) return { kind: "send", channel: "whatsapp", recipient: phone };
  const email = (client.email ?? "").trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { kind: "send", channel: "email", recipient: email };
  return { kind: "skip", reason: "no_contact" };
}

export function withOptOutLine(message: string): string {
  const body = message.trim();
  if (body.includes(CAMPAIGN_OPT_OUT_LINE)) return body;
  return `${body}\n\n${CAMPAIGN_OPT_OUT_LINE}`;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function firstName(name: string): string {
  const part = name.trim().split(/\s+/)[0];
  return part || "Cliente";
}
