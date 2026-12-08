import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { DEFAULT_REMINDER_LEAD_MIN } from "./rules";

export type ReminderSettings =
  | { available: false; enabled: false; leadMin: number }
  | { available: true; enabled: boolean; leadMin: number };

/** Leitura isolada: se a coluna da schema-72 não existe, a tela de unidade continua. */
export async function getReminderSettings(): Promise<ReminderSettings> {
  const user = await getSessionUser();
  if (!user?.tenantId) return { available: false, enabled: false, leadMin: DEFAULT_REMINDER_LEAD_MIN };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("tenant_settings")
    .select("appointment_reminder_enabled, appointment_reminder_lead_min")
    .eq("tenant_id", user.tenantId)
    .maybeSingle();
  if (error) return { available: false, enabled: false, leadMin: DEFAULT_REMINDER_LEAD_MIN };
  // Sem linha ainda: o padrão do produto é ligado, 1 hora antes.
  if (!data) return { available: true, enabled: true, leadMin: DEFAULT_REMINDER_LEAD_MIN };
  return {
    available: true,
    enabled: data.appointment_reminder_enabled !== false,
    leadMin: Number(data.appointment_reminder_lead_min ?? DEFAULT_REMINDER_LEAD_MIN),
  };
}
