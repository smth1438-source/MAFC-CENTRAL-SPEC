/* =========================================================================
   MA.FC CENTRAL SPEC — addon p15 : ส่งโครงการไป BOQ  (_v15boq.js)
   -------------------------------------------------------------------------
   ปัญหาเดิม: โครงการไม่มีรหัส CPM และไฟล์ที่ส่งออกได้ (CSV / บอร์ดการ์ด) SMART BOQ อ่านไม่ได้
   สิ่งที่เพิ่ม (ในหน้าโครงการ):
     1) ช่องรหัสโครงการ CPMxx-xx + ตัวตรวจว่ารายการไหนพร้อมส่ง / ขาดอะไร
     2) ส่งออกทั้งโปรเจกต์   3) เลือกส่งเป็นการ์ด
   ไฟล์ที่ได้ = รูปแบบ mafc-handoff-boq-0 ที่ SMART BOQ อ่านอยู่แล้ว (gas/handoff.gs)
     วางใน <รหัสโครงการ>/90-handoff · ส่งปริมาณ + รหัสวัสดุ ไม่ส่งราคา (คำตัดสิน q5 ก)
   ไม่แตะเครื่องยนต์เดิม: ห่อ renderProjDetail / renderProjList / sharePresLink เท่านั้น
   ที่เก็บ: p.cover.boq = { project_id, sends:[{v,kind,at,n,sig,codes}] } (อยู่ใน cover เพราะ seedToProj ตัดช่องอื่นทิ้ง)
   ========================================================================= */
