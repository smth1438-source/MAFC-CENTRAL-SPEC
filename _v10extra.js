/* =========================================================================
   MA.FC CENTRAL SPEC — addon p10 : บริการเสริม (หน้าเว็บ)  (_v10extra.js)
   -------------------------------------------------------------------------
   E3  กราฟราคาย้อนหลัง  — ในหน้ารายละเอียดวัสดุ · เห็นเฉพาะ MD / PM / CM ที่ล็อกอินด้วยรหัสส่วนตัว
       (คนอื่น = หน้าประวัติราคาแบบรายการเดิม ไม่เปลี่ยน)
   E4  ส่งออก Google Slides — ปุ่มในแถวปุ่มของหน้าโครงการ (.pd-actions) + แถบหน้านำเสนอ (ในแอปเท่านั้น)
       เห็นเฉพาะ MD / PM และเมื่อเซิร์ฟเวอร์ติดตั้ง Extras_V5 แล้ว (me.x มี "slidesExport")
       ถามทุกครั้งว่าจะใส่ราคาไหม (ค่าเริ่มต้น = ไม่ใส่)
   ไม่แตะเครื่องยนต์เดิม: ทับ openPriceHistory / ห่อ openDetail (global) · ปุ่มเพิ่มผ่าน DOM
   ทุกข้อความจากเซิร์ฟเวอร์/ชีต ผ่าน esc() ก่อนเข้า innerHTML เสมอ
   ========================================================================= */
