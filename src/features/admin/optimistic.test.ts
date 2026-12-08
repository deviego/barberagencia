import assert from "node:assert/strict";
import test from "node:test";
import { applyAgendaOp, applyComandaOp, applyRowPatch } from "./optimistic.ts";

const comanda = {
  id: "a1",
  status: "CONFIRMED",
  service_started_at: null as string | null,
  service_ended_at: null as string | null,
  payment_method: null as string | null,
  appointment_items: [
    { id: "i1", kind: "service", name: "Corte", price_brl: 40, qty: 1, covered_by_plan: false, duration_min: 30 },
  ],
};

test("iniciar atendimento marca o cronômetro sem mexer nas outras comandas", () => {
  const next = applyComandaOp(
    [comanda, { ...comanda, id: "a2" }],
    { type: "start", id: "a1", at: "2026-12-08T15:00:00.000Z" }
  );
  assert.equal(next[0].service_started_at, "2026-12-08T15:00:00.000Z");
  assert.equal(next[0].status, "CONFIRMED");
  assert.equal(next[1].service_started_at, null);
});

test("fechar comanda manda para atendido com a forma de pagamento", () => {
  const [done] = applyComandaOp([comanda], { type: "finish", id: "a1", at: "2026-12-08T16:00:00.000Z", method: "PIX" });
  assert.equal(done.status, "DONE");
  assert.equal(done.payment_method, "PIX");
  assert.equal(done.service_ended_at, "2026-12-08T16:00:00.000Z");
});

test("adicionar e remover item da comanda", () => {
  const added = applyComandaOp([comanda], {
    type: "add",
    appointmentId: "a1",
    item: { id: "opt-1", kind: "product", name: "Pomada", price_brl: 25, qty: 1, covered_by_plan: false, duration_min: 0 },
  });
  assert.equal(added[0].appointment_items?.length, 2);
  const removed = applyComandaOp(added, { type: "remove", itemId: "i1" });
  assert.deepEqual(removed[0].appointment_items?.map((item) => item.id), ["opt-1"]);
});

test("agenda: presença, falta e cancelamento", () => {
  const base = [{ id: "a1", status: "CONFIRMED", no_show: false }];
  assert.equal(applyAgendaOp(base, { type: "done", id: "a1" })[0].status, "DONE");
  const missed = applyAgendaOp(base, { type: "noshow", id: "a1" })[0];
  assert.equal(missed.status, "EXPIRED");
  assert.equal(missed.no_show, true);
  assert.equal(applyAgendaOp(base, { type: "cancel", id: "a1" })[0].status, "CANCELLED");
});

test("salvar linha do cadastro atualiza ou inclui no topo", () => {
  const rows = [{ id: "s1", name: "Corte", price_brl: 40, active: true }];
  const edited = applyRowPatch(rows, { id: "s1", patch: { name: "Corte navalhado", price_brl: 50 } });
  assert.equal(edited[0].name, "Corte navalhado");
  assert.equal(edited[0].price_brl, 50);
  const created = applyRowPatch(rows, { id: null, patch: { name: "Barba", active: true } });
  assert.equal(created[0].id, "opt-new");
  assert.equal(created[1].id, "s1");
});
