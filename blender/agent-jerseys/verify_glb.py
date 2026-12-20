"""Plain python3: check shirt_raw.glb (uncompressed copy of shirt.glb): node/mesh/material names, three.js extents,
and that every ShirtBack vertex has u = x / 0.66 + 0.5 and stored v = 0.5 - y / 0.7734 (= canvas py / 600).
Also lists the final meshopt GLBs' nodes, materials and attributes."""
import json, struct, os
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "out", "agent-jerseys")
CT = {5126: ("f", 4, None), 5121: ("B", 1, 255.0), 5123: ("H", 2, 65535.0), 5120: ("b", 1, 127.0), 5122: ("h", 2, 32767.0), 5125: ("I", 4, None)}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}

def load(path):
    data = open(path, "rb").read()
    magic, ver, total = struct.unpack_from("<III", data, 0)
    off, js, binc = 12, None, None
    while off < total:
        ln, typ = struct.unpack_from("<II", data, off)
        chunk = data[off + 8: off + 8 + ln]
        if typ == 0x4E4F534A:
            js = json.loads(chunk)
        elif typ == 0x004E4942:
            binc = chunk
        off += 8 + ln
    return js, binc

def acc(js, binc, idx):
    a = js["accessors"][idx]
    bv = js["bufferViews"][a["bufferView"]]
    fmt, size, norm = CT[a["componentType"]]
    n = NC[a["type"]]
    stride = bv.get("byteStride", size * n)
    base = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    out = []
    for i in range(a["count"]):
        vals = struct.unpack_from("<" + fmt * n, binc, base + i * stride)
        if a.get("normalized") and norm:
            vals = tuple(max(v / norm, -1.0) for v in vals)
        out.append(vals)
    return a, out

js, binc = load(os.path.join(HERE, "shirt_raw.glb"))
W, H = 0.66, 0.66 * 600 / 512
tot = 0
for node in js["nodes"]:
    mesh = js["meshes"][node["mesh"]]
    prim = mesh["primitives"][0]
    mat = js["materials"][prim["material"]]["name"]
    _, pos = acc(js, binc, prim["attributes"]["POSITION"])
    ia = js["accessors"][prim["indices"]]
    tris = ia["count"] // 3
    tot += tris
    lo = [round(min(p[i] for p in pos), 4) for i in range(3)]
    hi = [round(max(p[i] for p in pos), 4) for i in range(3)]
    tr = {k: node[k] for k in ("translation", "rotation", "scale") if k in node}
    print(f"node {node['name']:12s} mesh {mesh['name']:12s} mat {mat:12s} tris {tris:5d} attrs {sorted(prim['attributes'])} xform {tr or 'identity'}")
    print(f"     three.js bounds x {lo[0]}..{hi[0]}  y {lo[1]}..{hi[1]}  z {lo[2]}..{hi[2]}")
    if node["name"] == "ShirtBack":
        _, uv = acc(js, binc, prim["attributes"]["TEXCOORD_0"])
        eu = max(abs(u - (p[0] / W + 0.5)) for p, (u, v) in zip(pos, uv))
        ev = max(abs(v - (0.5 - p[1] / H)) for p, (u, v) in zip(pos, uv))
        print(f"     ShirtBack UV vs planar canvas mapping: max |du| {eu:.2e}  max |dv| {ev:.2e}  (canvas px {eu*512:.3f}, {ev*600:.3f})")
        print(f"     u range {min(u for u,v in uv):.4f}..{max(u for u,v in uv):.4f}  v range {min(v for u,v in uv):.4f}..{max(v for u,v in uv):.4f}")
print("total tris", tot)
for f in ("shirt.glb", "hanger.glb"):
    j, _ = load(os.path.join(OUT, f))
    print(f, os.path.getsize(os.path.join(OUT, f)), "bytes; extensions", j.get("extensionsUsed"), "required", j.get("extensionsRequired"))
    for node in j["nodes"]:
        prim = j["meshes"][node["mesh"]]["primitives"][0]
        m = j["materials"][prim["material"]]
        pbr = m.get("pbrMetallicRoughness", {})
        print(f"   {node['name']:12s} mat {m['name']:12s} base {[round(c,3) for c in pbr.get('baseColorFactor',[1,1,1,1])]} metal {pbr.get('metallicFactor',1)} rough {pbr.get('roughnessFactor',1)} ext {list(m.get('extensions',{}))} attrs {sorted(prim['attributes'])}")
