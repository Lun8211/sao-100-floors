// wayfinding.js — 戶外路牌與出生街低模替身（floor-007）。
// 路牌：字畫在同一張貼圖，全部桿、臂、字合成 1 張網格，1 個 draw call；臂的朝向由座標算出，指的就是實際方位。
// 街道低模：手機幾何檔不載共用模型（單件約 10 萬面），改放同位置、同尺寸的數百面替身，碰撞沿用原本的圓。
import { createStyleKit } from './style-kit.js';
import { ZONE_ART } from './zone-art.js';

export const PLACES = Object.freeze({
  volupta: { text: 'Volupta', x: 0, z: -40 }, lectio: { text: 'Lectio', x: 255, z: -150 }, tribula: { text: 'Tribula', x: -107, z: -98 },
  hilltown: { text: '港區山城 Harbour Hill', x: 300, z: 60 }, waystation: { text: '驛站 Waystation', x: 128, z: -108 }, cliffs: { text: '白崖 White Cliffs', x: -141, z: 109 },
  salt: { text: '鹽田 Salt Pans', x: -60, z: 104 }, market: { text: '魚市 Fish Market', x: 111, z: 91 },
});
/** 路口路牌：x,z 在路肩外；to 為 PLACES 的鍵，由上往下。 */
export const SIGNPOSTS = Object.freeze([
  { id: 'east-gate', x: 101, z: -2.5, to: ['volupta', 'lectio', 'market'] },
  { id: 'caravan-end', x: 200, z: 5.5, to: ['lectio', 'hilltown', 'volupta'] },
  { id: 'west-gate', x: -88, z: 43, to: ['volupta', 'cliffs', 'salt'] },
  { id: 'headwind-west', x: -77, z: -104, to: ['tribula', 'waystation', 'volupta'] },
  { id: 'waystation-turn', x: 137, z: -81, to: ['waystation', 'lectio', 'volupta'] },
].map(Object.freeze));
export const SIGN_COLLIDERS = SIGNPOSTS.map(({ x, z }) => ({ x, z, r: .3 }));
/** 臂的 y 軸轉角：本地 +x 指向目的地。 */
export const armYaw = (from, to) => Math.atan2(-(to.z - from.z), to.x - from.x);

export function buildSignposts(THREE, scene, world) {
  const keys = Object.keys(PLACES), rows = keys.length + 1, W = 512, RH = 48, cv = document.createElement('canvas'); cv.width = W; cv.height = rows * RH;
  const g2 = cv.getContext('2d'); g2.fillStyle = '#fff'; g2.fillRect(0, 0, W, cv.height); g2.font = '600 32px Georgia, "Noto Serif TC", serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillStyle = '#241c14';
  keys.forEach((k, i) => g2.fillText(PLACES[k].text, W / 2, (i + 1.5) * RH, W - 40)); // 第 0 列留白，給桿與臂身取樣
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const P = [], N = [], U = [], C = [], col = new THREE.Color(), m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), v = new THREE.Vector3();
  const push = (geo, pos, ry, scale, hex, row = -1) => { const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv; q.setFromEuler(e.set(0, ry, 0)); m.compose(v.set(...pos).clone(), q, new THREE.Vector3(...scale)); col.setHex(hex);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyQuaternion(q); N.push(v.x, v.y, v.z); C.push(col.r, col.g, col.b); if (row < 0) U.push(.02, 1 - .5 / rows); else U.push(uv.getX(i), 1 - (row + 2 - uv.getY(i)) / rows); } };
  const box = new THREE.BoxGeometry(1, 1, 1), pane = new THREE.PlaneGeometry(1, 1), tip = new THREE.CylinderGeometry(.5, .5, 1, 3).rotateX(Math.PI / 2).rotateZ(-Math.PI / 2), wood = ZONE_ART.verdian.palette.wood, board = 0xeadfc4;
  for (const s of SIGNPOSTS) { const y = world.surfaceAt(s.x, s.z);
    push(box, [s.x, y + 1.3, s.z], 0, [.16, 3.2, .16], wood); push(box, [s.x, y + .1, s.z], .4, [.5, .4, .5], ZONE_ART.verdian.palette.fieldstone);
    s.to.forEach((k, i) => { const a = armYaw(s, PLACES[k]), h = y + 2.7 - i * .46, L = 2.1, at = (d, o) => [s.x + Math.cos(a) * d + Math.sin(a) * o, h, s.z - Math.sin(a) * d + Math.cos(a) * o]; // 字板前後兩面都有字
      push(box, at(L / 2, 0), a, [L, .38, .07], board); push(tip, at(L + .1, 0), a + Math.PI, [.4, .44, .07], ZONE_ART.verdian.info);
      push(pane, at(L / 2, .04), a, [L - .1, .34, 1], board, keys.indexOf(k)); push(pane, at(L / 2, -.04), a + Math.PI, [L - .1, .34, 1], board, keys.indexOf(k)); }); }
  const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: .9 })); mesh.name = 'signposts'; mesh.matrixAutoUpdate = false; mesh.userData.noMerge = true; scene.add(mesh); return mesh;
}

