import assert from "node:assert/strict";
import test from "node:test";
import { applyFilaOp } from "./optimistic.ts";

const waiting = {
  id: "q1",
  status: "WAITING" as const,
  barberId: "b1",
  barber: "Diego",
};

test("chamar inicia e troca o barbeiro escolhido", () => {
  const [next] = applyFilaOp([waiting], {
    type: "start",
    id: "q1",
    barberId: "b2",
    barberName: "Ana",
  });
  assert.equal(next.status, "IN_SERVICE");
  assert.equal(next.barberId, "b2");
  assert.equal(next.barber, "Ana");
});

test("chamar sem barbeiro mantém o que já estava na senha", () => {
  const [next] = applyFilaOp([waiting], {
    type: "start",
    id: "q1",
    barberId: null,
    barberName: null,
  });
  assert.equal(next.status, "IN_SERVICE");
  assert.equal(next.barber, "Diego");
});

test("salvar barbeiro e concluir ou remover a senha", () => {
  const saved = applyFilaOp([waiting], { type: "barber", id: "q1", barberId: null, barberName: null });
  assert.equal(saved[0].barberId, null);
  assert.equal(saved[0].status, "WAITING");
  assert.equal(applyFilaOp([waiting], { type: "finish", id: "q1" }).length, 0);
  assert.equal(applyFilaOp([waiting, { ...waiting, id: "q2" }], { type: "remove", id: "q1" }).map((item) => item.id).join(), "q2");
});
