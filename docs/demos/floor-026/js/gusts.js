// The gusts in hill-wind.ogg and tree-leaves.ogg, which were made from the same breath of air. The tree
// moves to them, so what you see is what you hear. 160 steps over the 64 second loop, 00 still to 99 full.
// Worked out from tree_leaves() in floors/floor-026/audio/sounds_floor026.py.
const STEPS = '05000003010401030913163758586454565862608299858971584323121109010203061120254347232417141212141616050608071021314961548085827266472110000001000314172125234450556383816978667670504336180606040807060506000000000306132844475176747059473125131129263540444440373863585356493020100508010000020411305187838083684235312527130907';
const strength = STEPS.match(/../g).map(s => s / 99);
export const GUST_LOOP = 64;
export function gustNow(seconds) {
  const n = strength.length, at = ((seconds / GUST_LOOP % 1) + 1) % 1 * n, i = Math.floor(at), t = at - i, k = t * t * (3 - 2 * t);
  return strength[i % n] + (strength[(i + 1) % n] - strength[i % n]) * k;
}
