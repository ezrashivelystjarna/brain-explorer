"""Check an STL against the label file it came from. Prints one JSON line.
usage: check_stl.py STL LABELS.nii.gz labels.json
The label extent is computed independently from the voxels (nibabel + numpy), not from our mesher.
"""
import json, sys
import numpy as np
import nibabel as nib
import trimesh

stl, nii, lj = sys.argv[1:4]
L = json.load(open(lj))
meshed = [l["id"] for l in L["labels"] if l["mesh"]]
img = nib.load(nii)
data = np.asarray(img.dataobj)
A = img.affine
ijk = np.argwhere(np.isin(data, meshed))
mm = nib.affines.apply_affine(A, ijk)
half = np.abs(A[:3, :3]).sum(axis=0).max() / 2  # half a voxel, for the outer edge of the voxels
ext_lo, ext_hi = mm.min(0), mm.max(0)
m = trimesh.load(stl, force="mesh")  # merges the STL's duplicated corner vertices
areas = m.area_faces
bodies = m.split(only_watertight=False)
res = {
    "watertight": bool(m.is_watertight),
    "winding_consistent": bool(m.is_winding_consistent),
    "bodies": len(bodies),
    "degenerate_faces": int((areas < 1e-9).sum()),
    "triangles": int(len(m.faces)),
    "volume_mm3": float(m.volume),
    "stl_bounds_min": m.bounds[0].tolist(),
    "stl_bounds_max": m.bounds[1].tolist(),
    "label_extent_min_centres": ext_lo.tolist(),
    "label_extent_max_centres": ext_hi.tolist(),
    "max_bbox_diff_mm_vs_centres": float(max(np.abs(m.bounds[0] - ext_lo).max(), np.abs(m.bounds[1] - ext_hi).max())),
    "max_bbox_diff_mm_vs_outer_edge": float(max(np.abs(m.bounds[0] - (ext_lo - half)).max(), np.abs(m.bounds[1] - (ext_hi + half)).max())),
    "label_voxel_volume_mm3": float(len(ijk) * abs(np.linalg.det(A[:3, :3]))),
}
print(json.dumps(res))
