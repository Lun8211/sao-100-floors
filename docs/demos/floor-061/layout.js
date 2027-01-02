// 第 61 层 赛尔姆堡：地形与城市布局生成器（2026-12-19 照原作动画 / 设定集重做，方案 A）
// 不依赖 three.js：地图页（index.html）和以后的 3D 世界共用这一份，保证两边长得一样。
// 坐标：1 单位 = 1 米，x 向东、z 向南、y 向上，湖面 y = 0；原点是旧版广场的位置，现在只是参考点。
// 整层排法（2026-12-19 层主自己画的，照 5 张原作图对过）：
//   - 主岛在整层正中间：又尖又陡的岩山占北半边，城在南半边朝南、一栋贴一栋往上叠，水门在南岸；
//   - 转移门广场在西边、快到整层边缘：马蹄拱大门朝东、两边弧形拱廊，前面只有一段 4 盏灯的等船码头，不连主岛（坐船）；
//   - 迷宫区在东边、快到整层边缘：一根顶到天花板的大柱子，从广场朝东看正好在岛后面、岩峰右边；
//   - 远景那张（从南往北看）柱子在画面右边外面，所以看不到。
// 同一个种子永远生成同一座城（确定性），改布局只要改这里的参数。

// 天花板高度：哪里看都是 450 m（原作远景里，天花板的边只在山尖 0.58 倍高的地方）。
//   2026-12-19～12-24 有过两套：从转移门广场看用 1300 m（柱子比岩峰高、比岩峰粗），其他地方 450 m；
//   2026-12-25 → 1300 m 那套（柱子、小岛、岛上的树）整套拿掉。
//   迷宫区小岛的 v: 'low' 留着当「迷宫区的标签」：树、灯、草、地名都照它认。
// 预览用：网址加 ?ceil=900 临时换成 900（不改默认值；node 里没有 location 就用默认）
const CEIL_Q = typeof location !== 'undefined' ? Number(new URLSearchParams(location.search).get('ceil')) : 0;
const CEIL_OK = CEIL_Q >= 200 && CEIL_Q <= 3000;
export const CEILING = CEIL_OK ? CEIL_Q : 450;
import { coniH, coniTrees, LODGE as CON_LODGE, DOCK as CON_DOCK, at as conAt, yawOut as conYaw } from './conplan.js';   // 針葉島的图纸（2026-12-27 整座重做）
import { labH, labTree } from './labplan.js';   // 迷宮島的图纸（2026-12-26 整座重建）
export const FLOOR_C = { x: 0, z: -720 };    // 整层圆心＝主岛中心（主岛在正中间）
export const FLOOR_EDGE = 2600;              // 整层半径（外圈支柱）

// ---------- 到处都一样的数学函数（2026-12-19）----------
// Math.sin / cos / atan2 / exp / log 各家 JS 引擎算法不同，最后一位小数会不一样（实测 node 和 Edge 有 3%~17% 的输入不同）；
//   城是「随机撒点、合格才盖」，一点点差会被放大成整串不同的房子 → 不同浏览器看到的城不一样，node 跑的检查也对不上网页。
//   这里照 fdlibm 的做法自己算：只用加减乘除、Math.round / floor、Math.sqrt（这些 IEEE 规定每家都一模一样），误差约 1e-16。
import { RK, rockH } from './rockplan.js'; import { ROCK_TREES } from './rocktree.js';   // 八座无名小岛（2026-12-29 重做）
import { dsin, dcos, datan2, dhypot, dlog, dexp, dpow, rng, noise2, fbm, ridged, smoothstep } from './dmath.js';   // 2026-12-26 拆成单独一支
export { dsin, dcos, datan2, dhypot, dlog, dexp, dpow, rng, noise2, fbm, ridged, smoothstep };
export const angDiff = (a, b) => datan2(dsin(a - b), dcos(a - b));
// 圆滑的 max(0, v)，w 越大转角越圆（2026-12-19 从 w·log1p(exp(v/w)) 换成平方根版本：Math.exp 在 node 和 Edge 最后一位小数不一样，
//   城里随机撒点盖房子会把这一点点差放大，两边差了 32 栋，不同浏览器看到的城也会不一样；Math.sqrt 按 IEEE 规定每个浏览器都一模一样。
//   v＝0 时跟原来一样是 0.693·w，离开转角以后几乎一样）
export const softPos = (v, w) => { const c = 1.386 * w; return 0.5 * (v + Math.sqrt(v * v + c * c)); };
const smax = (a, b, k) => { const h = Math.min(1, Math.max(0, 0.5 + (0.5 * (b - a)) / k)); return a + (b - a) * h + k * h * (1 - h); };

// ---------- 赛尔姆堡岛：岸边缓坡 + 一座尖岩峰 ----------
export const IC = { x: 0, z: -720 };         // 岛的中心（岸线按这里量）
export const PEAK = { x: -60, z: -890 };     // 岩峰（岛中间偏西、偏北：从西边看山尖离北岸约三分之一）
const MOUNT = { low: 28, mid: 0.58 };        // 城那面的两段：缓坡抬高几米、城区坡度（约 30 度）
// 山尖（2026-12-20：从主街往上看，山尖要正对城堡尖塔）：以前在岩峰中心往西 22 m，从主街看偏左约 2 度；
//   现在放回主街那条线上（主街从水门 (0, 约 -340) 指向岩峰中心，往后延 12 m：x 只差 1.3 m）。
//   TIP0X＝以前的位置：城区范围、西边树坡的界线照旧按它算（不然整片城的边界跟着挪 22 m、房子全变）
const TIP0X = PEAK.x - 22;
const TIP = { x: PEAK.x - 5, z: PEAK.z - 12 };   // 量出来最高点比 TIP 偏东约 6 m（山脊两边形状不一样），所以往西补回 6 m：最高点才落在主街那条线上
// 城那半边的地面（2026-12-19）：
//   以前城＝岩峰的坡（城区约 30 度、再加一条条岩沟），40 m 以上的房子脚下中位 32~40 度，亚丝娜家窗外的邻居全在脚下很远；
//   原作（远景、主街夜景、亚丝娜家窗外）是一片往上慢慢叠的城：邻居的屋顶跟窗户差不多高。
//   现在：沿着「从岩峰往外」那条线，从临湖城墙往里量 D 米（越往岩峰越高），下城每走 1 m 升 g1，D 过了 Dk 再慢慢变成 g2，只加一点点起伏；
//   岩峰（上面 ROCK）比城高的地方照旧是岩壁，城堡就在城和岩壁交界那里
export const TOWN = { y0: 2.5, g1: 0.12, g2: 0.26, Dk: 260, kk: 30 };   // g1 约 7 度、g2 约 15 度；y0 起点比水门前平地（4.5 m）低一点，东头岸边才不会比原来高
export function townH(x, z) {
  const D = wallFromPeak(datan2(z - PEAK.z, x - PEAK.x)) - dhypot(x - PEAK.x, z - PEAK.z);
  const sp = softPos;
  return TOWN.y0 + TOWN.g1 * sp(D, 10) + (TOWN.g2 - TOWN.g1) * sp(D - TOWN.Dk, TOWN.kk) + 3 * (fbm(x * 0.008, z * 0.008, 71) - 0.5);
}
// 整座山＝一座大岩峰（2026-12-19 照层主描的轮廓线）：
//   从南边看整座岛是一个大三角形。山脊东西走向穿过尖顶，脊高照层主描的线逐点量（离尖顶多远 m, 多高 m）：
//   东：右边从尖顶一路斜着下到东岸，城就盖在这条斜坡上；西：上半段陡、下面一小段缓坡到西岸
//   北面陡崖（每走 1 m 降 1.35 m）下到湖；南面尖顶附近 1.6（城堡以上），往东西两头放缓到 0.6（约 31 度，跟城区一样）
//   （1.0＝45 度时等高线街只隔 16 m，中间塞不下房子，远景里露出一道道光秃秃的路）
const ROCK = {
  east: [[0, 344], [124, 232], [250, 148], [355, 109], [472, 52], [622, 0]],
  west: [[0, 344], [60, 274], [123, 218], [198, 99], [299, 77], [437, 0]],
  n: 1.35, sTop: 1.6, sEnd: 0.6,
  nSh: 0.7, nShP: 0.6,   // 北面山肩：最高是山脊的几倍、往北岸降的曲线（越小越像「一路高、到岸边才陡崖」）
  // 北面山肩垫高（2026-12-19 山脊北边两块一起补上来）：离尖顶多远 m → 山肩最高多高 m；
  //   从山脊往北（q 0→shC）爬到这个高度，再往北一路慢慢降到湖边（凹形：(1-t)^shP）。山肩比山脊离南边镜头远，从南边看会冒出山脊上面＝山变宽
  //   🔴别做成「一路高到快到北岸才断崖」：从转移门广场往东看会变成平顶 + 一面直墙
  //   表是照层主红线逐点调出来的（自动比对、自动调）
  shW: [[0, 300], [50, 300], [100, 253], [150, 207], [200, 178], [300, 126], [400, 33], [500, 33], [600, 30], [700, 0]],
  shE: [[0, 300], [50, 300], [100, 296], [150, 249], [225, 208], [300, 185], [450, 66], [600, 32], [750, 20], [850, 0]],
  shC: 0.18, shP: 1.35,
};
// 点在山脊的北边还是南边、离多远（负数＝北边）：山脊东西走向穿过尖顶，两头往南弯、对准岛的东西两个尖头
//   （岛是圆的，脊线直直往东走会在半路碰到往回收的岸边，斜坡就到不了岛的最东头），再左右弯一点
export function ridgePZ(x, z) {
  const dx = x - TIP.x, reach = dx >= 0 ? ROCK.east[ROCK.east.length - 1][0] : ROCK.west[ROCK.west.length - 1][0];
  const bend = (IC.z - TIP.z) * dpow(Math.min(1, Math.abs(dx) / reach), 1.3);
  return z - TIP.z - bend - 14 * (fbm(dx * 0.006, 3.3, 43, 3) - 0.5) * smoothstep(40, 200, Math.abs(dx));
}
function ridgeH(prof, d) {   // 照逐点表插值；超出表就是 0 以下
  if (d >= prof[prof.length - 1][0]) return -0.5 * (d - prof[prof.length - 1][0]);
  let k = 1; while (d > prof[k][0]) k++;
  const [x0, h0] = prof[k - 1], [x1, h1] = prof[k];
  return h0 + ((h1 - h0) * (d - x0)) / (x1 - x0);
}

// 某个方向上的海岸线半径（从岛中心量）：东西长、南北短
export function shoreR(th) {
  // 接近圆形（层主画的主岛是圆的；原作从西边看、从南边看岛都很宽）：东西约 1080 m、南北约 920 m
  return 500 + 40 * dcos(2 * th) + 30 * dsin(3 * th + 0.7) + 18 * dsin(5 * th + 2.1) + 10 * dsin(9 * th + 0.3);
}
function polarIC(x, z) {
  const dx = x - IC.x, dz = z - IC.z, r = dhypot(dx, dz), th = datan2(dz, dx);
  return { r, th, t: r / shoreR(th) };
}
export function islandT(x, z) { return polarIC(x, z).t; }
// 从岩峰往某个方向走到临湖城墙线（岸线的 0.955 倍）有多远：720 个方向先算好存起来，用的时候插值（城的缓坡从这里往里量）
const WALL_FROM_PEAK = (() => {
  const n = 720, out = new Float64Array(n + 1);
  for (let i = 0; i <= n; i++) {
    const phi = -Math.PI + (i / n) * 2 * Math.PI, c = dcos(phi), sn = dsin(phi);
    let lo = 0, hi = 2000;
    for (let k = 0; k < 32; k++) { const m = (lo + hi) / 2; if (islandT(PEAK.x + c * m, PEAK.z + sn * m) < 0.955) lo = m; else hi = m; }
    out[i] = (lo + hi) / 2;
  }
  return out;
})();
function wallFromPeak(phi) {
  const f = ((phi + Math.PI) / (2 * Math.PI)) * 720, i = Math.min(719, Math.max(0, Math.floor(f))), t = f - i;
  return WALL_FROM_PEAK[i] * (1 - t) + WALL_FROM_PEAK[i + 1] * t;
}

// 没有削平城堡平台之前的自然地形（export 给检查工具量城堡挖掉多少山）
export function rawH(x, z) {
  const { t } = polarIC(x, z);
  const base = 34 * dpow(Math.max(0, 1 - t), 1.15) + 5 * (1 - smoothstep(0.88, 1.0, t)) - 27 * smoothstep(1.0, 1.2, t);
  const dp = dhypot(x - PEAK.x, z - PEAK.z);
  // 山伸到湖边就变成陡崖：岸外把山压到 -40（不然山脚外面的湖底会被抬到 0，变成一片浅滩）
  const s = smoothstep(0.93, 1.12, t);
  // 照动画的山形，从岸边往山顶分三段（u＝离岩峰的距离，朝城那面不缩、背面缩成 0.6 倍＝更陡）：
  //   u 400→250 主街那段缓坡（约 12 度）；u 250→115 城区一层层往上叠（约 30 度）；u <115 城堡上面又尖又陡的岩峰（约 55 度）
  const a = datan2(z - PEAK.z, x - PEAK.x), side = 0.8 + 0.2 * dcos(a - 1.2);
  const u = dp / side;
  const sp = softPos;   // 圆滑的 max(0, v)
  const ribs = ridged(dcos(a) * 6 + 40 + dp * 0.004, dsin(a) * 6 + 40 - dp * 0.004, 7);   // 一条条往下的岩沟
  // 城那面的坡（主街缓坡 + 城区一层层往上叠）
  let m0 = u < 420 ? MOUNT.low * (1 - smoothstep(250, 400, u)) + MOUNT.mid * sp(250 - u, 25)
    + 30 * ribs * smoothstep(260, 60, u) + 10 * ridged(x * 0.02, z * 0.02, 5) * smoothstep(420, 200, u) : 0;
  // 城那半边（从岩峰量的角度 -0.15 ~ 2.99＝PHI0~PHI1，这里还不能用后面的常量）换成上面那片缓坡；扇形两头往里 0.3 弧度慢慢接回原来的地形
  //   （不往扇形外面伸：西岸那头一伸出去，远景天际线就高了 3.7 像素——skyline_check 抓到的）
  //   西边长树的山坡（岩壁脚 TIP.x-200 往西）也不换：那里不是城，换了远景左边那段缓坡会变
  //   贴着湖岸那一圈（岛半径的 0.84~0.92 倍往外）也照原来的地面（原来那一带本来就缓）：东头岸边缓坡起步比原来高 2~5 m，远景天际线差 3.6 像素
  const wTown = smoothstep(1.57, 1.57 - 0.3, Math.abs(angDiff(a, 1.42))) * smoothstep(TIP0X - 260, TIP0X - 180, x) * smoothstep(0.92, 0.84, t);
  if (wTown > 0) m0 += (townH(x, z) - m0) * wTown;
  // 大岩峰：东西走向的山脊（脊高照层主描的轮廓线），往北陡崖、往南城往上爬
  {
    const dx = x - TIP.x;
    const pz = ridgePZ(x, z);
    const hr = ridgeH(dx >= 0 ? ROCK.east : ROCK.west, Math.abs(dx));
    const kS = ROCK.sTop + (ROCK.sEnd - ROCK.sTop) * smoothstep(80, 260, Math.abs(dx));
    let rock = hr - (pz < 0 ? ROCK.n : kS) * Math.abs(pz);
    if (pz < 0) {
      // 北半边全是山（2026-12-19）：陡崖下面接一大片岩石山肩，一路斜到北岸、岸边陡崖进湖。
      //   q＝从山脊往北岸走了几成（用岛的半径比例 t 量）；山肩最高是山脊的 nSh 倍＝从南边看藏在山脊后面（蓝线轮廓不变）
      const tr = islandT(x, z - pz), q = Math.min(1, Math.max(0, (t - tr) / Math.max(0.05, 1 - tr)));
      // 直接取高的（不用 smax：平滑合并会在接缝鼓出几米，东头山脊很矮，从南边远景看得到——2026-12-19 天际线检查抓到的）
      rock = Math.max(rock, ROCK.nSh * Math.max(0, hr) * dpow(1 - q, ROCK.nShP));
      // 垫高的山肩：山脊上＝山脊高（接得上），往北爬到表上的高度，快到北岸才往下
      const S = ridgeH(dx >= 0 ? ROCK.shE : ROCK.shW, Math.abs(dx));
      if (S > 0) {
        const h0 = Math.max(0, hr);
        const v = q < ROCK.shC ? h0 + (S - h0) * smoothstep(0, ROCK.shC, q) : S * dpow(1 - (q - ROCK.shC) / (1 - ROCK.shC), ROCK.shP);
        rock = Math.max(rock, v);
      }
    }
    // 岩面上一条条往下的岩沟和棱（不是一层层的台阶）
    rock += 24 * ribs * smoothstep(0, 150, rock) + 10 * ridged(x * 0.03, z * 0.03, 19) * smoothstep(0, 60, rock);
    if (rock > 2) m0 = smax(m0, rock, 14);   // 只在真的有山的地方合进去（softplus 坑：别把低处垫高）
  }
  // 一层层的岩壁（台地 + 陡坎）：城堡以上全部做，城外的山坡 45 米以上也做；层高加了噪声，不会是一圈圈同心圆
  const inSector = a >= -0.15 && a <= 2.99;   // ＝PHI0~PHI1，城那半边（这里还不能用后面的常量，改的时候两处一起改）
  const wT = 0.35 * Math.max(smoothstep(115, 140, m0), inSector ? 0 : smoothstep(45, 75, m0));   // 只留一点点台坎（太重会像梯田，原作是整面岩壁）
  if (wT > 0) {
    const T = 15, nT = (fbm(x * 0.018, z * 0.018, 31) - 0.5) * 14, q = (m0 + nT) / T, fq = Math.floor(q);
    m0 += ((fq + smoothstep(0.45, 1, q - fq)) * T - nT - m0) * wT;
  }
  const m = m0 * (1 - s) - 40 * s;
  let h = base > 0 && m > 0 ? smax(base, m, 16) : Math.max(base, m);
  h += (fbm(x * 0.011, z * 0.011, 9) - 0.5) * 5;
  return h;
}

