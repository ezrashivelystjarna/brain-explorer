import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { buildRegionTable, TOGGLE_GROUPS } from "./regions.js";
import { STL_FILE_NAME } from "./stl.js";

const $ = (id) => document.getElementById(id);
const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const now = () => performance.now();

// Test hook and timings (also handy for a bug report: no scan data in it).
const state = { ready: false, error: null, timings: {}, regionsLoaded: 0, triangles: 0, stl: null };
window.__be = state;

// One Frosting "tag" role per part (the role set for telling categories apart), so the brain follows the published look.
const GROUP_TOKEN = {
  cortex: "--fr-tag-1", deep: "--fr-tag-2", cerebellum: "--fr-tag-3",
  ventricles: "--fr-tag-4", brainstem: "--fr-tag-5", "white-matter": "--fr-tag-6",
};

let config = { volumes: false, twoHalves: false, displayTriangleCap: 250000, printTriangleCap: 1500000 };
let table = null, labels = null;
const meshes = new Map(); // id -> { mesh, pick, region }
const hidden = new Set(); // toggle keys switched off
let hoverId = 0, tipPinned = false, volumes = {}, showVolumes = false;

const canvas = $("view");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
const scene = new THREE.Scene();
const pickScene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 1, 5000);
camera.up.set(0, 0, 1);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = false;
let pickTarget = new THREE.WebGLRenderTarget(2, 2);
let pickDirty = true;

function resize() {
  const r = canvas.getBoundingClientRect();
  renderer.setSize(r.width, r.height, false);
  camera.aspect = r.width / Math.max(1, r.height);
  camera.updateProjectionMatrix();
  pickTarget.setSize(Math.max(2, Math.round(r.width / 2)), Math.max(2, Math.round(r.height / 2)));
  pickDirty = true;
  draw();
}
let drawQueued = false;
function draw() {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(() => { drawQueued = false; drawNow(); });
}
function drawNow() {
  scene.background = new THREE.Color(token("--fr-surface"));
  renderer.render(scene, camera);
}
controls.addEventListener("change", () => { pickDirty = true; draw(); });
window.addEventListener("resize", resize);

const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1.6);
const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(1, 2, 3);
scene.add(hemi, key);
// Paint everything that takes its colour from Frosting roles; called at start and whenever the look changes.
function repaintLook() {
  const light = new THREE.Color(token("--fr-bg"));
  hemi.color.copy(light); hemi.groundColor.set(token("--fr-muted")); key.color.copy(light);
  for (const { mesh, region } of meshes.values()) { mesh.material.color.copy(regionColor(region)); mesh.material.emissive.set(token("--fr-accent")); }
  for (const sw of document.querySelectorAll("#toggles .swatch")) sw.style.setProperty("--sw", "#" + new THREE.Color(token(GROUP_TOKEN[sw.dataset.group])).getHexString());
  draw();
}
// The private look page changes the look on <html> while you try things; follow it.
new MutationObserver(repaintLook).observe(document.documentElement, { attributes: true, attributeFilter: ["style", "data-theme", "data-fd-mode"] });
window.addEventListener("look-changed", repaintLook);
repaintLook();

function regionColor(region) {
  const c = new THREE.Color(token(GROUP_TOKEN[region.toggle]));
  if (region.side === "right") c.offsetHSL(0, 0, -0.08);
  return c;
}

// ---- picking: render every region in a flat colour that encodes its label number, read one pixel
function pickAt(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  const x = Math.floor(((clientX - r.left) / r.width) * pickTarget.width);
  const y = Math.floor((1 - (clientY - r.top) / r.height) * pickTarget.height);
  if (x < 0 || y < 0 || x >= pickTarget.width || y >= pickTarget.height) return 0;
  ensurePick();
  const px = new Uint8Array(4);
  renderer.readRenderTargetPixels(pickTarget, x, y, 1, 1, px);
  return px[0] === 0 ? 0 : (px[0] === 255 ? 0 : px[0]);
}
function ensurePick() {
  if (!pickDirty) return;
  const bg = renderer.getClearColor(new THREE.Color()), ba = renderer.getClearAlpha();
  renderer.setClearColor(0x000000, 1);
  renderer.setRenderTarget(pickTarget);
  renderer.clear();
  renderer.render(pickScene, camera);
  renderer.setRenderTarget(null);
  renderer.setClearColor(bg, ba);
  pickDirty = false;
}

