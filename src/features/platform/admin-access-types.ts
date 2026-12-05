/**
 * Master gera nova senha temporária do admin da barbearia (story #211).
 * Contrato entre o servidor (admin-access-actions.ts) e a tela do detalhe da barbearia.
 */

/** Admin da barbearia, como o servidor resolve. `ref` é opaco (não é o id do usuário). */
export type TenantAdminOption = {
  ref: string;
  email: string;
  name: string | null;
  /** false: o usuário tem acesso a mais de uma conta; mostrar ADMIN_ACCESS_MESSAGES.MULTI_ACCOUNT. */
  eligible: boolean;
};

export type TenantAdminAccessResult =
  | { ok: true; tenantName: string; admins: TenantAdminOption[] }
  | { ok: false; code: "FORBIDDEN" | "INVALID"; error: string };

export type ResetAdminPasswordInput = {
  tenantId: string;
  /** Obrigatório quando a barbearia tem mais de um admin (vem de TenantAdminOption.ref). */
  adminRef?: string;
};

export type ResetAdminPasswordError =
  | "FORBIDDEN"
  | "INVALID"
  | "NO_ADMIN"
  | "CHOOSE_ADMIN"
  | "MULTI_ACCOUNT"
  | "RATE_LIMIT"
  | "FAILED";

/** Sucesso: a senha aparece só nesta resposta. Não guardar em URL, storage, log nem estado persistido. */
export type ResetAdminPasswordResult =
  | { ok: true; tenantName: string; adminEmail: string; password: string; adminLoginUrl: string }
  | { ok: false; code: ResetAdminPasswordError; error: string };

export const ADMIN_ACCESS_MESSAGES: Record<ResetAdminPasswordError, string> = {
  FORBIDDEN: "Acesso negado.",
  INVALID: "Não foi possível gerar a senha. Tente de novo.",
  NO_ADMIN: "Esta barbearia não tem admin cadastrado.",
  CHOOSE_ADMIN: "Escolha qual admin vai receber a nova senha.",
  MULTI_ACCOUNT: "Este usuário tem acesso a mais de uma conta. Fale com o suporte técnico.",
  RATE_LIMIT: "Muitas senhas geradas para esta barbearia na última hora. Tente de novo mais tarde.",
  FAILED: "Não foi possível gerar a senha. Tente de novo.",
};

/** Limite de gerações por barbearia por hora. */
export const ADMIN_RESET_LIMIT = { limit: 5, windowSeconds: 3600 } as const;

/** Ação gravada no audit_log (sem senha e sem e-mail). */
export const ADMIN_RESET_AUDIT_ACTION = "admin_temp_password_reset";

/**
 * Regra de quem pode receber a senha: todos os vínculos do usuário são desta barbearia e só
 * como admin da unidade (ou cliente dela). Qualquer vínculo em outra conta, ou papel de rede ou
 * master, recusa.
 */
export function isSingleAccountAdmin(
  tenantId: string,
  memberships: ReadonlyArray<{ tenant_id: string; role: string }>
): boolean {
  if (!memberships.some((m) => m.tenant_id === tenantId && m.role === "UNIT_ADMIN")) return false;
  return memberships.every((m) => m.tenant_id === tenantId && (m.role === "UNIT_ADMIN" || m.role === "CLIENT"));
}
