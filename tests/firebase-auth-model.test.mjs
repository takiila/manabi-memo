import assert from "node:assert/strict";
import test from "node:test";
import { validateFirebaseClaims } from "../app/firebase-auth-model.ts";

const now = 1_786_600_000;
const projectId = "manabi-memo-auth";

function claims(patch = {}) {
  return {
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    sub: "firebase-user-123",
    user_id: "firebase-user-123",
    email: "Student@Example.com",
    email_verified: true,
    exp: now + 3600,
    iat: now - 20,
    auth_time: now - 30,
    name: "学習者",
    firebase: { sign_in_provider: "google.com" },
    ...patch,
  };
}

test("確認済みFirebase claimを安定したissuerとsubjectへ変換する", () => {
  assert.deepEqual(validateFirebaseClaims(claims(), projectId, now), {
    issuer: `https://securetoken.google.com/${projectId}`,
    subject: "firebase-user-123",
    provider: "google.com",
    email: "student@example.com",
    displayName: "学習者",
  });
});

test("未確認メールではクラウド所有者を作らない", () => {
  assert.throws(() => validateFirebaseClaims(claims({ email_verified: false }), projectId, now), (error) => error.status === 403);
});

test("別プロジェクト・期限切れ・subject不一致を拒否する", () => {
  assert.throws(() => validateFirebaseClaims(claims({ aud: "other" }), projectId, now), (error) => error.status === 401);
  assert.throws(() => validateFirebaseClaims(claims({ exp: now - 120 }), projectId, now), (error) => error.status === 401);
  assert.throws(() => validateFirebaseClaims(claims({ user_id: "different" }), projectId, now), (error) => error.status === 401);
});

test("Firebase設定は明示的な無効と通信障害を区別する", async () => {
  const { loadPublicAuthConfig, AuthConfigError } = await import("../app/firebase-config-client.ts");
  const response = (body, ok = true) => async () => ({ ok, json: async () => body });
  assert.deepEqual(await loadPublicAuthConfig(response({ enabled: false })), { enabled: false });
  assert.deepEqual(await loadPublicAuthConfig(response({ enabled: true, config: {
    apiKey: "test", appId: "test-app", authDomain: "example.test", projectId: "test-project",
  } })), { enabled: true, config: {
    apiKey: "test", appId: "test-app", authDomain: "example.test", projectId: "test-project",
  } });
  await assert.rejects(() => loadPublicAuthConfig(response({ enabled: false }, false)), err => err instanceof AuthConfigError && err.reason === "http");
  await assert.rejects(() => loadPublicAuthConfig(response({ enabled: true })), err => err.reason === "invalid");
  await assert.rejects(() => loadPublicAuthConfig(async () => ({ ok: true, json: async () => { throw new SyntaxError(); } })), err => err.reason === "invalid");
  await assert.rejects(() => loadPublicAuthConfig(async () => { throw new TypeError("offline"); }), err => err.reason === "network");
});

test("認証設定の要求が応答しない場合は有限時間でタイムアウト", async () => {
  const { loadPublicAuthConfig } = await import("../app/firebase-config-client.ts");
  const never = (_, init) => new Promise((resolve, reject) => {
    init.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
  });
  await assert.rejects(() => loadPublicAuthConfig(never, 15), err => err.reason === "timeout");
});

test("認証設定の本文取得中の切断と遅延をJSON不正と区別し、中断非対応でも終了する", {timeout: 2000}, async () => {
  const { loadPublicAuthConfig } = await import("../app/firebase-config-client.ts");
  const stalled = () => new Promise(() => {});
  const body = json => async () => ({ ok: true, json });
  await assert.rejects(loadPublicAuthConfig(body(async () => { throw new TypeError("offline"); })), { reason: "network" });
  await assert.rejects(loadPublicAuthConfig(body(stalled), 20), { reason: "timeout" });
  await assert.rejects(loadPublicAuthConfig(stalled, 20), { reason: "timeout" });
});

test("認証設定の通信失敗、SDK失敗、永続化の停止後も再試行でき、遅延した結果を採用しない", {timeout: 2000}, async () => {
  const { createAuthLoader } = await import("../app/firebase-config-client.ts");
  let attempts = 0;
  let late;
  const load = createAuthLoader(async config => {
    assert.equal(config.projectId, "example");
    if (attempts === 2) throw new Error("SDK failure");
    if (attempts === 3) return new Promise(resolve => { late = resolve; });
    return "ready";
  }, async () => {
    if (++attempts === 1) throw new TypeError("offline");
    return Response.json({ enabled: true, config: {
      apiKey: "test", appId: "test", authDomain: "example.test", projectId: "example",
    } });
  }, 25);
  await assert.rejects(load(), { reason: "network" });
  await assert.rejects(load(), /SDK failure/);
  await assert.rejects(load(), { reason: "sdk-timeout" });
  assert.deepEqual(await Promise.all([load(), load()]), ["ready", "ready"]);
  late("stale");
  assert.equal(await load(), "ready");
  assert.equal(attempts, 4);
});
