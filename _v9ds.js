/* =========================================================================
   MA.FC CENTRAL SPEC — addon p9 : หน้าตาตามแม่บท SMART CPM V4  (_v9ds.js)
   -------------------------------------------------------------------------
   โหลดแบบ "ไม่ defer" ใน <head> (หลัง _v9ds.css) เพื่อล็อกธีมสว่างก่อนวาดหน้าแรก
   งานที่ CSS ทำเองไม่ได้:
     1) ล็อกธีมสว่าง (แม่บท: ธีมสว่างอย่างเดียว) — ปุ่มสลับมืดถูกซ่อน
     2) โลโก้ทางการ: ขาวบน navy · navy บนพื้นอ่อน
     3) ลอกสีไล่/แถบสีที่เครื่องยนต์ใส่เป็น inline style (การ์ดหมวด · หัวหมวด · การ์ดโครงการ)
     4) ตัวเลขเงิน: 1,632.25 → ".25" จาง · "฿" เล็ก (ค่าจริงใน DOM เหมือนเดิม)
   ไม่แตะเครื่องยนต์เดิม · ES5
   ========================================================================= */
(function () {
  "use strict";
  if (window.__mafcDS4) return;
  window.__mafcDS4 = 1;
  var root = document.documentElement;
  var LOGO_W = "img/mafc-white.png", LOGO_N = "img/mafc-navy.png";

  /* ---------- 1. ธีมสว่างอย่างเดียว ---------- */
  function lockTheme() {
    if (!root.classList.contains("ds4")) root.classList.add("ds4");
    if (!root.classList.contains("mafc-light")) root.classList.add("mafc-light");
  }
  try { localStorage.setItem("mafc_theme", "light"); } catch (_) {}
  lockTheme();
  try { new MutationObserver(lockTheme).observe(root, { attributes: true, attributeFilter: ["class"] }); } catch (_) {}
  var meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = document.createElement("meta"); meta.name = "theme-color"; (document.head || root).appendChild(meta); }
  meta.content = "#062B63";

  /* ---------- ตัวช่วย ---------- */
  function $all(sel, r) { return Array.prototype.slice.call((r || document).querySelectorAll(sel)); }
  function strip(el, props) { if (!el || !el.style) return; props.forEach(function (p) { el.style.removeProperty(p); }); }
  function discColor(d) { try { return (typeof DISC_COLOR !== "undefined" && DISC_COLOR[d]) || "#062B63"; } catch (_) { return "#062B63"; } }
  function dot(color) { var s = document.createElement("span"); s.className = "ds4-dot"; s.setAttribute("aria-hidden", "true"); s.style.background = color; return s; }

  /* ---------- 2. โลโก้ ---------- */
  function logos() {
    $all(".hnav .brand img, .hubtop .brand img, .apptop .brand img, #projLogo, img.heroBig").forEach(function (im) {
      if (im.getAttribute("data-ds4logo")) return;
      im.setAttribute("data-ds4logo", "w");
      im.src = LOGO_W;
      if (!im.alt) im.alt = "MA.FC";
    });
    $all("#hero .s4 .brand img").forEach(function (im) { if (!im.getAttribute("data-ds4logo")) { im.setAttribute("data-ds4logo", "n"); im.src = LOGO_N; } });
    /* บอร์ดการ์ด / ใบพิมพ์ = พื้นขาว → โลโก้ navy */
    $all("#boardOv img, #presDeck:not(.ds4-mag) img").forEach(function (im) {
      if (/mafc-white\.png$/.test(im.getAttribute("src") || "")) im.src = LOGO_N;
    });
  }

  /* ---------- 3. ลอกสี inline ของเครื่องยนต์ ---------- */
  function hubCards() {
    $all("#hubGrid .card").forEach(function (card) {
      if (card.getAttribute("data-ds4")) return;
      var code = card.querySelector(".code"); if (!code) return;
      var d = (code.textContent || "").trim();
      card.setAttribute("data-ds4", "1");
      strip(card, ["background", "border", "border-top", "box-shadow", "backdrop-filter", "-webkit-backdrop-filter"]);
      code.removeAttribute("style");
      code.insertBefore(dot(discColor(d)), code.firstChild);
      var ar = card.querySelector(".ar"); if (ar) { ar.removeAttribute("style"); ar.setAttribute("aria-hidden", "true"); }
      card.setAttribute("role", "button"); card.setAttribute("tabindex", "0");
      var nm = card.querySelector(".nm"); if (nm) card.setAttribute("aria-label", (nm.textContent || "") + " — เปิดหมวด");
    });
    $all("#projBody .grid .card[data-pid]").forEach(function (card) {
      if (card.getAttribute("data-ds4")) return;
      card.setAttribute("data-ds4", "1");
      var code = card.querySelector(".code"); var c = (code && code.style.background) || card.style.borderTopColor || "#062B63";
      strip(card, ["border-top-color"]);
      if (code) { code.removeAttribute("style"); code.insertBefore(dot(c), code.firstChild); }
    });
  }
  function discHead() {
    var el = document.getElementById("dh"); if (!el) return;
    if (el.getAttribute("data-ds4") === el.innerHTML.length + "") return;
    strip(el, ["background", "box-shadow", "border"]);
    var c = el.querySelector(".c");
    if (c && !c.querySelector(".ds4-dot")) { var d = (c.textContent || "").trim(); c.removeAttribute("style"); c.insertBefore(dot(discColor(d)), c.firstChild); }
    el.setAttribute("data-ds4", el.innerHTML.length + "");
  }

  /* ---------- 4. ตัวเลขเงิน ---------- */
  var PRICE_RE = /^(\s*)(-?(?:\d{1,3}(?:,\d{3})+|\d+))(\.\d+)?\s*(\u0E3F)?\s*(\u26A0\uFE0F?|!)?\s*$/;
  function fmtPrice(el) {
    if (el.querySelector(".ds4-num")) return;
    var tn = null;
    for (var i = 0; i < el.childNodes.length; i++) { var n = el.childNodes[i]; if (n.nodeType === 3 && /\d/.test(n.nodeValue)) { tn = n; break; } }
    if (!tn) return;
    var m = tn.nodeValue.match(PRICE_RE); if (!m) return;
    var intp = m[2].replace(/,/g, ""); if (!/^-?\d+$/.test(intp) || /^-?0\d/.test(intp)) return;
    var neg = intp.charAt(0) === "-"; if (neg) intp = intp.slice(1);
    intp = intp.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    /* add-on V4.03 ย้าย "฿" ไปไว้ใน span.mafc-cur → รวมให้เหลือที่เดียว */
    var cur = el.querySelector(".mafc-cur"), hasCur = !!m[4] || !!cur; if (cur) cur.parentNode.removeChild(cur);
    var frag = document.createElement("span"); frag.className = "ds4-num";
    var a = document.createElement("span"); a.className = "ds4-int"; a.textContent = (neg ? "-" : "") + intp; frag.appendChild(a);
    if (m[3]) { var b = document.createElement("span"); b.className = "ds4-dec"; b.textContent = m[3]; frag.appendChild(b); }
    if (hasCur) { var c = document.createElement("span"); c.className = "ds4-cur"; c.textContent = " \u0E3F"; frag.appendChild(c); }
    el.replaceChild(frag, tn);
    /* ⚠ ราคาเก่า (เดิมเป็นสัญลักษณ์ลอย ๆ) → ป้ายสี่เหลี่ยมส้ม + คำอธิบายสำหรับโปรแกรมอ่านจอ */
    var old = m[5] || el.querySelector('span[title*="ราคาเก่า"]');
    if (old) {
      var sp = el.querySelector('span[title*="ราคาเก่า"]'); if (sp) sp.parentNode.removeChild(sp);
      var w = document.createElement("span"); w.className = "ds4-old"; w.setAttribute("role", "img"); w.setAttribute("aria-label", "ราคาเก่ากว่า 90 วัน"); w.setAttribute("data-tip", "ราคาเก่ากว่า 90 วัน");
      el.appendChild(w);
    }
  }
  function guardPrices() { var l = document.getElementById("list"); if (!l) return; var a = l.querySelectorAll("td.price:not([data-v403])"); for (var i = 0; i < a.length; i++) a[i].setAttribute("data-v403", "1"); }
  function prices() {
    /* กัน add-on V4.03 เขียนช่องราคาใหม่ด้วย innerHTML จาก textContent (ทำ ฿ ซ้ำ · ทำป้ายราคาเก่าหาย · และเป็นช่องให้ HTML ในชีตทำงาน)
       ทำเครื่องหมาย "จัดแล้ว" ให้ก่อน V4.03 รอบถัดไป (มันรอ 90ms หลังรายการเปลี่ยน · เรารอแค่ 1 เฟรม) */
    $all("#list td.price").forEach(function (td) { if (!td.getAttribute("data-v403")) td.setAttribute("data-v403", "1"); });
    $all("td.price, .pcard .price, .bprice, .ds4-money").forEach(fmtPrice);
  }

  /* ---------- 5. ปุ่มประเภทโครงการ: ตัวที่เลือก = navy (ลอกสีประจำประเภทออก) ---------- */
  function ptypeBtns() {
    $all(".ptbtn").forEach(function (b) {
      var st = b.getAttribute("style") || "";
      if (!st) return;
      b.classList.toggle("ds4-on", /background/.test(st));
      b.setAttribute("aria-pressed", /background/.test(st) ? "true" : "false");
      b.removeAttribute("style");
    });
  }

  /* ---------- 6. แถบนำทางล่างแบบลอย (มือถือ < 768px · CSS ซ่อนบนจอใหญ่) ---------- */
  var ICO = {
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>'
  };
  function svg(n, s) { return '<svg viewBox="0 0 24 24" width="' + (s || 22) + '" height="' + (s || 22) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICO[n] + "</svg>"; }
  function vis(id) { var e = document.getElementById(id); return !!(e && !e.classList.contains("hidden")); }
  function canEdit() { try { var a = window.__mafcAuthState && window.__mafcAuthState(); return !!(a && a.state === "in" && a.auth && (a.auth.role === "MD" || a.auth.role === "PM")); } catch (_) { return false; } }
  function call(fn) { try { if (typeof window[fn] === "function") window[fn](); } catch (_) {} }
  var nav = null;
  function bnav() {
    if (!nav) {
      nav = document.createElement("nav");
      nav.className = "ds4-bnav"; nav.setAttribute("aria-label", "เมนูหลัก");
      nav.innerHTML =
        '<button type="button" data-a="hub">' + svg("grid") + "<span>หมวด</span></button>" +
        '<button type="button" data-a="find">' + svg("search") + "<span>ค้นหา</span></button>" +
        '<button type="button" data-a="main" class="ds4-main"></button>' +
        '<button type="button" data-a="proj">' + svg("folder") + "<span>โครงการ</span></button>" +
        '<button type="button" data-a="menu" aria-controls="mafcDrawer">' + svg("menu") + "<span>เมนู</span></button>";
      document.body.appendChild(nav);
      nav.addEventListener("click", function (e) {
        var b = e.target.closest ? e.target.closest("button") : null; if (!b) return;
        var a = b.getAttribute("data-a");
        if (a === "main") a = b.getAttribute("data-main");
        if (a === "hub") call("showHub");
        else if (a === "find") call("openSearchAll");
        else if (a === "add") { var add = document.getElementById("btnAdd"); if (add) add.click(); }
        else if (a === "proj") { try { viewPid = null; } catch (_) {} call("showProjects"); }
        else if (a === "menu") {
          var bs = $all(".mafc-burger").filter(function (x) { return x.offsetParent !== null; });
          if (bs[0]) { e.stopPropagation(); bs[0].click(); }
        }
      });
    }
    var show = (vis("hub") || vis("app") || vis("proj")) && !document.getElementById("presDeck") && !document.getElementById("boardOv") &&
      !document.querySelector("#modalHost .ov, .mafc-qa, .mafc-p3, #mafcDrawer.show, #mafcLB[open]");
    nav.hidden = !show;
    root.classList.toggle("ds4-has-bnav", show);
    var m = nav.querySelector(".ds4-main");
    var want = canEdit() && vis("app") ? "add" : "find";
    if (m.getAttribute("data-main") !== want) {
      m.setAttribute("data-main", want);
      m.innerHTML = want === "add" ? svg("plus", 26) + "<span>เพิ่มรายการ</span>" : svg("search", 26) + "<span>ค้นหา</span>";
      m.setAttribute("aria-label", want === "add" ? "เพิ่มรายการ" : "ค้นหาทุกหมวด");
      nav.querySelector('[data-a="find"]').hidden = want === "find";
    }
    var cur = vis("app") || vis("hub") ? "hub" : vis("proj") ? "proj" : "";
    $all("button[data-a]", nav).forEach(function (x) { if (x.getAttribute("data-a") === cur) x.setAttribute("aria-current", "page"); else x.removeAttribute("aria-current"); });
  }
  /* ปุ่ม "ตรวจข้อมูล" / "ประวัติ" ถูกซ่อนบนแถบหัวมือถือ → ใส่ทางเข้าในเมนูข้าง */
  function drawerProxies() {
    var list = document.querySelector('#mafcDrawer .dr-list[data-for="app"]'); if (!list) return;
    ["mafcQaBtn", "mafcHistBtn"].forEach(function (id) {
      var src = document.getElementById(id); if (!src || list.querySelector('[data-proxy="' + id + '"]')) return;
      var b = document.createElement("button"); b.type = "button"; b.className = "btn ghost ds4-proxy"; b.setAttribute("data-proxy", id);
      b.textContent = (src.getAttribute("aria-label") || src.title || src.textContent || "").replace(/^[^฀-๿A-Za-z]+/, "");
      b.addEventListener("click", function () { src.click(); });
      list.appendChild(b);
    });
  }

  /* ---------- 7. เคลื่อนไหวครั้งเดียวต่อการเข้าใช้ (ลดการเคลื่อนไหว = ไม่เล่น) ---------- */
  var RM = false; try { RM = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (_) {}
  var played = {}; try { played = JSON.parse(sessionStorage.getItem("ds4_played") || "{}") || {}; } catch (_) {}
  function markPlayed(k) { played[k] = 1; try { sessionStorage.setItem("ds4_played", JSON.stringify(played)); } catch (_) {} }
  function enter(key, els) {
    if (RM || played[key] || !els.length) return;
    markPlayed(key);
    els.forEach(function (el, i) { el.style.setProperty("--ds4-i", Math.min(i, 12)); el.classList.add("ds4-in"); setTimeout(function () { el.classList.remove("ds4-in"); }, 600 + i * 40); });
  }
  function countUp(el) {
    if (RM || !el || el.getAttribute("data-ds4c")) return;
    var txt = el.textContent || "", m = txt.match(/^\s*([\d,]+)(\.\d+)?\s*$/); if (!m) return;
    el.setAttribute("data-ds4c", "1");
    var target = parseFloat((m[1] + (m[2] || "")).replace(/,/g, "")); if (!(target > 0)) return;
    var dec = m[2] ? m[2].length - 1 : 0, t0 = null, D = 850;
    el.setAttribute("aria-label", txt.trim());
    function step(t) {
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - p, 3), v = target * e;
      el.textContent = p < 1 ? v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : txt;
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }
  function motion() {
    if (vis("hub")) enter("hub", $all("#hubGrid .card, #projCard"));
    if (vis("proj")) { $all(".pd-stats .ps b").forEach(function (b) { if (!played["kpi"]) countUp(b); }); if ($all(".pd-stats .ps b").length) markPlayed("kpi"); }
  }

  /* ---------- 8. ไอคอนเส้นแทนอีโมจิ/สัญลักษณ์นำหน้าปุ่ม (แม่บท: ห้ามอีโมจิแทนไอคอน) ---------- */
  var IP = {
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    home: '<path d="M4 11l8-6.5 8 6.5"/><path d="M6 9.5V19h12V9.5"/>',
    table: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 10v10"/>',
    swap: '<path d="M7 10H3l4-4"/><path d="M17 14h4l-4 4"/><path d="M3 10h14"/><path d="M7 14h14"/>',
    search: ICO.search, plus: ICO.plus, grid: ICO.grid, folder: ICO.folder,
    print: '<path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M8 17h8v4H8z"/>',
    down: '<path d="M12 4v11"/><path d="M7 10l5 5 5-5"/><path d="M5 20h14"/>',
    slides: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
    cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.2 12.2a1.6 1.6 0 0 0 1.6 1.3h8.4a1.6 1.6 0 0 0 1.6-1.3L21 7H6"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V5a1.6 1.6 0 0 1 1.6-1.6h2.8A1.6 1.6 0 0 1 15 5v2"/><path d="M6 7l1 12.2a1.6 1.6 0 0 0 1.6 1.5h6.8A1.6 1.6 0 0 0 17 19.2L18 7"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    edit: '<path d="M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17v3Z"/><path d="M14.5 6.5l3 3"/>',
    check: '<path d="M4 12.5 9 17.5 20 6.5"/>',
    hist: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M12 8v4l3 2"/>',
    left: '<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>',
    share: '<circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.7 15.7 6.3M8.3 13.3l7.4 4.4"/>'
  };
  var EMO = { "🔗": "link", "🏠": "home", "📋": "table", "🔀": "swap", "🔍": "search", "🖨": "print",
    "⬇": "down", "▦": "table", "▤": "slides", "＋": "plus", "✕": "x", "📄": "copy", "🛒": "cart", "🗑": "trash",
    "👁": "eye", "✎": "edit", "⧉": "copy", "⇄": "swap", "✓": "check", "🕘": "hist", "📂": "folder", "←": "left" };
  var EMO_RE = /^\s*(\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[←-⯿＋])️?\s*/;
  function isvg(n, s) { var sp = document.createElement("span"); sp.className = "ds4-ico"; sp.setAttribute("aria-hidden", "true"); sp.innerHTML = '<svg viewBox="0 0 24 24" width="' + (s || 18) + '" height="' + (s || 18) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + IP[n] + "</svg>"; return sp; }
  function deEmoji() {
    $all("button, a.btn, .ic, .projcard .pi, .mafc-tools button, #mafcShareBar .btn").forEach(function (el) {
      if (el.getAttribute("data-ds4e") === "1") return;
      el.setAttribute("data-ds4e", "1");
      var tn = null;
      for (var i = 0; i < el.childNodes.length; i++) { var n = el.childNodes[i]; if (n.nodeType === 3 && n.nodeValue.replace(/\s/g, "")) { tn = n; break; } if (n.nodeType === 1 && n.tagName === "svg") return; }
      if (!tn) return;
      var m = tn.nodeValue.match(EMO_RE); if (!m || !EMO[m[1]]) return;
      var label = (el.getAttribute("aria-label") || el.getAttribute("title") || "").trim();
      tn.nodeValue = tn.nodeValue.slice(m[0].length);
      el.insertBefore(isvg(EMO[m[1]], el.classList.contains("pi") ? 24 : 18), tn);
      if (!tn.nodeValue.replace(/\s/g, "") && !el.getAttribute("aria-label") && label) el.setAttribute("aria-label", label);
    });
  }

  /* ---------- 9. ลิงก์นำเสนอแบบนิตยสาร (แม่บท ข้อ 7) ----------
     หน้าละ 1 เรื่อง 440×600 · พลิก ← → / ปัดนิ้ว · หีบเพลงสามมิติ · สลับพื้น navy/cream/ขาว/มะนาว
     ข้อมูลที่ใช้ = เฉพาะช่องที่ลิงก์ปลอดภัย (_v8pres) ส่งมา · ไม่มีเบอร์เซลล์/ค่าแรงเลย
     ลดการเคลื่อนไหว = เปลี่ยนหน้าแบบจางทันที */
  function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function num(v) { var x = parseFloat(String(v == null ? "" : v).replace(/[^0-9.\-]/g, "")); return isNaN(x) ? 0 : x; }
  function money(v) { var s = (Math.round(v * 100) / 100).toFixed(2).split("."); return '<span class="ds4-int">' + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",") + '</span><span class="ds4-dec">.' + s[1] + "</span>"; }
  function imgOf(it) { try { if (typeof imgSrc === "function") return imgSrc(it) || ""; } catch (_) {} var v = String((it && it.img) || ""); return /^(https?:|data:image\/)/.test(v) ? v : ""; }
  /* รูปพื้นหลัง: ตั้งผ่าน CSSOM ทีละช่อง (ไม่ประกอบเป็นข้อความ style="…" — กันข้อมูลจากลิงก์ #pres= แทรก CSS) */
  function paintBg(root) {
    $all("[data-bg]", root).forEach(function (el) {
      var u = el.getAttribute("data-bg") || ""; el.removeAttribute("data-bg");
      if (/^(https?:\/\/|data:image\/)/i.test(u)) el.style.backgroundImage = "url(" + JSON.stringify(u) + ")";
    });
  }
  var mag = { i: 0, n: 0, el: null, p: null, onKey: null };
  function magPages(p, unit) {
    var cv = p.cover || {}, items = p.items || [], hide = !!p.hidePrice || !items.some(function (it) { return it.price != null && it.price !== ""; });
    var pages = [], logoW = '<img class="mlogo" src="' + LOGO_W + '" alt="MA.FC">', logoN = '<img class="mlogo" src="' + LOGO_N + '" alt="MA.FC">';
    var title = h(cv.project || p.name || "โครงการ"), stage = h(p.stage || ""), date = h(cv.dateISO || "");
    /* 1 ปก */
    pages.push({ bg: "navy", html: '<div class="mtop">' + logoW + '<span class="mchip lime">' + (stage || "SPEC") + "</span></div>" +
      '<div class="mkick">รายการประกอบแบบ · CENTRAL SPEC</div><h1 class="mh1">' + title + "</h1>" +
      '<p class="msub">' + h(cv.buildingName || "") + "</p>" +
      '<div class="mfoot"><span>' + h(cv.site || "") + "</span><span>" + date + "</span></div>" });
    /* 2 ข้อมูลโครงการ */
    var F = [["ชื่อโครงการ", cv.project], ["ชื่ออาคาร", cv.buildingName], ["สถานที่ก่อสร้าง", cv.site], ["แบบเลขที่", cv.drawingNo], ["วันที่", cv.dateISO],
      ["เจ้าของอาคาร", cv.owner], ["ผู้ออกแบบ", cv.designer], ["ประเภทอาคาร", cv.buildingType], ["จำนวนชั้น", cv.floors], ["พื้นที่ GFA (ตร.ม.)", cv.gfa]]
      .filter(function (f) { return f[1] != null && String(f[1]).trim() !== ""; });
    pages.push({ bg: "cream", html: '<div class="mtop">' + logoN + '<span class="mkick">ข้อมูลโครงการ</span></div><h2 class="mh2">' + title + "</h2>" +
      '<dl class="mdl">' + F.map(function (f) { return "<dt>" + h(f[0]) + "</dt><dd>" + h(f[1]) + "</dd>"; }).join("") + "</dl>" });
    /* 3 ภาพอาคาร (ถ้ามี) */
    var cimg = cv.coverImg ? imgOf({ img: cv.coverImg }) : "";
    if (cimg) pages.push({ bg: "photo", html: '<div class="mphoto" data-bg="' + h(cimg) + '"></div><div class="mcap">' + h(cv.buildingName || "ภาพอาคาร") + "</div>" });
    /* 4 ผังห้องตามชั้น (ถ้ามี) */
    var rooms = p.rooms || [], floors = {};
    rooms.forEach(function (r) { var f = String(r.floor || "-"); (floors[f] = floors[f] || []).push(r); });
    Object.keys(floors).sort().forEach(function (f) {
      var rs = floors[f];
      pages.push({ bg: "white", html: '<div class="mtop">' + logoN + '<span class="mkick">ผังห้อง</span></div><h2 class="mh2">ชั้น ' + h(f) + ' <small>' + rs.length + " ห้อง</small></h2>" +
        '<div class="mrooms">' + rs.map(function (r) { var u = imgOf(r); return '<div class="mroom"><div class="mrimg"' + (u ? ' data-bg="' + h(u) + '"' : "") + '></div><b>' + h((r.floor || "") + String(r.seq || "").replace(/^(\d)$/, "0$1")) + "</b><span>" + h(r.name || "") + "</span></div>"; }).join("") + "</div>" });
    });
    /* 5 วัสดุตามห้อง (ไม่มีห้อง → ตามหมวด) · หน้าละ ≤ 4 รายการ */
    var byLoc = items.some(function (it) { return String(it.location || "").trim(); });
    var groups = [], gi = {};
    items.forEach(function (it) {
      var k = byLoc ? (String(it.location || "").trim() || "ไม่ระบุห้อง/ตำแหน่ง") : ((it.catCode ? it.catCode + " · " : "") + (it.catName || it.catId || "รายการวัสดุ"));
      if (!(k in gi)) { gi[k] = groups.length; groups.push({ k: k, a: [] }); }
      groups[gi[k]].a.push(it);
    });
    var PER = 4, alt = 0;
    groups.forEach(function (g) {
      for (var s = 0; s < g.a.length; s += PER) {
        var part = g.a.slice(s, s + PER), more = g.a.length > PER ? ' <small>' + (Math.floor(s / PER) + 1) + "/" + Math.ceil(g.a.length / PER) + "</small>" : "";
        pages.push({ bg: alt++ % 2 ? "cream" : "white", html: '<div class="mtop">' + logoN + '<span class="mkick">' + (byLoc ? "ห้อง / ตำแหน่ง" : "หมวดวัสดุ") + "</span></div>" +
          '<h2 class="mh2">' + h(g.k) + more + "</h2>" +
          '<ul class="mitems">' + part.map(function (it) {
            var u = imgOf(it), pr = unit && !hide && it.price != null && it.price !== "" ? '<span class="mprice">' + money(num(it.price)) + "</span>" : "";
            return '<li><div class="mthumb"' + (u ? ' data-bg="' + h(u) + '"' : "") + '></div><div class="mtxt"><span class="mcode">' + h(it.code) + "</span>" +
              '<span class="mdesc">' + h(it.desc || "") + '</span><span class="mmeta">' + h([it.brand, it.size, it.grade ? "เกรด " + it.grade : ""].filter(Boolean).join(" · ")) + "</span></div>" + pr + "</li>";
          }).join("") + "</ul>" });
      }
    });
    /* 6 สรุป (มะนาว) — โครงสร้างการ์ดมูลค่ารวมคงเดิม (ป้าย → ค่า → หน่วย) ให้ addon p8 ใช้ต่อได้ */
    var total = 0; items.forEach(function (it) { var area = num(it.a1) + num(it.a2) + num(it.roof); total += (area > 0 ? area : num(it.qty)) * num(it.price); });
    pages.push({ bg: "lime", html: '<div class="mtop">' + logoN + '<span class="mkick">สรุป</span></div>' +
      '<div class="mbig"><div class="mlab">รายการวัสดุทั้งหมด</div><div class="mnum">' + items.length + '</div><div class="munit">รายการ · ' + groups.length + (byLoc ? " ห้อง/ตำแหน่ง" : " หมวด") + "</div></div>" +
      '<div class="mtot"><div>มูลค่ารวมโดยประมาณ</div><div class="mval">' + (hide ? "—" : money(total)) + "</div><div>" + (hide ? "เอกสารนี้ไม่แสดงราคา" : "บาท") + "</div></div>" });
    /* 7 ปิดท้าย */
    pages.push({ bg: "navy", html: '<div class="mend">' + logoW.replace('class="mlogo"', 'class="mlogo big"') + '<b>MA.FC GROUP</b><span>Central Spec · รายการประกอบแบบก่อสร้าง</span><span>' + date + "</span></div>" });
    return pages;
  }
  function magGo(n) {
    if (!mag.el) return;
    mag.i = Math.max(0, Math.min(mag.n - 1, n));
    $all(".mpage", mag.el).forEach(function (pg, k) {
      var d = k - mag.i, a = Math.abs(d);
      pg.classList.toggle("on", d === 0);
      pg.setAttribute("aria-hidden", d === 0 ? "false" : "true");
      pg.style.zIndex = String(100 - a);
      if (RM) { pg.style.transform = ""; pg.style.opacity = d === 0 ? "1" : "0"; return; }
      pg.style.opacity = a > 2 ? "0" : String(1 - a * 0.28);
      pg.style.transform = d === 0 ? "translateX(0) rotateY(0deg)" :
        "translateX(" + (d * 62) + "%) translateZ(" + (-a * 140) + "px) rotateY(" + (d < 0 ? 38 : -38) + "deg)";
      pg.style.pointerEvents = d === 0 ? "auto" : "none";
    });
    var c = mag.el.querySelector(".mcount"); if (c) c.textContent = (mag.i + 1) + " / " + mag.n;
    var pv = mag.el.querySelector(".mprev"), nx = mag.el.querySelector(".mnext");
    if (pv) pv.disabled = mag.i === 0; if (nx) nx.disabled = mag.i === mag.n - 1;
  }
  function magFit() {
    if (!mag.el) return;
    var st = mag.el.querySelector(".mstage"); if (!st) return;
    var fluid = innerWidth < 480;   /* มือถือ: หน้าเต็มความกว้างจอจริง ไม่ย่อขนาดตัวหนังสือ */
    st.classList.toggle("mfluid", fluid);
    var s = fluid ? 1 : Math.min((innerWidth - 24) / 440, (innerHeight - 150) / 600, 1.35);
    st.style.setProperty("--ms", String(Math.max(0.4, s)));
  }
  var INERT = ["hero", "hub", "app", "proj", "cmpbar", "mafcDrawer", "mafcScrim"];
  function setInert(on) {
    var els = INERT.map(function (id) { return document.getElementById(id); }).concat($all(".ds4-bnav"));
    els.forEach(function (el) {
      if (!el) return;
      if (on) { if (!el.hasAttribute("inert")) { el.setAttribute("inert", ""); el.setAttribute("data-ds4inert", "1"); } }
      else if (el.getAttribute("data-ds4inert")) { el.removeAttribute("inert"); el.removeAttribute("data-ds4inert"); }
    });
  }
  function magClose() {
    var d = document.getElementById("presDeck"); if (d) d.remove();
    setInert(false);
    mag.el = null; mag.unitOn = false;
    if (mag.onKey) document.removeEventListener("keydown", mag.onKey);
    window.removeEventListener("resize", magFit);
    schedule();
  }
  function magazine(pp) {
    var p = pp && pp.items ? pp : (typeof curProj === "function" ? curProj() : null);
    if (!p) { if (typeof toast === "function") toast("เลือกโครงการก่อน"); return; }
    var old = document.getElementById("presDeck"); if (old) old.remove();
    var client = /pres=/.test(location.hash || "");
    /* ราคาต่อหน่วย: ลิงก์ลูกค้าที่ MD/PM เลือก "แสดงราคา" = แสดง · ในแอป = ซ่อนเป็นค่าเริ่มต้น (กดปุ่ม ฿ เพื่อแสดง) */
    var unit = client ? true : !!mag.unitOn;
    var pages = magPages(p, unit);
    var hasPrice = !p.hidePrice && (p.items || []).some(function (it) { return it.price != null && it.price !== ""; });
    var d = document.createElement("div"); d.id = "presDeck"; d.className = "ds4-mag"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", "หน้านำเสนอ " + (p.name || ""));
    d.innerHTML = '<div class="mstage">' + pages.map(function (pg, k) { return '<section class="mpage m-' + pg.bg + '" aria-label="หน้า ' + (k + 1) + '">' + pg.html + "</section>"; }).join("") + "</div>" +
      '<div class="mbar">' +
        (client || !hasPrice ? "" : '<button type="button" class="mtb mtb-unit" id="presUnit" aria-pressed="' + (unit ? "true" : "false") + '" aria-label="' + (unit ? "ซ่อนราคาต่อหน่วย" : "แสดงราคาต่อหน่วย") + '" title="' + (unit ? "ซ่อนราคาต่อหน่วย" : "แสดงราคาต่อหน่วย") + '">\u0E3F</button>') +
        (client ? "" : '<button type="button" class="mtb" id="presShare" aria-label="สร้างลิงก์แชร์ลูกค้า" title="สร้างลิงก์แชร์ลูกค้า"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IP.share + "</svg></button>") +
        '<button type="button" class="mtb" id="presPrint" aria-label="พิมพ์ / PDF" title="พิมพ์ / PDF"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IP.print + "</svg></button>" +
        '<button type="button" class="mtb" id="presClose" aria-label="ปิดหน้านำเสนอ" title="ปิด"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IP.x + "</svg></button>" +
      "</div>" +
      '<div class="mnav"><button type="button" class="mprev navbtn" id="presPrev" aria-label="หน้าก่อนหน้า"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg></button>' +
      '<span class="mcount" aria-live="polite"></span>' +
      '<button type="button" class="mnext navbtn" id="presNext" aria-label="หน้าถัดไป"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg></button></div>';
    var keep = mag.el && mag.p === p ? mag.i : 0;
    document.body.appendChild(d);
    paintBg(d);
    setInert(true);
    mag.el = d; mag.n = pages.length; mag.p = p; mag.i = 0;
    var un = d.querySelector("#presUnit");
    if (un) un.onclick = function () { var at = mag.i; mag.unitOn = !unit; magazine(p); magGo(at); try { document.getElementById("presUnit").focus(); } catch (_) {} };
    d.querySelector("#presPrev").onclick = function () { magGo(mag.i - 1); };
    d.querySelector("#presNext").onclick = function () { magGo(mag.i + 1); };
    d.querySelector("#presClose").onclick = magClose;
    d.querySelector("#presPrint").onclick = function () { if (typeof printWith === "function") printWith("pr-deck"); else window.print(); };
    var sh = d.querySelector("#presShare"); if (sh) sh.onclick = function () { if (typeof sharePresLink === "function") sharePresLink(p); };
    $all(".mpage", d).forEach(function (pg, k) { pg.addEventListener("click", function () { if (k !== mag.i) magGo(k); }); });
    if (mag.onKey) document.removeEventListener("keydown", mag.onKey);
    mag.onKey = function (e) {
      if (!mag.el || document.querySelector("#modalHost .ov")) return;
      if (e.key === "Tab") {   /* โฟกัสวนอยู่ในหน้านำเสนอ (หน้าเว็บด้านหลังถูกปิดด้วย inert) */
        var f = $all("button:not([disabled])", mag.el); if (!f.length) return;
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && (i === -1 || i === f.length - 1)) { e.preventDefault(); f[0].focus(); }
        return;
      }
      var onBtn = e.target && e.target.closest && e.target.closest("button,a,input,select,textarea");
      if (e.key === " " && onBtn) return;   /* Space บนปุ่ม = กดปุ่มนั้น ไม่ใช่พลิกหน้า */
      if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") { e.preventDefault(); magGo(mag.i + 1); }
      else if (e.key === "ArrowLeft" || e.key === "PageUp") { e.preventDefault(); magGo(mag.i - 1); }
      else if (e.key === "Home") magGo(0); else if (e.key === "End") magGo(mag.n - 1);
      else if (e.key === "Escape" && !client) magClose();
    };
    document.addEventListener("keydown", mag.onKey);
    var x0 = null, y0 = null;
    d.addEventListener("touchstart", function (e) { var t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
    d.addEventListener("touchend", function (e) {
      if (x0 === null) return; var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) magGo(mag.i + (dx < 0 ? 1 : -1));
    }, { passive: true });
    window.addEventListener("resize", magFit);
    magFit(); magGo(keep);
    try { d.querySelector("#presNext").focus({ preventScroll: true }); } catch (_) {}
  }
  magazine.__ds4 = 1;
  function presHashObj() {
    try { var m = (location.hash || "").match(/pres=([^&]+)/); if (!m) return null; var o = JSON.parse(decodeURIComponent(escape(atob(m[1])))); return o && (o.cover || o.items) ? o : null; } catch (_) { return null; }
  }
  function installMagazine() {
    if (window.projPresent !== magazine) { try { window.projPresent = magazine; } catch (_) {} }
    if (window.closePres !== magClose) { try { window.closePres = magClose; } catch (_) {} }
    /* เครื่องยนต์อาจวาดสไลด์ 16:9 แบบเก่าไปก่อน (ตัวจับเวลา 200ms ตอนเปิดลิงก์) → วาดใหม่เป็นนิตยสาร */
    var deck = document.getElementById("presDeck");
    if (deck && !deck.classList.contains("ds4-mag")) {
      try { document.removeEventListener("keydown", _presKey); window.removeEventListener("resize", _presScale); } catch (_) {}
      var o = presHashObj(); if (o) magazine(o);
    }
  }
  window.__mafcMagPages = magPages;   /* ใช้ในเทส */

  /* ---------- รวบ ---------- */
  var queued = false;
  function pass() {
    queued = false;
    try { installMagazine(); logos(); hubCards(); discHead(); prices(); ptypeBtns(); deEmoji(); bnav(); drawerProxies(); motion(); } catch (e) { if (window.console) console.warn("[ds4]", e); }
  }
  function schedule() { if (queued) return; queued = true; (window.requestAnimationFrame || setTimeout)(pass); }
  function boot() {
    pass();
    /* ข้ามการเปลี่ยนที่ไม่เกี่ยวกับหน้าตา (นาฬิกาเวลาละหมาดเปลี่ยนทุกวินาที · ตัวนับหน้า) */
    var QUIET = "#mafcPray, .mcount, .ds4-bnav";
    try {
      new MutationObserver(function (recs) {
        guardPrices();   /* ทันที (microtask) — ก่อนตัวจับเวลา 90ms ของ add-on V4.03 เสมอ แม้แท็บอยู่เบื้องหลัง */
        for (var i = 0; i < recs.length; i++) { var t = recs[i].target; var el = t.nodeType === 1 ? t : t.parentElement; if (!el || !el.closest || !el.closest(QUIET)) { schedule(); return; } }
      }).observe(document.body, { childList: true, subtree: true });
    } catch (_) {}
    /* เมนูข้าง/รูปขยาย เปิด-ปิดด้วยคลาส (ไม่ใช่การเพิ่มโหนด) → ตรวจซ้ำหลังทุกคลิก/ปุ่ม Esc */
    document.addEventListener("click", function () { setTimeout(schedule, 40); }, true);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") setTimeout(schedule, 40); }, true);
  }
  if (document.readyState === "loading") {
    /* ระหว่างหน้ากำลังโหลด: ทันทีที่สคริปต์เครื่องยนต์ประกาศ projPresent ให้แทนด้วยแบบนิตยสาร
       (เครื่องยนต์เปิดลิงก์ #pres= ด้วยตัวจับเวลา 200ms — ไม่รอ add-on อื่นโหลดเสร็จ) */
    var early = null;
    try { early = new MutationObserver(function () { if (typeof window.projPresent === "function" && window.projPresent !== magazine) installMagazine(); }); early.observe(root, { childList: true, subtree: true }); } catch (_) {}
    document.addEventListener("DOMContentLoaded", function () { if (early) early.disconnect(); boot(); });
  } else boot();
  window.__mafcDS4fmt = fmtPrice;   /* ใช้ในเทส */
})();
