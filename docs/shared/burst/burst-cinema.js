// Timing of a burst (special skill) cut-in. Counts fixed steps (1/60 s by default): no DOM, no three.js.
// start() freezes the fight for the cut-in and shows the name; step() hands the skill back when it ends;
// hit() flashes on every blow, larger on the last one.

// length/calmLength: cut-in steps (normal / reduced motion). stop: hit-stop multiplier during a burst.
// flash/final: flash steps after a blow / after the last blow. peak/finalPeak: how strong those flashes start (0 to 1).
export const DEFAULTS = Object.freeze({ length: 72, calmLength: 30, stop: 1.6, flash: 10, final: 30, peak: .45, finalPeak: 1 });

// calm: reduced motion (short cut-in, no flash, no extra hit-stop).
// reading(skill): optional subtitle under the name (e.g. a pronunciation); '' hides it.
// name(skill): display name, defaults to skill.name.
export function createCinema({ calm = false, reading = () => '', name = s => s?.name ?? '', ...options } = {}) {
  const cfg = { ...DEFAULTS, ...options };
  let cut = null, play = null, flash = null;
  return {
    config: cfg,
    get cutting() { return Boolean(cut); },
    // color: CSS colour of the burst light.
    start(skill, color) {
      cut = { skill, color, age: 0, length: calm ? cfg.calmLength : cfg.length };
      play = flash = null;
    },
    // One step. Returns the skill once its cut-in is over (cast it now), otherwise null.
    step() {
      if (flash && ++flash.age >= flash.length) flash = null;
      if (!cut) return null;
      if (++cut.age < cut.length) return null;
      const { skill, color } = cut;
      cut = null;
      play = { skill, color };
      return skill;
    },
    hit(last) {
      if (!play) return;
      flash = { age: 0, length: last ? cfg.final : cfg.flash, last, peak: last ? cfg.finalPeak : cfg.peak, color: play.color };
      if (last) play = null;
    },
    end() { play = null; },
    stop: value => calm ? value : Math.round(value * cfg.stop),
    clear() { cut = play = flash = null; },
    // For the overlay: {phase:'cut', name, reading, color, share, calm} | {phase:'burst', color, flash, peak, last, calm} | null.
    view() {
      if (cut) return { phase: 'cut', name: name(cut.skill), reading: reading(cut.skill) || '', color: cut.color, share: cut.age / cut.length, calm };
      if (play || flash) return { phase: 'burst', color: (flash ?? play).color, flash: flash && !calm ? 1 - flash.age / flash.length : 0, peak: flash?.peak ?? 0, last: Boolean(flash?.last), calm };
      return null;
    },
  };
}

// Reads the user's reduced-motion setting; false when not in a browser.
export function prefersReducedMotion(win = globalThis) {
  return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
}
