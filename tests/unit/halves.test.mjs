import test from "node:test";
import assert from "node:assert/strict";
import { zlibCrc32 } from "./helpers.mjs";
import { findMidline, meshBrain, meshBrainHalf } from "../../src/mesh.js";
import { makeZip } from "../../src/zip.js";
import { syntheticVolume, topology } from "./helpers.mjs";

const volumeOf = ({ positions: p, indices: ix }) => {
  let v = 0;
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    v += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6;
  }
  return v;
};

test("midline sits between the left and right label centres", () => {
  const { mid, leftLow } = findMidline(syntheticVolume(), [3], [42]);
  assert.ok(Math.abs(mid - -6) < 3, "midline " + mid);
  assert.equal(leftLow, true); // voxel 12 is -6 mm
});

test("each half is one closed body and the halves add up to the whole within 2 percent", () => {
  const vol = syntheticVolume();
  const ids = [10, 3, 42];
  const ml = findMidline(vol, [3], [42]), mid = ml.mid;
  const whole = meshBrain(vol, ids);
  const left = meshBrainHalf(vol, ids, "left", ml);
  const right = meshBrainHalf(vol, ids, "right", ml);
  for (const [n, m] of [["left", left], ["right", right]]) {
    const t = topology(m);
    assert.ok(t.closed && t.components === 1 && t.degenerate === 0, n + " " + JSON.stringify(t));
    assert.ok(volumeOf(m) > 0, n + " outward");
  }
  // left half has smaller x than the midline, right half larger
  const maxX = (m) => { let x = -1e9; for (let i = 0; i < m.positions.length; i += 3) x = Math.max(x, m.positions[i]); return x; };
  const minX = (m) => { let x = 1e9; for (let i = 0; i < m.positions.length; i += 3) x = Math.min(x, m.positions[i]); return x; };
  assert.ok(maxX(left) < mid + 2 && minX(right) > mid - 2);
  const diff = Math.abs(volumeOf(left) + volumeOf(right) - volumeOf(whole)) / volumeOf(whole);
  assert.ok(diff < 0.02, "sum differs by " + (100 * diff).toFixed(2) + "%");
});

test("zip (store only): entries, names, sizes and checksums are right", () => {
  const a = new Uint8Array([1, 2, 3, 4, 5]), b = new TextEncoder().encode("hello");
  const zip = new Uint8Array(makeZip([{ name: "a.bin", data: a }, { name: "b.txt", data: b }]));
  const dv = new DataView(zip.buffer);
  assert.equal(dv.getUint32(0, true), 0x04034b50);
  // end of central directory
  const eocd = zip.length - 22;
  assert.equal(dv.getUint32(eocd, true), 0x06054b50);
  assert.equal(dv.getUint16(eocd + 10, true), 2);
  let p = dv.getUint32(eocd + 16, true); // central directory offset
  const names = [];
  for (let i = 0; i < 2; i++) {
    assert.equal(dv.getUint32(p, true), 0x02014b50);
    const crc = dv.getUint32(p + 16, true), size = dv.getUint32(p + 24, true);
    const nl = dv.getUint16(p + 28, true), off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(zip.subarray(p + 46, p + 46 + nl));
    names.push(name);
    const data = zip.subarray(off + 30 + nl, off + 30 + nl + size);
    assert.equal(crc, zlibCrc32(data));
    p += 46 + nl;
  }
  assert.deepEqual(names, ["a.bin", "b.txt"]);
});
