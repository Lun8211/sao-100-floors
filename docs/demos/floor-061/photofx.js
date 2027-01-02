// photofx.js — 拍照模式的「底片」（2026-12-25）：画面的最后一道，map.js 的后期全部做完以后才轮到它
//   ① 背景虛化：先看每一点离对焦的地方多远，该糊的就摊成一个圆（前面的东西糊开来会盖住后面，跟真镜头一样）
//   ② 叠图：定格的时候，镜头每一格从不同的位置看出去一点点（真的镜头是一大块玻璃，不是一个洞），几十张叠起来平均
//      → 虛化、边缘都变得又细又干净。叠的时候还是没调色的亮度，所以夜里的灯会糊成一颗颗亮亮的光斑
//   ③ 冲洗：曝光 → 跟平常一样的色调映射 → 滤镜（照 photolook.js 的表换颜色）→ 对比、鲜艳、颗粒
import * as THREE from 'three';
import { lutOf, LUT_N } from './photolook.js';

const NL = String.fromCharCode(10), VS = 'varying vec2 q; void main() { q = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const IGN = 'float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
// 清楚的那张和糊的那张合起来（叠图、冲洗两趟共用）
const SHOT = 'uniform sampler2D tC, tB; uniform float uB; vec3 shot(vec2 p) { vec3 c = min(max(textureLod(tC, p, 0.0).rgb, vec3(0.0)), vec3(6.0e4)); if (uB > 0.5) { vec4 b = textureLod(tB, p, 0.0); c = mix(c, b.rgb, clamp(b.a, 0.0, 1.0)); } return c; }';
// three.js 自己的那条色调映射，原封不动拿来（换版本也跟着变），曝光改用我们自己的
const ACES = THREE.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;', '').split('toneMappingExposure').join('uEx').split('#ifndef saturate').join('#ifndef saturate');

