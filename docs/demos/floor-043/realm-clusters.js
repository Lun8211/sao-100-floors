import { T, cos, sin, metal, wood } from './kit.js';
import { hash, key } from './field-plan.js';
import { worlds, planting, region, local } from './realm-plan.js';
import { clock } from './field-events.js';
import { clearing } from './quarry-plan.js';
import { realmFloor } from './wild.js';
import { cobble } from './crag.js';
import { pose, slice, solid } from './footprint.js';
import { shrubs } from './thicket.js';
import { verdure } from './verdure.js';
import { strata } from './frontier.js';
import { step, tower } from './layout.js';
import { clearway } from './kiln-plan.js';
import { shore } from './lava-plan.js';
import { basalt } from './habitats.js';
import { clearway as railway } from './rail-plan.js';
import { sprig } from './whitestone.js';

// 山谷和海域沿途的可破壞物不依賴固定機位。每格最多一個穩定錨點。
const width = 7.8;
const searchRadius = 6;
const capacity = (2 * searchRadius + 1) ** 2 * 5;
const life = [41, 27, 48, 33, 44];
function anchor(i, u, v) {
  const n = hash(u, v, planting[i].seed + 381);
  if (n >>> 24 < [93, 167, 121, 95, 85][i]) return;
  const x = (u + 0.16 + (0.68 * (n & 255)) / 255) * width,
    r = (v + 0.16 + (0.68 * ((n >>> 8) & 255)) / 255) * width;
  if (!region(i, x, r, 2)) return;
  // 蒸汽峽道和窯口前要走人，不放岩堆。
  if (i === 3 && (clearway(x, r, 1.5) || shore(x, r) < 2)) return;
  // 礦軌、碼頭和決戰的台地也一樣。
  if (i === 0 && railway(x, r, 2.5)) return;
  const z = tower - r;
  if (Math.abs(x) < 27 && Math.abs(z - (i === 1 ? 127 : 0)) < 24) return;
  return { id: key(u, v), x, r, n };
}
const branch = new T.CylinderGeometry(0.8, 1, 1, 7);
// 土境的石堆和大岩塊同一種岩石。
const pebble = cobble(47, 3),
  clay = strata(4, true),
  // 算擋路範圍用的簡單形狀。
  plain = new Map([[pebble, cobble(47, 1)]]);
