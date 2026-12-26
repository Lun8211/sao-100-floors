// ai_assisted: true · human_reviewed: false
// Verification tests for all 53 named outer-disc resident routes (N3), 8 unrigged entries (N2),
// and graceful stationary fallback when NPC_DEFS gains an unknown NPC (N5/N7).

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createNpcRegistry } from './npc-walk.js';
import { NAMED_ROUTES, UNRIGGED_NAMED_IDS, resolveNamedRoute } from './npc-routes.js';
import { createCoreNpcLife, CORE_SCHEDULES, getCorePeriodKey } from './npc-core.js';
import { FOLK } from './disc/story.js';

describe('N2/N3/N5/N7 named & core NPC route integrity', () => {
  it('covers all 53 FOLK residents with zero missing and zero extra entries, every stop carrying a why', () => {
    const folkIds = Object.keys(FOLK);
    const routeIds = Object.keys(NAMED_ROUTES);
    assert.equal(folkIds.length, 53);
    assert.equal(routeIds.length, 53, 'NAMED_ROUTES must match all 53 FOLK exactly');

    for (const id of folkIds) {
      const entry = NAMED_ROUTES[id];
      assert.ok(entry, `missing NAMED_ROUTES entry for ${id}`);
      assert.equal(entry.name, FOLK[id][0], `name mismatch for ${id}`);
      assert.equal(entry.look, FOLK[id][2], `look mismatch for ${id}`);
      if (UNRIGGED_NAMED_IDS.includes(id)) {
        assert.equal(entry.stationary, true, `${id} has no skeleton and must be stationary`);
        assert.equal(entry.reason, 'no_skeleton');
        assert.ok(Array.isArray(entry.lookTargets) && entry.lookTargets.length >= 2 && entry.lookTargets.length <= 4, `${id} must have 2-4 look targets`);
        for (const lt of entry.lookTargets) {
          assert.ok(typeof lt.why === 'string' && lt.why.trim().length >= 6, `${id} lookTarget must have non-empty why`);
        }
      } else {
        assert.ok(!entry.stationary, `${id} is rigged and should have a walking route`);
        assert.ok(Array.isArray(entry.stops) && entry.stops.length >= 3 && entry.stops.length <= 6, `${id} must have 3-6 stops`);
        for (const st of entry.stops) {
          assert.ok(typeof st.why === 'string' && st.why.trim().length >= 6, `${id} stop must have non-empty why`);
        }
      }
    }
    for (const id of routeIds) {
      assert.ok(FOLK[id], `extra NAMED_ROUTES entry not in FOLK: ${id}`);
    }
  });

  it('resolves all 8 unrigged named residents as stationary with 0 displacement', () => {
    assert.equal(UNRIGGED_NAMED_IDS.length, 8);
    for (const id of UNRIGGED_NAMED_IDS) {
      const res = resolveNamedRoute(id, { x: 100, y: 30, z: 100, ry: 0.4 }, { worldProps: [], isWalkable: () => 30 });
      assert.equal(res.stationary, true, `${id} must resolve stationary`);
      assert.equal(res.route, null, `${id} must have null route`);
      assert.ok(res.lookTargets.length >= 2);
    }
  });

  it('handles an unknown extra NPC in NPC_DEFS gracefully without throwing, keeping it stationary', () => {
    const reg = createNpcRegistry();
    const mkMesh = (x, y, z) => ({
      position: { x, y, z, set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; } },
      rotation: { y: 0.3 }, visible: true, userData: {}, add() {}
    });
    const extraDef = { id: 'future_guest_npc', name: '未知旅人', x: -81, z: -3, rotY: 0.3 };
    const ivoDef = { id: 'ivo', name: '伊沃', x: -50, z: 9, rotY: -1.75 };
    const nerysDef = { id: 'nerys', name: '妮莉絲', x: -86.5, z: 19.5, rotY: 2.7 };
    const engine = {
      npcs: [extraDef, ivoDef, nerysDef].map((d) => ({ def: { ...d }, mesh: mkMesh(d.x, 32, d.z), y: 32, rig: d.id !== 'future_guest_npc' ? { update() {} } : null, glbVisual: null })),
      interactables: [],
      playerPos: { x: -80, y: 32, z: 0 },
      talkingNpcId: null,
      aincradClock: { time: { hours: 10 } },
      tidePhase: { id: 'low_tide' },
      waterY: 0.2,
      elapsed: 0,
      qualityMode: 'balanced',
      _resolveHorizontalColliders: (x, z) => ({ x, z })
    };
    const core = createCoreNpcLife(engine, { registry: reg, getWalkableHeight: () => 32 });
    for (let i = 0; i < 120; i++) {
      engine.elapsed = i * 0.05;
      core.update(0.05);
    }
    const guest = engine.npcs[0];
    assert.equal(guest.def.x, -81, 'unknown NPC x must remain unchanged');
    assert.equal(guest.def.z, -3, 'unknown NPC z must remain unchanged');
    assert.equal(engine.npcs[1].def.x, -50, 'Ivo must stay stationary');
    assert.equal(engine.npcs[2].def.x, -86.5, 'Nerys must stay stationary');
    assert.equal(engine.npcs[2]._radius, 0.80, 'Nerys halberd radius must be 0.80m');
  });

  it('couples Heinz & Lotti schedules to tide phases and Marta/Klaus/Tobias to 4 clock periods', () => {
    for (const id of ['heinz', 'lotti']) {
      assert.equal(CORE_SCHEDULES[id].driver, 'tide');
      for (const ph of ['ebbing_drain', 'low_tide', 'rising_surge', 'high_tide']) {
        assert.equal(getCorePeriodKey(id, { tidePhaseId: ph }), ph);
        assert.ok(CORE_SCHEDULES[id].periods[ph].length >= 3);
      }
    }
    for (const id of ['marta', 'klaus', 'tobias']) {
      assert.equal(CORE_SCHEDULES[id].driver, 'clock');
      for (const pd of ['morning', 'afternoon', 'evening', 'night']) {
        assert.ok(CORE_SCHEDULES[id].periods[pd].length >= 3);
      }
    }
  });
});
