import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";

export type ReminderSettings =
  | { available: false; enabled: false; leadMin: number }
  | { available: true; enabled: boolean; leadMin: number };

/** Leitura isolada: se a coluna da schema-72 não existe, a tela de unidade continua. */
export async function getReminderSettings(): Promise<ReminderSettings> {
  const user = await getSessionUser();
  if (!user?.tenantId) return { available: false, enabled: false, leadMin: 120 };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tenant_settings")
    .select("appointment_reminder_enabled, appointment_reminder_lead_min")
    .eq("tenant_id", user.tenantId)
    .maybeSingle();
  if (error) return { available: false, enabled: false, leadMin: 120 };
  return {
    available: true,
    enabled: data?.appointment_reminder_enabled === true,
    leadMin: Number(data?.appointment_reminder_lead_min ?? 120),
  };
}
