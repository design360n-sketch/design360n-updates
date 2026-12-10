/* Design360n Workstation — Muse AI chat + Bangla Bijoy converter (v17.7.32).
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

  /* ---- Muse engine routing (17.7.41): Muse key / Free Bridge / Free AI ---- */
  function museEngine() {
    var v = "";
    try { v = localStorage.getItem("design360n_muse_engine") || ""; } catch (e) {}
    if (!v) { var el = $("wsMuseEngine"); v = el ? el.value : "bridge"; }
    return v || "bridge";
  }
  function syncMuseEngineSelectors(v) {
    var sels = document.querySelectorAll(".ws-muse-engine-sel");
    for (var i = 0; i < sels.length; i++) sels[i].value = v;
  }
  function museApiKey() {
    var el = $("wsMuseApiKey"), v = el ? (el.value || "").trim() : "";
    if (!v) { try { v = (localStorage.getItem("design360n_muse_key") || "").trim(); } catch (e) {} }
    return v;
  }
  function engineNote(d) {
    if (!d) return "";
    if (d.engine === "muse") return "Muse diye hoyeche ✓";
    if (d.engine === "muse-bridge") return "Muse (Free Bridge) diye hoyeche ✓";
    return "Free AI diye hoyeche" + (d.warning ? " — " + d.warning : "");
  }
  function museLicenseRec() {
    try { return JSON.parse(localStorage.getItem("design360n_workstation_license") || "null") || {}; }
    catch (e) { return {}; }
  }
  function museDirectImage(opts, cb) {
    var key = museApiKey();
    if (!key) { cb({ ok: false, code: "no_key", error: "Muse API key nai — Muse section-e key bosan, ba Free Bridge/Free AI select korun." }); return; }
    var body = { model: "muse-image-1.0", prompt: opts.instruction || opts.prompt,
      size: (opts.width || 1024) + "x" + (opts.height || 1024),
      n: opts.variations || 1, response_format: "b64_json", output_format: "png",
      reasoning_strength: "high",
      tool_enablement: { enable_image_search: false, enable_web_search: false, enable_shell: false } };
    var url = "https://api.meta.ai/v1/images/generations";
    if (opts.image) { url = "https://api.meta.ai/v1/images/edits";
      body.images = [{ image_url: "data:image/jpeg;base64," + opts.image }]; }
    fetch(url, { method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
      body: JSON.stringify(body) })
    .then(function (r) { return r.json().then(function (d) { return { status: r.status, d: d }; }); })
    .then(function (out) {
      var imgs = ((out.d && out.d.data) || []).map(function (x) { return x.b64_json; }).filter(Boolean);
      if (imgs.length) { cb({ ok: true, images: imgs, image: imgs[0], engine: "muse" }); return; }
      var msg = String((out.d && out.d.error && (out.d.error.code || out.d.error.message)) || ("HTTP " + out.status));
      var billing = out.status === 402 || /billing|payment|credit/i.test(msg);
      cb({ ok: false, code: billing ? "muse_billing" : "muse_error",
        error: billing ? "Muse API billing/payment method bondho ache (dev.meta.ai billing-e payment method lagbe, $0.01/image)." : ("Muse API error: " + msg) });
    })
    .catch(function (err) { cb({ ok: false, code: "network", error: "Muse API network error: " + err.message }); });
  }
  function museBridgeImage(opts, cb) {
    var rec = museLicenseRec();
    musePost({ action: "museJobCreate", key: rec.key || "", device: rec.device || "",
      product: "workstation", kind: opts.kind, prompt: opts.prompt || "",
      instruction: opts.instruction || opts.prompt || "", image: opts.image || "",
      mask: opts.mask || "", width: opts.width, height: opts.height,
      ratio: opts.ratio || "", variations: opts.variations || 1 }, function (d) {
      if (!d || !d.ok || !d.jobId) { cb({ ok: false, code: (d && d.code) || "bridge_error",
        error: (d && d.error) || "Muse Bridge job pathano jayni." }); return; }
      if (opts.onStatus) opts.onStatus("Muse-er kache pathano hoyeche (Free Bridge) — wait korun…");
      var tries = 0;
      (function poll() {
        if (++tries > 240) { cb({ ok: false, code: "bridge_timeout",
          error: "Muse Bridge-e somoy beshi lagche — kichukkhon pore abar try korun ba Free AI use korun." }); return; }
        setTimeout(function () {
          musePost({ action: "museJobStatus", jobId: d.jobId }, function (st) {
            if (st && st.ok && st.status === "done" && st.images && st.images.length) {
              cb({ ok: true, images: st.images, image: st.images[0], engine: "muse-bridge" }); return;
            }
            if (st && st.ok && st.status === "failed") {
              cb({ ok: false, code: "bridge_failed", error: "Muse Bridge job fail: " + (st.error || "") }); return;
            }
            poll();
          });
        }, 3000);
      })();
    });
  }
  function museWorkerImage(opts, cb) {
    var action = opts.kind === "expand" ? "aiExpand"
      : opts.kind === "upscale" ? "aiUpscale" : "aiImage";
    var payload = { action: action, source: "panel" };
    if (action === "aiExpand") {
      payload.image = opts.image; payload.refImage = opts.image; payload.mask = opts.mask;
      payload.prompt = opts.prompt; payload.width = opts.width; payload.height = opts.height;
      payload.outWidth = opts.width; payload.outHeight = opts.height;
    } else if (action === "aiUpscale") {
      payload.image = opts.image; payload.width = opts.width; payload.height = opts.height;
    } else { payload.prompt = opts.prompt; payload.ratio = opts.ratio || "1:1"; }
    var n = opts.variations || 1, imgs = [], last = null;
    (function next() {
      musePost(payload, function (d) {
        last = d;
        if (d && d.ok && d.image) imgs.push(d.image);
        if (imgs.length < n && d && d.ok) { next(); return; }
        if (imgs.length) cb({ ok: true, images: imgs, image: imgs[0],
          engine: last.engine || "free", warning: last.warning || "" });
        else cb({ ok: false, code: (last && last.code) || "ai_busy",
          error: (last && last.error) || "AI busy — abar try korun." });
      });
    })();
  }
  function museImageRoute(opts, cb) {
    var eng = museEngine();
    if (eng === "free") { museWorkerImage(opts, cb); return; }
    var primary = eng === "muse-key" ? museDirectImage : museBridgeImage;
    primary(opts, function (d) {
      if (d && d.ok) { cb(d); return; }
      /* v2.99: NO silent Free-AI fallback — Noyon Muse select kore
         Free AI result peye confused hoyechilen (white strips).
         Honest error; Free AI chaile nije select korben. */
      cb({ ok: false, code: (d && d.code) || "engine_error",
        error: ((d && d.error) || "Muse engine-e hoyni.") +
          " Free AI diye korte chaile engine-e Free AI select kore abar try korun." });
    });
  }
  function museVariations() {
    var el = $("wsMuseVariations");
    return el && el.checked ? 2 : 1;
  }
  /* engine/key wiring */
  (function () {
    var ki = $("wsMuseApiKey"), es = $("wsMuseEngine");
    if (ki) {
      try { ki.value = localStorage.getItem("design360n_muse_key") || ""; } catch (e) {}
      ki.addEventListener("input", function () {
        try { localStorage.setItem("design360n_muse_key", ki.value.trim()); } catch (e) {}
      });
    }
    var savedEng = "bridge";
    try { savedEng = localStorage.getItem("design360n_muse_engine") || "bridge"; } catch (e) {}
    syncMuseEngineSelectors(savedEng);
    var engSels = document.querySelectorAll(".ws-muse-engine-sel");
    for (var ei = 0; ei < engSels.length; ei++) (function (sel) {
      sel.addEventListener("change", function () {
        try { localStorage.setItem("design360n_muse_engine", sel.value); } catch (e) {}
        syncMuseEngineSelectors(sel.value);
      });
    })(engSels[ei]);
    if ($("wsGetMuseKey")) $("wsGetMuseKey").addEventListener("click", function () {
      if (cs) cs.openURLInDefaultBrowser("https://dev.meta.ai/docs/overview");
      if ($("wsMuseStatus")) $("wsMuseStatus").textContent =
        "dev.meta.ai khulechi — key baniye paste korun. Muse API free na ($0.01/image, payment method lagbe); free chaile Free Bridge.";
    });
  })();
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
    if (quickType) musePost({ action: "aiGenerate", source: "panel", type: quickType, language: "auto", topic: text }, done);
    else musePost({ action: "aiChat", source: "panel", messages: history.concat([{ role: "user", content: text }]) }, done);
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
  /* v17.7.46: bridge results are WEBP bytes — .png name-e likhle
     Illustrator place fail hoto (generate/upscale "hoina").
     Sniff mime + true PNG convert kore place. */
  function museMime(b64) {
    var h = String(b64 || "").slice(0, 16);
    if (h.indexOf("UklGR") === 0) return "image/webp";
    if (h.indexOf("/9j/") === 0) return "image/jpeg";
    return "image/png";
  }
  function museResultPngB64(b64, cb) {
    var img = new Image();
    img.onload = function () {
      try {
        var c = document.createElement("canvas");
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        c.getContext("2d").drawImage(img, 0, 0);
        cb(c.toDataURL("image/png").split(",")[1]);
      } catch (e) { cb(null); }
    };
    img.onerror = function () { cb(null); };
    img.src = "data:" + museMime(b64) + ";base64," + b64;
  }
  function expandExact() {
    try { return localStorage.getItem("design360n_expand_exact") !== "0"; }
    catch (e) { return true; }
  }
  (function () {
    var box = $("wsExpandExact");
    if (!box) return;
    box.checked = expandExact();
    box.addEventListener("change", function () {
      try { localStorage.setItem("design360n_expand_exact", box.checked ? "1" : "0"); } catch (e) {}
    });
  })();
  function placeMuseImage(b64, name, statusEl, logFn) {
    museResultPngB64(b64, function (pngB64) {
      if (!pngB64) { if (statusEl) statusEl.textContent = "⚠ Image result load hoyni — abar try korun."; return; }
      var out = writeTempImage(pngB64, "design360n_muse_image.png");
      if (!out) { if (statusEl) statusEl.textContent = "Error: CEP Node fs unavailable."; return; }
      if (!cs) { if (statusEl) statusEl.textContent = "Illustrator connection nai."; return; }
      if (logFn) logFn("Result artboard-e bosacchi…");
      cs.evalScript("dmPlaceMuseImage('" + escJSX(out) + "','" + escJSX(name) + "')", function (res) {
        var msg = String(res || "Image bosano hoyeche ✓");
        if (logFn) logFn(msg); else if (statusEl) statusEl.textContent = msg;
      });
    });
  }
  /* v17.7.37: expandPrompt + expandBlankCheck were CALLED below but never
     defined in WS (ReferenceError on expand) — added, mirroring PS.
     Prompt = v2.94 connected/no-invented-furniture wording (298 chars,
     worker slices userPrompt to 300; tested live expand-debug6). */
  var EXPAND_DEFAULT_PROMPT = "Outpaint blank area as empty surface seamlessly connected: plain floor/ceiling/wall/carpet, same perspective/material/light/colours, no seam/cracks/patterns. Foreground empty: NO new chairs/tables/furniture/objects/people, no duplicated/warped furniture. Edge flowers/lights continue. Product same.";

  /* v17.7.38 BIG-PIXEL expand (same as PS v2.95): adaptive canvas
     max-dim 1280/1536/1920 by source size, dims multiple of 16
     (flux snaps output to 16; exact-size return = no join shift).
     Live-tested expand-debug7. */
  function expandMaxDim(docMax) {
    if (docMax > 2400) return 1536; // bridge speed cap
    if (docMax > 1100) return 1536;
    return 1280;
  }
  function expandPrompt(userPrompt) {
    var u = (userPrompt || "").trim();
    var p = EXPAND_DEFAULT_PROMPT + (u ? " " + u : "");
    return p.slice(0, 300);
  }
  function expandBlankCheck(ai, tw, th, dw, dh, pl, pt, maskData) {
    try {
      var c = document.createElement("canvas"); c.width = tw; c.height = th;
      var cx = c.getContext("2d"); cx.drawImage(ai, 0, 0, tw, th);
      var d = cx.getImageData(0, 0, tw, th).data;
      var rowN = [], rowB = [], colN = [], colB = [], x, y, i;
      for (y = 0; y < th; y++) { rowN.push(0); rowB.push(0); }
      for (x = 0; x < tw; x++) { colN.push(0); colB.push(0); }
      var n = 0, blank = 0;
      for (y = 0; y < th; y += 2) for (x = 0; x < tw; x += 2) {
        i = (y * tw + x) * 4;
        var filled = maskData ? (maskData[i] > 128)
          : !(x >= pl && x < pl + dw && y >= pt && y < pt + dh);
        if (!filled) continue;
        n++; rowN[y]++; colN[x]++;
        if (d[i] >= 246 && d[i + 1] >= 246 && d[i + 2] >= 246) {
          blank++; rowB[y]++; colB[x]++;
        }
      }
      function maxBand(counts, blanks, minRun) {
        var run = 0, best = 0, k;
        for (k = 0; k < counts.length; k++) {
          if (counts[k] >= 8 && blanks[k] / counts[k] >= 0.85) { run += 2; if (run > best) best = run; }
          else run = 0;
        }
        return best >= minRun ? best : 0;
      }
      var frac = n ? blank / n : 0;
      var band = Math.max(maxBand(rowN, rowB, Math.max(10, th * 0.02)),
                          maxBand(colN, colB, Math.max(10, tw * 0.02)));
      /* v2.99: full-result edge strip scan — white border strip at any
         edge (even inside "original" rect) = blank, retry/error. */
      function edgeStrip(vertical, fromStart) {
        var lim = vertical ? tw : th, run2 = 0;
        for (var k = 0; k < lim * 0.25; k++) {
          var idx = fromStart ? k : lim - 1 - k, nn = 0, bb = 0;
          var lim2 = vertical ? th : tw;
          for (var m = 0; m < lim2; m += 2) {
            var ii = vertical ? (m * tw + idx) * 4 : (idx * tw + m) * 4;
            nn++; if (d[ii] >= 244 && d[ii+1] >= 244 && d[ii+2] >= 244) bb++;
          }
          if (nn && bb / nn >= 0.97) run2++; else break;
        }
        return run2;
      }
      var strip = Math.max(edgeStrip(true, true), edgeStrip(true, false),
                           edgeStrip(false, true), edgeStrip(false, false));
      var stripBad = strip > Math.max(6, Math.min(tw, th) * 0.015);
      return { blank: frac > 0.4 || band > 0 || stripBad, frac: frac, band: band, strip: strip };
    } catch (e) { return { blank: false, frac: 0, band: 0 }; }
  }
  /* Expand geometry (v17.7.32): original keeps its full size, only the
     added area is AI. rect = selection bounds in pt [x0,yTop,x1,yBot]
     (Illustrator y-up). Returns pixel canvas geometry + expanded pt rect
     the result must exactly cover when placed. */
  function museExpandGeometry(sw, sh, target, rect) {
    /* SEAM FIX geometry: canvas max-dim adaptive 1280/1536/1920
       (v17.7.38 big pixels) at exact target ratio,
       original fills one axis EXACTLY (pad only on the other axis — old
       rounding left thin pad strips on both axes, so the feather cut a
       seam across untouched edges). Heightening puts 65% of pad on top
       (ceiling/flowers invent cleanly; foreground floor is the hard
       part, so give it less area). Output size == canvas size, and the
       full canvas is the flux reference (old 512px ref + >=1024 output
       made flux regenerate a shifted scene -> seam/ghost duplicates). */
    var tw, th, MD = expandMaxDim(Math.max(sw, sh));
    if (target >= 1) { tw = MD; th = Math.max(256, Math.round(MD / target / 16) * 16); }
    else { th = MD; tw = Math.max(256, Math.round(MD * target / 16) * 16); }
    var dw, dh, pl = 0, pt = 0;
    if (target > sw / sh) { dh = th; dw = Math.round(sw * th / sh); pl = Math.round((tw - dw) / 2); }
    else { dw = tw; dh = Math.round(sh * tw / sw); pt = Math.round((th - dh) * 0.65); }
    var place = null;
    if (rect && rect.length === 4 && rect[2] > rect[0] && rect[1] > rect[3]) {
      var rw = rect[2] - rect[0], rh = rect[1] - rect[3], pw, ph;
      if (target > rw / rh) { ph = rh; pw = rh * target; }
      else { pw = rw; ph = rw / target; }
      /* frame positioned so the original sits at (pl/tw, pt/th) inside it */
      place = { left: rect[0] - pw * pl / tw,
                top: rect[1] + ph * pt / th, width: pw, height: ph };
    }
    return { tw: tw, th: th, dw: dw, dh: dh, pl: pl, pt: pt,
             outW: tw, outH: th, place: place };
  }



  /* Expand composite v3.00 SEAM FIX (verified expand-debug10 on Noyon's
     14:23 bridge job): raw Muse result was seamless full-frame, but the
     old composite drew the seam — (1) AI scene shifted ~20px vs original
     (geometry/tone redraw), (2) 2px white JPEG fringe inside the original
     rect edge was kept exact = white seam line, (3) guard+feather blended
     edge-extended colour = vertical streak band.
     Fix: (a) alignment search (SAD on original interior, shift AI to
     match original geometry), (b) hole inset ~3px on pad sides so fringe
     is covered by AI, original interior stays pixel-exact, (c) per-row /
     per-column boundary tone offset (smoothed diff original-edge minus
     AI-edge, clamped, exp decay ~120px into fill only) — fill meets the
     original edge colour exactly at the join and relaxes to AI tone
     away from it. No edge-extend streak, no AI over product/text. */

  /* v3.02 WHOLE-AI expand (A/B verified expand-debug12): Muse bridge
     result alone is seamless; original-paste composite drew seam/ghost
     chairs (AI redraws scene slightly shifted). Ratio expand now places
     AI result WHOLE as new layer; original layer untouched below for
     compare. Trade-off: product/text may be redrawn slightly. */
  function expandWholeCanvas(ai, tw, th) {
    var comp = document.createElement("canvas"); comp.width = tw; comp.height = th;
    var cx = comp.getContext("2d"); cx.imageSmoothingQuality = "high";
    cx.drawImage(ai, 0, 0, tw, th);
    return comp;
  }

  function expandCompositeCanvas(ai, srcImg, tw, th, dw, dh, pl, pt, holeOnly, holeRects) {
    var comp = document.createElement("canvas"); comp.width = tw; comp.height = th;
    var cx = comp.getContext("2d"); cx.imageSmoothingQuality = "high";
    cx.drawImage(ai, 0, 0, tw, th);
    var oc = document.createElement("canvas"); oc.width = dw; oc.height = dh;
    oc.getContext("2d").drawImage(srcImg, 0, 0, dw, dh);
    try {
      var A = cx.getImageData(0, 0, tw, th);
      var O = oc.getContext("2d").getImageData(0, 0, dw, dh);
      var a = A.data, o = O.data;
      var sc = Math.max(tw, th) / 1024;
      var x, y, i, c;
      /* --- (a) alignment: search AI shift vs original interior --- */
      var er = Math.round(30 * sc), step = 4;
      var maxDx = Math.round(48 * sc), maxDy = Math.round(32 * sc);
      function grayA(xx, yy) { var j = (yy * tw + xx) * 4;
        return (a[j] + a[j + 1] + a[j + 2]) / 3; }
      function grayO(xx, yy) { var j = (yy * dw + xx) * 4;
        return (o[j] + o[j + 1] + o[j + 2]) / 3; }
      var bestSad = 1e18, bestDx = 0, bestDy = 0, dx, dy;
      if (dw > er * 2 + 40 && dh > er * 2 + 40) {
        for (dy = -maxDy; dy <= maxDy; dy += 2) for (dx = -maxDx; dx <= maxDx; dx += 2) {
          var sad = 0, n = 0;
          for (y = er; y < dh - er; y += step)
            for (x = er; x < dw - er; x += step) {
              var axx = pl + x - dx, ayy = pt + y - dy;
              if (axx < 0 || ayy < 0 || axx >= tw || ayy >= th) continue;
              sad += Math.abs(grayO(x, y) - grayA(axx, ayy)); n++;
            }
          if (n > 200 && sad / n < bestSad) { bestSad = sad / n; bestDx = dx; bestDy = dy; }
        }
      }
      if (bestSad > 30) { bestDx = 0; bestDy = 0; } /* poor match: no shift */
      if (bestDx || bestDy) {
        var src = new Uint8ClampedArray(a);
        for (y = 0; y < th; y++) {
          var sy = Math.max(0, Math.min(th - 1, y - bestDy));
          for (x = 0; x < tw; x++) {
            var sx = Math.max(0, Math.min(tw - 1, x - bestDx));
            i = (y * tw + x) * 4;
            var si = (sy * tw + sx) * 4;
            a[i] = src[si]; a[i + 1] = src[si + 1]; a[i + 2] = src[si + 2];
          }
        }
      }
      /* --- (b) inset hole on pad sides (cover white fringe) --- */
      var ins = Math.max(2, Math.round(3 * sc));
      var rects = (holeRects && holeRects.length) ? holeRects
        : [[pl + (pl > 0 ? ins : 0), pt + (pt > 0 ? ins : 0),
            dw - (pl > 0 ? ins : 0) - (pl + dw < tw ? ins : 0),
            dh - (pt > 0 ? ins : 0) - (pt + dh < th ? ins : 0)]];
      var R = rects[0], rx0 = R[0], ry0 = R[1], rx1 = R[0] + R[2], ry1 = R[1] + R[3];
      function inRects(xx, yy) {
        for (var r = 0; r < rects.length; r++)
          if (xx >= rects[r][0] && xx < rects[r][0] + rects[r][2] &&
              yy >= rects[r][1] && yy < rects[r][1] + rects[r][3]) return true;
        return false;
      }
      /* --- (c) boundary tone offset, smoothed along boundary --- */
      var L = 120 * sc, kHalf = Math.round(40 * sc);
      function smoothDiff(getO, getA, len) {
        var raw = [], out = [], k, cc;
        for (k = 0; k < len; k++) {
          var po = getO(k), pa = getA(k), d = [0, 0, 0];
          for (cc = 0; cc < 3; cc++)
            d[cc] = Math.max(-40, Math.min(40, po[cc] - pa[cc]));
          raw.push(d);
        }
        for (k = 0; k < len; k++) {
          var s = [0, 0, 0], cnt = 0;
          for (var m = Math.max(0, k - kHalf); m <= Math.min(len - 1, k + kHalf); m++) {
            for (cc = 0; cc < 3; cc++) s[cc] += raw[m][cc]; cnt++;
          }
          out.push([s[0] / cnt, s[1] / cnt, s[2] / cnt]);
        }
        return out;
      }
      function pxO(xx, yy) { var j = (yy * dw + xx) * 4; return [o[j], o[j + 1], o[j + 2]]; }
      function pxA(xx, yy) { var j = (yy * tw + xx) * 4; return [a[j], a[j + 1], a[j + 2]]; }
      var dL = null, dR = null, dT = null, dB = null;
      var eIn = Math.min(6, Math.max(1, Math.round(4 * sc)));
      if (rx0 > 0) dL = smoothDiff(
        function (k) { return pxO(Math.max(0, rx0 - pl + eIn), Math.max(0, Math.min(dh - 1, k - pt))); },
        function (k) { return pxA(rx0 + eIn, k); }, th);
      if (rx1 < tw) dR = smoothDiff(
        function (k) { return pxO(Math.min(dw - 1, rx1 - pl - 1 - eIn), Math.max(0, Math.min(dh - 1, k - pt))); },
        function (k) { return pxA(rx1 - 1 - eIn, k); }, th);
      if (ry0 > 0) dT = smoothDiff(
        function (k) { return pxO(Math.max(0, Math.min(dw - 1, k - pl)), Math.max(0, ry0 - pt + eIn)); },
        function (k) { return pxA(k, ry0 + eIn); }, tw);
      if (ry1 < th) dB = smoothDiff(
        function (k) { return pxO(Math.max(0, Math.min(dw - 1, k - pl)), Math.min(dh - 1, ry1 - pt - 1 - eIn)); },
        function (k) { return pxA(k, ry1 - 1 - eIn); }, tw);
      for (y = 0; y < th; y++) for (x = 0; x < tw; x++) {
        i = (y * tw + x) * 4;
        if (inRects(x, y)) {
          if (holeOnly) { a[i + 3] = 0; }
          else {
            var oi0 = ((y - pt) * dw + (x - pl)) * 4;
            for (c = 0; c < 3; c++) a[i + c] = o[oi0 + c];
            a[i + 3] = 255;
          }
        } else {
          var diff = null, dist = 0;
          if (x < rx0 && dL) { diff = dL[y]; dist = rx0 - x; }
          else if (x >= rx1 && dR) { diff = dR[y]; dist = x - rx1 + 1; }
          else if (y < ry0 && dT) { diff = dT[x]; dist = ry0 - y; }
          else if (y >= ry1 && dB) { diff = dB[x]; dist = y - ry1 + 1; }
          if (diff) {
            var wgt = Math.exp(-dist / L);
            for (c = 0; c < 3; c++) a[i + c] += diff[c] * wgt;
          }
          a[i + 3] = 255;
        }
      }
      cx.putImageData(A, 0, 0);
    } catch (e) {}
    return comp;
  }
  /* v3.00: bridge/Muse instruction with original rect position so the
     model keeps geometry/exposure exact and only extends edges. */
  function expandInstruction(tw, th, pl, pt, dw, dh, userPrompt) {
    function pc(v, t) { return Math.round(v / t * 100); }
    return "Generative Expand: fill the ENTIRE frame edge to edge, no white borders or blank strips anywhere; fill only the blank white area, seamlessly connected to the photo. The original photo occupies x " +
      pc(pl, tw) + "%-" + pc(pl + dw, tw) + "%, y " + pc(pt, th) + "%-" + pc(pt + dh, th) +
      "% of the frame — keep that exact geometry, perspective, exposure and white balance, do not shift, zoom, redraw or move anything in the photo; only extend the scene beyond its edges with the same floor/ceiling/wall planes, material, light and colours across the join, no visible seam. Foreground empty plain surface: no new chairs/tables/furniture/objects/people, no duplicated or warped furniture. Edge flowers/lights may continue. Product, packaging, label, logo and all text identical. " +
      (userPrompt || "");
  }
  /* Fraction of the expanded (pad) area the model left near-white blank;
     >0.45 means it failed to fill — caller retries once. */
  function expandBlankFrac(ai, tw, th, dw, dh, pl, pt) {
    try {
      var c = document.createElement("canvas"); c.width = tw; c.height = th;
      var cx = c.getContext("2d"); cx.drawImage(ai, 0, 0, tw, th);
      var d = cx.getImageData(0, 0, tw, th).data, n = 0, blank = 0, x, y, i;
      for (y = 0; y < th; y += 3) for (x = 0; x < tw; x += 3) {
        if (x >= pl && x < pl + dw && y >= pt && y < pt + dh) continue;
        i = (y * tw + x) * 4; n++;
        if (d[i] >= 248 && d[i + 1] >= 248 && d[i + 2] >= 248) blank++;
      }
      return n ? blank / n : 0;
    } catch (e) { return 0; }
  }

  /* Clean expand source (v17.7.33): remove internal uniform white bands
     (previous bad expand / screenshot) by stitching, trim uniform edge
     frame (white or dark UI bar) on ANY side. Returns {canvas,left,top,
     width,height,srcW,srcH,removed} or null if nothing to clean. */
  function cleanExpandSource(img) {
    try {
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      if (!w || !h) return null;
      var c = document.createElement("canvas"); c.width = w; c.height = h;
      var cx = c.getContext("2d"); cx.drawImage(img, 0, 0);
      var d = cx.getImageData(0, 0, w, h).data;
      function px(x, y) { var i = (y * w + x) * 4; return [d[i], d[i+1], d[i+2], d[i+3]]; }
      function nearWhite(p) { return p[3] < 12 || (p[0] >= 248 && p[1] >= 248 && p[2] >= 248); }
      function rowWhiteFrac(y) { var n = 0, t = 0;
        for (var x = 0; x < w; x += 2) { t++; if (nearWhite(px(x, y))) n++; } return n / t; }
      function colWhiteFrac(x) { var n = 0, t = 0;
        for (var y = 0; y < h; y += 2) { t++; if (nearWhite(px(x, y))) n++; } return n / t; }
      var keepRows = [], keepCols = [], y, x;
      for (y = 0; y < h; y++) if (rowWhiteFrac(y) < 0.995) keepRows.push(y);
      for (x = 0; x < w; x++) if (colWhiteFrac(x) < 0.995) keepCols.push(x);
      if (keepRows.length < h * 0.4) { keepRows = []; for (y = 0; y < h; y++) keepRows.push(y); }
      if (keepCols.length < w * 0.4) { keepCols = []; for (x = 0; x < w; x++) keepCols.push(x); }
      /* trim uniform dark/white edge frame (screenshot UI bar etc.) */
      function rowUniform(yy) { var p0 = px(2, yy), n = 0, t = 0;
        for (var xx = 0; xx < w; xx += 4) { t++; var p = px(xx, yy);
          if (Math.abs(p[0]-p0[0]) < 14 && Math.abs(p[1]-p0[1]) < 14 && Math.abs(p[2]-p0[2]) < 14) n++; }
        return n / t > 0.92; }
      function colUniform(xx) { var p0 = px(xx, 2), n = 0, t = 0;
        for (var yy = 0; yy < h; yy += 4) { t++; var p = px(xx, yy);
          if (Math.abs(p[0]-p0[0]) < 14 && Math.abs(p[1]-p0[1]) < 14 && Math.abs(p[2]-p0[2]) < 14) n++; }
        return n / t > 0.92; }
      while (keepRows.length > h * 0.4 && rowUniform(keepRows[0])) keepRows.shift();
      while (keepRows.length > h * 0.4 && rowUniform(keepRows[keepRows.length-1])) keepRows.pop();
      while (keepCols.length > w * 0.4 && colUniform(keepCols[0])) keepCols.shift();
      while (keepCols.length > w * 0.4 && colUniform(keepCols[keepCols.length-1])) keepCols.pop();
      /* v2.99: edge near-white STRIP trim (>=240, >=90% of edge col/row) —
         gradient white side strips (not pure 248) were kept as "original"
         and showed as white borders. Edge-only: interior label/text safe. */
      function nearWhite240(p) { return p[3] < 12 || (p[0] >= 240 && p[1] >= 240 && p[2] >= 240); }
      function rowW240(y) { var n=0,t=0; for (var x=0;x<w;x+=2){t++; if(nearWhite240(px(x,y)))n++;} return n/t; }
      function colW240(x) { var n=0,t=0; for (var y=0;y<h;y+=2){t++; if(nearWhite240(px(x,y)))n++;} return n/t; }
      var maxTrimC = Math.floor(w * 0.25), maxTrimR = Math.floor(h * 0.25), tr;
      tr = 0; while (keepCols.length > w*0.4 && tr < maxTrimC && colW240(keepCols[0]) >= 0.9) { keepCols.shift(); tr++; }
      tr = 0; while (keepCols.length > w*0.4 && tr < maxTrimC && colW240(keepCols[keepCols.length-1]) >= 0.9) { keepCols.pop(); tr++; }
      tr = 0; while (keepRows.length > h*0.4 && tr < maxTrimR && rowW240(keepRows[0]) >= 0.9) { keepRows.shift(); tr++; }
      tr = 0; while (keepRows.length > h*0.4 && tr < maxTrimR && rowW240(keepRows[keepRows.length-1]) >= 0.9) { keepRows.pop(); tr++; }
      if (keepRows.length === h && keepCols.length === w) return null;
      function segs(a) { var s = [], st = a[0], pr = a[0];
        for (var i = 1; i < a.length; i++) { if (a[i] === pr + 1) pr = a[i];
          else { s.push([st, pr]); st = pr = a[i]; } } s.push([st, pr]); return s; }
      var oc = document.createElement("canvas");
      oc.width = keepCols.length; oc.height = keepRows.length;
      var octx = oc.getContext("2d"), dy = 0;
      segs(keepRows).forEach(function (rs) { var dx = 0;
        segs(keepCols).forEach(function (cs2) {
          octx.drawImage(c, cs2[0], rs[0], cs2[1]-cs2[0]+1, rs[1]-rs[0]+1,
                         dx, dy, cs2[1]-cs2[0]+1, rs[1]-rs[0]+1);
          dx += cs2[1] - cs2[0] + 1; });
        dy += rs[1] - rs[0] + 1; });
      var contiguous = function (a) { return a.length === a[a.length - 1] - a[0] + 1; };
      return { canvas: oc, left: keepCols[0], top: keepRows[0],
               width: oc.width, height: oc.height, srcW: w, srcH: h,
               internal: !(contiguous(keepRows) && contiguous(keepCols)),
               removed: (h - keepRows.length) + (w - keepCols.length) };
    } catch (e) { return null; }
  }

  /* Trim a uniform near-white/transparent frame baked into the export
     (white artboard around a small photo) so it is not treated as the
     original. Only trims when a real frame exists on >=3 sides. */
  function trimWhiteFrame(img) {
    try {
      var w = img.naturalWidth, h = img.naturalHeight;
      var c = document.createElement("canvas"); c.width = w; c.height = h;
      var cx = c.getContext("2d"); cx.drawImage(img, 0, 0);
      var d = cx.getImageData(0, 0, w, h).data;
      function blank(x, y) {
        var i = (y * w + x) * 4;
        return d[i + 3] < 12 || (d[i] >= 248 && d[i + 1] >= 248 && d[i + 2] >= 248);
      }
      function rowBlank(y) { for (var x = 0; x < w; x += 4) if (!blank(x, y)) return false; return true; }
      function colBlank(x) { for (var y = 0; y < h; y += 4) if (!blank(x, y)) return false; return true; }
      var top = 0, bot = h - 1, left = 0, right = w - 1;
      while (top < h * 0.45 && rowBlank(top)) top++;
      while (bot > h * 0.55 && rowBlank(bot)) bot--;
      while (left < w * 0.45 && colBlank(left)) left++;
      while (right > w * 0.55 && colBlank(right)) right--;
      var sides = (top > 4) + (bot < h - 5) + (left > 4) + (right < w - 5);
      if (sides < 3 || right - left < w * 0.3 || bot - top < h * 0.3) return null;
      var oc = document.createElement("canvas");
      oc.width = right - left + 1; oc.height = bot - top + 1;
      oc.getContext("2d").drawImage(c, left, top, oc.width, oc.height, 0, 0, oc.width, oc.height);
      return { canvas: oc, left: left, top: top, width: oc.width, height: oc.height,
               srcW: w, srcH: h };
    } catch (e) { return null; }
  }

  /* ---- PRODUCT-EXACT generate (v2.92/v17.7.36) ----
     AI generates an EMPTY scene only; the ORIGINAL product pixels are
     composited back on top, uniform scale only, no tone/sharpen over the
     product. Flux never redraws the product/label/text. Cutout: PNG alpha
     if present; else edge flood-fill knockout for plain backgrounds;
     busy background -> original photo placed as-is (product still exact)
     and the caller shows a Banglish note. */
  function productCutoutCanvas(img) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    var c = document.createElement("canvas"); c.width = w; c.height = h;
    var cx = c.getContext("2d"); cx.drawImage(img, 0, 0);
    try {
      var id = cx.getImageData(0, 0, w, h), d = id.data, i, x, y;
      var transparent = 0;
      for (i = 3; i < d.length; i += 16) if (d[i] < 250) transparent++;
      if (transparent > (d.length / 16) * 0.02) return { canvas: c, mode: "alpha" };
      /* plain-background check: border colour spread */
      var samples = [], step = Math.max(1, Math.floor(Math.max(w, h) / 60));
      for (x = 0; x < w; x += step) { samples.push([x, 0]); samples.push([x, h - 1]); }
      for (y = 0; y < h; y += step) { samples.push([0, y]); samples.push([w - 1, y]); }
      var mean = [0, 0, 0], s2;
      samples.forEach(function (p) { i = (p[1] * w + p[0]) * 4;
        for (var ch = 0; ch < 3; ch++) mean[ch] += d[i + ch] / samples.length; });
      var spread = 0;
      samples.forEach(function (p) { i = (p[1] * w + p[0]) * 4; s2 = 0;
        for (var ch = 0; ch < 3; ch++) s2 += Math.abs(d[i + ch] - mean[ch]);
        spread += s2 / samples.length; });
      if (spread > 55) return { canvas: c, mode: "busy" };
      /* flood fill from borders through near-background colour */
      var tol = 42, seen = new Uint8Array(w * h), stack = [];
      function bgLike(px, py) { var j = (py * w + px) * 4;
        return Math.abs(d[j] - mean[0]) + Math.abs(d[j + 1] - mean[1]) +
               Math.abs(d[j + 2] - mean[2]) < tol * 3; }
      for (x = 0; x < w; x++) { stack.push(x); stack.push((h - 1) * w + x); }
      for (y = 0; y < h; y++) { stack.push(y * w); stack.push(y * w + w - 1); }
      var removed = 0;
      while (stack.length) {
        var p = stack.pop();
        if (seen[p]) continue; seen[p] = 1;
        var px = p % w, py = (p - px) / w;
        if (!bgLike(px, py)) continue;
        d[p * 4 + 3] = 0; removed++;
        if (px > 0) stack.push(p - 1);
        if (px < w - 1) stack.push(p + 1);
        if (py > 0) stack.push(p - w);
        if (py < h - 1) stack.push(p + w);
      }
      var frac = removed / (w * h);
      if (frac < 0.03 || frac > 0.92) return { canvas: c, mode: "busy" };
      /* erode alpha edge 1px so no background fringe rides on product */
      var srcA = new Uint8Array(w * h);
      for (i = 0; i < w * h; i++) srcA[i] = d[i * 4 + 3];
      for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
        i = y * w + x;
        if (srcA[i] > 0 && (srcA[i - 1] === 0 || srcA[i + 1] === 0 ||
            srcA[i - w] === 0 || srcA[i + w] === 0)) d[i * 4 + 3] = 0;
      }
      cx.putImageData(id, 0, 0);
      return { canvas: c, mode: "knockout" };
    } catch (e) { return { canvas: c, mode: "busy" }; }
  }
  function productSceneComposite(sceneImg, productImg) {
    var W = sceneImg.naturalWidth || sceneImg.width;
    var H = sceneImg.naturalHeight || sceneImg.height;
    var cut = productCutoutCanvas(productImg);
    var pw0 = cut.canvas.width, ph0 = cut.canvas.height;
    var sc = Math.min((W * 0.72) / pw0, (H * 0.68) / ph0);
    var pw = Math.max(8, Math.round(pw0 * sc)), ph = Math.max(8, Math.round(ph0 * sc));
    var px = Math.round((W - pw) / 2), py = Math.round(H * 0.86 - ph);
    var c = document.createElement("canvas"); c.width = W; c.height = H;
    var cx = c.getContext("2d"); cx.imageSmoothingQuality = "high";
    cx.drawImage(sceneImg, 0, 0, W, H);
    if (cut.mode !== "busy") {
      /* contact shadow from silhouette, drawn BEFORE product: shadow can
         only show outside the product, product pixels stay exact */
      try {
        var sh = document.createElement("canvas"); sh.width = pw; sh.height = ph;
        var shx = sh.getContext("2d");
        shx.drawImage(cut.canvas, 0, 0, pw, ph);
        shx.globalCompositeOperation = "source-in";
        shx.fillStyle = "rgba(0,0,0,0.85)"; shx.fillRect(0, 0, pw, ph);
        cx.save();
        try { cx.filter = "blur(" + Math.max(6, Math.round(W * 0.012)) + "px)"; } catch (eF) {}
        cx.globalAlpha = 0.35;
        cx.drawImage(sh, px, py + Math.round(ph * 0.035), pw, ph);
        cx.restore();
      } catch (eS) {}
    }
    cx.drawImage(cut.canvas, 0, 0, pw0, ph0, px, py, pw, ph);
    return { canvas: c, mode: cut.mode, rect: [px, py, pw, ph] };
  }
  var PRODUCT_SCENE_PROMPT = "Empty background scene only, absolutely no product, no bottle, no packaging, no object in the centre, clear empty space in the middle and foreground surface ready for a product to be placed later, no text, no logo, no watermark: ";

  /* product photo -> refImage (<=512px jpeg, flux reference limit) */
  var productRefB64 = "", productName = "", productImg = null;
  function readProductFile(file, statusEl, previewEl, done) {
    if (!file) return;
    if (!/^image\//.test(file.type || "")) {
      if (statusEl) statusEl.textContent = "⚠ Image file select korun (JPG/PNG/WebP)."; return;
    }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var sc = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.naturalWidth * sc));
        c.height = Math.max(1, Math.round(img.naturalHeight * sc));
        var cx = c.getContext("2d");
        cx.fillStyle = "#ffffff"; cx.fillRect(0, 0, c.width, c.height);
        cx.drawImage(img, 0, 0, c.width, c.height);
        productRefB64 = c.toDataURL("image/jpeg", 0.92).split(",")[1];
        productImg = img; /* ORIGINAL pixels kept for composite-back */
        productName = file.name || "product";
        if (previewEl) { previewEl.src = reader.result; previewEl.style.display = "block"; }
        if (statusEl) statusEl.textContent = "Product ready ✓ " + productName +
          " (" + img.naturalWidth + "×" + img.naturalHeight + ") — scene prompt likhe Generate korun.";
        if (done) done();
      };
      img.onerror = function () { if (statusEl) statusEl.textContent = "⚠ Product image load hoyni — onno file try korun."; };
      img.src = reader.result;
    };
    reader.onerror = function () { if (statusEl) statusEl.textContent = "⚠ File pora jayni."; };
    reader.readAsDataURL(file);
  }
  if ($("wsMuseImgGen")) $("wsMuseImgGen").addEventListener("click", function () {
    var prompt = ($("wsMuseImgPrompt").value || "").trim();
    var st = $("wsMuseImgStatus");
    if (!prompt) { if (st) st.textContent = "Age image prompt likhun."; return; }
    var ratio = $("wsMuseImgRatio").value, btn = $("wsMuseImgGen");
    btn.disabled = true;
    if (st) st.textContent = "Muse image generate korche (" + ratio + ")… 15-45 sec lagte pare";
    museImageRoute({ kind: "generate", prompt: prompt, instruction: prompt, ratio: ratio,
      width: ({ "1:1":1024,"4:5":1024,"9:16":1080,"16:9":1920,"3:2":1536,"2:3":1024 })[ratio] || 1024,
      height: ({ "1:1":1024,"4:5":1280,"9:16":1920,"16:9":1080,"3:2":1024,"2:3":1536 })[ratio] || 1024,
      onStatus: function (m) { if (st) st.textContent = m; } }, function (d) {
      btn.disabled = false;
      if (!d || !d.ok || !d.image) {
        if (st) st.textContent = "⚠ Image generate hoyni: " + ((d && d.error) || "AI busy") + " — abar try korun.";
        return;
      }
      placeMuseImage(d.image, "Muse AI Image " + ratio, st, function (msg) {
        if (st) st.textContent = msg + " " + engineNote(d);
      });
    });
  });
  if ($("wsMuseExpRun")) $("wsMuseExpRun").addEventListener("click", function () {
    var st = $("wsMuseExpStatus"), btn = $("wsMuseExpRun");
    var ratio = $("wsMuseExpRatio").value;
    var rp = ratio.split(":"), target = parseFloat(rp[0]) / parseFloat(rp[1]);
    var prompt = ($("wsMuseExpPrompt").value || "").trim();
    if (!cs) { if (st) st.textContent = "Illustrator connection nai."; return; }
    btn.disabled = true;
    var steps = [];
    function logStep(msg) {
      steps.push(msg);
      if (st) { st.style.whiteSpace = "pre-line"; st.textContent = steps.join("\n"); }
    }
    function fail(msg) { btn.disabled = false; logStep(msg); }
    logStep("1/4 Selected image/area export korchi…");
    cs.evalScript("dmExportMuseSource()", function (res) {
      var s = String(res || "");
      if (s.indexOf("PATH:") !== 0) { fail(s || "Error: Image export hoyni. Document khola ache to?"); return; }
      var parts = s.substring(5).split("|");
      var inPath = parts[0].trim();
      var expMode = (parts[3] || "").trim(), expTypes = (parts[4] || "").trim();
      var selRect = null;
      if (parts.length >= 9) {
        selRect = [parseFloat(parts[5]), parseFloat(parts[6]),
                   parseFloat(parts[7]), parseFloat(parts[8])];
        if (!isFinite(selRect[0]) || !isFinite(selRect[1]) ||
            !isFinite(selRect[2]) || !isFinite(selRect[3])) selRect = null;
      }
      logStep(expMode === "selection"
        ? "✓ Selection export hoyeche" + (expTypes ? " (" + expTypes + ")" : "") + " — " + (parts[1] || "?") + "×" + (parts[2] || "?") + "px"
        : "⚠ Selection chilo na — pura active artboard export hoyeche (" + (parts[1] || "?") + "×" + (parts[2] || "?") + "px). Shudhu image chaile select kore abar korun.");
      var fs = nodeReq("fs");
      if (!fs) { fail("Error: CEP Node fs unavailable."); return; }
      var img = new Image();
      img.onload = function () {
        try {
          var srcImg = img;
          var trimmed = cleanExpandSource(img) || trimWhiteFrame(img);
          /* internal white band: do NOT stitch (stitched geometry would
             misalign the alpha hole over the original object below and
             AI could cover product/text) — expand around original as-is */
          if (trimmed && trimmed.internal) trimmed = null;
          if (trimmed) {
            srcImg = trimmed.canvas;
            logStep("✓ Export-er sada frame trim korechi (" + trimmed.srcW + "×" + trimmed.srcH +
                    " → " + trimmed.width + "×" + trimmed.height + ") — asol photo full size-e thakbe.");
            /* shrink selection rect to the trimmed photo area (pt space) */
            if (selRect) {
              var rw0 = selRect[2] - selRect[0], rh0 = selRect[1] - selRect[3];
              selRect = [selRect[0] + rw0 * trimmed.left / trimmed.srcW,
                         selRect[1] - rh0 * trimmed.top / trimmed.srcH,
                         selRect[0] + rw0 * (trimmed.left + trimmed.width) / trimmed.srcW,
                         selRect[1] - rh0 * (trimmed.top + trimmed.height) / trimmed.srcH];
            }
          }
          var sw = srcImg.naturalWidth || srcImg.width, sh = srcImg.naturalHeight || srcImg.height;
          var cur = sw / sh;
          if (Math.abs(cur - target) < 0.01) { fail("Image already " + ratio + " ratio-te ache — onno ratio select korun."); return; }
          var geo = museExpandGeometry(sw, sh, target, selRect);
          var tw = geo.tw, th = geo.th;
          var dw = geo.dw, dh = geo.dh, pl = geo.pl, pt = geo.pt;
          var c = document.createElement("canvas"); c.width = tw; c.height = th;
          var ctx = c.getContext("2d"); ctx.imageSmoothingQuality = "high";
          /* WHITE pad (v17.7.33): flux fills white area with new scene;
             mirrored pad was preserved as duplicate/mirrored sofa etc.
             Original centred at (pl,pt) — mask black area must match it */
          ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, tw, th);
          ctx.drawImage(srcImg, pl, pt, dw, dh);
          var mc = document.createElement("canvas"); mc.width = tw; mc.height = th;
          var mctx = mc.getContext("2d");
          mctx.fillStyle = "#ffffff"; mctx.fillRect(0, 0, tw, th);
          mctx.fillStyle = "#000000";
          mctx.fillRect(pl + 4, pt + 4, Math.max(1, dw - 8), Math.max(1, dh - 8));
          var outW = geo.outW, outH = geo.outH;
          logStep("2/4 Canvas ready (" + tw + "×" + th + ") — 3/4 Muse expand korche (" + ratio + ")… 15-45 sec lagte pare");
          var canvasB64 = c.toDataURL("image/jpeg", 0.95).split(",")[1];
          (function attemptExpand(retried) {
          museImageRoute({ kind: "expand", image: canvasB64,
            mask: mc.toDataURL("image/png").split(",")[1],
            prompt: expandPrompt(prompt),
            instruction: expandInstruction(tw, th, pl, pt, dw, dh, prompt),
            width: tw, height: th, variations: museVariations(),
            onStatus: logStep
          }, function (d) {
            if (!d || !d.ok || !d.image) {
              btn.disabled = false;
              logStep("⚠ Expand hoyni: " + ((d && d.error) || "AI busy") + " — abar try korun.");
              return;
            }
            logStep("✓ AI result esheche — 4/4 " + (expandExact() ? "product/text exact rekhe khali jayga fill place korchi" : "seamless whole result place korchi (product/text redraw hote pare)") + "… " + engineNote(d));
            var varImgs = d.images && d.images.length ? d.images : [d.image];
            varImgs.forEach(function (varB64, vi) {
            var ai = new Image();
            ai.onload = function () {
              try {
                var chk = expandBlankCheck(ai, tw, th, dw, dh, pl, pt);
                if (chk.blank && !retried) {
                  logStep("AI sada band rekhe diyeche — abar try korchi…");
                  attemptExpand(true); return;
                }
                if (chk.blank) {
                  btn.disabled = false;
                  logStep("⚠ AI sada band dicche, tai result bosai nai. Abar try korun.");
                  return;
                }
                btn.disabled = false;
                var comp;
                if (expandExact()) {
                  var srcCrop = document.createElement("canvas");
                  srcCrop.width = dw; srcCrop.height = dh;
                  srcCrop.getContext("2d").drawImage(c, pl, pt, dw, dh, 0, 0, dw, dh);
                  comp = expandCompositeCanvas(ai, srcCrop, tw, th, dw, dh, pl, pt, false, null);
                } else comp = expandWholeCanvas(ai, tw, th);
                var b64 = comp.toDataURL("image/png").split(",")[1];
                var layerNm = "Generative Expand " + (vi + 1);
                if (geo.place && cs) {
                  var out = writeTempImage(b64, "design360n_muse_expand_" + vi + ".png");
                  if (!out) { logStep("Error: CEP Node fs unavailable."); return; }
                  cs.evalScript("dmPlaceMuseExpand('" + escJSX(out) + "','" + layerNm + "'," +
                    geo.place.left.toFixed(2) + "," + geo.place.top.toFixed(2) + "," +
                    geo.place.width.toFixed(2) + "," + geo.place.height.toFixed(2) + ")",
                    function (res) { logStep(String(res || "Expand bosano hoyeche ✓") + (varImgs.length > 1 ? " (" + varImgs.length + " variation layer)" : "")); });
                } else {
                  placeMuseImage(b64, layerNm, st, logStep);
                }
              } catch (eC) { btn.disabled = false; if (st) st.textContent = "Error: Result sajate problem — " + eC.message; }
            };
            ai.onerror = function () { btn.disabled = false; logStep("⚠ AI result load hoyni — abar try korun."); };
            ai.src = "data:" + museMime(varB64) + ";base64," + varB64;
            });
          });
          })(false);
        } catch (e) { fail("Error: " + e.message); }
      };
      img.onerror = function () { fail("Error: Exported image load hoyni (" + inPath + ")."); };
      try { img.src = "data:image/png;base64," + fs.readFileSync(inPath).toString("base64"); }
      catch (eRd) { fail("Error: Exported image pora jayni — " + eRd.message); }
    });
  });

  /* ---- Muse Product Image: upload product -> scene generate ---- */
  if ($("wsMuseProdFile")) $("wsMuseProdFile").addEventListener("change", function () {
    readProductFile(this.files && this.files[0], $("wsMuseProdStatus"), $("wsMuseProdPreview"));
  });
  if ($("wsMuseProdGen")) $("wsMuseProdGen").addEventListener("click", function () {
    var st = $("wsMuseProdStatus"), btn = $("wsMuseProdGen");
    var prompt = ($("wsMuseProdPrompt").value || "").trim();
    if (!productRefB64) { if (st) st.textContent = "Age product image upload korun."; return; }
    if (!prompt) { if (st) st.textContent = "Scene/background prompt likhun — jemon: wooden table, cafe background, warm light."; return; }
    var ratio = $("wsMuseProdRatio").value;
    btn.disabled = true;
    if (st) st.textContent = "Product scene generate korche (" + ratio + ")… 15-45 sec lagte pare";
    /* AI = empty scene only (no refImage: flux must not redraw product);
       original product pixels composited back exactly on top. */
    museImageRoute({ kind: "generate", prompt: PRODUCT_SCENE_PROMPT + prompt,
      instruction: PRODUCT_SCENE_PROMPT + prompt, ratio: ratio,
      width: ({ "1:1":1024,"4:5":1024,"9:16":1080,"16:9":1920,"3:2":1536,"2:3":1024 })[ratio] || 1024,
      height: ({ "1:1":1024,"4:5":1280,"9:16":1920,"16:9":1080,"3:2":1024,"2:3":1536 })[ratio] || 1024,
      onStatus: function (m) { if (st) st.textContent = m; } }, function (d) {
      btn.disabled = false;
      if (!d || !d.ok || !d.image) {
        if (st) st.textContent = "⚠ Generate hoyni: " + ((d && d.error) || "AI busy") + " — abar try korun.";
        return;
      }
      var scene = new Image();
      scene.onload = function () {
        try {
          var comp = productSceneComposite(scene, productImg);
          var b64 = comp.canvas.toDataURL("image/png").split(",")[1];
          placeMuseImage(b64, "Muse Product Scene " + ratio, st, function (msg) {
            if (st) st.textContent = comp.mode === "busy"
              ? "Product scene bosano hoyeche ✓ Product exact ache, kintu background busy bole product photo shoho boseche — transparent PNG ba plain background-er product dile shudhu product bosbe."
              : "Product scene bosano hoyeche ✓ Product/text ekdom exact. " + engineNote(d);
          });
        } catch (e) { if (st) st.textContent = "Error: Image bosate problem — " + e.message; }
      };
      scene.onerror = function () { if (st) st.textContent = "⚠ Scene load hoyni — abar try korun."; };
      scene.src = "data:" + museMime(d.image) + ";base64," + d.image;
    });
  });


  /* ---- Muse Upscale (selected image / artboard) ---- */
  if ($("wsMuseUpscaleRun")) $("wsMuseUpscaleRun").addEventListener("click", function () {
    var st = $("wsMuseUpscaleStatus"), btn = $("wsMuseUpscaleRun");
    if (!cs) { if (st) st.textContent = "Illustrator connection nai."; return; }
    btn.disabled = true;
    if (st) st.textContent = "Selected image export korchi…";
    cs.evalScript("dmExportMuseSource()", function (res) {
      var s2 = String(res || "");
      if (s2.indexOf("PATH:") !== 0) { btn.disabled = false; if (st) st.textContent = s2 || "Export hoyni."; return; }
      var inPath = s2.substring(5).split("|")[0].trim();
      var fs = nodeReq("fs");
      if (!fs) { btn.disabled = false; if (st) st.textContent = "CEP Node fs unavailable."; return; }
      var b64 = "";
      try { b64 = fs.readFileSync(inPath).toString("base64"); } catch (e) {}
      var img = new Image();
      img.onload = function () {
        if (st) st.textContent = "Muse upscale korche…";
        museImageRoute({ kind: "upscale", image: b64,
          prompt: "upscale enhance restore detail, content/product/text exact",
          instruction: "Upscale and enhance this exact image: restore crisp detail, sharp edges, natural texture, remove blur and noise. Keep EXACT same content, product, label, all text and logo, colours and layout — change nothing, add nothing. Photorealistic.",
          width: Math.min(1920, Math.round(img.naturalWidth * 1.5)),
          height: Math.min(1920, Math.round(img.naturalHeight * 1.5)),
          onStatus: function (m) { if (st) st.textContent = m; } }, function (d) {
          btn.disabled = false;
          if (!d || !d.ok || !d.image) { if (st) st.textContent = "⚠ Upscale hoyni: " + ((d && d.error) || "AI busy"); return; }
          placeMuseImage(d.image, "Muse AI Upscaled", st, function (msg) {
            if (st) st.textContent = msg + " " + engineNote(d);
          });
        });
      };
      img.onerror = function () { btn.disabled = false; if (st) st.textContent = "Exported image load hoyni."; };
      img.src = "data:image/png;base64," + b64;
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
