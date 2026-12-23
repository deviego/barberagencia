import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BufferJSON, proto } from "@whiskeysockets/baileys";
import { makeSupabaseAuthState } from "../auth-state.js";

function memorySupabase(initial = null) {
  let row = initial;
  return {
    from() {
      return {
        select() {
          return {
            eq() {
              return {
                async maybeSingle() {
                  return { data: row, error: null };
                },
              };
            },
          };
        },
        async upsert(next) {
          row = { ...(row || {}), ...next };
          return { error: null };
        },
      };
    },
    snapshot() {
      return row;
    },
  };
}

describe("makeSupabaseAuthState", () => {
  it("persists Baileys 7 key types and revives Buffers", async () => {
    const supabase = memorySupabase();
    const auth = await makeSupabaseAuthState(supabase, "tenant-1");

    const identity = Buffer.from("identity-key-bytes");
    await auth.state.keys.set({
      "lid-mapping": { "5547999999999": "123456789012345@lid" },
      "device-list": { "123456789012345": ["0", "1"] },
      tctoken: { "123456789012345@lid": { token: Buffer.from("tc"), timestamp: "1" } },
      "message-secret": { "msg-1": Buffer.from("secret") },
      session: { "123456789012345.0": identity },
    });

    const saved = supabase.snapshot();
    assert.equal(saved.tenant_id, "tenant-1");
    assert.equal(saved.keys["lid-mapping"]["5547999999999"], "123456789012345@lid");

    const reloaded = await makeSupabaseAuthState(supabase, "tenant-1");
    const sessions = await reloaded.state.keys.get("session", ["123456789012345.0"]);
    assert.ok(Buffer.isBuffer(sessions["123456789012345.0"]) || sessions["123456789012345.0"] instanceof Uint8Array);
    assert.equal(Buffer.from(sessions["123456789012345.0"]).toString(), "identity-key-bytes");

    const lids = await reloaded.state.keys.get("lid-mapping", ["5547999999999"]);
    assert.equal(lids["5547999999999"], "123456789012345@lid");

    const ids = [];
    for await (const id of reloaded.state.keys.listIds("message-secret")) ids.push(id);
    assert.deepEqual(ids, ["msg-1"]);
  });

  it("hydrates app-state-sync-key through the protobuf helper", async () => {
    const keyData = proto.Message.AppStateSyncKeyData.fromObject({
      keyData: Buffer.from("app-state-key"),
      fingerprint: { rawId: 1, currentIndex: 2, deviceIndexes: [0] },
      timestamp: 3,
    });
    const supabase = memorySupabase({
      creds: JSON.parse(JSON.stringify({ registered: false }, BufferJSON.replacer)),
      keys: JSON.parse(JSON.stringify({ "app-state-sync-key": { "key-1": keyData } }, BufferJSON.replacer)),
    });

    const auth = await makeSupabaseAuthState(supabase, "tenant-2");
    const got = await auth.state.keys.get("app-state-sync-key", ["key-1"]);
    assert.ok(got["key-1"]);
    assert.equal(Buffer.from(got["key-1"].keyData).toString(), "app-state-key");
  });

  it("stops writing after dispose so a late persist cannot revive a deleted session", async () => {
    const supabase = memorySupabase();
    const auth = await makeSupabaseAuthState(supabase, "tenant-3");
    await auth.saveCreds();
    assert.ok(supabase.snapshot());
    auth.dispose();
    await auth.state.keys.set({ session: { "x.0": Buffer.from("late") } });
    assert.equal(supabase.snapshot().keys?.session?.["x.0"], undefined);
  });
});
