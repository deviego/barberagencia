"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { checkFeature } from "@/lib/plan/effective";
import { hitRateLimit } from "@/server/rate-limit";
import { sendEmail } from "@/server/notifications/resend";
import { sendWhatsApp } from "@/server/notifications/whatsapp";
import { getCurrentTenant } from "@/lib/tenant/resolve";
import {
  AUDIENCE_CAP,
  CAMPAIGN_OPT_OUT_LINE,
  MARKETING_BATCH,
  MARKETING_HOURLY_LIMIT,
  MARKETING_HOURLY_WINDOW_SECONDS,
  MARKETING_MESSAGE_MAX,
  campaignDestination,
  clientInSegment,
  escapeHtml,
  firstName,
  segmentByIdOrLabel,
  withOptOutLine,
  type AudienceClient,
  type SegmentId,
} from "./rules";

const SCHEMA_MSG =
  "O envio de campanhas ainda não está no banco. Aplique supabase/schema-72-sem-teste-avisos.sql. Nada foi enviado.";

type DbError = { code?: string; message?: string } | null;

function schemaMissing(error: DbError): boolean {
  if (!error) return false;
  if (error.code === "42703" || error.code === "42P01" || error.code === "PGRST205") return true;
  return /marketing_opt_out|campaign_deliveries/i.test(error.message ?? "");
}

async function requireShop() {
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem barbearia nesta sessão." };
  const basic = await checkFeature("marketing.basic");
  if (!basic.allowed) return { ok: false as const, error: basic.message };
  const whatsapp = await checkFeature("whatsapp.automation");
  return { ok: true as const, tenantId: user.tenantId, allowWhatsapp: whatsapp.allowed };
}

function validateCopy(name: string, message: string) {
  const n = name.trim();
  const m = message.trim();
  if (n.length < 1 || n.length > 80) return "Dê um nome de até 80 caracteres.";
  if (m.length < 1 || m.length > MARKETING_MESSAGE_MAX) return `A mensagem precisa ter de 1 a ${MARKETING_MESSAGE_MAX} caracteres.`;
  return null;
}

