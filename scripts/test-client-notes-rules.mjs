// Testes sem banco das regras do caderno do cliente (#216): validação do texto, etiquetas e textos.
// Roda com: node scripts/test-client-notes-rules.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { clientNoteBodyError, CLIENT_NOTE_TAGS, CLIENT_NOTE_MESSAGES: MSG } = await import("../src/features/client-notes/types.ts");

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`ok - ${name}`); };

test("texto: vazio ou só espaços pede a anotação; acima de 1.000 bloqueia", () => {
  for (const v of ["", "   ", "\n\t", undefined, null, 3]) assert.equal(clientNoteBodyError(v), MSG.emptyBody, String(v));
  assert.equal(clientNoteBodyError("x".repeat(1001)), MSG.tooLong);
  assert.equal(clientNoteBodyError("x".repeat(1000)), null);
  assert.equal(clientNoteBodyError("Gosta de degradê baixo"), null);
});
test("etiquetas: as 5 da story, na ordem, iguais às do banco", () => {
  assert.deepEqual(CLIENT_NOTE_TAGS.map((t) => t.label), ["⭐ Preferência", "✂️ Estilo", "⚠️ Alerta", "🎂 Data", "💬 Conversa"]);
  const sql = readFileSync(new URL("../supabase/schema-68-caderno-cliente.sql", import.meta.url), "utf8");
  for (const t of CLIENT_NOTE_TAGS) assert.match(sql, new RegExp(`'${t.value}'`), t.value);
});
test("ações: sessão do painel (sem service role) e sem texto da nota em log", () => {
  const src = readFileSync(new URL("../src/features/client-notes/actions.ts", import.meta.url), "utf8");
  assert.doesNotMatch(src, /createSupabaseAdminClient|service_role/);
  for (const m of src.matchAll(/console\.(error|warn|log|info)\(([^;]*)\);/g)) assert.doesNotMatch(m[2], /body|input|parsed|note\b/i, m[0]);
  // O autor nunca vai no que é gravado: insert e update só levam barbearia, cliente e campos da nota.
  const writes = [...src.matchAll(/\.(insert|update)\(([^)]*)\)/g)].map((m) => m[2]);
  assert.ok(writes.length >= 2, "insert e update encontrados");
  for (const w of writes) assert.doesNotMatch(w, /author/, w);
  assert.match(src, /type Row = \{/, "o tipo Row lê author_id/author_name do banco (só leitura)");
});
console.log(`\n${passed} testes ok`);
