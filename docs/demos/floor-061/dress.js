// 第 61 层 街道上的植物和小物（2026-12-20 层主拿第 41 层比：「街上空、花是色块、树是多面球」）
// 学第 41 层的做法（同一个仓库，LICENSE-CODE 是 MIT），颜色换成赛尔姆堡自己的白石、蓝瓦、深蓝铁、金铜：
//   · 树、灌木、花、藤：一张张「镂空叶片卡」（程序画的叶片贴图 + alphaTest），不是实心多面球（学第 41 层 assets/vegetation/trees.js、sprays.js、materials/leaves.js）
//   · 路灯：车床轮廓的铸铁灯（学第 41 层 assets/street/lamp.js），主街的挂蓝底金徽长旗、吊花篮
//   · 彩旗串、长椅、木桶木箱、咖啡桌椅、条纹遮阳棚（学第 41 层 assets/town.js、scenery.js、pennant.js）
// 省绘制次数：全部东西只有两个网格——「硬的」（铁、石、木；顶点色）和「软的」（叶片卡、花、旗、布；一张合图 + 顶点色 + 风），各一次绘制。
//   每样东西先做成几份样板（近 / 中 / 远，面数一级比一级少），照距离挑一级、抄进那两个大网格。镜头走 1.5 m 看一次：谁跨过换级线，谁自己慢慢淡过去（只动它自己那一小段，不整套重搭；见第 ⑥ 段）。
// 随机数一律用 rng(自己的种子)；不动 layout.js 的输出、不用 map.js 的全局 R()。
// ?nodress=1：整个关掉（对照用）
import { worldNow, WIND_U } from './clock.js';
import * as THREE from 'three';
import { FIX } from './lamp.js';
import { bakeFlora, floraLight, floraUniforms, barkLight, growTree, UVR, floraTime } from './flora.js';
import { solidKit, MC, matCodes, fadeGLSL } from './props.js';
import { bush, vines, raceme } from './bloom.js';   // 真的花、真的叶子（2026-12-25）
import * as SK from './streetkit.js';   // 26 m 内的精细版（2026-12-23）
import { islandH, rng, WG, UG, AV_LEN, castleDist } from './layout.js';

