"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { isUnitAdmin } from "@/lib/rbac";
import {
  BARBER_AVAILABILITY_MESSAGES as M,
  type BarberAvailabilityError,
  type BarberAvailabilityInput,
  type BarberAvailabilityResult,
  type BarberFutureAppointmentsResult,
} from "./barber-availability-types";

/*
 * Sessão do painel, sem service role: a regra de acesso de barbers (barbers_admin) já limita a
 * escrita ao admin da barbearia do barbeiro. Barbeiro de outra barbearia = 0 linhas = NOT_FOUND.
 */

const fail = (code: BarberAvailabilityError) => ({ ok: false as const, code, error: M[code] });
const Input = z.object({ barberId: z.string().uuid(), acceptsBooking: z.boolean(), acceptsQueue: z.boolean() });

async function isAdmin(): Promise<boolean> {
  const user = await getSessionUser();
  return !!user?.role && !!user.tenantId && isUnitAdmin(user.role);
}

/** Salva "Atende agendamento" e "Atende fila" do barbeiro (só admin da barbearia dele). */
export async function setBarberAvailability(input: BarberAvailabilityInput): Promise<BarberAvailabilityResult> {
  if (!(await isAdmin())) return fail("FORBIDDEN");
  const parsed = Input.safeParse(input);
  if (!parsed.success) return fail("INVALID");
  const { barberId, acceptsBooking, acceptsQueue } = parsed.data;

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("barbers")
    .update({ accepts_booking: acceptsBooking, accepts_queue: acceptsQueue })
    .eq("id", barberId)
    .select("accepts_booking, accepts_queue");
  if (error) {
    console.error(`[barber-availability] falha ao salvar (${error.code ?? "sem código"})`);
    return fail("FAILED");
  }
  const row = (data ?? [])[0] as { accepts_booking: boolean; accepts_queue: boolean } | undefined;
  if (!row) return fail("NOT_FOUND");

  revalidatePath("/admin/barbeiros");
  return { ok: true, acceptsBooking: row.accepts_booking, acceptsQueue: row.accepts_queue };
}

/** Quantos agendamentos futuros (não cancelados) o barbeiro tem, para o aviso antes de desligar. */
export async function countBarberFutureAppointments(barberId: string): Promise<BarberFutureAppointmentsResult> {
  if (!(await isAdmin())) return fail("FORBIDDEN");
  if (!z.string().uuid().safeParse(barberId).success) return fail("INVALID");

  const supabase = await createSupabaseServerClient();
  const { data: barber, error: bErr } = await supabase.from("barbers").select("id").eq("id", barberId).maybeSingle();
  if (bErr) return fail("FAILED");
  if (!barber) return fail("NOT_FOUND");

  const { count, error } = await supabase
    .from("appointments")
    .select("id", { count: "exact", head: true })
    .eq("barber_id", barberId)
    .gte("start_at", new Date().toISOString())
    .in("status", ["REQUESTED", "CONFIRMED", "ALT_OFFERED"]);
  if (error) return fail("FAILED");
  return { ok: true, count: count ?? 0 };
}
