// Fewer triangles made in the browser, for things whose exact shape nobody can see: shadows, and houses and lamps on the horizon.

/** Joins all points of one cell of `cell` metres (and of one bone) at the first of them. The cells lie round `middle`. Gives the triangles that are left, as numbers. */
export function gathered(geometry, cell, middle = [0,0,0]) {
  const {position:p, skinIndex:bone, skinWeight:weight} = geometry.attributes, first = new Map(), to = new Uint32Array(p.count);
  for (let i=0;i<p.count;i++) {
    let own = 0;
    if (bone) for (let k=0,most=-1;k<4;k++) if (weight.getComponent(i,k) > most) { most = weight.getComponent(i,k); own = bone.getComponent(i,k); }
    const key = [own,...[p.getX(i),p.getY(i),p.getZ(i)].map((v,k) => Math.round((v-middle[k])/cell))].join();
    if (!first.has(key)) first.set(key,i);
    to[i] = first.get(key);
  }
  const from = geometry.index ? geometry.index.array : Uint32Array.from({length:p.count},(_,i) => i), left = [], seen = new Set();
  for (let t=0;t<from.length;t+=3) {
    const [a,b,c] = [to[from[t]],to[from[t+1]],to[from[t+2]]];
    if (a === b || b === c || a === c) continue;
    const least = Math.min(a,b,c), key = (least === a ? [a,b,c] : least === b ? [b,c,a] : [c,a,b]).join();
    if (seen.has(key)) continue;
    seen.add(key);
    left.push([t,a,b,c]);
  }
  return left;
}

/** The numbers of a coarse copy that uses the attributes of the body itself. Only good for its shadow. */
export const shadowIndex = (T, geometry, cell) => new T.BufferAttribute(Uint32Array.from(gathered(geometry,cell).flatMap(([,...corners]) => corners)),1);

// A geometry of the given corners of another one: [[number of the corner, number of the corner that gives its place]].
function made(T, geometry, corners) {
  const out = new T.BufferGeometry();
  for (const [name,a] of Object.entries(geometry.attributes)) {
    const array = new a.array.constructor(corners.length*a.itemSize), copy = new T.BufferAttribute(array,a.itemSize,a.normalized);
    corners.forEach(([i,place],n) => { for (let k=0;k<a.itemSize;k++) copy.setComponent(n,k,a.getComponent(name === 'position' ? place : i,k)); });
    out.setAttribute(name,copy);
  }
  out.setIndex(new T.BufferAttribute(Uint32Array.from(corners,(_,n) => n),1));
  return out;
}

/** The model for the horizon: every face keeps its colours, picture and light, its corners move to the points of their cells. */
export function distant(T, geometry, cell) {
  const index = geometry.index.array;
  return made(T,geometry,gathered(geometry,cell).flatMap(([t,...places]) => places.map((place,k) => [index[t+k],place])));
}

// The number of the part of a model that each of its points belongs to: parts share no point.
function partsOf(geometry) {
  const p = geometry.attributes.position, index = geometry.index.array, ids = new Map(), root = [];
  const find = i => { while (root[i] !== i) i = root[i] = root[root[i]]; return i; };
  const point = Array.from({length:p.count},(_,i) => {
    const key = [p.getX(i),p.getY(i),p.getZ(i)].map(v => Math.round(v*1e3)).join();
    if (!ids.has(key)) { ids.set(key,root.length); root.push(root.length); }
    return ids.get(key);
  });
  for (let i=0;i<index.length;i+=3) for (const k of [1,2]) root[find(point[index[i+k]])] = find(point[index[i]]);
  return point.map(find);
}

// The parts of a model, each with its box and its corners.
function pieces(T, geometry) {
  const p = geometry.attributes.position, part = partsOf(geometry), parts = new Map(), at = new T.Vector3();
  for (const i of geometry.index.array) {
    if (!parts.has(part[i])) parts.set(part[i],{box:new T.Box3(),corners:[]});
    const one = parts.get(part[i]);
    one.box.expandByPoint(at.fromBufferAttribute(p,i));
    one.corners.push(i);
  }
  return [...parts.values()];
}