/** 與共用模型同位置：[種類, x, z, ry]。前四件原本就有碰撞圓（index colliders），推車二、公告牆原本就沒有。 */
export const STREET_PROPS = Object.freeze([['fountain', 16, 46, 0], ['bench', -12, -38, Math.PI], ['bench', -7, 44, Math.PI / 2], ['cart', 12.5, -38, -Math.PI / 2], ['cart', 18, 24, .5], ['board', 12, 32, -.6]]);
export function buildStreetStandIns(THREE, scene) {
  const group = new THREE.Group(); group.name = 'street-stand-ins'; scene.add(group);
  const K = createStyleKit(THREE, group, { body: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85 }) }, { eco: true }), A = ZONE_ART.volupta.palette, info = ZONE_ART.volupta.info, WOOD = 0x6b4c33;
  for (const [kind, x, z, ry] of STREET_PROPS) { const b = { x, y: .06, z, ry }, P = (sh, off, size, c, ...r) => K.put(sh, 'body', b, off, size, c, ...r);
    if (kind === 'fountain') { P('drum', [0, 0, 0], [3.1, .7, 3.1], A.ivory); P('drum', [0, .66, 0], [2.75, .08, 2.75], 0x7fa9b2); P('column', [0, .4, 0], [1.1, 2.2, 1.1], A.ivory); P('drum', [0, 2.4, 0], [1.35, .26, 1.35], A.ivory); P('drum', [0, 2.6, 0], [1.15, .08, 1.15], 0x7fa9b2); P('urn', [0, 2.6, 0], [1.3, 1.5, 1.3], A.gold); }
    else if (kind === 'bench') { P('box', [0, .46, 0], [2, .12, .6], WOOD); for (const s of [-1, 1]) { P('box', [s * .8, .2, 0], [.16, .44, .55], A.black); P('box', [s * 1.45, .35, 0], [.75, .7, .75], A.ivory); P('leaf', [s * 1.45, .95, 0], [.46, .42, .46], 0x6c7f58); } P('box', [0, .82, -.28], [2, .4, .08], WOOD); }
    else if (kind === 'cart') { P('box', [0, .85, 0], [2.4, .5, 1.3], WOOD); for (const s of [-1, 1]) { P('cyl', [.5, .55, s * .8 - .05], [.55, .1, .55], 0x4c3a2a, 0, Math.PI / 2); P('box', [s * 1.1, 1.8, 0], [.08, 1.9, .08], WOOD); } P('box', [-1.7, .8, 0], [1.2, .08, .9], WOOD); for (let i = 0; i < 4; i++) P('box', [-.98 + i * .65, 2.75, 0], [.65, .08, 1.9], i % 2 ? A.ivory : A.wine); for (let i = 0; i < 4; i++) P('leaf', [-.75 + i * .5, 1.2, .1], [.28, .24, .32], i % 2 ? 0xb9794a : 0x9a8a52); }
    else { for (const s of [-1, 1]) P('box', [s * 1.3, 1.2, 0], [.16, 2.5, .16], WOOD); P('box', [0, 1.55, 0], [2.6, 1.4, .1], WOOD); P('prism', [0, 2.4, 0], [3, .4, .8], A.black); for (let i = 0; i < 4; i++) P('box', [-.9 + i * .6, 1.55 + (i % 2) * .14, .07], [.44, .6, .02], i === 1 ? info : A.ivory); } }
  K.flush({ bake: true, noShadow: ['leaf', 'urn'] }); group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); }); return group;
}
