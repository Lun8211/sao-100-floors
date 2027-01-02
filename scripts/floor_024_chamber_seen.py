"""Takes out of chamber.glb and chamber_far.glb every triangle that nobody can see: the backs of stones, what stands inside a wall, undersides.

The room is laid out by chamber.js itself and drawn with a number for each triangle from some thousand places a camera can reach: all of
the room and the hall, the door between them, the canal in front and the lake round it. A triangle that fills no pixel anywhere goes.
The outer faces of the walls and the roofs move to the end of its piece; the extra `shell` of the node says how many triangles come before it.
Run after build_floor_024_chamber.py:  python scripts/floor_024_chamber_seen.py
"""
import json
import re
import struct
import sys
from functools import partial
from pathlib import Path
from threading import Thread

import numpy as np
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import browser_floor_024 as game  # noqa: E402

FILES = [ROOT / f"docs/demos/floor-024/chamber{tier}.glb" for tier in ("", "_far")]
SEEN = r"""async ([simple,far])=>{
 const T=await import('three'),{layout}=await import('./chamber.js'),{getSmartGltfLoader}=await import('../floor-001/glb-rig-loader.js');
 const model=(await getSmartGltfLoader().loadAsync('./chamber.glb')).scene,kit={};model.traverse(o=>{if(o.isMesh){o.updateMatrixWorld();kit[o.name]=o}});
 if(far)(await getSmartGltfLoader().loadAsync('./chamber_far.glb')).scene.traverse(o=>{if(o.isMesh){o.updateMatrixWorld();kit[o.name]=o}});
 const r=new T.WebGLRenderer({antialias:false});
   r.setPixelRatio(1);
   const N=640;
   const rt=new T.WebGLRenderTarget(N,N,{colorSpace:T.NoColorSpace});
 const scene=new T.Scene();
   const pos=[],col=[];
   const owner=[];
 let id=1;
   const v=new T.Vector3(),m=new T.Matrix4();
 for(const {piece,matrix} of layout(simple)){const g=kit[piece].geometry,p=g.attributes.position,ix=g.index;m.multiplyMatrices(matrix,kit[piece].matrixWorld);
  for(let t=0;t<ix.count/3;t++){owner.push([piece,t]);for(let k=0;k<3;k++){v.fromBufferAttribute(p,ix.getX(t*3+k)).applyMatrix4(m);pos.push(v.x,v.y,v.z);col.push((id&255),(id>>8&255),(id>>16&255),255)}id++}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.BufferAttribute(new Uint8Array(col),4,true));
 const mat=new T.ShaderMaterial({vertexShader:'attribute vec4 color;flat varying vec4 c;void main(){c=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'flat varying vec4 c;void main(){gl_FragColor=c;}'});
 const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;scene.add(mesh);
 const cam=new T.PerspectiveCamera(92,1,.08,400),buf=new Uint8Array(N*N*4);
 const dirs=[[1,0,0],[-1,0,0],[0,0,1],[0,0,-1],[0,1,0],[0,-1,0]];
 const look=(list,seen)=>{for(const [x,y,z] of list)for(const d of dirs){cam.position.set(x,y,z);cam.up.set(0,d[1]?0:1,d[1]?1:0);cam.lookAt(x+d[0],y+d[1],z+d[2]);
   r.setRenderTarget(rt);
   r.setClearColor(0,0);
   r.clear();
   r.render(scene,cam);
   r.readRenderTargetPixels(rt,0,0,N,N,buf);
   const u=new Uint32Array(buf.buffer);
   let last=0;for(const w of u){if(w===last)continue;last=w;
   const i=w&0xffffff;if(i)seen[i]=Math.min(255,seen[i]+1)}}};
 const inn=[],hall=[],out=[];
 for(let u=-31.4;u<=31.5;u+=3.14)for(let w=-35.4;w<=35.5;w+=3.54)for(const y of [5.35,6.6,8,10.5,14])inn.push([u,y,-w]);
 for(let u=-15.4;u<=7.5;u+=2.86)for(let w=-91;w<=-37;w+=3.4)for(const y of [5.4,7,9,12.5])hall.push([u,y,-w]);
 for(const y of [6.9,8,9])for(const u of [-3.5,0,3.5])hall.push([u,y,36.5]);
 for(const R of [55,75,110,170])for(let a=0;a<24;a++)for(const y of [4,8,26])out.push([R*Math.cos(a*Math.PI/12),y,20+R*1.25*Math.sin(a*Math.PI/12)]);
 for(let w=-92;w>-320;w-=8)for(const u of [-14,-7.5,-4,0,8])out.push([u,6.5,-w]);
 const keep=out.filter(([x,y,z])=>!(Math.abs(x)<34&&z>-38&&z<92));
 const S={};for(const [n,l] of [['inn',inn],['hall',hall],['out',keep]]){S[n]=new Uint8Array(id);look(l,S[n])}
 const res={};owner.forEach(([p,t],i)=>{const e=res[p]??={tris:kit[p].geometry.index.count/3,inn:new Set,hall:new Set,out:new Set};for(const n in S)if(S[n][i+1])e[n].add(t)});
 for(const p in res)for(const n in S)res[p][n]=[...res[p][n]].sort((a,b)=>a-b);
 return res;
}"""


