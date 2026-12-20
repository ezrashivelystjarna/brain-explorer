import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";

const root = new URL("../../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");
const CORE = "C:/dev/GitHub/smoothing-core";
const git = (...a) => execFileSync("git", ["-C", CORE, ...a], { encoding: "utf8", windowsHide: true, maxBuffer: 1 << 26 });

test("smoothing core is vendored from a tag and records it", () => {
  const v = read("vendor/smoothing-core/VERSION");
  const tag = v.match(/^smoothing-core (v\d+\.\d+\.\d+)$/m)?.[1];
  assert.ok(tag, v);
  assert.match(v, /commit [0-9a-f]{40}/);
  assert.match(read("vendor/smoothing-core/index.js"), new RegExp(`VERSION = '${tag.slice(1).replace(/\./g, "\\.")}'`));
  if (existsSync(CORE + "/.git")) {
    assert.equal(read("vendor/smoothing-core/index.js").replace(/\r/g, ""), git("show", `${tag}:src/index.js`).replace(/\r/g, ""), "vendored copy differs from the tag");
    assert.equal(v.match(/commit ([0-9a-f]{40})/)[1], git("rev-list", "-n", "1", tag).trim());
  }
});
