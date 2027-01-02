// style-kit.js — 三城共用的裝飾幾何與合批工具（全部程序化，不載模型檔）。
// 先把每一件東西收進清單，最後「同形狀＋同材質」合成一個 InstancedMesh，一種形狀只花一次繪製。
// 形狀一律是單位尺寸：標 base 的底在 y=0、高 1；其餘置中。尺寸由 put() 的 size 決定。
const TAU = Math.PI * 2;

/** 把多個小幾何併成一個（只留 position／normal）。 */
function fuse(THREE, list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g)), n = parts.reduce((s, g) => s + g.attributes.position.count, 0);
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
  for (const g of parts) { P.set(g.attributes.position.array, o); N.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return out;
}
/** 沿 2D 折線（x,y,半寬）拉出有厚度的飾帶：渦卷、破山花、捲草都用它。 */
function ribbon(THREE, pts, depth) {
  const L = [], R = [], P = [], I = [];
  pts.forEach(([x, y, w], i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l; L.push([x + nx * w, y + ny * w]); R.push([x - nx * w, y - ny * w]); });
  const h = depth / 2, quad = (a, b, c, d) => { const o = P.length / 3; P.push(...a, ...b, ...c, ...d); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  for (let i = 1; i < pts.length; i++) {
    const [a, b, c, d] = [L[i - 1], L[i], R[i], R[i - 1]];
    quad([...d, h], [...c, h], [...b, h], [...a, h]); quad([...a, -h], [...b, -h], [...c, -h], [...d, -h]);
    quad([...a, h], [...b, h], [...b, -h], [...a, -h]); quad([...d, -h], [...c, -h], [...c, h], [...d, h]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
const curl = (cx, cy, r0, r1, a0, turns, w, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, a = a0 + turns * TAU * t, r = r0 + (r1 - r0) * t; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, w * (1 - .45 * t)]; });
const mirror = (THREE, g) => { const c = g.clone(), p = c.attributes.position, n = c.attributes.normal; for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); } for (const a of [p, n]) for (let i = 0; i < a.count; i += 3) for (let k = 0; k < 3; k++) { const t = a.array[(i + 1) * 3 + k]; a.array[(i + 1) * 3 + k] = a.array[(i + 2) * 3 + k]; a.array[(i + 2) * 3 + k] = t; } return c; };

