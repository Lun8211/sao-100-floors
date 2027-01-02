import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { later } from './files.js';
import { ruler } from './ruler-data.js';

const near = 60; // metres

// 橋匠芮 (folk_porter.glb, Idle) at her bench and the cabinet by the wall of the old sluice: one box with two hinges, drawn only when the player is near.
export function createRulerView(scene, {height, phase}) {
  const cab = new T.Group(), [w,h,d] = ruler.cabinet.size;
  const wood = new T.MeshStandardMaterial({color:0x6d4f35,roughness:.85}), iron = new T.MeshStandardMaterial({color:0x40474d,roughness:.5,metalness:.6});
  const body = new T.Mesh(new T.BoxGeometry(w,h,d),wood);
  body.position.y = h/2;
  cab.add(body);
  for (const y of [.35,h-.35]) { const hinge = new T.Mesh(new T.BoxGeometry(.12,.1,d+.06),iron); hinge.position.set(-w/2+.02,y,0); cab.add(hinge); }
  const door = new T.Mesh(new T.BoxGeometry(w-.1,h-.1,.05),wood);
  door.position.set(0,h/2,d/2+.02);
  cab.add(door);
  cab.visible = false;
  scene.add(cab);
  let npc = null, mixer = null, asked = false, ground = null;
  async function load() {
    asked = true;
    const {scene:source,animations} = await getSmartGltfLoader().loadAsync(ruler.file);
    const model = clone(source);
    model.visible = false;
    mixer = new T.AnimationMixer(model);
    const idle = animations.find(a => a.name === 'Idle');
    if (idle) mixer.clipAction(idle).play();
    scene.add(model);
    npc = model;
  }
  return {
    cabinet:cab,
    update(player, dt) {
      const [cx,cy] = ruler.cabinet.center, [nx,ny] = ruler.center;
      const dn = Math.hypot(player.x-nx,-player.z-ny), dc = Math.hypot(player.x-cx,-player.z-cy);
      cab.visible = dc < 100;
      if (cab.visible) {
        ground ??= height(cx,-cy);
        if (ground !== null && ground !== undefined) { cab.position.set(cx,ground,-cy); cab.rotation.y = ruler.cabinet.yaw; } else cab.visible = false;
      }
      if (!asked && dn < near) load().catch(error => { console.warn(error); later(() => { asked = false; }); });
      if (!npc) return;
      npc.visible = dn < near;
      if (!npc.visible) return;
      if (npc.userData.y === undefined) { const y = height(nx,-ny); if (y !== null && y !== undefined) { npc.userData.y = y; npc.position.set(nx,y,-ny); npc.rotation.y = ruler.yaw; } else npc.visible = false; }
      mixer.update(dt);
    }
  };
}
