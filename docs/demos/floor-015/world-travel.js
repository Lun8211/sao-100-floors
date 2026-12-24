// ai_assisted: true · human_reviewed: false
// S29 travel on this floor: the map's "傳送", shop shortcuts and the safe place to come back to.
// Core places open after one visit (S13); the outer ring is open to everyone, as the player asked for.
import { createTravel, allOpen } from '../../shared/travel/travel.js';
import { LANDMARKS } from './world-data.js';

const CALM_SECONDS = 8, NEAR = 14;

export function createFloorTravel(engine) {
  const all = allOpen(location.search);
  const shade = document.createElement('div');
  shade.setAttribute('aria-hidden', 'true');
  shade.style.cssText = 'position:fixed;inset:0;background:#05080c;opacity:0;pointer-events:none;z-index:35;display:none';
  document.body.append(shade);

  let trip = null, count = 0, shown = 0, resumeTo = null, resumeLeft = 0, from = [0, 0], nextLook = 0;
  const explored = (lm) => lm.disc || lm.zone === 'brinehold' || (engine.exploration?.canTravelToLocal?.(lm.zone) ?? false);
  const at = () => [engine.playerPos.x, engine.playerPos.z];
  // The outer ring joins LANDMARKS once it has loaded, so the stones are gathered again when the list grows
  const travel = () => {
    const places = Object.values(LANDMARKS);
    if (trip && (places.length === count || trip.moving)) return trip;
    count = places.length;
    trip = createTravel({
      all,
      texts: { remembered: (name) => `已記錄傳送點：${name}`, unknown: '還沒親自到過這裡，走到一次後才能傳送' },
      stones: places.map((lm) => ({ id: lm.id, name: lm.name, stone: [lm.x, lm.z], arrive: [lm.x, lm.z], open: true, always: !!lm.disc, gate: lm.id === 'plaza' ? lm.name : undefined })),
      at,
      unlocked: (p) => explored(LANDMARKS[p.id]),
      busy: () => (engine.burst?.cutting ? 'busy' : engine.elapsed - engine.lastFoeAt < CALM_SECONDS ? 'combat' : ''),
      move: (p) => { engine.teleportTo(p.id); engine._updateCamera?.(0.016); }
    });
    return trip;
  };

  return {
    get moving() { return !!trip?.moving; },
    canGo(id) { const lm = LANDMARKS[id]; return !!lm && (all || explored(lm)); },
    /** '' when the trip starts, otherwise the reason to show. */
    request: (id) => travel().request(id),
    /** Puts the player back at the place the save names, as soon as that place exists. */
    resume(id) { if (id && id !== 'plaza') { resumeTo = id; resumeLeft = 20; from = at(); } },
    step(dt) {
      const t = travel();
      if (resumeTo) {
        resumeLeft -= dt;
        const lm = LANDMARKS[resumeTo], moved = Math.hypot(at()[0] - from[0], at()[1] - from[1]) > 6;
        if (moved || resumeLeft <= 0) resumeTo = null;
        else if (lm && !t.moving) {
          if (!t.request(resumeTo)) engine.cb.onToast?.(`已回到上次停留的安全據點「${lm.name}」。`, 'good');
          resumeTo = null;
        }
      }
      const before = t.view().notice;
      t.step(dt);
      const { dark, notice } = t.view();
      if (notice && notice !== before) engine.cb.onToast?.(notice, 'good');
      if (dark !== shown) { shown = dark; shade.style.display = dark > 0 ? 'block' : 'none'; shade.style.opacity = dark; }
      if (engine.elapsed >= nextLook && !resumeTo && !t.moving) {
        nextLook = engine.elapsed + 2;
        const [x, z] = at();
        const here = engine.currentSurface?.safe && Object.values(LANDMARKS).find((lm) => lm.safe && Math.hypot(lm.x - x, lm.z - z) < NEAR);
        if (here && here.id !== engine.state.safePoint) engine.rememberSafePoint(here.id);
      }
    },
    dispose() { shade.remove(); }
  };
}
