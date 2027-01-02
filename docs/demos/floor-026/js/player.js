// You: the shared character, walking on the hill, and the camera behind them.
import * as THREE from 'three';
import { createFollowCamera } from '../../../shared/camera/follow-camera.js';
import { groundAt, pits, clamp, mix, smooth, distanceTo, southPath } from './land.js';
import { START, WALK_LIMIT } from './map.js';
import { TOWN } from './town-plan.js';
import { createStick } from './touch.js';
import { createHold } from './hold.js';

const TALL = 1.52, EYES = 1.05, VIEW = 52; // how high the camera looks from, standing and sitting
const LEAN = -.15, SINK = .075; // the sitting pose, leaned back until it rests on the bark
const HEAVES = [[.95, 2.15, .85], [2.45, 3.95, 1]], LETS_GO = 4.15; // pulling Burr: seconds from, to, and how hard; and when you give up
const LIFTS = { kneel: .05, take: 1.0, rise: 1.75, up: 2.5, done: 3.1 }, BY = .50; // picking the lamb up: seconds, and how near you kneel
const LAYS = { kneel: .05, take: .75, down: 2.2, rise: 2.4, done: 3.2 }; // the same for setting it down in front of somebody
export const WALK = 2.1, RUN = 5.2, LADEN = 3.7; // metres a second; LADEN: running with a lamb on your shoulders. The town is 8 minutes from the tree on foot.
const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run' };
const typing = e => [e.target, document.activeElement].some(n => n && (/^(INPUT|TEXTAREA|SELECT)$/.test(n.tagName) || n.isContentEditable));

