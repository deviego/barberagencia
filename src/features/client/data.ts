import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Cliente (linha `clients`) do usuário logado no tenant atual. */
export async function getMyClient() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("clients")
    .select("id, tenant_id, name, email, phone, avatar_url")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  return data;
}

/**
 * #214: próximo horário do PLANO FIXO ("Próximo: 08/12"): só reserva do plano (consumed_from_plan),
 * futura e não cancelada. Mesma regra da ficha do admin; agendamento avulso não conta.
 */
async function nextFixedAt(
  supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  clientId: string
): Promise<string | null> {
  const { data } = await supabase
    .from("appointments")
    .select("start_at")
    .eq("client_id", clientId)
    .eq("consumed_from_plan", true)
    .gt("start_at", new Date().toISOString())
    .neq("status", "CANCELLED")
    .order("start_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  return (data?.start_at as string | undefined) ?? null;
}

/** Dados da Home do cliente: perfil, assinatura+saldo e próximo agendamento. */
export async function getClientHome() {
  const supabase = await createSupabaseServerClient();
  const client = await getMyClient();
  if (!client) return null;

  // Plano fixo: garante a janela rolante de reservas semanais (top-up preguiçoso).
  await supabase.rpc("ensure_fixed_reservations", { p_client_id: client.id });

  const { data: sub } = await supabase
    .from("client_subscriptions")
    .select(
      "combo_plan_id, saldo_cortes, billing_day, status, fixed_weekday, fixed_start_min, fixed_barber_id, fixed_service_id, fixed_every_weeks, fixed_anchor_date, combo_plans(name, cuts, scope, price_brl, booking_mode)"
    )
    .eq("client_id", client.id)
    .eq("status", "ACTIVE")
    .limit(1)
    .maybeSingle();

  const { data: next } = await supabase
    .from("appointments")
    .select("id, start_at, status, barbers(name), services(name), combo_plans(name)")
    .eq("client_id", client.id)
    .in("status", ["REQUESTED", "CONFIRMED", "ALT_OFFERED"])
    .gte("start_at", new Date().toISOString())
    .order("start_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  return { client, sub: sub ? { ...sub, next_fixed_at: await nextFixedAt(supabase, client.id) } : sub, next };
}

/** Horários de trabalho dos barbeiros do tenant (para gerar disponibilidade). */
export async function getWorkingHours() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("working_hours")
    .select("barber_id, weekday, start_min, end_min");
  return data ?? [];
}

/** Serviços cobertos por um plano combo (para a cobertura no agendamento). */
export async function getComboServiceIds(comboPlanId: string): Promise<string[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("combo_plan_services").select("service_id").eq("combo_plan_id", comboPlanId);
  return ((data ?? []) as { service_id: string }[]).map((r) => r.service_id);
}

/** Espaçamento (min) entre horários da agenda, configurado pela barbearia. Default 30. */
export async function getSlotStep(): Promise<number> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("tenant_settings").select("slot_step_min").maybeSingle();
  const v = Number(data?.slot_step_min ?? 30);
  return Number.isFinite(v) ? Math.min(120, Math.max(5, v)) : 30;
}

/** Saldo de cortes da assinatura ATIVA do cliente logado (null se não tiver plano). */
export async function getActivePlanBalance(): Promise<number | null> {
  const supabase = await createSupabaseServerClient();
  const client = await getMyClient();
  if (!client) return null;
  const { data } = await supabase
    .from("client_subscriptions")
    .select("saldo_cortes")
    .eq("client_id", client.id)
    .eq("status", "ACTIVE")
    .limit(1)
    .maybeSingle();
  return data ? (data.saldo_cortes as number) : null;
}

/** Catálogo do tenant: serviços, combos e barbeiros ativos que atendem agendamento. */
export async function getCatalog() {
  const supabase = await createSupabaseServerClient();
  const [services, combos, barbers] = await Promise.all([
    supabase.from("services").select("id, name, duration_min, price_brl, is_child_service").eq("active", true).order("price_brl"),
    supabase.from("combo_plans").select("id, name, cuts, scope, price_brl").eq("active", true).order("price_brl"),
    // #262: só barbeiros que atendem agendamento (a escolha e os horários livres saem daqui).
    supabase.from("barbers").select("id, name").eq("active", true).eq("accepts_booking", true).order("name"),
  ]);
  return {
    services: services.data ?? [],
    combos: combos.data ?? [],
    barbers: barbers.data ?? [],
  };
}

