// The close-up of a chief as the fight begins: who gets one, how long it is, what a press does and where the camera stands.
// Same clock as burst-cinema.js (fixed steps of 1/60 s) and the same overlay (burst-overlay.js). No DOM, except listenForSkip(); no three.js.
// A table row is data of the floor:
//   { name, reading, color, length, view, wide, from }
//   length  steps the first time; SHORT on another try after a defeat, and with reduced motion
//   view    [share of the time, where the camera stands, what it looks at], both as [left, up, ahead] of the chief in metres
//   wide    how many times farther off the camera may stand in a narrow picture (1.7 when left out)
//   from    share of the time at which the name comes in (0 when left out); a short one shows it at once
import { createCinema } from './burst-cinema.js';

export const SHORT = 36;
// Steps after the press that skipped it is let go, in which actions still do nothing.
const QUIET = 6;

// Who has been seen, and who beat the hero since.
export function createMeetings(table) {
  const seen = new Set(), again = new Set();
  return {
    // The steps of the close-up now, or 0: the whole of it once, a short one after a defeat, else none.
    ask(id, calm = false) {
      const row = table[id];
      if (!row || (seen.has(id) && !again.has(id))) return 0;
      const length = seen.has(id) || calm ? SHORT : row.length;
      seen.add(id);
      again.delete(id);
      return length;
    },
    lost(id) { if (seen.has(id)) again.add(id); },
  };
}

const ease = k => k * k * (3 - 2 * k);
// Where the camera stands and looks at `share` of the close-up, for a chief at `foe` ({x, z, ground, yaw}, yaw 0 facing +z).
// A narrow picture stands farther off; a short one shows only the last part.
export function viewOf(view, share, foe, { aspect = 16 / 9, brief = false, most = 1.7 } = {}) {
  const at = brief ? .72 + .28 * share : share, i = Math.max(1, view.findIndex(([s]) => s >= at)), a = view[i - 1], b = view[i];
  const k = ease(Math.min(1, Math.max(0, (at - a[0]) / (b[0] - a[0])))), wide = Math.min(most, Math.max(1, 1.15 / aspect));
  const sin = Math.sin(foe.yaw), cos = Math.cos(foe.yaw), mid = n => a[n].map((v, j) => v + (b[n][j] - v) * k), eye = mid(1), look = mid(2);
  for (const j of [0, 2]) eye[j] = look[j] + (eye[j] - look[j]) * wide;
  const world = ([left, up, ahead]) => ({ x: foe.x + left * cos + ahead * sin, y: foe.ground + up, z: foe.z - left * sin + ahead * cos });
  return { eye: world(eye), look: world(look) };
}

// calm: reduced motion. While `entering` the floor holds its fight, damage and movement; while `deaf` it ignores actions (not movement).
export function createEntrance({ table, calm = false } = {}) {
  const meetings = createMeetings(table), cinema = createCinema({ calm, reading: row => row.reading });
  let who = null, brief = false, ended = false, pressed = false, quiet = 0;
  const over = () => { cinema.clear(); who = null; ended = false; };
  return {
    get entering() { return who !== null; },
    get deaf() { return who !== null || pressed || quiet > 0; },
    // The fight with `id` begins. False when there is nothing to show.
    begin(id) {
      const row = table[id], length = meetings.ask(id, calm);
      if (!length) return false;
      cinema.config.length = cinema.config.calmLength = length;
      cinema.start(row, row.color);
      who = id; brief = length === SHORT; ended = false;
      return true;
    },
    // One step. True on the step that ends it.
    step() {
      if (who === null) { if (quiet) quiet--; return false; }
      if (!ended && !cinema.step()) return false;
      over();
      return true;
    },
    // Ends it at the next step.
    skip() { if (who === null) return false; ended = true; quiet = QUIET; return true; },
    // A finger, button or key went down or up. The press that skips does nothing else, however long it is held.
    press(on) { if (on && who !== null) { pressed = true; this.skip(); } else if (!on && pressed) { pressed = false; quiet = QUIET; } },
    // The hero was beaten by `id`: the next try gets the short one.
    lost: id => meetings.lost(id),
    clear() { over(); pressed = false; quiet = 0; },
    // For burst-overlay.js; `chief` is the id.
    view() { return who === null ? null : { ...cinema.view(), ...(ended && { share: 1 }), chief: who, brief, from: brief ? 0 : table[who].from ?? 0 }; },
    // For the camera: { eye, look } in world metres.
    camera(foe, aspect) { const { view, wide } = table[who]; return viewOf(view, ended ? 1 : cinema.view().share, foe, { aspect, brief, most: wide }); },
  };
}

const MOVES = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
// Any press during the close-up skips it and reaches nothing else. Keys in `moves` pass, so that a held direction counts at once afterwards.
// Call it before or after the floor adds its own listeners on window: these run first. Returns a function that removes them.
export function listenForSkip(entrance, { win = globalThis, moves = MOVES } = {}) {
  const pass = new Set(moves);
  let by = null, eaten = false;
  const stop = e => { e.preventDefault(); e.stopImmediatePropagation(); };
  const down = (e, token) => { by = token; entrance.press(true); stop(e); };
  const up = token => { if (by === token) { by = null; entrance.press(false); } };
  const all = {
    pointerdown(e) { eaten = entrance.entering; if (eaten) down(e, e.pointerId); },
    pointerup: e => up(e.pointerId),
    pointercancel: e => up(e.pointerId),
    click(e) { if (eaten) { eaten = false; stop(e); } },
    keydown(e) {
      if (pass.has(e.code) || e.ctrlKey || e.metaKey || e.altKey || /^F\d/.test(e.code)) return;
      if (entrance.entering && !e.repeat) down(e, e.code); else if (entrance.deaf) stop(e);
    },
    keyup: e => up(e.code),
    // Gone to another window or tab: nobody hears the release. The blur of a single element does not count.
    blur(e) { if (by !== null && !e?.target?.nodeType) { by = null; entrance.press(false); } },
    visibilitychange() { if (by !== null) { by = null; entrance.press(false); } },
  };
  for (const type in all) win.addEventListener(type, all[type], { capture: true });
  return () => { for (const type in all) win.removeEventListener(type, all[type], { capture: true }); };
}
