// Region and whole-brain meshes from a label volume, in millimetres.
// Adapted from disc-to-brain/page/src/mesh.js (Phase 0, Apache-2.0): same recipe as
// Proteus scripts/brain_parts.py (fill holes, keep the largest piece, light blur of sigma 0.5
// voxel, surface at 0.5) with marching tetrahedra, which is always closed and manifold.
// Added here: per-region meshes (meshRegion), label volumes and a manifold-preserving decimator.

const PAD = 3;

// Mask over the bounding box of the wanted labels, padded with empty voxels.
export function buildMask(vol, wanted) {
  const [nx, ny, nz] = vol.dims;
  const lo = [nx, ny, nz], hi = [-1, -1, -1];
  const d = vol.data;
  let i = 0;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) {
    if (wanted[d[i]]) {
      if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x;
      if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y;
      if (z < lo[2]) lo[2] = z; if (z > hi[2]) hi[2] = z;
    }
  }
  if (hi[0] < 0) throw new Error("No brain labels found in this file.");
  const dims = [hi[0] - lo[0] + 1 + 2 * PAD, hi[1] - lo[1] + 1 + 2 * PAD, hi[2] - lo[2] + 1 + 2 * PAD];
  const mask = new Uint8Array(dims[0] * dims[1] * dims[2]);
  const origin = [lo[0] - PAD, lo[1] - PAD, lo[2] - PAD];
  for (let z = lo[2]; z <= hi[2]; z++) for (let y = lo[1]; y <= hi[1]; y++) for (let x = lo[0]; x <= hi[0]; x++) {
    if (wanted[d[x + nx * (y + ny * z)]]) {
      mask[(x - origin[0]) + dims[0] * ((y - origin[1]) + dims[1] * (z - origin[2]))] = 1;
    }
  }
  return { mask, dims, origin };
}

const NB = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

// Flood the outside from the corner (the box is padded, so the corner is outside); whatever is
// not reached and not already set is a hole and becomes set.
export function fillHoles(mask, dims) {
  const [X, Y, Z] = dims;
  const seen = new Uint8Array(mask.length);
  const q = new Int32Array(mask.length);
  let h = 0, t = 0;
  seen[0] = 1; q[t++] = 0;
  while (h < t) {
    const p = q[h++];
    const x = p % X, y = ((p / X) | 0) % Y, z = (p / (X * Y)) | 0;
    for (const [a, b, c] of NB) {
      const xx = x + a, yy = y + b, zz = z + c;
      if (xx < 0 || yy < 0 || zz < 0 || xx >= X || yy >= Y || zz >= Z) continue;
      const k = xx + X * (yy + Y * zz);
      if (!seen[k] && !mask[k]) { seen[k] = 1; q[t++] = k; }
    }
  }
  for (let i = 0; i < mask.length; i++) mask[i] = seen[i] ? 0 : 1;
}

// Keep the biggest 6-connected piece.
export function largestComponent(mask, dims) {
  const [X, Y, Z] = dims;
  const comp = new Int32Array(mask.length);
  const q = new Int32Array(mask.length);
  let best = 0, bestSize = 0, id = 0;
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || comp[s]) continue;
    id++;
    let h = 0, t = 0;
    comp[s] = id; q[t++] = s;
    while (h < t) {
      const p = q[h++];
      const x = p % X, y = ((p / X) | 0) % Y, z = (p / (X * Y)) | 0;
      for (const [a, b, c] of NB) {
        const xx = x + a, yy = y + b, zz = z + c;
        if (xx < 0 || yy < 0 || zz < 0 || xx >= X || yy >= Y || zz >= Z) continue;
        const k = xx + X * (yy + Y * zz);
        if (mask[k] && !comp[k]) { comp[k] = id; q[t++] = k; }
      }
    }
    if (t > bestSize) { bestSize = t; best = id; }
  }
  for (let i = 0; i < mask.length; i++) mask[i] = comp[i] === best ? 1 : 0;
  return bestSize;
}

function kernel(sigma) {
  const r = Math.ceil(4 * sigma);
  const k = new Float32Array(2 * r + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * sigma * sigma)); s += k[i + r]; }
  for (let i = 0; i < k.length; i++) k[i] /= s;
  return k;
}

