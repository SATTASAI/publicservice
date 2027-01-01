/* ปุ่มกลับ: ถ้ามาจากหน้าในระบบเดียวกัน ให้ย้อนกลับหน้าเดิม */
document.querySelector('.m-back').addEventListener('click', (e) => {
  if (history.length > 1 && document.referrer.startsWith(location.origin + '/')) { e.preventDefault(); history.back(); }
});
document.querySelector('.m-print').addEventListener('click', () => window.print());
