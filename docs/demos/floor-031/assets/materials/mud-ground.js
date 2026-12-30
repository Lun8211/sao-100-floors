/**
 * Trodden earth for Floor 31: the ground of the slum and the roads outside the town wall. It replaces the flat rectangle
 * baked into the town model. One mesh: mud with stones, straw and cart ruts, wet hollows with standing water, and an uneven
 * edge that breaks up into the grass. Units: metres; the grass is at y = -0.1.
 */
import * as THREE from 'three';
import { mulberry32 } from '../architecture/building-kit.js';
import { makeCanvas, makeTexture, reliefMaps } from '../vegetation/forest.js';

const GRASS = -0.1;
const CELL = 1.6;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Smooth value noise, about 0 to 1, one lump per unit. */
export function lumps(x, z, seed = 0) {
  const at = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
  const i = Math.floor(x); const j = Math.floor(z);
  const u = smooth(0, 1, x - i); const v = smooth(0, 1, z - j);
  return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
}

/** Clearing of the woodcutters at the edge of the wood; no trees stand in it. */
export const CAMP = { x: 84, z: 116, r: 13 };
/** Yards of waysides.js: trodden ground, no trees. */
export const YARDS = { caravan: { x: -17, z: 106, r: 11 }, kilns: { x: -104, z: 38, r: 10 }, quarry: { x: 133, z: -109, r: 9 }, lookout: { x: 258.3, z: 198.9, r: 13 } };
/** Clearings that break up the wood: grass, no trees. */
export const GLADES = [{ x: 97, z: -30, r: 11 }, { x: 102, z: 53, r: 11 }, { x: 142, z: 22, r: 11 }, { x: 152, z: 92, r: 12 }, { x: 98, z: -72, r: 9 }, { x: 137, z: -46, r: 9 }];
/** Fields in the southern meadow: closed line of the wall, what grows there, and where. */
export const FIELDS = [
  { wall: [[-48, 98], [-82, 82], [-102, 110], [-64, 132], [-48, 98]], kind: 'hay', at: [-74, 106], yaw: 0.4 },
  { wall: [[24, 124], [66, 135], [57, 170], [14, 161], [24, 124]], kind: 'crops', at: [40, 147], yaw: -0.25 },
];
export const HEDGES = [[[-14, 128], [-26, 158], [-60, 170]], [[-112, 58], [-128, 84], [-118, 116]], [[72, 160], [66, 190]]];
/** The wall round the land of the town: it stands where walk-ground.bin ends (allowed() in build_walk_ground.html), so that nobody runs into nothing. */
const arc = (radius, from, to, n, [cx, cz] = [0, 0]) => Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [cx + radius * Math.cos(a), cz + radius * Math.sin(a)]; });
export const BOUNDARY = [
  [...arc(224.2, 64, 240, 25), [-100.5, -200.4]],                                       // the meadow, from the south-east round to the lake; pieces of 5.5 m, so that hedges close up
  [arc(224.2, 64, 64, 1)[0], [103, 200.1], [245, 200.1], ...arc(13.3, 168, 106, 3, [258.3, 198.9])],   // the wood, and round the lookout to the brink
  [[100, -215.1], [160, -215.1]], [[231, -215.1], [246.5, -215.1]],                     // behind the mine
  arc(326.3, -41.2, 35.3, 16),                                                          // the wood, before the edge of the floor
];
const lines = [...FIELDS.map((f) => f.wall), ...HEDGES, ...BOUNDARY];
/** Metres of free ground between a spot and the nearest yard, clearing, field or hedge; negative inside. */
export const workGap = (x, z) => Math.min(...[...Object.values(YARDS), ...GLADES].map((c) => Math.hypot(c.x - x, c.z - z) - c.r), ...lines.map((l) => toRoad(l, x, z)), ...FIELDS.map(({ at }) => Math.hypot(at[0] - x, at[1] - z) - 20));

/** The roads of the map (floor-031.webp): from the east gate a winding one north over the river into the mine, and one south-east through the wood to the edge. */
export const FOREST_ROADS = [
  { half: 2.7, wet: 0.14, points: bend([[76, 0], [84, 0.5], [94, 0], [104, -5], [113, -17], [116, -32], [109, -46], [105, -59], [111.6, -72.4], [121, -80], [130.4, -87.6], [137, -99], [146, -113], [158, -127], [168, -138]], 3) },
  { half: 2.2, wet: 0.14, points: bend([[95, 0], [106, 6], [118, 20], [127, 39], [140, 56], [160, 66], [182, 78], [204, 98], [222, 122], [238, 150], [252, 194]], 3) },
  // not on the map: the loggers' road from the south gate past their camp into the wood
  { half: 1.9, wet: 0.12, points: bend([[4, 90], [15, 104], [34, 112], [55, 111], [74, 102], [94, 95], [110, 79], [119, 58], [125, 36]], 3) },
];

