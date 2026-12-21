// /look.css and /look.json on the deployed site: the look saved in the tools admin (KV), else the static file.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onRequest as lookCss } from "../../functions/look.css.js";
import { onRequest as lookJson } from "../../functions/look.json.js";

const site = "https://brain.tools.example";
const staticCss = readFileSync(new URL("../../look.css", import.meta.url), "utf8");
const ASSETS = { fetch: async (req) => new URL(req.url).pathname === "/look.css"
  ? new Response(staticCss, { headers: { "content-type": "text/css; charset=utf-8" } })
  : new Response("<!doctype html><title>index</title>", { headers: { "content-type": "text/html" } }) };
const kv = (map) => ({ get: async (k) => (k in map ? map[k] : null) });
const ctx = (path, LOOK) => ({ request: new Request(site + path), env: { ASSETS, LOOK } });

test("nothing saved: the static look.css, as CSS, with a short private cache", async () => {
  const r = await lookCss(ctx("/look.css", kv({})));
  assert.equal(await r.text(), staticCss);
  assert.match(r.headers.get("content-type"), /^text\/css/);
  assert.equal(r.headers.get("cache-control"), "private, max-age=60");
  assert.equal(r.headers.get("x-look-source"), "static");
});

test("a look saved for this site wins; another site's look does not", async () => {
  const saved = ":root:root:root { --fr-bg: #0F1115; }";
  assert.equal(await (await lookCss(ctx("/look.css", kv({ "brain-explorer/look.css": saved })))).text(), saved);
  assert.equal(await (await lookCss(ctx("/look.css", kv({ "model-smoother/look.css": saved })))).text(), staticCss);
});

test("no store bound: still the static file; no static look.json: {} and never the index page", async () => {
  assert.equal(await (await lookCss(ctx("/look.css", undefined))).text(), staticCss);
  const j = await lookJson(ctx("/look.json", kv({})));
  assert.equal(await j.text(), "{}\n");
  assert.match(j.headers.get("content-type"), /^application\/json/);
});
