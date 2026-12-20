import test from "node:test";
import assert from "node:assert/strict";
import { parseNifti } from "../../src/nifti.js";
import { loadFixtureBuffer } from "./helpers.mjs";

test("parses the Phase 0 public-scan labels: dims, affine, label set", () => {
  const vol = parseNifti(loadFixtureBuffer());
  assert.equal(vol.dims.length, 3);
  assert.ok(vol.dims.every((d) => d > 50));
  assert.equal(vol.affine.length, 4);
  const seen = new Set(vol.data);
  assert.ok(seen.has(24), "CSF label present in input");
  assert.ok(seen.has(0));
  assert.equal(seen.size, 33, "33 distinct values (32 structures plus background)");
});

test("rejects a non-NIfTI file with a plain message", () => {
  assert.throws(() => parseNifti(new ArrayBuffer(400)), /Not a NIfTI/);
});
