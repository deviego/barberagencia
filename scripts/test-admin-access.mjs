// Testes da nova senha temporária do admin gerada pelo master (#211), sem rede e sem banco: as
// actions de verdade rodam com banco e Auth falsos em memória e sessão falsa. Dados fictícios.
// Roda com: node scripts/test-admin-access.mjs
import { registerHooks } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import assert from "node:assert/strict";
import ts from "typescript";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(ROOT, "src");

const FAKE_SUPABASE = `
const db = () => globalThis.__t;
function query(table) {
  const q = { filters: [], op: "select", values: null };
  const rows = () => (db().tables[table] ??= []);
  const run = () => {
    if (db().fail.includes(table + ":" + q.op)) return { data: null, error: { code: "XX000" } };
    if (q.op === "insert") { rows().push({ ...q.values }); db().writes.push({ table, values: q.values }); return { data: null, error: null }; }
    return { data: rows().filter((r) => q.filters.every((f) => f(r))), error: null };
  };
  const api = {
    select() { return api; },
    eq(c, v) { q.filters.push((r) => r[c] === v); return api; },
    in(c, vs) { q.filters.push((r) => vs.includes(r[c])); return api; },
    order() { return api; },
    insert(v) { q.op = "insert"; q.values = v; return api; },
    async maybeSingle() { const r = run(); return r.error ? r : { data: r.data[0] ?? null, error: null }; },
    then(res, rej) { return Promise.resolve(run()).then(res, rej); },
  };
  return api;
}
const auth = { admin: {
  async getUserById(id) { const u = db().users[id]; return u ? { data: { user: { id, email: u.email } }, error: null } : { data: { user: null }, error: { status: 404 } }; },
  async updateUserById(id, attrs) {
    if (db().authFail) return { data: null, error: { status: 422, message: "segredo-interno-do-auth" } };
    db().users[id].password = attrs.password; db().authCalls.push(id); return { data: {}, error: null };
  },
} };
export function createSupabaseAdminClient() { return { from: query, auth }; }
`;
const FAKES = {
  "server-only": "",
  react: "export const cache = (f) => f;",
  "next/headers": "export async function headers() { return new Map(); } export async function cookies() { return { get() {}, set() {} }; }",
  "@/lib/supabase/admin": FAKE_SUPABASE,
  "@/lib/auth/session": "export async function getSessionUser() { return globalThis.__t.user; }",
  "@/lib/http": "export async function getRequestOrigin() { return 'http://localhost'; }",
  "@/server/rate-limit": "export async function hitRateLimit(scope, key, rule) { const t = globalThis.__t; t.hits.push({ scope, key, rule }); if (t.rate) return t.rate; const n = t.hits.filter((h) => h.key === key).length; return n > rule.limit ? 'limited' : 'ok'; }",
};
registerHooks({
  resolve(specifier, context, next) {
    if (specifier in FAKES) return { url: "data:text/javascript," + encodeURIComponent(FAKES[specifier]), shortCircuit: true };
    let target = null;
    if (specifier.startsWith("@/")) target = path.join(SRC, specifier.slice(2));
    else if (specifier.startsWith(".") && context.parentURL?.startsWith("file:") && context.parentURL.endsWith(".ts")) {
      target = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    }
    if (target && !existsSync(target)) {
      for (const ext of [".ts", ".tsx", "/index.ts"]) if (existsSync(target + ext)) return next(pathToFileURL(target + ext).href, context);
    }
    return next(specifier, context);
  },
  load(url, context, next) {
    if (!url.startsWith("file:") || !url.endsWith(".ts")) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
      fileName: fileURLToPath(url),
    });
    return { format: "module", source: outputText, shortCircuit: true };
  },
});

const { getTenantAdminAccess, resetTenantAdminPassword } = await import("@/features/platform/admin-access-actions");
const { ADMIN_ACCESS_MESSAGES: M, isSingleAccountAdmin } = await import("@/features/platform/admin-access-types");
const { generateTempPassword } = await import("@/server/auth/temp-password");

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const SHOP = id(1), OTHER = id(2), DIST = id(3);
const MASTER = id(100), OWNER = id(101), OWNER2 = id(102), MULTI = id(103), NET = id(104);
const M_OWNER = id(201), M_OWNER2 = id(202), M_MULTI = id(203);

