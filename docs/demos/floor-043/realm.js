import { clusterStream } from './realm-clusters.js';
import { T, group } from './kit.js';
import { step, tower } from './layout.js';
import { worlds, region, local, worldPoint, spacing, profiles, plant, starts } from './realm-plan.js';
import {
  patches,
  slots,
  revision,
  condition,
  clearField,
  weather,
  strikeWorld,
  durations,
} from './field-events.js';
import { windowOf, culled, fieldEye, layer, material, setMark, footing, understudy } from './bloom.js';
import { breeze } from './field-wind.js';
import { climateBand } from './realm-air.js';
import { bridgeAt, sparse } from './quarry-plan.js';
import { realmFloor } from './wild.js';
import { shore } from './lava-plan.js';
export function floorAt(id, p) {
  const i = worlds.indexOf(id);
  if (i < 0) return footing(id, p);
  const [x, r] = local(i, p);
  if (!region(i, x, r)) return null;
  return (i === 4 ? bridgeAt(x, r) : null) ?? realmFloor(i, x, r);
}
export function arrive(i, camera, pivot, spot = starts[i]) {
  const [x, z] = spot,
    r = tower - z;
  if (!region(i, x, r, 1)) return false;
  const p = worldPoint(i, x, r),
    q = worldPoint(i, x + (i === 4 ? 1 : 0), r + 12);
  const y = realmFloor(i, x, r);
  camera.position.set(p.x, y + (i === 1 ? 1.94 : 1.73), p.z);
  const ahead = region(i, x, r + 12, 1) ? realmFloor(i, x, r + 12) : y;
  pivot.set(q.x, y + T.MathUtils.clamp(ahead - y, -6, 8) - (i === 2 ? 0.36 : 1.42), q.z);
  camera.lookAt(pivot);
  camera.zoom = 1;
  camera.updateProjectionMatrix();
  return true;
}
export function realmScenes(scene, landforms) {
  const root = group(scene),
    fx = climateBand(root),
    clusters = clusterStream(root);
  const batches = [layer(0, 9600), layer(1, 4800), layer(2, 920), layer(3, 296)];
  const mats = new Map(),
    visible = new Map(),
    tiles = new Map();
  const latest = worlds.map(() => null);
  let cone;
  let index = -1,
    stamp = -1,
    ox,
    or,
    quality,
    builds = 0;
  const stats = {};
  function tile(i, u, v) {
    const id = u * 32768 + v;
    if (tiles.has(id)) return tiles.get(id);
    const cells = [];
    for (let a = u * 16; a < u * 16 + 16; a++)
      for (let d = v * 16; d < v * 16 + 16; d++) {
        const p = {};
        if (!plant(i, a, d, p)) continue;
        // 石台和運石道上只剩縫裡長得出花。
        if (i === 4 && sparse(p.x, p.r, ((p.gene >>> 18) & 255) / 255)) continue;
        // 花不長在熔岩裡，岸邊太燙的地方也沒有。
        if (i === 3 && shore(p.x, p.r) < 1.1) continue;
        const h = realmFloor(i, p.x, p.r);
        p.h = h;
        const axis = (n) => T.MathUtils.clamp(Math.round(n * 96 + 128), 0, 255);
        p.gradient =
          i === 1
            ? 32896
            : axis((realmFloor(i, p.x + 0.45, p.r) - h) / 0.45) +
              256 * axis((realmFloor(i, p.x, p.r - 0.45) - h) / 0.45);
        cells.push(p);
      }
    if (tiles.size >= 184) tiles.delete(tiles.keys().next().value);
    tiles.set(id, cells);
    return cells;
  }
  function rebuild(i, x, r, budget) {
    visible.clear();
    ox = x;
    or = r;
    builds++;
    for (const b of batches) b.n = 0;
    const a = Math.floor(x / (spacing * 16)),
      d = Math.floor(r / (spacing * 16)),
      n = budget < 0.75 ? 4 : 6;
    const far = budget < 0.75 ? 15 : 22;
    for (let u = a - n; u <= a + n; u++)
      for (let v = d - n; v <= d + n; v++) {
        if ((u - a) ** 2 + (v - d) ** 2 > (n + 0.4) ** 2) continue;
        for (const p of tile(i, u, v)) {
          const ds = (p.x - x) ** 2 + (p.r - r) ** 2,
            g = p.gene,
            coin = ((g >>> 8) & 255) / 256;
          if (ds > far * far) continue;
          const l =
            ds < (2.1 + 2.76 * coin) * budget
              ? 3
              : ds < (8 + 9 * coin) * budget
                ? 2
                : ds < (48 + 56 * coin) * budget
                  ? 1
                  : 0;
          // 近景投影花株完整保留，只裁掉鏡頭外且不投影的中遠景。
          if (l < 2 && culled(cone, p.x - x, p.r - r, ds, 3.6)) continue;
          if (!l && ((g >>> 16) & 255) / 256 > budget * (0.92 - (0.72 * ds) / (far * far))) continue;
          const b = batches[l];
          if (b.n >= b.plot.count) continue;
          const j = b.n++;
          b.plot.setXYZW(j, p.x, p.h, -p.r, p.gradient);
          const arr = b.gene.array;
          arr[j * 4] = (g >>> 16) & 255;
          arr[j * 4 + 1] = T.MathUtils.clamp(Math.round((p.size - 0.37) * 236), 0, 255);
          arr[j * 4 + 2] = g >>> 24;
          arr[j * 4 + 3] = p.tone;
          visible.set(p.id, 4 * j + l);
          setMark(b, j, patches[5 + i].get(p.id));
        }
      }
    for (const b of batches) b.commit(budget);
    Object.assign(stats, {
      builds,
      plants: visible.size,
      macro: batches[3].n,
      bytes: 32 * visible.size,
    });
  }
  function wardrobe(i) {
    const shape = profiles[i][6];
    if (!mats.has(i)) mats.set(i, [material(shape, false, i), material(shape, true, i)]);
    return mats.get(i);
  }
  function update(i, p, budget, camera) {
    root.visible = i >= 0;
    if (i < 0) return;
    const [x, r] = local(i, p),
      dirty = slots[5 + i];
    const reset = index !== i || stamp !== revision;
    if (index !== i) {
      root.rotation.y = -i * step;
      const shape = profiles[i][6];
      for (const b of batches) b.mount(root, shape, ...wardrobe(i), i === 1);
    }
    fieldEye.value.set(x, p.y, -r);
    breeze.value = weather() * (i === 2 ? 0.63 : 1);
    if (reset) tiles.clear();
    const view = windowOf(camera, i, 0);
    const turned = !cone || Math.abs(view.a - cone.a) > 0.28 || view.angle < cone.angle - 0.04;
    if (reset || turned || quality !== budget) cone = view;
    if (reset || turned || quality !== budget || Math.hypot(ox - x, or - r) > 1.33)
      rebuild(i, x, r, budget);
    else if (dirty.size) {
      for (const b of batches) {
        b.lo = Infinity;
        b.hi = -1;
      }
      for (const key of dirty) {
        const ref = visible.get(key);
        if (ref === undefined) continue;
        const j = ref >> 2,
          b = batches[ref % 4];
        setMark(b, j, patches[5 + i].get(key));
        b.lo = Math.min(j, b.lo);
        b.hi = Math.max(j, b.hi);
      }
      for (const b of batches)
        if (b.hi >= 0) {
          b.hurt.addUpdateRange(b.lo * 3, 3 * (b.hi - b.lo + 1));
          b.hurt.needsUpdate = true;
        }
    }
    dirty.clear();
    index = i;
    stamp = revision;
    quality = budget;
    Object.assign(
      stats,
      {
        groups: clusters.draw(i, x, r, reset),
        destroyed: clusters.broken(i),
        id: worlds[i],
        tiles: tiles.size,
        budget,
      },
      fx(i, x, p.y, r, budget, reset),
    );
  }
  function hit(i, h, animate, landmarks = true) {
    if (
      !Number.isInteger(i) ||
      !worlds[i] ||
      !h ||
      typeof h.kind !== 'string' ||
      h.toX === null ||
      h.toZ === null ||
      !Object.hasOwn(durations, h.kind) ||
      ![h.x, h.z, h.toX ?? h.x, h.toZ ?? h.z, h.radius].every(Number.isFinite) ||
      h.radius <= 0 ||
      h.radius > 12
    )
      return 0;
    const dx = (h.toX ?? h.x) - h.x,
      dz = (h.toZ ?? h.z) - h.z;
    const len = Math.hypot(dx, dz);
    if (len > 40) return 0;
    const flowers = strikeWorld(i, h);
    let count = 0;
    if (h.kind === 'step' && i === 1) clusters.shove(i, h);
    if (h.kind !== 'step') {
      count += clusters.hit(i, h);
      // 步行時大樹和礦柱仍有碰撞，只折斷路旁的花草和小灌叢。
      const n = landmarks ? Math.max(1, Math.ceil(len / 1.6)) : 0;
      for (let k = 0; landmarks && k <= (len ? n : 0); k++)
        count += landforms.at(
          worlds[i],
          {
            x: h.x + (k * dx) / n,
            z: h.z + (k * dz) / n,
            radius: h.radius + [1.55, 2, 1, 1.83, 1.92][i],
          },
          animate,
        );
    }
    if (h.kind !== 'step')
      latest[i] = { source: h.actor || 'player', kind: h.kind, flowers, parts: count };
    return flowers + count;
  }
  return {
    update,
    understudies: () => worlds.map((_, i) => understudy(profiles[i][6], wardrobe(i), i * step, i === 1)),
    hit,
    piles: clusters.piles,
    stats,
    reset(i) {
      clearField(5 + i);
      clusters.reset(i);
      latest[i] = null;
    },
    report(i) {
      return { ...stats, lastHit: latest[i], ...condition(5 + i) };
    },
  };
}
