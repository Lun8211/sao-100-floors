// ai_assisted: true · human_reviewed: false
// Shared NPC walking, curved route following, unified multi-group avoidance & spawn de-confliction.
// Zero Three.js dependency, deterministic seeded PRNG, zero per-frame heap allocations.

export const UNRIGGED_LOOKS = Object.freeze(new Set([
  'knight', 'ranger', 'alchemist', 'gateguard', 'shieldguard', 'smith'
]));

export const PRIO = Object.freeze({
  CHILD: 1,
  WALKER: 2,
  PORTER: 3,
  STATIONARY: 4,
  TALKING: 5,
  PLAYER: 6
});

export const FLOOR_SEP_Y = 1.4;
export const DEFAULT_RADIUS = 0.35;
export const CHILD_RADIUS = 0.25;
export const NERYS_RADIUS = 0.80;
export const SPEARMAN_RADIUS = 0.44;
export const PORTER_RADIUS = 0.42;

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const wrapAngle = (a) => {
  let r = a % TAU;
  if (r > Math.PI) r -= TAU;
  else if (r < -Math.PI) r += TAU;
  return r;
};

/** Deterministic seeded PRNG (Mulberry32). */
export function createSeededRng(seed = 15015) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic string -> uint32 hash (FNV-1a). */
export function hashString(str) {
  let h = 2166136261 >>> 0;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Smooth angular easing with capped angular speed (rad/s). */
export function easeYaw(cur, target, dt, maxRate = 3.6) {
  const diff = wrapAngle(target - cur);
  const step = clamp(diff * Math.min(1, dt * 6.5), -maxRate * dt, maxRate * dt);
  return wrapAngle(cur + step);
}

/** Radius by model/role/id. */
export function actorRadius({ id = '', look = '', role = '', kid = false } = {}) {
  if (id === 'nerys') return NERYS_RADIUS;
  if (kid || look === 'child' || role === 'kid') return CHILD_RADIUS;
  if (look === 'spearman') return SPEARMAN_RADIUS;
  if (look === 'porter' || role === 'porter') return PORTER_RADIUS;
  return DEFAULT_RADIUS;
}

/** Build a curved multi-waypoint route with quadratic Bezier corner fillets. */
export function buildRoute(spec) {
  const rawPts = spec?.waypoints || spec?.points || [];
  const loop = Boolean(spec?.loop);
  const cornerR = spec?.cornerRadius ?? 1.4;
  const speed = spec?.speed ?? 1.0;
  const pts = [];
  for (let i = 0; i < rawPts.length; i++) {
    const p = rawPts[i];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
    const prev = pts.length ? pts[pts.length - 1] : null;
    if (prev && Math.hypot(p.x - prev.x, p.z - prev.z) < 0.08) continue;
    pts.push({
      x: p.x,
      y: Number.isFinite(p.y) ? p.y : null,
      z: p.z,
      dwell: p.dwell ?? 0,
      dwellMax: p.dwellMax ?? (p.dwell ?? 0),
      look: Number.isFinite(p.look) ? p.look : null,
      lookAt: Array.isArray(p.lookAt) ? p.lookAt : null,
      clip: p.clip || 'Idle',
      why: p.why || ''
    });
  }
  if (pts.length === 0) {
    return { id: spec?.id || 'empty', pts: [], edges: [], legs: [0], corners: [], length: 0, loop: false, speed };
  }
  const edges = loop && pts.length > 1 ? [...pts, pts[0]] : pts.slice();
  const legs = [0];
  for (let i = 1; i < edges.length; i++) {
    legs.push(legs[i - 1] + Math.hypot(edges[i].x - edges[i - 1].x, edges[i].z - edges[i - 1].z));
  }
  const length = legs[legs.length - 1];
  const corners = [];
  if (cornerR > 0 && edges.length >= 3) {
    const n = edges.length;
    const legVec = (idx) => {
      const span = legs[idx + 1] - legs[idx] || 1;
      return [(edges[idx + 1].x - edges[idx].x) / span, (edges[idx + 1].z - edges[idx].z) / span, span];
    };
    const startI = loop ? 0 : 1;
    for (let i = startI; i < n - 1; i++) {
      // Corners with an intentional dwell stay crisp so the walker actually reaches the stop spot.
      if ((edges[i].dwell || 0) > 0.1) continue;
      const a = legVec(i === 0 ? n - 2 : i - 1);
      const b = legVec(i);
      const r = Math.min(cornerR, a[2] * 0.42, b[2] * 0.42);
      const turn = Math.abs(wrapAngle(Math.atan2(b[0], b[1]) - Math.atan2(a[0], a[1])));
      if (r > 0.08 && turn > 0.08) {
        corners.push({
          s: legs[i], r, x: edges[i].x, z: edges[i].z,
          ix: a[0], iz: a[1], ox: b[0], oz: b[1],
          bend: Math.min(1, turn / 1.6)
        });
      }
    }
  }
  return { id: spec?.id || 'route', pts, edges, legs, corners, length, loop, speed };
}

/** Sample position and unit tangent along a route at arc distance `s` into `out` (zero GC). */
export function sampleRouteInto(route, s, out) {
  const { edges, legs, length, corners, loop } = route;
  if (!edges.length) {
    out.x = 0; out.z = 0; out.tx = 0; out.tz = 1; out.bend = 0;
    return out;
  }
  if (edges.length === 1 || length < 1e-4) {
    out.x = edges[0].x; out.z = edges[0].z; out.tx = 0; out.tz = 1; out.bend = 0;
    return out;
  }
  let u = s;
  if (loop) {
    u = ((u % length) + length) % length;
  } else {
    u = clamp(u, 0, length);
  }
  let i = 1;
  while (i < legs.length - 1 && legs[i] < u) i++;
  const a = edges[i - 1], b = edges[i];
  const span = legs[i] - legs[i - 1] || 1;
  const k = (u - legs[i - 1]) / span;
  out.x = a.x + (b.x - a.x) * k;
  out.z = a.z + (b.z - a.z) * k;
  out.tx = (b.x - a.x) / span;
  out.tz = (b.z - a.z) / span;
  out.bend = 0;

  for (let cIdx = 0; cIdx < corners.length; cIdx++) {
    const c = corners[cIdx];
    let d = u - c.s;
    if (loop && Math.abs(d) > length * 0.5) d -= Math.sign(d) * length;
    if (Math.abs(d) >= c.r) continue;
    const t = (d + c.r) / (2 * c.r);
    const omt = 1 - t;
    const x0 = c.x - c.ix * c.r, z0 = c.z - c.iz * c.r;
    const x2 = c.x + c.ox * c.r, z2 = c.z + c.oz * c.r;
    out.x = omt * omt * x0 + 2 * omt * t * c.x + t * t * x2;
    out.z = omt * omt * z0 + 2 * omt * t * c.z + t * t * z2;
    const dx = omt * c.ix + t * c.ox;
    const dz = omt * c.iz + t * c.oz;
    const invL = 1 / (Math.hypot(dx, dz) || 1);
    out.tx = dx * invL;
    out.tz = dz * invL;
    out.bend = c.bend * (1 - Math.abs(d) / c.r);
    break;
  }
  return out;
}

/** Unified spatial registry holding all 4 NPC groups + player (zero-GC sweep). */
export function createNpcRegistry() {
  const byId = new Map();
  const list = [];
  const order = [];
  let nextSlot = 1;
  let dirtyOrder = true;

  function upsert(id, data) {
    let a = byId.get(id);
    if (!a) {
      a = {
        id,
        slot: nextSlot++,
        group: data.group || 'disc',
        x: data.x ?? 0,
        y: data.y ?? 0,
        z: data.z ?? 0,
        vx: 0,
        vz: 0,
        yaw: data.yaw ?? 0,
        r: data.r ?? DEFAULT_RADIUS,
        priority: data.priority ?? PRIO.WALKER,
        moving: false,
        stationary: Boolean(data.stationary),
        unrigged: Boolean(data.unrigged),
        waitTimer: 0,
        active: data.active !== false,
        interactId: null,
        look: data.look || '',
        role: data.role || '',
        site: data.site || '',
        ref: data.ref || null,
        ordIdx: list.length
      };
      byId.set(id, a);
      list.push(a);
      order.push(a);
      dirtyOrder = true;
    } else {
      const oldX = a.x;
      if (data.x !== undefined) a.x = data.x;
      if (data.y !== undefined) a.y = data.y;
      if (data.z !== undefined) a.z = data.z;
      if (data.vx !== undefined) a.vx = data.vx;
      if (data.vz !== undefined) a.vz = data.vz;
      if (data.yaw !== undefined) a.yaw = data.yaw;
      if (data.r !== undefined) a.r = data.r;
      if (data.priority !== undefined) a.priority = data.priority;
      if (data.moving !== undefined) a.moving = data.moving;
      if (data.stationary !== undefined) a.stationary = data.stationary;
      if (data.unrigged !== undefined) a.unrigged = data.unrigged;
      if (data.active !== undefined) a.active = data.active;
      if (data.interactId !== undefined) a.interactId = data.interactId;
      if (data.ref !== undefined) a.ref = data.ref;
      if (a.x !== oldX) {
        const oi = a.ordIdx;
        if ((oi > 0 && a.x < order[oi - 1].x) || (oi + 1 < order.length && a.x > order[oi + 1].x)) {
          dirtyOrder = true;
        }
      }
    }
    return a;
  }

  function remove(id) {
    const a = byId.get(id);
    if (!a) return;
    byId.delete(id);
    const idx = list.indexOf(a);
    if (idx >= 0) list.splice(idx, 1);
    const oIdx = order.indexOf(a);
    if (oIdx >= 0) order.splice(oIdx, 1);
    dirtyOrder = true;
  }

  function setActive(id, active) {
    const a = byId.get(id);
    if (a) a.active = active;
  }

  function sortByX() {
    // Insertion sort on nearly-sorted x coordinates: O(N) per frame, zero allocations.
    for (let i = 1; i < order.length; i++) {
      const key = order[i];
      const kx = key.x;
      let j = i - 1;
      while (j >= 0 && order[j].x > kx) {
        order[j + 1] = order[j];
        j--;
      }
      order[j + 1] = key;
    }
    for (let i = 0; i < order.length; i++) order[i].ordIdx = i;
    dirtyOrder = false;
  }

  function queryNeighbors(x, y, z, radius, excludeId, outList) {
    if (dirtyOrder) sortByX();
    outList.length = 0;
    const r2 = radius * radius;
    const breakX = radius + 0.5;
    for (let i = 0; i < order.length; i++) {
      const o = order[i];
      if (!o.active || o.id === excludeId) continue;
      const dx = o.x - x;
      if (dx < -breakX) continue;
      if (dx > breakX) break;
      const dz = o.z - z;
      if (dz < -radius || dz > radius) continue;
      if (Math.abs(o.y - y) > FLOOR_SEP_Y) continue;
      if (dx * dx + dz * dz <= r2) outList.push(o);
    }
    return outList;
  }

  function hasOverlap(x, y, z, r, excludeId, pad = 0.02) {
    if (dirtyOrder) sortByX();
    const maxSearch = r + 1.1 + pad;
    for (let i = 0; i < order.length; i++) {
      const o = order[i];
      if (!o.active || o.id === excludeId) continue;
      const dx = o.x - x;
      if (dx < -maxSearch) continue;
      if (dx > maxSearch) break;
      const dz = o.z - z;
      if (dz < -maxSearch || dz > maxSearch) continue;
      if (Math.abs(o.y - y) > FLOOR_SEP_Y) continue;
      const minD = r + o.r + pad;
      if (dx * dx + dz * dz < minD * minD) return true;
    }
    return false;
  }

  /** Fill an external array with { x, y: -z } entries in S28 map metres (zero GC). */
  function fillS28Others(out, excludeGroup = 'town', centerX = 0, centerZ = 0, maxDist = 75) {
    let n = 0;
    const maxD2 = maxDist * maxDist;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.active || a.group === excludeGroup || a.group === 'player') continue;
      const dx = a.x - centerX, dz = a.z - centerZ;
      if (dx * dx + dz * dz > maxD2) continue;
      let slot = out[n];
      if (!slot) slot = out[n] = { x: 0, y: 0, r: 0.35 };
      slot.x = a.x;
      slot.y = -a.z;
      slot.r = a.r;
      n++;
    }
    out.length = n;
    return out;
  }

  return {
    list,
    byId,
    upsert,
    remove,
    setActive,
    sortByX,
    beginFrame: sortByX,
    queryNeighbors,
    hasOverlap,
    fillS28Others,
    markDirty() { dirtyOrder = true; }
  };
}

