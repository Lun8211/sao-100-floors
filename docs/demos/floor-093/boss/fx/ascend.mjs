// 反天使讓她「看得出變強了」的部分：遠遠看輪廓就知道。強度 k 由兩件事決定：打到第幾條血、亮著幾根樁。
//   背後的日冕（corona.mjs）：光環往外散出一整圈柔光，血條越後面越長；亮一根樁，就伸出一道長長的冕流（從正上方開始，左右輪流）。
//   腳下的年輪：同樣十二格，亮幾格就是幾根。鎧甲上浮出細根的紋路，整個人有一圈輪廓光；雙翼維持一對，只變亮、微張（boss.md：不增加）。
//   身邊夜色的花瓣與光屑往她身後飄，走得快就拖成一道尾。
// 她要隱身的招（無光之影、花影齊斬）期間全部收起；斬斷主根之後全部熄滅。規則在 combat.mjs，這裡只讀。
import * as THREE from 'three';
import { MIST } from '../../core/aurora.mjs';
import { PETAL_EDGE } from '../../core/petal-shape.mjs';
import { CFG } from '../rules/config.mjs';
import { createCorona, ORDER } from './corona.mjs';
import { sin, cos, PI, min, max, smooth, clamp, ease } from '../../core/math.mjs';
const N = CFG.arena.pillars;
const might = (bar, lit) => (bar > 2 ? 0 : min(1.25, [0.06, 0.26, 0.46][bar] + (lit ? 0.34 + 0.2 * lit : 0))); // 第一根樁就跳很大一步：兩個人打，常常只會看到一根

