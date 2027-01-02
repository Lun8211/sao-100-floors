// Things lying on the ground after a kill. One instanced mesh draws them all (one draw call), and the nearest one in reach can be taken.
// The player takes it through the same current-target mechanism as the other things to walk up to: a prompt, then world.interact.
import * as T from 'three';
import { items } from './drops-data.js';

export const reach = 2.2, most = 24, life = 180; // metres, pieces lying about at once, seconds before one goes
const colors = {common:new T.Color(0xf2d98a),rare:new T.Color(0x8fe8ff)};

export function createLoot(scene, bag, { claim } = {}) {
  const mesh = new T.InstancedMesh(new T.OctahedronGeometry(.2,0),new T.MeshBasicMaterial({color:0xffffff,fog:true}),most), list = [], zero = new T.Matrix4().makeScale(0,0,0), dummy = new T.Object3D();
  mesh.frustumCulled = false;
  mesh.name = 'loot';
  mesh.userData.flat = true;
  mesh.castShadow = mesh.receiveShadow = false;
  for (let i=0;i<most;i++) { mesh.setMatrixAt(i,zero); mesh.setColorAt(i,colors.common); }
  scene.add(mesh);
  let clock = 0;
  function place() {
    for (let i=0;i<most;i++) {
      const piece = list[i];
      if (!piece) { mesh.setMatrixAt(i,zero); continue; }
      dummy.position.set(piece.x,piece.y+.55+Math.sin(clock*2.4+i)*.06,piece.z);
      dummy.rotation.set(0,clock*1.6+i,0);
      dummy.scale.setScalar(piece.rare ? 1.25 : 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      mesh.setColorAt(i,piece.rare ? colors.rare : colors.common);
    }
    mesh.visible = list.length > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  const gap = (piece, p) => Math.hypot(piece.x-p.x,piece.z-p.z);
  const nearest = p => list.filter(piece => gap(piece,p) <= reach && Math.abs(piece.y-p.y) < 2.5).sort((a,b) => gap(a,p)-gap(b,p))[0];
  place();
  return {
    get pieces() { return list.length; },
    get list() { return list.map(({id,rare,x,y,z}) => ({id,rare,x,y,z})); },
    // Pieces fall in a small ring round the monster, `drops` being [{id, rare}].
    drop(x, y, z, drops) {
      drops.forEach(({id,rare},i) => {
        const turn = Math.PI*2*(i+Math.random()*.3)/Math.max(1,drops.length), far = drops.length > 1 ? .7 : 0;
        list.push({id,rare,x:x+Math.cos(turn)*far,y,z:z+Math.sin(turn)*far,left:life});
      });
      while (list.length > most) list.shift();
      place();
    },
    restore(drops) {
      for (const drop of drops) {
        if (list.some(piece => piece.key === drop.key)) continue;
        const [x, y, z] = drop.position;
        const item = drop.item;
        list.push({ id: item.localId ?? item.itemId, key: drop.key, rare: item.rare ?? item.category === 'equipment',
          name: item.name, x, y, z, expires: drop.expires, left: Math.max(0, (drop.expires - Date.now()) / 1000) });
      }
      while (list.length > most) list.shift();
      place();
    },
    // The prompt of the nearest piece in reach, or null.
    prompt(p) {
      const piece = nearest(p);
      return piece ? {target:'loot',label:'拾取 '+(piece.name ?? items[piece.id]?.[0] ?? piece.id),item:piece.id} : null;
    },
    // Takes it into the bag. {ok, id, name, rare}, or null when nothing is in reach; ok is false when the bag is full.
    take(p) {
      const piece = nearest(p);
      if (!piece) return null;
      if (piece.key) {
        if (piece.pending) return null;
        piece.pending = true;
        return claim(piece.key).then(receipt => {
          piece.pending = false;
          if (receipt.status === 'collected' || receipt.status === 'missing') {
            const index = list.indexOf(piece);
            if (index >= 0) list.splice(index, 1);
            place();
          }
          return { receipt, name: piece.name, rare: piece.rare };
        });
      }
      const ok = bag.add(piece.id);
      if (ok) { list.splice(list.indexOf(piece),1); place(); }
      return {ok,id:piece.id,name:items[piece.id]?.[0] ?? piece.id,rare:piece.rare};
    },
    update(dt) {
      clock += dt;
      if (!list.length) return;
      const now = Date.now();
      for (let i=list.length-1;i>=0;i--) if ((list[i].left -= dt) <= 0 || list[i].expires <= now) list.splice(i,1);
      place();
    },
    clear() { list.length = 0; place(); },
    dispose() { scene.remove(mesh); mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose(); }
  };
}