function setDb({ role = "MASTER", tenantId = OTHER, extra = [], fail = [], authFail = false, rate = null } = {}) {
  globalThis.__t = {
    user: role ? { id: MASTER, role, tenantId } : null,
    fail, authFail, rate, writes: [], hits: [], authCalls: [],
    users: { [OWNER]: { email: "dono@example.test" }, [OWNER2]: { email: "socio@example.test" }, [MULTI]: { email: "multi@example.test" } },
    tables: {
      tenants: [
        { id: SHOP, name: "Barbearia Teste", kind: "BARBERSHOP" },
        { id: OTHER, name: "Outra Teste", kind: "BARBERSHOP" },
        { id: DIST, name: "Distribuidora Teste", kind: "DISTRIBUTOR" },
      ],
      memberships: [{ id: M_OWNER, user_id: OWNER, tenant_id: SHOP, role: "UNIT_ADMIN" }, ...extra],
      profiles: [{ id: OWNER, full_name: "Dono Teste" }],
      audit_log: [],
    },
  };
}
let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log(`ok - ${name}`); };
const reset = (input) => resetTenantAdminPassword(input);
const nothingChanged = () => {
  assert.deepEqual(globalThis.__t.authCalls, []);
  assert.deepEqual(globalThis.__t.writes, []);
};

await test("gerador: ≥128 bits (24 base64url), minúscula, maiúscula e dígito, sem repetir", () => {
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const p = generateTempPassword();
    assert.match(p, /^[A-Za-z0-9_-]{24}$/);
    assert.ok(/[a-z]/.test(p) && /[A-Z]/.test(p) && /[0-9]/.test(p));
    seen.add(p);
  }
  assert.equal(seen.size, 2000);
});

await test("onboarding da barbearia e do distribuidor usam o gerador único", () => {
  for (const f of ["features/platform/actions.ts", "features/distributor/actions.ts"]) {
    const s = readFileSync(path.join(SRC, f), "utf8");
    assert.match(s, /const password = generateTempPassword\(\);/, f);
    assert.doesNotMatch(s, /function tempPassword/, f);
  }
});

await test("regra de conta única: só vínculos desta barbearia, como admin (ou cliente dela)", () => {
  const T = SHOP;
  assert.equal(isSingleAccountAdmin(T, [{ tenant_id: T, role: "UNIT_ADMIN" }]), true);
  assert.equal(isSingleAccountAdmin(T, [{ tenant_id: T, role: "UNIT_ADMIN" }, { tenant_id: T, role: "CLIENT" }]), true);
  assert.equal(isSingleAccountAdmin(T, [{ tenant_id: T, role: "UNIT_ADMIN" }, { tenant_id: OTHER, role: "CLIENT" }]), false);
  assert.equal(isSingleAccountAdmin(T, [{ tenant_id: T, role: "UNIT_ADMIN" }, { tenant_id: T, role: "MASTER" }]), false);
  assert.equal(isSingleAccountAdmin(T, [{ tenant_id: T, role: "UNIT_ADMIN" }, { tenant_id: T, role: "NETWORK_ADMIN" }]), false);
  assert.equal(isSingleAccountAdmin(T, [{ tenant_id: T, role: "CLIENT" }]), false);
});

await test("não master (dono, rede, cliente, sem sessão): recusado e nada muda", async () => {
  for (const role of ["UNIT_ADMIN", "NETWORK_ADMIN", "CLIENT", null]) {
    setDb({ role, tenantId: SHOP });
    assert.deepEqual(await reset({ tenantId: SHOP }), { ok: false, code: "FORBIDDEN", error: M.FORBIDDEN }, String(role));
    assert.equal((await getTenantAdminAccess(SHOP)).code, "FORBIDDEN");
    nothingChanged();
  }
});

await test("master troca a senha do único admin da barbearia do id (não a do 'atuar como')", async () => {
  setDb({ tenantId: OTHER });
  const r = await reset({ tenantId: SHOP });
  assert.equal(r.ok, true);
  assert.equal(r.adminEmail, "dono@example.test");
  assert.equal(r.tenantName, "Barbearia Teste");
  assert.equal(r.adminLoginUrl, "http://localhost/admin/login");
  assert.deepEqual(globalThis.__t.authCalls, [OWNER]);
  assert.equal(globalThis.__t.users[OWNER].password, r.password);
});

await test("auditoria: barbearia, admin afetado, master e ação; sem senha e sem e-mail", async () => {
  setDb();
  const r = await reset({ tenantId: SHOP });
  const [w] = globalThis.__t.writes;
  assert.deepEqual(w, { table: "audit_log", values: { tenant_id: SHOP, user_id: MASTER, action: "admin_temp_password_reset", target: OWNER, metadata: { by: "master" } } });
  const s = JSON.stringify(w);
  assert.ok(!s.includes(r.password) && !s.includes("@"));
});