(function () {
  "use strict";
  if (window.__mafcBoq15) return;
  window.__mafcBoq15 = 1;
  if (typeof window.renderProjDetail !== "function") return;

  var SCHEMA = "mafc-handoff-boq-0", ADDON = "central-spec p15 1.0.0";
  var PID_RX = /^CPM\d{2}-\d{2,3}$/;

  /* ---------- ตัวช่วย ---------- */
  function h(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function txt(v) { return String(v == null ? "" : v).trim(); }
  function fmt(n) { return Number(n).toLocaleString("en-US", { maximumFractionDigits: 3 }); }
  function say(m) { if (typeof toast === "function") toast(m); }
  function link(p) { var c = p.cover || (p.cover = {}); if (!c.boq || typeof c.boq !== "object") c.boq = { project_id: "", sends: [] }; if (!Array.isArray(c.boq.sends)) c.boq.sends = []; return c.boq; }
  function normPid(v) { return txt(v).toUpperCase().replace(/[_\s\/]+/g, "-"); }
  /* ตัวเลขแบบเข้ม: เครื่องยนต์เดิมอ่าน "10x20" เป็น 1020 — ที่นี่ไม่ยอมรับ */
  function strict(v) {
    v = txt(v); if (!v) return { empty: true, n: 0 };
    if (!/^(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(v)) return { bad: true, n: 0 };
    return { n: Number(v.replace(/,/g, "")) };
  }
  function thDate(iso) {
    var d = new Date(iso); if (isNaN(d)) return "";
    return d.toLocaleString("th-TH", { day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" });
  }
  function discOfItem(it) {
    var id = txt(it.catId), c = null, s = null;
    try { c = CATS.find(function (x) { return x.sheet === id || x.id === id; }); } catch (_) {}
    if (c && c.disc) return c.disc;
    try { s = SHEETS.find(function (x) { return x.tabs.indexOf(id) >= 0; }); } catch (_) {}
    return s ? s.disc : "";
  }
  var dupKey = null, dupMap = {};
  function dupCodes() {   /* รหัสเดียวกันอยู่หลายที่ในคลัง → BOQ จับคู่ผิดตัวได้ */
    var key; try { key = WBUPDATED + "|" + CATS.length + "|" + Object.keys(ROWS).reduce(function (n, k) { return n + ROWS[k].length; }, 0); } catch (_) { return {}; }
    if (key === dupKey) return dupMap;
    dupKey = key; dupMap = {}; var seen = {};
    try { Object.keys(ROWS).forEach(function (k) { ROWS[k].forEach(function (r) { if (seen[r.code]) dupMap[r.code] = 1; seen[r.code] = 1; }); }); } catch (_) {}
    return dupMap;
  }

  /* ---------- ตรวจทีละรายการ ---------- */
  function check(it, i) {
    var a = [strict(it.a1), strict(it.a2), strict(it.roof)], q = strict(it.qty);
    var area = a[0].n + a[1].n + a[2].n, badArea = a.some(function (x) { return x.bad; });
    var need = [], notes = [], focus = "qty";
    var qty = Math.round((area > 0 ? area : q.n) * 1000) / 1000;
    if (badArea) { need.push("พื้นที่ไม่ใช่ตัวเลข"); focus = a[0].bad ? "a1" : a[1].bad ? "a2" : "roof"; }
    else if (q.bad && !(area > 0)) need.push("จำนวนไม่ใช่ตัวเลข");
    else if (!(qty > 0)) need.push("ขาดจำนวน");
    if (!txt(it.unit)) { need.push("ขาดหน่วย"); if (need.length === 1) focus = "unit"; }
    var disc = discOfItem(it);
    if (!disc) notes.push("ไม่รู้หมวดงาน");
    if (!txt(it.code)) notes.push("ไม่มีรหัสวัสดุ");
    if (!txt(it.desc)) notes.push("ไม่มีชื่อรายการ");
    if (dupCodes()[it.code]) notes.push("รหัสซ้ำในคลัง");
    if (/ระบุรุ่นภายหลัง/.test(txt(it.desc))) notes.push("ยังไม่ระบุรุ่น");
    if (txt(it.ifcflag) && txt(it.qty) === txt(it.ifcq)) notes.push(txt(it.ifcflag));
    if (area > 0 && !q.empty && (q.bad || q.n !== area)) notes.push("ใช้พื้นที่รวม " + fmt(area) + " แทนจำนวน " + (q.bad ? "“" + txt(it.qty) + "”" : fmt(q.n)));
    return { i: i, it: it, ok: !need.length, need: need, notes: notes, focus: focus, qty: qty, fromArea: area > 0, disc: disc };
  }
  /* เลขบรรทัดนับจากทั้งโครงการเสมอ → ส่งทั้งโปรเจกต์หรือส่งเป็นการ์ด รายการเดิมได้เลขเดิม */
  function scan(p) {
    var nth = {}, at = {}, rows = (p.items || []).map(check);
    rows.forEach(function (r) {
      var k = txt(r.it.code) || "NOCODE", w = k + "|" + txt(r.it.location);
      nth[k] = (nth[k] || 0) + 1; r.lid = "SPEC-" + k + "-" + ("0" + nth[k]).slice(-2);
      (at[w] = at[w] || []).push(r);
    });
    Object.keys(at).forEach(function (w) { if (at[w].length > 1) at[w].forEach(function (r) { r.notes.push("รหัสและห้องซ้ำกันในโครงการ"); }); });
    return rows;
  }
  function changed(p, s, rows) {
    if (!s) return false;
    var now = s.kind === "cards" ? rows.filter(function (r) { return r.ok && (s.lids || []).indexOf(r.lid) >= 0; }) : rows.filter(function (r) { return r.ok; });
    return s.sig !== sigOf(now);
  }
  /* เลขรุ่นนับรวมทุกโครงการที่ใช้รหัสเดียวกัน → ชื่อไฟล์ไม่ชนกัน */
  function nextV(p) {
    var id = link(p).project_id, m = 0;
    PROJECTS.concat([p]).forEach(function (x) { var b = x.cover && x.cover.boq; if (b && (x === p || b.project_id === id)) (b.sends || []).forEach(function (s) { m = Math.max(m, s.v || 0); }); });
    return m + 1;
  }
  /* ลายเซ็นของสิ่งที่ส่ง — ใช้บอกว่ามีการแก้หลังส่ง (รายการเดียวกันเทียบด้วยลำดับ+รหัส) */
  function sigOf(rows) {
    var s = rows.map(function (r) { return [r.it.catId, r.it.code, r.qty, txt(r.it.unit), txt(r.it.location), txt(r.it.desc), txt(r.it.size), txt(r.it.brand)].join("|"); }).join("\n"), x = 5381;
    for (var i = 0; i < s.length; i++) x = ((x << 5) + x + s.charCodeAt(i)) >>> 0;
    return x.toString(36) + "-" + rows.length;
  }

  /* ---------- สร้างไฟล์ส่งต่อ ---------- */
  function build(p, rows, kind) {
    var b = link(p), v = nextV(p);
    var all = scan(p), wait = all.filter(function (r) { return !r.ok; }), left = all.filter(function (r) { return r.ok && rows.every(function (x) { return x.i !== r.i; }); });
    var vv = ("0" + v).slice(-2);
    var lines = rows.map(function (r) {
      var it = r.it, k = txt(it.code);
      return {
        line_id: r.lid,
        division: r.disc || "", pour_stage: "", wbs_ref: "",
        category: (r.disc ? r.disc + " · " : "") + (txt(it.catName) || txt(it.catId) || "ไม่ระบุหมวด"),
        item: [txt(it.desc) || k || "ไม่มีชื่อรายการ", txt(it.size) && txt(it.size) !== "-" ? "ขนาด " + txt(it.size) : "", txt(it.brand)].filter(Boolean).join(" · "),
        material_id: txt(it.code), unit: txt(it.unit), qty: r.qty, mode: "side_by_side",
        flags: r.notes.slice(),
        qty_basis: it.ifcnote && !r.fromArea ? (txt(it.qty) === txt(it.ifcq) ? "จำนวนจากโมเดล IFC" : "แก้จำนวนเองใน Central Spec (โมเดล IFC ให้ " + (txt(it.ifcq) || "ไม่มีเลข") + ")") : r.fromArea ? "พื้นที่รวมจากช่อง ชั้น 1 + ชั้น 2 + หลังคา ใน Central Spec" : "จำนวนที่กรอกใน Central Spec",
        trace: [txt(it.location) ? "ห้อง/ตำแหน่ง: " + txt(it.location) : "", txt(it.section) ? "กลุ่ม: " + txt(it.section) : "", txt(it.ifcnote)].filter(Boolean),
        spec: { cat: txt(it.catId), section: txt(it.section), location: txt(it.location), size: txt(it.size), brand: txt(it.brand), grade: txt(it.grade), link: /^https?:/.test(txt(it.link)) ? txt(it.link) : "", img: /^https?:/.test(txt(it.img)) ? txt(it.img) : "" }
      };
    });
    var who = kind === "cards" ? "การ์ดที่เลือก " + rows.length + " ใบ" : "ทั้งโปรเจกต์";
    var doc = {
      schema: SCHEMA, version: "SPEC " + vv, generated_at: new Date().toISOString(),
      project_id: b.project_id, project_ref: "", project_name: txt((p.cover || {}).project) || p.name,
      source_system: "central-spec", scope: kind, spec_project: { id: p.id, name: p.name, stage: p.stage || "" },
      sources: [{ role: "central_spec_project", name: p.name + " (" + p.id + ")" }],
      engines: { spec: ADDON },
      reader_note: "จาก Central Spec · " + who + " · ปริมาณ + รหัสวัสดุ ไม่มีราคา" +
        (wait.length ? " · ยังไม่ส่ง " + wait.length + " รายการเพราะข้อมูลไม่ครบ: " + wait.slice(0, 12).map(function (r) { return r.it.code || "-"; }).join(", ") + (wait.length > 12 ? " …" : "") : "") +
        (left.length ? " · ไม่ได้เลือกส่งรอบนี้ " + left.length + " รายการ" : ""),
      totals: { lines: lines.length },
      pending: wait.map(function (r) { return { material_id: txt(r.it.code), item: txt(r.it.desc), need: r.need }; }),
      lines: lines
    };
    return { v: v, vv: vv, kind: kind, doc: doc, rows: rows, name: b.project_id + "_SPEC-" + (kind === "cards" ? "CARDS" : "PROJECT") + "_handoff_BOQ_v" + vv + ".json", text: JSON.stringify(doc, null, 1) };
  }
  function saveFile(out) {
    if (typeof window.__mafcSaveFile === "function") return window.__mafcSaveFile(out.name, out.text);
    var a = document.createElement("a"), u = URL.createObjectURL(new Blob([out.text], { type: "application/json" }));
    a.href = u; a.download = out.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  function commit(p, out) {
    var b = link(p);
    b.sends.push({ v: out.v, kind: out.kind, at: out.doc.generated_at, n: out.rows.length, sig: sigOf(out.rows), lids: out.kind === "cards" ? out.rows.map(function (r) { return r.lid; }) : [] });
    if (b.sends.length > 20) b.sends = b.sends.slice(-20);
    p.updatedAt = Date.now();
    if (typeof saveProjects === "function") saveProjects();
    try { document.dispatchEvent(new CustomEvent("mafc:boq-export", { detail: { name: out.name, text: out.text } })); } catch (_) {}
  }

  /* ---------- กล่องโต้ตอบ (<dialog> = โฟกัสไม่หลุด + Esc ปิดได้เอง) ---------- */
  function dialog(cls, html, label) {
    var old = document.getElementById("b15dlg"); if (old) old.remove();
    var d = document.createElement("dialog"); d.id = "b15dlg"; d.className = "b15 " + cls; d.setAttribute("aria-label", label);
    d.innerHTML = html; document.body.appendChild(d);
    d.addEventListener("click", function (e) { 
      var q = d.getBoundingClientRect(), out = e.target === d && e.detail > 0 && (e.clientX < q.left || e.clientX > q.right || e.clientY < q.top || e.clientY > q.bottom);
      if (out || (e.target.closest && e.target.closest("[data-x]"))) d.close();
     });
    d.addEventListener("close", function () { d.remove(); if (document.activeElement && document.activeElement !== document.body) return; var f = document.getElementById(cls === "b15-l" ? "b15card" : "b15proj"); if (f && !document.getElementById("b15dlg")) f.focus({ preventScroll: true }); });
    d.showModal(); return d;
  }

  function guard(p) {
    var b = link(p), inp = document.getElementById("b15pid");
    if (PID_RX.test(b.project_id)) return true;
    say("ใส่รหัสโครงการก่อน เช่น CPM69-05");
    if (inp) { inp.setAttribute("aria-invalid", "true"); inp.focus(); inp.scrollIntoView({ block: "center" }); }
    return false;
  }
  function byDisc(rows) {
    var m = {}, o = []; rows.forEach(function (r) { var k = r.disc || "?"; if (!m[k]) { m[k] = 0; o.push(k); } m[k]++; });
    return o.map(function (k) { var nm = k; try { nm = DISC_NAME[k] || (k === "?" ? "ไม่รู้หมวด" : k); } catch (_) {} return { k: k, name: nm, n: m[k] }; });
  }

  /* ส่งออกทั้งโปรเจกต์: สรุปก่อน แล้วค่อยออกไฟล์ */
  function askProject(p) {
    if (!guard(p)) return;
    var all = scan(p), ok = all.filter(function (r) { return r.ok; }), no = all.length - ok.length;
    if (!ok.length) { say("ยังไม่มีรายการที่พร้อมส่ง"); return; }
    var d = dialog("b15-s", '<h3>ส่งออกทั้งโปรเจกต์</h3><p class="b15-lead"><b>' + ok.length + "</b> จาก " + all.length + " รายการ ไปที่ <b>" + h(link(p).project_id) + "</b></p>" +
      '<ul class="b15-sum">' + byDisc(ok).map(function (x) { return "<li><span>" + h(x.k + " " + x.name) + "</span><b>" + x.n + "</b></li>"; }).join("") + "</ul>" +
      (no ? '<p class="b15-warn">อีก ' + no + " รายการข้อมูลไม่ครบ รอบนี้ยังไม่ส่ง ในไฟล์จะบอก BOQ ว่ายังค้างรายการไหน</p>" : "") +
      '<div class="b15-act"><button type="button" class="btn ghost" data-x>ยกเลิก</button><button type="button" class="btn" id="b15go">ส่งออก ' + ok.length + " รายการ</button></div>", "ส่งออกทั้งโปรเจกต์");
    d.querySelector("#b15go").onclick = function () { finish(p, ok, "project"); };
  }

  /* เลือกส่งเป็นการ์ด */
  function askCards(p) {
    if (!guard(p)) return;
    var all = scan(p), sel = {}, mode = all.some(function (r) { return txt(r.it.location); }) ? "room" : "cat";
    var d = dialog("b15-l", '<div class="b15-top"><h3>เลือกการ์ดที่จะส่ง</h3><button type="button" class="b15-close" data-x aria-label="ปิด">✕</button></div>' +
      '<div class="b15-bar"><div class="b15-seg" role="group" aria-label="จัดกลุ่มการ์ด"><button type="button" data-m="room">ตามห้อง</button><button type="button" data-m="cat">ตามหมวด</button></div>' +
      '<label class="b15-find"><span class="b15-sr">ค้นหาการ์ด</span><input type="search" id="b15q" placeholder="ค้นหารหัส ชื่อ แบรนด์"></label></div>' +
      '<div class="b15-body" id="b15cards"></div>' +
      '<div class="b15-foot"><span id="b15n" aria-live="polite"></span><button type="button" class="btn ghost" id="b15all"></button><button type="button" class="btn" id="b15go"></button></div>', "เลือกการ์ดที่จะส่งไป BOQ");
    var body = d.querySelector("#b15cards"), q = d.querySelector("#b15q");
    function vis() { var s = txt(q.value).toLowerCase(); return all.filter(function (r) { return !s || [r.it.code, r.it.desc, r.it.brand, r.it.location, r.it.catName].join(" ").toLowerCase().indexOf(s) >= 0; }); }
    function foot() {
      var n = Object.keys(sel).length, can = vis().filter(function (r) { return r.ok; }), full = can.length && can.every(function (r) { return sel[r.i]; });
      d.querySelector("#b15n").textContent = n ? "เลือกแล้ว " + n + " ใบ" : "ยังไม่ได้เลือก";
      var a = d.querySelector("#b15all"); a.textContent = full ? "ล้างที่เลือก" : "เลือกที่พร้อมทั้งหมด"; a.disabled = !can.length;
      var g = d.querySelector("#b15go"); g.disabled = !n; g.textContent = n ? "ส่งออก " + n + " การ์ด" : "ส่งออกการ์ด";
      d.querySelectorAll("[data-m]").forEach(function (x) { x.setAttribute("aria-pressed", String(x.dataset.m === mode)); });
      d.querySelectorAll("[data-g]").forEach(function (x) { var ids = x.dataset.g.split(","); x.textContent = ids.every(function (i) { return sel[i]; }) ? "ไม่เลือกกลุ่มนี้" : "เลือกทั้งกลุ่ม"; });
    }
    function draw() {
      var g = {}, o = [];
      vis().forEach(function (r) { var k = mode === "room" ? txt(r.it.location) || "ไม่ระบุห้อง" : (r.disc ? r.disc + " · " : "") + (txt(r.it.catName) || r.it.catId); if (!g[k]) { g[k] = []; o.push(k); } g[k].push(r); });
      body.innerHTML = o.map(function (k) {
        var ids = g[k].filter(function (r) { return r.ok; }).map(function (r) { return r.i; });
        return '<section><div class="b15-gh"><h4>' + h(k) + " <small>" + g[k].length + " ใบ</small></h4>" + (ids.length ? '<button type="button" class="b15-link" data-g="' + ids.join(",") + '"></button>' : "") + '</div><div class="b15-grid">' +
          g[k].map(function (r) {
            var it = r.it;
            return '<label class="b15-card' + (r.ok ? "" : " off") + '"><input type="checkbox" data-c="' + r.i + '"' + (sel[r.i] ? " checked" : "") + (r.ok ? "" : " disabled") + '><span class="b15-img" data-i="' + r.i + '">' + h(it.catCode || r.disc) + '</span><span class="b15-tx"><span class="b15-code">' + h(it.code) + '</span><span class="b15-ds">' + h(it.desc || "ไม่มีชื่อรายการ") + '</span><span class="b15-mt">' + h([it.brand, it.size && it.size !== "-" ? it.size : "", mode === "room" ? "" : it.location].filter(Boolean).join(" · ")) + "</span>" +
              (r.ok ? '<span class="b15-qt">' + fmt(r.qty) + " " + h(it.unit) + "</span>" : '<span class="b15-nd">' + h(r.need.join(" · ")) + "</span>") + (r.ok && r.notes.length ? '<span class="b15-fl">' + h(r.notes.join(" · ")) + "</span>" : "") + "</span></label>";
          }).join("") + "</div></section>";
      }).join("") || '<p class="b15-none">ไม่พบการ์ดที่ค้นหา</p>';
      body.querySelectorAll("[data-i]").forEach(function (el) {
        var u = ""; try { u = imgSrc(all[+el.dataset.i].it) || ""; } catch (_) {}
        if (/^(https?:|data:image\/)/i.test(u)) { el.style.backgroundImage = "url(" + JSON.stringify(u) + ")"; el.textContent = ""; }
      });
      foot();
    }
    d.addEventListener("change", function (e) { var c = e.target.dataset && e.target.dataset.c; if (c == null) return; if (e.target.checked) sel[c] = 1; else delete sel[c]; foot(); });
    d.addEventListener("click", function (e) {
      var t = e.target.closest && e.target.closest("[data-m],[data-g],#b15all,#b15go"); if (!t) return;
      if (t.dataset.m) { mode = t.dataset.m; draw(); }
      else if (t.dataset.g) { var ids = t.dataset.g.split(","), on = ids.every(function (i) { return sel[i]; }); ids.forEach(function (i) { if (on) delete sel[i]; else sel[i] = 1; }); tick(); }
      else if (t.id === "b15all") { var can = vis().filter(function (r) { return r.ok; }), f = can.every(function (r) { return sel[r.i]; }); can.forEach(function (r) { if (f) delete sel[r.i]; else sel[r.i] = 1; }); tick(); }
      else finish(p, all.filter(function (r) { return sel[r.i]; }), "cards");
    });
    function tick() { body.querySelectorAll("[data-c]").forEach(function (c) { c.checked = !!sel[c.dataset.c]; }); foot(); }
    q.addEventListener("input", draw);
    draw();
  }

  function finish(p, rows, kind) {
    var out = build(p, rows, kind), pid = link(p).project_id;
    commit(p, out);
    if (!window.__mafcSaveFile) saveFile(out);     /* เว็บจริง: ดาวน์โหลดทันทีตอนกด */
    window.renderProjDetail(p);
    var open = typeof window.__mafcBoqOpen === "function";
    var d = dialog("b15-s", '<h3>ส่งออกแล้ว v' + out.vv + '</h3><p class="b15-lead"><b>' + rows.length + "</b> " + (kind === "cards" ? "การ์ด" : "รายการ") + " ของ <b>" + h(pid) + '</b></p><p class="b15-file">' + h(out.name) + "</p>" +
      '<p class="b15-how">วางไฟล์นี้ในโฟลเดอร์ <b>' + h(pid) + "/90-handoff</b> บนไดรฟ์ SMART BOQ จะอ่านเข้าเองภายใน 15 นาที</p>" +
      '<div class="b15-act"><button type="button" class="btn ghost" id="b15dl">' + (window.__mafcSaveFile ? "ดาวน์โหลดไฟล์" : "ดาวน์โหลดอีกครั้ง") + "</button>" +
      (open ? '<button type="button" class="btn" id="b15open">ดูที่ฝั่ง BOQ</button>' : '<button type="button" class="btn" data-x>เสร็จ</button>') + "</div>", "ส่งออกแล้ว");
    d.querySelector("#b15dl").onclick = function () { saveFile(out); };
    if (open) d.querySelector("#b15open").onclick = function () { d.close(); window.__mafcBoqOpen(out.name); };
  }

  /* ---------- แผงในหน้าโครงการ ---------- */
  function panel(p) {
    var b = link(p), all = scan(p), ok = all.filter(function (r) { return r.ok; }), no = all.filter(function (r) { return !r.ok; });
    var last = b.sends[b.sends.length - 1];
    var st = !last ? "ยังไม่เคยส่งออก" : "ส่งออกไฟล์ล่าสุด v" + ("0" + last.v).slice(-2) + " · " + (last.kind === "cards" ? "การ์ด " + last.n + " ใบ" : "ทั้งโปรเจกต์ " + last.n + " รายการ") + " · " + thDate(last.at);
    var dirty = changed(p, last, all);
    var other = b.project_id && PROJECTS.find(function (x) { return x !== p && x.cover && x.cover.boq && x.cover.boq.project_id === b.project_id; });
    var el = document.createElement("section"); el.className = "pd-panel b15-panel noprint"; el.id = "b15panel"; el.setAttribute("aria-label", "ส่งไป BOQ");
    el.innerHTML = '<div class="b15-hd"><div class="pd-kick">ส่งไป BOQ</div><span class="b15-st">' + h(st) + "</span></div>" +
      (dirty ? '<p class="b15-warn">รายการเปลี่ยนหลังส่งออก v' + ("0" + last.v).slice(-2) + " แล้ว ส่งออกใหม่เพื่อให้ BOQ ได้ข้อมูลล่าสุด</p>" : "") +
      '<div class="b15-row"><div class="b15-pid"><label for="b15pid">รหัสโครงการใน BOQ</label><input id="b15pid" autocomplete="off" spellcheck="false" placeholder="เช่น CPM69-05" value="' + h(b.project_id) + '"' + (b.project_id && !PID_RX.test(b.project_id) ? ' aria-invalid="true"' : "") + ' aria-describedby="b15pe"><span id="b15pe" class="b15-err">' +
        (b.project_id && !PID_RX.test(b.project_id) ? "รูปแบบต้องเป็น CPM69-05" : other ? "รหัสนี้ใช้กับ " + h(other.name) + " อยู่ด้วย เลขรุ่นไฟล์จะนับต่อกัน" : "") + "</span></div>" +
      '<div class="b15-ct"><b>' + ok.length + "</b><span>พร้อมส่ง</span></div><div class=\"b15-ct" + (no.length ? " bad" : "") + '"><b>' + no.length + "</b><span>ข้อมูลไม่ครบ</span></div>" +
      '<div class="b15-btns"><button type="button" class="btn b15-main" id="b15proj"' + (ok.length ? "" : " disabled") + '>ส่งออกทั้งโปรเจกต์</button><button type="button" class="btn ghost" id="b15card"' + (all.length ? "" : " disabled") + ">เลือกส่งเป็นการ์ด</button></div></div>" +
      (no.length ? '<details class="b15-miss"' + (missOpen ? " open" : "") + "><summary>ดูรายการที่ข้อมูลไม่ครบ</summary><ul>" + no.map(function (r) {
        return '<li><button type="button" data-fix="' + r.i + '" data-k="' + r.focus + '"><span class="b15-code">' + h(r.it.code || "-") + "</span><span>" + h(r.it.desc || "ไม่มีชื่อรายการ") + '</span><span class="b15-nd">' + h(r.need.join(" · ")) + "</span></button></li>"; }).join("") + "</ul></details>" : "");
    el.querySelector("#b15pid").onchange = function (e) { link(p).project_id = normPid(e.target.value); p.updatedAt = Date.now(); saveProjects(); setTimeout(function () { if (viewPid === p.id && document.getElementById("b15panel")) window.renderProjDetail(p); }, 0); };
    el.querySelector("#b15proj").onclick = function () { askProject(p); };
    el.querySelector("#b15card").onclick = function () { askCards(p); };
    var ms = el.querySelector(".b15-miss"); if (ms) ms.addEventListener("toggle", function () { missOpen = ms.open; });
    el.querySelectorAll("[data-fix]").forEach(function (x) { x.onclick = function () {
      var i = document.querySelector('#projBody input[data-pi="' + x.dataset.fix + '"][data-pk="' + x.dataset.k + '"]'); if (!i) return;
      i.scrollIntoView({ block: "center", inline: "center" }); i.focus({ preventScroll: true });
    }; });
    return el;
  }
  var missOpen = false;

  var baseDetail = window.renderProjDetail;
  window.renderProjDetail = function (p) {
    var a = document.activeElement, back = a && a.id && /^b15/.test(a.id) ? a.id : "";
    baseDetail.apply(this, arguments);
    try {
      var at = document.querySelector("#projBody .pd-actions"); if (!at || !p) return;
      at.insertAdjacentElement("afterend", panel(p));
      scan(p).forEach(function (r) { if (r.ok) return; ["qty", "unit", "a1", "a2", "roof"].forEach(function (k) {
        var bad = k === "unit" ? !txt(r.it.unit) : k === r.focus || (k === "qty" && r.need[0] === "ขาดจำนวน"); if (!bad || (k === "unit" && txt(r.it.unit))) return;
        var i = document.querySelector('#projBody input[data-pi="' + r.i + '"][data-pk="' + k + '"]'); if (i && (k === "unit" || r.need.some(function (n) { return n !== "ขาดหน่วย"; }))) i.classList.add("b15-need"); }); });
      if (back) { var f = document.getElementById(back); if (f) f.focus({ preventScroll: true }); }
    } catch (e) { if (window.console) console.warn("[b15]", e); }
  };
  var baseList = window.renderProjList;
  if (typeof baseList === "function") window.renderProjList = function () {
    baseList.apply(this, arguments);
    document.querySelectorAll("#projBody .card[data-pid]").forEach(function (c) {
      var p = getProj(c.dataset.pid), b = p && p.cover && p.cover.boq, l = b && b.sends && b.sends[b.sends.length - 1], m = document.createElement("div");
      m.className = "b15-tag" + (l ? " on" : ""); m.textContent = l ? "BOQ " + b.project_id + " · v" + ("0" + l.v).slice(-2) : b && b.project_id ? "BOQ " + b.project_id + " · ยังไม่ส่ง" : "ยังไม่ผูก BOQ";
      (c.lastElementChild || c).appendChild(m);
    });
  };

  /* กรอกช่องแล้วกดปุ่มส่งออกเลย: หน้าวาดใหม่ระหว่างกด ปุ่มเดิมหาย คลิกหลุด → กดปุ่มใหม่ให้แทน */
  var held = null;
  document.addEventListener("mousedown", function (e) { held = e.button === 0 && e.target.closest ? e.target.closest("#b15proj,#b15card") : null; }, true);
  document.addEventListener("mouseup", function () { var h0 = held; held = null; if (h0) setTimeout(function () { if (h0.isConnected) return; var n = document.getElementById(h0.id); if (n && !n.disabled && !document.getElementById("b15dlg")) n.click(); }, 0); }, true);

  /* ลิงก์ลูกค้า / Slides ต้องไม่มีข้อมูลการส่ง BOQ ติดไป */
  function clean(p) { if (!p || !p.cover || !(p.cover.boq || p.cover.ifc)) return p; var o = Object.assign({}, p), c = Object.assign({}, p.cover); delete c.boq; delete c.ifc; o.cover = c; o.items = (p.items || []).map(function (i) { if (!i.ifc) return i; i = Object.assign({}, i); delete i.ifc; delete i.ifcq; delete i.ifcnote; delete i.ifcflag; return i; }); return o; }
  function wrapClean(name) { var f = window[name]; if (typeof f !== "function" || f.__b15) return; var g = function (p) { var a = [].slice.call(arguments); a[0] = clean(p); return f.apply(this, a); }; g.__b15 = 1; window[name] = g; }
  wrapClean("sharePresLink"); wrapClean("__mafcPresPayload");

  /* _v8pres สร้างลิงก์ลูกค้าด้วยฟังก์ชันภายในที่ห่อไม่ได้ → ถอดข้อมูล BOQ ออกชั่วขณะที่ปุ่มสร้างลิงก์ทำงาน (ทำงานจบในจังหวะเดียว) */
  document.addEventListener("click", function (e) {
    if (!(e.target.closest && e.target.closest("#presNoPrice,#presWithPrice"))) return;
    var kept = PROJECTS.filter(function (p) { return clean(p) !== p; }).map(function (p) { var k = [p, p.cover, p.items], q = clean(p); p.cover = q.cover; p.items = q.items; return k; });
    setTimeout(function () { kept.forEach(function (k) { k[0].cover = k[1]; k[0].items = k[2]; }); }, 0);
  }, true);

  window.__mafcBoq15api = { scan: scan, build: build, clean: clean, strict: strict, normPid: normPid };   /* ใช้ในเทส */
  try { var pj = document.getElementById("proj"); if (pj && !pj.classList.contains("hidden")) window.renderProjects(); } catch (_) {}
})();
