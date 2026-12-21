import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (f) => readFileSync(join(root, f), "utf8");
execFileSync("node", ["build.mjs"], { cwd: root, windowsHide: true, stdio: "pipe" });

test("the admin page and the panel are never in dist", () => {
  assert.ok(existsSync(join(root, "admin", "index.html")));
  assert.equal(existsSync(join(root, "dist", "admin")), false);
  const all = readdirSync(join(root, "dist"), { recursive: true }).map(String);
  assert.deepEqual(all.filter((f) => /(^|[\\/])admin([\\/]|$)|steps\.js|kitchen|panel/i.test(f)), []);
});

test("the public page has no settings button and no panel script", () => {
  const html = read("dist/index.html");
  assert.doesNotMatch(html, /fournee settings|KitchenSteps|steps\.js|panel/i);
  assert.match(html, /vendor\/fontdant\/dist\/fontdant-fonts\.css[\s\S]*styles\.css[\s\S]*look\.css/);
  assert.doesNotMatch(read("dist/app.js"), /Fournee settings|KitchenSteps/);
});

test("look.css ships with the whole font library, so a look saved online can use any face", () => {
  assert.ok(existsSync(join(root, "dist", "look.css")));
  const css = read("dist/look.css");
  const used = [...css.matchAll(/url\(["']?look-fonts\/([^/"')]+)\/([^"')]+)["']?\)/g)];
  for (const [, fam, file] of used) assert.ok(existsSync(join(root, "dist", "look-fonts", fam, file)), fam + "/" + file);
  const library = readdirSync(join(root, "admin", "fonts"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  assert.ok(library.length > 2);
  for (const fam of library) {
    assert.ok(existsSync(join(root, "dist", "look-fonts", fam)), fam);
    assert.ok(existsSync(join(root, "dist", "look-fonts", fam, "LICENSE.txt")), fam + " licence");
  }
  assert.deepEqual(readdirSync(join(root, "dist")).filter((f) => /^(functions|edge|wrangler\.toml)$/.test(f)), [], "no function code in dist");
});

test("region colours come from Frosting tag roles only", () => {
  const src = read("src/main.js");
  const map = src.match(/const GROUP_TOKEN = \{([\s\S]*?)\};/)[1];
  const roles = [...map.matchAll(/"(--fr-[a-z0-9-]+)"/g)].map((m) => m[1]);
  assert.equal(roles.length, 6);
  assert.ok(roles.every((r) => /^--fr-tag-[1-8]$/.test(r)), roles.join());
});

test("no literal colour or size under 12px in the page styles", () => {
  const css = read("styles.css") + read("index.html");
  assert.doesNotMatch(css, /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  for (const m of css.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) assert.ok(Number(m[1]) >= 12, m[0]);
});
