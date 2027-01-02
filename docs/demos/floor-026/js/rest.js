// Sitting under the tree. No timers, no counts, no reward. Five seconds after you sit down, everything
// on the screen fades away; it comes back when you stand up.
import { say } from './text.js';

export const FADES_AFTER = 5; // seconds, from environment.yaml (tree_rest)
const REACH = 1.9; // how close to a seat you must be

export function createRest({ player, tree, canvas, hud, button }) {
  const label = button.querySelector('[data-say]');
  let spot = null, quiet = false, peek = 0, pressed = null;
  const sitting = () => player.resting >= 0;
  function name() { const key = sitting() ? 'stand' : 'sit'; if (label.dataset.say !== key) { label.dataset.say = key; label.textContent = say(key); } }
  function hush(on) { // hide the screen from eyes, hands and screen readers alike
    if (quiet === on) return; quiet = on; document.body.classList.toggle('resting', on); hud.inert = on;
  }
  function toggle() {
    if (sitting()) player.rise(); else if (spot) player.sit(spot); else return false;
    peek = 0; canvas.focus({ preventScroll: true }); return true;
  }
  button.addEventListener('click', toggle);
  // Once the screen is empty, a tap or click brings back just the way to stand up.
  canvas.addEventListener('pointerdown', e => { pressed = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener('pointerup', e => { if (quiet && pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < 6) peek = 4; pressed = null; });
  return {
    get seconds() { return Math.max(0, player.resting); }, get quiet() { return quiet; },
    /** Keys while playing: E sits and stands; walking or Escape also stands you up. Returns true if used. */
    key(code, walking) {
      if (code === 'KeyE') return toggle();
      if (sitting() && ((walking && walking !== 'run') || code === 'Escape')) { player.rise(); return true; }
      return false;
    },
    update(dt) {
      if (!sitting()) {
        const near = player.lifting ? null : tree.seatNear(player.at.x, player.at.z);
        spot = near && Math.hypot(near.x - player.at.x, near.z - player.at.z) < REACH ? near : null;
      }
      hush(player.resting > FADES_AFTER);
      peek = Math.max(0, peek - dt); button.classList.toggle('faded', quiet && !peek);
      name(); const show = sitting() || !!spot; if (button.hidden === show) button.hidden = !show;
    },
  };
}
