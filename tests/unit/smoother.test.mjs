import test from "node:test";
import assert from "node:assert/strict";
import { smooth, SMOOTHER_STATUS } from "../../src/smoother-adapter.js";

test("adapter keeps the smooth(mesh, options) -> mesh contract", () => {
  const mesh = { positions: Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]), indices: Uint32Array.from([0, 1, 2]) };
  const out = smooth(mesh, {});
  assert.deepEqual(Array.from(out.positions), Array.from(mesh.positions));
  assert.deepEqual(Array.from(out.indices), Array.from(mesh.indices));
});

test("adapter says plainly that it is a temporary stand-in", () => {
  assert.equal(SMOOTHER_STATUS.placeholder, true);
  assert.match(SMOOTHER_STATUS.note, /model-smoother/);
});
