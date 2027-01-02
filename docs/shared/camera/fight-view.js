// Fight camera: keeps the hero and a large foe (or the part of it that attacks) in the part of the picture the interface leaves free.
// It stands behind the hero, tries a fixed list of angles and distances, takes the one with the fewest faults and widens the lens only
// when there is no room to step back. The player's own turns always win; the camera takes over again a while after the last one.
// The way of choosing comes from the floor 1 boss room. Pure math on {x,y,z}; no three.js import. Yaw and pitch as in follow-camera.js.
import { castShapes, clearDistance } from './follow-camera.js';

export const DEFAULTS = Object.freeze({
  lens: 60,          // vertical field of view in degrees when there is room
  widest: 76,        // and at most
  height: 1.5,       // the arm turns around this height above the hero's feet
  turns: [0, 0.2, -0.2, 0.45, -0.45, 0.8, -0.8, 1.2, -1.2],   // to the side of "behind the hero, facing the foe" (rad)
  tilts: [0.2, 0.1, 0.32, 0.46],                               // arm pitch (rad), best first
  arms: [5.5, 7, 9, 11.5, 14],                                 // arm length (m), best first
  minArm: 1.6,
  near: 0.6,         // no thin thing within this many metres of the camera, if possible
  perFrame: 18,      // candidates looked at per frame; a whole round takes a few frames
  hold: 3.5,         // seconds the camera is left alone after the player turned it
  turnRate: 3.4, turnMost: 2.3,   // 1/s and rad/s
  jump: 3,           // a hero who moves further than this in one frame was put there: start over
});

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, x)));
const FREE = { left: -0.92, right: 0.92, top: 0.8, bottom: -0.8 };

/**
 * Direction to look from `eye` so that every point is centred in its free part. groups: [{points:[{x,y,z}], free}], later ones win
 * when not everything fits. tanV: tangent of half the vertical field of view. Returns yaw and pitch of the line of sight and,
 * for each group, whether it fell outside.
 */
export function aimAt(eye, groups, tanV, aspect) {
  const tanH = tanV * aspect;
  let mx = 0, mz = 0;
  for (const g of groups) for (const p of g.points) { const x = p.x - eye.x, z = p.z - eye.z, d = Math.hypot(x, z) || 1; mx += x / d; mz += z / d; }
  const mid = Math.atan2(mx, mz);
  let lo = Infinity, hi = -Infinity;
  const sides = groups.map((g) => {
    let a = Infinity, b = -Infinity; const f = g.free ?? FREE;
    for (const p of g.points) { const w = wrap(Math.atan2(p.x - eye.x, p.z - eye.z) - mid); a = Math.min(a, w); b = Math.max(b, w); }
    // Larger angles are further left in the picture.
    const from = b + Math.atan(f.left * tanH), to = a + Math.atan(f.right * tanH);
    lo = Math.min(lo, a); hi = Math.max(hi, b);
    return [from, to];
  });
  let turn = (lo + hi) / 2;
  for (const [from, to] of sides) turn = clamp(turn, from, to);
  const yaw = mid + turn, s = Math.sin(yaw), c = Math.cos(yaw);
  lo = Infinity; hi = -Infinity;
  const ups = groups.map((g) => {
    let a = Infinity, b = -Infinity; const f = g.free ?? FREE;
    for (const p of g.points) { const e = Math.atan2(p.y - eye.y, Math.max(0.05, (p.x - eye.x) * s + (p.z - eye.z) * c)); a = Math.min(a, e); b = Math.max(b, e); }
    const from = b - Math.atan(f.top * tanV), to = a - Math.atan(f.bottom * tanV);
    lo = Math.min(lo, from); hi = Math.max(hi, to);
    return [from, to];
  });
  let pitch = (lo + hi) / 2;
  for (const [from, to] of ups) pitch = clamp(pitch, from, to);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const lost = groups.map((g) => {
    const f = g.free ?? FREE;
    return g.points.some((p) => {
      const x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z, flat = x * s + z * c, depth = flat * cp + y * sp;
      if (depth < 0.3) return true;
      const up = (y * cp - flat * sp) / (depth * tanV), side = (z * s - x * c) / (depth * tanH);
      return up > f.top + 0.02 || up < f.bottom - 0.02 || side > f.right + 0.02 || side < f.left - 0.02;
    });
  });
  return { yaw, pitch, lost };
}

