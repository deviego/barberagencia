"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/auth/acting";
import { isMaster } from "@/lib/rbac";
import { SCHEMA_MSG, schemaMissing } from "./data";
import {
  DISPAROS_ADDON_KEY,
  masterActivationDecision,
  masterCancelDecision,
  resolveAddonStatus,
  type AddonStatus,
} from "./rules";

/**
 * O master confirma o pagamento (ativa) ou recusa/desliga.
 * Sem solicitação aberta, ativar não faz nada: o pacote não liga sozinho.
 * service_role passa pelo gatilho; o JWT da barbearia não atualiza esta tabela.
 */
export async function resolveDisparosAddon(tenantId: string, action: "activate" | "cancel") {
  const user = await getSessionUser();
  if (!user?.role || !isMaster(user.role)) return { ok: false as const, error: "Acesso negado." };
  if (!isUuid(tenantId)) return { ok: false as const, error: "Barbearia inválida." };
  if (action !== "activate" && action !== "cancel") return { ok: false as const, error: "Ação inválida." };

  const admin = createSupabaseAdminClient();
  const res = await admin
    .from("tenant_addon_requests")
    .select("id, status")
    .eq("tenant_id", tenantId)
    .eq("addon_key", DISPAROS_ADDON_KEY)
    .order("created_at", { ascending: false })
    .limit(10);
  if (schemaMissing(res.error)) return { ok: false as const, error: SCHEMA_MSG };
  if (res.error) return { ok: false as const, error: res.error.message };

  const rows = (res.data ?? []) as { id: string; status: AddonStatus }[];
  const status = resolveAddonStatus(rows.map((row) => row.status));
  const current = status ? rows.find((row) => row.status === status) ?? null : null;
  const now = new Date().toISOString();

  if (action === "activate") {
    const decision = masterActivationDecision(status);
    if (decision === "already_active") return { ok: false as const, error: "O pacote já está ativo." };
    if (decision === "needs_request" || !current) {
      return {
        ok: false as const,
        error: "Não há solicitação aberta. A barbearia pede no Marketplace. A ativação não é automática.",
      };
    }
    const updated = await admin
      .from("tenant_addon_requests")
      .update({
        status: "active",
        activated_at: now,
        activated_by: user.id,
        paid_at: now,
        updated_at: now,
      })
      .eq("id", current.id)
      .eq("status", "requested");
    if (updated.error) return { ok: false as const, error: updated.error.message };
  } else {
    const decision = masterCancelDecision(status);
    if (decision === "nothing" || !current) {
      return { ok: false as const, error: "Não há pacote ativo nem solicitação aberta." };
    }
    const updated = await admin
      .from("tenant_addon_requests")
      .update({
        status: "canceled",
        canceled_at: now,
        canceled_by: user.id,
        updated_at: now,
      })
      .eq("id", current.id)
      .in("status", ["requested", "active"]);
    if (updated.error) return { ok: false as const, error: updated.error.message };
  }

  revalidatePath(`/master/barbearias/${tenantId}`);
  revalidatePath("/master/billing");
  revalidatePath("/admin/marketplace");
  revalidatePath("/admin/marketing-place");
  return { ok: true as const };
}
