// What of the guardian's chamber an eye can see at all. Room and hall are closed by walls: from the one the other shows only through the
// door, from the lake both only through the arch of the hall, and from the room nobody sees the outer faces. Places are metres from the
// middle of the chamber as in the scene: x east, y up, z south. No DOM and no Three.js here.
import { walls, floor } from './chamber-plan.js';

const [u0,v0,u1,v1] = walls.chamber, [h0,hallSouth,h1] = walls.hall;
const within = ([x,,z], w, s, e, n) => x > w && x < e && -z > s && -z < n;
// An opening: the wall's z, and the rectangle in it, a little larger than the stone leaves free.
export const door = {z:-v0,x0:-5,x1:5,y0:floor,y1:floor+7.2}, arch = {z:-hallSouth,x0:walls.gate[0]-.3,x1:walls.gate[1]+.3,y0:floor-.6,y1:floor+8.8};
// Boxes this near to an opening belong to both sides of it.
const sill = 1.6;

// Can the eye see any of `box` ([x0,y0,z0,x1,y1,z1]) through the opening? Never false for one it can see.
export function through(eye, box, hole) {
  const [ex,ey,ez] = eye, way = Math.sign(hole.z-ez), depth = Math.abs(hole.z-ez);
  if (depth < .6) return true;
  const last = way > 0 ? box[5] : box[2], far = (last-ez)*way;
  if (far < depth) return false; // before the wall
  // Seen from the eye the opening grows with the distance, so the far end of the box and its near end bound what can show.
  const near = Math.max(depth,((way > 0 ? box[2] : box[5])-ez)*way), at = (edge, from) => [near,far].map(d => from+(edge-from)*d/depth);
  return box[3] >= Math.min(...at(hole.x0,ex)) && box[0] <= Math.max(...at(hole.x1,ex)) && box[4] >= Math.min(...at(hole.y0,ey)) && box[1] <= Math.max(...at(hole.y1,ey));
}

/** Where an eye is: 'room', 'hall', or 'out'. */
export function placeOf(eye) {
  if (within(eye,u0-1,v0-.5,u1+1,v1+1)) return 'room';
  if (within(eye,h0-1,hallSouth-1,h1+1,v0-.5)) return 'hall';
  return 'out';
}

/** Is `box` in sight from `eye`, which stands in `place`? `shell` boxes are the outer faces. */
export function inSight(eye, place, box, shell = false) {
  if (shell) return place !== 'room'; // the hall sees the south wall of the room beside its stairs
  const roomOnly = box[5] < door.z-sill, hallOnly = box[2] > door.z+sill;
  if (place === 'room') return !hallOnly || through(eye,box,door);
  if (place === 'hall') return !roomOnly || through(eye,box,door);
  if (eye[2] < arch.z) return false; // beside or behind the building there is no opening
  return (box[5] > arch.z-sill || through(eye,box,arch)) && (!roomOnly || through(eye,box,door));
}