// 沿着「从岩峰往外」的一条射线，找地面高度刚好等于 e 的距离（等高线用）
function rayR(phi, e, guess = null) {
  const c = dcos(phi), s = dsin(phi);
  const f = (r) => rawH(PEAK.x + c * r, PEAK.z + s * r) - e;
  let lo, hi;
  if (guess != null) {
    lo = guess - 3; hi = guess + 3;
    for (let i = 0; i < 40 && f(lo) < 0; i++) lo -= 6;
    for (let i = 0; i < 40 && f(hi) >= 0; i++) hi += 6;
    if (f(lo) < 0 || f(hi) >= 0) return rayR(phi, e, null);
  } else {
    let r = 8;
    if (f(r) < 0) return null;
    while (r < 1000 && f(r) >= 0) r += 5;
    if (r >= 1000) return null;
    lo = r - 5; hi = r;
  }
  for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (f(mid) >= 0) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}
function rayPoint(phi, e) { const r = rayR(phi, e); return { x: PEAK.x + dcos(phi) * r, z: PEAK.z + dsin(phi) * r }; }

// 水门：长堤登岛的地方（岛的正南）
export const WG = (() => { const r = shoreR(Math.PI / 2) * 0.955; return { x: IC.x, z: IC.z + r }; })();
// 城的扇形范围（从岩峰量的角度）：东南到西南，正好朝着广场
// 城占岛的南半边：从岩峰看东北偏东（-0.15）一直到西北偏西（2.99），山脚以南全部盖（北半边是山）
export const PHI0 = -0.15, PHI1 = 2.99;
export const PHI_A = datan2(WG.z - PEAK.z, WG.x - PEAK.x);   // 主街方向
// 城堡：主街尽头、半山腰
export const CASTLE_R = 46, CASTLE_RP = 128.7;   // CASTLE_RP＝城堡中心离岩峰多远（以前平台 112 m 时算出来的位置，2026-12-19 起写死、不跟高度跑）
const CASTLE_XZ = { x: PEAK.x + dcos(PHI_A) * CASTLE_RP, z: PEAK.z + dsin(PHI_A) * CASTLE_RP };
export const CG = { x: CASTLE_XZ.x + dcos(PHI_A) * CASTLE_R, z: CASTLE_XZ.z + dsin(PHI_A) * CASTLE_R };   // 城堡大门
export const CASTLE_Y = Math.round(rawH(CG.x, CG.z) + 2);
// 城堡分两层（2026-12-19）：
//   以前半径 46 m 的圆平台整个削到 77 m：城堡中心天然地面 105 m、最后面 170 m → 挖出一个将近 100 m 深的大圆坑（从上面看是白色大圆盘）
//   现在照原作夜景（一整排宽宫殿背靠着山）：下层前庭 CASTLE_Y（大门后面本来就比较平那块，几乎不用挖）；
//   上层宫殿 CASTLE_Y1（往岩峰那边，前面一道约 30 m 高的石砌基座墙，背面贴着岩壁）。天阶照旧接到大门 CG（77 m、约 17 度）
//   f＝沿主街方向（正＝往城门）、s＝横向；两层都是圆角长方形（f0~f1、横向 ±s、圆角 rc）
export const CASTLE_Y1 = 106;
// 2026-12-20 地盘加宽：前庭横向 ±62 → ±85（圆角 16）、上层 ±46 → ±70（圆角 12）；
//   前后（f）不动：上层再往岩峰那边深 10 m 就要多挖 5 万立方米的山
//   2026-12-23 修道院照真平面图重做（abbeyparts.js）：前面多一层挡土墙平台（front，正中间大门那段留空），后面跟岩峰之间一条窄山沟（up 往后加深）
export const CASTLE_FP = { low: { f0: 12, f1: 52, s: 85, rc: 16 }, up: { f0: -62, f1: 12, s: 84, rc: 12 }, front: { f0: 40, f1: 60, s0: 14, s: 85, rc: 3 } };
// 拿掉旁边的房子、街、树还是照上一版的地盘（新地盘多出来的地方本来就没有房子和街，已量过）
export const ABBEY_WEST_CLEAR = true;   // 西边紧贴修道院外墙的三栋房子拿掉了 → 外围城墙走完整的一圈（abbeybase.js 的 CHN 看这个）
export const CASTLE_FP_CLR = { low: { f0: 12, f1: 52, s: 85, rc: 16 }, up: { f0: -16, f1: 12, s: 70, rc: 12 } };
// 修道院：真实的米 × K；Y＝教堂地面在游戏里多高；方塔（真实座标 e＝2）正对主街那条线
export const ABBEY = { K: 1.3, Y: 143, e0: 2, z0: 0 };
// 修道院外墙一圈（真实的米 [东, 南]，照 abbeyparts.js 的墙脚）
export const AB_OUT = [[-61, -9], [-52.5, -21], [-29.5, -21], [-29.5, -28], [-21.5, -29], [-22, -49], [-13, -48], [13, -42], [51.5, -36], [52, -21], [52, -15], [59.5, -9], [59, 4], [51, 17.5], [48, 21], [42, 21], [33, 31], [17, 37.5], [-4, 36.8], [-15.5, 35.5], [-29.5, 25.5], [-42, 20.5], [-43, 31], [-59.5, 24], [-66, 9]];
// 排房子、排街、种树用的旧地盘：乱数按顺序抽，地盘一变、房子放不下的次数跟着变，全城一半房子会整串换位置（试算 820 栋）；
//   所以照旧地盘（连地形也照旧）排完，最后再把新地盘外 10 m 内的房子、街、树拿掉（城堡两旁约 24 栋），别处一栋都不动
export const CASTLE_FP_LAY = { low: { f0: 12, f1: 52, s: 62, rc: 14 }, up: { f0: -16, f1: 12, s: 46, rc: 10 } };
export const CASTLE = { x: CASTLE_XZ.x, z: CASTLE_XZ.z, r: CASTLE_R, y: CASTLE_Y, y1: CASTLE_Y1 };
const CAX = dcos(PHI_A), CAZ = dsin(PHI_A);
export function castleLocal(x, z) { const dx = x - CASTLE.x, dz = z - CASTLE.z; return [dx * CAX + dz * CAZ, -dx * CAZ + dz * CAX]; }
function rrDist(f, s, B) {   // 离圆角长方形的边多远（里面是负的）
  const cf = (B.f0 + B.f1) / 2, hf = (B.f1 - B.f0) / 2 - B.rc, hs = B.s - B.rc;
  const qf = Math.abs(f - cf) - hf, qs = Math.abs(s) - hs;
  return dhypot(Math.max(qf, 0), Math.max(qs, 0)) + Math.min(Math.max(qf, qs), 0) - B.rc;
}
function fpDist(x, z, FP) {
  const [f, s] = castleLocal(x, z); let d = Math.min(rrDist(f, s, FP.low), rrDist(f, s, FP.up));
  if (FP.front) { const F = FP.front, m = (F.s0 + F.s) / 2; d = Math.min(d, rrDist(f, Math.abs(s) - m, { f0: F.f0, f1: F.f1, s: F.s - m, rc: F.rc })); }
  return d;
}
// 离修道院外墙多远（游戏的米；里面是负的）。城堡座标的 s 往西是正的，所以东＝−s
export function abbeyDist(x, z) { const [f, s] = castleLocal(x, z); return abbeyDistFS(f, s); }
const AB_X = Float64Array.from(AB_OUT, (p) => p[0]), AB_Y = Float64Array.from(AB_OUT, (p) => p[1]);
export function abbeyDistFS(f, s) {   // 载入时要叫几百万次：用平的数字阵列（2026-12-23）
  const e = -s / ABBEY.K + ABBEY.e0, v = (f - ABBEY.z0) / ABBEY.K, n = AB_X.length; let d2 = 1e18, inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = AB_X[j], ay = AB_Y[j], by = AB_Y[i], ux = AB_X[i] - ax, uy = by - ay; let t = ((e - ax) * ux + (v - ay) * uy) / (ux * ux + uy * uy); t = t > 0 ? (t < 1 ? t : 1) : 0;
    const qx = e - ax - ux * t, qy = v - ay - uy * t, q = qx * qx + qy * qy; if (q < d2) d2 = q;
    if (ay > v !== by > v && e < (ux * (v - ay)) / uy + ax) inside = !inside;
  }
  return (inside ? -1 : 1) * Math.sqrt(d2) * ABBEY.K;
}
// 岩峰南坡改形状（只有看到的、走的地形；排房子照旧用原来的）：100 米以下不动、山脊不动，中间「下面缓、越往上越陡」＝尖峰的样子。
//   2026-12-23；以前层主也说过「岩峰应该是慢慢往上的」。离城堡 120 米以内全改，240 米以外不改
function hornH(x, z, h) {
  if (h <= 106) return h;
  const [, s] = castleLocal(x, z), w = smoothstep(240, 120, Math.abs(s)); if (w <= 0) return h;
  const pz = ridgePZ(x, z); if (pz <= 0) return h;
  const dx = x - TIP.x, hr = ridgeH(dx >= 0 ? ROCK.east : ROCK.west, Math.abs(dx)); if (hr <= 130 || h >= hr) return h;
  const t = (h - 106) / (hr - 106), k = 0.3 * t + 0.7 * dpow(t, 2.6);
  return h + (106 + (hr - 106) * k - h) * w * smoothstep(0, 14, pz);
}
// 修道院脚下的地：墙里面压低（看不到）；外面从墙脚一圈往下斜（东、西、南＝石坡），后面一条窄山沟、再往上接岩峰的岩壁
export function abbeyGround(x, z, h) {
  const [f, s] = castleLocal(x, z); if (f < -140 || f > 90 || Math.abs(s) > 150) return h;
  const d = abbeyDistFS(f, s), foot = 107 - 9 * smoothstep(20, 80, s) * smoothstep(-40, 10, f);   // 西边（s 正）本来就低一点
  if (d <= 0) return Math.min(h, foot - 3);
  const cut = 116 + Math.max(0, d - 5) * 2.3 + Math.max(0, d - 16) * 1.4;                          // 后面：平 5 米，再往上 66~75 度
  let r = h; if (r > cut - 12) { const k = Math.min(1, Math.max(0, 0.5 + (0.5 * (r - cut)) / 12)); r = r + (cut - r) * k - 12 * k * (1 - k); }
  const g = smoothstep(44, 34, f) * smoothstep(72, 52, s), up = foot - Math.max(0, d - 1.5) * 1.25;                         // 两边、后面：岩石坡往下；前面（f 大）不垫，那里是挡土墙平台（abbeybase.js）
  return r + Math.max(0, up - r) * g;
}
export function castleDist(x, z) { return fpDist(x, z, CASTLE_FP); }
// [沿主街 f, 离前庭边多远, 离上层边多远]（里面是负的）——map.js 画地面网格用
export function castleParts(x, z) { const [f, s] = castleLocal(x, z); return [f, rrDist(f, s, CASTLE_FP.low), rrDist(f, s, CASTLE_FP.up)]; }
const CITY_TOP = 104;                         // 民房最高盖到这个高度
// 主街：水门往上 300 米是一道城门（动画夜景里街尽头那道亮着的拱门），再往上是又陡又宽的天阶接到城堡
// 宽度：拿动画夜景里的人当尺子量是路面约 10 米，但层主看了觉得太窄（2026-12-19「主街太窄了」）→ 16 米（楼到楼约 18 米）
// 长度：2026-12-19：150 → 300 m。沿线天然地面 0~300 m 只从 4.5 升到约 31 m（缓），再往上才陡；天阶剩约 116 m
export const AV_W = 16, AV_LEN = 300;
export const UG = { x: WG.x - dcos(PHI_A) * AV_LEN, z: WG.z - dsin(PHI_A) * AV_LEN };
export const E_GATE = rawH(UG.x, UG.z);

