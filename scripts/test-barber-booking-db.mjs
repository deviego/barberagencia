// Testes de banco da schema-69 (#262): "Atende agendamento" por barbeiro na regra de acesso do
// cliente em appointments. SÓ em Supabase LOCAL descartável (loopback), com o ci-order aplicado.
// Dados fictícios. Cada execução cria barbearias novas com sufixo aleatório e não apaga nada.
// Uso: DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:<porta>/postgres node scripts/test-barber-booking-db.mjs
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
const denied = (e) => e.code === "42501";

async function user(t, role) {
  const uid = randomUUID();
  await pool.query(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '', now(), now(), now(), '{"provider":"email"}', '{}')`,
    [uid, `bb-${RUN}-${randomBytes(3).toString("hex")}@example.test`]
  );
  await pool.query(`insert into public.profiles (id, full_name) values ($1, 'Pessoa Teste') on conflict (id) do nothing`, [uid]);
  await pool.query(`insert into public.memberships (user_id, tenant_id, role) values ($1, $2, $3)`, [uid, t, role]);
  return uid;
}
async function shop(label) {
  const t = (await one(
    `insert into public.tenants (name, subdomain, saas_plan, kind) values ($1, $2, 'essencial', 'BARBERSHOP') returning id`,
    [`Barbearia ${label} Teste`, `bb-${label}-${RUN}`]
  )).id;
  const barber = async (extra = "") =>
    (await one(`insert into public.barbers (tenant_id, name${extra ? ", " + extra.split("=")[0] : ""}) values ($1, 'Barbeiro Teste'${extra ? ", " + extra.split("=")[1] : ""}) returning id`, [t])).id;
  const owner = await user(t, "UNIT_ADMIN");
  const cu = await user(t, "CLIENT");
  const client = (await one(`insert into public.clients (tenant_id, name, user_id) values ($1, 'Cliente Teste', $2) returning id`, [t, cu])).id;
  return {
    t, owner, cu, client,
    on: await barber(),
    off: await barber("accepts_booking=false"),
    inactive: await barber("active=false"),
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
  }
  finally {
    c.release();
  }
}
let day = 10;
const when = () => new Date(Date.UTC(2030, 0, day++, 13)).toISOString();
const book = (uid, s, barberId, extra = {}) =>
  as(
    uid,
    `insert into public.appointments (tenant_id, client_id, barber_id, start_at, status) values ($1, $2, $3, $4, 'REQUESTED') returning id`,
    [extra.tenant ?? s.t, s.client, barberId, when()]
  ).then((r) => r.rows[0].id);

const A = await shop("a");
const B = await shop("b");

await test("coluna nova: padrão true (barbeiros atuais e novos seguem atendendo)", async () => {
  const { accepts_booking, column_default, is_nullable } = await one(
    `select (select accepts_booking from public.barbers where id = $1) accepts_booking, c.column_default, c.is_nullable
       from information_schema.columns c where c.table_schema = 'public' and c.table_name = 'barbers' and c.column_name = 'accepts_booking'`,
    [A.on]
  );
  assert.deepEqual({ accepts_booking, column_default, is_nullable }, { accepts_booking: true, column_default: "true", is_nullable: "NO" });
});

await test("cliente marca com barbeiro que atende e sem preferência de barbeiro", async () => {
  assert.ok(await book(A.cu, A, A.on));
  assert.ok(await book(A.cu, A, null));
});

await test("cliente NÃO marca com barbeiro desligado, inativo ou de outra barbearia", async () => {
  await assert.rejects(book(A.cu, A, A.off), denied);
  await assert.rejects(book(A.cu, A, A.inactive), denied);
  await assert.rejects(book(A.cu, A, B.on), denied);
});

await test("agendamento já marcado: com o barbeiro desligado depois, o cliente ainda cancela e remarca", async () => {
  const id = await book(A.cu, A, A.on);
  await pool.query(`update public.barbers set accepts_booking = false where id = $1`, [A.on]);
  try {
    const r1 = await as(A.cu, `update public.appointments set start_at = $2 where id = $1 returning id`, [id, when()]);
    assert.equal(r1.rowCount, 1);
    const r2 = await as(A.cu, `update public.appointments set status = 'CANCELLED' where id = $1 returning id`, [id]);
    assert.equal(r2.rowCount, 1);
  } finally {
    await pool.query(`update public.barbers set accepts_booking = true where id = $1`, [A.on]);
  }
});

await test("cliente troca de barbeiro: para desligado/outra barbearia recusa; para quem atende passa", async () => {
  const id = await book(A.cu, A, null);
  await assert.rejects(as(A.cu, `update public.appointments set barber_id = $2 where id = $1`, [id, A.off]), denied);
  await assert.rejects(as(A.cu, `update public.appointments set barber_id = $2 where id = $1`, [id, B.on]), denied);
  const ok = await as(A.cu, `update public.appointments set barber_id = $2 where id = $1 returning barber_id`, [id, A.on]);
  assert.equal(ok.rows[0].barber_id, A.on);
});

await test("agenda do dono continua livre: admin marca e troca para barbeiro desligado", async () => {
  const id = (await as(
    A.owner,
    `insert into public.appointments (tenant_id, client_id, barber_id, start_at, status) values ($1, $2, $3, $4, 'CONFIRMED') returning id`,
    [A.t, A.client, A.off, when()]
  )).rows[0].id;
  assert.ok(id);
  const r = await as(A.owner, `update public.appointments set barber_id = $2 where id = $1 returning id`, [id, A.off]);
  assert.equal(r.rowCount, 1);
});

await test("outra barbearia e cliente de outra barbearia: nada muda (regras anteriores seguem)", async () => {
  await assert.rejects(book(B.cu, A, A.on), denied);
  await assert.rejects(book(A.cu, A, A.on, { tenant: B.t }), denied);
});

await test("funções novas: security definer, sem execute para anon", async () => {
  for (const sig of ["public.barber_accepts(uuid, uuid, text)", "public._appointment_barber(uuid)"]) {
    const { anon, sec } = await one(
      `select has_function_privilege('anon', $1, 'execute') anon, (select prosecdef from pg_proc where oid = $1::regprocedure) sec`,
      [sig]
    );
    assert.deepEqual({ anon, sec }, { anon: false, sec: true }, sig);
  }
});

await test("barber_accepts: booking e queue por coluna; tipo desconhecido recusa; inativo e outra barbearia recusam", async () => {
  const q = (b, t, k) => one(`select public.barber_accepts($1, $2, $3) ok`, [b, t, k]).then((r) => r.ok);
  await pool.query(`update public.barbers set accepts_queue = false where id = $1`, [A.on]);
  try {
    assert.equal(await q(A.on, A.t, "booking"), true);
    assert.equal(await q(A.on, A.t, "queue"), false);
    assert.equal(await q(A.off, A.t, "booking"), false);
    assert.equal(await q(A.off, A.t, "queue"), true);
    assert.equal(await q(A.on, A.t, "plan"), false);
    assert.equal(await q(A.inactive, A.t, "queue"), false);
    assert.equal(await q(A.on, B.t, "booking"), false);
    assert.equal(await q(null, A.t, "booking"), true);
    assert.equal(await q(null, A.t, "outro"), false);
  } finally {
    await pool.query(`update public.barbers set accepts_queue = true where id = $1`, [A.on]);
  }
});

await test("migration 69 re-executável sem mudar barbeiros", async () => {
  const sql = readFileSync(new URL("../supabase/schema-69-barbeiro-atende-agendamento.sql", import.meta.url), "utf8");
  await pool.query(sql);
  await pool.query(sql);
  assert.equal((await one(`select accepts_booking from public.barbers where id = $1`, [A.off])).accepts_booking, false);
  await assert.rejects(book(A.cu, A, A.off), denied);
});

await pool.end();
console.log(`\n${passed} testes ok`);
