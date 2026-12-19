import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = ts.transpileModule(readFileSync("lib/auth.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function harness({ configured = true, serviceKey = true, limits = ["allowed", "allowed"], authError = null } = {}) {
  let passwordChecks = 0;
  const client = {
    auth: {
      async signInWithPassword() { passwordChecks++; return { error: authError }; },
      async getUser() { return { data: { user: { id: "staff-id", email: "staff@example.test" } } }; },
    },
    from() {
      return { select() { return this; }, eq() { return this; }, async single() {
        return { data: { id: "staff-id", role: "ward_admin", active: true, ward_id: "ward-id" } };
      } };
    },
  };
  const mocks = {
    "server-only": {},
    "@supabase/supabase-js": { createClient: () => ({ from: () => ({ update: () => ({ eq: async () => ({}) }) }) }) },
    "@/lib/config": {
      hasServerSupabase: () => configured, hasServiceRole: () => serviceKey,
      supabaseUrl: () => "https://example.test", supabaseServiceKey: () => "test-secret",
    },
    "@/lib/rate-limit": {
      clientIp: async () => "test-ip", rateLimitKey: () => "test-key",
      RATE_LIMITS: { loginIp: {}, loginEmail: {} }, consumeRateLimit: async () => limits.shift(),
    },
    "@/lib/validation": { staffLoginSchema: { safeParse: data => ({ success: true, data }) } },
    "@/lib/supabase/server": { createClient: async () => client },
  };
  const exports = {};
  runInNewContext(source, { exports, require: name => {
    assert.ok(name in mocks, `Unexpected dependency: ${name}`);
    return mocks[name];
  }, console: { error() {} } });
  return { login: () => exports.signInStaff("staff@example.test", "test-password"), checks: () => passwordChecks };
}

for (const options of [
  { configured: false }, { serviceKey: false },
  { limits: ["error"] }, { limits: ["allowed", "error"] },
]) {
  test(`login infrastructure failure is not reported as bad credentials: ${JSON.stringify(options)}`, async () => {
    const h = harness(options);
    assert.equal((await h.login()).error, "serviceUnavailable");
    assert.equal(h.checks(), 0);
  });
}

test("login rate limits stop authentication", async () => {
  const h = harness({ limits: ["limited"] });
  assert.equal((await h.login()).error, "rateLimited");
  assert.equal(h.checks(), 0);
});

for (const [authError, expected] of [
  [{ code: "invalid_credentials", status: 400 }, "invalidCredentials"],
  [{ status: 429 }, "rateLimited"],
  [{ code: "unexpected_failure", status: 503 }, "serviceUnavailable"],
]) {
  test(`provider failure maps to ${expected}`, async () => {
    const h = harness({ authError });
    assert.equal((await h.login()).error, expected);
    assert.equal(h.checks(), 1);
  });
}

test("configured login verifies the password and returns the active staff role", async () => {
  const h = harness();
  const result = await h.login();
  assert.equal(result.ok, true);
  assert.equal(result.role, "ward_admin");
  assert.equal(h.checks(), 1);
});
