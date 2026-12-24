// ai_assisted: true · human_reviewed: false
// The shared combat modules as this floor uses them, for both the world and the boss arena:
// S32 feel (hit-stop, camera shake, phone buzz), S43 ground warnings, S26 ailments, S27 burst cut-in.
import * as THREE from 'three';
import { createFeel, hitStop, browserVibrate, EVENTS } from '../../shared/feel/feel.js';
import { createGroundWarn } from '../../shared/ground-warn/ground-warn.js';
import { createStatus } from '../../shared/status/status.js';
import { createCinema, prefersReducedMotion } from '../../shared/burst/burst-cinema.js';
import { createBurstOverlay } from '../../shared/burst/burst-overlay.js';

const STEP = 1 / 60;
const FEEL_EVENTS = { ...EVENTS, parry: { trauma: 0.5, punch: 2, buzz: 'crit' }, quake: { trauma: 0.85, punch: 0, buzz: 'slam' } };

export function createCombatFeel({ limits, still = prefersReducedMotion() } = {}) {
  const feel = createFeel({ vibrate: browserVibrate(), reducedMotion: still, events: FEEL_EVENTS, limits });
  let baseFov = null;
  return {
    /** A landed blow. Returns the pause in seconds (shared rule: 3 frames, 6 for a strong one). */
    land(hit = {}) {
      feel.landed(hit);
      return hitStop({ ...hit, skill: hit.skill || hit.burst }) * STEP;
    },
    emit: (name) => feel.emit(name),
    setStill: (on) => feel.setReducedMotion(on || prefersReducedMotion()),
    clear: () => feel.clear(),
    /** Call once the camera has its place for this frame. */
    apply(camera, dt, hold = false) {
      const v = feel.step(dt, hold);
      camera.position.x += v.x; camera.position.y += v.y; camera.position.z += v.z;
      if (v.roll) camera.rotateZ(v.roll);
      baseFov ??= camera.fov;
      const fov = baseFov - v.fov;
      if (Math.abs(camera.fov - fov) > 1e-3) { camera.fov = fov; camera.updateProjectionMatrix(); }
    }
  };
}

/** `count` reusable warnings, one per attacker at a time. The drawn edge is exactly the area that hits. */
export function createWarnings({ scene, count = 2, still = prefersReducedMotion(), color }) {
  const slots = Array.from({ length: count }, () => ({
    who: null, warn: createGroundWarn({ THREE, scene, overGround: true, calm: still, ...(color ? { color } : {}) })
  }));
  const of = (who) => slots.find((s) => s.who === who && s.warn.active);
  return {
    show(who, area) {
      const slot = of(who) || slots.find((s) => !s.warn.active) || slots[0];
      slot.who = who;
      slot.warn.show(area);
    },
    progress: (who, k) => of(who)?.warn.progress(k),
    land: (who) => of(who)?.warn.land(),
    cancel: (who) => of(who)?.warn.cancel(),
    covers: (who, x, z) => of(who)?.warn.covers(x, z) ?? false,
    /** Drops every warning whose attacker is no longer winding up. */
    sweep(stillWinding) { for (const s of slots) if (s.warn.active && !stillWinding(s.who)) s.warn.cancel(); },
    update(dt) { for (const s of slots) s.warn.update(dt); },
    clear() { for (const s of slots) { s.warn.hide(); s.who = null; } },
    dispose() { for (const s of slots) s.warn.dispose(); }
  };
}

/** Ailments of this floor: boss.md gives Crassus's saw claw a bleeding cut. Numbers come from systems/stats (S16). */
export function createAilments({ vitals, rules, lang = () => 'zh' }) {
  const r = rules?.status_effects?.find((s) => s.id === 'bleed');
  const seconds = r?.duration_s ?? 20, every = r?.tick_s ?? 2, percent = Math.abs(r?.hp_per_tick_ratio ?? 0.005);
  const status = createStatus({
    vitals,
    kinds: { bleed: { name: '出血', glyph: '血', seconds, every, percent, text: '每秒失去少量 HP，一段時間後自行止血' } },
    casts: { saw_sweep: { bleed: 1 } }
  });
  return Object.assign(status, {
    chips: () => status.view().map((s) => ({ ...s, name: lang() === 'en' ? 'Bleeding' : s.name }))
  });
}

/** The cut-in before a burst skill. The floor freezes the fight and moves the camera while `cutting`. */
export function createBurst({ lang = () => 'zh', still = prefersReducedMotion(), zIndex = 30 } = {}) {
  const make = (calm) => createCinema({
    calm,
    name: (s) => (lang() === 'en' ? s.en : s.name),
    reading: (s) => (lang() === 'en' ? s.name : s.en)
  });
  let calm = still, cinema = make(calm), overlay = null, clock = 0;
  return {
    get cutting() { return cinema.cutting; },
    start(skill, color) {
      overlay ??= createBurstOverlay({ zIndex });
      clock = 0;
      cinema.start(skill, color);
    },
    /** Returns the skill on the frame its cut-in ends. */
    update(dt) {
      let ready = null;
      for (clock = Math.min(clock + dt, 0.1); clock >= STEP; clock -= STEP) ready = cinema.step() || ready;
      overlay?.render(cinema.view());
      return ready;
    },
    hit: (last) => cinema.hit(last),
    end: () => cinema.end(),
    hide: () => overlay?.render(null),
    clear() { cinema.clear(); overlay?.render(null); },
    setStill(on) { on ||= prefersReducedMotion(); if (on !== calm) { calm = on; if (!cinema.cutting) cinema = make(calm); } },
    dispose() { cinema.clear(); overlay?.destroy?.(); overlay = null; }
  };
}
