/* =========================================================================
   MA.FC CENTRAL SPEC — addon p13 : ตรวจข้อมูล + ข้อเสนอจาก AI  (_v13ai.js)
   -------------------------------------------------------------------------
   เห็นเฉพาะ MD / PM ที่ล็อกอินด้วยรหัสส่วนตัว และเซิร์ฟเวอร์ติดตั้ง AiCheck_V5 แล้ว (me.x มี "aiList")
   1) ปัญหาข้อมูล : ผลตรวจทั้งคลังด้วยกฎตายตัว (รหัสซ้ำ · ช่องว่าง · ราคา/วันที่ผิดปกติ) · อ่านอย่างเดียว
   2) รออนุมัติ   : ข้อเสนอจาก AI — กดอนุมัติจึงเขียนลงคลัง · ปัดตก = คลังไม่เปลี่ยน
      MD นำเข้าไฟล์ข้อเสนอ (.json) ได้ · หน้านี้ไม่เรียก AI เอง
   ข้อความจากชีต/ไฟล์ทุกตัวใส่ด้วย textContent · ลิงก์ที่มารับเฉพาะ https
   ========================================================================= */
(function () {
  "use strict";
  if (window.__mafcA13) return;
  window.__mafcA13 = 1;

  var PAGE = 100, MAX_FILE = 600000;
  var TYPES = { dup: "รหัสซ้ำ", noDesc: "ไม่มีรายละเอียด", noPrice: "ยังไม่มีราคา", priceText: "ราคาไม่ใช่ตัวเลข", priceZero: "ราคาเป็นศูนย์", outlier: "ราคาผิดปกติ",
    badDate: "วันที่อ่านไม่ได้", futureDate: "วันที่ในอนาคต", noDate: "ไม่มีวันที่ราคา", oldDate: "ราคาเก่า", noUnit: "ไม่มีหน่วย", unitOdd: "หน่วยไม่เข้าพวก",
    noBrand: "ไม่มีแบรนด์", noSize: "ไม่มีขนาด", noGrade: "ไม่มีเกรด", noImg: "ไม่มีรูป", badLink: "ลิงก์ผิดรูป", space: "รหัสมีช่องว่าง", noCol: "แท็บขาดคอลัมน์" };
  var SEV = { 3: "สำคัญ", 2: "ควรแก้", 1: "เล็กน้อย" };
  var KEYS = [["unit", "หน่วย"], ["size", "ขนาด"], ["grade", "เกรด"], ["brand", "แบรนด์"], ["std", "มาตรฐาน"], ["price", "ราคา"]];
  var st = { open: false, noPrice: false, prog: "", tab: "scan", scan: null, list: null, busy: false, filter: "", show: PAGE, sel: {}, err: "" };

  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; }
  function say(m) { try { if (typeof toast === "function") toast(m); } catch (_) {} }
  function cfg() { try { return typeof CFG !== "undefined" && CFG ? CFG : {}; } catch (_) { return {}; } }
  function apps() { try { return typeof MODE !== "undefined" && MODE === "apps"; } catch (_) { return false; } }
  function authNow() { try { var s = window.__mafcAuthState && window.__mafcAuthState(); return s && s.state === "in" && s.auth ? s.auth : null; } catch (_) { return null; } }
  function can(cmd) { var a = authNow(); return !!(a && !a.legacy && (a.role === "MD" || a.role === "PM") && a.x && a.x.indexOf && a.x.indexOf(cmd) >= 0 && apps() && cfg().token); }
  function https(u) { u = String(u == null ? "" : u).trim(); return /^https:\/\/[^\s"'<>]+$/.test(u) ? u : ""; }
  function svg(d, size) {
    var NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", size || 18); s.setAttribute("height", size || 18);
    s.setAttribute("fill", "none"); s.setAttribute("stroke", "currentColor"); s.setAttribute("stroke-width", "1.6");
    s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round"); s.setAttribute("aria-hidden", "true"); s.setAttribute("focusable", "false");
    s.innerHTML = d;   /* ค่าคงที่ในไฟล์นี้เท่านั้น */
    return s;
  }
  var I_CHECK = '<path d="M9 11.5 11.5 14 16 9"/><path d="M12 3 4 6v6c0 4.5 3.2 7.8 8 9 4.8-1.2 8-4.5 8-9V6l-8-3Z"/>';
  var I_BACK = '<path d="M15 5 8 12l7 7"/>';

  /* ---------- เรียกเซิร์ฟเวอร์ ---------- */
  function call(fn, extra, ms) {
    var c = cfg();
    if (!c.url || !c.token) return Promise.reject(new Error("ต้องเข้าสู่ระบบก่อน"));
    var body = { fn: fn, token: c.token }, k;
    for (k in (extra || {})) if (Object.prototype.hasOwnProperty.call(extra, k)) body[k] = extra[k];
    var req = window.fetch(c.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.text(); }, function () { throw new Error("เชื่อมต่อไม่ได้ ลองใหม่"); })
      .then(function (t) { try { return JSON.parse(t); } catch (_) { throw new Error("เซิร์ฟเวอร์ตอบกลับผิดรูปแบบ"); } });
    var timer = new Promise(function (_, rej) { setTimeout(function () { rej(new Error("รอนานเกินไป ลองใหม่อีกครั้ง")); }, ms || 90000); });
    return Promise.race([req, timer]).then(function (j) {
      if (!j || j.ok !== true || !j.data) throw new Error((j && j.error) || "ทำไม่สำเร็จ");
      return j.data;
    });
  }

  /* ---------- ปุ่มทางเข้าในหน้ารวมหมวด ---------- */
  function ensureBtn() {
    var caro = $("#hub .hubcaro"), b = $("#x13Btn");
    if (!caro || !can("aiList")) { if (b) b.remove(); if (st.open) closePage(); return; }
    if (b) return;
    b = el("button", "x13-btn"); b.type = "button"; b.id = "x13Btn";
    b.appendChild(svg(I_CHECK, 22));
    var t = el("span", "x13-bt"); t.appendChild(el("b", "", "ตรวจข้อมูล · ข้อเสนอจาก AI")); t.appendChild(el("small", "", "เฉพาะ MD / PM")); t.id = "x13BtnText";
    b.appendChild(t); b.appendChild(el("span", "x13-arrow", "→"));
    b.addEventListener("click", function () { openPage("scan"); });
    caro.parentNode.insertBefore(b, caro.nextSibling);
  }
  function badge() {
    var s = $("#x13BtnText small"); if (!s) return;
    var n = st.list ? st.list.counts.pending : null, m = st.scan ? st.scan.total : null, a = [];
    if (m != null) a.push("จุดที่ควรดู " + m);
    if (n != null) a.push("รออนุมัติ " + n);
    s.textContent = a.length ? a.join(" · ") : "เฉพาะ MD / PM";
  }

  /* ---------- หน้า ---------- */
  function openPage(tab) {
    if (!can("aiList")) return;
    st.open = true; st.tab = tab || "scan"; st.err = ""; st.show = PAGE;
    paint();
    try { window.scrollTo(0, 0); } catch (_) {}
    if (st.tab === "scan" && !st.scan) loadScan(); else if (st.tab === "list" && !st.list) loadList();
  }
  function closePage() {
    st.open = false;
    var p = $("#x13Page"); if (p) p.remove();
    var hub = $("#hub"); if (hub) hub.classList.remove("x13-open");
    var b = $("#x13Btn"); if (b) { try { b.focus(); } catch (_) {} }
  }
  function loadScan() {
    if (st.busy) return; st.busy = true; st.err = ""; paint(true);
    call("aiScan").then(function (d) { st.scan = d; if (st.filter && !d.counts[st.filter]) st.filter = ""; }, function (e) { st.err = e.message; }).then(function () { st.busy = false; paint(true); badge(); after(); });
  }
  function loadList() {
    if (st.busy) return; st.busy = true; st.err = ""; paint(true);
    call("aiList").then(function (d) { st.list = d; st.sel = {}; }, function (e) { st.err = e.message; }).then(function () { st.busy = false; paint(true); badge(); after(); });
  }
  /* สลับแท็บระหว่างที่อีกแท็บกำลังโหลด → โหลดแท็บที่เปิดอยู่ต่อให้เอง */
  function after() {
    if (!st.open || st.busy || st.err) return;
    if (st.tab === "scan" && !st.scan) loadScan(); else if (st.tab === "list" && !st.list) loadList();
  }
  function catOf(sheet) { try { var cs = typeof CATS !== "undefined" && CATS ? CATS : []; for (var i = 0; i < cs.length; i++) if (cs[i].sheet === sheet) return cs[i]; } catch (_) {} return null; }
  function goItem(sheet, code) {
    var c = catOf(sheet); if (!c || typeof gotoCat !== "function") { say("เปิดรายการนี้ไม่ได้"); return; }
    closePage(); try { gotoCat(c.id, code || undefined); } catch (_) {}
  }
  function codeBtn(sheet, code) {
    if (!code) return el("span", "x13-code", "—");
    var b = el("button", "x13-code x13-link", code); b.type = "button"; b.setAttribute("aria-label", "เปิด " + code + " ในคลัง");
    b.addEventListener("click", function () { goItem(sheet, code); });
    return b;
  }

  function paint(keepFocus) {
    var hub = $("#hub"), wrap = $("#hub .wrap"); if (!hub || !wrap || !st.open) return;
    var old = $("#x13Page"), fid = keepFocus && document.activeElement && document.activeElement.id; if (old) old.remove();
    hub.classList.add("x13-open");
    var p = el("section", ""); p.id = "x13Page"; p.setAttribute("aria-label", "ตรวจข้อมูลและข้อเสนอจาก AI");
    var head = el("div", "x13-head"), back = el("button", "btn ghost x13-back"); back.type = "button"; back.id = "x13Back";
    back.appendChild(svg(I_BACK, 18)); back.appendChild(document.createTextNode(" หน้ารวมหมวด"));
    back.addEventListener("click", closePage);
    head.appendChild(back);
    var tt = el("div", "x13-title"); tt.appendChild(el("h2", "", "ตรวจข้อมูล · ข้อเสนอจาก AI")); tt.appendChild(el("p", "", "AI เสนอ คนอนุมัติ — ไม่มีอะไรลงคลังจนกว่าจะกดอนุมัติ"));
    head.appendChild(tt);
    p.appendChild(head);
    var tabs = el("div", "x13-tabs"); tabs.setAttribute("role", "tablist");
    [["scan", "ปัญหาข้อมูล", st.scan ? st.scan.total : null], ["list", "รออนุมัติ", st.list ? st.list.counts.pending : null]].forEach(function (x) {
      var b = el("button", "x13-tab" + (st.tab === x[0] ? " on" : ""), x[1] + (x[2] != null ? " (" + x[2] + ")" : "")); b.type = "button"; b.id = "x13Tab_" + x[0];
      b.setAttribute("role", "tab"); b.setAttribute("aria-selected", st.tab === x[0] ? "true" : "false"); b.setAttribute("aria-controls", "x13Panel"); b.tabIndex = st.tab === x[0] ? 0 : -1;
      b.addEventListener("keydown", function (e) { if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return; e.preventDefault(); var o = document.getElementById("x13Tab_" + (x[0] === "scan" ? "list" : "scan")); if (o) { o.click(); var n = document.getElementById(o.id); if (n) { try { n.focus(); } catch (_) {} } } });
      b.addEventListener("click", function () { st.tab = x[0]; st.err = ""; st.show = PAGE; paint(true); if (x[0] === "scan" && !st.scan) loadScan(); if (x[0] === "list" && !st.list) loadList(); });
      tabs.appendChild(b);
    });
    p.appendChild(tabs);
    var body = el("div", "x13-body"); body.setAttribute("role", "tabpanel"); body.id = "x13Panel"; body.setAttribute("aria-labelledby", "x13Tab_" + st.tab);
    if (st.err) { var er = el("p", "x13-err", st.err); er.setAttribute("role", "alert"); body.appendChild(er); }
    if (st.busy) { var w = el("p", "x13-wait", st.tab === "scan" ? "กำลังตรวจทั้งคลัง…" : "กำลังโหลด…"); w.setAttribute("role", "status"); body.appendChild(w); }
    else if (st.tab === "scan") paintScan(body); else paintList(body);
    p.appendChild(body);
    wrap.appendChild(p);
    var f = (fid && document.getElementById(fid)) || (keepFocus ? document.getElementById("x13Tab_" + st.tab) : back);
    try { (f || back).focus(); } catch (_) {}
  }

  /* ---------- แท็บ 1 · ปัญหาข้อมูล ---------- */
  function paintScan(body) {
    var s = st.scan;
    var bar = el("div", "x13-bar");
    bar.appendChild(el("span", "x13-sum", s ? "ตรวจ " + s.items + " รายการ ใน " + s.sheets + " แท็บ · พบ " + s.total + " จุด · " + s.at : "ยังไม่ได้ตรวจ"));
    var re = el("button", "btn ghost", s ? "ตรวจใหม่" : "เริ่มตรวจ"); re.type = "button"; re.id = "x13Rescan"; re.addEventListener("click", loadScan);
    bar.appendChild(re); body.appendChild(bar);
    if (!s) return;
    if (!s.total) { body.appendChild(el("p", "x13-empty", "ไม่พบจุดที่ต้องแก้ ข้อมูลคลังครบถ้วน")); return; }
    var chips = el("div", "x13-chips"); chips.setAttribute("aria-label", "กรองตามประเภท");
    function chip(key, label, n) {
      var c = el("button", "x13-chip" + (st.filter === key ? " on" : ""), label + " " + n); c.type = "button"; c.setAttribute("aria-pressed", st.filter === key ? "true" : "false"); c.id = "x13Chip_" + (key || "all");
      c.addEventListener("click", function () { st.filter = key; st.show = PAGE; paint(true); });
      chips.appendChild(c);
    }
    chip("", "ทั้งหมด", s.total);
    Object.keys(s.counts).sort(function (a, b) { return s.counts[b] - s.counts[a]; }).forEach(function (k) { chip(k, TYPES[k] || k, s.counts[k]); });
    body.appendChild(chips);
    var rows = s.issues.filter(function (x) { return !st.filter || x.t === st.filter; });
    var ul = el("ul", "x13-rows");
    rows.slice(0, st.show).forEach(function (x) {
      var li = el("li", "x13-row x13-s" + x.sev);
      var a = el("div", "x13-ra"); a.appendChild(el("span", "x13-sev", SEV[x.sev] || "")); a.appendChild(codeBtn(x.cat, x.code)); a.appendChild(el("span", "x13-cat", x.cat));
      li.appendChild(a);
      var b = el("div", "x13-rb"); b.appendChild(el("b", "", TYPES[x.t] || x.t)); if (x.msg && x.msg !== (TYPES[x.t] || "")) b.appendChild(el("span", "", x.msg)); if (x.desc) b.appendChild(el("small", "", x.desc));
      li.appendChild(b); ul.appendChild(li);
    });
    body.appendChild(ul);
    if (rows.length > st.show) {
      var more = el("button", "btn ghost x13-more", "แสดงเพิ่ม (เหลืออีก " + (rows.length - st.show) + " จุด)"); more.type = "button"; more.id = "x13More";
      more.addEventListener("click", function () { st.show += PAGE; paint(true); }); body.appendChild(more);
    }
    if (s.more) body.appendChild(el("p", "x13-note", "แสดงเฉพาะ " + s.issues.length + " จุดแรก แก้แล้วกด \"ตรวจใหม่\" เพื่อดูส่วนที่เหลือ"));
  }

  /* ---------- แท็บ 2 · รออนุมัติ ---------- */
  function picked(okOnly) { return ((st.list && st.list.pending) || []).filter(function (x) { return st.sel[x.id] && !(okOnly && x.stale); }); }
  function paintList(body) {
    var L = st.list, bar = el("div", "x13-bar");
    bar.appendChild(el("span", "x13-sum", L ? "รออนุมัติ " + L.counts.pending + " · อนุมัติแล้ว " + L.counts.approved + " · ปัดตก " + L.counts.rejected : ""));
    var re = el("button", "btn ghost", "โหลดใหม่"); re.type = "button"; re.id = "x13Reload"; re.addEventListener("click", loadList); bar.appendChild(re);
    if (L && L.canImport && can("aiPropose")) {
      var imp = el("button", "btn ghost", "นำเข้าข้อเสนอ (.json)"); imp.type = "button"; imp.id = "x13Import";
      var inp = el("input", ""); inp.type = "file"; inp.accept = ".json,application/json"; inp.id = "x13File"; inp.hidden = true; inp.setAttribute("aria-label", "ไฟล์ข้อเสนอ");
      imp.addEventListener("click", function () { inp.click(); });
      inp.addEventListener("change", function () { if (inp.files && inp.files[0]) importFile(inp.files[0]); inp.value = ""; });
      bar.appendChild(imp); bar.appendChild(inp);
    }
    body.appendChild(bar);
    if (!L) return;
    if (!L.pending.length) { body.appendChild(el("p", "x13-empty", "ไม่มีข้อเสนอที่รออนุมัติ")); return; }
    var acts = el("div", "x13-acts"), all = el("label", "x13-all"), cb = el("input", ""); cb.type = "checkbox"; cb.id = "x13All";
    var okRows = L.pending.filter(function (x) { return !x.stale; }), nSel = picked(false).length;
    cb.checked = okRows.length > 0 && okRows.every(function (x) { return st.sel[x.id]; });
    cb.addEventListener("change", function () { L.pending.forEach(function (x) { if (cb.checked && !x.stale) st.sel[x.id] = 1; else delete st.sel[x.id]; }); paint(true); });
    all.appendChild(cb); all.appendChild(document.createTextNode(" เลือกทั้งหมด (" + nSel + ")")); acts.appendChild(all);
    var ap = el("button", "btn", "อนุมัติที่เลือก"); ap.type = "button"; ap.id = "x13Approve"; ap.disabled = !picked(true).length; ap.addEventListener("click", askApprove);
    var rj = el("button", "btn ghost", "ปัดตกที่เลือก"); rj.type = "button"; rj.id = "x13Reject"; rj.disabled = !nSel; rj.addEventListener("click", function () { decide(false); });
    acts.appendChild(ap); acts.appendChild(rj);
    if (L.pending.some(function (x) { return x.item && x.item.price; })) {
      var np = el("label", "x13-all x13-np"), nc = el("input", ""); nc.type = "checkbox"; nc.id = "x13NoPrice"; nc.checked = !!st.noPrice;
      nc.addEventListener("change", function () { st.noPrice = nc.checked; });
      np.appendChild(nc); np.appendChild(document.createTextNode(" อนุมัติรายการใหม่แบบไม่ใส่ราคา")); acts.appendChild(np);
    }
    body.appendChild(acts);
    if (st.prog) { var pg = el("p", "x13-wait", st.prog); pg.setAttribute("role", "status"); body.appendChild(pg); }
    var ul = el("ul", "x13-rows"), lastCat = null;
    L.pending.forEach(function (x) {
      if (x.cat !== lastCat) {   /* หัวกลุ่มตามแท็บ · เลือกทั้งแท็บได้ */
        lastCat = x.cat;
        var mine = L.pending.filter(function (y) { return y.cat === x.cat && !y.stale; }), gh = el("li", "x13-ghead"), gl = el("label", "x13-all"), gc = el("input", "");
        gc.type = "checkbox"; gc.id = "x13G_" + encodeURIComponent(x.cat).replace(/[^A-Za-z0-9]/g, ""); gc.checked = mine.length > 0 && mine.every(function (y) { return st.sel[y.id]; }); gc.disabled = !mine.length;
        gc.addEventListener("change", function () { mine.forEach(function (y) { if (gc.checked) st.sel[y.id] = 1; else delete st.sel[y.id]; }); paint(true); });
        gl.appendChild(gc); gl.appendChild(document.createTextNode(" " + x.cat + " (" + L.pending.filter(function (y) { return y.cat === x.cat; }).length + ")"));
        gh.appendChild(gl); ul.appendChild(gh);
      }
      var li = el("li", "x13-row x13-prop" + (x.stale ? " x13-stale" : "")), lab = el("label", "x13-pick"), c = el("input", ""); c.type = "checkbox"; c.checked = !!st.sel[x.id]; c.id = "x13P_" + x.id;
      c.setAttribute("aria-label", "เลือก " + x.code + " " + x.label);
      c.addEventListener("change", function () { if (c.checked) st.sel[x.id] = 1; else delete st.sel[x.id]; paint(true); });
      lab.appendChild(c); li.appendChild(lab);
      var a = el("div", "x13-ra"); a.appendChild(x.item ? el("span", "x13-code", x.code) : codeBtn(x.cat, x.code)); if (!x.item) a.appendChild(el("span", "x13-cat", x.cat)); a.appendChild(el("span", "x13-conf x13-c" + (x.conf === "สูง" ? 3 : x.conf === "ต่ำ" ? 1 : 2), "มั่นใจ" + x.conf));
      li.appendChild(a);
      var b = el("div", "x13-rb"); b.appendChild(el("b", "", x.label));
      if (x.item) {   /* รายการใหม่ */
        b.appendChild(el("span", "x13-chg x13-newd", x.item.desc || ""));
        b.appendChild(el("small", "", "กลุ่ม " + String(x.code).split("-")[0] + " · " + (x.item.section || "")));
        var kv = el("span", "x13-kv");
        KEYS.forEach(function (k) { if (x.item[k[0]]) { var t = el("span", "x13-k" + (k[0] === "price" && st.noPrice ? " x13-off" : "")); t.appendChild(el("i", "", k[1] + " ")); t.appendChild(document.createTextNode(String(x.item[k[0]]))); kv.appendChild(t); } });
        if (kv.childNodes.length) b.appendChild(kv);
      } else {
        var chg = el("span", "x13-chg"); chg.appendChild(el("del", "", x.old || "(ว่าง)")); chg.appendChild(document.createTextNode(" → ")); chg.appendChild(el("ins", "", x["new"]));
        b.appendChild(chg);
        if (x.desc) b.appendChild(el("small", "", x.desc));
      }
      var u = https(x.source);
      if (u) { var ln = el("a", "x13-src", "ที่มา" + (x.srcDate ? " · " + x.srcDate : "")); ln.href = u; ln.target = "_blank"; ln.rel = "noopener noreferrer"; b.appendChild(ln); }
      else if (x.source) b.appendChild(el("small", "x13-doc", "ที่มา: " + x.source + (x.srcDate ? " · " + x.srcDate : "")));
      if (x.note) b.appendChild(el("small", "x13-n", x.note));
      if (x.stale) b.appendChild(el("small", "x13-warn", x.why || "ข้อมูลในคลังเปลี่ยนไปแล้วหลังจากเสนอ — อนุมัติไม่ได้ ปัดตกได้"));
      li.appendChild(b); ul.appendChild(li);
    });
    body.appendChild(ul);
    if (L.more) body.appendChild(el("p", "x13-note", "มีข้อเสนอมากกว่านี้ ตัดสินชุดนี้ก่อนแล้วกด \"โหลดใหม่\""));
  }
  function askApprove() {
    var n = picked(true).length; if (!n || typeof modal !== "function") return;
    var nn = picked(true).filter(function (x) { return x.item; }).length;
    modal('<h3>อนุมัติ ' + n + ' รายการ?</h3><p class="x13-mp">ค่าที่เสนอจะถูกเขียนลงคลังจริง และบันทึกชื่อคุณเป็นผู้อนุมัติ' + (nn ? ' · เพิ่มรายการใหม่ ' + nn + ' รายการ' + (st.noPrice ? ' (ไม่ใส่ราคา)' : '') : '') + (n > 50 ? ' · ทำทีละ 50 รายการจนครบ' : '') + '</p>' +
      '<div class="mrow"><button type="button" class="btn ghost mclose">ยกเลิก</button><button type="button" class="btn" id="x13Yes">อนุมัติ</button></div>');
    var y = $("#x13Yes"), no = $("#modalHost .mclose");
    if (y) y.onclick = function () { try { closeModal(); } catch (_) {} decide(true); };
    if (no) { no.addEventListener("click", function () { setTimeout(function () { var a = $("#x13Approve"); if (a) { try { a.focus(); } catch (_) {} } }, 0); }); try { no.focus(); } catch (_) {} }   /* Enter = ยกเลิก (ไม่อนุมัติโดยไม่ตั้งใจ) */
  }
  function decide(approve) {
    var ids = picked(approve).map(function (x) { return x.id; }); if (!ids.length || st.busy) return;
    var np = approve && st.noPrice && !!document.getElementById("x13NoPrice");   /* อ่านตอนกด (ระหว่างทำ ช่องนี้ไม่แสดง) */
    st.busy = true; st.err = ""; paint(true);
    var tot = { done: 0, stale: 0, failed: 0 }, all = ids.length, left = ids.slice();
    function step() {
      if (!left.length) return Promise.resolve();
      var part = left.splice(0, 50);
      st.prog = (approve ? "กำลังอนุมัติ " : "กำลังปัดตก ") + (all - left.length) + " / " + all + " …"; paint(true);
      return call(approve ? "aiApprove" : "aiReject", { ids: part, noPrice: np ? 1 : 0 }, 200000).then(function (r) {
        tot.done += r.done; tot.stale += r.stale || 0; tot.failed += r.failed || 0;
        if (r.left) left = (Array.isArray(r.leftIds) && r.leftIds.length ? r.leftIds : part.slice(part.length - r.left)).concat(left);   /* ค้าง (หมดเวลา) = ส่งรอบถัดไป ตามรายการที่เซิร์ฟเวอร์บอก */
        if (r.left && r.done + (r.stale || 0) + (r.failed || 0) === 0) throw new Error("ระบบไม่คืบหน้า ลองใหม่อีกครั้ง");
        return step();
      });
    }
    step().then(function () {
      st.noPrice = false;
      var m = approve ? "อนุมัติ " + tot.done + " รายการ" : "ปัดตก " + tot.done + " รายการ";
      if (tot.stale) m += " · ข้อมูลเปลี่ยนแล้ว " + tot.stale;
      if (tot.failed) m += " · เขียนไม่สำเร็จ " + tot.failed;
      say(m);
    }, function (e) { st.err = e.message + (tot.done ? " (ทำไปแล้ว " + tot.done + " รายการ)" : ""); }).then(function () {
      if (approve && tot.done) { st.scan = null; try { if (typeof loadData === "function") Promise.resolve(loadData(true)).then(function () { try { renderHub(); } catch (_) {} }, function () {}); } catch (_) {} }
      st.busy = false; st.prog = ""; var keep = st.err; return call("aiList").then(function (d) { st.list = d; st.sel = {}; st.err = keep; }, function () {});
    }).then(function () { paint(true); badge(); });
  }
  function importFile(file) {
    if (file.size > MAX_FILE) { st.err = "ไฟล์ใหญ่เกินไป (ไม่เกิน 300 รายการต่อไฟล์)"; paint(); return; }
    var rd = new FileReader();
    rd.onerror = function () { st.err = "อ่านไฟล์ไม่ได้"; paint(); };
    rd.onload = function () {
      var j; try { j = JSON.parse(String(rd.result)); } catch (_) { st.err = "ไฟล์นี้ไม่ใช่ไฟล์ข้อเสนอ (.json)"; paint(); return; }
      var items = Array.isArray(j) ? j : (j && Array.isArray(j.items) ? j.items : null);
      if (!items || !items.length) { st.err = "ไม่พบรายการข้อเสนอในไฟล์"; paint(); return; }
      st.busy = true; st.err = ""; paint(true);
      call("aiPropose", { items: items }, 120000).then(function (r) {
        st.imported = r; say("นำเข้า " + r.added + " รายการ" + (r.skippedTotal ? " · ข้าม " + r.skippedTotal : ""));
        if (r.skippedTotal) showSkipped(r);
      }, function (e) { st.err = e.message; }).then(function () { st.busy = false; var keep = st.err; return call("aiList").then(function (d) { st.list = d; st.sel = {}; st.err = keep; }, function () {}); })
        .then(function () { paint(); badge(); });
    };
    rd.readAsText(file);
  }
  function showSkipped(r) {
    if (typeof modal !== "function") return;
    modal('<h3>นำเข้า ' + Number(r.added) + ' รายการ · ข้าม ' + Number(r.skippedTotal) + '</h3><p class="x13-mp">รายการที่ข้ามไม่ผ่านกฎ จึงไม่ถูกนำเข้า</p><ul class="x13-skip" id="x13Skip"></ul><div class="mrow"><button type="button" class="btn mclose">ปิด</button></div>');
    var ul = $("#x13Skip"); if (!ul) return;
    (r.skipped || []).slice(0, 50).forEach(function (s) { var li = el("li", ""); li.appendChild(el("b", "", (s.code || "—") + (s.field ? " · " + s.field : ""))); li.appendChild(document.createTextNode(" " + s.why)); ul.appendChild(li); });
  }

  /* ---------- สไตล์ (ใช้ตัวแปรสีของแม่บท V4) ---------- */
  function css() {
    if ($("#x13Css")) return;
    var s = el("style", ""); s.id = "x13Css";
    s.textContent = [
      "#x13Btn{display:flex;align-items:center;gap:14px;width:100%;min-height:72px;margin:var(--gutter,10px) 0 0;padding:16px 20px;border:0;border-radius:var(--r-lg,18px);background:var(--card,#fff);color:var(--navy,#062B63);cursor:pointer;text-align:left;font-family:inherit}",
      "#x13Btn:hover{background:var(--tint,#EEF2F8)}#x13Btn .x13-bt{display:flex;flex-direction:column;flex:1;min-width:0}#x13Btn b{font-size:18px}#x13Btn small{color:var(--gray,#5A5F67);font-size:13px}",
      "#x13Btn .x13-arrow{width:36px;height:36px;border-radius:999px;background:var(--tint,#EEF2F8);display:grid;place-items:center;flex:none}#x13Btn:hover .x13-arrow{background:var(--lime,#C5F04A)}",
      "#hub.x13-open .hubhead,#hub.x13-open .hubcaro,#hub.x13-open #projCard,#hub.x13-open #x12Home,#hub.x13-open #x12Brands,#hub.x13-open .mafc-tools,#hub.x13-open #x13Btn{display:none!important}",
      "#x13Page{margin-top:6px;padding-bottom:var(--gutter,10px);color:var(--ink,#16181D)}",
      ".x13-head,.x13-body{background:var(--card,#fff);border-radius:var(--r-lg,18px);padding:16px 20px;margin-bottom:var(--gutter,10px)}",
      ".x13-head{display:flex;align-items:center;gap:14px;flex-wrap:wrap}.x13-title h2{margin:0;font-size:22px;color:var(--navy,#062B63)}.x13-title p{margin:2px 0 0;color:var(--gray,#5A5F67);font-size:14px}",
      ".x13-back{min-height:44px;display:inline-flex!important;align-items:center;gap:4px}",
      ".x13-tabs{display:flex;gap:6px;margin-bottom:var(--gutter,10px);flex-wrap:wrap}.x13-tab{min-height:44px;padding:0 18px;border-radius:999px;border:1.5px solid var(--hair-strong,#8A8578);background:transparent;color:var(--navy,#062B63);font:inherit;cursor:pointer}",
      "html.ds4 .x13-tab{border-color:rgba(255,255,255,.35);color:#fff}html.ds4 .x13-tab.on{color:var(--navy,#062B63)}",
      ".x13-tab.on{background:var(--lime,#C5F04A);border-color:var(--lime,#C5F04A);color:var(--navy,#062B63);font-weight:700}",
      ".x13-bar,.x13-acts{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}.x13-sum{flex:1;min-width:200px;color:var(--gray,#5A5F67);font-size:14px}",
      ".x13-bar .btn,.x13-acts .btn,.x13-more{min-height:44px}.x13-acts .btn:disabled{opacity:.45;cursor:not-allowed}.x13-all{display:inline-flex;align-items:center;gap:8px;min-height:44px;flex:1;min-width:160px}",
      ".x13-all input,.x13-pick input{width:22px;height:22px;accent-color:var(--navy,#062B63)}.x13-pick{display:grid;place-items:center;min-width:44px;min-height:44px;flex:none}",
      ".x13-chips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}.x13-chip{min-height:36px;padding:0 12px;border-radius:999px;border:1px solid var(--hair-strong,#8A8578);background:var(--card,#fff);color:var(--ink,#16181D);font:inherit;font-size:14px;cursor:pointer}",
      ".x13-chip.on{background:var(--navy,#062B63);border-color:var(--navy,#062B63);color:#fff}",
      ".x13-rows{list-style:none;margin:0;padding:0}.x13-row{display:flex;gap:12px;padding:12px 0;border-top:1px solid var(--hair,#E3E0D8);align-items:flex-start}",
      ".x13-ra{display:flex;flex-direction:column;gap:4px;width:150px;flex:none;align-items:flex-start}.x13-rb{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}.x13-rb b{color:var(--navy,#062B63)}.x13-rb small{color:var(--gray,#5A5F67)}",
      ".x13-code{font-weight:700;color:var(--navy,#062B63)}.x13-link{all:unset;cursor:pointer;font-weight:700;color:var(--blue,#0047AB);text-decoration:underline;min-height:28px;display:inline-flex;align-items:center}.x13-link:focus-visible{outline:2.5px solid var(--navy,#062B63);outline-offset:2px}",
      ".x13-cat{font-size:13px;color:var(--gray,#5A5F67);overflow-wrap:anywhere}.x13-sev,.x13-conf{font-size:12px;padding:2px 8px;border-radius:999px;background:var(--layer-1,#F4F2ED);color:var(--ink,#16181D)}",
      ".x13-s3 .x13-sev{background:var(--warn-bg,#FCEDEA);color:var(--warn,#B4341C);font-weight:700}.x13-s2 .x13-sev{background:var(--orange-bg,#FCEDE3);color:#7A4300}",
      ".x13-c3{background:var(--ok-bg,#E8F5EE);color:var(--ok,#1E7A4C)}.x13-c1{background:var(--orange-bg,#FCEDE3);color:#7A4300}",
      ".x13-chg{overflow-wrap:anywhere}.x13-chg del{color:var(--gray,#5A5F67)}.x13-chg ins{text-decoration:none;font-weight:700;background:var(--ok-bg,#E8F5EE);color:var(--ink,#16181D);padding:1px 6px;border-radius:6px}",
      ".x13-src{color:var(--blue,#0047AB);font-size:14px;align-self:flex-start;min-height:28px;display:inline-flex;align-items:center}.x13-stale{opacity:1}.x13-warn{color:var(--warn,#B4341C)!important;font-weight:700}",
      ".x13-err{color:var(--warn,#B4341C);background:var(--warn-bg,#FCEDEA);padding:10px 14px;border-radius:var(--r-md,12px);margin:0 0 12px}.x13-wait,.x13-empty,.x13-note{color:var(--gray,#5A5F67);margin:8px 0}",
      ".x13-more{display:flex!important;margin:12px auto 0;align-items:center}.x13-mp{color:var(--gray,#5A5F67)}.x13-skip{max-height:40vh;overflow:auto;padding-left:18px}.x13-skip li{margin:4px 0}",
      ".x13-ghead{list-style:none;padding:14px 0 4px;border-top:2px solid var(--navy,#062B63);font-weight:700;color:var(--navy,#062B63)}.x13-newd{font-weight:700}.x13-kv{display:flex;flex-wrap:wrap;gap:6px}.x13-k{font-size:13px;background:var(--layer-1,#F4F2ED);border-radius:6px;padding:2px 8px;overflow-wrap:anywhere}.x13-k i{font-style:normal;color:var(--gray,#5A5F67)}.x13-off{text-decoration:line-through}.x13-doc{color:var(--ink-2,#3C4149)!important;overflow-wrap:anywhere}.x13-np{flex:1 1 100%}",
      "@media (max-width:640px){.x13-row{flex-wrap:wrap}.x13-ra{width:auto;flex-direction:row;flex-wrap:wrap;align-items:center;flex:1 1 60%}.x13-rb{flex:1 1 100%}.x13-prop .x13-rb{padding-left:56px}.x13-head,.x13-body{padding:14px}}",
      "@media print{#x13Btn,#x13Page{display:none!important}}"
    ].join("\n");
    document.head.appendChild(s);
  }

  /* ---------- เริ่ม ---------- */
  var timer = 0;
  function tick() { timer = 0; try { css(); ensureBtn(); } catch (_) {} }
  function schedule() { if (!timer) timer = setTimeout(tick, 150); }
  function boot() {
    tick();
    try {
      new MutationObserver(function (recs) {
        for (var i = 0; i < recs.length; i++) { var t = recs[i].target, e = t.nodeType === 1 ? t : t.parentElement; if (!e || !e.closest || !e.closest("#x13Page, #x13Btn")) { schedule(); return; } }
      }).observe(document.body, { childList: true, subtree: true });
    } catch (_) {}
    setInterval(schedule, 3000);   /* สถานะล็อกอินเปลี่ยนโดยไม่แตะ DOM */
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape" || !st.open || e.defaultPrevented) return;
      if ($("#modalHost .ov, .mafc-qa, .mafc-p3, #mafcDrawer.show, #mafcLB[open], #presDeck, #boardOv")) return;
      closePage();
    });
    document.addEventListener("click", function (e) {
      try { if (st.open && e.target && e.target.closest && e.target.closest('.ds4-bnav [data-a="hub"], #projBack, #appBack')) closePage(); } catch (_) {}
    }, true);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();

  window.__mafcAi = { open: openPage, close: closePage, state: function () { return st; }, can: can };
})();
