// 第 61 层：真材质（2026-12-22）
// 以前：石头、木头是「纯色 + 着色器画的缝」，没有颗粒、没有凹凸，所以像积木。
// 现在：石墙、石头面、岩壁用真照片的贴图（Poly Haven，CC0，见 textures/CREDITS.json）；船是自己搭的（boats.js）。
//   贴图各两张：<名>_diff.webp＝颜色（已经乘上凹处的阴影）、<名>_nr.webp＝R G 凹凸方向 + B 粗糙度
//   颜色贴图只拿「比平均亮 / 暗多少」来乘，物件原本的颜色（城堡的蜂蜜色、广场的米白色）不变
//   远了贴图一倍一倍放大（跟屋顶 rTile、城墙 cBlock 同一个办法），不会糊成一片、也不会闪
import * as THREE from 'three';
import { PXK, PXK_GLSL } from './noise.js';

const MEAN = { stone: [0.3911, 0.3048, 0.2163], face: [0.4426, 0.2507, 0.1259], cliff: [0.2048, 0.0883, 0.0328], wood: [0.116, 0.025, 0.01] };   // 每张贴图的平均颜色（线性），算的
const v3 = (a) => `vec3(${a.map((x) => x.toFixed(4)).join(', ')})`;

// 着色器小工具：
//   tkTex(颜色图, 凹凸图, p 几米, 一张贴图铺几米, 平均颜色)＝这一点比平均亮多少（1＝一样）；凹凸放进 tkN、粗糙度放进 tkR
//   tkBump(看过来的位置, 法线, p, 凹凸)＝把凹凸加到法线上
export const TK_GLSL = PXK_GLSL + `
vec2 tkN = vec2(0.0); float tkR = 0.85;
float tkRt = 1.0;
vec2 tkRow(vec2 u) {   // 第几层石头（照片里横缝的位置）→ 这一层往旁边错多少、拉长多少、深浅
  float f = fract(u.y), r = step(0.1416, f) + step(0.2549, f) + step(0.3726, f) + step(0.5278, f) + step(0.6816, f) + step(0.8364, f) + step(0.9878, f), id = floor(u.y) * 7.0 + r;
  tkRt = 0.9 + 0.2 * fract(id * 0.4387 + 0.31);
  return vec2(u.x * (0.84 + 0.34 * fract(id * 0.7548777 + 0.13)) + fract(id * 0.5698403) * 7.3, u.y);
}
vec3 tkTexR(sampler2D dMap, sampler2D nMap, vec2 p, vec2 dx, vec2 dy, float T, vec3 mean) {
  float px = max(length(dx), length(dy)) * uPxK, l = max(0.0, log2(max(px, 1e-6) / (T * 0.026))), l0 = floor(l), f = smoothstep(0.5, 1.0, l - l0), s0 = 1.0 / (T * exp2(l0)), s1 = s0 * 0.5;
  vec3 a = textureGrad(dMap, tkRow(p * s0), dx * s0, dy * s0).rgb, n = textureGrad(nMap, tkRow(p * s0), dx * s0, dy * s0).rgb;
  if (f > 0.001) { a = mix(a, textureGrad(dMap, tkRow(p * s1), dx * s1, dy * s1).rgb, f); n = mix(n, textureGrad(nMap, tkRow(p * s1), dx * s1, dy * s1).rgb, f); }
  float k = 1.0 - smoothstep(T * 0.15, T * 0.32, px);
  tkN = (n.xy * 2.0 - 1.0) * k; tkR = n.z;
  return mix(vec3(1.0), a / mean, k) * tkRt;
}
vec3 tkTexG(sampler2D dMap, sampler2D nMap, vec2 p, vec2 dx, vec2 dy, float T, vec3 mean) {
  float px = max(length(dx), length(dy)) * uPxK, l = max(0.0, log2(max(px, 1e-6) / (T * 0.026))), l0 = floor(l), f = smoothstep(0.5, 1.0, l - l0), s0 = 1.0 / (T * exp2(l0)), s1 = s0 * 0.5;
  vec3 a = textureGrad(dMap, p * s0, dx * s0, dy * s0).rgb, n = textureGrad(nMap, p * s0, dx * s0, dy * s0).rgb;
  if (f > 0.001) { a = mix(a, textureGrad(dMap, p * s1, dx * s1, dy * s1).rgb, f); n = mix(n, textureGrad(nMap, p * s1, dx * s1, dy * s1).rgb, f); }
  float k = 1.0 - smoothstep(T * 0.15, T * 0.32, px);
  tkN = (n.xy * 2.0 - 1.0) * k; tkR = n.z;
  return mix(vec3(1.0), a / mean, k);
}
vec3 tkTex(sampler2D dMap, sampler2D nMap, vec2 p, float T, vec3 mean) { return tkTexG(dMap, nMap, p, dFdx(p), dFdy(p), T, mean); }
vec3 tkBumpG(vec3 eye, vec3 N, vec2 s0, vec2 s1, vec2 b) {   // s0, s1＝贴图座标往右、往下一个像素差多少
  vec3 q0 = dFdx(eye), q1 = dFdy(eye), q1p = cross(q1, N), q0p = cross(N, q0);
  vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;
  float d = max(dot(T, T), dot(B, B));
  return d < 1e-20 ? N : normalize((T * b.x + B * b.y) * inversesqrt(d) + N);
}
vec3 tkBump(vec3 eye, vec3 N, vec2 p, vec2 b) { return tkBumpG(eye, N, dFdx(p), dFdy(p), b); }
`;

