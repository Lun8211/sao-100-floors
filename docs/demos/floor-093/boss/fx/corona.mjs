// 反天使的日冕：她頭後的光環像日蝕一樣，往外散出一整圈柔光（層主 2026-12-28：原本的枝刺、結晶與菱形刻痕太有稜角）。
//   日冕：貼著光環往外散的絲光，血條越後面越長。
//   冕流：十二個方位對應十二根黑鋼樁。亮起一根，那個方位就伸出一道長長的光，根部寬、越往外越細，像飄著的薄紗。
//   日暈：外面再一圈很淡的光環。亮起的方位上各有一團幻日，遠遠看也數得出亮了幾根。
//   日珥：光環邊緣一小簇一小簇捲起來的光。
// 全部畫在一張面片上，只畫一次。光來自頭後的光環，碰到不會受傷，也不照向別的地方。
import * as THREE from 'three';
import { MIST } from '../../core/aurora.mjs';
import { CFG } from '../rules/config.mjs';
import { sin, cos, PI, min, smooth, ease } from '../../core/math.mjs';

const N = CFG.arena.pillars,
  REACH = 1.9; // 面片的一半，公尺
export const LIMB = 0.225; // 光環內圈的半徑（正式 Demo 的 models/captain.mjs）
// 第幾個亮的樁，用哪一個方位：正上方、左、右、再左……
export const ORDER = Array.from({ length: N }, (_, i) => (i === 0 ? 0 : i % 2 ? N - (i + 1) / 2 : i / 2));

const fragmentShader = phone => `
  uniform float uT, uA, uK, uB, uLimb, uTall, uHalo, uWarm; uniform vec2 uOn[${N}]; varying vec2 v;
  ${MIST}
  vec2 turn(vec2 d, float a){ float c = cos(a), s = sin(a); return vec2(c * d.x - s * d.y, s * d.x + c * d.y); }
  float bell(float x, float w){ x /= w; return exp(-x * x); }
  void main(){
    float r = length(v), h = r - uLimb; if (r > ${REACH.toFixed(2)} || h < -.06) discard;
    vec2 d = v / r;
    // 雜訊取在方向上，繞一圈首尾相接。絲光越往外彎得越多，不是一根根直的
    vec2 e = turn(d, (mn(d * 2.1 + vec2(uT * .05, 7.)) - .5) * 1.25 * h);
    float fan = mn(e * 4.6 + vec2(3., uT * .06)), mid = mn(e * 13. + vec2(h * .8 - uT * .1, 9.)), fine = ${phone ? 'mid' : 'mn(e * 37. + vec2(h * 1.6 - uT * .22, 21.))'}, silk = pow(.12 + .62 * mid + .5 * fine, 1.5);
    float a = atan(e.x, e.y) / 6.28318 * ${N}., near = floor(a + .5), lit = 0., dusk = 0., dog = 0.;
    // 冕流：只看最近的三個方位，相加才不會在交界切一刀
    for (int j = -1; j <= 1; j++) {
      float i = near + float(j); vec2 on = uOn[int(mod(i + ${N}., ${N}.))]; if (on.x < .004) continue;
      float off = (a - i) * 6.28318 / ${N}., sway = (mn(vec2(i * 3.7 + 11., uT * .16)) - .5) * .34 * h, far = uTall * (.55 + 1.5 * on.x), u = h / far, w = mix(.23, .035, smoothstep(0., .85, u));
      float s = on.x * bell(off + sway, w) * exp(-max(0., u) * 1.5) * smoothstep(1.35, .55, u); lit += s; dusk += s * on.y;
      float g = on.x * (bell(off, .13) * bell(r - uHalo, .045) * .8 + bell(off, .06) * step(uHalo, r) * exp(-(r - uHalo) / .2) * .3); dog += g; dusk += g * on.y;
    }
    float tall = uTall * (.2 + 1.05 * fan * fan), corona = exp(-max(0., h) / tall) * (.22 + .95 * silk) * smoothstep(-.012, .02, h);
    float puff = smoothstep(.56, .82, mn(d * 7.5 + vec2(uT * .09, 40.))) * bell(h - .035 - .03 * mid, .03);
    float ring = (bell(r - uHalo, .1) * .2 + bell(r - uHalo, .026) * .24) * (.4 + .75 * mn(d * 2.6 + vec2(uT * .07, 60.))), wave = bell(h - (1. - uB) * 1.5, .16) * uB * uB * .7;
    float rim = smoothstep(${REACH.toFixed(2)}, ${(REACH * 0.72).toFixed(2)}, r), I = corona * (.55 + .65 * uK) + lit * (.24 + 1.05 * silk) + puff * (.2 + .4 * uK) + ring * (.3 + .9 * uK) + dog * (.5 + .3 * uK) + wave * silk;
    // 亮的地方壓下來，絲光才看得見；最亮的留給光環自己
    I = 1.08 * (1. - exp(-I)) * mix(.55, 1., smoothstep(0., .14, h));
    // 冷白 → 極光青 → 淡紫。睡過頭、再也不會熄的樁偏紫
    float x = h / max(.2, uTall * 1.5); vec3 white = mix(vec3(.96, 1., .99), vec3(1., .97, .88), uWarm), body = mix(vec3(.5, .9, .86), vec3(1., .74, .36), uWarm), edge = mix(vec3(.5, .42, .95), vec3(.92, .38, .3), uWarm);
    vec3 c = mix(mix(white, body, smoothstep(.05, .7, x)), edge, smoothstep(.4, 1.25, x + ring)); c = mix(c, vec3(.68, .52, 1.), clamp(dusk / max(.001, lit + dog), 0., 1.) * clamp((lit + dog) / max(.05, I), 0., 1.) * .75);
    c = mix(c, white, clamp(lit * .28 + dog * .55, 0., .55)); gl_FragColor = vec4(c * I * uA * rim, 1.);
  }`;

