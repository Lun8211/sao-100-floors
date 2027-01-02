// 先用「远看版」开场，完整版在后台编（2026-12-25）
//   地面、房子外墙、城堡这三支着色器最大，显卡驱动各要编三秒，全新的浏览器第一次开都在等它们。
//   可是一打开人在湖上，最近的房子也在三百多米外：石头缝、木纹、窗里的房间、草叶这些「走近才有」的，在那个距离本来就全部淡成零。
//   所以同一支着色器多编一份「远看版」：把那些「一个像素几米 → 淡到剩几成」的系数直接写成 0，后面整段就不用编了。剩下的照旧，画出来一样。
//   完整版在后台编好才换上去；换的时候人要是已经走近了，用半秒多的淡入淡出换过去。

// 每一条：[原来的字, 换成什么]。原来的字要跟着色器里一模一样；找不到会在后台印一句（那一条就不省，画面不会错）
const NG = [   // 夜灯：四十几米外只算最亮的两盏、不算灯笼铁框的暗纹；窗光照地面只有 120 米内有
  ['cf = 1.0 - smoothstep(26.0, 44.0, vd)', 'cf = 0.0'], ['float sk = max(up, 1.0 - smoothstep(9.0, 16.0, vd))', 'float sk = up'],
  ['if (cf > 0.0 && ty < 2.5 && d < 13.0) {', 'if (false) {'], ['if (ngG.z > 0.5 && uWGOn > 0.001) {', 'if (false) {'],
];
const CRAG = [   // 岩石：只留 151、40、9 米那三层大起伏
  ['k1 = 1.0 - smoothstep(0.16, 0.5, px), k0 = 1.0 - smoothstep(0.012, 0.05, px);', 'k1 = 0.0, k0 = 0.0;'], ['k00 = 1.0 - smoothstep(0.012, 0.04, px); vec3 n0', 'k00 = 0.0; vec3 n0'],
  ['if (px < 0.25 && l3 > 0.0) {', 'if (false) {'], ['float m1 = 1.0 - smoothstep(0.25, 1.0, px);', 'const float m1 = 0.0;'],
];
const STONE1 = [   // 一块块石头：远了只剩平均颜色，不找缝、不贴石面
  [/(void pvStone\([^\n]*\{\n)[^]*?\n\}/, '$1  pvS1 = vec4(1.0, 0.04, 0.5, clamp(mix(0.95, 0.59, wear), 0.2, 1.0)); pvS2 = vec4(0.0, 0.0, 0.5, 1.0); pvS3 = vec2(0.0);\n}'],
];
export const RULES = {
  road: [...NG, ...STONE1,   // 路面：三百米外平着看，几乎看不到
    ['pk = (1.0 - smoothstep(0.006, 0.013, aa * uPxK)) * uPvOn;', 'pk = 0.0;'], ['near = (1.0 - smoothstep(0.04, 0.13, be * uPxK)) * uPvOn;', 'near = 0.0;'],
    ['float fade = 1.0 - smoothstep(0.12, 0.45, aa * uPxK), thin', 'float fade = 0.0, thin'], ['if (kind < 0.5 && at < 0.75 && stp < 0.5) {', 'if (false) {'],
  ],
  stone: [...NG, ...STONE1, ['near = 1.0 - smoothstep(0.05, 0.22, aa * uPxK);', 'near = 0.0;'], ['if (edg > 0.5) { float e = ', 'if (false) { float e = ']],
  roof: [   // 屋顶：一片片瓦、缺角、地衣、石头缝
    ['float fade = 1.0 - smoothstep(0.22, 0.6, max(w.x, w.y)), fin = 1.0 - smoothstep(0.02, 0.07, px);', 'float fade = 0.0, fin = 0.0;'], ['if (fade > 0.002) {', 'if (false) {'],
    ['nr = 1.0 - smoothstep(0.008, 0.03, pp), c3', 'nr = 0.0, c3'], ['if (pp < 0.12) {', 'if (false) {'],
    [/near = 1\.0 - smoothstep\(0\.05, 0\.16, px\)/, 'near = 0.0'], [/near = 1\.0 - smoothstep\(0\.02, 0\.06, px\)/, 'near = 0.0'], ['kn = 1.0 - smoothstep(0.03, 0.1, px)', 'kn = 0.0'],
  ],
  ground: [...NG, ...CRAG,
    ['float k1 = 1.0 - smoothstep(0.4, 1.6, px), k2', 'float k1 = 0.0, k2'],
    // 石板路：不一块块排，直接用远看的平均颜色
    [/if \(kP > 0\.003\) \{\n[^]*?\n  \} else pvRg = 0\.95;/, 'diffuseColor.rgb = mix(diffuseColor.rgb, LITE_PAVE * (0.92 + 0.16 * pvNoise(pvP * 0.13)), kP); pvRg = mix(0.95, 0.86, kP);'],
    // 沙滩：干湿的界线照旧，波纹、贝壳、小石子不算
    [/  vec3 g7 = sG\(p \* 0\.142[^]*?(?=  diffuseColor\.rgb = mix\(diffuseColor\.rgb, sb \* uSndT)/, '  vec3 sb = mix(vec3(0.600, 0.496, 0.372), vec3(0.735, 0.636, 0.512), smoothstep(0.2, 0.8, sA * 0.55 + sB * 0.45)); sb = mix(sb, vec3(0.70, 0.545, 0.43), 0.45 * smoothstep(0.55, 0.8, tNoise(p * 0.052 + 40.0))); sb *= mix(vec3(1.0), vec3(0.46, 0.405, 0.36), sndW) * (1.0 - 0.22 * sndF);\n'],
    // 草：草叶、三叶草、割草条纹、露土的边
    ['n1 = 1.0 - smoothstep(0.3, 1.2, pg), n3 = 1.0 - smoothstep(0.012, 0.05, pg);', 'n1 = 0.0, n3 = 0.0;'], ['for (int i = 0; i < 5; i++) { vec2 pd', 'for (int i = 0; i < 0; i++) { vec2 pd'], ['if (gz.w * n3 > 0.02) {', 'if (false) {'],
    [/t2 = textureGrad\(uTurf, u2, mat2\([^\n]*\n/, 't2 = t1;\n'], ['{ if (stK > 0.0) { bool gx3', '{ if (false) { bool gx3'], ['if (stK > 0.0) cl = mix(cl,', 'if (false) cl = mix(cl,'],
    // 岸边石头：湿的一圈、绿的水藻、浅色的藤壶照高度算个平均，不算碎边
    ['{ float rw = mtK * rkLo; if (rw > 0.01 && vTW.y < 4.2) {', '{ float rw = mtK * rkLo; if (rw > 0.01 && vTW.y < 4.2) { float y9 = vTW.y + 0.62 * step(1.5, vRock) * step(vRock, 2.5), wt = 1.0 - smoothstep(0.8, 1.75, y9); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.56, 0.555, 0.54), wt * rw); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.405, 0.36), smoothstep(0.7, 1.3, y9) * (1.0 - smoothstep(1.2, 2.1, y9)) * rw * 0.3); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.088, 0.105, 0.036), (1.0 - smoothstep(0.1, 0.75, y9)) * 0.9 * rw); mtWet = wt * rw; } if (false) {'],
    ['if (pxM < 0.16) {', 'if (false) {'],
  ],
  house: [...NG,
    [/vec2 rR = vReal \* [^;]*;/, 'vec2 rR = vec2(0.0);'],   // 真零件八十米内才搭
    ['float near = 1.0 - smoothstep(0.08, 0.2, pxF), nearB = 1.0 - smoothstep(0.15, 0.35, pxF), nearQ = 1.0 - smoothstep(0.2, 0.45, pxF);', 'const float near = 0.0, nearB = 0.0, nearQ = 0.0;'],
    ['float nearG = 1.0 - smoothstep(0.03, 0.12, px);', 'const float nearG = 0.0;'],
    // 墙面：石块、砖、抹灰的裂纹、瓦片、封掉的窗洞
    [/(vec3 wBlk\([^\n]*\{\n)[^]*?\n\}/, '$1  bmp = vec2(0.0); return sc * 0.96;\n}'],
    ['float near = 1.0 - smoothstep(0.05, 0.16, px), nearR = 1.0 - smoothstep(0.03, 0.1, px), pk', 'float near = 0.0, nearR = 0.0, pk'],
    ['nS = 1.0 - smoothstep(0.16, 0.42, px)', 'nS = 0.0'], ['nr = 1.0 - smoothstep(0.04, 0.12, px);   // cut', 'nr = 0.0;   // cut'], ['nb = 1.0 - smoothstep(0.02, 0.06, px);', 'nb = 0.0;'],
    ['&& px < 0.08 && aH < 0.24', '&& false'], ['float sgn = gd && !tim', 'float sgn = false && !tim'],
    [/if \(tkx < [\d.]+\) \{/, 'if (false) {'],
  ],
  castle: [...NG, ...CRAG,
    ['float nr = 1.0 - smoothstep(0.08, 0.35, pxF), md = 1.0 - smoothstep(0.22, 0.95, pxF);', 'const float nr = 0.0, md = 0.0;'],
    ['float a = 1.0 - smoothstep(0.1, 0.3, px), r1', 'float a = 0.0, r1'], ['float a = 1.0 - smoothstep(0.04, 0.16, px), r = ', 'float a = 0.0, r = '],
    ['0.55 * abN(p) + 0.3 * abN(p * 2.13 + 7.7) + 0.15 * abN(p * 4.31 + 3.1)', '0.6 * abN(p) + 0.35 * abN(p * 2.13 + 7.7) + 0.025'],   // 最细的那层斑驳比一个像素还小
    ['} else if (code == 6.0 && sd > 249.5) {', '} else if (code == 6.0 && sd > 249.5) { abRo = 0.9; col = sd < 250.5 ? vec3(0.4, 0.3, 0.17) : sd < 251.5 ? vec3(0.32, 0.24, 0.13) : sd < 252.5 ? vec3(0.22, 0.14, 0.075) : vec3(0.17, 0.1, 0.05);\n  } else if (false) {'],   // 运货木橇：麻袋、绳子、木料、木桶各一个平均颜色
    ['if (pxF < 0.4 && d > 0.07 + w * 0.5) discard;', ''], ['(pxF < 0.4 ? 1.0 : 0.6)', '0.6'],
  ],
};
export function slim(kind, src) {
  for (const [a, b] of RULES[kind]) { const s = src.replace(a, typeof a === 'string' ? () => b : b); if (s === src) console.warn('远看版：' + kind + ' 找不到「' + String(a).slice(0, 60) + '」，这一段照完整的编'); src = s; }
  return kind === 'ground' ? src.replace('#include <common>', '#include <common>\nconst vec3 LITE_PAVE = vec3(0.2, 0.185, 0.16);') : src;
}

// ==== 换上去 ====
// on＝这次要不要用远看版（map.js 决定：只有平常打开、人在湖上时才用；指定镜头的网址、图鉴照旧直接用完整版）
export const FAR = { on: false };
const clock = performance.now.bind(performance);   // 检查脚本会把 performance.now 停住来拍照，这里要用真的时间
const LIST = [];   // 用远看版的材质：{ m, kind }
// 把一个材质变成「先远看版、之后换完整版」。要在它自己的着色器都改好以后才叫（接天光 GI.attach 在后面没关系）
export function lite(mat, kind) {
  if (!FAR.on) return mat;
  const f0 = mat.onBeforeCompile, k0 = mat.customProgramCacheKey; mat.userData.lite = kind; LIST.push({ m: mat, kind });
  mat.onBeforeCompile = function (sh, r) { f0.call(mat, sh, r); if (small(this)) sh.fragmentShader = slim(kind, sh.fragmentShader); };
  mat.customProgramCacheKey = function () { return k0.call(mat) + (small(this) ? '|远看' : ''); };
  return mat;
}
const small = (m) => !m.isFull && !!m.userData.lite;
// 完整版的替身：其他设定都跟着本尊，只有「编哪一份」不同 → 编好以后本尊换过去，three 认得是同一支，不用再编
export const fullOf = (mat) => (small(mat) ? Object.create(mat, { isFull: { value: true }, _listeners: { value: {}, writable: true }, uuid: { value: mat.uuid + 'F' } }) : null);

// 着色器排队：第一眼要用的（EARLY 直接送）先编；完整版、站在湖上看不到的那几种放这里，开头那一批大的编得差不多了才开始送，同时最多送 par 支
//   （浏览器同时编好几支大的会互相抢，每支都变慢两三倍，所以不能一次全送。以前编过、浏览器有存着的，地面和房子那两支不到一秒就好 → 剩下的一次全送）
//   先后：地面、房子（走近最先看到）→ 真零件 → 城堡 → 其他。哪一种的完整版好了就先换哪一种
//   compile(件, 材质)＝真的送去编；near()＝人离城多近（米），走近了才需要淡进来
const RANK = { ground: 0, house: 1, road: 1.5, stone: 1.6, roof: 2.5, castle: 3 };
export function makeQueue({ renderer, compile, near, need = () => [], par = 3 }) {
  const Q = [], late = new Set(), out = [], hid = new Map(), props = (m) => renderer.properties.get(m).programs, mats = (o) => (Array.isArray(o.material) ? o.material : [o.material]);
  const ready = (m) => { const L = props(m); if (!L || !L.size) return false; for (const p of L.values()) if (!p.isReady()) return false; return true; }, ok = (o) => mats(o).every((m) => !m || ready(m));
  const KIND = new Map();   // 哪一种 → { twins：完整版的替身, at：哪时候换上去的, done }
  let first = null, gate = false, t9 = 0, open = false;
  const put = (j) => { let k = Q.findIndex((q) => q.r > j.r); if (k < 0) k = Q.length; Q.splice(k, 0, j); }, kinds = () => [...KIND.values()], idle = () => !Q.length && !out.length && !hid.size;
  const api = {
    // 本尊是远看版 → 编的是替身（完整版）；不然就是「晚一点再编」的那种
    add(o, m) { const t = fullOf(m), kd = m.userData.lite; if (t) { let K = KIND.get(kd); if (!K) KIND.set(kd, K = { kd, twins: new Set(), at: 0, done: false }); K.twins.add(t); put({ o, m: t, r: RANK[kd] }); } else { late.add(m); put({ o, m, r: /^parts-/.test(o.name) ? 2 : 4 }); } },
    // 晚一点再编的那几件：先藏起来（图层＝0，画面、倒影、影子都不会碰到），编好了自己放出来 → 永远不会在画的时候现场等它编
    hide(o) { if (hid.has(o) || !o.layers.mask || ok(o)) return; hid.set(o, o.layers.mask); o.layers.mask = 0; },
    // later.js 要接手一件藏着的（它会自己先传给显卡再放出来）：回原来的图层，之后就不归这里管
    take(o) { const k = hid.get(o) || 0; hid.delete(o); return k; },
    queued: (m) => late.has(m) && !ready(m),   // 这个材质排在「晚一点」里、还没好：别催它、开门也别等它
    // 「把还没送的全部送去编」的时候，先把晚一点的那几件拿开：test(件)＝是不是晚一点的
    without(root, test, fn) {
      const L = []; if (FAR.on) root.traverse((o) => { if (o.material && test(o) && !ok(o)) { for (const m of mats(o)) if (m && !ready(m) && !Q.some((q) => q.m === m) && !out.some((q) => q.m === m)) api.add(o, m); api.hide(o); L.push([o, o.material]); } });
      for (const [o] of L) o.material = null; try { return fn(); } finally { for (const [o, m] of L) o.material = m; }
    },
    get left() { return Q.length + out.length; }, get done() { return idle() && kinds().every((K) => K.done); },
    // 第一眼要用的还有几支没编好（后面那些不算）
    waiting() { const skip = new Set(); for (const t of [...kinds().flatMap((K) => [...K.twins]), ...late]) { const L = props(t); if (L) for (const p of L.values()) skip.add(p); } let n = 0; for (const p of renderer.info.programs) if (!skip.has(p) && !p.isReady()) n++; return n; },
    probe: () => ({ gate, par, wait: Q.map((q) => q.o.name || q.r), out: out.map((q) => q.o.name || q.r), hid: [...hid.keys()].map((o) => o.name), kinds: kinds().map((K) => K.kd + (K.at ? ' ' + Math.round(K.at) : ' 还没换（' + [...K.twins].filter((t) => !ready(t)).length + '／' + K.twins.size + ' 没好）')) }),   // 检查用
    armed() { first = renderer.info.programs.filter((p) => !p.isReady()); },   // 开头那一批大的都送出去了（map.js 的 EARLY_BIG 送完叫一次）
    // 盖城的时候自己每 0.05 秒看一次；开门以后每一格画完叫一次（drawn＝true：画布上刚好是这一格的画面，才能换）
    //   quiet＝转场盖着：直接换，不用把旧画面盖上去慢慢淡
    pump(drawn = false, quiet = false) {
      const now = clock(); if (drawn) open = true; if (api.done) return; if (drawn && !api.hold) for (const K of KIND.values()) if (!K.at && !Q.some((q) => K.twins.has(q.m)) && [...K.twins].every(ready)) { swap(K, now, quiet); break; }   // 一格换一种，不挤在同一格
      if (now - t9 < 45) return; t9 = now;
      if (!gate && first && first.filter((p) => !p.isReady()).length < 2) gate = true;
      for (let i = out.length; i--;) if (ready(out[i].m)) { if (now - out[i].t < 1000 && out[i].r <= 1) par = 12; out.splice(i, 1); }
      for (const [o, k] of hid) if (ok(o)) { o.layers.mask = k; hid.delete(o); if (o.castShadow) renderer.shadowMap.needsUpdate = true; }
      // 人在哪里（要去哪里）就先编那里看得到的
      const N = open ? need() : [], next = () => { const i = N.length ? Q.findIndex((q) => q.m.isFull && N.includes(q.m.userData.lite)) : 0; return Q.splice(Math.max(0, i), 1)[0]; };
      for (let n = open ? 1 : par; gate && Q.length && out.length < par && n > 0;) { const j = next(), k = renderer.info.programs.length; if (ready(j.m)) continue; compile(j.o, j.m); n--; if (renderer.info.programs.length > k) { j.t = now; out.push(j); } }   // 真的多了一支才占位子（好几件共用同一支）；开门以后一次只送一件，画面才不会顿
    },
    // 现在站的地方看得到的那几种，还有没换上完整版的吗
    lack() { if (api.hold || api.done) return false; const N = need(); return N.length > 0 && kinds().some((K) => !K.at && N.includes(K.kd)); },
    hold: false, get canSwap() { return !Q.length && kinds().every((K) => [...K.twins].every(ready)); }, force() { for (const K of KIND.values()) if (!K.at) swap(K, clock()); },   // 检查用（?lite=hold 先别换，拍同一格的前后对照）
  };
  function swap(K, now, quiet = false) {
    K.at = now; K.done = true; window.__fullAt = now; if (!quiet && near() < 300) melt();   // 三百米外两份看起来一样，直接换；走近了才要淡
    for (const s of LIST) if (s.kind === K.kd) { s.m.userData.lite = ''; s.m.needsUpdate = true; }
    setTimeout(() => { for (const t of K.twins) t.dispose(); }, 3000);   // 等本尊真的画过再丢替身，那支着色器才不会跟着被丢掉
  }
  // 人已经走近了才换：把换之前那一格的画面盖在上面，半秒多慢慢淡掉，底下已经是完整版 → 细节是「化」出来的，不会啪一下跳出来
  function melt() {
    const v = renderer.domElement; let c; try { c = document.createElement('canvas'); c.width = v.width; c.height = v.height; c.getContext('2d').drawImage(v, 0, 0); } catch { return; }
    const r = v.getBoundingClientRect(); c.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;pointer-events:none;opacity:1;transition:opacity .7s ease-in-out`; v.after(c);
    requestAnimationFrame(() => requestAnimationFrame(() => { c.style.opacity = 0; })); setTimeout(() => c.remove(), 1000);
  }
  if (FAR.on) { const tk = setInterval(() => { api.pump(); if (api.done) clearInterval(tk); }, 50); }
  return api;
}
