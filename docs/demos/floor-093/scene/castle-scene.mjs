// 守誓騎士城的場景：黑鋼的尖拱城。青色晶燈、窗台上的粉色花燈；窗內沒有火光，全城只有鍛造區有爐火。
import * as THREE from 'three';
import {
  at, merge, kit, canvas, instances, materials, paving, halos, masonry, metric, tiled, shrubs, cherries, auroraRiver, starDust,
  walkable, NOISE, uN2, gem,
} from '../core/build.mjs';
import { sin, cos, PI, max, abs, hypot, atan2, mix, smooth, lehmer, hash, slots, closest } from '../core/math.mjs';
import { createFarHill } from './far-hill.mjs';
import { LAMP } from '../core/look.mjs';
import { stones } from '../core/stone.mjs';
import { quality } from '../core/env.mjs';
import { inSteps } from '../core/steps.mjs';
import { buildHall } from './warm-hall.mjs';
import { raiseHouses } from './castle-houses.mjs';
import { LIT, litPanes } from './near-houses.mjs';
import { streetLight } from './street-light.mjs';
import { streetProps } from './street-props.mjs';
import { baked } from '../core/tile.mjs';
import { gearUp, span } from './castle-gear.mjs';
import { forgeYard } from './forge-yard.mjs';
import { plazaInlay } from './plaza-inlay.mjs';
import { createCloudSea } from './cloud-sea.mjs';
import { southTerrace, arcPaving } from './south-terrace.mjs';
import {
  CITY, SHAPES, BLOCKS, TOMBS, VOWS, PORTAL, ANVIL, FURNACE, LAMPS, TREES, STREET, LANE, LOOK, SPANS, TERRACE,
} from './castle-map.mjs';

