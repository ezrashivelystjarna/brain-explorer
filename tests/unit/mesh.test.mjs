import test from "node:test";
import assert from "node:assert/strict";
import { meshRegion, meshBrain, decimate } from "../../src/mesh.js";
import { syntheticVolume, topology } from "./helpers.mjs";

test("a region mesh is closed, consistently wound, in millimetres", () => {
  const vol = syntheticVolume();
  const m = meshRegion(vol, 10);
  const t = topology(m);
  assert.ok(t.closed && t.degenerate === 0 && t.components === 1, JSON.stringify(t));
  // sphere of radius ~4 voxels = 8 mm centred at voxel (12,12,12) -> (-6, 4, 14) mm
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < m.positions.length; i += 3) for (let k = 0; k < 3; k++) {
    lo[k] = Math.min(lo[k], m.positions[i + k]); hi[k] = Math.max(hi[k], m.positions[i + k]);
  }
  const c = lo.map((v, k) => (v + hi[k]) / 2);
  assert.ok(Math.abs(c[0] + 6) < 1 && Math.abs(c[1] - 4) < 1 && Math.abs(c[2] - 14) < 1, "centre " + c);
  assert.ok(hi[0] - lo[0] > 12 && hi[0] - lo[0] < 20, "diameter in mm " + (hi[0] - lo[0]));
});

test("an absent label gives an empty mesh instead of throwing", () => {
  const m = meshRegion(syntheticVolume(), 99);
  assert.equal(m.indices.length, 0);
});

test("whole-brain mesh merges labels into one closed body and ignores CSF", () => {
  const vol = syntheticVolume();
  vol.data[0] = 24; // stray CSF voxel at a corner must not matter
  const m = meshBrain(vol, [10, 3, 42]);
  const t = topology(m);
  assert.ok(t.closed && t.components === 1 && t.degenerate === 0, JSON.stringify(t));
});

test("decimate reduces to the cap and stays closed and one body", () => {
  const vol = syntheticVolume();
  const m = meshBrain(vol, [10, 3, 42]);
  const before = m.indices.length / 3;
  const cap = Math.floor(before * 0.8);
  const d = decimate(m, cap);
  const t = topology(d);
  assert.ok(t.triangles <= cap, `${t.triangles} <= ${cap}`);
  assert.ok(t.closed && t.components === 1 && t.degenerate === 0, JSON.stringify(t));
});

test("decimate is a no-op under the cap", () => {
  const m = meshBrain(syntheticVolume(), [10, 3, 42]);
  const d = decimate(m, 1e9);
  assert.equal(d.indices.length, m.indices.length);
});
