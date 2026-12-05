"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  FIXED_PLAN_MESSAGES,
  fixedAnchorTooFar,
  saoPauloToday,
  parseEveryWeeks,
  type FixedEveryWeeks,
  type FixedSlotInput,
} from "./fixed-plan-types";
import { isPublicStorageUrl } from "@/lib/storage/public-url";
import { getRequestOrigin } from "@/lib/http";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/auth/session";
import { isUnitAdmin } from "@/lib/rbac";
import { getCurrentTenant } from "@/lib/tenant/resolve";
import { getClientDetail } from "./data";
import { sendEmail } from "@/server/notifications/resend";
import { waGatewayEnv } from "@/server/wa-env";
import {
  notifyAppointmentConfirmed,
  notifyServiceStarted,
  notifyServiceFinished,
  notifyPlanSubscribed,
  notifyPlanCancelled,
  notifyPlanRejected,
  notifyAppointmentCancelled,
  notifyReservationCancelled,
  notifyServiceAdded,
  notifyInvite,
} from "@/server/notifications/notify";
import { checkFeature, checkLimit, guardNewSubscriber } from "@/lib/plan/effective"
import { assertSlotFree } from "@/lib/schedule/occupancy";

async function setStatus(
  id: string,
  status: "CONFIRMED" | "ALT_OFFERED" | "EXPIRED" | "CANCELLED" | "DONE"
) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("appointments").update({ status }).eq("id", id);
  revalidatePath("/admin/solicitacoes");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin");
  return { ok: !error, error: error?.message };
}

/** Aceitar solicitação → CONFIRMED + avisa o cliente por e-mail (se configurado). */
export async function acceptAppointment(id: string) {
  const res = await setStatus(id, "CONFIRMED");
  if (res.ok) {
    try {
      await notifyAppointmentConfirmed(id);
    } catch {
      /* não bloqueia a confirmação se a notificação falhar */
    }
  }
  return res;
}

/** Liberar horário (expirado/recusado). */
export async function expireAppointment(id: string) {
  return setStatus(id, "EXPIRED");
}

/** Marcar presença (atendido). */
export async function markDone(id: string) {
  return setStatus(id, "DONE");
}

/** Marcar falta (no-show). */
export async function markNoShow(id: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("appointments")
    .update({ no_show: true, status: "EXPIRED" })
    .eq("id", id);
  revalidatePath("/admin/agenda");
  return { ok: !error, error: error?.message };
}

export interface SaleItemInput {
  kind: "service" | "product";
  refId: string;
  name: string;
  priceBRL: number;
  qty: number;
}

/** POS: registra venda (payment + sale + itens + lançamento financeiro). */
export async function createSale(input: { clientId: string | null; method: string; items: SaleItemInput[] }) {
  if (!input.items.length) return { ok: false as const, error: "Nenhum item" };
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  const total = input.items.reduce((s, i) => s + i.priceBRL * i.qty, 0);

  const { data: payment, error: perr } = await supabase
    .from("payments")
    .insert({ tenant_id: user.tenantId, client_id: input.clientId, method: input.method, amount_brl: total, status: "PAID" })
    .select("id")
    .single();
  if (perr) return { ok: false as const, error: perr.message };

  const { data: sale, error: serr } = await supabase
    .from("sales")
    .insert({ tenant_id: user.tenantId, client_id: input.clientId, total_brl: total, payment_id: payment.id })
    .select("id")
    .single();
  if (serr) return { ok: false as const, error: serr.message };

  await supabase.from("sale_items").insert(
    input.items.map((i) => ({ sale_id: sale.id, kind: i.kind, ref_id: i.refId, name: i.name, price_brl: i.priceBRL, qty: i.qty }))
  );
  await supabase.from("financial_entries").insert({
    tenant_id: user.tenantId,
    type: "REVENUE",
    amount_brl: total,
    method: input.method,
    ref_client: input.clientId,
    ref_kind: "sale",
  });

  revalidatePath("/admin");
  revalidatePath("/admin/financeiro");
  return { ok: true as const };
}

/** Cria um convite de cliente (link expira em 48h). Retorna o token. */
export async function createInvite(values: { name?: string; phone?: string; email?: string }) {
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };

  // Telefone não pode repetir — bloqueia e mostra o cliente que já tem o número.
  {
    const digits = (values.phone ?? "").replace(/\D/g, "");
    if (digits.length >= 10) {
      const { data: withPhone } = await supabase
        .from("clients")
        .select("id, name, phone")
        .eq("tenant_id", user.tenantId)
        .not("phone", "is", null);
      const dup = (withPhone ?? []).find((c) => String(c.phone ?? "").replace(/\D/g, "") === digits);
      if (dup) return { ok: false as const, error: `Já existe um cliente com esse telefone: ${dup.name as string}. Escolha outro número.` };
    }
  }

  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase.from("client_invites").insert({
    tenant_id: user.tenantId,
    token,
    name: values.name ?? null,
    email: values.email ?? null,
    phone: values.phone ?? null,
    expires_at: expiresAt,
  });
  if (error) return { ok: false as const, error: error.message };

  // Cria o cliente já na lista, marcado como "Convidado" (user_id null, status INVITED),
  // se ainda não houver um com o mesmo e-mail/telefone. Ao se registrar, o trigger
  // handle_new_user reconcilia esta mesma linha (vira ACTIVE) — sem duplicar.
  const name = values.name?.trim() || null;
  const email = values.email?.trim() || null;
  const phone = values.phone?.trim() || null;
  if (name || email || phone) {
    let dup = supabase.from("clients").select("id").eq("tenant_id", user.tenantId);
    if (email) dup = dup.eq("email", email);
    else if (phone) dup = dup.eq("phone", phone);
    else dup = dup.eq("name", name);
    const { data: existing } = await dup.limit(1).maybeSingle();
    if (!existing) {
      await supabase.from("clients").insert({
        tenant_id: user.tenantId,
        name: name ?? email ?? phone,
        email,
        phone,
        status: "INVITED",
      });
    }
  }

  // Dispara o convite (WhatsApp/e-mail) com o link do portal.
  try {
    const link = `${await getRequestOrigin()}/convite/${token}`;
    const tenant = await getCurrentTenant();
    await notifyInvite({
      name: values.name ?? null,
      phone: values.phone ?? null,
      email: values.email ?? null,
      tenantName: tenant.name,
      tenantId: user.tenantId,
      link,
    });
  } catch {
    /* notificação não deve quebrar o fluxo (admin ainda tem o link/Copiar) */
  }
  revalidatePath("/admin/clientes");
  return { ok: true as const, token };
}

