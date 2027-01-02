// The outermost points of the skin on every bone, in the bone's own space: enough to know how a posed body lies on the ground
// without looking at each vertex.

// carriers: the bones of trunk and legs, whose points are kept with every bone they follow: at the seat and the shoulders the
// skin is drawn from two sides. loose: names of bones (hair) whose skin is no part of the body. headroom: how far the head keeps off.
// fits: tells of a bone and a point in its own space whether that is body and not a coat; without it everything is.
// position: the skin to measure, where the drawn one was changed after it was built.
// hulls: points by bone. outer: the points of the carriers, for lowest().
export function measureSkin(T, mesh, {carriers, loose = null, head = null, headroom = 0, fits = null, position = mesh.geometry.attributes.position}) {
  const V = (...a) => new T.Vector3(...a);
  const {skinIndex,skinWeight} = mesh.geometry.attributes, ways = [], p = V();
  for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (x || y || z) ways.push(V(x,y,z).normalize());
  const best = mesh.skeleton.bones.map(() => ways.map(() => ({far:-Infinity,at:V()}))), pull = mesh.skeleton.boneInverses.map(m => m.clone().multiply(mesh.bindMatrix));
  const strand = i => loose && [0,1,2,3].reduce((sum,j) => sum+(loose.test(mesh.skeleton.bones[skinIndex.getComponent(i,j)].name) ? skinWeight.getComponent(i,j) : 0),0) > .1;
  for (let i = 0; i < position.count; i++) for (let j = 0; j < 4 && !strand(i); j++) {
    if (skinWeight.getComponent(i,j) < .3) continue;
    const b = skinIndex.getComponent(i,j);
    p.fromBufferAttribute(position,i).applyMatrix4(pull[b]);
    if (fits && !fits(mesh.skeleton.bones[b],p)) continue;
    ways.forEach((way,k) => { const far = p.dot(way), seat = best[b][k]; if (far > seat.far) { seat.far = far; seat.i = i; seat.at.copy(p); } });
  }
  const hulls = new Map(mesh.skeleton.bones.map((bone,b) => [bone,[...new Map(best[b].filter(e => e.far > -Infinity).map(e => [e.at.toArray().join(),e.at])).values()]]));
  const seen = new Set(best.flatMap((seats,b) => carriers.includes(mesh.skeleton.bones[b]) ? seats.filter(e => e.i !== undefined).map(e => e.i) : []));
  const outer = [...seen].map(i => ({parts:[0,1,2,3].map(j => ({bone:mesh.skeleton.bones[skinIndex.getComponent(i,j)],share:skinWeight.getComponent(i,j),at:V().fromBufferAttribute(position,i).applyMatrix4(pull[skinIndex.getComponent(i,j)])})).filter(e => e.share > 0)}));
  for (const point of outer) point.spare = point.parts.some(({bone,share}) => bone === head && share >= .5) ? headroom : 0;
  return {hulls,outer};
}
// The height of the lowest of these points. height: takes a point of the world, which it may change, to its height over the ground.
// The bones' world matrices have to be up to date. work: a Vector3 to compute with.
export function lowest(outer, height, work) {
  let low = Infinity;
  for (const {parts,spare} of outer) low = Math.min(low,parts.reduce((sum,{bone,share,at}) => sum+share*height(work.copy(at).applyMatrix4(bone.matrixWorld)),0)-spare);
  return low;
}
