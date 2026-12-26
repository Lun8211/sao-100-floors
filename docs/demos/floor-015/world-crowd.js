// ai_assisted: true · human_reviewed: false
// S28 town-life: passers-by in the streets of Brinehold. (The outer ring has residents of its own, see disc/crowd.js.)
// Bodies are floor 24's townspeople, loaded from there and never copied.
import * as THREE from 'three';
import { routeFrom, fit, createTownCrowd } from '../../shared/town-life/index.js';
import { getFloor15WalkableHeight, getFloor15ModelLoader } from './world-assets.js';
import { PRIO, NERYS_RADIUS, FLOOR_SEP_Y, createSeededRng } from './npc-walk.js';

const BODY = new URL('../floor-024/', import.meta.url);
const body = (name, more) => ({ name, url: new URL(`${name}.glb`, BODY).href, ...more });
const TOWN = { x: -82, z: 0, r: 78, y: 26 };
// Scene [x, z] along wide open streets clear of stalls, houses, lanterns, and standing core NPCs (including Nerys at -86.5, 19.5)
const STREETS = [
  { id: 'gate-loop', points: [[-92, -13.5], [-76, -13.5], [-76, 8.2], [-92, 8.2]], loop: true, weight: 50, dense: true },
  { id: 'south-loop', points: [[-82.0, 12.5], [-71.0, 12.5], [-71.0, 29.0], [-65.5, 29.0], [-65.5, 11.5], [-76.0, 11.5]], loop: true, weight: 40 },
  { id: 'north-lane', points: [[-75.5, -15.0], [-69.0, -16.5], [-69.0, -32.0], [-104.0, -32.0]], weight: 35 }
];
// [light cloth, dark cloth]: salt-washed linen, oilskin and wool
const OUTFITS = [['D9D0BC', '3C4A58'], ['C9B28F', '4A3B2E'], ['B9C4C6', '2F3D46'], ['D8C6A8', '5A4632'], ['A9B5A0', '37433A'], ['CDB9A6', '6A3E36'], ['BFC7D0', '3A3F55']];

