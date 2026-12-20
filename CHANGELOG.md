# Changelog

For education and display only. Not a medical device. Not for diagnosis or treatment.

## 0.1.0 (unreleased, local build)
- Open `labels.nii.gz` in the browser, mesh 31 regions in a Web Worker with a progress bar.
- Hover or tap a region for its plain-English name and one-line description (cited source).
- Show or hide parts: cortex, cerebral white matter, deep structures, cerebellum, brainstem, ventricles.
- Download one print-ready, watertight brain as `brain-print.stl` (binary, at most 1.5 million triangles).
- Print export smoothed with the shared smoothing core v1.0.0 (Model Smoother defaults), then reduced to 1.5 million triangles or fewer.
- Region volumes exist behind a switch in `config.json`, off by default.
- Two-halves export (zip of two closed STL files) behind `twoHalves` in `config.json`, off by default.