export function createCorona({ parent, phone = false }) {
  const u = v => ({ value: v }),
    on = Array.from({ length: N }, () => new THREE.Vector2()),
    U = { uT: u(0), uA: u(0), uK: u(0), uB: u(0), uLimb: u(LIMB), uTall: u(0.1), uHalo: u(0.6), uWarm: u(0), uOn: u(on) },
    mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(REACH * 2, REACH * 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: U,
        vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: fragmentShader(phone),
      }),
    );
  mesh.name = 'anti-corona';
  mesh.visible = false;
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  parent.add(mesh);
  return {
    mesh,
    warm: U.uWarm,
    // halo：頭後的光環（位置、傾斜、放大多少）；k 強度；open 展開幾成（0～1）；burst 剛變強的那一下；lights：十二個方位亮不亮（2 是再也不會熄）
    // show：她要隱身時是 0；any：有沒有任何一根亮著
    update(dt, { clock, halo, k, open, burst, show, lights, any, calm }) {
      mesh.visible = show > 0.02;
      if (!mesh.visible) return;
      for (let i = 0; i < N; i++) {
        // 朝下的短一點，不會照到地上
        const to = min(1, lights[i]) * (0.55 + 0.45 * smooth((cos((i / N) * PI * 2) + 1) / 1.3));
        on[i].x += (to - on[i].x) * ease(to > on[i].x ? 5 : 3, dt);
        on[i].y += ((lights[i] > 1 ? 1 : 0) - on[i].y) * ease(3, dt);
      }
      mesh.position.copy(halo.position);
      mesh.position.z -= 0.004; // 緊貼在光環後面、翼的前面，整圈才看得見
      mesh.rotation.x = halo.rotation.x;
      const swell = burst * (1 - burst) * 4;
      U.uT.value = clock;
      U.uK.value = min(1, k);
      U.uB.value = burst;
      U.uLimb.value = LIMB * halo.scale.x;
      U.uTall.value = (0.13 + 0.27 * open + (any ? 0.09 : 0)) * (1 + 0.35 * swell) * (1 + 0.04 * sin(clock * 1.57));
      U.uHalo.value = LIMB * halo.scale.x + 0.3 + 0.36 * open + 0.1 * swell;
      U.uA.value = show * (0.3 + 0.6 * min(1, k) + 0.5 * swell) * calm;
    },
    clear() {
      mesh.visible = false;
      for (const q of on) q.set(0, 0);
    },
    dispose() {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
