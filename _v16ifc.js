/* =========================================================================
   MA.FC CENTRAL SPEC — addon p16 : นำ IFC เข้า แล้วใส่สเปกบนโมเดล  (_v16ifc.js)
   -------------------------------------------------------------------------
   1) เปิดไฟล์ IFC ในเครื่องผู้ใช้ (ไฟล์ไม่ถูกส่งออกไปไหน) อ่านด้วย web-ifc ใน Web Worker
   2) แตะชิ้นงานในโมเดล เลือกวัสดุจากคลัง
   3) AI เสนอวัสดุจากคลังเท่านั้น คนเป็นผู้ยืนยัน ก่อนยืนยันไม่มีอะไรลงโครงการ
   4) ที่ยืนยันแล้วลงเป็นรายการของโครงการ แยกตามชั้น พร้อมจำนวนจากโมเดล → ส่ง BOQ ต่อด้วย p15
   ไม่แตะเครื่องยนต์เดิม: ห่อ renderProjDetail เท่านั้น · ไม่มีรหัสลับในไฟล์นี้
   ที่เก็บ: p.cover.ifc = { file, at, spec:{ <ชนิดในโมเดล>:{ code, cat, by } } } และ item.ifc / item.ifcq
   AI: window.__mafcAI(prompt) → JSON (เว็บจริงต้องต่อเซิร์ฟเวอร์เอง) หรือ claude.use("sample") เมื่อเปิดเป็นอาร์ติแฟกต์
   ========================================================================= */
