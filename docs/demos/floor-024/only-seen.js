// Draws of a large still thing only the triangles that can be seen: not those behind the camera, not those turned away from it, and from
// afar the lighter copy of each part. One geometry and one draw call for all of it; what changes is its list of triangles. No approved
// shape is touched. Any place may use it: T comes from the caller.

const cell = 4;   // metres of one patch

/** Splits the triangles into patches that face one way and lie close together. ranges: [{from, to, hub, nearest, furthest, shade}], in
    numbers of the list; `hub` is the point whose distance decides, `shade` marks what is only there for the shadow. `fades`, for paving:
    [[how far a triangle must face up, metres beyond which the others are left out], ...]. */
export function patches(geometry, ranges, size = cell) {
  const {position:p} = geometry.attributes, index = geometry.index.array, found = new Map(), hubs = new Map();
  const at = i => [p.getX(i),p.getY(i),p.getZ(i)];
  for (const {from,to,hub,nearest = 0,furthest = Infinity,shade = false,fades = []} of ranges) {
    const key = [...hub,nearest,furthest].join();
    if (!hubs.has(key)) hubs.set(key,{id:hubs.size,hub,nearest,furthest});
    const tier = hubs.get(key);
    for (let t=from;t<to;t+=3) {
      const [a,b,c] = [at(index[t]),at(index[t+1]),at(index[t+2])], u = b.map((v,k) => v-a[k]), w = c.map((v,k) => v-a[k]);
      const n = [u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]], long = Math.hypot(...n);
      if (long < 1e-9) continue;
      for (let k=0;k<3;k++) n[k] /= long;
      const way = n.reduce((best,v,k) => Math.abs(v) > Math.abs(n[best])+1e-6 ? k : best,0), box = a.map((v,k) => Math.floor((v+b[k]+c[k])/3/size));
      const limit = Math.min(Infinity,...fades.map(([up,most]) => n[1] < up ? most : Infinity));
      const name = `${limit},${tier.id},${shade},${way},${n[way] < 0},${box}`;
      if (!found.has(name)) found.set(name,{tier,limit,shade,list:[],faces:[]});
      const patch = found.get(name);
      patch.list.push(index[t],index[t+1],index[t+2]);
      patch.faces.push([...n,-(n[0]*a[0]+n[1]*a[1]+n[2]*a[2])]);
    }
  }
  return {tiers:[...hubs.values()],patches:[...found.values()].map(({tier,limit,shade,list,faces}) => {
    const low = [Infinity,Infinity,Infinity], high = [-Infinity,-Infinity,-Infinity];
    for (const i of list) at(i).forEach((v,k) => { low[k] = Math.min(low[k],v); high[k] = Math.max(high[k],v); });
    const middle = low.map((v,k) => (v+high[k])/2), radius = Math.max(...list.map(i => Math.hypot(...at(i).map((v,k) => v-middle[k]))));
    const sum = [0,1,2].map(k => faces.reduce((s,n) => s+n[k],0)), long = Math.hypot(...sum) || 1, axis = sum.map(v => v/long);
    const least = Math.min(...faces.map(n => n[0]*axis[0]+n[1]*axis[1]+n[2]*axis[2]));
    // Beyond this share of the distance along the axis every triangle shows its back; 2 where they face too many ways.
    return {tier,limit,shade,list:Uint32Array.from(list),planes:Float32Array.from(faces.flat()),middle,radius,axis,back:least > .05 ? Math.sqrt(1-Math.min(1,least)**2) : 2};
  })};
}

/** Whether a camera at `eye`, or anywhere within `slack` metres of it, sees only the backs of a patch. */
export function turnedAway({middle,radius,axis,back}, eye, slack) {
  const x = middle[0]-eye.x, y = middle[1]-eye.y, z = middle[2]-eye.z;
  return x*axis[0]+y*axis[1]+z*axis[2] > back*(Math.hypot(x,y,z)+slack)+radius*(1+back)+slack;
}

/** Copies the triangles of a patch that turn their front to `eye`, or to a point within `slack` metres of it, into `list` from place `n`
    on. Returns the next free place. */
export function facing({list:from,planes}, {x,y,z}, list, n, slack) {
  for (let t=0,k=0;t<from.length;t+=3,k+=4) {
    if (planes[k]*x+planes[k+1]*y+planes[k+2]*z+planes[k+3] < -slack) continue;
    list[n++] = from[t]; list[n++] = from[t+1]; list[n++] = from[t+2];
  }
  return n;
}

/** The same for the shadow map, which holds the sides turned away from the sun. `to`: the way to the sun, of length one. */
export function shaded({list:from,planes}, to, list, n) {
  for (let t=0,k=0;t<from.length;t+=3,k+=4) {
    if (planes[k]*to.x+planes[k+1]*to.y+planes[k+2]*to.z > .02) continue;
    list[n++] = from[t]; list[n++] = from[t+1]; list[n++] = from[t+2];
  }
  return n;
}