/** A model whose straight bars (rails cut into many pieces along their length) are one piece each. The shape stays the same. */
export function wholeBars(T, geometry) {
  const p = geometry.attributes.position, size = new T.Vector3(), corners = [], mm = v => Math.round(v*1e3);
  for (const {box,corners:own} of pieces(T,geometry)) {
    const sides = box.getSize(size).toArray(), long = sides.indexOf(Math.max(...sides)), at = i => [p.getX(i),p.getY(i),p.getZ(i)];
    const edge = i => at(i).filter((_,k) => k !== long).map(mm).join(), start = new Map(), low = mm(box.min.getComponent(long)), high = mm(box.max.getComponent(long));
    for (const i of own) if (mm(at(i)[long]) === low) start.set(edge(i),i);
    // Straight: four edges, and every point lies on one of them.
    const bar = start.size === 4 && own.every(i => start.has(edge(i)));
    for (let t=0;t<own.length;t+=3) {
      const tri = own.slice(t,t+3), to = bar ? tri.map(i => mm(at(i)[long]) === high ? i : start.get(edge(i))) : tri;
      if (new Set(to.map(i => at(i).map(mm).join())).size === 3) tri.forEach((i,k) => corners.push([i,to[k]]));
    }
  }
  return corners.length < geometry.index.count ? made(T,geometry,corners) : null;
}

/** Only the parts of a model whose box `keep` wants. */
export const partsWhere = (T, geometry, keep) => made(T,geometry,pieces(T,geometry).filter(({box}) => keep(box)).flatMap(({corners}) => corners.map(i => [i,i])));

/**
 * A house or a stall from some metres away: only its small many-sided things (fish, fruit, flowers, rolls of cloth) get coarser, each for
 * itself, by points of `cell` metres. Null when that saves next to nothing.
 */
export function smallCoarse(T, geometry, {cell = .1, size = .8, least = 20} = {}) {
  const p = geometry.attributes.position, index = geometry.index.array, at = new T.Vector3(), corners = [];
  for (const {box,corners:own} of pieces(T,geometry)) {
    if (own.length < 3*least || Math.max(...box.getSize(at).toArray()) > size) for (const i of own) corners.push([i,i]);
    // Its cells lie evenly round its own middle, so that a round thing stays even.
    else for (const [t,...places] of gathered({attributes:{position:p},index:{array:own}},cell,box.getCenter(new T.Vector3()).toArray())) places.forEach((place,k) => corners.push([own[t+k],place]));
  }
  return corners.length < index.length*.95 ? made(T,geometry,corners) : null;
}

// The corners of the parts of a house that are worth a shadow: all but bars, frames and brackets, none of whose shadows is wider than `least` metres.
function worthShadow(T, geometry, least = .3, long = 1.6) {
  const p = geometry.attributes.position, index = geometry.index.array, part = partsOf(geometry), boxes = new Map(), at = new T.Vector3();
  for (const i of index) {
    if (!boxes.has(part[i])) boxes.set(part[i],new T.Box3());
    boxes.get(part[i]).expandByPoint(at.fromBufferAttribute(p,i));
  }
  const worth = new Map([...boxes].map(([key,box]) => { const s = box.getSize(at).toArray().sort((a,b) => a-b); return [key,s[1] >= .6 || s[1] >= least && s[2] >= long]; }));
  return Array.from(index).filter(i => worth.get(part[i]));
}

/** A house without the parts that are not worth a shadow. */
export const caster = (T, geometry) => made(T,geometry,worthShadow(T,geometry).map(i => [i,i]));
/** A house of its own (not one of the town's batch) that throws the shadow of those parts only. */
export const houseShadow = (T, mesh) => shadowOf(mesh,worthShadow(T,mesh.geometry));

/** A mesh that throws the shadow of its coarse copy. */
export const lightShadow = (T, mesh, cell) => shadowOf(mesh,gathered(mesh.geometry,cell).flatMap(([,...corners]) => corners));

// The triangles for the shadow stand behind the mesh's own in the same list, and each pass draws its part.
function shadowOf(mesh, corners) {
  const {geometry} = mesh, own = Array.from(geometry.index.array), show = () => geometry.setDrawRange(0,own.length);
  geometry.setIndex(own.concat(corners));
  mesh.onBeforeShadow = () => geometry.setDrawRange(own.length,Infinity);
  mesh.onAfterShadow = show;
  show();
  return mesh;
}

