import { after } from "next/server";

/**
 * Efeito que não muda o resultado do clique (WhatsApp, e-mail, log).
 * Corre depois da resposta, no mesmo isolamento da Vercel (`after` → waitUntil),
 * então o envio ainda acontece — só não segura o botão.
 */
export function deferSideEffect(task: () => Promise<unknown>) {
  after(async () => {
    try {
      await task();
    } catch (err) {
      console.error("[defer] efeito adiado falhou", err instanceof Error ? err.message : err);
    }
  });
}
