import type { QuickQueueMyTicket, QuickQueueTicketState } from "./types";

/** Regras puras da tela "Minha senha" (#98), sem dependência do servidor nem dos planos. */

/** Senha de hoje deste aparelho, como vem do banco (só colunas sem dado de cliente). */
export type QuickQueueTicketRow = {
  ticket_number: number;
  status: "WAITING" | "IN_SERVICE" | "DONE" | "LEFT";
  called_at: string | null;
  left_by_client: boolean | null;
  /** Barbeiro atribuído (#208): só o nome, para mostrar o primeiro nome. */
  barbers?: { name: string | null } | { name: string | null }[] | null;
};

/** Retrato da fila da barbearia hoje: só números de senha. */
export type QuickQueueSnapshot = {
  /** Senha chamada por último hoje (null = ninguém chamado). */
  nowServing: number | null;
  /** Senhas em espera e ainda não chamadas, em ordem crescente. */
  waiting: number[];
};

/** Qual senha do aparelho mostrar: a ativa de número menor; sem ativa, a última encerrada. */
export function pickDeviceTicket<T extends QuickQueueTicketRow>(rows: readonly T[]): T | null {
  const active = rows.filter((r) => r.status === "WAITING" || r.status === "IN_SERVICE");
  if (active.length) return active.reduce((a, b) => (b.ticket_number < a.ticket_number ? b : a));
  if (!rows.length) return null;
  return rows.reduce((a, b) => (b.ticket_number > a.ticket_number ? b : a));
}

/** Estado mostrado em "Minha senha" (#98). */
export function quickQueueTicketState(row: QuickQueueTicketRow, ahead: number): QuickQueueTicketState {
  switch (row.status) {
    case "IN_SERVICE":
      return "CALLED";
    case "DONE":
      return "DONE";
    case "LEFT":
      return row.left_by_client ? "CANCELLED" : "SKIPPED";
    default:
      if (row.called_at) return "CALLED";
      return ahead > 0 ? "WAITING" : "NEXT";
  }
}

/** Só o primeiro nome do barbeiro (#208). Igual a queue/barber-name.ts; aqui sem importar a fila do admin. */
function barberFirstName(name: unknown): string | null {
  const first = typeof name === "string" ? name.trim().split(/\s+/)[0] : "";
  return first || null;
}

/** Monta a resposta da tela. Números, estado e o primeiro nome do barbeiro: nada de cliente, serviço ou id. */
export function quickQueueMyTicket(row: QuickQueueTicketRow, snap: QuickQueueSnapshot): QuickQueueMyTicket {
  const waitingNotCalled = row.status === "WAITING" && !row.called_at;
  const ahead = waitingNotCalled ? snap.waiting.filter((n) => n < row.ticket_number).length : 0;
  return {
    number: row.ticket_number,
    state: quickQueueTicketState(row, ahead),
    nowServing: snap.nowServing,
    ahead,
    barber: barberFirstName((Array.isArray(row.barbers) ? row.barbers[0] : row.barbers)?.name),
  };
}
