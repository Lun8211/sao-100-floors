// roomcfg.js — 新房间「森林大教堂」多大、光从哪来（2026-12-27）
//   查图、算光、挡人、烤光全部照这一份；位置单位是米：打斗正中间＝原点、水面 y＝0、大门在 (0, 0.42, 150) 朝 −Z
//   这支不能引用 three，node 和 Worker 也要读
// 查图用的那一大格：中心 (x, z)、正方形边长 S、往上看到多高 H（空气里的光、地面的表、小地图都是这一格）
export const BOX = { x: 0, z: -112, S: 700, H: 460, P: 0.55 };
// 水：整间都是浅湖。POOL＝会起浪的那一圈（以原点为中心）；DEPTH＝多深；DRY＝大门口的石阶从哪里开始往上
export const LAKE = { POOL: 131, DEPTH: 0.30, DRY: { z0: 138.4, n: 5, d: 1.35, h: 0.144, w: 26 } };
const F = (x) => { const s = String(+x.toFixed(5)); return /[.e]/.test(s) ? s : s + '.0'; };
export const BOX_GLSL = /* glsl */`
vec2 rUV(vec2 p) { return (p - vec2(${F(BOX.x)}, ${F(BOX.z)})) / ${F(BOX.S)} + 0.5; }
vec3 rUVW(vec3 P) { vec2 q = rUV(P.xz); return vec3(q.x, pow(clamp(P.y / ${F(BOX.H)}, 0.0, 1.0), ${F(BOX.P)}), q.y); }`;
export const rUV = (x, z) => [(x - BOX.x) / BOX.S + 0.5, (z - BOX.z) / BOX.S + 0.5];
export const rW = (y) => Math.min(1, Math.max(0, y / BOX.H)) ** BOX.P;

// 从外面照进来的光：dir＝往哪边照（不用管长度）、kind＝用哪一种颜色（0 窗外的阳光、1 窗外另一边的冷光、2 天花板洒下来的天光）
//   只有真的穿过彩窗玻璃、或从天花板的洞才进得来（lairsun.js 会把整间房照一次，记下「这条光线碰到的第一样东西多远、穿过什么颜色的玻璃」）
export const SUNS = [
  { name: '右边大圆窗和高窗', dir: [-346, -286, 14], kind: 0 },
  { name: '左边高窗', dir: [376, -286, -44], kind: 1 },
  { name: '天花板的洞', dir: [-120, -356, -160], kind: 2 },
];
export const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
