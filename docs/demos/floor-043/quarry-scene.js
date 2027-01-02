// 階硯臺的採石場：三級石台、深坑、吊橋、配重、制震楔和刑場上的岩臺。
// 位置和規則在 quarry-plan.js，這裡只負責畫面。地面自己有一張網格，天然地形的網格在這個範圍裡讓開。
import { T, Batch, ball, box, canvas, iron, matte, metal, pi, post, random, ring, round, stone, tau, wood } from './kit.js';
import { coffer } from './coffer.js';
import { scenery } from './cull.js';
import { onStage } from './foes.js';
import { strata } from './frontier.js';
import { step } from './layout.js';
import { HALF, LEDGE, RIM, SPAN, WIDE, baskets, boulder, caches, court, cuts, decks, drifts, heave, hoard, ledges, marks, paved, pins, props, quarryAt, rests, roadMid, roads, solids, spotOf, stones, tilt, wedge, wedges } from './quarry-plan.js';
import { occupy, strut } from './footprint.js';

const { sin, cos, min, max, abs, hypot, exp, atan2 } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
const TIMBER = [0x6b5239, 0x5a4530, 0x7a6046],
  PATINA = 0x4d7a66,
  BRONZE = 0x9a7440,
  HEWN = [0xb99a78, 0xa88868, 0xc4a684, 0x9c7f62];
const Y = new T.Vector3(0, 1, 0);

