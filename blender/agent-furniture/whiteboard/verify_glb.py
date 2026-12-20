"""Plain python3: read the uncompressed whiteboard GLB and check the Board's POSITION / TEXCOORD_0
against three.js PlaneGeometry (u 0 -> 1 left to right, stored v 0 at the bottom -> 1 at the top).
Also lists every node (transform, attributes) of the final meshopt GLB from its JSON chunk."""
import json, struct, sys, os

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "whiteboard_raw.glb")
FINAL = os.path.join(HERE, "..", "..", "out", "agent-furniture", "whiteboard.glb")

CT = {5126: ("f", 4, None), 5121: ("B", 1, 255.0), 5123: ("H", 2, 65535.0), 5120: ("b", 1, 127.0), 5122: ("h", 2, 32767.0),
      5125: ("I", 4, None)}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def load(path):
    data = open(path, "rb").read()
    magic, ver, total = struct.unpack_from("<III", data, 0)
    assert magic == 0x46546C67, "not a GLB"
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


def read_accessor(js, binc, idx):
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


js, binc = load(RAW)
print("RAW extensionsUsed:", js.get("extensionsUsed"))
for node in js["nodes"]:
    mesh = js["meshes"][node["mesh"]]
    attrs = sorted(mesh["primitives"][0]["attributes"].keys())
    tr = {k: node[k] for k in ("translation", "rotation", "scale", "matrix") if k in node}
    print(f"  node {node['name']:11s} mesh {mesh['name']:11s} transform {tr or 'identity'}  attrs {attrs}")

board = next(n for n in js["nodes"] if n["name"] == "Board")
prim = js["meshes"][board["mesh"]]["primitives"][0]
pa, pos = read_accessor(js, binc, prim["attributes"]["POSITION"])
ta, uv = read_accessor(js, binc, prim["attributes"]["TEXCOORD_0"])
print("Board POSITION componentType", pa["componentType"], "normalized", pa.get("normalized", False))
print("Board TEXCOORD_0 componentType", ta["componentType"], "normalized", ta.get("normalized", False))
ok = True
for p, t in zip(pos, uv):
    x, y, z = p
    u, v = t
    eu = (x + 0.8) / 1.6
    ev = (y - 0.845) / 1.03
    good = abs(u - eu) < 1e-5 and abs(v - ev) < 1e-5 and abs(z - 0.022) < 1e-6
    ok &= good
    corner = ("top" if y > 1.36 else "bottom") + "-" + ("left" if x < 0 else "right")
    print(f"  {corner:12s} three.js pos ({x:+.4f}, {y:.4f}, {z:.4f})  uv ({u:.4f}, {v:.4f})  {'OK' if good else 'MISMATCH'}")
print("Board UVs match PlaneGeometry:", ok)
others = [js["meshes"][n["mesh"]]["name"] for n in js["nodes"]
          if "TEXCOORD_0" in js["meshes"][n["mesh"]]["primitives"][0]["attributes"]]
print("meshes with TEXCOORD_0:", others)

if os.path.exists(FINAL):
    js2, _ = load(FINAL)
    print("\nFINAL", os.path.getsize(FINAL), "bytes; extensionsUsed:", js2.get("extensionsUsed"),
          "required:", js2.get("extensionsRequired"))
    for node in js2["nodes"]:
        mesh = js2["meshes"][node["mesh"]]
        prim = mesh["primitives"][0]
        tr = {k: node[k] for k in ("translation", "rotation", "scale", "matrix") if k in node}
        mat = js2["materials"][prim["material"]]["name"]
        attrs = {k: js2["accessors"][v]["componentType"] for k, v in prim["attributes"].items()}
        print(f"  node {node['name']:11s} material {mat:10s} transform {tr or 'identity'}  attrs {attrs}")
sys.exit(0 if ok else 1)
