// 南門外平台：沿城牆外側的一段弧，外緣是黑鋼護欄，主根從邊緣垂下雲海（floors/floor-093/map.yaml 的 south-terrace）。
// 護欄就是走得到的邊界，位置在 castle-map.mjs 的 TERRACE。角度 a 從正南往東算。
import * as THREE from 'three';
import { V, limb, kit, merge, barkMap } from '../core/build.mjs';
import { GL } from '../core/look.mjs';
import { sin, cos, PI, max, abs, hypot, atan2, sqrt, lehmer } from '../core/math.mjs';
import { HILL } from './far-hill.mjs';
import { NOISE, uN2 } from '../core/noise.mjs';
import { inSteps } from '../core/steps.mjs';
import { TERRACE, BENCHES, SCOPES, ROOTS } from './castle-map.mjs';

const { x: CX, z: CZ, rail: RAIL, edge: EDGE, half: HALF } = TERRACE,
  on = (a, r, y = 0) => [CX + sin(a) * r, y, CZ + cos(a) * r],
  PATH = 219, // 石板路從這裡鋪到護欄
  PAVILION = 3.7 / RAIL; // 階梯出口的亭子佔掉護欄中間這一段（弧度）

// 沿著弧鋪的石板：貼圖照長度重複，和街道同一種石板
export function arcPaving(r0 = PATH, r1 = RAIL - 1, half = HALF, n = 120) {
  const P = [],
    U = [],
    I = [];
  for (let i = 0; i <= n; i++) {
    const a = -half + (i / n) * half * 2;
    for (const r of [r0, r1]) {
      P.push(...on(a, r, 0.028));
      U.push((r - r0) / 11, (a * r1) / 14);
    }
    if (i < n) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}

// 斷崖：一層一層的岩架，崖頂與岩架上積著雪，往下沒入雲裡。uv 是 [沿著崖走幾公尺, 離崖頂幾公尺]
const cliffMaterial = dawn =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uT: { value: 0 }, uN2, uMood: { value: new THREE.Vector2(dawn ? 1 : 0, 0) } },
    vertexShader:
      'varying vec3 vW, vN; varying vec2 vQ; void main(){ vW = position; vN = normal; vQ = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader:
      NOISE +
      `varying vec3 vN; varying vec2 vQ; uniform vec2 uMood; void main(){ ${HILL} vec2 q = vQ;
        float a = n2(q * vec2(.03, .07)), b = n2(q * vec2(.13, .3) + 7.), c = n2(q * vec2(.6, 1.1) + 3.) * .6 + n2(q * vec2(2.1, 3.7) + 5.) * .4, crack = smoothstep(.56, .74, n2(q * vec2(.3, .035) + 11.));
        float layer = fract(q.y * .13 + a * 1.7 + b * .3), ledge = smoothstep(.62, .8, layer) * smoothstep(1., .93, layer);
        vec3 k = rock * (.95 + 1.5 * b + .7 * c) * (1. - .55 * crack) * (.7 + .5 * layer);
        k = mix(k, snow * .75, ledge * smoothstep(.3, .62, c * .6 + b * .5) * .8);
        k = mix(k, snow, smoothstep(2.6 + 2. * b, .3, q.y) * .75);
        k = mix(k, haze * .8, smoothstep(9., 42., q.y) * .85);
        gl_FragColor = vec4(mix(k, haze, smoothstep(160., 900., length(cameraPosition - vW)) * .7), 1.); }`,
  });

