import { timingSafeEqual } from "crypto";

/**
 * Autoriza o cron do lembrete.
 * - Vercel Cron manda `Authorization: Bearer <CRON_SECRET>`.
 * - O wa-gateway manda `x-jobs-token` com REPORT_TOKEN (ou JOBS_TOKEN).
 * Qualquer um dos segredos configurados serve. Sem segredo, ninguém entra.
 */
export function authorizeReminderJob(input: {
  jobsTokenHeader: string | null;
  authorizationHeader: string | null;
  env: {
    JOBS_TOKEN?: string | null;
    REPORT_TOKEN?: string | null;
    CRON_SECRET?: string | null;
  };
}): boolean {
  const secrets = [input.env.CRON_SECRET, input.env.JOBS_TOKEN, input.env.REPORT_TOKEN];
  const bearer = bearerToken(input.authorizationHeader);
  if (matchesAny(input.jobsTokenHeader, input.env.JOBS_TOKEN, input.env.REPORT_TOKEN)) return true;
  if (matchesAny(bearer, ...secrets)) return true;
  return false;
}

function bearerToken(header: string | null | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return match?.[1] ?? null;
}

function matchesAny(presented: string | null | undefined, ...accepted: (string | null | undefined)[]): boolean {
  return accepted.some((secret) => safeEqual(presented, secret));
}

function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}
