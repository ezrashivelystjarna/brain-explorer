import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");
const DISCLAIMER = "For education and display only. Not a medical device. Not for diagnosis or treatment.";
const BANNED = /lesion|abnormal|atrophy|normal range|percentile/i;

// every text a visitor can read: the page, its data files, the README and legal notes
const SHIPPED = ["index.html", "README.md", "regions.json", "labels.json", "config.json", "LEGAL.md", "CHANGELOG.md", "NOTICE", "styles.css"];
const sourcesWithText = ["src/main.js", "src/regions.js", "src/worker.js"];

test("the exact not-for-diagnosis line is on the page and in the README", () => {
  for (const f of ["index.html", "README.md", "LEGAL.md", "NOTICE", "CHANGELOG.md"]) assert.ok(read(f).includes(DISCLAIMER), f);
});

test("no banned words in anything shipped", () => {
  for (const f of [...SHIPPED, ...sourcesWithText]) assert.doesNotMatch(read(f), BANNED, f);
  if (existsSync(new URL("dist/app.js", root))) assert.doesNotMatch(read("dist/app.js"), BANNED, "dist/app.js");
});

test("the banned-word check can fail (guards against a dead test)", () => {
  assert.match("there was an Abnormal shape", BANNED);
  assert.match("the 5th percentile", BANNED);
});

test("strict CSP: same-origin only", () => {
  const h = read("_headers");
  assert.match(h, /default-src 'self'/);
  assert.match(h, /connect-src 'self'/);
  assert.doesNotMatch(h, /https?:\/\//);
});

test("nothing in the page points at another site, except links to Ezra's own", () => {
  const html = read("index.html");
  assert.doesNotMatch(html, /src="https?:/);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/);
  assert.doesNotMatch(html, /href="https?:\/\/(?!ezrashively\.com\/)/); // a plain link is not a request
  assert.doesNotMatch(html, /<style|style="/, "inline style would break style-src 'self'");
});

test("region volumes are off by default (decision D4: off, Ezra 2026-12-20)", () => {
  assert.equal(JSON.parse(read("config.json")).volumes, false);
  assert.equal(JSON.parse(read("config.json")).twoHalves, true, "two halves ships in v1 (D7 decided by Ezra 2026-12-20)");
  assert.match(read("index.html"), /id="volumes-switch" hidden/);
});

test("the odd-shapes note is on the page", () => {
  assert.ok(read("index.html").includes("Odd shapes usually mean the software struggled with your scan, not that something is wrong. If you are worried about your health, talk to your doctor."));
});
