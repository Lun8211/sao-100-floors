import * as T from 'three';
import { later } from './files.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { lightTownsfolk } from './people-light.js';
import { joined } from './joined.js';
import { lighten, lodFile } from './npcs.js';
import { smallCoarse } from './fewer.js';
import { needed, shaded } from './folk-places.js';
import { herbalist } from './herb-data.js';

// 葛芸 (folk_herbalist.glb, Idle) and her cart (herb_cart.glb). The cart stays all day and the player cannot walk through it (cartBlockers); she stands
// behind it only while she works (hours in herbalist.hours). Until the cart file arrives, or when it fails, a few boxes stand in for it.
export function createHerbalist(scene, {height = () => .8, quality = () => 'laptop'} = {}) {
  const [cx,cy] = herbalist.cart.at, [kx,ky] = herbalist.keeper.at;
  const root = new T.Group(), group = new T.Group(), boxes = new T.Group();
  root.visible = false;
  const wood = new T.MeshStandardMaterial({color:0x7a5a3a,roughness:.9}), cloth = new T.MeshStandardMaterial({color:0x4f8a55,roughness:1});
  const [w,d] = herbalist.cart.size;
  const box = (sx,sy,sz,x,y,z,material) => { const m = new T.Mesh(new T.BoxGeometry(sx,sy,sz),material); m.position.set(x,y,z); boxes.add(m); return m; };
  box(w,.8,d,0,.4,0,wood);
  box(w+.2,.08,d+.2,0,.84,0,wood);
  for (const sx of [-1,1]) box(.08,2.2,.08,sx*(w/2),1.1,-d/2+.05,wood);
  box(w+.5,.08,d+.7,0,3.1,-.1,cloth).rotation.x = .12;
  group.add(boxes);
  group.position.set(cx,height(cx,-cy)||.8,-cy);
  group.rotation.y = herbalist.cart.yaw;
  root.add(group);
  scene.add(root);
  const at = new T.Vector3(kx,.8,-ky);
  // Bunches and pots of the cart get coarser from some metres on.
  const coarse = [], coarser = {laptop:23,phone:10};
  let away = false;
  let model = null, mixer = null, body = null, asked = false, cartAsked = false, time = 0, open = false, cart = null, seen = 1;
  const loader = getSmartGltfLoader();
  function fetchCart() {
    cartAsked = true;
    loader.loadAsync(herbalist.cart.file).then(({scene:source}) => {
      cart = clone(source);
      cart.position.x = herbalist.cart.shift;
      group.add(cart);
      cart.traverse(o => { const plain = o.isMesh && smallCoarse(T,o.geometry); if (plain) coarse.push([o,o.geometry,plain]); });
      away = false;
      group.remove(boxes);
    }).catch(error => { console.warn(error); later(fetchCart); });
  }
  async function load() {
    asked = true;
    if (!cartAsked) fetchCart();
    const {scene:source,animations} = await loader.loadAsync(lodFile(herbalist.keeper.file,quality()));
    const clip = animations.find(a => a.name === 'Idle');
    if (!clip) throw Error(herbalist.keeper.file+' 缺少動作 Idle');
    model = clone(source);
    model.position.set(kx,height(kx,-ky)||.8,-ky);
    model.rotation.y = herbalist.keeper.yaw;
    body = joined(model);
    mixer = new T.AnimationMixer(model);
    mixer.clipAction(clip).play();
    lightTownsfolk(model);
    root.add(model);
    lighten(body,lodFile(herbalist.keeper.file,quality()));
  }
  return {
    get model() { return model; },
    get cart() { return cart; },
    stand:group,
    get visible() { return open; },
    // The camera near the cart (over its awning, or behind it) sees through it: the awning fades instead of filling the view.
    update(player, hours, dt, camera = null) {
      time += dt;
      if (cart && camera) {
        const near = Math.abs(camera.x-cx) < w/2+1.6 && Math.abs(camera.z+cy) < d/2+1.6 && camera.y < height(cx,-cy)+4.6;
        seen += ((near ? .22 : 1)-seen)*Math.min(1,dt*8);
        cart.traverse(o => { if (o.isMesh) for (const m of [].concat(o.material)) { m.transparent = seen < .99; m.opacity = seen; m.depthWrite = seen > .6; } });
      }
      const distance = at.distanceTo(player), [from,to] = herbalist.hours;
      root.visible = distance < 70;
      const now = distance > coarser[quality() === 'laptop' ? 'laptop' : 'phone']-(away ? 2 : 0);
      if (coarse.length && now !== away) { away = now; for (const [mesh,full,plain] of coarse) mesh.geometry = away ? plain : full; }
      open = root.visible && hours >= from && hours < to;
      if (model) model.visible = open;
      if (!asked && root.visible && needed(distance)) load().catch(error => { console.warn(error); later(() => { asked = false; }); });
      if (!model || !open) return;
      body.castShadow = shaded(distance);
      mixer.update(dt);
    }
  };
}