import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { STAFF } from "@/lib/supabase/area";
import { supabasePublicEnv } from "@/lib/supabase/env";

/**
 * Primeiro acesso da barbearia criada pela Camila. Confere o token de recuperação
 * e grava a sessão da equipe, para a tela de definir senha do painel.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  const fail = NextResponse.redirect(`${origin}/admin/login?error=link`);
  if (!tokenHash || type !== "recovery" || tokenHash.length > 512) return fail;

  const cookieStore = await cookies();
  const { url, anonKey } = supabasePublicEnv();
  const supabase = createServerClient(url, anonKey, {
    cookieOptions: { name: STAFF.name, path: STAFF.path, sameSite: "lax", secure: true },
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list: { name: string; value: string; options?: Record<string, unknown> }[]) =>
        list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
    },
  });
  const { error } = await supabase.auth.verifyOtp({ type: "recovery", token_hash: tokenHash });
  if (error) return fail;
  return NextResponse.redirect(`${origin}/admin/redefinir-senha`);
}
