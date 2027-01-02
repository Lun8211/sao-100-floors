import { neighborhoods } from './town-mesh.js';
import { shops, town } from './town-plan.js';
import { dusk } from './sky.js';
import { hearths, lampLit, lightLamps, shine, spill } from './glow.js';
import { lot, streetStone, blocked } from './districts.js';

import { workshops } from './plaza.js';
import { buildPlazaProps } from './plaza-props.js';
import {
  T,
  pi,
  tau,
  sin,
  cos,
  random,
  Batch,
  group,
  metal,
  matte,
  wood,
  stone,
  road,
  tile,
  mosaic,
  lit,
  gold,
  iron,
  round,
  post,
  ring,
  ball,
  leaf,
  emblem,
} from './kit.js';
import { step, gate, span, streets } from './layout.js';
import { verdure, posies } from './verdure.js';

const pane = lampLit(matte.clone(), { strength: 1.9 });
export function streetFront(parent, side, start, district, end = 33) {
  const b = new Batch(),
    rand = random(side + 4 + district * 415);
  for (let i = start; i < end; i++) {
    const z = -150 - i * 22.3;
    if (blocked(-z)) continue;
    const house = shops.find((q) => q.i === district && q.j === i && q.side === side),
      h = house.h,
      front = side * 24;
    for (const s of [-1, 1]) b.b(wood, house.wood, front, h * 0.5, z + s * 9.55, 0.8, h, 0.8);
    for (let y of [1, 5, h - 0.55]) b.b(wood, house.wood, front, y, z, 0.7, 0.44, 19.69);
    for (let j = -2; j <= 2; j++) {
      const f = z + j * 3.74;
      b.b(wood, house.wood, front, 2.5, f, 0.85, 5, 0.45);
      for (let y = 7.5; y < h - 1; y += 4) {
        b.b(wood, house.wood, front, y, f, 0.48, 3.1, 2.5);
        b.b(pane, 0x5f7a86, front - side * 0.3, y, f, 0.14, 2.5, 1.9);
        b.b(wood, 0xe5ba80, front - side * 0.42, y, f, 0.12, 2.6, 0.12);
        b.b(wood, 0xe5ba80, front - side * 0.42, y, f, 0.12, 0.15, 2);
        b.b(stone, 0xf7deb6, front - side * 0.45, y - 1.5, f, 0.85, 0.29, 2.9);
      }
      b.b(wood, 0x8f6038, front, 2, f + 1.1, 0.1, 3.9, 2.26);
    }
    const { color, kind } = lot(district, i, side);
    for (let j = -9; j <= 9; j++) {
      b.b(matte, j % 2 ? color : 0xffefcf, side * 22.55, 4.42, z + j, 3.5, 0.12, 1, 0, 0, side * 0.29);
      b.b(matte, j % 2 ? color : 0xffefcf, side * 20.9, 3.75, z + j, 0.12, 0.4, 1);
    }
    for (let j of [-8, 0, 8]) {
      b.add(post, metal, iron, side * 21.2, 1.95, z + j, 0.09, 3.9, 0.09);
      b.b(wood, 0x92532c, side * 22, 0.62, z + j, 1.5, 1.25, 3.8);
      b.b(metal, gold, side * 22, 1.22, z + j, 1.65, 0.15, 4);
      for (let k = 0; k < 8; k++) {
        const t = z + j - 1.42 + k * 0.4;
        const hue = [0xcf8931, 0xf5ca72, 0x548a83, 0xc55334, 0x748542][(kind + k) % 5];
        if (kind === 10 || kind === 3 || kind === 7) {
          if (k % 4 === 0)
            b.add(ring, wood, 0xaa7344, side * 21.78, 1.96, t + 0.58, 0.69, 0.69, 0.69, pi / 2);
        } else if ([6, 9, 12, 14].includes(kind)) {
          b.add(
            round,
            kind === 12 ? wood : matte,
            hue,
            side * 21.92,
            1.5,
            t,
            0.18,
            0.98,
            0.18,
            0,
            0,
            pi / 2,
          );
        } else {
          const h = kind === 18 || kind === 21 ? 0.18 : 0.35 + 0.16 * cos(k + kind);
          b.add(leaf, kind < 5 ? metal : matte, hue, side * 21.7, 1.28 + h, t, 0.2, h, 0.2);
        }
      }
    }
    for (let j = 0; j < 24; j++) {
      const f = z + rand() * 18 - 9;
      // 雨篷上的花叢依街道換花色，每三叢夾一叢綠葉。
      const flowers = posies[[3, 4, 0, 5, 2][district]];
      b.add(j % 3 ? flowers : posies[1], verdure, j % 3 ? 0xffffff : 0xc4da92, side * 23.05, 5.15 + 0.7 * rand(), f, 0.6, 0.5, 0.6, j * 1.3);
    }

    b.add(post, metal, iron, side * 20.55, 3, z + 9.42, 0.13, 6, 0.13);
    b.add(round, metal, gold, side * 20.55, 0.4, z + 9.42, 0.38, 0.8, 0.38);
    b.add(ball, lit, 0xffda89, side * 20.55, 5.8, z + 9.42, 0.42, 0.64, 0.42);
    b.add(round, metal, iron, side * 20.55, 6.42, z + 9.42, 0.49, 0.2, 0.49);
    shine(b, side * 20.55, 5.8, z + 9.42, 2.6);
    spill(b, side * 19.6, 0.12, z + 9.42, 5);
  }
  const detail = group(parent);
  b.finish(detail);
  // 供剔除時略過已換成近景店面的那一段。
  for (const m of detail.children) m.userData.facade = { a: district * step, side };
  return detail;
}
export function buildCity(scene, sun, progress = () => {}) {
  const facades = [];
  let legacy, oldSteps;
  const b = new Batch();
  const base = new T.CylinderGeometry(1, 1, 1, 5);
  b.add(base, road, 0xead9bf, 0, -1, 0, gate / Math.cos(pi / 5), 2, gate / Math.cos(pi / 5));
  b.add(new T.CylinderGeometry(1, 1, 1, 128), mosaic, 0xffdfaf, 0, 0.035, 0, 130, 0.07, 130);
  b.finish(scene);
  const details = workshops(scene);
  progress();
  const plazaProps = buildPlazaProps(scene, sun);
  const quarter = neighborhoods(scene);
  progress();
  for (const [i, a] of streets.entries()) {
    const g = group(scene, -a),
      m = new Batch();
    const wall = i === 2 ? new Batch() : m;
    if (i === 2) legacy = group(g);
    for (const s of [-1, 1]) {
      m.b(streetStone(i), 0xffffff, s * 10, 0.02, -(gate + 130) / 2, 20, 0.035, gate - 130);
      for (let x of [15, 15.7])
        m.b(metal, 0xc09957, s * x, 0.047, -(gate + 130) / 2, 0.22, 0.025, gate - 130);
      wall.b(stone, 0xcbb499, (s * (span + 36)) / 2, 6, -gate, span - 36, 16, 9);
      wall.b(metal, iron, (s * (span + 36)) / 2, 14, -gate, span - 36, 1, 10);
      wall.b(stone, 0xf1d3a8, s * 30, 13, -gate + 4, 16, 30, 19);
      for (const y of [1, 20, 28]) wall.b(metal, 0x946535, s * 30, y, -gate + 4, 17, 1, 20);
      wall.add(
        new T.ConeGeometry(1, 1, 4, 1, false, pi / 4),
        tile,
        0x4e7678,
        s * 30,
        34,
        -gate + 4,
        14,
        12,
        15,
      );
      emblem(i === 2 ? legacy : g, i, s * 30, 20, -gate + 14, 4.5);
      for (let j = 60; j < span; j += 44) wall.b(stone, 0xb39a7f, s * j, 7, -gate, 5, 18, 12);
      for (let j = 0; j < 6; j++) wall.b(wood, 0x96542e, s * 25, 1, -gate + 30 + j * 3, 3, 2, 2);
      facades.push([streetFront(g, s, i === 1 ? 8 : 0, i), a, s]);
    }
    for (const d of [340, 640]) {
      const w = 2 * d * Math.tan(pi / 5);
      m.b(road, 0xf7e8d0, 0, 0.017, -d, w, 0.026, d === 340 ? 18 : 12);
      for (const s of [-1, 1]) m.b(matte, 0xb59a78, 0, 0.043, -d + s * 5, w, 0.03, 0.4);
    }
    if (i === 1) {
      oldSteps = group(g);
      const steps = new Batch();
      for (let j = 0; j < 10; j++)
        steps.b(stone, 0xb3a18c, 0, -0.15 - j * 0.22, -gate - j * 0.66, 40, 0.36, 1);
      steps.finish(oldSteps, false);
    }
    if (i === 2 || i === 1)
      for (let j = 0; j < 4; j++) {
        const z = -gate + 25 + j * 4,
          x = i === 2 ? 21 : -21;
        for (let k = 0; k < (i === 1 ? 6 : 1); k++)
          m.add(ring, i === 1 ? matte : wood, 0xbb8246, x, 1.5, z + k * 0.16, 1.5, 1.5, 1.5);
        for (let k = 0; k < 6; k++) m.b(wood, 0x97582f, x, 1.5, z, 0.14, 3, 0.14, 0, 0, (k * pi) / 6);
        m.add(post, metal, iron, x, 1.5, z, 0.32, 1.3, 0.32, 0, pi / 2);
      }
    if (i === 2) wall.finish(legacy, false);

    m.finish(g, false);
  }
  // 地面和外圍街坊排在最後畫。被花木、擺設和房屋擋住的地方不必先算一次再蓋掉，畫面不變。
  const low = new T.Vector3(),
    spot = new T.Matrix4();
  scene.traverse((o) => {
    if (!o.isInstancedMesh || o.userData.live || o.material.transparent || o.renderOrder) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const size = o.geometry.boundingBox.getSize(low),
      m = o.instanceMatrix.array;
    const [w, h, d] = [size.x * Math.hypot(m[0], m[1], m[2]), size.y * Math.hypot(m[4], m[5], m[6]), size.z * Math.hypot(m[8], m[9], m[10])];
    if (h < 2.2 && w * d > 400) {
      o.renderOrder = 2;
      return;
    }
    o.updateWorldMatrix(true, false);
    let near = Infinity;
    for (let i = 0; i < o.count; i += Math.ceil(o.count / 200)) {
      o.getMatrixAt(i, spot);
      low.setFromMatrixPosition(spot).applyMatrix4(o.matrixWorld);
      near = Math.min(near, Math.hypot(low.x, low.z));
    }
    if (near > 105) o.renderOrder = 1;
  });
  const embers = hearths(
    scene,
    town.filter((q) => q.type !== 4).map((q) => [q.east, q.h + 3, q.south]),
  );
  return (p, atlas, id, compressed, swift = false, touring = false) => {
    lightLamps();
    embers.visible = atlas && dusk.value > 0;
    quarter(p, atlas, id);
    legacy.visible = id !== 'C02';
    oldSteps.visible = id !== 'S02';
    details(p, atlas || id === 'shop' || id === 'town', id, compressed);
    const herd = plazaProps(p, atlas, id, swift, touring);
    for (const [g, a, s] of facades) {
      const d = p.x * sin(a) - p.z * cos(a),
        x = p.x * cos(a) + p.z * sin(a);
      g.visible =
        !(id === 'C02' && a === step * 2) &&
        !(id === 'S06' && a === step) &&
        !atlas &&
        Math.abs(x) < 350 &&
        d > -250 &&
        d < 1100;
    }
    // 走進城區時回傳動物組裝完成的時間點。
    return herd;
  };
}
