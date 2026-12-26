// ai_assisted: true · human_reviewed: false
// Unit & stress tests for shared NPC movement, multi-group avoidance, unrigged 0-displacement,
// player-conversation freeze, and N6 interaction rules (distance, facing, turn-taking, 40s cooldown).

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  UNRIGGED_LOOKS, PRIO, createNpcRegistry, buildRoute,
  createWalkerState, stepWalker, findFreeRoutePoint, createSeededRng, gaitFor
} from './npc-walk.js';
import { createInteractDirector, INTERACT_COOLDOWN } from './npc-interact.js';

function simulate(walkers, registry, isWalkable, seconds, { dt = 0.05, playerPos = null, talkingId = null } = {}) {
  let overlaps = 0;
  let minMargin = Infinity;
  let badSteps = 0;
  let maxWait = 0;
  const start = walkers.map((w) => [w.x, w.z]);
  const maxMove = walkers.map(() => 0);
  const steps = Math.round(seconds / dt);

  for (let t = 0; t < steps; t++) {
    registry.sortByX();
    for (let i = 0; i < walkers.length; i++) {
      const w = walkers[i];
      stepWalker(w, dt, {
        registry,
        isWalkable,
        playerPos,
        talkingToPlayer: talkingId === w.id
      });
      if (isWalkable && !w.stationary && !w.unrigged) {
        const h = isWalkable(w.x, w.y, w.z, w.r);
        if (h === null || h === false) badSteps++;
      }
      if (w.waitTimer > maxWait) maxWait = w.waitTimer;
      const d0 = Math.hypot(w.x - start[i][0], w.z - start[i][1]);
      if (d0 > maxMove[i]) maxMove[i] = d0;
    }
    for (let i = 0; i < walkers.length; i++) {
      const a = walkers[i];
      for (let j = i + 1; j < walkers.length; j++) {
        const b = walkers[j];
        if (Math.abs(a.y - b.y) > 1.4) continue;
        const margin = Math.hypot(a.x - b.x, a.z - b.z) - (a.r + b.r);
        if (margin < minMargin) minMargin = margin;
        if (margin < -0.02) overlaps++;
      }
    }
  }
  return { overlaps, minMargin, badSteps, maxWait, maxMove };
}

