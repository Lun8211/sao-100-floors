import { section } from './section.js';
import { mirrorLayer } from './optics.js';
import { gatehouse } from './gatehouse.js';
import { quay } from './artisan.js';
import { embrasure } from './glow.js';
import {
  T,
  pi,
  tau,
  sin,
  cos,
  Batch,
  mesh,
  group,
  metal,
  matte,
  stone,
  wood,
  lit,
  gold,
  iron,
  round,
  post,
  ring,
  ball,
  emblem,
} from './kit.js';
import { tower, radius, H, step } from './layout.js';

export function buildTower(scene) {
  const axis = group(scene, -step),
    root = group(axis, 0, 0, 0, -tower);
  const b = new Batch(),
    sand = 0xe0c4a6;
  const shell = group(root),
    portal = group(root);
  const cap = new Batch();
  cap.add(new T.CylinderGeometry(63.6, 63.6, 1, 96), stone, sand, 0, H - 0.54, 0, 1, 1, 1);
  for (let i = 0; i < 5; i++) {
    const a = (i * tau) / 5;
    cap.b(metal, gold, sin(a) * 24, H, cos(a) * 24, 2, 0.26, 48, a);
  }
  for (let r of [9, 46, 55, 61])
    cap.add(new T.TorusGeometry(r, 0.95, 7, 86), metal, gold, 0, H, 0, 1, 1, 1, 0, pi / 2);
  cap.finish(shell, false);
  const arc = Math.asin(16 / radius);
  const wall = quay.clone();
  wall.onBeforeCompile = quay.onBeforeCompile;
  wall.customProgramCacheKey = quay.customProgramCacheKey;
  wall.side = T.DoubleSide;
  wall.color.set(sand);
  for (const [bottom, top, cut] of [
    [-4, 47, arc],
    [47, H, 0],
  ]) {
    mesh(
      shell,
      new T.CylinderGeometry(radius, radius, top - bottom, 128, 1, true, cut, tau - 2 * cut),
      wall,
      0,
      (bottom + top) / 2,
    );
  }
  for (let i = 0; i < 32; i++) {
    const a = (tau * i) / 32,
      x = sin(a),
      z = cos(a),
      base = i < 5 || i > 27 ? 69 : 0;
    b.b(stone, sand, x * 64, (H + base) / 2, z * 64, 3.8, H - base, 4, a);
    b.b(metal, iron, x * 66, (H + base) / 2, z * 66, 1.9, H - base, 1, a);
    for (let j = base + 4; j < H; j += 9) {
      b.b(metal, 0x946541, x * 66.4, j, z * 66.4, 2.5, 1, 0.6, a);
      b.add(ball, metal, gold, x * 66.8, j, z * 66.8, 0.32, 0.32, 0.32);
    }
    for (let y of [84, 138, 220, 303, 348]) {
      const t = a + pi / 32;
      b.b(embrasure, 0x292128, 64 * sin(t), y, 64 * cos(t), 2.8, 15, 0.2, t);
    }
  }
  const band = new T.CylinderGeometry(1, 1, 1, 96, 1, true);
  for (let y of [70, 75, 172, 179, 321, 328, 363, 379]) {
    for (const k of [-1, 0, 1])
      b.add(band, k ? metal : stone, k ? 0x815739 : sand, 0, y + k * 1.65, 0, 68.1, k ? 0.9 : 2.6, 68.1);
  }
  const { doors, spray, flanks, enamel } = gatehouse(portal);
  b.add(round, quay, 0xb69b80, 0, -2, 0, 64, 4, 64);
  b.add(round, metal, iron, 0, H - 0.2, 0, 67, 0.4, 67);
  b.finish(shell);
  const roof = group(axis),
    rib = new Batch();
  rib.b(matte, 0x736967, 0, H + 6, -tower, 3200, 12, 4200);
  for (let i = -15; i <= 15; i++) {
    rib.b(metal, iron, i * 100, H - 4, -tower, 13, 10, 4200);
    rib.b(metal, iron, 0, H - 3, -tower + i * 125, 3200, 9, 12);
  }
  rib.finish(roof, false);
  const inside = interior(root);
  mirrorLayer(root);
  spray.traverse((o) => o.layers.disable(2));
  const depths = vestibule(portal);
  let far = false;
  let stairs,
    opened = 0,
    unbarred = 0;
  return {
    showInterior(id) {
      const cut = id === 'T01',
        entry = id === 'S05';
      if (cut || entry) stairs ??= section(root);
      if (stairs) stairs.show(cut, entry);
      portal.visible = !cut;
      if (cut || entry) {
        inside.stair.visible = false;
        inside.hall.visible = false;
      }
      if (cut) shell.visible = false;
    },
    roof,
    spray,
    root,
    ...inside,
    // 海面兩個遠景共用同一扇門和五紋。其餘視點恢復原始入口及內部尺度。
    distant(enabled) {
      shell.visible = flanks.visible = !enabled;
      far = enabled;
      depths.visible = far && unbarred > 0;
      if (enabled) portal.scale.set(1.29, 1.57, 0.823);
      else portal.scale.setScalar(1);
    },
    // 已經打通的境域，刻紋一直亮著。次序是金、水、木、火、土。
    marks(list) {
      enamel.forEach((m, i) => (m.userData.won = list.includes(['metal', 'water', 'wood', 'fire', 'earth'][i])));
      this.open(opened);
    },
    // 五紋到齊以後門就一直開著。k 是開了多少。
    unbar(k) {
      if (k === unbarred) return;
      unbarred = k;
      depths.visible = far && k > 0;
      this.open(opened);
    },
    // 鐘響一聲，那一枚刻紋亮一下。k 從一降到零。
    pulse(i, k) {
      const m = enamel[i];
      if (m.userData.won) m.emissiveIntensity = 2.6 + 7 * k;
    },
    open(v) {
      opened = v;
      const wide = Math.max(v, unbarred);
      enamel.forEach((m) => {
        const lit = m.userData.won ? 1 : v;
        // 沒點亮的像蒙了一層灰，點亮的自己發光。
        m.color.setScalar(0.4 + 0.6 * lit);
        m.emissiveIntensity = m.userData.won ? 2.6 : v * 1.43;
      });
      doors.forEach((g, i) => {
        // 以原有立軸向塔內轉動，保留圓拱和門檻位置。
        const side = i ? 1 : -1;
        const pivot = new T.Vector3(side * 14.29, 0, 59.45);
        g.rotation.y = -side * wide * 1.304;
        g.position.copy(pivot).sub(pivot.clone().applyQuaternion(g.quaternion));
      });
    },
  };
}

