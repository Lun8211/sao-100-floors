// ai_assisted: true · human_reviewed: true
/**
 * When the lanterns of the town burn, and how bright. The sun decides, not the wall clock, so winter evenings light up earlier.
 * Change the brightness and the hours here; everything else (street pools, windows, glow in the air) follows.
 */
export const LAMP_HOURS = {
  day: 0.10,        // by daylight: only a trace of flame behind the glass
  evening: 1.5,     // the sun is low, the lamplighter has been round
  night: 2.0,       // full brightness under a dark sky
  late: 1.45,       // after closing time the shops bank their fires
  lateFrom: 23, lateTo: 5, // game hours of the dimmed part
  lightAt: 0.30, litBy: 0.17,   // evening: height of the sun (sine) at which the first lamp is lit / all are burning
  douseAt: 0.10, outBy: 0.24,   // morning: they go out between these heights
};

const ease = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** `sunY`: height of the sun (sine of its angle, below 0 after sunset); `hour`: game hour 0–24. */
export function lampLevel(sunY, hour, h = LAMP_HOURS) {
  const on = hour >= 12 ? 1 - ease(h.litBy, h.lightAt, sunY) : 1 - ease(h.douseAt, h.outBy, sunY);
  const dark = 1 - ease(-0.16, 0.04, sunY);
  const since = (hour - h.lateFrom + 24) % 24, span = (h.lateTo - h.lateFrom + 24) % 24;
  const late = since < span ? Math.min(1, since * 2, (span - since) * 2) : 0; // half an hour to fade either way
  return h.day + (h.evening - h.day) * on + ((h.night - h.evening) + (h.late - h.night) * late) * on * dark;
}
