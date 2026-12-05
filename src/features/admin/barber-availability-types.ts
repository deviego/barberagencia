/**
 * #262 (story #219): por barbeiro, "Atende agendamento" e "Atende fila".
 * Contrato entre o servidor (barber-availability-actions.ts) e as telas (#263).
 *
 * - accepts_booking (schema-69, padrão true): o cliente só marca horário com barbeiro que atende
 *   agendamento. A recusa está no banco; a agenda do dono continua livre para qualquer barbeiro ativo.
 * - accepts_queue (schema-16, já existe): a fila (totem, fila rápida, escolha do Chamar) já filtra.
 * - Regra única no banco: barber_accepts(barber, tenant, kind), com kind 'booking' | 'queue'
 *   (BarberAcceptsKind). "Atende plano" entra depois como mais um kind.
 * - Desligar não cancela nada: os horários já marcados continuam. Por isso a tela avisa a contagem.
 */

/** Tipos aceitos por public.barber_accepts (schema-69). */
export type BarberAcceptsKind = "booking" | "queue";

export type BarberAvailabilityInput = {
  barberId: string;
  acceptsBooking: boolean;
  acceptsQueue: boolean;
};

export type BarberAvailabilityError = "FORBIDDEN" | "INVALID" | "NOT_FOUND" | "FAILED";

export type BarberAvailabilityResult =
  | { ok: true; acceptsBooking: boolean; acceptsQueue: boolean }
  | { ok: false; code: BarberAvailabilityError; error: string };

/** Agendamentos futuros do barbeiro, não cancelados (para o aviso antes de desligar). */
export type BarberFutureAppointmentsResult =
  | { ok: true; count: number }
  | { ok: false; code: BarberAvailabilityError; error: string };

export const BARBER_AVAILABILITY_MESSAGES = {
  FORBIDDEN: "Acesso negado.",
  INVALID: "Dados inválidos.",
  NOT_FOUND: "Barbeiro não encontrado.",
  FAILED: "Não foi possível salvar. Tente de novo.",
  /** Cliente tentando marcar com barbeiro desligado (requestAppointment devolve este texto). */
  bookingOff: "Este barbeiro não está recebendo agendamentos.",
} as const;