// half＝true（手机）：贴图全部缩成一半，显卡内存省四分之三
export function buildTexKit({ half = false } = {}) {
  const shrink = (im, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h); return c; };
  const BASE = new URL('./textures/', import.meta.url).href, loader = new THREE.TextureLoader(), T = {}, jobs = [];
  const load = (k, srgb, url = BASE + k + '.webp') => {
    jobs.push(new Promise((res) => {
      T[k] = loader.load(url, (t) => { if (half) t.image = shrink(t.image, t.image.width / 2, t.image.height / 2); res(); }, undefined, () => { console.warn('贴图载不到：' + k); res(); });
      T[k].wrapS = T[k].wrapT = THREE.RepeatWrapping; T[k].anisotropy = 8; T[k].colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    }));
  };
  for (const n of ['stone', 'face']) { load(n + '_diff', true); load(n + '_nr', false); }
  load('cliff_diff', false, BASE + 'crag_a.jpg'); load('cliff_nr', false, BASE + 'crag_n.jpg');   // 岩壁：自己算的裂岩（crag.js 档头）；不是一般的颜色图，只给 crag.js 用
  const PBR = new URL('../floor-001/textures/pbr/', import.meta.url).href;   // 木纹：项目共用的 CC0 贴图，只引用不复制
  load('wood_diff', true, PBR + 'oak_wood_diff.webp'); load('wood_nr', false, PBR + 'oak_wood_nor.webp');
  const uni = (n) => ({ uPxK: PXK, ['u_' + n + 'D']: { value: T[n + '_diff'] }, ['u_' + n + 'N']: { value: T[n + '_nr'] } });
  const decl = (n) => `uniform sampler2D u_${n}D;\nuniform sampler2D u_${n}N;\n`;
  // 一次取样：n＝哪一套、p＝GLSL 的 vec2（几米）、T＝铺几米
  //   d＝[dFdx, dFdy]：写在 if 里面时一定要给（在外面先算好），不然分支边界上会算出乱数
  const tex = (n, p, Tm, d) => (n === 'stone' ? `tkTexR(u_stoneD, u_stoneN, ${p}, ${d ? d[0] : `dFdx(${p})`}, ${d ? d[1] : `dFdy(${p})`}, ${Number(Tm).toFixed(3)}, ${v3(MEAN[n])})` : d ? `tkTexG(u_${n}D, u_${n}N, ${p}, ${d[0]}, ${d[1]}, ${Number(Tm).toFixed(3)}, ${v3(MEAN[n])})` : `tkTex(u_${n}D, u_${n}N, ${p}, ${Number(Tm).toFixed(3)}, ${v3(MEAN[n])})`);

  // 给一般的材质套石头（照世界座标，朝哪面就贴哪面；朝上的面用 x / z）
  //   o.set＝'stone'（一块块砌的）/ 'face'（整块石头面）/ 'cliff'（岩壁）；o.T＝一张铺几米；o.bump＝凹凸多深；o.amp＝颜色多花；o.hue＝贴图的颜色留几成（0＝只留深浅）
  //   o.cyl＝[x, z, 半径]：圆柱面（圆台、塔柱）横的方向改成绕一圈几米
  //   o.kind＝true：几何带 aK（0 石头面、1 砌石、2 不套、3 布、4 木头）
  function apply(mat, o = {}) {
    const set = o.set || 'face', Tm = o.T || 2.4, bump = o.bump ?? 0.8, amp = o.amp ?? 0.85, hue = o.hue ?? 0.6, prev = mat.onBeforeCompile, kind = !!o.kind;
    const key = 'tk2|' + (o.mask || '') + [set, Tm, bump, amp, hue, o.cyl ? o.cyl.join() : '', kind, o.T2 || '', o.near || '', o.flat ? 'f' : '', o.q8 ? 'q8' : '', o.top || ''].join('|'), pk = Object.prototype.hasOwnProperty.call(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey() : (prev && prev !== THREE.Material.prototype.onBeforeCompile ? prev.toString().length + 'p' : '');
    mat.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(mat, sh, r);
      Object.assign(sh.uniforms, uni(set), kind ? uni('stone') : {}, o.top ? uni(o.top) : {});
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTkP;\nvarying vec3 vTkN;\n' + (kind ? 'attribute float aK;\nvarying float vTkK;\n' : ''))
        .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 tkw = vec4(transformed, 1.0); mat3 tkm = mat3(modelMatrix);\n#ifdef USE_INSTANCING\n tkw = instanceMatrix * tkw; tkm = tkm * mat3(instanceMatrix);\n#endif\n vTkP = (modelMatrix * tkw).xyz; vTkN = tkm * objectNormal; }' + (kind ? '\nvTkK = aK;' : ''));
      const cy = o.cyl;
      const plane = [
        o.flat ? 'vec3 tkn = normalize(cross(dFdx(vTkP), dFdy(vTkP)));' : 'vec3 tkn = normalize(vTkN);', 'vec2 tkt = vec2(-tkn.z, tkn.x) / max(length(tkn.xz), 1e-4); vec3 tkX = dFdx(vTkP), tkY = dFdy(vTkP);',
        o.org ? `vec3 tkq = vTkP - ${v3([o.org[0], 0, o.org[1]])};` : 'vec3 tkq = vTkP;',
        cy ? `float tka = atan(vTkP.z - ${cy[1].toFixed(2)}, vTkP.x - ${cy[0].toFixed(2)}); vec2 tks = vec2(tka * ${cy[2].toFixed(2)}, tkq.y); bool tkT = abs(tkn.y) > 0.75; vec2 tdx = dFdx(tks), tdy = dFdy(tks), tkp = tkT ? tkq.xz : tks; if (tkT) { tdx = tkX.xz; tdy = tkY.xz; }`
          : set === 'stone' || o.q8 ? (o.q8 ? 'float tkA = floor(atan(tkn.z, tkn.x) / 0.7853982 + 0.5) * 0.7853982; tkt = vec2(-sin(tkA), cos(tkA)); ' : '') + 'bool tkT = abs(tkn.y) > 0.7; vec2 tkp = tkT ? tkq.xz : vec2(dot(tkq.xz, tkt), tkq.y), tdx = tkT ? tkX.xz : vec2(dot(tkX.xz, tkt), tkX.y), tdy = tkT ? tkY.xz : vec2(dot(tkY.xz, tkt), tkY.y);'
            : 'bool tkT = abs(tkn.y) > 0.7, tkS = abs(tkn.x) > abs(tkn.z); vec2 tkp = tkT ? tkq.xz : (tkS ? tkq.zy : tkq.xy), tdx = tkT ? tkX.xz : (tkS ? tkX.zy : tkX.xy), tdy = tkT ? tkY.xz : (tkS ? tkY.zy : tkY.xy);',
        'tkDx = tdx; tkDy = tdy;',
      ].join('\n');
      const body = kind ? [
        '{', plane, 'tkU = tkp; float tdw = abs(tdx.x) + abs(tdy.x);',
        'vec3 tkc = vec3(1.0);',
        `if (vTkK < 0.5) tkc = ${tex('face', 'tkp', Tm, ['tdx', 'tdy'])};`,
        `else if (vTkK < 1.5) tkc = ${tex('stone', 'tkp', o.T2 || 3.4, ['tdx', 'tdy'])};`,
        // 布：细织纹 + 一道道直的褶子；木头：顺着长边的木纹
        'else if (vTkK > 2.5 && vTkK < 3.5) { float a = tdw; tkc = vec3((0.9 + 0.16 * sin(tkp.x * 7.5 + sin(tkp.y * 0.7) * 0.8)) * (1.0 + 0.1 * (fract(tkp.x * 34.0) - 0.5) * (1.0 - smoothstep(0.006, 0.02, a)) + 0.1 * (fract(tkp.y * 34.0) - 0.5) * (1.0 - smoothstep(0.006, 0.02, a)))); tkN = vec2(0.35 * cos(tkp.x * 7.5 + sin(tkp.y * 0.7) * 0.8), 0.0); tkR = 0.95; }',
        `else if (vTkK > 3.5) { tkc = ${tex('face', 'tkp * vec2(5.0, 0.35)', Tm, ['tdx * vec2(5.0, 0.35)', 'tdy * vec2(5.0, 0.35)'])}; tkc = vec3(0.55 + 0.45 * tkc.g); tkN *= 0.6; }`,
        `tkc = mix(vec3(dot(tkc, vec3(0.3, 0.6, 0.1))), tkc, ${hue.toFixed(2)});`,
        `diffuseColor.rgb *= mix(vec3(1.0), tkc, ${amp.toFixed(2)}); tkOn = vTkK > 1.5 && vTkK < 2.5 ? 0.0 : 1.0;`, '}',
      ] : [
        '{', plane, 'tkU = tkp;', o.near ? `float tkx = max(length(tdx), length(tdy)); if (tkx < ${o.near.toFixed(4)}) {` : '{ const float tkx = 0.0;',
        o.top ? `vec3 tkc; if (tkT) tkc = ${tex(o.top, 'tkp', o.Ttop || 2.4, ['tdx', 'tdy'])}; else tkc = ${tex(set, 'tkp', Tm, ['tdx', 'tdy'])};` : `vec3 tkc = ${tex(set, 'tkp', Tm, ['tdx', 'tdy'])};`, o.near ? `float tkf = 1.0 - smoothstep(${(o.near * 0.4).toFixed(4)}, ${o.near.toFixed(4)}, tkx); tkc = mix(vec3(1.0), tkc, tkf); tkN *= tkf;` : '',
        `tkc = mix(vec3(dot(tkc, vec3(0.3, 0.6, 0.1))), tkc, ${hue.toFixed(2)});`,
        `diffuseColor.rgb *= mix(vec3(1.0), tkc, ${amp.toFixed(2)}${o.mask ? ' * ' + o.mask : ''}); tkOn = ${o.mask || '1.0'}; }`, '}',
      ];
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vTkP;\nvarying vec3 vTkN;\n' + (kind ? 'varying float vTkK;\n' : '') + decl(set) + (kind && set !== 'stone' ? decl('stone') : '') + (o.top && o.top !== set ? decl(o.top) : '') + TK_GLSL + 'vec2 tkU = vec2(0.0), tkDx = vec2(0.0), tkDy = vec2(0.0); float tkOn = 0.0;\n')
        .replace('#include <roughnessmap_fragment>', body.join('\n') + '\n#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, clamp(roughnessFactor * tkR / 0.84, 0.2, 1.0), tkOn);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{ vec3 tkBN = tkBumpG(-vViewPosition, normal, tkDx, tkDy, tkN * ${bump.toFixed(2)}); if (tkOn > 0.5) normal = tkBN; }`);
      mat.userData.tk = sh.fragmentShader.includes('tkBumpG(-vViewPosition') && sh.vertexShader.includes('vTkP = (modelMatrix');   // 检查用：真的编进去了
    };
    mat.customProgramCacheKey = () => pk + key;
    return mat;
  }

  // 室内的家具、墙（asuna_home.js）：照物件自己的座标贴（家具跟着房子一起转，纹路才对得齐）
  function room(sh, what) {
    const n = what === 'wood' ? 'wood' : 'face', body = what === 'cloth'
      ? 'float ra = fwidth(rmP.x) + fwidth(rmP.y), rk = 1.0 - smoothstep(0.001, 0.004, ra); vec2 rs = sin(rmP * 1500.0); diffuseColor.rgb *= (1.0 + 0.1 * rs.x * rs.y * rk) * (0.96 + 0.05 * sin(rmP.x * 9.0 + sin(rmP.y * 5.0) * 1.5)); tkN = vec2(rs.y, rs.x) * 0.14 * rk + 0.05 * vec2(cos(rmP.x * 9.0 + sin(rmP.y * 5.0) * 1.5), sin(rmP.y * 7.0)); tkR = 1.0;'
      : `vec3 rc = ${tex(n, 'rmP', what === 'wood' ? 1.1 : 1.8)}; rc = mix(vec3(dot(rc, vec3(0.3, 0.6, 0.1))), rc, ${what === 'wood' ? '0.35' : '0.15'}); diffuseColor.rgb *= mix(vec3(1.0), rc, ${{ wood: '0.8', stone: '0.4', plaster: '0.1' }[what]}); tkN *= ${{ wood: '0.8', stone: '0.5', plaster: '0.12' }[what]}; tkR = 0.84;`;
    if (what !== 'cloth') Object.assign(sh.uniforms, uni(n));
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRmP;\nvarying vec3 vRmN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRmP = position; vRmN = normal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRmP;\nvarying vec3 vRmN;\n' + (what === 'cloth' ? '' : decl(n)) + TK_GLSL + 'vec2 rmP = vec2(0.0);\n')
      .replace('#include <color_fragment>', `#include <color_fragment>\n{ vec3 rn = abs(vRmN); rmP = rn.y > 0.7 ? vRmP.xz : (rn.x > rn.z ? vRmP.zy : vRmP.xy); ${body} }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = tkBump(-vViewPosition, normal, rmP, tkN);');
  }

  // 船（2026-12-23）：以前这里载网上的三艘模组，现在全部自己搭，见 boats.js
  return { T, textures: () => Object.values(T), ready: Promise.all(jobs), uni, decl, tex, apply, room, MEAN };
}
