// ai_assisted: true · human_reviewed: false
// Role-based route generator for ~850+ unnamed outer-disc residents + N2 guard look assignment.
// Anchors every route to real nearby place.json / scene_*.json objects and terrain roads.
// Pure logic (zero Three.js, deterministic seeded PRNG).

import { buildRoute, createSeededRng, hashString, UNRIGGED_LOOKS } from './npc-walk.js';
import { findStandingSpotNear, findLocalPath, isSegmentWalkable } from './npc-routes.js';

const CARGO_PROPS = new Set([
  'crate_stack', 'sack_pile', 'sack_wall', 'barrel', 'barrel_salt', 'barrel_side',
  'log_stack', 'minecart', 'cart_sacks', 'cart_empty', 'crate', 'crate_flat', 'sack_salt', 'sack_fat'
]);
const DEST_PROPS = new Set([
  'stall_salt', 'stall_fish', 'stall_cloth', 'stall_bread', 'stall_gear', 'stall_produce',
  'stall_pots', 'stall_cloth_sand', 'stall_fish_red', 'stall_produce_b', 'boat_row',
  'jetty_tall', 'pier_tall', 'table_set', 'table', 'fish_table', 'house_long', 'house_slate',
  'house_shingle', 'house_small', 'cottage_plank', 'barn', 'saltstore'
]);
const STALL_PROPS = new Set([
  'stall_salt', 'stall_fish', 'stall_cloth', 'stall_bread', 'stall_gear', 'stall_produce',
  'stall_pots', 'stall_cloth_sand', 'stall_fish_red', 'stall_produce_b', 'table_set',
  'table_round', 'fish_table', 'basket_apple', 'box_apple', 'box_carrot', 'box_fish', 'box_green',
  'barrel_salt', 'well', 'notice_board', 'lamp_post'
]);
const FARM_PROPS = new Set([
  'fence', 'fence_wattle', 'stone_wall', 'hay_stack', 'bale', 's_oatrick', 'wheelbarrow',
  'scarecrow', 'well', 'cart_sacks', 'sheep', 'goat', 'chicken', 's_appletree', 's_appletree_b', 'bee_skep'
]);
const WORK_SALT_FISH = new Set([
  'salt_pile', 'salt_pile_small', 'salt_pile_big', 'sack_salt', 'barrel_salt', 'drying_rack',
  'fish_line', 'basket_fish', 'net_pile', 'boat_row', 'fish_table', 'box_fish', 'rope_coil', 'wheelbarrow', 'bucket'
]);
const ELDER_PROPS = new Set([
  'bench', 'well', 'lamp_post', 'campfire', 'table_set', 'notice_board', 'gravestone', 'standing_stone', 'jar_group',
  'stall_salt', 'stall_bread', 'stall_produce', 'stall_cloth', 'barrel', 'crate_stack', 'cottage_plank', 'house_small', 'house_long'
]);
const GUARD_PROPS = new Set([
  'brazier', 'banner_red', 'banner_blue', 'banner_orange', 'banner_teal', 'sack_wall',
  'stone_wall', 'stone_wall_broken', 'lamp_post', 'crate_stack', 'watchtower', 'tent', 'stall_gear'
]);

/**
 * N2 rule for unnamed guards:
 * - At each site, keep at least 1 `gateguard` stationed at a gate/entrance.
 * - Camp `knight` / `ranger` stay as-is (unrigged, stationary).
 * - Other patrolling guards (who were cast as `gateguard` beyond the 1st sentry at that site)
 *   switch to rigged `spearman` so they can patrol cleanly.
 */
