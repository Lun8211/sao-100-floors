// 第 61 层 脚下的石头（2026-12-24 第十二批）
//   石板：每块长短不一、缝一公分上下（近看有土、苔）、边角磕掉一点、边缘踩圆；石面贴真的石头照片（每块转个方向、取不同的一角），有凿痕、裂纹、水渍；走得多的地方磨亮
//   卵石：扫描的卵石贴图（项目共用的 CC0，只引用）压成中灰偏暖；一片一片换方向、换大小、换新旧；大的空地铺成一道道弧（欧洲老城那种），墙脚、路边有一排大石收边，空地里一圈石带
//   边界小图（edgeMap）：开网页时算一张「离墙、离路边几米、沿着边走了几米、在不在树下」的图，地形和路的着色器查它，才知道哪里该收边、哪里返潮
//   树坑（buildPits）：站在石头地上的树，脚下一圈石沿、土、落叶、草、常春藤；全部合成一次绘制，远了淡掉
import * as THREE from 'three';
import { fadeGLSL } from './props.js';
import { NZ_U, NZ_GLSL, slim } from './noise.js';
import { addNight } from './lamp.js';
import { WALL_COLOR } from './stone.js';

const EM = { N: 1024, DMAX: 5.2, DMIN: -1.2, L: 5.6 };   // 边界小图：一边几格、记到离边几米、沿边每 5.6 米绕回来（8 块 0.7 米的石头）

