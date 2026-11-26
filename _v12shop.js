/* =========================================================================
   MA.FC CENTRAL SPEC — addon p12 : หน้าตาแบบคลังร้านค้า  (_v12shop.js)
   -------------------------------------------------------------------------
   ต่อยอดจากชั้นหน้าตา V4 (_v9ds) · สี/ฟอนต์ตามแม่บท MA.FC เดิม
   1) คลังวัสดุ: การ์ดรูปใหญ่เป็นค่าเริ่มต้น (สลับเป็นตารางได้ · จำค่าที่เลือก) + ปุ่ม "ใส่โครงการ" บนการ์ด
      วัสดุที่ยังไม่มีรูป = รูปแทนตามหมวด
   2) หน้ารวมหมวด: การ์ดหมวดมีรูป + แถว "อัปเดตล่าสุด" + แถว "ใช้บ่อย" (นับจากโครงการในเครื่องนี้)
   3) หน้าแบรนด์: รวมทุกแบรนด์ → กดดูวัสดุของแบรนด์นั้นข้ามทุกหมวด
   ไม่แตะเครื่องยนต์เดิม: อ่าน CATS / ROWS / PROJECTS และเรียก gotoCat / addToProject ที่มีอยู่
   ข้อความจากชีตทุกตัวใส่ด้วย textContent (ไม่ต่อ HTML) · รูปผ่าน imgSrc() + cssUrl() ของเครื่องยนต์
   ราคา: แสดงเฉพาะที่เครื่องยนต์ได้รับมาจากเซิร์ฟเวอร์ (สิทธิ์เดิม ไม่เพิ่มช่องทางใหม่)
   ========================================================================= */
