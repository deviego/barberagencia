"use server";

import { createHash } from "crypto";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getRequestOrigin } from "@/lib/http";
import { notifyPasswordReset, notifyPasswordResetWhatsApp } from "@/server/notifications/notify";
import { isTechnicalEmail } from "./account-lookup";

/*
 * "Esqueceu a senha?" da ÁREA DA BARBEARIA (dono/equipe). O login do painel é por e-mail.
 * O link vai para o WhatsApp conectado da própria barbearia (o número da barbearia recebe a
 * mensagem). Se o WhatsApp não estiver conectado ou o envio falhar, o link vai para o e-mail
 * de login do admin, como o Supabase faria. Resposta sempre igual, exista conta ou não.
 * O link do WhatsApp abre /admin/recuperar-senha/confirmar (usa o código só ao tocar no botão).
 */

const Input = z.object({ email: z.string().trim().toLowerCase().email().max(200) });
const LIMIT = { windowSeconds: 15 * 60, perIdentifier: 3, perAccount: 3 } as const;

export type AdminPasswordResetResult = { ok: true } | { ok: false; error: string };

export async function requestAdminPasswordReset(email: string): Promise<AdminPasswordResetResult> {
  const parsed = Input.safeParse({ email });
  if (!parsed.success) return { ok: false, error: "Digite o e-mail de acesso da barbearia." };

  const admin = createSupabaseAdminClient();
  const key = createHash("sha256").update(parsed.data.email).digest("hex");
  const { data: allowed, error: limitError } = await admin.rpc("rate_limit_hit", {
    p_scope: "admin_password_reset",
    p_key: key,
    p_window_seconds: LIMIT.windowSeconds,
    p_limit: LIMIT.perIdentifier,
  });
  if (limitError || allowed === false) return { ok: true };

  try {
    const authEmail = parsed.data.email;
    if (isTechnicalEmail(authEmail)) return { ok: true };
    const { data: link, error } = await admin.auth.admin.generateLink({ type: "recovery", email: authEmail });
    const userId = link?.user?.id;
    const hashedToken = link?.properties?.hashed_token;
    // generateLink falha quando não existe conta com esse e-mail: mesma resposta.
    if (error || !userId || !hashedToken) return { ok: true };

    const { data: memberships } = await admin
      .from("memberships")
      .select("tenant_id, role")
      .eq("user_id", userId)
      .eq("role", "UNIT_ADMIN");
    const tenants = [...new Set((memberships ?? []).map((m) => m.tenant_id as string).filter(Boolean))];
    // Só admin de UMA barbearia. Conta de cliente, master ou admin de várias barbearias: nada é enviado.
    if (tenants.length !== 1) return { ok: true };
    const tenantId = tenants[0];

    const perAccount = await admin.rpc("rate_limit_hit", {
      p_scope: "password_reset_account",
      p_key: userId,
      p_window_seconds: LIMIT.windowSeconds,
      p_limit: LIMIT.perAccount,
    });
    if (perAccount.error || perAccount.data === false) return { ok: true };

    const origin = await getRequestOrigin();
    const token = encodeURIComponent(hashedToken);

    const { data: session } = await admin.from("wa_sessions").select("number").eq("tenant_id", tenantId).maybeSingle();
    const shopNumber = (session?.number as string | null) ?? null;
    if (shopNumber) {
      const link = `${origin}/admin/recuperar-senha/confirmar?token_hash=${token}`;
      const w = await notifyPasswordResetWhatsApp({ phone: shopNumber, link, tenantId });
      await admin
        .from("notification_log")
        .insert({
          tenant_id: tenantId,
          channel: "whatsapp",
          template: "admin_password_reset",
          recipient: shopNumber,
          status: w.ok ? "SENT" : w.skipped ? "SKIPPED" : "FAILED",
        })
        .then(() => undefined, () => undefined);
      if (w.ok) return { ok: true };
    }

    const emailLink = `${origin}/admin/auth/confirm?type=recovery&token_hash=${token}`;
    await notifyPasswordReset(authEmail, emailLink, tenantId);
  } catch {
    console.error("[auth] pedido de nova senha do admin não concluído");
  }
  return { ok: true };
}
