// You come back with the lamb. Halden sees what you have on your shoulders, gets up and waits. Once it stands in
// front of him he goes down on one knee and looks at its feet, and then he says it: to Burr, as always.
// The lines are from floors/floor-026/npcs/npc-halden.md, section 5 (flag_f026_lamb_returned).
import * as THREE from 'three';

const { hypot, atan2, sin, cos } = Math;
const SEES = 13, LOSES = 18; // metres
const SAYS = 5.4, GOES = 7.6, RISES = 10.0, OFFERS = 11.2, ENDS = 14.5; // seconds after the lamb is on the ground: his words, when it may go to its mother, when he gets up, when the lamb may be named

/** H: Halden. B: Burr. you: where the player is. halt, face and settle come from shepherd.js, and so do look (where his eyes are) and speak. */
export function createWelcome({ H, B, you, halt, face, settle, look, speak }) {
  let holds = false; // you are about to name it, and he lets you take your time
  let stage = null, t = 0, spot = null, lamb = null, said = false; // stage: sees (you, and what you carry), takes (you are setting it down), looks (at its feet)
  const feet = [0, 1].map(() => new THREE.Vector3()), hand = new THREE.Vector3(); // the two feet on his side
  const far = () => hypot(H.x - you.x, H.z - you.z), begin = s => { stage = s; t = 0; };
  return {
    get stage() { return stage; }, get on() { return !!stage; },
    /** Close enough for him to notice you? */
    get sees() { return far() < SEES; }, begin() { begin('sees'); said = false; spot = null; },
    /** He is on his feet, and you may set it down. */
    get ready() { return stage === 'sees' && H.sits <= 0 && t > .8; },
    /** You are setting it down here: { x, z, facing }. */
    take(place) { spot = place; begin('takes'); }, /** It stands on the ground. */ stands(what) { lamb = what; begin('looks'); },
    get lets() { return stage !== 'looks' || t > GOES; }, get offers() { return stage === 'looks' && t > OFFERS; },
    set holds(v) { holds = v; },
    end() { stage = null; H.kneels = false; H.touch = null; },
    /** What he does. Returns false once it is over. */
    update(dt) {
      t += dt; H.wantsSeat = null; halt(H, dt); if (stage === 'sees' && far() > LOSES) { this.end(); return false; } if (stage === 'takes' && t > 14) { this.end(); return false; }
      const p = spot ?? you; if (H.sits <= 0 && H.low <= .02) face(H, dt, atan2(p.x - H.x, p.z - H.z), 1.9);
      if (stage === 'sees') { t < 1.4 ? look(you.x, you.y + 1.50, you.z) : t % 9 < 2 ? look(you.x, you.y + .05, you.z) : look(you.x, you.y + 1.45, you.z); return true; } // what you carry; your boots; and back
      if (stage === 'takes') { look(lamb?.x ?? p.x, H.y + .5, lamb?.z ?? p.z); return true; }
      H.kneels = t < RISES; if (!said && t > SAYS && (hypot(H.x - B.x, H.z - B.z) < 9 || t > SAYS + 3)) { said = true; speak('littleBack', { line: 'whoFinds', after: OFFERS - t }); }
      // One foot after another: the front one first, then the back one.
      const s = sin(lamb.facing), c = cos(lamb.facing), which = t < 3.5 ? 0 : 1, held = t > 1.5 && t < SAYS - .25; if (held) { ['Front', 'Hind'].forEach((leg, i) => { const [a, b] = ['L', 'R'].map(k => lamb.where(leg + 'Lower' + k, i ? hand.clone() : feet[1].clone())); feet[i].copy(hypot(a.x - H.x, a.z - H.z) < hypot(b.x - H.x, b.z - H.z) ? a : b); }); } H.touch = held ? feet[which] : null;
      if (t > SAYS - .2 && t < SAYS + 2.6 || t > OFFERS && t < OFFERS + 1.6) look(B.x, (B.y ?? H.y) + .45, B.z); else if (t < RISES) held ? look(feet[which].x, feet[which].y - .1, feet[which].z) : look(spot.x + s * .05, H.y + .15, spot.z + c * .05); else if (t > OFFERS) look(you.x, you.y + 1.5, you.z); else look(lamb.x, H.y + .4, lamb.z);
      if (t > ENDS && !holds) { this.end(); return false; } return true;
    },
    /** Burr comes running, and smells at it. */
    dog(dt) {
      B.errand = null; B.pants = 0; B.tilts = 0; B.wags = .95; const up = stage === 'looks' ? .35 : 1.4, L = stage === 'looks' ? lamb : you; B.watching = { x: L.x, y: you.y + up, z: L.z };
      if (stage === 'sees') { const a = atan2(you.x - H.x, you.z - H.z), side = (B.x - H.x) * cos(a) - (B.z - H.z) * sin(a) > 0 ? 1 : -1; return settle(dt, { x: you.x + cos(a) * 1.15 * side - sin(a) * .35, z: you.z - sin(a) * 1.15 * side - cos(a) * .35 }, atan2(you.x - B.x, you.z - B.z), 'stand'); }
      const s = sin(spot.facing), c = cos(spot.facing); if (stage === 'looks' && t > 1 && t < SAYS) B.watching = null; // nose first
      settle(dt, { x: spot.x + s * .92, z: spot.z + c * .92 }, atan2(-s, -c), stage === 'looks' && t > .8 && t < SAYS - .3 ? 'sniff' : 'sit');
    },
  };
}