// 搭样板的工具：颜色、kit()、长一棵树。不碰场景、不用显卡，所以树可以在另外一条线先长好（geow.js）
export function dressKit() {
  const K = (hex) => new THREE.Color(hex);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // 颜色（底色都在 #14161A～#EBE7DF 里）
  const C = { appleR: K('#B8322C'), appleY: K('#D9A93C'), appleG: K('#8DA83A'),
    iron: K('#22364F'), ironD: K('#1B2A3E'), gold: K('#C9A14A'), glass: K('#E8C078'), glassD: K('#C99A52'),
    stone: K('#DDD8CC'), stoneD: K('#BDB7AA'), glaze: K('#E4E0D6'), belt: K('#2C5FA0'), soil: K('#4A3526'),
    wood: K('#9C6B42'), wood2: K('#8A5C38'), wood3: K('#A97648'), rope2: K('#C7AB7C'), bark: K('#FFFFFF'), barkD: K('#E2DCD2'), basket: K('#54412F'), rope: K('#3A3F4A'),
    cream: K('#E6E2D8'), royal: K('#2B4F96'), sky: K('#7FB1DD'), flagGold: K('#D6A83E'), red: K('#B23A36'), white: K('#EAE6DE'),
  };

  // 每种颜色是什么料（props.js 的 matCodes 照它上木纹、釉光、金属光；没写的＝原来的斑驳）
  for (const [k, n] of Object.entries({ iron: MC.iron, ironD: MC.iron, gold: MC.gold, stone: MC.stone, stoneD: MC.stone, glaze: MC.glaze, belt: MC.glaze, wood: MC.wood, wood2: MC.wood, wood3: MC.wood, cream: MC.paint, royal: MC.paint, bark: 13, barkD: 13, basket: MC.wood, rope2: MC.rope })) C[k].tk = n;

  // ================= ③ 搭样板的小工具 =================
  // 一份样板＝硬的（位置、法线、颜色、发光）+ 软的（位置、法线、颜色、贴图座标、风），都用自己的本地座标（原点＝脚下、y 朝上）
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _n3 = new THREE.Matrix3();
  const _a = new THREE.Vector3(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _c1 = new THREE.Color();
  const GEO = new Map();
  const geoOf = (key, make) => { if (!GEO.has(key)) GEO.set(key, make()); return GEO.get(key); };
  function kit(lite = 0) {   // lite＝精细版的「省面模式」（见 props.js）
    const H = { p: [], n: [], c: [], g: [], t: [], i: [] }, S = { p: [], n: [], c: [], u: [], w: [], i: [] }, CD = [], RD = [];   // CD＝每张叶片卡从第几个点开始、几个点；RD＝每根树枝同样（树碰到墙时一张张、一根根挪）
    // 把一份 three 几何照矩阵 m 摆进来；col 可以是颜色，也可以是 (本地 x, y, z) → 颜色 的函数
    function solid(geo, m, col, glow = 0) {
      const base = H.p.length / 3, P = geo.attributes.position, N = geo.attributes.normal, fn = typeof col === 'function';
      _n3.getNormalMatrix(m);
      const E = m.elements, SX = Math.hypot(E[0], E[1], E[2]), SY = Math.hypot(E[4], E[5], E[6]), SZ = Math.hypot(E[8], E[9], E[10]), UVa = geo.attributes.uv, isBox = geo.type === 'BoxGeometry', L = SX >= SY && SX >= SZ ? 0 : SY >= SZ ? 1 : 2, s0 = (H.i.length % 97) * 0.137;
      for (let k = 0; k < P.count; k++) {
        _v.fromBufferAttribute(P, k); const cc = fn ? col(_v.x, _v.y, _v.z) : col;
        {   // 纹路座标：方块＝顺着最长那边；圆的＝高、绕一圈几米
          const q = [_v.x * SX, _v.y * SY, _v.z * SZ]; let u, v;
          if (isBox) { const a = Math.abs(N.getX(k)) > 0.5 ? 0 : Math.abs(N.getY(k)) > 0.5 ? 1 : 2, g = a === L ? (a + 1) % 3 : L; u = q[g]; v = q[3 - a - g]; } else if (Math.abs(N.getY(k)) > 0.95) { u = q[0]; v = q[2]; } else { u = q[1]; v = (UVa ? UVa.getX(k) : 0) * 6.2832 * Math.max(0.03, Math.hypot(q[0], q[2])); }
          H.t.push(u + s0, v + s0, cc.tk || 0);
        }
        _v.applyMatrix4(m); H.p.push(_v.x, _v.y, _v.z);
        _n.fromBufferAttribute(N, k).applyMatrix3(_n3).normalize(); H.n.push(_n.x, _n.y, _n.z);
        H.c.push(cc.r, cc.g, cc.b); H.g.push(glow);
      }
      if (geo.index) { const ix = geo.index.array; for (let k = 0; k < ix.length; k++) H.i.push(base + ix[k]); } else for (let k = 0; k < P.count; k++) H.i.push(base + k);
    }
    const at = (x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz));
    const k = {
      H, S, solid, lite, RD, CD, CX: [], leafy: null, sk: solidKit(H, { lite }),   // sk＝精细版用的工具
      box(col, x, y, z, sx, sy, sz, ry = 0, rx = 0, rz = 0, glow = 0) { solid(geoOf('box', () => new THREE.BoxGeometry(1, 1, 1)), at(x, y, z, sx, sy, sz, ry, rx, rz), col, glow); },
      // 圆柱 / 圆台：中心在 (x, y, z)，底半径 r、顶半径 rTop、高 h、几条边；open＝不要上下盖
      cyl(col, x, y, z, r, h, sides = 8, rTop = r, open = false, glow = 0) {
        solid(geoOf(`cyl${sides}${open ? 'o' : 'c'}${(rTop / r).toFixed(3)}`, () => new THREE.CylinderGeometry(rTop / r, 1, 1, sides, 1, open)), at(x, y, z, r, h, r), col, glow);
      },
      // 车床：pts＝[[半径, 高], …]
      lathe(col, pts, segs, x = 0, y = 0, z = 0, s = 1, glow = 0) {
        solid(geoOf(`lathe${segs}:${pts.join(';')}`, () => new THREE.LatheGeometry(pts.map(([r, yy]) => new THREE.Vector2(r, yy)), segs)), at(x, y, z, s, s, s), col, glow);
      },
      // 两点之间一根杆（ra、rb＝两头的半径）
      rod(col, a, b, ra, rb = ra, sides = 4, glow = 0) {
        _a.set(...a); _b.set(...b); const L = _a.distanceTo(_b);
        _q.setFromUnitVectors(UP, _v.copy(_b).sub(_a).normalize());
        _m.compose(_p.copy(_a).lerp(_b, 0.5), _q, _s.set(ra, L, ra));
        solid(geoOf(`cyl${sides}o${(rb / ra).toFixed(3)}`, () => new THREE.CylinderGeometry(rb / ra, 1, 1, sides, 1, true)), _m, col, glow);
      },
      ball(col, x, y, z, rx, ry = rx, rz = rx, detail = 1, glow = 0) { solid(geoOf('ico' + detail, () => new THREE.IcosahedronGeometry(1, detail)), at(x, y, z, rx, ry, rz), col, glow); },
      // ---- 软的 ----
      sv(x, y, z, nx, ny, nz, col, u, v, amp = 0, ph = 0, lift = 0) {
        S.p.push(x, y, z); const l = Math.hypot(nx, ny, nz) || 1; S.n.push(nx / l, ny / l, nz / l); S.c.push(col.r, col.g, col.b); S.u.push(u, v); S.w.push(amp, ph, lift);
        return S.p.length / 3 - 1;
      },
      tri(a, b, c) { S.i.push(a, b, c); },
      bl: { v(x, y, z, nx, ny, nz, c, tl, u, v, amp, ph) { const r = UVR[tl]; S.p.push(x, y, z); S.n.push(nx, ny, nz); S.c.push(c[0], c[1], c[2]); S.u.push(r[0] + (r[2] - r[0]) * u, r[1] + (r[3] - r[1]) * v); S.w.push(amp, ph, 0); return S.p.length / 3 - 1; }, t(a, b, c) { S.i.push(a, b, c); } },   // bloom.js 的真花真叶放进来
      // 花丛 / 叶丛面片：一块中间鼓、四边往后弯的小面片（学第 41 层 sprays.js 的 sprayGeometry）。中心 (x, y, z)、宽 w 高 h；ry＝朝哪边（0＝朝 +z）、rz＝滚一点；
      //   cB / cT＝下缘 / 上缘的顶点色；amp＝随风摆多远；seg＝分几段（3＝18 面、2＝8 面、1＝2 面）；hang＝垂下来的（下面摆得多）
      plume(tile, x, y, z, w, h, ry, rz, cB, cT, amp = 0.012, ph = 0, seg = 3, hang = false) {
        const [u0, v0, u1, v1] = UVR[tile], base = S.p.length / 3, dp = Math.min(w, 2.4) * 0.87;
        const cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
        const rot = (lx, ly, lz) => { const rx = lx * cz - ly * sz, yy = lx * sz + ly * cz; return [rx * cy + lz * sy, yy, -rx * sy + lz * cy]; };
        for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
          const a = i / seg - 0.5, b = j / seg - 0.5, t = b + 0.5;
          const [X, Y, Z] = rot(a * w, b * h, (seg === 1 ? 0.065 : 0.17 - 0.63 * (a * a + b * b)) * dp), [NX, NY, NZ] = rot(a * 1.3, b * 1.1, 0.7);
          _c1.copy(cB).lerp(cT, t);
          k.sv(x + X, y + Y, z + Z, NX, NY + 0.45, NZ, _c1, u0 + (u1 - u0) * (a + 0.5), v0 + (v1 - v0) * t, amp * (hang ? 1.3 - t : 0.35 + t), ph);
        }
        for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i, b = a + seg + 1; S.i.push(a, a + 1, b + 1, a, b + 1, b); }
      },
      // 树冠的叶片卡（学第 41 层 trees.js 的 spray）：中心 c、朝向 a、半宽 size、半高 tall、往后仰 tilt；nc＝树冠中心（假法线从这里往外）；
      //   fan＝多一个中间点往外鼓（4 面），不然就是一张平的（2 面）
      card(tile, cx, cy, cz, a, size, tall, tilt, cB, cM, cT, nc, amp, ph, fan) {
        const [u0, v0, u1, v1] = UVR[tile], ca = Math.cos(a), sa = Math.sin(a), st = Math.sin(tilt), ct = Math.cos(tilt), ix = []; CD.push(S.p.length / 3, fan ? 5 : 4);
        for (const y of [-1, 1]) for (const x of [-1, 1]) {
          const px = cx + size * x * ca - tall * y * sa * st, pz = cz + size * x * sa + tall * y * ca * st, py = cy + tall * y * ct;
          ix.push(k.sv(px, py, pz, px - nc[0], py - nc[1] + nc[3], pz - nc[2], y < 0 ? cB : cT, x < 0 ? u0 : u1, y < 0 ? v0 : v1, amp * (y < 0 ? 0.7 : 1.3), ph));
        }
        if (fan) {
          const px = cx - sa * size * 0.24, py = cy + 0.25 * size * 0.24, pz = cz + ca * size * 0.24;   // 鼓 0.24（第 41 层是 0.36：侧着看那张卡时中间一道亮棱太显眼）
          const mi = k.sv(px, py, pz, px - nc[0], py - nc[1] + nc[3], pz - nc[2], cM, (u0 + u1) / 2, (v0 + v1) / 2, amp, ph);
          S.i.push(ix[0], ix[1], mi, ix[1], ix[3], mi, ix[3], ix[2], mi, ix[2], ix[0], mi);
        } else S.i.push(ix[0], ix[1], ix[2], ix[2], ix[1], ix[3]);
      },
      // 一块布（四个角 p0 左下、p1 右下、p2 左上、p3 右上）：贴 tile 的 (ua..ub, va..vb) 那一段；n＝法线；w＝四个角各摆多远
      //   ph＝摆动的节奏：一个数，或四个角各一个（一截接一截的长旗，接头那两个角要一样，不然会裂开一条缝）
      cloth(tile, p0, p1, p2, p3, col, n, w = [0, 0, 0, 0], ph = 0, uv = [0, 0, 1, 1], lift = 0) {
        const Q = Array.isArray(ph) ? ph : [ph, ph, ph, ph];
        const [u0, v0, u1, v1] = UVR[tile], U0 = u0 + (u1 - u0) * uv[0], U1 = u0 + (u1 - u0) * uv[2], V0 = v0 + (v1 - v0) * uv[1], V1 = v0 + (v1 - v0) * uv[3];
        const cs = Array.isArray(col) ? col : [col, col, col, col];
        const a = k.sv(...p0, ...n, cs[0], U0, V0, w[0], Q[0], lift * w[0]), b = k.sv(...p1, ...n, cs[1], U1, V0, w[1], Q[1], lift * w[1]);
        const cI = k.sv(...p2, ...n, cs[2], U0, V1, w[2], Q[2], lift * w[2]), d = k.sv(...p3, ...n, cs[3], U1, V1, w[3], Q[3], lift * w[3]);
        S.i.push(a, b, cI, cI, b, d);
      },
      // 贴地的地方压暗一点（便宜的「接地」：学第 41 层 world.js 离地越近越暗）
      groundAO(h = 0.6, k0 = 0.68) { for (let i = 0; i < H.p.length / 3; i++) { const f = k0 + (1 - k0) * clamp(H.p[i * 3 + 1] / h, 0, 1); H.c[i * 3] *= f; H.c[i * 3 + 1] *= f; H.c[i * 3 + 2] *= f; } return k; },
      done() {
        return { cards: CD, cx: k.CX, rods: RD, hp: new Float32Array(H.p), hn: new Float32Array(H.n), hc: new Float32Array(H.c), hg: new Float32Array(H.g), ht: new Float32Array(H.t), hi: new Uint32Array(H.i),
          sp: new Float32Array(S.p), sn: new Float32Array(S.n), sc: new Float32Array(S.c), su: new Float32Array(S.u), sw: new Float32Array(S.w), si: new Uint32Array(S.i) };
      },
    };
    return k;
  }
  const lerpC = (a, b, t) => { const o = a.clone().lerp(b, clamp(t, 0, 1)); o.tk = a.tk; return o; };
  const SH = { lo: K('#C8C8C8'), hi: K('#FFFFFF') };   // 画好颜色的花丛：下面暗一点、上面原色

  // ---- 树（叶片卡的排法学第 41 层 trees.js / crowns.js；骨架简化成「主干三节 + 每个芽点一根枝」）----
  // 2026-12-24：树改由 flora.js 的 growTree 长（树干连着树根、大枝、小枝、一团团叶子）。lod：-1 近看、0 中、1 以上 远
  // 2026-12-25：近看以外全部用同一棵的省面版（0.5），走远了还是那一棵；以前中、远两级是另外长的，形状差很多
  const crown = (k, kind, seed, lod) => growTree(k, kind, seed, lod < 0 ? 0 : 0.5, C.bark, C.barkD);   // 云杉的中级也用这一级：最省的那级平着看只剩一根杆子（2026-12-24）
  const LEAFY = { linden: [5, 3], holm: [6, 4], lilac: [7, 4], snow: [7, 4], oldR: [5, 3], oldRd: [6, 4], oldRh: [5, 3] };   // LEAFY＝近处每一枝照片上再长几片真叶子 [前面, 后面]（见 flora.js 的 lifted）
  const treeTpl = (kind, seed, lod, leafy = null) => { const k = kit(); k.leafy = leafy; crown(k, kind, seed, lod); return k.done(); };
  return { K, clamp, C, kit, SH, lerpC, crown, treeTpl, LEAFY };
}
// 要用到的树：[种类, 种子, 第几级, 要不要真叶子]，跟下面 T.tree、OT 用到的一样（少写了也不会错，只是那一棵要现场长）。先排一开场就要的（0），再排走近才要的
export const DRESS_TREES = (leafy = {}) => { const L = [], S = []; for (const [ks, s0, dv] of [[['linden', 'holm', 'lilac', 'snow', 'cypress'], 31, 17], [['oldR', 'oldRd', 'oldC', 'oldRh', 'pine'], 51, 13]]) for (const kind of ks) for (let v = 0; v < (kind === 'oldRh' ? 2 : 3); v++) S.push([kind, s0 + v * dv + kind.length]); for (const [k, s] of S) L.push([k, s, 0, 0]); L.push(['oldRh', 51 + 2 * 13 + 5, 0, 0]); for (const [k, s] of S) { L.push([k, s, -1, 0]); if (leafy[k]) L.push([k, s, -1, 1]); } return L; };
export function dressTrees(half = false) { const { treeTpl, LEAFY } = dressKit(), o = {}; for (const [kind, seed, l, y] of DRESS_TREES(half ? {} : LEAFY)) o[kind + '|' + seed + '|' + l + '|' + y] = treeTpl(kind, seed, l, y ? LEAFY[kind] : null); return o; }
export function buildDressing(ctx) {
  const { scene, lay, params, NIGHT, LAMP_WARM } = ctx;
  if (params.get('nodress')) return { ready: Promise.resolve(), textures: [], update() {}, setTime() {}, probe: () => ({ off: true }) };

  const { K, clamp, C, kit, SH, lerpC, crown, treeTpl: treeNew, LEAFY } = dressKit(), treeTpl = (kind, seed, lod, leafy = null) => { const k = kind + '|' + seed + '|' + lod + '|' + (leafy ? 1 : 0), t = ctx.treeGeo && ctx.treeGeo[k]; if (t) { delete ctx.treeGeo[k]; return t; } return treeNew(kind, seed, lod, leafy); };   // ctx.treeGeo＝另外一条线先长好的树（geow.js）

  // ================= ① 合图：叶片、花丛、紫藤、长旗、白布 =================
  // 2026-12-24：叶片、花丛、藤、紫藤、树皮改由 flora.js「拍照」（一片片 3D 叶子排成枝条拍下来：颜色、凹凸、透光）；长旗和白布还是在这里画
  const FL = (() => {
    const R = rng(6511), out = {}, tile = (name, fn, w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); fn(c, w, h); out[name] = cv; };
    tile('banner', (c, w, h) => {   // 蓝底金徽（图案照 castle.js 城堡长旗的画法：蓝底、金边；徽＝尖塔 + 湖波）
      c.fillStyle = '#213F7A'; c.fillRect(0, 0, w, h);
      const G = '#D8A946';
      c.fillStyle = G; c.fillRect(7, 0, 5, h); c.fillRect(w - 12, 0, 5, h); c.fillRect(0, 0, w, 14); c.fillRect(0, 262, w, 4);
      c.strokeStyle = G; c.lineWidth = 4.5; c.beginPath(); c.arc(64, 152, 35, 0, 6.3); c.stroke();
      c.beginPath(); c.moveTo(64, 122); c.lineTo(57, 148); c.lineTo(71, 148); c.closePath(); c.fill(); c.fillRect(57, 148, 14, 22);   // 中间的尖塔
      for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(64 + sx * 18, 142); c.lineTo(64 + sx * 23, 156); c.lineTo(64 + sx * 13, 156); c.closePath(); c.fill(); c.fillRect(64 + sx * 18 - 5, 156, 10, 14); }
      c.fillRect(38, 170, 52, 6);
      c.lineWidth = 3;
      for (const y of [204, 217, 230]) { c.beginPath(); for (let x = 30; x <= 98; x += 2) c.lineTo(x, y + Math.sin((x - 30) * 0.37) * 3); c.stroke(); }   // 湖波
      c.beginPath(); for (let q = 0; q < 8; q++) { const a = q * 0.7854, r = q % 2 ? 4 : 11; c.lineTo(64 + Math.sin(a) * r, 78 - Math.cos(a) * r); } c.closePath(); c.fill();   // 上面一颗星
      c.fillStyle = 'rgba(0,0,0,0.06)'; for (let y = 0; y < h; y += 3) c.fillRect(0, y, w, 1);   // 布纹
      for (let k = 0; k < 500; k++) { c.fillStyle = R() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)'; c.fillRect(R() * w, R() * h, 2, 2); }
      c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.moveTo(10, h + 1); c.lineTo(w / 2, h - 58); c.lineTo(w - 10, h + 1); c.closePath(); c.fill();   // 燕尾
      c.globalCompositeOperation = 'source-over';
    }, 128, 384);
    tile('white', (c, w, h) => { c.fillStyle = '#ffffff'; c.fillRect(0, 0, w, h); for (let k = 0; k < 120; k++) { c.fillStyle = 'rgba(0,0,0,0.035)'; c.fillRect(R() * w, R() * h, 2, 2); } }, 64, 64);
    return bakeFlora(ctx.renderer, { half: ctx.half, canvas: out, geo: ctx.floraGeo });
  })();

  // ================= ② 两个材质 =================
  // uDTime：风的时钟；uDSelf：软的东西有几成「自己的颜色、不吃光」（rgb＝那一份的色调、a＝几成；学第 41 层 world.js 的花丛材质：背光的花照样鲜艳）
  //   uDRim：硬的东西掠射角的边光；uDGlow：灯罩的亮度再乘几倍（黄昏就点灯；NIGHT.glowMats 只分「夜晚 / 其他」）
  //   uDTime 跟岛上旧树（ground.js 的 TREES）共用同一个时钟：旧树消失、叶片卡显出来，两边要刚好互补
  //   uDW＝风的钟（clock.js）：拍照定格时风停住，但是走近的植物照样要慢慢变清楚，所以跟 uDTime 分开
  const U = { uDW: WIND_U, uDTime: ctx.treeSwap ? ctx.treeSwap.clock : { value: 0 }, uDSelf: { value: new THREE.Vector4(0.95, 0.95, 0.95, 0.4) }, uDRim: { value: 0.2 }, uDGlow: { value: 1 } };
  const softMat = new THREE.MeshLambertMaterial({ map: FL.A, alphaTest: 0.4, side: THREE.DoubleSide, vertexColors: true }), UF = floraUniforms(); softMat.alphaToCoverage = true; UF.uFs.value = 0;   // 太阳影子本来就往外量 0.8 米（normalBias），不用再加
  softMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); floraLight(sh, FL, { ...UF, tree: '(vMapUv.y > 0.5 || vMapUv.x < 0.25 || vTl > 0.5 ? 1.0 : 0.0)' });   // 合图上半排＋开花那块＝树
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aWind;\nuniform float uDTime, uDW;\nvarying vec3 vDPW;\nvarying float vTl;')
      .replace('#include <begin_vertex>', [
        '#include <begin_vertex>',
        '{ // dress-wind：aWind＝(摆多远 m, 相位, 上下抖多远 m)；风从西边来——整体往东（+x）偏一点、再来回摆；阵风一阵一阵扫过去',
        '  float ph = aWind.y + position.x * 0.31 + position.z * 0.23; vTl = step(aWind.z, -1e-6);',
        '  float gust = 0.62 + 0.38 * sin(uDW * 0.47 - position.x * 0.021 + position.z * 0.013);',
        '  float w1 = sin(uDW * 1.7 + ph), w2 = sin(uDW * 3.9 + ph * 1.7);',
        '  transformed.x += aWind.x * gust * (0.55 + w1 + 0.35 * w2);',
        '  transformed.z += aWind.x * gust * 0.45 * sin(uDW * 1.3 + ph * 1.3);',
        '  transformed.y += aWind.z * gust * w1;',
        '}',
        'vDPW = transformed;',
      ].join('\n'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uDSelf;\nvarying vec3 vDPW;\nvarying float vTl;')
      // 法线是搭的时候算好的「整团树冠像一颗球」的假法线：正反两面用同一个，不然背面那一半叶片卡全黑、像一张张纸（学第 41 层 leaves.js）
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      // 路灯照上来的那一份（totalEmissiveRadiance）不参加混合：夜里「自己的颜色」调得很暗（不然月光下的树跟白天一样绿），灯光照到的地方照样亮
      .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight - totalEmissiveRadiance, diffuseColor.rgb * uDSelf.rgb, uDSelf.a) + totalEmissiveRadiance;\n#include <opaque_fragment>');
    sh.fragmentShader = sh.fragmentShader.replace('#include <alphatest_fragment>', [
      'if (vMapUv.y > 0.5 || (vMapUv.x < 0.935 && abs(vMapUv.x - 0.5) > 0.125)) {',   // 树的叶片卡（合图上半排＋开花那块）：快要侧着看的那几张慢慢淡掉，不会变成一条条细线
      '  vec3 gN = cross(dFdx(vViewPosition), dFdy(vViewPosition)); float fc = abs(dot(normalize(gN), normalize(vViewPosition))); diffuseColor.a *= smoothstep(0.2, 0.62, fc);', '}', '#include <alphatest_fragment>'].join('\n'));
    ctx.addNightGround(sh, 'vDPW', '0.85', 'diffuseColor.rgb * clamp(0.12 / max(dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), 0.01), 1.0, 2.0)', 0.55);   // 夜里也吃一点路灯光（0.55 时路灯旁边整棵树从下到上一样亮、像自己在发光）
  };
  softMat.customProgramCacheKey = () => 'dress-soft-5';
  // 硬的：顶点色 + aGlow（灯罩玻璃＝1，自己发光；别的＝0）。世界座标的斑驳（纯色零件才有质感，学第 41 层 world.js 的全局材质）、掠射角一点边光
  const hardMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, emissive: '#FFB25A', emissiveIntensity: 0.3 });
  hardMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aGlow;\nvarying float vGlow;\nvarying vec3 vDPW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;\nvDPW = transformed;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', [
        '#include <common>', 'uniform float uDRim, uDGlow;', 'varying float vGlow;', 'varying vec3 vDPW;',
        'float dHash(vec3 p) { p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }',
        'float dNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(mix(dHash(i), dHash(i + vec3(1, 0, 0)), f.x), mix(dHash(i + vec3(0, 1, 0)), dHash(i + vec3(1, 1, 0)), f.x), f.y),',
        '             mix(mix(dHash(i + vec3(0, 0, 1)), dHash(i + vec3(1, 0, 1)), f.x), mix(dHash(i + vec3(0, 1, 1)), dHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }',
      ].join('\n'))
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 1.0 + ((dNoise(vDPW * 3.3) - 0.5) * 0.22 + (dNoise(vDPW * 19.0) - 0.5) * 0.12) * (1.0 - vGlow);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= vGlow * uDGlow;\n#include <emissivemap_fragment>')
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0) * uDRim;\n#include <opaque_fragment>');
    matCodes(sh, ctx.TK); barkLight(sh, FL);
    // 夜里：吃地面那张夜灯光照图（跟真零件一样；深色的铁按多深补亮一点，不然全是黑剪影）
    ctx.addNightGround(sh, 'vDPW', '1.0', 'diffuseColor.rgb');
  };
  hardMat.customProgramCacheKey = () => 'dress-hard-4';
  NIGHT.glowMats.push([hardMat, 0.3, 1.3]);   // 灯罩：白天微微亮、夜里亮

  // 淡进淡出：每个点多一个数 aFd——0＝照常；正数＝从那一秒开始慢慢显出来；负数＝从那一秒开始慢慢消失（FADE 秒，点阵互补，见 props.js 的 fadeGLSL）
  const FADE = ctx.treeSwap ? ctx.treeSwap.fade : 1; let clrNew = false;   // clrNew＝有树刚搭进来，镜头旁边的叶子要重看一次
  for (const mat of [hardMat, softMat]) {
    const f0 = mat.onBeforeCompile, key = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, r) => {
      f0(sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFd;\nvarying float vFdK;\n' + (/uniform float uDTime/.test(sh.vertexShader) ? '' : 'uniform float uDTime;'))
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float fa = abs(aFd), q = clamp((uDTime - (fa > 5e5 ? fa - 1e6 : fa)) * (fa > 5e5 ? 1.6 : ${(1 / FADE).toFixed(3)}), 0.0, 1.0); vFdK = aFd > 0.5 ? q : aFd < -0.5 ? 2.0 + q : 1.0; }`).replace('#include <project_vertex>', '#include <project_vertex>\nif (vFdK > 2.999) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFdK;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + fadeGLSL('vFdK'));
    };
    mat.customProgramCacheKey = () => key + '-fade3';
  }
  // 影子：正在消失的那一级不投（three 每次画影子前会自己把 map、alphaTest 填进来，所以硬的、软的要各一份）
  const depthMat = () => {
    const m = new THREE.MeshDepthMaterial();
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aFd;').replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aFd < -0.5 && aFd > -5e5) transformed = vec3(0.0);'); };
    m.customProgramCacheKey = () => 'dress-fade-depth-2'; return m;
  };

  // ================= ④ 样板 =================
  // ---- 路灯（轮廓学第 41 层 assets/street/lamp.js：铸铁灯座、滴水边的灯碗、旋出来的灯顶；颜色换成深蓝黑铁 + 金铜环 + 暖色玻璃）----
  const FOOT = [[0.212, 0], [0.212, 0.067], [0.189, 0.085], [0.176, 0.1], [0.153, 0.38], [0.135, 0.45], [0.117, 0.49], [0.1, 0.56], [0.081, 0.64], [0.072, 0.67]];
  const BASIN = [[0.075, 2.85], [0.11, 2.94], [0.16, 2.98], [0.255, 3.005], [0.27, 3.024], [0.27, 3.053], [0.24, 3.067], [0, 3.067]];
  const ROOF = [[0, 3.61], [0.36, 3.61], [0.378, 3.627], [0.361, 3.65], [0.288, 3.677], [0.213, 3.73], [0.137, 3.817], [0.079, 3.925], [0.068, 3.985]];
  const FINIAL = [[0.072, 3.95], [0.085, 3.98], [0.051, 4.011], [0.064, 4.049], [0.061, 4.083], [0.04, 4.117], [0, 4.16]];
  // opt.banner：朝本地 +x 伸一根横杆挂长旗；opt.basket：朝本地 -x 伸一根钩子吊花篮（花的种类）
  function lampTpl(lod, opt = {}) {
    const k = kit(lod === -2), IR = C.iron, GO = C.gold, fine = lod < 0; if (fine) { lod = 0; SK.lamp(k.sk, 1); if (opt.banner) SK.lampBanner(k.sk); if (opt.basket) SK.lampHook(k.sk, -0.5, 2.02); }
    if (fine) { /* 精细版已经搭好 */ } else if (lod === 0) {
      k.lathe(IR, FOOT, 9); k.cyl(IR, 0, 1.775, 0, 0.073, 2.29, 8, 0.066, true);
      for (const h of [0.48, 0.64]) k.cyl(GO, 0, h, 0, 0.13, 0.043, 8);
      k.cyl(GO, 0, 2.852, 0, 0.108, 0.052, 8);
      k.lathe(IR, BASIN, 11);   // 玻璃在 lamp.js（真的透明，里面看得到火苗）
      for (const s of [-1, 1]) for (const t of [-1, 1]) k.cyl(IR, s * 0.157, 3.34, t * 0.157, 0.018, 0.58, 4, 0.018, true);
      k.cyl(GO, 0, 3.069, 0, 0.242, 0.024, 10); k.cyl(GO, 0, 3.605, 0, 0.342, 0.021, 10);
      k.lathe(IR, ROOF, 12); k.lathe(GO, FINIAL, 7);
    } else if (lod === 1) {
      k.cyl(IR, 0, 0.3, 0, 0.2, 0.6, 5, 0.085, true); k.cyl(IR, 0, 1.75, 0, 0.075, 2.4, 5, 0.066, true);
      k.cyl(GO, 0, 0.56, 0, 0.13, 0.1, 5, 0.13, true);
      k.cyl(IR, 0, 2.99, 0, 0.1, 0.14, 6, 0.27);
      k.cyl(IR, 0, 3.79, 0, 0.37, 0.36, 6, 0.07); k.cyl(GO, 0, 4.06, 0, 0.06, 0.2, 4, 0.01, true);
    } else {
      k.cyl(IR, 0, 1.5, 0, 0.1, 3.0, 3, 0.07, true); k.cyl(IR, 0, 3.8, 0, 0.36, 0.4, 4, 0.02, true);
    }
    if (opt.banner) {   // 长旗：横杆在 2.80 高，旗宽 0.42、长 1.2（乘路灯的放大倍数），旗面朝街的前后两头
      const y1 = 2.76, L = 1.2, x0 = 0.13, x1 = 0.55, rows = [6, 2, 1][lod];
      if (lod < 2 && !fine) { k.rod(IR, [0, 2.8, 0], [0.6, 2.8, 0], 0.02, 0.02, 4); k.rod(IR, [0.07, 2.52, 0], [0.42, 2.79, 0], 0.014, 0.014, 3); }
      if (lod === 0 && !fine) k.ball(GO, 0.62, 2.8, 0, 0.035, 0.035, 0.035, 0);
      for (let r = 0; r < rows; r++) {
        const ta = r / rows, tb = (r + 1) / rows, wa = 0.09 * ta * ta, wb = 0.09 * tb * tb;
        k.cloth('banner', [x0, y1 - L * tb, 0], [x1, y1 - L * tb, 0], [x0, y1 - L * ta, 0], [x1, y1 - L * ta, 0], C.white, [0.25, 0.75, 0.6], [wb, wb, wa, wa], [-tb * 2.6, -tb * 2.6, -ta * 2.6, -ta * 2.6], [0, 1 - tb, 1, 1 - ta]);
      }
    }
    if (opt.basket && lod < 2) {   // 吊花篮：钩子 + 三根细链 + 半球篮子 + 一圈花、垂下来的藤
      const bx = -0.5, by = 2.02;
      if (lod === 0) {
        if (!fine) {
        k.rod(IR, [0, 2.62, 0], [bx, 2.72, 0], 0.018, 0.014, 4); k.rod(IR, [-0.07, 2.4, 0], [bx * 0.8, 2.69, 0], 0.012, 0.012, 3);
        for (let q = 0; q < 3; q++) { const a = q * 2.094 + 0.5; k.rod(C.rope, [bx, 2.7, 0], [bx + Math.cos(a) * 0.2, by + 0.14, Math.sin(a) * 0.2], 0.006, 0.006, 3); }
        k.lathe(C.basket, [[0.02, 0], [0.13, 0.03], [0.2, 0.09], [0.22, 0.16]], 8, bx, by - 0.02, 0);
        }
      } else {
        k.rod(IR, [0, 2.62, 0], [bx, 2.72, 0], 0.018, 0.014, 3); k.lathe(C.basket, [[0.02, 0], [0.13, 0.03], [0.22, 0.16]], 6, bx, by - 0.02, 0);
      }
      const lv = fine ? 0 : lod + 1; bush(k.bl, opt.basket, { x: bx, y: by + 0.1, z: 0, r: 0.28, h: 0.36, seed: opt.basket === 'red' ? 2.3 : 3.6, lv, k: 0.9, amp: 0.02 });
      for (let q = 0; q < 3; q++) { const a = q * 2.094 + 1.1; vines(k.bl, { x: bx + Math.cos(a) * 0.16, y: by + 0.16, z: Math.sin(a) * 0.16, ox: Math.cos(a), oz: Math.sin(a), w: 0.32, len: 0.5, n: 4, seed: q + 3, lv, amp: 0.035, lip: 0.07 }); }
    }
    return k.done();
  }

  const FAR_T = ctx.half ? 28 : 54, NEAR_T = [FAR_T, FAR_T, 0], one = (t) => [t, t, t];
  // ---- 白石大花盆（车床）里的球形灌木 / 白石方花箱里的小树：主街上代替行道树（原作主街没有树）----
  const URN = [[0.3, 0], [0.32, 0.05], [0.24, 0.1], [0.2, 0.17], [0.24, 0.24], [0.4, 0.46], [0.47, 0.62], [0.47, 0.68], [0.51, 0.7], [0.51, 0.76], [0.44, 0.76], [0.4, 0.7]];
  const urnCol = (x, y) => (y > 0.69 ? C.stone : y > 0.5 && y < 0.63 ? C.belt : y < 0.06 ? C.stoneD : C.stone);
  function potTreeTpl(kind, seed, lod, flower) {
    const k = kit(lod === -2), fine = lod < 0, far = lod > 0; if (fine) { lod = 0; (kind === 'ball' ? SK.urn : SK.planter)(k.sk); }
    if (fine) { /* 精细版已经搭好 */ } else if (kind === 'ball') {
      k.lathe(urnCol, URN, far ? 8 : 12, 0, -0.06); k.cyl(C.soil, 0, 0.66, 0, 0.42, 0.04, far ? 8 : 12);
    } else {   // 方花箱：白石板 + 蓝色嵌板 + 四个角柱
      {
        k.box(C.stone, 0, 0.36, 0, 0.9, 0.84, 0.9); k.box(C.stoneD, 0, 0.8, 0, 0.98, 0.07, 0.98); k.box(C.soil, 0, 0.82, 0, 0.8, 0.05, 0.8);
        { for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { k.box(C.belt, dx * 0.455, 0.42, dz * 0.455, dx ? 0.02 : 0.62, 0.5, dx ? 0.62 : 0.02); k.box(C.gold, dx * 0.468, 0.42, dz * 0.468, dx ? 0.02 : 0.13, 0.13, dx ? 0.13 : 0.02); } for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.ball(C.gold, sx * 0.42, 0.88, sz * 0.42, 0.05, 0.075, 0.05, 0); }
      }
    }
    k.groundAO(0.5, 0.72);
    crown(k, kind, seed, fine && !k.lite ? -1 : lod);
    {   // 树脚下：一大丛矮矮的花围着树干，几绺常春藤从盆边垂下来
      const box = kind !== 'ball', lv = fine ? (k.lite ? 1 : 0) : lod + 1, y0 = box ? 0.82 : 0.66; bush(k.bl, flower, { x: 0, y: y0, z: 0, r: box ? 0.44 : 0.42, h: 0.34, seed: seed * 0.37 + 1, lv, k: 1.5 });
      for (let q = 0; q < 3; q++) { const a = (q + (seed & 1)) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a); vines(k.bl, { x: c * 0.36, y: y0 + 0.05 + (box ? 0 : 0.06), z: s * 0.36, ox: c, oz: s, w: 0.34, len: 0.3, n: 3, seed: seed + q, lv, lip: box ? 0.15 : 0.17 }); }
    }
    return k.done();
  }
  // ---- 门口的白釉蓝腰带花盆 ----
  const POT = [[0.165, 0], [0.182, 0.035], [0.2, 0.08], [0.235, 0.16], [0.262, 0.25], [0.272, 0.33], [0.262, 0.4], [0.245, 0.44], [0.286, 0.465], [0.29, 0.5], [0.24, 0.522]], potM = [0.52, 0.32].map((f) => lerpC(C.glaze, C.belt, f));
  const potCol = (x, y) => (y > 0.445 || y < 0.03 ? C.belt : y > 0.1 && y < 0.38 ? potM[y > 0.2 && y < 0.3 ? 1 : 0] : C.glaze);
  function doorPotTpl(lod, flower, seed) {
    const k = kit(lod === -2), fine = lod < 0, far = lod > 0; if (fine) { lod = 0; SK.doorPot(k.sk); }
    if (fine) { /* 精细版已经搭好 */ } else { const g = far ? 7 : 10; k.lathe(potCol, POT, g, 0, -0.05); k.cyl(C.soil, 0, 0.42, 0, 0.24, 0.04, g); k.cyl(C.glaze, 0, -0.028, 0, 0.2, 0.035, g, 0.283, true); }
    k.groundAO(0.3, 0.7);
    { const lv = fine ? 0 : lod + 1, a = seed + 1; bush(k.bl, flower, { x: 0, y: 0.43, z: 0, r: 0.31, h: 0.58, seed: seed + 1, lv, k: 1.2 }); vines(k.bl, { x: Math.cos(a) * 0.2, y: 0.51, z: Math.sin(a) * 0.2, ox: Math.cos(a), oz: Math.sin(a), w: 0.26, len: 0.26, n: 3, seed: seed + 2, lv, lip: 0.1 }); }   // 只垂一小绺（多了把白釉蓝腰带全盖住）
    return k.done();
  }
  // ---- 长椅：木条 + 深蓝铁脚（本地：长边沿 x、人朝 +z 坐）----
  function benchTpl(lod) {
    const k = kit(lod === -2), W = [C.wood, C.wood3, C.wood2, C.wood]; if (lod < 0) { SK.bench(k.sk); return k.groundAO(0.4, 0.75).done(); }
    if (lod === 0) {
      for (let j = 0; j < 4; j++) k.box(W[j], 0, 0.45, -0.13 + j * 0.125, 1.9, 0.035, 0.105);
      for (let j = 0; j < 3; j++) k.box(W[j + 1], 0, 0.6 + j * 0.135, -0.22 - j * 0.03, 1.9, 0.11, 0.03, 0, -0.2);
      for (const sx of [-0.82, 0, 0.82]) {
        k.box(C.iron, sx, 0.3, -0.24, 0.05, 1.3, 0.05, 0, -0.1); k.box(C.iron, sx, 0.1, 0.25, 0.05, 0.7, 0.05); k.box(C.iron, sx, 0.41, 0.03, 0.05, 0.05, 0.52);
        if (sx) { k.box(C.iron, sx, 0.66, 0.02, 0.045, 0.04, 0.5); k.box(C.iron, sx, 0.55, 0.25, 0.045, 0.24, 0.045); k.box(C.wood2, sx, 0.69, 0.03, 0.075, 0.025, 0.46); k.ball(C.gold, sx, 0.94, -0.3, 0.03, 0.03, 0.03, 0); }
      }
    } else { k.box(C.wood, 0, 0.45, 0.05, 1.9, 0.05, 0.5); k.box(C.wood3, 0, 0.72, -0.24, 1.9, 0.4, 0.04, 0, -0.2); for (const sx of [-0.82, 0.82]) k.box(C.iron, sx, 0.15, 0, 0.05, 0.7, 0.5); }
    return k.groundAO(0.4, 0.75).done();
  }
  // ---- 白石长花槽：槽身 + 蓝腰线 + 满满一排花，前后垂下来的藤（配方学第 41 层 scenery.js 的码头花槽：每 0.3 m 顶上一团花、前面垂一团叶）----
  function troughTpl(lod, kinds, seed) {
    const k = kit(lod === -2), L = 2.0, fine = lod < 0, far = lod > 0; if (fine) { lod = 0; SK.trough(k.sk); } else k.box(C.stone, 0, 0.27, 0, L, 0.5, 0.46);
    if (!fine) { k.box(C.stoneD, 0, 0.5, 0, L + 0.08, 0.06, 0.54); k.box(C.soil, 0, 0.525, 0, L - 0.1, 0.03, 0.4); k.box(C.belt, 0, 0.3, 0, L - 0.1, 0.23, 0.475); for (const sx of [-0.96, -0.31, 0.31, 0.96]) k.box(C.stone, sx, 0.3, 0, 0.09, 0.3, 0.49); for (const sx of [-1, 1]) k.box(C.stoneD, sx * (L / 2 - 0.16), 0.0, 0, 0.2, 0.12, 0.5); }
    k.groundAO(0.4, 0.72);
    const n = 5, lv = fine ? (k.lite ? 1 : 0) : lod + 1;
    for (let q = 0; q < n; q++) bush(k.bl, kinds[q % kinds.length], { x: (q - 2) * 0.385, y: 0.51, z: 0, r: 0.235, rz: 0.24, h: 0.37 + 0.05 * Math.sin(q * 2.4 + seed), seed: seed + q * 1.3 + 1, lv, k: 0.75 });
    for (const sz of [-1, 1]) vines(k.bl, { x: 0, y: 0.56, z: sz * 0.19, ox: 0, oz: sz, w: 1.7, len: 0.26, n: 6, seed: seed + sz * 3 + 5, lv, lip: 0.1 });
    return k.done();
  }
  // ---- 树池：树脚下一圈矮石沿，里面种一圈花 ----
  function ringTpl(lod, kinds, seed) {
    const k = kit(lod === -2), lv = lod === -1 ? 0 : lod < 0 ? 1 : lod + 1; if (lod < 0) { lod = 0; SK.treeRing(k.sk); }   /* 2026-12-28：-2（十几米外那级）的花改用中看的；以前跟脚边一样细，一圈花一万七千片。花槽、盆树也一样 */ else { k.lathe(C.stone, [[0.98, -0.25], [0.98, 0.16], [0.8, 0.16], [0.8, 0.05]], 12); k.cyl(C.soil, 0, 0.03, 0, 0.82, 0.08, 12); }
    k.groundAO(0.3, 0.75);
    const n = 6;
    for (let q = 0; q < n; q++) { const a = q * 6.2832 / n + seed; bush(k.bl, kinds[q % kinds.length], { x: Math.cos(a) * 0.5, y: 0.05, z: Math.sin(a) * 0.5, r: 0.3, h: 0.38 + 0.05 * Math.sin(q * 2), seed: seed + q * 1.7 + 1, lv, k: 0.85 }); }
    return k.done();
  }
  // ---- 木桶、木箱（一小堆）----
  const BARREL = [[0.24, 0], [0.29, 0.14], [0.32, 0.42], [0.29, 0.72], [0.24, 0.86], [0, 0.86]];
  function barrelsTpl(lod, seed) {
    const k = kit(lod === -2), R = rng(seed), fine = lod < 0, seg = lod > 0 ? 6 : 10; let nb = 0, top = null; const boxes = [];
    const WD = (h) => { const c = K(h); c.tk = MC.wood; return c; }, STV = ['#9A5C2C', '#C48A4C', '#85491F', '#B27238', '#D09C5E'].map(WD), SLT = ['#D0A469', '#A86E38', '#BE8A4E', '#94592A'].map(WD), avg = lod === 1 ? [WD('#B07640'), WD('#B98247')] : null;
    const barrel = (x, z, s) => {
      if (fine) { R(); SK.barrel(k.sk, x, z, s, 0.3 + nb * 0.7, -0.06, nb++ === 1); return; }   // 第二桶顶上盘一卷缆绳
      R(); const sd = 0.3 + nb++ * 0.7; k.lathe(avg ? avg[0] : (px, py, pz) => STV[((Math.round((Math.atan2(pz, px) / 6.2832) * seg) + seg) * 7 + (sd * 10 | 0)) % 5], BARREL, seg, x, -0.06, z, s);
      if (lod === 0) for (const [y, r] of [[0.07, 0.268], [0.24, 0.312], [0.64, 0.314], [0.82, 0.266]]) k.cyl(C.ironD, x, (y - 0.06) * s, z, r * s, 0.05 * s, seg, r * s, true);
    };
    const crate = (x, y, z, s, ry) => {
      if (fine) { R(); boxes.push([x, y - 0.05, z, s, ry]); return; }
      R(); if (avg) { k.box(avg[1], x, y + s / 2 - 0.05, z, s, s, s, ry); return; }
      k.box(C.basket, x, y + s * 0.46 - 0.05, z, s * 0.93, s * 0.9, s * 0.93, ry); for (let i = 0; i < 4; i++) k.box(SLT[(i * 3) % 4], x, y - 0.05 + s * (0.05 + 0.235 * (i + 0.5)), z, s, s * 0.2, s, ry);   // 四圈木条、中间露出暗缝
      for (const q of [-1, 1]) k.box(WD('#DDB67E'), x + Math.sin(ry) * q * s * 0.51, y - 0.05 + s * 0.5, z + Math.cos(ry) * q * s * 0.51, s * 1.13, s * 0.085, s * 0.03, ry, 0, 0.73 * q);
      top = [x, y - 0.05 + s, z, s];
    };
    barrel(0, 0, 1); barrel(0.66, 0.12, 0.92);
    crate(-0.72, 0, 0.05, 0.62, 0.2 + R() * 0.3); if (R() < 0.6) crate(-0.68, 0.62, 0.03, 0.46, R());
    if (R() < 0.5) barrel(0.3, 0.62, 0.8);
    if (lod === 0 && !fine && top) for (let i = 0; i < 5; i++) { const a = i * 1.2566, r = i === 4 ? 0 : 0.24; k.ball([C.appleR, C.appleY, C.appleR, C.appleG, C.appleR][i], top[0] + Math.cos(a) * r * top[3], top[1] + (i === 4 ? 0.08 : 0.0) * top[3], top[2] + Math.sin(a) * r * top[3], 0.19 * top[3], 0.12 * top[3], 0.19 * top[3], 0); }   // 最上面那箱的苹果：远看是几团红黄绿
    boxes.forEach((b, i) => SK.crate(k.sk, ...b, i === boxes.length - 1 ? (seed % 2 ? 1 : 3) : 0));   // 最上面那箱装苹果
    return k.groundAO(0.45, 0.7).done();
  }
  // ---- 咖啡座：圆桌 + 两把椅子 + 蓝白阳伞（原作主街没有店面：只在横街口、广场边放几组）----
  function cafeTpl(lod, seed) {
    const k = kit(lod === -2), fine = lod < 0; if (fine) { lod = 0; SK.cafe(k.sk, seed); SK.parasolFrame(k.sk, 0, -0.62, 2.75, 2.32, 1.35, 8, seed); }
    if (!fine) {
    k.cyl(C.cream, 0, 0.74, 0, 0.44, 0.04, lod ? 6 : 12); k.cyl(C.iron, 0, 0.36, 0, 0.035, 0.72, 4, 0.035, true); k.cyl(C.iron, 0, 0.0, 0, 0.24, 0.08, lod ? 5 : 8, 0.05);
    for (const s of [-1, 1]) {   // 椅子：圆座 + 四条腿 + 靠背
      const cx = s * 0.78, cz = 0.1 * s;
      k.cyl(C.royal, cx, 0.46, cz, 0.2, 0.05, lod ? 5 : 8);
      if (lod === 0) {
        for (const a of [-0.14, 0.14]) for (const b of [-0.14, 0.14]) k.cyl(C.wood2, cx + a, 0.2, cz + b, 0.02, 0.5, 4, 0.02, true);
        for (const b of [-0.15, 0.15]) k.cyl(C.wood2, cx + s * 0.18, 0.7, cz + b, 0.018, 0.5, 4, 0.018, true);
        k.box(C.wood, cx + s * 0.18, 0.92, cz, 0.03, 0.1, 0.36);
      } else k.box(C.wood2, cx + s * 0.18, 0.45, cz, 0.04, 0.95, 0.34);
    }
    }
    k.groundAO(0.4, 0.75);
    // 阳伞：伞柄在桌子后面一点；8 片伞面蓝白相间（软的：白布 × 顶点色）+ 一圈垂边
    const px = 0.0, pz = -0.62, top = 2.75, rim = 2.32, rr = 1.35, n = 8;
    if (!fine) { k.cyl(C.wood2, px, 1.35, pz, 0.03, 2.8, 4, 0.03, true); k.cyl(C.stoneD, px, 0.06, pz, 0.22, 0.2, lod ? 5 : 8, 0.16); }
    if (lod === 0 && !fine) k.ball(C.gold, px, top + 0.06, pz, 0.05, 0.07, 0.05, 0);
    const [u0, v0, u1, v1] = UVR.white, um = (u0 + u1) / 2, vm = (v0 + v1) / 2;
    for (let q = 0; q < n; q++) {
      const a0 = q * 6.2832 / n + seed, a1 = (q + 1) * 6.2832 / n + seed, col = q % 2 ? C.royal : C.cream, am = (a0 + a1) / 2;
      const A = [px + Math.cos(a0) * rr, rim, pz + Math.sin(a0) * rr], B = [px + Math.cos(a1) * rr, rim, pz + Math.sin(a1) * rr], nn = [Math.cos(am) * 0.5, 1, Math.sin(am) * 0.5];
      k.tri(k.sv(px, top, pz, 0, 1, 0, col, um, vm), k.sv(...B, ...nn, col, um, vm, 0.012, q), k.sv(...A, ...nn, col, um, vm, 0.012, q));
      if (fine) {   // 垂边：每片下缘一个波浪弧，底下一条金边
        for (let u = 0; u < 5; u++) { const f0 = u / 5, f1 = (u + 1) / 5, at = (f, d) => [A[0] + (B[0] - A[0]) * f, rim - d, A[2] + (B[2] - A[2]) * f], dp = (f) => 0.1 + 0.085 * Math.sin(f * Math.PI); k.cloth('white', at(f0, dp(f0)), at(f1, dp(f1)), at(f0, 0), at(f1, 0), col, [nn[0], 0.7, nn[2]], [0.03, 0.03, 0.012, 0.012], q); k.cloth('white', at(f0, dp(f0) + 0.014), at(f1, dp(f1) + 0.014), at(f0, dp(f0)), at(f1, dp(f1)), C.flagGold, [nn[0], 0.7, nn[2]], [0.03, 0.03, 0.03, 0.03], q); }
      } else if (lod === 0) k.cloth('white', [A[0], rim - 0.16, A[2]], [B[0], rim - 0.16, B[2]], A, B, col, [nn[0], 0.7, nn[2]], [0.03, 0.03, 0.012, 0.012], q);
    }
    return k.done();
  }

  // ================= ⑤ 摆在哪里 =================
  const items = [];   // 每样东西：{ x, y, z, yaw, s, l: [近, 中, 远] 样板, d: [近到多远, 中到多远, 远到多远], tint }
  // 坡：it.gx＝沿本地 x 每米高多少；it.step＝只挪椅子（|x| > 0.45 的部分整块升降）
  const slope = (it, step = 0) => { const c = Math.cos(it.yaw), n = Math.sin(it.yaw), h = 0.8; it.gx = clamp((islandH(it.x + c * h, it.z + n * h) - islandH(it.x - c * h, it.z - n * h)) / (2 * h), -0.3, 0.3); it.step = step; return it; };
  const put = (x, y, z, yaw, s, l, d, tint = null) => { const it = { x, y, z, yaw, s, l, d, tint, gx: 0, step: 0 }; items.push(it); return it; };
  const { GX0, GZ0, GW, GH } = lay.gridInfo;
  const gridAt = (x, z) => { const i = Math.floor(x - GX0), j = Math.floor(z - GZ0); return i < 0 || j < 0 || i >= GW || j >= GH ? -1 : lay.grid[i + j * GW]; };
  const roadY = (x, z) => islandH(x, z) + 0.35;   // 路面比地面高 0.35（跟 map.js 的道路一样）
  // 主街的座标：s＝从水门（WG）沿主街往上几米、o＝离中线几米（正＝往城堡走的右手边）
  const AX = (UG.x - WG.x) / AV_LEN, AZ = (UG.z - WG.z) / AV_LEN, NX = -AZ, NZ = AX;
  const av = (s, o) => [WG.x + AX * s + NX * o, WG.z + AZ * s + NZ * o];
  const yawTo = (sg) => Math.atan2(-NZ * sg, -NX * sg);          // 本地 +x 朝街中线
  const yawFace = (sg) => Math.atan2(NX * sg, -NZ * sg);         // 本地 +z 朝街中线
  // 主街两排楼
  const AVH = [];
  ctx.allHouses.forEach((h, hi) => { if (h.kind !== 'avenue') return; const dx = h.x - WG.x, dz = h.z - WG.z, o = dx * NX + dz * NZ; AVH.push({ h, hi, s: dx * AX + dz * AZ, o, sg: Math.sign(o), front: Math.abs(o) - h.d / 2 }); });
  AVH.sort((a, b) => a.s - b.s);
  const houseAt = (s, sg, margin = 0.6) => AVH.find((a) => a.sg === sg && Math.abs(s - a.s) <= a.h.w / 2 - margin);
  // 朝街那面墙：开间、门在哪几间，都照 map.js 真零件（wallParts）同一套公式（🔴那边改了开间 / 门的规则，这里要跟着改）
  //   wi：四面墙 0＝+z、1＝-z、2＝+x、3＝-x（跟 wallParts 一样）；u＝沿墙（±z 墙是房子本地 x、±x 墙是本地 z）
  function wallInfo(h, hi, wi) {
    const c = Math.cos(h.yaw), sn = Math.sin(h.yaw), zw = wi < 2, sgn = wi === 0 || wi === 2 ? 1 : -1, half = zw ? h.d / 2 : h.w / 2, W = zw ? h.w : h.d;
    const { g0, FH } = ctx.houseFloors(h), b0 = h.base + g0, k4 = hi * 4, GC = ctx.HOUSE_GC, seed = ctx.HOUSE_FAC[hi * 3 + 2];
    const [gL, gR] = wi === 0 ? [GC[k4 + 2], GC[k4 + 3]] : wi === 1 ? [GC[k4], GC[k4 + 1]] : wi === 2 ? [GC[k4 + 1], GC[k4 + 3]] : [GC[k4], GC[k4 + 2]];
    const bays = Math.max(1, Math.floor((W - 1) / 2.7)), bw = (W - 1) / bays;
    const gAt = (bi) => { const t = clamp((0.5 + (bi + 0.5) * bw) / W, 0, 1); return gL * (1 - t) + gR * t; };
    // 沿墙 u、离墙面往外 n → 世界 x, z
    const pt = (u, n) => { const lx = zw ? u : sgn * (half + n), lz = zw ? sgn * (half + n) : u; return [h.x + lx * c - lz * sn, h.z + lx * sn + lz * c]; };
    const doors = [];
    for (let bi = 0; bi < bays; bi++) if (ctx.doorIs(hi, wi, bi)) doors.push(bi);
    return { h, hi, wi, W, FH, b0, H: h.top - b0, bays, bw, seed, gAt, pt, nrm: zw ? [-sn * sgn, c * sgn] : [c * sgn, sn * sgn], tan: zw ? [c, sn] : [-sn, c], doors, uc: (bi) => -W / 2 + 0.5 + (bi + 0.5) * bw, gW: (u, n = 0.15) => islandH(...pt(u, n)) - b0, open: (bi) => doors.includes(bi) || FH * 0.3 >= gAt(bi) + 0.2 };
  }
  const frontWall = (a) => { const c = Math.cos(a.h.yaw), sn = Math.sin(a.h.yaw); return wallInfo(a.h, a.hi, -sn * -a.sg * NX + c * -a.sg * NZ > 0 ? 0 : 1); };   // 主街楼朝街那面
  // 横街口：主街这一侧 9~13 m 那里是路面（格子值 1）
  const mouth = (s, sg) => { for (let o = 9; o <= 13; o += 1) for (const ds of [-2, 0, 2]) { const [x, z] = av(s + ds, sg * o); if (gridAt(x, z) === 1) return true; } return false; };
  const used = [];   // 主街边已经摆了东西的位置 [s, 哪边, 半长]
  const freeS = (s, sg, half) => !mouth(s, sg) && !used.some(([s1, g1, h1]) => g1 === sg && Math.abs(s - s1) < half + h1);
  const slot = (s, sg, half) => { for (let k = 0; k < 5; k++) { const t = s + k * 2.5; if (freeS(t, sg, half)) { used.push([t, sg, half]); return t; } } return null; };
  const RD = rng(6501);

  // ---- 样板库 ----
  const LAMP_D = [50, 150, 1e9];
  const T = {
    lampAv: ['red', 'pink'].map((f) => [0, 1, 2].map((l) => lampTpl(l, { banner: true, basket: f }))),
    lamp: [0, 1, 2].map((l) => lampTpl(l)),
    lampB: ['red', 'blue'].map((f) => [0, 1, 2].map((l) => lampTpl(l, { basket: f }))),
    ball: ['blue', 'pink'].map((f, i) => [0, 1, 2].map((l) => potTreeTpl('ball', 3 + i, l, f))),
    small: ['red', 'blue', 'pink'].map((f, i) => [0, 1, 2].map((l) => potTreeTpl('small', 11 + i * 7, l, f))),
    cypressPot: [0, 1, 2].map((l) => { const k = kit(); k.box(C.stone, 0, 0.36, 0, 0.9, 0.84, 0.9); { for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) k.box(C.gold, dx * 0.468, 0.42, dz * 0.468, dx ? 0.02 : 0.13, 0.13, dx ? 0.13 : 0.02); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.ball(C.gold, sx * 0.42, 0.88, sz * 0.42, 0.05, 0.075, 0.05, 0); k.box(C.soil, 0, 0.82, 0, 0.8, 0.05, 0.8); k.box(C.stoneD, 0, 0.8, 0, 0.98, 0.07, 0.98); for (const [dx, dz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) k.box(C.belt, dx * 0.455, 0.42, dz * 0.455, dx ? 0.02 : 0.62, 0.5, dx ? 0.62 : 0.02); } k.groundAO(0.5, 0.72); crown(k, 'cyp2', 5, l); return k.done(); }),
    doorPot: ['red', 'pink', 'red', 'blue'].map((f, i) => [doorPotTpl(0, f, i * 1.7), doorPotTpl(1, f, i * 1.7), null]),
    bench: [benchTpl(0), benchTpl(1), null],
    ring: [['blue', 'pink'], ['pink', 'red', 'blue'], ['blue', 'ivy', 'pink']].map((kd, i) => [ringTpl(0, kd, i * 1.3), ringTpl(1, kd, i * 1.3), null]),
    trough: [['blue', 'pink', 'blue'], ['red', 'pink'], ['pink', 'blue', 'red']].map((kd, i) => [troughTpl(0, kd, i * 2.3), troughTpl(1, kd, i * 2.3), null]),
    barrels: [21, 22, 23].map((sd) => [barrelsTpl(0, sd), barrelsTpl(1, sd), null]),
    cafe: [0.2, 0.9].map((sd) => [cafeTpl(0, sd), cafeTpl(1, sd), null]),
    tree: {},
  };
  // 精细版 / 省面版搭到多远（米）：东西越小越近才换（一件 1.4~7 千面，全部 26 m 内都换会多 9 万面）。省面版＝同一份搭法少三分之二的面，颜色形状一样，换的时候看不出
  const ALL = [];   // 全部要做的精细版（开场空闲时一样一样先做好，走近时才不会卡一下）
  const fullOf = (a, kind, seed) => { if (ctx.half || !LEAFY[kind]) return a; let t = null; a.full = () => t || (t = treeTpl(kind, seed, -1, LEAFY[kind])); a.fd2 = 13 * 13; ALL.push(a.full); return a; };   // 近处长真叶子的那一份：第一次走近（或开好以后有空）才做
  const fineOf = (a, make, fd = 16, ld = 0) => { let t = null, t2 = null; a.fd2 = fd * fd; a.fine = () => t || (t = make(-1)); a.fineOk = () => !!t; ALL.push(a.fine); if (ld) { a.ld2 = ld * ld; a.lite = () => t2 || (t2 = make(-2)); ALL.push(a.lite); } };
  ['red', 'pink'].forEach((f, i) => fineOf(T.lampAv[i], (v) => lampTpl(v, { banner: true, basket: f }), 13, 21)); fineOf(T.lamp, (v) => lampTpl(v), 13, 21); ['red', 'blue'].forEach((f, i) => fineOf(T.lampB[i], (v) => lampTpl(v, { basket: f }), 13, 21));
  ['blue', 'pink'].forEach((f, i) => fineOf(T.ball[i], (v) => potTreeTpl('ball', 3 + i, v, f), 14, 22)); ['red', 'blue', 'pink'].forEach((f, i) => fineOf(T.small[i], (v) => potTreeTpl('small', 11 + i * 7, v, f), 14, 22));
  fineOf(T.cypressPot, (v) => { const k = kit(v === -2); SK.planter(k.sk); k.groundAO(0.5, 0.72); crown(k, 'cyp2', 5, 0); return k.done(); }, 14, 22);
  ['red', 'pink', 'red', 'blue'].forEach((f, i) => fineOf(T.doorPot[i], (v) => doorPotTpl(v, f, i * 1.7), 7.5, 11)); fineOf(T.bench, (v) => benchTpl(v), 13, 24);
  [['blue', 'pink'], ['pink', 'red', 'blue'], ['blue', 'ivy', 'pink']].forEach((kd, i) => fineOf(T.ring[i], (v) => ringTpl(v, kd, i * 1.3), 10, 17)); [['blue', 'pink', 'blue'], ['red', 'pink'], ['pink', 'blue', 'red']].forEach((kd, i) => fineOf(T.trough[i], (v) => troughTpl(v, kd, i * 2.3), 11, 19));
  [21, 22, 23].forEach((sd, i) => fineOf(T.barrels[i], (v) => barrelsTpl(v, sd), 10, 18)); [0.2, 0.9].forEach((sd, i) => fineOf(T.cafe[i], (v) => cafeTpl(v, sd), 10, 18));
  T.bollard = [0, 1, 2].map((l) => { const k = kit(), g = [10, 6, 4][l]; k.lathe(C.iron, [[0.3, 0.06], [0.2, 0.2], [0.19, 0.5], [0.33, 0.66], [0.22, 0.785], [0, 0.8]], g); if (l < 2) k.cyl(C.rope2, 0, 0.34, 0, 0.235, 0.2, g, 0.235); return k.done(); }); fineOf(T.bollard, (v) => { const k = kit(v === -2); SK.bollard(k.sk); return k.done(); }, 13, 24);
  for (const kind of ['linden', 'holm', 'lilac', 'snow', 'cypress']) T.tree[kind] = [0, 1, 2].map((v) => { const a = one(treeTpl(kind, 31 + v * 17 + kind.length, 0)); fineOf(a, () => treeTpl(kind, 31 + v * 17 + kind.length, -1), 18); return fullOf(a, kind, 31 + v * 17 + kind.length); });

  // ---- 主街：路灯（挂长旗、吊花篮）每 24 m 一对；中间隔 12 m 一对白石花盆（球形灌木 / 小树轮流）；长椅每 40 m 一张两边轮流 ----
  //      都贴着路边（离中线 6.6~7.8 m：行人只走到 6 m），横街口让开
  const avLamps = [];
  // 2026-12-21：主街的灯不立在门口正前面（门口 2.6 m 内），顺着街挪开（一次 1.8 m）
  const slotL = (s0, sg) => { for (let k = 0; k < 7; k++) { const t = s0 + k * 1.8, [x, z] = av(t, sg * 7.35); if (freeS(t, sg, 0.6) && !(ctx.DOOR_PTS || []).some((d) => Math.hypot(d[0] - x, d[1] - z) < 2.6)) { used.push([t, sg, 0.6]); return t; } } return null; };
  for (let k = 0; k <= 10; k++) for (const sg of [-1, 1]) {
    const s = slotL(31 + 24 * k, sg); if (s === null || s > 284) continue;
    const [x, z] = av(s, sg * 7.35), y = roadY(x, z) - 0.03, S = 1.45;
    put(x, y, z, yawTo(sg), S, T.lampAv[(k + (sg > 0 ? 1 : 0)) % 2], LAMP_D);
    avLamps.push([x, y + 3.34 * S, z, yawTo(sg), S]);
  }
  for (let k = 0; k <= 9; k++) for (const sg of [-1, 1]) {
    const s = slot(43 + 24 * k, sg, 0.9); if (s === null || s > 282) continue;
    const [x, z] = av(s, sg * 7.2), ball = (k + (sg > 0 ? 1 : 0)) % 2 === 0;
    put(x, roadY(x, z), z, RD() * 6.28, ball ? 1.15 + RD() * 0.15 : 1.05 + RD() * 0.2, ball ? T.ball[k % 2] : T.small[k % 3], [45, 130, 300]);
  }
  for (let k = 0; k <= 6; k++) {
    const sg = k % 2 ? 1 : -1, s = slot(37 + 40 * k, sg, 1.3); if (s === null || s > 282) continue;
    const [x, z] = av(s, sg * 7.3);
    slope(put(x, roadY(x, z) - 0.005, z, yawFace(sg), 1, T.bench, [45, 120, 0]));
  }
  for (let k = 0; k <= 9; k++) for (const sg of [-1, 1]) {   // 长花槽：路灯和花盆中间的空当
    const s = slot(49 + 24 * k, sg, 1.3); if (s === null || s > 282) continue;
    const [x, z] = av(s, sg * 7.45);
    slope(put(x, roadY(x, z) + 0.02, z, Math.atan2(AZ, AX), 1, T.trough[(k + (sg > 0 ? 1 : 0)) % 3], [45, 120, 0]));
  }
  // 夜里：主街新路灯的灯晕、地上的暖光（NIGHT.ground＝夜灯光照图；主街路面比旁边高，不贴圆片）
  for (const [x, y, z, yaw, s] of avLamps) NIGHT.halos.push([x, y, z, 3.6, LAMP_WARM, { k: 'street', s, yaw }]);
  // 壁灯、城门灯、石柱灯、门灯、迷宫区路灯的铁件（造型在 lamp.js 的 FIX）
  {
    const LV = { wall: [8, 13, 21, 46, 170], gate: [12, 20, 30, 66, 260], post: [9, 15, 22, 46, 180], lab: [9, 15, 22, 46, 180], door: [6, 9, 13, 26, 70] }, FT = {};
    for (const kd in LV) { const mkF = (q, lite) => { const k = kit(lite); FIX[kd](k.sk, q); return k.done(); }, a = [mkF(1), mkF(2), mkF(3)]; fineOf(a, (v) => (v === -2 ? mkF(1, true) : mkF(0)), LV[kd][0], LV[kd][1]); FT[kd] = a; }
    for (const f of NIGHT.fix) { const it = put(f.x, f.y, f.z, f.yaw, f.s, FT[f.k], LV[f.k].slice(2)); if (f.v) it.tv = f.v; }
  }

  // ---- 水门码头台：灯柱（立在小石墩上）、系船铁柱（位置来自 gates.js）----
  if (ctx.quay) { for (const [x, y, z, r] of ctx.quay.lamps) put(x, y, z, r, 0.92, T.lamp, LAMP_D); for (const [x, y, z, r] of ctx.quay.bollards) put(x, y, z, r, 1, T.bollard, [45, 130, 400]); }

  // ---- 遮阳棚挂在哪几间（先算好，爬藤和紫藤要让开）：从靠横街那一间往里找，第一间有门或有窗、棚子又高过人头的；整面都没有就不挂（2026-12-23：以前有三个棚子挂在没门没窗的空墙上）----
  const awnSpots = [], awnOf = new Map();   // [哪栋, 墙面, 哪一头, 哪一间]；哪栋 → 棚子占的 [u0, u1]
  {
    const spots = [];   // [哪栋, 哪一头]
    for (const sg of [-1, 1]) {
      const row = AVH.filter((a) => a.sg === sg);
      if (row[0]) spots.push([row[0], 'lo']);   // 水门前广场边：每排第一栋靠水门那一间
      for (let i = 1; i < row.length; i++) {
        const gap = (row[i].s - row[i].h.w / 2) - (row[i - 1].s + row[i - 1].h.w / 2);
        if (gap > 4.2) { spots.push([row[i - 1], 'hi'], [row[i], 'lo']); }   // 横街口（5 m 宽的横街才算，3 m 的石阶巷不算）
      }
    }
    for (const [a, which] of spots) {
      const F = frontWall(a), dirS = F.tan[0] * AX + F.tan[1] * AZ > 0 ? 1 : -1;   // 沿墙 u 增加＝往上走还是往下走
      const from = (which === 'hi') === (dirS > 0) ? F.bays - 1 : 0, step = from ? -1 : 1, L = awnOf.get(a.hi) || [], wA = Math.min(F.bw * 0.94, 2.9); let bi = from;
      while (bi >= 0 && bi < F.bays && !(F.open(bi) && F.FH * 0.985 - 0.82 - F.gW(F.uc(bi), 1.2) > 1.8 && !L.some(([u0, u1]) => F.uc(bi) > u0 - 1 && F.uc(bi) < u1 + 1))) bi += step;
      if (bi < 0 || bi >= F.bays) bi = -1; else { L.push([F.uc(bi) - wA / 2, F.uc(bi) + wA / 2]); awnOf.set(a.hi, L); }
      awnSpots.push([a, F, dirS, bi, from]);
    }
  }

  // ---- 门口成对的花盆、墙脚的木桶木箱、爬藤和紫藤（主街两排楼）----
  let nDoorPots = 0, nVines = 0; const POTS = [], potBase = (x, z, r = 0.3) => { let lo = islandH(x, z); for (let k = 0; k < 8; k++) lo = Math.min(lo, islandH(x + r * Math.cos(k * 0.7854), z + r * Math.sin(k * 0.7854))); return lo - 0.014; };   // potBase：花盆脚下那一圈最低的地方（底盘整个埋进去，才不会露出半圈蓝边）
  const vineTpls = [];
  AVH.forEach((a, ai) => {
    const F = frontWall(a);
    for (const bi of F.doors) for (const sd of [-1, 1]) {
      const [x, z] = F.pt(F.uc(bi) + sd * 1.2, 0.42), pr = RD() * 6.28, ps = 1 + RD() * 0.15;
      if (POTS.some(([a, b]) => Math.hypot(a - x, b - z) < 0.85)) continue; POTS.push([x, z]);   // 两扇门挨着：中间只摆一盆
      put(x, potBase(x, z), z, pr, ps, T.doorPot[(a.hi + bi) % 4], [42, 110, 0]); nDoorPots++;
    }
    if (ai % 5 === 2 && !F.doors.includes(F.bays - 1)) {   // 木桶木箱：靠在墙的一头
      const [x, z] = F.pt(F.W / 2 - 1.4, 0.5);
      slope(put(x, islandH(x, z) - 0.02, z, Math.atan2(F.tan[1], F.tan[0]), 1, T.barrels[ai % 3], [42, 110, 0]));
    }
    const hv = ctx.fHash(a.hi, 23, 0, 12);
    if (hv < 0.11) {   // 一成的房子长紫藤：沿二楼线脚垂下来（往上爬的常春藤改在 parts.js 的 wallVine 长）
      nVines++;
      const wist = hv < 0.11, ry = Math.atan2(F.nrm[0], F.nrm[1]), [ox, oz] = F.pt(0, 0), oy = F.b0;
      const P = (u, v, n) => [F.tan[0] * u + F.nrm[0] * n, v, F.tan[1] * u + F.nrm[1] * n];   // 墙面座标 → 样板的本地座标（原点＝墙面中间、一楼地板高）
      const mk = (lod0) => {
        const lv = lod0 < 0 ? 0 : lod0 + 1, lod = Math.max(0, lod0), k = kit(), RR = rng(6540 + a.hi), AW = awnOf.get(a.hi) || [], inAw = (u, m = 0.3) => AW.some(([a0, a1]) => u > a0 - m && u < a1 + m), e0 = RR() < 0.5 ? -1 : 1, cor = (e) => inAw(e * (F.W / 2 - 0.9), 0);
        const end = cor(e0) && !cor(-e0) ? -e0 : e0, u0 = end * (F.W / 2 - 0.32), gV = Math.min(F.gW(u0, 0.1), F.gW(u0 - end * 0.3, 0.2));   // 这一头挂了遮阳棚就换另一头爬；gV：茎脚那里真正的地面（以前用整间的平均，茎停在半空）
        // 2026-12-24 重做：同一面墙的藤用真的长法（茎 → 分枝 → 叶子一层压一层），叶尖一律朝下；花是正着开的一小簇，下半截藏在叶子后面
        const wall = (u, v, n) => ({ v: (x, y, z, nx, ny, nz, ...e) => k.bl.v(...P(u + x, v - z, n + y), ...P(nx, -nz, ny), ...e), t: k.bl.t });   // 从墙上往外长的一丛：样板的「上」＝墙朝外、z＝往下
        const leafy = (u, v, n, w, h, t, sd) => bush(wall(u, v, n), 'wleaf', { x: 0, y: 0, z: 0, r: w * 0.5, rz: h * 0.5, h: 0.2, seed: sd, lv, k: Math.min(1.7, w * h * 2.6), amp: 0.01, fall: [0, 0, 1], tint: [t * (0.94 + 0.24 * (t - 0.8)), t, t * (0.96 - 0.3 * (t - 0.8))] });   // 叶子：暗的偏蓝绿、嫩的偏黄
        if (wist) {
          const v1 = F.FH + 0.12, span = Math.min(F.W - 1.2, 5.5 + RR() * 3.5), u1 = u0 - end * span, tw = (t, s) => [u0 - end * (0.12 * t + 0.05) + s * 0.055 * Math.sin(t * 7), gV - 0.25 + (v1 - gV + 0.25) * t, 0.11 + s * 0.045 * Math.cos(t * 7)];
          if (lod === 0) {   // 两股老茎互相缠着往上，到二楼线脚再横着走
            for (const s of [-1, 1]) for (let q = 0; q < 5; q++) k.rod(q % 2 ? C.barkD : C.bark, P(...tw(q / 5, s)), P(...tw((q + 1) / 5, s)), 0.05 - q * 0.004, 0.046 - q * 0.004, 4);
            for (let q = 0; q < 4; q++) k.rod(C.barkD, P(u0 - end * (0.17 + (span - 0.17) * q / 4), v1 + 0.04 * Math.sin(q * 2.2), 0.15), P(u0 - end * (0.17 + (span - 0.17) * (q + 1) / 4), v1 + 0.04 * Math.sin(q * 2.2 + 2.2), 0.15), 0.034 - q * 0.005, 0.029 - q * 0.005, 4);
          }
          for (let t = 0.1, i = 0; t < span; t += 0.5, i++) {   // 三级用同一串随机数：叶子、花串都在同一个位置
            const u = u0 - end * t, aw = inAw(u, 0.35), e = Math.min(1, (span - t) / 1.6), wob = Math.sin(t * 1.9 + a.hi) * 0.07, q = [RR(), RR(), RR(), RR()];   // 遮阳棚上面：叶子抬高一点、花串不垂（以前从棚布里穿出来）；e：越往尾巴越稀
            leafy(u, v1 + 0.1 + wob + q[0] * 0.12 + (aw ? 0.14 : 0), 0.1 + q[1] * 0.05, 0.85 + 0.25 * q[1], (0.5 + 0.18 * q[2]) * (0.7 + 0.3 * e), 1.0 + 0.3 * q[3], i * 1.3 + a.hi * 0.17 + 1);
            for (let s = 0; s < 5; s++) { const r1 = RR(), r2 = RR(), r3 = RR(); if (aw || r3 > 0.5 + 0.5 * e) continue; const [x, y, z] = P(u + (s - 2) * 0.1 + (r2 - 0.5) * 0.1, v1 + 0.06 + wob - 0.05 * (s % 2), 0.17 + 0.13 * (s % 2) + 0.06 * r2); raceme(k.bl, { x, y, z, len: (0.32 + 0.48 * r1 * r1 + 0.1 * r3) * (0.65 + 0.35 * e), seed: i * 5 + s + a.hi * 0.31, lv }); }
          }
          for (let v = gV + 1.15; v < v1 - 0.1; v += 0.42) { const u = u0 - end * 0.12 + (RR() - 0.5) * 0.34, z = 0.6 + 0.3 * RR(), tn = 0.8 + 0.4 * RR(); if (!(inAw(u, 0.2) && v > F.FH * 0.985 - 1.2)) leafy(u, v, 0.06, z, z, tn, v + a.hi * 0.11); }
        }
        return k.done();
      }, tpl = [mk(0), mk(1), null]; fineOf(tpl, mk, 13);
      vineTpls.push(tpl);
      put(ox, oy, oz, 0, 1, tpl, [70, 180, 0]);   // 用同一份样板：近看那级才换得到
    }
  });

  // ---- 住宅区：门口摆一盆花（六成的门；每栋四面墙的门都照墙上画的那套规则找）。只摆在比较平、旁边没有别的房子的地方 ----
  let nHomePots = 0;
  ctx.allHouses.forEach((h, hi) => {
    if (h.kind !== 'house' || !h.floors || h.v || h.gone || hi >= lay.houses.length) return;
    for (let wi = 0; wi < 4; wi++) {
      const F = wallInfo(h, hi, wi);
      for (const bi of F.doors) {
        const r = ctx.fHash(hi, wi * 16 + bi, 0, 13); if (r > 0.6) continue;
        const sd = r < 0.3 ? -1 : 1, [x, z] = F.pt(F.uc(bi) + sd * 1.15, 0.4), g = gridAt(x, z);
        if (g === 2 || g < 0) continue;                                           // 贴着隔壁的房子
        const y = islandH(x, z);
        if (Math.abs(y - (F.b0 + F.gAt(bi))) > 0.3 || Math.abs(islandH(x + F.tan[0], z + F.tan[1]) - islandH(x - F.tan[0], z - F.tan[1])) > 0.45) continue;   // 门口太斜、或地面跟墙脚对不上（花盆会浮着 / 埋掉）
        let potLo = y, potHi = y; for (let k = 0; k < 8; k++) { const q = islandH(x + 0.36 * Math.cos(k * 0.7854), z + 0.36 * Math.sin(k * 0.7854)); potLo = Math.min(potLo, q); potHi = Math.max(potHi, q); } if (potHi - potLo > 0.2) continue;
        put(x, Math.min(y - 0.02, potLo) - 0.014, z, r * 40, 0.95 + r * 0.3, T.doorPot[(hi + bi + wi) % 4], [40, 85, 0]); nHomePots++;
      }
    }
  });

  // ---- 彩旗串：跨主街每 24~30 m 一条（白、王蓝、天蓝、金，偶尔红），两头系在楼面上；绳子是硬的、三角小旗是软的（顶点着色器里摆，学第 41 层 pennant.js / scenery.js 的三角彩旗）----
  //      （工作包写的是 InstancedMesh：这里直接并进「软的」那一个网格，一次绘制都不多）
  let nBunting = 0;
  {
    const FLAGC = [C.cream, C.royal, C.sky, C.flagGold, C.cream, C.royal, C.sky, C.red];
    const [fu0, fv0, fu1, fv1] = UVR.white, um = (fu0 + fu1) / 2, vm = (fv0 + fv1) / 2;
    for (let s = 38; s < 280; s += 24 + RD() * 6) {
      const L = houseAt(s, -1), Rr = houseAt(s, 1); if (!L || !Rr) continue;
      const [xa, za] = av(s, -(L.front - 0.06)), [xb, zb] = av(s, Rr.front - 0.06), yr = roadY(...av(s, 0));
      const ya = Math.min(yr + 8.3, L.h.top - 0.7), yb = Math.min(yr + 8.3, Rr.h.top - 0.7), span = Math.hypot(xb - xa, zb - za), dip = span * 0.085;
      const k = kit(), n = Math.round(span / 0.46), pts = [];
      for (let i = 0; i <= n; i++) { const f = i / n; pts.push([(xb - xa) * f, ya - yr + (yb - ya) * f - 4 * dip * f * (1 - f), (zb - za) * f]); }
      for (let i = 0; i < n; i += 2) k.rod(C.rope, pts[i], pts[Math.min(n, i + 2)], 0.012, 0.012, 3);
      const dx = (xb - xa) / span, dz = (zb - za) / span;
      for (let i = 1; i < n - 1; i++) {
        const p = pts[i], q = pts[i + 1], col = FLAGC[(i * 3 + nBunting) % FLAGC.length], mx = (p[0] + q[0]) / 2, mz = (p[2] + q[2]) / 2, my = (p[1] + q[1]) / 2 - 0.44;
        const nn = [AX * 0.5, 0.85, AZ * 0.5];   // 法线偏上：正反面都亮
        k.tri(k.sv(p[0] + dx * 0.04, p[1], p[2] + dz * 0.04, ...nn, col, um, vm, 0.006, i), k.sv(q[0] - dx * 0.04, q[1], q[2] - dz * 0.04, ...nn, col, um, vm, 0.006, i), k.sv(mx, my, mz, ...nn, col, um, vm, 0.11, i * 0.9, 0.03));
      }
      put(xa, yr, za, 0, 1, [k.done(), null, null], [190, 0, 0]); nBunting++;
    }
  }

  // ---- 条纹遮阳棚 + 咖啡座：只在横街口两边的楼、水门前广场边（原作主街没有店面）----
  let nAwn = 0, nCafe = 0;
  {
    const STRIPE = [C.royal, C.cream];
    for (const [a, F, dirS, bi, from] of awnSpots) {
      if (bi < 0) { if (slot(a.s + dirS * F.uc(from), a.sg, 1.6) !== null) RD(); continue; }   // 整面没有门窗：不挂棚子也不摆桌子（乱数照抽，后面的东西才不会跟着变）
      const uc = F.uc(bi), wA = Math.min(F.bw * 0.94, 2.9), y1 = F.FH * 0.985, y0 = y1 - 0.62, out = 1.3;
      const [ox, oz] = F.pt(uc, 0), P = (u, v, n) => [F.tan[0] * u + F.nrm[0] * n, v, F.tan[1] * u + F.nrm[1] * n];
      const tpl = [0, 1].map((lod) => {
        const k = kit(), ns = lod ? 5 : 9, sw = wA / ns, nn = [F.nrm[0] * 0.5, 0.9, F.nrm[1] * 0.5];
        for (let j = 0; j < ns; j++) {
          const ua = -wA / 2 + j * sw, ub = ua + sw, col = STRIPE[j % 2];
          k.cloth('white', P(ua, y0, out), P(ub, y0, out), P(ua, y1, 0.05), P(ub, y1, 0.05), col, nn, [0.012, 0.012, 0, 0], j);
          if (lod === 0) k.cloth('white', P(ua, y0 - 0.2, out), P(ub, y0 - 0.2, out), P(ua, y0, out), P(ub, y0, out), col, [F.nrm[0], 0.4, F.nrm[1]], [0.035, 0.035, 0.012, 0.012], j);
        }
        if (lod === 0) { for (const sd of [-1, 1]) { k.rod(C.iron, P(sd * wA / 2, y0, out), P(sd * wA / 2, y1 - 0.9, 0.04), 0.016, 0.016, 3); k.rod(C.iron, P(sd * wA / 2, y0, out), P(sd * wA / 2, y1, 0.05), 0.014, 0.014, 3); } k.rod(C.iron, P(-wA / 2, y0, out), P(wA / 2, y0, out), 0.016, 0.016, 3); }
        return k.done();
      });
      put(ox, F.b0, oz, 0, 1, [tpl[0], tpl[1], null], [70, 200, 0]); nAwn++;
      ctx.AWN_BAYS.add(F.hi * 64 + F.wi * 16 + bi); ctx.forgetParts(F.hi);
      // 咖啡座：遮阳棚前面的路边
      const sC = a.s + (dirS * uc), sg = a.sg, s2 = slot(sC, sg, 1.6);
      if (s2 !== null) { const [x, z] = av(s2, sg * 7.05); slope(put(x, roadY(x, z) - 0.02, z, Math.atan2(AZ, AX) + (RD() - 0.5) * 0.5, 1, T.cafe[nCafe % 2], [45, 130, 0]), 0.78); nCafe++; }
    }
  }

  // ---- 真正的树：水门前广场两边、城门前、湖滨街靠湖那一侧、横街边没盖房子的空当（常绿深浅绿为主，每 4~5 棵一棵开淡紫或白花）----
  //      躲开房子（格子值 2）、路面（值 1）、已经有的树、亚丝娜家窗前那片（layout.js 的 asuna.win：窗前 75 m、左右 40 度不能有东西挡）
  const trees = []; let nTreeOff = 0;
  {
    const RT = rng(6502), TD = ctx.treeSwap ? NEAR_T : [50, 140, 1e9];   // 54 米外换成照片板（fartree.js）
    const old = new Map();   // 已经有的树（layout 种的）：8 m 一格
    for (const t of lay.trees) { if (t.gone) continue; const key = `${Math.floor(t.x / 8)},${Math.floor(t.z / 8)}`; if (!old.has(key)) old.set(key, []); old.get(key).push(t); }
    const nearOld = (x, z, r) => { const gx = Math.floor(x / 8), gz = Math.floor(z / 8); for (let i = gx - 1; i <= gx + 1; i++) for (let j = gz - 1; j <= gz + 1; j++) for (const t of old.get(`${i},${j}`) || []) if (Math.hypot(t.x - x, t.z - z) < r) return true; return false; };
    const A = lay.asuna, wx0 = A ? A.x + A.win.x * 5 : 0, wz0 = A ? A.z + A.win.z * 5 : 0;
    const inWinCone = (x, z) => { if (!A) return false; const dx = x - wx0, dz = z - wz0, d = Math.hypot(dx, dz); if (Math.hypot(x - A.x, z - A.z) < 14) return true; return d < 85 && (dx * A.win.x + dz * A.win.z) / (d || 1) > 0.7; };
    // outOk：格子只盖到 z＝-310，水门前广场靠湖那一半在格子外面（那里没有房子，改成量离城墙、塔楼多远）
    const clear = (x, z, r, roadOk = false, outOk = false) => { for (let dx = -r; dx <= r; dx += 1) for (let dz = -r; dz <= r; dz += 1) { if (dx * dx + dz * dz > r * r + 0.5) continue; const g = gridAt(x + dx, z + dz); if (g === 2 || (g < 0 && !outOk) || (!roadOk && g === 1)) return false; } return true; };
    const houseNear = (x, z, r) => lay.houses.some((h) => { if (h.gone) return false; const c = Math.cos(h.yaw), s = Math.sin(h.yaw), dx = x - h.x, dz = z - h.z; return Math.abs(dx * c + dz * s) < h.w / 2 + r && Math.abs(-dx * s + dz * c) < h.d / 2 + r; });
    // 水门前那一带的路（格子外面，直接量离路的折线多远）：回离最近那条路的路边几米（负的＝在路面上）
    const wgRoads = lay.roads.filter((rd) => rd.pts.some((p) => Math.hypot(p[0] - WG.x, p[1] - WG.z) < 60));
    const roadEdge = (x, z) => {
      let m = 1e9;
      for (const rd of wgRoads) for (let i = 1; i < rd.pts.length; i++) {
        const a = rd.pts[i - 1], b = rd.pts[i], vx = b[0] - a[0], vz = b[1] - a[1], f = clamp(((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1), 0, 1);
        m = Math.min(m, Math.hypot(a[0] + vx * f - x, a[1] + vz * f - z) - rd.width / 2);
      }
      return m;
    };
    const nearWall = (x, z, r) => {
      for (const t of lay.towers) if (Math.hypot(t.x - x, t.z - z) < r + t.r) return true;
      for (const { a, b } of lay.wall) {
        const vx = b[0] - a[0], vz = b[1] - a[1], f = clamp(((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1), 0, 1);
        if (Math.hypot(a[0] + vx * f - x, a[1] + vz * f - z) < r) return true;
      }
      return false;
    };
    const plant = (x, z, kind, s, minD = 6.5) => {
      if ((ctx.gateD && ctx.gateD(x, z) < 3.2) || inWinCone(x, z) || castleDist(x, z) < 6 || nearOld(x, z, 3.2) || trees.some((t) => Math.hypot(t[0] - x, t[1] - z) < minD)) return false;
      { const r = ctx.roadInfo && ctx.roadInfo(x, z); if (r && r.edge < 0.7) return false; }   // 真的路面、楼梯上不种（上面的格子是旧的路线；2026-12-22 检查：有棵树长在楼梯正中间）
      const y0 = islandH(x, z); if (y0 < 2.3) return false;
      const k = kind || (RT() < 0.22 ? (RT() < 0.6 ? 'lilac' : 'snow') : RT() < 0.55 ? 'linden' : 'holm');
      const v = 0.94 + RT() * 0.1, tint = [v * (0.97 + RT() * 0.08), v, v * (0.95 + RT() * 0.08)];
      trees.push([x, z, k]);   // 登记原来的位置：后面的树照旧种在老地方
      // 树干离石墙不到 0.6 米的，往旁边空的地方挪一点（2026-12-23：以前有几棵树干插在墙里）；只挪位置，随机数照抽
      const WD = ctx.treeWalls, flat = (x, z) => Math.max(Math.abs(islandH(x + 1, z) - islandH(x - 1, z)), Math.abs(islandH(x, z + 1) - islandH(x, z - 1))) < 0.22; let ring = flat(x, z);   // ring＝要围树池（半径 1 米）：树池也别插进墙里，挪不出那么大的空地才不围
      if (WD && WD.dist(x, z, 1.02) < (ring ? 1.02 : 0.6)) {
        const h0 = islandH(x, z), d0 = WD.dist(x, z, 1.02); let b = null;
        for (const [need, e, f] of ring ? [[1.02, 1, true], [0.6, 0.5, false]] : [[0.6, 0.5, false]]) { if (!f && d0 >= need) break; for (let r = 0.2; r < 1.7 && !b; r += 0.2) for (let a = 0; a < 16; a++) { const X = x + Math.cos(a * 0.3927) * r, Z = z + Math.sin(a * 0.3927) * r, q = ctx.roadInfo && ctx.roadInfo(X, Z); if (WD.dist(X, Z, need) < need || (q && q.edge < e) || Math.abs(islandH(X, Z) - h0) > 0.35 || houseNear(X, Z, 1) || (f && !flat(X, Z))) continue; b = [X, Z, f]; break; } if (b) break; }
        ring = ring && !!b && b[2]; if (b) { [x, z] = b; nTreeOff++; }
      }
      const y = islandH(x, z);
      put(x, y - 0.25, z, RT() * 6.28, s * (0.9 + RT() * 0.25), T.tree[k][Math.floor(RT() * 3)], TD, tint).tree = 0.8; items[items.length - 1].street = k;   // tree＝树根那一圈的半径（米）
      // 脚下够平就围一圈树池（斜坡上石沿会一头翘起来）
      if (ring) put(x, y + 0.02, z, 0, 1, T.ring[trees.length % 3], [40, 90, 0]);
      return true;
    };
    // 水门前广场：两边草地上各三棵大树（主街那条 ±9 m 留空）；树下各一张长椅
    for (const sg of [-1, 1]) {
      //   （那一带格子里留着拆掉的房子的旧记号，所以直接量真的房子；城墙两边不对称，一格一格试，种得下才种，每边最多 5 棵）
      const KIND = ['linden', 'lilac', 'holm', 'linden', 'snow'];
      let n = 0;
      for (const o of [14, 19, 24.5, 30]) for (const s of [7, 14, 21, 3]) {
        const [x, z] = av(s + (o > 20 ? 2 : 0), sg * o);
        if (n >= 5 || houseNear(x, z, 2.6) || nearWall(x, z, 5) || roadEdge(x, z) < 1.3) continue;
        if (plant(x, z, KIND[n], 1.15, 6.2)) n++;
      }
      const [bx, bz] = av(9, sg * 11.2); if (!houseNear(bx, bz, 1.5) && roadEdge(bx, bz) > 0.6) put(bx, islandH(bx, bz) - 0.01, bz, yawFace(sg), 1, T.bench, [45, 120, 0]);
    }
    // 城门前：拱门两边各一盆柏树、往下一点各一盆球形灌木
    for (const sg of [-1, 1]) {
      const [x, z] = av(295.5, sg * 7.0); put(x, roadY(x, z), z, 0, 1.25, T.cypressPot, [50, 140, 320]);   // 离中线 7 m：行人走到 6 m
      const [x2, z2] = av(289.5, sg * 7.3); put(x2, roadY(x2, z2), z2, RT() * 6, 1.2, T.ball[sg > 0 ? 1 : 0], [45, 130, 300]);
    }
    for (const sg of [-1, 1]) { const [x, z] = av(7.5, sg * 6.9); put(x, roadY(x, z), z, 0, 1.2, T.cypressPot, [50, 140, 320]); }   // 水门拱门两边（城门楼的墙面在 s≈4，花箱摆在墙前面 3 m）
    // 湖滨街：靠湖（低的）那一侧每 13 m 左右一棵；横街：两边每 6 m 找一次空当，同一条街两棵至少隔 17 m
    for (const rd of lay.roads) {
      const lake = rd.kind === 'lakeside'; if (!lake && rd.kind !== 'street') continue;
      let since = lake ? 6 : 9;
      for (let i = 1; i < rd.pts.length; i++) {
        const a = rd.pts[i - 1], b = rd.pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!L) continue;
        const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
        for (let t = 0; t < L; t += 1) {
          if ((since += 1) < (lake ? 13 : 17)) continue;
          const px = a[0] + tx * t, pz = a[1] + tz * t, off = rd.width / 2 + (lake ? 1.7 : 2.3);
          const low = islandH(px - tz * 4, pz + tx * 4) < islandH(px + tz * 4, pz - tx * 4) ? 1 : -1;
          for (const sd of lake ? [low] : [low, -low]) {
            const x = px - tz * off * sd, z = pz + tx * off * sd;
            if (!clear(x, z, lake ? 1.5 : 2.2)) continue;
            if (Math.abs(islandH(x, z) - islandH(px, pz)) > 1.6) continue;   // 路边就是陡坎：不种
            if (plant(x, z, null, lake ? 1.05 : 0.92)) { since = RT() * 4; break; }
          }
        }
      }
    }
  }

  // ---- 城里的路灯（横街、湖滨街每 30 m 一根）：位置和夜灯照 map.js「城里的路灯」那段原来的，只是造型换成新的铸铁灯；每三根一根吊花篮 ----
  const oldLamps = ctx.streetLamps;
  if (oldLamps) {
    for (const im of oldLamps.meshes) scene.remove(im);   // 旧的细柱 + 八面体不画了
    const S = 1.18, at = new Map(oldLamps.pts.map(([x, y, z]) => [`${x.toFixed(2)},${z.toFixed(2)}`, y]));
    const sink = (x, z, r) => { const c = islandH(x, z); let m = 0; for (let k = 0; k < 8; k++) m = Math.max(m, c - islandH(x + r * Math.cos(k * 0.7854), z + r * Math.sin(k * 0.7854))); return m > 0.6 ? 0 : Math.min(0.16, m); };   // 灯脚底下那一圈最低的地方低多少：整支往下坐，低的那头才不悬空
    oldLamps.pts.forEach(([x, y, z], i) => put(x, y - 0.03 - sink(x, z, 0.24), z, i * 2.1, S, i % 3 === 0 ? T.lampB[(i / 3) % 2 | 0] : T.lamp, LAMP_D));
    // 灯晕原来在柱顶上 4.5 m：挪到新灯罩的高度（只改高度，位置、大小、颜色照旧）
    for (const hl of NIGHT.halos) { const y0 = at.get(`${hl[0].toFixed(2)},${hl[2].toFixed(2)}`); if (y0 !== undefined && Math.abs(hl[1] - (y0 + 4.5)) < 0.01) hl[1] = y0 - 0.03 - sink(hl[0], hl[2], 0.24) + 3.34 * S; }
  }

  // ---- 岛上原来的树（公园、山坡、城里的空地，map.js「树」那段的多面球 / 圆锥）：镜头 150 m 内的换成叶片卡，远处照旧（便宜的替身就是原来那个球）----
  //      换的那几棵在原来的合批里慢慢消失（影子也跟着没了，换成叶片卡的影子），镜头走远了再慢慢显回来；迷宫区两套（t.v）的树不换（那两套靠缩成 0 来切换）
  // 同一种树每棵的颜色（偏黄、偏蓝、深、浅）、胖瘦照站的位置抽（2026-12-24：以前整片树林同一个绿）；不动原来的随机数，树的位置、长相照旧
  const hv = (x, z, k) => { const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v); };
  const vary = (it, kind) => {
    const flower = kind === 'lilac' || kind === 'snow', con = kind === 'oldC' || kind === 'cypress', h = (hv(it.x, it.z, 1) + hv(it.x, it.z, 2) - 1) * (flower ? 0.25 : con ? 0.55 : 1), v = (flower ? 0.9 : 0.8) + (flower ? 0.16 : 0.42) * hv(it.x, it.z, 3), t = it.tint || [1, 1, 1];
    it.tint = [t[0] * v * (1 + 0.3 * h), t[1] * v * (1 + 0.05 * h), t[2] * v * (1 - 0.26 * h)]; it.sw = 0.88 + 0.26 * hv(it.x, it.z, 4); return it;
  };
  const SW = ctx.treeSwap, KDN = new Set();   // KDN＝尖塔形的树（镜头在不在树里，算法不一样）
  let nSwap = 0;
  if (SW) {
    const OT = {};
    for (const kind of ['oldR', 'oldRd', 'oldC', 'oldRh', 'pine']) OT[kind] = [0, 1, 2].map((v) => { const a = one(treeTpl(kind, 51 + v * 13 + kind.length, 0)); fineOf(a, () => treeTpl(kind, 51 + v * 13 + kind.length, -1), 18); return fullOf(a, kind, 51 + v * 13 + kind.length); }); OT.oldRh.length = 2;   // oldRh＝树冠修高的（路边那几棵，底下看得穿）：两种就够
    // 2026-12-20 原来的树改成按格子分块（ground.js）：藏 / 还原一棵树＝SW.hide(是不是圆树, 第几棵, 藏不藏, 从哪一秒开始淡；null＝马上)；SW.busy＝它那一块正在换近 / 远，等一下再换
    SW.owned = true;   // 时钟由这里拨（update）
    // 2026-12-24：54 米外换成照片板（fartree.js：拿近看那一级的真树从几个角度拍下来），所以这里只剩近、中两级；街上的树也一样
    //   照片板和真树用同一种长相、同一个颜色；走近要换成真树时，真树先转到「从镜头看过去跟照片一样」的角度（SW.turn），剪影对得上，看不出换级
    const RS = rng(6503), D = NEAR_T, LOOKS = [], LK = new Map(), KD = new Map();
    for (const [kind, vs] of [...Object.entries(OT), ...Object.entries(T.tree)]) vs.forEach((a) => { LK.set(a, LOOKS.length); KD.set(a, kind); if (kind === 'oldC' || kind === 'cypress' || kind === 'pine') KDN.add(a); LOOKS.push({ kind, tp: a.fine() }); });
    const card = (it, id) => { it.bk = true; if (id < 0) return; it.hid = false; it.swap = (hide, t0) => SW.hide(id, hide, t0, it.yaw, pf); it.busy = () => false; it.turn = (cam) => { it.yaw = SW.turn(id, cam); it.fx = it.fo = null; }; };
    const tintOf = () => { const v = 0.92 + RS() * 0.14; return [v * (0.96 + RS() * 0.08), v, v * (0.94 + RS() * 0.1)]; };
    const skip = () => { for (let k = 0; k < 4; k++) RS(); };   // 占位的树（t.gone）：照样抽 4 次（转向 1 次、颜色 3 次），后面的树才不会跟着换样子
    SW.round.forEach((t, i) => {
      if (t.v || t.cv) return; if (t.gone) return skip();
      const it = put(t.x, t.y, t.z, RS() * 6.28, t.s, t.hi ? OT.oldRh[i % 2] : OT[t.dark ? 'oldRd' : 'oldR'][i % 3], D, tintOf()); vary(it, 'oldR'); nSwap++;
      SW.dress(i, { ...t, sw: it.sw }, LK.get(it.l), KD.get(it.l), it.tint); card(it, i); it.tree = 0.27 * t.s; it.foot = t.foot;
    });
    SW.con.forEach((t, j) => {
      if (t.v) return; if (t.gone) return skip();
      const it = put(t.x, t.y, t.z, RS() * 6.28, t.s, (t.k === 'pine' ? OT.pine : OT.oldC)[j % 3], D, tintOf()); vary(it, 'oldC'); nSwap++;
      SW.dress(SW.round.length + j, { ...t, sw: it.sw }, LK.get(it.l), KD.get(it.l), it.tint); card(it, SW.round.length + j); it.tree = 0.27 * t.s; it.foot = t.foot;
    });
    // 石板路上原来是针叶树、换成阔叶街树的（map.js 的 t.cv）
    { const RC = rng(6521), tintC = () => { const v = 0.92 + RC() * 0.14; return [v * (0.96 + RC() * 0.08), v, v * (0.94 + RC() * 0.1)]; }; SW.round.forEach((t, i) => { if (!t.cv || t.gone) return; const it = put(t.x, t.y, t.z, RC() * 6.28, t.s, OT[RC() < 0.6 ? 'oldRh' : 'oldR'][Math.floor(RC() * 2)], D, tintC()); vary(it, 'oldR'); nSwap++; SW.dress(i, { ...t, sw: it.sw }, LK.get(it.l), KD.get(it.l), it.tint); card(it, i); it.tree = 0.27 * t.s; it.foot = t.foot; }); }
    // 2026-12-23 迷宫区两套的树（t.v）：另外抽随机数（前面的树不会跟着换样子），verOf 里看现在是哪一套，另一套不换
    const RV = rng(6509), tintV = () => { const v = 0.92 + RV() * 0.14; return [v * (0.96 + RV() * 0.08), v, v * (0.94 + RV() * 0.1)]; };
    for (const [isR, L] of [[true, SW.round], [false, SW.con]]) L.forEach((t, i) => {
      if (!t.v || t.gone || t.cv) return; const it = put(t.x, t.y, t.z, RV() * 6.28, t.s, (isR ? OT.oldR : OT.oldC)[i % 3], D, tintV()); vary(it, isR ? 'oldR' : 'oldC'); it.tv = t.v; nSwap++; const id = isR ? i : SW.round.length + i;
      SW.dress(id, { ...t, sw: it.sw }, LK.get(it.l), KD.get(it.l), it.tint); card(it, id); it.tree = 0.27 * t.s; it.foot = t.foot;
    });
    for (const it of items) if (it.street) vary(it, it.street), card(it, SW.add({ x: it.x, y: it.y, z: it.z, s: it.s, sw: it.sw }, LK.get(it.l), KD.get(it.l), it.tint));   // 街上的树
    SW.bake(FL, LOOKS, { renderer: ctx.renderer, half: ctx.half, uSelf: U.uDSelf, addNightGround: ctx.addNightGround });
  }

  // ================= ⑥ 两个大网格（硬的、软的）=================
  //   2026-12-23：以前每走 16 米整套重搭，75 米外、还有「从没有到有」的都是直接换。
  //   现在每样东西在大网格里各占一小段，镜头走 LOOK 米看一次谁跨过了换级线：谁跨线，谁自己淡——
  //     新的一级抄进空位、慢慢显出来；旧的一级原地慢慢消失（点阵互补，中间不会空掉）；淡完才把旧的那段拿掉。从无到有只有前一半，从有到无只有后一半。
  //   只抄、只传那一小段（以前一次重搭好几毫秒、传好几 MB）。整套重搭只剩：开场、一下子跳很远（传送、切视角）、检查用的 force
  const LOOK = 1.5, FAR_JUMP = 45, SHADOW_STEP = 16, NEARER = 0.96, FARTHER = 1.055;   // 换级线留一成回差：走近到门槛的 0.96 倍才换细、走远到 1.055 倍才换粗（站在线上不会来回闪；平均下来跟以前一样多面）
  const BUDGET = 2.5;   // 一帧最多花几毫秒换级；换不完的下一帧接着换
  const dyn = (n, sz) => { const a = new THREE.BufferAttribute(new Float32Array(n * sz), sz); a.setUsage(THREE.DynamicDrawUsage); return a; };
  // ---- 影子用的省面版（2026-12-28）----
  //   太阳的影子图一格 16 公分，查的时候还会糊开半米 → 几公分的叶子、花瓣、铃铛、铁花画进去也看不出来。以前影子跟画面用同一份，一趟二、三十万片
  //   ① 树：叶片卡抽着画、每张放大 FAT 倍（盖住的面积一样多，树冠的轮廓、漏光都一样），平的一张两片；FULL 米（树越高影子越长，再加一倍半的半径）内的照旧每张都画（影子就落在脚边，看得清楚），只是弯的、有真叶子的也画成平的一张 ② 别的：面积大的三角形排前面，影子只画到盖住 AREA 成为止（MID_S 米外 AREA2 成）；太小的不画
  //   ③ 很远又很小的不投（FAR_S 米外的小东西；花盆那么小的，六成远就不投）：影子在画面上只有几个点
  const AREA = [0.9, 0.6, 0.8], AREA2 = [0.62, 0.36, 0.52], MID_S = 70, FAT = 1.6, FULL = 60, FAR_S = 150, SHC = new WeakMap(), CUTON = !!(ctx.CUT && ctx.CUT.on), SEYE = new THREE.Vector3();
  function shadeCut(tp, soft) {   // 回 { n: 影子画前几个编号, x: 另外接在后面的影子专用编号（没有＝null）, v、u、w: 影子专用的点（位置、贴图座标、风） }
    const I = soft ? tp.si : tp.hi, P = soft ? tp.sp : tp.hp, C = soft && tp.cards && tp.cards.length ? tp.cards : null, key = C ? P : I; let c = SHC.get(key); if (c) return c; const nt = I.length / 3; c = { n: I.length, x: null, v: null }; SHC.set(key, c); if (!nt || !CUTON) return c;
    if (C) {   // 有叶片卡的树（点可能照墙挪过，所以每一份位置各算一次）
      const nv = P.length / 3, own = new Uint8Array(nv), X = [], V = [], U2 = [], W2 = [], K0 = [0, 0, 0], nc = C.length / 2, mid = (b) => [0, 1, 2].map((k) => (P[b * 3 + k] + P[b * 3 + 3 + k] + P[b * 3 + 6 + k] + P[b * 3 + 9 + k]) / 4); for (let q = 0; q < nc; q++) { const b = C[q * 2]; own.fill(1, b, b + C[q * 2 + 1] + (tp.cx && tp.cx.length ? tp.cx[q] : 0)); mid(b).forEach((v, k) => { K0[k] += v / nc; }); }
      const flat = C[1] === 4 && !(tp.cx && tp.cx.some((v) => v > 0)); if (!flat) for (let q = 0; q < nc; q++) { const b = C[q * 2]; X.push(b, b + 1, b + 3, b, b + 3, b + 2); }   // 近看那级：弯的四片、十几片真叶子 → 四个角连成的一张
      else for (let q = 0, s = 0; q < nc; q++) { s += 1 / (FAT * FAT); if (s < 1) continue; s -= 1; const b = C[q * 2], m = mid(b), d = m.map((v, k) => K0[k] - v), l = Math.hypot(...d) || 1, h = Math.hypot(P[b * 3] - P[b * 3 + 9], P[b * 3 + 1] - P[b * 3 + 10], P[b * 3 + 2] - P[b * 3 + 11]) * 0.35, g = Math.min(0.5, (h * (FAT - 1) * 0.6) / l), v9 = nv + V.length / 3;   // 放大了往树心收一点，树冠才不会变胖
        for (let e = 0; e < 4; e++) { const i = b + e; for (let k = 0; k < 3; k++) { V.push(m[k] + d[k] * g + (P[i * 3 + k] - m[k]) * FAT); W2.push(tp.sw[i * 3 + k]); } U2.push(tp.su[i * 2], tp.su[i * 2 + 1]); } X.push(v9, v9 + 1, v9 + 3, v9, v9 + 3, v9 + 2); }
      const rest = []; for (let t = 0; t < I.length; t += 3) if (!own[I[t]]) rest.push(I[t], I[t + 1], I[t + 2]); if (rest.length) { const q = { cards: null, sp: P, si: new Uint32Array(rest) }, z = shadeCut(q, true); for (let k = 0; k < z.n; k++) X.push(q.si[k]); }
      c.x = new Uint32Array(X); c.n = 0; c.flat = flat; if (V.length) { c.v = new Float32Array(V); c.u = new Float32Array(U2); c.w = new Float32Array(W2); } return c;
    }
    const A = new Float32Array(nt), ord = Array.from({ length: nt }, (_, t) => t); let all = 0; for (let t = 0; t < nt; t++) { const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, d = I[t * 3 + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[a], vy = P[d + 1] - P[a + 1], vz = P[d + 2] - P[a + 2]; all += A[t] = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); }
    ord.sort((p, q) => A[q] - A[p]); let s = 0, k = 0; const kd = soft ? 1 : tp.rods && tp.rods.length ? 2 : 0, lim = all * AREA[kd], lim2 = all * AREA2[kd]; let k2 = 0; while (k < nt && s < lim) { s += A[ord[k++]]; if (s < lim2) k2 = k; } if (k > nt * 0.92) return c; const cut = A[ord[k - 1]], cut2 = A[ord[k2]], J = new I.constructor(I.length); let o = 0;
    for (const big of [2, 1, 0]) for (let t = 0; t < nt; t++) if ((A[t] >= cut2 ? 2 : A[t] >= cut ? 1 : 0) === big) { J[o++] = I[t * 3]; J[o++] = I[t * 3 + 1]; J[o++] = I[t * 3 + 2]; if (big) c.n = o; if (big > 1) c.n2 = o; } I.set(J); return c;   // 大的排前面、小的排后面，各自照原来的先后
  }
  const shadeOf = (q) => { const b = q.ball, d2 = b ? (b[0] - SEYE.x) ** 2 + (b[2] - SEYE.z) ** 2 : 0; if (b && ((b[3] < 2.2 && d2 > FAR_S * FAR_S) || (b[3] < 1.7 && d2 > 0.36 * FAR_S * FAR_S))) return null; if (q.nm && b && d2 < (FULL + 1.5 * b[3]) ** 2) return [q.i0, q.nm]; return q.nm ? [q.i0 + q.nm, q.ni - q.nm] : q.sn ? [q.i0, d2 > MID_S * MID_S ? q.sn2 : q.sn] : [q.i0, q.ni]; };
  // 一个大网格＝点的仓库（有空位名单）+ 编号的仓库（一段接一段；拿掉的那段先填 0、攒多了再往前挤紧）
  const mk = (nv, ni, mat, soft, name) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', dyn(nv, 3)); g.setAttribute('normal', dyn(nv, 3)); g.setAttribute('color', dyn(nv, 3));
    if (soft) { g.setAttribute('uv', dyn(nv, 2)); g.setAttribute('aWind', dyn(nv, 3)); } else { g.setAttribute('aGlow', dyn(nv, 1)); g.setAttribute('aTk', dyn(nv, 3)); }
    g.setAttribute('aFd', dyn(nv, 1));
    const ix = new THREE.BufferAttribute(new Uint32Array(ni), 1); ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix);
    g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, -720), 3000);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = name; m.customDepthMaterial = depthMat();
    m.layers.set(1);   // 湖面倒影里不画
    scene.add(m);
    return { m, g, A: g.attributes, all: Object.values(g.attributes), IX: ix, NV: nv, NI: ni, vTop: 0, iTop: 0, dead: 0, free: [], list: [] };
  };
  const QH = mk(300000, 800000, hardMat, false, 'dress-hard'), QS = ctx.half ? mk(480000, 1200000, softMat, true, 'dress-soft') : mk(1050000, 1900000, softMat, true, 'dress-soft'), QQ = [QH, QS]; if (ctx.CUT) for (const Q of QQ) ctx.CUT.bag(Q.m, () => Q.list, () => Q.iTop, shadeOf);   // 背后的、画面外的不送显卡（leaf.js 的 bag）。点、编号的上限：走路最多用到一半；按 Shift 快飞过城里时，正在淡掉的和空位一起占，软的用到 13 万点 / 27.6 万编号（2026-12-23）。2026-12-25：54 米内的树都用同一棵的省面版，密林里最多一百多棵真树（见 crowd），约 33 万点 / 50 万编号，加上正在淡的 → 46 万 / 76 万；手机 24 万 / 42 万够用
  const st = { items: items.length, lamps: avLamps.length + (oldLamps ? oldLamps.pts.length : 0), avLamps: avLamps.length, trees: trees.length, treeOff: nTreeOff, doorPots: nDoorPots, homePots: nHomePots, vines: nVines, bunting: nBunting, awnings: nAwn, cafes: nCafe,
    oldTrees: nSwap, swapped: 0, hardTris: 0, softTris: 0, near: 0, fine: 0, lite: 0, fading: 0, over: 0, rebuilds: 0, ms: 0, nearMs: 0, nearN: 0, nearMsMax: 0, changes: 0, packs: 0, hv: 0, hi: 0, sv: 0, si: 0 };
  let bulk = false;   // 整套重搭时：最后一次传，不一段一段记
  const touch = (at, a, n, top) => {   // 记下「这一段要传给显卡」
    at.needsUpdate = true; if (bulk) return;
    if (at.updateRanges.length > 500) { at.clearUpdateRanges(); a = 0; n = top; }   // 很久没画（没机会传）：并成一段
    at.addUpdateRange(a * at.itemSize, n * at.itemSize);
  };
  // 要 n 个点的位子（回开头；-1＝没有）；还回去时跟前后的空位并起来
  function takeV(Q, n) {
    for (let k = 0; k < Q.free.length; k++) { const f = Q.free[k]; if (f[1] < n) continue; const v = f[0]; f[0] += n; f[1] -= n; if (!f[1]) Q.free.splice(k, 1); return v; }
    if (Q.vTop + n > Q.NV) return -1;
    const v = Q.vTop; Q.vTop += n; return v;
  }
  function giveV(Q, v, n) {
    const F = Q.free; let k = 0; while (k < F.length && F[k][0] < v) k++;
    F.splice(k, 0, [v, n]);
    if (k + 1 < F.length && F[k][0] + F[k][1] === F[k + 1][0]) { F[k][1] += F[k + 1][1]; F.splice(k + 1, 1); }
    if (k > 0 && F[k - 1][0] + F[k - 1][1] === F[k][0]) { F[k - 1][1] += F[k][1]; F.splice(k, 1); }
    const e = F[F.length - 1]; if (e[0] + e[1] === Q.vTop) { Q.vTop = e[0]; F.pop(); }
  }
  // 编号往前挤紧（拿掉的那几段不再占位子）；只传从第一个洞开始的后半截
  function squeeze(Q) {
    if (!Q.dead) return;
    const I = Q.IX.array, L = Q.list; let w = 0, n = 0, from = -1;
    for (const r of L) { if (r.dead) { if (from < 0) from = w; continue; } if (r.i0 !== w) { I.copyWithin(w, r.i0, r.i0 + r.ni); r.i0 = w; } w += r.ni; L[n++] = r; }
    L.length = n; Q.iTop = w; Q.dead = 0; if (w > from) touch(Q.IX, from, w - from, w);
    Q.g.setDrawRange(0, w);
  }
  // 位子：nv 个点、ni 个编号；放不下回 null
  function room(Q, nv, ni) {
    if (Q.iTop + ni > Q.NI) squeeze(Q);
    if (Q.iTop + ni > Q.NI) return null;
    const v0 = takeV(Q, nv); if (v0 < 0) return null;
    const r = { v0, nv, i0: Q.iTop, ni, dead: false }; Q.iTop += ni; Q.list.push(r); return r;
  }
  function drop(Q, r) { giveV(Q, r.v0, r.nv); r.dead = true; Q.IX.array.fill(0, r.i0, r.i0 + r.ni); Q.dead += r.ni; touch(Q.IX, r.i0, r.ni, Q.iTop); }
  // 一样东西装得进多大的球 [x, y, z, 半径]：样板的高低、最宽量一次记着；斜坡上跟着歪的、风吹的都留了余地（看不到的不送显卡，见 leaf.js 的 bag）
  const SIZE = new WeakMap();
  const ballOf = (tp, it) => {
    let b = SIZE.get(tp); if (!b) { let y0 = 1e9, y1 = -1e9, r = 0; for (const P of [tp.hp, tp.sp]) for (let k = 0; k < P.length; k += 3) { const y = P[k + 1], d = P[k] * P[k] + P[k + 2] * P[k + 2]; if (y < y0) y0 = y; if (y > y1) y1 = y; if (d > r) r = d; } r = Math.sqrt(r); SIZE.set(tp, (b = [(y0 + y1) / 2, Math.hypot(r, (y1 - y0) / 2), r])); }
    const s = it.s, tilt = Math.abs(it.gx || 0) * (b[2] + Math.abs(it.step || 0)) * s; return [it.x, it.y + b[0] * s, it.z, b[1] * Math.max(s, s * (it.sw || 1)) + tilt + 0.8];
  };
  // 把一份样板抄进大网格；fd＝淡入淡出（见 aFd）。回 { tp, h, s }＝它占的那两段；放不下回 null
  function append(tp, it, fd = 0) {
    const c = Math.cos(it.yaw), sn = Math.sin(it.yaw), s = it.s, sw = s * (it.sw || 1), tn = it.tint, gx = it.gx, st0 = it.step, up = gx ? (st0 ? (x, y) => (y < 1.2 && x > 0.45 ? st0 * gx : y < 1.2 && x < -0.45 ? -st0 * gx : 0) : (x) => x * gx) : null;
    const hn = tp.hp.length / 3, sn2 = tp.sp.length / 3, cH = hn ? shadeCut(tp, false) : null, cS = sn2 ? shadeCut(tp, true) : null, h = hn ? room(QH, hn, tp.hi.length) : null; if (hn && !h) return null;
    const nx = cS && cS.v ? cS.v.length / 3 : 0, f = sn2 ? room(QS, sn2 + nx, tp.si.length + (cS.x ? cS.x.length : 0)) : null; if (h && cH.n < tp.hi.length) { h.sn = cH.n; h.sn2 = cH.n2; } if (f) { if (cS.x) { f.nm = tp.si.length; f.flat = cS.flat; } else if (cS.n < tp.si.length) { f.sn = cS.n; f.sn2 = cS.n2; } } if (sn2 && !f) { if (h) drop(QH, h); return null; }
    const xf = (P, N, p, n, m, v0) => {
      for (let k = 0, o = v0 * 3; k < m * 3; k += 3, o += 3) {
        const x = p[k] * sw, z = p[k + 2] * sw; P[o] = it.x + x * c - z * sn; P[o + 1] = it.y + p[k + 1] * s + (up ? up(p[k], p[k + 1]) * s : 0); P[o + 2] = it.z + x * sn + z * c;
        N[o] = n[k] * c - n[k + 2] * sn; N[o + 1] = n[k + 1]; N[o + 2] = n[k] * sn + n[k + 2] * c;
      }
    };
    const put1 = (Q, r, ti, tx) => {
      Q.A.aFd.array.fill(fd, r.v0, r.v0 + r.nv);
      const I = Q.IX.array; for (let k = 0, i0 = r.i0, v0 = r.v0; k < ti.length; k++) I[i0 + k] = ti[k] + v0; if (tx) for (let k = 0, i0 = r.i0 + ti.length, v0 = r.v0; k < tx.length; k++) I[i0 + k] = tx[k] + v0;
      for (const at of Q.all) touch(at, r.v0, r.nv, Q.vTop); touch(Q.IX, r.i0, r.ni, Q.iTop); Q.g.setDrawRange(0, Q.iTop);
    };
    if (h) { const A = QH.A, v = h.v0; xf(A.position.array, A.normal.array, tp.hp, tp.hn, hn, v); A.color.array.set(tp.hc, v * 3); A.aGlow.array.set(tp.hg, v); A.aTk.array.set(tp.ht, v * 3); if (it.bk && s > 1.05) { const q = A.aTk.array; for (let k = v * 3, e = k + hn * 3; k < e; k += 3) if (q[k + 2] === 13) q[k] *= s; for (let j = 0, R = tp.rods; j < R.length; j += 2) for (let k = (v + R[j]) * 3, e = k + R[j + 1] * 3; k < e; k += 3) if (q[k + 2] === 13) q[k + 1] *= s; } put1(QH, h, tp.hi); }
    if (f) {
      const A = QS.A, v = f.v0, W = A.aWind.array, Cc = A.color.array, w = tp.sw, cc = tp.sc; xf(A.position.array, A.normal.array, tp.sp, tp.sn, sn2, v);
      for (let k = 0, o = v * 3; k < sn2 * 3; k += 3, o += 3) {
        W[o] = w[k] * s; W[o + 1] = w[k + 1]; W[o + 2] = w[k + 2] * s;
        if (tn) { Cc[o] = cc[k] * tn[0]; Cc[o + 1] = cc[k + 1] * tn[1]; Cc[o + 2] = cc[k + 2] * tn[2]; }
      }
      if (!tn) Cc.set(cc, v * 3);
      A.uv.array.set(tp.su, v * 2); if (nx) { const o = v + sn2; xf(A.position.array, A.normal.array, cS.v, cS.v, nx, o); A.uv.array.set(cS.u, o * 2); for (let k = 0; k < nx * 3; k += 3) { W[o * 3 + k] = cS.w[k] * s; W[o * 3 + k + 1] = cS.w[k + 1]; W[o * 3 + k + 2] = cS.w[k + 2] * s; } } put1(QS, f, tp.si, cS.x);
    }
    const ball = ballOf(tp, it); if (h) h.ball = ball; if (f) f.ball = ball;
    it.cl = null; if (it.bk) clrNew = true; return { tp, h, s: f };
  }
  const kill = (c) => { if (c.h) drop(QH, c.h); if (c.s) drop(QS, c.s); };
  const fadeOut = (c, t0) => { for (const [Q, r] of [[QH, c.h], [QS, c.s]]) if (r) { Q.A.aFd.array.fill(-t0, r.v0, r.v0 + r.nv); touch(Q.A.aFd, r.v0, r.nv, Q.vTop); } };
  // 一样东西现在是哪一级：4 精细、3 省面、0 / 1 / 2 近 / 中 / 远、-1 不画
  const tplOf = (it, v) => { const tp = v === 4 ? (it.l.full ? it.l.full() : it.l.fine()) : v === 3 ? it.l.lite() : v < 0 ? null : it.l[v]; return tp && it.tree ? fitTree(it, v, tp) : tp; };
  // 树照它站的地方修一下（2026-12-23）。大多数树不用修，直接用共用的样板；要修的抄一份自己的点（每一级只算一次，三角面一片不多）：
  //   ① 旁边有墙：穿过墙的叶片卡整片往树干那边挪（或往上抬），挪到不碰墙为止；树枝缩到墙这边。每一级都照同一条规矩，换级时不会忽然冒出来
  //   ② 斜坡：树根、树干底往下接到地面
  const OCT = Array.from({ length: 8 }, (_, i) => [1.04 * Math.cos((i + 0.5) * 0.7854), 1.04 * Math.sin((i + 0.5) * 0.7854)]);   // 叶子占卡片中间这一圈（四个角是透明的）
  // 一根树枝的两头：[靠树干那头, 另一头]
  const rodEnds = (P, b, N) => { const k3 = Math.min(3, N >> 1), end = (a) => { const o = [0, 0, 0]; for (let i = a; i < a + k3; i++) for (let k = 0; k < 3; k++) o[k] += P[i * 3 + k] / k3; return o; }, e0 = end(b), e1 = end(b + N - k3); return Math.hypot(e0[0], e0[2]) <= Math.hypot(e1[0], e1[2]) ? [e0, e1] : [e1, e0]; };
  function fitTree(it, v, tp) {
    const fx = it.fx || (it.fx = {}); if (fx[v]) return fx[v];
    const c = Math.cos(it.yaw), sn = Math.sin(it.yaw), s = it.s, sw = s * (it.sw || 1), WL = ctx.treeWalls; let sp = null, hp = null;
    if (it.F === undefined) { let R = it.l.R; if (!R) { R = 0; for (const l of [it.l[0], it.l[2]]) for (let k = 0; k < l.sp.length; k += 3) R = Math.max(R, Math.hypot(l.sp[k], l.sp[k + 2])); it.l.R = R; } it.F = WL ? WL.far(it.x, it.z, R * sw * 1.1) : null; it.R = R * sw; }
    const F = it.F, W = (P, i) => { const x = P[i * 3] * sw, z = P[i * 3 + 2] * sw; return [it.x + x * c - z * sn, it.y + P[i * 3 + 1] * s, it.z + x * sn + z * c]; };
    // 2026-12-25 避墙：精细（4）和省面（0）的叶片卡一一对应，照鼓得比较出来的精细版算一次、两级共用；开场时精细版还没做好就先照省面版算
    const TF = it.l.fine && (v === 4 || it.l.fineOk()) ? it.l.fine() : tp, lean = TF === tp && v !== 4; if (F && it.fo && it.fo.lean && !lean) { it.fo = null; for (const k in fx) delete fx[k]; }
    if (F && !it.fo) {
      const fo = it.fo = { lean, o: [], g: [] }, near = F.near / sw, P = TF.sp; let y0 = 1e9, y1 = -1e9; for (let k = 1; k < P.length; k += 3) { y0 = Math.min(y0, P[k]); y1 = Math.max(y1, P[k]); }
      const cc = [it.x, it.y + (y0 + (y1 - y0) * 0.55) * s, it.z];   // 树冠中间
      for (let q = 0; q < TF.cards.length; q += 2) {
        const b = TF.cards[q], n = TF.cards[q + 1]; let R = 0; for (let i = b; i < b + 4; i++) R = Math.max(R, Math.hypot(P[i * 3], P[i * 3 + 2])); if (R * 1.02 < near) continue;
        const V = [0, 1, 2, 3].map((i) => W(P, b + i)), m = [0, 1, 2].map((k) => (V[0][k] + V[1][k] + V[2][k] + V[3][k]) / 4), ux = [0, 1, 2].map((k) => (V[1][k] - V[0][k]) / 2), uy = [0, 1, 2].map((k) => (V[2][k] - V[0][k]) / 2);
        const dx = it.x - m[0], dz = it.z - m[2], L = Math.hypot(dx, dz), big = L < 0.3 * Math.hypot(...ux);   // big＝最远那级正中间的大卡：不挪，从下缘往上收
        const B6 = n === 6 ? W(P, b + 4).map((g, k) => (g + W(P, b + 5)[k]) / 2 - m[k]) : null, B5 = n === 5 ? W(P, b + 4).map((g, k) => g - m[k]) : B6;   // 精细、近两级的叶片中间鼓出来（大树可以鼓半米多）：鼓起来的那一点、那几片斜面也不能碰到墙
        const Fq = WL.pick(F, [0, 1, 2].map((k) => { const e = (Math.abs(ux[k]) + Math.abs(uy[k])) * 1.05 + 0.01, h = B5 ? B5[k] : 0; return [Math.min(m[k] - e + Math.min(0, h), cc[k]), Math.max(m[k] + e + Math.max(0, h) + (k === 1 ? 0.62 * it.R : 0), cc[k])]; })); if (!Fq) continue;
        const bad = (ix, iy, iz, f) => { const M = [m[0] + ix, m[1] + iy, m[2] + iz], O = OCT.map(([a, e]) => [0, 1, 2].map((k) => M[k] + ux[k] * a * f + uy[k] * e * f)); if ((!big && WL.hit(Fq, cc, M) <= 1) || WL.cut(Fq, O)) return true; if (!B5) return false; const C = [0, 1, 2].map((k) => M[k] + B5[k] * f); return (!big && WL.hit(Fq, cc, C) <= 1) || [0, 2, 4, 6].some((i) => WL.cut(Fq, [C, O[i], O[(i + 2) % 8]])) || (B6 && WL.cut(Fq, O.map((p, i) => p.map((g, k) => g + B6[k] * Math.max(0, 1 - OCT[i][1] * OCT[i][1]) * f)))); };
        if (!bad(0, 0, 0, 1)) continue;
        let o = null; for (let k = 1; k <= 24 && !o; k++) { const d = k * 0.042 * it.R; if (big) { const f = 1 - k * 0.025; if (!bad(0, (1 - f) * uy[1], 0, f)) o = [0, (1 - f) * uy[1], 0, f]; continue; } if (d <= L && !bad((dx / L) * d, 0, (dz / L) * d, 1)) o = [(dx / L) * d, 0, (dz / L) * d, 1]; else if (d < 0.6 * it.R && !bad(0, d, 0, 1)) o = [0, d, 0, 1]; else { const g = Math.min(d, L) * 0.7; if (d < 0.6 * it.R && !bad((dx / L) * g, d * 0.7, (dz / L) * g, 1)) o = [(dx / L) * g, d * 0.7, (dz / L) * g, 1]; } }
        if (!o) o = big ? [0, 0.4 * uy[1], 0, 0.6] : [0, 0, 0, 0];   // 实在挪不开：这一片收掉
        fo.o.push([q, (o[0] * c + o[2] * sn) / sw, o[1] / s, (o[2] * c - o[0] * sn) / sw, o[3]]);
      }
      for (let q = 0; q < TF.rods.length; q += 2) {   // 树枝：碰到墙就往靠树干那头缩短到墙这边（2026-12-24：几圈点都行，先看哪头离树干近）
        const b = TF.rods[q], N = TF.rods[q + 1], P = TF.hp; let R = 0; for (let i = b; i < b + N; i++) R = Math.max(R, Math.hypot(P[i * 3], P[i * 3 + 2])); if (R < near) continue;
        const [a0, a9] = rodEnds(P, b, N), A = W(a0, 0), B = W(a9, 0), L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) || 1;
        const V = Array.from({ length: 9 }, (_, i) => W(P, b + Math.round((i * (N - 1)) / 8))), at = (p, g) => A.map((a, k) => a + (p[k] - a) * g), low = (p) => [p[0], p[1] - 0.08, p[2]], Fq = WL.pick(F, [0, 1, 2].map((k) => { const v = [A[k], B[k], cc[k], ...V.map((p) => p[k])]; return [Math.min(...v) - 0.45, Math.max(...v) + 0.45]; })); if (!Fq) continue;
        const bad = (g) => WL.hit(Fq, A, at(B, g + 0.3 / L)) <= 1 || WL.hit(Fq, low(A), low(at(B, g + 0.3 / L))) <= 1 || WL.hit(Fq, cc, at(B, g)) <= 1 || V.some((p) => WL.hit(Fq, A, at(p, g)) <= 1); if (!bad(1)) continue;
        let g = 0.95; while (g > 0.03 && bad(g)) g -= 0.05; fo.g.push([q, g]);
      }
    }
    if (F) {   // 照算好的挪：叶片整片移、树枝往树干那头缩
      for (const [q, lx, ly, lz, f] of it.fo.o) { const P = tp.sp, b = tp.cards[q], n = tp.cards[q + 1], M = [0, 1, 2].map((k) => (P[b * 3 + k] + P[b * 3 + 3 + k] + P[b * 3 + 6 + k] + P[b * 3 + 9 + k]) / 4); if (!sp) sp = P.slice(); for (let i = b * 3, e = (b + n + (tp.cx ? tp.cx[q >> 1] : 0)) * 3; i < e; i += 3) { sp[i] = M[0] + (P[i] - M[0]) * f + lx; sp[i + 1] = M[1] + (P[i + 1] - M[1]) * f + ly; sp[i + 2] = M[2] + (P[i + 2] - M[2]) * f + lz; } }
      for (const [q, g] of it.fo.g) { const P = tp.hp, b = tp.rods[q], N = tp.rods[q + 1], a0 = rodEnds(P, b, N)[0]; if (!hp) hp = P.slice(); for (let i = b * 3; i < (b + N) * 3; i++) hp[i] = a0[i % 3] + (P[i] - a0[i % 3]) * g; }
    }
    if (!it.foot) it.foot = [islandH(it.x, it.z), ...Array.from({ length: 8 }, (_, a) => islandH(it.x + Math.cos(a * 0.7854) * it.tree, it.z + Math.sin(a * 0.7854) * it.tree))];
    const G = it.foot, lo = Math.min(...G);
    if (lo < it.y - 0.13) {
      let yb = 1e9; const P = tp.hp; for (let k = 1; k < P.length; k += 3) yb = Math.min(yb, P[k]);
      for (let k = 0; k < P.length; k += 3) {
        const y = P[k + 1], d = Math.hypot(P[k], P[k + 2]) * sw, r0 = 0.27 * it.tree; if (y > 0.35 || !(y < yb + 0.02 || d > 1.3 * r0)) continue;
        const a = ((Math.atan2(P[k + 2], P[k]) + it.yaw) / 0.7854 + 16) % 8, i = Math.floor(a) % 8, f = a - Math.floor(a), g = G[0] + (G[1 + i] * (1 - f) + G[1 + ((i + 1) % 8)] * f - G[0]) * (d / it.tree), dn = g - it.y;   // 那一点底下的地比树脚低多少
        const drop = y < yb + 0.02 ? Math.min(0, dn - 0.35 - yb * s) : Math.min(0, dn * 1.25 - 0.1) * clamp((d / r0 - 1.3) / 1.6, 0, 1); if (drop > -0.01) continue;
        if (!hp) hp = P.slice(); hp[k + 1] = y + Math.max(drop, -0.8 * s) / s;
      }
    }
    return (fx[v] = sp || hp ? { ...tp, sp: sp || tp.sp, hp: hp || tp.hp } : tp);
  }
  let forceV = null, hold = null;   // 检查用：近处全部强迫成某一级；时钟停住
  // 照镜头现在的位置该用哪一级；已经换成细的要走远一成多才换回来
  const verOf = (it, cam) => {
    if (it.tv && it.tv !== ctx.labV()) return -1;   // 迷宫区没在用的那一套
    const L = it.l, D = it.d, v = it.v, dx = it.x - cam.x, dy = it.y - cam.y, dz = it.z - cam.z, d2 = dx * dx + dy * dy + dz * dz, c = v === undefined || v < 0 ? 9 : v > 2 ? 0 : v;
    if (L.fine) {
      if (forceV !== null) { if (forceV >= 3 && dx * dx + dz * dz < 22 * 22) return forceV === 3 && !L.lite ? 0 : forceV; } else {
        if (d2 < L.fd2 * (v === 4 ? 1.3 : 1)) return 4;
        if (L.lite && d2 < L.ld2 * (v >= 3 ? 1.25 : 1)) return 3;
      }
    }
    for (let j = 0; j < 3; j++) { const r = D[j] * (v === undefined ? 1 : c <= j ? FARTHER : NEARER); if (d2 < r * r) return j; }
    return -1;
  };
  const N = items.length, queue = [];   // queue：正在淡的（照开始的先后排）
  const pf = new THREE.Vector3(1e9, 0, 1e9), pc = new THREE.Vector3(1e9, 0, 1e9);   // 上次看换级时 / 上次重画影子时镜头在哪
  let again = false, cur = 0, lastPack = -1e9, wasNearish = true;
  // 整套重搭（keep＝false：照镜头现在的位置全部直接换；true：只是把仓库挤紧，正在淡的照样淡）
  // 密林里提早换照片板：FAR_T 米内超过 CROWD 棵，就把换照片的距离缩到大约只剩 CROWD 棵（最近缩到六成）
  const CROWD = ctx.half ? 60 : 110, WOOD = ctx.treeSwap ? items.filter((it) => it.bk) : [];
  function crowd(cam) {
    let n = 0; const R = FAR_T * FAR_T; for (const it of WOOD) { const dx = it.x - cam.x, dz = it.z - cam.z; if (dx * dx + dz * dz < R) n++; }
    const r = n > CROWD ? Math.max(0.6 * FAR_T, FAR_T * Math.sqrt(CROWD / n)) : FAR_T; if (r === FAR_T || Math.abs(r - NEAR_T[0]) > 1.5) NEAR_T[0] = NEAR_T[1] = r;
  }
  function full(cam, keep = false) {
    if (!keep) crowd(cam);
    const t0 = performance.now(); bulk = true; st.over = 0;
    for (const Q of QQ) { Q.vTop = Q.iTop = Q.dead = 0; Q.free = []; Q.list = []; }
    if (!keep) { for (const it of queue) it.q = false; queue.length = 0; }
    for (const it of items) {
      if (keep) { if (it.a) it.a = append(it.a.tp, it, it.q ? it.t0 : 0); if (it.o) it.o = append(it.o.tp, it, -it.t0); continue; }
      it.v = undefined; it.v = verOf(it, cam); it.o = null; const tp = tplOf(it, it.v); it.a = tp ? append(tp, it) : null; if (tp && !it.a) st.over++;
      if (it.swap && !!it.a !== it.hid) { it.hid = !!it.a; it.swap(it.hid, null); }   // 原来那棵多面球：换上叶片卡就藏起来，不换就还原
    }
    bulk = false;
    for (const Q of QQ) { for (const [at, n] of [...Q.all.map((at) => [at, Q.vTop]), [Q.IX, Q.iTop]]) { at.clearUpdateRanges(); at.addUpdateRange(0, Math.max(3, n * at.itemSize)); at.needsUpdate = true; } Q.g.setDrawRange(0, Q.iTop); }
    if (keep) st.packs++; else { pf.copy(cam); again = false; st.rebuilds++; }
    st.ms = +(performance.now() - t0).toFixed(1);
  }
  // 一样东西换成第 v 级：新的显出来、旧的消失。回 false＝放不下，先不换
  function change(it, v, now) {
    if (it.turn && !it.a && v >= 0) it.turn(pf);   // 照片板 → 真树：先转到跟照片一样的角度
    const tp = tplOf(it, v); let c = null;
    if (tp && !(c = append(tp, it, now))) {
      if (now - lastPack < 5) { st.over++; return false; }
      lastPack = now; full(pf, true); if (!(c = append(tp, it, now))) { st.over++; return false; }   // 位子太碎：整个挤紧一次再放
    }
    it.v = v; const old = it.a; it.a = c;
    if (!old && !c) return true;
    if (old) { fadeOut(old, now); it.o = old; }
    if (it.swap && !!c !== it.hid) { it.hid = !!c; it.swap(it.hid, now); }
    it.t0 = now; it.q = true; queue.push(it); st.changes++; return true;
  }
  // 镜头旁边的叶子让开（见上面「镜头 2 米内」）。now0＝true：不淡，直接没有（传送、整套重搭以后）
  const NEAR_CUT = 2.4, CLR = new THREE.Vector3(1e9, 0, 0); let nearT = null, nearAt = new THREE.Vector3(1e9, 0, 0), clearN = 0;
  function clearLeaves(cam, now, now0) {
    if (!now0 && !clrNew && CLR.distanceToSquared(cam) < 0.04) return; CLR.copy(cam); clrNew = false;
    if (!nearT || nearAt.distanceToSquared(cam) > 36) { nearAt.copy(cam); nearT = items.filter((it) => it.bk && Math.hypot(it.x - cam.x, it.z - cam.z) < 14 + 1.2 * (it.R || 5)); }
    const T0 = now0 ? 5 : now; clearN = 0;
    for (const it of nearT) {
      const a = it.a; if (!a || !a.s || !a.tp.cards || it.v < 0) continue; const tp = a.tp, C = tp.cards, n = C.length / 2; if (!it.cl) { it.cl = new Uint8Array(n + tp.rods.length / 2); it.cn = 0; it.box = null; }
      if (!it.box) { let y0 = 1e9, y1 = -1e9, r = 0; const P = tp.sp; for (let q = 0; q < C.length; q += 2) { const b = C[q] * 3, x = (P[b] + P[b + 3] + P[b + 6] + P[b + 9]) / 4, y = (P[b + 1] + P[b + 4] + P[b + 7] + P[b + 10]) / 4, z = (P[b + 2] + P[b + 5] + P[b + 8] + P[b + 11]) / 4; y0 = Math.min(y0, y); y1 = Math.max(y1, y); r = Math.max(r, Math.hypot(x, z)); } it.box = [y0 * it.s, y1 * it.s, r * it.s * (it.sw || 1)]; }
      const s = it.s, sw = s * (it.sw || 1), cs = Math.cos(it.yaw), sn = Math.sin(it.yaw), dx = cam.x - it.x, dy = cam.y - it.y, dz = cam.z - it.z, cx = dx * cs + dz * sn, cz = dz * cs - dx * sn, B = it.box, rr = Math.hypot(cx, cz), hh = (dy - B[0]) / (B[1] - B[0]), con = KDN.has(it.l);
      if (rr > B[2] + NEAR_CUT + 1.5 && !it.cn) continue;
      const wide = con ? B[2] * Math.max(0.12, 1.02 - Math.max(0, hh)) : B[2] * Math.sqrt(Math.max(0, 1 - (2 * hh - 1) ** 2)) * 0.95, inside = hh > -0.04 && hh < 1.02 && rr < wide * (it.cin ? 1.12 : 1); it.cin = inside;   // 镜头在树冠里面
      const mark = (k, h, Q, r, b, m) => { if (!!it.cl[k] === h) return; it.cl[k] = h ? 1 : 0; it.cn += h ? 1 : -1; Q.A.aFd.array.fill(h ? -(T0 + 1e6) : now0 ? 0 : T0 + 1e6, r.v0 + b, r.v0 + b + m); touch(Q.A.aFd, r.v0 + b, m, Q.vTop); };
      for (let q = 0; q < n; q++) {
        const b = C[q * 2], P = tp.sp, i = b * 3, x = ((P[i] + P[i + 3] + P[i + 6] + P[i + 9]) / 4) * sw - cx, y = ((P[i + 1] + P[i + 4] + P[i + 7] + P[i + 10]) / 4) * s - dy, z = ((P[i + 2] + P[i + 5] + P[i + 8] + P[i + 11]) / 4) * sw - cz, hs = Math.hypot(P[i] - P[i + 6], P[i + 1] - P[i + 7], P[i + 2] - P[i + 8]) * 0.42 * s, g = Math.hypot(x, y, z) - hs, h = inside ? g < (con ? 1e9 : 5.5) : g < NEAR_CUT * (it.cl[q] ? 1.18 : 1); mark(q, h, QS, a.s, b, C[q * 2 + 1] + (tp.cx ? tp.cx[q] : 0));
      }
      if (a.h) for (let q = 0; q < tp.rods.length / 2; q++) { const b = tp.rods[q * 2], m = tp.rods[q * 2 + 1], P = tp.hp, i0 = b * 3, thin = Math.hypot(P[i0] - P[i0 + 6], P[i0 + 1] - P[i0 + 7], P[i0 + 2] - P[i0 + 8]) * s < 0.075; let g = 1e9; for (let e = 0; e < 5; e++) { const i = (b + Math.round((e * (m - 1)) / 4)) * 3; g = Math.min(g, Math.hypot(P[i] * sw - cx, P[i + 1] * s - dy, P[i + 2] * sw - cz)); } mark(n + q, inside ? g < (con ? 1e9 : 5) : g < (thin && it.cn > 0 ? 6 : 1.1) * (it.cl[n + q] ? 1.2 : 1), QH, a.h, b, m); }
      clearN += it.cn;
    }
  }
  // 看一遍谁跨线了（两千样东西算距离，约 0.1 毫秒）
  function look(cam, now) {
    const t0 = performance.now(); let n = 0; pf.copy(cam); again = false; crowd(cam);
    for (let j = 0; j < N; j++) {
      const k = (cur + j) % N, it = items[k]; if (it.q) continue;   // 还在淡的：淡完那一帧会再看一次
      const v = verOf(it, cam); if (v === it.v) continue;
      if (it.swap && !!tplOf(it, v) !== it.hid && it.busy()) { again = true; continue; }   // 旧树那一块正在换近 / 远：等它换完
      if (n && performance.now() - t0 > BUDGET) { again = true; cur = k; break; }
      change(it, v, now); n++;
    }
    if (n) { st.nearMs = +(performance.now() - t0).toFixed(1); st.nearMsMax = Math.max(st.nearMsMax, st.nearMs); }
  }
  // 树、遮阳棚、花盆会投影子：镜头走开 SHADOW_STEP 米影子重画一次。现在和上次都只有「远」那一级（鸟瞰时拖着地图走）就不用
  function shade(cam) {
    pc.copy(cam); SEYE.copy(cam); let nearish = 0;
    for (const it of items) if (it.a && (it.v !== 2 || it.d[2] < 1e8)) { nearish = 1; break; }
    if (nearish || wasNearish) ctx.SHADOW.markDirty();
    wasNearish = nearish;
  }
  for (const it of items) { it.t0 = -1e9; it.q = false; it.a = it.o = null; }
  { const c = new THREE.Vector3(WG.x, 8, WG.z); full(c); shade(c); }   // 先搭一次（开场预热编译着色器、传顶点时就有东西）
  // 精细版先做好（一帧做不超过 5 毫秒）：不然第一次走近某样东西时现做，会顿一下
  let made = 0; const prep = () => { const t = performance.now(); while (made < ALL.length && performance.now() - t < 5) ALL[made++](); };
  // 检查用的数字：要看的时候才数
  function stats() {
    st.near = st.fine = st.lite = st.swapped = st.nearN = 0;
    for (const it of items) { if (!it.a) continue; if (it.v !== 1 && it.v !== 2) st.near++; if (it.v === 4) st.fine++; else if (it.v === 3) st.lite++; if (it.v !== 2) st.nearN++; if (it.swap) st.swapped++; }
    st.fading = queue.length; st.hardTris = (QH.iTop - QH.dead) / 3; st.softTris = (QS.iTop - QS.dead) / 3; st.hv = QH.vTop; st.hi = QH.iTop; st.sv = QS.vTop; st.si = QS.iTop;
    return { ...st, pc: pc.toArray().map((v) => +v.toFixed(1)) };
  }

  // 各时间：软的东西「自己的颜色」那一份的色调和比例、硬的边光
  //   每项＝[色调 r, g, b, 几成, 边光, 灯罩亮度倍数]
  const SELF = { day: [0.95, 0.95, 0.93, 0.06, 0.2, 1], dusk: [0.9, 0.66, 0.5, 0.07, 0.14, 3], night: [0.2, 0.26, 0.4, 0.12, 0.03, 1] };
  return {
    ready: Promise.resolve(), textures: [], flora: { ...FL, UVR },   // 叶子合图：室内的盆栽也用（asuna_home.js）
    update(cam) { SEYE.copy(cam);   /* 影子挑哪一份要用现在的位置：转头也会重画影子 */
      U.uDTime.value = hold === null ? performance.now() / 1000 : hold; WIND_U.value = hold === null ? worldNow() / 1000 : hold;
      if (made < ALL.length) prep();
      const now = U.uDTime.value, d2 = cam.distanceToSquared(pf);
      if (ctx.SHADOW.busy && d2 <= FAR_JUMP * FAR_JUMP) { clearLeaves(cam, now, false); return; }   // 太阳影子正分几格画（passes.js，最多 5 格）：这几格先不搬树，不然后面几格会照旧单子拿错树
      while (queue.length && queue[0].t0 + FADE < now) { const it = queue.shift(); it.q = false; if (it.o) { kill(it.o); it.o = null; } again = true; }   // 淡完了：旧那一级拿掉
      for (const Q of QQ) if (Q.dead > 36000 || (Q.dead && !queue.length)) squeeze(Q);
      if (d2 > FAR_JUMP * FAR_JUMP) { full(cam); nearT = null; clearLeaves(cam, now, true); shade(cam); return; }   // 一下子跳很远：直接换，不淡
      if (again || d2 > LOOK * LOOK) look(cam, now);
      clearLeaves(cam, now, false);
      if (cam.distanceToSquared(pc) > SHADOW_STEP * SHADOW_STEP) shade(cam);
    },
    U, flora: FL,   // flora＝植物的合图（parts.js 的花箱和藤也用这一份）
    setTime(name) { floraTime(name); if (ctx.treeSwap && ctx.treeSwap.tone) ctx.treeSwap.tone(name); const v = SELF[name] || SELF.day; U.uDSelf.value.set(v[0], v[1], v[2], v[3]); U.uDRim.value = v[4]; U.uDGlow.value = v[5]; },
    flora: FL,   // 叶子合图（草地 grass.js 也用同一张）
    // feet()：每样东西贴着地的那一圈有多大 [x, z, 转角, 半宽, 半深, 高度]（草不能从花盆、长椅、树干里长出来）
    feet: () => items.map((it) => { const l = Array.isArray(it.l) ? it.l[0] || it.l[1] : null; if (!l) return null; let b = l.foot; if (!b) { const P = l.hp; b = l.foot = [1e9, 1e9, -1e9, -1e9]; for (let k = 0; k < P.length; k += 3) if (P[k + 1] < 0.3 && P[k + 1] > -0.4) { b[0] = Math.min(b[0], P[k]); b[1] = Math.min(b[1], P[k + 2]); b[2] = Math.max(b[2], P[k]); b[3] = Math.max(b[3], P[k + 2]); } }
      if (b[2] < b[0]) return null; const c = Math.cos(it.yaw), n = Math.sin(it.yaw), x = ((b[0] + b[2]) / 2) * it.s, z = ((b[1] + b[3]) / 2) * it.s; return [it.x + x * c - z * n, it.z + x * n + z * c, it.yaw, ((b[2] - b[0]) / 2) * it.s, ((b[3] - b[1]) / 2) * it.s, it.y]; }).filter(Boolean),
    // spots()：每种样板摆在哪（检查、素材图鉴用）
    clearProbe: () => clearN, bareTrees: () => { const R = items.filter((q) => T.ring.includes(q.l)); return items.filter((q) => q.street && !R.some((r) => Math.hypot(r.x - q.x, r.z - q.z) < 0.4)).map((q) => [q.x, q.z]); },   // 街上没围花圈的树（pave.js 给它们一圈石沿）
    spots: () => { const nm = new Map(); for (const k in T) { const a = T[k]; if (k === 'tree') continue; (Array.isArray(a[0]) ? a : [a]).forEach((t) => nm.set(t, k)); } const o = {}; for (const it of items) { const n = nm.get(it.l); if (n) (o[n] = o[n] || []).push([it.x, it.y, it.z, it.yaw, it.s]); } return o; },
    // byKind()：现在每种样板、每一级各花多少面（检查用：看预算花在哪）
    byKind: () => {
      const nm = new Map(); for (const k in T) { const a = T[k]; if (k === 'tree') { for (const t in a) a[t].forEach((v) => nm.set(v, 'tree-' + t)); continue; } (Array.isArray(a[0]) ? a : [a]).forEach((t) => nm.set(t, k)); }
      const o = {}; for (const it of items) { const tp = tplOf(it, it.v); if (!tp) continue; const n = (nm.get(it.l) || (it.swap ? 'oldTree' : 'other')) + ':' + (['fine', 'lite'][4 - it.v] || it.v), q = o[n] = o[n] || [0, 0, 0]; q[0]++; q[1] += tp.hi.length / 3; q[2] += tp.si.length / 3; }
      return Object.entries(o).sort((a, b) => b[1][1] + b[1][2] - a[1][1] - a[1][2]).map(([k, v]) => k + ' ×' + v[0] + ' 硬 ' + v[1] + ' 软 ' + v[2]);
    },
    // 检查用：force(v)＝近处全部当场换成某一级（4 精细、3 省面、0 远看、null 还原）；hold(秒)＝风和淡入淡出的时钟停住；made()＝精细版做好几样
    force(v) { forceV = v; full(pf.clone()); }, hold(t) { hold = t; }, made: () => [made, ALL.length],
    probe: (list) => ({ ...stats(), ...(list ? { treeList: trees.map(([x, z, k]) => [+x.toFixed(1), +z.toFixed(1), k]) } : {}) }),   // list＝true：连树的位置一起给（找机位用）
  };
}
