// The numbers behind the effects of a floor guardian: how much is drawn at each level, how a splash lives, where the splashes stand in
// their picture, and what a standing slab shelters. No DOM and no three.js here. Metres, seconds, radians (0 faces +z, a quarter turn +x).

// Pieces of each kind: [around or along, up or across]; cards, stones, splinters of a shell, sparks and ground pictures as the most at one time.
export const LEVELS = Object.freeze({
  laptop:Object.freeze({wave:[80,7],ribbon:[22,3],column:[18,8],vortex:[84,8],cards:88,stones:44,shards:24,sparks:44,grounds:24}),
  phone:Object.freeze({wave:[40,4],ribbon:[11,2],column:[8,5],vortex:[48,6],cards:44,stones:12,shards:9,sparks:12,grounds:16})
});
// Triangles of one splinter.
export const SHARD = 32;
export const WAVES = 4, COLUMNS = 5, SLABS = 4, PATH = 12;

// Left, top, width and height of each picture in art/splash.webp as shares, three of each kind (scripts/build_shared_boss_fx.py, ROWS).
const rows = [['tall',0,384],['fall',384,272],['wide',656,208],['low',864,160]], pad = 6, size = 1024, third = 341;
export const CELLS = Object.freeze(Object.fromEntries(rows.map(([kind,top,high]) => [kind,[0,1,2].map(i => [(i*third+pad)/size,(top+pad)/size,(third-2*pad)/size,(high-2*pad)/size])])));
// Four clouds of steam in art/ground.webp, the later ones more torn.
export const PUFFS = Object.freeze([0,1,2,3].map(i => [.5+.25*(i%2),.5+.25*(i>>1),.25,.25]));

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const ease = k => 1-(1-k)*(1-k)*(1-k);
/** A splash at `share` of its life, written into `out`: [width, height, how much of it has gone (0 to 1), falling (0 or 1)]. */
export function splashAt(share, out) {
  const up = ease(clamp01(share/.32)), sink = clamp01((share-.45)/.55);
  out[0] = .55+.45*up+.18*sink;
  out[1] = (.18+.82*up)*(1-.42*sink*sink);
  out[2] = sink*sink;
  out[3] = share > .5 ? 1 : 0;
  return out;
}

/** How high water may stand `away` metres from the hero, or from the line between him and the camera: at most `low` beside him. */
export const near = Object.freeze({from:.9,to:2.3,low:.6});
export function capped(high, away) {
  const k = clamp01((away-near.from)/(near.to-near.from)), open = k*k*(3-2*k);
  return Math.min(high,near.low)*(1-open)+high*open;
}
const smooth = (a, b, v) => { const k = clamp01((v-a)/(b-a)); return k*k*(3-2*k); };
/**
 * How high the crest of a wave stands at `turn` (twice the angle of a ring, .32 of the metres along a front), as a share of its height, and how
 * far it is broken there, 0 to 1: [height, gap]. `away`: metres to the hero, near whom no wave is broken. The same as `crest` in shaders.js.
 */
export function crest(turn, seed, time, away, out) {
  const n = Math.sin(turn*1.5+seed*3)*.42+Math.sin(turn*3.5-seed*2+time*1.3)*.34+Math.sin(turn*8.5+seed*5+time*2.6)*.24;
  out[1] = smooth(.7,.95,Math.sin(turn+seed*7+.8*Math.sin(turn*.5+seed*3)))*smooth(4,7,away);
  out[0] = (.72+.34*n)*(1-.7*out[1]);
  return out;
}
/** Metres from [x, z] to the line from the hero to the camera. */
export function besideView(x, z, hero, eye) {
  const dx = eye.x-hero.x, dz = eye.z-hero.z, t = clamp01(((x-hero.x)*dx+(z-hero.z)*dz)/Math.max(1e-3,dx*dx+dz*dz));
  return Math.hypot(x-hero.x-dx*t,z-hero.z-dz*t);
}

// The pictures on a ring of water repeat. `long`: how far its pattern runs once round; each look-up: [along, up], pictures for one step of it.
// Few of them come out at a whole number, so the last bit is made up on the far side and the two ends meet without a seam.
export const ROUND = Object.freeze({
  wave:Object.freeze({long:90,flow:[.012,.052],web:.19,slow:.045,webs:[2.3]}),
  surge:Object.freeze({long:27,flow:[.012,.0625],web:.1875,slow:.0625,webs:[2.3,3.7]})
});
// The three look-ups of strokes() in the shaders: the shares of `flow` they take; the last one swaps its axes.
export const STROKES = Object.freeze({wide:[.6,.42],thin:[1,1],some:[.19,.23]});
/** What is missing to a whole number of pictures once round, for `share` pictures a step. */
export const missing = (share, long) => Math.round(share*long)-share*long;
/** How much of it is made up `turn` radians (-PI to PI) from the hero: nothing before him, -.5 and .5 where the ends meet, smooth between. */
export function farSide(turn) {
  const k = clamp01((Math.abs(turn)-1)/(Math.PI-1));
  return Math.sign(turn)*k*k*(.75-.25*k);
}

// Behind a slab the water is broken for this many metres.
export const LEE = 3.2;
/**
 * Does one of the slabs {x, z, half, on} stand between the wave and the point? A ring comes from {x, z}, a straight front runs along {dx, dz}.
 * The same rule lowers the drawn wave (boss-fx.js, `lee`), so what is seen and what strikes agree.
 */
export function sheltered(slabs, x, z, {x:ox, z:oz, dx, dz}) {
  for (const s of slabs) {
    if (!s.on) continue;
    if (dx === undefined) {
      const sx = s.x-ox, sz = s.z-oz, far = Math.hypot(sx,sz);
      if (far < .5) continue;
      const along = ((x-ox)*sx+(z-oz)*sz)/far, across = Math.abs((x-ox)*sz-(z-oz)*sx)/far;
      if (along > far && along < far+LEE && across < s.half*along/far) return true;
    } else {
      const along = (x-s.x)*dx+(z-s.z)*dz, across = Math.abs((x-s.x)*dz-(z-s.z)*dx);
      if (along > 0 && along < LEE && across < s.half) return true;
    }
  }
  return false;
}

/** Triangles of one picture, for a budget: how many of each kind stand in it. */
export function cost(level, {waves = 0,ribbons = 0,columns = 0,vortex = 0,cards = 0,stones = 0,shards = 0,sparks = 0,grounds = 0}) {
  const l = LEVELS[level], grid = ([a,b]) => 2*a*b;
  return waves*grid(l.wave)+ribbons*grid(l.ribbon)+columns*grid(l.column)+vortex*grid(l.vortex)+8*stones+SHARD*shards+2*(cards+sparks+grounds);
}
