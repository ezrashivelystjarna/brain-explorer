// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 The Model Smoother authors
// smoothing-core: curvature-protected, volume-keeping mesh smoothing. No dependencies, no DOM.
// Positions are flat Float32Array [x0,y0,z0,x1,...]; faces are flat Uint32Array of vertex indices.
// Functions never change the arrays you pass in; they return new ones.

export const VERSION = '1.0.0';
export const STL_HEADER = 'model-smoother export';

export function createMesh(verts, faces) {
  const nV = verts.length / 3, nF = faces.length / 3;
  const deg = new Uint32Array(nV);
  for (let i = 0; i < nF * 3; i++) deg[faces[i]] += 2;
  const adjStart = new Uint32Array(nV + 1);
  for (let i = 0; i < nV; i++) adjStart[i + 1] = adjStart[i] + deg[i];
  const adj = new Uint32Array(adjStart[nV]);
  const fill = adjStart.slice(0, nV);
  for (let f = 0; f < nF; f++) {
    const a = faces[3*f], b = faces[3*f+1], c = faces[3*f+2];
    adj[fill[a]++] = b; adj[fill[a]++] = c;
    adj[fill[b]++] = a; adj[fill[b]++] = c;
    adj[fill[c]++] = a; adj[fill[c]++] = b;
  }
  return { nV, nF, faces, adjStart, adj };
}

// True when every edge is shared by exactly two triangles, once in each direction.
export function isWatertight(faces) {
  const edges = new Map();
  for (let f = 0; f < faces.length; f += 3) {
    for (let k = 0; k < 3; k++) {
      const a = faces[f + k], b = faces[f + (k + 1) % 3];
      const key = a < b ? a * 4294967296 + b : b * 4294967296 + a, dir = a < b ? 1 : -1;
      const e = edges.get(key);
      if (!e) edges.set(key, { n: 1, sum: dir });
      else { e.n++; e.sum += dir; }
    }
  }
  for (const e of edges.values()) if (e.n !== 2 || e.sum !== 0) return false;
  return true;
}

export function vertexNormals(mesh, p, out) {
  const { nV, nF, faces } = mesh;
  out.fill(0);
  for (let f = 0; f < nF; f++) {
    const a = 3*faces[3*f], b = 3*faces[3*f+1], c = 3*faces[3*f+2];
    const ux = p[b]-p[a], uy = p[b+1]-p[a+1], uz = p[b+2]-p[a+2];
    const vx = p[c]-p[a], vy = p[c+1]-p[a+1], vz = p[c+2]-p[a+2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx;
    out[a]+=nx; out[a+1]+=ny; out[a+2]+=nz; out[b]+=nx; out[b+1]+=ny; out[b+2]+=nz; out[c]+=nx; out[c+1]+=ny; out[c+2]+=nz;
  }
  for (let i = 0; i < nV; i++) {
    const l = Math.hypot(out[3*i], out[3*i+1], out[3*i+2]) || 1;
    out[3*i] /= l; out[3*i+1] /= l; out[3*i+2] /= l;
  }
}

// Signed bend at each vertex, averaged over a neighbourhood: below zero = a top (sticks out), above = a groove.
export function regionMap(mesh, p, rounds) {
  const { nV, adjStart, adj } = mesh;
  const n = new Float32Array(nV * 3); vertexNormals(mesh, p, n);
  let h = new Float32Array(nV), t = new Float32Array(nV);
  for (let i = 0; i < nV; i++) {
    let cx = 0, cy = 0, cz = 0; const s = adjStart[i], e = adjStart[i+1], k = e - s;
    for (let j = s; j < e; j++) { const q = 3*adj[j]; cx += p[q]; cy += p[q+1]; cz += p[q+2]; }
    h[i] = (cx/k - p[3*i]) * n[3*i] + (cy/k - p[3*i+1]) * n[3*i+1] + (cz/k - p[3*i+2]) * n[3*i+2];
  }
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < nV; i++) {
      let sum = h[i]; const s = adjStart[i], e = adjStart[i+1];
      for (let j = s; j < e; j++) sum += h[adj[j]];
      t[i] = sum / (e - s + 1);
    }
    [h, t] = [t, h];
  }
  let sd = 0; for (let i = 0; i < nV; i++) sd += h[i]*h[i]; sd = Math.sqrt(sd / nV) || 1;
  return { h, sd };
}

