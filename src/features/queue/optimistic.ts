/** Atualização otimista da fila do admin. Puro: sem React. */

type FilaLike = {
  id: string;
  status: "WAITING" | "IN_SERVICE";
  barberId: string | null;
  barber: string | null;
};

export type FilaOp =
  | { type: "start"; id: string; barberId: string | null; barberName: string | null }
  | { type: "finish"; id: string }
  | { type: "remove"; id: string }
  | { type: "barber"; id: string; barberId: string | null; barberName: string | null };

export function applyFilaOp<T extends FilaLike>(list: T[], op: FilaOp): T[] {
  if (op.type === "finish" || op.type === "remove") {
    return list.filter((item) => item.id !== op.id);
  }
  return list.map((item) => {
    if (item.id !== op.id) return item;
    // Iniciar com barbeiro vazio mantém o já salvo (coalesce do start_queue_entry).
    if (op.type === "start") {
      return {
        ...item,
        status: "IN_SERVICE" as const,
        barberId: op.barberId ?? item.barberId,
        barber: op.barberId ? (op.barberName ?? item.barber) : item.barber,
      };
    }
    return { ...item, barberId: op.barberId, barber: op.barberName };
  });
}
