// ถ่ายภาพหน้าจอสำหรับคู่มือ: node --no-warnings dev/manual-shots.mjs  → public/manual-img/
// รันโค้ดจริงกับฐานจำลองในหน่วยความจำ ชื่อนักเรียนและครูเป็นชื่อสมมติทั้งหมด
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { createD1, loadBaseSchema } from "./d1-shim.mjs";
import { openBrowser, MOBILE } from "./manual-shots-lib.mjs";

// ระบบเปิดบันทึกเฉพาะ จ.–ศ. ในเวลาที่ตั้ง → ตรึงเวลาเป็นจันทร์ 18 ม.ค. 2570 10:00 น. ให้ถ่ายซ้ำได้ทุกวัน
const NOW = Date.parse("2027-01-18T03:00:00Z"), RealDate = Date, start = RealDate.now();
globalThis.Date = class extends RealDate { constructor(...a) { a.length ? super(...a) : super(NOW + RealDate.now() - start); } static now() { return NOW + RealDate.now() - start; } };
const { default: worker } = await import("../src/index.js");
const { signJWT } = await import("../src/lib/crypto.js");
const { createSession } = await import("../src/lib/auth-sessions.js");

const PORT = 8792, BASE = `http://localhost:${PORT}`, PUB = new URL("../public", import.meta.url).pathname;
const DB = createD1(); loadBaseSchema(DB);
DB.exec(`CREATE TABLE personnel_records (id INTEGER PRIMARY KEY, user_id INTEGER, status TEXT, employment_status TEXT, departments TEXT);
  CREATE TABLE gr_homerooms (academic_year_id INTEGER, grade_level TEXT, classroom TEXT, user_id INTEGER);
  CREATE TABLE gr_transfers (student_id INTEGER, academic_year_id INTEGER, term_number INTEGER, direction TEXT, undone_at TEXT);
  CREATE TABLE gr_roster_numbers (academic_year_id INTEGER, student_id INTEGER, number INTEGER);
  INSERT INTO users (id, email, password_hash, password_salt, full_name, role) VALUES (1,'a@test.local','x','x','นางสาวตัวอย่าง ใจดี','teacher'), (2,'b@test.local','x','x','นายสมมติ ตั้งใจ','teacher');
  INSERT INTO personnel_records (user_id, status, employment_status, departments) VALUES (2,'active','working','general');
  INSERT INTO academic_years (id, year_be, label, start_date, end_date, status) VALUES (1,2569,'ปีการศึกษา 2569','2026-05-01','2027-03-31','active');
  INSERT INTO academic_terms (id, academic_year_id, term_number, name, start_date, end_date, status) VALUES (1,1,1,'ภาคเรียนที่ 1','2026-05-01','2026-10-10','closed'),(2,1,2,'ภาคเรียนที่ 2','2026-11-01','2027-03-31','active');
  INSERT INTO gr_homerooms VALUES (1,'ป.4','1',1);`);
["หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด"].forEach((n, i) => {
  const boy = i % 2 === 0, id = i + 1;
  DB.exec(`INSERT INTO students (id, student_code, full_name, name_prefix, first_name, last_name, grade_level, classroom) VALUES (${id},'0000${id}','${boy ? "เด็กชาย" : "เด็กหญิง"}ตัวอย่าง ${n}','${boy ? "เด็กชาย" : "เด็กหญิง"}','ตัวอย่าง','${n}','ป.4','1');
    INSERT INTO student_details (student_id, gender) VALUES (${id},'${boy ? "ช" : "ญ"}');
    INSERT INTO student_enrollments (student_id, academic_year_id, academic_term_id, grade_level, classroom) VALUES (${id},1,2,'ป.4','1');`);
});
const T = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json" };
const env = { DB, JWT_SECRET: "dev-secret-for-local-testing-only", ASSETS: { async fetch(r) {
  let f = new URL(r.url).pathname; if (f === "/") f = "/index.html";
  try { return new Response(await readFile(PUB + f), { headers: { "content-type": T[extname(f)] || "application/octet-stream" } }); } catch { return new Response("", { status: 404 }); }
} } };
const server = http.createServer(async (q, s) => {
  const c = []; for await (const x of q) c.push(x);
  const r = await worker.fetch(new Request(BASE + q.url, { method: q.method, headers: q.headers, body: ["GET", "HEAD"].includes(q.method) ? undefined : Buffer.concat(c) }), env, { waitUntil() {} });
  const h = {}; r.headers.forEach((v, k) => { h[k] = v; }); s.writeHead(r.status, h); s.end(Buffer.from(await r.arrayBuffer()));
}).listen(PORT);
const cookie = async (uid) => { const { sid } = await createSession(env, uid, new Request(BASE), "publicservice"); return [{ name: "bpd_session", value: await signJWT({ sub: uid, sv: 1, sid, psid: sid }, env.JWT_SECRET, 86400 * 60), url: BASE }]; };

const b = await openBrowser(PUB + "/manual-img");
await fetch(BASE + "/api/me"); // สร้างตาราง ps_*
DB.exec(`INSERT INTO ps_behavior_records (academic_year_id, term_number, student_id, points, reason, incident_date, created_by) VALUES (1,2,3,-5,'แต่งกายไม่เรียบร้อย','2027-01-12',1),(1,2,6,-6,'ไม่ส่งงาน','2027-01-13',1);`);
const open = async (uid) => { const p = await b.page(MOBILE, await cookie(uid)); await p.clock.setFixedTime(new RealDate(NOW)); await p.goto(BASE + "/"); await p.waitForTimeout(1200); return p; };
let p = await open(1);
// 1) เลือกนักเรียน
await p.locator("#list .chk").nth(0).click(); await p.locator("#list .chk").nth(2).click();
await b.shot(p, "select", ["#list .chk", "#bDeduct", "#bAdd"]);
// 2) ตัดคะแนน
await p.click("#bDeduct"); await p.waitForTimeout(500); await p.locator("#dPresets button").first().click();
await b.shot(p, "deduct", ["#dPresets button", "#dOk"]);
// 3) ฝ่ายปกครองพิจารณาเรื่องที่ส่งต่อ
DB.exec(`INSERT INTO ps_referrals (academic_year_id, term_number, student_id, grade_level, classroom, points, reason, incident_date, referred_by) VALUES (1,2,5,'ป.4','1',10,'ทะเลาะวิวาท','2027-01-15',1)`);
p = await open(2); await p.click('[data-tab="refer"]'); await p.waitForTimeout(900);
await b.shot(p, "refer", ['[data-tab="refer"]', p.locator("#refer").getByRole("button", { name: "พิจารณา", exact: true })]);
await b.close(); server.close();
