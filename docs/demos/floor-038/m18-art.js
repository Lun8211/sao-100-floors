// AI-assisted（Claude Code）· 第 38 層 M18 林口高品質對照試驗（B 版）：Blender 石灰岩／林下植物零件＋Poly Haven CC0 掃描貼圖。
// 只在 &art=17&mouth=1 由 m17-art.js 動態載入；沒有 mouth 參數時本檔、GLB 與九張貼圖都不下載，M17（A 版）完全照舊。
// 介面：initMouth(ctx) → { update(x, y, z), drop(), shaderFail(log), mode(), info }；ctx 由 m17-art.js 提供（共用 uniform、注入函式、M17 的網格與材質）。
// 做法：全部是疊加與「換材質」——A 的幾何、材質物件、葉簾、碰撞、路線、視點、天空、曝光都不改；
//   B 開：(1) M17 地表網格 g1–g3 與岩石網格 c／d 改掛 B 材質（原 M17 著色器＋樣段範圍內混入掃描貼圖的色彩細節、法線、粗糙度）；
//         (2) 顯示 m18 群組（GLB 零件依地形擺放後合批：左崖層疊岩面、草坡露頭與小石、可見坡面與中遠景山脊的岩稜、河岸巨石、蕨／草／灌叢／落葉）。
//   A 開：材質掛回 M17 原物件、m18 群組隱藏——同頁、原地、原視角即時切換，不動鏡頭與玩家。
// 樣段範圍：林口座標 a > −33（v17-a 之前約 10 m 起，淡入 8 m）或 b > 12（出林後下山道一側）；範圍外 B 材質的輸出與 A 相同。
// 貼圖：九張（三套 × diff sRGB／nor_gl OpenGL／rough 線性）。色彩不直接用掃描色：取「貼圖 ÷ 該張平均色」當相對明暗與色偏，乘在 M17 原配色與暖灰金石灰岩色上，
//   所以曝光與主構圖不變。地表材質共 12 個取樣器（M17 的 3 個＋9 張）＋陰影圖 1，低於 WebGL2 保證下限 16；q17=low 只取 diff（6 個取樣）。
// 不加碰撞（沒有新的隱形牆）；大岩只放在離小徑 6 m 以上或不可站立的陡坡上；林口視廊內只放低於視線的東西；不加樹（不擋橋）。
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const D2R = Math.PI / 180, TAU = Math.PI * 2;
const SETS = [['r', 'rock_face_03'], ['g', 'forest_ground_04'], ['a', 'aerial_grass_rock']], MAPS = [['D', 'diff'], ['N', 'nor_gl'], ['R', 'rough']];
const NEED = ['m18_crag_A', 'm18_crag_B', 'm18_crag_C', 'm18_cliff_A', 'm18_cliff_B', 'm18_outcrop_A', 'm18_boulder_A', 'm18_stones_A', 'm18_fern_A', 'm18_grass_A'];
const PLANT = { fern: [0.12, 0.8], grass: [0.24, 0.9], herb: [0.08, 0.7], shrub: [0.06, 0.6], flower: [0.2, 0.5], log: [0, 0], litter: [0, 0.1] }; // [擺動, 透光]
const CAP = { tris: 335000, grass: 3000, fern: 240, far: 30000, bk: { 'rk-near': 40000, 'rk-slope': 46000, 'rk-cliff': 66000 } }; // far＝留給中遠景（*-far 桶）的面數；bk＝各岩桶上限 // B 新增幾何的自訂上限（高畫質）；超過就不再放

