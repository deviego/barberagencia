import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { isMaster, isUnitAdmin } from "@/lib/rbac";
import { addSaoPauloDays, formatInSaoPaulo, saoPauloDayKey, saoPauloDayRange } from "@/lib/datetime";
import { reminderPhone } from "@/features/reminders/rules";
import {
  DISPAROS_ADDON_KEY,
  DISPAROS_PRICE_BRL,
  REMINDER_WINDOW_DAYS,
  resolveAddonStatus,
  type AddonStatus,
} from "./rules";
import type { DisparoAppointmentOption, DisparoClientOption, MasterAddonState } from "./types";

export const SCHEMA_MSG =
  "O pacote de disparos ainda não está no banco. Aplique supabase/schema-75-disparos-whatsapp.sql. Nada foi enviado.";

type DbError = { code?: string; message?: string } | null;

export function schemaMissing(error: DbError): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "42703" || error.code === "PGRST204" || error.code === "PGRST205") {
    return true;
  }
  return /tenant_addon_requests|whatsapp_broadcasts|whatsapp_broadcast_deliveries|manual_reminder_dispatches/i.test(
    error.message ?? ""
  );
}

export type DisparosAccess =
  | {
      ok: true;
      schemaReady: boolean;
      status: AddonStatus | null;
      requestedAt: string | null;
      activatedAt: string | null;
    }
  | { ok: false; error: string };

export async function getDisparosAccess(): Promise<DisparosAccess> {
  const user = await getSessionUser();
  if (!user?.tenantId || !user.role || !isUnitAdmin(user.role)) {
    return { ok: false, error: "Sem barbearia nesta sessão." };
  }
  const supabase = await createSupabaseServerClient();
  const res = await supabase
    .from("tenant_addon_requests")
    .select("status, requested_at, activated_at")
    .eq("addon_key", DISPAROS_ADDON_KEY)
    .order("created_at", { ascending: false })
    .limit(10);
  if (schemaMissing(res.error)) {
    return { ok: true, schemaReady: false, status: null, requestedAt: null, activatedAt: null };
  }
  if (res.error) return { ok: false, error: res.error.message };
  const rows = (res.data ?? []) as { status: AddonStatus; requested_at: string; activated_at: string | null }[];
  const status = resolveAddonStatus(rows.map((row) => row.status));
  const current = status ? rows.find((row) => row.status === status) ?? null : null;
  return {
    ok: true,
    schemaReady: true,
    status,
    requestedAt: current?.requested_at ?? null,
    activatedAt: current?.activated_at ?? null,
  };
}

export type { DisparoAppointmentOption, DisparoClientOption, MasterAddonState } from "./types";

export type DisparosCatalog =
  | { ok: true; appointments: DisparoAppointmentOption[]; clients: DisparoClientOption[]; clientsTruncated: boolean }
  | { ok: false; error: string };

function one<T>(rel: T | T[] | null | undefined): T | null {
  if (!rel) return null;
  return Array.isArray(rel) ? (rel[0] ?? null) : rel;
}

