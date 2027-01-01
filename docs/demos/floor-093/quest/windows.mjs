// 第 2 章的四扇窗：凸出街面的窗台，前緣刻著記號，上面放一盞花燈。布蘭特家那一扇後面有一間小房間，換鏡頭進去才看得到。
// 位置在 street-map.mjs；記號在 marks.mjs；燈在 models/flower-lamp.mjs。
import * as THREE from 'three';
import { at, canvas, merge } from '../core/build.mjs';
import { tile } from '../core/tile.mjs';
import { buildLamp, buildLamps } from '../models/flower-lamp.mjs';
import { MARKS } from './marks.mjs';
import { PI, sin, cos } from '../core/math.mjs';

export const SILL = 1.06; // 窗台面離這扇窗的底多高
const STEEL = '#2a3040',
  EDGE = '#4a5468',
  OAK = '#4a3b30',
  PALE = '#937a60', // 常被手摸到、磨亮的木頭：刻痕在暗處也看得清楚
  SNOW = '#c9d6e6',
  // 燈的底座到提環有多高（flower-lamp.mjs，R 0.062，放大 1.3 倍）
  BIG = 1.3,
  RING = 0.195 * BIG,
  OUT = 0.13, // 整面石牆凸出原本的牆幾公尺
  DEEP = 0.62; // 二樓那一扇是凸窗，裡面站得下一個人

// 房子上的窗是畫上去的。這一扇要真的能放燈，所以在門框和牆角之間砌一片凸出來的石牆，把底下那一扇蓋住
// spot：scene/house-front.mjs 的一塊牆 { wide 多寬, y0 從哪一層樓的地面開始, high 一層樓多高 }。回傳 [石牆, 邊框的零件]
function bay(env, { wide, y0, high, oriel = false }, y) {
  const out = oriel ? DEEP : OUT,
    bottom = y0 - y,
    map = tile('wall'),
    stone = new THREE.MeshStandardMaterial({ map, color: map ? '#c4c8d6' : '#2b3144', roughness: 0.86, metalness: 0.08, envMap: env, envMapIntensity: 0.5 }),
    front = new THREE.Shape([new THREE.Vector2(-wide / 2, bottom), new THREE.Vector2(wide / 2, bottom), new THREE.Vector2(wide / 2, bottom + high), new THREE.Vector2(-wide / 2, bottom + high)]),
    list = [];
  // 凸窗的正面真的開一個洞，看得到裡面的人
  if (oriel) front.holes.push(new THREE.Path(lancet(1.24, 1.06, 0.58).getPoints(8).map(p => p.setY(p.y + SILL))));
  const g = new THREE.ShapeGeometry(front, 8),
    skin = geo => {
      // 和房子同一種石牆，一張圖鋪 3.2 公尺
      const p = geo.attributes.position,
        uv = geo.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + p.getZ(i)) / 3.2, (p.getY(i) - bottom) / 3.2);
      return geo;
    },
    walls = [skin(g)];
  if (oriel) for (const s of [-1, 1]) walls.push(skin(new THREE.PlaneGeometry(out, high).rotateY((s * PI) / 2).translate((s * wide) / 2, bottom + high / 2, -out / 2)));
  const wall = new THREE.Group();
  wall.name = 'quest-window.wall';
  for (const w of walls) wall.add(new THREE.Mesh(w, stone));
  for (const s of [-1, 1]) list.push({ g: new THREE.BoxGeometry(0.16, high, oriel ? 0.12 : out + 0.05), m: at(s * (wide / 2 - 0.06), bottom + high / 2, oriel ? -0.02 : -out / 2 + 0.02), c: STEEL });
  list.push({ g: new THREE.BoxGeometry(wide + 0.1, 0.15, out + 0.12), m: at(0, bottom + high - 0.05, -out / 2 + 0.06), c: EDGE });
  list.push({ g: new THREE.BoxGeometry(wide + 0.1, 0.03, out + 0.1), m: at(0, bottom + high + 0.04, -out / 2 + 0.08), c: SNOW });
  if (oriel) {
    // 底板、三根托架，還有裡面那一面牆
    list.push({ g: new THREE.BoxGeometry(wide + 0.06, 0.16, out + 0.06), m: at(0, bottom - 0.04, -out / 2 + 0.03), c: EDGE });
    for (const x of [-0.94, 0, 0.94]) list.push({ g: new THREE.BoxGeometry(0.13, 0.13, out * 1.25), m: at(x, bottom - 0.36, -out / 2, 0.72), c: STEEL });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(wide - 0.1, high), new THREE.MeshBasicMaterial({ color: '#0f1526' }));
    back.position.set(0, bottom + high / 2, -out + 0.13); // 原本的牆上有凸出來的石條，要蓋過去
    wall.add(back);
  }
  return [wall, list];
}
// 掛上去的位置：貼著牆，往外凸出來
function mount(root, { x, z, ry, y = 0, oriel }) {
  const out = oriel ? DEEP : OUT;
  root.position.set(x + sin(ry) * out, y, z + cos(ry) * out);
  root.rotation.y = ry;
}

