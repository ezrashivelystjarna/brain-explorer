import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildRegionTable, TOGGLE_GROUPS } from "../../src/regions.js";

const labels = JSON.parse(readFileSync(new URL("../../labels.json", import.meta.url), "utf8"));
const regions = JSON.parse(readFileSync(new URL("../../regions.json", import.meta.url), "utf8"));
const BANNED = /lesion|abnormal|atrophy|normal range|percentile/i;

test("every meshed label has a plain-English name, one-line description and a cited source", () => {
  const table = buildRegionTable(labels, regions);
  const meshed = labels.labels.filter((l) => l.mesh);
  assert.equal(meshed.length, 31);
  for (const l of meshed) {
    const r = table.get(l.id);
    assert.ok(r, "label " + l.id + " missing");
    assert.ok(r.name.length > 3 && r.description.length > 20 && r.description.length <= 180, l.id + " description length");
    assert.ok(!r.description.includes("\n"));
    assert.match(r.source.url, /^https:\/\//);
    assert.ok(r.source.title && r.source.publisher, l.id + " source title/publisher");
    assert.ok(TOGGLE_GROUPS.some((g) => g.key === r.toggle), l.id + " toggle " + r.toggle);
  }
});

test("CSF (24) and background (0) are not in the table", () => {
  const table = buildRegionTable(labels, regions);
  assert.equal(table.has(24), false);
  assert.equal(table.has(0), false);
});

test("left and right get their side in the name", () => {
  const t = buildRegionTable(labels, regions);
  assert.equal(t.get(17).name, "Left hippocampus");
  assert.equal(t.get(53).name, "Right hippocampus");
  assert.equal(t.get(16).name, "Brainstem");
});

test("no banned words in regions.json or labels.json", () => {
  assert.doesNotMatch(JSON.stringify(regions), BANNED);
  assert.doesNotMatch(JSON.stringify(labels), BANNED);
});

test("the tool refuses to describe a label that regions.json forgot", () => {
  const broken = { ...regions, structures: regions.structures.slice(1) };
  assert.throws(() => buildRegionTable(labels, broken), /no description/i);
});
