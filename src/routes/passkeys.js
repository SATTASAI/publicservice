import {schoolPasskeys} from '../lib/school-passkeys.js';
import {currentUser,json} from '../lib/http.js';
import {verifyPassword} from '../lib/crypto.js';
// ล็อกอินที่ portal เท่านั้น: passkey ของระบบนี้ใช้จัดการกุญแจได้ แต่ไม่ออก session (Face ID ใช้ที่ portal)
export const handleSchoolPasskeys=schoolPasskeys({currentUser,verifyPassword,issue:async()=>json({error:'เข้าสู่ระบบผ่าน portal ที่ system.banpadengschool.ac.th เท่านั้น'},410)});
