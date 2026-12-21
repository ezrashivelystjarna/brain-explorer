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

The public page has no settings button. Its look is the committed `look.css` (Fournee colours and type), loaded after the Fournee base styles; an empty file means the Fournee defaults. To change it, double-click `_for-ezra/set-look.cmd`: it starts a local-only server (`scripts/admin-server.mjs`, 127.0.0.1:4781) and opens `admin/index.html`, which holds Fournee's four-step panel in a right-hand drawer with the real explorer behind it. Publish writes `look.css` and `look.json` into the repo; `build.mjs` then copies only the font files that `look.css` uses into `dist/`. `admin/` is never copied to `dist/` (a test checks). `node scripts/vendor-panel.mjs` re-copies the panel and font library from Fournee and records the commit in `vendor/FOURNEE-VERSION.txt`.