/** town: what stops you there (town-solid.js). */
export function createPlayer({ canvas, camera, solid, town, tall = [], still = { matches: false }, onEdge, onKey, onStep, onFall }) {
  const body = new THREE.Group(); body.rotation.order = 'YXZ';
  const held = new Set(), at = new THREE.Vector3(START[0], groundAt(START[0], -START[1]), -START[1]);
  let avatar = null, yaw = 0, pitch = .16, heading = Math.PI, speed = 0, phase = 0, on = false, drag = null, zoom = 4.6, want = 4.6, walked = 0, bank = 0, rest = null, low = 0, wide = 0;
  const cast = (o, d, far) => { // stop where the camera arm would enter the hill or a house
    const wall = town.cast(o, d, far); far = Math.min(far, wall);
    for (let t = .4; t <= far; t += .4) if (o.y + d.y * t < groundAt(o.x + d.x * t, o.z + d.z * t) + .32 + (hole && hole.k(o.x + d.x * t, o.z + d.z * t) > .4 ? .45 : 0)) return Math.max(.3, t - .4);
    return wall;
  };
  let drop = null, dazed = 0, climb = null, hole = null; // falling, getting your breath back, climbing out, and the hole you are in
  let regard = null; // turning toward somebody you talk with, and the view easing to the side so you don't stand in front of them
  let tug = null, hold = null; // pulling Burr by the ruff, and what moves your arms while you do
  let closer = null; // the view has come nearer, to show something small: { was, x, z }
  let load = null, top = 0; // the lamb on your shoulders: { what, time, busy: still picking it up, down: seconds since you began to put it down }; and how long ago you climbed out
  const follow = createFollowCamera({ distance: zoom, height: TALL, follow: 14, cast, capsules: tall });
  const stick = createStick(canvas), stop = () => { held.clear(); stick.still(); drag = null; canvas.classList.remove('dragging'); };
  const listen = [
    [window, 'keydown', e => { const k = KEYS[e.code]; if (on && !typing(e) && !e.isComposing && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && onKey?.(e.code, k)) { e.preventDefault(); if (!k) return; } if (!on || !k || typing(e) || e.isComposing || e.metaKey || e.ctrlKey || e.altKey) return; held.add(k); e.preventDefault(); }],
    [window, 'keyup', e => { const k = KEYS[e.code]; if (k) held.delete(k); if (e.key === 'Meta') held.clear(); }], // a Mac never says that a key was let go while Cmd was down
    [window, 'blur', stop],
    [document, 'visibilitychange', () => document.hidden && stop()],
    [canvas, 'pointerdown', e => { if (!on || e.button > 0 || e.ctrlKey) return; if (!rest && !climb && stick.down(e)) { canvas.setPointerCapture(e.pointerId); canvas.focus({ preventScroll: true }); return; } if (drag) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); canvas.classList.add('dragging'); canvas.focus({ preventScroll: true }); }],
    [canvas, 'pointermove', e => { if (stick.move(e)) return; if (!drag || drag.id !== e.pointerId) return; if (e.pointerType === 'mouse' && !e.buttons) { drag = null; canvas.classList.remove('dragging'); return; } yaw -= (e.clientX - drag.x) * .0045; pitch = clamp(pitch + (e.clientY - drag.y) * .0035, rest ? -1.3 : -.42, 1.1); if (rest?.swing) { rest.swing = null; rest.eyes = true; } if (tug) tug.swing = null; if (climb) climb.swing = null; if (load) load.swing = null; if (regard) regard.swing = 0; drag.x = e.clientX; drag.y = e.clientY; }],
    [canvas, 'pointerup', e => { if (stick.up(e) || drag?.id !== e.pointerId) return; drag = null; canvas.classList.remove('dragging'); }],
    [canvas, 'pointercancel', e => { if (stick.up(e) || drag?.id !== e.pointerId) return; drag = null; canvas.classList.remove('dragging'); }],
    [canvas, 'wheel', e => { if (!on) return; e.preventDefault(); closer = null; if (rest) { // sitting, the wheel steps back out of your own eyes, and in again
      rest.swing = null; if (rest.eyes && e.deltaY > 0) { rest.eyes = false; want = Math.max(want, 4.6); return; } if (e.deltaY < 0 && want < 2.7) { rest.eyes = true; return; }
    }
      want = clamp(want * Math.exp(e.deltaY * .0012), 2.4, 11); }, { passive: false }],
  ];
  for (const [node, type, run, options] of listen) node.addEventListener(type, run, options);

  function blocked(x, z) {
    if (Math.hypot(x, z) < WALK_LIMIT.hill || Math.hypot(x - TOWN.x, z - TOWN.z) < WALK_LIMIT.town || (z > 0 && z < TOWN.z - 70 && distanceTo(southPath, x, z) < WALK_LIMIT.slope)) return false;
    return onEdge?.(), true;
  }
  // Through your own eyes the view is a little wider, enough to see the blossom overhead.
  function widen(dt, open) {
    const goal = open ? 1 : 0; if (wide === goal) return;
    wide = Math.abs(goal - wide) < .002 ? goal : mix(wide, goal, 1 - Math.exp(-dt * 2.2)); camera.fov = mix(VIEW, VIEW + 9, wide); camera.updateProjectionMatrix();
  }
  // While you sit: ease into the seat, lean back, and later swing the view outward.
  const ease = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
  function settle(dt, time) {
    const { spot, from, swing } = rest; rest.time += dt; let reach = rest.eyes && !rest.up ? .04 : 0;
    if (rest.up) rest.up += dt;
    // Standing up starts from wherever you had got to, even if you had only just begun to sit.
    const start = rest.up ? rest.back : from, near = rest.up ? ease(rest.up / .6) : ease(rest.time / .8), down = rest.up ? rest.back.low * (1 - near) : ease(rest.time / .9), out = spot.bark + (rest.up ? .74 : .36);
    at.x = mix(start.x, spot.out[0] * out, near); at.z = mix(start.z, -.4 + spot.out[1] * out, near); at.y = groundAt(at.x, at.z);
    heading = start.heading + Math.atan2(Math.sin(spot.facing - start.heading), Math.cos(spot.facing - start.heading)) * near;
    body.position.set(at.x, at.y - SINK * down, at.z); body.rotation.set(LEAN * down, heading, 0);
    if (swing && !rest.up) {
      const t = still.matches ? (rest.time > 1.1 ? 1 : 0) : ease((rest.time - 1.5) / 5.4); // with reduced motion it is a cut, not a swing
      yaw = swing.yaw + swing.turn * t; pitch = mix(swing.pitch, -.19, t);
      // Come closer before the trunk is in the way, so the view never jumps.
      reach = mix(mix(swing.from, 1.0, smooth(t, .08, .50)), .04, smooth(t, .48, .72));
      if (t >= 1) { rest.swing = null; rest.eyes = true; if (still.matches) follow.reset(); }
    }
    low = down; animate(dt, { speed: 0, walkPhase: phase, time, turnBank: 0, grounded: true });
    zoom = mix(zoom, want, 1 - Math.exp(-dt * 8)); follow.setOptions({ distance: reach || zoom, height: mix(TALL, EYES, low) });
    // The view sits where your eyes are, a little out from the bark.
    follow.update({ x: at.x - spot.out[0] * .06 * low, y: at.y, z: at.z - spot.out[1] * .06 * low }, yaw, pitch, dt); follow.apply(camera, body); widen(dt, rest.eyes && !rest.up);
    if (rest.up > .62) { rest = null; low = 0; body.rotation.set(0, heading, 0); pitch = clamp(pitch, -.42, 1.1); follow.setOptions({ capsules: tall, height: TALL, minDistance: .35, wallGap: .25, probeRadius: .2 }); }
  }
  // A footstep sounds when a foot of the walking figure comes down.
  const foot = new THREE.Vector3(), feet = [{ name: 'FootL', up: false }, { name: 'FootR', up: false }];
  function footfalls() {
    const bones = avatar?.bones?.byName, get = n => bones instanceof Map ? bones.get(n) : bones?.[n];
    for (const f of feet) {
      const bone = get(f.name); if (!bone) continue;
      const high = bone.getWorldPosition(foot).y - at.y; f.low = Math.min(high, (f.low ?? high) + .0003); // the lowest it has been lately
      if (high > f.low + .036) f.up = true; else if (f.up && high < f.low + .02) { f.up = false; onStep?.(at.x, at.z, speed > 3); }
    }
  }
  // The ground can fall away under you. You drop with it, get your breath back, and climb a dead root to get out.
  const inPit = () => pits.find(p => p.open && p.k(at.x, at.z) < 1 && at.y < p.floor + 2.6);
  function fall(dt, time) {
    drop.v += 9.81 * dt; at.y -= drop.v * dt; at.x += drop.x * dt; at.z += drop.z * dt;
    drop.t += dt; const p = pits.find(q => q.open && q.k(at.x, at.z) < 1.05); if (p) { drop.k ??= Math.max(.78, p.k(at.x, at.z)); keepIn(p, mix(drop.k, .78, smooth(drop.t, 0, .85))); }
    const g = groundAt(at.x, at.z);
    if (at.y <= g) { const hard = drop.v > 6; at.y = g; drop = null; if (hard) { dazed = 1.5; avatar?.playAction('LandHard', { fadeIn: .05, duration: 1.3 }); onFall?.(); } else avatar?.setEmote(null, { fadeIn: .15 }); }
    speed = 0; pose(dt, time, true);
  }
  function keepIn(p, most = .78) { const k = p.k(at.x, at.z); if (k > most) { const f = 1 - (k - most) / k; at.x = p.x + (at.x - p.x) * f; at.z = p.z + (at.z - p.z) * f; } }
  // ---- The lamb across your shoulders ----
  const sides = { L: new THREE.Vector3(), R: new THREE.Vector3(), N: new THREE.Vector3(), S: new THREE.Vector3() }, X = new THREE.Vector3(), U = new THREE.Vector3(), Z = new THREE.Vector3(), yoke = new THREE.Matrix4(), hands = { L: new THREE.Vector3(), R: new THREE.Vector3() }, shins = { L: new THREE.Vector3(), R: new THREE.Vector3() };
  /** Move the character on, and whatever they carry with them. */
  function animate(dt, how) {
    if (load) hold?.free(); avatar?.update(dt, how); if (!load) return;
    body.updateMatrixWorld(true); const bones = avatar?.bones?.byName, get = n => bones instanceof Map ? bones.get(n) : bones?.[n], [l, r, n, s] = ['ArmL', 'ArmR', 'Neck', 'Spine'].map(get);
    if (l && r && n && s) { sides.L.setFromMatrixPosition(l.matrixWorld); sides.R.setFromMatrixPosition(r.matrixWorld); sides.N.setFromMatrixPosition(n.matrixWorld); sides.S.setFromMatrixPosition(s.matrixWorld); }
    else { const c = Math.cos(heading), e = Math.sin(heading); sides.L.set(at.x + .17 * c, at.y + 1.38, at.z - .17 * e); sides.R.set(at.x - .17 * c, at.y + 1.38, at.z + .17 * e); sides.N.set(at.x, at.y + 1.42, at.z); sides.S.set(at.x, at.y + 1.0, at.z); } // the plain stand-in figure
    X.subVectors(sides.L, sides.R).normalize(); U.subVectors(sides.N, sides.S); U.addScaledVector(X, -U.dot(X)).normalize(); Z.crossVectors(X, U); yoke.makeBasis(X, U, Z).setPosition(sides.N);
    const { what, back } = load; let on = back ? 1 - smooth(load.time, LAYS.take, LAYS.down) : smooth(load.time, LIFTS.take, LIFTS.up);
    if (load.down !== undefined) { load.down += dt; on = 1 - smooth(load.down, .2, 1.15); if (on <= 0) { const { x, z, facing } = load.to; load = null; return what.alight(x, z, facing); } } else load.time += dt;
    if (back && on <= 0 && !load.left) { load.left = true; what.alight(back.x, back.z, back.facing); back.then?.(); }
    if (!load.left) what.ride(yoke, on), Object.assign(what, { x: mix(load.at.x, at.x, on), y: at.y + 1.3 * on, z: mix(load.at.z, at.z, on) });
    if (back) load.held = clamp((load.held ?? 0) + (load.left ? -dt * 2.6 : dt * 2.4)); else if (load.busy && hold) load.held = Math.max(load.held ?? 0, smooth(load.time, .35, LIFTS.take - .05)); else if (climb || drop || (load.down !== undefined && on < .2)) { load.held = Math.max(0, (load.held ?? 0) - dt * 3); } else load.held = Math.min(1, (load.held ?? 0) + (on > .8 ? dt * 2.4 : 0));
    if (hold && load.held > 0) { for (const k of ['L', 'R']) { hands[k].set(...what.feet[k]).applyMatrix4(yoke); shins[k].set(...what.shins[k]).transformDirection(yoke); if (on < 1) hands[k].lerp(what.grip(k, X), 1 - smooth(on, .82, 1)); } hold.shoulder(body, smooth(load.held, 0, 1), hands, load.busy, smooth(on, .85, 1), shins); }
  }
  /** How far to turn the view so that the trunk isn't in the way of it. */
  function aside() {
    const clear = off => [1, 2, 3, 4].every(d => Math.hypot(at.x + Math.sin(yaw + off) * d, at.z + .4 + Math.cos(yaw + off) * d) > tall[0].radius + .7); if (Math.hypot(at.x, at.z + .4) > 14 || clear(0)) return null;
    for (let off = .1; off < 3.2; off += .1) for (const s of [1, -1]) if (clear(off * s)) return { yaw, pitch, turn: (off + .12) * s, seconds: .9 }; return null;
  }
  function swings(dt) { const { swing } = load; if (!swing) return; swing.time = (swing.time ?? 0) + dt; const e = still.matches ? 1 : ease(swing.time / swing.seconds); yaw = swing.yaw + swing.turn * e; pitch = mix(swing.pitch, .16, e); if (e >= 1) load.swing = null; }
  /** A step of walking by yourself, on the way to where your hands are needed. */
  function steps(dt, time, x, z, far, facing) {
    const dx = x - at.x, dz = z - at.z, pace = Math.min(1.5, .5 + far * 3), on = Math.min(far, pace * dt), d = Math.hypot(dx, dz) || 1; at.x += dx / d * on; at.z += dz / d * on;
    if (load.back) for (const s of solid) { if (s === load.what || s.floor) continue; const ox = at.x - s.x, oz = at.z - s.z, o = Math.hypot(ox, oz), gap = s.r + .3; if (o < gap && o > .001) { at.x = s.x + ox / o * gap; at.z = s.z + oz / o * gap; } }
    heading += Math.atan2(Math.sin(facing - heading), Math.cos(facing - heading)) * (1 - Math.exp(-dt * 8)); at.y = groundAt(at.x, at.z); phase += pace * dt * 2.4; body.position.copy(at); body.rotation.set(0, heading, 0);
    animate(dt, { speed: .16 + pace * .12, walkPhase: phase, time, turnBank: 0, grounded: true }); footfalls(); zoom = mix(zoom, want, 1 - Math.exp(-dt * 8)); follow.setOptions({ distance: zoom, follow: 14 }); follow.update(at, yaw, pitch, dt); follow.apply(camera, body); widen(dt, false);
  }
  function lay(dt, time) { // down on one knee, and the lamb off your shoulders
    swings(dt); const { back } = load, t = load.time, to = Math.atan2(back.x - at.x, back.z - at.z), d = Math.hypot(back.stand.x - at.x, back.stand.z - at.z);
    if (!back.there && d > .04 && (back.late = (back.late ?? 0) + dt) < 5) { load.time = 0; return steps(dt, time, back.stand.x, back.stand.z, d, d > .8 ? Math.atan2(back.stand.x - at.x, back.stand.z - at.z) : to); } back.there = true;
    heading += Math.atan2(Math.sin(to - heading), Math.cos(to - heading)) * (1 - Math.exp(-dt * 8));
    if (!load.knelt && t > LAYS.kneel) { load.knelt = true; avatar?.setEmote('KneelInspect', { fadeIn: .5 }); } if (!load.rose && t > LAYS.rise) { load.rose = true; avatar?.setEmote(null, { fadeIn: .6 }); }
    speed = 0; pose(dt, time, false); if (t > LAYS.done) { hold?.free(); load = null; }
  }
  function raise(dt, time) { // down on one knee, up with the lamb
    if (load.back) return lay(dt, time); swings(dt);
    const t = load.time, dx = load.at.x - at.x, dz = load.at.z - at.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz); if (t < LIFTS.take) heading += Math.atan2(Math.sin(to - heading), Math.cos(to - heading)) * (1 - Math.exp(-dt * 8));
    load.what.faceTo(to + Math.PI / 2); // its head to your left
    if (d > BY + .01 && !load.knelt) { // a step or two to get to it
      load.time = 0; return steps(dt, time, load.at.x, load.at.z, d - BY, to);
    }
    if (!load.knelt && t > LIFTS.kneel) { load.knelt = true; avatar?.setEmote('KneelInspect', { fadeIn: .35 }); } if (!load.rose && t > LIFTS.rise) { load.rose = true; avatar?.setEmote(null, { fadeIn: .7 }); }
    if (t > LIFTS.done) load.busy = false; speed = 0; pose(dt, time, false);
  }
  /** Bring the view round behind you, or it would end up between you and the wall. */
  const behind = facing => { const turn = Math.atan2(Math.sin(facing + Math.PI - yaw), Math.cos(facing + Math.PI - yaw)); return { yaw, pitch, turn, seconds: .7 + .5 * Math.abs(turn) }; };
  function scramble(dt, time) {
    // Two steps to the root, then hand over hand, with a pause now and then to breathe. With a lamb it takes longer.
    climb.time += dt; const pull = .55 + .45 * Math.sin(climb.time * 2.1 - .8) ** 2, lip = climb.u > .86, speedUp = lip ? .16 : 1 / (climb.down ? 10 : load ? 27 : 15.5), step = dt * speedUp * (lip ? 1 : pull * 1.27); climb.u = clamp(climb.u + (climb.down ? -step : step));
    if (climb.down && climb.u < .8) hole = climb.pit;
    if (climb.swing) { const { swing } = climb, e = still.matches ? 1 : ease(climb.time / swing.seconds); yaw = swing.yaw + swing.turn * e; pitch = mix(swing.pitch, climb.down ? .46 : clamp(swing.pitch, .05, .4), e); if (e >= 1) climb.swing = null; }
    if (climb.down && climb.u <= 0) { climb = null; at.y = groundAt(at.x, at.z); avatar?.setEmote(null, { fadeIn: .35 }); speed = 0; return pose(dt, time, false); }
    const p = climb.pit.climb(climb.u), near = smooth(climb.time, 0, .9); at.x = mix(climb.from.x, p.x, near); at.y = mix(climb.from.y, p.y, near); at.z = mix(climb.from.z, p.z, near);
    heading += Math.atan2(Math.sin(p.facing - heading), Math.cos(p.facing - heading)) * (1 - Math.exp(-dt * 7));
    if (climb.u >= 1 && !climb.down) { climb = null; hole = null; top = 2; at.y = groundAt(at.x, at.z); avatar?.setEmote(null, { fadeIn: .35 }); } speed = 0; pose(dt, time, false);
  }
  // You go round to the front of him, kneel, take him by the ruff and lean back, twice. He doesn't move (stubborn.js).
  const grips = { L: new THREE.Vector3(), R: new THREE.Vector3() }, neck = new THREE.Vector3(), nape = new THREE.Vector3();
  const walksOff = () => [...held].some(k => k !== 'run') || stick.way.much > 0;
  function giveUp() { if (tug.down) avatar?.setEmote(null, { fadeIn: .2 }); hold?.free(); tug = null; follow.setOptions({ height: TALL }); }
  function pull(dt, time) {
    if (tug.time - tug.path.seconds < .2 && walksOff()) { giveUp(); return this.update(dt, time); } // not holding him yet: you simply walk off
    const { dog, place, path } = tug; tug.time += dt; const T = tug.time - path.seconds, near = path.seconds ? ease(tug.time / path.seconds) : 1, a = path.a + path.turn * near, r = mix(path.r, path.end, near), was = { x: at.x, z: at.z };
    at.x = dog.x + r * Math.sin(a); at.z = dog.z + r * Math.cos(a); at.y = groundAt(at.x, at.z); const pace = Math.hypot(at.x - was.x, at.z - was.z) / Math.max(dt, .001), walks = T < 0 && pace > .3;
    const aim = walks && path.long > .8 && near < .8 ? Math.atan2(at.x - was.x, at.z - was.z) : place.facing; heading += Math.atan2(Math.sin(aim - heading), Math.cos(aim - heading)) * (1 - Math.exp(-dt * 9));
    if (T > 0 && !tug.down) { tug.down = true; avatar?.setEmote('KneelInspect', { fadeIn: .4 }); }
    if (T > .2 && tug.end > T && walksOff()) tug.end = T; // walking off lets go of him
    const after = T - tug.end; if (after > 0 && !tug.up) { tug.up = true; avatar?.setEmote(null, { fadeIn: .45 }); }
    let strain = 0; for (const [on, off, hard] of HEAVES) strain = Math.max(strain, hard * smooth(T, on, on + .4) * (1 - smooth(T, off - .25, off))); tug.strain = after > 0 ? 0 : strain; tug.lean = mix(tug.lean, after > 0 ? 0 : strain, 1 - Math.exp(-dt * 14));
    phase += (walks ? pace : 0) * dt * 2.4; body.position.copy(at); body.rotation.set(0, heading, 0);
    hold?.free(); avatar?.update(dt, { speed: walks ? .16 + Math.min(pace, 2.1) * .12 : 0, walkPhase: phase, time, turnBank: 0, grounded: true });
    const much = smooth(T, .25, .85) * (1 - smooth(after, 0, .4)); if (hold && much > 0) {
      dog.where('neck', neck); dog.where('nape', nape); neck.lerp(nape, .62); const s = Math.sin(dog.facing), c = Math.cos(dog.facing), shake = .004 * tug.lean * Math.sin(time * 37), give = .028 * tug.lean + shake; // his skin gives a little; he doesn't
      for (const [k, g] of [[-1, grips.L], [1, grips.R]]) g.set(neck.x + c * .062 * k + s * give, neck.y, neck.z - s * .062 * k + c * give); hold.take(body, much, tug.lean + shake * 6, grips);
    }
    // The view comes round to the side, where you can see the two of you, unless you turn it yourself.
    const e = still.matches ? (tug.time > .5 ? 1 : 0) : ease(tug.time / (tug.swing?.seconds ?? 1)), k = (still.matches ? e : ease((T + .25) / 1.1)) * (1 - ease(after / .75)), both = Math.max(2.5, 1.15 / (Math.tan(VIEW * Math.PI / 360) * camera.aspect));
    const far = mix(zoom, both, k), high = mix(TALL, .55, k), x = mix(at.x, (at.x + dog.x) / 2, k), z = mix(at.z, (at.z + dog.z) / 2, k);
    if (tug.swing) {
      yaw = tug.swing.yaw + tug.swing.turn * e; let over = -1; for (let t = .6; t <= far; t += .5) over = Math.max(over, Math.atan2(groundAt(x + Math.sin(yaw) * t, z + Math.cos(yaw) * t) + .62 - at.y - high, t)); // high enough to clear the hillside on the way round
      pitch = Math.max(mix(tug.swing.pitch, .17, e), Math.min(over, .8));
    }
    zoom = mix(zoom, want, 1 - Math.exp(-dt * 8)); follow.setOptions({ distance: far, height: high, follow: 14 }); follow.update({ x, y: at.y, z }, yaw, pitch, dt); follow.apply(camera, body); widen(dt, false); speed = 0;
    if (after > .75) { hold?.free(); tug = null; }
  }
  function pose(dt, time, air) {
    body.position.copy(at); body.rotation.set(0, heading, 0); animate(dt, { speed: 0, walkPhase: phase, time, turnBank: 0, grounded: true });
    zoom = mix(zoom, want, 1 - Math.exp(-dt * 8)); follow.setOptions({ distance: zoom, follow: air ? 26 : 14 }); follow.update(at, yaw, pitch, dt); follow.apply(camera, body); widen(dt, false);
  }
  return {
    get falling() { return !!drop; }, get climbing() { return climb ? climb.u : -1; }, get hole() { return hole; },
    /** Close enough to the root that leads out of this hole? */
    get canClimb() { if (!hole || drop || climb || load?.busy || dazed > .3) return false; const p = hole.climb(0); return Math.hypot(p.x - at.x, p.z - at.z) < 2.6; },
    climbOut() { if (!this.canClimb) return false; held.clear(); stick.still(); climb = { pit: hole, u: 0, time: 0, from: { x: at.x, y: at.y, z: at.z }, swing: behind(hole.climb(.1).facing) }; avatar?.playAction('ClimbUp', { fadeIn: .4, loop: true, timeScale: load ? .54 : .72 }); return true; },
    /** The hole you could climb down into, when you stand above its root. */
    get below() { return hole || drop || climb || rest || tug || load || top > 0 || dazed > .3 ? null : pits.find(p => { if (!p.open || p.t < 3) return false; const q = p.climb(1); return Math.hypot(q.x - at.x, q.z - at.z) < 2.6; }) ?? null; },
    climbDown() { const pit = this.below; if (!pit) return false; held.clear(); stick.still(); climb = { pit, u: 1, time: 0, down: true, from: { x: at.x, y: at.y, z: at.z }, swing: behind(pit.climb(.9).facing) }; avatar?.playAction('ClimbUp', { fadeIn: .4, loop: true, timeScale: -.95 }); return true; },
    /** Pick up the lamb and lay it across your shoulders. */
    lift(what) {
      if (load || rest || drop || climb || tug || dazed > .25) return false; const d = Math.hypot(what.x - at.x, what.z - at.z), far = d > 4; /* only when something has moved you */ held.clear(); stick.still(); regard = null;
      load = { what, time: far ? LIFTS.done : 0, busy: !far, at: { x: what.x, z: what.z }, swing: far ? null : aside() }; what.ride(null, far ? 1 : 0); return true;
    },
    /** Put it down at (x, z), which takes about a second. now: at once. */
    lower(x, z, facing, now = false) { if (!load || load.down !== undefined) return; if (now) { const { what } = load; hold?.free(); load = null; what.alight(x, z, facing); return; } load.busy = false; load.down = 0; load.at = load.to = { x, z, facing }; load.what.lower(x, z, facing); },
    /** Set it down in front of somebody. place: { x, z, facing } of the lamb, and stand: { x, z }, where you kneel. then: called once it is on the ground. */
    give(place, then) {
      if (!load || load.busy || load.down !== undefined || rest || drop || climb || hole) return false; held.clear(); stick.still(); regard = null;
      const facing = Math.atan2(place.x - place.stand.x, place.z - place.stand.z), turns = [1.05, -1.05].map(k => Math.atan2(Math.sin(facing + Math.PI + k - yaw), Math.cos(facing + Math.PI + k - yaw))), turn = Math.abs(turns[0]) < Math.abs(turns[1]) ? turns[0] : turns[1]; // from the side you see all of you
      load.back = { ...place, then }; load.at = { x: place.x, z: place.z }; load.busy = true; load.time = 0; load.knelt = load.rose = false; load.what.lower(place.x, place.z, place.facing); load.swing = { yaw, pitch, turn, seconds: 1.1 + .5 * Math.abs(turn) }; const near = Math.max(3.1, 1.5 / (Math.tan(VIEW * Math.PI / 360) * camera.aspect)); if (want > near) { closer = { was: want, x: place.x, z: place.z }; want = near; } return true; // not so near on a narrow screen, or somebody is cut off
    },
    get carrying() { return load && !load.busy && load.down === undefined ? load.what : null; }, get lifting() { return !!load && (load.busy || load.down !== undefined); },
    /** Pull Burr. place: where you kneel, { x, z, facing }. */
    pull(dog, place) {
      if (tug || rest || climb || drop || hole || load || dazed > .25) return false; held.clear(); stick.still();
      const seen = (x, z) => [Math.atan2(x - dog.x, z - dog.z), Math.hypot(x - dog.x, z - dog.z)], [a, r] = seen(at.x, at.z), [b, end] = seen(place.x, place.z), round = Math.atan2(Math.sin(b - a), Math.cos(b - a)), blocked = by => [.2, .4, .6, .8].some(k => solid.some(s => s !== dog && Math.hypot(dog.x + mix(r, end, k) * Math.sin(a + by * k) - s.x, dog.z + mix(r, end, k) * Math.cos(a + by * k) - s.z) < s.r + .3)), other = round - Math.sign(round || 1) * 2 * Math.PI, turn = Math.abs(round) > .5 && blocked(round) && !blocked(other) ? other : round, long = Math.hypot(turn * (r + end) / 2, end - r);
      const turns = [1.22, -1.22].map(k => Math.atan2(Math.sin(dog.facing + k - yaw), Math.cos(dog.facing + k - yaw))), swings = Math.abs(turns[0]) < Math.abs(turns[1]) + 1.3 ? turns[0] : turns[1]; // rather to his left, where your knee doesn't hide his face
      tug = { dog, place, path: { a, r, turn, end, long, seconds: long < .12 ? 0 : Math.max(.45, long / 1.7) }, time: 0, end: LETS_GO, strain: 0, lean: 0, swing: { yaw, pitch, turn: swings, seconds: 1.3 + .6 * Math.abs(swings) } }; return true;
    },
    /** How hard you are pulling him, 0 to 1; or -1 when you aren't holding him at all. */
    get pulling() { return tug ? tug.strain : -1; }, letGo() { if (!tug) return; const since = tug.time - tug.path.seconds; if (since < .2) giveUp(); else tug.end = Math.min(tug.end, since); },
    body, at, follow, stop,
    /** Turn to someone at (x, z), and let the view show them beside you. down: how far the view looks down, for something small. clear: someone who shouldn't be in the way of it. */
    face(x, z, down = null, clear = null) {
      if (rest || drop || climb || tug) return; const to = Math.atan2(x - at.x, z - at.z), off = Math.atan2(Math.sin(yaw + Math.PI - to), Math.cos(yaw + Math.PI - to)), far = Math.max(1, Math.hypot(x - at.x, z - at.z)), beside = Math.min(.20, Math.atan(Math.tan(VIEW * Math.PI / 360) * camera.aspect) * .60), side = Math.min(.95, beside + Math.asin(Math.min(.95, zoom * Math.sin(beside) / far))); // beside: how far from the middle of the picture they should be, less on a narrow screen
      if (clear) { // from whichever side they aren't between you and the view
        const room = s => { const a = to + Math.PI + s, k = clamp((clear.x - at.x) * Math.sin(a) + (clear.z - at.z) * Math.cos(a), 0, want + .5); return Math.hypot(at.x + Math.sin(a) * k - clear.x, at.z + Math.cos(a) * k - clear.z); }, sides = [side, -side, side * .5, -side * .5], best = sides.find(s => room(s) > .9) ?? sides.sort((p, q) => room(q) - room(p))[0];
        regard = { to, time: 0, yaw, swing: Math.atan2(Math.sin(to + Math.PI + best - yaw), Math.cos(to + Math.PI + best - yaw)), pitch, down }; return;
      }
      regard = { to, time: 0, yaw, swing: Math.abs(off) < side || down !== null ? (off < 0 ? -side : side) - off : 0, pitch, down };
    },
    get yaw() { return yaw; }, get speed() { return speed; }, get walked() { return walked; },
    look(y, p) { yaw = y; if (p !== undefined) pitch = p; },
    place(x, z, facing) { regard = null; top = 0; if (load?.back) this.lower(load.back.x, load.back.z, load.back.facing, true); if (load?.busy) { load.time = LIFTS.done; load.busy = false; avatar?.setEmote(null, { fadeIn: 0 }); } if (rest || drop || climb || tug) { hold?.free(); rest = drop = climb = tug = null; low = 0; body.rotation.set(0, heading, 0); avatar?.setEmote(null, { fadeIn: 0 }); follow.setOptions({ capsules: tall, height: TALL, minDistance: .35, wallGap: .25, probeRadius: .2 }); } hole = null; dazed = 0; at.set(x, groundAt(x, z), z); if (facing !== undefined) heading = facing; follow.reset(); },
    enable(v) { on = v; if (!v) stop(); },
    wear(a) { avatar = a; hold = createHold(a); body.add(a.group); a.group.traverse(o => { if (o.isMesh) o.castShadow = !!o.isSkinnedMesh; }); /* the sword is finely made, and its shadow would only fall on your own back */ },
    /** Where you sit. */ get seat() { return rest?.spot ?? null; },
    get resting() { return rest && !rest.up ? rest.time : -1; }, // seconds since you sat down, or -1
    /** Sit down against the trunk at a spot from tree.seatNear. */
    sit(spot) {
      if (rest || load?.busy || load?.down !== undefined) return;
      // You see yourself sit down first. Then the view swings round until you look out with your own eyes.
      const out = Math.atan2(-spot.out[0], -spot.out[1]), turn = Math.atan2(Math.sin(out - yaw), Math.cos(out - yaw));
      rest = { spot, time: 0, from: { x: at.x, z: at.z, heading }, swing: { yaw, pitch, turn, from: zoom }, eyes: false, up: 0 };
      held.clear(); stick.still(); speed = 0;
      follow.setOptions({ capsules: [{ ...tall[0], radius: spot.bark + .02 }, ...tall.slice(1)], minDistance: .04, wallGap: .08, probeRadius: .05 });
      avatar?.setEmote('SitGround', { fadeIn: .7 });
    },
    rise() {
      if (!rest || rest.up) return;
      rest.up = 1e-3; rest.back = { x: at.x, z: at.z, heading, low }; rest.swing = null; avatar?.setEmote(null, { fadeIn: .45 });
    },
    update(dt, time) {
      if (rest) return settle(dt, time);
      if (climb) return scramble(dt, time);
      if (drop) return fall(dt, time);
      if (load?.busy) return raise(dt, time);
      if (tug) return pull.call(this, dt, time);
      if (closer && Math.hypot(at.x - closer.x, at.z - closer.z) > 3.2) { want = closer.was; closer = null; } // you walk on, and the view goes back to where it was
      hole = inPit() ?? null; dazed = Math.max(0, dazed - dt); top = Math.max(0, top - dt);
      let x = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), z = (held.has('down') ? 1 : 0) - (held.has('up') ? 1 : 0);
      const { way } = stick, running = held.has('run') || way.run, much = x || z ? 1 : way.much; if (!x && !z) { x = way.x; z = way.z; }
      const moving = on && (x || z) && dazed < .25, goal = moving ? (running ? load ? LADEN : RUN : WALK * much) : 0;
      speed = mix(speed, goal, 1 - Math.exp(-dt * (goal ? 6 : 9))); if (speed < .02) speed = 0;
      let turn = 0; if (moving) regard = null;
      if (regard) {
        regard.time += dt; const gap = Math.atan2(Math.sin(regard.to - heading), Math.cos(regard.to - heading)); heading += gap * (1 - Math.exp(-dt * 5)); const e = still.matches ? 1 : ease(regard.time / 1.1); if (regard.swing) yaw = regard.yaw + regard.swing * e; if (regard.down !== null && regard.swing) pitch = mix(regard.pitch, regard.down, e); if (regard.time > 1.4) regard = null; // with less movement it is a cut
      }
      if (moving) {
        const aim = Math.atan2(x, z) + yaw, gap = Math.atan2(Math.sin(aim - heading), Math.cos(aim - heading));
        turn = gap * (1 - Math.exp(-dt * 9)); heading += turn;
      }
      bank = mix(bank, clamp(turn / Math.max(dt, .001) * .05, -.2, .2), 1 - Math.exp(-dt * 6));
      if (speed) {
        const slope = groundAt(at.x + Math.sin(heading), at.z + Math.cos(heading)) - at.y, pace = speed * (1 - clamp(slope, -.1, .45) * .55) * dt;
        let nx = at.x + Math.sin(heading) * pace, nz = at.z + Math.cos(heading) * pace;
        for (const s of solid) { if (s === load?.what || (s.floor && s.y > at.y + 2.2)) continue; /* a goat on the branch overhead */ const dx = nx - s.x, dz = nz - s.z, d = Math.hypot(dx, dz), gap = s.r + .3; if (d < gap && d > .001) { nx = s.x + dx / d * gap; nz = s.z + dz / d * gap; } }
        if (!hole && !running) for (const p of pits) if (p.open && p.k(at.x, at.z) >= 1) { // you stop at the edge, unless you run
          const k = p.k(nx, nz), lip = 1 + .38 / p.r; if (k < lip) { nx = p.x + (nx - p.x) * lip / k; nz = p.z + (nz - p.z) * lip / k; }
        }
        [nx, nz] = town.step(at.x, at.z, nx, nz);
        if (!blocked(nx, nz)) { walked += Math.hypot(nx - at.x, nz - at.z); at.x = nx; at.z = nz; } else speed = 0;
      }
      if (hole) keepIn(hole);
      const under = groundAt(at.x, at.z);
      if (at.y - under > .8) { drop = { v: 0, t: 0, x: Math.sin(heading) * speed * .8, z: Math.cos(heading) * speed * .8 }; hole = null; avatar?.playAction('FallLoop', { fadeIn: .18, loop: true }); return fall(dt, time); }
      at.y = under;
      phase += speed * dt * 2.4;
      body.position.copy(at); body.rotation.set(0, heading, 0);
      // The shared character reads speed as a share of a full sprint.
      animate(dt, { speed: speed < .05 ? 0 : speed < 3 ? .16 + speed * .12 : .5 + (speed - 3) * .14, walkPhase: phase, time, turnBank: bank, grounded: true });
      if (speed > .4) footfalls();
      zoom = mix(zoom, want, 1 - Math.exp(-dt * 8)); follow.setOptions({ distance: zoom, follow: 14 });
      follow.update(at, yaw, pitch, dt); follow.apply(camera, body); widen(dt, false);
    },
    dispose() { for (const [node, type, run, options] of listen) node.removeEventListener(type, run, options); avatar?.dispose(); },
  };
}