(function () {
  "use strict";
  if (window.__mafcX10) return;
  window.__mafcX10 = 1;

  var CHART_ROLES = { MD: 1, PM: 1, CM: 1 };
  var SLIDES_ROLES = { MD: 1, PM: 1 };
  var FOLDER = "Central Spec · ไฟล์นำเสนอ";
  var MAX_ITEMS = 200;   /* ตรงกับ Extras_V5.gs (Apps Script รันได้ไม่เกิน 6 นาที) */
  var TH_MON = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  var DAY = 864e5;

  /* ---------- ตัวช่วย ---------- */
  function E(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function say(msg) { try { if (typeof toast === "function") toast(msg); } catch (_) {} }
  function reduced() { try { return !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (_) { return false; } }
  function apps() { try { return typeof MODE !== "undefined" && MODE === "apps"; } catch (_) { return false; } }
  function cfg() { try { return typeof CFG !== "undefined" && CFG ? CFG : {}; } catch (_) { return {}; } }
  function authNow() {
    try { var s = window.__mafcAuthState && window.__mafcAuthState(); return s && s.state === "in" && s.auth ? s.auth : null; } catch (_) { return null; }
  }
  function canChart() { var a = authNow(); return !!(a && !a.legacy && CHART_ROLES[a.role]); }
  function canSlides() {
    var a = authNow();
    return !!(a && !a.legacy && SLIDES_ROLES[a.role] && a.x && a.x.indexOf && a.x.indexOf("slidesExport") >= 0 && apps() && cfg().token);
  }

  function pnum(v) {
    if (typeof v === "number") return isFinite(v) ? v : NaN;
    var s = String(v == null ? "" : v).replace(/[,\s฿]/g, "");
    return /^-?\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN;
  }
  /* วันที่: dd/mm/yyyy · dd/mm/yy (≥40 = พ.ศ. 25xx · <40 = ค.ศ. 20xx) · yyyy-mm-dd · ISO มีเขตเวลา · ปี พ.ศ. → ค.ศ.
     วัน/เดือนที่เป็นไปไม่ได้ = ไม่ใช่วันที่ (ไม่เดาแบบอเมริกัน) — ตรงกับ Extras_V5.gs */
  function ymd(y, mo, da, h, mi) {
    if (y > 2400) y -= 543;
    if (!(mo >= 1 && mo <= 12 && da >= 1 && da <= 31 && y >= 1900 && y <= 2200)) return null;
    var d = new Date(y, mo - 1, da, h || 0, mi || 0);
    return d.getFullYear() === y && d.getMonth() === mo - 1 && d.getDate() === da ? d : null;
  }
  function pdate(v) {
    if (v == null || v === "") return null;
    if (typeof v === "number") { var dn = new Date(v); return isNaN(dn.getTime()) ? null : dn; }
    var s = String(v).trim(), m, y;
    if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?!\d)(?:[ T,]+(\d{1,2}):(\d{2}))?/))) {
      y = +m[3]; if (m[3].length === 2) y = y >= 40 ? 2500 + y : 2000 + y;
      return ymd(y, +m[2], +m[1], +(m[4] || 0), +(m[5] || 0));
    }
    if (/^\d{4}-\d{2}-\d{2}T[\d:.]+(Z|[+\-]\d{2}:?\d{2})$/.test(s)) {
      var z = new Date(s); if (isNaN(z.getTime())) return null;
      if (z.getFullYear() > 2400) z.setFullYear(z.getFullYear() - 543);
      return z;
    }
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)(?:[ T](\d{1,2}):(\d{2}))?/))) return ymd(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0));
    return null;
  }
  function thDate(d, withTime) {
    if (!d) return "";
    var s = d.getDate() + " " + TH_MON[d.getMonth()] + " " + String((d.getFullYear() + 543) % 100).replace(/^(\d)$/, "0$1");
    if (withTime && (d.getHours() || d.getMinutes())) s += " " + ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + " น.";
    return s;
  }
  function money(v) {
    var neg = v < 0, s = Math.abs(Math.round(v * 100) / 100).toFixed(2).split(".");
    return (neg ? "-" : "") + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + s[1];
  }
  /* รูปแบบเดียวกับชั้นหน้าตา (_v9ds): ตัวเลขหลัก + สตางค์จาง + ฿ */
  function moneyHTML(v) {
    var p = money(v).split(".");
    return '<span class="ds4-num"><span class="ds4-int">' + p[0] + '</span><span class="ds4-dec">.' + p[1] + '</span><span class="ds4-cur"> ฿</span></span>';
  }
  function tickLabel(v, step) {
    var s = step >= 1 ? String(Math.round(v)) : (Math.round(v * 100) / 100).toFixed(2);
    var p = s.split("."); p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return p.join(".");
  }
  function changeText(cur, prev) {
    if (!isFinite(prev) || !isFinite(cur)) return "";
    var dlt = cur - prev;
    if (Math.abs(dlt) < 0.005) return "เท่าเดิม";
    var pct = prev ? " (" + (dlt > 0 ? "+" : "−") + Math.abs(dlt / prev * 100).toFixed(1) + "%)" : "";
    return (dlt > 0 ? "เพิ่ม " : "ลด ") + money(Math.abs(dlt)) + " ฿" + pct;
  }

  /* =====================================================================
     E3 · กราฟราคาย้อนหลัง
     ===================================================================== */
  function series(log) {
    var pts = [];
    (log || []).forEach(function (h, i) {
      if (!h || typeof h !== "object") return;
      var v = pnum(h.newP); if (!isFinite(v)) return;
      pts.push({ t: pdate(h.time), v: v, o: pnum(h.oldP), u: String(h.user == null ? "" : h.user).slice(0, 60), raw: String(h.time == null ? "" : h.time).slice(0, 16), i: i });
    });
    var allT = pts.length > 0 && pts.every(function (p) { return !!p.t; });
    if (allT) pts.sort(function (a, b) { return (a.t - b.t) || (a.i - b.i); });
    pts.forEach(function (p, k) { p.prev = k ? pts[k - 1].v : p.o; });
    return { pts: pts, allT: allT, start: pts.length ? pts[0].o : NaN };
  }
  function whenOf(p) { return p.t ? thDate(p.t, true) : (p.raw || "ครั้งที่ " + (p.i + 1)); }
  function pointText(p) {
    var parts = [whenOf(p), "ราคา " + money(p.v) + " บาท"], c = changeText(p.v, p.prev);
    if (c) parts.push(c);
    if (p.u) parts.push("โดย " + p.u);
    return parts.join(" · ");
  }
  function summaryText(code, S) {
    var pts = S.pts, last = pts[pts.length - 1], vals = pts.map(function (p) { return p.v; });
    if (isFinite(S.start)) vals.push(S.start);
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    return "กราฟราคา " + code + ": เปลี่ยน " + pts.length + " ครั้ง" + (pts[0].t ? " ตั้งแต่ " + thDate(pts[0].t) : "") +
      " · ล่าสุด " + money(last.v) + " บาท" + (last.t ? " (" + thDate(last.t) + ")" : "") +
      " · ต่ำสุด " + money(lo) + " สูงสุด " + money(hi) + " · กดลูกศรซ้าย-ขวาเพื่อดูทีละครั้ง";
  }

  function niceScale(lo, hi, n) {
    if (!(hi > lo)) { var pad = Math.abs(hi) * 0.1 || 1; lo -= pad; hi += pad; }
    var raw = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), f = raw / mag;
    var st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
    var a = Math.floor(lo / st) * st, b = Math.ceil(hi / st) * st;
    if (lo >= 0 && a < 0) a = 0;
    if (b === a) b = a + st;
    var ticks = []; for (var i = 0; i <= 20; i++) { var v = a + i * st; if (v > b + st / 2) break; ticks.push(Math.round(v * 1e6) / 1e6); }   /* นับตามลำดับ (ไม่บวกสะสม) กันวนไม่จบ */
    return { lo: a, hi: b, step: st, ticks: ticks };
  }

  /* วาดกราฟขั้นบันได (ราคาคงอยู่จนกว่าจะเปลี่ยนครั้งถัดไป) ลงใน box.x10-chart ตามความกว้างจริง */
  function drawChart(box, S) {
    var pts = S.pts, n = pts.length;
    var W = Math.max(260, Math.round(box.clientWidth || 520)), H = W < 420 ? 180 : 210;
    var vals = pts.map(function (p) { return p.v; }), hasStart = isFinite(S.start);
    if (hasStart) vals.push(S.start);
    var sc = niceScale(Math.min.apply(null, vals), Math.max.apply(null, vals), W < 420 ? 3 : 4);
    var labW = 0; sc.ticks.forEach(function (t) { labW = Math.max(labW, tickLabel(t, sc.step).length); });
    var M = { l: Math.max(36, labW * 7.2 + 12), r: 14, t: 14, b: 28 };
    var pw = W - M.l - M.r, ph = H - M.t - M.b;
    var now = Date.now(), x0, x1, xs = [], xEnd, xStart;
    if (S.allT) {
      var a = pts[0].t.getTime(), b = Math.max(now, pts[n - 1].t.getTime());
      var span = Math.max(b - a, 14 * DAY), lead = span * (hasStart ? 0.1 : 0.02);
      x1 = b; x0 = b - span - lead;   /* ขวาสุด = วันนี้เสมอ · ช่วงสั้นกว่า 14 วัน = เผื่อทางซ้าย */
      var fx = function (t) { return M.l + (t - x0) / (x1 - x0) * pw; };
      pts.forEach(function (p) { xs.push(fx(p.t.getTime())); });
      xStart = fx(x0); xEnd = fx(b);
    } else {
      var gap = pw / (n + (hasStart ? 0.6 : 0.2));
      pts.forEach(function (p, k) { xs.push(M.l + (k + (hasStart ? 0.6 : 0.1)) * gap); });
      xStart = M.l; xEnd = M.l + pw;
    }
    function fy(v) { return M.t + (1 - (v - sc.lo) / (sc.hi - sc.lo)) * ph; }
    function r1(v) { return Math.round(v * 10) / 10; }

    var svg = [];
    svg.push('<svg viewBox="0 0 ' + W + " " + H + '" width="' + W + '" height="' + H + '" aria-hidden="true" focusable="false">');
    /* เส้นตาราง + ป้ายแกนตั้ง (จาง) */
    sc.ticks.forEach(function (t) {
      var y = r1(fy(t));
      svg.push('<line x1="' + M.l + '" x2="' + (W - M.r) + '" y1="' + y + '" y2="' + y + '" class="x10-grid"/>');
      svg.push('<text x="' + (M.l - 8) + '" y="' + (y + 4) + '" text-anchor="end" class="x10-ax">' + tickLabel(t, sc.step) + "</text>");
    });
    /* ป้ายแกนนอน: วันแรก · (กลาง) · วันนี้ */
    if (S.allT) {
      /* ป้ายแกนนอน: ซ้ายสุด = วันที่ต้นช่วง · ขวาสุด = วันนี้ · กลาง = จุดกลาง (ถ้าไม่ชนสองข้าง) */
      svg.push('<text x="' + M.l + '" y="' + (H - 8) + '" class="x10-ax">' + E(thDate(new Date(x0))) + "</text>");
      svg.push('<text x="' + r1(xEnd) + '" y="' + (H - 8) + '" text-anchor="end" class="x10-ax">วันนี้</text>');
      if (W >= 420 && n > 2) {
        var mid = pts[Math.floor(n / 2)], mx = xs[Math.floor(n / 2)];
        if (mx - M.l > 100 && xEnd - mx > 90) svg.push('<text x="' + r1(mx) + '" y="' + (H - 8) + '" text-anchor="middle" class="x10-ax">' + E(thDate(mid.t)) + "</text>");
      }
    } else {
      svg.push('<text x="' + M.l + '" y="' + (H - 8) + '" class="x10-ax">ครั้งแรก</text><text x="' + (W - M.r) + '" y="' + (H - 8) + '" text-anchor="end" class="x10-ax">ล่าสุด</text>');
    }
    /* ช่วงก่อนบันทึกครั้งแรก (ราคาเดิม) = เส้นประจาง */
    if (hasStart) svg.push('<path d="M' + r1(xStart) + " " + r1(fy(S.start)) + "H" + r1(xs[0]) + "V" + r1(fy(pts[0].v)) + '" class="x10-pre"/>');
    /* เส้นราคา: ขั้นบันได */
    var d = "M" + r1(xs[0]) + " " + r1(fy(pts[0].v));
    for (var k = 1; k < n; k++) d += "H" + r1(xs[k]) + "V" + r1(fy(pts[k].v));
    d += "H" + r1(Math.max(xEnd, xs[n - 1]));
    svg.push('<path d="' + d + '" class="x10-line"/>');
    svg.push('<line class="x10-cross" x1="0" x2="0" y1="' + M.t + '" y2="' + (M.t + ph) + '" visibility="hidden"/>');
    /* จุดที่ราคาเปลี่ยน (ถ้าไม่หนาแน่นเกิน) · จุดล่าสุด = มะนาวขอบ navy */
    if (n <= 60) for (k = 0; k < n - 1; k++) svg.push('<circle cx="' + r1(xs[k]) + '" cy="' + r1(fy(pts[k].v)) + '" r="4" class="x10-dot"/>');
    var lx = xs[n - 1], ly = fy(pts[n - 1].v);
    svg.push('<circle cx="' + r1(lx) + '" cy="' + r1(ly) + '" r="6" class="x10-now"/>');
    svg.push('<circle class="x10-hl" r="6" cx="0" cy="0" visibility="hidden"/>');
    /* ป้ายตรงจุดล่าสุดจุดเดียว (ไม่ใส่ตัวเลขทุกจุด) */
    var lab = money(pts[n - 1].v) + " ฿", right = lx + 10 + lab.length * 7.4 < W - M.r;
    var ty = ly - 12 < M.t + 10 ? ly + 22 : ly - 12;
    svg.push('<text x="' + r1(right ? lx + 10 : lx - 10) + '" y="' + r1(ty) + '" text-anchor="' + (right ? "start" : "end") + '" class="x10-lab">' + E(lab) + "</text>");
    svg.push('<rect class="x10-hit" x="' + M.l + '" y="0" width="' + pw + '" height="' + H + '" fill="transparent"/>');
    svg.push("</svg>");

    box.innerHTML = svg.join("") + '<div class="x10-tip" hidden></div>';
    box.__x10 = { xs: xs, ys: pts.map(function (p) { return fy(p.v); }), W: W, H: H, pts: pts, allT: S.allT, start: S.start };
    var keep = box.__x10act;
    if (keep != null && keep < n && (box === document.activeElement || box.__x10hover)) show(box, keep);
  }

  function show(box, i) {
    var G = box.__x10; if (!G) return;
    i = Math.max(0, Math.min(G.pts.length - 1, i));
    box.__x10act = i;
    var x = G.xs[i], y = G.ys[i], p = G.pts[i];
    var cr = $(".x10-cross", box), hl = $(".x10-hl", box), tip = $(".x10-tip", box);
    if (cr) { cr.setAttribute("x1", x); cr.setAttribute("x2", x); cr.setAttribute("visibility", "visible"); }
    if (hl) { hl.setAttribute("cx", x); hl.setAttribute("cy", y); hl.setAttribute("visibility", i === G.pts.length - 1 ? "hidden" : "visible"); }
    if (tip) {
      var c = changeText(p.v, p.prev);
      tip.innerHTML = '<span class="x10-tip-d">' + E(whenOf(p)) + "</span>" +
        '<span class="x10-tip-v">' + moneyHTML(p.v) + "</span>" +
        (c ? '<span class="x10-tip-c">' + E(c) + "</span>" : "") +
        (p.u ? '<span class="x10-tip-u">โดย ' + E(p.u) + "</span>" : "");
      tip.hidden = false;
      var sx = box.clientWidth / G.W || 1, tw = tip.offsetWidth, th = tip.offsetHeight;
      var left = Math.max(0, Math.min(box.clientWidth - tw, x * sx - tw / 2));
      var top = y * sx - th - 14; if (top < 0) top = y * sx + 14;
      tip.style.left = Math.round(left) + "px"; tip.style.top = Math.round(top) + "px";
    }
    var live = box.parentNode && $(".x10-live", box.parentNode);
    if (live && box === document.activeElement) live.textContent = pointText(p);
  }
  function hide(box) {
    var cr = $(".x10-cross", box), hl = $(".x10-hl", box), tip = $(".x10-tip", box);
    if (cr) cr.setAttribute("visibility", "hidden");
    if (hl) hl.setAttribute("visibility", "hidden");
    if (tip) tip.hidden = true;
  }
  function nearest(box, clientX) {
    var G = box.__x10; if (!G) return -1;
    var r = box.getBoundingClientRect(), x = (clientX - r.left) / ((r.width / G.W) || 1), best = 0, bd = Infinity;
    G.xs.forEach(function (v, k) { var dd = Math.abs(v - x); if (dd < bd) { bd = dd; best = k; } });
    return best;
  }
  function wireChart(box, S) {
    box.addEventListener("pointermove", function (e) { box.__x10hover = 1; var i = nearest(box, e.clientX); if (i >= 0) show(box, i); });
    box.addEventListener("pointerdown", function (e) { box.__x10hover = 1; var i = nearest(box, e.clientX); if (i >= 0) show(box, i); });
    box.addEventListener("pointerleave", function () { box.__x10hover = 0; if (box !== document.activeElement) { hide(box); box.__x10act = null; } });
    box.addEventListener("focus", function () { show(box, box.__x10act != null ? box.__x10act : S.pts.length - 1); });
    box.addEventListener("blur", function () { if (!box.__x10hover) { hide(box); box.__x10act = null; } });
    box.addEventListener("keydown", function (e) {
      var i = box.__x10act != null ? box.__x10act : S.pts.length - 1, n = S.pts.length;
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") i--;
      else if (e.key === "ArrowRight" || e.key === "ArrowUp") i++;
      else if (e.key === "Home") i = 0;
      else if (e.key === "End") i = n - 1;
      else if (e.key === "Escape") { var tp = $(".x10-tip", box); if (tp && !tp.hidden) { e.stopPropagation(); hide(box); } return; }
      else return;
      e.preventDefault(); e.stopPropagation();
      show(box, i);
    });
    var t = null;
    function onResize() { clearTimeout(t); t = setTimeout(function () { if (!document.body.contains(box)) { window.removeEventListener("resize", onResize); return; } drawChart(box, S); }, 120); }
    window.addEventListener("resize", onResize);
  }

  function listHTML(S) {
    var rows = S.pts.slice().reverse().map(function (p) {
      var when = p.t ? E(thDate(p.t)) + (p.t.getHours() || p.t.getMinutes() ? '<span class="x10-tm">' + ("0" + p.t.getHours()).slice(-2) + ":" + ("0" + p.t.getMinutes()).slice(-2) + " น.</span>" : "") : E(whenOf(p));
      return '<tr><td class="x10-when">' + when + "</td><td class=\"x10-num\">" + (isFinite(p.prev) ? moneyHTML(p.prev) : "—") + "</td>" +
        '<td class="x10-num"><b>' + moneyHTML(p.v) + "</b></td><td>" + E(changeText(p.v, p.prev) || "—") + "</td><td>" + E(p.u || "—") + "</td></tr>";
    }).join("");
    return '<details class="x10-list"><summary>ดูเป็นรายการ (' + S.pts.length + " ครั้ง)</summary>" +
      '<div class="x10-tblwrap"><table class="x10-tbl"><thead><tr><th scope="col">วันที่</th><th scope="col">ราคาเดิม</th><th scope="col">ราคาใหม่</th><th scope="col">เปลี่ยน</th><th scope="col">โดย</th></tr></thead><tbody>' + rows + "</tbody></table></div></details>";
  }

  /* เติมเนื้อหาประวัติราคาลง host (ใช้ทั้งในหน้ารายละเอียด และหน้าต่างประวัติราคา) */
  function renderHistory(host, r, log) {
    var S = series(log);
    if (!S.pts.length) { host.innerHTML = '<p class="x10-empty">ยังไม่มีประวัติการเปลี่ยนราคา</p>'; return; }
    var pts = S.pts, last = pts[pts.length - 1], first = isFinite(S.start) ? S.start : pts[0].v;
    var tot = changeText(last.v, first);
    host.innerHTML =
      '<div class="x10-stat"><span>ล่าสุด <b>' + moneyHTML(last.v) + "</b></span>" +
      "<span>เปลี่ยน " + pts.length + " ครั้ง" + (pts[0].t ? " ตั้งแต่ " + E(thDate(pts[0].t)) : "") + "</span>" +
      (tot && tot !== "เท่าเดิม" ? "<span>รวม " + E(tot) + "</span>" : "") + "</div>" +
      '<div class="x10-chart" tabindex="0" role="group" aria-roledescription="กราฟ" aria-label="' + E(summaryText(r.code, S)) + '"></div>' +
      '<p class="x10-live" aria-live="polite"></p>' + listHTML(S);
    var box = $(".x10-chart", host);
    drawChart(box, S);
    wireChart(box, S);
  }

  var CACHE = {};
  function fetchLog(code) {
    var c = CACHE[code];
    if (c && Date.now() - c.at < 30000) return Promise.resolve(c.log);
    if (typeof window.jsonp !== "function" || !cfg().url) return Promise.reject(new Error("ยังไม่ได้เชื่อมต่อ"));
    var qs = "action=priceLog&code=" + encodeURIComponent(code);
    return window.jsonp(cfg().url + "?" + qs, 15000).then(function (res) {
      if (res && res.ok === false) throw new Error(res.error || "อ่านประวัติราคาไม่สำเร็จ");
      var log = res && Array.isArray(res.log) ? res.log : [];
      CACHE[code] = { at: Date.now(), log: log };
      return log;
    });
  }
  function loadInto(host, r) {
    host.innerHTML = '<p class="x10-empty" role="status">กำลังโหลดประวัติราคา…</p>';
    return fetchLog(r.code).then(function (log) { if (document.body.contains(host)) renderHistory(host, r, log); })
      .catch(function (e) {
        if (!document.body.contains(host)) return;
        host.innerHTML = '<p class="x10-empty" role="alert">โหลดประวัติราคาไม่ได้ — ' + E(e && e.message || "ลองใหม่อีกครั้ง") + '</p><button type="button" class="btn ghost x10-retry">ลองอีกครั้ง</button>';
        var b = $(".x10-retry", host); if (b) b.onclick = function () { delete CACHE[r.code]; loadInto(host, r); };
      });
  }

  /* หน้าต่างประวัติราคา (เดิมเป็นรายการ) → กราฟ + รายการ สำหรับ MD/PM/CM */
  var origHistory = window.openPriceHistory;
  if (typeof origHistory === "function" && !origHistory.__x10) {
    var openHistory = function (r) {
      if (!r || !canChart() || !apps()) return origHistory.apply(this, arguments);
      modal("<h3>ประวัติราคา " + E(r.code) + '</h3><div class="x10-ph x10-ph-modal"></div><div class="mrow"><button type="button" class="btn mclose">ปิด</button></div>');
      var host = $("#modalHost .x10-ph"); if (host) loadInto(host, r);
    };
    openHistory.__x10 = 1;
    window.openPriceHistory = openHistory;
  }

  /* หน้ารายละเอียดวัสดุ: ปุ่ม "ประวัติราคา" → เปิด/ปิดส่วน "ราคาย้อนหลัง" ในหน้าเดียวกัน (โหลดเมื่อกดเท่านั้น) */
  var origDetail = window.openDetail;
  if (typeof origDetail === "function" && !origDetail.__x10) {
    var openDetail2 = function (r) {
      var out = origDetail.apply(this, arguments);
      try { if (r && canChart() && apps()) augmentDetail(r); } catch (e) { if (window.console) console.warn("[x10]", e); }
      return out;
    };
    openDetail2.__x10 = 1;
    window.openDetail = openDetail2;
  }
  function augmentDetail(r) {
    var btn = $("#modalHost #mPrice"); if (!btn || btn.__x10) return;
    btn.__x10 = 1;
    var row = btn;   /* แถวลูกตรงของ .modal ที่มีปุ่มนี้ (แถวลิงก์ + QR) */
    while (row.parentNode && !(row.parentNode.classList && row.parentNode.classList.contains("modal"))) row = row.parentNode;
    if (!row.parentNode) row = null;
    var sec = document.createElement("section");
    sec.className = "x10-ph"; sec.id = "x10ph"; sec.hidden = true;
    sec.setAttribute("aria-labelledby", "x10phH");
    sec.innerHTML = '<h4 id="x10phH">ราคาย้อนหลัง</h4><div class="x10-body"></div>';
    if (row && row.parentNode) row.parentNode.insertBefore(sec, row.nextSibling); else btn.parentNode.appendChild(sec);
    btn.textContent = "";
    btn.appendChild(icon('<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 6-6"/>'));
    btn.appendChild(document.createTextNode(" ราคาย้อนหลัง"));
    btn.setAttribute("data-ds4e", "1");
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", "x10ph");
    var loaded = false;
    btn.onclick = function () {
      var open = sec.hidden;
      sec.hidden = !open;
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open && !loaded) { loaded = true; loadInto($(".x10-body", sec), r); }
      else if (open) { var bx = $(".x10-chart", sec); if (bx && bx.__x10 && Math.abs(bx.clientWidth - bx.__x10.W) > 2) drawChart(bx, { pts: bx.__x10.pts, allT: bx.__x10.allT, start: bx.__x10.start }); }
      if (open) { try { sec.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" }); } catch (_) {} }
    };
  }
  function icon(paths, size) {
    var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size || 18); s.setAttribute("height", size || 18);
    s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.8");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    s.innerHTML = paths;
    return s;
  }

  /* =====================================================================
     E4 · ส่งออก Google Slides
     ===================================================================== */
  var SLIDES_ICON = '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v4M8 20h8M7 8h6M7 11h10"/>';
  var busy = false, lastResult = null;

  function currentProject() {
    try { if (typeof curProj === "function") return curProj(); } catch (_) {}
    return null;
  }
  function slimPayload(p, price) {
    var obj;
    if (typeof window.__mafcPresPayload === "function") obj = window.__mafcPresPayload(p, price);
    else {
      obj = { name: p.name, stage: p.stage, cover: p.cover || {}, rooms: p.rooms || [], items: (p.items || []).map(function (it) {
        var x = {}; ["catCode", "catName", "section", "code", "desc", "size", "brand", "grade", "link", "img", "location", "qty", "unit"].forEach(function (k) { if (it && it[k] != null && it[k] !== "") x[k] = it[k]; });
        if (price && it && it.price != null && it.price !== "") x.price = it.price;
        return x;
      }) };
    }
    /* รูปที่ไม่ใช่ https (เช่น data:) ไม่ส่ง — เซิร์ฟเวอร์ไม่ใช้ และทำให้คำขอใหญ่เกิน */
    function okImg(u) { return typeof u === "string" && /^https:\/\//i.test(u) ? u : ""; }
    var cover = {}; for (var k in (obj.cover || {})) if (obj.cover.hasOwnProperty(k)) cover[k] = obj.cover[k];
    if (cover.coverImg) cover.coverImg = okImg(cover.coverImg);
    obj.cover = cover;
    obj.rooms = (obj.rooms || []).map(function (r) { var o = {}; for (var k2 in r) if (r.hasOwnProperty(k2)) o[k2] = r[k2]; if (o.img) o.img = okImg(o.img); return o; });
    obj.items = (obj.items || []).map(function (it) { if (it.img) it.img = okImg(it.img); return it; });
    return obj;
  }

  function askSlides() {
    if (busy) { say("กำลังสร้างไฟล์อยู่ รอสักครู่"); return; }
    if (!canSlides()) { say("ส่งออก Google Slides ได้เฉพาะ MD / PM ที่เข้าสู่ระบบ"); return; }
    var p = currentProject();
    if (!p) { say("เลือกโครงการก่อน"); return; }
    var n = (p.items || []).length;
    if (!n) { say("โครงการนี้ยังไม่มีรายการ"); return; }
    if (n > MAX_ITEMS) { say("รายการเกิน " + MAX_ITEMS + " รายการ — แบ่งโครงการก่อนส่งออก"); return; }
    modal('<h3>ส่งออกเป็น Google Slides</h3>' +
      '<p class="x10-p">โครงการ <b>' + E(p.name || "ไม่มีชื่อ") + "</b> · " + n + " รายการ</p>" +
      '<p class="x10-p"><b>จะใส่ราคาในไฟล์นี้ไหม?</b></p>' +
      '<p class="x10-note">ไฟล์จะเก็บใน Google Drive ของบัญชีที่ติดตั้งระบบ โฟลเดอร์ “' + E(FOLDER) + '” — ไม่แชร์ให้ใครอัตโนมัติ · ไม่มีเบอร์เซลล์และค่าแรง</p>' +
      '<div class="mrow" style="flex-wrap:wrap"><button type="button" class="btn ghost mclose">ยกเลิก</button>' +
      '<button type="button" class="btn ghost" id="x10WithPrice">ใส่ราคา</button>' +
      '<button type="button" class="btn" id="x10NoPrice">ไม่ใส่ราคา (แนะนำ)</button></div>');
    $("#x10NoPrice").onclick = function () { runSlides(p, false); };
    $("#x10WithPrice").onclick = function () { runSlides(p, true); };
    try { $("#x10NoPrice").focus(); } catch (_) {}
  }

  function postSlides(p, price) {
    var c = cfg();
    if (!c.url || !c.token) return Promise.reject(new Error("ต้องเข้าสู่ระบบก่อน"));
    var body = JSON.stringify({ fn: "slidesExport", token: c.token, project: slimPayload(p, price), price: price ? 1 : 0 });
    var req = window.fetch(c.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: body })
      .then(function (r) { return r.text(); }, function () { throw new Error("เชื่อมต่อไม่ได้ ลองใหม่"); })
      .then(function (t) {
        try { return JSON.parse(t); }
        catch (_) { throw new Error("เซิร์ฟเวอร์ตอบกลับผิดรูปแบบ — ถ้าเพิ่งติดตั้งบริการเสริม ให้เจ้าของระบบรัน extras5_install แล้ว Deploy ใหม่"); }
      });
    /* เซิร์ฟเวอร์หยุดใส่รายการเองที่ 4.5 นาที (Apps Script รันได้ไม่เกิน 6 นาที) → รอได้ถึง 5.5 นาที */
    var timer = new Promise(function (_, rej) { setTimeout(function () { rej(new Error("รอนานเกินไป — ไฟล์อาจสร้างเสร็จแล้ว ให้เจ้าของระบบดูในโฟลเดอร์ “" + FOLDER + "” ก่อนกดใหม่")); }, 330000); });
    return Promise.race([req, timer]).then(function (j) {
      if (!j || j.ok !== true || !j.data) throw new Error((j && j.error) || "ส่งออกไม่สำเร็จ");
      if (!/^https:\/\/docs\.google\.com\//.test(String(j.data.url || ""))) throw new Error("ได้ลิงก์ไฟล์ไม่ถูกต้อง");
      return j.data;
    });
  }

  function runSlides(p, price) {
    if (busy) return;
    busy = true;
    var t0 = Date.now();
    modal('<h3>กำลังสร้างสไลด์…</h3><div class="x10-prog" role="status" aria-live="polite"><span class="x10-spin" aria-hidden="true"></span>' +
      '<span>กำลังสร้างไฟล์ ' + (price ? "แบบมีราคา" : "แบบไม่มีราคา") + ' — ใช้เวลาประมาณ 1–5 นาที ตามจำนวนรายการ</span></div>' +
      '<p class="x10-note" id="x10Elapsed">ปิดหน้าต่างนี้ได้ ไฟล์จะสร้างต่อ และจะแจ้งเมื่อเสร็จ</p>');
    var tick = setInterval(function () {
      var el = $("#x10Elapsed");
      if (el) el.textContent = "ผ่านไป " + Math.round((Date.now() - t0) / 1000) + " วินาที · ปิดหน้าต่างนี้ได้ ไฟล์จะสร้างต่อ และจะแจ้งเมื่อเสร็จ";
    }, 1000);
    var stillOurs = function () { return !!$("#modalHost .x10-prog"); };
    postSlides(p, price).then(function (d) {
      lastResult = d;
      var mine = stillOurs();
      if (mine || !$("#modalHost .ov")) showResult(d);
      else say("สร้างไฟล์ Google Slides แล้ว");
    }, function (e) {
      var msg = (e && e.message) || "ส่งออกไม่สำเร็จ";
      if (stillOurs() || !$("#modalHost .ov")) showError(p, price, msg);
      else say("ส่งออก Google Slides ไม่สำเร็จ: " + msg);
    }).then(function () { busy = false; clearInterval(tick); });
  }
  function showResult(d) {
    modal('<h3>สร้างไฟล์แล้ว</h3>' +
      '<p class="x10-p"><b>' + E(d.name || "ไฟล์นำเสนอ") + "</b></p>" +
      '<p class="x10-p">' + (+d.slides || 0) + " สไลด์ · " + (d.price ? "มีราคา" : "ไม่มีราคา") + "</p>" +
      (d.partial ? '<p class="x10-p x10-warn" role="alert"><b>ไฟล์ไม่ครบ:</b> ใส่ได้ ' + (+d.done || 0) + " จาก " + (+d.total || 0) + " รายการ (หมดเวลา) — แบ่งโครงการแล้วส่งออกใหม่</p>" : "") +
      '<p class="x10-note">เก็บที่โฟลเดอร์ “' + E(d.folder || FOLDER) + '” ใน Google Drive ของระบบ · ถ้าเปิดไม่ได้ ให้เจ้าของระบบแชร์ <b>ไฟล์นี้</b> ให้คุณ (อย่าเปิดลิงก์ทั้งโฟลเดอร์ เพราะบางไฟล์มีราคา)</p>' +
      '<div class="mrow" style="flex-wrap:wrap"><button type="button" class="btn ghost mclose">ปิด</button>' +
      '<a class="btn" id="x10Open" href="' + E(d.url) + '" target="_blank" rel="noopener noreferrer">เปิดใน Google Slides</a></div>');
    try { $("#x10Open").focus(); } catch (_) {}
  }
  function showError(p, price, msg) {
    modal('<h3>ส่งออกไม่สำเร็จ</h3><p class="x10-p" role="alert">' + E(msg) + "</p>" +
      '<div class="mrow" style="flex-wrap:wrap"><button type="button" class="btn ghost mclose">ปิด</button><button type="button" class="btn" id="x10Retry">ลองอีกครั้ง</button></div>');
    $("#x10Retry").onclick = function () { runSlides(p, price); };
  }

  /* ปุ่ม: หน้าโครงการ (ข้าง "ส่งออกแบบนำเสนอ") + แถบหน้านำเสนอนิตยสาร (ในแอปเท่านั้น) */
  function placeButtons() {
    var ok = canSlides();
    var pa = $("#projBody .pd-actions"), b1 = $("#x10SlidesBtn");
    if (ok && pa && !b1) {
      b1 = document.createElement("button");
      b1.type = "button"; b1.id = "x10SlidesBtn"; b1.className = "btn ghost x10-sbtn";
      b1.setAttribute("data-ds4e", "1");
      b1.appendChild(icon(SLIDES_ICON));
      b1.appendChild(document.createTextNode(" ส่งออก Google Slides"));
      b1.onclick = askSlides;
      pa.appendChild(b1);
    } else if (!ok && b1) b1.remove();
    var bar = $("#presDeck.ds4-mag .mbar"), client = /pres=/.test(location.hash || ""), b2 = $("#x10SlidesDeck");
    if (ok && bar && !client && !b2) {
      b2 = document.createElement("button");
      b2.type = "button"; b2.id = "x10SlidesDeck"; b2.className = "mtb";
      b2.setAttribute("aria-label", "ส่งออก Google Slides"); b2.setAttribute("title", "ส่งออก Google Slides");
      b2.appendChild(icon(SLIDES_ICON, 20));
      b2.onclick = askSlides;
      var pr = $("#presPrint", bar);
      bar.insertBefore(b2, pr || bar.firstChild);
    } else if (!ok && b2) b2.remove();
  }

  /* ---------- สไตล์ (ใช้โทเคนของแม่บท · มีค่าสำรอง) ---------- */
  var css = [
    ".x10-ph{scroll-margin:84px 0 96px;margin-top:14px;border:1px solid var(--hair,#E3E0D8);border-radius:var(--r-lg,18px);padding:16px;background:var(--card,#fff)}",
    ".x10-ph[hidden]{display:none}",
    ".x10-ph-modal{border:0;padding:0;margin:0}",
    ".x10-ph h4{margin:0 0 6px;font-family:var(--font-display,inherit);font-size:16px;font-weight:700;color:var(--navy,#062B63)}",
    ".x10-stat{display:flex;flex-wrap:wrap;gap:2px 16px;font-size:14px;color:var(--ink-2,#3C4149);margin:0 0 8px}",
    ".x10-stat b{color:var(--ink,#16181D);font-weight:700}",
    ".x10-chart{position:relative;border-radius:12px;touch-action:pan-y;cursor:crosshair}",
    ".x10-chart svg{display:block;width:100%;height:auto;overflow:visible}",
    ".x10-grid{stroke:var(--hair-2,#EEECE6);stroke-width:1}",
    ".x10-ax{fill:var(--gray,#5A5F67);font-size:12px;font-family:var(--font-sans,inherit);font-variant-numeric:tabular-nums}",
    ".x10-line{fill:none;stroke:var(--navy,#062B63);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}",
    ".x10-pre{fill:none;stroke:var(--gray-2,#8C9098);stroke-width:2;stroke-dasharray:4 4}",
    ".x10-dot{fill:var(--navy,#062B63);stroke:var(--card,#fff);stroke-width:2}",
    ".x10-now{fill:var(--lime,#C5F04A);stroke:var(--navy,#062B63);stroke-width:2}",
    ".x10-hl{fill:var(--card,#fff);stroke:var(--navy,#062B63);stroke-width:2.5}",
    ".x10-cross{stroke:var(--hair-strong,#8A8578);stroke-width:1;stroke-dasharray:3 3}",
    ".x10-lab{fill:var(--ink,#16181D);font-size:13px;font-weight:700;font-family:var(--font-sans,inherit);font-variant-numeric:tabular-nums;paint-order:stroke;stroke:var(--card,#fff);stroke-width:4px;stroke-linejoin:round}",
    ".x10-tip{position:absolute;z-index:2;pointer-events:none;display:flex;flex-direction:column;gap:1px;background:var(--navy,#062B63);color:#fff;border-radius:10px;padding:8px 11px;font-size:13px;line-height:1.45;box-shadow:0 6px 18px rgba(6,43,99,.25);white-space:nowrap;max-width:260px}",
    ".x10-tip[hidden]{display:none}",
    ".x10-tip-d{color:var(--on-navy-muted,#C9D3E6);font-size:12px}",
    ".x10-tip-v{font-size:15px;font-weight:700}",
    "html.ds4 .x10-tip .ds4-dec,html.ds4 .x10-tip .ds4-cur{color:var(--on-navy-muted,#C9D3E6)!important}",
    ".x10-tip-u{color:var(--on-navy-muted,#C9D3E6);font-size:12px;white-space:normal}",
    ".x10-live{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;margin:0}",
    ".x10-list{margin-top:10px}",
    ".x10-list summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-size:14px;font-weight:600;color:var(--navy,#062B63)}",
    ".x10-tblwrap{max-height:40vh;overflow:auto}",
    ".x10-tbl{width:100%;border-collapse:collapse;font-size:13.5px}",
    ".x10-tbl th{text-align:left;font-weight:600;color:var(--gray,#5A5F67);font-size:12.5px;padding:6px 8px;border-bottom:1px solid var(--hair,#E3E0D8);position:sticky;top:0;background:var(--card,#fff)}",
    ".x10-tbl td{padding:8px;border-bottom:1px solid var(--hair-2,#EEECE6);color:var(--ink-2,#3C4149);vertical-align:top}",
    ".x10-tbl .x10-num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}",
    ".x10-empty{color:var(--gray,#5A5F67);font-size:14px;margin:6px 0}",
    ".x10-p{margin:0 0 8px;color:var(--ink,#16181D)}",
    ".x10-note{margin:4px 0 0;color:var(--gray,#5A5F67);font-size:13.5px;line-height:1.55}",
    ".x10-prog{display:flex;align-items:center;gap:12px;color:var(--ink,#16181D);margin:6px 0 4px}",
    ".x10-spin{flex:0 0 auto;width:22px;height:22px;border-radius:50%;border:3px solid var(--hair,#E3E0D8);border-top-color:var(--navy,#062B63);animation:x10spin .9s linear infinite}",
    "@keyframes x10spin{to{transform:rotate(360deg)}}",
    "@media (prefers-reduced-motion:reduce){.x10-spin{animation-duration:2.4s}}",
    ".x10-sbtn svg,#mPrice svg{vertical-align:-3px}",
    "a.btn#x10Open{display:inline-flex;align-items:center;justify-content:center;min-height:44px;text-decoration:none}",
    ".x10-when{white-space:nowrap}",
    ".x10-tm{display:block;font-size:12px}",
    "#modalHost .x10-tm{color:var(--gray,#5A5F67)!important}",
    "#modalHost .x10-tbl th{position:sticky!important;top:0!important;z-index:1;background:var(--layer-1,#F4F2ED)!important;text-transform:none!important;letter-spacing:0!important}",
    "@media (max-width:560px){.x10-tbl th:nth-child(2),.x10-tbl td:nth-child(2),.x10-tbl th:nth-child(5),.x10-tbl td:nth-child(5){display:none}}",
    /* หน้าต่างเดิมบังคับสีตัวหนังสือ (.modal span/div/p = inherit !important) → ระบุสีของเราให้ชนะ */
    "#modalHost .x10-tip,#modalHost .x10-tip *{color:#fff!important}",
    "#modalHost .x10-tip .x10-tip-d,#modalHost .x10-tip .x10-tip-u,#modalHost .x10-tip .ds4-dec,#modalHost .x10-tip .ds4-cur{color:var(--on-navy-muted,#C9D3E6)!important}",
    "#modalHost .x10-stat,#modalHost .x10-stat > span{color:var(--ink-2,#3C4149)!important}",
    "#modalHost .x10-stat b,#modalHost .x10-stat b .ds4-int,#modalHost .x10-tbl b .ds4-int{color:var(--ink,#16181D)!important}",
    "#modalHost .x10-note,#modalHost .x10-empty,#modalHost .x10-tbl th{color:var(--gray,#5A5F67)!important}",
    "#modalHost .x10-list summary{color:var(--navy,#062B63)!important}",
    "#modalHost .x10-warn{background:var(--orange-bg,#FCEDE3);border:1px solid var(--orange,#E8820C);border-radius:12px;padding:10px 12px;color:var(--ink,#16181D)!important}",
    "@media print{.x10-ph,.x10-sbtn{display:none!important}}"
  ].join("\n");
  var st = document.createElement("style");
  st.id = "x10css"; st.textContent = css;
  (document.head || document.documentElement).appendChild(st);

  /* ---------- รอบตรวจปุ่ม (DOM เปลี่ยน / สถานะล็อกอินเปลี่ยน) ---------- */
  var queued = false;
  function schedule() { if (queued) return; queued = true; (window.requestAnimationFrame || setTimeout)(function () { queued = false; try { placeButtons(); } catch (e) { if (window.console) console.warn("[x10]", e); } }); }
  function boot() {
    schedule();
    try {
      new MutationObserver(function (recs) {
        for (var i = 0; i < recs.length; i++) {
          var t = recs[i].target, el = t.nodeType === 1 ? t : t.parentElement;
          if (!el || !el.closest || !el.closest("#mafcPray, .mcount, .x10-chart, .x10-prog, #x10Elapsed")) { schedule(); return; }
        }
      }).observe(document.body, { childList: true, subtree: true });
    } catch (_) {}
    document.addEventListener("click", function () { setTimeout(schedule, 60); }, true);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

  /* ใช้ในเทส */
  window.__mafcX10t = { series: series, pdate: pdate, money: money, niceScale: niceScale, slimPayload: slimPayload, canChart: canChart, canSlides: canSlides, last: function () { return lastResult; } };
})();
