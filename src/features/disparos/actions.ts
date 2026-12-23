"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/auth/acting";
import { isUnitAdmin } from "@/lib/rbac";
import { getCurrentTenant } from "@/lib/tenant/resolve";
import { addSaoPauloDays, formatInSaoPaulo, saoPauloDayKey, saoPauloDayRange } from "@/lib/datetime";
import { BARBERAGENCIA_EMAIL } from "@/lib/contact";
import { sendEmail } from "@/server/notifications/resend";
import { sendWhatsAppPaced } from "@/server/notifications/whatsapp";
import { hitRateLimit } from "@/server/rate-limit";
import {
  escapeHtml,
  firstName,
  isCampaignCandidate,
  withOptOutLine,
} from "@/features/marketing/rules";
import {
  buildReminderMessage,
  reminderBookingLink,
  reminderFirstName,
  reminderPhone,
} from "@/features/reminders/rules";
import { SCHEMA_MSG, getDisparosAccess, schemaMissing } from "./data";
import {
  AUDIENCE_CAP,
  DISPARO_BATCH,
  DISPARO_DAILY_LIMIT,
  DISPARO_HOURLY_LIMIT,
  DISPAROS_ADDON_KEY,
  DISPAROS_PRICE_BRL,
  REMINDER_WINDOW_DAYS,
  appointmentEligible,
  audienceKey,
  broadcastAudience,
  broadcastFilterById,
  nextBatch,
  parseExplicitIds,
  quotaDecision,
  reminderCooldownBlocks,
  requestDecision,
  sendGuard,
  validateBroadcastMessage,
  type BroadcastClient,
  type BroadcastFilterId,
} from "./rules";

type DbError = { code?: string; message?: string } | null;
type ShopClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;

function one<T>(rel: T | T[] | null | undefined): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? (rel[0] ?? null) : rel;
}

const INACTIVE_MSG = "O pacote Disparos não está ativo. Solicite a ativação no Marketplace.";
const CONFIRM_MSG = "Confirme o envio antes de disparar.";

async function requireShop() {
  const user = await getSessionUser();
  if (!user?.tenantId || !user.role || !isUnitAdmin(user.role)) {
    return { ok: false as const, error: "Sem barbearia nesta sessão." };
  }
  const access = await getDisparosAccess();
  if (!access.ok) return { ok: false as const, error: access.error };
  if (!access.schemaReady) return { ok: false as const, error: SCHEMA_MSG };
  return { ok: true as const, user, status: access.status };
}

async function requireActive(confirm: boolean) {
  const shop = await requireShop();
  if (!shop.ok) return shop;
  const gate = sendGuard({ status: shop.status, confirm });
  if (!gate.ok) {
    return { ok: false as const, error: gate.reason === "confirm" ? CONFIRM_MSG : INACTIVE_MSG };
  }
  return { ok: true as const, user: shop.user, tenantId: shop.user.tenantId! };
}

function quotaText(reason: "hourly" | "daily"): string {
  if (reason === "daily") {
    return `O teto de ${DISPARO_DAILY_LIMIT} disparos em 24 horas foi atingido. Nada mais foi enviado agora.`;
  }
  return `O teto de ${DISPARO_HOURLY_LIMIT} disparos nesta hora foi atingido. Nada mais foi enviado agora.`;
}

async function countSince(supabase: ShopClient, sinceIso: string): Promise<number | "missing" | "error"> {
  const [manual, bulk] = await Promise.all([
    supabase
      .from("manual_reminder_dispatches")
      .select("id", { count: "exact", head: true })
      .gte("created_at", sinceIso)
      .in("status", ["SENT", "FAILED"]),
    supabase
      .from("whatsapp_broadcast_deliveries")
      .select("id", { count: "exact", head: true })
      .gte("created_at", sinceIso)
      .in("status", ["SENT", "FAILED"]),
  ]);
  if (schemaMissing(manual.error) || schemaMissing(bulk.error)) return "missing";
  if (manual.error || bulk.error) return "error";
  return (manual.count ?? 0) + (bulk.count ?? 0);
}

