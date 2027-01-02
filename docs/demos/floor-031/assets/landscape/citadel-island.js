/**
 * The land north of the town: the lake round Twin-Crest Citadel, the stepped rock it stands on, the wide ground beyond the
 * old edge of the model, the banks of the river (forest-river.js) and the cliff where the floor ends. The masonry is in citadel.js. The three wards of the citadel
 * (outline and height), the lake and the pool come from blockout.json citadel. Units: metres, world space; grass is at y = -0.1.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lumps, roadGap, workGap, YARDS } from '../materials/mud-ground.js';
import { createRockMaterial } from '../materials/rock.js';

const GRASS = -0.1;
const DECK = 80;             // half width of the paved octagon of the town
const CELL = 1.7;
const DEEP = -4.2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Distance to the edge of a polygon [[x, z], ...], positive inside. */
export function inset(outline, x, z) {
  let best = Infinity; let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [ax, az] = outline[j]; const [bx, bz] = outline[i];
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside;
  }
  return inside ? best : -best;
}

/** A point of the lake shore. `out` metres further away from the island. Straight where the bridge lands. */
export function shore({ center: [cx, cz], radii: [rx, rz] }, a, out = 0) {
  const calm = smooth(0.12, 0.35, Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))));
  const k = 1 + calm * ((lumps(Math.cos(a) * 3 + 9, Math.sin(a) * 3 + 9, 31) - 0.62) * 0.08 + (lumps(Math.cos(a) * 11 + 30, Math.sin(a) * 11 + 30, 32) - 0.5) * 0.025);
  return [cx + Math.cos(a) * (rx * k + out), cz + Math.sin(a) * (rz * k + out)];
}
/** Is this spot in the lake or on its bank? */
export const inLake = ({ center: [cx, cz], radii: [rx, rz] }, x, z, margin = 0) => Math.hypot((x - cx) / (rx + margin), (z - cz) / (rz + margin)) < 1;

/** Height of the rock of the island: h(x, z). Wards are flat; the masonry of citadel.js hides the straight steps between them. */
export function islandHeight({ wards: [lower, middle, upper], naturalFrom }) {
  return (x, z) => {
    const ragged = (lumps(x * 0.13, z * 0.13, 41) - 0.5) * 3.4 + (lumps(x * 0.4, z * 0.4, 42) - 0.5) * 1.6;
    const a = inset(lower.outline, x, z);
    if (a < 0.9) { // down to the water in broken ledges
      const t = clamp((-a + ragged * 0.9 - 1.2) / 8.5); const fall = 0.45 * t + 0.55 * (Math.floor(t * 4 + lumps(x * 0.2, z * 0.2, 43) * 0.6) / 4);
      return Math.max(DEEP, lower.y - 1.1 - fall * 8.2 + (lumps(x * 0.7, z * 0.7, 44) - 0.5) * 1.1);
    }
    let h = lower.y;
    const b = inset(middle.outline, x, z);
    const wild = smooth(naturalFrom + 3, naturalFrom - 5, z);      // the rear of the hill is bare rock and trees
    const rise = (up, d, reach) => { const t = clamp((d + reach + ragged * 0.8) / reach); return up * (0.4 * t + 0.6 * smooth(0.12, 0.3, t % 0.34 / 0.34) * 0.34 + 0.6 * Math.floor(t / 0.34) * 0.34); };
    const step = middle.y - lower.y;
    h += (1 - wild) * (b > 0.9 ? step : 0) + wild * (b > 0.4 ? step : Math.min(step, Math.max(0, rise(step, b - 0.6, 9))));
    if (inset(upper.outline, x, z) > 0.9) h += upper.y - middle.y;
    return h;
  };
}

const rockGeometry = (position, rock, index) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('rock', new THREE.Float32BufferAttribute(rock, 3));
  g.setIndex(index); g.computeVertexNormals();
  return g;
};