/** Meu plano: assinatura ativa + histórico de uso (cortes consumidos do plano). */
export async function getMyPlan() {
  const supabase = await createSupabaseServerClient();
  const client = await getMyClient();
  if (!client) return null;
  // Plano fixo: garante a janela rolante de reservas semanais (top-up preguiçoso).
  await supabase.rpc("ensure_fixed_reservations", { p_client_id: client.id });
  const { data: sub } = await supabase
    .from("client_subscriptions")
    .select(
      "saldo_cortes, billing_day, status, fixed_weekday, fixed_start_min, fixed_barber_id, fixed_service_id, fixed_every_weeks, fixed_anchor_date, combo_plans(name, cuts, scope, price_brl, booking_mode)"
    )
    .eq("client_id", client.id)
    .eq("status", "ACTIVE")
    .limit(1)
    .maybeSingle();
  const { data: usage } = await supabase
    .from("appointments")
    .select("id, start_at, status, services(name), combo_plans(name), barbers(name)")
    .eq("client_id", client.id)
    .eq("consumed_from_plan", true)
    .order("start_at", { ascending: false })
    .limit(10);
  // Próximas reservas do plano (futuras, não canceladas) — para o modo fixo.
  const { data: upcoming } = await supabase
    .from("appointments")
    .select("id, start_at, status, services(name), barbers(name)")
    .eq("client_id", client.id)
    .eq("consumed_from_plan", true)
    .gte("start_at", new Date().toISOString())
    .neq("status", "CANCELLED")
    .order("start_at", { ascending: true })
    .limit(12);
  const { data: request } = await supabase
    .from("plan_requests")
    .select("id, type, created_at, combo_plans(name)")
    .eq("client_id", client.id)
    .eq("status", "PENDING")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return {
    sub: sub ? { ...sub, next_fixed_at: await nextFixedAt(supabase, client.id) } : sub,
    usage: usage ?? [],
    upcoming: upcoming ?? [],
    request,
  };
}

/** Um agendamento do cliente, para a tela de reagendamento. */
export async function getAppointmentForReschedule(id: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("appointments")
    .select("id, start_at, status, barber_id, service_id, combo_plan_id, consumed_from_plan, barbers(name), services(name, duration_min), combo_plans(name), appointment_items(kind, duration_min, qty)")
    .eq("id", id)
    .maybeSingle();
  return data;
}

/** Perfil do cliente (auth + profile + client). */
export async function getProfile() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const [{ data: profile }, client] = await Promise.all([
    supabase.from("profiles").select("full_name, phone, avatar_url").eq("id", user.id).maybeSingle(),
    getMyClient(),
  ]);
  return {
    userId: user.id,
    email: user.email ?? "",
    fullName: profile?.full_name ?? "",
    phone: profile?.phone ?? "",
    avatarUrl: (profile?.avatar_url as string | null) ?? (client?.avatar_url as string | null) ?? null,
    client,
  };
}

/** Catálogo de produtos ativos do tenant. */
export async function getProducts() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("products")
    .select("id, name, price_brl, image_url, stock")
    .eq("active", true)
    .order("name");
  return data ?? [];
}

/** Comanda ativa do cliente (em atendimento, ou o próximo confirmado/solicitado). */
export async function getMyActiveComanda() {
  const supabase = await createSupabaseServerClient();
  const client = await getMyClient();
  if (!client) return null;
  const { data } = await supabase
    .from("appointments")
    .select(
      "id, start_at, status, service_started_at, service_ended_at, barbers(name), appointment_items(id, kind, name, price_brl, qty, covered_by_plan, duration_min)"
    )
    .eq("client_id", client.id)
    .in("status", ["REQUESTED", "CONFIRMED", "ALT_OFFERED"])
    .order("start_at", { ascending: true })
    .limit(20);
  const list = data ?? [];
  if (list.length === 0) return null;
  // Prioriza um em atendimento; senão o próximo a partir de agora; senão o 1º.
  const inService = list.find((a) => a.service_started_at && a.status !== "DONE");
  if (inService) return inService;
  const nowIso = new Date().toISOString();
  return list.find((a) => a.start_at >= nowIso) ?? list[0];
}

/** Retiradas de produto solicitadas pelo cliente (para o histórico). */
export async function getMyReservations() {
  const supabase = await createSupabaseServerClient();
  const client = await getMyClient();
  if (!client) return [];
  const { data } = await supabase
    .from("product_reservations")
    .select("id, qty, status, created_at, products(name, price_brl)")
    .eq("client_id", client.id)
    .order("created_at", { ascending: false })
    .limit(50);
  return data ?? [];
}

/** Todos os agendamentos do cliente (a página agrupa em hoje/futuros/passados/cancelados). */
/** Crianças (filhos) cadastradas pelo cliente logado. */
export async function getMyChildren() {
  const supabase = await createSupabaseServerClient();
  const client = await getMyClient();
  if (!client) return [];
  const { data } = await supabase
    .from("children")
    .select("id, name, age, photo_url")
    .eq("client_id", client.id)
    .order("created_at", { ascending: true });
  return data ?? [];
}

export async function getMyAppointments() {
  const supabase = await createSupabaseServerClient();
  const client = await getMyClient();
  if (!client) return [];
  const { data } = await supabase
    .from("appointments")
    .select("id, start_at, status, consumed_from_plan, service_started_at, barbers(name), services(name), combo_plans(name), appointment_items(id, kind, ref_id, name, price_brl, qty, covered_by_plan, duration_min)")
    .eq("client_id", client.id)
    .order("start_at", { ascending: false })
    .limit(100);
  return data ?? [];
}
