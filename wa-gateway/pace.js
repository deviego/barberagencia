/**
 * Ritmo do disparo (lembrete sob demanda e massa). O /send comum não usa isto:
 * o lembrete automático de 1 hora continua imediato.
 *
 * Os números precisam bater com src/features/disparos/logic.mjs.
 * O teste scripts/test-disparos-entitlement.mjs confere os dois lados.
 */

export const PACED_MIN_GAP_MS = 3000;
export const PACED_HOURLY_LIMIT = 30;
export const PACED_DAILY_LIMIT = 80;
export const PACED_MAX_WAIT_MS = 8000;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * state: { stamps: number[], lastAttemptAt: number }
 * stamps = envios que saíram (HTTP 200). lastAttemptAt reserva o intervalo,
 * inclusive quando a tentativa não chegou a entregar.
 */
export function paceDecision(state, now, opts = {}) {
  const gap = opts.minGapMs ?? PACED_MIN_GAP_MS;
  const hourlyLimit = opts.hourlyLimit ?? PACED_HOURLY_LIMIT;
  const dailyLimit = opts.dailyLimit ?? PACED_DAILY_LIMIT;
  const stamps = state?.stamps ?? [];
  const hourAgo = now - HOUR_MS;
  const dayAgo = now - DAY_MS;
  const recentHour = stamps.filter((t) => t > hourAgo);
  const recentDay = stamps.filter((t) => t > dayAgo);
  if (recentDay.length >= dailyLimit) {
    const oldest = Math.min(...recentDay);
    return { ok: false, reason: "daily", retryAfterMs: Math.max(0, oldest + DAY_MS - now) };
  }
  if (recentHour.length >= hourlyLimit) {
    const oldest = Math.min(...recentHour);
    return { ok: false, reason: "hourly", retryAfterMs: Math.max(0, oldest + HOUR_MS - now) };
  }
  const last = state?.lastAttemptAt ?? 0;
  const waitMs = Math.max(0, last + gap - now);
  return { ok: true, waitMs };
}
