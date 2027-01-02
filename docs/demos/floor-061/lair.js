// lair.js — 第 61 层守层王的房间「森林大教堂」（2026-12-27）
//   十字形的哥特大教堂，长六百多米、拱顶四百六十米，整间地面是一片镜子一样的浅湖，被森林长满
//     图纸 hallplan.js、零件 hallcath／hallwild／主角（hallset.js 说现在用哪几支）、拼装 lairgeo.js、材质 lairrock.js、窗光 lairsun.js、灯火 hallfire.js、打碎 hallbreak.js、房间多大 roomcfg.js
//   · 不用 three.js 的灯：每一样东西都呼叫同一段 lairLight（收到多少光）和 lairFog（隔着多少雾）。王和人物也接这两段，才会像站在同一间房里
//   · 光从哪来：右边大圆窗和高窗的金光、左边高窗的冷光、天花板破洞的天光，三道都是真的照进来（石头会挡、彩玻璃会染色）；灯火从大门口一路往里亮；弹来弹去的光记在空气的格子里
//   · 座标：打斗正中间是原点、水面 y＝0、大门在 +Z、王一开始站在 z＝KING＋2 那里脸朝 +Z；MID＝招式连播从哪算起；单位是米
//   · lairData()＝只算形状和表（可以在另外一条线算，geow.js 的 lair）；buildLair()＝做成看得见的东西
import { floorFetch } from './files.js';
import * as THREE from 'three';
import { buildRift, RIFT_GLSL, RIFT_LIT } from './rift.js';
import { SCAR_GLSL, buildScars } from './scar.js';
import { buildWave } from './wave.js';   // 湖面真的水波
import { cells, pick, Marks } from './cells.js'; import { startLod } from './lod.js'; import { buildTurn } from './clockwork.js';
import { roomGeo } from './lairgeo.js'; import { ROCK_VS as rockVS, rockFS, ENV_GLSL, PRE_FS } from './lairrock.js'; import { buildFire } from './hallfire.js';
import { BOX, BOX_GLSL, LAKE, SUNS, rUV, rW } from './roomcfg.js'; import { SUN_GLSL, NS, buildSun } from './lairsun.js'; import { leafTexture } from './leaftex.js';
import { PIECE_GLSL, PIECE_VS } from './rubble.js';

// 墙在多远、多高、湖多大、石头比水高多少、水多深；王平常站的地方往大门移几米、离湖中心最远走到哪、往后最多退到哪；看完出场站哪；从大门进来站哪；走到哪里王会醒；走过哪里算出去；大门半宽
export const LAIR = { WALL: 150, H: 340, POOL: 131, RING: 150, STONE: 0.42, DEPTH: LAKE.DEPTH, MID: 33, KING: 13, ROAM: 106, BACK: -76, SPAWN: [0, 86], IN: [0, 138.5], WAKE: 118, EXIT: 145.5, GATE: 5, LEAF: 150, GSIZE: 13 };

const { PI, sin, cos, abs, min, max, floor, sqrt, exp, hypot, atan2 } = Math, TAU = PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const dice = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };   // 每次都一样的骰子
const F = (x) => { const s = String(+x.toFixed(4)); return /[.e]/.test(s) ? s : s + '.0'; };   // 数字写进着色器要带小数点

// ───────── 摆设的位置（捏模型、算光、挡人都看这一份）─────────
const SUN = V(...SUNS[0].dir).normalize(), SHAFT = V(...SUNS[2].dir).normalize();   // 右边大圆窗的阳光往哪射；天花板的天光往哪射
const HOLE = { x: -SHAFT.x * 500, y: -SHAFT.y * 500, z: 13 - SHAFT.z * 500, r: 12 };     // 天光从哪个方向来（王身上的高光用）

// ───────── 给所有材质共用的光和雾 ─────────
//   光是事先在电脑上追踪好的（light/bake.py：石头会挡光、光会弹来弹去），分成三样：阳光（高窗斜斜打进来）、天光（天窗、窗外、大门外）、灯（一对一对亮；最后是玫瑰窗）
//   uLV 空气里一格一格的光（王、人、花草、瀑布、雾都查它）；uLB / uLE 石头的光影图和「光从哪边来」；uLW / uLQ 存的数字要乘多少；uLX 明暗差要压多少（真的明暗差有一百倍，全黑的地方会看不见）
//   uLG 四种光的颜色：阳光、天光、灯、玫瑰窗；uLK 阳光往哪射；uLF 没有另外画雾的时候（手机）雾的颜色
//   uLN 噪音图（红＝石头高低、绿蓝＝往哪边斜、透明＝云一样的软噪音）；uLM 地面的表（红＝角落多暗、蓝＝积水、透明＝地面多高）
//   uLH 天窗的位置和半径；uLD 天窗光柱方向；uLT 时间、阳光多亮、雾多浓、天光多亮；uLL 灯亮到第几对、玫瑰窗多亮
//   uLP / uLC 会动的发光物：0、1 由漣漪自动填，2、3 留给王；uLS 六颗看不见的球（位置＋半径）：王的身体、人站哪就填哪，水面和地上会有影子
export const LAIR_GLSL = /* glsl */`${BOX_GLSL}
${SUN_GLSL}
uniform sampler2D uLN, uLM; uniform highp sampler3D uLV;
uniform vec4 uLH, uLT, uLP[4], uLS[6], uWB, uRg;   // uWB＝窗玻璃看起来多亮、光柱多浓、大门外多亮（只管看起来，照在石头上的光不变）、灯现在几成亮（被震到会晃）
uniform vec4 uOW;   // 窗户破了几成：右边（太阳那边）、左边、前后、全部平均
uniform vec4 uFG[3];   // 王砸下来炸起来的水雾：0＝中心 x、z、往外冲的那一圈多大、多浓；1＝中间那团多宽、多高、多浓、那一圈多厚；2＝x 带多少蓝光
uniform vec3 uLD, uLK, uLC[4], uLG[4], uLW, uLQ, uLX, uLF; uniform vec2 uLL; uniform float uLod;   // uLod：花纹看清楚几级（小于 0＝更清楚；tsr.js 拼图的时候才用）
const vec3 LAIR_COLD = vec3(0.60, 0.86, 1.0), LAIR_LAMP = vec3(0.62, 0.96, 1.05);
vec4 lairMap(vec2 xz) { return textureLod(uLM, rUV(xz), 0.0); }
vec4 lairN(vec2 uv, float l) { return textureLod(uLN, uv, l); }
float lairOn(float k) { return smoothstep(0.0, 1.3, uLL.x - k) * uWB.w; }   // 第 k 对灯亮了没
// 存的数字 → 颜色。k＝三种光各乘多少（倍数、朝向、凹凸）。gSun、gSky＝这一点的阳光、天光被王挡得剩几成（带颜色），要用真影子的地方先填好
vec3 gSun = vec3(1.0), gSky = vec3(1.0);
vec3 lairCol(vec4 L, vec3 k) { L = clamp(L, 0.0, 1.0); vec3 v = pow(L.rgb, uLX) * k; return uLG[0] * gSun * (v.x * uLT.y) + uLG[1] * gSky * (v.y * uLT.w) + mix(uLG[2], uLG[3], smoothstep(0.77, 0.86, L.a)) * (v.z * lairOn(L.a * 11.0)); }
vec4 lairAir(vec3 P) { return textureLod(uLV, rUVW(P), 0.0); }
// 窗户和天花板照进来的光（lairsun.js）：这一点收到多少、什么颜色（不管表面朝哪）
vec3 lairSun(vec3 P) { vec3 c = vec3(0.0); for (int i = 0; i < NSUN; i++) c += wlAt(i, P, vec2(0.0), 0.5, 0.45) * uSC[i]; return c * uLT.y; }
vec3 lairOct(vec2 e) { e = e * 2.0 - 1.0; vec3 v = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (v.z < 0.0) v.xy = (1.0 - abs(v.yx)) * vec2(v.x < 0.0 ? -1.0 : 1.0, v.y < 0.0 ? -1.0 : 1.0); return normalize(v); }
// 王的真影子（shadow.js）：两张图＝从太阳、从放招最亮那盏灯看过去，王挡掉几成（rgb）、挡住的东西多远 × 挡掉几成（a）。回传光剩几成（翅膀底下带颜色）
//   uS0（太阳）、uS2（穹顶洞口的天光）：0、1、2＝怎么投到图上，3＝x 多浓（0＝没开）、y 边边多软；uS1（放招的灯）：一样，w＝灯在哪，3＝x 多浓、y 多软、z 圆盘放多大、w 灯旁边几米不算
uniform sampler2D tS0, tS1, tS2; uniform vec4 uS0[4], uS1[4], uS2[4];
vec3 shTake(sampler2D t, vec2 u, float d, float k, float far) {   // d＝离灯几米；先看一大块平均挡在多远 → 算边边该多糊 → 再拿糊好的那一层。far＝1 平行光、0 灯（越近的东西影子放得越大）
  if (u.x < 0.0 || u.y < 0.0 || u.x > 1.0 || u.y > 1.0) return vec3(1.0); vec4 a = textureLod(t, u, 4.0); float o = (a.r + a.g + a.b) * 0.3333; if (o < 0.002) return vec3(1.0);
  float z = a.a / o, w = max(d - z, 0.0) * k * mix(1.0 / max(z * d, 1.0), 1.0, far); return 1.0 - textureLod(t, u, clamp(log2(max(w, 1.0)), 0.0, 7.0)).rgb * smoothstep(0.35, 1.5, d - z); }
vec3 kingSun(vec3 P) { if (uS0[3].x <= 0.0) return vec3(1.0); vec4 p = vec4(P, 1.0); return mix(vec3(1.0), shTake(tS0, vec2(dot(uS0[0], p), dot(uS0[1], p)), dot(uS0[2], p), uS0[3].y, 1.0), uS0[3].x); }
vec3 kingSky(vec3 P) { if (uS2[3].x <= 0.0) return vec3(1.0); vec4 p = vec4(P, 1.0); return mix(vec3(1.0), shTake(tS2, vec2(dot(uS2[0], p), dot(uS2[1], p)), dot(uS2[2], p), uS2[3].y, 1.0), uS2[3].x * 0.85); }
vec3 kingLamp(vec3 P) { if (uS1[3].x <= 0.0) return vec3(1.0); vec3 e = P - vec3(uS1[0].w, uS1[1].w, uS1[2].w); float l = length(e) + 0.01; vec3 q = vec3(dot(uS1[0].xyz, e), dot(uS1[1].xyz, e), dot(uS1[2].xyz, e)) / l; if (q.z < -0.75) return vec3(1.0); return mix(vec3(1.0), shTake(tS1, q.xy / (1.0 + q.z) * uS1[3].z + 0.5, l, uS1[3].y, 0.0), uS1[3].x); }
float lum3(vec3 c) { return dot(c, vec3(0.3333)); }
// 六颗球挡住的阳光：从 P 往太阳那边看，有没有被王或人挡到（有真影子的时候，王那五颗就不用了）
float lairMan(vec3 P) { if (uLS[5].w <= 0.0) return 1.0; vec3 q = uLS[5].xyz - P; float t = max(0.0, -dot(q, uLK)); return mix(1.0, smoothstep(0.45, 1.25, length(q + uLK * t) / (uLS[5].w * (1.0 + t * 0.02))), 0.88 * step(0.001, t)); }   // 只有人挡的
float lairShade(vec3 P) {
  float s = uS0[3].x > 0.0 ? lum3(kingSun(P)) : 1.0; if (dot(P.xz, P.xz) > 22500.0) return s;
  for (int i = uS0[3].x > 0.0 ? 5 : 0; i < 6; i++) { if (uLS[i].w <= 0.0) continue; vec3 q = uLS[i].xyz - P; float t = max(0.0, -dot(q, uLK)); float r = length(q + uLK * t) / (uLS[i].w * (1.0 + t * 0.02)); s *= mix(1.0, smoothstep(0.45, 1.25, r), 0.88 * step(0.001, t)); }
  return s;
}
// 放招的光（lairgi.js 每一格算好的）：照到四周、被柱子挡住、弹到旁边
uniform sampler2D tGA; uniform vec4 uGI, uWF, uGL[3]; uniform vec3 uGC[3];   // uGI：x 开着没、y 弹光多亮、z 雾吃多少、w 王吃多少；uGL＝最亮三盏灯（位置、多大）；uGC＝颜色
vec4 giAir(vec3 P) {   // 空气里 P 这一点：rgb＝弹来的光（加第二、三盏），a＝看不看得到最亮那盏
  vec3 q = clamp(vec3(P.x / 380.0 + 0.5, pow(clamp(P.y / 170.0, 0.0, 1.0), 0.55), P.z / 380.0 + 0.5) * vec3(48.0, 20.0, 48.0), vec3(0.5), vec3(47.5, 19.5, 47.5)); float k = q.y - 0.5, a = floor(k), b = min(a + 1.0, 19.0);
  vec2 o = abs(P.xz); float far = smoothstep(262.0, 188.0, max(o.x, o.y)) * smoothstep(230.0, 165.0, P.y); return mix(textureLod(tGA, (vec2(mod(a, 5.0), floor(a / 5.0)) * 48.0 + q.xz) / vec2(240.0, 192.0), 0.0), textureLod(tGA, (vec2(mod(b, 5.0), floor(b / 5.0)) * 48.0 + q.xz) / vec2(240.0, 192.0), 0.0), k - a) * vec4(vec3(far), mix(0.7, 1.0, far)); }
float giSweep(float l) { float x = (l - uWF.x) / uWF.y; return uWF.z <= 0.0 ? 1.0 : 1.0 + uWF.z * (x > 0.0 ? exp(-x * x * 6.0) : exp(x * 1.1)); }   // uWF：光现在扫到几米、那一圈多厚、多亮（前面齐、后面拖一点尾巴）
vec3 giLit(vec3 P, vec3 N) {   // 朝 N 的面收到多少放招的光
  if (uGI.x <= 0.0) return vec3(0.0); vec4 g = giAir(P); vec3 d = uGL[0].xyz - P; float q = dot(d, d), l = sqrt(q) + 0.01, s = min(0.6, 0.30 * uGL[0].w / l); return g.rgb * (0.85 + 0.15 * N.y) + uGC[0] * kingLamp(P) * (giSweep(l) * g.a * max(0.0, (dot(d, N) / l + s) / (1.0 + s)) / (1.0 + q / (uGL[0].w * uGL[0].w))); }
// 空气里 P 这一点、朝 N 的面收到多少光。vis＝阳光再打几折，ao＝角落多暗
vec3 lairLit0(vec3 P, vec3 N, float vis, float ao) {   // lairLit0＝不含放招的光（自己另外算那几盏灯的东西用：水花、王）
  vec3 c = lairCol(lairAir(P), uLW * vec3(0.80 + 0.20 * N.y, 0.85 + 0.35 * N.y, 0.80 + 0.14 * N.y) * ao);
  if (vis > 0.0) for (int i = 0; i < NSUN; i++) { vec3 q = wlAt(i, P, vec2(0.0), 0.8, 0.45); if (q.r + q.g + q.b < 0.004) continue; q *= uSC[i] * (i == 0 ? gSun : i == 2 ? gSky : vec3(1.0)) * (uLT.y * vis * (0.16 + 0.95 * max(0.0, -dot(N, uSK[i])))); c += q / (1.0 + 0.30 * uOW.w * max(q.r, max(q.g, q.b))); }   /* 窗户没了：太阳直接照到的地方压一压，白色的壳和翅膀才看得到花纹 */
  for (int i = 0; i < 4; i++) { if (uLC[i].x + uLC[i].z < 0.002) continue; vec3 e = uLP[i].xyz - P; float q = dot(e, e); c += uLC[i] * (max(0.0, dot(N, e) / sqrt(q + 0.01) * 0.65 + 0.35) / (0.4 + q / max(uLP[i].w, 0.05))); }
  return c;
}
vec3 lairLit(vec3 P, vec3 N, float vis, float ao) { return lairLit0(P, N, vis, ao) + giLit(P, N) * ao; }
// 王、人物用这个就好
vec3 lairLight(vec3 P, vec3 N) { return lairLit(P, N, 1.0, 1.0); }
// 隔着雾：贴近水面浓、越高越稀（直接用公式算出整条视线总共穿过多少雾）。雾自己发的光另外画（haze.js），这里只管东西变淡
vec3 lairFog(vec3 col, vec3 P, vec3 cam) {
  vec3 v = P - cam; float L = length(v), dy = v.y / max(L, 1e-3); dy = abs(dy) < 1e-3 ? 1e-3 : dy; float ya = clamp(cam.y, -2.0, 400.0), yb = ya + dy * L;
  float od = uLT.z * (0.0040 * 13.0 / dy * (exp(-ya / 13.0) - exp(-yb / 13.0)) + 0.0010 * L);
  if (uFG[1].z > 0.0005) {   // 中间那一大团水雾：视线穿过一颗软软的椭圆球，总共穿过多少可以直接用公式算
    vec3 k = 1.0 / vec3(uFG[1].x, uFG[1].y, uFG[1].x), a = (cam - vec3(uFG[0].x, 0.0, uFG[0].y)) * k, d = v * k; float m = max(length(d), 1e-4), b = dot(a, d) / m; vec2 e = vec2(m + b, b); e = sign(e) * sqrt(1.0 - exp(-1.273 * e * e)); od += uFG[1].z * 0.9 * exp(-max(0.0, dot(a, a) - b * b)) * 0.886 * (e.x - e.y) * L / m; }
  return mix(uLF * uLT.w, col, exp(-max(od, 0.0)));
}
`;

