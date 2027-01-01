// ai_assisted: true · human_reviewed: true
// Dust, water, sparks and embers. Every grain is thrown once and then flies by itself on the graphics card.
import * as THREE from 'three';

export const DUST = 0, SPARK = 1, DROP = 2, MIST = 3, EMBER = 4, FLAME = 5, CHIP = 6;
const TAU = Math.PI * 2, rnd = (a = 1, b = 0) => b + Math.random() * (a - b), both = () => Math.random() * 2 - 1;

export function createSpray({ max = 5200 } = {}) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const from = new Float32Array(max * 4).fill(-99), go = new Float32Array(max * 4), look = new Float32Array(max * 4), A = [from, go, look].map((a, i) => { const b = new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(['aFrom', 'aGo', 'aLook'][i], b); return b; }); g.instanceCount = max;
  const u = { uTime: { value: 0 }, tDepth: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uNear: { value: new THREE.Vector2(0.1, 200) }, uWater: { value: 0 }, uLight: { value: new THREE.Color(0.34, 0.36, 0.36) }, uSoft: { value: 1 } };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false,
    vertexShader: /* glsl */`
      attribute vec4 aFrom, aGo, aLook; uniform float uTime, uWater; varying vec2 q; varying float vK, vKind, vSeed, vZ;
      void main(){
        float kind = floor(aLook.x + .01), life = aLook.y, size = aLook.z, t = uTime - aFrom.w; vK = t / life; vKind = kind; vSeed = aLook.w; q = position.xy;
        if (vK < 0. || vK >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        float drag = kind == 0. ? 2.4 : kind == 3. ? 1.9 : kind == 1. ? 1.3 : kind == 2. ? .35 : .9, fall = kind == 2. || kind == 6. ? 15. : kind == 1. ? 9. : kind == 0. ? -.25 : kind == 3. ? .5 : -1.6; if (kind == 5.) { drag = .4; fall = -2.; }
        float e = (1. - exp(-drag * t)) / drag; vec3 v = aGo.xyz, p = aFrom.xyz + v * e; p.y -= .5 * fall * t * t; if (kind == 4.) p += .5 * vec3(sin(uTime * 1.3 + vSeed * 40.), 0., cos(uTime * 1.1 + vSeed * 31.)) * min(t, 2.);
        vec3 now = v * exp(-drag * t); now.y -= fall * t; vec4 c = viewMatrix * vec4(p, 1.); vZ = -c.z;
        if (kind == 1. || kind == 2. || kind == 6.) { vec2 d = (viewMatrix * vec4(now, 0.)).xy; float s = length(d); d = s > .01 ? d / s : vec2(0., 1.); float len = size * (1. + min(9., s * (kind == 1. ? .32 : .1))); c.xy += d * position.y * len + vec2(d.y, -d.x) * position.x * size; }
        else { float a = vSeed * 6.28 + t * (vSeed - .5) * (kind == 5. ? 0. : .9), grow = kind == 0. ? 1. + 2.2 * (1. - exp(-t * 2.2)) : kind == 3. ? 1. + 1.8 * vK : kind == 5. ? 1. - vK * .75 : 1.; vec2 r = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy; if (kind == 5.) r = position.xy * vec2(.75, 1.25); c.xy += r * size * grow; }
        gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D tDepth; uniform vec2 uSize, uNear; uniform vec3 uLight; uniform float uTime, uSoft; varying vec2 q; varying float vK, vKind, vSeed, vZ;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float r = length(q); if (r > 1.) discard; vec3 c; float a; float in_ = smoothstep(0., .06, vK), out_ = 1. - vK;
        if (vKind < .5) { float d = n(q * 2.1 + vSeed * 50.) * .6 + n(q * 5. + vSeed * 20. - uTime * .15) * .4; a = smoothstep(1., .15, r + (d - .5) * 1.1) * in_ * out_ * out_ * .26; c = uLight * mix(vec3(.75, .68, .58), vec3(1.05, .98, .88), d) * (.75 + .4 * q.y); }
        else if (vKind < 1.5) { a = 0.; float k = smoothstep(1., 0., abs(q.x)) * smoothstep(1., .2, abs(q.y)); c = mix(vec3(1., .32, .06), vec3(1., .82, .5), out_) * k * out_ * 9.; }
        else if (vKind < 2.5) { a = smoothstep(1., .3, r) * .75 * in_ * out_; c = uLight * vec3(1.5, 1.75, 1.8); }
        else if (vKind < 3.5) { float d = n(q * 2.4 + vSeed * 60.) * .55 + n(q * 6. + vSeed * 9. + uTime * .2) * .45; a = smoothstep(1., .1, r + (d - .45) * .8) * in_ * out_ * .13; c = uLight * vec3(1.25, 1.45, 1.5); }
        else if (vKind < 4.5) { a = 0.; c = vec3(1., .38, .1) * smoothstep(1., 0., r) * out_ * 2.6 * (.6 + .4 * sin(uTime * 9. + vSeed * 40.)); }
        else if (vKind < 5.5) { float d = n(vec2(q.x * 2.2 + vSeed * 9., q.y * 1.6 - uTime * 3.2 + vSeed * 30.)); float k = smoothstep(1., .1, r + d * .75); a = 0.; c = mix(vec3(1., .16, .02), vec3(1., .72, .3), k * out_) * k * in_ * out_ * 3.2; }
        else { a = smoothstep(1., .7, r) * out_; c = uLight * vec3(.6, .56, .5); }
        if (uSoft > .5) { float z = texture2D(tDepth, gl_FragCoord.xy / uSize).x, zz = uNear.x * uNear.y / (uNear.y - z * (uNear.y - uNear.x)); float k = clamp((zz - vZ) / (vKind < .5 || vKind > 2.5 ? .9 : .1), 0., 1.) * smoothstep(.3, 1.6, vZ); if (vKind < .5 || (vKind > 2.5 && vKind < 3.5)) k *= smoothstep(1.5, 9., vZ); a *= k; c *= vKind > .5 && vKind < 1.5 || vKind > 3.5 && vKind < 5.5 ? k : 1.; }
        bool light = vKind > .5 && vKind < 1.5 || vKind > 3.5 && vKind < 5.5; gl_FragColor = light ? vec4(c, 0.) : vec4(c * a, a);
      }`
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; let at = 0, lo = max, hi = -1, clock = 0;
  const api = {
    mesh, u,
    one(kind, x, y, z, vx, vy, vz, life, size, delay = 0) { const i = at++ % max, o = i * 4; from[o] = x; from[o + 1] = y; from[o + 2] = z; from[o + 3] = clock + delay; go[o] = vx; go[o + 1] = vy; go[o + 2] = vz; look[o] = kind; look[o + 1] = life; look[o + 2] = size; look[o + 3] = Math.random(); lo = Math.min(lo, i); hi = Math.max(hi, i); },
    /** Stone struck: a skirt of dust along the floor, a column of it, and grit. */
    dust(x, y, z, r, power = 1) { for (let i = 0, n = Math.round(16 + r * 5 * power); i < n; i++) { const a = rnd(TAU), s = rnd(1, 0.3) * r * 2.3 * power; api.one(DUST, x + Math.sin(a) * r * 0.3, y + rnd(0.5), z + Math.cos(a) * r * 0.3, Math.sin(a) * s, rnd(2.4, 0.2) * power, Math.cos(a) * s, rnd(2.6, 1.1), rnd(1.5, 0.6) * (0.6 + r * 0.14)); } for (let i = 0; i < 7 * power; i++) api.one(DUST, x + both(), y + rnd(1), z + both(), both() * 2, rnd(9, 3) * power, both() * 2, rnd(2.8, 1.4), rnd(1.7, 0.8)); for (let i = 0; i < 22 * power; i++) { const a = rnd(TAU), s = rnd(8, 2) * power; api.one(CHIP, x, y + 0.2, z, Math.sin(a) * s, rnd(11, 4) * power, Math.cos(a) * s, rnd(1.4, 0.7), rnd(0.06, 0.02)); } },
    sparks(x, y, z, n = 26, speed = 9, dx = 0, dz = 0) { for (let i = 0; i < n; i++) { const a = rnd(TAU), s = rnd(speed, speed * 0.2); api.one(SPARK, x, y, z, Math.sin(a) * s + dx, rnd(speed * 0.8, -speed * 0.1), Math.cos(a) * s + dz, rnd(0.7, 0.2), rnd(0.032, 0.014)); } },
    /** Water struck: a crown of drops and the mist it leaves. */
    splash(x, y, z, r, power = 1) { const n = Math.round((26 + r * 16) * power); for (let i = 0; i < n; i++) { const a = rnd(TAU), s = rnd(1, 0.45) * (2 + r * 1.3) * power; api.one(DROP, x + Math.sin(a) * r * 0.5, y, z + Math.cos(a) * r * 0.5, Math.sin(a) * s, rnd(1, 0.35) * (5 + r * 1.9) * power, Math.cos(a) * s, rnd(1.5, 0.6), rnd(0.085, 0.025)); } for (let i = 0; i < n / 4; i++) { const a = rnd(TAU), s = rnd(r * 1.3); api.one(MIST, x + Math.sin(a) * r * 0.4, y + rnd(0.6), z + Math.cos(a) * r * 0.4, Math.sin(a) * s, rnd(5, 1) * power, Math.cos(a) * s, rnd(1.9, 0.8), rnd(1.4, 0.5) * (0.5 + r * 0.16)); } },
    /** A curtain along a line: for waves and claws dragged through water. */
    line(kind, a, b, n, lift, spread, life, size) { for (let i = 0; i < n; i++) { const k = Math.random(); api.one(kind, a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k, both() * spread, rnd(lift, lift * 0.25), both() * spread, rnd(life, life * 0.4), rnd(size, size * 0.4)); } },
    update(dt, frame, camera) { clock += dt; u.uTime.value = clock; u.tDepth.value = frame.depth; u.uSize.value.set(...frame.size); u.uNear.value.set(camera.near, camera.far); u.uWater.value = frame.u.water.value; if (hi >= 0) { for (const b of A) { b.clearUpdateRanges(); b.addUpdateRange(lo * 4, (hi - lo + 1) * 4); b.needsUpdate = true; } lo = max; hi = -1; } },
    clear() { for (let i = 0; i < max; i++) from[i * 4 + 3] = -99; lo = 0; hi = max - 1; }, dispose() { g.dispose(); m.dispose(); }
  };
  return api;
}
