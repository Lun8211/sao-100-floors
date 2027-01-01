// 守誓騎士城的房屋：四種黑鋼尖拱屋排滿街道兩旁，窗裡的光與屋頂的霜都畫在同一張圖上；每一戶的窗台掛著花燈。
import * as THREE from 'three';
import { V, at, merge, kit, canvas, instances } from '../core/build.mjs';
import { sin, cos, PI, max, hypot, atan2, floor, clamp, hash } from '../core/math.mjs';
import { GL } from '../core/look.mjs';
import { stones } from '../core/stone.mjs';
import { quality } from '../core/env.mjs';
import { inSteps } from '../core/steps.mjs';
import { HALL_KEEP } from './warm-hall.mjs';
import { CITY, STREET, LANE, SPANS } from './castle-map.mjs';
import { nearHouses, lampsOf } from './near-houses.mjs';

// 廣場往北到暖廳門口，街兩側的前排用走近看的版本（near-houses.mjs）
const CLOSE = (x, z) => Math.abs(x) < 12.5 && z > 205 && z < 300;

// rnd：全城共用的亂數；area：走得到的範圍；put：加進場景。回傳花燈的位置、房屋的平面（小地圖用）
export const raiseHouses = inSteps(function* ({ mats, env, dawn, rnd, area, put }) {
  const { std } = mats,
    rr = (a, b) => a + rnd() * (b - a);
  /* ---------- 房屋：四種黑鋼尖拱屋，實例化 ---------- */
  // 牆面、屋瓦、素面共用一張：左上是有窗的牆（6.4 公尺見方），左下是沒窗的牆，右上屋瓦，右下素面
  const stone = stones(),
    N = quality.low ? 1024 : 2048,
    WINDOWS = [
      [36, 32],
      [164, 32],
      [36, 160],
      [164, 160],
    ],
    lancet = (x, y, k = 0) =>
      new Path2D(
        `M${x - k} ${y + 80 + k}V${y + 30}Q${x - k} ${y + 6 - k} ${x + 28} ${y - 8 - k * 1.4}Q${x + 56 + k} ${y + 6 - k} ${x + 56 + k} ${y + 30}V${y + 80 + k}Z`,
      ),
    // 菱形的鉛條格子
    lattice = (g, x, y, color, wide) => {
      g.save();
      g.clip(lancet(x, y));
      g.strokeStyle = color;
      g.lineWidth = wide;
      g.beginPath();
      for (let i = -8; i < 14; i++) {
        g.moveTo(x + i * 11, y - 10);
        g.lineTo(x + i * 11 + 62, y + 82);
        g.moveTo(x + i * 11, y - 10);
        g.lineTo(x + i * 11 - 62, y + 82);
      }
      g.stroke();
      g.restore();
    };
  const facade = canvas(N, N, g => {
    g.scale(N / 512, N / 512);
    g.fillStyle = '#2b3144';
    g.fillRect(0, 0, 512, 512);
    const speck = (x0, y0, n, lo, hi) => {
      for (let i = 0; i < n; i++) {
        const v = rr(lo, hi) | 0;
        g.fillStyle = `rgba(${v},${v + 5},${v + 18},.35)`;
        g.fillRect(x0 + rr(0, 256), y0 + rr(0, 256), rr(8, 40), rr(3, 9));
      }
    };
    for (const y of [0, 256])
      if (stone.wall) for (let i = 0; i < 4; i++) g.drawImage(stone.wall, (i % 2) * 128, y + (i >> 1) * 128, 128, 128);
      else speck(0, y, 900, 34, 72);
    if (stone.roof) for (let i = 0; i < 4; i++) g.drawImage(stone.roof, 256 + (i % 2) * 128, (i >> 1) * 128, 128, 128);
    else
      for (let y = 256; y < 512; y += 16)
        for (let x = ((y / 16) % 2) * 10 + 256; x < 512; x += 20) {
          const v = rr(17, 34) | 0;
          g.fillStyle = `rgb(${v},${v + 4},${v + 15})`;
          g.fillRect(x, 512 - y, 18, 14);
        }
    g.fillStyle = '#1d2233';
    g.fillRect(256, 256, 256, 256);
    speck(256, 256, 500, 22, 44);
    // 每一層樓的石條，上緣積霜、下面有影子
    for (const y of [0, 128, 256, 384]) {
      const q = g.createLinearGradient(0, y + 7, 0, y + 22);
      q.addColorStop(0, 'rgba(6,8,16,.75)');
      q.addColorStop(1, 'rgba(6,8,16,0)');
      g.fillStyle = q;
      g.fillRect(0, y + 7, 256, 15);
      g.fillStyle = '#39425e';
      g.fillRect(0, y, 256, 7);
      g.fillStyle = '#8b9dc8';
      g.fillRect(0, y, 256, 2.4);
    }
    for (const [x, y] of WINDOWS) {
      g.strokeStyle = 'rgba(5,7,14,.7)';
      g.lineWidth = 15;
      g.stroke(lancet(x, y, 3));
      g.strokeStyle = '#55618a';
      g.lineWidth = 7;
      g.stroke(lancet(x, y, 3));
      const q = g.createLinearGradient(0, y - 8, 0, y + 80);
      q.addColorStop(0, '#0a1024');
      q.addColorStop(1, '#141f42');
      g.fillStyle = q;
      g.fill(lancet(x, y));
      lattice(g, x, y, '#2c3759', 1.3);
      g.strokeStyle = '#0c101c';
      g.lineWidth = 3;
      g.stroke(lancet(x, y));
      g.fillStyle = '#0c101c';
      g.fillRect(x + 26.6, y - 6, 2.8, 86);
      g.fillStyle = '#3c4666';
      g.fillRect(x - 9, y + 81, 74, 7);
      g.fillStyle = '#a3b4dc';
      g.fillRect(x - 9, y + 80, 74, 2.8);
    }
  });
  yield;
  // 窗光：晶石的冷光，靠窗台那一角映著花燈的粉。每一扇亮不亮由著色器決定。打贏之後整面變成火光
  const glowMap = canvas(N / 2, N / 2, g => {
    g.scale(N / 512 / 2, N / 512 / 2);
    g.fillStyle = '#000';
    g.fillRect(0, 0, 512, 512);
    WINDOWS.forEach(([x, y], i) => {
      g.save();
      g.clip(lancet(x, y, -2));
      const q = g.createLinearGradient(0, y - 8, 0, y + 80);
      q.addColorStop(0, dawn ? 'rgb(120,70,40)' : 'rgb(36,58,150)');
      q.addColorStop(1, dawn ? 'rgb(255,190,110)' : 'rgb(132,190,255)');
      g.fillStyle = q;
      g.fillRect(x - 4, y - 12, 64, 96);
      if (!dawn && i % 3 === 0) {
        const p = g.createRadialGradient(x + 14, y + 74, 2, x + 14, y + 74, 34);
        p.addColorStop(0, 'rgba(255,170,205,.95)');
        p.addColorStop(1, 'rgba(255,150,200,0)');
        g.fillStyle = p;
        g.fillRect(x - 4, y - 12, 64, 96);
      }
      g.restore();
      lattice(g, x, y, '#04060c', 1.7);
      g.fillStyle = '#000';
      g.fillRect(x + 26, y - 8, 4, 90);
    });
  });
  yield;
  // 每一棟的石頭深淺不同、每一扇窗自己決定亮不亮：棟用位置算，窗用 UV 的整數部分認（wall 會加上去）
  const seeded = m => {
    const old = m.onBeforeCompile;
    m.onBeforeCompile = (q, r) => {
      old.call(m, q, r);
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSeed;').replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
    #ifdef USE_INSTANCING
      vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
    #else
      vSeed = .5;
    #endif`,
      );
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSeed;');
    };
    return m;
  };
  const houseMat = mats.seeThrough(
    seeded(
      mats.emit(
        std('#ffffff', {
          map: facade, emissiveMap: glowMap, emissive: '#ffffff',
          emissiveIntensity: dawn ? 1.5 : 1.15,
          roughness: 0.86, metalness: 0.08, envMap: env, envMapIntensity: 0.5,
        }),
        `{ vec2 cell = floor(fract(vMapUv) * 4.); float pick = h2(vec2(floor(vMapUv.x) * 3.7 + cell.x, cell.y + vSeed * 91.)); totalEmissiveRadiance *= ${dawn ? 'mix(.12, 1.2, step(.3, pick))' : 'mix(.05, 1.15, smoothstep(.42, .95, pick))'}; }
    { vec3 wn = inverseTransformDirection(normal, viewMatrix); diffuseColor.rgb *= mix(vec3(.72, .74, .8), vec3(1.12, 1.04, 1.1), vSeed) * mix(.72, 1., smoothstep(0., 5., vW.y)); float up = smoothstep(.3, .85, wn.y), fr = n2(vW.xz * 1.6) * .6 + n2(vW.xz * 6.) * .4; diffuseColor.rgb = mix(diffuseColor.rgb, ${GL.frost}, smoothstep(.62, .92, up * .62 + fr * .5) * .85); totalEmissiveRadiance += mix(${GL.rimA}, ${GL.rimB}, n2(vW.xz * .06 + uT * .05)) * (up * .06 + pow(1. - abs(dot(wn, normalize(cameraPosition - vW))), 3.) * .2); }`,
        'w-house' + (dawn ? 'd' : ''),
      ),
    ),
  );
  const uvBox = (w, h, d) => {
    const g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0),
      u = g.attributes.uv;
    const S = [[d, h], [d, h], null, null, [w, h], [w, h]];
    for (let f = 0; f < 6; f++)
      for (let i = f * 4; i < f * 4 + 4; i++) {
        const s = S[f];
        if (!s) {
          u.setXY(i, 0.8, 0.2);
          continue;
        }
        const nx = max(1, Math.round(s[0] / 3.2)) / 2,
          ny = max(1, Math.round(s[1] / 3.2)) / 2;
        u.setXY(i, u.getX(i) * nx * 0.5, 0.5 + u.getY(i) * ny * 0.5);
      }
    return g;
  };
  // 牆面貼圖只用左上四分之一，所以窗格數靠切成多個方塊來重複
  const wall = (l, w, h, d, y = 0, x = 0, z = 0) => {
    const nx = max(1, Math.round(w / 6.4)),
      ny = max(1, Math.round(h / 6.4)),
      nz = max(1, Math.round(d / 6.4)),
      face = (W, H, ry, X, Z) => {
        const g = new THREE.PlaneGeometry(W, H),
          u = g.attributes.uv;
        // 整數部分只是編號，貼圖會重複，看起來一樣
        const id = (l.count = (l.count ?? 0) + 1) % 61;
        for (let i = 0; i < 4; i++) u.setXY(i, id + u.getX(i) * 0.5, 0.5 + u.getY(i) * 0.5);
        l.push({ g, m: at(X, 0, Z, 0, ry) });
        return g;
      };
    for (let j = 0; j < ny; j++) {
      const H = h / ny,
        Y = y + H * (j + 0.5);
      for (let i = 0; i < nx; i++) {
        const W = w / nx,
          X = x - w / 2 + W * (i + 0.5);
        for (const s of [1, -1]) face(W, H, s > 0 ? 0 : PI, X, z + (s * d) / 2).translate(0, Y, 0);
      }
      for (let i = 0; i < nz; i++) {
        const W = d / nz,
          Z = z - d / 2 + W * (i + 0.5);
        for (const s of [1, -1]) face(W, H, (s * PI) / 2, x + (s * w) / 2, Z).translate(0, Y, 0);
      }
    }
  };
  const flat = (g, u0 = 0.8, v0 = 0.08) => {
      const u = g.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setXY(i, u0 + (u.getX(i) - 0.5) * 0.1, v0 + u.getY(i) * 0.05);
      return g;
    },
    // side：斜屋頂的方塊，貼圖要轉九十度，瓦片的下緣才朝屋簷（1 屋脊在左，-1 在右）
    tile = (g, side = 0) => {
      const u = g.attributes.uv;
      for (let i = 0; i < u.count; i++) {
        const [a, b] = side ? [u.getY(i), side > 0 ? 1 - u.getX(i) : u.getX(i)] : [u.getX(i), u.getY(i)];
        u.setXY(i, 0.505 + a * 0.49, 0.505 + clamp(b) * 0.49);
      }
      return g;
    },
    // 沒有窗的石牆：左下那一格
    plainWall = (g, w) => {
      const u = g.attributes.uv;
      for (let i = 0; i < u.count; i++) u.setXY(i, 0.25 + (u.getX(i) / w) * 0.48, 0.01 + (u.getY(i) / w) * 0.48);
      return g;
    };
  const gable = (l, w, d, h, y, over = 0.5, x = 0, z = 0) => {
    const L = hypot(w / 2 + over, h * (1 + over / (w / 2))),
      a = atan2(h, w / 2);
    for (const s of [-1, 1])
      l.push({
        g: tile(new THREE.BoxGeometry(L, 0.22, d + over * 2), s),
        m: at(x + s * (w / 4 + over / 2), y + h / 2 - (over * h) / w, z, 0, 0, -s * a),
      });
    const t = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]);
    for (const s of [-1, 1])
      l.push({ g: plainWall(new THREE.ShapeGeometry(t), max(w, h)), m: at(x, y, z + (s * d) / 2, 0, s > 0 ? 0 : PI) });
    l.push({ g: flat(new THREE.BoxGeometry(0.24, 0.5, d + over * 2.2)), m: at(x, y + h + 0.1, z) });
  };
  const cube = (l, w, h, d, x, y, z) =>
      l.push({ g: flat(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0)), m: at(x, y, z) }),
    cone = (l, r, h, x, y, z, n = 4) =>
      l.push({ g: tile(new THREE.ConeGeometry(r, h, n).translate(0, h / 2, 0)), m: at(x, y, z, 0, n === 4 ? PI / 4 : 0) });
  const rib = (l, w, h, d) => {
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          cube(l, 0.55, h + 0.6, 0.55, (sx * w) / 2, 0, (sz * d) / 2);
          cone(l, 0.5, 1.7, (sx * w) / 2, h + 0.6, (sz * d) / 2);
        }
      for (let y = 3.2; y < h; y += 3.2) for (const sz of [-1, 1]) cube(l, w, 0.2, 0.18, 0, y - 0.1, (sz * d) / 2);
    },
    arch = kit();
  const door = (l, z) => {
    const k = kit();
    k.arch(2.3, 3.5, 0.34, 0.5, 0, 0, z);
    k.box(1.7, 2.5, 0.1, 0, 0, z);
    for (const e of k.list) l.push({ g: flat(e.g), m: e.m });
  };
  const KINDS = [
    l => {
      wall(l, 9, 10, 9);
      rib(l, 9, 10, 9);
      gable(l, 9, 9, 7.6, 10);
      door(l, 4.6);
      return [9, 9];
    },
    l => {
      wall(l, 13, 7, 9);
      rib(l, 13, 7, 9);
      gable(l, 9, 13, 5.6, 7);
      door(l, 4.6);
      for (const x of [-3.6, 3.6]) {
        wall(l, 2.4, 2.6, 2, 7.2, x, 3.7);
        cone(l, 1.9, 3.4, x, 9.8, 3.7);
      }
      return [13, 9];
    },
    l => {
      wall(l, 9, 9, 9);
      rib(l, 9, 9, 9);
      gable(l, 9, 9, 6, 9);
      door(l, 4.6);
      wall(l, 3.8, 16, 3.8, 0, -3.6, 3.2);
      cube(l, 4.6, 0.5, 4.6, -3.6, 16, 3.2);
      cone(l, 3.2, 8.5, -3.6, 16.5, 3.2);
      return [9, 9];
    },
    l => {
      wall(l, 10, 6.4, 8);
      rib(l, 10, 6.4, 8);
      gable(l, 10, 8, 7, 6.4);
      door(l, 4.1);
      return [10, 8];
    },
  ].map(f => {
    const l = [],
      size = f(l);
    return { size, l };
  });
  // 橫長的房子：屋脊沿著長邊
  {
    const k = KINDS[1];
    k.l.length = 0;
    wall(k.l, 13, 7, 9);
    rib(k.l, 13, 7, 9);
    const r = [];
    gable(r, 9, 13, 5.6, 7);
    for (const e of r) {
      e.m = new THREE.Matrix4().makeRotationY(PI / 2).multiply(e.m);
      k.l.push(e);
    }
    door(k.l, 4.6);
    for (const x of [-3.6, 3.6]) {
      wall(k.l, 2.4, 2.6, 2, 7.2, x, 3.7);
      cone(k.l, 1.9, 3.4, x, 9.8, 3.7);
    }
  }
  yield;
  void arch;
  void uvBox;
  const homes = KINDS.map(() => []),
    taken = HALL_KEEP.map(k => [...k]),
    plan = [], // 每棟房子在平面上的位置，給地圖用
    lanterns = [],
    close = []; // 換成細的那一版
  let loose = false;
  const put1 = (k, x, z, ry, s = 1) => {
    const [w, d] = KINDS[k].size,
      r = (hypot(w, d) / 2) * s;
    if (hypot(x, z - 320) + r * 0.6 > CITY.r - 5) return false;
    for (const [a, b, q] of taken) if (hypot(x - a, z - b) < (q + r) * (loose ? 0.8 : 0.7)) return false;
    for (let i = 0; i < 9; i++) {
      const u = ((((i % 3) - 1) * w) / 2) * s,
        v = (((floor(i / 3) - 1) * d) / 2) * s,
        X = x + cos(ry) * u + sin(ry) * v,
        Z = z - sin(ry) * u + cos(ry) * v;
      if (area.inside(X, Z, -0.8)) return false;
    }
    taken.push([x, z, r]);
    const tall = s * rr(0.92, 1.16);
    plan.push([x, z, w * s, d * s, ry, k, tall]); // 後兩個：哪一種、高的倍率（house-front.mjs 用）
    const m = at(x, 0, z, 0, ry, 0, V(s, tall, s)),
      lamp = hash(x, z) < 0.75;
    if (CLOSE(x, z)) {
      close.push({ k, m, x, z, ry, d, tall, lamp, seed: hash(z, x) });
      if (lamp)
        for (const [u, n] of lampsOf(k))
          lanterns.push([x + sin(ry) * (d / 2 + n) + cos(ry) * u, 1.5, z + cos(ry) * (d / 2 + n) - sin(ry) * u, ry]);
      return true;
    }
    homes[k].push(m);
    if (lamp)
      for (const e of [-1, 1])
        lanterns.push([
          x + sin(ry) * ((d / 2) * s + 0.3) + cos(ry) * e * 2.4 * s,
          1.5,
          z + cos(ry) * ((d / 2) * s + 0.3) - sin(ry) * e * 2.4 * s,
          ry,
        ]);
    return true;
  };
  // 沿街：門面朝街，前後兩排；其餘空地用較大的間距補上，從街上只看得到屋頂
  const row = (x0, z0, x1, z1, ry, off) => {
    const L = hypot(x1 - x0, z1 - z0),
      dx = (x1 - x0) / L,
      dz = (z1 - z0) / L;
    for (let t = 5; t < L - 3;) {
      const k = floor(rnd() * 4),
        w = KINDS[k].size[0];
      const x = x0 + dx * (t + w / 2) - sin(ry) * (off + KINDS[k].size[1] / 2),
        z = z0 + dz * (t + w / 2) - cos(ry) * (off + KINDS[k].size[1] / 2);
      t += put1(k, x, z, ry) ? w + rr(0.2, 1.4) : 2;
    }
  };
  for (const o of [1.3, 13.5]) {
    row(-STREET, 352, -STREET, 506, PI / 2, o);
    row(STREET, 352, STREET, 506, -PI / 2, o);
    row(-STREET, 134, -STREET, 288, PI / 2, o);
    row(STREET, 134, STREET, 288, -PI / 2, o);
    row(-104, 320 - LANE, -32, 320 - LANE, 0, o);
    row(-104, 320 + LANE, -32, 320 + LANE, PI, o);
    row(32, 320 - LANE, 86, 320 - LANE, 0, o);
    row(32, 320 + LANE, 118, 320 + LANE, PI, o);
    row(90, 222, 90, 308, PI / 2, o);
    row(100, 222, 100, 330, -PI / 2, o);
  }
  for (const [x, z, r] of [
    [0, 320, 31],
    [-128, 320, 24],
    [95, 198, 24],
  ])
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * PI * 2;
      put1(floor(rnd() * 4), x + cos(a) * (r + 6.6), z + sin(a) * (r + 6.6), -a - PI / 2, 1);
    }
  yield;
  loose = true;
  for (let i = 0; i < 6000 && taken.length < 420; i++) {
    const a = rnd() * PI * 2,
      r = Math.sqrt(rnd()) * 188;
    put1(floor(rnd() * 4), cos(a) * r, 320 + sin(a) * r, (floor(rnd() * 4) * PI) / 2, rr(1, 1.25));
  }
  yield;
  for (const [i, k] of KINDS.entries()) {
    put(instances(merge(k.l), houseMat, homes[i], 'houses'));
    yield;
  }
  // 哪一側緊鄰別棟：往外兩公尺就碰到別人的牆。那一側幾乎照不到天光
  const beside = (h, e) => {
    const u = e * (KINDS[h.k].size[0] / 2 + 2),
      [X, Z] = [h.x + cos(h.ry) * u, h.z - sin(h.ry) * u];
    return plan.some(([x, z, w, d, ry]) => {
      const [a, b] = [X - x, Z - z];
      return Math.abs(cos(ry) * a - sin(ry) * b) < w / 2 && Math.abs(sin(ry) * a + cos(ry) * b) < d / 2;
    });
  };
  for (const h of close) h.shut = +beside(h, 1) + 2 * beside(h, -1);
  yield* nearHouses.steps({ mats, dawn, facade, glow: glowMap, list: close, put });
  yield;
  for (const [x, z, axis, y] of SPANS) lanterns.push([x, y - 0.62, z, axis === 'x' ? 0 : PI / 2]);
  // 花燈：黑鋼彎臂下掛一朵垂櫻，五片花瓣圍著花心。沒有火，是晶石的光透過花瓣
  {
    const l = [
      { g: new THREE.BoxGeometry(0.03, 0.03, 0.34).translate(0, 0.27, -0.15), c: '#141a22' },
      { g: new THREE.BoxGeometry(0.03, 0.24, 0.03).translate(0, 0.17, -0.31), c: '#141a22' },
      { g: new THREE.CylinderGeometry(0.008, 0.008, 0.12, 4).translate(0, 0.21, 0), c: '#141a22' },
      { g: new THREE.SphereGeometry(0.05, 6, 4).translate(0, 0.04, 0), c: '#ffeef2' },
    ];
    for (let i = 0; i < 5; i++) {
      const g = new THREE.CircleGeometry(0.1, 6)
        .scale(0.78, 1.15, 1)
        .translate(0, -0.1, 0)
        .rotateX(-0.55)
        .rotateY((i / 5) * PI * 2)
        .translate(0, 0.15, 0);
      l.push({ g, c: i % 2 ? '#e58fa9' : '#f0a9bd' });
    }
    put(
      instances(
        merge(l),
        new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: dawn ? '#4a4448' : '#ffffff' }),
        lanterns.map(([x, y, z, ry]) => at(x, y + 0.3, z, 0, ry)),
        'flower-lamps',
      ),
    );
  }
  return { lanterns, plan, taken, close };
});
