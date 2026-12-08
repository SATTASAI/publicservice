/* ประตูมิติกลับสู่ portal (เฉพาะ PC) — สำเนาเดียวกันทุกระบบของโรงเรียนบ้านป่าเด็ง
   หลุมดำ (เริ่มที่มุมซ้ายล่าง) ลากไปวางตรงไหนก็ได้ · กดแล้วหน้าจอถูกดูดเข้าหลุมดำ (วาร์ป) แล้วไปหน้า portal
   ตำแหน่งที่ลากไว้จำในคุกกี้ของโดเมน banpadengschool.ac.th → ใช้ตำแหน่งเดียวกันทุกระบบ
   แสดงเฉพาะจอกว้าง ≥1024px + เมาส์ · ไม่แสดงในกรอบ (iframe) · ไม่แสดงในแอปที่ติดตั้ง/ตอนพิมพ์ · ไม่แสดงบนหน้า portal/ล็อกอิน
   ใช้ Shadow DOM + constructable stylesheet ไม่ชนสไตล์ของระบบนั้น และไม่ต้องอนุญาต inline style ใน CSP
   (คำสั่งผู้ใช้ 8 ธ.ค. 2569) */
(function () {
  "use strict";
  var PORTAL = "https://system.banpadengschool.ac.th/portal.html";
  var SKIP = /^\/(?:|portal\.html|login\.html|logout\.html|transfer-notice\.html|privacy\.html|sso)$/;
  var SIZE = 84, MARGIN = 18, COOKIE = "bpd_warp_pos";
  try {
    if (window.top !== window) return;
    if (location.hostname === "system.banpadengschool.ac.th" && SKIP.test(location.pathname)) return;
    if (matchMedia("(display-mode: standalone)").matches || navigator.standalone === true) return;
  } catch (e) { return; }
  var desk = matchMedia("(min-width:1024px) and (hover:hover) and (pointer:fine)");
  var reduce = matchMedia("(prefers-reduced-motion: reduce)");

  var CSS = [
    ":host{all:initial}",
    ".hole{position:fixed;left:0;top:0;z-index:2147483000;width:" + SIZE + "px;height:" + SIZE + "px;padding:0;border:0;border-radius:50%;background:none;cursor:grab;outline:none;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}",
    ".hole.drag{cursor:grabbing}",
    ".bh{position:absolute;inset:0;transition:transform .25s cubic-bezier(.2,.8,.2,1)}",
    ".hole:hover .bh{transform:scale(1.1)}",
    ".hole.drag .bh{transform:scale(1.16)}",
    ".hole:focus-visible{box-shadow:0 0 0 3px #fff,0 0 0 6px #5b8fe0}",
    /* ท้องฟ้ามืดรอบหลุมดำ + แสงเรืองสีน้ำเงิน */
    ".space{position:absolute;inset:-16%;border-radius:50%;background:radial-gradient(circle,rgba(3,6,16,.97) 0 44%,rgba(6,12,30,.75) 56%,rgba(20,40,90,.25) 64%,rgba(6,12,30,0) 72%);animation:breathe 4s ease-in-out infinite}",
    /* ระนาบเอียงของจานฝุ่นก๊าซที่หมุนวน (มองเฉียงเป็นวงรี) */
    ".tilt{position:absolute;inset:-6%;transform:rotate(-27deg) scaleY(.6)}",
    ".arms,.arms i{position:absolute;inset:0;border-radius:50%}",
    ".arms i{-webkit-mask:radial-gradient(circle,transparent 27%,rgba(0,0,0,.9) 31%,#000 43%,rgba(0,0,0,.55) 57%,transparent 71%);mask:radial-gradient(circle,transparent 27%,rgba(0,0,0,.9) 31%,#000 43%,rgba(0,0,0,.55) 57%,transparent 71%)}",
    ".arms i:nth-child(1){background:radial-gradient(ellipse 30% 18% at 30% 62%,rgba(170,205,255,.55),transparent),radial-gradient(ellipse 26% 16% at 72% 36%,rgba(150,190,250,.5),transparent),conic-gradient(#081226,#2f5a9e 40deg,#bcd8ff 70deg,#24467e 110deg,#0a1630 160deg,#4a7cc6 210deg,#e6f1ff 245deg,#1c3765 290deg,#081226);filter:blur(.7px);animation:spin 7s linear infinite}",
    ".arms i:nth-child(2){background:repeating-conic-gradient(rgba(200,225,255,0) 0 9deg,rgba(200,225,255,.6) 11deg,rgba(200,225,255,0) 14deg);filter:blur(1.3px);opacity:.45;animation:spin 4.2s linear infinite}",
    /* ขอบฟ้าเหตุการณ์สีดำ + วงแหวนแสงสีส้มทองบาง ๆ */
    ".core{position:absolute;inset:30%;border-radius:50%;background:#000;box-shadow:0 0 5px 1px rgba(255,140,40,.6),inset 0 0 6px rgba(255,140,40,.45)}",
    ".core::before{content:'';position:absolute;inset:-2px;border-radius:50%;background:conic-gradient(from 200deg,#fff1cf,#ff9a2e 12%,rgba(255,140,40,.25) 30%,rgba(255,150,50,.15) 48%,#ffd08a 62%,#ff8a1e 72%,rgba(255,140,40,.25) 92%,#fff1cf);",
    "-webkit-mask:radial-gradient(closest-side,transparent calc(100% - 2.2px),#000 calc(100% - 1.6px));mask:radial-gradient(closest-side,transparent calc(100% - 2.2px),#000 calc(100% - 1.6px));animation:spin 9s linear infinite}",
    /* จุดแสงวาบบนวงแหวน */
    ".gl{position:absolute;width:13%;height:13%;border-radius:50%;background:radial-gradient(circle,#fffaf0 0,#ffb44d 28%,rgba(255,130,30,0) 70%);animation:flicker 2.4s ease-in-out infinite}",
    ".g1{left:29.4%;top:29.4%}.g2{left:57.6%;top:57.6%;animation-delay:-1.2s}",
    /* ดาวระยิบรอบ ๆ */
    ".stars{position:absolute;inset:-12%;border-radius:50%;background:radial-gradient(1.3px 1.3px at 14% 34%,#fff,transparent),radial-gradient(1px 1px at 80% 22%,#cfe2ff,transparent),radial-gradient(1.4px 1.4px at 88% 70%,#ffd9a0,transparent),radial-gradient(1px 1px at 26% 80%,#fff,transparent),radial-gradient(1px 1px at 62% 12%,#fff,transparent),radial-gradient(1.2px 1.2px at 40% 92%,#bcd6ff,transparent);animation:twinkle 2.8s ease-in-out infinite}",
    ".tip{position:absolute;left:50%;bottom:calc(100% + 10px);transform:translate(-50%,4px);white-space:nowrap;padding:6px 11px;border-radius:9px;background:rgba(14,10,24,.9);color:#fff;font:600 13px/1.2 Sarabun,'Noto Sans Thai',system-ui,sans-serif;opacity:0;transition:opacity .15s ease,transform .15s ease;pointer-events:none;text-align:center}",
    ".tip small{display:block;font-weight:400;font-size:11px;opacity:.7;margin-top:2px}",
    ".hole:hover:not(.drag) .tip,.hole:focus-visible .tip{opacity:1;transform:translate(-50%,0)}",
    "@keyframes spin{to{transform:rotate(360deg)}}",
    "@keyframes breathe{0%,100%{transform:scale(.97)}50%{transform:scale(1.04)}}",
    "@keyframes flicker{0%,100%{opacity:.55;transform:scale(.8)}50%{opacity:1;transform:scale(1.15)}}",
    "@keyframes twinkle{0%,100%{opacity:.5}50%{opacity:1}}",
    /* วาร์ป: ม่านมืดหมุนวนขยายจากหลุมดำจนเต็มจอ */
    ".warp{position:fixed;inset:0;z-index:2147483001;pointer-events:none;overflow:hidden}",
    ".swirl{position:absolute;width:0;height:0}",
    ".swirl::before{content:'';position:absolute;left:-150vmax;top:-150vmax;width:300vmax;height:300vmax;border-radius:50%;",
    "background:radial-gradient(circle,#000 0,#000 18%,#2a1404 19.5%,rgba(6,12,30,.97) 22%,rgba(30,60,120,.6) 36%,rgba(120,170,240,.25) 46%,rgba(0,0,0,0) 60%),conic-gradient(from 0deg,rgba(160,200,255,0),rgba(90,140,220,.45),rgba(10,20,50,.3),rgba(200,225,255,.45),rgba(160,200,255,0));",
    "transform:scale(0) rotate(0deg);animation:engulf .75s cubic-bezier(.55,0,.75,.2) forwards}",
    "@keyframes engulf{to{transform:scale(1) rotate(540deg)}}",
    "@media (prefers-reduced-motion:reduce){.space,.arms i,.core::before,.gl,.stars{animation:none}}",
    "@media print{.hole,.warp{display:none}}"
  ].join("");

  // ---------- ตำแหน่ง: เก็บเป็นสัดส่วนของพื้นที่จอ (0–1) ในคุกกี้ร่วมทุกระบบ ----------
  var pos = { x: 0, y: 1 };
  function readPos() {
    var m = document.cookie.match(new RegExp("(?:^|; )" + COOKIE + "=([0-9.]+)_([0-9.]+)"));
    if (m) pos = { x: Math.min(1, Math.max(0, +m[1])), y: Math.min(1, Math.max(0, +m[2])) };
  }
  function savePos() {
    var v = pos.x.toFixed(4) + "_" + pos.y.toFixed(4);
    var dom = /(^|\.)banpadengschool\.ac\.th$/.test(location.hostname) ? "; domain=banpadengschool.ac.th" : "";
    document.cookie = COOKIE + "=" + v + "; path=/; max-age=31536000; samesite=lax" + (location.protocol === "https:" ? "; secure" : "") + dom;
  }
  function room() { return { w: Math.max(0, innerWidth - SIZE - MARGIN * 2), h: Math.max(0, innerHeight - SIZE - MARGIN * 2) }; }
  function place(px, py) {
    btn.style.transform = "translate(" + Math.round(px) + "px," + Math.round(py) + "px)";
    cx = px + SIZE / 2; cy = py + SIZE / 2;
  }
  function applyPos() { var r = room(); place(MARGIN + pos.x * r.w, MARGIN + pos.y * r.h); }

  var host, root, btn, built = false, cx = 0, cy = 0;
  function build() {
    if (built) return;
    built = true;
    host = document.createElement("div");
    host.setAttribute("data-portal-warp", "");
    root = host.attachShadow({ mode: "closed" });
    try {
      var sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      root.adoptedStyleSheets = [sheet];
    } catch (e) {
      var st = document.createElement("style");
      st.textContent = CSS;
      root.appendChild(st);
    }
    btn = document.createElement("button");
    btn.className = "hole";
    btn.type = "button";
    btn.setAttribute("aria-label", "กลับสู่ portal (ลากเพื่อย้ายตำแหน่ง)");
    btn.innerHTML = '<span class="bh"><span class="space"></span><span class="stars"></span><span class="tilt"><span class="arms"><i></i><i></i></span><span class="core"></span><span class="gl g1"></span><span class="gl g2"></span></span></span><span class="tip">กลับสู่ portal<small>ลากเพื่อย้ายได้</small></span>';
    root.appendChild(btn);
    // ต่อไว้ที่ <html> นอก <body> เพื่อไม่ให้ถูกย่อ/หมุนไปพร้อมหน้าเว็บตอนวาร์ป
    document.documentElement.appendChild(host);
    readPos(); applyPos();
    bindDrag();
    addEventListener("resize", applyPos);
  }

  // ---------- ลากวาง: ขยับเกิน 5px = ลาก (ไม่วาร์ป) · ไม่ถึง = กด ----------
  function bindDrag() {
    var sx, sy, ox, oy, moved = false, pid = null;
    btn.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      pid = e.pointerId; moved = false; sx = e.clientX; sy = e.clientY; ox = cx - SIZE / 2; oy = cy - SIZE / 2;
      try { btn.setPointerCapture(pid); } catch (err) {}
    });
    btn.addEventListener("pointermove", function (e) {
      if (pid !== e.pointerId) return;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 5) return;
      if (!moved) { moved = true; btn.classList.add("drag"); }
      var r = room();
      place(Math.min(MARGIN + r.w, Math.max(MARGIN, ox + dx)), Math.min(MARGIN + r.h, Math.max(MARGIN, oy + dy)));
    });
    function end(e) {
      if (pid !== e.pointerId) return;
      pid = null;
      try { btn.releasePointerCapture(e.pointerId); } catch (err) {}
      if (moved) {
        btn.classList.remove("drag");
        var r = room();
        pos = { x: r.w ? (cx - SIZE / 2 - MARGIN) / r.w : 0, y: r.h ? (cy - SIZE / 2 - MARGIN) / r.h : 1 };
        savePos();
      } else if (e.type === "pointerup") warp();
    }
    btn.addEventListener("pointerup", end);
    btn.addEventListener("pointercancel", end);
    btn.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); warp(); } });
  }

  function sync() {
    if (desk.matches) { build(); host.style.display = ""; applyPos(); }
    else if (built) host.style.display = "none";
  }
  var going = false;
  function warp() {
    if (going) return;
    going = true;
    if (reduce.matches) { location.href = PORTAL; return; }
    // หน้าเดิมถูกดูดหมุนเข้าหลุมดำ (ตามตำแหน่งปัจจุบัน) พร้อมม่านมืดขยายเต็มจอ
    document.documentElement.style.overflow = "hidden";
    var w = document.createElement("div");
    w.className = "warp";
    w.innerHTML = '<div class="swirl"></div>';
    w.firstChild.style.left = cx + "px";
    w.firstChild.style.top = cy + "px";
    root.appendChild(w);
    requestAnimationFrame(function () {
      document.body.style.transformOrigin = cx + "px " + (window.scrollY + cy) + "px";
      document.body.style.transition = "transform .75s cubic-bezier(.55,0,.75,.2), filter .75s ease";
      document.body.style.transform = "scale(.08) rotate(-28deg)";
      document.body.style.filter = "blur(6px) brightness(.6)";
    });
    setTimeout(function () { location.href = PORTAL; }, 700);
  }
  // กลับมาด้วยปุ่ม Back (bfcache) = คืนหน้าเดิม
  addEventListener("pageshow", function (e) {
    if (!e.persisted || !going) return;
    going = false;
    document.body.style.transform = document.body.style.filter = document.body.style.transition = "";
    document.documentElement.style.overflow = "";
    var w = root && root.querySelector(".warp");
    if (w) w.remove();
  });
  function start() { sync(); try { desk.addEventListener("change", sync); } catch (e) { desk.addListener(sync); } }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
