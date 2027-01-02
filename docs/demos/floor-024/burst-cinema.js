// The cut-in before a burst, the close-up of a chief, and the full-screen light while a burst plays: this floor's rules on top of the
// shared docs/shared/burst/burst-cinema.js, which keeps the time. Counts steps of 1/60 s only: no DOM and no Three.js here.
// The full cut-in plays once for each hero in each fight: it freezes the fight, the camera comes close to the face and the name is
// called; then the skill plays, with a flash on every blow. Later bursts of that fight start at once.
import { createCinema as createShared } from '../../shared/burst/burst-cinema.js';
import { notes } from './skill-notes.js';
import { has as signedHere } from './skill-fx-data.js';
import { has as signedYuuki } from './yuuki-fx-data.js';

const has = id => signedHere(id) || signedYuuki(id);

// Steps of the cut-in (with reduced motion a short one), how much longer the hit-stop of a burst blow is,
// and how long a flash lasts after a blow and after the last one.
export const cinema = {length:72,calm:30,stop:1.6,flash:10,final:30};
// The skills with a signature light (skill-fx-data.js) draw their own climax, so their last flash is short and faint
// enough to leave the star, the octave ring and Yuuki's cross of beads in sight: 6 steps (100 ms) at .35 at most. Other bursts keep the big one.
export const softFinal = {length:6,peak:.35};

// Steps without an engaged enemy after which a fight is over, as on floor 85.
export const peace = 240;
// Whose cut-in has been shown. Outside a fight (at the straw dummies) each hero has one, the first time.
export function createShown() {
  const ever = new Set(), seen = new Set();
  let calm = peace;
  return {
    // One step of the clock of the fight.
    step(fighting) { if (fighting) calm = 0; else if (calm < peace && ++calm === peace) seen.clear(); },
    // Whether this burst gets its cut-in; if so it counts as shown.
    first(id, fighting) {
      if ((calm < peace || fighting ? seen : ever).has(id)) return false;
      ever.add(id);
      seen.add(id);
      calm = 0;
      return true;
    }
  };
}

// Where the camera may stand, as an angle from straight before the hero: the first from which nothing hides the face, else the first.
export const turns = [.6,-.6,1.1,-1.1,.2,1.7,-1.7];
export const pickTurn = free => turns.find(free) ?? turns[0];

export function createCinema({calm = false} = {}) {
  const reading = skill => { const [text] = notes[skill.id] ?? []; return skill.reading ?? (text && text !== '—' ? text : ''); };
  const shared = createShared({calm,reading,stop:cinema.stop,flash:cinema.flash}), {config} = shared;
  let foe = null, brief = false, ended = false, quiet = 0, pressed = false;
  const begin = (skill, color, length, soft) => {
    Object.assign(config,{length,calmLength:length,final:soft ? softFinal.length : cinema.final,finalPeak:soft ? softFinal.peak : 1});
    ended = false;
    shared.start(skill,color);
  };
  return {
    get cutting() { return shared.cutting; },
    // The close-up of a chief (entrance.js) takes the same bars and lettering; no skill follows it. `who` is whom it shows.
    enter({name,reading,color}, length, who, short) { foe = who; brief = short; begin({name,reading},color,length); },
    get entering() { return Boolean(foe); },
    // Ends the close-up of a chief at the next step. The press that did it does nothing else, however long it is held.
    skip() { if (!foe) return false; ended = true; quiet = 6; return true; },
    press(on) { if (on && foe) { pressed = true; this.skip(); } else if (!on && pressed) { pressed = false; quiet = 6; } },
    get deaf() { return Boolean(foe) || pressed || quiet > 0; },
    // A burst begins: its cut-in starts. color is the CSS colour of its light.
    start(skill, color) { foe = null; begin(skill,color,calm ? cinema.calm : cinema.length,has(skill.id)); },
    // One step. Returns the skill once its cut-in is over, to be cast now.
    step() {
      if (quiet && !shared.cutting) quiet--;
      const skill = ended ? null : shared.step();
      if (!foe) return skill;
      if (ended || skill) { shared.clear(); foe = null; ended = false; }
      return null;
    },
    // A blow of the burst landed; the last one gives the big flash.
    hit:last => shared.hit(last),
    // The burst is over (or broken off).
    end:() => shared.end(),
    stop:value => shared.stop(value),
    clear() { shared.clear(); foe = null; ended = pressed = false; quiet = 0; },
    // What the overlay shows. share runs 0 to 1 over the cut-in; flash runs 1 to 0 and peak is its full strength.
    view() {
      const view = shared.view();
      return foe && view ? {...view,...ended && {share:1},foe,brief} : view;
    }
  };
}
