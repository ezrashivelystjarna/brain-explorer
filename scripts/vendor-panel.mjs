// SPDX-License-Identifier: Apache-2.0
// Copies Fournee's four-step panel into admin/panel/ and the font library into admin/fonts/, and records the
// Fournee commit. The panel is for the private admin page only; none of this is deployed (build.mjs never copies admin/).
// Run by hand after Fournee changes:  node scripts/vendor-panel.mjs   (FOURNEE_DIR overrides the path)
// Never edit the copies: change Fournee, then run this again.
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fournee = resolve(process.env.FOURNEE_DIR ?? "C:/dev/GitHub/fournee");

/** [source in Fournee, name in admin/panel]. Script order matters: the admin page loads them in this order. */
export const SCRIPTS = [
  ["frosting/dist/tokens.js", "tokens.js"], ["frosting/src/readability.js", "readability.js"],
  ["frosting/src/gallery.js", "gallery.js"], ["frosting/src/fills.js", "fills.js"],
  ["frosting/dist/store.js", "store.js"], ["frosting/src/panel.js", "panel.js"],
  ["fontdant/dist/type-tokens.js", "type-tokens.js"], ["fontdant/dist/library.js", "library.js"],
  ["fontdant/src/fontface.js", "fontface.js"], ["fontdant/src/typecheck.js", "typecheck.js"],
  ["fontdant/src/licence.js", "licence.js"], ["fontdant/src/gallery.js", "fd-gallery.js"],
  ["fontdant/src/emit.js", "emit.js"], ["kitchen/src/recipe.js", "recipe.js"],
  ["fontdant/src/panel.js", "fd-panel.js"], ["kitchen/src/sprinkles.js", "sprinkles.js"],
  ["kitchen/src/standards.js", "standards.js"], ["kitchen/src/pass.js", "pass.js"],
  ["kitchen/src/passview.js", "passview.js"], ["kitchen/src/shell.js", "shell.js"],
  ["kitchen/src/steps.js", "steps.js"],
  ["delivery/src/apply.js", "apply.js"], // MiseApply: turns the recipe into look.css
];
export const STYLES = [
  ["frosting/src/panel.css", "panel.css"], ["fontdant/src/panel.css", "fd-panel.css"],
  ["kitchen/src/shell.css", "shell.css"], ["kitchen/src/passview.css", "passview.css"],
];
export const EXTRAS = [["fontdant/dist/metrics.js", "metrics.js"]];

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = join(root, "admin", "panel");
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  for (const [from, to] of [...SCRIPTS, ...STYLES, ...EXTRAS]) copyFileSync(join(fournee, from), join(out, to));
  rmSync(join(root, "admin", "fonts"), { recursive: true, force: true });
  cpSync(join(fournee, "fontdant", "fonts"), join(root, "admin", "fonts"), { recursive: true });
  const commit = execFileSync("git", ["-C", fournee, "rev-parse", "HEAD"], { encoding: "utf8", windowsHide: true }).trim();
  const dirty = execFileSync("git", ["-C", fournee, "status", "--porcelain", "--", "frosting", "fontdant", "kitchen", "delivery"], { encoding: "utf8", windowsHide: true }).trim();
  if (dirty) throw new Error("Fournee has uncommitted changes in the parts we copy; commit them first:\n" + dirty);
  // The public page's own Fournee files, brought to the same commit.
  for (const f of ["frosting/dist/frosting.css", "fontdant/dist/fontdant.css", "fontdant/dist/fontdant-fonts.css"]) copyFileSync(join(fournee, f), join(root, "vendor", f));
  for (const fam of ["inter", "jetbrains-mono"]) cpSync(join(fournee, "fontdant/fonts", fam), join(root, "vendor/fontdant/fonts", fam), { recursive: true });
  writeFileSync(join(root, "vendor", "FOURNEE-VERSION.txt"),
    `fournee commit ${commit} (short ${commit.slice(0, 7)}), copied ${new Date().toISOString().slice(0, 10)}\n` +
    "public page, copied unmodified from C:/dev/GitHub/fournee: frosting/dist/frosting.css, fontdant/dist/fontdant.css, fontdant/dist/fontdant-fonts.css, fontdant/fonts/{inter,jetbrains-mono}/*\n" +
    "admin page only (never deployed), same commit, by scripts/vendor-panel.mjs: admin/panel/* (the four-step panel, its stylesheets, metrics.js, apply.js) and admin/fonts/* (the whole font library, each folder with its licence)\n");
  writeFileSync(join(out, "FOURNEE_VERSION"), commit + "\n");
  console.log(`panel: ${SCRIPTS.length} scripts, ${STYLES.length} styles, ${EXTRAS.length} extra, fonts, from Fournee ${commit.slice(0, 7)}`);
}
