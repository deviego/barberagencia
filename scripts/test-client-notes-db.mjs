// Testes de banco da schema-68 (#216): caderno do cliente (client_notes) e o acesso por RLS.
// SÓ em Supabase LOCAL descartável (loopback), com o ci-order aplicado. Dados fictícios.
// Cada execução cria barbearias novas com sufixo aleatório e não apaga nada.
// Uso: DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:<porta>/postgres node scripts/test-client-notes-db.mjs
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { localTarget } from "./lib/schema-apply.mjs";

const require = createRequire(import.meta.url);
const pg = require("pg");
if (!process.env.DATABASE_URL) {
  console.error("✗ Defina DATABASE_URL (Supabase local).");
  process.exit(1);
}
const pool = new pg.Pool({ ...localTarget(process.env.DATABASE_URL), max: 5 });
const RUN = randomBytes(3).toString("hex");
let passed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`ok - ${name}`);
  } catch (e) {
    console.error(`FALHOU - ${name}`);
    throw e;
  }
}
const one = async (sql, p = []) => (await pool.query(sql, p)).rows[0];

async function user(t, role, name) {
  const uid = randomUUID();
  await pool.query(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '', now(), now(), now(), '{"provider":"email"}', $3)`,
    [uid, `cn-${RUN}-${randomBytes(3).toString("hex")}@example.test`, JSON.stringify({ full_name: name })]
  );
  await pool.query(`insert into public.profiles (id, full_name) values ($1, $2) on conflict (id) do update set full_name = excluded.full_name`, [uid, name]);
  await pool.query(`insert into public.memberships (user_id, tenant_id, role) values ($1, $2, $3)`, [uid, t, role]);
  return uid;
}
async function shop(label) {
  const t = (await one(
    `insert into public.tenants (name, subdomain, saas_plan, kind) values ($1, $2, 'essencial', 'BARBERSHOP') returning id`,
    [`Barbearia ${label} Teste`, `cn-${label}-${RUN}`]
  )).id;
  return {
    t,
    owner: await user(t, "UNIT_ADMIN", "Dono Teste"),
    staff: await user(t, "UNIT_ADMIN", "Equipe Teste"),
    client: (await one(`insert into public.clients (tenant_id, name) values ($1, 'Cliente Teste') returning id`, [t])).id,
  };
}

/** Roda SQL como o usuário logado (papel authenticated + jwt), numa transação própria. */
async function as(uid, sql, params = []) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query(uid ? "set local role authenticated" : "set local role anon");
    if (uid) await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
    const r = await c.query(sql, params);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
const add = (uid, s, body = "Prefere degradê baixo", extra = {}) =>
  as(
    uid,
    `insert into public.client_notes (tenant_id, client_id, body, note_date, tag) values ($1, $2, $3, $4, $5)
     returning id, author_id, author_name`,
    [extra.tenant ?? s.t, extra.client ?? s.client, body, extra.date ?? null, extra.tag ?? null]
  ).then((r) => r.rows[0]);
const readAs = (uid, clientId) =>
  as(uid, `select id, body from public.client_notes where client_id = $1`, [clientId]).then((r) => r.rows);
const denied = (e) => e.code === "42501";

const A = await shop("a");
const B = await shop("b");

await test("equipe da barbearia cria; autor e nome vêm do banco (não do pedido)", async () => {
  const n = await add(A.owner, A, "Gosta de conversar sobre futebol", { tag: "conversa", date: "2026-12-10" });
  assert.equal(n.author_id, A.owner);
  assert.equal(n.author_name, "Dono Teste");
  // Autor forjado no pedido é ignorado.
  const forged = await as(
    A.staff,
    `insert into public.client_notes (tenant_id, client_id, body, author_id, author_name) values ($1, $2, 'Nota Teste', $3, 'Outra Pessoa')
     returning author_id, author_name`,
    [A.t, A.client, A.owner]
  );
  assert.deepEqual(forged.rows[0], { author_id: A.staff, author_name: "Equipe Teste" });
});

await test("equipe da barbearia lê todas as notas do cliente", async () => {
  assert.ok((await readAs(A.staff, A.client)).length >= 2);
  assert.ok((await readAs(A.owner, A.client)).length >= 2);
});

await test("equipe de outra barbearia não lê nem escreve", async () => {
  assert.equal((await readAs(B.owner, A.client)).length, 0);
  await assert.rejects(add(B.owner, A), denied);
  // Nota da B apontando cliente da A, ou barbearia trocada: recusado.
  await assert.rejects(add(B.owner, B, "x", { client: A.client }), denied);
  await assert.rejects(add(A.owner, A, "x", { tenant: B.t }), denied);
});

await test("cliente final logado e visitante não leem nem escrevem", async () => {
  const c = await user(A.t, "CLIENT", "Cliente Final Teste");
  await pool.query(`update public.clients set user_id = $2 where id = $1`, [A.client, c]);
  assert.equal((await readAs(c, A.client)).length, 0);
  await assert.rejects(add(c, A), denied);
  await assert.rejects(as(null, `select * from public.client_notes`), denied);
});

await test("só o autor edita e exclui; outro da equipe não consegue (sem erro, nada muda)", async () => {
  const n = await add(A.owner, A, "Alérgico a pomada", { tag: "alerta" });
  const upd = await as(A.staff, `update public.client_notes set body = 'Mudado' where id = $1 returning id`, [n.id]);
  assert.equal(upd.rowCount, 0);
  const del = await as(A.staff, `delete from public.client_notes where id = $1 returning id`, [n.id]);
  assert.equal(del.rowCount, 0);
  assert.equal((await one(`select body from public.client_notes where id = $1`, [n.id])).body, "Alérgico a pomada");
  const own = await as(A.owner, `update public.client_notes set body = 'Alérgico a pomada forte' where id = $1 returning body`, [n.id]);
  assert.equal(own.rows[0].body, "Alérgico a pomada forte");
  const gone = await as(A.owner, `delete from public.client_notes where id = $1 returning id`, [n.id]);
  assert.equal(gone.rowCount, 1);
});

await test("na edição, cliente, barbearia, autor e criação não mudam; updated_at avança", async () => {
  const n = await add(A.owner, A);
  const before = await one(`select * from public.client_notes where id = $1`, [n.id]);
  await new Promise((r) => setTimeout(r, 20));
  await as(A.owner, `update public.client_notes set body = 'Novo texto', author_name = 'Outro', author_id = $2, created_at = now() - interval '1 year' where id = $1`, [n.id, A.staff]);
  const after = await one(`select * from public.client_notes where id = $1`, [n.id]);
  assert.equal(after.body, "Novo texto");
  for (const k of ["tenant_id", "client_id", "author_id", "author_name"]) assert.equal(after[k], before[k], k);
  assert.equal(after.created_at.getTime(), before.created_at.getTime());
  assert.ok(after.updated_at > before.updated_at);
});

await test("autor que saiu da equipe: a nota continua legível com o nome dele; ele não edita mais", async () => {
  const n = await add(A.staff, A, "Corta a cada 3 semanas");
  await pool.query(`delete from public.memberships where user_id = $1 and tenant_id = $2`, [A.staff, A.t]);
  const rows = await as(A.owner, `select author_name from public.client_notes where id = $1`, [n.id]);
  assert.equal(rows.rows[0].author_name, "Equipe Teste");
  const upd = await as(A.staff, `update public.client_notes set body = 'x' where id = $1 returning id`, [n.id]);
  assert.equal(upd.rowCount, 0);
  await pool.query(`insert into public.memberships (user_id, tenant_id, role) values ($1, $2, 'UNIT_ADMIN')`, [A.staff, A.t]);
});

await test("texto vazio, só espaços ou acima de 1.000 caracteres e etiqueta fora da lista: recusados", async () => {
  for (const body of ["", "   ", "x".repeat(1001)]) await assert.rejects(add(A.owner, A, body), (e) => e.code === "23514", JSON.stringify(body.slice(0, 5)));
  await assert.rejects(add(A.owner, A, "ok", { tag: "outra" }), (e) => e.code === "23514");
  assert.ok((await add(A.owner, A, "x".repeat(1000))).id);
});

await test("ordem da mais nova para a mais antiga pelo índice da barbearia + cliente", async () => {
  const { rows } = await pool.query(
    `select indexdef from pg_indexes where tablename = 'client_notes' and indexname = 'idx_client_notes_client'`
  );
  assert.match(rows[0].indexdef, /\(tenant_id, client_id, created_at DESC\)/);
});

await test("migration 68 re-executável sem perder notas", async () => {
  const { n } = await one(`select count(*)::int n from public.client_notes where tenant_id = $1`, [A.t]);
  const sql = readFileSync(new URL("../supabase/schema-68-caderno-cliente.sql", import.meta.url), "utf8");
  await pool.query(sql);
  await pool.query(sql);
  assert.equal((await one(`select count(*)::int n from public.client_notes where tenant_id = $1`, [A.t])).n, n);
});

await pool.end();
console.log(`\n${passed} testes ok`);
