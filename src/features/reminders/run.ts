import "server-only";
import { formatInSaoPaulo } from "@/lib/datetime";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { hasEntitlement, normalizeSaasPlan } from "@/lib/entitlements";
import { sendWhatsApp } from "@/server/notifications/whatsapp";
import {
  buildReminderMessage,
  isRemindableAppointment,
  normalizeReminderLead,
  reminderBookingLink,
  reminderDecision,
  reminderDueRange,
  reminderFirstName,
  reminderPhone,
  REMINDER_APPOINTMENT_STATUS,
  REMINDER_RUN_CAP,
  type ReminderClaim,
  type ReminderDecision,
} from "./rules";

type DbError = { code?: string; message?: string } | null;

const PER_SHOP = 40;

function schemaMissing(error: DbError): boolean {
  if (!error) return false;
  if (error.code === "42703" || error.code === "42P01" || error.code === "PGRST204" || error.code === "PGRST205") {
    return /appointment_reminder|appointment_reminders/i.test(error.message ?? "");
  }
  return /appointment_reminder|appointment_reminders/i.test(error.message ?? "");
}

function missingForStart(error: DbError): boolean {
  return !!error && /for_start_at/i.test(error.message ?? "");
}

function one<T>(rel: T | T[] | null | undefined): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? (rel[0] ?? null) : rel;
}

type TenantRow = {
  id: string;
  name: string;
  saas_plan: string | null;
  subdomain: string | null;
  kind?: string | null;
};

type SettingsRow = {
  tenant_id: string;
  appointment_reminder_enabled: boolean | null;
  appointment_reminder_lead_min: number | null;
  address: string | null;
};

type ApptRow = {
  id: string;
  start_at: string;
  no_show: boolean | null;
  service_started_at: string | null;
  clients: { name: string; phone: string | null } | { name: string; phone: string | null }[] | null;
  services: { name: string } | { name: string }[] | null;
  combo_plans: { name: string } | { name: string }[] | null;
  barbers: { name: string } | { name: string }[] | null;
};

type Due = {
  appt: ApptRow;
  tenant: TenantRow;
  lead: number;
  address: string | null;
  phone: string;
};

/**
 * Um WhatsApp por horário confirmado, cerca de 1 hora antes (ou a antecedência da barbearia).
 * A linha em appointment_reminders trava o segundo envio. Horário reagendado não reaproveita a linha.
 * O fuso da mensagem é America/Sao_Paulo — a plataforma não guarda fuso por barbearia.
 */
export async function runAppointmentReminders(now = new Date()) {
  const admin = createSupabaseAdminClient();

  const tenants = await loadTenants(admin);
  if (tenants.error) return { ok: false as const, reason: "read" as const, sent: 0, failed: 0 };
  const settingsRes = await admin
    .from("tenant_settings")
    .select("tenant_id, appointment_reminder_enabled, appointment_reminder_lead_min, address");
  if (schemaMissing(settingsRes.error)) return { ok: false as const, reason: "schema" as const, sent: 0, failed: 0 };
  if (settingsRes.error) return { ok: false as const, reason: "read" as const, sent: 0, failed: 0 };

  const settings = new Map(
    ((settingsRes.data ?? []) as SettingsRow[]).map((row) => [row.tenant_id, row])
  );

  const due: Due[] = [];
  for (const tenant of tenants.rows) {
    if (tenant.kind === "DISTRIBUTOR") continue;
    if (!hasEntitlement(normalizeSaasPlan(tenant.saas_plan), "whatsapp.automation")) continue;
    const setting = settings.get(tenant.id);
    // Sem linha, o padrão é ligado. false explícito (a barbearia desligou) fica de fora.
    if (setting && setting.appointment_reminder_enabled === false) continue;
    const lead = normalizeReminderLead(setting?.appointment_reminder_lead_min);
    const range = reminderDueRange(now, lead);
    const appts = await admin
      .from("appointments")
      .select("id, start_at, no_show, service_started_at, clients(name, phone), services(name), combo_plans(name), barbers(name)")
      .eq("tenant_id", tenant.id)
      .eq("status", REMINDER_APPOINTMENT_STATUS)
      .eq("no_show", false)
      .is("service_started_at", null)
      .gt("start_at", range.from.toISOString())
      .lte("start_at", range.to.toISOString())
      .order("start_at", { ascending: true })
      .limit(PER_SHOP);
    if (appts.error) continue;

    for (const appt of (appts.data ?? []) as ApptRow[]) {
      const client = one(appt.clients);
      const phone = reminderPhone(client?.phone);
      if (
        !phone ||
        !isRemindableAppointment({
          status: REMINDER_APPOINTMENT_STATUS,
          startAt: new Date(appt.start_at),
          now,
          leadMin: lead,
          phone,
          serviceStartedAt: appt.service_started_at,
          noShow: appt.no_show,
        })
      ) {
        continue;
      }
      due.push({ appt, tenant, lead, address: setting?.address ?? null, phone });
    }
  }

  due.sort((a, b) => Date.parse(a.appt.start_at) - Date.parse(b.appt.start_at));

  let sent = 0;
  let failed = 0;
  let examined = 0;
  let legacy = false;

  for (const item of due) {
    if (examined >= REMINDER_RUN_CAP) break;
    const claimed = await claimReminder(admin, item, legacy);
    if (claimed === "schema") {
      return { ok: false as const, reason: "schema" as const, sent, failed };
    }
    if (claimed === "legacy") {
      legacy = true;
      const again = await claimReminder(admin, item, true);
      if (again !== "claimed") continue;
    } else if (claimed !== "claimed") {
      continue;
    }
    examined += 1;

    const client = one(item.appt.clients);
    const service =
      one(item.appt.services)?.name ?? one(item.appt.combo_plans)?.name ?? "atendimento";
    const barber = one(item.appt.barbers)?.name ?? null;
    const message = buildReminderMessage({
      shop: item.tenant.name,
      firstName: reminderFirstName(client?.name),
      service,
      time: formatInSaoPaulo(item.appt.start_at, "HH:mm"),
      barber,
      address: item.address,
      link: reminderBookingLink(item.tenant.subdomain),
    });
    const w = await sendWhatsApp(item.phone, message, item.tenant.id);
    if (w.ok) sent += 1;
    else failed += 1;
    await admin
      .from("appointment_reminders")
      .update({ status: w.ok ? "SENT" : "FAILED", sent_at: new Date().toISOString() })
      .eq("appointment_id", item.appt.id);
    await admin.from("notification_log").insert({
      tenant_id: item.tenant.id,
      channel: "whatsapp",
      template: "appointment_reminder",
      recipient: item.phone,
      status: w.ok ? "SENT" : w.skipped ? "SKIPPED" : "FAILED",
    });
  }

  return { ok: true as const, sent, failed, tenants: tenants.rows.length };
}