/** Find a free position along a route when entering active range (spawn de-confliction). */
export function findFreeRoutePoint(route, startS, y0, r, excludeId, registry, isWalkable, out) {
  const sample = _spawnSample;
  if (!route || !route.edges.length) {
    out.s = 0; out.x = 0; out.z = 0; out.y = y0; out.found = false;
    return out;
  }
  const len = route.length;
  const step = 0.85;
  const maxSteps = Math.max(1, Math.ceil(len / step));
  for (let k = 0; k <= maxSteps; k++) {
    const s = route.loop ? ((startS + k * step) % len) : ((startS + k * step) % Math.max(len, 0.01));
    sampleRouteInto(route, s, sample);
    const h = isWalkable ? isWalkable(sample.x, y0, sample.z, r) : y0;
    if (h === null || h === false) continue;
    const yy = typeof h === 'number' ? h : y0;
    if (!registry || !registry.hasOverlap(sample.x, yy, sample.z, r, excludeId, 0.10)) {
      out.s = s; out.x = sample.x; out.z = sample.z; out.y = yy; out.found = true;
      return out;
    }
  }
  sampleRouteInto(route, startS, sample);
  out.s = startS; out.x = sample.x; out.z = sample.z; out.y = y0; out.found = false;
  return out;
}

/** Create a zero-GC walker state for a single NPC. */
export function createWalkerState({
  id,
  group = 'disc',
  x = 0,
  y = 0,
  z = 0,
  yaw = 0,
  look = '',
  role = '',
  r = null,
  priority = null,
  route = null,
  stationary = false,
  lookTargets = null,
  seed = null,
  clips = null,
  startPhase = 0
} = {}) {
  const unrigged = UNRIGGED_LOOKS.has(look);
  const isStat = Boolean(stationary || unrigged || !route || route.length < 0.25);
  const rad = r ?? actorRadius({ id, look, role });
  const basePrio = priority ?? (
    isStat ? PRIO.STATIONARY
      : (look === 'child' || role === 'kid') ? PRIO.CHILD
      : (look === 'porter' || role === 'porter') ? PRIO.PORTER
      : PRIO.WALKER
  );
  const rng = createSeededRng(seed ?? hashString(id));
  const initS = route && route.length > 0 ? (clamp(startPhase, 0, 0.999) * route.length) : 0;
  let sx = x, sz = z, syaw = yaw;
  if (!isStat && route && route.edges.length > 0) {
    sampleRouteInto(route, initS, _spawnSample);
    sx = _spawnSample.x;
    sz = _spawnSample.z;
    syaw = Math.atan2(_spawnSample.tx, _spawnSample.tz);
  }
  return {
    id,
    group,
    look,
    role,
    unrigged,
    stationary: isStat,
    r: rad,
    basePriority: basePrio,
    priority: basePrio,
    route,
    s: initS,
    dir: 1,
    x: sx,
    y,
    z: sz,
    homeX: x,
    homeY: y,
    homeZ: z,
    vx: 0,
    vz: 0,
    speed: 0,
    maxSpeed: route?.speed ?? 1.0,
    yaw: syaw,
    targetYaw: syaw,
    latOff: 0,
    dwell: 0,
    lastStopIdx: -1,
    waitTimer: 0,
    yieldTimer: 0,
    yieldCount: 0,
    yieldDirX: 0,
    yieldDirZ: 0,
    talking: false,
    interacting: false,
    interactGoalX: 0,
    interactGoalZ: 0,
    interactFaceX: 0,
    interactFaceZ: 0,
    interactClip: 'Idle',
    hasInteractGoal: false,
    wantMove: false,
    clip: 'Idle',
    clips: clips || null,
    lookTargets: lookTargets || null,
    lookIdx: 0,
    lookTimer: 4 + rng() * 6,
    rng,
    actor: null,
    _progX: sx,
    _progZ: sz,
    _progT: 0,
    _stuckStrikes: 0
  };
}

