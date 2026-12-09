// หน้าผู้ปกครอง (/parent.html): ตรวจคะแนนพฤติกรรมของภาคเรียนปัจจุบัน ไม่ต้องเข้าสู่ระบบ
// - ยืนยันตัวด้วยเลขบัตรประจำตัวประชาชนนักเรียน 13 หลัก + วันเกิด วว/ดด/ปปปป (พ.ศ. หรือ ค.ศ.)
// - อ่านจากฐานทุกครั้ง (ไม่แคช) · ตอบเฉพาะคะแนนคงเหลือและรายการหัก/เพิ่ม ไม่ส่งชื่อครูผู้บันทึก
// - จำกัดการลอง: ผิด 5 ครั้งใน 15 นาทีต่อ IP → รอ 15 นาที (ตาราง ps_parent_throttles)
// - ข้อความผิดพลาดเหมือนกันทุกกรณี ไม่บอกว่าเลขบัตรมีอยู่ในระบบหรือไม่
import { json, readJson, fail } from "../lib/http.js";
import { verifyTurnstile, TURNSTILE_ERROR } from "../lib/auth-sessions.js";
import { resolveYear, yearTerms, currentTerm, isPrimaryGrade, LEFT_STATUSES } from "../lib/roster.js";
import { BASE_SCORE, PASS_MIN, foldScore } from "../lib/schema.js";

export const NOT_FOUND = "ไม่พบข้อมูล ตรวจเลขบัตรประจำตัวประชาชนและวันเกิดของนักเรียนให้ตรงกับทะเบียนโรงเรียน";
export const NOT_PRIMARY = "ระบบคะแนนพฤติกรรมใช้กับนักเรียนชั้น ป.1–ป.6 เท่านั้น";
const MAX_FAILS = 5;
const WINDOW_SEC = 15 * 60;
const NO_STORE = { "Cache-Control": "no-store" };

// "วว/ดด/ปปปป" → "YYYY-MM-DD" (ค.ศ.); ปีตั้งแต่ 2400 ถือเป็น พ.ศ.; คืน null ถ้าไม่ใช่วันที่จริง
export function parseBirth(value) {
  const m = String(value || "").trim().match(/^(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})$/);
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]);
  let y = Number(m[3]);
  if (y >= 2400) y -= 543;
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || d < 1) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const nowSec = () => Math.floor(Date.now() / 1000);

async function isLocked(env, key) {
  const row = await env.DB.prepare("SELECT locked_until FROM ps_parent_throttles WHERE throttle_key = ?").bind(key).first();
  return !!row?.locked_until && row.locked_until > nowSec();
}

async function recordFail(env, key) {
  const now = nowSec();
  const row = await env.DB.prepare("SELECT fail_count, first_fail_at FROM ps_parent_throttles WHERE throttle_key = ?").bind(key).first();
  const fresh = !row || now - Number(row.first_fail_at) > WINDOW_SEC;
  const count = fresh ? 1 : Number(row.fail_count) + 1;
  const first = fresh ? now : Number(row.first_fail_at);
  const locked = count >= MAX_FAILS ? now + WINDOW_SEC : null;
  await env.DB.batch([
    env.DB.prepare("DELETE FROM ps_parent_throttles WHERE first_fail_at < ? AND (locked_until IS NULL OR locked_until < ?)").bind(now - 86400, now),
    env.DB.prepare(
      `INSERT INTO ps_parent_throttles (throttle_key, fail_count, first_fail_at, locked_until) VALUES (?, ?, ?, ?)
         ON CONFLICT(throttle_key) DO UPDATE SET fail_count = excluded.fail_count, first_fail_at = excluded.first_fail_at, locked_until = excluded.locked_until`
    ).bind(key, count, first, locked),
  ]);
}

export async function parentBehavior(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const key = `parent-behavior|${ip}`.slice(0, 200);
  if (await isLocked(env, key)) {
    return json({ error: "กรอกข้อมูลผิดหลายครั้ง กรุณารอ 15 นาทีแล้วลองใหม่" }, 429, { "Retry-After": "900", ...NO_STORE });
  }
  const body = await readJson(request);
  const nid = String(body.national_id || "").replace(/\D/g, "");
  if (nid.length !== 13) fail(400, "เลขบัตรประจำตัวประชาชนต้องมี 13 หลัก");
  const birth = parseBirth(body.birth_date);
  if (!birth) fail(400, "วันเกิดไม่ถูกต้อง ตรวจวันที่ เดือน และปีเกิดอีกครั้ง");
  if (!(await verifyTurnstile(env, body.turnstile_token, request)).ok) fail(400, TURNSTILE_ERROR);

  const notFound = async () => { await recordFail(env, key); return json({ error: NOT_FOUND }, 404, NO_STORE); };
  const st = await env.DB.prepare(
    "SELECT id, name_prefix, first_name, last_name, full_name FROM students WHERE national_id = ? AND substr(birth_date, 1, 10) = ? LIMIT 1"
  ).bind(nid, birth).first();
  if (!st) return notFound();

  const year = await resolveYear(env, null);
  const term = currentTerm(await yearTerms(env, year.id));
  const en = await env.DB.prepare(
    `SELECT se.grade_level, se.classroom, se.status FROM student_enrollments se JOIN academic_terms t ON t.id = se.academic_term_id
      WHERE t.academic_year_id = ? AND se.student_id = ? ORDER BY t.term_number DESC, se.id DESC LIMIT 1`
  ).bind(year.id, st.id).first();
  if (!en || LEFT_STATUSES.includes(en.status)) return notFound();
  // เลขบัตร + วันเกิดตรงแล้ว แต่เป็นชั้นอนุบาล → บอกตรง ๆ ไม่นับเป็นการกรอกผิด
  if (!isPrimaryGrade(en.grade_level)) return json({ error: NOT_PRIMARY }, 404, NO_STORE);

  const { results } = await env.DB.prepare(
    `SELECT points, reason, incident_date, created_at FROM ps_behavior_records
      WHERE academic_year_id = ? AND term_number = ? AND student_id = ? AND cancelled_at IS NULL ORDER BY id LIMIT 500`
  ).bind(year.id, term, st.id).all();

  const name = [st.name_prefix, st.first_name, st.last_name].filter(Boolean).join(" ").trim() || st.full_name || "";
  return json({
    student: { name, grade: en.grade_level, room: en.classroom },
    year: year.label || String(year.year_be || ""),
    term,
    base: BASE_SCORE,
    pass_min: PASS_MIN,
    score: foldScore(results.map((r) => r.points)),
    records: results.map((r) => ({ points: r.points, reason: r.reason, date: r.incident_date || String(r.created_at || "").slice(0, 10) })).reverse(),
    checked_at: new Date().toISOString(),
  }, 200, NO_STORE);
}