type ClaimResult = "claimed" | "skip" | "legacy" | "schema";

async function claimReminder(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  item: Due,
  legacy: boolean
): Promise<ClaimResult> {
  const id = item.appt.id;
  const startAt = item.appt.start_at;
  const selected = legacy
    ? await admin.from("appointment_reminders").select("appointment_id, status").eq("appointment_id", id).maybeSingle()
    : await admin
        .from("appointment_reminders")
        .select("appointment_id, status, for_start_at")
        .eq("appointment_id", id)
        .maybeSingle();

  if (!legacy && missingForStart(selected.error)) return "legacy";
  if (selected.error && schemaMissing(selected.error)) return "schema";
  if (selected.error) return "skip";

  const row = selected.data as { status?: string; for_start_at?: string | null } | null;
  if (legacy) {
    if (row) return "skip";
    const inserted = await admin.from("appointment_reminders").insert({
      appointment_id: id,
      tenant_id: item.tenant.id,
      lead_min: item.lead,
      status: "SENDING",
    });
    return inserted.error ? "skip" : "claimed";
  }

  const existing: ReminderClaim | null = row
    ? { status: row.status ?? "", forStartAt: row.for_start_at ?? null }
    : null;
  const decision: ReminderDecision = reminderDecision(existing, startAt);
  if (decision === "skip") return "skip";

  if (decision === "insert") {
    const inserted = await admin.from("appointment_reminders").insert({
      appointment_id: id,
      tenant_id: item.tenant.id,
      lead_min: item.lead,
      status: "SENDING",
      for_start_at: startAt,
    });
    return inserted.error ? "skip" : "claimed";
  }

  let update = admin
    .from("appointment_reminders")
    .update({
      status: "SENDING",
      lead_min: item.lead,
      for_start_at: startAt,
      sent_at: new Date().toISOString(),
    })
    .eq("appointment_id", id);

  if (decision === "retry") update = update.eq("status", "FAILED");
  update = existing?.forStartAt ? update.eq("for_start_at", existing.forStartAt) : update.is("for_start_at", null);

  const claimed = await update.select("appointment_id");
  if (claimed.error || (claimed.data ?? []).length === 0) return "skip";
  return "claimed";
}

async function loadTenants(admin: ReturnType<typeof createSupabaseAdminClient>): Promise<{
  rows: TenantRow[];
  error: DbError;
}> {
  const withKind = await admin.from("tenants").select("id, name, saas_plan, subdomain, kind");
  if (!withKind.error) return { rows: (withKind.data ?? []) as TenantRow[], error: null };
  if (!/kind/i.test(withKind.error.message ?? "")) return { rows: [], error: withKind.error };
  const plain = await admin.from("tenants").select("id, name, saas_plan, subdomain");
  return { rows: (plain.data ?? []) as TenantRow[], error: plain.error };
}
