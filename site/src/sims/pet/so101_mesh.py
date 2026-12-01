"""Build the SO-101 web model for /pet/ from the official URDF and STLs.

Source: TheRobotStudio/SO-ARM100, Simulation/SO101 (Apache-2.0): so101_new_calib.urdf + assets/*.stl.
Output: so101.json (links, joints, mesh table) and so101.bin (float32 xyz in metres, uint16 indices).
Each link's visuals are baked into the link frame, merged per material (printed part / STS3215 servo) and decimated.

    py so101_mesh.py <folder with so101_new_calib.urdf and the STLs> <this folder>
"""
import json, os, sys, xml.etree.ElementTree as ET
import numpy as np, trimesh, fast_simplification
from trimesh.transformations import euler_matrix

SRC, OUT = sys.argv[1], sys.argv[2]
KEEP = {"3d_printed": 0.6, "sts3215": 0.5}       # fraction of triangles kept per material
CELL = 0.0012                                        # m, vertex clustering grid
MAX_TRI = 9000                                       # per merged mesh, so indices fit in uint16 comfortably

root = ET.parse(os.path.join(SRC, "so101_new_calib.urdf")).getroot()
def T(o):
    M = euler_matrix(*map(float, o.get("rpy").split()), axes="sxyz"); M[:3, 3] = [float(v) for v in o.get("xyz").split()]; return M

meshes, pos_chunks, idx_chunks, v_off, i_off = [], [], [], 0, 0
cache = {}
for link in root.findall("link"):
    groups = {}
    for v in link.findall("visual"):
        f = os.path.basename(v.find("geometry/mesh").get("filename")); mat = v.find("material").get("name")
        if f not in cache: cache[f] = trimesh.load(os.path.join(SRC, f), force="mesh")
        m = cache[f].copy(); m.apply_transform(T(v.find("origin")))
        groups.setdefault(mat, []).append(m)
    for mat, ms in groups.items():
        m = trimesh.util.concatenate(ms)
        m.vertices = np.round(m.vertices / CELL) * CELL          # vertex clustering first: STL facets are open at the seams,
        m.merge_vertices(); m.update_faces(m.nondegenerate_faces()); m.update_faces(m.unique_faces())  # which stalls the QEM pass
        target = min(MAX_TRI, max(400, int(len(m.faces) * KEEP[mat])))
        v2, f2 = fast_simplification.simplify(m.vertices.astype(np.float32), m.faces.astype(np.int32), 1 - target / len(m.faces), agg=9)
        assert len(v2) < 65535
        meshes.append({"link": link.get("name"), "mat": mat, "v": [v_off, len(v2)], "i": [i_off, f2.size]})
        pos_chunks.append(v2.astype("<f4").ravel()); idx_chunks.append(f2.astype("<u2").ravel())
        v_off += len(v2); i_off += f2.size
        print(f"{link.get('name'):28s} {mat:10s} {len(m.faces):6d} -> {len(f2):5d} tris")

joints = []
for j in root.findall("joint"):
    o = j.find("origin"); lim = j.find("limit")
    joints.append({"name": j.get("name"), "type": j.get("type"), "parent": j.find("parent").get("link"), "child": j.find("child").get("link"),
                   "xyz": [float(x) for x in o.get("xyz").split()], "rpy": [float(x) for x in o.get("rpy").split()],
                   "limit": [float(lim.get("lower")), float(lim.get("upper"))] if lim is not None else None})

pos = np.concatenate(pos_chunks); idx = np.concatenate(idx_chunks)
os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, "so101.bin"), "wb") as fh:
    fh.write(pos.tobytes()); fh.write(idx.tobytes())
json.dump({"source": "TheRobotStudio/SO-ARM100 Simulation/SO101 so101_new_calib.urdf (Apache-2.0)",
           "posBytes": pos.nbytes, "idxBytes": idx.nbytes, "meshes": meshes, "joints": joints},
          open(os.path.join(OUT, "so101.json"), "w"), separators=(",", ":"))
print("verts", v_off, "tris", i_off // 3, "bytes", pos.nbytes + idx.nbytes)