// Per-vertex smoothing weight: 1 on tops, down to 1 - protect in grooves.
export function weights(mesh, map, protect) {
  const w = new Float32Array(mesh.nV);
  for (let i = 0; i < mesh.nV; i++) {
    const x = Math.max(-1, Math.min(1, map.h[i] / map.sd));   // -1 top ... +1 groove
    const groove = (x + 1) / 2;
    const g = groove * groove * (3 - 2 * groove);              // soft edge between the two
    w[i] = 1 - protect * g;
  }
  return w;
}

export function pass(mesh, p, w, lambda) {
  const { nV, adjStart, adj } = mesh;
  const out = new Float32Array(p.length);
  for (let i = 0; i < nV; i++) {
    let cx = 0, cy = 0, cz = 0; const s = adjStart[i], e = adjStart[i+1], k = e - s;
    for (let j = s; j < e; j++) { const q = 3*adj[j]; cx += p[q]; cy += p[q+1]; cz += p[q+2]; }
    const f = lambda * w[i];
    out[3*i]   = p[3*i]   + f * (cx/k - p[3*i]);
    out[3*i+1] = p[3*i+1] + f * (cy/k - p[3*i+1]);
    out[3*i+2] = p[3*i+2] + f * (cz/k - p[3*i+2]);
  }
  return out;
}

export function volumeArea(mesh, p) {
  const { nF, faces } = mesh;
  let v = 0, a = 0;
  for (let f = 0; f < nF; f++) {
    const i = 3*faces[3*f], j = 3*faces[3*f+1], k = 3*faces[3*f+2];
    const ax = p[i], ay = p[i+1], az = p[i+2], bx = p[j], by = p[j+1], bz = p[j+2], cx = p[k], cy = p[k+1], cz = p[k+2];
    v += (ax*(by*cz-bz*cy) - ay*(bx*cz-bz*cx) + az*(bx*cy-by*cx)) / 6;
    const ux = bx-ax, uy = by-ay, uz = bz-az, wx = cx-ax, wy = cy-ay, wz = cz-az;
    a += Math.hypot(uy*wz-uz*wy, uz*wx-ux*wz, ux*wy-uy*wx) / 2;
  }
  return { v, a };
}

// Smoothing shrinks the tops a little; push the surface out evenly until the volume matches again.
// With `where` (weights 0..1), only those vertices are pushed, so a painted patch keeps its size
// without moving the rest of the model. Changes p in place.
export function restoreVolume(mesh, p, v0, where) {
  const { nV } = mesh;
  const n = new Float32Array(nV * 3);
  let share = 1;
  if (where) { let s = 0; for (let i = 0; i < nV; i++) s += where[i]; share = s / nV; if (share === 0) return; }
  for (let r = 0; r < 4; r++) {
    const { v, a } = volumeArea(mesh, p);
    const d = (Math.abs(v0) - Math.abs(v)) / (a * share);
    if (Math.abs(d) < 1e-4) break;
    vertexNormals(mesh, p, n);
    const s = Math.sign(v) || 1;                 // outward, whichever way the triangles wind
    for (let i = 0; i < nV; i++) {
      const k = s * d * (where ? where[i] : 1);
      p[3*i] += k * n[3*i]; p[3*i+1] += k * n[3*i+1]; p[3*i+2] += k * n[3*i+2];
    }
  }
}