// ---- 地面 ----
// cut 是地面的種類：0 天然的岩層，1 鑿平的石面，2 鑿開的石壁，3 沙。
// 石面有一塊塊的接縫和鑿痕，石壁上留著打楔子的半圓槽，沙面有風紋。
function hewn(now) {
  const m = strata(4),
    before = m.onBeforeCompile;
  m.customProgramCacheKey = () => 'hewn';
  m.onBeforeCompile = (s) => {
    before(s);
    s.uniforms.drift = now;
    s.vertexShader = 'attribute float cut;varying float vCut;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut=cut;');
    s.fragmentShader = 'uniform float drift;varying float vCut;\n' + s.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
 float away=length(vViewPosition),fine=1.-smoothstep(5.,17.,away);
 if(vCut>.5&&vCut<1.5){
  // 一塊一塊錯縫鋪開的石面，深淺各不相同。
  vec2 q=vec2(strataPos.x/2.6,strataPos.z/1.7);float row=floor(q.y);q.x+=.5*mod(row,2.)+.21*sin(row*2.3);
  vec2 cell=vec2(floor(q.x),row),e=abs(fract(q)-.5);float tone=noise(cell*7.31+3.);
  float gap=max(smoothstep(.482,.497,e.x),smoothstep(.473,.494,e.y));
  float chisel=sin((strataPos.x*(tone>.5?1.:-1.)+strataPos.z*.7)*9.+tone*9.)*.5+.5;
  vec3 slab=mix(vec3(.57,.36,.19),vec3(.76,.53,.31),tone)*(.8+.3*flake+.14*grit*fine);
  slab*=1.-.13*chisel*fine;slab*=1.-.6*gap*(1.-smoothstep(30.,110.,away)*.7);
  // 風把細沙吹進縫裡和低處。
  float dust=smoothstep(.42,.66,fbm(strataPos.xz*.16+4.));
  diffuseColor.rgb=mix(diffuseColor.rgb*.25+slab*.75,vec3(.80,.53,.29)*(.86+.2*grit*fine),dust*.72);
 }else if(vCut>1.5&&vCut<2.5){
  float side=strataPos.x+strataPos.z,lift=strataPos.y;
  float slot=abs(fract(side/.72)-.5),band=floor(lift/1.9);
  float groove=(1.-smoothstep(.0,.13,slot))*step(.42,fract(lift/1.9+.17*sin(floor(side/.72)*3.1)))*step(.3,noise(vec2(floor(side/6.)*3.7,band)));
  float seam=smoothstep(.46,.5,abs(fract(lift/1.9)-.5));
  vec3 face=mix(vec3(.47,.33,.215),vec3(.63,.47,.32),noise(vec2(band*3.1,floor(side/5.2+band*.5))))*(.7+.34*flake+.2*vein);
  diffuseColor.rgb=mix(diffuseColor.rgb*.8,face,.62)*(1.-.42*groove*(.35+.65*fine))*(1.-.35*seam);
 }else if(vCut>2.5){
  // 流沙：風紋慢慢往前推，低處顏色深。
  vec2 q=strataPos.xz;float w=fbm(q*.19+vec2(drift*.013,0.));
  float ripple=sin((q.x*.42+q.y+w*5.2)*5.2-drift*.35)*.5+.5;
  diffuseColor.rgb=mix(vec3(.56,.37,.21),vec3(.79,.57,.35),.35*ripple*(1.-smoothstep(18.,70.,away))+.65*w)*(.84+.22*grit);
 }`,
    );
  };
  return m;
}
// 每一段的欄位位置。運石道的欄位跟著路走，牆才是平的。
function columns(r) {
  const o = roads.find((q) => r >= q.from - RIM.r - 0.01 && r <= q.to + RIM.r + 0.01),
    road = o && (r <= roads[0].to - RIM.r + 0.01 || r >= roads[1].from + RIM.r - 0.01),
    line = (a, b, n) => Array.from({ length: n }, (_, k) => a + ((b - a) * k) / n);
  if (road) {
    const c = roadMid(clamp(r, o.from, o.to - 0.01)),
      w = o.half,
      e = w + RIM.x;
    return [...line(c - e, c - w, 9), ...line(c - w, c + w, 8), ...line(c + w, c + e, 9), c + e];
  }
  const edge = HALF + RIM.x;
  if (o && (r < roads[0].to || r > roads[1].from)) {
    const c = roadMid(clamp(r, o.from, o.to - 0.01)),
      w = o.half;
    return [...line(-edge, c - w, 24), ...line(c - w, c + w, 8), ...line(c + w, edge, 24), edge];
  }
  return [...line(-edge, -HALF, 9), ...line(-HALF, HALF, 40), ...line(HALF, edge, 9), edge];
}
function terrain() {
  const at = [],
    norm = [],
    hue = [],
    kind = [],
    uv = [],
    base = new T.Color(0xc47142);
  function face(p, n, c, k) {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      at.push(...p[i]);
      norm.push(...(Array.isArray(n[0]) ? n[i] : n));
      hue.push(base.r * c, base.g * c, base.b * c);
      kind.push(k);
      uv.push(p[i][0] / 8, p[i][2] / 8);
    }
  }
  const h = (x, r) => quarryAt(x, r),
    sort = (x, r) => (paved(x, r) ? 1 : (abs(x) < HALF && r > decks[0].from && r < decks.at(-1).to) || drifts.some(([a, b]) => r > a && r < b && abs(x - roadMid(r)) < roads[0].half) ? 3 : 0),
    // 牆面由上往下一塊。
    wall = (a, b, ya, yb, za, zb, n) => face([[a[0], ya[0], a[1]], [b[0], ya[1], b[1]], [b[0], yb[1], b[1]], [a[0], yb[0], a[1]]], n, 0.86, za),
    rows = [];
  // 分段的交界：採石場的兩頭和道路的兩頭都要落在格線上。
  const stops = [SPAN[0], roads[0].from, roads[0].to - RIM.r, roads[0].to, ...decks.flatMap((d) => [d.brink, d.to]), ...cuts.flatMap((c) => [c.from, c.from + 3, c.to]), roads[1].from + RIM.r, roads[1].to, SPAN[1], ...drifts.flat()];
  const marksAt = [...new Set(stops)].sort((a, b) => a - b);
  for (let i = 1; i < marksAt.length; i++) {
    const n = max(1, Math.round((marksAt[i] - marksAt[i - 1]) / 1.05));
    for (let k = 0; k < n; k++) rows.push([marksAt[i - 1] + ((marksAt[i] - marksAt[i - 1]) * k) / n, marksAt[i - 1] + ((marksAt[i] - marksAt[i - 1]) * (k + 1)) / n]);
  }
  const E = 0.004;
  let before = null;
  for (const [r0, r1] of rows) {
    const m = (r0 + r1) / 2,
      // 同一列的上下兩排欄位一一對應。
      near = columns(r0 + 0.02 > m ? m : r0 + 0.02),
      far = columns(r1 - 0.02 < m ? m : r1 - 0.02),
      count = min(near.length, far.length) - 1;
    let left = null;
    for (let k = 0; k <= count; k++) {
      let cell = null;
      if (k < count) {
        const [a, b, c, d] = [near[k], near[k + 1], far[k + 1], far[k]],
          q = (x, r, u, v) => h(x + u, r + v);
        if (h((a + b) / 2, m) !== null) {
          const y = [q(a, r0, E, E), q(b, r0, -E, E), q(c, r1, -E, -E), q(d, r1, E, -E)].map((v) => v ?? h((a + b) / 2, m)),
            kindOf = sort((a + b + c + d) / 4, m),
            slope = (x, r, y0) => {
              const s = 0.55,
                [e, w, u, v] = [h(clamp(x + s, a + E, b - E), r), h(clamp(x - s, a + E, b - E), r), 0, 0],
                n = new T.Vector3(-((y[1] - y[0]) / (b - a) + (y[2] - y[3]) / (c - d)) / 2, 1, ((y[3] - y[0]) / (r1 - r0) + (y[2] - y[1]) / (r1 - r0)) / 2);
              return n.normalize().toArray();
            };
          const n = slope(a, m, 0);
          face([[a, y[0], -r0], [b, y[1], -r0], [c, y[2], -r1], [d, y[3], -r1]], n, kindOf === 1 ? 1 : 0.9 + 0.14 * sin(a * 3.7 + r0 * 1.9), kindOf);
          cell = { y, a, b, c, d };
        }
      }
      // 左右兩格高度不同就補一面牆。範圍的外緣往下垂一截，遮住和天然地形的縫。
      if (cell || left) {
        const [x0, x1] = [near[k], far[k]],
          l = left ? [left.y[1], left.y[2]] : [cell.y[0] - 3, cell.y[3] - 3],
          g = cell ? [cell.y[0], cell.y[3]] : [left.y[1] - 3, left.y[2] - 3];
        if (abs(l[0] - g[0]) > 0.03 || abs(l[1] - g[1]) > 0.03) {
          const up = l[0] + l[1] > g[0] + g[1];
          wall([x0, -r0], [x1, -r1], up ? l : g, up ? g : l, left && cell ? 2 : 0, 0, [up ? 1 : -1, 0, 0]);
        }
      }
      left = cell;
    }
    // 前後兩列之間。欄位可能不同，改用細格去比。
    if (before !== null) {
      const edges = [...new Set([...columns(r0 - 0.02), ...near].map((v) => +v.toFixed(3)))].sort((a, b) => a - b);
      for (let k = 0; k + 1 < edges.length; k++) {
        const [a, b] = [edges[k], edges[k + 1]];
        if (b - a < 0.01) continue;
        const u = [h(a + E, r0 - E), h(b - E, r0 - E)],
          v = [h(a + E, r0 + E), h(b - E, r0 + E)],
          gone = (p) => p[0] === null || p[1] === null;
        if (gone(u) && gone(v)) continue;
        const p = gone(u) ? v.map((y) => y - 3) : u,
          q = gone(v) ? u.map((y) => y - 3) : v;
        if (abs(p[0] - q[0]) < 0.03 && abs(p[1] - q[1]) < 0.03) continue;
        const up = p[0] + p[1] > q[0] + q[1];
        wall([a, -r0], [b, -r0], up ? p : q, up ? q : p, gone(u) || gone(v) ? 0 : 2, 0, [0, 0, up ? -1 : 1]);
      }
    }
    before = r0;
  }
  const geo = new T.BufferGeometry();
  for (const [name, list, n] of [['position', at, 3], ['normal', norm, 3], ['color', hue, 3], ['uv', uv, 2], ['cut', kind, 1]]) geo.setAttribute(name, new T.Float32BufferAttribute(list, n));
  geo.computeBoundingSphere();
  return geo;
}
// 採石場的地面跟著天然地形一起出現，城牆上就看得到。
export function quarryGround(parent) {
  const now = { value: 0 },
    m = new T.Mesh(terrain(), hewn(now));
  m.name = 'floor43_quarry_ground';
  m.receiveShadow = m.castShadow = true;
  m.userData.now = now;
  parent.add(m);
  return m;
}

const slab = (text, more = {}) =>
  new T.MeshStandardMaterial({
    roughness: 0.5,
    metalness: 0.6,
    map: canvas(256, (c) => {
      c.fillStyle = '#7d8f6c';
      c.fillRect(0, 0, 256, 256);
      for (let k = 0; k < 70; k++) {
        c.fillStyle = k % 2 ? '#3f6b5a55' : '#c29a5533';
        c.beginPath();
        c.ellipse(256 * abs(sin(k * 7.3)), 256 * abs(sin(k * 3.1)), 10 + 26 * abs(sin(k)), 6 + 12 * abs(cos(k)), k, 0, tau);
        c.fill();
      }
      c.textAlign = 'center';
      c.font = '700 118px "Noto Serif TC","PMingLiU",serif';
      c.fillStyle = '#d8c58c';
      c.fillText(text, 130, 170);
      c.fillStyle = '#1f2f27';
      c.fillText(text, 127, 167);
      c.strokeStyle = '#2c4238';
      c.lineWidth = 8;
      c.strokeRect(16, 16, 224, 224);
    }),
    ...more,
  });

export function createQuarryScene({ scene, ground, admit, shards, embers }) {
  const frame = new T.Group(),
    root = new T.Group(),
    stage = new T.Group(),
    turn = -4 * step,
    heightAt = (p) => ground.heightAt(p) ?? 0,
    high = (x, r) => heightAt(spotOf(x, r)),
    boxes = new Map(),
    bridges = new Map(),
    blocks = new Map(),
    clock = { value: 0 };
  root.name = 'floor43_quarry';
  stage.name = 'floor43_quarry_stage';
  frame.rotation.y = turn;
  frame.add(root, stage);
  scene.add(frame);
  let state = 'away',
    past = {},
    plan = null,
    main = null,
    chains = [],
    numbered = null,
    rock = null,
    lure = null,
    freed = 0,
    risen = 0,
    shake = 0,
    drop = -1,
    held = null;
  const shard = new T.CylinderGeometry(0.62, 1, 1, 6).toNonIndexed();
  shard.computeVertexNormals();
  const crag = strata(4, true),
    bronze = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.46, metalness: 0.72 }),
    part = (parent, geo, mat, x = 0, y = 0, z = 0) => {
      const m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      m.castShadow = m.receiveShadow = true;
      parent.add(m);
      return m;
    };

  // ---- 不會動的 ----
  // 一塊鑿好的石料。
  const block = (b, x, y, z, w, h, d, ry, k) => b.b(stone, HEWN[abs(k) % 4], x, y + h / 2, z, w, h, d, ry);
  function lamp(b, x, y, z) {
    b.b(metal, iron, x, y + 0.19, z, 0.26, 0.05, 0.26);
    b.b(glass, 0xffffff, x, y, z, 0.16, 0.3, 0.16);
    b.b(metal, iron, x, y - 0.18, z, 0.22, 0.05, 0.22);
  }
  const glass = new T.MeshStandardMaterial({ color: 0xffd58a, emissive: 0xffa63a, emissiveIntensity: 1.5, roughness: 0.4 });
  const works = {
    // 起重架：一根主桅，一根斜臂，繩子吊著半塊石料。
    crane(b, { x, r }, rand) {
      const y = high(x, r),
        z = -r,
        side = x > 0 ? -1 : 1,
        tip = [x + side * 4.4, y + 7.6, z + 0.6];
      b.beam(matte, TIMBER[0], [x, y - 0.3, z], [x, y + 8, z], 0.36);
      b.beam(matte, TIMBER[1], [x, y + 1.5, z], tip, 0.24);
      for (const [u, v] of [[-1.7, 1.2], [-1.4, -1.6]]) {
        b.beam(matte, TIMBER[2], [x + u * side, y - 0.2, z + v], [x, y + 4.4, z], 0.2);
        strut(4, [x + u * side, y - 0.2, z + v], [x, y + 4.4, z], 0.2, y);
      }
      for (const h of [1.5, 4.4, 7.8]) b.add(ring, metal, iron, x, y + h, z, 0.27, 0.27, 1.2, 0, pi / 2);
      b.beam(matte, 0x9a8660, [x, y + 7.9, z], tip, 0.05);
      const low = y + 2.2 + rand();
      b.beam(matte, 0x9a8660, tip, [tip[0], low + 1.1, tip[2]], 0.045);
      for (const u of [-0.42, 0.42]) b.beam(metal, iron, [tip[0], low + 1.1, tip[2]], [tip[0] + u, low + 0.5, tip[2]], 0.04);
      block(b, tip[0], low - 0.2, tip[2], 1.15, 0.7, 0.8, rand(), 2);
      b.add(round, wood, TIMBER[2], x - side * 0.1, y + 1.1, z + 0.42, 0.24, 0.9, 0.24, 0, 0, pi / 2);
    },
    pile(b, { x, r, size }, rand) {
      const y = high(x, r);
      for (let k = 0; k < 9; k++) {
        const top = k > 6 ? 1.35 : k > 4 ? 0.68 : 0,
          a = k * 2.4,
          d = top ? size * 0.28 : size * 0.62;
        block(b, x + d * sin(a), y + top - 0.04, -r + d * cos(a), 0.9 + 0.5 * rand(), 0.66, 0.7 + 0.3 * rand(), 0.35 * (rand() - 0.5) + (k % 2) * 0.1, k);
      }
    },
    // 滾木和石橇。
    cart(b, { x, r }, rand) {
      const y = high(x, r),
        z = -r;
      for (let k = 0; k < 5; k++) b.add(round, wood, TIMBER[k % 3], x, y + 0.13, z - 1.3 + k * 0.62, 0.12, 2.3, 0.12, 0, 0, pi / 2);
      for (const u of [-0.7, 0.7]) b.b(matte, TIMBER[0], x + u, y + 0.36, z, 0.2, 0.2, 3.1);
      for (let k = 0; k < 4; k++) b.b(matte, TIMBER[2], x, y + 0.5, z - 1.2 + k * 0.8, 1.7, 0.09, 0.5);
      block(b, x, y + 0.54, z - 0.1, 1.35, 0.95, 2, 0.05, 1);
      for (const v of [-0.7, 0.5]) b.beam(matte, 0x9a8660, [x - 0.75, y + 0.45, z + v], [x + 0.75, y + 1.53, z + v], 0.05);
      b.beam(matte, 0x9a8660, [x - 0.5, y + 0.4, z + 1.6], [x + 0.6, y + 0.05, z + 3.4], 0.05);
    },
  };
  function yard(b) {
    const rand = random(904);
    for (const o of props) works[o.kind](b, o, rand);
    // 崖沿一塊挨一塊的壓邊石，有的已經缺了。
    for (const d of decks)
      for (const [r, y, skip] of [[d.to - 0.35, d.high, cuts.find((c) => c.from === d.to)], [d.brink + 0.35, d.high, d.brink < d.to ? { ramp: d.ramp } : null], [d.from + 0.35, d.low, cuts.find((c) => c.to === d.from)]]) {
        if (!skip) continue;
        for (let x = -HALF + 0.8; x < HALF - 0.4; x += 1.52) {
          if (rand() < 0.16) continue;
          if (skip.ramp ? x > skip.ramp[0] - 0.9 && x < skip.ramp[1] + 0.9 : abs(x - skip.x) < WIDE + 1 || (skip.from === d.to && x > min(...skip.stairs) - 0.6 && x < max(...skip.stairs) + 2)) continue;
          if (abs(x - boulder.lx) < 1.4 && abs(r - boulder.lr) < 2) continue;
          block(b, x + 0.1 * rand(), y - 0.2, -r, 1.44, 0.32 + 0.06 * rand(), 0.62, 0.05 * (rand() - 0.5), Math.round(x));
        }
      }
    // 坑裡的石階：一級一級的踏步，外側一排石墩。
    for (const c of cuts) {
      const [a, b1] = c.stairs,
        n = 26,
        rise = (c.top - c.floor) / n,
        run = (b1 - a) / n;
      for (let k = 0; k < n; k++) b.b(stone, HEWN[k % 4], a + (k + 0.5) * run, c.floor + (k + 0.5) * rise, -(c.from + 1.5), abs(run) + 0.02, rise + 0.36, 3, 0);
      for (let k = 0; k < 8; k++) {
        const at = [-HALF + 3 + 5 * k + 2 * rand(), c.floor + 0.3, -(c.to - 1 - 1.6 * rand()), 0.7 + rand(), 0.9 + 1.2 * rand(), 0.7 + rand(), rand() * 6, 0.2 * rand()];
        b.add(shard, crag, k % 2 ? 0xae7a4c : 0x93653e, ...at);
        occupy(4, shard, c.floor, ...at);
      }
    }
    // 入口兩側的石燈和界石。
    for (const [r, k] of [[1196, 1], [1196, -1], [1420, 1], [1420, -1]]) {
      const x = 5.9 * k + (r < 1200 ? roadMid(r) : 0) * 0.6,
        y = high(x > 0 ? 4.2 : -4.2, r);
      block(b, x * 0.68, y, -r, 0.62, 1.1, 0.62, 0.05 * k, 1);
      occupy(4, box, y, x * 0.68, y + 0.55, -r, 0.62, 1.1, 0.62, 0.05 * k);
      lamp(b, x * 0.68, y + 1.35, -r);
    }
    // 運石道路邊的矮墩。
    for (let r = 930; r < 1186; r += 9) {
      const k = Math.round(r / 9) % 2 ? 1 : -1,
        x = roadMid(r) + k * (roads[0].half - 0.35),
        y = quarryAt(x, r);
      if (y === null || rand() <= 0.2) continue;
      const w = 0.5 + 0.2 * rand(),
        h = 0.55 + 0.35 * rand(),
        turn = rand();
      block(b, x, y - 0.15, -r, w, h, 0.55, turn, Math.round(r));
      occupy(4, box, y, x, y - 0.15 + h / 2, -r, w, h, 0.55, turn);
    }
  }
  // 吊架：橋頭兩根柱、一根橫樑、三只滑輪。籃子的繩子從樑上垂下來。
  function gantry(b, c, basket) {
    const z = -(c.from - 0.9),
      y = c.top,
      w = WIDE + 0.55,
      far = basket.lx;
    for (const k of [-1, 1]) {
      const x = c.x + k * w;
      b.b(stone, HEWN[1], x, y + 0.35, z, 0.95, 0.9, 0.95);
      b.beam(matte, TIMBER[0], [x, y, z], [x, y + 5.4, z], 0.34);
      b.beam(matte, TIMBER[2], [x, y + 0.6, z + 2], [x, y + 3.7, z], 0.2);
      for (const h of [1, 3.2, 5]) b.add(ring, metal, iron, x, y + h, z, 0.26, 0.26, 1.3, 0, pi / 2);
    }
    const side = Math.sign(far - c.x);
    b.beam(matte, TIMBER[1], [c.x - side * (w + 0.5), y + 5.4, z], [far + side * 0.5, y + 5.4, z], 0.36);
    b.beam(matte, TIMBER[2], [far, y, z + 0.9], [far, y + 5.4, z], 0.22);
    for (const x of [c.x - w + 0.5, c.x + w - 0.5, far]) {
      b.add(round, metal, BRONZE, x, y + 5, z - 0.32, 0.36, 0.13, 0.36, 0, pi / 2);
      b.add(round, metal, iron, x, y + 5, z - 0.32, 0.1, 0.2, 0.1, 0, pi / 2);
    }
    lamp(b, c.x - side * (w + 0.4), y + 4.9, z);
  }
  function wedgeShape(b, tall, more = {}) {
    // 上寬下窄的青銅楔，頂上一只方帽，三道箍。
    b.add(taper, bronze, PATINA, 0, tall / 2, 0, 0.34, tall, 0.34);
    b.b(bronze, BRONZE, 0, tall + 0.1, 0, 0.62, 0.24, 0.62);
    for (const t of [0.3, 0.56, 0.8]) b.b(bronze, BRONZE, 0, tall * t, 0, 0.36 + 0.24 * t, 0.09, 0.36 + 0.24 * t);
  }
  const taper = new T.CylinderGeometry(0.86, 0.5, 1, 4, 1).rotateY(pi / 4).toNonIndexed();
  taper.computeVertexNormals();
  // 沿途崩裂的兩枚，和刑場正中的主楔。
  function relics() {
    wedges.forEach((o, k) => {
      const g = new T.Group(),
        b = new Batch(),
        y = high(o.lx, o.lr);
      wedgeShape(b, 1.7);
      b.finish(g);
      part(g, new T.PlaneGeometry(0.5, 0.5), slab('#0' + (k + 1)), 0, 1.14, 0.345).rotation.x = -0.04;
      // 裂縫。
      const dark = new T.MeshStandardMaterial({ color: 0x0c0f0d, roughness: 1 });
      for (let n = 0; n < 4; n++) part(g, new T.BoxGeometry(0.035, 0.42, 0.03), dark, 0.06 * (n % 2 ? 1 : -1) + 0.1 * k, 0.35 + n * 0.36, 0.3 + 0.02 * n).rotation.z = n % 2 ? 0.5 : -0.45;
      g.position.set(o.lx, y - 0.15, -o.lr);
      g.rotation.set(k ? 0.1 : -0.12, 0.3 - 0.5 * k, k ? 0.42 : -0.36, 'YXZ');
      stage.add(g);
      const rubble = new Batch(),
        rand = random(77 + k);
      for (let n = 0; n < 9; n++) block(rubble, o.lx + 1.7 * (rand() - 0.5), y - 0.08, -o.lr + 1.7 * (rand() - 0.5), 0.2 + 0.4 * rand(), 0.16 + 0.2 * rand(), 0.2 + 0.3 * rand(), rand() * 3, n);
      rubble.finish(root);
    });
    main = new T.Group();
    const b = new Batch(),
      y = high(wedge.lx, wedge.lr);
    wedgeShape(b, 2.3);
    b.finish(main);
    const plate = part(main, new T.PlaneGeometry(0.56, 0.56), slab('#03'), 0, 1.62, 0.43);
    plate.rotation.x = -0.05;
    // 撬棍。
    const bar = new T.Group();
    part(bar, new T.CylinderGeometry(0.035, 0.05, 2.3, 8).translate(0, 1.0, 0), new T.MeshStandardMaterial({ color: 0x54585c, roughness: 0.4, metalness: 0.8 }));
    bar.position.set(0.42, 0.16, 0.42);
    bar.rotation.z = -0.9;
    main.add(bar);
    main.userData.bar = bar;
    main.position.set(wedge.lx, y, -wedge.lr);
    stage.add(main);
    const nest = new Batch();
    for (let k = 0; k < 10; k++) block(nest, wedge.lx + 1.05 * sin(k * 0.63), y - 0.16, -wedge.lr + 1.05 * cos(k * 0.63), 0.62, 0.34, 0.5, -k * 0.63, k);
    // 三條鏈子從三個方向鎖住它，另一頭的石墩一座橋管一座。
    [-0.75, 0.05, 0.85].forEach((a, k) => {
      const x = wedge.lx + 6.4 * sin(a),
        r = wedge.lr - 6.4 * cos(a),
        q = high(x, r);
      block(nest, x, q - 0.1, -r, 0.95, 1.15, 0.95, a, k);
      occupy(4, box, q, x, q + 0.475, -r, 0.95, 1.15, 0.95, a);
      nest.b(metal, iron, x, q + 1.14, -r, 0.5, 0.2, 0.5, a);
      const link = new T.Group(),
        n = 27,
        from = new T.Vector3(x, q + 1.1, -r),
        to = new T.Vector3(wedge.lx + 0.34 * sin(a), y + 2.05, -wedge.lr + 0.34 * cos(a));
      const rings = Array.from({ length: n }, (_, i) => {
        const m = part(link, linkGeo, chainMat);
        m.userData.t = i / (n - 1);
        return m;
      });
      stage.add(link);
      chains.push({ rings, from, to, fall: 0, k });
    });
    nest.finish(root);
    chains.forEach(hang);
    // 塔爾貢碎掉以後留在地上的六枚，呈扇形插著。
    numbered = new T.Group();
    for (let k = 0; k < 6; k++) {
      const g = new T.Group(),
        c = new Batch(),
        a = -1.05 + k * 0.42,
        x = marks.lx + 1.9 * sin(a),
        r = marks.lr - 1.9 * cos(a) + 1.4;
      wedgeShape(c, 1.25);
      c.finish(g);
      part(g, new T.PlaneGeometry(0.4, 0.4), slab('#0' + (k + 4)), 0, 0.86, 0.265).rotation.x = -0.04;
      g.position.set(x, high(x, r) - 0.22, -r);
      g.rotation.set(0.1 * sin(k * 3), -a * 0.8, 0.16 * sin(k * 5.1), 'YXZ');
      numbered.add(g);
    }
    numbered.visible = false;
    stage.add(numbered);
  }
  const linkGeo = new T.TorusGeometry(0.105, 0.032, 6, 12).scale(0.95, 1.5, 1),
    chainMat = new T.MeshStandardMaterial({ color: 0x5b5f64, roughness: 0.42, metalness: 0.8 });
  // 鏈子拉直，或者鬆脫以後垮在地上。
  const aim = new T.Vector3(),
    twist = new T.Quaternion(),
    flop = new T.Quaternion();
  function hang(c) {
    const slack = smooth(c.fall);
    for (const m of c.rings) {
      const { t } = m.userData,
        p = c.from.clone().lerp(c.to, t);
      p.y -= 0.5 * sin(pi * t) * (1 - slack);
      const low = min(c.from.y - 1.05, c.to.y - 1.98);
      p.y += (low + 0.05 - p.y) * slack * (t > 0.04 ? 1 : 0.2);
      p.x += slack * 0.25 * sin(t * 19 + c.k);
      m.position.copy(p);
      // 鏈環的長軸順著鏈子，一環平一環立，扣在一起。垮在地上以後各自歪倒。
      const i = c.rings.indexOf(m);
      aim.copy(c.to).sub(c.from);
      aim.y -= 0.5 * pi * cos(pi * t) * (1 - slack);
      aim.y *= 1 - slack;
      m.quaternion.setFromUnitVectors(Y, aim.normalize()).multiply(twist.setFromAxisAngle(Y, (i % 2 ? pi / 2 : 0) + 0.2));
      if (slack) m.quaternion.slerp(flop.setFromEuler(new T.Euler(pi / 2 - 0.3 * abs(sin(i * 2.3)), i * 1.7, 0, 'YXZ')), slack * 0.85);
    }
  }
  // 刑場上高出一階的岩臺：幾片裂開的石板。
  function terraces(b) {
    const rand = random(33);
    for (const o of ledges)
      for (let u = -o.hw + 0.55; u < o.hw; u += 1.12)
        for (let v = -o.hd + 0.55; v < o.hd; v += 1.12) {
          const x = o.x + u * cos(o.turn) - v * sin(o.turn),
            r = o.r + u * sin(o.turn) + v * cos(o.turn);
          b.b(stone, HEWN[(rand() * 4) | 0], x, high(x, r) - 0.35 + 0.012 * rand(), -r, 1.13, 0.7, 1.13, o.turn + 0.015 * (rand() - 0.5));
        }
    // 刑場外圈散著的碎岩。
    for (let k = 0; k < 46; k++) {
      const a = k * 2.4 + rand(),
        d = court.radius + 1 + 5 * rand(),
        x = court.lx + d * sin(a),
        r = court.lr + d * cos(a),
        s = 0.35 + rand() ** 2 * 1.4;
      if (abs(x) < 6 && r < court.lr) continue;
      const at = [x, high(x, r) + s * 0.25, -r, s, s * 1.3, s * 0.9, a, 0.3 * rand(), 0.3 * rand()];
      b.add(shard, crag, k % 3 ? 0xae7a4c : 0x8d6240, ...at);
      occupy(4, shard, high(x, r), ...at);
    }
  }

  // ---- 會動的 ----
  // 橋板：厚木拼成，兩側鐵箍，鉸在近岸的崖沿。z 往對岸走。
  function leaf(c) {
    const g = new T.Group(),
      b = new Batch(),
      long = c.to - c.from + 0.5,
      n = 17;
    for (let k = 0; k < n; k++) b.b(wood, TIMBER[(k * 7) % 3], 0, -0.1, -((k + 0.5) * long) / n, WIDE * 2, 0.16, long / n - 0.03);
    for (const x of [-WIDE + 0.2, 0, WIDE - 0.2]) b.b(matte, 0x4a3a2a, x, -0.31, -long / 2, 0.26, 0.28, long);
    for (const k of [-1, 1]) {
      b.b(metal, iron, k * (WIDE - 0.06), 0.02, -long / 2, 0.12, 0.13, long);
      for (let j = 0; j < 9; j++) b.add(ball, metal, BRONZE, k * (WIDE - 0.06), 0.1, -0.5 - (j * (long - 1)) / 8, 0.05, 0.04, 0.05);
      b.b(metal, iron, k * (WIDE - 0.2), 0.12, -long + 0.55, 0.26, 0.3, 0.26);
    }
    b.finish(g);
    g.position.set(c.x, c.top, -(c.from - 0.02));
    stage.add(g);
    const ropes = [-1, 1].map((k) => {
      const m = part(stage, new T.CylinderGeometry(0.035, 0.035, 1, 6), chainMat);
      return { m, k, top: new T.Vector3(c.x + k * (WIDE + 0.05), c.top + 5, -(c.from - 0.9) - 0.32), tip: new T.Vector3(k * (WIDE - 0.2), 0.2, -long + 0.55) };
    });
    // 籃子：鐵框木底，裡面疊石塊。
    const o = baskets.find((q) => q.id === c.id),
      basket = new T.Group(),
      f = new Batch();
    f.b(wood, TIMBER[2], 0, 0.06, 0, 1.35, 0.1, 1.35);
    for (const u of [-0.66, 0.66]) for (const v of [-0.66, 0.66]) f.b(metal, iron, u, 0.42, v, 0.07, 0.82, 0.07);
    for (const h of [0.34, 0.8]) for (const k of [-0.66, 0.66]) (f.b(metal, iron, k, h, 0, 0.06, 0.07, 1.36), f.b(metal, iron, 0, h, k, 1.36, 0.07, 0.06));
    for (const u of [-0.62, 0.62]) for (const v of [-0.62, 0.62]) f.beam(metal, iron, [u, 0.8, v], [0, 1.65, 0], 0.04);
    f.finish(basket);
    // 正面的木牌刻著要壓幾份：圓點數。
    const board = part(basket, new T.PlaneGeometry(0.86, 0.36), new T.MeshStandardMaterial({ roughness: 0.8, map: dots(c.need, true) }), 0, 0.56, 0.7);
    board.castShadow = false;
    basket.position.set(o.lx, c.top, -o.lr);
    stage.add(basket);
    const line = part(stage, new T.CylinderGeometry(0.035, 0.035, 1, 6), chainMat);
    // 對岸的定位銷：石座上一根帶把手的鐵栓。
    const p = pins.find((q) => q.id === c.id),
      seat = new T.Group(),
      s = new Batch();
    s.b(stone, HEWN[0], 0, 0.42, 0, 0.62, 0.9, 0.62);
    s.b(metal, iron, 0, 0.9, 0, 0.4, 0.1, 0.4);
    s.finish(seat);
    const bolt = new T.Group();
    part(bolt, new T.CylinderGeometry(0.06, 0.06, 1, 10), new T.MeshStandardMaterial({ color: 0xb08b4c, roughness: 0.36, metalness: 0.8 }), 0, 0.3, 0);
    part(bolt, new T.TorusGeometry(0.13, 0.032, 8, 18), new T.MeshStandardMaterial({ color: 0xb08b4c, roughness: 0.36, metalness: 0.8 }), 0, 0.9, 0);
    bolt.position.y = 0.95;
    seat.add(bolt);
    seat.position.set(p.lx, c.top, -p.lr);
    stage.add(seat);
    bridges.set(c.id, { c, g, ropes, basket, line, bolt, at: o, angle: tilt(c.need, 0), to: tilt(c.need, 0), pin: 0, pinned: false, rest: true, sway: 0 });
  }
  // 圓點：一個點是一份重。
  function dots(n, board) {
    return canvas(256, (c) => {
      c.scale(1, board ? 1 : 1);
      c.fillStyle = board ? '#6b5239' : '#b99a78';
      c.fillRect(0, 0, 256, 256);
      for (let k = 0; k < 90; k++) {
        c.fillStyle = k % 2 ? '#00000012' : '#ffffff14';
        c.fillRect(256 * abs(sin(k * 9.1)), 256 * abs(sin(k * 4.7)), 40, board ? 6 : 3);
      }
      if (!board) {
        // 鑿痕、斑點，邊角磨得深一些。
        for (let k = 0; k < 1500; k++) {
          c.fillStyle = ['#5c432b30', '#f3dcb82e', '#8a674440'][k % 3];
          const d = 1 + 3.4 * abs(sin(k * 1.9));
          c.fillRect(256 * ((k * 0.61803) % 1), 256 * ((k * 0.75488) % 1), d, d);
        }
        c.lineWidth = 2;
        for (let k = 0; k < 46; k++) {
          const u = 256 * ((k * 0.618) % 1),
            v = 256 * ((k * 0.3819 + 0.1) % 1);
          c.strokeStyle = k % 2 ? '#5a40284a' : '#fbe6c638';
          c.beginPath();
          c.moveTo(u, v);
          c.lineTo(u + 15, v + 25 + 9 * sin(k));
          c.stroke();
        }
        c.strokeStyle = '#7a593866';
        c.lineWidth = 13;
        c.strokeRect(0, 0, 256, 256);
      }
      const rows = n > 4 ? 2 : 1,
        first = Math.ceil(n / rows);
      for (let k = 0; k < n; k++) {
        const row = k < first ? 0 : 1,
          many = row ? n - first : first,
          x = 128 + ((k - row * first) - (many - 1) / 2) * 52,
          y = rows > 1 ? (row ? 178 : 78) : 128;
        c.fillStyle = board ? '#e8c987' : '#e2c9a4';
        c.beginPath();
        c.ellipse(x + 2, y + 3, 18, board ? 34 : 18, 0, 0, tau);
        c.fill();
        c.fillStyle = '#241a10';
        c.beginPath();
        c.ellipse(x, y, 17, board ? 32 : 17, 0, 0, tau);
        c.fill();
      }
    });
  }
  const sizeOf = (w) => 0.4 + 0.07 * w;
  function weights() {
    for (const o of stones) {
      const s = sizeOf(o.weight),
        geo = new T.BoxGeometry(s * 1.12, s, s, 3, 3, 3),
        p = geo.attributes.position,
        rand = random(o.weight * 31 + o.lr);
      // 邊角磕掉一些。
      for (let i = 0; i < p.count; i++) {
        const v = new T.Vector3().fromBufferAttribute(p, i),
          edge = [v.x / (s * 0.56), v.y / (s * 0.5), v.z / (s * 0.5)].filter((k) => abs(k) > 0.95).length;
        v.multiplyScalar(1 - (edge > 1 ? 0.045 * edge : 0) - 0.012 * abs(sin(v.x * 41 + v.y * 27 + v.z * 33)));
        p.setXYZ(i, v.x, v.y, v.z);
      }
      geo.computeVertexNormals();
      const plain = new T.MeshStandardMaterial({ roughness: 0.95, map: dots(0) }),
        carved = new T.MeshStandardMaterial({ roughness: 0.92, map: dots(o.weight) }),
        m = new T.Mesh(geo, [plain, plain, carved, plain, carved, carved]);
      m.castShadow = m.receiveShadow = true;
      m.rotation.y = rand() * 1.2 - 0.6;
      stage.add(m);
      blocks.set(o.id, { m, s, o, yaw: m.rotation.y, from: null, t: 1 });
    }
  }
  function chest(o, parent, yaw, y = high(o.lx, o.lr)) {
    const m = coffer();
    m.at.position.set(o.lx ?? o.x, y - 0.02, o.lr ? -o.lr : o.z);
    m.at.rotation.y = yaw;
    parent.add(m.at);
    boxes.set(o.id, { ...m, o, open: false, k: 0 });
    return m;
  }
  // 歇腳處：石砌的水槽，旁邊一只陶罐。
  function rest(b) {
    rests.forEach((o, k) => {
      const y = high(o.lx, o.lr),
        z = -o.lr;
      b.b(stone, HEWN[0], o.lx, y + 0.34, z, 1.15, 0.72, 0.8, 0.2 + k);
      b.b(new T.MeshStandardMaterial({ color: 0x3f6f78, roughness: 0.08, metalness: 0.1 }), 0xffffff, o.lx, y + 0.705, z, 0.9, 0.02, 0.56, 0.2 + k);
      b.add(round, matte, 0xa8623c, o.lx + 0.95, y + 0.3, z + 0.2, 0.24, 0.62, 0.24);
      b.add(ball, matte, 0xb56f45, o.lx + 0.95, y + 0.4, z + 0.2, 0.31, 0.27, 0.31);
      lamp(b, o.lx - 0.9, y + 1.1, z);
      b.b(stone, HEWN[2], o.lx - 0.9, y + 0.42, z, 0.36, 0.9, 0.36, 0.3);
    });
  }
  function hideaway() {
    const g = onStage(new T.Group());
    chest({ ...hoard, lx: undefined, lr: undefined }, g, 2.1, heightAt(hoard));
    ground.add([{ x: hoard.x, z: hoard.z, r: 0.5, top: 0, base: 0, reach: 0.5 }]);
    scene.add(g);
    g.visible = false;
    lure = { g, ready: false };
    recall(past);
    admit(g, () => (lure.ready = true));
  }
  function build() {
    state = 'coming';
    const b = new Batch();
    yard(b);
    rest(b);
    terraces(b);
    for (const c of cuts) gantry(b, c, baskets.find((o) => o.id === c.id));
    b.finish(root);
    for (const c of cuts) leaf(c);
    weights();
    relics();
    rock = part(stage, new T.DodecahedronGeometry(0.95, 1), new T.MeshStandardMaterial({ color: 0xa88868, roughness: 0.95, flatShading: true }));
    rock.scale.set(1, 0.85, 0.95);
    seatRock();
    for (const o of caches) chest(o, stage, o.id === 'earth1' ? 0.4 : -2.2);
    onStage(stage);
    ground.add(solids().map((o) => ({ ...o, top: o.tall ? heightAt(o) + o.tall : 0 })));
    recall(past);
    root.visible = stage.visible = false;
    frame.updateMatrixWorld(true);
    admit(root, () => admit(stage, () => (state = 'here')));
  }
  function seatRock() {
    const down = past.loose === false || drop >= 0,
      o = down && drop < 0 ? boulder.fall : boulder;
    rock.position.set(o.lx, (down ? decks[1].low : decks[1].high) + 0.72, -o.lr);
  }
  function recall(o) {
    past = { ...past, ...o };
    for (const id of past.chests ?? []) if (boxes.has(id)) Object.assign(boxes.get(id), { open: true, k: 1 });
    if (!main) return;
    if (past.pried) ((main.visible = false), chains.forEach((c) => ((c.fall = 1), hang(c))));
    numbered.visible = !!past.slain;
    if (rock) seatRock();
    clearWay();
  }
  // 搬走的石料、撬開的楔子和推下去的鬆石，原來的位置就走得過去。
  const nowhere = { x: 9e4, z: 9e4 };
  function clearWay() {
    if (!rock) return;
    for (const o of plan.stones) ground.shift(o.id, o.where === 'ground' ? o : nowhere);
    ground.shift('wedge3', main.visible ? wedge : nowhere);
    ground.shift('boulder', past.loose === false ? boulder.fall : boulder);
  }
  const world = (x, y, r) => frame.localToWorld(new T.Vector3(x, y, -r));
  const dust = (x, y, r, n, size, life = 1) => {
    for (let k = 0; k < n; k++) {
      const p = world(x + size * (Math.random() - 0.5), y + 0.3 * Math.random(), r + size * (Math.random() - 0.5));
      embers.puff(p.x, p.y, p.z, 0.8 + 0.4 * size * Math.random(), life * (0.7 + 0.5 * Math.random()), { tone: -1, vx: (Math.random() - 0.5) * 1.4, vy: 0.5 + 0.5 * Math.random(), vz: (Math.random() - 0.5) * 1.4, grow: 1.6 });
    }
  };
  const tan = [[1.5, 1.2, 0.85], [1.1, 0.85, 0.6]];
  function stretch(m, a, b) {
    m.position.lerpVectors(a, b, 0.5);
    m.scale.set(1, max(0.01, a.distanceTo(b)), 1);
    m.quaternion.setFromUnitVectors(Y, b.clone().sub(a).normalize());
  }
  const q3 = new T.Vector3();
  // 石塊該在哪裡：地上、籃子裡，或抱在人懷裡。
  function seat(id, target) {
    const b = blocks.get(id),
      o = plan.stones.find((s) => s.id === id);
    if (o.where === 'hand') return held ? target.copy(frame.worldToLocal(q3.set(held.x, held.y, held.z))) : target;
    if (o.where === 'ground') {
      target.copy(frame.worldToLocal(q3.set(o.x, 0, o.z)));
      target.y = heightAt(o) + b.s / 2;
      return target;
    }
    const v = bridges.get(o.where),
      pile = plan.within(o.where),
      n = pile.indexOf(o);
    return target.copy(v.basket.position).add({ x: n % 2 ? 0.32 : -0.32, y: 0.12 + b.s / 2 + 0.52 * Math.floor(n / 2), z: n % 4 > 1 ? 0.22 : -0.18 });
  }
  const spot = new T.Vector3();
  let sands = null;
  return {
    recall,
    frame,
    // 規則那一邊的吊橋狀態，由 trail.js 建立。
    bind: (o) => (plan = o),
    get here() {
      return state === 'here';
    },
    get marked() {
      return !!past.slain;
    },
    get loose() {
      return past.loose !== false;
    },
    // 懷裡抱著的石塊，跟著手走。p 是世界座標，yaw 是人的朝向。
    hold(p, yaw) {
      held = p ? { ...p, yaw } : null;
    },
    moved(id) {
      const b = blocks.get(id);
      if (b) ((b.from = b.m.position.clone()), (b.t = 0));
      clearWay();
    },
    chest(id) {
      const b = boxes.get(id);
      if (!b || b.open) return;
      b.open = true;
      shards.chips(b.at.getWorldPosition(new T.Vector3()).add({ x: 0, y: 0.6, z: 0 }), Y, 26, [[2.4, 1.7, 0.6], [2.6, 2.2, 1.3]], 1.8);
    },
    // 推下鬆石。落地的時刻由規則決定。
    push: () => (drop = 0),
    landed() {
      past.loose = false;
      clearWay();
      dust(boulder.fall.lx, decks[1].low, boulder.fall.lr, 22, 3.6, 1.3);
      shards.chips(world(boulder.fall.lx, decks[1].low + 0.4, boulder.fall.lr), Y, 40, tan, 5);
    },
    pinned(id) {
      const v = bridges.get(id);
      if (!v) return;
      shards.chips(world(v.c.x, v.c.top + 0.2, v.c.to), Y, 26, [[2.6, 1.9, 0.9], [1.4, 1.1, 0.7]], 3);
      dust(v.c.x, v.c.top - 0.2, v.c.to, 9, 3);
    },
    // 三條鏈子一起鬆脫。
    release: () => (freed = 1e-3),
    // 撬了一下。k 是第幾下，good 是使對了勁沒有。
    heave(k, good) {
      shake = good ? 0.5 : 0.24;
      const y = high(wedge.lx, wedge.lr);
      dust(wedge.lx, y, wedge.lr, good ? 12 : 4, 2);
      if (good) shards.chips(world(wedge.lx, y + 0.3, wedge.lr), Y, 24, [[2.6, 1.7, 0.7], [0.7, 1.3, 1]], 4);
      if (good) risen = k / heave.times;
    },
    burst() {
      main.visible = false;
      past.pried = true;
      clearWay();
      const y = high(wedge.lx, wedge.lr);
      dust(wedge.lx, y, wedge.lr, 40, 6, 1.8);
      shards.chips(world(wedge.lx, y + 0.5, wedge.lr), Y, 90, tan, 9);
    },
    // 每幀呼叫。傳回畫面有沒有在動。
    update(dt, eye) {
      const p = frame.worldToLocal(q3.copy(eye)),
        [x, r] = [p.x, -p.z];
      if (!lure && hypot(hoard.x - eye.x, hoard.z - eye.z) < 200) hideaway();
      if (lure) lure.g.visible = lure.ready && hypot(hoard.x - eye.x, hoard.z - eye.z) < 150;
      for (const b of boxes.values()) {
        b.k = min(1, b.k + (b.open ? dt * 2.2 : 0));
        b.lid.rotation.x = -1.75 * (1 - (1 - b.k) ** 3);
      }
      const far = hypot(max(0, abs(x) - 25), r < 1180 ? 1180 - r : r > 1540 ? r - 1540 : 0);
      if (state === 'away') return far < 240 && plan && build(), false;
      if (state !== 'here') return false;
      const show = far < 330;
      if (root.visible !== show) ((root.visible = stage.visible = show), scenery.revision++);
      if (!show) return false;
      clock.value += dt;
      // 沙被風吹著慢慢走。
      sands ??= scene.getObjectByName('floor43_quarry_ground');
      if (sands) sands.userData.now.value = clock.value;
      let astir = false;
      for (const v of bridges.values()) {
        const s = plan.bridge(v.c.id),
          to = s.pinned ? 0 : tilt(s.need, s.load);
        if (to !== v.to) ((v.to = to), (v.rest = false), (v.sway = 0));
        if (s.pinned !== v.pinned) ((v.pinned = s.pinned), (v.rest = false));
        if (v.rest) continue;
        astir = true;
        v.sway += dt;
        // 重物慢慢帶動橋板，到位時晃一下。
        const gap = v.to - v.angle;
        v.angle += gap * (1 - exp(-1.7 * dt));
        v.pin += ((v.pinned ? 1 : 0) - v.pin) * (1 - exp(-9 * dt));
        const wobble = 0.012 * sin(v.sway * 9) * exp(-v.sway * 0.9);
        v.g.rotation.x = v.angle + wobble;
        v.g.updateMatrixWorld(true);
        for (const o of v.ropes) stretch(o.m, o.top, o.tip.clone().applyMatrix4(v.g.matrix));
        // 橋板抬高多少，籃子就下去多少。
        v.basket.position.y = v.c.top + 0.12 + 1.9 * clamp(-v.angle / 1.23);
        v.basket.rotation.y = 0.05 * sin(v.sway * 2.2) * exp(-v.sway * 0.5);
        stretch(v.line, new T.Vector3(v.at.lx, v.c.top + 5, -(v.c.from - 0.9) - 0.32), v.basket.position.clone().add({ x: 0, y: 1.65, z: 0 }));
        v.bolt.position.y = 0.95 - 0.55 * v.pin;
        if (abs(gap) < 1e-3 && v.sway > 5 && abs(v.pin - (v.pinned ? 1 : 0)) < 1e-3) v.rest = true;
      }
      for (const [id, b] of blocks) {
        b.t = min(1, b.t + dt * 3.4);
        seat(id, spot);
        const k = smooth(b.t);
        if (b.from && b.t < 1) (b.m.position.lerpVectors(b.from, spot, k), (b.m.position.y += 0.45 * sin(pi * k)), (astir = true));
        else b.m.position.copy(spot);
        const hand = plan.held === id && held;
        b.m.rotation.y = hand ? held.yaw - turn : b.yaw;
        if (hand) astir = true;
      }
      if (drop >= 0 && drop < 9) {
        // 先往外滾一點，過了崖沿再掉下去。
        drop += dt;
        astir = true;
        const k = clamp(drop / 0.85),
          fall = clamp((drop - 0.4) / 0.55),
          z = boulder.lr + (boulder.fall.lr - boulder.lr) * smooth(k) * 0.9;
        rock.position.set(boulder.lx, decks[1].high + 0.72 - 4 * fall * fall, -z);
        rock.rotation.x = k * 3.2;
        if (drop > 1.2) ((drop = 10), (past.loose = false), seatRock());
      }
      if (freed > 0 && freed < 1.4) {
        freed += dt;
        astir = true;
        chains.forEach((c) => ((c.fall = clamp((freed - 0.16 * c.k) * 1.9)), hang(c)));
      }
      if (main.visible) {
        const y = high(wedge.lx, wedge.lr);
        shake = max(0, shake - dt);
        main.position.y += (y + 0.5 * risen - main.position.y) * (1 - exp(-7 * dt));
        main.rotation.z = 0.12 * risen * sin(risen * 5) + 0.05 * shake * sin(clock.value * 60);
        main.userData.bar.rotation.z = -0.9 - 0.5 * shake;
        main.userData.bar.visible = freed > 0 || risen > 0;
        if (shake > 0) astir = true;
      }
      return astir;
    },
    // 重來時楔子回到原位。
    reseat() {
      risen = 0;
      if (main) main.visible = !past.pried;
      clearWay();
    },
    hide() {
      root.visible = stage.visible = false;
      if (lure) lure.g.visible = false;
      scenery.revision++;
    },
    dispose() {
      stage.traverse((m) => m.isMesh && !m.isInstancedMesh && m.geometry.dispose());
      for (const g of [frame, lure?.g]) g?.removeFromParent();
    },
  };
}
