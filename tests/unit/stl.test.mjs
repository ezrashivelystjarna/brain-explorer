import test from "node:test";
import assert from "node:assert/strict";
import { toBinaryStl, STL_FILE_NAME } from "../../src/stl.js";

test("binary STL: fixed generic header, triangle count, size, fixed name", () => {
  const positions = Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const buf = toBinaryStl(positions, Uint32Array.from([0, 1, 2]));
  assert.equal(buf.byteLength, 84 + 50);
  const dv = new DataView(buf);
  assert.equal(dv.getUint32(80, true), 1);
  const header = new TextDecoder().decode(new Uint8Array(buf, 0, 80)).replace(/\0+$/, "");
  assert.equal(header, "brain-explorer print-ready brain. For education and display only.");
  assert.equal(dv.getFloat32(84 + 8, true), 1); // normal z of a CCW triangle in the xy plane
  assert.equal(STL_FILE_NAME, "brain-print.stl");
});
