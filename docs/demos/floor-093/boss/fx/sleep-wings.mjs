// 睡著的那一刻（反天使，floors/floor-093/boss.md §4）：夜色的花瓣從四面捲過來，在背後聚成一雙翼，再往前合攏，像花苞一樣把人蓋住。
// 接著花瓣一片片鬆開，把光放掉、變回淡粉飄落，露出底下的樹根繭（樹根由 anti-angel.mjs 畫）。
// 花瓣和她的雙翼同一種（core/petal-shape.mjs）。每一片的位置全由著色器算，這裡只給時間、人在哪裡、面向哪裡。
import * as THREE from 'three';
import { PETAL_EDGE } from '../../core/petal-shape.mjs';

const END = 3.5; // 秒：最後一片落地
// 每側幾根羽；三層的羽各由幾片花瓣接成（外層最長）；花瓣放大幾倍（手機片數少，每片大一點才蓋得住）
const SET = {
  phone: { per: 14, chain: [5, 4, 3], big: 1.22, cols: 1 },
  desk: { per: 20, chain: [7, 5, 4], big: 1, cols: 2 },
};

const vertexShader = `
  attribute vec4 aR; attribute vec3 aW; attribute vec2 aK; uniform float uT, uF, uBig; uniform vec3 uO;
  varying vec2 vP; varying float vR, vF, vA, vGo;
  vec3 rim(float u, float s){ return vec3(s * (.16 + 1.75 * u), 1.3 + 1.05 * sin(min(1., u * 1.15) * 2.3), -.36 - .3 * u); }
  // 一根羽上的一點：x 往翼尖、y 從羽根到羽尾。c：0 張開，1 合攏成花苞（頂端收尖、中段最寬）
  // 用角度與半徑過渡，翼是從兩側繞到前面，不會穿過身體。aW：左右（±1）、在翼上的哪裡（0 背上、1 翼尖）、第幾層
  vec3 wing(float x, float y, float c){
    float s = aW.x, u = aW.y, row = aW.z;
    vec3 a = rim(u, s), along = normalize(rim(min(1., u + .05), s) - rim(max(0., u - .05), s)), down = normalize(vec3(s * (.15 + .75 * u), -1., -.2)), side = normalize(along - down * dot(along, down));
    vec3 o = a - vec3(0., row * .05, 0.) + down * y * mix(.5, 1.12, u) * (1. - row * .3) + side * x * .085 + cross(side, down) * row * .025;
    float h = 2.04 - row * .05 - y * (1.94 - row * .56), k = clamp((2.04 - h) / 1.94, 0., 1.), rad = .05 + .62 * sin(pow(k, 1.02) * 2.5) + row * .03, th = mix(3.12, .02, u) - x * .1 / max(rad, .24);
    float A = mix(atan(max(.001, o.x * s), o.z), th, c), Q = mix(length(o.xz), rad, c);
    return vec3(s * sin(A) * Q, mix(o.y, h, c), cos(A) * Q);
  }
  vec3 spin(vec3 v, vec3 k, float a){ return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1. - cos(a)); }
  void main(){
    float come = smoothstep(0., .6, uT - aR.x * .18), c = smoothstep(.62, 1.14, uT - (1. - aW.y) * .12), go = clamp((uT - 1.5 - aR.y * .55 - (1. - aK.x) * .25) / 1.15, 0., 1.);
    // 貼在翼面上的方向：T 往羽尾、B 往翼尖、N 往外
    vec3 p = wing(aK.y * .6, aK.x, c), T = normalize(wing(aK.y * .6, aK.x + .05, c) - p), B = wing(aK.y * .6 + .5, aK.x, c) - p; B = normalize(B - T * dot(B, T)); vec3 N = cross(B, T) * aW.x;
    float a = aK.y * .5 + (aR.w - .5) * .6; vec3 Y = normalize(T * cos(a) + B * sin(a) + N * (.1 + .42 * aR.z * aR.z)), X = normalize(B * cos(a) - T * sin(a) + N * (aR.x - .5) * .5), Z = normalize(cross(X, Y)) * aW.x;
    // 飛過來與飄走的時候翻滾
    vec3 ax = normalize(aR.xyz - .5 + vec3(.01, 0., 0.)); float roll = (1. - come) * (4. + 9. * aR.w) + go * (2.5 + 6. * aR.x); X = spin(X, ax, roll); Y = spin(Y, ax, roll); Z = spin(Z, ax, roll);
    // 從四面捲進來；離開時先往外鬆開，再慢慢落地
    float sw = aR.y * 6.283 + (1. - come) * 1.5; p += vec3(sin(sw) * (2.6 + aR.z * 3.), 1. + aR.w * 3.2, cos(sw) * (2.6 + aR.z * 3.)) * (1. - come);
    float out1 = 1. - (1. - go) * (1. - go); p += N * out1 * (.25 + .75 * aR.x) + vec3(sin(uT * 2.2 + aR.z * 20.), 0., cos(uT * 1.9 + aR.w * 20.)) * .22 * go; p.y += go * (.3 * aR.w) - go * go * (.5 + 1.1 * aR.z);
    // 貼近鏡頭的花瓣縮掉，不然會變成一大片
    mat2 turn = mat2(cos(uF), -sin(uF), sin(uF), cos(uF)); float near = smoothstep(.9, 2.4, distance(vec3(turn * p.xz, p.y).xzy + uO, cameraPosition));
    vec2 q = position.xy; float S = mix(.2, .27, aR.w) * uBig * (1. - .08 * aW.z) * mix(.6, 1., come) * (1. - smoothstep(.8, 1., go)) * near, cup = .24 * (.9 * pow(q.x / .4, 2.) * smoothstep(0., .63, q.y) - .28 * sin(min(1., q.y) * 3.1416)) - .03 * q.y * q.y * q.y;
    p += (X * q.x + Y * q.y + Z * cup) * S; vec3 n = normalize(Z - X * q.x * .9);
    p.xz = turn * p.xz; n.xz = turn * n.xz; p.y = max(.02 + .02 * aR.x, p.y); p += uO;
    vP = q; vR = aR.w; vA = aK.x; vGo = smoothstep(.02, .5, go); vF = abs(dot(n, normalize(cameraPosition - p))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;

const fragmentShader = `
  uniform float uT; varying vec2 vP; varying float vR, vF, vA, vGo;
  ${PETAL_EDGE}
  void main(){
    float e = petalEdge(vP), soft = max(fwidth(e), 1e-4), al = smoothstep(soft * .5, -soft * .5, e); if (al < .04) discard;
    float edge = smoothstep(-.6, 0., e), tip = smoothstep(.1, 1., vP.y), vein = .5 + .5 * sin(vP.x * 15. / (.3 + vP.y) + vR * 6.);
    // 夜色：根部近黑，往羽尾與花瓣的邊緣透出一點灰粉。離開之後把光放掉，變回淡粉
    vec3 night = mix(vec3(.035, .025, .06), vec3(.13, .08, .16), tip) * (.85 + .4 * vR), rose = mix(vec3(.3, .16, .25), vec3(.66, .42, .52), edge), c = mix(night, rose, clamp(edge * .5 + tip * .12 + vA * .22, 0., .8));
    c = mix(c, mix(vec3(.86, .54, .65), vec3(1., .84, .89), max(edge, tip)), vGo) * (.5 + .6 * vF) * (.93 + .1 * vein);
    // 光從花瓣根部透出來；合攏的那一刻整朵亮一下
    float core = exp(-vP.x * vP.x * 26.) * smoothstep(.8, .05, vP.y), shut = smoothstep(.3, 0., abs(uT - 1.16));
    c += vec3(.16, .7, .6) * (core * .16 + edge * .05) * (1. - vGo) + vec3(.3, .95, .82) * shut * (core * .5 + edge * .22);
    gl_FragColor = vec4(c, al);
  }`;

export function createSleepWings({ phone = false }) {
  const { per, chain, big, cols } = phone ? SET.phone : SET.desk,
    W = [],
    K = [];
  for (const s of [-1, 1])
    for (const [row, n] of chain.entries())
      for (let i = 0; i < per; i++)
        for (let j = 0; j < n; j++) {
          W.push(s, (i + 0.5 + row * 0.3 - 0.3) / per, row);
          K.push((0.02 + (j + 0.25 * (i % 2)) / n) * 0.9, (i + j) % 2 ? 1 : -1);
        }
  const count = K.length / 2,
    g = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(0.9, 1.03, cols, 2).translate(0, 0.515, 0);
  g.index = q.index;
  g.setAttribute('position', q.attributes.position);
  g.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(count * 4).map(() => Math.random()), 4));
  g.setAttribute('aW', new THREE.InstancedBufferAttribute(new Float32Array(W), 3));
  g.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(K), 2));
  g.instanceCount = count;
  const u = { uT: { value: 0 }, uF: { value: 0 }, uBig: { value: big }, uO: { value: new THREE.Vector3() } },
    mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, uniforms: u, vertexShader, fragmentShader }));
  mesh.frustumCulled = false;
  mesh.visible = false;
  mesh.name = 'sleep-wings';
  let who = '';
  return {
    mesh,
    // who：誰睡著了；f：面向哪裡
    start(name, f) {
      who = name;
      u.uT.value = 0;
      u.uF.value = f;
      mesh.visible = true;
    },
    // at(who)：這個人的位置
    update(dt, at) {
      if (!mesh.visible) return;
      u.uT.value += dt;
      const { x, z } = at(who);
      u.uO.value.set(x, 0, z);
      mesh.visible = u.uT.value < END;
    },
    clear() {
      mesh.visible = false;
    },
  };
}
