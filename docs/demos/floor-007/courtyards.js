// courtyards.js — 戶外庭院五型（floor-007）：行政、情報、軍港、鄉村、村莊；第六型樹宮未拍板，只有資料、不建。
// 空間順序一致：入口壓縮（窄而低的門道）→ 中庭釋放（放寬、露天、一個焦點）→ 出口門檻（換鋪面、矮墩）。
// 焦點都是「能讀的東西」，用該區情報色；其餘用低飽和石、木、布。只有佈景與碰撞，沒有互動、獎勵或數值。
// 效能：每座合成 1–2 張網格（主體、燈），每座上限見 COURTYARD_TRIS；色票在 zone-art.js。
import { createStyleKit, masonryMaterial } from './style-kit.js';
import { ZONE_ART } from './zone-art.js';

export const COURTYARD_TRIS = 1100;
const PASSAGE = 2.4, WALL = .5; // 門道深度、牆厚（公尺）
/** x,z 為中心；ry=0 時入口朝 +z。hw/hd 半寬半深；gap 入口淨寬、exit 出口淨寬；wall 牆高。 */
export const COURTYARDS = Object.freeze([
  { id: 'admin', zone: 'lectio', name_zh: '行政庭院', x: 282, z: -92, ry: Math.PI, hw: 7, hd: 5.5, gap: 2.8, exit: 6, wall: 2.7 },
  { id: 'intel', zone: 'volupta', name_zh: '情報中庭', x: -38, z: 10, ry: Math.PI / 2, hw: 5.5, hd: 5, gap: 2.4, exit: 3.4, wall: 3.2 },
  { id: 'naval', zone: 'hilltown', name_zh: '軍港庭院', x: 316, z: 134, ry: Math.PI, hw: 5, hd: 4.6, gap: 2.6, exit: 4.2, wall: 2.8 },
  { id: 'rural', zone: 'verdian', name_zh: '鄉村庭院', x: 136, z: -101, ry: -Math.PI / 2, hw: 5.5, hd: 5, gap: 2.4, exit: 4.4, wall: 1.15 },
  { id: 'village', zone: 'tribula', name_zh: '村莊庭院', x: -95.5, z: -98.7, ry: Math.PI / 2, hw: 4.2, hd: 3.8, gap: 2.2, exit: 3, wall: 2 },
].map(Object.freeze));
/** 第六型：等拍板。只登記型別，buildCourtyards 不會建它。 */
export const PENDING_COURTYARDS = Object.freeze([Object.freeze({ id: 'tree-palace', zone: 'treepalace', name_zh: '樹宮庭院', status: 'pending' })]);

/** 牆段（庭院本地座標）：[中心x, 中心z, 半寬, 半深]。畫面與碰撞讀同一份。 */
export function courtyardWalls(c) {
  const t = WALL / 2, seg = (gap, z) => { const w = (c.hw - gap / 2) / 2; return [-1, 1].map((s) => [s * (gap / 2 + w), z, w, t]); };
  return [...seg(c.gap, c.hd), ...seg(c.exit, -c.hd), [-c.hw, 0, t, c.hd], [c.hw, 0, t, c.hd],
    ...[-1, 1].map((s) => [s * (c.gap / 2 + t), c.hd + PASSAGE / 2, t, PASSAGE / 2])];
}
/** 焦點物件的碰撞（本地座標）：[x, z, 半寬, 半深]。中軸要能走，焦點一律偏到一側或小到可繞。 */
const FOCUS = { admin: [[0, 0, 1.1, 1.1]], intel: [[0, -1.2, 1.5, .3]], naval: [[0, 0, .7, .7]], rural: [[0, 0, .8, .8]], village: [[-1.9, 0, .7, 2.1], [1.9, 0, .7, 2.1]] };
const toWorld = (c, x, z) => { const k = Math.cos(c.ry), s = Math.sin(c.ry); return [c.x + x * k + z * s, c.z - x * s + z * k]; };
export const courtyardBoxes = (c) => [...courtyardWalls(c), ...FOCUS[c.id]].map(([x, z, hw, hd]) => { const [wx, wz] = toWorld(c, x, z); return { x: wx, z: wz, hw, hd, ry: c.ry }; });
export const COURTYARD_COLLIDERS = COURTYARDS.flatMap(courtyardBoxes);
/** 中軸上的檢查點（門道外 → 中庭 → 出口外），測試確認整條走得通。 */
export const courtyardRoute = (c) => { const off = c.id === 'village' ? 0 : 2.2, L = [[0, c.hd + PASSAGE + 1], [0, c.hd], [0, c.hd - 1.3], [off, c.hd - 1.8], [off, -c.hd + 1.6], [Math.min(off, c.exit / 2 - .8), -c.hd + .8], [Math.min(off, c.exit / 2 - .8), -c.hd], [Math.min(off, c.exit / 2 - .8), -c.hd - 1.4]]; return L.map(([x, z]) => toWorld(c, x, z)); };

