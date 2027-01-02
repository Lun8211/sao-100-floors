// hallplan.js — 守层王的房间「森林水上大教堂」的图纸（2026-12-27）
//   所有位置、尺寸都写在这里；石头（hallcath.js）、森林（hallwild.js）、主角、引擎都照这一份，才拼得起来。不能引用 three；node 和 Worker 也要读
//   座标（米）：打斗正中间＝原点、水面 y＝0、大门在 (0, 0.42, 150) 朝 −Z。平面是十字形：中间一个大方厅，前面（−Z）一条长长的中殿，左右（±X）两条横厅；大门那边（＋Z）只有一面墙
const { PI, sin, cos, sqrt, abs, max, min, floor, hypot, round, tan } = Math;
export const TAU = PI * 2, H9 = PI / 2;
export const mix = (a, b, t) => a + (b - a) * t, cl = (x, a = 0, b = 1) => min(b, max(a, x));

// ───────── 一、大小 ─────────
export const L = 174;                       // 柱子中线：离中轴 174 米（中殿、横厅都是 348 米宽）
export const BW = 200 / 3;                  // 一间多宽（柱子到柱子 66.67 米）
export const END = -374;                    // 最前面那道墙（内面）
export const TX = L + BW * 2.5;             // 左右横厅尽头那道墙的内面（340.67）
export const GZ = 158;                      // 大门那道墙的内面
export const AD = 54;                       // 侧廊多深：侧廊外墙的内面在 L + AD ＝ 228
export const WALL_T = 3.6;                  // 看不到的外侧不画；玻璃最多退到内面后面 3.6 米
export const SP = 272, HT = 188;            // 拱从多高开始弯、弯上去几米（最高 460）
export const EY = SP + HT + 6;              // 466＝灯塔底（方厅天花板）
export const LANT = { r: 108, y0: EY, y1: 622, top: 668, hw: 108 * tan(PI / 8) };   // 八角灯塔：内切圆半径、底、墙顶、尖顶；hw＝一面的半宽
export const ROOM = { x0: -344.5, x1: 344.5, z0: -378, z1: 232, y1: 672 };           // 整间最外面

// ───────── 二、场地规矩（跟打王绑在一起，不能动）─────────
export const DROP = { from: [0, 338, -52], to: [0, 0, 13], r: 14 };                  // 王掉下来的斜线，14 米内不能有东西
export const FREE = { r: 118, y: 60, float: 40 };                                    // 离原点 118 米内、60 米以下什么都不能有；浮在水上的小东西要离中心 40 米外
export const WALK = 146;                                                             // 人能走到离原点 146 米
export const HERO = { x0: -128, x1: 128, z0: -360, z1: -214, y0: -0.6, y1: 400 };    // 留给主角的空地（宽 256、深 146、高 400）：别的东西都不能放进来（两边上面的拱顶本来就比 400 米低，照 VH 让开）；离墙 14 米留给墙上的石像
export const SEE = { from: [0, 4.4, 139], to: [0, 40, -138], fov: 64 };              // 第一眼

// ───────── 三、柱子 ─────────
//   [x, z, 哪一种]：cross＝方厅四个角、nave＝中殿、arm＝横厅、end＝贴在最前面那道墙上的半根
export const PZ = [-L - BW, -L - BW * 2], PX = [L + BW, L + BW * 2], CX = 166;
export const PIERS = [
  ...[-1, 1].flatMap((s) => [-1, 1].map((t) => [s * CX, t * CX, 'cross'])),
  ...[-1, 1].flatMap((s) => PZ.map((z) => [s * L, z, 'nave'])),
  ...[-1, 1].flatMap((s) => [-1, 1].flatMap((t) => PX.map((x) => [s * x, t * L, 'arm']))),
  ...[-1, 1].map((s) => [s * L, END, 'end']),
];
export const PIER = { r: 13.5, foot: 18, seg: [0, 30, 122, SP], cap: SP - 16 };       // 柱身外圈半径（连细柱）、石座半径（高 12 米以下）、分三段的高度、柱头从多高开始张开
export const pierR = (y) => (y < 3.6 ? 18 : y < 12 ? 16 : 13.5);                    // 根、藤要贴着长，用这个

