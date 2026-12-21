// Bundles the page and the worker, and copies the static files into dist/ (the folder to deploy).
// No CDN: everything the page loads is in dist/.
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const [entry, out] of [["src/main.js", "app.js"], ["src/worker.js", "worker.js"]]) {
  await build({
    entryPoints: [join(here, entry)], outfile: join(dist, out),
    bundle: true, format: "iife", minify: true, target: "chrome120", legalComments: "none", logLevel: "warning",
  });
}
for (const f of ["index.html", "styles.css", "regions.json", "labels.json", "config.json", "_headers"]) cpSync(join(here, f), join(dist, f));
cpSync(join(here, "vendor"), join(dist, "vendor"), { recursive: true });
// The published look (written by the private look page). Missing or empty means the Fournee defaults apply.
const lookFile = join(here, "look.css");
const look = existsSync(lookFile) ? readFileSync(lookFile, "utf8") : "";
writeFileSync(join(dist, "look.css"), look);
// Only the font files the published look names (look-fonts/<family>/<file>) are copied, with each family's licence.
const seen = new Set();
for (const [, fam, file] of look.matchAll(/url\(["']?look-fonts\/([a-z0-9-]+)\/([A-Za-z0-9._-]+)["']?\)/g)) {
  const from = join(here, "admin", "fonts", fam);
  if (!existsSync(join(from, file))) throw new Error("look.css names a font that is not in the library: " + fam + "/" + file);
  mkdirSync(join(dist, "look-fonts", fam), { recursive: true });
  cpSync(join(from, file), join(dist, "look-fonts", fam, file));
  if (!seen.has(fam)) { seen.add(fam); for (const lic of ["LICENSE.txt", "source.json"]) if (existsSync(join(from, lic))) cpSync(join(from, lic), join(dist, "look-fonts", fam, lic)); }
}
writeFileSync(join(dist, "version.txt"), JSON.parse(readFileSync(join(here, "package.json"), "utf8")).version + "\n");
console.log("built dist/");
