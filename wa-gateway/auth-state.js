import { initAuthCreds, BufferJSON, proto } from "@whiskeysockets/baileys";

/**
 * Auth state do Baileys persistido no Supabase (tabela wa_sessions).
 * Guarda `creds` e o mapa de `keys` como JSON (com BufferJSON p/ os Buffers).
 * Sobrevive a restart/sono do host — não depende de disco.
 *
 * O store é genérico (tipo + id), então aceita as chaves novas do Baileys 7
 * (`lid-mapping`, `device-list`, `tctoken`, `message-secret`) sem tabela extra.
 */
export async function makeSupabaseAuthState(supabase, tenantId) {
  const { data } = await supabase
    .from("wa_sessions")
    .select("creds, keys")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  const revive = (v) => (v ? JSON.parse(JSON.stringify(v), BufferJSON.reviver) : null);
  const creds = revive(data?.creds) || initAuthCreds();
  const keys = revive(data?.keys) || {};

  // Depois de descartada (logout, "Recomeçar do zero", sessão inválida), esta instância não grava
  // mais nada: uma persistência atrasada do socket antigo não pode recriar as credenciais apagadas.
  let disposed = false;

  async function persist() {
    if (disposed) return;
    // NUNCA deixa rejeitar: é usado como handler de evento (creds.update) e em keys.set.
    // No Node 22 uma promise rejeitada não tratada DERRUBA o processo — um hiccup de rede
    // com o Supabase durante o churn de sessão viraria queda do gateway inteiro.
    try {
      // O builder do supabase-js não lança em erro do banco: o erro vem em { error }.
      const { error } = await supabase.from("wa_sessions").upsert({
        tenant_id: tenantId,
        creds: JSON.parse(JSON.stringify(creds, BufferJSON.replacer)),
        keys: JSON.parse(JSON.stringify(keys, BufferJSON.replacer)),
        updated_at: new Date().toISOString(),
      });
      if (error) console.error("[wa] persist falhou", tenantId, error.message);
    } catch (e) {
      console.error("[wa] persist falhou", tenantId, e?.message);
    }
  }

  const state = {
    creds,
    keys: {
      get: async (type, ids) => {
        const cat = keys[type] || {};
        const out = {};
        for (const id of ids) {
          let val = cat[id];
          if (type === "app-state-sync-key" && val) {
            val = proto.Message.AppStateSyncKeyData.fromObject(val);
          }
          if (val !== undefined && val !== null) out[id] = val;
        }
        return out;
      },
      set: async (data) => {
        for (const type of Object.keys(data)) {
          keys[type] = keys[type] || {};
          for (const id of Object.keys(data[type])) {
            const val = data[type][id];
            if (val) keys[type][id] = val;
            else delete keys[type][id];
          }
        }
        await persist();
      },
      // Baileys 7.2 usa listIds para achar message-secret de chats limpos/apagados.
      listIds: async function* (type) {
        for (const id of Object.keys(keys[type] || {})) yield id;
      },
    },
  };

  return { state, saveCreds: persist, dispose: () => { disposed = true; } };
}