// Pre-allocated scratch buffers (zero per-frame allocations)
const _spawnSample = { x: 0, z: 0, tx: 0, tz: 1, bend: 0 };
const _sample = { x: 0, z: 0, tx: 0, tz: 1, bend: 0 };
const _neighbors = [];
const _candAngles = [0, 0.48, 0.95, 1.45, -0.48, -0.95, -1.45, 2.25, -2.25, Math.PI];

function _pickClip(w, desired) {
  if (!w.clips) return desired;
  if (w.clips[desired]) return desired;
  return w.clips.Idle ? 'Idle' : desired;
}

function _isClearOfNeighbors(x, y, z, r, neighbors, ignoreId, pad, curX = NaN, curZ = NaN) {
  for (let i = 0; i < neighbors.length; i++) {
    const o = neighbors[i];
    if (o.id === ignoreId) continue;
    const hardD = r + o.r + 0.005;
    const minD = r + o.r + pad;
    const dx = x - o.x;
    const dz = z - o.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < hardD * hardD) {
      // Never enter < hardD from outside, but if already squeezed inside, allow strictly escaping outward.
      if (!Number.isFinite(curX)) return false;
      const cdx = curX - o.x;
      const cdz = curZ - o.z;
      const cd2 = cdx * cdx + cdz * cdz;
      if (cd2 >= hardD * hardD || d2 <= cd2 + 1e-4) return false;
      continue;
    }
    if (d2 < minD * minD) {
      // If already inside soft pad, allow steps that strictly increase separation from this neighbor.
      if (!Number.isFinite(curX)) return false;
      const cdx = curX - o.x;
      const cdz = curZ - o.z;
      if (d2 <= cdx * cdx + cdz * cdz + 1e-6) return false;
    }
  }
  return true;
}

