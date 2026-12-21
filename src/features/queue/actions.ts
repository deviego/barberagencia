"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/auth/session";
import { isMaster, isUnitAdmin } from "@/lib/rbac";

/** Cliente entra na fila (ou atualiza serviço/barbeiro da senha de hoje). */
export async function joinQueue(tenantId: string, serviceId?: string | null, barberId?: string | null) {
  const supabase = await createSupabaseServerClient();
  const call = () =>
    supabase.rpc("join_queue", {
      p_tenant_id: tenantId,
      p_service_id: serviceId ?? null,
      p_barber_id: barberId ?? null,
    });
  let { data, error } = await call();
  // 23505: outro caminho (totem, fila rápida ou um segundo toque) gravou no mesmo instante. A
  // regra de 1 senha ativa por cliente (schema-54) ou a numeração seguraram; a segunda chamada
  // devolve a senha que ficou valendo.
  if (error?.code === "23505") ({ data, error } = await call());
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/client/fila");
  revalidatePath("/client");
  const row = Array.isArray(data) ? data[0] : data;
  return { ok: true as const, ticket: row?.ticket_number as number, id: row?.id as string };
}

/** Cliente sai da fila. */
export async function leaveQueue(entryId: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("leave_queue", { p_entry_id: entryId });
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/client/fila");
  revalidatePath("/client");
  revalidatePath("/admin/fila");
  revalidatePath("/admin/pedidos");
  return { ok: true as const };
}