import { faceShade } from './world-patina.js';
export function styleShapes(THREE, lo = false) { // lo：省電檔與手機的低面數版，輪廓相同
  const lathe = (pts, seg = 10) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const slab = (draw, depth, seg = 10) => { const s = new THREE.Shape(); draw(s); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: seg }).translate(0, 0, -depth / 2); };
  const solid = (v, f) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(f.flat().flatMap((i) => v[i]), 3)); g.computeVertexNormals(); return g; };
  return {
    box: () => new THREE.BoxGeometry(1, 1, 1),
    pane: () => new THREE.PlaneGeometry(1, 1),
    cyl: () => new THREE.CylinderGeometry(1, 1, 1, lo ? 5 : 14).translate(0, .5, 0), // base
    drum: () => new THREE.CylinderGeometry(1, 1, 1, lo ? 8 : 28).translate(0, .5, 0), // base，大圓塔
    taper: () => new THREE.CylinderGeometry(.86, 1.08, 1, lo ? 8 : 24).translate(0, .5, 0), // base，收分塔身
    cone: () => new THREE.ConeGeometry(1, 1, lo ? 7 : 16).translate(0, .5, 0), // base
    pyr: () => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, .5, 0), // base，方錐
    ball: () => (lo ? new THREE.SphereGeometry(1, 6, 4) : new THREE.SphereGeometry(1, 12, 9)),
    dome: () => new THREE.SphereGeometry(1, lo ? 8 : 24, lo ? 4 : 10, 0, TAU, 0, Math.PI / 2), // base
    ribs: () => fuse(THREE, Array.from({ length: 8 }, (_, i) => new THREE.TorusGeometry(1.01, .035, lo ? 3 : 4, lo ? 5 : 12, Math.PI / 2).rotateY(i / 8 * TAU))), // 圓頂金肋
    ring: () => new THREE.TorusGeometry(1, .07, lo ? 3 : 6, lo ? 10 : 40).rotateX(Math.PI / 2),
    prism: () => solid([[-.5, 0, .5], [.5, 0, .5], [.5, 1, 0], [-.5, 1, 0], [.5, 0, -.5], [-.5, 0, -.5]], [[0, 1, 2], [0, 2, 3], [4, 5, 3], [4, 3, 2], [1, 4, 2], [5, 0, 3]]), // base，屋脊沿 x
    gable: () => solid([[-.5, 0, .5], [.5, 0, .5], [0, 1, .5], [-.5, 0, -.5], [.5, 0, -.5], [0, 1, -.5]], [[0, 1, 2], [4, 3, 5], [1, 4, 5], [1, 5, 2], [3, 0, 2], [3, 2, 5]]), // base，三角山花朝 z
    mansard: () => { // base，曲線折面屋頂：下段陡、上段緩
      const L = [[.5, 0], [.44, .16], [.4, .5], [.375, .92], [.39, .94], [.39, 1]], P = [], I = [];
      for (let i = 1; i < L.length; i++) for (const [ax, az, bx, bz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) { const [r0, y0] = L[i - 1], [r1, y1] = L[i], o = P.length / 3; P.push(ax * r0, y0, az * r0, bx * r0, y0, bz * r0, bx * r1, y1, bz * r1, ax * r1, y1, az * r1); I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
      const o = P.length / 3, r = .39; P.push(-r, 1, r, r, 1, r, r, 1, -r, -r, 1, -r); I.push(o, o + 1, o + 2, o, o + 2, o + 3);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals(); return f; },
    column: () => lathe([[.62, 0], [.62, .025], [.55, .045], [.5, .06], [.49, .3], [.45, .7], [.41, .9], [.48, .915], [.42, .93], [.58, .975], [.6, 1], [0, 1]], lo ? 5 : 14), // base，含柱礎柱頭，半徑約 .5
    baluster: () => lathe([[.5, 0], [.5, .1], [.26, .16], [.52, .36], [.3, .62], [.2, .8], [.48, .9], [.48, 1], [0, 1]], lo ? 4 : 7), // base
    balusterLo: () => new THREE.LatheGeometry([[.42, 0], [.2, .14], [.46, .38], [.18, .8], [.44, 1]].map(([r, y]) => new THREE.Vector2(r, y)), lo ? 3 : 5), // base，屋頂與遠處用
    urn: () => lathe([[.3, 0], [.3, .06], [.12, .14], [.16, .2], [.42, .46], [.46, .62], [.3, .74], [.36, .8], [.12, .9], [0, 1]], lo ? 4 : 8), // base
    finial: () => lathe([[.34, 0], [.34, .1], [.14, .2], [.3, .42], [.12, .62], [.05, .8], [0, 1]], lo ? 4 : 8), // base
    statue: () => fuse(THREE, [ // base：披袍立像，高 1
      lathe([[.21, 0], [.2, .06], [.16, .3], [.13, .5], [.16, .66], [.15, .78], [.05, .83], [0, .84]], lo ? 5 : 9).scale(1, 1, .78), new THREE.SphereGeometry(.066, 8, 7).translate(.012, .905, .012),
      new THREE.CylinderGeometry(.03, .04, .34, 6).rotateZ(-.95).translate(.22, .78, .03), new THREE.CylinderGeometry(.034, .04, .3, 6).rotateZ(.3).rotateX(-.35).translate(-.16, .6, .07),
      new THREE.SphereGeometry(.15, 7, 6).scale(.8, 1.5, .5).translate(-.06, .42, -.1)]),
    arch: () => slab((s) => { s.absarc(0, 0, 1, 0, Math.PI, false); s.absarc(0, 0, .82, Math.PI, 0, true); }, 1, lo ? 6 : 14), // 半圓拱圈，外徑 1
    ogive: () => slab((s) => { // 尖拱圈：兩弧交於 (0,1.35)
      const N = lo ? 5 : 9, arc = (k) => Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [k * (1 - t * t * .42 - t * .58), 1.35 * k * Math.sin(t * Math.PI / 2) ** .92]; });
      const o = arc(1), n = arc(.8); s.moveTo(...o[0]); for (const p of o.slice(1)) s.lineTo(...p); for (const p of o.slice(0, -1).reverse()) s.lineTo(-p[0], p[1]); for (const p of n) s.lineTo(-p[0], p[1]); for (const p of n.slice(0, -1).reverse()) s.lineTo(...p); }, 1),
    lancet: () => new THREE.ShapeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(.5, .55); s.quadraticCurveTo(.46, .84, 0, 1); s.quadraticCurveTo(-.46, .84, -.5, .55); return s; })(), lo ? 4 : 6), // base，尖拱窗面
    roundPane: () => new THREE.ShapeGeometry((() => { const s = new THREE.Shape(); s.moveTo(-.5, 0); s.lineTo(.5, 0); s.lineTo(.5, .7); s.absellipse(0, .7, .5, .3, 0, Math.PI, false); return s; })(), lo ? 6 : 10), // base，圓拱窗面
    arcade: () => slab((s) => { s.moveTo(-.5, 0); s.lineTo(-.5, 1); s.lineTo(.5, 1); s.lineTo(.5, 0); s.lineTo(.36, 0); s.lineTo(.36, .58); s.absellipse(0, .58, .36, .3, 0, Math.PI, false); s.lineTo(-.36, 0); }, 1, lo ? 5 : 12), // base，開圓拱的牆片
    volute: () => { const b = [...Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [-.5 + t * .62, .02 + .62 * t * t, .1 - .02 * t]; }), ...curl(.12, .82, .2, .05, -1.1, 1.25, .075, lo ? 4 : 14)]; if (lo) b.splice(1, 1), b.splice(2, 1), b.splice(3, 1); return fuse(THREE, [ribbon(THREE, b, 1), ribbon(THREE, curl(-.5, .16, .16, .04, -1.57, -1.1, .06, lo ? 4 : 9), 1)]); }, // base：渦卷扶壁
    broken: () => { const half = ribbon(THREE, [[-1, 0, .06], [-.82, .05, .07], [-.62, .2, .075], [-.46, .42, .075], ...curl(-.36, .5, .17, .035, 2.8, -1.15, .07, lo ? 7 : 12)], 1); return fuse(THREE, [half, mirror(THREE, half)]); }, // base：破山花
    segment: () => slab((s) => { s.moveTo(-1, 0); s.quadraticCurveTo(0, .78, 1, 0); s.lineTo(.8, 0); s.quadraticCurveTo(0, .54, -.8, 0); }, 1, lo ? 6 : 10), // base：弧形山花
    shell: () => { // base：扇貝，朝 +z
      const n = lo ? 6 : 14, P = [], I = []; P.push(0, 0, .1); for (let i = 0; i <= n; i++) { const a = Math.PI * (.06 + .88 * i / n), up = i % 2, r = up ? 1 : .9; P.push(Math.cos(a) * r * .55, Math.sin(a) * r * .55, up ? .34 : .16, Math.cos(a) * r, Math.sin(a) * r, up ? .16 : .02); }
      for (let i = 0; i < n; i++) { const a = 1 + i * 2; I.push(0, a, a + 2, a, a + 1, a + 3, a, a + 3, a + 2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals(); if (lo) return fuse(THREE, [f, new THREE.OctahedronGeometry(.17).translate(0, .02, .12)]); return fuse(THREE, [f, new THREE.SphereGeometry(.16, 7, 6).translate(0, .02, .12), ribbon(THREE, curl(-.24, -.04, .24, .04, 0, -1.2, .06, 9), .2), ribbon(THREE, curl(.24, -.04, .24, .04, Math.PI, 1.2, .06, 9), .2)]); },
    rocaille: () => fuse(THREE, [ // 不對稱貝殼渦卷：左高右低，洛可可的招牌
      ribbon(THREE, [[-1, -.12, .04], [-.7, .1, .07], [-.35, .42, .085], ...curl(-.14, .62, .26, .04, 2.5, -1.2, .08, lo ? 5 : 12)], .5), ribbon(THREE, [[1, -.2, .035], [.72, -.06, .06], [.4, .1, .075], ...curl(.24, .24, .2, .04, .6, 1.2, .065, lo ? 4 : 11)], .5),
      ...(lo ? [] : [ribbon(THREE, [[-.62, .14, .03], [-.66, .42, .05], [-.5, .66, .02]], .3)]), ...(lo ? [] : [ribbon(THREE, [[.52, .06, .03], [.66, .28, .045], [.56, .46, .02]], .3)]), lo ? new THREE.OctahedronGeometry(.14).translate(.02, .2, .1) : new THREE.SphereGeometry(.13, 8, 6).translate(.02, .2, .1)]),
    bombe: () => { // base：鵝胸鐵欄，寬 1 高 1，肚子朝 +z
      const prof = [[0, 0], [.16, .1], [.3, .3], [.24, .52], [.08, .76], [.05, 1]], P = [], I = [], w = .016;
      for (let i = 0; i <= (lo ? 4 : 8); i++) { const x = -.48 + i * (lo ? .24 : .12); prof.forEach(([z, y], k) => { const o = P.length / 3; P.push(x - w, y, z, x + w, y, z); if (k) I.push(o - 2, o - 1, o + 1, o - 2, o + 1, o); }); }
      for (const [z, y] of [[.05, 1], [.29, .34], [0, .03]]) { const o = P.length / 3; P.push(-.5, y - .03, z, .5, y - .03, z, .5, y + .03, z, -.5, y + .03, z); I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g; },
    swag: () => { const g = ribbon(THREE, Array.from({ length: lo ? 5 : 9 }, (_, i) => { const t = i / (lo ? 4 : 8) * 2 - 1; return [t * .5, -.5 * (1 - t * t), .06 + .1 * (1 - t * t)]; }), .16); return g; },
    drape: () => { // 布幔：寬 1 高 1（頂在 0），直褶
      const n = lo ? 8 : 16, P = [], I = []; for (let i = 0; i <= n; i++) { const x = i / n - .5, z = .05 * Math.cos(i * Math.PI); P.push(x, 0, z, x * .94, -1, z * 1.6); if (i) { const o = i * 2; I.push(o - 2, o - 1, o + 1, o - 2, o + 1, o); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals(); return f; },
    leaf: () => new THREE.IcosahedronGeometry(1, lo ? 0 : 1),
    cypress: () => lathe([[0, 0], [.55, .05], [.62, .2], [.48, .55], [.22, .85], [0, 1]], lo ? 5 : 8), // base
  };
}

// 細雕件離鏡頭太遠就不畫：每個 kit 把小件收在 detail 群組，鏡頭離該區外緣超過 reach 公尺即關閉（留 12m 緩衝防閃爍）。
const DETAIL = new Set(['shell', 'rocaille', 'volute', 'swag', 'bombe', 'broken', 'balusterLo', 'baluster', 'finial', 'urn', 'ogive', 'segment', 'arch', 'ribs', 'leaf', 'drape', 'ring', 'statue', 'arcade', 'lancet', 'roundPane', 'cypress']);
const gates = [];
// 合併網格用的材質：複製一份開頂點色；自發光材質維持原件，閃爍動畫才接得到
const tintedOf = new WeakMap();
const tinted = (m) => { if (m.emissive?.getHex() && m.emissiveIntensity > 0) return m; let t = tintedOf.get(m); if (!t) { t = m.clone(); t.vertexColors = true; t.onBeforeCompile = m.onBeforeCompile; t.customProgramCacheKey = () => m.customProgramCacheKey() + '-baked'; tintedOf.set(m, t); } return t; };
const massGates = []; // 遠景量體：手機幾何檔離城區很遠時，整城只畫一張只剩大塊與大窗的網格
const rectGap = (b, x, z) => Math.hypot(Math.max(b.lo[0] - x, 0, x - b.hi[0]), Math.max(b.lo[1] - z, 0, z - b.hi[1]));
/** 遠看仍讀得出輪廓的件才進遠景量體：夠厚的大塊，或夠大的單面窗。tris 為該形狀面數。 */
export function readsFar([a, b, c], tris) { const s = [a, b, c].map(Math.abs).sort((p, q) => q - p); return tris <= 2 ? s[1] >= 1.1 && s[2] >= .8 : tris <= 90 && s[0] * s[1] >= 6 && s[2] >= .9; }
export function updateStyleGates(camera) {
  for (const g of massGates) { const far = rectGap(g.box, camera.position.x, camera.position.z) > (g.mass.visible ? g.far - 12 : g.far); if (far === g.mass.visible) continue; g.mass.visible = far; g.near.visible = !far; }
   for (const g of gates) { const d = Math.hypot(camera.position.x - g.x, camera.position.z - g.z) - g.r; g.node.visible = d < (g.node.visible ? g.reach + 12 : g.reach); } }

const itemBounds = (items, b = { lo: [1e9, 1e9], hi: [-1e9, -1e9] }) => { for (const { p } of items) for (const [k, v] of [[0, p[0]], [1, p[2]]]) { b.lo[k] = Math.min(b.lo[k], v); b.hi[k] = Math.max(b.hi[k], v); } return b; };
/** 把零件依位置分成四區（0–3，以整批中心為界），回傳分組函式；件件都在、不重複。 */
export function quadrants(items) {
  const { lo, hi } = itemBounds(items), cx = (lo[0] + hi[0]) / 2, cz = (lo[1] + hi[1]) / 2;
  return (list) => { const out = [[0, []], [1, []], [2, []], [3, []]]; for (const it of list) out[(it.p[0] >= cx ? 1 : 0) + (it.p[2] >= cz ? 2 : 0)][1].push(it); return out; };
}

export function createStyleKit(THREE, group, mats, { eco = false } = {}) {
  const lists = new Map(), shapes = styleShapes(THREE, eco), dummy = new THREE.Object3D(), col = new THREE.Color();
  dummy.rotation.order = 'YXZ';
  const at = (b, ox, oy, oz) => { const c = Math.cos(b.ry || 0), s = Math.sin(b.ry || 0); return [b.x + ox * c + oz * s, (b.y || 0) + oy, b.z - ox * s + oz * c]; };
  const kit = {
    at,
    /** 在 base（x,y,z,ry）的本地座標放一件：shape／材質／偏移／尺寸／顏色／額外旋轉。 */
    put(shape, mat, b, off, size, color = 0xffffff, ry = 0, rx = 0, rz = 0) {
      const key = shape + '|' + mat; let l = lists.get(key); if (!l) lists.set(key, l = []);
      l.push({ p: at(b, ...off), s: size, c: color, ry: (b.ry || 0) + ry, rx, rz });
    },
    /** 直線欄杆：矮柱＋壓頂＋墩柱，a、b 為 [x,y,z]。 */
    balustrade(mat, a, b, { h = .95, gap = eco ? 1.0 : .42, pier = 4.2, color = 0xffffff, urn = null, urnColor = color, r = .3, lo = false } = {}) {
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]); if (len < .3) return;
      const ry = Math.atan2(-(b[2] - a[2]), b[0] - a[0]), o = { x: 0, y: 0, z: 0, ry: 0 }, L = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const m = L(.5), tilt = Math.atan2(b[1] - a[1], len), hyp = Math.hypot(len, b[1] - a[1]), n = Math.max(2, Math.round(len / gap)), k = Math.max(1, Math.round(len / pier));
      kit.put('box', mat, o, [m[0], m[1] + h - .06, m[2]], [hyp + .1, .13, r + .06], color, ry, 0, tilt); kit.put('box', mat, o, [m[0], m[1] + .07, m[2]], [hyp + .1, .14, r], color, ry, 0, tilt);
      for (let i = 0; i < n; i++) { const p = L((i + .5) / n); kit.put(lo ? 'balusterLo' : 'baluster', mat, o, [p[0], p[1] + .12, p[2]], [.2, h - .24, .2], color); }
      for (let i = 0; i <= k; i++) { const p = L(i / k); kit.put('box', mat, o, [p[0], p[1] + h * .54, p[2]], [r + .14, h * 1.08, r + .14], color, ry); if (urn && i % urn === 0) kit.put('urn', mat, o, [p[0], p[1] + h * 1.08, p[2]], [.62, .95, .62], urnColor); }
    },
    /**
     * 單件少、種類多的建物用：同材質的所有零件合併成一張頂點色網格。
     * 每種材質最多三張：投影的主體、不投影的薄件、近看才開的細雕；draw call 由「形狀 × 材質」降為「材質」。
     */
    bake({ reach = 0, ecoReach = reach * .18, noShadow = [], receive = true, cast = true, far = 0 } = {}) {
      const buckets = new Map(), geos = {}, v = new THREE.Vector3(), nm = new THREE.Matrix3(), lo = [1e9, 1e9], hi = [-1e9, -1e9], details = new Map(); let calls = 0;
      const quads = eco && reach > 0 ? quadrants([...lists].filter(([key]) => DETAIL.has(key.split('|')[0])).flatMap(([, items]) => items)) : null; // 手機幾何檔：細雕分四區，鏡頭背後與較遠的區不畫
      for (const [key, all] of lists) { const [shape, mat] = key.split('|'), fine = reach > 0 && DETAIL.has(shape), slim = noShadow.includes(shape), g = geos[shape] ??= shapes[shape](), n = g.attributes.position.count, k = g.index ? g.index.count : n;
        for (const [cell, items] of fine && quads ? quads(all) : [[0, all]]) { if (!items.length) continue; const id = `${mat}|${fine ? 'fine' + cell : slim ? 'slim' : 'body'}`; let b = buckets.get(id); if (!b) buckets.set(id, b = { mat, fine, cell, slim: slim || fine, list: [], nv: 0, ni: 0 }); b.list.push([g, items]); b.nv += n * items.length; b.ni += k * items.length; } }
      const near = eco && far > 0 ? new THREE.Group() : null, mass = near && { mat: null, list: [], nv: 0, ni: 0, slim: true, cell: 0 };
      if (near) { near.name = 'style-near'; group.add(near);
        for (const [key, all] of lists) { const g = geos[key.split('|')[0]], mt = mats[key.split('|')[1]]; if (mt.transparent || (mt.emissiveIntensity > 0 && mt.emissive?.getHex())) continue; const n = g.attributes.position.count, k = g.index ? g.index.count : n, items = all.filter((it) => readsFar(it.s, k / 3)); if (items.length) { mass.list.push([g, items]); mass.nv += n * items.length; mass.ni += k * items.length; } } }
      for (const b of mass?.nv ? [...buckets.values(), mass] : buckets.values()) {
        const P = new Float32Array(b.nv * 3), N = new Float32Array(b.nv * 3), C = new Float32Array(b.nv * 3), I = b.nv > 65535 ? new Uint32Array(b.ni) : new Uint16Array(b.ni); let o = 0, q = 0;
        for (const [g, items] of b.list) { const gp = g.attributes.position, gn = g.attributes.normal, gi = g.index; for (const it of items) { lo[0] = Math.min(lo[0], it.p[0]); hi[0] = Math.max(hi[0], it.p[0]); lo[1] = Math.min(lo[1], it.p[2]); hi[1] = Math.max(hi[1], it.p[2]);
          dummy.position.set(...it.p); dummy.rotation.set(it.rx, it.ry, it.rz); dummy.scale.set(...it.s); dummy.updateMatrix(); nm.getNormalMatrix(dummy.matrix); const flip = dummy.matrix.determinant() < 0; col.setHex(it.c);
          for (let i = 0; i < gp.count; i++) { const w = (o + i) * 3; v.fromBufferAttribute(gp, i).applyMatrix4(dummy.matrix); P[w] = v.x; P[w + 1] = v.y; P[w + 2] = v.z; v.fromBufferAttribute(gn, i).applyMatrix3(nm).normalize(); N[w] = v.x; N[w + 1] = v.y; N[w + 2] = v.z; const k = it.s[0] < 2.2 && it.s[2] < 2.2 && it.s[1] > .5 && v.x * v.x + v.z * v.z > .3 ? faceShade(v.x, v.z) : 1; C[w] = col.r * k; C[w + 1] = col.g * k; C[w + 2] = col.b * k; } // 柱、墩、小構件：背光面到受光面的明暗倍率
          const n = gi ? gi.count : gp.count; for (let i = 0; i < n; i += 3) { const a = gi ? gi.getX(i) : i, e = gi ? gi.getX(i + 1) : i + 1, f = gi ? gi.getX(i + 2) : i + 2; I[q++] = o + a; I[q++] = o + (flip ? f : e); I[q++] = o + (flip ? e : f); } o += gp.count; } }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
        if (b === mass) { const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: .85, side: THREE.DoubleSide })); m.name = 'style-far'; m.visible = false; m.matrixAutoUpdate = false; m.userData.noMerge = true; group.add(m); group.updateWorldMatrix(true, false); const e = group.matrixWorld.elements; massGates.push({ near, mass: m, far, box: { lo: [lo[0] + e[12], lo[1] + e[14]], hi: [hi[0] + e[12], hi[1] + e[14]] } }); continue; }
        const m = new THREE.Mesh(g, tinted(mats[b.mat])); m.castShadow = cast && !b.slim && !mats[b.mat].transparent && !(eco && ['gold', 'pearl', 'glass', 'iron', 'stucco', 'figure'].includes(b.mat)); // eco 只留主體材質投陰影 m.receiveShadow = receive; m.name = 'style-baked-' + b.mat; m.matrixAutoUpdate = false; m.userData.noMerge = true;
        if (b.fine && !details.has(b.cell)) { const d = new THREE.Group(); d.name = 'style-detail'; group.add(d); details.set(b.cell, { node: d, box: quads ? itemBounds([]) : { lo, hi } }); }
        const d = b.fine ? details.get(b.cell) : null; if (d && quads) for (const [, items] of b.list) itemBounds(items, d.box); (d ? d.node : near && !(mats[b.mat].emissiveIntensity > 0 && mats[b.mat].emissive?.getHex()) ? near : group).add(m); calls++; // 會發光的窗燈留在外面，夜景遠看不熄
      }
      if (details.size) { group.updateWorldMatrix(true, false); const e = group.matrixWorld.elements; for (const { node, box: { lo: a, hi: z } } of details.values()) gates.push({ node, x: (a[0] + z[0]) / 2 + e[12], z: (a[1] + z[1]) / 2 + e[14], r: Math.hypot(z[0] - a[0], z[1] - a[1]) / 2, reach: !eco ? reach : quads ? Math.max(ecoReach, 30) : ecoReach }); }
      for (const k in geos) geos[k].dispose(); lists.clear(); return calls;
    },
    flush({ reach = 0, ecoReach = reach * .18, noShadow = ['pane', 'roundPane', 'lancet', 'baluster', 'balusterLo', 'bombe', 'swag'], receive = true, cast = true, bake = false, far = 0 } = {}) {
      if (bake) return kit.bake({ reach, ecoReach, noShadow, receive, cast, far });
      let calls = 0, detail = null, lo = [1e9, 1e9], hi = [-1e9, -1e9]; // reach > 0 才啟用裁切
      for (const [key, items] of lists) {
        const [shape, mat] = key.split('|'), m = new THREE.InstancedMesh(shapes[shape](), mats[mat], items.length);
        if (reach && !detail) { detail = new THREE.Group(); detail.name = 'style-detail'; group.add(detail); }
        items.forEach((it, i) => { for (const [k, v] of [[0, it.p[0]], [1, it.p[2]]]) { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); } dummy.position.set(...it.p); dummy.rotation.set(it.rx, it.ry, it.rz); dummy.scale.set(...it.s); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); m.setColorAt(i, col.set(it.c)); });
        m.castShadow = cast && !noShadow.includes(shape) && !mats[mat].transparent && !(eco && DETAIL.has(shape)); m.receiveShadow = receive; m.name = 'style-' + key; m.matrixAutoUpdate = false; m.userData.noMerge = true; (detail && DETAIL.has(shape) ? detail : group).add(m); calls++;
      }
      if (detail) { group.updateWorldMatrix(true, false); const e = group.matrixWorld.elements; gates.push({ node: detail, x: (lo[0] + hi[0]) / 2 + e[12], z: (lo[1] + hi[1]) / 2 + e[14], r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) / 2, reach: eco ? ecoReach : reach }); }
      lists.clear(); return calls;
    },
  };
  return kit;
}

