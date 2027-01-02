"""第 85 層手機：算出遠處建築各方向看得到的三角形，寫成 docs/demos/floor-085/models/far-tris.json。

建築模型（models/bld_*_low.glb）改過後要重跑：python scripts/bake_floor_085_far.py
做法：把每個三角形塗成不同顏色，從 25–120 公尺外、鏡頭高 0–20 公尺繞一圈拍照，數每個三角形出現過幾個像素。
"""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs/demos/floor-085/models/far-tris.json"

BAKE = r"""async () => {
  const T = await import(new URL('../floor-041/three.module.min.js', location.href).href), N = 900, SECTORS = 8, AZ = 96, MIN = 3, out = {};
  const r = new T.WebGLRenderer({ antialias: false }), rt = new T.WebGLRenderTarget(N, N), buf = new Uint8Array(N * N * 4);
  const kinds = {}; for (const b of __f085.blds.placed) if (/^(house-a|house-b|shop|inn)$/.test(b.kind)) kinds[b.kind] ||= b;
  for (const b of Object.values(kinds)) {
    const root = b.g.clone(true); root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.set(1, 1, 1); root.visible = true; root.updateMatrixWorld(true);
    const scene = new T.Scene(), parts = [], box = new T.Box3(); scene.background = new T.Color(0, 0, 0); let id = 1;
    root.traverse((o) => {
      if (!o.isMesh || !o.visible || /^COL_/.test(o.name) || o.material.transparent) return;
      const G = o.geometry, idx = G.index, n = idx.count / 3, pos = new Float32Array(n * 9), col = new Float32Array(n * 9), v = new T.Vector3();
      for (let i = 0; i < n * 3; i++) {
        v.fromBufferAttribute(G.attributes.position, idx.getX(i)).applyMatrix4(o.matrixWorld); box.expandByPoint(v); v.toArray(pos, i * 3);
        const q = id + Math.floor(i / 3); col.set([(q & 255) / 255, ((q >> 8) & 255) / 255, ((q >> 16) & 255) / 255], i * 3);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('tint', new T.BufferAttribute(col, 3));
      const m = new T.Mesh(g, new T.ShaderMaterial({ side: o.material.side, glslVersion: T.GLSL3,
        vertexShader: 'in vec3 tint; flat out vec3 c; void main() { c = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'flat in vec3 c; out vec4 o; void main() { o = vec4(c, 1.0); }' }));
      m.frustumCulled = false; scene.add(m); G.boundingSphere || G.computeBoundingSphere();
      if (n > 100) parts.push({ name: o.name, first: id, n, inv: o.matrixWorld.clone().invert(), center: G.boundingSphere.center });
      id += n;
    });
    const seen = parts.map((p) => Array.from({ length: SECTORS }, () => new Uint8Array(p.n))), cen = box.getCenter(new T.Vector3()), R = box.getSize(new T.Vector3()).length() / 2, count = new Uint32Array(id), at = new T.Vector3();
    for (const d of [25, 50, 120]) for (const h of [0.3, 4, 10, 20]) for (let a = 0; a < AZ; a++) {
      const an = (a + 0.5) / AZ * Math.PI * 2, cam = new T.PerspectiveCamera(2 * Math.asin(R / d) * 180 / Math.PI, 1, 1, 400);
      cam.position.set(cen.x + Math.sin(an) * d, box.min.y + h, cen.z + Math.cos(an) * d); cam.lookAt(cen);
      r.setRenderTarget(rt); r.render(scene, cam); r.readRenderTargetPixels(rt, 0, 0, N, N, buf); count.fill(0);
      for (let i = 0; i < buf.length; i += 4) count[buf[i] | buf[i + 1] << 8 | buf[i + 2] << 16]++;
      parts.forEach((p, k) => {
        // 執行時用同一套算法選方向：鏡頭在網格座標裡繞包圍球中心的方位；兩側各多算 15 度
        at.copy(cam.position).applyMatrix4(p.inv).sub(p.center); const u = Math.atan2(at.x, at.z) / (Math.PI * 2) * SECTORS;
        const S = new Set([-1, 0, 1].map((w) => ((Math.floor(u + w / 3) % SECTORS) + SECTORS) % SECTORS));
        for (let t = 0; t < p.n; t++) if (count[p.first + t] >= MIN) for (const s of S) seen[k][s][t] = 1;
      });
    }
    parts.forEach((p, k) => {
      out[p.name] = { tris: p.n, seen: seen[k].map((m) => { const bits = new Uint8Array(Math.ceil(p.n / 8)); m.forEach((v, t) => { if (v) bits[t >> 3] |= 1 << (t & 7); }); return btoa(String.fromCharCode(...bits)); }) };
      console.log(p.name, p.n, seen[k].map((m) => m.reduce((a, v) => a + v, 0)).join(' '));
    });
  }
  return out;
}"""


class Quiet(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript"}

    def log_message(self, *args):
        pass


def main():
    srv = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=str(ROOT / "docs")))
    Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
        page = b.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True).new_page()
        page.on("console", lambda m: m.type == "log" and print(m.text))
        page.goto(f"http://127.0.0.1:{srv.server_port}/demos/floor-085/index.html?nologin&nofar&dynres=0")
        page.wait_for_function("window.__f085 && window.__f085.ready", timeout=180000)
        page.set_default_timeout(0)
        data = page.evaluate(BAKE)
        b.close()
    OUT.write_text(json.dumps(data, separators=(",", ":")) + "\n", encoding="utf-8", newline="\n")
    print(OUT, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