// 遠景的塔是空殼，門開了會直接看穿。門後補一段彎進去的昏暗內壁，底下留一點燭光。
function vestibule(portal) {
  const g = new T.CylinderGeometry(25, 25, 66, 32, 24, false),
    p = g.attributes.position,
    c = new Float32Array(p.count * 3),
    hue = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const low = Math.exp(-(p.getY(i) + 33) / 9),
      deep = Math.min(1, Math.max(0, 0.5 - p.getZ(i) / 50));
    hue.setHex(0x030202).lerp(new T.Color(0xffb45e), Math.min(1, 1.15 * low * (0.35 + 0.65 * deep))).toArray(c, i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(c, 3));
  const m = mesh(portal, g, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide }), 0, 32.6, 32);
  m.visible = m.castShadow = false;
  m.name = 'floor43_tower_vestibule';
  return m;
}

function interior(root) {
  const hall = group(root),
    stair = group(root);
  const b = new Batch(),
    m = new Batch(),
    top = 284;
  const turns = 4,
    count = 1600;
  // 雙螺旋的同高踏面相距 180°，橋面齊平。
  for (const sign of [-1, 1]) {
    for (let j = 0; j < count; j++) {
      const a = (turns * tau * j) / count + pi / 2;
      const y = (j * top) / count,
        x = sin(a) * sign,
        z = cos(a) * sign;
      b.b(stone, 0xc1aa8b, x * 40, y - 0.63, z * 40, 11, 1.26, 0.79, a + pi / 2);
      if (j % 4 === 0) {
        for (let r of [34.8, 45.2]) {
          if (r < 40 && [400, 800, 1200].some((k) => Math.abs(j - k) < 9)) continue;
          b.b(metal, 0x87603b, x * r, y + 1.1, z * r, 0.23, 2.4, 0.23, a);
          b.b(metal, gold, x * r, y + 2.3, z * r, r * 0.066, 0.28, 0.32, a, -0.01, -sign * 0.31);
        }
      }
    }
    b.beam(stone, 0xa28970, [0, -0.66, 35], [sign * 40, -0.66, 0], 7, 1.4);
    for (let j = 0; j < 2; j++) b.b(stone, 0xb69a79, sign * (30 + j * 10), top - 0.6, 0, 11, 1.2, 9);
    b.b(stone, 0xb69a79, sign * 22, top - 0.6, 0, 9, 1.2, 9);
    b.add(post, metal, iron, sign * 50, 165, -20, 0.36, 330, 0.36);
    b.b(metal, 0x645449, sign * 50, 125, -20, 5, 18, 5);
  }
  for (const y of [top / 4, top / 2, (3 * top) / 4]) {
    b.b(stone, 0xb9a386, 0, y - 1.1, 0, 70, 2.2, 7);
    for (const sign of [-1, 1]) {
      b.b(metal, gold, 0, y + 2.1, sign * 3.4, 70, 0.3, 0.3);
      for (let j = -34; j <= 34; j += 3) b.b(metal, iron, j, y + 1, sign * 3.4, 0.25, 2, 0.25);
    }
  }
  for (let i = 0; i < 24; i++) {
    const a = (tau * i) / 24,
      s = sin(a),
      c = cos(a);
    if (i > 1 && i < 23) {
      b.b(stone, 0x856452, s * 61, 169, c * 61, 3, 338, 6, a);
      for (let y = 28; y < 330; y += 47) b.b(lit, 0xffdb99, s * 57, y, c * 57, 1.15, 15, 1, a);
    }
    if (i === 12) continue;
    m.b(stone, 0xcfaf91, s * 24.6, top + 18, c * 24.6, 6.6, 36, 1.4, a);
    m.b(wood, 0x765440, s * 23.7, top + 18, c * 23.7, 0.66, 36, 0.74, a);
    if (i % 2) m.b(lit, 0xffdfab, s * 23.55, top + 10, c * 23.55, 1, 9, 0.35, a);
  }
  b.add(round, stone, 0xb79875, 0, top - 0.6, 0, 24, 1.2, 24);
  b.finish(stair, false);
  m.add(round, stone, 0xa28264, 0, top + 30, 0, 25, 1, 25);
  for (let i = 0; i < 5; i++) {
    const a = step * i + pi;
    m.b(metal, 0xb67136, sin(a) * 7, top + 0.046, cos(a) * 7, 0.34, 0.09, 14, a);
    emblem(hall, i, sin(a) * 14, top + 0.15, cos(a) * 14, 1.88, true);
  }
  m.add(round, metal, gold, 0, top + 0.09, 0, 1.6, 0.14, 1.6);
  m.b(stone, 0xb59672, 0, top + 23, -24, 7, 14, 2);
  for (let i = 0; i < 37; i++) m.b(stone, 0xe3c8a9, 0, top + i * 0.33, -24 - i * 0.69, 6, 0.5, 1);
  const exit = group(hall, 0, 0, top, -23.65);
  const e = new Batch();
  e.b(wood, 0x774935, 0, 8, 0, 6.9, 16, 0.8);
  for (let j of [-3, 0, 3]) e.b(metal, gold, j, 8, 0.45, 0.28, 16, 0.22);
  for (let y = 1; y < 16; y += 3) e.b(metal, iron, 0, y, 0.5, 6.9, 0.32, 0.3);
  e.finish(exit, false);
  for (const sign of [-1, 1]) {
    m.b(stone, 0x9b7352, sign * 3.35, top + 11, -36, 0.76, 23, 25);
    m.b(metal, gold, sign * 3.5, top + 8, -23.2, 0.34, 16, 0.46);
    for (let j = 0; j < 6; j++)
      m.b(lit, 0xffcf87, sign * 2.9, top + 3 + j * 2, -26 - j * 4, 0.21, 2, 0.46);
  }
  m.b(stone, 0x886444, 0, top + 23, -36, 7, 0.5, 25);
  m.b(lit, 0xffecc7, 0, top + 17, -49, 6, 14, 0.12);
  m.finish(hall, false);
  return {
    hall,
    stair,
    upper(v) {
      exit.position.y = top + v * 16.2;
    },
  };
}