(function () {
  "use strict";
  if (window.__mafcIfc16) return; window.__mafcIfc16 = 1;
  if (typeof window.renderProjDetail !== "function") return;
  var CATN = { F: "พื้น", W: "ผนัง", C: "ฝ้าเพดาน", R: "หลังคา", D: "ประตูหน้าต่าง", G: "ราวกันตก", WC: "สุขภัณฑ์" }, ORDER = ["F", "W", "C", "R", "D", "G", "WC"];
  var TAB = { F: /^F-/, W: /^(W-|AR1)/, C: /^C-/, R: /^(R|EA)-/, D: /^D\+W/, G: /^G-/, WC: /^WC-/ };
  var COL = { none: 0xb9c4d6, ai: 0xf2a73b, ok: 0x2f9e6b, skip: 0xe3e7ee, sel: 0x1f6feb };
  var STN = { none: "ยังไม่ใส่", ai: "มีข้อเสนอ", ok: "ยืนยันแล้ว", skip: "ข้าม" };
  var SRC = (document.currentScript && document.currentScript.src || "").replace(/[^\/]*$/, "");
  var PRE = (document.currentScript && /\/av16/.test(document.currentScript.src || "")) ? "av" : "_v";
  var models = {}, props = {}, D = null;      /* models[pid] = โมเดลที่เปิดอยู่ (ไม่เก็บถาวร) · props[pid] = ข้อเสนอที่ยังไม่ยืนยัน */

  function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function txt(v) { return String(v == null ? "" : v).trim(); }
  function fmt(n) { return Number(n).toLocaleString("en-US", { maximumFractionDigits: 2 }); }
  var sayT = 0;
  function say(m) {     /* กล่องเต็มจอบังข้อความของเว็บ จึงต้องมีที่แสดงในกล่องเอง */
    var d = document.getElementById("v16"), x = d && d.querySelector(".v16-say"); if (!x) { if (typeof toast === "function") toast(m); return; }
    x.textContent = m; x.classList.add("on"); clearTimeout(sayT); sayT = setTimeout(function () { x.classList.remove("on"); }, 5000);
  }
  function link(p) { var c = p.cover || (p.cover = {}); if (!c.ifc || typeof c.ifc !== "object") c.ifc = { file: "", spec: {} }; if (!c.ifc.spec) c.ifc.spec = {}; return c.ifc; }

  /* ---------- คลังวัสดุ ---------- */
  function lib(c) {
    var out = [], seen = {};
    CATS.forEach(function (k) { if (!TAB[c].test(k.sheet || k.id)) return; (ROWS[k.id] || []).forEach(function (r) { if (!txt(r.desc) || seen[r.code]) return; seen[r.code] = 1; out.push({ cat: k, r: r, task: /^[A-Z]+Q\d/i.test(r.code) }); }); });
    return out;
  }
  function find(c, code) { var L = lib(c); for (var i = 0; i < L.length; i++) if (L[i].r.code === code) return L[i]; return null; }
  function anyCode(code) { for (var i = 0; i < ORDER.length; i++) { var x = find(ORDER[i], code); if (x) return x; } return null; }
  function modelNos(s) { return (String(s).toUpperCase().replace(/_/g, " ").match(/\b(?:[A-Z]{1,4}-?\d{3,}[A-Z0-9]*|\d{3}\.\d{2}\.\d{3}|\d{8})\b/g) || []).filter(function (x) { return !/^DIV/.test(x); }).map(function (x) { return x.replace(/[-.]/g, ""); }).filter(function (x, i, a) { return a.indexOf(x) === i; }); }
  /* ขนาดเป็น ซม. ตามลำดับที่เขียน (กว้าง สูง) — อ่านไม่ออก = null */
  function dims(s) {
    s = String(s || ""); var m = s.match(/(\d+(?:\.\d+)?)\s*(mm|cm|m|มม\.?|ซม\.?|ม\.?)?\s*[xX×*]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m\b|มม|ซม|ม\.)?/); if (!m) return null;
    var a = +m[1], b = +m[3], u = (m[4] || m[2] || "").toLowerCase(), k = /^(mm|มม)/.test(u) ? 0.1 : /^(cm|ซม)/.test(u) ? (Math.max(a, b) < 5 ? 100 : 1) : /^(m|ม)/.test(u) ? 100 : Math.max(a, b) < 5 ? 100 : Math.max(a, b) >= 300 ? 0.1 : 1;
    if (/24\s*[xX]\s*24/.test(m[0])) { a = b = 60; k = 1; }
    if (!a || !b) return null; return [a * k, b * k];
  }
  function rowDims(r) { return dims(r.size) || dims(r.desc); }
  function typeDims(t) { return t.w && t.h ? [t.w * 100, t.h * 100] : dims(t.l); }
  function sizeFit(t, r) { if (!/^[FWD]$/.test(t.c)) return 0; var a = typeDims(t), b = rowDims(r); if (!a || !b) return 0; if (t.c === "D") return Math.abs(a[0] - b[0]) <= 1 && Math.abs(a[1] - b[1]) <= 1 ? 1 : -1;
    var up = function (x, y) { return x - y; }; a = a.slice().sort(up); b = b.slice().sort(up); return a.every(function (x, i) { return Math.abs(x - b[i]) <= 0.03 * Math.max(x, b[i]) + 0.4; }) ? 1 : -1; }
  function sizeOk(t, r) { return typeDims(t) && /^[FWD]$/.test(t.c) ? sizeFit(t, r) === 1 : true; }   /* แบบบอกขนาด → ต้องตรงจริง ไม่รู้ขนาด = ยังไม่ตรง */
  function dimTxt(d) { return d ? d.map(function (x) { return fmt(x); }).join("x") + " ซม." : ""; }

  /* ---------- เปิดโมเดล ---------- */
  function finish16(m, file) {
    m.file = file; m.sum = m.types.map(function (t, i) { return { i: i, t: t, n: 0, q: 0, r: 0, f: [0, 0, 0, 0, 0], fl: {}, d: 0, cv: 0 }; });
    m.elems.forEach(function (e) { var s = m.sum[e.t]; s.n++; if (e.b != null) { s.b = s.b || {}; s.b[e.b] = (s.b[e.b] || 0) + 1; } s.q += e.q; s.r += e.r; s.f[e.f]++; if (e.d) s.d++; s.fl[e.s] = (s.fl[e.s] || 0) + e.q; });
    m.byK = {}; m.types.forEach(function (t, i) { m.byK[t.k] = i; }); return m;
  }
  function gz(b64, T) {
    var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer().then(function (b) { return new T(b); });
  }
  function openBaked(url, name) { return fetch(url).then(function (r) { if (!r.ok) throw Error("โหลดโมเดลไม่ได้"); return r.json(); }).then(function (m) { return Promise.all([gz(m.pos, Uint16Array), gz(m.idx, Uint32Array)]).then(function (a) { m.pos = a[0]; m.idx = a[1]; return finish16(m, name); }); }); }
  function openFile(f, on) {
    return new Promise(function (ok, no) {
      var w; try { w = new Worker(SRC + PRE + "16ifcwork.js?v=2"); } catch (e) { no(Error("เครื่องนี้เปิดตัวอ่าน IFC ไม่ได้")); return; }
      w.onmessage = function (ev) { var d = ev.data; if (d.say) on(d.say, d.p); else { w.terminate(); if (d.err) no(Error(/memory|alloc|RangeError|Aborted/i.test(d.err) ? "หน่วยความจำไม่พอสำหรับไฟล์นี้ ลองเปิดบนคอมพิวเตอร์" : "อ่านไฟล์นี้ไม่ได้")); else if (!d.model.elems.length) no(Error("ไม่พบพื้น ผนัง ฝ้า ประตูหน้าต่าง หรือสุขภัณฑ์ในไฟล์นี้")); else ok(finish16(d.model, f.name)); } };
      w.onerror = function (e) { e.preventDefault && e.preventDefault(); w.terminate(); no(Error("เปิดตัวอ่าน IFC ไม่สำเร็จ")); };
      w.postMessage({ file: f, wasm: new URL(SRC + PRE + "16ifc.wasm", location.href).href });
    });
  }

  /* ---------- ลงรายการในโครงการ (คีย์ = หมวด|รหัส|ชั้น) ---------- */
  function place(m, s) { return m.storeys[s] ? m.storeys[s].n : "ไม่ระบุชั้น"; }
  function plan(p, m) {
    var L = link(p), P = {};
    Object.keys(L.spec).forEach(function (k) {
      var sp = L.spec[k], i = m.byK[k]; if (i == null || sp.skip) return; var s = m.sum[i], c = s.t.c;
      Object.keys(s.fl).forEach(function (f) {
        var loc = c === "R" ? "หลังคา" : place(m, f), key = [sp.cat, sp.code, loc].join("|"), x = P[key] || (P[key] = { key: key, sp: sp, c: c, loc: loc, q: 0, unit: s.t.u, types: [], boq: {}, miss: 0, geo: 0, cv: 0 });
        x.q += s.fl[f]; x.types.push(s.t.l); txt(sp.boq).split(", ").forEach(function (b) { if (b) x.boq[b] = 1; }); if (s.f[4]) x.miss = 1; x.geo += s.f[1]; x.cv += s.f[3];
      });
    });
    return P;
  }
  function pairOf(key) { return key.split("|").slice(0, 2).join("|"); }
  /* only = {หมวด|รหัส:1} ที่ผู้ใช้เพิ่งแตะ · ไม่ส่ง = อัปเดตทั้งโมเดล · dry = แค่บอกว่าจะเปลี่ยนอะไร */
  function sync(p, m, only, dry) {
    var L = link(p), P = plan(p, m), put = L.put || (L.put = {}), out = [], kept = {}, live = {};
    Object.keys(L.spec).forEach(function (k) { var s = L.spec[k]; if (!s.skip && m.byK[k] == null) live[s.cat + "|" + s.code] = 1; });
    /* แถวที่ผู้ใช้กรอกเลขเอง แต่ชื่อชั้นในไฟล์ใหม่เปลี่ยน: ย้ายไปชั้นที่จำนวนเดิมตรงกัน ถ้าจับคู่ไม่ได้ให้พักไว้ ไม่เพิ่มแถวซ้ำ */
    var move = {}, hold = {}, has = {}; p.items.forEach(function (it) { if (it.ifc) has[it.ifc] = 1; });
    var used = {}; Object.keys(L.spec).forEach(function (k) { var s = L.spec[k]; if (!s.skip) used[s.cat + "|" + s.code] = 1; });
    p.items.forEach(function (it) {
      if (!it.ifc || (only && !only[pairOf(it.ifc)]) || P[it.ifc] || live[pairOf(it.ifc)] || txt(it.qty) === txt(it.ifcq)) return;
      var c = Object.keys(P).filter(function (k) { return !has[k] && pairOf(k) === pairOf(it.ifc) && txt(it.ifcq) && qtyOf(P[k]) === txt(it.ifcq); });
      if (c.length === 1) { move[it.ifc] = c[0]; has[c[0]] = 1; } else hold[pairOf(it.ifc)] = 1;
    });
    var items = p.items.filter(function (it) {
      var to = it.ifc && move[it.ifc];
      if (to) { out.push({ k: "move", it: it, loc: P[to].loc }); kept[to] = 1; if (!dry) { if (it.location === it.ifc.split("|")[2]) it.location = P[to].loc; delete put[it.ifc]; put[to] = 1; it.ifc = to; it.ifcnote = note(P[to], m); it.ifcflag = flag(P[to]); } return true; }
      if (!it.ifc || (only && !only[pairOf(it.ifc)])) { if (it.ifc) kept[it.ifc] = 1; return true; }
      var x = P[it.ifc], mine = txt(it.qty) !== txt(it.ifcq);
      if (!x) { if (live[pairOf(it.ifc)]) return true; if (mine && (!only || used[pairOf(it.ifc)])) { out.push({ k: "keep", it: it }); return true; } out.push({ k: "del", it: it }); if (!dry) delete put[it.ifc]; return false; }
      kept[it.ifc] = 1; var q = qtyOf(x);
      if (txt(it.ifcq) !== q) { out.push({ k: mine ? "keep" : "upd", it: it, q: q }); }
      if (!dry) { if (!mine) it.qty = q; it.ifcq = q; it.ifcnote = note(x, m); it.ifcflag = flag(x); } return true;
    });
    Object.keys(P).forEach(function (k) {
      if (kept[k] || (only && !only[pairOf(k)]) || put[k]) return;     /* put = เคยลงแล้วผู้ใช้ลบแถวเอง ไม่เติมกลับ */
      var x = P[k], row = find(x.c, x.sp.code); if (!row) return; var r = row.r, q = qtyOf(x); if (hold[pairOf(k)]) { out.push({ k: "hold", code: r.code, loc: x.loc, q: q, u: x.unit }); return; } out.push({ k: "add", code: r.code, loc: x.loc, q: q, u: x.unit }); if (dry) return;
      items.push({ iid: "im" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), catId: row.cat.sheet, catCode: row.cat.code, catName: row.cat.name, section: r.section || "", code: r.code, desc: r.desc, size: r.size, brand: r.brand, link: r.link, grade: r.grade, img: r.img || "", price: r.price || "", location: x.loc, qty: q, unit: x.unit, a1: "", a2: "", roof: "", note: "", ifc: k, ifcq: q, ifcnote: note(x, m), ifcflag: flag(x) }); put[k] = 1;
    });
    if (dry) return out; p.items = items; if (!only) L.file = m.file; else if (!L.file) L.file = m.file; p.updatedAt = Date.now(); saveProjects(); return out;
  }
  function qtyOf(x) { return x.miss ? "" : String(Math.round(x.q * 100) / 100); }
  function flag(x) { return [x.miss ? "โมเดลไม่มีจำนวน" : "", x.geo ? "พื้นที่คิดจากรูปทรง ไม่ตรงเลขที่ Revit ส่งมา" : "", x.cv ? "มีชิ้นโค้งหรือซับซ้อน ควรตรวจพื้นที่ซ้ำ" : ""].filter(Boolean).join(" · "); }
  function note(x, m) { return "จากโมเดล " + m.file + ": " + x.types.slice(0, 3).join(", ") + (x.types.length > 3 ? " และอีก " + (x.types.length - 3) + " ชนิด" : "") + (Object.keys(x.boq).length ? " · รหัส BOQ " + Object.keys(x.boq).join(", ") : ""); }

  /* ---------- รหัส BOQ ของวัสดุ ----------
     มาจากเล่ม BOQ ที่ผูกชิ้นงานด้วย GUID (m.boq) หรือที่ผู้ใช้กรอกเอง (p.cover.ifc.boq[ชนิด]) ไม่เดารหัสให้ */
  function boqOf(p, m, t, e) {
    var L = link(p), my = txt((L.boq || {})[t.k]), sp = L.spec[t.k]; if (my) return [{ c: my, my: 1 }];
    if (!m || !m.boq) return sp && sp.boq ? sp.boq.split(", ").map(function (x) { return { c: x.replace(/ \(.*$/, ""), old: 1 }; }) : [];
    if (e) return e.b != null ? [m.boq.lines[e.b]] : e.x ? [{ c: e.x, lost: 1 }] : [];     /* แตะชิ้นไหน บอกเฉพาะรหัสของชิ้นนั้น */
    var b = (m.sum[m.byK[t.k]] || {}).b; if (!b) return [];
    return Object.keys(b).sort(function (x, y) { return b[y] - b[x]; }).map(function (i) { return m.boq.lines[i]; });
  }
  /* รหัส Central Spec ที่เล่ม BOQ เขียนไว้ เช่น "(F13-3)" · F3-6-2 เป็นรหัสในแบบ ไม่นับ */
  function specIn(s) { return (String(s).match(/(?:^|[^A-Za-z0-9-])[A-Z]{1,4}\d{0,2}-\d{1,3}(?![\d-])/g) || []).map(function (x) { return x.replace(/^[^A-Za-z]+/, ""); }).filter(function (x, i, a) { return a.indexOf(x) === i; }); }
  function boqLines(p, m, t) { return boqOf(p, m, t).map(function (x) { return [x.i].concat(x.m || []).join(" ; "); }).join(" ; "); }
  /* ข้อความจากเล่ม BOQ: รหัสสเปกในข้อความกดได้ · ไม่มีรหัสแต่เลขรุ่นตรงคลังแถวเดียว = ต่อท้ายให้ */
  function linkify(s) {
    var C = specIn(s).filter(anyCode), out = h(s), done = {};
    C.forEach(function (c) { out = out.replace(new RegExp("(^|[^A-Za-z0-9-])" + c + "(?![\\d-])"), function (a, b) { return b + chip(c); }); done[c] = 1; });
    if (!C.length) { var nos = modelNos(s), H = {}; if (nos.length) ORDER.forEach(function (o) { lib(o).forEach(function (x) { var b = modelNos(x.r.desc + " " + x.r.size); if (nos.some(function (a) { return b.indexOf(a) >= 0; })) H[x.r.code] = 1; }); }); H = Object.keys(H); if (H.length === 1) out += " " + chip(H[0]); }
    return out;
  }
  function chip(c, cat) { return '<button type="button" class="v19-c" data-cs="' + h(c) + '"' + (cat ? ' data-cat="' + h(cat) + '"' : "") + ">" + h(c) + "</button>"; }
  /* ข้อความที่เก็บกับโครงการ: ชนิดเดียวมีหลายรหัส ให้บอกจำนวนของแต่ละรหัส */
  function boqNote(p, m, t) {
    var B = boqOf(p, m, t); if (B.length < 2 || B[0].old) return boqTxt(p, m, t); var i = m.byK[t.k], Q = {};
    m.elems.forEach(function (e) { if (e.t === i) { var c = e.b != null ? m.boq.lines[e.b].c : "ไม่มีรหัส"; Q[c] = (Q[c] || 0) + e.q; } });
    return Object.keys(Q).map(function (c) { return c + " (" + fmt(Q[c]) + " " + t.u + ")"; }).join(", ");
  }
  /* ผลรวมในโมเดลของบรรทัด BOQ เดียวกัน เทียบกับเล่ม */
  function lineCmp(m, x) {
    if (x.q == null) return ""; var u = String(x.u).replace(/บาน|ชุด/, "ชุด"), q = 0, ok = true, i = m.boq ? m.boq.lines.indexOf(x) : -1; if (i < 0) return "";
    m.elems.forEach(function (e) { if (e.b === i) { if (m.types[e.t].u !== u) ok = false; q += e.q; } });
    var a = "ในเล่มใส่ " + fmt(x.q) + " " + x.u; if (!ok || !q) return a; var d = x.q / q;
    return a + (Math.abs(d - 1) <= 0.02 ? " ตรงกับโมเดล" : ", โมเดลรวม " + fmt(q) + " " + x.u + (d > 1 && d <= 1.12 ? " (เล่มอาจรวมเผื่อ)" : " ตัวเลขต่างกัน ควรตรวจ"));
  }
  function boqTxt(p, m, t) { return boqOf(p, m, t).map(function (x) { return x.c; }).join(", "); }

  /* ---------- ข้อเสนอ ---------- */
  function stateOf(p, k) { var s = link(p).spec[k]; if (s) return s.skip ? "skip" : "ok"; var a = (props[p.id] || {})[k]; return a && a.picks.length ? "ai" : "none"; }
  /* แบบระบุรุ่นไว้แล้วแต่คลังไม่มีรุ่นนั้น → ข้อเสนอทุกตัวเป็นของทดแทน ห้ามนับว่าตรง */
  function lacks(t) { var n = modelNos(t.n); if (!n.length) return ""; return lib(t.c).some(function (x) { var b = modelNos(x.r.desc + " " + x.r.size); return n.some(function (a) { return b.indexOf(a) >= 0; }); }) ? "" : n[0]; }
  function clash(t, picked) {     /* รหัสในแบบไปตรงกับรหัสคลังที่เป็นคนละของ */
    var m = t.l.match(/^\s*([A-Z]{1,3}\d+-\d+)/i), x = m && anyCode(m[1].toUpperCase()); if (!x || x.r.code === picked) return "";
    var ds = txt(x.r.desc); return "ระวังเลขรหัสชนกัน: " + m[1].toUpperCase() + " ในคลังคือ “" + (ds.length > 80 ? ds.slice(0, 80).replace(/\s+\S*$/, "") + "…" : ds) + "”" + (sizeFit(t, x.r) < 0 ? " ขนาดไม่ตรงกับแบบ" : "") + " ตรวจให้ตรงกับชื่อในโมเดลก่อนใช้";
  }
  function byModelNo(m, p) {      /* เลขรุ่นตรงกันพอดี ไม่ต้องใช้ AI */
    var n = 0, B = props[p.id] || (props[p.id] = {});
    m.types.forEach(function (t) {
      if (link(p).spec[t.k] || (B[t.k] && B[t.k].exact)) return; var bl = boqLines(p, m, t), bc = specIn(bl).filter(function (c) { return find(t.c, c); });
      if (bc.length && !(B[t.k] && B[t.k].boq)) { var wait = /รอสเปก/.test(bl), est = /ประมาณการ/.test(bl), same = bc.length === 1 && t.l.toUpperCase().indexOf(bc[0]) >= 0;
        /* เล่มแค่ทวนรหัสจากชื่อในแบบ: นับว่าตรงต่อเมื่อเล่มเขียนยี่ห้อหรือรุ่นตรงกับคลังด้วย */
        if (!wait && bc.length === 1) { var dsc = (find(t.c, bc[0]).r.desc + " " + find(t.c, bc[0]).r.brand).toUpperCase(), wd = (bl.replace(/[A-Z]{1,4}\d{0,2}-\d{1,3}/g, " ").toUpperCase().match(/[A-Z][A-Z0-9]{2,}|ตราช้าง|ยิปรอค/g) || []).filter(function (w) { return !/^(IFC|WPC|UPVC|SPC|MASS|CEILINGS?|FLOORS?|TERRAZZO)$/.test(w) && dsc.indexOf(w) >= 0; }); if (!wd.length) est = est || "x"; } B[t.k] = { boq: 1, st: bc.length === 1 && !wait && !est ? "match" : "choose", picks: bc.slice(0, 3).map(function (c) { return { code: c, why: "เล่ม BOQ เขียนรหัสนี้ไว้" + (wait ? " แต่ระบุว่ารอสเปก" : est === true ? " แต่เป็นการประมาณการ" : est ? " แต่ไม่บอกยี่ห้อหรือรุ่น อาจเป็นรหัสในแบบ ตรวจก่อนใช้" : "") }; }), ask: "", by: "BOQ" }; n++; }
      if (B[t.k] && B[t.k].boq) return;
      var own = modelNos(t.n), bm = own.length ? [] : modelNos(bl), nos = own.length ? own : bm; if (!nos.length) return;
      var hit = lib(t.c).filter(function (x) { var b = modelNos(x.r.desc + " " + x.r.size); return nos.some(function (a) { return b.indexOf(a) >= 0; }); });
      if (hit.length === 1) { B[t.k] = { exact: 1, st: "match", picks: [{ code: hit[0].r.code, why: "เลขรุ่น " + nos.find(function (a) { return modelNos(hit[0].r.desc + " " + hit[0].r.size).indexOf(a) >= 0; }) + (bm.length ? " ที่ระบุใน BOQ ตรงกัน" : " ตรงกัน") }], by: "รุ่น" }; n++; }
    });
    return n;
  }
  var aiFn = null;
  function hasAI() { return !!(typeof window.__mafcAI === "function" || (window.claude && window.claude.use)); }   /* เว็บจริงที่ยังไม่ต่อ AI: ไม่โชว์ปุ่มที่กดแล้วไม่ทำงาน */
  function getAI() {
    if (typeof window.__mafcAI === "function") return Promise.resolve(window.__mafcAI);
    if (aiFn) return Promise.resolve(aiFn);
    if (!window.claude || !window.claude.use) return Promise.resolve(null);
    return window.claude.use("sample").then(function (s) { if (!s) return null; aiFn = function (t, o) { return s.json(t, o); }; return aiFn; }, function () { return null; });
  }
  function prompt(c, ts, wish) {
    var rows = lib(c).filter(function (x) { return !x.task; });
    return "คุณเป็นผู้ช่วยเขียนสเปกวัสดุก่อสร้าง จับคู่ชนิดงานในโมเดล IFC กับวัสดุในคลังของบริษัท หมวด" + CATN[c] + "\n\nกติกา\n" +
      "1. เลือกได้เฉพาะรหัสที่อยู่ในคลังด้านล่าง ห้ามแต่งรหัสใหม่\n2. ตัดสินจากชนิดวัสดุ ตำแหน่งใช้งาน (ภายใน/ภายนอก/ห้องน้ำ) และขนาด ห้ามใช้เลขรหัสที่ขึ้นต้นชื่อในโมเดลเป็นหลักฐาน เพราะเป็นคนละระบบเลขกับคลัง\n" +
      '3. ถ้ามีวัสดุเดียวที่ตรงชัดเจน st="match" ให้ 1 รหัส\n4. ถ้าแบบบอกแค่ประเภทหรือขนาด แล้วคลังมีหลายตัวที่ใช้ได้ st="choose" ให้ไม่เกิน 3 รหัส เรียงจากเหมาะที่สุด\n5. ถ้าคลังไม่มีของที่ตรงประเภท หรือชื่อในโมเดลไม่บอกว่าเป็นอะไร st="none" picks เป็น [] และบอกใน ask ว่าขาดอะไร\n6. ถ้าชื่อในโมเดลระบุเลขรุ่นที่ไม่มีในคลัง ห้ามตอบ match ให้ตอบ choose หรือ none และบอกใน ask ว่าคลังไม่มีรุ่นนั้น\n7. ขนาดต่างกันห้ามตอบ match\n8. why และ ask เป็นภาษาไทย สั้น ไม่เกิน 15 คำ\n' +
      (wish ? "\nความต้องการของผู้ใช้ (ใช้คัดเลือกในคลังเท่านั้น): " + JSON.stringify(wish) + "\n" : "") +
      "\nชนิดงานในโมเดล\n" + ts.map(function (t) { return JSON.stringify({ id: t.i, name: t.l, size_cm: typeDims(t) || undefined, kind: c === "D" ? (/หน้าต่าง|window|^AW/i.test(t.n) ? "หน้าต่าง" : "ประตู") : undefined }); }).join("\n") +
      "\n\nคลัง (รหัส | กลุ่ม | รายละเอียด | ขนาด | แบรนด์ | เกรด)\n" + rows.map(function (x) { var r = x.r; return [r.code, r.section, r.desc, r.size, r.brand, r.grade].map(function (v) { return txt(v).replace(/[\s|]+/g, " ").slice(0, 130); }).join(" | "); }).join("\n") +
      '\n\nตอบเป็น JSON array เท่านั้น ครบทุก id: [{"id":0,"st":"match|choose|none","picks":[{"code":"","why":""}],"ask":""}]';
  }
  function take(p, m, c, ts, ans) {
    var B = props[p.id] || (props[p.id] = {}), ok = {}, bad = 0; if (ans && !Array.isArray(ans)) ans = ans.items || ans.result || []; if (!Array.isArray(ans)) throw Error("format");
    ans.forEach(function (a) {
      var t = ts.find(function (x) { return x.i === Number(a && a.id); }); if (!t || link(p).spec[t.k]) return; var u = {};
      var picks = (Array.isArray(a.picks) ? a.picks : []).filter(function (x) { var c0 = txt(x && x.code), r = find(c, c0); if (!r) { if (c0) bad++; return false; } if (u[c0]) return false; u[c0] = 1; return true; }).slice(0, 3).map(function (x) { return { code: txt(x.code), why: txt(x.why).slice(0, 140) }; });
      ok[t.i] = 1; B[t.k] = { st: !picks.length ? "none" : a.st === "match" && picks.length === 1 ? "match" : "choose", picks: picks, ask: txt(a.ask).slice(0, 160), by: "ai" };
    });
    ts.forEach(function (t) { if (!ok[t.i] && !B[t.k] && !link(p).spec[t.k]) B[t.k] = { st: "none", picks: [], ask: "AI ไม่ได้ตอบรายการนี้ ลองเสนอใหม่", by: "ai", fail: 1 }; });
    return bad;
  }
  function sure(p, t) { var a = (props[p.id] || {})[t.k]; if (!a || link(p).spec[t.k] || a.st !== "match" || a.picks.length !== 1) return false; var r = find(t.c, a.picks[0].code); return !!r && (a.exact || (sizeOk(t, r.r) && !lacks(t))); }
  function confirm(p, t, code, by) { var r = find(t.c, code); if (!r) return false; var L = link(p), pr = r.cat.sheet + "|" + code; L.spec[t.k] = { code: code, cat: r.cat.sheet, by: by }; var bq = boqNote(p, models[p.id], t); if (bq) L.spec[t.k].boq = bq; L.spec[t.k].l = t.l; if (L.put) Object.keys(L.put).forEach(function (k) { if (pairOf(k) === pr) delete L.put[k]; }); return pr; }

  /* ---------- หน้าจอ ---------- */
  function openView(p, m) {
    if (D) D.close();
    var d = document.createElement("dialog"); d.className = "v16"; d.id = "v16"; d.setAttribute("aria-label", "ใส่สเปกบนโมเดล");
    d.innerHTML = '<header class="v16-top"><div><h3>ใส่สเปกบนโมเดล</h3><p>' + h(m.file) + '</p></div><button type="button" class="v16-x" data-a="close" aria-label="ปิด">✕</button></header>' +
      '<div class="v16-main"><section class="v16-3d" aria-label="โมเดล 3 มิติ"><canvas></canvas><div class="v16-fl" role="group" aria-label="เลือกชั้น"></div><button type="button" class="v16-fit" data-a="fit">มุมเริ่มต้น</button><div class="v16-lg"></div><p class="v16-no3d" hidden>เครื่องนี้แสดงภาพ 3 มิติไม่ได้ เลือกจากรายการได้ตามปกติ</p></section>' +
      '<section class="v16-side"><div class="v16-hd"></div><div class="v16-body" tabindex="-1"></div></section></div><p class="v16-say" role="status" aria-live="polite"></p>';
    document.body.appendChild(d); d.showModal(); document.documentElement.classList.add("v16-lock");
    var S = { cat: "", fl: -1, sel: null, elem: null, q: "", busy: "", ab: null, showAll: false }, V = null, el = function (s) { return d.querySelector(s); };
    byModelNo(m, p);
    D = { close: function () { if (S.ab) S.ab.abort(); if (window.__mafcSpecLink) window.__mafcSpecLink.hide(true); if (V) V.free(); V = null; D = null; document.documentElement.classList.remove("v16-lock"); if (d.open) d.close(); d.remove(); window.renderProjDetail(p); var b = document.getElementById("v16open"); if (b) b.focus({ preventScroll: true }); } };
    d.addEventListener("cancel", function (e) { e.preventDefault(); if (S.sel != null) back(); else if (S.rev) { S.rev = false; draw(); } else D.close(); });

    function real(s) { return s.t.u !== "ตร.ม." || s.q >= 0.05; }
    function types() { return m.sum.filter(real); }
    function vis(s) { return (!S.cat || s.t.c === S.cat) && (S.fl < 0 || s.fl[S.fl] != null); }
    function count() { var n = { none: 0, ai: 0, ok: 0, skip: 0 }; types().forEach(function (s) { n[stateOf(p, s.t.k)]++; }); return n; }
    function done(msg, pairs) { var o = {}; pairs.forEach(function (x) { if (x) o[x] = 1; }); sync(p, m, o); draw(); if (msg) say(msg); }
    function pairIn(t) { var x = link(p).spec[t.k]; return x && !x.skip ? x.cat + "|" + x.code : ""; }
    function scope() { return types().filter(function (s) { return vis(s) && sure(p, s.t); }); }

    function head() {
      var n = count(), tot = types().length, su = scope().length, C = {};
      types().forEach(function (s) { C[s.t.c] = (C[s.t.c] || 0) + 1; });
      el(".v16-hd").innerHTML = '<p class="v16-pr"><b>' + n.ok + "</b> จาก " + tot + " ชนิดยืนยันแล้ว" + (n.skip ? " · ข้าม " + n.skip : "") + '</p><div class="v16-bar"><i style="width:' + n.ok / tot * 100 + '%"></i><i class="a" style="width:' + n.ai / tot * 100 + '%"></i></div>' +
        (S.busy ? '<div class="v16-busy" role="status"><span>' + h(S.busy) + '</span><button type="button" class="btn ghost" data-a="stop">หยุด</button></div>' : "") + (S.sel != null || S.rev ? "" : (S.busy ? "" :
          '<div class="v16-acts">' + (hasAI() ? '<button type="button" class="btn v16-ai" data-a="ai">ให้ AI เสนอสเปก' + (S.cat ? "หมวด" + CATN[S.cat] : "") + "</button>" : "") + (su ? '<button type="button" class="btn" data-a="sure">ดูที่ตรงชัดเจน ' + su + " ชนิด</button>" : "") + "</div>") +
          '<div class="v16-chips" role="group" aria-label="หมวด"><button type="button" data-c="" aria-pressed="' + !S.cat + '">ทั้งหมด</button>' + ORDER.filter(function (c) { return C[c]; }).map(function (c) { return '<button type="button" data-c="' + c + '" aria-pressed="' + (S.cat === c) + '">' + CATN[c] + " " + C[c] + "</button>"; }).join("") + "</div>");
      el(".v16-lg").innerHTML = ["none", "ai", "ok"].map(function (k) { return '<span><i style="background:#' + COL[k].toString(16) + '"></i>' + STN[k] + "</span>"; }).join("");
      el(".v16-fl").innerHTML = '<button type="button" data-f="-1" aria-pressed="' + (S.fl < 0) + '">ทั้งหลัง</button>' + m.storeys.map(function (f, i) { return '<button type="button" data-f="' + i + '" aria-pressed="' + (S.fl === i) + '">' + h(f.n) + "</button>"; }).join("");
    }
    function qtyTxt(s) { if (s.f[4]) return "ไม่มีจำนวนในโมเดล"; return fmt(S.fl < 0 ? s.q : s.fl[S.fl] || 0) + " " + s.t.u; }
    function rowTxt(t) { var sp = link(p).spec[t.k], a = (props[p.id] || {})[t.k]; if (sp) return sp.skip ? "ข้าม ไม่ใส่สเปก" : sp.code + " " + txt((find(t.c, sp.code) || { r: {} }).r.desc);
      if (!a) return "ยังไม่ใส่สเปก"; if (!a.picks.length) return a.ask || "ไม่มีในคลัง"; var r1 = find(t.c, a.picks[0].code).r; return lacks(t) ? "คลังไม่มีรุ่น " + lacks(t) + " มีตัวทดแทน " + a.picks.length + " ตัว" : a.st === "match" ? (sizeFit(t, r1) < 0 ? "ขนาดไม่ตรง " : "เสนอ ") + a.picks[0].code + " " + txt(r1.desc) : "เลือกได้ " + a.picks.length + " ตัว: " + a.picks.map(function (x) { return x.code; }).join(", "); }
    var diff = null;
    function banner() {
      var L = link(p); if (m.unitWarn) return '<div class="v16-note"><b>ไฟล์นี้ใช้หน่วย ' + h(m.unitWarn) + " ไม่ใช่เมตร</b> ขนาดและจำนวนอาจผิด จึงยังไม่ให้ยืนยันลงโครงการ ให้ส่งออกจาก Revit ใหม่เป็นหน่วยเมตร</div>";
      if (S.later || !Object.keys(L.spec).length) return ""; diff = sync(p, m, null, true); var miss = Object.keys(L.spec).filter(function (k) { return !L.spec[k].skip && m.byK[k] == null; }).length;
      var n = diff.filter(function (x) { return x.k !== "keep" && x.k !== "hold"; }).length; var hd = diff.some(function (x) { return x.k === "hold"; }); if (!n && !miss && !hd) return "";
      var W = { add: "เพิ่ม", upd: "เปลี่ยน", del: "เอาออก", keep: "คงเลขที่กรอกเอง", move: "ย้ายชั้น คงเลขที่กรอกเอง", hold: "ยังไม่เพิ่ม เพราะมีแถวรหัสนี้ที่กรอกเลขเองอยู่" };
      return '<div class="v16-note"><b>โมเดลนี้ต่างจากที่ลงโครงการไว้</b>' + (n || hd ? "<ul>" + diff.slice(0, 30).map(function (x) { var i = x.it; return "<li>" + W[x.k] + " " + h(i ? i.code + " " + i.location + (x.k === "upd" ? " " + (txt(i.qty) || "ไม่มีเลข") + " เป็น " + (x.q || "ไม่มีเลข") : " " + txt(i.qty)) + " " + i.unit + (x.loc ? " ไป" + x.loc : "") : x.code + " " + x.loc + " " + x.q + " " + x.u) + "</li>"; }).join("") + (diff.length > 30 ? "<li>และอีก " + (diff.length - 30) + " รายการ</li>" : "") + "</ul>" : "") + (miss ? "<p>" + miss + " ชนิดที่เคยใส่สเปกไม่มีในไฟล์นี้ รายการเดิมยังอยู่ในโครงการ</p>" : "") +
        '<div class="v16-acts">' + (n ? '<button type="button" class="btn" data-a="upd">อัปเดตตามโมเดลนี้</button>' : "") + '<button type="button" class="btn ghost" data-a="later">ยังไม่เปลี่ยน</button></div></div>';
    }
    function list() {
      var L = types().filter(vis), H = banner(), rank = { ai: 0, none: 1, ok: 2, skip: 3 };
      ORDER.forEach(function (c) {
        var g = L.filter(function (s) { return s.t.c === c; }).sort(function (a, b) { return rank[stateOf(p, a.t.k)] - rank[stateOf(p, b.t.k)] || b.q - a.q; }); if (!g.length) return;
        H += "<h4>" + CATN[c] + "</h4><ul>" + g.map(function (s) { var st = stateOf(p, s.t.k); return '<li><button type="button" class="v16-row" data-t="' + s.i + '"><i class="v16-dot ' + st + '"></i><span class="v16-nm">' + h(s.t.l) + (s.t.w ? " <small>" + dimTxt([s.t.w * 100, s.t.h * 100]) + "</small>" : "") + '</span><span class="v16-qt">' + h(qtyTxt(s)) + '</span><span class="v16-sp ' + st + '">' + (boqTxt(p, m, s.t) ? '<b class="v19-b">BOQ ' + h(boqTxt(p, m, s.t)) + "</b> " : "") + (st === "ok" ? '<b class="v19-c" data-hov="' + h(link(p).spec[s.t.k].code) + '" data-cat="' + h(link(p).spec[s.t.k].cat) + '">' + h(link(p).spec[s.t.k].code) + "</b> " + h(rowTxt(s.t).slice(link(p).spec[s.t.k].code.length + 1)) : h(rowTxt(s.t))) + "</span></button></li>"; }).join("") + "</ul>";
      });
      var sk = m.skip, X = Object.keys(sk.X), xn = X.reduce(function (a, k) { return a + sk.X[k]; }, 0), tiny = m.sum.length - types().length;
      H += '<details class="v16-out"><summary>ที่ไม่รวมในรายการนี้</summary><p>งานโครงสร้าง ' + fmt(sk.ST) + " ชิ้น · งานระบบและอุปกรณ์อื่น " + fmt(xn) + " ชิ้น" + (tiny ? " · ชิ้นเล็กกว่า 0.05 ตร.ม. " + tiny + " ชนิด" : "") + "</p><p>" + h(X.sort(function (a, b) { return sk.X[b] - sk.X[a]; }).slice(0, 14).map(function (k) { return k + " (" + sk.X[k] + ")"; }).join(" · ")) + (X.length > 14 ? " · และอีก " + (X.length - 14) + " ชนิด" : "") + "</p></details>";
      el(".v16-body").innerHTML = H;
    }
    function card(t, code, why, main) {
      var x = find(t.c, code); if (!x) return ""; var r = x.r, f = sizeFit(t, r), u = ""; try { u = imgSrc(r) || ""; } catch (_) {}
      return '<article class="v16-card"><span class="v16-im"' + (/^(https?:|data:image\/)/.test(u) ? " data-im=\"" + h(u) + '"' : "") + ">" + h(x.cat.code) + '</span><div><b class="v16-code">' + h(r.code) + "</b><p>" + h(r.desc) + "</p><small>" + h([r.brand, r.size, r.grade ? "เกรด " + r.grade : ""].filter(function (z) { return z && z !== "-"; }).join(" · ")) + "</small>" + (why ? '<p class="v16-why">' + h(why) + "</p>" : "") + (f < 0 ? '<p class="v16-bad">ขนาดไม่ตรงกับแบบ (' + dimTxt(typeDims(t)) + ")</p>" : "") + '</div><button type="button" class="btn' + (main ? "" : " ghost") + '" data-use="' + h(code) + '">ใช้ตัวนี้</button></article>';
    }
    /* คู่ลิงก์วัสดุ: รหัส BOQ กับรหัส Central Spec */
    function pair(t, e) {
      var B = boqOf(p, m, t, e), sp = link(p).spec[t.k], r = sp && !sp.skip && find(t.c, sp.code), url = m.boq && /^https:/.test(m.boq.url || "") ? m.boq.url : "";
      return '<div class="v19-pair"><section><h5>รหัส BOQ</h5>' + (B.length && !S.bqe ? B.slice(0, 4).map(function (x) { return '<p><b class="v19-b">' + h(x.c) + "</b> " + (x.i ? linkify(x.i) : x.lost ? "ไม่พบบรรทัดนี้ในเล่ม" : x.old ? "บันทึกไว้กับโครงการ" : "กรอกเอง") + (x.f ? " <span>หมายเหตุในเล่ม: " + h(x.f) + "</span>" : "") + (x.q != null ? " <span>" + h(lineCmp(m, x)) + "</span>" : "") + "</p>" + (x.m ? "<details><summary>วัสดุในบรรทัดนี้ " + x.m.length + " อย่าง</summary><ul>" + x.m.map(function (z) { return "<li>" + linkify(z) + "</li>"; }).join("") + "</ul></details>" : ""); }).join("") + (B.length > 4 ? "<p>และอีก " + (B.length - 4) + " รหัส</p>" : "") + '<button type="button" class="v16-back" data-a="bqe">แก้รหัสเอง</button> ' + (url && !B[0].my ? '<a href="' + h(url) + '" target="_blank" rel="noopener">เปิดเล่ม ' + h(m.boq.src) + "</a>" : "") :
        (S.bqe ? "" : "<p>" + (m.boq ? (e ? "ชิ้นที่แตะไม่มีรหัสใน " : "ชนิดนี้ไม่มีบรรทัดใน ") + h(m.boq.src) + (e && boqTxt(p, m, t) ? " (ชิ้นอื่นของชนิดนี้ใช้ " + h(boqTxt(p, m, t)) + ")" : "") : "เล่ม BOQ ยังไม่ได้ผูกกับโมเดลนี้") + "</p>") + '<div class="v19-in"><input id="v19bq" autocomplete="off" maxlength="40" aria-label="รหัส BOQ" placeholder="เช่น AR.04.010" value="' + h((link(p).boq || {})[t.k] || "") + '"><button type="button" class="btn ghost" data-a="bqs">บันทึก</button></div>') +
        "</section><section><h5>รหัส Central Spec</h5>" + (r ? '<p><button type="button" class="v19-c" data-cs="' + h(sp.code) + '" data-cat="' + h(sp.cat) + '">' + h(sp.code) + "</button> " + h(r.r.desc) + "</p>" : "<p>" + (sp && sp.skip ? "ข้ามชนิดนี้" : "ยังไม่ลิงก์ เลือกวัสดุจากคลังด้านล่าง") + "</p>") + "</section></div>";
    }
    function detail() {
      var s = m.sum[S.sel], t = s.t, sp = link(p).spec[t.k], a = (props[p.id] || {})[t.k], N = [], e = S.elem, H = '<button type="button" class="v16-back" data-a="back">‹ รายการทั้งหมด</button><h4 class="v16-tn">' + h(t.l) + "</h4>" + pair(t, e);
      H += '<dl class="v16-dl"><div><dt>จำนวนรวม</dt><dd>' + h(s.f[4] ? "ไม่มีในโมเดล" : fmt(s.q) + " " + t.u) + "</dd></div><div><dt>ชิ้นในโมเดล</dt><dd>" + fmt(s.n) + "</dd></div>" + (t.w ? "<div><dt>ขนาด</dt><dd>" + dimTxt([t.w * 100, t.h * 100]) + "</dd></div>" : "") + "</dl><p class=\"v16-fls\">" + Object.keys(s.fl).map(function (f) { return h(place(m, f)) + (s.f[4] ? "" : " " + fmt(s.fl[f]) + " " + t.u); }).join(" · ") + (e && t.u === "ตร.ม." ? " · ชิ้นที่แตะ " + fmt(e.q) + " " + t.u : "") + "</p>";
      if (s.f[4]) N.push((t.c === "G" ? "ไฟล์นี้ไม่ได้ส่งความยาวราวมา" : s.f[4] + " ชิ้นไม่มีพื้นที่ในโมเดล") + " ต้องกรอกจำนวนเองในโครงการ");
      if (s.d) N.push(s.d + " ชิ้น ชั้นที่ Revit ระบุไม่ตรงกับความสูงจริง ใช้ชั้นตาม Revit");
      if (s.f[1]) N.push(s.f[1] + " ชิ้น ตัวเลขที่ Revit ส่งมาไม่ตรงกับรูปทรงจริง ใช้พื้นที่จากรูปทรงแทน (Revit รวม " + fmt(s.r) + ")");
      if (s.f[2] + s.f[3]) N.push((s.f[2] + s.f[3]) + " ชิ้น Revit ไม่ได้ส่งพื้นที่มา คิดจากรูปทรง" + (s.f[3] ? " รูปทรงโค้งหรือซับซ้อน ควรตรวจซ้ำ" : ""));
      var lk = lacks(t); if (lk) N.push("แบบระบุรุ่น " + lk + " แต่คลังยังไม่มีรุ่นนี้ ตัวที่เลือกจากคลังจะเป็นของทดแทน ควรเพิ่มรุ่นนี้เข้าคลัง");
      var cl = clash(t, sp && sp.code); if (cl) N.push(cl);
      if (N.length) H += '<ul class="v16-note">' + N.map(function (x) { return "<li>" + h(x) + "</li>"; }).join("") + "</ul>";
      if (sp) H += "<h5>สเปกที่ยืนยันแล้ว</h5>" + (sp.skip ? '<p class="v16-em">ข้ามชนิดนี้ ไม่ลงโครงการ</p>' : card(t, sp.code, "", false).replace(/<button[\s\S]*<\/button>/, "")) + '<div class="v16-acts">' + (same(t).length ? '<button type="button" class="btn" data-a="same">ใช้ ' + h(sp.code) + " กับอีก " + same(t).length + " ชนิด</button>" : "") + '<button type="button" class="btn ghost" data-a="undo">เปลี่ยนหรือยกเลิก</button></div>' + (same(t).length ? '<p class="v16-em">อีก ' + same(t).length + " ชนิดคือ " + h(same(t).map(function (s) { return s.t.l + " (" + qtyTot(s) + ")"; }).join(", ")) + "</p>" : "");
      else {
        if (a && a.picks.length) H += "<h5>" + (a.by === "BOQ" ? "เล่ม BOQ ระบุไว้" : a.by === "รุ่น" ? "เลขรุ่นตรงกับคลัง" : a.st === "match" ? "AI เสนอ" : "AI เสนอให้เลือก") + "</h5>" + (a.ask ? '<p class="v16-em">' + h(a.ask) + "</p>" : "") + a.picks.map(function (x, i) { return card(t, x.code, x.why, i === 0); }).join("");
        else if (a) H += '<h5>AI ยังเสนอไม่ได้</h5><p class="v16-em">' + h(a.ask || "ไม่พบวัสดุที่ตรงในคลัง") + "</p>";
        H += (hasAI() ? '<div class="v16-ask"><label for="v16w">บอก AI ว่าอยากได้แบบไหน</label><div><input id="v16w" autocomplete="off" placeholder="เช่น โทนเบจ ผิวด้าน แบรนด์ COTTO" value="' + h(S.wish || "") + '"><button type="button" class="btn v16-ai" data-a="one"' + (S.busy ? " disabled" : "") + ">" + (S.busy ? "กำลังคิด" : "ให้ AI เสนอ") + '</button></div></div>' : "") + '<h5>เลือกจากคลังเอง</h5><input type="search" id="v16q" aria-label="ค้นหาในคลัง" placeholder="ค้นหารหัส ชื่อ แบรนด์ ขนาด" value="' + h(S.q) + '"><div id="v16pick"></div><button type="button" class="v16-skip" data-a="skip">ชนิดนี้ไม่ต้องใส่สเปก</button>';
      }
      el(".v16-body").innerHTML = H; if (!sp) pick(); imgs();
    }
    /* ใช้ซ้ำได้เฉพาะชนิดที่เสนอตัวนี้เป็นอันดับแรก ขนาดตรง และแบบไม่ได้ระบุรุ่นอื่นไว้ */
    function same(t) { var sp = link(p).spec[t.k]; if (!sp || sp.skip) return []; var r = find(t.c, sp.code); return !r ? [] : types().filter(function (s) { var a = (props[p.id] || {})[s.t.k]; return s.t !== t && s.t.c === t.c && !link(p).spec[s.t.k] && a && a.picks.length && a.picks[0].code === sp.code && !lacks(s.t) && sizeOk(s.t, r.r); }); }
    function imgs() { d.querySelectorAll("[data-im]").forEach(function (x) { x.style.backgroundImage = "url(" + JSON.stringify(x.dataset.im) + ")"; x.textContent = ""; }); }
    function pick() {
      var t = m.sum[S.sel].t, q = txt(S.q).toLowerCase(), L = lib(t.c).filter(function (x) { return !q || q.split(/\s+/).every(function (w) { return [x.r.code, x.r.section, x.r.desc, x.r.size, x.r.brand].join(" ").toLowerCase().indexOf(w) >= 0; }); }).sort(function (a, b) { return a.task - b.task || sizeFit(t, b.r) - sizeFit(t, a.r); });
      if (!el("#v16pick")) return; el("#v16pick").innerHTML = L.length ? L.slice(0, S.showAll ? 400 : 6).map(function (x) { return card(t, x.r.code, "", false); }).join("") + (L.length > 6 && !S.showAll ? '<button type="button" class="v16-more" data-a="more">ดูทั้งหมด ' + L.length + " รายการ</button>" : "") : '<p class="v16-em">' + (q ? "ไม่พบในคลังหมวด" + CATN[t.c] : "คลังหมวด" + CATN[t.c] + "ยังไม่มีวัสดุ") + "</p>"; imgs();
    }
    function draw() { head(); if (S.sel != null) detail(); else if (S.rev) review(); else list(); if (V) V.paint(); }
    /* ระหว่าง AI ทำงาน ถ้าผู้ใช้กำลังพิมพ์ ห้ามวาดทับช่องพิมพ์ */
    function soft() { var a = document.activeElement; if (S.sel != null && a && a.tagName === "INPUT" && d.contains(a)) { head(); var o = el('[data-a="one"]'); if (o) { o.disabled = !!S.busy; o.textContent = S.busy ? "กำลังคิด" : "ให้ AI เสนอ"; } if (V) V.paint(); } else { var y = el(".v16-body").scrollTop; draw(); el(".v16-body").scrollTop = y; } }
    function review() {
      var L = scope();
      el(".v16-body").innerHTML = '<button type="button" class="v16-back" data-a="norev">‹ กลับ</button><h4>ตรงชัดเจน' + (S.cat ? "ในหมวด" + CATN[S.cat] : "") + '</h4><p class="v16-em">เอาเครื่องหมายออกจากตัวที่ยังไม่ต้องการ แล้วกดยืนยัน</p><ul>' + L.map(function (s) { var a = props[p.id][s.t.k].picks[0], r = find(s.t.c, a.code).r; return '<li><label class="v16-ck"><input type="checkbox"' + (S.off && S.off[s.t.k] ? "" : " checked") + ' data-r="' + s.i + '"><span><b>' + h(s.t.l) + "</b> " + h(qtyTot(s)) + "<br>" + h(r.code + " " + r.desc) + "<small>" + h(a.why) + "</small></span></label></li>"; }).join("") + '</ul><button type="button" class="btn v16-big" data-a="sure2">ยืนยันลงโครงการ</button>';
    }
    function qtyTot(s) { return s.f[4] ? "ไม่มีจำนวนในโมเดล" : fmt(s.q) + " " + s.t.u; }
    function choose(i, e) { var same = S.sel === i; if (S.sel == null) S.top = el(".v16-body").scrollTop; S.sel = i; S.elem = e || null; S.bqe = false; if (window.__mafcSpecLink) window.__mafcSpecLink.hide(); if (!same) { S.q = ""; S.wish = ""; S.showAll = false; } draw(); if (!same) { el(".v16-body").scrollTop = 0; el(".v16-body").focus({ preventScroll: true }); if (!e && V) V.look(i); } }
    function back() { var i = S.sel; S.sel = null; S.elem = null; draw(); el(".v16-body").scrollTop = S.top || 0; var b = el('[data-t="' + i + '"]'); if (b) b.focus({ preventScroll: true }); }

    /* AI: หมวดละหนึ่งคำขอ ล้มหมวดไหนบอกหมวดนั้น ไม่วนเอง */
    function runAI(groups, wish, one) {
      if (S.busy) return; S.busy = "กำลังเรียก AI"; draw();
      getAI().then(async function (ai) {
        if (!d.open) return;
        if (!ai) { S.busy = ""; draw(); say("หน้านี้ยังต่อ AI ไม่ได้ เลือกจากคลังเองได้"); return; }
        var bad = 0, fail = [], got = 0, stop = ""; S.ab = new AbortController();
        for (var i = 0; i < groups.length; i++) {
          var g = groups[i]; S.busy = one ? "AI กำลังเลือกจากคลัง" : "AI กำลังอ่านหมวด" + CATN[g.c] + " (" + (i + 1) + "/" + groups.length + ")"; head();
          try { bad += take(p, m, g.c, g.ts, await ai(prompt(g.c, g.ts, wish), { signal: S.ab.signal, modelTier: "default", cache: !wish })); got++; if (!d.open) return; soft(); }
          catch (e) { if (!d.open) return; var cd = e && e.code; if (S.ab.signal.aborted) { stop = "หยุดแล้ว ข้อเสนอที่ได้มายังอยู่"; break; } if (cd === "not_granted") { stop = "ยังไม่ได้อนุญาตให้หน้านี้ใช้ AI"; break; } if (cd === "rate_limited") { stop = "ใช้ AI ถี่เกินไป รอสักครู่แล้วกดใหม่"; break; } fail.push(CATN[g.c]); }
        }
        S.busy = ""; S.ab = null; if (one) draw(); else soft();
        say(stop || (fail.length ? "AI ตอบไม่สำเร็จ: " + fail.join(", ") + " กดเสนอใหม่ได้" : "AI เสนอแล้ว ตรวจแล้วกดยืนยัน") + (bad ? " · ตัดรหัสที่ไม่มีในคลังออก " + bad + " ตัว" : ""));
      });
    }
    d.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("button"); if (!b || b.disabled) return; var x = b.dataset;
      if (x.t != null) return choose(+x.t);
      if (x.c != null) { S.cat = x.c; draw(); el(".v16-body").scrollTop = 0; return; }
      if (x.f != null) { S.fl = +x.f; draw(); return; }
      if (x.use != null) { var t = m.sum[S.sel].t, a = (props[p.id] || {})[t.k], fromAI = a && a.picks.some(function (k) { return k.code === x.use; }); if (m.unitWarn) { say("หน่วยของไฟล์ไม่ใช่เมตร ยังยืนยันไม่ได้"); return; } var pr = confirm(p, t, x.use, fromAI ? a.by : "เลือกเอง"); if (pr) { done("ใส่ " + x.use + " ลงโครงการแล้ว", [pr]); el(".v16-body").scrollTop = 0; } return; }
      switch (x.a) {
        case "close": D.close(); break;
        case "back": back(); break;
        case "fit": if (V) V.fit(); break;
        case "stop": if (S.ab) S.ab.abort(); break;
        case "bqe": S.bqe = true; draw(); el("#v19bq").focus(); break;
        case "bqs": var tb = m.sum[S.sel].t, Lb = link(p), vb = txt(el("#v19bq").value).slice(0, 40); if (!vb && !S.bqe) { say("ยังไม่ได้ใส่รหัส"); break; } S.bqe = false; Lb.boq = Lb.boq || {}; if (vb) Lb.boq[tb.k] = vb; else delete Lb.boq[tb.k];
          var sb = Lb.spec[tb.k]; if (sb && !sb.skip) { if (vb) { if (sb.boq && !sb.bk && !sb.bm) sb.bk = sb.boq; sb.boq = vb; sb.bm = 1; } else { var bk = m.boq ? boqNote(p, m, tb) : sb.bk; if (bk) sb.boq = bk; else if (sb.bm) delete sb.boq; delete sb.bk; delete sb.bm; } if (!m.unitWarn) { done("บันทึกรหัส BOQ แล้ว", [pairIn(tb)]); break; } } p.updatedAt = Date.now(); saveProjects(); draw(); say("บันทึกรหัส BOQ แล้ว"); break;
        case "more": S.showAll = true; pick(); break;
        case "skip": link(p).spec[m.sum[S.sel].t.k] = { skip: 1, by: "ข้าม" }; saveProjects(); draw(); back(); break;
        case "same": if (m.unitWarn) { say("หน่วยของไฟล์ไม่ใช่เมตร ยังแก้รายการในโครงการไม่ได้"); break; } var t0 = m.sum[S.sel].t, c0 = link(p).spec[t0.k].code, L0 = same(t0); done("ใส่ " + c0 + " เพิ่มอีก " + L0.length + " ชนิดแล้ว", L0.map(function (s) { return confirm(p, s.t, c0, "ai"); })); break;
        case "undo": if (m.unitWarn) { say("หน่วยของไฟล์ไม่ใช่เมตร ยังแก้รายการในโครงการไม่ได้"); break; } var tu = m.sum[S.sel].t, pu = pairIn(tu); delete link(p).spec[tu.k]; done(pu ? "เอาออกจากโครงการแล้ว" : "", [pu]); break;
        case "sure": if (m.unitWarn) { say("หน่วยของไฟล์ไม่ใช่เมตร ยังยืนยันไม่ได้"); break; } S.rev = true; draw(); el(".v16-body").scrollTop = 0; break;
        case "norev": S.rev = false; draw(); break;
        case "sure2": var ps = [].map.call(d.querySelectorAll("[data-r]:checked"), function (c) { var t = m.sum[+c.dataset.r].t, a = props[p.id][t.k]; return confirm(p, t, a.picks[0].code, a.by); }); if (!ps.length) { say("ยังไม่ได้เลือก"); break; } S.rev = false; done("ยืนยัน " + ps.length + " ชนิด ลงโครงการแล้ว", ps); break;
        case "upd": sync(p, m); draw(); say("อัปเดตตามโมเดลแล้ว"); break;
        case "later": S.later = true; draw(); break;
        case "one": S.wish = txt(el("#v16w").value); runAI([{ c: m.sum[S.sel].t.c, ts: [m.sum[S.sel].t] }], S.wish, true); break;
        case "ai": var g = ORDER.filter(function (c) { return !S.cat || c === S.cat; }).map(function (c) { return { c: c, ts: types().filter(function (s) { return s.t.c === c && !link(p).spec[s.t.k] && !((props[p.id] || {})[s.t.k] || {}).exact; }).map(function (s) { return s.t; }) }; }).filter(function (x) { return x.ts.length && lib(x.c).length; });
          /* หมวดใหญ่แบ่งครั้งละ 20 ชนิด */ g = [].concat.apply([], g.map(function (x) { var o = []; for (var i = 0; i < x.ts.length; i += 20) o.push({ c: x.c, ts: x.ts.slice(i, i + 20) }); return o; }));
          if (!g.length) say("ไม่มีชนิดที่ต้องเสนอเพิ่ม"); else runAI(g, ""); break;
      }
    });
    d.addEventListener("input", function (e) { if (e.target.id === "v16q") { S.q = e.target.value; S.showAll = false; pick(); } if (e.target.id === "v16w") S.wish = e.target.value; });
    d.addEventListener("change", function (e) { var r = e.target.dataset && e.target.dataset.r; if (r != null) { S.off = S.off || {}; S.off[m.sum[+r].t.k] = !e.target.checked; } });
    d.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.id === "v19bq") { e.preventDefault(); el('[data-a="bqs"]').click(); } if (e.key === "Enter" && e.target.id === "v16w") { e.preventDefault(); el('[data-a="one"]').click(); } });

    draw();
    three().then(function (T) { if (D) { V = viewer(T); V.paint(); } }).catch(function () { var n = el(".v16-no3d"); if (n) n.hidden = false; });

    function viewer(T) {
      var cv = el("canvas"), box = el(".v16-3d"), R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: "high-performance" }), sc = new T.Scene(), cam = new T.PerspectiveCamera(42, 1, 0.3, 600), ctl = new T.OrbitControls(cam, cv), need = 0, dead = false;
      R.setPixelRatio(Math.min(2, devicePixelRatio || 1)); sc.background = new T.Color(0xeef2f8);
      sc.add(new T.HemisphereLight(0xffffff, 0x9aa7bd, 2.1)); var sun = new T.DirectionalLight(0xffffff, 1.7); sun.position.set(30, 60, 20); sc.add(sun);
      var pos = new Float32Array(m.pos.length); for (var i = 0; i < pos.length; i++) pos[i] = m.pos[i] * m.step;
      var attr = new T.BufferAttribute(pos, 3), G = {}, bb = new T.Box3();
      m.elems.forEach(function (e) { if (!e.n) return; var k = e.t + "/" + e.s; (G[k] = G[k] || []).push(e); });
      var ms = Object.keys(G).map(function (k) {
        var L = G[k], n = L.reduce(function (a, e) { return a + e.n; }, 0), ix = new Uint32Array(n), at = [], o = 0, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
        L.forEach(function (e) { ix.set(m.idx.subarray(e.a, e.a + e.n), o); at.push(o); o += e.n; }); for (var q = 0; q < n; q++) for (var j = 0; j < 3; j++) { var v = pos[ix[q] * 3 + j]; if (v < lo[j]) lo[j] = v; if (v > hi[j]) hi[j] = v; }
        var g = new T.BufferGeometry(); g.setAttribute("position", attr); g.setIndex(new T.BufferAttribute(ix, 1)); g.boundingBox = new T.Box3(new T.Vector3(lo[0], lo[1], lo[2]), new T.Vector3(hi[0], hi[1], hi[2]));
        var c = new T.Vector3(), s = new T.Vector3(); g.boundingBox.getCenter(c); g.boundingBox.getSize(s); g.boundingSphere = new T.Sphere(c, s.length() / 2 + 0.01);
        var x = new T.Mesh(g, new T.MeshLambertMaterial({ flatShading: true, side: T.DoubleSide })); x.userData = { t: +k.split("/")[0], s: +k.split("/")[1], L: L, at: at }; sc.add(x); bb.union(g.boundingBox); return x;
      });
      function req() { if (!need && !dead) need = requestAnimationFrame(function () { need = 0; if (!dead) R.render(sc, cam); }); }
      function size() { var w = box.clientWidth, hh = box.clientHeight; if (!w || !hh) return; R.setSize(w, hh, false); cam.aspect = w / hh; cam.updateProjectionMatrix(); req(); }
      function shown(o) { var t = m.types[o.t], c = t.c; if (S.sel === o.t) return S.fl < 0 || o.s === S.fl; if (S.fl >= 0 && o.s !== S.fl) return false; if (S.cat) return c === S.cat; if (S.sel != null && m.types[S.sel].c !== "C" && m.types[S.sel].c !== "R" && (c === "C" || c === "R")) return false; if (S.fl >= 0 && (c === "C" || c === "R")) return false; return true; }
      function paint() { ms.forEach(function (x) { var o = x.userData, mt = x.material, sel = S.sel === o.t, gh = S.sel != null && !sel; x.visible = shown(o); mt.color.setHex(sel ? COL.sel : COL[stateOf(p, m.types[o.t].k)]); if (mt.transparent !== gh) { mt.transparent = gh; mt.needsUpdate = true; } mt.opacity = gh ? 0.13 : 1; mt.depthWrite = !gh; }); req(); }
      function frame(b, dir) { var c = new T.Vector3(), s = new T.Vector3(); b.getCenter(c); b.getSize(s); var r = Math.max(s.length() / 2, 2.5), dist = r / Math.sin(cam.fov * Math.PI / 360) / Math.min(1, cam.aspect) * 1.02; cam.position.copy(c).addScaledVector(dir.normalize(), dist); ctl.target.copy(c); cam.near = Math.max(0.1, dist / 200); cam.far = dist * 12 + 200; cam.updateProjectionMatrix(); ctl.update(); req(); }
      /* กรอบหลัก: ใช้ช่วง 2–98% ของตำแหน่งชิ้นงาน กันชิ้นหลุดไกลทำให้บ้านเล็ก */
      function core() { var P = [[], [], []]; ms.forEach(function (x) { x.userData.L.forEach(function (e) { for (var j = 0; j < 3; j++) P[j].push(pos[m.idx[e.a] * 3 + j]); }); }); P.forEach(function (a) { a.sort(function (x, y) { return x - y; }); }); var g = function (a, f) { return a[Math.floor((a.length - 1) * f)]; }; return new T.Box3(new T.Vector3(g(P[0], .02), g(P[1], .02), g(P[2], .02)), new T.Vector3(g(P[0], .98), g(P[1], .98), g(P[2], .98))); }
      function fit() { frame(core(), new T.Vector3(1, 0.85, 1.15)); }
      ctl.addEventListener("change", req); ctl.maxPolarAngle = Math.PI * 0.95;
      var dn = null, ray = new T.Raycaster();
      cv.addEventListener("pointerdown", function (e) { dn = e.isPrimary ? [e.clientX, e.clientY] : null; });
      cv.addEventListener("pointerup", function (e) {
        if (!dn || Math.hypot(e.clientX - dn[0], e.clientY - dn[1]) > 8) return; dn = null; var r = cv.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam);
        var o = under(); if (o) choose(o.t, o.e);
      });
      function under() { var hit = ray.intersectObjects(ms.filter(function (x) { return x.visible && (S.sel == null || x.userData.t === S.sel || x.material.opacity === 1); }), false)[0]; if (!hit) return null; var o = hit.object.userData, f = hit.faceIndex * 3, k = 0; while (k + 1 < o.at.length && o.at[k + 1] <= f) k++; return { t: o.t, e: o.L[k] }; }
      /* ชี้เมาส์ที่ชิ้นงาน: รหัส BOQ + การ์ดจาก Central Spec ขึ้นข้างเมาส์ */
      var mv = null, mvT = 0, SL = window.__mafcSpecLink;
      if (SL) { cv.addEventListener("pointermove", function (e) { if (e.pointerType !== "mouse") return; if (e.buttons) { mv = null; SL.hide(); return; } mv = [e.clientX, e.clientY]; if (!mvT) mvT = setTimeout(function () { mvT = 0; if (!mv || dead) return; var r = cv.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((mv[0] - r.left) / r.width * 2 - 1, 1 - (mv[1] - r.top) / r.height * 2), cam); var o = under(); if (!o) { SL.hide(); cv.style.cursor = ""; return; } cv.style.cursor = "pointer"; var t = m.types[o.t], sp = link(p).spec[t.k], B = boqOf(p, m, t, o.e)[0]; var a = (props[p.id] || {})[t.k], one = !sp && a && a.picks.length === 1 && (a.exact || a.boq); SL.tip(mv[0], mv[1], { name: t.l, boq: B, code: sp && !sp.skip ? sp.code : one ? a.picks[0].code : "", cat: sp && sp.cat, wait: one, skip: sp && sp.skip }); }, 70); }); cv.addEventListener("pointerleave", function () { mv = null; SL.hide(); }); }
      var ro = new ResizeObserver(size); ro.observe(box); size(); fit();
      return { paint: paint, fit: fit, look: function (i) { var b = new T.Box3(); ms.forEach(function (x) { if (x.userData.t === i && (S.fl < 0 || x.userData.s === S.fl)) b.union(x.geometry.boundingBox); }); if (!b.isEmpty()) { var s = new T.Vector3(); b.getSize(s); if (s.length() < 12) { b.expandByScalar(1.5); } frame(b, cam.position.clone().sub(ctl.target)); } }, free: function () { dead = true; ro.disconnect(); ctl.dispose(); ms.forEach(function (x) { x.geometry.dispose(); x.material.dispose(); }); R.dispose(); if (R.forceContextLoss) R.forceContextLoss(); }, count: function () { return ms.length; } };
    }
  }
  var tp = null;
  function three() { return tp || (tp = new Promise(function (ok, no) { var s = document.createElement("script"); s.src = SRC + PRE + "16three.js"; s.onload = function () { ok(window.MafcThree); }; s.onerror = function () { tp = null; no(Error("3d")); }; document.head.appendChild(s); })); }

  /* ---------- แผงในหน้าโครงการ ---------- */
  var load = null;
  function start(p, job, name) {
    if (load) return; load = { pid: p.id, t: "กำลังเปิด " + name, p: 0 }; paintLoad();
    job(function (t, v) { if (load) { load.t = t; load.p = v; paintLoad(); } }).then(function (m) {
      if (!load || load.pid !== p.id) return; load = null; p = getProj(p.id); if (!p) return; models[p.id] = m;
      if (viewPid === p.id) { window.renderProjDetail(p); openView(p, m); } else say("เปิดโมเดลของ " + p.name + " เสร็จแล้ว");
    }, function (e) { load = null; p = getProj(p.id) || p; if (viewPid === p.id) window.renderProjDetail(p); var x = document.getElementById("v16err"); if (x) { x.textContent = e.message; x.hidden = false; } else say(e.message); });
  }
  function paintLoad() { var x = document.getElementById("v16load"); if (!x) { var p = getProj(viewPid); if (p && load && load.pid === p.id) window.renderProjDetail(p); x = document.getElementById("v16load"); } if (x && load) { x.querySelector("span").textContent = load.t; x.querySelector("i").style.width = Math.round((load.p || 0) * 100) + "%"; } }
  function panel(p) {
    var L = link(p), m = models[p.id], ks = Object.keys(L.spec).filter(function (k) { return !L.spec[k].skip; }), n = p.items.filter(function (i) { return i.ifc; }).length, demo = (window.__mafcIfcModels || {})[p.id];
    var e = document.createElement("section"); e.className = "pd-panel v16-panel noprint"; e.id = "v16panel"; e.setAttribute("aria-label", "โมเดล IFC");
    var busy = load && load.pid === p.id;
    e.innerHTML = '<div class="v16-ph"><div class="pd-kick">ใส่สเปกบนโมเดล IFC</div><span>' + h(L.file || "") + "</span></div>" +
      "<p>" + (ks.length ? "ใส่สเปกแล้ว " + ks.length + " ชนิด เป็น " + n + " รายการในโครงการ" : "เปิดไฟล์ IFC จาก Revit แล้วแตะที่พื้น ผนัง หรือสุขภัณฑ์เพื่อใส่สเปก AI ช่วยเสนอจากคลังให้ได้") + "</p>" +
      (ks.length ? '<details class="v19-links"><summary>ลิงก์วัสดุ ' + ks.length + ' ชนิด: รหัส BOQ กับ Central Spec</summary><ul>' + ks.map(function (k) { var s = L.spec[k]; return "<li><span>" + (s.boq ? '<b class="v19-b">' + h(s.boq) + "</b>" : "ยังไม่มีรหัส BOQ") + '</span><button type="button" class="v19-c" data-cs="' + h(s.code) + '" data-cat="' + h(s.cat) + '">' + h(s.code) + "</button><small>" + h(s.l || k.replace(/^[^|]*\|/, "")) + "</small></li>"; }).join("") + "</ul></details>" : "") +
      (busy ? '<div class="v16-ld" id="v16load" role="status"><span>' + h(load.t) + "</span><div><i></i></div></div>" :
        load ? '<p class="v16-hint">กำลังเปิดโมเดลของโครงการอื่นอยู่ รอให้เสร็จก่อน</p>' : '<div class="v16-pb">' + (m ? '<button type="button" class="btn v16-ai" id="v16open">เปิดโมเดล</button>' : demo ? '<button type="button" class="btn v16-ai" id="v16demo">เปิดโมเดล ' + h(demo.name) + "</button>" : "") +
        '<button type="button" class="btn' + (m || demo ? " ghost" : " v16-ai") + '" id="v16pickf">' + (m || L.file ? "เปิดไฟล์ IFC อื่น" : "เลือกไฟล์ IFC") + '</button><input type="file" id="v16file" accept=".ifc" hidden></div><p class="v16-hint">ไฟล์เปิดอ่านในเครื่องนี้ ไม่ถูกส่งออกไป ไฟล์ใหญ่เกิน 100 MB ควรเปิดบนคอมพิวเตอร์</p>') + '<p id="v16err" class="v16-bad" role="alert" hidden></p>';
    var o = e.querySelector("#v16open"), dm = e.querySelector("#v16demo"), pk = e.querySelector("#v16pickf"), fi = e.querySelector("#v16file");
    if (o) o.onclick = function () { openView(p, m); };
    if (dm) dm.onclick = function () { start(p, function () { return openBaked(demo.url, demo.file); }, demo.name); };
    if (pk) { pk.onclick = function () { fi.click(); }; fi.onchange = function () { var f = fi.files[0]; if (!f) return; if (!/\.ifc$/i.test(f.name)) { var x = e.querySelector("#v16err"); x.textContent = "ต้องเป็นไฟล์ .ifc"; x.hidden = false; return; } start(p, function (on) { return openFile(f, on); }, f.name); }; }
    return e;
  }
  var base = window.renderProjDetail;
  window.renderProjDetail = function (p) {
    base.apply(this, arguments);
    try { var at = document.querySelector("#projBody .pd-actions"); if (at && p) at.insertAdjacentElement("afterend", panel(p)); } catch (e) { if (window.console) console.warn("[v16]", e); }
  };
  window.__mafcIfc16api = { close: function () { if (D) D.close(); }, boqOf: boqOf, dims: dims, sizeFit: sizeFit, modelNos: modelNos, specIn: specIn, lib: lib, prompt: prompt, take: take, models: models, props: props, sync: sync, reset: function () { if (D) D.close(); load = null; [models, props].forEach(function (o) { Object.keys(o).forEach(function (k) { delete o[k]; }); }); }, lacks: lacks, stateOf: stateOf };
  try { var pj = document.getElementById("proj"); if (pj && !pj.classList.contains("hidden")) window.renderProjects(); } catch (_) {}
})();
