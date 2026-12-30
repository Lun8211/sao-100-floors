// AI-assisted（Claude Code）· 第 38 層 M3a 全層立體地形圖主程式。
// 單一 three r187 WebGL 世界、單一 render loop。地表直接取自 M1／M2 的同一個 height()（經 m3-world 加四處粗塑形），公尺座標 (x, y, −n)。
// 不載入 m1.js／m1-build／m2-build：第一人稱引擎、BUILD_STEPS 與近景網格都不啟動；橋、主殿、洞城與聚落以鳥瞰用的低面數量體重建，輪廓與高度沿用既有數值。
// 遠近差異（鳥瞰 LOD）：地形格距約 18 m（M1 近景 4–40 m）；洞腹封頂、洞口以立面表示；主殿為量體＋四柱；外城為街廓方塊；樹為示意錐體，不逐棵對應。
// 主光取自共用天空 v0.2（6/21 日本時間正午，凍結；天空本體不畫進地形圖），失敗時改用備援固定光並在 QA 註明。
// 入口：?view=atlas｜top、?focus=地標 id、?light=relief、?qa=1、?grid=格數、?exp=曝光、?sky=0
// M3b–M8 實景（m8-world／m8-explore／m8-qa）：?view=fly｜walk（可加 &vp=視點 id、&pos=x,n[,y]&az=&el=、&tour=導覽 id、&dev=1）、?qa=8；未帶這些參數時鳥瞰行為不變。
// 修正版（M3a r2）：遠景只留必要標記並全面避讓（點、字、分區名、UI）；聚焦鏡頭會避開山稜；遠景頂點色分區加飽和；路線為投影示意加描邊。
import * as THREE from 'three';
import * as W1 from './m1-world.js';
import * as W2 from './m2-world.js';
import * as M3 from './m3-world.js';
import * as M8 from './m8-world.js'; // M3b–M8：同一世界的路塹、洞室、聚落與步行規則（載入即註冊塑形；鳥瞰與實景共用）
import * as M10 from './m10-world.js'; // M10：科里基昂 v0.2 城鎮與洞內城（載入即掛接 M8 的碰撞、洞內地面、視點與導覽）
import * as M11 from './m11-world.js'; // M11：林口→初見的路旁占位（掛接 M8 的碰撞、視點與導覽）
import * as M21 from './m21-world.js'; // M21：下山道 blockout（只在 road=21 生效：山洞、岩廊、木橋、溪谷；未帶參數時不改任何東西）
import { city23 } from './m23-flag.js'; // M23：主城與山洞美術的開關（city=0 關閉）
import { plan24 } from './m24-flag.js'; // M24：城內配置的開關（plan=0 關閉）
import { plain26 } from './m26-flag.js'; // M26：平原城區重排的開關（plain=0 關閉）
import { out22 } from './m22-flag.js'; // M22：城外規劃的開關（out=0 關閉）
import { lod25 } from './m25-flag.js'; // M25：遠近不換模型的開關（lod=0 關閉）
import { AincradClock, jstToMs, validatePreset } from '../../shared/sky/sky-core.js';
import { AincradSky, loadStarData } from '../../shared/sky/sky-render.js';