async function usage(supabase: ShopClient): Promise<{ hourlyUsed: number; dailyUsed: number } | { error: string }> {
  const now = Date.now();
  const [hour, day] = await Promise.all([
    countSince(supabase, new Date(now - 60 * 60 * 1000).toISOString()),
    countSince(supabase, new Date(now - 24 * 60 * 60 * 1000).toISOString()),
  ]);
  if (hour === "missing" || day === "missing") return { error: SCHEMA_MSG };
  if (hour === "error" || day === "error") return { error: "Não foi possível conferir o limite de envio. Nada foi enviado." };
  return { hourlyUsed: hour, dailyUsed: day };
}

function reminderWindow(now = new Date()) {
  const today = saoPauloDayKey(now);
  return {
    start: saoPauloDayRange(today).start,
    end: saoPauloDayRange(addSaoPauloDays(today, REMINDER_WINDOW_DAYS)).start,
  };
}

type Target = {
  appointmentId: string | null;
  clientId: string;
  phone: string;
  message: string;
  name: string;
};

async function resolveTarget(
  supabase: ShopClient,
  kind: string,
  id: string,
  shopName: string,
  subdomain: string,
  address: string | null
): Promise<{ ok: true; target: Target } | { ok: false; error: string }> {
  if (!isUuid(id)) return { ok: false, error: "Seleção inválida." };
  const link = reminderBookingLink(subdomain);
  if (kind === "appointment") {
    const res = await supabase
      .from("appointments")
      .select("id, start_at, status, client_id, clients(name, phone), services(name), combo_plans(name), barbers(name)")
      .eq("id", id)
      .maybeSingle();
    if (res.error) return { ok: false, error: res.error.message };
    const row = res.data as Record<string, unknown> | null;
    if (!row) return { ok: false, error: "Horário não encontrado." };
    const window = reminderWindow();
    const startMs = Date.parse(row.start_at as string);
    if (!appointmentEligible(String(row.status ?? ""), startMs, window.start.getTime(), window.end.getTime())) {
      return { ok: false, error: "Só dá para lembrar um horário confirmado de hoje até os próximos 30 dias." };
    }
    const client = one(row.clients as { name?: string; phone?: string | null } | { name?: string; phone?: string | null }[] | null);
    const phone = reminderPhone(client?.phone ?? null);
    if (!phone || !row.client_id) return { ok: false, error: "Esse horário não tem um WhatsApp válido." };
    const service =
      one(row.services as { name?: string } | { name?: string }[] | null)?.name ||
      one(row.combo_plans as { name?: string } | { name?: string }[] | null)?.name ||
      "atendimento";
    const barber = one(row.barbers as { name?: string } | { name?: string }[] | null)?.name ?? null;
    const when = formatInSaoPaulo(row.start_at as string, "EEEE, dd/MM");
    const body = buildReminderMessage({
      shop: shopName,
      firstName: reminderFirstName(client?.name),
      service,
      time: formatInSaoPaulo(row.start_at as string, "HH:mm"),
      barber,
      address,
      link,
    });
    return {
      ok: true,
      target: {
        appointmentId: row.id as string,
        clientId: row.client_id as string,
        phone,
        name: client?.name?.trim() || "Cliente",
        message: `${when}\n${body}`,
      },
    };
  }
  if (kind !== "client") return { ok: false, error: "Escolha um horário ou um cliente." };
  const res = await supabase.from("clients").select("id, name, phone, active, status").eq("id", id).maybeSingle();
  if (res.error) return { ok: false, error: res.error.message };
  const row = res.data as { id: string; name: string | null; phone: string | null; active: boolean | null; status: string | null } | null;
  if (!row) return { ok: false, error: "Cliente não encontrado." };
  if (!isCampaignCandidate({ active: row.active !== false, status: row.status })) {
    return { ok: false, error: "Esse cliente não pode receber o lembrete." };
  }
  const phone = reminderPhone(row.phone);
  if (!phone) return { ok: false, error: "Esse cliente não tem um WhatsApp válido." };
  const helloName = reminderFirstName(row.name);
  const hello = helloName ? `Oi, ${helloName}!` : "Oi!";
  const lines = [`${hello} Lembrete da ${shopName}: estamos te esperando. Chama a gente para marcar seu horário. ✂️`];
  if (link) lines.push(link);
  return {
    ok: true,
    target: {
      appointmentId: null,
      clientId: row.id,
      phone,
      name: row.name?.trim() || "Cliente",
      message: lines.join("\n"),
    },
  };
}

