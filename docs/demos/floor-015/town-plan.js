// 布萊恩港主城的配置：轉移門廣場在中央，街屋沿直線街道排列，外圍是隨地形轉折的城牆。只有數字，沒有 three.js，地形、植被、地圖與測試都讀這一份。
// 座標是世界座標的 x、z（公尺）；人走的街道，兩側房屋相距至少 10 公尺。
// ai_assisted: true · human_reviewed: true
const RAD = Math.PI / 180, ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const TOWN = { x: -186, z: 0, y: 32.1, r: 112 };
export const SPAWN = { x: -173, z: 0 };
/** 轉移門東側的十二個抵達點，讓同時傳送來的玩家不會疊在一起 */
export const arrivalSpot = (n) => { const k = ((n % 12) + 12) % 12, lane = [0, -1, 1, -2, 2, -3][k % 6]; return { x: SPAWN.x + (k >= 6 ? 2.6 : 0) - Math.abs(lane) * 0.7, z: SPAWN.z + lane * 2.1 }; };
/** 城牆的轉角；最後一點到第一點之間不設牆，通往港區 */
export const OUTLINE = [[-136, -50], [-143, -82], [-176, -94], [-236, -93], [-268, -70], [-278, -32], [-278, 14], [-267, 40], [-252, 74], [-222, 91], [-156, 90], [-147, 62], [-141, 47]];
export const townDist = (x, z) => Math.hypot(x - TOWN.x, z - TOWN.z);
/** 到城牆線的距離，牆內為負 */
export function townSd(x, z) {
  let d = Infinity, inside = false;
  for (let i = 0, j = OUTLINE.length - 1; i < OUTLINE.length; j = i++) {
    const [ax, az] = OUTLINE[i], [bx, bz] = OUTLINE[j], ex = bx - ax, ez = bz - az, wx = x - ax, wz = z - az, t = Math.min(1, Math.max(0, (wx * ex + wz * ez) / (ex * ex + ez * ez)));
    d = Math.min(d, (wx - ex * t) ** 2 + (wz - ez * t) ** 2);
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside ? -Math.sqrt(d) : Math.sqrt(d);
}
export const inTown = (x, z, pad = 0) => x > -278 - pad && x < -136 + pad && z > -94 - pad && z < 91 + pad && townSd(x, z) < pad;
/** 市集街：從廣場往南到南門 */
export const inMarketStreet = (x, z) => Math.abs(x - TOWN.x) < 10 && z > 38 && z < 92;
/** 西門、南門與北門外的路面，不長樹也不長草 */
export const onGateRoad = (x, z) => (Math.abs(z) < 7 && x < -270 && x > -300) || (Math.abs(x + 187) < 9 && z > 86 && z < 112) || Math.hypot(x + 162, z + 97) < 10;
/** 整平的程度：城牆內 1，牆外逐漸回到原本的地形 */
export const townFlat = (x, z) => (x < -300 || x > -114 || z < -116 || z > 113 ? 0 : 1 - ss(3, 18, townSd(x, z)));
const polar = (a, r) => [TOWN.x + r * Math.cos(a * RAD), TOWN.z + r * Math.sin(a * RAD)];
const inward = (a) => Math.atan2(-Math.cos(a * RAD), -Math.sin(a * RAD)), outward = (a) => Math.atan2(Math.cos(a * RAD), Math.sin(a * RAD));

/** 房屋：[臨街寬, 深] */
export const HOUSES = {
  th_arcade: [9.4, 9], th_gable: [7.4, 9.2], th_crow: [7.8, 9.4], th_inn: [12.4, 9.6], th_work: [8.2, 9.2],
  th_narrow: [5.4, 8.8], th_turret: [9, 9], th_apoth: [7.6, 9], th_home: [8.4, 8.4], th_home_g: [7, 8.8],
  th_keep: [7.4, 7.4], th_ell: [10.6, 9.4], th_twin: [9.8, 9], th_thatch: [9, 7.2], th_stair: [9.2, 9], th_gallery: [10.4, 9.4], th_ware: [9, 9.8], th_smithy: [9.2, 9],
  th_barn: [9.2, 9.6], th_drum: [9.8, 9.4], th_villa: [12.8, 9.4], th_chapel: [7.6, 10.4], th_tall: [6.8, 9], th_jetty: [8, 8.8], th_bakery: [9.8, 8.8], th_netloft: [8.2, 9.2]
};
const FACE = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0] };
let seed = 0;
const jitter = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 - 0.5; };
/** 一排街屋：face 是門面朝的方位，line 是臨街線，a 到 b 是沿街的範圍；門面略有前後、角度略有不同 */
function row(names, face, line, a, b) {
  const list = names.split(' ').map((n) => `th_${n}`), [fx, fz] = FACE[face], ry = Math.atan2(fx, fz), gap = (b - a - list.reduce((s, n) => s + HOUSES[n][0], 0)) / Math.max(1, list.length - 1);
  let p = a;
  return list.map((n) => { const [w, d] = HOUSES[n], c = p + w / 2, back = line - (fx + fz) * (d / 2 + 0.25 + jitter() * 0.5); p += w + gap; return { n, x: fx ? back : c, z: fx ? c : back, ry: ry + jitter() * 0.03 }; });
}
export const houses = [
  // 廣場四面
  ...row('turret', 's', -36.5, -227, -218), ...row('tall narrow', 's', -36.5, -165.5, -152),
  ...row('arcade crow inn', 'n', 38.5, -227, -196.5), ...row('turret gable', 'n', 38.5, -175.5, -158.5),
  ...row('stair netloft narrow', 'e', -228.5, -34, -9.5), ...row('gable inn', 'e', -228.5, 9.5, 30), ...row('work', 'w', -151, -25, -16.8), ...row('apoth', 'w', -151, 16.8, 24.4),
  // 西街
  ...row('jetty narrow', 's', -8.5, -264, -249.5), ...row('crow home_g', 'n', 8.5, -265, -249.5), ...row('netloft jetty tall', 'e', -250, 22.5, 48),
  // 北街
  ...row('home tall', 'n', -56.5, -236, -219), ...row('gable home_g', 'n', -56.5, -166, -151),
  ...row('jetty netloft narrow home_g', 's', -68.5, -243, -211.5), ...row('tall crow jetty gable', 's', -68.5, -203.5, -170.5),
  // 南街
  ...row('home tall gable netloft', 's', 57.5, -234, -197.5), ...row('home_g gable', 's', 57.5, -174.5, -159.5),
  ...row('home_g jetty tall work narrow', 'n', 69, -238, -197.5), ...row('chapel', 'n', 69, -174.5, -166),
  // 港區：舊廣場的南排與北排
  ...row('netloft', 'n', 35.6, -135.2, -126.8), ...row('arcade narrow', 'n', 35.6, -120.9, -105.5), ...row('jetty tall', 'n', 35.6, -102.7, -87.2),
  ...row('gable', 's', -32, -135.3, -127.9), ...row('jetty', 's', -32.4, -120.2, -111.8)
];
const HALL = { n: 's_guildhall', x: TOWN.x, z: -46, ry: 0 };
const GATE_W = 0.86;
export const gates = [{ n: 's_westgate', x: -278, z: 0, s: 1, edge: 5 }, { n: 's_westgate', x: -186, z: 90.45, s: GATE_W, edge: 9 }, { n: 's_westgate', x: -160.2, z: -88.3, s: GATE_W, edge: 1 }];
/** 城牆：每一邊切成約 12 公尺的段落，門的位置留空，轉角立塔 */
export const walls = [], towers = [];
for (let i = 0; i < OUTLINE.length - 1; i++) {
  const [ax, az] = OUTLINE[i], [bx, bz] = OUTLINE[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, ry = Math.atan2(uz, -ux), gate = gates.find((g) => g.edge === i), spans = [[0, L]];
  if (gate) { // 城牆伸進門樓的塔裡，不留縫
    gate.ry = ry; const t = (gate.x - ax) * ux + (gate.z - az) * uz, h = 6.7 * gate.s; spans.splice(0, 1, [0, t - h], [t + h, L]); }
  for (const [a, b] of spans) { const n = Math.max(1, Math.round((b - a) / 12)), w = (b - a) / n; for (let k = 0; k < n; k++) { const c = a + (k + 0.5) * w; walls.push({ n: 'tw_wall', x: ax + ux * c, z: az + uz * c, ry, s: [w / 12, 1, 1], half: w / 2 }); } }
}
OUTLINE.forEach(([x, z], i) => { const [px, pz] = OUTLINE[Math.max(0, i - 1)], [qx, qz] = OUTLINE[Math.min(OUTLINE.length - 1, i + 1)]; towers.push({ n: 'tw_tower', x, z, ry: Math.atan2(qz - pz, -(qx - px)) }); });
export const landmarks = [
  { n: 's_telegate', x: TOWN.x, z: TOWN.z, ry: Math.PI / 2 }, { n: 's_clockgate', x: -145, z: 0, ry: -Math.PI / 2 }, HALL, ...gates, { n: 'sq_fount', x: -108, z: 0, ry: 0, y: 32.36 }
];
/** 菜園與果園，門朝 ry 的方向 */
export const gardens = [[-222, -84, 0], [-207.5, -85, 0], [-193, -85, 0], [-179, -84.5, 0], [-150.5, -72, -Math.PI / 2], [-223, 82.5, Math.PI], [-209.5, 83.5, Math.PI], [-251.5, -56, Math.PI / 2], [-151.5, 48, -Math.PI / 2]].map(([x, z, ry]) => ({ n: 's_town_garden', x, z, ry }));
/** 城南農莊：港區外的平地，菜園、農舍、果樹，路的盡頭可以俯瞰鹽沼 */
const FARM_Y = 31.98, farmHouses = [{ n: 'th_home', x: -129, z: 60, ry: Math.PI / 2 }, { n: 'th_home_g', x: -68, z: 60, ry: -Math.PI / 2 }, { n: 'th_gable', x: -112, z: 90, ry: Math.PI / 2 }].map((h) => ({ ...h, y: FARM_Y }));
const farmGardens = [[-111, 57.5, 0], [-97, 58, 0], [-111.5, 73, Math.PI], [-128, 75, Math.PI / 2], [-128, 89, Math.PI / 2], [-70, 75, -Math.PI / 2], [-70, 89, -Math.PI / 2], [-83, 84, -Math.PI / 2]].map(([x, z, ry]) => ({ n: 's_town_garden', x, z, ry, y: FARM_Y }));
houses.push(...farmHouses); gardens.push(...farmGardens);
export const onFarm = (x, z) => [...farmGardens, ...farmHouses].some((g) => Math.abs(x - g.x) < 7.2 && Math.abs(z - g.z) < 7.2);
const rot = (o, x, z) => { const c = Math.cos(o.ry), s = Math.sin(o.ry); return [o.x + x * c + z * s, o.z - x * s + z * c]; };

/** 鋪面，畫在地面上方一點：圓形的廣場石紋、三條大街，其餘用大小三種方磚填滿 */
export const paving = [{ n: 'pv_square', x: TOWN.x, z: TOWN.z, ry: 0, dy: 0.02 }];
(function fill(x, z, s) {
  let lo = Infinity, hi = -Infinity; for (const [i, j] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]]) { const d = townSd(x + i * s / 2, z + j * s / 2); lo = Math.min(lo, d); hi = Math.max(hi, d); }
  if (lo > 0.7 * s) return;
  if (s <= 16 && hi < 0.6) { if (Math.hypot(Math.abs(x - TOWN.x) + s / 2, Math.abs(z - TOWN.z) + s / 2) > 34) paving.push({ n: `pv_tile${s}`, x, z, ry: 0 }); return; }
  if (s > 4) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) fill(x + i * s / 4, z + j * s / 4, s / 2);
  else if (lo < 0) paving.push({ n: 'pv_tile4', x, z, ry: 0 });
})(-208, 0, 256);
const street = (ax, az, bx, bz, w = 1) => { const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 8), ry = Math.atan2(bx - ax, bz - az); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; paving.push({ n: 'pv_street', x: ax + (bx - ax) * t, z: az + (bz - az) * t, ry, dy: 0.034, s: [w, 1, L / n / 8] }); } };
street(-151.6, 0, -135, 0); street(-186, 34.4, -186, 96, 1.25); street(-220.4, 0, -284, 0, 1.2);
street(-243, -62.4, -166, -62.4); street(-161.5, -62.4, -160.2, -94); street(-240, 63.2, -192, 63.2); street(-180, 63.2, -152, 63.2); street(-212, -30, -212, -57.8, 0.9); street(-243.8, 6, -243.8, 58, 0.9);

