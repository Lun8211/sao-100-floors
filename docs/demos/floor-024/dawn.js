// The light of the morning and of the winter evening. In winter the sun comes up after half past six, but the lamps went out by the clock
// at six: for an hour the town was darker than at midnight. At five in the evening it was the same: the sun down, the lamps not yet lit.
// The lamps now burn whenever the sun is down, and the bright sky at the horizon lights the shaded streets.
// The night (18.6 to 5 h) and the day are not touched. `sunY` is the height of the sun's direction, the sine of its elevation. No Three.js here.
const smooth = (v, a, b) => { const t = Math.min(1,Math.max(0,(v-a)/(b-a))); return t*t*(3-2*t); };
const deg = Math.PI/180, up = el => Math.sin(el*deg);

const twilight = hours => hours >= 5 && hours < 10 || hours >= 15 && hours < 18.6;

// How much the lamps and windows burn, 0..1.
export function lampLight(hours, sunY) {
  const clock = smooth(hours,17.2,18.6)+1-smooth(hours,5.2,6.4);
  return twilight(hours) ? Math.max(clock,1-smooth(sunY,up(-1),up(5))) : clock;
}

// Factor on the light of the sky: 1 at night and by day, most of it while the sun stands near the horizon. In the evening it is
// gone by six, so a summer evening, whose sun sets later, stays as it was.
export const skyLift = (hours, sunY, most = 1.6) => twilight(hours)
  ? 1+most*smooth(sunY,up(-16),up(-3))*(1-smooth(sunY,up(5),up(16)))*(hours < 12 ? 1 : 1-smooth(hours,17.2,18)) : 1;