// 菱格鉛條的窗：深藍的晶石冷光，靠近燈的那一塊映著粉
let pane = null;
const glassMap = () =>
  (pane ??= canvas(256, 256, (g, w, h) => {
    const q = g.createLinearGradient(0, 0, 0, h);
    q.addColorStop(0, '#1a2547');
    q.addColorStop(1, '#2c3f78');
    g.fillStyle = q;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) {
      g.fillStyle = `rgba(150,180,255,${0.03 + 0.05 * Math.random()})`;
      g.fillRect(Math.random() * w, Math.random() * h, 22, 22);
    }
    g.strokeStyle = '#0c111c';
    g.lineWidth = 5;
    g.beginPath();
    for (let i = -8; i < 16; i++) {
      g.moveTo(i * 32, 0);
      g.lineTo(i * 32 + 170, h);
      g.moveTo(i * 32, 0);
      g.lineTo(i * 32 - 170, h);
    }
    g.stroke();
  }));
// 刻著記號的木板：畫成凹下去的刻痕，上緣暗、下緣亮
const plate = mark =>
  canvas(256, 128, (g, w, h) => {
    g.fillStyle = PALE;
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 2) {
      g.fillStyle = `rgba(${20 + 40 * Math.abs(sin(y * 0.31))},${16 + 26 * Math.abs(sin(y * 0.31))},12,.22)`;
      g.fillRect(0, y, w, 1 + Math.random());
    }
    const s = 104,
      x0 = w / 2 - s / 2,
      y0 = (h - s) / 2,
      cut = (dx, dy, style, wide) => {
        g.strokeStyle = style;
        g.lineWidth = wide;
        g.lineCap = 'round';
        g.beginPath();
        for (const [a, b, c, d] of MARKS[mark]) {
          g.moveTo(x0 + a * s + dx, y0 + b * s + dy);
          g.lineTo(x0 + c * s + dx, y0 + d * s + dy);
        }
        g.stroke();
      };
    cut(1.5, 2.5, '#d9c1a0', 12);
    cut(0, 0, '#120b07', 11);
  });
// 尖拱的外框：由外框減掉裡面的洞
const lancet = (w, h, top) => {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(-w / 2, h);
  s.quadraticCurveTo(-w / 2, h + top * 0.62, 0, h + top);
  s.quadraticCurveTo(w / 2, h + top * 0.62, w / 2, h);
  s.lineTo(w / 2, 0);
  s.closePath();
  return s;
};

