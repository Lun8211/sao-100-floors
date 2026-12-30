// 程序幾何工具：把多個帶頂點色的幾何合併成單一網格，減少繪製呼叫。
import * as T from '../floor-041/three.module.min.js';
import { mergeGeometries } from '../floor-010/vendor/utils/BufferGeometryUtils.js';
import { HALL } from './ground.js';
import { patchMaterial } from '../../shared/anime/patch-material.js';

const tmpC = new T.Color();

export function painted(geo, color) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  tmpC.set(color);
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = tmpC.r; c[i * 3 + 1] = tmpC.g; c[i * 3 + 2] = tmpC.b; }
  g.setAttribute('color', new T.BufferAttribute(c, 3));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
  return g;
}

export function merge(geos) {
  let n = 0;
  for (const g of geos) n += g.attributes.position.count;
  const p = new Float32Array(n * 3), nr = new Float32Array(n * 3), c = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    p.set(g.attributes.position.array, o * 3);
    nr.set(g.attributes.normal.array, o * 3);
    c.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(p, 3));
  out.setAttribute('normal', new T.BufferAttribute(nr, 3));
  out.setAttribute('color', new T.BufferAttribute(c, 3));
  out.computeBoundingSphere();
  return out;
}

const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), s = new T.Vector3(), v = new T.Vector3();

export class Kit {
  constructor() { this.parts = []; }
  add(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    const g = painted(geo.clone(), color);
    m4.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz));
    g.applyMatrix4(m4);
    this.parts.push(g);
    return this;
  }
  mesh(material) {
    const m = new T.Mesh(merge(this.parts), material);
    this.parts = [];
    return m;
  }
  get size() { return this.parts.length; }
}

export const G = {
  box: new T.BoxGeometry(1, 1, 1),
  cyl4o: new T.CylinderGeometry(0.5, 0.5, 1, 4, 1, true),
  cyl6: new T.CylinderGeometry(0.5, 0.5, 1, 6),
  cyl10: new T.CylinderGeometry(0.5, 0.5, 1, 10),
  cone4: new T.ConeGeometry(0.7071, 1, 4, 1, true),
  cone7: new T.ConeGeometry(0.5, 1, 7, 1, true),
  ico: new T.IcosahedronGeometry(0.5, 0),
  ico1: new T.IcosahedronGeometry(0.5, 1),
  dodec: new T.DodecahedronGeometry(0.5, 0),
  octa: new T.OctahedronGeometry(0.5, 0),
};

/** 上緣倒角的石塊：原點在底面中心，頂面四邊各收 c 公尺；不含底面，18 個三角形 */
export function cutStone(w, h, d, c = 0.05) {
  const ring = (y, k) => [[-w / 2 + k, y, d / 2 - k], [w / 2 - k, y, d / 2 - k], [w / 2 - k, y, -d / 2 + k], [-w / 2 + k, y, -d / 2 + k]];
  const [a, b, t] = [ring(0, 0), ring(h - c, 0), ring(h, c)], pos = [];
  const quad = (p, q, r, s) => pos.push(...p, ...q, ...r, ...p, ...r, ...s);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(a[i], a[j], b[j], b[i]); quad(b[i], b[j], t[j], t[i]); }
  quad(...t);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}

// 屋頂：三角柱
export const roofGeo = (() => {
  const sh = new T.Shape();
  sh.moveTo(-0.5, 0); sh.lineTo(0.5, 0); sh.lineTo(0, 0.5); sh.lineTo(-0.5, 0);
  const g = new T.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return g;
})();

export function arch(radius, tube, color, kit, x, y, z, ry = 0) {
  kit.add(new T.TorusGeometry(radius, tube, 5, 12, Math.PI), color, x, y, z, 0, ry, 0);
}

// 柔光點貼圖（canvas 產生，無外部檔案）
export function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.25, 'rgba(255,255,255,.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  return t;
}

// 貼地的光紋、陰影與預兆：離地 3 公分，深度測試照常，才會在鞋底下而不是蓋在鞋子上
export const LIFT = 0.03;
export const onFloor = (material) => Object.assign(material, { depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
// 圓廳用的平面圓片：中央池比外圈高一階，分兩片鋪；size 為貼圖涵蓋的邊長，原點在廳心地形高度
export function hallDisc(radius, size = radius * 2) {
  const g = mergeGeometries([new T.RingGeometry(0.01, HALL.step, 40).translate(0, 0, HALL.inner + LIFT), new T.RingGeometry(HALL.step, radius, 40).translate(0, 0, HALL.outer + LIFT)]), { position: p, uv } = g.attributes;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / size + 0.5, p.getY(i) / size + 0.5);
  return g.rotateX(-Math.PI / 2);
}

// 接觸軟陰影：共用徑向漸層材質；blobShadow 掛在會動的物件下，blobField 把靜物腳下的陰影合成一個網格
let blobMat = null;
export function blobMaterial() {
  if (!blobMat) {
    // alphaMap 取綠色通道：中心白（深影）往外漸黑（透明）
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64);
    g.addColorStop(0, '#f2f2f2'); g.addColorStop(0.45, '#d8d8d8'); g.addColorStop(0.62, '#787878'); g.addColorStop(0.82, '#303030'); g.addColorStop(1, '#000000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    blobMat = new T.MeshBasicMaterial({ color: '#0a1006', alphaMap: new T.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
  }
  return blobMat;
}
export function blobShadow(size = 1.6) {
  const m = new T.Mesh(new T.PlaneGeometry(size, size).rotateX(-Math.PI / 2), blobMaterial()); m.position.y = 0.22; m.name = 'blob'; m.renderOrder = 1;
  return m;
}
export function blobField(pts, heightAt, name = 'blob-field') {
  const gs = pts.map(([x, y, sx, sz = sx, ry = 0]) => { const g = new T.PlaneGeometry(sx, sz).rotateX(-Math.PI / 2); g.rotateY(ry); g.translate(x, heightAt(x, y) + 0.42, -y); return g; });
  const m = new T.Mesh(mergeGeometries(gs), blobMaterial()); m.name = name; m.renderOrder = 1;
  return m;
}

// 石廳裡主角腳邊的地面亮一些，深色衣服才不會融進暗的地板：直接加在地面材質上，不多一盞燈也不多一次繪製。
// 只給 worldMaterial 的材質（要有 vW2、vN2）；值是主角的 x、z 與強度，由 world.js 每幀設定
export const heroPool = { value: new T.Vector4() };
export function poolLight(material) {
  return patchMaterial(material, 'hero-pool', (sh) => {
    if (!sh.fragmentShader.includes('vW2')) return;
    sh.uniforms.heroPool = heroPool;
    sh.fragmentShader = 'uniform vec4 heroPool;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `if (heroPool.w > 0. && vN2.y > .6) { vec2 d = vW2.xz - heroPool.xy; outgoingLight += (diffuseColor.rgb * vec3(.5, .56, .56) + vec3(.012, .024, .026)) * heroPool.w * exp(-dot(d, d) / 30.); }
#include <opaque_fragment>`);
  });
}
