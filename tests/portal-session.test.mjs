// session เดียวกับ portal: รหัส SSO ต้องผูก session portal · ออกจาก portal = token ของระบบนี้ใช้ไม่ได้
import test from "node:test";
import assert from "node:assert/strict";
import { handleSso } from "../src/routes/sso.js";
import { portalSessionActive, clearPortalSessionCache } from "../src/lib/portal-session.js";
import { verifyJWT } from "../src/lib/crypto.js";

function fakeDb({ code = { user_id: 7, session_version: 1, expires_at: 9e9 }, parent = { parent_sid: "p1" }, sessions = {} } = {}) {
  return { prepare(sql) { const st = { args: [], bind(...a) { st.args = a; return st; },
    async first() {
      if (sql.includes("publicservice_sso_codes")) return code;
      if (sql.includes("sso_code_parents")) return parent;
      if (sql.includes("FROM users")) return { id: 7, status: "active", session_version: 1 };
      if (sql.includes("FROM auth_sessions WHERE id")) return sessions[st.args[0]] || null;
      if (sql.includes("COUNT(*)")) return { total: 0, same: 0 };
      return null; },
    async run() { return { meta: {} }; }, async all() { return { results: [] }; } }; return st; },
    batch: async () => [] };
}
const url = new URL(`https://publicservice.banpadengschool.ac.th/sso?code=${"a".repeat(64)}`);

test("แลกรหัส SSO: ผูก session portal (psid) ใน token · ไม่มี session portal = ไม่ตั้ง cookie", async () => {
  const env = { JWT_SECRET: "secret", DB: fakeDb() };
  const r = await handleSso(new Request(url), env, url);
  const cookie = r.headers.get("Set-Cookie");
  assert.ok(cookie);
  const payload = await verifyJWT(cookie.split(";")[0].split("=")[1], "secret");
  assert.equal(payload.psid, "p1");
  const none = await handleSso(new Request(url), { JWT_SECRET: "secret", DB: fakeDb({ parent: null }) }, url);
  assert.equal(none.headers.get("Set-Cookie"), null);
});

test("session portal ถูกยกเลิก/ของคนอื่น/ไม่มี = ใช้ไม่ได้", async () => {
  clearPortalSessionCache();
  const db = fakeDb({ sessions: { ok: { user_id: 7, revoked_at: null }, gone: { user_id: 7, revoked_at: "2026-12-07" } } });
  assert.equal(await portalSessionActive(db, "ok", 7), true);
  assert.equal(await portalSessionActive(db, "ok", 8), false);
  assert.equal(await portalSessionActive(db, "gone", 7), false);
  assert.equal(await portalSessionActive(db, "missing", 7), false);
  assert.equal(await portalSessionActive(db, undefined, 7), false);
});