// spot：{ x, z, y（窗的底離地多高）, ry（朝街的方向） }。回傳 { root, lamp, swap(), sill（世界座標）, dispose() }
export function buildWindow({ env, mark, spot, seed = 1, room = false }) {
  const root = new THREE.Group(),
    list = [],
    add = (g, m, c) => list.push({ g, m, c });
  root.name = 'quest-window';
  mount(root, spot);
  const [wall, edges] = bay(env, spot, spot.y ?? 0);
  list.push(...edges);
  // 窗台、底下兩個托架
  add(new THREE.BoxGeometry(1.72, 0.09, 0.56), at(0, SILL - 0.045, 0.26), EDGE);
  add(new THREE.BoxGeometry(1.6, 0.17, 0.05), at(0, SILL - 0.17, 0.5), OAK);
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.11, 0.42, 0.1), at(s * 0.68, SILL - 0.42, 0.1), STEEL);
    add(new THREE.BoxGeometry(0.1, 0.1, 0.42), at(s * 0.68, SILL - 0.25, 0.26, 0.5), STEEL);
  }
  // 尖拱窗框，兩層
  for (const [w, h, top, deep, z, c] of [[1.56, 1.16, 0.74, 0.16, 0, STEEL], [1.36, 1.1, 0.64, 0.1, 0.05, EDGE]]) {
    const s = lancet(w, h, top);
    s.holes.push(lancet(w - 0.2, h - 0.06, top - 0.1));
    add(new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false, curveSegments: 8 }), at(0, SILL, z), c);
  }
  if (!spot.oriel) add(new THREE.BoxGeometry(0.05, 1.5, 0.06), at(0, SILL + 0.72, 0.06), STEEL);
  // 上面一道小雨簷
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(1.06, 0.07, 0.42), at(s * 0.44, SILL + 1.74, 0.16, 0, 0, -s * 0.72), STEEL);
  // 窗台與雨簷上的積霜
  // 扁扁的幾小堆，邊緣是圓的。方塊看起來會像擺了幾張白紙
  for (const [x, z, w, d] of [[-0.66, 0.4, 0.4, 0.2], [-0.42, 0.46, 0.26, 0.11], [0.64, 0.41, 0.42, 0.19], [0.42, 0.47, 0.2, 0.09], [-0.05, 0.475, 0.34, 0.08]])
    add(new THREE.SphereGeometry(0.5, 14, 6).scale(w, 0.045, d), at(x, SILL + 0.001, z, 0, x * 0.4), SNOW);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.98, 0.03, 0.36), at(s * 0.43, SILL + 1.79, 0.17, 0, 0, -s * 0.72), SNOW);
  const body = new THREE.Mesh(merge(list), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.1, envMap: env, envMapIntensity: 0.4 }));
  body.name = 'quest-window.frame';
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(lancet(1.24, 1.06, 0.58), 8), new THREE.MeshBasicMaterial({ map: glassMap() })),
    uv = glass.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.75 + 0.5, uv.getY(i) * 0.75);
  // 只有朝街的那一面：從屋裡看是透明的，看得到窗外
  glass.position.set(0, SILL, 0.045);
  // 凸窗的兩扇窗是打開的，往外推到兩側
  if (spot.oriel) {
    glass.visible = false;
    for (const s of [-1, 1]) {
      const half = new THREE.Shape();
      half.moveTo(0, 0);
      half.lineTo(-s * 0.62, 0);
      half.quadraticCurveTo(-s * 0.62, 1.64, -s * 0.62, 1.64);
      half.quadraticCurveTo(-s * 0.02, 1.42, 0, 1.06);
      half.closePath();
      const leaf = new THREE.Mesh(new THREE.ShapeGeometry(half, 6), new THREE.MeshBasicMaterial({ map: glassMap(), side: THREE.DoubleSide }));
      leaf.position.set(s * 0.64, SILL + 0.01, 0.1);
      leaf.rotation.y = s * 1.95;
      root.add(leaf);
    }
  }
  const carved = plate(mark),
    sign = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), new THREE.MeshStandardMaterial({ map: carved, emissive: '#ffe2c4', emissiveMap: carved, emissiveIntensity: 0.3, roughness: 0.9 }));
  sign.position.set(-0.46, SILL - 0.17, 0.527);
  // 燈：舊的已經暗了，新的等玩家放上來
  const lamp = buildLamp({ env, seed: 10 + seed, metal: null });
  lamp.root.scale.setScalar(BIG);
  lamp.root.position.set(0.14, SILL + RING, 0.34);
  lamp.glow = 0.04;
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloMap(), color: '#ff9cc0', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 }));
  halo.scale.setScalar(1.7);
  halo.position.set(0.14, SILL + 0.12, 0.4);
  root.add(wall, body, glass, sign, lamp.root, halo);
  root.updateMatrixWorld(true);
  const W = {
    root, lamp, spot, mark,
    // 窗台上方燈的位置、記號的位置（世界座標）
    sill: lamp.root.getWorldPosition(new THREE.Vector3()),
    plate: sign.getWorldPosition(new THREE.Vector3()),
    // 從窗的前方算：往外幾公尺、往（面對窗的）右邊幾公尺、離窗底多高 → 世界座標
    from: (out, side, y) => root.localToWorld(new THREE.Vector3(side, y, out)),
    set glow(v) {
      lamp.glow = v;
      halo.material.opacity = 0.5 * v;
      glass.material.color.setRGB(1 + 0.5 * v, 1 + 0.12 * v, 1 + 0.2 * v);
    },
    get glow() {
      return lamp.glow;
    },
    // 離鏡頭幾公尺：遠了看不到燈和記號，再遠整扇不畫。lamp.root 的顯示由換燈的那一段管，這裡只管 parts
    far(d) {
      root.visible = d < 90;
      sign.visible = halo.visible = d < 34;
      lamp.far(d > 34);
    },
    dispose() {
      lamp.dispose();
      halo.material.dispose();
    },
  };
  if (room) root.add((W.room = buildRoom(env)));
  return W;
}
// 露米娜家的窗：全城最亮的一扇。窗台與兩層架子都擺滿花燈，沒有刻記號
export function buildHutWindow({ env, spot }) {
  const root = new THREE.Group(),
    list = [],
    add = (g, m, c) => list.push({ g, m, c });
  root.name = 'lumina-window';
  mount(root, spot);
  const [wall, edges] = bay(env, spot, 0);
  list.push(...edges);
  add(new THREE.BoxGeometry(2.7, 0.1, 0.62), at(0, SILL - 0.05, 0.3), EDGE);
  for (const s of [-1, 1]) {
    add(new THREE.BoxGeometry(0.13, 0.5, 0.12), at(s * 1.12, SILL - 0.5, 0.1), STEEL);
    add(new THREE.BoxGeometry(0.12, 0.12, 0.5), at(s * 1.12, SILL - 0.26, 0.3, 0.5), STEEL);
    add(new THREE.BoxGeometry(0.1, 1.5, 0.3), at(s * 1.24, SILL + 0.7, 0.16), STEEL);
  }
  for (const y of [0.52, 1.02]) add(new THREE.BoxGeometry(2.44, 0.045, 0.26), at(0, SILL + y - 0.023, 0.16), OAK);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(1.72, 0.08, 0.56), at(s * 0.7, SILL + 1.86, 0.24, 0, 0, -s * 0.5), STEEL);
  for (const s of [-1, 1]) add(new THREE.BoxGeometry(1.6, 0.035, 0.48), at(s * 0.69, SILL + 1.915, 0.25, 0, 0, -s * 0.5), SNOW);
  const body = new THREE.Mesh(merge(list), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.1, envMap: env, envMapIntensity: 0.4 })),
    glass = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.5), new THREE.MeshBasicMaterial({ map: glassMap(), color: '#ffd2de' })),
    spots = [];
  glass.position.set(0, SILL + 0.72, 0.03);
  for (const [y, n, z] of [[0, 7, 0.36], [0.52, 6, 0.17], [1.02, 5, 0.17]]) for (let i = 0; i < n; i++) spots.push([(i - (n - 1) / 2) * 0.33 + 0.03 * sin(i * 7 + y * 9), SILL + y, z + 0.04 * sin(i * 5 + y * 3)]);
  // 十八盞燈一次畫完（flower-lamp.mjs 的 buildLamps）
  const lamps = buildLamps({ env, spots }),
    glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloMap(), color: '#ff9cc0', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
  glow.scale.set(4.4, 3.2, 1);
  glow.position.set(0, SILL + 0.6, 0.6);
  root.add(wall, body, glass, lamps.root, glow);
  root.far = d => {
    root.visible = d < 90;
    lamps.root.visible = d < 46;
  };
  return root;
}
// 門框上量身高的刻痕：一年一道，旁邊刻著第幾年。最上面那一道離地 1.12 公尺，孩子已經比它高了
export const TOP_NOTCH = 1.12;
export function buildNotches({ env, spot }) {
  const [w, h] = [0.3, 0.86],
    map = canvas(192, 552, (g, W, H) => {
      g.fillStyle = PALE;
      g.fillRect(0, 0, W, H);
      for (let x = 0; x < W; x += 3) {
        g.fillStyle = `rgba(${18 + 40 * Math.abs(sin(x * 0.23))},${14 + 24 * Math.abs(sin(x * 0.23))},10,.25)`;
        g.fillRect(x, 0, 1 + 2 * Math.random(), H);
      }
      // 從 0.4 公尺量到 1.12 公尺，前幾年長得快。刻痕長短不一，是不同的人刻的
      const years = [0.4, 0.52, 0.62, 0.71, 0.79, 0.86, 0.93, 0.99, 1.06, TOP_NOTCH];
      years.forEach((y, i) => {
        const at = H - ((y - 0.32) / h) * H,
          long = 62 + 26 * Math.abs(sin(i * 2.3)),
          tilt = 3 * sin(i * 4.1);
        for (const [dy, c, wide] of [[2.8, '#dcc6a6', 6], [0, '#120b07', 6.5]]) {
          g.strokeStyle = c;
          g.lineWidth = wide;
          g.beginPath();
          g.moveTo(26, at + dy);
          g.lineTo(26 + long, at + dy + tilt);
          g.stroke();
        }
        // 第幾年：用短槓數，五道一組
        g.strokeStyle = '#120b07';
        g.lineWidth = 3.4;
        for (let k = 0; k <= i; k++) {
          const x = 116 + (k % 5) * 11,
            y0 = at - 9 + Math.floor(k / 5) * 13;
          g.beginPath();
          g.moveTo(x, y0);
          g.lineTo(x + 1, y0 + 9);
          g.stroke();
        }
      });
    }),
    m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), new THREE.MeshStandardMaterial({ map, emissive: '#ffe2c4', emissiveMap: map, emissiveIntensity: 0.22, roughness: 0.92, envMap: env, envMapIntensity: 0.3 }));
  m.name = 'height-notches';
  m.position.set(spot.x, 0.32 + h / 2, spot.z);
  m.rotation.y = spot.ry;
  return m;
}
let halo = null;
const haloMap = () =>
  (halo ??= canvas(128, 128, (g, w) => {
    const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    q.addColorStop(0, 'rgba(255,255,255,.95)');
    q.addColorStop(0.25, 'rgba(255,255,255,.4)');
    q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, w, w);
  }));