// Separable gaussian blur; values outside the box count as 0.
export function blur(mask, dims, sigma) {
  const [X, Y, Z] = dims;
  const k = kernel(sigma), r = (k.length - 1) / 2;
  let src = Float32Array.from(mask);
  let dst = new Float32Array(src.length);
  const strides = [1, X, X * Y];
  for (let axis = 0; axis < 3; axis++) {
    const n = dims[axis], st = strides[axis];
    for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
      const c = [x, y, z][axis];
      const p = x + X * (y + Y * z);
      let acc = 0;
      for (let j = -r; j <= r; j++) {
        const cc = c + j;
        if (cc < 0 || cc >= n) continue;
        acc += k[j + r] * src[p + j * st];
      }
      dst[p] = acc;
    }
    [src, dst] = [dst, src];
  }
  return src;
}

const CORNERS = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
// Six tetrahedra per cube, all sharing the 0-7 diagonal. Every cube is cut the same way, so
// neighbouring cubes agree on their shared faces and the surface has no gaps or non-manifold edges.
const TETS = [[0, 1, 3, 7], [0, 1, 5, 7], [0, 2, 3, 7], [0, 2, 6, 7], [0, 4, 5, 7], [0, 4, 6, 7]];

// Marching tetrahedra at level `iso`: always closed and manifold on a padded field. Returns
// positions in field-index coordinates and triangle indices (outward-facing).
export function marchingTets(f, dims, iso) {
  const [X, Y, Z] = dims;
  const N = X * Y * Z;
  const edgeVertex = new Map();
  const pos = [];
  const idx = [];
  const cornerIdx = new Int32Array(8);
  const vals = new Float32Array(8);
  const cp = [0, 0, 0];

  const vertexOn = (ca, cb) => {
    let ga = cornerIdx[ca], gb = cornerIdx[cb];
    let la = ca, lb = cb;
    if (ga > gb) { [ga, gb] = [gb, ga]; [la, lb] = [lb, la]; }
    const key = ga * N + gb;
    let v = edgeVertex.get(key);
    if (v === undefined) {
      const va = vals[la], vb = vals[lb];
      const t = (iso - va) / (vb - va);
      v = pos.length / 3;
      pos.push(
        cp[0] + CORNERS[la][0] + t * (CORNERS[lb][0] - CORNERS[la][0]),
        cp[1] + CORNERS[la][1] + t * (CORNERS[lb][1] - CORNERS[la][1]),
        cp[2] + CORNERS[la][2] + t * (CORNERS[lb][2] - CORNERS[la][2]));
      edgeVertex.set(key, v);
    }
    return v;
  };
  const corner = (c) => CORNERS[c];
  // Emit triangle (a,b,c) facing away from the inside reference point (rx,ry,rz).
  const emit = (a, b, c, rx, ry, rz) => {
    const ax = pos[3 * a], ay = pos[3 * a + 1], az = pos[3 * a + 2];
    const ux = pos[3 * b] - ax, uy = pos[3 * b + 1] - ay, uz = pos[3 * b + 2] - az;
    const vx = pos[3 * c] - ax, vy = pos[3 * c + 1] - ay, vz = pos[3 * c + 2] - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * (ax - rx) + ny * (ay - ry) + nz * (az - rz) >= 0) idx.push(a, b, c); else idx.push(a, c, b);
  };

  for (let z = 0; z < Z - 1; z++) for (let y = 0; y < Y - 1; y++) for (let x = 0; x < X - 1; x++) {
    let any = 0, all = 1;
    for (let c = 0; c < 8; c++) {
      const g = (x + CORNERS[c][0]) + X * ((y + CORNERS[c][1]) + Y * (z + CORNERS[c][2]));
      cornerIdx[c] = g;
      const v = f[g];
      vals[c] = v;
      if (v >= iso) any = 1; else all = 0;
    }
    if (!any || all) continue;
    cp[0] = x; cp[1] = y; cp[2] = z;
    for (const tet of TETS) {
      const inside = [], outside = [];
      for (const c of tet) (vals[c] >= iso ? inside : outside).push(c);
      if (inside.length === 0 || outside.length === 0) continue;
      const rc = inside.map((c) => corner(c));
      const rx = cp[0] + rc.reduce((s, q) => s + q[0], 0) / rc.length;
      const ry = cp[1] + rc.reduce((s, q) => s + q[1], 0) / rc.length;
      const rz = cp[2] + rc.reduce((s, q) => s + q[2], 0) / rc.length;
      if (inside.length === 1) {
        const [i] = inside;
        emit(vertexOn(i, outside[0]), vertexOn(i, outside[1]), vertexOn(i, outside[2]), rx, ry, rz);
      } else if (outside.length === 1) {
        const [o] = outside;
        emit(vertexOn(inside[0], o), vertexOn(inside[1], o), vertexOn(inside[2], o), rx, ry, rz);
      } else {
        const [a, b] = inside, [c, d] = outside;
        const ac = vertexOn(a, c), ad = vertexOn(a, d), bd = vertexOn(b, d), bc = vertexOn(b, c);
        emit(ac, ad, bd, rx, ry, rz);
        emit(ac, bd, bc, rx, ry, rz);
      }
    }
  }
  return { positions: Float32Array.from(pos), indices: Uint32Array.from(idx) };
}

