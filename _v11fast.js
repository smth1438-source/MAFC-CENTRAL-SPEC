/* =========================================================================
   MA.FC CENTRAL SPEC — addon p11 : อ่านคลังเร็ว (หน้าเว็บ)  (_v11fast.js)
   -------------------------------------------------------------------------
   คู่กับ Fast_V5.gs · ใช้เมื่อ: ล็อกอินด้วยรหัสส่วนตัว + เซิร์ฟเวอร์บอกว่ามี fastRead (me.x)
   - จำข้อมูลคลัง + เลขรุ่นไว้ในเครื่อง (IndexedDB) · เปิดเว็บ = ส่งเลขรุ่นไปถาม
       เหมือนเดิม → ใช้ของในเครื่อง (ไม่โหลดซ้ำ)   ·   เปลี่ยน → รับสำเนาบีบอัดจากแคชของเซิร์ฟเวอร์
   - หลังบันทึก/แก้/ลบผ่านหน้าเว็บ → ขอของใหม่ (fresh) ครั้งถัดไป
   - พลาดตรงไหนก็ตาม → กลับไปอ่านแบบเดิมเอง (ไม่มีอะไรพัง แค่ช้าเท่าเดิม)
   ไม่แตะเครื่องยนต์เดิม: ห่อ window.jsonp (ทับชั้น _v7auth) เฉพาะคำขอ "อ่านคลัง"
   รหัสอยู่ใน body ของ POST เท่านั้น ไม่อยู่ใน URL
   ========================================================================= */
