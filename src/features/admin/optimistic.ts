/** Atualização otimista da comanda (pedidos) e da agenda. Puro: sem React. */

export type OptimisticItem = {
  id: string;
  kind: string;
  name: string;
  price_brl: number;
  qty: number;
  covered_by_plan: boolean;
  duration_min: number;
};

type ComandaLike = {
  id: string;
  status: string;
  service_started_at: string | null;
  service_ended_at: string | null;
  payment_method: string | null;
  appointment_items: OptimisticItem[] | null;
};

export type ComandaOp =
  | { type: "start"; id: string; at: string }
  | { type: "finish"; id: string; at: string; method: string }
  | { type: "add"; appointmentId: string; item: OptimisticItem }
  | { type: "remove"; itemId: string };

export function applyComandaOp<T extends ComandaLike>(list: T[], op: ComandaOp): T[] {
  if (op.type === "remove") {
    return list.map((comanda) => ({
      ...comanda,
      appointment_items: (comanda.appointment_items ?? []).filter((item) => item.id !== op.itemId),
    }));
  }
  return list.map((comanda) => {
    const targetId = op.type === "add" ? op.appointmentId : op.id;
    if (comanda.id !== targetId) return comanda;
    if (op.type === "start") {
      return { ...comanda, service_started_at: comanda.service_started_at ?? op.at };
    }
    if (op.type === "finish") {
      return {
        ...comanda,
        status: "DONE",
        service_ended_at: op.at,
        payment_method: op.method,
        service_started_at: comanda.service_started_at ?? op.at,
      };
    }
    return { ...comanda, appointment_items: [...(comanda.appointment_items ?? []), op.item] };
  });
}

type AgendaLike = { id: string; status: string; no_show: boolean };

export type AgendaOp =
  | { type: "done"; id: string }
  | { type: "noshow"; id: string }
  | { type: "cancel"; id: string };

export function applyAgendaOp<T extends AgendaLike>(list: T[], op: AgendaOp): T[] {
  return list.map((appt) => {
    if (appt.id !== op.id) return appt;
    if (op.type === "done") return { ...appt, status: "DONE" };
    if (op.type === "noshow") return { ...appt, status: "EXPIRED", no_show: true };
    return { ...appt, status: "CANCELLED" };
  });
}

export function applyRowPatch<T extends { id: string }>(
  rows: T[],
  action: { id: string | null; patch: Record<string, unknown> }
): T[] {
  if (action.id) {
    return rows.map((row) => (row.id === action.id ? { ...row, ...action.patch } : row));
  }
  return [{ ...action.patch, id: "opt-new" } as T, ...rows];
}
