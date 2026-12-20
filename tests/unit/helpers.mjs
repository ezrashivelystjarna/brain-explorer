// Shared helpers for unit tests: topology checks and a synthetic label volume.
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

export function loadFixtureBuffer() {
  const gz = readFileSync(new URL("../fixtures/phase0-labels.nii.gz", import.meta.url));
  const u = gzipToArrayBuffer(gz);
  return u;
}
export function gzipToArrayBuffer(gz) {
  const b = gunzipSync(gz);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

// Two nested/adjacent blobs on a 24^3 grid with a non-trivial affine (2 mm voxels, offset).
export function syntheticVolume() {
  const dims = [24, 24, 24];
  const data = new Uint8Array(24 * 24 * 24);
  for (let z = 0; z < 24; z++) for (let y = 0; y < 24; y++) for (let x = 0; x < 24; x++) {
    const r = Math.hypot(x - 12, y - 12, z - 12);
    const v = r < 4 ? 10 : r < 8 ? (x < 12 ? 3 : 42) : 0;
    data[x + 24 * (y + 24 * z)] = v;
  }
  const affine = [[2, 0, 0, -30], [0, 2, 0, -20], [0, 0, 2, -10], [0, 0, 0, 1]];
  return { dims, data, affine };
}

// Returns {closed, manifold, components, degenerate}: every undirected edge used by exactly two
// faces with opposite direction (consistent winding), single connected component.
export function topology({ positions, indices }) {
  const edges = new Map();
  let degenerate = 0;
  const nv = positions.length / 3;
  for (let f = 0; f < indices.length; f += 3) {
    const a = indices[f], b = indices[f + 1], c = indices[f + 2];
    if (a === b || b === c || a === c) { degenerate++; continue; }
    for (const [u, v] of [[a, b], [b, c], [c, a]]) {
      const k = u < v ? u * nv + v : v * nv + u;
      const e = edges.get(k) || { fwd: 0, bwd: 0 };
      if (u < v) e.fwd++; else e.bwd++;
      edges.set(k, e);
    }
  }
  let closed = true;
  for (const e of edges.values()) if (!(e.fwd === 1 && e.bwd === 1)) { closed = false; break; }
  const parent = new Int32Array(nv).map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const used = new Set();
  for (let f = 0; f < indices.length; f += 3) {
    for (let k = 0; k < 3; k++) used.add(indices[f + k]);
    parent[find(indices[f])] = find(indices[f + 1]);
    parent[find(indices[f + 1])] = find(indices[f + 2]);
  }
  const roots = new Set();
  for (const v of used) roots.add(find(v));
  return { closed, components: roots.size, degenerate, triangles: indices.length / 3 };
}

import { crc32 } from "node:zlib";
export const zlibCrc32 = (u8) => crc32(u8);