const $ = (id) => document.getElementById(id);
const report = window.__m3Error;
const { R, G, ss, lerp, clamp, fbm, rnd, fromG, BRIDGE, RIVER, TIERS } = W1;
const { fromC, CITY, CAVE } = W2;
const { LAKE, QUARRY, MESA, HAMLET } = M3;
const D2R = Math.PI / 180, R2D = 180 / Math.PI;
const q = new URLSearchParams(location.search);
const QA = q.get('qa') === '1';
const VFOV = 30, PIN = 110, BUDGET = { calls: 120, tris: 1.2e6 };
const VIEWS = { atlas: { az: 0, tilt: 42 }, top: { az: 0, tilt: 90 } };
const PRESET = Object.freeze({
  id: 'floor-038-m1-test', floor: 38,
  name: { zh: '第 38 層白盒（未登記）', en: 'Floor 38 whitebox (unregistered)' },
  dome: { heightM: 850 },
  notes: '與 M1 相同的白盒測試值，只存在於本頁，不登記為共用預設。',
  ...(q.get('art') === '17' ? { clouds: { coverage: 0.14, density: 0.4 } } : {}), // 只在 art=17 試作：薄雲，林口視點不被厚雲擋橋
});
// 路線＝貼地投影示意：關閉深度測試、疊在地景（含山體與橋）之上，並加窄對比描邊；ROUTES3 的動線座標不變。
const LAYERS = [
  ['names', '地名與標記', null], ['zones', '四個分區', 'zone'], ['loop', '城鎮環線', '#0e5a38'], ['spur', '衛星神殿支線', '#98481a'],
  ['river', '溯河天階', '#ff7a12'], ['oldroad', '並橋古道', '#7a3cd0'], ['walked', 'M1／M2 已實走段', '#fff3cf'], ['m8', 'M4–M7 已建可走路線', '#0a7fd0'], ['trees', '林相示意', null],
];
const CASE = { loop: '#fff6dc', spur: '#fff6dc', river: '#3a1c05', oldroad: '#fff6dc', walked: '#2a2118', m8: '#fff6dc' };
// 遠景必顯標記（依序優先放字）：主城、主殿、四衛星、兩村、入口、巨橋；其餘隨拉近出現，全部可由地標選單選取
const FAR = ['corycion', 'atlas', 'narcissus', 'arachne', 'aeolus', 'hephaestus', 'poros', 'highland-village', 'stone-gate', 'bifrost'];
const SHORT = { arachne: '阿拉克涅洞穴' }; // 窄版全名放不下時畫面標籤改用的短名；aria、title、選單與資料卡仍是全名
const FOCUS = { narcissus: { dist: 620, tilt: 80 } }; // 湖心島：南側山稜會擋住低角度視線，改高角度拉近
const hx = (s) => { const c = new THREE.Color(s); return [c.r, c.g, c.b]; }; // sRGB 色碼 → 線性頂點色
const PAL = {
  nw: [hx('#27583a'), hx('#467a40')], plain: [hx('#5e9038'), hx('#93b455')], south: [hx('#b3923d'), hx('#d4bb62')], east: [hx('#84873f'), hx('#b0a258')],
  rock: hx('#8a7862'), ochre: [hx('#a2683c'), hx('#d09a64')],
};
const RING = [[0, 0], [150, 0], [-150, 0], [0, 150], [0, -150], [106, 106], [-106, 106], [106, -106], [-106, -106]];
// M10 洞腹遮罩：實景時把科里基昂洞腹（含洞口前 18 m）的地表挖掉，改畫 m10-build 的樓板、洞頂內殼與外蓋；鳥瞰時關閉（維持封頂）。
// 範圍與 m10-world 的 maskIn(u, v) 同式。陰影 pass 不挖（山體仍遮住洞內）。
const CAVE_U = { on: { value: 0 }, o: { value: new THREE.Vector4(W2.C.x0, W2.C.n0, W2.C.ux, W2.C.un) } };
// M24 城內配置（plan24 開啟時才載入）：M10P＝換成新配置的 M10 門面，M24＝地形件模組；載入失敗就沿用原 M10，原因在 window.__m24
let M10P = M10, M24 = null;
async function loadPlan() {
  if (!plan24(q)) { let why = null; try { why = sessionStorage.getItem('m24-fail'); if (q.get('plan') === '0' && why) sessionStorage.removeItem('m24-fail'); } catch { /* 無法存取時略過 */ } if (q.get('plan') === '0' && why) window.__m24 = { state: 'fallback', error: why }; return; }
  try {
    const plain = plain26(q) ? await import('./m26-plan.js').catch((e) => { window.__m26 = { state: 'fail', error: String(e && e.message ? e.message : e) }; console.warn('[M26] 平原重排未載入，沿用 M24 的平原', e); return null; }) : null;
    if (!plain26(q)) { let why = null; try { why = sessionStorage.getItem('m26-fail'); if (q.get('plain') === '0' && why) sessionStorage.removeItem('m26-fail'); } catch { /* 無法存取時略過 */ } window.__m26 = q.get('plain') === '0' && why ? { state: 'fallback', error: why } : { state: 'off' }; }
    const [w, b] = await Promise.all([import('./m24-world.js'), import('./m24-build.js')]), f = w.installPlan({ W1, W2, M8, M10 }, { qa: q.has('qa') && q.get('qa') !== '21' && q.get('qa') !== '24' && q.get('qa') !== '22', plain: plain && plain.plainPlan });
    M10P = f; M24 = b; window.__m24 = { state: 'world', stat: f.stat24 }; if (plain) window.__m26 = f.PLAN.plain ? { state: 'world', stat: f.PLAN.stat26 } : { state: 'fail', error: f.plainErr };
  } catch (e) { M10P = M10; M24 = null; window.__m24 = { state: 'fail', error: String(e && e.message ? e.message : e) }; console.warn('[M24] 城內配置未啟用，沿用七層階地', e); }
}
// M30 主城石紋（stone=0 關閉）：lod25 成功後才開。石紋在四個背景工作裡算，這裡只起頭不等待；建屋時（m135-city）才等它。狀態在 window.__m30
let STONE30 = null;
async function loadStone() {
  window.__m30 = { state: 'off' };
  try { const m = await import('./m30-stone.js'); if (!m.stone30(q)) return; const hi = !q.has('q17') || q.get('q17') === 'high'; STONE30 = m.loadStone30(THREE, hi && !matchMedia('(pointer: coarse)').matches ? 2048 : 1024); STONE30.catch(() => {}); if (M10P.PLAN) M10P.PLAN.s30 = true; window.__m30 = { state: 'loading' }; } catch (e) { STONE30 = null; window.__m30 = { state: 'fail', error: String(e && e.message ? e.message : e) }; console.warn('[M30] 石紋未載入，沿用舊石牆', e); }
}
// M33 其餘石紋與道路鋪面（pave=0 關閉；stone=0 時一併關閉）：石紋在背景算，各處等同一個 Promise（api.pave33）。算不出來就全部沿用舊圖。狀態在 window.__m33
let PAVE33 = null;
async function loadPave() {
  window.__m33 = { state: 'off' };
  try { if (q.get('pave') === '0' || !STONE30 || !M10P.PLAN) return; const [m, k] = await Promise.all([import('./m33-stone.js'), import('./m33-mark.js')]), hi = !q.has('q17') || q.get('q17') === 'high', S = hi && !matchMedia('(pointer: coarse)').matches ? 2048 : 1024; if (/^P\d$/.test(q.get('pave') || '')) m.force33(q.get('pave')); m.glsl33(); M10P.PLAN.k33 = { mark: k.mark33, enc: k.w33 }; window.__m33 = { state: 'loading', use: m.PAVE_USE, styles: m.usedStyles(), done: {} };
    PAVE33 = Promise.all([m.loadPave33(THREE, S), STONE30]).then(([s, s30]) => { Object.assign(window.__m33, { state: 'ok', size: s.S, layers: s.ids, ms: s.ms }); return { m, s, s30 }; }, (e) => { window.__m33 = { state: 'fail', error: String(e && e.message ? e.message : e) }; console.warn('[M33] 石紋未啟用，沿用舊圖', e); return null; }); } catch (e) { PAVE33 = null; if (M10P.PLAN) delete M10P.PLAN.k33; window.__m33 = { state: 'fail', error: String(e && e.message ? e.message : e) }; console.warn('[M33] 石紋未載入，沿用舊圖', e); }
}
// M32 重要建築與公會據點（lm=0 關閉）：基座、台階、可走範圍要在 M31 排門前小物之前定案。算不出來就整套不開，維持柱廊佔位。狀態在 window.__m32
async function loadLand() {
  window.__m32 = { state: 'off' };
  try { const f = await import('./m32-flag.js'); let why = null; try { why = sessionStorage.getItem('m32-fail'); if (q.get('lm') === '0' && why) sessionStorage.removeItem('m32-fail'); } catch { /* 無法存取時略過 */ } if (q.get('lm') === '0' && why) window.__m32 = { state: 'fallback', error: why }; if (!f.lm32(q) || !STONE30 || !M10P.PLAN || !M10P.PLAN.plain) return;
    const [m] = await Promise.all([import('./m32-plan.js'), import('./m32-land.js')]); window.__m32 = { state: 'plan', ...m.plan32({ T: THREE, W2, M8, M10: M10P }) }; } catch (e) { if (M10P.PLAN && M10P.PLAN.m32) M10P.PLAN.m32.undo(); window.__m32 = { state: 'fail', error: String(e && e.message ? e.message : e) }; console.warn('[M32] 重要建築未啟用，沿用柱廊佔位', e); }
}
// M31 近景民房與小店（near=0 關閉）：行業、增建、門前小物與碰撞先算進配置；畫面件由 m135-city 建。算不出來就整套不開，城內維持 m25 級。狀態在 window.__m31
async function loadNear() {
  window.__m31 = { state: 'off' };
  try { const f = await import('./m31-flag.js'); if (!f.near31(q) || !M10P.PLAN) return; const [m] = await Promise.all([import('./m31-plan.js'), import('./m31-near.js')]); /* 畫面件也先載好：缺檔就整套不開，才不會留下看不見的碰撞 */ window.__m31 = { state: 'plan', stat: m.plan31(M10P, W2, { stone: !!STONE30 }) }; } catch (e) { if (M10P.PLAN) delete M10P.PLAN.n31; window.__m31 = { state: 'fail', error: String(e && e.message ? e.message : e) }; console.warn('[M31] 近景民房未啟用，沿用 m25 級', e); }
}
// M25 遠近不換模型（lod25 開啟時才載入）：五個檔先全部載好才算開啟；缺任何一個就整套不開，沿用原本的分級
let L25OK = false, L25ERR = null;
async function loadLod() {
  if (!lod25(q) || !M24) return;
  try { await Promise.all([import('./m25-cull.js'), import('./m25-houses.js'), import('./m25-street.js'), import('./m25-veg.js'), import('./m25-lod.js')]); L25OK = true; await loadStone(); await loadPave(); await loadLand(); await loadNear(); } catch (e) { L25ERR = String(e && e.message ? e.message : e); console.warn('[M25] 遠近不換模型未啟用，沿用原本的分級', e); }
}
// M22 城外規劃（out22 開啟時才載入）：碰撞、農路、導覽先裝好，畫面件由 m13-walk 之後載入；資料階段失敗就沿用原樣，原因在 window.__m22
let M22 = null;
async function loadOut() {
  if (!out22(q)) { let why = null; try { why = sessionStorage.getItem('m22-fail'); if (q.get('out') === '0' && why) sessionStorage.removeItem('m22-fail'); } catch { /* 無法存取時略過 */ } if (q.get('out') === '0' && why) window.__m22 = { state: 'fallback', error: why }; return; }
  try { const w = await import('./m22-world.js'); M22 = w.installOut({ W1, W2, M8, M21 }); window.__m22 = { state: 'world', stat: M22.stat }; } catch (e) { M22 = null; window.__m22 = { state: 'fail', error: String(e && e.message ? e.message : e) }; console.warn('[M22] 城外規劃未啟用，沿用原樣', e); }
}
// M21 觀景石台 A v0.3（road=21）：淺潭與雙台地在 m21-build 另有 2.5 m 細格地表片；實景時（與洞腹遮罩同開關）把 18 m 遠景地表與 4 m 近景地表片在該矩形內挖空。
// 細格片自己的材質帶 M21_NOCUT 定義，不受此遮罩影響。M21 未啟用時陣列全為 0（不挖）。
// 細格片建好後才由 m21-build 呼叫 api.setCut21(M21.CUTS) 開啟（載入途中不會先挖出洞）。
const CUT21 = { r: { value: [0, 1, 2].map(() => new THREE.Vector4(0, 0, 0, 0)) }, b: { value: new THREE.Vector4(1, 0, 0, 1) } };
function setCut21(C) {
  for (const v of CUT21.r.value) v.set(0, 0, 0, 0);
  if (C && C.length) { CUT21.b.value.set(C[0].D[0], -C[0].D[1], C[0].K[0], -C[0].K[1]); C.slice(0, 3).forEach((c, i) => CUT21.r.value[i].set(c.c[0], -c.c[1], c.hd, c.hk)); }
}
function injectMask(sh, hole) {
  sh.uniforms.uCaveOn = CAVE_U.on; sh.uniforms.uCaveO = CAVE_U.o; sh.uniforms.uCut21R = CUT21.r; sh.uniforms.uCut21B = CUT21.b;
  if (hole) sh.uniforms.uHole = hole;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vM8;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM8 = position.xz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uCaveOn;\nuniform vec4 uCaveO;\nuniform vec4 uCut21R[3];\nuniform vec4 uCut21B;\n${hole ? 'uniform vec3 uHole;\n' : ''}varying vec2 vM8;`)
    .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${hole ? 'if (uHole.z > 0.0 && abs(vM8.x - uHole.x) < uHole.z && abs(vM8.y - uHole.y) < uHole.z) discard;\n' : ''}#ifndef M21_NOCUT
if (uCaveOn > 0.5) { for (int i = 0; i < 3; i++) { vec4 cr = uCut21R[i]; if (cr.z > 0.0) { vec2 e = vM8 - cr.xy; if (abs(dot(e, uCut21B.xy)) < cr.z && abs(dot(e, uCut21B.zw)) < cr.w) discard; } } }
#endif
if (uCaveOn > 0.5) { vec2 ce = vec2(vM8.x - uCaveO.x, -vM8.y - uCaveO.y); float cu = dot(ce, uCaveO.zw); float cv = ce.x * uCaveO.w - ce.y * uCaveO.z;
if (cu > ${M24 ? '2.65' : '232.0'} && cu < 534.0) { float ct = clamp((cu - 250.0) / 270.0, 0.0, 1.0); float chw = cu < 250.0 ? ${M24 ? '247.1' : '226.0'} : 220.0 * sqrt(max(0.0008, 1.0 - ct * ct * ct)) + 6.0; if (abs(cv) < chw) discard; } }`);
}
const setLoading = (t) => { $('loading-text').textContent = t; };
const nextPaint = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// ---------------------------------------------------------------- 地形
function tint3(x, n, h, slope, c) {
  // 分區色（只影響遠景頂點色）：西北深綠、河谷草綠、高原暖金、峽谷暖赭岩；在分界 ±150 m 內取 9 點平均避免色階硬邊
  const rock = clamp(c[3], 0, 1), f = fbm(x / 240 + 9, n / 240 - 3), hi = ss((h - 85) / 45), grass = mix(PAL.plain[0], PAL.plain[1], f);
  const g = [0, 0, 0];
  let east = 0;
  for (const o of RING) {
    const z = M3.zoneOf(x + o[0], n + o[1]);
    const p = z === 'plain' ? grass : z === 'south' ? mix(grass, mix(PAL.south[0], PAL.south[1], f), hi) : mix(PAL[z][0], PAL[z][1], f);
    g[0] += p[0] / 9; g[1] += p[1] / 9; g[2] += p[2] / 9;
    if (z === 'east') east += 1 / 9;
  }
  let k = mix([c[0], c[1], c[2]], g, 0.8 * (1 - rock));
  k = mix(k, mix(PAL.rock, mix(PAL.ochre[0], PAL.ochre[1], fbm(x / 110 + 2, n / 110 + 5)), east), Math.max(0.6 * rock, 0.85 * east * ss((slope - 0.4) / 0.45)));
  const rr = M3.lakeRR(x, n);
  if (rr < 230) k = mix(k, [0.80, 0.76, 0.60], 0.7 * (1 - ss((rr - 195) / 30)));
  const dq = Math.hypot(x - QUARRY.x, n - QUARRY.n);
  if (dq < QUARRY.rTop + 25) k = mix(k, Math.floor((h - QUARRY.floor) / 11) % 2 === 0 ? [0.86, 0.80, 0.66] : [0.76, 0.62, 0.42], 0.88 * (1 - ss((dq - QUARRY.rTop) / 25)));
  const dm = M3.mesaD(x, n);
  if (dm < MESA.rBase + 20) k = mix(k, mix([0.70, 0.66, 0.44], [0.80, 0.55, 0.36], ss((slope - 0.35) / 0.5)), 0.85 * (1 - ss((dm - MESA.rBase) / 20)));
  const dv = Math.hypot(x - HAMLET.x, n - HAMLET.n);
  if (dv < 150) k = mix(k, [0.74, 0.70, 0.52], 0.4 * (1 - ss((dv - 90) / 60)));
  return k;
}
// 近景地表用的同一套配色（M8 實景的 4 m 地表片呼叫）：gx、gn 為東向與北向坡度
function colorAt(x, n, h, gx, gn) {
  const slope = Math.hypot(gx, gn), c = tint3(x, n, h, slope, W1.biome(x, n, h, slope));
  const hs = clamp((0.6 * gx - 0.25 * gn + 0.75) / (0.75 * Math.sqrt(1 + slope * slope)), 0.5, 1.3), sh = (1 - 0.26 * ss(slope / 1.2)) * lerp(1, hs, 0.5);
  return [Math.min(0.9, c[0] * sh), Math.min(0.9, c[1] * sh), Math.min(0.9, c[2] * sh)];
}
// 樹：細樹幹＋離地樹冠（冠底朝下有面，步行時可從樹下穿過並看得到冠底）；單位高 1、冠半徑 1
function treeGeo() {
  const pos = [], idx = [];
  const ring = (r, y, k, o) => { for (let i = 0; i < k; i++) { const a = (i / k) * 6.2832 + o; pos.push(Math.cos(a) * r, y, Math.sin(a) * r); } };
  ring(0.07, 0, 4, 0); ring(0.055, 0.26, 4, 0);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; idx.push(i, 4 + i, j, j, 4 + i, 4 + j); }
  ring(1, 0.22, 6, 0.3); pos.push(0, 1, 0, 0, 0.22, 0);
  for (let i = 0; i < 6; i++) { const j = (i + 1) % 6; idx.push(8 + i, 14, 8 + j, 8 + j, 15, 8 + i); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

async function buildTerrain(N) {
  const cell = (2 * R) / N, W = N + 1, H = new Float32Array(W * W), PX = new Float32Array(W * W), PN = new Float32Array(W * W);
  const idx = new Int32Array(W * W).fill(-1), IN = new Uint8Array(W * W);
  let count = 0, t0 = performance.now();
  for (let j = 0; j < W; j++) {
    const n0 = R - j * cell;
    for (let i = 0; i < W; i++) {
      const x0 = -R + i * cell, r = Math.hypot(x0, n0), k = j * W + i;
      if (r > R + cell * 1.5) { H[k] = NaN; continue; }
      let x = x0, n = n0;
      if (r > R) { x = (x0 * R) / r; n = (n0 * R) / r; } else IN[k] = 1; // 圓盤外一圈的頂點收到邊界上，邊緣即為圓
      PX[k] = x; PN[k] = n; H[k] = M3.atlasY(x, n); idx[k] = count++;
    }
    if (performance.now() - t0 > 70) { setLoading(`取樣地形 ${Math.round((j / W) * 100)}%…`); await nextPaint(); t0 = performance.now(); }
  }
  const at = (i, j, d) => { if (i < 0 || j < 0 || i > N || j > N) return d; const v = H[j * W + i]; return v === v ? v : d; };
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3);
  for (let j = 0; j < W; j++) {
    for (let i = 0; i < W; i++) {
      const k = j * W + i, v = idx[k];
      if (v < 0) continue;
      const h = H[k], x = PX[k], n = PN[k];
      const gx = (at(i + 1, j, h) - at(i - 1, j, h)) / (2 * cell), gn = (at(i, j - 1, h) - at(i, j + 1, h)) / (2 * cell), slope = Math.hypot(gx, gn);
      const conc = (at(i + 2, j, h) + at(i - 2, j, h) + at(i, j + 2, h) + at(i, j - 2, h)) / 4 - h; // 谷地為正
      const c = tint3(x, n, h, slope, W1.biome(x, n, h, slope));
      // 坡度／谷地暗化＋固定西偏北的製圖暈渲（與正午南向主光正交，山稜兩側才分得出明暗）；只烘進頂點色，不動地形高度
      const hs = clamp((0.6 * gx - 0.25 * gn + 0.75) / (0.75 * Math.sqrt(1 + slope * slope)), 0.5, 1.3);
      const sh = (1 - 0.26 * ss(slope / 1.2) - clamp((conc / (2 * cell)) * 1.3, -0.1, 0.22)) * lerp(1, hs, 0.5);
      pos[v * 3] = x; pos[v * 3 + 1] = h; pos[v * 3 + 2] = -n;
      col[v * 3] = Math.min(0.9, c[0] * sh); col[v * 3 + 1] = Math.min(0.9, c[1] * sh); col[v * 3 + 2] = Math.min(0.9, c[2] * sh);
    }
    if (performance.now() - t0 > 70) { setLoading(`地表配色 ${Math.round((j / W) * 100)}%…`); await nextPaint(); t0 = performance.now(); }
  }
  const index = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * W + i, a = idx[k], b = idx[k + 1], c = idx[k + W], d = idx[k + W + 1];
    if (a < 0 || b < 0 || c < 0 || d < 0 || !(IN[k] || IN[k + 1] || IN[k + W] || IN[k + W + 1])) continue;
    index.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  // uHole：M8 實景在玩家周圍改畫 4 m 地表片時，把這張 18 m 地表在該方塊內挖空（z＝半邊長，0＝不挖；鳥瞰恆為 0）
  const hole = { value: new THREE.Vector3(0, 0, 0) }, tmat = new THREE.MeshLambertMaterial({ vertexColors: true });
  tmat.onBeforeCompile = (sh) => injectMask(sh, hole); // uHole 近景挖空＋M10 洞腹遮罩
  const mesh = new THREE.Mesh(geo, tmat);
  mesh.name = 'm3-terrain'; mesh.castShadow = true; mesh.receiveShadow = true;
  // 與網格一致的地表高（雙線性）；圓盤外或無資料時退回解析函式
  function gridY(x, n) {
    const fi = (x + R) / cell, fj = (R - n) / cell, i = Math.floor(fi), j = Math.floor(fj);
    if (i < 0 || j < 0 || i >= N || j >= N) return M3.atlasY(x, n);
    const a = H[j * W + i], b = H[j * W + i + 1], c = H[(j + 1) * W + i], d = H[(j + 1) * W + i + 1];
    if (a !== a || b !== b || c !== c || d !== d) return M3.atlasY(x, n);
    const u = fi - i, v = fj - j;
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  }
  return { mesh, gridY, N, cell, tris: index.length / 3, verts: count, hole };
}

