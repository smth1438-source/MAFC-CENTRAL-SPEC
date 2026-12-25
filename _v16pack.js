/* =========================================================================
   MA.FC CENTRAL SPEC — addon p16b : ย่อโครงการก่อนซิงก์  (_v16pack.js)
   ชีตเก็บโครงการได้ช่องละ 50,000 ตัวอักษร โครงการที่มีรายการมาก (เช่น มาจาก IFC) จะเกินแล้วไม่ซิงก์โดยไม่มีใครรู้
   - ไม่เกิน LIMIT: ส่งแบบเดิมทุกอย่าง
   - เกิน: ส่ง {id,name,updatedAt:1,items:[{price}],z:"gzip+base64"} แล้วคลายตอนอ่านกลับ
     ราคาอยู่นอกก้อนที่ย่อ เพื่อให้เซิร์ฟเวอร์ยังตัดราคาตามสิทธิ์ได้ · updatedAt:1 = หน้าเว็บเก่าที่ค้างอยู่ไม่เอาไปทับของจริง
   ========================================================================= */
(function () {
  "use strict";
  if (window.__mafcPack16 || typeof window.apiWrite !== "function" || typeof window.jsonp !== "function") return;
  var LIMIT = 45000, HARD = 49500, MARK = " (รีเฟรชหน้าเว็บก่อนเปิด)", told = {};
  function say(m) { try { toast(m); } catch (_) {} }
  function pipe(u8, S) { return new Response(new Blob([u8]).stream().pipeThrough(S)).arrayBuffer(); }
  function b64(buf) { var u = new Uint8Array(buf), s = ""; for (var i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); }
  async function pack(json) {
    var p = JSON.parse(json), pr = (p.items || []).map(function (i) { return { price: i.price == null ? "" : i.price }; });
    (p.items || []).forEach(function (i) { delete i.price; });
    var z = b64(await pipe(new TextEncoder().encode(JSON.stringify(p)), new CompressionStream("gzip")));
    return JSON.stringify({ id: p.id, name: p.name + MARK, updatedAt: 1, items: pr, z: z });
  }
  async function unpack(o) {
    var s = atob(o.z), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    var p = JSON.parse(new TextDecoder().decode(await pipe(u, new DecompressionStream("gzip"))));
    if (!p || p.id !== o.id || !Array.isArray(p.items)) throw new Error("รูปแบบไม่ตรง");
    p.items.forEach(function (it, i) { var q = (o.items || [])[i]; it.price = q && q.price != null ? q.price : ""; }); return p;
  }
  var w0 = window.apiWrite;
  window.apiWrite = async function (a) {
    if (a && a.action === "projectSave" && String(a.json || "").length > LIMIT) {
      var j = a.json; try { if (typeof CompressionStream === "function") j = await pack(a.json); } catch (_) {}
      if (j.length > HARD) { if (!told[a.id]) { told[a.id] = 1; say("โครงการนี้ใหญ่เกินกว่าจะซิงก์ขึ้นคลาวด์ ข้อมูลยังอยู่ในเครื่องนี้เท่านั้น"); } throw new Error("โครงการใหญ่เกินซิงก์"); }
      a = Object.assign({}, a, { json: j });
    }
    return w0.call(this, a);
  };
  var j0 = window.jsonp;
  var j1 = function (url) {
    var r = j0.apply(this, arguments); if (typeof url !== "string" || !/[?&]action=projectsList\b/.test(url)) return r;
    return Promise.resolve(r).then(async function (d) {
      if (!d || !Array.isArray(d.projects)) return d; var out = [], bad = 0;
      for (var i = 0; i < d.projects.length; i++) { var o = d.projects[i]; if (!o || !o.z) { out.push(o); continue; } try { out.push(await unpack(o)); } catch (_) { bad++; } }
      if (bad) say("เปิดโครงการใหญ่ " + bad + " โครงการไม่ได้ ลองอัปเดตเบราว์เซอร์"); d.projects = out; return d;
    });
  };
  for (var k in j0) j1[k] = j0[k];
  window.jsonp = j1; window.__mafcPack16 = { pack: pack, unpack: unpack, LIMIT: LIMIT };
  /* การดึงรอบแรกอาจเกิดก่อนไฟล์นี้โหลด → ดึงซ้ำหนึ่งครั้งด้วยตัวที่คลายได้ */
  try { if (typeof MODE !== "undefined" && MODE === "apps") window.projPull().then(function () { try { if (!document.getElementById("proj").classList.contains("hidden") && !viewPid) window.renderProjects(); } catch (_) {} }); } catch (_) {}
})();