// ---- tooltip
const tip = $("tip");
function showTip(id, clientX, clientY) {
  const region = table.get(id);
  tip.replaceChildren();
  const name = document.createElement("strong"); name.className = "fd-ui"; name.textContent = region.name;
  const desc = document.createElement("span"); desc.className = "fd-ui-sm"; desc.textContent = region.description;
  tip.append(name, desc);
  if (showVolumes && volumes[id] != null) {
    const v = document.createElement("span"); v.className = "fd-ui-sm";
    v.textContent = "About " + (volumes[id] / 1000).toFixed(1) + " cm\u00b3 (automated estimate)";
    tip.append(v);
  }
  const src = document.createElement("span"); src.className = "fd-caption src";
  src.textContent = "Source: " + region.source.publisher;
  tip.append(src);
  tip.hidden = false;
  const stage = $("view").getBoundingClientRect();
  const w = tip.offsetWidth, h = tip.offsetHeight;
  const left = Math.min(Math.max(8, clientX - stage.left + 14), Math.max(8, stage.width - w - 8));
  const top = Math.min(Math.max(8, clientY - stage.top + 14), Math.max(8, stage.height - h - 8));
  tip.style.transform = "translate(" + left + "px," + top + "px)";
}
function setHover(id) {
  if (id === hoverId) return;
  const prev = meshes.get(hoverId);
  if (prev) prev.mesh.material.emissiveIntensity = 0;
  hoverId = id;
  const cur = meshes.get(id);
  if (cur) cur.mesh.material.emissiveIntensity = 0.5;
  draw();
}
function pointer(e, isTap) {
  if (!table) return;
  const id = pickAt(e.clientX, e.clientY);
  if (id && meshes.has(id)) { setHover(id); showTip(id, e.clientX, e.clientY); tipPinned = isTap; }
  else if (!tipPinned || isTap) { setHover(0); tip.hidden = true; tipPinned = false; }
}
let down = null;
canvas.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse" && !down) pointer(e, false); });
canvas.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && !tipPinned) { setHover(0); tip.hidden = true; } });
canvas.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, t: now() }; });
canvas.addEventListener("pointerup", (e) => {
  const d = down; down = null;
  if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8 && now() - d.t < 600) pointer(e, true);
});

// ---- groups
function buildToggles() {
  const box = $("toggles");
  box.replaceChildren();
  for (const g of TOGGLE_GROUPS) {
    const label = document.createElement("label");
    label.className = "fd-ui";
    const cb = document.createElement("input");
    cb.type = "checkbox"; cb.checked = true; cb.dataset.group = g.key;
    cb.addEventListener("change", () => { cb.checked ? hidden.delete(g.key) : hidden.add(g.key); applyVisibility(); });
    const sw = document.createElement("span"); sw.className = "swatch"; sw.dataset.group = g.key;
    sw.style.setProperty("--sw", "#" + new THREE.Color(token(GROUP_TOKEN[g.key])).getHexString());
    label.append(cb, sw, document.createTextNode(g.label));
    box.append(label);
  }
}
function applyVisibility() {
  for (const { mesh, pick, region } of meshes.values()) mesh.visible = pick.visible = !hidden.has(region.toggle);
  const h = meshes.get(hoverId);
  if (h && !h.mesh.visible) { setHover(0); tip.hidden = true; }
  pickDirty = true; draw();
}

