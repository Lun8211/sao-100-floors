// Review only (?map=review&ruins=old): the old town as it was put together before only-seen.js, to compare the two on a real phone.
// Goes away once that comparison is done; nothing but sunken.js asks for it.
import * as T from 'three';
import { shadowIndex } from './fewer.js';

/** `plan`: what scenery() gives. The rest are the shapes, materials and helpers of sunken.js. Returns what is needed to switch the shadows. */
export function assemble({kit,plan:{fixed,green,near,same,far},group,simple,solid,leaves,bedMaterial,slabs,center:[cx,cy],merge,wrapped,plainPiece,climbers,bedGeometry}) {
  function add(items, material, shows = () => true) {
    if (!items.length) return;
    const mesh = new T.Mesh(merge(kit,items),material);
    mesh.receiveShadow = true;
    mesh.userData.shows = shows;
    group.add(mesh);
    return mesh;
  }
  // Draws `seen` and `both`, but casts the shadow of `both` and `cast`: one mesh with two overlapping ranges.
  function addCaster(seen, both, cast) {
    const mesh = add([...seen,...both,...cast],solid), {geometry} = mesh, corners = items => items.reduce((sum,{piece}) => sum+kit[piece].index.count,0);
    const first = corners(seen), middle = corners(both), show = () => geometry.setDrawRange(0,first+middle);
    mesh.onBeforeShadow = () => geometry.setDrawRange(first,Infinity);
    mesh.onAfterShadow = show;
    mesh.userData.casts = true;
    show();
  }
  // Four quarters around the tower, so that what lies behind the camera is not drawn.
  const small = new Set(['Knot','Brace','Slabs']), upright = new Set(['Post','Rope','Pile']), heaps = ['Rubble0','Rubble1','Bell'];
  for (const name of heaps) kit[name+'-hull'] = wrapped(kit[name]);
  // The tower throws its shadow by joined points a quarter of a metre apart.
  const {position,index,matrix} = kit['Tower-far'];
  if (!simple) kit['Tower-hull'] = plainPiece(position,shadowIndex(T,{attributes:{position},index},.25/matrix.getMaxScaleOnAxis()),matrix);
  const hulls = simple ? [] : [{piece:'Tower-hull',at:[cx,cy,0],turn:0},...same,...fixed.filter(o => heaps.includes(o.piece)).map(o => ({...o,piece:o.piece+'-hull'}))];
  const decks = simple ? [] : slabs.map((slab,i) => ({piece:'Slab'+i,at:[0,0,0],turn:0,middle:slab.ring.reduce(([x,y],p) => [x+p[0]/slab.ring.length,y+p[1]/slab.ring.length],[0,0])}));
  for (let q=0;q<4;q++) {
    const here = items => items.filter(({at,middle:[x,y] = at}) => Number(x > cx+3)+2*Number(y > cy-5) === q);
    const middle = [cx+(q%2 ? 15 : -12),cy+(q > 1 ? 4 : -16)];
    const main = here(fixed).filter(o => !small.has(o.piece));
    addCaster(main.filter(o => !upright.has(o.piece)),main.filter(o => upright.has(o.piece)),here([...hulls,...decks]));
    add(here(fixed).filter(o => small.has(o.piece)),solid,({x,z}) => Math.hypot(x-middle[0],z+middle[1]) < 22);
    add(here(far),solid);
  }
  add([...green,...climbers(kit[simple ? 'Tower-far' : 'Tower'].ledges)],leaves);
  const close = ({x,z}) => near.length && Math.hypot(x-cx,z+cy) < 75;
  add(near,solid,close);
  add(same,solid,p => !close(p));
  const bed = new T.Mesh(bedGeometry(),bedMaterial);
  bed.receiveShadow = true;
  bed.userData.shows = ({x,z}) => Math.hypot(x-cx,z+cy) < 160;
  group.add(bed);
  const casting = group.children.filter(m => m.userData.casts);
  return {floor:bed.material,cast(on) { for (const mesh of casting) mesh.castShadow = on; }};
}
