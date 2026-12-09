import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { parentBehavior, parseBirth, NOT_FOUND, NOT_PRIMARY } from "../src/routes/parent.js";

// shim D1 บน node:sqlite (in-memory) — ไม่แตะฐานจริง
function d1(db) {
  const prep = (sql) => {
    const make = (a) => ({
      all: async () => ({ results: db.prepare(sql).all(...a) }),
      first: async () => db.prepare(sql).get(...a) ?? null,
      run: async () => db.prepare(sql).run(...a),
    });
    return { bind: (...a) => make(a), ...make([]) };
  };
  return { prepare: prep, batch: async (st) => { for (const s of st) await s.run(); } };
}

function setup() {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE students (id INTEGER PRIMARY KEY, national_id TEXT, birth_date TEXT, name_prefix TEXT, first_name TEXT, last_name TEXT, full_name TEXT);
    CREATE TABLE academic_years (id INTEGER PRIMARY KEY, year_be INT, label TEXT, status TEXT);
    CREATE TABLE academic_terms (id INTEGER PRIMARY KEY, academic_year_id INT, term_number INT, start_date TEXT, end_date TEXT);
    CREATE TABLE student_enrollments (id INTEGER PRIMARY KEY, student_id INT, academic_year_id INT, academic_term_id INT, grade_level TEXT, classroom TEXT, status TEXT);
    CREATE TABLE ps_behavior_records (id INTEGER PRIMARY KEY, academic_year_id INT, term_number INT, student_id INT, points INT, reason TEXT, incident_date TEXT, created_by INT, created_at TEXT, cancelled_at TEXT);
    CREATE TABLE ps_parent_throttles (throttle_key TEXT PRIMARY KEY, fail_count INTEGER NOT NULL DEFAULT 0, first_fail_at INTEGER NOT NULL, locked_until INTEGER);
    INSERT INTO students VALUES (1, '1100000000001', '2017-03-05', 'เด็กชาย', 'ทดสอบ', 'ใจดี', 'เด็กชายทดสอบ ใจดี');
    INSERT INTO students VALUES (2, '1100000000002', '2016-01-01', 'เด็กหญิง', 'ย้าย', 'ไป', '');
    INSERT INTO students VALUES (3, '1100000000003', '2021-06-01', 'เด็กหญิง', 'อนุบาล', 'น้อย', '');
    INSERT INTO academic_years VALUES (1, 2569, '2569', 'active');
    INSERT INTO academic_terms VALUES (1, 1, 1, '2000-01-01', '2000-06-30');
    INSERT INTO academic_terms VALUES (2, 1, 2, '2000-07-01', '2099-12-31');
    INSERT INTO student_enrollments VALUES (1, 1, 1, 2, 'ป.3', '1', 'enrolled');
    INSERT INTO student_enrollments VALUES (2, 2, 1, 2, 'ป.4', '1', 'transferred');
    INSERT INTO student_enrollments VALUES (3, 3, 1, 2, 'อ.2', '1', 'enrolled');`);
  const ins = db.prepare("INSERT INTO ps_behavior_records (academic_year_id, term_number, student_id, points, reason, incident_date, created_by, created_at, cancelled_at) VALUES (?,?,?,?,?,?,?,?,?)");
  ins.run(1, 2, 1, -10, "หนีเรียน", "2026-11-01", 9, "2026-11-01 02:00:00", null);
  ins.run(1, 2, 1, 5, "ช่วยครู", "2026-11-02", 9, "2026-11-02 02:00:00", null);
  ins.run(1, 2, 1, -20, "ยกเลิกแล้ว", "2026-11-03", 9, "2026-11-03 02:00:00", "x");
  ins.run(1, 1, 1, -30, "ภาคอื่น", "2026-05-01", 9, "2026-05-01 02:00:00", null);
  return { db, env: { DB: d1(db) } };
}

const req = (body, ip = "1.1.1.1") => new Request("https://ps.test/api/parent/behavior", {
  method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip }, body: JSON.stringify(body),
});

test("parseBirth: รับ พ.ศ./ค.ศ. และปฏิเสธวันที่ไม่มีจริง", () => {
  assert.equal(parseBirth("05/03/2560"), "2017-03-05");
  assert.equal(parseBirth("5/3/2017"), "2017-03-05");
  assert.equal(parseBirth("31/02/2560"), null);
  assert.equal(parseBirth("2017-03-05"), null);
  assert.equal(parseBirth(""), null);
});

test("ตรวจคะแนนภาคปัจจุบัน ไม่นับรายการยกเลิก/ภาคอื่น และไม่ส่งชื่อครู", async () => {
  const { env } = setup();
  const res = await parentBehavior(req({ national_id: "1-1000-00000-00-1", birth_date: "05/03/2560" }), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("Cache-Control"), "no-store");
  const d = await res.json();
  assert.equal(d.student.name, "เด็กชาย ทดสอบ ใจดี");
  assert.equal(d.term, 2);
  assert.equal(d.score, 95);
  assert.deepEqual(d.records.map((r) => [r.points, r.reason]), [[5, "ช่วยครู"], [-10, "หนีเรียน"]]);
  assert.equal(JSON.stringify(d).includes("created_by"), false);
});

test("ข้อมูลไม่ตรง/ย้ายออก ตอบข้อความเดียวกัน และล็อกหลังผิด 5 ครั้ง", async () => {
  const { env } = setup();
  const wrong = await parentBehavior(req({ national_id: "1100000000001", birth_date: "06/03/2560" }), env);
  assert.equal(wrong.status, 404);
  assert.equal((await wrong.json()).error, NOT_FOUND);
  const moved = await parentBehavior(req({ national_id: "1100000000002", birth_date: "01/01/2559" }), env);
  assert.equal((await moved.json()).error, NOT_FOUND);
  for (let i = 0; i < 3; i++) await parentBehavior(req({ national_id: "1100000000009", birth_date: "01/01/2560" }), env);
  const locked = await parentBehavior(req({ national_id: "1100000000001", birth_date: "05/03/2560" }), env);
  assert.equal(locked.status, 429);
  const otherIp = await parentBehavior(req({ national_id: "1100000000001", birth_date: "05/03/2560" }, "2.2.2.2"), env);
  assert.equal(otherIp.status, 200);
});

test("ตรวจรูปแบบข้อมูลก่อนค้นฐาน", async () => {
  const { env } = setup();
  await assert.rejects(parentBehavior(req({ national_id: "123", birth_date: "05/03/2560" }), env), /13 หลัก/);
  await assert.rejects(parentBehavior(req({ national_id: "1100000000001", birth_date: "2560-03-05" }), env), /วันเกิดไม่ถูกต้อง/);
});

test("นักเรียนอนุบาล: แจ้งว่าใช้กับ ป.1–6 และไม่นับเป็นการกรอกผิด", async () => {
  const { db, env } = setup();
  const res = await parentBehavior(req({ national_id: "1100000000003", birth_date: "01/06/2564" }), env);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error, NOT_PRIMARY);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM ps_parent_throttles").get().n, 0);
});