export function makePave() {
  const PBR = new URL('../floor-001/textures/pbr/', import.meta.url).href, loader = new THREE.TextureLoader();
  const load = (k, srgb) => {
    let done; const ok = new Promise((r) => { done = r; });
    const t = loader.load(PBR + k + '.webp', () => done(true), undefined, () => { console.warn('路面贴图载不到：' + k); done(false); });
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    return [t, ok];
  };
  const [tDiff, okD] = load('cobble_diff', false), [tNor, okN] = load('cobble_nor', false);
  const px = (v) => { const t = new THREE.DataTexture(new Uint8Array(v), 1, 1); t.needsUpdate = true; return t; };
  // uPv＝卵石：R 深浅、G B 凹凸往哪边斜、A 高低（1 石面、0 缝底）；uPvM＝边界小图；u_faceD / u_faceN＝石头面的照片（texkit.js 的，map.js 接上来）
  const U = { ...NZ_U, uPv: { value: px([150, 128, 128, 255]) }, uPvM: { value: px([255, 0, 0, 255]) }, uPvMO: { value: new THREE.Vector4(0, 0, 1, 0) }, uPvOn: { value: 0 } };
  const FACE = { u_faceD: { value: px([170, 137, 99, 255]) }, u_faceN: { value: px([128, 128, 215, 255]) } };
  const textures = [];
  // 卵石两张图（颜色、凹凸）并成一张四格的：地形的材质一种最多 16 张贴图，省出来的一格给边界小图
  const ready = Promise.all([okD, okN]).then(([a, b]) => { if (!a || !b) return; try {
    const w = tDiff.image.width, h = tDiff.image.height, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true });
    const get = (im) => { x.drawImage(im, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; }, D = get(tDiff.image).slice(), N = get(tNor.image), O = new Uint8Array(w * h * 4), lin = Float32Array.from({ length: 256 }, (_, i) => Math.pow((i / 255 + 0.055) / 1.055, 2.4));
    const V = new Float32Array(w * h), G = new Float32Array(w * h), B = 3; for (let p = 0; p < w * h; p++) V[p] = 0.2126 * lin[D[p * 4]] + 0.7152 * lin[D[p * 4 + 1]] + 0.0722 * lin[D[p * 4 + 2]];
    for (let y = 0; y < h; y++) { let a = 0; const o = y * w; for (let i = -B; i <= B; i++) a += V[o + ((i + w) % w)]; for (let i = 0; i < w; i++) { G[o + i] = a / (2 * B + 1); a += V[o + ((i + B + 1) % w)] - V[o + ((i - B + w) % w)]; } }
    const S = new Float32Array(w * h); for (let i = 0; i < w; i++) { let a = 0; for (let y = -B; y <= B; y++) a += G[((y + h) % h) * w + i]; for (let y = 0; y < h; y++) { S[y * w + i] = a / (2 * B + 1); a += G[((y + B + 1) % h) * w + i] - G[((y - B + h) % h) * w + i]; } }
    for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {   // DataTexture 从下往上存：上下翻过来，跟一般贴图同一个方向
      const p = (y * w + i) * 4, q = ((h - 1 - y) * w + i) * 4, L = V[y * w + i], e = Math.min(1, Math.max(0, (S[y * w + i] - 0.135) / 0.17)), H = 1 - e * e * (3 - 2 * e);
      O[q] = Math.min(255, Math.min(L / 0.125, 0.75 + 0.75 * H * H) * 128); O[q + 1] = N[p]; O[q + 2] = N[p + 1]; O[q + 3] = H * 255;
    }
    const t = new THREE.DataTexture(O, w, h); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; slim(t);
    U.uPv.value = t; textures.push(t); U.uPvOn.value = 1; } catch (e) { console.warn('路面的卵石贴图没并好：' + e.message); } });

  // ================= 共用的公式 =================
  const FRAG = [
    NZ_GLSL,
    'uniform sampler2D uPv, uPvM; uniform vec4 uPvMO; uniform float uPvOn;',
    'float pvRg = 0.9;',   // 这一点多粗糙（ROUGH 那段用）
    'vec3 pvTn;',   // 这一点的法线往哪边斜（石板座标里；NORMAL 那段转到镜头座标）
    'vec2 pvP;',    // 石板座标（米）
    'vec3 pvN0 = vec3(0.0, 0.0, 1.0);',   // 还没加凹凸的法线（镜头座标）
    'float pvSt = 1.0;',   // 这一点是石头（1）还是缝（0）
    'float pvHash(vec2 p) { return nzH(p); }',
    'float pvNoise(vec2 p) { return nzN(p); }',
    'mat3 pvTBN(vec3 eye, vec3 N, vec2 uv) {',   // 切线座标 → 镜头座标（照 three 的 getTangentFrame）
    '  vec3 q0 = dFdx(eye), q1 = dFdy(eye); vec2 s0 = dFdx(uv), s1 = dFdy(uv);',
    '  vec3 q1p = cross(q1, N), q0p = cross(N, q0);',
    '  vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y;',
    '  float det = max(dot(T, T), dot(B, B)); float sc = det == 0.0 ? 0.0 : inversesqrt(det);',
    '  return mat3(T * sc, B * sc, N);',
    '}',
    // 卵石：uv＝贴图座标、dx dy＝往右 / 往下一个像素差多少、vt＝视线（切线座标）、sz＝一张铺几米。回 x＝深浅、y＝石头几成、zw＝往哪边斜
    //   近看沿视线一步步找石头表面（石头鼓出来、挡住后面的缝）；远了自己淡掉
    'vec4 pvCob(vec2 uv, vec2 dx, vec2 dy, vec3 vt, float sz, float aa) {',
    '  float sh = 1.0, pk = (1.0 - smoothstep(0.006, 0.013, aa * uPxK)) * uPvOn;',
    '  if (pk > 0.01) {',
    '    vec2 st = -vt.xy / max(vt.z, 0.3) * (0.026 * pk / sz), u0 = uv; float h = textureGrad(uPv, uv, dx, dy).a;',
    '    uv = u0 + st * (1.0 - h); h = mix(h, textureGrad(uPv, uv, dx, dy).a, 0.7); uv = u0 + st * (1.0 - h); h = mix(h, textureGrad(uPv, uv, dx, dy).a, 0.6); uv = u0 + st * (1.0 - h);',
    '    sh = mix(1.0, 0.6 + 0.4 * smoothstep(0.0, 0.6, h), pk);',
    '  }',
    '  vec4 c = textureGrad(uPv, uv, dx, dy); float da = length(dx), db = length(dy), be = max(min(da, db), max(da, db) / 8.0), near = (1.0 - smoothstep(0.04, 0.13, be * uPxK)) * uPvOn;',   // be：贴图上真正糊成几成
    '  float k = clamp(c.r * 2.0, 0.4, 1.75); k = mix(k, k * k, 0.35) * sh;',
    '  return vec4(mix(0.98, k, near), mix(0.93, smoothstep(0.32, 0.7, c.a), near), (c.gb * 2.0 - 1.0) * 1.45 * near);',
    '}',
    // 落叶：每 0.55 m 一格，少数格子里有一片；离远了淡掉。rgb＝颜色、a＝盖几成
    'vec4 pvLeaf(vec2 w, float aa, float dens) {',
    '  vec4 o4 = vec4(0.0); float nr = 1.0 - smoothstep(0.012, 0.035, aa * uPxK);',
    '  vec2 q = w / 0.42, id = floor(q), f = fract(q) - 0.5; float h = pvHash(id + 71.0); if (h < dens && nr > 0.01) {',
    '  float a = pvHash(id + 5.0) * 6.283, c = cos(a), s = sin(a); vec2 o = (vec2(pvHash(id + 23.0), pvHash(id + 41.0)) - 0.5) * 0.6, d = mat2(c, -s, s, c) * (f - o) * 0.42; d.x += 6.0 * d.y * d.y;',
    '  float L = 0.034 + 0.026 * pvHash(id + 9.0), y = d.y / L, wd = L * 0.5 * (1.0 - y * y) * (0.85 + 0.15 * sin(y * 17.0)); float m = (1.0 - smoothstep(wd - aa, wd + aa * 0.7, abs(d.x))) * step(abs(y), 1.0);',
    '  float t = pvHash(id + 57.0); vec3 col = t < 0.45 ? vec3(0.30, 0.17, 0.05) : (t < 0.75 ? vec3(0.20, 0.105, 0.04) : vec3(0.17, 0.19, 0.06));',
    '  o4 = vec4(col * (0.7 + 0.5 * smoothstep(0.0, 0.004 + aa, abs(d.x))), m * nr); } return o4;',
    '}',
    // 缝里的东西：干土、湿土、细苔；mo＝苔几成
    'vec3 pvGrout(vec2 w, float mo) { float a = pvNoise(w * 9.0 + 4.0), b = pvNoise(w * 47.0); return mix(vec3(0.088, 0.072, 0.052), vec3(0.052, 0.074, 0.021), clamp(mo, 0.0, 1.0)) * (0.75 + 0.6 * a + 0.7 * b); }',
    // 边界小图：回 x＝离最近的边几米（墙或路边）、y＝沿着边走了几米（5.6 一圈）、z＝离房子几米（最多 2.4）、w＝树冠底下几成；ang＝那条边朝哪
    'float pvNar = 0.0, pvRs = 1.0;',   // 墙和路中间窄窄的一条（不到两米）：整条铺石板，不要夹一小块卵石
    'vec4 pvEdge(vec2 w, out vec2 dir) {',
    `  vec2 u = (w - uPvMO.xy) * uPvMO.z; vec2 iq = step(0.001, u) * step(u, vec2(0.999)); float on = uPvMO.w * iq.x * iq.y;`,
    `  vec4 A = textureLod(uPvM, vec2(u.x, u.y * 0.5), 0.0); vec2 g = floor(u * ${EM.N}.0); vec4 T = texelFetch(uPvM, ivec2(g), 0); float a = T.g * 6.2831853 * ${(255 / 256).toFixed(6)}; dir = vec2(cos(a), sin(a));`,
    `  vec4 e4 = mix(vec4(2.8, 0.0, 9.0, 0.0), vec4(A.r * ${(EM.DMAX - EM.DMIN).toFixed(2)} + ${EM.DMIN.toFixed(2)}, T.b * ${(EM.L * 255 / 256).toFixed(5)} + dot(w - ((g + 0.5) / ${EM.N}.0 / uPvMO.z + uPvMO.xy), dir), A.a * 2.4, 0.0), on); vec4 T2 = textureLod(uPvM, vec2(u.x, clamp(u.y, 0.002, 0.998) * 0.5 + 0.5), 0.0); e4.w = T2.r * on; if (T2.g < 0.5) e4.x = min(e4.x, 3.39); pvNar = on * step(T2.b, 0.5); pvRs = mix(1.0, T2.a, on); return e4; }`,
    // 世界座标的大块色差、水渍：x＝深浅、y＝冷暖（0 暖 1 冷）、z＝湿 / 污几成
    'vec3 pvWeather(vec2 w, float aa) {',
    '  float big = pvNoise(w * 0.05 + 11.0), mid = pvNoise(w * 0.33 + 3.0), f3 = pvNoise(w * 1.3 + 8.0), fx = 1.0 - smoothstep(0.5, 2.5, aa * uPxK);',
    '  float st = pvNoise(w * 0.21 + 40.0) * 0.72 + 0.28 * f3, stain = smoothstep(0.52, 0.74, st), rim = smoothstep(0.045, 0.0, abs(st - 0.55)) * fx;',   // 水干了以后留下的一圈边
    '  return vec3(1.0 + (big - 0.5) * 0.24 + (mid - 0.5) * 0.16 * fx + (f3 - 0.5) * 0.1 * fx - stain * 0.17 - rim * 0.07, big, stain);',
    '}',
  ].join('\n');
  // 一块块的石板（要先宣告 u_faceD / u_faceN）：q＝排石头的座标（米）、dx dy＝q 往右 / 往下一个像素差多少、tx＝贴石面照片的座标（米）、sz＝一块多大、gap＝缝的一半宽、
  //   sg＝错缝几成、jt＝长短乱几成（x 一排里、y 排与排）、per＝绕几块回到开头（圆环、沿墙的石头）、sd＝种子、wear＝磨亮几成
  //   pvS1＝深浅、缝几成、这块的随机数、多粗糙；pvS2＝往哪边斜（q 座标）、冷暖、离缝几米
  const stoneGLSL = (lite) => [
    'vec4 pvS1, pvS2; vec2 pvS3;',
    lite ? '' : 'vec3 pvCut(float v, float sd, float J, float per) {',   // 把一条线切成长短不一的一段段：回 第几段、这一段的头、尾
    lite ? '' : '  float i = floor(v + 0.5), b = i + (nzH(vec2(mod(i, per), sd)) - 0.5) * J; return v >= b ? vec3(i, b, i + 1.0 + (nzH(vec2(mod(i + 1.0, per), sd)) - 0.5) * J) : vec3(i - 1.0, i - 1.0 + (nzH(vec2(mod(i - 1.0, per), sd)) - 0.5) * J, b); }',
    'void pvStone(vec2 q, vec2 dx, vec2 dy, vec2 tx, vec2 sz, float gap, float sg, vec2 jt, float per, float sd, float wear) {',
    '  vec2 px = abs(dx) + abs(dy); float ap = max(px.x, px.y), n5 = 1.0 - smoothstep(0.02, 0.07, ap * uPxK), n9 = 1.0 - smoothstep(0.003, 0.008, ap * uPxK);',
    lite ? '  float ru = floor(q.y / sz.y), u = q.x / sz.x, rr = ru + 2.0; vec3 R = vec3(ru, ru, ru + 1.0);' : '  vec3 R = pvCut(q.y / sz.y, 7.0 + sd, jt.y, 289.0); float rr = mod(R.x, 97.0), u = q.x / sz.x + sg * (0.5 * mod(R.x, 2.0) + 0.3 * nzH(vec2(rr, sd)));',
    lite ? '  float cu = floor(u); vec3 C = vec3(cu, cu, cu + 1.0); vec2 id = vec2(mod(cu, per), rr + sd * 5.0);' : '  vec3 C = pvCut(u, rr * 3.0 + sd + 31.0, jt.x, per); vec2 id = vec2(mod(C.x, per), rr + sd * 5.0);',
    '  float rnd = nzH(id + vec2(13.0, 7.0)), r2 = nzH(id + vec2(5.0, 117.0)), r3 = nzH(id + vec2(171.0, 53.0));',
    '  vec2 lo = vec2(u - C.y, q.y / sz.y - R.y) * sz, hi = vec2(C.z - u, R.z - q.y / sz.y) * sz, e = min(lo, hi), sn = vec2(lo.x < hi.x ? -1.0 : 1.0, lo.y < hi.y ? -1.0 : 1.0);',
    // 离缝几米（四角磕圆的方块）：边上有点歪，少数地方磕掉一口
    '  float rc = 0.02 + 0.035 * r2; vec2 o = rc - e; float d = rc - (length(max(o, 0.0)) + min(max(o.x, o.y), 0.0)); vec2 gd = o.x > 0.0 && o.y > 0.0 ? normalize(o) : (o.x > o.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0));',
    lite ? '  float nA = pvNoise(tx * 6.0 + rnd * 50.0), nB = 0.5, chip = 0.0;' : '  float nA = pvNoise(tx * 6.0 + rnd * 50.0), nB = n5 > 0.0 ? pvNoise(tx * 25.0 + 9.0) : 0.5, chip = smoothstep(0.7, 0.95, nA * 0.75 + nB * 0.25) * r3 * r3 * 0.05;',
    '  d += (nA - 0.5) * 0.014 + (nB - 0.5) * 0.009 * n5 - chip * n5;',
    '  float w = gap * (0.55 + 0.9 * pvNoise(tx * 1.9 + 21.0)), aa = dot(px, gd), f = 0.5 * aa + 0.0016, jn = (1.0 - smoothstep(w - f, w + f, d)) * min(1.0, 2.6 * w / (aa + w));',
    '  float bv = (1.0 - smoothstep(w * 0.6, w + 0.016 + 0.012 * r3, d)) * (1.0 - smoothstep(0.012, 0.05, aa * uPxK)), sf = (1.0 - smoothstep(w, w + 0.085, d)) * (1.0 - smoothstep(0.05, 0.2, aa * uPxK));',
    '  vec2 g = gd * sn * (bv * 0.8 + sf * 0.13) + (vec2(r2, r3) - 0.5) * 0.05;',   // 每块石头自己也歪一点点：太阳斜斜照过来，一块亮一块暗
    '  float fresh = step(0.94, r2), k = 0.86 + 0.28 * rnd; k *= mix(1.0, 1.16, fresh) * (r2 < 0.06 ? 0.8 : 1.0);',
    // 石面：真的石头照片，每块转 0 / 90 / 180 / 270 度、取不同的一角
    lite ? '  vec2 tp = tx / 1.55 + vec2(rnd * 7.31, r2 * 5.17), tX = dx / 1.55, tY = dy / 1.55;' : '  float qd = floor(r3 * 4.0) * 1.5707963, c = cos(qd), s = sin(qd); mat2 M = mat2(c, s, -s, c); vec2 tp = M * tx / 1.55 + vec2(rnd * 7.31, r2 * 5.17), tX = M * dx / 1.55, tY = M * dy / 1.55;',
    '  vec3 fc = textureGrad(u_faceD, tp, tX, tY).rgb; vec2 fn = textureGrad(u_faceN, tp, tX, tY).xy * 2.0 - 1.0; float L = clamp(dot(fc, vec3(0.2126, 0.7152, 0.0722)) / 0.2825, 0.25, 1.7);' + (lite ? '' : ' fn = fn * M;'),
    '  L = r3 > 0.8 ? L : max(L, 0.7 + 0.26 * L); k *= mix(1.0, L, 0.9 - 0.25 * wear); vec2 g3 = fn * (r3 > 0.8 ? 0.6 : 0.42) * (1.0 - 0.55 * wear);',
    // 凿痕：三成多的石头看得到一道道斜斜的凿子印（磨亮的地方磨平了）
    lite ? '' : '  if (n9 > 0.0) { k *= 1.0 - 0.34 * n9 * smoothstep(0.7, 0.86, pvNoise(tx * 61.0 + 7.0)) * (1.0 - 0.5 * wear); if (rnd > 0.6) { vec2 cd = r3 > 0.5 ? vec2(0.8, 0.6) : vec2(-0.6, 0.8); float ph = dot(tx, cd) * 168.0 + 5.0 * nA, am = n9 * (1.0 - 0.7 * wear) * smoothstep(0.35, 0.65, pvNoise(tx * 3.1 + 60.0)); g3 += cd * cos(ph) * 0.13 * am; k *= 1.0 + 0.06 * sin(ph) * am; } }',
    lite ? '' : '  k *= 1.0 + (pvNoise(tx * 210.0) + pvNoise(tx.yx * 97.0) - 1.0) * 0.16 * (1.0 - smoothstep(0.0012, 0.005, ap * uPxK));',   // 花岗岩的颗粒
    '  k *= (1.0 + 0.1 * sf * (1.0 - bv)) * (1.0 - 0.3 * bv * (1.0 - 0.5 * wear)) * (1.0 - 0.32 * smoothstep(0.0, 0.03, chip) * n5 * sf);',   // 边缘踩得亮一点、贴着缝的那一圈积灰
    '  pvS1 = vec4(k, jn, rnd, clamp(mix(0.82, 0.46, wear) + 0.13 * smoothstep(0.008, 0.07, ap * uPxK) + (0.5 - rnd) * 0.14 + 0.16 * (1.0 - L) + 0.5 * bv, 0.2, 1.0)); pvS2 = vec4(g * (1.0 - jn), r3, d); pvS3 = g3 * (1.0 - jn);',
    '}',
  ].join('\n');
  const STONE = stoneGLSL(false), STONE1 = stoneGLSL(true);
  const FDECL = 'uniform sampler2D u_faceD;\nuniform sampler2D u_faceN;\n';
  const TINT = 'mix(vec3(1.045, 1.0, 0.925), vec3(0.955, 1.0, 1.06), ';   // 一块偏暖、一块偏冷

  // ================= 路面 =================
  const ROAD = [
    '{',
    '  pvTn = vec3(0.0); pvN0 = normalize(vNormal);',
    '  float s = vRoad.x, t = vRoad.y, kind = floor(vRoad.z), at = max(0.0, abs(t) + (vRoad.z - kind - 0.3) * 10.0), sg = t < 0.0 ? -1.0 : 1.0; bool riser = vRoad.w < -0.5, tread = vRoad.w > 0.002;',
    '  vec2 p = riser ? vec2(t, vPW2.y) : vec2(t, s); pvP = p;',   // 踢面是直的：花纹照高度排
    '  vec2 dx = dFdx(p), dy = dFdy(p); float aa = max(abs(dx.x) + abs(dy.x), abs(dx.y) + abs(dy.y)), wW = fwidth(vRoad.w);',
    '  float fade = 1.0 - smoothstep(0.12, 0.45, aa * uPxK), thin = 1.0 - smoothstep(0.2, 0.6, abs(dx.x) + abs(dy.x));',
    '  mat3 tb = pvTBN(-vViewPosition, pvN0, p); vec3 vv = normalize(vViewPosition), vt = vec3(dot(vv, normalize(tb[0])), dot(vv, normalize(tb[1])), dot(vv, tb[2]));',
    '  float hw = kind < 0.5 ? 8.0 : (kind < 1.5 ? 2.5 : (kind < 2.5 ? 3.5 : (kind < 3.5 ? 1.5 : 5.0))), n1 = pvNoise(vPW2.xz * 0.8 + 7.0) * 0.6 + pvNoise(vPW2.xz * 3.1) * 0.4;',
    // 哪一条石头：先挑好「多大、怎么排、什么颜色」，最后才画一次（着色器编得快）
    '  const vec3 SLATE = vec3(0.195, 0.205, 0.225), GOLD = vec3(0.50, 0.31, 0.075), SLAB = vec3(0.402, 0.368, 0.312), KERB = vec3(0.392, 0.364, 0.314), COOL = vec3(0.385, 0.368, 0.340), WARM = vec3(0.400, 0.362, 0.300);',
    '  bool cob = false, along = true; float a0 = 0.0, edge = 9.0, stg = 1.0, sd = 1.0, gap = 0.0046, wear = 0.0, inl = 0.0; vec2 sz = vec2(1.15, 0.72), jt = vec2(0.55, 0.3); vec3 col = SLAB;',
    '  wear = (1.0 - smoothstep(0.3, 0.72, at / hw)) * (0.55 + 0.45 * smoothstep(0.35, 0.6, n1));',   // 走得最多的是路中间
    '  if (kind < 0.5) {',   // ---- 主街（半宽 8 m）----
    '    edge = min(min(abs(at - 2.1), abs(at - 2.42)), min(abs(at - 5.75), min(abs(at - 6.1), abs(at - 6.38))));',
    '    if (at < 2.1) along = false;',
    '    else if (at < 2.42) { a0 = 2.1; sz = vec2(0.8, 0.32); col = SLATE; inl = 1.0; sd = 2.0; }',   // 蓝灰嵌石带
    '    else if (at < 5.75) { cob = true; col = COOL; }',   // 卵石车道
    '    else if (at < 6.1) { a0 = 5.75; sz = vec2(0.6, 0.35); col = COOL * mix(1.0, 0.78, thin); sd = 3.0; }',   // 排水沟
    '    else if (at < 6.38) { a0 = 6.1; sz = vec2(1.3, 0.28); col = KERB; sd = 4.0; }',   // 路缘石
    '    else { a0 = 6.38; sz = vec2(0.92, 0.60); jt = vec2(0.5, 0.2); sd = 5.0; wear = 0.45 * smoothstep(0.35, 0.65, n1); }',   // 人行道
    '  } else if (kind < 1.5) {',   // ---- 横街（半宽 2.5 m）----
    '    edge = abs(at - 1.95); if (at < 1.95) { cob = true; col = WARM; } else { a0 = 1.95; sz = vec2(0.92, 0.55); col = KERB; sd = 6.0; }',
    '  } else if (kind < 2.5) {',   // ---- 湖滨街（半宽 3.5 m）----
    '    edge = abs(at - 3.0); if (at < 3.0) { along = false; sz = vec2(0.96, 0.64); sd = 7.0; } else { a0 = 3.0; sz = vec2(0.8, 0.5); col = SLATE; inl = 1.0; sd = 8.0; }',
    '  } else if (kind < 3.5) {',   // ---- 台阶巷（半宽 1.5 m）----
    '    edge = abs(at - 1.2); if (at < 1.2) { cob = true; col = WARM * 1.05; } else { a0 = 1.2; sz = vec2(0.7, 0.3); col = KERB; sd = 9.0; }',
    '  } else {',                   // ---- 天阶（半宽 5 m）----
    '    edge = min(min(abs(at - 4.1), abs(at - 4.42)), abs(s - 0.4)); if (at > 4.1 && at < 4.42) { a0 = 4.1; sz = vec2(1.0, 0.32); col = SLATE; inl = 1.0; sd = 11.0; } else { along = false; sz = vec2(1.15, 0.5); sd = 10.0; }',
    '    if (s < 0.4) { along = false; sz = vec2(1.0, 0.4); jt = vec2(0.4, 0.0); col = SLATE; inl = 1.0; sd = 12.0; }',   // 跟主街接的门槛石带
    '  }',
    '  if (along) { jt.y = kind < 0.5 && at > 6.38 ? 0.2 : 0.0; if (jt.y == 0.0) { jt.x = 0.35; stg = 0.0; } }',
    // 梯级：一级一条整的石踏步。id＝第几级、D＝踏面多深、dn / db＝离前沿 / 离里面那个角几米
    '  bool one = false; float stp = 0.0, dn = 9.0, db = 9.0, sid = 0.0;',
    '  if (riser || tread) { stp = 1.0; sid = riser ? floor(s * 7.0 + 0.5) : floor(vPW2.y * 6.06 + 0.5); float D = vRoad.w > 0.9995 ? 0.3 : clamp((abs(dx.y) + abs(dy.y)) / max(wW, 1e-5), 0.2, 3.0); if (tread) { dn = (1.0 - vRoad.w) * D; db = vRoad.w * D; }',
    '    if (inl < 0.5) { col = mix(SLAB, KERB, 0.4); if (!(tread && D > 0.9)) { one = true; cob = false; along = false; sd = 14.0; sz = vec2(1.35, 9.0); jt = vec2(0.5, 0.0); stg = 0.0; edge = 9.0; } } else if (riser) { one = true; along = false; sz = vec2(9.0); jt = vec2(0.0); }',
    '    wear = tread && one ? (1.0 - smoothstep(0.25, 0.85, at / hw)) * (1.0 - 0.6 * smoothstep(0.05, 0.3, dn)) : (riser ? 0.0 : wear); }',
    '  vec2 g; float k, mo = 0.0; vec3 tint = vec3(1.0);',
    '  if (cob) {',
    '    float cz = kind < 0.5 ? 2.5 : (kind < 2.5 ? 2.55 : 2.0); vec4 c = pvCob(p / cz, dx / cz, dy / cz, vt, cz, aa); k = c.x * 1.12; pvSt = c.y; g = c.zw;',
    '    float ph = pvNoise(p * 0.9 / cz * 3.1 + 5.0), hh = pvNoise(p * 2.3 + 33.0); k *= 0.84 + 0.32 * ph; tint = ' + TINT + 'hh); pvRg = mix(0.95, mix(0.74, 0.5, wear), pvSt) + 0.1 * (1.0 - k); g *= 1.0 - 0.35 * wear;',
    '  } else {',
    '    vec2 q = along ? vec2(s, jt.y == 0.0 ? min(at - a0, sz.y - 0.045) : at - a0) : p, qx = along ? vec2(dx.y, dx.x * sg) : dx, qy = along ? vec2(dy.y, dy.x * sg) : dy; if (one) q = vec2(p.x + 17.3 * nzH(vec2(sid, 3.0)), sz.y * 0.5);',
    '    pvStone(q, qx, qy, along ? vec2(s, t * sg) : p, sz, gap, stg, jt, 289.0, sd + (one ? mod(sid, 13.0) : 0.0), wear);',
    '    k = pvS1.x; pvSt = 1.0 - pvS1.y; pvRg = pvS1.w; pvS2.xy += pvS3; g = along ? vec2(pvS2.y * sg, pvS2.x) : pvS2.xy; tint = ' + TINT + 'pvS2.z);',
    '    if (inl > 0.5) { col = mix(COOL, col, thin); pvRg -= 0.1; }',
    '  }',
    '  col *= k * tint;',
    '  if (kind < 0.5 && at < 0.75 && stp < 0.5) {',   // 每 12 m 一个菱形嵌片（铜边嵌深蓝灰石）
    '    float sm = mod(s + 6.0, 12.0) - 6.0, dd = at / 0.66 + abs(sm), wd = aa * 1.5 + 0.004, dm = 1.0 - smoothstep(1.0 - wd, 1.0 + wd, dd), rim = smoothstep(0.86 - wd, 0.86 + wd, dd), dot2 = 1.0 - smoothstep(0.2 - wd, 0.2 + wd, dd), mt = max(rim, dot2);',
    '    col = mix(col, mix(SLATE * (0.7 + 0.5 * k), GOLD * (0.55 + 0.6 * k), mt), dm); pvRg = mix(pvRg, mix(0.5, 0.36, mt), dm); }',
    '  pvSt *= mix(1.0, 0.25, (1.0 - smoothstep(0.004, 0.006 + aa * 0.8, edge)) * min(1.0, 0.03 / (aa + 0.006)));',   // 两种铺法交界那条缝
    // 踏步：前沿磨圆磨亮、踩凹，里面的角积土长苔，少数几级缺一角；踢面暗一截
    '  if (stp > 0.5) {',
    '    col *= (0.82 + 0.36 * nzH(vec2(sid, 11.0))) * ' + TINT + 'nzH(vec2(sid, 19.0)));',
    '    if (riser) { float ur = clamp(-1.0 - vRoad.w, 0.0, 1.0), rn = pvNoise(vec2(t * 2.3, sid * 3.7 + 1.0)), rf = pvNoise(vec2(t * 11.0, sid * 5.1)), top = smoothstep(0.86 - 0.3 * smoothstep(0.55, 0.85, rn * 0.7 + rf * 0.3), 1.0, ur);',
    '      col *= (0.68 + 0.24 * pvNoise(vec2(t * 0.7, sid))) * (0.66 + 0.34 * smoothstep(0.0, 0.35, ur)); col *= 1.0 + 0.5 * top * (1.0 - smoothstep(0.2, 0.5, aa / 0.14 * uPxK)); g.y += 0.55 * top; pvRg = 0.95; mo += 0.7 * (1.0 - smoothstep(0.0, 0.12 + 0.25 * rf, ur)); pvSt *= 1.0 - 0.75 * (1.0 - smoothstep(0.02, 0.1 + 0.12 * rf, ur)); mo += 0.35 * smoothstep(0.5, 0.95, at / hw); float br = smoothstep(0.55, 0.8, pvNoise(vec2(t * 1.3 + sid * 7.0, vPW2.y * 5.0)) ); col = mix(col, pvGrout(p, 0.75) * 1.3, br * (0.2 + 0.5 * smoothstep(0.4, 0.9, at / hw)) * fade); }',
    '    else { float cn = pvNoise(vec2(t * 2.3, sid * 3.7)), cf = pvNoise(vec2(t * 9.0, sid * 5.1)), bite = smoothstep(0.72, 0.84, cn * 0.7 + cf * 0.3) * 0.06, br = 1.0 - smoothstep(bite - 0.012, bite + 0.004 + aa, dn), nz = 1.0 - smoothstep(0.0, 0.075, dn);',
    '      col *= 1.0 + 0.2 * nz * (1.0 - br) - 0.38 * br; pvRg = mix(pvRg, 0.4, nz * (1.0 - br) * 0.8); g.y += 0.1 * smoothstep(0.35, 0.0, dn) * wear * sign(dFdx(vRoad.w) * dx.y + dFdy(vRoad.w) * dy.y);',
    '      float dt = 1.0 - smoothstep(0.015, 0.05 + 0.11 * cf, db); mo += dt * 0.8; pvSt *= 1.0 - 0.85 * dt * (0.4 + 0.6 * smoothstep(0.15, 0.7, at / hw)); col *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.3, db)); }',
    '  }',
    '  vec3 wz = pvWeather(vPW2.xz, aa); vec2 ed2; vec4 em = pvEdge(vPW2.xz, ed2);',
    '  float ed = smoothstep(0.5, 1.0, at / hw) * (riser ? 0.0 : 1.0), dmp = (1.0 - smoothstep(0.0, 1.3, em.z + (n1 - 0.5) * 1.2)), nM = pvNoise(vPW2.xz * 0.45 + 77.0) * 0.65 + n1 * 0.35;',
    '  mo += smoothstep(0.42, 0.7, nM + 0.25 * ed + 0.3 * dmp);',
    '  col *= wz.x * (1.0 - 0.2 * ed * (0.4 + 0.9 * n1)) * (1.0 - 0.3 * dmp);',
    '  float enc = smoothstep(0.55, 0.85, pvNoise(vPW2.xz * 6.0) * 0.5 + 0.5 * mo) * (1.0 - smoothstep(0.0, 0.5, pvSt - 0.5)) ;',
    '  diffuseColor.rgb = mix(pvGrout(vPW2.xz, mo) * mix(1.6, 1.0, fade), col, pvSt * (1.0 - 0.4 * enc));',
    '  if (!riser) diffuseColor.rgb *= mix(0.22, 1.0, smoothstep(0.45, 0.8, abs(dot(pvN0, viewMatrix[1].xyz))));',   // 路边往下垂的那一圈侧面（一公分宽）：压暗，不然太阳一照变成一条白线
    '  pvTn.xy = g * fade; pvRg = mix(0.97, pvRg, pvSt);',
    // 没干的水印：低处、阴的地方
    '  float wet = smoothstep(0.62, 0.8, pvNoise(vPW2.xz * 0.23 + 13.0) * 0.72 + 0.28 * n1 + 0.12 * dmp) * (riser ? 0.0 : 1.0) * (1.0 - smoothstep(0.3, 1.2, aa * uPxK));',
    '  diffuseColor.rgb *= 1.0 - 0.34 * wet; pvRg = mix(pvRg, 0.3, wet * 0.75);',
    '  { vec4 lf = pvLeaf(vPW2.xz, aa, 0.012 + 0.09 * ed * smoothstep(0.35, 0.7, pvNoise(vPW2.xz * 0.35 + 90.0)) + 0.3 * em.w * em.w + 0.2 * stp * (1.0 - smoothstep(0.05, 0.2, db))) * (riser ? 0.0 : 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, lf.rgb, lf.a); pvTn.xy *= 1.0 - lf.a; pvRg = mix(pvRg, 0.8, lf.a); }',
    '}',
  ].join('\n');

  // ================= 地面上铺石头的那几块 =================
  // pos＝世界座标的 varying，kv＝几成是石头（0~1），face＝这种材质有没有石头面的照片（有才画收边石、石带）
  const terrain = (pos, kv, face = true) => [
    '{',
    `  pvP = ${pos}.xz; pvTn = vec3(0.0); pvN0 = normalize(vNormal); float kP = clamp(${kv}, 0.0, 1.0);`,
    '  vec2 dx = dFdx(pvP), dy = dFdy(pvP); mat3 tb = pvTBN(-vViewPosition, pvN0, pvP);',
    '  if (kP > 0.003) {',
    '    float aa = max(abs(dx.x) + abs(dy.x), abs(dx.y) + abs(dy.y)), fade = 1.0 - smoothstep(0.12, 0.45, aa * uPxK); vec2 ed; vec4 em = pvEdge(pvP, ed);',
    '    float n1 = pvNoise(pvP * 0.8 + 7.0) * 0.6 + pvNoise(pvP * 3.1) * 0.4; vec3 wz = pvWeather(pvP, aa), col; vec2 g; float k, mo = 0.0, fan = smoothstep(3.84, 3.86, em.x);',
    '    float bw = em.z < em.x + 0.25 ? 0.42 : 0.30; bool rim = (em.x < bw || pvNar > 0.5) && em.x > -1.12, band = em.x > 3.40 && em.x < 3.85;',
    face ? '    if (rim || band) {' : '    if (false) {',
    face ? [
      '      vec2 nr = vec2(-ed.y, ed.x); float w = band ? 0.45 : (pvNar > 0.5 ? 1.35 : bw), ex = pvRs > 0.5 ? em.x : max(em.x, 0.085);',
      '      vec2 qe = vec2(em.y, band ? em.x - 3.40 : ex); pvStone(qe, dx, dy, pvP, vec2(0.7, w), 0.006, 0.0, vec2(0.0), 8.0, band ? 23.0 : 21.0, 0.25);',
      `      k = pvS1.x; pvSt = 1.0 - pvS1.y; pvRg = pvS1.w; g = ed * pvS2.x + nr * pvS2.y + pvS3; col = (band ? vec3(0.292, 0.277, 0.250) : vec3(0.335, 0.308, 0.264)) * (1.0 - 0.82 * smoothstep(-0.14, -0.08, ex) * (1.0 - smoothstep(0.035, 0.08, ex))) * ${TINT}pvS2.z);`,
    ].join('\n') : '      col = vec3(0.3); k = 1.0; g = vec2(0.0);',
    '    } else {',
    // 卵石：靠房子、小地方一片一片换方向（九米左右一片，边上弯弯的），大空地里面铺成一道道弧
    '      vec2 pw = pvP + 2.2 * vec2(pvNoise(pvP * 0.13), pvNoise(pvP * 0.13 + 50.0)), cu = pw / 9.0, ci = floor(cu), cf = min(fract(cu), 1.0 - fract(cu)) * 9.0; float h = nzH(ci + 3.0), h2 = nzH(ci + 91.0), seam = min(cf.x, cf.y);',
    '      float an = fan > 0.5 ? 0.42 : floor(h * 6.0) * 0.5236 + 0.2, cs = cos(an), sn = sin(an), sz = fan > 0.5 ? 1.55 : mix(1.45, 2.0, h2); mat2 R = mat2(cs, sn, -sn, cs); vec2 q = R * pvP, qx = R * dx, qy = R * dy; float sl = 0.0;',
    '      if (fan > 0.5) { float X = (fract(q.x / 2.6 + 0.5) - 0.5) * 2.6, A = sqrt(6.4 - X * X); sl = X / A; q.y -= A; qx.y += qx.x * sl; qy.y += qy.x * sl; h2 = 0.5; seam = 9.0; }',
    '      vec3 vv = normalize(vViewPosition); vec2 v2 = R * vec2(dot(vv, normalize(tb[0])), dot(vv, normalize(tb[1]))); v2.y += v2.x * sl; vec4 c = pvCob(q / sz + h * 7.0 * (1.0 - fan), qx / sz, qy / sz, vec3(v2, dot(vv, tb[2])), sz, aa);',
    '      k = c.x; pvSt = c.y; vec2 gq = vec2(c.z + c.w * sl, c.w); g = gq * R;',
    '      float ph = pvNoise(q * 3.4 / sz + 5.0), hh = pvNoise(q * 2.2 + 33.0); k *= 0.8 + 0.4 * ph; col = mix(vec3(0.352, 0.318, 0.264), vec3(0.318, 0.302, 0.274), h2) * (0.9 + 0.22 * h) * ' + TINT + 'hh);',
    '      pvRg = mix(0.95, 0.7 - 0.14 * smoothstep(0.4, 0.65, n1), pvSt); pvSt *= 1.0 - 0.6 * (1.0 - smoothstep(0.02, 0.03 + aa, seam)) * min(1.0, 0.04 / (aa + 0.005));',
    face ? '      { float eb = min(min(abs(em.x - bw), abs(em.x - 3.40)), abs(em.x - 3.85)); pvSt *= 1.0 - 0.7 * (1.0 - smoothstep(0.006, 0.012 + aa, eb)) * min(1.0, 0.03 / (aa + 0.005)); }' : '',
    '    }',
    // 墙脚返潮、长苔；树下有土和落叶
    '    float dmp = 1.0 - smoothstep(0.0, 1.1, em.z + (n1 - 0.5) * 1.1), nM = pvNoise(pvP * 0.45 + 77.0) * 0.65 + n1 * 0.35, dirt = em.w * smoothstep(0.35, 0.75, pvNoise(pvP * 1.1 + 15.0) * 0.6 + 0.4 * pvNoise(pvP * 5.2) + 0.25 * em.w);',
    '    mo += smoothstep(0.4, 0.7, nM + 0.35 * dmp + 0.2 * em.w); col *= k * wz.x * (1.0 - 0.34 * dmp) * (1.0 - 0.16 * em.w); pvSt *= 1.0 - 0.55 * dirt; pvRg = mix(pvRg, pvRg * 0.8, dmp);',
    '    float mt = smoothstep(0.6, 0.82, nM * 0.55 + 0.45 * pvNoise(pvP * 7.0) + 0.3 * dmp) * fade * (0.35 + 0.65 * dmp);',   // 石面上的一片片薄苔
    '    col = mix(col, vec3(0.085, 0.105, 0.038) * (0.6 + 0.6 * k), 0.6 * mt);',
    '    col = mix(pvGrout(pvP, mo) * mix(1.7, 1.0, fade), col, pvSt); g *= fade; float rg = mix(0.97, pvRg, pvSt);',
    '    float wet = smoothstep(0.66, 0.82, pvNoise(pvP * 0.23 + 13.0) * 0.72 + 0.28 * n1 + 0.14 * dmp) * (1.0 - smoothstep(0.3, 1.2, aa * uPxK)); col *= 1.0 - 0.32 * wet; rg = mix(rg, 0.34, wet * 0.65);',
    '    { vec4 lf = pvLeaf(pvP + 3.7, aa, 0.015 + 0.06 * smoothstep(0.45, 0.75, pvNoise(pvP * 0.35 + 90.0)) + 0.12 * dmp + 0.42 * em.w); col = mix(col, lf.rgb, lf.a); g *= 1.0 - lf.a; rg = mix(rg, 0.85, lf.a); }',
    '    diffuseColor.rgb = mix(diffuseColor.rgb, col, kP); pvTn.xy = g * kP; pvRg = mix(0.95, rg, kP); pvSt = mix(1.0, pvSt, kP);',
    '  } else pvRg = 0.95;',
    '}',
  ].join('\n');
  // 别的文件做的平台（水门前的石板台、城堡两层广场）朝上的面：铺一样的卵石，跟街道接得上
  const flat = (m) => {
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r); Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vFW;').replace('#include <project_vertex>', '#include <project_vertex>\nvFW = vec4((modelMatrix * vec4(transformed, 1.0)).xyz, normalize(mat3(modelMatrix) * objectNormal).y);');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFW;\n' + FRAG)
        .replace('#include <color_fragment>', '#include <color_fragment>\n float kF = smoothstep(0.9, 0.97, vFW.w);\n' + terrain('vFW', 'kF', false))
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (kF > 0.01) normal = normalize(pvTBN(-vViewPosition, pvN0, pvP) * vec3(pvTn.xy, 1.0));');
    };
    const key = m.customProgramCacheKey ? m.customProgramCacheKey() : ''; m.customProgramCacheKey = () => key + '|flat2';
    return m;
  };
  const ROUGH = '#include <roughnessmap_fragment>\nroughnessFactor = pvRg;';
  const NORMAL = '#include <normal_fragment_maps>\nnormal = normalize(pvTBN(-vViewPosition, normal, pvP) * vec3(pvTn.xy, 1.0));';
  // ---------- 石墙、路缘石、矮墙（2026-12-22 道路全部重做）----------
  // aWu＝[沿墙几米, 高几米 / 宽几米, 哪种石头（0 墙身的石块 / 1 磨平的石条）, 离墙脚几米]
  //   墙身：扫描的石墙贴图（castle_stone，CC0，只引用）——拿它的明暗、凹凸、粗糙度，颜色压成我们的暖灰石灰岩；两种大小叠着，看不出重复
  //   石条：一米左右一根，缝、倒角、磨损；墙脚返潮发暗长青苔，压顶下面有雨水冲下来的竖痕
  const wall = (m, night) => {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, FACE);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 aWu;\nvarying vec4 vWu;\nvarying vec3 vWP;\nvarying vec3 vWN;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWu = aWu; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec4 vWu;\nvarying vec3 vWP;\nvarying vec3 vWN;\n' + FDECL + FRAG + '\n' + STONE)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + WALL_COLOR)
        .replace('#include <roughnessmap_fragment>', ROUGH)
        .replace('#include <normal_fragment_maps>', NORMAL);
      if (night) night(sh, 'vWP');
    };
    m.customProgramCacheKey = () => 'road-wall-3';
    return m;
  };
  // ---------- 边界小图：每一格记「离最近的墙或路边几米、那条边朝哪、沿着边走了几米」；下半张记树冠盖到几成 ----------
  //   T＝terrace.js（路的取样点）、houses＝房子、trees＝树。约 60 毫秒
  let EDGE = null;
  function edgeCalc(T, houses, trees) {   // 只算数字（bake.js 会存起来）→ { O 每格四个数, ox, oz, span }
    const N = EM.N, { DMAX, DMIN, L } = EM; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const h of houses) { x0 = Math.min(x0, h.x); x1 = Math.max(x1, h.x); z0 = Math.min(z0, h.z); z1 = Math.max(z1, h.z); }
    const span = Math.max(x1 - x0, z1 - z0) + 60, ox = (x0 + x1 - span) / 2, oz = (z0 + z1 - span) / 2, c = span / N, ic = 1 / c, D = new Float32Array(N * N).fill(DMAX), O = new Uint8Array(N * N * 8), RS = new Uint8Array(N * N).fill(255), TAU = Math.PI * 2;
    const put = (k, d, ex, ez, al) => { D[k] = d; const p = k * 4; let a = Math.atan2(ez, ex) / TAU; a -= Math.floor(a); O[p + 1] = Math.round(a * 256) & 255; al /= L; al -= Math.floor(al); O[p + 2] = al * 255.99; };
    for (let k = 0; k < N * N; k++) O[k * 4 + 3] = 255;
    const R0 = DMAX + 0.3;
    for (const h of houses) {
      const cs = Math.cos(h.yaw), sn = Math.sin(h.yaw), hw = h.w / 2, hd = h.d / 2, ex = Math.abs(cs) * hw + Math.abs(sn) * hd + R0, ez = Math.abs(sn) * hw + Math.abs(cs) * hd + R0;
      const i0 = Math.max(0, Math.floor((h.x - ex - ox) * ic)), i1 = Math.min(N - 1, Math.ceil((h.x + ex - ox) * ic)), j0 = Math.max(0, Math.floor((h.z - ez - oz) * ic)), j1 = Math.min(N - 1, Math.ceil((h.z + ez - oz) * ic));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = ox + (i + 0.5) * c - h.x, dz = oz + (j + 0.5) * c - h.z, u = dx * cs + dz * sn, v = -dx * sn + dz * cs, au = Math.abs(u) - hw, av = Math.abs(v) - hd; if (au > R0 || av > R0) continue;
        const d = Math.max(au, av), k = j * N + i, q = Math.max(0, Math.min(255, ((au > 0 && av > 0 ? Math.sqrt(au * au + av * av) : d) / 2.4) * 255));   // d＝转角直直地拐（石头才排得整齐） if (q < O[k * 4 + 3]) O[k * 4 + 3] = q; if (d >= D[k]) continue;
        let nx, nz; if (au > av) { const s = u < 0 ? -1 : 1; nx = cs * s; nz = sn * s; } else { const s = v < 0 ? -1 : 1; nx = -sn * s; nz = cs * s; }
        put(k, d, nz, -nx, dx * nz - dz * nx); RS[k] = 255;
      }
    }
    const { SX, SZ, STX, STZ, SS, SROAD, SLEG } = T.S;
    for (let a = 0; a < SX.length - 1;) {
      let b = a + 1; if (SROAD[b] !== SROAD[a] || SLEG[b] !== SLEG[a]) { a = b; continue; }
      while (b + 1 < SX.length && b < a + 8 && SROAD[b + 1] === SROAD[a] && SLEG[b + 1] === SLEG[a] && STX[b + 1] * STX[a] + STZ[b + 1] * STZ[a] > 0.99985) b++;   // 直的一段合成一截算
      const half = T.RD[SROAD[a]].half, lx = SX[b] - SX[a], lz = SZ[b] - SZ[a], len = Math.hypot(lx, lz); if (len < 1e-4) { a = b; continue; } const tx = lx / len, tz = lz / len, r = half + R0;
      const up = [0, 0]; for (let q = 0; q < 2; q++) for (const f of [0.15, 0.5, 0.85]) { const s = q ? 1 : -1, mx = SX[a] + lx * f, mz = SZ[a] + lz * f, yr = T.roadY(mx - tz * s * (half - 0.06), mz + tx * s * (half - 0.06)); if (yr !== null && yr - T.topY(mx - tz * s * (half + 0.18), mz + tx * s * (half + 0.18)) > 0.045) up[q] = 255; }
      const i0 = Math.max(0, Math.floor((Math.min(SX[a], SX[b]) - Math.abs(tz) * r - 1 - ox) * ic)), i1 = Math.min(N - 1, Math.ceil((Math.max(SX[a], SX[b]) + Math.abs(tz) * r + 1 - ox) * ic)), j0 = Math.max(0, Math.floor((Math.min(SZ[a], SZ[b]) - Math.abs(tx) * r - 1 - oz) * ic)), j1 = Math.min(N - 1, Math.ceil((Math.max(SZ[a], SZ[b]) + Math.abs(tx) * r + 1 - oz) * ic)), ks = (SS[b] - SS[a]) / len;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const dx = ox + (i + 0.5) * c - SX[a], dz = oz + (j + 0.5) * c - SZ[a], t = dx * tx + dz * tz; if (t < -0.6 || t > len + 0.6) continue; const u = -dx * tz + dz * tx, d = Math.abs(u) - half, k = j * N + i; if (d >= D[k]) continue; const s = u < 0 ? -1 : 1; put(k, d, s * tx, s * tz, s * (SS[a] + t * ks)); RS[k] = up[s > 0 ? 1 : 0];
      }
      a = b;
    }
    for (let k = 0, H3 = N * N * 4 + 3; k < N * N; k++) { O[k * 4] = Math.max(0, Math.min(255, ((D[k] - DMIN) / (DMAX - DMIN)) * 255 + 0.5)); O[H3 + k * 4] = RS[k]; }
    // 够大的空地才铺弧形、围石带：离边 4.9 米以上的地方往外长 1.7 米（先横后竖）
    { const q = Math.max(1, Math.round(1.7 * ic)), A = new Uint8Array(N * N), H2 = N * N * 4; for (let j = 0; j < N; j++) { let run = -99; const o = j * N; for (let i = 0; i < N + q; i++) { if (i < N && D[o + i] > 4.9) run = i; if (i - q >= 0 && i - run <= 2 * q) A[o + i - q] = 1; } }
      for (let i = 0; i < N; i++) { let run = -99; for (let j = 0; j < N + q; j++) { if (j < N && A[j * N + i]) run = j; if (j - q >= 0 && j - run <= 2 * q) O[H2 + ((j - q) * N + i) * 4 + 1] = 255; } } }
    { const q = Math.max(1, Math.round(1.0 * ic)), H2 = N * N * 4; for (let j = q; j < N - q; j++) for (let i = q; i < N - q; i++) if (D[j * N + i] > 1.15) for (let b = -q; b <= q; b++) for (let a = -q; a <= q; a++) O[H2 + ((j + b) * N + i + a) * 4 + 2] = 255; }
    const H = N * N * 4; for (const t of trees) {
      if (t.gone) continue; const r = 1.3 * t.s + 0.6, ci = (t.x - ox) * ic, cj = (t.z - oz) * ic, q = r * ic; for (let j = Math.max(0, Math.floor(cj - q)); j <= Math.min(N - 1, cj + q); j++) for (let i = Math.max(0, Math.floor(ci - q)); i <= Math.min(N - 1, ci + q); i++) { const f = Math.min(1, Math.max(0, (1 - Math.hypot(i + 0.5 - ci, j + 0.5 - cj) / q) * 1.6)), k = H + (j * N + i) * 4, v = f * f * (3 - 2 * f) * 255; if (v > O[k]) O[k] = v; }
    }
    return { O, ox, oz, span };
  }
  function edgeMap({ O, ox, oz, span }) {
    const t0 = performance.now(), N = EM.N, c = span / N;
    const t = new THREE.DataTexture(O, N, N * 2); t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; slim(t); U.uPvM.value = t; U.uPvMO.value.set(ox, oz, 1 / span, 1); textures.push(t); EDGE = { O, ox, oz, c, N, ms: 0 };
    EDGE.ms = Math.round(performance.now() - t0); return EDGE;
  }
  const freeEdge = () => { if (EDGE) { EDGE = { ...EDGE, O: null }; } };   // 树坑摆好以后叫
  // 那一点附近的边朝哪（弧度）：树坑的方石沿照它摆正
  const edgeAt = (x, z) => { if (!EDGE || !EDGE.O) return null; const i = Math.floor((x - EDGE.ox) / EDGE.c), j = Math.floor((z - EDGE.oz) / EDGE.c); if (i < 0 || j < 0 || i >= EDGE.N || j >= EDGE.N) return null; const k = j * EDGE.N + i; return { a: (EDGE.O[k * 4 + 1] / 256) * Math.PI * 2 }; };

  // ---------- 树坑 ----------
  // 每棵 { x, z, y, R 外圈半径, gx gz 地面往哪边斜, yaw, sq 方的几成, sd 0～1 }；镜头 60 米内的才画（最多 44 个，近的远的各一次绘制），46～60 米淡掉
  function buildPits(scene) {
    const list = [], n = 14, TAU = Math.PI * 2, h1 = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };
    // 近的（22 米内）全部都有；远的只有石沿和土，面数省八成。草和藤在 15～22 米之间慢慢变矮不见
    const geo = (lite, MAX) => {
    const P = [], Nn = [], K = [], ix = [], sg = lite ? 1 : 2, v = (p, nn, k) => { P.push(...p); Nn.push(...nn); K.push(...k); return P.length / 3 - 1; };
    // 石沿：14 块，横切面有磨圆的边；aK＝[哪一种, 第几块, 沿圈几成, 横切面走到哪]
    const pr = [[1.0, -0.3, 1, 0], [1.0, 0.085, 1, 0.1], [0.972, 0.118, 0.55, 0.85], [0.83, 0.122, -0.35, 0.93], [0.8, 0.09, -0.9, 0.4], [0.8, -0.05, -1, 0]];
    const pl = lite ? [pr[0], pr[1], pr[3], pr[4]] : pr;
    for (let i = 0; i < n; i++) for (let u = 0; u < sg; u++) { const a = [0, 1].map((e) => ((i + 0.02 + ((u + e) / sg) * 0.96) / n) * TAU), id = []; for (const [r, y, nr, ny] of pl) for (const b of a) id.push(v([Math.cos(b) * r, y, Math.sin(b) * r], [Math.cos(b) * nr, ny, Math.sin(b) * nr], [0, i, (b / TAU) * n, r * 1.2 + y])); for (let j = 0; j < pl.length - 1; j++) { const o = id[j * 2]; ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } }
    if (!lite) for (let i = 0; i < n; i++) { const a = (i / n) * TAU, b = ((i + 1) / n) * TAU, q = [[0.985, -0.2], [0.985, 0.075], [0.815, 0.075]].flatMap(([r, y]) => [a, b].map((e) => v([Math.cos(e) * r, y, Math.sin(e) * r], [0, 1, 0], [1, 50, 0, 0]))); for (const o of [q[0], q[2]]) ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }   // 石缝后面垫一圈土
    // 土：中间微微隆起
    const RG = lite ? [0, 0.82] : [0, 0.3, 0.6, 0.82], rg = RG.map((r, j) => (r ? Array.from({ length: n }, (_, i) => { const a = ((i + (j & 1) * 0.5) / n) * TAU; return v([Math.cos(a) * r, 0.035 + 0.075 * (1 - r) + 0.03 * (h1(i, j) - 0.5), Math.sin(a) * r], [Math.cos(a) * 0.12, 1, Math.sin(a) * 0.12], [1, j, 0, 0]); }) : [v([0, 0.12, 0], [0, 1, 0], [1, 0, 0, 0])]));
    for (let i = 0; i < n; i++) { const m = (i + 1) % n; ix.push(rg[0][0], rg[1][m], rg[1][i]); for (let j = 1; j < RG.length - 1; j++) { const [A, B] = [rg[j], rg[j + 1]]; if (j & 1) ix.push(A[i], A[m], B[i], A[m], B[m], B[i]); else ix.push(A[i], A[m], B[m], A[i], B[m], B[i]); } }
    // 草：一丛一丛，长在石沿里侧和树干边；一根一片三角形
    if (!lite) for (let i = 0; i < 126; i++) { const c0 = Math.floor(i / 9), a = h1(c0, 1) * TAU + (h1(i, 2) - 0.5) * 0.3, r = (c0 % 3 ? 0.68 + 0.1 * h1(c0, 3) : 0.36 + 0.2 * h1(c0, 3)) + (h1(i, 4) - 0.5) * 0.09, H = 0.07 + 0.13 * h1(i, 5), w = 0.0065 + 0.004 * h1(i, 6), b = h1(i, 7) * TAU, l = H * (0.25 + 0.7 * h1(i, 8)), x = Math.cos(a) * r, z = Math.sin(a) * r, y = 0.03 + 0.07 * (1 - r), c = Math.cos(b), s = Math.sin(b), k = h1(i, 9);
      const N3 = [c * 0.4, 0.9, s * 0.4]; ix.push(v([x - s * w, y - 0.02, z + c * w], N3, [2, k, 0, c0]), v([x + s * w, y - 0.02, z - c * w], N3, [2, k, 0, c0]), v([x + c * l, y + H, z + s * l], N3, [2, k, 1, c0])); }
    // 常春藤：一枝一枝从土里爬过石沿，垂到外面的石板上
    if (!lite) for (let i = 0; i < 64; i++) { const t = Math.floor(i / 16), f = (i % 16) / 15, a = 0.4 + t * 0.33 + 0.35 * (h1(t, 11) - 0.5) + 0.12 * Math.sin(f * 7 + t) + (h1(i, 12) - 0.5) * 0.09, r = 0.6 + 0.62 * f * (0.7 + 0.3 * h1(t, 13)), y = (r < 0.79 ? 0.075 : r < 1.0 ? 0.142 : Math.max(0.015, 0.142 - (r - 1.0) * 1.9)) + 0.012 * h1(i, 14), s = 0.03 + 0.022 * h1(i, 15), b = h1(i, 16) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, c = Math.cos(b), q = Math.sin(b), out = r > 0.97 && r < 1.07 ? 0.8 : 0.25, N3 = [Math.cos(a) * out, 1, Math.sin(a) * out], k = h1(i, 17), up = r > 0.97 && r < 1.07 ? s * 0.9 : 0;
      const e = [[0, -1], [0.85, -0.1], [0, 1.15], [-0.85, -0.1]].map(([m, g], j) => { const X = (m * c - g * q) * s, Z = (m * q + g * c) * s, od = X * Math.cos(a) + Z * Math.sin(a); return v([x + X, y + (j & 1 ? 0.006 : 0) - (od / s) * up, z + Z], N3, [3, k, m, g]); }); ix.push(e[0], e[1], e[2], e[0], e[2], e[3]); }
    // 落叶：散在石沿外面的石板上
    if (!lite) for (let i = 0; i < 22; i++) { const a = h1(i, 21) * TAU, r = 1.06 + 0.62 * h1(i, 22) ** 1.5, s = 0.026 + 0.022 * h1(i, 23), b = h1(i, 24) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, c = Math.cos(b), q = Math.sin(b), k = h1(i, 25), y = 0.012 + 0.008 * h1(i, 26); const e = [[0, -1], [0.62, 0], [0, 1.2], [-0.62, 0]].map(([m, g], j) => v([x + (m * c - g * q) * s, y + (j & 1 ? 0.014 : 0), z + (m * q + g * c) * s], [0, 1, 0], [4, k, m, g])); ix.push(e[0], e[1], e[2], e[0], e[2], e[3]); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setIndex(ix); g.instanceCount = 0;
    const A = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), C = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); for (const q of [A, B, C]) q.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', A); g.setAttribute('iB', B); g.setAttribute('iC', C); return { g, A, B, C, MAX, tris: ix.length / 3, lite }; };
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, FACE);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + NZ_GLSL + 'attribute vec4 aK, iA, iB; attribute float iC; varying vec4 vPK; varying vec3 vPt; varying vec3 vPn; varying float vPf;')
        .replace('#include <beginnormal_vertex>', [
          'float pcy = cos(iB.z), psy = sin(iB.z); vec3 pq = position, objectNormal = normal; float pa = atan(pq.z, pq.x), psd = floor(iC * 280.0);',
          'if (aK.x > 1.5) pq = mix(vec3(pq.x, 0.02, pq.z), pq, 1.0 - smoothstep(14.0, 21.0, distance(cameraPosition, iA.xyz)));',
          'if (aK.x < 1.5) { vec2 cs = abs(vec2(cos(pa), sin(pa))); pq.xz *= mix(1.0, 0.93 / max(max(cs.x, cs.y), 0.7), iB.w); if (iB.w > 0.5 && length(objectNormal.xz) > 0.3) { vec2 sg = sign(objectNormal.xz); objectNormal.xz = cs.x > cs.y ? vec2(sg.x * length(normal.xz), 0.0) : vec2(0.0, sg.y * length(normal.xz)); } }',
          'float pk = aK.x < 0.5 ? nzH(vec2(aK.y + 3.0, psd)) : 0.5, plift = aK.x < 0.5 ? smoothstep(0.55, 1.0, cos((aK.y + 0.5) * 0.4488 - iC * 40.0)) * step(0.35, fract(iC * 7.0)) : 0.0;',   // 有的被树根顶歪
          'if (aK.x < 0.5) { pq.y += (pk - 0.5) * 0.045 + plift * (0.075 - 0.22 * (length(pq.xz) - 0.8)); pq.xz *= 1.0 + 0.05 * plift + (pk - 0.5) * 0.02; objectNormal = normalize(objectNormal + vec3(cos(pa), 0.0, sin(pa)) * plift * 0.3 + (vec3(pk, 0.5, nzH(vec2(aK.y + 9.0, psd))) - 0.5) * 0.12); if (pk > 0.955) pq.y -= 0.13; }',   // 少数一块沉下去了
          'objectNormal = vec3(objectNormal.x * pcy - objectNormal.z * psy, objectNormal.y, objectNormal.x * psy + objectNormal.z * pcy);',
        ].join('\n'))
        .replace('#include <begin_vertex>', [
          'float pR = iA.w; vec2 pxz = vec2(pq.x * pcy - pq.z * psy, pq.x * psy + pq.z * pcy) * pR; vec3 transformed = vec3(iA.x + pxz.x, iA.y + pq.y + dot(pxz, iB.xy), iA.z + pxz.y);',
          'vPK = aK; vPt = transformed; vPn = objectNormal; vPf = 1.0 - smoothstep(46.0, 59.0, distance(cameraPosition, iA.xyz)); vPK.y = aK.x < 0.5 ? aK.y + psd : aK.y; if (aK.x < 0.5) { vPK.w = (aK.w - 0.96) * pR; }',
        ].join('\n'));
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vPK; varying vec3 vPt; varying vec3 vPn; varying float vPf;\n' + FDECL + FRAG)
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + fadeGLSL('vPf'))
        .replace('#include <color_fragment>', [
          '#include <color_fragment>', '{',
          '  float aa = fwidth(vPt.x) + fwidth(vPt.y) + fwidth(vPt.z); vec2 w = vPt.xz; pvTn = vec3(0.0); pvP = w; vec2 fu = vec2(vPK.z * 0.5, vPK.w) / 1.3, fx = dFdx(fu), fy = dFdy(fu); float n1 = pvNoise(w * 2.1 + 3.0), n2 = pvNoise(w * 9.0);',
          '  if (vPK.x < 0.5) { float r = nzH(vec2(vPK.y, 5.0)); fu += vec2(r * 7.3, r * 3.1); vec3 fc = textureGrad(u_faceD, fu, fx, fy).rgb; vec2 fn = textureGrad(u_faceN, fu, fx, fy).xy * 2.0 - 1.0; float L = clamp(dot(fc, vec3(0.2126, 0.7152, 0.0722)) / 0.2825, 0.3, 1.6);',
          '    diffuseColor.rgb = vec3(0.385, 0.36, 0.312) * (0.82 + 0.34 * r) * mix(1.0, L, 0.95) * (1.0 - 0.7 * (1.0 - smoothstep(0.01, 0.07, min(fract(vPK.z), 1.0 - fract(vPK.z))))) * mix(vec3(1.04, 1.0, 0.93), vec3(0.96, 1.0, 1.05), nzH(vec2(vPK.y, 9.0))); float ms = smoothstep(0.5, 0.75, n1 * 0.6 + n2 * 0.4 + 0.25 * (1.0 - vPn.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.1, 0.03) * (0.6 + 0.8 * n2), ms * 0.7); pvRg = mix(0.62, 0.95, ms); pvTn.xy = fn * 0.6 * (1.0 - smoothstep(0.02, 0.08, aa * uPxK)); }',
          '  else if (vPK.x < 1.5) { diffuseColor.rgb = vec3(0.070, 0.050, 0.033) * (0.55 + 0.7 * n2 + 0.5 * pvNoise(w * 41.0)); float ms = smoothstep(0.5, 0.7, n1 * 0.7 + 0.3 * n2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.085, 0.022) * (0.5 + pvNoise(w * 60.0)), ms * 0.75); vec4 lf = pvLeaf(w, aa * 0.5, 0.75); diffuseColor.rgb = mix(diffuseColor.rgb, lf.rgb * 0.9, lf.a); lf = pvLeaf(w * 1.13 + 9.1, aa * 0.5, 0.6); diffuseColor.rgb = mix(diffuseColor.rgb, lf.rgb, lf.a); pvRg = 0.95; }',
          '  else if (vPK.x < 2.5) { diffuseColor.rgb = mix(vec3(0.085, 0.15, 0.03), vec3(0.17, 0.19, 0.06), vPK.y) * (0.35 + 0.95 * vPK.z); pvRg = 0.75; }',
          '  else if (vPK.x < 3.5) { diffuseColor.rgb = mix(vec3(0.055, 0.105, 0.028), vec3(0.12, 0.17, 0.045), vPK.y) * (0.75 + 0.7 * (1.0 - smoothstep(0.0, 0.12, abs(vPK.z)))); pvRg = 0.8; }',
          '  else { diffuseColor.rgb = (vPK.y < 0.45 ? vec3(0.30, 0.17, 0.05) : (vPK.y < 0.75 ? vec3(0.19, 0.10, 0.04) : vec3(0.17, 0.19, 0.06))) * (0.75 + 0.5 * smoothstep(0.02, 0.1, abs(vPK.z))); pvRg = 0.8; }', '}',
        ].join('\n'))
        .replace('#include <roughnessmap_fragment>', ROUGH)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (vPK.x > 1.5) { normal = normalize(normal * faceDirection); if (dot(normal, viewMatrix[1].xyz) < 0.0) normal = -normal; }')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (vPK.x < 0.5) normal = normalize(pvTBN(-vViewPosition, normal, vPK.zw) * vec3(pvTn.xy, 1.0));');
      addNight(sh, 'vPt');
    };
    const L = [geo(false, 12), geo(true, 32)]; for (const q of L) { const m = q.m = new THREE.Mesh(q.g, mat); m.name = 'pits' + (q.lite ? '-far' : ''); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = -20; m.visible = false; scene.add(m); }
    const last = new THREE.Vector3(1e9, 0, 0);
    return {
      now: () => L.map((q) => q.g.instanceCount), list, tris: L.map((q) => q.tris), add(t) { list.push(t); last.set(1e9, 0, 0); },
      update(cam) {
        if (last.distanceToSquared(cam) < 9 || !list.length) return; last.copy(cam); const q = []; for (const t of list) { const d = (t.x - cam.x) ** 2 + (t.y - cam.y) ** 2 + (t.z - cam.z) ** 2; if (d < 3969) q.push([d, t]); } q.sort((a, b) => a[0] - b[0]); let o = 0;
        for (const { g, A, B, C, MAX, lite, m } of L) { let k = 0; while (o < q.length && k < MAX && (lite || q[o][0] < 576)) { const t = q[o++][1]; A.setXYZW(k, t.x, t.y, t.z, t.R); B.setXYZW(k, t.gx, t.gz, t.yaw, t.sq); C.setX(k++, t.sd); } A.needsUpdate = B.needsUpdate = C.needsUpdate = true; g.instanceCount = k; m.visible = k > 0; }
      },
    };
  }
  // 哪些树要有树坑：站在石头地上的。trees＝{ x, z, s, foot: [中间, 一圈 8 个方向的地面高] }；放不下就缩小，再放不下就不围
  function pitsFor(PIT, trees, T, rootK = 0.27) {
    let n = 0; const no = (t, w) => { (PIT.no = PIT.no || []).push([+t.x.toFixed(1), +t.z.toFixed(1), w, +t.s.toFixed(1)]); }; trees.forEach((t, i) => {
      if (t.gone || t.v || !t.foot) return; const r0 = rootK * t.s; let R = Math.min(1.75, Math.max(0.78, r0 + 0.42)); if (PIT.list.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < o.R - 0.1)) return no(t, '太挤'); for (const o of PIT.list) R = Math.min(R, Math.max(0.1, Math.hypot(o.x - t.x, o.z - t.z) - o.R - 0.05)); const hd = T.houseDist(t.x, t.z) - 0.06, ri = T.roadInfo(t.x, t.z), re = ri ? ri.edge - 0.02 : 9; R = Math.min(R, hd, re); if (R < Math.max(0.5, r0 * 0.72)) return no(t, '放不下 ' + R.toFixed(2) + ' ' + r0.toFixed(2));
      let pv = 0; for (let a = -1; a < 6; a++) if (T.paveK(t.x + (a < 0 ? 0 : Math.cos(a * 1.0472) * R), t.z + (a < 0 ? 0 : Math.sin(a * 1.0472) * R)) > 0.55) pv++; if (pv < 3) return pv && no(t, '石头地不够 ' + pv);
      let gx = 0, gz = 0, m = 0; for (let a = 0; a < 8; a++) { const d = t.foot[1 + a] - t.foot[0]; gx += d * Math.cos(a * 0.7854); gz += d * Math.sin(a * 0.7854); m += t.foot[1 + a]; } gx /= 4 * r0; gz /= 4 * r0; const gl = Math.hypot(gx, gz); if (gl > 0.45) return no(t, '太斜 ' + gl.toFixed(2));
      const sd = nzS(i * 13 + 7), e = edgeAt(t.x, t.z), sq = nzS(i * 7 + 3) > 0.5 && R > 0.9 ? 1 : 0; PIT.add({ x: t.x, z: t.z, y: m / 8, R: sq ? R * 0.95 : R, gx, gz, yaw: sq && e ? e.a : sd * 6.283, sq, sd }); n++;
    }); return n;
  }
  const nzS = (i) => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };
  return { U, FACE, ready, textures, FRAG, STONE, STONE1, FDECL, ROAD, ROUGH, terrain, NORMAL, wall, flat, edgeCalc, edgeMap, buildPits, pitsFor, freeEdge, edge: () => EDGE };
}