/** Metres from the middle of the nearest road outside the wall. */
export const roadGap = (x, z) => ROADS.reduce((best, { points }) => Math.min(best, toRoad(points, x, z)), Infinity);

/** Roads outside the wall: points, half width, and how wet they are. */
export const ROADS = [
  ...FOREST_ROADS,
  { half: 2.3, wet: 0.3, points: [[-77, 0], [-84, 0.3], [-93, -0.8], [-103, 0.6], [-113, -2.5], [-121, -9], [-122.5, -20], [-128.5, -25.3], [-134.5, -28.8], [-139, -31.5], [-145, -38]] },                    // west gate into the slum
  // round the slum to the landing on the lake
  { half: 1.5, wet: 0.16, points: bend([[-145, -38], [-151, -55], [-146, -80], [-131, -101], [-110, -113], [-88, -113], [-70, -106], [-62, -98], [-52, -78]], 3) },
  { half: 1.4, wet: 0.1, points: [[-52, -78], [-34, -86], [-16, -87], [-2, -83]] },                                               // slum to the north gate
  { half: 1.6, wet: 0.12, points: [[-3.5, 93], [-9, 99], [-17, 105]] },                                                              // south gate to the caravan yard
  { half: 1.3, wet: 0.12, points: [[-86, 24], [-94, 31], [-104, 37]] },                                                              // to the charcoal kilns
  { half: 2, wet: 0.12, points: [[142, -107], [133, -109]] },                                                                        // quarry yard
  { half: 2, wet: 0.1, points: [[252, 194], [258.3, 198.9]] },                                                                      // the last metres to the lookout
  { half: 1.3, wet: 0.12, points: bend([[-2, -83], [14, -87], [34, -94], [56, -100.5]], 3) },                                          // north gate to the jetty
  { half: 1.3, wet: 0.14, points: bend([[-127, -104], [-122, -125], [-115, -145], [-107, -158]], 3) },                              // to the boathouse
  { half: 1.3, wet: 0.1, points: [[-84, 4], [-86, 22], [-83, 40], [-66, 60], [-44, 80], [-26, 89], [-15.5, 86.5]] },                   // round the wall to the south gate
];

// A smooth line through `points`, one point every `step` metres.
function bend(points, step) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  return curve.getSpacedPoints(Math.round(curve.getLength() / step)).map(({ x, z }) => [x, z]);
}

// Distance to a polyline.
export function toRoad(points, x, z) {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1]; const [bx, bz] = points[i];
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2));
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
  }
  return best;
}