export function assignUnnamedGuardLooks(npcList) {
  const gateKeeperBySite = new Map();
  // First pass: check if site already has a named gateguard or pick the first unnamed gateguard as sentry
  for (let i = 0; i < npcList.length; i++) {
    const q = npcList[i];
    if (q.named && q.type === 'gateguard') {
      gateKeeperBySite.set(q.site, q);
    }
  }
  for (let i = 0; i < npcList.length; i++) {
    const q = npcList[i];
    if (q.named || q.role !== 'guard') continue;
    if (q.type === 'knight' || q.type === 'ranger' || q.type === 'shieldguard') {
      q._stationedSentry = true;
      continue;
    }
    const siteKey = q.site || `cell_${Math.round(q.x / 40)}_${Math.round(q.z / 40)}`;
    if (!gateKeeperBySite.has(siteKey)) {
      q.type = 'gateguard';
      q._stationedSentry = true;
      gateKeeperBySite.set(siteKey, q);
    } else if (q.type === 'gateguard') {
      // Extra guards beyond the stationed gate sentry become rigged spearmen who can patrol!
      q.type = 'spearman';
      q._stationedSentry = false;
    }
  }
}

function makeIdleLooks(q, nearbyProps, rng) {
  const looks = [];
  const base = q.ry || 0;
  for (let i = 0; i < nearbyProps.length && looks.length < 3; i++) {
    const p = nearbyProps[i];
    if (p.d < 1.2 || p.d > 16) continue;
    looks.push({
      x: p.x, z: p.z,
      yaw: Math.atan2(p.x - q.x, p.z - q.z),
      dwell: 6 + rng() * 5,
      dwellVar: 4
    });
  }
  if (looks.length < 2) {
    looks.push({ yaw: base - 0.55, dwell: 6 + rng() * 4, dwellVar: 4 });
    looks.push({ yaw: base + 0.55, dwell: 6 + rng() * 4, dwellVar: 4 });
  }
  return looks;
}

function connectStops(stops, homeX, homeY, homeZ, maxDist, r, isWalkable, wantLoop) {
  if (stops.length < 2) return null;
  const verified = [stops[0]];
  for (let i = 1; i < stops.length; i++) {
    const prev = verified[verified.length - 1];
    const cur = stops[i];
    const leg = findLocalPath(prev.x, prev.y, prev.z, cur.x, cur.z, homeX, prev.y, homeZ, maxDist, r, isWalkable);
    if (!leg || !leg.length) continue;
    for (let k = 0; k < leg.length - 1; k++) {
      verified.push({ x: leg[k].x, y: leg[k].y, z: leg[k].z, dwell: 0, dwellMax: 0, clip: 'Walk' });
    }
    const lp = leg[leg.length - 1];
    verified.push({ ...cur, x: lp.x, y: lp.y, z: lp.z });
  }
  const realCount = verified.filter((w) => (w.dwell || 0) > 0 || w._isCorner).length;
  if (realCount < 2) return null;
  let loop = wantLoop && verified.length >= 3;
  if (loop) {
    const last = verified[verified.length - 1];
    const first = verified[0];
    const close = findLocalPath(last.x, last.y, last.z, first.x, first.z, homeX, last.y, homeZ, maxDist, r, isWalkable);
    if (close && close.length > 0) {
      for (let k = 0; k < close.length - 1; k++) {
        verified.push({ x: close[k].x, y: close[k].y, z: close[k].z, dwell: 0, dwellMax: 0, clip: 'Walk' });
      }
    } else {
      loop = false;
    }
  }
  return { waypoints: verified, loop };
}

/**
 * Build a verified, prop-anchored route for an unnamed outer-disc resident `q`.
 * Returns `{ stationary, route, lookTargets, startPhase, reason }`.
 */
