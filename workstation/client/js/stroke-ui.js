/**
 * ============================================================================
 * Design360n Workstation v10.0 — Pen-Tool Precision Stroke AI Controller
 * Features:
 *   1. 1-Click Pen-Tool Stroke Icon Finder (100% Free Iconify API: Lucide/Tabler/Feather)
 *   2. Engine 1: AI Pen-Tool Redraw (Google Gemini Free API — auto-crops & redraws
 *      minimal-anchor circles, rects & smooth cubic Beziers like a Pen Tool artist)
 *   3. Engine 2–6: Native Illustrator Line Art, Exact Outline, VTracer B&W/Color, Cloud AI
 *   4. 1-Click Pen-Tool Rebuild Selected (4-Pt Circles, Rects, 0/45/90° Snap, Smooth Beziers)
 *   5. Automatic Batch Folder Processor (auto-saves .AI & .SVG in Source Folder)
 * ============================================================================
 */
(function () {
  "use strict";

  var csInterface = new CSInterface();
  var nodeFS = null, nodePath = null, nodeOS = null;
  try {
    var _req = (typeof window.cep_node !== "undefined" && window.cep_node.require)
      ? window.cep_node.require
      : (typeof require === "function" ? require : null);
    if (_req) {
      nodeFS = _req("fs");
      nodePath = _req("path");
      nodeOS = _req("os");
    }
  } catch (e) {}

  var nodeHTTPS = null, nodeURL = null;
  try {
    var _reqNet = (typeof window.cep_node !== "undefined" && window.cep_node.require)
      ? window.cep_node.require
      : (typeof require === "function" ? require : null);
    if (_reqNet) {
      nodeHTTPS = _reqNet("https");
      nodeURL = _reqNet("url");
    }
  } catch (e) {}

  function cepHttpRequest(urlStr, opts, redirects) {
    opts = opts || {};
    redirects = redirects || 0;
    if (nodeHTTPS && nodeURL) {
      return new Promise(function (resolve, reject) {
        try {
          var parsed = nodeURL.parse(urlStr);
          var reqOpts = {
            hostname: parsed.hostname,
            port: parsed.port || 443,
            path: parsed.path,
            method: opts.method || "GET",
            headers: opts.headers || {}
          };
          var req = nodeHTTPS.request(reqOpts, function (res) {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
              res.resume();
              var next = nodeURL.resolve(urlStr, res.headers.location);
              if (redirects >= 3 || nodeURL.parse(next).protocol !== "https:") {
                reject(new Error("Unexpected redirect"));
                return;
              }
              cepHttpRequest(next, opts, redirects + 1).then(resolve, reject);
              return;
            }
            var chunks = [];
            res.on("data", function (d) { chunks.push(d); });
            res.on("end", function () {
              var body = _reqNet("buffer").Buffer.concat(chunks).toString("utf8");
              resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, text: body });
            });
          });
          req.on("error", function (err) { reject(err); });
          req.setTimeout(opts.timeout || 30000, function () { req.abort(); reject(new Error("Request timed out")); });
          if (opts.body) req.write(opts.body);
          req.end();
        } catch (err) { reject(err); }
      });
    }
    return fetch(urlStr, opts).then(function (r) {
      return r.text().then(function (t) { return { ok: r.ok, status: r.status, text: t }; });
    });
  }

  function joinPath(dir, name) {
    if (nodePath) return nodePath.join(dir, name);
    return dir.replace(/[\\/]+$/, "") + "/" + name;
  }

  function writeTextFile(filePath, content) {
    if (nodeFS) {
      nodeFS.writeFileSync(filePath, content, "utf8");
      return true;
    }
    if (window.cep && window.cep.fs && window.cep.fs.writeFile) {
      var written = window.cep.fs.writeFile(filePath, content, window.cep.encoding.UTF8);
      if (!written || written.err !== 0) throw new Error("Could not save " + filePath);
      return true;
    }
    throw new Error("File writing requires Illustrator CEP.");
  }

  function getTempPath(filename) {
    if (nodeOS && nodePath) return nodePath.join(nodeOS.tmpdir(), filename);
    return joinPath(sourceFolderPath || "", filename);
  }

  function listRasterFilesInFolder(folderPath) {
    var names = [];
    if (nodeFS) {
      try { names = nodeFS.readdirSync(folderPath); } catch (e) {}
    }
    if ((!names || !names.length) && window.cep && window.cep.fs && window.cep.fs.readdir) {
      var r = window.cep.fs.readdir(folderPath);
      if (r && r.err === 0 && r.data) names = r.data;
    }
    names.sort();
    var out = [];
    for (var i = 0; i < names.length; i++) {
      var fn = names[i];
      if (!/\.(png|jpe?g|webp|bmp)$/i.test(fn) || /_stroke\.|^_dm_trace_/i.test(fn)) continue;
      var path = joinPath(folderPath, fn);
      if (nodeFS) {
        try { if (!nodeFS.statSync(path).isFile()) continue; } catch (err) { continue; }
      }
      out.push(path);
    }
    return out;
  }

  var sourceFolderPath = "";
  var cepFileList = [];
  var browserFileList = [];
  var lastTracedResult = null;
  var lastTracedName = "icon_set";
  var lastImageAbsPath = "";
  var lastImageDataURL = "";
  var lastGeneratedSVG = "";
  var lastIconSVG = null;
  var previewRevision = 0;
  var searchRevision = 0;
  var isRunning = false;

  var els = {
    btnSelectFolder: document.getElementById("btnStrokeFolder"),
    browserFolderInput: document.getElementById("strokeBrowserFolder"),
    singleImgInput: document.getElementById("strokeSingleImg"),
    folderInfo: document.getElementById("strokeFolderInfo"),
    engine: document.getElementById("strokeEngine"),
    format: document.getElementById("strokeFormat"),
    threshold: document.getElementById("strokeThresh"),
    threshVal: document.getElementById("strokeThreshVal"),
    smooth: document.getElementById("strokeSmooth"),
    smoothVal: document.getElementById("strokeSmoothVal"),
    weight: document.getElementById("strokeWeight"),
    thickness: document.getElementById("strokeThickness"),
    thicknessVal: document.getElementById("strokeThicknessVal"),
    matchWidth: document.getElementById("btnStrokeMatchWidth"),
    mergeGap: document.getElementById("strokeGap"),
    color: document.getElementById("strokeColor"),
    invert: document.getElementById("strokeInvert"),
    keepOpen: document.getElementById("strokeKeepOpen"),
    previewBox: document.getElementById("strokePreviewBox"),
    previewStats: document.getElementById("strokePreviewStats"),
    btnOpenSingleAI: document.getElementById("btnStrokeSingleAI"),
    btnDownloadSingleSVG: document.getElementById("btnStrokeSingleSVG"),
    btnStartBatch: document.getElementById("btnStrokeStartBatch"),
    progressBar: document.getElementById("strokeProgress"),
    progressFill: document.getElementById("strokeProgressFill"),
    logBox: document.getElementById("strokeLog"),
    geminiBox: document.getElementById("geminiApiBox"),
    geminiModel: document.getElementById("geminiModel"),
    geminiKey: document.getElementById("geminiApiKey"),
    cloudBox: document.getElementById("cloudApiBox"),
    cloudProv: document.getElementById("cloudProvider"),
    cloudKey: document.getElementById("cloudApiKey"),
    penIconQuery: document.getElementById("penIconQuery"),
    penIconPack: document.getElementById("penIconPack"),
    btnPenIconSearch: document.getElementById("btnPenIconSearch"),
    penIconResults: document.getElementById("penIconResults"),
    penIconStatus: document.getElementById("penIconStatus")
  };

  if (!els.btnSelectFolder) return;

  function log(msg) {
    var ts = new Date().toTimeString().slice(0, 8);
    els.logBox.textContent += "[" + ts + "] " + msg + "\n";
    els.logBox.scrollTop = els.logBox.scrollHeight;
  }

  function clearLog() { els.logBox.textContent = ""; }

  function getOptions() {
    return {
      engine: els.engine ? els.engine.value : "vec_to_stroke",
      threshold: parseInt(els.threshold.value, 10) || 165,
      smoothness: parseFloat(els.smooth.value) || 1.1,
      strokeWidth: parseFloat(els.weight.value) || 0,
      strokeScale: els.thickness ? Number(els.thickness.value) / 100 : 1,
      mergeGap: Math.max(0, parseInt(els.mergeGap.value, 10) || 0),
      strokeColor: els.color.value || "#000000",
      invert: els.invert.checked
    };
  }

  function escJSX(obj) {
    return JSON.stringify(obj).replace(/\\/g, "\\\\").replace(/'/g, "\\'");
  }

  function syncApiBoxes() {
    var eng = els.engine ? els.engine.value : "";
    if (els.geminiBox) els.geminiBox.style.display = eng === "gemini_pentool" ? "block" : "none";
    if (els.cloudBox) els.cloudBox.style.display = eng === "cloud_ai" ? "block" : "none";
  }

  if (els.geminiKey && window.localStorage) {
    els.geminiKey.value = localStorage.getItem("d360_gemini_api_key") || "";
    els.geminiKey.addEventListener("input", function () {
      localStorage.setItem("d360_gemini_api_key", els.geminiKey.value.trim());
    });
  }
  if (els.cloudKey && window.localStorage) {
    els.cloudKey.value = localStorage.getItem("d360_cloud_api_key") || "";
    els.cloudKey.addEventListener("input", function () {
      localStorage.setItem("d360_cloud_api_key", els.cloudKey.value.trim());
    });
  }
  if (els.engine) {
    els.engine.addEventListener("change", syncApiBoxes);
    syncApiBoxes();
  }

  // ==========================================================================
  // 1. 1-CLICK PEN-TOOL STROKE ICON FINDER (100% FREE ICONIFY API)
  // ==========================================================================
  var iconHosts = ["https://api.iconify.design", "https://api.simplesvg.com", "https://api.unisvg.com"];

  function iconRequest(path, index) {
    index = index || 0;
    var timeout;
    var wait = new Promise(function (_, reject) {
      timeout = setTimeout(function () { reject(new Error("Iconify request timed out")); }, 5000);
    });
    return Promise.race([cepHttpRequest(iconHosts[index] + path, { timeout: 5000 }), wait]).then(function (r) {
      clearTimeout(timeout);
      if (!r.ok) throw new Error("Iconify HTTP " + r.status);
      return r.text;
    }).catch(function (err) {
      clearTimeout(timeout);
      if (index + 1 < iconHosts.length) return iconRequest(path, index + 1);
      throw err;
    });
  }

  function showSVG(svg) {
    var img = document.createElement("img");
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    img.alt = "Vector preview";
    img.style.cssText = "max-width:100%;max-height:100%;object-fit:contain;";
    els.previewBox.textContent = "";
    els.previewBox.appendChild(img);
  }

  function normalizeLineIcon(text, opts) {
    var svg = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
    var box = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
    if (svg.localName !== "svg" || box.length !== 4 || !box.every(isFinite) || box[2] <= 0 || box[3] <= 0) {
      throw new Error("Invalid Iconify SVG.");
    }
    var scale = 120 / Math.max(box[2], box[3]);
    var width = box[2] * scale, height = box[3] * scale;
    var weight = Math.round((opts.strokeWidth > 0 ? opts.strokeWidth : 2) * opts.strokeScale * 100) / 100;
    var pathCount = 0;
    function clean(node, inheritedStroke) {
      var stroke = node.getAttribute("stroke") || inheritedStroke;
      var shape = /^(path|circle|ellipse|line|polyline|polygon|rect)$/.test(node.localName);
      if (node !== svg && ((!shape && node.localName !== "g") || (shape && stroke === "none"))) {
        node.parentNode.removeChild(node);
        return;
      }
      Array.prototype.slice.call(node.attributes).forEach(function (attr) {
        if (!/^(xmlns|viewBox|transform|d|points|x|y|cx|cy|x1|x2|y1|y2|rx|ry|r|width|height)$/.test(attr.name)) {
          node.removeAttributeNode(attr);
        }
      });
      if (shape) pathCount++;
      Array.prototype.slice.call(node.children).forEach(function (child) { clean(child, stroke); });
    }
    clean(svg, "none");
    if (!pathCount) throw new Error("This result has no editable line strokes. Try another icon.");
    svg.setAttribute("width", width);
    svg.setAttribute("height", height);
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", opts.strokeColor);
    svg.setAttribute("stroke-width", weight / scale);
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    return { svgContent: new XMLSerializer().serializeToString(svg), width: width, height: height, strokeWidth: weight };
  }

  function openLineIcon(icon, name, callback) {
    var payload = {
      svgContent: icon.svgContent, name: "PenTool_" + name,
      width: icon.width, height: icon.height, strokeWidth: icon.strokeWidth,
      preserveAppearance: true
    };
    csInterface.evalScript("dmInsertStrokeSVGToActiveDoc('" + escJSX(payload) + "')", callback);
  }

  function insertIconifySVG(iconFullName) {
    if (isRunning) return;
    var parts = iconFullName.split(":");
    if (parts.length !== 2) return;
    var prefix = parts[0], name = parts[1];
    var revision = ++previewRevision;
    if (els.penIconStatus) els.penIconStatus.textContent = "Fetching pure Pen-Tool stroke SVG: " + iconFullName + "...";

    iconRequest("/" + encodeURIComponent(prefix) + "/" + encodeURIComponent(name) + ".svg")
      .then(function (svgText) {
        if (revision !== previewRevision) return;
        var icon = normalizeLineIcon(svgText, getOptions());
        lastPrepared = null;
        lastImageAbsPath = "";
        lastImageDataURL = "";
        lastTracedResult = null;
        lastIconSVG = icon;
        lastGeneratedSVG = icon.svgContent;
        lastTracedName = name;
        showSVG(icon.svgContent);
        els.previewStats.textContent = iconFullName + " • " + icon.strokeWidth + "pt";

        if (csInterface.isInCEP()) {
          openLineIcon(icon, name, function (res) {
            if (revision === previewRevision) els.penIconStatus.textContent = res;
            log("Pen-Tool Icon (" + iconFullName + "): " + res);
          });
        } else {
          els.penIconStatus.textContent = "Icon ready. Click Save Preview SVG to download.";
        }
      })
      .catch(function (err) {
        if (revision === previewRevision) els.penIconStatus.textContent = err.message;
      });
  }

  function searchPenToolIcons() {
    var revision = ++searchRevision;
    var q = els.penIconQuery ? els.penIconQuery.value.trim() : "";
    if (!q) {
      if (els.penIconStatus) els.penIconStatus.textContent = "Type an icon keyword (e.g. globe, mail, home, lock, cart, user).";
      return;
    }
    var prefixes = els.penIconPack ? els.penIconPack.value : "lucide,tabler,feather,iconoir";
    if (els.penIconStatus) els.penIconStatus.textContent = "Searching pure Pen-Tool stroke icons for \"" + q + "\"...";
    if (els.penIconResults) els.penIconResults.innerHTML = "";

    var path = "/search?query=" + encodeURIComponent(q) + "&limit=40&prefixes=" + encodeURIComponent(prefixes);
    iconRequest(path)
      .then(JSON.parse)
      .then(function (data) {
        if (revision !== searchRevision) return;
        var icons = (data && Array.isArray(data.icons) ? data.icons : []).filter(function (id) {
          return typeof id === "string" && /^[a-z0-9-]+:[a-z0-9-]+$/.test(id) &&
            !/(^|[-:])(filled|solid|duotone)(-|$)/.test(id);
        }).slice(0, 24);
        if (!icons.length) {
          if (els.penIconStatus) els.penIconStatus.textContent = "No pure-stroke icons found for \"" + q + "\". Try a simpler English word.";
          return;
        }
        if (els.penIconStatus) els.penIconStatus.textContent = "Found " + icons.length + " Pen-Tool icons. Click any icon to insert directly into Illustrator!";
        icons.forEach(function (ic) {
          var parts = ic.split(":");
          var btn = document.createElement("button");
          btn.type = "button";
          btn.title = ic + " (Click to insert into Illustrator)";
          btn.style.cssText = "background:#ffffff;border:1px solid #334155;border-radius:6px;padding:6px;cursor:pointer;display:flex;align-items:center;justify-content:center;height:40px;";
          var img = document.createElement("img");
          img.src = "https://api.iconify.design/" + encodeURIComponent(parts[0]) + "/" + encodeURIComponent(parts[1]) + ".svg?color=%230f172a";
          img.alt = ic;
          img.onerror = function () {
            var index = Number(img.getAttribute("data-backup") || 0) + 1;
            if (index >= iconHosts.length) return;
            img.setAttribute("data-backup", index);
            img.src = iconHosts[index] + "/" + parts[0] + "/" + parts[1] + ".svg?color=%230f172a";
          };
          img.style.cssText = "width:24px;height:24px;pointer-events:none;";
          btn.appendChild(img);
          btn.addEventListener("click", function () { insertIconifySVG(ic); });
          els.penIconResults.appendChild(btn);
        });
      })
      .catch(function (err) {
        if (revision === searchRevision) els.penIconStatus.textContent = "Search failed (check internet): " + err.message;
      });
  }

  if (els.btnPenIconSearch) els.btnPenIconSearch.addEventListener("click", searchPenToolIcons);
  if (els.penIconQuery) {
    els.penIconQuery.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); searchPenToolIcons(); }
    });
  }

  // ==========================================================================
  // 2. IMAGE LOADING & AUTO-CROPPING HELPERS
  // ==========================================================================
  function loadImagePrepared(src) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        try {
          var maxDim = Math.max(img.width, img.height);
          var scale = maxDim < 96 ? 2 : Math.min(1, 1600 / maxDim);
          var w = Math.max(1, Math.round(img.width * scale));
          var h = Math.max(1, Math.round(img.height * scale));
          var cv = document.createElement("canvas");
          cv.width = w; cv.height = h;
          var ctx = cv.getContext("2d");
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, w, h);
          resolve({
            imgData: ctx.getImageData(0, 0, w, h),
            dataUrl: cv.toDataURL("image/png"),
            canvas: cv,
            width: w,
            height: h,
            sourceWidth: img.width,
            sourceHeight: img.height
          });
        } catch (err) { reject(new Error("Could not prepare image: " + err.message)); }
      };
      img.onerror = function () { reject(new Error("Could not decode image.")); };
      img.src = src;
    });
  }

  function fileToDataURL(file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function (e) { resolve(e.target.result); };
      r.onerror = function () { reject(new Error("File read failed")); };
      r.readAsDataURL(file);
    });
  }

  function cepFileToDataURL(absPath) {
    var ext = absPath.split(".").pop().toLowerCase();
    var mime = ext === "png" || ext === "webp" || ext === "bmp" ? "image/" + ext : "image/jpeg";
    if (nodeFS) {
      try {
        var buf = nodeFS.readFileSync(absPath);
        return "data:" + mime + ";base64," + buf.toString("base64");
      } catch (e) {}
    }
    if (window.cep && window.cep.fs && window.cep.fs.readFile) {
      var rf = window.cep.fs.readFile(absPath, window.cep.encoding.Base64);
      if (rf && rf.err === 0 && rf.data) return "data:" + mime + ";base64," + rf.data;
    }
    return "file:///" + absPath.replace(/\\/g, "/").replace(/^\/+/, "");
  }

  function writeTempPNGForIllustrator(dataUrl, baseName) {
    var b64 = dataUrl.split(",")[1];
    var fname = "dm_trace_" + baseName.replace(/[^A-Za-z0-9_]/g, "_").slice(0, 64) + "_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8) + ".png";
    if (nodeFS && nodeOS && nodePath) {
      var tmpPath = nodePath.join(nodeOS.tmpdir(), fname);
      nodeFS.writeFileSync(tmpPath, _req("buffer").Buffer.from(b64, "base64"));
      return tmpPath;
    }
    if (window.cep && window.cep.fs && sourceFolderPath) {
      var fallbackPath = joinPath(sourceFolderPath, "_" + fname);
      var result = window.cep.fs.writeFile(fallbackPath, b64, window.cep.encoding.Base64);
      if (result && result.err === 0) return fallbackPath;
    }
    return "";
  }

  // ==========================================================================
  // 3. ENGINE 1: AI PEN-TOOL REDRAW (GOOGLE GEMINI FREE API)
  // ==========================================================================
  function cropIconToBase64(srcCanvas, bbox) {
    var pad = Math.max(10, Math.round(Math.max(bbox.w, bbox.h) * 0.12));
    var sx = Math.max(0, Math.floor(bbox.x - pad));
    var sy = Math.max(0, Math.floor(bbox.y - pad));
    var sw = Math.min(srcCanvas.width - sx, Math.ceil(bbox.w + pad * 2));
    var sh = Math.min(srcCanvas.height - sy, Math.ceil(bbox.h + pad * 2));
    var size = 256;
    var cv = document.createElement("canvas");
    cv.width = size; cv.height = size;
    var ctx = cv.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, size, size);
    var scale = Math.min((size - 24) / Math.max(1, sw), (size - 24) / Math.max(1, sh));
    var dw = sw * scale, dh = sh * scale;
    ctx.drawImage(srcCanvas, sx, sy, sw, sh, (size - dw) / 2, (size - dh) / 2, dw, dh);
    return cv.toDataURL("image/png").split(",")[1];
  }

  function callGeminiSingleIconSVG(base64Png, model, apiKey, strokeColor, strokeWidth) {
    var sw = strokeWidth > 0 ? strokeWidth : 4;
    var prompt =
      "You are a senior Adobe Illustrator Pen-Tool icon designer. " +
      "Redraw this icon from scratch as a clean, minimal-anchor, symmetrical single-line vector stroke SVG on viewBox=\"0 0 100 100\". " +
      "STRICT RULES:\n" +
      "1. Output ONLY raw <svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 100 100\">...</svg> with NO markdown fences and NO explanation.\n" +
      "2. Use ONLY pure stroke geometry: <circle>, <ellipse>, <rect rx=\"...\">, <line>, <polyline>, <polygon>, and clean minimal-anchor cubic Bezier <path d=\"M... C...\">.\n" +
      "3. Every element MUST have fill=\"none\" stroke=\"" + strokeColor + "\" stroke-width=\"" + sw + "\" stroke-linecap=\"round\" stroke-linejoin=\"round\".\n" +
      "4. NEVER trace outlines as filled shapes, NEVER add background rectangles, and keep lines ruler-straight and curves Pen-Tool smooth.";

    var endpoint = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(apiKey);
    var bodyStr = JSON.stringify({
      contents: [{
        parts: [
          { text: prompt },
          { inline_data: { mime_type: "image/png", data: base64Png } }
        ]
      }],
      generationConfig: { temperature: 0.1 }
    });
    return cepHttpRequest(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Content-Length": String(bodyStr.length) },
      body: bodyStr
    }).then(function (r) {
      if (!r.ok) throw new Error("Gemini API HTTP " + r.status + ": " + (r.text || "").slice(0, 140));
      return JSON.parse(r.text);
    }).then(function (j) {
      var txt = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts[0].text) || "";
      txt = txt.replace(/```[a-z]*\s*/gi, "").replace(/```/g, "").trim();
      var m = txt.match(/<svg[\s\S]*?<\/svg>/i);
      if (!m) throw new Error("Gemini did not return valid SVG markup.");
      return m[0];
    });
  }

  function extractInnerSVG(svgStr) {
    var m = svgStr.match(/<svg[^>]*>([\s\S]*?)<\/svg>/i);
    return m ? m[1].trim() : "";
  }

  function callGeminiPenToolRedraw(prep, traced, opts) {
    var key = els.geminiKey ? els.geminiKey.value.trim() : "";
    if (!key) {
      return Promise.reject(new Error("Paste your free Google Gemini API key (aistudio.google.com/apikey) first!"));
    }
    var model = els.geminiModel ? els.geminiModel.value : "gemini-2.5-flash";
    var color = opts.strokeColor || "#000000";
    var sw = opts.strokeWidth > 0 ? opts.strokeWidth : 2.5;

    // Collect icon bounding boxes (or treat entire image as 1 icon if single)
    var boxes = [];
    if (traced && traced.icons && traced.icons.length > 1 && traced.icons.length <= 25) {
      traced.icons.forEach(function (ic) {
        if (ic.bbox && ic.bbox.w >= 16 && ic.bbox.h >= 16) boxes.push(ic.bbox);
      });
    }
    if (boxes.length === 0) {
      boxes.push({ x: 0, y: 0, w: prep.width, h: prep.height });
    }

    var groups = [];
    var idx = 0;

    function runNext() {
      if (idx >= boxes.length) {
        var masterSvg =
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + prep.width + ' ' + prep.height +
          '" width="' + prep.width + '" height="' + prep.height + '">\n' +
          groups.join("\n") + '\n</svg>';
        return Promise.resolve(masterSvg);
      }
      var b = boxes[idx];
      var num = idx + 1;
      log("  -> Gemini Pen-Tool redrawing Icon_" + num + "/" + boxes.length + "...");
      var b64 = cropIconToBase64(prep.canvas, b);
      var iconSW = Math.max(1.5, Math.min(8, Math.round((sw * (100 / Math.max(40, Math.max(b.w, b.h)))) * 10) / 10));
      return callGeminiSingleIconSVG(b64, model, key, color, iconSW).then(function (svg) {
        var inner = extractInnerSVG(svg);
        var scale = Math.min(b.w, b.h) / 100;
        var ox = (b.x + (b.w - 100 * scale) / 2).toFixed(2);
        var oy = (b.y + (b.h - 100 * scale) / 2).toFixed(2);
        groups.push('  <g id="Icon_' + num + '" transform="translate(' + ox + ',' + oy + ') scale(' + scale.toFixed(4) + ')">\n    ' + inner + '\n  </g>');
        idx++;
        return runNext();
      });
    }

    return runNext();
  }

  // ==========================================================================
  // 4. NATIVE ILLUSTRATOR, VTRACER & CLOUD AI BRIDGES
  // ==========================================================================
  function sendSchneiderToAI(result, title, savePath, keepOpen) {
    return new Promise(function (resolve, reject) {
      var payload = {
        title: title, width: result.width, height: result.height,
        strokeWidth: result.strokeWidth, strokeColor: result.strokeColor,
        icons: result.icons, savePath: savePath || "", keepOpen: !!keepOpen
      };
      csInterface.evalScript("dmCreateStrokeVectorAI('" + escJSX(payload) + "')", function (res) {
        if (res && res.indexOf("OK:") === 0) resolve(res);
        else reject(new Error(res || "Illustrator did not respond."));
      });
    });
  }

  function openFilledOutline(prep, originalPath, title, opts, saveAiPath, saveSvgPath, keepOpen) {
    return Promise.resolve().then(function () {
      var tempPath = writeTempPNGForIllustrator(prep.dataUrl, title);
      var imagePath = tempPath || originalPath;
      if (!imagePath) throw new Error("Could not prepare image for Illustrator.");
      return new Promise(function (resolve, reject) {
        var payload = {
          imagePath: imagePath, title: title, threshold: opts.threshold,
          saveAiPath: saveAiPath, saveSvgPath: saveSvgPath, keepOpen: keepOpen
        };
        csInterface.evalScript("dmExactOutlineTraceAI('" + escJSX(payload) + "')", function (res) {
          if (tempPath) {
            try {
              if (nodeFS) nodeFS.unlinkSync(tempPath);
              else if (window.cep.fs.deleteFile) window.cep.fs.deleteFile(tempPath);
            } catch (err) {}
          }
          if (res && res.indexOf("OK:") === 0) resolve(res);
          else reject(new Error(res || "Illustrator did not respond."));
        });
      });
    });
  }

  function runLocalVTracer(inputImgPath, outputSvgPath, colorMode) {
    return new Promise(function (resolve, reject) {
      var _req = (typeof window.cep_node !== "undefined" && window.cep_node.require)
        ? window.cep_node.require
        : (typeof require === "function" ? require : null);
      if (!_req) {
        reject(new Error("VTracer local engine requires running inside Adobe Illustrator CEP."));
        return;
      }
      var cp = _req("child_process");
      var cm = colorMode === "color" ? "color" : "binary";
      var pyCode = "import sys, vtracer; vtracer.convert_image_to_svg_py(sys.argv[1], sys.argv[2], colormode=sys.argv[3], mode='spline', filter_speckle=4)";

      cp.execFile("python", ["-c", pyCode, inputImgPath, outputSvgPath, cm], { timeout: 60000 }, function (err) {
        if (!err) { resolve(outputSvgPath); return; }
        cp.execFile("py", ["-c", pyCode, inputImgPath, outputSvgPath, cm], { timeout: 60000 }, function (err2) {
          if (!err2) { resolve(outputSvgPath); return; }
          cp.execFile("vtracer", ["--input", inputImgPath, "--output", outputSvgPath, "--colormode", cm, "--mode", "spline", "--filter-speckle", "4"], { timeout: 60000 }, function (err3) {
            if (!err3) { resolve(outputSvgPath); return; }
            reject(new Error("VTracer not installed yet. Run: pip install vtracer and try again."));
          });
        });
      });
    });
  }

  function callCloudAIVectorize(dataUrl) {
    var provider = els.cloudProv ? els.cloudProv.value : "recraft";
    var key = els.cloudKey ? els.cloudKey.value.trim() : "";
    if (!key) return Promise.reject(new Error("Enter your Recraft or Vectorizer.AI API key first."));

    var parts = dataUrl.split(",");
    var bin = atob(parts[1]);
    var arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    var blob = new Blob([arr], { type: "image/png" });
    var fd = new FormData();

    if (provider === "recraft") {
      fd.append("file", blob, "icon.png");
      return fetch("https://external.api.recraft.ai/v1/images/vectorize", {
        method: "POST",
        headers: { "Authorization": "Bearer " + key },
        body: fd
      }).then(function (r) {
        if (!r.ok) throw new Error("Recraft API error (" + r.status + ")");
        return r.json();
      }).then(function (j) {
        if (!j.image || !j.image.url) throw new Error("No SVG URL returned by Recraft.");
        return fetch(j.image.url).then(function (r2) { return r2.text(); });
      });
    } else {
      fd.append("image", blob, "icon.png");
      fd.append("output.file_format", "svg");
      var auth = key.indexOf(":") >= 0 ? ("Basic " + btoa(key)) : ("Bearer " + key);
      return fetch("https://vectorizer.ai/api/v1/vectorize", {
        method: "POST",
        headers: { "Authorization": auth },
        body: fd
      }).then(function (r) {
        if (!r.ok) throw new Error("Vectorizer.AI error (" + r.status + ")");
        return r.text();
      });
    }
  }

  function renderPreview(result, name) {
    lastTracedResult = result;
    lastTracedName = name;
    lastIconSVG = null;
    lastGeneratedSVG = result.pathCount ? StrokeTracer.toSVG(result) : "";
    if (lastGeneratedSVG) showSVG(lastGeneratedSVG);
    else els.previewBox.textContent = "No ink detected. Adjust Threshold or Invert Ink.";
    var thickness = result.minStrokeWidth === result.maxStrokeWidth ?
      result.minStrokeWidth + "px" : result.minStrokeWidth + "–" + result.maxStrokeWidth + "px";
    els.previewStats.textContent = result.pathCount ?
      result.iconCount + " icon(s) • " + result.pathCount + " paths • " + thickness : "";
  }

  var lastPrepared = null;
  var refreshTimer;
  var sourceTraceCache = null;

  function traceSource(prep, opts) {
    var scaleX = prep.sourceWidth / prep.width, scaleY = prep.sourceHeight / prep.height;
    if (scaleX === 1 && scaleY === 1) {
      return StrokeTracer.traceImageData(prep.imgData, opts);
    }
    var scale = Math.max(prep.sourceWidth, prep.sourceHeight) / Math.max(prep.width, prep.height);
    var traceOpts = Object.assign({}, opts, {
      mergeGap: opts.mergeGap / scale,
      smoothness: opts.smoothness / scale
    });
    var result = StrokeTracer.traceImageData(prep.imgData, traceOpts);
    result.width = prep.sourceWidth;
    result.height = prep.sourceHeight;
    result.autoStrokeWidth = Math.round(result.autoStrokeWidth * scale * 100) / 100;
    result.strokeWidth = Math.round(result.strokeWidth * scale * 100) / 100;
    result.minStrokeWidth = Math.round(result.minStrokeWidth * scale * 100) / 100;
    result.maxStrokeWidth = Math.round(result.maxStrokeWidth * scale * 100) / 100;
    result.icons.forEach(function (icon) {
      icon.paths.forEach(function (path) {
        if (path.strokeWidth) path.strokeWidth = Math.round(path.strokeWidth * scale * 100) / 100;
        path.anchors.forEach(function (anchor) {
          [anchor.p, anchor.l, anchor.r].forEach(function (point) {
            point[0] *= scaleX;
            point[1] *= scaleY;
          });
        });
      });
    });
    return result;
  }

  function tracePrepared(prep, opts) {
    if (opts.engine !== "vec_to_stroke") return StrokeTracer.traceImageData(prep.imgData, opts);
    var signature = [opts.threshold, opts.smoothness, opts.mergeGap, opts.invert].join("|");
    if (!sourceTraceCache || sourceTraceCache.prep !== prep || sourceTraceCache.signature !== signature) {
      var source = traceSource(prep, Object.assign({}, opts, { strokeWidth: 0, strokeScale: 1 }));
      sourceTraceCache = { prep: prep, signature: signature, result: source };
    }
    var original = sourceTraceCache.result;
    function weight(width) {
      return Math.max(0.1, Math.round((opts.strokeWidth || width) * opts.strokeScale * 100) / 100);
    }
    return Object.assign({}, original, {
      strokeColor: opts.strokeColor,
      strokeWidth: weight(original.strokeWidth),
      minStrokeWidth: original.pathCount ? weight(original.minStrokeWidth) : 0,
      maxStrokeWidth: original.pathCount ? weight(original.maxStrokeWidth) : 0,
      icons: original.icons.map(function (icon) {
        return Object.assign({}, icon, {
          paths: icon.paths.map(function (path) {
            return Object.assign({}, path, { strokeWidth: weight(path.strokeWidth || original.strokeWidth) });
          })
        });
      })
    });
  }

  function setImagePreview(prep, name, path, opts) {
    lastPrepared = prep;
    lastImageAbsPath = path;
    lastImageDataURL = prep.dataUrl;
    var traced = tracePrepared(prep, opts);
    renderPreview(traced, name);
    return traced;
  }

  function loadPreview(source, name, path) {
    var revision = ++previewRevision;
    lastPrepared = lastTracedResult = lastIconSVG = null;
    lastImageAbsPath = lastImageDataURL = lastGeneratedSVG = "";
    els.previewStats.textContent = "";
    els.previewBox.textContent = "Loading image…";
    return Promise.resolve(source).then(loadImagePrepared).then(function (prep) {
      if (revision !== previewRevision) return;
      var traced = setImagePreview(prep, name, path, getOptions());
      log("Loaded " + name + " (" + traced.pathCount + " stroke paths).");
    }).catch(function (err) {
      if (revision !== previewRevision) return;
      els.previewBox.textContent = err.message;
      log("Preview error: " + err.message);
    });
  }

  function schedulePreviewRefresh() {
    clearTimeout(refreshTimer);
    if (!lastPrepared || isRunning) return;
    refreshTimer = setTimeout(refreshRasterPreview, 150);
    previewRevision++;
  }

  function refreshRasterPreview() {
    if (!refreshTimer) return;
    clearTimeout(refreshTimer);
    refreshTimer = null;
    if (!lastPrepared || isRunning) return;
    try {
      renderPreview(tracePrepared(lastPrepared, getOptions()), lastTracedName);
    } catch (err) {
      log("Preview error: " + err.message);
    }
  }

  [els.engine, els.threshold, els.smooth, els.weight, els.thickness, els.mergeGap, els.color, els.invert].forEach(function (control) {
    if (!control) return;
    control.addEventListener("input", schedulePreviewRefresh);
    control.addEventListener("change", schedulePreviewRefresh);
  });

  // ==========================================================================
  // 5. SOURCE FOLDER & SINGLE IMAGE LOADERS
  // ==========================================================================
  function loadImagePath(path) {
    var name = path.split(/[\\/]/).pop().replace(/\.[^.]+$/, "");
    loadPreview(cepFileToDataURL(path), name, path);
  }

  els.btnSelectFolder.addEventListener("click", function () {
    if (isRunning) return;
    if (csInterface.isInCEP() && window.cep && window.cep.fs && typeof window.cep.fs.showOpenDialogEx === "function") {
      var res = window.cep.fs.showOpenDialogEx(false, true, "Select Source Folder with Raster Icons (PNG/JPG)", "", []);
      if (!res || res.err !== 0 || !res.data || !res.data.length) return;
      sourceFolderPath = res.data[0];
      cepFileList = listRasterFilesInFolder(sourceFolderPath);
      els.folderInfo.textContent = sourceFolderPath + "  (" + cepFileList.length + " raster image(s) ready)";
      clearLog();
      log("Selected Source Folder: " + sourceFolderPath);
      log("Found " + cepFileList.length + " raster image(s).");

      if (cepFileList.length > 0) {
        loadImagePath(cepFileList[0]);
      }
    } else {
      els.browserFolderInput.click();
    }
  });

  els.browserFolderInput.addEventListener("change", function (e) {
    if (isRunning) return;
    var files = Array.prototype.slice.call(e.target.files || []);
    browserFileList = files.filter(function (f) { return /\.(png|jpe?g|webp|bmp)$/i.test(f.name) && !/_stroke\./i.test(f.name); });
    browserFileList.sort(function (a, b) { return a.name.localeCompare(b.name); });
    els.folderInfo.textContent = "Selected " + browserFileList.length + " raster image(s) (Browser Preview Mode)";
    clearLog();
    log("Loaded " + browserFileList.length + " image(s) in Browser Preview.");
    if (browserFileList.length > 0) {
      var first = browserFileList[0];
      loadPreview(fileToDataURL(first), first.name.replace(/\.[^.]+$/, ""), "");
    }
  });

  var btnSingleTest = document.getElementById("btnStrokeSingleTest");
  if (btnSingleTest) {
    btnSingleTest.addEventListener("click", function () {
      if (isRunning) return;
      if (csInterface.isInCEP() && window.cep && window.cep.fs && typeof window.cep.fs.showOpenDialogEx === "function") {
        try {
          var res = window.cep.fs.showOpenDialogEx(false, false, "Select Raster Icon Image", sourceFolderPath || "",
            ["png", "jpg", "jpeg", "webp", "bmp"], "Raster images (*.png;*.jpg;*.jpeg;*.webp;*.bmp)");
          if (res && res.err === 0) {
            if (res.data && res.data.length) loadImagePath(res.data[0]);
            return;
          }
          log("Illustrator file chooser unavailable. Opening the panel file picker.");
        } catch (err) {
          log("Illustrator file chooser failed: " + err.message);
        }
      }
      els.singleImgInput.value = "";
      els.singleImgInput.click();
    });
  }

  els.singleImgInput.addEventListener("change", function (e) {
    if (isRunning) return;
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    e.target.value = "";
    loadPreview(fileToDataURL(f), f.name.replace(/\.[^.]+$/, ""), f.path || "");
  });

  els.threshold.addEventListener("input", function () { els.threshVal.textContent = els.threshold.value; });
  els.smooth.addEventListener("input", function () { els.smoothVal.textContent = els.smooth.value; });
  els.thickness.addEventListener("input", function () { els.thicknessVal.textContent = els.thickness.value + "%"; });
  els.matchWidth.addEventListener("click", function () {
    els.thickness.value = "100";
    els.weight.value = "0";
    els.thicknessVal.textContent = "100%";
    schedulePreviewRefresh();
  });

  // ==========================================================================
  // 6. OPEN SINGLE PREVIEW IN ILLUSTRATOR (ALL 6 ENGINES)
  // ==========================================================================
  els.btnOpenSingleAI.addEventListener("click", function () {
    if (isRunning) return;
    if (!csInterface.isInCEP()) { log("Open this panel inside Illustrator to create an .AI document."); return; }
    if (lastIconSVG) {
      openLineIcon(lastIconSVG, lastTracedName, function (r) { log(r); });
      return;
    }
    if (!lastPrepared) { log("Load a folder or test image first."); return; }
    refreshRasterPreview();
    var opts = getOptions();
    if (opts.engine === "vec_to_stroke") {
      if (!lastTracedResult.pathCount) { log("No stroke paths to open. Check Threshold and Invert Ink."); return; }
      sendSchneiderToAI(lastTracedResult, lastTracedName + "_stroke", "", true)
        .then(function (res) { log(res); })
        .catch(function (err) { log("Illustrator: " + err.message); });
      return;
    }

    if (opts.engine === "gemini_pentool") {
      if (!lastPrepared) { log("ERROR: Load a test image first."); return; }
      var geminiRevision = previewRevision, geminiName = lastTracedName, geminiPrep = lastPrepared;
      log("Starting AI Pen-Tool Redraw (Gemini Free API) on " + lastTracedName + "...");
      callGeminiPenToolRedraw(lastPrepared, lastTracedResult, opts).then(function (svgText) {
        if (geminiRevision !== previewRevision) return;
        lastGeneratedSVG = svgText;
        showSVG(svgText);
        els.previewStats.textContent = "Gemini Pen-Tool SVG Ready!";
        if (csInterface.isInCEP()) {
          csInterface.evalScript("dmInsertStrokeSVGToActiveDoc('" + escJSX({
            svgContent: svgText,
            title: geminiName + "_PenTool",
            name: geminiName + "_PenTool",
            width: geminiPrep.width,
            height: geminiPrep.height,
            strokeColor: opts.strokeColor || "#000000",
            strokeWidth: opts.strokeWidth > 0 ? opts.strokeWidth : 2,
            newDoc: true
          }) + "')", function (r) { log("Gemini Pen-Tool -> Illustrator: " + r); });
        } else {
          log("Preview updated! Click Save Preview SVG to download.");
        }
      }).catch(function (err) { log("Gemini Pen-Tool ERROR: " + err.message); });
      return;
    }

    if (opts.engine === "vtracer_bw" || opts.engine === "vtracer_color") {
      var vtIn = lastImageAbsPath || (lastImageDataURL ? writeTempPNGForIllustrator(lastImageDataURL, lastTracedName) : "");
      if (!vtIn) { log("ERROR: Load a test image first."); return; }
      var vtOut = getTempPath("d360_vtracer_" + lastTracedName + ".svg");
      var cmode = opts.engine === "vtracer_color" ? "color" : "binary";
      log("Running VTracer (" + cmode + " spline) on " + lastTracedName + "...");
      runLocalVTracer(vtIn, vtOut, cmode).then(function (svgP) {
        csInterface.evalScript("dmImportSVGAndSaveAI('" + escJSX({ svgPath: svgP, saveAiPath: "", keepOpen: true }) + "')", function (r) { log("VTracer -> Illustrator: " + r); });
      }).catch(function (err) { log("VTracer ERROR: " + err.message); });
      return;
    }

    if (opts.engine === "cloud_ai") {
      if (!lastImageDataURL) { log("ERROR: Load a test image first."); return; }
      var cloudRevision = previewRevision, cloudName = lastTracedName;
      log("Sending image to Cloud AI Vectorizer API...");
      callCloudAIVectorize(lastImageDataURL).then(function (svgText) {
        if (cloudRevision !== previewRevision) return;
        lastGeneratedSVG = svgText;
        showSVG(svgText);
        var tmpSvg = getTempPath("d360_cloud_" + cloudName + ".svg");
        writeTextFile(tmpSvg, svgText);
        if (csInterface.isInCEP()) {
          csInterface.evalScript("dmImportSVGAndSaveAI('" + escJSX({ svgPath: tmpSvg, saveAiPath: "", keepOpen: true }) + "')", function (r) { log("Cloud AI -> Illustrator: " + r); });
        } else {
          log("Cloud AI SVG ready! Click Save Preview SVG.");
        }
      }).catch(function (err) { log("Cloud AI ERROR: " + err.message); });
      return;
    }

    if (opts.engine === "exact_outline") {
      openFilledOutline(lastPrepared, lastImageAbsPath, lastTracedName + "_outline", opts, "", "", true)
        .then(function (res) { log("Illustrator: " + res); })
        .catch(function (err) { log("Illustrator: " + err.message); });
    }
  });

  // Save Preview SVG with Native Save As dialog
  els.btnDownloadSingleSVG.addEventListener("click", function () {
    refreshRasterPreview();
    var svg = lastGeneratedSVG;
    if (!svg) { log("Load or generate an icon preview first."); return; }
    var fname = lastTracedName + "_pentool_stroke.svg";
    if (csInterface.isInCEP() && window.cep && window.cep.fs && window.cep.fs.showSaveDialogEx) {
      var res = window.cep.fs.showSaveDialogEx("Save Editable Stroke SVG", sourceFolderPath || "", ["svg"], fname, "SVG File (*.svg)");
      if (res && res.err === 0 && res.data) {
        var p = res.data.toLowerCase().endsWith(".svg") ? res.data : (res.data + ".svg");
        try {
          writeTextFile(p, svg);
          log("Saved preview SVG: " + p);
        } catch (err) { log("SVG save failed: " + err.message); }
      }
    } else {
      var blob = new Blob([svg], { type: "image/svg+xml" });
      var a = document.createElement("a");
      var url = URL.createObjectURL(blob);
      a.href = url; a.download = fname; a.click();
      setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
      log("Downloaded: " + fname);
    }
  });

  // ==========================================================================
  // 7. AUTOMATIC BATCH FOLDER PROCESSOR (CLEAN UNIFIED ROUTER FOR ALL 6 ENGINES)
  // ==========================================================================
  els.btnStartBatch.addEventListener("click", function () {
    if (isRunning) return;
    var inCEP = csInterface.isInCEP() && cepFileList.length > 0;
    var total = inCEP ? cepFileList.length : browserFileList.length;
    if (total === 0) {
      log("ERROR: Select a Source Folder containing PNG/JPG images first.");
      return;
    }

    ++previewRevision;
    isRunning = true;
    els.btnStartBatch.disabled = true;
    els.progressBar.classList.add("show");
    els.progressFill.style.width = "0%";
    clearLog();

    var fmt = els.format.value;
    var opts = getOptions();
    if (!inCEP && opts.engine !== "vec_to_stroke") {
      isRunning = false;
      els.btnStartBatch.disabled = false;
      els.progressBar.classList.remove("show");
      log("Browser batch supports the offline centerline SVG engine. Use Illustrator for other batch engines.");
      return;
    }
    var keepOpen = els.keepOpen.checked;
    log("Batch Started: " + total + " image(s) | Engine: " + opts.engine.toUpperCase() + " | Format: " + fmt.toUpperCase());

    var idx = 0, failures = 0;
    var inputs = (inCEP ? cepFileList : browserFileList).slice();
    var folder = sourceFolderPath;
    var usedNames = Object.create(null);
    var outputNames = inputs.map(function (file) {
      var name = inCEP ? file.split(/[\\/]/).pop() : file.name;
      var base = name.replace(/\.[^.]+$/, "");
      var candidate = base, suffix = 2;
      while (usedNames[candidate.toLowerCase()]) candidate = base + "_" + suffix++;
      usedNames[candidate.toLowerCase()] = true;
      return candidate;
    });
    function processNext() {
      if (idx >= total) {
        isRunning = false;
        els.btnStartBatch.disabled = false;
        els.progressFill.style.width = "100%";
        log("Batch finished. " + (total - failures) + " converted, " + failures + " failed." + (inCEP ? "" : " Browser output is SVG only."));
        return;
      }

      var currentNum = idx + 1;
      els.progressFill.style.width = Math.round((idx / total) * 100) + "%";

      if (inCEP) {
        var absPath = inputs[idx];
        var baseName = outputNames[idx];
        var outSvgPath = (fmt === "svg" || fmt === "both") ? joinPath(folder, baseName + "_stroke.svg") : "";
        var outAiPath = (fmt === "ai" || fmt === "both") ? joinPath(folder, baseName + "_stroke.ai") : "";

        log("[" + currentNum + "/" + total + "] " + baseName + "...");

        loadImagePrepared(cepFileToDataURL(absPath))
          .then(function (prep) {
            var traced = setImagePreview(prep, baseName, absPath, opts);

            if (opts.engine === "gemini_pentool") {
              return callGeminiPenToolRedraw(prep, traced, opts).then(function (svgText) {
                var savedSvg = outSvgPath || getTempPath("d360_gp_" + baseName + ".svg");
                writeTextFile(savedSvg, svgText);
                if (outSvgPath) log("  -> Gemini Pen-Tool Saved SVG: " + baseName + "_stroke.svg");
                if (outAiPath) {
                  return new Promise(function (res2, reject) {
                    csInterface.evalScript("dmInsertStrokeSVGToActiveDoc('" + escJSX({
                      svgPath: savedSvg, title: baseName + "_PenTool", name: baseName + "_PenTool",
                      width: prep.width, height: prep.height,
                      strokeColor: opts.strokeColor || "#000000",
                      strokeWidth: opts.strokeWidth > 0 ? opts.strokeWidth : 2,
                      newDoc: true, saveAiPath: outAiPath, keepOpen: keepOpen
                    }) + "')", function (r) {
                      if (!r || r.indexOf("OK:") !== 0) { reject(new Error(r || "Illustrator did not respond.")); return; }
                      log("  -> " + r);
                      res2();
                    });
                  });
                }
              });
            } else if (opts.engine === "vtracer_bw" || opts.engine === "vtracer_color") {
              var vtSvg = outSvgPath || getTempPath("d360_vt_" + baseName + ".svg");
              var vMode = opts.engine === "vtracer_color" ? "color" : "binary";
              return runLocalVTracer(absPath, vtSvg, vMode).then(function () {
                if (outSvgPath) log("  -> VTracer Saved SVG: " + baseName + "_stroke.svg");
                if (outAiPath) {
                  return new Promise(function (res2, reject) {
                    csInterface.evalScript("dmImportSVGAndSaveAI('" + escJSX({ svgPath: vtSvg, saveAiPath: outAiPath, keepOpen: keepOpen }) + "')", function (r) {
                      if (!r || r.indexOf("OK:") !== 0) { reject(new Error(r || "Illustrator did not respond.")); return; }
                      log("  -> " + r);
                      res2();
                    });
                  });
                }
              });
            } else if (opts.engine === "cloud_ai") {
              return callCloudAIVectorize(prep.dataUrl).then(function (svgText) {
                var savedSvg = outSvgPath || getTempPath("d360_cl_" + baseName + ".svg");
                writeTextFile(savedSvg, svgText);
                if (outSvgPath) log("  -> Cloud AI Saved SVG: " + baseName + "_stroke.svg");
                if (outAiPath) {
                  return new Promise(function (res2, reject) {
                    csInterface.evalScript("dmImportSVGAndSaveAI('" + escJSX({ svgPath: savedSvg, saveAiPath: outAiPath, keepOpen: keepOpen }) + "')", function (r) {
                      if (!r || r.indexOf("OK:") !== 0) { reject(new Error(r || "Illustrator did not respond.")); return; }
                      log("  -> " + r);
                      res2();
                    });
                  });
                }
              });
            } else if (opts.engine === "exact_outline") {
              return openFilledOutline(prep, absPath, baseName + "_outline", opts, outAiPath, outSvgPath, keepOpen)
                .then(function (res) { log("  -> " + res); });
            } else {
              if (!traced.pathCount) throw new Error("No stroke paths detected. Check Threshold and Invert Ink.");
              if (outSvgPath) {
                writeTextFile(outSvgPath, StrokeTracer.toSVG(traced));
                log("  -> Saved SVG: " + baseName + "_stroke.svg");
              }
              if (outAiPath) {
                return sendSchneiderToAI(traced, baseName + "_stroke", outAiPath, keepOpen)
                  .then(function (res) { log("  -> Illustrator AI: " + res); });
              }
            }
          })
          .catch(function (err) { failures++; log("  -> ERROR on " + baseName + ": " + err.message); })
          .then(function () {
            idx++;
            setTimeout(processNext, 70);
          });
      } else {
        var fileObj = inputs[idx];
        var bName = outputNames[idx];
        log("[" + currentNum + "/" + total + "] " + fileObj.name + "...");
        fileToDataURL(fileObj).then(loadImagePrepared).then(function (prep) {
          var traced = setImagePreview(prep, bName, "", opts);
          if (!traced.pathCount) throw new Error("No stroke paths detected.");
          var blob = new Blob([StrokeTracer.toSVG(traced)], { type: "image/svg+xml" });
          var a = document.createElement("a");
          a.href = URL.createObjectURL(blob); a.download = bName + "_stroke.svg"; a.click();
          log("  -> Exported SVG: " + bName + "_stroke.svg (" + traced.iconCount + " icons)");
        }).catch(function (err) { failures++; log("  -> ERROR: " + err.message); })
          .then(function () { idx++; setTimeout(processNext, 220); });
      }
    }

    processNext();
  });

  // ==========================================================================
  // 8. 1-CLICK ILLUSTRATOR PEN-TOOL REBUILD & POLISH TOOLBAR
  // ==========================================================================
  var btnPenRebuild = document.getElementById("btnPenToolRebuild");
  var btnPolish = document.getElementById("btnPolishLayer");
  var btnUnify = document.getElementById("btnUnifyStrokes");
  var btnF2S = document.getElementById("btnFillsToStrokes");
  var btnVec2Stroke = document.getElementById("btnVecToCenterStroke");

  if (btnPenRebuild) btnPenRebuild.addEventListener("click", function () {
    var o = getOptions();
    csInterface.evalScript("dmPenToolRebuildSelection('" + escJSX({ strokeColor: o.strokeColor, strokeWidth: o.strokeWidth }) + "')", function (r) {
      log("Pen-Tool Rebuild: " + r);
    });
  });
  if (btnPolish) btnPolish.addEventListener("click", function () {
    var o = getOptions();
    csInterface.evalScript("dmPolishActiveLayer('" + escJSX({ strokeColor: o.strokeColor, strokeWidth: o.strokeWidth || 2 }) + "')", function (r) {
      log("Polish: " + r);
    });
  });
  if (btnUnify) btnUnify.addEventListener("click", function () {
    var o = getOptions();
    csInterface.evalScript("dmUnifyDocStrokes('" + escJSX({ strokeColor: o.strokeColor, strokeWidth: o.strokeWidth || 2 }) + "')", function (r) {
      log("Unify: " + r);
    });
  });
  if (btnF2S) btnF2S.addEventListener("click", function () {
    var o = getOptions();
    csInterface.evalScript("dmFillsToStrokes('" + escJSX({ strokeColor: o.strokeColor, strokeWidth: o.strokeWidth || 2 }) + "')", function (r) {
      log("Fills->Strokes: " + r);
    });
  });
  if (btnVec2Stroke) btnVec2Stroke.addEventListener("click", function () {
    var o = getOptions();
    csInterface.evalScript("dmVectorToCenterlineStroke('" + escJSX({ strokeColor: o.strokeColor, strokeWidth: o.strokeWidth }) + "')", function (r) {
      log("Vector->Stroke: " + r);
    });
  });

})();
