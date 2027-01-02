import {
  T,
  pi,
  cos,
  sin,
  wood,
  metal,
  iron,
  stone,
  tile,
  matte,
  ball,
  leaf,
  post,
  ring,
  random,
} from './kit.js';
import { limestone, bronze, brass } from './artisan.js';
import { stucco, plain } from './stucco.js';
import { green, spray } from './grove.js';
import { lampLit } from './glow.js';

import { volumes } from './town-plan.js';
import { hollows } from './rooms-plan.js';
export { volumes };
const archShell = new T.CylinderGeometry(1, 1, 1, 24, 1, true, -pi * 0.5, pi);
archShell.rotateX(-pi / 2);
const fan = new T.CircleGeometry(1, 24, 0, pi);

const vault = new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.55, metalness: 0.28 });
const glazing = lampLit(new T.MeshStandardMaterial({ color: 0x496162, roughness: 0.28, metalness: 0.32 }), {
  strength: 1.6,
});
function arc(b, q, x, y, z, r, h, d, n = 13) {
  for (let k = 0; k < n; k++) {
    const a = ((k + 0.5) * pi) / n;
    b.b(
      limestone,
      k === n >> 1 ? 0xf5e2b8 : k % 3 ? 0xddcdb0 : 0xe8dabe,
      x + r * cos(a),
      y + h * sin(a),
      z,
      ((Math.hypot(r * sin(a), h * cos(a)) * pi) / n) * 0.979,
      0.33,
      d,
      0,
      0,
      Math.atan2(h * cos(a), -r * sin(a)),
    );
  }
}
export function mass(b, q, roof) {
  const { width: w, depth: d, h, model: k, wood: c } = q,
    z = d * 0.5;
  for (const v of volumes(q)) {
    const { x, width: a, front, base, top } = v,
      l = front + z,
      mid = (front - z) * 0.5;
    const hole = !base && hollows.get(q.id);
    if (!hole) b.b(stucco, q.wall, x, (base + top) * 0.5, mid, a, top - base, l);
    else {
      // 敞開的店面：後半棟照舊，前半棟留兩側和上半截。這裡朝街的是 -z。
      const { half, high, deep } = hole,
        side = a / 2 - half;
      b.b(plain, q.wall, x, top / 2, (front + deep - z) / 2, a, top, l - deep);
      for (const s of [-1, 1]) b.b(plain, q.wall, x + s * (half + side / 2), top / 2, deep / 2 - z, side, top, deep);
      if (top > high) b.b(plain, q.wall, x, (top + high) / 2, deep / 2 - z, half * 2, top - high, deep);
    }
    b.b(wood, c, x, top - 0.18, mid, a + 0.17, 0.29, l + 0.23);
    if (!v.finish) continue;
    if (k === 5) {
      const rise = Math.min(4.4, a * 0.245);
      b.add(
        archShell,
        vault,
        q.i === 1 ? 0x406e69 : 0x76644b,
        x,
        top,
        mid,
        a * 0.5 + 0.16,
        rise,
        l + 0.44,
      );
      for (const s of [-1, 1])
        b.add(fan, glazing, 0xcdcfba, x, top, mid + s * l * 0.5, a * 0.5, rise, 1, s < 0 ? pi : 0);
    } else if (k === 7) {
      const n = q.bays,
        span = a / n,
        p = q.pitch * 1.1;
      for (let j = 0; j < n; j++) {
        const xx = x - a * 0.5 + (j + 0.5) * span;
        b.b(
          tile,
          q.roof,
          xx,
          top + p * span * 0.5,
          mid,
          span * Math.hypot(1, p) + 0.13,
          0.24,
          l + 0.61,
          0,
          0,
          Math.atan(p),
        );
        b.b(glazing, 0xffffff, xx + span * 0.5, top + p * span * 0.5, mid, 0.14, p * span, l);
        for (const side of [-1, 1]) {
          const geo = ramp;
          b.add(geo, plain, q.wall, xx, top, mid + side * l * 0.5, span, span * p, 1);
        }
      }
    } else if (k === 6 && x * q.workSide > 0) {
      b.b(wood, c, x, top + 0.18, mid, a + 0.43, 0.39, l + 0.43);
      roof(b, q, x, top + 0.38, mid, a, l, 0.87, false, true);
    } else
      roof(
        b,
        q,
        x,
        top,
        mid,
        a,
        l,
        k === 3 && x * q.workSide > 0 ? q.pitch * 1.28 : q.pitch,
        q.profile % 2 === 0 && k !== 3 && k !== 6,
        k === 3 || k === 6,
      );
  }
  if (k === 0 || k === 1) {
    const n = q.bays;
    for (let j = 0; j <= n; j++) {
      const u = (j / n - 0.5) * (w - 0.58);
      b.b(
        k ? limestone : wood,
        k ? 0xe4d6ba : c,
        u,
        2.36,
        z - 0.29,
        k ? 0.56 : 0.31,
        4.72,
        k ? 0.63 : 0.34,
      );
      b.b(stone, 0xdccdb0, u, 0.39, z - 0.29, 0.73, 0.78, 0.75);
      b.b(wood, c, u, 4.4, z - 0.29, 0.71, 0.34, 0.74);
    }
    b.b(wood, c, 0, 4.53, z - 0.32, w, 0.31, 0.81);
  } else if (k === 2) {
    b.b(stone, 0xb59d7a, 0, 4.67, z - q.setback * 0.5, w + 0.11, 0.17, q.setback + 0.25);
    b.b(wood, c, 0, 5.63, z - 0.08, w, 0.17, 0.14);
  } else if (k === 4) {
    b.b(stone, 0xbaa588, 0, 0.053, 0, 3.85, 0.094, d);
    b.b(wood, c, 0, 4.53, 0, 4.02, 0.33, d);
  }
  if (['forge', 'oven', 'vat'].includes(q.gear) || (q.seed % 4 === 0 && k !== 5)) {
    const height = h + (k === 6 ? 6.37 : 4.95),
      u = -q.workSide * w * 0.244;
    b.b(stone, 0xc98f6c, u, h + 1.46, -z * 0.52, 1.1, (height - h - 1.46) * 2, 1.1);
    b.b(limestone, 0xba9973, u, height, -z * 0.52, 1.38, 0.35, 1.39);
    b.add(post, matte, 0x483325, u, height + 0.32, -z * 0.52, 0.47, 0.52, 0.47);
  }
}
const ramp = new T.BufferGeometry();
ramp.setAttribute(
  'position',
  new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, 0.5, 1, 0, 0.5, 0, 0, -0.5, 0, 0], 3),
);
ramp.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0], 2));
ramp.computeVertexNormals();
export function joinery(b, q, near) {
  const { model: k, width: w, depth: d, h, wood: c } = q,
    z = d * 0.5,
    step = (w - 0.58) / q.bays;
  if (k === 0 || k === 1) {
    for (let j = 0; j < q.bays; j++) {
      const u = -w / 2 + 0.29 + step * (j + 0.5);
      if (k === 1) arc(b, q, u, 2.88, z - 0.28, step * 0.5, 1.52, 0.63);
      else
        for (const s of [-1, 1]) {
          b.beam(
            wood,
            c,
            [u + s * step * 0.5, 3.07, z - 0.24],
            [u + s * (step * 0.5 - 1.33), 4.47, z - 0.24],
            0.225,
          );
          b.b(bronze, brass, u + s * step * 0.5, 1.05, z - 0.29, 0.354, 0.13, 0.394);
        }
    }
    for (let j = 0; j < q.bays * 5; j++)
      b.b(
        wood,
        c,
        ((j + 0.5) * w) / (q.bays * 5) - w / 2,
        4.52,
        z - q.setback * 0.5,
        0.116,
        0.17,
        q.setback,
      );
  } else if (k === 2) {
    for (let j = 0; j <= Math.floor(w / 0.32); j++) {
      const t = j / Math.floor(w / 0.32);
      b.add(post, wood, c, (t - 0.5) * (w - 0.09), 5.19, z - 0.086, j % 5 ? 0.041 : 0.082, 0.99, 0.051);
    }
    for (let s of [-1, 1]) {
      const u = s * (w * 0.5 - 0.14);
      b.b(wood, c, u, 5.64, z - q.setback * 0.5, 0.133, 0.15, q.setback);
      for (let j = 0; j < 8; j++)
        b.add(post, wood, c, u, 5.18, z - (j * q.setback) / 8, 0.06, 0.96, 0.06);
    }
    for (let j = 0; j < 5; j++) {
      const u = -w * 0.25 + j * 0.564;
      b.add(post, matte, 0xb47441, u, 5.06, z - 0.63, 0.23, 0.61, 0.23);
      for (let n = 0; n < 6; n++)
        b.add(spray, green, 0xb7cd5f, u, 5.54 + 0.17 * cos(n), z - 0.68, 0.84, 0.83, 0.65, n, 0.21);
    }
  } else if (k === 4) {
    for (let s of [-1, 1]) {
      arc(b, q, 0, 2.86, s * (z + 0.08), 1.97, 1.61, 0.41);
      for (let j = 0; j <= 6; j++) {
        const r = z * (j / 3 - 1);
        b.b(wood, c, s * 1.87, 2.27, r, 0.206, 4.52, 0.23);
        if (s === 1) b.b(wood, c, 0, 4.26, r, 3.86, 0.17, 0.17);
      }
    }
  } else if (k === 5) {
    const rise = Math.min(4.4, w * 0.245),
      f = z - 0.81;
    for (let n = 0; n < 6; n++) {
      const a = f + 0.19 - (n * (d - 0.41)) / 5;
      b.add(archShell, bronze, brass, 0, h + 0.035, a, w * 0.5 + 0.19, rise + 0.03, 0.133);
    }
    for (let j = -6; j <= 6; j++) {
      const t = j / 6.5;
      const dy = rise * Math.sqrt(1 - t * t);
      b.b(wood, c, t * w * 0.5, h + dy * 0.5, f + 0.066, 0.118, dy, 0.16);
    }
  } else if (k === 7) {
    for (let j = 0; j < q.bays; j++) {
      const u = w * ((j + 0.5) / q.bays - 0.5),
        span = w / q.bays;
      b.beam(
        wood,
        c,
        [u - span * 0.5, h, z - 1.34],
        [u + span * 0.5, h + span * q.pitch * 1.1, z - 1.34],
        0.188,
      );
      b.b(wood, c, u + span * 0.5, h - 1.8, z - 1.34, 0.17, 3.6, 0.24);
    }
  } else {
    const v = volumes(q)[1];
    if (k === 6) {
      b.add(post, metal, iron, v.x, v.top + v.width * 0.435 + 0.85, 0, 0.075, 1.4, 0.075);
      b.add(ball, bronze, brass, v.x, v.top + v.width * 0.435 + 1.54, 0, 0.17, 0.21, 0.17);
    }
    b.b(wood, c, v.x, 4.09, z + 0.32, v.width + 0.25, 0.28, 0.81);
  }
}