// 圓盤的岩層側緣與盤底
function buildRim() {
  const S = 720, rows = [[R - 28, null, 1], [R + 1.5, null, 1], [R + 1.5, -320, 0.82], [R * 0.86, -560, 0.6], [R * 0.5, -800, 0.42], [R * 0.1, -900, 0.32]];
  const nr = rows.length, pos = [], col = [], uv = [], index = [];
  for (let k = 0; k <= S; k++) {
    const a = (k / S) * Math.PI * 2, cx = Math.cos(a), cn = Math.sin(a);
    const yIn = M3.atlasY(cx * (R - 28), cn * (R - 28)) - 14, yTop = M3.atlasY(cx * R, cn * R) + 1.2;
    rows.forEach(([r, y, sh], i) => {
      const yy = i === 0 ? yIn : i === 1 ? yTop : y;
      pos.push(cx * r, yy, -cn * r); col.push(sh, sh, sh); uv.push(k / S, yy / 380);
    });
  }
  for (let k = 0; k < S; k++) for (let i = 0; i < nr - 1; i++) { const a = k * nr + i, b = a + nr; index.push(a, b, a + 1, a + 1, b, b + 1); }
  // 水平岩層：1×128 的程序色帶（暖岩），以世界高度取樣
  const pal = [[184, 152, 112], [206, 178, 134], [160, 128, 98], [218, 198, 158], [142, 112, 90], [196, 160, 118]], data = new Uint8Array(128 * 4);
  for (let t = 0, band = 0; t < 128; band++) {
    const c = pal[Math.floor(rnd(band, 7) * pal.length)], w = 2 + Math.floor(rnd(band, 19) * 8);
    for (let e = Math.min(128, t + w); t < e; t++) data.set([c[0], c[1], c[2], 255], t * 4);
  }
  const tex = new THREE.DataTexture(data, 1, 128, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, vertexColors: true, side: THREE.DoubleSide }));
  mesh.name = 'm3-rim'; mesh.receiveShadow = true;
  return mesh;
}

// ---------------------------------------------------------------- 量體（平面著色、頂點色，按區域合批）
function builder() {
  const pos = [], col = [];
  const P = (x, n, y) => [x, y, -n];
  const tri = (a, b, c, k) => { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); for (let i = 0; i < 3; i++) col.push(k[0], k[1], k[2]); };
  const quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k); };
  // f(s, d) → [x, n]：任意平面座標框下的方塊、山牆屋頂與稜柱
  const box = (f, s0, s1, d0, d1, y0, y1, k, kTop = k) => {
    const c = [[s0, d0], [s1, d0], [s1, d1], [s0, d1]].map(([s, d]) => f(s, d));
    const lo = c.map((p) => P(p[0], p[1], y0)), hi = c.map((p) => P(p[0], p[1], y1));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(lo[i], lo[j], hi[j], hi[i], k); }
    quad(hi[0], hi[1], hi[2], hi[3], kTop);
  };
  const gable = (f, s0, s1, d0, d1, y0, y1, k) => { // 屋脊沿 s 方向
    const dm = (d0 + d1) / 2, a = P(...f(s0, d0), y0), b = P(...f(s1, d0), y0), c = P(...f(s1, d1), y0), d = P(...f(s0, d1), y0), e = P(...f(s0, dm), y1), g = P(...f(s1, dm), y1);
    quad(a, b, g, e, k); quad(d, c, g, e, k); tri(a, d, e, k); tri(b, c, g, k);
  };
  const prism = (cx, cn, r, y0, y1, sides, k) => {
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
      const p0 = [cx + Math.cos(a0) * r, cn + Math.sin(a0) * r], p1 = [cx + Math.cos(a1) * r, cn + Math.sin(a1) * r];
      quad(P(p0[0], p0[1], y0), P(p1[0], p1[1], y0), P(p1[0], p1[1], y1), P(p0[0], p0[1], y1), k);
      tri(P(cx, cn, y1), P(p0[0], p0[1], y1), P(p1[0], p1[1], y1), k);
    }
  };
  const mesh = (mat, name) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.name = name; m.castShadow = true; m.receiveShadow = true;
    return m;
  };
  return { P, tri, quad, box, gable, prism, mesh, tris: () => pos.length / 9 };
}
const local = (cx, cn, hd) => { const s = Math.sin(hd), c = Math.cos(hd); return (a, b) => [cx + a * s + b * c, cn + a * c - b * s]; };
const IV = [0.84, 0.80, 0.70], IVD = [0.72, 0.68, 0.59], SHD = [0.46, 0.43, 0.38], ROOF = [0.70, 0.44, 0.32], ROOF2 = [0.78, 0.62, 0.44];
const ROCK = [0.68, 0.58, 0.44], DARK = [0.09, 0.08, 0.07], PINK = [0.95, 0.60, 0.72], BARK = [0.36, 0.27, 0.2];
const DECK = [0.86, 0.83, 0.74], SIDE = [0.81, 0.78, 0.69], BELLY = [0.64, 0.62, 0.56];

// 巨橋：沿同一條中線掃出四層退縮的梯形船腹（各層在東端依 trim 提前收止），西端越過圓盤
function buildBridge(b) {
  const pts = BRIDGE.pts, len = BRIDGE.len, n = pts.length;
  const right = (i) => { const a = pts[Math.max(0, i - 1)], c = pts[Math.min(n - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(c[1] - a[1]) / l, -(c[0] - a[0]) / l]; };
  for (const t of TIERS) {
    const end = BRIDGE.total - t.trim;
    const ring = (p, rt) => [[-t.w0 / 2, t.y0], [t.w0 / 2, t.y0], [t.w1 / 2, t.y1], [-t.w1 / 2, t.y1]].map(([o, y]) => b.P(p[0] + rt[0] * o, p[1] + rt[1] * o, y));
    let prev = null;
    for (let i = 0; i < n; i++) {
      let p = pts[i], stop = false;
      if (len[i] > end) { const k = (end - len[i - 1]) / (len[i] - len[i - 1]); p = [lerp(pts[i - 1][0], p[0], k), lerp(pts[i - 1][1], p[1], k)]; stop = true; }
      const r = ring(p, right(i));
      if (prev) { b.quad(prev[0], prev[1], r[1], r[0], BELLY); b.quad(prev[1], prev[2], r[2], r[1], SIDE); b.quad(prev[2], prev[3], r[3], r[2], DECK); b.quad(prev[3], prev[0], r[0], r[3], SIDE); } else b.quad(r[0], r[1], r[2], r[3], SIDE);
      prev = r;
      if (stop) break;
    }
    b.quad(prev[0], prev[1], prev[2], prev[3], SIDE);
  }
}
// 橋面禁行記號（紅 ×），自圓盤邊界起每約 420 m 一個
function buildBan() {
  const pos = [], start = BRIDGE.len[M3.BRIDGE_RIM.i + 1] + 120;
  for (let s = start, i = 0; s < BRIDGE.total - 260; s += 420) {
    while (i < BRIDGE.pts.length - 2 && BRIDGE.len[i + 1] < s) i++;
    const a = BRIDGE.pts[i], c = BRIDGE.pts[i + 1], t = (s - BRIDGE.len[i]) / (BRIDGE.len[i + 1] - BRIDGE.len[i]), x = lerp(a[0], c[0], t), n = lerp(a[1], c[1], t);
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, tx = ((c[0] - a[0]) / l) * 38, tn = ((c[1] - a[1]) / l) * 38, y = W1.BRIDGE_Y1 + 3;
    pos.push(x - tx - tn, y, -(n - tn + tx), x + tx + tn, y, -(n + tn - tx), x - tx + tn, y, -(n - tn - tx), x + tx - tn, y, -(n + tn + tx));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xd2442e }));
  m.name = 'm3-bridge-ban';
  return m;
}
// 阿特拉斯主殿：嵌山量體（基座一樓、二樓柱廊四巨柱、橫楣與山牆），殿頂由山體頂面蓋住
function buildAtlas(b) {
  const L = G.L, f = fromG;
  b.box(f, L - 24, L + 89, -314, 314, 90, W1.E_Y, IVD, IV); // 一樓至二樓樓板 +318
  b.box(f, L + 34, L + 89, -314, 314, W1.E_Y, 736, SHD); // 內殿（封山，不透天）
  for (const c of W1.COLS) b.prism(c.c[0], c.c[1], c.r, W1.E_Y, 640, 10, IV);
  b.box(f, L - 24, L + 34, -314, 314, 640, 668, IV);
  b.gable(f, L - 24, L + 34, -314, 314, 668, 730, IVD);
  const S0 = L - 10, S1 = L + 91, ns = 6, nd = 20, y = (s, d) => Math.max(736, W1.massifY(...f(s, d)));
  for (let i = 0; i < ns; i++) for (let j = 0; j < nd; j++) {
    const s0 = lerp(S0, S1, i / ns), s1 = lerp(S0, S1, (i + 1) / ns), d0 = lerp(-316, 316, j / nd), d1 = lerp(-316, 316, (j + 1) / nd);
    b.quad(b.P(...f(s0, d0), y(s0, d0)), b.P(...f(s1, d0), y(s1, d0)), b.P(...f(s1, d1), y(s1, d1)), b.P(...f(s0, d1), y(s0, d1)), ROCK);
    if (i === 0) b.quad(b.P(...f(s0, d0), 728), b.P(...f(s0, d1), 728), b.P(...f(s0, d1), y(s0, d1)), b.P(...f(s0, d0), y(s0, d0)), ROCK); // 山牆上方的懸岩正面
  }
}
// 科里基昂：外城城牆、水池、洞口岩額與岩簷板（鳥瞰與實景共用）。
// 舊街廓方塊與洞口暗面（封洞示意）改放進 ab＝只在鳥瞰顯示的網格；實景由 m10-build 的 v0.2 城鎮與洞內城取代。
// cb（只在 M23 開啟時另給）：城牆、門樓與岩額的白盒獨立成一個網格，實景換上 m23-*.js 的正式量體後可單獨藏起來；水池與聚落不受影響，鳥瞰照常顯示
function buildCity(b0, wb, T, ab, cb) {
  const b = cb || b0, f = fromC, gy = W2.groundY, wv = CITY.wallV, wh = CITY.wallH, pc = (u, v, y) => b.P(...f(u, v), y);
  b.box(f, -3, 3, -wv, -8, 9, 12 + wh, IVD); b.box(f, -3, 3, 8, wv, 9, 12 + wh, IVD);
  b.box(f, -6, 6, -17, -6, 9, 12 + wh + 7, IV); b.box(f, -6, 6, 6, 17, 9, 12 + wh + 7, IV); // 門樓
  for (let u = 0; u < CAVE.u0; u += 50) for (const s of [-1, 1]) b.box(f, u, u + 50, s * wv - 3, s * wv + 3, gy(u) - 3, gy(u + 25) + wh, IVD);
  const pl = CITY.plaza, po = CITY.pool;
  for (let u = 14; u < 240; u += 36) for (let v = -234; v < 234; v += 39) {
    const uc = u + 16, vc = v + 18;
    if (uc > pl[0] - 4 && uc < pl[1] + 4 && vc > pl[2] - 4 && vc < pl[3] + 4) continue;
    if (uc > po[0] - 4 && uc < po[1] + 4 && vc > po[2] - 4 && vc < po[3] + 4) continue;
    const g = gy(uc), hgt = 6 + 7 * rnd(u, v), roof = rnd(v, u) > 0.45 ? ROOF : ROOF2;
    ab.box(f, u + 2, u + 30, v + 3, v + 33, g - 2, g + hgt, IV, roof);
  }
  const wy = gy((po[0] + po[1]) / 2) + 0.6, WAT = [0.2, 0.55, 0.6];
  wb.quad(wb.P(...f(po[0], po[2]), wy), wb.P(...f(po[1], po[2]), wy), wb.P(...f(po[1], po[3]), wy), wb.P(...f(po[0], po[3]), wy), WAT);
  const u0 = CAVE.u0, ub = u0 + 95, top = (u, v) => M3.atlasY(...f(u, v)) + 0.5;
  for (let v = -300; v < 300; v += 20) {
    const v1 = v + 20, vm = v + 10, yb = W2.frontBase(vm), yt = W2.frontTop(vm);
    b.quad(pc(u0, v, yb), pc(u0, v1, yb), pc(u0, v1, yt), pc(u0, v, yt), ROCK);
    if (yb > 34) ab.quad(pc(u0 + 5, v, 26), pc(u0 + 5, v1, 26), pc(u0 + 5, v1, yb + 1), pc(u0 + 5, v, yb + 1), DARK);
    b.quad(pc(u0, v, yt), pc(u0, v1, yt), pc(ub, v1, Math.max(yt, top(ub, v1))), pc(ub, v, Math.max(yt, top(ub, v))), ROCK);
    if (v > -300) { // 補縫：相鄰兩段各取段中點的 frontTop，前緣高度不同，交界留下三角透縫；在交界面補一片立板
      const yp = W2.frontTop(v - 10), tv = top(ub, v);
      b.quad(pc(u0, v, yp), pc(u0, v, yt), pc(ub, v, Math.max(yt, tv)), pc(ub, v, Math.max(yp, tv)), ROCK);
    }
  }
  for (const v of [-300, 300]) b.tri(pc(u0, v, 22), pc(u0, v, W2.frontTop(v)), pc(ub, v, top(ub, v)), ROCK);
  return T;
}
// 聚落：房屋清單取自 m8-world（與步行碰撞同一份）。波羅斯＝沿渡口路的線形街村；高原村＝背風圍合的一圈
function hamlet(b, houses) {
  for (const h of houses) {
    const g = M8.groundY(h.x, h.n), f = local(h.x, h.n, h.hd);
    b.box(f, -h.w / 2, h.w / 2, -h.d / 2, h.d / 2, g - 3, g + h.h, IV);
    b.gable(f, -h.w / 2 - 0.5, h.w / 2 + 0.5, -h.d / 2 - 0.6, h.d / 2 + 0.6, g + h.h, g + h.h + 0.42 * h.d, h.roof ? ROOF2 : ROOF);
  }
}
function miniTemple(b, T, x, n, hd, k) {
  const f = local(x, n, hd), g = T.gridY(x, n);
  b.box(f, -26 * k, 26 * k, -16 * k, 16 * k, g - 4, g + 3 * k, IVD);
  b.box(f, -22 * k, 22 * k, -12 * k, 12 * k, g + 3 * k, g + 19 * k, IV);
  b.gable(f, -24 * k, 24 * k, -14 * k, 14 * k, g + 19 * k, g + 27 * k, IVD);
}
function buildStructures(T) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const zones = { nw: builder(), plain: builder(), south: builder(), east: builder() }, bridge = builder(), water = builder(), atlasOnly = builder();
  // 西北：阿拉克涅洞口門框（洞室與封頂蓋由 m8-explore 建）、湖心島殿與孤櫻（全層唯一一棵，位置取自 M8.SAKURA）
  { const b = zones.nw, x = M8.ARA.mx, n = M8.ARA.mn, g = M8.ARA.y, f = local(x, n, 0);
    b.box(f, -4, 0, -14, -10, g - 6, g + 15, IV); b.box(f, -4, 0, 10, 14, g - 6, g + 15, IV); b.box(f, -4, 0, -14, 14, g + 15, g + 19, IVD);
    atlasOnly.box(f, -1, 10, -10, 10, g - 2, g + 15, DARK); // 鳥瞰地表封頂，洞口改以暗面表示；實景時隱藏
    miniTemple(b, T, LAKE.isle[0] - 6, LAKE.isle[1] + 4, 1.2, 0.55);
    for (const s of M8.SAKURA) { const sg = M8.groundY(s.x, s.n); b.prism(s.x, s.n, 1.6, sg - 1, sg + 8, 5, BARK); b.prism(s.x, s.n, 8.5, sg + 7, sg + 17, 7, PINK); } }
  const oldCity = city23(q) ? builder() : null;
  buildCity(zones.plain, water, T, atlasOnly, oldCity);
  hamlet(zones.plain, M8.HOUSES.poros);
  hamlet(zones.south, M8.HOUSES.highland);
  miniTemple(zones.south, T, MESA.x, MESA.n, 0.6, 1);
  miniTemple(zones.south, T, QUARRY.x, QUARRY.n, 2.2, 1);
  buildAtlas(zones.east);
  buildBridge(bridge);
  // 水：河（自湧泉到圓盤邊界，寬度與水位取自 RIVER）、邊界落瀑、稜後湖
  const P = RIVER.pts, ctr = [];
  for (let i = 0; i < P.length; i++) {
    if (Math.hypot(P[i][0], P[i][1]) > R) { const a = P[i - 1], r0 = Math.hypot(a[0], a[1]), t = (R - r0) / (Math.hypot(P[i][0], P[i][1]) - r0); ctr.push(a.map((v, k) => lerp(v, P[i][k], t))); break; }
    ctr.push(P[i]);
  }
  const bank = ctr.map((p, i) => {
    const a = ctr[Math.max(0, i - 1)], c = ctr[Math.min(ctr.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, rx = (c[1] - a[1]) / l, rn = -(c[0] - a[0]) / l;
    return [water.P(p[0] - rx * p[3], p[1] - rn * p[3], p[2] + 0.8), water.P(p[0] + rx * p[3], p[1] + rn * p[3], p[2] + 0.8), mix([0.04, 0.27, 0.34], [0.09, 0.4, 0.42], clamp(p[2] / 100, 0, 1))];
  });
  for (let i = 0; i < bank.length - 1; i++) water.quad(bank[i][0], bank[i][1], bank[i + 1][1], bank[i + 1][0], bank[i][2]);
  { const [l, r] = bank[bank.length - 1], k = (R + 5) / R, fall = (p, y) => [p[0] * k, y, p[2] * k];
    water.quad(fall(l, l[1]), fall(r, r[1]), fall(r, -330), fall(l, -330), [0.72, 0.86, 0.88]); }
  for (let i = 0; i < 48; i++) {
    const a0 = (i / 48) * Math.PI * 2, a1 = ((i + 1) / 48) * Math.PI * 2, y = LAKE.y + 0.3;
    water.tri(water.P(LAKE.x, LAKE.n, y), water.P(LAKE.x + Math.cos(a0) * LAKE.a, LAKE.n + Math.sin(a0) * LAKE.b, y), water.P(LAKE.x + Math.cos(a1) * LAKE.a, LAKE.n + Math.sin(a1) * LAKE.b, y), [0.04, 0.25, 0.34]);
  }
  const group = new THREE.Group();
  group.name = 'm3-structures';
  const stat = {};
  for (const [id, b] of Object.entries(zones)) { group.add(b.mesh(mat, `m3-zone-${id}`)); stat[id] = b.tris(); }
  group.add(bridge.mesh(mat, 'm3-bridge')); stat.bridge = bridge.tris();
  const wm = water.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0, side: THREE.DoubleSide }), 'm3-water');
  wm.castShadow = false; group.add(wm); stat.water = water.tris();
  group.add(buildBan());
  const ao = atlasOnly.mesh(mat, 'm3-atlas-only');
  group.add(ao); // 含舊街廓：鳥瞰時照常投影；實景隱藏後不投影（進出實景各重畫一次陰影圖）
  const oc = oldCity ? oldCity.mesh(mat, 'm3-old-city') : null;
  if (oc) { group.add(oc); stat.plain += oldCity.tris(); }
  return { group, stat, riverPts: ctr, atlasOnly: ao, mat, water: wm, oldCity: oc };
}

