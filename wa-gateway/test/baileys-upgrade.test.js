import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  proto,
} from "@whiskeysockets/baileys";

const require = createRequire(import.meta.url);

describe("Baileys upgrade", () => {
  it("installs 7.2.4 or later on the 7.x line", () => {
    const version = require("@whiskeysockets/baileys/package.json").version;
    const [major, minor, patch] = version.split(".").map(Number);
    assert.equal(major, 7);
    assert.ok(minor > 2 || (minor === 2 && patch >= 4), `expected >= 7.2.4, got ${version}`);
  });

  it("keeps the gateway imports and protobuf helper used by auth-state", () => {
    assert.equal(typeof makeWASocket, "function");
    assert.equal(typeof fetchLatestBaileysVersion, "function");
    assert.equal(typeof fetchLatestWaWebVersion, "function");
    assert.equal(typeof DisconnectReason.loggedOut, "number");
    assert.equal(typeof proto.Message.AppStateSyncKeyData.fromObject, "function");
  });

  it("fetches missing sessions by LID instead of putting PN JIDs on the encrypt IQ", () => {
    const src = readFileSync(require.resolve("@whiskeysockets/baileys/lib/Socket/messages-send.js"), "utf8");
    assert.match(src, /getLIDsForPNs/);
    assert.match(src, /wireJids/);
    assert.doesNotMatch(
      src,
      /content: jidsRequiringFetch\.map\(jid => \(\{\s*tag: 'user',\s*attrs: \{ jid \}/,
    );
  });
});