function _checkWalkable(isWalkable, x, y, z, r) {
  if (!isWalkable) return y;
  const h = isWalkable(x, y, z, r);
  if (h === null || h === false || !Number.isFinite(h)) return null;
  if (Math.abs(h - y) > 0.65) return null;
  return h;
}

/**
 * Leg swing and step rate that fit a walking speed, so that feet do not slide over the ground.
 * Same hip swing as `updatePose` in docs/shared/models/rig-loader.js: (0.42 + 0.30 run) * blend.
 * @param {number} v walking speed (m/s)
 * @param {number} height body height (m)
 * @returns {{ blend: number, rate: number, step: number }} pose `speed`, phase per second (rad), step length (m)
 */
export function gaitFor(v, height = 1.72, out = {}) {
  const speed = Math.max(0, v);
  const blend = Math.min(1, speed / 0.4) * Math.min(0.7, 0.3 + 0.32 * speed);
  const t = clamp((blend - 0.48) / 0.47, 0, 1);
  const swing = (0.42 + 0.30 * t * t * (3 - 2 * t)) * blend;
  out.blend = blend;
  out.step = 2 * 0.51 * height * Math.sin(swing);
  out.rate = out.step > 0.02 ? (Math.PI * speed) / out.step : 0;
  return out;
}

/** Turn round at either end of a there-and-back route, stopping there once if that end has a stop. */
function turnAtEnd(w, route, idx, s, dir) {
  const wp = route.edges[idx];
  w.s = s;
  w.dir = dir;
  if (w.lastStopIdx === idx) return;
  w.lastStopIdx = idx;
  if (!(wp.dwell > 0)) return;
  w.dwell = wp.dwell + w.rng() * Math.max(0, (wp.dwellMax || wp.dwell) - wp.dwell);
  w.targetYaw = wp.look ?? (wp.lookAt ? Math.atan2(wp.lookAt[0] - w.x, wp.lookAt[1] - w.z) : w.yaw);
  w.clip = _pickClip(w, wp.clip || 'Idle');
}

/**
 * Step a walker forward by `dt` seconds with smooth curves, priority avoidance,
 * deadlock breaking (>4s), post-step walkability validation, and zero allocations.
 *
 * `ctx`:
 *  - registry: NpcRegistry
 *  - isWalkable(x, y, z, r) -> walkableY | null | false
 *  - playerPos: { x, y, z } | null
 *  - talkingToPlayer: boolean
 *  - stopNearPlayerDist: number (e.g. 3.2 for disc NPCs, 0 for core/patrols)
 *  - coarse: boolean (true when off-screen for lightweight movement)
 *  - maxStep: number (default 0.24 m per frame to prevent teleports)
 */
