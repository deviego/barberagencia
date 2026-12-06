import { hasEntitlement, normalizeSaasPlan } from "@/lib/entitlements";
import type { QuickQueueRoute, QuickQueueStatus, QuickQueueViewer } from "./types";

/** Regras puras da fila rápida (testáveis sem banco). */

/** Estado da barbearia lido no servidor. Nunca vai para o navegador. */
export type QuickQueueTenantState = {
  id: string;
  kind: "BARBERSHOP" | "DISTRIBUTOR";
  saasPlan: string | null;
  /**
   * Fim do teste gravado em tenant_contracts.trial_ends_at. Não libera a fila:
   * o teste de 15 dias foi removido. O campo continua no estado para não mudar a leitura.
   */
  trialEndsAt: string | null;
  /** tenants.queue_enabled: a fila da barbearia está ativada. */
  queueEnabled: boolean;
  /** tenant_settings.queue_mode. */
  queueMode: "TOTEM" | "APP" | "BOTH";
  /** tenants.quick_queue_enabled (schema-51). Sem a coluna, vale false. */
  quickQueueEnabled: boolean;
  /**
   * true se a leitura de tenant_settings ou de tenant_contracts deu erro. Falha FECHADO: sem saber
   * o modo da fila ou o fim do teste, a jornada não abre.
   */
  readFailed: boolean;
};

/**
 * Endereço de barbearia aceito antes de ir ao banco: minúsculas, dígitos e hífen (o cadastro usa
 * 2 a 40; aqui a folga cobre endereços antigos). Qualquer outra coisa é NOT_FOUND.
 */
export const QUICK_QUEUE_SLUG_RE = /^[a-z0-9-]{1,63}$/;

export function isQuickQueueSlug(slug: unknown): slug is string {
  return typeof slug === "string" && QUICK_QUEUE_SLUG_RE.test(slug);
}

/**
 * Plano com fila: só o recurso "queue" (Essencial e Advance). O fim do teste não libera o Personal.
 * `now` permanece na assinatura para os chamadores; a decisão não depende da data.
 */
export function planAllowsQueue(state: Pick<QuickQueueTenantState, "saasPlan" | "trialEndsAt">, now: Date): boolean {
  void state.trialEndsAt;
  void now;
  return hasEntitlement(normalizeSaasPlan(state.saasPlan), "queue");
}

/**
 * Fila recebendo senhas pelo link do cliente: mesma regra da tela /client/fila de hoje
 * (fila ativada e modo que aceita o celular do cliente; no modo só totem o link não dá senha).
 */
export function queueTakesTicketsFromLink(state: Pick<QuickQueueTenantState, "queueEnabled" | "queueMode">): boolean {
  return state.queueEnabled && state.queueMode !== "TOTEM";
}

/** Estado da fila rápida para uma barbearia (null = endereço sem barbearia). */
export function quickQueueStatus(state: QuickQueueTenantState | null, now: Date): QuickQueueStatus {
  if (!state || state.kind !== "BARBERSHOP") return "NOT_FOUND";
  if (!state.quickQueueEnabled) return "UNAVAILABLE";
  if (state.readFailed) return "UNAVAILABLE";
  if (!planAllowsQueue(state, now)) return "UNAVAILABLE";
  if (!queueTakesTicketsFromLink(state)) return "UNAVAILABLE";
  return "OPEN";
}

/**
 * Senha já criada continua valendo (#102): consultar "Minha senha" e sair da fila exigem só
 * barbearia existente, leitura sem erro e fila no plano. Não exige a fila rápida ligada nem a
 * fila aberta: desligar a fila rápida não encerra senhas ativas, só barra senhas novas.
 */
export function quickQueueTicketAccess(state: QuickQueueTenantState | null, now: Date): boolean {
  return !!state && state.kind === "BARBERSHOP" && !state.readFailed && planAllowsQueue(state, now);
}

/** Despachante: só a chave da fila rápida decide. Desligada (ou sem barbearia) = fluxo de hoje. */
export function quickQueueRoute(state: QuickQueueTenantState | null): QuickQueueRoute {
  return state && state.kind === "BARBERSHOP" && state.quickQueueEnabled ? "QUICK" : "LEGACY";
}

/**
 * Quem abriu o link. CLIENT só se a sessão tiver vínculo de cliente com ESTA barbearia;
 * cliente de outra barbearia, equipe ou master = VISITOR. HAS_TICKET entra com a #99.
 */
export function quickQueueViewer(clientTenantIds: readonly string[], tenantId: string): QuickQueueViewer {
  return clientTenantIds.includes(tenantId) ? "CLIENT" : "VISITOR";
}