const NOISE_VS = /* glsl */`varying vec3 vP, vN; varying vec2 vU; varying vec4 vA;`;
const OUT = /* glsl */`
#include <tonemapping_fragment>
#include <colorspace_fragment>`;

// ───────── 石头、钢铁、地面：同一个材质，一次画完 ─────────
//   vA：x 角落多暗、y 没用到、z 这一块自己的随机数、w 哪一种
//   0 大石块砌的墙、1 石板、2 白花岗岩（单块）、3 钢、4 湖底、5 碎石、6 大块白花岗岩砌的（桥、墙柱、拱）、8 发光（z 0＝天窗外的天、0.5＝一直亮的冷光石、1＝会一对对亮起来的灯）、9 玫瑰窗的玻璃、10 门缝透出来的光、11 外面的光（z 0＝高窗、1＝大门外）
//   vL 在光影图的哪里（小于 0＝小块石头，光直接记在点上：vLv、vDv）
const ROCK_FS = rockFS({ NOISE_VS, LAIR_GLSL, OUT, SCAR_GLSL, RIFT_GLSL, RIFT_LIT, PIECE_GLSL });   // 见 lairrock.js
const ROCK_VS = rockVS(NOISE_VS);

// ───────── 水里的夜光：王和人踩出来的紫蓝光圈、水波搅过的地方、平常慢慢漂的一大片 ─────────
//   紫光水波的亮度（2026-12-26 量过）：
//   ① 只有 30 个位子，王一秒踩 12 圈，每圈平均 2.35 秒就被新的挤掉 → 64 个位子，挑最暗的让位；每圈的大小、颜色先在 JS 算好，着色器只算「离这一圈多远」，圈多了也不慢
//   ② 省力的「拼图」（tsr.js）只画四分之一的点（打王时更少），水面的花样自己会动、拼不回来 → 夜光单独画在细节层，主画面那边就不画（uGlo＝0）
//   ③ 省显卡（780M、4K，量过：整个用 4K 算要 4.9 毫秒）：圈和浪很柔，先用四分之一大小的小图算好（glowBase）；4K 那一次只负责一颗颗亮点（spark）
//   uRA＝圆心 x、z、圈现在多大（米）、1÷圈多厚；uRB＝颜色×多亮、圈里面波纹多密；uRT＝后面拖的尾巴多短；uLRn＝现在有几圈；tWv、uWv＝水波图（wave.js）；uLA＝平常漂的多亮；uLNs＝花纹图一边几格
const GLOW_GLSL = /* glsl */`
uniform vec4 uRA[NR], uRB[NR], uWv; uniform float uRT[NR], uLA, uLNs; uniform int uLRn; uniform sampler2D tWv;
${SCAR_GLSL}
// 圈＋浪＋平常漂的一大片：rgb＝颜色×多亮、a＝没有亮点的地方剩几成亮。一个画素比圈还厚的时候（很远），把圈画厚、画淡，才不会一闪一闪
vec4 glowBase(vec2 p, float dist, vec4 wv) {
  vec2 gx = dFdx(p), gy = dFdy(p); float tm = uLT.x, en = wv.a; vec3 a = vec3(0.0), b = a, c = a;
  // 圈：一圈圈往外跑，前面那圈最亮、后面拖一点尾巴；刚出来是紫的、慢慢变蓝、最后变青
  for (int i = 0; i < NR; i++) {
    if (i >= uLRn) break; vec4 q = uRA[i]; vec2 e = p - q.xy; float l = length(e), d = l - q.z; if (d * q.w > 6.0) continue; e /= max(l, 1e-3); float f = (abs(dot(e, gx)) + abs(dot(e, gy))) * 0.6, w = 1.0 / sqrt(1.0 / (q.w * q.w) + f * f), x = d * w, k = uRB[i].w;
    a += uRB[i].rgb * (exp(min(0.0, d) * uRT[i]) * smoothstep(f, -f - 1e-3, d) * 0.13 + exp(-x * x) * (w / q.w) * (0.35 + 0.65 * mix(0.318, max(0.0, sin(d * k + 1.2)), exp(-f * f * k * k)))); }
  // 水一晃，里面的夜光藻就亮，亮完慢慢熄掉；yo＝浪正在过（1）还是刚过去（0）
  if (en > 0.002) { float yo = clamp(length(wv.xy) * uWv.z * 0.9 / max(en, 0.02), 0.0, 1.0); b = mix(mix(vec3(0.06, 0.80, 0.95), vec3(0.10, 0.38, 1.0), smoothstep(0.08, 0.40, yo)), vec3(0.38, 0.22, 1.0), smoothstep(0.55, 1.0, yo) * smoothstep(0.5, 0.1, en)) * (min(en, 1.2) * smoothstep(6.0, 1.5, en) * (0.03 + 0.20 * yo)); }
  // 平常：一大片一大片很淡的夜光慢慢漂
  float cd = uLA * smoothstep(0.52, 0.80, textureGrad(uLN, p * 0.016 + vec2(tm * 0.0010, -tm * 0.0007), gx * 0.016, gy * 0.016).a) * smoothstep(120.0, 30.0, dist);
  if (cd > 0.0005) { float h = textureGrad(uLN, p * 0.055 + vec2(tm * 0.006, tm * 0.004), gx * 0.1556, gy * 0.1556).a; c = mix(vec3(0.10, 0.18, 1.0), vec3(0.06, 0.62, 0.95), h) * (cd * (0.7 + 0.3 * sin(tm * 0.6 + h * 20.0))); }
  vec3 ks = uSN > 0 ? scarHalo(p + wv.xy * 0.7) : vec3(0.0), s = a + b * 0.1667 + c * 0.1563 + ks, o = a * 0.12 + b * 0.06 + c * 0.012 + ks; return vec4(s, dot(o, vec3(1.0)) / max(dot(s, vec3(1.0)), 1e-5)); }
// 一格一颗小亮点（位置随机）；太远看不清一颗一颗时，换成平均的亮度，才不会闪。w＝一个画素跨几格
float dots(vec2 q, float w) { if (w > 0.42) return 0.055; vec2 i = floor(q), f = fract(q); vec3 h = fract(sin(vec3(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)), dot(i, vec2(419.2, 371.9)))) * 43758.5453); float d = length(f - 0.22 - 0.56 * h.xy) / (0.09 + 0.13 * h.z); return mix(exp(-d * d) * (0.4 + 1.8 * h.z * h.z), 0.055, smoothstep(0.10, 0.42, w)); }
// 亮点：gx、gy＝往右、往上一个画素，水面上走多远
float spark(vec2 p, float dist, vec2 gx, vec2 gy) {
  float tm = uLT.x, u = length(gx), v = length(gy), fw = max(u, v), l = log2(max(sqrt(u * v), 1e-5) * uLNs), hi = smoothstep(16.0, 45.0, dist), sp1 = 0.0, sp2 = 0.0; vec2 pr = mat2(0.80, 0.60, -0.60, 0.80) * p;
  if (hi < 1.0) { sp1 = textureLod(uLN, pr * 0.37 + 0.2, l - 1.434).a * (1.0 - hi); sp2 = textureLod(uLN, pr * 1.3 + tm * 0.004, l + 0.379).a * (1.0 - hi); }
  if (hi > 0.0) { vec2 w1 = textureLod(uLN, p * 0.055 + vec2(tm * 0.006, tm * 0.004), l - 2.68).gb; sp1 += textureLod(uLN, pr * 0.083 + w1 * 0.10 + 0.2, l - 3.59).a * hi; sp2 += textureLod(uLN, mat2(0.96, 0.28, -0.28, 0.96) * p * 0.217 + w1.yx * 0.22, l - 2.204).a * hi; }
  float s = sp1 * 0.55 + sp2 * 0.5; return mix(smoothstep(0.36, 0.78, s), 0.30 + 0.40 * smoothstep(0.30, 0.85, s), hi) * (0.10 + 0.9 * dots(pr * 6.0 + sp2 * 0.6, fw * 6.0) + 0.8 * dots(mat2(0.6, 0.8, -0.8, 0.6) * p * 15.0, fw * 15.0)); }
`;
// 第一步（四分之一大小的小图）：圈和浪，顺便乘好「隔着雾剩几成」
const GLOW0_FS = /* glsl */`
varying vec3 vP;
${LAIR_GLSL}
${GLOW_GLSL}
void main() { vec4 wv = texture2D(tWv, vP.xz * uWv.x + 0.5) * uWv.w, g = glowBase(vP.xz, length(cameraPosition - vP), wv); g.rgb *= lairFog(vec3(1.0), vP, cameraPosition).g - lairFog(vec3(0.0), vP, cameraPosition).g; gl_FragColor = g; }`;
// 第二步（细节层，4K）：同一片水面再画一次，小图拿来乘上亮点。前面有没有东西挡着＝查主画面的深度图（小张、每格故意偏一点点 uJt）→ 拿旁边四点照比例混，边缘才不会一格一格；上面盖着水花、雾的地方跟着变淡（tCv 的透明度：水面＝0.5，每盖一层就再乘小）
const GLOW_FS = /* glsl */`
varying vec3 vP; uniform highp sampler2D tDp; uniform sampler2D tCv, tG0; uniform vec4 uDn; uniform vec2 uJt, uG0;   // uG0＝1÷细节层多大
${LAIR_GLSL}
${GLOW_GLSL}
float eye(float d) { return uDn.x * uDn.y / (uDn.y - d * (uDn.y - uDn.x)); }
void main() {
  float z = eye(gl_FragCoord.z), dz = abs(dFdx(z)) + abs(dFdy(z)); vec2 p = vP.xz, gx = dFdx(p), gy = dFdy(p); vec4 g = textureLod(tG0, gl_FragCoord.xy * uG0, 0.0); if (max(g.r, max(g.g, g.b)) < 0.0004) discard;
  vec2 q = gl_FragCoord.xy * uDn.w + uJt - 0.5, f = fract(q); ivec2 i = ivec2(floor(q)), e = textureSize(tDp, 0) - 1; float lim = z - 0.10 - 2.0 * dz / max(uDn.w, 0.05); vec4 k = step(vec4(lim), vec4(eye(texelFetch(tDp, clamp(i, ivec2(0), e), 0).r), eye(texelFetch(tDp, clamp(i + ivec2(1, 0), ivec2(0), e), 0).r), eye(texelFetch(tDp, clamp(i + ivec2(0, 1), ivec2(0), e), 0).r), eye(texelFetch(tDp, clamp(i + ivec2(1, 1), ivec2(0), e), 0).r)));
  float on = mix(mix(k.x, k.y, f.x), mix(k.z, k.w, f.x), f.y) * clamp(textureLod(tCv, (q + 0.5) / vec2(e + 1), 0.0).a * 2.0, 0.0, 1.0); if (on < 0.004) discard;
  float sk = smoothstep(0.92, 0.62, g.a); if (sk > 0.0) sk *= 4.8 * spark(p, length(cameraPosition - vP), gx, gy);   // g.a 接近 1＝只有裂缝的柔光，不用一颗颗亮点（省 1 毫秒）
  vec3 sc = vec3(0.0); if (uSN > 0 && max(g.r, g.b) > 0.0006) { vec4 wv = textureLod(tWv, p * uWv.x + 0.5, 0.0) * uWv.w; sc = scarCore(p + wv.xy * 0.7, gx, gy, uLT.x); if (max(sc.r, sc.b) > 1e-4) sc *= lairFog(vec3(1.0), vP, cameraPosition).g - lairFog(vec3(0.0), vP, cameraPosition).g; }   // 湖底裂缝里的光（scar.js）
  gl_FragColor = vec4((g.rgb * (g.a + sk) + sc) * on, 1.0);
}`;
// ───────── 水面：整座大殿真的倒映在里面（另外画一张上下颠倒的图，bossroom.js 的 mirror）─────────
const WATER_FS = /* glsl */`
varying vec3 vP;
${LAIR_GLSL}
${GLOW_GLSL}
uniform float uRN, uGlo; uniform sampler2D tMir; uniform vec4 uMV, uCR;   // uCR＝王砸下来：x、z、哪一刻、多大力；uRN＝水珠像下雨一样落回来（0～1）；uGlo＝夜光在这里画几成；uMV＝一个画素多大、倒影有没有
// 没有倒影图的时候（手机）：算反射方向撞到哪面墙、那里是窗是墙是烛光
${ENV_GLSL}
#ifdef CUBE
uniform samplerCube tCube;   // 手机：整间房从湖心拍一圈（六面图），照视线撞到哪面墙去取，圆窗、石柱、灯火都是真的样子
vec3 env(vec3 P, vec3 R) { vec3 S = vec3(R.x < 0.0 ? -1.0 : 1.0, 1.0, R.z < 0.0 ? -1.0 : 1.0), a = max(abs(R), vec3(1e-3)); vec3 lo = vec3(-174.0, 0.0, -374.0), hi = vec3(174.0, 450.0, 158.0), t3 = (mix(lo, hi, S * 0.5 + 0.5) - P) / (S * a); float tx = t3.x, t = min(tx, min(t3.y, t3.z)); if (tx <= t && abs(P.z + R.z * tx) < 174.0) t = min((343.0 - S.x * P.x) / a.x, min(t3.y, t3.z)); vec3 h = P + R * max(t, 0.0); return lairFog(textureLod(tCube, h - vec3(0.0, 6.0, 0.0), 0.0).rgb, h, P); }
#else
vec3 env(vec3 P, vec3 R) { return lairFog(hall0(P, R, 0.0), P + R * 160.0, P); }
#endif
// 雨点打在水上：一格一滴，一圈小小的波往外跑
vec2 rainy(vec2 q, float t, float am) { vec2 i = floor(q), f = fract(q) - 0.5; vec3 h = fract(sin(vec3(dot(i, vec2(127.1, 311.7)), dot(i, vec2(269.5, 183.3)), dot(i, vec2(419.2, 371.9)))) * 43758.5453); float c = t + h.x * 7.0, n = floor(c), a = c - n; vec2 e = f - (h.yz - 0.5) * 0.45; float d = length(e), x = (d - a * 0.27) * 24.0; return e / max(d, 1e-3) * (cos(x * 1.5) * exp(-x * x) * (1.0 - a) * step(fract(sin(n * 12.9898 + h.y * 78.233) * 43758.5453), am)); }
void main() {
  vec3 E = cameraPosition - vP; float dist = length(E); vec3 Vw = E / dist; float tm = uLT.x; vec2 p = vP.xz; vec4 m = lairMap(p); float dep = 0.5 - m.a * 1.2; if (dep < -0.02 && vP.y < 0.06) discard;   // 浪抬起来的时候，贴着石台那一面也要画
  // 平常的水几乎不动，只有很小很慢的起伏（远的地方收掉，不然会闪）
  vec4 w1 = texture2D(uLN, p * 0.055 + vec2(tm * 0.006, tm * 0.004), 1.5), w2 = texture2D(uLN, p * 0.31 - vec2(tm * 0.011, -tm * 0.007), 3.6); float cl = smoothstep(60.0, 3.0, dist);
  vec2 gr = (w1.gb - 0.5) * 0.030 * smoothstep(150.0, 20.0, dist) + (w2.gb - 0.5) * 0.024 * cl; vec3 gl = vec3(0.0); vec2 pr = mat2(0.80, 0.60, -0.60, 0.80) * p;
  vec2 px1 = dFdx(p), py1 = dFdy(p);
  // 真的水波（wave.js 每一帧算好的图：往哪边斜、多高、刚刚被搅得多厉害）：水一晃，里面的夜光藻就亮，亮完慢慢熄掉
  vec4 wv = texture2D(tWv, p * uWv.x + 0.5) * uWv.w; float sl = length(wv.xy), en = wv.a, rh = smoothstep(0.30, 2.2, en); gr += wv.xy + (w2.gb - 0.5) * (0.30 * rh) * cl;
  if (uGlo > 0.0) { vec4 g = glowBase(p, dist, wv); if (g.r + g.g + g.b > 1e-4) gl = g.rgb * ((g.a + 4.8 * spark(p, dist, px1, py1)) * uGlo); if (uSN > 0) gl += scarCore(p + wv.xy * 0.7, px1, py1, tm) * uGlo; }   // 水里的夜光：电脑版另外画在细节层（上面 GLOW_FS），这里就不画
  // 白沫：被搅得很厉害的地方（大浪的浪头、王砸下来的湖心）才有，一张一张网慢慢破掉
  float fo = 0.0, ag = tm - uCR.z, bo = uCR.w > 0.0 && ag > 0.0 ? smoothstep(17.0 + 6.0 * min(ag, 4.0), 4.0, length(p - uCR.xy)) * exp(-ag * 0.34) * 0.86 * uCR.w : 0.0, cr = smoothstep(0.25, 1.5, wv.z), kf = clamp(max(max(bo, 0.62 * smoothstep(1.8, 5.5, en)), cr), 0.0, 1.0);   // cr＝浪头：越高越白
 
  if (kf > 0.004) { float l5 = log2(max(1.0, dist * 0.05)), n5 = textureLod(uLN, p * 0.075 + vec2(ag * 0.010, -ag * 0.007), l5).a, n6 = textureLod(uLN, pr * 0.24 - ag * 0.012, l5 + 1.4).a, n7 = textureLod(uLN, p * 0.83 + vec2(-ag, ag) * 0.02, l5 + 2.6).a, net = 1.0 - smoothstep(0.02, 0.15, abs(n5 - 0.5)) * smoothstep(0.02, 0.14, abs(n6 - 0.5)), fin = 1.0 - smoothstep(0.03, 0.17, abs(n7 - 0.5)); fo = clamp(smoothstep(1.0 - kf, 1.35 - kf * 0.6, net * 0.42 + n6 * 0.38 + fin * 0.42), 0.0, 1.0) * smoothstep(0.02, 0.2, kf) * (0.45 + 0.55 * fin); if (cr > 0.01) { float n8 = textureLod(uLN, vec2(dot(p, vec2(0.31, 0.22)), vP.y * 0.16 + dot(p, vec2(-0.05, 0.07)) + tm * 0.55), l5 + 1.0).a; fo = max(fo, smoothstep(0.66 - 0.42 * cr, 0.90 - 0.42 * cr, n8 * 0.55 + n7 * 0.45) * (0.70 + 0.30 * fin)); } gr += (textureLod(uLN, p * 0.16 + vec2(ag * 0.05, ag * 0.03), l5 + 1.0).gb - 0.5) * 0.9 * kf; }
  if (uRN > 0.01) { float c1 = smoothstep(60.0, 14.0, dist); gr += (rainy(p * 0.95, tm * 1.9, uRN) * 0.42 + rainy(pr * 1.7 + 3.7, tm * 2.3, uRN * 0.8) * 0.30) * c1 + (texture2D(uLN, p * 0.9 + tm * 0.21).gb - 0.5) * 0.10 * uRN; }
  float gm = length(gr); gr *= min(1.0, 1.15 / max(gm, 1e-4)); vec3 N = normalize(vec3(-gr.x, 1.0, -gr.y)), R = reflect(-Vw, N); R.y = abs(R.y) + 0.004; R = normalize(R);
  float nv = max(0.02, dot(N, Vw)), fr = 0.050 + 0.95 * pow(1.0 - nv, 3.6); 
  // 往下看得到浅浅的湖底，斜着看就是镜子
  float hw = max(0.0, wv.z), lift = smoothstep(0.20, 1.6, hw), thru = exp(-max(dep + 0.7 * hw, 0.0) * 2.4 / max(nv, 0.12)); vec4 La = lairAir(vec3(p.x, 0.6, p.y)); gSun = kingSun(vP); gSky = kingSky(vP); float shd = lairMan(vP); vec3 gw = giLit(vec3(p.x, 0.6, p.y), N), body = vec3(0.016, 0.036, 0.036) * (lairCol(La, uLW * vec3(0.42, 1.0, 0.8)) + gw);
  // 鼓起来的浪：光从后面透过来，整片变成亮亮的青绿色（以前只剩黑黑的倒影，配上白沫像豹纹）；越高越透、越斜着看越亮
  body += vec3(0.020, 0.170, 0.175) * (lairCol(La, uLW * vec3(0.8, 1.2, 0.9)) + gw) * (lift * (0.40 + 0.75 * (1.0 - nv)) * (0.75 + 0.5 * w2.a));
  // 窗户、天花板照下来的光：窗花的颜色印在水面上（水里带一点点白，光才留得住）；朝着光看有闪光，水一晃就碎成一点一点
  vec3 eS = vec3(0.0), sw = vec3(0.0); { float rn = fract(52.9829189 * fract(dot(gl_FragCoord.xy + mod(floor(tm * 60.0), 64.0) * 5.588238, vec2(0.06711056, 0.00583715)))); vec2 bend = gr * 1.6 * clamp(24.0 / dist, 0.15, 1.0); float wd = clamp(max(length(dFdx(vP.xz)), length(dFdy(vP.xz))) / uSI.w * 0.45, 1.1, 9.0);   // 远的水面一个画素盖好几米：多往旁边取一点，不会沙沙的
    for (int i = 0; i < NSUN; i++) { vec3 c = wlSoft(i, vec3(p.x + bend.x, 0.05, p.y + bend.y), rn, wd, uSI.w * 0.8); if (c.r + c.g + c.b < 0.004) continue; c *= uSC[i] * uLT.y; if (i == 0) c *= gSun * shd; else if (i == 2) c *= gSky; float g1 = max(0.0, dot(R, -uSK[i])); eS += c * (pow(g1, 2200.0) * 5.0 + pow(g1, 300.0) * 0.42 + pow(g1, 40.0) * 0.06); sw += c * -uSK[i].y; }
    if (sw.r + sw.g + sw.b > 0.004) {   // 水波把光聚成一丝丝的亮纹：两层图互相滑过去，差不多一样高的地方就是亮纹；远的用粗一点的图，不会沙沙的
      float lc = log2(max(1.0, dist * 0.045)), far = smoothstep(40.0, 170.0, dist), k1 = 1.0 - smoothstep(0.0, 0.15, abs(textureLod(uLN, p * 0.058 + vec2(tm * 0.0060, tm * 0.0043) + gr * 0.22, lc).a - textureLod(uLN, pr * 0.069 - vec2(tm * 0.0052, -tm * 0.0067) + gr * 0.22, lc).a)), k2 = 0.0;
#ifndef CUBE
      if (dist < 110.0) k2 = (1.0 - smoothstep(0.0, 0.13, abs(textureLod(uLN, p * 0.17 + vec2(-tm * 0.010, tm * 0.008), lc + 1.4).a - textureLod(uLN, pr * 0.20 + vec2(tm * 0.009, tm * 0.011), lc + 1.4).a))) * smoothstep(110.0, 25.0, dist);
#endif
      sw *= mix(0.58 + 0.95 * k1 * k1 + 0.75 * k2 * k2, 0.80 + 0.45 * k1 * k1, far); }
    float n8 = textureLod(uLN, p * 0.06 + tm * 0.002, 1.0).a; eS += sw * vec3(0.92, 1.0, 0.96) * ((0.050 + 0.040 * n8) * (0.07 + 0.93 * smoothstep(0.03, 0.34, Vw.y))); body += vec3(0.020, 0.036, 0.034) * sw; }
  float al = clamp(1.0 - (1.0 - fr) * thru, 0.03, 1.0); vec3 eR;
  if (uMV.z > 0.5) { vec2 q = gl_FragCoord.xy * uMV.xy; q.y = 1.0 - q.y; vec2 g2 = gr - wv.xy, sd = normalize(vec2(-Vw.z, Vw.x) + 1e-5), fw = -normalize(Vw.xz + 1e-5); q += vec2(-g2.x, g2.y) * vec2(0.22, 0.34) * clamp(9.0 / dist, 0.12, 1.0); vec2 wt = wv.xy / (1.0 + 1.6 * sl); q += vec2(dot(wt, sd) * (0.10 + 0.55 * abs(Vw.y)), dot(wt, fw) * 1.05) * mix(1.0, 0.40, smoothstep(10.0, 90.0, dist)); vec2 sm = vec2(0.0, mix(0.0011, 0.0034, smoothstep(6.0, 60.0, dist))); eR = vec3(0.0); for (int i = -2; i <= 2; i++) eR += textureLod(tMir, clamp(q + sm * float(i), 0.002, 0.998), 0.0).rgb * (i == 0 ? 0.32 : abs(i) == 1 ? 0.22 : 0.12); } else eR = env(vP, R);
  for (int i = 0; i < 6; i++) { if (uLS[i].w <= 0.0) continue; vec3 q = uLS[i].xyz - vP; float tt = max(0.0, dot(q, R)), d = length(q - R * tt) / uLS[i].w; if (uMV.z < 0.5) eR = mix(eR, vec3(0.010, 0.015, 0.022), smoothstep(1.15, 0.65, d) * 0.80 * step(0.01, tt)); }
  for (int i = 0; i < 4; i++) { vec3 q = uLP[i].xyz - vP; float tt = max(0.0, dot(q, R)), d = length(q - R * tt); eR += uLC[i] * (exp(-d * d * 3.5) * 0.9); }
  vec3 col = eR * (fr * 1.10) + body * (1.0 - fr) * (1.0 - thru) + gl;
  col += eS;
  if (fo > 0.0) { float f = fo * mix(0.80, 0.95, cr), n9 = smoothstep(0.30, 0.70, textureLod(uLN, vec2(p.x * 0.21 + p.y * 0.12, p.y * 0.21 - p.x * 0.12 + vP.y * 0.22 + tm * 0.3), 1.5).a); vec3 fc = (lairCol(La, uLW * vec3(0.55, 1.0, 0.95)) + sw * 0.5 + gw) * ((0.10 + 0.22 * nv + 0.26 * max(0.0, dot(N, -uLK))) * (1.0 + 1.9 * cr) * mix(1.0, 0.45 + 0.9 * n9, cr)); col = mix(col, fc / (1.0 + 0.9 * max(fc.r, max(fc.g, fc.b))) + vec3(0.004, 0.026, 0.044), f); al = mix(al, 1.0, f); }
  col = lairFog(col / al, vP, cameraPosition) * al; gl_FragColor = vec4(col, al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ───────── 瀑布、水雾、灯的光晕、小花、草叶、灰尘 ─────────
const FALLS_VS = /* glsl */`attribute vec3 aF; varying vec3 vP; varying vec3 vF; void main() { vP = position; vF = aF; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`;
const FALLS_FS = /* glsl */`
varying vec3 vP, vF; uniform float uMir, uFO[8];   // uFO：每一条瀑布还剩几成（桥墩倒了就没有了）
${LAIR_GLSL}
void main() { if (uMir > 0.5 && vP.y < 0.0) discard; float x = vF.x * 2.0 - 1.0, T = uLT.x, f = vF.y, t = sqrt(max(f, 0.0)); float sd = vF.z * 0.37;   // t＝掉了多久（越掉越快，水丝越拉越长）
  float n1 = texture2D(uLN, vec2(vF.x * 0.55 + sd, t * 0.22 - T * 0.105)).a, n2 = texture2D(uLN, vec2(vF.x * 1.9 + sd, t * 0.46 - T * 0.23)).r, n3 = texture2D(uLN, vec2(vF.x * 0.21 + sd, t * 0.12 - T * 0.06)).a;
  float e = smoothstep(1.0, 0.55 - 0.25 * f, abs(x) + (n3 - 0.5) * 0.7), a = e * smoothstep(0.30, 0.62, n1 * 0.62 + n2 * 0.42 + 0.10 * (1.0 - f)) * mix(0.95, 0.60, f) * uFO[int(vF.z + 0.5)]; if (a < 0.004) discard;
  vec3 c = lairLit(vP, normalize(vec3(-vP.x * 0.4, 6.0, 30.0)), 1.0, 1.0) * (0.42 + 0.75 * n2); gl_FragColor = vec4(lairFog(c, vP, cameraPosition), a); ${OUT} }`;
const PUFF_VS = /* glsl */`attribute vec4 iP; attribute float iS; varying vec2 vU; varying vec3 vP; varying float vK; uniform vec4 uLT;
void main() { float t = fract(uLT.x * (0.045 + 0.03 * iS) + iS * 7.3); vK = smoothstep(0.0, 0.25, t) * smoothstep(1.0, 0.45, t); vU = position.xy; vec3 c = iP.xyz + vec3(sin(iS * 40.0), 0.0, cos(iS * 40.0)) * t * iP.w * 0.9; c.y += t * iP.w * 0.55; float s = iP.w * (0.55 + 0.75 * t); vec4 mv = viewMatrix * vec4(c, 1.0); mv.xy += position.xy * s; vP = c + vec3(0.0, position.y * s, 0.0); gl_Position = projectionMatrix * mv; }`;
const PUFF_FS = /* glsl */`
varying vec2 vU; varying vec3 vP; varying float vK; uniform float uMir;
${LAIR_GLSL}
void main() { float r = length(vU); if (r > 1.0) discard; float n = texture2D(uLN, vU * 0.16 + vP.xz * 0.01 + uLT.x * 0.01).a * 0.6 + texture2D(uLN, vU * 0.42 - uLT.x * 0.013).a * 0.5; float a = vK * smoothstep(1.0, 0.15, r) * smoothstep(0.30, 0.85, n) * 0.42 * smoothstep(-0.5, 3.0, vP.y) * smoothstep(3.0, 14.0, length(cameraPosition - vP)); vec3 c = lairLit(vP, vec3(0.0, 1.0, 0.0), 1.0, 1.0) * 0.55; gl_FragColor = vec4(lairFog(c, vP, cameraPosition), a); ${OUT} }`;
// 石头打碎扬起来的灰：一团团软软的，自己有亮面暗面（iA：从哪里、几秒开始；iB：往哪飞、活几秒；iC：多大、长多快、随机数、多浓）
const SMOKE_VS = /* glsl */`attribute vec4 iA, iB, iC; varying vec2 vU; varying vec3 vP, vR, vT; varying vec2 vK; uniform vec4 uLT;
void main() { float g = uLT.x - iA.w, k = g / iB.w; if (g <= 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vU = vK = vec2(0.0); vP = vR = vT = vec3(0.0); return; } vK = vec2(iC.w * smoothstep(0.0, 0.07, g) * pow(1.0 - k, 1.35), iC.z); vU = position.xy; vec3 c = iA.xyz + iB.xyz * (1.0 - exp(-g * 2.3)) / 2.3 + vec3(0.0, 0.18 * g, 0.0); float s = iC.x + iC.y * (1.0 - exp(-g * 1.5)); c.y = max(c.y, s * 0.35); float a = iC.z * 40.0 + g * (iC.z - 0.5) * 0.5, co = cos(a), si = sin(a); vec2 q = mat2(co, si, -si, co) * position.xy; vR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * co + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * si; vT = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * co - vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * si; vec4 mv = viewMatrix * vec4(c, 1.0); mv.xy += q * s; vP = c + (vR * position.x + vT * position.y) * s; gl_Position = projectionMatrix * mv; }`;
const SMOKE_FS = /* glsl */`varying vec2 vU; varying vec3 vP, vR, vT; varying vec2 vK; uniform vec4 uOff[4];
${LAIR_GLSL}
void main() { float r = length(vU); if (r > 1.0 || vK.x < 0.004) discard; float n = textureLod(uLN, vU * 0.085 + vK.y * 7.3, 0.0).a * 0.62 + textureLod(uLN, vU * 0.23 - vK.y * 3.1 + uLT.x * 0.006, 0.0).a * 0.38, d = smoothstep(0.20, 0.70, n * 1.25 + 0.40 - r * 0.95 - (1.0 - vK.x) * 0.16), a = d * min(1.0, vK.x * 1.25) * smoothstep(1.0, 0.72, r) * smoothstep(-0.2, 1.4, vP.y) * smoothstep(1.0, 6.0, length(cameraPosition - vP)) * 0.88; if (a < 0.004) discard;
  vec3 N = normalize(vR * (vU.x + (n - 0.5) * 1.3) + vT * (vU.y + (0.5 - n) * 0.8) + normalize(cameraPosition - vP) * (1.1 - r)); vec3 c = lairLit(vP, N, 1.0, 1.0) * vec3(0.98, 0.915, 0.81) * (0.60 + 0.70 * n); for (int i = 0; i < 4; i++) if (uOff[i].w > 0.0) { vec3 e = vP - vec3(uOff[i].x, 11.5, uOff[i].y); c *= 1.0 - 0.88 * uOff[i].w * exp(-dot(e, e) / 150.0); } c /= 1.0 + 0.75 * max(c.r, max(c.g, c.b)); gl_FragColor = vec4(lairFog(c, vP, cameraPosition), a); ${OUT} }`;
// 碎石子：飞出去、落地就停、过几秒缩小不见（iA：从哪里、几秒开始；iB：多快、几秒落地；iC：多大、随机数、地多高、转多快）
const GRIT_VS = /* glsl */`attribute vec4 iA, iB, iC; varying vec3 vP; varying float vK; uniform vec4 uLT;
void main() { float g = uLT.x - iA.w, t = min(g, iB.w), s = iC.x * smoothstep(iB.w + 3.0, iB.w + 2.2, g); if (g < 0.0 || s <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vP = vec3(0.0); vK = 0.0; return; } vK = iC.y; vec3 ax = normalize(vec3(sin(iC.y * 40.0), cos(iC.y * 71.0), sin(iC.y * 113.0 + 1.0)) + 0.01), p = position * vec3(1.0, 0.62 + 0.5 * iC.y, 0.8 + 0.4 * fract(iC.y * 7.0)) * s; float a = iC.y * 20.0 + iC.w * t, c = cos(a), q = sin(a); p = p * c + cross(ax, p) * q + ax * dot(ax, p) * (1.0 - c); vec3 o = iA.xyz + iB.xyz * t; o.y = max(o.y - 9.0 * t * t, iC.z); vP = o + p; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`;
const GRIT_FS = /* glsl */`varying vec3 vP; varying float vK; uniform float uMir;
${LAIR_GLSL}
void main() { if (uMir > 0.5 && vP.y < 0.0) discard; vec3 N = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(N, cameraPosition - vP) < 0.0) N = -N; gl_FragColor = vec4(lairFog(lairLit(vP, N, 1.0, 1.0) * vec3(0.52, 0.49, 0.43) * (0.55 + 0.75 * vK), vP, cameraPosition), 1.0); ${OUT} }`;
const HALO_VS = /* glsl */`attribute vec4 iP; attribute vec2 iK; varying vec2 vU; varying vec3 vC; uniform vec2 uLL; uniform vec4 uLT, uWB;
void main() { vU = position.xy; float on = (iK.x < -0.5 ? 0.8 * smoothstep(-2.3, -0.7, uLL.x) : smoothstep(0.0, 0.9, uLL.x - iK.x)) * uWB.w; vec4 mv = viewMatrix * vec4(iP.xyz, 1.0); float d = length(mv.xyz); mv.xyz *= 1.0 - min(0.5, iK.y / d); mv.xy += position.xy * iP.w * (iK.x < 0.0 ? 1.0 : 0.6 + 0.4 * on + 1.4 * on * (1.0 - smoothstep(0.0, 2.2, uLL.x - iK.x))); vC = vec3(0.42, 0.72, 0.80) * on * exp(-d * 0.0042) * (0.92 + 0.08 * sin(uLT.x * 2.0 + iP.z)); gl_Position = projectionMatrix * mv; }`;
const HALO_FS = /* glsl */`varying vec2 vU; varying vec3 vC; void main() { float r = dot(vU, vU); if (r > 1.0) discard; float a = (exp(-r * 16.0) * 0.50 + exp(-r * 4.0) * 0.05) - 0.0025; gl_FragColor = vec4(vC * max(a, 0.0), 1.0); ${OUT} }`;
const FLOWER_VS = /* glsl */`
attribute vec4 iP, iQ; varying vec3 vP, vN; varying vec4 vC; uniform vec4 uLT;
void main() { float a = iQ.x, c = cos(a), s = sin(a), T = uLT.x; vec3 p = position; p.y *= iQ.y; vec3 n = normalize(vec3(-p.x * 0.7, 1.0, -p.z * 0.7)); vC = vec4(uv, iQ.z, iQ.w); p.xz = mat2(c, s, -s, c) * p.xz; n.xz = mat2(c, s, -s, c) * n.xz;
  p.x += p.y * 0.35 * (iQ.w - 0.5) + sin(T * 0.9 + iP.x * 3.0 + iP.z) * 0.05 * p.y; vP = iP.xyz + p * iP.w; vN = n; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`;
const FLOWER_FS = /* glsl */`
varying vec3 vP, vN; varying vec4 vC;
${LAIR_GLSL}
void main() { vec3 N = normalize(vN), Vw = normalize(cameraPosition - vP); if (dot(N, Vw) < 0.0) N = -N * 0.6 + vec3(0.0, 0.4, 0.0); N = normalize(N);
  vec4 m = lairMap(vP.xz); vec3 alb = mix(vec3(0.62, 0.72, 0.72), vec3(0.86, 0.88, 0.84), vC.x) * (0.55 + 0.45 * vC.z) * mix(0.45, 1.0, smoothstep(0.05, 0.75, vC.x)); alb = mix(alb, vec3(0.55, 0.60, 0.30), smoothstep(0.20, 0.04, vC.x) * 0.7);
  vec3 c = alb * lairLit(vP, N, 1.0, m.r) + vec3(0.020, 0.034, 0.040) * vC.x * (0.5 + vC.z); gl_FragColor = vec4(lairFog(c, vP, cameraPosition), 1.0); ${OUT} }`;
const BLADE_VS = /* glsl */`
attribute vec4 iP, iQ; varying vec3 vP, vN; varying vec3 vC; uniform vec4 uLT;
void main() { float t = position.y, h = iP.w, ty = floor(iQ.w), ph = fract(iQ.w) * 6.2832, T = uLT.x; vec2 ln = iQ.xy + vec2(sin(T * 0.7 + ph), cos(T * 0.55 + ph * 1.7)) * 0.035;
  vec3 b = iP.xyz + vec3(ln.x * h * t * t, h * t * (1.0 - 0.18 * dot(ln, ln) * t), ln.y * h * t * t), tg = normalize(vec3(ln.x * 2.0 * t, sign(h), ln.y * 2.0 * t));
  vec3 vw = normalize(cameraPosition - b), sd = normalize(cross(tg, vw)); float w = iQ.z * (ty > 0.5 ? 0.45 + 2.2 * smoothstep(0.74, 0.80, t) * smoothstep(0.98, 0.93, t) : pow(1.0 - t, 0.6) * (0.6 + 0.8 * t));
  w = max(w, length(cameraPosition - b) * 0.00035); vP = b + sd * position.x * w; vN = normalize(vw * 0.75 + sd * position.x * 0.8 + vec3(0.0, 0.35, 0.0)); vC = vec3(t, ty, fract(iQ.w * 7.31)); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`;
const BLADE_FS = /* glsl */`
varying vec3 vP, vN, vC;
${LAIR_GLSL}
void main() { vec3 N = normalize(vN); vec4 m = lairMap(vP.xz); vec3 alb = vC.y > 0.5 && vC.x > 0.76 ? vec3(0.090, 0.062, 0.040) : mix(vec3(0.050, 0.078, 0.066), vec3(0.150, 0.180, 0.140), vC.x) * (0.6 + 0.7 * vC.z);
  float ao = mix(0.30, 1.0, smoothstep(0.0, 0.5, vC.x)); vec3 c = alb * 1.3 * lairLit(vP, N, 1.0, ao); gl_FragColor = vec4(lairFog(c, vP, cameraPosition), 1.0); ${OUT} }`;
const DUST_VS = /* glsl */`
attribute vec4 aS; varying vec4 vC; uniform float uPx; uniform vec4 uLT; ${SUN_GLSL}
void main() { float T = uLT.x, k = aS.w; vec3 p; float sz;   // 灰尘和孢子都跟着镜头走（一个 44 米见方的盒子绕着镜头，出了这边就从那边进来），大殿再大也只要这么多颗
  vec3 b = vec3(44.0, 20.0, 44.0), q = vec3(aS.x, aS.y, aS.z) * b + vec3(sin(T * 0.21 + k * 60.0), sin(T * 0.13 + k * 31.0) * 0.6 - T * 0.06, cos(T * 0.17 + k * 47.0)) * 1.2, c = cameraPosition - b * 0.5; p = c + mod(q - c, b); float f = fract(k * 7.13);
  vec3 bm = vec3(0.0); for (int i = 0; i < NSUN; i++) bm += wlAt(i, p, vec2(0.0), 0.0, 0.3) * uSC[i];
  if (k < 1.0) { sz = 0.008 + 0.012 * f; vC = vec4((vec3(0.045, 0.062, 0.070) + bm * 0.17) * (0.30 + 1.3 * fract(k * 17.0)) * uLT.y * (0.55 + 0.45 * sin(T * 1.7 + k * 90.0)), 1.0); }
  else { float bl = pow(0.5 + 0.5 * sin(T * (0.5 + f) + f * 77.0), 2.0); sz = 0.018 + 0.022 * f; vC = vec4((f > 0.94 ? vec3(1.0, 0.45, 0.10) : mix(vec3(0.20, 0.35, 1.0), vec3(0.15, 0.95, 0.90), fract(f * 13.0))) * (0.25 + 2.4 * bl) * smoothstep(9.0, 3.0, p.y), 1.0); }
  vec4 mv = viewMatrix * vec4(p, 1.0); float d = max(0.3, -mv.z), px = sz * uPx * projectionMatrix[1][1] / d; vC.rgb *= step(0.05, p.y) * smoothstep(0.5, 1.6, d) * smoothstep(22.0, 14.0, d) * min(1.0, px * px * 0.16 + 0.05); gl_PointSize = clamp(px * 2.0, 2.0, 26.0); gl_Position = projectionMatrix * mv; }`;
const DUST_FS = /* glsl */`varying vec4 vC; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float a = exp(-dot(q, q) * 4.5) - 0.012; if (a <= 0.0) discard; gl_FragColor = vec4(vC.rgb * a, 1.0); ${OUT} }`;

// ───────── 噪音 ─────────
const PERM = (() => { const r = dice(6161), p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } return new Uint8Array([...p, ...p]); })();
const fd = (t) => t * t * t * (t * (t * 6 - 15) + 10), gd = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return (h & 1 ? -u : u) + (h & 2 ? -v : v); };
function n3(x, y, z) { const X = floor(x), Y = floor(y), Z = floor(z); x -= X; y -= Y; z -= Z; const u = fd(x), v = fd(y), w = fd(z), p = PERM, A = p[X & 255] + (Y & 255), B = p[(X + 1) & 255] + (Y & 255), a = p[A & 255] + (Z & 255), b = p[(A + 1) & 255] + (Z & 255), c = p[B & 255] + (Z & 255), d = p[(B + 1) & 255] + (Z & 255), L = (i, j, t) => i + t * (j - i);
  return L(L(L(gd(p[a & 255], x, y, z), gd(p[c & 255], x - 1, y, z), u), L(gd(p[b & 255], x, y - 1, z), gd(p[d & 255], x - 1, y - 1, z), u), v), L(L(gd(p[(a + 1) & 255], x, y, z - 1), gd(p[(c + 1) & 255], x - 1, y, z - 1), u), L(gd(p[(b + 1) & 255], x, y - 1, z - 1), gd(p[(d + 1) & 255], x - 1, y - 1, z - 1), u), v), w); }
const fb = (x, y, z, o = 3) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * n3(x, y, z); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.9; a *= 0.5; } return s; };
// 一张可以无缝接起来的噪音图（一次算好，着色器里只要查图，不用现场算噪音）
function noiseData(S, grain = false) {
  const lay = (per, sd) => { const r = dice(sd), gx = new Float32Array(per * per), gy = new Float32Array(per * per); for (let i = 0; i < per * per; i++) { const a = r() * TAU; gx[i] = cos(a); gy[i] = sin(a); } const o = new Float32Array(S * S), k = per / S;
    for (let y = 0; y < S; y++) { const fy = y * k, Y = floor(fy), v = fy - Y, w = fd(v), Y1 = (Y + 1) % per; for (let x = 0; x < S; x++) { const fx = x * k, X = floor(fx), u = fx - X, q = fd(u), X1 = (X + 1) % per, a = Y * per + X, b = Y * per + X1, c = Y1 * per + X, d = Y1 * per + X1, s = gx[a] * u + gy[a] * v, t = gx[b] * (u - 1) + gy[b] * v, m = gx[c] * u + gy[c] * (v - 1), n = gx[d] * (u - 1) + gy[d] * (v - 1); o[y * S + x] = mix(s + q * (t - s), m + q * (n - m), w) * 1.45; } } return o; };
  const H = new Float32Array(S * S), A = new Float32Array(S * S), O = S > 256 ? 6 : 5; let a = 0.5;
  for (let o = 0; o < O; o++) { const p = grain ? [19, 31, 47, 71, 97, 127][o] : [4, 7, 15, 29, 61, 113][o], f = lay(p, 11 + o), g = lay(p + 1, 51 + o), h = lay(p + 1, 91 + o); for (let i = 0; i < S * S; i++) { H[i] += a * (0.55 * f[i] + 0.62 * (0.62 - abs(g[i]) * 1.9)); A[i] += a * h[i]; } a *= grain ? 0.80 : 0.52; }
  const norm = (T) => { let m = 0, s = 0; for (const v of T) m += v; m /= T.length; for (const v of T) s += (v - m) ** 2; s = sqrt(s / T.length); for (let i = 0; i < T.length; i++) T[i] = clamp(0.5 + (T[i] - m) / s * 0.17); }; norm(H); norm(A);
  const D = new Uint8Array(S * S * 4), at = (x, y) => H[((y + S) % S) * S + (x + S) % S], sl = S / 64; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4, gx = (at(x + 1, y) - at(x - 1, y)) * sl, gy = (at(x, y + 1) - at(x, y - 1)) * sl; D[i] = H[y * S + x] * 255; D[i + 1] = clamp(0.5 + gx * 0.5) * 255; D[i + 2] = clamp(0.5 + gy * 0.5) * 255; D[i + 3] = A[y * S + x] * 255; }
  return { D, S };
}
const noiseTex = ({ D, S }, aniso) => { const t = new THREE.DataTexture(D, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true; return t; };

// ───────── 地面多高、哪里能站 ─────────
function floorAt(x, z) {   // 整间都是浅湖；大门口几阶石阶走上去
  const D = LAKE.DRY; if (z < D.z0 || abs(x) > D.w) return -LAIR.DEPTH; return min(LAIR.STONE, -LAIR.DEPTH + D.h * (floor((z - D.z0) / D.d) + 1));
}

export { floorAt as lairFloor };

// ───────── 只算形状（没有材质）─────────
export function lairData(lo = false) { return roomGeo(lo, { floorAt, noiseData }); }
// 骑士巨像的网格（外面大门前那两尊的同一份）：先读进来再砌
export const loadKnight = async (base = import.meta.url) => { try { const r = await floorFetch(new URL('./data/lg_mesh.bin', base)); return r.ok ? await r.arrayBuffer() : null; } catch { return null; } };

// ───────── 做成看得见的东西 ─────────
// 四种光的颜色：外面是白天、黄昏、晚上时，高窗打进来的光不一样；灯是冷冷的白、玫瑰窗是蓝
//   SKY＝[弹来弹去的阳光, 天光]；BEAM＝三道窗光的颜色×多亮：右边大圆窗、左边高窗、天花板的洞
const BEAM = { day: [[9.2, 6.1, 3.1], [2.1, 3.3, 4.9], [9.9, 11.5, 10.6]], dusk: [[11.5, 5.0, 1.6], [1.7, 2.0, 4.0], [12.6, 8.1, 4.8]], night: [[2.6, 3.8, 6.2], [1.0, 1.6, 2.9], [4.0, 6.0, 9.3]] };
//   窗破了：没有玻璃染色，外面的光直接进来（白天暖白、黄昏橘红、晚上月光）；破几成就换几成
const OPENB = { day: [[8.9, 6.6, 3.9], [1.7, 2.4, 3.4]], dusk: [[10.8, 4.4, 1.3], [1.7, 1.4, 2.3]], night: [[2.6, 3.7, 5.9], [1.0, 1.5, 2.6]] };
const SKY = { day: [[2.55, 2.02, 1.38], [1.25, 1.80, 2.30]], dusk: [[3.3, 1.55, 0.62], [1.05, 1.25, 1.85]], night: [[0.50, 0.70, 1.10], [0.55, 0.85, 1.40]] }, LAMPC = [3.9, 2.05, 0.86], ROSEC = [0.95, 1.15, 2.9], EXPO = [2.15, 1.92, 1.95], WIN = [1.0, 1.0, 0.32, 1];   // WIN＝窗玻璃看起来多亮、光柱多浓、大门外多亮（1＝跟太阳一样亮，会跟水面抢戏）   // EXPO＝明暗差压多少：小一点＝暗处亮一点
export function buildLair({ renderer, lo = false, geo = null, light = null } = {}) {
  const t0 = performance.now(), G = geo || lairData(lo), leaf = leafTexture(renderer), WL = buildSun({ renderer, leaf, tile: lo ? 1024 : 2048 }), rows = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(Array.from(a.subarray(i, i + n))); return o; }, OBS = rows(G.OBS, 3), falls = rows(G.falls, 3);
  const map = new THREE.DataTexture(G.MD, G.MS, G.MS); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  const NR = lo ? 30 : 64, grain = noiseTex(G.grain, 1), noise = noiseTex(G.noise, lo ? 1 : 2), v4 = (n) => Array.from({ length: n }, () => new THREE.Vector4());
  const U = { uRg: { value: new THREE.Vector4(0, 0, 0, 0) } /* 一圈光从湖心往外冲、爬上柱子和屋顶：中心 x、z、跑到几米、多亮 */, uLod: { value: 0 }, uLN: { value: noise }, uLM: { value: map }, uLH: { value: new THREE.Vector4(HOLE.x, HOLE.y, HOLE.z, HOLE.r) }, uOW: { value: new THREE.Vector4() }, uLD: { value: SHAFT.clone() }, uLT: { value: new THREE.Vector4(0, 1, 1, 1) }, uLK: { value: SUN.clone() }, uLV: { value: null }, uLG: { value: Array.from({ length: 4 }, () => V()) }, uLW: { value: V(1, 1, 1) }, uLQ: { value: V(1, 1, 1) }, uLX: { value: V(...EXPO) }, uLF: { value: V() }, uLL: { value: new THREE.Vector2(0, 0) }, ...WL.U, uLP: { value: v4(4) }, uLC: { value: Array.from({ length: 4 }, () => V()) }, uLS: { value: v4(6) }, uWB: { value: new THREE.Vector4(...WIN) }, uFG: { value: v4(3) }, uMir: { value: 0 }, tS0: { value: null }, tS1: { value: null }, tS2: { value: null }, uS2: { value: v4(4).map((q) => q.set(0, 0, 0, 0)) }, uS0: { value: v4(4).map((q) => q.set(0, 0, 0, 0)) }, uS1: { value: v4(4).map((q) => q.set(0, 0, 0, 0)) }, tGA: { value: null }, tGS: { value: null }, uWF: { value: new THREE.Vector4(0, 1, 0, 0) }, uGN: { value: 1.6 }, uGI: { value: new THREE.Vector4(0, 10, 0.11, 0.25) }, uGL: { value: v4(3).map((q) => q.set(0, 0, 0, 0)) }, uGC: { value: [V(), V(), V()] } };
  const RU = { uRA: { value: new Float32Array(NR * 4) }, uRB: { value: new Float32Array(NR * 4) }, uRT: { value: new Float32Array(NR) }, uLRn: { value: 0 }, uGlo: { value: 1 }, uLNs: { value: noise.image.width } }, wave = buildWave({ renderer, lo, map, obstacles: OBS.filter(([x, z, a]) => a > 0.9 && hypot(x, z) < 136) }), WU = { ...wave.U, ...RU, uLA: { value: 1 }, tMir: { value: null }, tCube: { value: null }, uMV: { value: new THREE.Vector4(1, 1, 0, 0) }, uCR: { value: new THREE.Vector4(0, 0, -99, 0) }, uRN: { value: 0 }, uMen: { value: [0, 1, 2].map(() => new THREE.Vector4()) } /* 三个人站哪（x、z、脚多高、有没有）：水在人身边别鼓太高 */ }, DU = { uPx: { value: 1080 } };
  // 追踪好的光放进来：空气那格子（3D）、石头的光影图、小块石头每个点的光。没有的时候先放一点点平平的光，房间照样看得到
  const HT = {}, LU = { uLG2: { value: grain }, uVol: { value: 0 }, tAo: { value: null }, tStA: { value: null }, tStN: { value: null }, tKnN: { value: null }, uNP: { value: v4(8) }, uNQ: { value: new THREE.Vector4(0, 0, 0, 0) }, uWind: { value: new THREE.Vector4(0, 1, 0, 0) }, tLeaf: { value: leaf }, tHN: { value: (() => { const R = dice(77), d = new Uint8Array(65536); for (let i = 0; i < 65536; i++) d[i] = R() * 256; const t = new THREE.DataTexture(d, 256, 256, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; })() } }, SC = buildScars({ renderer, lo }), tex2 = (d, w, h) => { const t = new THREE.DataTexture(d, w, h); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }, tex3 = (d, x, y, z) => { const t = new THREE.Data3DTexture(d, x, y, z); t.format = THREE.RGBAFormat; t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; }, flat = (n, v) => { const a = new Uint8Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = v[i % 4]; return a; }, nV = G.g.attributes.position.count, pw = (k) => V(...k.map((q, i) => q ** (EXPO[i] / 3)));
  let vol = null; const q3 = [V(), V(), V()];
  // 这里有多亮：回 [阳光, 天光, 灯] 三个颜色（人物身上的灯照这个调）。lamp＝灯亮了几成
  function at(x, y, z) {
    const u = U.uLG.value, T = U.uLT.value; if (!vol) { q3[0].copy(u[0]).multiplyScalar(0.1); q3[1].copy(u[1]).multiplyScalar(0.12); q3[2].copy(u[2]).multiplyScalar(0.03); return q3; }
    const { NX, NY, NZ, vol: D } = vol, [ru, rv] = rUV(x, z), f = [clamp(ru * NX - 0.5, 0, NX - 1.001), clamp(rW(y) * NY - 0.5, 0, NY - 1.001), clamp(rv * NZ - 0.5, 0, NZ - 1.001)], i = f.map(floor), s = [0, 0, 0, 0];
    for (let k = 0; k < 8; k++) { const a = k & 1, b = (k >> 1) & 1, c = k >> 2, w = (a ? f[0] - i[0] : 1 - f[0] + i[0]) * (b ? f[1] - i[1] : 1 - f[1] + i[1]) * (c ? f[2] - i[2] : 1 - f[2] + i[2]), o = ((i[2] + c) * NY + i[1] + b) * NX + i[0] + a; for (let j = 0; j < 4; j++) s[j] += D[o * 4 + j] / 255 * w; }
    const W = U.uLW.value, v = [W.x, W.y, W.z].map((w, j) => s[j] ** EXPO[j] * w), on = clamp((lit - s[3] * 11) / 1.3) * U.uWB.value.w; q3[0].copy(u[0]).multiplyScalar(v[0] * T.y); q3[1].copy(u[1]).multiplyScalar(v[1] * T.w); q3[2].copy(u[2]).multiplyScalar(v[2] * on); return q3;
  }
  function setLight(L) {
    if (U.uLV.value) U.uLV.value.dispose(); if (!(L && L.vol && L.sig === G.light.sig)) L = G.air; vol = L; const ok = !!vol, big = ok && !lo && !!L.vl;   // 还没烤好、或形状改过：先用现算的空气光
    U.uLV.value = ok ? tex3(L.vol, L.NX, L.NY, L.NZ) : tex3(flat(8, [40, 90, 60, 0]), 2, 2, 2); U.uLW.value.copy(ok ? pw(L.kv) : V(0.5, 0.5, 0.5)); U.uLQ.value.copy(big ? pw(L.k) : U.uLW.value); LU.uVol.value = big ? 0 : 1;
    let o = 0; for (const g of [G.g, G.gm, G.gs]) { if (!g) continue; const n = g.attributes.position.count, a = (d, f) => new THREE.BufferAttribute(big ? d.subarray(o * 4, (o + n) * 4) : flat(n, f), 4, true); g.setAttribute('aLv', a(L && L.vl, [40, 90, 60, 0])); g.setAttribute('aDv', a(L && L.vd, [128, 255, 128, 255])); o += n; } return big;   // 顺序：画面用的、倒影用的、碎了才出现的
  }
  const lit3 = setLight(light); const LF = V(); let when = '', onSky = null; function sky(t = 'day') { if (t === when) return; when = t; const [a, b] = SKY[t] || SKY.day, g = U.uLG.value; g[0].set(...a); g[1].set(...b); g[2].set(...LAMPC); g[3].set(...ROSEC); (BEAM[t] || BEAM.day).forEach((c, i) => { if (i < NS) U.uSC.value[i].set(...c); }); if (onSky) onSky(t); if (lo) U.uLF.value.copy(LF.set(b[0] * 0.012, b[1] * 0.012, b[2] * 0.012)); } sky();
  const root = new THREE.Group(); root.name = 'lair'; const def = { TS: lo ? '8.0' : '9.0', ...(lo ? { RIFTLO: '', WLBI: '' } : {}) }, RF = buildRift({ lo, renderer }), mesh = (g, vs, fs, u = {}, o = {}) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...u }, vertexShader: vs, fragmentShader: fs, defines: { ...def, ...(o.defines || {}) }, fog: false, ...(o.mat || {}) })); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = o.order || 0; m.name = o.name; root.add(m); return m; };
  const soft = { transparent: true, depthWrite: false, side: THREE.DoubleSide }, add = { ...soft, blending: THREE.AdditiveBlending };

  // 石墙照片、零件凹处的明暗、骑士像的凹凸：读进来以前先用 1×1 的代替（maps() 会等它们）
  { const L1 = new THREE.TextureLoader(), one = (c) => { const t = new THREE.DataTexture(new Uint8Array(c), 1, 1); t.needsUpdate = true; return t; }, get = (k, f, o, c) => { LU[k].value = one(c); return new Promise((ok) => { const t = L1.load(new URL('./textures/' + f, import.meta.url).href, () => { LU[k].value.dispose(); LU[k].value = t; ok(t); }, undefined, () => ok(null)); t.flipY = false; Object.assign(t, o); }); }, W = { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: lo ? 2 : 6 };
    HT.ready = Promise.all([get('tStA', 'lt_a.jpg', { ...W, colorSpace: THREE.SRGBColorSpace }, [128, 128, 128, 255]), get('tStN', 'lt_n.jpg', W, [128, 128, 128, 255]), get('tKnN', 'lg_n.webp', { anisotropy: lo ? 2 : 6 }, [128, 128, 255, 255])]); }
  const nL = G.list.length, nM = G.listM ? G.listM.length : 0, DEAD = new Marks(nL), DEADM = new Marks(nM), CUT = { all: false, pre: 0.6, cold: true, far: 1.5e4 }, WARM = new Uint8Array(G.list.length).fill(1), WARMM = new Uint8Array(G.listM ? G.listM.length : 0).fill(1), BIT = new Marks(nL), BITM = new Marks(nM), SHOW = new Marks(G.listS ? G.listS.length : 0), HOT = new Marks(nL);   // DEAD＝碎掉的那几格；BIT＝柱子被咬到的那几格；SHOW＝碎了以后剩的
  const DENS = new Float32Array(G.list.length); { const K = G.g.attributes.aK.array, b = G.cell.bx; G.list.forEach((q, i) => { const w = [b[i * 6 + 3] - b[i * 6], b[i * 6 + 4] - b[i * 6 + 1], b[i * 6 + 5] - b[i * 6 + 2]].sort((x, y) => y - x); let leaf = false; for (let v = q.v0; v < q.v0 + q.nv && !leaf; v++) { const k = K[v * 4]; leaf = k > 230 && k < 235; } DENS[i] = leaf ? 0 : q.g >= 0 ? 1e3 : 0.001 + q.n / 3 / max(1, w[0] * w[1]); }); }
  const LD = lo ? null : startLod(G, DENS.map((d, i) => (G.list[i].g >= 0 ? 2 : d > CUT.pre ? 1 : 0)));   // 远的石头少画几片、永远背对镜头的不送（lod.js）
  const SP = buildTurn({ G, lo, DEAD, lod: LD }), RKU = { ...LU, ...SC.U, ...RF.U, ...SP.U }, two = { side: THREE.DoubleSide }, eq = { side: THREE.DoubleSide, depthFunc: THREE.EqualDepth, depthWrite: false },
    pre = mesh(G.g, ROCK_VS, PRE_FS, { uWind: LU.uWind, tLeaf: LU.tLeaf, ...SP.U }, { name: 'lair-pre', order: -100, defines: { MOVE: '' }, mat: { ...two, colorWrite: false } }),   // 先画一遍有多远：每个点只有最前面那一层会算颜色
    rock = mesh(G.g, ROCK_VS, ROCK_FS, RKU, { name: 'lair-rock', defines: { MOVE: '', HNTEX: '', MAINV: '' }, mat: eq }), rockTris = (G.n0 || G.g.index.count) / 3; let half = false;
  // 哪几格先画深度：大片的墙、柱、拱顶、所有叶子（叶子照形状剪过）。三角形很密、面积又小的（小石像、窗花、烛台、柱脚）不先画，由近到远直接画，省三角形；一样快
  //   DENS＝一平方米几个三角形（叶子当 0）；CUT.pre＝多密才算密（检查用：1e9＝全部先画、0＝只有叶子先画）
  // 只画正面，但跟两面都画的那支共用同一支程式：three 照 side 分开编，这里让它算钥匙的时候看到「两面」，算完马上换回「正面」（少编两支很久的）
  const one = () => ({ side: THREE.DoubleSide, customProgramCacheKey() { this.side = THREE.FrontSide; return this.onBeforeCompile.toString(); } }), PD = { MOVE: '', PLAIN: '', HNTEX: '' };
  let skip = false, skipN = 0, farM = null; const FARC = new Uint8Array(nL), AREA = new Float32Array(nL); { const b = G.cell.bx; for (let i = 0; i < nL; i++) { const w = [0, 1, 2].map((k) => b[i * 6 + 3 + k] - b[i * 6 + k]).sort((x, y) => y - x); AREA[i] = max(1, w[0] * w[1]); } }   // FARC＝1：冷的大片石头里，占的画面很小、三角形却很多的那些：不先画深度，等近的都画好以后由近到远直接画，被近的挡住的显卡自己跳过。这种先画一次深度等于三角形花两倍、省不到几个点（2026-12-28）
  //   密度＝几个三角形 ÷（面积 ÷ 距离²）；CUT.far＝多密才跳过。画出来一模一样，三角形少十万，但远处互相挡住的点会多算（显卡多 0.7 毫秒）→ 只有整格快到 110 万的时候才开（bossroom.js 每格叫 skipPre）；skipN＝开了可以少几个
  const stone = mesh(G.g, ROCK_VS, ROCK_FS, RKU, { name: 'lair-stone', order: -1, defines: { MOVE: '', HNTEX: '', MAINV: '' }, mat: one() }); pick(stone, G.cell, { lod: LD, near: true, all: () => CUT.all, up: 1.5, take: (i) => WARM[i] && DENS[i] > CUT.pre && !BIT.has(i) && !DEAD.has(i) && !HOT.has(i) }); pick(pre, G.cell, { lod: LD, all: () => CUT.all, up: 1.5, take: (i) => DENS[i] <= CUT.pre && !FARC[i] && !BIT.has(i) && !DEAD.has(i) }); pick(rock, G.cell, { lod: LD, all: () => CUT.all, up: 1.5, take: (i) => WARM[i] && DENS[i] <= CUT.pre && !BIT.has(i) && !DEAD.has(i) && !HOT.has(i) });
  const off = (m) => { root.remove(m); return m; }, rockM = off(mesh(G.gm, ROCK_VS, ROCK_FS, { ...RKU, ...SP.UM }, { name: 'lair-rock-mir', defines: { ...PD, MIRROR: '' }, mat: two })), rockMC = off(mesh(G.gm, ROCK_VS, ROCK_FS, { ...RKU, ...SP.UM }, { name: 'lair-rock-mir', defines: { ...PD, MIRROR: '', COLD: '' }, mat: two })); rockMC.renderOrder = rockM.renderOrder + 0.01; /* 冷的后画：rockM 先分好冷热 */ pick(rockM, G.cellM, { up: 1.5, take: (i) => WARMM[i] && !BITM.has(i) && !DEADM.has(i) }); pick(rockMC, G.cellM, { up: 1.5, take: (i) => !WARMM[i] && !BITM.has(i) && !DEADM.has(i) });
  const stubs = G.gs ? mesh(G.gs, ROCK_VS, ROCK_FS, { ...RKU, ...SP.U0 }, { name: 'lair-stub', defines: PD, mat: two }) : null; if (stubs) { pick(stubs, G.cellS, { take: (i) => SHOW.has(i) }); stubs.visible = false; }
  const uSkyT = { value: [V(), V(), V()] }, SKYT = { day: [[0.045, 0.135, 0.36], [0.150, 0.265, 0.400], [0.37, 0.375, 0.375]], dusk: [[0.070, 0.080, 0.20], [0.46, 0.20, 0.085], [0.52, 0.25, 0.16]], night: [[0.010, 0.018, 0.050], [0.030, 0.050, 0.10], [0.07, 0.09, 0.15]] };
  const tBC = { value: null }, uOff = { value: v4(4).map((q) => q.set(0, 0, 0, 0)) }, OI = [], mir = [rockM, rockMC, ...(stubs ? [stubs] : [])];
  // 窗光图：整间石头、树、叶子都会挡光；碎掉的那几格不算
  //   石头一遍、玻璃一遍：每一遍只画用得到的格子（以前两遍都整块画，东西碎掉那一格会多出十几万）。GLA：1＝有会挡光的、2＝有彩玻璃
  const GLA = new Uint8Array(G.list.length); { const K = G.g.attributes.aK.array; G.list.forEach((q, i) => { let f = 0; for (let v = q.v0; v < q.v0 + q.nv && f !== 3; v++) { const k = K[v * 4]; f |= k > 135 && k < 150 ? 2 : k > 195 && k < 212 ? 0 : 1; } GLA[i] = f; }); }
  // 窗户破了几成（0＝全好、1＝全空）：x 右边那排（太阳）、y 左边、z 前后、w 全部平均 → 慢慢换成外面真的阳光（beams）
  const GLW = [[], [], []], OW = U.uOW.value, OT = [0, 0, 0, 0]; let ownN = -1; { const b = G.cell.bx; for (let i = 0; i < G.list.length; i++) { if (!(GLA[i] & 2)) continue; const o = i * 6, X = b[o + 3] - b[o], Y = b[o + 4] - b[o + 1], Z = b[o + 5] - b[o + 2], x = (b[o] + b[o + 3]) / 2; if (max(X, Z) < 1.5 || Y < 3) continue; GLW[X < Z * 0.5 ? (x > 0 ? 0 : 1) : 2].push([i, Y * max(X, Z)]); } }
  const SKO = { m: null }, beams = () => { const A = BEAM[when] || BEAM.day, B = OPENB[when] || OPENB.day, S = SKY[when] || SKY.day, g = U.uLG.value, q = [OW.x, OW.y]; for (let i = 0; i < 2 && i < NS; i++) U.uSC.value[i].set(...A[i].map((a, j) => a + (B[i][j] - a) * q[i])); g[0].set(...S[0]).multiplyScalar(1); g[1].set(...S[1]).multiplyScalar(1 - 0.06 * OW.w); };
  let sunRest = false; const openWin = (dt) => { if (DEAD.size !== ownN) { ownN = DEAD.size; let a = 0, n = 0; GLW.forEach((L, k) => { let d = 0, t = 0; for (const [i, w] of L) { t += w; if (DEAD.has(i)) d += w; } OT[k] = t ? d / t : 0; a += d; n += t; }); OT[3] = n ? a / n : 0; } const v = [OW.x, OW.y, OW.z, OW.w]; let ch = false; for (let k = 0; k < 4; k++) { const e = OT[k] - v[k]; if (abs(e) > 0.0015) { v[k] += e * min(1, dt * 1.6); ch = true; } } if (ch) { OW.set(...v); beams(); } if (SKO.m) SKO.m.userData.far = OW.w; };
  WL.set([{ name: '房間', geometry: G.g, pick: (m) => pick(m, G.cell, { lod: LD && LD.flat, take: (i) => !DEAD.has(i) && !(G.list[i].g >= 0) && (GLA[i] & (m.material.name === '窗光 玻璃' ? 2 : 1)) > 0 }) }, ...(G.gs ? [{ name: '碎了剩的', geometry: G.gs, on: () => SHOW.size > 0, pick: (m) => pick(m, G.cellS, { take: (i) => SHOW.has(i) }) }] : [])]);
  // 窗外的天空：破掉的窗、天花板的洞才看得到。白天蓝天白云、黄昏橘、晚上有星星
  // 天空的照片：跟外面世界同一张（白天、黄昏）；SKP＝[云多亮, 照片里太阳在哪（转几圈）, 星星, 圆盘多大, 圆盘颜色, 旁边那圈光]
  const SKF = lo ? { day: 'sky_day_s.webp', dusk: 'sky_dusk_s.webp' } : { day: 'sky_day_h.webp', dusk: 'sky_dusk_h.webp' }, SKP = { day: [0.66, 0.3075, 0, 0.0225, [30, 26, 18], [0.62, 0.52, 0.34]], dusk: [0.80, 0.0758, 0, 0.0270, [24, 10.5, 3.0], [1.25, 0.52, 0.15]], night: [0, 0, 1, 0.0300, [2.5, 2.75, 3.0], [0.17, 0.22, 0.34]] }, SKX = {}, SKN = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); SKN.needsUpdate = true;
  const SKU = { uSkyT, uSkD: { value: V() }, uSkG: { value: V() }, uSkA: { value: new THREE.Vector4() }, tSky: { value: SKN } }, skyPic = (t) => { if (!SKF[t]) return Promise.resolve(null); return SKX[t] ||= floorFetch(new URL('./textures/' + SKF[t], import.meta.url)).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('没有 ' + SKF[t])))).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((bm) => { const x = Object.assign(new THREE.Texture(bm), { flipY: false, colorSpace: THREE.NoColorSpace, wrapS: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true, name: '窗外的天空' }); SKX[t].tex = x; if (when === t) onSky(t); return x; }).catch((e) => { console.warn('窗外的云照片：' + e.message); return null; }); };
  const skyM = (g, name) => mesh(g, 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(position * 1200.0 + cameraPosition, 1.0); gl_Position.z = gl_Position.w * 0.999999; }', LAIR_GLSL + `varying vec3 vD; uniform vec3 uSkyT[3], uSkD, uSkG; uniform vec4 uSkA; uniform highp sampler2D tSky;   // uSkA：云照片多亮（0＝不要云）、转几圈才对准太阳、星星多亮、太阳／月亮多大；uSkD＝圆盘、uSkG＝旁边一圈光
float sh31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
vec3 skStar(vec3 d, float n, float few) { vec3 c = floor(d * n); float r = sh31(c); if (r < few) return vec3(0.0); vec3 u = normalize(c + 0.2 + 0.6 * vec3(sh31(c + 7.1), sh31(c + 13.7), sh31(c + 29.3))); float a = length(cross(u, d)) / 0.00115, b = sh31(c + 41.9), k = 0.10 + 1.6 * b * b * b * b * b; return mix(vec3(0.62, 0.76, 1.0), vec3(1.0, 0.86, 0.70), sh31(c + 3.3)) * (k * exp(-a * a) * (0.82 + 0.18 * sin(uLT.x * (1.3 + 2.0 * b) + b * 90.0))); }
void main() { vec3 d = normalize(vD); float h = d.y, an = atan(d.x, -d.z), cs = max(0.0, dot(d, -uSK[0])), e9 = dot(d, uSK[0]) > 0.0 ? 9.0 : length(cross(d, uSK[0])); vec3 c = mix(uSkyT[1], uSkyT[0], smoothstep(0.0, 0.55, h));
  if (uSkA.z > 0.0 && h > 0.0) { float w = lairN(vec2(an * 0.9 + h * 1.7, h * 1.3 - an * 0.4) * 0.23, 0.0).a, m = exp(-pow((h - 0.55 - 0.42 * sin(an + 0.7)) / 0.17, 2.0)); c += vec3(0.055, 0.062, 0.105) * m * (0.25 + 1.5 * smoothstep(0.35, 0.75, w)) * uSkA.z; c += (skStar(d, 93.0, 0.955) + 0.55 * skStar(d.zxy, 171.0, 0.955 - 0.05 * m)) * uSkA.z * smoothstep(0.02, 0.22, h); }   /* 星星，和一条淡淡的银河 */
  c += uSkG * (pow(cs, 1400.0) * 1.5 + pow(cs, 120.0) * 0.40 + pow(cs, 9.0) * 0.15); { float m = smoothstep(uSkA.w, uSkA.w * 0.90, e9), q = uSkA.z > 0.0 ? 0.72 + 0.42 * lairN(d.zy * 5.5, 0.0).a : 1.0; c = mix(c, uSkD * q, m); }   /* 太阳、月亮和旁边的光 */
  if (uSkA.x > 0.0) { float t = clamp((degrees(asin(clamp(h, -1.0, 1.0))) * 0.62 + 2.0) / 92.0, 0.0, 1.0), v = clamp((sqrt(0.2025 + 2.2 * t) - 0.45) / 1.1, 0.006, 0.994), lod = log2(max(length(fwidth(d)) * ${lo ? '163.0' : '652.0'}, 1.0)), za = atan(d.z, d.x), zk = 1.0; ${lo ? 'float zs = atan(-uSK[0].z, -uSK[0].x); za -= zs; za -= 6.2831853 * floor(za / 6.2831853 + 0.5); zk = smoothstep(0.0, 0.45, 3.1415927 - abs(za)); za = zs + za * 0.5;' : ''} vec2 q = vec2(za / 6.2831853 + 0.5 + uSkA.y + uLT.x * 0.00003, (1.0 - v) * 0.5); vec3 k = textureLod(tSky, q, lod).rgb; float a = textureLod(tSky, q + vec2(0.0, 0.5), lod).r * zk; c = c * (1.0 - a) + pow(k, vec3(2.2)) * uSkA.x * zk; }   /* 云：跟外面天空同一张照片（上半是颜色、下半是盖住几成）；往上拉高一点，高窗才看得到 */
  for (int i = 0; i < 3; i++) { float f = float(i), r = 0.120 - 0.046 * f + (lairN(vec2(an * (0.10 + 0.07 * f) + f * 0.31, 0.13 + f * 0.27), 0.0).a - 0.5) * (0.24 - 0.06 * f) + (lairN(vec2(an * (0.80 + f * 0.9), 0.52 + f * 0.21), 0.0).a - 0.5) * (0.030 + 0.012 * f); vec3 g = mix(uSkyT[0] * 0.50 + vec3(0.0, 0.010, 0.002), uSkyT[1], 0.74 - 0.22 * f); g = mix(g, uSkyT[1] * 1.10, smoothstep(r, r - 0.13, h) * 0.62); c = mix(c, g, smoothstep(-0.003, 0.003, r - h)); }   /* 远远的山和森林：三层，越远越淡；山脚有雾 */
  if (h < 0.0 && cameraPosition.y > 0.0) c *= mix(1.0, 0.12, smoothstep(0.0, -0.45, h));   /* 地平线以下慢慢暗下去，不是一条横线 */ gl_FragColor = vec4(c, 1.0); }`, SKU, { name, order: 60, mat: { side: THREE.BackSide, depthWrite: false } });
  mir.push(SKO.m = skyM(new THREE.IcosahedronGeometry(1, 2), 'lair-sky')); onSky = (t) => { (SKYT[t] || SKYT.day).forEach((c, i) => uSkyT.value[i].set(...c)); const P = SKP[t] || SKP.day, x = SKX[t] && SKX[t].tex; SKU.tSky.value = x || SKN; SKU.uSkA.value.set(x ? P[0] : 0, P[1], P[2], P[3]); SKU.uSkD.value.set(...P[4]); SKU.uSkG.value.set(...P[5]); if (!x) skyPic(t); beams(); }; onSky(when); HT.sky = skyPic(when);
  // 两种石头：full＝有裂缝、刀疤的；plain＝简单版（同一组数字，画出来一样，只是不会裂）。den.js 先用简单版开门，完整版在背景编好、试画过再换上
  const full = rock.material, PM = { ...def, ...PD, MAINV: '' }, plain0 = new THREE.ShaderMaterial({ uniforms: full.uniforms, vertexShader: ROCK_VS, fragmentShader: ROCK_FS, defines: PM, fog: false, ...eq }), fullS = stone.material, plainS = new THREE.ShaderMaterial({ uniforms: full.uniforms, vertexShader: ROCK_VS, fragmentShader: ROCK_FS, defines: PM, fog: false, ...one() }), rockH = new THREE.Mesh(G.g, full), stoneH = new THREE.Mesh(G.g, fullS), SLOW = [rockH, stoneH] /* 编得最久的：开门以后才在背后编。两支要一起送，才会认出是同一支（钥匙会算场景里有几盏灯，晚一点送灯就不一样了） */; let whole = false; const COLDS = [rockMC] /* 冷的石头（画面上的、倒影里的）：开门的时候先不用，全部当热的画——画出来一样，只是多算一点 */; const plain = (on) => { whole = !on; rock.material = plain0; stone.material = plainS; if (on) { HOT.clear(); rockH.visible = stoneH.visible = false; } for (const m of COLDS) m.visible = !on; hotK = ''; };
  // HOT＝现在有刀疤或砸痕的格子：这几格用完整版画（rockH、stoneH），其他格子用简单版——完整版长很多，墙上没有刀疤也一样慢
  let hotK = ''; [[rockH, 'lair-rock', 0, (i) => DENS[i] <= CUT.pre], [stoneH, 'lair-stone', -1, (i) => DENS[i] > CUT.pre]].forEach(([m, n, o, f]) => { m.name = n; m.renderOrder = o; m.matrixAutoUpdate = false; m.visible = false; root.add(m); pick(m, G.cell, { lod: LD, near: o < 0, all: () => CUT.all, up: 1.5, take: (i) => HOT.has(i) && f(i) && !BIT.has(i) && !DEAD.has(i) }); });
  const heat = () => { if (!whole) return; const A = RF.list, S = SC.list; let k = ''; for (const s of A) k += s.t.toFixed(2) + ','; k += '|'; for (const s of S) k += s.t.toFixed(2) + ','; if (k === hotK) return; hotK = k; HOT.clear(); const b = G.cell.bx, gap = (i, j, c) => max(b[i * 6 + j] - c, 0, c - b[i * 6 + j + 3]); if (A.length || S.length) for (let i = 0; i < G.list.length; i++) {
    const x = max(abs(b[i * 6]), abs(b[i * 6 + 3])), z = max(abs(b[i * 6 + 2]), abs(b[i * 6 + 5])); let on = false; if (x * x + z * z > 13900) for (const s of A) { const r2 = 1.36 * s.L * s.L + 960; if (gap(i, 0, s.C[0]) ** 2 + gap(i, 1, s.C[1]) ** 2 + gap(i, 2, s.C[2]) ** 2 < r2) { on = true; break; } } if (!on && b[i * 6 + 1] < 3.3) for (const s of S) if (gap(i, 0, s.x) ** 2 + gap(i, 2, s.z) ** 2 < s.r * s.r * 1.15 + 1) { on = true; break; } if (on) HOT.add(i); } rockH.visible = stoneH.visible = HOT.size > 0; };
  // 冷的石头：王和人的影子、招式的光都碰不到的那些零件（大部分的墙和拱顶）用精简版画。每次画之前照每一件的盒子分一次；分错的话只会多算，不会少算
  { const PC = { ...PM, COLD: '' }, mk = (o, n, r, f, g9 = false) => { const m = new THREE.Mesh(G.g, new THREE.ShaderMaterial({ uniforms: full.uniforms, vertexShader: ROCK_VS, fragmentShader: ROCK_FS, defines: PC, fog: false, ...o })); m.name = n; m.renderOrder = r; m.matrixAutoUpdate = false; root.add(m); COLDS.push(m); pick(m, G.cell, { lod: LD, near: r < 0 || g9, all: () => CUT.all, up: 1.5, take: (i) => !WARM[i] && (g9 ? FARC[i] === 1 : !FARC[i]) && f(i) && !BIT.has(i) && !DEAD.has(i) && !HOT.has(i) }); }; mk(eq, 'lair-rock', 0, (i) => DENS[i] <= CUT.pre); mk(one(), 'lair-stone', -1, (i) => DENS[i] > CUT.pre); if (!lo) mk({ side: THREE.DoubleSide }, 'lair-far', 0.02, (i) => DENS[i] <= CUT.pre, true); farM = lo ? null : COLDS[COLDS.length - 1];
    const farOf = (e) => { FARC.fill(0); skipN = 0; if (lo || !whole || CUT.all || !(CUT.far < 1e8)) return; const b = G.cell.bx, st = G.cell.st; for (let i = 0, j = 0; i < nL; i++, j += 6) { if (WARM[i] || DENS[i] > CUT.pre || HOT.has(i)) continue; const x = max(b[j] - e[12], 0, e[12] - b[j + 3]), y = max(b[j + 1] - e[13], 0, e[13] - b[j + 4]), z = max(b[j + 2] - e[14], 0, e[14] - b[j + 5]), l = LD ? LD.lv[i] : 0, n = (l && LD.tb[i * 4 + l * 2 - 1]) || st[i * 3 + 2]; if (n / 3 * max(100, x * x + y * y + z * z) > CUT.far * AREA[i]) { skipN += n / 3; if (skip) FARC[i] = 1; } } };
    const cool = (W, b) => { if (!CUT.cold || !whole) { W.fill(1); return; } const S = [U.uS0.value, U.uS2.value].filter((r) => r[3].x > 0), M = U.uLS.value[5], L = []; if (M.w > 0) L.push([M.x, M.y, M.z, (M.w * 1.3 + 6) ** 2]); for (let i = 0; i < 4; i++) { const c = U.uLC.value[i], p = U.uLP.value[i]; if (c.x + c.z >= 0.002) L.push([p.x, p.y, p.z, max(0, p.w * (0.8 * max(c.x, c.y, c.z) / 0.0015 - 0.4))]); }   // S＝王的影子图（太阳、洞口）照得到的一条斜斜的方柱；L＝几颗球
      for (let i = 0, j = 0; i < W.length; i++, j += 6) { let w = 0; for (const r of S) { let on = true; for (let k = 0; k < 2 && on; k++) { const q = r[k], c = (q.x * (b[j] + b[j + 3]) + q.y * (b[j + 1] + b[j + 4]) + q.z * (b[j + 2] + b[j + 5])) / 2 + q.w, h = (abs(q.x) * (b[j + 3] - b[j]) + abs(q.y) * (b[j + 4] - b[j + 1]) + abs(q.z) * (b[j + 5] - b[j + 2])) / 2; on = c + h > -0.02 && c - h < 1.02; } if (on) { w = 1; break; } }
        if (!w) for (const s of L) { const x = max(b[j] - s[0], 0, s[0] - b[j + 3]), y = max(b[j + 1] - s[1], 0, s[1] - b[j + 4]), z = max(b[j + 2] - s[2], 0, s[2] - b[j + 5]); if (x * x + y * y + z * z < s[3]) { w = 1; break; } } W[i] = w; } };
    const p0 = pre.onBeforeRender, q0 = rockM.onBeforeRender; pre.onBeforeRender = function (...a) { cool(WARM, G.cell.bx); farOf(a[2].matrixWorld.elements); return p0.apply(this, a); }; rockM.onBeforeRender = function (...a) { cool(WARMM, G.cellM.bx); return q0.apply(this, a); }; }
  SLOW.push(...COLDS, ...(stubs ? [stubs] : []));   // 冷的石头、断口（东西碎了才看得到）：也等开门以后才编。大支的一起编会互相拖慢，开门前越少越好
  plain(false);   // 正式的样子：没有刀疤的格子用简单版，有刀疤的那几格用会裂的。开门的流程会先叫 plain(true)，等会裂的编好了再叫 plain(false)
  const piers = [], broken = () => { };
  const pieceMesh = (g, u) => { const m = mesh(g, PIECE_VS, ROCK_FS, { ...LU, ...RF.U, uVol: { value: 1 }, uLQ: U.uLW, uOff, ...u }, { name: 'lair-rubble', defines: { PIECE: '', HNTEX: '' }, mat: { side: THREE.DoubleSide } }); mir.push(m); return m; }, cutMesh = (g, vs, u) => { const m = mesh(g, vs, ROCK_FS, { ...LU, ...RF.U, uVol: { value: 1 }, uLQ: U.uLW, uOff, ...u }, { name: 'lair-shards', defines: { PIECE: '', CUTMESH: '', HNTEX: '' }, mat: two }); mir.push(m); SLOW.push(m); return m; }, dustMesh = (g) => mesh(g, SMOKE_VS, SMOKE_FS, { uOff }, { name: 'lair-smoke', order: 3, mat: { transparent: true, depthWrite: false } }), gritMesh = (g) => mesh(g, GRIT_VS, GRIT_FS, {}, { name: 'lair-grit' });   // CUT.all＝全部都画（cullcheck.cjs 比较用）
  Object.assign(WU, SC.U); let glow = null, glow0 = null; const GU = { tG0: { value: null }, uG0: { value: new THREE.Vector2(1, 1) }, tDp: { value: null }, tCv: { value: null }, uDn: { value: new THREE.Vector4(0.1, 1000, 1, 1) }, uJt: { value: new THREE.Vector2() } }; const OUTER = [150, 176, 210, 255, 315, 390, 470, 560], wn = lo ? 48 : 104, wm = lo ? 96 : 168; const disc = (n0, wm) => { const wn = n0 + OUTER.length, g = new THREE.BufferGeometry(), P = [0, 0, 0], I = []; for (let i = 1; i <= wn; i++) { const q = i > n0 ? OUTER[i - n0 - 1] : (LAIR.POOL + 0.1) * (i / n0) ** 1.32; for (let j = 0; j < wm; j++) { const a = (j + (i & 1) * 0.5) / wm * TAU; P.push(sin(a) * q, 0, cos(a) * q); } } for (let j = 0; j < wm; j++) I.push(0, 1 + j, 1 + (j + 1) % wm); for (let i = 1; i < wn; i++) for (let j = 0; j < wm; j++) { const a = 1 + (i - 1) * wm, b = a + wm, k = (j + 1) % wm; if (i & 1) I.push(a + j, b + j, b + k, a + j, b + k, a + k); else I.push(a + j, b + j, a + k, a + k, b + j, b + k); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); return g; }; { const g = disc(wn, wm), g0 = lo ? null : disc(26, 84), wc = cells(g, (x, y, z) => { const r = hypot(x, z); return (r < 9 ? 0 : r < 22 ? 1 : r < 45 ? 2 : r < 80 ? 3 : r < 131 ? 4 : r < 230 ? 5 : 6) * 24 + floor((atan2(x, z) / TAU + 0.5) * 23.999); }), wo = { up: 9, all: () => CUT.all };
    const WVS = /* glsl */`varying vec3 vP; uniform sampler2D tWv, uLN; uniform vec4 uWv, uLT, uMen[3]; void main() { vP = position; float h = textureLod(tWv, position.xz * uWv.x + 0.5, 1.6).b * uWv.w; h *= h < 0.0 ? 0.45 : mix(1.0, 0.45 + 1.1 * textureLod(uLN, position.xz * 0.021 + uLT.x * 0.03, 1.0).a, smoothstep(0.4, 1.6, h)); if (h > 0.3) for (int i = 0; i < 3; i++) if (uMen[i].w > 0.0) h = mix(h, min(h, 0.32 + uMen[i].z), uMen[i].w * (1.0 - smoothstep(1.4, 6.5, distance(position.xz, uMen[i].xy)))); vP.y = h; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`; pick(mesh(g, WVS, WATER_FS, WU, { name: 'lair-water', defines: { NR, ...(lo ? { CUBE: '' } : {}) }, order: -5, mat: { transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ConstantAlphaFactor, blendAlpha: 0.5 } }), wc, wo);
    if (!lo) { glow = mesh(g, WVS, GLOW_FS, { ...WU, ...GU }, { name: 'lair-glow', defines: { NR }, order: -5, mat: { transparent: true, depthWrite: false, depthTest: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } }); pick(glow, wc, wo); root.remove(glow); glow.visible = false; glow0 = mesh(g0, WVS, GLOW0_FS, WU, { name: 'lair-glow0', defines: { NR }, order: -6, mat: { transparent: false, depthWrite: false, depthTest: false, toneMapped: false, blending: THREE.NoBlending } }); root.remove(glow0); glow0.visible = false; } }   // 夜光：bossroom.js 拿去放在细节层
  const FO = new Float32Array(8).fill(1), FT = new Float32Array(8).fill(1), fall = G.fg ? mesh(G.fg, FALLS_VS, FALLS_FS, { uFO: { value: FO } }, { name: 'lair-falls', order: 1, mat: soft }) : null;
  const heap = (a, st) => { const M = new Map(); for (let i = 0; i < a.length; i += st) { const k = floor((a[i] + 160) / 40) * 10 + floor((a[i + 2] + 160) / 40); if (!M.has(k)) M.set(k, []); M.get(k).push(i); } const L = [...M.values()].sort((p, q) => q.length - p.length); while (L.length > 9) { const z = L.pop(); L[L.length - 1].push(...z); L.sort((p, q) => q.length - p.length); } return L.map((q) => { const o = new Float32Array(q.length * st); q.forEach((i, n) => o.set(a.subarray(i, i + st), n * st)); return o; }); };   // 一堆一堆：看不到的整堆不画
  const ball = (m, a, st, pad) => { const b = new THREE.Box3(), p = V(); for (let i = 0; i < a.length; i += st) b.expandByPoint(p.set(a[i], a[i + 1], a[i + 2])); const s = b.getBoundingSphere(new THREE.Sphere()); s.radius += pad; m.geometry.boundingSphere = s; m.frustumCulled = true; };
  const inst = (pos, idx, at, uv) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); let n = 0; for (const [k, a, s, off, st] of at) { const ib = new THREE.InstancedInterleavedBuffer(a, st); g.setAttribute(k, new THREE.InterleavedBufferAttribute(ib, s, off)); n = a.length / st; } g.instanceCount = n; return g; }, sq = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], sqi = [0, 1, 2, 0, 2, 3];
  // 瀑布脚下的水雾
  const rr0 = dice(41), pf = []; for (const [x, z, w] of falls) for (let i = 0; i < (lo ? 4 : 9); i++) pf.push(x + (rr0() - 0.5) * w * 2, 0.3, z + (rr0() - 0.5) * w * 2, 6 + rr0() * 8, rr0()); const puff = !pf.length ? null : mesh(inst(sq, sqi, [['iP', new Float32Array(pf), 4, 0, 5], ['iS', new Float32Array(pf), 1, 4, 5]]), PUFF_VS, PUFF_FS, {}, { name: 'lair-puff', order: 2, mat: soft });
  // 几千盏灯火（hallfire.js）；uPx＝画面半高几个画素（灰尘也用）
  const FI = buildFire({ lamps: G.lamps, mesh, OUT, lo, px: DU.uPx }), halo = FI.mesh, pierLamp = G.lamps.map((q, i) => [q, i]).filter(([q]) => q[4] === 'fire');
  mir.push(...[fall, puff, halo].filter(Boolean));
  // 第 i 根桥墩倒了（on＝false 复原）：灯灭、从它上面流下来的瀑布停掉
  const pierDim = (i, k) => { const p = piers[i]; for (const [, n] of pierLamp.filter(([q]) => abs(q[2] - p.z) < 5 && q[0] * p.sx > 0)) { const h = halo.geometry.attributes.iP; h.array[n * 4 + 3] = G.lamps[n][3] * k; h.needsUpdate = true; } let n = OI.indexOf(i); if (n < 0) { if (k >= 1) return; n = OI.length < 4 ? OI.length : 0; OI[n] = i; } uOff.value[n].set(piers[i].x - piers[i].sx * 5.4, piers[i].z, 0, 1 - k); if (k >= 1) { OI[n] = -1; if (OI.every((q) => q < 0)) OI.length = 0; } };   // 这根柱的火盆剩几成亮
  const pierOff = (i, on) => { const P = piers[i]; if (!on) pierDim(i, 1); falls.forEach(([x, z], n) => { if (abs(x - P.x) > 1 || abs(z - P.z) > 13) return; FT[n] = on ? 0 : 1; if (!on) FO[n] = 1; const d = puff.geometry.attributes.iP.data, k = pf.length / 5 / falls.length; for (let j = n * k; j < (n + 1) * k; j++) d.array[j * 5 + 3] = on ? 0 : pf[j * 5 + 3]; d.needsUpdate = true; }); };
  let floT = 0; { const pos = [0, 0.10, 0], uv = [0, 0], idx = []; for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, b = pos.length / 3; for (const [r, e, y, u] of [[0.80, -0.56, 0.34, 0.85], [1.0, 0, 0.44, 1], [0.80, 0.56, 0.34, 0.85]]) { pos.push(sin(a + e) * r, y, cos(a + e) * r); uv.push(u, 0); } idx.push(0, b, b + 1, 0, b + 1, b + 2); } floT = idx.length / 3; for (const a of heap(G.flo, 8)) ball(mesh(inst(pos, idx, [['iP', a, 4, 0, 8], ['iQ', a, 4, 4, 8]], uv), FLOWER_VS, FLOWER_FS, {}, { name: 'lair-flower', mat: { side: THREE.DoubleSide } }), a, 8, 1); }
  const SG = lo ? 3 : 5; { const pos = [], idx = []; for (let i = 0; i <= SG; i++) { pos.push(-1, i / SG, 0, 1, i / SG, 0); if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2 + 1, i * 2 - 2, i * 2 + 1, i * 2); } for (const a of heap(G.bla, 8)) ball(mesh(inst(pos, idx, [['iP', a, 4, 0, 8], ['iQ', a, 4, 4, 8]]), BLADE_VS, BLADE_FS, {}, { name: 'lair-blade', mat: { side: THREE.DoubleSide } }), a, 8, 4); }
  { const n1 = lo ? 260 : 1100, n2 = lo ? 90 : 300, r = dice(9), a = []; for (let i = 0; i < n1 + n2; i++) a.push(r(), r(), r(), i < n1 ? r() * 0.999 : 1 + r() * 0.999); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n1 + n2) * 3), 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(a, 4)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { ...U, ...DU }, vertexShader: DUST_VS, fragmentShader: DUST_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.frustumCulled = false; m.renderOrder = 6; const vp = new THREE.Vector4(); m.onBeforeRender = (q) => { DU.uPx.value = q.getCurrentViewport(vp).w * 0.5; m.material.uniformsNeedUpdate = true; }; m.name = 'lair-dust'; root.add(m); }

  // ───── 会动的部分 ─────
  let now = 0, drip = 1.2, lit = 0, rose = 0, want = 0, pace = 3.4, win = 1, stay = false; const rr = dice(77), RP = Array.from({ length: NR }, () => ({ t: -99, p: 0, w: 0, x: 0, z: 0, b: 1, e: 0 })), DRIPS = [[6, 22], [-14, 46], [13, 58], [-22, 18], [24, 36], [-3, 62], [-34, 64], [30, 4]];
  // 在水面 (x, z) 激起一圈发光的漣漪；power＝多大力（滴水 0.15、脚步 0.4、王点水 0.8、重拍 1.2 以上＝整圈往外冲的大浪），warm＝1 偏琥珀色
  function ripple(x, z, power = 1, warm = 0, big = 1) { if (floorAt(x, z) > 0) return false; let r = RP[0]; for (const q of RP) if (q.e < r.e) r = q; /* 挑现在最暗的那一圈让位（e＝还多亮×多大） */ r.t = now; r.p = power; r.w = warm; r.x = x; r.z = z; r.b = big; r.e = power * big; const K = big > 1.5; wave.push(x, z, big * (0.30 + 0.17 * min(power, 2.2)), (K ? 0.52 : 0.20) * power, K ? 1.15 : 3.0, K ? 1.15 : 0.6, power > 1.2 ? power : 0); return true; }   // 顺便记着：最亮的两圈会照亮旁边的东西
  // 王从高处砸下来（king.js 的出场）：blast＝砸到的那一刻、clear＝牠张开翅膀把雾扫掉、rain＝水珠落回湖面有多密、calm＝全部收掉
  //   雾（uFG，haze.js 会画）：0＝中心 x、z、贴着水往外冲的那一圈多大、多浓；1＝中间那一大团多宽、多高、多浓、那一圈多厚；2＝x 雾里带多少水的蓝光
  let boom = -99, wipe = -99, thick = 1; const FG = U.uFG.value, sm = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
  const foggy = () => now - boom < 7;   // 上一次砸下来的水雾还很浓
  function blast(x, z, p = 1, f = 1) { thick = f; SC.add(x, z, 25 * p, { hot: 1.15, keep: floorAt(x, z) > 0 }); boom = now; wipe = -99; WU.uCR.value.set(x, z, now, p * Math.sqrt(f)); wave.slam(x, z, 6.2, 3.1 * p, 36); wave.push(x, z, 4.6, 0.75 * p, 0.8, 1.7, 3 * p); } function calm() { boom = wipe = -99; WU.uCR.value.w = WU.uRN.value = 0; FG[0].w = FG[1].z = 0; U.uWB.value.w = 1; if (lo) U.uLF.value.copy(LF); wave.calm(); }
  function mist() {
    const g = now - boom, w = now - wipe, q = w >= 0 && w < 90 ? 1 - sm(0, 1.1, w) : 1, c = WU.uCR.value; if (g > 14 || g < 0) { if (FG[0].w || FG[1].z) calm(); return; }
    FG[0].set(c.x, c.y, 9 + 25 * g / (1 + 0.16 * g) + (q < 1 ? 40 * (1 - exp(-w * 1.6)) : 0), 0.085 * thick * sm(0, 0.3, g) * exp(-g * 0.50) * (0.25 + 0.75 * q)); FG[1].set(10 + 7 * g / (1 + 0.12 * g) + (q < 1 ? 26 * (1 - exp(-w * 2.2)) : 0), 9 + 17 * sm(0, 1.6, g) - 9 * sm(2.2, 6, g), 0.105 * thick * sm(0.15, 1.3, g) * exp(-max(0, g - 1.6) * 0.20) * q * q, 5 + 3.2 * g); FG[2].x = exp(-g * 0.7); if (lo) U.uLF.value.copy(LF).multiplyScalar(1 + 85 * FG[1].z);   // 手机没有另外画雾：把远处变淡的颜色调亮，看起来就是一团水雾
    U.uWB.value.w = g < 3.2 ? 1 - 0.92 * exp(-g * 1.35) * clamp(0.62 + 0.38 * sin(g * 37) + 0.30 * sin(g * 23.7 + 1)) : 1;   // 灯被震得忽明忽暗，三秒左右才稳下来
  }
  // 一圈光现在多大、多厚、什么颜色、多亮（排在第 n 个）；太暗就不算
  const mx3 = (a, b, k) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k), HUE = [[0.42, 0.20, 1.0], [0.10, 0.42, 1.0], [0.08, 0.95, 0.95], [1.0, 0.45, 0.08]];
  function ring(r, g, n) {
    const h = sm(0.95, 1.22, r.p), ro = mix(2.7, 9, h) * g / (1 + 0.07 * g), wd = (0.16 + 0.13 * g) * (1 + 2.2 * h), am = r.p * exp(-g * 0.55) / (1 + ro * mix(0.10, 0.022, h)) * (1 - sm(3.5, 6, g)); r.e = am * r.b; if (am < 0.004) return n;
    const c = mx3(mx3(mx3(HUE[0], HUE[1], sm(0.35, 2.5, g)), HUE[2], sm(2.0, 4.8, g)), HUE[3], r.w);   /* 紫、蓝多留一秒 */ RU.uRA.value.set([r.x, r.z, ro * r.b, 1 / (wd * r.b)], n * 4); RU.uRB.value.set([c[0] * am, c[1] * am, c[2] * am, 7.5 / ((1 + g * 0.45) * (1 + 1.6 * h) * r.b)], n * 4); RU.uRT.value[n] = mix(1.1, 0.40, h) / r.b; return n + 1;
  }
  // 离镜头最近的几盏灯：慢慢换手，不会突然亮一下；火会轻轻跳
  const NG = [...rows(G.light.lamps, 5).map((q) => ({ p: q, k: 0 })), ...G.lamps.filter((q) => abs(abs(q[0]) - 4.5) < 0.2 && q[2] > 110 && q[2] < 140).map((q) => ({ p: [q[0], q[1], q[2], 1.3, -1], k: 0 }))];
  let cube = null; if (lo) { const T = new THREE.WebGLCubeRenderTarget(320, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }), cc = new THREE.CubeCamera(1, 1500, T), CS = new THREE.Scene(); T.texture.name = '水裡的倒影（六面）'; cc.position.set(0, 6, 0); cc.coordinateSystem = renderer.coordinateSystem; cc.updateCoordinateSystem(); cc.updateMatrixWorld(true); CS.matrixWorldAutoUpdate = false; CS.add(rockM); const h2 = new THREE.Mesh(halo.geometry, halo.material); h2.frustumCulled = false; h2.matrixAutoUpdate = false; h2.renderOrder = 5; CS.add(h2); WU.tCube.value = T.texture;
    let f = 0, w = 0; cube = { T, step() { if (w-- > 0 && f > 11) return; w = f < 24 || lit < 11.9 ? 2 : 20; const r0 = renderer.getRenderTarget(), ac = renderer.autoClear, tm = renderer.toneMapping, u = U.uLT.value.z; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true; renderer.setRenderTarget(T, f % 6); renderer.render(CS, cc.children[f % 6]); renderer.setRenderTarget(r0); renderer.autoClear = ac; renderer.toneMapping = tm; void u; f++; } }; }
  const eye = V(0, 4, 139); function nearLamps(t, dt) { const c = eye; for (const o of NG) o.s = o.p[3] / ((o.p[0] - c.x) ** 2 + (o.p[1] - c.y) ** 2 + (o.p[2] - c.z) ** 2 + 60); const L = NG.slice().sort((a, b) => b.s - a.s); L.forEach((o, i) => { o.k = clamp(o.k + (i < 6 && o.s > 0.00008 ? dt : -dt) * 2.5); }); const T = L.filter((o) => o.k > 0).slice(0, 8), P = LU.uNP.value; for (let i = 0; i < 8; i++) { const o = T[i]; if (!o) { P[i].w = 0; continue; } const e = clamp((lit - o.p[4]) / 1.3), n = o.p[0] * 3.1 + o.p[2]; P[i].set(o.p[0], o.p[1], o.p[2], o.p[3] * o.k * e * e * (3 - 2 * e) * U.uWB.value.w * (0.90 + 0.07 * sin(t * 9.1 + n) + 0.05 * sin(t * 15.7 + n * 1.7))); }
    /* uNQ＝把这几盏灯照得到的范围（每盏 50 米）包起来的一颗球：球外面的点整段不用算 */ let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (const q of P) if (q.w > 0) { x0 = min(x0, q.x); x1 = max(x1, q.x); y0 = min(y0, q.y); y1 = max(y1, q.y); z0 = min(z0, q.z); z1 = max(z1, q.z); } const Q = LU.uNQ.value; if (x1 < x0) Q.w = 0; else { Q.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0); let r = 0; for (const q of P) if (q.w > 0) r = max(r, hypot(q.x - Q.x, q.y - Q.y, q.z - Q.z)); Q.w = (r + 50.1) ** 2; } }
  let rg0 = -99, rgk = 0;
  function update(t, dt = 0.016) { if (rgk > 0) { const g = t - rg0, w = g < 0 || g > 3.0 ? 0 : rgk * exp(-g * 0.22) * (1 - sm(2.2, 3.0, g)); U.uRg.value.z = 60 * max(0, g) + 150 * max(0, g - 0.75) ** 2; U.uRg.value.w = w; if (g > 3.0) rgk = 0; } if (LD) LD.step(eye); if (!WL.shots) WL.draw(); else if (!sunRest) WL.step(); SC.update(t); RF.update(t); openWin(dt); heat(); LU.uWind.value.x = t; SP.update(dt, 0.35 + 0.65 * rose); nearLamps(t, dt); if (cube && WL.shots) cube.step();
    now = t; U.uLT.value.x = t; mist(); drip -= dt; if (drip <= 0) { drip = 1.1 + rr() * 2.2; const d = DRIPS[floor(rr() * DRIPS.length)]; ripple(d[0] + rr() * 0.3, d[1] + rr() * 0.3, 0.16 + rr() * 0.12); }
    if (!stay) lit += clamp(want * 12 - lit, -dt * 6, dt * pace); rose += (clamp((lit - 8.2) / 1.6) * want * win - rose) * min(1, dt * 1.7); U.uLL.value.set(lit, rose);   // 灯一对一对亮过去（约 3 秒），最后玫瑰窗慢慢亮
    let a = null, b = null, n = 0; for (let i = 0; i < NR; i++) { const r = RP[i], g = t - r.t; r.k = g >= 0 && g < 6 ? r.p * exp(-g * 1.1) * min(1, g * 8 + 0.2) : 0; r.e = 0; if (g >= 0 && g < 6) n = ring(r, g, n); if (r.k > (a ? a.k : 0.05)) { b = a; a = r; } else if (r.k > (b ? b.k : 0.05)) b = r; } RU.uLRn.value = n;
    [a, b].forEach((r, i) => { const p = U.uLP.value[i], c = U.uLC.value[i]; if (!r) { c.multiplyScalar(0.8); return; } const g = t - r.t; p.set(r.x, 0.35, r.z, 1 + g * 1.5); c.set(mix(0.22, 1.0, r.w), mix(0.36, 0.45, r.w), mix(1.0, 0.10, r.w)).multiplyScalar(min(r.k, 2.5) * 0.9); });
    falls.forEach(([x, z, w], i) => { FO[i] += (FT[i] - FO[i]) * min(1, dt * 2.6); if (FO[i] > 0.3) wave.sway(x, z, w * 0.6, 0.028, 1.3, x); }); wave.step(dt, t);   // 瀑布脚下的水一直在晃
  }
  const inside = (x, z, m = 0) => { const r = hypot(x, z); if (r > 145.5 - m && !(abs(x) < LAIR.GATE - m && z > 0 && z < LAIR.LEAF - 0.6 - m)) return false; for (const o of OBS) { const dx = x - o[0], dz = z - o[1], q = o[2] + m; if (q > 0 && dx * dx + dz * dz < q * q) return false; } return true; };
  const tris = Math.round(rockTris * 2 + wm * (wn * 2 - 1) + FI.tris), draws = root.children.length, ms = Math.round(performance.now() - t0), fog = { color: new THREE.Color(0.030, 0.046, 0.050), density: 0.004 };   // 给别人参考用
  root.updateMatrixWorld(true);
  const thin = (on) => { half = on; };   // 画倒影的时候少画看不到的地板
  return { skipPre(n, must) { const was = skip && farM && farM.visible; skip = !!must || n + (was ? skipN : 0) > 1.06e6; if (farM) farM.visible = skip && whole; if (LD) LD.tight = skip; } /* 每一格画之前叫：n＝上一格一共几个三角形；must＝不管几个都开（影片、教学会突然换镜头，看上一格就晚了） */, lod: LD, spin: SP /* 会转的零件（clockwork.js） */, sun: WL, dirty: (b) => WL.redo(b), plain, slow: SLOW /* 编得最久的（会裂的石头、碎块）：开门以后再在背后编 */, root, CUT, glow, glow0, GU, rings: () => RP /* 检查用 */, thin, sig: G.light.sig, U, WU, sky, setLight, lit3, at, wave, blast, foggy, calm, scars: SC, rift: RF, clear: () => { wipe = now; }, rain: (v) => { WU.uRN.value = v; }, maps: () => [SKU.tSky.value, U.uLV.value, LU.tStA.value, LU.tStN.value, LU.tAo.value, LU.tKnN.value, noise, grain, map].filter(Boolean), texReady: Promise.all([HT.ready, HT.sky]), open: OW /* 窗户破了几成 */, get sunRest() { return sunRest; }, set sunRest(v) { sunRest = v; } /* 这一格先不重拍窗光图（让给黑洞的气） */, men: (L) => { for (let i = 0; i < 3; i++) { const p = L && L[i], v = WU.uMen.value[i]; if (p) v.set(p.x, p.z, Math.max(0, p.y || 0), 1); else v.w = 0; } }, openTo: (a) => { OT.splice(0, 4, ...a); OW.set(...a); ownN = DEAD.size; beams(); } /* 检查用 */, G, FI, LU, DEAD, DEADM, SHOW, stubs, cutMesh, mesh /* 加一个新网格（rosefly.js） */, rockM, update, floorAt, inside, ripple, fog, tris, draws, obstacles: OBS, falls, mirrored: mir, warm: () => [WARM, WARMM] /* 检查用：哪几件是热的 */, tBC, piers, broken, pierOff, pierDim, pieceMesh, dustMesh, gritMesh,
    // 灯：light(1)＝开始一对一对亮、light(0)＝全灭；now＝马上变成那样（拍图用）
    climb(x, z, k = 3) { rg0 = now; rgk = k; U.uRg.value.set(x, z, 0, 0); }, shine(k = 1) { U.uWB.value.x = WIN[0] * k; } /* 彩窗多亮（出场影片：先暗下去，王张开翅膀的时候整面亮起来） */, light(v, now2 = false) { want = v; pace = 3.4; win = 1; stay = false; if (now2) { lit = v * 12; rose = v; U.uLL.value.set(lit, rose); } }, get lit() { return lit; },
    // 人走进来：整间先是暗的，灯从门口开始一对一对慢慢往里亮（2026-12-26）；最里面的玫瑰窗等王醒来才亮
    //   hold＝先停在全暗（人还在推门、从门缝往里看的时候：2026-12-26）；走进来再叫一次 dawn() 才开始亮
    eye /* 镜头在哪：bossroom.js 每格填 */, dawn(sp = 1.35, hold = false) { want = 1; pace = sp; win = 0; lit = -2.4; rose = 0; stay = hold; U.uLL.value.set(lit, rose); },
    dispose() { root.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); noise.dispose(); grain.dispose(); map.dispose(); if (cube) cube.T.dispose(); for (const u of [U.uLV, LU.tStA, LU.tStN, LU.tAo, LU.tKnN]) if (u.value) u.value.dispose(); }, probe: () => ({ tris, draws, rockTris, obstacles: OBS.length, ripples: RP.filter((r) => now - r.t < 6).length, glows: RU.uLRn.value, lit: +lit.toFixed(1), buildMs: ms, lo }) };
}