describe('N1/N2/N6/N7 npc-walk & npc-interact verification', () => {
  it('6 unrigged looks always have strictly 0 displacement even when given a route', () => {
    const reg = createNpcRegistry();
    const looks = ['knight', 'ranger', 'alchemist', 'gateguard', 'shieldguard', 'smith'];
    assert.equal(UNRIGGED_LOOKS.size, 6);
    const walkers = looks.map((look, i) => {
      const x = i * 3, z = 0;
      const route = buildRoute({ waypoints: [{ x, z }, { x, z: 10 }], speed: 1.1 });
      return createWalkerState({ id: `unrig_${look}`, look, x, y: 0, z, route });
    });
    simulate(walkers, reg, () => 0, 30);
    looks.forEach((look, i) => {
      assert.equal(walkers[i].x, i * 3, `${look} x must not move`);
      assert.equal(walkers[i].z, 0, `${look} z must not move`);
      assert.equal(walkers[i].y, 0, `${look} y must not move`);
    });
  });

  it('handles all 6 collision geometries without overlap or permanent deadlock', () => {
    // 1. Head-on
    {
      const reg = createNpcRegistry();
      const a = createWalkerState({ id: 'a', x: -6, z: 0, route: buildRoute({ waypoints: [{ x: -6, z: 0 }, { x: 6, z: 0 }], speed: 1.0 }) });
      const b = createWalkerState({ id: 'b', x: 6, z: 0, route: buildRoute({ waypoints: [{ x: 6, z: 0 }, { x: -6, z: 0 }], speed: 1.0 }) });
      const r = simulate([a, b], reg, () => 0, 20);
      assert.equal(r.overlaps, 0, 'head-on overlap');
      assert.ok(r.maxMove[0] > 9 && r.maxMove[1] > 9, 'head-on progress');
    }

    // 2. Perpendicular crossing
    {
      const reg = createNpcRegistry();
      const a = createWalkerState({ id: 'a', x: -6, z: 0, route: buildRoute({ waypoints: [{ x: -6, z: 0 }, { x: 6, z: 0 }], speed: 1.0 }) });
      const b = createWalkerState({ id: 'b', x: 0, z: -6, route: buildRoute({ waypoints: [{ x: 0, z: -6 }, { x: 0, z: 6 }], speed: 1.0 }) });
      const r = simulate([a, b], reg, () => 0, 20);
      assert.equal(r.overlaps, 0, 'perpendicular overlap');
      assert.ok(r.maxMove[0] > 9 && r.maxMove[1] > 9, 'perpendicular progress');
    }

    // 3. Same-direction overtaking
    {
      const reg = createNpcRegistry();
      const slow = createWalkerState({ id: 'slow', x: -2, z: 0, route: buildRoute({ waypoints: [{ x: -2, z: 0 }, { x: 14, z: 0 }], speed: 0.6 }) });
      const fast = createWalkerState({ id: 'fast', x: -5, z: 0, route: buildRoute({ waypoints: [{ x: -5, z: 0 }, { x: 14, z: 0 }], speed: 1.3 }) });
      const r = simulate([slow, fast], reg, () => 0, 10);
      assert.equal(r.overlaps, 0, 'overtaking overlap');
      assert.ok(fast.x > slow.x, 'faster walker must overtake slower walker');
    }

    // 4. Three-way intersection
    {
      const reg = createNpcRegistry();
      const ws = [0, 1, 2].map((k) => {
        const ang = (k * Math.PI * 2) / 3;
        return createWalkerState({
          id: `tri_${k}`, x: Math.cos(ang) * 6, z: Math.sin(ang) * 6,
          route: buildRoute({ waypoints: [{ x: Math.cos(ang) * 6, z: Math.sin(ang) * 6 }, { x: -Math.cos(ang) * 6, z: -Math.sin(ang) * 6 }], speed: 1.0 })
        });
      });
      const r = simulate(ws, reg, () => 0, 25);
      assert.equal(r.overlaps, 0, '3-way overlap');
      assert.ok(r.maxMove.every((d) => d > 8), '3-way progress');
    }

    // 5. Narrow corridor meeting (width 1.3m, walls at z = +-0.65)
    {
      const reg = createNpcRegistry();
      const narrow = (x, y, z, rad) => (Math.abs(z) + rad <= 0.65 ? 0 : null);
      const porter = createWalkerState({ id: 'porter', role: 'porter', x: -5, z: 0, route: buildRoute({ waypoints: [{ x: -5, z: 0 }, { x: 5, z: 0 }], speed: 1.0 }) });
      const kid = createWalkerState({ id: 'kid', role: 'kid', x: 5, z: 0, route: buildRoute({ waypoints: [{ x: 5, z: 0 }, { x: -5, z: 0 }], speed: 1.1 }) });
      assert.ok(porter.priority > kid.priority, 'porter priority > child priority');
      const r = simulate([porter, kid], reg, narrow, 25);
      assert.equal(r.overlaps, 0, 'narrow corridor overlap');
      assert.equal(r.badSteps, 0, 'narrow corridor must not step into walls');
      assert.ok(r.maxWait < 9.5, 'narrow corridor must break deadlock < 10s');
    }

    // 6. Stationary blocker standing right on path
    {
      const reg = createNpcRegistry();
      const guard = createWalkerState({ id: 'guard', look: 'gateguard', x: 0, z: 0, stationary: true });
      const walker = createWalkerState({ id: 'walker', x: -6, z: 0, route: buildRoute({ waypoints: [{ x: -6, z: 0 }, { x: 6, z: 0 }], speed: 1.0 }) });
      const r = simulate([guard, walker], reg, () => 0, 20);
      assert.equal(r.overlaps, 0, 'blocker overlap');
      assert.equal(guard.x, 0);
      assert.equal(guard.z, 0);
      assert.ok(r.maxMove[1] > 10, 'walker must detour cleanly around stationary blocker');
    }
  });

  it('64 seeded walkers over 10 minutes maintain >= rA + rB - 0.02 and never step into obstacles', () => {
    const rng = createSeededRng(150150);
    const reg = createNpcRegistry();
    const isWalkable = (x, y, z, rad) => {
      if (Math.abs(x) > 14 - rad || Math.abs(z) > 14 - rad) return null;
      if (Math.hypot(x, z) < 2.2 + rad) return null; // central pillar/water obstacle
      return 0;
    };
    const walkers = [];
    const tmp = { s: 0, x: 0, z: 0, y: 0, found: false };
    for (let i = 0; i < 64; i++) {
      const pts = [];
      for (let k = 0; k < 4; k++) {
        let px = 5, pz = 5;
        for (let t = 0; t < 30; t++) {
          px = (rng() * 2 - 1) * 12.2;
          pz = (rng() * 2 - 1) * 12.2;
          if (Math.hypot(px, pz) > 3.2) break;
        }
        pts.push({ x: px, z: pz, dwell: k === 0 ? 1.5 : 0 });
      }
      const route = buildRoute({ id: `r_${i}`, waypoints: pts, loop: true, speed: 0.8 + rng() * 0.4 });
      const role = i % 10 === 0 ? 'kid' : i % 7 === 0 ? 'porter' : 'walk';
      const rad = role === 'kid' ? 0.25 : role === 'porter' ? 0.42 : 0.35;
      findFreeRoutePoint(route, rng() * route.length, 0, rad, `w_${i}`, reg, isWalkable, tmp);
      const w = createWalkerState({ id: `w_${i}`, role, x: tmp.x, y: 0, z: tmp.z, route, seed: 500 + i });
      w.x = tmp.x; w.z = tmp.z; w.s = tmp.s;
      w.actor = reg.upsert(w.id, { x: w.x, y: 0, z: w.z, r: w.r, priority: w.priority, active: true });
      walkers.push(w);
    }
    const r = simulate(walkers, reg, isWalkable, 600, { dt: 0.05 });
    assert.equal(r.overlaps, 0, `expected 0 overlaps across 64 walkers x 10 min, minMargin=${r.minMargin}`);
    assert.equal(r.badSteps, 0, 'avoidance must never push a walker into unwalkable area');
    assert.ok(r.minMargin >= -0.02, `min margin ${r.minMargin} < -0.02`);
  });

  it('keeps NPC completely stationary while talking with the player', () => {
    const reg = createNpcRegistry();
    const w = createWalkerState({
      id: 'core:heinz', x: 0, z: 0,
      route: buildRoute({ waypoints: [{ x: 0, z: 0 }, { x: 8, z: 0 }], speed: 1.0 })
    });
    simulate([w], reg, () => 0, 2);
    const tx = w.x, tz = w.z;
    assert.ok(tx > 0.5, 'walker should move before conversation');
    simulate([w], reg, () => 0, 5, { playerPos: { x: tx, y: 0, z: tz + 2.0 }, talkingId: 'core:heinz' });
    assert.equal(w.x, tx, 'position x must not change while talking');
    assert.equal(w.z, tz, 'position z must not change while talking');
    assert.equal(w.priority, PRIO.TALKING);
  });

  it('enforces N6 interaction distance (1.0-1.4m), facing, alternating Talk, <= 1/3 concurrency, and >= 40s cooldown', () => {
    const reg = createNpcRegistry();
    const dir = createInteractDirector({ seed: 99 });
    const isWalkable = () => 0;
    const walkers = [];
    for (let i = 0; i < 9; i++) {
      const ang = (i * Math.PI * 2) / 9;
      const x = Math.cos(ang) * 3.0, z = Math.sin(ang) * 3.0;
      const route = buildRoute({
        id: `ir_${i}`,
        waypoints: [{ x, z, dwell: 1 }, { x: -x * 0.6, z: -z * 0.6, dwell: 1 }, { x: z * 0.7, z: -x * 0.7, dwell: 1 }],
        loop: true, speed: 0.95
      });
      walkers.push(createWalkerState({
        id: i === 0 ? 'core:heinz' : i === 1 ? 'core:nerys' : `disc:${i}`,
        group: i < 2 ? 'core' : 'disc',
        x, y: 0, z,
        r: i === 1 ? 0.80 : 0.35,
        stationary: i === 1,
        route: i === 1 ? null : route,
        clips: { Idle: true, Walk: true, Talk: i % 3 !== 0, Wave: i % 2 === 0 }
      }));
    }

    let seenChats = 0, maxBusy = 0, badDist = 0, badFacing = 0, bothTalk = 0, badCd = 0;
    const lastEnd = new Map(), activeMap = new Map();

    for (let t = 0; t < 2400; t++) {
      const now = t * 0.05;
      dir.update(0.05, now, { walkers, isWalkable, registry: reg });
      reg.sortByX();
      for (const w of walkers) stepWalker(w, 0.05, { registry: reg, isWalkable });

      const busy = walkers.filter((w) => w.interacting || w.hasInteractGoal).length;
      if (busy > maxBusy) maxBusy = busy;

      for (const it of dir.active) {
        if (it.phase !== 'active' || it.kind === 'greet' || it.kind === 'chase') continue;
        const a = it.members[0].w, b = it.members[1].w;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        if (d < 0.95 || d > 1.50) badDist++;
        // After 1.5s in active chat, both must face each other
        if (now - it.activeAt > 1.5) {
          const abx = (b.x - a.x) / d, abz = (b.z - a.z) / d;
          const dotA = Math.sin(a.yaw) * abx + Math.cos(a.yaw) * abz;
          const dotB = -(Math.sin(b.yaw) * abx + Math.cos(b.yaw) * abz);
          if (dotA < 0.65 || dotB < 0.65) badFacing++;
        }
        if (it.members.filter((m) => m.w.clip === 'Talk').length > 1) bothTalk++;
        if (!activeMap.has(it.id)) {
          activeMap.set(it.id, it);
          seenChats++;
          for (const m of it.members) {
            const le = lastEnd.get(m.w.id);
            if (le !== undefined && now - le < INTERACT_COOLDOWN - 0.1) badCd++;
          }
        }
      }
      for (const [id, it] of activeMap) {
        if (it.done) {
          for (const m of it.members) lastEnd.set(m.w.id, now);
          activeMap.delete(id);
        }
      }
    }

    assert.ok(seenChats >= 3, `expected >= 3 meetings, got ${seenChats}`);
    assert.ok(maxBusy <= 3, `max concurrent interacting must be <= floor(9/3)=3, got ${maxBusy}`);
    assert.equal(badDist, 0, 'meeting center distance must stay in 1.0-1.4m');
    assert.equal(badFacing, 0, 'interacting NPCs must face each other');
    assert.equal(bothTalk, 0, 'Talk turns must alternate');
    assert.equal(badCd, 0, 'per-NPC cooldown must be >= 40s');
  });
});

