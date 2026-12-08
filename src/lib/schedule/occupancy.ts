import { saoPauloDayKey, saoPauloDayRange } from "@/lib/datetime";
import { blocksToWindows, slotConflicts, type SlotWindow } from "@/lib/schedule/slots";

type RpcClient = {
  // Supabase rpc() returns a thenable builder — await works.
  rpc: (
    fn: string,
    args: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

/** Folgas + agendamentos (com duração) do barbeiro no intervalo. */
export async function loadOccupiedWindows(
  supabase: RpcClient,
  barberId: string,
  fromIso: string,
  toIso: string,
  day: Date,
  excludeAppointmentId: string | null = null
): Promise<SlotWindow[]> {
  const [blocks, booked] = await Promise.all([
    supabase.rpc("blocked_ranges", { p_barber_id: barberId, p_from: fromIso, p_to: toIso }),
    supabase.rpc("booked_ranges", {
      p_barber_id: barberId,
      p_from: fromIso,
      p_to: toIso,
      p_exclude_appointment_id: excludeAppointmentId,
    }),
  ]);
  const rows = [
    ...(((blocks.data as { starts_at: string; ends_at: string }[]) ?? [])),
    ...(((booked.data as { starts_at: string; ends_at: string }[]) ?? [])),
  ];
  return blocksToWindows(rows, day);
}

/** Recusa se o horário + duração cruza folga ou outro agendamento. */
export async function assertSlotFree(
  supabase: RpcClient,
  barberId: string,
  startAt: string,
  needMin: number,
  excludeAppointmentId: string | null = null
): Promise<{ ok: true } | { ok: false; error: string }> {
  const start = new Date(startAt);
  const { start: from, end: to } = saoPauloDayRange(saoPauloDayKey(start));
  const need = needMin > 0 ? needMin : 30;
  // Dia inteiro e o instante do horário são independentes — uma ida só ao banco.
  const [occupied, point] = await Promise.all([
    loadOccupiedWindows(
      supabase,
      barberId,
      from.toISOString(),
      to.toISOString(),
      start,
      excludeAppointmentId
    ),
    supabase.rpc("blocked_ranges", {
      p_barber_id: barberId,
      p_from: startAt,
      p_to: new Date(start.getTime() + 1000).toISOString(),
    }),
  ]);
  const pointBlocks = point.data;
  if (Array.isArray(pointBlocks) && pointBlocks.length > 0) {
    return { ok: false, error: "Esse horário está bloqueado na agenda." };
  }
  if (slotConflicts(start, need, occupied, start)) {
    return {
      ok: false,
      error: "Esse horário não cabe na agenda — já existe outro atendimento nesse intervalo. Escolha outro horário.",
    };
  }
  return { ok: true };
}