async function shopContext(tenantId: string) {
  const tenant = await getCurrentTenant();
  if (tenant.id !== tenantId) return { ok: false as const, error: "Barbearia da sessão não confere." };
  const supabase = await createSupabaseServerClient();
  const settings = await supabase.from("tenant_settings").select("address").maybeSingle();
  return {
    ok: true as const,
    supabase,
    shop: tenant.name,
    subdomain: tenant.subdomain,
    address: (settings.data?.address as string | null) ?? null,
  };
}

async function lastSentAt(supabase: ShopClient, target: Target): Promise<string | null | "error"> {
  let query = supabase
    .from("manual_reminder_dispatches")
    .select("created_at")
    .eq("status", "SENT")
    .order("created_at", { ascending: false })
    .limit(1);
  query = target.appointmentId
    ? query.eq("appointment_id", target.appointmentId)
    : query.eq("client_id", target.clientId).is("appointment_id", null);
  const res = await query;
  if (schemaMissing(res.error)) return "error";
  if (res.error) return "error";
  const row = (res.data ?? [])[0] as { created_at?: string } | undefined;
  return row?.created_at ?? null;
}

export async function previewManualReminder(input: { kind: string; id: string }) {
  const shop = await requireActive(true);
  if (!shop.ok) return shop;
  const ctx = await shopContext(shop.tenantId);
  if (!ctx.ok) return ctx;
  const resolved = await resolveTarget(ctx.supabase, input.kind, input.id, ctx.shop, ctx.subdomain, ctx.address);
  if (!resolved.ok) return resolved;
  const last = await lastSentAt(ctx.supabase, resolved.target);
  if (last === "error") return { ok: false as const, error: "Não foi possível conferir o último lembrete." };
  return {
    ok: true as const,
    name: resolved.target.name,
    phone: resolved.target.phone,
    message: resolved.target.message,
    cooldown: reminderCooldownBlocks(last, Date.now()),
  };
}

export async function sendManualReminder(input: { kind: string; id: string; confirm: boolean }) {
  const shop = await requireActive(input.confirm === true);
  if (!shop.ok) return shop;
  const ctx = await shopContext(shop.tenantId);
  if (!ctx.ok) return ctx;
  const resolved = await resolveTarget(ctx.supabase, input.kind, input.id, ctx.shop, ctx.subdomain, ctx.address);
  if (!resolved.ok) return resolved;
  const target = resolved.target;
  if (target.message.length > 2000) return { ok: false as const, error: "A mensagem ficou longa demais." };

  const last = await lastSentAt(ctx.supabase, target);
  if (last === "error") return { ok: false as const, error: "Não foi possível conferir o último lembrete. Nada foi enviado." };
  if (reminderCooldownBlocks(last, Date.now())) {
    return { ok: false as const, error: "Esse lembrete acabou de sair. Espere um minuto para mandar de novo." };
  }

  const spent = await usage(ctx.supabase);
  if ("error" in spent) return { ok: false as const, error: spent.error };
  const quota = quotaDecision(spent);
  if (!quota.ok) return { ok: false as const, error: quotaText(quota.reason) };

  const hit = await hitRateLimit("whatsapp_disparo", shop.tenantId, {
    limit: DISPARO_HOURLY_LIMIT,
    windowSeconds: 60 * 60,
  });
  if (hit === "unavailable") return { ok: false as const, error: "Não foi possível conferir o limite de envio. Nada foi enviado." };
  if (hit === "limited") return { ok: false as const, error: quotaText("hourly") };

  const sent = await sendWhatsAppPaced(target.phone, target.message, shop.tenantId);
  if (sent.skipped) return { ok: false as const, error: "O WhatsApp da barbearia não está conectado. Nada foi enviado." };
  if (sent.limited) return { ok: false as const, error: "O gateway segurou o ritmo para proteger o número. Tente de novo daqui a pouco." };
  if (sent.error && !sent.ok) {
    await ctx.supabase.from("manual_reminder_dispatches").insert({
      tenant_id: shop.tenantId,
      appointment_id: target.appointmentId,
      client_id: target.clientId,
      recipient: target.phone,
      message: target.message,
      status: "FAILED",
    });
    return { ok: false as const, error: "Não foi possível enviar o lembrete." };
  }

  const logged = await ctx.supabase.from("manual_reminder_dispatches").insert({
    tenant_id: shop.tenantId,
    appointment_id: target.appointmentId,
    client_id: target.clientId,
    recipient: target.phone,
    message: target.message,
    status: "SENT",
  });
  if (logged.error) {
    if (schemaMissing(logged.error)) return { ok: false as const, error: SCHEMA_MSG };
    return { ok: false as const, error: "O WhatsApp saiu, mas o registro falhou. Não confirme de novo agora." };
  }
  await ctx.supabase.from("notification_log").insert({
    tenant_id: shop.tenantId,
    channel: "whatsapp",
    template: "disparo_lembrete",
    recipient: target.phone,
    status: "SENT",
  });
  revalidatePath("/admin/marketing-place");
  return { ok: true as const, name: target.name };
}

