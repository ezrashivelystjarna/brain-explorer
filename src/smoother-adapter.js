// Smoothing adapter: smooth(mesh, options) -> mesh.
//
// TEMPORARY PLACEHOLDER. The shared smoothing core is being built as a versioned ES module in
// C:\dev\GitHub\model-smoother (Phase 1). As of 2026-12-20 that repo has no core folder and no git
// tag yet, so this file passes the mesh through unchanged. The surface already carries the light
// blur (sigma 0.5 voxel) applied before meshing in mesh.js.
// When the core and its tag exist, vendor it with its vendor script and replace the body of
// smooth() with a call into the vendored module. Keep this signature, so nothing else changes.
// Do not grow a smoother of our own here.
export const SMOOTHER_STATUS = {
  placeholder: true,
  note: "pass-through; replace with the vendored model-smoother core when its tag exists",
};

export function smooth(mesh, _options = {}) {
  return mesh;
}