function hill(citadel) {
  const height = islandHeight(citadel); const [lower, middle, upper] = citadel.wards;
  const xs = lower.outline.map((p) => p[0]); const zs = lower.outline.map((p) => p[1]); const M = 15;
  const [x0, z0] = [Math.min(...xs) - M, Math.min(...zs) - M]; const nx = Math.ceil((Math.max(...xs) + M - x0) / CELL); const nz = Math.ceil((Math.max(...zs) + M - z0) / CELL);
  const position = []; const rock = []; const index = []; const high = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * CELL; const z = z0 + j * CELL; const h = height(x, z); high.push(h);
    const flat = [lower, middle, upper].some(({ outline }) => Math.abs(inset(outline, x, z)) < 2.2) ? 0 : 1;   // no jitter next to masonry
    const calm = inset(lower.outline, x, z) > 2 && (h === lower.y || h === middle.y || h === upper.y);
    position.push(x + (flat && !calm ? (lumps(x * 0.9, z * 0.9, 45) - 0.5) * 1.3 : 0), h, z + (flat && !calm ? (lumps(x * 0.9, z * 0.9, 46) - 0.5) * 1.3 : 0));
    // trodden earth in front and along the wall, grass and moss elsewhere
    const worn = calm ? smooth(-196, -176, z) * 0.9 + 0.1 : 0.15;
    rock.push(worn, h < 0.6 ? 0.25 : calm ? 1 - worn * 0.75 : 0.95, 0);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i; const b = a + 1; const d = a + nx + 1; const c = d + 1;
    if (Math.max(high[a], high[b], high[c], high[d]) <= DEEP + 0.3) continue;
    if ((i + j) % 2) index.push(a, d, c, a, c, b); else index.push(a, d, b, b, d, c);
  }
  return rockGeometry(position, rock, index);
}

/** A strip of rows of points; rows[r][k] = [x, y, z]. */
function ribbon(rows, rock) {
  const position = rows.flat(2); const index = []; const n = rows[0].length;
  for (let r = 1; r < rows.length; r++) for (let k = 1; k < n; k++) { const a = (r - 1) * n + k - 1; const c = r * n + k; index.push(a, c - 1, c, a, c, a + 1); }
  return rockGeometry(position, rows.flatMap((row, r) => row.flatMap(() => rock(r))), index);
}

const BANK = 170;
const around = (n) => Array.from({ length: n }, (_, k) => (k / n) * Math.PI * 2);

/** Where the ground ends, by direction. */
export const rimAt = (a) => 339 + (lumps(Math.cos(a) * 5 + 20, Math.sin(a) * 5 + 20, 63) - 0.5) * 10 + (lumps(Math.cos(a) * 26 + 40, Math.sin(a) * 26 + 40, 64) - 0.5) * 4;
const onRim = (a) => [Math.cos(a) * rimAt(a), Math.sin(a) * rimAt(a)];

/** The edge of the water as one line: from the end of the floor along one bank, round the lake and back along the other bank. */
function waterline(lake, river) {
  const ring = around(BANK); const wet = ring.map((a) => river.gap(...shore(lake, a)) < 0);
  const first = ring.findIndex((_, k) => !wet[k] && wet[(k + BANK - 1) % BANK]);                 // the first dry spot after the outlet
  const round = ring.map((_, k) => (first + k) % BANK).filter((k) => !wet[k]).map((k) => shore(lake, ring[k]));
  const bank = (side) => river.points.map((p) => [p.x + p.nx * p.half * side, p.z + p.nz * p.half * side])
    .filter(([x, z]) => { const [cx, cz] = lake.center; const [sx, sz] = shore(lake, Math.atan2((z - cz) / lake.radii[1], (x - cx) / lake.radii[0]), 0.6); return Math.hypot(x - cx, z - cz) > Math.hypot(sx - cx, sz - cz) && Math.hypot(x, z) < rimAt(Math.atan2(z, x)); });
  const near = ([a], b) => Math.hypot(a[0] - b[0], a[1] - b[1]); const banks = [bank(1), bank(-1)].sort((a, b) => near(a, round[0]) - near(b, round[0]));
  return [...banks[0].reverse(), ...round, ...banks[1]];
}