/**
 * The material with which a thing that is let go again throws its shadow. All other meshes share one, and that keeps the last picture
 * it was given: after the thing is gone it would load the picture once more, for good. Let this one go with the thing.
 */
export const ownDepth = T => new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});

/** A crown of leaves for afar: one card in `every`, grown so that the crown stays as full. */
export function sparse(T, geometry, every) {
  const index = geometry.index.array, part = partsOf(geometry), keys = [...new Set(part)], kept = new Set(keys.filter((_,i) => i%every === 0));
  const out = made(T,geometry,Array.from(index).filter(i => kept.has(part[i])).map(i => [i,i])), p = out.attributes.position;
  const from = Array.from(index).filter(i => kept.has(part[i])).map(i => part[i]), middle = new Map(), at = new T.Vector3();
  from.forEach((key,i) => { const m = middle.get(key) ?? [new T.Vector3(),0]; m[0].add(at.fromBufferAttribute(p,i)); m[1]++; middle.set(key,m); });
  for (const m of middle.values()) m[0].divideScalar(m[1]);
  from.forEach((key,i) => { const m = middle.get(key)[0]; at.fromBufferAttribute(p,i).sub(m).multiplyScalar(Math.sqrt(every)).add(m); p.setXYZ(i,at.x,at.y,at.z); });
  return out;
}

/**
 * A gabled house for the horizon in 14 triangles: four walls, two gables, two slopes, with the sizes of its type. Every side takes the
 * colours and the piece of the picture of the largest face of the far model that looks the same way.
 */
export function plainHouse(T, geometry, {width, depth, eave, ridge, roof}, out = .45) {
  const across = roof === 'gable-front', x = (across ? width : depth)/2, z = (across ? depth : width)/2, index = geometry.index.array, p = geometry.attributes.position;
  // Built with the ridge along z, turned afterwards when it runs along x.
  const turn = v => across ? v : [v[2],v[1],-v[0]], slope = [ridge-eave,x];
  const quad = (a,b,c,d) => [[a,b,c],[a,c,d]];
  const sides = [
    [[0,0,1],[...quad([-x,0,z],[x,0,z],[x,eave,z],[-x,eave,z]),[[-x,eave,z],[x,eave,z],[0,ridge,z]]]],
    [[0,0,-1],[...quad([x,0,-z],[-x,0,-z],[-x,eave,-z],[x,eave,-z]),[[x,eave,-z],[-x,eave,-z],[0,ridge,-z]]]],
    [[1,0,0],quad([x,0,z],[x,0,-z],[x,eave,-z],[x,eave,z])],
    [[-1,0,0],quad([-x,0,-z],[-x,0,z],[-x,eave,z],[-x,eave,-z])],
    [[slope[0],slope[1],0],quad([x+out,eave,z+out],[x+out,eave,-z-out],[0,ridge,-z-out],[0,ridge,z+out])],
    [[-slope[0],slope[1],0],quad([-x-out,eave,-z-out],[-x-out,eave,z+out],[0,ridge,z+out],[0,ridge,-z-out])]
  ];
  const [a,b,c,way] = Array.from({length:4},() => new T.Vector3()), faces = [];
  for (let i=0;i<index.length;i+=3) {
    a.fromBufferAttribute(p,index[i]); b.fromBufferAttribute(p,index[i+1]).sub(a); c.fromBufferAttribute(p,index[i+2]).sub(a);
    b.cross(c);
    faces.push([i,b.length(),b.clone().normalize()]);
  }
  const corners = [], places = [];
  for (const [direction,triangles] of sides) {
    way.fromArray(turn(direction)).normalize();
    const [from] = faces.reduce((best,f) => f[2].dot(way) > .85 && (!best || f[1] > best[1]) ? f : best,null) ?? faces[0];
    for (const t of triangles) t.forEach((corner,k) => { corners.push([index[from+k],0]); places.push(turn(corner)); });
  }
  const house = made(T,geometry,corners);
  places.forEach((q,i) => house.attributes.position.setXYZ(i,...q));
  house.computeVertexNormals();
  return house;
}
