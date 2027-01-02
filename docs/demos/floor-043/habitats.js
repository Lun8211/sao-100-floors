import { basins } from './relief.js';
import { occupy } from './footprint.js';
import { limb, spreadRoots, fern } from './understory.js';
import { spray, green } from './grove.js';
import {
  T,
  pi,
  tau,
  sin,
  cos,
  random,
  group,
  mesh,
  Batch,
  leaf,
  ball,
  round,
  wood,
  matte,
} from './kit.js';
import { tower, step, point } from './layout.js';

import { clock } from './field-events.js';
import { strata } from './frontier.js';
import { cobble } from './crag.js';
import { apart } from './apart.js';
import { noise, time, underMoon } from './sky.js';

// 每個三角區的形心與塔心等距。水面留空，波峰只在塔基之外生成。
export const biomes = [
  ['金 · 斷金礦脈', 'Ore seam', '晶簇崩裂', 'Fracture', basins[0]],
  ['水 · 斜岸潮湧', 'Tidal surge', '湧潮斷木', 'Surf & flotsam', basins[1]],
  ['木 · 巨木林隙', 'Canopy break', '折木壓草', 'Windthrow', basins[2]],
  ['火 · 熔殼裂隙', 'Lava fissure', '熔殼開裂', 'Rupture', basins[3]],
  ['土 · 風蝕階地', 'Terraces', '階壁坍塌', 'Collapse', basins[4]],
];
export const habitatIds = biomes.map((_, i) => 'W0' + (i + 1));
export const state = biomes.map(() => ({
  power: 0,
  goal: 0,
  damage: new Map(),
  progress: new Map(),
  expires: new Map(),
  revision: 0,
}));
export const tideState = { value: 0 };
export function activate(i, strength, animate) {
  if (!Number.isInteger(i) || i < 0 || i > 4 || !Number.isFinite(strength)) return false;
  const s = state[i];
  if (s.damage.size) {
    s.damage.clear();
    s.expires.clear();
    s.progress.clear();
    s.revision++;
  }
  s.goal = T.MathUtils.clamp(strength, 0, 1);
  if (!animate) s.power = s.goal;
  return true;
}
export function rise(dt, i) {
  const s = state[i];
  if (!s) return false;
  let moved = false;
  for (const [k, f] of s.progress) {
    if (f < 1 && !(clock.value > s.expires.get(k) - 4)) {
      s.progress.set(k, Math.min(1, f + dt * 1.24));
      moved = true;
      if (s.progress.get(k) === 1) s.revision++;
    }
  }
  if (s.power === s.goal) return moved;
  s.power += T.MathUtils.clamp(s.goal - s.power, -dt * 0.65, dt * 0.65);
  return true;
}
const smooth = (p) => {
  p = T.MathUtils.clamp(p, 0, 1);
  return p * p * (3 - 2 * p);
};
const darkRock = 0x685456;
function crystal() {
  const geometry = new T.CylinderGeometry(0.38, 0.91, 1, 6, 3);
  const p = geometry.attributes.position;
  for (let j = 0; j < p.count; j++) {
    const y = p.getY(j),
      x = p.getX(j);
    p.setY(j, y + (0.5 + y) * x * 0.47);
  }
  geometry.computeVertexNormals();
  return geometry;
}
const shard = crystal(),
  ore = strata(0, true),
  clay = strata(4, true),
  bark = strata(2, true);
export const basalt = strata(3, true);
// 對相同座標使用相同位移，避免非索引網格在崩落時沿三角形邊緣開縫。
function weathered(detail, terrace) {
  const geo = new T.IcosahedronGeometry(1, detail),
    p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const flint =
      0.084 * sin(14 * x + 7 * y + z * 8) +
      0.063 * cos(18 * z - 11 * x + 3 * y) +
      0.048 * sin(37 * z + 27 * y + 18 * x);
    const lip = terrace ? 0.124 * sin(y * 27 + 0.71 * sin(4 * z)) : 0.045 * cos(9 * y + 14 * x);
    const radius = 1 + flint + lip;
    const flat = terrace ? Math.sign(y) * Math.pow(Math.abs(y), 0.7) : y;
    p.setXYZ(
      i,
      x * radius + 0.14 * y,
      flat * (0.94 + flint * 0.49) + 0.064 * sin(6 * x + 3 * z),
      z * radius,
    );
  }
  geo.computeVertexNormals();
  return geo;
}
const bedrock = weathered(2, false),
  butte = weathered(6, true),
  scree = weathered(1, false),
  // 火境的石頭：玄武岩塊，大的當底，小的散在旁邊。
  boulder = cobble(71, 4),
  chip = cobble(83, 2);
