// The button that gets you out of a hole. It shows when you stand by the dead root.
import { say } from './text.js';
export function createEscape({ player, canvas, button }) {
  const go = () => { if (!player.climbOut()) return false; canvas.focus({ preventScroll: true }); return true; };
  button.addEventListener('click', go);
  return {
    key: code => code === 'KeyE' && go(),
    update() { const show = player.canClimb; if (button.hidden === show) { button.hidden = !show; button.querySelector('[data-say]').textContent = say('climb'); } },
  };
}