type AudienceLoaded =
  | { ok: true; send: BroadcastClient[]; optOut: number; noPhone: number }
  | { ok: false; error: string };

async function loadAudience(
  supabase: ShopClient,
  filterId: BroadcastFilterId,
  explicitIds: readonly string[]
): Promise<AudienceLoaded> {
  const since = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
  const [clientsRes, subsRes, recentRes] = await Promise.all([
    supabase.from("clients").select("id, name, phone, marketing_opt_out, active, status").limit(AUDIENCE_CAP + 1),
    filterId === "assinantes"
      ? supabase.from("client_subscriptions").select("client_id").eq("status", "ACTIVE").limit(AUDIENCE_CAP + 1)
      : Promise.resolve({ data: [], error: null }),
    filterId === "inativos_60"
      ? supabase
          .from("appointments")
          .select("client_id")
          .gt("start_at", since)
          .not("status", "in", "(CANCELLED,EXPIRED)")
          .limit(AUDIENCE_CAP + 1)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (schemaMissing(clientsRes.error as DbError)) return { ok: false, error: SCHEMA_MSG };
  if (clientsRes.error) return { ok: false, error: clientsRes.error.message };
  if (subsRes.error) return { ok: false, error: subsRes.error.message };
  if (recentRes.error) return { ok: false, error: recentRes.error.message };
  if ((clientsRes.data ?? []).length > AUDIENCE_CAP || (subsRes.data ?? []).length > AUDIENCE_CAP || (recentRes.data ?? []).length > AUDIENCE_CAP) {
    return { ok: false, error: "Há clientes ou horários demais para montar este envio com segurança. Nada foi enviado." };
  }
  const clients: BroadcastClient[] = ((clientsRes.data ?? []) as Record<string, unknown>[]).map((row) => ({
    id: row.id as string,
    name: (row.name as string) ?? "",
    phone: (row.phone as string | null) ?? null,
    marketingOptOut: row.marketing_opt_out === true,
    active: row.active !== false,
    status: (row.status as string | null) ?? null,
  }));
  const subscriberIds = new Set(((subsRes.data ?? []) as { client_id: string }[]).map((row) => row.client_id));
  const recentIds = new Set(((recentRes.data ?? []) as { client_id: string }[]).map((row) => row.client_id));
  const audience = broadcastAudience(clients, {
    filterId,
    subscriberIds,
    recentIds,
    explicitIds,
    candidate: isCampaignCandidate,
    phoneOk: (phone) => reminderPhone(phone) != null,
  });
  return { ok: true, ...audience };
}

function explicitFor(filterId: BroadcastFilterId, clientIds: unknown) {
  if (filterId !== "escolhidos") return { ok: true as const, ids: [] as string[] };
  const parsed = parseExplicitIds(clientIds);
  if (!parsed.ok) return parsed;
  if (parsed.ids.length === 0) return { ok: false as const, error: "Escolha ao menos um cliente." };
  return parsed;
}

export async function previewBroadcast(input: { filter: string; message: string; clientIds?: string[] }) {
  const shop = await requireActive(true);
  if (!shop.ok) return shop;
  const copyError = validateBroadcastMessage(input.message);
  if (copyError) return { ok: false as const, error: copyError };
  const filter = broadcastFilterById(input.filter);
  if (!filter) return { ok: false as const, error: "Filtro inválido." };
  const explicit = explicitFor(filter.id, input.clientIds);
  if (!explicit.ok) return explicit;
  const supabase = await createSupabaseServerClient();
  const loaded = await loadAudience(supabase, filter.id, explicit.ids);
  if (!loaded.ok) return loaded;
  return {
    ok: true as const,
    filterLabel: filter.label,
    count: loaded.send.length,
    optOut: loaded.optOut,
    noPhone: loaded.noPhone,
    names: loaded.send.slice(0, 8).map((client) => firstName(client.name)),
    batch: Math.min(loaded.send.length, DISPARO_BATCH),
  };
}

export async function sendBroadcast(input: {
  filter: string;
  message: string;
  clientIds?: string[];
  confirm: boolean;
  expectedCount: number;
  broadcastId?: string;
}) {
  const shop = await requireActive(input.confirm === true);
  if (!shop.ok) return shop;
  const copyError = validateBroadcastMessage(input.message);
  if (copyError) return { ok: false as const, error: copyError };
  const filter = broadcastFilterById(input.filter);
  if (!filter) return { ok: false as const, error: "Filtro inválido." };
  const explicit = explicitFor(filter.id, input.clientIds);
  if (!explicit.ok) return explicit;
  if (!Number.isInteger(input.expectedCount) || input.expectedCount < 1 || input.expectedCount > AUDIENCE_CAP) {
    return { ok: false as const, error: "A contagem de destinatários não confere. Revise de novo." };
  }
  if (input.broadcastId && !isUuid(input.broadcastId)) return { ok: false as const, error: "Disparo inválido." };

  const supabase = await createSupabaseServerClient();
  const loaded = await loadAudience(supabase, filter.id, explicit.ids);
  if (!loaded.ok) return loaded;
  const message = input.message.trim();
  const key = audienceKey(filter.id, message, explicit.ids);

  const already = new Set<string>();
  let broadcastId = input.broadcastId ?? null;
  if (broadcastId) {
    const existing = await supabase.from("whatsapp_broadcasts").select("id, audience_key").eq("id", broadcastId).maybeSingle();
    if (existing.error) {
      if (schemaMissing(existing.error)) return { ok: false as const, error: SCHEMA_MSG };
      return { ok: false as const, error: existing.error.message };
    }
    if (!existing.data) return { ok: false as const, error: "Disparo não encontrado." };
    if ((existing.data.audience_key as string) !== key) {
      return { ok: false as const, error: "A mensagem ou a lista mudou. Revise de novo para começar outro disparo." };
    }
    const prev = await supabase.from("whatsapp_broadcast_deliveries").select("client_id").eq("broadcast_id", broadcastId);
    if (prev.error) {
      if (schemaMissing(prev.error)) return { ok: false as const, error: SCHEMA_MSG };
      return { ok: false as const, error: prev.error.message };
    }
    for (const row of (prev.data ?? []) as { client_id: string }[]) already.add(row.client_id);
  }

  const pending = loaded.send.filter((client) => !already.has(client.id));
  if (pending.length !== input.expectedCount) {
    return { ok: false as const, error: "A lista mudou desde a revisão. Revise de novo antes de enviar." };
  }
  if (pending.length === 0) return { ok: false as const, error: "Não há mais ninguém para receber esta mensagem." };

  const before = await usage(supabase);
  if ("error" in before) return { ok: false as const, error: before.error };
  const beforeQuota = quotaDecision(before);
  if (!beforeQuota.ok) return { ok: false as const, error: quotaText(beforeQuota.reason) };

  if (!broadcastId) {
    const created = await supabase
      .from("whatsapp_broadcasts")
      .insert({
        tenant_id: shop.tenantId,
        message,
        filter_key: filter.id,
        audience_key: key,
        recipient_count: pending.length,
        created_by: shop.user.id,
      })
      .select("id")
      .single();
    if (created.error || !created.data) {
      if (schemaMissing(created.error)) return { ok: false as const, error: SCHEMA_MSG };
      return { ok: false as const, error: created.error?.message ?? "Não foi possível gravar o disparo. Nada foi enviado." };
    }
    broadcastId = created.data.id as string;
  }

  const { batch } = nextBatch(pending);
  let sent = 0;
  let failed = 0;
  let processed = 0;
  let notice: string | null = null;

  for (const client of batch) {
    const spent = await usage(supabase);
    if ("error" in spent) {
      notice = processed === 0 ? spent.error : "Não foi possível conferir o limite no meio do lote. O restante não saiu.";
      break;
    }
    const quota = quotaDecision(spent);
    if (!quota.ok) {
      notice = quotaText(quota.reason);
      break;
    }
    const hit = await hitRateLimit("whatsapp_disparo", shop.tenantId, {
      limit: DISPARO_HOURLY_LIMIT,
      windowSeconds: 60 * 60,
    });
    if (hit === "unavailable") {
      notice = "Não foi possível conferir o limite de envio. O restante não saiu.";
      break;
    }
    if (hit === "limited") {
      notice = quotaText("hourly");
      break;
    }
    const phone = reminderPhone(client.phone);
    if (!phone) continue;
    const personal = withOptOutLine(message).replaceAll("{nome}", firstName(client.name));
    const result = await sendWhatsAppPaced(phone, personal, shop.tenantId);
    if (result.skipped) {
      notice = "O WhatsApp da barbearia não está conectado. O restante não saiu.";
      break;
    }
    if (result.limited) {
      notice = "O gateway segurou o ritmo para proteger o número. Confirme de novo daqui a pouco para o restante.";
      break;
    }
    const status = result.ok ? "SENT" : "FAILED";
    const logged = await supabase.from("whatsapp_broadcast_deliveries").insert({
      broadcast_id: broadcastId,
      tenant_id: shop.tenantId,
      client_id: client.id,
      recipient: phone,
      status,
    });
    if (logged.error && logged.error.code !== "23505") {
      notice = result.ok
        ? "Uma mensagem saiu, mas o registro falhou. Não confirme de novo agora."
        : "Não foi possível registrar o envio. O restante não saiu.";
      if (result.ok) {
        sent += 1;
        processed += 1;
      }
      break;
    }
    if (status === "SENT") sent += 1;
    else failed += 1;
    processed += 1;
    await supabase.from("notification_log").insert({
      tenant_id: shop.tenantId,
      channel: "whatsapp",
      template: "disparo_massa",
      recipient: phone,
      status,
    });
  }

  const remaining = pending.length - processed;
  if (processed === 0 && notice) return { ok: false as const, error: notice };
  revalidatePath("/admin/marketing-place");
  return { ok: true as const, broadcastId, sent, failed, remaining, notice };
}

/** O dono pede o pacote. Não ativa. O master confirma o pagamento. */
export async function requestDisparosAddon() {
  const shop = await requireShop();
  if (!shop.ok) return shop;
  const decision = requestDecision(shop.status);
  if (decision === "already_active") return { ok: false as const, error: "O pacote já está ativo." };
  if (decision === "already_requested") {
    return { ok: false as const, error: "A solicitação já foi enviada. Aguardando a confirmação do pagamento." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: tenant } = await supabase.from("tenants").select("name").maybeSingle();
  const inserted = await supabase.from("tenant_addon_requests").insert({
    tenant_id: shop.user.tenantId,
    addon_key: DISPAROS_ADDON_KEY,
    status: "requested",
    price_brl: DISPAROS_PRICE_BRL,
    requested_by: shop.user.id,
  });
  if (inserted.error) {
    if (inserted.error.code === "23505") {
      return { ok: false as const, error: "A solicitação já foi enviada. Aguardando a confirmação do pagamento." };
    }
    if (schemaMissing(inserted.error)) return { ok: false as const, error: SCHEMA_MSG };
    return { ok: false as const, error: inserted.error.message };
  }

  const name = (tenant?.name as string | undefined)?.trim() || "Barbearia";
  try {
    await sendEmail({
      to: BARBERAGENCIA_EMAIL,
      subject: `Pacote Disparos — ${name}`,
      html: `<p>A barbearia <strong>${escapeHtml(name)}</strong> solicitou o pacote Disparos (R$ 19,90).</p>
             <p>O pacote não foi ativado. Confirme o pagamento em Barbearias, na ficha dessa unidade, ou em Billing.</p>`,
    });
  } catch {
    /* o pedido já ficou gravado */
  }

  revalidatePath("/admin/marketplace");
  revalidatePath("/admin/marketing-place");
  revalidatePath("/master/billing");
  return { ok: true as const };
}
