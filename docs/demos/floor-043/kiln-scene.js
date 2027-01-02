// 鳴汽谷的古窯：玄武岩柱夾出的峽道、耐火磚墩、主蒸汽管、分流管、總減壓銅閥、窯身和陶水缸。
// 位置和規則在 kiln-plan.js，這裡只負責畫面。靜態的東西進共用的實例池，會動的另外放。
import { T, Batch, ball, box, group, iron, matte, metal, pi, post, random, ring, round, stone, tau } from './kit.js';
import { basalt } from './habitats.js';
import { coffer } from './coffer.js';
import { scenery } from './cull.js';
import { flame } from './root-scene.js';
import { onStage } from './foes.js';
import { step } from './layout.js';
import { bed, local, worldPoint } from './realm-plan.js';
import { occupy } from './footprint.js';
import { caches, canyon, court, covers, crags, homeward, inCanyon, kilnSolids, lane, mains, nozzles, oven, pipe, relief, rests, stash, vale, valve } from './kiln-plan.js';

const { sin, cos, min, max, abs, hypot, atan2, sqrt } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
const bricks = [0xa9603f, 0x91492f, 0xbd7650, 0x7c4030, 0xb06a49, 0x6a3a2e],
  copper = 0xb46f3c,
  aged = 0x7d5a43,
  rust = 0x6d4331,
  ash = 0x8d857c;
// 六角岩柱，頂面略斜。
const column = new T.CylinderGeometry(1, 1.04, 1, 6).toNonIndexed();
{
  const p = column.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, 0.5 + 0.028 * p.getX(i));
  column.computeVertexNormals();
}
const jar = new T.LatheGeometry([[0.02, 0], [0.34, 0], [0.42, 0.08], [0.6, 0.42], [0.62, 0.66], [0.5, 0.92], [0.42, 1.0], [0.47, 1.06], [0.44, 1.09], [0.37, 1.02], [0.4, 0.9]].map(([x, y]) => new T.Vector2(x, y)), 26);
const Y = new T.Vector3(0, 1, 0),
  turn = new T.Quaternion(),
  angle = new T.Euler(0, 0, 0, 'YXZ');
// 兩點之間的圓管。
function rod(b, mat, color, p, q, r) {
  const u = new T.Vector3(...p),
    v = new T.Vector3(...q);
  angle.setFromQuaternion(turn.setFromUnitVectors(Y, v.clone().sub(u).normalize()));
  b.add(round, mat, color, ...u.clone().lerp(v, 0.5).toArray(), r, u.distanceTo(v), r, angle.y, angle.x, angle.z);
}
const water = new T.MeshStandardMaterial({ color: 0x3f6f78, roughness: 0.08, metalness: 0.1 }),
  glaze = new T.MeshStandardMaterial({ color: 0x5f7f86, roughness: 0.3 }),
  clay = new T.MeshStandardMaterial({ color: 0x9a6a4c, roughness: 0.75 });

