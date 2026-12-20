"""Check the two-halves zip. usage: check_halves.py ZIP WHOLE_VOLUME_MM3. Prints one JSON line."""
import io, json, sys, zipfile
import trimesh

z = zipfile.ZipFile(sys.argv[1])
assert z.testzip() is None
names = z.namelist()
parts = []
for n in names:
    m = trimesh.load(io.BytesIO(z.read(n)), file_type="stl")
    parts.append({
        "watertight": bool(m.is_watertight), "winding_consistent": bool(m.is_winding_consistent),
        "bodies": len(m.split(only_watertight=False)), "degenerate_faces": int((m.area_faces < 1e-9).sum()),
        "triangles": int(len(m.faces)), "volume_mm3": float(m.volume),
        "min_x": float(m.bounds[0][0]), "max_x": float(m.bounds[1][0]), "centre_x": float(m.center_mass[0]),
    })
print(json.dumps({"names": names, "parts": parts, "sum_volume_mm3": sum(p["volume_mm3"] for p in parts),
                  "total_triangles": sum(p["triangles"] for p in parts)}))
