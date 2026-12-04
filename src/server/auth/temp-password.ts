import "server-only";
import { randomBytes } from "crypto";

/**
 * Gerador de senha temporária (nova senha do admin gerada pelo master; o onboarding passa a
 * usá-lo depois, em PR próprio). 18 bytes aleatórios = 144 bits, em base64url (24 caracteres).
 * Sorteia de novo até ter minúscula, maiúscula, dígito e caractere especial ("-" ou "_"), para
 * passar em qualquer regra de senha do Auth. Nunca registrar o valor em log, auditoria, URL ou
 * analytics.
 */
export function generateTempPassword(): string {
  for (;;) {
    const p = randomBytes(18).toString("base64url");
    if (/[a-z]/.test(p) && /[A-Z]/.test(p) && /[0-9]/.test(p) && /[-_]/.test(p)) return p;
  }
}
