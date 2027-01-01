// ตัวช่วยถ่ายภาพหน้าจอสำหรับคู่มือ: ใส่กรอบและตัวเลขชี้ปุ่ม แล้วบันทึกเป็น JPG
// ใช้ข้อมูลสมมติเท่านั้น ห้ามต่อฐานจริง (คู่มือเปิดดูได้โดยไม่ล็อกอิน)
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const require = createRequire(process.env.PLAYWRIGHT_DIR || "/opt/npm-tools/node_modules/");
const { chromium } = require("playwright-core");

export const MOBILE = { width: 390, height: 780 };
export const DESKTOP = { width: 1100, height: 720 };

export async function openBrowser(out) {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const page = async (viewport = MOBILE, cookies = [], init) => {
    const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, locale: "th-TH", timezoneId: "Asia/Bangkok", reducedMotion: "reduce", serviceWorkers: "block" });
    if (cookies.length) await ctx.addCookies(cookies);
    if (init) await ctx.addInitScript(init.fn, init.arg);
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    await p.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => r.abort());
    await p.route("**/portal-warp.js", (r) => r.abort());
    p.on("pageerror", (e) => console.log("  pageerror", e.message.slice(0, 160)));
    return p;
  };
  // marks = [selector หรือ locator, ...] เรียงเป็น 1, 2, 3 …  · opt.clipTo = selector ที่จะตัดภาพให้เหลือเฉพาะส่วนนั้น
  const shot = async (p, name, marks = [], opt = {}) => {
    await p.waitForTimeout(opt.wait ?? 450);
    const boxes = [];
    for (const m of marks) {
      const loc = typeof m === "string" ? p.locator(m).locator("visible=true").first() : m.first();
      const b = await loc.boundingBox();
      if (!b) throw new Error(`${name}: หาไม่พบ ${typeof m === "string" ? m : "locator"}`);
      const v = p.viewportSize();
      if (b.y + b.height / 2 > v.height || b.y + b.height / 2 < 0) throw new Error(`${name}: อยู่นอกภาพ ${m}`);
      boxes.push(b);
    }
    let clip;
    if (opt.clipTo) {
      const c = await p.locator(opt.clipTo).locator("visible=true").first().boundingBox(), v = p.viewportSize(), m = opt.pad ?? 20;
      const x = Math.max(c.x - m, 0), y = Math.max(c.y - m, 0);
      clip = { x, y, width: Math.min(c.x + c.width + m, v.width) - x, height: Math.min(c.y + c.height + m, v.height) - y };
    }
    await p.evaluate((bs) => {
      const host = document.createElement("div"); host.id = "manualMarks"; host.popover = "manual";
      host.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;pointer-events:none;overflow:visible;z-index:2147483647";
      bs.forEach((b, i) => {
        const r = document.createElement("div");
        r.style.cssText = `position:absolute;left:${b.x - 4}px;top:${b.y - 4}px;width:${b.width + 8}px;height:${b.height + 8}px;border:3px solid #e0241b;border-radius:10px;box-sizing:border-box`;
        const n = document.createElement("div"); n.textContent = i + 1;
        const left = Math.min(Math.max(b.x + b.width - (b.height < 28 ? -4 : 10), 2), innerWidth - 32), top = Math.max(b.y - 16, 2);
        n.style.cssText = `position:absolute;left:${left}px;top:${top}px;width:28px;height:28px;border-radius:50%;background:#e0241b;color:#fff;font:700 17px/28px Arial,sans-serif;text-align:center;box-shadow:0 0 0 2px #fff`;
        host.append(r, n);
      });
      document.body.append(host); host.showPopover?.();
    }, boxes);
    await p.screenshot({ path: `${out}/${name}.jpg`, type: "jpeg", quality: 78, clip });
    await p.evaluate(() => document.getElementById("manualMarks")?.remove());
    console.log("ถ่ายแล้ว", name);
  };
  return { page, shot, close: () => browser.close() };
}