def look():
    server = game.Server(("127.0.0.1", 0), partial(game.Handler, directory=str(ROOT / "docs")))
    Thread(target=server.serve_forever, daemon=True).start()
    html = (ROOT / "docs/demos/floor-024/index.html").read_text(encoding="utf8")
    maps = re.search(r'<script type="importmap">.*?</script>', html, re.S).group(0)
    with sync_playwright() as p:
        page = p.chromium.launch(args=["--use-angle=d3d11"] if sys.platform == "win32" else []).new_page()
        page.set_default_timeout(3_000_000)
        page.route("**/seen.html", lambda r: r.fulfill(content_type="text/html", body=f"<!doctype html><head>{maps}</head><body></body>"))
        page.goto(f"http://127.0.0.1:{server.server_port}/demos/floor-024/seen.html")
        return [[page.evaluate(f"({SEEN})([{low},{far}])") for low in ("false", "true")] for far in ("false", "true")]


def outer(node, accessor, points, faces):
    """The triangles of the outer faces and roofs that hall_outside and chamber_outside of the builder make: 1 m outside the room and the hall."""
    if node["name"] not in ("Hall", "Ceiling"):
        return set()
    assert "rotation" not in node and "matrix" not in node
    points = points / ({5122: 32767, 5123: 65535}[accessor["componentType"]] if accessor.get("normalized") else 1)
    points = points * node.get("scale", [1, 1, 1]) + node.get("translation", [0, 0, 0])
    a, b, c = (points[faces[:, k]] for k in range(3))
    way = np.cross(b - a, c - a)
    way /= np.maximum(np.linalg.norm(way, axis=1), 1e-9)[:, None]
    # (axis, side, where): the face lies there or beyond and looks that way; the edges of the arch do not, and are seen from inside too.
    planes = [(0, -1, -33), (0, 1, 33), (2, -1, -37), (2, 1, 37), (1, 1, 22.5)] if node["name"] == "Ceiling" else [(0, -1, -17), (0, 1, 9), (2, 1, 91), (1, 1, 14.7)]
    return {i for axis, side, at in planes for i in np.flatnonzero((points[faces][:, :, axis] * side > at * side - .02).all(1) & (way[:, axis] * side > .9)).tolist()}


