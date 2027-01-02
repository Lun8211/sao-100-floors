// The light shadows of the heroes: what the sun sees of a hero is a stand-in of about 1,300 triangles on the same bones, and of a sword
// its coarse outline. The stand-in stands behind the body's own triangles in the same geometry and each pass draws its part, so there is
// no second object, no second skeleton and no further draw call. Any floor may use it: T comes from the caller.

const ends = new WeakMap(); // geometry -> how many numbers of its list belong to the body itself

// In the shadow pass a mesh draws what stands behind its own triangles, at every other time only its own.
function split(mesh) {
  mesh.onBeforeShadow = () => { const own = ends.get(mesh.geometry); if (own) mesh.geometry.setDrawRange(own,Infinity); };
  mesh.onAfterShadow = () => { const own = ends.get(mesh.geometry); if (own) mesh.geometry.setDrawRange(0,own); };
}

/** `body` (skinned) throws the shadow of `shade`, another skinned mesh with the same bones in the same order. */
export function castBy(T, body, shade) {
  const names = m => m.skeleton.bones.map(b => b.name).join();
  if (names(body) !== names(shade)) throw new Error('影子模型的骨架與角色不同');
  const {geometry} = body, light = shade.geometry, first = geometry.attributes.position.count, more = light.attributes.position.count, own = geometry.index.count;
  const longer = (a, b) => {
    const array = new a.array.constructor((first+more)*a.itemSize), out = new T.BufferAttribute(array,a.itemSize,a.normalized);
    for (const [from,count,at] of [[a,first,0],[b,more,first]]) for (let i=0;from && i<count;i++) for (let k=0;k<a.itemSize;k++) out.setComponent(at+i,k,from.getComponent(i,k));
    return out;
  };
  // The points of the body alone: poses.js measures them for the roll, and the stand-in is a little wider in places.
  geometry.userData.built ??= geometry.attributes.position;
  for (const [name,a] of Object.entries(geometry.attributes)) geometry.setAttribute(name,longer(a,light.attributes[name]));
  for (const [name,list] of Object.entries(geometry.morphAttributes)) geometry.morphAttributes[name] = list.map(a => longer(a));
  const list = new (first+more > 65535 ? Uint32Array : Uint16Array)(own+light.index.count);
  list.set(geometry.index.array);
  list.set(Array.from(light.index.array,i => i+first),own);
  geometry.setIndex(new T.BufferAttribute(list,1));
  geometry.setDrawRange(0,own);
  ends.set(geometry,own);
  body.userData.ownShadow = true; // no light twin to wait for
  split(body);
}

// The triangles that are left when all points of one cell of `cell` metres are joined at the first of them, as numbers of those points.
function gathered({attributes:{position:p}, index}, cell) {
  const first = new Map(), to = Array.from({length:p.count},(_,i) => {
    const key = [p.getX(i),p.getY(i),p.getZ(i)].map(v => Math.round(v/cell)).join();
    if (!first.has(key)) first.set(key,i);
    return first.get(key);
  });
  const left = new Map();
  for (let t=0;t<index.count;t+=3) {
    const corners = [0,1,2].map(k => to[index.getX(t+k)]), key = [...corners].sort((a,b) => a-b).join();
    // One side is enough: a sword is drawn from both in the shadow pass.
    if (new Set(corners).size === 3 && !left.has(key)) left.set(key,corners);
  }
  return [...left.values()].flat();
}

/** A sword or scabbard whose shadow is made of its points joined within `cell` metres; it may change its geometry later. */
export function outlineOnly(mesh, cell = .02) {
  const ready = () => {
    const {geometry} = mesh;
    if (ends.has(geometry)) return;
    const own = Array.from(geometry.index.array);
    geometry.setIndex(own.concat(gathered(geometry,cell)));
    geometry.setDrawRange(0,own.length);
    ends.set(geometry,own.length);
  };
  split(mesh);
  return Object.assign(ready,{mesh});
}

/** The files of hero `id`: the body for this device and its stand-in. Without the stand-in the body throws its own shadow as before. */
export async function loadHero(T, load, id, small, folder = './') {
  const [{scene},shade] = await Promise.all([load(`${folder}hero_${id}${small ? '_phone' : ''}.glb`),load(`${folder}hero_${id}_shade.glb`).catch(() => null)]);
  const skinned = root => { let found; root.traverse(n => { if (n.isSkinnedMesh) found = n; }); return found; };
  if (shade) { const other = skinned(shade.scene); castBy(T,skinned(scene),other); other.geometry.dispose(); }
  return scene;
}
