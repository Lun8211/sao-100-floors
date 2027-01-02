// The numbers behind big-water.js: how fine each part is, how much it costs, and how far out it may be seen. No DOM and no three.js here.

// Pieces of each part as [around, up or outwards]; of a spout, tall or small, as [pieces of one strand, strands].
export const BIG = Object.freeze({
  laptop:Object.freeze({floor:[72,1],surge:[96,9],spout:[40,15],small:[18,6]}),
  phone:Object.freeze({floor:[36,1],surge:[48,5],spout:[22,9],small:[10,3]})
});
export const PARTS = Object.freeze(['floor','surge','spout']);
export const SPOUTS = 4; // small ones at one time

/** Triangles of one picture, for a budget: how many of each stand in it. */
export function bigCost(level, {floor = 0,surge = 0,spout = 0,small = 0}) {
  const l = BIG[level], grid = ([a,b]) => 2*a*b;
  return floor*grid(l.floor)+surge*grid(l.surge)+spout*grid(l.spout)+small*grid(l.small);
}

/** Up to `clear` metres a waterspout is never drawn wider than it strikes; above the heads it may open by `out` metres a metre. */
export const foot = Object.freeze({clear:2.2,out:1.2});
export const widest = (radius, up) => radius+Math.max(0,up-foot.clear)*foot.out;
/** The outer edge of a ring wave: half its thickness past the middle of what strikes, on the side it runs to. way: 1 outwards, -1 inwards. */
export const edgeOf = (radius, thick, way = 1) => radius+way*thick/2;
