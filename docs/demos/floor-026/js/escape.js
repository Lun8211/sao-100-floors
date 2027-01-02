// The button that gets you out of a hole, or down into one. It shows when you stand by the dead root.
import { say } from './text.js';
export function createEscape({ player, canvas, button, busy = () => false }) { // busy: another button has this place
  const label = button.querySelector('[data-say]'), go = () => { if (busy() || !(player.climbOut() || player.climbDown())) return false; canvas.focus({ preventScroll: true }); return true; };
  button.addEventListener('click', go);
  return {
    key: code => code === 'KeyE' && go(),
    update() {
      const out = player.canClimb, show = (out || !!player.below) && !busy(), key = out ? 'climb' : 'climbDown';
      if (show && label.dataset.say !== key) { label.dataset.say = key; label.textContent = say(key); } if (button.hidden === show) button.hidden = !show;
    },
  };
}