export function stepWalker(w, dt, ctx) {
  const safeDt = clamp(dt, 0, 0.1);
  if (safeDt <= 0) return w;

  const registry = ctx?.registry || null;
  const isWalkable = ctx?.isWalkable || null;
  const playerPos = ctx?.playerPos || null;
  const talkingToPlayer = Boolean(ctx?.talkingToPlayer);
  const stopNearDist = ctx?.stopNearPlayerDist ?? 0;
  const maxStep = ctx?.maxStep ?? 0.24;

  w.talking = talkingToPlayer;
  w.priority = talkingToPlayer ? PRIO.TALKING : (w.stationary ? PRIO.STATIONARY : w.basePriority);

  // Sync actor registration
  if (registry) {
    if (!w.actor) {
      w.actor = registry.upsert(w.id, {
        group: w.group, x: w.x, y: w.y, z: w.z, yaw: w.yaw,
        r: w.r, priority: w.priority, stationary: w.stationary,
        unrigged: w.unrigged, look: w.look, role: w.role, active: true
      });
    } else {
      w.actor.active = true;
      w.actor.priority = w.priority;
    }
  }

  // 1. STRICT UNRIGGED & STATIONARY GUARD: zero displacement guaranteed!
  if (w.unrigged || (w.stationary && !w.hasInteractGoal)) {
    w.vx = 0;
    w.vz = 0;
    w.speed = 0;
    w.wantMove = false;
    w.waitTimer = 0;
    let aimYaw = w.targetYaw;
    let clip = 'Idle';
    if (talkingToPlayer && playerPos) {
      aimYaw = Math.atan2(playerPos.x - w.x, playerPos.z - w.z);
      clip = _pickClip(w, 'Talk');
    } else if (stopNearDist > 0 && playerPos && Math.abs(playerPos.y - w.y) < 2.2) {
      const pd = Math.hypot(playerPos.x - w.x, playerPos.z - w.z);
      if (pd < stopNearDist) {
        aimYaw = Math.atan2(playerPos.x - w.x, playerPos.z - w.z);
        clip = _pickClip(w, 'Talk');
      }
    }
    if (clip === 'Idle' && w.interacting) {
      aimYaw = Math.atan2(w.interactFaceX - w.x, w.interactFaceZ - w.z);
      clip = _pickClip(w, w.interactClip || 'Idle');
    } else if (clip === 'Idle' && w.lookTargets && w.lookTargets.length > 0) {
      w.lookTimer -= safeDt;
      if (w.lookTimer <= 0) {
        w.lookIdx = (w.lookIdx + 1) % w.lookTargets.length;
        const lt = w.lookTargets[w.lookIdx];
        w.lookTimer = (lt.dwell ?? 6) + w.rng() * (lt.dwellVar ?? 5);
      }
      const lt = w.lookTargets[w.lookIdx];
      if (Number.isFinite(lt.yaw)) aimYaw = lt.yaw;
      else if (lt.x !== undefined && lt.z !== undefined) aimYaw = Math.atan2(lt.x - w.x, lt.z - w.z);
    }
    w.yaw = easeYaw(w.yaw, aimYaw, safeDt, 2.8);
    w.clip = clip;
    if (w.actor) {
      w.actor.x = w.x; w.actor.y = w.y; w.actor.z = w.z;
      w.actor.vx = 0; w.actor.vz = 0; w.actor.yaw = w.yaw;
      w.actor.moving = false; w.actor.waitTimer = 0;
    }
    return w;
  }

  // 2. PLAYER CONVERSATION / CLOSE APPROACH PAUSE
  if (talkingToPlayer) {
    w.speed = Math.max(0, w.speed - 4.0 * safeDt);
    w.vx = 0; w.vz = 0;
    w.wantMove = false;
    w.waitTimer = 0;
    if (playerPos) {
      w.yaw = easeYaw(w.yaw, Math.atan2(playerPos.x - w.x, playerPos.z - w.z), safeDt, 4.2);
    }
    w.clip = _pickClip(w, 'Talk');
    if (w.actor) {
      w.actor.vx = 0; w.actor.vz = 0; w.actor.yaw = w.yaw; w.actor.moving = false; w.actor.waitTimer = 0;
    }
    return w;
  }

  if (stopNearDist > 0 && playerPos && Math.abs(playerPos.y - w.y) < 2.2) {
    const pdx = playerPos.x - w.x, pdz = playerPos.z - w.z;
    const pd = Math.hypot(pdx, pdz);
    if (pd < stopNearDist) {
      w.speed = Math.max(0, w.speed - 3.5 * safeDt);
      w.vx = 0; w.vz = 0;
      w.wantMove = false;
      w.waitTimer = 0;
      w.yaw = easeYaw(w.yaw, Math.atan2(pdx, pdz), safeDt, 4.0);
      w.clip = _pickClip(w, 'Talk');
      if (w.actor) {
        w.actor.vx = 0; w.actor.vz = 0; w.actor.yaw = w.yaw; w.actor.moving = false; w.actor.waitTimer = 0;
      }
      return w;
    }
  }

  // 3. INTERACTION HOLDING STANCE (standing face-to-face)
  if (w.interacting && !w.hasInteractGoal) {
    w.speed = Math.max(0, w.speed - 3.2 * safeDt);
    w.vx = 0; w.vz = 0;
    w.wantMove = false;
    w.waitTimer = 0;
    w.yaw = easeYaw(w.yaw, Math.atan2(w.interactFaceX - w.x, w.interactFaceZ - w.z), safeDt, 3.6);
    w.clip = _pickClip(w, w.interactClip || 'Idle');
    if (w.actor) {
      w.actor.vx = 0; w.actor.vz = 0; w.actor.yaw = w.yaw; w.actor.moving = false; w.actor.waitTimer = 0;
    }
    return w;
  }

  // 4. WAYPOINT DWELL (not walking to an interaction goal)
  if (!w.hasInteractGoal && w.dwell > 0) {
    w.dwell -= safeDt;
    w.speed = Math.max(0, w.speed - 3.0 * safeDt);
    w.vx = 0; w.vz = 0;
    w.wantMove = false;
    w.waitTimer = 0;
    w.yaw = easeYaw(w.yaw, w.targetYaw, safeDt, 3.0);
    if (w.dwell <= 0) {
      w.dwell = 0;
      w.clip = _pickClip(w, 'Walk');
    }
    if (w.actor) {
      w.actor.vx = 0; w.actor.vz = 0; w.actor.yaw = w.yaw; w.actor.moving = false; w.actor.waitTimer = 0;
    }
    return w;
  }

  // 5. DETERMINE DESIRED TARGET POINT & DIRECTION
  const route = w.route;
  let goalX = w.x, goalZ = w.z;
  let desiredSpeed = w.maxSpeed;
  let upcomingStopIdx = -1;
  let upcomingStopDist = 1e9;

  if (w.hasInteractGoal) {
    goalX = w.interactGoalX;
    goalZ = w.interactGoalZ;
    const gd = Math.hypot(goalX - w.x, goalZ - w.z);
    if (gd < 0.09) {
      w.hasInteractGoal = false;
      w.speed = 0; w.vx = 0; w.vz = 0; w.wantMove = false;
      w.yaw = easeYaw(w.yaw, Math.atan2(w.interactFaceX - w.x, w.interactFaceZ - w.z), safeDt, 4.0);
      w.clip = _pickClip(w, w.interactClip || 'Idle');
      if (w.actor) { w.actor.vx = 0; w.actor.vz = 0; w.actor.yaw = w.yaw; w.actor.moving = false; }
      return w;
    }
    desiredSpeed = w.maxSpeed * (gd < 0.9 ? clamp(gd / 0.9, 0.35, 1) : 1);
  } else if (route && route.length > 0.25) {
    // Look ahead slightly along route for smooth pursuit even after lateral avoidance
    const lookDist = Math.min(1.35, Math.max(0.55, w.maxSpeed * 0.9));
    let targetS = w.s + w.dir * lookDist;
    if (route.loop) {
      targetS = ((targetS % route.length) + route.length) % route.length;
    } else {
      targetS = clamp(targetS, 0, route.length);
    }
    sampleRouteInto(route, targetS, _sample);
    goalX = _sample.x;
    goalZ = _sample.z;

    // Check next waypoint with dwell along current direction
    for (let i = 0; i < route.edges.length; i++) {
      if (i === w.lastStopIdx) continue;
      const wp = route.edges[i];
      if (!wp.dwell || wp.dwell <= 0.05) continue;
      if (route.loop && i === route.edges.length - 1) continue;
      let ds = (route.legs[i] - w.s) * w.dir;
      if (route.loop && ds < -0.1) ds += route.length;
      if (ds >= -0.05 && ds < upcomingStopDist) {
        upcomingStopDist = ds;
        upcomingStopIdx = i;
      }
    }
    const bendSlow = 1 - 0.35 * _sample.bend;
    const stopSlow = upcomingStopDist < 1.1 ? clamp(upcomingStopDist / 1.1, 0.3, 1) : 1;
    desiredSpeed = w.maxSpeed * bendSlow * stopSlow;
  } else {
    w.wantMove = false;
    w.speed = 0;
    return w;
  }

  let toX = goalX - w.x;
  let toZ = goalZ - w.z;
  let toD = Math.hypot(toX, toZ);
  if (toD < 1e-4 && route && route.length > 0.25) {
    sampleRouteInto(route, w.s, _sample);
    toX = _sample.tx * w.dir;
    toZ = _sample.tz * w.dir;
    toD = 1;
  }
  let dirX = toD > 1e-4 ? toX / toD : Math.sin(w.yaw);
  let dirZ = toD > 1e-4 ? toZ / toD : Math.cos(w.yaw);

  // 6. UNIFIED MULTI-GROUP AVOIDANCE CASCADE
  const neighbors = registry ? registry.queryNeighbors(w.x, w.y, w.z, 3.2, w.id, _neighbors) : (_neighbors.length = 0, _neighbors);
  const mySlot = w.actor ? w.actor.slot : 0;

  // Handle active yield-back timer (after >4s deadlock wait)
  if (w.yieldTimer > 0) {
    w.yieldTimer -= safeDt;
    dirX = w.yieldDirX;
    dirZ = w.yieldDirZ;
    desiredSpeed = w.maxSpeed * 0.72;
  }

  // Right-hand perpendicular in Three.js XZ (+Y up): forward=(fx,fz) -> right=(-fz, fx)
  const rightX = -dirZ;
  const rightZ = dirX;
  let slowFactor = 1.0;
  let steerLat = 0.0;
  let hardBlocker = null;
  let hardBlockerDist = 1e9;

  for (let i = 0; i < neighbors.length; i++) {
    const o = neighbors[i];
    const dx = o.x - w.x;
    const dz = o.z - w.z;
    const d = Math.hypot(dx, dz);
    const minD = w.r + o.r + 0.08;
    const ahead = dx * dirX + dz * dirZ;
    const right = dx * rightX + dz * rightZ;
    const sameMeet = w.hasInteractGoal && w.actor?.interactId && o.interactId === w.actor.interactId;

    // Immediate personal space violation check (NEVER relaxed, even for meeting partners!)
    if (d < minD) {
      if (ahead > -0.15) {
        slowFactor = 0;
        if (d < hardBlockerDist) { hardBlockerDist = d; hardBlocker = o; }
      }
      const awaySide = right >= 0 ? -1.4 : 1.4;
      steerLat += awaySide;
      continue;
    }
    if (sameMeet) continue; // Walk straight to our verified 1.0-1.4m meeting point without shying away!

    // Early detection cone ahead
    const detectRange = w.r + o.r + 2.1;
    if (ahead > -0.15 && ahead < detectRange && Math.abs(right) < minD + 0.65) {
      const urgency = clamp(1 - (d - minD) / Math.max(0.35, detectRange - minD), 0, 1);
      // Keep-right rule: dead ahead or on left -> pass to our RIGHT (+1).
      // Stationary obstacle strictly on our right -> pass on LEFT (-1) to get around cleanly.
      let prefSide = 1;
      if (right > 0.22 && (o.stationary || !o.moving)) prefSide = -1;
      else if (right > 0.35) prefSide = -1;
      steerLat += prefSide * urgency * 1.35;

      // Early slowdown when directly in front; keep passing speed if steering around a slower same-way walker
      if (Math.abs(right) < minD + 0.12) {
        const sameWay = (o.vx * dirX + o.vz * dirZ) > 0.15;
        const sf = sameWay
          ? clamp((d - minD) / 0.85, 0.55, 1)
          : clamp((d - minD) / 1.35, 0, 1);
        if (sf < slowFactor) slowFactor = sf;
        if (d < minD + 0.45 && d < hardBlockerDist) {
          hardBlockerDist = d;
          hardBlocker = o;
        }
      }
    }
  }

  // Combine heading with lateral avoidance steering
  steerLat = clamp(steerLat, -1.8, 1.8);
  let moveDirX = dirX + rightX * steerLat;
  let moveDirZ = dirZ + rightZ * steerLat;
  const mdLen = Math.hypot(moveDirX, moveDirZ) || 1;
  moveDirX /= mdLen;
  moveDirZ /= mdLen;

  // Smooth acceleration / deceleration
  const passFloor = Math.abs(steerLat) > 0.35 ? 0.78 : 0;
  const targetV = desiredSpeed * (slowFactor < 0.08 && Math.abs(steerLat) < 0.2 ? 0 : Math.max(slowFactor, passFloor));
  const accel = targetV >= w.speed ? 1.8 : 3.2;
  w.speed += clamp(targetV - w.speed, -accel * safeDt, accel * safeDt);
  if (w.speed < 0.02) w.speed = 0;

  let stepDist = Math.min(maxStep, w.speed * safeDt);
  if (stepDist < 0.004 && targetV > 0.1) stepDist = Math.min(maxStep, 0.35 * safeDt);

  // 7. TRY CANDIDATE DIRECTIONS (preferred steer -> right fan -> left fan), RE-VALIDATING WALKABLE + NON-OVERLAP
  let committed = false;
  let nextX = w.x, nextY = w.y, nextZ = w.z;

  if (stepDist > 1e-4) {
    const baseAng = Math.atan2(moveDirX, moveDirZ);
    // The look-ahead point cuts corners. Where that runs into a wall, keep to the route itself, which is known to be free.
    let nearAng = NaN;
    if (!w.hasInteractGoal && route && w.yieldTimer <= 0 && Math.abs(steerLat) < 0.2) {
      const s = w.s + w.dir * 0.3;
      sampleRouteInto(route, route.loop ? ((s % route.length) + route.length) % route.length : clamp(s, 0, route.length), _sample);
      if (Math.hypot(_sample.x - w.x, _sample.z - w.z) > 0.05) nearAng = Math.atan2(_sample.x - w.x, _sample.z - w.z);
      if (Math.abs(wrapAngle(nearAng - baseAng)) > 1.5) nearAng = NaN; // he is already past it
    }
    w._fanT = Math.max(0, (w._fanT || 0) - safeDt);
    for (let ci = -1; ci < _candAngles.length; ci++) {
      // Order: straight on, the route itself, then the fan, starting with the side used a moment ago
      let angOff = ci < 0 ? 0 : ci === 0 ? wrapAngle(nearAng - baseAng) : _candAngles[ci];
      if (!Number.isFinite(angOff)) continue;
      if (ci > 0 && w._fanT > 0 && w._fanSide < 0) angOff = -angOff;
      // No dithering: he does not step back to where he was a moment ago
      if (w._fanT > 0 && w.yieldTimer <= 0 && Math.sin(baseAng + angOff) * w._fanX + Math.cos(baseAng + angOff) * w._fanZ < -0.2) continue;
      // Do not walk backward unless already yielding or blocked
      if (Math.abs(angOff) > 1.8 && w.yieldTimer <= 0 && w.waitTimer < 3.0) continue;
      const a = baseAng + angOff;
      const scale = ci <= 0 ? 1.0 : ci <= 6 ? 0.78 : 0.62;
      const cx = w.x + Math.sin(a) * stepDist * scale;
      const cz = w.z + Math.cos(a) * stepDist * scale;
      const cy = _checkWalkable(isWalkable, cx, w.y, cz, w.r);
      if (cy === null) continue;
      if (!_isClearOfNeighbors(cx, cy, cz, w.r, neighbors, null, 0.04, w.x, w.z)) continue;
      nextX = cx; nextY = cy; nextZ = cz;
      committed = true;
      w._fanX = Math.sin(a); w._fanZ = Math.cos(a); w._fanT = 0.6;
      if (ci > 0) w._fanSide = angOff < 0 ? -1 : 1;
      break;
    }
  }

  // 8. EMERGENCY SEPARATION (if an external actor/player pushed right into our circle)
  if (!committed && neighbors.length > 0 && !_isClearOfNeighbors(w.x, w.y, w.z, w.r, neighbors, null, 0.0)) {
    let px = 0, pz = 0;
    for (let i = 0; i < neighbors.length; i++) {
      const o = neighbors[i];
      const dx = w.x - o.x, dz = w.z - o.z;
      const d = Math.hypot(dx, dz);
      const minD = w.r + o.r + 0.04;
      if (d < minD) {
        const push = (minD - d);
        if (d > 1e-4) { px += (dx / d) * push; pz += (dz / d) * push; }
        else { px += Math.cos(mySlot * 1.7) * minD; pz += Math.sin(mySlot * 1.7) * minD; }
      }
    }
    const plen = Math.hypot(px, pz);
    if (plen > 1e-4) {
      const cap = Math.min(maxStep, plen);
      const ex = w.x + (px / plen) * cap;
      const ez = w.z + (pz / plen) * cap;
      const ey = _checkWalkable(isWalkable, ex, w.y, ez, w.r);
      if (ey !== null && _isClearOfNeighbors(ex, ey, ez, w.r, neighbors, null, -0.005)) {
        nextX = ex; nextY = ey; nextZ = ez;
        committed = true;
      }
    }
  }

  // 9. COMMIT POSITION OR WAIT + >4s DEADLOCK BREAKER
  if (committed) {
    const movedX = nextX - w.x;
    const movedZ = nextZ - w.z;
    const moved = Math.hypot(movedX, movedZ);
    w.x = nextX;
    w.y = nextY;
    w.z = nextZ;
    w.vx = movedX / safeDt;
    w.vz = movedZ / safeDt;
    w.wantMove = true;
    if (moved > 0.003) {
      // He faces the way he goes over the last moment, not this one step
      const k = 1 - Math.exp(-safeDt * 6);
      w._headX = (w._headX || 0) + (movedX / moved - (w._headX || 0)) * k;
      w._headZ = (w._headZ || 0) + (movedZ / moved - (w._headZ || 0)) * k;
      if (Math.hypot(w._headX, w._headZ) > 0.15) w.yaw = easeYaw(w.yaw, Math.atan2(w._headX, w._headZ), safeDt, 4.2);
      w.waitTimer = Math.max(0, w.waitTimer - safeDt * 1.5);
      if (w.yieldTimer <= 0 && moved > 0.02) w.yieldCount = 0;
    }
    w.clip = _pickClip(w, 'Walk');

    // Net-progress guard: catches micro-oscillation against tight corners/walls well before 10s
    const netMoved = Math.hypot(w.x - w._progX, w.z - w._progZ);
    if (netMoved >= 0.42) {
      w._progX = w.x;
      w._progZ = w.z;
      w._progT = 0;
      w._stuckStrikes = 0;
    } else {
      w._progT += safeDt;
      if (w._progT > 4.2) {
        w._progX = w.x;
        w._progZ = w.z;
        w._progT = 0;
        w._stuckStrikes = (w._stuckStrikes || 0) + 1;
        if (w.hasInteractGoal) {
          w.hasInteractGoal = false;
          w.interacting = false;
        } else if (route) {
          w.dir = -w.dir;
          w.lastStopIdx = -1;
          if (w._stuckStrikes >= 3) {
            // Rest for a while, then try again: never turn into a statue for good
            w.dwell = 20 + w.rng() * 20;
            w._stuckStrikes = 0;
            w.targetYaw = w.yaw;
            w.wantMove = false;
            w.speed = 0;
            w.clip = _pickClip(w, 'Idle');
          } else if (w._stuckStrikes >= 2) {
            // Brief natural pause before trying the reverse direction so narrow-stall oscillations never exceed 10s
            w.dwell = 4.5 + w.rng() * 3.0;
            w.speed = 0;
            w.wantMove = false;
            w.targetYaw = w.yaw;
            w.clip = _pickClip(w, 'Idle');
          } else {
            const backX = -dirX + rightX * 0.55;
            const backZ = -dirZ + rightZ * 0.55;
            const bl = Math.hypot(backX, backZ) || 1;
            w.yieldDirX = backX / bl;
            w.yieldDirZ = backZ / bl;
            w.yieldTimer = 1.6;
          }
        }
      }
    }

    // Advance route arc parameter `s` smoothly based on progress along route tangent
    if (!w.hasInteractGoal && route && route.length > 0.25 && w.yieldTimer <= 0) {
      sampleRouteInto(route, w.s, _sample);
      const fwd = (movedX * _sample.tx + movedZ * _sample.tz) * w.dir;
      const adv = fwd > 0 ? fwd : moved * 0.25;
      const prevS = w.s;
      w.s += w.dir * adv;

      // Check if we reached the upcoming dwell waypoint
      if (upcomingStopIdx >= 0) {
        const stopS = route.legs[upcomingStopIdx];
        const wp = route.edges[upcomingStopIdx];
        const distToWp = Math.hypot(w.x - wp.x, w.z - wp.z);
        const crossed = w.dir > 0 ? (prevS <= stopS && w.s >= stopS) : (prevS >= stopS && w.s <= stopS);
        if (distToWp < 0.55 || (crossed && distToWp < 1.35)) {
          w.s = stopS;
          w.lastStopIdx = upcomingStopIdx;
          const dMin = wp.dwell || 2.0;
          const dMax = Math.max(dMin, wp.dwellMax || dMin);
          w.dwell = dMin + w.rng() * (dMax - dMin);
          if (wp.look !== null) w.targetYaw = wp.look;
          else if (wp.lookAt) w.targetYaw = Math.atan2(wp.lookAt[0] - w.x, wp.lookAt[1] - w.z);
          else w.targetYaw = w.yaw;
          w.clip = _pickClip(w, wp.clip || 'Idle');
          w.speed = 0;
        }
      }

      // Loop wrap or ping-pong turnaround. A stop just made here must stay remembered in `lastStopIdx`,
      // or the walker would stop again at the same point on every step and never leave it.
      if (route.loop) {
        if (w.s >= route.length || w.s < 0) {
          w.s = ((w.s % route.length) + route.length) % route.length;
          if (w.dwell <= 0) w.lastStopIdx = -1;
        }
      } else if (w.s >= route.length) {
        turnAtEnd(w, route, route.edges.length - 1, route.length, -1);
      } else if (w.s <= 0) {
        turnAtEnd(w, route, 0, 0, 1);
      }
    }
  } else {
    // Blocked -> stop cleanly and wait
    w.speed = 0;
    w.vx = 0;
    w.vz = 0;
    w.wantMove = true;
    w.clip = _pickClip(w, 'Idle');
    w.waitTimer += safeDt;
    w._progT += safeDt;

    // Deadlock breaker after 4.0s wait: lower priority yields/steps back or reverses direction
    if (w.waitTimer > 4.0 || w._progT > 4.5) {
      w._progT = 0;
      w._progX = w.x;
      w._progZ = w.z;
      const b = hardBlocker || neighbors[0] || null;
      const shouldYield = !b
        || b.stationary
        || w.priority < b.priority
        || (w.priority === b.priority && mySlot > b.slot)
        || w.waitTimer > 5.2;
      if (shouldYield) {
        w.waitTimer = 0;
        w.yieldCount = (w.yieldCount || 0) + 1;
        if (w.hasInteractGoal) {
          // Cancel unreachable interaction goal so walker resumes route
          w.hasInteractGoal = false;
          w.interacting = false;
        } else if (route && ((!b && w.yieldCount >= 1) || w.yieldCount >= 2)) {
          // Reverse direction when blocked by static dead-end or after yielding twice
          w.dir = -w.dir;
          w.lastStopIdx = -1;
          if (w.yieldCount >= 3) {
            // Repeatedly blocked in a tight space: pause or stand naturally instead of staying stuck
            if (!b || w.yieldCount >= 4) {
              w.dwell = 20 + w.rng() * 20;
              w.targetYaw = w.yaw;
              w.yieldCount = 0;
              w.wantMove = false;
              w.yieldTimer = 0;
            } else {
              w.dwell = 4.5 + w.rng() * 2.5;
              w.wantMove = false;
              w.yieldTimer = 0;
            }
          }
        }
        if (w.dwell <= 0) {
          // Step back & right to clear the lane
          const backX = -dirX + rightX * 0.55;
          const backZ = -dirZ + rightZ * 0.55;
          const bl = Math.hypot(backX, backZ) || 1;
          w.yieldDirX = backX / bl;
          w.yieldDirZ = backZ / bl;
          w.yieldTimer = 1.9;
        }
      }
    }
  }

  // Update registry entry in-place (zero GC); sortByX() runs once per frame via beginFrame()
  if (w.actor) {
    w.actor.x = w.x;
    w.actor.y = w.y;
    w.actor.z = w.z;
    w.actor.vx = w.vx;
    w.actor.vz = w.vz;
    w.actor.yaw = w.yaw;
    w.actor.moving = w.wantMove && w.speed > 0.05;
    w.actor.waitTimer = w.waitTimer;
  }

  return w;
}