/** Admin: marca a senha como chamada (segue aguardando). */
export async function callQueue(id: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("queue_entries")
    .update({ called_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/fila");
  return { ok: true as const };
}

/** Erros estáveis de start_queue_entry (schema-55) → texto para o painel. Nunca repassa o banco. */
const START_ERRORS: [RegExp, string][] = [
  [/QUEUE_FORBIDDEN/, "Sem permissão para atender esta senha."],
  [/QUEUE_ENTRY_NOT_FOUND/, "Senha não encontrada."],
  [/QUEUE_ENTRY_NOT_WAITING/, "Esta senha não está mais aguardando."],
  [/QUEUE_SERVICE_NOT_IN_TENANT/, "Serviço inválido."],
  [/QUEUE_BARBER_NOT_IN_TENANT/, "Barbeiro não encontrado."],
  [/QUEUE_PLAN_NONE/, "O cliente não tem plano ativo."],
  [/QUEUE_PLAN_FIXED/, "Plano fixo não usa a fila. Cobre avulso ou use \"Remover um corte\"."],
  [/Sem saldo de cortes/, "O plano não tem corte disponível."],
];

/**
 * Admin: inicia o atendimento → comanda + IN_SERVICE numa transação só (start_queue_entry,
 * schema-55). usePlan = "Usar plano" confirmado na cadeira pela equipe: o corte sai do plano
 * por saldo (mesmo caminho da agenda) e fica registrado quem confirmou e quando. Sem usePlan,
 * a comanda é avulsa. Nenhuma senha desconta plano sozinha (#100).
 */
export async function startQueue(
  id: string,
  opts?: { barberId?: string | null; serviceId?: string | null; usePlan?: boolean }
) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("start_queue_entry", {
    p_entry_id: id,
    p_use_plan: opts?.usePlan === true,
    p_barber_id: opts?.barberId ?? null,
    p_service_id: opts?.serviceId ?? null,
  });
  if (error) {
    const msg = START_ERRORS.find(([re]) => re.test(error.message))?.[1] ?? "Não foi possível iniciar. Tente de novo.";
    return { ok: false as const, error: msg };
  }

  revalidatePath("/admin/fila");
  revalidatePath("/admin/pedidos");
  revalidatePath("/admin/agenda");
  return { ok: true as const, appointmentId: data as string };
}

/**
 * Admin: escolhe ou troca o barbeiro de uma senha AGUARDANDO, sem iniciar o atendimento (#208).
 * barberId null = "Qualquer barbeiro". A senha vem sob RLS (qe_admin: só a fila da barbearia de
 * quem está logado) e o barbeiro é conferido no servidor: ativo e da mesma barbearia da senha.
 * Barbeiro de outra barbearia, desativado ou inexistente → "Barbeiro não encontrado."; ativo mas
 * fora da fila (accepts_queue = false) → "Este barbeiro não atende a fila.". Nos dois, nada muda.
 */
export async function setQueueEntryBarber(entryId: string, barberId: string | null) {
  const user = await getSessionUser();
  if (!user?.role || !user.tenantId || !isUnitAdmin(user.role)) {
    return { ok: false as const, error: "Sem permissão para mudar esta senha." };
  }
  if (typeof entryId !== "string" || !entryId) return { ok: false as const, error: "Senha não encontrada." };
  if (barberId !== null && (typeof barberId !== "string" || !barberId)) {
    return { ok: false as const, error: "Barbeiro não encontrado." };
  }

  const supabase = await createSupabaseServerClient();
  // A senha e o barbeiro são da mesma barbearia da sessão — as duas leituras não dependem uma da outra.
  const [{ data: entry, error: entryErr }, barberRes] = await Promise.all([
    supabase
      .from("queue_entries")
      .select("id, tenant_id, status")
      .eq("id", entryId)
      .eq("tenant_id", user.tenantId)
      .maybeSingle(),
    barberId
      ? supabase
          .from("barbers")
          .select("id, accepts_queue")
          .eq("id", barberId)
          .eq("tenant_id", user.tenantId)
          .eq("active", true)
          .maybeSingle()
      : Promise.resolve(null),
  ]);
  if (entryErr || barberRes?.error) return { ok: false as const, error: "Não foi possível salvar. Tente de novo." };
  if (!entry) return { ok: false as const, error: "Senha não encontrada." };
  if (entry.status !== "WAITING") return { ok: false as const, error: "Esta senha não está mais aguardando." };

  if (barberId) {
    const barber = barberRes?.data;
    if (!barber) return { ok: false as const, error: "Barbeiro não encontrado." };
    // Mesma regra do totem e da fila rápida: só quem atende a fila (decisão do Alicerce, #212).
    if (barber.accepts_queue !== true) return { ok: false as const, error: "Este barbeiro não atende a fila." };
  }

  const { data: updated, error } = await supabase
    .from("queue_entries")
    .update({ barber_id: barberId })
    .eq("id", entryId)
    .eq("tenant_id", entry.tenant_id as string)
    .eq("status", "WAITING")
    .select("id");
  if (error) return { ok: false as const, error: "Não foi possível salvar. Tente de novo." };
  if (!updated?.length) return { ok: false as const, error: "Esta senha não está mais aguardando." };

  revalidatePath("/admin/fila");
  return { ok: true as const };
}

/** Admin: conclui o atendimento da fila. */
export async function finishQueue(id: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("queue_entries")
    .update({ status: "DONE", ended_at: new Date().toISOString() })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/fila");
  return { ok: true as const };
}

const QUEUE_COMANDA_ERRORS: [RegExp, string][] = [
  [/QUEUE_FORBIDDEN/, "Sem permissão para esta senha."],
  [/QUEUE_ENTRY_NOT_FOUND/, "Senha não encontrada."],
  [/QUEUE_ENTRY_NOT_WAITING/, "Esta senha não está mais aguardando."],
];

function queueComandaError(message: string, fallback: string) {
  return QUEUE_COMANDA_ERRORS.find(([re]) => re.test(message))?.[1] ?? fallback;
}

export type QueueComandaItem = {
  id: string;
  kind: string;
  name: string;
  price_brl: number;
  qty: number;
  covered_by_plan: boolean;
};

/** Admin: abre a comanda da senha que ainda espera, sem iniciar o atendimento. */
export async function openQueueComanda(entryId: string) {
  const user = await getSessionUser();
  if (!user?.role || !user.tenantId || !isUnitAdmin(user.role)) {
    return { ok: false as const, error: "Sem permissão para esta senha." };
  }
  if (typeof entryId !== "string" || !entryId) return { ok: false as const, error: "Senha não encontrada." };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("open_queue_comanda", { p_entry_id: entryId });
  if (error) {
    return { ok: false as const, error: queueComandaError(error.message, "Não foi possível abrir a comanda. Tente de novo.") };
  }
  const appointmentId = data as string;
  const { data: appt, error: apptErr } = await supabase
    .from("appointments")
    .select("id, appointment_items(id, kind, name, price_brl, qty, covered_by_plan)")
    .eq("id", appointmentId)
    .eq("tenant_id", user.tenantId)
    .maybeSingle();
  if (apptErr || !appt) return { ok: false as const, error: "Não foi possível abrir a comanda. Tente de novo." };

  revalidatePath("/admin/fila");
  revalidatePath("/admin/pedidos");
  return {
    ok: true as const,
    appointmentId,
    items: ((appt.appointment_items ?? []) as QueueComandaItem[]).map((it) => ({
      id: it.id,
      kind: it.kind,
      name: it.name,
      price_brl: Number(it.price_brl),
      qty: Number(it.qty ?? 1),
      covered_by_plan: !!it.covered_by_plan,
    })),
  };
}

/** Admin: remove da fila (não veio / desistiu). Cancela a comanda pré-atendimento, se houver. */
export async function removeQueue(id: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("remove_queue_entry", { p_entry_id: id });
  if (error) {
    return { ok: false as const, error: queueComandaError(error.message, "Não foi possível remover. Tente de novo.") };
  }
  revalidatePath("/admin/fila");
  revalidatePath("/admin/pedidos");
  return { ok: true as const };
}

/** Admin: liga/desliga a opção de o cliente escolher o barbeiro na fila. */
export async function setQueuePickBarber(enabled: boolean) {
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  const { error } = await supabase
    .from("tenant_settings")
    .upsert({ tenant_id: user.tenantId, queue_pick_barber: enabled }, { onConflict: "tenant_id" });
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/config");
  return { ok: true as const };
}

/** Master: habilita/desabilita a Fila de uma barbearia. */
export async function setQueueEnabled(tenantId: string, enabled: boolean) {
  const user = await getSessionUser();
  if (!user?.role || !isMaster(user.role)) return { ok: false as const, error: "Acesso negado." };
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("tenants").update({ queue_enabled: enabled }).eq("id", tenantId);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath(`/master/barbearias/${tenantId}`);
  return { ok: true as const };
}
