// Testes de banco da schema-67 (#214): plano fixo com frequência de 1 a 4 semanas.
// SÓ em Supabase LOCAL descartável (loopback), com o ci-order aplicado. Dados fictícios.
// Cada execução cria barbearias novas com sufixo aleatório e não apaga nada.
// Uso: DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:<porta>/postgres node scripts/test-fixed-frequency-db.mjs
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
const START_MIN = 600; // 10:00

/** Hoje em São Paulo (YYYY-MM-DD) e a próxima data (a partir de amanhã) que cai no dia da semana. */
const todaySP = (await one(`select (timezone('America/Sao_Paulo', now()))::date::text d`)).d;
function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function nextWeekday(weekday) {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(todaySP, i);
    if (new Date(`${d}T12:00:00Z`).getUTCDay() === weekday) return d;
  }
}
const TUESDAY = 2;

async function shop(label, cuts = 3) {
  const t = (await one(
    `insert into public.tenants (name, subdomain, saas_plan, kind) values ($1, $2, 'essencial', 'BARBERSHOP') returning id`,
    [`Barbearia ${label} Teste`, `ff-${label}-${RUN}`]
  )).id;
  const svc = (await one(`insert into public.services (tenant_id, name, duration_min, price_brl) values ($1, 'Corte Teste', 30, 40) returning id`, [t])).id;
  const barber = (await one(`insert into public.barbers (tenant_id, name) values ($1, 'Barbeiro Teste') returning id`, [t])).id;
  const plan = (await one(
    `insert into public.combo_plans (tenant_id, name, cuts, price_brl, booking_mode, service_id) values ($1, 'Plano Fixo Teste', $2, 100, 'FIXED', $3) returning id`,
    [t, cuts, svc]
  )).id;
  const admin = await user(t, "UNIT_ADMIN");
  return { t, svc, barber, plan, admin };
}
async function user(t, role) {
  const uid = randomUUID();
  await pool.query(
    `insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data)
     values ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '', now(), now(), now(), '{"provider":"email"}', '{}')`,
    [uid, `ff-${RUN}-${randomBytes(3).toString("hex")}@example.test`]
  );
  await pool.query(`insert into public.memberships (user_id, tenant_id, role) values ($1, $2, $3)`, [uid, t, role]);
  return uid;
}
const client = async (s) => (await one(`insert into public.clients (tenant_id, name) values ($1, 'Cliente Teste') returning id`, [s.t])).id;

async function asUser(uid, sql, params) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    await c.query("set local role authenticated");
    await c.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: uid, role: "authenticated" })]);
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
const activate = (s, cid, every, anchor, weekday = TUESDAY, startMin = START_MIN) =>
  asUser(s.admin, `select public.activate_fixed_plan($1, $2, $3, $4, $5, null, $6, $7)`, [cid, s.plan, weekday, startMin, s.barber, every, anchor]);
const activateOld = (s, cid, weekday = TUESDAY) =>
  asUser(s.admin, `select public.activate_fixed_plan($1, $2, $3, $4, $5, null)`, [cid, s.plan, weekday, START_MIN, s.barber]);

/** Datas locais (YYYY-MM-DD) das reservas fixas ativas futuras, em ordem. */
const activeDates = async (cid) =>
  (await pool.query(
    `select (timezone('America/Sao_Paulo', start_at))::date::text d from public.appointments
      where client_id = $1 and consumed_from_plan and start_at > now() and status <> 'CANCELLED'
      order by start_at`,
    [cid]
  )).rows.map((r) => r.d);
const gaps = (dates) => dates.slice(1).map((d, i) => (new Date(`${d}T12:00:00Z`) - new Date(`${dates[i]}T12:00:00Z`)) / 86400000);
const sub = (cid) => one(`select fixed_every_weeks, fixed_anchor_date::text anchor from public.client_subscriptions where client_id = $1`, [cid]);

// ---- Frequências ------------------------------------------------------------------------------
const anchor = nextWeekday(TUESDAY);

await test("a cada 2 semanas a partir da âncora: âncora, +14, +28 (nenhuma nas semanas de folga)", async () => {
  const s = await shop("w2");
  const cid = await client(s);
  await activate(s, cid, 2, anchor);
  const d = await activeDates(cid);
  assert.deepEqual(d, [anchor, addDays(anchor, 14), addDays(anchor, 28)]);
  assert.ok(!d.includes(addDays(anchor, 7)) && !d.includes(addDays(anchor, 21)));
  assert.deepEqual(await sub(cid), { fixed_every_weeks: 2, anchor });
});