export function buildCourtyards(THREE, scene, world, { eco = false } = {}) {
  const group = new THREE.Group(); group.name = 'courtyards'; scene.add(group);
  const M = { stone: masonryMaterial(THREE, { course: .5, len: 1.05, contrast: .1, joint: .3 }), body: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 }), lamp: new THREE.MeshStandardMaterial({ color: 0xffe2b8, emissive: 0xffb564, emissiveIntensity: .7, roughness: .6 }) };
  for (const c of COURTYARDS) {
    const sub = new THREE.Group(); sub.name = 'courtyard-' + c.id; group.add(sub);
    const K = createStyleKit(THREE, sub, M, { eco: true }), art = ZONE_ART[c.zone], A = art.palette, tone = Object.values(A), y0 = world.surfaceAt(c.x, c.z), b = { x: c.x, y: y0, z: c.z, ry: c.ry };
    const P = (sh, off, size, col, ...r) => K.put(sh, 'body', b, off, size, col, ...r), B = (sh, off, size, col, ...r) => K.put(sh, 'stone', b, off, size, col, ...r), lamp = (x, y, z, s = .16) => K.put('ball', 'lamp', b, [x, y, z], [s, s * 1.4, s]);
    const [main, second] = tone, wallCol = c.id === 'intel' ? A.ivory : main, cap = c.id === 'intel' ? A.black : c.id === 'village' ? A.wood : second, { hw, hd, gap, exit, wall } = c, z1 = hd + PASSAGE;
    // 鋪面：逐塊貼著當地地面，坡上也不會懸空或埋沒；中庭淺、門檻深
    const N = 4, tile = (x, z, w, d, col, lift = .03) => { const y = Math.max(...[[0, 0], [-.4, -.4], [.4, .4], [-.4, .4], [.4, -.4]].map(([i, j]) => world.surfaceAt(...toWorld(c, x + i * w, z + j * d)))); B('box', [x, y - y0 + lift - .12, z], [w, .24, d], col); };
    if (c.id !== 'rural') for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) tile((i + .5 - N / 2) * hw * 2 / N, (j + .5 - N / 2) * hd * 2 / N, hw * 2 / N - .06, hd * 2 / N - .06, (i + j) % 2 ? wallCol : second);
    tile(0, hd + PASSAGE / 2, gap, PASSAGE + .5, cap, .035); tile(0, -hd - .3, exit, 1.3, cap, .05);
    // 牆與壓頂
    for (const [x, z, w, d] of courtyardWalls(c)) { const pass = Math.abs(z) > hd + .1, h = pass ? Math.max(2.5, wall) : wall; B('box', [x, h / 2 - .5, z], [w * 2, h + 1, d * 2], wallCol); B('box', [x, 0, z], [w * 2 + .2, .9, d * 2 + .2], second); P('box', [x, h + .06, z], [w * 2 + .16, .14, d * 2 + .16], cap); }
    // 入口壓縮：2.5 m 低頂；出口門檻：一對矮墩
    P('box', [0, 2.62, hd + PASSAGE / 2], [gap + WALL * 2 + .3, .24, PASSAGE + .3], cap);
    for (const s of [-1, 1]) { P('box', [s * (exit / 2 + .1), wall / 2 + .1, -hd], [.7, wall + .5, .8], second); P('pyr', [s * (exit / 2 + .1), wall + .35, -hd], [.8, .35, .9], cap); lamp(s * (gap / 2 - .12), 2.2, z1 - .1); }

    // 牆面節奏：扶壁墩讓長牆有明暗；高牆型的門前一對柏樹，遠遠就找得到入口
    for (const s of [-1, 1]) for (const z of [-hd * .55, 0, hd * .55]) B('box', [s * (hw + .25), wall / 2 - .3, z], [.4, wall + .3, .7], second);
    if (c.id === 'admin' || c.id === 'intel') for (const s of [-1, 1]) P('cypress', [s * (gap / 2 + 1.5), -.1, hd + 1.3], [1, 4.6, 1], 0x5d6d52);
    if (c.id === 'admin') for (let i = 0; i < 7; i++) tile(.25 * Math.sin(i * 2), z1 + 1.2 + i * 1.5, 2.5 - (i % 3) * .3, 1.2, i % 2 ? main : second, .02); // 踏石往 Lectio 方向

    if (c.id === 'admin') { // 迴廊收邊、中央日晷兼公告台：抬頭就是巨構
      for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) P('column', [s * (hw - 1.6), 0, (i - 1.5) * 2.6], [.5, 2.9, .5], A.pearl); P('box', [s * (hw - .95), 3, 0], [1.8, .22, hd * 2 - .6], A.sand); }
      P('drum', [0, 0, 0], [1.1, .8, 1.1], A.sand); P('drum', [0, .8, 0], [.95, .08, .95], A.pearl); P('pyr', [0, .88, 0], [.16, .9, .7], A.brass);
      for (const s of [-1, 1]) { P('box', [s * 3.2, 1.35, -hd + .5], [1.5, 1.7, .12], A.slate); P('box', [s * 3.2, 1.4, -hd + .57], [1.2, 1.3, .06], art.info); }
    } else if (c.id === 'intel') { // 黑石賠率碑鑲金框，兩側斜面讀台，上方酒紅布帶
      P('box', [0, 1.5, -1.2], [3, 3, .5], A.black); for (const s of [-1, 1]) P('box', [s * 1.52, 1.5, -1.2], [.12, 3.1, .58], A.gold); P('box', [0, 3.06, -1.2], [3.2, .14, .6], A.gold);
      for (let i = 0; i < 5; i++) { P('box', [-.35, 2.5 - i * .44, -.93], [1.7, .1, .03], i ? A.ivory : art.info); P('box', [1, 2.5 - i * .44, -.93], [.5, .2, .03], art.info); }
      for (const s of [-1, 1]) for (const z of [-2.4, 1.2]) { P('box', [s * 4.3, .5, z], [.9, 1, .6], A.ivory); P('box', [s * 4.2, 1.08, z], [.95, .1, .8], A.black, 0, 0, s * .3); }
      for (let i = 0; i < 4; i++) P('box', [0, 3.55 - .12 * (i % 2), -3.3 + i * 2.1], [hw * 2, .05, 1.1], A.wine);
    } else if (c.id === 'naval') { // 旗桿打信號旗，絞盤與纜樁圍出操作圈
      P('drum', [0, 0, 0], [.7, .4, .7], A.base); P('cyl', [0, .4, 0], [.13, 8.6, .13], A.iron); P('box', [0, 7, 0], [3.4, .12, .12], A.iron);
      for (let i = 0; i < 4; i++) P('box', [-1.35 + i * .9, 6.5, 0], [.62, .78, .04], i % 2 ? 0xe6dfcd : art.info);
      for (const [x, z] of [[-3.2, 1.8], [3.2, 1.8], [-3.2, -1.8]]) { P('taper', [x, 0, z], [.3, .75, .3], A.iron); P('drum', [x, .75, z], [.4, .12, .4], A.iron); }
      P('drum', [3.2, 0, -1.9], [.55, .9, .55], A.rope); P('box', [3.2, .95, -1.9], [2, .12, .16], 0x6d5a42, .5); for (let i = 0; i < 5; i++) P('box', [-hw + (i + .5) * hw * 2 / 5, wall + .42, hd], [.8, .7, .5], A.stone);
    } else if (c.id === 'rural') { // 橄欖樹、乾草捆、飲水槽：矮牆只圍人不擋景
      P('taper', [0, 0, 0], [.34, 2.3, .34], A.wood, .3); for (const [x, y, z, r] of [[0, 3.1, 0, 1.6], [1.1, 2.7, .5, 1.05], [-1, 2.8, -.5, 1.15]]) P('leaf', [x, y, z], [r, r * .72, r], A.olive, r * 3); P('drum', [0, 0, 0], [.8, .42, .8], A.fieldstone);
      for (const [x, y, z, r] of [[-3.8, .4, -3, .1], [-2.6, .4, -3.3, -.2], [-3.2, 1.15, -3.1, .3]]) P('box', [x, y, z], [1.15, .75, .75], A.straw, r); P('box', [3.9, .35, -1], [.9, .7, 2.6], A.fieldstone); P('box', [3.9, .68, -1], [.62, .06, 2.3], 0x7fa3a4);
      P('box', [3.6, 1.1, 3.6], [.14, 2.2, .14], A.wood); P('box', [3.6, 1.8, 3.68], [1.3, .7, .08], art.info);
    } else { // village：兩排草藥床夾出窄路，藤架在頭頂，盡頭一塊亮色佈告
      for (const s of [-1, 1]) { P('box', [s * 1.9, .25, 0], [1.4, .5, 4.2], A.wood); for (let i = 0; i < 5; i++) P('leaf', [s * (1.7 + .35 * (i % 2)), .75, -1.7 + i * .85], [.5, .45, .48], i % 3 === 1 ? A.herb : A.moss, i); for (const z of [-2.3, 2.3]) P('box', [s * 2.8, 1.3, z], [.16, 2.6, .16], A.wood); P('leaf', [s * (hw - .5), 1.7, 1], [.45, .9, 1.2], A.moss); P('urn', [s * 3.2, 0, -2.9], [.8, .8, .8], 0x9a7058); P('leaf', [s * 3.2, 1, -2.9], [.45, .5, .45], A.moss); }
      for (let i = 0; i < 4; i++) P('box', [0, 2.65, -2.3 + i * 1.53], [5.9, .1, .14], A.wood); for (let i = 0; i < 6; i++) P('leaf', [-2.2 + i * .9, 2.75, i % 2 ? 1 : -1], [.75, .28, 1], A.moss, i);
      P('box', [-2.6, 1.3, -hd + .36], [1.3, .9, .1], art.info);
    }
    K.flush({ bake: true, noShadow: ['leaf', 'urn', 'ball', 'pyr', 'drum'] });
  }
  group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  const gates = COURTYARDS.map((c, i) => ({ c, o: group.children[i] }));
  return { group, update(camera) { const { x, z } = camera.position; for (const { c, o } of gates) o.visible = Math.hypot(x - c.x, z - c.z) < (o.visible ? 175 : 160); }, setNight(n) { M.lamp.emissiveIntensity = .5 + n * .9; } };
}