// 最终地形：城堡平台削平、水门前留一块平地
// 2026-12-21 路面挖平（terrace.js）：挂一个钩子，路附近的地面照路面修（削土、垫平）。没挂就是原来的地形；
//   buildLayout 排房子、排街用它自己的那份（heightFP + 旧地盘），不会被钩子影响
let TERRACE = null;
export function setTerrace(fn) { TERRACE = fn; }
export function islandH0(x, z) { return heightFP(x, z, CASTLE_FP, true); }   // 没修过路的天然地形
export function islandH(x, z) { const h = heightFP(x, z, CASTLE_FP, true); return TERRACE ? TERRACE(x, z, h) : h; }
// FP＝哪个地盘；wall＝新做法（2026-12-20 起）：平台外面只在天然地面比平台高（要削）的地方接坡，
//   比平台低的地方不垫土，石砌基座墙直接从天然地面立起来（以前外面一圈都往平台高度垫：基座墙下半截被土坡埋住，像挖出来的台地）
//   buildLayout 排房子时用旧地盘、旧做法（wall＝false），跟以前一模一样
function heightFP(x, z, FP, wall) {
  let h = rawH(x, z);
  if (wall) h = hornH(x, z, h);
  // 城堡两层平台：圆角长方形外面 10 m（上层 8 m）接回天然地面；上层优先。上层贴着前庭那边只接 1.5 m（那里是基座墙）
  {
    const [f, s] = castleLocal(x, z), dl = rrDist(f, s, FP.low), du = rrDist(f, s, FP.up);
    if (wall) {   // 2026-12-23 新修道院：正中间大门前后照旧整平到 77 米，其他照 abbeyGround
      const g = smoothstep(16, 11, Math.abs(s)) * smoothstep(38, 43, f) * smoothstep(62, 54, f);
      h = abbeyGround(x, z, h); if (g > 0) h += (CASTLE_Y - h) * g;
    } else {
      if (dl < 10) h += (CASTLE_Y - h) * smoothstep(10, 0, dl);
      const mu = dl <= 0 ? 1.5 : 8;
      if (du < mu) h += (CASTLE_Y1 - h) * smoothstep(mu, 0, du);
    }
  }
  // 主街那段（水门 → 城门）修成一条平顺的坡；城门前留一块平地
  const ux = UG.x - WG.x, uz = UG.z - WG.z, tt = ((x - WG.x) * ux + (z - WG.z) * uz) / (ux * ux + uz * uz);
  if (tt > -0.1 && tt < 1.1) {
    const dperp = dhypot(x - (WG.x + ux * tt), z - (WG.z + uz * tt)), tc = Math.min(1, Math.max(0, tt));
    // 两旁地面也照路面：离中线 32 m 内（前后两排房子都在里面）整片照路面，32~48 m 再接回天然地面
    //   （2026-12-20：以前 9~20 m 就接回去，第一排房子坐在路边土坡上、朝街多露一两层；原作房子直接贴着街）
    const w = smoothstep(AV_W / 2 + 40, AV_W / 2 + 24, dperp) * smoothstep(-0.1, 0, tt) * smoothstep(1.1, 1.0, tt);
    // 坡从水门前平地边（18 m）开始、到城门广场边（离城门 14 m）爬完（2026-12-19：以前从水门正中算，平地边那一段 14.5 度）
    const ta = Math.min(1, Math.max(0, (tc * AV_LEN - 18) / (AV_LEN - 32)));
    if (w > 0) h += (4.5 + (E_GATE - 4.5) * ta - h) * w;
  }
  // 天阶（城门 → 城堡大门）也修成一条平顺的坡：以前照天然地形，最后 40 m 有 54 度（2026-12-19）
  {
    const S0 = { x: UG.x - dcos(PHI_A) * 14, z: UG.z - dsin(PHI_A) * 14 };   // 城门广场（半径 14 m 整片平）的边
    const vx = CG.x - S0.x, vz = CG.z - S0.z, t2 = ((x - S0.x) * vx + (z - S0.z) * vz) / (vx * vx + vz * vz);
    if (t2 > -0.1 && t2 < 1.1) {
      const dq = dhypot(x - (S0.x + vx * t2), z - (S0.z + vz * t2)), tc = Math.min(1, Math.max(0, t2));
      const w = smoothstep(5 + 10, 5 + 1, dq) * smoothstep(-0.1, 0, t2) * smoothstep(1.1, 1.0, t2);
      if (w > 0) h += (E_GATE + (CASTLE_Y - E_GATE) * tc - h) * w;
    }
  }
  const dg = dhypot(x - UG.x, z - UG.z);
  if (dg < 30) h += (E_GATE - h) * smoothstep(30, 14, dg);
  const dw = dhypot(x - WG.x, z - WG.z);
  if (dw < 34) h += (4.5 - h) * smoothstep(34, 18, dw);
  return h;
}

// ---------- 转移门广场（西边湖上）和等船码头 ----------
// 广场：在主岛正西、快到整层边缘；大拱门在广场东边，朝着岛
export const PLAZA = { x: -2166.6, z: -720, r: 56.6, y: 3, face: 0 };   // face＝大拱门朝向（0＝朝东 +x）。2026-12-25：面积 2 倍（半径 40 → 56.6）；大门和码头留在原地，圆心往西挪
// 码头：从大拱门往东伸出去一段，左手边（北侧）4 盏等船灯；不连主岛
export const PIER = { x0: PLAZA.x + PLAZA.r - 2, len: 50, z: PLAZA.z, w: 20, y: 2.6 };

// ---------- 其他岛 ----------
// 原作：整层几乎全是湖，只有少数小岛，全是山；最大的两座＝赛尔姆堡、迷宫区。
// 夕暮沙滩、岩拱的地点概念从哪里来写在 floors/floor-061/rumors/；针叶岛是层主自己的点子（湖中针叶林小岛木屋）。
export const ISLETS = [
  { id: 'labyrinth', v: 'low', name: '迷宮區', x: 1820, z: -560, R: 537.4, H: 120, seed: 13, kind: 'rock' },   // v＝迷宫区的标签。2026-12-25：面积 2 倍（R 380 × √2）；往城那边挪 230 m，不然伸出这一层的边
  { id: 'beach', name: '夕暮沙灘', x: -1700, z: -150, R: 170, H: 12, seed: 15, kind: 'sand' },
  { id: 'conifer', name: '針葉島', x: 900, z: -240, R: 142, H: 85, seed: 14, kind: 'forest' },   // 2026-12-27 整座重做：形状在 conplan.js（R、H 只给别处认大小用）
  { id: 'rock-a', x: -1150, z: -1350, R: 70, H: 38, seed: 21, kind: 'rock' },   // 别挡在广场看岛、看柱子那条线上
  { id: 'rock-b', x: 900, z: -1700, R: 85, H: 49, seed: 22, kind: 'rock' },
  { id: 'rock-c', x: -1400, z: -1500, R: 60, H: 49, seed: 23, kind: 'rock' },
  { id: 'rock-d', x: 1450, z: -1550, R: 65, H: 37, seed: 24, kind: 'rock' },
  { id: 'rock-e', x: 650, z: 450, R: 40, H: 19, seed: 25, kind: 'rock' },
  { id: 'rock-f', x: -750, z: 620, R: 50, H: 21, seed: 26, kind: 'rock' },
  { id: 'rock-g', x: -250, z: -2400, R: 75, H: 52, seed: 27, kind: 'rock' },
  { id: 'rock-h', x: 1650, z: 150, R: 55, H: 33, seed: 28, kind: 'rock' },
];
export const PILLAR = { x: 1919, z: -560 };   // 迷宫柱（顶到天花板）；在主岛正东：从广场朝东看在岛后面、岩峰右边一点，柱脚被城挡住（照原作）
// 夕暮沙滩的天然岩拱（2026-12-24 搬到南岸、横跨沙滩）：站在沙滩上往东看，岩拱在左、洞底下是走得过去的沙地，右边是海、城和夕阳；从洞里正好看得到城
//   本地座标：u＝往海那边（负的＝往沙丘里）、v＝往西边沙滩上看过来的人
export const ARCH = { x: -1662, z: 2, yaw: 0.9599, span: 22, h: 14 };
const ARC = dcos(ARCH.yaw), ARS = dsin(ARCH.yaw);
export const archLocal = (x, z) => [(x - ARCH.x) * ARC + (z - ARCH.z) * ARS, -(x - ARCH.x) * ARS + (z - ARCH.z) * ARC];
export const archWorld = (u, v) => [ARCH.x + u * ARC - v * ARS, ARCH.z + u * ARS + v * ARC];
export const archRock = (x, z, m = 0) => { const [u, v] = archLocal(x, z); return (u > -82 - m && u < 34 + m && Math.abs(v) < 21 + m) || (Math.abs(u) < 15 && Math.abs(v) < 46); };   // 岩拱占的地方（加上洞底下那条沙路）：树不要长在这里
// 洞底下的沙滩：平平地往海里斜下去（原来太陡，走起来一脚高一脚低）
function archSand(x, z, h) {
  const [u, v] = archLocal(x, z); if (u < -36 || u > 44 || Math.abs(v) > 64) return h;
  const w = (1 - smoothstep(18, 44, dhypot(u * 0.95, v * 0.68))) * smoothstep(-35, -17, u); if (w <= 0) return h; return h + (2.7 - 0.13 * u - h) * w;
}

export function isletShoreR(isl, theta) {
  return isl.R * (1 + 0.13 * dsin(3 * theta + isl.seed) + 0.07 * dsin(5 * theta + isl.seed * 2.3));
}
// 沙滩岛的沙丘（2026-12-24）：风从西南来，一道道弯弯的丘，迎风面缓、背风面陡，约 34 米一道；岸边、岩拱脚下平掉
function sandDune(x, z, t) {
  const m = (1 - smoothstep(0.62, 0.86, t)) * smoothstep(26, 52, dhypot(x - ARCH.x, z - ARCH.z)); if (m <= 0) return 0;
  const w = noise2(x * 0.013, z * 0.013, 171), v = noise2(x * 0.034, z * 0.034, 172), ph = (x * 0.6 + z * 0.8) / 34 + 2.6 * w + 0.7 * v, f = ph - Math.floor(ph), u = Math.min(1, f / 0.7), q = Math.max(0, (f - 0.7) / 0.3);
  return m * ((u * u * (3 - 2 * u) * (1 - q * q * (3 - 2 * q)) - 0.4) * (0.9 + 1.9 * noise2(x * 0.021, z * 0.021, 173)) + (noise2(x * 0.09, z * 0.09, 174) - 0.5) * 0.5);
}
const CON0 = { id: 'conifer', x: 900, z: -240, R: 110, H: 55, seed: 14, kind: 'forest', old: 1 };   // 重做以前的針葉島：只用来让别的岛的树、帆船照旧抽到同样的乱数
export function isletH(isl, x, z, plain = false) { if (isl.id === 'conifer' && !isl.old) return coniH(x, z);   // 針葉島：照 conplan.js
  if (RK[isl.id] && !isl.old) return rockH(isl.id, x, z);   // 无名小岛：照 rockplan.js
  if (isl.v === 'low') return labH(x, z);   // 迷宮島：照 labplan.js（没有 v 的那份旧岛只给帆船抽位置用）
    // plain＝不加沙丘（种树的时候用：树的位置跟以前一样）
  const dx = x - isl.x, dz = z - isl.z;
  const t = dhypot(dx, dz) / isletShoreR(isl, datan2(dz, dx));
  if (isl.kind === 'sand') {   // 低低的沙洲
    return archSand(x, z, isl.H * dpow(Math.max(0, 1 - t), 0.7) + 2.5 * (1 - smoothstep(0.8, 1, t)) - (plain ? 22 * smoothstep(1, 1.3, t) : 2.6 * smoothstep(1, 1.1, t) + 19.4 * smoothstep(1.06, 1.34, t)) + (fbm(x * 0.03, z * 0.03, isl.seed) - 0.5) * 3 * (1 - smoothstep(0.85, 1.05, t)) + (plain ? 0 : sandDune(x, z, t)));
  }
  const p = isl.kind === 'rock' ? 1.4 : 2.2;
  let h = isl.H * dpow(Math.max(0, 1 - t), p) + 3 * (1 - smoothstep(0.85, 1, t)) - 22 * smoothstep(1, 1.25, t);
  h += (ridged(x * 0.03, z * 0.03, isl.seed) - 0.4) * (isl.kind === 'rock' ? 14 : 7) * (1 - smoothstep(0.85, 1.1, t));
  // 迷宫柱脚下垫一圈平台（比柱脚宽 40 m），外圈岩石斜坡（每走 1 m 降 0.9 m）接回原来的地形：
  //   柱脚的喇叭口张到柱身的 2 倍多，小岛的地往外是斜的，不垫的话喇叭口的边是悬空的
  if (isl.foot) {   // isl.foot＝迷宫柱脚下的平台（下面算完柱子尺寸才填；填之前是原来的地形）
    const e = dhypot(x - isl.foot.x, z - isl.foot.z) - isl.foot.rb;
    if (e <= 0) h = isl.foot.top;   // 平台以内整片削平 / 垫平（2026-12-19：小岛山顶就在柱脚旁边，以前只垫不削，门楼和整队平台被土包围着）
    else {
      const nz = (ridged(x * 0.04, z * 0.04, 61) - 0.4) * 10 * smoothstep(0, 25, e);
      h = Math.min(Math.max(h, isl.foot.top - 0.9 * e + nz), isl.foot.top + 0.9 * e + Math.abs(nz));   // 低的垫斜坡、高的削斜坡
    }
  }
  return h;
}
// 迷宫柱的样子（2026-12-19 层主发设定稿线稿「注意迷宫区的形状」）：
//   一根上下几乎一样粗的直柱子，高约是直径的 4 倍（设定稿量的：宽 82 px、高 323 px），顶端直接接天花板，没有斜石块；
//   柱脚左右对称、像喇叭口一样张开（层主描红线「是左右对称的」，左边只是被岛和城挡住了）：
//   从离地约 42% 高开始张，越往下张得越快，到地面半径是柱身的 2.1 倍；最顶上 25% 慢慢粗 5%（接天花板）
//   半径本来是柱高的 1/8、柱脚张到 2.1 倍（喇叭口）；2026-12-25 → 直径 320 m、只有最底下一小段张开 5%（墙脚约 80 度）
//   rf＝柱脚多宽：门楼、平台、小岛的平地都照它摆
export const labIslet = (v = 'low') => ISLETS.find((i) => i.id === 'labyrinth' && i.v === v);
function pillarShape(v) {
  const { x, z } = PILLAR, yb = 92.45090889350863 - 12 /* 塔脚的地多高＝labplan.js 的 TW.G；直接写数字，两支程式才不用互相等 */, H = CEILING - yb, r = 160;   // yb＝柱底（埋进地里 12 m）
  return { v, x, z, ceil: CEILING, yb, H, r, ground: yb + 12, flareK: 0.05, flareF: 0.22, flareP: 1.7, rf: r * 1.05 };
}
export const PILLARS = { low: pillarShape('low') };
export const PILLAR_SHAPE = PILLARS.low, footR = (P) => P.rf;
// 迷宫柱在高度 y 的半径（左右对称；theta 留着不用，方便以后改）；P＝柱子的尺寸
export function pillarR(y, theta = 0, P = PILLAR_SHAPE) {
  const f = Math.min(1, Math.max(0, (y - P.ground) / (P.ceil - P.ground)));   // 离地高度占柱高的比例
  return P.r * (1 + P.flareK * dpow(Math.max(0, 1 - f / P.flareF), P.flareP) + 0.05 * smoothstep(0.75, 1, f));
}
{ const P = PILLAR_SHAPE; labIslet().foot = { x: P.x, z: P.z, top: P.ground, rb: footR(P) + 40 }; }

// 任意一点的地面高度（主岛和各小岛取最高）
export function groundH(x, z) {
  let h = islandH(x, z);
  for (const isl of ISLETS) if (Math.abs(x - isl.x) < isl.R * 1.5 && Math.abs(z - isl.z) < isl.R * 1.5) h = Math.max(h, isletH(isl, x, z));
  return h;
}

