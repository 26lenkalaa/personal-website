import json, struct, sys
for path in sys.argv[1:]:
    b = open(path, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    print("=" * 30, path, len(b), "bytes", "ext:", j.get("extensionsUsed"))
    for i, nd in enumerate(j["nodes"]):
        mesh = j["meshes"][nd["mesh"]] if "mesh" in nd else None
        line = f"node {nd.get('name')!r}"
        if "translation" in nd: line += f" t={[round(x, 4) for x in nd['translation']]}"
        if "rotation" in nd: line += f" r={[round(x, 4) for x in nd['rotation']]}"
        if "children" in nd: line += f" children={[j['nodes'][c]['name'] for c in nd['children']]}"
        print(line)
        if mesh:
            for p in mesh["primitives"]:
                acc = j["accessors"][p["attributes"]["POSITION"]]
                m = j["materials"][p["material"]]
                print(f"    mesh {mesh['name']!r} mat {m['name']!r} attrs {sorted(p['attributes'])} "
                      f"min {[round(x, 4) for x in acc['min']]} max {[round(x, 4) for x in acc['max']]}")
    for m in j["materials"]:
        e = m.get("emissiveFactor")
        es = m.get("extensions", {}).get("KHR_materials_emissive_strength", {}).get("emissiveStrength")
        print(f"  material {m['name']!r} doubleSided={m.get('doubleSided', False)} emissive={e} strength={es}")