function det3(a) {
  return a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1])
       - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0])
       + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
}

// Field-index coordinates -> millimetres through the voxel-to-mm affine. A mirrored affine
// (negative determinant) reverses triangle winding; put it back.
function toMm({ positions, indices }, origin, A) {
  const out = new Float32Array(positions.length);
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i] + origin[0], y = positions[i + 1] + origin[1], z = positions[i + 2] + origin[2];
    out[i] = A[0][0] * x + A[0][1] * y + A[0][2] * z + A[0][3];
    out[i + 1] = A[1][0] * x + A[1][1] * y + A[1][2] * z + A[1][3];
    out[i + 2] = A[2][0] * x + A[2][1] * y + A[2][2] * z + A[2][3];
  }
  if (det3(A) < 0) {
    for (let i = 0; i < indices.length; i += 3) { const t = indices[i + 1]; indices[i + 1] = indices[i + 2]; indices[i + 2] = t; }
  }
  return { positions: out, indices };
}

const EMPTY = () => ({ positions: new Float32Array(0), indices: new Uint32Array(0) });

// One label as its own surface (holes kept, every piece kept: this is for looking, not printing).
export function meshRegion(vol, id) {
  const wanted = new Uint8Array(65536);
  wanted[id] = 1;
  let built;
  try { built = buildMask(vol, wanted); } catch { return EMPTY(); }
  const field = blur(built.mask, built.dims, 0.5);
  return toMm(marchingTets(field, built.dims, 0.5), built.origin, vol.affine);
}

// All the listed labels as one solid: fill holes, keep the biggest piece. Millimetre geometry.
export function meshBrain(vol, meshLabelIds) {
  const wanted = new Uint8Array(65536);
  for (const id of meshLabelIds) wanted[id] = 1;
  const { mask, dims, origin } = buildMask(vol, wanted);
  fillHoles(mask, dims);
  largestComponent(mask, dims);
  const field = blur(mask, dims, 0.5);
  return toMm(marchingTets(field, dims, 0.5), origin, vol.affine);
}

// x (in mm) of a voxel through the affine.
const xMm = (A, i, j, k) => A[0][0] * i + A[0][1] * j + A[0][2] * k + A[0][3];

// Midline in mm along x ({ mid, leftLow }: leftLow is true when the left side has the smaller x): halfway between the average x of the left-hemisphere labels and the
// average x of the right-hemisphere labels.
export function findMidline(vol, leftIds, rightIds) {
  const [nx, ny, nz] = vol.dims, A = vol.affine, d = vol.data;
  const L = new Uint8Array(65536), R = new Uint8Array(65536);
  for (const id of leftIds) L[id] = 1;
  for (const id of rightIds) R[id] = 1;
  let sl = 0, nl = 0, sr = 0, nr = 0, i = 0;
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) {
    const v = d[i];
    if (L[v]) { sl += xMm(A, x, y, z); nl++; } else if (R[v]) { sr += xMm(A, x, y, z); nr++; }
  }
  if (!nl || !nr) throw new Error("Could not find both hemispheres in this file.");
  return { mid: (sl / nl + sr / nr) / 2, leftLow: sl / nl < sr / nr };
}

