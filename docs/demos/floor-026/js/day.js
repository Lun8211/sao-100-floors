// This floor's own two-hour day: morning 25 minutes, afternoon 50, sunset 20, night 25.
// It only moves the hour shown on the dome. The tower clock, and the sky beyond the rim, are left alone.
import { sunState, jstMidnight } from '../../../shared/sky/sky-core.js';
import { clamp, mix, smooth } from './land.js';

export const PHASES = [['morning', 0, 25], ['afternoon', 25, 75], ['sunset', 75, 95], ['night', 95, 120]]; // minutes: from, to
const LENGTH = 120, VISIT_STARTS = 46; // a visit begins in the afternoon

// A smooth climb through the points [minute, hour] that never runs backwards.
function climb(points) {
  const n = points.length - 1, slope = points.slice(1).map(([m, h], i) => (h - points[i][1]) / (m - points[i][0])), at = i => slope[(i + n) % n];
  const lean = points.map((_, i) => { const a = at(i - 1), b = at(i); return 2 * a * b / (a + b); });
  return m => {
    let i = 0; while (i < n - 1 && m > points[i + 1][0]) i++;
    const [a, p] = points[i], [b, q] = points[i + 1], w = b - a, t = clamp((m - a) / w), t2 = t * t, t3 = t2 * t;
    return p * (2 * t3 - 3 * t2 + 1) + q * (3 * t2 - 2 * t3) + w * (lean[i] * (t3 - 2 * t2 + t) + lean[i + 1] * (t3 - t2));
  };
}

export function createDay({ sky, clock, start, length = LENGTH }) {
  const today = jstMidnight(clock.ms ?? Date.now()), height = h => sunState(today + h * 3600000).el;
  const crossing = (a, b) => { for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if ((height(m) > -.8) === (height(a) > -.8)) a = m; else b = m; } return a; };
  // Sunrise and sunset come from today's real sun, so the four parts of the day fit any season.
  const rise = crossing(2, 12), set = crossing(12, 22);
  const hourAt = climb([[0, rise - .45], [9, rise + .55], [25, mix(rise, 12, .88)], [75, set - 1.35], [89, set + .02], [95, set + .72], [120, rise - .45 + 24]]);
  const named = Object.fromEntries(PHASES.map(([id, from, to]) => [id, from + (to - from) * (id === 'morning' ? .38 : id === 'sunset' ? .45 : .5)]));
  let minute = named[start] ?? (start && Number.isFinite(+start) ? ((+start % LENGTH) + LENGTH) % LENGTH : VISIT_STARTS), days = 0;
  const lit = {}, curve = (v, points) => { for (let i = 1; i < points.length; i++) if (v >= points[i][0]) return mix(points[i][1], points[i - 1][1], clamp((v - points[i][0]) / (points[i - 1][0] - points[i][0]))); return points.at(-1)[1]; };
  const day = {
    rise, set, hourAt,
    get minute() { return minute; }, get phase() { return PHASES.find(([, , to]) => minute < to)[0]; },
    get night() { return clamp((minute - 95) / 25); }, // how far through the night
    /** Jump to a minute (0 to 120) or to the middle of a named part of the day. */
    go(to) { minute = named[to] ?? ((to % LENGTH) + LENGTH) % LENGTH; day.show(); },
    tick(dt) { minute += dt / 60 * LENGTH / length; while (minute >= LENGTH) { minute -= LENGTH; days++; } day.show(); },
    show() {
      const h = hourAt(minute) + 24 * days, whole = Math.floor(h / 24), time = sky.preset.time;
      // Whole days go in the offset, so moon and stars don't jump at midnight.
      time.lock = h - 24 * whole; time.offsetHours = 24 * whole + (today - jstMidnight(clock.ms ?? Date.now())) / 3600000;
    },
    /**
     * Your eyes get used to the dark. As the sun goes down the picture is exposed longer, and the
     * land is lifted more than the sky, so you can still walk while the sky stays deep.
     */
    adapt(light) {
      const e = Math.asin(clamp(light.sunDir.y, -1, 1)) * 57.296;
      const land = curve(e, [[90, 1], [9, 1], [2, 1.6], [-1.5, 3.3], [-4, 3.5], [-9, 1.9], [-90, 1.8]]), moon = light.isMoon ? 2.1 * smooth(-e, 1.5, 7) : 1;
      Object.assign(lit, light); lit.sunHeight = e; lit.hemiIntensity = light.hemiIntensity * land; lit.keyIntensity = light.keyIntensity * (light.isMoon ? moon : mix(1.35, 1, smooth(e, 0, 7))); lit.land = land;
      lit.exposure = curve(e, [[90, 1.95], [14, 1.95], [5, 2.2], [0, 3.0], [-3, 3.8], [-9, 2.7], [-90, 2.6]]);
      lit.dark = 1 - smooth(e, -7, 2);
      lit.gold = smooth(e, -2.5, 2) * (1 - smooth(e, 7, 14)) * (minute > 60 ? 1 : .35); // the low sun of evening
      lit.mist = Math.max(minute < 60 ? (1 - smooth(minute, 11, 24)) : 0, smooth(minute, 108, 120) ** 1.6, .05 * lit.gold);
      // People light their windows at dusk, and go to bed one by one.
      lit.lamps = minute > 60 ? smooth(minute, 85, 96) * mix(.92, .42, smooth(minute, 100, 116)) : .42 * (1 - smooth(minute, 0, 8));
      return lit;
    },
  };
  day.show();
  return day;
}
