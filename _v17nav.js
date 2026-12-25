/* =========================================================================
   MA.FC CENTRAL SPEC — addon p17 : แยก "โครงการ" ออกจาก "คลังสเปก"  (_v17nav.js)
   1) เปิดหน้าไหน เห็นหน้านั้นหน้าเดียว (เดิมเปิดหมวดจากหน้าโครงการแล้วโครงการค้างต่อท้ายด้านล่าง)
   2) แถบสลับ คลังสเปก / โครงการ อยู่บนสุดของทั้งสองหน้า แทนการ์ดโครงการที่อยู่ล่างสุดของหน้ารวมหมวด
   ========================================================================= */
(function () {
  "use strict";
  if (window.__mafcNav17) return; window.__mafcNav17 = 1;
  var P = ["hero", "hub", "app", "proj"].map(function (i) { return document.getElementById(i); }).filter(Boolean);
  function on(e) { return !e.classList.contains("hidden"); }
  function only(e) { P.forEach(function (x) { if (x !== e && on(x)) x.classList.add("hidden"); }); }
  var css = document.createElement("style");
  css.textContent = "#hub #projCard{display:none!important}" +
    "html.ds4 #proj>.wrap.v17-w{padding-bottom:0!important}#proj.v17-list #mafcP3Bar{display:none!important}#proj #mafcP3Bar{padding:8px var(--gutter,16px) 0;max-width:1280px;margin-inline:auto}" +
    ".v17-seg{display:grid;grid-template-columns:1fr 1fr;gap:4px;max-width:420px;margin:14px 0 4px;padding:4px;border-radius:999px;background:rgba(255,255,255,.12)}" +
    "html.ds4 .v17-seg button{min-height:46px;border:0;border-radius:999px;background:transparent;color:#fff;font:inherit;font-weight:600;font-size:16px;cursor:pointer;padding:0 16px}" +
    "html.ds4 .v17-seg button[aria-current]{background:#fff;color:var(--navy,#062B63)}" +
    ".v17-seg button:focus-visible{outline:3px solid #C1F03A;outline-offset:2px}.v17-seg small{font-size:14px;font-weight:500;opacity:.85;margin-left:6px}" +
    "@media(max-width:720px){.v17-seg{max-width:none}}@media print{.v17-seg{display:none}}";
  document.head.appendChild(css);
  function seg(proj) {
    var n = document.createElement("nav"); n.className = "v17-seg noprint"; n.setAttribute("aria-label", "ส่วนของเว็บ");
    [["คลังสเปก", !proj, function () { window.showHub(); }], ["โครงการ", proj, function () { viewPid = null; window.showProjects(); }]].forEach(function (x, i) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = x[0]; if (x[1]) b.setAttribute("aria-current", "page");
      if (i) { var s = document.createElement("small"); b.appendChild(s); } b.addEventListener("click", x[2]); n.appendChild(b);
    }); return n;
  }
  var hh = document.querySelector("#hub .hubhead"), pb = document.getElementById("projBody");
  if (hh) hh.parentNode.insertBefore(seg(false), hh);
  if (pb) { var w = document.createElement("div"); w.className = "wrap noprint v17-w"; w.appendChild(seg(true)); pb.parentNode.insertBefore(w, pb); }
  function count() { var n = 0; try { n = PROJECTS.length; } catch (_) {} [].forEach.call(document.querySelectorAll(".v17-seg small"), function (s) { var t = n ? String(n) : ""; if (s.textContent !== t) s.textContent = t; }); }
  var mo = new MutationObserver(function (L) {
    var last = null; L.forEach(function (m) { if (/(^|\s)hidden(\s|$)/.test(m.oldValue || "") && on(m.target)) last = m.target; });
    if (last) only(last); count();
  });
  P.forEach(function (e) { mo.observe(e, { attributes: true, attributeFilter: ["class"], attributeOldValue: true }); });
  /* แถบเครื่องมือห้อง: ใช้กับโครงการที่เปิดอยู่เท่านั้น และอยู่ใต้หัวหน้าเว็บ ไม่ลอยอยู่เหนือหัว */
  function tidy() {
    var pj = document.getElementById("proj"), b = document.getElementById("mafcP3Bar"), w = pj.querySelector(".v17-w");
    pj.classList.toggle("v17-list", !pb.querySelector(".pd-top")); if (b && w && w.nextSibling !== b) w.after(b); count();
  }
  if (pb) { new MutationObserver(tidy).observe(pb, { childList: true }); new MutationObserver(tidy).observe(pb.parentNode, { childList: true }); tidy(); }
  var op = P.filter(on); if (op.length > 1) only(op[0]); count();
})();