const golds = [0xdd9321, 0xe0af4f, 0xffce68, 0xbf7e29];
const greens = [0x729530, 0x467432, 0x35551a, 0x839a32, 0x23512b];
const blades = new T.SphereGeometry(1, 6, 4);
const bole = new T.CylinderGeometry(0.57, 1.18, 1, 17, 11);
const bp = bole.attributes.position;
for (let n = 0; n < bp.count; n++) {
  // 接縫兩側雖然 UV 不同，半徑仍須相同。
  const y = bp.getY(n) + 0.5,
    a = Math.atan2(bp.getX(n), bp.getZ(n));
  const s = 1 + 0.11 * sin(a * 5 + y * 2.4) + 0.041 * cos(a * 8 - y * 3.1) + 0.39 * (1 - y) ** 7;
  bp.setXYZ(n, bp.getX(n) * s + 0.34 * sin(y * 3), y - 0.5, bp.getZ(n) * s);
}
bole.computeVertexNormals();
function tree(b, h, width, rand) {
  b.add(bole, bark, 0x916743, 0, h * 0.49, 0, width, h, width);
  // 以枝幹局部位置放置薄菌蓋，倒伏後仍貼附樹身。
  for (let n = 0; n < 11; n++) {
    const a = n * 0.38 + width * 7.8,
      y = 0.48 + 0.22 * n;
    const f = 0.01 + y / h,
      rad =
        width *
        (1.18 - 0.61 * f) *
        (1 + 0.11 * sin(a * 5 + f * 2.4) + 0.041 * cos(a * 8 - f * 3.1) + 0.39 * (1 - f) ** 7);
    const x = rad * sin(a) + width * 0.34 * sin(3 * f),
      z = rad * cos(a),
      w = 0.11 + 0.087 * cos(a * 2) ** 2;
    b.add(blades, matte, 0xe5c285, x, y, z, w, 0.031, w * 0.87, a, 0.09);
    b.add(blades, matte, 0x9e5a24, x, y + 0.024, z, w * 0.93, 0.041, w * 0.81, a, 0.092);
  }
  for (let j = 0; j < 10; j++) {
    const a = j * 2.399,
      d = h * (0.11 + 0.086 * rand()),
      y = h * (0.42 + 0.058 * j),
      x = d * sin(a),
      z = d * cos(a);
    limb(b, bark, 0x64412c, [0, y * 0.87, 0], [x, y, z], width * 0.19);
    for (let k = 0; k < 17; k++) {
      const r = rand() * d * 0.66,
        f = rand() * tau,
        w = 0.36 + rand() * 0.94;
      b.add(
        spray,
        green,
        k % 2 ? 0xcecd86 : 0x97b667,
        x + r * sin(f),
        y + rand() * 1.67,
        z + r * cos(f),
        w * 2.16,
        w * 1.94,
        w * 1.29,
        rand() * tau,
        rand() * 2.1 - 0.71,
        k,
      );
    }
  }
}
// 主景以塔的距離為中心，換成該境的位置再登記。
// 打碎、折斷以後 gone 為真，那裡就走得過去。
function block(i, geo, at, part = -1) {
  const [x, y, z, ...rest] = at,
    o = occupy(i, geo, biomes[i][4], x, y + biomes[i][4], z - tower, ...rest);
  if (o && part >= 0) o.gone = () => state[i].damage.has(part);
}
// 轉過 a、擺在 (x, z) 的群組裡的一塊。
const inside = (a, x, z, [u, y, v, w, h, d, ry = 0, ...rest]) => [x + u * cos(a) + v * sin(a), y, z - u * sin(a) + v * cos(a), w, h, d, ry + a, ...rest];
function livingGround(root, rand, callbacks) {
  const b = new Batch(),
    staticTrees = new Batch();
  for (let j = 0; j < 34; j++) {
    const a = j * 2.4,
      x = rand() * 55 - 27,
      z = rand() * 47 - 32;
    if (Math.abs(x - 4 * sin(z * 0.24)) < 9 || (Math.abs(x) < 10 && z > 0)) continue;
    const transform = new T.Matrix4().makeRotationY(a).setPosition(x, -0.36, z);
    const tall = 17 + rand() * 22,
      wide = 1.43 + rand() * 1.9;
    tree(b, tall, wide, rand);
    block(2, bole, inside(a, x, z, [0, tall * 0.49 - 0.36, 0, wide, tall, wide]));
    for (const { geo, mat, items } of b.data.values()) {
      const list = staticTrees.rows(geo, mat);
      for (const item of items) {
        item[0].premultiply(transform);
        list.push(item);
      }
    }
    b.data.clear();
  }
  staticTrees.finish(root);
  for (let j = 0; j < 8; j++) {
    const z = 11 - j * 3.75 + rand(),
      x = (j % 2 ? 1 : -1) * (3.7 + rand() * 4) + 1.7 * sin(z * 0.3),
      a = (j % 2 ? -1 : 1) * 1.35 + 0.18 * rand();
    if (z > 10 && Math.abs(x) < 4.2) continue;
    const foot = group(root, a, x, 0, z),
      hinge = group(foot, 0, 0, 0.78, 0),
      grass = group(foot);
    const width = 0.52 + 0.49 * rand();
    const stump = [0, 0.33, 0, width * 1.3, 1.04, width * 1.3];
    b.add(bole, bark, 0x6e482d, ...stump);
    block(2, bole, inside(a, x, z, stump));
    b.add(round, matte, 0xc09460, 0, 0.862, 0, width * 0.78, 0.061, width * 0.78);
    spreadRoots(b, bark, 0, 0, 0, width * 0.56, j);
    b.finish(foot);
    tree(b, 11 + 4 * rand(), width, rand);
    b.finish(hinge);
    for (let k = 0; k < 34; k++)
      fern(b, rand() * 8 - 4, 0, rand() * 9 - 6, 0.36 + rand() * 0.87, rand() * 6);
    for (let k = 0; k < 55; k++)
      b.add(
        spray,
        green,
        k % 3 ? 0xcdd499 : 0xacb469,
        rand() * 10 - 5,
        0.57,
        rand() * 10 - 4,
        2.05,
        1.64,
        1.1,
        k,
        0.76 * sin(k * 0.3),
        0.47 * cos(k * 0.7),
      );
    b.finish(grass, false);
    foot.userData.part = callbacks.length;
    callbacks.push(
      Object.assign(
        (p) => {
          const f = smooth((p - 0.051 * j) * 1.73);
          hinge.position.y = 0.78 + 0.39 * sin(f * pi) - 0.13 * f;
          hinge.rotation.x = (j % 3 === 1 ? -0.72 : 1) * 1.564 * f;
          hinge.rotation.z = 0.18 * sin(j) * f;
          grass.scale.y = 1 - 0.938 * f;
        },
        { x, z },
      ),
    );
  }
  // 讓視線在彎曲的林徑後消失，以幾列粗細不一的樹木接上遠景。
  for (let j = 0; j < 27; j++) {
    const x = rand() * 49 - 25,
      z = -19 - rand() * 14;
    const width = 0.32 + 1.42 * rand();
    const trunk = [x, 10.8, z, width, 25, width, j, 0.093 * sin(j), 0.064 * cos(j)];
    b.add(bole, bark, 0x8c6245, ...trunk);
    block(2, bole, trunk);
    for (let k = 0; k < 17; k++) {
      const t = rand() * tau,
        r = rand() * 2.4;
      b.add(
        spray,
        green,
        k % 3 ? 0xb0cc79 : 0x728f46,
        x + r * sin(t),
        0.58 + rand() * 3.3,
        z + r * cos(t),
        3.4,
        3.32,
        2.6,
        t,
        0.57 * sin(j),
        k,
      );
    }
  }
  for (let j = 0; j < 1400; j++) {
    const x = rand() * 43 - 21,
      z = rand() * 42 - 24;
    b.add(leaf, matte, j % 3 ? 0x60512a : 0x927338, x, 0.039, z, 0.085, 0.012, 0.205, rand() * 6);
  }
  b.finish(root, false);
}
// 浮木順著斜向潮線分布，避開石階。受浪後樹枝折斷，分流並繼續隨水起伏。
function driftwood(root, callbacks) {
  const rng = random(327),
    b = new Batch();
  for (let j = 0; j < 9; j++) {
    const x = j === 3 ? -3.2 : -43 + 12.6 * j + 3 * rng(),
      z = j === 3 ? 125.8 : 120 + x * 0.29 + 9 * sin(j * 2) + rng() * 6;
    const g = group(root, 1.2 + 1.13 * rng(), x, 0, z);
    const len = 3 + rng() * 4,
      thick = 0.23 + 0.23 * rng(),
      bits = [];
    for (let k = 0; k < 3; k++) {
      const p = group(g, 0, 0, 0, (len * (k - 1)) / 3);
      bits.push(p);
      b.add(round, bark, 0xaa8157, 0, 0, 0, thick, len * 0.345, thick, 0, Math.PI / 2);
      for (let s = 0; s < 3; s++)
        limb(
          b,
          bark,
          0x987553,
          [0, 0, 0],
          [(s % 2 ? 1 : -1) * (0.5 + rng()), rng() * 0.67, 0.59],
          thick * 0.34,
        );
      for (let s = 0; s < 4; s++)
        b.add(
          blades,
          matte,
          0xe4f1e6,
          (s % 2 ? 1 : -1) * thick,
          0.055,
          ((rng() - 0.5) * len) / 3,
          0.09,
          0.039,
          0.34,
        );
      b.finish(p, false);
    }
    g.userData.part = callbacks.length;
    callbacks.push(
      Object.assign(
        (p) => {
          const f = smooth(p * 1.5 - j * 0.051),
            t = time.value;
          g.position.y = 0.15 + 0.142 * sin(1.51 * t + j) + 0.68 * sin(f * pi);
          g.rotation.x = 0.065 * cos(j + 1.12 * t);
          bits.forEach((bit, k) => {
            bit.position.z = ((len * (k - 1)) / 3) * (1 + f * 0.48);
            bit.position.x = f * ((k - 1) * 2.4 + 1.42 * cos(j * 3 + k)) + 0.31 * f * sin(t + j + k);
            bit.rotation.y = f * sin(k + 1 + j) * 1.36;
            bit.rotation.z = f * (k + 1) * 0.63;
          });
        },
        { x, z },
      ),
    );
  }
}
function tide(root, rand, callbacks) {
  driftwood(root, callbacks);
  const crest = underMoon({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { force: tideState },
    vertexShader: `
 uniform float force; varying vec2 flow;
 void main(){
 float u=position.x,d=position.y;
 float x=u*47.-23.;
 float taper=1.-smoothstep(24.,137.,abs(x+32.));
 float drift=x*.19+sin(x*.086)*4.3+sin(x*.43)*.84;
 float z=93.+(1.-force)*28.+(d-.5)*32.+drift;
 float breakHeight=.68+.26*sin(.182*x+force*2.6)+.18*cos(.43*x)+.089*sin(1.9*x);
 float y=.08+taper*force*7.1*pow(max(0.,sin(d*3.14159)),4.)*breakHeight;
 flow=vec2(u,d);gl_Position=projectionMatrix*modelViewMatrix*vec4(x,y,z-y*(.59+.44*sin(.39*x)),1.);
 }`,
    fragmentShader: `varying vec2 flow;uniform float force;
 ${noise}
 void main(){
 float f=fbm(flow*vec2(39.,12.)+3.*force);
 float cap=smoothstep(.43,.91,f+.24*sin(flow.y*3.14159)+.11*sin(flow.x*47.));
 vec3 col=mix(vec3(.036,.32,.44),vec3(.96,1.,1.),cap*cap);
 gl_FragColor=vec4(col,force*(1.-smoothstep(24.,137.,abs(flow.x*47.+9.)))*pow(max(0.,sin(flow.y*3.14159)),1.31)*.97);
 }`,
  });
  const geo = new T.PlaneGeometry(tau, 1, 540, 27);
  geo.translate(0, 0.5, 0);
  const breaker = mesh(root, geo, crest);
  breaker.frustumCulled = false;
  const spray = group(root),
    b = new Batch();
  for (let j = 0; j < 2540; j++) {
    const x = rand() * 158 - 112,
      w = 0.046 + rand() ** 3 * 0.23,
      z = x * 0.19 + sin(x * 0.086) * 4.3 + sin(x * 0.43) * 0.84 + rand() * 5 - 5;
    b.add(
      leaf,
      matte,
      0xe7f8ff,
      x,
      (4.2 + rand() ** 2 * 4.79) *
        Math.min(1, 1.46 - Math.abs(x + 32) / 83) *
        (0.85 + 0.28 * sin(0.182 * x + 2.6) + 0.17 * cos(0.43 * x)),
      z,
      w,
      w * (1 + rand()),
      w,
      rand() * tau,
    );
  }
  b.finish(spray, false);
  callbacks.push((p) => {
    tideState.value = p;
    breaker.visible = p > 0.001;
    spray.visible = p > 0.13;
    spray.position.z = 93 + (1 - p) * 28;
    spray.scale.y = Math.max(0.001, p);
  });
}
function mineral(root, i, rand, callbacks) {
  const b = new Batch(),
    isOre = i === 0,
    hot = i === 3,
    material = hot ? basalt : isOre ? ore : clay;
  const color = () =>
    hot
      ? darkRock
      : isOre
        ? golds[Math.floor(rand() * 4)]
        : [0xd6874c, 0x995532, 0xc27a4b, 0xb15d32][Math.floor(rand() * 4)];
  for (let n = 0; n < 18; n++) {
    const a = n * 2.41,
      z = 13 - rand() * 44,
      x = (n % 3 ? 1 : -1) * (15 + rand() * 12) + sin(z * 0.22) * 4;
    if (z > 14 && Math.abs(x) < 14) continue;
    for (let k = 0; k < 8; k++) {
      const h = hot ? 1 + rand() * 4 : 2 + rand() * 12,
        w = 1 + rand() * 5;
      const cx = x + rand() * 3,
        cz = z + rand() * 3,
        rx = rand() * 0.24,
        sz = rand() * 0.23;
      const at = [cx, h * 0.12 - 1, cz, w, h, w * 0.85, a, rx, sz];
      b.add(hot ? boulder : butte, material, color(), ...at);
      block(i, hot ? boulder : butte, at);
    }
  }
  const talus = random(195 + i);
  for (let j = 0; j < 580; j++) {
    const z = talus() * 48 - 29,
      side = j % 2 ? 1 : -1;
    const x = side * (6 + talus() ** 0.64 * 14) + sin(z * 0.31) * 2.5;
    const w = 0.045 + talus() ** 3 * 0.73;
    const at = [
      x,
      w * 0.18,
      z,
      w,
      w * 0.6,
      w * 1.1,
      talus() * 6,
      0.14,
      0.2,
    ];
    b.add(hot ? chip : scree, material, hot ? 0x4b4040 : isOre ? 0xb78852 : 0xa75f36, ...at);
    if (w > 0.4) block(i, hot ? chip : scree, at);
  }
  b.finish(root);
  for (let n = 0; n < (hot ? 38 : 12); n++) {
    const s = n % 2 ? 1 : -1;
    const z = hot ? 15 - n * 0.89 + rand() * 2 : 11 - n * 2.61 + rand() * 2.46;
    const x = hot
      ? 3.1 * sin(z * 0.36) + z * 0.28 + s * (rand() * 3 + 3.4)
      : isOre
        ? n === 2
          ? -4.32
          : s * (rand() * 3 + 5.51) + z * 0.18 + 2.2 * cos(0.39 * z)
        : s * (5.4 + rand() * 3.71) + 3.81 * sin(z * 0.17);
    const a = hot ? 0.37 + rand() * 0.5 : 1.26 + 0.31 * rand();
    // 還沒打碎的那一塊擋路，碎了就不擋。
    const part = callbacks.length,
      whole = (geo, mat, tint, ...at) => {
        b.add(geo, mat, tint, ...at);
        block(i, geo, inside(a, x, z, at), part);
      };
    const g = group(root, a, x, 0, z),
      fallen = group(g),
      upright = group(g);
    const seed = Math.max(0, (12 - z) * 0.012 + rand() * 0.08);
    if (isOre) {
      for (let j = 0; j < 12; j++) {
        const h = 1 + rand() ** 2 * 7;
        whole(
          shard,
          ore,
          color(),
          rand() * 3 - 1.5,
          h * 0.44,
          rand() * 3 - 1.5,
          0.54 + rand(),
          h,
          0.86,
          rand() * 6,
          rand() * 0.47 - 0.22,
          rand() * 0.81 - 0.4,
        );
      }
    } else if (hot) {
      whole(boulder, basalt, 0x5a4c4b, 0, 0.42, 0, 2.77, 1.02, 2.46, a, 0.03);
      for (let j = 0; j < 9; j++)
        whole(boulder, basalt, 0x6b5a56, rand() * 3 - 1.5, 1.04, rand() * 2 - 1, 0.62, 0.36, 0.56, j);
    } else {
      const layers = 3 + ((n * 7) % 5),
        thickness = 0.55 + 0.27 * sin(n * 3.78);
      for (let j = 0; j < layers; j++) {
        const w = 2.46 - 0.13 * j + 0.68 * sin(n * 8.41);
        whole(
          j % 3 ? bedrock : butte,
          clay,
          color(),
          0.28 * sin(j + n) + 0.22 * j * cos(n),
          0.19 + j * thickness,
          0.31 * cos(j * 3.13 + n),
          w + 0.35 * sin(j * 3.4),
          thickness * (0.86 + 0.31 * cos(n + 2 * j)),
          1.64 + 0.41 * cos(n * j),
          rand() * 0.86,
          0.14 * sin(j),
          0.19 * sin(n * 2.74),
        );
      }
    }
    b.finish(upright);
    for (let j = 0; j < 35; j++) {
      const w = 0.09 + rand() ** 3 * 0.91;
      b.add(
        hot ? chip : scree,
        material,
        color(),
        rand() * 5.6 - 2.8,
        w * 0.39,
        rand() * 5 - 3.31,
        w,
        0.66 * w,
        w * 1.2,
        rand() * 6,
        rand(),
        rand(),
      );
    }
    b.finish(fallen);
    // 每片碎屑從破口拋出並落在原先生成的碎石床。以進度計算，允許倒放與復原。
    const rubble = fallen.children[0],
      dest = [],
      tmp = new T.Object3D(),
      dust = random(n + 152);
    for (let j = 0; j < rubble.count; j++) {
      const m = new T.Matrix4();
      rubble.getMatrixAt(j, m);
      const pos = new T.Vector3(),
        q = new T.Quaternion(),
        scale = new T.Vector3();
      m.decompose(pos, q, scale);
      dest.push({
        pos,
        q,
        scale,
        delay: dust() * 0.22,
        arc: (hot ? 0.61 : 1.1) + dust() * (isOre ? 3 : 1.56),
      });
    }
    let last = -1;
    g.userData.part = callbacks.length;
    callbacks.push(
      Object.assign(
        (p) => {
          const f = smooth((p - seed) * 2);
          fallen.visible = f > 0.02;
          if (last !== f && fallen.visible) {
            dest.forEach(({ pos, q, scale, delay, arc }, k) => {
              const t = T.MathUtils.clamp((f - delay) / (1 - delay), 0, 1);
              tmp.position.copy(pos).multiplyScalar(0.23 + 0.77 * t);
              tmp.position.y = pos.y + (1 - t) * (hot ? 0.88 : 1.85) + arc * 4 * t * (1 - t);
              tmp.scale.copy(scale).multiplyScalar(0.3 + 0.7 * smooth(t * 6));
              tmp.quaternion.copy(q);
              tmp.rotateX(6 * (1 - t));
              tmp.rotateZ((k % 7) * (1 - t));
              tmp.updateMatrix();
              rubble.setMatrixAt(k, tmp.matrix);
            });
            rubble.instanceMatrix.needsUpdate = true;
            rubble.computeBoundingSphere();
            last = f;
          }
          upright.visible = f < 0.998;
          upright.rotation.z = (n % 2 ? 1 : -1) * f * 0.79;
          upright.position.y = -f * (hot ? 2 : 2.7);
          upright.scale.y = 1 - 0.83 * f;
        },
        { x, z },
      ),
    );
  }
  if (hot) {
    const vents = group(root);
    const glow = new T.MeshBasicMaterial({ color: new T.Color(3.2, 0.31, 0.024) });
    for (let j = 0; j < 870; j++) {
      const z = rand() * 29 - 18,
        x = 3.1 * sin(z * 0.36) + z * 0.28 + rand() * 4 - 2,
        w = 0.012 + rand() * 0.062;
      b.add(leaf, glow, 0xffc270, x, rand() ** 2 * 7, z, w, w * 2, w);
    }
    b.finish(vents, false);
    callbacks.push((p) => {
      vents.visible = p > 0.03;
      vents.scale.y = p;
    });
  }
}
export function habitats(scene) {
  const sites = new Map();
  const update = (p, selected) => {
    for (const [i, meta] of biomes.entries()) {
      const [x, y, z] = point(i * step, tower, 0, meta[4]);
      const near = selected === i || (Math.hypot(x - p.x, z - p.z) < (i === 1 ? 216 : 126) && p.y < 180);
      if (near && !sites.has(i)) {
        const root = group(scene, -i * step, x, y, z),
          rand = random(1254 + i),
          callbacks = [];
        if (i === 1) tide(root, rand, callbacks);
        else if (i === 2) livingGround(root, rand, callbacks);
        else mineral(root, i, rand, callbacks);
        apart(root);
        sites.set(i, { root, callbacks });
      }
      const site = sites.get(i);
      if (!site) continue;
      site.root.visible = near;
      if (near) {
        const s = state[i];
        for (const [k, end] of s.expires) {
          if (clock.value >= end) {
            s.expires.delete(k);
            s.damage.delete(k);
            s.progress.delete(k);
            s.revision++;
          } else if (clock.value > end - 4) s.progress.set(k, smooth((end - clock.value) / 4));
        }
      }
      if (near)
        site.callbacks.forEach((fn, k) =>
          fn(Math.max(state[i].power, state[i].progress.get(k) ?? state[i].damage.get(k) ?? 0)),
        );
    }
  };

  // 局部形變以實際樹幹或岩塊為單位。與全場預覽分離，跨機位保留。
  update.parts = (id) => {
    const i = habitatIds.indexOf(id),
      site = sites.get(i);
    if (!site) return [];
    return site.callbacks.flatMap(({ x, z }, k) => {
      if (!Number.isFinite(x)) return [];
      const [east, y, south] = point(step * i, tower - z, x, biomes[i][4]);
      return [{ x: east, y, z: south, broken: !!state[i].damage.get(k) }];
    });
  };
  update.at = (id, hit, animate) => {
    const i = habitatIds.indexOf(id),
      site = sites.get(i);
    if (!site || !hit) return 0;
    const { x, z, radius = 3 } = hit;
    if (![x, z, radius].every(Number.isFinite) || radius <= 0 || radius > 30) return 0;
    const local = site.root.worldToLocal(new T.Vector3(x, 0, z));
    let count = 0;
    site.callbacks.forEach((part, k) => {
      if (Math.hypot(part.x - local.x, part.z - local.z) <= radius && !state[i].damage.has(k)) {
        state[i].damage.set(k, 1);
        state[i].expires.set(k, clock.value + [41, 27, 48, 33, 44][i]);
        if (animate) state[i].progress.set(k, 0);
        count++;
      }
    });
    if (count) state[i].revision++;
    return count;
  };
  update.pick = (i, camera, x, y, animate) => {
    const site = sites.get(i);
    if (!site) return false;
    const ray = new T.Raycaster();
    ray.setFromCamera({ x, y }, camera);
    const hits = ray.intersectObjects(
      site.root.children.filter((o) => o.userData.part !== undefined),
      true,
    );
    for (const hit of hits) {
      let o = hit.object;
      while (o && o.userData.part === undefined) o = o.parent;
      if (!o || !hit.object.visible || state[i].damage.has(o.userData.part)) continue;
      state[i].damage.set(o.userData.part, 1);
      state[i].expires.set(o.userData.part, clock.value + [41, 27, 48, 33, 44][i]);
      if (animate) state[i].progress.set(o.userData.part, 0);
      state[i].revision++;
      return true;
    }
    return false;
  };
  return update;
}