/** 廣場與街道上的東西。solid 是碰撞半徑 */
export const stalls = [], furniture = [];
const put = (n, a, r, more = {}) => { const [x, z] = polar(a, r); furniture.push({ n, x, z, ry: inward(a), ...more }); };
const set = (n, x, z, solid, ry = 0, s) => furniture.push({ n, x, z, ry, solid, s });
for (let k = 0; k < 8; k++) put('sq_lamp', 22.5 + k * 45, 27.2, { solid: 0.55, lamp: true });
for (const a of [-13, 13, 167, 193, 78, 102]) put('sq_plinth', a, 25.2, { solid: 0.85 });
for (const a of [35, 55, 125, 145, 215, 235, 305, 325]) put('s_plaza_tree', a, 21.4, { solid: 1.5 });
for (const a of [35, 55, 125, 145, 215, 235, 305, 325]) put('bench', a, 19.35, { ry: outward(a) + Math.PI }); // in front of the tree tubs, clear of the paved walks at 45, 135, 225 and 315 degrees
// 街燈
for (const [x, z] of [[-240, -6.4], [-240, 6.4], [-254, -6.4], [-254, 6.4], [-267.5, -6.4], [-267.5, 6.4], [-195.2, 42], [-176.8, 42], [-195.2, 55], [-176.8, 55], [-195.2, 71], [-176.8, 71], [-195.2, 82], [-176.8, 82], [-238, 58.8], [-222, 67.8], [-207, 58.8], [-168, 67.8], [-156, 58.8], [-240, -57.8], [-226, -67.2], [-207.5, -57.8], [-190, -67.2], [-178, -57.8], [-167.5, -67.2], [-152.5, -57.8], [-153.5, -82], [-206.6, -44], [-217.2, -50], [-249, 34], [-238.6, 24], [-238.6, 44], [-238.6, -20], [-238.6, -36], [-146.5, -34], [-147, 33], [-122.5, 34.4], [-104, 34.4], [-86, 34.4], [-124, -30.6]]) set('quay_lamp', x, z, 0.4);
// 街角的樹、教堂前的庭院、東側兩塊綠地
for (const [x, z, s] of [[-222, 27, 1.15], [-160, -30.5, 1.1], [-157, 31, 1.15], [-246, -24, 1.2], [-246, -44, 1.2], [-270, -22, 1.1], [-268.5, -50, 1.1], [-239.8, 53, 1.1], [-257, 64, 1.1], [-201, -51.5, 1], [-171, -52.5, 1], [-146, -43, 1.2], [-146.5, -54, 1.1], [-158, 82, 1.15], [-152.5, 74, 1.1], [-113, 13, 1], [-106, -14, 1], [-92.5, -6.5, 1]]) set('s_plaza_tree', x, z, 1.5 * s, x, s);
for (const [x, z, ry] of [[-242.6, -30, -1.57], [-242.6, -38, -1.57], [-258, -24.5, Math.PI], [-157, 78, 0.8], [-149, -48.5, -1.57], [-233, 59.6, Math.PI], [-196, -58.2, 0]]) furniture.push({ n: 'bench', x, z, ry });
for (const [n, x, z, s, ry] of [['well', -157, 26, 1.15, 0], ['well', -207.5, -72.5, 1.15, 0], ['well', -243, 63.5, 1.15, 0], ['cart_sacks', -208, 28.6, 1.2, 0.4], ['cart_empty', -240.2, 38, 1.2, 0.1], ['cart_sacks', -205.5, 72.6, 1.2, 1.2], ['donkey', -240, 42.5, 0.7, 0.4], ['barrel', -225.6, 34.4, 0.4, 0], ['barrel_salt', -224.6, 35, 0.4, 0], ['crate_stack', -199.6, 34, 0.9, 0], ['crate_stack', -224.6, -31, 0.9, 0.4], ['jar_group', -218.6, -30, 0.5, 0], ['sack_pile', -161, 34.6, 0.8, 0], ['crate_big', -226, -8.8, 0.7, 0], ['barrel', -226, 8.6, 0.4, 0], ['log_stack', -240.4, 30, 0.8, 1.57], ['crate_stack', -239.4, -28, 0.9, 1.57], ['barrel_water', -219.6, -44, 0.4, 0], ['hay_stack', -166, 81.5, 1.4, 0], ['hay_stack', -230.5, -75.2, 0, 0], ['wheelbarrow', -196.5, -78.6, 0.6, 0.6], ['milestone', -286, 5.4, 0.3, 0], ['signpost', -194.8, 36, 0.3, 0], ['signpost', -224.4, 7.6, 0.3, 1.57], ['signpost', -166, -56, 0.3, 0], ['crate_stack', -111.8, 33.8, 0.9, 0], ['cart_sacks', -103.5, 28.5, 1.2, 0], ['log_stack', -256, 52, 0.8, 0.5]]) if (n !== 'hay_stack' || s) set(n, x, z, s, ry);
for (const [n, x, z, s, ry] of [['s_appletree', -82, 98, 0.4, 0.4], ['s_appletree_b', -74, 100, 0.4, 2.1], ['s_appletree', -66, 98.5, 0.4, 4], ['s_appletree_b', -119, 100.5, 0.4, 1], ['s_appletree', -127, 100, 0.4, 5], ['s_appletree_b', -134, 101, 0.4, 3], ['s_appletree', -88, 97, 0.4, 2.7], ['s_appletree_b', -121, 64, 0.4, 0.2], ['hay_stack', -119, 82, 1.4, 0], ['hay_stack', -102, 80, 1.4, 1], ['cart_empty', -90, 64, 1.2, 0.7], ['scarecrow', -104, 65.5, 0.4, 0], ['well', -104, 85, 1.15, 0], ['bee_skep', -77.5, 68, 0.5, 0], ['bee_skep', -76.4, 66.8, 0.5, 1], ['wheelbarrow', -86, 91, 0.6, 1.2]]) furniture.push({ n, x, z, ry, solid: s, y: FARM_Y });
for (const x of [-105, -97]) furniture.push({ n: 'bench', x, z: 105, ry: 0, y: FARM_Y });
// 攤位：廣場三個街角排成直線，市集街兩排
const stall = (x, z, ry) => stalls.push({ n: `stall_${['salt', 'fish', 'cloth', 'bread', 'gear', 'produce', 'pots', 'cloth_sand', 'fish_red', 'produce_b'][stalls.length % 10]}`, x, z, ry, s: 1.25 });
for (const x of [-220.5, -214.5, -202.5]) stall(x, 32.6, Math.PI);
for (const z of [-14, -20, -26]) stall(-222, z, Math.PI / 2);
for (const x of [-171.5, -165.5]) stall(x, 32.6, Math.PI);
for (const z of [45, 51, 75, 81]) { stall(TOWN.x - 7.2, z, Math.PI / 2); stall(TOWN.x + 7.2, z, -Math.PI / 2); }
stall(-109, 28, 0.2); stall(-125.5, -24.5, 0.9); stall(-93.5, 30, 0);
// 街道上空的彩旗
for (const z of [42, 53, 78]) furniture.push({ n: 'bunting', x: TOWN.x, z, ry: 0, dy: 6.4, s: [2.2, 1.2, 1] });
for (const x of [-234, -256]) furniture.push({ n: 'bunting', x, z: 0, ry: Math.PI / 2, dy: 6.4, s: [1.9, 1.2, 1] });