// ---------- 地区（地图上的标签、底栏顺序） ----------
export const ASUNA_T = rayPoint(0.9, 55);    // 亚丝娜的家：东南边的缓坡上（2026-12-19 以前在 0.72 方向 60 m，城改缓以后那里是岩坡），窗外看得到邻居屋顶、城和湖
const LAKESIDE = rayPoint(0.5, 8);
export const DISTRICTS = [
  { id: 'plaza', no: '01', name: '轉移門廣場', x: PLAZA.x, z: PLAZA.z },
  { id: 'pier', no: '02', name: '等船碼頭', x: PIER.x0 + PIER.len / 2, z: PIER.z },
  { id: 'water-gate', no: '03', name: '水門', x: WG.x, z: WG.z },
  { id: 'lakeside', no: '04', name: '湖濱街', x: LAKESIDE.x, z: LAKESIDE.z },
  { id: 'avenue', no: '05', name: '主街', x: (WG.x + UG.x) / 2, z: (WG.z + UG.z) / 2 },
  { id: 'gate', no: '06', name: '城門・天階', x: UG.x, z: UG.z },
  { id: 'castle', no: '07', name: '城堡・尖塔群', x: CASTLE.x, z: CASTLE.z },
  { id: 'asuna', no: '08', name: '亞絲娜的家', x: ASUNA_T.x, z: ASUNA_T.z },
  { id: 'peak', no: '09', name: '岩峰', x: PEAK.x, z: PEAK.z },
  { id: 'labyrinth', no: '10', name: '迷宮區', x: PILLAR.x, z: PILLAR.z },
  { id: 'beach', no: '11', name: '夕暮沙灘・岩拱', x: ARCH.x, z: ARCH.z },
  { id: 'conifer', no: '12', name: '針葉島', x: 900, z: -240 },
];

// ---------- 道路小工具 ----------
function lineBetween(a, b, step = 3) {
  const n = Math.max(2, Math.ceil(dhypot(b[0] - a[0], b[1] - a[1]) / step));
  const out = [];
  for (let k = 0; k <= n; k++) out.push([a[0] + (b[0] - a[0]) * (k / n), a[1] + (b[1] - a[1]) * (k / n)]);
  return out;
}
// 一条等高线（只取城的扇形里那一段）；碰到湖边、城堡平台就断开
const CONTOURS = [8, 15, 23, 32, 42, 53, 65, 78, 91];   // 2026-12-19 城改缓坡后重排（以前 7/13/21/31/43/57/73/91）
function contourSegments(e) {
  const segs = [];
  let cur = [], prev = null;
  for (let phi = PHI0; phi <= PHI1 + 1e-9; phi += 0.006) {
    const r = rayR(phi, e, prev);
    if (r == null) { if (cur.length > 2) segs.push(cur); cur = []; prev = null; continue; }
    prev = r;
    const x = PEAK.x + dcos(phi) * r, z = PEAK.z + dsin(phi) * r;
    const bad = islandT(x, z) > 0.935 || fpDist(x, z, CASTLE_FP_LAY) < 10 || westSlope(x, z);   // 旧地盘（见 CASTLE_FP_LAY）
    if (bad) { if (cur.length > 2) segs.push(cur); cur = []; continue; }
    cur.push([x, z, phi]);
  }
  if (cur.length > 2) segs.push(cur);
  return segs;
}

// ---------- 占地格子（1 米一格，防止房子、路、城堡互相压到） ----------
const GRID = 1;
const GX0 = -700, GZ0 = -1150, GW = 1400, GH = 840;   // 覆盖 x -700..700、z -1150..-310
function cell(x, z) {
  const i = Math.floor((x - GX0) / GRID), j = Math.floor((z - GZ0) / GRID);
  if (i < 0 || j < 0 || i >= GW || j >= GH) return -1;
  return j * GW + i;
}
// 城堡两层平台（外面再留 pad 米）的格子标成 v：不盖房子、不种树
function markCastle(grid, pad, v, FP) {
  const r = 120, x = CASTLE.x, z = CASTLE.z;
  const i0 = Math.max(0, Math.floor((x - r - GX0) / GRID)), i1 = Math.min(GW - 1, Math.floor((x + r - GX0) / GRID));
  const j0 = Math.max(0, Math.floor((z - r - GZ0) / GRID)), j1 = Math.min(GH - 1, Math.floor((z + r - GZ0) / GRID));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (fpDist(GX0 + (i + 0.5) * GRID, GZ0 + (j + 0.5) * GRID, FP) > pad) continue;
    const c = j * GW + i; grid[c] = Math.max(grid[c], v);
  }
}
function markDisc(grid, x, z, r, v = 1) {
  const i0 = Math.max(0, Math.floor((x - r - GX0) / GRID)), i1 = Math.min(GW - 1, Math.floor((x + r - GX0) / GRID));
  const j0 = Math.max(0, Math.floor((z - r - GZ0) / GRID)), j1 = Math.min(GH - 1, Math.floor((z + r - GZ0) / GRID));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const cx = GX0 + (i + 0.5) * GRID - x, cz = GZ0 + (j + 0.5) * GRID - z;
    if (cx * cx + cz * cz > r * r) continue;
    const c = j * GW + i; grid[c] = Math.max(grid[c], v);
  }
}
function markPolyline(grid, pts, half, v = 1) {
  for (let k = 0; k < pts.length - 1; k++) {
    const [x0, z0] = pts[k], [x1, z1] = pts[k + 1];
    const n = Math.max(1, Math.ceil(dhypot(x1 - x0, z1 - z0) / 0.8));
    for (let s = 0; s <= n; s++) markDisc(grid, x0 + (x1 - x0) * (s / n), z0 + (z1 - z0) * (s / n), half, v);
  }
}
// 矩形里的格子是不是都空（连排房：沿街方向两头各缩 1.1 米，才能一栋贴一栋）
function rectFree(grid, cx, cz, yaw, w, d) {
  const c = dcos(yaw), s = dsin(yaw);
  for (let a = -w / 2; a <= w / 2 + 1e-6; a += 0.7) for (let b = -d / 2; b <= d / 2 + 1e-6; b += 0.7) {
    const k = cell(cx + a * c - b * s, cz + a * s + b * c);
    if (k < 0 || grid[k]) return false;
  }
  return true;
}
function rectMark(grid, cx, cz, yaw, w, d) {
  const c = dcos(yaw), s = dsin(yaw);
  for (let a = -w / 2; a <= w / 2 + 1e-6; a += 0.5) for (let b = -d / 2; b <= d / 2 + 1e-6; b += 0.5) {
    const k = cell(cx + a * c - b * s, cz + a * s + b * c);
    if (k >= 0) grid[k] = 2;
  }
}
const phiOf = (x, z) => datan2(z - PEAK.z, x - PEAK.x);
// 西边那段缓坡（岩壁脚往西）30 m 以上不算城里：原作那里是暗绿色长树的山坡，城从岩壁脚往东才开始
const WEST_SLOPE_X = TIP0X - 200, WEST_SLOPE_H = 30;
// 交界线左右弯（±35 m 的噪声），高度门槛也带一点噪声，不然从上面看是一条直线、一圈等高线
export const westSlope = (x, z) => {
  const bx = WEST_SLOPE_X + 70 * (fbm(z * 0.012, 5.5, 47, 3) - 0.5);
  if (x >= bx + 20 || ridgePZ(x, z) < -20) return false;   // 只管山脊南边（北边是山，2026-12-19）
  const h = rawH(x, z), k = smoothstep(bx + 20, bx - 20, x);   // 交界附近慢慢过渡：越往西门槛越低
  return h > WEST_SLOPE_H + 40 * (1 - k) + 10 * (fbm(x * 0.02, z * 0.02, 53, 2) - 0.5);
};
// 东北角山坡（亚丝娜家再往上、离湖面 55~104 m 那片岩坡，一半的地面超过 31 度）：0~1，1＝里面。
//   从岩峰看东边（角度 < 1.15，1.15~1.3 慢慢收）、天然地面 58~64 m 慢慢进来（亚丝娜家在 55 m 左右，要在外面：
//   里面只盖小的、浅的型，第一版从 50 m 开始，亚丝娜家挑不到够大的房子、被挤到 40 m 外）。
//   这里的民房可以盖在约 40 度的坡上（平常 31 度），房子下面垫石砌平台（h.plinth＝朝山下那面平台多高；石墙等 map.js 画）。slope_check ③ 也照这个范围放宽
export function cliffZone(x, z) { return smoothstep(1.3, 1.15, phiOf(x, z)) * smoothstep(58, 64, rawH(x, z)); }
// 山脊北边不盖房子（北半边是山，2026-12-19）
export function inCity(x, z) { const p = phiOf(x, z); return p >= PHI0 && p <= PHI1 && islandT(x, z) < 0.93 && rawH(x, z) < CITY_TOP && !westSlope(x, z) && ridgePZ(x, z) > -15; }

// 城里几块小公园（原作：城里到处有绿树）
const PARKS = [rayPoint(0.45, 28), rayPoint(1.85, 36), rayPoint(1.1, 66), rayPoint(0.85, 18), rayPoint(2.3, 30)].map((p, i) => ({ ...p, r: [22, 20, 18, 16, 18][i] }));

// 房子的「型」（2026-12-20）：10 种，每栋随机抽一种（p＝占几成）。
//   这里先定大小、层数、屋顶（flat＝平顶露台、hip＝尖顶），写进 h.type；外观（窗、阳台、塔、拱廊……）之后 map.js 照 h.type 画
//   （先定排法，样子之后做）
export const HOUSE_TYPES = [
  { name: '窄高连排屋', w: [5, 6.5], d: [8, 10], fl: [3, 4], roof: 'hip', p: 0.15 },
  { name: '宽矮民房', w: [10, 13], d: [7, 9], fl: [2, 2], roof: 'hip', p: 0.12 },
  { name: '方塔屋', w: [5, 6], d: [5, 6], fl: [4, 5], roof: 'hip', p: 0.05 },
  { name: '平顶露台屋', w: [6, 9], d: [6, 8], fl: [1, 2], roof: 'flat', p: 0.14 },
  { name: '长屋', w: [12, 16], d: [6, 7], fl: [2, 3], roof: 'hip', p: 0.08 },
  { name: 'L 形屋', w: [9, 11], d: [9, 11], fl: [2, 3], roof: 'hip', p: 0.08 },
  { name: '小屋', w: [5, 6], d: [5, 6], fl: [1, 2], roof: 'hip', p: 0.12 },
  { name: '大宅', w: [12, 14], d: [10, 12], fl: [3, 4], roof: 'hip', p: 0.05 },
  { name: '店屋', w: [7, 9], d: [9, 11], fl: [3, 3], roof: 'hip', p: 0.11 },
  { name: '双拼屋', w: [11, 13], d: [8, 9], fl: [3, 3], roof: 'hip', p: 0.10 },
];
// 主街第一排用的型（原作主街夜景是三四层、窗户很多的连排楼）：只用 9 m 以上宽的 L 形屋、大宅、双拼屋——map.js 一面墙（宽 − 1）÷ 2.7 取整个开间，
//   6.4 m 以下每层只有 1 扇窗、店屋（7~9 m）2 扇。2026-12-20 第一版有三成多是窄的，夜里主街亮窗少了一半（night_check 亮窗占比 2.2% → 1.2%）；
//   拿掉窄高连排屋、方塔屋以后还有店屋，靠水门 120 m 朝街的窗 145 扇（改前 165 扇）
const AVE_TYPES = [5, 7, 9];
// 东北角山坡「贴着悬崖盖」（2026-12-20 → 选「贴着悬崖盖」：像圣托里尼那样盖在陡坡上）用的型：小的、窄的
const CLIFF_TYPES = [0, 1, 2, 3, 6];
// r（0~1 的随机数）→ 第几型；only＝只从这几型里抽（照 p 的比例）
function pickType(r, only = null) {
  const list = only || HOUSE_TYPES.map((_, i) => i);
  let sum = 0; for (const i of list) sum += HOUSE_TYPES[i].p;
  let acc = 0; for (const i of list) { acc += HOUSE_TYPES[i].p / sum; if (r < acc) return i; }
  return list[list.length - 1];
}
const STAIR_G = 0.42;   // 台阶巷每一段最陡多少（tan 22.8 度）
const GREEN_LO = 0.575;   // 住宅区平滑随机图（fbm）超过这个值的地方空出来当花园、长树（越小空地越多）
// 山路（2026-12-20，截图：城门上面那条横街有路灯、往上爬，旁边一大片陡坡整片铺石板）：
//   量到：横街经过主街、天阶两旁修平过的地方，路面比等高线高 5 m / 低 3 m（先凹下去再爬上来，最陡 27 度）；
//   横街有两成多修在 30 度以上的山腰（5 m 宽的路面整条往一边歪）；房子、路旁边 4 m 一律铺石板，陡坡上就是一整面石板坡
const ZIG_G = 0.25;     // 上下两条街之间的石阶：直直上去最陡超过这个（tan 14 度）就走之字形（以前超过 0.47 才走，大部分直直上去）
const LANE_SL = 0.6;    // 横街经过的山腰比这个陡（tan 31 度）→ 那一段改成 3 m 宽的石阶巷（不放路灯、没有路人）
const LANE_DEV = 1.2;   // 横街路面比等高线高 / 低超过这么多（主街、天阶两旁修平过的地方）→ 那一段也改成石阶巷
const PAVE_SL = 0.3;    // 比这个陡（tan 16.7 度，前后左右各 8 m 量）的山坡不往外铺石板：只铺路面、房子脚下，其他露出暗绿灌木、岩石
                        //   第一版 0.5（±2 m 量）：城里八九成的地还是铺满，石阶跟地面连成一片、看不出路；
                        //   第二版 0.2（±4 m 量）：下半城的坡（0.15~0.22）刚好卡在门槛上，一块铺一块不铺——走路时一下高 0.35 m 一下低
                        //   （铺石板的地方 map.js 的 groundAt 多 0.35），walk_check ⑤ 停下来那一刻眼睛还没追上（差 0.49 m）

