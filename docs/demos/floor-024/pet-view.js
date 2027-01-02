import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { later } from './files.js';

const near = 90; // metres; a pet farther away is neither loaded nor drawn

// The pets of pets.js, each loaded by its file name the first time it is near. Clips: Idle, Walk, Sit (Run falls back to Walk, speeded up).
export function createPetView(scene, {pets, height}) {
  const group = new T.Group(), shown = new Map();
  group.name = 'pets';
  scene.add(group);
  async function load(entry) {
    const {scene:source,animations} = await getSmartGltfLoader().loadAsync(entry.file);
    const model = clone(source), mixer = new T.AnimationMixer(model), actions = {};
    for (const a of animations) actions[a.name] = mixer.clipAction(a);
    actions.Run ??= actions.Walk;
    group.add(model);
    return {model,mixer,actions,mode:null,at:null};
  }
  return {
    group,
    update(player, dt) {
      const list = pets.visible().filter(p => Math.hypot(player.x-p.x,-player.z-p.y) < near), keep = new Set(list.map(p => p.id));
      for (const [id,item] of shown) if (!keep.has(id) && item.ready) item.ready.model.visible = false;
      for (const p of list) {
        let item = shown.get(p.id);
        if (!item) {
          item = {ready:null};
          shown.set(p.id,item);
          load(p).then(r => { item.ready = r; }).catch(error => { console.warn(error); later(() => shown.delete(p.id)); });
        }
        const r = item.ready;
        if (!r) continue;
        r.model.visible = true;
        const y = height(p.x,-p.y) ?? r.model.position.y;
        if (r.at && Math.hypot(p.x-r.at[0],p.y-r.at[1]) > .01) r.model.rotation.y = Math.atan2(p.x-r.at[0],-(p.y-r.at[1]));
        r.at = [p.x,p.y];
        r.model.position.set(p.x,y,-p.y);
        if (r.mode !== p.mode) {
          const next = r.actions[{idle:'Idle',walk:'Walk',run:'Run',sit:'Sit'}[p.mode]] ?? r.actions.Idle;
          r.current?.fadeOut(.2);
          next?.reset().fadeIn(.2).play();
          if (next && p.mode === 'run') next.timeScale = 1.6; else if (next) next.timeScale = 1;
          r.current = next; r.mode = p.mode;
        }
        r.mixer.update(dt);
      }
    }
  };
}
