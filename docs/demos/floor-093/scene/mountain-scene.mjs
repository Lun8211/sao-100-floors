// 櫻花山：渣堆、開滿櫻花的黑色山坡、礦口平台與主礦道。平面與高度在 mountain-map.mjs。
import * as THREE from 'three';
import {
  V, at, merge, limb, kit, canvas, instances, materials, cherries, barkMap, auroraRiver, starDust, NOISE, uN2, gem,
} from '../core/build.mjs';
import { tile } from '../core/tile.mjs';
import { clearOf } from '../core/clear-view.mjs';
import { sin, cos, PI, min, max, abs, hypot, atan2, mix, smooth, lehmer, hash, slots, closest } from '../core/math.mjs';
import {
  PEAK,
  trail,
  outdoor,
  mine,
  ground,
  hill,
  rough,
  mouthS,
  slagS,
  PAD,
  MOUTH,
  W,
  U,
  world as place,
  LINE,
  CART,
  POUR,
  WIND,
  ORE,
  local,
  wall,
  tall,
  ceiling,
  fenceLine,
} from './mountain-map.mjs';
import { GOLEM } from '../field/golem.mjs';
import { GL, LAMP } from '../core/look.mjs';
import { createFarCity } from './far-city.mjs';
import { createCloudSea } from './cloud-sea.mjs';
import { hillMaterial } from './far-hill.mjs';
import { ropeFence } from './rope-fence.mjs';
import { CITY } from './castle-map.mjs';
import { quality } from '../core/env.mjs';

