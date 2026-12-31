"use server";

import { createHash } from "crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getRequestOrigin } from "@/lib/http";
import { getCurrentTenant } from "@/lib/tenant/resolve";
import { customerResetPhoneDigits, phoneDigits } from "@/lib/auth/phone-identity";
import { notifyPasswordResetWhatsApp } from "@/server/notifications/notify";
import { lookupResetAccount } from "./account-lookup";
import { CONTACT_SCREEN_COPY } from "./contact-screen-copy";

/*
 * "Esqueci minha senha" (área do cliente). Só telefone com DDD.
 * O link sai pelo WhatsApp da barbearia para o telefone da ficha e abre
 * /client/recuperar-senha/confirmar (o código só é usado ao tocar no botão).
 * Sem e-mail neste fluxo. Telefone válido: a resposta é sempre a mesma,
 * exista conta ou não, e o envio tenha saído ou não.
 */

const Input = z.object({ identifier: z.string().trim().min(1).max(200) });
const LIMIT = { windowSeconds: 15 * 60, perIdentifier: 3, perAccount: 3 } as const;

export type PasswordResetResult = { ok: true } | { ok: false; error: string };

async function logReset(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  tenantId: string | null,
  recipient: string,
  status: "SENT" | "SKIPPED" | "FAILED"
) {
  try {
    await admin.from("notification_log").insert({
      tenant_id: tenantId,
      channel: "whatsapp",
      template: "password_reset",
      recipient,
      status,
    });
  } catch {
    /* o registro não pode derrubar a recuperação */
  }
}

export async function requestPasswordReset(identifier: string): Promise<PasswordResetResult> {
  const parsed = Input.safeParse({ identifier });
  const digits = parsed.success ? customerResetPhoneDigits(parsed.data.identifier) : null;
  if (!digits) return { ok: false, error: CONTACT_SCREEN_COPY.resetPhoneInvalid };

  const admin = createSupabaseAdminClient();
  const key = createHash("sha256").update(digits).digest("hex");
  const { data: allowed, error: limitError } = await admin.rpc("rate_limit_hit", {
    p_scope: "password_reset",
    p_key: key,
    p_window_seconds: LIMIT.windowSeconds,
    p_limit: LIMIT.perIdentifier,
  });
  // Limite estourado ou indisponível: mesma resposta, sem enviar nada.
  if (limitError || allowed === false) return { ok: true };

  try {
    const current = await getCurrentTenant().catch(() => null);
    const currentTenantId = current?.id ? current.id : null;
    const account = await lookupResetAccount(admin, digits, currentTenantId);
    const perAccount = account
      ? await admin.rpc("rate_limit_hit", {
          p_scope: "password_reset_account",
          p_key: account.userId,
          p_window_seconds: LIMIT.windowSeconds,
          p_limit: LIMIT.perAccount,
        })
      : null;
    if (!account || !perAccount || perAccount.error || perAccount.data === false) return { ok: true };

    const origin = await getRequestOrigin();
    const token = encodeURIComponent(account.hashedToken);

    // Quem manda pelo WhatsApp: a barbearia da página em que a pessoa está; sem contexto, a da ficha.
    const senderTenantId = currentTenantId ?? account.clientTenantId;
    const phone = account.phone && phoneDigits(account.phone).length >= 10 ? account.phone : null;
    if (phone && senderTenantId) {
      const link = `${origin}/client/recuperar-senha/confirmar?token_hash=${token}`;
      const w = await notifyPasswordResetWhatsApp({ phone, link, tenantId: senderTenantId, name: account.name });
      await logReset(admin, senderTenantId, phone, w.ok ? "SENT" : w.skipped ? "SKIPPED" : "FAILED");
    }
  } catch {
    console.error("[auth] pedido de nova senha não concluído");
  }
  return { ok: true };
}