await test("a cada 3 e a cada 4 semanas: 21 e 28 dias entre as reservas", async () => {
  for (const [n, gap] of [[3, 21], [4, 28]]) {
    const s = await shop(`w${n}`);
    const cid = await client(s);
    await activate(s, cid, n, anchor);
    const d = await activeDates(cid);
    assert.equal(d[0], anchor, `n=${n}`);
    assert.deepEqual(gaps(d), [gap, gap], `n=${n}`);
  }
});

await test("toda semana (1): 7 dias entre as reservas, como hoje", async () => {
  const s = await shop("w1");
  const cid = await client(s);
  await activate(s, cid, 1, null);
  assert.deepEqual(gaps(await activeDates(cid)), [7, 7]);
});

await test("sem âncora: grava a próxima ocorrência do dia/hora como âncora", async () => {
  const s = await shop("noanchor");
  const cid = await client(s);
  await activate(s, cid, 2, null);
  const { anchor: saved } = await sub(cid);
  assert.equal(new Date(`${saved}T12:00:00Z`).getUTCDay(), TUESDAY);
  assert.equal((await activeDates(cid))[0], saved);
});

await test("chamada antiga (6 parâmetros) segue funcionando: toda semana, reservas semanais", async () => {
  const s = await shop("old");
  const cid = await client(s);
  await activateOld(s, cid);
  assert.equal((await sub(cid)).fixed_every_weeks, 1);
  assert.deepEqual(gaps(await activeDates(cid)), [7, 7]);
});

// ---- Validações --------------------------------------------------------------------------------
await test("frequência fora de 1–4, âncora em outro dia ou no passado: recusado e nada muda", async () => {
  const s = await shop("val");
  const cid = await client(s);
  for (const n of [0, 5, null]) {
    await assert.rejects(activate(s, cid, n, anchor), /FIXED_EVERY_WEEKS_INVALID/, String(n));
  }
  await assert.rejects(activate(s, cid, 2, addDays(anchor, 1)), /FIXED_ANCHOR_WEEKDAY/);
  await assert.rejects(activate(s, cid, 2, addDays(anchor, -14)), /FIXED_ANCHOR_PAST/);
  assert.equal(await sub(cid), undefined);
  assert.deepEqual(await activeDates(cid), []);
});

await test("coluna recusa frequência fora de 1–4 mesmo gravada direto", async () => {
  const s = await shop("chk");
  const cid = await client(s);
  await activate(s, cid, 2, anchor);
  await assert.rejects(pool.query(`update public.client_subscriptions set fixed_every_weeks = 6 where client_id = $1`, [cid]), (e) => e.code === "23514");
});

// ---- Mudança de frequência ----------------------------------------------------------------------
await test("mudar de toda semana para a cada 2: futuras que não batem canceladas, novas geradas; atendida e debitada intactas", async () => {
  const s = await shop("chg", 4);
  const cid = await client(s);
  await activate(s, cid, 1, anchor);
  const before = await activeDates(cid);
  assert.deepEqual(gaps(before), [7, 7, 7]);
  // Uma já em atendimento e uma debitada: não podem mudar.
  const started = (await one(
    `update public.appointments set service_started_at = now() where id = (
       select id from public.appointments where client_id = $1 and consumed_from_plan and status <> 'CANCELLED' order by start_at limit 1)
     returning id, status`, [cid])).id;
  const debited = (await one(
    `update public.appointments set status = 'CANCELLED', plan_debited = true where id = (
       select id from public.appointments where client_id = $1 and consumed_from_plan and status <> 'CANCELLED' order by start_at desc limit 1)
     returning id`, [cid])).id;
  await activate(s, cid, 2, anchor);
  const st = await one(`select status, service_started_at is not null started from public.appointments where id = $1`, [started]);
  assert.deepEqual(st, { status: "CONFIRMED", started: true });
  assert.deepEqual(await one(`select status, plan_debited from public.appointments where id = $1`, [debited]), { status: "CANCELLED", plan_debited: true });
  const after = await activeDates(cid);
  // Toda reserva ativa futura cai na cadência de 14 dias a partir da âncora.
  for (const d of after) {
    const diff = (new Date(`${d}T12:00:00Z`) - new Date(`${anchor}T12:00:00Z`)) / 86400000;
    assert.equal(diff % 14, 0, d);
  }
});

await test("re-salvar o mesmo horário sem âncora não muda a cadência nem recria reservas", async () => {
  const s = await shop("resave");
  const cid = await client(s);
  await activate(s, cid, 2, anchor);
  const ids = (await pool.query(`select id from public.appointments where client_id = $1 and status <> 'CANCELLED' order by start_at`, [cid])).rows.map((r) => r.id);
  await activate(s, cid, 2, null);
  assert.equal((await sub(cid)).anchor, anchor);
  const again = (await pool.query(`select id from public.appointments where client_id = $1 and status <> 'CANCELLED' order by start_at`, [cid])).rows.map((r) => r.id);
  assert.deepEqual(again, ids);
});

