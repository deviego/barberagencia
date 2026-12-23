import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 18080 + Math.floor(Math.random() * 1000);
const TOKEN = "test-wa-token";
const base = `http://127.0.0.1:${PORT}`;

let child;

async function waitForHealth(timeoutMs = 15_000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${base}/health`);
      if (res.ok) return res;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("gateway did not become healthy");
}

describe("gateway HTTP API", () => {
  before(async () => {
    child = spawn(process.execPath, ["index.js"], {
      cwd: root,
      env: {
        ...process.env,
        PORT: String(PORT),
        WA_SERVICE_TOKEN: TOKEN,
        SUPABASE_URL: "https://example.supabase.co",
        SUPABASE_SERVICE_ROLE_KEY: "test-service-role-key",
        LOG_LEVEL: "silent",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", () => {});
    child.stderr.on("data", () => {});
    await waitForHealth();
  });

  after(async () => {
    if (!child || child.killed) return;
    child.kill("SIGTERM");
    await Promise.race([once(child, "exit"), new Promise((r) => setTimeout(r, 2000))]);
    if (!child.killed) child.kill("SIGKILL");
  });

  it("starts and reports the new build on /health", async () => {
    const res = await fetch(`${base}/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.build, "baileys-7-lid-v1");
  });

  it("rejects unauthenticated session calls", async () => {
    const res = await fetch(`${base}/sessions/tenant-1/status`);
    assert.equal(res.status, 401);
  });

  it("keeps /send validation compatible with the Next.js app", async () => {
    const missing = await fetch(`${base}/sessions/tenant-1/send`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-wa-token": TOKEN },
      body: JSON.stringify({}),
    });
    assert.equal(missing.status, 400);
    assert.deepEqual(await missing.json(), { error: "phone/message obrigatórios" });
  });

  it("keeps connect, pair, status, check and logout routes authenticated", async () => {
    const headers = { "x-wa-token": TOKEN, "content-type": "application/json" };
    const status = await fetch(`${base}/sessions/tenant-1/status`, { headers });
    assert.equal(status.status, 200);
    const statusBody = await status.json();
    assert.equal(typeof statusBody.status, "string");

    const pair = await fetch(`${base}/sessions/tenant-1/pair`, {
      method: "POST",
      headers,
      body: JSON.stringify({}),
    });
    assert.equal(pair.status, 400);

    const check = await fetch(`${base}/sessions/tenant-1/check`, { headers });
    assert.equal(check.status, 400);

    const logout = await fetch(`${base}/sessions/tenant-1/logout`, { method: "POST", headers });
    assert.equal(logout.status, 200);
    const logoutBody = await logout.json();
    assert.equal(logoutBody.ok, true);
  });
});
