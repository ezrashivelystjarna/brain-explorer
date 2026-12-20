// Bundles the page and the worker, and copies the static files into dist/ (the folder to deploy).
// No CDN: everything the page loads is in dist/.
import { build } from "esbuild";
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from "node:fs";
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
writeFileSync(join(dist, "version.txt"), JSON.parse(readFileSync(join(here, "package.json"), "utf8")).version + "\n");
console.log("built dist/");