// One side of the brain as its own closed solid, cut flat at x = midX (mm).
export function meshBrainHalf(vol, meshLabelIds, side, { mid: midX, leftLow }) {
  const wanted = new Uint8Array(65536);
  for (const id of meshLabelIds) wanted[id] = 1;
  const { mask, dims, origin } = buildMask(vol, wanted);
  const A = vol.affine;
  let p = 0;
  for (let z = 0; z < dims[2]; z++) for (let y = 0; y < dims[1]; y++) for (let x = 0; x < dims[0]; x++, p++) {
    if (!mask[p]) continue;
    const left = (xMm(A, x + origin[0], y + origin[1], z + origin[2]) < midX) === leftLow;
    if ((side === "left") !== left) mask[p] = 0;
  }
  fillHoles(mask, dims);
  largestComponent(mask, dims);
  const field = blur(mask, dims, 0.5);
  return toMm(marchingTets(field, dims, 0.5), origin, A);
}

// Volume in mm3 per label (used only by the optional, off-by-default volumes switch).
export function labelVolumes(vol) {
  const vv = Math.abs(det3(vol.affine));
  const counts = new Map();
  const d = vol.data;
  for (let i = 0; i < d.length; i++) { const v = d[i]; if (v) counts.set(v, (counts.get(v) || 0) + 1); }
  const out = {};
  for (const [id, n] of counts) out[id] = n * vv;
  return out;
}

// Indices sorted by el[] ascending. el holds non-negative floats, whose bit patterns sort like
// the numbers, so a three-pass radix sort on those bits is exact and much faster than a comparator.
function sortByLength(items, el) {
  const n = items.length;
  const keys = new Uint32Array(new Float32Array(Array.from(items, (i) => el[i])).buffer);
  let a = items, b = new Uint32Array(n), ka = keys, kb = new Uint32Array(n);
  for (const shift of [0, 11, 22]) {
    const count = new Uint32Array(2049);
    for (let i = 0; i < n; i++) count[((ka[i] >>> shift) & 2047) + 1]++;
    for (let i = 0; i < 2048; i++) count[i + 1] += count[i];
    for (let i = 0; i < n; i++) { const d = count[(ka[i] >>> shift) & 2047]++; b[d] = a[i]; kb[d] = ka[i]; }
    [a, b] = [b, a]; [ka, kb] = [kb, ka];
  }
  return a;
}

