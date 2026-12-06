import { NextResponse } from "next/server";
import { safeEqual } from "@/lib/crypto/safe-equal";
import { getRequestOrigin } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { executarProvisionamento } from "@/features/integrations/marcflow-barbearia";
import { storeMarcflow } from "@/features/integrations/marcflow-store";

export const dynamic = "force-dynamic";

function tokenRecebido(request: Request): string | null {
  const direto = request.headers.get("x-marcflow-token")?.trim();
  if (direto) return direto;
  const auth = request.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(\S+)$/i.exec(auth);
  return m?.[1] ?? null;
}

/**
 * Abre a barbearia depois que o pagamento foi confirmado no MarcFlow.
 * Token em MARCFLOW_SERVICE_TOKEN (Bearer ou x-marcflow-token). Não aceita sessão de painel.
 * Não devolve senha. Só Fila responde 422.
 */
export async function POST(request: Request) {
  const esperado = process.env.MARCFLOW_SERVICE_TOKEN?.trim();
  if (!esperado || !safeEqual(tokenRecebido(request), esperado)) {
    return NextResponse.json({ ok: false, erro: "unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const origin = (await getRequestOrigin()) || new URL(request.url).origin;
  const resultado = await executarProvisionamento(body, storeMarcflow(createSupabaseAdminClient()), origin);
  return NextResponse.json(resultado.body, { status: resultado.status });
}
