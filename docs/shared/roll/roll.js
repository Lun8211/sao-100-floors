// The roll: a pose for every share of the way, 0 to 1, so whoever plays it decides how long it takes. No DOM and no Three.js here.
// Character space is [forward, up, right] in metres from the body's spot on the ground, angles are degrees; a hand and a blade
// are [forward, right, up]. `flip` tumbles the whole body forward about its middle (see roll-body.js), so everything else is
// told as if the body stood upright: the feet are pulled up to the hips, they do not go over the head.

const rad = Math.PI/180;
const clamp = (v,low,high) => Math.min(high,Math.max(low,v));
const mix = (a,b,k) => Array.isArray(a) ? a.map((v,i) => mix(v,b[i],k)) : a+(b-a)*k;
const smooth = (v,from,to) => { const k = clamp((v-from)/(to-from),0,1); return k*k*(3-2*k); };

// How far, how long, how soon again. Steps are sixtieths of a second. safe: the first and the last step in which nothing hurts.
export const ROLL = Object.freeze({length:3.6,steps:30,cooldown:51,safe:Object.freeze([0,29])});
// How much of the way is behind at a share of the time: it starts fast and runs out, and always covers the same ground.
export const rollShare = k => k*(1.7-.7*k);
// Metres in one step of a sixtieth of a second, for a loop with fixed steps.
export const rollStep = (age, {length,steps} = ROLL) => length*(rollShare((age+1)/steps)-rollShare(age/steps));

// at: thirtieths of the way. hips: forward and up from standing. right, left: the feet as [forward, up, pitch], as far aside as they stand.
// hand, blade: the sword in the right hand, which stays level out to the side while the body goes over. free: the left hand.
// palm: how far ahead of the body the left hand is on the ground, and how firmly.
const keys = [
  {at:0,flip:0,hips:[.02,-.12],lean:12,twist:-6,bank:0,nod:0,right:[-.2,0,20],left:[.2,0,0],hand:[.3,.24,1.0],blade:[.8,.3,.35],free:[.3,-.28,.95],palm:[.75,0]},
  {at:4,flip:14,hips:[.08,-.34],lean:46,twist:12,bank:0,nod:0,right:[-.5,.03,52],left:[.26,.0,0],hand:[.18,.42,.88],blade:[.35,.9,.1],free:[.62,-.2,.5],palm:[.72,1]},
  {at:8,flip:66,hips:[.0,-.16],lean:82,twist:20,bank:-14,nod:88,right:[-.34,.16,50],left:[-.06,.14,46],hand:[.24,.46,.86],blade:[.08,1,.02],free:[.5,-.2,.7],palm:[.42,1]},
  {at:12,flip:128,hips:[-.12,-.05],lean:94,twist:-2,bank:-30,nod:122,right:[.12,.42,36],left:[.2,.44,36],hand:[.2,.5,.9],blade:[.02,1,.02],free:[.36,-.24,.78],palm:[.15,.9]},
  {at:16,flip:200,hips:[-.16,-.05],lean:88,twist:-14,bank:-16,nod:112,right:[.2,.40,20],left:[.24,.42,20],hand:[.22,.48,.9],blade:[.04,1,0],free:[.4,-.26,.8],palm:[0,0]},
  {at:20,flip:282,hips:[-.14,-.12],lean:66,twist:-2,bank:0,nod:62,right:[.14,.26,6],left:[.38,.30,0],hand:[.3,.44,.88],blade:[.2,1,.05],free:[.42,-.34,.8],palm:[0,0]},
  {at:24,flip:352,hips:[-.05,-.44],lean:36,twist:-8,bank:0,nod:14,right:[-.2,.03,48],left:[.26,0,0],hand:[.36,.32,.78],blade:[.7,.6,.2],free:[.4,-.36,.62],palm:[0,0]},
  {at:27,flip:360,hips:[0,-.28],lean:22,twist:-8,bank:0,nod:0,right:[-.2,.01,30],left:[.2,0,0],hand:[.32,.27,.92],blade:[.8,.4,.35],free:[.34,-.32,.85],palm:[0,0]},
  {at:30,flip:360,hips:[.02,-.12],lean:10,twist:-6,bank:0,nod:0,right:[-.16,0,0],left:[.16,0,0],hand:[.3,.24,1.0],blade:[.8,.3,.35],free:[.3,-.28,.95],palm:[0,0]}
].map(({at,right,left,...more}) => ({at:at/30,right,left,...more}));

// Speed through a key: the harmonic mean of both sides, so nothing swings past its key.
const names = Object.keys(keys[0]).filter(k => k !== 'at');
const flat = key => names.flatMap(k => key[k]);
const rows = keys.map(key => ({at:key.at,v:flat(key)}));
rows.forEach((row,i) => {
  const a = rows[i-1], b = rows[i+1];
  row.speed = row.v.map((v,j) => {
    if (!a || !b) return 0;
    const p = (v-a.v[j])/(row.at-a.at), q = (b.v[j]-v)/(b.at-row.at);
    return p*q > 0 ? 2*p*q/(p+q) : 0;
  });
});
function sample(share) {
  const i = clamp(rows.findLastIndex(r => r.at <= share),0,rows.length-2), a = rows[i], b = rows[i+1], span = b.at-a.at, u = clamp((share-a.at)/span,0,1);
  const w = u*u*(3-2*u), v = a.v.map((from,j) => from+(b.v[j]-from)*w+span*u*(1-u)*(a.speed[j]*(1-u)-b.speed[j]*u));
  let n = 0;
  return Object.fromEntries(names.map(k => { const from = keys[0][k]; return [k,Array.isArray(from) ? from.map(() => v[n++]) : v[n++]]; }));
}