def cut(file, seen):
    data = file.read_bytes()
    size = struct.unpack_from("<I", data, 12)[0]
    doc, body = json.loads(data[20:20 + size]), bytearray(data[28 + size:])
    kinds, wide = {5120: "i1", 5121: "u1", 5122: "<i2", 5123: "<u2", 5125: "<u4", 5126: "<f4"}, {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
    used = {}

    def read(i):
        a = doc["accessors"][i]
        v, t, n = doc["bufferViews"][a["bufferView"]], np.dtype(kinds[a["componentType"]]), wide[a["type"]]
        start, step = v.get("byteOffset", 0) + a.get("byteOffset", 0), v.get("byteStride") or t.itemsize * n
        rows = np.frombuffer(bytes(body), np.uint8)[start:start + step * (a["count"] - 1) + t.itemsize * n]
        return np.lib.stride_tricks.as_strided(rows, (a["count"], t.itemsize * n), (step, 1)).copy().view(t)

    for node in doc["nodes"]:
        name = node["name"]
        views = [s[name] for s in seen if name in s]
        if not views:
            continue
        primitive = doc["meshes"][node["mesh"]]["primitives"][0]
        faces = read(primitive["indices"]).reshape(-1, 3)
        inside = {t for v in views for k in ("inn", "hall") for t in v[k]}
        seen_at_all = inside | {t for v in views for t in v["out"]}
        outside = outer(node, doc["accessors"][primitive["attributes"]["POSITION"]], read(primitive["attributes"]["POSITION"]), faces) & seen_at_all
        inside = seen_at_all - outside
        faces = faces[sorted(inside) + sorted(outside)]
        points, order = np.unique(faces, return_inverse=True)
        used[primitive["indices"]] = order.reshape(-1, 1).astype("<u2" if len(points) < 65536 else "<u4")
        for i in primitive["attributes"].values():
            used[i] = read(i)[points]
        node["extras"] = {"shell": len(inside)}
        print(f"{name:12} {len(views[0]) and views[0]['tris']:6} -> {len(inside):5} + {len(outside)} outside")
    # Every accessor again, one after the other, then the pictures.
    pictures = [i["bufferView"] for i in doc.get("images", [])]
    blobs = {i: bytes(body[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]) for i in pictures for v in [doc["bufferViews"][i]]}
    out, views = bytearray(), []

    def add(blob, **more):
        while len(out) % 4:
            out.append(0)
        views.append({"buffer": 0, "byteOffset": len(out), "byteLength": len(blob), **more})
        out.extend(blob)
        return len(views) - 1

    for i, a in enumerate(doc["accessors"]):
        rows = used.get(i)
        if rows is None:
            rows = read(i)
        a["count"] = len(rows)
        a.pop("byteOffset", None)
        if a["type"] == "SCALAR":
            a["componentType"] = {2: 5123, 4: 5125}[rows.dtype.itemsize]
            a["bufferView"] = add(rows.tobytes(), target=34963)
        else:
            width = rows.shape[1] * rows.dtype.itemsize
            step = -(-width // 4) * 4
            padded = np.zeros((len(rows), step), np.uint8)
            padded[:, :width] = np.ascontiguousarray(rows).view(np.uint8).reshape(len(rows), width)
            a["bufferView"] = add(padded.tobytes(), target=34962, byteStride=step)
        if "min" in a:
            a["min"], a["max"] = rows.min(0).tolist(), rows.max(0).tolist()
    for picture in doc.get("images", []):
        picture["bufferView"] = add(blobs[picture["bufferView"]])
    while len(out) % 4:
        out.append(0)
    doc["bufferViews"], doc["buffers"] = views, [{"byteLength": len(out)}]
    head = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    head += b" " * (-len(head) % 4)
    file.write_bytes(struct.pack("<4sII", b"glTF", 2, 28 + len(head) + len(out)) + struct.pack("<I4s", len(head), b"JSON") + head + struct.pack("<I4s", len(out), b"BIN\0") + out)
    print("BYTES", len(data), "->", file.stat().st_size)


if __name__ == "__main__":
    for file, seen in zip(FILES, look()):
        cut(file, seen)
