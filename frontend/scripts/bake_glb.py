"""Bake base-colour textures of a GLB into vertex colours and strip textures
(expo-gl on phones cannot decode glTF images). Usage: python bake_glb.py in.glb out.glb"""
import io
import json
import struct
import sys

import numpy as np
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
data = open(src, "rb").read()
jl = struct.unpack("<I", data[12:16])[0]
j = json.loads(data[20 : 20 + jl])
bin_off = 20 + jl + 8
binbuf = bytearray(data[bin_off : bin_off + struct.unpack("<I", data[20 + jl : 24 + jl])[0]])

CT = {5126: np.float32, 5123: np.uint16, 5121: np.uint8, 5125: np.uint32, 5122: np.int16, 5120: np.int8}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def read(ai):
    a = j["accessors"][ai]
    bv = j["bufferViews"][a["bufferView"]]
    dt = CT[a["componentType"]]
    n = NC[a["type"]]
    off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
    stride = bv.get("byteStride", 0)
    item = np.dtype(dt).itemsize * n
    if stride and stride != item:
        raw = np.frombuffer(bytes(binbuf[off : off + stride * a["count"]]), dtype=np.uint8).reshape(a["count"], stride)[:, :item]
        arr = np.frombuffer(raw.tobytes(), dtype=dt).reshape(a["count"], n)
    else:
        arr = np.frombuffer(bytes(binbuf[off : off + item * a["count"]]), dtype=dt).reshape(a["count"], n)
    arr = arr.astype(np.float32)
    if a.get("normalized"):
        arr /= np.iinfo(dt).max
    return arr


imgs = {}


def image(ti):
    tex = j["textures"][ti]
    si = tex.get("source")
    if si is None:
        return None
    if si not in imgs:
        im = j["images"][si]
        bv = j["bufferViews"][im["bufferView"]]
        b = bytes(binbuf[bv.get("byteOffset", 0) : bv.get("byteOffset", 0) + bv["byteLength"]])
        pic = Image.open(io.BytesIO(b)).convert("RGBA")
        pic.thumbnail((512, 512))
        imgs[si] = np.asarray(pic).astype(np.float32) / 255.0
    return imgs[si]


def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


for mesh in j["meshes"]:
    for p in mesh["primitives"]:
        mi = p.get("material")
        if mi is None:
            continue
        mat = j["materials"][mi]
        pbr = mat.setdefault("pbrMetallicRoughness", {})
        bct = pbr.get("baseColorTexture")
        if not bct or "TEXCOORD_0" not in p["attributes"]:
            continue
        img = image(bct["index"])
        if img is None:
            continue
        uv = read(p["attributes"]["TEXCOORD_0"])
        h, w = img.shape[:2]
        x = np.clip((uv[:, 0] % 1.0) * (w - 1), 0, w - 1).astype(int)
        y = np.clip((uv[:, 1] % 1.0) * (h - 1), 0, h - 1).astype(int)
        col = srgb_to_lin(img[y, x, :3]).astype(np.float32)
        while len(binbuf) % 4:
            binbuf.append(0)
        off = len(binbuf)
        binbuf.extend(col.tobytes())
        j["bufferViews"].append({"buffer": 0, "byteOffset": off, "byteLength": col.nbytes})
        j["accessors"].append({"bufferView": len(j["bufferViews"]) - 1, "componentType": 5126, "count": len(col), "type": "VEC3"})
        p["attributes"]["COLOR_0"] = len(j["accessors"]) - 1

for mat in j.get("materials", []):
    pbr = mat.setdefault("pbrMetallicRoughness", {})
    for k in ["baseColorTexture", "metallicRoughnessTexture"]:
        pbr.pop(k, None)
    for k in ["normalTexture", "occlusionTexture", "emissiveTexture"]:
        mat.pop(k, None)
    ext = mat.pop("extensions", {}) or {}
    if "KHR_materials_transmission" in ext:
        mat["alphaMode"] = "BLEND"
        pbr["baseColorFactor"] = [0.15, 0.18, 0.22, 0.6]
j.pop("textures", None)
j.pop("images", None)
j.pop("samplers", None)
j["extensionsUsed"] = [e for e in j.get("extensionsUsed", []) if e not in ("KHR_materials_transmission", "KHR_materials_emissive_strength")]
j.pop("extensionsRequired", None)
j["buffers"][0]["byteLength"] = len(binbuf)

js = json.dumps(j, separators=(",", ":")).encode()
while len(js) % 4:
    js += b" "
while len(binbuf) % 4:
    binbuf.append(0)
out = b"glTF" + struct.pack("<II", 2, 12 + 8 + len(js) + 8 + len(binbuf))
out += struct.pack("<I", len(js)) + b"JSON" + js + struct.pack("<I", len(binbuf)) + b"BIN\x00" + bytes(binbuf)
open(dst, "wb").write(out)
print("baked", len(out))