// How a roll towards `angle` goes (radians to the left of where the body looks): forward, or over the back when it is nearer,
// and how far the body turns for it.
export function rollWay(angle) {
  const a = Math.atan2(Math.sin(angle),Math.cos(angle)), back = Math.abs(a) > 100*rad;
  return {back,turn:back ? a-Math.sign(a)*Math.PI : a};
}
// One roll after another, for a loop that has none yet. dt in seconds; any frame rate covers the same ground in the same time.
export function createRoll(rule = ROLL) {
  const {length,steps,cooldown,safe} = rule, dur = steps/60;
  let now = null, clock = 0, rested = 0;
  return {
    get rolling() { return Boolean(now); },
    // Nothing hurts now.
    get safe() { return Boolean(now && now.t*60 >= safe[0]-1e-6 && now.t*60 < safe[1]+1-1e-6); },
    // way: the direction in the world, any angle that grows to the left. facing: where the body looks, in the same terms.
    start(way, facing) {
      if (now || clock < rested-1e-9) return false;
      now = {t:0,way,...rollWay(way-facing)};
      rested = clock+cooldown/60;
      return true;
    },
    // null, or the share after this frame, the way, and how many metres to go along it in this frame.
    step(dt) {
      clock += dt;
      if (!now) return null;
      const was = now.t/dur;
      now.t = now.t+dt > dur-1e-6 ? dur : now.t+dt;
      const share = now.t/dur, {way,back,turn} = now;
      if (share === 1) now = null;
      return {share,way,back,turn,move:length*(rollShare(share)-rollShare(was))};
    },
    stop() { now = null; }
  };
}
// The pose at a share of the way. spec.leg: the lengths of the leg, and how far aside a foot stands. from: the feet and hips as the
// roll began. stance: the feet it ends on. A foot is [forward, up, right, pitch, toe out, bend of the toes].
// own: how much of the hips the roll has, hold: of the torso and the arms; the rest is the gait's. over: head over heels, 0 to 1.
// The feet are turned with the body, as all of it.
export function rollAt(share, {spec:{leg}, back, turn}, from, stance) {
  const t = clamp(share,0,1), pose = sample(back ? 1-t : t), size = (leg.upper+leg.lower)/.79;
  const come = smooth(t,0,.12), go = smooth(t,.80,1), way = turn/rad*smooth(t,0,.2)*(1-smooth(t,.72,1));
  const a = way*rad, c = Math.cos(a), s = Math.sin(a);
  // Where a foot stands on the ground, seen by the turned body.
  const seen = ([f,u,r,pitch,toe,bend],out) => { const w = r+out*leg.rest; return [f*c-w*s,u,w*c+f*s-out*leg.rest,pitch,toe+way,bend]; };
  const foot = side => {
    const out = side === 'right' ? 1 : -1, [f,u,pitch] = pose[side];
    const own = [f*size,u*size,.03*out,pitch,6*out,clamp(pitch,0,30)];
    return mix(mix(seen(from[side],out),own,come),seen(stance[side],out),go);
  };
  return {turn:way,flip:pose.flip,right:foot('right'),left:foot('left'),hips:mix(from.hips,[pose.hips[0]*size,pose.hips[1]*size,0],come),lean:pose.lean,twist:pose.twist,
    bank:pose.bank,nod:pose.nod,hand:pose.hand.map(v => v*size),blade:pose.blade,free:pose.free.map(v => v*size),palm:[pose.palm[0]*size,pose.palm[1]],
    over:smooth(pose.flip,20,70)*(1-smooth(pose.flip,300,352)),own:1-go,hold:come*(1-go)};
}
// Without room beside the way for a level sword it stands up beside the body and trails. narrow: how much, 0 to 1.
export function foldSword(roll, narrow) {
  if (!narrow) return roll;
  const b = roll.flip*rad, [f,u] = [-.35,.93], [ahead,aside,up] = roll.hand;
  return {...roll,hand:[ahead,mix(aside,.36,narrow),up],blade:mix(roll.blade,[f*Math.cos(b)-u*Math.sin(b),.08,f*Math.sin(b)+u*Math.cos(b)],narrow)};
}
// What a poser needs to show a roll: the stance of the gait and the pose of the sword, with the roll laid over them.
// reach: the length of the blade, whose point stays off the ground.
export function rollPose(stance, sword, roll, reach) {
  const {own,hold} = roll, blade = mix(sword.blade,roll.blade,hold), long = Math.hypot(...blade) || 1;
  return {roll:{...roll,reach},right:roll.right,left:roll.left,hips:mix(stance.hips,roll.hips,own),yaw:0,tilt:0,
    lean:mix(sword.lean,roll.lean,hold),twist:mix(sword.twist,roll.twist,hold),bank:roll.bank*hold,nod:roll.nod*hold,
    hand:mix(sword.hand,roll.hand,hold),blade:blade.map(v => v/long)};
}