// dawn：打贏團長之後的城（environment.yaml 的 flag_f093_boss_cleared）：晶燈與花燈熄滅，櫻花落盡，窗裡有火光
export const buildCastle = inSteps(function* ({ env, dawn = false }) {
  const scene = new THREE.Group();
  scene.name = 'castle';
  const mats = materials({ env }),
    { std, uT, uDim, uFocus } = mats,
    rnd = lehmer(93320),
    rr = (a, b) => a + rnd() * (b - a),
    put = o => (scene.add(o), o),
    area = walkable(SHAPES, BLOCKS);
  const black = mats.seeThrough(mats.black()),
    plate = mats.seeThrough(mats.black({ skin: 'plate' })),
    lit = baked(dawn ? 'dawnlit' : 'lamplit'),
    glow = lit && { map: lit, box: [-8, 200, 16, 104], k: LIT.uRoad, cold: dawn ? 'vec3(1.3, .62, .2)' : 'vec3(.4, .72, 1.12)' },
    land = mats.soil('frost'),
    ground = mats.soil('frost', { glow });

  yield;
  /* ---------- 地面 ---------- */
  const slabs = paving(rnd),
    road = mats.ice(slabs, { glow }),
    strips = [],
    quad = (x0, x1, z0, z1, along) => {
      const w = x1 - x0,
        d = z1 - z0,
        g = new THREE.PlaneGeometry(w, d).rotateX(-PI / 2).translate((x0 + x1) / 2, 0.03, (z0 + z1) / 2),
        u = g.attributes.uv,
        p = g.attributes.position;
      for (let i = 0; i < u.count; i++)
        along === 'x' ? u.setXY(i, p.getZ(i) / 11, p.getX(i) / 14) : u.setXY(i, p.getX(i) / 11, p.getZ(i) / 14);
      strips.push({ g });
    };
  quad(-STREET - 0.6, STREET + 0.6, 346, 526);
  quad(-STREET - 0.6, STREET + 0.6, 114, 294);
  for (const e of [-1, 1]) quad(e < 0 ? -9.2 : STREET + 0.6, e < 0 ? -STREET - 0.6 : 9.2, 125.4, 134.4);
  quad(-112, -26, 320 - LANE - 0.6, 320 + LANE + 0.6, 'x');
  quad(26, 101, 320 - LANE - 0.6, 320 + LANE + 0.6, 'x');
  quad(89.4, 100.6, 214, 314.4);
  quad(-204, -148, 316, 324, 'x');
  quad(-31.6, -21.4, 274, 306);
  quad(-21.8, -6, 219, 227, 'x');
  for (const [x, z, r] of [
    [0, 320, 31],
    [-128, 320, 23],
    [95, 198, 23],
    [-29, 266, 14.5],
    [0, 536, 12.6],
  ]) {
    const g = new THREE.CircleGeometry(r, 48).rotateX(-PI / 2).translate(x, 0.025, z),
      u = g.attributes.uv,
      p = g.attributes.position;
    for (let i = 0; i < u.count; i++) {
      const d = hypot(p.getX(i) - x, p.getZ(i) - z);
      u.setXY(i, p.getX(i) / 11, p.getZ(i) / 14);
      void d;
    }
    strips.push({ g });
  }
  strips.push({ g: arcPaving() }); // 南門外平台，沿著護欄的路
  {
    const g = new THREE.PlaneGeometry(31, 17.4).rotateX(-PI / 2).translate(48.5, LOOK + 0.03, 502.8),
      u = g.attributes.uv,
      p = g.attributes.position;
    for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / 11, p.getZ(i) / 14);
    strips.push({ g });
  }
  {
    const o = put(new THREE.Mesh(merge(strips), road));
    o.name = 'streets';
  }
  {
    const g = new THREE.CircleGeometry(228, 72).rotateX(-PI / 2).translate(0, 0, 320),
      o = put(new THREE.Mesh(g, ground));
    o.name = 'ground';
  }
  yield;
  // 城外的地：東、北、西三面往外緩升，擋住地平線下方，不然從城門會看到外緣真實時間的天空；西北方看得到櫻花山
  {
    const g = new THREE.RingGeometry(224, 1500, 72, 8, -PI * 0.12, PI * 1.24).rotateX(-PI / 2).translate(0, 0, 320),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, -0.35 + max(0, hypot(p.getX(i), p.getZ(i) - 320) - 250) * 0.035);
    g.computeVertexNormals();
    const o = put(new THREE.Mesh(g, land));
    o.name = 'outland';
    put(createFarHill({ dawn }));
  }
  yield;
  // 廣場的圖紋：兩圈花環與十二把劍（十二騎士）
  put(plazaInlay({ mats, env }));
  yield;

  // 房屋與花燈在 castle-houses.mjs。亂數接著用同一串，搬出去之後城裡每一棟都還在原位
  const { lanterns, plan, taken, close } = yield* raiseHouses.steps({ mats, env, dawn, rnd, area, put });
  yield;
  const north = ([x, z]) => abs(x) < 7 && z > 200 && z < 304,
    { benches } = yield* streetProps.steps({
      mats,
      put,
      glow,
      homes: close, lamps: LAMPS.filter(north),
      girders: SPANS.filter(north).map(([, z, , y]) => [z, y]),
      // 旗子吃得到的光：街燈、門口的晶燈、花燈。打贏團長之後都熄了，只剩窗的暖光從下面映上來
      lights: dawn
        ? []
        : [
            ...LAMPS.filter(north).map(([x, z]) => [x, 3.9, z, 2.4, 0]),
            ...close.filter(h => h.seed > 0.22).map(h => [h.x + sin(h.ry) * (h.d / 2 + 0.53), 2.4, h.z, 0.9, 0]),
            ...lanterns.filter(([x, , z]) => north([x * 0.9, z])).map(([x, y, z]) => [x, y, z, 0, 1.1]),
          ],
    });

  yield;
  /* ---------- 城牆、城門、望台 ---------- */
  const k = kit(),
    W = 44,
    ringW = (PI * 2 * CITY.r) / W + 0.6,
    // 城垛：先是一道連著的矮牆，牆垛立在上面，頂上一塊壓石。原本只有一塊塊方塊排在牆頂，像浮著
    battlement = (long, x, y, z, ry, gap = 2.6, thick = 0.6) => {
      const n = max(1, Math.floor(long / gap)),
        step = long / n;
      k.box(long, 0.6, thick, x, y, z, ry);
      for (let j = 0; j < n; j++) {
        const t = (j - (n - 1) / 2) * step,
          [X, Z] = [x + cos(ry) * t, z - sin(ry) * t];
        k.box(gap * 0.6, 0.72, thick, X, y + 0.6, Z, ry);
        k.box(gap * 0.6 + 0.16, 0.13, thick + 0.18, X, y + 1.32, Z, ry);
      }
    };
  for (let i = 0; i < W; i++) {
    const a = ((i + 0.5) / W) * PI * 2,
      x = cos(a) * CITY.r,
      z = 320 + sin(a) * CITY.r,
      s = sin(a),
      south = s > 0.955,
      north = s < -0.955;
    if (abs(x) < 16 || (x < -190 && abs(z - 320) < 16)) continue;
    const h = south ? LOOK + 0.1 : 15;
    void north;
    k.box(ringW, h, 4, x, 0, z, PI / 2 - a);
    k.box(ringW, 0.7, 5, x, h, z, PI / 2 - a);
    battlement(ringW, x + cos(a) * 2.1, h + 0.7, z + sin(a) * 2.1, PI / 2 - a, quality.low ? 4.2 : 3);
    if (i % 4 === 0 && !south) {
      k.tube(4.6, 4.2, 21, x, 0, z, 8);
      k.spire(5.2, 9, x, 21, z, 8);
    }
  }
  for (const [z, s] of [
    [518, 1],
    [122, -1],
  ]) {
    // 南門與北門：同一個樣子，北門與櫻並木道看到的那座同寬
    for (const e of [-1, 1]) {
      k.box(22, s > 0 ? LOOK + 0.1 : 15, 4, e * 18.6, 0, z);
      k.box(22, 0.7, 5, e * 18.6, s > 0 ? LOOK + 0.1 : 15, z);
      battlement(18.4, e * 18.6, (s > 0 ? LOOK : 14.9) + 0.8, z + s * 1.9, 0, 3);
      k.box(4.6, 21, 7, e * 6.6, 0, z);
      k.box(5.6, 1.1, 8, e * 6.6, 20.4, z);
      k.spire(3.6, 10, e * 6.6, 21.5, z);
      for (const f of [-1, 1]) k.box(0.6, 19, 0.6, e * 6.6 + f * 2.2, 0, z - s * 3.5);
      k.box(0.35, 8.6, 3.6, e * 4.1, 0, z + s * 3.4);
      for (const y of [1, 4.2, 7.4]) k.box(0.5, 0.3, 3.6, e * 4.05, y, z + s * 3.4);
    }
    k.box(9, 7, 4, 0, 11.6, z);
    k.spire(2.2, 6, 0, 18.6, z);
    k.arch(9.4, 12.6, 0.9, 5, 0, 0, z);
    k.arch(7.6, 11.4, 0.4, 5.6, 0, 0, z);
  }
  yield;
  // 西側門：礦工出入的窄門，外面是渣堆
  for (const e of [-1, 1]) {
    k.box(4, 15, 24, -198, 0, 320 + e * 16.6);
    k.box(5, 0.7, 24, -198, 15, 320 + e * 16.6);
    k.box(6, 18, 3.4, -198, 0, 320 + e * 5.2);
    k.spire(2.8, 7, -198, 18, 320 + e * 5.2);
  }
  k.box(4, 8, 8, -198, 7.6, 320);
  k.arch(7.4, 8.4, 0.8, 4.6, -198, 0, 320, PI / 2);
  k.arch(6.2, 7.6, 0.3, 5.2, -198, 0, 320, PI / 2);
  // 望台：坡道一側有矮牆，平台外緣是城垛
  {
    const g = new THREE.BufferGeometry(),
      y = LOOK,
      p = [8, 0, 494, 33, y, 494, 33, y, 500, 8, 0, 500, 8, 0, 494, 33, 0, 494, 33, y, 494, 8, 0, 500, 33, y, 500, 33, 0, 500];
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute(
      'uv',
      new THREE.Float32BufferAttribute(
        p.flatMap((v, i) => (i % 3 === 0 ? [p[i] / 5, p[i + 2] / 5] : [])),
        2,
      ),
    );
    g.setIndex([0, 2, 1, 0, 3, 2, 4, 6, 5, 7, 9, 8]);
    g.computeVertexNormals();
    k.list.push({ g });
    k.box(31, LOOK, 18, 48.5, 0, 503);
    for (let x = 9; x < 33; x += 3) for (const z of [493.8, 500.2]) k.box(0.16, 1.05, 0.16, x, (LOOK * (x - 8)) / 25, z);
    for (const z of [493.8, 500.2])
      k.list.push({
        g: new THREE.BoxGeometry(hypot(25, LOOK), 0.1, 0.12),
        m: at(20.5, LOOK / 2 + 1.05, z, 0, 0, atan2(LOOK, 25)),
      });
    for (let x = 33.5; x < 64; x += 2.5) {
      k.box(0.14, 1.05, 0.14, x, LOOK, 493.7);
    }
    battlement(30, 48.6, LOOK, 511.6, 0, 2.5, 0.5);
    k.box(31, 0.1, 0.14, 48.5, LOOK + 1.05, 493.7);
    // 望遠鏡架在兩塊牆垛中間，朝著雲海
    {
      const [x, y, z] = [51.1, LOOK + 0.95, 511.4],
        tube = (r0, r1, l, at0) =>
          k.list.push({
            g: new THREE.CylinderGeometry(r1, r0, l, 10).rotateX(PI / 2).translate(0, 0, at0),
            m: at(x, y, z, 0.12, 0.25),
          });
      tube(0.055, 0.055, 0.5, -0.42);
      tube(0.075, 0.075, 0.55, 0.06);
      tube(0.095, 0.105, 0.5, 0.56);
      tube(0.13, 0.13, 0.05, 0.82);
      tube(0.075, 0.075, 0.04, -0.68);
      k.box(0.16, 0.36, 0.16, x, LOOK + 0.6, z + 0.02);
    }
    k.box(0.4, 1.1, 18, 64.2, LOOK, 503);
  }
  // 南門外的平台：階梯出口的亭子。護欄與主根在 south-terrace.mjs
  {
    for (const e of [-1, 1])
      for (const z of [541, 547]) {
        k.box(0.8, 5.4, 0.8, e * 3, 0, z);
        k.spire(0.7, 2, e * 3, 5.4, z);
      }
    k.arch(6.8, 7, 0.6, 0.7, 0, 0, 541);
    k.arch(6.8, 7, 0.6, 0.7, 0, 0, 547);
    k.box(5.2, 0.3, 7, 0, 0, 544.4);
  }

  yield;
  /* ---------- 燈架 ---------- */
  for (const [x, z] of LAMPS) {
    k.box(0.46, 0.3, 0.46, x, 0, z);
    k.box(0.15, 3.4, 0.15, x, 0.3, z);
    k.arch(0.72, 1.05, 0.07, 0.1, x, 3.5, z);
    k.spire(0.16, 0.5, x, 4.5, z);
    k.box(0.5, 0.07, 0.5, x, 3.46, z);
  }
  const crystal = new THREE.OctahedronGeometry(0.17).scale(1, 1.75, 1),
    cyan = gem(dawn ? LAMP.off : LAMP.core, 0.17);
  put(
    instances(
      crystal,
      cyan,
      [
        ...LAMPS.map(([x, z]) => at(x, 3.9, z)),
        ...[-1, 1].flatMap(e =>
          [
            [518, 1],
            [122, -1],
          ].map(([z, s]) => at(e * 6.6, 5.6, z - s * 3.9, 0, 0, 0, 2.2)),
        ),
      ],
      'street-lamps',
    ),
  );
  if (!dawn) {
    const tall = [-1, 1].flatMap(e =>
      [
        [518, 1],
        [122, -1],
      ].map(([z, s]) => [e * 6.6, z - s * 3.9]),
    );
    put(
      halos({
        mats,
        name: 'lamp-glow',
        list: [
          ...LAMPS.map(([x, z]) => [x, 3.9, z, 1.9, LAMP.light, 0.8]),
          ...tall.map(([x, z]) => [x, 5.6, z, 3.4, LAMP.light, 0.7]),
          ...lanterns.map(([x, y, z]) => [x, y + 0.3, z, 0.62, '#ff9cc0', 0.5]),
        ],
      }),
    );
    put(
      halos({
        mats,
        flat: true, name: 'lamp-pools',
        list: LAMPS.map(([x, z]) => [x * (abs(x) < 6 ? 0.82 : 1), 0.055, z, 4.6, LAMP.light, 0.34]),
      }),
    );
  }
  if (!dawn && lit)
    streetLight({
      mats,
      put,
      homes: close.map(h => ({ ...h, crystal: h.seed > 0.22, panes: litPanes(h.k, h.x, h.z) })),
      lanterns: lanterns.filter(([x, y, z]) => abs(x) < 8 && z > 200 && z < 304 && y < 2),
      lamps: LAMPS.filter(([x, z]) => abs(x) < 7 && z > 200 && z < 304),
    });
  const pool = [0, 1, 2].map(() => {
      const l = new THREE.PointLight(LAMP.light, 0, 15, 1.7);
      put(l);
      return l;
    }),
    near = slots(pool.length); // 離人最近的幾盞燈

  yield;
  /* ---------- 轉移門：十二根柱齒的石環，門框積著厚霜；第一次有人靠近才亮 ---------- */
  {
    const k = kit(),
      { wall } = stones();
    k.tube(6.4, 6.1, 0.22, PORTAL.x, 0, PORTAL.z, 24);
    k.tube(5.3, 5, 0.22, PORTAL.x, 0.2, PORTAL.z, 24);
    for (const e of [-1, 1]) {
      const x = e * 3.4;
      k.box(1.5, 6.4, 1.6, x, 0.4, PORTAL.z);
      // 柱腳、腰線、柱頭：一階一階往外推
      for (const [w, h, y] of [
        [2.3, 0.4, 0.4],
        [2, 0.5, 0.8],
        [1.75, 0.22, 3.5],
        [1.9, 0.3, 6.1],
        [2.15, 0.34, 6.4],
      ])
        k.box(w, h, w + 0.1, x, y, PORTAL.z);
      for (const f of [-1, 1]) for (const d of [-1, 1]) k.box(0.28, 5.2, 0.28, x + f * 0.72, 1.3, PORTAL.z + d * 0.78);
      k.spire(1.25, 3.2, x, 6.7, PORTAL.z);
      for (const f of [-1, 1]) for (const d of [-1, 1]) k.spire(0.3, 1.3, x + f * 0.8, 6.7, PORTAL.z + d * 0.8);
    }
    k.arch(8.2, 8.6, 0.8, 1.1, 0, 0.4, PORTAL.z);
    k.arch(6.4, 7.2, 0.2, 1.4, 0, 0.4, PORTAL.z);
    k.arch(7.3, 7.9, 0.16, 1.5, 0, 0.4, PORTAL.z);
    k.spire(0.42, 1.9, 0, 8.7, PORTAL.z);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * PI * 2;
      k.box(0.5, 0.34, 0.9, sin(a) * 5.7, 0.2, PORTAL.z + cos(a) * 5.7, a);
    }
    put(
      new THREE.Mesh(
        metric(merge(k.list), 2.4),
        mats.seeThrough(masonry({ mats, env, map: wall && tiled(wall), frost: 0.95, tag: 'g', glow: 0.7 })),
      ),
    ).name = 'gate-stone';
  }
  const uGate = { value: 0 },
    veil = put(
      new THREE.Mesh(
        new THREE.PlaneGeometry(5.6, 7).translate(0, 3.9, PORTAL.z),
        new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
          uniforms: { uT, uN2, uK: uGate },
          vertexShader:
            'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader:
            NOISE.replace('varying vec3 vW;', '') +
            'uniform float uK; varying vec2 vUv; void main(){ vec2 p = (vUv - vec2(.5, .42)) * vec2(5.6, 7.); float r = length(p * vec2(1., .82)), w = r * 1.3 - uT * .45; vec2 q = mat2(cos(w), -sin(w), sin(w), cos(w)) * p; float n = n2(q * 1.5 + 9.) * .6 + n2(q * 3.7 + 31.) * .4, edge = smoothstep(2.65, 2.3, r), k = smoothstep(2.7 - uK * 3.2, 3.1 - uK * 3.2, r); gl_FragColor = vec4(mix(vec3(.2, .7, .95), vec3(.75, .95, 1.), n * n) * (n * n * 1.1 + smoothstep(.5, 0., abs(r - 2.45)) * .5) * edge * k * uK, 1.); }',
        }),
      ),
    );
  veil.name = 'transfer-gate';
  const gateLight = new THREE.PointLight('#a5e4ff', 0, 26, 1.5);
  gateLight.position.set(0, 4, 322);
  put(gateLight);

  yield;
  /* ---------- 鍛造區：全城唯一的火 ---------- */
  {
    const { x, z } = FURNACE;
    k.box(7, 7, 8, x - 1, 0, z);
    k.box(5, 5, 6, x - 1, 7, z);
    k.tube(1.9, 1.3, 15, x - 2, 9, z, 8);
    k.box(3, 1, 3, x - 2, 23.6, z);
    k.arch(5, 5.6, 0.7, 1.4, x + 2.6, 0, z, PI / 2);
    for (const e of [-1, 1]) {
      k.tube(0.5, 0.5, 6, x + 1, 0, z + e * 4.6, 8);
      k.tube(0.32, 0.32, 9, x - 1, 4, z + e * 4.6, 8);
    }
    forgeYard({ mats, env, dawn, low: quality.low, k, put });
  }
  yield;
  gearUp(k);
  for (const [x, z, axis, y] of SPANS) span(k, x, z, axis, y);
  const fire = put(
    new THREE.Mesh(
      new THREE.PlaneGeometry(3.6, 4.2).rotateY(PI / 2).translate(FURNACE.x + 2.6, 2.1, FURNACE.z),
      new THREE.ShaderMaterial({
        transparent: true, uniforms: { uT, uN2 },
        vertexShader:
          'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          NOISE.replace('varying vec3 vW;', '') +
          'varying vec2 vUv; void main(){ vec2 p = vUv; float n = n2(vec2(p.x * 5., p.y * 4. - uT * 1.7)) * .6 + n2(vec2(p.x * 11., p.y * 9. - uT * 3.)) * .4, top = 1. - p.y, w = smoothstep(.5, .28 * sqrt(top) + .12, abs(p.x - .5)), h = smoothstep(.12, .75, n * .7 + top * .8 - .25) * w; gl_FragColor = vec4(mix(vec3(.32, .03, .01), vec3(1.7, .75, .2), h * h) + vec3(1., .85, .5) * pow(h, 6.) * .7, w); }',
      }),
    ),
  );
  fire.name = 'forge-fire';
  const ember = new THREE.PointLight('#ff8a3c', 130, 34, 1.6);
  ember.position.set(FURNACE.x + 5, 3, FURNACE.z);
  put(ember);

  yield;
  /* ---------- 墓園：十二座碑、碑後的鎖鏈、守墓人的石屋（沒有人） ---------- */
  const face = carved =>
    canvas(256, 512, (g, w, h) => {
      g.fillStyle = '#4d5562';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const v = rr(60, 110) | 0;
        g.fillStyle = `rgba(${v},${v + 6},${v + 14},.3)`;
        g.fillRect(rr(0, w), rr(0, h), rr(2, 16), rr(1, 5));
      }
      g.strokeStyle = '#a9b7c6';
      g.lineWidth = 5;
      g.strokeRect(22, 22, w - 44, h - 44);
      if (carved) {
        g.fillStyle = '#d7e4ee';
        g.font = '600 44px "Songti TC", serif';
        g.textAlign = 'center';
        [...'花開一日'].forEach((c, i) => g.fillText(c, 168, 130 + i * 78));
        [...'便守一日'].forEach((c, i) => g.fillText(c, 88, 130 + i * 78));
      }
    });
  for (const carved of [true, false]) {
    const q = kit(),
      face0 = [];
    for (const t of TOMBS.filter(t => t.carved === carved)) {
      const ry = atan2(95 - t.x, 198 - t.z);
      k.box(1.9, 0.35, 1.1, t.x, 0, t.z, ry);
      k.box(1.3, 2.1, 0.34, t.x, 0.35, t.z, ry);
      k.spire(0.85, 0.7, t.x, 2.45, t.z, 4);
      face0.push({ g: new THREE.PlaneGeometry(1.1, 1.95).translate(0, 1.38, 0.18), m: at(t.x, 0, t.z, 0, ry) });
    }
    void q;
    const m = std('#ffffff', { map: face(carved), roughness: 0.7, emissive: '#3d6f74', emissiveIntensity: 0.12 }),
      o = put(new THREE.Mesh(merge(face0), m));
    o.name = carved ? 'tombs-carved' : 'tombs-blank';
  }
  {
    for (let i = 0; i < 12; i++) {
      const t = TOMBS[i],
        a = t.a,
        x = 95 + cos(a) * 20.5,
        z = 198 + sin(a) * 20.5;
      k.box(0.3, 1.2, 0.3, x, 0, z);
      k.spire(0.3, 0.5, x, 1.2, z);
    }
  }

  yield;
  /* ---------- 北門的誓詞板：四條誓約刻在門塔正面，由右往左。立下的那一條會亮，違誓變暗紅 ---------- */
  for (const v of VOWS) {
    k.box(2.05, 2.5, 0.14, v.x, 0.42, 125.56);
    k.box(2.3, 0.16, 0.3, v.x, 0.3, 125.6);
    k.arch(2.4, 3.9, 0.16, 0.3, v.x, 0.3, 125.6);
  }
  const vows = (() => {
    const W = 512,
      H = 640,
      map = canvas(W, H, g => {
        g.clearRect(0, 0, W, H);
        g.fillStyle = g.strokeStyle = '#fff';
        g.font = '600 66px "Songti TC", "Noto Serif TC", serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        ['不背擊', '不以眾凌寡', '不追退者', '信念不可動搖'].forEach((s, i) => {
          const x = W - 64 - i * 128;
          [...s].forEach((c, j) => g.fillText(c, x, 104 + j * 86));
          g.beginPath();
          g.moveTo(x, 22);
          g.lineTo(x + 11, 40);
          g.lineTo(x, 58);
          g.lineTo(x - 11, 40);
          g.fill();
          if (i) {
            g.globalAlpha = 0.4;
            g.fillRect(x + 63, 26, 2, H - 60);
            g.globalAlpha = 1;
          }
        });
      });
    const l = [];
    for (const v of VOWS)
      for (let i = 0; i < 4; i++) {
        const g = new THREE.PlaneGeometry(0.46, 2.3),
          u = g.attributes.uv;
        for (let j = 0; j < 4; j++) u.setX(j, 1 - (i + 1 - u.getX(j)) / 4);
        l.push({ g, m: at(v.x + 0.69 - i * 0.46, 1.68, 125.64) });
      }
    const g = merge(l),
      n = g.attributes.position.count,
      color = new THREE.BufferAttribute(new Float32Array(n * 3), 3),
      base = [0.2, 0.245, 0.3],
      hot = [0.5, 1.7, 1.5],
      hurt = [0.75, 0.1, 0.09];
    g.setAttribute('color', color);
    const o = put(
      new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false })),
    );
    o.name = 'vows';
    return (id, k = 1, broken = false) => {
      for (let i = 0; i < n; i++) {
        const c = Math.floor(i / 4) % 4 === id ? base.map((b, j) => b + ((broken ? hurt : hot)[j] - b) * k) : base;
        color.setXYZ(i, ...c);
      }
      color.needsUpdate = true;
    };
  })();
  vows(-1);

  yield;
  const steel = put(k.mesh(plate, 'steel'));
  steel.frustumCulled = false;
  yield;
  // 街邊的矮叢：貼著房子，不擋路
  let bushes = null;
  {
    const l = [],
      tuck = (x, z, s) => !area.inside(x, z, 0.05) && l.push([x, 0, z, s]);
    for (const [z0, z1] of [
      [134, 292],
      [346, 500],
    ])
      for (const e of [-1, 1]) for (let z = z0 + rnd() * 5; z < z1; z += rr(4.5, 10)) tuck(e * rr(6.35, 6.75), z, rr(0.7, 1.35));
    for (const [x0, x1] of [
      [-104, -32],
      [32, 88],
    ])
      for (const e of [-1, 1])
        for (let x = x0 + rnd() * 5; x < x1; x += rr(5, 11)) tuck(x, 320 + e * rr(5.35, 5.75), rr(0.7, 1.3));
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * PI * 2 + rnd() * 0.1;
      tuck(cos(a) * 30.5, 320 + sin(a) * 30.5, rr(0.8, 1.5));
    }
    if (!dawn) bushes = put(shrubs({ mats, rnd, list: l }));
  }
  yield;
  put(buildHall({ mats, env, dawn, black }));
  yield;
  const trees = cherries({ mats, rnd, kinds: 3, low: quality.low });
  yield;
  for (const [x, z, s] of TREES) trees.grow(x, z, s, 9);
  trees.build(scene);
  trees.setBloom('mid');
  yield;

  // 南門外平台：護欄、樓板的斷面、從邊緣垂下去的主根（在南城牆望台也看得到）
  yield* southTerrace.steps({ mats, env, black, land, put, low: quality.low, dawn });
  yield;

  /* ---------- 雲海、遠處的北方巨櫻、光幕 ---------- */
  const sea = put(createCloudSea({ uT, low: quality.low, dawn }));
  if (!dawn)
    put(
      starDust({
        mats,
        rnd,
        path: t => [sin(t * 5.2 + 0.6) * 40 - 4, 176 - 60 * (t - 0.42) ** 2, 620 - t ** 1.25 * 1080],
        wide: 66, power: 1.7,
        count: quality.low ? 3600 : 8200,
        clouds: quality.low ? 5 : 8,
      }),
    );
  if (!dawn)
    put(
      auroraRiver({
        mats,
        from: 560, to: -560, squeeze: 0.16,
        bands: [
          [-150, 58, 62, 0.62],
          [-74, 66, 56, 0.6],
          [84, 64, 58, 0.62],
          [156, 56, 62, 0.62],
        ],
      }),
    );

  yield;
  const stage = {
    scene,
    area,
    mats,
    houses: taken.length,
    plan,
    // 把一個地方的矮叢拿掉（主線要用的窗前面）
    prune(x, z, r) {
      if (!bushes) return;
      const m = new THREE.Matrix4(),
        gone = new THREE.Matrix4().makeScale(0, 0, 0);
      for (let i = 0; i < bushes.count; i++) {
        bushes.getMatrixAt(i, m);
        if (hypot(m.elements[12] - x, m.elements[14] - z) < r) bushes.setMatrixAt(i, gone);
      }
      bushes.instanceMatrix.needsUpdate = true;
    },
    kindle: v => {
      uGate.value = v;
    },
    vows,
    get gate() {
      return uGate.value;
    },
    limit: area.limit, stand: area.stand, ground: area.stand,
    setBloom: k => trees.setBloom(dawn ? 'bare' : k),
    props: [
      ...TREES.map(([x, z, s]) => ({ x, z, r: 0.5 * s, kind: 'tree' })),
      ...LAMPS.map(([x, z]) => ({ x, z, r: 0.15, kind: 'steel' })),
      ...TOMBS.map(t => ({ x: t.x, z: t.z, r: 0.45, kind: 'stone' })),
      { ...ANVIL, r: 0.6, kind: 'steel' },
      { x: PORTAL.x - 3.4, z: PORTAL.z, r: 0.9, kind: 'steel' },
      { x: PORTAL.x + 3.4, z: PORTAL.z, r: 0.9, kind: 'steel' },
    ],
    fog: () => 0.0085,
    petals: p =>
      dawn
        ? 120
        : 900 + 2600 * smooth(1 - (hypot(p.x, p.z - 320) - 18) / 40) + 2400 * smooth(1 - (hypot(p.x - 95, p.z - 198) - 12) / 24),
    eye(E, p, T, y) {
      // 南門外平台：護欄外面是空的，鏡頭可以退出去；只有城牆那一側要擋
      const far = hypot(p.x, p.z - 320);
      if (far > TERRACE.r0 && p.z > 380) {
        const r = hypot(E.x, E.z - 320);
        if (r < TERRACE.r0 + 0.6) {
          const k = max(0.3, (far - TERRACE.r0 - 0.6) / max(0.1, far - r));
          E.x = p.x + (E.x - p.x) * k;
          E.z = p.z + (E.z - p.z) * k;
          E.y = y + (E.y - y) * mix(0.8, 1, k) + (1 - k) * 0.9;
        }
        if (E.y < y + 0.5) E.y = y + 0.5;
        return;
      }
      const k = area.reach(p.x, p.z, E.x, E.z);
      if (k < 1) {
        E.x = p.x + (E.x - p.x) * k;
        E.z = p.z + (E.z - p.z) * k;
        E.y = y + (E.y - y) * mix(0.8, 1, k) + (1 - k) * 0.9;
      }
      if (E.y < area.stand(E.x, E.z) + 0.6) E.y = area.stand(E.x, E.z) + 0.6;
    },
    update({ clock, p, dim, focus }) {
      uT.value = clock;
      uDim.value = dawn ? dim * 0.05 : dim;
      uFocus.value.copy(focus);
      sea.visible = p.z > 380; // 只有南門附近、望台與門外的平台看得到
      gateLight.intensity = uGate.value * 40;
      ember.intensity = 118 + sin(clock * 9.1) * 9 + sin(clock * 14.7) * 7;
      closest(near, LAMPS, l => hypot(l[0] - p.x, l[1] - p.z));
      for (let i = 0; i < pool.length; i++) {
        const { d, q } = near[i];
        pool[i].position.set(q[0] + (p.x - q[0]) * 0.12, 3.7, q[1] + (p.z - q[1]) * 0.12);
        pool[i].intensity = dawn ? 0 : 17 * smooth((28 - d) / 12);
      }
    },
  };
  // 門廊與台階前面的矮叢拿掉
  for (const { x, z, ry } of close) stage.prune(x + sin(ry) * 5.2, z + cos(ry) * 5.2, 2.1);
  for (const [x, z] of benches) stage.prune(x, z, 1.15);
  return stage;
});