const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const within = (p, ms, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${what}逾時（${ms / 1000} 秒）`)), ms))]);

// ---------------------------------------------------------------- 著色器片段（GLSL 字串內不放中文）
const FP18 = `
uniform sampler2D m18_rD; uniform sampler2D m18_rN; uniform sampler2D m18_rR;
uniform sampler2D m18_gD; uniform sampler2D m18_gN; uniform sampler2D m18_gR;
uniform sampler2D m18_aD; uniform sampler2D m18_aN; uniform sampler2D m18_aR;
uniform vec3 m18_avR; uniform vec3 m18_avG; uniform vec3 m18_avA;
vec3 m18_rel(vec3 c, vec3 av) { return clamp(c / max(av, vec3(0.012)), 0.12, 2.8); }
float m18_lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float m18_zone(vec3 wp) { vec2 e = vec2(wp.x - uW0.x, -wp.z - uW0.y); vec2 ab = vec2(dot(e, uW0.zw), dot(e, uW1.xy)); return max(smoothstep(-33.0, -25.0, ab.x), smoothstep(12.0, 20.0, ab.y)); }
`;
// 地表：插在 M17「colG *= mix(0.55, 1.0, dM.b);」之前（此時 colG 是 M17 混好的底色、尚未乘接地暗部與林蔭）
const GROUND_COL = `
float k18 = m18_zone(vWp);
vec2 w18 = (a2.rg - 0.5) * 0.3;
float dn18 = 1.0 - smoothstep(10.0, 48.0, camD);
vec2 uF18 = gp * 0.47 + w18; vec2 uA18 = gp * 0.29 + w18.yx;
vec3 rFn18 = m18_rel(texture2D(m18_gD, uF18).rgb, m18_avG);
vec3 rFf18 = m18_rel(texture2D(m18_gD, vec2(gp.y, -gp.x) * 0.093 + 0.37).rgb, m18_avG);
vec3 rAn18 = m18_rel(texture2D(m18_aD, uA18).rgb, m18_avA);
vec3 rAf18 = m18_rel(texture2D(m18_aD, vec2(-gp.y, gp.x) * 0.061 + 0.13).rgb, m18_avA);
vec3 relF = mix(rFf18, rFn18 * (0.6 + 0.4 * rFf18), dn18);
vec3 relA = mix(rAf18, rAn18 * (0.55 + 0.45 * rAf18), dn18);
float lF18 = m18_lum(relF); float lA18 = m18_lum(relA);
float fl18 = smoothstep(0.25, 0.65, frs + (a2.a - 0.5) * 0.3 + (lF18 - 1.0) * 0.12);
float grn18 = relA.g - 0.5 * (relA.r + relA.b);
float bare18 = (1.0 - smoothstep(-0.16, 0.02, grn18)) * smoothstep(0.40, 0.62, a3.a + (a1.b - 0.5) * 0.3);
vec3 lime18 = mix(vec3(0.64, 0.59, 0.48), vec3(0.72, 0.61, 0.41), a2.a);
vec3 soil18 = zSoil * mix(vec3(1.0), relF, 0.85);
vec3 gB18 = zGrass * mix(vec3(1.0), min(relA, vec3(1.3)) * vec3(1.05, 1.0, 0.84), 0.7);
gB18 = mix(gB18, lime18 * (0.42 + 0.3 * min(lA18, 1.2)), bare18 * 0.3);
gB18 = mix(gB18, soil18 * 0.95, smoothstep(0.52, 0.70, a2.b + (lA18 - 1.0) * 0.25) * opn * 0.25);
vec3 fB18 = zFloor * mix(vec3(1.0), relF, 0.9);
fB18 = mix(fB18, zLitter * relF * 1.1, smoothstep(1.05, 1.5, lF18) * 0.5);
vec3 flat18 = mix(gB18, fB18, fl18);
float wr18 = clamp(wornW * (1.0 + (1.0 - lF18) * 0.35), 0.0, 1.0);
flat18 = mix(flat18, mix(zLitter, zSoil, 0.45 + 0.4 * opn) * mix(vec3(1.0), min(relF, vec3(1.2)), 0.9), wr18 * 0.62);
float tr18 = smoothstep(0.30, 0.70, trailW + (lF18 - 1.0) * 1.2 * trailW * (1.0 - trailW));
flat18 = mix(flat18, soil18, tr18);
vec3 grav18 = zGrav * mix(vec3(1.0), relF, 0.8);
vec3 t18 = abs(gN); t18 *= t18; t18 *= t18;
float wx18 = t18.x / max(t18.x + t18.z, 0.0001);
vec2 uRz18 = vec2(vWp.x, vWp.y) * 0.19 + w18; vec2 uRx18 = vec2(vWp.z, vWp.y) * 0.19 + w18;
vec3 relR = m18_rel(mix(texture2D(m18_rD, uRz18).rgb, texture2D(m18_rD, uRx18).rgb, wx18), m18_avR);
vec3 rock18 = mix(zRock, vec3(0.66, 0.60, 0.47) * (0.75 + 0.5 * a2.b), 0.45) * mix(vec3(1.0), relR, 0.9);
colG = mix(colG, mix(mix(flat18, grav18, gravW * 0.8), rock18, rockW), k18);
`;
// 地表：接在 M17 的 m17N／m17R 之後（q17=low 不加這段）
const GROUND_NRM = `
vec3 nF18 = texture2D(m18_gN, uF18).xyz * 2.0 - 1.0;
vec3 nA18 = texture2D(m18_aN, uA18).xyz * 2.0 - 1.0;
vec3 nRz18 = texture2D(m18_rN, uRz18).xyz * 2.0 - 1.0; vec3 nRx18 = texture2D(m18_rN, uRx18).xyz * 2.0 - 1.0;
vec3 gFl18 = mix(vec3(-nA18.x, 0.0, -nA18.y), vec3(-nF18.x, 0.0, -nF18.y), fl18);
vec3 gR18 = mix(vec3(-nRz18.x, -nRz18.y, 0.0), vec3(0.0, -nRx18.y, -nRx18.x), wx18);
float nk18 = (1.0 - smoothstep(26.0, 90.0, camD)) * kb * k18;
m17N = m17Bend(m17N, mix(gFl18, gR18, rockW) * 1.25, nk18);
float r18 = mix(mix(texture2D(m18_aR, uA18).g, texture2D(m18_gR, uF18).g, fl18), mix(texture2D(m18_rR, uRz18).g, texture2D(m18_rR, uRx18).g, wx18), rockW);
m17R = mix(m17R, clamp(r18 * 1.05, 0.5, 1.0), 0.8 * k18 * kb);
`;
const GROUND_AT = 'colG *= mix(0.55, 1.0, dM.b);';
// M17 既有岩塊（solid 材質的岩分支）：加掃描岩面的色彩細節、法線與粗糙度
const SOLID_AT = 'colS = m17Rock(vWp, gN, dM.a, sGrad, sCrack); sGrad *= 2.6; m17R = 0.86;';
const SOLID_ADD = (lite) => `
  { float k18 = m18_zone(vWp); vec3 t18 = abs(gN); t18 *= t18; t18 *= t18;
    float wx18 = t18.x / max(t18.x + t18.z, 0.0001); float tp18 = smoothstep(0.5, 0.8, t18.y / max(t18.x + t18.y + t18.z, 0.0001));
    vec2 uRz18 = vWp.xy * 0.23; vec2 uRx18 = vWp.zy * 0.23;
    vec3 rD18 = mix(mix(texture2D(m18_rD, uRz18).rgb, texture2D(m18_rD, uRx18).rgb, wx18), texture2D(m18_rD, vWp.xz * 0.23).rgb, tp18);
    colS = mix(colS, mix(colS, vec3(0.68, 0.62, 0.48), 0.4) * mix(vec3(1.0), m18_rel(rD18, m18_avR), 0.9), k18);
${lite ? '' : `    vec3 nz18 = texture2D(m18_rN, uRz18).xyz * 2.0 - 1.0; vec3 nx18 = texture2D(m18_rN, uRx18).xyz * 2.0 - 1.0;
    sGrad = mix(sGrad, sGrad * 0.5 + mix(vec3(-nz18.x, -nz18.y, 0.0), vec3(0.0, -nx18.y, -nx18.x), wx18) * 1.2, k18 * (1.0 - tp18));
    m17R = mix(m17R, clamp(mix(texture2D(m18_rR, uRz18).g, texture2D(m18_rR, uRx18).g, wx18), 0.55, 1.0), k18);`}
  }
`;
// GLB 岩（m18_rock）：aC＝頂點遮罩（R 凹處、G 苔、B 積土），aT＝[色偏 rgb, 貼圖尺度]
const ROCK_SH = (lite) => ({
  vp: 'attribute vec3 aC; attribute vec4 aT; varying vec3 vC; varying vec4 vT;', vb: 'vC = aC; vT = aT;', fp: `${FP18}varying vec3 vC; varying vec4 vT;`,
  map: `
vec4 dM = m17Data(vWp);
float camD = length(vViewPosition);
vec3 gN = normalize(vWn);
vec3 t18 = abs(gN); t18 *= t18; t18 *= t18;
float wx18 = t18.x / max(t18.x + t18.z, 0.0001);
float tp18 = smoothstep(0.5, 0.8, t18.y / max(t18.x + t18.y + t18.z, 0.0001));
vec4 nz18 = texture2D(uNA, vWp.xz * 0.047 + vWp.y * 0.031);
vec2 w18 = (nz18.rg - 0.5) * 0.12;
vec3 q18 = vWp * vT.w;
vec2 uz18 = q18.xy * 0.21 + w18; vec2 ux18 = q18.zy * 0.21 + w18; vec2 uy18 = q18.xz * 0.21 + w18;
vec3 rel18 = m18_rel(mix(mix(texture2D(m18_rD, uz18).rgb, texture2D(m18_rD, ux18).rgb, wx18), texture2D(m18_rD, uy18).rgb, tp18), m18_avR);
vec3 mac18 = m18_rel(mix(texture2D(m18_rD, q18.xy * 0.047 + 0.3).rgb, texture2D(m18_rD, q18.zy * 0.047 + 0.3).rgb, wx18), m18_avR);
float bed18 = vWp.y * 0.55 + dot(vWp.xz, vec2(0.13, -0.09)) + (nz18.b - 0.5) * 2.2;
float band18 = texture2D(uNA, vec2(bed18 * 0.09, bed18 * 0.021 + 0.4)).a;
vec3 col18 = mix(vec3(0.66, 0.61, 0.50), vec3(0.74, 0.62, 0.40), smoothstep(0.35, 0.7, band18) * 0.75);
col18 = mix(col18, vec3(0.72, 0.70, 0.64), smoothstep(0.55, 0.8, nz18.a) * 0.35);
col18 *= vT.rgb * mix(vec3(1.0), rel18, 0.85) * mix(vec3(1.0), mac18, 0.45) * (0.86 + 0.28 * nz18.b);
col18 *= mix(0.5, 1.0, vC.r);
col18 = mix(col18, col18 * vec3(0.80, 0.70, 0.58), (1.0 - vC.r) * 0.5);
float lr18 = m18_lum(rel18);
vec3 so18 = mix(vec3(0.115, 0.082, 0.055), vec3(0.31, 0.24, 0.165), 1.0 - dM.a) * m18_rel(texture2D(m18_gD, vWp.xz * 0.43).rgb, m18_avG);
float dirt18 = smoothstep(0.35, 0.75, vC.b + (1.0 - lr18) * 0.3);
col18 = mix(col18, so18, dirt18 * 0.85);
vec3 mo18 = mix(vec3(0.24, 0.30, 0.10), vec3(0.13, 0.20, 0.06), dM.a) * m18_rel(texture2D(m18_aD, vWp.xz * 0.37).rgb, m18_avA);
float moss18 = smoothstep(0.4, 0.75, vC.g * (0.55 + 0.6 * dM.a) + (nz18.a - 0.5) * 0.5) * (1.0 - dirt18 * 0.6);
col18 = mix(col18, mo18, moss18 * 0.8);
diffuseColor.rgb = col18;
${lite ? 'vec3 m17N = gN; float m17R = 0.88;' : `vec3 na18 = texture2D(m18_rN, uz18).xyz * 2.0 - 1.0; vec3 nb18 = texture2D(m18_rN, ux18).xyz * 2.0 - 1.0; vec3 nc18 = texture2D(m18_rN, uy18).xyz * 2.0 - 1.0;
vec3 g18 = mix(mix(vec3(-na18.x, -na18.y, 0.0), vec3(0.0, -nb18.y, -nb18.x), wx18), vec3(-nc18.x, 0.0, -nc18.y), tp18);
vec3 m17N = m17Bend(gN, g18 * 1.3, 1.0 - 0.75 * smoothstep(40.0, 150.0, camD));
float m17R = clamp(mix(texture2D(m18_rR, uz18).g, texture2D(m18_rR, ux18).g, wx18), 0.55, 1.0);`}
m17R = mix(m17R, 0.95, max(dirt18, moss18));
`,
  col: 'diffuseColor.rgb *= m17Lit(max(m17Shade(vWp, dM.g), 0.5));',
  nrm: 'normal = normalize((viewMatrix * vec4(m17N, 0.0)).xyz);', rough: 'roughnessFactor = m17R;',
});
// GLB 植物（m18_plant）：aC＝葉色（已乘色偏），aW＝[擺動權重, 透光]；風與玩家撥動沿用 M17 的共用 uniform（uT／uWind／uP）
const PLANT_SH = {
  vp: 'attribute vec3 aC; attribute vec2 aW; varying vec3 vPc; varying vec2 vPw;', fp: 'varying vec3 vPc; varying vec2 vPw;',
  vb: `
float t18 = uT * 1.7 + m17w.x * 0.53 + m17w.z * 0.41;
float gu18 = 0.55 + 0.45 * sin(uT * 0.45 + dot(m17w.xz, vec2(0.031, 0.047)));
vec2 sw18 = (uWind.xy * (sin(t18) + 0.45 * sin(t18 * 2.3 + 1.7)) + vec2(-uWind.y, uWind.x) * 0.5 * cos(uT * 1.1 + m17w.z * 0.37 - m17w.x * 0.23)) * aW.x * uWind.z * gu18;
vec2 dp18 = m17w.xz - uP.xz; float dl18 = length(dp18) + 0.0001;
float in18 = (1.0 - smoothstep(0.25, 1.0, dl18)) * uP.w * (1.0 - smoothstep(0.2, 1.7, abs(m17w.y - uP.y - 0.4)));
float pk18 = min(aW.x * 5.0, 1.0);
m17w.xz += (dp18 / dl18) * in18 * pk18 * 0.35 + sw18;
m17w.y -= dot(sw18, sw18) * 0.6 + in18 * pk18 * 0.12;
vPc = aC; vPw = aW;
`,
  map: `
float camD = length(vViewPosition);
diffuseColor.rgb = vPc * (0.72 + 0.56 * texture2D(uNA, vWp.xz * 0.13 + vWp.y * 0.09).b);
`,
  col: 'vec4 dM = m17Data(vWp); float sh17 = m17Shade(vWp, dM.g); diffuseColor.rgb *= m17Lit(sh17);',
  nrm0: 'normal = normalize((viewMatrix * vec4(normalize(vWn), 0.0)).xyz);',
  emis: '{ vec3 vd18 = normalize(vWp - cameraPosition); float bk18 = pow(max(dot(vd18, uSun), 0.0), 2.0); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.66, 0.74, 0.30) * (0.04 + 0.5 * bk18) * sh17 * vPw.y; }',
};

export async function initMouth(ctx) {
  const { T, api, geo, qual, note } = ctx, { M8, W1, renderer } = api, t0 = performance.now();
  const { toW, fromW, rnd, fbm, ss, clamp, lerp } = W1, QD = qual === 'high' ? 1 : qual === 'mid' ? 0.62 : 0.36, lite = qual === 'low';
  const info = { state: 'loading', mode: 'A', requested: true, quality: qual, glb: null, textures: { count: 0, list: [] }, loadMs: 0, buildMs: 0, stats: null, switches: 0, lastSwitchMs: 0, errors: [], note: '' };
  window.__m18 = info; document.body.dataset.m18 = 'loading'; document.body.dataset.m18Mode = 'A';
  const gl = renderer.getContext(), units = gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS);
  if (units < 16) throw new Error(`這台裝置的片段取樣器上限只有 ${units}（需要 16）`);

  // ---------------------------------------------------------------- 載入：GLB 與九張貼圖（都成功才算；任何一項失敗＝整個 B 不啟用）
  const url = (f) => new URL(`./assets/m18/${f}`, import.meta.url).href, glbUrl = url('mouth.glb'), tl = new T.TextureLoader(), aniso = Math.min(lite ? 2 : 8, renderer.capabilities.getMaxAnisotropy());
  const jobs = [within(new GLTFLoader().loadAsync(glbUrl), 40000, '載入 mouth.glb')];
  for (const [, set] of SETS) for (const [, map] of MAPS) jobs.push(within(tl.loadAsync(url(`${set}_${map}.webp`)), 40000, `載入 ${set}_${map}.webp`));
  const res = await Promise.allSettled(jobs), bad = res.map((r, i) => (r.status === 'rejected' ? `${i ? jobs.length && `貼圖 ${i}` : 'GLB'}：${r.reason && r.reason.message ? r.reason.message : r.reason}` : null)).filter(Boolean);
  const own = [];
  for (const r of res.slice(1)) if (r.status === 'fulfilled') own.push(r.value);
  const disposeAll = () => { for (const o of own) { try { o.dispose(); } catch (e) { /* 已釋放 */ } } };
  if (bad.length) { disposeAll(); throw new Error(`資源載入失敗（${bad.length}/${jobs.length}）——${bad.slice(0, 3).join('；')}`); }
  const U18 = {}, avg = {};
  { const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c2 = cv.getContext('2d', { willReadFrequently: true }), lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    let k = 1;
    for (const [sk, set] of SETS) for (const [mk, map] of MAPS) {
      const tx = res[k++].value, img = tx.image, name = `${set}_${map}.webp`;
      if (!img || !img.width) throw new Error(`${name} 沒有影像資料`);
      tx.colorSpace = mk === 'D' ? T.SRGBColorSpace : T.NoColorSpace; tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.anisotropy = aniso; tx.minFilter = T.LinearMipmapLinearFilter; tx.magFilter = T.LinearFilter; tx.generateMipmaps = true; tx.name = `m18-${name}`; tx.needsUpdate = true;
      U18[`m18_${sk}${mk}`] = { value: tx };
      info.textures.list.push({ name, w: img.width, h: img.height });
      if (mk === 'D') { // 平均色（線性）：著色器用「貼圖 ÷ 平均」取相對明暗，色調與曝光由 M17 原配色決定
        let a = [0.2, 0.2, 0.2];
        try { c2.clearRect(0, 0, 32, 32); c2.drawImage(img, 0, 0, 32, 32); const d = c2.getImageData(0, 0, 32, 32).data; a = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) { a[0] += lin(d[i]); a[1] += lin(d[i + 1]); a[2] += lin(d[i + 2]); } a = a.map((v) => Math.max(0.02, v / 1024)); }
        catch (e) { info.errors.push(`${name} 平均色讀取失敗，用預設值`); }
        avg[sk] = a; U18[`m18_av${sk.toUpperCase()}`] = { value: new T.Vector3(a[0], a[1], a[2]) };
      }
    } }
  info.textures.count = info.textures.list.length; info.textures.avg = avg; info.textures.anisotropy = aniso; info.textures.units = units;

  // ---------------------------------------------------------------- 零件：自 GLB 取出頂點（位置、法線、頂點色）
  const kit = {};
  { const root = res[0].value.scene, v3 = new T.Vector3(), nm = new T.Matrix3();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      let name = (o.userData && o.userData.name) || o.name || '';
      if (!/^m18_[a-z]+_[A-Z](_lod)?$/.test(name)) name = name.replace(/_\d+$/, '');
      if (!/^m18_/.test(name) && o.parent) name = (o.parent.userData && o.parent.userData.name) || o.parent.name || name;
      const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
      if (!P || !N) return;
      const nv = P.count, p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), c = new Float32Array(nv * 3), idx = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: nv }, (_, i) => i);
      nm.getNormalMatrix(o.matrixWorld);
      const bb = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
      for (let i = 0; i < nv; i++) {
        v3.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); p.set([v3.x, v3.y, v3.z], i * 3);
        bb[0] = Math.min(bb[0], v3.x); bb[1] = Math.max(bb[1], v3.x); bb[2] = Math.min(bb[2], v3.y); bb[3] = Math.max(bb[3], v3.y); bb[4] = Math.min(bb[4], v3.z); bb[5] = Math.max(bb[5], v3.z);
        v3.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); n.set([v3.x, v3.y, v3.z], i * 3);
        if (C) c.set([C.getX(i), C.getY(i), C.getZ(i)], i * 3); else c.set([0.8, 0.2, 0.2], i * 3);
      }
      const kind = name.split('_')[1] || '';
      kit[name] = { name, kind, p, n, c, idx, nv, tris: idx.length / 3, bb, col: !!C, plant: kind in PLANT };
    });
    root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); for (const m of [].concat(o.material || [])) m.dispose(); } }); }
  const miss = NEED.filter((k) => !kit[k]);
  if (miss.length) { disposeAll(); throw new Error(`mouth.glb 缺少零件：${miss.join('、')}（找到 ${Object.keys(kit).join('、') || '無'}）`); }
  const has = (k) => !!kit[k], pick = (list, r) => { const ok = list.filter(has); return ok[Math.min(ok.length - 1, Math.floor(r * ok.length))]; };
  const glbTris = Object.values(kit).reduce((a, k) => a + k.tris, 0);
  if (!Object.values(kit).some((k) => !k.plant && k.col)) note.push('M18：GLB 的岩沒有頂點色，凹處、苔與積土遮罩改用預設值');
  let outward = 0; // 封閉岩體的有號體積：負值代表繞向相反，改成雙面繪製
  { const k = kit.m18_crag_A; for (let i = 0; i < k.idx.length; i += 3) { const a = k.idx[i] * 3, b = k.idx[i + 1] * 3, c = k.idx[i + 2] * 3; outward += dot([k.p[a], k.p[a + 1] - 1.5, k.p[a + 2]], cross([k.p[b], k.p[b + 1] - 1.5, k.p[b + 2]], [k.p[c], k.p[c + 1] - 1.5, k.p[c + 2]])); } }
  info.loadMs = performance.now() - t0;
  const rs = (typeof performance.getEntriesByType === 'function' ? performance.getEntriesByType('resource') : []).filter((e) => e.name.includes('/assets/m18/'));
  const sizeOf = (f) => { const e = rs.find((x) => x.name.endsWith(f)); return e ? e.encodedBodySize || e.transferSize || 0 : 0; };
  for (const t of info.textures.list) t.bytes = sizeOf(t.name);
  info.glb = { url: glbUrl, bytes: sizeOf('mouth.glb'), meshes: Object.keys(kit).length, tris: glbTris, names: Object.keys(kit), vertexColor: Object.values(kit).every((k) => k.col), winding: outward >= 0 ? 'ok' : 'flipped' };
  info.textures.bytes = info.textures.list.reduce((a, t) => a + (t.bytes || 0), 0);
  const tBuild = performance.now();

  // ---------------------------------------------------------------- 地形與小徑的查詢（只讀：地形函式、M17 的 surf／trail／forestF）
  const gY = (x, n) => M8.groundY(x, n), WL = geo.WL, TC = W1.TERRACE, eyeC = geo.hero.eye;
  const dR = (a, b, r) => Math.min(a - r[0], r[1] - a, b - r[2], r[3] - b), RF = [-194, 14, -46, 44], RS = [-2, 130, -46, 82], RC = [-150, 217, -104, -38];
  const overlay = (x, n) => { const [a, b] = toW(x, n); if (Math.max(dR(a, b, RF), dR(a, b, RS), dR(a, b, RC)) > 1) return true; const t = geo.trail(x, n); return t.s > WL - 5 && t.d < 40; }; // M17 地表覆層的範圍（與 m17-geo 的 depth 同式）
  const ground = (x, n) => (overlay(x, n) ? geo.surf(x, n) : gY(x, n));
  if (api.M21 && api.M21.ON) api.m18kit = { old21: geo.old21 || [], kit, PLANT, trail: geo.trail, ground, overlay, sEnd: geo.S_END, tex: { ...U18, uNA: ctx.U && ctx.U.uNA } }; /* tex：m21-grass 沿用已載入的貼圖與雜訊 */ // M21 第九步（只在 road=21）：讓 m21-veg.js 重用已解碼的林下零件，不另載 GLB
  const grad = (x, n, f = gY, h = 1) => [(f(x + h, n) - f(x - h, n)) / (2 * h), (f(x, n + h) - f(x, n - h)) / (2 * h)];
  const steep = (x, n) => { const g = grad(x, n); return Math.hypot(g[0], g[1]); };
  const steepS = (x, n) => { const g = grad(x, n, geo.surf, 1.2); return Math.hypot(g[0], g[1]); }; // 近處密集取樣用 M17 地表格網（有快取）
  const hitsM17 = (x, n, R) => geo.solids.some((c) => Math.hypot(x - c[0], n - c[1]) < c[2] + R); // 不與 M17 的樹幹、岩塊相疊
  const nrmAt = (x, n, f, h) => { const g = grad(x, n, f, h); return unit([-g[0], 1, g[1]]); };
  const terrD = (x, n) => Math.hypot(x - TC.c[0], n - TC.c[1]);
  const inView = (a, b) => a > 2.5 && b > -0.62 * a - 3.5 && b < 0.95 * a + 6; // 林口開景視廊（與 m17-geo 同式）
  const lowFromEye = (x, n, top) => Math.atan2(top - eyeC[2], Math.hypot(x - eyeC[0], n - eyeC[1])) < -4 * D2R;
  const offRoute = (x, n, d) => { if (M8.solidAt(x, n)) return false; const rq = M8.nearRoute ? M8.nearRoute(x, n, d + 4) : null; return !rq || rq.d >= d; };
  const frame = (yaw, up) => { const Y = unit(up), c = Math.cos(yaw), s = Math.sin(yaw); let X = [c, 0, -s]; const d = dot(X, Y); X = unit([X[0] - Y[0] * d, X[1] - Y[1] * d, X[2] - Y[2] * d]); return [X, Y, cross(X, Y)]; };
  const mixUp = (nr, k) => unit([nr[0] * k, 1 - k + nr[1] * k, nr[2] * k]);
  // 小徑折線（短導覽同一條）：里程 → 位置、切線、右向
  const TP = geo.tour.pts, TS = [0];
  for (let i = 1; i < TP.length; i++) TS.push(TS[i - 1] + Math.hypot(TP[i][0] - TP[i - 1][0], TP[i][1] - TP[i - 1][1]));
  const station = (s) => { let i = 1; while (i < TP.length - 1 && TS[i] < s) i++; const a = TP[i - 1], b = TP[i], l = TS[i] - TS[i - 1] || 1, t = clamp((s - TS[i - 1]) / l, 0, 1), tx = (b[0] - a[0]) / l, tn = (b[1] - a[1]) / l; return { p: [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], t: [tx, tn], r: [tn, -tx] }; };
  const S0 = WL - 30, S1 = Math.min(TS[TS.length - 1], geo.S_END);

  // ---------------------------------------------------------------- 合批桶
  const BK = {}, placed = [];
  const bucket = (id, plant) => BK[id] || (BK[id] = { id, plant, list: [], nv: 0, ni: 0, tris: 0, n: 0 });
  let total = 0;
  const cnt = {};
  function put(id, name, O, F, s, tint, w = 1) { // O＝three 座標原點、F＝[X, Y, Z] 單位軸、s＝縮放（數或 [x, y, z]）、tint＝色偏、w＝岩的貼圖尺度
    const k = kit[name];
    if (!k || total + k.tris > CAP.tris * (0.4 + 0.6 * QD) - (/far$/.test(id) ? 0 : CAP.far)) return false;
    if (CAP.bk[id] && BK[id] && BK[id].tris + k.tris > CAP.bk[id]) return false;
    const b = bucket(id, k.plant), sc = typeof s === 'number' ? [s, s, s] : s;
    b.list.push({ k, O, F, sc, tint, w }); b.nv += k.nv; b.ni += k.idx.length; b.tris += k.tris; b.n++; total += k.tris; cnt[k.kind] = (cnt[k.kind] || 0) + 1;
    return true;
  }
  const farFrom = (x, n, d) => placed.every((q) => Math.hypot(x - q[0], n - q[1]) > d + q[2]);
  const ROCK_T = (seed, k = 1) => { const v = (0.9 + 0.2 * rnd(seed, 23)) * k; return [v, v * (0.955 + 0.03 * rnd(seed, 29)), v * (0.86 + 0.1 * rnd(seed, 31))]; };
  // 封閉岩體（岩脊、巨石）：以腳印內最低地表為基準下埋，上坡側自然埋入
  function crag(id, name, x, n, s, seed, o = {}) {
    if (id === 'rk-slope' && api.M21 && api.M21.ON) { const L = api.M21.lat(x, n, 72); if (L && L.o < 0 && L.d > 222 && L.d < 420) return false; } // road=21：岩廊下方小溪谷不放大塊坡面岩（近看是插在坡裡的薄片；M20 浮雕在同一帶也讓開）
    const k = kit[name];
    if (!k || hitsM17(x, n, Math.max(-k.bb[0], k.bb[1]) * s * 0.5)) return false;
    const f = o.f || ground, g = grad(x, n), gl2 = Math.hypot(g[0], g[1]) || 1e-6, yaw = o.yaw ?? Math.atan2(-g[0] / gl2, g[1] / gl2) + (rnd(seed, 3) < 0.5 ? Math.PI : 0) + (rnd(seed, 5) - 0.5) * 0.9; // 長軸大致沿等高線
    const F = frame(yaw, mixUp(nrmAt(x, n, gY, 2), o.tilt ?? 0.3)), hx = Math.max(-k.bb[0], k.bb[1]) * s * 0.75, hz = Math.max(-k.bb[4], k.bb[5]) * s * 0.8;
    const c0 = f(x, n); let lo = c0;
    for (const [u, v] of [[hx, 0], [-hx, 0], [0, hz], [0, -hz], [hx * 0.6, hz * 0.6], [-hx * 0.6, -hz * 0.6]]) lo = Math.min(lo, f(x + F[0][0] * u + F[2][0] * v, n - F[0][2] * u - F[2][2] * v));
    lo = c0 - (c0 - lo) * (o.lk ?? 1); // lk<1：稜線上不以腳印極端最低點為基準（配合較大的 tilt 貼坡，不懸空）
    const ok = put(id, name, [x, lo - (o.sink ?? 0.18 * s), -n], F, s, ROCK_T(seed, o.tone || 1), o.w || 1);
    if (ok) placed.push([x, n, Math.max(hx, hz)]);
    return ok;
  }
  // 貼地件（露頭、土石堆、小石組、植物）：原點貼地表、軸向依地表法線傾斜
  function lay(id, name, x, n, s, seed, tint, o = {}) {
    const f = o.f || ground, F = frame(TAU * rnd(seed, 7), mixUp(nrmAt(x, n, f, o.h || 0.8), o.tilt ?? 0.85));
    return put(id, name, [x, f(x, n) - (o.sink ?? 0.04) * (typeof s === 'number' ? s : s[1]), -n], F, s, tint, o.w || 1);
  }

  // ---------------------------------------------------------------- 1. 左崖：層疊岩面（峭壁面貼著陡坡、岩脊半埋）
  { const cand = [];
    for (let a = -24, i = 0; a < 150; a += 6.5, i++) for (let b = -100, j = 0; b < -34; b += 5.5, j++) {
      const ja = a + 6.5 * rnd(i * 3 + 7, j * 5 + 1), jb = b + 5.5 * rnd(j * 7 + 3, i + 11), [x, n] = fromW(ja, jb), st = steep(x, n);
      if (st < 0.5 || M8.solidAt(x, n) || geo.trail(x, n).d < 9 || !overlay(x, n)) continue;
      cand.push({ x, n, st, a: ja, b: jb, seed: i * 131 + j * 17 + 1800, w: st + 0.5 * fbm(ja / 19 + 5, jb / 13 - 2) + 0.25 * rnd(i, j + 41) });
    }
    cand.sort((p, q) => q.w - p.w);
    let nc = 0, nr = 0;
    const maxC = Math.round(16 * (0.5 + 0.5 * QD)), maxR = Math.round(9 * (0.5 + 0.5 * QD));
    for (const c of cand) {
      if (nc >= maxC && nr >= maxR) break;
      if (c.st < 0.8 && nc + nr >= 8) continue; // 陡面不夠時最多用較緩的坡補到 8 件
      const asCrag = rnd(c.seed, 61) < 0.36 || nc >= maxC;
      if (asCrag) { if (nr < maxR && farFrom(c.x, c.n, 5) && crag('rk-cliff', pick(['m18_crag_A', 'm18_crag_B', 'm18_crag_C'], rnd(c.seed, 63)), c.x, c.n, 0.75 + 0.7 * rnd(c.seed, 65), c.seed, { tilt: 0.35 })) nr++; continue; }
      const name = pick(['m18_cliff_A', 'm18_cliff_B'], rnd(c.seed, 67)), k = kit[name], s = 1.15 + 0.75 * rnd(c.seed, 69), W = (k.bb[1] - k.bb[0]) * s, H = k.bb[3] * s;
      if (!farFrom(c.x, c.n, W * 0.3)) continue;
      const g = grad(c.x, c.n), gl2 = Math.hypot(g[0], g[1]) || 1e-6, h = [-g[0] / gl2, 0, g[1] / gl2], th = Math.atan(c.st), ph = (Math.PI / 2 - th) * 0.8, cp = Math.cos(ph), sp = Math.sin(ph);
      const Y = [-h[0] * sp, cp, -h[2] * sp], Z = [h[0] * cp, sp, h[2] * cp], X = cross(Y, Z), O = [c.x, geo.surf(c.x, c.n), -c.n];
      const dv = () => { let hi = -1e9, lo = 1e9; for (const u of [-0.4, 0, 0.4]) for (const v of [0.07, 0.5, 0.92]) { const px = O[0] + X[0] * u * W + Y[0] * v * H, py = O[1] + X[1] * u * W + Y[1] * v * H, pz = O[2] + X[2] * u * W + Y[2] * v * H, d = py - geo.surf(px, -pz); hi = Math.max(hi, d); lo = Math.min(lo, d); } return [hi, lo]; };
      const q = (dv()[0] - 0.4 * s) / (sp + cp * c.st); // 最凸處露出坡面約 0.4 s（原本整片埋到坡面下 0.25 m），其餘仍插在坡內
      O[0] -= Z[0] * q; O[1] -= Z[1] * q; O[2] -= Z[2] * q;
      if (dv()[1] < -2.4 * s) continue; // 坡面太彎，整片會埋掉
      if (put('rk-cliff', name, O, [X, Y, Z], [s * 1.1, s, s * 1.7], ROCK_T(c.seed), 1)) { nc++; placed.push([c.x, c.n, W * 0.3]); }
    }
    info.cliff = { candidates: cand.length, panels: nc, crags: nr }; }

  // ---------------------------------------------------------------- 2. 沿小徑兩側（s＝林口前 30 m → 出林 104 m）：近地面的岩、蕨、草、落葉
  const G_OPEN = [0.95, 1.0, 0.8], G_DRY = [1.25, 1.08, 0.7];
  let nGrass = 0, nFern = 0;
  for (let s = S0, i = 0; s < S1; s += 0.62, i++) {
    const st = station(s), open0 = s > WL + 1;
    for (let l = -13, j = 0; l <= 13; l += 0.62, j++) {
      const lat = l + 0.5 * (rnd(i * 3 + 5, j * 7 + 9) - 0.5), al = Math.abs(lat), x = st.p[0] + st.r[0] * lat + st.t[0] * 0.5 * (rnd(j, i + 77) - 0.5), n = st.p[1] + st.r[1] * lat + st.t[1] * 0.5 * (rnd(j, i + 77) - 0.5);
      const t = geo.trail(x, n);
      if (t.d < al - 0.6 || t.d < 0.2 && al > 1) continue; // 折返路段：只算真正離小徑這麼遠的點
      const [a, b] = toW(x, n), f = geo.forestF(a, b), seed = i * 977 + j * 31 + 5, r = rnd(seed, 1), slope = steepS(x, n);
      if (slope > 1.1 || M8.solidAt(x, n) || !overlay(x, n)) continue;
      const onT = t.d < (t.s > WL ? 1.55 : 1.25), plat = terrD(x, n) < TC.r + 0.5, zone = s < WL ? 'pl-forest' : s < WL + 52 ? 'pl-mead1' : 'pl-mead2';
      if (onT || plat) { if (has('m18_litter_A') && f > 0.3 && r < 0.1) lay(zone, 'm18_litter_A', x, n, 0.8 + 0.5 * rnd(seed, 3), seed, [1, 1, 1], { tilt: 1, sink: 0 }); continue; }
      if (f > 0.35 && !open0) { // 林下：成叢的蕨、闊葉草本、落葉與細枝
        const cl = ss((fbm(a / 6.5 + 3, b / 6.5 - 8) - 0.36) / 0.22), dark = 0.72 + 0.3 * rnd(seed, 5);
        if (r < 0.34 * cl * QD && nFern < CAP.fern && t.d > 1.35) { if (lay(zone, rnd(seed, 7) < 0.62 ? 'm18_fern_A' : pick(['m18_fern_B', 'm18_fern_A'], 0), x, n, 0.8 + 0.7 * rnd(seed, 9), seed, [0.8 * dark, 0.95 * dark, 0.72 * dark], { tilt: 0.3 })) nFern++; }
        else if (r > 0.9 && has('m18_litter_A')) lay(zone, 'm18_litter_A', x, n, 0.8 + 0.6 * rnd(seed, 3), seed, [1, 1, 1], { tilt: 1, sink: 0 });
        else if (r > 0.83 && r < 0.9 && has('m18_herb_A')) lay(zone, 'm18_herb_A', x, n, 0.8 + 0.6 * rnd(seed, 3), seed, [0.85 * dark, dark, 0.8 * dark], { tilt: 0.3 });
        else if (r > 0.8 && r < 0.83 && t.d > 2.2) lay(zone, pick(['m18_grass_B', 'm18_grass_A'], 0), x, n, 0.9 + 0.5 * rnd(seed, 3), seed, [0.72 * dark, 0.9 * dark, 0.66 * dark], { tilt: 0.3 });
        continue;
      }
      // 開闊草坡：草浪（疏密沿彎曲帶狀起伏、綠金交錯，式子與 M17 的草卡一致，兩層疊在一起不打架）、草花成片
      const patch = fbm(a / 17 + 3, b / 17 - 5), wave = 0.5 + 0.5 * Math.sin(a / 5.2 + b / 13 + 7 * fbm(a / 27 + 1, b / 27 + 4)), gold = ss((fbm(a / 29 - 2, b / 29 + 8) - 0.44) / 0.16);
      const kg = clamp(0.75 * gold + 0.5 * (wave - 0.5) + 0.5 * (rnd(seed, 15) - 0.5), 0, 1), kk = 0.74 + 0.4 * rnd(seed, 5), tint = [lerp(G_OPEN[0], G_DRY[0], kg) * kk, lerp(G_OPEN[1], G_DRY[1], kg) * kk, lerp(G_OPEN[2], G_DRY[2], kg) * kk];
      const dens = clamp(0.1 + 0.95 * ss((patch - 0.3) / 0.4) * (0.4 + 0.6 * wave), 0.08, 0.9) * (1 - 0.45 * ss((al - 6) / 7)) * (1 - 0.6 * f);
      if (r < dens * (0.5 + 0.5 * ss((patch - 0.42) / 0.2)) * (0.4 + 0.6 * QD) && nGrass < CAP.grass) {
        const tall = wave * patch > 0.3 || rnd(seed, 17) < 0.1, name = tall ? (rnd(seed, 19) < 0.3 ? pick(['m18_grass_C', 'm18_grass_A'], 0) : 'm18_grass_A') : pick(['m18_grass_B', 'm18_grass_A'], 0), sc = (tall ? 0.85 : 1.0) + 0.6 * rnd(seed, 3);
        if (lay(zone, name, x, n, [sc * 1.25, sc * (0.8 + 0.6 * wave), sc * 1.25], seed, tint, { tilt: 0.35 })) nGrass++;
      } else if (r > 0.965 && patch > 0.52 && has('m18_flower_A')) lay(zone, 'm18_flower_A', x, n, 0.9 + 0.5 * rnd(seed, 3), seed, [1, 1, 1], { tilt: 0.3 });
      else if (r > 0.95 && r < 0.965 && has('m18_herb_A')) lay(zone, 'm18_herb_A', x, n, 0.9 + 0.6 * rnd(seed, 3), seed, [0.95, 1, 0.8], { tilt: 0.3 });
    }
  }
  for (let s = S0, i = 0; s < S1; s += 2.3, i++) { // 岩與較大的自然物（粗格）
    const st = station(s);
    for (let l = -36, j = 0; l <= 36; l += 2.3, j++) {
      const lat = l + 2 * (rnd(i * 5 + 3, j * 3 + 13) - 0.5), al = Math.abs(lat), x = st.p[0] + st.r[0] * lat + st.t[0] * 2 * (rnd(j + 9, i) - 0.5), n = st.p[1] + st.r[1] * lat + st.t[1] * 2 * (rnd(j + 9, i) - 0.5);
      const t = geo.trail(x, n);
      if (t.d < al - 1.5 || t.d < 1.45 || terrD(x, n) < TC.r + 1 || M8.solidAt(x, n) || !overlay(x, n)) continue;
      const [a, b] = toW(x, n), f = geo.forestF(a, b), seed = i * 613 + j * 29 + 9000, r = rnd(seed, 1), slope = steepS(x, n), cl = fbm(a / 15 + 11, b / 15 + 4), zone = s < WL ? 'pl-forest' : s < WL + 52 ? 'pl-mead1' : 'pl-mead2';
      if (slope > 1.0) continue;
      const edge = t.d < (t.s > WL ? 3.4 : 2.8);
      if (edge) { // 路緣：小石組、碎石土堆（低矮、半埋，不擋路）
        if (r < 0.09 * (0.5 + 0.5 * QD) && cl > 0.42) lay('rk-near', pick(['m18_stones_A', 'm18_stones_B'], rnd(seed, 3)), x, n, 0.7 + 0.6 * rnd(seed, 5), seed, ROCK_T(seed));
        else if (r > 0.94 && t.d > 2.3 && has('m18_talus_A')) lay('rk-near', 'm18_talus_A', x, n, 0.45 + 0.3 * rnd(seed, 5), seed, ROCK_T(seed), { sink: 0.1 });
        continue;
      }
      if (f > 0.35 && s < WL + 2) { // 林內：苔石、倒木、灌叢
        if (r < 0.035 && t.d > 5.5 && farFrom(x, n, 3)) crag('rk-near', pick(['m18_boulder_A', 'm18_boulder_B'], rnd(seed, 3)), x, n, 0.7 + 0.7 * rnd(seed, 5), seed, { tone: 0.92 });
        else if (r > 0.3 && r < 0.325) lay('rk-near', pick(['m18_stones_B', 'm18_stones_A'], rnd(seed, 3)), x, n, 0.8 + 0.7 * rnd(seed, 5), seed, ROCK_T(seed, 0.92));
        else if (r > 0.6 && r < 0.625 && slope < 0.5 && has('m18_log_A')) lay(zone, 'm18_log_A', x, n, 0.8 + 0.5 * rnd(seed, 5), seed, [1, 1, 1], { tilt: 1, sink: 0.02 });
        else if (r > 0.8 && r < 0.86 && t.d > 3 && has('m18_shrub_A')) lay(zone, 'm18_shrub_A', x, n, 0.9 + 0.8 * rnd(seed, 5), seed, [0.8, 0.95, 0.74], { tilt: 0.2 });
        continue;
      }
      // 草坡：露頭成群（有密有空）、旁邊帶小石與土石堆；視廊內只放低於林口視線的
      const g = ground(x, n), view = inView(a, b);
      if (cl > 0.5 && r < 0.2 + 0.9 * (cl - 0.5) && slope < 0.85 && t.d > 4.2) {
        const name = pick(['m18_outcrop_A', 'm18_outcrop_B'], rnd(seed, 3)), sc = (0.55 + 0.75 * rnd(seed, 5)) * (al > 16 ? 1.3 : 1);
        if ((!view || lowFromEye(x, n, g + 1.1 * sc)) && farFrom(x, n, 2.2 * sc) && !hitsM17(x, n, 1.4 * sc) && lay('rk-near', name, x, n, sc, seed, ROCK_T(seed), { h: 1.6, tilt: 0.9, sink: 0.06 })) {
          placed.push([x, n, 2 * sc]);
          for (let k2 = 0; k2 < 1; k2++) { const px = x + (rnd(seed, k2 + 31) - 0.5) * 7 * sc, pn = n + (rnd(k2, seed + 33) - 0.5) * 7 * sc; if (geo.trail(px, pn).d > 2 && overlay(px, pn)) lay('rk-near', pick(['m18_stones_A', 'm18_stones_B'], rnd(seed, k2 + 35)), px, pn, 0.8 + 0.8 * rnd(seed, k2 + 37), seed + k2 + 1, ROCK_T(seed + k2)); }
          if (has('m18_shrub_A') && rnd(seed, 39) < 0.6) { const px = x + (rnd(seed, 41) - 0.5) * 4 * sc, pn = n + (rnd(seed, 43) - 0.5) * 4 * sc; if (geo.trail(px, pn).d > 3 && overlay(px, pn)) lay(zone, 'm18_shrub_A', px, pn, 0.8 + 0.6 * rnd(seed, 45), seed + 7, [0.9, 1, 0.72], { tilt: 0.2 }); }
        }
      } else if (r > 0.9 && al > 13 && nGrass < CAP.grass * 1.15) { // 13 m 外：稀疏的大草團（接上近處的草浪）
        const wave = 0.5 + 0.5 * Math.sin(a / 5.2 + b / 13 + 7 * fbm(a / 27 + 1, b / 27 + 4)), kg = ss((fbm(a / 29 - 2, b / 29 + 8) - 0.44) / 0.16), sc = 1.5 + 1.1 * rnd(seed, 5);
        if (lay(zone, pick(['m18_grass_C', 'm18_grass_A'], rnd(seed, 7) + 0.4), x, n, [sc * 1.4, sc * (0.8 + 0.5 * wave), sc * 1.4], seed, [lerp(0.95, 1.25, kg) * 0.85, lerp(1, 1.08, kg) * 0.85, lerp(0.8, 0.7, kg) * 0.85], { tilt: 0.35 })) nGrass++;
      } else if (r > 0.84 && r < 0.87 && slope > 0.55 && t.d > 6 && has('m18_talus_A')) lay('rk-near', 'm18_talus_A', x, n, 0.7 + 0.5 * rnd(seed, 5), seed, ROCK_T(seed), { h: 1.5, sink: 0.12 });
    }
  }

  // ---------------------------------------------------------------- 3. 看得見的坡面與山脊：自視點放射取樣，只在「實際看得到」的陡面與稜線上放岩稜與植被群
  function scan(eye, az0, half, dAz, d0, d1, dd, fn) {
    for (let az = az0 - half, ia = 0; az <= az0 + half + 1e-6; az += dAz, ia++) {
      const sx = Math.sin(az * D2R), sn = Math.cos(az * D2R), R = [];
      for (let d = Math.min(d0, 10); d <= d1 + dd; d += dd) { const x = eye[0] + sx * d, n = eye[1] + sn * d, g = gY(x, n); R.push({ x, n, g, d, e: Math.atan2(g - eye[2], d) }); }
      let run = -9;
      for (let k = 0; k < R.length - 1; k++) {
        const p = R[k], vis = p.e >= run - 0.0015;
        if (vis && p.d >= d0) fn(p, R[k + 1].e < p.e && p.e >= run, ia * 1000 + k, az);
        run = Math.max(run, p.e);
      }
    }
  }
  const BR = (W1.BRIDGE && W1.BRIDGE.pts ? W1.BRIDGE.pts : []).map((p) => ({ az: Math.atan2(p[0] - eyeC[0], p[1] - eyeC[1]) / D2R, d: Math.hypot(p[0] - eyeC[0], p[1] - eyeC[1]) })).filter((p) => p.d < 5000);
  const hidesBridge = (x, n, top) => { const az = Math.atan2(x - eyeC[0], n - eyeC[1]) / D2R, d = Math.hypot(x - eyeC[0], n - eyeC[1]), e = Math.atan2(top - eyeC[2], d); return BR.some((p) => p.d > d && Math.abs(((p.az - az + 540) % 360) - 180) < 2.5 && Math.atan2(W1.BRIDGE_Y0 - eyeC[2], p.d) - e < 1.2 * D2R); };
  const vegAround = (id, x, n, R, seed, far) => { // 岩腳的植被群：灌叢與蕨（遠處放大成團，仍接地）
    if (!has('m18_shrub_A')) return;
    for (let k = 0, nk = 2 + Math.round(2 * rnd(seed, 51)); k < nk; k++) {
      const an = TAU * rnd(seed + k, 53), rr = R * (0.7 + 0.8 * rnd(seed + k, 55)), px = x + Math.cos(an) * rr, pn = n + Math.sin(an) * rr;
      if (M8.solidAt(px, pn) || geo.trail(px, pn).d < 3.5 || M8.waterDepth(px, pn, gY(px, pn)) > 0) continue;
      const sc = far * (0.8 + 0.7 * rnd(seed + k, 57)), f = overlay(px, pn) ? ground : gY, lo = Math.min(f(px, pn), f(px + sc * 0.4, pn), f(px - sc * 0.4, pn), f(px, pn + sc * 0.4), f(px, pn - sc * 0.4));
      put(id, rnd(seed + k, 59) < 0.75 || far > 2.5 ? 'm18_shrub_A' : 'm18_fern_A', [px, lo - 0.05 * sc - (far > 2 ? 0.3 : 0), -pn], frame(TAU * rnd(seed + k, 61), [0, 1, 0]), [sc * 1.3, sc, sc * 1.3], [0.78 + 0.2 * rnd(seed + k, 63), 0.95, 0.66]);
    }
  };
  const vD = geo.views.find((v) => v.id === 'v17-d'), eyeD = vD ? [vD.p[0], vD.p[1], gY(vD.p[0], vD.p[1]) + W1.EYE] : null;
  const slopePass = (eye, az0, half, salt, max) => { // 近中景（22–260 m）：看得到的陡面與稜線
    let nn = 0;
    scan(eye, az0, half, 3.5, 22, 260, 6, (p, crest, id, az) => {
      if (nn >= max) return;
      const seed = id + salt, st = steep(p.x, p.n);
      if ((!crest && st < 0.55) || rnd(seed, 1) > (crest ? 0.45 : 0.24)) return;
      const t = geo.trail(p.x, p.n), [a, b] = toW(p.x, p.n);
      if (t.d < 8 || geo.forestF(a, b) > 0.45 || terrD(p.x, p.n) < TC.r + 6 || !offRoute(p.x, p.n, 9) || M8.waterDepth(p.x, p.n, p.g) > 0) return;
      const dC = Math.hypot(p.x - eyeC[0], p.n - eyeC[1]), s = clamp(0.7 + p.d * 0.014, 0.9, 3.8) * (0.8 + 0.4 * rnd(seed, 3)), nm0 = pick(['m18_crag_A', 'm18_crag_B', 'm18_crag_C', 'm18_crag_C'], rnd(seed, 5)), name = p.d > 70 && has(`${nm0}_lod`) ? `${nm0}_lod` : nm0, top = p.g + kit[name].bb[3] * s;
      if (!farFrom(p.x, p.n, 6 + 0.03 * p.d)) return;
      if (inView(a, b) && dC < 60) { // 視廊近處：只放低矮露頭
        const sc = 0.7 + 0.6 * rnd(seed, 7);
        if (overlay(p.x, p.n) && lowFromEye(p.x, p.n, p.g + 1.1 * sc) && lay('rk-slope', pick(['m18_outcrop_A', 'm18_outcrop_B'], rnd(seed, 9)), p.x, p.n, sc, seed, ROCK_T(seed), { h: 1.6, sink: 0.06 })) { placed.push([p.x, p.n, 2 * sc]); nn++; }
        return;
      }
      if (hidesBridge(p.x, p.n, top) || (kit[name].bb[3] * s) / Math.max(20, dC) > 0.09) return;
      const ov = overlay(p.x, p.n);
      if (crag('rk-slope', name, p.x, p.n, s, seed, { f: ov ? ground : gY, sink: (ov ? 0.2 : 0.25) * s + (ov ? 0 : 0.4), tilt: 0.45, lk: 0.6, w: p.d > 70 ? 0.6 : 1 })) {
        for (let j = 0; j < 2; j++) if (p.d > 70 && rnd(seed, j + 21) < 0.75) { const an = TAU * rnd(seed, j + 23), rr = (2.6 + 1.6 * j) * s, px = p.x + Math.cos(an) * rr, pn = p.n + Math.sin(an) * rr; if (geo.trail(px, pn).d > 8 && offRoute(px, pn, 9) && M8.waterDepth(px, pn, gY(px, pn)) <= 0) crag('rk-slope', name, px, pn, s * (0.5 + 0.35 * rnd(seed, j + 25)), seed + j + 11, { f: overlay(px, pn) ? ground : gY, sink: 0.25 * s + 0.3, tilt: 0.45, lk: 0.6, w: 0.6 }); } // 成組：同款 _lod 再帶兩塊
        nn++;
        if (rnd(seed, 11) < 0.7) { const an = TAU * rnd(seed, 13), px = p.x + Math.cos(an) * 3.2 * s, pn = p.n + Math.sin(an) * 3.2 * s; if (geo.trail(px, pn).d > 7 && offRoute(px, pn, 8)) crag('rk-slope', pick(['m18_boulder_A', 'm18_boulder_B'], rnd(seed, 15)), px, pn, s * (0.7 + 0.5 * rnd(seed, 17)), seed + 3, { f: ov ? ground : gY, sink: 0.25 * s + (ov ? 0 : 0.4) }); }
        vegAround('pl-far', p.x, p.n, 3.5 * s, seed, clamp(1 + p.d / 70, 1.2, 4));
      }
    });
    return nn;
  };
  info.slope = { c: slopePass(eyeC, W1.W.heading + 6, 62, 20000, Math.round(22 * (0.4 + 0.6 * QD))), d: eyeD && vD ? slopePass(eyeD, vD.az + 12, 60, 40000, Math.round(28 * (0.4 + 0.6 * QD))) : 0 };
  { // 中遠景山脊（260–1300 m）：稜線上少量低面岩稜（_lod 零件）＋植被群；視角高度約 1.6° 以內，交給場景霧淡入空氣
    let nn = 0;
    const max = Math.round(64 * (0.4 + 0.6 * QD)), lods = ['m18_crag_A_lod', 'm18_crag_B_lod', 'm18_crag_C_lod'].filter(has), names = lods.length ? lods : ['m18_boulder_A', 'm18_boulder_B'].filter(has);
    scan(eyeC, W1.W.heading + 2, 64, 2, 260, 1300, 14, (p, crest, id) => {
      if (nn >= max || !names.length) return;
      const seed = id + 60000;
      if (!crest && (rnd(seed, 2) > 0.1 || steep(p.x, p.n) < 0.7)) return; // 稜線之外：看得到的陡坡面也補少量
      if (rnd(seed, 1) > 0.8 || !offRoute(p.x, p.n, 12) || M8.waterDepth(p.x, p.n, p.g) > 0 || !farFrom(p.x, p.n, 10 + 0.03 * p.d)) return;
      const [a, b] = toW(p.x, p.n);
      if (geo.forestF(a, b) > 0.4) return;
      const name = pick(names, rnd(seed, 3)), k = kit[name], s = clamp(p.d * 0.011 * (0.7 + 0.5 * rnd(seed, 5)), 2.6, 12) * (lods.length ? 1 : 2);
      if (hidesBridge(p.x, p.n, p.g + k.bb[3] * s)) return;
      const far = { f: gY, sink: 0.8 + 0.3 * s, tilt: 0.5, lk: 0.5, w: 0.32, tone: 1.04 };
      if (!crag('rk-far', name, p.x, p.n, s, seed, far)) return;
      nn++;
      const g = grad(p.x, p.n), gl2 = Math.hypot(g[0], g[1]) || 1e-6, cx = -g[1] / gl2, cn = g[0] / gl2; // 沿稜線方向再帶一兩塊小的
      for (let j = 0; j < 3; j++) if (rnd(seed, j + 7) < 0.8) { const o = (j === 1 ? -1 : 1) * (j === 2 ? 2 : 1) * (3 + 2.5 * rnd(seed, j + 9)) * s, px = p.x + cx * o, pn = p.n + cn * o; if (offRoute(px, pn, 12) && M8.waterDepth(px, pn, gY(px, pn)) <= 0) crag('rk-far', pick(names, rnd(seed, j + 11)), px, pn, s * (0.55 + 0.35 * rnd(seed, j + 13)), seed + j + 1, far); }
      vegAround('pl-far', p.x, p.n, 6 * s, seed, clamp(p.d / 55, 4, 14));
    });
    info.ridge = nn; }
  { // 河岸（林口眼位 1.5 km 內）：岸上零星的大石與灌叢，給河谷尺度；水裡不放
    let nn = 0;
    const RV = W1.RIVER && W1.RIVER.pts ? W1.RIVER.pts : [], max = Math.round(22 * (0.4 + 0.6 * QD));
    for (let i = 2; i < RV.length - 2 && nn < max; i += 2) {
      const p = RV[i], dC = Math.hypot(p[0] - eyeC[0], p[1] - eyeC[1]);
      if (dC > 1500 || dC < 120 || rnd(i, 801) > 0.55) continue;
      const tx = RV[i + 1][0] - RV[i - 1][0], tn = RV[i + 1][1] - RV[i - 1][1], tl2 = Math.hypot(tx, tn) || 1, sd = rnd(i, 803) < 0.5 ? -1 : 1;
      for (let k = 6; k <= 120; k += 6) {
        const x = p[0] + (-tn / tl2) * k * sd, n = p[1] + (tx / tl2) * k * sd, g = gY(x, n);
        if (M8.waterDepth(x, n, g) > -0.6) continue;
        const bx = x + (-tn / tl2) * sd * (3 + 8 * rnd(i, 805)), bn = n + (tx / tl2) * sd * (3 + 8 * rnd(i, 805));
        if (M8.waterDepth(bx, bn, gY(bx, bn)) > -0.6 || !offRoute(bx, bn, 10) || steep(bx, bn) > 1.2 || !farFrom(bx, bn, 12)) break;
        const s = clamp(dC * 0.004, 1.2, 4) * (0.7 + 0.6 * rnd(i, 807)), name = pick(['m18_boulder_A', 'm18_crag_C_lod', 'm18_boulder_B', 'm18_crag_A_lod'], rnd(i, 809));
        if (crag('rk-far', name, bx, bn, s, i + 80000, { f: gY, sink: 0.8 + 0.35 * s, tilt: 0.1, w: 0.4 })) { nn++; vegAround('pl-far', bx, bn, 4 * s, i + 81000, clamp(dC / 70, 3, 10)); }
        break;
      }
    }
    info.bank = nn; }

  // ---------------------------------------------------------------- 材質
  const errs0 = ctx.errs.length;
  let failed = '';
  const inject18 = (mat, key, s) => { ctx.inject(mat, key, s); const f = mat.onBeforeCompile; mat.onBeforeCompile = (sh, r) => { const n0 = ctx.errs.length; f(sh, r); Object.assign(sh.uniforms, U18); if (ctx.errs.length > n0) failed = failed || `著色器接點不存在（${key}）`; }; return mat; };
  const SHG = ctx.SH.ground, SHS = ctx.SH.solid;
  if (!SHG.map.includes(GROUND_AT) || !SHS.map.includes(SOLID_AT)) { disposeAll(); throw new Error('M17 著色器片段與 M18 的插入點對不上（m17-art.js 已改版）'); }
  const mats = {
    ground: inject18(new T.MeshStandardMaterial({ name: 'm18-ground', roughness: 0.92, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), `m18-ground-${qual}`, { ...SHG, fp: SHG.fp + FP18, map: SHG.map.replace(GROUND_AT, `${GROUND_COL}${GROUND_AT}`) + (lite ? '' : GROUND_NRM) }),
    solid: inject18(new T.MeshStandardMaterial({ name: 'm18-solid', roughness: 0.9, metalness: 0, vertexColors: true }), `m18-solid-${qual}`, { ...SHS, fp: SHS.fp + FP18, map: SHS.map.replace(SOLID_AT, SOLID_AT + SOLID_ADD(lite)) }),
    rock: inject18(new T.MeshStandardMaterial({ name: 'm18-rock', roughness: 0.9, metalness: 0, side: outward >= 0 ? T.FrontSide : T.DoubleSide }), `m18-rock-${qual}`, ROCK_SH(lite)),
    plant: inject18(new T.MeshLambertMaterial({ name: 'm18-plant', side: T.DoubleSide }), 'm18-plant', PLANT_SH),
  };
  own.push(...Object.values(mats));

  // ---------------------------------------------------------------- 合批網格
  const group = new T.Group(), meshes = [], near = [];
  group.name = 'm18-mouth'; group.visible = false;
  for (const b of Object.values(BK)) {
    if (!b.nv) continue;
    const P = new Float32Array(b.nv * 3), N = new Float32Array(b.nv * 3), A = new Float32Array(b.nv * 3), E = new Float32Array(b.nv * (b.plant ? 2 : 4)), I = new Uint32Array(b.ni);
    let v0 = 0, i0 = 0;
    for (const it of b.list) {
      const k = it.k, [X, Y, Z] = it.F, [sx, sy, sz] = it.sc, O = it.O, pk = PLANT[k.kind] || [0, 0], hh = Math.max(0.05, k.bb[3]);
      for (let i = 0; i < k.nv; i++) {
        const a = i * 3, o = (v0 + i) * 3, lx = k.p[a] * sx, ly = k.p[a + 1] * sy, lz = k.p[a + 2] * sz, nx = k.n[a], ny = k.n[a + 1], nz = k.n[a + 2];
        P[o] = O[0] + X[0] * lx + Y[0] * ly + Z[0] * lz; P[o + 1] = O[1] + X[1] * lx + Y[1] * ly + Z[1] * lz; P[o + 2] = O[2] + X[2] * lx + Y[2] * ly + Z[2] * lz;
        N[o] = X[0] * nx + Y[0] * ny + Z[0] * nz; N[o + 1] = X[1] * nx + Y[1] * ny + Z[1] * nz; N[o + 2] = X[2] * nx + Y[2] * ny + Z[2] * nz;
        if (b.plant) { A[o] = k.c[a] * it.tint[0]; A[o + 1] = k.c[a + 1] * it.tint[1]; A[o + 2] = k.c[a + 2] * it.tint[2]; const e = (v0 + i) * 2, hr = clamp(k.p[a + 1] / hh, 0, 1); E[e] = Math.min(0.14, Math.pow(hr, 1.5) * pk[0] * sy * hh * 0.7); E[e + 1] = pk[1]; }
        else { A[o] = k.c[a]; A[o + 1] = k.c[a + 1]; A[o + 2] = k.c[a + 2]; const e = (v0 + i) * 4; E[e] = it.tint[0]; E[e + 1] = it.tint[1]; E[e + 2] = it.tint[2]; E[e + 3] = it.w; }
      }
      for (let i = 0; i < k.idx.length; i++) I[i0 + i] = k.idx[i] + v0;
      v0 += k.nv; i0 += k.idx.length;
    }
    b.list = null;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('aC', new T.BufferAttribute(A, 3)); g.setAttribute(b.plant ? 'aW' : 'aT', new T.BufferAttribute(E, b.plant ? 2 : 4)); g.setIndex(new T.BufferAttribute(I, 1));
    g.computeBoundingSphere();
    if (!Number.isFinite(g.boundingSphere.radius)) { g.dispose(); disposeAll(); throw new Error(`M18 分區 ${b.id} 的幾何含無效座標`); }
    if (b.plant) g.boundingSphere.radius += 1.5;
    const m = new T.Mesh(g, b.plant ? mats.plant : mats.rock);
    m.name = `m18-${b.id}`; m.castShadow = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); m.userData.tris = b.tris; m.userData.items = b.n;
    group.add(m); meshes.push(m);
    if (b.id === 'rk-near' || b.plant && b.id !== 'pl-far') near.push({ m, c: g.boundingSphere.center, r: g.boundingSphere.radius, on: true });
  }
  if (!meshes.length) { disposeAll(); throw new Error('M18 沒有放出任何物件（地形條件都不符合）'); }
  ctx.group.add(group);
  // M17 網格中會換成 B 材質的：地表 g1–g3、岩石 c／d（其餘分區在樣段範圍外，維持 A 材質）
  const swap = ctx.meshes.filter((m) => /^m17-g[123]-ground$/.test(m.name) || /^m17-[cd]-solid$/.test(m.name)).map((m) => ({ m, a: m.material, b: m.userData.kind === 'ground' ? mats.ground : mats.solid }));
  info.stats = { tris: total, meshes: meshes.length, items: Object.values(BK).reduce((a, b) => a + b.n, 0), byBucket: Object.fromEntries(Object.values(BK).map((b) => [b.id, { tris: b.tris, items: b.n }])), byKind: cnt, grass: nGrass, fern: nFern, swapped: swap.map((s) => s.m.name), solidsAdded: 0 };
  info.buildMs = performance.now() - tBuild;

  // ---------------------------------------------------------------- A／B 切換與狀態
  let mode = 'A', dead = false, framesB = 0, r19 = null, r20 = null; // r19：&ridge=1 的 M19 大地形（m19-art.js）；r20：&land=20 的 M20 大地形整合（m20-art.js）。沒帶參數時恆為 null
  const ui = document.createElement('div'), bA = document.createElement('button'), bB = document.createElement('button'), bF = document.createElement('button'), tag = document.createElement('span');
  ui.id = 'm18-ab'; ui.setAttribute('role', 'group'); ui.setAttribute('aria-label', 'M18 林口 A／B 對照');
  ui.style.cssText = 'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:15;display:flex;gap:4px;align-items:center;padding:4px 6px;border-radius:8px;background:rgba(14,20,24,.82);color:#e8efe6;font:12px/1.4 system-ui,"Noto Sans TC",sans-serif;user-select:none;-webkit-user-select:none;';
  const bs = 'font:inherit;color:inherit;border:1px solid rgba(255,255,255,.35);border-radius:6px;padding:2px 9px;background:transparent;cursor:pointer;';
  for (const [b, txt, tip] of [[bA, 'A', 'A＝M17 原版（切換不動鏡頭與位置）'], [bB, 'B', 'B＝M18 Blender 岩石與植物＋掃描貼圖'], [bF, '–', '收合／展開 A／B 對照']]) {
    b.type = 'button'; b.textContent = txt; b.title = tip; b.tabIndex = -1; b.style.cssText = bs;
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // 不取得焦點：空白鍵、WASD 仍由遊戲處理
    b.addEventListener('keydown', (e) => e.preventDefault());
  }
  tag.style.cssText = 'padding:0 4px;font-weight:600;white-space:nowrap;';
  let folded = false;
  // 窄螢幕（<=1050）：掛進城市面板最前面正常排版，避免蓋住 #m135 的展開鈕；面板收合而看不到時改貼在面板下緣。寬螢幕回 body 原狀。
  const css0 = ui.style.cssText;
  let host = null, ro = null;
  const place = () => {
    if (dead || !ui.parentElement) return;
    const phone = document.documentElement.classList.contains('m8-phone'), q = phone || window.innerWidth <= 1050 ? document.getElementById('m135')?.parentElement : null, p = q && q !== document.body ? q : null;
    if (p !== host) { ro?.disconnect(); ro = null; host = p; if (p && window.ResizeObserver) { ro = new ResizeObserver(place); ro.observe(p); } }
    if (!p) { if (ui.parentElement !== document.body) document.body.append(ui); ui.style.cssText = css0; return; }
    if (p.firstElementChild !== ui) p.prepend(ui);
    ui.style.cssText = css0 + 'position:relative;left:auto;top:auto;transform:none;z-index:auto;width:fit-content;max-width:100%;box-sizing:border-box;flex-wrap:wrap;margin:0 0 6px;';
    if (phone) return; // 手機版的面板平常收著，不移到畫面上
    const pr = p.getBoundingClientRect(), ur = ui.getBoundingClientRect();
    if (ur.width > 0 && ur.height > 0 && ur.top >= pr.top - 1 && ur.bottom <= pr.bottom + 1 && ur.right <= pr.right + 1) return;
    document.body.append(ui); // 面板內不可見（收合／裁切）：固定在面板下方並限制在螢幕內
    ui.style.cssText = css0 + 'left:0;top:0;transform:none;';
    const r = p.getBoundingClientRect(), cl = (v, hi) => Math.max(4, Math.min(v, hi));
    ui.style.left = cl(r.left, window.innerWidth - ui.offsetWidth - 4) + 'px';
    ui.style.top = cl(r.bottom + 6, window.innerHeight - ui.offsetHeight - 4) + 'px';
  };
  window.addEventListener('resize', place);
  const paint = () => {
    const ok = info.state !== 'fail';
    tag.textContent = !ok ? 'A｜M17（B 未啟用）' : folded ? mode : mode === 'B' ? 'B｜M18 Blender＋PBR' : 'A｜M17 原版';
    tag.style.color = mode === 'B' ? '#ffd98a' : '#bfe3ff';
    bA.hidden = bB.hidden = folded; bB.disabled = !ok; bB.style.opacity = ok ? '1' : '.4';
    bA.setAttribute('aria-pressed', String(mode === 'A')); bB.setAttribute('aria-pressed', String(mode === 'B'));
    bA.style.background = mode === 'A' ? 'rgba(120,180,255,.35)' : 'transparent'; bB.style.background = mode === 'B' ? 'rgba(255,200,90,.35)' : 'transparent';
    if (r19 && ok && mode === 'B') r19.paint({ ui, tag, bA, bB, folded }); // &ridge=1：同一列改成 A＝M18／B＝M19
    if (r20 && ok && mode === 'B') r20.paint({ ui, tag, bA, bB, folded }); // &land=20：同一列改成 M20 開／關（不再出現 A／B 字樣）
    bF.textContent = folded ? '+' : '–'; bF.setAttribute('aria-expanded', String(!folded));
    document.body.dataset.m18Mode = mode; info.mode = mode;
    place();
  };
  function setMode(next, quiet) {
    next = next === 'B' && info.state !== 'fail' && !dead ? 'B' : 'A';
    if (next === mode) { paint(); return mode; }
    const t = performance.now();
    mode = next; group.visible = mode === 'B';
    if (!ctx.degraded()) for (const s of swap) s.m.material = mode === 'B' ? s.b : s.a;
    if (!quiet) { info.switches++; info.lastSwitchMs = performance.now() - t; }
    paint();
    return mode;
  }
  function fail(msg) {
    if (info.state === 'fail') return;
    info.state = 'fail'; info.errors.push(String(msg).slice(0, 600)); document.body.dataset.m18 = 'fail';
    if (r20) r20.update(false); // M20 跟著退場（地表、錐樹還原）
    setMode('A', true); group.visible = false;
    note.push(`M18 林口對照 B 已停用，維持 M17（A）：${String(msg).slice(0, 160)}`);
    console.error('[M18] B 版停用，退回 A', msg);
    paint();
  }
  bA.onclick = () => { if (r20 && mode === 'B') { r20.set(false); paint(); } else if (r19 && mode === 'B') { r19.set('A'); paint(); } else setMode('A'); }; bB.onclick = () => { if (r20 && mode === 'B') { r20.set(true); paint(); } else if (r19 && mode === 'B') { r19.set('B'); paint(); } else setMode('B'); }; bF.onclick = () => { folded = !folded; paint(); };
  ui.append(tag, bA, bB, bF); document.body.append(ui);
  info.set = (m) => setMode(m); info.toggle = () => setMode(mode === 'B' ? 'A' : 'B');
  info.visible = () => { let n = 0, t = 0; if (group.visible && ctx.group.visible) for (const m of meshes) if (m.visible) { n++; t += m.userData.tris; } return { meshes: n, tris: t }; };
  setMode('B', true);

  function update(x, y, z) { // 每幀（樣段顯示時才會被呼叫；進城後 M17 整組隱藏，B 跟著不畫）
    if (dead || info.state === 'fail') return;
    if (failed || ctx.errs.length > errs0 && ctx.errs.slice(errs0).some((e) => /m18/.test(e))) { fail(failed || ctx.errs[ctx.errs.length - 1]); return; }
    if (ctx.degraded()) { fail('M17 樣段已降級為簡化材質'); return; }
    if (r19) r19.update(mode === 'B');
    if (r20) r20.update(mode === 'B');
    if (mode !== 'B') return;
    for (const d of near) { const dd = Math.hypot(x - d.c.x, y - d.c.y, z - d.c.z) - d.r; d.on = d.on ? dd < 150 : dd < 130; d.m.visible = d.on; }
    if (info.state === 'loading' && ++framesB >= 4) { info.state = 'ok'; document.body.dataset.m18 = 'ok'; paint(); } // 實際以 B 材質畫過幾幀、沒有著色器錯誤才算 ok
  }
  function drop() {
    if (dead) return;
    if (r20) { try { r20.drop(); } catch (e) { console.warn('[M20] 卸除失敗', e); } r20 = null; } // 先還原地表材質、錐樹與網址包裝，再走 M18 的卸除
    setMode('A', true); dead = true;
    if (r19) { r19.drop(); r19 = null; }
    group.removeFromParent(); ui.remove();
    window.removeEventListener('resize', place); ro?.disconnect(); ro = null; host = null;
    for (const m of meshes) m.geometry.dispose();
    disposeAll();
    delete document.body.dataset.m18; delete document.body.dataset.m18Mode;
  }
  info.note = '載入與建置完成；實際以 B 畫過數幀且無著色器錯誤後 state 才會變成 ok（需在樣段附近）';
  if (new URLSearchParams(location.search).get('ridge') === '1') { // M19：失敗只是不啟用（畫面維持 M18），不影響 A／B 原行為
    try {
      const old = meshes.filter((m) => /^m18-rk-(cliff|slope)$/.test(m.name));
      r19 = await (await import('./m19-art.js')).initRidge({ T, W1, M8, geo, qual, rock: mats.rock, group, meshes, old, ground, gY, eyeC, eyeD, vD, cap: CAP.tris - total + old.reduce((a, m) => a + m.userData.tris, 0) });
    } catch (e) { r19 = null; const msg = e && e.message ? e.message : String(e); window.__m19 = { state: 'fail', errors: [msg] }; document.body.dataset.m19 = 'fail'; note.push(`M19 大地形未啟用（維持 M18）：${msg}`); console.warn('[M19] 建置失敗，維持 M18', e); }
  }
  if (new URLSearchParams(location.search).get('land') === '20') { // M20：失敗只是不啟用（畫面維持 M19／M18），window.__m20.state＝fail
    try {
      r20 = await (await import('./m20-art.js')).initLand({ T, api, W1, M8, geo, qual, note, errs: ctx.errs, inject: ctx.inject, U18, sh18: { FP18, GROUND_COL, GROUND_NRM, GROUND_AT }, mats, kit, swap, group, meshes, own, m17: ctx, ground, gY, eyeC, eyeD, PLANT, base: r19 ? 'M19' : 'M18', repaint: () => paint() });
    } catch (e) { r20 = null; const msg = e && e.message ? e.message : String(e); window.__m20 = { state: 'fail', on: false, requested: true, errors: [msg] }; document.body.dataset.m20 = 'fail'; document.body.dataset.m20Mode = 'off'; note.push(`M20 大地形整合未啟用（維持 ${r19 ? 'M19' : 'M18'}）：${msg}`); console.warn('[M20] 建置失敗，維持同頁基準', e); }
  }
  paint();
  const label = `M18 林口對照 B（mouth=1）：GLB ${info.glb.meshes} 零件／${(glbTris / 1e3).toFixed(1)}k 面、貼圖 ${info.textures.count} 張｜新增 ${meshes.length} 網格／${(total / 1e3).toFixed(1)}k 面（峭壁面 ${info.cliff.panels}、坡面岩稜 ${info.slope.c + info.slope.d}、山脊 ${info.ridge}、河岸 ${info.bank}、草 ${nGrass}、蕨 ${nFern}）｜載入 ${info.loadMs.toFixed(0)} ms、建置 ${info.buildMs.toFixed(0)} ms`;
  return { update, drop, shaderFail: (log) => fail(`著色器編譯失敗：${log}`), mode: () => mode, sub: () => (r20 && mode === 'B' ? r20.mode() : r19 && mode === 'B' ? r19.mode() : ''), shaderFail20: (log) => { if (r20) r20.fail(`著色器編譯失敗：${log}`); }, state: () => info.state, info, label: label + (r19 ? r19.label : '') + (r20 ? r20.label : ''), group };
}