// Seamless: soil in clods, pebbles pressed in, straw, and a few hoof and boot marks.
function mudTextures(rng) {
  const size = 512;
  const colour = makeCanvas(size); const height = makeCanvas(size);
  const c = colour.getContext('2d'); const h = height.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#5d4936'; c.fillRect(0, 0, size, size);
  h.fillStyle = '#808080'; h.fillRect(0, 0, size, size);
  const wrapped = (x, y, r, draw) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) if (x + dx > -r && x + dx < size + r && y + dy > -r && y + dy < size + r) draw(x + dx, y + dy); };
  const blob = (ctx, x, y, r, fill, alpha, squash = 1, turn = 0) => {
    ctx.globalAlpha = alpha; ctx.fillStyle = fill;
    wrapped(x, y, r * 1.3, (px, py) => { ctx.beginPath(); ctx.ellipse(px, py, r, r * squash, turn, 0, 7); ctx.fill(); });
  };
  for (let i = 0; i < 260; i++) { const x = rng() * size; const y = rng() * size; const r = 14 + rng() * 50; blob(c, x, y, r, rng() < 0.5 ? '#46362a' : '#75604a', 0.1, 0.5 + rng() * 0.5, rng() * 3); blob(h, x, y, r, rng() < 0.5 ? '#000' : '#fff', 0.05, 0.6, rng() * 3); }
  for (let i = 0; i < 2600; i++) { // clods
    const x = rng() * size; const y = rng() * size; const r = 1.5 + rng() * 5; const l = rng();
    blob(h, x, y, r, l < 0.45 ? '#202020' : '#e0e0e0', 0.22, 0.7, rng() * 3);
    blob(c, x, y, r, l < 0.45 ? '#33271d' : '#8b7258', 0.2, 0.7, rng() * 3);
  }
  for (let i = 0; i < 34; i++) { // boots and hooves
    const x = rng() * size; const y = rng() * size; const turn = rng() * 6.3;
    blob(h, x, y, 13, '#101010', 0.5, 0.42, turn); blob(c, x, y, 13, '#33271d', 0.4, 0.42, turn);
    const q = [x + Math.cos(turn) * 17, y + Math.sin(turn) * 17]; blob(h, ...q, 6, '#101010', 0.5, 0.8, turn); blob(c, ...q, 6, '#33271d', 0.4, 0.8, turn);
  }
  for (let i = 0; i < 230; i++) { // stones
    const x = rng() * size; const y = rng() * size; const r = 2 + rng() ** 3 * 13; const l = 96 + rng() * 60; const q = 0.6 + rng() * 0.35; const turn = rng() * 3;
    blob(c, x + 1, y + 2, r + 1.5, '#2a2018', 0.6, q, turn);
    blob(c, x, y, r, `rgb(${l},${l * 0.95},${l * 0.87})`, 0.9, q, turn); blob(c, x - r * 0.25, y - r * 0.25, r * 0.5, '#d2cabd', 0.2, q, turn);
    blob(h, x, y, r, '#c0c0c0', 0.8, q, turn); blob(h, x, y, r * 0.6, '#ffffff', 0.5, q, turn);
  }
  for (let i = 0; i < 260; i++) { // straw
    const x = rng() * size; const y = rng() * size; const a = rng() * 6.3; const l = 7 + rng() * 17;
    for (const [ctx, stroke] of [[c, rng() < 0.5 ? '#a8905e' : '#7d6a45'], [h, '#d8d8d8']]) {
      ctx.globalAlpha = 0.6; ctx.strokeStyle = stroke; ctx.lineWidth = 1.3;
      wrapped(x, y, 26, (px, py) => { ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); ctx.stroke(); });
    }
  }
  c.globalAlpha = h.globalAlpha = 1;
  return { map: makeTexture(colour, THREE.SRGBColorSpace, true), ...reliefMaps(height, 512, 2.6, (u, v, k) => 236 - k * 0.12, true) };
}

function mudMaterial(textures) {
  const material = new THREE.MeshStandardMaterial({
    map: textures.map, normalMap: textures.normalMap, roughnessMap: textures.orm, metalness: 0, normalScale: new THREE.Vector2(1.2, 1.2),
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute vec4 ground;\nvarying vec4 vGround;\nvarying vec2 vPlace;\n${shader.vertexShader}`
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vGround = ground; vPlace = position.xz;');
    shader.fragmentShader = `varying vec4 vGround;\nvarying vec2 vPlace;
      float spot(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float lump(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(spot(i), spot(i + vec2(1.0, 0.0)), f.x), mix(spot(i + vec2(0.0, 1.0)), spot(i + 1.0), f.x), f.y); }
      ${shader.fragmentShader}`
      .replace('#include <map_fragment>', `#include <map_fragment>
        // ground: cover, trodden, wet, across the road (-1 to 1)
        float relief = (texture2D(roughnessMap, vRoughnessMapUv).r - 0.59) * 2.5;
        vec3 wide = texture2D(map, vMapUv * 0.17 + 0.31).rgb;
        float rough1 = lump(vPlace * 0.9); float rough2 = lump(vPlace * 0.28 + 9.0);
        diffuseColor.rgb *= 0.55 + 3.4 * dot(wide, vec3(0.33)) + (rough2 - 0.5) * 0.35;
        float road = step(abs(vGround.a), 2.0);
        diffuseColor.rgb *= 1.0 + road * 0.28;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.28, 1.2, 1.1) + 0.012, vGround.g);
        float rut = (smoothstep(0.17, 0.05, abs(abs(vGround.a) - 0.42)) * step(abs(vGround.a), 0.95)) * (0.6 + 0.4 * rough1);
        diffuseColor.rgb *= 1.0 - 0.42 * rut;
        float level = rough1 * 0.45 + rough2 * 0.55 + vGround.b * 0.36 + rut * 0.1 - relief * 0.16;
        float damp = smoothstep(0.62, 0.86, level);
        float pool = smoothstep(0.86, 0.9, level);
        diffuseColor.rgb *= mix(1.0, 0.52, damp) * mix(1.0, 0.45, pool);
        diffuseColor.a = smoothstep(0.24, 0.62, vGround.r + relief * 0.13 + (rough1 - 0.5) * 0.5 * (1.0 - vGround.r) + (lump(vPlace * 3.1) - 0.5) * 0.35 * (1.0 - vGround.r));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(mix(roughnessFactor, 0.55, damp), 0.06, pool);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(mix(normal, nonPerturbedNormal, pool * 0.97));');
  };
  material.customProgramCacheKey = () => 'floor31-mud';
  return material;
}

