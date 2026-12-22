// The private look page: Fournee's four-step panel in a right-hand drawer, with the real explorer behind it.
// Copies how Front Desk does it (web/src/lib/fournee-panel.ts, SettingsDrawer.svelte). The panel loads only when the
// drawer first opens. Publish writes look.css and look.json into the repo through the local server (POST /save).
(function () {
  "use strict";
  var PANEL = "/admin/panel/";
  var DEFAULT_W = 840, MIN_W = 560, KEEP = 48;
  var $ = function (id) { return document.getElementById(id); };
  var root = document.documentElement;
  var bag = {}; // what the panel stores: published look, draft, saved palettes, as text under short keys
  var loading = null, mounted = false, opening = false, width = DEFAULT_W;
  var isDraftKey = function (k) { return /draft/i.test(k); };

  var adapter = {
    get: function (k) { return Promise.resolve(typeof bag[k] === "string" ? bag[k] : null); },
    set: function (k, v) { bag[k] = v; return Promise.resolve(); }
  };

  function addScript(src) {
    return new Promise(function (ok, bad) {
      var s = document.createElement("script"); s.src = src; s.async = false;
      s.onload = function () { ok(); }; s.onerror = function () { bad(new Error("Could not load " + src)); };
      document.head.appendChild(s);
    });
  }
  // Fournee owns the file list: load-panel.js reads panel-files.json (written by scripts/vendor-panel.mjs) and loads it in
  // order. apply.js (MiseApply, which turns the recipe into look.css) is one of Fournee's extras, so it is added after.
  function loadPanel() {
    if (!loading) {
      loading = addScript(PANEL + "load-panel.js")
        .then(function () { return window.FourneePanel.load(PANEL); })
        .then(function () { return addScript(PANEL + "apply.js"); })
        .catch(function (e) { loading = null; throw e; });
    }
    return loading;
  }

  /** Put the published look back on the page: drop the draft's inline colours and live font rules. */
  function clearDraft() {
    for (var i = root.style.length - 1; i >= 0; i--) { var n = root.style.item(i); if (n.indexOf("--fr-") === 0) root.style.removeProperty(n); }
    var live = $("fontdant-live"); if (live) live.textContent = "";
    window.dispatchEvent(new Event("look-changed"));
  }
  function reloadLook() {
    return new Promise(function (ok) {
      var old = $("look-css"), neu = old.cloneNode();
      neu.href = "/look.css?v=" + Date.now(); neu.id = "look-css-new";
      neu.onload = neu.onerror = function () { old.remove(); neu.id = "look-css"; ok(); };
      old.after(neu);
    });
  }

  function publish(steps) {
    var css = "/* The published look. Written by the private look page; do not edit by hand. */\n" + window.MiseApply.css(steps.recipe(), { baseUrl: "look-fonts" }) + "\n";
    var saved = {};
    Object.keys(bag).forEach(function (k) { if (!isDraftKey(k)) saved[k] = bag[k]; });
    return fetch("/save", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ files: { "look.css": css, "look.json": JSON.stringify(saved, null, 1) + "\n" } }) })
      .then(function (r) { if (!r.ok) throw new Error("The look was not saved (" + r.status + ")"); return reloadLook(); })
      .then(clearDraft);
  }

  function mountPanel() {
    var box = $("panel"); box.replaceChildren();
    return loadPanel().then(function () {
      var w = window, base = root.dataset.theme === "dark" ? w.FrostingTokens.dark : w.FrostingTokens.light, steps;
      steps = w.KitchenSteps.mount(box, {
        colours: { store: w.FrostingStore.createStore(adapter, base), target: root },
        type: { store: w.FontdantPanel.createStore(adapter), fontShelf: w.FontdantPanel.createShelf(adapter), client: "Brain Explorer", baseUrl: "/look-fonts", metricsUrl: PANEL + "metrics.js" },
        sprinkles: w.KitchenSprinkles.store(adapter),
        name: "Brain Explorer", client: "Brain Explorer",
        designColors: function () { return base; },
        handoff: true, handoffName: "Brain Explorer look",
        updates: false, // this page makes no requests off this machine; Fournee upgrades come through its scripts/upgrade-apps.mjs
        onChange: function () { window.dispatchEvent(new Event("look-changed")); },
        onPublished: function () { publish(steps).then(function () { window.__lookPublished = (window.__lookPublished || 0) + 1; }, function (e) { var m = $("panel-error"); m.textContent = String(e.message || e); m.hidden = false; }); }
      });
      mounted = true;
      window.__steps = steps;
    }).catch(function (e) { var m = $("panel-error"); m.textContent = e.message; m.hidden = false; });
  }

  function clampW(w) { return Math.round(Math.max(MIN_W, Math.min(w, window.innerWidth - KEEP))); }
  function setW(w) { width = clampW(w); $("drawer").style.setProperty("--drawer-width", width + "px"); $("drawer-edge").setAttribute("aria-valuenow", String(width)); }

  function open() {
    if (opening) return; opening = true;
    $("scrim").hidden = false; $("fournee-btn").setAttribute("aria-expanded", "true"); setW(width);
    $("drawer").focus();
    mountPanel();
  }
  /** Closing without Publish puts the published look back. */
  function close() {
    if (!opening) return; opening = false;
    $("scrim").hidden = true; $("fournee-btn").setAttribute("aria-expanded", "false");
    Object.keys(bag).forEach(function (k) { if (isDraftKey(k)) delete bag[k]; });
    $("panel").replaceChildren(); mounted = false; window.__steps = null;
    clearDraft();
    $("fournee-btn").focus();
  }

  var edge = $("drawer-edge"), dragging = false;
  edge.addEventListener("pointerdown", function (e) { if (e.button !== 0) return; e.preventDefault(); edge.setPointerCapture(e.pointerId); dragging = true; edge.classList.add("dragging"); $("drawer").classList.add("dragging"); });
  edge.addEventListener("pointermove", function (e) { if (dragging) setW(window.innerWidth - e.clientX); });
  function endDrag(e) { dragging = false; edge.classList.remove("dragging"); $("drawer").classList.remove("dragging"); if (edge.hasPointerCapture(e.pointerId)) edge.releasePointerCapture(e.pointerId); }
  edge.addEventListener("pointerup", endDrag); edge.addEventListener("pointercancel", endDrag);
  edge.addEventListener("dblclick", function () { setW(DEFAULT_W); });
  edge.addEventListener("keydown", function (e) {
    var step = e.shiftKey ? 160 : 40, k = e.key;
    if (k === "ArrowLeft") setW(width + step); else if (k === "ArrowRight") setW(width - step);
    else if (k === "Home") setW(MIN_W); else if (k === "End") setW(window.innerWidth); else if (k === "Enter") setW(DEFAULT_W); else return;
    e.preventDefault();
  });
  edge.setAttribute("aria-valuemin", String(MIN_W));

  // The page stays undimmed and live while the drawer is open (Fournee 1.7+): it closes with its close button or Esc only,
  // because holding the page is how you compare and hovering it is how you point at a colour.
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && opening) close(); });
  $("fournee-btn").addEventListener("click", open);
  $("drawer-close").addEventListener("click", close);

  // Start from what is published: look.json holds the panel's saved values.
  fetch("/look.json").then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; }).then(function (j) {
    Object.keys(j || {}).forEach(function (k) { if (typeof j[k] === "string") bag[k] = j[k]; });
    window.__lookReady = true;
    if (location.hash === "#open") open();
  });
})();