// Generator: yields { pass, passes, p } after each pass so a page can redraw between them;
// the return value is the final position array.
// opts: strength, passes, protect (0..1), scale, keepSize, paint (0..1 per vertex), protectPaint (0..1), onlyPaint
export function* smoothSteps(mesh, p0, opts) {
  const { strength, passes, protect, scale, keepSize } = opts;
  const paint = opts.paint || null;
  const map = regionMap(mesh, p0, scale);
  const w = weights(mesh, map, protect);
  let only = false;
  if (paint) {
    const wp = weights(mesh, map, opts.protectPaint ?? protect);
    only = !!opts.onlyPaint;
    for (let i = 0; i < mesh.nV; i++) w[i] = (only ? 0 : (1 - paint[i]) * w[i]) + paint[i] * wp[i];
  }
  const v0 = volumeArea(mesh, p0).v;
  let p = p0;
  for (let i = 0; i < passes; i++) {
    p = pass(mesh, p, w, strength);
    yield { pass: i + 1, passes, p };
  }
  if (passes === 0) p = new Float32Array(p0);
  if (keepSize) restoreVolume(mesh, p, v0, only ? paint : null);
  return p;
}

export function smooth(mesh, p0, opts) {
  const it = smoothSteps(mesh, p0, opts);
  let r; while (!(r = it.next()).done);
  return r.value;
}

// Shave: fit a plane to the soft rim of the painted patch (the surface around the bump), then push every
// painted point that sits above that plane down onto it, weighted by the paint. Returns { pos, moved } or null
// when there is no rim to fit (nothing painted).
export function shave(mesh, pos, mask) {
  const { nV } = mesh;
  const p = new Float32Array(pos);
  const nrm = new Float32Array(nV * 3);
  vertexNormals(mesh, p, nrm);
  let cx = 0, cy = 0, cz = 0, cw = 0, nx = 0, ny = 0, nz = 0;
  for (let i = 0; i < nV; i++) {
    const m = mask[i]; if (m <= 0) continue;
    nx += m * nrm[3*i]; ny += m * nrm[3*i+1]; nz += m * nrm[3*i+2];
    if (m < 0.5) { cx += p[3*i]; cy += p[3*i+1]; cz += p[3*i+2]; cw++; }   // outer half of the brush
  }
  if (!cw) return null;
  const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl; cx /= cw; cy /= cw; cz /= cw;
  let moved = 0;
  for (let i = 0; i < nV; i++) {
    const m = mask[i]; if (m <= 0) continue;
    const h = (p[3*i]-cx)*nx + (p[3*i+1]-cy)*ny + (p[3*i+2]-cz)*nz;
    if (h <= 0) continue;
    const k = h * Math.min(1, m * 2);
    p[3*i] -= k*nx; p[3*i+1] -= k*ny; p[3*i+2] -= k*nz; moved++;
  }
  // a couple of gentle smoothing passes over the paint only, so the cut isn't a hard facet
  const w = new Float32Array(nV);
  for (let i = 0; i < nV; i++) w[i] = mask[i];
  let q = p; for (let i = 0; i < 2; i++) q = pass(mesh, q, w, 0.5);
  return { pos: q, moved };
}

// Binary STL, millimetres as given. The 80-byte header is fixed text; the source file name never goes in.
export function encodeStl(faces, pos) {
  const nF = faces.length / 3;
  const buf = new ArrayBuffer(84 + nF * 50), dv = new DataView(buf);
  new Uint8Array(buf, 0, STL_HEADER.length).set(new TextEncoder().encode(STL_HEADER));
  dv.setUint32(80, nF, true);
  let o = 84;
  for (let f = 0; f < nF; f++) {
    const a = 3*faces[3*f], b = 3*faces[3*f+1], c = 3*faces[3*f+2];
    const ux = pos[b]-pos[a], uy = pos[b+1]-pos[a+1], uz = pos[b+2]-pos[a+2];
    const vx = pos[c]-pos[a], vy = pos[c+1]-pos[a+1], vz = pos[c+2]-pos[a+2];
    const nx = uy*vz-uz*vy, ny = uz*vx-ux*vz, nz = ux*vy-uy*vx, l = Math.hypot(nx, ny, nz) || 1;
    for (const v of [nx/l, ny/l, nz/l]) { dv.setFloat32(o, v, true); o += 4; }
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) { dv.setFloat32(o, pos[q+k], true); o += 4; }
    o += 2;
  }
  return buf;
}