const scale = [1.31, 0.87, 1.08, 0.84, 1.23];
function nearby(i, x, r, visit) {
  const u = Math.floor(x / width),
    v = Math.floor(r / width);
  for (let a = u - searchRadius; a <= u + searchRadius; a++)
    for (let b = v - searchRadius; b <= v + searchRadius; b++) {
      const p = anchor(i, a, b);
      if (p && (x - p.x) ** 2 + (r - p.r) ** 2 < 39 ** 2) visit(p);
    }
}
export function clusterStream(parent) {
  const wounds = worlds.map(() => new Map()),
    dummy = new T.Object3D(),
    c = new T.Color();
  // 石堆和礦柱擋路，砍碎了就走得過去，長回來再擋。灌木和浮木不擋。
  const forms = new Map();
  let mold = null;
  const pieces = new Map(),
    visible = [];
  let last = -1,
    lastX,
    lastR,
    seed,
    dirty = true,
    next = 0;
  function hit(i, h) {
    const [x, r] = local(i, h),
      [tx, tr] = local(i, { x: h.toX ?? h.x, z: h.toZ ?? h.z });
    const dx = tx - x,
      dr = tr - r,
      length = dx * dx + dr * dr,
      marks = wounds[i];
    let total = 0;
    nearby(i, (x + tx) / 2, (r + tr) / 2, (p) => {
      const t = Math.min(1, Math.max(0, ((p.x - x) * dx + (p.r - r) * dr) / Math.max(0.001, length)));
      if (
        Math.hypot(p.x - x - dx * t, p.r - r - dr * t) > h.radius + scale[i] ||
        marks.get(p.id) > clock.value
      )
        return;
      if (marks.size >= 960) marks.delete(marks.keys().next().value);
      marks.set(p.id, clock.value + life[i]);
      dirty = true;
      total++;
    });
    return total;
  }
  // 浮木被人或冰面碰到就漂開，不會從身上穿過去。to 是要漂到離原位多遠的地方。
  const adrift = new Map();
  function shove(i, h) {
    const [x, r] = local(i, h);
    nearby(i, x, r, (p) => {
      const o = adrift.get(p.id) ?? { x: 0, r: 0, to: { x: 0, r: 0 } },
        dx = p.x + o.to.x - x,
        dr = p.r + o.to.r - r,
        far = Math.hypot(dx, dr),
        need = h.radius + 1.75;
      if (far >= need) return;
      const a = far > 0.05 ? Math.atan2(dx, dr) : (p.n & 255) * 0.0246;
      o.to = { x: x + need * sin(a) - p.x, r: r + need * cos(a) - p.r };
      if (!adrift.has(p.id) && adrift.size >= 240) adrift.delete(adrift.keys().next().value);
      adrift.set(p.id, o);
      dirty = true;
    });
  }
  let then = 0;
  function draw(i, x, r, reset) {
    const span = Math.min(0.1, Math.max(0, clock.value - then));
    then = clock.value;
    const changed =
      i !== last || seed !== planting[i].seed || Math.hypot(lastX - x, lastR - r) > 4 || reset;
    if (changed) {
      visible.length = 0;
      nearby(i, x, r, (p) => {
        if (i === 4 && clearing(p.x, p.r)) return;
        p.y = realmFloor(i, p.x, p.r);
        visible.push(p);
      });
      if (seed !== planting[i].seed) forms.clear();
      seed = planting[i].seed;
      last = i;
      lastX = x;
      lastR = r;
    }
    const marks = wounds[i],
      now = clock.value;
    if (!changed && !dirty && now < next) return visible.length;
    dirty = false;
    next = Infinity;
    for (const [k, end] of marks) {
      if (end <= now) marks.delete(k);
      else next = Math.min(next, end - 4);
    }
    for (const mesh of pieces.values()) mesh.count = 0;
    function add(geo, mat, color, x, y, z, sx, sy, sz, a, b = 0, f = 0) {
      const id = geo.id + '-' + mat.id;
      if (!pieces.has(id)) {
        const mesh = new T.InstancedMesh(geo, mat, capacity);
        // 建構時 count 預設為容量。首次建立批次時也必須從零開始寫入。
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        parent.add(mesh);
        pieces.set(id, mesh);
      }
      const mesh = pieces.get(id),
        k = mesh.count++;
      dummy.position.set(x, y, z);
      dummy.rotation.set(b, a, f, 'YXZ');
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);
      if (mold) mold.push(...slice(plain.get(geo) ?? geo, dummy.matrix.elements, mold.floor, 0.22));
      mesh.setColorAt(k, c.set(color));
    }
    for (const p of visible) {
      const o = i === 1 && adrift.get(p.id);
      if (o) {
        // 剛碰到時漂得快，越來越慢。
        const k = 1 - Math.exp(-3.4 * span);
        o.x += (o.to.x - o.x) * k;
        o.r += (o.to.r - o.r) * k;
        if (Math.hypot(o.to.x - o.x, o.to.r - o.r) > 0.01) dirty = true;
      }
      const { id, y, n } = p,
        x = p.x + (o ? o.x : 0),
        r = p.r + (o ? o.r : 0),
        remaining = (marks.get(id) ?? 0) - now;
      const age = life[i] - remaining;
      const f =
        remaining > 0
          ? T.MathUtils.smoothstep(age, 0, 0.51) * T.MathUtils.smoothstep(remaining, 0, 4)
          : 0;
      if (remaining > 0 && (age < 0.52 || remaining < 4)) dirty = true;
      const a = (n & 255) * 0.061,
        size = 0.69 + (0.73 * ((n >>> 16) & 255)) / 255;
      const tag = i * 1e10 + id;
      if (!f && (i === 0 || i > 2) && !forms.has(tag)) mold = Object.assign([], { floor: y });
      for (let j = 0; j < 3 + (n % 3); j++) {
        const b = a + j * 2.394,
          w = size * (0.55 + 0.39 * cos(b * 4) ** 2),
          d = (0.39 + f * 0.78) * w,
          px = x + d * sin(b),
          pz = -r + d * cos(b);
        const h = w * (1 - f * 0.91),
          py = y + 0.76 * sin(Math.PI * f);
        if (i === 0) sprig(add, j, n, { x, y: py, r, px, pz, w, size, a, b, f });
        if (i === 1)
          add(
            branch,
            wood,
            0x866643,
            px,
            py + 0.047,
            pz,
            0.064 * w,
            1.45 * w,
            0.064 * w,
            a + j * 0.21 + f * j,
            1.56,
          );
        // 一處一大叢，旁邊幾叢矮的。斷了就原地塌成一灘碎葉。
        if (i === 2) {
          const big = j ? 0.74 : 1.2;
          add(
            shrubs[j ? (n + j) % 3 : n % 2],
            verdure,
            [0xffffff, 0xe2efd0, 0xfff0d8, 0xd2e6d6][(n >>> (j + 3)) & 3],
            j ? p.x + 1.5 * (px - p.x) : px,
            py,
            j ? -p.r + 1.5 * (pz + p.r) : pz,
            1.3 * w * big * (1 - 0.3 * f),
            1.16 * h * big,
            1.3 * w * big * (1 - 0.3 * f),
            b,
            f * 0.16,
          );
        }
        if (i === 3) add(pebble, basalt, j % 2 ? 0x5b4c4c : 0x43393b, px, py + 0.3 * h, pz, 0.98 * w, 0.72 * h, 0.8 * w, b, 0.32 + f);
        if (i === 4)
          add(
            pebble,
            clay,
            j % 2 ? 0xb4693f : 0xd2915d,
            px,
            py + 0.22 * h,
            pz,
            1.12 * w,
            0.48 * h,
            0.73 * w,
            b,
            0.32 + f,
          );
      }
      if (mold) {
        const a = i * step;
        if (forms.size > 4000) forms.clear();
        forms.set(tag, solid(mold.map(([u, v]) => [u * cos(a) - v * sin(a), u * sin(a) + v * cos(a)]), y + 1.5));
        mold = null;
      }
    }
    // 熔岩岸邊堆著被推上來的碎石，一路沿著岸走。
    if (i === 3) {
      const u0 = Math.round(x / 2.3),
        v0 = Math.round(r / 2.3);
      for (let u = u0 - 18; u <= u0 + 18; u++)
        for (let v = v0 - 18; v <= v0 + 18; v++) {
          const n = hash(u, v, 4419),
            px = (u + (0.8 * (n & 255)) / 255) * 2.3,
            pr = (v + (0.8 * ((n >>> 8) & 255)) / 255) * 2.3,
            off = shore(px, pr);
          if (off < -0.45 || off > 0.75) continue;
          // 大塊的只在水線上，走得到的地方只有碎礫。
          const w = (off < 0.15 ? 0.24 + 0.62 * (((n >>> 16) & 255) / 255) ** 2 : 0.2) * Math.min(1, (42 - Math.hypot(px - x, pr - r)) / 8);
          if (w > 0.05 && (pieces.get(pebble.id + '-' + basalt.id)?.count ?? 0) < capacity) add(pebble, basalt, n & 1 ? 0x52474a : 0x3b3336, px, realmFloor(3, px, pr) + 0.1 * w, -pr, w * 1.25, w * 0.8, w, n & 7, 0.25);
        }
    }
    for (const m of pieces.values()) {
      m.visible = m.count > 0;
      if (m.visible)
        for (const attr of [m.instanceMatrix, m.instanceColor]) {
          attr.clearUpdateRanges();
          attr.addUpdateRange(0, m.count * attr.itemSize);
          attr.needsUpdate = true;
        }
    }
    return visible.length;
  }
  function piles(x, z) {
    const i = last;
    if (i < 0) return null;
    const [u, v] = local(i, { x, z }),
      out = [];
    for (const p of visible) {
      if (Math.abs(p.x - u) > 4 || Math.abs(p.r - v) > 4 || wounds[i].get(p.id) > clock.value) continue;
      const o = forms.get(i * 1e10 + p.id);
      if (o) out.push(o);
    }
    return out;
  }
  return {
    draw,
    piles,
    hit,
    shove,
    reset(i) {
      wounds[i].clear();
      if (i === 1) adrift.clear();
      dirty = true;
    },
    broken(i) {
      return wounds[i].size;
    },
  };
}