/** Horários confirmados e clientes para o lembrete sob demanda. Só com o pacote ativo. */
export async function getDisparosCatalog(): Promise<DisparosCatalog> {
  const access = await getDisparosAccess();
  if (!access.ok) return access;
  if (!access.schemaReady || access.status !== "active") {
    return { ok: false, error: "O pacote Disparos não está ativo." };
  }
  const supabase = await createSupabaseServerClient();
  const today = saoPauloDayKey();
  const start = saoPauloDayRange(today).start;
  const end = saoPauloDayRange(addSaoPauloDays(today, REMINDER_WINDOW_DAYS)).start;
  const [appts, clients] = await Promise.all([
    supabase
      .from("appointments")
      .select("id, start_at, clients(name, phone), services(name), combo_plans(name), barbers(name)")
      .eq("status", "CONFIRMED")
      .gte("start_at", start.toISOString())
      .lt("start_at", end.toISOString())
      .order("start_at", { ascending: true })
      .limit(80),
    supabase.from("clients").select("id, name, phone, active, status").eq("active", true).order("name").limit(201),
  ]);
  if (appts.error) return { ok: false, error: appts.error.message };
  if (clients.error) return { ok: false, error: clients.error.message };

  const appointments: DisparoAppointmentOption[] = ((appts.data ?? []) as Record<string, unknown>[]).map((row) => {
    const client = one(row.clients as { name?: string; phone?: string | null } | { name?: string; phone?: string | null }[] | null);
    const service = one(row.services as { name?: string } | { name?: string }[] | null);
    const plan = one(row.combo_plans as { name?: string } | { name?: string }[] | null);
    const phone = reminderPhone(client?.phone ?? null);
    return {
      id: row.id as string,
      clientName: client?.name?.trim() || "Cliente",
      whenLabel: formatInSaoPaulo(row.start_at as string, "EEE dd/MM 'às' HH:mm"),
      service: service?.name || plan?.name || "atendimento",
      phone,
    };
  });

  const rawClients = (clients.data ?? []) as { id: string; name: string | null; phone: string | null; status: string | null }[];
  const clientsTruncated = rawClients.length > 200;
  const listed = rawClients.slice(0, 200).filter((row) => row.status !== "INVITED");
  return {
    ok: true,
    appointments,
    clients: listed.map((row) => ({
      id: row.id,
      name: row.name?.trim() || "Cliente",
      phone: reminderPhone(row.phone),
    })),
    clientsTruncated,
  };
}

/** Estado do pacote de uma barbearia, para o painel master. */
export async function getMasterDisparos(tenantId: string): Promise<MasterAddonState | null> {
  const user = await getSessionUser();
  if (!user?.role || !isMaster(user.role)) return null;
  const admin = createSupabaseAdminClient();
  const res = await admin
    .from("tenant_addon_requests")
    .select("status, requested_at, activated_at, canceled_at")
    .eq("tenant_id", tenantId)
    .eq("addon_key", DISPAROS_ADDON_KEY)
    .order("created_at", { ascending: false })
    .limit(10);
  if (schemaMissing(res.error)) {
    return { schemaReady: false, status: null, requestedAt: null, activatedAt: null, canceledAt: null };
  }
  if (res.error) {
    return { schemaReady: true, status: null, requestedAt: null, activatedAt: null, canceledAt: null };
  }
  const rows = (res.data ?? []) as {
    status: AddonStatus;
    requested_at: string;
    activated_at: string | null;
    canceled_at: string | null;
  }[];
  const status = resolveAddonStatus(rows.map((row) => row.status));
  const current = status ? rows.find((row) => row.status === status) ?? null : null;
  return {
    schemaReady: true,
    status,
    requestedAt: current?.requested_at ?? null,
    activatedAt: current?.activated_at ?? null,
    canceledAt: current?.canceled_at ?? null,
  };
}

export type PendingDisparo = {
  id: string;
  tenantId: string;
  tenantName: string;
  requestedAt: string;
  priceBrl: number;
};

export async function listPendingDisparos(): Promise<{ schemaReady: boolean; rows: PendingDisparo[] }> {
  const user = await getSessionUser();
  if (!user?.role || !isMaster(user.role)) return { schemaReady: true, rows: [] };
  const admin = createSupabaseAdminClient();
  const res = await admin
    .from("tenant_addon_requests")
    .select("id, tenant_id, requested_at, price_brl, tenants(name)")
    .eq("addon_key", DISPAROS_ADDON_KEY)
    .eq("status", "requested")
    .order("requested_at", { ascending: true })
    .limit(50);
  if (schemaMissing(res.error)) return { schemaReady: false, rows: [] };
  if (res.error) return { schemaReady: true, rows: [] };
  const rows = ((res.data ?? []) as Record<string, unknown>[]).map((row) => {
    const tenant = one(row.tenants as { name?: string } | { name?: string }[] | null);
    return {
      id: row.id as string,
      tenantId: row.tenant_id as string,
      tenantName: tenant?.name?.trim() || "Barbearia",
      requestedAt: row.requested_at as string,
      priceBrl: Number(row.price_brl ?? DISPAROS_PRICE_BRL),
    };
  });
  return { schemaReady: true, rows };
}