// ───────── 四、墙的一间（中殿、横厅都一样；local x 沿着墙、z＋朝房间里、y 往上）─────────
export const BAYS = [   // [墙面中心 x, z, 正面朝哪, 半宽]：full＝整间、half＝横厅尽头那半间
  ...[-1, 1].flatMap((s) => [0, 1, 2].map((i) => [s * L, -L - BW * (i + 0.5), -s * H9, BW / 2])),
  ...[-1, 1].flatMap((s) => [-1, 1].flatMap((t) => [0, 1].map((i) => [s * (L + BW * (i + 0.5)), t * L, t > 0 ? PI : 0, BW / 2]))),
  ...[-1, 1].flatMap((s) => [-1, 1].map((t) => [s * (L + BW * 2.25), t * L, t > 0 ? PI : 0, BW / 4])),
];
export const BAY = {
  arch: { hw: 18.5, ys: 72, top: 104 },      // 底下的大深拱（通到侧廊）：半宽、起拱、尖顶
  ledge: [119, 163],                         // 两道凸出来的横线脚（可以长苔、挂藤）：凸出 7 米
  tri: [122, 158],                           // 小拱廊（一排细柱和石像）
  win: { hw: 19, y0: 172, ys: 240, top: 272.9 },   // 大彩窗：四条长窗＋三个小圆窗
  eye: { y: 312, r: 13 },                    // 大彩窗上面的圆窗
  half: { off: 6.7, hw: 7.5, y0: 172, ys: 256, top: 269 },   // 横厅尽头那半间：一扇瘦长窗，往尽头墙那边偏 6.7 米（柱子才不会挡住）
  face: 5,                                   // 所有墙的石头面在墙线前面 5 米；玻璃在墙线后面（窗洞很深，光柱才切得出边）
  roof: [112, 150],                          // 侧廊的斜屋顶：外墙那边 112 米、靠中殿这边 150 米（比大彩窗的窗台低，阳光才进得来）
};

// ───────── 五、圆窗 ─────────
export const ROSE = {
  side: { r: 98, y: 286 },                   // 左右横厅尽头：太阳穿过它，整朵印在打斗场的水面上
  front: { r: 130, y: 258 },                 // 正前方（主角的光环，自己发亮，太阳照不到）
  gate: { r: 78, y: 292 },                   // 大门上面：天光从这里斜斜照到方厅
};

export const LOWS = {   // 大圆窗下面一排长窗
  side: { x: [-84, -56, -28, 0, 28, 56, 84], hw: 8, y0: 62, ys: 138, top: 151.9 },
  gate: { x: [-46, -23, 0, 23, 46], hw: 7, y0: 96, ys: 176, top: 188.1 },
};

// ───────── 六、拱顶 ─────────
const RV = hypot(L, BW / 2);
export const bend = (s) => sqrt(max(0, 4 - (s + 1) ** 2)) / 1.7320508;
export const VD = (d) => SP + HT * bend(max(0, 1 - d / RV));                         // 离柱子中心 d 米的地方，扇形拱顶多高
// 天花板的洞：[x, z, 半径]。天光往 (−120, −356, −160) 走，括号里是落在哪
export const HOLES = [
  [58, -196, 15],                            // 中殿第一间 → 从 440 米斜斜穿过主角头上（z −290 时在 235 米高），最后打在前墙 36 米高的地方
  [-92, -274, 22],                           // 中殿第二间左边 → 打在大钟九点钟那一段金圈和左老树抱上去的枝（x −145、y 270）
  [0, -212, 20],                             // 中殿第一间中间 → 打在大钟左下、往下传的那串齿轮（x −100、y 150）
  [62, -338, 15],                            // 中殿最里面 → 贴着钟面往下扫，照亮顶上偏右的齿（x 56、y 405）
  [246, 42, 16],                             // 右横厅 → 落在 (97, −156) 的水面
  [212, 112, 11],                            // 右横厅靠门 → 落在 (77, −68)，打斗圈的边上
  [-214, 92, 15],                            // 左横厅 → 落在左边尽头墙 38 米高（树上）
  [-262, -40, 11],                           // 左横厅 → 左边尽头墙 209 米高（大圆窗下半截）
];
const nearP = (u) => { const q = max(0, round((u - L) / BW)); return L + q * BW; };     // u＝沿着中殿或横厅走的距离：最近的那根柱子
// 这个地方天花板的底面多高（不管洞）；房间外面回 0
export const VH = (x, z) => {
  const ax = abs(x), az = abs(z);
  if (ax <= L && az <= L) { if (z > GZ) return 0; const q = max(ax, az, (ax + az) * 0.70711); return q < LANT.r ? mix(LANT.top, LANT.y1, q / LANT.r) : EY; }
  if (z < -L && ax <= L && z >= END) return VD(hypot(L - ax, -z - nearP(-z)));
  if (ax > L && az <= L && ax <= TX) return VD(hypot(L - az, ax - min(nearP(ax), L + BW * 2)));
  const d = z < -L && ax > L && ax <= L + AD && z >= END ? ax - L : ax > L && az > L && az <= L + AD && ax <= TX ? az - L : -1; return d < 0 ? 0 : mix(BAY.roof[1], BAY.roof[0], d / AD);   // 侧廊
};
// 横过中殿、横厅的大肋：起点柱子、终点柱子（可以缠藤）；ribAt(哪一条, 0～1) → [x, y, z]
export const RIBS = [...PZ.map((z) => [[-L, z], [L, z]]), ...[-1, 1].flatMap((s) => PX.map((x) => [[s * x, -L], [s * x, L]]))];
export const ribAt = ([a, b], t) => { const x = mix(a[0], b[0], t), z = mix(a[1], b[1], t); return [x, VD(min(hypot(x - a[0], z - a[1]), hypot(x - b[0], z - b[1]))) - 3, z]; };

