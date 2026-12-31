import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { alternateMobileDigits, isEmail, phoneDigits, syntheticEmail } from "@/lib/auth/phone-identity";

/*
 * Resolve a conta pelo que a pessoa digitou (e-mail de contato ou telefone), no servidor.
 * O e-mail de autenticação pode ser técnico (contas por telefone e contas novas); o e-mail que a
 * pessoa conhece é o de contato. Por que service role: login e "Esqueci minha senha" acontecem sem
 * sessão.
 */

type Admin = ReturnType<typeof createSupabaseAdminClient>;
const TECH_DOMAIN = "@cliente.barberagencia.app";

export const isTechnicalEmail = (e: string | null | undefined) => !!e && e.toLowerCase().endsWith(TECH_DOMAIN);

/**
 * E-mail de autenticação para um e-mail de contato. Usa a função de banco que só resolve quando
 * há UMA conta com aquele contato; sem ela (ou com mais de uma conta), devolve null.
 */
export async function authEmailForContactEmail(admin: Admin, email: string): Promise<string | null> {
  const { data, error } = await admin.rpc("auth_email_for_contact_email", { p_email: email });
  if (error) return null;
  return (data as string | null) ?? null;
}

/** E-mail para entrar com senha: contato → autenticação; senão, o próprio e-mail digitado. */
export async function loginEmailFor(admin: Admin, identifier: string): Promise<string | null> {
  const id = identifier.trim();
  if (isEmail(id)) {
    const email = id.toLowerCase();
    return (await authEmailForContactEmail(admin, email)) ?? email;
  }
  const digits = phoneDigits(id);
  if (digits.length < 10) return null;
  const { data } = await admin.rpc("auth_email_for_phone", { p_digits: digits });
  return ((data as string | null) ?? syntheticEmail(digits)).toLowerCase();
}

export type ResetTarget = { userId: string; contactEmail: string; tenantId: string | null; hashedToken: string };

/**
 * Para "Esqueci minha senha": gera no servidor o código de uso único da conta e diz para onde vai o
 * link: o e-mail de contato CONFIRMADO; em conta antiga (e-mail de autenticação real), esse e-mail.
 * null quando não há conta, o contato não está confirmado ou é ambíguo. Nunca e-mail técnico.
 */
export async function prepareReset(admin: Admin, identifier: string): Promise<ResetTarget | null> {
  const authEmail = await loginEmailFor(admin, identifier);
  if (!authEmail) return null;

  const { data: link, error } = await admin.auth.admin.generateLink({ type: "recovery", email: authEmail });
  const userId = link?.user?.id;
  const hashedToken = link?.properties?.hashed_token;
  if (error || !userId || !hashedToken) return null;

  const [{ data: p }, { data: c }] = await Promise.all([
    admin.from("profiles").select("contact_email, contact_email_verified_at").eq("id", userId).maybeSingle(),
    admin.from("clients").select("tenant_id").eq("user_id", userId).order("created_at", { ascending: true }).limit(1).maybeSingle(),
  ]);
  const verifiedContact = p?.contact_email_verified_at ? ((p.contact_email as string | null) ?? null) : null;
  const target = (verifiedContact ?? (isTechnicalEmail(authEmail) ? null : authEmail))?.toLowerCase() ?? null;
  if (!target || isTechnicalEmail(target) || !isEmail(target)) return null;
  return { userId, contactEmail: target, tenantId: (c?.tenant_id as string | null) ?? null, hashedToken };
}

export type ResetAccount = {
  userId: string;
  authEmail: string;
  hashedToken: string;
  /** E-mail que pode receber o link (contato CONFIRMADO ou e-mail real de conta antiga). null = sem e-mail utilizável. */
  contactEmail: string | null;
  /** Telefone da ficha de cliente (para mandar o link pelo WhatsApp da barbearia). */
  phone: string | null;
  clientTenantId: string | null;
  name: string | null;
};