export function createBrineholdCrowd(engine) {
  const standingCoreClear = (x, z, rad = 0.50) => {
    const npcs = engine.npcs;
    if (!npcs) return true;
    for (let i = 0; i < npcs.length; i++) {
      const n = npcs[i];
      if (!n?.def) continue;
      if (Math.abs((n.y ?? 32) - 32) > 2.5) continue;
      const nr = n._radius ?? (n.def.id === 'nerys' ? NERYS_RADIUS : 0.45);
      const minD = nr + rad + 0.55;
      const dx = x - n.def.x, dz = z - n.def.z;
      if (dx * dx + dz * dz < minD * minD) return false;
    }
    return true;
  };
  const free = (x, y) => {
    const z = -y, h = getFloor15WalkableHeight(x, z, 33);
    if (Math.abs(h - 32) > 1.2) return false;
    const c = engine._resolveHorizontalColliders(x, z, h, 0.45, false);
    if (Math.hypot(c.x - x, c.z - z) >= 0.05) return false;
    return standingCoreClear(x, z, 0.45);
  };
  const staticFree = (x, z) => {
    const h = getFloor15WalkableHeight(x, z, 33);
    if (Math.abs(h - 32) > 1.2) return false;
    const c = engine._resolveHorizontalColliders(x, z, h, 0.34, false);
    return Math.hypot(c.x - x, c.z - z) < 0.06;
  };
  const routes = STREETS.map((s) => routeFrom([], { ...s, points: s.points.map(([x, z]) => [x, -z]) }));
  for (const r of routes) fit(r, free, 1.8);
  const small = matchMedia('(pointer: coarse)').matches;
  const rng = createSeededRng(15028);
  let here = false;
  const town = createTownCrowd({
    scene: engine.scene, routes,
    models: {
      laptop: [body('crowd_f1'), body('crowd_m1'), body('crowd_f2'), body('crowd_m2'), body('folk_kid_girl_low', { neck: 0.78, kid: true }), body('folk_elder_man_low')],
      phone: [body('crowd_f1'), body('crowd_m1')]
    },
    load: (url) => getFloor15ModelLoader().loadAsync(url),
    ground: (x, z, last) => getFloor15WalkableHeight(x, z, (last || 32) + 0.6),
    quality: () => (small || engine.qualityMode === 'fast' ? 'phone' : 'laptop'),
    caps: { laptop: 16, phone: 7 }, pool: 16,
    outfits: OUTFITS,
    rng,
    walk: { pairs: 0, room: 1.9, meander: 0.25 },
    shown: () => here,
    onError: (e) => console.warn('[Floor015] a passer-by is missing:', e)
  });

  // De-conflict initial S28 spawn positions along routes so frame 0 starts cleanly separated
  {
    const ms = town.crowd.members;
    for (let i = 0; i < ms.length; i++) {
      const m = ms[i];
      const rad = m.kid ? 0.25 : 0.35;
      for (let tries = 0; tries < 24; tries++) {
        let bad = !staticFree(m.x, -m.y) || !standingCoreClear(m.x, -m.y, rad);
        if (!bad) {
          for (let j = 0; j < i; j++) {
            const o = ms[j];
            const minD = rad + (o.kid ? 0.25 : 0.35) + 0.35;
            if (Math.hypot(m.x - o.x, m.y - o.y) < minD) { bad = true; break; }
          }
        }
        if (!bad) break;
        m.s = (m.s + 3.1) % (m.route.length || 1);
        const pts = m.route.pts, legs = m.route.legs;
        let k = 1;
        while (k < legs.length - 1 && legs[k] < m.s) k++;
        const a = pts[k - 1], b = pts[k], span = legs[k] - legs[k - 1] || 1;
        const frac = (m.s - legs[k - 1]) / span;
        const tx = (b[0] - a[0]) / span, ty = (b[1] - a[1]) / span;
        m.x = a[0] + (b[0] - a[0]) * frac - ty * m.dir * m.off;
        m.y = a[1] + (b[1] - a[1]) * frac + tx * m.dir * m.off;
      }
    }
  }

  // Zero-GC scratch buffers for read-only reporting, S28 others steering, and hard de-confliction
  const _others = [];
  const _drawnMembers = [];
  const _listAll = [];
  const _prevActiveIds = new Set();
  const _curActiveIds = new Set();
  const _spot = new THREE.Object3D();
  const _binCounts = new Int32Array(6);
  const _steerAngles = [0, 0.55, -0.55, 1.05, -1.05, 1.55, -1.55, 2.25, -2.25];

  const describe = (m) => {
    const k = m.kind % (small ? 2 : 6);
    return {
      index: m.index,
      kind: m.kind,
      kid: !!m.kid,
      elder: !small && k === 5,
      female: k === 0 || k === 2 || !!m.kid,
      x: m._wx ?? m.x,
      y: m.h ?? 32,
      z: m._wz ?? -m.y
    };
  };

  function deactivateAllRegistry() {
    const reg = engine.npcRegistry;
    if (!reg) return;
    for (const id of _prevActiveIds) reg.setActive(id, false);
    _prevActiveIds.clear();
    _listAll.length = 0;
  }

  function syncAndDeconflict(p, dt) {
    const reg = engine.npcRegistry;
    const phone = small || engine.qualityMode === 'fast';
    const far = phone ? 32 : 50;
    const cap = phone ? 7 : 16;
    const modelNames = phone
      ? ['crowd_f1', 'crowd_m1']
      : ['crowd_f1', 'crowd_m1', 'crowd_f2', 'crowd_m2', 'folk_kid_girl_low', 'folk_elder_man_low'];
    const maxStep = Math.min(0.22, Math.max(0.08, dt * 1.9));

    // Match the exact `cap` nearest drawn members selected by createTownCrowd
    _drawnMembers.length = 0;
    for (let i = 0; i < town.crowd.members.length; i++) {
      const m = town.crowd.members[i];
      if (m.fade < 0.03) { m._drawnPrev = false; continue; }
      const d = Math.hypot(m.x - p.x, m.y + p.z);
      if (d < far && m.h !== undefined) {
        m._dPlayer = d;
        _drawnMembers.push(m);
      } else {
        m._drawnPrev = false;
      }
    }
    _drawnMembers.sort((a, b) => a._dPlayer - b._dPlayer);
    if (_drawnMembers.length > cap) {
      for (let i = cap; i < _drawnMembers.length; i++) _drawnMembers[i]._drawnPrev = false;
      _drawnMembers.length = cap;
    }

    // Snapshot previous world positions before per-member resolution so j < i and j > i both stay clear
    for (let i = 0; i < _drawnMembers.length; i++) {
      const m = _drawnMembers[i];
      m._rawX = m.x;
      m._rawZ = -m.y;
      if (!m._drawnPrev || !Number.isFinite(m._wx) || !Number.isFinite(m._wz)) {
        m._px = m._rawX;
        m._pz = m._rawZ;
        m._wx = m._rawX;
        m._wz = m._rawZ;
        m._yieldT = 0;
      } else {
        m._px = m._wx;
        m._pz = m._wz;
      }
    }

    _binCounts.fill(0);
    _curActiveIds.clear();
    let listLen = 0;

    for (let i = 0; i < _drawnMembers.length; i++) {
      const m = _drawnMembers[i];
      const bin = m.kind % modelNames.length;
      const instIdx = _binCounts[bin]++;
      const rad = m.kid ? 0.25 : 0.35;
      const wy0 = m.h ?? 32;

      const conflicts = (cx, cz, pad = 0.06) => {
        if (!staticFree(cx, cz)) return true;
        for (let j = 0; j < _drawnMembers.length; j++) {
          if (j === i) continue;
          const o = _drawnMembers[j];
          const ox = j < i ? o._wx : o._px;
          const oz = j < i ? o._wz : o._pz;
          const minD = rad + (o.kid ? 0.25 : 0.35) + pad;
          const dx = cx - ox, dz = cz - oz;
          if (dx * dx + dz * dz < minD * minD) return true;
        }
        if (reg) {
          const rList = reg.list;
          for (let j = 0; j < rList.length; j++) {
            const o = rList[j];
            if (!o.active || o.group === 'town') continue;
            if (Math.abs(o.y - wy0) > FLOOR_SEP_Y) continue;
            const minD = rad + o.r + pad;
            const dx = cx - o.x, dz = cz - o.z;
            if (dx * dx + dz * dz < minD * minD) return true;
          }
        }
        return false;
      };

      const prevX = m._px;
      const prevZ = m._pz;
      let tx = m._rawX;
      let tz = m._rawZ;
      let wx = prevX;
      let wz = prevZ;
      let blocked = false;

      if (!m._drawnPrev) {
        // First visible frame: if raw spawn spot is crowded, find a nearby clear spot immediately
        if (!conflicts(tx, tz, 0.06)) {
          wx = tx; wz = tz;
        } else {
          let found = false;
          for (let rStep = 0.35; rStep <= 1.8 && !found; rStep += 0.35) {
            for (let k = 0; k < 8; k++) {
              const a = m.yaw + (k * Math.PI) / 4;
              const cx = tx + Math.sin(a) * rStep;
              const cz = tz + Math.cos(a) * rStep;
              if (!conflicts(cx, cz, 0.06)) { wx = cx; wz = cz; found = true; break; }
            }
          }
          if (!found) { wx = tx; wz = tz; }
        }
      } else {
        // Smooth physical step from (prevX, prevZ) toward S28 target (tx, tz), capped at <= 0.22m/frame
        const dx = tx - prevX;
        const dz = tz - prevZ;
        const dist = Math.hypot(dx, dz);
        const step = Math.min(dist, maxStep);
        const baseYaw = dist > 1e-4 ? Math.atan2(dx, dz) : m.yaw;

        if (step <= 1e-4 && !conflicts(prevX, prevZ, 0.04)) {
          wx = prevX; wz = prevZ;
        } else {
          let placed = false;
          // Try direct step and right/left steered angles (full step then half step)
          for (let scale = 1.0; scale >= 0.49 && !placed; scale -= 0.5) {
            const dTry = Math.max(0.04, step * scale);
            for (let ai = 0; ai < _steerAngles.length; ai++) {
              const a = baseYaw + _steerAngles[ai];
              const cx = prevX + Math.sin(a) * dTry;
              const cz = prevZ + Math.cos(a) * dTry;
              if (!conflicts(cx, cz, 0.05)) {
                wx = cx; wz = cz; placed = true;
                if (ai > 0) blocked = true;
                break;
              }
            }
          }
          if (!placed) {
            blocked = true;
            if (!conflicts(prevX, prevZ, 0.03)) {
              wx = prevX; wz = prevZ;
            } else {
              // Gentle separation push strictly <= 0.22m so never overlaps AND never teleports
              let px = 0, pz = 0;
              for (let j = 0; j < _drawnMembers.length; j++) {
                if (j === i) continue;
                const o = _drawnMembers[j];
                const ox = j < i ? o._wx : o._px;
                const oz = j < i ? o._wz : o._pz;
                const minD = rad + (o.kid ? 0.25 : 0.35) + 0.08;
                const ex = prevX - ox, ez = prevZ - oz, ed = Math.hypot(ex, ez);
                if (ed < minD) {
                  const push = minD - ed;
                  px += (ed > 1e-4 ? ex / ed : Math.cos(i * 1.9)) * push;
                  pz += (ed > 1e-4 ? ez / ed : Math.sin(i * 1.9)) * push;
                }
              }
              if (reg) {
                const rList = reg.list;
                for (let j = 0; j < rList.length; j++) {
                  const o = rList[j];
                  if (!o.active || o.group === 'town' || Math.abs(o.y - wy0) > FLOOR_SEP_Y) continue;
                  const minD = rad + o.r + 0.08;
                  const ex = prevX - o.x, ez = prevZ - o.z, ed = Math.hypot(ex, ez);
                  if (ed < minD) {
                    const push = minD - ed;
                    px += (ed > 1e-4 ? ex / ed : 1) * push;
                    pz += (ed > 1e-4 ? ez / ed : 0) * push;
                  }
                }
              }
              const pl = Math.hypot(px, pz);
              if (pl > 1e-4) {
                const capPush = Math.min(0.22, pl);
                const nx = prevX + (px / pl) * capPush;
                const nz = prevZ + (pz / pl) * capPush;
                if (staticFree(nx, nz)) { wx = nx; wz = nz; }
              }
            }
          }
        }
      }

      // Keep S28 spline progress synced when yielding, and break narrow-lane deadlocks promptly
      const drift = Math.hypot(wx - m._rawX, wz - m._rawZ);
      if (blocked || drift > 0.26) {
        if (m._ps !== undefined) { m.s = m._ps; m.v = 0; }
        m._yieldT = (m._yieldT || 0) + dt;
        const lim = m.route?.limit ?? 1.0;
        if (lim > 0.2) {
          m.lane = Math.max(-lim, Math.min(lim, m.lane + (i % 2 === 0 ? 1 : -1) * dt * 0.65));
        }
        if (m._yieldT > 1.6) {
          m.dir = -m.dir;
          m.lane = -m.lane * 0.7;
          m.s = Math.max(0, Math.min(m.route.length, m.s + m.dir * 0.45));
          m._yieldT = 0;
        }
      } else {
        m._yieldT = 0;
      }
      m._ps = m.s;

      const wy = getFloor15WalkableHeight(wx, wz, wy0 + 0.6);
      m._wx = wx;
      m._wz = wz;
      m.x = wx;
      m.y = -wz;
      m.h = wy;
      const movedD = Math.hypot(wx - prevX, wz - prevZ);
      if (m._drawnPrev && movedD > 0.004) {
        const targetYaw = Math.atan2(wx - prevX, wz - prevZ);
        let dy = targetYaw - m.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        m.yaw += Math.max(-dt * 4.5, Math.min(dt * 4.5, dy));
      }

      if (Math.abs(wx - m._rawX) > 1e-4 || Math.abs(wz - m._rawZ) > 1e-4 || Math.abs(wy - wy0) > 1e-4) {
        const mesh = town.meshes.get(modelNames[bin]);
        if (mesh && instIdx < mesh.count) {
          const edge = Math.min(1, (far - m._dPlayer) / 6);
          _spot.position.set(wx, wy, wz);
          _spot.rotation.set(0, m.yaw, 0);
          _spot.scale.set(1, 0.94 + (m.tint % 0.1) * 1.2, 1).multiplyScalar(Math.max(0.001, m.fade * edge));
          _spot.updateMatrix();
          mesh.setMatrixAt(instIdx, _spot.matrix);
          mesh.instanceMatrix.needsUpdate = true;
        }
      }

      m._drawnPrev = true;

      const tid = `town:${m.index}`;
      _curActiveIds.add(tid);
      if (reg) {
        reg.upsert(tid, {
          group: 'town', x: wx, y: wy, z: wz, yaw: m.yaw,
          r: rad, priority: m.kid ? PRIO.CHILD : PRIO.WALKER,
          moving: movedD > 0.002 || m.mode !== 'stop', active: true
        });
      }
      let slot = _listAll[listLen];
      if (!slot) slot = _listAll[listLen] = { index: 0, x: 0, y: 32, z: 0, yaw: 0, kid: false, moving: true, clip: 'Walk' };
      slot.index = m.index;
      slot.x = wx;
      slot.y = wy;
      slot.z = wz;
      slot.yaw = m.yaw;
      slot.kid = !!m.kid;
      slot.moving = movedD > 0.012 && !blocked && m.mode !== 'stop';
      slot.clip = movedD > 0.012 ? (m.clip || 'Walk') : 'Idle';
      listLen++;
    }
    _listAll.length = listLen;

    if (reg) {
      for (const oldId of _prevActiveIds) {
        if (!_curActiveIds.has(oldId)) reg.setActive(oldId, false);
      }
      _prevActiveIds.clear();
      for (const curId of _curActiveIds) _prevActiveIds.add(curId);
    }
  }

  return {
    routes,
    get around() { return here ? town.around() : 0; },
    /** Zero-GC read-only snapshot of currently active drawn Brinehold passers-by (for multi-group avoidance). */
    listAll() {
      return here ? _listAll : (_listAll.length = 0, _listAll);
    },
    nearby(pos, maxDist = 3.2, limit = 2) {
      if (!here || !pos) return [];
      const hits = [];
      for (let i = 0; i < _drawnMembers.length; i++) {
        const m = _drawnMembers[i];
        if (m.fade < 0.03) continue;
        const z = -m.y;
        const y = m.h ?? 32;
        if (Math.abs(y - pos.y) > 2.4) continue;
        const d = Math.hypot(m.x - pos.x, z - pos.z);
        if (d <= maxDist) hits.push({ ...describe(m), dist: d });
      }
      hits.sort((a, b) => a.dist - b.dist);
      return hits.slice(0, limit);
    },
    /** Whoever is being talked to stays where he is, turned to the player; to be repeated while the talk lasts. */
    hold(index, pos) {
      const m = town.crowd.members[index];
      if (!m) return;
      if (m.mode !== 'stop') { m.mode = 'stop'; m.rest = m.yaw; }
      m.clip = 'Talk'; m.timer = 0.6; m.look = [pos.x, -pos.z];
    },
    byIndex(index) {
      const m = town.crowd.members[index];
      return m ? describe(m) : null;
    },
    update(dt) {
      const p = engine.playerPos, near = p.y > TOWN.y && Math.hypot(p.x - TOWN.x, p.z - TOWN.z) < TOWN.r;
      if (near !== here) {
        here = near;
        if (!near) {
          for (const m of town.meshes.values()) m.visible = false;
          deactivateAllRegistry();
        }
      }
      if (near && dt > 0) {
        const others = engine.npcRegistry
          ? engine.npcRegistry.fillS28Others(_others, 'town', p.x, p.z, 70)
          : null;
        town.update(p, engine.aincradClock.time.hours, dt, undefined, others);
        syncAndDeconflict(p, dt);
      }
    },
    dispose() {
      deactivateAllRegistry();
      town.dispose();
    }
  };
}
