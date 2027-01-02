// 第 61 层：水门、天阶的细部（2026-12-21）
// 以前：水门只是一面带尖拱门洞的墙 + 两座塔，门前是一片草坡直接到水边；天阶是一条斜坡。
// 现在：
//   水门——墙顶一圈托石线脚 + 城垛；门洞两边扶壁、门洞上面一道线脚 + 蓝底金十字的圆徽；门洞里吊着铁闸门；两边各一面长挂旗；
//         门前一块石板平台，中间一道 16 m 宽的大台阶一路下到水里（渡船靠这里），两边是凸出去的石砌码头台（矮墙、系船石桩），
//         台阶口两根灯柱，水里几根系船木桩
//   天阶——梯级、平台、两边的栏杆墙由 terrace.js 做；这里给每个平台两头立石灯柱（夜里亮）
// 全部合成一个网格（顶点颜色）＋一个小的发光网格（灯罩），一共多 2 次绘制
import * as THREE from 'three';
import { islandH } from './layout.js';
import { addNight } from './lamp.js';

export function buildGateDress(o) {
  const { scene, WG, islandH, TERR, NIGHT, LAMP_WARM, flat = (m) => m, TK, UG, PHI_A, AV_W, E_GATE } = o;   // flat＝朝上的面铺卵石（ground.js）
  const pos = [], nor = [], col = [], kin = [], c = new THREE.Color();   // kin＝这个顶点是什么料（texkit.js：0 石头面、1 砌石、2 不套、3 布、4 木头）
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  // 棱削掉一点的方块（2026-12-22：笔直的直角边就是积木感的来源，真石头的棱都磨圆了一点、会反一条细光）
  const cham = (w, h, d) => {
    const r = Math.min(0.07, 0.16 * Math.min(w, h, d)), X = w / 2, Y = h / 2, Z = d / 2, P = [], D = [X, Y, Z];
    const tri = (a, b, c0) => { const u = [0, 1, 2].map((i) => b[i] - a[i]), v = [0, 1, 2].map((i) => c0[i] - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = [0, 1, 2].map((i) => a[i] + b[i] + c0[i]); P.push(...a, ...(n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0 ? [...b, ...c0] : [...c0, ...b])); };
    const at = (ax, sg) => { const q = sg.map((e, i) => e * (i === ax ? D[i] : D[i] - r)); return q; };   // 角 sg 在 ax 那一面上的点
    for (let ax = 0; ax < 3; ax++) for (const k of [-1, 1]) { const u = (ax + 1) % 3, v = (ax + 2) % 3, q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const e = [0, 0, 0]; e[ax] = k; e[u] = i; e[v] = j; return at(ax, e); }); tri(q[0], q[1], q[2]); tri(q[0], q[2], q[3]); }
    for (let ax = 0; ax < 3; ax++) for (const i of [-1, 1]) for (const j of [-1, 1]) { const u = (ax + 1) % 3, v = (ax + 2) % 3, e0 = [0, 0, 0], e1 = [0, 0, 0]; e0[u] = e1[u] = i; e0[v] = e1[v] = j; e0[ax] = -1; e1[ax] = 1; const a = at(u, e0), b = at(u, e1), c1 = at(v, e1), d1 = at(v, e0); tri(a, b, c1); tri(a, c1, d1); }
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) tri(at(0, [i, j, k]), at(1, [i, j, k]), at(2, [i, j, k]));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return g;
  };
  const put = (g, x, y, z, hex, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0) => {
    const st = hex === STONE || hex === STONE_L || hex === STONE_D || hex === STEP || hex === SLAB;
    const kd = st ? (g === BOX && sy > 2.2 && Math.max(sx, sz) > 1.6 ? 1 : 0) : hex === WOOD ? 4 : g === BOX && Math.min(sx, sy, sz) < 0.08 && (hex === BLUE || hex === GOLD) ? 3 : 2;
    if (g === BOX && st && Math.min(sx, sy, sz) > 0.24 && Math.max(sx, sy, sz) > 0.7 && hex !== STEP && hex !== SLAB) { g = cham(sx, sy, sz); sx = sy = sz = 1; }
    const gg = g.index ? g.toNonIndexed() : g.clone();
    gg.applyMatrix4(m4.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, 0)), s.set(sx, sy, sz)));
    gg.computeVertexNormals();
    c.set(hex);
    const a = gg.attributes.position.array, n = gg.attributes.normal.array;
    for (let i = 0; i < a.length; i += 3) {
      const k = st ? 1 : 0.94 + 0.12 * Math.abs(Math.sin(a[i] * 12.9898 + a[i + 1] * 78.233 + a[i + 2] * 37.719) * 43758.5453 % 1);   // 每个顶点深浅差一点点（石头不是一整块平色）
      pos.push(a[i], a[i + 1], a[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]); col.push(c.r * k, c.g * k, c.b * k); kin.push(kd);
    }
  };
  const BOX = new THREE.BoxGeometry(1, 1, 1), CYL = new THREE.CylinderGeometry(1, 1, 1, 10), CYL6 = new THREE.CylinderGeometry(1, 1, 1, 6);
  // 一个方块：中心 (x, z)、从 y0 到 y1、宽 w（沿 x）、深 d（沿 z）
  const box = (x, y0, y1, z, w, d, hex, ry = 0) => put(BOX, x, (y0 + y1) / 2, z, hex, ry, w, y1 - y0, d);
  const STONE = '#CBBFA7', STONE_L = '#D8CDB6', STONE_D = '#B4A78E', SLAB = '#CFCABF', STEP = '#D6D1C6', IRON = '#2B2D31', WOOD = '#5E452E', BLUE = '#1F3D74', GOLD = '#D8A946';

  // ---------- 水门 ----------
  const gx = WG.x, gz = WG.z + 2, zf = gz + 7, zb = gz - 7, y0 = 1.2, yT = y0 + 21;
  // 墙顶：一道托石线脚 + 朝湖、朝城两面各一排城垛
  box(gx, yT - 1.1, yT - 0.6, gz, 36.9, 14.9, STONE_L);
  for (let k = -17; k <= 17; k += 2) if (Math.abs(k) % 2 === 1) for (const zz of [zf + 0.28, zb - 0.28]) box(gx + k, yT - 1.6, yT - 1.1, zz, 0.6, 0.55, STONE_D);   // 托石
  box(gx, yT, yT + 0.55, zf + 0.15, 36.6, 0.7, STONE); box(gx, yT, yT + 0.55, zb - 0.15, 36.6, 0.7, STONE);                                   // 矮墙
  for (let k = -16.5; k <= 16.5; k += 3) for (const zz of [zf + 0.15, zb - 0.15]) { box(gx + k, yT + 0.55, yT + 1.85, zz, 1.7, 0.7, STONE); box(gx + k, yT + 1.85, yT + 2.0, zz, 1.9, 0.9, STONE_L); }   // 城垛 + 压顶
  // 门洞两边的扶壁（朝湖、朝城都有）：墙脚石座、扶壁身、斜顶
  for (const sd of [-1, 1]) for (const [zz, dz] of [[zf, 1], [zb, -1]]) {
    const x = gx + sd * 8.3;
    box(x, y0, 6.2, zz + dz * 0.75, 2.4, 1.5, STONE_D);
    box(x, 6.2, 17.6, zz + dz * 0.55, 1.8, 1.1, STONE);
    put(BOX, x, 18.0, zz + dz * 0.36, STONE_L, 0, 1.8, 0.5, 1.5, dz * 0.62);   // 斜顶
    box(x, 12.2, 12.6, zz + dz * 0.62, 2.1, 1.25, STONE_L);                    // 腰线
  }
  // 门洞上面的线脚、圆徽（蓝底金十字，跟城堡的挂旗同一套）
  for (const [zz, dz] of [[zf, 1], [zb, -1]]) {
    box(gx, 18.2, 18.7, zz + dz * 0.3, 18.6, 0.6, STONE_L);
    put(CYL, gx, 20.05, zz + dz * 0.2, STONE_L, 0, 1.75, 0.4, 1.75, Math.PI / 2);
    put(CYL, gx, 20.05, zz + dz * 0.32, BLUE, 0, 1.45, 0.3, 1.45, Math.PI / 2);
    box(gx, 19.05, 21.05, zz + dz * 0.5, 0.34, 0.12, GOLD); box(gx, 20.25, 20.6, zz + dz * 0.5, 1.5, 0.12, GOLD);
  }
  // 铁闸门：吊在门洞上半截（朝湖那边往里 1.6 m）；两根横杠、七根带尖的竖条（以前九根：最外面两根有一半在墙里、又碰不到横杠，露出两颗孤零零的铁尖）
  { const zp = zf - 1.6;
    for (let k = -3; k <= 3; k++) { box(gx + k * 1.02, 11.6, 17.2, zp, 0.16, 0.16, IRON); put(CYL6, gx + k * 1.02, 11.35, zp, IRON, 0, 0.11, 0.5, 0.11, Math.PI); }
    box(gx, 12.5, 12.68, zp, 9.4, 0.14, IRON); box(gx, 14.3, 14.48, zp, 9.6, 0.14, IRON); }
  // 两边的长挂旗（朝湖那面）：蓝底、金边、上面一根旗杆
  for (const sd of [-1, 1]) {
    const x = gx + sd * 12.2;
    box(x, 9.6, 17.0, zf + 0.12, 2.3, 0.06, BLUE); box(x, 9.6, 9.95, zf + 0.14, 2.3, 0.07, GOLD); box(x - 1.02, 9.6, 17.0, zf + 0.14, 0.14, 0.07, GOLD); box(x + 1.02, 9.6, 17.0, zf + 0.14, 0.14, 0.07, GOLD);
    box(x, 12.6, 14.6, zf + 0.16, 0.3, 0.07, GOLD); box(x, 13.6, 13.9, zf + 0.16, 1.3, 0.07, GOLD);
    box(x, 17.0, 17.22, zf + 0.3, 2.9, 0.22, WOOD);
  }
  // 门前：石板平台（地面本来就修平在 4.5 m）＋中间一道大台阶下到水里＋两边凸出去的码头台
  const quay = { lamps: [], bollards: [], piles: [] };   // 位置交给 dress.js、船那段去摆精细的
  const yQ = 4.56, zS = WG.z + 17.2, RISE = 0.17, TREAD = 0.36, nS = Math.ceil((yQ + 0.65) / RISE), sw = 8;   // 台阶半宽 8 m
  box(gx, yQ - 0.3, yQ, (zf + zS) / 2 - 0.2, 34, zS - zf + 0.6, SLAB);
  box(gx, -3.2, yQ - 0.3, zS - 2.9, 34, 5.8, STONE);   // 平台靠台阶这 5.8 m 底下是实心的（terrace.js 把这里的土挖空了）
  for (const sd of [-1, 1]) box(gx + sd * 16.75, -1.5, yQ - 0.28, (zf + zS - 5.8) / 2 - 0.3, 0.5, zS - 5.8 - zf + 0.8, STONE);   // 平台后半段两边的石墙（以前石板底下是空的）
  for (let k = 0; k < nS; k++) box(gx, -3.2, yQ - (k + 1) * RISE, zS + (k + 0.5) * TREAD, sw * 2, TREAD, k % 6 === 5 ? STONE_L : STEP);
  const zW = WG.z + 20.5;   // 码头台前沿
  for (const sd of [-1, 1]) {
    const x0 = gx + sd * sw, x1 = gx + sd * 17, xm = (x0 + x1) / 2;
    box(xm, -3.2, yQ, (zS + zW) / 2 - 0.4, 9, zW - zS + 0.8, STONE);                 // 台身
    box(xm, 3.6, 4.0, zW + 0.12, 9.3, 0.5, STONE_L);                                  // 台身腰线
    box(xm, yQ, yQ + 0.85, zW - 0.2, 9, 0.4, STONE); box(xm, yQ + 0.85, yQ + 0.97, zW - 0.2, 9.2, 0.6, STONE_L);   // 前沿矮墙 + 压顶
    box(x1 - sd * 0.2, yQ, yQ + 0.85, (zf + zW) / 2 - 0.2, 0.4, zW - zf, STONE);        // 外侧矮墙
    // 大台阶两边的斜边墙（一级一级往下的方墩）
    for (let k = 0; k < nS - 5; k += 5) box(x0 + sd * 0.35, -3.2, yQ - k * RISE + 0.55, zS + (k + 2.5) * TREAD, 0.7, 5 * TREAD, STONE);
    for (const zz of [zS - 1.2, zW - 1.6]) quay.bollards.push([xm + sd * 1.5, yQ, zz, sd * 0.8 + zz]);   // 系船铁柱（造型在 streetkit.js，dress.js 摆）
    // 台阶口的灯柱
    const lx = x0 + sd * 0.35, lz = zS - 0.6;
    box(lx, yQ, yQ + 0.6, lz, 0.6, 0.6, STONE_D); quay.lamps.push([lx, yQ + 0.6, lz, 0]);   // 铸铁路灯（dress.js 摆在石墩上）
    NIGHT.halos.push([lx, yQ + 0.6 + 3.34 * 0.92, lz, 3.0, LAMP_WARM, { k: 'street', s: 0.92 }]);
    // 水里的系船木桩
    for (const zz of [zS + 6.5, zS + 9.8]) quay.piles.push([gx + sd * (sw + 1.4), zz]);
  }
  // 走路：平台、码头台、大台阶的高度（map.js 的 deckAt 用）
  const quayDeck = (x, z) => {
    const dx = Math.abs(x - gx);
    if (dx > 16.6 || z < zf + 0.3 || z > zS + 20 * TREAD) return null;   // 大台阶只能走到离水面约 1 m 那一级（再下去是水：渡船靠在这里）
    if (z <= zS) return yQ;
    if (dx <= sw - 0.5) return Math.max(0.05, yQ - Math.ceil((z - zS) / TREAD) * RISE);
    return dx >= sw + 0.9 && z <= zW - 0.6 ? yQ : null;
  };

  // ---------- 天阶：平台两头的石灯柱 ----------
  // 2026-12-23 灯笼做成有铁框的（以前一颗米黄色方块盖一片小圆盖，近看像积木）；面数跟以前一样
  const postDn = (x, y, z) => { let lo = y; for (const a of [-0.48, 0, 0.48]) for (const b of [-0.48, 0, 0.48]) lo = Math.min(lo, islandH(x + a, z + b)); return Math.min(9, y - lo + 0.35); };   // 脚下最低的地方再往下 35 公分
  for (const [x, y, z] of TERR.posts || []) {
    box(x, y - postDn(x, y, z), y + 0.5, z, 0.95, 0.95, STONE_D);   // 柱脚往下伸到地里（以前平平摆在平台边上，外侧那一角悬空）
    box(x, y + 0.5, y + 0.58, z, 0.84, 0.84, STONE_L); box(x, y + 0.58, y + 1.86, z, 0.68, 0.68, STONE); box(x, y + 1.86, y + 1.95, z, 0.8, 0.8, STONE_D); box(x, y + 1.95, y + 2.13, z, 1.0, 1.0, STONE_L); box(x, y + 2.13, y + 2.2, z, 0.86, 0.86, STONE_L);
    NIGHT.halos.push([x, y + 2.665, z, 2.4, LAMP_WARM, { k: 'post' }]); NIGHT.fix.push({ k: 'post', x, y: y + 2.665, z, yaw: 0, s: 1 });   // 提灯的造型在 lamp.js
  }

  // 城门墙上的壁灯：墙上那点 (x, z)、往外 (ox, oz)；铁架伸出来吊一个方灯笼（跟天阶石柱上的同一种）
  const wallLamp = (x, y, z, ox, oz) => { const yaw = Math.atan2(oz, ox), lx = x + ox * 0.72, lz = z + oz * 0.72; NIGHT.halos.push([lx, y, lz, 3, LAMP_WARM, { k: 'gate', yaw }]); NIGHT.fix.push({ k: 'gate', x: lx, y, z: lz, yaw, s: 1 }); };   // 造型在 lamp.js
  for (const sd of [-1, 1]) wallLamp(gx + sd * 6.05, 8.6, zf, 0, 1);
  // 内城门（主街尽头）：两边壁灯；墙顶照水门加一圈托石线脚、矮墙、城垛（以前两座塔中间是一块光板）
  if (UG) {
    const dx = Math.cos(PHI_A), dz = Math.sin(PHI_A), px = -dz, pz = dx, ry = Math.atan2(dx, dz), yb = E_GATE - 1, yU = yb + 19, wU = AV_W + 9.6;   // d＝朝山下（主街）、p＝横过主街
    const gb = (u, y0, y1, w, W, D, hex) => put(BOX, UG.x + px * u + dx * w, (y0 + y1) / 2, UG.z + pz * u + dz * w, hex, ry, W, y1 - y0, D);
    for (const sd of [-1, 1]) wallLamp(UG.x + dx * 4.5 + px * sd * 8.6, yb + 6.6, UG.z + dz * 4.5 + pz * sd * 8.6, dx, dz);
    gb(0, yU - 1.1, yU - 0.6, 0, wU, 9.9, STONE_L);
    for (const f of [-1, 1]) {
      for (let u = -wU / 2 + 0.9; u < wU / 2; u += 2) gb(u, yU - 1.6, yU - 1.1, f * 4.76, 0.6, 0.55, STONE_D);
      gb(0, yU, yU + 0.55, f * 4.6, wU, 0.7, STONE);
      const n = Math.floor(wU / 3); for (let k = 0; k < n; k++) { const u = (k - (n - 1) / 2) * 3; gb(u, yU + 0.55, yU + 1.85, f * 4.6, 1.7, 0.7, STONE); gb(u, yU + 1.85, yU + 2.0, f * 4.6, 1.9, 0.9, STONE_L); }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aK', new THREE.Float32BufferAttribute(kin, 1));
  const mesh = new THREE.Mesh(g, flat(o.wetFoot(TK.apply(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 }), { set: 'face', kind: true, T: 2.0, T2: 3.6, org: [gx, gz] }))));
  // 夜晚墙面打灯（castle.js 的 uCFlood）：石柱、线脚、旗子也吃得到，不然贴在亮墙前面是一块块黑剪影（2026-12-22）
  const flood = { u: { value: 0 } }, mm = mesh.material, prev = mm.onBeforeCompile, pk = mm.customProgramCacheKey();
  mm.onBeforeCompile = (sh, r) => {
    prev.call(mm, sh, r); sh.uniforms.uGFlood = flood.u;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGFlood;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float gH = vTkP.y - ' + (UG ? `(distance(vTkP.xz, vec2(${UG.x.toFixed(2)}, ${UG.z.toFixed(2)})) < 24.0 ? ${(E_GATE - 1).toFixed(2)} : 4.5)` : '4.5') + ', gU = vTkP.y > 30.0 && gH > 25.0 ? 0.2 : gH < 0.0 ? 0.12 : 0.08 + 0.72 / (1.0 + pow(gH / 7.0, 1.6)); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.62, 0.26) * (mix(0.5, 1.0, smoothstep(60.0, 420.0, length(cameraPosition - vTkP))) * uGFlood * gU); }'); addNight(sh, 'vTkP');
  };
  mm.customProgramCacheKey = () => pk + '|gflood';
  mesh.name = 'gates-stone'; mesh.castShadow = true; mesh.receiveShadow = true; scene.add(mesh); if (o.cut) o.cut(mesh);
  return { flood, quay, quayDeck, tris: pos.length / 9, lamps: 0 };
}
