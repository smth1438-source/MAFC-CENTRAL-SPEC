/* =========================================================================
   MA.FC CENTRAL SPEC — addon p14 : ระบบที่เชื่อมต่อ  (_v14sys.js)
   -------------------------------------------------------------------------
   เฉพาะ MD ที่ล็อกอินด้วยรหัสส่วนตัว และเซิร์ฟเวอร์ติดตั้ง System_V5 แล้ว (me.x มี "sysList")
   ปุ่ม "ระบบที่เชื่อมต่อ" ในหน้าต่าง "จัดการทีม" → เพิ่มระบบ · ออกรหัสระบบ (แสดงครั้งเดียว) · ยกเลิกรหัส
   ข้อความทุกตัวใส่ด้วย textContent · รหัสระบบไม่ถูกเก็บในเครื่อง (หายเมื่อปิดหน้าต่าง)
   ========================================================================= */
(function () {
  "use strict";
  if (window.__mafcS14) return;
  window.__mafcS14 = 1;

  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = String(text); return e; }
  function cfg() { try { return typeof CFG !== "undefined" && CFG ? CFG : {}; } catch (_) { return {}; } }
  function authNow() { try { var s = window.__mafcAuthState && window.__mafcAuthState(); return s && s.state === "in" && s.auth ? s.auth : null; } catch (_) { return null; } }
  function can() { var a = authNow(); return !!(a && !a.legacy && a.role === "MD" && a.x && a.x.indexOf && a.x.indexOf("sysList") >= 0 && cfg().token); }
  function call(fn, extra) {
    var c = cfg(); if (!c.url || !c.token) return Promise.reject(new Error("ต้องเข้าสู่ระบบก่อน"));
    var body = { fn: fn, token: c.token }, k; for (k in (extra || {})) if (Object.prototype.hasOwnProperty.call(extra, k)) body[k] = extra[k];
    return window.fetch(c.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.text(); }, function () { throw new Error("เชื่อมต่อไม่ได้ ลองใหม่"); })
      .then(function (t) { var j; try { j = JSON.parse(t); } catch (_) { throw new Error("เซิร์ฟเวอร์ตอบกลับผิดรูปแบบ"); } if (!j || j.ok !== true) throw new Error((j && j.error) || "ทำไม่สำเร็จ"); return j.data; });
  }

  var st = { list: null, busy: false, err: "", pend: {}, keys: {}, form: { sid: "", name: "" } };

  function open() {
    if (!can() || typeof modal !== "function") return;
    st = { list: null, busy: false, err: "", pend: {}, keys: {}, form: { sid: "", name: "" } };
    paint(); load();
  }
  function load() {
    st.busy = true; paint();
    call("sysList").then(function (d) { st.list = d || []; st.err = ""; }, function (e) { st.err = e.message; }).then(function () { st.busy = false; paint(); });
  }
  function act(fn, extra, after) {
    if (st.busy) return; st.busy = true; st.err = ""; paint();
    call(fn, extra).then(function (d) { if (after) after(d); return call("sysList").then(function (l) { st.list = l || []; }); }, function (e) { st.err = e.message; })
      .then(function () { st.busy = false; paint(); });
  }
  var wipeT = 0;
  function wipe() { st.keys = {}; if (wipeT) { clearTimeout(wipeT); wipeT = 0; } }   /* รหัสที่แสดงครั้งเดียว: ลบเมื่อปิด หรือหลัง 2 นาที */
  function paint() {
    var fid = document.activeElement && document.activeElement.id;
    modal('<div class="x14"><h3>ระบบที่เชื่อมต่อ</h3><p class="x14-p">ระบบอื่น (เช่น SMART BOQ) ใช้รหัสระบบดึงข้อมูล Central Spec ทั้งหมด รวมราคา ค่าแรง และเบอร์เซลล์ · อ่านอย่างเดียว · ส่งข้อเสนอกลับเข้าหน้ารออนุมัติ</p><div id="x14Body"></div><div class="mrow"><button type="button" class="btn ghost mclose" id="x14Close">ปิด</button></div></div>');
    var cl = $("#x14Close"); if (cl) cl.addEventListener("click", wipe);
    var b = $("#x14Body"); if (!b) return;
    if (st.err) { var er = el("p", "x14-err", st.err); er.setAttribute("role", "alert"); b.appendChild(er); }
    if (st.busy && !st.list) { b.appendChild(el("p", "x14-p", "กำลังโหลด…")); return; }
    var tb = el("div", "x14-list");
    (st.list || []).forEach(function (s) {
      var row = el("div", "x14-row");
      var a = el("div", "x14-a"); a.appendChild(el("b", "", s.name)); a.appendChild(el("span", "x14-sid", s.sid));
      a.appendChild(el("small", "", (s.active && s.hasKey ? "ใช้งาน" : "ยังไม่มีรหัส / ยกเลิกแล้ว") + (s.issuedAt ? " · ออกรหัส " + s.issuedAt : "") + (s.lastUse ? " · ใช้ล่าสุด " + s.lastUse : "")));
      row.appendChild(a);
      var c = el("div", "x14-c");
      if (st.keys[s.sid]) {
        var inp = el("input", "mono x14-key"); inp.readOnly = true; inp.value = st.keys[s.sid]; inp.id = "x14Key_" + s.sid; inp.setAttribute("aria-label", "รหัสระบบของ " + s.name);
        var cp = el("button", "btn ghost", "คัดลอก"); cp.type = "button"; cp.id = "x14Copy_" + s.sid;
        cp.addEventListener("click", function () { inp.select(); try { navigator.clipboard.writeText(inp.value).then(function () { if (typeof toast === "function") toast("คัดลอกแล้ว"); }, function () { try { document.execCommand("copy"); } catch (__) {} }); } catch (_) { try { document.execCommand("copy"); } catch (__) {} } });
        c.appendChild(inp); c.appendChild(cp);
        c.appendChild(el("p", "x14-warn", "รหัสนี้แสดงครั้งเดียว — ใส่ในการตั้งค่าของระบบปลายทางเท่านั้น ห้ามส่งในแชท/อีเมล"));
      } else if (st.pend[s.sid]) {
        var what = st.pend[s.sid];
        c.appendChild(el("span", "", what === "issue" ? (s.hasKey ? "ออกรหัสใหม่? รหัสเดิมจะใช้ไม่ได้ทันที" : "ออกรหัสให้ระบบนี้?") : "ยกเลิกรหัสของระบบนี้? ระบบจะดึงข้อมูลไม่ได้ทันที"));
        var y = el("button", "btn", "ยืนยัน"); y.type = "button"; y.id = "x14Yes_" + s.sid;
        y.addEventListener("click", function () { delete st.pend[s.sid]; if (what === "issue") act("sysIssue", { sid: s.sid }, function (d) { st.keys[s.sid] = d.key; if (wipeT) clearTimeout(wipeT); wipeT = setTimeout(function () { wipe(); if ($(".x14")) paint(); }, 120000); }); else act("sysRevoke", { sid: s.sid }); });
        var n = el("button", "btn ghost", "ยกเลิก"); n.type = "button"; n.id = "x14No_" + s.sid;
        n.addEventListener("click", function () { delete st.pend[s.sid]; paint(); });
        c.appendChild(y); c.appendChild(n);
      } else {
        var is = el("button", "btn ghost", s.hasKey && s.active ? "ออกรหัสใหม่" : (s.issuedAt ? "เปิดใช้ + ออกรหัสใหม่" : "ออกรหัส")); is.type = "button"; is.id = "x14Issue_" + s.sid; is.disabled = st.busy;
        is.addEventListener("click", function () { st.pend[s.sid] = "issue"; paint(); var f = $("#x14No_" + s.sid); if (f) f.focus(); });
        var rv = el("button", "btn ghost", "ยกเลิกรหัส"); rv.type = "button"; rv.id = "x14Revoke_" + s.sid; rv.disabled = st.busy || !(s.active && s.hasKey);
        rv.addEventListener("click", function () { st.pend[s.sid] = "revoke"; paint(); var f = $("#x14No_" + s.sid); if (f) f.focus(); });
        c.appendChild(is); c.appendChild(rv);
      }
      row.appendChild(c); tb.appendChild(row);
    });
    if (st.list && !st.list.length) tb.appendChild(el("p", "x14-p", "ยังไม่มีระบบที่เชื่อมต่อ"));
    b.appendChild(tb);
    var f = el("div", "x14-add");
    function field(id, label, ph, key, w) { var d = el("div", "f"), l = el("label", "", label); l.htmlFor = id; var i = el("input", ""); i.id = id; i.placeholder = ph; i.value = st.form[key]; i.style.width = w; i.addEventListener("input", function () { st.form[key] = i.value; }); d.appendChild(l); d.appendChild(i); return d; }
    f.appendChild(field("x14Sid", "ชื่อย่อ (a-z 0-9)", "boq", "sid", "120px"));
    f.appendChild(field("x14Name", "ชื่อระบบ", "SMART BOQ", "name", "180px"));
    var add = el("button", "btn", "เพิ่มระบบ"); add.type = "button"; add.id = "x14Add"; add.disabled = st.busy;
    add.addEventListener("click", function () { var sid = st.form.sid.trim().toLowerCase(), name = st.form.name.trim(); if (!sid || !name) { st.err = "ใส่ชื่อย่อและชื่อระบบ"; paint(); return; } act("sysAdd", { sid: sid, name: name }, function () { st.form = { sid: "", name: "" }; }); });
    f.appendChild(add); b.appendChild(f);
    var g = fid && document.getElementById(fid); if (g) { try { g.focus(); } catch (_) {} }
  }

  function css() {
    if ($("#x14Css")) return;
    var s = el("style", ""); s.id = "x14Css";
    s.textContent = ".x14-p{color:var(--gray,#5A5F67);font-size:14px}.x14-err{color:var(--warn,#B4341C);background:var(--warn-bg,#FCEDEA);padding:8px 12px;border-radius:10px}" +
      ".x14-list{display:flex;flex-direction:column;gap:8px;max-height:46vh;overflow:auto}.x14-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;border:1px solid var(--hair,#E3E0D8);border-radius:12px;padding:10px 12px}" +
      ".x14-a{display:flex;flex-direction:column;gap:2px;min-width:0}.x14-a small{color:var(--gray,#5A5F67)}.x14-sid{font-family:monospace;font-size:13px;color:var(--ink-2,#3C4149)}" +
      ".x14-c{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.x14-c .btn,.x14-add .btn,#x14MBtn{min-height:44px}.x14-key{min-width:0;width:290px;max-width:100%;font-size:13px;padding:8px}" +
      ".x14-warn{flex-basis:100%;margin:0;color:var(--warn,#B4341C);font-size:13px;font-weight:700}.x14-add{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin-top:12px}.x14-add .f{display:flex;flex-direction:column;gap:4px}.x14-add label{font-size:12.5px;font-weight:600}.x14-add input{min-height:40px;max-width:100%}";
    document.head.appendChild(s);
  }
  /* ปุ่มทางเข้าในหน้าต่าง "จัดการทีม" */
  function inject() {
    var t = $("#mafcTeamTable"); if (!t || $("#x14MBtn") || !can()) return;
    var wrap = t.closest(".mafc-team-wrap") || t.parentNode;
    var b = el("button", "btn ghost", "ระบบที่เชื่อมต่อ (BOQ ฯลฯ)"); b.type = "button"; b.id = "x14MBtn";
    b.addEventListener("click", open);
    wrap.parentNode.insertBefore(b, wrap);
  }
  function boot() {
    css();
    try { new MutationObserver(function () { inject(); }).observe(document.body, { childList: true, subtree: true }); } catch (_) {}
    inject();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  window.__mafcSys = { open: open, can: can, state: function () { return st; } };
})();