// 林相示意：單一 InstancedMesh，按分區密度撒錐體（不逐棵對應近景的樹）
function buildTrees(T, max) {
  const geo = treeGeo();
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), max), m4 = new THREE.Matrix4(), c = new THREE.Color(), S = 44;
  const WANT = { nw: 0.3, plain: 0.57, east: 0.6, south: 0.68 };
  let k = 0;
  const dense = max > 5000; // 桌機：西北山林每格再補一棵，並放寬坡度與高度上限（原本陡坡全被濾掉，林相稀疏）
  const put = (x, n, gi, gj, nw) => {
    if (k >= max || x * x + n * n > (R - 40) * (R - 40)) return;
    const h = T.gridY(x, n), sl = nw ? 30 : 15;
    if (h < 16 || h > (nw ? 640 : 520) || Math.abs(T.gridY(x + 20, n) - h) > sl || Math.abs(T.gridY(x, n + 20) - h) > sl) return;
    const rq = RIVER.query(x, n, 110);
    if (rq && rq.d < RIVER.at(rq, 3) + 28) return;
    if (M3.lakeRR(x, n) < 200 || Math.hypot(x - QUARRY.x, n - QUARRY.n) < QUARRY.rTop + 10 || M3.mesaD(x, n) < MESA.rBase || Math.hypot(x - HAMLET.x, n - HAMLET.n) < 140 || Math.hypot(x - M3.POROS[0], n - M3.POROS[1]) < 125) return;
    const [u, v] = W2.toC(x, n);
    if ((u > -90 && u < CAVE.u0 + 110 && Math.abs(v) < 320) || W2.M2PATH.query(x, n, 14) || W1.WPATH.query(x, n, 10)) return;
    if (u >= CAVE.u0 + 110 && u < 562 && Math.abs(v) < W2.caveHW(u) + 30) return; // M10 洞腹與洞頂外蓋範圍（含樹冠半徑）：樹腳會落到洞內階地，不放遠景樹
    { // 林口視廊：眼位前方（方位 88°±42°，70 m 內加寬）300 m 內不放遠景樹，露出河谷與橋身；兩側與背後照常
      const mx = x - W1.W.x0, mn = n - W1.W.n0, md = Math.hypot(mx, mn);
      if (md < 300 && Math.abs(((Math.atan2(mx, mn) * R2D - 88 + 540) % 360) - 180) < 42 + 28 * (1 - ss(md / 70))) return;
    }
    if (M8.nearRoute(x, n, 24) || M8.solidAt(x, n)) return; // M4–M7 的路、橋與建物不長樹
    const r = 11 + 7 * rnd(gi + 5, gj - 3), hh = 26 + 16 * rnd(gj, gi + 40), t = rnd(gi - 9, gj + 2);
    m4.makeScale(r, hh, r).setPosition(x, M8.groundY(x, n) - 2, -n); // 樹腳落在解析地表（步行時不懸空）
    mesh.setMatrixAt(k, m4);
    mesh.setColorAt(k, nw ? c.setRGB(0.05 + 0.04 * t, 0.19 + 0.08 * t, 0.09 + 0.04 * t) : c.setRGB(0.11 + 0.06 * t, 0.3 + 0.1 * t, 0.13 + 0.05 * t));
    k++;
  };
  for (let gi = -72; gi < 72 && k < max; gi++) for (let gj = -72; gj < 72 && k < max; gj++) {
    const x = (gi + rnd(gi, gj)) * S, n = (gj + rnd(gj + 91, gi - 17)) * S, zone = M3.zoneOf(x, n);
    if (fbm(x / 380 + 3, n / 380 - 7) >= WANT[zone]) put(x, n, gi, gj, zone === 'nw');
    if (dense && zone === 'nw') put((gi + rnd(gi + 33, gj - 8)) * S, (gj + rnd(gj - 51, gi + 29)) * S, gi + 200, gj + 200, true);
  }
  mesh.count = k;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.name = 'm3-trees'; mesh.frustumCulled = false; mesh.receiveShadow = true;
  return mesh;
}

