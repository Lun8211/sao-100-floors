// A mesh that reaches all round the lake or far along it is one draw, and one box round it is always in the picture. Its triangles are
// kept in parts, one after another, and only the run of parts that can be seen is drawn: a few spheres a frame, still one draw.

/** The run of parts to draw as [first, count] when `seen` tells which are in sight; in a ring the run may go past the last part. */
export function runOf(seen, ring) {
  const n = seen.length;
  if (!seen.includes(true)) return [0,0];
  if (!ring) { const first = seen.indexOf(true); return [first,seen.lastIndexOf(true)-first+1]; }
  // Everything but the longest gap.
  let gap = 0, after = 0;
  for (let i=0,now=0;i<2*n;i++) {
    now = seen[i%n] ? 0 : now+1;
    if (now > gap) { gap = now; after = (i+1)%n; }
  }
  return [after,n-gap];
}

/**
 * Draws only the parts of `mesh` in sight. A `ring` round the middle of the floor is cut by the angle (within a part the triangles keep
 * their order), anything else by the order of its triangles. `room`: metres by which the shader may move a point. The mesh stands at the origin.
 */
export function onlyInView(T, mesh, {parts = 48, ring = false, room = 0} = {}) {
  const {geometry} = mesh, at = geometry.attributes.position, from = Array.from(geometry.index.array), total = from.length/3;
  const lists = Array.from({length:parts},() => []), balls = [], pieces = [], p = new T.Vector3(), box = new T.Box3();
  for (let t=0;t<total;t++) {
    const corners = from.slice(t*3,t*3+3), turn = Math.atan2(...['getZ','getX'].map(get => corners.reduce((s,i) => s+at[get](i),0)))/(2*Math.PI)+.5;
    lists[Math.min(parts-1,Math.floor((ring ? turn : t/total)*parts))].push(...corners);
  }
  for (const list of lists) {
    box.makeEmpty();
    for (const i of list) box.expandByPoint(p.fromBufferAttribute(at,i));
    const ball = box.getBoundingSphere(new T.Sphere());
    ball.radius += room;
    pieces.push({min:box.min.clone(),max:box.max.clone(),hidden:0,away:true});
    balls.push(ball);
  }
  const starts = [0], twice = ring ? [...lists,...lists] : lists;
  for (const list of twice) starts.push(starts.at(-1)+list.length);
  geometry.setIndex(twice.flat());
  const cone = new T.Frustum(), view = new T.Matrix4();
  mesh.frustumCulled = false;
  // For who knows what stands behind the houses: a part marked hidden is left out.
  mesh.userData.pieces = pieces.filter((_,i) => lists[i].length);
  mesh.onBeforeRender = (renderer,scene,camera) => {
    cone.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const [first,count] = runOf(balls.map((b,i) => lists[i].length > 0 && !pieces[i].hidden && cone.intersectsSphere(b)),ring);
    // A start behind the last triangle leaves the draw out.
    if (count) geometry.setDrawRange(starts[first],starts[first+count]-starts[first]); else geometry.setDrawRange(starts.at(-1)+3,0);
  };
  return mesh;
}

/** The run of `parts` pieces of a ring round its own axis that faces an eye at angle `eye`, when `share` of the round is drawn: [first, count]. */
export function facingRun(eye, parts, share) {
  const count = Math.min(parts,Math.ceil(parts*share)+1);
  return [((Math.floor((eye/(2*Math.PI)+.5)*parts)-(count-1)/2 | 0)%parts+parts)%parts,count];
}

/**
 * For a solid round thing like a fir: draws only the side towards the camera, its back is behind it. It stands round `axis` [x, z]. Triangles below `foot` (both in the mesh's own measure)
 * can be seen under the branches from every side: they come back as a mesh of their own, or null.
 */
export function onlyFacing(T, mesh, {parts = 24, share = .52, foot = -Infinity, axis = [0,0]} = {}) {
  const {geometry} = mesh, at = geometry.attributes.position, from = Array.from(geometry.index.array), lists = Array.from({length:parts},() => []), low = [];
  for (let t=0;t<from.length;t+=3) {
    const corners = from.slice(t,t+3), sum = get => corners.reduce((s,i) => s+at[get](i),0);
    if (Math.min(...corners.map(i => at.getY(i))) < foot) low.push(...corners);
    else lists[Math.min(parts-1,Math.floor((Math.atan2(sum('getZ')/3-axis[1],sum('getX')/3-axis[0])/(2*Math.PI)+.5)*parts))].push(...corners);
  }
  let below = null;
  if (low.length) {
    const shape = new T.BufferGeometry();
    for (const [name,a] of Object.entries(geometry.attributes)) shape.setAttribute(name,a);
    shape.setIndex(low);
    below = new T.Mesh(shape,mesh.material);
    below.castShadow = mesh.castShadow;
    below.receiveShadow = mesh.receiveShadow;
  }
  const starts = [0];
  for (const list of [...lists,...lists]) starts.push(starts.at(-1)+list.length);
  geometry.setIndex([...lists,...lists].flat());
  const eye = new T.Vector3();
  geometry.setDrawRange(0,starts[parts]);
  mesh.onBeforeRender = (renderer,scene,camera) => {
    mesh.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld));
    const [first,count] = facingRun(Math.atan2(eye.z-axis[1],eye.x-axis[0]),parts,share);
    geometry.setDrawRange(starts[first],starts[first+count]-starts[first]);
  };
  return below;
}
