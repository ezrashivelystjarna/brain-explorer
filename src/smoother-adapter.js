// Smoothing adapter: smooth(mesh, options) -> mesh, backed by the shared smoothing core
// (C:\dev\GitHub\smoothing-core, tag v1.0.0, vendored by scripts/vendor-core.mjs into
// vendor/smoothing-core/; never edit that copy). Defaults are the Model Smoother's defaults.
import * as core from "../vendor/smoothing-core/index.js";

export const SMOOTH_DEFAULTS = { strength: 0.4, passes: 20, protect: 0.85, scale: 12, keepSize: true };
export const SMOOTHER_STATUS = { placeholder: false, note: "smoothing-core v1.0.0 (see vendor/smoothing-core/VERSION)" };

export function smooth(mesh, options = {}) {
  const opts = { ...SMOOTH_DEFAULTS, ...options };
  const cmesh = core.createMesh(mesh.positions, mesh.indices);
  const positions = core.smooth(cmesh, mesh.positions, opts);
  return { positions, indices: mesh.indices };
}
