# Brain Explorer

For education and display only. Not a medical device. Not for diagnosis or treatment.

A static web page. Drop in `labels.nii.gz` (the file the Disc to Brain tool writes), turn the brain around in 3D, point at or tap a region to see its plain-English name, and download one print-ready brain as `brain-print.stl`.

Everything happens in your browser. Nothing is uploaded: the page makes no requests to any other site, and a strict content security policy enforces that.

## What you get
- 31 named regions with a one-line description each and a cited source (`regions.json`).
- Show or hide parts: cortex, cerebral white matter, deep structures, cerebellum, brainstem, ventricles.
- One watertight brain in true millimetres, at most 1.5 million triangles, binary STL, fixed file name.
- Odd shapes usually mean the software struggled with your scan, not that something is wrong. If you are worried about your health, talk to your doctor.

## Use it
Open the published page, choose or drop your `labels.nii.gz`, wait for the progress bar, then explore. "Download print-ready brain" saves `brain-print.stl`.

## Build and test (for developers)
```
npm install
npm run build        # writes dist/ (the folder to publish)
npm run test:unit    # meshing, STL, region table, smoother adapter
npm run test:e2e     # real Chrome: regions, hover, taps, STL checks, no outside requests
```
The end-to-end test needs Chrome and Python with trimesh and nibabel. `tests/run-4core.ps1` repeats the first-render timing with the CPU limited.

## Smoothing
The print export smooths the outer surface with the shared smoothing core (tag v1.0.0, vendored by `scripts/vendor-core.mjs` into `vendor/smoothing-core/`, never edited) using the Model Smoother's default settings, then reduces the triangle count to 1.5 million or fewer. A test checks the vendored copy against the tag.

## Settings
`config.json`: `volumes` (off by default) adds a "Show region volumes" box, labelled as automated estimates. `twoHalves` (off by default, an open decision) adds "Download two halves (zip)": left and right halves cut at the midline, each a closed solid.

## Licence
Apache-2.0, see `LICENSE`, `NOTICE` and `LEGAL.md`.

## Screenshots
![All regions](docs/explorer-all.webp)
![Cortex and white matter hidden](docs/explorer-inside.webp)

Test evidence from the build run is in `docs/evidence/`.

## Setting the look (private, not deployed)

The public page has no settings button. Its look comes from `look.css` (Fournee colours and type), loaded after the Fournee base styles; empty means the Fournee defaults.

- **Online (the usual way):** the private tools admin (a separate, owner-only site behind Cloudflare Access) saves the look into a Cloudflare KV store. On the deployed site, `functions/look.css.js` and `functions/look.json.js` serve that saved look from the same address, or the committed `look.css` when nothing is saved. A save shows within about a minute, with no deploy. The function code is `edge/look-serve.js` (an exact copy of the one in the tools admin); `wrangler.toml` binds the store as `LOOK`.
- **Locally:** double-click `_for-ezra/set-look.cmd`. It starts a local-only server (`scripts/admin-server.mjs`, 127.0.0.1:4781) and opens `admin/index.html`, which holds Fournee's four-step panel in a right-hand drawer with the real explorer behind it. Publish writes `look.css` and `look.json` into the repo; commit and deploy. That file is the fallback an online look replaces.
- `build.mjs` copies the whole font library (`admin/fonts`, about 7 MB, each family with its licence) to `dist/look-fonts`, so a look saved online can use any face. `admin/`, `functions/` and `edge/` are never copied to `dist/` (a test checks). `node scripts/vendor-panel.mjs` re-copies the panel (with Fournee's own `delivery/scripts/vendor-panel.mjs`, so the file list is Fournee's) and font library from Fournee and records the version in `admin/panel/FOURNEE_VERSION` and `vendor/FOURNEE-VERSION.txt`. Fournee's `scripts/upgrade-apps.mjs` finds it through `"fournee"` in `package.json`.
- Deploy from this folder so wrangler finds `functions/` and `wrangler.toml`: `npx wrangler pages deploy dist --project-name brain-explorer --branch main` (use `--branch preview` to try it first).

## Updating Fournee

This app carries a copy of Fournee (colour, type and the settings panel) in `admin/panel/`, `vendor/`. Never edit those files: change Fournee, then update.

- **Update:** `node scripts/vendor-panel.mjs` (named in `package.json` under `fournee`).
- **Test after updating:** `npm test`.
- **Easiest:** from the Fournee checkout run `node scripts/upgrade-apps.mjs` and pick this app. It updates on a new branch in a temp worktree, runs the tests and commits; it never pushes.

Keep these true, or the next upgrade breaks (they all broke once on 2026-12-24):

1. The update script reads Fournee from `FOURNEE_DIR` first, and only falls back to the `fournee` folder beside this repo.
2. Updating leaves `FOURNEE_VERSION` (or `FOURNEE-VERSION.txt`) and `panel-files.json` in place. A build step that empties the panel folder must copy the panel in again.
3. The test command passes in a fresh checkout after installing dependencies; it builds anything else it needs itself.
4. If you change the build or test scripts, update the commands above and in `package.json`.

Full rules: `docs/app-reference.md` in the Fournee repo.