describe('nobody gets stuck at the ends of a route', () => {
  const stop = (x, z) => ({ x, y: 0, z, dwell: 2, dwellMax: 3 });
  for (const loop of [true, false]) {
    for (const dir of [1, -1]) {
      it(`${loop ? 'loop' : 'there-and-back'} route, direction ${dir}: visits every stop again and again`, () => {
        const route = buildRoute({ id: 'r', loop, speed: 1, waypoints: [stop(0, 0), stop(6, 0), stop(6, 6)] });
        const w = createWalkerState({ id: 'a', x: 0, y: 0, z: 0, route, seed: 3 });
        w.dir = dir;
        const visits = [0, 0, 0];
        let resting = false;
        for (let t = 0; t < 300; t += 0.05) {
          stepWalker(w, 0.05, { isWalkable: (x, y) => y });
          if (w.dwell > 0 && !resting) visits[route.pts.findIndex((p) => Math.hypot(p.x - w.x, p.z - w.z) < 0.7)]++;
          resting = w.dwell > 0;
        }
        assert.ok(Math.min(...visits) >= 4, `visits per stop: ${visits}`);
      });
    }
  }

  it('someone shut in for a while walks on once the way is free', () => {
    const route = buildRoute({ id: 'r', loop: false, speed: 1, waypoints: [stop(0, 0), stop(8, 0)] });
    const w = createWalkerState({ id: 'a', x: 0, y: 0, z: 0, route, seed: 5 });
    let open = false;
    const isWalkable = (x, y, z) => (open || Math.hypot(x, z) < 0.05 ? y : null);
    for (let t = 0; t < 120; t += 0.05) stepWalker(w, 0.05, { isWalkable });
    open = true;
    let far = 0;
    for (let t = 0; t < 120; t += 0.05) { stepWalker(w, 0.05, { isWalkable }); far = Math.max(far, w.x); }
    assert.ok(far > 7, `got as far as ${far.toFixed(1)} m`);
  });
});

describe('feet do not slide', () => {
  it('one step of the legs covers the ground walked in that time, at a natural pace', () => {
    for (const v of [0.6, 0.8, 0.95, 1.12]) {
      const g = gaitFor(v, 1.72);
      const stepsPerSecond = g.rate / Math.PI;
      assert.ok(Math.abs(stepsPerSecond * g.step - v) < 1e-6);
      assert.ok(stepsPerSecond > 1.2 && stepsPerSecond < 2.4, `${v} m/s: ${stepsPerSecond.toFixed(2)} steps/s`);
    }
    assert.equal(gaitFor(0).blend, 0);
    assert.equal(gaitFor(0).rate, 0);
  });
});
