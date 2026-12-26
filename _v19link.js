/* MA.FC CENTRAL SPEC — addon p19 : ชี้รหัสสเปกแล้วการ์ดขึ้น กดแล้วเปิดการ์ดเต็ม และลิงก์ #spec=รหัส เปิดการ์ดจากที่อื่น เช่น BOQ */
(function () {
  "use strict"; if (window.__mafcSpecLink) return;
  function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function row(code, cat) {
    var a = null; if (!code) return null;
    for (var i = 0; i < CATS.length; i++) { var c = CATS[i], r = (ROWS[c.id] || []).find(function (x) { return x.code === code; }); if (!r) continue; if (!cat || c.sheet === cat || c.id === cat) return r; a = a || r; }
    return a;
  }
  var tipE = null;
  function box() { if (!tipE) { tipE = document.createElement("div"); tipE.id = "v19tip"; tipE.setAttribute("role", "tooltip"); tipE.hidden = true; } var to = document.querySelector("dialog[open]") || document.body; if (tipE.parentNode !== to) to.appendChild(tipE); return tipE; }
  /* o = {name, boq:{c,i}, code, cat, wait} */
  function tip(x, y, o) {
    var e = box(), r = row(o.code, o.cat), u = r ? window.imgSrc(r) : "", key = JSON.stringify([o.name, o.boq && o.boq.c, o.code, o.wait]);
    if (e.dataset.k !== key) {
      e.dataset.k = key;
      e.innerHTML = '<div>' + (o.name ? "<p><b>" + h(o.name) + "</b></p>" : "") + (o.name ? "<p>" + (o.boq ? '<b class="v19-b">BOQ ' + h(o.boq.c) + "</b> " + h(o.boq.lost ? "ไม่พบบรรทัดในเล่ม" : o.boq.i || "") : '<span class="m">ชิ้นนี้ไม่มีรหัส BOQ</span>') + "</p>" : "") +
        (r ? '<p><b class="v19-c">' + h(r.code) + "</b> " + h(r.desc) + "</p>" + (r.brand || r.size ? '<p class="m">' + h([r.brand, r.size].filter(Boolean).join(" · ")) + "</p>" : "") + (o.wait ? '<p class="m">BOQ หรือเลขรุ่นระบุตัวนี้ ยังรอคนยืนยัน</p>' : "") :
          '<p class="m">' + (o.code ? "ไม่พบรหัส " + h(o.code) + " ในคลัง" : o.skip ? "ข้าม ไม่ใส่สเปก" : "ยังไม่ลิงก์ Central Spec") + "</p>") + "</div>";
      if (u) { var im = document.createElement("span"); im.className = "im"; im.style.backgroundImage = 'url("' + String(u).replace(/["\\\n]/g, encodeURIComponent) + '")'; e.prepend(im); }
    }
    e.hidden = false; var w = e.offsetWidth, t = e.offsetHeight;
    e.style.left = Math.max(8, x + 18 + w > innerWidth - 8 ? x - w - 14 : x + 18) + "px"; e.style.top = Math.max(8, Math.min(y + 14, innerHeight - t - 8)) + "px";
  }
  function home() { var m = document.getElementById("modalHost"); if (m && m.parentNode !== document.body) document.body.appendChild(m); }
  function hide(all) { if (tipE) tipE.hidden = true; if (all) { if (tipE) tipE.remove(); var m = document.getElementById("modalHost"); if (m && m.closest("dialog")) { window.closeModal(); home(); } } }
  var from = null;
  function open(code, cat) {
    var r = row(code, cat); if (!r) { window.toast("ไม่พบรหัส " + code + " ในคลัง"); return false; }
    hide(); from = document.activeElement; var d = document.querySelector("dialog[open]"), m = document.getElementById("modalHost"); if (d) d.appendChild(m); else home();
    window.openDetail(r); var x = m.querySelector(".mclose"); if (x) x.focus({ preventScroll: true });
    if (window.top === window.self && /^https?:/.test(location.protocol)) { var b = document.createElement("button"); b.type = "button"; b.className = "btn ghost v19-cp"; b.textContent = "คัดลอกลิงก์การ์ดนี้"; b.onclick = function () { var u = location.href.split("#")[0] + "#spec=" + encodeURIComponent(code + (cat ? "@" + cat : "")); (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { b.textContent = "คัดลอกแล้ว"; }, function () { b.textContent = u; }); }; var w = m.querySelector(".mrow"); if (w) w.appendChild(b); }
    return true;
  }
  function hit(e) { return e.target.closest && e.target.closest("[data-cs],[data-hov]"); }
  document.addEventListener("pointerover", function (e) { if (e.pointerType !== "mouse") return; var t = hit(e); if (!t) return; var r = t.getBoundingClientRect(); tip(r.left - 18, r.bottom - 6, { code: t.dataset.cs || t.dataset.hov, cat: t.dataset.cat }); });
  document.addEventListener("pointerout", function (e) { var t = hit(e); if (t && !t.contains(e.relatedTarget)) hide(); });
  document.addEventListener("scroll", function () { hide(); }, true);
  document.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest("[data-cs]"); if (!t) return; e.preventDefault(); e.stopPropagation(); open(t.dataset.cs, t.dataset.cat); }, true);
  document.addEventListener("keydown", function (e) {
    var t = e.target; if (e.key === "Enter" && t.dataset && t.dataset.cs && t.tagName !== "BUTTON") { e.preventDefault(); open(t.dataset.cs, t.dataset.cat); }
    if (e.key === "Escape") { var m = document.querySelector("dialog[open] #modalHost .ov"); if (m) { e.preventDefault(); e.stopPropagation(); window.closeModal(); if (from && from.isConnected) from.focus(); } }
  }, true);
  /* รหัสในตารางของโครงการ */
  var base = window.renderProjDetail;
  if (base) window.renderProjDetail = function (p) {
    var o = base.apply(this, arguments);
    try { document.querySelectorAll("#projBody td.code").forEach(function (td) { var c = td.textContent.trim(), it = p && p.items.find(function (x) { return x.code === c; }); if (!it) return; td.dataset.cs = c; td.dataset.cat = it.catId || ""; td.tabIndex = 0; td.setAttribute("role", "button"); }); } catch (_) {}
    return o;
  };
  /* #spec=F13-3 : รอโหลดคลัง (และล็อกอิน) เสร็จก่อนค่อยเปิด */
  var tm = null;
  function byHash() {
    var x = location.hash.match(/[#&]spec=([^&]+)/); clearInterval(tm); if (!x) return; var c; try { c = decodeURIComponent(x[1]); } catch (_) { return; }
    var at = c.indexOf("@"), k = at > 0 ? c.slice(at + 1) : ""; if (at > 0) c = c.slice(0, at); var n = 0; tm = setInterval(function () { if (row(c)) { clearInterval(tm); open(c, k); } else if (LOADED && ++n > 20) { clearInterval(tm); window.toast("ไม่พบรหัส " + c.slice(0, 30) + " ในคลัง"); } }, 500);
  }
  addEventListener("hashchange", byHash); byHash();
  window.__mafcSpecLink = { tip: tip, hide: hide, open: open, row: row };
})();