// Triangle-count cap that keeps the surface closed and in one piece. Rounds of independent
// shortest-edge collapses; a collapse is allowed only when it passes the link condition (the two
// ends share exactly the two opposite corners) and flips no neighbouring triangle.
export function decimate(geo, maxTris) {
  const pos = Float32Array.from(geo.positions);
  let idx = Uint32Array.from(geo.indices);
  if (idx.length / 3 <= maxTris) return { positions: pos, indices: idx };
  const nv = pos.length / 3;
  const P = (w) => [pos[3 * w], pos[3 * w + 1], pos[3 * w + 2]];
  const cross = (t) => {
    const a = [t[1][0] - t[0][0], t[1][1] - t[0][1], t[1][2] - t[0][2]], b = [t[2][0] - t[0][0], t[2][1] - t[0][1], t[2][2] - t[0][2]];
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  };
  for (let round = 0; round < 80 && idx.length / 3 > maxTris; round++) {
    const F = idx.length / 3;
    const need = F - maxTris;
    const off = new Uint32Array(nv + 1);
    for (let i = 0; i < idx.length; i++) off[idx[i] + 1]++;
    for (let i = 0; i < nv; i++) off[i + 1] += off[i];
    const fill = off.slice(0, nv);
    const vf = new Uint32Array(idx.length);
    for (let f = 0; f < F; f++) for (let k = 0; k < 3; k++) vf[fill[idx[3 * f + k]]++] = f;
    // each undirected edge once: from the face whose directed edge runs low -> high
    const eu = new Uint32Array(F * 3), ev = new Uint32Array(F * 3), el = new Float32Array(F * 3);
    let ne = 0;
    for (let f = 0; f < F; f++) for (let k = 0; k < 3; k++) {
      const u = idx[3 * f + k], v = idx[3 * f + (k + 1) % 3];
      if (u < v) {
        const dx = pos[3 * u] - pos[3 * v], dy = pos[3 * u + 1] - pos[3 * v + 1], dz = pos[3 * u + 2] - pos[3 * v + 2];
        eu[ne] = u; ev[ne] = v; el[ne] = dx * dx + dy * dy + dz * dz; ne++;
      }
    }
    // only the shortest edges are candidates (locking lets roughly one in four through)
    const want = Math.min(ne, Math.max(1000, 8 * need));
    const thr = want >= ne ? Infinity : Float32Array.from(el.subarray(0, ne)).sort()[want];
    const cand = [];
    for (let e = 0; e < ne; e++) if (el[e] <= thr) cand.push(e);
    const order = sortByLength(Uint32Array.from(cand), el);
    const locked = new Uint8Array(nv);
    const map = new Uint32Array(nv).map((_, i) => i);
    let removed = 0;
    const nbrs = (u) => {
      const s = new Set();
      for (let p = off[u]; p < off[u + 1]; p++) { const f = vf[p]; for (let k = 0; k < 3; k++) s.add(idx[3 * f + k]); }
      s.delete(u);
      return s;
    };
    for (const e of order) {
      if (removed >= need) break;
      const u = eu[e], v = ev[e];
      if (locked[u] || locked[v]) continue;
      const nu = nbrs(u), nw = nbrs(v);
      let common = 0;
      for (const w of nu) if (nw.has(w)) common++;
      if (common !== 2) continue;
      const mid = [(pos[3 * u] + pos[3 * v]) / 2, (pos[3 * u + 1] + pos[3 * v + 1]) / 2, (pos[3 * u + 2] + pos[3 * v + 2]) / 2];
      let ok = true;
      for (const [end, other] of [[u, v], [v, u]]) {
        for (let p = off[end]; p < off[end + 1] && ok; p++) {
          const f = vf[p];
          const a = idx[3 * f], b = idx[3 * f + 1], c = idx[3 * f + 2];
          if (a === other || b === other || c === other) continue;
          const before = [P(a), P(b), P(c)];
          const after = [a, b, c].map((w, k) => (w === end ? mid : before[k]));
          const n1 = cross(before), n2 = cross(after);
          const l1 = Math.hypot(...n1), l2 = Math.hypot(...n2);
          if (l1 > 0 && (l2 === 0 || (n1[0] * n2[0] + n1[1] * n2[1] + n1[2] * n2[2]) / (l1 * l2) < 0.25)) ok = false;
        }
        if (!ok) break;
      }
      if (!ok) continue;
      pos[3 * v] = mid[0]; pos[3 * v + 1] = mid[1]; pos[3 * v + 2] = mid[2];
      map[u] = v;
      locked[u] = 1; locked[v] = 1;
      for (const w of nu) locked[w] = 1;
      for (const w of nw) locked[w] = 1;
      removed += 2;
    }
    if (removed === 0) break;
    const next = [];
    for (let f = 0; f < F; f++) {
      const a = map[idx[3 * f]], b = map[idx[3 * f + 1]], c = map[idx[3 * f + 2]];
      if (a !== b && b !== c && a !== c) next.push(a, b, c);
    }
    idx = Uint32Array.from(next);
  }
  const remap = new Int32Array(nv).fill(-1);
  let n = 0;
  for (let i = 0; i < idx.length; i++) if (remap[idx[i]] < 0) remap[idx[i]] = n++;
  const outPos = new Float32Array(3 * n);
  for (let v = 0; v < nv; v++) if (remap[v] >= 0) { outPos[3 * remap[v]] = pos[3 * v]; outPos[3 * remap[v] + 1] = pos[3 * v + 1]; outPos[3 * remap[v] + 2] = pos[3 * v + 2]; }
  for (let i = 0; i < idx.length; i++) idx[i] = remap[idx[i]];
  return { positions: outPos, indices: idx };
}
