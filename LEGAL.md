# LEGAL.md: licence findings for Brain Explorer

For education and display only. Not a medical device. Not for diagnosis or treatment.

Checked 2026-12-20 by the build agent from package files in this repo and from knowledge of the licences; web pages were NOT re-fetched during this build. Anything marked "confirm" needs a person to open the link before release. Nobody was contacted.

## L4. FreeSurfer colour table (FreeSurferColorLUT.txt)

| Question | Finding |
|---|---|
| Does this repo contain `FreeSurferColorLUT.txt` or its colours? | No. |
| Decision | Do not redistribute it. This page ships its own name table (`labels.json`, our own wording, keyed by label number) and takes region colours from the Fournee Frosting tokens per group, with a small lightness shift for the right side. |
| Why | The table is part of the FreeSurfer distribution, which has its own licence agreement: https://surfer.nmr.mgh.harvard.edu/fswiki/FreeSurferSoftwareLicense . I could not confirm from that page, in this run, that the table alone may be copied into another project, so the cautious route is to avoid it. |
| Label numbers | The numbers (2, 3, 4 ...) follow the usual FreeSurfer numbering because SynthSeg writes them. Numbers are facts about the file format, not a copied table. Confirm if you want it signed off. |
| Source of the label list | `C:\dev\GitHub\disc-to-brain\LABELS.md` and `labels.json` (Phase 0), which say the names are our own wording. |

## L5. Libraries shipped in the page

| Library | Version | Licence | Link | Checked |
|---|---|---|---|---|
| three (with examples/jsm OrbitControls) | 0.187.0 | MIT | https://github.com/mrdoob/three.js (text in `vendor/licenses/three-LICENSE.txt`) | 2026-12-20, from `node_modules/three/LICENSE` |
| NIfTI reader | none (own code, `src/nifti.js`) | Apache-2.0 (this repo) | adapted from disc-to-brain Phase 0 | 2026-12-20. No NIfTI library is used, so there is no third-party NIfTI licence to carry. |
| Marching tetrahedra, hole fill, blur, decimation, STL writer | none (own code) | Apache-2.0 (this repo) | `src/mesh.js`, `src/stl.js`, adapted from disc-to-brain Phase 0 | 2026-12-20 |
| smoothing-core | v1.0.0 (5196af9) | Apache-2.0 | C:\\dev\\GitHub\\smoothing-core, `vendor/smoothing-core/LICENSE` | 2026-12-20 |
| gzip | the browser's built-in `DecompressionStream` | n/a | https://developer.mozilla.org/docs/Web/API/DecompressionStream | 2026-12-20 |

## Styles and fonts (in `vendor/`)

| Item | Licence | Source |
|---|---|---|
| Fournee Frosting colour tokens, Fontdant type tokens | Apache-2.0 (Fournee 1.7.0 and later) | `vendor/FOURNEE-VERSION.txt` (Fournee 1.8.0, commit eb9cfcc), licence `vendor/FOURNEE-LICENSE.txt`, notice `vendor/FOURNEE-NOTICE.txt` |
| Inter (woff2) | SIL Open Font License 1.1 | `vendor/fontdant/fonts/inter/LICENSE.txt` |
| JetBrains Mono (woff2) | SIL Open Font License 1.1 | `vendor/fontdant/fonts/jetbrains-mono/LICENSE.txt` |
| Fontdant font library (63 families, woff2) | SIL Open Font License 1.1 for 62 families; Apache-2.0 for Permanent Marker (checked 2026-12-20) | `admin/fonts/<family>/LICENSE.txt` and `source.json`, copied unmodified from Fournee commit eb9cfcc by `scripts/vendor-panel.mjs`. Kept for the private look page only. `build.mjs` copies into the deployed site only the font files `look.css` names, each with its `LICENSE.txt`, under `look-fonts/<family>/`. |
| Fournee four-step panel (`admin/panel/`) | Apache-2.0 | Same Fournee commit (`admin/panel/FOURNEE_VERSION`). Private look page only; never deployed. |

Nothing loads from a CDN. `_headers` sets a strict content security policy, and a test checks that the page makes no off-origin requests.

## Build and test tools (not shipped)

| Tool | Version | Licence |
|---|---|---|
| esbuild | 0.28.2 | MIT |
| playwright-core | 1.66.1 | Apache-2.0 |
| trimesh, nibabel, numpy (Python, test checks only) | as installed on the build machine | MIT, MIT, BSD-3-Clause (confirm versions) |

## L6. Test data

The test labels come from the Phase 0 run on a public scan: OpenNeuro ds000030, CC0, see `C:\dev\GitHub\disc-to-brain\testdata\SOURCE.md`. `tests/fixtures/phase0-labels.nii.gz` is a copy of that run's `labels.nii.gz` (labels only, no image data).

## L7. SynthSeg

This page does not contain SynthSeg code or weights. It only reads the label file the Disc to Brain tool writes. SynthSeg and DIPY terms are tracked in that project's `LEGAL.md`.

## Region descriptions (`regions.json`)

Descriptions are our own short wording. Each cites a public reference page (Encyclopaedia Britannica, NINDS) as its source; nothing is copied from them. The links have not been opened or claim-checked yet: that check must be done by someone other than the author.