export const southTerrace = inSteps(function* ({ mats, env, black, land, put, low = false, dawn = false }) {
  const { std } = mats;
  // 樓板：外緣到護欄外一公尺多，往下看得到厚度
  {
    const g = new THREE.RingGeometry(200, EDGE, 96, 2, PI * 1.5 - 1.22, 2.44).rotateX(-PI / 2).translate(CX, 0.01, CZ),
      o = put(new THREE.Mesh(g, land));
    o.name = 'rim';
  }
  /* ---------- 護欄 ---------- */
  {
    const k = kit(),
      gap = low ? 4.6 : 2.9,
      // 一段護欄：由 p 到 q，兩頭與中間立柱，上下兩道橫桿
      span = (p, q, tall) => {
        const [dx, dz] = [q[0] - p[0], q[2] - p[2]],
          L = hypot(dx, dz),
          ry = -atan2(dz, dx);
        for (const [y, w] of [
          [0.62, 0.075],
          [1.16, 0.13],
        ])
          k.box(L + 0.04, w, w, (p[0] + q[0]) / 2, y, (p[2] + q[2]) / 2, ry);
        k.box(L + 0.1, 0.2, 0.42, (p[0] + q[0]) / 2, 0, (p[2] + q[2]) / 2, ry);
        // 高的那幾根也比鏡頭低：鏡頭會退到護欄外面，太高會擋在眼前
        k.box(tall ? 0.36 : 0.17, tall ? 1.72 : 1.32, tall ? 0.36 : 0.17, p[0], 0, p[2], ry);
        k.spire(tall ? 0.32 : 0.15, tall ? 0.6 : 0.26, p[0], tall ? 1.72 : 1.32, p[2]);
      };
    for (const s of [-1, 1]) {
      const n = Math.round(((HALF - PAVILION) * RAIL) / gap),
        at = i => on(s * (PAVILION + ((HALF - PAVILION) * i) / n), RAIL);
      for (let i = 0; i < n; i++) span(at(i), at(i + 1), i % 8 === 0);
      // 兩頭：從護欄拉回牆腳，封住
      const m = Math.round((RAIL - 203.4) / gap),
        back = i => on(s * HALF, RAIL - ((RAIL - 203.4) * i) / m);
      for (let i = 0; i < m; i++) span(back(i), back(i + 1), i % 4 === 0);
      span(back(m), on(s * HALF, 203), true);
    }
    // 石板路內側的路緣：石板和霜地之間才不會一刀切
    for (let i = 0, n = low ? 64 : 110; i < n; i++) {
      const a = -HALF + ((i + 0.5) / n) * HALF * 2,
        [x, , z] = on(a, PATH - 0.12);
      if (abs(x) < 6.5) continue; // 南門出來的路直直通到亭子
      k.box((HALF * 2 * PATH) / n + 0.03, 0.07, 0.34, x, 0, z, a);
    }
    // 長椅面向雲海；望遠鏡架在護欄邊
    for (const [x, z, f] of BENCHES) {
      const put1 = (w, h, d, u, y, v) => k.box(w, h, d, x + cos(f) * u + sin(f) * v, y, z - sin(f) * u + cos(f) * v, f);
      put1(1.9, 0.09, 0.5, 0, 0.44, 0);
      put1(1.9, 0.42, 0.07, 0, 0.62, -0.27);
      for (const u of [-0.75, 0.75]) put1(0.12, 0.44, 0.46, u, 0, 0);
    }
    for (const [x, z, f] of SCOPES) {
      k.box(0.16, 1.18, 0.16, x, 0, z);
      k.box(0.5, 0.1, 0.5, x, 0, z);
      for (const [r0, r1, l, z0] of [
        [0.055, 0.055, 0.5, -0.42],
        [0.075, 0.075, 0.55, 0.06],
        [0.095, 0.11, 0.5, 0.56],
        [0.14, 0.14, 0.05, 0.82],
      ])
        k.list.push({
          g: new THREE.CylinderGeometry(r1, r0, l, 10).rotateX(PI / 2).translate(0, 0, z0),
          m: new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.08, f, 0, 'YXZ')).setPosition(x, 1.3, z),
        });
    }
    yield;
    const rail = put(k.mesh(black, 'edge-rail'));
    rail.frustumCulled = false;
  }
  yield;
  /* ---------- 樓板的斷面與缺口兩側的斷崖：抬頭低頭都看得到，不能是薄薄一片 ---------- */
  {
    const P = [],
      U = [],
      I = [],
      ROWS = 6,
      // pts：崖頂一串點；top、deep：第 i 點的崖頂多高、往下多深；out：朝缺口的方向，岩面往那邊凹凸
      wall = (pts, top, deep, out) => {
        const o = P.length / 3;
        let along = 0;
        pts.forEach(([x, z], i) => {
          if (i) along += hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
          const [nx, nz] = out(i);
          for (let j = 0; j <= ROWS; j++) {
            const t = j / ROWS,
              w = j ? 1.5 * sin(i * 2.7 + j * 1.9) + 1.1 * sin(i * 1.1 - j * 2.6) - 3.5 * t * t : 0;
            P.push(x + nx * w, top(i) - deep(i) * t, z + nz * w);
            U.push(along, deep(i) * t);
          }
        });
        for (let i = 0; i + 1 < pts.length; i++)
          for (let j = 0; j < ROWS; j++) {
            const a = o + i * (ROWS + 1) + j,
              b = a + ROWS + 1;
            I.push(a, a + 1, b, a + 1, b + 1, b);
          }
      },
      N = 90,
      A = 1.22,
      rim = i => -A + (i / N) * A * 2,
      flat = (a, r) => [CX + sin(a) * r, CZ + cos(a) * r];
    wall(
      Array.from({ length: N + 1 }, (_, i) => flat(rim(i), EDGE)),
      () => 0.02,
      i => 24 + 3 * sin(i * 0.7),
      i => [sin(rim(i)), cos(rim(i))],
    );
    // 兩側往外的地是緩升的（castle-scene 的 outland），斷崖的上緣跟著它
    for (const s of [-1, 1]) {
      const a = s * (PI * 0.38),
        n = 26,
        r = i => 224 + (i / n) ** 1.6 * 900;
      wall(
        Array.from({ length: n + 1 }, (_, i) => flat(a, r(i))),
        i => -0.35 + max(0, r(i) - 250) * 0.035,
        i => 46 + 6 * sin(i * 1.3),
        () => [-s * cos(a), s * sin(a)],
      );
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    const o = put(new THREE.Mesh(g, cliffMaterial(dawn)));
    o.name = 'edge-cliff';
    o.frustumCulled = false;
  }
  yield;
  /* ---------- 從邊緣垂下去的主根：拱過護欄旁的路，人從底下走 ---------- */
  {
    const roots = ROOTS.flatMap(([x, w, n]) =>
      Array.from({ length: 5 }, (_, i) => {
        const q = (i / 5) * PI * 2 + n,
          r = i ? w * 0.42 : w * 0.8,
          X = x + (i ? cos(q) * w * 1.5 : 0),
          zc = 320 + sqrt(228 * 228 - X * X),
          tw = (k, a) => (i ? cos(q + k * 2.4) * w * a : 0),
          up = i ? max(0, sin(q)) * w * 0.9 : 0;
        return {
          g: limb(
            [
              V(X * 0.93 + tw(0, 2), -0.9, zc - 20 - i * 1.5),
              V(X * 0.965 + tw(1, 1.6), w * 0.8 + 1.6 + up, zc - 11),
              V(X + tw(2, 1.1), w * 1.1 + 2.9 + up, zc - 3),
              V(X + tw(3, 1), -w * 0.8, zc + 2.2 + up * 0.5),
              V(X + tw(4, 1.6), -15, zc + 3.5 + up),
              V(X + tw(5, 3), -30 - n * 3 - i * 4, zc + 6),
            ],
            r,
            r * 0.3,
            30,
            8,
            n * 3 + i,
          ),
        };
      }),
    );
    yield;
    // 和其他地方的主根同一種黑樹皮；一條根將近五十公尺，沿著長度多鋪幾次
    const bark = barkMap(lehmer(93551), 2, 11),
      o = put(
        new THREE.Mesh(
          merge(roots),
          mats.seeThrough(
            mats.emit(
              std('#a39aa6', {
                map: bark, roughness: 0.95, envMap: env, envMapIntensity: 0.6, emissive: '#2b2a33', emissiveIntensity: 0.5,
              }),
              `{ vec3 wn = inverseTransformDirection(normal, viewMatrix); diffuseColor.rgb = mix(diffuseColor.rgb, ${GL.frost} * .5, smoothstep(.62, .97, wn.y) * smoothstep(.42, .7, n2(vW.xz * 1.1 + vW.y) * .5 + n2(vW.xz * 6.) * .5) * .7); }`,
              'edge-root',
            ),
          ),
        ),
      );
    o.name = 'edge-roots';
    o.frustumCulled = false;
  }
});
