// 鳴鉚嶺的高架礦軌：碼頭、絞盤、軌道和支架、道岔燈、礦車、疊鋼巨閘和裡面的熔爐。
// 位置和規則在 rail-plan.js，這裡只負責畫面。軌道分成幾段，遠的那幾段不畫。
import { T, Batch, ball, box, canvas, iron, matte, metal, pi, post, random, ring, round, stone, tau, wood } from './kit.js';
import { coffer } from './coffer.js';
import { scenery } from './cull.js';
import { onStage } from './foes.js';
import { strata } from './frontier.js';
import { BRINK, CREST, DOCK, HOIST, LENGTH, bents, caches, crags, doorway, STOP, events, fallen, hoard, plate, post as dock, railAt, railSolids, rests, spotOf } from './rail-plan.js';
import { occupy, strut } from './footprint.js';

const { sin, cos, min, max, abs, hypot, exp } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
// 烏金、鎏金和白瓷，和庚鈞同一套配色。
const DARK = 0x2a2c33,
  SLATE = 0x434750,
  BRASS = 0xc08a3a,
  PORCELAIN = 0xe6e0d2,
  TIMBER = [0x6b5239, 0x5a4530, 0x7a6046],
  CHUNK = 118;
const Y = new T.Vector3(0, 1, 0),
  turn = new T.Quaternion(),
  angle = new T.Euler(0, 0, 0, 'YXZ');
