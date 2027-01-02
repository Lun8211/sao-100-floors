// The player's health, ours for now. The shared numbers of issue 315 replace it through systems.js.
// The most it can hold comes from the level (growth-data.js) and is set by grow.
const patience = 480, filling = 180; // health, then steps out of a fight until it fills, and steps that takes

export function createVitals({max = 6494} = {}) {
  let full = max, now = full, quiet = patience;
  return {
    get now() { return Math.ceil(now); },
    get max() { return full; },
    hurt(amount) {
      now = Math.max(0,now-amount);
      quiet = 0;
    },
    // Harm that lingers from an earlier blow (poison, bleeding): it is no fight, so the quiet goes on.
    wear(amount) { now = Math.max(0,now-amount); },
    // Eight seconds without a fight.
    get calm() { return quiet >= patience; },
    // Once a step of 1/60 s. `fighting` holds the filling back, on safe ground it starts at once.
    step(fighting, safe = false) {
      quiet = safe ? Math.max(patience,quiet+1) : fighting ? 0 : quiet+1;
      if (now > 0 && quiet >= patience) now = Math.min(full,now+full/filling);
    },
    // Health given back by a potion or a crystal. A fallen player is not raised by it.
    heal(amount) { if (now > 0) now = Math.min(full,now+amount); },
    restore() { now = full; quiet = patience; },
    // A new most: the health in hand rises by what the most rose, never above it.
    grow(most) {
      now = Math.min(most,Math.max(0,now+most-full));
      full = most;
    }
  };
}
