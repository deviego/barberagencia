"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/session";
import { checkFeature } from "@/lib/plan/effective";
import { isReminderLead, type ReminderLeadMin } from "./rules";

const SCHEMA_MSG =
  "O lembrete de horário ainda não está no banco. Aplique supabase/schema-72-sem-teste-avisos.sql.";

export async function saveAppointmentReminder(input: { enabled: boolean; leadMin: ReminderLeadMin }) {
  const user = await getSessionUser();
  if (!user?.tenantId) return { ok: false as const, error: "Sem barbearia nesta sessão." };
  if (!isReminderLead(input.leadMin)) return { ok: false as const, error: "Escolha 1 hora, 2 horas ou 24 horas antes." };
  if (input.enabled) {
    const gate = await checkFeature("whatsapp.automation");
    if (!gate.allowed) return { ok: false as const, error: gate.message };
  }
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("tenant_settings").upsert(
    {
      tenant_id: user.tenantId,
      appointment_reminder_enabled: !!input.enabled,
      appointment_reminder_lead_min: input.leadMin,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "tenant_id" }
  );
  if (error) {
    if (error.code === "42703" || error.code === "PGRST204" || /appointment_reminder/i.test(error.message ?? "")) {
      return { ok: false as const, error: SCHEMA_MSG };
    }
    return { ok: false as const, error: error.message };
  }
  revalidatePath("/admin/config");
  return { ok: true as const };
}
