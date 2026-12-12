"""List the parts of a GLB file: name, triangles, box."""
import json, struct, sys
for f in sys.argv[1:]:
    b = open(f, "rb").read(); n = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + n])
    print("##", f, len(b), "ext", j.get("extensionsUsed"), "materials", len(j.get("materials", [])), "textures", len(j.get("textures", [])), "animations", len(j.get("animations", [])))
    for node in j["nodes"]:
        if "mesh" not in node: print("  group", node.get("name"), {k: v for k, v in node.items() if k in ("translation", "rotation", "scale", "matrix")}); continue
        for p in j["meshes"][node["mesh"]]["primitives"]:
            a = j["accessors"][p["attributes"]["POSITION"]]; i = j["accessors"][p["indices"]]["count"] // 3 if "indices" in p else a["count"] // 3
            print(f'  {node.get("name"):58}{i:7} tris', [round(v, 3) for v in a["min"]], [round(v, 3) for v in a["max"]], list(p["attributes"]), {k: v for k, v in node.items() if k in ("translation", "rotation", "scale")})
