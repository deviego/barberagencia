"use server";

import { getRequestOrigin } from "@/lib/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSessionUser } from "@/lib/auth/session";
import { isUuid } from "@/lib/auth/acting";
import { isMaster } from "@/lib/rbac";
import { hitRateLimit } from "@/server/rate-limit";
import { generateTempPassword } from "@/server/auth/temp-password";
import {
  ADMIN_ACCESS_MESSAGES as M,
  ADMIN_RESET_AUDIT_ACTION,
  ADMIN_RESET_LIMIT,
  isSingleAccountAdmin,
  type ResetAdminPasswordError,
  type ResetAdminPasswordInput,
  type ResetAdminPasswordResult,
  type TenantAdminAccessResult,
  type TenantAdminOption,
} from "./admin-access-types";

/*
 * Por que service role: o master lê os vínculos e o e-mail dos admins de outra barbearia e troca a
 * senha no Auth. Antes de qualquer uso, assertMaster() exige o papel MASTER da sessão (não "admin
 * ou acima"), e a barbearia vem do id recebido, nunca do "atuar como". O usuário alvo é sempre
 * resolvido aqui, entre os UNIT_ADMIN dessa barbearia; o navegador só manda o ref (id do vínculo).
 */

type Admin = ReturnType<typeof createSupabaseAdminClient>;
type ResolvedAdmin = TenantAdminOption & { userId: string };

const fail = (code: ResetAdminPasswordError) => ({ ok: false as const, code, error: M[code] });

async function assertMaster(): Promise<{ id: string } | null> {
  const user = await getSessionUser();
  return user?.role && isMaster(user.role) ? { id: user.id } : null;
}

async function loadTenant(admin: Admin, tenantId: string): Promise<{ id: string; name: string } | null> {
  const { data, error } = await admin.from("tenants").select("id, name, kind").eq("id", tenantId).maybeSingle();
  if (error || !data) return null;
  const t = data as { id: string; name: string | null; kind: string | null };
  return t.kind === "BARBERSHOP" ? { id: t.id, name: t.name ?? "" } : null;
}

/** UNIT_ADMIN da barbearia, com e-mail do Auth e se é admin só desta conta. null = falha na leitura. */
async function resolveAdmins(admin: Admin, tenantId: string): Promise<ResolvedAdmin[] | null> {
  const { data: rows, error } = await admin
    .from("memberships")
    .select("id, user_id")
    .eq("tenant_id", tenantId)
    .eq("role", "UNIT_ADMIN")
    .order("created_at", { ascending: true });
  if (error) return null;
  const admins = (rows ?? []) as { id: string; user_id: string }[];
  if (admins.length === 0) return [];

  const userIds = admins.map((a) => a.user_id);
  const [{ data: all, error: mErr }, { data: profiles, error: pErr }] = await Promise.all([
    admin.from("memberships").select("user_id, tenant_id, role").in("user_id", userIds),
    admin.from("profiles").select("id, full_name").in("id", userIds),
  ]);
  if (mErr || pErr) return null;
  const memberships = (all ?? []) as { user_id: string; tenant_id: string; role: string }[];
  const names = new Map(((profiles ?? []) as { id: string; full_name: string | null }[]).map((p) => [p.id, p.full_name]));

  const out: ResolvedAdmin[] = [];
  for (const a of admins) {
    const { data: u, error: uErr } = await admin.auth.admin.getUserById(a.user_id);
    if (uErr || !u?.user?.email) return null;
    out.push({
      ref: a.id,
      userId: a.user_id,
      email: u.user.email,
      name: names.get(a.user_id) ?? null,
      eligible: isSingleAccountAdmin(tenantId, memberships.filter((m) => m.user_id === a.user_id)),
    });
  }
  return out;
}

/** Admins da barbearia para a seção de acesso do detalhe (só master). */
export async function getTenantAdminAccess(tenantId: string): Promise<TenantAdminAccessResult> {
  if (!(await assertMaster())) return { ok: false, code: "FORBIDDEN", error: M.FORBIDDEN };
  if (!isUuid(tenantId)) return { ok: false, code: "INVALID", error: M.INVALID };
  const admin = createSupabaseAdminClient();
  const tenant = await loadTenant(admin, tenantId);
  if (!tenant) return { ok: false, code: "INVALID", error: M.INVALID };
  const admins = await resolveAdmins(admin, tenant.id);
  if (!admins) return { ok: false, code: "INVALID", error: M.INVALID };
  return { ok: true, tenantName: tenant.name, admins: admins.map(({ ref, email, name, eligible }) => ({ ref, email, name, eligible })) };
}

/**
 * Gera nova senha temporária para o admin da barbearia (só master). A senha volta só nesta
 * resposta; não entra em log, auditoria nem URL.
 */
export async function resetTenantAdminPassword(input: ResetAdminPasswordInput): Promise<ResetAdminPasswordResult> {
  const master = await assertMaster();
  if (!master) return fail("FORBIDDEN");
  const tenantId = input?.tenantId;
  const adminRef = input?.adminRef;
  if (typeof tenantId !== "string" || !isUuid(tenantId)) return fail("INVALID");
  if (adminRef !== undefined && (typeof adminRef !== "string" || !isUuid(adminRef))) return fail("INVALID");

  const admin = createSupabaseAdminClient();
  const tenant = await loadTenant(admin, tenantId);
  if (!tenant) return fail("INVALID");
  const admins = await resolveAdmins(admin, tenant.id);
  if (!admins) return fail("FAILED");
  if (admins.length === 0) return fail("NO_ADMIN");

  let target: ResolvedAdmin | undefined;
  if (adminRef) target = admins.find((a) => a.ref === adminRef);
  else if (admins.length === 1) target = admins[0];
  else return fail("CHOOSE_ADMIN");
  if (!target) return fail("INVALID");
  if (!target.eligible) return fail("MULTI_ACCOUNT");

  // Limite por barbearia (conta também tentativa que falhar no Auth). Sem conferência, recusa.
  const rate = await hitRateLimit("admin_temp_password", tenant.id, ADMIN_RESET_LIMIT);
  if (rate === "limited") return fail("RATE_LIMIT");
  if (rate !== "ok") return fail("FAILED");

  const password = generateTempPassword();
  const { error: authErr } = await admin.auth.admin.updateUserById(target.userId, { password });
  if (authErr) {
    console.error(`[admin-access] troca de senha recusada pelo Auth (${authErr.status ?? "sem status"})`);
    return fail("FAILED");
  }

  // Registro sem senha e sem e-mail: barbearia, admin afetado, master que gerou e horário.
  const { error: auditErr } = await admin.from("audit_log").insert({
    tenant_id: tenant.id,
    user_id: master.id,
    action: ADMIN_RESET_AUDIT_ACTION,
    target: target.userId,
    metadata: { by: "master" },
  });
  if (auditErr) console.error(`[admin-access] falha ao gravar auditoria (${auditErr.code ?? "sem código"})`);

  const origin = await getRequestOrigin();
  return { ok: true, tenantName: tenant.name, adminEmail: target.email, password, adminLoginUrl: `${origin}/admin/login` };
}