async function loadContext(segment: SegmentId, now: Date) {
  const supabase = await createSupabaseServerClient();
  const probe = await supabase.from("clients").select("marketing_opt_out").limit(1);
  if (schemaMissing(probe.error)) return { ok: false as const, error: SCHEMA_MSG };
  if (probe.error) return { ok: false as const, error: probe.error.message };

  const [clientsRes, subsRes, recentRes] = await Promise.all([
    supabase
      .from("clients")
      .select("id, name, phone, email, marketing_opt_out, birth_date, active, status")
      .limit(AUDIENCE_CAP + 1),
    supabase.from("client_subscriptions").select("client_id").eq("status", "ACTIVE").limit(AUDIENCE_CAP + 1),
    segment === "inativos_60"
      ? supabase
          .from("appointments")
          .select("client_id")
          .gt("start_at", new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000).toISOString())
          .not("status", "in", "(CANCELLED,EXPIRED)")
          .limit(AUDIENCE_CAP + 1)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (schemaMissing(clientsRes.error)) return { ok: false as const, error: SCHEMA_MSG };
  if (clientsRes.error) return { ok: false as const, error: clientsRes.error.message };
  if (subsRes.error) return { ok: false as const, error: subsRes.error.message };
  if (recentRes.error) return { ok: false as const, error: recentRes.error.message };
  if ((clientsRes.data ?? []).length > AUDIENCE_CAP || (subsRes.data ?? []).length > AUDIENCE_CAP || (recentRes.data ?? []).length > AUDIENCE_CAP) {
    return {
      ok: false as const,
      error: "Há clientes ou horários demais para montar este envio com segurança. Nada foi enviado.",
    };
  }

  const clients: AudienceClient[] = ((clientsRes.data ?? []) as Record<string, unknown>[]).map((row) => ({
    id: row.id as string,
    name: (row.name as string) ?? "",
    phone: (row.phone as string | null) ?? null,
    email: (row.email as string | null) ?? null,
    marketingOptOut: row.marketing_opt_out === true,
    birthDate: (row.birth_date as string | null) ?? null,
    active: row.active !== false,
    status: (row.status as string | null) ?? null,
  }));
  const subscriberIds = new Set(((subsRes.data ?? []) as { client_id: string }[]).map((r) => r.client_id));
  const recentIds = new Set(((recentRes.data ?? []) as { client_id: string }[]).map((r) => r.client_id));
  const matched = clients.filter((c) => clientInSegment(c, segment, { now, subscriberIds, recentIds }));
  return { ok: true as const, matched };
}

export async function previewCampaign(input: { name: string; segment: string; message: string }) {
  const shop = await requireShop();
  if (!shop.ok) return shop;
  const copyError = validateCopy(input.name, input.message);
  if (copyError) return { ok: false as const, error: copyError };
  const segment = segmentByIdOrLabel(input.segment);
  if (!segment) return { ok: false as const, error: "Segmento inválido." };
  if (segment.segmented) {
    const gate = await checkFeature("marketing.segmented");
    if (!gate.allowed) return { ok: false as const, error: gate.message };
  }

  const loaded = await loadContext(segment.id, new Date());
  if (!loaded.ok) return loaded;

  let whatsapp = 0;
  let email = 0;
  let optOut = 0;
  let noContact = 0;
  const names: string[] = [];
  for (const client of loaded.matched) {
    const dest = campaignDestination(client, shop.allowWhatsapp);
    if (dest.kind === "skip") {
      if (dest.reason === "opt_out") optOut += 1;
      else noContact += 1;
      continue;
    }
    if (dest.channel === "whatsapp") whatsapp += 1;
    else email += 1;
    if (names.length < 8) names.push(firstName(client.name));
  }

  return {
    ok: true as const,
    segmentLabel: segment.label,
    whatsapp,
    email,
    optOut,
    noContact,
    names,
    batch: MARKETING_BATCH,
  };
}

export async function sendCampaign(input: {
  name: string;
  segment: string;
  message: string;
  confirm: boolean;
  campaignId?: string;
}) {
  if (input.confirm !== true) return { ok: false as const, error: "Confirme o envio antes de disparar a campanha." };
  const shop = await requireShop();
  if (!shop.ok) return shop;
  const copyError = validateCopy(input.name, input.message);
  if (copyError) return { ok: false as const, error: copyError };
  const segment = segmentByIdOrLabel(input.segment);
  if (!segment) return { ok: false as const, error: "Segmento inválido." };
  if (segment.segmented) {
    const gate = await checkFeature("marketing.segmented");
    if (!gate.allowed) return { ok: false as const, error: gate.message };
  }

  const now = new Date();
  const loaded = await loadContext(segment.id, now);
  if (!loaded.ok) return loaded;

  const supabase = await createSupabaseServerClient();
  let campaignId = input.campaignId ?? null;
  const already = new Set<string>();
  if (campaignId) {
    const existing = await supabase.from("campaigns").select("id, segment").eq("id", campaignId).maybeSingle();
    if (existing.error) {
      if (schemaMissing(existing.error)) return { ok: false as const, error: SCHEMA_MSG };
      return { ok: false as const, error: existing.error.message };
    }
    if (!existing.data) return { ok: false as const, error: "Campanha não encontrada." };
    const stored = segmentByIdOrLabel(existing.data.segment as string);
    if (!stored || stored.id !== segment.id) return { ok: false as const, error: "O segmento não bate com a campanha." };
    await supabase
      .from("campaigns")
      .update({ name: input.name.trim(), message: input.message.trim() })
      .eq("id", campaignId);
    const prev = await supabase.from("campaign_deliveries").select("client_id").eq("campaign_id", campaignId);
    if (prev.error) {
      if (schemaMissing(prev.error)) return { ok: false as const, error: SCHEMA_MSG };
      return { ok: false as const, error: prev.error.message };
    }
    for (const row of (prev.data ?? []) as { client_id: string }[]) already.add(row.client_id);
  }

  const pending = loaded.matched.filter((c) => !already.has(c.id));
  const sendable = pending.filter((c) => campaignDestination(c, shop.allowWhatsapp).kind === "send");
  const optOut = pending.filter((c) => {
    const dest = campaignDestination(c, shop.allowWhatsapp);
    return dest.kind === "skip" && dest.reason === "opt_out";
  }).length;
  const noContact = pending.filter((c) => {
    const dest = campaignDestination(c, shop.allowWhatsapp);
    return dest.kind === "skip" && dest.reason === "no_contact";
  }).length;
  if (sendable.length === 0) {
    return { ok: false as const, error: "Ninguém deste segmento pode receber a mensagem (descadastro ou sem contato)." };
  }

  const limit = await hitRateLimit("marketing_send", shop.tenantId, {
    limit: MARKETING_HOURLY_LIMIT,
    windowSeconds: MARKETING_HOURLY_WINDOW_SECONDS,
  });
  if (limit === "unavailable") return { ok: false as const, error: "Não foi possível conferir o limite de envio. Nada foi enviado." };
  if (limit === "limited") return { ok: false as const, error: "Limite de mensagens desta hora atingido. Nada foi enviado agora." };

  if (!campaignId) {
    const created = await supabase
      .from("campaigns")
      .insert({
        tenant_id: shop.tenantId,
        name: input.name.trim(),
        segment: segment.label,
        message: input.message.trim(),
        status: "ACTIVE",
      })
      .select("id")
      .single();
    if (created.error || !created.data) return { ok: false as const, error: created.error?.message ?? "Não foi possível gravar a campanha." };
    campaignId = created.data.id as string;
  }

  const tenant = await getCurrentTenant();
  const text = withOptOutLine(input.message);

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  let usedProbe = true;
  const touched = new Set<string>();
  const batch = sendable.slice(0, MARKETING_BATCH);

  for (const client of batch) {
    if (!usedProbe) {
      const hit = await hitRateLimit("marketing_send", shop.tenantId, {
        limit: MARKETING_HOURLY_LIMIT,
        windowSeconds: MARKETING_HOURLY_WINDOW_SECONDS,
      });
      if (hit !== "ok") break;
    }
    usedProbe = false;
    const dest = campaignDestination(client, shop.allowWhatsapp);
    if (dest.kind !== "send") continue;
    const personal = text.replaceAll("{nome}", firstName(client.name));
    let status: "SENT" | "SKIPPED" | "FAILED" = "FAILED";
    if (dest.channel === "whatsapp") {
      const w = await sendWhatsApp(dest.recipient, personal, shop.tenantId);
      status = w.ok ? "SENT" : w.skipped ? "SKIPPED" : "FAILED";
    } else {
      const html =
        `<div style="font-family:Arial,Helvetica,sans-serif;background:#f4f1ec;padding:24px 0;">` +
        `<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="width:480px;max-width:100%;margin:0 auto;background:#fff;border-radius:14px;border:1px solid #e6e0d6;">` +
        `<tr><td style="background:#171412;padding:20px 28px;"><span style="color:#c8a24b;font-size:20px;font-weight:bold;">${escapeHtml(tenant.name)}</span></td></tr>` +
        `<tr><td style="padding:28px;color:#171412;font-size:15px;line-height:1.6;white-space:pre-wrap;">${escapeHtml(personal)}</td></tr>` +
        `</table></div>`;
      const r = await sendEmail({
        to: dest.recipient,
        subject: input.name.trim(),
        html,
        fromName: tenant.name,
      });
      status = r.ok ? "SENT" : r.skipped ? "SKIPPED" : "FAILED";
    }
    if (status === "SENT") sent += 1;
    else if (status === "SKIPPED") skipped += 1;
    else failed += 1;
    touched.add(client.id);
    await supabase.from("campaign_deliveries").insert({
      campaign_id: campaignId,
      tenant_id: shop.tenantId,
      client_id: client.id,
      channel: dest.channel,
      recipient: dest.recipient,
      status,
    });
    await supabase.from("notification_log").insert({
      tenant_id: shop.tenantId,
      channel: dest.channel,
      template: "campaign",
      recipient: dest.recipient,
      status,
    });
  }

  const remaining = sendable.filter((c) => !touched.has(c.id)).length;
  const { count } = await supabase
    .from("campaign_deliveries")
    .select("id", { count: "exact", head: true })
    .eq("campaign_id", campaignId)
    .eq("status", "SENT");
  await supabase
    .from("campaigns")
    .update({ reach: count ?? sent, status: remaining > 0 ? "ACTIVE" : "ENDED" })
    .eq("id", campaignId);

  revalidatePath("/admin/marketing-place");
  return {
    ok: true as const,
    campaignId,
    sent,
    skipped,
    failed,
    remaining,
    optOut,
    noContact,
    footer: CAMPAIGN_OPT_OUT_LINE,
  };
}

/** Marca ou tira o descadastro de campanhas. Não muda avisos de horário e de agendamento. */
export async function setClientMarketingOptOut(clientId: string, optedOut: boolean) {
  if (!clientId) return { ok: false as const, error: "Cliente inválido." };
  const supabase = await createSupabaseServerClient();
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem barbearia nesta sessão." };
  const { error } = await supabase.from("clients").update({ marketing_opt_out: !!optedOut }).eq("id", clientId);
  if (error) {
    if (schemaMissing(error)) return { ok: false as const, error: SCHEMA_MSG };
    return { ok: false as const, error: error.message };
  }
  revalidatePath("/admin/clientes");
  return { ok: true as const };
}