/** 大理石：世界座標雲紋，遠處淡出；instance color 照常疊乘。vein 為紋色。 */
export function marbleMaterial(THREE, { color = 0xffffff, vein = 0x9a9588, amount = .3, scale = .55, roughness = .46, ...rest } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, ...rest }), v = new THREE.Color(vein);
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMb;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 mbP = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mbP = instanceMatrix * mbP;
      #endif
      vMb = (modelMatrix * mbP).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vMb;
      float mbH(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float mbN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(mbH(i), mbH(i + vec3(1,0,0)), f.x), mix(mbH(i + vec3(0,1,0)), mbH(i + vec3(1,1,0)), f.x), f.y), mix(mix(mbH(i + vec3(0,0,1)), mbH(i + vec3(1,0,1)), f.x), mix(mbH(i + vec3(0,1,1)), mbH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float fd = 1.0 - smoothstep(22.0, 70.0, distance(cameraPosition, vMb)); vec3 q = vMb * ${scale.toFixed(3)};
        float w = mbN(q) * 2.2 + mbN(q * 2.7 + 5.0), ln = 1.0 - abs(sin((q.x * .8 + q.y * 1.3 - q.z * .6 + w * 1.6) * 2.1));
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(${v.r.toFixed(3)}, ${v.g.toFixed(3)}, ${v.b.toFixed(3)}), ${amount.toFixed(3)} * fd * (.35 * smoothstep(.4, 1.0, w * .33) + pow(ln, 9.0))); }`);
  };
  m.customProgramCacheKey = () => `f007-marble-${scale}-${amount}-${vein}`;
  return m;
}

/** 砌石：依世界座標切水平石層與錯縫，每塊有自己的深淺，縫往內暗；遠處淡出。course 為層高、len 為石長（公尺）。 */
export function masonryMaterial(THREE, { color = 0xffffff, course = .6, len = 1.15, contrast = .16, joint = .42, roughness = .94, pit = .12, ...rest } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, ...rest });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMs; varying vec3 vMn;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 msP = vec4(transformed, 1.0); vec3 msN = normal;
      #ifdef USE_INSTANCING
        msP = instanceMatrix * msP; msN = mat3(instanceMatrix) * msN;
      #endif
      vMs = (modelMatrix * msP).xyz; vMn = mat3(modelMatrix) * msN; }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vMs; varying vec3 vMn;
      float msH(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float msN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(msH(i), msH(i + vec3(1,0,0)), f.x), mix(msH(i + vec3(0,1,0)), msH(i + vec3(1,1,0)), f.x), f.y), mix(mix(msH(i + vec3(0,0,1)), msH(i + vec3(1,0,1)), f.x), mix(msH(i + vec3(0,1,1)), msH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 n = normalize(vMn); bool flat_ = abs(n.y) > .72; float sa = floor(atan(n.x, n.z) / .2617994 + .5) * .2617994; vec2 h = vec2(-cos(sa), sin(sa)); // 方向取整到 15 度：圓塔分成 24 個石面，避免石縫被拉成細條
        vec2 q = flat_ ? vMs.xz : vec2(dot(vMs.xz, h), vMs.y); float row = floor(q.y / ${course.toFixed(3)}), L = ${len.toFixed(3)} * (.8 + .4 * msH(vec3(row, 3.0, 7.0)));
        float u = q.x / L + msH(vec3(row, 1.0, 2.0)) * 3.0, tone = msH(vec3(floor(u), row, floor(n.x * 3.0 + n.z * 5.0))); vec2 f = vec2(fract(u), fract(q.y / ${course.toFixed(3)}));
        float e = min(min(f.x, 1.0 - f.x) * L, min(f.y, 1.0 - f.y) * ${course.toFixed(3)}), d = distance(cameraPosition, vMs), fd = 1.0 - smoothstep(34.0, 120.0, d);
        float grain = msN(vMs * 6.5) * .6 + msN(vMs * 17.0) * .4, stain = msN(vMs * vec3(.55, .16, .55));
        diffuseColor.rgb *= 1.0 + ((tone - .5) * ${(contrast * 2).toFixed(3)} - ${joint.toFixed(3)} * (1.0 - smoothstep(.012, .045, e)) + .12 * smoothstep(.045, .09, e) * smoothstep(.16, .06, e) * step(.5, f.y) + (grain - .5) * ${(pit * 2).toFixed(3)}) * fd - .16 * smoothstep(.45, .85, stain); }`);
  };
  m.customProgramCacheKey = () => `f007-masonry-${course}-${len}-${contrast}-${joint}-${pit}`;
  return m;
}

