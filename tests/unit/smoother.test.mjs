import test from "node:test";
import assert from "node:assert/strict";
import { smooth, SMOOTHER_STATUS, SMOOTH_DEFAULTS } from "../../src/smoother-adapter.js";
import { meshBrain } from "../../src/mesh.js";
import { syntheticVolume, topology } from "./helpers.mjs";

const volumeOf = ({ positions: p, indices: ix }) => {
  let v = 0;
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    v += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
  }
  return v;
};

test("adapter uses the vendored core with the Model Smoother defaults", () => {
  assert.equal(SMOOTHER_STATUS.placeholder, false);
  assert.match(SMOOTHER_STATUS.note, /v1\.0\.0/);
  assert.deepEqual(SMOOTH_DEFAULTS, { strength: 0.4, passes: 20, protect: 0.85, scale: 12, keepSize: true });
});

test("smoothing moves the surface a little, keeps it closed and keeps the volume", () => {
  const mesh = meshBrain(syntheticVolume(), [10, 3, 42]);
  const out = smooth(mesh, {});
  assert.equal(out.indices.length, mesh.indices.length);
  let moved = 0;
  for (let i = 0; i < mesh.positions.length; i++) moved = Math.max(moved, Math.abs(out.positions[i] - mesh.positions[i]));
  assert.ok(moved > 0.01, "surface did not move");
  assert.ok(moved < 3, "moved too far: " + moved);
  const t = topology(out);
  assert.ok(t.closed && t.components === 1, JSON.stringify(t));
  assert.ok(Math.abs(volumeOf(out) - volumeOf(mesh)) / volumeOf(mesh) < 0.01);
});

test("the caller's mesh is left alone", () => {
  const mesh = meshBrain(syntheticVolume(), [10, 3, 42]);
  const copy = Float32Array.from(mesh.positions);
  smooth(mesh, {});
  assert.deepEqual(Array.from(mesh.positions), Array.from(copy));
});
