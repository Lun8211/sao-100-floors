// floor-007 程序化地形場（地貌成因分層，程式碼自行撰寫）
// 成因順序寫死：脊線 ridge → 排水 drainage → 沉積 deposition → 裂縫 fracture。
// heightAt 為單一真相源：地形 mesh、scatter 擺放、水晶位置全讀它。
// 可玩核心區（競技場／廣場／賭場台地）由沉積場壓平，不動玩法與碰撞假設。

export const TERRAIN_SEED = 'f007-aegean01';
import { siteClear, coveInside } from './map-sites.js';
import { eastRoadInfo } from './east-plain.js'; // 平原路／濱海路切山、避散佈（單向依賴，無循環）
import { tribulaPathInfo } from './tribula.js';
import { addGroundDetail } from './ground-detail.js';
import { groundTint } from './ground-tint.js';
import { waystationBranchInfo } from './waystation.js'; // 驛站支路切山/避散佈

// P0 必填控制欄位（寫死數字）
export const TERRAIN_PARAMS = {
  seed: TERRAIN_SEED,
  islandRadiusM: 150,          // 島嶼半徑
  peakHeightM: 34,             // 最高峰高
  seaLevelM: -0.38,            // 與既有海面一致
  beachBandM: 9,               // 沙灘帶寬
  rainfall: 1.0,               // 降雨量參數
  channelThreshold: 0.35,      // 河道最小匯流閾值（濕度場）
  arenaTerraceM: -0.18,        // 競技場台地（既有地面之下，防 z-fighting）
  casinoTerraceM: -0.18,       // 賭場台地
  terraceBlendM: 24,           // 台地過渡寬度
  fractureStrength: 0.35,      // 裂縫強度
  fractureFadeM: 90,           // 裂縫距離過濾起點（材質法線層，見 buildTerrain）
};

