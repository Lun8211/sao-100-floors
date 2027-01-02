import * as T from 'three';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { lightTownsfolk } from './people-light.js';
import { joined } from './joined.js';
import { lighten, lodFile } from './npcs.js';
import { later } from './files.js';
import { folk, needed, shaded, shown } from './folk-places.js';

// Townspeople who stand at their trade, breathe, glance and blink. `seen(x, y, z)`: someone out of the picture is not drawn.
export function createFolk(scene, quality = () => 'laptop', seen = () => true) {
  const people = folk.map(({file,center:[x,y],yaw,always},i) => ({file,yaw,always,at:new T.Vector3(x,.8,-y),start:i*1.7,blink:2+i}));
  let time = 0, loading = false;

  async function load(p) {
    loading = p.asked = true;
    try {
      const {scene:model,animations} = await getSmartGltfLoader().loadAsync(lodFile(p.file,quality()));
      const clip = animations.find(a => a.name === 'Idle');
      if (!clip) throw Error(p.file+' 缺少動作 Idle');
      model.position.copy(p.at);
      model.rotation.y = p.yaw;
      p.body = joined(model);
      p.mixer = new T.AnimationMixer(model);
      p.mixer.clipAction(clip).play();
      p.mixer.setTime(p.start);
      p.model = model;
      lightTownsfolk(model);
      lighten(p.body,lodFile(p.file,quality()));
      scene.add(model);
    } finally {
      loading = false;
    }
  }

  return (player,hours,dt) => {
    time += dt;
    for (const p of people) {
      const distance = p.at.distanceTo(player);
      // One file at a time, so that a group does not arrive in a single frame.
      if (!p.asked && !loading && needed(distance)) load(p).catch(error => { console.warn('居民載入失敗 '+p.file,error); later(() => { p.asked = false; }); });
      if (!p.model) continue;
      p.model.visible = shown(distance,hours,p.always) && seen(p.at.x,p.at.y,p.at.z);
      if (!p.model.visible) continue;
      p.body.castShadow = shaded(distance);
      p.mixer.update(dt);
      if (time > p.blink+.16) p.blink = time+2+3*Math.random();
      p.body.morphTargetInfluences[0] = Math.sin(Math.PI*T.MathUtils.clamp((time-p.blink)/.16,0,1));
    }
  };
}
