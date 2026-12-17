/**
 * Fachada tipada das regras do pacote Disparos.
 * A lógica mora em logic.mjs para o teste rodar sem transpilar TypeScript.
 */
import * as logic from "./logic.mjs";

export type AddonStatus = "requested" | "active" | "canceled";
export type BroadcastFilterId = "todos" | "assinantes" | "inativos_60" | "escolhidos";

export type BroadcastClient = {
  id: string;
  name: string;
  phone: string | null;
  marketingOptOut: boolean;
  active: boolean;
  status: string | null;
};

export const DISPAROS_ADDON_KEY = logic.DISPAROS_ADDON_KEY as "whatsapp_disparos";
export const DISPAROS_PRICE_BRL = logic.DISPAROS_PRICE_BRL as number;
export const DISPARO_BATCH = logic.DISPARO_BATCH as number;
export const DISPARO_HOURLY_LIMIT = logic.DISPARO_HOURLY_LIMIT as number;
export const DISPARO_DAILY_LIMIT = logic.DISPARO_DAILY_LIMIT as number;
export const DISPARO_MIN_GAP_MS = logic.DISPARO_MIN_GAP_MS as number;
export const DISPARO_MAX_WAIT_MS = logic.DISPARO_MAX_WAIT_MS as number;
export const MANUAL_REMINDER_COOLDOWN_MS = logic.MANUAL_REMINDER_COOLDOWN_MS as number;
export const BROADCAST_MESSAGE_MAX = logic.BROADCAST_MESSAGE_MAX as number;
export const AUDIENCE_CAP = logic.AUDIENCE_CAP as number;
export const EXPLICIT_ID_CAP = logic.EXPLICIT_ID_CAP as number;
export const REMINDER_WINDOW_DAYS = logic.REMINDER_WINDOW_DAYS as number;

export const BROADCAST_FILTERS = logic.BROADCAST_FILTERS as readonly { id: BroadcastFilterId; label: string }[];

export function canUseDisparos(status: AddonStatus | null): boolean {
  return logic.canUseDisparos(status);
}

export function requestDecision(status: AddonStatus | null): "insert" | "already_requested" | "already_active" {
  return logic.requestDecision(status);
}

export function masterActivationDecision(status: AddonStatus | null): "activate" | "already_active" | "needs_request" {
  return logic.masterActivationDecision(status);
}

export function masterCancelDecision(status: AddonStatus | null): "cancel" | "nothing" {
  return logic.masterCancelDecision(status);
}

export function resolveAddonStatus(statuses: readonly AddonStatus[]): AddonStatus | null {
  return logic.resolveAddonStatus(statuses);
}

export function sendGuard(input: { status: AddonStatus | null; confirm: boolean }): { ok: true } | { ok: false; reason: "inactive" | "confirm" } {
  return logic.sendGuard(input) as { ok: true } | { ok: false; reason: "inactive" | "confirm" };
}

export function quotaDecision(input: {
  hourlyUsed: number;
  dailyUsed: number;
}): { ok: true } | { ok: false; reason: "hourly" | "daily" } {
  return logic.quotaDecision(input) as { ok: true } | { ok: false; reason: "hourly" | "daily" };
}

export function reminderCooldownBlocks(lastSentAtIso: string | null | undefined, nowMs: number): boolean {
  return logic.reminderCooldownBlocks(lastSentAtIso, nowMs);
}

export function appointmentEligible(status: string, startAtMs: number, windowStartMs: number, windowEndMs: number): boolean {
  return logic.appointmentEligible(status, startAtMs, windowStartMs, windowEndMs);
}

export function broadcastFilterById(value: string): { id: BroadcastFilterId; label: string } | null {
  return logic.broadcastFilterById(value) as { id: BroadcastFilterId; label: string } | null;
}

export function validateBroadcastMessage(message: string): string | null {
  return logic.validateBroadcastMessage(message);
}

export function parseExplicitIds(ids: unknown): { ok: true; ids: string[] } | { ok: false; error: string } {
  return logic.parseExplicitIds(ids) as { ok: true; ids: string[] } | { ok: false; error: string };
}

export function audienceKey(filterId: string, message: string, clientIds: readonly string[]): string {
  return logic.audienceKey(filterId, message, clientIds);
}

export function nextBatch<T>(pending: readonly T[], batch = DISPARO_BATCH): { batch: T[]; remaining: number } {
  return logic.nextBatch(pending, batch);
}

export function broadcastAudience(
  clients: readonly BroadcastClient[],
  ctx: {
    filterId: BroadcastFilterId;
    subscriberIds: ReadonlySet<string>;
    recentIds: ReadonlySet<string>;
    explicitIds?: readonly string[];
    candidate: (client: BroadcastClient) => boolean;
    phoneOk: (phone: string | null) => boolean;
  }
): { send: BroadcastClient[]; optOut: number; noPhone: number } {
  return logic.broadcastAudience(clients, ctx);
}
