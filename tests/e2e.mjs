// End-to-end check in installed Chrome (headless, own temporary profile), against a local static
// server that applies the _headers file (so the strict CSP is really in force).
// Real-time waits for WebGL (headless WebGL screenshots come out blank otherwise, see Proteus GOTCHAS).
// Usage: node tests/e2e.mjs            (functional run)
//        E2E_THROTTLE=1 node tests/e2e.mjs   (also CDP 4x CPU throttling; run via tests/run-4core.ps1)
import { chromium } from "playwright-core";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, existsSync, mkdtempSync, rmSync } from "node:fs";
import { dirname, join, resolve, extname } from "node:path";
import { fileURLToPath } from "node:url";
import os from "node:os";
import { copyFileSync } from "node:fs";
import { createAdminServer } from "../scripts/admin-server.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const dist = join(root, "dist");
const art = join(here, "artifacts");
mkdirSync(art, { recursive: true });
const FIXTURE = join(here, "fixtures", "phase0-labels.nii.gz");
const LABELS_JSON = join(root, "labels.json");
const PY = process.env.E2E_PYTHON || "python";
const DISCLAIMER = "For education and display only. Not a medical device. Not for diagnosis or treatment.";
const THROTTLE = process.env.E2E_THROTTLE === "1";

let failures = 0;
const results = {};
const check = (ok, msg) => { console.log((ok ? "PASS " : "FAIL ") + msg); if (!ok) failures++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- static server with the _headers file applied
const headerBlock = readFileSync(join(dist, "_headers"), "utf8").split("\n").slice(1).map((l) => l.trim()).filter(Boolean)
  .map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]);
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".woff2": "font/woff2", ".txt": "text/plain" };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const f = join(dist, p === "/" ? "index.html" : p);
  if (!f.startsWith(dist) || !existsSync(f) || f === dist) { res.writeHead(404); res.end("not found"); return; }
  const h = { "Content-Type": MIME[extname(f)] || "application/octet-stream" };
  for (const [k, v] of headerBlock) h[k] = v;
  res.writeHead(200, h);
  res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const ORIGIN = "http://127.0.0.1:" + server.address().port;

const py = (args) => {
  const r = spawnSync(PY, ["-I", ...args], { encoding: "utf8", windowsHide: true });
  if (r.status !== 0) throw new Error("python failed: " + r.stderr);
  return r.stdout.trim().split("\n").pop();
};

// Sum of working-set bytes of every chrome.exe whose command line mentions our temporary profile.
function chromeMemory(profileDir) {
  const leaf = profileDir.split(/[\\/]/).pop();
  const ps = `(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${leaf}*' } | Measure-Object WorkingSetSize -Sum).Sum`;
  const r = spawnSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8", windowsHide: true });
  return Number(r.stdout.trim()) || 0;
}

const launchArgs = ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--use-angle=swiftshader", "--hide-scrollbars"];
async function newContext(opts = {}) {
  const profile = mkdtempSync(join(os.tmpdir(), "be-e2e-"));
  const ctx = await chromium.launchPersistentContext(profile, {
    channel: "chrome", headless: true, args: launchArgs, acceptDownloads: true,
    viewport: { width: 1280, height: 800 }, ...opts,
  });
  return { ctx, profile };
}
async function openApp(ctx, extra = {}) {
  const page = await ctx.newPage();
  const requests = [], problems = [], consoleErrors = [];
  page.on("request", (r) => requests.push(r.url()));
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  await page.goto(ORIGIN + "/index.html");
  await page.waitForFunction(() => window.__be && window.__be.initDone, null, { timeout: 30000 });
  return { page, requests, problems, consoleErrors };
}
async function loadFile(page) {
  await page.setInputFiles("#file", FIXTURE);
  await page.waitForFunction(() => window.__be.ready || window.__be.error, null, { timeout: 300000, polling: 250 });
  return page.evaluate(() => ({ error: window.__be.error, timings: window.__be.timings, regions: window.__be.regionsLoaded, triangles: window.__be.triangles }));
}
async function canvasStats(page) {
  return page.evaluate(() => {
    const c = document.getElementById("view");
    const t = document.createElement("canvas"); t.width = c.width; t.height = c.height;
    const g = t.getContext("2d"); g.drawImage(c, 0, 0);
    const d = g.getImageData(0, 0, t.width, t.height).data;
    let n = 0, s = 0, s2 = 0; const seen = new Set();
    for (let i = 0; i < d.length; i += 16) {
      const v = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
      n++; s += v; s2 += v * v; seen.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]);
    }
    const mean = s / n;
    return { variance: s2 / n - mean * mean, colours: seen.size, w: c.width, h: c.height };
  });
}
async function hoverExpect(page, id, expectName, how = "mouse") {
  const px = await page.evaluate((i) => window.__be.findPixel(i), id);
  if (!px) { check(false, `find a visible pixel for ${expectName}`); return; }
  if (how === "mouse") { await page.mouse.move(px.x - 3, px.y - 3); await page.mouse.move(px.x, px.y); }
  else await page.touchscreen.tap(px.x, px.y);
  await page.waitForFunction(() => !document.getElementById("tip").hidden, null, { timeout: 5000 }).catch(() => {});
  const text = await page.locator("#tip").innerText().catch(() => "");
  check(text.split("\n")[0].trim() === expectName && text.length > expectName.length + 20, `${how}: ${expectName} -> "${text.split("\n").slice(0, 2).join(" | ").slice(0, 90)}"`);
}

