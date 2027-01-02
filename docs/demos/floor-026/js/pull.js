// The button for pulling Burr along. It shows when he has dug himself in and you can reach him.
// Pull as hard and as often as you like.
export function createPull({ shepherd, player, canvas, button }) {
  const { stubborn, burr } = shepherd, can = () => stubborn.inReach && player.pulling < 0 && !player.carrying && !player.lifting && !player.falling && !player.hole;
  function go() { if (button.hidden || !can() || !player.pull(burr, stubborn.place)) return false; button.hidden = true; canvas.focus({ preventScroll: true }); return true; }
  button.addEventListener('click', go);
  return {
    /** Is the button there? Then E belongs to it. */
    get shown() { return !button.hidden; },
    key: code => code === 'KeyE' ? go() : code === 'Escape' && player.pulling >= 0 && (player.letGo(), true),
    update() { const hard = player.pulling; if (hard >= 0) stubborn.pulled = Math.max(hard, .001); else if (burr.pulled) stubborn.pulled = 0; const show = can(); if (button.hidden === show) button.hidden = !show; },
  };
}
