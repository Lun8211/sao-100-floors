/**
 * SAO 100 Floors — Floor 015 canvas resolution governor (discussion #602 §8, §10).
 * The only owner of the drawing-buffer size: device pixel ratio, quality cap, total-pixel budget
 * and an automatic scale that reacts to steady slowness, never to loading hitches.
 */

// The goal is a steady 60 frames a second (16.7 ms): from 18.2 ms on frames are being missed.
const SLOW_MS = 21;
const MISS_MS = 18.2;
const FAST_MS = 17.4;
const WINDOW_SEC = 1.5;
const MIN_SCALE = 0.65;

/**
 * Pure decision logic (no DOM / WebGL) so it can be unit-tested.
 * Slow for 2 windows -> lower; fast for 5 windows -> raise. If a raise is answered by a new
 * slowdown within 15 s, raising pauses for 60 s, so resolution never see-saws.
 */
export function createScaleController() {
  let scale = 1, min = MIN_SCALE;
  let sum = 0, frames = 0, slow = 0, fast = 0;
  let clock = 0, raisedAt = -1e9, holdUntil = 0, before = 0;
  const clearWindow = () => { sum = 0; frames = 0; };
  return {
    get scale() { return scale; },
    /** A sharper full size must not raise the lowest size a slow GPU can fall back to. */
    setFloor(value) { min = Math.min(MIN_SCALE, value); },
    reset(value = 1) {
      scale = value;
      slow = fast = before = 0;
      holdUntil = 0;
      raisedAt = -1e9;
      clearWindow();
    },
    /** @returns {boolean} true when the scale changed */
    sample(dtSec) {
      // Tab switches and compile hitches are not a steady frame rate.
      if (!(dtSec > 0) || dtSec > 0.25) return false;
      clock += dtSec;
      sum += dtSec;
      frames++;
      if (sum < WINDOW_SEC) return false;
      const ms = (sum / frames) * 1000;
      clearWindow();
      // Just short of 60: smaller pictures only help when the graphics card is the brake. If the last step
      // changed nothing (a 50 Hz screen, a busy processor), the picture stays as sharp as it is.
      const stuck = ms <= SLOW_MS && before > 0 && ms > before * 0.98;
      slow = ms > MISS_MS && !stuck ? slow + 1 : 0;
      if (ms <= FAST_MS) before = 0;
      fast = ms < FAST_MS ? fast + 1 : 0;
      if (slow >= 2 && scale > min) {
        slow = 0;
        before = ms;
        if (clock - raisedAt < 15) holdUntil = clock + 60;
        // Far below target: take a bigger step instead of many canvas reallocations.
        scale = Math.max(min, scale - (ms > 30 ? 0.2 : 0.1));
        return true;
      }
      if (fast >= 5 && scale < 1 && clock >= holdUntil) {
        fast = 0;
        raisedAt = clock;
        scale = Math.min(1, scale + 0.1);
        return true;
      }
      return false;
    }
  };
}

/** Largest pixel ratio that respects the device, the quality cap and a total-pixel budget. */
export function pixelRatioLimit(width, height, dpr, cap, budget) {
  return Math.min(dpr || 1, cap, Math.sqrt(budget / Math.max(1, width * height)));
}

export function createFrameGovernor(renderer, onResize) {
  const control = createScaleController();
  const coarse = matchMedia('(pointer:coarse)').matches;
  let cap = 1, budget = 2_100_000;
  let warmup = 0;
  let w = 0, h = 0, ratio = 0;

  function apply() {
    const nw = window.innerWidth, nh = window.innerHeight;
    const limit = pixelRatioLimit(nw, nh, window.devicePixelRatio, cap, budget);
    // A phone packs three device pixels into one: below one pixel per CSS pixel the picture falls apart into blocks
    if (!coarse) control.setFloor(MIN_SCALE * Math.min(cap, 1) / limit);
    const next = Math.round(Math.max(limit * control.scale, coarse ? Math.min(limit, 1) : 0) * 100) / 100;
    if (nw === w && nh === h && next === ratio) return;
    w = nw; h = nh; ratio = next;
    // One call instead of setPixelRatio + setSize: both reallocate the drawing buffer.
    renderer.setDrawingBufferSize(w, h, ratio);
    renderer.domElement.style.width = `${w}px`;
    renderer.domElement.style.height = `${h}px`;
    onResize?.(w, h, ratio);
  }

  return {
    get scale() { return control.scale; },
    /** Quality mode changed: new cap, start again from full scale. */
    configure(nextCap, desktopBudget = 2_100_000, desktopCap = nextCap) {
      cap = coarse ? nextCap * 1.5 : desktopCap;
      budget = coarse ? Math.min(950_000, desktopBudget) : desktopBudget;
      control.reset();
      warmup = 3;
      apply();
    },
    resize: apply,
    tick(dtSec) {
      // Loading and first-use compiles right after a change must not lower the resolution.
      if (warmup > 0) { warmup -= Math.min(dtSec, 0.1); return; }
      if (control.sample(dtSec)) apply();
    }
  };
}