/** Smallest lens between base and widest that shows as many of the groups as the widest one does; the later groups count first. */
export function lensFor(eye, groups, base, widest, aspect, tries = 5) {
  const fits = (t, from) => { const { lost } = aimAt(eye, groups, t, aspect); for (let i = from; i < lost.length; i++) if (lost[i]) return false; return true; };
  if (fits(base, 0)) return base;
  let from = 0;
  while (from < groups.length && !fits(widest, from)) from++;
  if (from === groups.length) return widest;
  if (from && fits(base, from)) return base;
  let a = base, b = widest;
  for (let i = 0; i < tries; i++) { const m = (a + b) / 2; if (fits(m, from)) b = m; else a = m; }
  return b;
}

/**
 * shapes: what stops the camera, as for clearDistance ({cast, boxes, capsules, bodies}).
 * thin: capsules the camera may pass because they dissolve (see-through.js); views through them are only taken when there is no better one.
 */
export function createFightView({ shapes = {}, thin = [], ...options } = {}) {
  const o = { ...DEFAULTS, ...options }, base = Math.tan(o.lens * Math.PI / 360), widest = Math.tan(o.widest * Math.PI / 360);
  const plans = [];
  o.turns.forEach((turn) => o.tilts.forEach((tilt, j) => o.arms.forEach((arm, k) => plans.push({ turn, tilt, arm, cost: Math.abs(turn) * 0.7 + j * 0.12 + k * 0.1 }))));
  plans.sort((a, b) => a.cost - b.cost);
  let s = null, plan = plans[0], round = null, left = 0;
  const pivotOf = (hero) => ({ x: hero.x, y: hero.y + o.height, z: hero.z });
  const place = (pivot, yaw, pitch, want) => {
    const cp = Math.cos(pitch), dir = { x: Math.sin(yaw) * cp, y: Math.sin(pitch), z: Math.cos(yaw) * cp };
    const arm = clearDistance(pivot, dir, want, { minDistance: o.minArm, probeRadius: 0.3, ...shapes });
    return { arm, eye: { x: pivot.x + dir.x * arm, y: pivot.y + dir.y * arm, z: pivot.z + dir.z * arm } };
  };
  const crossed = (eye, p) => {
    const x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z, far = Math.hypot(x, y, z) || 1;
    return castShapes(eye, { x: x / far, y: y / far, z: z / far }, far, { capsules: thin }) < far;
  };
  const beside = (eye) => thin.some((c) => eye.y < c.b.y + c.radius && Math.hypot(eye.x - c.a.x, eye.z - c.a.z) < c.radius + o.near);
  const weigh = (p, hero, behind, groups, aspect, zoom) => {
    const { arm, eye } = place(pivotOf(hero), behind + p.turn, p.tilt, p.arm * zoom);
    const lens = lensFor(eye, groups, base, widest, aspect, 3), { lost } = aimAt(eye, groups, lens, aspect);
    let bad = p.cost + (lens - base) * 2.5 + Math.max(0, 4.5 - arm) * 0.3 + (p === plan ? 0 : 0.18);
    groups.forEach((g, i) => { if (lost[i]) bad += g.worth ?? 1; if (g.clear && crossed(eye, g.points[0])) bad += g.clear; });
    return beside(eye) ? bad + 2 : bad;
  };
  return {
    get state() { return s; },
    get plan() { return plan; },
    /** Seconds left in which the player's own direction holds. */
    get held() { return left; },
    reset() { s = null; round = null; left = 0; },
    /**
     * Once per frame. hero: feet {x,y,z}; foe: what to face; groups as for aimAt, each with `worth` (cost of losing it) and `clear`
     * (cost of a thin thing in front of its first point); the hero's group last.
     * yaw and pitch: where the arm is to start when there is no view yet. turned: {yaw,pitch} the player turned the arm since the last
     * frame, holding: true while a finger is still down. zoom: factor on the arm length.
     * Returns {position, yaw, pitch (of the arm), look:{yaw,pitch}, lens (degrees)}.
     */
    update({ hero, foe, groups, aspect, dt, yaw, pitch = o.tilts[0], turned = null, holding = false, zoom = 1 }) {
      const behind = Math.atan2(hero.x - foe.x, hero.z - foe.z);
      if (s && Math.hypot(hero.x - s.hero.x, hero.z - s.hero.z) > o.jump) this.reset();
      const first = !s;
      if (first) { s = { yaw: yaw ?? behind, pitch, arm: o.arms[0], tan: base, look: null, hero: { ...hero } }; plan = plans[0]; }
      s.hero.x = hero.x; s.hero.y = hero.y; s.hero.z = hero.z;
      // A round of candidates; the first one is looked at in one go.
      for (let n = first ? plans.length : o.perFrame; n > 0; n--) {
        round ??= { at: 0, best: null, least: Infinity };
        const p = plans[round.at++], bad = p.cost < round.least ? weigh(p, hero, behind, groups, aspect, zoom) : Infinity;
        if (bad < round.least) { round.least = bad; round.best = p; }
        if (round.at === plans.length) { plan = round.best; round = null; }
      }
      const own = !first && turned && (turned.yaw || turned.pitch);
      if (own || holding) left = o.hold; else left = Math.max(0, left - dt);
      const step = (gap, rate, most) => clamp(gap * -Math.expm1(-rate * dt), -most * dt, most * dt);
      if (own) { s.yaw = wrap(s.yaw + turned.yaw); s.pitch = clamp(s.pitch + turned.pitch, -0.05, 1.2); }
      if (!left) {
        s.yaw = wrap(s.yaw + step(wrap(behind + plan.turn - s.yaw), o.turnRate, o.turnMost));
        s.pitch += step(plan.tilt - s.pitch, 3, 0.8);
      }
      const pivot = pivotOf(hero), want = plan.arm * zoom, free = place(pivot, s.yaw, s.pitch, Math.max(want, s.arm));
      // Let out slowly and pulled in ahead of what the turn is going to meet, so that a wall or the foe does not make it jump;
      // what is in the way right now still counts at once.
      let room = free.arm;
      const gap = left ? 0 : wrap(behind + plan.turn - s.yaw);
      for (const d of [0.2, 0.4, 0.6]) if (Math.abs(gap) > d) room = Math.min(room, place(pivot, s.yaw + Math.sign(gap) * d, s.pitch, want).arm);
      room = Math.min(room, want);
      s.arm = first ? Math.min(free.arm, want) : Math.min(free.arm, s.arm + (room < s.arm ? step(room - s.arm, 9, 18) : step(room - s.arm, 3, 9)));
      const at = place(pivot, s.yaw, s.pitch, s.arm), eye = at.eye; s.arm = at.arm;
      const lens = left ? s.tan : lensFor(eye, groups, base, widest, aspect);
      s.tan = first ? lens : s.tan + step(lens - s.tan, 5, 0.6);
      // While the player's direction holds, the hero stays where he is in the picture; otherwise everything is framed.
      const toHero = { yaw: Math.atan2(pivot.x - eye.x, pivot.z - eye.z), pitch: Math.atan2(pivot.y - eye.y, Math.hypot(pivot.x - eye.x, pivot.z - eye.z)) };
      if (left && s.look) { s.look.yaw = toHero.yaw + s.off.yaw; s.look.pitch = toHero.pitch + s.off.pitch; }
      else {
        const a = aimAt(eye, groups, s.tan, aspect), off = { yaw: wrap(a.yaw - toHero.yaw), pitch: a.pitch - toHero.pitch };
        if (s.look) { s.off.yaw += step(wrap(off.yaw - s.off.yaw), 9, 2.4); s.off.pitch += step(off.pitch - s.off.pitch, 9, 2.4); } else s.off = off;
        s.look = { yaw: toHero.yaw + s.off.yaw, pitch: toHero.pitch + s.off.pitch };
      }
      return { position: eye, yaw: s.yaw, pitch: s.pitch, look: s.look, lens: Math.atan(s.tan) * 360 / Math.PI };
    },
  };
}