await test("lista de admins: ref opaco (id do vínculo), sem id do usuário", async () => {
  setDb({ extra: [{ id: M_OWNER2, user_id: OWNER2, tenant_id: SHOP, role: "UNIT_ADMIN" }] });
  const a = await getTenantAdminAccess(SHOP);
  assert.deepEqual(a, { ok: true, tenantName: "Barbearia Teste", admins: [
    { ref: M_OWNER, email: "dono@example.test", name: "Dono Teste", eligible: true },
    { ref: M_OWNER2, email: "socio@example.test", name: null, eligible: true },
  ] });
  assert.ok(!JSON.stringify(a).includes(OWNER));
});

await test("mais de um admin: exige escolha; ref de outra barbearia ou id de usuário: recusado", async () => {
  setDb({ extra: [
    { id: M_OWNER2, user_id: OWNER2, tenant_id: SHOP, role: "UNIT_ADMIN" },
    { id: M_MULTI, user_id: MULTI, tenant_id: OTHER, role: "UNIT_ADMIN" },
  ] });
  assert.equal((await reset({ tenantId: SHOP })).code, "CHOOSE_ADMIN");
  assert.equal((await reset({ tenantId: SHOP, adminRef: M_MULTI })).code, "INVALID");
  assert.equal((await reset({ tenantId: SHOP, adminRef: OWNER2 })).code, "INVALID");
  nothingChanged();
  const r = await reset({ tenantId: SHOP, adminRef: M_OWNER2 });
  assert.equal(r.ok, true);
  assert.deepEqual(globalThis.__t.authCalls, [OWNER2]);
});

await test("admin com acesso a mais de uma conta (outra barbearia, rede, master): MULTI_ACCOUNT, nada muda", async () => {
  for (const other of [
    { tenant_id: OTHER, role: "UNIT_ADMIN" },
    { tenant_id: DIST, role: "UNIT_ADMIN" },
    { tenant_id: OTHER, role: "CLIENT" },
    { tenant_id: SHOP, role: "NETWORK_ADMIN" },
    { tenant_id: OTHER, role: "MASTER" },
  ]) {
    setDb({ extra: [{ id: id(900), user_id: OWNER, ...other }] });
    assert.equal((await getTenantAdminAccess(SHOP)).admins[0].eligible, false);
    assert.deepEqual(await reset({ tenantId: SHOP }), { ok: false, code: "MULTI_ACCOUNT", error: M.MULTI_ACCOUNT }, JSON.stringify(other));
    nothingChanged();
  }
});

await test("barbearia sem admin: NO_ADMIN; id inválido, inexistente ou distribuidora: INVALID", async () => {
  setDb();
  globalThis.__t.tables.memberships = [];
  assert.equal((await reset({ tenantId: SHOP })).code, "NO_ADMIN");
  assert.deepEqual((await getTenantAdminAccess(SHOP)).admins, []);
  for (const tenantId of ["x", id(999), DIST, undefined]) assert.equal((await reset({ tenantId })).code, "INVALID", String(tenantId));
  nothingChanged();
});

await test("erro do Auth: texto fixo, sem senha, sem auditoria; o texto do Auth não vaza", async () => {
  setDb({ authFail: true });
  const r = await reset({ tenantId: SHOP });
  assert.deepEqual(r, { ok: false, code: "FAILED", error: "Não foi possível gerar a senha. Tente de novo." });
  assert.deepEqual(globalThis.__t.writes, []);
});

await test("limite: 5 por barbearia por hora; a 6ª é recusada antes do Auth; sem conferência, recusa", async () => {
  setDb();
  for (let i = 0; i < 5; i++) assert.equal((await reset({ tenantId: SHOP })).ok, true);
  assert.equal((await reset({ tenantId: SHOP })).code, "RATE_LIMIT");
  assert.equal(globalThis.__t.authCalls.length, 5);
  assert.equal(globalThis.__t.writes.length, 5);
  assert.deepEqual(globalThis.__t.hits[0], { scope: "admin_temp_password", key: SHOP, rule: { limit: 5, windowSeconds: 3600 } });
  setDb({ rate: "unavailable" });
  assert.equal((await reset({ tenantId: SHOP })).code, "FAILED");
  nothingChanged();
});

await test("cliques repetidos: só a última senha vale, um registro por geração", async () => {
  setDb();
  const a = await reset({ tenantId: SHOP });
  const b = await reset({ tenantId: SHOP });
  assert.notEqual(a.password, b.password);
  assert.equal(globalThis.__t.users[OWNER].password, b.password);
  assert.equal(globalThis.__t.writes.length, 2);
});

await test("nenhuma linha de log no arquivo com a senha", () => {
  const s = readFileSync(path.join(SRC, "features/platform/admin-access-actions.ts"), "utf8");
  for (const line of s.split("\n").filter((l) => /console\./.test(l))) assert.doesNotMatch(line, /password|email/i, line);
});

console.log(`\n${passed} testes ok`);
