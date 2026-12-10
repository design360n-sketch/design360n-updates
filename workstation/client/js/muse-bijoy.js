/* Design360n Workstation — Muse AI chat + Bangla Bijoy converter (v17.7.29).
   Muse backend: free Design360n cloud AI (worker aiChat/aiGenerate, no key).
   Bijoy: BijoyConverter from js/bijoy.js (Unicode <-> ANSI/SutonnyMJ). */
(function () {
  "use strict";
  function $(id) { return document.getElementById(id); }
  var cs = null;
  try { cs = new CSInterface(); } catch (e) {}
  function escJSX(s) {
    return String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/'/g, "\\'")
      .replace(/\r\n/g, "\\r").replace(/\n/g, "\\r").replace(/\r/g, "\\r");
  }
  function copyText(txt, statusEl, label) {
    if (!txt) { if (statusEl) statusEl.textContent = "Age text likhe convert/reply nin."; return; }
    var ta = document.createElement("textarea"); ta.value = txt;
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); if (statusEl) statusEl.textContent = label + " copy hoyeche ✓"; }
    catch (e) { if (statusEl) statusEl.textContent = "Copy hoyni — select kore Ctrl+C korun."; }
    document.body.removeChild(ta);
  }
  function addTextToDoc(txt, fontName, statusEl) {
    if (!txt) { if (statusEl) statusEl.textContent = "Age text ready korun."; return; }
    if (!cs) { if (statusEl) statusEl.textContent = "Illustrator connection nai."; return; }
    cs.evalScript("dmAddMuseTextAI('" + escJSX(txt) + "','" + escJSX(fontName || "") + "')", function (res) {
      if (statusEl) statusEl.textContent = String(res || "Text bosano hoyeche ✓");
    });
  }

  /* ---- Muse AI chat ---- */
  var history = [], lastReply = "", quickType = "";
  var hints = {
    caption: "Topic likhun — jemon: Eid offer restaurant caption",
    expand: "Image-er prompt likhun — expand prompt baniye dibo",
    poster: "Poster-er topic likhun — headline + text sajiye dibo",
    bio: "Kar bio? Name + kaj likhun"
  };
  function addMsg(text, who) {
    var box = $("wsMuseMsgs"); if (!box) return null;
    var d = document.createElement("div");
    d.textContent = text;
    d.style.cssText = "padding:8px 10px;border-radius:10px;font-size:12.5px;max-width:92%;white-space:pre-wrap;" +
      (who === "me" ? "align-self:flex-end;background:#0e5c46;color:#eafff5;"
        : who === "err" ? "align-self:flex-start;background:#5c1a1a;color:#ffe8e8;"
        : "align-self:flex-start;background:#12233a;color:#e8f6f0;");
    box.appendChild(d); box.scrollTop = box.scrollHeight;
    return d;
  }
  function musePost(payload, cb) {
    fetch("https://design360n-api.design360n.workers.dev/", {
      method: "POST", headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(payload)
    }).then(function (r) { return r.json(); })
      .then(function (d) { cb(d); })
      .catch(function () { cb(null); });
  }
  var qs = document.querySelectorAll(".muse-q");
  for (var i = 0; i < qs.length; i++) qs[i].addEventListener("click", function () {
    var type = this.getAttribute("data-muse-type");
    quickType = (quickType === type) ? "" : type;
    for (var k = 0; k < qs.length; k++)
      qs[k].style.outline = qs[k].getAttribute("data-muse-type") === quickType ? "2px solid #2ED3A3" : "";
    if ($("wsMuseInput")) {
      $("wsMuseInput").placeholder = quickType ? hints[quickType] : "Likhen…";
      $("wsMuseInput").focus();
    }
    if ($("wsMuseStatus")) $("wsMuseStatus").textContent =
      quickType ? "Quick mode: " + quickType + " — topic likhe Send korun." : "Chat mode.";
  });
  function museSend() {
    var inp = $("wsMuseInput"); if (!inp) return;
    var text = (inp.value || "").trim(); if (!text) return;
    addMsg(text, "me"); inp.value = "";
    if ($("wsMuseSend")) $("wsMuseSend").disabled = true;
    var wait = addMsg("Muse likhche…", "ai");
    function done(d) {
      if ($("wsMuseSend")) $("wsMuseSend").disabled = false;
      if (!d || !d.ok || !d.text) {
        if (wait) { wait.textContent = "Muse AI reply asheni — internet check kore abar try korun."; }
        if ($("wsMuseStatus")) $("wsMuseStatus").textContent = "Reply asheni, abar try korun.";
        return;
      }
      if (wait) wait.textContent = d.text;
      lastReply = d.text;
      history.push({ role: "user", content: text }, { role: "assistant", content: d.text });
      if (history.length > 10) history = history.slice(-10);
      var box = $("wsMuseMsgs"); if (box) box.scrollTop = box.scrollHeight;
      if ($("wsMuseStatus")) $("wsMuseStatus").textContent = "Muse AI reply ready ✓";
    }
    if (quickType) musePost({ action: "aiGenerate", type: quickType, language: "auto", topic: text }, done);
    else musePost({ action: "aiChat", messages: history.concat([{ role: "user", content: text }]) }, done);
  }
  if ($("wsMuseSend")) $("wsMuseSend").addEventListener("click", museSend);
  if ($("wsMuseInput")) $("wsMuseInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); museSend(); }
  });
  if ($("wsMuseClear")) $("wsMuseClear").addEventListener("click", function () {
    history = []; lastReply = "";
    if ($("wsMuseMsgs")) $("wsMuseMsgs").innerHTML = "";
    addMsg("Notun chat shuru — ki likhte chan?", "ai");
  });
  if ($("wsMuseCopy")) $("wsMuseCopy").addEventListener("click", function () {
    copyText(lastReply, $("wsMuseStatus"), "Reply");
  });
  if ($("wsMuseToText")) $("wsMuseToText").addEventListener("click", function () {
    addTextToDoc(lastReply, "", $("wsMuseStatus"));
  });


  /* ---- Muse Image generate + Expand (free cloud AI, various ratios) ---- */
  function nodeReq(name) {
    try {
      var r = (typeof window.cep_node !== "undefined" && window.cep_node.require)
        ? window.cep_node.require : (typeof require !== "undefined" ? require : null);
      return r ? r(name) : null;
    } catch (e) { return null; }
  }
  function writeTempImage(b64, name) {
    var fs = nodeReq("fs"), os = nodeReq("os"), path = nodeReq("path");
    if (!fs || !os || !path) return null;
    var out = path.join(os.tmpdir(), name);
    fs.writeFileSync(out, Buffer.from(b64, "base64"));
    return out;
  }
  function placeMuseImage(b64, name, statusEl) {
    var out = writeTempImage(b64, "design360n_muse_image.png");
    if (!out) { if (statusEl) statusEl.textContent = "Error: CEP Node fs unavailable."; return; }
    if (!cs) { if (statusEl) statusEl.textContent = "Illustrator connection nai."; return; }
    cs.evalScript("dmPlaceMuseImage('" + escJSX(out) + "','" + escJSX(name) + "')", function (res) {
      if (statusEl) statusEl.textContent = String(res || "Image bosano hoyeche ✓");
    });
  }
  if ($("wsMuseImgGen")) $("wsMuseImgGen").addEventListener("click", function () {
    var prompt = ($("wsMuseImgPrompt").value || "").trim();
    var st = $("wsMuseImgStatus");
    if (!prompt) { if (st) st.textContent = "Age image prompt likhun."; return; }
    var ratio = $("wsMuseImgRatio").value, btn = $("wsMuseImgGen");
    btn.disabled = true;
    if (st) st.textContent = "Muse image generate korche (" + ratio + ")… 15-45 sec lagte pare";
    musePost({ action: "aiImage", prompt: prompt, ratio: ratio }, function (d) {
      btn.disabled = false;
      if (!d || !d.ok || !d.image) {
        if (st) st.textContent = "⚠ Image generate hoyni: " + ((d && d.error) || "AI busy") + " — abar try korun.";
        return;
      }
      placeMuseImage(d.image, "Muse AI Image " + ratio, st);
    });
  });
  if ($("wsMuseExpRun")) $("wsMuseExpRun").addEventListener("click", function () {
    var st = $("wsMuseExpStatus"), btn = $("wsMuseExpRun");
    var ratio = $("wsMuseExpRatio").value;
    var rp = ratio.split(":"), target = parseFloat(rp[0]) / parseFloat(rp[1]);
    var prompt = ($("wsMuseExpPrompt").value || "").trim();
    if (!cs) { if (st) st.textContent = "Illustrator connection nai."; return; }
    btn.disabled = true;
    function fail(msg) { btn.disabled = false; if (st) st.textContent = msg; }
    if (st) st.textContent = "Selected image export korchi…";
    cs.evalScript("dmExportMuseSource()", function (res) {
      var s = String(res || "");
      if (s.indexOf("PATH:") !== 0) { fail(s || "Error: Image export hoyni. Document khola ache to?"); return; }
      var inPath = s.substring(5).split("|")[0].trim();
      var fs = nodeReq("fs");
      if (!fs) { fail("Error: CEP Node fs unavailable."); return; }
      var img = new Image();
      img.onload = function () {
        try {
          var sw = img.naturalWidth, sh = img.naturalHeight;
          var cur = sw / sh;
          if (Math.abs(cur - target) < 0.01) { fail("Image already " + ratio + " ratio-te ache — onno ratio select korun."); return; }
          var finalW, finalH;
          if (target > cur) { finalH = sh; finalW = Math.round(sh * target); }
          else { finalW = sw; finalH = Math.round(sw / target); }
          var inScale = Math.min(1, 1280 / Math.max(finalW, finalH));
          var tw = Math.max(256, Math.round(finalW * inScale / 8) * 8);
          var th = Math.max(256, Math.round(finalH * inScale / 8) * 8);
          var kx = tw / finalW, ky = th / finalH;
          var dw = Math.round(sw * kx), dh = Math.round(sh * ky);
          var pl = Math.round((tw - dw) / 2), pt = Math.round((th - dh) / 2);
          var c = document.createElement("canvas"); c.width = tw; c.height = th;
          var ctx = c.getContext("2d"); ctx.imageSmoothingQuality = "high";
          ctx.save(); ctx.translate(pl + dw, pt); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, dw, dh); ctx.restore();
          ctx.save(); ctx.translate(pl - dw, pt); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0, dw, dh); ctx.restore();
          ctx.save(); ctx.translate(pl, pt + dh); ctx.scale(1, -1); ctx.drawImage(img, 0, 0, dw, dh); ctx.restore();
          ctx.save(); ctx.translate(pl, pt - dh); ctx.scale(1, -1); ctx.drawImage(img, 0, 0, dw, dh); ctx.restore();
          ctx.drawImage(img, 0, 0, dw, dh);
          var mc = document.createElement("canvas"); mc.width = tw; mc.height = th;
          var mctx = mc.getContext("2d");
          mctx.fillStyle = "#ffffff"; mctx.fillRect(0, 0, tw, th);
          mctx.fillStyle = "#000000";
          mctx.fillRect(pl + 8, pt + 8, Math.max(1, dw - 16), Math.max(1, dh - 16));
          var refScale = Math.min(1, 512 / Math.max(tw, th));
          var rc = document.createElement("canvas");
          rc.width = Math.round(tw * refScale); rc.height = Math.round(th * refScale);
          rc.getContext("2d").drawImage(c, 0, 0, rc.width, rc.height);
          var outW = Math.min(1920, Math.max(1024, finalW)), outH = Math.round(outW / target / 8) * 8;
          if (outH > 1920) { outH = 1920; outW = Math.round(outH * target / 8) * 8; }
          if (st) st.textContent = "Muse expand korche (" + ratio + ")… 15-45 sec lagte pare";
          musePost({ action: "aiExpand",
            image: c.toDataURL("image/jpeg", 0.95).split(",")[1],
            refImage: rc.toDataURL("image/jpeg", 0.92).split(",")[1],
            mask: mc.toDataURL("image/png").split(",")[1],
            prompt: prompt, width: tw, height: th, outWidth: outW, outHeight: outH
          }, function (d) {
            btn.disabled = false;
            if (!d || !d.ok || !d.image) {
              if (st) st.textContent = "⚠ Expand hoyni: " + ((d && d.error) || "AI busy") + " — abar try korun.";
              return;
            }
            var ai = new Image();
            ai.onload = function () {
              try {
                var comp = document.createElement("canvas");
                comp.width = ai.naturalWidth; comp.height = ai.naturalHeight;
                var cx = comp.getContext("2d"); cx.imageSmoothingQuality = "high";
                cx.drawImage(ai, 0, 0);
                /* original back on top, unchanged, centred */
                var sx = comp.width / tw, sy = comp.height / th;
                cx.drawImage(img, pl * sx, pt * sy, dw * sx, dh * sy);
                placeMuseImage(comp.toDataURL("image/png").split(",")[1],
                  "Muse AI Expand " + ratio, st);
              } catch (eC) { if (st) st.textContent = "Error: Result sajate problem — " + eC.message; }
            };
            ai.onerror = function () { if (st) st.textContent = "⚠ AI result load hoyni — abar try korun."; };
            ai.src = "data:" + (d.mimeType || "image/png") + ";base64," + d.image;
          });
        } catch (e) { fail("Error: " + e.message); }
      };
      img.onerror = function () { fail("Error: Exported image load hoyni."); };
      try { img.src = "data:image/png;base64," + fs.readFileSync(inPath).toString("base64"); }
      catch (eRd) { fail("Error: Exported image pora jayni — " + eRd.message); }
    });
  });

  /* ---- Bangla Bijoy converter ---- */
  function convReady() {
    if (typeof BijoyConverter === "undefined") {
      if ($("wsBijoyStatus")) $("wsBijoyStatus").textContent = "Converter load hoyni — panel reload korun.";
      return false;
    }
    return true;
  }
  if ($("wsBijoyToAnsi")) $("wsBijoyToAnsi").addEventListener("click", function () {
    if (!convReady()) return;
    $("wsBijoyAnsi").value = BijoyConverter.unicodeToBijoy($("wsBijoyUni").value);
    if ($("wsBijoyStatus")) $("wsBijoyStatus").textContent = "Bijoy ANSI ready ✓ SutonnyMJ font-e paste korun.";
  });
  if ($("wsBijoyToUni")) $("wsBijoyToUni").addEventListener("click", function () {
    if (!convReady()) return;
    $("wsBijoyUni").value = BijoyConverter.bijoyToUnicode($("wsBijoyAnsi").value);
    if ($("wsBijoyStatus")) $("wsBijoyStatus").textContent = "Unicode ready ✓";
  });
  if ($("wsBijoyUni")) $("wsBijoyUni").addEventListener("input", function () {
    if (typeof BijoyConverter !== "undefined") $("wsBijoyAnsi").value = BijoyConverter.unicodeToBijoy(this.value);
  });
  if ($("wsBijoySwap")) $("wsBijoySwap").addEventListener("click", function () {
    var t = $("wsBijoyUni").value; $("wsBijoyUni").value = $("wsBijoyAnsi").value; $("wsBijoyAnsi").value = t;
  });
  if ($("wsBijoyCopy")) $("wsBijoyCopy").addEventListener("click", function () {
    copyText($("wsBijoyAnsi").value, $("wsBijoyStatus"), "ANSI");
  });
  if ($("wsBijoyCopyUni")) $("wsBijoyCopyUni").addEventListener("click", function () {
    copyText($("wsBijoyUni").value, $("wsBijoyStatus"), "Unicode");
  });
  if ($("wsBijoyToText")) $("wsBijoyToText").addEventListener("click", function () {
    addTextToDoc($("wsBijoyAnsi").value, "SutonnyMJ", $("wsBijoyStatus"));
  });
  /* home Bijoy card scrolls to converter */
  var bijoyCards = document.querySelectorAll('[data-goto-bijoy="1"]');
  for (var b = 0; b < bijoyCards.length; b++) bijoyCards[b].addEventListener("click", function () {
    setTimeout(function () {
      var c = $("wsBijoyCard"); if (c) c.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  });
})();
