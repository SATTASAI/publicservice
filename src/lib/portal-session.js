// session เดียวกับ portal (system.banpadengschool.ac.th): ทุก session ของระบบนี้มาจากรหัส SSO ของ portal
// และผูกกับ session portal (psid = auth_sessions.id ในฐานกลาง) · portal ออกจากระบบ/ยกเลิกอุปกรณ์ = ระบบนี้ออกด้วย
// ไฟล์นี้มีสำเนาเหมือนกันใน students-report, publicservice, bpdactivity, teaching-media, school-bank-appsscript, school-notify
export const PORTAL_ORIGIN = "https://system.banpadengschool.ac.th";
export const PORTAL_LOGOUT_URL = `${PORTAL_ORIGIN}/logout.html`;

const CACHE_MS = 15_000;
const cache = new Map();

// session portal ยังใช้ได้ไหม (ไม่ถูกยกเลิก และเป็นของผู้ใช้คนเดียวกันเมื่อระบุ systemUserId)
export async function portalSessionActive(db, psid, systemUserId = null) {
  if (!db || !psid || typeof psid !== "string") return false;
  const now = Date.now();
  let hit = cache.get(psid);
  if (!hit || now - hit.at > CACHE_MS) {
    let row = null;
    try {
      row = await db.prepare("SELECT user_id, revoked_at FROM auth_sessions WHERE id = ?").bind(psid).first();
    } catch {
      return false;
    }
    hit = { at: now, ok: !!row && !row.revoked_at, uid: row ? Number(row.user_id) : null };
    if (cache.size > 1000) cache.clear();
    cache.set(psid, hit);
  }
  return hit.ok && (systemUserId == null || hit.uid === Number(systemUserId));
}

// ตอนแลกรหัส SSO: ดึง (และลบ) session portal ที่ผูกกับรหัสนี้ · ไม่มี = null
export async function takeParentSid(db, codeHash) {
  try {
    const row = await db.prepare("DELETE FROM sso_code_parents WHERE code_hash = ? AND expires_at >= ? RETURNING parent_sid")
      .bind(codeHash, Math.floor(Date.now() / 1000)).first();
    return row?.parent_sid ? String(row.parent_sid) : null;
  } catch {
    return null;
  }
}

// ผูกรหัส SSO ที่ระบบนี้ออกต่อให้อีกระบบ กับ session portal เดิม (ใช้ใน batch เดียวกับการเขียนรหัส)
export function parentStatements(db, codeHash, psid, nowSeconds) {
  const out = [db.prepare("DELETE FROM sso_code_parents WHERE expires_at < ?").bind(nowSeconds)];
  if (psid) out.push(db.prepare("INSERT INTO sso_code_parents (code_hash, parent_sid, expires_at) VALUES (?, ?, ?)").bind(codeHash, String(psid), nowSeconds + 60));
  return out;
}

export function clearPortalSessionCache() { cache.clear(); }