/** Reconvida um cliente que ainda não criou acesso (status INVITED): expira os convites
 *  pendentes dele, gera um link novo (48h) e reenvia por WhatsApp/e-mail. */
export async function reinviteClient(clientId: string) {
  if (!clientId) return { ok: false as const, error: "Cliente inválido." };
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };

  const { data: client } = await supabase
    .from("clients")
    .select("id, name, email, phone, status, user_id")
    .eq("id", clientId)
    .maybeSingle();
  if (!client) return { ok: false as const, error: "Cliente não encontrado." };
  if (client.status !== "INVITED" || client.user_id) return { ok: false as const, error: "Este cliente já tem acesso." };
  const name = (client.name as string | null) ?? null;
  const email = (client.email as string | null) ?? null;
  const phone = (client.phone as string | null) ?? null;

  // Só o último link vale: expira os convites pendentes deste cliente.
  for (const [col, val] of [["phone", phone], ["email", email]] as const) {
    if (!val) continue;
    await supabase
      .from("client_invites")
      .update({ status: "EXPIRED" })
      .eq("tenant_id", user.tenantId)
      .eq("status", "PENDING")
      .eq(col, val);
  }

  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase.from("client_invites").insert({
    tenant_id: user.tenantId,
    token,
    name,
    email,
    phone,
    expires_at: expiresAt,
  });
  if (error) return { ok: false as const, error: error.message };

  let whatsapp: "SENT" | "SKIPPED" | "FAILED" | null = null;
  try {
    const link = `${await getRequestOrigin()}/convite/${token}`;
    const tenant = await getCurrentTenant();
    ({ whatsapp } = await notifyInvite({ name, phone, email, tenantName: tenant.name, tenantId: user.tenantId, link }));
  } catch {
    whatsapp = phone ? "FAILED" : null;
  }
  revalidatePath("/admin/clientes");
  return { ok: true as const, token, whatsapp };
}

/** Cria uma campanha de marketing. */
export async function createCampaign(values: { name: string; segment: string; message: string }) {
  const gate = await checkFeature("marketing.basic");
  if (!gate.allowed) return { ok: false as const, error: gate.message, blocked: gate };
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  const { error } = await supabase.from("campaigns").insert({
    tenant_id: user.tenantId,
    name: values.name,
    segment: values.segment,
    message: values.message,
    status: "ACTIVE",
  });
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/marketing");
  return { ok: true as const };
}

/** Salva o branding (white-label) da unidade. */
// Logo: vazio/null (remove) ou URL pública do nosso Storage — o mesmo que o LogoMark aceita.
const logoUrlSchema = z
  .string()
  .trim()
  .nullable()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || isPublicStorageUrl(v), {
    message: "Envie a logo pelo botão de upload. Links de outros sites não são aceitos.",
  });

export async function saveBranding(values: { accent?: string; instagram?: string; logoUrl?: string | null }) {
  let logoUrl: string | null | undefined;
  if (values.logoUrl !== undefined) {
    const parsed = logoUrlSchema.safeParse(values.logoUrl);
    if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };
    logoUrl = parsed.data;
  }
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  // Atualiza só os campos informados (não apaga logo ao salvar cor/instagram).
  const patch: Record<string, unknown> = {};
  if (values.accent !== undefined) patch.accent = values.accent ?? null;
  if (values.instagram !== undefined) patch.instagram = values.instagram ?? null;
  if (logoUrl !== undefined) patch.logo_url = logoUrl;
  if (Object.keys(patch).length === 0) return { ok: true as const };
  const { error } = await supabase.from("branding").update(patch).eq("tenant_id", user.tenantId);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/config");
  revalidatePath("/admin");
  return { ok: true as const };
}

/** Mensagem da recusa de plano para cliente que ainda não criou o acesso (#130). */
const INVITED_NO_PLAN = "Este cliente ainda não criou o acesso.";

/**
 * Plano só para cliente que já criou o acesso: a mesma regra do filtro da tela de Clientes, agora
 * também no servidor (#130). A leitura passa pela RLS: cliente de outra barbearia nem é encontrado.
 */
async function refuseInvitedClient(clientId: string): Promise<string | null> {
  if (!clientId) return "Cliente inválido.";
  const supabase = await createSupabaseServerClient();
  const { data: client } = await supabase.from("clients").select("status").eq("id", clientId).maybeSingle();
  if (!client) return "Cliente não encontrado.";
  if (client.status === "INVITED") return INVITED_NO_PLAN;
  return null;
}

/** Atribui/renova um combo a um cliente (admin). Planos Livres. */
export async function assignComboToClient(clientId: string, comboPlanId: string) {
  const refused = await refuseInvitedClient(clientId);
  if (refused) return { ok: false as const, error: refused };
  const gate = await guardNewSubscriber(clientId);
  if (!gate.allowed) return { ok: false as const, error: gate.message, blocked: gate };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("assign_combo", {
    p_client_id: clientId,
    p_combo_plan_id: comboPlanId,
  });
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/clientes");
  return { ok: true as const };
}