function rod(b, mat, color, p, q, r) {
  const u = new T.Vector3(...p),
    v = new T.Vector3(...q);
  angle.setFromQuaternion(turn.setFromUnitVectors(Y, v.clone().sub(u).normalize()));
  b.add(post, mat, color, ...u.clone().lerp(v, 0.5).toArray(), r, u.distanceTo(v), r, angle.y, angle.x, angle.z);
}
// 熔渣：暗殼上的亮縫會慢慢流動。
const slag = {
  vertexShader: 'varying vec2 at;void main(){at=(modelMatrix*vec4(position,1.)).xz;if(abs(normal.y)<.5)at.y+=position.y*9.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 at;uniform float now,power;
float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.2)))*43758.5);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){float w=n(at*.9+now*.06)*.6+n(at*2.3-now*.1)*.4,crack=smoothstep(.13,0.,abs(w-.5)),hot=smoothstep(.45,.9,n(at*.5-now*.05));
vec3 c=vec3(.05,.03,.03)+vec3(1.9,.38,.05)*crack*(.5+hot)+vec3(2.4,1.2,.3)*crack*crack*hot;gl_FragColor=vec4(c*(.35+.65*power),1.);}`,
};

export function createRail({ scene, ground, admit, shards, embers }) {
  const heightAt = (p) => ground.heightAt(p) ?? 0,
    high = (x, r) => heightAt(spotOf(x, r)),
    root = new T.Group(),
    // 會動的：礦車、道岔、飛釘、絞盤輪、兩扇閘門、寶箱。
    stage = new T.Group(),
    chunks = [],
    boxes = new Map(),
    switches = new Map(),
    clock = { value: 0 },
    glowing = { value: 0.4 };
  root.name = 'floor43_rail';
  stage.name = 'floor43_rail_stage';
  scene.add(root, stage);
  let state = 'away',
    past = {},
    cart = null,
    seat = null,
    wheels = [],
    winch = [],
    leaves = null,
    nails = [],
    lure = null,
    where = DOCK,
    speed = 0,
    crash = 9,
    open = false,
    crewed = false,
    thump = 0,
    bank = 0,
    sparks = 0,
    snore = 0,
    chain = 0,
    // 甩出去的鉤爪。
    claw = null,
    slab = null,
    cast = null;

  // ---- 靜態 ----
  // 軌面上離中線 side 公尺、高 up 公尺的地方。side 右正左負。
  const beside = (o, side, up = 0) => [o.x - side * cos(o.yaw), o.y + up, o.z + side * sin(o.yaw)];
  function track(b, from, to) {
    const rand = random(700 + Math.round(from));
    for (let s = from; s < to; s += 0.92) {
      const o = railAt(s);
      b.b(matte, TIMBER[(rand() * 3) | 0], ...beside(o, 0, -0.13), 2.3 + 0.25 * rand(), 0.15, 0.27, o.yaw + (rand() - 0.5) * 0.05, -o.pitch);
      // 軌枕上的道釘，鎏金的帽。
      if (rand() < 0.5) for (const k of [-1, 1]) b.add(ball, metal, BRASS, ...beside(o, k * 0.92, -0.02), 0.06, 0.05, 0.06);
    }
    for (let s = from; s < to; s += 1.5) {
      const u = railAt(s),
        v = railAt(min(LENGTH, s + 1.56));
      for (const k of [-0.56, 0.56]) b.beam(metal, 0x8d8f96, beside(u, k, 0.02), beside(v, k, 0.02), 0.075, 0.12);
    }
    // 沿著軌道的縱樑。
    if (from < BRINK)
      for (let s = max(from, HOIST); s < min(to, BRINK - 4); s += 4.6) {
        const u = railAt(s),
          v = railAt(min(BRINK, s + 4.7));
        for (const k of [-0.82, 0.82]) b.beam(matte, 0x4d3d2c, beside(u, k, -0.36), beside(v, k, -0.36), 0.24, 0.32);
      }
  }
  // 支架：兩條往外撐的腿，一層一層的橫木和斜撐，腳踩在石墩上。
  function trestle(b, list) {
    // 低處的斜撐和橫木也擋人。
    const bar = (mat, tint, p, q, w, h) => {
      b.beam(mat, tint, p, q, w, h);
      strut(0, p, q, w, high);
    };
    for (const o of list) {
      const n = max(1, Math.round(o.drop / 7.5)),
        top = [-1, 1].map((k) => beside(o, k * 1, -0.5)),
        foot = o.feet.map((f) => {
          const p = spotOf(f.x, f.r);
          return [p.x, heightAt(p) - 0.35, p.z];
        }),
        rung = (k, t) => top[k].map((v, i) => v + (foot[k][i] - v) * t);
      bar(matte, 0x4a3a2a, beside(o, -1.35, -0.5), beside(o, 1.35, -0.5), 0.3, 0.3);
      for (const k of [0, 1]) {
        bar(matte, TIMBER[k], top[k], foot[k], 0.29, 0.29);
        b.b(stone, 0x8c8478, foot[k][0], foot[k][1] + 0.3, foot[k][2], 0.95, 0.8, 0.95, o.yaw);
        b.b(metal, iron, foot[k][0], foot[k][1] + 0.78, foot[k][2], 0.46, 0.3, 0.46, o.yaw);
      }
      for (let i = 1; i <= n; i++) {
        const t = i / (n + 0.35),
          s = (i - 1) / (n + 0.35);
        bar(matte, 0x5f4a34, rung(0, t), rung(1, t), 0.2, 0.2);
        i % 2 ? bar(metal, SLATE, rung(0, s), rung(1, t), 0.075) : bar(metal, SLATE, rung(1, s), rung(0, t), 0.075);
      }
    }
    // 相鄰支架之間的長斜撐，一高一低。
    for (let i = 1; i < list.length; i++) {
      const [u, v] = [list[i - 1], list[i]];
      if (v.s - u.s > 12 || min(u.drop, v.drop) < 5) continue;
      for (const k of [-1, 1]) {
        const p = beside(u, k * 1.1, -0.6),
          q = beside(v, k * (1.1 + 0.085 * 6), -min(8, v.drop * 0.7));
        bar(matte, 0x57432f, p, q, 0.14, 0.14);
      }
    }
  }
  function lantern(b, x, y, z) {
    b.add(round, metal, DARK, x, y + 0.2, z, 0.13, 0.05, 0.13);
    b.add(round, glass, 0xffffff, x, y, z, 0.09, 0.3, 0.09);
    b.add(round, metal, DARK, x, y - 0.17, z, 0.12, 0.05, 0.12);
  }
  // 山壁和岩塊同一種帶礦脈的岩石。
  const crag = strata(0, true),
    glass = new T.MeshStandardMaterial({ color: 0xffd58a, emissive: 0xffa63a, emissiveIntensity: 1.5, roughness: 0.4 });
  // 碼頭：木棧台、棚子、絞盤房、幾只裝礦石的箱子。
  function yard(b) {
    const { x, r } = dock,
      y = railAt(DOCK).y,
      z = -r,
      rand = random(61);
    // 棧台在軌道西側。
    for (let k = 0; k < 13; k++) b.b(wood, 0x9b7f5d, x - 3.4, y + 0.26, z - 5.6 + k * 0.62, 3.5, 0.11, 0.58, (rand() - 0.5) * 0.02);
    for (const u of [-4.9, -1.95]) for (const v of [-5.3, -1.9, 1.5]) b.beam(matte, 0x4d3d2c, [x + u, high(x + u, r - v) - 0.3, z + v], [x + u, y + 0.22, z + v], 0.22);
    // 棚子：四根柱，兩片斜頂，簷口一排鉚釘。
    for (const u of [-4.8, -2.1]) for (const v of [-5, 1.2]) b.b(matte, 0x4d3d2c, x + u, y + 1.85, z + v, 0.17, 3.1, 0.17);
    b.b(metal, 0x5a5550, x - 4.25, y + 3.62, z - 1.9, 2, 0.07, 7.4, 0, 0, 0.36);
    b.b(metal, 0x66605a, x - 2.55, y + 3.62, z - 1.9, 2, 0.07, 7.4, 0, 0, -0.36);
    for (let k = 0; k < 13; k++) b.add(ball, metal, BRASS, x - 1.68, y + 3.32, z - 5.3 + k * 0.57, 0.045, 0.045, 0.045);
    lantern(b, x - 2.1, y + 2.55, z + 1.2);
    lantern(b, x - 2.1, y + 2.55, z - 5);
    // 礦石箱和土境運來的岩棉捆。
    for (const [u, v, h, c] of [[-4.2, -4.6, 0.8, 0x7a6046], [-4.35, -3.4, 0.7, 0x6b5239], [-4.2, 0.4, 0.75, 0x7a6046]]) {
      b.b(wood, c, x + u, y + 0.32 + h / 2, z + v, 1, h, 0.95, 0.1 * v);
      for (let k = 0; k < 7; k++) b.add(ball, metal, k % 3 ? BRASS : 0x8b857b, x + u + (rand() - 0.5) * 0.7, y + 0.36 + h, z + v + (rand() - 0.5) * 0.66, 0.17, 0.14, 0.17, rand() * 6);
    }
    for (let k = 0; k < 4; k++) b.add(round, matte, k % 2 ? 0xb9ac90 : 0xa89a7d, x - 4.5 + 0.5 * (k % 2), y + 0.56 + 0.44 * ((k / 2) | 0), z - 2.2 + 0.2 * k, 0.24, 0.8, 0.24, 0, pi / 2);
    // 擋車墩。
    const stop = railAt(3);
    b.b(matte, 0x4d3d2c, ...beside(stop, 0, 0.45), 2, 0.5, 0.45);
    for (const k of [-0.7, 0.7]) b.beam(metal, iron, beside(stop, k, 0.65), beside(railAt(0.4), k, -0.1), 0.12);
    // 絞盤房。
    const w = railAt(HOIST + 1),
      p = beside(w, 3.1);
    const gy = heightAt({ x: p[0], z: p[2] });
    b.b(stone, 0x8f877a, p[0], gy + 0.7, p[2], 2.4, 1.8, 3);
    occupy(0, box, gy, p[0], gy + 0.7, p[2], 2.4, 1.8, 3);
    b.b(metal, 0x5a5550, p[0], gy + 3.3, p[2], 2.9, 0.08, 3.5, 0, 0, 0.12);
    for (const u of [-1.05, 1.05]) for (const v of [-1.3, 1.3]) b.b(matte, 0x4d3d2c, p[0] + u, gy + 2.4, p[2] + v, 0.14, 1.8, 0.14);
    // 上坡段中間的牽引鏈和導輪。
    for (let s = HOIST; s < CREST - 6; s += 2.4) {
      const u = railAt(s),
        v = railAt(s + 2.45);
      b.beam(metal, 0x55585f, beside(u, 0, 0.06), beside(v, 0, 0.06), 0.07);
      b.add(round, metal, SLATE, ...beside(u, 0, -0.02), 0.13, 0.4, 0.13, u.yaw, 0, pi / 2);
    }
    // 坡頂的門架，大轉輪掛在上面。
    const c = railAt(CREST - 4);
    for (const k of [-1, 1]) {
      b.beam(matte, 0x4d3d2c, beside(c, k * 1.75, -0.6), beside(c, k * 1.35, 4.5), 0.27, 0.27);
      b.beam(metal, SLATE, beside(c, k * 1.75, 0), beside(railAt(CREST - 7.4), k * 1.1, -0.3), 0.1);
      lantern(b, ...beside(c, k * 1.1, 3.6));
    }
    b.beam(matte, 0x4a3a2a, beside(c, -1.8, 4.45), beside(c, 1.8, 4.45), 0.32, 0.32);
  }
  // 歇腳處：裝冷卻水的銅箍木桶。
  function barrels(b) {
    rests.forEach((o, k) => {
      const y = heightAt(o);
      b.b(stone, 0x8b8378, o.x, y + 0.03, o.z, 1.8, 0.16, 1.6, 0.4 + k);
      b.add(round, wood, 0x9b7f5d, o.x, y + 0.6, o.z, 0.5, 1.05, 0.5);
      for (const h of [0.24, 0.62, 1]) b.add(ring, metal, BRASS, o.x, y + h, o.z, 0.505, 0.505, 1.1, 0, pi / 2);
      b.add(round, new T.MeshStandardMaterial({ color: 0x3f6f78, roughness: 0.08, metalness: 0.1 }), 0xffffff, o.x, y + 1.08, o.z, 0.43, 0.02, 0.43);
      b.beam(matte, 0x7a5a3a, [o.x + 0.1, y + 0.95, o.z], [o.x + 0.55, y + 1.55, o.z + 0.2], 0.045);
    });
  }
  // 閘樓：烏金的墩座，白瓷貼面，鎏金的箍。後面靠著山壁，裡面是一座鑄爐。
  function gatehouse(b) {
    const { x, r, wide, tall, deep } = doorway,
      y = railAt(LENGTH).y - 0.12,
      z = -r,
      w = wide / 2;
    for (const k of [-1, 1]) {
      const c = z + k * (w + 1.9);
      b.b(stone, 0x6d6a68, x + 5, y + 1, c, 11.6, 3.4, 4.2);
      b.b(metal, DARK, x + 5, y + 7, c, 11, 12.6, 3.7);
      // 迎面一層層往裡縮的白瓷板，縫裡是金線。
      for (let n = 0; n < 5; n++) {
        b.b(matte, PORCELAIN, x - 0.62, y + 3.6 + n * 2.3, c + k * 0.12, 0.34, 2.12, 2.9 - n * 0.12);
        b.b(metal, BRASS, x - 0.72, y + 2.46 + n * 2.3, c + k * 0.12, 0.3, 0.13, 3.25);
      }
      for (const v of [-1.62, 1.62]) b.b(metal, 0x8f6a30, x - 0.58, y + 7, c + v, 0.42, 12.2, 0.3);
      for (let n = 0; n < 9; n++) for (const v of [-1.62, 1.62]) b.add(ball, metal, BRASS, x - 0.86, y + 2 + n * 1.3, c + v, 0.13, 0.13, 0.13);
      b.add(round, metal, DARK, x + 3.5, y + 15.6, c, 0.9, 5, 0.9);
      b.add(ring, metal, BRASS, x + 3.5, y + 17.6, c, 0.98, 0.98, 2, 0, pi / 2);
      lantern(b, x - 1.2, y + 3.4, c - k * 1.7);
      b.b(metal, DARK, x - 1, y + 3.7, c - k * 1.7, 0.5, 0.07, 0.07);
    }
    // 門楣上三個咬在一起的齒輪。
    b.b(metal, DARK, x + 5, y + tall + 1.6, z, 11, 3.2, wide + 0.4);
    b.b(matte, PORCELAIN, x - 0.62, y + tall + 1.7, z, 0.34, 2.1, wide + 1.4);
    for (const h of [0.55, 2.86]) b.b(metal, BRASS, x - 0.72, y + tall + h, z, 0.32, 0.16, wide + 1.9);
    b.b(metal, 0x3a3d45, x + 4.6, y + tall + 3.5, z, 12, 0.6, wide + 8.4);
    for (const [v, s] of [[0, 1.25], [-2.3, 0.86], [2.3, 0.86]]) {
      b.add(round, metal, BRASS, x - 0.86, y + tall + 1.7, z + v, s, 0.22, s, 0, 0, pi / 2);
      b.add(round, metal, DARK, x - 0.94, y + tall + 1.7, z + v, s * 0.62, 0.22, s * 0.62, 0, 0, pi / 2);
      const n = s > 1 ? 16 : 11;
      for (let k = 0; k < n; k++) b.b(metal, BRASS, x - 0.86, y + tall + 1.7 + s * 1.06 * sin((k / n) * tau), z + v + s * 1.06 * cos((k / n) * tau), 0.2, 0.22, 0.2, 0, -(k / n) * tau);
    }
    // 裡面：黑牆、管子、掛著鎖鏈的天花板。
    b.b(matte, 0x0d0b0c, x + deep, y + tall / 2, z, 0.5, tall + 1, wide + 0.4);
    for (const k of [-1, 1]) {
      b.b(matte, 0x141113, x + 5, y + tall / 2, z + k * (w - 0.02), 10.6, tall + 1, 0.16);
      for (let n = 0; n < 4; n++) b.add(round, metal, SLATE, x + 1.6 + n * 2.4, y + tall / 2, z + k * (w - 0.34), 0.24, tall, 0.24);
      for (let n = 0; n < 3; n++) rod(b, metal, SLATE, [x + 2.6 + n * 2.6, y + tall, z + k * (1.4 + n)], [x + 2.9 + n * 2.6, y + 6.6 - n, z + k * (1.5 + n)], 0.06);
    }
    b.b(matte, 0x120f10, x + 5, y + tall + 0.06, z, 10.6, 0.14, wide);
    // 山壁腳下的岩塊，嵌著金色礦晶。
    const rand = random(4410);
    for (const c of crags) {
      const n = Math.round(5 + c.size);
      for (let k = 0; k < n; k++) {
        const a = k * 2.399 + c.turn,
          d = Math.sqrt((k + 0.3) / n) * c.size * 0.72,
          px = c.x + sin(a) * d,
          pr = c.r + cos(a) * d,
          h = c.tall * (1.05 - 0.6 * (d / c.size) ** 1.5) * (0.7 + 0.4 * rand()),
          v = 0.9 + 0.7 * rand() + c.size * 0.09;
        const at = [px, high(px, pr) + h * 0.42 - 0.6, -pr, v, h, v * 0.86, a, 0.12 * sin(a), 0.14 * cos(a)];
        b.add(shard, crag, [0xa87432, 0x8a5d2a, 0xc08a42][k % 3], ...at);
        // 只補圓盤沒蓋到的外圈。
        if (d + v > c.size * 0.8) occupy(0, shard, high(px, pr), ...at);
        if (k % 3 === 1) b.add(shard, metal, 0xd9a441, px + sin(a) * v * 0.7, high(px, pr) + 0.7 * h * rand() + 0.3, -pr - cos(a) * v * 0.7, 0.2 + 0.2 * rand(), 1 + rand(), 0.24, a, 0.7 * rand(), 0.6 * rand());
      }
    }
  }
  const shard = new T.CylinderGeometry(0.38, 1, 1, 5).toNonIndexed();
  shard.computeVertexNormals();

  // ---- 會動的 ----
  const part = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  // 礦車：鉚接的鐵斗，車尾有站人的踏板和煞車桿。座標以軌面為零，朝 +z 走。
  function tub() {
    const g = new T.Group(),
      b = new Batch(),
      long = 2.5;
    for (const k of [-1, 1]) {
      b.b(metal, 0x54504e, k * 0.74, 0.92, 0, 0.07, 0.86, long, 0, 0, -k * 0.1);
      b.b(metal, BRASS, k * 0.79, 1.36, 0, 0.1, 0.09, long + 0.12);
      b.b(metal, 0x54504e, 0, 0.92, k * (long / 2), 1.46, 0.86, 0.07, 0, k * 0.08);
      b.b(metal, BRASS, 0, 1.36, k * (long / 2 + 0.03), 1.6, 0.09, 0.1);
      for (const v of [-0.85, 0, 0.85]) b.b(metal, DARK, k * 0.8, 0.92, v, 0.05, 0.86, 0.12, 0, 0, -k * 0.1);
      for (let n = 0; n < 9; n++) b.add(ball, metal, BRASS, k * 0.79, 0.62, -1.1 + n * 0.275, 0.032, 0.032, 0.032);
      b.b(matte, 0x4a3a2a, k * 0.42, 0.4, 0, 0.18, 0.18, long + 0.5);
      for (const v of [-0.78, 0.78]) b.b(metal, DARK, k * 0.56, 0.36, v, 0.13, 0.3, 0.34);
    }
    b.b(matte, 0x3d3126, 0, 0.5, 0, 1.36, 0.07, long);
    // 土境的石頭壓著車斗，人站在石頭和木板上。
    const rand = random(12);
    for (let k = 0; k < 26; k++) b.add(shard, stone, [0x8f7f68, 0xa08c70, 0x7c6e5c][k % 3], (rand() - 0.5) * 1.15, 0.62 + 0.1 * rand(), (rand() - 0.5) * 2.1, 0.17 + 0.1 * rand(), 0.24, 0.2, rand() * 6, rand() * 3, rand() * 3);
    b.b(wood, 0x9b7f5d, 0, 0.8, 0.32, 1.2, 0.06, 0.9);
    // 車尾踏板。
    b.b(wood, 0x8a6f50, 0, 0.5, -1.62, 1.3, 0.07, 0.72);
    for (const k of [-0.58, 0.58]) b.beam(metal, DARK, [k, 0.5, -1.9], [k, 1.5, -1.95], 0.05);
    b.beam(metal, BRASS, [-0.6, 1.5, -1.95], [0.6, 1.5, -1.95], 0.05);
    b.finish(g);
    const steel = new T.MeshStandardMaterial({ color: 0x8d8f96, roughness: 0.3, metalness: 0.85 }),
      brass = new T.MeshStandardMaterial({ color: BRASS, roughness: 0.34, metalness: 0.8 });
    wheels = [-0.78, 0.78].map((v) => {
      const w = new T.Group();
      w.position.set(0, 0.29, v);
      for (const k of [-0.56, 0.56]) {
        part(w, new T.CylinderGeometry(0.27, 0.27, 0.1, 18).rotateZ(pi / 2), steel, k);
        part(w, new T.CylinderGeometry(0.33, 0.33, 0.035, 18).rotateZ(pi / 2), steel, k * 0.88);
        for (let n = 0; n < 4; n++) part(w, new T.BoxGeometry(0.03, 0.44, 0.06), brass, k * 1.1).rotation.x = (n * pi) / 4;
      }
      part(w, new T.CylinderGeometry(0.045, 0.045, 1.2, 8).rotateZ(pi / 2), steel);
      g.add(w);
      return w;
    });
    // 煞車桿，洛安握著。
    const lever = new T.Group();
    lever.position.set(-0.42, 0.55, -1.5);
    part(lever, new T.CylinderGeometry(0.024, 0.03, 1.05, 8).translate(0, 0.52, 0), steel);
    part(lever, new T.SphereGeometry(0.055, 12, 8), brass, 0, 1.06, 0);
    g.add(lever);
    g.userData.lever = lever;
    return g;
  }
  // 道岔：路旁一根鐵柱，燈箱上的箭頭指著該撥的那一側。
  function stand(e) {
    const o = railAt(e.s),
      g = new T.Group(),
      b = new Batch(),
      lamp = new T.MeshStandardMaterial({ color: 0x2a2620, emissive: 0x000000, roughness: 0.4 }),
      k = e.side;
    g.position.set(...beside(o, k * 1.95, -0.1));
    g.rotation.y = o.yaw + pi;
    b.b(matte, 0x5f4a34, 0, -0.12, 0, 1.5, 0.12, 1.5);
    b.b(metal, DARK, 0, 0.85, 0, 0.12, 1.9, 0.12);
    b.b(metal, DARK, 0, 1.95, 0, 0.62, 0.62, 0.26);
    b.b(metal, BRASS, 0, 2.29, 0, 0.7, 0.07, 0.32);
    b.finish(g);
    // 箭頭朝著軌道的這一側。燈箱面向來車。
    const arrow = new T.Shape([[-0.2, 0.1], [0.02, 0.1], [0.02, 0.21], [0.24, 0], [0.02, -0.21], [0.02, -0.1], [-0.2, -0.1]].map(([x, y]) => new T.Vector2(x * k, y)));
    part(g, new T.ShapeGeometry(arrow), lamp, 0, 1.95, 0.14);
    const lever = new T.Group();
    lever.position.set(0, 0.35, 0.16);
    part(lever, new T.CylinderGeometry(0.03, 0.035, 1.15, 8).translate(0, 0.57, 0), new T.MeshStandardMaterial({ color: 0x8d8f96, roughness: 0.35, metalness: 0.8 }));
    part(lever, new T.TorusGeometry(0.1, 0.03, 8, 16), new T.MeshStandardMaterial({ color: BRASS, roughness: 0.34, metalness: 0.8 }), 0, 1.2, 0);
    lever.rotation.z = 0.55 * k;
    g.add(lever);
    // 岔出去的一小段斷軌，搭在支架外。
    stage.add(g);
    switches.set(e.id, { g, lamp, lever, k, mood: 'wait', at: 9, from: 0.55 * k });
  }
  // 一扇閘門：八層疊鋼，外面五道鎏金的筋。z 由門軸往門縫算，k 是哪一側。
  function leaf(k) {
    const g = new T.Group(),
      b = new Batch(),
      w = doorway.wide / 2,
      h = doorway.tall;
    for (let n = 0; n < 8; n++) b.b(metal, n % 2 ? DARK : 0x343740, 0, (n + 0.5) * (h / 8), k * (w / 2) * -1, 0.62 - 0.05 * (n % 2), h / 8 - 0.03, w - 0.05);
    for (let n = 0; n < 5; n++) b.b(metal, BRASS, -0.36, 1 + n * 2.25, (-k * w) / 2, 0.14, 0.34, w - 0.3);
    for (const v of [0.35, w - 0.35]) b.b(metal, 0x8f6a30, -0.36, h / 2, -k * v, 0.16, h - 0.4, 0.4);
    for (let n = 0; n < 5; n++) for (let j = 0; j < 7; j++) b.add(ball, metal, 0xd9a441, -0.45, 1 + n * 2.25, -k * (0.5 + j * 0.87), 0.12, 0.12, 0.12);
    // 半邊鎖盤。
    b.add(round, metal, BRASS, -0.42, 5.4, -k * (w - 0.1), 0.95, 0.2, 0.95, 0, 0, pi / 2);
    b.add(round, metal, DARK, -0.5, 5.4, -k * (w - 0.1), 0.6, 0.2, 0.6, 0, 0, pi / 2);
    // 內側：往裡抓的兩道爪痕，每道三條，最深的半吋。
    if (k < 0) {
      const rand = random(90);
      for (const [v, up] of [[1.7, 2.7], [3.7, 2.2]])
        for (let j = 0; j < 3; j++)
          for (let n = 0; n < 7; n++) {
            const t = n / 6,
              wd = 0.13 * sin(pi * (0.12 + 0.8 * t));
            b.b(metal, 0x9aa0a8, 0.325, up - n * 0.24, v + j * 0.34 + 0.16 * t + 0.02 * rand(), 0.02, 0.27, wd + 0.05, 0, 0.12);
            b.b(matte, 0x0a0909, 0.333, up - n * 0.24, v + j * 0.34 + 0.16 * t, 0.02, 0.27, wd, 0, 0.12);
          }
    }
    b.finish(g);
    g.position.set(doorway.x, railAt(LENGTH).y - 0.1, -doorway.r + k * w);
    stage.add(g);
    return g;
  }
  const spikeGeo = new T.LatheGeometry([[0, -0.42], [0.05, -0.24], [0.062, 0.3], [0.14, 0.32], [0.14, 0.4], [0, 0.42]].map(([x, y]) => new T.Vector2(x, y)), 10);
  function moving() {
    cart = new T.Group();
    seat = tub();
    cart.add(seat);
    stage.add(cart);
    for (const e of events) if (e.kind === 'switch') stand(e);
    const hot = new T.MeshStandardMaterial({ color: 0x55585f, roughness: 0.3, metalness: 0.8, emissive: 0xff7a1c, emissiveIntensity: 0.9 });
    nails = Array.from({ length: 4 }, () => {
      const m = part(stage, spikeGeo, hot);
      m.scale.setScalar(1.5);
      m.visible = false;
      return { m, e: null, t: 0, off: null };
    });
    claw = new T.Group();
    const link = new T.MeshStandardMaterial({ color: 0xb9bcc4, roughness: 0.32, metalness: 0.85, emissive: 0x2a2c30 }),
      rope = part(claw, new T.CylinderGeometry(0.022, 0.022, 1, 6).translate(0, 0.5, 0), link),
      grip = new T.Group();
    for (const k of [0, 1, 2]) {
      const p = part(grip, new T.TorusGeometry(0.13, 0.026, 6, 10, 3.6), link);
      p.rotation.y = (k * tau) / 3;
      p.position.set(0.13 * cos((k * tau) / 3), 0.06, -0.13 * sin((k * tau) / 3));
    }
    claw.add(grip);
    claw.userData = { rope, grip };
    claw.visible = false;
    stage.add(claw);
    // 絞盤的滾筒，坡頂的轉輪。
    const steel = new T.MeshStandardMaterial({ color: 0x6b6e75, roughness: 0.4, metalness: 0.8 }),
      brass = new T.MeshStandardMaterial({ color: BRASS, roughness: 0.34, metalness: 0.8 }),
      wheel = (p, yaw, r) => {
        const g = new T.Group();
        g.position.set(...p);
        g.rotation.y = yaw;
        const spin = new T.Group();
        part(spin, new T.TorusGeometry(r, r * 0.07, 8, 40).rotateY(pi / 2), brass);
        for (let k = 0; k < 6; k++) part(spin, new T.CylinderGeometry(r * 0.035, r * 0.045, r * 2, 8), steel).rotation.x = (k * pi) / 6;
        part(spin, new T.CylinderGeometry(r * 0.16, r * 0.16, r * 0.34, 16).rotateZ(pi / 2), brass);
        g.add(spin);
        stage.add(g);
        winch.push(spin);
      };
    const w = railAt(HOIST + 1),
      p = beside(w, 3.1),
      c = railAt(CREST - 4);
    wheel([p[0], heightAt({ x: p[0], z: p[2] }) + 2.3, p[2]], 0, 0.72);
    wheel(beside(c, 0, 4.5), c.yaw, 0.9);
    leaves = [leaf(1), leaf(-1)];
    slab = nameplate();
    // 爐膛的地面。
    const floor = part(stage, new T.PlaneGeometry(doorway.deep - 0.4, doorway.wide - 0.4, 1, 1).rotateX(-pi / 2), new T.ShaderMaterial({ ...slag, uniforms: { now: clock, power: glowing } }), doorway.x + doorway.deep / 2 + 0.2, railAt(LENGTH).y + 0.0, -doorway.r);
    floor.name = 'floor43_slag';
    part(stage, new T.PlaneGeometry(doorway.wide - 1.4, 5.4).rotateY(-pi / 2), floor.material, doorway.x + doorway.deep - 0.28, railAt(LENGTH).y + 2.9, -doorway.r);
    for (const o of caches) {
      const m = coffer();
      m.at.position.set(o.x, heightAt(o) - 0.02, o.z);
      m.at.rotation.y = o.id === 'rail1' ? 0.5 : 2.6;
      stage.add(m.at);
      boxes.set(o.id, { ...m, o, open: false, k: 0 });
    }
  }
  // 庚鈞胸口落下來的爐蓋：一塊厚圓盤，邊上一圈鉚釘，正中壓鑄著燒變形的銘牌。
  function nameplate() {
    const g = new T.Group(),
      b = new Batch(),
      y = heightAt(plate);
    b.add(round, metal, 0x3a3027, 0, 0, 0, 0.92, 0.2, 0.92);
    b.add(ring, metal, BRASS, 0, 0.1, 0, 0.86, 0.86, 1.6, 0, pi / 2);
    for (let k = 0; k < 12; k++) b.add(ball, metal, 0xd9a441, 0.75 * cos((k * tau) / 12), 0.1, 0.75 * sin((k * tau) / 12), 0.07, 0.05, 0.07);
    // 斷掉的鉸鏈。
    for (const s of [-0.22, 0.22]) b.b(metal, 0x2a2622, s, 0.02, -0.98, 0.14, 0.12, 0.3, 0, 0.2);
    b.finish(g);
    const face = part(g, new T.PlaneGeometry(1.12, 0.62, 14, 6).rotateX(-pi / 2), new T.MeshStandardMaterial({
      roughness: 0.42,
      metalness: 0.55,
      map: canvas(1024, (c) => {
        c.scale(1, 1024 / 567);
        c.fillStyle = '#a9762f';
        c.fillRect(0, 0, 1024, 567);
        for (let k = 0; k < 60; k++) {
          c.fillStyle = k % 2 ? '#4a2c1430' : '#e2b25a28';
          c.beginPath();
          c.ellipse(1024 * Math.abs(sin(k * 7.3)), 567 * Math.abs(sin(k * 3.1)), 40 + 90 * Math.abs(sin(k)), 14 + 30 * Math.abs(cos(k)), k, 0, tau);
          c.fill();
        }
        c.strokeStyle = '#4b2f12';
        c.lineWidth = 9;
        c.strokeRect(26, 24, 972, 519);
        c.textAlign = 'center';
        const row = (text, y, size) => {
          c.font = `700 ${size}px "Noto Serif TC","PMingLiU","Songti TC",serif`;
          c.fillStyle = '#e9c67a';
          c.fillText(text, 514, y + 3);
          c.fillStyle = '#2b1908';
          c.fillText(text, 512, y);
        };
        row('鑄爐守衛・庚鈞', 150, 92);
        row('額定壓強 1200', 268, 66);
        row('過載期嚴禁開閘洩波', 384, 62);
        row('待五門復鳴再行停機', 474, 62);
      }),
    }), 0, 0.138, 0.04);
    // 燒得微微翹起來。
    const q = face.geometry.attributes.position;
    for (let i = 0; i < q.count; i++) q.setY(i, 0.03 * Math.max(0, q.getX(i) * 1.6) ** 2 + 0.014 * sin(q.getZ(i) * 9));
    face.geometry.computeVertexNormals();
    g.position.set(plate.x, y + 0.13, plate.z);
    // 斜斜插在土裡，朝著台地外側讀得到。
    g.rotation.set(0.26, 0.5, 0.05);
    g.visible = false;
    stage.add(g);
    return g;
  }
  // 淺粉花海裡的那一只單獨搭。
  function hideaway() {
    const m = coffer(),
      g = new T.Group();
    m.at.position.set(hoard.x, heightAt(hoard) - 0.02, hoard.z);
    m.at.rotation.y = 0.8;
    g.add(m.at);
    boxes.set(hoard.id, { ...m, o: hoard, open: false, k: 0 });
    ground.add([{ x: hoard.x, z: hoard.z, r: 0.5, top: heightAt(hoard) + 0.8, base: 0, reach: 0.5 }]);
    scene.add(onStage(g));
    g.visible = false;
    lure = { g, ready: false };
    recall(past);
    admit(g, () => (lure.ready = true));
  }
  function recall(o) {
    past = o;
    for (const id of past.chests ?? []) if (boxes.has(id)) (boxes.get(id).open = true), (boxes.get(id).k = 1);
    if (past.gate && !open) ((open = true), (crash = 9), tear());
    if (slab) slab.visible = !!past.lid;
    if (cart) swing();
  }
  const tear = () => ground.add(railSolids(true).map((o) => ({ ...o, top: heightAt(o) + o.top })));
  function build() {
    state = 'coming';
    const add = (name, draw) => {
      const g = new T.Group(),
        b = new Batch();
      draw(b);
      b.finish(g);
      g.name = name;
      root.add(g);
      return g;
    };
    for (let s = 0; s < LENGTH; s += CHUNK) {
      const list = bents.filter((o) => o.s >= s && o.s < s + CHUNK + 6),
        g = add('rail' + Math.round(s), (b) => (track(b, s, min(LENGTH, s + CHUNK)), trestle(b, list)));
      chunks.push({ g, points: [0, 0.25, 0.5, 0.75, 1].map((k) => railAt(min(LENGTH, s + k * CHUNK))) });
    }
    const near = (points) => ({ points });
    chunks.push({ g: add('yard', yard), ...near([railAt(DOCK), railAt(CREST)]) });
    chunks.push({ g: add('gatehouse', (b) => (gatehouse(b), barrels(b))), ...near([railAt(LENGTH), railAt(DOCK)]) });
    moving();
    onStage(stage);
    place(DOCK);
    recall(past);
    ground.add(railSolids().map((o) => ({ ...o, top: o.top ? heightAt(o) + o.top : 0 })));
    root.visible = stage.visible = false;
    root.updateMatrixWorld(true);
    admit(root, () => admit(stage, () => (state = 'here')));
  }

  // 兩扇閘門現在的樣子。北側那扇往外翻，貼在墩座上，南側那扇被撞飛，斜靠在墩座前面。
  const w2 = doorway.wide / 2;
  function swing() {
    if (!leaves) return;
    const [south, north] = leaves,
      t = open ? crash : 0,
      y = railAt(LENGTH).y - 0.1,
      a = smooth(clamp(t / 0.5)) * 1.05 - 0.05 * smooth((t - 0.5) / 0.25);
    north.rotation.y = -2.94 * a;
    north.position.set(doorway.x - 0.75 * a, y, -doorway.r - w2);
    const k = clamp(t / 0.8),
      spin = sin(pi * k);
    south.position.set(doorway.x + (fallen.x - doorway.x) * k - 3 * spin, y + 2.4 * spin, -doorway.r + w2 + (doorway.r - fallen.r - w2) * k);
    south.rotation.set(-0.09 * k + 0.4 * spin, 0.12 * k, -0.2 * k + 0.7 * spin, 'YXZ');
  }
  function place(s, v = 0) {
    where = s;
    speed = v;
    if (!cart) return;
    const o = railAt(s);
    cart.position.set(o.x, o.y + 0.08, o.z);
    cart.rotation.set(-o.pitch, o.yaw, 0, 'YXZ');
    // 過彎時車身往外側壓。
    seat.rotation.z = -bank;
  }
  const upper = () => open && where > LENGTH / 2 && !!cart?.visible;
  const riderAt = new T.Vector3();
  return {
    recall,
    place,
    get here() {
      return state === 'here';
    },
    get open() {
      return open;
    },
    // 接駁車現在停在台地這一端嗎。
    get up() {
      return upper();
    },
    get lidded() {
      return !!past.lid;
    },
    get parked() {
      return !!cart?.visible;
    },
    // 把接駁車叫到台地或碼頭。
    fetch(high = true) {
      if (!cart || crewed) return;
      bank = 0;
      place(high ? STOP : DOCK);
      cart.visible = true;
      scenery.revision++;
    },
    lid(on) {
      past.lid = on;
      if (slab) slab.visible = on;
    },
    // 車上的位置。who 是玩家或洛安。
    berth(who = 'hero') {
      riderAt.set(0, who === 'hero' ? 0.84 : 0.55, who === 'hero' ? 0.36 : -1.62);
      if (!cart) return null;
      cart.updateMatrixWorld(true);
      return seat.localToWorld(riderAt.clone());
    },
    get lean() {
      return cart ? { pitch: cart.rotation.x, roll: seat.rotation.z } : { pitch: 0, roll: 0 };
    },
    // 有沒有人坐著。洛安跟著上下車。
    aboard: (on) => (crewed = on),
    get crewed() {
      return crewed;
    },
    // 沒人坐的時候，車停在碼頭。
    park() {
      bank = 0;
      place(DOCK);
      if (cart) cart.visible = true;
      for (const w of switches.values()) ((w.mood = 'wait'), (w.at = 9));
      for (const n of nails) ((n.e = null), (n.m.visible = false));
    },
    ready(e) {
      if (e.kind === 'switch') return void Object.assign(switches.get(e.id) ?? {}, { mood: 'live', at: 0 });
      const n = nails.find((o) => !o.e) ?? nails[0],
        o = railAt(e.s);
      Object.assign(n, { e, t: 0, off: null, from: new T.Vector3(...beside(o, e.side * 1.1, 0.1)) });
      shards.chips(n.from.clone(), Y, 10, [[2.8, 1.9, 0.8], [2.4, 1.1, 0.3]], 2.6);
    },
    thrown(e, ok) {
      const w = switches.get(e.id);
      if (!w) return;
      Object.assign(w, { mood: ok ? 'good' : 'bad', at: 0 });
      const p = w.g.position.clone().add({ x: 0, y: 1, z: 0 });
      cast = { t: 0, to: p, miss: !ok };
      shards.chips(p, Y, ok ? 14 : 22, ok ? [[1.2, 2.4, 2.6], [2.2, 2.4, 2.5]] : [[2.8, 0.6, 0.2], [2.6, 1.6, 0.6]], 3);
      if (!ok) thump = 1;
    },
    // 釘子打到人、被彈開或擋下。
    nailed(e, how) {
      const n = nails.find((o) => o.e?.id === e.id);
      if (!n) return;
      const p = n.m.position.clone();
      n.e = null;
      if (how === 'stuck') return void (n.m.visible = false);
      n.off = { v: new T.Vector3(-e.side * (4 + 4 * Math.random()), 6, -4).applyAxisAngle(Y, cart.rotation.y), t: 0 };
      shards.chips(p, Y, how === 'swat' ? 26 : 12, [[2.8, 2.1, 1.1], [2.6, 2.4, 2]], 4);
    },
    // 空車撞上閘門。
    smash() {
      open = true;
      crash = 0;
      tear();
      const p = new T.Vector3(doorway.x - 0.5, railAt(LENGTH).y + 2, -doorway.r);
      for (let k = 0; k < 6; k++) shards.chips(p.clone().add({ x: 0, y: 3 * Math.random(), z: (Math.random() - 0.5) * 9 }), new T.Vector3(-1, 0.6, 0).normalize(), 22, [[2.8, 1.9, 0.8], [2.6, 0.8, 0.2], [0.8, 0.8, 0.85]], 8);
      for (let k = 0; k < 46; k++) embers.puff(p.x, p.y - 1.6 + 5 * Math.random(), p.z + (Math.random() - 0.5) * 9, 2.6 + 2 * Math.random(), 1.4 + Math.random(), { delay: 0.25 * Math.random(), vx: -4 - 9 * Math.random(), vy: 0.6 + 1.6 * Math.random(), vz: (Math.random() - 0.5) * 9, grow: 1.7, tone: 0.45 * Math.random() });
      if (cart) cart.visible = false;
    },
    bounce() {
      const p = new T.Vector3(doorway.x - 0.6, railAt(LENGTH).y + 1.2, -doorway.r);
      shards.chips(p, new T.Vector3(-1, 0.5, 0), 40, [[2.8, 1.9, 0.8], [0.8, 0.8, 0.85]], 6);
      embers.slam(p.x - 1, p.z, 3, false);
    },
    chest(id) {
      const b = boxes.get(id);
      if (!b || b.open) return;
      b.open = true;
      shards.chips(b.at.position.clone().add({ x: 0, y: 0.6, z: 0 }), Y, 26, [[2.4, 1.7, 0.6], [2.6, 2.2, 1.3]], 1.8);
    },
    // 每幀呼叫。riding 是不是有人在車上，run 是這一趟的狀態，target 是玩家胸口。傳回畫面有沒有在動。
    update(dt, eye, { riding = false, run = null, target = null, asleep = true } = {}) {
      if (!lure && hypot(hoard.x - eye.x, hoard.z - eye.z) < 200) hideaway();
      if (lure) lure.g.visible = lure.ready && hypot(hoard.x - eye.x, hoard.z - eye.z) < 150;
      for (const b of boxes.values()) {
        b.k = min(1, b.k + (b.open ? dt * 2.2 : 0));
        b.lid.rotation.x = -1.75 * (1 - (1 - b.k) ** 3);
      }
      const far = (points) => min(...points.map((p) => hypot(p.x - eye.x, p.z - eye.z)));
      if (state === 'away') {
        if (far([railAt(DOCK), railAt(CREST + 100), railAt(CREST + 320), railAt(BRINK), railAt(LENGTH)]) < 260) build();
        return false;
      }
      if (state !== 'here') return false;
      let any = false;
      for (const c of chunks) {
        const show = far(c.points) < 330;
        any ||= show;
        if (c.g.visible !== show) ((c.g.visible = show), scenery.revision++);
      }
      if (root.visible !== any) ((root.visible = stage.visible = any), scenery.revision++);
      if (!any) return false;
      clock.value = (clock.value + dt) % 1000;
      let astir = riding;
      const o = railAt(where);
      // 車身的晃動、車輪和火星。
      bank += (clamp(o.bend * speed * speed * 0.012, -0.16, 0.16) - bank) * (1 - exp(-4 * dt));
      thump = max(0, thump - dt * 3);
      if (cart && riding) {
        seat.position.y = 0.012 * sin(clock.value * 31) * min(1, speed / 8) + 0.05 * thump * sin(thump * 26);
        seat.rotation.z = -bank + 0.06 * thump * sin(thump * 22);
        for (const w of wheels) w.rotation.x += (speed * dt) / 0.29;
        const press = abs(o.bend) * speed;
        if (speed > 7 && (sparks -= dt * (press > 0.3 ? 26 : 5)) < 0) {
          sparks = 1;
          const k = o.bend > 0 ? -1 : 1,
            p = new T.Vector3(...beside(o, 0.6 * k, 0.1));
          shards.chips(p, new T.Vector3(-sin(o.yaw), 0.5, -cos(o.yaw)), press > 0.3 ? 3 : 1, [[2.8, 1.9, 0.8], [2.6, 1.1, 0.3]], 3.4);
        }
      }
      if (riding && where < CREST) chain += dt * speed;
      winch.forEach((w) => (w.rotation.x = -chain * 1.3));
      for (const w of switches.values()) {
        w.at += dt;
        const pulse = 0.65 + 0.35 * sin(w.at * 13);
        w.lamp.emissive.set({ wait: 0x3a2606, live: 0xffa21f, good: 0x3fe0ff, bad: 0xff2a1a }[w.mood]);
        w.lamp.emissiveIntensity = w.mood === 'live' ? 2.4 * pulse : w.mood === 'wait' ? 1 : 1.9;
        const to = ['good', 'bad'].includes(w.mood) ? -w.from : w.from;
        w.lever.rotation.z += (to - w.lever.rotation.z) * (1 - exp(-16 * dt));
      }
      if (cast) {
        // 甩出去、咬住、收回來。
        cast.t += dt;
        const k = cast.t < 0.13 ? smooth(cast.t / 0.13) : cast.t < 0.24 ? 1 : 1 - smooth((cast.t - 0.24) / 0.2),
          hand = this.berth('hero').add({ x: 0, y: 1.25, z: 0 }),
          end = hand.clone().lerp(cast.to, k);
        claw.visible = k > 0.02 && hand.distanceTo(cast.to) < 24;
        claw.position.copy(hand);
        claw.quaternion.setFromUnitVectors(Y, end.clone().sub(hand).normalize());
        claw.userData.rope.scale.y = claw.userData.grip.position.y = hand.distanceTo(end);
        if (cast.t > 0.44) ((cast = null), (claw.visible = false));
      }
      for (const n of nails) {
        n.m.visible = !!(n.e || n.off);
        if (n.e && run && target) {
          // 從軌枕上拔出來，先懸在半空轉向人，最後半秒射過來。
          const eta = max(0, run.eta(n.e)),
            k = clamp(1 - eta / 1.25),
            hang = n.from.clone().add({ x: 0, y: 1.7 * smooth(k / 0.45), z: 0 }),
            dash = smooth((k - 0.55) / 0.45) ** 1.6;
          n.m.position.lerpVectors(hang, target, dash);
          const way = target.clone().sub(hang).normalize();
          n.m.quaternion.setFromUnitVectors(Y, way.negate());
          n.m.rotateY(clock.value * 24);
          if (dash > 0.02) embers.flame(n.m.position.x, n.m.position.y - 0.2, n.m.position.z, 0.5, 0.18, { tone: 1 });
        } else if (n.off) {
          n.off.t += dt;
          n.off.v.y -= 15 * dt;
          n.m.position.addScaledVector(n.off.v, dt);
          n.m.rotateX(dt * 14);
          if (n.off.t > 1.2) n.off = null;
        } else n.e = null;
      }
      if (open && crash < 3) {
        const was = crash;
        crash += dt;
        astir = true;
        if (was < 0.8 && crash >= 0.8) embers.slam(fallen.x, -fallen.r, 5, false), (thump = 1);
      }
      swing();
      const close = hypot(spotOf(doorway.x, doorway.r).x - eye.x, spotOf(doorway.x, doorway.r).z - eye.z);
      glowing.value += ((open ? 1 : 0.4) - glowing.value) * (1 - exp(-2 * dt));
      if (close < 90) {
        astir = true;
        // 老龍打呼：每六秒從門縫和煙囪推出一口熱氣。
        const was = snore;
        snore = (snore + dt) % 6;
        if (asleep && snore < 1.8 && Math.floor(was * 14) !== Math.floor(snore * 14)) {
          const y = railAt(LENGTH).y;
          embers.puff(doorway.x - 0.9, y + 0.5 + Math.random() * 0.4, -doorway.r + (Math.random() - 0.5) * 5, 1.2, 1.5, { vx: -2.4 - Math.random(), vy: 0.5, vz: (Math.random() - 0.5) * 1.2, grow: 2 });
        }
        if (Math.random() < dt * 5) for (const k of [-1, 1]) embers.puff(doorway.x + 3.5, railAt(LENGTH).y + 18.2, -doorway.r + k * (w2 + 1.9), 1.6, 3.2, { vx: 1, vy: 2, vz: 0.4, grow: 2.1, tone: 0.55 });
      }
      return astir;
    },
    hide() {
      root.visible = stage.visible = false;
      if (lure) lure.g.visible = false;
      scenery.revision++;
    },
    dispose() {
      stage.traverse((m) => m.isMesh && !m.isInstancedMesh && (m.geometry.dispose(), m.material.dispose()));
      for (const g of [root, stage, lure?.g]) g?.removeFromParent();
    },
  };
}