/**
 * Conta para a recuperação do cliente: gera o código de uso único e devolve o telefone da ficha
 * para o link sair pelo WhatsApp. null quando não há conta. O e-mail de contato continua no
 * retorno, mas a recuperação do cliente não envia e-mail.
 */
async function authEmailForPhoneDigits(admin: Admin, digits: string): Promise<string | null> {
  const { data } = await admin.rpc("auth_email_for_phone", { p_digits: digits });
  return ((data as string | null) ?? null)?.toLowerCase() ?? null;
}

/** Contas distintas cuja ficha tem exatamente estes dígitos. */
async function userIdsForPhoneDigits(admin: Admin, digits: string): Promise<string[]> {
  const { data } = await admin.from("clients").select("user_id, phone").not("user_id", "is", null);
  const ids = new Set<string>();
  for (const row of (data ?? []) as { user_id: string | null; phone: string | null }[]) {
    if (row.user_id && phoneDigits(row.phone ?? "") === digits) ids.add(row.user_id);
  }
  return [...ids];
}

async function authEmailForUserId(admin: Admin, userId: string): Promise<string | null> {
  const { data, error } = await admin.auth.admin.getUserById(userId);
  const email = data?.user?.email?.toLowerCase() ?? null;
  if (error || !email) return null;
  return email;
}

/**
 * E-mail de autenticação para a recuperação do cliente.
 * Primeiro a forma digitada. Se ninguém tiver esse telefone, tenta a outra forma do celular
 * (com ou sem o 9) só quando exatamente uma conta bate.
 */
async function customerResetAuthEmail(admin: Admin, identifier: string): Promise<string | null> {
  const digits = phoneDigits(identifier);
  if (digits.length < 10) return null;

  const exact = await authEmailForPhoneDigits(admin, digits);
  if (exact) return exact;

  const alt = alternateMobileDigits(digits);
  if (alt) {
    const typedIds = await userIdsForPhoneDigits(admin, digits);
    const altIds = await userIdsForPhoneDigits(admin, alt);
    if (typedIds.length === 0 && altIds.length === 1) {
      const email = (await authEmailForUserId(admin, altIds[0])) ?? (await authEmailForPhoneDigits(admin, alt));
      if (email) return email;
    }
    if (typedIds.length > 1 || altIds.length > 1) return null;
  }

  return syntheticEmail(digits);
}

export async function lookupResetAccount(
  admin: Admin,
  identifier: string,
  preferredTenantId: string | null
): Promise<ResetAccount | null> {
  const authEmail = await customerResetAuthEmail(admin, identifier);
  if (!authEmail) return null;

  const { data: link, error } = await admin.auth.admin.generateLink({ type: "recovery", email: authEmail });
  const userId = link?.user?.id;
  const hashedToken = link?.properties?.hashed_token;
  if (error || !userId || !hashedToken) return null;

  const [{ data: p }, { data: cs }] = await Promise.all([
    admin.from("profiles").select("contact_email, contact_email_verified_at, phone, full_name").eq("id", userId).maybeSingle(),
    admin
      .from("clients")
      .select("tenant_id, phone, name, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: true }),
  ]);
  const verifiedContact = p?.contact_email_verified_at ? ((p.contact_email as string | null) ?? null) : null;
  const emailTarget = (verifiedContact ?? (isTechnicalEmail(authEmail) ? null : authEmail))?.toLowerCase() ?? null;
  const contactEmail =
    emailTarget && !isTechnicalEmail(emailTarget) && isEmail(emailTarget) ? emailTarget : null;

  const rows = (cs ?? []) as { tenant_id: string | null; phone: string | null; name: string | null }[];
  const client = (preferredTenantId && rows.find((c) => c.tenant_id === preferredTenantId)) || rows[0] || null;
  const phone = (client?.phone as string | null) || (p?.phone as string | null) || null;
  return {
    userId,
    authEmail,
    hashedToken,
    contactEmail,
    phone,
    clientTenantId: (client?.tenant_id as string | null) ?? null,
    name: (client?.name as string | null) || (p?.full_name as string | null) || null,
  };
}
