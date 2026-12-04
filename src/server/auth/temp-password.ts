import "server-only";
import { randomBytes } from "crypto";

/**
 * Gerador único de senha temporária (onboarding da barbearia, do distribuidor e nova senha do
 * admin gerada pelo master). 18 bytes aleatórios = 144 bits, em base64url (24 caracteres).
 * Sorteia de novo até ter minúscula, maiúscula e dígito, para passar em qualquer regra de
 * senha do Auth. Nunca registrar o valor em log, auditoria, URL ou analytics.
 */
export function generateTempPassword(): string {
  for (;;) {
    const p = randomBytes(18).toString("base64url");
    if (/[a-z]/.test(p) && /[A-Z]/.test(p) && /[0-9]/.test(p)) return p;
  }
}
