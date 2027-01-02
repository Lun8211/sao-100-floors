// Shop houses that have a model of their own (a city.json building whose type names a `model`). The town draws the other houses
// from town.glb, so these are left out of that batch and come from <model>.glb near and <model>_low.glb far.
import * as T from 'three';
import { must } from './files.js';
import { dropDecks } from './texture-budget.js';
import { houseShadow, smallCoarse } from './fewer.js';

const nearRange = {laptop:62,phone:30};
// Metres from which a phone draws the small round things on show (fruit, pots, tools) coarser, as the houses of the town do.
const goods = 8;

export async function placeShopHouses(scene, city) {
  const houses = [];
  for (const b of city.buildings) {
    const type = city.types[b.type];
    if (!type.model) continue;
    const [near,far] = await Promise.all([must(`./${type.model}.glb`),must(`./${type.model}_low.glb`)]);
    const group = new T.Group();
    group.position.set(b.center[0],b.level,-b.center[1]);
    group.rotation.y = (b.rot ?? 0)*Math.PI/180;
    // The deck over the water belongs only where the back of the house stands on water.
    const models = [near.scene,far.scene];
    for (const model of models) {
      if (!type.deck) dropDecks(model);
      group.add(model);
    }
    const middle = near.scene.clone(true);
    middle.visible = false;
    middle.traverse(o => { if (o.isMesh && o.geometry.index) o.geometry = smallCoarse(T,o.geometry) ?? o.geometry; });
    group.add(middle);
    for (const model of [near.scene,middle]) model.traverse(o => { if (o.isMesh && o.geometry.index) houseShadow(T,o); });
    houses.push({group,near:near.scene,middle,far:far.scene,x:b.center[0],z:-b.center[1],close:null});
    scene.add(group);
  }
  /** What hides things from the eye: the far models as they are, open front and all, without their glass. */
  function screens() {
    const list = [];
    for (const {group,far} of houses) {
      group.updateMatrixWorld(true);
      far.traverse(o => {
        if (!o.isMesh || o.material.transparent || o.material.alphaTest) return;
        const screen = new T.Mesh(o.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}));
        o.matrixWorld.decompose(screen.position,screen.quaternion,screen.scale);
        list.push(screen);
      });
    }
    return list;
  }
  return {houses,screens,update(p,quality) {
    const range = nearRange[quality === 'laptop' ? 'laptop' : 'phone'];
    for (const h of houses) {
      const away = Math.hypot(h.x-p.x,h.z-p.z), close = away < range+(h.close ? 4 : 0), light = quality !== 'laptop' && away > goods-(h.light ? 1 : 0);
      if (close === h.close && light === h.light) continue;
      h.close = close;
      h.light = light;
      h.near.visible = close && !light;
      h.middle.visible = close && light;
      h.far.visible = !close;
    }
  }};
}
