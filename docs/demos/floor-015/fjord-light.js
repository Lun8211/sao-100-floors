// ai_assisted: true · human_reviewed: true
// Unit vectors. About a quarter degree moves a 12 m shadow by 5 cm.
// Time jumps (changing the look or the clock) must invalidate both maps immediately.
export function skyMoved(key, baked, age) {
  const x = key.x - baked.x, y = key.y - baked.y, z = key.z - baked.z;
  const delta = x*x + y*y + z*z;
  return delta >= 0.01 || (age >= 0.5 && delta >= 0.00002);
}

// Preserve the old transition time at 60 Hz, including on slower devices.
export function weatherBlend(from, to, dt) {
  return to + (from - to) * Math.pow(0.98, Math.max(0, dt) * 60);
}

const ramp = (x, lo, hi) => {
  const t = Math.max(0, Math.min(1, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

export function caveWeight(p, cave) {
  if (!p || !cave) return 0;
  return (1 - ramp(Math.hypot(p.x - cave[0], p.z - cave[2]), 36, 56))
    * (1 - ramp(p.y, 60, 72));
}

export function eveningWeight(sky, cave, mood) {
  const twilight = mood === 'dawn' || mood === 'dusk' ? 1 : 1 - ramp(sky.sunDir.y, 0.16, 0.38);
  const dark = Math.max(twilight, sky.night, mood === 'night' ? 1 : 0);
  return dark + (1 - dark) * cave;
}