// 沒有人住的房間：一張小床，被子疊得整齊。房間在房子裡面，從街上看不到；面朝裡的牆，從外面看是透明的
function buildRoom(env) {
  const list = [],
    add = (g, m, c) => list.push({ g, m, c }),
    [w, d, h] = [3.3, 3.2, 2.7],
    wall = (W, H, m, c) => add(new THREE.PlaneGeometry(W, H), m, c),
    WALL = '#23283a',
    PLANK = '#2e2823';
  wall(w, d, at(0, 0.02, -d / 2 - 0.06, -PI / 2), PLANK);
  wall(w, d, at(0, h, -d / 2 - 0.06, PI / 2), '#1b1f2b');
  wall(w, h, at(0, h / 2, -d - 0.06), WALL);
  for (const s of [-1, 1]) wall(d, h, at(s * w * 0.5, h / 2, -d / 2 - 0.06, 0, -s * PI * 0.5), WALL);
  // 窗那一面牆：四周圍出一個洞
  wall(w, SILL, at(0, SILL / 2, -0.06, 0, PI), WALL);
  wall(w, h - SILL - 1.62, at(0, (h + SILL + 1.62) / 2, -0.06, 0, PI), WALL);
  for (const s of [-1, 1]) wall((w - 1.36) / 2, 1.62, at(s * (w + 1.36) * 0.25, SILL + 0.81, -0.06, 0, PI), WALL);
  // 裡面的窗台與地板的縫
  add(new THREE.BoxGeometry(1.5, 0.06, 0.26), at(0, SILL - 0.03, -0.19), OAK);
  for (let i = 1; i < 8; i++) add(new THREE.BoxGeometry(0.012, 0.004, d), at(-w / 2 + (i * w) / 8, 0.022, -d / 2 - 0.06), '#191512');
  // 小床：床架、床頭板、枕頭、疊好的被子
  const bx = -w / 2 + 0.46,
    bz = -d + 0.86;
  add(new THREE.BoxGeometry(0.78, 0.09, 1.5), at(bx, 0.3, bz), OAK);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(new THREE.BoxGeometry(0.06, 0.34, 0.06), at(bx + sx * 0.36, 0.17, bz + sz * 0.72), OAK);
  add(new THREE.BoxGeometry(0.8, 0.44, 0.05), at(bx, 0.52, bz - 0.74), OAK);
  add(new THREE.BoxGeometry(0.72, 0.1, 1.42), at(bx, 0.39, bz + 0.01), '#6f7280');
  add(new THREE.BoxGeometry(0.44, 0.09, 0.26), at(bx, 0.48, bz - 0.5, 0.12), '#8c8f9b');
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.56 - i * 0.02, 0.055, 0.34), at(bx + 0.01, 0.468 + i * 0.056, bz + 0.42), ['#4d4a5e', '#5b5267', '#4d4a5e'][i]);
  // 牆上一排空的掛鉤、一張小凳
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(0.03, 0.03, 0.09), at(-0.1 + i * 0.3, 1.25, -d - 0.02), EDGE);
  add(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 14), at(0.95, 0.36, -d + 0.6), OAK);
  for (let i = 0; i < 3; i++) add(new THREE.CylinderGeometry(0.018, 0.022, 0.36, 6), at(0.95 + 0.11 * sin(i * 2.1), 0.18, -d + 0.6 + 0.11 * Math.cos(i * 2.1)), OAK);
  const m = new THREE.Mesh(merge(list), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, envMap: env, envMapIntensity: 0.15 }));
  m.name = 'quest-window.room';
  m.visible = false; // 只有進去的那一段才畫
  return m;
}

