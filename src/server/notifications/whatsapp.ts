import "server-only";
import { waGatewayEnv } from "@/server/wa-env";

/**
 * Envia WhatsApp pelo gateway próprio (Baileys/Render), pelo número da própria
 * barbearia. Requer WA_SERVICE_URL + WA_SERVICE_TOKEN e o tenantId (sessão da
 * barbearia). Sem isso, apenas ignora (não quebra o fluxo).
 */
export async function sendWhatsApp(
  phone: string,
  message: string,
  tenantId?: string | null
): Promise<{ ok: boolean; skipped?: boolean; error?: string }> {
  const { url: base, token } = waGatewayEnv() ?? {};
  if (!base || !token || !tenantId || !phone) return { ok: false, skipped: true };
  try {
    const res = await fetch(`${base}/sessions/${tenantId}/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-wa-token": token },
      body: JSON.stringify({ phone, message }),
    });
    if (res.status === 409) return { ok: false, skipped: true }; // barbearia não conectada
    if (!res.ok) return { ok: false, error: `WA ${res.status}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "erro de rede" };
  }
}

/**
 * Mesmo envio, pelo caminho ritmado do gateway (`/send-paced`).
 * O lembrete automático continua em sendWhatsApp, sem espera e sem teto daqui.
 * 404 = gateway antigo, sem o ritmo: não cai no /send livre.
 */
export async function sendWhatsAppPaced(
  phone: string,
  message: string,
  tenantId?: string | null
): Promise<{ ok: boolean; skipped?: boolean; limited?: boolean; error?: string }> {
  const { url: base, token } = waGatewayEnv() ?? {};
  if (!base || !token || !tenantId || !phone) return { ok: false, skipped: true };
  try {
    const res = await fetch(`${base}/sessions/${tenantId}/send-paced`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-wa-token": token },
      body: JSON.stringify({ phone, message }),
    });
    if (res.status === 409) return { ok: false, skipped: true };
    if (res.status === 429) return { ok: false, limited: true };
    if (res.status === 404) {
      return { ok: false, error: "O gateway ainda não tem o envio ritmado. Nada mais foi enviado." };
    }
    if (!res.ok) return { ok: false, error: `WA ${res.status}` };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "erro de rede" };
  }
}