export function buildPhotoFx({ renderer, depth }) {   // depth()＝每一点离镜头几米的那张图（半大小；手机没有 → null，虛化只在定格叠图时才有）
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, 3, 0, -1, -1, 0, 3, -1, 0], 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 2, 0, 0, 2, 0], 2));
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(geo); quad.frustumCulled = false;
  const mk = (o) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o });
  const A = mk({ generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), Bt = mk(), Ct = mk(), acc = mk(), s1 = mk(), s2 = mk(), one = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const TW = 176, TH = 99, thumb = new THREE.WebGLRenderTarget(TW, TH, { depthBuffer: false });   // 滤镜小图
  const mat = (fs, u, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 q;' + NL + fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });
  const pass = (m, t, keep = false) => { const a = renderer.autoClear; renderer.autoClear = !keep; quad.material = m; renderer.setRenderTarget(t); renderer.render(quad, cam); renderer.autoClear = a; };

  // ---- ① 虛化 ----　糊开的灯再亮一点（真的相机拍夜景就是这样：一颗颗光斑比旁边亮很多）
  const cocM = mat(`uniform sampler2D tC, tZ; uniform vec3 uK;   // uK＝[强度, 1 / 对焦几米, 最多几点]；存进第四格：正的＝比对焦的地方远、负的＝比较近
    void main() { float z = min(-texture2D(tZ, q).r, 6000.0); vec3 c = min(max(texture2D(tC, q).rgb, vec3(0.0)), vec3(6.0e4)); float k = clamp(uK.x * (uK.y - 1.0 / max(z, 0.04)), -uK.z, uK.z); c *= 1.0 + 1.6 * smoothstep(1.8, 7.0, max(c.r, max(c.g, c.b))) * smoothstep(0.8, 2.5, abs(k)); gl_FragColor = vec4(c, k); }`, { tC: { value: null }, tZ: { value: null }, uK: { value: new THREE.Vector3() } });
  // 糊得厉害的地方，自己这一点也读缩小图（不然很亮的灯糊开以后，中间会留一颗亮点）
  const gather = (n) => mat(`uniform sampler2D tA; uniform vec2 uPx; uniform vec3 uG;   // uG＝[最多糊几点, 一圈的边要多软, 读第几层缩小图]
    ${IGN} uniform float uSd;
    void main() {
      vec4 C = textureLod(tA, q, 0.0); float cs = abs(C.a), tot = 1.0, near = 0.0; vec3 col = mix(C.rgb, textureLod(tA, q, uG.z).rgb, smoothstep(0.8, 2.5, cs / uG.y)); float a0 = 6.2831853 * fract(ign(gl_FragCoord.xy) + uSd);
      for (int i = 1; i <= ${n}; i++) {
        float r = sqrt((float(i) - 0.5) / ${n}.0) * uG.x, a = a0 + float(i) * 2.3999632; vec4 s = textureLod(tA, q + vec2(cos(a), sin(a)) * r * uPx, uG.z); float ss = abs(s.a);
        if (s.a > C.a) ss = min(ss, cs * 2.0);   // 比我远的东西再糊，也不会漏到我这个清楚的点上
        float m = smoothstep(r - uG.y, r + uG.y, ss); col += mix(col / tot, s.rgb, m); tot += 1.0; near += m * step(s.a, C.a - 0.75);
      }
      gl_FragColor = vec4(col / tot, max(smoothstep(0.3, 1.25, cs), clamp(near / ${n}.0 * 3.2, 0.0, 1.0)));
    }`, { tA: { value: A.texture }, uPx: { value: new THREE.Vector2() }, uG: { value: new THREE.Vector3() }, uSd: { value: 0 } });
  const gatM = gather(56), gatS = gather(20);   // 平常看的用 56 点；叠图时每张只补中间的缝，20 点就够
  const fillM = mat(`uniform sampler2D tA; uniform vec2 uPx; void main() { vec4 s = vec4(0.0); float w = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { float k = (2.0 - abs(float(x))) * (2.0 - abs(float(y))); s += textureLod(tA, q + vec2(float(x), float(y)) * uPx, 0.0) * k; w += k; } gl_FragColor = s / w; }`, { tA: { value: Bt.texture }, uPx: { value: new THREE.Vector2() } });
  // ---- ② 叠图：新的一张占 1/n ----
  const accM = mat(SHOT + ' void main() { gl_FragColor = vec4(shot(q), 1.0); }', { tC: { value: null }, tB: { value: Ct.texture }, uB: { value: 0 } }, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendAlpha: 1 });
  // ---- 八分之一大的糊图：柔光、亮灯的红晕 ----
  const dnM = mat(SHOT + ` uniform vec2 uPx; void main() { vec3 s = vec3(0.0); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec3 c = shot(q + (vec2(float(x), float(y)) - 1.5) * uPx * 2.0); s += c / (1.0 + 0.12 * max(c.r, max(c.g, c.b))); } gl_FragColor = vec4(s / 16.0, 1.0); }`, { tC: { value: null }, tB: { value: Ct.texture }, uB: { value: 0 }, uPx: { value: new THREE.Vector2() } });
  const blM = mat('uniform sampler2D tA; uniform vec2 uD; void main() { vec3 s = vec3(0.0); float w = 0.0; for (int i = -7; i <= 7; i++) { float k = exp(-float(i * i) / 22.0); s += textureLod(tA, q + uD * float(i), 0.0).rgb * k; w += k; } gl_FragColor = vec4(s / w, 1.0); }', { tA: { value: null }, uD: { value: new THREE.Vector2() } });
  // ---- ③ 冲洗 ----
  const dev = { tC: { value: null }, tB: { value: Ct.texture }, uB: { value: 0 }, tS: { value: s1.texture }, tLut: { value: null }, uLutK: { value: 0 }, uEx: { value: 1 }, uWB: { value: new THREE.Vector3(1, 1, 1) }, uSoft: { value: 0 }, uHal: { value: 0 }, uVig: { value: 0 }, uCon: { value: 0 }, uSat: { value: 0 }, uGr: { value: 0 }, uGs: { value: 1.5 }, uFr: { value: new THREE.Vector4(0, 0, 1, 1) }, uCr: { value: new THREE.Vector4(0, 0, 1, 1) }, uOut: { value: 0 }, uFl: { value: 0 } };
  const devM = mat(SHOT + NL + IGN + `
    uniform sampler2D tS; uniform highp sampler3D tLut; uniform float uLutK, uEx, uSoft, uHal, uVig, uCon, uSat, uGr, uGs, uOut, uFl; uniform vec3 uWB; uniform vec4 uFr, uCr;
    ${ACES}
    vec3 enc(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, vec3(1.0e-6)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
    vec3 dec(vec3 c) { return mix(c / 12.92, pow((max(c, vec3(0.0)) + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
    float h1(vec2 p) { vec3 a = fract(p.xyx * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
    float vn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + 1.0), f.x), f.y); }
    void main() {
      vec2 p = uCr.xy + q * uCr.zw, f = (p - uFr.xy) / uFr.zw - 0.5; vec3 c = shot(p), s = (uSoft > 0.0 || uHal > 0.0) ? texture2D(tS, p).rgb : vec3(0.0);
      if (uSoft > 0.0) c = mix(c, max(c, s) * 0.55 + s * 0.6, uSoft * 0.55);   // 柔光：亮的地方像隔着一层薄纱散开来
      if (uHal > 0.0) { float l = max(s.r, max(s.g, s.b)) * uEx; c += s * vec3(1.0, 0.24, 0.07) * smoothstep(0.55, 2.4, l) * uHal * 0.42; }   // 底片上亮灯旁边那圈红橘色
      c *= uWB * (1.0 - clamp(uVig, 0.0, 1.0) * smoothstep(0.12, 0.5, dot(f, f)));
      vec3 g = enc(ACESFilmicToneMapping(c));
      if (uLutK > 0.0) g = mix(g, texture(tLut, g * ${((LUT_N - 1) / LUT_N).toFixed(6)} + ${(0.5 / LUT_N).toFixed(6)}).rgb, uLutK);
      if (uCon > 0.0) g = mix(g, g * g * (3.0 - 2.0 * g), uCon); else if (uCon < 0.0) g = mix(g, 0.5 + (g - 0.5) * 0.55, -uCon);
      float L = dot(g, vec3(0.2126, 0.7152, 0.0722)); if (uSat != 0.0) { float st = max(g.r, max(g.g, g.b)) - min(g.r, min(g.g, g.b)); g = L + (g - L) * (1.0 + (uSat > 0.0 ? uSat * (1.0 - st * 0.75) : uSat)); }
      if (uGr > 0.0) { vec2 u = gl_FragCoord.xy / uGs; float n = vn(u) + vn(u.yx * 1.31 + 17.3) + vn(u * 0.53 + 71.7) - 1.5; g += n * uGr * 0.17 * (0.35 + 0.65 * sqrt(clamp(4.0 * L * (1.0 - L), 0.0, 1.0))); }
      g = clamp(g + (ign(gl_FragCoord.xy) - 0.5) / 255.0, 0.0, 1.0); g = mix(g, vec3(1.0), uFl);
      gl_FragColor = vec4(uOut > 0.5 ? g : dec(g), 1.0);
    }`, dev);
  const rdM = mat('uniform sampler2D tZ; uniform vec2 uAt; void main() { gl_FragColor = vec4(-texture2D(tZ, uAt).r, 0.0, 0.0, 1.0); }', { tZ: { value: null }, uAt: { value: new THREE.Vector2() } });

  let W = 0, H = 0, src = null, blurOn = false, softFor = null;
  function size(w, h) {
    if (w === W && h === H) return; W = w; H = h; const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1); A.setSize(hw, hh); Bt.setSize(hw, hh); Ct.setSize(hw, hh); acc.setSize(w, h); s1.setSize(Math.max(1, w >> 3), Math.max(1, h >> 3)); s2.setSize(s1.width, s1.height);
  }
  // k＝糊得多强（全画面高的几成 × 米）、f＝对焦几米、max＝最多糊画面高的几成、few＝只补缝、sd＝每张换一个角度
  //   mx＝找多大的圈：照背景真的会糊多大来定（一律用最大的话，会读到太粗的缩小图，照片上织出一格一格的线）
  function blur(tex, k, f, max, few, sd) {
    const z = depth(); if (!z || k <= 0) return false; const h = A.height, mx = Math.max(1, Math.min(max, (k / f) * 1.7 + 0.0012) * h), K = Math.min(1e6, k * h); cocM.uniforms.tC.value = tex; cocM.uniforms.tZ.value = z; cocM.uniforms.uK.value.set(K, 1 / f, mx); pass(cocM, A);
    const M = few ? gatS : gatM, n = few ? 20 : 56, gap = mx * Math.sqrt(Math.PI / n); M.uniforms.uPx.value.set(1 / A.width, 1 / h); M.uniforms.uG.value.set(mx, Math.max(0.75, gap * 0.6), few ? Math.min(0.6, Math.log2(Math.max(1, gap * 0.35))) : Math.log2(Math.max(1, gap * 0.55))); M.uniforms.uSd.value = sd; pass(M, Bt);
    fillM.uniforms.uPx.value.set(1 / A.width, 1 / h); pass(fillM, Ct); return true;
  }
  const S = { ex: 1, look: 0, lookK: 1, wb: [1, 1, 1], soft: 0, hal: 0, vig: 0, con: 0, sat: 0, grain: 0, frame: [0, 0, 1, 1], flash: 0 };   // 现在的调色（photo.js 写）
  function soft() {   // 柔光、红晕用的糊图
    if (softFor === src && !softDirty) return; softFor = src; softDirty = false; dnM.uniforms.tC.value = src; dnM.uniforms.uB.value = blurOn ? 1 : 0; dnM.uniforms.uPx.value.set(1 / W, 1 / H); pass(dnM, s1); const r = Math.max(1, s1.height / 135) * 1.15;
    for (let i = 0; i < 2; i++) { const e = r * (i ? 1.9 : 1); blM.uniforms.tA.value = s1.texture; blM.uniforms.uD.value.set(e / s1.width, 0); pass(blM, s2); blM.uniforms.tA.value = s2.texture; blM.uniforms.uD.value.set(0, e / s1.height); pass(blM, s1); }
  }
  let softDirty = true;
  function set(o, look = o.look, k = o.lookK) {
    const L = lutOf(look); dev.tLut.value = L || lutOf(1); dev.uLutK.value = L ? k : 0; dev.uEx.value = o.ex; dev.uWB.value.set(...o.wb); dev.uSoft.value = o.soft; dev.uHal.value = o.hal; dev.uVig.value = o.vig; dev.uCon.value = o.con; dev.uSat.value = o.sat; dev.uGr.value = o.grain; dev.uFr.value.set(...o.frame); dev.uFl.value = o.flash; dev.uGs.value = Math.max(1, (H * o.frame[3]) / 1080) * 1.15; dev.tC.value = src; dev.uB.value = blurOn ? 1 : 0;
  }
  return {
    S, TW, TH, warmList: [cocM, gatM, gatS, fillM, accM, dnM, blM, devM, rdM], quad, cam,
    get ready() { return !!src; },
    // 每一格：read＝后期的成品。o＝{ k, f, max: 虛化; n: 叠到第几张（0＝不叠）, fill: 叠的时候补缝用的 k }
    frame(read, o) {
      size(read.width, read.height); src = read.texture; blurOn = false; softDirty = true;
      if (o.n > 0) { const b = blur(src, o.fill, o.f, o.max, true, (o.n * 0.618034) % 1); accM.uniforms.tC.value = src; accM.uniforms.uB.value = b ? 1 : 0; accM.blendAlpha = 1 / o.n; pass(accM, acc, true); src = acc.texture; }
      else blurOn = blur(src, o.k, o.f, o.max, false, 0);
    },
    develop(target) { if (S.soft > 0 || S.hal > 0) soft(); dev.uOut.value = 0; set(S); pass(devM, target); },
    // 滤镜小图：第 i 种滤镜 → 一张 176×99 的图（等显卡画好再拿，不卡）
    async peek(i, o) { if (!src) return null; soft(); dev.uOut.value = 1; set(o, i, 1); dev.uCr.value.set(...o.crop); pass(devM, thumb); renderer.setRenderTarget(null); dev.uCr.value.set(0, 0, 1, 1); dev.uOut.value = 0; const px = new Uint8Array(TW * TH * 4); await renderer.readRenderTargetPixelsAsync(thumb, 0, 0, TW, TH, px); const im = new ImageData(TW, TH); for (let y = 0; y < TH; y++) im.data.set(px.subarray((TH - 1 - y) * TW * 4, (TH - y) * TW * 4), y * TW * 4); return im; },
    // 画面上 (u, v) 那一点离镜头几米（u、v＝0～1，左下角是 0）；没有深度图回 null。far＝慢慢等（不卡）、farNow＝马上要（点画面那一下）
    async far(u, v) { const z = depth(); if (!z) return null; rdM.uniforms.tZ.value = z; rdM.uniforms.uAt.value.set(u, v); pass(rdM, one); renderer.setRenderTarget(null); const b = new Float32Array(4); await renderer.readRenderTargetPixelsAsync(one, 0, 0, 1, 1, b); return Number.isFinite(b[0]) && b[0] > 0 ? b[0] : null; },
    farNow(u, v) { const z = depth(); if (!z) return NaN; rdM.uniforms.tZ.value = z; rdM.uniforms.uAt.value.set(u, v); pass(rdM, one); renderer.setRenderTarget(null); const b = new Float32Array(4); renderer.readRenderTargetPixels(one, 0, 0, 1, 1, b); return b[0]; },
    // 着色器先编好（不挡画面）
    async warm() { const sc = new THREE.Scene(), g = new THREE.Group(); for (const m of this.warmList) { const q = new THREE.Mesh(geo, m); q.frustumCulled = false; g.add(q); } dev.tLut.value = lutOf(1); sc.add(g); const r0 = renderer.getRenderTarget(); renderer.setRenderTarget(acc); const p = renderer.compileAsync(sc, cam); renderer.setRenderTarget(r0); await p; },
    drop() { size(4, 4); src = null; },   // 离开拍照模式：几张大图还给显卡
  };
}
