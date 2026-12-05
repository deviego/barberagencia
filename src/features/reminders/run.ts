import "server-only";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasEntitlement, normalizeSaasPlan } from "@/lib/entitlements";
import { sendWhatsApp } from "@/server/notifications/whatsapp";
import { buildReminderMessage, isReminderLead, REMINDER_RUN_CAP, reminderDueRange } from "./rules";

type DbError = { code?: string; message?: string } | null;

function schemaMissing(error: DbError): boolean {
  if (!error) return false;
  if (error.code === "42703" || error.code === "42P01" || error.code === "PGRST205") return true;
  return /appointment_reminder|appointment_reminders/i.test(error.message ?? "");
}

function one<T>(rel: T | T[] | null | undefined): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? (rel[0] ?? null) : rel;
}

/**
 * Envia lembretes de horário confirmado pelo WhatsApp da própria barbearia.
 * Só tenants com o aviso ligado e com whatsapp.automation no plano.
 * A coluna de descadastro de campanha não entra aqui: isto é aviso do horário marcado.
 */
export async function runAppointmentReminders(now = new Date()) {
  const admin = createSupabaseAdminClient();
  const settings = await admin
    .from("tenant_settings")
    .select("tenant_id, appointment_reminder_enabled, appointment_reminder_lead_min")
    .eq("appointment_reminder_enabled", true);
  if (schemaMissing(settings.error)) return { ok: false as const, reason: "schema" as const, sent: 0, failed: 0 };
  if (settings.error) return { ok: false as const, reason: "read" as const, sent: 0, failed: 0 };

  const rows = (settings.data ?? []) as {
    tenant_id: string;
    appointment_reminder_lead_min: number;
  }[];
  if (rows.length === 0) return { ok: true as const, sent: 0, failed: 0, tenants: 0 };

  const ids = rows.map((r) => r.tenant_id);
  const tenantsRes = await admin.from("tenants").select("id, name, saas_plan").in("id", ids);
  if (tenantsRes.error) return { ok: false as const, reason: "read" as const, sent: 0, failed: 0 };
  const tenants = new Map(
    ((tenantsRes.data ?? []) as { id: string; name: string; saas_plan: string | null }[]).map((t) => [t.id, t])
  );

  let sent = 0;
  let failed = 0;
  let examined = 0;

  for (const row of rows) {
    if (examined >= REMINDER_RUN_CAP) break;
    const tenant = tenants.get(row.tenant_id);
    if (!tenant) continue;
    const plan = normalizeSaasPlan(tenant.saas_plan);
    if (!hasEntitlement(plan, "whatsapp.automation")) continue;
    if (!isReminderLead(row.appointment_reminder_lead_min)) continue;
    const lead = row.appointment_reminder_lead_min;
    const range = reminderDueRange(now, lead);
    const room = REMINDER_RUN_CAP - examined;
    const appts = await admin
      .from("appointments")
      .select("id, start_at, tenant_id, clients(name, phone), services(name), combo_plans(name), barbers(name)")
      .eq("tenant_id", tenant.id)
      .eq("status", "CONFIRMED")
      .gte("start_at", range.from.toISOString())
      .lte("start_at", range.to.toISOString())
      .order("start_at", { ascending: true })
      .limit(room);
    if (appts.error) continue;

    for (const appt of (appts.data ?? []) as Record<string, unknown>[]) {
      examined += 1;
      const client = one(appt.clients as { name: string; phone: string | null } | { name: string; phone: string | null }[]);
      const phone = client?.phone ?? null;
      if (!phone) continue;
      const appointmentId = appt.id as string;
      const claim = await admin.from("appointment_reminders").insert({
        appointment_id: appointmentId,
        tenant_id: tenant.id,
        lead_min: lead,
        status: "SENDING",
      });
      if (claim.error) continue;

      const service =
        one(appt.services as { name: string } | { name: string }[])?.name ??
        one(appt.combo_plans as { name: string } | { name: string }[])?.name ??
        "seu atendimento";
      const barber = one(appt.barbers as { name: string } | { name: string }[])?.name ?? null;
      const nome = (client?.name ?? "").split(" ")[0] ?? "";
      const when = format(new Date(appt.start_at as string), "EEEE, dd 'de' MMMM 'às' HH:mm", { locale: ptBR });
      const message = buildReminderMessage({
        shop: tenant.name,
        firstName: nome,
        service,
        when,
        barber,
      });
      const w = await sendWhatsApp(phone, message, tenant.id);
      const status = w.ok ? "SENT" : "FAILED";
      if (w.ok) sent += 1;
      else failed += 1;
      await admin.from("appointment_reminders").update({ status, sent_at: new Date().toISOString() }).eq("appointment_id", appointmentId);
      await admin.from("notification_log").insert({
        tenant_id: tenant.id,
        channel: "whatsapp",
        template: "appointment_reminder",
        recipient: phone,
        status: w.ok ? "SENT" : w.skipped ? "SKIPPED" : "FAILED",
      });
    }
  }

  return { ok: true as const, sent, failed, tenants: rows.length };
}