try {
  if (!THROTTLE) {
    // ===== 1. functional run
    const { ctx, profile } = await newContext();
    const { page, requests, problems, consoleErrors } = await openApp(ctx);

    check((await page.locator("#disclaimer").innerText()) === DISCLAIMER && await page.locator("#disclaimer").isVisible(), "exact not-for-diagnosis line visible on the page");
    check((await page.locator("#odd-shapes").innerText()).startsWith("Odd shapes usually mean the software struggled with your scan"), "odd-shapes note visible");

    let peakWs = 0, peakHeap = 0;
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Performance.enable");
    const poll = setInterval(async () => {
      peakWs = Math.max(peakWs, chromeMemory(profile));
      try { const m = await cdp.send("Performance.getMetrics"); peakHeap = Math.max(peakHeap, m.metrics.find((x) => x.name === "JSHeapUsedSize").value); } catch {}
    }, 1500);

    const st = await loadFile(page);
    check(!st.error, "file opened" + (st.error ? " (" + st.error + ")" : ""));
    check(st.regions >= 30, `at least 30 distinct named regions drawn (${st.regions})`);
    console.log("   timings " + JSON.stringify(st.timings) + ", display triangles " + st.triangles);
    results.timings_unthrottled_ms = st.timings; results.display_triangles = st.triangles;

    await sleep(3000); // real-time wait: software WebGL needs the clock to paint
    const px = await canvasStats(page);
    console.log("   canvas " + px.w + "x" + px.h + " variance " + px.variance.toFixed(1) + ", " + px.colours + " colours");
    check(px.variance > 50 && px.colours > 20, "canvas is not blank");
    await page.screenshot({ path: join(art, "explorer-all.png") });

    // 5 known regions by mouse hover (outer parts first, then inner parts after hiding cortex and white matter)
    await hoverExpect(page, 3, "Left cerebral cortex");
    await hoverExpect(page, 42, "Right cerebral cortex");
    await hoverExpect(page, 16, "Brainstem");
    await page.uncheck('input[data-group="cortex"]');
    await page.uncheck('input[data-group="white-matter"]');
    await sleep(500);
    await page.screenshot({ path: join(art, "explorer-inside.png") });
    await hoverExpect(page, 10, "Left thalamus");
    await hoverExpect(page, 17, "Left hippocampus");
    await hoverExpect(page, 53, "Right hippocampus");
    // toggled-off parts really are gone
    const goneId = await page.evaluate(() => window.__be.findPixel(3));
    check(goneId === null, "hidden cortex cannot be hovered");
    await page.check('input[data-group="cortex"]'); await page.check('input[data-group="white-matter"]');

    // CSP: a deliberate violation is blocked and reported
    const csp = await page.evaluate(() => new Promise((resolve) => {
      let violated = null;
      document.addEventListener("securitypolicyviolation", (e) => { violated = e.violatedDirective; });
      fetch("https://example.com/").then(() => resolve({ blocked: false }), () => setTimeout(() => resolve({ blocked: true, violated }), 200));
    }));
    check(csp.blocked && /connect-src/.test(csp.violated || ""), "deliberate off-origin fetch is blocked by CSP and reported (" + csp.violated + ")");

    // export
    const dl = page.waitForEvent("download", { timeout: 300000 });
    await page.click("#export");
    const d = await dl;
    check(d.suggestedFilename() === "brain-print.stl", "download is named brain-print.stl");
    const stl = join(art, "brain-print.stl");
    await d.saveAs(stl);
    clearInterval(poll);
    peakWs = Math.max(peakWs, chromeMemory(profile));
    const ex = await page.evaluate(() => window.__be.stl);
    console.log("   export " + JSON.stringify({ triangles: ex.triangles, bytes: ex.bytes, ms: Math.round(ex.ms) }));
    const alive = await page.evaluate(() => 1 + 1);
    check(alive === 2, "page still responds afterwards");
    console.log(`   peak page JS heap ${(peakHeap / 1e6).toFixed(0)} MB; peak working set of all browser processes ${(peakWs / 1e6).toFixed(0)} MB`);
    check(peakHeap < 2e9, "page JS heap <= 2 GB");
    check(peakWs < 3e9, "all browser processes together <= 3 GB working set (spec limit: no crash at 8 GB; 2 GB was flaky at 1.9-2.2 GB)");
    results.memory = { peak_page_js_heap_bytes: peakHeap, peak_all_browser_processes_working_set_bytes: peakWs };

    const outside = requests.filter((u) => !(u.startsWith(ORIGIN + "/") || u.startsWith("blob:") || u.startsWith("data:")));
    check(outside.length === 0, `no off-origin requests (${requests.length} seen, ${outside.length} outside)`);
    check(problems.length === 0, "no page errors" + (problems.length ? ": " + problems[0] : ""));
    results.requests_seen = requests.length;
    await ctx.close(); rmSync(profile, { recursive: true, force: true });

    // STL checks in Python with trimesh and an independent label extent
    const c = JSON.parse(py([join(here, "check_stl.py"), stl, FIXTURE, LABELS_JSON]));
    results.stl = c;
    console.log("   STL " + JSON.stringify(c));
    check(c.watertight && c.winding_consistent, "STL watertight with consistent winding");
    check(c.bodies === 1, "STL is one body (" + c.bodies + ")");
    check(c.degenerate_faces === 0, "STL has no degenerate faces (" + c.degenerate_faces + ")");
    check(c.triangles <= 1500000, "STL has <= 1.5 M triangles (" + c.triangles + ")");
    check(c.volume_mm3 > 0, "STL normals point outward (volume positive)");
    check(c.max_bbox_diff_mm_vs_centres <= 2, "STL bounding box within 2 mm of the independent label extent (" + c.max_bbox_diff_mm_vs_centres.toFixed(2) + " mm)");
    const vd = 100 * (c.volume_mm3 - c.label_voxel_volume_mm3) / c.label_voxel_volume_mm3;
    check(Math.abs(vd) < 2, "smoothed STL volume within 2% of the label voxel volume (" + vd.toFixed(2) + "%)");
    check(ex.shift && ex.shift.mean_mm > 0.01 && ex.shift.max_mm < 3, "smoothing moved the surface: mean " + (ex.shift && ex.shift.mean_mm.toFixed(3)) + " mm, max " + (ex.shift && ex.shift.max_mm.toFixed(2)) + " mm");
    results.smoothing_shift_mm = ex.shift;
    const hdr = readFileSync(stl).subarray(0, 80).toString("latin1").replace(/\0+$/, "");
    check(!/\d{4}/.test(hdr) && hdr.includes("For education and display only"), "STL header is generic");

    // ===== 2. touch: same names under taps
    const t = await newContext({ hasTouch: true, viewport: { width: 1000, height: 800 } });
    // Force the defaults-off config here so the hidden-button regression stays covered now that config.json ships twoHalves: true.
    await t.ctx.route("**/config.json", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ volumes: false, twoHalves: false, displayTriangleCap: 160000, printTriangleCap: 1500000 }) }));
    const tp = await openApp(t.ctx);
    const ts = await loadFile(tp.page);
    check(!ts.error && ts.regions >= 30, "touch context: file opened, regions " + ts.regions);
    await sleep(2000);
    await hoverExpect(tp.page, 3, "Left cerebral cortex", "tap");
    await hoverExpect(tp.page, 42, "Right cerebral cortex", "tap");
    await hoverExpect(tp.page, 16, "Brainstem", "tap");
    await tp.page.uncheck('input[data-group="cortex"]'); await tp.page.uncheck('input[data-group="white-matter"]');
    await sleep(500);
    await hoverExpect(tp.page, 10, "Left thalamus", "tap");
    await hoverExpect(tp.page, 17, "Left hippocampus", "tap");

    // ===== 2b. volumes switch: hidden by default, and when enabled in config it is unticked and captioned
    check(await tp.page.locator("#volumes-switch").isHidden(), "volumes switch is hidden by default");
    check(await tp.page.locator("#export-halves").isHidden(), "two-halves button is not shown while twoHalves is false (file loaded)");
    const v = await newContext();
    await v.ctx.route("**/config.json", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ volumes: true, twoHalves: true, displayTriangleCap: 160000, printTriangleCap: 1500000 }) }));
    const vp = await openApp(v.ctx);
    check(await vp.page.locator("#volumes-switch").isVisible() && !(await vp.page.locator("#volumes").isChecked()), "volumes switch shown when enabled in config, and unticked");
    check((await vp.page.locator("#volumes-switch").innerText()).includes("automated estimates"), "volumes caption says automated estimates");
    await loadFile(vp.page); await sleep(1500);
    check(await vp.page.locator("#export-halves").isVisible(), "two-halves button is shown when twoHalves is true (file loaded)");
    await hoverExpect(vp.page, 3, "Left cerebral cortex");
    check(!/cm\u00b3/.test(await vp.page.locator("#tip").innerText()), "no volume in the tooltip while the switch is off");
    await vp.page.check("#volumes");
    await hoverExpect(vp.page, 42, "Right cerebral cortex");
    check(/cm\u00b3 \(automated estimate\)/.test(await vp.page.locator("#tip").innerText()), "volume shown with the automated-estimate caption once switched on");
    // ===== 2c. stretch: two halves (D7) when switched on in config
    const dz = vp.page.waitForEvent("download", { timeout: 300000 });
    await vp.page.click("#export-halves");
    const zd = await dz;
    check(zd.suggestedFilename() === "brain-halves.zip", "two-halves download is brain-halves.zip");
    const zipPath = join(art, "brain-halves.zip");
    await zd.saveAs(zipPath);
    const hv = JSON.parse(py([join(here, "check_halves.py"), zipPath, String(c.volume_mm3)]));
    results.halves = hv;
    console.log("   halves " + JSON.stringify(hv));
    check(hv.names.join() === "brain-left.stl,brain-right.stl", "zip holds brain-left.stl and brain-right.stl");
    check(hv.parts.every((q) => q.watertight && q.winding_consistent && q.bodies === 1 && q.degenerate_faces === 0), "each half is watertight, consistently wound, one body, no degenerate faces");
    check(hv.parts[0].max_x < hv.parts[1].min_x + 3 && hv.parts[0].centre_x < hv.parts[1].centre_x, "left half is on the left of the right half");
    check(Math.abs(hv.sum_volume_mm3 - c.volume_mm3) / c.volume_mm3 <= 0.02, "halves add up to the whole within 2% (" + (100 * (hv.sum_volume_mm3 - c.volume_mm3) / c.volume_mm3).toFixed(2) + "%)");
    check(hv.total_triangles <= 1500000, "halves together <= 1.5 M triangles (" + hv.total_triangles + ")");
    await v.ctx.close(); rmSync(v.profile, { recursive: true, force: true });
    await t.ctx.close(); rmSync(t.profile, { recursive: true, force: true });

    // ===== 2d. the public page: no settings button, paints look.css
    const pub = await newContext();
    const pubp = await openApp(pub.ctx);
    check(await pubp.page.locator('[title="Fournee settings"], [aria-label="Fournee settings"], #fournee-btn').count() === 0, "public page has no Fournee settings button");
    check(await pubp.page.evaluate(() => !document.querySelector('script[src*="admin"], script[src*="steps"], link[href*="panel"]')), "public page loads no panel or admin script");
    check(pubp.requests.some((u) => u === ORIGIN + "/look.css"), "public page requests look.css");
    await pub.ctx.close(); rmSync(pub.profile, { recursive: true, force: true });
    const lk = await newContext();
    await lk.ctx.route("**/look.css", (r) => r.fulfill({ contentType: "text/css", body: ":root:root:root { --fr-bg: #123456; --fr-tag-1: #ff0000; }" }));
    const lkp = await openApp(lk.ctx);
    check(await lkp.page.evaluate(() => getComputedStyle(document.body).backgroundColor) === "rgb(18, 52, 86)", "public page paints the look from look.css");
    check(await lkp.page.evaluate(() => getComputedStyle(document.querySelector('#toggles .swatch')).getPropertyValue("--sw").trim()) === "#ff0000", "region swatch follows the look's Frosting tag role");
    await lk.ctx.close(); rmSync(lk.profile, { recursive: true, force: true });

    // ===== 2e. the private look page (admin), against the local admin server and a scratch copy of the look files
    const lookDir = mkdtempSync(join(os.tmpdir(), "be-look-"));
    copyFileSync(join(root, "look.css"), join(lookDir, "look.css")); copyFileSync(join(root, "look.json"), join(lookDir, "look.json"));
    const adminSrv = createAdminServer({ lookDir });
    await new Promise((r) => adminSrv.listen(0, "127.0.0.1", r));
    const AO = "http://127.0.0.1:" + adminSrv.address().port;
    const am = await newContext();
    const ap = await am.ctx.newPage();
    const areqs = [], aprob = [];
    ap.on("request", (r) => areqs.push(r.url())); ap.on("pageerror", (e) => aprob.push(String(e)));
    await ap.goto(AO + "/admin/index.html");
    await ap.waitForFunction(() => window.__lookReady && window.__be && window.__be.initDone, null, { timeout: 30000 });
    const css = (n) => ap.evaluate((x) => getComputedStyle(document.documentElement).getPropertyValue(x).trim(), n);
    check(!areqs.some((u) => /\/admin\/panel\//.test(u)), "panel is not loaded until the drawer opens");
    check(await ap.locator("#scrim").isHidden(), "drawer starts closed");
    await ap.click("#fournee-btn");
    check(await ap.locator("#drawer").isVisible() && (await ap.locator("#drawer-title").innerText()) === "Fournee settings", "the Fournee button opens the drawer");
    await ap.waitForFunction(() => window.__steps, null, { timeout: 30000 });
    const tabs = (await ap.locator(".mise-shell__tab").allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
    check(["1 Frosting", "2 Fontdant", "3 Spec", "4 Expo"].every((t, i) => tabs[i] && tabs[i].startsWith(t)), "the four steps are present: " + tabs.map((t) => t.slice(0, 12)).join(" | "));
    const dw = await ap.evaluate(() => document.getElementById("drawer").getBoundingClientRect().width);
    check(dw === 840, "drawer opens 840px wide (" + dw + ")");
    const bgBefore = await css("--fr-bg");
    await ap.locator(".fr-pal__card", { hasText: "Violet Night" }).first().click();
    await sleep(400);
    const bgLive = await css("--fr-bg");
    check(bgLive !== bgBefore && bgLive === "#0F1115", "a live colour change shows on the page (" + bgBefore + " -> " + bgLive + ")");
    // the brain behind follows the look
    await ap.setInputFiles("#file", FIXTURE);
    await ap.waitForFunction(() => window.__be.ready || window.__be.error, null, { timeout: 300000, polling: 250 });
    const sw0 = await ap.evaluate(() => getComputedStyle(document.querySelector("#toggles .swatch")).getPropertyValue("--sw").trim());
    await sleep(3000);
    await ap.screenshot({ path: join(art, "admin-look-drawer.png") });
    // close without Publish: the published look comes back
    await ap.click("#drawer-close");
    await sleep(300);
    check(await css("--fr-bg") === bgBefore && !(await ap.evaluate(() => document.documentElement.getAttribute("style"))), "closing without Publish puts the published look back");
    const sw1 = await ap.evaluate(() => getComputedStyle(document.querySelector("#toggles .swatch")).getPropertyValue("--sw").trim());
    check(sw0 !== "" && sw1 !== "" && /^#[0-9a-f]{6}$/.test(sw1), "region swatches repaint with the look (" + sw0 + " -> " + sw1 + ")");
    check(readFileSync(join(lookDir, "look.css"), "utf8") === readFileSync(join(root, "look.css"), "utf8"), "nothing was written to look.css without Publish");
    // reopen, change, Publish
    await ap.click("#fournee-btn");
    await ap.waitForFunction(() => window.__steps, null, { timeout: 30000 });
    await ap.locator(".fr-pal__card", { hasText: "Violet Night" }).first().click();
    await ap.locator(".mise-shell__tab", { hasText: "Expo" }).click();
    await ap.locator("#panel [data-pub]").click(); // Expo's own Publish (the bar's Publish opens a summary first)
    await ap.waitForFunction(() => window.__lookPublished === 1, null, { timeout: 15000 });
    const written = readFileSync(join(lookDir, "look.css"), "utf8");
    check(/--fr-bg: #0F1115/.test(written) && /look-fonts\//.test(written), "Publish writes look.css (colours and font files)");
    check(JSON.parse(readFileSync(join(lookDir, "look.json"), "utf8")).theme !== undefined, "Publish writes look.json");
    await ap.reload();
    await ap.waitForFunction(() => window.__lookReady);
    check(await css("--fr-bg") === "#0F1115" && !(await ap.evaluate(() => document.documentElement.getAttribute("style"))), "the published look persists across a reload");
    await ap.click("#fournee-btn");
    await ap.waitForFunction(() => window.__steps, null, { timeout: 30000 });
    // Fournee 1.8: point at something on the page to see its colour role; right-click opens that role's colour popover
    await ap.hover("#hint"); await sleep(300);
    check(await ap.evaluate(() => { const l = document.querySelector(".mise-pointlabel"); return !!(l && l.getClientRects().length && l.textContent.trim()); }), "hovering the page labels its colour role");
    await ap.click("#hint", { button: "right" }); await sleep(300);
    if (await ap.locator(".mise-pointmenu [data-pointrole]").count()) { await ap.locator(".mise-pointmenu [data-pointrole]").first().click(); await sleep(300); }
    check(await ap.evaluate(() => [...document.querySelectorAll("[data-fr-picker]")].some((e) => e.getClientRects().length)), "right-click on the page opens the colour popover");
    await ap.keyboard.press("Escape");
    const offAdmin = areqs.filter((u) => !(u.startsWith(AO + "/") || u.startsWith("blob:") || u.startsWith("data:")));
    check(offAdmin.length === 0, `no off-origin requests with the panel open (${areqs.length} seen, ${offAdmin.length} outside)`);
    check(aprob.length === 0, "no page errors on the look page" + (aprob.length ? ": " + aprob[0] : ""));
    await am.ctx.close(); rmSync(am.profile, { recursive: true, force: true }); adminSrv.close();
    rmSync(lookDir, { recursive: true, force: true });

    // ===== 3. a wrong file gives a plain message
    const w = await newContext();
    const wp = await openApp(w.ctx);
    writeFileSync(join(art, "not-a-brain.nii"), Buffer.alloc(500));
    await wp.page.setInputFiles("#file", join(art, "not-a-brain.nii"));
    await wp.page.waitForFunction(() => window.__be.error, null, { timeout: 30000 });
    check(/Could not use this file/.test(await wp.page.locator("#status").innerText()), "wrong file: plain-English message");
    await w.ctx.close(); rmSync(w.profile, { recursive: true, force: true });
  } else {
    // ===== throttled run: 4x CPU on the page (CDP) with the whole test process limited to 4 logical processors
    const { ctx, profile } = await newContext();
    const { page } = await openApp(ctx);
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    const st = await loadFile(page);
    check(!st.error, "throttled: file opened");
    console.log("   throttled timings " + JSON.stringify(st.timings) + ", logical processors visible " + os.cpus().length);
    check(st.timings.total_ms <= 60000, `throttled 4x: file chosen to first full frame ${(st.timings.total_ms / 1000).toFixed(1)} s <= 60 s`);
    results.timings_throttled_ms = st.timings;
    results.throttle = { cdp_rate: 4, four_core_affinity: process.env.D2B_FOUR_CORE === "1", note: "CDP throttles the page's main thread; the meshing worker is limited by the 4-processor affinity mask only." };
    await ctx.close(); rmSync(profile, { recursive: true, force: true });
  }
} catch (e) {
  console.log("FAIL " + e.stack);
  failures++;
} finally {
  server.close();
}
writeFileSync(join(art, THROTTLE ? "e2e-results-throttled.json" : "e2e-results.json"), JSON.stringify(results, null, 1));
console.log(failures ? failures + " FAILED" : "ALL PASSED");
process.exit(failures ? 1 : 0);
