"use server";

import { createHash } from "crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getRequestOrigin } from "@/lib/http";
import { getCurrentTenant } from "@/lib/tenant/resolve";
import { phoneDigits } from "@/lib/auth/phone-identity";
import { notifyPasswordReset, notifyPasswordResetWhatsApp } from "@/server/notifications/notify";
import { lookupResetAccount } from "./account-lookup";

/*
 * "Esqueci minha senha" (área do cliente). O link é gerado no servidor.
 * 1) Se a conta tem telefone e o WhatsApp da barbearia está conectado, o link vai pelo WhatsApp
 *    da barbearia (abre /client/recuperar-senha/confirmar, que só usa o código ao tocar no botão).
 * 2) Se o WhatsApp não sair, vale a regra de antes: o link vai para o e-mail de CONTATO confirmado
 *    (ou o e-mail real de conta antiga) e abre /client/auth/confirm.
 * A resposta é sempre a mesma, exista conta ou não, e diga qual canal foi usado ou não.
 */

const Input = z.object({ identifier: z.string().trim().min(3).max(200) });
const LIMIT = { windowSeconds: 15 * 60, perIdentifier: 3, perAccount: 3 } as const;

export type PasswordResetResult = { ok: true } | { ok: false; error: string };

async function logReset(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  tenantId: string | null,
  channel: "whatsapp" | "email",
  recipient: string,
  status: "SENT" | "SKIPPED" | "FAILED"
) {
  try {
    await admin.from("notification_log").insert({ tenant_id: tenantId, channel, template: "password_reset", recipient, status });
  } catch {
    /* o registro não pode derrubar a recuperação */
  }
}

export async function requestPasswordReset(identifier: string): Promise<PasswordResetResult> {
  const parsed = Input.safeParse({ identifier });
  if (!parsed.success) return { ok: false, error: "Digite seu e-mail ou telefone." };

  const admin = createSupabaseAdminClient();
  const key = createHash("sha256").update(parsed.data.identifier.toLowerCase()).digest("hex");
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
    const account = await lookupResetAccount(admin, parsed.data.identifier, currentTenantId);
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
      await logReset(admin, senderTenantId, "whatsapp", phone, w.ok ? "SENT" : w.skipped ? "SKIPPED" : "FAILED");
      if (w.ok) return { ok: true };
    }

    // Reserva: e-mail, exatamente como antes.
    if (account.contactEmail) {
      const link = `${origin}/client/auth/confirm?type=recovery&token_hash=${token}`;
      const r = await notifyPasswordReset(account.contactEmail, link, account.clientTenantId);
      await logReset(
        admin,
        account.clientTenantId,
        "email",
        account.contactEmail,
        r?.ok ? "SENT" : r?.skipped ? "SKIPPED" : "FAILED"
      );
    }
  } catch {
    console.error("[auth] pedido de nova senha não concluído");
  }
  return { ok: true };
}

