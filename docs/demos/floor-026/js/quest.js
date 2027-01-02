// The lost lamb: act two of the floor's main story (floors/floor-026/quests/quest-f026-walk-where-they-walk.md).
// Halden counts, and one is missing. He tells his dog, not you. Nobody asks you to go, nothing points the way and
// nothing is written down: you can hear it, and for anyone who can't, the words say where the sound comes from.
// When you find it, the ground there is hollow. The goats know; the lamb doesn't.
// Down in the hole you pick it up (carry.js), and climb out with it on your shoulders. Its mother hears it and comes.
// Halden looks at its feet (welcome.js), it goes back to her, and you may give it a name (naming.js).
import * as THREE from 'three';
import { TOWN } from './town-plan.js';
import { LAMB_HOLE } from './hollows.js';

const UNDER = 70, EARSHOT = 470; // metres: under the tree nobody mentions it, and how far a lost lamb carries
const DAY = [30, 74]; // minutes in which Halden counts: while the flock is out and there is still time to look
// A few of the flock graze close enough to give warning, on the side toward the tree, where the ground is sound.
const GRAZES = { x: LAMB_HOLE.x - 27, z: LAMB_HOLE.z + 15, from: 31, until: 82 }, FINDS = 23, WARNS = 46; // metres from the hole: you, and the few
const { hypot, atan2, sin, cos, abs } = Math;

/** says: shows a notice. */
export function createQuest({ lamb, hollows, herd, shepherd, player, rest, day, camera, speech, says, keep }) { // keep(what, tell): write down that it is back, and its name (keep.js)
  let state = 'lost', told = false, since = 0, quiet = 0; const ahead = new THREE.Vector3(); // state: lost, then down (in the hole), then carried, then returned
  let name = null, offered = false; // name: null until you have decided, '' if it is to stay the little one
  function begin() { state = 'lost'; told = offered = false; name = null; shepherd?.welcome.end(); lamb.lose(LAMB_HOLE); herd.apart = GRAZES; hollows.lambDown = false; hollows.forLamb = true; }
  begin();
  /** You brought it back on an earlier visit. */
  function recall(called) { begin(); state = 'returned'; told = offered = true; name = called; hollows.forLamb = false; herd.apart = null; lamb.lose(null); lamb.friend = true; if (shepherd) shepherd.known = true; } // and he knows your boots

  /** Where a sound comes from, as you face now: 'Ahead', 'Left', 'Right' or 'Behind'. */
  function way(x, z) {
    camera.getWorldDirection(ahead); const a = atan2(x - player.at.x, z - player.at.z) - atan2(ahead.x, ahead.z), off = atan2(sin(a), cos(a));
    return abs(off) < .62 ? 'Ahead' : abs(off) > 2.45 ? 'Behind' : off > 0 ? 'Left' : 'Right';
  }
  function ground() { // the hollow place under it
    if (lamb.kept) { state = 'carried'; const within = !!player.hole?.lamb; hollows.lambDown = hollows.forLamb = within; if (!within) herd.apart = null; lamb.out = !player.hole && player.climbing < 0; return; } // once you are both out, the hole is filled the next morning like any other
    const s = hollows.lambSpot, m = day.minute; if (!s) return; s.herd = herd.among;
    if (state === 'lost') {
      const near = (herd.few ?? []).filter(n => hypot(herd.beasts[n].x - s.x, herd.beasts[n].z - s.z) < WARNS).length;
      s.ready = near >= 6 && hypot(player.at.x - s.x, player.at.z - s.z) < FINDS && m > GRAZES.from + 1 && m < GRAZES.until - 1; lamb.trouble = s.t;
      if (s.open) { state = 'down'; hollows.lambDown = true; lamb.fall(s); }
    } else if (state === 'down' && s.t > 18) herd.apart = null; // they go back to the others
  }
  // ---- Setting it down: in front of Halden, once he is on his feet. If he couldn't be loaded, beside its mother. ----
  const host = () => shepherd ? shepherd.welcome.ready ? shepherd.halden : null : lamb.coming ? lamb.ewe : null;
  function spotBy(h) { // somewhere clear between the two of you
    const to = atan2(player.at.x - h.x, player.at.z - h.z); for (const off of [0, .35, -.35, .7, -.7, 1.1, -1.1, 1.6, -1.6]) { const a = to + off, x = h.x + .60 * sin(a), z = h.z + .60 * cos(a), stand = { x: h.x + 1.13 * sin(a), z: h.z + 1.13 * cos(a) }; if (herd.life.open(x, z, .25) && herd.life.open(stand.x, stand.z, .3)) return { x, z, stand, facing: a + Math.PI * 1.5 }; } return null;
  }
  return {
    get canGive() { const h = state === 'carried' && player.carrying && !player.hole && !player.falling ? host() : null; return !!h && hypot(h.x - player.at.x, h.z - player.at.z) < 3.4; },
    give() {
      if (!this.canGive) return false; const h = host(), place = spotBy(h); if (!place || !player.give(place, () => { state = 'returned'; lamb.hand(); keep?.({ name }, false); shepherd?.welcome.stands(lamb.lamb); })) return false; shepherd?.welcome.take(place); return true;
    },
    /** May you name it now? */ get offers() { return offered && name === null; }, get name() { return name; }, names(v) { name = v; keep?.({ name }, true); }, recall,
    get state() { return state; }, get told() { return told; }, set told(v) { told = v; }, /** For checking: everything as it was before. */ restart() { player.lower(0, 0, 0, true); begin(); hollows.reset(day.minute); herd.settle(day.minute); },
    update(dt) {
      const { x, z } = player.at, r = hypot(x, z), L = lamb.lamb; quiet -= dt; ground();
      const waiting = state === 'down' || state === 'carried', lingers = offered && name === null && hypot(L.x - x, L.z - z) < 12; // he waits for it, and so does its mother once the others go home
      if (shepherd) { const f = shepherd.plan.front; shepherd.waits = waiting; lamb.waits = waiting && (day.minute > 64 || day.minute < 33) ? { x: f.x + 5.5 * sin(f.facing + .9), z: f.z + 5.5 * cos(f.facing + .9) } : null; shepherd.welcome.holds = lingers; lamb.master = shepherd; } lamb.lingers = lingers; lamb.friend = state === 'returned';
      if (state === 'returned') { const w = shepherd?.welcome; lamb.lets = !w || w.lets; if (!w || w.offers || !w.on) offered = true; }
      if (r > UNDER && lamb.heard.some(h => h.answered)) says('motherHears');
      // He counts once: soon after you have met, if you are still there, or when you next come by.
      since = shepherd?.known && !shepherd.busy ? since + dt : 0; const m = day.minute, far = shepherd ? shepherd.farFrom(player.at) : Infinity;
      if (!told && lamb.lost && !lamb.kept && since > 3.5 && m > DAY[0] && m < DAY[1] && r > UNDER && !rest.seconds && far < (since < 12 ? 13 : 8) && shepherd.count(L)) { told = true; quiet = 0; }
      // Its calls, in words.
      for (const { lost } of lamb.heard) {
        const d = hypot(L.x - x, L.z - z); if (!lost || quiet > 0 || r < UNDER || d > EARSHOT || speech.on || hypot(x - TOWN.x, z - TOWN.z) < TOWN.wall + 20) continue;
        quiet = told ? 10 : 40; says(lamb.down && d < 30 ? 'lambBelow' : d < 14 ? 'lambHere' : (d < 70 ? 'lambNear' : 'lambFar') + way(L.x, L.z));
      }
    },
  };
}
