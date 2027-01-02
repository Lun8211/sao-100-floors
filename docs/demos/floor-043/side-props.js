// 支線留在世界裡的東西：蜜餅攤的分段棚桿、礦軌旁的紅旗、台地邊的安全線，和淺粉花海的驛亭。只在步行走近時搭起來。
import { T, Batch, ball, group, iron, matte, metal, post, ring, round, wood } from './kit.js';
import { brass, bronze } from './artisan.js';
import { scenery } from './cull.js';
import { lantern } from './joinery.js';
import { drape } from './patina.js';
import { court } from './rail-plan.js';
import { step } from './layout.js';
import { placeOf } from './plot-plan.js';
import { lane, relay, spikes } from './side-plan.js';
import { lifeList } from './life-props.js';
import { stallList } from './stall-props.js';

const { sin, cos, hypot, atan2, PI } = Math;
const NEAR = 150,
  SEEN = 170;
const cloth = (color, more = {}) => new T.MeshStandardMaterial({ color, roughness: 0.92, side: T.DoubleSide, ...more });

// 一面三角紅旗。lean 是杆子歪多少，免得每一面都一樣。
function flag(b, root, red, x, y, z, high, yaw, lean = 0) {
  const top = [x + sin(yaw) * lean, y + high, z + cos(yaw) * lean];
  b.beam(wood, 0x8a6238, [x, y - 0.12, z], top, 0.028);
  b.add(ball, metal, brass, ...top, 0.03, 0.03, 0.03);
  const w = high * 0.42,
    h = high * 0.27,
    g = new T.BufferGeometry(),
    points = [];
  // 五段往外收尖，帶一點風吹的波。
  for (let k = 0; k <= 5; k++) {
    const u = k / 5,
      wave = 0.05 * sin(u * 5.2) * high;
    for (const s of [1, -1]) points.push(u * w, (s * h * (1 - u)) / 2 - u * 0.05 * high, wave);
  }
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(Array.from({ length: 5 }, (_, k) => [2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2]).flat());
  g.computeVertexNormals();
  const m = new T.Mesh(g, red);
  m.position.set(top[0], top[1] - h * 0.62, top[2]);
  m.rotation.y = yaw;
  m.castShadow = m.receiveShadow = true;
  root.add(m);
}
// 棚布前緣的新棚桿。靠街的一半捲上去，靠牆的一半還垂著靛藍布，中間是黃銅卡榫。
function awning(scene) {
  const root = group(scene, -step, 0, 0, 0),
    // 和 market.js 的 stalls() 同一個擺法。
    stage = group(group(group(root, 0, -0.964, 0, 0), 0.42, -2, 0, -121.35), 0, 2, 0, 121.35),
    b = new Batch(),
    edge = drape(-1, -121.35),
    at = (u, drop = 0) => {
      const [x, y, z] = edge(u, 0.93);
      return [x, y - 0.075 - drop, z + 0.05];
    };
  for (let k = 0; k < 12; k++) b.beam(wood, k < 6 ? 0x9a6a3a : 0x86592f, at(k / 12), at((k + 1) / 12), 0.055);
  // 捲起來的布一圈壓一圈，條紋跟著原來的棚布。
  for (let k = 0; k < 12; k++) b.beam(matte, k % 2 ? 0xe0a246 : 0xffefc9, at(0.02 + k * 0.038), at(0.02 + (k + 1) * 0.038), 0.15 + 0.012 * (k % 3));
  for (const u of [0.02, 0.478]) b.beam(bronze, brass, at(u), at(u + 0.012), 0.19);
  // 卡榫和搖柄。
  b.beam(bronze, brass, at(0.488), at(0.522), 0.13);
  b.add(ball, metal, brass, ...at(0.505, 0.09), 0.036, 0.05, 0.036);
  const [x, y, z] = at(0);
  b.beam(metal, iron, [x, y, z], [x + 0.03, y - 0.34, z + 0.03], 0.024);
  b.beam(wood, 0x5f3f22, [x + 0.03, y - 0.34, z + 0.03], [x + 0.17, y - 0.34, z + 0.03], 0.034);
  b.finish(stage, true);
  // 還垂著的靛藍布。
  const n = 24,
    points = [],
    index = [];
  for (let i = 0; i <= n; i++) {
    const [px, py, pz] = at(0.53 + (0.45 * i) / n),
      fold = 0.03 * cos(i * 1.7);
    points.push(px, py, pz, px, py - 0.5 + 0.02 * cos(i * 0.9), pz + 0.04 + fold);
    if (i < n) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new T.Mesh(g, cloth(0x2c4a7c));
  m.castShadow = m.receiveShadow = true;
  stage.add(m);
  return root;
}
// 驛亭：四根柱子、雙坡木瓦頂、一條長凳，簷下一盞燈。貨送到了燈才亮。
function shelter(scene, y) {
  const root = group(scene, atan2(-relay.x, -relay.z), relay.x, y, relay.z),
    b = new Batch(),
    oak = 0x96683c,
    dark = 0x6a4626;
  for (const x of [-1.5, 1.5]) for (const z of [-1, 1]) {
    b.b(wood, dark, x, 1.15, z, 0.15, 2.5, 0.15);
    b.b(metal, iron, x, 0.1, z, 0.19, 0.22, 0.19);
    b.beam(wood, oak, [x, 1.85, z], [x * 0.68, 2.36, z], 0.08);
  }
  for (const z of [-1, 1]) b.b(wood, oak, 0, 2.42, z, 3.5, 0.14, 0.14);
  for (const x of [-1.5, 0, 1.5]) b.b(wood, dark, x, 2.5, 0, 0.12, 0.12, 2.5);
  // 屋頂一片片疊上去。
  for (const s of [-1, 1])
    for (let row = 0; row < 5; row++)
      for (let k = 0; k < 9; k++) b.b(wood, [0x7d4b34, 0x8a5539, 0x72432f][(k + row * 2) % 3], -1.8 + k * 0.45, 2.62 + row * 0.13, s * (1.28 - row * 0.27), 0.44, 0.05, 0.36, 0, s * 0.44);
  b.b(wood, dark, 0, 3.24, 0, 4.2, 0.1, 0.16);
  // 靠裡的長凳、貨台和兩只收件箱。
  b.b(wood, oak, -0.75, 0.46, -0.72, 1.3, 0.07, 0.4);
  for (const x of [-1.25, -0.25]) b.b(wood, dark, x, 0.22, -0.72, 0.08, 0.44, 0.34);
  b.b(wood, oak, 0.8, 0.62, -0.6, 1.15, 0.08, 0.66);
  for (const x of [0.32, 1.28]) b.b(wood, dark, x, 0.3, -0.6, 0.09, 0.6, 0.56);
  b.b(wood, 0xa8794a, 0.56, 0.84, -0.6, 0.42, 0.34, 0.4);
  b.b(wood, 0x8b5f36, 1.06, 0.8, -0.62, 0.36, 0.27, 0.36, 0.2);
  for (const z of [-0.72, -0.48]) b.b(metal, iron, 0.56, 0.85, z, 0.44, 0.36, 0.025);
  // 掛牌，漆著一只車輪。
  b.b(wood, 0xc09a63, 1.5, 1.62, 1.1, 0.5, 0.42, 0.04);
  b.add(ring, matte, 0x7a3b26, 1.5, 1.62, 1.125, 0.13, 0.13, 0.5);
  for (let k = 0; k < 4; k++) b.b(matte, 0x7a3b26, 1.5, 1.62, 1.126, 0.25, 0.018, 0.01, 0, 0, (k * PI) / 4);
  // 燈。
  b.b(metal, iron, 0, 2.2, 1.02, 0.018, 0.34, 0.018);
  for (const dy of [0.17, -0.17]) b.add(round, metal, iron, 0, 1.88 + dy, 1.02, 0.13, 0.05, 0.13);
  for (let k = 0; k < 4; k++) b.b(metal, iron, 0.108 * cos((k * PI) / 2), 1.88, 1.02 + 0.108 * sin((k * PI) / 2), 0.012, 0.32, 0.012);
  b.finish(root, true);
  const dull = new Batch(),
    glow = new Batch(),
    off = group(root, 0, 0, 0, 0),
    on = group(root, 0, 0, 0, 0);
  dull.add(post, matte, 0x8f8468, 0, 1.88, 1.02, 0.095, 0.27, 0.095);
  glow.add(round, lantern, 0xffd9a0, 0, 1.88, 1.02, 0.095, 0.27, 0.095);
  dull.finish(off, false);
  glow.finish(on, false);
  return { root, light: (lit) => ((off.visible = !lit), (on.visible = lit)) };
}
// 驛亭擋路的部分：四根柱子和靠裡的長凳、貨台。
export function relaySolids() {
  const a = atan2(-relay.x, -relay.z),
    block = (x, z, hw, hd, top, base = 0) => ({ x: relay.x + x * cos(a) + z * sin(a), z: relay.z - x * sin(a) + z * cos(a), c: cos(a), s: sin(a), hw, hd, top, base, reach: hypot(hw, hd) });
  return [...[-1.5, 1.5].flatMap((x) => [-1, 1].map((z) => block(x, z, 0.1, 0.1, 2.5))), block(-0.75, -0.72, 0.65, 0.2, 0.5), block(0.8, -0.6, 0.58, 0.33, 1), block(0, 0, 2.1, 1.4, 3.3, 2.5)];
}

// 銀梭旅團的渡船，從中間齊齊斷開，前後兩截擱在花海裡。船頭還留著一枚銀漆的梭子。
function wreck(scene, ground, at) {
  const root = group(scene, 0, at.x, ground.heightAt(at) ?? 0, at.z),
    plank = [0x6d533a, 0x7a5e42, 0x64492f];
  root.rotation.y = 0.9;
  root.scale.setScalar(1.35);
  const half = (home, long, tip) => {
    const b = new Batch(),
      // 船身每一站的半寬：往船頭收尖，斷口那一站是平的。
      wide = (u) => 0.72 * (tip ? Math.sqrt(1 - u * u * 0.96) : 1 - 0.28 * u);
    for (const s of [1, -1])
      for (let row = 0; row < 4; row++)
        for (let k = 0; k < 6; k++) {
          const [u, w] = [k / 6, (k + 1) / 6],
            lean = 0.62 + row * 0.13,
            y = 0.1 + row * 0.155;
          b.beam(wood, plank[(k + row) % 3], [s * wide(u) * lean, y, u * long], [s * wide(w) * lean, y + (tip ? 0.05 * w * w : 0), w * long], 0.035, 0.15);
        }
    // 肋材和船底板。
    for (let k = 0; k < 5; k++) {
      const u = 0.06 + k * 0.2;
      b.b(wood, 0x54402c, 0, 0.07, u * long, 1.2 * wide(u), 0.05, 0.09);
      for (const s of [1, -1]) b.beam(wood, 0x54402c, [s * wide(u) * 0.55, 0.08, u * long], [s * wide(u) * 0.94, 0.66, u * long], 0.05, 0.07);
    }
    for (const x of [-0.2, 0, 0.2]) b.b(wood, 0x5e4933, x, 0.05, long * 0.42, 0.17, 0.04, long * 0.8);
    if (tip) for (const s of [1, -1]) b.b(metal, 0xcfd8df, s * wide(0.35) * 0.93, 0.48, 0.35 * long, 0.02, 0.09, 0.42, -s * 0.16);
    b.finish(home, true);
  };
  const bow = group(root, 0, 0.25, 0.04, 0.7),
    stern = group(root, 0, -0.75, 0, -0.75);
  bow.rotation.set(-0.16, 0.18, 0.2);
  stern.rotation.set(0.04, PI + 0.3, -0.24);
  half(bow, 2.1, true);
  half(stern, 1.7, false);
  // 斷成兩半的船身擋路。
  ground.add([bow, stern].map((o, k) => {
    const long = [2.1, 1.7][k],
      p = o.localToWorld(new T.Vector3(0, 0, long / 2)),
      a = 0.9 + o.rotation.y;
    return { x: p.x, z: p.z, c: cos(a), s: sin(a), hw: 0.62, hd: 0.62 * long, top: p.y + 1, base: 0, reach: 0.62 + 0.62 * long };
  }));
  // 散在旁邊的船板和一把斷槳。
  const b = new Batch();
  for (const [x, z, a, l] of [[1.5, 0.3, 0.7, 0.9], [-1.7, 0.5, 2.1, 0.7], [1.1, -1.4, 1.5, 0.55]]) b.b(wood, plank[1], x, 0.04, z, 0.15, 0.03, l, a, 0.05);
  b.beam(wood, 0x8b6a45, [1.3, 0.05, 1.5], [2.3, 0.12, 0.7], 0.045);
  b.finish(root, true);
  return root;
}

// side 是 side-run.js 的狀態。admit(root, appear) 先備妥著色器再現身。
export function createSideProps({ scene, ground, admit, side, daily }) {
  const red = cloth(0xc0281e),
    yard = [1, 121.35, -3.48],
    stall = { x: yard[1] * sin(yard[0] * step), z: -yard[1] * cos(yard[0] * step) };
  const list = [
    { id: 'awning', at: stall, on: () => side.state.rod, make: () => ({ root: awning(scene) }) },
    ...spikes.map((o, i) => ({
      id: o.id,
      at: o,
      on: () => side.state.flags.includes(o.id),
      make() {
        const root = group(scene, 0, o.x, ground.heightAt(o) ?? 0, o.z),
          b = new Batch();
        flag(b, root, red, 0, 0, 0, 1.5, i * 2.1 + 0.6, 0.1);
        b.finish(root, true);
        return { root };
      },
    })),
    {
      id: 'rim',
      at: court,
      on: () => side.lane,
      make() {
        const root = group(scene, 0, 0, 0, 0),
          b = new Batch(),
          r = court.radius - lane;
        for (let k = 0; k < 24; k++) {
          const a = ((k + 0.5) * PI) / 12,
            p = { x: court.x + r * sin(a), z: court.z + r * cos(a) };
          flag(b, root, red, p.x, ground.heightAt(p) ?? 0, p.z, 0.62, a + PI / 2, 0.03);
        }
        b.finish(root, false);
        return { root };
      },
    },
    { id: 'wreck', at: placeOf('wreck'), on: () => true, make: () => ({ root: wreck(scene, ground, placeOf('wreck')) }) },
    { id: 'relay', at: relay, on: () => true, make: () => shelter(scene, ground.heightAt(relay) ?? 0), tune: (o, on) => o.light(on), flag: () => side.delivered },
    ...stallList(scene, ground, daily.stall).map((o) => ({ ...o, tune: (made, n) => made.tune(n) })),
    ...lifeList(scene, ground, daily).map((o) => ({ ...o, tune: (made, on) => made.tune?.(on) })),
  ].map((o) => ({ ...o, state: 'away', made: null, lit: null }));
  return {
    // 傳回有沒有東西出現或消失。
    advance(eye) {
      let changed = false;
      for (const o of list) {
        const away = hypot(o.at.x - eye.x, o.at.z - eye.z),
          on = o.on();
        if (o.state === 'away' && away < (o.near ?? NEAR) && on) {
          o.state = 'coming';
          o.made = o.make();
          o.made.root.name = 'floor43_side_' + o.id;
          o.made.root.visible = false;
          o.made.root.updateMatrixWorld(true);
          admit(o.made.root, () => (o.state = 'here'));
        }
        if (o.state !== 'here') continue;
        const show = on && away < (o.near ? o.near + 14 : SEEN);
        if (o.flag && away < (o.near > 90 ? o.near : 90)) {
          const lit = o.flag();
          if (o.lit !== lit) (o.tune(o.made, lit), (o.lit = lit), (changed = true), scenery.revision++);
        }
        if (o.made.root.visible === show) continue;
        o.made.root.visible = show;
        scenery.revision++;
        changed = true;
      }
      return changed;
    },
    hide() {
      for (const o of list) if (o.made) o.made.root.visible = false;
      scenery.revision++;
    },
  };
}
