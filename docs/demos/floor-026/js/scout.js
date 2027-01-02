// Wren's day, by the floor's own clock (npc-wren.md). At dawn they come home along the Longfold road, mud on their
// boots, and have soup on the bench outside the inn. They sit there until evening, when they light the lantern and
// hang it by the door. At nightfall they take it down and walk the flock's trail the other way round, the same way
// every night. Follow the light too closely out there and it goes out.
import * as THREE from 'three';
import { createWren } from './wren.js';
import { INN, BENCH, STREETS, TOWN, FORMS, onHouse } from './town-plan.js';
import { LANTERN_ROUTE, ROADS } from './map.js';
import { groundAt, curve, clamp, mix, smooth, hash } from './land.js';
import { track, createStepper, turnTo } from './trail.js';

const { sin, cos, atan2, hypot, abs, min, max } = Math, NIGHT = 95, DAY = 120;
const SOUP = 24, HANGS_IT = 79.6, TAKES_IT = 94.45; // minutes: done with the soup, gets up to light the lantern, gets up to go
const D = FORMS[INN.form].d / 2, spot = (u, v) => { const [x, z] = onHouse(INN, u, v); return { x, z }; };
const SEAT = spot(1.1, D + .42 + .56), PEG = { ...spot(.02, D + .24), up: 1.86 }, AT_PEG = spot(.10, D + .86), OUTSIDE = [spot(1.0, D + 2.0), spot(1.3, D + 3.6)];

const xz = p => [p.x, p.z], route = curve(LANTERN_ROUTE, { step: 5 }), first = route.findIndex(([x, z]) => hypot(x + 15, z - 986) < 3) + 1;
/** Out by the square and the north street, then round the hills until dawn, ending outside Longfold. */
export const OUT = track([xz(AT_PEG), ...OUTSIDE.map(xz), ...route.slice(first)]);
/** Back by the Longfold road and the west street. */
export const HOME = track([...curve([...ROADS[0]].reverse(), { step: 8 }).slice(0, -2), ...STREETS[1].line.slice().reverse().filter(([x]) => x > -139 && x < -33), [-26, 1004.4], ...OUTSIDE.slice().reverse().map(xz), xz(SEAT)]);
export const PACE = OUT.length / ((DAY - NIGHT) * 60), BACK = HOME.length / PACE / 60; // metres a second, and the minute they are home