(function () {
  "use strict";
  if (window.__mafcS12) return;
  window.__mafcS12 = 1;

  var VKEY = "mafc_view", ROW_MAX = 12, TH_MON = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; }
  function cats() { try { return typeof CATS !== "undefined" && CATS ? CATS : []; } catch (_) { return []; } }
  function rowsOf(id) { try { return (typeof ROWS !== "undefined" && ROWS && ROWS[id]) || []; } catch (_) { return []; } }
  function projects() { try { return typeof PROJECTS !== "undefined" && Array.isArray(PROJECTS) ? PROJECTS : []; } catch (_) { return []; } }
  function img(r) { try { return typeof imgSrc === "function" ? (imgSrc(r) || "") : ""; } catch (_) { return ""; } }
  function safeCss(u) { try { return typeof cssUrl === "function" ? cssUrl(u) : ""; } catch (_) { return ""; } }
  function setBg(node, u) { var s = safeCss(u); if (s) node.style.backgroundImage = 'url("' + s + '")'; return !!s; }
  function svg(paths, size) {
    var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size || 18); s.setAttribute("height", size || 18);
    s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.6");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    s.innerHTML = paths;   /* ค่าคงที่ในไฟล์นี้เท่านั้น */
    return s;
  }
  var I_LAYERS = '<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="m3 13 9 5 9-5"/>';
  var I_CART = '<path d="M3 4h2l2.4 11h10.2L20 7H6.2"/><circle cx="9" cy="19" r="1.4"/><circle cx="17" cy="19" r="1.4"/>';
  var I_TAG = '<path d="M3 12V4h8l10 10-8 8L3 12Z"/><circle cx="7.5" cy="8.5" r="1.3"/>';
  var I_BACK = '<path d="M15 5 8 12l7 7"/>';

  function pdate(v) {
    var s = String(v == null ? "" : v).trim(), m, y, d;
    if (!s) return 0;
    if ((m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})(?!\d)/))) { y = +m[3]; if (m[3].length === 2) y = y >= 40 ? 2500 + y : 2000 + y; if (y > 2400) y -= 543; d = new Date(y, +m[2] - 1, +m[1]); return d.getMonth() === +m[2] - 1 ? d.getTime() : 0; }
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +m[1]; if (y > 2400) y -= 543; d = new Date(y, +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 ? d.getTime() : 0; }
    return 0;
  }
  function thDate(t) { var d = new Date(t); return d.getDate() + " " + TH_MON[d.getMonth()] + " " + String((d.getFullYear() + 543) % 100); }

  /* ---------- ข้อมูลรวมทุกหมวด (คำนวณใหม่เมื่อจำนวนรายการเปลี่ยน) ---------- */
  var idx = { key: "", all: [], brands: [] }, refs = [], gen = 0;
  function build() {
    /* เครื่องยนต์โหลดข้อมูลใหม่ = สร้างอาร์เรย์แถวชุดใหม่ → เทียบตัวอาร์เรย์ (ไม่ใช่แค่จำนวน) จะได้ไม่ค้างราคา/วันที่/แบรนด์เก่า */
    var cs = cats(), now = cs.map(function (c) { return rowsOf(c.id); }), same = now.length === refs.length;
    for (var i = 0; same && i < now.length; i++) if (now[i] !== refs[i]) same = false;
    if (!same) { refs = now; gen++; }
    var key = gen + ":" + cs.map(function (c) { return rowsOf(c.id).length; }).join(",") + ":" + projects().map(function (p) { return (p.items || []).length; }).join(",");
    if (key === idx.key) return idx;
    var today = Date.now() + 864e5;
    var all = [], bmap = {}, used = {};
    projects().forEach(function (p) { (p.items || []).forEach(function (it) { if (it && it.code) used[it.code] = (used[it.code] || 0) + 1; }); });
    cs.forEach(function (c) {
      rowsOf(c.id).forEach(function (r) {
        if (!r || !r.code) return;
        var t = pdate(r.priceDate); if (t > today) t = 0;   /* วันที่ในอนาคต (พิมพ์ผิด) ไม่นับ */
        var o = { r: r, c: c, t: t, used: used[r.code] || 0, img: img(r) };
        all.push(o);
        var b = String(r.brand || "").trim();
        if (b) { var k = b.toLowerCase(); (bmap[k] = bmap[k] || { name: b, items: [] }).items.push(o); }
      });
    });
    var brands = Object.keys(bmap).map(function (k) { return bmap[k]; }).sort(function (a, b) { return b.items.length - a.items.length || a.name.localeCompare(b.name, "th"); });
    idx = { key: key, all: all, brands: brands };
    return idx;
  }

  /* แถวปัจจุบันของรายการนี้จากข้อมูลสด (ไม่ใช้ของที่จำไว้ — กันราคาเก่าหลุดเข้าโครงการ) */
  function live(o) { var rs = rowsOf(o.c.id); for (var i = 0; i < rs.length; i++) if (rs[i] && rs[i].code === o.r.code) return rs[i]; return null; }
  var io = null;
  try { if (typeof IntersectionObserver === "function") io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (!e.isIntersecting) return; var n = e.target; io.unobserve(n); if (n.__x12u) setBg(n, n.__x12u); }); }, { rootMargin: "300px" }); } catch (_) { io = null; }
  function lazyBg(node, u) { if (!safeCss(u)) return false; if (io) { node.__x12u = u; io.observe(node); } else setBg(node, u); return true; }

  /* ---------- การ์ดวัสดุ (ใช้ในแถวหน้าแรกและหน้าแบรนด์) ---------- */
  function placeholder(code) {
    var p = el("div", "x12-ph");
    p.appendChild(svg(I_LAYERS, 30));
    p.appendChild(el("span", "", code ? String(code) : "ยังไม่มีรูป"));
    return p;
  }
  function priceNode(r) {
    var raw = String(r.price == null ? "" : r.price).trim(), s = el("span", "x12-price ds4-money");
    s.textContent = raw ? raw + (/\d/.test(raw) ? " ฿" : "") : "—";
    return s;
  }
  function card(o, note) {
    var r = o.r, c = o.c, a = el("article", "x12-card");
    var pic = el("div", "x12-img");
    if (!(o.img && lazyBg(pic, o.img))) pic.appendChild(placeholder(c.code));
    if (r.grade) pic.appendChild(el("span", "x12-grade", "เกรด " + r.grade));
    a.appendChild(pic);
    var b = el("div", "x12-body"), top = el("div", "x12-top");
    top.appendChild(el("span", "x12-code", r.code)); top.appendChild(priceNode(r));
    b.appendChild(top);
    /* ปุ่มเปิดรายละเอียด = ชื่อวัสดุ (พื้นที่กดขยายทั้งการ์ดด้วย ::after) · ปุ่มใส่โครงการเป็นพี่น้อง ไม่ซ้อนกัน */
    var h = el("h4", "x12-desc"), open = el("button", "x12-open", r.desc || "\u2014"); open.type = "button";
    open.setAttribute("aria-label", "ดู " + r.code + " " + (r.desc || ""));
    open.addEventListener("click", function () { try { if (typeof gotoCat === "function") gotoCat(c.id, r.code); } catch (_) {} });
    h.appendChild(open); b.appendChild(h);
    b.appendChild(el("div", "x12-meta", [r.brand, c.name].filter(Boolean).join(" \u00B7 ")));
    if (note) b.appendChild(el("div", "x12-note", note));
    var add = el("button", "btn x12-add"); add.type = "button";
    add.appendChild(svg(I_CART, 16)); add.appendChild(document.createTextNode(" ใส่โครงการ"));
    add.setAttribute("aria-label", "ใส่ " + r.code + " ลงโครงการ");
    add.addEventListener("click", function (e) { e.stopPropagation(); addTo(o); });
    b.appendChild(add);
    a.appendChild(b);
    return a;
  }
  /* addToProject ของเครื่องยนต์อ่านหมวดจาก state.cat → ตั้งชั่วคราวให้ตรงกับรายการ แล้วคืนค่าเดิม */
  function addTo(o) {
    try {
      if (typeof addToProject !== "function" || typeof state === "undefined") return;
      var row = live(o); if (!row) return;
      var keep = state.cat; state.cat = o.c.id;
      try { addToProject(row); } finally { state.cat = keep; }
      build(); homeKey = idx.key;        /* นับใหม่ แต่ไม่วาดแถวซ้ำ (โฟกัสและตำแหน่งเลื่อนอยู่ที่เดิม) — "ใช้บ่อย" อัปเดตรอบถัดไป */
    } catch (_) {}
  }

  /* ---------- 1) คลังวัสดุ: การ์ดเป็นค่าเริ่มต้น + จำค่า + ปุ่มบนการ์ด + รูปแทน ---------- */
  function viewPref() {
    var v = "card";
    try { var s = localStorage.getItem(VKEY); if (s === "table" || s === "card") v = s; } catch (_) {}
    try {
      if (typeof state === "undefined" || state.view === v) return;
      var bt = $(v === "card" ? "#vCard" : "#vTable"); if (bt) bt.click();
    } catch (_) {}
  }
  function watchView() {
    [["#vTable", "table"], ["#vCard", "card"]].forEach(function (p) {
      var b = $(p[0]); if (!b || b.__x12) return; b.__x12 = 1;
      b.addEventListener("click", function () { try { localStorage.setItem(VKEY, p[1]); } catch (_) {} });
      b.setAttribute("aria-pressed", b.classList.contains("on") ? "true" : "false");
    });
    $all("#vTable,#vCard").forEach(function (b) { b.setAttribute("aria-pressed", b.classList.contains("on") ? "true" : "false"); });
  }
  function listCards() {
    var code = "";
    try { var c = cats().filter(function (x) { return typeof state !== "undefined" && x.id === state.cat; })[0]; code = c ? c.code : ""; } catch (_) {}
    $all("#list .pcard").forEach(function (pc) {
      if (pc.getAttribute("data-x12")) return;
      pc.setAttribute("data-x12", "1");
      var th = $(".thumb", pc);
      if (th && !th.getAttribute("data-thumb") && !$(".x12-ph", th)) th.insertBefore(placeholder(code), th.firstChild);
      var body = $(".body", pc), proj = $(".act-proj", pc);
      if (body && proj && !$(".x12-add", pc)) {
        var add = el("button", "btn x12-add"); add.type = "button";
        add.appendChild(svg(I_CART, 16)); add.appendChild(document.createTextNode(" ใส่โครงการ"));
        add.setAttribute("aria-label", "ใส่ " + (pc.getAttribute("data-code") || "") + " ลงโครงการ");
        add.addEventListener("click", function (e) { e.stopPropagation(); proj.click(); });
        body.appendChild(add);
      }
    });
  }

  /* ---------- 2) หน้ารวมหมวด: รูปบนการ์ดหมวด + แถววัสดุ ---------- */
  function hubImages() {
    $all("#hubGrid .card").forEach(function (cd) {
      var I0 = build();
      if (cd.getAttribute("data-x12") === String(gen)) return;
      var codeEl = $(".code", cd); if (!codeEl) return;
      cd.setAttribute("data-x12", String(gen));
      var oldPic = $(".x12-himg", cd); if (oldPic) oldPic.remove();
      var d = (codeEl.textContent || "").trim(), u = "";
      var hit = I0.all.filter(function (o) { return o.img && (o.c.disc || "") === d; })[0];
      if (hit) u = hit.img;
      var pic = el("div", "x12-himg");
      if (!(u && setBg(pic, u))) { pic.appendChild(svg(I_LAYERS, 28)); pic.classList.add("x12-hempty"); }
      cd.insertBefore(pic, cd.firstChild);
      cd.classList.add("x12-hub");
    });
  }
  function rowSection(id, title, sub, items, noteFn) {
    var sec = el("section", "x12-row"); sec.id = id; sec.setAttribute("aria-label", title);
    var head = el("div", "x12-rowhead");
    head.appendChild(el("h3", "", title));
    if (sub) head.appendChild(el("p", "", sub));
    sec.appendChild(head);
    var strip = el("div", "x12-strip"); strip.tabIndex = 0; strip.setAttribute("role", "group"); strip.setAttribute("aria-label", title + " เลื่อนซ้ายขวาได้");
    items.forEach(function (o) { strip.appendChild(card(o, noteFn ? noteFn(o) : "")); });
    sec.appendChild(strip);
    return sec;
  }
  var homeKey = "";
  function home() {
    var hub = $("#hub"), caro = $("#hub .hubcaro"); if (!hub || !caro) return;
    var I = build();
    if (!I.all.length) { var old0 = $("#x12Home"); if (old0) old0.remove(); homeKey = ""; if (bstate.open) brandsClose(); return; }
    if (homeKey === I.key && $("#x12Home")) return;
    homeKey = I.key;
    if (bstate.open) paintBrands(true);
    var old = $("#x12Home"); if (old) old.remove();
    var box = el("div", ""); box.id = "x12Home";
    /* ทางเข้าหน้าแบรนด์ */
    var bb = el("button", "x12-brandbtn"); bb.type = "button"; bb.id = "x12BrandBtn";
    bb.appendChild(svg(I_TAG, 22));
    var bt = el("span", "x12-bbt"); bt.appendChild(el("b", "", "ดูตามแบรนด์")); bt.appendChild(el("small", "", I.brands.length + " แบรนด์ · " + I.all.length + " รายการ"));
    bb.appendChild(bt); bb.appendChild(el("span", "x12-bbarrow", "→"));
    bb.addEventListener("click", function () { brandsOpen(""); });
    box.appendChild(bb);
    var latest = I.all.filter(function (o) { return o.t > 0; }).sort(function (a, b) { return b.t - a.t; }).slice(0, ROW_MAX);
    if (latest.length) box.appendChild(rowSection("x12Latest", "อัปเดตล่าสุด", "เรียงตามวันที่ของราคา", latest, function (o) { return "ราคา ณ " + thDate(o.t); }));
    var pop = I.all.filter(function (o) { return o.used > 0; }).sort(function (a, b) { return b.used - a.used || b.t - a.t; }).slice(0, ROW_MAX);
    if (pop.length) box.appendChild(rowSection("x12Popular", "ใช้บ่อย", "นับจากโครงการที่บันทึกในเครื่องนี้", pop, function (o) { return "ใช้ใน " + o.used + " รายการโครงการ"; }));
    caro.parentNode.insertBefore(box, caro.nextSibling);
  }

  /* ---------- 3) หน้าแบรนด์ ---------- */
  var bstate = { open: false, brand: "", show: 60 }, PAGE = 60;
  function brandsOpen(name) {
    bstate.open = true; bstate.brand = name || ""; bstate.show = PAGE;
    paintBrands();
    try { window.scrollTo(0, 0); } catch (_) {}
  }
  function brandsClose() {
    bstate.open = false; bstate.brand = "";
    var p = $("#x12Brands"); if (p) p.remove();
    var hub = $("#hub"); if (hub) hub.classList.remove("x12-brands");
    var b = $("#x12BrandBtn"); if (b) { try { b.focus(); } catch (_) {} }
  }
  function paintBrands(quiet) {
    var hub = $("#hub"), wrap = $("#hub .wrap"); if (!hub || !wrap) return;
    var I = build(), old = $("#x12Brands"); if (old) old.remove();
    hub.classList.add("x12-brands");
    var p = el("section", ""); p.id = "x12Brands"; p.setAttribute("aria-label", "แบรนด์");
    var head = el("div", "x12-bhead"), back = el("button", "btn ghost x12-back"); back.type = "button";
    back.appendChild(svg(I_BACK, 18));
    var cur = null;
    if (bstate.brand) cur = I.brands.filter(function (b) { return b.name === bstate.brand; })[0] || null;
    back.appendChild(document.createTextNode(cur ? " แบรนด์ทั้งหมด" : " หน้ารวมหมวด"));
    back.addEventListener("click", function () { if (cur) brandsOpen(""); else brandsClose(); });
    head.appendChild(back);
    var tt = el("div", "x12-btitle");
    tt.appendChild(el("h2", "", cur ? cur.name : "แบรนด์"));
    tt.appendChild(el("p", "", cur ? cur.items.length + " รายการ ใน " + countCats(cur.items) + " หมวด" : I.brands.length + " แบรนด์ · กดเพื่อดูวัสดุของแบรนด์นั้นทุกหมวด"));
    head.appendChild(tt);
    p.appendChild(head);
    var grid;
    if (cur) {
      grid = el("div", "x12-grid");
      cur.items.slice(0, bstate.show).forEach(function (o) { grid.appendChild(card(o, "")); });
    } else if (!I.brands.length) {
      grid = el("p", "x12-empty", "ยังไม่มีข้อมูลแบรนด์ในคลัง");
    } else {
      grid = el("div", "x12-bgrid");
      I.brands.forEach(function (b) {
        var t = el("button", "x12-btile"); t.type = "button";
        var pic = el("div", "x12-bimg"), first = b.items.filter(function (o) { return o.img; })[0];
        if (!(first && setBg(pic, first.img))) { pic.appendChild(svg(I_TAG, 26)); pic.classList.add("x12-hempty"); }
        t.appendChild(pic);
        var tx = el("span", "x12-btx"); tx.appendChild(el("b", "", b.name)); tx.appendChild(el("small", "", b.items.length + " รายการ"));
        t.appendChild(tx);
        t.setAttribute("aria-label", "แบรนด์ " + b.name + " " + b.items.length + " รายการ");
        t.addEventListener("click", function () { brandsOpen(b.name); });
        grid.appendChild(t);
      });
    }
    p.appendChild(grid);
    if (cur && cur.items.length > bstate.show) {
      var more = el("button", "btn ghost x12-more", "แสดงเพิ่ม (เหลืออีก " + (cur.items.length - bstate.show) + " รายการ)"); more.type = "button";
      more.addEventListener("click", function () { bstate.show += PAGE; paintBrands(true); });
      p.appendChild(more);
    }
    wrap.appendChild(p);
    if (!quiet) { try { back.focus(); } catch (_) {} }
  }
  function countCats(items) { var s = {}; items.forEach(function (o) { s[o.c.id] = 1; }); return Object.keys(s).length; }
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !bstate.open || e.defaultPrevented || e.isTrusted === false) return;
    if ($("#modalHost .ov, .mafc-qa, .mafc-p3, #mafcDrawer.show, #mafcLB[open], #presDeck, #boardOv")) return;
    if (bstate.brand) brandsOpen(""); else brandsClose();
  });

  /* ---------- รอบตรวจ ---------- */
  var queued = false, first = true;
  function pass() {
    queued = false;
    try {
      if (first) { first = false; viewPref(); }
      watchView(); listCards(); hubImages(); home();
      var hub = $("#hub");
      if (bstate.open && hub && hub.classList.contains("hidden")) { bstate.open = false; bstate.brand = ""; var p = $("#x12Brands"); if (p) p.remove(); hub.classList.remove("x12-brands"); }
    } catch (e) { if (window.console) console.warn("[x12]", e); }
  }
  function schedule() { if (queued) return; queued = true; (window.requestAnimationFrame || setTimeout)(pass); }
  function boot() {
    pass();
    try {
      new MutationObserver(function (recs) {
        for (var i = 0; i < recs.length; i++) {
          var t = recs[i].target, e = t.nodeType === 1 ? t : t.parentElement;
          if (!e || !e.closest || !e.closest("#mafcPray, .mcount, #x12Home, #x12Brands, .x12-ph, .ds4-bnav")) { schedule(); return; }
        }
      }).observe(document.body, { childList: true, subtree: true });
    } catch (_) {}
    document.addEventListener("click", function (e) {
      try { if (bstate.open && e.target && e.target.closest && e.target.closest('.ds4-bnav [data-a="hub"], #projBack, #appBack')) brandsClose(); } catch (_) {}
      setTimeout(schedule, 60);
    }, true);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

  window.__mafcShop = { build: function () { idx.key = ""; return build(); }, openBrands: brandsOpen, closeBrands: brandsClose, pdate: pdate };
})();
