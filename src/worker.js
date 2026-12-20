// Meshing worker: parses the label volume, meshes each region for display (with progress), and on
// request builds the single print body. Loaded from a same-origin file (worker.js).
import { gunzipIfNeeded, parseNifti } from "./nifti.js";
import { meshRegion, meshBrain, meshBrainHalf, findMidline, decimate, labelVolumes } from "./mesh.js";
import { toBinaryStl } from "./stl.js";
import { smooth } from "./smoother-adapter.js";
import { makeZip } from "./zip.js";

let vol = null;
const say = (m, transfer) => self.postMessage(m, transfer || []);
const now = () => performance.now();

async function open({ buffer, ids, displayCap }) {
  const t0 = now();
  const raw = await gunzipIfNeeded(buffer);
  vol = parseNifti(raw);
  const t1 = now();
  const volumes = labelVolumes(vol);
  let found = 0;
  for (const id of ids) {
    let m = meshRegion(vol, id);
    const tris = m.indices.length / 3;
    if (tris > displayCap) m = decimate(m, displayCap);
    if (tris > 0) found++;
    say({ type: "region", id, positions: m.positions, indices: m.indices, fullTriangles: tris },
      [m.positions.buffer, m.indices.buffer]);
  }
  say({ type: "opened", found, volumes, dims: vol.dims, timings: { read_ms: t1 - t0, mesh_ms: now() - t1 } });
}

function bounds(positions) {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) for (let k = 0; k < 3; k++) {
    if (positions[i + k] < lo[k]) lo[k] = positions[i + k];
    if (positions[i + k] > hi[k]) hi[k] = positions[i + k];
  }
  return { lo, hi };
}

// How far smoothing moved the surface, in mm (for the evidence log).
function moveStats(a, b) {
  let sum = 0, max = 0;
  const n = a.length / 3;
  for (let i = 0; i < a.length; i += 3) {
    const d = Math.hypot(a[i] - b[i], a[i + 1] - b[i + 1], a[i + 2] - b[i + 2]);
    sum += d; if (d > max) max = d;
  }
  return { mean_mm: sum / n, max_mm: max };
}

function exportBrain({ ids, printCap }) {
  const t0 = now();
  say({ type: "progress", fraction: 0.1, text: "Building one solid brain ..." });
  let m = meshBrain(vol, ids);
  say({ type: "progress", fraction: 0.4, text: "Smoothing the surface ..." });
  const raw = m.positions;
  m = smooth(m, {});
  const shift = moveStats(raw, m.positions);
  say({ type: "progress", fraction: 0.8, text: "Reducing the triangle count ..." });
  m = decimate(m, printCap);
  say({ type: "progress", fraction: 0.95, text: "Writing the file ..." });
  const buf = toBinaryStl(m.positions, m.indices);
  say({ type: "stl", buffer: buf, triangles: m.indices.length / 3, bounds: bounds(m.positions), shift, ms: now() - t0 }, [buf]);
}

// Stretch (decision D7 open, off unless config.json sets twoHalves): left and right halves, cut flat
// at the midline, each its own closed body, two STL files in one zip.
function exportHalves({ ids, leftIds, rightIds, printCap }) {
  const t0 = now();
  say({ type: "progress", fraction: 0.1, text: "Finding the midline ..." });
  const ml = findMidline(vol, leftIds, rightIds);
  const files = [];
  let triangles = 0, k = 0;
  for (const side of ["left", "right"]) {
    say({ type: "progress", fraction: 0.2 + 0.35 * k++, text: "Building the " + side + " half ..." });
    let m = meshBrainHalf(vol, ids, side, ml);
    m = decimate(smooth(m, {}), Math.floor(printCap / 2));
    triangles += m.indices.length / 3;
    files.push({ name: "brain-" + side + ".stl", data: new Uint8Array(toBinaryStl(m.positions, m.indices)) });
  }
  say({ type: "progress", fraction: 0.95, text: "Writing the zip ..." });
  const buf = makeZip(files);
  say({ type: "zip", buffer: buf, triangles, ms: now() - t0 }, [buf]);
}

self.onmessage = async (e) => {
  try {
    if (e.data.type === "open") await open(e.data);
    else if (e.data.type === "export") exportBrain(e.data);
    else if (e.data.type === "exportHalves") exportHalves(e.data);
  } catch (err) {
    say({ type: "error", message: String((err && err.message) || err) });
  }
};