/** #214: valida frequência e âncora do horário fixo e traduz os erros da função do banco. */
function fixedSlotArgs(slot: FixedSlotInput): { everyWeeks: FixedEveryWeeks; anchorDate: string | null } | { error: string } {
  const everyWeeks = slot.everyWeeks === undefined ? 1 : parseEveryWeeks(slot.everyWeeks);
  if (!everyWeeks) return { error: FIXED_PLAN_MESSAGES.invalidFrequency };
  const anchor = slot.anchorDate ?? null;
  if (anchor !== null && !/^\d{4}-\d{2}-\d{2}$/.test(anchor)) return { error: FIXED_PLAN_MESSAGES.invalidDate };
  if (anchor !== null && Number.isNaN(Date.parse(`${anchor}T00:00:00Z`))) return { error: FIXED_PLAN_MESSAGES.invalidDate };
  if (anchor !== null && fixedAnchorTooFar(anchor, saoPauloToday())) return { error: FIXED_PLAN_MESSAGES.anchorTooFar };
  return { everyWeeks, anchorDate: anchor };
}
function fixedPlanError(message: string): string {
  if (message.includes("FIXED_EVERY_WEEKS_INVALID")) return FIXED_PLAN_MESSAGES.invalidFrequency;
  if (message.includes("FIXED_ANCHOR_WEEKDAY")) return FIXED_PLAN_MESSAGES.anchorWeekday;
  if (message.includes("FIXED_ANCHOR_PAST")) return FIXED_PLAN_MESSAGES.anchorPast;
  return message;
}
/** Próximo horário fixo gerado (ISO) para mostrar "Próximo: 08/12". */
async function nextFixedAt(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, clientId: string): Promise<string | null> {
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

/** Ativa uma assinatura de HORÁRIO FIXO — o admin define dia/hora/barbeiro/serviço e o
 *  sistema reserva/agenda os cortes semanais. */
export async function activateFixedPlan(
  clientId: string,
  comboPlanId: string,
  slot: FixedSlotInput
) {
  const args = fixedSlotArgs(slot);
  if ("error" in args) return { ok: false as const, error: args.error };
  const refused = await refuseInvitedClient(clientId);
  if (refused) return { ok: false as const, error: refused };
  const gate = await guardNewSubscriber(clientId);
  if (!gate.allowed) return { ok: false as const, error: gate.message, blocked: gate };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("activate_fixed_plan", {
    p_client_id: clientId,
    p_combo_id: comboPlanId,
    p_weekday: slot.weekday,
    p_start_min: slot.startMin,
    p_barber_id: slot.barberId,
    p_service_id: null, // serviço vem do plano (combo_plans.service_id)
    p_every_weeks: args.everyWeeks,
    p_anchor_date: args.anchorDate,
  });
  if (error) return { ok: false as const, error: fixedPlanError(error.message) };
  try {
    await notifyPlanSubscribed(clientId, comboPlanId);
  } catch {
    /* notificação não deve quebrar o fluxo */
  }
  revalidatePath("/admin/clientes");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin");
  return { ok: true as const, nextAt: await nextFixedAt(supabase, clientId) };
}

/** Reposição manual de um corte do plano fixo (o admin decide em caso de falta). */
export async function addFixedMakeup(clientId: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("add_fixed_makeup", { p_client_id: clientId });
  if (error) return { ok: false as const, error: error.message };
  // Sincroniza o contador de "reservados" (saldo_cortes) com a nova reserva.
  await supabase.rpc("ensure_fixed_reservations", { p_client_id: clientId });
  revalidatePath("/admin/clientes");
  revalidatePath("/admin/agenda");
  return { ok: true as const };
}

/** Remove um corte do plano fixo (admin) — sempre a ÚLTIMA reserva da fila; as datas
 *  próximas não mudam.
 *  - Reserva extra (de um "Repor", acima do total do plano)? só cancela — desfaz a reposição.
 *  - Senão é DÉBITO (cliente já usou o corte, ex.: cortou antes de assinar): cancela com
 *    plan_debited=true, e o ensure_fixed_reservations não recria essa data (schema-31). */
export async function removeFixedCut(clientId: string) {
  if (!clientId) return { ok: false as const, error: "Cliente inválido." };
  const supabase = await createSupabaseServerClient();
  const { data: sub } = await supabase
    .from("client_subscriptions")
    .select("combo_plan_id, combo_plans(cuts, booking_mode)")
    .eq("client_id", clientId)
    .eq("status", "ACTIVE")
    .limit(1)
    .maybeSingle();
  const rel = sub?.combo_plans as { cuts?: number; booking_mode?: string } | { cuts?: number; booking_mode?: string }[] | null;
  const plan = Array.isArray(rel) ? rel[0] : rel;
  if (!sub || plan?.booking_mode !== "FIXED") return { ok: false as const, error: "Cliente sem plano fixo ativo." };
  const cuts = Math.max(1, Number(plan.cuts ?? 1));

  const { data: reservations } = await supabase
    .from("appointments")
    .select("id")
    .eq("client_id", clientId)
    .eq("combo_plan_id", sub.combo_plan_id as string)
    .eq("consumed_from_plan", true)
    .gt("start_at", new Date().toISOString())
    .neq("status", "CANCELLED")
    .order("start_at", { ascending: true });
  const list = reservations ?? [];
  if (!list.length) return { ok: false as const, error: "Cliente sem cortes reservados para remover." };

  const extra = list.length > cuts;
  const target = list[list.length - 1].id as string;
  const { error } = await supabase
    .from("appointments")
    .update({ status: "CANCELLED", plan_debited: !extra })
    .eq("id", target);
  if (error) return { ok: false as const, error: error.message };

  // Sincroniza o contador de "reservados" (saldo_cortes).
  await supabase.rpc("ensure_fixed_reservations", { p_client_id: clientId });
  try {
    await notifyAppointmentCancelled(target);
  } catch {
    /* notificação não deve quebrar o fluxo */
  }
  revalidatePath("/admin/clientes");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin");
  return { ok: true as const };
}

/** [Admin] Ajusta o saldo de cortes do plano ativo do cliente (+1 ou -1), limitado a 0..total. */
export async function adjustClientCuts(clientId: string, delta: number) {
  if (!clientId || (delta !== 1 && delta !== -1)) return { ok: false as const, error: "Ajuste inválido." };
  const supabase = await createSupabaseServerClient();
  const { data: sub } = await supabase
    .from("client_subscriptions")
    .select("id, saldo_cortes, combo_plans(cuts)")
    .eq("client_id", clientId)
    .eq("status", "ACTIVE")
    .limit(1)
    .maybeSingle();
  if (!sub) return { ok: false as const, error: "Cliente sem plano ativo." };
  const rel = sub.combo_plans as { cuts?: number } | { cuts?: number }[] | null;
  const total = Number((Array.isArray(rel) ? rel[0]?.cuts : rel?.cuts) ?? 0) || 0;
  const cur = Number(sub.saldo_cortes ?? 0);
  const next = Math.max(0, Math.min(total > 0 ? total : cur + 1, cur + delta));
  if (next !== cur) {
    const { error } = await supabase.from("client_subscriptions").update({ saldo_cortes: next }).eq("id", sub.id as string);
    if (error) return { ok: false as const, error: error.message };
  }
  revalidatePath("/admin/clientes");
  revalidatePath("/admin");
  return { ok: true as const, saldo: next };
}

/**
 * [Admin] Altera dia/horário/barbeiro e (#214) a frequência e o primeiro horário do plano FIXO.
 * Pela mesma função de ativação: confere a equipe e a barbearia do barbeiro, cancela só as
 * reservas fixas futuras não atendidas nem debitadas e gera as novas, numa transação.
 */
export async function changeFixedPlanSlot(clientId: string, input: FixedSlotInput) {
  if (!clientId) return { ok: false as const, error: "Cliente inválido." };
  if (!input.barberId) return { ok: false as const, error: "Selecione o barbeiro." };
  if (input.weekday < 0 || input.weekday > 6 || input.startMin < 0 || input.startMin >= 1440)
    return { ok: false as const, error: "Dia/horário inválidos." };
  const args = fixedSlotArgs(input);
  if ("error" in args) return { ok: false as const, error: args.error };
  const supabase = await createSupabaseServerClient();
  const { data: sub } = await supabase
    .from("client_subscriptions")
    .select("combo_plan_id, fixed_service_id")
    .eq("client_id", clientId)
    .eq("status", "ACTIVE")
    .limit(1)
    .maybeSingle();
  if (!sub) return { ok: false as const, error: "Cliente sem plano fixo ativo." };
  const { error } = await supabase.rpc("activate_fixed_plan", {
    p_client_id: clientId,
    p_combo_id: sub.combo_plan_id as string,
    p_weekday: input.weekday,
    p_start_min: input.startMin,
    p_barber_id: input.barberId,
    p_service_id: (sub.fixed_service_id as string | null) ?? null,
    p_every_weeks: args.everyWeeks,
    p_anchor_date: args.anchorDate,
  });
  if (error) return { ok: false as const, error: fixedPlanError(error.message) };
  revalidatePath("/admin/clientes");
  revalidatePath("/admin/agenda");
  return { ok: true as const, nextAt: await nextFixedAt(supabase, clientId) };
}

/** Cria um cliente rápido (admin) para agendar na hora. Retorna id + nome.
 *  Simples = só nome; completo = nome + telefone + e-mail. Sem convite. */
export async function createClientAdmin(input: { name: string; phone?: string; email?: string }) {
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  const name = input.name.trim();
  if (!name) return { ok: false as const, error: "Informe o nome do cliente." };
  const email = input.email?.trim() || null;
  const phone = input.phone?.trim() || null;

  // E-mail: se já existe cliente com o mesmo e-mail, reaproveita (não duplica).
  if (email) {
    const { data: existing } = await supabase
      .from("clients")
      .select("id, name")
      .eq("tenant_id", user.tenantId)
      .eq("email", email)
      .limit(1)
      .maybeSingle();
    if (existing) return { ok: true as const, client: { id: existing.id as string, name: existing.name as string } };
  }
  // Telefone: NÃO pode repetir — bloqueia e mostra o cliente que já tem o número.
  if (phone) {
    const digits = phone.replace(/\D/g, "");
    if (digits.length >= 10) {
      const { data: withPhone } = await supabase
        .from("clients")
        .select("id, name, phone")
        .eq("tenant_id", user.tenantId)
        .not("phone", "is", null);
      const dup = (withPhone ?? []).find((c) => String(c.phone ?? "").replace(/\D/g, "") === digits);
      if (dup) return { ok: false as const, error: `Já existe um cliente com esse telefone: ${dup.name as string}. Escolha outro número.` };
    }
  }

  const { data, error } = await supabase
    .from("clients")
    .insert({ tenant_id: user.tenantId, name, email, phone })
    .select("id, name")
    .single();
  if (error || !data) return { ok: false as const, error: error?.message ?? "Falha ao criar cliente." };
  revalidatePath("/admin/agenda");
  revalidatePath("/admin/clientes");
  return { ok: true as const, client: { id: data.id as string, name: data.name as string } };
}

/** Admin cadastra uma criança para um cliente. */
export async function adminAddChild(
  clientId: string,
  input: { name: string; age: number | null; photoUrl: string | null }
) {
  if (!clientId) return { ok: false as const, error: "Cliente inválido" };
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  const name = input.name.trim();
  if (!name) return { ok: false as const, error: "Informe o nome da criança." };
  const { error } = await supabase.from("children").insert({
    tenant_id: user.tenantId,
    client_id: clientId,
    name,
    age: input.age ?? null,
    photo_url: input.photoUrl ?? null,
  });
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/clientes");
  return { ok: true as const };
}

/** Cancela (remove) o plano ativo de um cliente — ação direta do admin. */
export async function cancelClientSubscription(clientId: string) {
  if (!clientId) return { ok: false as const, error: "Cliente inválido" };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("client_subscriptions")
    .update({ status: "CANCELLED" })
    .eq("client_id", clientId)
    .eq("status", "ACTIVE");
  if (error) return { ok: false as const, error: error.message };
  // Cancela as reservas futuras do plano (relevante para planos fixos).
  await supabase.rpc("cancel_future_plan_appointments", { p_client_id: clientId });
  try {
    await notifyPlanCancelled(clientId);
  } catch {
    /* notificação não deve quebrar o fluxo */
  }
  revalidatePath("/admin/clientes");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin");
  return { ok: true as const };
}

/** Salva as configurações da unidade (contato/horários) e marca o onboarding como feito. */
export async function saveUnitSettings(input: {
  phone?: string;
  address?: string;
  hoursWeekday?: string;
  hoursSaturday?: string;
}) {
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  const { data: existing } = await supabase
    .from("tenant_settings")
    .select("onboarded_at")
    .eq("tenant_id", user.tenantId)
    .maybeSingle();
  const { error } = await supabase.from("tenant_settings").upsert({
    tenant_id: user.tenantId,
    phone: input.phone?.trim() || null,
    address: input.address?.trim() || null,
    hours_weekday: input.hoursWeekday?.trim() || null,
    hours_saturday: input.hoursSaturday?.trim() || null,
    onboarded_at: existing?.onboarded_at ?? new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/config");
  revalidatePath("/admin");
  return { ok: true as const };
}

/** Adia o modal de onboarding por 24h (quando o admin dispensa ou vai configurar sem concluir). */
export async function snoozeOnboarding() {
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const };
  await supabase.from("tenant_settings").upsert({
    tenant_id: user.tenantId,
    onboarding_snoozed_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });
  return { ok: true as const };
}

/** Envia uma mensagem de suporte do admin para a plataforma (e-mail via Resend). */
export async function sendSupportMessage(input: { category: string; subject: string; message: string }) {
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  const message = (input.message ?? "").trim();
  if (!message) return { ok: false as const, error: "Escreva a sua mensagem." };

  const tenant = await getCurrentTenant();
  const cat = input.category === "administrativo" ? "Administrativo (William)" : "Técnico (Diego)";
  const assunto = (input.subject ?? "").trim();
  const subject = `[Suporte ${cat}] ${tenant.name}${assunto ? ` — ${assunto}` : ""}`;
  const html =
    `<p style="font-family:Arial,sans-serif;color:#4a453d;font-size:15px;line-height:1.6;">` +
    `<b>Barbearia:</b> ${tenant.name}<br/>` +
    `<b>Admin:</b> ${user.email ?? "—"}<br/>` +
    `<b>Categoria:</b> ${cat}<br/>` +
    `<b>Assunto:</b> ${assunto || "—"}</p>` +
    `<hr/><p style="font-family:Arial,sans-serif;color:#171412;font-size:15px;line-height:1.6;white-space:pre-wrap;">${message.replace(/</g, "&lt;")}</p>`;

  const r = await sendEmail({ to: "barberagencia@gmail.com", subject, html });

  const supabase = await createSupabaseServerClient();
  await supabase.from("notification_log").insert({
    tenant_id: user.tenantId,
    channel: "email",
    template: "support",
    recipient: "barberagencia@gmail.com",
    status: r.ok ? "SENT" : r.skipped ? "SKIPPED" : "FAILED",
  });

  if (r.skipped) return { ok: false as const, error: "Envio de e-mail não configurado no servidor (RESEND_API_KEY)." };
  if (!r.ok) return { ok: false as const, error: "Falha ao enviar. Tente novamente em instantes." };
  return { ok: true as const };
}

/** Registra um saque/retirada do caixa. */
export async function registerWithdrawal(amountBRL: number, note?: string) {
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  const { error } = await supabase.from("financial_entries").insert({
    tenant_id: user.tenantId,
    type: "WITHDRAWAL",
    amount_brl: amountBRL,
    ref_kind: "withdrawal",
    note: note ?? null,
  });
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/financeiro");
  return { ok: true as const };
}

/** Novo agendamento pelo admin — nasce CONFIRMED e consome 1 corte se for plano. */
export async function createAppointmentAdmin(input: {
  clientId: string;
  barberId: string | null;
  serviceId: string | null;
  comboPlanId: string | null;
  startAt: string;
  usePlan: boolean;
  childId?: string | null;
}) {
  if (!input.clientId || !input.startAt) return { ok: false as const, error: "Dados incompletos" };
  const gate = await checkLimit("appointments.monthly");
  if (!gate.allowed) return { ok: false as const, error: gate.message, blocked: gate };
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };

  let needMin = 30;
  if (!input.usePlan && input.serviceId) {
    const { data: svcDur } = await supabase.from("services").select("duration_min").eq("id", input.serviceId).maybeSingle();
    if (svcDur?.duration_min) needMin = Number(svcDur.duration_min);
  }
  if (input.barberId) {
    const fit = await assertSlotFree(supabase, input.barberId, input.startAt, needMin);
    if (!fit.ok) return { ok: false as const, error: fit.error };
  }

  const { data, error } = await supabase
    .from("appointments")
    .insert({
      tenant_id: user.tenantId,
      client_id: input.clientId,
      barber_id: input.barberId,
      service_id: input.usePlan ? null : input.serviceId,
      combo_plan_id: input.usePlan ? input.comboPlanId : null,
      start_at: input.startAt,
      status: "CONFIRMED",
      consumed_from_plan: input.usePlan,
      child_id: input.childId ?? null,
    })
    .select("id")
    .single();
  if (error) return { ok: false as const, error: error.message };

  // Lança o serviço agendado como item base da comanda (senão o Pedido fica zerado).
  // No corte do plano (usePlan) não há serviço avulso → a comanda segue coberta/R$ 0.
  if (!input.usePlan && input.serviceId) {
    const { data: svc } = await supabase
      .from("services")
      .select("name, price_brl, duration_min")
      .eq("id", input.serviceId)
      .maybeSingle();
    if (svc) {
      await supabase.from("appointment_items").insert({
        appointment_id: data.id,
        tenant_id: user.tenantId,
        kind: "service",
        ref_id: input.serviceId,
        name: svc.name,
        price_brl: svc.price_brl,
        qty: 1,
        duration_min: svc.duration_min ?? 0,
        covered_by_plan: false,
      });
    }
  }

  if (input.usePlan) {
    const { error: rpcErr } = await supabase.rpc("consume_cut", { p_client_id: input.clientId });
    if (rpcErr) {
      await supabase.from("appointments").delete().eq("id", data.id);
      return { ok: false as const, error: rpcErr.message };
    }
  }
  // Agendamento do admin nasce confirmado → avisa o cliente (WhatsApp/e-mail).
  try {
    await notifyAppointmentConfirmed(data.id as string);
  } catch {
    /* notificação não deve quebrar o fluxo */
  }
  revalidatePath("/admin/agenda");
  revalidatePath("/admin");
  return { ok: true as const };
}

/** Aprova um pedido de plano (troca → assign_combo; cancelamento → CANCELLED). */
export async function approvePlanRequest(id: string) {
  const supabase = await createSupabaseServerClient();
  const { data: req } = await supabase
    .from("plan_requests")
    .select("client_id, type, combo_plan_id, status")
    .eq("id", id)
    .maybeSingle();
  if (!req || req.status !== "PENDING") return { ok: false as const, error: "Pedido inválido" };

  if ((req.type === "CHANGE" || req.type === "SUBSCRIBE") && req.combo_plan_id) {
    const gate = await guardNewSubscriber(req.client_id);
    if (!gate.allowed) return { ok: false as const, error: gate.message, blocked: gate };
    const { error } = await supabase.rpc("assign_combo", {
      p_client_id: req.client_id,
      p_combo_plan_id: req.combo_plan_id,
    });
    if (error) return { ok: false as const, error: error.message };
    try {
      await notifyPlanSubscribed(req.client_id, req.combo_plan_id);
    } catch {
      /* notificação não deve quebrar o fluxo */
    }
  } else if (req.type === "CANCEL") {
    // Cancela o plano e, se for fixo, as reservas futuras dele, na mesma transação (schema-59).
    const { error } = await supabase.rpc("cancel_client_plan", { p_client_id: req.client_id });
    if (error) return { ok: false as const, error: error.message };
    try {
      await notifyPlanCancelled(req.client_id);
    } catch {
      /* notificação não deve quebrar o fluxo */
    }
  }

  await supabase
    .from("plan_requests")
    .update({ status: "APPROVED", resolved_at: new Date().toISOString() })
    .eq("id", id);
  revalidatePath("/admin/solicitacoes");
  revalidatePath("/admin");
  return { ok: true as const };
}

/** Aprova um pedido de assinatura de plano FIXO, definindo o slot (dia/hora/barbeiro/serviço). */
export async function approveFixedPlanRequest(
  id: string,
  slot: FixedSlotInput
) {
  const args = fixedSlotArgs(slot);
  if ("error" in args) return { ok: false as const, error: args.error };
  const supabase = await createSupabaseServerClient();
  const { data: req } = await supabase
    .from("plan_requests")
    .select("client_id, combo_plan_id, status")
    .eq("id", id)
    .maybeSingle();
  if (!req || req.status !== "PENDING" || !req.combo_plan_id)
    return { ok: false as const, error: "Pedido inválido" };

  const gate = await guardNewSubscriber(req.client_id);
  if (!gate.allowed) return { ok: false as const, error: gate.message, blocked: gate };

  const { error } = await supabase.rpc("activate_fixed_plan", {
    p_client_id: req.client_id,
    p_combo_id: req.combo_plan_id,
    p_weekday: slot.weekday,
    p_start_min: slot.startMin,
    p_barber_id: slot.barberId,
    p_service_id: null, // serviço vem do plano (combo_plans.service_id)
    p_every_weeks: args.everyWeeks,
    p_anchor_date: args.anchorDate,
  });
  if (error) return { ok: false as const, error: fixedPlanError(error.message) };
  try {
    await notifyPlanSubscribed(req.client_id, req.combo_plan_id);
  } catch {
    /* notificação não deve quebrar o fluxo */
  }
  await supabase
    .from("plan_requests")
    .update({ status: "APPROVED", resolved_at: new Date().toISOString() })
    .eq("id", id);
  revalidatePath("/admin/solicitacoes");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin");
  return { ok: true as const, nextAt: await nextFixedAt(supabase, req.client_id) };
}

/** Recusa um pedido de plano (nada muda no plano). */
export async function rejectPlanRequest(id: string) {
  const supabase = await createSupabaseServerClient();
  const { data: req } = await supabase
    .from("plan_requests")
    .select("client_id, type, combo_plan_id, status")
    .eq("id", id)
    .maybeSingle();
  if (!req || req.status !== "PENDING") return { ok: false as const, error: "Pedido inválido" };
  const { error } = await supabase
    .from("plan_requests")
    .update({ status: "REJECTED", resolved_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "PENDING");
  if (error) return { ok: false as const, error: error.message };
  try {
    await notifyPlanRejected(req.client_id, req.combo_plan_id, req.type);
  } catch {
    /* notificação não deve quebrar o fluxo */
  }
  revalidatePath("/admin/solicitacoes");
  revalidatePath("/admin");
  return { ok: true as const };
}

/** Detalhe do cliente (para o drawer de visualização). */
export async function fetchClientDetail(id: string) {
  return getClientDetail(id);
}

/** Salva (substitui) os horários de trabalho de um barbeiro. */
export async function saveWorkingHours(
  barberId: string,
  entries: { weekday: number; startMin: number; endMin: number }[]
) {
  const supabase = await createSupabaseServerClient();
  const { error: delErr } = await supabase.from("working_hours").delete().eq("barber_id", barberId);
  if (delErr) return { ok: false as const, error: delErr.message };
  const valid = entries.filter((e) => e.endMin > e.startMin);
  if (valid.length) {
    const rows = valid.map((e) => ({
      barber_id: barberId,
      weekday: e.weekday,
      start_min: e.startMin,
      end_min: e.endMin,
    }));
    const { error } = await supabase.from("working_hours").insert(rows);
    if (error) return { ok: false as const, error: error.message };
  }
  revalidatePath("/admin/barbeiros");
  return { ok: true as const };
}

/** Cria um bloqueio/folga na agenda (barbeiro específico ou toda a barbearia). */
export async function addScheduleBlock(input: {
  barberId?: string | null;
  startsAt: string;
  endsAt: string;
  reason?: string | null;
}) {
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  const start = new Date(input.startsAt);
  const end = new Date(input.endsAt);
  if (!(start.getTime() < end.getTime())) return { ok: false as const, error: "O fim precisa ser maior que o início." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("schedule_blocks").insert({
    tenant_id: user.tenantId,
    barber_id: input.barberId || null,
    starts_at: start.toISOString(),
    ends_at: end.toISOString(),
    reason: input.reason?.trim() || null,
  });
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/agenda");
  return { ok: true as const };
}

/** Remove um bloqueio/folga da agenda. */
export async function removeScheduleBlock(id: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("schedule_blocks").delete().eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/agenda");
  return { ok: true as const };
}

/** [Admin] Cria/edita um plano (combo) e sincroniza os serviços do combo. */
export async function savePlan(
  id: string | null,
  values: { name: string; cuts: number; scope?: string; priceBrl: number; bookingMode: string; forfeitOnNoshow: boolean; active: boolean },
  serviceIds: string[]
) {
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  const name = values.name?.trim();
  if (!name) return { ok: false as const, error: "Informe o nome do plano." };
  const supabase = await createSupabaseServerClient();
  const clean = [...new Set(serviceIds.filter(Boolean))];
  const payload = {
    name,
    cuts: Math.max(0, Math.floor(Number(values.cuts) || 0)),
    scope: values.scope?.trim() || null,
    price_brl: Number(values.priceBrl) || 0,
    booking_mode: values.bookingMode === "FIXED" ? "FIXED" : "FLEXIBLE",
    forfeit_on_noshow: !!values.forfeitOnNoshow,
    service_id: clean[0] ?? null, // semente do modo FIXO
    active: values.active !== false,
  };

  let planId = id;
  if (id) {
    const { error } = await supabase.from("combo_plans").update(payload).eq("id", id);
    if (error) return { ok: false as const, error: error.message };
  } else {
    const { data, error } = await supabase.from("combo_plans").insert({ ...payload, tenant_id: user.tenantId }).select("id").single();
    if (error) return { ok: false as const, error: error.message };
    planId = data.id as string;
  }

  await supabase.from("combo_plan_services").delete().eq("combo_plan_id", planId);
  if (clean.length) {
    const { error } = await supabase.from("combo_plan_services").insert(clean.map((s) => ({ combo_plan_id: planId, service_id: s })));
    if (error) return { ok: false as const, error: error.message };
  }
  revalidatePath("/admin/servicos");
  return { ok: true as const };
}

/** [Admin] Desativa um plano (soft delete). */
export async function deletePlan(id: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("combo_plans").update({ active: false }).eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/servicos");
  return { ok: true as const };
}

/** [Barbearia] Solicita o relatório financeiro do MÊS: gera o PDF e envia no
 *  WhatsApp da própria barbearia (via gateway) e registra a solicitação. */
export async function requestFinancialReport() {
  const user = await getSessionUser();
  if (!user?.tenantId || !user.role || !isUnitAdmin(user.role)) return { ok: false as const, error: "Sem permissão" };
  const { url: base, token } = waGatewayEnv() ?? {};
  if (!base || !token) return { ok: false as const, error: "WhatsApp da barbearia não configurado. Conecte em Configurações." };

  let ok = false;
  let phone: string | undefined;
  let error: string | undefined;
  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/report/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-wa-token": token },
      body: JSON.stringify({ tenant: user.tenantId }), // sem from/to → mês corrente
      signal: AbortSignal.timeout(60000),
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; phone?: string };
    phone = data.phone;
    ok = res.ok && data.ok !== false;
    if (!ok) error = data.error || `Gateway respondeu ${res.status}`;
  } catch (e) {
    error = e instanceof Error ? e.message : "Falha de rede";
  }

  // Registro da solicitação (auditoria — visível ao Master pelos logs).
  try {
    const admin = createSupabaseAdminClient();
    await admin.from("notification_log").insert({
      tenant_id: user.tenantId,
      channel: "whatsapp",
      template: "report_requested",
      recipient: phone ?? null,
      status: ok ? "SENT" : "FAILED",
    });
  } catch {
    /* log não bloqueia */
  }

  if (!ok) {
    const friendly = /not_connected|needs_reconnect|409/.test(error ?? "")
      ? "O WhatsApp da barbearia não está conectado. Conecte em Configurações e tente de novo."
      : /sem telefone|phone/.test(error ?? "")
        ? "A barbearia não tem telefone cadastrado (Configurações)."
        : "Não foi possível solicitar o relatório agora. Tente de novo mais tarde.";
    return { ok: false as const, error: friendly };
  }
  return { ok: true as const, phone };
}

/** Marca uma retirada de produto como entregue (PICKED_UP). */
export async function markReservationPickedUp(id: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("product_reservations")
    .update({ status: "PICKED_UP" })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/solicitacoes");
  revalidatePath("/admin");
  return { ok: true as const };
}

/** Cancela uma retirada de produto. */
export async function cancelReservation(id: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("product_reservations")
    .update({ status: "CANCELLED" })
    .eq("id", id);
  if (error) return { ok: false as const, error: error.message };
  try {
    await notifyReservationCancelled(id);
  } catch {
    /* notificação não deve quebrar o fluxo */
  }
  revalidatePath("/admin/solicitacoes");
  revalidatePath("/admin");
  return { ok: true as const };
}

/** Inicia o atendimento (comanda) — dispara o cronômetro e avisa o cliente. */
export async function startService(id: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("appointments")
    .update({ service_started_at: new Date().toISOString() })
    .eq("id", id);
  if (!error) {
    try {
      await notifyServiceStarted(id);
    } catch {
      /* não bloqueia o início se a notificação falhar */
    }
  }
  revalidatePath("/admin/pedidos");
  revalidatePath("/admin/agenda");
  return { ok: !error, error: error?.message };
}

/** Adiciona um item (serviço/produto) à comanda durante o atendimento. */
export async function addComandaItem(
  appointmentId: string,
  item: { kind: "service" | "product"; refId: string | null; name: string; priceBRL: number; qty: number; durationMin?: number }
) {
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  const { error } = await supabase.from("appointment_items").insert({
    appointment_id: appointmentId,
    tenant_id: user.tenantId,
    kind: item.kind,
    ref_id: item.refId,
    name: item.name,
    price_brl: item.priceBRL,
    qty: item.qty,
    duration_min: item.durationMin ?? 0,
    covered_by_plan: false,
    added_later: true,
  });
  if (!error) {
    try {
      await notifyServiceAdded(appointmentId, {
        kind: item.kind,
        name: item.name,
        qty: item.qty,
        priceBRL: item.priceBRL,
      });
    } catch {
      /* notificação não deve quebrar o fluxo */
    }
  }
  revalidatePath("/admin/pedidos");
  return { ok: !error, error: error?.message };
}

/** Remove um item da comanda. */
export async function removeComandaItem(itemId: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("appointment_items").delete().eq("id", itemId);
  revalidatePath("/admin/pedidos");
  return { ok: !error, error: error?.message };
}

/** Finaliza a comanda: lança o total (exceto o coberto pelo plano) no financeiro e marca Atendido. */
export async function finalizeComanda(appointmentId: string, method: string) {
  const supabase = await createSupabaseServerClient();
  const { data: appt } = await supabase
    .from("appointments")
    .select("client_id, appointment_items(kind, ref_id, name, price_brl, qty, covered_by_plan)")
    .eq("id", appointmentId)
    .maybeSingle();
  if (!appt) return { ok: false as const, error: "Comanda não encontrada" };

  const items = (appt.appointment_items ?? []).filter((i) => !i.covered_by_plan);
  const total = items.reduce((s, i) => s + Number(i.price_brl) * i.qty, 0);

  if (total > 0) {
    const res = await createSale({
      clientId: (appt.client_id as string) ?? null,
      method,
      items: items.map((i) => ({
        kind: i.kind as "service" | "product",
        refId: (i.ref_id as string) ?? "",
        name: i.name as string,
        priceBRL: Number(i.price_brl),
        qty: i.qty as number,
      })),
    });
    if (!res.ok) return res;
  }

  const { error } = await supabase
    .from("appointments")
    .update({ status: "DONE", service_ended_at: new Date().toISOString() })
    .eq("id", appointmentId);
  if (error) return { ok: false as const, error: error.message };

  try {
    await notifyServiceFinished(appointmentId);
  } catch {
    /* não bloqueia o fechamento se a notificação falhar */
  }

  revalidatePath("/admin/pedidos");
  revalidatePath("/admin/agenda");
  revalidatePath("/admin/financeiro");
  revalidatePath("/admin");
  return { ok: true as const };
}

/** Salva a foto (avatar) de um cliente (upload feito no browser). */
export async function updateClientAvatar(clientId: string, avatarUrl: string) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("clients").update({ avatar_url: avatarUrl }).eq("id", clientId);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/clientes");
  return { ok: true as const };
}

/** Cancelar (admin) — devolve o corte ao saldo se era do plano. */
export async function adminCancelAppointment(id: string) {
  const supabase = await createSupabaseServerClient();
  const { data: appt } = await supabase
    .from("appointments")
    .select("client_id, consumed_from_plan")
    .eq("id", id)
    .maybeSingle();
  const { error } = await supabase.from("appointments").update({ status: "CANCELLED" }).eq("id", id);
  if (!error && appt?.consumed_from_plan) {
    await supabase.rpc("return_cut", { p_client_id: appt.client_id });
  }
  if (!error) {
    try {
      await notifyAppointmentCancelled(id);
    } catch {
      /* notificação não deve quebrar o fluxo */
    }
  }
  revalidatePath("/admin/agenda");
  revalidatePath("/admin");
  return { ok: !error, error: error?.message };
}

/** Liga/desliga o aceite automático das solicitações de agendamento. */
export async function setAutoAcceptAppointments(enabled: boolean) {
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem tenant" };
  const { error } = await supabase.from("tenant_settings").upsert(
    {
      tenant_id: user.tenantId,
      auto_accept_appointments: !!enabled,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "tenant_id" }
  );
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/admin/solicitacoes");
  return { ok: true as const };
}