/** `sun`: the light whose shadow camera limits what is drawn into the shadow. `twoSided`: backs are drawn as well. `step`, `turn`:
    metres and radians the camera may move before the list is made and sent again; wide margins draw some more and work less often. Returns
    the mesh in a group that chooses anew before it is drawn. */
export function onlySeen(T, geometry, material, ranges, {sun = null, twoSided = false, size = cell, step = .4, turn = .07} = {}) {
  const {tiers,patches:all} = patches(geometry,ranges,size), seen = all.filter(p => !p.shade), shades = all.filter(p => p.shade);
  const total = all.reduce((sum,p) => sum+p.list.length,0), list = new T.BufferAttribute(new Uint32Array(total),1).setUsage(T.DynamicDrawUsage);
  geometry.setIndex(list);
  geometry.setDrawRange(0,0);
  geometry.computeBoundingSphere();
  const mesh = new T.Mesh(geometry,material), group = new T.Object3D();
  mesh.receiveShadow = true;
  let dark = 0, drawn = 0;
  const show = () => geometry.setDrawRange(dark,drawn);
  mesh.onBeforeShadow = () => geometry.setDrawRange(0,dark);
  mesh.onAfterShadow = show;
  const frustum = new T.Frustum(), both = new T.Matrix4(), eye = new T.Vector3(), way = new T.Quaternion(), at = new T.Vector3(), spin = new T.Quaternion(), toSun = new T.Vector3(), middle = new T.Vector3();
  const lens = new T.Matrix4(), light = new T.Matrix4().makeScale(0,0,0);
  let fresh = true;
  // Moving on by a step or turning a little shifts the shadow's box; what lies just outside counts as inside.
  const lightMoved = m => m.elements.some((v,k) => Math.abs(v-light.elements[k]) > (k > 11 ? step : .005));
  function choose(camera) {
    camera.matrixWorld.decompose(at,spin,middle);
    const other = sun && mesh.castShadow && lightMoved(sun.shadow.camera.matrixWorldInverse);
    if (!fresh && !other && at.distanceTo(eye) < step && spin.angleTo(way) < turn && lens.equals(camera.projectionMatrix)) return;
    const stays = !fresh && !other && dark > 0 && mesh.castShadow;   // the shadow's part, which stands first
    fresh = false;
    eye.copy(at); way.copy(spin); lens.copy(camera.projectionMatrix);
    frustum.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem,camera.reversedDepth);
    for (const tier of tiers) {
      const away = Math.hypot(tier.hub[0]-eye.x,tier.hub[1]-eye.y,tier.hub[2]-eye.z);
      tier.on = away >= tier.nearest && away < tier.furthest;
    }
    let n = stays ? dark : 0;
    // Three.js empties the ranges when it sends them; what has not gone out yet goes along.
    const from = list.updateRanges.length ? 0 : n;
    if (sun && mesh.castShadow && !n) {
      light.copy(sun.shadow.camera.matrixWorldInverse);
      const {right,top,matrixWorld} = sun.shadow.camera;
      toSun.setFromMatrixColumn(matrixWorld,2).normalize();   // a camera looks along -z
      for (const p of shades) {
        middle.fromArray(p.middle).applyMatrix4(light);
        const wide = p.radius+2*step;
        if (Math.abs(middle.x) < right+wide && Math.abs(middle.y) < top+wide) n = shaded(p,toSun,list.array,n);
      }
    }
    dark = n;
    each: for (const p of seen) {
      if (!p.tier.on) continue;
      const x = p.middle[0], y = p.middle[1], z = p.middle[2], away = Math.hypot(x-eye.x,y-eye.y,z-eye.z), wide = -p.radius-step-turn*away;
      if (away > p.limit) continue;
      for (let k=0;k<6;k++) { const {normal:a,constant} = frustum.planes[k]; if (a.x*x+a.y*y+a.z*z+constant < wide) continue each; }
      if (twoSided) { list.array.set(p.list,n); n += p.list.length; } else if (!turnedAway(p,eye,step)) n = facing(p,eye,list.array,n,step);
    }
    drawn = n-dark;
    list.clearUpdateRanges();
    list.addUpdateRange(from,n-from);
    list.needsUpdate = n > from;
    show();
  }
  // The renderer asks a level-of-detail object for its choice before it looks at the children: the one moment at which the camera of
  // this very picture is known and the list can still be sent.
  Object.assign(group,{isLOD:true,autoUpdate:true,update:choose});
  group.add(mesh);
  return {group,mesh,again() { fresh = true; }};
}