// ---------- 生成整座城 ----------
export function buildLayout(seed = 61) {
  const R = rng(seed);
  const grid = new Uint8Array(GW * GH);
  const roads = [];
  // 排房子、排街、种树都照旧地盘的地形（见 CASTLE_FP_LAY）；最后 8) 再照新地盘拿掉城堡旁边的
  const islandH = (x, z) => heightFP(x, z, CASTLE_FP_LAY, false);

  // 1) 不能盖民房的地方：城堡平台、水门前空地、公园
  markCastle(grid, 8, 3, CASTLE_FP_LAY);
  markDisc(grid, WG.x, WG.z, 24, 3);
  markDisc(grid, UG.x, UG.z, 18, 3);
  for (const p of PARKS) markDisc(grid, p.x, p.z, p.r, 3);

  // 2) 主街：水门一路往上到城堡大门（宽、带台阶）
  roads.push({ kind: 'avenue', width: AV_W, name: '主街', pts: lineBetween([WG.x, WG.z], [UG.x, UG.z], 3) });
  roads.push({ kind: 'grandstair', width: 10, name: '天階', pts: lineBetween([UG.x, UG.z], [CG.x, CG.z], 2) });

  // 3) 顺着等高线的街（最低那条就是湖滨街）
  // 街头街尾碰到岸边、岩坎的那几段很陡（湖滨街两头 35~41 度，2026-12-20 量的）：两头 50 m 内有太陡的一段，就从那里剪掉
  const gradeOf = (a, b) => Math.abs(islandH(b[0], b[1]) - islandH(a[0], a[1])) / (dhypot(b[0] - a[0], b[1] - a[1]) || 1);
  const trimSteep = (s) => {
    let i0 = 0, i1 = s.length - 1;
    for (let k = 0, acc = 0; k < s.length - 1 && acc < 50; k++) { acc += dhypot(s[k + 1][0] - s[k][0], s[k + 1][1] - s[k][1]); if (gradeOf(s[k], s[k + 1]) > STAIR_G + 0.08) i0 = k + 1; }
    for (let k = s.length - 1, acc = 0; k > 0 && acc < 50; k--) { acc += dhypot(s[k][0] - s[k - 1][0], s[k][1] - s[k - 1][1]); if (gradeOf(s[k - 1], s[k]) > STAIR_G + 0.08) i1 = k - 1; }
    return i1 - i0 >= 2 ? s.slice(i0, i1 + 1) : [];
  };
  // 山路（见 LANE_SL）：横街一段一段看，路面离等高线太远（主街、天阶旁边）或山腰太陡的那几段改成 3 m 宽的石阶巷：
  //   太陡的点往前后各多算 6 m（只有一两个点太陡也改成十几米的一段）；夹在中间不到 15 m 的宽街也并进巷（不然一下宽一下窄）；
  //   街头街尾不到 15 m 的巷（悬崖边的死胡同）不要；湖滨街改成巷的那几段照样整条留着（keep）
  const slope2 = (x, z) => dhypot(islandH(x + 2, z) - islandH(x - 2, z), islandH(x, z + 2) - islandH(x, z - 2)) / 4;
  const splitLane = (s, e) => {
    const n = s.length, cls = new Array(n).fill(0), cum = [0];
    for (let k = 1; k < n; k++) cum.push(cum[k - 1] + dhypot(s[k][0] - s[k - 1][0], s[k][1] - s[k - 1][1]));
    for (let k = 0; k < n; k++) {
      const [x, z] = s[k];
      if (Math.abs(islandH(x, z) - e) <= LANE_DEV && slope2(x, z) <= LANE_SL) continue;
      for (let j = k; j >= 0 && cum[k] - cum[j] <= 6; j--) cls[j] = 1;
      for (let j = k; j < n && cum[j] - cum[k] <= 6; j++) cls[j] = 1;
    }
    const runsOf = () => { const out = []; for (let k = 0; k < n;) { let j = k; while (j + 1 < n && cls[j + 1] === cls[k]) j++; out.push([k, j]); k = j + 1; } return out; };
    for (const [a, b] of runsOf()) if (cls[a] === 0 && a > 0 && b < n - 1 && cum[b] - cum[a] < 15) for (let k = a; k <= b; k++) cls[k] = 1;
    const runs = runsOf();
    const dropHead = runs.length > 1 && cls[0] === 1 && cum[runs[0][1]] < 15;
    if (dropHead) runs.shift();
    const last = runs[runs.length - 1];
    if (runs.length > 1 && cls[last[0]] === 1 && cum[n - 1] - cum[last[0]] < 15) runs.pop();
    // 每段跟前一段共用一个点（接得上）；街头那段巷不要了，下一段就从自己的第一个点开始
    return runs.map(([a, b], r) => ({ lane: cls[a] === 1, pts: s.slice(r === 0 && dropHead ? a : Math.max(0, a - 1), b + 1).map((p) => [p[0], p[1]]) })).filter((p) => p.pts.length >= 2);
  };
  const contourList = CONTOURS.map((e, i) => {
    const segs = contourSegments(e).map(trimSteep).filter((s) => s.length > 2);
    for (const s of segs) for (const pc of splitLane(s, e)) {
      roads.push(pc.lane ? { kind: 'stair', width: 3, e, lane: true, keep: i === 0, pts: pc.pts } : { kind: i === 0 ? 'lakeside' : 'street', width: i === 0 ? 7 : 5, e, pts: pc.pts });
    }
    return segs;
  });

  // 4) 上下两条街之间的小台阶巷（每隔约 55 米一条，上下错开）
  //    2026-12-20 层主贴圣托里尼伊亚小镇的照片「屋子排法和道路要这样的风格 因为有些在半山的屋子道路已经45度了」（量到最陡 53 度）：
  //    缓的地方照旧直直上去；直直上去会超过 STAIR_G + 0.05 的，改成之字形石阶——斜着横过山坡、走 8~14 m 就折回来，每一段都不超过约 23 度
  //    同一天→ 超过 ZIG_G（14 度）就走之字形、山腰加密（见下面）
  const nearestOnContour = (segs, phi) => {
    let best = null, bd = 1e9;
    for (const s of segs) for (const p of s) { const d = Math.abs(p[2] - phi); if (d < bd) { bd = d; best = p; } }
    return bd < 0.02 ? best : null;
  };
  const avX = (UG.x - WG.x) / AV_LEN, avZ = (UG.z - WG.z) / AV_LEN;
  const nearAvenue = (x, z, m) => { const t = (x - WG.x) * avX + (z - WG.z) * avZ; return t > -10 && t < AV_LEN + 10 && Math.abs((z - WG.z) * avX - (x - WG.x) * avZ) < m; };
  const stairOK = (x, z) => islandT(x, z) < 0.95 && fpDist(x, z, CASTLE_FP_LAY) > 10 && !nearAvenue(x, z, 36) && !westSlope(x, z);
  const steepest = (P) => { let g = 0; for (let k = 1; k < P.length; k++) g = Math.max(g, Math.abs(islandH(P[k][0], P[k][1]) - islandH(P[k - 1][0], P[k - 1][1])) / (dhypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]) || 1)); return g; };
  // 之字形：每走 1.5 m 照当地坡度挑方向（顺着等高线斜着往上）；碰到城堡、主街、岸边就折回来；爬到上面那条街的高度就接过去
  //   凹凸不平的岩坡上照当地坡度估的会太陡（第一版还有 30~39 度）→ 每一步先量实际爬多高，太陡就再往横的方向偏
  //   2026-12-20「你根本没在做山路啊」起：每段的坡度＝当地坡度的 0.62 倍（最陡 STAIR_G、最缓 0.16）→ 缓一点的山坡也斜着走、看得出之字；
  //   一段走 6~11 m 就折回来（以前 8~14 m）；乱数用石阶自己的 RS（石阶怎么改，后面主街两排的房子都不会跟着换）
  const RS = rng(seed + 7919);
  //   坡度用前后左右各 3 m 量（岩坡上一条条小岩沟会让 1 m 量的方向乱甩、缠成一团）；一段之内一直朝同一边走（顺着等高线的方向
  //   取跟这一段同一边的那个），只有走满一段、或者前面走不过去才掉头
  const gradS = (x, z) => [(islandH(x + 3, z) - islandH(x - 3, z)) / 6, (islandH(x, z + 3) - islandH(x, z - 3)) / 6];
  const zigzag = (x0, z0, eTop, upSegs) => {
    const pts = [[x0, z0]];
    let x = x0, z = z0, leg = 0, LEG = 6 + RS() * 5, flips = 0, dx, dz;   // (dx, dz)＝这一段横着走的方向
    { const [gx, gz] = gradS(x, z), g = dhypot(gx, gz) || 1e-6, sd = RS() < 0.5 ? 1 : -1; dx = (-gz / g) * sd; dz = (gx / g) * sd; }
    for (let it = 0; it < 320 && islandH(x, z) < eTop - 0.3; it++) {
      const [gx, gz] = gradS(x, z), g = dhypot(gx, gz) || 1e-6, ux = gx / g, uz = gz / g, h0 = islandH(x, z);
      let cx = -uz, cz = ux;
      if (cx * dx + cz * dz < 0) { cx = -cx; cz = -cz; }
      dx = cx; dz = cz;
      const G = Math.min(STAIR_G, Math.max(0.16, 0.62 * g)), sT0 = Math.min(1, G / g);
      let nx = x, nz = z, ok = false;
      for (const f of [1, 0.75, 0.5, 0.25, 0]) {
        const sT = sT0 * f, cT = Math.sqrt(1 - sT * sT);
        nx = x + (cT * cx + sT * ux) * 1.5; nz = z + (cT * cz + sT * uz) * 1.5;
        if (!stairOK(nx, nz)) break;
        if (Math.abs(islandH(nx, nz) - h0) <= (G + 0.04) * 1.5) { ok = true; break; }
      }
      if (!ok) { dx = -dx; dz = -dz; leg = 0; if (++flips > 24) return null; continue; }
      x = nx; z = nz; pts.push([x, z]); leg += 1.5;
      if (sT0 < 1 && leg >= LEG) { dx = -dx; dz = -dz; leg = 0; LEG = 6 + RS() * 5; }
    }
    // 照实际形状数转弯（前后两步方向差 50 度以上）：平均一段不到 6 m（一直撞到东西、缠成一团）的不开
    let turns = 0;
    for (let k = 2; k < pts.length; k++) {
      const ax = pts[k - 1][0] - pts[k - 2][0], az = pts[k - 1][1] - pts[k - 2][1], bx = pts[k][0] - pts[k - 1][0], bz = pts[k][1] - pts[k - 1][1];
      if ((ax * bx + az * bz) / (dhypot(ax, az) * dhypot(bx, bz) || 1) < 0.64) turns++;
    }
    if (turns && ((pts.length - 1) * 1.5) / turns < 6) return null;
    let best = null, bd = 1e9;
    for (const s of upSegs) for (const p of s) { const d = dhypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; best = p; } }
    if (!best || bd > 8 || islandH(x, z) < eTop - 0.3) return null;   // 爬不上去、上面没有街：这条巷不开
    const tail = lineBetween([x, z], [best[0], best[1]], 2);
    if (steepest(tail) > STAIR_G + 0.05) return null;   // 接上去那一小段太陡也不开
    pts.push(...tail.slice(1));
    return pts;
  };
  //   山腰（坡度 > 0.45）每 26~38 m 一条（以前一律 48~68 m）；直直上去最陡超过 ZIG_G 就走之字形；
  //   两条石阶（头尾 5 m 以外）靠到 4 m 以内就不开后面那条（之字形密了会交叉）
  const stairMask = new Uint8Array(GW * GH);
  const crosses = (P) => {
    const cum = [0];
    for (let k = 1; k < P.length; k++) cum.push(cum[k - 1] + dhypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]));
    const L = cum[cum.length - 1];
    for (let k = 0; k < P.length; k++) { if (cum[k] < 5 || cum[k] > L - 5) continue; const c = cell(P[k][0], P[k][1]); if (c >= 0 && stairMask[c]) return true; }
    return false;
  };
  for (let i = 0; i < contourList.length - 1; i++) {
    for (const seg of contourList[i]) {
      let acc = 0, next = 12 + RS() * 24;
      for (let k = 1; k < seg.length; k++) {
        acc += dhypot(seg[k][0] - seg[k - 1][0], seg[k][1] - seg[k - 1][1]);
        if (acc < next) continue;
        next = acc + (slope2(seg[k][0], seg[k][1]) > 0.45 ? 26 + RS() * 12 : 48 + RS() * 20);
        if (Math.abs(angDiff(seg[k][2], PHI_A)) < 0.06) continue;   // 主街旁边不用再开巷
        const up = nearestOnContour(contourList[i + 1], seg[k][2] + (RS() - 0.5) * 0.02);
        if (!up) continue;
        const line = lineBetween([seg[k][0], seg[k][1]], [up[0], up[1]], 2);
        const pts = steepest(line) <= ZIG_G ? line : zigzag(seg[k][0], seg[k][1], CONTOURS[i + 1], contourList[i + 1]);
        if (!pts || crosses(pts)) continue;
        markPolyline(stairMask, pts, 4, 1);
        roads.push({ kind: 'stair', width: 3, pts });
      }
    }
  }

  for (const rd of roads) markPolyline(grid, rd.pts, rd.width / 2, 1);
  const SETBACK = 1.2;   // 房子离路边的人行道

  // 5) 沿街盖连排楼：第一排面向街、一栋贴一栋；后面再塞一排
  const houses = [];
  const stats = { tried: 0, edge: 0, occupied: 0, steep: 0, low: 0, clash: 0 };   // clash＝跟别栋穿进去或留卡人的斜缝（见 clashes）
  // 房子跟房子不能互相穿进去，也不能留「一头宽、一头窄」会卡住人的斜缝（2026-12-20 walk_check ⑤：走进两栋斜靠、窄处只隔 0.37 m
  //   的缝里出不来）。rectFree 是 1 m 的格子、沿街两头又各缩 1.1 m（同一排才能一栋贴一栋），角度不一样的房子角会穿进去
  //   （改排法前就有 202 组，L01 后 327 组）、斜靠着留窄缝（415 道）。这里照真的长方形量（不抽乱数）：
  //   穿进去 → 不盖；缝 < 0.75 m 而且宽的那头 ≥ 0.7 m（人宽 0.7 m：钻得进去、卡在窄的那头）→ 不盖；
  //   几乎平行、整道缝都窄到钻不进去的（同一排一栋贴一栋，隔 0.3 m）照旧可以
  const HC = 24, hIdx = new Map();
  const hAdd = (h) => { const k = Math.floor((h.x - GX0) / HC) * 4096 + Math.floor((h.z - GZ0) / HC); if (!hIdx.has(k)) hIdx.set(k, []); hIdx.get(k).push(h); };
  const cornersOf = (x, z, yaw, w, d) => { const c = dcos(yaw), s = dsin(yaw); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + ((a * w) / 2) * c - ((b * d) / 2) * s, z + ((a * w) / 2) * s + ((b * d) / 2) * c]); };
  const ptRect = (h, x, z) => {   // 点到房子外墙多远（在里面是负的）
    const c = dcos(h.yaw), s = dsin(h.yaw), dx = x - h.x, dz = z - h.z;
    const lx = Math.abs(dx * c + dz * s) - h.w / 2, lz = Math.abs(-dx * s + dz * c) - h.d / 2;
    return dhypot(Math.max(lx, 0), Math.max(lz, 0)) + Math.min(Math.max(lx, lz), 0);
  };
  const rectGap = (A, CA, B, CB) => {   // 两栋之间最窄多宽（穿进去是负的）：各自四条边上取 9 个点量到对方
    let g = 1e9;
    for (const [C, H] of [[CA, B], [CB, A]]) for (let k = 0; k < 4; k++) {
      const [x0, z0] = C[k], [x1, z1] = C[(k + 1) % 4];
      for (let t = 0; t <= 8; t++) g = Math.min(g, ptRect(H, x0 + ((x1 - x0) * t) / 8, z0 + ((z1 - z0) * t) / 8));
    }
    return g;
  };
  const angOff = (a, b) => { const t = Math.abs(a - b) % (Math.PI / 2); return Math.min(t, Math.PI / 2 - t); };   // 长方形转 90 度一样
  const clashes = (x, z, yaw, w, d) => {
    const A = { x, z, yaw, w, d }, CA = cornersOf(x, z, yaw, w, d), r = dhypot(w, d) / 2;
    const i0 = Math.floor((x - GX0) / HC), j0 = Math.floor((z - GZ0) / HC);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const B of hIdx.get(i * 4096 + j) || []) {
      if (dhypot(B.x - x, B.z - z) > r + dhypot(B.w, B.d) / 2 + 0.8) continue;
      const g = rectGap(A, CA, B, cornersOf(B.x, B.z, B.yaw, B.w, B.d));
      if (g < -0.02) return true;
      if (g < 0.75 && g + Math.max(w, d, B.w, B.d) * angOff(yaw, B.yaw) >= 0.7) return true;
    }
    return false;
  };
  const tryHouse = (cx, cz, yaw, w, d, kind, floors, relax = false, type = -1) => {
    stats.tried++;
    const okEdge = relax ? (() => { const p = phiOf(cx, cz); return p >= PHI0 && p <= PHI1 && islandT(cx, cz) < 0.99 && rawH(cx, cz) < CITY_TOP && !westSlope(cx, cz) && ridgePZ(cx, cz) > -15; })() : inCity(cx, cz);
    if (!okEdge) { stats.edge++; return false; }
    if (!rectFree(grid, cx, cz, yaw, Math.max(2, w - 2.2), d)) { stats.occupied++; return false; }
    const c = dcos(yaw), s = dsin(yaw);
    let lo = 1e9, hi = -1e9;
    for (const [a, b] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2], [0, 0]]) {
      const y = islandH(cx + a * c - b * s, cz + a * s + b * c); lo = Math.min(lo, y); hi = Math.max(hi, y);
    }
    const cf = kind === 'house' ? cliffZone(cx, cz) : 0;   // 东北角山坡：贴着悬崖盖，四角高低差、正中间坡度都放宽到约 40 度
    if (hi - lo > Math.max(3.5, (0.42 + 0.42 * cf) * dhypot(w, d))) { stats.steep++; return false; }   // 2026-12-19：以前 15 m（45 度坡也盖），现在约 23 度以内
    if (islandH(cx, cz) >= 45 || !relax) {   // 正中间的坡度（±3 m 量）也要 ≤ 约 31 度：岩棱尖顶上四个角差不多高、中间却很陡（2026-12-19 东边山脊线上抓到 45 度的房子）
      // 主街楼（relax）只在山上（地面 45 m 以上）管：主街路面比两旁低，第一排房子本来就盖在路边土坡上（中间坡度 0.63~0.70），
      //   以前城里也管，挡掉主街两边 22 次，主街右手边第 2、3 栋没了（2026-12-20）；
      //   一般民房 2026-12-20 起到处都管（照圣托里尼一排排排以后，城里有一栋盖在 36 度的坡上，slope_check ③）
      //   2026-12-20 起前后左右各量 3 m（跟 slope_check ③ 一样）：各量 2 m 是 30.7 度的那栋，检查量出来 35.1 度
      const gx = islandH(cx + 3, cz) - islandH(cx - 3, cz), gz = islandH(cx, cz + 3) - islandH(cx, cz - 3);
      if (dhypot(gx, gz) / 6 > 0.6 + 0.2 * cf) { stats.steep++; return false; }   // 东北角山坡放宽到 tan 38.7 度
    }
    if (lo < 1.5) { stats.low++; return false; }
    if (clashes(cx, cz, yaw, w, d)) { stats.clash++; return false; }
    rectMark(grid, cx, cz, yaw, w, d);
    const roofR = R();
    const flat = type >= 0 ? HOUSE_TYPES[type].roof === 'flat' : roofR < 0.2;   // 有型的照型（平顶露台屋）
    houses.push({
      x: cx, z: cz, yaw, w, d, base: lo - 0.8, top: hi + floors * 3.4, floors, kind, type,
      plinth: cf > 0.5 ? hi - lo : 0,   // 贴着悬崖盖的：朝山下那面石砌平台多高（之后 map.js 照这个画石墙；现在还是画成地下室楼层）
      roof: flat ? 'flat' : 'hip',
      roofTone: flat ? 0 : roofR < 0.82 ? 1 : roofR < 0.93 ? 2 : 3,   // 1 石板蓝灰 2 赤陶 3 铜绿
      wallTone: Math.floor(R() * 4),
    });
    hAdd(houses[houses.length - 1]);
    return true;
  };
  // 照型抽大小、层数：[w, d, floors]
  const sizeOf = (t) => { const T = HOUSE_TYPES[t]; return [T.w[0] + R() * (T.w[1] - T.w[0]), T.d[0] + R() * (T.d[1] - T.d[0]), T.fl[0] + Math.floor(R() * (T.fl[1] - T.fl[0] + 1))]; };
  // 5a) 主街两边：照动画夜景，一整排连排楼——一栋贴一栋，只在横街穿过的地方断开
  //     2026-12-20 （照圣托里尼的排法）：每栋照「型」宽窄、深浅、高矮不一样，前缘往后错开 0~0.8 m，偶尔留一条 1.5~3 m 的窄巷
  {
    const ax = (UG.x - WG.x) / AV_LEN, az = (UG.z - WG.z) / AV_LEN, yawA = datan2(az, ax);
    const F1 = AV_W / 2 + SETBACK, DB1 = 13;   // 第一排前缘离中线多远、第一排最深多少（第二排从 F1 + DB1 + 0.6 起）
    let nLow = 0;   // 右边那排已经盖了几间（前两间两层）
    for (const side of [-1, 1]) {
      const nx = -az * side, nz = ax * side;
      let s = 26;
      while (s < AV_LEN - 16) {
        // 先试这一型的宽度；碰到横街放不下，就换窄一点的楼把横街前面那一小段补满（最窄 6 米）
        let placed = false;
        const t = pickType(R(), AVE_TYPES), [wT, dT0] = sizeOf(t);
        const dT = Math.min(DB1, Math.max(10, dT0 + 2)), st = R() * 0.8;   // 主街楼比一般的深一点；前缘往后错开 st
        const flT = t === 2 ? 5 : R() < 0.7 ? 4 : 3;   // 层数照以前（七成 4 层；方塔屋 5 层）：照型抽是七成 3 层，夜里主街暗一截
        // 横街斜着穿过去时在房子后半截占得多：窄的也塞不进，就再试浅一点（8 m、6 m 深）的窄楼、小店面。
        //   宽的先往前挪最多 2.5 m 找位子，真的不行才塞窄的：窄的每层只有 1 扇窗，2026-12-20 一碰到就塞窄的，靠水门 75 m 内 9 栋有 4 栋是窄的，夜里主街暗
        const cands = [];
        for (let ds = 0; ds <= 2.5; ds += 0.5) cands.push([wT, dT, ds]);
        for (const v of [8, 7.5, 7, 6.5, 6, 5.5, 5, 4.5]) if (v < wT - 0.5) cands.push([v, dT, 0]);
        cands.push([6, 8, 0], [5, 8, 0], [4.5, 6, 0]);
        for (const [w, dd, ds] of cands) {
          const s0 = s + ds;
          if (s0 + w > AV_LEN - 16) continue;
          const sc = s0 + w / 2, bx = WG.x + ax * sc, bz = WG.z + az * sc;
          // 楼层：动画主街是三四层（flT：七成 4 层、三成 3 层、方塔屋 5 层）；但右边那排（往城堡走的右手边，side＝1）靠水门前两间照原作主街夜景盖两层
          //   （2026-12-20，问哪两间答「右边那排」）
          const fl = side === 1 && nLow < 2 ? 2 : flT;
          const o1 = F1 + st + dd / 2;
          if (!tryHouse(bx + nx * o1, bz + nz * o1, yawA, w, dd, 'avenue', fl, true, t)) continue;
          if (side === 1) nLow++;
          const t2 = pickType(R()), [, d2a, fl2] = sizeOf(t2);   // 背靠背的第二排：跟前排一样宽、对齐，深浅和层数照自己的型
          const d2 = Math.min(11, Math.max(8, d2a)), o2 = F1 + DB1 + 0.6 + d2 / 2;
          tryHouse(bx + nx * o2, bz + nz * o2, yawA, w, d2, 'house', Math.max(2, fl2), true, t2);
          s = s0 + w + (R() < 0.92 ? 0.3 : 1.5 + R() * 1.5); placed = true; break;   // 窄巷少一点（以前一成五，夜里主街暗）
        }
        if (!placed) s += 0.5;   // 连 5 米都放不下＝正好在横街上：往前挪 0.5 米再试，横街那里留出一条缝（2026-12-20 挪 1 米时横街两边各剩 3 m 空着）
      }
    }
  }
  // 5a2) 亚丝娜的家：先在目标点（ASUNA_T）旁边占好一栋够大的（9.6 × 9.4 m、3 层；脚下 ≤ 20 度），后面住宅区的排再绕着它排
  //      （2026-12-20 以前是排完挑「离目标点最近、够大的那栋」：分型、东北角悬崖以后够大的房子少，挑到 27~40 m 外，地图标签对不上）
  let asunaPre = null;
  for (const r of [0, 3, 6, 9, 12, 15, 18]) {
    for (let k = 0; k < (r ? 8 : 1) && !asunaPre; k++) {
      const a = (k / 8) * Math.PI * 2, x = ASUNA_T.x + dcos(a) * r, z = ASUNA_T.z + dsin(a) * r;
      if (dhypot(islandH(x + 3, z) - islandH(x - 3, z), islandH(x, z + 3) - islandH(x, z - 3)) / 6 > 0.36) continue;
      if (tryHouse(x, z, phiOf(x, z) + Math.PI / 2, 9.6, 9.4, 'house', 3)) asunaPre = houses[houses.length - 1];
    }
    if (asunaPre) break;
  }
  // 5a3) 亚丝娜家门口留空（2026-12-20 home_check ⑤：一栋 5.6 × 9.3 m 的邻居平行贴着门那面墙、只隔 0.3 m，出门就站进别人家里）：
  //   map.js 把室内转成落地窗那面（室内 -z）朝山下（跟下面「② 窗前只留两栋」同一个算法挑），门在室内 +x 那面、z＝3.1（asuna_home.js 的 door）；
  //   门外是 1.4 m 深的石平台，台阶沿着墙往两边挑一边下去（约十二到二十级，一级 0.27 m）→ 那面墙外 3.2 m 深、沿墙往两头各多 8 m 标成占用
  //   （不盖房子、不种树；路照旧可以过）
  if (asunaPre) {
    const h = asunaPre, ax = h.x - PEAK.x, az = h.z - PEAK.z, al = dhypot(ax, az);
    let th = 0, best = -2;
    for (let k = 0; k < 4; k++) { const t = -h.yaw + (k * Math.PI) / 2, dot = (-dsin(t) * ax - dcos(t) * az) / al; if (dot > best) { best = dot; th = t; } }
    const ct = dcos(th), st = dsin(th);
    const HX = (Math.abs(dcos(th + h.yaw)) * h.w) / 2 + (Math.abs(dsin(th + h.yaw)) * h.d) / 2;   // 门那面外墙在室内本地 x＝HX
    for (let lx = HX; lx <= HX + 3.2 + 1e-6; lx += 0.5) for (let lz = 3.1 - 0.8 - 8; lz <= 3.1 + 0.8 + 8 + 1e-6; lz += 0.5) {
      const k = cell(h.x + lx * ct + lz * st, h.z - lx * st + lz * ct);   // 室内本地 → 世界（跟 map.js 的 toWorld 一样）
      if (k >= 0) grid[k] = 2;
    }
  }
  // 5b) 住宅区照圣托里尼（2026-12-20 层主贴伊亚小镇的照片「屋子排法和道路要这样的风格」）：
  //     每条等高线街往上、往下一排一排叠（每排都顺着街，往上一排就高一截）；排里一栋贴一栋，但大小照「型」、前后错开，偶尔空一段（小巷、花园、露台）。
  //     先排每条街的第 1 排、再排每条街的第 2 排……两条街中间就从上下两边一起往中间排满（以前是沿街两排 + 在空地上乱撒，朝向东歪西歪）
  const streets = roads.filter((r) => r.kind === 'street' || r.kind === 'lakeside' || r.lane).map((rd) => {   // lane＝横街改成的石阶巷（陡的山腰）
    const P = rd.pts, n = P.length, N = [];
    for (let k = 0; k < n; k++) {
      const q = P[Math.min(k + 1, n - 1)], o = P[Math.max(k - 1, 0)];
      let tx = q[0] - o[0], tz = q[1] - o[1]; const L = dhypot(tx, tz) || 1; tx /= L; tz /= L;
      const up = -tz * (PEAK.x - P[k][0]) + tx * (PEAK.z - P[k][1]) > 0 ? 1 : -1;   // 法线朝岩峰＝往上坡
      N.push([-tz * up, tx * up]);
    }
    return { P, N, front: [rd.width / 2 + SETBACK, rd.width / 2 + SETBACK], live: [true, true] };
  });
  // 第 row 排（si：0＝街的上坡那边、1＝下坡那边）：这一排深 DB，房子前缘对齐靠街那边（第 2 排起前后错开、角度歪一点点）
  const placeRow = (S, si, row) => {
    const s = si === 0 ? 1 : -1, DB = 8.5 + R() * 3, oc = S.front[si] + DB / 2;
    const Q = S.P.map((p, k) => [p[0] + S.N[k][0] * s * oc, p[1] + S.N[k][1] * s * oc]);   // 这一排的中线（街往外平移）
    const cum = [0];
    for (let k = 1; k < Q.length; k++) cum.push(cum[k - 1] + dhypot(Q[k][0] - Q[k - 1][0], Q[k][1] - Q[k - 1][1]));
    const total = cum[cum.length - 1];
    let k = 0, u = R() * 4, placed = 0, prev = null;   // prev＝这一排上一栋
    while (u < total) {
      while (k < cum.length - 2 && cum[k + 1] < u) k++;
      const cf = cliffZone(Q[k][0], Q[k][1]);   // 东北角山坡：多用小的、窄的型，房子浅一点（贴着山壁），空地少留
      const t = R() < cf ? pickType(R(), CLIFF_TYPES) : pickType(R()), [w, d0, fl] = sizeOf(t), d = Math.min(DB, d0, cf > 0.5 ? 7.5 : 99);
      const um = u + w / 2; if (um > total) break;
      while (k < cum.length - 2 && cum[k + 1] < um) k++;
      const f = (um - cum[k]) / Math.max(1e-6, cum[k + 1] - cum[k]);
      const px = Q[k][0] + (Q[k + 1][0] - Q[k][0]) * f, pz = Q[k][1] + (Q[k + 1][1] - Q[k][1]) * f;
      // 空一段：花园、小广场、看湖的露台。一丛一丛的：照 GREEN（约 50 m 一块的平滑随机图）有些地方整片空出来长树（照片里房子中间一片片绿）
      if (R() < (0.07 + 0.9 * smoothstep(GREEN_LO, GREEN_LO + 0.08, fbm(px * 0.02, pz * 0.02, 91, 3))) * (1 - 0.7 * cf)) { u += 4 + R() * 6; continue; }
      const nx = S.N[k][0] * s, nz = S.N[k][1] * s;   // 离开街的方向
      const off = d / 2 - DB / 2 + (row > 1 ? R() * (DB - d) : 0);
      const yaw = datan2(Q[k + 1][1] - Q[k][1], Q[k + 1][0] - Q[k][0]) + (row > 1 ? (R() - 0.5) * 0.08 : 0);
      // 弯街上前后两栋角度差一点点，隔 0.3 m 的缝就变成一头宽一头窄（clashes 不让盖）→ 紧贴着上一栋的，照上一栋的角度再试一次
      //   （两栋平行，整道缝都只有 0.3 m，人钻不进去；一排就变成一小段一小段平行的连排屋）
      const c0 = stats.clash, hx = px + nx * off, hz = pz + nz * off;
      let ok = tryHouse(hx, hz, yaw, w, d, 'house', fl, false, t);
      if (!ok && stats.clash > c0 && prev && dhypot(prev.x - hx, prev.z - hz) < (w + prev.w) / 2 + 2 && Math.abs(angDiff(yaw, prev.yaw)) < 0.15) ok = tryHouse(hx, hz, prev.yaw, w, d, 'house', fl, false, t);
      if (ok) { placed++; prev = houses[houses.length - 1]; u += w + (R() < 0.7 ? 0.3 : 1.2 + R() * 2.4); }
      else if (stats.clash > c0) u += 0.6;   // 只是跟旁边那栋角度不合（clashes）：挪一点点就过了那个角
      else u += 1.5 + R() * 2;   // 放不下（路、别的房子、太陡、出城）：往前挪一点再试
    }
    S.front[si] += DB + 1.2 + R() * 2.8;   // 下一排的前缘：中间留 1.2~4 m 的小巷 / 露台（下一排的人从这里走、坐在下面那排的屋顶旁边看湖）
    return placed;
  };
  for (let row = 1; row <= 5; row++) {
    for (const S of streets) for (const si of [0, 1]) {
      if (S.live[si] && placeRow(S, si, row) === 0) S.live[si] = false;   // 一栋都放不下（碰到别排、湖、山）就不再往外排
    }
  }
  // 亚丝娜的家：离目标点最近的那栋民房（2026-12-19 起在铺石板、切街之前挑，窗前清掉的那片才不会变成一块光秃秃的石板地）
  let asuna = null, bd = 1e9;
  //   房子要够大：室内（asuna_home.js）照 9.8 × 9.8 m 做、落地窗在本地 -4.9 m → 短边至少 8.4 m、长边 9.5~10.5 m（以前那栋 8.5 × 10）；
  //   2026-12-20 分「型」以后最近那栋常常是 5 m 的小屋
  //   也不能盖在悬崖上：脚下（前后左右各量 3 m）≤ 20 度（slope_check ④；东北角山坡放宽以后，最近那栋可能在陡坡上）
  const fitsHome = (h) => Math.min(h.w, h.d) >= 8.4 && Math.max(h.w, h.d) >= 9.5 && Math.max(h.w, h.d) <= 10.5
    && dhypot(islandH(h.x + 3, h.z) - islandH(h.x - 3, h.z), islandH(h.x, h.z + 3) - islandH(h.x, h.z - 3)) / 6 <= 0.36;
  if (asunaPre) asuna = asunaPre;   // 5a2 先占好的那栋；占不到（不该发生）才照旧挑最近、够大的
  else for (const h of houses) { if (h.kind !== 'house' || !fitsHome(h)) continue; const d = dhypot(h.x - ASUNA_T.x, h.z - ASUNA_T.z); if (d < bd) { bd = d; asuna = h; } }
  if (asuna) Object.assign(asuna, { kind: 'asuna', roof: 'hip', roofTone: 1, wallTone: 4, top: asuna.base + 0.8 + 3 * 3.4 + (asuna.top - asuna.base - asuna.floors * 3.4 - 0.8), floors: 3 });
  if (asuna) {
    const ax = asuna.x - PEAK.x, az = asuna.z - PEAK.z, al = dhypot(ax, az);
    // ① 往山下那一面（背对岩峰左右 60 度、45 m 以内）的邻居盖成两层：
    //   原作窗外近处的邻居，屋檐跟窗户差不多高、越过屋顶看得到城的灯；城是缓坡，三四层的邻居会高过二楼的窗户、只看得到对面的墙
    for (const o of houses) {
      if (o === asuna || o.kind !== 'house' || o.floors <= 2) continue;
      const vx = o.x - asuna.x, vz = o.z - asuna.z, d = dhypot(vx, vz);
      if (d > 45 || d < 1 || (vx * ax + vz * az) / (d * al) < 0.5) continue;
      o.top -= (o.floors - 2) * 3.4; o.floors = 2;
    }
    // ② 窗前只留两栋：落地窗朝房子四条轴线里最朝山下那条（map.js 直接朝这面），
    //   从窗户那里（房子中心往外 5 m）量 75 m 以内：正前方左右 24 度全部不盖（前面不能有墙），24~40 度左右两边各留最近一栋
    //   （原作窗外：左一个屋顶、右一个屋顶，中间看出去是远处的灯）；那片地不铺石板、街也跟着断开，留成一片暗绿空地
    //   （格子还记着「有房子」，不会种树挡住远处的灯）
    let wx = 0, wz = 0, wb = -2;
    for (let k = 0; k < 4; k++) {
      const t = -asuna.yaw + (k * Math.PI) / 2, dx = -dsin(t), dz = -dcos(t), dot = (dx * ax + dz * az) / al;
      if (dot > wb) { wb = dot; wx = dx; wz = dz; }
    }
    const ox = asuna.x + wx * 5, oz = asuna.z + wz * 5, cosC = dcos((24 * Math.PI) / 180), cosS = dcos((40 * Math.PI) / 180), cosH = dcos((35 * Math.PI) / 180);
    const side = { L: null, R: null }, drop = new Set();
    // 窗前 11 m 内、左右各约 23 度的视线（窗口左右各挪 1.6 m 也量）碰到的房子一律拿掉，不当左右邻居
    //   （home_check ⑩「10 m 内没墙」：2026-12-20 分型以后左边留下来那栋 8×10 m、离窗 8.5 m，从窗口看 46 度，可是房角挡到视线）
    const inRect = (o, x, z) => { const c = dcos(o.yaw), s = dsin(o.yaw), dx = x - o.x, dz = z - o.z; return Math.abs(dx * c + dz * s) < o.w / 2 && Math.abs(-dx * s + dz * c) < o.d / 2; };
    const blocksWin = (o) => {
      if (dhypot(o.x - ox, o.z - oz) > 13 + dhypot(o.w, o.d) / 2) return false;
      for (const a of [-0.4, -0.2, 0, 0.2, 0.4]) {
        const ca = dcos(a), sa = dsin(a), rx = wx * ca - wz * sa, rz = wx * sa + wz * ca;
        for (const l of [-1.6, 0, 1.6]) for (let t = 0.5; t <= 11; t += 0.5) if (inRect(o, ox - wz * l + rx * t, oz + wx * l + rz * t)) return true;
      }
      return false;
    };
    for (const o of houses) {
      if (o === asuna) continue;
      if (blocksWin(o)) { drop.add(o); continue; }
      const vx = o.x - ox, vz = o.z - oz, d = dhypot(vx, vz);
      if (d > 75 || d < 1) continue;
      const cs = (vx * wx + vz * wz) / d;
      // 从房子中心量左右 35 度（8 m 以外）也算进左右两边：窗边很近的房子从窗口看超过 40 度、从中心看却在 35 度里，
      //   以前没管到、留下来变成窗前第 3 栋（2026-12-20 home_check ⑩；检查 map.js 的 cone 就是从中心量）
      const ux = o.x - asuna.x, uz = o.z - asuna.z, du = dhypot(ux, uz), cu = du >= 8 ? (ux * wx + uz * wz) / du : -1;
      if (cs < cosS && cu < cosH) continue;
      if (cs >= cosC) { drop.add(o); continue; }
      const k = vx * wz - vz * wx > 0 ? 'L' : 'R';
      if (o.kind !== 'house') continue;
      if (!side[k] || d < side[k].d) { if (side[k]) drop.add(side[k].o); side[k] = { o, d }; } else drop.add(o);
    }
    for (let k = houses.length - 1; k >= 0; k--) if (drop.has(houses[k])) houses.splice(k, 1);
    asuna.win = { x: wx, z: wz, kept: (side.L ? 1 : 0) + (side.R ? 1 : 0), dropped: drop.size };
  }
  // 5c) 哪里真的盖了房子（4 米一格）：路只留房子旁边那几段，地面只在房子和路旁边铺石板
  //     （太陡盖不了房子的地方原来只剩一条条光秃秃的路，远景里像一道道台阶；原作那里是成片暗绿的树）
  const BC = 4, BW = Math.ceil((GW * GRID) / BC), BH = Math.ceil((GH * GRID) / BC);
  const bIdx = (x, z) => { const i = Math.floor((x - GX0) / BC), j = Math.floor((z - GZ0) / BC); return i < 0 || j < 0 || i >= BW || j >= BH ? -1 : j * BW + i; };
  const dilate = (src, n) => {   // 往外扩 n 格（上下左右）
    let a = src;
    for (let it = 0; it < n; it++) {
      const b = new Uint8Array(BW * BH);
      for (let j = 0; j < BH; j++) for (let i = 0; i < BW; i++) {
        const k = j * BW + i;
        if (a[k] || (i > 0 && a[k - 1]) || (i < BW - 1 && a[k + 1]) || (j > 0 && a[k - BW]) || (j < BH - 1 && a[k + BW])) b[k] = 1;
      }
      a = b;
    }
    return a;
  };
  const roadsAll = roads.slice();   // 切之前的街（8) 照新地盘再切一次用）
  const pave = (roadsIn) => {   // 照现在的房子切街、铺石板 → { kept: 留下来的街, pavedAt }
  const hMask = new Uint8Array(BW * BH);
  for (const h of houses) {
    const c = dcos(h.yaw), s = dsin(h.yaw);
    for (const [a, b] of [[0, 0], [-h.w / 2, -h.d / 2], [h.w / 2, -h.d / 2], [-h.w / 2, h.d / 2], [h.w / 2, h.d / 2]]) {
      const k = bIdx(h.x + a * c - b * s, h.z + a * s + b * c); if (k >= 0) hMask[k] = 1;
    }
  }
  const nearH = dilate(hMask, 3);   // 房子 12 米以内
  const nearHouse = (x, z) => { const k = bIdx(x, z); return k >= 0 && nearH[k] === 1; };
    // 街和巷切成「旁边有房子」的几段；中间空不到 30 米的照样连着；主街、天阶、湖滨街整条留着
    const kept = [];
    for (const rd of roadsIn) {
      if (rd.kind === 'avenue' || rd.kind === 'grandstair' || rd.kind === 'lakeside' || rd.keep) { kept.push(rd); continue; }
      let run = [], gap = [], gapLen = 0;
      const flush = () => { if (run.length > 2) kept.push({ ...rd, pts: run }); run = []; };
      for (const p of rd.pts) {
        if (nearHouse(p[0], p[1])) {
          if (gap.length) { if (run.length && gapLen < 30) run.push(...gap); else flush(); }
          gap = []; gapLen = 0; run.push(p);
        } else {
          const prev = gap.length ? gap[gap.length - 1] : run[run.length - 1];
          if (prev) gapLen += dhypot(p[0] - prev[0], p[1] - prev[1]);
          gap.push(p);
        }
      }
      flush();
    }
  const pMask = hMask.slice();
  // 路按整个宽度记（只记中线的话，16 米宽的主街两边边缘会漏掉，树就种到路面上）
  for (const rd of kept) {
    const half = rd.width / 2, P = rd.pts;
    for (let k = 0; k < P.length; k++) {
      const q = P[Math.min(k + 1, P.length - 1)], o = P[Math.max(k - 1, 0)];
      let tx = q[0] - o[0], tz = q[1] - o[1]; const Ln = dhypot(tx, tz) || 1; tx /= Ln; tz /= Ln;
      for (let s = -half; s <= half + 1e-6; s += 2) { const kk = bIdx(P[k][0] - tz * s, P[k][1] + tx * s); if (kk >= 0) pMask[kk] = 1; }
    }
  }
  const paved = dilate(pMask, 1);
  // 陡坡（> PAVE_SL）上不往外铺，只留路面、房子脚下那几格（2026-12-20「你根本没在做山路啊」：以前路和房子旁边 4 m 一律铺，
  //   陡坡上就是一整面石板坡、跟路面连成一片，看不出哪里是路）
  for (let k = 0; k < paved.length; k++) {
    if (!paved[k] || pMask[k]) continue;
    const x = GX0 + ((k % BW) + 0.5) * BC, z = GZ0 + (Math.floor(k / BW) + 0.5) * BC;
    if (dhypot(islandH(x + 8, z) - islandH(x - 8, z), islandH(x, z + 8) - islandH(x, z - 8)) / 16 > PAVE_SL) paved[k] = 0;
  }
  return { kept, pavedAt: (x, z) => { const k = bIdx(x, z); return k >= 0 && paved[k] === 1; } };
  };
  let { kept: kept0, pavedAt } = pave(roads);
  roads.length = 0; roads.push(...kept0);

  // 6) 临湖城墙（只围城那一面）与塔楼；水门处开口
  const wall = [], towers = [];
  const nW = 360, thWG = Math.PI / 2;
  let lastTower = -1e9, run = 0;
  for (let k = 0; k < nW; k++) {
    const th0 = (k / nW) * Math.PI * 2 - Math.PI, th1 = ((k + 1) / nW) * Math.PI * 2 - Math.PI;
    const a = [IC.x + dcos(th0) * shoreR(th0) * 0.955, IC.z + dsin(th0) * shoreR(th0) * 0.955];
    const b = [IC.x + dcos(th1) * shoreR(th1) * 0.955, IC.z + dsin(th1) * shoreR(th1) * 0.955];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], p = phiOf(mid[0], mid[1]);
    if (p < PHI0 - 0.12 || p > PHI1 + 0.12) continue;
    run += dhypot(b[0] - a[0], b[1] - a[1]);
    if (Math.abs(angDiff((th0 + th1) / 2, thWG)) < 0.035) continue;   // 水门（另外画）
    wall.push({ a, b });
    if (run - lastTower > 58) { towers.push({ x: a[0], z: a[1], r: 4.2, h: 14 }); lastTower = run; }
  }

  // 7) 树：公园里密、城外的山脚（西边、北边）成片、城堡平台边几棵
  const trees = [];
  const roadMask = new Uint8Array(GW * GH);   // 留下来的路（每边多 1.5 米）：树不种在路面上
  for (const rd of roads) markPolyline(roadMask, rd.pts, rd.width / 2 + 1.5, 1);
  const onRoad = (x, z) => { const c = cell(x, z); return c >= 0 && roadMask[c] === 1; };
  for (const p of PARKS) for (let k = 0; k < p.r * 1.8; k++) {
    const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * (p.r - 2), x = p.x + dcos(a) * rr, z = p.z + dsin(a) * rr, s = 2.4 + R() * 2.2;
    if (!onRoad(x, z)) trees.push({ x, z, s, type: 'round' });   // 街穿过公园的地方不种
  }
  for (let k = 0; k < 14000; k++) {
    const x = -680 + R() * 1360, z = -1140 + R() * 820;
    const t = islandT(x, z); if (t > 0.97) continue;
    if (inCity(x, z)) continue;
    const h = islandH(x, z); if (h < 2 || h > 80) continue;   // 树只长到 80 米，上面是光秃秃的岩石
    const slope = dhypot(islandH(x + 2, z) - islandH(x - 2, z), islandH(x, z + 2) - islandH(x, z - 2)) / 4;
    if (slope > 0.75 || R() > 0.75 - h / 250) continue;   // 岩壁上不长树
    if (ridgePZ(x, z) < -20 && R() > 0.3) continue;      // 山脊北边是岩石山，树只剩三成（2026-12-19）
    const c = cell(x, z); if ((c >= 0 && grid[c]) || onRoad(x, z)) continue;   // 路面也不种（2026-12-19 城改缓坡后有一棵落在街边那半米）
    trees.push({ x, z, s: 2.2 + R() * 2.6, type: R() < 0.6 ? 'conifer' : 'round' });
  }
  // 7b) 城里没盖房子的空地、西边那段山坡：密密的暗色树（原作岩壁脚下、城的缝里都是成片暗绿）
  //   2026-12-20 山坡不再铺满石板以后，石阶旁边空出来的地也会长树：离路边至少 3.5 m（以前 1.5 m，大树的树冠会盖到石阶上、挡住路）
  const roadMask2 = new Uint8Array(GW * GH);
  for (const rd of roads) markPolyline(roadMask2, rd.pts, rd.width / 2 + 3.5, 1);
  for (let k = 0; k < 40000; k++) {
    const x = -680 + R() * 1360, z = -1140 + R() * 820;
    if (islandT(x, z) > 0.95) continue;
    if (!inCity(x, z) && !westSlope(x, z)) continue;
    if (pavedAt(x, z)) continue;
    const c = cell(x, z); if ((c >= 0 && grid[c] >= 2) || (c >= 0 && roadMask2[c])) continue;   // 房子、城堡平台、公园、水门前、路面和路边 3.5 m
    const h = islandH(x, z); if (h < 3 || h > 125) continue;
    const slope = dhypot(islandH(x + 2, z) - islandH(x - 2, z), islandH(x, z + 2) - islandH(x, z - 2)) / 4;
    if (slope > 1.05 || R() > 0.8) continue;   // 太陡的岩壁不长
    trees.push({ x, z, s: 2.6 + R() * 2.4, type: R() < 0.45 ? 'conifer' : 'round', dark: true });
  }

  // 让给西边城墙的房子、树：从名单里拿掉，但记住它原来排第几（gone＝true）。
  //   🔴 每栋房子、每棵树长什么样都是照「第几号」抽的：2026-12-23 第一版直接拿掉三栋，后面 782 栋房子、1267 棵树全部跟着换了样子
  const taken = [], takeOut = (kind, list, k) => { const o = list[k]; o.gone = true; taken.push([kind, k, o]); list.splice(k, 1); };
  // 8) 换成新地盘（2026-12-20 修道院加宽，见 CASTLE_FP_LAY）：新地盘外 10 m 内（地形跟排的时候不一样了）的房子、街、树拿掉，
  //    街和石板地照剩下的房子重新切、重新铺（不然拿掉的房子那里会剩一块光秃秃的石板地）。这里的 castleDist＝新地盘
  {
    const near = (x, z) => fpDist(x, z, CASTLE_FP_CLR) < 10, west = ABBEY_WEST_CLEAR ? (x, z) => castleLocal(x, z)[1] > 80 && abbeyDist(x, z) < 13 : () => false;   // west＝西边外围城墙要走的地方
    const hit = (h, bad) => {   // 房子 3×3 个点（四角、四边中点、中心）有一个在里面就算
      const c = dcos(h.yaw), s = dsin(h.yaw);
      for (const a of [-h.w / 2, 0, h.w / 2]) for (const b of [-h.d / 2, 0, h.d / 2]) { const px = h.x + a * c - b * s, pz = h.z + a * s + b * c; if (bad(px, pz)) return true; }
      return false;
    };
    for (let k = houses.length - 1; k >= 0; k--) if (houses[k].kind !== 'asuna' && hit(houses[k], near)) houses.splice(k, 1);
    for (let k = houses.length - 1; k >= 0; k--) if (houses[k].kind !== 'asuna' && hit(houses[k], west)) takeOut('houses', houses, k);
    const cut = [];   // 街碰到新地盘外 10 m 就断开（主街、天阶整条留着）
    for (const rd of roadsAll) {
      if (rd.kind === 'avenue' || rd.kind === 'grandstair') { cut.push(rd); continue; }
      let run = [];
      for (const p of rd.pts) { if (near(p[0], p[1])) { if (run.length > 2) cut.push({ ...rd, pts: run }); run = []; } else run.push(p); }
      if (run.length > 2) cut.push({ ...rd, pts: run });
    }
    const r2 = pave(cut);
    roads.length = 0; roads.push(...r2.kept); pavedAt = r2.pavedAt;
    for (let k = trees.length - 1; k >= 0; k--) if (castleDist(trees[k].x, trees[k].z) < 9) trees.splice(k, 1);
    for (let k = trees.length - 1; k >= 0; k--) if (west(trees[k].x, trees[k].z)) takeOut('trees', trees, k);
    markCastle(grid, 8, 3, CASTLE_FP_CLR);
  }
  // 城堡两层平台外面一圈的树（2026-12-19 起：只种在前面和两边、不太陡的地方；以前一圈种在挖出来的岩壁上，远看像一颗颗浮在岩壁上）
  //   2026-12-20 起照新地盘、最后的地形种（这是最后一个抽乱数的，前面的东西不会跟着变）；躲开剩下的房子、街
  {
    const hFin = (x, z) => heightFP(x, z, CASTLE_FP, true);
    const occ = new Uint8Array(GW * GH);
    for (const rd of roads) markPolyline(occ, rd.pts, rd.width / 2 + 1.5, 1);
    for (const h of houses) rectMark(occ, h.x, h.z, h.yaw, h.w, h.d);
    for (let k = 0; k < 160; k++) {
      const a = R() * Math.PI * 2, rr = 40 + R() * 90;
      const x = CASTLE.x + dcos(a) * rr, z = CASTLE.z + dsin(a) * rr, cd = castleDist(x, z);
      if (cd < 9 || cd > 26 || castleLocal(x, z)[0] < -6) continue;
      const sl = dhypot(hFin(x + 2, z) - hFin(x - 2, z), hFin(x, z + 2) - hFin(x, z - 2)) / 4;
      if (sl > 0.7) continue;
      const c = cell(x, z); if (c < 0 || occ[c]) continue;
      trees.push({ x, z, s: 2 + R() * 1.8, type: 'round' });
    }
  }

  for (let k = trees.length - 1; k >= 0; k--) { const s = castleLocal(trees[k].x, trees[k].z)[1]; if (ABBEY_WEST_CLEAR && s > 76 && abbeyDist(trees[k].x, trees[k].z) < 15.5) takeOut('trees', trees, k); }   // 西边外围城墙底下的树
  const order = { houses: [...houses], trees: [...trees] };   // 还没拿掉时的整份名单（倒着放回去，位置就跟原来一样）；map.js 用它占号
  for (const [kind, k, o] of taken.reverse()) order[kind].splice(k, 0, o);
  return { order, roads, houses, wall, towers, trees, parks: PARKS, asuna, stats, grid, gridInfo: { GRID, GX0, GZ0, GW, GH }, pavedAt };
}

