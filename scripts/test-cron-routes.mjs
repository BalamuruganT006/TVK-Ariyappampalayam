import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const port = Number(process.env.TEST_PORT ?? 3106);
const origin = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, [nextBin, "start", "-p", String(port)], {
  cwd: process.cwd(),
  env: { ...process.env, CRON_SECRET: "" },
  stdio: ["ignore", "pipe", "pipe"],
});

let output = "";
server.stdout.on("data", (chunk) => {
  output += chunk;
});
server.stderr.on("data", (chunk) => {
  output += chunk;
});

function stopServer() {
  if (process.platform === "win32") {
    try {
      execFileSync("taskkill", ["/PID", String(server.pid), "/T", "/F"], {
        stdio: "ignore",
      });
    } catch {}
    return;
  }
  server.kill("SIGTERM");
}

async function waitForServer() {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    if (server.exitCode !== null) {
      throw new Error(`Server exited before startup:\n${output}`);
    }
    try {
      const response = await fetch(`${origin}/ta`, { redirect: "manual" });
      if (response.ok) return;
    } catch {}
    await delay(200);
  }
  throw new Error(`Server did not start:\n${output}`);
}

try {
  await waitForServer();

  const root = await fetch(`${origin}/`, { redirect: "manual" });
  assert.equal(root.status, 307);
  assert.match(root.headers.get("location") ?? "", /^\/ta/);

  for (const path of ["/api/cron/escalations", "/api/cron/archive"]) {
    const response = await fetch(`${origin}${path}`, { redirect: "manual" });
    assert.notEqual(response.status, 307, `${path} was locale-redirected`);
    assert.notEqual(response.status, 404, `${path} did not reach its handler`);
    assert.equal(response.status, 503, `${path} returned an unexpected status`);
    const body = await response.json();
    assert.equal(body.ok, false);
    assert.match(body.error, /CRON_SECRET/);
  }

  console.log("PASS: cron routes bypass locale redirect and reach their handlers");
} catch (error) {
  console.error(`FAIL: ${error.message}`);
  if (output) console.error(output);
  process.exitCode = 1;
} finally {
  stopServer();
}