/** `slum`: { spots: [{ x, z }], lanes: [[[x, z], ...], ...] } from slumPlan(). `river`: riverCourse(). Returns the mesh, which owns its material and textures. */
export function createMudGround({ spots, lanes }, river) {
  const cells = new Map();
  const near = (x, z) => { // distance to the nearest house, looked up in 12 m squares
    let best = 30;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of cells.get(`${Math.floor(x / 12) + i},${Math.floor(z / 12) + j}`) ?? []) best = Math.min(best, Math.hypot(s.x - x, s.z - z));
    return best;
  };
  for (const s of spots) { const key = `${Math.floor(s.x / 12)},${Math.floor(s.z / 12)}`; cells.set(key, [...(cells.get(key) ?? []), s]); }
  // the box in which a road can show at all: its widest half width is 0.86 + 0.4 of `half`, and it fades out at 1.45 of that
  const roads = ROADS.map((road) => {
    const xs = road.points.map(([x]) => x); const zs = road.points.map(([, z]) => z); const reach = road.half * 1.26 * 1.45 + 0.01;
    return { ...road, x0: Math.min(...xs) - reach, x1: Math.max(...xs) + reach, z0: Math.min(...zs) - reach, z1: Math.max(...zs) + reach };
  });
  // cover, trodden, wet, place across the road
  const read = (x, z) => {
    const ragged = (lumps(x * 0.16, z * 0.16) - 0.5) * 5 + (lumps(x * 0.5, z * 0.5, 3) - 0.5) * 2;
    const house = smooth(9.5, 4.5, near(x, z) + ragged);
    let cover = house; let worn = 0; let wet = house * 0.42; let across = 9;
    if (house > 0) for (const lane of lanes) { const d = toRoad(lane, x, z); if (d < 2.4) { const k = smooth(2.4, 0.4, d); worn = Math.max(worn, k * 0.7); wet = Math.max(wet, 0.42 + k * 0.4); } }
    for (const road of roads) {
      if (x < road.x0 || x > road.x1 || z < road.z0 || z > road.z1) continue;
      const d = toRoad(road.points, x, z); const half = road.half * (0.86 + lumps(x * 0.2, z * 0.2, 5) * 0.4);
      const k = smooth(half * 1.45, half * 0.6, d);
      if (k <= 0) continue;
      cover = Math.max(cover, k); worn = Math.max(worn, k * 0.8); wet = Math.max(wet, road.wet * k);
      if (d / half < Math.abs(across)) across = d / half;
    }
    let camp = 0; for (const c of [CAMP, YARDS.caravan, YARDS.kilns, YARDS.quarry, { ...YARDS.lookout, r: 9 }]) camp = Math.max(camp, smooth(c.r, c.r * 0.5, Math.hypot(x - c.x, z - c.z) + ragged));   // bark and chips
    if (camp > 0) { cover = Math.max(cover, camp * 0.9); worn = Math.max(worn, camp * 0.5); }
    if (cover > 0 && x > 60) cover *= smooth(0.7, 2.2, river.gap(x, z));
    return [cover, worn, wet, across];
  };
  const position = []; const uv = []; const ground = []; const index = []; const used = new Map(); const known = new Map();
  const value = (i, j) => { const key = `${i},${j}`; if (!known.has(key)) known.set(key, read(i * CELL, j * CELL)); return known.get(key); };
  const vertex = (i, j) => {
    const key = `${i},${j}`;
    if (!used.has(key)) {
      const x = i * CELL; const z = j * CELL; const g = value(i, j);
      used.set(key, position.length / 3);
      position.push(x, GRASS + 0.012 + 0.09 * smooth(0.3, 0.95, g[0]) * (near(x, z) < 12 ? 1 : 0.35), z); uv.push(x / 3.2, -z / 3.2); ground.push(...g);
    }
    return used.get(key);
  };
  const areas = [[-160, 72, -168, 122], [72, 272, -146, 212]].map((a) => a.map((v) => Math.floor(v / CELL)));
  for (const [x0, x1, z0, z1] of areas) for (let i = x0; i < x1; i++) for (let j = z0; j < z1; j++) {
    if (Math.max(value(i, j)[0], value(i + 1, j)[0], value(i, j + 1)[0], value(i + 1, j + 1)[0]) < 0.03) continue;
    const [a, b, c, d] = [vertex(i, j), vertex(i + 1, j), vertex(i + 1, j + 1), vertex(i, j + 1)];
    index.push(a, d, c, a, c, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('ground', new THREE.Float32BufferAttribute(ground, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, mudMaterial(mudTextures(mulberry32(31090))));
  mesh.name = 'mud_ground';
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}
