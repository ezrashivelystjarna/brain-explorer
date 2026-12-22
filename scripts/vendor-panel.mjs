// SPDX-License-Identifier: Apache-2.0
// Copies Fournee's four-step panel into admin/panel/ and the font library into admin/fonts/, and records the
// Fournee version. The panel is for the private admin page only; none of this is deployed (build.mjs never copies admin/).
// Run by hand after Fournee changes:  node scripts/vendor-panel.mjs   (FOURNEE_DIR overrides the path)
// Never edit the copies: change Fournee, then run this again.
// The panel's file list belongs to Fournee (delivery/panel-files.json): its delivery/scripts/vendor-panel.mjs copies the
// files and writes admin/panel/FOURNEE_VERSION ("1.8.0 eb9cfcc") and admin/panel/panel-files.json, which
// admin/panel/load-panel.js reads. This app keeps no list of its own.
import { execFileSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const fournee = resolve(process.env.FOURNEE_DIR ?? "C:/dev/GitHub/fournee");

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dirty = execFileSync("git", ["-C", fournee, "status", "--porcelain", "--", "frosting", "fontdant", "kitchen", "delivery"], { encoding: "utf8", windowsHide: true }).trim();
  if (dirty) throw new Error("Fournee has uncommitted changes in the parts we copy; commit them first:\n" + dirty);
  const { vendor } = await import(pathToFileURL(join(fournee, "delivery", "scripts", "vendor-panel.mjs")).href);
  const r = vendor(join(root, "admin", "panel"));
  rmSync(join(root, "admin", "fonts"), { recursive: true, force: true });
  cpSync(join(fournee, "fontdant", "fonts"), join(root, "admin", "fonts"), { recursive: true });
  // The public page's own Fournee files, brought to the same commit, with Fournee's licence and notice.
  for (const f of ["frosting/dist/frosting.css", "fontdant/dist/fontdant.css", "fontdant/dist/fontdant-fonts.css"]) {
    mkdirSync(dirname(join(root, "vendor", f)), { recursive: true });
    copyFileSync(join(fournee, f), join(root, "vendor", f));
  }
  for (const fam of ["inter", "jetbrains-mono"]) cpSync(join(fournee, "fontdant/fonts", fam), join(root, "vendor/fontdant/fonts", fam), { recursive: true });
  copyFileSync(join(fournee, "LICENSE"), join(root, "vendor", "FOURNEE-LICENSE.txt"));
  copyFileSync(join(fournee, "NOTICE"), join(root, "vendor", "FOURNEE-NOTICE.txt"));
  const commit = execFileSync("git", ["-C", fournee, "rev-parse", "HEAD"], { encoding: "utf8", windowsHide: true }).trim();
  writeFileSync(join(root, "vendor", "FOURNEE-VERSION.txt"),
    `fournee ${r.version} commit ${commit} (short ${commit.slice(0, 7)}), copied ${new Date().toISOString().slice(0, 10)}\n` +
    "public page, copied unmodified from C:/dev/GitHub/fournee: frosting/dist/frosting.css, fontdant/dist/fontdant.css, fontdant/dist/fontdant-fonts.css, fontdant/fonts/{inter,jetbrains-mono}/*, LICENSE (as FOURNEE-LICENSE.txt), NOTICE (as FOURNEE-NOTICE.txt)\n" +
    "admin page only (never deployed), same commit, by scripts/vendor-panel.mjs: admin/panel/* (the four-step panel from Fournee's delivery/panel-files.json, with FOURNEE_VERSION) and admin/fonts/* (the whole font library, each folder with its licence)\n");
  console.log(`panel: ${r.files} files, fonts, from Fournee ${r.version} ${r.commit}`);
}