// ───────── 七、每一扇窗（引擎、森林都查这张表）─────────
//   at＝玻璃中心、n＝往房间里的方向 [x, z]、hw＝半宽、y＝[窗台, 顶]、r＝圆窗半径；sun＝哪一道阳光穿得过（0 右边金光、1 左边冷光、2 天花板的天光、−1 都照不到，只有自己发亮）
const nOf = (a) => [round(sin(a)), round(cos(a))], sunOf = ([x, z]) => (x < 0 ? 0 : x > 0 ? 1 : z < 0 ? 2 : -1);
export const WINS = [
  ...BAYS.flatMap(([x, z, a, hw], i) => { const n = nOf(a), sun = sunOf(n), g = [x - n[0] * 1.2, z - n[1] * 1.2], half = hw < BW / 3, w = half ? BAY.half.hw : BAY.win.hw; if (half) g[0] += Math.sign(x) * BAY.half.off; return [{ id: 'win' + i, kind: 'high', at: [g[0], (BAY.win.y0 + BAY.win.top) / 2, g[1]], n, hw: w, y: [BAY.win.y0, half ? BAY.half.top : BAY.win.top], sun }, ...(half ? [] : [{ id: 'eye' + i, kind: 'eye', at: [g[0], BAY.eye.y, g[1]], n, r: BAY.eye.r, y: [BAY.eye.y - BAY.eye.r, BAY.eye.y + BAY.eye.r], sun }])]; }),
  ...[-1, 1].map((s) => ({ id: s > 0 ? 'roseR' : 'roseL', kind: 'rose', at: [s * (TX + 3), ROSE.side.y, 0], n: [-s, 0], r: ROSE.side.r, y: [ROSE.side.y - ROSE.side.r, ROSE.side.y + ROSE.side.r], sun: s > 0 ? 0 : 1 })),
  { id: 'roseF', kind: 'rose', at: [0, ROSE.front.y, END - 3], n: [0, 1], r: ROSE.front.r, y: [ROSE.front.y - ROSE.front.r, ROSE.front.y + ROSE.front.r], sun: -1 },
  { id: 'roseG', kind: 'rose', at: [0, ROSE.gate.y, GZ + 3], n: [0, -1], r: ROSE.gate.r, y: [ROSE.gate.y - ROSE.gate.r, ROSE.gate.y + ROSE.gate.r], sun: 2 },
  ...[-1, 1].flatMap((s) => LOWS.side.x.map((q, i) => ({ id: 'low' + (s > 0 ? 'R' : 'L') + i, kind: 'high', at: [s * (TX + 1.2), (LOWS.side.y0 + LOWS.side.top) / 2, q], n: [-s, 0], hw: LOWS.side.hw, y: [LOWS.side.y0, LOWS.side.top], sun: s > 0 ? 0 : 1 }))),
  ...LOWS.gate.x.map((q, i) => ({ id: 'lowG' + i, kind: 'high', at: [q, (LOWS.gate.y0 + LOWS.gate.top) / 2, GZ + 1.2], n: [0, -1], hw: LOWS.gate.hw, y: [LOWS.gate.y0, LOWS.gate.top], sun: 2 })),
  ...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU, n = [-sin(a), -cos(a)]; return [[486, 536], [560, 604]].map((y, j) => ({ id: 'lant' + i + '_' + j, kind: 'lant', at: [sin(a) * (LANT.r + 1.2), (y[0] + y[1]) / 2, cos(a) * (LANT.r + 1.2)], n, hw: 33, y, sun: -120 * n[0] - 160 * n[1] > 60 ? 2 : n[0] < -0.5 ? 0 : n[0] > 0.5 ? 1 : -1 })); }).flat(),
];
export const TOPS = HOLES.map(([x, z, r], i) => ({ id: 'hole' + i, kind: 'hole', at: [x, VH(x, z), z], r, sun: 2 }));   // 天花板的洞（没有玻璃）