// ---------- 小岛上的东西 ----------
export function buildIslets(seed = 610) {
  const R00 = rng(seed);
  const out = [];
  for (const isl of ISLETS) {
    if (isl.id === 'conifer') {   // 針葉島：旧的那圈照旧抽一次（只为了乱数），树和木屋用图纸的
      const nO = Math.round(CON0.R * CON0.R * 0.016); for (let k = 0; k < nO; k++) { const a = R00() * Math.PI * 2, rr = Math.sqrt(R00()) * isletShoreR(CON0, a) * 0.9; if (isletH(CON0, CON0.x + dcos(a) * rr, CON0.z + dsin(a) * rr, true) < 1.5) continue; R00(); R00(); }
      const [lx, lz] = conAt(CON_LODGE.s, CON_LODGE.t), [dx, dz] = conAt(CON_DOCK.head.s, CON_DOCK.head.t1), yaw = datan2(IC.z - isl.z, IC.x - isl.x) + Math.PI / 2;
      out.push({ ...isl, trees: coniTrees(), huts: [{ x: lx, z: lz, w: CON_LODGE.w, d: CON_LODGE.d, yaw, kind: 'cabin' }, { x: dx, z: dz, w: 3, d: 14, yaw, kind: 'dock' }] }); continue;
    }
    if (RK[isl.id]) { out.push({ ...isl, trees: ROCK_TREES[isl.id].trees.map(([x, z, s, k]) => (k === 2 ? { x, z, s, type: 'round' } : { x, z, s, type: 'conifer', k: k ? 'fir' : 'pine' })), huts: [] }); continue; }   // 无名小岛（排在最后面，不用照旧抽乱数）
    const R = isl.v === 'low' ? rng(seed + 61) : R00; if (isl.v === 'low') for (let i = 0; i < 2144; i++) R00();   // 迷宫岛放大（2026-12-25）用自己的乱数；原来那串照旧跳过它以前用掉的个数，别的岛的树一棵都没动
    const trees = [], huts = [];
    const dens = isl.kind === 'forest' ? 0.016 : isl.kind === 'sand' ? 0.0012 : 0.004;
    const nT = isl.v === 'low' ? 3200 : Math.round(isl.R * isl.R * dens);
    for (let k = 0; k < nT; k++) {
      const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * isletShoreR(isl, a) * 0.9;
      const x = isl.x + dcos(a) * rr, z = isl.z + dsin(a) * rr;
      if (isletH(isl, x, z, true) < 1.5) continue;
      const PV = PILLARS[isl.v];
      if (isl.v === 'low' && !labTree(x, z)) continue;   // 迷宮島：不长在崖壁上、路上、溪里、塔脚边；一丛一丛的
      trees.push({ x, z, s: 2.4 + R() * 2.6, type: isl.kind === 'sand' ? 'round' : R() < 0.8 ? 'conifer' : 'round' });
    }
    if (isl.kind === 'sand') {   // 沙滩岛的树（2026-12-24 第十三批）：以前一棵棵隔开、大小差不多，像摆的模型 → 三五成群，一群里一两棵高的、几棵矮的
      const Q = rng(8823), G = []; for (const t of trees) { if (G.length < 9 && !G.some((g) => dhypot(g.x - t.x, g.z - t.z) < 46)) G.push({ x: t.x, z: t.z, n: 0, a: Q() * 6.283 }); }
      trees.forEach((t, k) => { let g = G[0], b = 1e9; for (const o of G) { const d = dhypot(o.x - t.x, o.z - t.z) + 26 * Math.max(0, o.n - 4); if (d < b) { b = d; g = o; } } const i = g.n++; for (let q = 0; q < 12; q++) { const a = g.a + i * 2.4 + Q() * 0.9, r = i === 0 ? 0 : 2.6 + 1.5 * Math.sqrt(i) + 2.2 * Q(), x = g.x + dcos(a) * r * 1.35, z = g.z + dsin(a) * r; if (isletH(isl, x, z, true) < 1.7) continue; t.x = x; t.z = z; break; } t.s = i === 0 ? 4.9 + 1.0 * Q() : i === 1 ? 3.7 + 1.1 * Q() : 1.5 + 1.9 * Q(); });
    }
    const toCity = datan2(IC.z - isl.z, IC.x - isl.x);
    const edge = (ang, f) => { const r = isletShoreR(isl, ang) * f; return [isl.x + dcos(ang) * r, isl.z + dsin(ang) * r]; };
    if (isl.id === 'labyrinth') {   // 迷宫柱脚下朝南的整队平台
      const PV = PILLARS[isl.v], a = datan2(IC.z - PV.z, IC.x - PV.x);
      const rp = footR(PV) + 22;   // 紧贴柱脚
      huts.push({ x: PV.x + dcos(a) * rp, z: PV.z + dsin(a) * rp, w: 34, d: 24, yaw: a + Math.PI / 2, kind: 'platform' });
    }
    if (isl.id === 'conifer') {     // 湖边小木屋 + 小码头
      const [x, z] = edge(toCity, 0.62); huts.push({ x, z, w: 11, d: 9, yaw: toCity + Math.PI / 2, kind: 'cabin' });
      const [dx, dz] = edge(toCity, 1.02); huts.push({ x: dx, z: dz, w: 3, d: 14, yaw: toCity + Math.PI / 2, kind: 'dock' });
    }
    out.push({ ...isl, trees, huts });
  }
  return out;
}

