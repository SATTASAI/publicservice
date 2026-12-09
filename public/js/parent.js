/* หน้าผู้ปกครอง: ตรวจคะแนนพฤติกรรมด้วยเลขบัตรนักเรียน + วันเกิด (ข้อมูลล่าสุดทุกครั้งที่กดตรวจ) */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var thaiDate = function (iso) {
    var d = new Date(String(iso).slice(0, 10) + 'T12:00:00+07:00');
    return isNaN(d) ? '' : new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' }).format(d);
  };
  var form = $('form'), nid = $('nid'), bd = $('bd'), bm = $('bm'), by = $('by'), err = $('err'), btn = $('submit'), out = $('result');

  // วันเกิดแบบเลือก วัน / เดือน / ปี พ.ศ. (กันสลับวันกับเดือน)
  var MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  var add = function (sel, value, label) { var o = document.createElement('option'); o.value = value; o.textContent = label; sel.appendChild(o); };
  for (var d = 1; d <= 31; d++) add(bd, d, d);
  MONTHS.forEach(function (m, i) { add(bm, i + 1, m); });
  var thisBe = new Date().getFullYear() + 543;
  for (var y = thisBe - 2; y >= thisBe - 18; y--) add(by, y, y);
  var pad = function (n) { return String(n).padStart(2, '0'); };
  var birthValue = function () { return bd.value && bm.value && by.value ? pad(bd.value) + '/' + pad(bm.value) + '/' + by.value : ''; };

  function showError(msg) { err.textContent = msg; err.hidden = false; }

  function render(d) {
    var pass = d.score >= d.pass_min;
    var pct = Math.max(0, Math.min(100, Math.round(d.score / d.base * 100)));
    var rows = d.records.length ? d.records.map(function (r) {
      var up = r.points > 0;
      return '<li><span class="pts ' + (up ? 'up' : 'down') + '">' + (up ? '+' : '−') + Math.abs(r.points) + '</span>' +
        '<span class="why"><strong>' + esc(r.reason) + '</strong><small>' + esc(thaiDate(r.date)) + '</small></span></li>';
    }).join('') : '<li class="empty">ยังไม่มีรายการหักหรือเพิ่มคะแนนในภาคเรียนนี้</li>';
    out.innerHTML =
      '<div class="who"><strong>' + esc(d.student.name) + '</strong><span>ชั้น ' + esc(d.student.grade) + '/' + esc(d.student.room) +
      ' · ภาคเรียนที่ ' + esc(d.term) + '/' + esc(d.year) + '</span></div>' +
      '<div class="score ' + (pass ? 'ok' : 'low') + '"><span class="num">' + esc(d.score) + '</span><span class="of">/ ' + esc(d.base) + ' คะแนน</span></div>' +
      '<div class="bar"><i style="width:' + pct + '%"></i></div>' +
      '<p class="status">' + (pass ? 'ผ่านเกณฑ์ (ตั้งแต่ ' + esc(d.pass_min) + ' คะแนนขึ้นไป)' : 'ต่ำกว่าเกณฑ์ ' + esc(d.pass_min) + ' คะแนน กรุณาติดต่อครูประจำชั้น') + '</p>' +
      '<h2>รายการหัก/เพิ่มคะแนน</h2><ul class="list">' + rows + '</ul>' +
      '<p class="note">ข้อมูล ณ ' + esc(new Date(d.checked_at).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'medium', timeStyle: 'short' })) + '</p>' +
      '<div class="actions"><button type="button" id="refresh">ตรวจอีกครั้ง</button><button type="button" id="other" class="ghost">ตรวจนักเรียนคนอื่น</button></div>';
    out.hidden = false;
    form.hidden = true;
    $('refresh').onclick = function () { submit(); };
    $('other').onclick = function () { out.hidden = true; out.innerHTML = ''; form.hidden = false; nid.value = ''; bd.value = ''; bm.value = ''; by.value = ''; nid.focus(); };
  }

  var busy = false;
  function submit() {
    if (busy) return;
    err.hidden = true;
    var id = nid.value.replace(/\D/g, '');
    if (id.length !== 13) { form.hidden = false; out.hidden = true; return showError('เลขบัตรประจำตัวประชาชนต้องมี 13 หลัก'); }
    var birth = birthValue();
    if (!birth) { form.hidden = false; out.hidden = true; return showError('เลือกวันเกิดให้ครบ วันที่ เดือน และปี พ.ศ.'); }
    busy = true; btn.disabled = true; btn.textContent = 'กำลังตรวจสอบ…';
    fetch('/api/parent/behavior', {
      method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ national_id: id, birth_date: birth, turnstile_token: window.SchoolTurnstile ? SchoolTurnstile.token() : '' })
    }).then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (x) {
        if (!x.ok) { form.hidden = false; out.hidden = true; showError(x.d.error || 'ตรวจสอบไม่สำเร็จ ลองใหม่อีกครั้ง'); return; }
        render(x.d);
      })
      .catch(function () { form.hidden = false; out.hidden = true; showError('เชื่อมต่อไม่ได้ ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่'); })
      .then(function () { busy = false; btn.disabled = false; btn.textContent = 'ตรวจสอบ'; if (window.SchoolTurnstile) SchoolTurnstile.reset(); });
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); submit(); });
})();