export function buildUnnamedRoute(q, {
  worldProps = [],
  isWalkable,
  roadWeight = null,
  clips = null
} = {}) {
  const rng = createSeededRng(hashString(`role:${q.idx ?? 0}:${q.site || ''}:${Math.round(q.x * 10)}:${Math.round(q.z * 10)}`));
  const startPhase = rng(); // Stagger departure phases across residents at the same site
  const hx = q.x, hy = q.y0 ?? q.y, hz = q.z;
  const role = q.role || 'crowd';
  const look = q.type || q.look || 'crowd_m1';
  const r = look === 'child' || role === 'kid' ? 0.25 : look === 'spearman' ? 0.44 : look === 'porter' || role === 'porter' ? 0.42 : 0.35;

  // Gather nearby props within 18m at compatible elevation
  const near = [];
  for (let i = 0; i < worldProps.length; i++) {
    const p = worldProps[i];
    const dx = p.x - hx, dz = p.z - hz;
    const d2 = dx * dx + dz * dz;
    if (d2 > 18 * 18) continue;
    if (p.y !== undefined && Math.abs(p.y - hy) > 3.6) continue;
    near.push({ ...p, d: Math.sqrt(d2) });
  }
  near.sort((a, b) => a.d - b.d);

  // Guard 1: Unrigged looks or stationed gate sentries NEVER move
  if (q._stationedSentry || UNRIGGED_LOOKS.has(look) || (clips && !clips.Walk)) {
    return {
      stationary: true,
      route: null,
      lookTargets: makeIdleLooks(q, near, rng),
      startPhase,
      reason: q._stationedSentry ? 'stationed_sentry' : 'no_skeleton'
    };
  }

  // Verify starting spot is actually on walkable ground
  const homeH = isWalkable(hx, hy, hz, r);
  const startSpot = (homeH !== null && homeH !== false && Number.isFinite(homeH))
    ? { x: hx, y: homeH, z: hz }
    : findStandingSpotNear(hx, hz, hx, hy, hz, 0.75, 4.0, r, isWalkable);
  if (!startSpot) {
    return { stationary: true, route: null, lookTargets: makeIdleLooks(q, near, rng), startPhase, reason: 'no_walkable_start' };
  }

  const pickClip = (c) => (clips && !clips[c] ? 'Idle' : c);
  const pickPropStops = (propSet, minCount, maxCount, maxDist, standOff, dwellRange, minGap = 2.4) => {
    const cands = near.filter((p) => propSet.has(p.n) && p.d >= 1.4 && p.d <= maxDist);
    // Deterministic shuffle of candidates beyond nearest 2 so nearby NPCs don't all pick the identical stops
    const picked = [];
    const offset = cands.length ? Math.floor(rng() * Math.min(cands.length, 4)) : 0;
    for (let k = 0; k < cands.length && picked.length < maxCount; k++) {
      const p = cands[(k + offset) % cands.length];
      const spot = findStandingSpotNear(p.x, p.z, hx, startSpot.y, hz, standOff, maxDist, r, isWalkable);
      if (!spot) continue;
      if (picked.some((prev) => Math.hypot(prev.x - spot.x, prev.z - spot.z) < minGap)) continue;
      picked.push({
        x: spot.x, y: spot.y, z: spot.z,
        dwell: dwellRange[0], dwellMax: dwellRange[1],
        lookAt: [p.x, p.z], clip: 'Idle', prop: p.n
      });
    }
    return picked.length >= minCount ? picked : null;
  };

  // --- MERCHANT & COOK: 1-3 steps strictly behind own stall, facing forward ---
  if (role === 'merchant' || role === 'cook') {
    const ry = q.ry || 0;
    // Lateral axis perpendicular to stall facing direction
    const sx = Math.cos(ry), sz = -Math.sin(ry);
    const fx = Math.sin(ry), fz = Math.cos(ry);
    const step = 0.75 + rng() * 0.65;
    const pts = [{ x: startSpot.x, y: startSpot.y, z: startSpot.z, dwell: 9, dwellMax: 15, look: ry, clip: pickClip('Idle') }];
    for (const side of [1, -1]) {
      const tx = startSpot.x + sx * side * step;
      const tz = startSpot.z + sz * side * step;
      const ty = isSegmentWalkable(startSpot.x, startSpot.y, startSpot.z, tx, tz, r, isWalkable);
      if (ty !== null) {
        pts.push({ x: tx, y: ty, z: tz, dwell: 8, dwellMax: 14, lookAt: [tx + fx * 3, tz + fz * 3], clip: pickClip('Talk') });
      }
    }
    if (pts.length >= 2) {
      const route = buildRoute({ id: `role:${q.idx}`, waypoints: pts, loop: false, speed: 0.74 + rng() * 0.12, cornerRadius: 0.35 });
      return { stationary: false, route, lookTargets: null, startPhase, reason: 'behind_stall' };
    }
    return { stationary: true, route: null, lookTargets: makeIdleLooks(q, near, rng), startPhase, reason: 'tight_stall' };
  }

  // --- PORTER: shuttle between cargo stack and stall/boat/door, dwell at both ends ---
  if (role === 'porter') {
    const cargos = near.filter((p) => CARGO_PROPS.has(p.n) && p.d <= 15);
    const dests = near.filter((p) => (DEST_PROPS.has(p.n) || STALL_PROPS.has(p.n)) && p.d >= 3.0 && p.d <= 16.5);
    let stopA = null, stopB = null;
    if (cargos.length) {
      const c = cargos[Math.floor(rng() * Math.min(3, cargos.length))];
      const sp = findStandingSpotNear(c.x, c.z, hx, startSpot.y, hz, 1.4, 15, r, isWalkable);
      if (sp) stopA = { x: sp.x, y: sp.y, z: sp.z, dwell: 6, dwellMax: 10, lookAt: [c.x, c.z], clip: 'Idle' };
    }
    if (!stopA) stopA = { x: startSpot.x, y: startSpot.y, z: startSpot.z, dwell: 6, dwellMax: 10, look: q.ry || 0, clip: 'Idle' };
    for (let i = 0; i < dests.length; i++) {
      const d = dests[(i + Math.floor(rng() * Math.min(3, dests.length))) % dests.length];
      if (Math.hypot(d.x - stopA.x, d.z - stopA.z) < 4.0) continue;
      const sp = findStandingSpotNear(d.x, d.z, hx, startSpot.y, hz, 1.6, 17, r, isWalkable);
      if (sp && Math.hypot(sp.x - stopA.x, sp.z - stopA.z) >= 3.5) {
        stopB = { x: sp.x, y: sp.y, z: sp.z, dwell: 6, dwellMax: 10, lookAt: [d.x, d.z], clip: 'Idle' };
        break;
      }
    }
    if (stopA && stopB) {
      const conn = connectStops([stopA, stopB], hx, startSpot.y, hz, 17.5, r, isWalkable, false);
      if (conn) {
        const route = buildRoute({ id: `role:${q.idx}`, waypoints: conn.waypoints, loop: false, speed: 0.90 + rng() * 0.16, cornerRadius: 1.0 });
        return { stationary: false, route, lookTargets: null, startPhase, reason: 'porter_shuttle' };
      }
    }
  }

  // --- FARMER: walk along fences / hay stacks / fields, pause to tend ---
  if (role === 'farmer') {
    const picked = pickPropStops(FARM_PROPS, 2, 4, 15.5, 1.5, [7, 13], 2.8);
    if (picked) {
      const conn = connectStops([ { x: startSpot.x, y: startSpot.y, z: startSpot.z, dwell: 7, dwellMax: 11, look: q.ry || 0, clip: 'Idle' }, ...picked ], hx, startSpot.y, hz, 16.5, r, isWalkable, true);
      if (conn) {
        const route = buildRoute({ id: `role:${q.idx}`, waypoints: conn.waypoints, loop: conn.loop, speed: 0.84 + rng() * 0.16, cornerRadius: 1.1 });
        return { stationary: false, route, lookTargets: null, startPhase, reason: 'farmer_fence' };
      }
    }
  }

  // --- SALTER / FISHER: move between pools, salt stacks, drying racks, boats, nets ---
  if (role === 'salter' || role === 'fisher') {
    const picked = pickPropStops(WORK_SALT_FISH, 2, 4, 15.5, 1.4, [7, 13], 2.5);
    if (picked) {
      const conn = connectStops(picked, hx, startSpot.y, hz, 16.5, r, isWalkable, true);
      if (conn) {
        const route = buildRoute({ id: `role:${q.idx}`, waypoints: conn.waypoints, loop: conn.loop, speed: 0.86 + rng() * 0.16, cornerRadius: 1.0 });
        return { stationary: false, route, lookTargets: null, startPhase, reason: `${role}_work` };
      }
    }
  }

  // --- BUYER / CROWD: browse 2..4 stalls, pausing to inspect wares ---
  if (role === 'buyer' || role === 'crowd') {
    const picked = pickPropStops(STALL_PROPS, 2, 4, 15.5, 1.5, [7, 14], 2.6);
    if (picked) {
      const conn = connectStops(picked, hx, startSpot.y, hz, 16.5, r, isWalkable, true);
      if (conn) {
        const route = buildRoute({ id: `role:${q.idx}`, waypoints: conn.waypoints, loop: conn.loop, speed: 0.86 + rng() * 0.18, cornerRadius: 1.1 });
        return { stationary: false, route, lookTargets: null, startPhase, reason: 'browse_stalls' };
      }
    }
  }

  // --- ELDER / MATRON: short slow route among benches/wells/lamps, long chats ---
  if (role === 'elder' || role === 'matron') {
    const picked = pickPropStops(ELDER_PROPS, 2, 3, 11.5, 1.4, [10, 17], 2.5);
    if (picked) {
      const conn = connectStops([{ x: startSpot.x, y: startSpot.y, z: startSpot.z, dwell: 10, dwellMax: 16, look: q.ry || 0, clip: 'Idle' }, ...picked], hx, startSpot.y, hz, 12.5, r, isWalkable, true);
      if (conn) {
        const route = buildRoute({ id: `role:${q.idx}`, waypoints: conn.waypoints, loop: conn.loop, speed: 0.72 + rng() * 0.14, cornerRadius: 1.0 });
        return { stationary: false, route, lookTargets: null, startPhase, reason: 'elder_stroll' };
      }
    }
  }

  // --- GUARD (converted spearman patrol): patrol between braziers/walls/banners ---
  if (role === 'guard') {
    const picked = pickPropStops(GUARD_PROPS, 2, 4, 15.0, 1.5, [6, 11], 3.0);
    if (picked) {
      const conn = connectStops(picked, hx, startSpot.y, hz, 16.0, r, isWalkable, true);
      if (conn) {
        const route = buildRoute({ id: `role:${q.idx}`, waypoints: conn.waypoints, loop: conn.loop, speed: 0.92 + rng() * 0.14, cornerRadius: 1.1 });
        return { stationary: false, route, lookTargets: null, startPhase, reason: 'guard_patrol' };
      }
    }
  }

  // --- KID: lively loop near adults (<= 9.5m from home) ---
  if (role === 'kid') {
    const loopPts = [];
    const baseA = rng() * Math.PI * 2;
    const rad = 3.2 + rng() * 2.8;
    for (let k = 0; k < 4; k++) {
      const a = baseA + (k * Math.PI) / 2 + (rng() - 0.5) * 0.35;
      const tx = startSpot.x + Math.sin(a) * rad;
      const tz = startSpot.z + Math.cos(a) * rad;
      const sp = findStandingSpotNear(tx, tz, hx, startSpot.y, hz, 0.3, 9.5, r, isWalkable);
      if (sp) loopPts.push({ x: sp.x, y: sp.y, z: sp.z, dwell: k % 2 === 0 ? 1.8 : 0, dwellMax: 3.5, _isCorner: true, clip: 'Idle' });
    }
    if (loopPts.length >= 3) {
      const conn = connectStops(loopPts, hx, startSpot.y, hz, 10.0, r, isWalkable, true);
      if (conn) {
        const route = buildRoute({ id: `role:${q.idx}`, waypoints: conn.waypoints, loop: conn.loop, speed: 1.25 + rng() * 0.20, cornerRadius: 1.3 });
        return { stationary: false, route, lookTargets: null, startPhase, reason: 'kid_play' };
      }
    }
  }

  // --- WALK (or fallback for walkers/farmers/elders/salters with walkable path): curved route (NEVER a boring 1D line!) ---
  if (role === 'walk' || role === 'farmer' || role === 'buyer' || role === 'crowd' || role === 'guard' || role === 'porter' || role === 'elder' || role === 'matron' || role === 'salter' || role === 'fisher') {
    const maxR = role === 'walk' ? 15.0 : (role === 'elder' || role === 'matron') ? 9.5 : role === 'salter' ? 9.0 : 12.0;
    const rays = 12;
    const baseAng = (q.ry || 0) + (rng() - 0.5) * 0.6;
    const armBest = [];
    for (let k = 0; k < rays; k++) {
      const a = baseAng + (k * Math.PI * 2) / rays;
      const sx = Math.sin(a), sz = Math.cos(a);
      let bestPt = null, bestScore = -1, curY = startSpot.y;
      for (let d = 1.0; d <= maxR; d += 1.0) {
        const x = startSpot.x + sx * d, z = startSpot.z + sz * d;
        const h = isWalkable(x, curY, z, r);
        if (h === null || h === false || Math.abs(h - curY) > 0.50) break;
        curY = h;
        const rw = roadWeight ? roadWeight(x, z) : 0;
        const score = d * (1 + rw * 2.2);
        if (d >= 3.0 && score > bestScore) {
          bestScore = score;
          bestPt = { x, y: h, z, d, a, score };
        }
      }
      if (bestPt) armBest.push(bestPt);
    }
    // Pick two arms that form a real curve (angle difference between 55° and 145°, NOT a 180° straight line!)
    armBest.sort((a, b) => b.score - a.score);
    let p1 = null, p2 = null;
    for (let i = 0; i < armBest.length && !p2; i++) {
      for (let j = i + 1; j < armBest.length; j++) {
        let da = Math.abs(armBest[i].a - armBest[j].a);
        if (da > Math.PI) da = Math.PI * 2 - da;
        if (da >= 0.85 && da <= 2.55) {
          p1 = armBest[i];
          p2 = armBest[j];
          break;
        }
      }
    }
    if (p1 && p2) {
      const wps = [
        { x: p1.x, y: p1.y, z: p1.z, dwell: 3.5, dwellMax: 7.5, _isCorner: true, clip: 'Idle' },
        { x: startSpot.x, y: startSpot.y, z: startSpot.z, dwell: 0, dwellMax: 0, _isCorner: true, clip: 'Walk' },
        { x: p2.x, y: p2.y, z: p2.z, dwell: 3.5, dwellMax: 7.5, _isCorner: true, clip: 'Idle' }
      ];
      // Check if we can close a gentle curved triangle loop between p1 and p2
      const closeLeg = findLocalPath(p2.x, p2.y, p2.z, p1.x, p1.z, hx, p2.y, hz, maxR + 1, r, isWalkable);
      const canLoop = Boolean(closeLeg && closeLeg.length > 0 && Math.hypot(p1.x - p2.x, p1.z - p2.z) >= 3.5);
      const finalWps = canLoop
        ? [...wps, ...closeLeg.slice(0, -1).map((pt) => ({ x: pt.x, y: pt.y, z: pt.z, dwell: 0, dwellMax: 0, clip: 'Walk' }))]
        : wps;
      const spd = role === 'elder' ? 0.78 : role === 'kid' ? 1.32 : (0.88 + rng() * 0.24);
      const route = buildRoute({ id: `role:${q.idx}`, waypoints: finalWps, loop: canLoop, speed: spd, cornerRadius: 1.6 });
      if (route.length >= 4.0) {
        return { stationary: false, route, lookTargets: null, startPhase, reason: canLoop ? 'curved_road_loop' : 'curved_road' };
      }
    }
  }

  // Clean fallback: better to stand naturally and look around than walk weirdly!
  return {
    stationary: true,
    route: null,
    lookTargets: makeIdleLooks(q, near, rng),
    startPhase,
    reason: 'no_clean_route'
  };
}
