// ระบบคะแนนพฤติกรรมนักเรียน (กิจกรรมเพื่อสังคมและสาธารณประโยชน์) โรงเรียนบ้านป่าเด็ง
// Worker + static assets · ใช้ D1 และบัญชีผู้ใช้ร่วมกับระบบบริหารโรงเรียน/ระบบรายงานผลการเรียน
import {handleSchoolPasskeys} from './routes/passkeys.js';
import { json, HttpError, currentUser } from "./lib/http.js";
import { ensureSchema } from "./lib/schema.js";
import { bindCtx } from "./lib/notify.js";
import { notifyPendingMerits } from "./routes/behavior.js";
import { applySecurityHeaders } from "./lib/auth-sessions.js";
import { logout } from "./routes/auth.js";
import { handleSso } from "./routes/sso.js";
import { parentBehavior } from "./routes/parent.js";
import { handleMe, handleRoom, handleRecords, handleStaff, handleOverview, handleSettings, handleStats, handleReferrals, handleMerits } from "./routes/behavior.js";

async function routeApi(request, env, url) {
  const method = request.method.toUpperCase();
  const parts = url.pathname.split("/").filter(Boolean);
  if (method !== "GET" && method !== "HEAD") {
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) return json({ error: "คำขอไม่ได้มาจากหน้าเว็บของระบบ" }, 403);
  }
  if(url.pathname.startsWith("/api/passkeys"))return handleSchoolPasskeys(request,env);
  // ล็อกอินที่ portal เท่านั้น (system.banpadengschool.ac.th) — ระบบนี้ไม่มีหน้าล็อกอินของตัวเองแล้ว
  if (parts[1] === "auth" && parts[2] === "login" && method === "POST") return json({ error: "เข้าสู่ระบบผ่าน portal ที่ system.banpadengschool.ac.th เท่านั้น", portal: "https://system.banpadengschool.ac.th/api/publicservice-sso" }, 410);
  if (parts[1] === "auth" && parts[2] === "logout" && method === "POST") return logout(request, env);
  // หน้าผู้ปกครอง ไม่ต้องเข้าสู่ระบบ (เลขบัตรนักเรียน + วันเกิด)
  if (parts[1] === "parent" && parts[2] === "behavior" && method === "POST") return parentBehavior(request, env);
  const user = await currentUser(request, env);
  switch (parts[1]) {
    case "me": return handleMe(request, env, user, url);
    case "overview": return handleOverview(request, env, user, url);
    case "room": return handleRoom(request, env, user, url);
    case "records": return handleRecords(request, env, user, parts, method, url);
    case "merits": return handleMerits(request, env, user, parts, method, url);
    case "referrals": return handleReferrals(request, env, user, parts, method, url);
    case "stats": return handleStats(request, env, user, url);
    case "staff": return handleStaff(request, env, user, method);
    case "settings": return handleSettings(request, env, user, method);
    default: return json({ error: "ไม่พบเส้นทาง API" }, 404);
  }
}

export default {
  async fetch(request, env, ctx) {
    bindCtx(request, ctx);
    const url = new URL(request.url);
    if (url.pathname === "/sso" && request.method === "GET") return handleSso(request, env, url);
    if (!url.pathname.startsWith("/api/")) return applySecurityHeaders(await env.ASSETS.fetch(request));
    if (url.pathname === "/api/health") return json({ ok: !!env.JWT_SECRET && !!env.DB, jwt_secret_set: !!env.JWT_SECRET, database_bound: !!env.DB });
    try {
      if (!env.JWT_SECRET) return json({ error: "ยังไม่ได้ตั้งค่า JWT_SECRET ของ Worker" }, 500);
      await ensureSchema(env);
      return applySecurityHeaders(await routeApi(request, env, url));
    } catch (err) {
      if (err instanceof HttpError) return applySecurityHeaders(json({ error: err.message }, err.status));
      console.error("API error", url.pathname, String(err?.message || err));
      return json({ error: "เกิดข้อผิดพลาดภายในระบบ" }, 500);
    }
  },
  // ทุก 5 นาที: แจ้งครูฝ่ายปกครองเมื่อมีความดีใหม่รออนุมัติ (บันทึกจากที่นี่หรือระบบบริหารโรงเรียน)
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => { await ensureSchema(env); await notifyPendingMerits(env); })().catch((e) => console.error("cron", String(e?.message || e))));
  },
};
