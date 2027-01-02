// 沼澤的空氣：林隙光柱、浮塵、雨絲、貼水的霧、螢火蟲與爐火的煙。
// 位置都在頂點著色器裡算，繞著鏡頭循環，CPU 每幀只更新幾個數值；每一種各一次繪製。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { noise } from './surface.js';
import { ISLES } from './data.js';
import { dice } from './flora.js';
import { height } from './terrain.js';

const U = v => ({ value: v }), END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, 0, .5, 0, 0, .5, 1, 0, -.5, 1, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
const spread = (g, n, name, size, f) => { const a = new Float32Array(n * size); for (let i = 0; i < n; i++) a.set(f(i), i * size); g.setAttribute(name, new THREE.InstancedBufferAttribute(a, size)); return g; };

export function createAir(scene, { land, steam, flames = [] }) {
  const R = dice(616), u = { uT: U(0), uN: U(noise()), uC: U(new THREE.Vector3()), uSun: U(new THREE.Vector3(.4, .8, .3)), uLit: U(new THREE.Color(1, 1, 1)), uFog: U(new THREE.Color(.6, .65, .6)), uDen: U(.005), uLand: U(land.t), uK: U(new THREE.Vector4()), uM: U(0), uNight: U(0) }; // uK：x 光柱、y 雨、z 浮塵、w 螢火
  const mat = (vs, fs, o = {}) => new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, vertexShader: `uniform float uT, uM, uNight; uniform vec3 uC, uSun; uniform vec4 uK; uniform sampler2D uN, uLand; varying vec2 vU; varying vec4 vI; ${land.glsl}\n${vs}`, fragmentShader: `uniform float uT, uM, uNight, uDen; uniform vec3 uLit, uFog, uSun, uC; uniform vec4 uK; uniform sampler2D uN; varying vec2 vU; varying vec4 vI;\n${fs}${END}`, ...o });
  const add = (g, m, order, name) => { const q = m.isPointsish ? new THREE.Points(g, m) : new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = order; q.name = name; scene.add(q); return q; };
  const WRAP = 'vec3 wrap(vec3 p, vec3 c, vec3 s){ return c + mod(p - c + s * .5, s) - s * .5; }';

  // ── 光柱：沿著太陽方向立在林間空地，繞自己的軸轉向鏡頭；太近或太斜就淡掉 ──
  const NS = 72, shafts = add(spread(quad(), NS, 'aP', 4, i => { const [x, z, r] = ISLES[i % ISLES.length], a = R() * 6.283, d = Math.sqrt(R()) * r * 1.9, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; return [X, Math.max(-.1, height(X, Z)) - .2, Z, .7 + R() * 1.7]; }), mat(`attribute vec4 aP;
    void main(){ vec3 ax = normalize(uSun + vec3(0., .55, 0.)), b = aP.xyz + ax * position.y * 23., v = normalize(cameraPosition - b), s = normalize(cross(ax, v)); vec3 w = b + s * position.x * aP.w * 2.; float d = distance(cameraPosition, w); vU = uv; vI = vec4(fract(aP.x * 7.13), smoothstep(5., 14., d) * smoothstep(95., 45., d), length(cross(ax, v)), aP.z); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`, `
    void main(){ float e = 1. - abs(vU.x * 2. - 1.), n = texture2D(uN, vec2(vU.x * .11 + vI.x, uT * .008 + vI.x * 3.)).g, m = texture2D(uN, vec2(vU.x * .5 + vI.w, vU.y * .4 - uT * .012)).g; float a = pow(e, 1.6) * smoothstep(.25, .72, n) * (.55 + .6 * m) * smoothstep(0., .22, vU.y) * smoothstep(1., .45, vU.y) * vI.y * smoothstep(.2, .6, vI.z) * uK.x; if (a < .002) discard; gl_FragColor = vec4(uLit * vec3(1., .95, .72) * a, 1.);`, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 5, 'shafts'); shafts.geometry.instanceCount = NS;

  // ── 貼水的霧：直立的大片霧氣，靠近鏡頭與太遠都淡出 ──
  const NM = 64, mist = add(spread(quad(), NM, 'aP', 4, () => [R(), R(), R(), R()]), mat(`attribute vec4 aP; ${WRAP}
    void main(){ vec3 c = wrap(vec3(aP.x * 130. + uT * .22, 0., aP.y * 130. + uT * .09), vec3(cameraPosition.x, 0., cameraPosition.z), vec3(130.)); vec3 v = cameraPosition - c; v.y = 0.; float d = length(v); vec3 s = normalize(vec3(v.z, 0., -v.x) + 1e-4); float W = 15. + aP.z * 15., H = 2.2 + aP.w * 2.6; vec3 w = c + s * position.x * W; w.y = max(-.1, landAt(c.xz).r) - .15 + position.y * H; vU = uv; vI = vec4(aP.z, aP.w, smoothstep(7., 24., d) * smoothstep(64., 46., d), d); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`, `
    void main(){ vec2 p = vU * vec2(.17, .06) + vI.xy * 7.; float n = texture2D(uN, p + vec2(uT * .004, 0.)).g * .6 + texture2D(uN, p * 2.7 - vec2(uT * .007, .1)).g * .5; float e = smoothstep(0., .3, vU.x) * smoothstep(1., .7, vU.x) * smoothstep(1., .25, vU.y) * smoothstep(0., .16, vU.y), a = e * smoothstep(.36, .86, n) * vI.z * uM; if (a < .003) discard; gl_FragColor = vec4(uFog * 1.12 + uLit * .015, a);`), 6, 'mist'); mist.geometry.instanceCount = NM;

  // ── 爐煙與蒸氣：每個出口六團，往上飄、變大、變淡 ──
  const NP = 6, SN = steam.length * NP, puffs = add(spread(spread(quad(), SN, 'aP', 4, i => { const s = steam[Math.floor(i / NP)], k = s[3] === 'smoke' ? 1 : s[3] === 'pot' ? .5 : 0; return [s[0], s[1], s[2], k]; }), SN, 'aR', 2, i => [(i % NP) / NP + R() * .08, R()]), mat(`attribute vec4 aP; attribute vec2 aR;
    void main(){ float k = aP.w, sp = mix(.2, .11, k), l = fract(uT * sp + aR.x), h = mix(3.2, 4.6, k) * l, sz = mix(.3, .42, k) + l * mix(1.35, 1.7, k); if (k > .4 && k < .6) { h *= .42; sz *= .5; } vec3 c = aP.xyz + vec3(sin(uT * .5 + aR.y * 9. + l * 2.4) * .22 * l + l * l * .5, h, cos(uT * .43 + aR.y * 7.) * .18 * l); vec3 v = cameraPosition - c; float d = length(v); vec3 s = normalize(vec3(v.z, 0., -v.x) + 1e-4), t = normalize(cross(v, s)); if (t.y < 0.) t = -t; float a = aR.y * 6.28 + uT * .12 * (aR.y - .5), ca = cos(a), sa = sin(a); vec2 q = vec2(position.x, position.y - .5); q = vec2(q.x * ca - q.y * sa, q.x * sa + q.y * ca); vec3 w = c + (s * q.x + t * q.y) * sz; vU = uv; vI = vec4(smoothstep(0., .16, l) * pow(1. - l, 1.5) * smoothstep(1., 3., d) * smoothstep(80., 50., d), aR.y, k, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`, `
    void main(){ vec2 p = vU - .5; float r = length(p) * 2., n = texture2D(uN, vU * .22 + vI.y * 5.).g; float a = smoothstep(1., .1, r + (n - .5) * .9) * vI.x * mix(.42, .3, vI.z); if (a < .004) discard; vec3 c = mix(vec3(.93, .96, .94), vec3(.44, .46, .45), vI.z) * uLit; gl_FragColor = vec4(c * (.8 + .3 * n), a);`), 7, 'steam'); puffs.geometry.instanceCount = SN; puffs.visible = SN > 0;

  // ── 明火：火塘、灶口與火盆。每處四片面向鏡頭的火舌，heat(i, k) 調火勢 ──
  const NF = 4, FN = flames.length * NF, fire = add(spread(spread(quad(), FN, 'aP', 4, i => flames[Math.floor(i / NF)]), FN, 'aR', 4, i => { const a = i * 2.4; return [Math.sin(a) * (i % NF ? 1 : 0), Math.cos(a) * (i % NF ? 1 : 0), R(), 1]; }), mat(`attribute vec4 aP, aR;
    void main(){ float k = aP.w, h = aR.w; vec3 c = aP.xyz + vec3(aR.x, 0., aR.y) * k * .26, v = cameraPosition - c, s = normalize(vec3(v.z, 0., -v.x) + 1e-4); float H = k * (1.05 + .75 * aR.z) * mix(.45, 1.2, h) * (.92 + .1 * sin(uT * 8. + aR.z * 40.)); vec3 w = c + s * position.x * k * (.66 + .4 * h) + vec3(0., position.y * H, 0.); w += normalize(v) * .03 * aR.z; vU = uv; vI = vec4(aR.z, min(1., h * 1.7) * smoothstep(95., 60., length(v)), 0., 0.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`, `
    void main(){ vec2 p = vec2(vU.x * 2. - 1., vU.y); float t = uT * .42 + vI.x * 5., n = texture2D(uN, vec2(p.x * .1 + vI.x * 3., p.y * .13 - t)).g * .6 + texture2D(uN, vec2(p.x * .24 - vI.x, p.y * .28 - t * 1.8)).g * .4, e = (1. - p.y) * 1.16 - abs(p.x) * (.9 + p.y * 1.7) + (n - .5) * 1.7; float a = smoothstep(.12, .5, e) * smoothstep(0., .09, vU.y) * vI.y; if (a < .01) discard; vec3 c = mix(vec3(1.25, .19, .02), vec3(1.75, .98, .3), smoothstep(.36, 1.02, e)); gl_FragColor = vec4(c * a, a * .55);`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide }), 5, 'fire'); fire.geometry.instanceCount = FN; fire.visible = FN > 0;
  const glow = fire.geometry.attributes.aR; glow?.setUsage?.(THREE.DynamicDrawUsage);

  // ── 雨絲：細長的四邊形，隨風微斜 ──
  const NR = 1500, rain = add(spread(quad(), NR, 'aP', 4, () => [R() * 44, R() * 18, R() * 44, R()]), mat(`attribute vec4 aP; ${WRAP}
    void main(){ vec3 q = vec3(aP.x, aP.y - uT * (17. + aP.w * 7.), aP.z), s = vec3(44., 18., 44.), c = wrap(q, cameraPosition + vec3(0., 2., 0.), s), v = cameraPosition - c; vec3 dn = normalize(vec3(.05, 1., .02)), sd = normalize(cross(dn, v)); float d = length(v); vec3 w = c + dn * position.y * (.38 + aP.w * .3) + sd * position.x * (.0035 + d * .0009); vU = uv; vI = vec4(smoothstep(.6, 2.5, d) * smoothstep(23., 12., d) * step(landAt(c.xz).r - .05, w.y) * step(0., w.y), aP.w, 0., 0.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`, `
    void main(){ float a = vI.x * uK.y * (.3 + .3 * vI.y) * smoothstep(0., .3, vU.y) * smoothstep(1., .8, vU.y); if (a < .004) discard; gl_FragColor = vec4(uFog * 1.35 + uLit * .05, a);`, { side: THREE.DoubleSide }), 8, 'rain'); rain.geometry.instanceCount = NR;

  // ── 浮塵與螢火蟲共用一組點 ──
  const ND = 420, motes = add(spread(quad(), ND, 'aP', 4, () => [R(), R(), R(), R()]), mat(`attribute vec4 aP; ${WRAP}
    void main(){ float fly = step(.6, aP.w); vec3 s = vec3(mix(34., 58., fly)); vec3 q = vec3(aP.x, 0., aP.z) * s + vec3(sin(uT * .31 + aP.y * 40.), 0., cos(uT * .27 + aP.x * 40.)) * mix(.7, 1.9, fly); vec3 c = wrap(q, vec3(cameraPosition.x, 0., cameraPosition.z), s); float g = max(0., landAt(c.xz).r); c.y = g + mix(aP.y * 5. + .3, .3 + aP.y * 2.1, fly) + sin(uT * .8 + aP.x * 30.) * .22; vec3 v = cameraPosition - c; float d = length(v); vec3 a = normalize(vec3(v.z, 0., -v.x) + 1e-4), b = normalize(cross(v, a)); float bl = pow(max(0., sin(uT * (1. + aP.y * .9) + aP.z * 40.)), 3.), z = mix(.016 + .014 * aP.y, .1 + d * .0032, fly); vec3 w = c + (a * position.x + b * (position.y - .5)) * z; vU = uv; vI = vec4(fly, mix(uK.z, uK.w * bl, fly) * smoothstep(.5, 1.6, d) * smoothstep(s.x * .5, s.x * .36, d), aP.y, 0.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`, `
    void main(){ float r = length(vU - .5) * 2.; if (r > 1. || vI.y < .004) discard; float a = mix(smoothstep(1., .2, r), exp(-r * r * 5.) * (1. - r) + smoothstep(.22, .1, r) * 1.6, vI.x); vec3 c = mix(uLit * vec3(1., .96, .78) * .55, vec3(.72, 1.5, .34) * 1.7, vI.x); gl_FragColor = vec4(c * a * vI.y, 1.);`, { blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), 7, 'motes'); motes.geometry.instanceCount = ND;

  let low = false; const all = [shafts, mist, puffs, fire, rain, motes];
  return { u, all,
    /** 第 i 處明火的火勢，1 為平常 */
    heat(i, k) { for (let j = 0; j < NF; j++) glow.setW(i * NF + j, k); glow.needsUpdate = true; },
    /** 倒影裡看不出來的都不畫 */
    skip: [mist, rain, motes, shafts],
    setQuality(q) { low = q === 'low'; rain.geometry.instanceCount = low ? 600 : NR; mist.geometry.instanceCount = low ? 26 : NM; motes.geometry.instanceCount = low ? 190 : ND; },
    update(t, cam, { night = 0, wet = 0, gloom = 0, mist: m = 0, sun, hemi, fog, player }) {
      u.uT.value = t; u.uC.value.copy(player || cam); if (sun) { u.uSun.value.copy(sun.position).sub(sun.target.position).normalize(); u.uLit.value.copy(sun.color).multiplyScalar(sun.intensity * .3); u.uLit.value.r += hemi.intensity * hemi.color.r * .24; u.uLit.value.g += hemi.intensity * hemi.color.g * .24; u.uLit.value.b += hemi.intensity * hemi.color.b * .24; u.uFog.value.copy(fog.color); }
      const clear = Math.max(0, 1 - gloom * 1.25) * (1 - night), up = Math.max(0, Math.min(1, u.uSun.value.y * 3)); u.uK.value.set(.2 * clear * up, wet, (.5 + .5 * clear) * (1 - wet) * (1 - night * .6), Math.max(0, night - .15) * 1.15 * (1 - wet)); u.uM.value = m; u.uNight.value = night; shafts.visible = u.uK.value.x > .01; rain.visible = wet > .02; mist.visible = m > .02; void low;
    },
    dispose() { for (const o of all) { scene.remove(o); o.geometry.dispose(); o.material.dispose(); } },
  };
}
