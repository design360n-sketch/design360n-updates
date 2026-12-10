/* Design360n v3.04 — CEP panel wiring. Full Photoshop control via ExtendScript (evalScript). */
(function () {
  var PANEL_VERSION = "3.04";
  var cs = new CSInterface();
  var $ = function (id) { return document.getElementById(id); };

  /* ---------------- LICENSE KEY + 1-PC HARDWARE DEVICE LOCK (v2.75) ---------------- */
  /* STEP: Paste your deployed Google Apps Script Web App URL below (ends with /exec) */
  var LICENSE_SERVER_URL = "https://script.google.com/macros/s/AKfycbx5HH2LS6FDoHpnKoIM9tDYfNqQ1CxXCe2iFO1MColMUSpacgwnzdO95mwoyLHFovtvvw/exec";
  var LICENSE_WORKER_URL = "https://design360n-api.design360n.workers.dev/"; /* primary: Cloudflare worker verifyKey; Apps Script fallback */
  var LICENSE_OFFLINE_GRACE_DAYS = 7;
  var LIC_STORE_KEY = "design360n_license_v273";

  function getHardwareDeviceId() {
    try {
      var osM = require("os");
      var cpM = require("child_process");
      var crM = require("crypto");
      var rawId = osM.hostname() + "|" + (osM.userInfo ? osM.userInfo().username : "user") + "|" + osM.platform() + "|" + osM.arch();
      if (process.platform === "win32") {
        try {
          var out = String(cpM.execSync("wmic csproduct get uuid", { timeout: 2500, stdio: ["ignore", "pipe", "ignore"] }) || "");
          var lines = out.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(function (x) { return x && x.toUpperCase() !== "UUID"; });
          if (lines.length > 0 && lines[0].length > 8) rawId = lines[0] + "|" + osM.hostname();
        } catch (eW) {}
      }
      return "PC-" + crM.createHash("sha256").update(rawId).digest("hex").slice(0, 14).toUpperCase();
    } catch (e) {
      var fb = "";
      try { fb = localStorage.getItem("design360n_dev_fb") || ""; } catch (e2) {}
      if (!fb) {
        fb = "PC-" + Math.random().toString(36).slice(2, 10).toUpperCase() + Date.now().toString(36).slice(-4).toUpperCase();
        try { localStorage.setItem("design360n_dev_fb", fb); } catch (e3) {}
      }
      return fb;
    }
  }

  var DEVICE_ID = getHardwareDeviceId();
  var authGate = $("authGate");
  var licKeyIn = $("licKeyInput");
  var licBtn = $("licActivateBtn");
  var licMsg = $("licMsg");
  var licChip = $("licChip");
  var licChipText = $("licChipText");
  if ($("licDevId")) $("licDevId").textContent = DEVICE_ID;

  var isSetupMode = (!LICENSE_SERVER_URL || LICENSE_SERVER_URL.indexOf("PASTE_YOUR_") === 0);
  if (isSetupMode && $("licDemoHint")) $("licDemoHint").style.display = "block";

  function setLicMsg(txt, cls) {
    if (!licMsg) return;
    licMsg.textContent = txt || "";
    licMsg.className = "auth-msg" + (cls ? (" " + cls) : "");
  }
  function unlockExtension(licObj) {
    if (authGate) authGate.classList.add("unlocked");
    if (licChipText) licChipText.textContent = (licObj && licObj.expires && licObj.expires !== "LIFETIME") ? ("Pro • " + licObj.expires) : "Pro • Active";
  }
  function lockExtension(reason) {
    if (authGate) authGate.classList.remove("unlocked");
    if (licChipText) licChipText.textContent = "Locked";
    if (reason) setLicMsg(reason, "err");
  }

  function verifyKeyOnline(key, cb) {
    var cleanKey = String(key || "").trim().toUpperCase();
    if (!cleanKey) { cb({ ok: false, reason: "Please enter your License Key." }); return; }
    if (isSetupMode) {
      if (cleanKey === "D360-DEMO-TEST") {
        cb({ ok: true, customer: "Owner Preview", expires: "LIFETIME" });
      } else {
        cb({ ok: false, reason: "Setup mode: Paste your Google Script URL in js/main.js (or use D360-DEMO-TEST)." });
      }
      return;
    }
    function appsScriptFallback() {
      var url = LICENSE_SERVER_URL + "?key=" + encodeURIComponent(cleanKey) + "&device=" + encodeURIComponent(DEVICE_ID);
      fetch(url, { method: "GET" })
        .then(function (r) { return r.text(); })
        .then(function (txt) {
          var data = null;
          try { data = JSON.parse(txt); } catch (eJ) {}
          if (data) cb(data);
          else cb({ ok: false, offline: true, reason: "License server busy. Please try again in a minute." });
        })
        .catch(function (err) { cb({ ok: false, offline: true, reason: "Network error: " + err.message }); });
    }
    fetch(LICENSE_WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ action: "verifyKey", key: cleanKey, device: DEVICE_ID, product: "photoshop" })
    })
      .then(function (r) { return r.text().then(function (txt) { return { status: r.status, txt: txt }; }); })
      .then(function (out) {
        var data = null;
        try { data = JSON.parse(out.txt); } catch (eJ) {}
        if (data && typeof data.ok === "boolean" && out.status < 500) cb(data);
        else appsScriptFallback();
      })
      .catch(function () { appsScriptFallback(); });
  }

  function initLicenseGate() {
    if (!authGate) return;
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(LIC_STORE_KEY) || "null"); } catch (e) {}
    if (saved && saved.key && saved.device === DEVICE_ID) {
      var ageDays = (Date.now() - (saved.verifiedAt || 0)) / (1000 * 60 * 60 * 24);
      if (ageDays <= LICENSE_OFFLINE_GRACE_DAYS) {
        unlockExtension(saved);
        if (!isSetupMode) {
          verifyKeyOnline(saved.key, function (res) {
            if (res && res.ok) {
              saved.verifiedAt = Date.now();
              saved.expires = res.expires || saved.expires;
              try { localStorage.setItem(LIC_STORE_KEY, JSON.stringify(saved)); } catch (eS) {}
              unlockExtension(saved);
            } else if (res && !res.offline) {
              try { localStorage.removeItem(LIC_STORE_KEY); } catch (eR) {}
              lockExtension(res.reason || "License revoked or expired.");
            }
          });
        }
        return;
      }
    }
    lockExtension("");
  }

  if (licBtn) {
    licBtn.addEventListener("click", function () {
      var k = licKeyIn ? licKeyIn.value.trim().toUpperCase() : "";
      if (!k) { setLicMsg("Enter your License Key first.", "err"); return; }
      setLicMsg("Verifying license key…");
      verifyKeyOnline(k, function (res) {
        if (res && res.ok) {
          var rec = { key: k, device: DEVICE_ID, customer: res.customer || "Pro User", expires: res.expires || "LIFETIME", verifiedAt: Date.now() };
          try { localStorage.setItem(LIC_STORE_KEY, JSON.stringify(rec)); } catch (eS) {}
          setLicMsg("License Activated! Welcome " + rec.customer + ".", "ok");
          setTimeout(function () { unlockExtension(rec); }, 350);
        } else {
          setLicMsg((res && res.reason) || "Activation failed.", "err");
        }
      });
    });
  }
  if (licKeyIn) {
    licKeyIn.addEventListener("keydown", function (ev) { if (ev.key === "Enter" && licBtn) licBtn.click(); });
  }
  if (licChip) {
    licChip.addEventListener("click", function () {
      if (authGate && !authGate.classList.contains("unlocked")) return;
      if (confirm("Deactivate / switch License Key on this PC?")) {
        try { localStorage.removeItem(LIC_STORE_KEY); } catch (e) {}
        lockExtension("Logged out. Enter a valid License Key to continue.");
      }
    });
  }
  initLicenseGate();

  /* ---------------- FREE AUTO-UPDATE via GitHub (v2.75) ---------------- */
  /* STEP: Paste your GitHub version.json Raw URL below (ends with /version.json).
     While the placeholder stays, auto-update is OFF and nothing is fetched. */
  var UPDATE_MANIFEST_URL = "https://raw.githubusercontent.com/design360n-sketch/design360n-updates/main/version.json";
  var pendingUpdate = null;

  function isUpdateConfigured() {
    return !!(UPDATE_MANIFEST_URL && UPDATE_MANIFEST_URL.indexOf("PASTE_YOUR_") !== 0 && UPDATE_MANIFEST_URL.indexOf("version.json") !== -1);
  }
  function cmpVer(a, b) {
    var pa = String(a || "0").split("."), pb = String(b || "0").split(".");
    for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
      var d = (parseInt(pa[i] || "0", 10) || 0) - (parseInt(pb[i] || "0", 10) || 0);
      if (d !== 0) return d;
    }
    return 0;
  }
  function extDir() {
    try {
      var p = decodeURIComponent(window.location.pathname || "");
      if (p.charAt(0) === "/" && /^[A-Za-z]:\//.test(p.slice(1))) p = p.slice(1);
      return p.replace(/\/index\.html$/i, "");
    } catch (e) { return ""; }
  }
  function showUpdateBanner(manifest) {
    pendingUpdate = manifest;
    if ($("updVer")) $("updVer").textContent = "v" + manifest.version;
    /* v3.04: notes compact — short summary only, full text behind Details */
    var notes = String(manifest.notes || "");
    var shortNotes = notes.length > 150 ? notes.slice(0, 147).replace(/\s+\S*$/, "") + "…" : notes;
    if ($("updNotes")) $("updNotes").textContent = shortNotes;
    if ($("updNotesFull")) { $("updNotesFull").textContent = notes; $("updNotesFull").style.display = "none"; }
    if ($("updDetailsBtn")) {
      $("updDetailsBtn").style.display = notes.length > 150 ? "" : "none";
      $("updDetailsBtn").textContent = "Details ▾";
    }
    if ($("updBanner")) $("updBanner").style.display = "flex";
    setStatus("Update available: v" + manifest.version + " — click Update Now.", "ok");
  }
  function hideUpdateBanner() {
    pendingUpdate = null;
    if ($("updBanner")) $("updBanner").style.display = "none";
  }
  function checkForUpdates(manual) {
    if (!isUpdateConfigured()) {
      if (manual) setStatus("Auto-update not set up yet — paste the GitHub version.json URL in js/main.js.", "err");
      return;
    }
    fetch(UPDATE_MANIFEST_URL, { cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (m) {
        if (!m || !m.version || !m.files) { if (manual) setStatus("Update check failed: bad version file.", "err"); return; }
        if (cmpVer(m.version, PANEL_VERSION) > 0) showUpdateBanner(m);
        else {
          hideUpdateBanner();
          if (manual) setStatus("You are on the latest version (v" + PANEL_VERSION + ").", "ok");
        }
      })
      .catch(function (err) {
        if (manual) setStatus("Update check failed: " + err.message, "err");
      });
  }
  function applyUpdate() {
    var m = pendingUpdate;
    if (!m) return;
    var btn = $("updNowBtn");
    if (btn) { btn.disabled = true; btn.textContent = "Updating…"; }
    setStatus("Downloading update v" + m.version + "…");
    var base = String(m.baseUrl || "");
    if (base && base.charAt(base.length - 1) !== "/") base += "/";
    var files = m.files || [];
    var chain = Promise.resolve();
    var touchedJsx = false;
    files.forEach(function (rel) {
      chain = chain.then(function () {
        return fetch(base + rel, { cache: "no-store" }).then(function (r) {
          if (!r.ok) throw new Error("Download failed: " + rel + " (" + r.status + ")");
          return r.text();
        }).then(function (txt) {
          var fsM = null, pathM = null;
          try { fsM = require("fs"); pathM = require("path"); } catch (eR) {}
          if (!fsM || !pathM) throw new Error("File write is not available in this panel.");
          var dir = extDir();
          if (!dir) throw new Error("Extension folder not found.");
          var full = pathM.join(dir, rel);
          fsM.mkdirSync(pathM.dirname(full), { recursive: true });
          fsM.writeFileSync(full, txt, "utf8");
          if (/\.jsx$/i.test(rel)) touchedJsx = true;
        });
      });
    });
    chain.then(function () {
      hideUpdateBanner();
      if (touchedJsx) {
        setStatus("Update v" + m.version + " installed — restart Photoshop so the new engine (JSX) loads.", "ok");
      } else {
        setStatus("Update v" + m.version + " installed — reloading panel…", "ok");
        setTimeout(function () { window.location.reload(); }, 900);
      }
    }).catch(function (err) {
      if (btn) { btn.disabled = false; btn.textContent = "⬆ Update Now"; }
      setStatus("Update failed: " + err.message, "err");
    });
  }
  if ($("updNowBtn")) $("updNowBtn").addEventListener("click", applyUpdate);
  if ($("updDismissBtn")) $("updDismissBtn").addEventListener("click", hideUpdateBanner);
  if ($("updDetailsBtn")) $("updDetailsBtn").addEventListener("click", function () {
    var f = $("updNotesFull"); if (!f) return;
    var open = f.style.display !== "none";
    f.style.display = open ? "none" : "";
    $("updDetailsBtn").textContent = open ? "Details ▾" : "Details ▴";
  });
  if ($("updCheckBtn")) $("updCheckBtn").addEventListener("click", function () { checkForUpdates(true); });
  /* Auto-check instantly when the panel loads, then re-check every 5 minutes
     while the panel stays open — no reload needed to see a new version. */
  try { checkForUpdates(false); } catch (eU) {}
  setInterval(function () { try { checkForUpdates(false); } catch (eU2) {} }, 300000);

  function setStatus(msg, state) {
    var el = $("status");
    if (!el) return;
    el.textContent = msg;
    el.className = "status" + (state === "err" ? " err" : state === "ok" ? " ok" : "");
  }

  function run(script, fallbackDoneMsg) {
    setStatus("Kaj hocche…");
    cs.evalScript(script, function (res) {
      var s = (res == null) ? "" : String(res);
      if (!s || s === "undefined" || s === "null") {
        setStatus("Error: No response from Photoshop engine (check if script loaded).", "err");
        return;
      }
      if (s === "EvalScript error." || s.indexOf("Error:") === 0 || s.indexOf("Error ") === 0) {
        setStatus(s, "err");
        return;
      }
      if (s.indexOf("OK:") === 0) {
        var okMsg = s.substring(3).trim() || fallbackDoneMsg || "Done.";
        if (fallbackDoneMsg && fallbackDoneMsg.indexOf("diye hoyeche") >= 0 &&
            okMsg.indexOf("diye hoyeche") < 0) okMsg += " — " + fallbackDoneMsg;
        setStatus(okMsg, "ok");
        return;
      }
      setStatus(s || fallbackDoneMsg || "Done.", "ok");
    });
  }

  function rng(id, outId) {
    var el = $(id);
    if (!el) return;
    el.addEventListener("input", function () { $(outId).textContent = el.value; });
  }
  function setRange(id, outId, v) {
    var el = $(id);
    if (!el) return;
    el.value = v;
    $(outId).textContent = v;
  }

  /* Exact Glow preset values */
  var LOOKS = [
    { n: "Glow Up",       d: "Ujjol, Oniric-style glow — text, icon, edge ar surjo-r jonno.", thr: 50, core: 200, iter: 11, rad: 1000, exp: -0.5, gamma: 1.2, sang: 0, slen: 900,  sint: 60, adist: 20, hue: 0,   sat: 100, blend: "screen", streak: false, rays: false, aber: false },
    { n: "Soft Bloom",      d: "Norom, halka bloom — portrait ar product-er jonno.",               thr: 50, core: 40,  iter: 8,  rad: 500,  exp: -2.0, gamma: 1.2, sang: 0, slen: 900,  sint: 60, adist: 20, hue: 0,   sat: 100, blend: "screen", streak: false, rays: false, aber: false },
    { n: "Cinematic",       d: "Anamorphic streak soho cinema-r moto glow.",                       thr: 62, core: 50,  iter: 8,  rad: 700,  exp: -0.5, gamma: 1.1, sang: 0, slen: 1400, sint: 35, adist: 20, hue: 8,   sat: 110, blend: "screen", streak: true,  rays: false, aber: false },
    { n: "Neon",            d: "Tej neon glow — text ar shape jolbe.",                             thr: 35, core: 140, iter: 6,  rad: 220,  exp: -0.9, gamma: 0.8, sang: 0, slen: 900,  sint: 60, adist: 20, hue: 0,   sat: 100, blend: "add",    streak: false, rays: false, aber: false },
    { n: "Warm Sun",        d: "Gorom roder moto glow + light rays.",                              thr: 55, core: 60,  iter: 9,  rad: 900,  exp: -1.3, gamma: 1.3, sang: 0, slen: 900,  sint: 60, adist: 20, hue: 32,  sat: 90,  blend: "screen", streak: false, rays: true,  aber: false },
    { n: "Cold Moon",       d: "Thanda nilche chaand-er alo.",                                     thr: 60, core: 50,  iter: 8,  rad: 600,  exp: -0.5, gamma: 1.2, sang: 0, slen: 900,  sint: 60, adist: 20, hue: 180, sat: 70,  blend: "screen", streak: false, rays: false, aber: false },
    { n: "Anamorphic Blue", d: "Lomba nil streak — anamorphic cinema look.",                       thr: 70, core: 70,  iter: 7,  rad: 350,  exp: -1.4, gamma: 1.2, sang: 0, slen: 2400, sint: 90, adist: 20, hue: 180, sat: 120, blend: "add",    streak: true,  rays: false, aber: false },
    { n: "Dreamy",          d: "Shopner moto norom glow + halka rong-er vangon.",                  thr: 40, core: 30,  iter: 9,  rad: 1200, exp: -1.9, gamma: 1.6, sang: 0, slen: 900,  sint: 60, adist: 30, hue: -12, sat: 85,  blend: "screen", streak: false, rays: false, aber: true  },
    { n: "Subtle Pop",      d: "Halka glow — chobi-ta ektu fute uthbe.",                           thr: 70, core: 80,  iter: 6,  rad: 160,  exp: -0.5, gamma: 1.2, sang: 0, slen: 900,  sint: 60, adist: 20, hue: 0,   sat: 100, blend: "screen", streak: false, rays: false, aber: false }
  ];

  var SIZES = [
    ["Instagram Post (Square) 1080 x 1080", 0], ["Instagram Portrait (Feed) 1080 x 1350", 1],
    ["Instagram Tall Portrait (Grid) 1080 x 1440", 2], ["Instagram Story / Reel 1080 x 1920", 3],
    ["Facebook Feed Photo 1080 x 1350", 4], ["Facebook Post (Link) 1200 x 630", 5],
    ["Facebook Story / Reel 1080 x 1920", 6], ["Facebook Cover 851 x 315", 7],
    ["YouTube Thumbnail 1280 x 720", 8], ["YouTube Shorts 1080 x 1920", 9],
    ["YouTube Banner 2560 x 1440", 10], ["TikTok Video 1080 x 1920", 11],
    ["LinkedIn Post 1200 x 627", 12], ["LinkedIn Banner 1584 x 396", 13],
    ["X Post 1600 x 900", 14], ["X Header 1500 x 500", 15],
    ["Pinterest Pin 1000 x 1500", 16]
  ];

  /* Navigation */
  function showHome() {
    $("homeView").style.display = "block";
    var views = document.querySelectorAll(".toolview");
    for (var i = 0; i < views.length; i++) views[i].style.display = "none";
  }
  function showTool(name) {
    $("homeView").style.display = "none";
    var views = document.querySelectorAll(".toolview");
    for (var i = 0; i < views.length; i++) views[i].style.display = "none";
    $("view-" + name).style.display = "block";
    if (name === "styles" && psLiveStyles.length === 0) syncPSStylesFromHost();
    if (name === "animate") loadPosterBreakdown();
  }
  var cards = document.querySelectorAll(".card");
  for (var c = 0; c < cards.length; c++) {
    cards[c].addEventListener("click", function () { showTool(this.getAttribute("data-open")); });
  }
  var backs = document.querySelectorAll("[data-back]");
  for (var b = 0; b < backs.length; b++) backs[b].addEventListener("click", showHome);

  /* Glow tabs */
  var gTabBtns = document.querySelectorAll("#glowTabs .pill");
  for (var gt = 0; gt < gTabBtns.length; gt++) {
    gTabBtns[gt].addEventListener("click", function () {
      var target = this.getAttribute("data-gtab");
      for (var k = 0; k < gTabBtns.length; k++) gTabBtns[k].classList.remove("active");
      this.classList.add("active");
      var panes = document.querySelectorAll(".glow-tabpane");
      for (var p = 0; p < panes.length; p++) panes[p].classList.remove("active");
      var pane = $("gtab-" + target);
      if (pane) pane.classList.add("active");
    });
  }

  /* Glow controls */
  var presetSel = $("glowPreset"), grid = $("looksGrid");
  LOOKS.forEach(function (l, i) {
    var o = document.createElement("option"); o.value = i; o.textContent = l.n; presetSel.appendChild(o);
    var btn = document.createElement("button"); btn.textContent = "✦ " + l.n;
    btn.addEventListener("click", function () { presetSel.value = i; syncLook(); });
    grid.appendChild(btn);
  });
  [
    "grad|v-grad", "gthr|v-gthr", "gcore|v-gcore", "giter|v-giter", "ggamma|v-ggamma",
    "gexp|v-gexp", "gsang|v-gsang", "gslen|v-gslen", "gsint|v-gsint", "gadist|v-gadist",
    "gop|v-gop", "ghue|v-ghue", "gsat|v-gsat"
  ].forEach(function (p) { var a = p.split("|"); rng(a[0], a[1]); });

  function syncLook() {
    var i = +presetSel.value, l = LOOKS[i];
    $("presetDesc").textContent = l.d;
    var btns = grid.querySelectorAll("button");
    for (var k = 0; k < btns.length; k++) btns[k].classList.toggle("sel", k === i);
    setRange("grad", "v-grad", l.rad);
    setRange("gthr", "v-gthr", l.thr);
    setRange("gcore", "v-gcore", l.core);
    setRange("giter", "v-giter", l.iter);
    setRange("ggamma", "v-ggamma", l.gamma);
    setRange("gexp", "v-gexp", l.exp);
    setRange("gsang", "v-gsang", l.sang);
    setRange("gslen", "v-gslen", l.slen);
    setRange("gsint", "v-gsint", l.sint);
    setRange("gadist", "v-gadist", l.adist);
    setRange("gop", "v-gop", 100);
    $("gblend").value = l.blend;
    setRange("ghue", "v-ghue", l.hue);
    setRange("gsat", "v-gsat", l.sat);
    $("gstreak").checked = l.streak;
    $("grays").checked = l.rays;
    $("gaber").checked = l.aber;
  }
  presetSel.addEventListener("change", syncLook); syncLook();

  $("applyGlow").addEventListener("click", function () {
    var o = "{rad:" + $("grad").value +
      ", thr:" + $("gthr").value +
      ", core:" + $("gcore").value +
      ", iter:" + $("giter").value +
      ", gamma:" + $("ggamma").value +
      ", exp:" + $("gexp").value +
      ", sang:" + $("gsang").value +
      ", slen:" + $("gslen").value +
      ", sint:" + $("gsint").value +
      ", adist:" + $("gadist").value +
      ", op:" + $("gop").value +
      ", blend:'" + $("gblend").value + "'" +
      ", hue:" + $("ghue").value +
      ", sat:" + $("gsat").value +
      ", streak:" + $("gstreak").checked +
      ", rays:" + $("grays").checked +
      ", aber:" + $("gaber").checked +
      ", addMask:" + $("gmask").checked + "}";
    run("auraGlow(" + presetSel.value + ", " + o + ")", "Glow Up 1 ready.");
  });

  /* Social & Print sizes */
  var sizeSel = $("sizePreset");
  SIZES.forEach(function (s) {
    var o = document.createElement("option"); o.value = s[1]; o.textContent = s[0]; sizeSel.appendChild(o);
  });
  $("newDoc").addEventListener("click", function () {
    run("auraSize(" + sizeSel.value + ", 'new', " + $("safeGuides").checked + ")", "Notun document khullo.");
  });
  $("resizeDoc").addEventListener("click", function () {
    run("auraSize(" + sizeSel.value + ", 'resize', " + $("safeGuides").checked + ")", "Document resize holo.");
  });

  var PRINT_SIZES = [
    "A4 — 210 x 297 mm (2480 x 3508 @300dpi)", "A3 — 297 x 420 mm (3508 x 4961 @300dpi)",
    "A5 — 148 x 210 mm (1748 x 2480 @300dpi)", "Letter — 8.5 x 11 inch (2550 x 3300 @300dpi)",
    "Legal — 8.5 x 14 inch (2550 x 4200 @300dpi)", "Tabloid — 11 x 17 inch (3300 x 5100 @300dpi)",
    "Photo 4x6 inch (1200 x 1800 @300dpi)", "Photo 5x7 inch (1500 x 2100 @300dpi)",
    "Photo 8x10 inch (2400 x 3000 @300dpi)", "Postcard 6x4 inch (1800 x 1200 @300dpi)",
    "Business Card — 3.5 x 2 inch (1050 x 600 @300dpi)", "Flyer — A5 Landscape 210 x 148 mm (2480 x 1748 @300dpi)"
  ];
  var printSel = $("printPreset");
  PRINT_SIZES.forEach(function (s, i) {
    var o = document.createElement("option"); o.value = i; o.textContent = s; printSel.appendChild(o);
  });
  $("printNew").addEventListener("click", function () {
    run("auraPrint(" + printSel.value + ", 'new', " + $("safeGuides").checked + ")", "Notun print document khullo (300 DPI).");
  });
  $("printResize").addEventListener("click", function () {
    run("auraPrint(" + printSel.value + ", 'resize', " + $("safeGuides").checked + ")", "Print size-e resize holo (300 DPI).");
  });

  /* BG remover */
  var tol = $("tolerance");
  tol.addEventListener("input", function () { $("v-tolerance").textContent = tol.value; });
  rng("cutfeather", "v-cutfeather");
  var bgAuto = $("bgAutoDetect"), bgCol = $("bgColor"), bgHex = $("bgHex");
  function syncBgHex() { $("v-bghex").textContent = bgHex.value.toUpperCase(); }
  bgCol.addEventListener("input", function () { bgAuto.checked = false; bgHex.value = bgCol.value.toUpperCase(); syncBgHex(); });
  bgHex.addEventListener("input", function () { bgAuto.checked = false; syncBgHex(); if (/^#[0-9a-fA-F]{6}$/.test(bgHex.value)) bgCol.value = bgHex.value; });
  var swatches = document.querySelectorAll("#bgSwatches .swatch");
  for (var swi = 0; swi < swatches.length; swi++) {
    swatches[swi].addEventListener("click", function () {
      var hx = this.getAttribute("data-hex");
      bgAuto.checked = false; bgHex.value = hx; bgCol.value = hx; syncBgHex();
    });
  }
  function bgHexVal() {
    if (bgAuto && bgAuto.checked) return "null";
    var h = bgHex.value.replace("#", "");
    return (/^[0-9a-fA-F]{6}$/.test(h)) ? ("'" + h + "'") : "null";
  }
  $("aiCut").addEventListener("click", function () {
    run("auraCutAI(" + $("cutfeather").value + ")", "AI Auto Cut complete.");
  });
  $("autoCut").addEventListener("click", function () {
    run("auraCut(" + tol.value + ", false, " + $("cutfeather").value + ", " + bgHexVal() + ", 'normal', " + ($("bgContiguous") ? $("bgContiguous").checked : true) + ")", "Background remove sesh.");
  });
  $("shadowCut").addEventListener("click", function () {
    run("auraCut(" + tol.value + ", true, " + $("cutfeather").value + ", " + bgHexVal() + ", '" + $("shadowStrength").value + "', " + ($("bgContiguous") ? $("bgContiguous").checked : true) + ")", "Shadow Cut sesh.");
  });

  /* Glass */
  var frost = $("frost");
  frost.addEventListener("input", function () { $("v-frost").textContent = frost.value; });
  ["glassstroke|v-glassstroke", "glassstrokeop|v-glassstrokeop", "glassrefr|v-glassrefr", "glassdepth|v-glassdepth", "glassdisp|v-glassdisp", "glasslight|v-glasslight", "glassangle|v-glassangle", "glasstint|v-glasstint"].forEach(function (p) { var a = p.split("|"); rng(a[0], a[1]); });

  var GLASS_LOOKS = {
    liquid:  { frost: 25, refr: 80, depth: 60, disp: 45, light: 80, angle: 144, tint: 7,  tintCol: "#FFFFFF", stroke: 3, strokeOp: 90, strokeCol: "#FFFFFF", mode: "solid" },
    frosted: { frost: 70, refr: 25, depth: 40, disp: 0,  light: 55, angle: 144, tint: 7,  tintCol: "#FFFFFF", stroke: 3, strokeOp: 90, strokeCol: "#FFFFFF", mode: "solid" },
    clear:   { frost: 0,  refr: 70, depth: 70, disp: 25, light: 70, angle: 144, tint: 7,  tintCol: "#FFFFFF", stroke: 3, strokeOp: 90, strokeCol: "#FFFFFF", mode: "solid" },
    figma:   { frost: 25, refr: 80, depth: 60, disp: 45, light: 80, angle: 144, tint: 7,  tintCol: "#FFFFFF", stroke: 1, strokeOp: 60, strokeCol: "#FFFFFF", mode: "solid" },
    vision:  { frost: 42, refr: 55, depth: 50, disp: 20, light: 90, angle: 135, tint: 10, tintCol: "#FFFFFF", stroke: 2, strokeOp: 75, strokeCol: "#FFFFFF", mode: "follow" },
    prism:   { frost: 5,  refr: 95, depth: 85, disp: 95, light: 95, angle: 144, tint: 5,  tintCol: "#E0F2FE", stroke: 2, strokeOp: 85, strokeCol: "#E0F2FE", mode: "solid" },
    smoke:   { frost: 35, refr: 45, depth: 75, disp: 15, light: 55, angle: 144, tint: 28, tintCol: "#0F172A", stroke: 2, strokeOp: 45, strokeCol: "#94A3B8", mode: "solid" },
    ice:     { frost: 48, refr: 60, depth: 55, disp: 35, light: 85, angle: 130, tint: 14, tintCol: "#BAE6FD", stroke: 2, strokeOp: 80, strokeCol: "#E0F2FE", mode: "solid" },
    rose:    { frost: 38, refr: 50, depth: 50, disp: 30, light: 80, angle: 144, tint: 14, tintCol: "#FBCFE8", stroke: 2, strokeOp: 75, strokeCol: "#FCE7F3", mode: "solid" },
    amber:   { frost: 30, refr: 65, depth: 60, disp: 40, light: 85, angle: 144, tint: 15, tintCol: "#FDE68A", stroke: 2, strokeOp: 80, strokeCol: "#FEF08A", mode: "solid" }
  };
  var chips = document.querySelectorAll(".chip");
  for (var h = 0; h < chips.length; h++) {
    chips[h].addEventListener("click", function () {
      var lk = GLASS_LOOKS[this.getAttribute("data-look")];
      if (!lk) return;
      setRange("frost", "v-frost", lk.frost);
      setRange("glassrefr", "v-glassrefr", lk.refr);
      setRange("glassdepth", "v-glassdepth", lk.depth);
      setRange("glassdisp", "v-glassdisp", lk.disp);
      setRange("glasslight", "v-glasslight", lk.light);
      setRange("glassangle", "v-glassangle", lk.angle);
      setRange("glasstint", "v-glasstint", lk.tint);
      if ($("glasstintcol")) { $("glasstintcol").value = lk.tintCol; $("glasstintcolHex").value = lk.tintCol; $("v-glasstintcol").textContent = lk.tintCol; }
      setRange("glassstroke", "v-glassstroke", lk.stroke);
      setRange("glassstrokeop", "v-glassstrokeop", lk.strokeOp);
      if ($("glasscolor")) { $("glasscolor").value = lk.strokeCol; $("glasscolorHex").value = lk.strokeCol; $("v-glasscolor").textContent = lk.strokeCol; }
      if ($("strokeMode")) $("strokeMode").value = lk.mode || "solid";
      for (var j = 0; j < chips.length; j++) chips[j].classList.remove("sel");
      this.classList.add("sel");
      if ($("glassAutoApply") && $("glassAutoApply").checked) {
        run("auraOneClickGlass(" + frost.value + ", " + glassOpts() + ")", "Glass applied.");
      }
    });
  }
  var gCol = $("glasscolor"), gHex = $("glasscolorHex");
  gCol.addEventListener("input", function () { gHex.value = gCol.value.toUpperCase(); $("v-glasscolor").textContent = gHex.value; });
  gHex.addEventListener("input", function () { $("v-glasscolor").textContent = gHex.value.toUpperCase(); if (/^#[0-9a-fA-F]{6}$/.test(gHex.value)) gCol.value = gHex.value; });
  var gtCol = $("glasstintcol"), gtHex = $("glasstintcolHex");
  if (gtCol && gtHex) {
    gtCol.addEventListener("input", function () { gtHex.value = gtCol.value.toUpperCase(); $("v-glasstintcol").textContent = gtHex.value; });
    gtHex.addEventListener("input", function () { $("v-glasstintcol").textContent = gtHex.value.toUpperCase(); if (/^#[0-9a-fA-F]{6}$/.test(gtHex.value)) gtCol.value = gtHex.value; });
  }

  function glassOpts() {
    var sc = gHex.value.replace("#", "");
    if (!/^[0-9a-fA-F]{6}$/.test(sc)) sc = "FFFFFF";
    var tc = (gtHex ? gtHex.value : "FFFFFF").replace("#", "");
    if (!/^[0-9a-fA-F]{6}$/.test(tc)) tc = "FFFFFF";
    return "{refr:" + $("glassrefr").value + ", depth:" + $("glassdepth").value +
      ", disp:" + $("glassdisp").value + ", light:" + $("glasslight").value +
      ", lightAngle:" + $("glassangle").value + ", tintOp:" + $("glasstint").value + ", tintColor:'" + tc + "'" +
      ", stroke:" + $("glassstroke").value + ", strokeOp:" + $("glassstrokeop").value +
      ", strokeColor:'" + sc + "'" +
      ", strokeTop:" + $("strokeTop").checked + ", strokeRight:" + $("strokeRight").checked +
      ", strokeBottom:" + $("strokeBottom").checked + ", strokeLeft:" + $("strokeLeft").checked +
      ", strokeMode:'" + $("strokeMode").value + "'}";
  }
  $("oneClickGlass").addEventListener("click", function () {
    run("auraOneClickGlass(" + frost.value + ", " + glassOpts() + ")", "1-Click Glass ready.");
  });
  $("makeGlass").addEventListener("click", function () {
    run("auraGlass(" + frost.value + ", " + glassOpts() + ")", "Glass ready.");
  });
  $("makeShapeGlass").addEventListener("click", function () {
    run("auraShapeGlass(" + frost.value + ", " + glassOpts() + ")", "Shape to Glass ready.");
  });
  $("refreshGlass").addEventListener("click", function () {
    run("auraRefreshGlass(" + frost.value + ", " + glassOpts() + ")", "Glass refreshed.");
  });
  /* Live Auto-Update: release any Glass slider/colour/toggle -> auto-updates existing Glass layer */
  function liveGlassUpdate() {
    if ($("glassAutoApply") && $("glassAutoApply").checked) {
      run("auraLiveUpdateGlass(" + frost.value + ", " + glassOpts() + ")", "Glass updated.");
    }
  }
  [
    "frost", "glassrefr", "glassdepth", "glassdisp", "glasslight", "glassangle",
    "glasstint", "glasstintcol", "glasstintcolHex",
    "glassstroke", "glassstrokeop", "glasscolor", "glasscolorHex",
    "strokeTop", "strokeRight", "strokeBottom", "strokeLeft", "strokeMode"
  ].forEach(function (cid) {
    var el = $(cid);
    if (el) el.addEventListener("change", liveGlassUpdate);
  });

  /* Advanced tools */
  var GRADES = [
    ["Cinematic Teal-Orange", "Hollywood film-er moto — teal chhaya, komola alo."],
    ["Vintage Film", "Purono film-er moto norom, halka fada rong."],
    ["Moody Dark", "Garo, dramatic — kom alo, beshi contrast."],
    ["Golden Hour", "Sondhar roder moto gorom sona rong."],
    ["B&W Noir", "Kalo-sada, high contrast — classic noir."],
    ["Cyberpunk", "Neon nil-beguni, futuristic shohor-er look."]
  ];
  var gradeSel = $("gradePreset");
  GRADES.forEach(function (g, i) {
    var o = document.createElement("option"); o.value = i; o.textContent = g[0]; gradeSel.appendChild(o);
  });
  function syncGrade() { $("gradeDesc").textContent = GRADES[+gradeSel.value][1]; }
  gradeSel.addEventListener("change", syncGrade); syncGrade();
  rng("gradeop", "v-gradeop");
  $("applyGrade").addEventListener("click", function () {
    run("auraGrade(" + gradeSel.value + ", " + $("gradeop").value + ")", "Grade ready.");
  });

  rng("radius", "v-radius"); rng("smoothop", "v-smoothop"); rng("detailop", "v-detailop");
  $("applyRetouch").addEventListener("click", function () {
    run("auraRetouch(" + $("radius").value + ", " + $("smoothop").value + ")", "Auto Face Retouch sesh.");
  });
  $("applyDetail").addEventListener("click", function () {
    run("auraDetail(" + $("detailop").value + ")", "Detail layer ready.");
  });

  rng("dbstr", "v-dbstr");
  $("applyDodgeBurn").addEventListener("click", function () {
    var m = $("dbMode") ? $("dbMode").value : "portrait";
    var st = $("dbstr") ? $("dbstr").value : 65;
    run("auraDodgeBurn('" + m + "', " + st + ")", "Dodge & Burn ready.");
  });

  rng("vig", "v-vig"); rng("feather", "v-feather");
  $("applyVignette").addEventListener("click", function () {
    run("auraVignette(" + $("vig").value + ", " + $("feather").value + ")", "Vignette ready.");
  });

  rng("wmop", "v-wmop");
  var wmsize = $("wmsize");
  wmsize.addEventListener("input", function () { $("v-wmsize").textContent = (+wmsize.value === 0 ? "Auto" : wmsize.value + " px"); });
  var wmCol = $("wmCol"), wmColHex = $("wmColHex");
  if (wmCol && wmColHex) {
    wmCol.addEventListener("input", function () { wmColHex.value = wmCol.value.toUpperCase(); $("v-wmcol").textContent = wmColHex.value; });
    wmColHex.addEventListener("input", function () { $("v-wmcol").textContent = wmColHex.value.toUpperCase(); if (/^#[0-9a-fA-F]{6}$/.test(wmColHex.value)) wmCol.value = wmColHex.value; });
  }
  $("applyWatermark").addEventListener("click", function () {
    var t = $("wmText").value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
    var pos = $("wmPos") ? $("wmPos").value : "tile_diag";
    var col = (wmColHex ? wmColHex.value : "FFFFFF").replace("#", "");
    if (!/^[0-9a-fA-F]{6}$/.test(col)) col = "FFFFFF";
    run('auraWatermark("' + t + '", ' + $("wmop").value + ", " + wmsize.value + ", '" + pos + "', '" + col + "')", "Watermark ready.");
  });

  $("applyExport").addEventListener("click", function () {
    run("auraBatchExport()", "Batch Export sesh.");
  });

  /* Shared swatch helper */
  function swatchCSS(stops) {
    var parts = [];
    stops.forEach(function (s) { parts.push(s[1] + " " + s[0] + "%"); });
    return "linear-gradient(135deg, " + parts.join(", ") + ")";
  }
  function styleTile(name, swatch, title, onClick) {
    var t = document.createElement("button"); t.className = "styletile"; t.title = title || name;
    var sw = document.createElement("span"); sw.className = "styleswatch"; sw.style.background = swatchCSS(swatch); sw.textContent = "Aa";
    var lb = document.createElement("span"); lb.className = "stylename"; lb.textContent = name;
    t.appendChild(sw); t.appendChild(lb);
    t.addEventListener("click", onClick);
    return t;
  }

  /* ---- Text Effects (137 editable Photoshop Layer Styles) ---- */
  var textfxSel = $("textfxPreset"), textfxCat = $("textfxCat");
  var catAll = document.createElement("option"); catAll.value = "All"; catAll.textContent = "All Categories (" + TEXTFX_META.length + ")"; textfxCat.appendChild(catAll);
  TEXTFX_CATS.forEach(function (c) {
    var o = document.createElement("option"); o.value = c; o.textContent = c; textfxCat.appendChild(o);
  });
  var textfxGrid = $("textfxGrid");
  function fillTextfx() {
    var cat = textfxCat.value;
    var q = ($("textfxSearch") ? ($("textfxSearch").value || "") : "").toLowerCase();
    var list = [];
    TEXTFX_META.forEach(function (m, i) {
      if (cat !== "All" && m.c !== cat) return;
      if (q && m.n.toLowerCase().indexOf(q) < 0 && m.c.toLowerCase().indexOf(q) < 0) return;
      list.push(i);
    });
    textfxSel.innerHTML = "";
    if (textfxGrid) textfxGrid.innerHTML = "";
    list.forEach(function (i) {
      var m = TEXTFX_META[i];
      var o = document.createElement("option"); o.value = i; o.textContent = m.n; textfxSel.appendChild(o);
      if (textfxGrid) {
        var tile = document.createElement("button");
        tile.type = "button";
        tile.className = "tfx-tile";
        tile.setAttribute("data-idx", i);
        tile.title = m.n + " — " + m.c + " (click to apply)";
        var prev = document.createElement("span");
        prev.className = "tfx-preview";
        prev.style.background = swatchCSS((m.g && m.g.length) ? m.g : [[0, "#E5E7EB"], [100, "#9CA3AF"]]);
        if (m.p) {
          if (m.p.hollow) {
            prev.style.background = "none";
            prev.style.webkitTextFillColor = "transparent";
          }
          if (m.p.stroke) prev.style.webkitTextStroke = m.p.stroke;
          if (m.p.glow) prev.style.filter = "drop-shadow(" + m.p.glow.split(",")[0].trim() + ")";
          else if (m.p.sh) prev.style.filter = "drop-shadow(" + m.p.sh.split(",")[0].trim() + ")";
        }
        prev.textContent = "Aa";
        var nm = document.createElement("span");
        nm.className = "tfx-name";
        nm.textContent = m.n;
        tile.appendChild(prev);
        tile.appendChild(nm);
        tile.addEventListener("click", function () {
          textfxSel.value = i;
          syncTextfx();
          run("auraTextFX100(" + i + ", " + $("textfxop").value + ", " + ($("textfxSmart").checked ? "true" : "false") + ")", m.n + " applied.");
        });
        textfxGrid.appendChild(tile);
      }
    });
    $("textfxCount").textContent = list.length;
    syncTextfx();
  }
  function syncTextfx() {
    var i = +textfxSel.value, m = TEXTFX_META[i];
    $("textfxDesc").textContent = m ? m.n + " — " + m.c + " (editable Photoshop Layer Style)." : "";
    if (textfxGrid) {
      var tiles = textfxGrid.querySelectorAll(".tfx-tile");
      for (var k = 0; k < tiles.length; k++) {
        tiles[k].classList.toggle("sel", +tiles[k].getAttribute("data-idx") === i);
      }
    }
  }
  textfxCat.addEventListener("change", fillTextfx);
  if ($("textfxSearch")) $("textfxSearch").addEventListener("input", fillTextfx);
  textfxSel.addEventListener("change", syncTextfx);
  fillTextfx();
  $("applyTextfx").addEventListener("click", function () {
    run("auraTextFX100(" + textfxSel.value + ", " + $("textfxop").value + ", " + ($("textfxSmart").checked ? "true" : "false") + ")", "Text Effect ready.");
  });
  $("clearTextfxStyle").addEventListener("click", function () { run("auraClearStyle()", "Layer Style cleared."); });
  rng("textfxop", "v-textfxop");

  /* ---- Gradient Presets: 28 (Shape / Text / New BG) + Visual 1-Click Grid ---- */
  var gradSel = $("gradPreset"), gradTarget = $("gradTarget"), gradGrid = $("gradGrid");
  function getGradMode() {
    var v = gradTarget ? gradTarget.value : "layer";
    return (v === "bg" || v === "text") ? v : "layer";
  }
  rng("gradang", "v-gradang");
  function gradStyleArg() { return $("gradStyle") ? $("gradStyle").value : "Lnr "; }
  function gradAngArg() { return $("gradang") ? $("gradang").value : 90; }
  function syncGrad() {
    var g = (typeof GRADIENTS !== "undefined") ? GRADIENTS[gradSel.selectedIndex || 0] : null;
    if (g && $("gradang")) setRange("gradang", "v-gradang", g.ang);
    $("gradDesc").textContent = g ? g.n + " — " + g.g.map(function (s) { return s[1]; }).join(" → ") + " (angle " + g.ang + "°)" : "";
  }
  if (gradSel && typeof GRADIENTS !== "undefined") {
    GRADIENTS.forEach(function (g, idx) {
      var o = document.createElement("option"); o.textContent = g.n; gradSel.appendChild(o);
      if (gradGrid) {
        gradGrid.appendChild(styleTile(g.n, g.g, g.n + " — click to apply", function () {
          gradSel.selectedIndex = idx;
          syncGrad();
          run("auraGradientPreset(" + idx + ", '" + getGradMode() + "', " + gradAngArg() + ", '" + gradStyleArg() + "')", g.n + " gradient applied.");
        }));
      }
    });
    $("gradCount").textContent = GRADIENTS.length;
    gradSel.addEventListener("change", syncGrad);
    syncGrad();
  }
  $("applyGradient").addEventListener("click", function () {
    run("auraGradientPreset(" + gradSel.selectedIndex + ", '" + getGradMode() + "', " + gradAngArg() + ", '" + gradStyleArg() + "')", "Gradient preset applied.");
  });

  /* ---- Photoshop Styles Grid (137+ real editable Lefx styles) ---- */
  var styleCat = $("styleCat"), styleGrid = $("styleGrid"), psGrid = $("psStyleGrid");
  var styleAll = document.createElement("option"); styleAll.value = "All"; styleAll.textContent = "All Categories (" + TEXTFX_META.length + ")"; styleCat.appendChild(styleAll);
  TEXTFX_CATS.forEach(function (c) {
    var o = document.createElement("option"); o.value = c; o.textContent = c; styleCat.appendChild(o);
  });
  $("clearLayerStyle").addEventListener("click", function () { run("auraClearStyle()", "Layer Style cleared."); });

  /* Direct Photoshop Styles panel (Window > Styles) sync + .asl importer */
  var psLiveStyles = [];
  function renderPSLiveStyles() {
    var box = $("psLiveGrid"), cnt = $("psLiveCount");
    if (!box) return;
    var q = (($("styleSearch").value || "") + "").toLowerCase();
    box.innerHTML = "";
    var shown = 0;
    psLiveStyles.forEach(function (nm) {
      if (!nm) return;
      if (q && nm.toLowerCase().indexOf(q) < 0) return;
      shown++;
      var esc = nm.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
      box.appendChild(styleTile(nm, [[0, "#38BDF8"], [50, "#818CF8"], [100, "#F59E0B"]], nm + " — direct Photoshop Style (ASty)", function () {
        run('auraApplyPSStyle("' + esc + '")', nm + " Photoshop Style applied.");
      }));
    });
    if (cnt) cnt.textContent = shown;
    if (shown === 0) {
      var empty = document.createElement("div");
      empty.className = "hint small";
      empty.style.gridColumn = "1 / -1";
      empty.textContent = psLiveStyles.length ? "No matching Photoshop Style." : "Click 'Load PS Styles' to pull styles directly from Photoshop's Window > Styles panel (or Import .ASL).";
      box.appendChild(empty);
    }
  }
  function syncPSStylesFromHost() {
    cs.evalScript("auraListPSStyles()", function (res) {
      var s = (res == null) ? "" : String(res);
      if (s.indexOf("STYLES:") === 0) {
        var raw = s.substring(7);
        psLiveStyles = raw ? raw.split("||") : [];
        renderPSLiveStyles();
        setStatus("Loaded " + psLiveStyles.length + " live styles from Photoshop Styles panel.", "ok");
      } else if (s && s.indexOf("Error:") === 0) {
        setStatus(s, "err");
      }
    });
  }
  if ($("syncPSStyles")) $("syncPSStyles").addEventListener("click", syncPSStylesFromHost);
  if ($("loadASLFile")) $("loadASLFile").addEventListener("click", function () {
    setStatus("Loading .asl file…");
    cs.evalScript("auraLoadASL()", function (res) {
      var s = (res == null) ? "" : String(res);
      if (s.indexOf("OK:") === 0) {
        setStatus(s.substring(3).trim(), "ok");
        syncPSStylesFromHost();
      } else {
        setStatus(s || "Error: Could not load .asl", "err");
      }
    });
  });
  renderPSLiveStyles();

  psGrid.appendChild(styleTile(
    "Emon Yellow Orange Glow",
    [[0, "#FFFF00"], [100, "#FF6D00"]],
    "Emon Yellow Orange Glow — exact .asl Layer Style (editable)",
    function () { run("auraStyleOnLayer(0)", "Emon Yellow Orange Glow applied."); }
  ));
  ["Gold Classic", "Gold Deep", "Gold Light", "Teal"].forEach(function (nm) {
    var gi = -1;
    for (var k = 0; k < GRADIENTS.length; k++) { if (GRADIENTS[k].n === nm) { gi = k; break; } }
    if (gi < 0) return;
    psGrid.appendChild(styleTile(nm, GRADIENTS[gi].g, nm + " (approx.) — editable Layer Style", function () {
      run("auraGradientPreset(" + gi + ", 'layer')", nm + " Layer Style applied.");
    }));
  });

  function fillStyles() {
    var q = (($("styleSearch").value || "") + "").toLowerCase();
    var cat = styleCat.value || "All";
    styleGrid.innerHTML = "";
    var count = 0;
    TEXTFX_META.forEach(function (m, i) {
      if (cat !== "All" && m.c !== cat) return;
      if (q && m.n.toLowerCase().indexOf(q) < 0 && m.c.toLowerCase().indexOf(q) < 0) return;
      count++;
      var sw = (m.g && m.g.length) ? m.g : [[0, "#E5E7EB"], [100, "#9CA3AF"]];
      styleGrid.appendChild(styleTile(m.n, sw, m.n + " — " + m.c + " (editable Layer Style)", function () {
        run("auraStyleOnLayer(" + i + ")", m.n + " Layer Style applied.");
      }));
    });
    $("styleCount").textContent = count;
  }
  styleCat.addEventListener("change", fillStyles);
  $("styleSearch").addEventListener("input", function () { fillStyles(); renderPSLiveStyles(); });
  fillStyles();

  /* Photo Expand */
  var expandSel = $("expandSize");
  SIZES.forEach(function (s) {
    var o = document.createElement("option"); o.value = s[1]; o.textContent = s[0]; expandSel.appendChild(o);
  });
  expandSel.value = 3;
  rng("blur", "v-blur"); rng("expstep", "v-expstep"); rng("expAddPx", "v-expadd");
  function escGenPrompt() {
    var v = $("genPrompt") ? ($("genPrompt").value || "") : "";
    return v.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  }
  if ($("fillEmptyCanvas")) $("fillEmptyCanvas").addEventListener("click", function () { run("auraFillEmptyCanvas()", "Empty canvas sides filled."); });
  if ($("genFillSel")) $("genFillSel").addEventListener("click", function () {
    run('auraGenerativeFill("' + escGenPrompt() + '", 4, true)', "Generative Fill complete.");
  });
  if ($("genRemoveObj")) $("genRemoveObj").addEventListener("click", function () {
    run('auraGenerativeFill("", 4, false)', "Object removed cleanly.");
  });
  $("applyExpand").addEventListener("click", function () {
    var dir = $("expandDir") ? $("expandDir").value : "all";
    var addPx = $("expAddPx") ? $("expAddPx").value : 0;
    run("auraExpand(" + expandSel.value + ", " + $("expandMode").value + ", " + $("blur").value + ", " + $("expstep").value + ", '" + dir + "', " + addPx + ', "' + escGenPrompt() + '")', "Photo Expand complete.");
  });







  /* ---- Muse AI chat + writer (free Design360n cloud AI, no key) ---- */
  var MUSE_API = "https://design360n-api.design360n.workers.dev/";
  var museHistory = [], museLastReply = "", museQuickType = "";
  function museAddMsg(text, who) {
    var box = $("museMsgs"); if (!box) return null;
    var d = document.createElement("div");
    d.className = "muse-msg " + who; d.textContent = text;
    box.appendChild(d); d.scrollIntoView({ block: "end" });
    return d;
  }
  function museBusy(b) { if ($("museSend")) $("museSend").disabled = b; }
  function musePost(payload, cb) {
    fetch(MUSE_API, { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json(); })
      .then(function (d) { cb(d); })
      .catch(function (err) { cb({ ok: false, error: "Network error — internet check kore abar try korun. (" + err.message + ")" }); });
  }

  /* ---- Muse engine routing (v2.96): Muse key (paid API) /
     Muse Free Bridge (owner job queue) / Free AI (flux) ---- */
  function museEngine() {
    var v = "";
    try { v = localStorage.getItem("design360n_muse_engine") || ""; } catch (e) {}
    if (!v) { var el = $("museEngine"); v = el ? el.value : "bridge"; }
    return v || "bridge";
  }
  /* v2.98: engine selector ekhon Selection Expand / Photo Expand /
     Muse Expand / Upscale — sob jaygay, sob sync (localStorage). */
  function syncMuseEngineSelectors(v) {
    var sels = document.querySelectorAll(".muse-engine-sel");
    for (var i = 0; i < sels.length; i++) sels[i].value = v;
  }
  function museApiKey() {
    var el = $("museApiKey");
    var v = el ? (el.value || "").trim() : "";
    if (!v) { try { v = (localStorage.getItem("design360n_muse_key") || "").trim(); } catch (e) {} }
    return v;
  }
  function engineNote(d) {
    if (!d) return "";
    if (d.engine === "muse") return "Muse diye hoyeche ✓";
    if (d.engine === "muse-bridge") return "Muse (Free Bridge) diye hoyeche ✓";
    return "Free AI diye hoyeche" + (d.warning ? " — " + d.warning : "");
  }
  function museLicense() {
    try { var rec = JSON.parse(localStorage.getItem(LIC_STORE_KEY) || "null");
      return rec && rec.key ? rec.key : ""; } catch (e) { return ""; }
  }
  /* Direct Muse Image API (same BYOK pattern as Gemini was):
     POST api.meta.ai/v1/images/edits|generations, muse-image-1.0.
     $0.01/image, payment method required — billing error falls back. */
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
      if (imgs.length) { cb({ ok: true, images: imgs, image: imgs[0], engine: "muse", model: "muse-image-1.0" }); return; }
      var msg = String((out.d && out.d.error && (out.d.error.code || out.d.error.message)) || ("HTTP " + out.status));
      var billing = out.status === 402 || /billing|payment|credit/i.test(msg);
      cb({ ok: false, code: billing ? "muse_billing" : "muse_error",
        error: billing ? "Muse API billing/payment method bondho ache (dev.meta.ai billing-e payment method lagbe, $0.01/image)." : ("Muse API error: " + msg) });
    })
    .catch(function (err) { cb({ ok: false, code: "network", error: "Muse API network error: " + err.message }); });
  }
  function museBridgeImage(opts, cb) {
    musePost({ action: "museJobCreate", key: museLicense(), device: DEVICE_ID,
      product: "photoshop", kind: opts.kind, prompt: opts.prompt || "",
      instruction: opts.instruction || opts.prompt || "", image: opts.image || "",
      mask: opts.mask || "", width: opts.width, height: opts.height,
      ratio: opts.ratio || "", variations: opts.variations || 1 }, function (d) {
      if (!d || !d.ok || !d.jobId) { cb({ ok: false, code: (d && d.code) || "bridge_error",
        error: (d && d.error) || "Muse Bridge job pathano jayni." }); return; }
      setStatus("Muse-er kache pathano hoyeche (Free Bridge) — Muse kaj korche, wait korun…");
      var tries = 0;
      (function poll() {
        if (++tries > 240) { cb({ ok: false, code: "bridge_timeout",
          error: "Muse Bridge-e somoy beshi lagche — job queue-te ache, kichukkhon pore abar try korun ba Free AI use korun." }); return; }
        setTimeout(function () {
          musePost({ action: "museJobStatus", jobId: d.jobId }, function (st) {
            if (st && st.ok && st.status === "done" && st.images && st.images.length) {
              cb({ ok: true, images: st.images, image: st.images[0], engine: "muse-bridge" }); return;
            }
            if (st && st.ok && st.status === "failed") {
              cb({ ok: false, code: "bridge_failed", error: "Muse Bridge job fail: " + (st.error || "") }); return;
            }
            if (tries % 6 === 0) setStatus("Muse kaj korche (Free Bridge)… " + Math.round(tries * 3 / 60 * 10) / 10 + " min hoyeche, wait korun…");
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
    } else {
      payload.prompt = opts.prompt; payload.ratio = opts.ratio || "1:1";
      if (opts.refImage) payload.refImage = opts.refImage;
    }
    var n = opts.variations || 1, imgs = [], last = null;
    (function next() {
      musePost(payload, function (d) {
        last = d;
        if (d && d.ok && d.image) imgs.push(d.image);
        if (imgs.length < n && d && d.ok) { next(); return; }
        if (imgs.length) cb({ ok: true, images: imgs, image: imgs[0],
          engine: last.engine || "free", model: last.model, warning: last.warning || "" });
        else cb({ ok: false, code: (last && last.code) || "ai_busy",
          error: (last && last.error) || "AI busy — abar try korun." });
      });
    })();
  }
  /* Route by selected engine; Muse-key/bridge failure -> free worker
     fallback WITH honest warning (never silently claim Muse). */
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
    var el = $("museVariations");
    return el && el.checked ? 2 : 1;
  }
  var museQs = document.querySelectorAll(".muse-q");
  for (var mq = 0; mq < museQs.length; mq++) museQs[mq].addEventListener("click", function () {
    var type = this.getAttribute("data-muse-type");
    museQuickType = (museQuickType === type) ? "" : type;
    for (var k = 0; k < museQs.length; k++) museQs[k].classList.toggle("sel", museQs[k].getAttribute("data-muse-type") === museQuickType);
    var hints = { caption: "Topic likhun — jemon: burger restaurant Eid offer", expand: "Photo-ta ki rokom, ki diye expand hobe likhun", poster: "Poster-er topic likhun — jemon: coaching admission open", bio: "Apnar naam, kaj, experience likhun" };
    if ($("museInput")) { $("museInput").placeholder = museQuickType ? hints[museQuickType] : "Likhen…"; $("museInput").focus(); }
    setStatus(museQuickType ? "Quick mode: " + museQuickType + " — topic likhe Send korun." : "Chat mode.");
  });
  function museSend() {
    var inp = $("museInput"); if (!inp) return;
    var text = (inp.value || "").trim();
    if (!text) { setStatus("Age kichu likhun, tarpor Send korun.", "err"); return; }
    museAddMsg(text, "me"); inp.value = ""; museBusy(true);
    var wait = museAddMsg("Muse likhche…", "ai");
    function done(d) {
      museBusy(false);
      if (!d || !d.ok || !d.text) {
        wait.textContent = "⚠ " + ((d && d.error) || "AI busy — ektu pore abar try korun.");
        wait.className = "muse-msg err"; setStatus("Muse AI reply asheni — abar try korun.", "err"); return;
      }
      wait.textContent = d.text; museLastReply = d.text;
      museHistory.push({ role: "user", content: text }, { role: "assistant", content: d.text });
      if (museHistory.length > 10) museHistory = museHistory.slice(-10);
      wait.scrollIntoView({ block: "end" }); setStatus("Muse AI reply ready ✓ (" + (d.engine === "muse" ? "Muse" : "Free AI fallback") + ")", "ok");
    }
    if (museQuickType) musePost({ action: "aiGenerate", source: "panel", type: museQuickType, language: "auto", topic: text }, done);
    else musePost({ action: "aiChat", source: "panel", messages: museHistory.concat([{ role: "user", content: text }]) }, done);
  }
  if ($("museSend")) $("museSend").addEventListener("click", museSend);
  if ($("museInput")) $("museInput").addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); museSend(); }
  });
  if ($("museClear")) $("museClear").addEventListener("click", function () {
    museHistory = []; museLastReply = "";
    if ($("museMsgs")) $("museMsgs").innerHTML = "";
    museAddMsg("Notun chat shuru. Ki lagbe bolun?", "ai"); setStatus("Chat clear ✓", "ok");
  });
  if ($("museCopy")) $("museCopy").addEventListener("click", function () {
    if (!museLastReply) { setStatus("Age Muse-er reply nin, tarpor copy korun.", "err"); return; }
    var ta = document.createElement("textarea"); ta.value = museLastReply;
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); setStatus("Reply copy hoyeche ✓", "ok"); }
    catch (e) { setStatus("Copy hoyni — reply select kore Ctrl+C korun.", "err"); }
    document.body.removeChild(ta);
  });
  if ($("museToLayer")) $("museToLayer").addEventListener("click", function () {
    if (!museLastReply) { setStatus("Age Muse-er reply nin, tarpor text layer-e bosan.", "err"); return; }
    var esc = museLastReply.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\r");
    run('auraAddTextLayer("' + esc + '")', "Muse text layer added!");
  });

  /* ---- Muse Image generate + Expand (free cloud AI, various ratios) ---- */
  function museWriteTempImage(b64, name) {
    var fsMod = require("fs"), osMod = require("os"), pathMod = require("path");
    var outPath = pathMod.join(osMod.tmpdir(), name);
    fsMod.writeFileSync(outPath, Buffer.from(b64, "base64"));
    return outPath.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  }
  /* v3.04: bridge results are WEBP bytes — writing them into a .png
     file made Photoshop Place fail (generate/upscale "hoina").
     Sniff real mime + convert to true PNG via canvas before place. */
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
  /* v3.04 product/text exact expand toggle, default ON (age thik chilo):
     ON = original exact, AI shudhu khali jaygay; OFF = whole-AI seamless
     photo (product/text redraw hote pare). */
  function expandExact() {
    try { return localStorage.getItem("design360n_expand_exact") !== "0"; }
    catch (e) { return true; }
  }
  (function () {
    var boxes = document.querySelectorAll(".expand-exact-check");
    for (var i = 0; i < boxes.length; i++) (function (box) {
      box.checked = expandExact();
      box.addEventListener("change", function () {
        try { localStorage.setItem("design360n_expand_exact", box.checked ? "1" : "0"); } catch (e) {}
        for (var k = 0; k < boxes.length; k++) boxes[k].checked = box.checked;
        setStatus(box.checked
          ? "Product/Text exact ON — original ekdom thik thakbe, AI shudhu khali jayga fill korbe ✓"
          : "Product/Text exact OFF — whole-AI seamless photo expand hobe (product/text redraw hote pare).", "ok");
      });
    })(boxes[i]);
  })();
  if ($("museImgGen")) $("museImgGen").addEventListener("click", function () {
    var prompt = ($("museImgPrompt").value || "").trim();
    if (!prompt) { setStatus("Age image prompt likhun.", "err"); return; }
    var ratio = $("museImgRatio").value, btn = $("museImgGen");
    btn.disabled = true; setStatus("Muse image generate korche (" + ratio + ")… 15-45 sec lagte pare");
    var ratioDims = { "1:1": [1024,1024], "4:5": [1024,1280], "9:16": [1080,1920], "16:9": [1920,1080], "3:2": [1536,1024], "2:3": [1024,1536] }[ratio] || [1024,1024];
    museImageRoute({ kind: "generate", prompt: prompt, instruction: prompt, ratio: ratio,
      width: ratioDims[0], height: ratioDims[1] }, function (d) {
      btn.disabled = false;
      if (!d || !d.ok || !d.image) { setStatus("⚠ Image generate hoyni: " + ((d && d.error) || "AI busy") + " — abar try korun.", "err"); return; }
      museResultPngB64(d.image, function (pngB64) {
        if (!pngB64) { setStatus("⚠ Image result load hoyni — abar try korun.", "err"); return; }
        try {
          var escPath = museWriteTempImage(pngB64, "design360n_muse_image.png");
          run('auraPlaceImageLayer("' + escPath + '", "Muse AI Image ' + ratio + '")', "Image layer bosano hoyeche ✓ " + engineNote(d));
        } catch (e) { setStatus("Error: Image bosate problem — " + e.message, "err"); }
      });
    });
  });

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

  /* ---- Muse Product Image: upload product -> scene generate ---- */
  var museProductRef = ""; var museProductImg = null;
  if ($("museProdFile")) $("museProdFile").addEventListener("change", function () {
    var file = this.files && this.files[0];
    if (!file) return;
    if (!/^image\//.test(file.type || "")) { setStatus("Image file select korun (JPG/PNG/WebP).", "err"); return; }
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
        museProductRef = c.toDataURL("image/jpeg", 0.92).split(",")[1];
        museProductImg = img; /* ORIGINAL pixels kept for composite-back */
        if ($("museProdPreview")) { $("museProdPreview").src = reader.result; $("museProdPreview").style.display = "block"; }
        setStatus("Product ready ✓ " + (file.name || "") + " — scene prompt likhe Generate korun.", "ok");
      };
      img.onerror = function () { setStatus("Product image load hoyni — onno file try korun.", "err"); };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  if ($("museProdGen")) $("museProdGen").addEventListener("click", function () {
    var prompt = ($("museProdPrompt").value || "").trim();
    if (!museProductRef) { setStatus("Age product image upload korun.", "err"); return; }
    if (!prompt) { setStatus("Scene/background prompt likhun — jemon: wooden table, cafe background.", "err"); return; }
    var ratio = $("museProdRatio").value, btn = $("museProdGen");
    btn.disabled = true; setStatus("Product scene generate korche (" + ratio + ")… product exact thakbe, AI shudhu background banabe");
    /* AI = empty scene only (no refImage: flux must not redraw product);
       original product pixels composited back exactly on top. */
    museImageRoute({ kind: "generate", prompt: PRODUCT_SCENE_PROMPT + prompt,
      instruction: PRODUCT_SCENE_PROMPT + prompt, ratio: ratio,
      width: ({ "1:1":1024,"4:5":1024,"9:16":1080,"16:9":1920,"3:2":1536,"2:3":1024 })[ratio] || 1024,
      height: ({ "1:1":1024,"4:5":1280,"9:16":1920,"16:9":1080,"3:2":1024,"2:3":1536 })[ratio] || 1024 }, function (d) {
      btn.disabled = false;
      if (!d || !d.ok || !d.image) { setStatus("⚠ Generate hoyni: " + ((d && d.error) || "AI busy") + " — abar try korun.", "err"); return; }
      var scene = new Image();
      scene.onload = function () {
        try {
          var comp = productSceneComposite(scene, museProductImg);
          var b64 = comp.canvas.toDataURL("image/png").split(",")[1];
          var escPath = museWriteTempImage(b64, "design360n_muse_product.png");
          run('auraPlaceImageLayer("' + escPath + '", "Muse Product Scene ' + ratio + '")',
              comp.mode === "busy"
                ? "Product scene bosano hoyeche ✓ Product exact ache, kintu background busy bole product photo shoho boseche — transparent PNG ba plain background-er product dile shudhu product bosbe."
                : "Product scene bosano hoyeche ✓ Product/text ekdom exact. " + engineNote(d));
        } catch (e) { setStatus("Error: Image bosate problem — " + e.message, "err"); }
      };
      scene.onerror = function () { setStatus("⚠ Scene load hoyni — abar try korun.", "err"); };
      scene.src = "data:" + museMime(d.image) + ";base64," + d.image;
    });
  });
  if ($("museExpRun")) $("museExpRun").addEventListener("click", function () {
    var ratio = $("museExpRatio").value, btn = $("museExpRun");
    var parts = ratio.split(":"), rw = parseFloat(parts[0]), rh = parseFloat(parts[1]);
    btn.disabled = true; setStatus("Document size check korchi…");
    cs.evalScript("auraDocSize()", function (res) {
      var s = (res == null) ? "" : String(res);
      var m = s.match(/^(\d+)\|(\d+)$/);
      if (!m) { btn.disabled = false; setStatus(s || "Error: Photoshop-e document khola ache to?", "err"); return; }
      var docW = parseInt(m[1], 10), docH = parseInt(m[2], 10);
      var cur = docW / docH, target = rw / rh, dir, addPx;
      if (Math.abs(cur - target) < 0.01) { btn.disabled = false; setStatus("Document already " + ratio + " ratio-te ache — onno ratio select korun.", "err"); return; }
      if (target > cur) { dir = "horiz"; addPx = Math.max(20, Math.round((docH * target - docW) / 2)); }
      else { dir = "vert"; addPx = Math.max(20, Math.round((docW / target - docH) / 2)); }
      /* reuse existing Free AI Expand flow with computed direction/pads */
      if ($("expandDir")) $("expandDir").value = dir;
      if ($("expAddPx")) $("expAddPx").value = addPx;
      if ($("genPrompt")) $("genPrompt").value = ($("museExpPrompt").value || "").trim();
      btn.disabled = false;
      if ($("runFreeAIExpand")) { setStatus("Muse expand shuru (" + ratio + ")…"); $("runFreeAIExpand").click(); }
      else setStatus("Error: Expand button pawa jayni — panel reload korun.", "err");
    });
  });




  /* v2.91: strong default outpaint instruction sent in the prompt field
     itself, so quality does not depend on the undeployed worker prompt.
     Worker slices userPrompt to 300 chars: default first, user appended. */
  /* v2.94 CONNECTED + NO-INVENTED-FURNITURE prompt (298 chars, tested live
     expand-debug6: positive "empty surface/foreground empty" wording beat
     negative-only list — flux invented white chair backs + warped red
     chairs with old prompt; final prompt gave plain connected floor,
     flowers continuing above, no new furniture). */
  var EXPAND_DEFAULT_PROMPT = "Outpaint blank area as empty surface seamlessly connected: plain floor/ceiling/wall/carpet, same perspective/material/light/colours, no seam/cracks/patterns. Foreground empty: NO new chairs/tables/furniture/objects/people, no duplicated/warped furniture. Edge flowers/lights continue. Product same.";

  /* v2.95 BIG-PIXEL expand (Noyon: chhoto pixel-e line ashe): canvas
     max-dim adaptive 1280/1536/1920 by doc size (was fixed 1024, AI
     layer upscaled -> soft + join line). Live-tested expand-debug7:
     1280/1536/1920 all accepted by flux, ~8-10s, JPEG q95 payload
     0.5-0.9M b64 (worker caps image 4M / refImage 2M). Dims multiple
     of 16: flux snaps output to 16 (1224->1216), exact-size return
     avoids resize shift at the join. */
  function expandMaxDim(docMax) {
    if (docMax > 2400) return 1536; // bridge speed cap
    if (docMax > 1100) return 1536;
    return 1280;
  }
  function expandDim16(v) { return Math.max(256, Math.round(v / 16) * 16); }
  function expandPrompt(userPrompt) {
    var u = (userPrompt || "").trim();
    var p = EXPAND_DEFAULT_PROMPT + (u ? " " + u : "");
    return p.slice(0, 300);
  }
  /* v2.91 white-band guard: scan the FILLED region (pad area when maskData
     is null, else mask>128) for (a) overall near-white fraction and
     (b) any contiguous near-white horizontal/vertical BAND (row/col where
     >=85% of filled pixels are near-white) thicker than ~2% of size.
     Old guard only checked overall pad fraction >0.45, so a thick white
     band in one pad (e.g. bottom only) passed and got placed. */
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
  /* 1px near-invisible alpha at corners so Photoshop layer bounds = full
     PNG rect (bounds-fit placement otherwise stretches one-sided pads). */
  function expandCornerAlpha(canvas, refCanvas) {
    /* alpha=2 corner so PS layer bounds = full PNG; RGB copied from the
       reference (original/input) corner so the 2/255 blend over an
       original corner pixel reproduces that pixel, never AI colour. */
    try {
      var cx = canvas.getContext("2d");
      var id = cx.getImageData(0, 0, canvas.width, canvas.height), d = id.data;
      var rd = null;
      if (refCanvas) {
        var rc = document.createElement("canvas");
        rc.width = canvas.width; rc.height = canvas.height;
        rc.getContext("2d").drawImage(refCanvas, 0, 0, canvas.width, canvas.height);
        rd = rc.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
      }
      var pts = [0, canvas.width - 1, (canvas.height - 1) * canvas.width,
                 canvas.height * canvas.width - 1];
      for (var k = 0; k < pts.length; k++) { var i = pts[k] * 4;
        if (d[i + 3] < 2) { d[i + 3] = 2;
          if (rd) { d[i] = rd[i]; d[i + 1] = rd[i + 1]; d[i + 2] = rd[i + 2]; } } }
      cx.putImageData(id, 0, 0);
    } catch (e) {}
    return canvas;
  }

  /* Expand composite v3.02 SEAM FIX (verified expand-debug10 on Noyon's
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
      /* --- (a) alignment v3.02: scale+shift search. Bridge model
         redraws scene at slightly different scale (screenshot 14:35:
         bottom fill zoomed, chairs cut at horizontal seam) — shift-only
         could not connect geometry. Search uniform scale 0.86-1.16
         around original centre + shift, warp AI to match original. --- */
      var er = Math.round(40 * sc), step = 6;
      var ccx = pl + dw / 2, ccy = pt + dh / 2;
      function grayA(xx, yy) { var j = (yy * tw + xx) * 4;
        return (a[j] + a[j + 1] + a[j + 2]) / 3; }
      function grayO(xx, yy) { var j = (yy * dw + xx) * 4;
        return (o[j] + o[j + 1] + o[j + 2]) / 3; }
      function sadFor(s, dx, dy) {
        var sad = 0, n = 0;
        for (var yy = er; yy < dh - er; yy += step)
          for (var xx = er; xx < dw - er; xx += step) {
            var axx = Math.round((pl + xx - ccx) / s + ccx - dx);
            var ayy = Math.round((pt + yy - ccy) / s + ccy - dy);
            if (axx < 0 || ayy < 0 || axx >= tw || ayy >= th) continue;
            sad += Math.abs(grayO(xx, yy) - grayA(axx, ayy)); n++;
          }
        return n > 200 ? sad / n : 1e18;
      }
      var bestSad = 1e18, bestS = 1, bestDx = 0, bestDy = 0, dx, dy, ss;
      if (dw > er * 2 + 40 && dh > er * 2 + 40) {
        for (ss = 0.86; ss <= 1.161; ss += 0.02)
          for (dy = -40; dy <= 40; dy += 8)
            for (dx = -40; dx <= 40; dx += 8) {
              var v1 = sadFor(ss, dx, dy);
              if (v1 < bestSad) { bestSad = v1; bestS = ss; bestDx = dx; bestDy = dy; }
            }
        for (ss = bestS - 0.02; ss <= bestS + 0.021; ss += 0.005)
          for (dy = bestDy - 8; dy <= bestDy + 8; dy += 2)
            for (dx = bestDx - 8; dx <= bestDx + 8; dx += 2) {
              var v2 = sadFor(ss, dx, dy);
              if (v2 < bestSad) { bestSad = v2; bestS = ss; bestDx = dx; bestDy = dy; }
            }
      }
      if (bestSad > 32) { bestS = 1; bestDx = 0; bestDy = 0; }
      if (bestS !== 1 || bestDx || bestDy) {
        var src = new Uint8ClampedArray(a);
        for (y = 0; y < th; y++) {
          var sy = Math.max(0, Math.min(th - 1, Math.round((y - ccy) / bestS + ccy - bestDy)));
          for (x = 0; x < tw; x++) {
            var sx = Math.max(0, Math.min(tw - 1, Math.round((x - ccx) / bestS + ccx - bestDx)));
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
            /* v3.02 feather band: blend aligned AI into original near
               pad-side edges (smoothstep over ~56px) so join has no
               hard cut; deep interior stays pixel-exact. */
            var oi0 = ((y - pt) * dw + (x - pl)) * 4;
            var bd = 1e9;
            if (pl > 0) bd = Math.min(bd, x - pl);
            if (pl + dw < tw) bd = Math.min(bd, pl + dw - 1 - x);
            if (pt > 0) bd = Math.min(bd, y - pt);
            if (pt + dh < th) bd = Math.min(bd, pt + dh - 1 - y);
            var band = Math.max(24, Math.round(56 * sc));
            var al = bd >= band ? 0 : 1 - bd / band;
            al = al * al * (3 - 2 * al);
            for (c = 0; c < 3; c++) a[i + c] = o[oi0 + c] * (1 - al) + a[i + c] * al;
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
  /* v3.02: bridge/Muse instruction with original rect position so the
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

  /* Clean expand source (v2.89): remove internal uniform white bands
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
               rowSegs: segs(keepRows), colSegs: segs(keepCols),
               internal: !(contiguous(keepRows) && contiguous(keepCols)),
               removed: (h - keepRows.length) + (w - keepCols.length) };
    } catch (e) { return null; }
  }

  /* ---- Free AI Expand (Cloudflare Workers AI inpainting via design360n-api, no key/billing) ---- */
  if ($("runFreeAIExpand")) $("runFreeAIExpand").addEventListener("click", function () {
    var dir = $("expandDir") ? $("expandDir").value : "all";
    var addPx = parseInt($("expAddPx") ? $("expAddPx").value : "200", 10) || 200;
    if (addPx < 20) addPx = 200;
    var prompt = $("genPrompt") ? ($("genPrompt").value || "").trim() : "";
    var btn = $("runFreeAIExpand"); btn.disabled = true;
    function fail(msg) { btn.disabled = false; setStatus(msg, "err"); }
    setStatus("Exporting canvas for Free AI Expand…");
    cs.evalScript("auraExportExpandSource()", function (res) {
      var s = (res == null) ? "" : String(res);
      if (s.indexOf("PATH:") !== 0) { fail(s || "Error: Canvas export failed. Photoshop-e ekta document khola ache to?"); return; }
      var parts = s.substring(5).split("|");
      var inPath = parts[0].trim(), sw = parseInt(parts[1], 10), sh = parseInt(parts[2], 10);
      var docW = parseInt(parts[3], 10) || sw, docH = parseInt(parts[4], 10) || sh;
      var fsMod = null, osMod = null, pathMod = null;
      try { fsMod = require("fs"); osMod = require("os"); pathMod = require("path"); } catch (eReq) {}
      if (!fsMod) { fail("Error: CEP Node.js fs module unavailable."); return; }
      var img = new Image();
      img.onload = function () {
        try {
          var cleanedSrc = cleanExpandSource(img);
          var srcImgPS = cleanedSrc ? cleanedSrc.canvas : img;
          if (cleanedSrc) { sw = cleanedSrc.width; sh = cleanedSrc.height;
            setStatus("Sada band/frame remove korechi — asol photo diye expand korchi…"); }
          /* doc-space pads (slider px = document px) */
          var dpl = 0, dpr = 0, dpt = 0, dpb = 0;
          if (dir === "all") { dpl = Math.round(addPx/2); dpr = addPx - dpl; dpt = Math.round(addPx/2); dpb = addPx - dpt; }
          else if (dir === "left") dpl = addPx;
          else if (dir === "right") dpr = addPx;
          else if (dir === "top") dpt = addPx;
          else if (dir === "bottom") dpb = addPx;
          else if (dir === "horiz") { dpl = addPx; dpr = addPx; }
          else if (dir === "vert") { dpt = Math.round(addPx * 2 * 0.65); dpb = addPx * 2 - dpt; }
          var finalW = docW + dpl + dpr, finalH = docH + dpt + dpb;
          /* v2.91: if the document already contains a blank/transparent
             edge strip (canvas enlarged Generative-Expand style), the
             cleaned photo occupies only part of the doc. Map the hole to
             that effective rect so the AI layer COVERS the blank strip
             instead of the strip showing white through the hole. If a
             white band was stitched out from the MIDDLE, mapping is
             impossible: place a full composite layer over everything. */
          var effL = 0, effT = 0, effW = docW, effH = docH, holeRects = null;
          if (cleanedSrc && !cleanedSrc.internal) {
            effL = Math.round(cleanedSrc.left * docW / cleanedSrc.srcW);
            effT = Math.round(cleanedSrc.top * docH / cleanedSrc.srcH);
            effW = Math.round(cleanedSrc.width * docW / cleanedSrc.srcW);
            effH = Math.round(cleanedSrc.height * docH / cleanedSrc.srcH);
          }
          /* SEAM FIX + v2.95 big pixels: canvas max-dim adaptive
             1280/1536/1920 (flux reference = full canvas, output =
             canvas size, dims multiple of 16 for exact-size return) */
          var inScale = expandMaxDim(Math.max(finalW, finalH)) / Math.max(finalW, finalH);
          var tw = expandDim16(finalW * inScale);
          var th = expandDim16(finalH * inScale);
          var kx = tw / finalW, ky = th / finalH;
          var pl = Math.round((dpl + effL) * kx), pt = Math.round((dpt + effT) * ky);
          var dw = Math.max(8, Math.round(effW * kx)), dh = Math.max(8, Math.round(effH * ky));
          if (pl + dw > tw) dw = tw - pl;
          if (pt + dh > th) dh = th - pt;
          var c = document.createElement("canvas"); c.width = tw; c.height = th;
          var ctx = c.getContext("2d"); ctx.imageSmoothingQuality = "high";
          /* WHITE pad (v2.89): flux fills white with new scene; mirrored
             pad was preserved as duplicates. Cleaned original centred. */
          ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, tw, th);
          if (cleanedSrc && cleanedSrc.internal && cleanedSrc.rowSegs) {
            /* white band stitched out of the MIDDLE: draw each original
               segment at its TRUE position, hole over every segment —
               AI fills pad + band only, product/text never covered. */
            holeRects = [];
            cleanedSrc.rowSegs.forEach(function (rs) {
              cleanedSrc.colSegs.forEach(function (cs2) {
                var hx = Math.round((dpl + cs2[0] * docW / cleanedSrc.srcW) * kx);
                var hy = Math.round((dpt + rs[0] * docH / cleanedSrc.srcH) * ky);
                var hw = Math.max(1, Math.round((cs2[1] - cs2[0] + 1) * docW / cleanedSrc.srcW * kx));
                var hh = Math.max(1, Math.round((rs[1] - rs[0] + 1) * docH / cleanedSrc.srcH * ky));
                holeRects.push([hx, hy, hw, hh]);
                ctx.drawImage(img, cs2[0], rs[0], cs2[1] - cs2[0] + 1, rs[1] - rs[0] + 1,
                              hx, hy, hw, hh);
              });
            });
            pl = Math.round(dpl * kx); pt = Math.round(dpt * ky);
            dw = Math.max(8, Math.round(docW * kx)); dh = Math.max(8, Math.round(docH * ky));
          } else {
            ctx.drawImage(srcImgPS, 0, 0, sw, sh, pl, pt, dw, dh);
          }
          var mc = document.createElement("canvas"); mc.width = tw; mc.height = th;
          var mctx = mc.getContext("2d");
          mctx.fillStyle = "#ffffff"; mctx.fillRect(0, 0, tw, th);
          mctx.fillStyle = "#000000";
          var inset = 4;
          mctx.fillRect(pl + inset, pt + inset, Math.max(1, dw - inset * 2), Math.max(1, dh - inset * 2));
          var outW = tw, outH = th;
          var canvasB64 = c.toDataURL("image/jpeg", 0.95).split(",")[1];
          var maskB64 = mc.toDataURL("image/png").split(",")[1];
          setStatus("Free AI expanding (sharp HD)… 15-45 sec lagte pare");
          (function attemptExpand(retried) {
          museImageRoute({ kind: "expand", prompt: expandPrompt(prompt),
            instruction: expandInstruction(tw, th, pl, pt, dw, dh, prompt),
            image: canvasB64, mask: maskB64, width: tw, height: th,
            variations: museVariations() }, function (data) {
            if (!data || !data.ok || !data.images || !data.images.length) {
              fail("⚠ Expand hoyni: " + ((data && data.error) || "AI busy") + " — ektu pore abar try korun.");
              return;
            }
            var paths = [], pending = data.images.length, blankSeen = false;
            data.images.forEach(function (imgB64, vi) {
              var ai = new Image();
              ai.onload = function () {
                try {
                  var chk = expandBlankCheck(ai, tw, th, dw, dh, pl, pt, null);
                  if (chk.blank) blankSeen = true;
                  else {
                    var comp;
                    if (expandExact()) {
                      var srcCrop = document.createElement("canvas");
                      srcCrop.width = dw; srcCrop.height = dh;
                      srcCrop.getContext("2d").drawImage(c, pl, pt, dw, dh, 0, 0, dw, dh);
                      comp = expandCompositeCanvas(ai, srcCrop, tw, th, dw, dh, pl, pt, false, holeRects);
                    } else comp = expandWholeCanvas(ai, tw, th);
                    expandCornerAlpha(comp, c);
                    var outPath = pathMod.join(osMod.tmpdir(), "design360n_ai_expand_" + vi + ".png");
                    fsMod.writeFileSync(outPath, Buffer.from(comp.toDataURL("image/png").split(",")[1], "base64"));
                    paths[vi] = outPath.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
                  }
                } catch (eC) {}
                if (--pending > 0) return;
                paths = paths.filter(Boolean);
                if (!paths.length) {
                  if (blankSeen && !retried) { setStatus("AI sada band rekhe diyeche — abar try korchi…"); attemptExpand(true); return; }
                  fail("⚠ AI expand-e sada band asche, tai result bosai nai. Abar try korun, ba Selection Expand use korun.");
                  return;
                }
                cs.evalScript("auraPrepareExpandCanvasExact(" + dpl + "," + dpt + "," + dpr + "," + dpb + ")", function (r2) {
                  var s2 = (r2 == null) ? "" : String(r2);
                  if (s2.indexOf("OK") !== 0) { fail(s2 || "Error: Canvas resize failed."); return; }
                  btn.disabled = false;
                  paths.forEach(function (escOut, i2) {
                    run('auraPlaceAIResultExact("' + escOut + '", "Generative Expand ' + (i2 + 1) + '", 0, 0, ' +
                        finalW + ", " + finalH + ", " + (i2 === 0 ? "true" : "false") + ")",
                        (expandExact()
                          ? "Expand placed ✓ product/text/image ekdom exact, AI shudhu khali jayga fill koreche "
                          : "Expand placed ✓ seamless whole-AI result (product/text redraw hote pare) ") + engineNote(data) + (paths.length > 1 ? " 2 variation layer-e ache — eye icon diye toggle kore pochondo korun." : ""));
                  });
                });
              };
              ai.onerror = function () { if (--pending === 0 && !paths.filter(Boolean).length) fail("⚠ AI result load hoyni — abar try korun."); };
              ai.src = "data:" + museMime(imgB64) + ";base64," + imgB64;
            });
          });
          })(false);
        } catch (e) { fail("Error: " + e.message); }
      };
      img.onerror = function () { fail("Error: Exported canvas load failed."); };
      try { img.src = "data:image/png;base64," + fsMod.readFileSync(inPath).toString("base64"); }
      catch (eRd) { fail("Error: Could not read exported canvas: " + eRd.message); }
    });
  });


  /* ---- v2.91 SELECTION EXPAND (Generative-Expand style) ----
     User enlarges canvas (Crop tool) or not, selects the empty/new area
     (marquee/lasso, may include some existing edge), clicks Selection
     Expand. JSX exports composite + selection mask; selected area is
     whitened in the AI input; result is composited ONLY inside the
     selection (feathered edge) as a NEW layer, original untouched. */
  function maskAlphaCanvas(maskImg, tw, th, featherPx) {
    var c = document.createElement("canvas"); c.width = tw; c.height = th;
    var cx = c.getContext("2d"); cx.imageSmoothingQuality = "high";
    try { cx.filter = "blur(" + featherPx + "px)"; } catch (eF) {}
    cx.drawImage(maskImg, 0, 0, tw, th);
    try { cx.filter = "none"; } catch (eF2) {}
    var id = cx.getImageData(0, 0, tw, th), d = id.data;
    for (var i = 0; i < d.length; i += 4) {
      var lum = Math.max(d[i], d[i + 1], d[i + 2]);
      /* erode remap: blurred mask alpha must be 0 OUTSIDE the selection
         so AI never blends over product/text next to the selection;
         feather lives inside the selected area only. */
      var av = Math.max(0, Math.min(255, Math.round((lum - 150) / 105 * 255)));
      d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = av;
    }
    cx.putImageData(id, 0, 0);
    return c;
  }

  /* Selection composite (PRODUCT/TEXT EXACT): alpha 0 outside selection;
     inside, feather strip RGB blends from nearest outside-selection
     original colour (BFS edge propagation) to AI at FULL alpha, so no
     white halo over the empty area below and no AI over product/text. */
  function selectionCompositeCanvas(ai, compImg, maskImg, tw, th, featherPx) {
    var out = document.createElement("canvas"); out.width = tw; out.height = th;
    var octx = out.getContext("2d"); octx.imageSmoothingQuality = "high";
    octx.drawImage(ai, 0, 0, tw, th);
    var cc = document.createElement("canvas"); cc.width = tw; cc.height = th;
    cc.getContext("2d").drawImage(compImg, 0, 0, tw, th);
    var mc = document.createElement("canvas"); mc.width = tw; mc.height = th;
    mc.getContext("2d").drawImage(maskImg, 0, 0, tw, th);
    var A = octx.getImageData(0, 0, tw, th), a = A.data;
    var cd = cc.getContext("2d").getImageData(0, 0, tw, th).data;
    var md = mc.getContext("2d").getImageData(0, 0, tw, th).data;
    var N = tw * th, sel = new Uint8Array(N), base = new Float32Array(N * 3);
    var depth = new Int16Array(N), queue = [], i, x, y;
    var aiEdge = new Float32Array(N * 3); /* v3.02 boundary AI colour */
    for (i = 0; i < N; i++) {
      sel[i] = md[i * 4] > 128 ? 1 : 0;
      depth[i] = sel[i] ? -1 : 0;
      if (!sel[i]) { base[i*3] = cd[i*4]; base[i*3+1] = cd[i*4+1]; base[i*3+2] = cd[i*4+2]; }
    }
    for (y = 0; y < th; y++) for (x = 0; x < tw; x++) {
      i = y * tw + x;
      if (sel[i] && ((x > 0 && !sel[i-1]) || (x < tw-1 && !sel[i+1]) ||
                     (y > 0 && !sel[i-tw]) || (y < th-1 && !sel[i+tw]))) {
        depth[i] = 1;
        var nb = !sel[i-1] && x > 0 ? i-1 : (!sel[i+1] && x < tw-1 ? i+1 :
                 (!sel[i-tw] && y > 0 ? i-tw : i+tw));
        base[i*3] = base[nb*3]; base[i*3+1] = base[nb*3+1]; base[i*3+2] = base[nb*3+2];
        aiEdge[i*3] = a[i*4]; aiEdge[i*3+1] = a[i*4+1]; aiEdge[i*3+2] = a[i*4+2];
        queue.push(i);
      }
    }
    var maxDepth = Math.round(Math.max(tw, th) * 0.12), head = 0; /* v3.02 wide tone decay */
    while (head < queue.length) {
      i = queue[head++]; x = i % tw; y = (i - x) / tw;
      if (depth[i] >= maxDepth) continue;
      var nbs = [x > 0 ? i-1 : -1, x < tw-1 ? i+1 : -1, y > 0 ? i-tw : -1, y < th-1 ? i+tw : -1];
      for (var k = 0; k < 4; k++) {
        var n = nbs[k];
        if (n >= 0 && sel[n] && depth[n] < 0) {
          depth[n] = depth[i] + 1;
          base[n*3] = base[i*3]; base[n*3+1] = base[i*3+1]; base[n*3+2] = base[i*3+2];
          aiEdge[n*3] = aiEdge[i*3]; aiEdge[n*3+1] = aiEdge[i*3+1]; aiEdge[n*3+2] = aiEdge[i*3+2];
          queue.push(n);
        }
      }
    }
    for (i = 0; i < N; i++) {
      var j = i * 4;
      if (!sel[i]) { a[j + 3] = 0; continue; }
      var dd = depth[i] < 0 ? maxDepth : depth[i];
      /* v3.02: AI + boundary tone offset decaying into fill (no
         edge-extend streak, no guard band); at boundary fill colour =
         original edge colour, relaxes to AI tone ~120px in. */
      var wgt2 = Math.exp(-dd / Math.max(20, Math.max(tw, th) * 0.078));
      for (var c = 0; c < 3; c++) {
        var off = Math.max(-40, Math.min(40, base[i*3+c] - aiEdge[i*3+c]));
        a[j + c] = Math.round(a[j + c] + off * wgt2);
      }
      a[j + 3] = 255;
    }
    octx.putImageData(A, 0, 0);
    return out;
  }

  /* v2.93 SELECT-ALL EXPAND: Noyon's natural workflow is enlarge canvas,
     Ctrl+A (select whole canvas), Selection Expand — empty white top/bottom
     must fill, photo/product/text in the middle must stay pixel-exact.
     Effective fill = EMPTY area inside selection only. Empty = transparent
     or near-white pixels EDGE-CONNECTED to the canvas border (flood fill),
     so interior white (white label, white text bg inside the photo) is
     content and is never eaten. Disjoint regions (top+bottom) fill in one
     operation because the mask simply contains both. */
  function effectiveFillMask(compImg, maskImg, tw, th) {
    var cc = document.createElement("canvas"); cc.width = tw; cc.height = th;
    cc.getContext("2d").drawImage(compImg, 0, 0, tw, th);
    var mc0 = document.createElement("canvas"); mc0.width = tw; mc0.height = th;
    mc0.getContext("2d").drawImage(maskImg, 0, 0, tw, th);
    var cd = cc.getContext("2d").getImageData(0, 0, tw, th).data;
    var md = mc0.getContext("2d").getImageData(0, 0, tw, th).data;
    var N = tw * th, sel = new Uint8Array(N), cand = new Uint8Array(N);
    var empty = new Uint8Array(N), i, x, y, selN = 0;
    for (i = 0; i < N; i++) {
      var j = i * 4;
      sel[i] = md[j] > 128 ? 1 : 0;
      if (sel[i]) selN++;
      cand[i] = (sel[i] && (cd[j + 3] < 12 ||
        (cd[j] >= 246 && cd[j + 1] >= 246 && cd[j + 2] >= 246))) ? 1 : 0;
    }
    /* flood fill from canvas border (2px tolerance for inset selections) */
    var queue = [];
    for (y = 0; y < th; y++) for (x = 0; x < tw; x++) {
      if (x > 1 && x < tw - 2 && y > 1 && y < th - 2) continue;
      i = y * tw + x;
      if (cand[i] && !empty[i]) { empty[i] = 1; queue.push(i); }
    }
    var head = 0, emptyN = 0;
    while (head < queue.length) {
      i = queue[head++]; emptyN++; x = i % tw; y = (i - x) / tw;
      var nbs = [x > 0 ? i - 1 : -1, x < tw - 1 ? i + 1 : -1,
                 y > 0 ? i - tw : -1, y < th - 1 ? i + tw : -1];
      for (var k = 0; k < 4; k++) {
        var n = nbs[k];
        if (n >= 0 && cand[n] && !empty[n]) { empty[n] = 1; queue.push(n); }
      }
    }
    var selFrac = selN / N;
    var emptyFracSel = selN ? emptyN / selN : 0;
    var contentFrac = selN ? (selN - emptyN) / selN : 0;
    /* Fill empty-only when selection contains real content AND a
       substantial edge-connected empty area (select-all on enlarged
       canvas, or selection covering photo + empty margins). Selecting
       mostly-empty area keeps old behaviour (fill whole selection,
       incl. a little photo edge for blending). */
    var emptyOnly = emptyN > N * 0.02 &&
      (contentFrac > 0.2 || selFrac > 0.92) && emptyFracSel >= 0.05;
    var out = document.createElement("canvas"); out.width = tw; out.height = th;
    var octx = out.getContext("2d");
    if (emptyOnly) {
      var id = octx.createImageData(tw, th), d = id.data;
      for (i = 0; i < N; i++) {
        var jj = i * 4, v = empty[i] ? 255 : 0;
        d[jj] = v; d[jj + 1] = v; d[jj + 2] = v; d[jj + 3] = 255;
      }
      octx.putImageData(id, 0, 0);
    } else {
      octx.drawImage(maskImg, 0, 0, tw, th);
    }
    return { canvas: out, emptyOnly: emptyOnly, selFrac: selFrac,
             emptyFracSel: emptyFracSel, contentFrac: contentFrac };
  }
  function runSelectionExpand(btn) {
    btn.disabled = true;
    var userPrompt = $("museSelExpPrompt") ? ($("museSelExpPrompt").value || "").trim() : "";
    function fail(msg) { btn.disabled = false; setStatus(msg, "err"); }
    setStatus("Selection check korchi…");
    cs.evalScript("auraExportSelectionExpand()", function (res) {
      var s = (res == null) ? "" : String(res);
      if (s.indexOf("NOSEL") === 0) {
        fail("⚠ Age selection korun: canvas boro kore pura select (Ctrl+A) korun, ba khali jayga-ta Marquee/Lasso diye select korun, tarpor Selection Expand chap din.");
        return;
      }
      if (s.indexOf("PATH:") !== 0) { fail(s || "Error: Selection export failed. Document khola ache to?"); return; }
      var parts = s.substring(5).split("|");
      var compPath = parts[0].trim(), maskPath = (parts[1] || "").trim();
      var docW = parseInt(parts[2], 10), docH = parseInt(parts[3], 10);
      var selL = parseFloat(parts[4]), selT = parseFloat(parts[5]);
      var selR = parseFloat(parts[6]), selB = parseFloat(parts[7]);
      if (!docW || !docH || !maskPath) { fail("Error: Selection export incomplete — abar try korun."); return; }
      var fsMod = null, osMod = null, pathMod = null;
      try { fsMod = require("fs"); osMod = require("os"); pathMod = require("path"); } catch (eReq) {}
      if (!fsMod) { fail("Error: CEP Node.js fs module unavailable."); return; }
      var compImg = new Image(), maskImg = new Image(), loaded = 0;
      function bothLoaded() {
        if (++loaded < 2) return;
        try {
          var inScale = expandMaxDim(Math.max(docW, docH)) / Math.max(docW, docH);
          var tw = expandDim16(docW * inScale);
          var th = expandDim16(docH * inScale);
          var feather = Math.max(3, Math.round(Math.min(tw, th) * 0.008));
          /* v2.93: select-all / huge selection on enlarged canvas fills
             ONLY the edge-connected empty area; content stays exact. */
          var eff = effectiveFillMask(compImg, maskImg, tw, th);
          var fillMask = eff.canvas;
          /* PRODUCT/TEXT guard: only when the fill would really
             regenerate existing content (no substantial empty area to
             fill instead). Warn in Banglish, require 2nd click. */
          if (!eff.emptyOnly && eff.contentFrac > 0.2) {
            var selKey = [selL, selT, selR, selB, docW, docH].join(",");
            if (runSelectionExpand._confirmKey !== selKey) {
              runSelectionExpand._confirmKey = selKey;
              fail(eff.selFrac > 0.92
                ? "⚠ Pura canvas select kora, kintu khali/sada jayga nai — expand korle pura image/product/text CHANGE hoye jabe. Canvas boro kore khali jayga rekhe abar korun. Tobu korte chaile abar Selection Expand chap din."
                : "⚠ Selection-er vitore product/text/content ache — Selection Expand korle oi ongsho CHANGE hobe. Product/text thik rakhte shudhu khali jayga select korun, ba canvas boro kore pura select (Ctrl+A) korun — tokhon shudhu khali jayga fill hobe. Tobu korte chaile abar Selection Expand chap din.");
              return;
            }
          }
          /* AI input: composite with FILL area whitened (blank = fill);
             existing content stays visible so AI continues the scene */
          var c = document.createElement("canvas"); c.width = tw; c.height = th;
          var ctx = c.getContext("2d"); ctx.imageSmoothingQuality = "high";
          ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, tw, th);
          ctx.drawImage(compImg, 0, 0, tw, th);
          ctx.drawImage(maskAlphaCanvas(fillMask, tw, th, feather), 0, 0);
          /* mask for worker + blank guard (white = fill) */
          var mc = document.createElement("canvas"); mc.width = tw; mc.height = th;
          var mctx = mc.getContext("2d");
          mctx.fillStyle = "#000000"; mctx.fillRect(0, 0, tw, th);
          mctx.drawImage(fillMask, 0, 0, tw, th);
          var maskData = mctx.getImageData(0, 0, tw, th).data;
          var canvasB64 = c.toDataURL("image/jpeg", 0.95).split(",")[1];
          var maskB64 = mc.toDataURL("image/png").split(",")[1];
          setStatus("Selection Expand korche… 15-45 sec lagte pare");
          (function attemptSel(retried) {
            museImageRoute({ kind: "expand", prompt: expandPrompt(userPrompt),
              instruction: expandInstruction(tw, th, Math.round(selL/docW*tw), Math.round(selT/docH*th), Math.round((selR-selL)/docW*tw), Math.round((selB-selT)/docH*th), userPrompt),
              image: canvasB64, mask: maskB64, width: tw, height: th,
              variations: museVariations() }, function (data) {
              if (!data || !data.ok || !data.images || !data.images.length) {
                fail("⚠ Selection Expand hoyni: " + ((data && data.error) || "AI busy") + " — abar try korun.");
                return;
              }
              var paths = [], pending = data.images.length, blankSeen = false;
              data.images.forEach(function (imgB64, vi) {
                var ai = new Image();
                ai.onload = function () {
                  try {
                    var chk = expandBlankCheck(ai, tw, th, 0, 0, 0, 0, maskData);
                    if (chk.blank) blankSeen = true;
                    else {
                      var out = selectionCompositeCanvas(ai, compImg, fillMask, tw, th, feather);
                      expandCornerAlpha(out, c);
                      var outPath = pathMod.join(osMod.tmpdir(), "design360n_sel_expand_" + vi + ".png");
                      fsMod.writeFileSync(outPath, Buffer.from(out.toDataURL("image/png").split(",")[1], "base64"));
                      paths[vi] = outPath.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
                    }
                  } catch (eC) {}
                  if (--pending > 0) return;
                  paths = paths.filter(Boolean);
                  if (!paths.length) {
                    if (blankSeen && !retried) { setStatus("AI sada band rekhe diyeche — abar try korchi…"); attemptSel(true); return; }
                    fail("⚠ AI sada band dicche, tai result bosai nai. Selection-ta ektu boro kore abar try korun.");
                    return;
                  }
                  btn.disabled = false;
                  paths.forEach(function (escOut, i2) {
                    run('auraPlaceAIResultExact("' + escOut + '", "Generative Expand ' + (i2 + 1) + '", 0, 0, ' +
                        docW + ", " + docH + ", " + (i2 === 0 ? "true" : "false") + ")",
                        (eff.emptyOnly
                          ? "Sada/khali jayga fill korechi, image/product/text thik ache ✓ "
                          : "Selection Expand placed ✓ ") + engineNote(data) +
                        (paths.length > 1 ? " 2 variation layer-e ache — eye icon toggle kore pochondo korun." : ""));
                  });
                };
                ai.onerror = function () { if (--pending === 0 && !paths.filter(Boolean).length) fail("⚠ AI result load hoyni — abar try korun."); };
                ai.src = "data:" + museMime(imgB64) + ";base64," + imgB64;
              });
            });
          })(false);
        } catch (e) { fail("Error: " + e.message); }
      }
      compImg.onload = bothLoaded; maskImg.onload = bothLoaded;
      compImg.onerror = maskImg.onerror = function () { fail("Error: Exported selection image load failed."); };
      try {
        compImg.src = "data:image/png;base64," + fsMod.readFileSync(compPath).toString("base64");
        maskImg.src = "data:image/png;base64," + fsMod.readFileSync(maskPath).toString("base64");
      } catch (eRd) { fail("Error: Could not read exported selection: " + eRd.message); }
    });
  }
  if ($("museSelExpRun")) $("museSelExpRun").addEventListener("click", function () { runSelectionExpand(this); });
  if ($("museSelExpRun2")) $("museSelExpRun2").addEventListener("click", function () { runSelectionExpand(this); });

  /* Unsharp-mask convolution (detail pass on AI expanded area) */
  function sharpenCanvas(cv, amount) {
    try {
      var w = cv.width, h = cv.height;
      if (w * h > 4200000) return; /* skip huge canvases for speed */
      var ctx = cv.getContext("2d");
      var src = ctx.getImageData(0, 0, w, h), dst = ctx.createImageData(w, h);
      var s = src.data, d = dst.data, a = amount;
      for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4;
        var xm = x > 0 ? i - 4 : i, xp = x < w - 1 ? i + 4 : i;
        var ym = y > 0 ? i - w * 4 : i, yp = y < h - 1 ? i + w * 4 : i;
        for (var ch = 0; ch < 3; ch++)
          d[i + ch] = s[i + ch] + a * (4 * s[i + ch] - s[xm + ch] - s[xp + ch] - s[ym + ch] - s[yp + ch]) / 2;
        d[i + 3] = s[i + 3];
      }
      ctx.putImageData(dst, 0, 0);
    } catch (e) {}
  }

  /* ---- Gemini AI Extreme Expand / Fill (BYOK Free API Key via CEP Node.js + fetch) ---- */
  /* Muse key + engine wiring (Gemini pattern-e Muse) */
  var museKeyInput = $("museApiKey");
  if (museKeyInput) {
    try { museKeyInput.value = localStorage.getItem("design360n_muse_key") || ""; } catch (e) {}
    museKeyInput.addEventListener("input", function () {
      try { localStorage.setItem("design360n_muse_key", museKeyInput.value.trim()); } catch (e) {}
    });
  }
  (function () {
    var saved = "bridge";
    try { saved = localStorage.getItem("design360n_muse_engine") || "bridge"; } catch (e) {}
    syncMuseEngineSelectors(saved);
    var sels = document.querySelectorAll(".muse-engine-sel");
    for (var i = 0; i < sels.length; i++) (function (sel) {
      sel.addEventListener("change", function () {
        try { localStorage.setItem("design360n_muse_engine", sel.value); } catch (e) {}
        syncMuseEngineSelectors(sel.value);
        setStatus("Engine: " + sel.options[sel.selectedIndex].text, "ok");
      });
    })(sels[i]);
  })();
  if ($("getMuseKey")) $("getMuseKey").addEventListener("click", function () {
    cs.openURLInDefaultBrowser("https://dev.meta.ai/docs/overview");
    setStatus("dev.meta.ai khulechi — API key baniye paste korun. Note: Muse API-te payment method lagbe ($0.01/image), free na. Free chaile Free Bridge select korun.", "ok");
  });
  if ($("runGeminiFill")) $("runGeminiFill").addEventListener("click", function () {
    /* v2.96: Muse route (key/bridge/free selector), Gemini removed */
    var userPrompt = $("genPrompt") ? ($("genPrompt").value || "").trim() : "";
    var finalPrompt = userPrompt
      ? ("Fill only white/empty margins as empty plain surface seamlessly connected to the photo: same perspective, floor/ceiling/wall planes, material, light and colours across the join, no visible seam, no cracks/patterns. Foreground stays completely empty: no new chairs, tables, furniture, objects or people, no duplicated/warped furniture. Edge-cut flowers/lights may continue. " + userPrompt + ". Product, packaging, label, logo and all text must stay identical — do not redraw, replace or move the product, add no new text.")
      : "Seamlessly expand and fill all white or empty margins/sidebars as empty plain surface connected to the photo: same perspective, floor/ceiling/wall planes, material, light and colours across the join, no visible seam, no cracks/patterns. Foreground stays completely empty: no new chairs, tables, furniture, objects or people, no duplicated/warped furniture. Edge-cut flowers/lights may continue. Product, packaging, label, logo and all text must stay identical — do not redraw, replace or move the product, add no new text.";

    setStatus("Exporting canvas for Muse fill…");
    cs.evalScript("auraExportTempCanvas()", function (res) {
      var s = (res == null) ? "" : String(res);
      if (s.indexOf("PATH:") !== 0) { setStatus(s || "Error: Canvas export failed.", "err"); return; }
      var inPath = s.substring(5).trim();
      var fsMod = null, osMod = null, pathMod = null;
      try { fsMod = require("fs"); osMod = require("os"); pathMod = require("path"); } catch (eReq) {}
      if (!fsMod) { setStatus("Error: CEP Node.js fs module unavailable.", "err"); return; }

      var b64 = "";
      try { b64 = fsMod.readFileSync(inPath).toString("base64"); }
      catch (eRd) { setStatus("Error: Could not read exported canvas PNG: " + eRd.message, "err"); return; }

      setStatus("Muse fill korche…");
      var tmpImg = new Image();
      tmpImg.onload = function () {
      museImageRoute({ kind: "expand", prompt: expandPrompt(userPrompt),
        instruction: finalPrompt, image: b64, mask: "",
        width: Math.min(1920, tmpImg.naturalWidth), height: Math.min(1920, tmpImg.naturalHeight) },
      function (data) {
        if (!data || !data.ok || !data.image) { setStatus("⚠ Fill hoyni: " + ((data && data.error) || "AI busy"), "err"); return; }
        var outB64 = data.image;
        /* PRODUCT/TEXT EXACT: AI layer alpha only where the original
           canvas is blank (white/transparent margin); original layer
           below untouched, feather inside the blank area only. */
        var origImg = new Image(), aiImg = new Image(), loadedN = 0;
        function geminiComposite() {
          if (++loadedN < 2) return;
          try {
            var W = origImg.naturalWidth, H = origImg.naturalHeight;
            var oc = document.createElement("canvas"); oc.width = W; oc.height = H;
            oc.getContext("2d").drawImage(origImg, 0, 0);
            var od = oc.getContext("2d").getImageData(0, 0, W, H).data;
            var mc = document.createElement("canvas"); mc.width = W; mc.height = H;
            var mctx = mc.getContext("2d");
            var mid = mctx.createImageData(W, H), md = mid.data;
            var blankN = 0;
            for (var i = 0; i < W * H; i++) {
              var j = i * 4;
              var blank = od[j + 3] < 12 || (od[j] >= 248 && od[j + 1] >= 248 && od[j + 2] >= 248);
              if (blank) blankN++;
              md[j] = md[j + 1] = md[j + 2] = blank ? 255 : 0; md[j + 3] = 255;
            }
            if (blankN < W * H * 0.01) {
              setStatus("⚠ Canvas-e khali/sada margin nai — product/text exact rakhte Muse fill bosai nai. Canvas boro kore khali jayga rekhe abar try korun, ba Selection Expand use korun.", "err");
              return;
            }
            mctx.putImageData(mid, 0, 0);
            var out = document.createElement("canvas"); out.width = W; out.height = H;
            var octx = out.getContext("2d"); octx.imageSmoothingQuality = "high";
            octx.drawImage(aiImg, 0, 0, W, H);
            octx.globalCompositeOperation = "destination-in";
            octx.drawImage(maskAlphaCanvas(mc, W, H, Math.max(3, Math.round(Math.min(W, H) * 0.008))), 0, 0);
            octx.globalCompositeOperation = "source-over";
            expandCornerAlpha(out, oc);
            var outPath = pathMod.join(osMod.tmpdir(), "design360n_ai_out.png");
            fsMod.writeFileSync(outPath, Buffer.from(out.toDataURL("image/png").split(",")[1], "base64"));
            var escOut = outPath.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
            cs.evalScript("auraDocSize()", function (res2) {
              var m2 = String(res2 || "").match(/^(\d+)\|(\d+)$/);
              if (m2) run('auraPlaceAIResultExact("' + escOut + '", "Generative Expand", 0, 0, ' +
                          m2[1] + ", " + m2[2] + ")",
                          "Fill placed — product/text exact, AI shudhu khali margin-e ✓");
              else run('auraPlaceTempAIResult("' + escOut + '", "Generative Expand")', "Muse Fill placed!");
            });
          } catch (eG) { setStatus("Error: Muse result sajate problem — " + eG.message, "err"); }
        }
        origImg.onload = geminiComposite; aiImg.onload = geminiComposite;
        origImg.onerror = aiImg.onerror = function () { setStatus("⚠ Muse result load hoyni — abar try korun.", "err"); };
        origImg.src = "data:image/png;base64," + b64;
        aiImg.src = "data:" + museMime(outB64) + ";base64," + outB64;
      });
      };
      tmpImg.onerror = function () { setStatus("Error: Canvas image load failed.", "err"); };
      tmpImg.src = "data:image/png;base64," + b64;
    });
  });

  /* ---- 1-Click Poster Animator + Layer Breakdown ---- */
  function loadPosterBreakdown() {
    var box = $("posterBreakdown");
    if (!box) return;
    setStatus("Analyzing poster layers…");
    cs.evalScript("auraAnalyzePoster()", function (res) {
      var s = (res == null) ? "" : String(res);
      box.innerHTML = "";
      if (s.indexOf("BREAKDOWN:") === 0) {
        var rows = s.substring(10).split(";;");
        rows.forEach(function (r) {
          var p = r.split("|");
          var role = p[0] || "LAYER", nm = p[1] || "";
          var div = document.createElement("div"); div.className = "bd-row";
          var tag = document.createElement("span");
          tag.className = "bd-tag" + (role === "HERO" ? " hero" : role === "BG" ? " bg" : "");
          tag.textContent = role;
          var sp = document.createElement("span"); sp.className = "bd-name"; sp.textContent = nm;
          div.appendChild(tag); div.appendChild(sp);
          box.appendChild(div);
        });
        setStatus("Poster breakdown ready (" + rows.length + " layers classified).", "ok");
      } else {
        setStatus(s || "Error: Could not analyze poster.", "err");
      }
    });
  }
  if ($("analyzePoster")) $("analyzePoster").addEventListener("click", loadPosterBreakdown);
  ["animTextDist|v-animtdist", "animStagger|v-animstag", "animHeroDist|v-animhdist", "animFloat|v-animfloat", "animSweepOp|v-animswop", "animHold|v-animhold"].forEach(function (p) { var a = p.split("|"); rng(a[0], a[1]); });
  var swCol = $("animSweepCol"), swHex = $("animSweepColHex");
  if (swCol && swHex) {
    swCol.addEventListener("input", function () { swHex.value = swCol.value.toUpperCase(); $("v-animswcol").textContent = swHex.value; });
    swHex.addEventListener("input", function () { $("v-animswcol").textContent = swHex.value.toUpperCase(); if (/^#[0-9a-fA-F]{6}$/.test(swHex.value)) swCol.value = swHex.value; });
  }
  if ($("animDuration")) $("animDuration").addEventListener("input", function () { $("v-animdur").textContent = this.value; });
  if ($("runPosterAnim")) $("runPosterAnim").addEventListener("click", function () {
    var sc = (swHex ? swHex.value : "FFF5D6").replace("#", "");
    if (!/^[0-9a-fA-F]{6}$/.test(sc)) sc = "FFF5D6";
    var o = "{style:'" + $("animStyle").value +
      "', frames:" + $("animFrames").value +
      ", fps:" + ($("animFps") ? $("animFps").value : 30) +
      ", hold:" + ($("animHold") ? $("animHold").value : 1.0) +
      ", duration:" + ($("animDuration") ? $("animDuration").value : 10) +
      ", bg:" + ($("animBG") ? $("animBG").checked : true) +
      ", text:" + $("animText").checked +
      ", hero:" + $("animHero").checked +
      ", sweep:" + $("animSweep").checked +
      ", textDir:'" + ($("animTextDir") ? $("animTextDir").value : "up") + "'" +
      ", textDist:" + ($("animTextDist") ? $("animTextDist").value : 40) +
      ", stagger:" + ($("animStagger") ? $("animStagger").value : 3) +
      ", heroDist:" + ($("animHeroDist") ? $("animHeroDist").value : 55) +
      ", floatAmp:" + ($("animFloat") ? $("animFloat").value : 8) +
      ", sweepOp:" + ($("animSweepOp") ? $("animSweepOp").value : 72) +
      ", sweepCol:'" + sc + "'}";
    run("auraAnimatePoster(" + o + ")", "Poster Animation ready!");
  });
  /* Pro Cinema & Commercial Studio SFX Engine v2.75 (44.1kHz Stereo 16-bit WAV)
     Features: Bandpass Stereo-Panned Whooshes, Layered Sub-Impact, Crisp UI Pop-Ups,
     Authentic Mechanical Typewriter, Glitch Zaps, Sparkling Light-Sweep Shimmer,
     Warm Musical Groove Bed, and 4-Tap Stereo Room Reverb — synced to exact 1-by-1 text timing! */
  function buildEnvironmentSfxWav(durationSec, envMode, textCount) {
    var sr = 44100;
    var totalSamples = Math.max(sr * 2, Math.round(durationSec * sr));
    var L = new Float32Array(totalSamples);
    var R = new Float32Array(totalSamples);
    var nTexts = Math.max(1, Math.min(10, parseInt(textCount, 10) || 4));

    function addLR(idx, lv, rv) {
      if (idx >= 0 && idx < totalSamples) { L[idx] += lv; R[idx] += rv; }
    }
    var seed = 42069;
    function rand() { seed = (seed * 16807) % 2147483647; return ((seed - 1) / 2147483646) * 2 - 1; }

    /* 1. Resonant Bandpass Stereo-Panned Air Whoosh (L->R or R->L) */
    function addStereoWhoosh(tSec, durSec, gain, panStart, panEnd, fLow, fHigh) {
      var s0 = Math.round(tSec * sr), n = Math.round(durSec * sr);
      var b0 = 0, b1 = 0, b2 = 0; /* pink-ish noise state */
      var y1 = 0, y2 = 0;         /* resonant filter state */
      for (var i = 0; i < n; i++) {
        var p = i / n;
        var w = rand();
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        var pink = (b0 + b1 + b2 + w * 0.18) * 1.4;
        var freq = fLow + (fHigh - fLow) * Math.sin(p * Math.PI);
        var fc = Math.min(0.45, (2 * Math.PI * freq) / sr);
        var q = 0.35;
        y1 += fc * (pink - y1 - q * y2);
        y2 += fc * y1;
        var env = Math.pow(Math.sin(p * Math.PI), 1.6);
        var sig = y1 * env * gain;
        var pan = panStart + (panEnd - panStart) * p; /* -1 left .. +1 right */
        var gL = Math.cos((pan + 1) * Math.PI * 0.25);
        var gR = Math.sin((pan + 1) * Math.PI * 0.25);
        addLR(s0 + i, sig * gL, sig * gR);
      }
    }

    /* 2. Layered Cinematic Sub-Impact / Model Landing Thump */
    function addCinematicImpact(tSec, durSec, fStart, fEnd, gain) {
      var s0 = Math.round(tSec * sr), n = Math.round(durSec * sr), ph = 0, ph2 = 0;
      for (var i = 0; i < n; i++) {
        var p = i / n;
        var freq = fStart * Math.pow(fEnd / fStart, Math.pow(p, 0.55));
        ph += (2 * Math.PI * freq) / sr;
        ph2 += (2 * Math.PI * freq * 2.02) / sr;
        var att = Math.min(1, i / (sr * 0.005));
        var body = (Math.sin(ph) * 0.82 + Math.sin(ph2) * 0.18) * Math.pow(1 - p, 2.0);
        var punch = (i < sr * 0.025) ? (rand() * (1 - i / (sr * 0.025)) * 0.25) : 0;
        var v = Math.tanh((body + punch) * 1.4) * att * gain;
        addLR(s0 + i, v, v);
      }
    }

    /* 3. Modern Crisp UI Pop-Up / Bubble Snap (Reels/Apple style) */
    function addModernPop(tSec, gain, pan) {
      var s0 = Math.round(tSec * sr), n = Math.round(0.16 * sr), ph = 0;
      var gL = Math.cos((pan + 1) * Math.PI * 0.25), gR = Math.sin((pan + 1) * Math.PI * 0.25);
      for (var i = 0; i < n; i++) {
        var p = i / n;
        /* Fast upward pitch snap 260Hz -> 920Hz -> 580Hz */
        var f = (p < 0.22) ? (260 + 660 * (p / 0.22)) : (920 - 340 * ((p - 0.22) / 0.78));
        ph += (2 * Math.PI * f) / sr;
        var env = Math.min(1, i / (sr * 0.003)) * Math.pow(1 - p, 2.8);
        var click = (i < sr * 0.008) ? (rand() * 0.22 * (1 - i / (sr * 0.008))) : 0;
        var v = (Math.sin(ph) * 0.85 + Math.sin(ph * 2) * 0.15 + click) * env * gain;
        addLR(s0 + i, v * gL, v * gR);
      }
    }

    /* 4. Authentic Mechanical Typewriter Keys (layered metallic click + woody thock) */
    function addMechanicalTypewriter(tSec, totalDurSec, clicks, gain) {
      var spacing = Math.max(0.055, Math.min(0.11, totalDurSec / Math.max(1, clicks)));
      for (var c = 0; c < clicks; c++) {
        var jitter = ((c % 3) - 1) * 0.006;
        var s0 = Math.round((tSec + c * spacing + jitter) * sr);
        var n = Math.round(0.045 * sr);
        var pan = -0.25 + (c / Math.max(1, clicks)) * 0.5;
        var gL = Math.cos((pan + 1) * Math.PI * 0.25), gR = Math.sin((pan + 1) * Math.PI * 0.25);
        var phHi = 0, phLo = 0;
        var fHi = 2400 + (c % 4) * 240;
        for (var i = 0; i < n; i++) {
          var p = i / n;
          phHi += (2 * Math.PI * fHi) / sr;
          phLo += (2 * Math.PI * 190) / sr;
          var hiClick = (rand() * 0.55 + Math.sin(phHi) * 0.45) * Math.pow(1 - p, 7);
          var loThock = Math.sin(phLo) * Math.pow(1 - p, 4) * 0.45;
          var v = (hiClick + loThock) * gain;
          addLR(s0 + i, v * gL, v * gR);
        }
      }
    }

    /* 5. Trendy Digital Glitch Zap */
    function addGlitchZap(tSec, durSec, gain) {
      var s0 = Math.round(tSec * sr), n = Math.round(durSec * sr), ph = 0;
      for (var i = 0; i < n; i++) {
        var p = i / n;
        var stepF = ((Math.floor(p * 12) % 2 === 0) ? 1400 : 420) * (1 - p * 0.5);
        ph += (2 * Math.PI * stepF) / sr;
        var gate = (Math.floor(p * 16) % 3 === 0) ? 0.25 : 1.0;
        var v = (Math.tanh(Math.sin(ph) * 2.5) * 0.5 + rand() * 0.35) * gate * Math.pow(1 - p, 1.8) * gain;
        addLR(s0 + i, v * 0.9, v * 1.05);
      }
    }

    /* 6. Sparkling Glass / Golden Light-Sweep Shimmer */
    function addLightSweepShimmer(tSec, durSec, rootFreq, gain) {
      var s0 = Math.round(tSec * sr), n = Math.round(durSec * sr);
      var ratios = [1, 1.25, 1.5, 2.0, 2.5, 3.0]; /* Major 9th sparkle chord */
      for (var i = 0; i < n; i++) {
        var p = i / n;
        var env = Math.pow(Math.sin(p * Math.PI), 1.4);
        var t = i / sr;
        var vL = 0, vR = 0;
        for (var k = 0; k < ratios.length; k++) {
          var f = rootFreq * ratios[k] * (1 + p * 0.06);
          var w = 0.28 / (1 + k * 0.45);
          vL += Math.sin(2 * Math.PI * f * t) * w;
          vR += Math.sin(2 * Math.PI * (f * 1.004) * t + k) * w;
        }
        /* Pan shimmer smoothly L -> R matching the light beam */
        var pan = -0.7 + 1.4 * p;
        var gL = Math.cos((pan + 1) * Math.PI * 0.25), gR = Math.sin((pan + 1) * Math.PI * 0.25);
        addLR(s0 + i, vL * env * gain * gL, vR * env * gain * gR);
      }
      addStereoWhoosh(tSec, durSec, gain * 0.45, -0.8, 0.8, 700, 3200);
    }

    /* 7. Warm Sidechained Musical Bed + Subtle Groove Pulse */
    function addStudioMusicBed(chordFreqs, padGain, pulseBpm, pulseGain) {
      var fadeIn = Math.round(sr * 0.9), fadeOut = Math.round(sr * 1.4);
      var beatSamples = Math.round((60 / pulseBpm) * sr);
      for (var i = 0; i < totalSamples; i++) {
        var env = 1;
        if (i < fadeIn) env = i / fadeIn;
        else if (i > totalSamples - fadeOut) env = (totalSamples - i) / fadeOut;
        var t = i / sr;
        /* Gentle sidechain ducking on the beat */
        var beatPos = (i % beatSamples) / beatSamples;
        var duck = 0.72 + 0.28 * Math.min(1, beatPos * 2.5);
        var vL = 0, vR = 0;
        for (var k = 0; k < chordFreqs.length; k++) {
          var f = chordFreqs[k];
          vL += (Math.sin(2 * Math.PI * f * t) + 0.15 * Math.sin(2 * Math.PI * f * 2 * t)) / chordFreqs.length;
          vR += (Math.sin(2 * Math.PI * (f * 1.0035) * t + 0.4) + 0.15 * Math.sin(2 * Math.PI * f * 2.004 * t)) / chordFreqs.length;
        }
        /* Subtle soft shaker/kick pulse */
        var groove = 0;
        if (pulseGain > 0 && beatPos < 0.08) {
          var bp = beatPos / 0.08;
          groove = Math.sin(2 * Math.PI * (90 - 45 * bp) * t) * Math.pow(1 - bp, 2.5) * pulseGain;
        }
        addLR(i, (vL * padGain * duck + groove) * env, (vR * padGain * duck + groove) * env);
      }
    }

    var animDur = durationSec * 0.80;
    var tHeroStart = animDur * 0.05;
    var tHeroLand = animDur * 0.26;
    var tTextStart = animDur * 0.30;
    var tTextEnd = animDur * 0.88;
    var textSlot = (tTextEnd - tTextStart) / nTexts;
    var tSw1 = animDur * 0.34;
    var tSw2 = animDur * 0.68;

    /* Environment-wise Studio Bed + Hero Rise/Landing */
    if (envMode === "luxury") {
      addStudioMusicBed([130.81, 196.0, 246.94, 293.66], 0.16, 85, 0.04);
      addStereoWhoosh(tHeroStart, 1.3, 0.28, -0.5, 0.5, 180, 1200);
      addCinematicImpact(tHeroLand, 1.0, 105, 38, 0.36);
      addLightSweepShimmer(tSw1, 1.3, 659.25, 0.28);
      addLightSweepShimmer(tSw2, 1.3, 880.0, 0.26);
    } else if (envMode === "promo") {
      addStudioMusicBed([110.0, 164.81, 220.0], 0.12, 124, 0.16);
      addStereoWhoosh(tHeroStart, 0.85, 0.38, -0.8, 0.8, 250, 2400);
      addCinematicImpact(tHeroLand, 0.85, 170, 36, 0.58);
      addLightSweepShimmer(tSw1, 1.0, 587.33, 0.30);
      addLightSweepShimmer(tSw2, 1.0, 783.99, 0.30);
    } else if (envMode === "character") {
      addStudioMusicBed([65.41, 98.0, 146.83, 196.0], 0.17, 72, 0.05);
      addStereoWhoosh(tHeroStart, 1.5, 0.34, -0.4, 0.4, 140, 950);
      addCinematicImpact(tHeroLand, 1.3, 95, 32, 0.56);
      addLightSweepShimmer(tSw1, 1.4, 523.25, 0.24);
      addLightSweepShimmer(tSw2, 1.4, 659.25, 0.24);
    } else {
      /* commercial (default): polished modern TVC / Reels commercial sound design */
      addStudioMusicBed([130.81, 164.81, 196.0, 246.94], 0.13, 112, 0.11);
      addStereoWhoosh(tHeroStart, 1.0, 0.34, -0.6, 0.6, 220, 1900);
      addCinematicImpact(tHeroLand, 0.75, 135, 42, 0.46);
      addLightSweepShimmer(tSw1, 1.1, 659.25, 0.28);
      addLightSweepShimmer(tSw2, 1.1, 880.0, 0.28);
    }

    /* Synced 1-by-1 Text SFX matching exact v2.60 _TEXT_MOTIONS sequence! */
    var seqKeys = ["popup", "typewriter", "left", "right", "slam", "glitch"];
    for (var ti = 0; ti < nTexts; ti++) {
      var ts = tTextStart + ti * textSlot;
      var mk = seqKeys[ti % seqKeys.length];
      if (mk === "popup") {
        addModernPop(ts, 0.42, (ti % 2 === 0 ? -0.2 : 0.2));
      } else if (mk === "typewriter") {
        addMechanicalTypewriter(ts, textSlot * 0.82, Math.max(5, Math.min(10, Math.round(textSlot * 9))), 0.30);
      } else if (mk === "left") {
        addStereoWhoosh(ts, Math.min(0.45, textSlot * 0.7), 0.32, -0.9, 0.2, 300, 2200);
        addModernPop(ts + 0.14, 0.22, 0.1);
      } else if (mk === "right") {
        addStereoWhoosh(ts, Math.min(0.45, textSlot * 0.7), 0.32, 0.9, -0.2, 300, 2200);
        addModernPop(ts + 0.14, 0.22, -0.1);
      } else if (mk === "slam") {
        addStereoWhoosh(ts, 0.25, 0.26, 0, 0, 500, 1800);
        addCinematicImpact(ts + 0.16, 0.35, 140, 48, 0.32);
      } else {
        addGlitchZap(ts, Math.min(0.32, textSlot * 0.6), 0.26);
      }
    }

    /* 4-Tap Stereo Room Reverb (gives lush studio depth instead of dry flat sound!) */
    var taps = [
      { d: Math.round(0.029 * sr), g: 0.22 },
      { d: Math.round(0.053 * sr), g: 0.16 },
      { d: Math.round(0.089 * sr), g: 0.11 },
      { d: Math.round(0.137 * sr), g: 0.07 }
    ];
    for (var ri = 0; ri < totalSamples; ri++) {
      var revL = 0, revR = 0;
      for (var k = 0; k < taps.length; k++) {
        var di = ri - taps[k].d;
        if (di >= 0) {
          revL += R[di] * taps[k].g;
          revR += L[di] * taps[k].g;
        }
      }
      L[ri] += revL;
      R[ri] += revR;
    }

    /* Mastering Soft-Limiter -> 44.1kHz Stereo 16-bit PCM WAV */
    var dataBytes = totalSamples * 4;
    var buf = Buffer.alloc(44 + dataBytes);
    buf.write("RIFF", 0);
    buf.writeUInt32LE(36 + dataBytes, 4);
    buf.write("WAVE", 8);
    buf.write("fmt ", 12);
    buf.writeUInt32LE(16, 16);
    buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(2, 22);
    buf.writeUInt32LE(sr, 24);
    buf.writeUInt32LE(sr * 4, 28);
    buf.writeUInt16LE(4, 32);
    buf.writeUInt16LE(16, 34);
    buf.write("data", 36);
    buf.writeUInt32LE(dataBytes, 40);
    var off = 44;
    for (var j = 0; j < totalSamples; j++) {
      var sl = Math.tanh(L[j] * 1.15);
      var srV = Math.tanh(R[j] * 1.15);
      buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sl * 32000))), off);
      buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(srV * 32000))), off + 2);
      off += 4;
    }
    return buf;
  }

  function findFFmpegBinary(fsMod, pathMod) {
    var cp = null;
    try { cp = require("child_process"); } catch (e) { return null; }
    var candidates = ["ffmpeg"];
    if (process.platform === "win32") {
      candidates.push(
        "C:\\ffmpeg\\bin\\ffmpeg.exe",
        "C:\\Program Files\\ffmpeg\\bin\\ffmpeg.exe",
        "C:\\ProgramData\\chocolatey\\bin\\ffmpeg.exe"
      );
      if (process.env && process.env.LOCALAPPDATA) {
        candidates.push(pathMod.join(process.env.LOCALAPPDATA, "Microsoft", "WinGet", "Links", "ffmpeg.exe"));
      }
    } else {
      candidates.push("/usr/local/bin/ffmpeg", "/opt/homebrew/bin/ffmpeg", "/usr/bin/ffmpeg");
    }
    for (var i = 0; i < candidates.length; i++) {
      var bin = candidates[i];
      if (bin !== "ffmpeg" && fsMod && !fsMod.existsSync(bin)) continue;
      try {
        cp.execFileSync(bin, ["-version"], { stdio: "ignore", timeout: 2500 });
        return bin;
      } catch (eT) {}
    }
    return null;
  }

  if ($("exportAnimVideo")) $("exportAnimVideo").addEventListener("click", function () {
    setStatus("Checking animation frames…");
    cs.evalScript("auraExportAnimFrames()", function (res) {
      try {
        var s = (res == null) ? "" : String(res);
        if (s.indexOf("FRAMES:") !== 0) { setStatus(s || "Error: Run 1-Click Auto Animate Poster first.", "err"); return; }
        var parts = s.substring(7).split("||");
        var dir = parts[0];
        var count = parseInt(parts[1], 10) || 48;
        var outFps = 24;
        var uiDur = ($("animDuration") ? parseFloat($("animDuration").value) : 0);
        var durationSec = Math.max(3, Math.min(20, uiDur || parseFloat(parts[4]) || 10));

        var fsMod = null, pathMod = null, osMod = null, cpMod = null;
        try { fsMod = require("fs"); pathMod = require("path"); osMod = require("os"); cpMod = require("child_process"); } catch (eR) {}
        if (!fsMod) {
          setStatus("Exported " + count + " frames to " + dir, "ok");
          return;
        }
        if (count < 2) {
          setStatus("Error: Only 1 frame found. Click '1-Click Auto Animate Poster' first!", "err");
          return;
        }

        /* Tier 1: Check FFmpeg for 100% Universal H.264 MP4 (yuv420p — works on FB, IG, WhatsApp, Mobile, Premiere, Windows!) */
        var ffmpegBin = findFFmpegBinary(fsMod, pathMod);

        /* Tier 2: Check Native Chromium MediaRecorder H.264 MP4 -> fallback VP8/H264 WebM */
        var mime = "video/webm";
        var ext = ".webm";
        if (ffmpegBin) {
          ext = ".mp4";
          mime = "video/mp4";
        } else if (typeof MediaRecorder !== "undefined") {
          if (MediaRecorder.isTypeSupported("video/mp4;codecs=avc1.42E01E")) { mime = "video/mp4;codecs=avc1.42E01E"; ext = ".mp4"; }
          else if (MediaRecorder.isTypeSupported("video/mp4;codecs=avc1")) { mime = "video/mp4;codecs=avc1"; ext = ".mp4"; }
          else if (MediaRecorder.isTypeSupported("video/mp4")) { mime = "video/mp4"; ext = ".mp4"; }
          else if (MediaRecorder.isTypeSupported("video/webm;codecs=h264")) { mime = "video/webm;codecs=h264"; ext = ".webm"; }
          else if (MediaRecorder.isTypeSupported("video/webm;codecs=vp8")) { mime = "video/webm;codecs=vp8"; ext = ".webm"; }
          else if (MediaRecorder.isTypeSupported("video/webm;codecs=vp9")) { mime = "video/webm;codecs=vp9"; ext = ".webm"; }
        }

        /* Open native Windows/Mac Save As dialog IMMEDIATELY */
        var defaultDir = pathMod.join(osMod.homedir(), "Desktop");
        var defaultName = "Design360n_Animation_" + Date.now() + ext;
        var targetPath = pathMod.join(defaultDir, defaultName);

        if (window.cep && window.cep.fs && typeof window.cep.fs.showSaveDialogEx === "function") {
          setStatus("Choose folder & file name to save " + ext.toUpperCase() + " video…");
          var initDirForward = defaultDir.replace(/\\/g, "/");
          var dlg = window.cep.fs.showSaveDialogEx(
            "Save Universal Video (" + ext.toUpperCase() + ")",
            initDirForward,
            [ext.replace(".", "")],
            defaultName,
            "Video File (" + ext.toUpperCase() + ")"
          );
          if (!dlg || dlg.err !== 0 || !dlg.data) {
            setStatus("Video export cancelled.");
            return;
          }
          targetPath = dlg.data;
          if (targetPath.toLowerCase().slice(-ext.length) !== ext.toLowerCase()) targetPath += ext;
        }

        /* Resolve Environment SFX mode (auto matches Animation Style Preset) */
        var rawEnv = $("animSfxEnv") ? $("animSfxEnv").value : "auto";
        var sfxMode = (rawEnv === "auto") ? ($("animStyle") ? $("animStyle").value : "commercial") : rawEnv;
        if (sfxMode === "minimal") sfxMode = "promo";
        var sfxWavPath = null;
        var sfxWavBuf = null;
        if (sfxMode !== "none") {
          try {
            setStatus("Synthesizing " + sfxMode + " SFX audio (" + durationSec + "s)…");
            var textCount = parseInt(parts[5], 10) || 4;
            sfxWavBuf = buildEnvironmentSfxWav(durationSec, sfxMode, textCount);
            sfxWavPath = pathMod.join(dir, "sfx_track.wav");
            fsMod.writeFileSync(sfxWavPath, sfxWavBuf);
          } catch (eSfx) { sfxWavPath = null; sfxWavBuf = null; }
        }

        /* Fast path: FFmpeg direct universal H.264 MP4 + Stereo AAC SFX (yuv420p + faststart) */
        if (ffmpegBin && cpMod) {
          setStatus("Encoding Universal H.264 MP4 + SFX (" + durationSec + "s, 24 FPS)…");
          var animDur = Math.max(2.0, durationSec * 0.80);
          var holdDur = Math.max(0.5, durationSec - animDur);
          var inFps = (count / animDur).toFixed(3);
          var inputPattern = pathMod.join(dir, "frame_%03d.jpg");
          var vf = "scale=trunc(iw/2)*2:trunc(ih/2)*2,tpad=stop_mode=clone:stop_duration=" + holdDur.toFixed(2);
          var args = [
            "-y",
            "-framerate", String(inFps),
            "-i", inputPattern
          ];
          if (sfxWavPath && fsMod.existsSync(sfxWavPath)) {
            args.push("-i", sfxWavPath);
          }
          args.push(
            "-vf", vf,
            "-r", String(outFps),
            "-c:v", "libx264",
            "-profile:v", "baseline",
            "-level", "3.1",
            "-pix_fmt", "yuv420p"
          );
          if (sfxWavPath && fsMod.existsSync(sfxWavPath)) {
            args.push("-c:a", "aac", "-b:a", "192k", "-shortest");
          }
          args.push("-movflags", "+faststart", "-crf", "18", targetPath);
          cpMod.execFile(ffmpegBin, args, { timeout: 120000 }, function (err) {
            if (!err && fsMod.existsSync(targetPath)) {
              setStatus("Universal H.264 MP4 saved (" + durationSec + "s) -> " + targetPath, "ok");
              try {
                if (process.platform === "win32") cpMod.exec('explorer /select,"' + targetPath.replace(/\//g, "\\") + '"');
                else if (process.platform === "darwin") cpMod.exec('open -R "' + targetPath + '"');
              } catch (eEx0) {}
              return;
            }
            /* Fallback to MediaRecorder if FFmpeg errored */
            startCanvasEncode();
          });
          return;
        }

        function startCanvasEncode() {
          if (typeof MediaRecorder === "undefined") {
            setStatus("Error: MediaRecorder unavailable and FFmpeg not installed.", "err");
            return;
          }
          var imgs = [];
          function loadNext(idx) {
            try {
              if (idx > count) { runEncode(); return; }
              setStatus("Loading frame " + idx + "/" + count + "…");
              var pad = (idx < 10 ? "00" : idx < 100 ? "0" : "") + idx;
              var fp = pathMod.join(dir, "frame_" + pad + ".jpg");
              if (!fsMod.existsSync(fp)) { loadNext(idx + 1); return; }
              var img = new Image();
              img.onload = function () { imgs.push(img); loadNext(idx + 1); };
              img.onerror = function () { loadNext(idx + 1); };
              img.src = "data:image/jpeg;base64," + fsMod.readFileSync(fp).toString("base64");
            } catch (eL) {
              setStatus("Error loading frame " + idx + ": " + eL.message, "err");
            }
          }

          function runEncode() {
            try {
              if (imgs.length < 2) { setStatus("Error: Not enough frames loaded (" + imgs.length + ").", "err"); return; }
              var cv = document.createElement("canvas");
              cv.width = Math.min(1080, imgs[0].width);
              cv.height = Math.round(cv.width * (imgs[0].height / imgs[0].width));
              if (cv.width % 2 !== 0) cv.width--;
              if (cv.height % 2 !== 0) cv.height--;
              cv.style.cssText = "position:fixed;left:-9999px;top:0;width:2px;height:2px;opacity:0.01;pointer-events:none;";
              document.body.appendChild(cv);

              var ctx = cv.getContext("2d");
              ctx.drawImage(imgs[0], 0, 0, cv.width, cv.height);

              var stream = cv.captureStream(outFps);
              var vTrack = stream.getVideoTracks ? stream.getVideoTracks()[0] : null;
              var audioCtx = null, audioSrc = null;
              var combinedStream = stream;
              if (sfxWavBuf && (typeof AudioContext !== "undefined" || typeof webkitAudioContext !== "undefined")) {
                try {
                  var AC = window.AudioContext || window.webkitAudioContext;
                  audioCtx = new AC();
                  var dest = audioCtx.createMediaStreamDestination();
                  var ab = sfxWavBuf.buffer.slice(sfxWavBuf.byteOffset, sfxWavBuf.byteOffset + sfxWavBuf.byteLength);
                  audioCtx.decodeAudioData(ab, function (decoded) {
                    try {
                      audioSrc = audioCtx.createBufferSource();
                      audioSrc.buffer = decoded;
                      audioSrc.connect(dest);
                      audioSrc.start(0);
                    } catch (eAS) {}
                  }, function () {});
                  var aTracks = dest.stream.getAudioTracks();
                  if (vTrack && aTracks && aTracks.length > 0) {
                    combinedStream = new MediaStream([vTrack, aTracks[0]]);
                  }
                } catch (eAC) {}
              }
              var recOpts = { videoBitsPerSecond: 6000000 };
              try { if (MediaRecorder.isTypeSupported(mime)) recOpts.mimeType = mime; } catch (eMT) {}
              var rec = new MediaRecorder(combinedStream, recOpts);
              var chunks = [];
              var totalTicks = Math.max(outFps * 3, Math.round(durationSec * outFps));
              var animTicks = Math.max(imgs.length, Math.round(totalTicks * 0.80));

              rec.ondataavailable = function (ev) { if (ev.data && ev.data.size > 0) chunks.push(ev.data); };
              rec.onerror = function (ev) {
                try { if (cv.parentNode) cv.parentNode.removeChild(cv); } catch (eRm1) {}
                setStatus("Error recording video: " + (ev && ev.error ? ev.error.message : "MediaRecorder error"), "err");
              };
              rec.onstop = function () {
                try { if (cv.parentNode) cv.parentNode.removeChild(cv); } catch (eRmC) {}
                try { if (audioSrc) audioSrc.stop(); if (audioCtx) audioCtx.close(); } catch (eRmA) {}
                var blob = new Blob(chunks, { type: mime });
                var reader = new FileReader();
                reader.onloadend = function () {
                  try {
                    var buf = Buffer.from(reader.result);
                    fsMod.writeFileSync(targetPath, buf);
                    var durSec = (totalTicks / outFps).toFixed(1);
                    setStatus("Video saved (" + durSec + "s " + ext.toUpperCase() + ") -> " + targetPath, "ok");
                    try {
                      if (process.platform === "win32") cpMod.exec('explorer /select,"' + targetPath.replace(/\//g, "\\") + '"');
                      else if (process.platform === "darwin") cpMod.exec('open -R "' + targetPath + '"');
                    } catch (eEx) {}
                  } catch (eW) {
                    setStatus("Error saving video: " + eW.message, "err");
                  }
                };
                reader.readAsArrayBuffer(blob);
              };

              var tick = 0;
              var intervalMs = Math.round(1000 / outFps);
              rec.start(100);

              function drawStep() {
                if (tick >= totalTicks) {
                  setStatus("Finalizing " + durationSec + "s video file…");
                  setTimeout(function () { try { rec.stop(); } catch (eS) {} }, 250);
                  return;
                }
                if (tick % 6 === 0) setStatus("Recording " + durationSec + "s video — " + Math.round((tick / totalTicks) * 100) + "%…");
                var frameIdx = (tick < animTicks)
                  ? Math.min(imgs.length - 1, Math.floor((tick / animTicks) * imgs.length))
                  : (imgs.length - 1);
                ctx.drawImage(imgs[frameIdx], 0, 0, cv.width, cv.height);
                ctx.fillStyle = (tick % 2 === 0) ? "rgba(255,255,255,0.01)" : "rgba(0,0,0,0.01)";
                ctx.fillRect(0, 0, 1, 1);
                if (vTrack && typeof vTrack.requestFrame === "function") {
                  try { vTrack.requestFrame(); } catch (eRF) {}
                }
                tick++;
                setTimeout(drawStep, intervalMs);
              }
              setTimeout(drawStep, 60);
            } catch (eEnc) {
              setStatus("Error encoding video: " + eEnc.message, "err");
            }
          }
          loadNext(1);
        }
        startCanvasEncode();
      } catch (eOuter) {
        setStatus("Error exporting video: " + eOuter.message, "err");
      }
    });
  });
  if ($("exportAnimGIF")) $("exportAnimGIF").addEventListener("click", function () { run("auraExportGIF()", "GIF exported."); });

  /* ---- Free Assets & PNG Hub ---- */
  var resBtns = document.querySelectorAll(".res-btn");
  for (var ri = 0; ri < resBtns.length; ri++) {
    resBtns[ri].addEventListener("click", function () {
      var q = ($("assetQuery") ? ($("assetQuery").value || "").trim() : "");
      var base = this.getAttribute("data-url");
      var sBase = this.getAttribute("data-search");
      var url = (q && sBase && sBase !== base) ? (sBase + encodeURIComponent(q)) : base;
      cs.openURLInDefaultBrowser(url);
      setStatus("Opened " + (this.querySelector("b") ? this.querySelector("b").textContent : url) + " in browser.", "ok");
    });
  }
  if ($("placeAssetFile")) $("placeAssetFile").addEventListener("click", function () { run("auraPlaceFile()", "File placed."); });

  /* ---- Quick Designer Tools ---- */
  if ($("utilCenter")) $("utilCenter").addEventListener("click", function () { run("auraCenterLayer()", "Layer centered."); });
  if ($("utilFit")) $("utilFit").addEventListener("click", function () { run("auraFitCanvas()", "Layer fitted to canvas."); });
  if ($("utilPlace")) $("utilPlace").addEventListener("click", function () { run("auraPlaceFile()", "File placed."); });
  if ($("utilExportPNG")) $("utilExportPNG").addEventListener("click", function () { run("auraQuickExportPNG()", "PNG exported."); });
  if ($("utilPalette")) $("utilPalette").addEventListener("click", function () {
    setStatus("Extracting palette…");
    cs.evalScript("auraExtractPalette()", function (res) {
      var s = (res == null) ? "" : String(res);
      if (s.indexOf("PALETTE:") === 0) {
        var cols = s.substring(8).split(",");
        var row = $("palRow");
        if (row) {
          row.innerHTML = "";
          cols.forEach(function (hx) {
            var b = document.createElement("button");
            b.type = "button"; b.className = "pal-chip";
            b.style.background = hx; b.textContent = hx; b.title = "Click to copy " + hx;
            b.addEventListener("click", function () {
              try { navigator.clipboard.writeText(hx); } catch (e) {}
              setStatus("Copied " + hx + " to clipboard!", "ok");
            });
            row.appendChild(b);
          });
        }
        setStatus("Extracted " + cols.length + " colors from photo.", "ok");
      } else {
        setStatus(s || "Error: Could not extract palette.", "err");
      }
    });
  });

  /* Auto-Track Move: when Glass view is open & toggle ON, moving the "Glass" layer auto-refreshes background */
  var _glassBusy = false;
  setInterval(function () {
    if (_glassBusy) return;
    var gv = $("view-glass");
    if (!gv || gv.style.display !== "block") return;
    if (!$("glassAutoMove") || !$("glassAutoMove").checked) return;
    cs.evalScript("auraCheckGlassMoved()", function (res) {
      if (String(res).trim() === "MOVED" && !_glassBusy) {
        _glassBusy = true;
        setStatus("Glass moved — updating background…");
        cs.evalScript("auraRefreshGlass(" + frost.value + ", " + glassOpts() + ")", function (r2) {
          _glassBusy = false;
          var s = (r2 == null) ? "" : String(r2);
          if (s.indexOf("OK:") === 0) setStatus(s.substring(3).trim(), "ok");
          else if (s) setStatus(s, "err");
        });
      }
    });
  }, 900);

  if ($("versionLabel")) $("versionLabel").textContent = "Studio Pro \u2022 v" + PANEL_VERSION;
  /* Live JSX version check */
  cs.evalScript("auraVersion()", function (res) {
    var v = (res == null) ? "" : String(res).trim();
    if (v === PANEL_VERSION) {
      setStatus("Design360n v" + PANEL_VERSION + " ready — engine verified.", "ok");
    } else if (v && v !== "EvalScript error." && v !== "undefined") {
      setStatus("Warning: Version mismatch (Panel v" + PANEL_VERSION + " vs JSX v" + v + "). Re-run Install.bat with Photoshop closed.", "err");
    } else {
      setStatus("Design360n v" + PANEL_VERSION + " loaded.");
    }
  });

  /* AI & Pro Upscaler (v2.75) */
  if ($("upSharp")) $("upSharp").addEventListener("input", function () { $("v-upsharp").textContent = this.value; });
  if ($("upNoise")) $("upNoise").addEventListener("input", function () { $("v-upnoise").textContent = this.value; });
  if ($("runUpscalePro")) $("runUpscalePro").addEventListener("click", function () {
    var o = "{scale:" + $("upScale").value +
      ", mode:'" + $("upMode").value + "'" +
      ", sharp:" + $("upSharp").value +
      ", noise:" + $("upNoise").value +
      ", grain:" + $("upGrain").checked + "}";
    run("auraUpscalePro(" + o + ")", "Pro Upscale complete!");
  });
  var upKeyIn = $("upGeminiKey");
  if (upKeyIn) {
    try { upKeyIn.value = localStorage.getItem("design360n_gemini_key") || ""; } catch (eUK) {}
    upKeyIn.addEventListener("input", function () {
      var v = upKeyIn.value.trim();
      try { localStorage.setItem("design360n_gemini_key", v); } catch (eUK2) {}
      if ($("geminiApiKey")) $("geminiApiKey").value = v;
    });
  }
  if ($("runUpscaleGemini")) $("runUpscaleGemini").addEventListener("click", function () {
    /* v2.96: Muse upscale (key/bridge/free selector), Gemini removed */
    var scaleVal = $("upScale").value;
    var o = "{scale:" + scaleVal +
      ", mode:'" + $("upMode").value + "'" +
      ", sharp:" + Math.round(Number($("upSharp").value) * 0.65) +
      ", noise:" + $("upNoise").value +
      ", grain:" + $("upGrain").checked + "}";
    setStatus("Step 1/3: Exporting clean photo for Muse upscale…");
    cs.evalScript("auraExportTempCanvas()", function (expRes) {
      var sRes = String(expRes || "");
      if (sRes.indexOf("PATH:") !== 0) { setStatus(sRes || "Error exporting canvas.", "err"); return; }
      var tmpPath = sRes.substring(5);
      var fsMod = null;
      try { fsMod = require("fs"); } catch (eF) {}
      if (!fsMod || !fsMod.existsSync(tmpPath)) { setStatus("Error: Temp PNG not found.", "err"); return; }
      setStatus("Step 2/3: Muse diye detail restore/upscale korche…");
      var b64 = fsMod.readFileSync(tmpPath).toString("base64");
      var tImg = new Image();
      tImg.onload = function () {
        museImageRoute({ kind: "upscale", image: b64,
          prompt: "upscale enhance restore detail, content/product/text exact",
          instruction: "Upscale and enhance this exact image: restore crisp detail, sharp edges, natural texture, remove blur and noise. Keep the EXACT same content, people, face identity, product, packaging, label, all text and logo, colours, layout and background — change nothing, add nothing, no new text. Photorealistic.",
          width: Math.min(1920, Math.round(tImg.naturalWidth * 1.5)),
          height: Math.min(1920, Math.round(tImg.naturalHeight * 1.5)) }, function (data) {
          if (!data || !data.ok || !data.image) {
            setStatus("⚠ Muse upscale hoyni: " + ((data && data.error) || "AI busy") + " (Offline Pro Upscale-o ache)", "err");
            return;
          }
          museResultPngB64(data.image, function (pngB64) {
            if (!pngB64) { setStatus("⚠ Upscale result load hoyni — abar try korun.", "err"); return; }
            var outPath = tmpPath.replace(/\.png$/i, "_ai_upscaled.png");
            fsMod.writeFileSync(outPath, Buffer.from(pngB64, "base64"));
            var escPath = outPath.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
            setStatus("Step 3/3: Placing Muse-upscaled photo & scaling " + scaleVal + "x…");
            cs.evalScript('auraPlaceTempAIResult("' + escPath + '", "Muse AI Upscaled")', function (pRes) {
              if (String(pRes || "").indexOf("Error:") === 0) { setStatus(pRes, "err"); return; }
              cs.evalScript("auraUpscalePro(" + o + ")", function (upRes) {
                setStatus((upRes || "Muse Upscale complete!") + " " + engineNote(data),
                  String(upRes || "").indexOf("Error:") === 0 ? "err" : "ok");
              });
            });
          });
        });
      };
      tImg.onerror = function () { setStatus("Error: Exported photo load failed.", "err"); };
      tImg.src = "data:image/png;base64," + b64;
    });
  });

  /* Home live tool search filter (v2.75) */
  if ($("homeSearch")) {
    $("homeSearch").addEventListener("input", function () {
      var q = this.value.trim().toLowerCase();
      var secs = document.querySelectorAll("[data-catsec]");
      for (var s = 0; s < secs.length; s++) {
        var cList = secs[s].querySelectorAll(".card");
        var vis = 0;
        for (var i = 0; i < cList.length; i++) {
          var txt = (cList[i].textContent || "").toLowerCase();
          var show = !q || txt.indexOf(q) !== -1;
          cList[i].style.display = show ? "" : "none";
          if (show) vis++;
        }
        secs[s].style.display = vis > 0 ? "" : "none";
      }
    });
  }

  /* ---- Bangla Unicode <-> Bijoy ANSI converter (v2.84) ---- */
  function bijoyCopyText(txt, label) {
    if (!txt) { setStatus("Age text likhe convert korun.", "err"); return; }
    var ta = document.createElement("textarea"); ta.value = txt;
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); setStatus(label + " copy hoyeche ✓", "ok"); }
    catch (e) { setStatus("Copy hoyni — select kore Ctrl+C korun.", "err"); }
    document.body.removeChild(ta);
  }
  if ($("bijoyToAnsi")) $("bijoyToAnsi").addEventListener("click", function () {
    if (typeof BijoyConverter === "undefined") { setStatus("Converter load hoyni — panel reload korun.", "err"); return; }
    $("bijoyAnsi").value = BijoyConverter.unicodeToBijoy($("bijoyUni").value);
    setStatus("Bijoy ANSI ready ✓ SutonnyMJ font-e paste korun.", "ok");
  });
  if ($("bijoyToUni")) $("bijoyToUni").addEventListener("click", function () {
    if (typeof BijoyConverter === "undefined") { setStatus("Converter load hoyni — panel reload korun.", "err"); return; }
    $("bijoyUni").value = BijoyConverter.bijoyToUnicode($("bijoyAnsi").value);
    setStatus("Unicode ready ✓", "ok");
  });
  if ($("bijoyUni")) $("bijoyUni").addEventListener("input", function () {
    if (typeof BijoyConverter !== "undefined") $("bijoyAnsi").value = BijoyConverter.unicodeToBijoy(this.value);
  });
  if ($("bijoySwap")) $("bijoySwap").addEventListener("click", function () {
    var t = $("bijoyUni").value; $("bijoyUni").value = $("bijoyAnsi").value; $("bijoyAnsi").value = t;
  });
  if ($("bijoyCopy")) $("bijoyCopy").addEventListener("click", function () { bijoyCopyText($("bijoyAnsi").value, "ANSI"); });
  if ($("bijoyCopyUni")) $("bijoyCopyUni").addEventListener("click", function () { bijoyCopyText($("bijoyUni").value, "Unicode"); });
  if ($("bijoyToLayer")) $("bijoyToLayer").addEventListener("click", function () {
    var txt = $("bijoyAnsi").value;
    if (!txt) { setStatus("Age Unicode theke ANSI convert korun.", "err"); return; }
    var esc = txt.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\r");
    run('auraAddTextLayer("' + esc + '", "SutonnyMJ")', "Bijoy ANSI text layer added (SutonnyMJ)!");
  });

})();