// 主脊線（北→東，逆風之路陡坡側）；座標 x 東、z 南（海在 +z）
const RIDGE_LINE = [[-98, -92], [-48, -120], [14, -108], [60, -74], [88, -30], [97, 20], [92, 66]];
// 次級山脊：由主脊分出兩條支脈，沿線高低交替形成鞍部，坡面層次由支脈走向決定
const SPUR_NORTHWEST = [[-48, -120], [-76, -104], [-104, -84], [-122, -56]];
const SPUR_SOUTHEAST = [[88, -30], [108, -6], [116, 28], [108, 62]];
const SPUR_EAST = [[60, -74], [92, -62], [118, -44]];
// 排水河道：多節點彎曲下切，支流匯入主河；東河入東南海，西河入西南海
const RIVER_EAST = [[60, -74], [70, -52], [64, -30], [76, -8], [66, 14], [80, 34], [72, 54], [88, 76], [84, 100], [98, 128]];
const RIVER_WEST = [[-48, -120], [-64, -92], [-58, -64], [-78, -38], [-70, -10], [-90, 16], [-84, 42], [-100, 66], [-104, 96]];
const TRIBUTARY_EAST = [[92, -62], [82, -38], [76, -8]];
const TRIBUTARY_WEST = [[-104, -84], [-88, -58], [-78, -38]];
const TRIBUTARY_SOUTH = [[40, -96], [58, -64], [64, -30]];
// 水晶匯流點（場邊，不進場中央）：河道節點＋競技場外圈排水口
const CONFLUENCE = [[84, 78], [77, 50], [-88, -4], [-97, 52], [74, -32]];

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function seededRng(seed = TERRAIN_SEED) {
  let a = hashSeed(seed);
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 種子化 value noise（格點 hash 由 seed 衍生，同 seed 同島）
function makeNoise(seed) {
  const s = hashSeed(seed);
  const grid = (ix, iz) => {
    let h = s ^ Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  return (x, z) => {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
    const a = grid(ix, iz), b = grid(ix + 1, iz), c = grid(ix, iz + 1), d = grid(ix + 1, iz + 1);
    return a + (b - a) * smooth(fx) + (c - a) * smooth(fz) + (a - b - c + d) * smooth(fx) * smooth(fz);
  };
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

function distToPolyline(x, z, line) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    const [ax, az] = line[i], [bx, bz] = line[i + 1];
    const dx = bx - ax, dz = bz - az;
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

// 遠景地標台地（map.yaml provisional 座標，Demo 壓縮呈現）：
// 地標建築基座在 y=0，但原高度場在塔／萊克西奧為 -6.5（島嶼遮罩外海床）、
// 特里布拉 +28.4、哈林 +11.5（2026-12-15 Node 實測 heightAt），
// 建築分別懸空與埋地。台地把地標範圍壓到 -0.15（同競技場台地、防 z-fighting），
// core 半徑依建築實際範圍（萊克西奧環屋 r26＋屋半寬、特里布拉屋群約 22×20），
// blend 依高差放寬，避免切出垂直崖面。台地只改高度場，建築仍零碰撞、不可達。
export const LANDMARK_PADS = [
  { id: 'labyrinth_tower', x: -150, z: -30, core: 20, blend: 26, y: -0.15 },
  { id: 'lexio', x: 255, z: -150, core: 34, blend: 28, y: -0.15 },
  { id: 'tribra_village', x: -107, z: -98, core: 17, blend: 34, y: -0.15 },
  { id: 'harin_tree_palace', x: -60, z: -150, core: 16, blend: 32, y: -0.15 },
];

// 佈局單一真相源（建模／碰撞／layout-audit 共用，避免測試硬寫漂移）
// 市集只留海邊南排 4 攤（見 buildTerrain 南排）；環圈攤位全撤，水道內岸淨空。
export const RING_STALLS = [];
// 外圈住宅帶（分層次序：鬥技場 r<=35.6 → 內/外圈走巷 → 市集 r~40-52
// → 房屋 r62-90 → 山體 r118+；南北入口軸線清空，賭場貼山不動）。
// 前 12 間為既有佈局（原 14 間刪馬場/聖堂前庭 2 間，逐棟子種子不漂移）；
// 後 19 間為加密雙排（原 20 間刪劇場看台上 1 間）：內排 r62-73（東/西/東北/西北，市集外側留走巷）、
// 外排 r82-90（四象限聚落，山體之前），第三欄為尺度（高低/屋頂色由逐棟子種子）。
export const OUTER_HOUSES = [
  [56, -52], [72, -44], [-56, -52], [-72, -44], // [40,-66]/[-40,-66] 刪：馬場入口/聖堂前庭淨空
  [56, 52], [72, 44], [40, 68], [-56, 52], [-72, 44], [-40, 68],
  [82, 6], [-82, 6],
  [84, -30, 1.02], [-85, -28, .9], [88, 19, .96], [-87, 20, 1.05],
  [64, -63, .88], [-63, -64, 1.0], [64, -24, .92], [-65, -22, 1.04],
  [68, 22, .86], [52, 64, .94], [-53, 63, .9],
  // [66,18] 牆角切咖啡館 footprint 故移至 [68,22]；[-65,17] 刪（壓半月劇場看台）
  [58, -34, 1.05], [-57, -35, .88], [62, 38, .97], [-61, 39, 1.03],
  [44, -44, .85], [-45, -43, .93], [70, -8, 1.0], [-71, -7, .89],
];

// 走巷（分層次序做實：鬥技場 → 內圈走巷 → 市集 → 外圈走巷 → 房屋 → 山體）。
// 單一真相源：場景鋪面、地圖投影、layout-audit 共用同一組半徑/角度，不手寫第二套。
// 內圈 r36.8-44.5：看台外緣 r35.6 與石地廣場內緣 r44.5 之間整圈鋪面
// （南排攤位 z40 立面朝此巷、村民環圈路線 r42.5 走此巷）。
// 外圈 r53.8-59.6：市集外緣之外、房屋內面 r~59 之前，貼房屋門前。
// 環圈攤位已全撤（只留海邊 4 攤），水道內岸與環路淨空。
// 放射連接道 6 條（角度 deg，atan2(z,x)，90=南、270=北）寬 3.2m，
// 選位避攤位/房屋/棕櫚/噴泉（layout-audit 逐條驗淨空）；南北軸線已有
// 迎賓大道與南棧道，不另開放射道、軸線不放物件的既有規則不變。
// 走巷只鋪面、零碰撞，玩家可沿巷繞行進出市集與房屋區。
export const ALLEYS = {
  inner: { r0: 36.8, r1: 44.5 },
  outer: { r0: 53.8, r1: 59.6 },
  // 水道內環（單一真相源：鋪面/水面/橋/碰撞/地圖/audit 共用）：
  // 水面佔外圈環路內半 r53.8-57.8（寬 4m），外岸步道保留 r57.8-59.6。
  canal: { r0: 53.8, r1: 57.8, waterY: -0.3, bedY: -0.55, bankY: 0.14, deckPeakY: 0.55, spokeBridgeHalfW: 1.6, southBridgeHalfW: 4 },
  spokeWidth: 3.2,
  spokesDeg: [355, 35, 145, 185, 205, 335],
  // 道路分級（寬度遞減、色階遞淡）：主大道 8m（北迎賓大道既有 12m 高台＋
  // 藍中軸，南北軸補齊入口到大道/棧道的銜接段）→ 環路 7.7/5.8m →
  // 放射連接道 3.2m → 房屋間巷弄 2.2m。
  mainWidth: 8,
  mainSouthZ: [35.6, 47.5], // 南入口 → 木棧道步道（z47 起既有棧板）
  mainNorthZ: [-35.6, -32.6], // 北入口 → 迎賓大道南端石階
  laneWidth: 2.2,
  // 巷弄：放射道外端續入房屋帶，折線穿房屋間隙接外圈步道（r92-99），
  // 起點在外圈環路、終點在步道環，兩端都接環路、無斷頭；選線避房屋/
  // 白屋/棕櫚 footprint（layout-audit 逐段驗淨空），轉角放木箱/燈籠。
  lanes: [
    [[58.7, -4.4], [80, 0], [93, -6], [94, -7]],
    [[48.9, 32.9], [67, 32], [76, 40], [78, 42], [78, 54]],
    [[-48.8, 33.0], [-67, 33], [-76, 40], [-78, 42], [-78, 54]],
    [[-58.7, -4.3], [-79, 1], [-93, -6], [-94, -7]],
    [[-53.3, -25.0], [-86, -39]],
    [[53.3, -25.1], [80, -38], [86, -39]],
  ],
};

export function createTerrainField(seed = TERRAIN_SEED) {
  const P = TERRAIN_PARAMS;
  const noise = makeNoise(seed);
  const fbm = (x, z, oct = 4) => {
    let v = 0, amp = 0.55, f = 1;
    for (let i = 0; i < oct; i++) { v += amp * noise(x * f, z * f); amp *= 0.5; f *= 2.1; }
    return v; // ~0..1.05
  };

  // 島嶼遮罩：不對稱海岸（角度諧波由 seed 固定），不圓餅
  function islandMask(x, z) {
    const cx = -6, cz = -16;
    const dx = x - cx, dz = z - cz;
    const ang = Math.atan2(dz, dx);
    // 海岸諧波加岬角與小灣：東南、東北岬角外推，西南港灣與南岸小灣內凹
    const cape = (center, width, amp) => {
      let d = ang - center;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      return amp * Math.exp(-((d / width) ** 2));
    };
    const wobble = 1 + 0.14 * Math.sin(ang * 3 + 1.7) + 0.09 * Math.sin(ang * 5 - 0.6)
      + 0.06 * Math.sin(ang * 8 + 3.1) + 0.035 * Math.sin(ang * 13 + 0.9)
      + cape(0.72, 0.24, 0.16) + cape(-0.62, 0.2, 0.12) + cape(2.85, 0.22, 0.1)
      + cape(2.28, 0.3, -0.13) + cape(1.45, 0.26, -0.09);
    const r = Math.hypot(dx, dz) / (P.islandRadiusM * wobble);
    return { mask: 1 - smoothstep(0.72, 1.05, r), r };
  }

  function fieldsAt(x, z) {
    const { mask, r } = islandMask(x, z);

    // 1) 脊線：骨架高度＋丘陵噪聲，北東高、西南港灣平原低
    const dRidge = distToPolyline(x, z, RIDGE_LINE);
    const ridge = Math.exp(-((dRidge / 30) ** 2));
    const northEastBias = clamp01(0.55 + (-z + x * 0.4) / 220);
    let h = P.peakHeightM * ridge * mask * (0.38 + 0.72 * fbm(x * 0.016 + 9, z * 0.016));
    h += 9 * Math.max(0, fbm(x * 0.02, z * 0.02) - 0.42) * mask * northEastBias;
    h += 2.2 * mask; // 島嶼基座
    // 次級山脊與鞍部：支脈高斯隆起乘沿線起伏，鞍部由起伏低點形成
    const dSpur = Math.min(
      distToPolyline(x, z, SPUR_NORTHWEST),
      distToPolyline(x, z, SPUR_SOUTHEAST),
      distToPolyline(x, z, SPUR_EAST));
    const saddleWave = 0.55 + 0.45 * Math.sin((x * 0.7 + z) * 0.055 + fbm(x * 0.03 + 4, z * 0.03) * 3.2);
    const spur = Math.exp(-((dSpur / 17) ** 2)) * saddleWave;
    h += 11.5 * spur * mask * (0.45 + 0.65 * fbm(x * 0.022 + 17, z * 0.022));

    // 2) 排水：主河加三條支流彎曲下切，濕度場隨匯流距離衰減
    const dRiver = Math.min(
      distToPolyline(x, z, RIVER_EAST), distToPolyline(x, z, RIVER_WEST),
      distToPolyline(x, z, TRIBUTARY_EAST) + 1.5,
      distToPolyline(x, z, TRIBUTARY_WEST) + 1.5,
      distToPolyline(x, z, TRIBUTARY_SOUTH) + 1.5);
    const channel = Math.exp(-((dRiver / 5.5) ** 2));
    const moisture = clamp01(Math.exp(-((dRiver / 9) ** 2)) * P.rainfall
      + 0.35 * smoothstep(2.4, 0.2, h) * mask);
    h -= 2.4 * channel * smoothstep(0.1, 0.6, mask);

    // 3) 沉積：核心台地壓平（競技場／廣場／賭場）、沙灘帶、港灣平原
    const coreR = Math.hypot(x, z);
    // 壓平半徑跟廣場外擴：石地廣場 r92＋步道 r99，舊壓平只到 r64，
    // 東側脊線 (h 18-31) 穿入外圈房屋與廣場。壓平至 r92、r118 外山體全高。
    const coreFlat = 1 - smoothstep(92, 92 + P.terraceBlendM, coreR);
    const casinoD = Math.hypot(x / 34, (z + 78) / 26); // 賭場北移貼山，台地壓平跟隨
    const casinoFlat = 1 - smoothstep(0.8, 1.5, casinoD);
    let deposition = Math.max(coreFlat, casinoFlat);
    h = lerp(h, P.arenaTerraceM, deposition);
    // 海岸沉積：近海平面收成沙灘緩坡，水下續降
    const beach = smoothstep(P.beachBandM, 0, Math.abs(h - P.seaLevelM)) * (1 - deposition);
    if (mask < 0.98) h = lerp(h, -6.5, smoothstep(0.35, 0.0, mask));

    // 坡面層次：中坡梯田台階（等高量化部分混合）與岩屑裙（等高帶噪聲沉積）
    const terraceBand = smoothstep(2.5, 5, h) * smoothstep(20, 13, h) * (1 - deposition)
      * smoothstep(0.25, 0.7, mask);
    const stepN = Math.floor(h / 2.3), terraceStep = (stepN + smoothstep(.28, .72, h / 2.3 - stepN)) * 2.3; // 台階改陡坡過渡：四捨五入會讓高度瞬間跳 1m
    h = lerp(h, terraceStep, terraceBand * 0.42);
    const talusBand = Math.exp(-(((h - 4.5) / 3.2) ** 2)) * (1 - deposition) * mask;
    const talus = talusBand * (0.35 + 0.65 * fbm(x * 0.07 + 23, z * 0.07, 3));
    h += talus * 0.55;
    // 台地保護：梯田與岩屑不進核心，台地高度維持原值
    h = lerp(h, P.arenaTerraceM, deposition);

    // 4) 裂縫：只修飾陡坡岩面，不改大形；核心區不作用
    const fracture = (fbm(x * 0.11 + 31, z * 0.11, 3) - 0.5) * P.fractureStrength
      * smoothstep(6, 20, h) * (1 - deposition);
    h += fracture;

    // 5) 地標台地：最後套用，蓋過脊線／海床，保證地標基座落地；
    // deposition 同步拉高，台地著色走沉積石地、scatter 不進台地。
    for (const p of LANDMARK_PADS) {
      const d = Math.hypot(x - p.x, z - p.z);
      if (d >= p.core + p.blend) continue;
      const w = 1 - smoothstep(p.core, p.core + p.blend, d);
      h = lerp(h, p.y, w);
      deposition = Math.max(deposition, w * 0.85);
    }

    // 5b) 水道內環下切：環帶 r53.8-57.8 壓到渠底之下，水面 y=-0.3 不被地形穿出；
    // 邊緣 1m 漸變藏在渠壁之後。橋面踏面由 canal-bridge.js deckAt 提供，不讀地形。
    { const cr = Math.hypot(x, z);
      const cw = smoothstep(52.8, 53.8, cr) * (1 - smoothstep(57.8, 58.8, cr));
      if (cw > 0) h = lerp(h, -0.7, cw); }

    // 6) 步行路廊切山：之字山路（往 Lectio）與西北山路（往 Tribula）穿過
    // 山環，路心壓到路面高、兩側漸入山體作切坡（舊版路口被 18m 山體埋住，
    // 步行通道中斷）。只切路廊，不動核心台地與景觀山體。
    for (const info of [eastRoadInfo(x, z), tribulaPathInfo(x, z), waystationBranchInfo(x, z)]) {
      const outer = info.blend ?? 11; // 濱海路切的是岬角，開口放寬成緩坡
      if (info.d >= outer) continue;
      const w = 1 - smoothstep(3.4, outer, info.d);
      h = lerp(h, info.y, w);
      deposition = Math.max(deposition, w * 0.8);
    }

    return {
      height: h, ridge, spur, drainage: channel, moisture, deposition, beach, fracture,
      terrace: terraceBand, talus, islandR: r, mask,
    };
  }

  function heightAt(x, z) { return fieldsAt(x, z).height; }
  function slopeAt(x, z) {
    const e = 1.6;
    const dx = heightAt(x + e, z) - heightAt(x - e, z);
    const dz = heightAt(x, z + e) - heightAt(x, z - e);
    return Math.hypot(dx, dz) / (2 * e);
  }
  return { seed, params: P, fieldsAt, heightAt, slopeAt, confluence: CONFLUENCE };
}

// ---- Three.js 建構（scatter 全 InstancedMesh）----
// surfaceAt：本面片頂點高；groundAt：散佈物落地高（皆由 world-height.js 提供，未傳則用主地形）。
// 取樣與篩選仍讀主地形場，種子序列與散佈位置不變，只改落地高度。
export function buildTerrain(THREE, scene, { eco = false, debugField = null, surfaceAt = null, groundAt = null, rimNormals = null } = {}) {
  const field = createTerrainField(TERRAIN_SEED);
  const grounded = (x, z, f) => (groundAt ? { ...f, height: groundAt(x, z, f.height) } : f);
  const group = new THREE.Group();
  group.name = 'terrain-f007';
  scene.add(group);

  const SIZE = 360, SEG = eco ? 80 : 128;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const moistureAttr = new Float32Array(pos.count);
  const c = new THREE.Color(), dry = new THREE.Color(0xcbb98a), grass = new THREE.Color(0x8a9a5b),
    scrub = new THREE.Color(0x6f7f4a), rock = new THREE.Color(0x9a8f7d), pale = new THREE.Color(0xd8cdb4),
    wetSand = new THREE.Color(0x8a7350), beachC = new THREE.Color(0xe8d9b0), under = new THREE.Color(0x7d9a8e);

  const COVE = { dry: new THREE.Color(0xefe7d3), wet: new THREE.Color(0xc4b391), under: new THREE.Color(0x9fc9c0) };
  const tint = groundTint(THREE), outer = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const f = field.fieldsAt(x, z);
    pos.setY(i, surfaceAt ? surfaceAt(x, z, f.height) : f.height);
    moistureAttr[i] = f.moisture;
    if (debugField) {
      const v = clamp01(f[debugField] ?? 0);
      c.setRGB(v, v * 0.55, 1 - v);
    } else {
      const slope = field.slopeAt(x, z);
      if (f.height < TERRAIN_PARAMS.seaLevelM - 0.4) c.copy(under);
      else if (f.height < 1.1) c.copy(beachC);
      else if (slope > 0.55) c.copy(rock).lerp(pale, clamp01((f.height - 14) / 20));
      else c.copy(dry).lerp(grass, clamp01(f.moisture * 1.2)).lerp(scrub, clamp01((f.height - 6) / 16) * 0.6);
      // 濕度同源驅動：濕沙變深（roughness 在 shader 同步下降）
      c.lerp(wetSand, clamp01(f.moisture - 0.35) * 0.8 * smoothstep(3.5, 1.0, f.height));
      if (z > 64 && z < 104 && x > -46 && x < 34) { // 南灣白沙灘：乾沙冷白、浪舔到的地方變深，水下偏青
        const w = coveInside(x, z), k = smoothstep(-24, -15, w) * smoothstep(34, 31, Math.abs(x) > 31 ? Math.abs(x) : 0);
        c.lerp(COVE.dry, k).lerp(COVE.wet, k * smoothstep(-2.6, -.4, w)).lerp(COVE.under, k * smoothstep(.3, 3.5, w));
      }
      // 梯田面偏乾草色、岩屑裙偏碎石色，身份由地形場決定
      c.lerp(new THREE.Color(0xb7a86e), clamp01(f.terrace ?? 0) * 0.45);
      c.lerp(new THREE.Color(0xa2937a), clamp01(f.talus ?? 0) * 0.55);
      // 地表色塊層次：種子化斑塊打破大面積單色，乾草／灌木／土色依高度與濕度分佈
      const patchN = 0.5 + 0.5 * Math.sin(x * 0.31 + Math.sin(z * 0.23) * 2.4)
        * Math.sin(z * 0.27 + Math.sin(x * 0.19) * 2.1);
      const patchN2 = 0.5 + 0.5 * Math.sin(x * 0.83 + z * 0.41) * Math.sin(z * 0.71 - x * 0.33);
      if (f.height > 0.4 && slope < 0.75) {
        c.lerp(new THREE.Color(0x7c8a4e), clamp01(patchN - 0.42) * 0.55 * clamp01(f.moisture + 0.35));
        c.lerp(new THREE.Color(0xb59a68), clamp01(patchN2 - 0.5) * 0.5 * clamp01(1 - f.moisture));
        c.lerp(new THREE.Color(0x8f8268), clamp01(patchN * patchN2 - 0.38) * 0.45);
      }
      if (f.deposition > 0.5) c.lerp(new THREE.Color(0xc9bda3), f.deposition * 0.85);
    }
    if (surfaceAt && !debugField) { // 被平原接手的外圍改用平原底色：原本照主島舊高度上色，抬高後的草地會是海底色
      const r = Math.hypot(x, z), k = r > 112 ? Math.max(smoothstep(.1, .8, pos.getY(i) - f.height), smoothstep(112, 130, x),
        smoothstep(1.2, .3, f.height) * smoothstep(-4, -1, pos.getY(i)) * smoothstep(124, 136, r), smoothstep(128, 144, -z) * smoothstep(80, 96, x)) * smoothstep(112, 124, r) : 0;
      if (k > 0) c.lerp(tint(outer, x, z, pos.getY(i)), k);
    }
    colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aMoisture', new THREE.BufferAttribute(moistureAttr, 1));
  geo.computeVertexNormals(); rimNormals?.(geo, 'main');

  const terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 });
  terrainMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aMoisture;\nvarying float vMoisture;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMoisture = aMoisture;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vMoisture;')
      .replace('#include <roughnessmap_fragment>',
        '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.42, clamp(vMoisture - 0.2, 0.0, 0.8));');
  };
  terrainMat.customProgramCacheKey = () => 'floor007-terrain-wet-v1';
  addGroundDetail(THREE, terrainMat); // 與平原、山城共用地表細節
  const terrainMesh = new THREE.Mesh(geo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.name = 'terrainMesh';
  group.add(terrainMesh);

  // ---- seeded scatter ----
  let rng = seededRng(TERRAIN_SEED + ':scatter-trees'); // 子種子隔離：各物種獨立流，eco 減量/增刪物種不漂移其他物種（seed 漂移修）
  const dummy = new THREE.Object3D();
  const scatterStats = {};

  // 東部平原與海邊由 east-scenery.js 佈置；這裡只留主島範圍，也不壓到道路。
  // 先照原序抽樣再過濾，主島上的既有物件位置不變。
  const onMain = (p) => !groundAt || ((Math.hypot(p.x, p.z) < 118 || p.x < 84) && eastRoadInfo(p.x, p.z).d > 4.4 && siteClear(p.x, p.z));
  function sample(count, accept) {
    const pts = [];
    let guard = count * 60;
    while (pts.length < count && guard-- > 0) {
      const x = (rng() - 0.5) * 320, z = (rng() - 0.5) * 320 - 10;
      const f = field.fieldsAt(x, z);
      const slope = field.slopeAt(x, z);
      if (accept(x, z, f, slope)) pts.push({ x, z, f: grounded(x, z, f), slope, rot: rng() * Math.PI * 2, s: 0.75 + rng() * 0.7 });
    }
    return pts.filter(onMain);
  }

  // 橄欖樹：緩坡近水密、陡坡稀；核心台地外
  const treePts = sample(eco ? 80 : 150, (x, z, f, slope) =>
    f.height > 0.6 && f.height < 20 && slope < 0.5 && f.deposition < 0.25
    && Math.hypot(x, z) > 78 && eastRoadInfo(x, z).d > 5.2 && tribulaPathInfo(x, z).d > 4.6 && waystationBranchInfo(x, z).d > 4.6
    && rng() < 0.25 + f.moisture); // scatter 避步行路廊，樹不落路面
  const trunkIM = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.16, 0.3, 1.7, 6),
    new THREE.MeshStandardMaterial({ color: 0x6e5638, roughness: 1 }), treePts.length);
  const canopyIM = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1.35, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), treePts.length);
  treePts.forEach((p, i) => {
    dummy.position.set(p.x, p.f.height + 0.8 * p.s, p.z);
    dummy.rotation.set(0, p.rot, 0.06); dummy.scale.setScalar(p.s);
    dummy.updateMatrix(); trunkIM.setMatrixAt(i, dummy.matrix);
    dummy.position.y = p.f.height + (1.7 + 0.9) * p.s;
    dummy.scale.set(p.s * 1.25, p.s * 0.72, p.s * 1.25);
    dummy.updateMatrix(); canopyIM.setMatrixAt(i, dummy.matrix);
    canopyIM.setColorAt(i, new THREE.Color().setHSL(0.24 + rng() * 0.05, 0.32, 0.3 + rng() * 0.12));
  });
  trunkIM.castShadow = canopyIM.castShadow = true;
  group.add(trunkIM, canopyIM);
  scatterStats.trees = treePts.length;

  // 岩石：脊線與陡坡多，大小由坡度決定
  rng = seededRng(TERRAIN_SEED + ':scatter-rocks');
  const rockPts = sample(eco ? 110 : 200, (x, z, f, slope) =>
    f.height > -0.2 && f.deposition < 0.2 && Math.hypot(x, z) > 74
    && eastRoadInfo(x, z).d > 4.6 && tribulaPathInfo(x, z).d > 4.2 && waystationBranchInfo(x, z).d > 4.2
    && rng() < 0.15 + f.ridge * 0.7 + slope * 0.4); // 岩石避路廊，護石另在路緣
  const rockIM = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.9, 0),
    new THREE.MeshStandardMaterial({ color: 0xc8c2b4, roughness: 0.95, flatShading: true }), rockPts.length);
  rockPts.forEach((p, i) => {
    dummy.position.set(p.x, p.f.height + 0.25 * p.s, p.z);
    dummy.rotation.set(rng() * 3, p.rot, rng() * 3);
    const s = Math.min(2.2, p.s * (0.6 + p.slope * 1.6)); // 陡崖上不放整顆大石
    dummy.scale.set(s, s * 0.75, s);
    dummy.updateMatrix(); rockIM.setMatrixAt(i, dummy.matrix);
  });
  rockIM.castShadow = rockIM.receiveShadow = true;
  group.add(rockIM);
  scatterStats.rocks = rockPts.length;

  // 水晶：縮小、場邊匯流點＋競技場外圈排水口，不進場中央
  rng = seededRng(TERRAIN_SEED + ':scatter-crystals');
  const crystalPts = [];
  for (const [cx, cz] of CONFLUENCE)
    for (let i = 0; i < 4; i++) {
      const x = cx + (rng() - 0.5) * 7, z = cz + (rng() - 0.5) * 7;
      crystalPts.push({ x, z, h: field.heightAt(x, z), s: 0.35 + rng() * 0.45, rot: rng() * Math.PI * 2 });
    }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(a) * 24.6, z = Math.sin(a) * 24.6;
    crystalPts.push({ x, z, h: 0, s: 0.3 + rng() * 0.3, rot: rng() * Math.PI * 2 });
  }
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xbfe6f2, emissive: 0x5fb8d8, emissiveIntensity: 0.25, roughness: 0.25,
  });
  const crystalIM = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.8, 0), crystalMat, crystalPts.length);
  crystalPts.forEach((p, i) => {
    dummy.position.set(p.x, p.h + 0.55 * p.s, p.z);
    dummy.rotation.set(0.18, p.rot, 0.12);
    dummy.scale.set(p.s, p.s * 1.9, p.s);
    dummy.updateMatrix(); crystalIM.setMatrixAt(i, dummy.matrix);
  });
  group.add(crystalIM);
  scatterStats.crystals = crystalPts.length;

  // 夜賽冷光只給 3 盞 PointLight（效能），位置在匯流點
  const crystalLights = CONFLUENCE.slice(0, 3).map(([x, z]) => {
    const l = new THREE.PointLight(0x7fcbe8, 0, 30, 1.8);
    l.position.set(x, field.heightAt(x, z) + 2.2, z);
    group.add(l);
    return l;
  });

  // ---- lore 路線與密度（README 空間結構對齊）----
  // 順風之路：沃爾普塔海濱平坦帶往東南港灣（平、緩）；逆風之路：往西北陡坡特里布拉方向（陡、短）。
  // Demo 壓縮偏差：賭場在競技場北側，lore 為賭場帶環繞鬥技場帶；海在南、港灣在西南與 lore 一致。
  // 路線定義以 lore 為準（2026-12-15 層主拍板 a）：雙路線終點同為迷宮塔，
  // 順風萊克西奧→沃爾普塔→草原南緣→骸骨草原→塔，逆風沃爾普塔→特里布拉
  // →草原北緣陡坡→骸骨草原→塔，多段座標登記在 floors/floor-007/map.yaml
  // （provisional 待實測）。此處石板只畫島內起段：順風海濱段、逆風西北陡坡段，
  // 遠段由 boss-aghyellr.js buildAegeanBackdrop 遠景道路分段貼地繪製。
  // index.html exploreBlocked 半徑 113 封頂，玩家走不到任一條路線的遠段，無路線碰撞。
  const ROUTES = {
    fairWind: [[26, 34], [30, 52], [18, 66], [-20, 66]],       // 順風：南側海濱平坦帶往西南港灣
    headWind: [[-30, -34], [-46, -52], [-58, -70], [-76, -78], [-64, -94], [-84, -101], [-91, -98]], // 逆風：西北之字山路往 Tribula（與 tribula.js TRIBULA_PATH 同源後段）
  };
  const slabPts = [];
  for (const line of Object.values(ROUTES)) {
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1];
      const steps = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / 3.2));
      for (let k = 0; k < steps; k++) {
        const x = ax + (bx - ax) * k / steps, z = az + (bz - az) * k / steps;
        if (x < -80 && z < -93) continue; // 接合處：村口鋪面由 tribula.js 接手，這裡再鋪會浮出地面半公尺
        slabPts.push({ x, z, h: grounded(x, z, field.fieldsAt(x, z)).height, rot: Math.atan2(bx - ax, bz - az) });
      }
    }
  }
  const slabIM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.4, 0.18, 3.0),
    new THREE.MeshStandardMaterial({ color: 0xd9cdb2, roughness: 0.95 }), slabPts.length);
  slabPts.forEach((pt, i) => {
    dummy.position.set(pt.x, Math.max(pt.h, -0.05) + 0.09, pt.z);
    dummy.rotation.set(0, pt.rot, 0); dummy.scale.setScalar(1);
    dummy.updateMatrix(); slabIM.setMatrixAt(i, dummy.matrix);
  });
  slabIM.receiveShadow = true;
  group.add(slabIM);
  scatterStats.routeSlabs = slabPts.length;

  // 路標：兩路起點各一支（柱＋牌，InstancedMesh 2 calls）
  const signPts = [{ x: 26, z: 34 }, { x: -30, z: -34 }, { x: -20, z: 66 }, { x: -72, z: -82 }];
  const postIM = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.09, 0.11, 2.2, 6),
    new THREE.MeshStandardMaterial({ color: 0x7a5c38, roughness: 1 }), signPts.length);
  const boardIM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.5, 0.42, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xf2e8d2, roughness: 0.9 }), signPts.length);
  signPts.forEach((pt, i) => {
    const h = Math.max(field.heightAt(pt.x, pt.z), 0);
    dummy.rotation.set(0, i * 0.8, 0); dummy.scale.setScalar(1);
    dummy.position.set(pt.x, h + 1.1, pt.z); dummy.updateMatrix(); postIM.setMatrixAt(i, dummy.matrix);
    dummy.position.set(pt.x, h + 1.95, pt.z); dummy.updateMatrix(); boardIM.setMatrixAt(i, dummy.matrix);
  });
  group.add(postIM, boardIM);
  scatterStats.signposts = signPts.length;

  // 市集只留 4 攤集中海邊南排：z40、x=-18/-6/6/18（步距 12m，南軸 |x|<6 淨空），
  // eco 同 4 攤不分級；環圈攤位全撤（RING_STALLS=[]），水道內岸淨空。
  // 攤位朝場心，碰撞經 stallPlacements 同步 index。
  const stallRng = seededRng(TERRAIN_SEED + ':stalls'); // 市集攤位獨立流，唔受 scatter 物種數量影響
  const stallPts = [];
  for (let i = 0; i < 4; i++) {
    stallPts.push({ x: -18 + i * 12, z: 40, rot: Math.PI, jitter: (stallRng() - 0.5) * 0.12 });
  }
  const stallIM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(2.6, 1.1, 1.8),
    new THREE.MeshStandardMaterial({ color: 0x9a7a52, roughness: 0.95 }), stallPts.length);
  const canopyIM2 = new THREE.InstancedMesh(
    new THREE.ConeGeometry(2.1, 0.8, 4),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }), stallPts.length);
  const goodsIM = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.7, 0.35, 1.0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), stallPts.length);
  stallPts.forEach((pt, i) => {
    // rot = 立面朝場心；棚為四角錐，轉 -45 度與攤身對齊。
    dummy.rotation.set(0, pt.rot + pt.jitter, 0); dummy.scale.setScalar(1);
    dummy.position.set(pt.x, 0.55, pt.z); dummy.updateMatrix(); stallIM.setMatrixAt(i, dummy.matrix);
    dummy.position.set(pt.x, 1.2, pt.z); dummy.updateMatrix(); goodsIM.setMatrixAt(i, dummy.matrix);
    goodsIM.setColorAt(i, new THREE.Color().setHSL([0.08, 0.33, 0.58, 0.95][i % 4], 0.6, 0.5));
    dummy.rotation.set(0, pt.rot + pt.jitter - Math.PI / 4, 0);
    dummy.position.set(pt.x, 1.85, pt.z); dummy.updateMatrix(); canopyIM2.setMatrixAt(i, dummy.matrix);
    canopyIM2.setColorAt(i, new THREE.Color([0x7a1f2b, 0xece4d2, 0xc9a562, 0x34323a][i % 4]));
  });
  stallIM.castShadow = canopyIM2.castShadow = true;
  group.add(stallIM, canopyIM2, goodsIM);
  scatterStats.stalls = stallPts.length;
  const stallPlacements = stallPts.map((pt) => ({ x: pt.x, z: pt.z, w: 2.6, d: 1.8, rot: pt.rot + pt.jitter }));

  // ---- 建築密度層（賭場街／港灣／競技場周邊，位置由台地與路線決定）----
  // 材質因果：白牆、石材、陶瓦身份權重決定 instance color 與 roughness 分級；
  // 牆腳裙板顏色由濕度場推出，濕處深色低反光，乾處淺色。
  const densityRng = seededRng(TERRAIN_SEED + ':density');
  const densityNightMats = [];
  const groundY = (x, z) => Math.max(field.heightAt(x, z), 0);
  const buildings = [];
  const addBuilding = (x, z, tx, tz, scale = 1, yOverride = null) => {
    const densityRng = seededRng(TERRAIN_SEED + ':density:' + x + ',' + z); // 逐棟子種子：eco 跳棟不漂移其餘房屋參數
    const f = field.fieldsAt(x, z);
    buildings.push({
      x, z, y: yOverride ?? groundY(x, z), rot: Math.atan2(tx - x, tz - z),
      w: (6 + densityRng() * 2.6) * scale, d: (5.4 + densityRng() * 1.6) * scale,
      h: (4.4 + densityRng() * 3.6) * scale, moisture: f.moisture,
      roof: [0xb56545, 0x2e5f9e, 0xc47a52, 0x8f9aa8][Math.floor(densityRng() * 4)],
      tier: densityRng() < 0.72, awning: densityRng() < 0.62,
    });
  };
  // 房子主要在外圈（uyu 定案）：分層由中心向外＝鬥技場 → 內/外圈走巷
  // → 市集（r~40-52）→ 房屋住宅帶（r62-90，市集外側、山體之前）→ 山體。
  // 內圈鬥技場（看台 r<=35.6＋南北通道）不可有別建築，舊貼看台雙排全撤。
  // 外圈 31 間雙排（內排 r62-73、外排 r82-90）立面朝場心，石地廣場 y=0 落地；
  // 避南北入口軸線 |x|<24、迎賓大道/正面樓梯、賭場高台 z<-44&|x|<34、
  // 南棧道 z59-65&|x|<46、噴泉 (16,46)；與白屋/棕櫚/攤位 footprint 無重疊
  // （layout-audit 兩兩外接圓驗證）。碰撞/貼花經 densityPlacements 同步。
  OUTER_HOUSES.forEach(([x, z, s = 0.95], i) => {
    if (eco && i % 3 === 2) return; // eco 減密：31->21
    addBuilding(x, z, 0, 0, s, 0);
  });

  // 立面改由 volupta-palazzi.js 依同一份位置與尺寸建（大理石＋香檳金府邸）；此處只決定占地、座向與高度。
  const makeIM = (geo, mat, list, { shadow = true } = {}) => {
    const im = new THREE.InstancedMesh(geo, mat, Math.max(list.length, 1));
    list.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx ?? 0, p.rot ?? 0, p.rz ?? 0);
      dummy.scale.set(p.sx ?? 1, p.sy ?? 1, p.sz ?? 1);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      if (p.color) im.setColorAt(i, p.color);
    });
    im.count = list.length;
    im.castShadow = shadow; im.receiveShadow = true;
    group.add(im);
    return im;
  };
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  // 柱列：大道兩側
  const columnPts = [], capitalPts = [];
  const addColumn = (x, z, hgt = 4.6) => {
    const y = groundY(x, z);
    columnPts.push({ x, y: y + hgt / 2, z, sx: 1, sy: hgt, sz: 1 });
    capitalPts.push({ x, y: y + hgt + 0.22, z, rot: Math.atan2(-x, -z), sx: 1.05, sy: 0.44, sz: 1.05 });
  };
  // 廣場柱廊見 volupta-piazza.js；這裡只留迎賓大道兩側柱列
  for (const side of [-1, 1]) for (let z = -52.5; z <= -36; z += 5.5) addColumn(side * 13.5, z, 4.1);
  makeIM(new THREE.CylinderGeometry(0.34, 0.42, 1, 8),
    new THREE.MeshStandardMaterial({ color: 0xe6dcc4, roughness: 0.88 }), columnPts);
  makeIM(unitBox, new THREE.MeshStandardMaterial({ color: 0xd8cbae, roughness: 0.9 }), capitalPts);

  // 燈柱與燈球：大道、港灣、兩條路線；暖光歸燈串，水晶冷光分工
  const lampPts = [], globePts = [];
  const addLamp = (x, z) => {
    const y = groundY(x, z);
    lampPts.push({ x, y: y + 1.7, z, sx: 1, sy: 3.4, sz: 1 });
    globePts.push({ x, y: y + 3.55, z, sx: 1, sy: 1, sz: 1 });
  };
  for (const side of [-1, 1]) for (let z = -44; z <= 30; z += 12.3) addLamp(side * 11, z);
  for (const [x, z] of [[-36, 64], [-48, 69], [-60, 69], [-71, 62], [38, 62], [48, 66], [26, 40], [20, 60], [-24, 60], [-34, -40], [-58, -70]]) addLamp(x, z);
  makeIM(new THREE.CylinderGeometry(0.07, 0.1, 1, 6),
    new THREE.MeshStandardMaterial({ color: 0x4a4238, roughness: 0.8 }), lampPts, { shadow: false });
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0xffe2b0, emissive: 0xffc06a, emissiveIntensity: 0.5, roughness: 0.35,
  });
  densityNightMats.push(lampMat);
  makeIM(new THREE.SphereGeometry(0.3, 10, 8), lampMat, globePts, { shadow: false });

  // 燈串：橫跨大道與市集上方，懸垂曲線取樣，燈泡全批次
  const bulbPts = [];
  const addString = (ax, az, bx, bz, topY) => {
    const steps = eco ? 7 : 13;
    for (let k = 1; k < steps; k++) {
      const t = k / steps;
      bulbPts.push({
        x: ax + (bx - ax) * t, z: az + (bz - az) * t,
        y: topY - Math.sin(t * Math.PI) * 0.85, sx: 1, sy: 1, sz: 1,
      });
    }
  };
  for (const z of [-50, -43, -36]) addString(-11, z, 11, z, 4.4); // 只掛迎賓大道，廣場中軸淨空
  for (let x = -33; x < 33; x += 11) addString(x, 40, x + 11, 40, 3.6);
  makeIM(new THREE.SphereGeometry(0.13, 8, 6), lampMat, bulbPts, { shadow: false });

  // 欄杆：港灣岸線與競技場台地外圈，柱加橫桿分批
  const railPostPts = [], railBarPts = [];
  const addRailLine = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az), steps = Math.max(2, Math.round(len / 3));
    for (let k = 0; k <= steps; k++) {
      const x = ax + (bx - ax) * k / steps, z = az + (bz - az) * k / steps;
      railPostPts.push({ x, y: groundY(x, z) + 0.5, z, sx: 1, sy: 1, sz: 1 });
    }
    railBarPts.push({
      x: (ax + bx) / 2, y: groundY((ax + bx) / 2, (az + bz) / 2) + 0.98, z: (az + bz) / 2,
      rot: Math.atan2(bx - ax, bz - az), sx: 0.12, sy: 0.12, sz: len,
    });
  };
  addRailLine(-74, 54, -61, 67); // 港灣木欄只留西側碼頭區；臨水面改由大理石欄杆（volupta-coast.js）負責
  makeIM(new THREE.CylinderGeometry(0.06, 0.06, 1, 6),
    new THREE.MeshStandardMaterial({ color: 0x6e5a40, roughness: 0.9 }), railPostPts, { shadow: false });
  makeIM(unitBox, new THREE.MeshStandardMaterial({ color: 0x8a6f4c, roughness: 0.9 }), railBarPts, { shadow: false });

  // 石階：廣場往海灘、港灣、賭場街兩側，四組階梯全批次
  const stepPts = [];
  const addSteps = (x, z, rot, width = 5) => {
    for (let k = 0; k < 6; k++) {
      const lx = 0, lz = k * 0.95;
      stepPts.push({
        x: x + lx * Math.cos(rot) + lz * Math.sin(rot), z: z - lx * Math.sin(rot) + lz * Math.cos(rot),
        y: groundY(x, z) + 0.55 - k * 0.16, rot, sx: width, sy: 0.32, sz: 1.05,
      });
    }
  };
  addSteps(0, 56, 0, 7);
  makeIM(unitBox, new THREE.MeshStandardMaterial({ color: 0xd9cdb2, roughness: 0.95 }), stepPts);

  // 貨箱與木桶：港灣和市集邊緣，seed 固定散佈
  const cratePts = [], barrelPts = [];
  const cluster = (cx, cz, n) => {
    const densityRng = seededRng(TERRAIN_SEED + ':crates:' + cx + ',' + cz); // 逐簇子種子，eco 減量不漂移其他簇
    for (let i = 0; i < n; i++) {
      const x = cx + (densityRng() - 0.5) * 7, z = cz + (densityRng() - 0.5) * 5;
      const p = { x, y: groundY(x, z) + 0.45, z, rot: densityRng() * Math.PI, sx: 0.9, sy: 0.9, sz: 0.9 };
      (densityRng() < 0.55 ? cratePts : barrelPts).push(p);
    }
  };
  cluster(-52, 58, eco ? 6 : 12); cluster(44, 52, eco ? 4 : 8);
  cluster(-24, 44, eco ? 4 : 8); cluster(24, 44, eco ? 4 : 8);
  makeIM(unitBox, new THREE.MeshStandardMaterial({ color: 0xa07c50, roughness: 0.95 }), cratePts);
  makeIM(new THREE.CylinderGeometry(0.42, 0.42, 1, 9),
    new THREE.MeshStandardMaterial({ color: 0x7d5f3a, roughness: 0.95 }), barrelPts);

  // 招牌框：大道與港灣店面前，柱加框分批
  const signFramePts = [], signBoardPts = [];
  for (const [x, z, rot] of [[-42, 56, 0.6], [38, 52, -0.6], [-20, 44, 0], [20, 44, 0]]) {
    const y = groundY(x, z);
    signFramePts.push({ x, y: y + 1.5, z, rot, sx: 1, sy: 3, sz: 1 });
    signBoardPts.push({
      x, y: y + 2.7, z, rot, sx: 2.1, sy: 0.85, sz: 0.1,
      color: new THREE.Color().setHSL([0.02, 0.58, 0.13][signBoardPts.length % 3], 0.45, 0.6),
    });
  }
  makeIM(new THREE.CylinderGeometry(0.08, 0.1, 1, 6),
    new THREE.MeshStandardMaterial({ color: 0x5c4a34, roughness: 0.9 }), signFramePts, { shadow: false });
  makeIM(unitBox, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), signBoardPts, { shadow: false });

  scatterStats.densityBuildings = buildings.length;
  scatterStats.densityColumns = columnPts.length;
  scatterStats.densityLamps = lampPts.length;
  scatterStats.densityBulbs = bulbPts.length;
  scatterStats.densityRailPosts = railPostPts.length;
  scatterStats.densitySteps = stepPts.length;
  scatterStats.densityCratesBarrels = cratePts.length + barrelPts.length;
  scatterStats.densitySigns = signBoardPts.length;
  const densityPlacements = buildings.map((b) => ({ x: b.x, z: b.z, y: b.y, h: b.h, w: b.w, d: b.d, rot: b.rot }));

  // ---- 植被層次（喬木／灌木／草叢野花／藤蔓，依地形場分佈）----
  // 分佈由濕度、坡度、海拔、排水場決定：河道兩岸密、台地疏、陡坡稀，seed 固定根位。
  // 風場搖曳接既有統一風場：材質注入頂點擺動，update(t, wind) 由主迴圈驅動。
  let vegRng = seededRng(TERRAIN_SEED + ':veg-cypress'); // 物種子種子隔離（同 scatter）
  const vegWindU = { uWindTime: { value: 0 }, uWindVec: { value: new THREE.Vector2(0, -0.3) } };
  const swayMat = (opts, amp = 0.16) => {
    const m = new THREE.MeshStandardMaterial(opts);
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, vegWindU);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWindTime; uniform vec2 uWindVec;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float vegH = clamp(position.y + 0.5, 0.0, 1.6);
          float vegPhase = 0.0;
          #ifdef USE_INSTANCING
            vegPhase = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.47;
          #endif
          float vegSway = sin(uWindTime * 1.5 + vegPhase) * 0.5 + 0.5;
          transformed.xz += uWindVec * vegH * vegH * ${amp.toFixed(3)} * (0.35 + vegSway * 0.65);`);
    };
    m.customProgramCacheKey = () => 'floor007-veg-wind-v1-' + amp;
    return m;
  };
  const vegSample = (count, accept) => {
    const pts = [];
    let guard = count * 80;
    while (pts.length < count && guard-- > 0) {
      const x = (vegRng() - 0.5) * 320, z = (vegRng() - 0.5) * 320 - 10;
      // 植被不入房屋 footprint：既有密度房屋＋白屋 (81,32)/(89,-11) 鏡像，棕櫚穿屋修。
      // 加密新屋不入排除清單：其 footprint 地形 h<0.25，植被高度門檻本來不入；
      // 排除清單不變，植被 seed 序列零漂移（加屋不令其他物種整體漂移）。
      if (buildings.slice(0, eco ? 8 : 12).some((b) => Math.hypot(x - b.x, z - b.z) < 9)
        || [[81, 32], [89, -11], [-81, 32], [-89, -11]].some(([hx, hz]) => Math.hypot(x - hx, z - hz) < 10)) continue;
      const f = field.fieldsAt(x, z);
      const slope = field.slopeAt(x, z);
      if (accept(x, z, f, slope)) pts.push({ x, z, f: grounded(x, z, f), slope, rot: vegRng() * Math.PI * 2, s: 0.75 + vegRng() * 0.7 });
    }
    return pts.filter(onMain);
  };
  const vegStats = {};

  // 柏樹：乾坡與脊線下緣，窄錐樹冠深綠，逆風路側標記感
  const cypressPts = vegSample(eco ? 40 : 72, (x, z, f, slope) =>
    f.height > 1 && f.height < 26 && slope < 0.65 && f.deposition < 0.25
    && Math.hypot(x, z) > 76 && vegRng() < 0.3 + f.ridge * 0.5 + (1 - f.moisture) * 0.25);
  const cypressTrunk = [], cypressTop = [];
  for (const p of cypressPts) {
    const hgt = 4.6 * p.s;
    cypressTrunk.push({ x: p.x, y: p.f.height + 0.55 * p.s, z: p.z, sx: 1, sy: 1.1 * p.s, sz: 1 });
    cypressTop.push({
      x: p.x, y: p.f.height + 1.0 * p.s + hgt / 2, z: p.z, rot: p.rot,
      sx: 0.85 * p.s, sy: hgt, sz: 0.85 * p.s,
      color: new THREE.Color().setHSL(0.33 + vegRng() * 0.03, 0.38, 0.2 + vegRng() * 0.07),
    });
  }
  makeIM(new THREE.CylinderGeometry(0.13, 0.2, 1, 6),
    new THREE.MeshStandardMaterial({ color: 0x5f4a32, roughness: 1 }), cypressTrunk);
  makeIM(new THREE.ConeGeometry(1, 1, 7),
    swayMat({ color: 0xffffff, roughness: 0.95, flatShading: true }, 0.1), cypressTop);
  vegStats.cypress = cypressPts.length;

  // 棕櫚：海岸濕潤低地與港灣外緣，斜幹加扁平樹冠，常夏標記
  vegRng = seededRng(TERRAIN_SEED + ':veg-palms');
  const palmPts = vegSample(eco ? 26 : 48, (x, z, f, slope) =>
    f.height > 0.25 && f.height < 4.5 && slope < 0.4 && f.deposition < 0.3
    && Math.hypot(x, z) > 70 && vegRng() < 0.25 + f.moisture * 0.75);
  const palmTrunk = [], palmTop = [];
  for (const p of palmPts) {
    const lean = 0.14 + vegRng() * 0.16, hgt = 4.4 * p.s;
    palmTrunk.push({
      x: p.x, y: p.f.height + hgt / 2, z: p.z, rot: p.rot, rz: lean,
      sx: 1, sy: hgt, sz: 1,
    });
    palmTop.push({
      x: p.x - Math.sin(lean) * hgt * Math.cos(p.rot), y: p.f.height + hgt + 0.35 * p.s,
      z: p.z + Math.sin(lean) * hgt * Math.sin(p.rot), rot: p.rot,
      sx: 2.1 * p.s, sy: 0.55 * p.s, sz: 2.1 * p.s,
      color: new THREE.Color().setHSL(0.3 + vegRng() * 0.04, 0.45, 0.3 + vegRng() * 0.1),
    });
  }
  makeIM(new THREE.CylinderGeometry(0.15, 0.24, 1, 6),
    new THREE.MeshStandardMaterial({ color: 0x8a7355, roughness: 1 }), palmTrunk);
  makeIM(new THREE.IcosahedronGeometry(1, 0),
    swayMat({ color: 0xffffff, roughness: 0.95, flatShading: true }, 0.22), palmTop);
  vegStats.palms = palmPts.length;

  // 橄欖樹結構補強：既有樹冠加分枝與上層色階樹冠，結構感與多層色階
  vegRng = seededRng(TERRAIN_SEED + ':veg-olive-branch');
  const branchPts = [], upperCanopy = [];
  for (const p of treePts) {
    for (let k = 0; k < 3; k++) {
      const a = p.rot + k * 2.1;
      branchPts.push({
        x: p.x + Math.cos(a) * 0.55 * p.s, y: p.f.height + 1.95 * p.s, z: p.z + Math.sin(a) * 0.55 * p.s,
        rot: a, rz: 0.75, sx: 1, sy: 1.35 * p.s, sz: 1,
      });
    }
    upperCanopy.push({
      x: p.x + (vegRng() - 0.5) * 0.8, y: p.f.height + 3.15 * p.s, z: p.z + (vegRng() - 0.5) * 0.8,
      rot: vegRng() * Math.PI, sx: 0.95 * p.s, sy: 0.55 * p.s, sz: 0.95 * p.s,
      color: new THREE.Color().setHSL(0.23 + vegRng() * 0.05, 0.36, 0.38 + vegRng() * 0.12),
    });
  }
  makeIM(new THREE.CylinderGeometry(0.07, 0.13, 1, 4),
    new THREE.MeshStandardMaterial({ color: 0x6e5638, roughness: 1 }), branchPts);
  makeIM(new THREE.IcosahedronGeometry(1.1, 0),
    swayMat({ color: 0xffffff, roughness: 0.95, flatShading: true }, 0.14), upperCanopy);
  vegStats.oliveBranches = branchPts.length;
  vegStats.oliveUpperCanopy = upperCanopy.length;

  // 灌木：濕潤緩坡與河道兩岸密，台地外緣疏
  vegRng = seededRng(TERRAIN_SEED + ':veg-shrubs');
  const shrubPts = vegSample(eco ? 140 : 260, (x, z, f, slope) =>
    f.height > 0.4 && f.height < 22 && slope < 0.7 && f.deposition < 0.35
    && Math.hypot(x, z) > 68 && vegRng() < 0.18 + f.moisture * 0.85);
  makeIM(new THREE.IcosahedronGeometry(0.75, 0),
    swayMat({ color: 0xffffff, roughness: 0.97, flatShading: true }, 0.1),
    shrubPts.map((p) => ({
      x: p.x, y: p.f.height + 0.42 * p.s, z: p.z, rot: p.rot,
      sx: 1.15 * p.s, sy: 0.72 * p.s, sz: 1.15 * p.s,
      color: new THREE.Color().setHSL(0.26 + vegRng() * 0.07, 0.4, 0.26 + vegRng() * 0.13),
    })), { shadow: false });
  vegStats.shrubs = shrubPts.length;

  // 草叢：排水濕度高處密，河岸與梯田邊緣成帶；野花點綴其間
  vegRng = seededRng(TERRAIN_SEED + ':veg-grass');
  const grassPts = vegSample(eco ? 260 : 520, (x, z, f, slope) =>
    f.height > 0.3 && f.height < 18 && slope < 0.6 && f.deposition < 0.4
    && Math.hypot(x, z) > 66 && vegRng() < 0.12 + f.moisture * 1.05 + (f.terrace ?? 0) * 0.3);
  makeIM(new THREE.ConeGeometry(0.42, 0.85, 4),
    swayMat({ color: 0xffffff, roughness: 1, flatShading: true }, 0.3),
    grassPts.map((p) => ({
      x: p.x, y: p.f.height + 0.34 * p.s, z: p.z, rot: p.rot,
      sx: p.s, sy: p.s, sz: p.s,
      color: new THREE.Color().setHSL(0.24 + vegRng() * 0.08, 0.42, 0.32 + vegRng() * 0.16),
    })), { shadow: false });
  vegStats.grassTufts = grassPts.length;
  vegRng = seededRng(TERRAIN_SEED + ':veg-flowers');
  const flowerPts = grassPts.filter(() => vegRng() < 0.36).map((p) => ({
    x: p.x + (vegRng() - 0.5) * 0.7, y: p.f.height + 0.62 * p.s, z: p.z + (vegRng() - 0.5) * 0.7,
    rot: vegRng() * Math.PI, sx: 1, sy: 1, sz: 1,
    color: new THREE.Color().setHSL([0.0, 0.13, 0.78, 0.95][Math.floor(vegRng() * 4)], 0.62, 0.62),
  }));
  makeIM(new THREE.IcosahedronGeometry(0.14, 0),
    swayMat({ color: 0xffffff, roughness: 0.8, flatShading: true }, 0.3), flowerPts, { shadow: false });
  vegStats.wildflowers = flowerPts.length;

  // 藤蔓爬牆：建築立面側邊與牆腳往上爬，濕度高處密，避開門窗中心
  vegRng = seededRng(TERRAIN_SEED + ':veg-vines');
  const local = (b, lx, ly, lz) => ({
    x: b.x + lx * Math.cos(b.rot) + lz * Math.sin(b.rot),
    y: b.y + ly,
    z: b.z - lx * Math.sin(b.rot) + lz * Math.cos(b.rot),
    rot: b.rot,
  });
  const vinePts = [];
  for (const b of buildings) {
    const n = eco ? 2 : 4;
    for (let k = 0; k < n; k++) {
      if (vegRng() < 0.22 - b.moisture * 0.18) continue;
      const side = vegRng() < 0.5 ? -1 : 1;
      const lx = side * (b.w / 2 - 0.35 - vegRng() * 0.7);
      const ly = 0.7 + vegRng() * (b.h - 1.4);
      const p = local(b, lx, ly, b.d / 2 + 0.2);
      vinePts.push({
        x: p.x, y: p.y, z: p.z, rot: b.rot,
        sx: 0.85 + vegRng() * 0.8, sy: 1.1 + vegRng() * 1.5, sz: 0.16,
        color: new THREE.Color().setHSL(0.3 + vegRng() * 0.05, 0.44, 0.24 + vegRng() * 0.1),
      });
    }
  }
  makeIM(unitBox, swayMat({ color: 0xffffff, roughness: 0.97 }, 0.05), vinePts, { shadow: false });
  vegStats.vines = vinePts.length;
  scatterStats.vegetation = vegStats;
  scatterStats.vegetationInstances = vegStats.cypress * 2 + vegStats.palms * 2
    + vegStats.oliveBranches + vegStats.oliveUpperCanopy + vegStats.shrubs
    + vegStats.grassTufts + vegStats.wildflowers + vegStats.vines;


  // ---- 地表補滿層（空白區加密，依地形場分佈）----
  // 量測（4m 網格、物件 6m 覆蓋）：台地邊緣 35%、海岸 64%、陡坡 65%、高地 68% 最空。
  // 補法：地表色塊貼片、碎石、乾草簇、灌木叢、海岸礁石浮木小船，全批次、seed 固定。
  let fillRng = seededRng(TERRAIN_SEED + ':fill-patches'); // 物種子種子隔離（同 scatter）
  const fillSample = (count, accept) => {
    const pts = [];
    let guard = count * 90;
    while (pts.length < count && guard-- > 0) {
      const x = (fillRng() - 0.5) * 330, z = (fillRng() - 0.5) * 330 - 8;
      const f = field.fieldsAt(x, z);
      const slope = field.slopeAt(x, z);
      if (accept(x, z, f, slope)) pts.push({ x, z, f: grounded(x, z, f), slope, rot: fillRng() * Math.PI * 2, s: 0.7 + fillRng() * 0.9 });
    }
    return pts.filter(onMain);
  };
  const fillScale = eco ? 0.55 : 1;
  const fillCount = (n) => Math.round(n * fillScale);

  // 地表色塊貼片：草色／土色／沙色／碎石色薄片貼地，補大面積單色空白
  const patchPts = fillSample(fillCount(950), (x, z, f, slope) =>
    f.height > -0.15 && slope < 0.6 && Math.hypot(x, z) > 33
    && fillRng() < 0.35 + f.deposition * 0.5 + (f.height < 1.4 ? 0.3 : 0) + f.moisture * 0.3);
  for (const b of buildings) {
    for (let k = 0; k < 3; k++) {
      const x = b.x + (fillRng() - 0.5) * 13, z = b.z + (fillRng() - 0.5) * 13;
      patchPts.push({ x, z, f: grounded(x, z, field.fieldsAt(x, z)), slope: 0, rot: fillRng() * Math.PI * 2, s: 0.8 + fillRng() });
    }
  }
  const patchGeo = new THREE.CircleGeometry(1, 7);
  patchGeo.rotateX(-Math.PI / 2);
  makeIM(patchGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
    patchPts.filter((p) => eastRoadInfo(p.x, p.z).d > 6.4).map((p) => ({
      x: p.x, y: Math.max(p.f.height, -0.1) + 0.045, z: p.z, rot: p.rot,
      sx: 1.7 * p.s + 0.8, sy: 1, sz: 1.35 * p.s + 0.6,
      color: new THREE.Color().setHSL(
        p.f.height < 1.2 ? 0.11 : 0.19 + fillRng() * 0.09,
        0.32 + fillRng() * 0.2, 0.34 + fillRng() * 0.17),
    })), { shadow: false });

  // 碎石與岩屑：陡坡、岩屑裙、海岸礁石同批，大小依坡度
  fillRng = seededRng(TERRAIN_SEED + ':fill-stones');
  const stonePts = fillSample(fillCount(850), (x, z, f, slope) =>
    f.height > -0.7 && Math.hypot(x, z) > 36
    && fillRng() < 0.16 + slope * 0.75 + (f.talus ?? 0) * 0.5 + (f.height < 0.8 ? 0.35 : 0));
  makeIM(unitBox, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.97, flatShading: true }),
    stonePts.map((p) => {
      const sc = Math.min(1.1, p.s * (0.32 + p.slope * 0.75 + (p.f.height < 0.4 ? 0.35 : 0))); // 陡坡碎石不放大成方塊
      return {
        x: p.x, y: p.f.height + sc * 0.22, z: p.z, rot: p.rot,
        sx: sc * 1.25, sy: sc * 0.55, sz: sc,
        color: new THREE.Color().setHSL(0.09 + fillRng() * 0.03, 0.14 + fillRng() * 0.12, 0.42 + fillRng() * 0.2),
      };
    }), { shadow: false });

  // 乾草簇與低灌木：台地邊緣、坡面、路線兩側加密
  fillRng = seededRng(TERRAIN_SEED + ':fill-tufts');
  const tuftPts = fillSample(fillCount(1000), (x, z, f, slope) =>
    f.height > 0.15 && f.height < 24 && slope < 0.72 && Math.hypot(x, z) > 34
    && fillRng() < 0.22 + f.deposition * 0.45 + f.moisture * 0.5 + (1 - slope) * 0.2);
  for (const line of Object.values(ROUTES)) {
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i], [bx, bz] = line[i + 1];
      const steps = Math.round(Math.hypot(bx - ax, bz - az) / 2.6);
      for (let k = 0; k < steps; k++) {
        const t = k / steps, side = fillRng() < 0.5 ? -1 : 1;
        const x = ax + (bx - ax) * t + side * (2.1 + fillRng() * 2.6);
        const z = az + (bz - az) * t + (fillRng() - 0.5) * 2.4;
        tuftPts.push({ x, z, f: grounded(x, z, field.fieldsAt(x, z)), slope: 0, rot: fillRng() * Math.PI * 2, s: 0.7 + fillRng() * 0.7 });
      }
    }
  }
  makeIM(new THREE.ConeGeometry(0.4, 0.8, 4),
    swayMat({ color: 0xffffff, roughness: 1, flatShading: true }, 0.26),
    tuftPts.map((p) => ({
      x: p.x, y: Math.max(p.f.height, -0.05) + 0.3 * p.s, z: p.z, rot: p.rot,
      sx: p.s, sy: p.s * (0.85 + fillRng() * 0.5), sz: p.s,
      color: new THREE.Color().setHSL(0.16 + fillRng() * 0.1, 0.4, 0.34 + fillRng() * 0.18),
    })), { shadow: false });
  fillRng = seededRng(TERRAIN_SEED + ':fill-scrub');
  const scrubPts = fillSample(fillCount(520), (x, z, f, slope) =>
    f.height > 0.3 && f.height < 26 && slope < 0.8 && Math.hypot(x, z) > 40
    && fillRng() < 0.14 + f.moisture * 0.55 + (f.terrace ?? 0) * 0.4 + f.deposition * 0.3);
  makeIM(new THREE.IcosahedronGeometry(0.68, 0),
    swayMat({ color: 0xffffff, roughness: 0.97, flatShading: true }, 0.09),
    scrubPts.map((p) => ({
      x: p.x, y: p.f.height + 0.36 * p.s, z: p.z, rot: p.rot,
      sx: 1.2 * p.s, sy: 0.66 * p.s, sz: 1.2 * p.s,
      color: new THREE.Color().setHSL(0.24 + fillRng() * 0.08, 0.38, 0.25 + fillRng() * 0.13),
    })), { shadow: false });

  // 海岸小件：浮木（沙灘）與小船（近岸水面），木件同批、船體帆面同批
  fillRng = seededRng(TERRAIN_SEED + ':fill-coast');
  const driftPts = fillSample(fillCount(80), (x, z, f) =>
    f.height > -0.35 && f.height < 1.0 && Math.hypot(x, z) > 55);
  const boatPts = fillSample(fillCount(22), (x, z, f) =>
    f.height < -0.7 && f.height > -4.5 && f.islandR > 0.78 && f.islandR < 1.22 && z > -30);
  const woodPts = driftPts.map((p) => ({
    x: p.x, y: Math.max(p.f.height, -0.2) + 0.16, z: p.z, rot: p.rot, rz: Math.PI / 2 - 0.08,
    sx: 1, sy: 2.2 * p.s, sz: 1,
  }));
  for (const p of boatPts) {
    woodPts.push({ x: p.x, y: 0.55, z: p.z, rot: p.rot, sx: 1, sy: 2.6, sz: 1 });
  }
  makeIM(new THREE.CylinderGeometry(0.13, 0.17, 1, 6),
    new THREE.MeshStandardMaterial({ color: 0x8a7355, roughness: 1 }), woodPts, { shadow: false });
  const hullPts = [];
  for (const p of boatPts) {
    hullPts.push({
      x: p.x, y: -0.12, z: p.z, rot: p.rot, sx: 1.25, sy: 0.55, sz: 3.4,
      color: new THREE.Color().setHSL([0.58, 0.02, 0.1][Math.floor(fillRng() * 3)], 0.45, 0.5),
    });
    hullPts.push({
      x: p.x, y: 1.15, z: p.z, rot: p.rot, sx: 0.08, sy: 1.7, sz: 1.25,
      color: new THREE.Color(0xf2ead6),
    });
  }
  makeIM(unitBox, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 }), hullPts, { shadow: false });
  scatterStats.groundFill = {
    patches: patchPts.length, stones: stonePts.length, tufts: tuftPts.length,
    scrub: scrubPts.length, driftwood: driftPts.length, boats: boatPts.length,
  };

  // 外圈遠山由 distant.js 融合層負責（與地圖同源），此處不再另建剪影環，避免雙層山影。
  scatterStats.backdropPeaks = 0;

  let tris = 0, calls = 0;
  group.traverse((o) => {
    if (o.isMesh) {
      calls++;
      const g = o.geometry;
      const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
      tris += n * (o.isInstancedMesh ? o.count : 1);
    }
  });

  return {
    group, field, heightAt: field.heightAt, seed: TERRAIN_SEED,
    stats: { addedCalls: calls, addedTris: Math.round(tris), scatter: scatterStats, segments: SEG },
    densityPlacements, stallPlacements,
    update(t, wind) {
      vegWindU.uWindTime.value = t;
      if (wind) vegWindU.uWindVec.value.set(wind.x * 0.55, wind.z * 0.55);
    },
    setNight(on) {
      crystalMat.emissiveIntensity = on ? 1.6 : 0.25;
      crystalLights.forEach((l) => { l.intensity = on ? 26 : 0; });
      // 夜賽分工：燈串與窗光暖色提高，水晶維持冷色；窗光三級各有日夜強度
      densityNightMats.forEach((m) => {
        m.emissiveIntensity = m.userData?.night !== undefined
          ? (on ? m.userData.night : m.userData.day)
          : (on ? 1.9 : 0.4);
      });
    },
  };
}
