// When Halden talks after the first meeting. He says it to Burr, a little louder than he needs to, and you overhear.
import { smooth } from './land.js';

const BESIDE = 3.4, HEARS = 5.5, AGAIN = 30; // metres, metres, and seconds before you can ask again

/** pull: the other button that may want the same place, and the same key (pull.js). taken: whether yet another one does. */
export function createTalk({ shepherd, player, rest, day, surface, canvas, button, pull, taken }) {
  let wet = 0, told = false, quiet = 0, walked = 0;
  const free = () => shepherd.known && !shepherd.busy && !rest.seconds;
  function ask() { if (button.hidden || !shepherd.tell('askingTree')) return false; quiet = AGAIN; button.hidden = true; canvas.focus({ preventScroll: true }); return true; }
  button.addEventListener('click', ask);
  return {
    get wet() { return wet; }, set wet(v) { wet = v; told = false; quiet = 0; },
    /** Something else matters more for a while. */ hush(seconds) { quiet = Math.max(quiet, seconds); },
    key: code => code === 'KeyE' && ask(),
    update(dt) {
      // Boots get wet in the dew, from late at night until the sun is well up, and at the bottom of a hole. They dry slowly.
      const m = day.minute, dew = m > 100 || m < 22 ? 1 : 1 - smooth(m, 22, 34), steps = Math.max(0, player.walked - walked); walked = player.walked;
      if (player.hole) wet = 1; else if (dew > .2 && surface(player.at.x, player.at.z) === 'grass') wet = Math.min(1, wet + steps / 25 * dew); else if (dew < .2) wet = Math.max(0, wet - dt / 420);
      if (wet < .2) told = false;
      if (!shepherd.known) quiet = 4; quiet = Math.max(0, quiet - dt); const far = shepherd.farFrom(player.at);
      if (wet > .6 && !told && !quiet && far < HEARS && free() && shepherd.tell('bootsWet')) { told = true; quiet = 11; }
      const show = far < BESIDE && !quiet && free() && !pull.shown && !taken() && player.pulling < 0; if (button.hidden === show) button.hidden = !show;
    },
  };
}