await test("plano semanal de antes da 67 (sem âncora) re-salvo igual: ganha âncora e as reservas ficam (mesmos ids)", async () => {
  const s = await shop("legacy");
  const cid = await client(s);
  await activate(s, cid, 1, null);
  await pool.query(`update public.client_subscriptions set fixed_anchor_date = null where client_id = $1`, [cid]);
  const ids = (await pool.query(`select id from public.appointments where client_id = $1 and status <> 'CANCELLED' order by start_at`, [cid])).rows.map((r) => r.id);
  await activate(s, cid, 1, null);
  assert.equal((await sub(cid)).anchor, anchor);
  const again = (await pool.query(`select id from public.appointments where client_id = $1 and status <> 'CANCELLED' order by start_at`, [cid])).rows.map((r) => r.id);
  assert.deepEqual(again, ids);
});

// ---- Débito, conflito e reposição na cadência ---------------------------------------------------
await test("débito (Remover um corte) a cada 2 semanas: a data debitada não volta e a nova cai na cadência", async () => {
  const s = await shop("debit");
  const cid = await client(s);
  await activate(s, cid, 2, anchor);
  const last = (await one(
    `select id, (timezone('America/Sao_Paulo', start_at))::date::text d from public.appointments
      where client_id = $1 and consumed_from_plan and status <> 'CANCELLED' order by start_at desc limit 1`, [cid]));
  await asUser(s.admin, `update public.appointments set status = 'CANCELLED', plan_debited = true where id = $1`, [last.id]);
  await asUser(s.admin, `select public.ensure_fixed_reservations($1)`, [cid]);
  const d = await activeDates(cid);
  assert.ok(!d.includes(last.d));
  for (const x of d) assert.equal(((new Date(`${x}T12:00:00Z`) - new Date(`${anchor}T12:00:00Z`)) / 86400000) % 14, 0, x);
});

await test("conflito na semana de atendimento: pula para a próxima da cadência (não para a semana de folga)", async () => {
  const s = await shop("conflict");
  const other = await client(s);
  const cid = await client(s);
  // Outro cliente já ocupa o barbeiro na 2ª data da cadência.
  await pool.query(
    `insert into public.appointments (tenant_id, client_id, barber_id, start_at, status)
     values ($1, $2, $3, timezone('America/Sao_Paulo', ($4::date + interval '10 hours')), 'CONFIRMED')`,
    [s.t, other, s.barber, addDays(anchor, 14)]
  );
  await activate(s, cid, 2, anchor);
  assert.deepEqual(await activeDates(cid), [anchor, addDays(anchor, 28), addDays(anchor, 42)]);
});

await test("reposição (Repor) a cada 2 semanas cai 14 dias depois da última", async () => {
  const s = await shop("makeup");
  const cid = await client(s);
  await activate(s, cid, 2, anchor);
  const before = await activeDates(cid);
  await asUser(s.admin, `select public.add_fixed_makeup($1)`, [cid]);
  const after = await activeDates(cid);
  assert.equal(after.at(-1), addDays(before.at(-1), 14));
});

// ---- Barbearia ----------------------------------------------------------------------------------
await test("admin de outra barbearia não ativa nem muda; barbeiro de outra barbearia recusado", async () => {
  const s = await shop("ta");
  const o = await shop("tb");
  const cid = await client(s);
  await assert.rejects(asUser(o.admin, `select public.activate_fixed_plan($1, $2, 2, 600, $3, null, 2, $4)`, [cid, s.plan, s.barber, anchor]), /forbidden/);
  await assert.rejects(asUser(s.admin, `select public.activate_fixed_plan($1, $2, 2, 600, $3, null, 2, $4)`, [cid, s.plan, o.barber, anchor]), /barbeiro inválido/);
});

await test("migration 67 re-executável sem mudar planos nem reservas", async () => {
  const s = await shop("rerun");
  const cid = await client(s);
  await activate(s, cid, 3, anchor);
  const before = [await sub(cid), await activeDates(cid)];
  const sql = readFileSync(new URL("../supabase/schema-67-plano-fixo-frequencia.sql", import.meta.url), "utf8");
  await pool.query(sql);
  await pool.query(sql);
  assert.deepEqual([await sub(cid), await activeDates(cid)], before);
});

await pool.end();
console.log(`\n${passed} testes ok`);
