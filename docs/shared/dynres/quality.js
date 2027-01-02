// Quality levels (laptop, phone, low) and the rule that lowers them on a slow device. Pure: the floor decides what each
// level and trim draws. Levels only go down until the page loads again; dynres.js moves the resolution up and down.

export function initialQuality(coarse, override) {
  return ['phone','laptop','low'].includes(override) ? override : coarse ? 'phone' : 'laptop';
}

// Slow frames first cost a "trim" step, then a whole level. Trim 1 halves the snowfall and the shadow map;
// trim 2 also turns the sun shadow off and keeps lantern/detail ranges at the phone value. A new level starts at trim 0.
export const maxTrim = 2;
export const trims = [{snow:1,shadow:1,near:false,cast:true},{snow:.5,shadow:.5,near:false,cast:true},{snow:.35,shadow:.5,near:true,cast:false}];
export const trimOf = trim => trims[Math.max(0,Math.min(maxTrim,trim|0))];

export function sampleQuality(level, slow, ms, settled, trim = 0) {
  slow = settled && ms > (level === 'laptop' ? 22 : 40) ? slow+Math.min(ms,250) : 0;
  if (slow < 4000 || level === 'low' && trim >= maxTrim) return {level,slow,trim};
  if (trim < maxTrim) return {level,slow:0,trim:trim+1};
  return {level:level === 'laptop' ? 'phone' : 'low',slow:0,trim:0};
}