/** 青銅水壓砲：砲管收分、口沿與箍環、後端壓力筒、手輪、大理石砲座。朝本地 +z。 */
export function putCannon(K, b, k = 1) { // 需要材質：stone、marble、metal、gold、dark
  const P = (sh, m, off, size, c, ...r) => K.put(sh, m, b, off.map((v) => v * k), size.map((v) => v * k), c, ...r), BR = 0x7d8f74, GD = 0xd9bd84, up = Math.PI / 2 - .1;
  P('box', 'stone', [0, .2, -.1], [1.3, .4, 2.1], 0xe9e3d6); for (const s of [-1, 1]) { P('box', 'marble', [s * .46, .72, -.1], [.2, .7, 1.5], 0xf4f1ea); P('cyl', 'gold', [s * .58, .92, .1], [.17, .16, .17], GD, 0, 0, -s * Math.PI / 2); }
  P('taper', 'metal', [0, .98, -.75], [.3, 2.6, .3], BR, 0, up); P('cyl', 'metal', [0, 1.22, 1.72], [.32, .2, .32], BR, 0, up); P('cyl', 'dark', [0, 1.243, 1.93], [.17, .012, .17], 0x11100e, 0, up);
  for (const [z, r] of [[-.5, .37], [.2, .34], [.95, .31]]) P('cyl', 'gold', [0, .98 + (z + .75) * .1, z], [r, .1, r], GD, 0, up);
  P('ball', 'metal', [0, .96, -.95], [.42, .42, .5], BR); P('cyl', 'metal', [0, .4, -1.15], [.09, .6, .09], BR); P('ring', 'gold', [0, 1.02, -1.5], [.34, .5, .34], GD, 0, Math.PI / 2); P('shell', 'gold', [0, 1.28, -.2], [.2, .22, .2], GD, 0, -.6);
}
