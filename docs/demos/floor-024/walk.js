import { level } from './land.js';

export const moorings = [-435.4,-432,-428,-424.6];

// Counter, its posts and the mooring posts of the harbour. Bounds include the walker's 35 cm.
const harbour = (x,z) => x < -427 && x > -433 && z < -2 || z > 5.9 && moorings.some(post => Math.abs(x-post) < .65);

// Ground height at a point someone at height `from` may enter, or null.
export const footing = ({city, land} = {}) => {
  const beyond = (x, y) => Boolean(land?.on(x,y));
  return (x, z, from = level) => city?.stand(x,-z,from,beyond) ?? (harbour(x,z) ? null : land?.stand(x,-z,from)) ?? null;
};
// Ground height under a townsperson, or null over water. Unlike `footing` it does not ask where he comes from: the crowd is moved from
// street to street and most of it is not drawn, so the last height says nothing about the deck of a bridge he now stands on.
// Past the city gates the roads carry on.
export const underfoot = ({city, land}) => (x, z) => city.surface(x,-z) ?? land.stand(x,-z) ?? null;
// Moves by up to a few decimetres and slides along whatever is in the way.
export function slide(p, dx, dz, { city, land } = {}) {
  const ground = footing({city,land});
  function move([mx, mz]) {
    const h = ground(p.x+mx,p.z+mz,p.y);
    if (h === null) return false;
    p.x += mx;
    p.y = h;
    p.z += mz;
    return true;
  }
  if (move([dx,dz])) return;
  // Blocked: keep the part of the step that runs along an axis or along the nearest railing.
  const [ux,uy,solid] = land?.along(p.x,-p.z) ?? [0,0], pace = Math.hypot(dx,dz), turn = dx*ux-dz*uy;
  // Straight into a solid the step has no share along its edge; take a fixed share of it to one side so the walker goes round.
  const s = solid && Math.abs(turn) < .35*pace ? (turn < 0 ? -.35 : .35)*pace : turn;
  if ([[dx,0],[0,dz],[ux*s,-uy*s]].map(m => [m,m[0]*dx+m[1]*dz]).sort((a,b) => b[1]-a[1]).some(([m,gain]) => (gain > 0 || solid && m[0]*m[0]+m[1]*m[1] > 0) && move(m))) return;
  // Held by a corner of a few centimetres, as where two edges meet at an angle: half to one side and he is past it. A wall stops both.
  const k = Math.SQRT1_2;
  move([(dx-dz)*k,(dz+dx)*k]) || move([(dx+dz)*k,(dz-dx)*k]);
}
