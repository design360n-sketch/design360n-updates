/* Design360n Workstation — Muse AI chat + Bangla Bijoy converter (v17.7.28).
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