// ---------- 船：湖上的帆船、等船码头和水门港口系着的小船 ----------
const LAB0 = { id: 'labyrinth', x: 2050, z: -560, R: 380, H: 120, seed: 13, kind: 'rock' };   // 放大以前的迷宫岛：只用来让帆船照旧抽到同样的位置
const ROCK0 = { 'rock-a': 30, 'rock-b': 40, 'rock-c': 34, 'rock-d': 30, 'rock-e': 16, 'rock-f': 20, 'rock-g': 36, 'rock-h': 26 };   // 重做以前的高度：只给帆船照旧抽位置用
const groundOld = (x, z) => { let h = islandH(x, z); for (const q of ISLETS) { const i = q.v === 'low' ? LAB0 : q.id === 'conifer' ? CON0 : ROCK0[q.id] ? { ...q, H: ROCK0[q.id], old: 1 } : q; if (Math.abs(x - i.x) < i.R * 1.5 && Math.abs(z - i.z) < i.R * 1.5) h = Math.max(h, isletH(i, x, z)); } return h; };
const offLab = (x, z) => { const L = labIslet('low'), d = dhypot(x - L.x, z - L.z), need = isletShoreR(L, datan2(z - L.z, x - L.x)) + 170; return d >= need ? [x, z] : [L.x + ((x - L.x) * need) / d, L.z + ((z - L.z) * need) / d]; };   // 离岸不到 170 m 的往外挪
export function buildBoats(seed = 616) {
  const R = rng(seed), out = [];
  let tries = 0;
  while (out.filter((b) => b.sail).length < 18 && tries++ < 4000) {
    const a = R() * Math.PI * 2, rr = 250 + R() * 1900;
    const x = FLOOR_C.x + dcos(a) * rr, z = FLOOR_C.z + dsin(a) * rr;
    if (dhypot(x - FLOOR_C.x, z - FLOOR_C.z) > FLOOR_EDGE - 150) continue;
    if (dhypot(x + 2150, z + 720) < 160) continue;   // 广场、码头旁边不放帆船（照放大以前的圆心量：乱数才对得上，别的帆船一艘都不会换位置）
    if ([[0, 0], [18, 0], [-18, 0], [0, 18], [0, -18]].some(([ox, oz]) => groundOld(x + ox, z + oz) > -5)) continue;
    let [bx, bz] = offLab(x, z); { const d = dhypot(bx - CON0.x, bz - CON0.z); if (d < 250) { bx = CON0.x + ((bx - CON0.x) * 250) / d; bz = CON0.z + ((bz - CON0.z) * 250) / d; } } out.push({ x: bx, z: bz, yaw: R() * Math.PI * 2, s: 0.9 + R() * 0.7, sail: true });
  }
  for (let k = 0; k < 6; k++) {   // 等船码头两边靠着的小船（船头朝东）
    const side = k % 2 ? 1 : -1, along = 14 + Math.floor(k / 2) * 14;
    out.push({ x: PIER.x0 + along, z: PIER.z + side * (PIER.w / 2 + 4), yaw: 0, s: 0.75, sail: k === 4 });
  }
  for (let k = 0; k < 12; k++) {  // 水门两边的小港
    const side = k % 2 ? 1 : -1, along = 30 + Math.floor(k / 2) * 12;
    const x = WG.x + side * along, z = WG.z + 16 + R() * 6;
    if (groundH(x, z) > -1) continue;
    out.push({ x, z, yaw: Math.PI / 2 + (R() - 0.5) * 0.3, s: 0.75, sail: R() < 0.4 });
  }
  return out;
}