// ---------------------------------------------------------------- 主程式
async function main() {
  if (THREE.REVISION !== '187') throw new Error(`預期 three r187，實際解析到 r${THREE.REVISION}`);
  const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  let phone = null; // 手機版介面：只有觸控裝置載入；載不到就沿用原本的版面
  if (mobile) try { phone = (await import('./m8-phone.js')).startPhone(q); } catch (e) { console.warn('[M8] 手機版介面未載入，沿用原本版面', e); }
  await loadPlan(); await loadOut(); await loadLod(); // M22 在 M24 之後裝，碰撞才會接在新配置後面。M24：要在地表材質（洞腹遮罩範圍）與 api 建立之前決定
  const tBuild = performance.now();
  const canvas = $('view');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  if (!renderer.capabilities.isWebGL2) throw new Error('需要 WebGL2');
  const dprCap = mobile ? 1.25 : 1.55;
  const ratio = () => Math.min(devicePixelRatio, dprCap) * (phone ? phone.scale : 1); // 手機慢的時候自動降，見 m8-phone.js
  renderer.setPixelRatio(ratio());
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const expQ = parseFloat(q.get('exp'));
  renderer.toneMappingExposure = Number.isFinite(expQ) ? clamp(expQ, 0.3, 2) : 0.8;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;
  renderer.debug.onShaderError = (gl, program, vs, fs) => report('著色器編譯失敗', [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs)].filter(Boolean).join('\n'));
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); report('WebGL context lost', '繪圖環境遺失，請重新載入頁面。'); });

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(VFOV, innerWidth / innerHeight, 50, 40000);
  camera.position.set(0, 9000, 9000); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();

  // ---- 世界
  const gridQ = parseInt(q.get('grid'), 10);
  const T = await buildTerrain(Number.isFinite(gridQ) ? clamp(gridQ, 96, 512) : mobile ? 224 : 352);
  setLoading('建立岩緣、橋、城與水面…'); await nextPaint();
  const world = new THREE.Group();
  world.name = 'm3-world';
  const S = buildStructures(T);
  world.add(T.mesh, buildRim(), S.group);
  setLoading('建立林相…'); await nextPaint();
  const trees = buildTrees(T, mobile ? 2600 : 10000);
  world.add(trees);
  scene.add(world);

  // ---- 路線與分區界線（寬線；addon 取不到時退回 1 px 線）
  let Fat = null;
  try {
    const [a, b, c] = await Promise.all([import('three/addons/lines/Line2.js'), import('three/addons/lines/LineMaterial.js'), import('three/addons/lines/LineGeometry.js')]);
    Fat = { Line2: a.Line2, LineMaterial: b.LineMaterial, LineGeometry: c.LineGeometry };
  } catch (e) { console.warn('[M3] 寬線模組載入失敗，改用細線', e); }
  const fatMats = [];
  function makeLine(flat, o) {
    let line;
    if (Fat) {
      const g = new Fat.LineGeometry();
      g.setPositions(flat);
      const m = new Fat.LineMaterial({ color: o.color, linewidth: o.width, dashed: !!o.dash, dashSize: o.dash || 1, gapSize: o.gap || 0, transparent: true, opacity: o.opacity ?? 1 });
      m.resolution.set(innerWidth, innerHeight);
      fatMats.push(m);
      line = new Fat.Line2(g, m);
    } else {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
      line = new THREE.Line(g, o.dash ? new THREE.LineDashedMaterial({ color: o.color, dashSize: o.dash, gapSize: o.gap, transparent: true, opacity: o.opacity ?? 1 }) : new THREE.LineBasicMaterial({ color: o.color, transparent: true, opacity: o.opacity ?? 1 }));
    }
    if (o.overlay) { line.material.depthTest = false; line.material.depthWrite = false; }
    line.computeLineDistances();
    line.renderOrder = o.order || 1;
    line.frustumCulled = false;
    return line;
  }
  // 貼地：每 26 m 內插一點，取網格地表與自帶路面高的較高者再抬高
  function drape(pts, lift, own) {
    const out = [], push = (x, n, y) => out.push(x, Math.max(y, T.gridY(x, n)) + lift, -n);
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], ay = own && a.length > 2 ? a[2] : -1e9;
      if (i) {
        const b = pts[i - 1], by = own && b.length > 2 ? b[2] : -1e9, k = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 26);
        for (let j = 1; j < k; j++) { const t = j / k; push(lerp(b[0], a[0], t), lerp(b[1], a[1], t), ay > -1e8 && by > -1e8 ? lerp(by, ay, t) : -1e9); }
      }
      push(a[0], a[1], ay);
    }
    return out;
  }
  const layerObjs = { loop: [], spur: [], river: [], oldroad: [], walked: [], m8: [], zones: [], trees: [trees], names: [] };
  const layerColor = Object.fromEntries(LAYERS.map(([id, , c]) => [id, c]));
  const routeLen = {};
  for (const r of M3.ROUTES3) {
    const style = r.kind === 'plan' ? { width: 3.2, dash: 70, gap: 52, order: 2 } : r.kind === 'road' ? { width: 4.2, order: 3 } : { width: 2.6, order: 4 };
    const flat = drape(r.pts, r.kind === 'walked' ? 16 : 11, r.kind !== 'plan');
    // 底層連續色帶（規劃線半透明、已建線近不透明）＋上層實線／虛線：虛實仍可辨，路線不因地形起伏而斷續
    const band = makeLine(flat, { color: CASE[r.layer], width: style.width + 2.6, opacity: r.kind === 'plan' ? 0.62 : 0.95, order: style.order, overlay: true });
    const line = makeLine(flat, { ...style, color: layerColor[r.layer], order: style.order + 0.5, overlay: true });
    band.name = `m3-route-${r.id}-band`; line.name = `m3-route-${r.id}`;
    layerObjs[r.layer].push(band, line); scene.add(band, line);
    let len = 0;
    for (let i = 1; i < r.pts.length; i++) len += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
    routeLen[r.id] = len;
  }
  // M4–M7 已建可走路線（實線；座標與步行碰撞同一份 M8.ROUTES，M1／M2 原路已在「已實走段」不重畫）
  // 相連的路段串成 7 條線（控制 draw call）
  for (const chain of [['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7a', 'e7b', 'e8', 'e9', 'e10', 'e11', 'e12', 'e13'], ['s1', 's2', 's2in'], ['s3', 's3b'], ['s4'], ['s5', 's6'], ['r1', 'r2', 'r3'], ['o1', 'o2', 'o3', 'o4']]) {
    const pts = [];
    for (const id of chain) { const r = M8.ROUTE[id]; r.pts.forEach((p, i) => { if (i % 3 === 0 || i === r.pts.length - 1) pts.push([p[0], p[1], M8.surfY(r, p)]); }); }
    const flat = drape(pts, 13, true);
    const band = makeLine(flat, { color: CASE.m8, width: 5, opacity: 0.9, order: 5, overlay: true }), line = makeLine(flat, { color: layerColor.m8, width: 2.6, order: 5.5, overlay: true });
    band.name = `m8-route-${chain[0]}-band`; line.name = `m8-route-${chain[0]}`;
    layerObjs.m8.push(band, line); scene.add(band, line);
  }
  for (const zl of M3.ZONE_LINES) {
    let run = [];
    const flush = () => { if (run.length > 1) { const l = makeLine(drape(run, 14, false), { color: 0xffffff, width: 1.6, dash: 36, gap: 60, opacity: 0.75, order: 1 }); layerObjs.zones.push(l); scene.add(l); } run = []; };
    for (const p of zl) { if (Math.hypot(p[0], p[1]) < R - 8) run.push(p); else flush(); }
    flush();
  }

  // ---- 地標：3D 標桿＋HTML 標籤
  const pinPos = [];
  for (const l of M3.LANDMARKS) pinPos.push(l.x, l.y, -l.n, l.x, l.y + PIN, -l.n);
  const pinGeo = new THREE.BufferGeometry();
  pinGeo.setAttribute('position', new THREE.Float32BufferAttribute(pinPos, 3));
  const pins = new THREE.LineSegments(pinGeo, new THREE.LineBasicMaterial({ color: 0xf3ead6, transparent: true, opacity: 0.85 }));
  pins.name = 'm3-pins'; pins.frustumCulled = false;
  layerObjs.names.push(pins); scene.add(pins);

  const labelBox = $('labels'), items = [];
  let selected = null, uiDirty = true, uiBoxes = [], cardH = 0, footW = -1;
  const mk = (tag, cls) => { const e = document.createElement(tag); e.className = cls; labelBox.append(e); return e; };
  for (const z of M3.ZONES) {
    const el = mk('div', 'zl');
    el.textContent = z.name;
    items.push({ kind: 'zone', id: z.id, el, v: new THREE.Vector3(z.label[0], T.gridY(z.label[0], z.label[1]) + 30, -z.label[1]), rank: 20, tier: 0, w: 0, h: 0, sx: 0, sy: 0, vis: false, box: null });
  }
  const jump = $('jump'), groups = {};
  for (const z of M3.ZONES) { const og = document.createElement('optgroup'); og.label = z.name; groups[z.id] = og; jump.append(og); }
  for (const l of M3.LANDMARKS) {
    // 圓點、引線、按鈕各自獨立：按鈕本體就是文字框（無字時為圓點上的 24×24），不再是 0×0
    const far = FAR.indexOf(l.id), tier = far >= 0 ? 0 : l.pri < 3 ? 1 : 2;
    const cls = `${l.temple ? ' tp' : ''}${l.temple === 'main' ? ' main' : ''}${l.status.startsWith('占位') ? ' ph' : ''}`;
    const dot = mk('i', `dot${cls}${l.id === 'narcissus' ? ' sakura' : ''}`), ld = mk('b', 'ld'), el = mk('button', `lb${cls}`), tx = document.createElement('span');
    el.type = 'button'; el.title = `${l.name}｜${l.status}`; el.setAttribute('aria-label', el.title);
    tx.textContent = l.name;
    el.append(tx);
    el.onclick = () => focus(l.id);
    const op = document.createElement('option');
    op.value = l.id; op.textContent = `${l.temple ? '◆ ' : ''}${l.name}`;
    groups[l.zone].append(op);
    items.push({ kind: 'lm', id: l.id, l, el, tx, dot, ld, base: `lb${cls}`, rot: l.temple ? ' rotate(45deg)' : '', v: new THREE.Vector3(l.x, l.y + PIN, -l.n), rank: far >= 0 ? far : tier * 30 + l.pri, tier, short: SHORT[l.id] || null, wf: 0, ws: 0, w: 0, h: 24, sx: 0, sy: 0, vis: false, box: null, dbox: null, lead: null });
  }
  jump.onchange = () => { if (jump.value) focus(jump.value, true); else closeCard(); };
  items.sort((a, b) => a.rank - b.rank);
  const measure = () => {
    for (const it of items) { const d = it.el.style.display; it.el.style.display = ''; if (it.kind === 'zone') { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; } else {
      const cur = it.tx.textContent; // 全名與短名各量一次寬度，量完還原目前顯示的字
      it.tx.textContent = it.l.name; it.wf = it.tx.offsetWidth;
      if (it.short) { it.tx.textContent = it.short; it.ws = it.tx.offsetWidth; }
      it.tx.textContent = cur; it.w = cur === it.l.name ? it.wf : it.ws;
    } it.el.style.display = d; }
  };
  function readUi() { // 標籤要避開的 UI 邊界（QA 面板是檢查用浮層，不列入）
    uiDirty = false;
    cardH = $('card').hidden ? 0 : $('card').offsetHeight;
    uiBoxes = ['title', 'jump', 'panel', 'tools', 'north', 'foot', 'card', 'm8-enter'].map((id) => $(id)).filter((e) => e && !e.hidden)
      .map((e) => { const r = e.getBoundingClientRect(); return [r.left - 4, r.top - 4, r.right + 4, r.bottom + 4]; }).filter((b) => b[2] - b[0] > 8);
  }

  // ---- 光：共用天空主光（凍結於 6/21 正午）或製圖斜光；場景靜態，陰影圖只在換光時重畫
  const sun = new THREE.DirectionalLight(0xffffff, 2.8), hemi = new THREE.HemisphereLight(0xcfe2ff, 0x8a7a62, 0.9);
  const light = { source: '備援固定光（共用天空未啟用）', az: 165, el: 62, mode: 'shared', note: '', date: '0621' };
  let skyRef = null; // 共用天空（M8 實景會把它畫出來；鳥瞰只取主光）
  setLoading('載入共用天空主光…'); await nextPaint();
  try {
    if (q.get('sky') === '0') throw new Error('網址指定 sky=0');
    if (!(await loadStarData())) throw new Error('共用天空星表 bsc5.bin 載入失敗');
    const errs = validatePreset(PRESET);
    if (errs.length) throw new Error(`測試天幕驗證失敗：${errs.join('; ')}`);
    const skyScene = new THREE.Scene(), fog = new THREE.FogExp2(0xb4c4d2, 0.00016);
    const sky = new AincradSky({ renderer, scene: skyScene, camera, preset: PRESET }), clock = new AincradClock();
    clock.setMs(jstToMs(2026, 6, 21, 12)); clock.setSpeed(0);
    sky.setPreset(PRESET);
    sky.update(clock.tick(0), 0);
    sky.applyLighting({ sun, hemi, fog, distance: 6000 });
    const d = sky.describe();
    if (!(Number.isFinite(d.sunEl) && Number.isFinite(d.sunAz) && d.sunEl > 1)) throw new Error('共用天空未回傳有效的太陽位置');
    Object.assign(light, { source: '共用天空 v0.2（6/21 日本時間正午，凍結）', az: d.sunAz, el: d.sunEl });
    skyRef = { sky, clock, scene: skyScene, fog };
  } catch (e) {
    console.warn('[M3] 共用天空主光未啟用，改用備援固定光', e);
    light.note = String(e && e.message ? e.message : e);
    sun.color.set(0xfff4e2); sun.intensity = 2.8; hemi.color.set(0xcfe2ff); hemi.groundColor.set(0x8a7a62); hemi.intensity = 0.9;
  }
  const capLight = () => { // 鳥瞰限幅：太陽方向與顏色不動，只壓強度，避免整片地表過曝成淡色
    const cap = [];
    if (sun.intensity > 2.6) { cap.push(`主光 ${sun.intensity.toFixed(2)}→2.6`); sun.intensity = 2.6; }
    if (hemi.intensity > 1) { cap.push(`環境光 ${hemi.intensity.toFixed(2)}→1.0`); hemi.intensity = 1; }
    return cap;
  };
  { const cap = capLight(); if (cap.length) light.note += `${light.note ? '｜' : ''}鳥瞰限幅（防過曝）：${cap.join('、')}；曝光 ${renderer.toneMappingExposure}`; }
  renderer.setRenderTarget(null);
  sun.castShadow = true;
  const shadowSize = mobile ? 2048 : Math.min(4096, renderer.capabilities.maxTextureSize);
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  Object.assign(sun.shadow.camera, { left: -3700, right: 3700, top: 3700, bottom: -3700, near: 800, far: 14500 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 3;
  sun.shadow.autoUpdate = false;
  scene.add(sun, sun.target, hemi);
  let shadowDirty = true, dirty = true;
  function setLight(mode) {
    light.mode = mode;
    const az = (mode === 'relief' ? 305 : light.az) * D2R, el = (mode === 'relief' ? 34 : light.el) * D2R; // 方位自北順時針；three：+X 東、−Z 北
    sun.target.position.set(0, 100, 0);
    sun.position.set(Math.cos(el) * Math.sin(az) * 7500, 100 + Math.sin(el) * 7500, -Math.cos(el) * Math.cos(az) * 7500);
    sun.target.updateMatrixWorld();
    $('light-shared').setAttribute('aria-pressed', String(mode !== 'relief'));
    $('light-relief').setAttribute('aria-pressed', String(mode === 'relief'));
    shadowDirty = true; dirty = true;
  }
  $('light-shared').onclick = () => setLight('shared');
  $('light-relief').onclick = () => setLight('relief');
  setLight(q.get('light') === 'relief' ? 'relief' : 'shared');
  // 夏冬對照（M7／M8 核對橋影用；預設 6/21 不變）：'0621'｜'1216'，回傳共用天空的太陽方位與仰角
  function setDate(key) {
    if (!skyRef) return null;
    const md = key === '1216' ? [12, 16] : [6, 21];
    skyRef.clock.setMs(jstToMs(2026, md[0], md[1], 12)); skyRef.clock.setSpeed(0);
    skyRef.sky.setPreset(PRESET);
    skyRef.sky.update(skyRef.clock.tick(0), 0);
    skyRef.sky.applyLighting({ sun, hemi, fog: skyRef.fog, distance: 6000 });
    capLight();
    renderer.setRenderTarget(null);
    const d = skyRef.sky.describe();
    if (Number.isFinite(d.sunEl) && Number.isFinite(d.sunAz) && d.sunEl > 1) Object.assign(light, { az: d.sunAz, el: d.sunEl, date: key === '1216' ? '1216' : '0621' });
    setLight(light.mode);
    return { az: light.az, el: light.el, date: light.date };
  }

  // ---- 圖層
  const layers = {};
  const applyLayer = (id) => { for (const o of layerObjs[id] || []) o.visible = layers[id]; dirty = true; };
  for (const [id, name, color] of LAYERS) {
    layers[id] = true;
    const lab = document.createElement('label'), cb = document.createElement('input'), sw = document.createElement('span');
    lab.className = 'layer'; cb.type = 'checkbox'; cb.checked = true; cb.dataset.layer = id;
    sw.className = color === 'zone' ? 'sw zone' : color ? `sw${['loop', 'spur', 'river'].includes(id) ? ' dash' : ''}` : 'sw dot';
    if (color && color !== 'zone') sw.style.borderColor = color;
    if (id === 'trees') { sw.style.borderColor = '#3f8a57'; sw.style.background = '#2f6f47'; }
    cb.onchange = () => { layers[id] = cb.checked; applyLayer(id); };
    lab.append(cb, sw, name);
    $('layer-list').append(lab);
  }
  const panel = $('panel');
  function setCollapsed(c) { panel.classList.toggle('collapsed', c); $('panel-toggle').setAttribute('aria-expanded', String(!c)); $('panel-toggle').textContent = c ? '展開' : '收合'; uiDirty = true; dirty = true; }
  $('panel-toggle').onclick = () => setCollapsed(!panel.classList.contains('collapsed'));
  setCollapsed(innerWidth < 720 || mobile || QA);

  // ---- 鏡頭：目標點 (tx, tn)、視距 dist、朝向 az（0＝朝北看，北在畫面上方）、俯角 tilt（90＝正俯視）
  const view = { tx: 0, tn: 0, dist: 12000, az: 0, tilt: 42 };
  let ty = 60, anim = null, viewName = q.get('view') === 'top' ? 'top' : 'atlas', maxDist = 40000;
  const probe = new THREE.PerspectiveCamera(VFOV, 1, 10, 2e5), tmp = new THREE.Vector3();
  const FITP = [];
  for (let i = 0; i < 48; i++) { const a = (i / 48) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a); FITP.push(new THREE.Vector3(cx * R, -320, cz * R), new THREE.Vector3(cx * R, 160, cz * R), new THREE.Vector3(cx * R * 0.8, 820, cz * R * 0.8)); }
  const placeCam = (cam, v, y0) => {
    const a = v.az * D2R, t = v.tilt * D2R, ch = Math.cos(t) * v.dist;
    cam.up.set(Math.sin(a), 0, -Math.cos(a));
    cam.position.set(v.tx - Math.sin(a) * ch, y0 + Math.sin(t) * v.dist, -(v.tn - Math.cos(a) * ch));
  };
  // 能把整個圓盤（含岩緣與山峰）收進畫面的最小視距
  // 視覺中心偏移（px，右／下為正）：桌機右移，讓圓盤落在左側面板與右側工具列之間；手機上移避開下方橫列與資料卡
  const narrow = () => innerWidth < 720 || (mobile && innerHeight > innerWidth); // 直放的平板也用窄版
  const off = [0, 0];
  const uiShift = (withCard) => (narrow() ? [0, withCard && cardH ? Math.max(-innerHeight * 0.25, (118 - cardH) / 2) : -24] : [85, 0]);
  function fitDist(az, tilt) {
    const w = innerWidth, h = innerHeight, nr = narrow(), s = uiShift(false);
    const L = nr ? w * 0.015 : 244, Rt = nr ? w * 0.015 : 74, Tp = h * (nr ? 0.07 : 0.05), B = nr ? Math.min(190, h * 0.25) : h * 0.05; // 可用範圍：扣掉面板、工具列與下方橫列
    probe.aspect = w / h; probe.setViewOffset(w, h, -s[0], -s[1], w, h);
    const ok = (d) => {
      placeCam(probe, { tx: 0, tn: 0, az, tilt, dist: d }, 60);
      probe.lookAt(0, 60, 0); probe.updateMatrixWorld();
      for (const p of FITP) {
        tmp.copy(p).project(probe);
        const sx = (tmp.x + 1) * 0.5 * w, sy = (1 - tmp.y) * 0.5 * h;
        if (tmp.z > 1 || sx < L || sx > w - Rt || sy < Tp || sy > h - B) return false;
      }
      return true;
    };
    let lo = 3000, hi = 120000;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
    return hi;
  }
  function applyCamera() {
    view.tilt = clamp(view.tilt, 14, 90); view.dist = clamp(view.dist, 320, maxDist);
    const rr = Math.hypot(view.tx, view.tn);
    if (rr > R) { view.tx *= R / rr; view.tn *= R / rr; }
    ty = lerp(clamp(T.gridY(view.tx, view.tn), 0, 600), 60, ss((view.dist - 2500) / 4000));
    placeCam(camera, view, ty);
    const cx = camera.position.x, cn = -camera.position.z;
    if (cx * cx + cn * cn < R * R) { const g = T.gridY(cx, cn) + 45; if (camera.position.y < g) camera.position.y = g; } // 不鑽進山裡
    camera.near = clamp(view.dist * 0.02, 4, 300); camera.far = view.dist + 14000;
    const s = uiShift(!!selected);
    off[0] = anim ? lerp(off[0], s[0], 0.2) : s[0]; off[1] = anim ? lerp(off[1], s[1], 0.2) : s[1];
    camera.setViewOffset(innerWidth, innerHeight, -off[0], -off[1], innerWidth, innerHeight); // 內含 aspect 與投影矩陣更新；標籤與點選都走同一個矩陣
    camera.lookAt(view.tx, ty, -view.tn);
    camera.updateMatrixWorld();
  }
  const preset = (name) => { const p = VIEWS[name] || VIEWS.atlas; return { tx: 0, tn: 0, az: p.az, tilt: p.tilt, dist: fitDist(p.az, p.tilt) }; };
  function flyTo(to, ms = 850) {
    const from = { ...view }, t = { ...view, ...to };
    t.az = from.az + ((((t.az - from.az) % 360) + 540) % 360) - 180;
    anim = { t0: performance.now(), ms, from, to: t };
    dirty = true;
  }
  function setView(to, instant) {
    if (instant) { anim = null; Object.assign(view, to); view.az = ((view.az % 360) + 360) % 360; dirty = true; } else flyTo(to);
  }
  function resetView(name = viewName, instant = false, keepUrl = false) {
    viewName = name === 'top' ? 'top' : 'atlas';
    setView(preset(viewName), instant);
    $('t-top').textContent = viewName === 'top' ? '斜視' : '俯視';
    if (keepUrl) return; // 網址要直接進實景時，不先把 ?view=walk｜fly 蓋成 atlas（instant，無卡片可關）
    const p = new URLSearchParams(location.search);
    p.set('view', viewName); p.delete('focus');
    history.replaceState(null, '', `?${p}`);
    if (!instant) closeCard();
  }

  // ---- 地標資料卡
  const card = $('card');
  const fmt = (v, d = 0) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
  const fmtY = (v) => `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(0)} m`;
  const urlSet = (k, v) => { const p = new URLSearchParams(location.search); if (v == null) p.delete(k); else p.set(k, v); history.replaceState(null, '', `?${p}`); };
  function closeCard() { selected = null; card.hidden = true; document.body.classList.remove('has-card'); jump.value = ''; urlSet('focus', null); uiDirty = true; dirty = true; }
  // 聚焦鏡頭：地面／水面類沿視線檢查鳥瞰地表，被山擋住就逐步加大俯角；從俯視切入則維持俯視
  function sees(l, v) {
    placeCam(probe, v, lerp(clamp(T.gridY(v.tx, v.tn), 0, 600), 60, ss((v.dist - 2500) / 4000)));
    const c = probe.position;
    for (let i = 4; i <= 120; i++) {
      const t = i / 120, x = lerp(l.x, c.x, t), n = lerp(l.n, -c.z, t);
      if (x * x + n * n < R * R && lerp(l.y + 8, c.y, t) < T.gridY(x, n) + 1) return false;
    }
    return true;
  }
  function focusView(l) {
    const f = FOCUS[l.id] || {}, dist = f.dist || l.zoom || 1500, az = anim ? anim.to.az : view.az;
    let tilt = viewName === 'top' || (!anim && view.tilt > 86) ? 90 : f.tilt || 56;
    if (l.kind !== 'deck') while (tilt < 88 && !sees(l, { tx: l.x, tn: l.n, dist, az, tilt })) tilt += 8;
    return { tx: l.x, tn: l.n, dist, az, tilt: Math.min(tilt, 90) };
  }
  function focus(id, force) {
    const l = M3.LANDMARKS.find((o) => o.id === id);
    if (!l) return false;
    if (selected === id && !force) { resetView(viewName); return true; } // 再點一次同一個地標：回全圖
    const to = focusView(l);
    selected = id; jump.value = id; urlSet('focus', id);
    card.textContent = '';
    const h = document.createElement('h3'), st = document.createElement('div'), dl = document.createElement('dl'), row = document.createElement('div');
    h.textContent = l.name; st.className = 'st'; st.textContent = l.status + (l.outside ? '・圓盤外（越界例外）' : '');
    const add = (k, v) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; dl.append(dt, dd); };
    add('分區', M3.ZONE_NAME[l.zone]);
    add('座標', `x ${fmt(l.x)}　n ${fmt(l.n)}（three：${fmt(l.x)}, ${fmt(l.y)}, ${fmt(-l.n)}）`);
    add('基準高度', `${fmtY(l.y)}${l.kind === 'water' ? '（水面）' : l.kind === 'deck' ? '（結構樓板）' : ''}`);
    add('鳥瞰地表', `${fmtY(T.gridY(l.x, l.n))}（解析地形 ${fmtY(l.ground)}）`);
    add('來源', l.src);
    card.append(h, st, dl);
    if (l.note) { const p = document.createElement('p'); p.textContent = l.note; card.append(p); }
    row.className = 'row';
    const b1 = document.createElement('button'), b2 = document.createElement('button');
    b1.type = b2.type = 'button'; b1.className = 'primary'; b1.textContent = '回全圖'; b2.textContent = '關閉';
    b1.onclick = () => resetView(viewName); b2.onclick = closeCard;
    row.append(b1, b2); card.append(row);
    card.hidden = false; document.body.classList.add('has-card'); uiDirty = true;
    flyTo(to);
    return true;
  }

  // ---- 標籤避讓：先把所有可見圓點與 UI 邊界列為障礙，再依優先序（選取 → 遠景主要地名 → 分區名 → 細節）貪婪放字。
  // 候選位置 [錨點x, 錨點y, dx, dy]：前 8 個貼著圓點，其後是拉開 30／52／78 px 的引線位置（只給主要地名與選取中的地標）；都放不下就只留圓點。
  const CAND = [[0, 0.5, 9, 0], [1, 0.5, -9, 0], [0.5, 1, 0, -9], [0.5, 0, 0, 9], [0, 1, 5, -7], [0, 0, 5, 7], [1, 1, -5, -7], [1, 0, -5, 7]];
  for (const d of [30, 52, 78]) CAND.push([0, 1, d * 0.6, -d], [0, 0, d * 0.6, d], [1, 1, -d * 0.6, -d], [1, 0, -d * 0.6, d], [0.5, 1, 0, -d - 6], [0.5, 0, 0, d + 6]);
  // 窄版專用長引線（桌機不用）：把主要地名拉到圓盤上方／下方的留白，引線每 16 px 取一點檢查
  const NBASE = CAND.length;
  for (const d of [112, 150, 192]) CAND.push([0.5, 1, 0, -d], [0, 1, d * 0.3, -d], [1, 1, -d * 0.3, -d], [0.5, 0, 0, d], [0, 0, d * 0.3, d], [1, 0, -d * 0.3, d]);
  // 窄版最後手段：長引線全被封住時，在圓點左右近距離（14–32 px）沿垂直每 2 px 找空位，仍走避碰與引線檢查
  for (const dy of [-7, -5, -9, -3, -11, -13, -15, -1, -17, -19, -21, -23]) for (const dx of [20, 22, 14, 26, 32]) CAND.push([0, 0, dx, dy], [1, 0, -dx, dy]);
  const ZCAND = [[0, 0], [0, -24], [0, 24], [0, -48], [0, 48], [-80, 0], [80, 0], [-80, -28], [80, 28], [80, -28], [-80, 28], [0, -76], [0, 76]];
  const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const show = (e, on) => { const d = on ? '' : 'none'; if (e.style.display !== d) e.style.display = d; };
  const px = (x, y) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  let fitRef = 12000;
  function updateLabels() {
    const w = innerWidth, h = innerHeight, far = view.dist / fitRef, obst = [];
    if (uiDirty) readUi();
    if (!items[0].w) measure();
    const free = (b, own) => b[0] >= 2 && b[1] >= 2 && b[2] <= w - 2 && b[3] <= h - 2 && !uiBoxes.some((u) => hit(u, b)) && !obst.some((o) => o !== own && hit(o, b));
    for (const it of items) {
      const on = it.kind === 'zone' ? layers.zones : layers.names && (it.tier === 0 || it.id === selected || far < (it.tier === 1 ? 0.62 : 0.38));
      let vis = false;
      it.box = null;
      if (on) {
        tmp.copy(it.v).project(camera);
        it.sx = (tmp.x + 1) * 0.5 * w; it.sy = (1 - tmp.y) * 0.5 * h;
        vis = tmp.z < 1 && tmp.z > -1 && it.sx > -10 && it.sy > -10 && it.sx < w + 10 && it.sy < h + 10;
      }
      if (vis && it.kind === 'lm') {
        it.lead = null;
        it.dbox = [it.sx - 12, it.sy - 12, it.sx + 12, it.sy + 12];
        if (it.id !== selected && uiBoxes.some((u) => hit(u, it.dbox))) vis = false; // 落在控制項底下的點不畫（仍可由地標選單選取）
        else obst.push(it.dbox);
      }
      it.vis = vis;
      if (!vis) { show(it.el, false); if (it.dot) { show(it.dot, false); show(it.ld, false); } }
    }
    const sel = selected ? items.find((o) => o.kind === 'lm' && o.id === selected) : null;
    for (const it of sel ? [sel, ...items.filter((o) => o !== sel)] : items) {
      if (!it.vis) continue;
      const sx = it.sx, sy = it.sy;
      if (it.kind === 'zone') {
        for (const [dx, dy] of ZCAND) {
          const x0 = sx - it.w / 2 + dx, y0 = sy - it.h / 2 + dy, b = [x0 - 4, y0 - 3, x0 + it.w + 4, y0 + it.h + 3];
          if (free(b)) { it.box = b; break; }
        }
        show(it.el, !!it.box);
        if (it.box) {
          obst.push(it.box);
          it.el.style.transform = px(it.box[0] + 4, it.box[1] + 3);
          const cls = far < 0.55 ? 'zl dim' : 'zl';
          if (it.el.className !== cls) it.el.className = cls;
        }
        continue;
      }
      // 窄版：主要地名與選取中的地標可用長引線（巨橋排最後且不用，免得搶別人的留白）；全名都放不下才試短名
      const nr = narrow(), nc = it.tier === 0 || it === sel ? (nr && it.id !== 'bifrost' ? CAND.length : NBASE) : 8;
      let text = it.l.name;
      it.w = it.wf;
      for (const [nm, wd] of nr && it.short && nc > 8 ? [[it.l.name, it.wf], [it.short, it.ws]] : [[it.l.name, it.wf]]) {
        for (let i = 0; i < nc && !it.box; i++) {
          const c = CAND[i], x0 = sx + c[2] - c[0] * wd, y0 = sy + c[3] - c[1] * 24, b = [x0 - 2, y0 - 1, x0 + wd + 2, y0 + 25];
          if (!free(b, it.dbox)) continue;
          if (i >= 8) { // 引線中段也不可壓到別的字或點
            const ex = clamp(sx, x0, x0 + wd), ey = clamp(sy, y0, y0 + 24), k = Math.ceil(Math.hypot(ex - sx, ey - sy) / 16);
            const ts = i < NBASE ? [0.35, 0.65] : Array.from({ length: k }, (_, j) => (j + 1) / (k + 1));
            const mid = ts.map((t) => { const mx = lerp(sx, ex, t), my = lerp(sy, ey, t); return [mx - 2, my - 2, mx + 2, my + 2]; });
            if (!mid.every((m) => free(m, it.dbox))) continue;
            obst.push(...mid);
            it.lead = [ex, ey];
          }
          it.box = b;
        }
        if (it.box) { text = nm; it.w = wd; break; }
      }
      if (it.tx.textContent !== text) it.tx.textContent = text;
      if (it.box) obst.push(it.box);
      const cls = `${it.base}${it.box ? '' : ' no'}${it === sel ? ' sel' : ''}`;
      if (it.el.className !== cls) it.el.className = cls;
      show(it.el, true); show(it.dot, true); show(it.ld, !!it.lead);
      it.el.style.transform = it.box ? px(it.box[0] + 2, it.box[1] + 1) : px(sx - 12, sy - 12);
      it.dot.style.transform = px(sx, sy) + it.rot;
      if (it.lead) {
        const dx = it.lead[0] - sx, dy = it.lead[1] - sy, len = Math.hypot(dx, dy) || 1;
        it.ld.style.width = `${Math.max(0, len - 7).toFixed(1)}px`;
        it.ld.style.transform = `${px(sx + (dx / len) * 7, sy + (dy / len) * 7)} rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`;
      }
    }
  }

  // ---- 操作：拖曳平移；右鍵／Shift 拖曳旋轉與俯仰；滾輪縮放；觸控單指平移、雙指縮放＋旋轉
  const ptrs = new Map();
  let gesture = null, moved = 0, downAt = 0;
  const mpp = () => (2 * view.dist * Math.tan((VFOV * D2R) / 2)) / innerHeight; // 畫面中心每像素公尺
  function pan(dx, dy) {
    const a = view.az * D2R, k = mpp(), f = (dy * k) / Math.max(0.3, Math.sin(view.tilt * D2R));
    view.tx += -Math.cos(a) * dx * k + Math.sin(a) * f;
    view.tn += Math.sin(a) * dx * k + Math.cos(a) * f;
    dirty = true;
  }
  const pinch = () => { const [a, b] = [...ptrs.values()]; return { d: Math.hypot(b.x - a.x, b.y - a.y) || 1, ang: Math.atan2(b.y - a.y, b.x - a.x), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }; };
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  let explore = null, exploreLoading = null; // M8 實景（飛行／步行）；啟用時鳥瞰的輸入與重畫全部讓出
  const exploring = () => !!(explore && explore.active);
  canvas.addEventListener('pointerdown', (e) => {
    if (exploring()) return;
    canvas.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    anim = null;
    if (ptrs.size === 1) { moved = 0; downAt = performance.now(); gesture = { rotate: e.button === 2 || e.shiftKey || e.ctrlKey || e.altKey }; } else if (ptrs.size === 2) { gesture = pinch(); moved = 99; }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (exploring()) return;
    const p = ptrs.get(e.pointerId);
    if (!p) { hover.x = e.clientX; hover.y = e.clientY; hover.dirty = true; return; }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      if (gesture && gesture.rotate) { view.az += dx * 0.25; view.tilt += dy * 0.2; dirty = true; } else pan(dx, dy);
    } else if (ptrs.size === 2) {
      const g = pinch();
      if (gesture && gesture.d) {
        view.dist *= gesture.d / g.d;
        view.az -= Math.atan2(Math.sin(g.ang - gesture.ang), Math.cos(g.ang - gesture.ang)) * R2D;
        pan(g.mx - gesture.mx, g.my - gesture.my);
      }
      gesture = g; dirty = true;
    }
  });
  const endPtr = (e) => {
    if (!ptrs.delete(e.pointerId)) return;
    if (ptrs.size === 1) gesture = { rotate: false };
    if (ptrs.size === 0) {
      gesture = null;
      view.az = ((view.az % 360) + 360) % 360;
      if (e.type === 'pointerup' && moved < 7 && performance.now() - downAt < 500) clickAt(e.clientX, e.clientY);
    }
  };
  canvas.addEventListener('pointerup', endPtr);
  canvas.addEventListener('pointercancel', endPtr);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (exploring()) return;
    anim = null;
    view.dist *= Math.exp(clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -400, 400) * 0.0011);
    dirty = true;
  }, { passive: false });
  function clickAt(x, y) { // 點到地標圓點附近即聚焦
    let best = null, bd = 26;
    if (layers.names) for (const it of items) { if (it.kind !== 'lm' || !it.vis) continue; const d = Math.hypot(it.sx - x, it.sy - y); if (d < bd) { bd = d; best = it; } }
    if (best) focus(best.id);
  }
  $('t-full').onclick = () => resetView(viewName);
  $('t-top').onclick = () => resetView(viewName === 'top' ? 'atlas' : 'top');
  $('t-rl').onclick = () => flyTo({ az: view.az - 45 }, 450);
  $('t-rr').onclick = () => flyTo({ az: view.az + 45 }, 450);
  $('t-in').onclick = () => flyTo({ dist: view.dist * 0.62 }, 350);
  $('t-out').onclick = () => flyTo({ dist: view.dist * 1.6 }, 350);
  $('north').onclick = () => flyTo({ az: 0 }, 500);
  addEventListener('keydown', (e) => {
    if (exploring() || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const step = 70;
    if (e.code === 'ArrowLeft') pan(step, 0); else if (e.code === 'ArrowRight') pan(-step, 0); else if (e.code === 'ArrowUp') pan(0, step); else if (e.code === 'ArrowDown') pan(0, -step);
    else if (e.code === 'KeyQ') $('t-rl').click(); else if (e.code === 'KeyE') $('t-rr').click();
    else if (e.code === 'KeyR') flyTo({ tilt: view.tilt + 12 }, 300); else if (e.code === 'KeyF') flyTo({ tilt: view.tilt - 12 }, 300);
    else if (e.code === 'Equal' || e.code === 'NumpadAdd') $('t-in').click(); else if (e.code === 'Minus' || e.code === 'NumpadSubtract') $('t-out').click();
    else if (e.code === 'Digit0' || e.code === 'Home') resetView(viewName); else if (e.code === 'KeyT') $('t-top').click();
    else if (e.code === 'KeyN') $('north').click(); else if (e.code === 'KeyH') $('panel-toggle').click(); else if (e.code === 'Escape') closeCard();
    else return;
    if (e.code.startsWith('Arrow')) { anim = null; e.preventDefault(); }
  });
  addEventListener('resize', () => {
    renderer.setPixelRatio(ratio());
    renderer.setSize(innerWidth, innerHeight, false);
    for (const m of fatMats) m.resolution.set(innerWidth, innerHeight);
    fitRef = fitDist(0, 42); maxDist = fitDist(0, 90) * 1.5;
    uiDirty = true; dirty = true;
  });

  // ---- 游標下的地表（沿視線步進網格地表，不做三角形求交）
  const hover = { x: -1, y: -1, dirty: false, text: '' }, ray = new THREE.Vector3();
  function pickGround(px, py) {
    ray.set((px / innerWidth) * 2 - 1, -(py / innerHeight) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
    const o = camera.position, step = Math.max(15, view.dist / 220);
    let prev = 0;
    for (let t = camera.near; t < camera.far; t += step) {
      const x = o.x + ray.x * t, y = o.y + ray.y * t, n = -(o.z + ray.z * t);
      if (y < -60) break;
      if (x * x + n * n < R * R && y < T.gridY(x, n)) {
        let a = prev, b = t;
        for (let i = 0; i < 8; i++) { const m = (a + b) / 2, mx = o.x + ray.x * m, mn = -(o.z + ray.z * m); if (o.y + ray.y * m < T.gridY(mx, mn)) b = m; else a = m; }
        const gx = o.x + ray.x * b, gn = -(o.z + ray.z * b);
        return [gx, gn, T.gridY(gx, gn)];
      }
      prev = t;
    }
    return null;
  }

  // ---- 單一 render loop：畫面有變才重畫（QA 取樣時連續畫）
  let loopStarts = 0, lastTs = null, continuous = false, sampler = null, uiTs = 0, frameNo = 0;
  const live = { calls: 0, tris: 0, iv: [] }, peak = { calls: 0, tris: 0 }, first = { calls: 0, tris: 0, view: '' }; // first＝開頁第一幀（含陰影圖），即 HUD 剛開圖的數字
  const stats = (arr) => {
    const s = [...arr].sort((a, b) => a - b), k = s.length;
    return k ? { median: s[k >> 1], p95: s[Math.max(0, Math.ceil(0.95 * k) - 1)], max: s[k - 1], fps: 1000 / (s.reduce((a, b) => a + b, 0) / k) } : null;
  };
  const NICE = [20, 50, 100, 200, 500, 1000, 2000, 5000];
  function drawFrame() {
    applyCamera();
    if (shadowDirty) { sun.shadow.needsUpdate = true; shadowDirty = false; }
    renderer.info.reset(); // 手動重設：統計含陰影 pass 的整幀
    renderer.render(scene, camera);
    live.calls = renderer.info.render.calls; live.tris = renderer.info.render.triangles;
    peak.calls = Math.max(peak.calls, live.calls); peak.tris = Math.max(peak.tris, live.tris);
    if (!frameNo) Object.assign(first, { calls: live.calls, tris: live.tris, view: viewName });
    frameNo++;
    updateLabels();
    $('north-needle').setAttribute('transform', `rotate(${(-view.az).toFixed(1)} 26 26)`);
    const k = mpp();
    let len = NICE[0];
    for (const v of NICE) if (v / k <= 150) len = v;
    $('scale-bar').style.width = `${(len / k).toFixed(0)}px`;
    $('scale-text').textContent = `${len >= 1000 ? `${len / 1000} km` : `${len} m`}（畫面中心）`;
  }
  function frame(ts) {
    if (phone) phone.frame(ts);
    if (exploring()) { explore.frame(ts); return; } // 同一個 render loop：實景時改由 m8-explore 畫這一幀
    const iv = lastTs === null ? null : ts - lastTs;
    if (anim) {
      const t = clamp((performance.now() - anim.t0) / anim.ms, 0, 1), e = ss(t), a = anim.from, b = anim.to;
      view.tx = lerp(a.tx, b.tx, e); view.tn = lerp(a.tn, b.tn, e); view.az = lerp(a.az, b.az, e); view.tilt = lerp(a.tilt, b.tilt, e);
      view.dist = Math.exp(lerp(Math.log(a.dist), Math.log(Math.max(1, b.dist)), e));
      if (t >= 1) { anim = null; view.az = ((view.az % 360) + 360) % 360; }
      dirty = true;
    }
    if (!dirty && !continuous) { lastTs = null; if (hover.dirty) updateHud(ts, true); return; }
    lastTs = ts; dirty = false;
    drawFrame();
    if (iv !== null) { live.iv.push(iv); if (live.iv.length > 90) live.iv.shift(); }
    if (sampler && iv !== null) {
      const s = sampler;
      if (s.warm > 0) s.warm--;
      else { s.iv.push(iv); s.calls = Math.max(s.calls, live.calls); s.tris = Math.max(s.tris, live.tris); if (s.iv.length >= s.n) { sampler = null; continuous = false; s.res({ ...stats(s.iv), calls: s.calls, tris: s.tris }); } }
    }
    updateHud(ts, false);
  }
  function updateHud(ts, hoverOnly) {
    if (ts - uiTs < 140 && !hoverOnly) return;
    if (hoverOnly && ts - uiTs < 60) return;
    uiTs = ts;
    if (hover.dirty && hover.x >= 0) {
      hover.dirty = false;
      const g = pickGround(hover.x, hover.y);
      hover.text = g ? `游標　x ${fmt(g[0])}　n ${fmt(g[1])}　地表 ${fmtY(g[2])}　${M3.ZONE_NAME[M3.zoneOf(g[0], g[1])]}` : '游標　圓盤外';
    }
    const c = camera.position, over = live.calls >= BUDGET.calls || live.tris >= BUDGET.tris;
    $('readout').textContent = `相機　x ${fmt(c.x)}　n ${fmt(-c.z)}　高 ${fmtY(c.y)}　視距 ${fmt(view.dist)} m　朝向 ${fmt(view.az)}°　俯角 ${fmt(view.tilt)}°\n`
      + `中心　x ${fmt(view.tx)}　n ${fmt(view.tn)}　地表 ${fmtY(T.gridY(view.tx, view.tn))}｜calls ${live.calls}　${(live.tris / 1e6).toFixed(2)} M 面${over ? ' ⚠超預算' : ''}\n${hover.text}`;
    const fw = $('foot').offsetWidth;
    if (fw !== footW) { footW = fw; uiDirty = true; dirty = true; } // 讀數列變寬時重新避讓一次
  }

  // ---- 初始鏡頭
  fitRef = fitDist(0, 42); maxDist = fitDist(0, 90) * 1.5;
  resetView(viewName, true, !q.has('qa') && /^(walk|fly)$/.test(q.get('view') || ''));
  setLoading('編譯著色器…'); await nextPaint();
  applyCamera();
  renderer.compile(scene, camera);
  $('loading').remove();
  const buildMs = performance.now() - tBuild;
  renderer.setAnimationLoop(frame); loopStarts++;
  document.addEventListener('visibilitychange', () => { lastTs = null; dirty = true; });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); dirty = true; });

  const api = {
    THREE, W1, W2, M3, scene, world, camera, renderer, view, VIEWS, BUDGET, FITP, terrain: T, light, layers, routeLen, peak, buildMs, mobile, phone,
    buildStats: { ...S.stat, terrain: T.tris, terrainVerts: T.verts, trees: trees.count, grid: T.N, cell: T.cell, wideLines: !!Fat, shadowSize },
    riverPts: S.riverPts,
    setView, resetView, fitDist, focus, closeCard, setLight, preset,
    loopStarts: () => loopStarts,
    renderNow: () => { dirty = false; drawFrame(); return { calls: live.calls, tris: live.tris }; },
    sample: (n, warm = 8) => new Promise((res) => { sampler = { n, warm, iv: [], calls: 0, tris: 0, res }; continuous = true; }),
    // box＝文字框（含 2 px 留白）；dot＝圓點外接框；btn＝按鈕實際大小；ui＝避讓的控制項邊界
    labelState: () => ({ ui: uiBoxes, far: view.dist / fitRef, items: items.map((it) => {
      const lm = it.vis && it.kind === 'lm', r = lm && it.l.temple ? 9 : 6;
      return { id: it.id, kind: it.kind, tier: it.tier, vis: it.vis, box: it.vis ? it.box : null, lead: !!(lm && it.lead), dot: lm ? [it.sx - r, it.sy - r, it.sx + r, it.sy + r] : null, btn: lm ? [it.el.offsetWidth, it.el.offsetHeight] : null, sx: it.sx, sy: it.sy, w: it.w, h: it.h };
    }) }),
    FAR, firstFrame: first, setPanel: setCollapsed, uiShift,
    focusView: (id) => { const l = M3.LANDMARKS.find((o) => o.id === id); return l ? focusView(l) : null; },
    markerPos: (id) => { const it = items.find((o) => o.id === id && o.kind === 'lm'); return it ? it.v.toArray() : null; },
    pin: PIN,
    // ---- M8 實景用（鳥瞰行為不變）
    M8, sun, hemi, skyRef, layerObjs, structures: S, trees, canvas, VFOV, builder, local, colorAt, setDate, query: q,
    // ---- M10／M11：洞腹遮罩開關（實景開、鳥瞰關）、近景地表片共用同一遮罩、離開實景時重畫陰影圖
    M10: M10P, M11, M21, M24, M22, stone30: STONE30, pave33: PAVE33, // pave33：Promise → { m＝m33-stone.js、s＝鋪面陣列、s30＝M30 石紋 }，失敗時得到 null
    outFail: (e) => { const why = String(e && e.message ? e.message : e); window.__m22 = { state: 'fail', error: why }; console.warn('[M22] 城外規劃建置失敗，退回原樣', e); try { sessionStorage.setItem('m22-fail', why); } catch { /* 無法存取時只少了原因 */ } const p = explore && explore.urlParams ? explore.urlParams() : new URLSearchParams(q); p.set('out', 0); location.replace(`?${p}`); }, // 帶 out=0 重載
    // M24 建置中途失敗：帶 plan=0 重載回舊配置（原因存 sessionStorage，重載後寫進 window.__m24）
    // M26 平原重排開著時先只退平原（plain=0），仍失敗才由下一次載入退回 plan=0
    planFail: (e) => { const why = String(e && e.message ? e.message : e); if (M10P.PLAN && M10P.PLAN.plain) { window.__m26 = { state: 'fail', error: why }; console.warn('[M26] 平原重排建置失敗，退回 M24 的平原', e); try { sessionStorage.setItem('m26-fail', why); } catch { /* 無法存取時只少了原因 */ } const r = explore && explore.urlParams ? explore.urlParams() : new URLSearchParams(q); r.set('plain', 0); location.replace(`?${r}`); return; } window.__m24 = { state: 'fail', error: why }; console.warn('[M24] 城內配置建置失敗，退回舊配置', e); try { sessionStorage.setItem('m24-fail', why); } catch { /* 無法存取時只少了原因 */ } const p = explore && explore.urlParams ? explore.urlParams() : new URLSearchParams(q); p.set('plan', 0); location.replace(`?${p}`); },
    // M25 遠近不換模型：開關與失敗退回（帶 lod=0 重載，原因寫進 window.__m25）
    L25: (() => { const on = L25OK; let why = null; try { why = sessionStorage.getItem('m25-fail'); if (q.get('lod') === '0' && why) sessionStorage.removeItem('m25-fail'); } catch { /* 無法存取時略過 */ } window.__m25 = on ? { state: 'loading' } : L25ERR ? { state: 'fail', error: L25ERR } : q.get('lod') === '0' && why ? { state: 'fallback', error: why } : { state: 'off' }; return on; })(),
    lodFail: (e) => { const why = String(e && e.message ? e.message : e); window.__m25 = { state: 'fail', error: why }; console.warn('[M25] 遠近不換模型建置失敗，退回原本的分級', e); try { sessionStorage.setItem('m25-fail', why); } catch { /* 無法存取時只少了原因 */ } const p = explore && explore.urlParams ? explore.urlParams() : new URLSearchParams(q); p.set('lod', 0); location.replace(`?${p}`); },
    setCut21: (C) => { setCut21(C); dirty = true; },
    setCaveOpen: (on) => { CAVE_U.on.value = on ? 1 : 0; dirty = true; }, caveOpen: () => CAVE_U.on.value > 0.5,
    caveMask: (mat) => { mat.onBeforeCompile = (sh) => injectMask(sh, null); },
    redrawShadow: () => { shadowDirty = true; dirty = true; },
    exploring, explore: () => explore,
    invalidate: () => { lastTs = null; uiDirty = true; dirty = true; },
  };
  // 進入實景：第一次才載入 m8-explore（同一世界、同一 renderer 與座標；不重建地形，只加近景地表片與白盒量體）
  async function enterExplore(mode, opts) {
    if (!explore) {
      if (!exploreLoading) exploreLoading = import('./m8-explore.js').then((m) => m.createExplore(api));
      try { explore = await exploreLoading; } catch (e) { exploreLoading = null; report('實景模組載入失敗', e); return null; }
    }
    anim = null; closeCard();
    explore.enter(mode, opts);
    return explore;
  }
  function exitExplore() {
    if (!exploring()) return;
    explore.exit();
    resetView(viewName, true); // 回到進入前的鳥瞰預設鏡頭，網址還原為 ?view=atlas｜top
    api.invalidate();
  }
  api.enterExplore = enterExplore; api.exitExplore = exitExplore;
  $('m8-walk').onclick = () => enterExplore('walk');
  $('m8-fly').onclick = () => enterExplore('fly');
  window.__m3 = api;
  if (phone) phone.mount(api, () => { renderer.setPixelRatio(ratio()); dirty = true; });
  const startView = q.get('view');
  if (QA) import('./m3-qa.js').then((m) => m.runQa(api)).catch((e) => report('QA 模組失敗', e));
  else if (q.get('qa') === '8') enterExplore('walk', { quiet: true }).then((ex) => ex && import('./m8-qa.js').then((m) => m.runQa8(api, ex))).catch((e) => report('M8 QA 模組失敗', e));
  else if (q.get('qa') === '10') enterExplore('walk', { quiet: true }).then((ex) => ex && import('./m10-qa.js').then((m) => m.runQa10(api, ex))).catch((e) => report('M10 QA 模組失敗', e));
  else if (startView === 'fly' || startView === 'walk') enterExplore(startView, { fromUrl: true });
  else if (q.get('focus')) focus(q.get('focus'));
}

main().catch((err) => {
  report('M3 初始化失敗', err);
  const box = $('loading');
  if (box) { box.classList.add('error'); setLoading(`載入失敗：${err.message}`); }
});