function bank(line, centre) {
  // the water is always on the same side of the line; the middle of the lake tells which
  const k = line.reduce((best, p, i) => (Math.abs(p[0]) + (p[1] < -200 ? 0 : 999) < Math.abs(line[best][0]) + (line[best][1] < -200 ? 0 : 999) ? i : best), 0);
  const slope = line.map((_, i) => { const a = line[Math.max(0, i - 1)]; const b = line[Math.min(line.length - 1, i + 1)]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const s = Math.sign(slope[k][0] * (centre[0] - line[k][0]) + slope[k][1] * (centre[1] - line[k][1]));
  const rough = (i, r) => (lumps(line[i][0] * 0.4, line[i][1] * 0.4, 50 + r) - 0.5) * 1.1;
  const row = (out, y) => line.map(([x, z], i) => { const d = s * (out + rough(i, out * 7 | 0) * (out ? 0.7 : 0)); return [x + slope[i][0] * d, y + (out ? rough(i, (out * 7 | 0) + 9) * 0.4 : 0), z + slope[i][1] * d]; });
  return ribbon([row(0, GRASS), row(0.5, GRASS - 0.55), row(0.95, -1.5), row(1.9, -3.4)], (r) => [0.2, r < 2 ? 0.9 : 0.25, 0]);
}

/** Broken cliff all round the floor, going down into the clouds and drawing in like the picture on the map. */
function edge(river) {
  const n = 520; const ring = [...around(n), Math.PI * 2];
  const row = (out, y, wild) => ring.map((a, i) => {
    const [x, z] = onRim(a); const k = (r) => lumps((i % n) * 0.31 + r, y * 0.13, 65 + r) - 0.5; const l = Math.hypot(x, z);
    const low = (y > -3.5 && river.gap(x, z) < 1 ? -3.6 : y) + (y < -5 ? (lumps(Math.cos(a) * 7 + 50, Math.sin(a) * 7 + 50, 78) - 0.5) * Math.min(14, -y * 0.45) : 0);           // the river goes through
    const ledge = y > -11 && y < -8 ? smooth(0.42, 0.62, lumps(Math.cos(a) * 9 + 30, Math.sin(a) * 9 + 30, 77)) : 1;   // the ledge comes and goes
    const d = out * ledge + k(1) * wild; return [x + (x / l) * d, low + (y < -1 ? k(2) * wild * 0.6 : 0), z + (z / l) * d];
  });
  return ribbon([row(0, GRASS, 0), row(0.7, -1.3, 0.8), row(0.4, -9, 4), row(3.4, -10.5, 4), row(1, -24, 7), row(4.5, -26, 6), row(-3, -29, 7), row(-6, -46, 9), row(-2, -48, 8), row(-9, -51, 9), row(-26, -76, 14)].reverse(), (r) => [0.1, r > 8 ? 0.9 : 0.2, 0]);
}

/** Boulders on the last metres of ground and along the river. */
function boulders(river) {
  const position = []; const p = new THREE.Vector3();
  const stone = (x, z, size, y, seed) => {
    const ball = new THREE.IcosahedronGeometry(1, size > 1.1 ? 1 : 0); const at = ball.attributes.position;
    for (let i = 0; i < at.count; i++) { p.fromBufferAttribute(at, i); const k = size * (0.72 + 0.5 * lumps(p.x * 2 + seed, p.z * 2 + p.y * 3 + seed, 91)); position.push(x + p.x * k * 1.25, y + p.y * k * 0.72, z + p.z * k); }
    ball.dispose();
  };
  for (let i = 0; i < 300; i++) {
    const a = (i / 300) * Math.PI * 2 + lumps(i * 1.7, 2, 92) * 0.02; const size = 0.35 + lumps(i * 2.3, 5, 93) ** 3 * 3.2; const [x, z] = onRim(a); const k = 1 - (1.4 + size + lumps(i * 1.3, 9, 94) * 5) / Math.hypot(x, z);
    if (river.gap(x * k, z * k) > 1 && Math.hypot(x * k - YARDS.lookout.x, z * k - YARDS.lookout.z) > YARDS.lookout.r) stone(x * k, z * k, size, GRASS + size * 0.12, i);
  }
  for (let i = 0, n = 0; i < 700 && n < 90; i++) { // lying about in the meadows
    const a = lumps(i * 1.7, 3, 98) * 7 + 0.6; const r = 128 + lumps(i * 2.3, 8, 99) * 190; const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    if ((x > 60 && z < 150) || z < -85 || roadGap(x, z) < 6 || workGap(x, z) < 6 || river.gap(x, z) < 6 || (x < -70 && Math.abs(z + 45) < 75 && x > -165)) continue;
    const many = 1 + Math.floor(lumps(i * 3.1, 4, 100) * 4.5); n += many;
    for (let j = 0; j < many; j++) { const size = 0.3 + lumps(i * 5.1 + j, 7, 101) ** 3 * 2.4; stone(x + lumps(i + j * 3, 1, 102) * 6, z + lumps(i + j * 3, 5, 103) * 6, size, GRASS + size * 0.08, i + j * 13); }
  }
  river.points.forEach((q, i) => { for (const s of [-1, 1]) for (let j = 0; j < 2; j++) {
    const roll = lumps(i * 3.7 + j * 9, s * 5, 95); if (roll < 0.42 || Math.hypot(q.x, q.z) > 326 || i < 12) continue;
    const size = 0.25 + lumps(i * 1.9 + j, s * 8, 96) ** 3 * 1.7; const out = q.half + 0.7 - lumps(i * 2.9 + j * 3, s, 97) * 2.3; const wet = out < q.half - 0.2;
    const [x, z] = [q.x + q.nx * out * s, q.z + q.nz * out * s]; if (river.bridges.some((b) => Math.hypot(b.x - x, b.z - z) < b.length / 2 + 2)) continue;
    stone(x, z, size, wet ? -2.05 + size * 0.2 : GRASS - 0.05, i + s * 40 + j * 7);
  } });
  return rockGeometry(position, position.map((_, i) => (i % 3 === 1 ? 0.75 : 0)), position.slice(position.length * 2 / 3).map((_, i) => i));
}

/** Island, banks, boulders and the edge of the floor in one mesh. */
export function createIslandRock(citadel, river) {
  const parts = [hill(citadel), bank(waterline(citadel.lake, river), citadel.lake.center), edge(river), boulders(river)];
  const mesh = new THREE.Mesh(mergeGeometries(parts), createRockMaterial({ colour: 0xd8d2c6 }));
  for (const g of parts) g.dispose();
  mesh.name = 'island_rock';
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Grass from the deck of the town to the edge of the floor, open where lake and river are; replaces the round lawn baked into the town model. */
export function createLand(grass, lake, river) {
  const across = DECK / Math.cos(Math.PI / 8); const flat = ([x, z]) => new THREE.Vector2(x, -z);
  const line = waterline(lake, river); const [from, to] = [line.at(-1), line[0]].map(([x, z]) => Math.atan2(z, x));
  const turn = Math.PI * 2 - Math.abs(from - to); const way = Math.sign(from - to); const n = 420;   // the long way round, away from the outlet
  const shape = new THREE.Shape([...line, ...Array.from({ length: n + 1 }, (_, i) => onRim(from + (way * turn * i) / n))].map(flat));
  shape.holes.push(new THREE.Path(around(8).map((a) => flat([Math.cos(a + Math.PI / 8) * (across - 0.05), Math.sin(a + Math.PI / 8) * (across - 0.05)]))));
  const g = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  const { position, uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i) / 6, position.getZ(i) / 6);
  const material = grass.clone(); material.vertexColors = false; material.name = 'grass_land';
  material.onBeforeCompile = (shader) => { // wide patches, so that the texture does not repeat to the horizon
    shader.vertexShader = `varying vec2 vLand;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLand = position.xz;');
    shader.fragmentShader = `varying vec2 vLand;
      float landSpot(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float landLump(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(landSpot(i), landSpot(i + vec2(1.0, 0.0)), f.x), mix(landSpot(i + vec2(0.0, 1.0)), landSpot(i + 1.0), f.x), f.y); }
      ${shader.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>
        float patches = landLump(vLand * 0.035) * 0.6 + landLump(vLand * 0.13 + 7.0) * 0.4;
        diffuseColor.rgb *= mix(vec3(0.72, 0.78, 0.66), vec3(1.18, 1.12, 0.92), patches);
        float far = length(vViewPosition);
        float dry = smoothstep(0.5, 0.78, landLump(vLand * 0.021 + 31.0) * 0.7 + landLump(vLand * 0.09 + 3.0) * 0.3);          // hay-coloured meadows
        float deep = smoothstep(0.52, 0.8, landLump(vLand * 0.016 + 77.0) * 0.75 + landLump(vLand * 0.11 + 13.0) * 0.25);       // clover in the hollows
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.75, 1.42, 0.95) + vec3(0.012, 0.009, 0.0), dry * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.8, 0.72), deep * 0.7);
        float tufts = landLump(vLand * 1.7) * 0.55 + landLump(vLand * 4.3 + 5.0) * 0.45;                                      // close by, blades in clumps
        diffuseColor.rgb *= mix(1.0, 0.62 + 0.76 * tufts, smoothstep(110.0, 12.0, far));
        vec2 bloom = floor(vLand * 2.6); float is = step(0.965, landSpot(bloom)) * smoothstep(0.55, 0.7, landLump(vLand * 0.06 + 50.0)) * smoothstep(42.0, 14.0, far);
        float dot3 = smoothstep(0.17, 0.09, length(fract(vLand * 2.6) - 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, landSpot(bloom + 9.0) > 0.45 ? vec3(0.62, 0.6, 0.5) : vec3(0.6, 0.46, 0.08), is * dot3);`);
  };
  material.customProgramCacheKey = () => 'floor31-land';
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'grass_land'; mesh.position.y = GRASS; mesh.receiveShadow = true;
  return mesh;
}

/**
 * Lake, river and the pool of the upper ward: { mesh, update(dt) }. The attribute `edge` is 1 at the bank and 0 in open water;
 * `stream` is metres across and along the river, and 1 where the water flows.
 */
export function createWater({ lake, pool }, river, riverY) {
  const position = []; const edge = []; const index = []; const rings = [[1.5, 1], [-3, 0.75], [-9, 0.2], [-34, 0]]; const [cx, cz] = lake.center;
  rings.forEach(([out, near], r) => { for (let k = 0; k <= BANK; k++) {
    const [x, z] = shore(lake, (k / BANK) * Math.PI * 2, out); position.push(x, lake.y, z); edge.push(near * smooth(-1, 5, river.gap(x, z)));
    if (r && k) { const c = r * (BANK + 1) + k; const a = c - BANK - 2; index.push(a, a + 1, c, a, c, c - 1); }
  } });
  const middle = position.length / 3; position.push(cx, lake.y, cz); edge.push(0);
  for (let k = 1; k <= BANK; k++) { const a = 3 * (BANK + 1) + k - 1; index.push(a, a + 1, middle); }
  const p = position.length / 3; const [hx, hz] = [pool.halfWidth, pool.halfDepth];
  for (const [x, z] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) { position.push(pool.center[0] + x, pool.y, pool.center[1] + z); edge.push(0.3); }
  index.push(p, p + 2, p + 1, p, p + 3, p + 2);
  const still = position.length / 3; const stream = new Array(still * 3).fill(0); const lanes = [[-1, 1], [-0.62, 0.35], [0, 0.12], [0.62, 0.35], [1, 1]];
  const [cx0, cz0] = lake.center; const start = river.points.findIndex((q) => Math.hypot((q.x - cx0) / lake.radii[0], (q.z - cz0) / lake.radii[1]) > 0.93);
  const flow = river.points.slice(start).filter((q) => Math.hypot(q.x, q.z) < rimAt(Math.atan2(q.z, q.x)) + 0.5); const last = flow.at(-1);
  const rows = flow.map((q) => [q, 0, riverY, 0]);
  for (const [out, down] of [[2, -0.3], [3.4, -2.5], [4.6, -9], [6, -70]]) rows.push([last, out, riverY + down, 1]);      // over the edge
  rows.forEach(([q, out, y, falls], r) => lanes.forEach(([side, near], k) => {
    const d = side * (q.half + (falls ? -0.6 : 1.3)); position.push(q.x + q.nx * d + q.nz * out, y, q.z + q.nz * d - q.nx * out);
    edge.push(falls ? 0.95 : near * smooth(0, 3, r)); stream.push(d, q.along + out - (y - riverY), 1);
    if (r && k) { const c = still + r * 5 + k; index.push(c - 6, c - 5, c, c - 6, c, c - 1); }
  }));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1)); g.setAttribute('stream', new THREE.Float32BufferAttribute(stream, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(edge.flatMap(() => [0, 1, 0]), 3)); g.setIndex(index);
  const time = { value: 0 };
  const material = new THREE.MeshStandardMaterial({ color: 0x17363c, roughness: 0.1, metalness: 0, envMapIntensity: 2.6, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = `attribute float edge;\nattribute vec3 stream;\nuniform float uTime;\nvarying float vEdge;\nvarying vec2 vPool;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vEdge = edge; vPool = stream.z > 0.5 ? vec2(stream.x, stream.y - uTime * 1.1) : position.xz;');
    shader.fragmentShader = `uniform float uTime;\nvarying float vEdge;\nvarying vec2 vPool;
      float drop(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float swell(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(drop(i), drop(i + vec2(1.0, 0.0)), f.x), mix(drop(i + vec2(0.0, 1.0)), drop(i + 1.0), f.x), f.y); }
      float sea(vec2 p) { return swell(p * 0.55 + vec2(uTime * 0.22, uTime * 0.11)) + 0.5 * swell(p * 1.3 - vec2(uTime * 0.18, uTime * 0.31)) + 0.22 * swell(p * 3.1 + vec2(uTime * 0.5, -uTime * 0.4)); }
      ${shader.fragmentShader}`
      .replace('#include <map_fragment>', `
        float wide = swell(vPool * 0.045 + uTime * 0.01);
        diffuseColor.rgb = mix(diffuseColor.rgb * (0.75 + 0.5 * wide), vec3(0.075, 0.125, 0.105), smoothstep(0.1, 0.9, vEdge));
        float lap = smoothstep(0.72, 0.95, vEdge + (swell(vPool * 1.4 + uTime * 0.25) - 0.5) * 0.42);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.48, 0.48), lap * 0.42);
        float beat = fract(vEdge * 2.6 - uTime * 0.09 + swell(vPool * 0.35) * 0.9);                                         // ripples that run up the shore
        float foam = smoothstep(0.8, 0.95, beat) * smoothstep(1.0, 0.95, beat) * smoothstep(0.35, 0.9, vEdge) * (0.35 + 0.65 * swell(vPool * 2.3 + uTime * 0.2));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.68, 0.68), foam * 0.65);`)
      .replace('#include <normal_fragment_maps>', `{
        float far = length(vViewPosition); float k = 0.34 * smoothstep(260.0, 8.0, far) + 0.03; float e = 0.12 + far * 0.004;
        float h = sea(vPool); vec2 slope = vec2(sea(vPool + vec2(e, 0.0)) - h, sea(vPool + vec2(0.0, e)) - h) / e;
        normal = normalize((viewMatrix * vec4(-slope.x * k, 1.0, -slope.y * k, 0.0)).xyz); }`);
  };
  material.customProgramCacheKey = () => 'floor31-water';
  const mesh = new THREE.Mesh(g, material);
  mesh.name = 'water'; mesh.receiveShadow = true;
  return { mesh, update(dt) { time.value += dt; } };
}

/** Trees of the island, as forest.pines entries: on the shore, behind the wall and up the wild rear slope. */
export function islandPines(citadel) {
  const height = islandHeight(citadel); const [lower, middle, upper] = citadel.wards; const pines = [];
  const busy = [...citadel.halls, ...citadel.houses];
  const add = (x, z, scale) => { if (!pines.some((p) => Math.hypot(p[1] - x, p[3] - z) < 2.4 + scale)) pines.push(['island', x, height(x, z) - 0.25, z, scale]); };
  for (let i = 0; i < 2600 && pines.length < 175; i++) {
    const x = -92 + lumps(i * 1.37, 3.1, 71) * 184; const z = -278 + lumps(i * 2.11, 8.7, 72) * 160; const size = lumps(i * 1.9, 5.3, 73);
    const a = inset(lower.outline, x, z); const b = inset(middle.outline, x, z);
    if (a < -1.5) { if (a > -6 && Math.abs(x) > 16 && height(x, z) > 0.2) add(x, z, 0.45 + size * 0.5); continue; }   // outside the wall
    if (a < 4 || busy.some((h) => Math.hypot(h.x - x, h.z - z) < Math.max(h.w, h.d) / 2 + 2.4)) continue;
    if (b < 0 && z < citadel.naturalFrom - 4 && !(b < -11 && a < 7)) add(x, z, 0.85 + size * 0.85);                                          // the wood on the rear slope
    if (b > 2 && inset(upper.outline, x, z) < -3 && z < citadel.naturalFrom - 14) add(x, z, 0.7 + size * 0.6);
  }
  for (const [x, z] of [[-26, -178], [26, -178], [-26, -190], [26, -190]]) pines.push(['garden', x, upper.y - 0.1, z, 0.5]);
  for (const [x, z] of [[-24.2, -159.4], [-12.8, -159.4], [24.2, -159.4], [12.8, -159.4], [42, -164], [-42, -164]]) pines.push(['garden', x, middle.y - 0.1, z, 0.62]);
  return pines;
}