export function buildMountain({ env, dawn = false }) {
  const scene = new THREE.Group();
  scene.name = 'mountain';
  const mats = materials({ env }),
    { std, uT, uDim, uFocus } = mats,
    rnd = lehmer(93380),
    rr = (a, b) => a + rnd() * (b - a),
    put = (o, n) => {
      if (n) o.name = n;
      scene.add(o);
      return o;
    },
    black = mats.seeThrough(mats.black());
  const face = atan2(W.x, W.z); // face：從平台看向坑口的角度

  /* ---------- 山體 ---------- */
  // 岩面霜黑；朝上的面積霜瓣；隕鐵礦脈裡有晶體的冷光
  const strata = tile('rock'); // 有圖就用圖的裂紋，沒有就用雜訊
  const dirt = tile('frost'),
    // 手機只查一次圖；電腦大小兩種疊起來，看不出重複
    earth = quality.low
      ? 'texture2D(uDirt, vW.xz / 7.7).rgb'
      : 'mix(texture2D(uDirt, vW.xz / 6.3).rgb, texture2D(uDirt, vW.zx / 27.).rgb, .35)';
  const rock = (o = {}) => {
    const { inside, ...rest } = o,
      flat = dirt && !inside,
      m = std('#1d2129', { roughness: 0.92, metalness: 0.15, envMap: env, envMapIntensity: 0.5, ...rest });
    mats.emit(
      m,
      `{ vec3 wn = inverseTransformDirection(normal, viewMatrix), v = normalize(cameraPosition - vW), ${strata ? 'sk = skin(vW / 5.5, wn), far = skin(vW / 23., wn)' : 'sk = vec3(.18), far = sk'}; float a = n2(vW.xz * .9 + vW.y * .7) * ${strata ? '.35 + min(1., dot(mix(sk, far, .35), vec3(2.8))) * .65' : '.5 + n2(vW.xz * 3.7 + vW.y * 2.9) * .3 + n2(vW.xz * 11. - vW.y * 9.) * .2'}, st = n2(vec2(vW.y * 1.7 + n2(vW.xz * .2) * 5., (vW.x + vW.z) * .12)), inside = ${inside ? '1.' : '0.'}, up = smoothstep(.62, .93, wn.y);
      ${strata ? 'diffuseColor.rgb = mix(sk, far, .3) * (inside > .5 ? .62 : .5) * (.8 + (st - .5) * .5); normal = dent(normal, dot(sk, vec3(.5)) * (1. - up * .7), .22);' : 'diffuseColor.rgb *= .55 + a * .9 + (st - .5) * .5 * (1. - up);'} ${flat ? `if (up > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, ${earth} * (.2 + .34 * a), up);` : ''} if (up > 0. && inside < .5) { vec3 petal = mix(vec3(.3, .17, .22), vec3(.3, .32, .38), smoothstep(.45, .75, n2(vW.xz * .16))); float lay = smoothstep(.36, .66, a * .55 + n2(vW.xz * .11 + 9.) * .45); diffuseColor.rgb = mix(diffuseColor.rgb, petal * (.4 + a * .8), up * lay * .8); } totalEmissiveRadiance += diffuseColor.rgb * inside * .16;
      vec2 vp = vec2(vW.x * .5 + vW.y * .9, vW.z * .5 - vW.y * .6); float area = smoothstep(.52, .72, n2(vp * .4 + 3.)); if (area > 0.) { float q = abs(n2(vp + n2(vp * 3.) * .5) - .5), vein = smoothstep(.03, .0, q) * area * (1. - up * .8); if (vein > .001) vein *= smoothstep(.45, .8, n2(vp * 7.)); totalEmissiveRadiance += mix(vec3(.07, .34, .74), vec3(.2, .3, .7), n2(vW.xz * .1)) * vein * (.35 + .35 * inside) * (.7 + .3 * sin(uT * .7 + vW.x)); } if (inside < .5) totalEmissiveRadiance += mix(${GL.rimA}, ${GL.rimB}, n2(vW.xz * .05 + uT * .04)) * (pow(1. - abs(dot(wn, v)), 3.) * .22 + up * .05) * uDim * (1. - inside); }`,
      'w-rock' + (inside ? 'i' : '') + (strata ? 't' : '') + (flat ? 'f' : ''),
      strata,
    );
    // 平的地方用霜地的圖：岩層的橫紋放平了看，像水面的波浪
    const old = m.onBeforeCompile;
    if (flat)
      m.onBeforeCompile = q => {
        old(q);
        q.uniforms.uDirt = { value: dirt };
        q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uDirt;');
      };
    return m;
  };
  const stone = rock(),
    x0 = -660,
    x1 = -140,
    z0 = -470,
    z1 = 384,
    step = 3.2,
    nx = Math.round((x1 - x0) / step),
    nz = Math.round((z1 - z0) / step);
  {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz).rotateX(-PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        edge = smooth(min(x - x0, x1 - x, z - z0, z1 - z) / 40),
        n = outdoor.near(x, z);
      p.setY(i, mix(-0.3, ground(x, z), edge) - 0.3 * (1 - smooth((n.out + 1) / 3)));
    }
    // 坑口那一塊挖掉，坑道才露得出來
    const idx = g.index.array,
      keep = [];
    for (let i = 0; i < idx.length; i += 3) {
      const x = (p.getX(idx[i]) + p.getX(idx[i + 1]) + p.getX(idx[i + 2])) / 3,
        z = (p.getZ(idx[i]) + p.getZ(idx[i + 1]) + p.getZ(idx[i + 2])) / 3,
        l = local({ x, z }),
        d = hypot(MOUTH.x - PAD.x, MOUTH.z - PAD.z);
      if (abs(l.u) < 5.4 && l.w > d - 6 && l.w < d + 9) continue;
      keep.push(idx[i], idx[i + 1], idx[i + 2]);
    }
    g.setIndex(keep);
    g.computeVertexNormals();
    put(new THREE.Mesh(g, stone), 'hill');
  }
  // 遠景：以城為中心一圈圈往外。南邊是樓層的邊緣（floor-plan.mjs 的 bay），地面到那裡為止，外面是雲海；其他方向緩緩升成遠丘
  {
    const EDGE = 236,
      GAP = 1.15,
      rings = [0, 90, 170, EDGE, 330, 450, 600, 800, 1050, 1400, 1850, 2400],
      N = 120,
      make = (from, to, m, name) => {
        const P = [],
          Q = [],
          I = [];
        for (let k = from; k <= to; k++)
          for (let i = 0; i <= N; i++) {
            const a = (i / N) * PI * 2,
              r = rings[k],
              x = CITY.x + sin(a) * r,
              z = CITY.z + cos(a) * r,
              // 離山和路夠遠才開始起伏
              out = smooth(
                min(hypot(x + 380, z + 180) - 420, hypot(x, z - CITY.z) - 420, hypot(x, max(0, abs(z + 160) - 340)) - 260) / 420,
              );
            P.push(x, -0.6 + out * (18 + 150 * max(0, rough(x * 0.13 + 3, z * 0.13) - 0.36)), z);
            Q.push(x / 11, z / 11);
          }
        for (let k = 0; k < to - from; k++)
          for (let i = 0; i < N; i++) {
            const a = abs(atan2(sin(((i + 0.5) / N) * PI * 2), cos(((i + 0.5) / N) * PI * 2)));
            if (rings[from + k] >= EDGE && a < GAP + (rough(i * 9, k * 30) - 0.5) * 0.3) continue;
            const o = k * (N + 1) + i,
              q = o + N + 1;
            I.push(o, q, o + 1, o + 1, q, q + 1);
          }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(Q, 2));
        g.setIndex(I);
        g.computeVertexNormals();
        return put(new THREE.Mesh(g, m), name);
      };
    make(0, 6, mats.soil('frost', { size: 11 }), 'far-ground');
    make(6, rings.length - 1, hillMaterial({ value: new THREE.Vector2(dawn ? 1 : 0, 0) }), 'far-hills');
    put(createCloudSea({ uT, low: quality.low, dawn }));
  }

  /* ---------- 路面：踩實的礦渣與碎石，中間鋪著運礦的軌道 ---------- */
  const gravel = canvas(512, 512, (g, w, h) => {
    g.fillStyle = '#23262c';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5200; i++) {
      const v = rr(22, 78) | 0,
        t = rnd();
      g.fillStyle = t < 0.12 ? `rgba(196,150,166,${rr(0.2, 0.6)})` : `rgba(${v},${v + 3},${v + 8},${rr(0.3, 0.9)})`;
      g.beginPath();
      g.ellipse(rr(0, w), rr(0, h), rr(1.2, 6), rr(1, 4), rr(0, 3), 0, 7);
      g.fill();
    }
  });
  const ribbon = (T, half, lift, m, name, n = 8, off = 0) => {
    const P = [],
      Q = [],
      I = [],
      N = Math.round(T.length / 1.6);
    for (let i = 0; i <= N; i++) {
      const s = (i / N) * T.length,
        a = T.at(max(0, s - 0.8)),
        b = T.at(min(T.length, s + 0.8)),
        c = T.at(s),
        l = hypot(b.x - a.x, b.z - a.z) || 1,
        rx = -(b.z - a.z) / l,
        rz = (b.x - a.x) / l,
        h = typeof half === 'function' ? half(c) : half;
      for (let j = 0; j <= n; j++) {
        const q = off + ((j / n) * 2 - 1) * h,
          x = c.x + rx * q,
          z = c.z + rz * q;
        P.push(x, T.stand(x, z) + lift, z);
        Q.push(x / 5, z / 5);
      }
    }
    for (let i = 0; i < N; i++)
      for (let j = 0; j < n; j++) {
        const a = i * (n + 1) + j,
          b = a + 1,
          c = a + n + 1,
          d = c + 1;
        I.push(a, b, c, b, d, c);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(Q, 2));
    g.setIndex(I);
    g.computeVertexNormals();
    const o = put(new THREE.Mesh(g, m), name);
    return o;
  };
  const roadM = mats.ice(gravel, { side: THREE.DoubleSide }),
    pathM = mats.ice(gravel, { side: THREE.DoubleSide, vertexColors: true, transparent: true, depthWrite: false }),
    floorM = std('#8c93a0', { map: gravel, side: THREE.DoubleSide, roughness: 0.95 });
  {
    const o = ribbon(outdoor, c => min(c.half, 5.5) + 1.1, 0.07, pathM, 'path', 14),
      p = o.geometry.attributes.position,
      a = new Float32Array(p.count * 4).fill(1);
    for (let i = 0; i < p.count; i++) {
      const e = abs((i % 15) / 7 - 1);
      a[i * 4 + 3] = 1 - smooth((e - 0.62 + (rough(p.getX(i) * 9, p.getZ(i) * 9) - 0.5) * 0.5) / 0.32);
    }
    o.geometry.setAttribute('color', new THREE.BufferAttribute(a, 4));
    o.userData.flat = true;
  }
  {
    const g = new THREE.CircleGeometry(PAD.r + 0.8, 48).rotateX(-PI / 2).translate(PAD.x, PAD.y + 0.07, PAD.z),
      u = g.attributes.uv,
      p = g.attributes.position;
    for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / 5, p.getZ(i) / 5);
    put(new THREE.Mesh(g, roadM), 'pithead');
  }
  const rust = std('#59606b', { metalness: 0.85, roughness: 0.45, envMap: env });
  // 鋼軌：軌頂磨得發亮，兩側有厚度。一格一格接起來，斷面是 [左右, 高]
  const track = (T, m, name, face) => {
    const P = [],
      I = [],
      n = Math.round(T.length / 1.2);
    for (const s of [-1, 1])
      face.forEach(([[a, y0], [b, y1]]) => {
        const o = P.length / 3;
        for (let i = 0; i <= n; i++) {
          const at = (i / n) * T.length,
            p = T.at(max(0, at - 2.4)),
            c = T.at(at),
            r = T.at(min(T.length, at + 2.4)),
            l = hypot(r.x - p.x, r.z - p.z) || 1;
          for (const [q, y] of [
            [a, y0],
            [b, y1],
          ]) {
            // 位置和方向都取前後兩公尺多的平均，轉彎才不會一折一折
            const e = -1.7 + s * 0.5 + q,
              x = (p.x + c.x * 2 + r.x) / 4 - ((r.z - p.z) / l) * e,
              z = (p.z + c.z * 2 + r.z) / 4 + ((r.x - p.x) / l) * e;
            P.push(x, T.stand(x, z) + y, z);
          }
          if (i) I.push(o + i * 2 - 2, o + i * 2, o + i * 2 - 1, o + i * 2 - 1, o + i * 2, o + i * 2 + 1);
        }
      });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2));
    g.setIndex(I);
    g.computeVertexNormals();
    put(new THREE.Mesh(g, m), name);
  };
  const shine = std('#93a5b8', { metalness: 0.9, roughness: 0.3, envMap: env, side: THREE.DoubleSide });
  rust.side = THREE.DoubleSide;
  for (const T of [outdoor, mine]) {
    track(T, shine, 'rail', [
      [
        [-0.045, 0.27],
        [0.045, 0.27],
      ],
    ]);
    track(T, rust, 'rail-side', [
      [
        [-0.045, 0.27],
        [-0.02, 0.2],
      ],
      [
        [-0.02, 0.2],
        [-0.07, 0.14],
      ],
      [
        [0.045, 0.27],
        [0.02, 0.2],
      ],
      [
        [0.02, 0.2],
        [0.07, 0.14],
      ],
    ]);
  }
  {
    const L = [];
    for (let s = 1; s < trail.length - 12; s += 1.5) {
      const c = trail.at(s),
        rx = -c.dz,
        rz = c.dx,
        x = c.x + rx * -1.7,
        z = c.z + rz * -1.7;
      L.push(
        at(
          x,
          trail.stand(x, z) + 0.07,
          z,
          (hash(s, 3) - 0.5) * 0.05,
          atan2(c.dx, c.dz) + (hash(s, 1) - 0.5) * 0.07,
          0,
          V(1 + (hash(s, 2) - 0.5) * 0.14, 1, 1),
        ),
      );
    }
    // 枕木：黑木頭，邊角磨圓，朝上的那一面積霜
    const wood = mats.emit(
      std('#ffffff', { map: barkMap(lehmer(93381), 1, 1), roughness: 1 }),
      `{ vec3 wn = inverseTransformDirection(normal, viewMatrix); float fr = n2(vW.xz * 5.) * .6 + n2(vW.xz * 17.) * .4; diffuseColor.rgb = mix(diffuseColor.rgb * .55, ${GL.frost} * .55, smoothstep(.42, .74, fr) * smoothstep(.6, 1., wn.y)); }`,
      'w-sleeper',
    );
    put(instances(new THREE.BoxGeometry(1.7, 0.15, 0.26, 3, 1, 1), wood, L, 'sleepers'));
  }

  /* ---------- 渣堆：西城牆外，餘燼還亮著 ---------- */
  const slag = mats.emit(
    std('#24211f', { roughness: 1 }),
    `{ float c = abs(n2(vW.xz * 1.3 + vW.y) - .5) + abs(n2(vW.xz * 3.1 - vW.y * 2.) - .5) * .5, low = smoothstep(3.2, .2, vW.y), k = smoothstep(.13, .0, c) * smoothstep(.42, .7, n2(vW.xz * .28 + 5.)) * low; totalEmissiveRadiance += mix(vec3(.6, .06, .01), vec3(2., .62, .12), k) * k * (.75 + .35 * sin(uT * 1.6 + vW.x * 2. + vW.z)); ${strata ? 'vec3 wn = inverseTransformDirection(normal, viewMatrix), sk = skin(vW / 2.6, wn); diffuseColor.rgb = sk * vec3(.62, .5, .46); normal = dent(normal, dot(sk, vec3(.5)), .3);' : 'diffuseColor.rgb *= .6 + n2(vW.xz * 4. + vW.y * 3.) * .9;'} }`,
    'w-slag' + (strata ? 't' : ''),
    strata,
  );
  {
    const L = [],
      hot = [];
    for (let i = 0; i < 400 && L.length < 46; i++) {
      const s = rr(38, slagS - 6),
        c = trail.at(s),
        side = rnd() < 0.5 ? -1 : 1,
        r = rr(2.2, 6.5),
        q = side * (c.half + r * 0.86 + rr(0, 13)),
        x = c.x - c.dz * q,
        z = c.z + c.dx * q;
      if (trail.near(x, z).out < r * 0.8 || L.some(([a, b, R]) => hypot(a - x, b - z) < (R + r) * 0.62)) continue;
      L.push([x, z, r]);
      if (r > 4) hot.push([x, z]);
    }
    const g = new THREE.ConeGeometry(1, 0.62, 22, 6, true),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i),
        n = (hash(Math.round(x * 9), Math.round(z * 9) + Math.round(y * 7)) - 0.5) * 0.13;
      p.setXYZ(i, x * (1 + n), y + n * 0.5, z * (1 + n));
    }
    g.computeVertexNormals();
    put(
      instances(
        g,
        slag,
        L.map(([x, z, r], i) => at(x, ground(x, z) + 0.27 * r, z, 0, i, 0, V(r, r * rr(0.75, 1.1), r))),
        'slag-heaps',
      ),
    );
    scene.userData.hot = hot;
  }

  /* ---------- 樹：沿路一棵棵種，遠處的山坡只放花團 ---------- */
  // 樹根往外張開一公尺多：種在斜坡上要照下坡那一側的高度，不然根會懸空
  const plant = (x, z, s) =>
    min(ground(x, z), ...[0, 1, 2, 3, 4, 5].map(i => ground(x + cos(i * 1.05) * s, z + sin(i * 1.05) * s) + 0.3));
  const trees = cherries({ mats, rnd, kinds: 4, low: quality.low }),
    roots = [],
    // 看得到城的幾個位置：前方那一塊不種樹。[x, z, 往左右各幾度, 多遠以內]
    VISTAS = [
      [-352, -72, 17, 95],
      [-334, -36, 15, 70],
      [-410, 62, 13, 80],
      [-386, 101, 12, 60],
    ].map(([x, z, wide, far]) => ({ x, z, wide: (wide * PI) / 180, far, to: atan2(320 - z, 0 - x) })),
    open = (x, z) =>
      VISTAS.some(v => {
        const d = hypot(x - v.x, z - v.z),
          a = atan2(z - v.z, x - v.x) - v.to;
        return d < v.far && abs(atan2(sin(a), cos(a))) < v.wide + 2.6 / max(4, d); // 近的樹冠寬，多讓一點
      });
  for (let s = slagS + 6; s < mouthS - 24; s += 5.2)
    for (const side of [-1, 1]) {
      const c = trail.at(s),
        q = side * (c.half + rr(1.8, 5.5)),
        x = c.x - c.dz * q,
        z = c.z + c.dx * q;
      if (trail.near(x, z).out < 1.4 || hypot(x - PAD.x, z - PAD.z) < PAD.r + 3 || rnd() < 0.22) continue;
      const keep = !open(x, z);
      const size = rr(0.85, 1.35);
      trees.grow(x, z, size, 4, plant(x, z, size) - 0.35, keep);
      if (keep) roots.push([x, z]);
    }
  for (let i = 0; i < 90; i++) {
    const a = rnd() * PI * 2,
      r = 60 + Math.sqrt(rnd()) * 235,
      x = PEAK.x + cos(a) * r,
      z = PEAK.z + sin(a) * r,
      n = outdoor.near(x, z);
    if (n.out < 9 || n.out > 60 || hypot(x - PAD.x, z - PAD.z) < 26) continue;
    const size = rr(1.1, 1.7);
    trees.grow(x, z, size, 1.6, plant(x, z, size) - 0.4, !open(x, z));
  }
  for (let i = 0; i < 3400; i++) {
    const a = rnd() * PI * 2,
      r = 10 + Math.pow(rnd(), 0.62) * 290,
      x = PEAK.x + cos(a) * r,
      z = PEAK.z + sin(a) * r;
    if (outdoor.near(x, z).out < 26) continue;
    const y = ground(x, z),
      s = rr(3, 5.6);
    for (let k = 0; k < 2; k++) trees.puff(x + rr(-1.6, 1.6), y + s * 0.55 + rr(-0.3, 1), z + rr(-1.6, 1.6), s);
  }
  trees.build(scene);

  /* ---------- 黑鋼構件：西側門、燈架、坑口、渣車 ---------- */
  const k = kit(),
    lamps = [],
    beam = (ax, ay, az, bx, by, bz, w) => {
      const d = V(bx - ax, by - ay, bz - az),
        l = d.length(),
        g = new THREE.BoxGeometry(w, l, w).translate(0, l / 2, 0);
      k.list.push({
        g,
        m: new THREE.Matrix4().compose(
          V(ax, ay, az),
          new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()),
          V(1, 1, 1),
        ),
      });
    };
  {
    for (const e of [-1, 1]) {
      k.box(4, 15, 46, -198, 0, 320 + e * 27.6);
      k.box(5, 0.8, 46, -198, 15, 320 + e * 27.6);
      for (let j = 0; j < 9; j++) k.box(0.6, 1.1, 1.8, -199.9, 15.8, 320 + e * (7 + j * 5));
      k.box(6, 18, 3.4, -198, 0, 320 + e * 5.2);
      k.spire(2.8, 7, -198, 18, 320 + e * 5.2);
      // 有細節的牆到這座塔為止，再過去接遠景的城牆（far-city.mjs）
      k.tube(4.6, 4.2, 21, -196, 0, 320 + e * 50, 8);
      k.spire(5.2, 9, -196, 21, 320 + e * 50, 8);
    }
    put(createFarCity({ dawn, low: quality.low, gap: 50 }));
    k.box(4, 8, 8, -198, 7.6, 320);
    k.arch(7.4, 8.4, 0.8, 4.6, -198, 0, 320, PI / 2);
    k.arch(6.2, 7.6, 0.3, 5.2, -198, 0, 320, PI / 2);
  }
  for (let s = 16, i = 0; s < trail.length - 6; s += s > mouthS ? 12 : 19, i++) {
    const c = trail.at(s),
      in1 = s > mouthS + 1,
      side = i % 2 ? 1 : -1,
      q = side * (c.half + (in1 ? -0.1 : 0.55)),
      x = c.x - c.dz * q,
      z = c.z + c.dx * q,
      y = in1 ? c.y : ground(x, z);
    if (!in1 && hypot(x - PAD.x, z - PAD.z) < PAD.r) continue;
    if (in1) {
      lamps.push([x, y + 2.6, z]);
      k.box(0.12, 0.12, 0.5, x, y + 2.9, z, atan2(-c.dz * side, c.dx * side));
    } else {
      k.box(0.42, 0.3, 0.42, x, y - 0.1, z);
      k.box(0.14, 3.3, 0.14, x, y, z);
      k.arch(0.66, 1, 0.07, 0.1, x, y + 3.2, z, atan2(c.dx, c.dz));
      lamps.push([x, y + 3.6, z]);
    }
  }
  for (const a of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const q = face + PI + a * (1.05 + i * 0.24),
        x = PAD.x + sin(q) * (PAD.r + 0.7),
        z = PAD.z + cos(q) * (PAD.r + 0.7);
      if (trail.near(x, z).out < 0.3) continue;
      k.box(0.2, 1.4, 0.2, x, PAD.y - 0.1, z);
      k.spire(0.2, 0.4, x, PAD.y + 1.3, z);
    }
  // 坑口：尖拱門框，比人偶高；兩旁的岩壁。rocks 給鏡頭用：每一塊的位置與大小
  const rocks = [];
  let rockNear = 1;
  const M = MOUTH,
    my = PAD.y;
  for (const [w, h, t, d, o] of [
    [11, 10.4, 1.3, 2.2, -1.6],
    [8.8, 8.8, 0.5, 3, -1.4],
  ])
    k.arch(w, h, t, d, M.x + W.x * o, my - 0.1, M.z + W.z * o, face);
  for (const e of [-1, 1]) {
    const p = [M.x - W.x * 1.6 + U.x * e * 6.3, M.z - W.z * 1.6 + U.z * e * 6.3];
    k.box(2, 9, 2.6, p[0], my - 0.2, p[1], face);
    k.spire(1.5, 3.2, p[0], my + 8.8, p[1]);
  }
  {
    const g = [],
      add = (u, w, y, r, i) => {
        const p = place(u, w),
          q = new THREE.SphereGeometry(r, 30, 22),
          a = q.attributes.position;
        for (let j = 0; j < a.count; j++) {
          const X = a.getX(j),
            Y = a.getY(j),
            Z = a.getZ(j),
            n =
              0.92 +
              (rough(X * 9 + i * 31 + Y * 5, Z * 9 - Y * 7) - 0.5) * 1.1 -
              abs(rough(X * 26 + i * 9, Z * 26 + Y * 30) - 0.5) * 0.5;
          a.setXYZ(j, X * n * 1.15, Y * n * 1.5, Z * n * 1.05);
        }
        q.computeVertexNormals();
        g.push({ g: q, m: at(p.x, y, p.z, 0, i * 1.7, 0) });
        rocks.push({ x: p.x, y, z: p.z, r });
      },
      w0 = hypot(M.x - PAD.x, M.z - PAD.z);
    for (const e of [-1, 1])
      for (let i = 0; i < 9; i++)
        add(
          e * (7.6 + (i % 3) * 3.1),
          w0 - 2 - (i % 3) * 2.2 + ((i / 3) | 0) * 1.2,
          my + 1 + ((i / 3) | 0) * 4.4,
          3.4 + ((i * 7) % 3) * 0.5,
          i + e * 20,
        );
    for (let i = 0; i < 6; i++) add(-8 + i * 3.2, w0 + 1.2, my + 13.4 + (i % 2) * 1.4, 3.3, i + 60);
    put(new THREE.Mesh(merge(g), stone), 'crag').userData.far = [0.55, 60];
  }
  // 坑道裡的支架
  for (let s = 5; s < mine.length - 5; s += 7.5) {
    const c = mine.at(s);
    if (c.half > 6) continue;
    const w = c.half * 2 + 0.7;
    k.arch(w, tall(c.half) - 0.15, 0.34, 0.4, c.x, c.y - 0.05, c.z, atan2(c.dx, c.dz));
  }
  // 渣車：停在平台左邊的短軌上，砍一下就會翻倒；旗桿上的布條看得出風
  const cartAt = V(CART.x, my, CART.z),
    bin = new THREE.Group();
  bin.position.copy(cartAt);
  bin.rotation.y = face;
  {
    const q = kit();
    q.box(1.7, 0.12, 1.3, 0, 0.5, 0);
    for (const e of [-1, 1]) {
      q.box(0.1, 0.85, 1.3, e * 0.85, 0.5, 0, 0, -e * 0.18);
      q.box(1.7, 0.8, 0.1, 0, 0.5, e * 0.65);
      for (const f of [-1, 1])
        q.list.push({ g: new THREE.CylinderGeometry(0.27, 0.27, 0.1, 14).rotateX(PI / 2), m: at(e * 0.55, 0.27, f * 0.62) });
    }
    bin.add(q.mesh(black, 'slag-cart'));
  }
  const load = new THREE.Mesh(
    new THREE.SphereGeometry(0.82, 14, 8, 0, PI * 2, 0, PI / 2).scale(1, 0.45, 0.74).translate(0, 1.08, 0),
    new THREE.MeshBasicMaterial({ color: '#ff7a2c' }),
  );
  bin.add(load);
  put(bin);
  {
    const a = place(-9.5, 4.6),
      b = place(-9.5, 0.8);
    beam(a.x, my + 0.1, a.z, b.x, my + 0.1, b.z, 0.12);
  }
  const flags = [];
  for (const u of [WIND.from + 0.4, WIND.to - 0.4]) {
    const p = place(u, LINE + 3.4),
      q = place(u, -8);
    for (const o of [p, q]) {
      if (trail.near(o.x, o.z).out > 2) continue;
      k.box(0.14, 4.9, 0.14, o.x, my, o.z);
      k.spire(0.14, 0.4, o.x, my + 4.9, o.z);
      k.box(1, 0.09, 0.09, o.x, my + 4.38, o.z, face);
      flags.push([o.x, my + 4.4, o.z]);
    }
  }
  // 旗面：騎士團的櫻與劍，下緣剪成燕尾，被風扯得破破爛爛
  const cloth = canvas(160, 512, (g, w, h) => {
    const own = lehmer(93382),
      r = (a, b) => a + own() * (b - a);
    g.beginPath();
    g.moveTo(3, 0);
    g.lineTo(w - 3, 0);
    for (let y = 0; y <= h - 14; y += 14) g.lineTo(w - 3 - r(0, y > 330 ? 11 : 4), y);
    for (let x = w - 6; x >= w / 2; x -= 7) g.lineTo(x, h - r(0, 16) - (w - x) * 0.95);
    for (let x = w / 2; x >= 6; x -= 7) g.lineTo(x, h - r(0, 16) - x * 0.95);
    for (let y = h - 14; y >= 0; y -= 14) g.lineTo(3 + r(0, y > 330 ? 11 : 4), y);
    g.closePath();
    g.clip();
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, '#9c5a72');
    f.addColorStop(0.6, '#7d4560');
    f.addColorStop(1, '#4e2f49');
    g.fillStyle = f;
    g.fillRect(0, 0, w, h);
    // 織紋與褪色
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = own() < 0.5 ? `rgba(255,215,228,${r(0.01, 0.06)})` : `rgba(20,8,20,${r(0.02, 0.09)})`;
      g.fillRect(r(0, w), r(0, h), r(1, 3), r(4, 34));
    }
    g.strokeStyle = g.fillStyle = 'rgba(214,224,238,.86)';
    g.lineWidth = 3;
    g.strokeRect(14, 12, w - 28, h + 20);
    g.lineWidth = 1.4;
    g.strokeRect(20, 18, w - 40, h + 20);
    // 劍
    const X = w / 2;
    g.fillRect(X - 3.5, 118, 7, 190);
    g.beginPath();
    g.moveTo(X - 3.5, 306);
    g.lineTo(X, 326);
    g.lineTo(X + 3.5, 306);
    g.fill();
    g.fillRect(X - 26, 112, 52, 7);
    g.fillRect(X - 3, 76, 6, 38);
    // 五瓣櫻，疊在劍身上
    for (let i = 0; i < 5; i++) {
      g.save();
      g.translate(X, 206);
      g.rotate((i / 5) * PI * 2);
      g.beginPath();
      g.moveTo(0, -5);
      g.bezierCurveTo(-25, -20, -19, -44, -5, -46);
      g.lineTo(0, -39);
      g.lineTo(5, -46);
      g.bezierCurveTo(19, -44, 25, -20, 0, -5);
      g.fillStyle = 'rgba(120,68,92,.96)';
      g.fill();
      g.lineWidth = 2.4;
      g.stroke();
      g.restore();
    }
    // 破洞
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.ellipse(r(12, w - 12), r(250, h - 60), r(1.5, 6), r(3, 15), r(-0.4, 0.4), 0, 7);
      g.fill();
    }
  });
  const streamer = put(
      new THREE.InstancedMesh(
        new THREE.PlaneGeometry(0.86, 2.6, 5, 14).translate(0, -1.3, 0),
        new THREE.MeshStandardMaterial({
          map: cloth, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 1, emissive: '#ffffff', emissiveMap: cloth,
          emissiveIntensity: 0.16,
        }),
        max(1, flags.length),
      ),
      'streamers',
    ),
    uWind = { value: 0 };
  flags.forEach(([x, y, z], i) => streamer.setMatrixAt(i, at(x, y, z, 0, face, 0)));
  // 從橫桿垂下來；風越大揚得越高（人偶那一關靠它看風）。布面自己有皺摺，法線跟著算
  streamer.material.onBeforeCompile = q => {
    q.uniforms.uT = uT;
    q.uniforms.uWind = uWind;
    q.vertexShader = q.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uT, uWind;')
      .replace(
        '#include <beginnormal_vertex>',
        'float d = -position.y / 2.6, a = mix(.15, 1.35, uWind) + sin(uT * mix(1.6, 13., uWind) - d * 5.) * mix(.12, .2, uWind) * d, fold = position.x * 8. + uT * 2.2 + d * 5.;\nvec3 objectNormal = normalize(vec3(-cos(fold) * .5 * d, -sin(a), cos(a)));',
      )
      .replace(
        '#include <begin_vertex>',
        'vec3 transformed = vec3(position.x * (1. - .08 * d), -cos(a) * d * 2.6, -sin(a) * d * 2.6 + sin(fold) * .06 * d);',
      );
  };
  // 山上的碎石：落石時用
  const boulders = Array.from({ length: 7 }, (_, i) => {
    const g = new THREE.IcosahedronGeometry(0.3 + (i % 3) * 0.16, 1),
      p = g.attributes.position;
    for (let j = 0; j < p.count; j++) {
      const n = 1 + (hash(Math.round(p.getX(j) * 50), Math.round(p.getY(j) * 50 + p.getZ(j) * 90)) - 0.5) * 0.4;
      p.setXYZ(j, p.getX(j) * n, p.getY(j) * n, p.getZ(j) * n);
    }
    g.computeVertexNormals();
    const o = new THREE.Mesh(g, stone);
    o.visible = false;
    put(o);
    return o;
  });
  // 山路兩側的繩欄：走得到的邊界看得見
  const fence = ropeFence({ lines: [-1, 1].map(s => fenceLine(s)), ground, mats, env, put, low: quality.low });
  const steel = put(k.mesh(black, 'steel'));
  steel.frustumCulled = false;
  const crystal = new THREE.OctahedronGeometry(0.16).scale(1, 1.75, 1),
    cyan = gem(dawn ? LAMP.off : LAMP.core, 0.16);
  put(
    instances(
      crystal,
      cyan,
      lamps.map(([x, y, z]) => at(x, y, z)),
      'lamps',
    ),
  );

  /* ---------- 坑道：沿路掃出一條拱形的岩洞 ---------- */
  {
    const G = 0.6,
      xs = mine.points.map(p => p[0]),
      zs = mine.points.map(p => p[1]),
      ax = min(...xs) - 13,
      bx = max(...xs) + 13,
      az = min(...zs) - 13,
      bz = max(...zs) + 6,
      nx = Math.ceil((bx - ax) / G),
      nz = Math.ceil((bz - az) / G),
      id = new Int32Array((nx + 1) * (nz + 1)).fill(-1),
      P = [],
      F = [],
      Q = [],
      out = [],
      I = [],
      w0 = hypot(MOUTH.x - PAD.x, MOUTH.z - PAD.z) - 0.6;
    for (let i = 0; i <= nz; i++)
      for (let j = 0; j <= nx; j++) {
        let x = ax + j * G,
          z = az + i * G;
        const n = mine.near(x, z),
          o = n.out - wall;
        if (o > 1.3 || local({ x, z }).w < w0) continue;
        if (o > 0) {
          const k = (n.half + wall) / (n.d || 1);
          x = n.x + (x - n.x) * k;
          z = n.z + (z - n.z) * k;
        }
        id[i * (nx + 1) + j] = out.length;
        out.push(o);
        const y = mine.stand(x, z);
        P.push(x, y + ceiling(x, z), z);
        F.push(x, y + 0.02, z);
        Q.push(x / 5, z / 5);
      }
    for (let i = 0; i < nz; i++)
      for (let j = 0; j < nx; j++) {
        const a = id[i * (nx + 1) + j],
          b = id[i * (nx + 1) + j + 1],
          c = id[(i + 1) * (nx + 1) + j],
          d = id[(i + 1) * (nx + 1) + j + 1];
        for (const t of [
          [a, b, c],
          [b, d, c],
        ])
          if (!t.includes(-1) && t.some(q => out[q] <= 0)) I.push(...t);
      }
    const make = (p, idx, uv) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    };
    put(new THREE.Mesh(make(P, I), rock({ inside: true, side: THREE.DoubleSide, color: '#2a303b' })), 'gallery');
    put(
      new THREE.Mesh(
        make(
          F,
          I.flatMap((v, k) => (k % 3 === 0 ? [I[k], I[k + 2], I[k + 1]] : [])),
          Q,
        ),
        floorM,
      ),
      'mine-floor',
    );
  }
  // 共振晶體：一叢一叢，越往裡越多
  {
    const L = [];
    for (let i = 0; i < 70; i++) {
      const s = 8 + Math.pow(rnd(), 0.75) * (mine.length - 6),
        c = mine.at(min(s, mine.length)),
        side = rnd() < 0.5 ? -1 : 1,
        q = side * (c.half + 0.35),
        x = c.x - c.dz * q,
        z = c.z + c.dx * q,
        y = c.y + (rnd() < 0.5 ? -0.1 : rr(0.5, 2.4)),
        n = 3 + ((rnd() * 4) | 0);
      for (let j = 0; j < n; j++)
        L.push(
          at(
            x + rr(-0.35, 0.35),
            y,
            z + rr(-0.35, 0.35),
            rr(-0.6, 0.6),
            rr(0, 6),
            side * rr(0.1, 0.7) * (c.dx > 0 ? -1 : 1),
            V(rr(0.5, 1), rr(0.8, 2.6), rr(0.5, 1)),
          ),
        );
    }
    for (let j = 0; j < 26; j++) {
      const a = rr(0, 6.3),
        r = rr(0.3, 1.5);
      L.push(
        at(
          ORE.x + cos(a) * r,
          45.4 + rr(-0.2, 0.5),
          ORE.z + sin(a) * r,
          rr(-0.7, 0.7),
          a,
          rr(-0.7, 0.7),
          V(rr(0.7, 1.4), rr(1.4, 4), rr(0.7, 1.4)),
        ),
      );
    }
    put(
      instances(
        new THREE.CylinderGeometry(0.05, 0.16, 0.55, 6).translate(0, 0.25, 0),
        new THREE.MeshStandardMaterial({
          color: '#3f9fa6', emissive: '#1fa79e',
          emissiveIntensity: dawn ? 0.12 : 0.5,
          roughness: 0.15, metalness: 0.1, envMap: env, transparent: true, opacity: 0.9,
        }),
        L,
        'crystals',
      ),
    );
  }
  {
    const g = new THREE.SphereGeometry(1.5, 34, 26),
      p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const n = 1 + (rough(p.getX(i) * 22 + p.getY(i) * 9, p.getZ(i) * 22 - p.getY(i) * 17) - 0.5) * 1.5;
      p.setXYZ(i, p.getX(i) * n, p.getY(i) * n * 1.35, p.getZ(i) * n);
    }
    g.computeVertexNormals();
    put(
      new THREE.Mesh(
        g.translate(ORE.x, 46.1, ORE.z),
        std('#3a414d', { metalness: 0.9, roughness: 0.38, envMap: env, envMapIntensity: 1.5 }),
      ),
      'ore',
    );
  }

  /* ---------- 光：最近的三盞燈、渣堆與倒出來的熱渣 ---------- */
  const pool = [0, 1, 2].map(() => {
      const l = new THREE.PointLight(LAMP.light, 0, 16, 1.7);
      put(l);
      return l;
    }),
    near = slots(pool.length), // 離人最近的幾盞燈、最近的一堆渣
    heat = slots(1),
    ember = new THREE.PointLight('#ff8238', 0, 24, 1.6);
  put(ember);
  const warm = new THREE.Color('#ff8238'),
    cold = new THREE.Color('#5fd2d6'); // ember 這盞燈會搬家：外面是餘燼，坑道裡是礦室與礦脈的冷光。燈越少，每個像素越便宜
  const uPour = { value: 0 },
    spill = put(
      new THREE.Mesh(
        new THREE.CircleGeometry(POUR.r, 40).rotateX(-PI / 2).translate(POUR.x, my + 0.12, POUR.z),
        new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, uniforms: { uT, uN2, uK: uPour },
          vertexShader:
            'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
          fragmentShader:
            NOISE.replace('varying vec3 vW;', '') +
            'uniform float uK; varying vec2 vUv; void main(){ vec2 p = vUv * 2. - 1.; float n = n2(p * 4. + uT * .2) * .6 + n2(p * 9. - uT * .3) * .4, r = length(p) + (n - .5) * .35, a = smoothstep(.95, .8, r); vec3 c = mix(vec3(.05, .04, .04), mix(vec3(.9, .1, .02), vec3(2.2, 1., .25), n * n * 1.4), uK * smoothstep(.25, .6, n + uK * .3)); gl_FragColor = vec4(c, a * smoothstep(0., .06, uK)); }',
        }),
      ),
      'hot-slag',
    );
  spill.visible = false;
  // 倒渣的位置與寒風的範圍，地上各有記號
  {
    const ring = new THREE.RingGeometry(POUR.r - 0.1, POUR.r, 48).rotateX(-PI / 2).translate(POUR.x, my + 0.1, POUR.z);
    put(new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: '#8a4a2c', transparent: true, opacity: 0.55 })), 'pour-ring');
  }
  const gale = put(
      new THREE.InstancedMesh(
        new THREE.PlaneGeometry(0.018, 1.5),
        new THREE.MeshBasicMaterial({
          color: '#cfe6f2', transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
        }),
        90,
      ),
      'gale',
    ),
    galeS = Array.from({ length: 90 }, () => [rr(WIND.from, WIND.to), rr(-14, 15), rr(0.3, 4.6), rr(16, 26)]),
    M4 = new THREE.Matrix4(),
    Q4 = new THREE.Quaternion().setFromEuler(new THREE.Euler(PI / 2, face, 0, 'YXZ')),
    one = V(1, 1, 1),
    P4 = V(0, 0, 0);
  gale.frustumCulled = false;
  const mark = put(
    new THREE.Mesh(
      new THREE.CircleGeometry(GOLEM.rocks.r, 36).rotateX(-PI / 2),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0, depthWrite: false }),
    ),
    'rock-shadow',
  );
  if (!dawn)
    put(
      starDust({
        mats,
        rnd,
        wide: 80, power: 1.6,
        count: quality.low ? 3200 : 7000,
        clouds: quality.low ? 4 : 7,
        path: t => [sin(t * 5 + 2) * 70 - 40, 190 - 50 * (t - 0.4) ** 2, 460 - t * 1150],
      }),
    );
  if (!dawn)
    put(
      auroraRiver({
        mats,
        from: 420, to: -640, squeeze: 0.5,
        bands: [
          [-560, 150, 90, 0.8],
          [-450, 172, 84, 0.95],
          [-330, 168, 88, 0.85],
          [-210, 146, 84, 0.9],
        ],
      }),
    );

  let air = 0;
  const under = ['gallery', 'mine-floor', 'crystals'].map(n => scene.getObjectByName(n)).filter(Boolean);
  const eyeV = V(0, 0, 0);
  void eyeV;
  void limb;
  void hill;
  return {
    scene,
    trees: roots.length,
    limit: p => {
      trail.limit(p);
      return p;
    },
    stand: (x, z) => trail.stand(x, z),
    ground: (x, z) => trail.stand(x, z),
    setBloom: q => trees.setBloom(dawn ? 'bare' : q),
    along: p => trail.near(p.x, p.z).s / trail.length,
    dark: p => smooth((trail.near(p.x, p.z).s - mouthS + 1) / 9),
    props: [
      ...roots.map(([x, z]) => ({ x, z, r: 0.45, kind: 'tree' })),
      ...lamps.filter((_, i) => i % 1 === 0).map(([x, , z]) => ({ x, z, r: 0.15, kind: 'steel' })),
    ],
    fog: p => mix(0.0042, 0.024, smooth((trail.near(p.x, p.z).s - mouthS) / 14)),
    petals: p => {
      const s = trail.near(p.x, p.z).s;
      return (dawn ? 0.05 : 1) * mix(700, 7500, smooth((s - slagS + 10) / 60)) * (1 - smooth((s - mouthS + 1) / 5));
    },
    eye(E, p, T, y) {
      // 坑口的岩壁擋在人和鏡頭之間，就挪到石頭前面。挪近是立刻的，才不會穿進去；退回去慢慢來
      const open = clearOf(rocks, { x: p.x, y: y + 1.4, z: p.z }, E);
      rockNear = min(open, rockNear + (open - rockNear) * 0.1);
      if (rockNear < 0.995) {
        E.x = p.x + (E.x - p.x) * rockNear;
        E.z = p.z + (E.z - p.z) * rockNear;
        E.y = y + 1.4 + (E.y - y - 1.4) * rockNear + (1 - rockNear) * 0.6;
      }
      const deep = trail.near(p.x, p.z).s > mouthS - 3,
        t = trail.reach(p.x, p.z, E.x, E.z, deep ? -0.75 : 5, deep ? 0.05 : 0.3);
      if (t < 1) {
        E.x = p.x + (E.x - p.x) * t;
        E.z = p.z + (E.z - p.z) * t;
        E.y = y + (E.y - y) * mix(0.82, 1, t) + (1 - t) * (deep ? 1.1 : 0.7);
      }
      const q = trail.near(E.x, E.z),
        floor = deep || q.s > mouthS ? trail.stand(E.x, E.z) : ground(E.x, E.z);
      if (E.y < floor + 0.7) E.y = floor + 0.7;
      if (deep && q.s > mouthS) E.y = max(floor + 0.5, min(E.y, floor + ceiling(E.x, E.z) - 0.45));
    },
    // o.golem：人偶的規則狀態，沒有就只畫場景
    update({ clock, dt, p, dim, focus, golem = null }) {
      uT.value = clock;
      uDim.value = dawn ? dim * 0.05 : dim;
      uFocus.value.copy(focus);
      fence.update(p);
      closest(near, lamps, l => hypot(l[0] - p.x, l[2] - p.z));
      for (let i = 0; i < pool.length; i++) {
        const { d, q } = near[i];
        pool[i].position.set(q[0] + (p.x - q[0]) * 0.15, q[1] - 0.1, q[2] + (p.z - q[2]) * 0.15);
        pool[i].intensity = dawn ? 0 : (trail.near(p.x, p.z).s > mouthS ? 42 : 19) * smooth((26 - d) / 12);
      }
      const h = closest(heat, scene.userData.hot, q => hypot(q[0] - p.x, q[1] - p.z))[0],
        poured = golem && !golem.cart.full && golem.cart.t < 9 ? golem.cart.t : 99;
      uPour.value = poured < 9 ? smooth(poured / 0.7) * (1 - smooth((poured - 5) / 4)) : 0;
      spill.visible = uPour.value > 0.001;
      const deepAt = trail.near(p.x, p.z).s - mouthS;
      // 坑道裡的東西，離坑口還遠的時候看不到
      for (const o of under) o.visible = deepAt > -60;
      if (deepAt > 12) {
        const end = smooth((hypot(p.x + 390, p.z + 186) - 15) / 8);
        ember.color.copy(cold);
        ember.distance = 30;
        ember.position.set(mix(-390, ORE.x + 1.6, end), mix(53.2, 49, end), mix(-186, ORE.z + 2.6, end));
        ember.intensity = (dawn ? 12 : mix(110, 60, end)) * smooth((deepAt - 12) / 14);
      } else if (spill.visible) {
        ember.color.copy(warm);
        ember.distance = 24;
        ember.position.set(POUR.x, my + 1.4, POUR.z);
        ember.intensity = 90 * uPour.value;
      } else if (h.d < 40) {
        ember.color.copy(warm);
        ember.distance = 24;
        ember.position.set(h.q[0] + (p.x - h.q[0]) * 0.3, trail.stand(p.x, p.z) + 1.6, h.q[1] + (p.z - h.q[1]) * 0.3);
        ember.intensity = (52 + sin(clock * 7) * 6) * smooth((40 - h.d) / 20);
      } else ember.intensity = 0;
      if (golem) {
        const c = golem.cart,
          tip = c.full ? 0 : smooth(c.t / 0.5) * (1 - smooth((c.t - 6) / 1.5));
        bin.rotation.set(0, face, 0);
        bin.rotateZ(tip * 1.25);
        bin.position.y = my + tip * 0.4;
        load.visible = c.full || c.t < 0.3 || c.t > GOLEM.refill - 0.6;
        const b = golem.gust;
        air += ((b.on ? 1 : b.warn ? 0.35 : 0.06) - air) * (1 - Math.exp(-dt * 5));
        uWind.value = air;
        gale.material.opacity = 0.42 * smooth((air - 0.3) / 0.5);
        gale.visible = gale.material.opacity > 0.01;
        if (gale.visible) {
          galeS.forEach((q, i) => {
            q[1] -= q[3] * dt;
            if (q[1] < -15) q[1] += 30;
            P4.set(PAD.x + U.x * q[0] + W.x * q[1], my + q[2], PAD.z + U.z * q[0] + W.z * q[1]);
            gale.setMatrixAt(i, M4.compose(P4, Q4, one));
          });
          gale.instanceMatrix.needsUpdate = true;
        }
        const r = golem.rock;
        mark.visible = !!r;
        if (r) {
          mark.position.set(r.x, my + 0.14, r.z);
          mark.material.opacity = 0.62 * smooth(r.t / 1.2);
          mark.scale.setScalar(0.5 + 0.5 * smooth(r.t / GOLEM.rocks.warn));
        }
        const fall = golem.falling;
        boulders.forEach((o, i) => {
          let on = false;
          if (r && r.t > GOLEM.rocks.warn - 0.75) {
            const q = (r.t - GOLEM.rocks.warn + 0.75) / 0.75,
              a = i * 2.4;
            o.position.set(
              r.x + cos(a) * (0.4 + i * 0.28),
              my + 26 * (1 - q * q) + 0.3 + (golem.over ? 5.6 : 0),
              r.z + sin(a) * (0.4 + i * 0.28),
            );
            on = true;
          } else if (fall && fall.t < 1.4) {
            const a = i * 2.4 + 0.5,
              q = fall.t;
            o.position.set(
              fall.x + cos(a) * (0.5 + q * (3 + (i % 3))),
              my + max(0.2, (fall.safe ? 5.6 : 0.4) + q * (3.4 - (i % 3)) - q * q * 9),
              fall.z + sin(a) * (0.5 + q * (3 + (i % 3))),
            );
            on = true;
          }
          o.visible = on;
          if (on) {
            o.rotation.x += dt * (4 + i);
            o.rotation.z += dt * 3;
          }
        });
      }
    },
    dispose() {},
  };
}