export function createAscend({ root, cap, phone = false, flash }) {
  const u = v => ({ value: v }),
    lights = Array.from({ length: N }, () => 0),
    S = { k: 0, burst: 0, wing: 0, vx: 0, vz: 0, px: 0, pz: 0, on: 0 };
  let clock = 0;
  const glow = (geo, name, vs, fs, uni) => {
    const m = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uT: u(0), uA: u(0), uK: u(0), uOn: u(lights), ...uni }, vertexShader: vs, fragmentShader: fs,
      }),
    );
    m.name = name;
    m.visible = false;
    m.frustumCulled = false;
    return m;
  };
  const FLAT =
      'varying vec2 v; void main(){ v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    HEAD = `uniform float uT, uA, uK, uOn[${N}]; varying vec2 v; const vec3 TEAL = vec3(.44, .95, .84), PALE = vec3(.86, 1., .97), DUSK = vec3(.66, .55, 1.);\n`;
  // 背後的日冕：亮幾根樁就有幾道長冕流
  const corona = createCorona({ parent: cap.root, phone });
  // 腳下的年輪
  const seal = glow(
    new THREE.PlaneGeometry(5.2, 5.2).rotateX(-PI / 2),
    'anti-seal',
    'varying vec2 v; void main(){ v = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    HEAD +
      MIST +
      `void main(){ float r = length(v), a = atan(v.x, v.y); if (r > 2.5) discard; float fog = mn(v * .9 + vec2(uT * .11, -uT * .07)) * .65 + mn(v * 2.1 - uT * .09) * .35; float n = fract(a / 6.28318) * ${N}., i = floor(n), f = abs(fract(n) - .5), on = uOn[int(mod(i, ${N}.))], lit = min(1., on), w = f * 6.28318 / ${N}. * r, wob = .03 * sin(a * 5. + 1.) + .02 * sin(a * 11.);
      float q1 = (r - 1.5 + wob * 2.) / .17, q2 = (r - 2.05 - wob * 2.) / .2, rings = (exp(-q1 * q1) * .5 + exp(-q2 * q2) * .34 + exp(-r * r * .7) * .3) * smoothstep(.2, .8, fog) * smoothstep(2.5, 2.1, r), cell = smoothstep(.5, .28, f) * smoothstep(1.45, 1.72, r) * smoothstep(2.15, 1.88, r), pulse = .75 + .25 * sin(uT * 4. - r * 5.);
      float root = (w - .035 * sin(r * 5. + i)) / .13, roots = exp(-root * root) * lit * smoothstep(.2, .9, r) * smoothstep(1.7, 1.1, r) * .5; vec3 c = mix(TEAL, DUSK, step(1.5, on)); gl_FragColor = vec4((TEAL * rings * (.3 + .7 * uK) + c * cell * (lit * .85 * pulse + .035 + .05 * uK) + c * roots * .9) * uA, 1.); }`,
  );
  root.add(seal);
  seal.renderOrder = 0;
  // 夜色的花瓣與光屑：位置全由著色器算，只給她的位置與速度
  const M = phone ? 34 : 80,
    g = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(1, 1);
  g.index = q.index;
  g.setAttribute('position', q.attributes.position);
  g.setAttribute('uv', q.attributes.uv);
  g.setAttribute(
    'aR',
    new THREE.InstancedBufferAttribute(
      new Float32Array(M * 4).map(() => Math.random()),
      4,
    ),
  );
  g.instanceCount = M;
  const motes = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uT: u(0), uK: u(0), uB: u(0), uO: u(new THREE.Vector3()), uV: u(new THREE.Vector2()) },
      vertexShader: `attribute vec4 aR; uniform float uT, uK, uB; uniform vec3 uO; uniform vec2 uV; varying vec2 v; varying float vA, vF; void main(){ v = uv * 2. - 1.; vF = step(aR.w, .42); float t = fract(uT * mix(.38, .62, aR.x) + aR.y), age = t / mix(.38, .62, aR.x), a = aR.z * 6.28318 + uT * .3, r = .28 + .42 * aR.x + t * (.25 + uB * 2.6);
      vec3 c = uO + vec3(sin(a) * r, .25 + aR.w * 1.7 + t * mix(1.1, -.35, vF) + uB * .5 * t, cos(a) * r); c.xz -= uV * age * .34; c.y = max(.04, c.y); vA = smoothstep(0., .12, t) * smoothstep(1., .55, t) * smoothstep(aR.y * .9, aR.y * .9 + .12, uK + uB); float s = mix(.026, .085, vF) * (.7 + .6 * aR.x), w = aR.z * 30. + uT * mix(1., 3.5, vF); vec2 p = vec2(position.x * mix(1., .42, vF), position.y * mix(1., 1.9, vF)) * s; p = vec2(p.x * cos(w) - p.y * sin(w), p.x * sin(w) + p.y * cos(w)); vec4 e = viewMatrix * vec4(c, 1.); e.xy += p; gl_Position = projectionMatrix * e; if (vA < .01) gl_Position = vec4(2., 2., 2., 1.); }`,
      fragmentShader:
        PETAL_EDGE +
        // 夜色的花瓣，和雙翼同一種：根部近黑，邊緣褪成灰粉
        'varying vec2 v; varying float vA, vF; void main(){ float d = length(v); if (vF > .5) { float e = petalEdge(vec2(v.x * .44, v.y * .51 + .51)); if (e > 0.) discard; float pale = smoothstep(-.6, 0., e) * .75 + smoothstep(.2, 1., v.y) * .25; gl_FragColor = vec4((mix(vec3(.05, .03, .07), vec3(.5, .3, .4), pale) + vec3(.1, .34, .3) * smoothstep(-.3, 0., e) * .3) * vA, vA); } else { float e = exp(-d * d * 4.) * (1. - smoothstep(.8, 1., d)); gl_FragColor = vec4(mix(vec3(.4, .95, .84), vec3(1.), exp(-d * 6.)) * e * vA * 1.3, 0.); } }',
    }),
  );
  motes.name = 'anti-motes';
  motes.visible = false;
  motes.frustumCulled = false;
  motes.renderOrder = 3;
  root.add(motes);
  // 鎧甲上的細根紋路：接在原本的材質後面，不改正式 Demo 的檔案
  const vein = { value: 0 },
    veinT = { value: 0 },
    dusk = { value: 0 };
  {
    const m = cap.armorMat,
      before = m.onBeforeCompile;
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r);
      if (!/vRaw/.test(s.fragmentShader)) return;
      Object.assign(s.uniforms, { uVein: vein, uVeinT: veinT, uDusk: dusk });
      s.fragmentShader = s.fragmentShader
        .replace(
          'varying vec3 vRaw;',
          'varying vec3 vRaw; uniform float uVein, uVeinT, uDusk;\n#ifndef VEIN_ON\n#define VEIN_ON 1.\n#endif\n',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
      if (uVein > .01) { vec3 vp = vRaw * vec3(13., 7., 13.); float n1 = ns(vp + ns(vp * 1.7) * 1.3), crack = smoothstep(.055, .0, abs(n1 - .5)), run = .45 + .55 * pow(.5 + .5 * sin(vRaw.y * 9. - uVeinT * 3.2 + n1 * 5.), 3.), up = smoothstep(.1, .75, vRaw.y + uVein * .5); totalEmissiveRadiance += mix(vec3(.3, .95, .82), vec3(.62, .5, 1.), uDusk) * crack * run * up * uVein * 1.7 * VEIN_ON; float edge = pow(1. - clamp(abs(dot(normalize(normal), normalize(vViewPosition))), 0., 1.), 3.); totalEmissiveRadiance += mix(vec3(.2, .85, .74), vec3(.5, .42, .95), uDusk) * edge * uVein * 1.15; }`,
        );
    };
    m.customProgramCacheKey = () => 'anti-vein';
    m.needsUpdate = true;
  }

  return {
    S,
    corona,
    might,
    gain() {
      S.burst = 1;
    },
    get wing() {
      return S.wing;
    },
    // slots：十二根樁的狀態；show：0～1，要隱身時是 0；wink(i)：開場時第 i 根樁亮不亮
    update(dt, g, { slots, lit, show, dead, wink, at }) {
      clock += dt;
      const b = g.boss,
        want = dead || b.released ? 0 : might(b.bar, lit),
        h = max(dt, 0.001),
        calm = flash.calm ? 0.6 : 1;
      S.k += (want - S.k) * ease(want > S.k ? 3.2 : 4.5, dt);
      S.burst = max(0, S.burst - dt * 1.1);
      S.on += ((dead ? 0 : show) - S.on) * ease(show > S.on ? 5 : 20, dt);
      const k = S.k,
        A = S.on;
      let rank = 0;
      lights.fill(0);
      for (let i = 0; i < N; i++) {
        const s = slots[i];
        if (!dead && s && !s.off && s.t > at) {
          lights[ORDER[rank++]] = s.gone ? 2 : 1;
        }
      }
      if (!dead && !rank) for (let i = 0; i < N; i++) lights[i] = max(0, wink(i));
      const K = cap.root.visible ? A : 0,
        open = smooth(clamp(k / 0.8));
      // 雙翼：同一對，羽緣變亮；光環變大。微張的量交給姿勢（court.mjs 讀 wing）
      if (b.bar < 3 && !dead) {
        cap.wings.glow.value += (max(0, k - 0.1) * 0.35 + S.burst * 0.9) * K * calm; // 只亮一點點，不然花瓣會泛綠
        cap.wings.twigs.material.emissiveIntensity += (k * 0.7 + S.burst * 0.6) * K;
        cap.halo.scale.setScalar(1 + 0.32 * k * K);
      }
      corona.update(dt, { clock, halo: cap.halo, k, open, burst: S.burst, show: K, lights, any: rank > 0, calm });
      seal.visible = K > 0.02;
      if (seal.visible) {
        const q = seal.material.uniforms;
        seal.position.set(b.x, 0.042, b.z);
        seal.rotation.y = clock * 0.1;
        seal.scale.setScalar(0.72 + 0.3 * open + 0.5 * S.burst * S.burst);
        q.uT.value = clock;
        q.uK.value = min(1, k);
        q.uA.value = K * (0.2 + 0.55 * min(1, k) + S.burst * 0.25) * (1 - 0.6 * smooth((b.air || 0) / 2)) * calm;
      }
      S.vx += (clamp((b.x - S.px) / h, -9, 9) - S.vx) * ease(7, dt);
      S.vz += (clamp((b.z - S.pz) / h, -9, 9) - S.vz) * ease(7, dt);
      S.px = b.x;
      S.pz = b.z;
      motes.visible = K > 0.05 && (k > 0.12 || S.burst > 0);
      if (motes.visible) {
        const q = motes.material.uniforms;
        q.uT.value = clock;
        q.uK.value = min(1, k * 1.15) * K;
        q.uB.value = S.burst;
        q.uO.value.set(b.x, b.air || 0, b.z);
        q.uV.value.set(S.vx, S.vz);
      }
      vein.value = K * (max(0, k - 0.12) * 1.25 + S.burst) * calm;
      veinT.value = clock;
      dusk.value = slots.some(s => s?.gone) ? 1 : 0;
      S.wing = b.bar > 2 || dead ? 0 : lit ? min(0.55, 0.3 + 0.12 * lit) : 0;
    },
    clear() {
      Object.assign(S, { k: 0, burst: 0, wing: 0, vx: 0, vz: 0, on: 0 });
      lights.fill(0);
      seal.visible = motes.visible = false;
      corona.clear();
      vein.value = 0;
      cap.halo.scale.setScalar(1);
    },
    dispose() {
      corona.dispose();
      for (const m of [seal, motes]) {
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
      }
      q.dispose();
    },
  };
}