// ---- loading
// A small pool: the big regions (cortex, white matter) are meshed side by side, each in its own
// worker. Worker 0 keeps its copy of the volume for the print export.
const POOL = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
const workers = Array.from({ length: POOL }, () => new Worker("worker.js"));
const COST = { 3: 14, 42: 14, 2: 8, 41: 8, 8: 1.5, 47: 1.5, 7: 0.7, 46: 0.7, 4: 0.4, 43: 0.4, 16: 0.5 };
function assign(ids) {
  const load = new Array(POOL).fill(0), out = Array.from({ length: POOL }, () => []);
  for (const id of [...ids].sort((a, b) => (COST[b] || 0.2) - (COST[a] || 0.2))) {
    const w = load.indexOf(Math.min(...load));
    out[w].push(id); load[w] += COST[id] || 0.2;
  }
  return out;
}
const status = (t) => { $("status").textContent = t; };
const bar = $("progress");
let tOpen = 0, pendingOpen = null;

function clearMeshes() {
  for (const { mesh, pick } of meshes.values()) { scene.remove(mesh); pickScene.remove(pick); mesh.geometry.dispose(); mesh.material.dispose(); pick.material.dispose(); }
  meshes.clear(); hoverId = 0; tip.hidden = true;
}
function addRegion(m) {
  const region = table.get(m.id);
  if (!region || m.indices.length === 0) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(m.positions, 3));
  g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  g.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: regionColor(region), roughness: 0.6, metalness: 0, emissive: new THREE.Color(token("--fr-accent")), emissiveIntensity: 0 });
  const mesh = new THREE.Mesh(g, mat);
  const pmat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(m.id / 255, 0, 0, THREE.LinearSRGBColorSpace), toneMapped: false });
  const pick = new THREE.Mesh(g, pmat);
  mesh.visible = pick.visible = !hidden.has(region.toggle);
  scene.add(mesh); pickScene.add(pick);
  meshes.set(m.id, { mesh, pick, region });
  state.triangles += m.indices.length / 3;
  pickDirty = true;
}
function fitCamera() {
  const box = new THREE.Box3();
  for (const { mesh } of meshes.values()) { mesh.geometry.computeBoundingBox(); box.union(mesh.geometry.boundingBox); }
  if (box.isEmpty()) return;
  const c = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3()).length();
  controls.target.copy(c);
  camera.position.set(c.x - size * 0.6, c.y + size * 0.75, c.z + size * 0.25);
  camera.far = size * 20; camera.near = size / 100;
  camera.updateProjectionMatrix();
  controls.update();
}

let opening = null; // { waiting, total, received, timings }
async function onMessage(e) {
  const m = e.data;
  if (m.type === "progress") { bar.hidden = false; bar.value = m.fraction; status(m.text); }
  else if (m.type === "region") {
    addRegion(m);
    if (opening) { opening.received++; bar.value = 0.05 + 0.93 * opening.received / opening.total; status("Building regions: " + opening.received + " of " + opening.total); }
  } else if (m.type === "opened") {
    volumes = m.volumes;
    opening.timings = { read_ms: Math.max(opening.timings.read_ms || 0, m.timings.read_ms), mesh_ms: Math.max(opening.timings.mesh_ms || 0, m.timings.mesh_ms) };
    if (--opening.waiting > 0) return;
    const timings = opening.timings; opening = null;
    state.regionsLoaded = meshes.size;
    bar.hidden = true;
    if (meshes.size === 0) {
      state.error = "No brain regions found";
      status("This does not look like a brain labels file. Use labels.nii.gz from the Disc to Brain tool.");
      return;
    }
    fitCamera(); resize();
    await new Promise((r) => requestAnimationFrame(() => r()));
    await new Promise((r) => requestAnimationFrame(() => r()));
    state.timings = { ...timings, total_ms: now() - tOpen, workers: POOL };
    $("drop").hidden = true;
    $("export").disabled = false; $("export-halves").disabled = false;
    status(meshes.size + " regions. Point at one, or tap it, to see its name.");
    state.ready = true;
  } else if (m.type === "stl") {
    bar.hidden = true;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([m.buffer], { type: "model/stl" }));
    a.download = STL_FILE_NAME;
    document.body.appendChild(a); a.click(); a.remove();
    state.stl = { triangles: m.triangles, bytes: m.buffer.byteLength, bounds: m.bounds, shift: m.shift, ms: m.ms };
    $("export").disabled = false;
    status("Saved " + STL_FILE_NAME + " (" + (m.buffer.byteLength / 1e6).toFixed(1) + " MB, " + m.triangles.toLocaleString("en") + " triangles).");
  } else if (m.type === "zip") {
    bar.hidden = true;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([m.buffer], { type: "application/zip" }));
    a.download = "brain-halves.zip";
    document.body.appendChild(a); a.click(); a.remove();
    state.zip = { triangles: m.triangles, bytes: m.buffer.byteLength, ms: m.ms };
    $("export").disabled = false; $("export-halves").disabled = false;
    status("Saved brain-halves.zip (" + (m.buffer.byteLength / 1e6).toFixed(1) + " MB).");
  } else if (m.type === "error") {
    opening = null; bar.hidden = true; state.error = m.message; $("export").disabled = !state.ready;
    status("Could not use this file: " + m.message);
  }
}
for (const w of workers) w.onmessage = onMessage;

