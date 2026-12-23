"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { AREAS, STAFF } from "@/lib/supabase/area";
import { supabasePublicEnv } from "@/lib/supabase/env";
import { VIEW_AS_CLIENT_COOKIE } from "@/lib/auth/preview";

const INVALID = "Este link é inválido, venceu ou já foi usado. Peça um novo.";

/**
 * Usa o código de recuperação (uso único, com validade definida no Auth) e grava a sessão da área.
 * Chamado só pelo botão da página de confirmação, nunca por um GET.
 */
export async function confirmPasswordReset(
  tokenHash: string,
  area: "client" | "admin"
): Promise<{ ok: false; error: string }> {
  if (typeof tokenHash !== "string" || !tokenHash || tokenHash.length > 512) return { ok: false, error: INVALID };
  if (area !== "client" && area !== "admin") return { ok: false, error: INVALID };

  const cookieStore = await cookies();
  if (area === "client") cookieStore.delete(VIEW_AS_CLIENT_COOKIE);
  const target = area === "admin" ? STAFF : AREAS.client;
  const { url, anonKey } = supabasePublicEnv();
  const supabase = createServerClient(url, anonKey, {
    cookieOptions: { name: target.name, path: target.path, sameSite: "lax", secure: true },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list: { name: string; value: string; options?: Record<string, unknown> }[]) =>
        list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
    },
  });
  const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
  if (error) return { ok: false, error: INVALID };
  redirect(area === "admin" ? "/admin/redefinir-senha" : "/client/redefinir-senha");
}
