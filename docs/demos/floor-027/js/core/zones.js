// Floor 27 (Ronbaru & Dragon-Sleep Ravine) coordinate system, zones and terrain.
// World units are metres, Y up. The valley runs along +X with the creek near Z = 0.
export const WORLD = Object.freeze({ minX: -46, maxX: 206, minZ: -66, maxZ: 66 });

export const ZONES = Object.freeze([
  { id: 'plaza',      name: '隆貝爾廣場', x: 0,   z: 20,  r: 17, safe: true,  bgm: 'town' },
  { id: 'watchtower', name: '守望台',     x: 34,  z: 30,  r: 13, safe: true,  bgm: 'town' },
  { id: 'thermo',     name: '測溫所',     x: 50,  z: -26, r: 13, safe: true,  bgm: 'town' },
  { id: 'ravine',     name: '溪谷巡查',   x: 90,  z: 22,  r: 20, safe: false, bgm: 'field' },
  { id: 'guild',      name: '公會聯絡所', x: 14,  z: -30, r: 13, safe: true,  bgm: 'guild' },
  { id: 'corridor',   name: '龍眠迴廊',   x: 130, z: 0,   r: 16, safe: false, bgm: 'corridor' },
  { id: 'boss',       name: 'Boss 房',    x: 174, z: 0,   r: 24, safe: false, bgm: 'boss' },
]);

export const ZONE_BY_ID = Object.freeze(Object.fromEntries(ZONES.map(z => [z.id, z])));

export function creekCenter(x) {
  return Math.sin(x * 0.032) * 5.2 + Math.cos(x * 0.015) * 2.1;
}

export const CREEK_HALF_WIDTH = 4.6;
export const CREEK_START = -40;
export const CREEK_END = 112;

export const BRIDGES = Object.freeze([
  { id: 'bridge0', x: 6,  halfW: 2.3, halfL: 7.4, deckY: 1.45 },
  { id: 'bridge1', x: 74, halfW: 2.1, halfL: 7.2, deckY: 1.45 },
]);

export const CORRIDOR = Object.freeze({ x0: 116, x1: 146, halfZ: 6.2, wall: 1.2, height: 7 });

export const BOSS_ARENA = Object.freeze({ x: 174, z: 0, radius: 23, wall: 1.6, height: 9, gateHalf: 4.2 });

function smooth(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Ground height in metres at world (x, z). Deterministic and shared with content/visuals. */
export function getTerrainHeight(x, z) {
  let h = 0.9
    + Math.sin(x * 0.031) * 0.55
    + Math.cos(z * 0.047 + x * 0.011) * 0.45
    + Math.sin(x * 0.083 + z * 0.061) * 0.18;

  // valley walls (organically warped rim so the crest meanders naturally instead of forming a straight line)
  const rawAz = Math.abs(z);
  const wallWarp = Math.sin(x * 0.041 + (z >= 0 ? 0.7 : 2.3)) * 5.5
    + Math.cos(x * 0.089 - (z >= 0 ? 1.2 : 0.4)) * 2.8;
  const az = rawAz + wallWarp * smooth(36, 56, rawAz);
  h += smooth(40, 76, az) * 16;
  h += smooth(-26, -46, x) * 14;

  // creek carve (deep enough so the continuous icy stream never clips under terrain)
  if (x > CREEK_START - 6 && x < CREEK_END + 4) {
    const d = Math.abs(z - creekCenter(x));
    const along = smooth(CREEK_START - 6, CREEK_START + 4, x) * (1 - smooth(CREEK_END - 6, CREEK_END + 4, x));
    h -= (1 - smooth(1.8, CREEK_HALF_WIDTH + 0.6, d)) * 1.95 * along;
  }

  // corridor floor slightly raised and flat
  const inCorrX = smooth(CORRIDOR.x0 - 6, CORRIDOR.x0 + 2, x) * (1 - smooth(CORRIDOR.x1 - 2, CORRIDOR.x1 + 6, x));
  const inCorrZ = 1 - smooth(CORRIDOR.halfZ, CORRIDOR.halfZ + 8, Math.abs(z));
  h = h * (1 - 0.75 * inCorrX * inCorrZ) + 1.6 * 0.75 * inCorrX * inCorrZ;

  // boss arena flat
  const db = Math.hypot(x - BOSS_ARENA.x, z - BOSS_ARENA.z);
  const flat = 1 - smooth(BOSS_ARENA.radius - 4, BOSS_ARENA.radius + 8, db);
  h = h * (1 - flat) + 2.2 * flat;
  return h;
}

/** Water surface height of the creek at x (null outside the creek span). */
export function creekWaterY(x) {
  if (x < CREEK_START || x > CREEK_END) return null;
  return 0.18;
}

/** Nearest zone containing or closest to (x, z). */
export function zoneAt(x, z) {
  let best = ZONES[0], bestD = Infinity;
  for (const q of ZONES) {
    const d = Math.hypot(x - q.x, z - q.z) - q.r;
    if (d < bestD) { bestD = d; best = q; }
  }
  return best;
}

/** Named camera views for demo_acceptance.py and ?view=<name>. */
export const VIEWS = Object.freeze({
  plaza:      { position: [-18, 13.8, 44], target: [2, 2.4, 16] },
  watchtower: { position: [20, 12, 50],   target: [34, 7, 30] },
  thermo:     { position: [36, 9, -44],   target: [50, 3, -26] },
  ravine:     { position: [72, 10, 44],   target: [90, 2, 20] },
  guild:      { position: [0, 9, -50],    target: [14, 3, -30] },
  corridor:   { position: [112, 7, 0],    target: [134, 3, 0] },
  // Pulled back inside the circular arena for a commanding 3/4 framing of 磐瞳 (at x=174, z=-10.35)
  boss:       { position: [157, 8.8, 13.5], target: [174, 5.2, -8.5] },
  overview:   { position: [70, 70, 110],  target: [80, 0, 0] },
});