export function createKiln({ scene, ground, admit, shards, embers }) {
  const heightAt = (p) => ground.heightAt(p) ?? 0,
    high = (x, r) => heightAt(worldPoint(3, x, r)),
    root = new T.Group(),
    // 會動的：手輪、閥蓋、分流管、洩壓口、寶箱、窯火。
    stage = new T.Group(),
    boxes = new Map(),
    clock = { value: 0 };
  root.name = 'floor43_kiln';
  stage.name = 'floor43_kiln_stage';
  scene.add(root, stage);
  let state = 'away',
    past = {},
    wheel = null,
    lid = null,
    side = null,
    port = null,
    spun = 0,
    opened = 0,
    puffs = 0,
    smoke = 0,
    jolt = 0,
    white = null;

  // ---- 靜態 ----
  // 局部座標：x 往右，z 是負的 r，和 worldPoint(3, x, r) 同一個方向。
  function walls(b) {
    const rand = random(1183);
    for (const c of crags) {
      const n = Math.round(6 + c.size * c.size * 0.55);
      for (let k = 0; k < n; k++) {
        const a = k * 2.399 + c.turn,
          d = sqrt((k + 0.3) / n) * c.size * 0.82,
          x = c.x + sin(a) * d,
          r = c.r + cos(a) * d,
          w = 0.52 + 0.4 * rand() + c.size * 0.035,
          h = c.tall * (1.05 - 0.62 * (d / c.size) ** 1.6) * (0.66 + 0.42 * rand()),
          y = high(x, r);
        const tint = rand() < 0.16 ? 0x7d6862 : 0x5b4a4c,
          at = [x, y + h / 2 - 0.8, -r, w, h + 1.6, w, c.turn + 0.2 * rand(), 0.05 * sin(c.turn), 0.06 * cos(c.turn)];
        b.add(column, basalt, tint, ...at);
        // 只補圓盤沒蓋到的外圈。
        if (d + w > c.size * 0.86) occupy(3, column, y, ...at);
      }
      // 崩落的短柱橫在腳邊。
      for (let k = 0; k < 3; k++) {
        const a = rand() * tau,
          d = c.size * (0.8 + 0.25 * rand()),
          x = c.x + sin(a) * d,
          r = c.r + cos(a) * d,
          w = 0.24 + 0.3 * rand();
        const at = [x, high(x, r) + w * 0.5, -r, w, 0.7 + 1.5 * rand(), w, rand() * 6, 1.5 + 0.2 * rand(), rand()];
        b.add(column, basalt, 0x4d4043, ...at);
        occupy(3, column, high(x, r), ...at);
      }
    }
  }
  // 倒了一半的耐火磚墩，一塊一塊砌，上緣崩得高高低低。
  function pier(b, c, k) {
    const rand = random(77 + k * 13),
      y = min(high(c.x - 2, c.r), high(c.x + 2, c.r), high(c.x, c.r)) - 0.15,
      tilt = (rand() - 0.5) * 0.05,
      long = 0.62,
      tall = 0.265,
      rows = 13;
    for (let j = 0; j < rows; j++) {
      const off = (j % 2) * long * 0.5;
      for (let i = -5; i <= 5; i++) {
        const u = i * long + off;
        if (abs(u) > c.half + 0.1) continue;
        // 缺口的輪廓。
        const top = 3.15 - 0.5 * (abs(u) / c.half) ** 3 - 0.55 * abs(sin(u * 1.7 + k * 2)) - 0.35 * rand();
        if (j * tall > top) continue;
        for (const s of [-1, 1]) b.b(matte, rand() < 0.14 ? 0x4c3a34 : bricks[(rand() * 6) | 0], c.x + u, y + (j + 0.5) * tall, -c.r + s * 0.36, long - 0.025, tall - 0.022, 0.7 + 0.05 * rand(), (rand() - 0.5) * 0.03, tilt, 0);
      }
    }
    for (const u of [-c.half * 0.55, c.half * 0.55]) {
      for (const s of [-1, 1]) b.b(metal, rust, c.x + u, y + 1.2, -c.r + s * 0.76, 0.14, 2.5, 0.05, 0, tilt);
      b.b(metal, rust, c.x + u, y + 0.62, -c.r, 0.17, 0.09, 1.6);
    }
    for (let n = 0; n < 16; n++) {
      const u = (rand() - 0.5) * 7.4,
        v = (rand() < 0.5 ? -1 : 1) * (0.95 + rand() * 1.3),
        x = c.x + u;
      b.b(matte, bricks[(rand() * 6) | 0], x, high(x, c.r - v) + 0.1, -c.r + v, 0.58, 0.24, 0.3, rand() * 6, rand() * 0.5 - 0.25, rand() * 0.5 - 0.25);
    }
  }
  const seat = (p, up = 0) => {
    const [x, r] = local(3, p);
    return [x, heightAt(p) + up, -r];
  };
  function plumbing(b) {
    const PIPE = 0.34;
    mains.forEach((m, k) => {
      const p = seat(m, 0.95);
      if (k) {
        const q = seat(mains[k - 1], 0.95);
        rod(b, metal, k % 5 ? aged : copper, q, p, PIPE);
      }
      // 法蘭、支架和螺栓。
      const next = seat(mains[min(k + 1, mains.length - 1)], 0.95),
        before = seat(mains[max(k - 1, 0)], 0.95),
        way = new T.Vector3(...next).sub(new T.Vector3(...before)).normalize().multiplyScalar(0.07);
      rod(b, metal, rust, [p[0] - way.x, p[1] - way.y, p[2] - way.z], [p[0] + way.x, p[1] + way.y, p[2] + way.z], PIPE * 1.42);
      for (const s of [-1, 1]) b.beam(metal, iron, [p[0] + s * 0.42, p[1] - 1.15, p[2]], [p[0] + s * 0.24, p[1] - 0.2, p[2]], 0.1);
      b.b(metal, iron, p[0], p[1] - 0.36, p[2], 0.8, 0.08, 0.16);
    });
    for (const n of nozzles) {
      const p = seat(n, 0.72),
        q = seat(lane(n.r, 8.9), 0.95);
      rod(b, metal, aged, q, [p[0] + 0.3, p[1] + 0.1, p[2]], 0.15);
      rod(b, metal, copper, [p[0] + 0.35, p[1] + 0.1, p[2]], [p[0] - 0.12, p[1] - 0.02, p[2]], 0.21);
    }
    // 從峽道口接到窯邊。
    const last = seat(mains.at(-1), 0.95),
      mouth = [oven.x + oven.wide / 2 - 1, high(oven.x + 8, oven.r) + 2.1, -oven.r];
    const bend = [last[0], mouth[1], mouth[2] + 6];
    rod(b, metal, copper, last, bend, 0.34);
    rod(b, metal, copper, bend, mouth, 0.34);
    b.add(ball, metal, copper, ...bend, 0.42, 0.42, 0.42);
  }
  // 埋了一半的運料石板，順著峽道通到窯口。
  function paving(b) {
    const rand = random(541);
    for (let r = 1088; r < 1500; r += 1.05) {
      const k = clamp((r - 1452) / 30),
        x = vale(min(r, 1460)) * (1 - k) + oven.x * k + (rand() - 0.5) * 3.1;
      if (rand() < 0.3 || bed(3, x, r) > 0.04 || covers.some((c) => abs(c.r - r) < 1.6 && abs(c.x - x) < c.half + 0.6)) continue;
      const w = 0.5 + 0.55 * rand();
      b.b(matte, [0x5d5550, 0x6e625a, 0x4c4643][(rand() * 3) | 0], x, high(x, r) - 0.015, -r, w * 1.3, 0.13, w, rand() * 0.6 - 0.3, (rand() - 0.5) * 0.07, (rand() - 0.5) * 0.07);
    }
  }
  function kiln(b) {
    const rand = random(29),
      { x, r, wide, deep, tall } = oven,
      y = min(high(x - 7, r - 5), high(x + 7, r - 5), high(x, r)) - 0.3,
      front = -r + deep / 2;
    b.b(stone, 0x9a7a66, x, y + 0.6, -r, wide + 0.6, 1.7, deep + 0.4);
    b.b(stone, 0x7f6455, x, y + 1.5, -r, wide + 1, 0.22, deep + 0.8);
    // 窯身一圈一圈往上收，像倒扣的缽。
    const rows = 13;
    for (let k = 0; k < rows; k++) {
      const t = k / rows,
        f = sqrt(1 - (t * 0.93) ** 2.3),
        h = (tall - 1.4) / rows;
      b.add(round, stone, [0xa86a4c, 0x9b5d42, 0xb37a5a][k % 3], x, y + 1.6 + (k + 0.5) * h, -r, (wide / 2) * f, h + 0.02, (deep / 2) * f);
      if (k % 4 === 1) b.add(ring, metal, rust, x, y + 1.6 + (k + 1) * h, -r, (wide / 2) * f * 1.012, (deep / 2) * f * 1.02, 2.2, 0, pi / 2);
    }
    for (let k = 0; k < 9; k++) b.add(round, stone, k % 2 ? 0x8a4f3a : 0x9f644a, x, y + tall + k * 0.72 - 0.3, -r, 1.55 - k * 0.055, 0.74, 1.55 - k * 0.055);
    b.add(round, stone, 0x7a4735, x, y + tall + 6.1, -r, 1.42, 0.42, 1.42);
    // 扶壁。
    for (const s of [-1, 1])
      for (const v of [-0.32, 0.36]) {
        const bx = x + s * wide * 0.47;
        b.b(stone, 0x8f5a43, bx, y + 2, -r + v * deep, 1.5, 4, 1.3);
        b.b(stone, 0x9d674e, bx - s * 0.35, y + 4.3, -r + v * deep, 0.9, 1.1, 1.1, 0, 0, s * 0.5);
      }
    // 火口：往前突的拱門。
    for (const s of [-1, 1]) b.b(stone, 0x95604a, x + s * 2.25, y + 1.9, front + 0.2, 1, 3.4, 2);
    for (let k = 0; k <= 12; k++) {
      const a = (k / 12) * pi;
      for (const d of [0, 1]) b.b(matte, bricks[(rand() * 6) | 0], x + cos(a) * 1.98, y + 3.1 + sin(a) * 1.7, front + 0.75 - d * 1.05, 0.52, 0.72, 1, 0, 0, a - pi / 2 + pi / 2);
    }
    b.b(stone, 0x8a563f, x, y + 5.35, front, 5.6, 0.62, 1.7);
    b.b(matte, 0x140b08, x, y + 2.6, front - 0.55, 3.7, 4.2, 0.3);
    b.b(metal, iron, x, y + 1.72, front + 0.4, 3.5, 0.12, 1.5);
    for (let k = -4; k <= 4; k++) b.b(metal, iron, x + k * 0.4, y + 2.05, front + 0.9, 0.07, 0.7, 0.07);
    // 柴堆和匣缽。
    for (let k = 0; k < 26; k++) {
      const s = k % 2 ? 1 : -1,
        row = (k / 6) | 0;
      b.add(post, matte, [0x6b4a33, 0x584031, 0x7a5a40][k % 3], x + s * (5.4 + (k % 6) * 0.24), y + 0.55 + row * 0.24, front + 1.8 + 0.1 * rand(), 0.12, 1.3, 0.12, 0, pi / 2);
    }
    for (let k = 0; k < 9; k++) b.add(round, matte, [0xb98d6b, 0xa87a5b][k % 2], x - 9.6 + (k % 3) * 0.78, y + 0.55 + ((k / 3) | 0) * 0.44, front + 0.5 + 0.2 * (k % 2), 0.36, 0.42, 0.36);
    // 柴堆和匣缽擋路。
    for (const s of [-1, 1]) occupy(3, box, y, x + s * 6, y + 0.9, front + 1.85, 1.45, 1.8, 1.4);
    occupy(3, box, y, x - 8.82, y + 0.9, front + 0.6, 2.3, 1.8, 0.95);
    return { x, y, front };
  }
  function valveBody(b) {
    const [x, y, z] = seat(valve);
    b.b(stone, 0x7d6d62, x, y + 0.06, z, 2.1, 0.3, 1.7);
    rod(b, metal, copper, [x, y, z - 0.25], [x, y + 1.62, z - 0.25], 0.3);
    for (const h of [0.34, 0.78, 1.66]) rod(b, metal, aged, [x, y + h - 0.05, z - 0.25], [x, y + h + 0.05, z - 0.25], 0.42);
    b.add(ball, metal, copper, x, y + 1.24, z - 0.22, 0.52, 0.5, 0.5);
    rod(b, metal, aged, [x, y + 1.24, z - 0.2], [x, y + 1.24, z + 0.34], 0.13);
    // 往窯裡去的彎管。
    rod(b, metal, copper, [x, y + 1.62, z - 0.25], [x, y + 2.05, z - 0.7], 0.27);
    rod(b, metal, copper, [x, y + 2.05, z - 0.7], [x, y + 2.05, z - 2.6], 0.27);
    for (const s of [-1, 1]) b.beam(metal, iron, [x + s * 0.72, y, z - 0.25], [x + s * 0.3, y + 1.1, z - 0.25], 0.1);
  }
  function jars(b) {
    rests.forEach((o, k) => {
      const [x, y, z] = seat(o);
      b.b(stone, 0x81766c, x, y + 0.02, z, 1.9, 0.18, 1.7, 0.3 + k);
      b.add(jar, k ? glaze : clay, 0xffffff, x, y + 0.08, z, 1, 1, 1, k);
      b.add(round, water, 0xffffff, x, y + 1.02, z, 0.4, 0.02, 0.4);
      b.add(jar, clay, 0xffffff, x + 0.9, y + 0.06, z + 0.35, 0.42, 0.42, 0.42, 1);
      b.beam(matte, 0x7a5a3a, [x + 0.12, y + 0.86, z + 0.1], [x + 0.5, y + 1.5, z + 0.34], 0.045);
      for (const s of [-1, 1]) b.add(post, matte, 0x5b4432, x + s * 1.02, y + 1.15, z - 0.75, 0.07, 2.3, 0.07);
      b.b(matte, 0x6c6158, x, y + 2.36, z - 0.35, 2.5, 0.07, 1.9, 0, 0.2);
    });
  }

  // ---- 會動的 ----
  const lathe = (list, seg = 22) => new T.LatheGeometry(list.map(([a, c]) => new T.Vector2(a, c)), seg);
  const part = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  function moving(mouth) {
    const a = -3 * step,
      brass = new T.MeshStandardMaterial({ color: 0xc4873f, roughness: 0.32, metalness: 0.8 }),
      steel = new T.MeshStandardMaterial({ color: 0x67564b, roughness: 0.5, metalness: 0.7 }),
      base = (p, up = 0) => {
        const g = new T.Group();
        g.position.set(p.x, heightAt(p) + up, p.z);
        g.rotation.y = a;
        stage.add(g);
        return g;
      };
    // 手輪朝著城的方向。
    const v = base(valve);
    wheel = new T.Group();
    wheel.position.set(0, 1.24, 0.4);
    part(wheel, new T.TorusGeometry(0.6, 0.045, 10, 40), brass);
    for (let k = 0; k < 5; k++) part(wheel, new T.CylinderGeometry(0.028, 0.034, 0.58, 8).translate(0, 0.29, 0), brass).rotation.z = (k * tau) / 5;
    part(wheel, new T.CylinderGeometry(0.11, 0.13, 0.14, 16).rotateX(pi / 2), brass);
    v.add(wheel);
    // 閥蓋打開以後，內側是燒黑的刻字。
    lid = new T.Group();
    lid.position.set(-0.66, 1.72, 0.12);
    const face = part(lid, new T.CylinderGeometry(0.34, 0.34, 0.06, 30).rotateX(pi / 2), brass, 0.34, 0, 0),
      sheet = document.createElement('canvas');
    face.name = 'cover';
    sheet.width = sheet.height = 256;
    const c = sheet.getContext('2d');
    c.fillStyle = '#2b1c14';
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#c9a27c';
    c.lineWidth = 2;
    const rand = random(8);
    for (let k = 0; k < 9; k++) {
      let x = 44 + 18 * abs(k - 4);
      const y = 52 + k * 19;
      while (x < 212 - 18 * abs(k - 4)) {
        const w = 5 + rand() * 7;
        c.beginPath();
        for (let n = 0; n < 3; n++) (c.moveTo(x + rand() * w, y - 6 + rand() * 12), c.lineTo(x + rand() * w, y - 6 + rand() * 12));
        c.stroke();
        x += w + 4;
      }
    }
    const inside = new T.CanvasTexture(sheet);
    inside.colorSpace = T.SRGBColorSpace;
    part(lid, new T.CircleGeometry(0.31, 30).rotateY(pi), new T.MeshStandardMaterial({ map: inside, roughness: 0.8, side: T.DoubleSide }), 0.34, 0, -0.034);
    v.add(lid);
    // 分流管：一截彎出來的粗管，中段有個鎖死的小閥，砍的就是這裡。
    const s = base(pipe),
      stub = (h) => lathe([[0.2, 0], [0.2, h], [0.27, h], [0.27, h + 0.07], [0, h + 0.07]]);
    part(s, stub(0.55), steel);
    side = new T.Group();
    side.position.y = 0.62;
    part(side, new T.CylinderGeometry(0.17, 0.17, 0.95, 18), new T.MeshStandardMaterial({ color: 0xb46f3c, roughness: 0.4, metalness: 0.75, emissive: 0x000000 }), 0, 0.45, 0);
    part(side, new T.SphereGeometry(0.3, 18, 12), steel, 0, 0.5, 0);
    part(side, new T.TorusGeometry(0.2, 0.03, 8, 24), brass, 0, 0.5, 0.36);
    part(side, new T.CylinderGeometry(0.03, 0.03, 0.3, 8).rotateX(pi / 2), brass, 0, 0.5, 0.3);
    const elbow = part(side, new T.TorusGeometry(0.42, 0.17, 12, 16, pi / 2).rotateZ(pi / 2 - pi / 2), steel, -0.42 + 0.42, 0.93, 0);
    elbow.rotation.y = 0;
    elbow.position.set(-0.42, 0.93, 0);
    s.add(side);
    s.rotation.y = a + pi;
    // 備用洩壓口：歪頭的短管，旁邊一只壓力錶。
    const p = base(relief);
    part(p, stub(0.7), steel);
    port = new T.Group();
    port.position.y = 0.78;
    part(port, new T.CylinderGeometry(0.2, 0.2, 0.36, 18), brass, 0, 0.16, 0);
    part(port, new T.TorusGeometry(0.3, 0.2, 12, 16, pi / 2), brass, -0.3, 0.34, 0);
    part(port, new T.CylinderGeometry(0.34, 0.22, 0.3, 20, 1, true).rotateZ(pi / 2), new T.MeshStandardMaterial({ color: 0xc4873f, roughness: 0.35, metalness: 0.8, side: T.DoubleSide }), -0.45, 0.64, 0);
    part(port, new T.CylinderGeometry(0.16, 0.16, 0.06, 20).rotateX(pi / 2), new T.MeshStandardMaterial({ color: 0xefe6d2, roughness: 0.5 }), 0.32, 0.3, 0.1);
    p.add(port);
    // 窯口的火。
    const sheetOf = new T.PlaneGeometry(1, 1.35).translate(0, 0.62, 0),
      fire = base(worldPoint(3, mouth.x, -mouth.front));
    fire.position.y = mouth.y + 1.75;
    for (let k = 0; k < 5; k++) {
      const f = part(fire, sheetOf, new T.ShaderMaterial({ ...flame, uniforms: { clockAt: clock, turn: { value: k * 4.3 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, side: T.DoubleSide }), (k - 2) * 0.68, 0, -0.1 - 0.12 * (k % 2));
      f.scale.setScalar(1.9 + 0.7 * (k % 2) - 0.25 * abs(k - 2));
      f.renderOrder = 3 + k;
    }
    for (const o of caches) {
      const m = coffer();
      m.at.position.set(o.x, heightAt(o) - 0.02, o.z);
      m.at.rotation.y = homeward + (o.id === 'kiln1' ? 0.9 : -1.2);
      stage.add(m.at);
      boxes.set(o.id, { ...m, o, open: false, k: 0 });
    }
  }
  // 花海裡的那一只單獨搭，不跟峽道一起載入。
  function hideaway() {
    const m = coffer(),
      g = new T.Group();
    m.at.position.set(stash.x, heightAt(stash) - 0.02, stash.z);
    m.at.rotation.y = 2.1;
    g.add(m.at);
    boxes.set(stash.id, { ...m, o: stash, open: false, k: 0 });
    ground.add([{ x: stash.x, z: stash.z, r: 0.5, top: heightAt(stash) + 0.8, base: 0, reach: 0.5 }]);
    scene.add(onStage(g));
    g.visible = false;
    white = { g, ready: false };
    recall(past);
    admit(g, () => (white.ready = true));
  }
  function recall(o) {
    past = o;
    for (const id of past.chests ?? []) if (boxes.has(id)) (boxes.get(id).open = true), (boxes.get(id).k = 1);
    if (past.valve) spun = opened = 1;
  }
  function build() {
    state = 'coming';
    const g = group(root, -3 * step),
      b = new Batch();
    walls(b);
    covers.forEach((c, k) => pier(b, c, k));
    plumbing(b);
    paving(b);
    const mouth = kiln(b);
    valveBody(b);
    jars(b);
    b.finish(g);
    moving(mouth);
    onStage(stage);
    recall(past);
    ground.add(kilnSolids().map((o) => ({ ...o, top: o.top ? heightAt(o) + o.top : 0 })));
    root.visible = stage.visible = false;
    root.updateMatrixWorld(true);
    admit(root, () => admit(stage, () => (state = 'here')));
  }

  const shown = { away: true };
  const wind = [-sin(3 * step), cos(3 * step)];
  // 一團往城裡捲的蒸汽。遇到磚墩就貼著兩側過去，墩後留出一塊乾淨的地方。
  function gust(eye, dense) {
    const [ex, er] = local(3, eye),
      r = clamp(er + 4 + Math.random() * 30, canyon.from, canyon.to),
      side = (Math.random() - 0.5) * 2 * 13;
    let x = clamp(vale(r) + side, ex - 17, ex + 17),
      up = Math.random() ** 1.5 * 4.2;
    for (const c of covers) if (c.r < r + 1 && c.r > er - 6 && abs(x - c.x) < c.half + 1.6 && up < 3.4) (x = c.x + Math.sign(x - c.x || 1) * (c.half + 1.8 + Math.random()), (up *= 0.8));
    const p = worldPoint(3, x, r),
      v = 13 + 7 * Math.random();
    embers.puff(p.x, heightAt(p) + 0.5 + up, p.z, 3.2 + 2.6 * Math.random(), 1.3 + 0.7 * Math.random(), { vx: wind[0] * v, vz: wind[1] * v, vy: 0.4, grow: 1.35, tone: Math.random() < 0.3 ? 0.3 * dense : 0 });
  }
  function jet(n, power) {
    const p = worldPoint(3, ...((q) => [q[0] - 0.2, q[1]])(local(3, n))),
      out = [-cos(3 * step), -sin(3 * step)],
      v = 2.5 + 6 * power;
    embers.puff(p.x, heightAt(p) + 0.72, p.z, 0.5 + 0.9 * power, 0.5 + 0.5 * power, { vx: out[0] * v + (Math.random() - 0.5), vz: out[1] * v + (Math.random() - 0.5), vy: 0.6 + Math.random(), grow: 2.2 });
  }
  return {
    recall,
    get here() {
      return state === 'here';
    },
    open(id) {
      const b = boxes.get(id);
      if (!b || b.open) return;
      b.open = true;
      shards.chips(b.at.position.clone().add({ x: 0, y: 0.6, z: 0 }), Y, 26, [[2.4, 1.7, 0.6], [2.6, 2.2, 1.3]], 1.8);
    },
    // 關閥時手輪跟著轉。k 是零到一。
    turn: (k) => (spun = max(spun, k)),
    has: (id) => id === 'pipe' || id === 'relief',
    heart(id) {
      const p = id === 'pipe' ? pipe : relief;
      return new T.Vector3(p.x, heightAt(p) + 1.1, p.z);
    },
    top: (id, out) => (state === 'here' ? out.copy(new T.Vector3((id === 'pipe' ? pipe : relief).x, heightAt(id === 'pipe' ? pipe : relief) + 2.1, (id === 'pipe' ? pipe : relief).z)) : null),
    struck(id, from) {
      const p = this.heart(id),
        way = new T.Vector3(from.x - p.x, 0.4, from.z - p.z).normalize();
      if (id === 'pipe') jolt = 1;
      shards.chips(p.addScaledVector(way, 0.35), way, 14, [[2.8, 1.9, 0.8], [2.4, 1.1, 0.3], [1.2, 1, 0.8]], 3.2);
    },
    sever(id) {
      const p = this.heart(id);
      shards.chips(p, Y, 50, [[2.8, 1.9, 0.8], [0.9, 0.55, 0.35], [0.5, 0.45, 0.4]], 3.6);
      for (let k = 0; k < 26; k++) embers.puff(p.x, p.y, p.z, 1 + Math.random(), 0.9 + Math.random(), { delay: k * 0.03, vx: (Math.random() - 0.5) * 4, vy: 3 + 4 * Math.random(), vz: (Math.random() - 0.5) * 4, grow: 1.9 });
    },
    // 洩壓口噴出一大口冷氣。
    gush({ x, z }) {
      const y = heightAt({ x, z }) + 1.3,
        to = atan2(court.x - x, court.z - z);
      for (let k = 0; k < 60; k++) {
        const a = to + (Math.random() - 0.5) * 0.7,
          v = 9 + 8 * Math.random();
        embers.puff(x, y, z, 1.3 + Math.random(), 0.8 + 0.6 * Math.random(), { delay: 0.4 * Math.random(), vx: sin(a) * v, vz: cos(a) * v, vy: Math.random(), grow: 1.8 });
      }
    },
    // 每幀呼叫。now 是 duel.kiln，傳回畫面有沒有在動。
    update(dt, eye, now, foes) {
      const close = hypot(stash.x - eye.x, stash.z - eye.z);
      if (!white && close < 200) hideaway();
      if (white) white.g.visible = white.ready && close < 150;
      const [ex, er] = local(3, eye),
        d = hypot(max(0, abs(ex - 6) - 26), max(0, canyon.from - er, er - oven.r));
      let astir = false;
      for (const b of boxes.values()) {
        b.k = min(1, b.k + (b.open ? dt * 2.2 : 0));
        b.lid.rotation.x = -1.75 * (1 - (1 - b.k) ** 3);
      }
      if (state === 'away') {
        if (d < 210) build();
        return false;
      }
      if (state !== 'here') return false;
      const show = d < 280;
      if (root.visible !== show) {
        root.visible = stage.visible = show;
        scenery.revision++;
      }
      if (!show) return false;
      clock.value = (clock.value + dt) % 1000;
      opened += ((now.shut ? 1 : 0) - opened) * (1 - Math.exp(-2.4 * dt));
      if (now.shut) spun = 1;
      wheel.rotation.z = -spun * 9.4;
      lid.rotation.y = -2.5 * smooth(opened);
      jolt = max(0, jolt - dt * 5);
      const cut = foes.find((q) => q.id === 'pipe')?.state === 'dead',
        vented = foes.find((q) => q.id === 'relief')?.state === 'dead';
      side.visible = !cut;
      side.rotation.z = 0.06 * jolt * sin(jolt * 30);
      port.rotation.z += ((vented ? 0.5 : 0) - port.rotation.z) * (1 - Math.exp(-8 * dt));
      if (d < 70) {
        astir = true;
        // 煙囪的煙，關閥以後變淡。
        if ((smoke -= dt) < 0) {
          smoke = now.shut ? 0.5 : 0.2;
          const p = worldPoint(3, oven.x, oven.r);
          embers.puff(p.x, heightAt(p) + oven.tall + 6.6, p.z, 3.4, 4.6, { vx: 1.4, vy: 2.6, vz: 0.6, grow: 2.2, tone: now.shut ? 0.1 : 0.8 });
        }
        if (cut && !now.shut && Math.random() < dt * 9) {
          const p = this.heart('pipe');
          embers.puff(p.x, p.y - 0.3, p.z, 0.8, 0.9, { vy: 3 + Math.random(), vx: Math.random() - 0.5, vz: Math.random() - 0.5, grow: 1.8 });
        }
        if (!now.shut) {
          const power = now.phase === 'blow' ? 1 : now.phase === 'warn' ? 0.25 + 0.5 * (1 - now.left / 2.4) : 0.04,
            near = nozzles.filter((n) => abs(n.r - er) < 46);
          puffs += dt * near.length * (now.phase === 'calm' ? 1.1 : 6 + 16 * power);
          while (puffs > 1) (puffs--, near.length && jet(near[(Math.random() * near.length) | 0], power));
          if (now.phase === 'blow' && inCanyon(eye, 30)) for (let k = Math.round(dt * (now.eased ? 100 : 150)); k--; ) gust(eye, now.eased ? 0.3 : 1);
        }
      }
      return astir;
    },
    hide() {
      root.visible = stage.visible = false;
      if (white) white.g.visible = false;
      scenery.revision++;
    },
    show: () => (shown.away = true),
    dispose() {
      stage.traverse((o) => o.isMesh && (o.geometry.dispose(), o.material.dispose()));
      for (const o of [root, stage, white?.g]) o?.removeFromParent();
    },
  };
}