/** 走得上去的高度（公尺，加在 TOWN.y 上）：轉移門台座、公會大廳的台階 */
export function townStep(x, z) {
  const d = townDist(x, z);
  if (d < 8.75) return 0.545 * (1 - ss(7.0, 8.75, d));
  const dx = Math.abs(x - HALL.x), dz = z - HALL.z;
  if (dx < 6.6 && dz > 8 && dz < 12.2) return dz < 10.35 ? 1.08 : dx < 4.7 ? 1.08 * (1 - (dz - 10.35) / 1.85) : 0;
  return 0;
}
/** 碰撞：[x, z, 半寬, 半深, 轉角, 高] 與 [x, z, 半徑, 高] */
export function townSolids() {
  const boxes = [], circles = [], box = (o, x, z, hx, hz, h = 20) => { const [px, pz] = rot(o, x, z); boxes.push([px, pz, hx, hz, o.ry, h]); }, ball = (o, x, z, r, h = 12) => { const [px, pz] = rot(o, x, z); circles.push([px, pz, r, h]); };
  for (const h of houses) { const [w, d] = HOUSES[h.n]; box(h, 0, -0.12, w / 2, d / 2 - 0.12); }
  const [gate, clock, hall] = landmarks, fount = landmarks.at(-1);
  for (const s of [-1, 1]) {
    ball(gate, s * 3.9, 0, 1.6); ball(gate, s * 3.6, 1.1, 1.0); ball(gate, s * 3.6, -1.1, 1.0);
    box(clock, s * 9.1, 0, 5.9, 4.9, 26); box(hall, s * 11.7, -1.7, 5.2, 4.8, 24); for (const x of [6.8, 10.1, 13.3]) ball(hall, s * x, 6.1, 0.75); ball(hall, s * 16.3, 5.9, 2.1, 20); box(hall, s * 5.65, 10.2, 0.95, 1.9, 1.5); ball(hall, s * 2.75, 9.45, 0.9);
    for (const g of gates) box(g, s * 6.4 * g.s, 0, 3.7 * g.s, 3.5 * g.s, 24);
    for (const g of gardens) { box(g, s * 3.55, 4.3, 2.55, 0.25, 1.1); box(g, s * 6, 0, 0.25, 4.4, 1.1); }
  }
  for (const g of gardens) box(g, 0, -4.3, 6.1, 0.25, 1.1);
  for (let k = 0; k < 8; k++) { const [x, z] = polar(22.5 + k * 45, 7); circles.push([x, z, 0.55, 4]); }
  box(hall, 0, -0.2, 6.6, 8.5, 26); circles.push([fount.x, fount.z, 4.0, 5]);
  for (const w of walls) box(w, 0, -0.4, w.half, 1.7, 10);
  for (const t of towers) circles.push([t.x, t.z, 4.2, 14]);
  for (const s of stalls) box(s, 0, 0.1, 2.0, 1.35, 4);
  for (const f of furniture) if (f.solid) circles.push([f.x, f.z, f.solid, 6]);
  return { boxes, circles };
}
/** 行人走的路 [x, z] */
const arc = (r, a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => polar(a0 + (a1 - a0) * i / n, r));
export const townWalks = [
  { id: 'square-inner', points: arc(12.1, 0, 337.5, 15), loop: true, weight: 45, dense: true },
  { id: 'square-west', points: [[-198, 29.4], [-208, 26], [-222.6, 24], [-218, 6], [-218, -8], [-216.6, -30], [-204, -31]], weight: 45, dense: true },
  { id: 'square-east', points: [[-174, 28.8], [-155, 21], [-156, 6], [-156, -8], [-156, -30], [-160.4, -33.6], [-168, -33.8]], weight: 35 },
  { id: 'avenue', points: [polar(0, 12), polar(0, 34), [-137, 0.6], [-133.6, 2.1], [-126, 2.1], [-117, -4.5], [-104, -8.4]], weight: 45, dense: true },
  { id: 'market', points: [[-186, 30], [-186, 52], [-186, 84]], weight: 50, dense: true },
  { id: 'west-road', points: [[-214, 0], [-240, 0], [-270, 0]], weight: 30 },
  { id: 'north-street', points: [[-212, -32], [-212, -60], [-190, -62.4], [-161, -62.4], [-160.4, -80]], weight: 35 },
  { id: 'north-west', points: [[-212, -62.4], [-241, -62.4], [-243.6, -48], [-243.8, -14], [-243.8, 16], [-243.8, 50]], weight: 30 },
  { id: 'south-street', points: [[-240, 63.2], [-212, 63.2], [-186, 63.2], [-162, 63.2]], weight: 35 },
  { id: 'harbour-row', points: [[-134, 33.2], [-118, 31.8], [-112, 31.8], [-100, 33], [-84, 32.4]], weight: 25 }
];