/** speech: where the words appear (speech.js). met: you have met before. */
export async function createScout({ scene, camera, solid, day, speech, fine = true, met = false }) {
  const W = await createWren({ fine }), { lantern } = W, uLit = lantern.userData.uLit; scene.add(W.mesh, lantern); solid.push(W);
  const lamp = { x: 0, y: 0, z: 0, lit: 0 }, you = { x: 0, z: 0, y: 0 }, near = p => hypot(p.x - W.x, p.z - W.z), seat = { up: groundAt(BENCH.x, BENCH.z) + BENCH.high + .01 };
  let last = null, hidden = 0, waved = 0, close = false, n = 0, idle = 0, aside = null; const chance = () => hash(++n, 2602);

  // ---- Talking. Wren narrows their eyes a moment before every joke. ----
  let known = met, act = null; // act: { line, t, said }
  const PAUSE = 5.4, tell = line => { if (act || W.sits < 1) return false; act = { line, t: 0, said: false, long: 0 }; return true; }; // PAUSE: seconds before the word that was left out
  function talking(dt) {
    act.t += dt; const { t, line } = act, starts = line === 'wrenHello' ? .9 : line === 'wrenBoots' || line === 'wrenWhite' ? 1.25 : .55;
    if (!act.said && t > starts) { act.said = true; speech.say('wren', line, line === 'wrenHello' ? { line: 'wrenAlmost', after: PAUSE } : null); act.long = line === 'wrenHello' ? PAUSE + 2.6 : 4.2; }
    const s = t - starts, late = line === 'wrenHello' && s > PAUSE; W.smile = act.said && s > act.long ? 0 : late ? .55 : t > starts - .45 ? 1 : 0; W.speaks = s > 0 && s < (line === 'wrenHello' ? 3.9 : act.long - .4) || (late && s < PAUSE + 1.8);
    const at = (x, y, z) => { W.watching = { x, y, z }; }; if (line === 'wrenBoots' && t < 1.0) at(W.x + sin(W.facing) * .5, W.y, W.z + cos(W.facing) * .5); else if (line === 'wrenWhite' && t < 1.0) { const p = W.spot('hand'); at(p.x, p.y, p.z); } else if (line === 'wrenHello' && s > PAUSE - 1.1 && s < PAUSE + .3) at(W.x + sin(W.facing + .7) * 3, W.y + 1.9, W.z + cos(W.facing + .7) * 3); else at(you.x, you.y + 1.5, you.z);
    if (act.said && s > act.long + .6) act = null;
  }

  // ---- The lantern: on the belt, on the bench beside them, on its peg, or in the hand ----
  let keeps = 'belt', from = null, moved = 1;
  const place = where => where === 'peg' ? { ...PEG, y: groundAt(PEG.x, PEG.z) + PEG.up } : where === 'bench' ? { ...spot(.62, D + .44), y: seat.up + .25 } : W.spot(where);
  function carry(where) { if (where === keeps) return; from = { ...lamp }; moved = 0; keeps = where; W.carries = where === 'hand'; }

  // ---- What they should be doing at this minute ----
  const plan = m => m >= NIGHT ? { how: 'out', s: (m - NIGHT) * 60 * PACE, line: OUT } : m < BACK ? { how: 'home', s: m * 60 * PACE, line: HOME } : m >= TAKES_IT ? { how: 'take' } : m >= HANGS_IT && m < HANGS_IT + .35 ? { how: 'hang' } : { how: 'sit' };
  const lampAt = m => m >= NIGHT ? 'hand' : m >= HANGS_IT + .14 ? 'peg' : m < BACK ? 'belt' : 'bench', litAt = m => m >= HANGS_IT + .10;
  function jump(m) { // put everything where it belongs, at once
    const P = plan(m); if (P.line) { steps.reset(P.s); const p = P.line.at(P.s); W.put(p.x, p.z, p.facing); W.pace = PACE; } else { W.put(SEAT.x, SEAT.z, INN.turn); W.wantsSeat = seat; W.sits = 1; } keeps = lampAt(m); W.carries = keeps === 'hand'; moved = 1; hidden = 0; lamp.lit = litAt(m) ? 1 : 0;
  }

  function walkTo(p, dt, speed, facing) { // a few steps from one place to another by the door
    const dx = p.x - W.x, dz = p.z - W.z, d = hypot(dx, dz); if (W.sits > 0) { W.pace = 0; return false; }
    if (d < .06) { W.pace = 0; const off = turnTo(facing - W.facing); W.facing += off * min(1, dt * 7); return abs(off) < .12; }
    W.facing += turnTo(atan2(dx, dz) - W.facing) * min(1, dt * 8); const go = min(d, dt * speed * clamp(d * 2.2, .35, 1)); W.x += dx / d * go; W.z += dz / d * go; W.pace = go / max(dt, .001); return false;
  }
  const steps = createStepper(W);
  function follow(P, dt) { // along the road, a little faster when late
    const late = P.s - steps.s; if (abs(late) > 200 || (abs(late) > 40 && !W.mesh.visible)) steps.s = P.s;
    steps.step(P.line, dt, clamp(PACE * .72 + .30 * (P.s - steps.s), 0, PACE * 1.45) * (P.how === 'home' && P.line.length - steps.s < 8 ? .6 : 1), you);
  }
  /** Eyes: on you when you are near; otherwise on the gate, where people arrive, or on nothing much. */
  function notice(dt) {
    const d = near(you), was = close; close = d < (close ? 10 : 8); waved = max(0, waved - dt); if (close && !was && !waved && !act && W.sits >= 1 && !W.soup) { waved = 60; W.pose = 'sitgreet'; W.waves = 1.9; }
    if (W.waves > 0 && (W.waves -= dt) <= 0) W.pose = 'sit'; if (!known && !act && W.sits >= 1 && d < 5.2 && !(W.waves > .5) && tell('wrenHello')) known = true;
    if (act) return talking(dt); W.smile = W.waves > 0 ? .8 : 0; W.speaks = false; if (close && !(W.soup && d > 5)) { W.watching = { x: you.x, y: you.y + 1.5, z: you.z }; return; }
    if ((idle -= dt) < 0) { idle = 3 + 7 * chance(); aside = chance() < .45 ? { x: TOWN.x, y: groundAt(TOWN.x, TOWN.z) + 1.5, z: TOWN.z } : null; } W.watching = W.soup ? null : aside;
  }

  return {
    wren: W, lamp, plan, tell, /** What they are saying, or about to. */ get says() { return act?.line ?? null; }, get known() { return known; }, set known(v) { known = v; act = null; }, /** Sitting there with time to talk? */ get free() { return !act && W.sits >= 1 && plan(day.minute).how === 'sit' && !(W.waves > 0); }, farFrom: p => near(p), get how() { return plan(day.minute).how; }, get keeps() { return keeps; }, get lit() { return lamp.lit; },
    /** For checking: put you in front of the bench. */
    visit(player) { const p = spot(2.2, D + 4.4); player.place(p.x, p.z, INN.turn + Math.PI); player.look(INN.turn + .12, .08); },
    update(dt, { player, light }) {
      const m = day.minute, jumped = last === null || abs(m - last - (m < last - 60 ? -DAY : 0)) > .3; last = m; Object.assign(you, { x: player.at.x, y: player.at.y, z: player.at.z });
      const P = plan(m); if (jumped) jump(m); W.soup = P.how === 'sit' && m < SOUP && W.sits >= .98; if (P.how !== 'sit' || m >= SOUP) W.soup = false; W.sips = !act; if (W.soup) W.pose = 'sit'; // the bowl waits in their lap while they talk
      if (P.how !== 'sit' && act) act = null; if (P.how !== 'sit') { W.smile = 0; W.speaks = false; }
      if (P.line) { if (W.sits > 0) { W.wantsSeat = null; W.pace = 0; } else { if (P.how === 'out' && P.s < 12 && !jumped && steps.s > 40) steps.reset(); follow(P, dt); } W.watching = P.how === 'out' || near(you) > 7 ? null : { x: you.x, y: you.y + 1.5, z: you.z }; if (W.sits <= 0) carry(lampAt(m)); }
      else if (P.how === 'sit') { steps.reset(); const there = W.wantsSeat || walkTo(SEAT, dt, 1.2, INN.turn); if (there) { W.wantsSeat = seat; W.pace = 0; W.facing += turnTo(INN.turn - W.facing) * min(1, dt * 4); } if (W.sits > .5) carry(lampAt(m)); notice(dt); }
      else { W.wantsSeat = null; W.pose = 'sit'; W.waves = 0; const there = walkTo(AT_PEG, dt, 1.2, INN.turn + Math.PI); W.watching = there ? { x: PEG.x, y: groundAt(PEG.x, PEG.z) + PEG.up - .1, z: PEG.z } : null; if (P.how === 'hang') carry(there && m > HANGS_IT + .12 ? 'peg' : W.sits <= 0 && keeps !== 'peg' ? 'hand' : keeps); else if (there && m > NIGHT - .08) carry('hand'); steps.reset(); }
      W.fill = .17 * (1 - light.dark) * W.seated;
      W.mud = m < BACK ? 1 : m < NIGHT ? mix(1, .22, smooth(m, 14, 40)) : mix(.22, 1, smooth(m, 97, 112));

      // Out on the hills, someone who comes too close finds the light gone, and Wren with it (quest-f026-the-lantern-at-night).
      const wild = hypot(W.x - TOWN.x, W.z - TOWN.z) > 150, d = near(you); if (P.how === 'out' && wild && d < 30) hidden = 1; else if (hidden && (d > 62 || !wild)) hidden = 0;
      const want = litAt(m) && !hidden ? 1 : 0; lamp.lit += clamp(want - lamp.lit, -dt / .25, dt / .6); W.gone = clamp(W.gone + (hidden ? dt / 2.6 : -dt / 1.5));
      const far = hypot(W.x - camera.position.x, W.z - camera.position.z); W.mesh.visible = far < 130 && W.gone < 1; if (W.mesh.visible || far < 135) W.update(dt, lamp, camera); else { W.y = groundAt(W.x, W.z); W.sits = clamp(W.sits + (W.wantsSeat ? dt : -dt)); W.seated = W.sits; W.mesh.position.set(W.x, W.y, W.z); }

      moved = min(1, moved + dt / .55); const to = place(keeps), e = smooth(moved, 0, 1); for (const k of ['x', 'y', 'z']) lamp[k] = from && e < 1 ? mix(from[k], to[k], e) : to[k];
      lantern.visible = hypot(lamp.x - camera.position.x, lamp.z - camera.position.z) < 130 && !(keeps === 'hand' && W.gone >= .6); lantern.position.set(lamp.x, lamp.y, lamp.z); const swing = keeps === 'hand' || keeps === 'belt' ? min(1, W.pace / 2) : 0; lantern.rotation.set(.10 * swing * sin(W.body.phase * 12.566), keeps === 'peg' || keeps === 'bench' ? INN.turn : W.facing, .06 * swing * sin(W.body.phase * 6.283)); uLit.value = lamp.lit;
    },
  };
}