async function openFile(file) {
  if (!table) { pendingOpen = file; return; }
  state.ready = false; state.error = null; state.triangles = 0; state.timings = {};
  $("export").disabled = true; $("export-halves").disabled = true;
  clearMeshes();
  tOpen = now();
  status("Reading " + file.name + " ...");
  bar.hidden = false; bar.value = 0;
  const buffer = await file.arrayBuffer();
  const parts = assign([...table.keys()]);
  opening = { waiting: parts.filter((p) => p.length).length, total: table.size, received: 0, timings: {} };
  parts.forEach((ids, i) => { if (ids.length) workers[i].postMessage({ type: "open", buffer: buffer.slice(0), ids, displayCap: config.displayTriangleCap }); });
}

$("file").addEventListener("change", (e) => { if (e.target.files[0]) openFile(e.target.files[0]); });
$("export").addEventListener("click", () => {
  $("export").disabled = true; bar.hidden = false; bar.value = 0;
  workers[0].postMessage({ type: "export", ids: [...table.keys()], printCap: config.printTriangleCap });
});
const stage = document.querySelector(".stage");
for (const t of ["dragenter", "dragover"]) stage.addEventListener(t, (e) => { e.preventDefault(); stage.classList.add("over"); });
stage.addEventListener("dragleave", () => stage.classList.remove("over"));
stage.addEventListener("drop", (e) => {
  e.preventDefault(); stage.classList.remove("over");
  if (e.dataTransfer.files[0]) openFile(e.dataTransfer.files[0]);
});
$("export-halves").addEventListener("click", () => {
  $("export").disabled = true; $("export-halves").disabled = true; bar.hidden = false; bar.value = 0;
  const side = (s) => [...table.values()].filter((r) => r.side === s).map((r) => r.id);
  workers[0].postMessage({ type: "exportHalves", ids: [...table.keys()], leftIds: side("left"), rightIds: side("right"), printCap: config.printTriangleCap });
});
$("volumes").addEventListener("change", (e) => { showVolumes = e.target.checked; });

// test hook: first pixel (on a coarse grid) where a region shows, so a test can really hover it
state.findPixel = (id) => {
  const r = canvas.getBoundingClientRect();
  for (let y = 0; y < r.height; y += 4) for (let x = 0; x < r.width; x += 4) {
    if (pickAt(r.left + x, r.top + y) === id) return { x: r.left + x, y: r.top + y };
  }
  return null;
};

async function init() {
  const j = async (f) => (await fetch(f)).json();
  [labels, config] = await Promise.all([j("labels.json"), j("config.json").catch(() => config)]);
  const regions = await j("regions.json");
  table = buildRegionTable(labels, regions);
  buildToggles();
  $("volumes-switch").hidden = !config.volumes;
  $("export-halves").hidden = !config.twoHalves;
  resize();
  state.initDone = true;
  if (pendingOpen) openFile(pendingOpen);
}
init().catch((e) => { state.error = String(e); status("The page could not start: " + e); });