// ───────── 八、大门、下水的石阶 ─────────
export const GATE = { x: 0, z: 150, y: 0.42, hw: 6.5, spring: 14, top: 23 };          // 大门洞（门板在别处做好了，大小不能改）
export const STAIR = { z0: 138.4, n: 5, d: 1.35, h: 0.144, w: 26 };                   // 从水里走上来的石阶：第一阶的 z、几阶、每阶多深多高、半宽（跟 roomcfg.js 的 LAKE.DRY 一样）

// ───────── 九、放东西的地方 ─────────
export const FIRES = [[130, -60], [130, 60], [82, 124], [150, -188], [206, -136], [206, 136], [292, -128], [292, 128]].flatMap(([x, z]) => [[-x, z], [x, z]]);   // 大火盆（水里立起来的石座，座子半径 4.4、火约 15 米高）
export const STANDS = [[122, -22], [122, 22], [106, 78], [106, -78], [62, 128], [140, -108], [176, -60], [176, 60]].flatMap(([x, z]) => [[-x, z], [x, z]]);         // 立在水里的铁烛台（座子半径 1.8、高 11 米）
export const CHANDS = [[112, -180], [250, 0], [262, 96], [262, -96]].flatMap(([x, z]) => [[-x, z], [x, z]]).map(([x, z]) => [x, z, abs(x) < 200 ? 100 : z === 0 ? 236 : 262, 30]);   // 吊灯 [x, z, 大圈的下缘多高, 半径]：前面那一对放低，一左一右守着大圆窗（下面骑士头顶 100 米、墙上的树枝 168 米，中间是空的）
export const KNIGHTS = [[124, -150, -0.62], [118, 128, -2.35]].flatMap(([x, z, a]) => [[-x, z, -a], [x, z, a]]);   // 石骑士（连座 105 米高、座子半径 20）[x, z, 脸朝哪]
//   挡人的圆 [x, z, 半径, 哪一件]（人只走得到离原点 146 米，再外面的不用列）
export const POSTS = [[-4.5, 132.5], [4.5, 132.5], [-4.5, 118], [4.5, 118]];                // 大门口水里两对教学石灯（位置跟 lesson.js 的 POST 一样，不能改；人从中间走过去，半径 0.6 米以内）
export const OBS = [...POSTS.map(([x, z], i) => [x, z, 0.6, '石燈' + i]), ...FIRES.map(([x, z], i) => [x, z, 4.6, '火盆' + i]), ...STANDS.map(([x, z], i) => [x, z, 1.9, '烛台' + i]), ...KNIGHTS.map(([x, z], i) => [x, z, 20.5, '石骑士' + i])].filter(([x, z, r]) => hypot(x, z) - r < WALK + 2);
//   可以挂藤的点 [x, y, z, 最长几米, 往房间里的方向 x, z]：墙的两道横线脚、柱头、方厅拱边（都避开了王掉下来的线和主角的空地）
export const HANGS = [
  ...BAYS.flatMap(([x, z, a, hw]) => BAY.ledge.flatMap((y) => [-0.66, 0, 0.66].map((u) => [x + cos(a) * u * hw + sin(a) * 7, y - 1, z - sin(a) * u * hw + cos(a) * 7, y - 40, round(sin(a)), round(cos(a))]))),
  ...PIERS.filter((p) => p[2] !== 'end').flatMap(([x, z]) => { const l = hypot(x, z), q = [-x / l, -z / l]; return [[x + q[0] * 18, SP - 3, z + q[1] * 18, 150, ...q]]; }),
  ...[-1, 1].flatMap((s) => [0.80, 0.90].flatMap((k) => [[s * k * (L - 18), VD(L - k * L) - 12, -L + 9, 120, 0, 1], [s * (L - 9), VD(L - k * L) - 12, -k * (L - 18), 120, -s, 0], [s * (L - 9), VD(L - k * L) - 12, k * (L - 18), 120, -s, 0]])),
];
export const SILLS = BAYS.map(([x, z, a, hw]) => ({ x, z, a, hw: min(hw, BAY.win.hw), y: BAY.win.y0, out: 6 }));   // 大彩窗的窗台：往房间里凸 6 米，可以长蕨

// ───────── 十、灯亮的次序：第几拍亮（0＝大门口、12＝最前面；旁边的比中间晚一点）─────────
export const beat = (x, z) => cl((GZ - z) / (GZ - END) * 11 + max(0, abs(x) - 120) / 220 * 1.6, 0, 12);

// ───────── 摆放：零件自己的座标 x 往右、y 往上、z 朝着看的人；a＝正面朝哪（0＝朝 ＋Z、PI＝朝 −Z、−PI/2＝朝 −X）─────────
export const place = (x, z, a = 0, y = 0) => [[cos(a), 0, -sin(a)], [0, 1, 0], [sin(a), 0, cos(a)], [x, y, z]];
void floor;
