// The two workshops of the plaza quay: the modeled shops (smithy.glb, tailor.glb with their _low twins) and the keepers at the counter.
// Where each stands comes from gear-data.js; the models' own extras say where the keeper stands.
import * as T from 'three';
import { loadNpc, lodFile } from './npcs.js';
import { later, must } from './files.js';
import { dropDecks } from './texture-budget.js';
import { houseShadow, partsWhere, smallCoarse } from './fewer.js';

const nearRange = {laptop:62,phone:30}, keeperRange = {laptop:90,phone:45};
/** Metres from which the small wares are drawn coarser. */
const wares = {laptop:23,phone:10};
const keepers = {smithy:'./npc_daiheng.glb',tailor:'./npc_qianxu.glb'};

/** `shops` is gear-data.js's table; `height(x, z)` the ground; `deck(id)` says whether the back of the shop stands on water. */
export async function placeGearShops(scene, shops, {height, deck = () => false, seen:inPicture = () => true}) {
  const placed = [];
  for (const [id,shop] of Object.entries(shops)) {
    const [near,far] = await Promise.all([must(`./${id}.glb`),must(`./${id}_low.glb`)]);
    const [x,y] = shop.model.at, ground = height(x,-y) ?? .8, group = new T.Group();
    group.position.set(x,ground,-y);
    for (const model of [near.scene,far.scene]) {
      if (!deck(id)) dropDecks(model);
      group.add(model);
    }
    const coarse = [], [bx,by] = shop.box.at, [wide,,deep] = shop.box.size, box = new T.Box3();
    // What lies wholly within the closed walls; only the front, to the south, is open, and its side walls reach out over the counter.
    const indoors = b => b.min.x > bx-wide/2+.12 && b.max.x < bx+wide/2-.12 && b.min.z > -by-deep/2+.12 && b.max.z < -by+deep/2+.75;
    group.updateMatrixWorld(true);
    near.scene.traverse(o => {
      if (!o.isMesh || !o.geometry.index) return;
      const plain = smallCoarse(T,o.geometry,{cell:.12});
      if (plain) coarse.push([o,o.geometry,plain,partsWhere(T,plain,b => !indoors(box.copy(b).applyMatrix4(o.matrixWorld)))]);
      houseShadow(T,o);
    });
    scene.add(group);
    // The extras of the near model hold the place of the keeper in Blender metres: x, and y = map y.
    const [sx,sy] = near.scene.getObjectByName(id === 'smithy' ? 'Smithy' : 'Tailor')?.userData[id]?.stand ?? shop.model.stand;
    placed.push({id,coarse,away:0,front:-by+deep/2,x,z:-y,near:near.scene,far:far.scene,keeper:null,at:[x+sx,ground,-(y+sy)],close:null});
  }
  return {
    placed,
    /** `eye` is the camera: from the side or from behind nobody can look in, so what is indoors is left out from some metres on. */
    update(p, quality, dt, talking, eye = p) {
      const q = quality === 'laptop' ? 'laptop' : 'phone';
      for (const s of placed) {
        const d = Math.hypot(s.x-p.x,s.z-p.z), close = d < nearRange[q]+(s.close ? 4 : 0);
        if (close !== s.close) { s.close = close; s.near.visible = close; s.far.visible = !close; }
        const away = d <= wares[q]-(s.away ? 2 : 0) ? 0 : eye.z < s.front-.3 ? 2 : 1;
        if (away !== s.away) { s.away = away; for (const [mesh,...shapes] of s.coarse) mesh.geometry = shapes[away]; }
        const seen = d < keeperRange[q]+(s.seen ? 4 : 0);
        s.seen = seen;
        // The keeper's textures are only loaded once the quay is near.
        if (seen && !s.keeper && !s.loading) {
          s.loading = true;
          loadNpc(lodFile(keepers[s.id],q),s.at,0).then(keeper => { s.keeper = keeper; scene.add(keeper.model); }).catch(error => { console.warn('店主載入失敗 '+s.id,error); later(() => { s.loading = false; }); });
        }
        if (!s.keeper) continue;
        s.keeper.model.visible = seen && away < 2 && inPicture(...s.at);
        if (seen) s.keeper.update(dt,talking(s.id));
      }
    }
  };
}