(function () {
  if (window.__mafcF11) return;
  window.__mafcF11 = 1;
  var under = window.jsonp;
  if (typeof under !== "function") return;

  var off = false, epoch = 0, stats = { fast: 0, same: 0, full: 0, fallback: 0 };
  var DB = "mafc_fast", STORE = "kv", KEY = "wb";
  /* dirty = จำนวนการบันทึกที่ยังไม่ได้อ่านกลับ (เก็บข้ามการโหลดหน้าใหม่ในแท็บเดียวกัน) */
  var DKEY = "mafc_fast_dirty", dirty = 0;
  try { dirty = +(sessionStorage.getItem(DKEY) || 0) || 0; } catch (_) {}
  function setDirty(n) { dirty = n; try { if (n) sessionStorage.setItem(DKEY, String(n)); else sessionStorage.removeItem(DKEY); } catch (_) {} }
  /* คำสั่งของเครื่องยนต์ที่ไม่ได้แก้คลังวัสดุ → ไม่ต้องขอของใหม่ */
  var NOT_LIB = { read: 1, projectsList: 1, priceLog: 1, trashList: 1, projectUrl: 1, accGet: 1, projectSave: 1, createProject: 1, projectDelete: 1, uploadImage: 1 };
  function timeout(p, ms) { return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(new Error("timeout")); }, ms); })]); }

  function cfg() { try { return typeof CFG !== "undefined" && CFG ? CFG : {}; } catch (_) { return {}; } }
  /* เปิดหน้าเว็บ: เครื่องยนต์เริ่มอ่านคลังก่อนที่ชั้นล็อกอินจะรู้ผล → จำไว้ในเครื่องว่า "เซิร์ฟเวอร์นี้มีทางเร็ว"
     แล้วลองทางเร็วได้เลยถ้ามีรหัส (เซิร์ฟเวอร์ตรวจสิทธิ์เองทุกครั้ง · ไม่ผ่าน = กลับทางเดิม) */
  var FLAG = "mafc_fast_ok";
  function flag(v) { try { if (v === undefined) return localStorage.getItem(FLAG) === "1"; if (v) localStorage.setItem(FLAG, "1"); else localStorage.removeItem(FLAG); } catch (_) {} return false; }
  function can() {
    if (off || !cfg().token || !cfg().url) return false;
    try {
      var s = window.__mafcAuthState && window.__mafcAuthState(), a = s && s.state === "in" ? s.auth : null;
      if (a) { var yes = !a.legacy && a.x && a.x.indexOf && a.x.indexOf("fastRead") >= 0; if (yes) flag(1); return !!yes; }
    } catch (_) {}
    return flag();
  }
  function isLibRead(url) {
    if (typeof url !== "string" || !cfg().url) return false;
    var parts = url.split("?");
    if (parts[0] !== cfg().url) return false;
    var m = (parts[1] || "").match(/(?:^|&)action=([^&]*)/);
    return !m || decodeURIComponent(m[1]) === "read";
  }

  /* ---------- ที่เก็บในเครื่อง (IndexedDB · ใช้ไม่ได้ก็ไม่เป็นไร) ---------- */
  var dbP = null;
  function idb() {
    if (dbP) return dbP;
    dbP = new Promise(function (res) {
      var t = setTimeout(function () { res(null); }, 3000);
      function done(v) { clearTimeout(t); res(v); }
      try {
        var rq = indexedDB.open(DB, 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore(STORE); };
        rq.onsuccess = function () { done(rq.result); };
        rq.onerror = function () { done(null); };
        rq.onblocked = function () { done(null); };
      } catch (_) { done(null); }
    });
    return dbP;
  }
  function idbGet() {
    return idb().then(function (db) {
      if (!db) return null;
      return new Promise(function (res) {
        try { var r = db.transaction(STORE).objectStore(STORE).get(KEY); r.onsuccess = function () { res(r.result || null); }; r.onerror = function () { res(null); }; }
        catch (_) { res(null); }
      });
    });
  }
  function idbSet(v) {
    return idb().then(function (db) {
      if (!db) return;
      return new Promise(function (res) {
        try { var tx = db.transaction(STORE, "readwrite"); if (v == null) tx.objectStore(STORE)["delete"](KEY); else tx.objectStore(STORE).put(v, KEY); tx.oncomplete = function () { res(); }; tx.onerror = function () { res(); }; }
        catch (_) { res(); }
      });
    });
  }

  /* ---------- คลายบีบอัด (gzip → ข้อความ) ---------- */
  var canGunzip = typeof DecompressionStream === "function" && typeof Response === "function";
  function gunzip(b64) {
    var bin = atob(b64), n = bin.length, u8 = new Uint8Array(n);
    for (var i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
    return new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  }

  function ask(body) {
    return timeout(window.fetch(cfg().url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) })
      .then(function (r) { return r.text(); }).then(function (t) { return JSON.parse(t); }), 60000);
  }
  function validWB(o) { return !!(o && Array.isArray(o.sheets) && o.sheets.length); }

  function fastRead() {
    var ep = epoch;
    return idbGet().then(function (c) {
      var sent = dirty, body = { fn: "fastRead", token: cfg().token, ver: (!sent && c && c.ver) || "" };
      if (sent) body.fresh = 1;
      if (!canGunzip) body.plain = 1;
      return ask(body).then(function (j) {
        if (!j || j.ok !== true || !j.data) { var e = new Error((j && j.error) || "fast"); e.code = j && j.code; e.unknown = !!(j && j.error === "ไม่รู้จักคำสั่ง"); throw e; }
        var d = j.data;
        if (d.off) { var eo = new Error("off"); eo.unknown = true; throw eo; }
        if (sent) setDirty(Math.max(0, dirty - sent));      /* มีการบันทึกใหม่ระหว่างรอ = ยังค้างอยู่ รอบหน้าขอของใหม่อีก */
        flag(1);
        if (d.same && c && c.text) {
          try { var o = JSON.parse(c.text); if (validWB(o)) { stats.same++; return o; } } catch (_) {}
          idbSet(null);                                      /* ของในเครื่องเสีย → ทิ้ง แล้วขอเต็ม */
        }
        if (d.same) return ask({ fn: "fastRead", token: cfg().token, ver: "", plain: canGunzip ? 0 : 1 }).then(function (j2) { return take(j2 && j2.data, ep); });
        return take(d, ep);
      });
    });
  }
  function take(d, ep) {
    if (!d || d.off) throw new Error("fast");
    var p = d.json != null ? Promise.resolve(String(d.json)) : gunzip(String(d.gz || ""));
    return p.then(function (text) {
      var o = JSON.parse(text);
      if (!validWB(o)) throw new Error("fast");
      stats.full++;
      if (ep === epoch && cfg().token) idbSet({ ver: d.ver, text: text, at: Date.now() });   /* ออกจากระบบไปแล้วระหว่างรอ = ไม่เก็บ */
      return o;
    });
  }

  /* ออกจากระบบ / รหัสถูกยกเลิก → ลบสำเนาคลังในเครื่องนี้ (ไม่ทิ้งข้อมูลไว้ให้คนถัดไป) */
  function wipe() { epoch++; flag(0); setDirty(0); stats.wiped = (stats.wiped || 0) + 1; return idbSet(null); }
  function wrapped(url, ms) {
    if (isLibRead(url) && !cfg().token && flag()) wipe();
    if (!isLibRead(url) || !can()) return under(url, ms);
    stats.fast++;
    return fastRead().catch(function (e) {
      if (e && e.code === "AUTH") wipe();
      /* ไม่รู้จักคำสั่ง (ยังไม่ติดตั้ง/ถอดออก) → เลิกลองในรอบนี้ · อย่างอื่น → ลองใหม่ครั้งหน้า */
      if (e && (e.unknown || e.code === "ROLE")) { off = true; flag(0); if (e.code === "ROLE") idbSet(null); }
      stats.fallback++;
      return under(url, ms);
    });
  }
  wrapped.__mafcGuarded = 1;
  wrapped.__mafcFast = 1;
  window.jsonp = wrapped;

  /* ---------- จับ "การเขียน" ของเครื่องยนต์ → ครั้งถัดไปขอของใหม่ ---------- */
  var f0 = window.fetch;
  if (typeof f0 === "function") {
    window.fetch = function (input, init) {
      try {
        var url = typeof input === "string" ? input : ((input && input.url) || "");
        var b = init && typeof init.body === "string" ? init.body : "";
        if (url === cfg().url && b && !/"fn"\s*:/.test(b)) {
          var ma = b.match(/"action"\s*:\s*"([^"]*)"/);
          if (ma && !NOT_LIB[ma[1]]) setDirty(dirty + 1);
        }
      } catch (_) {}
      return f0.apply(this, arguments);
    };
  }

  /* ---------- เปิดหน้าเว็บ: เครื่องยนต์ยิง "อ่านแบบเดิม" (ช้า) ไปก่อนที่ไฟล์นี้จะโหลด
     → ตอบคำขอนั้นแทนด้วยผลจากทางเร็ว (เรียก callback เดิมของเครื่องยนต์เอง — สถานะโหลดของเครื่องยนต์เดินตามปกติ)
     ทางเร็วพลาด = ปล่อยให้คำตอบแบบเดิมที่ยังวิ่งอยู่ทำงานต่อ ---------- */
  function takeOver() {
    try {
      if (!can()) return;
      var tags = document.querySelectorAll("script[src]");
      for (var i = 0; i < tags.length; i++) (function (tag) {
        var src = tag.getAttribute("src") || "";
        if (!isLibRead(src.replace(/([?&])callback=[\w$]+&?/, "$1").replace(/[?&]$/, ""))) return;
        var m = src.match(/[?&]callback=([\w$]+)/), cb = m && m[1], orig = cb && window[cb];
        if (typeof orig !== "function") return;
        var done = false;
        function once(d) { if (done) return; done = true; window[cb] = function () {}; try { orig(d); } catch (_) {} window[cb] = function () {}; }
        window[cb] = once;                                   /* คำตอบแบบเดิมมาก่อน = ใช้เลย */
        stats.takeover = 1; stats.fast++;
        fastRead().then(once, function () { stats.fallback++; });
      })(tags[i]);
    } catch (_) {}
  }
  if (!cfg().token) wipe();                                  /* เปิดหน้าโดยไม่มีรหัส (เช่น เพิ่งออกจากระบบแล้วหน้าโหลดใหม่) = ลบสำเนา */
  else takeOver();
  /* ออกจากระบบในแท็บอื่น → แท็บนี้ลบด้วย */
  window.addEventListener("storage", function (e) {
    try { if (e.key === "mafc_cfg") { var c = JSON.parse(e.newValue || "{}") || {}; if (!c.token) wipe(); } } catch (_) {}
  });

  /* กดออกจากระบบ (รหัสในเครื่องหายไป) → ลบสำเนาทันที ไม่รอการอ่านครั้งถัดไป */
  var hadToken = !!cfg().token;
  setInterval(function () { var t = !!cfg().token; if (hadToken && !t) wipe(); hadToken = t; }, 1500);

  window.__mafcFast = { has: function () { return idbGet().then(function (c) { return !!(c && c.text); }); }, stats: function () { return { fast: stats.fast, same: stats.same, full: stats.full, fallback: stats.fallback, off: off, dirty: dirty, takeover: stats.takeover || 0 }; }, clear: function () { return idbSet(null); } };
})();
