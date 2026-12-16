import assert from "node:assert/strict";
import test from "node:test";
import { whatsappChatUrl } from "./phone.ts";

test("whatsappChatUrl abre o chat com DDI 55 e sem mensagem", () => {
  const url = "https://wa.me/5521987650001";
  for (const raw of [
    "21987650001",
    "(21) 98765-0001",
    "+55 (21) 98765-0001",
    "5521987650001",
    "021987650001",
    "21 9 8765 0001",
    " (21)98765.0001 ",
  ]) {
    assert.equal(whatsappChatUrl(raw), url, raw);
  }
  assert.equal(whatsappChatUrl("(11) 3333-4444"), "https://wa.me/551133334444");
  assert.equal(whatsappChatUrl("+55 11 3333-4444"), "https://wa.me/551133334444");
  // DDD 55 (RS) não é tratado como país duas vezes.
  assert.equal(whatsappChatUrl("(55) 99999-1234"), "https://wa.me/5555999991234");
  assert.equal(whatsappChatUrl("(21) 98765-0001")?.includes("?"), false);
});

test("whatsappChatUrl recusa telefone vazio ou inválido", () => {
  for (const raw of [
    "",
    "   ",
    "abc",
    "123",
    "98765-0001",
    "(21) 8765-000",
    "(21) 88765-0001",
    "+1 415 555 0000",
    null,
    undefined,
    21987650001,
  ]) {
    assert.equal(whatsappChatUrl(raw), null, String(raw));
  }
});
