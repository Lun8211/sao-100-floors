// What the year-end event puts into the scene: the sail tree with its lanterns, lanterns along the harbour boat and the snow near the camera.
// The rules are in winter.js and winter-data.js; the crab is a foe (foe-data.js `frostcrab`) and is drawn by the foe view.
import * as T from 'three';
import { mast, lit, coldZones } from './winter-data.js';
import { terrain } from './reed-ground.js';
import { distant, lightShadow, smallCoarse } from './fewer.js';
import { seeThroughAll } from './see-through.js';
import { spare } from './files.js';

// Metres from which the lanterns of the tree are drawn coarser (the small parts of the mast too), coarser still, and only in outline.
const coarser = {laptop:20,phone:11}, plainer = {laptop:45,phone:20}, outline = {laptop:80,phone:22};
const nearRange = {laptop:24,phone:18};

// `height(x, z)` is the ground under a point of the scene; `open` tells whether the event is on.
// Without its files the game starts all the same: no tree, no lanterns, and `missing` says that nothing stands in the way.
export async function placeWinter(scene, {height, open}) {
  const files = await Promise.all(['winter_mast','winter_mast_low','winter_lantern'].map(n => spare(`./${n}.glb`))).catch(error => { console.warn('冬夜佈置載入失敗',error); return null; });
  if (!files) return {missing:true,group:new T.Group(),body:new T.Group(),snow:0,lit:0,lantern:null,hang() {},update() {},dispose() {}};
  const [near,far,lamp] = files;
  const group = new T.Group(), body = new T.Group(), [cx,cy] = mast.center, x = cx, z = -cy;
  group.position.set(x,height(x,z) ?? 0,z);
  group.add(body);
  // Metres from which the mast is drawn by points `cell` metres apart, about two lines on a phone. From 220 m it is under thirty lines high.
  const [tiny,speck] = [.22,.35].map(cell => {
    const model = far.scene.clone(true);
    model.updateMatrixWorld(true);
    model.traverse(o => { if (o.isMesh && o.geometry.index) o.geometry = distant(T,o.geometry,cell/o.matrixWorld.getMaxScaleOnAxis()); });
    return model;
  }), tinyFrom = 95, dot = {laptop:220,phone:105};
  body.add(near.scene,far.scene,tiny,speck);
  let points = [], bulb = null;
  near.scene.traverse(o => { if (o.userData.winter_mast?.lanterns) points = o.userData.winter_mast.lanterns; });
  lamp.scene.traverse(o => { if (o.isMesh && !bulb) bulb = o; });
  // One draw call for all the lanterns on the tree, and one for those on the boat.
  const material = bulb.material.clone();
  material.emissive = material.emissive?.clone() ?? new T.Color(0xffb35a);
  if (material.emissive.getHex() === 0) material.emissive.set(0xffb35a);
  material.emissiveIntensity = .2;
  function lanterns(list) {
    const mesh = new T.InstancedMesh(bulb.geometry,material,list.length), m = new T.Matrix4();
    list.forEach((p,i) => mesh.setMatrixAt(i,m.makeTranslation(...p)));
    mesh.instanceMatrix.needsUpdate = true;
    return mesh;
  }
  // glTF axes are scene axes here, so the points of the file are used as they are.
  const tree = lanterns(points), whole = bulb.geometry.clone(), plain = smallCoarse(T,bulb.geometry,{cell:.06,size:1}) ?? whole, plainest = distant(T,bulb.geometry,.09), simple = distant(T,bulb.geometry,.13), point = distant(T,bulb.geometry,.22);
  tree.geometry = whole;
  lightShadow(T,tree,.06);
  body.add(tree);
  // Those in the picture come first, and the picture takes only them; the shadows take all.
  const sight = new T.Frustum(), view = new T.Matrix4(), ball = new T.Sphere(new T.Vector3(),1);
  let drawn = points.length, places = '';
  function inPicture(camera) {
    sight.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const list = points.map((p,i) => i), seen = points.map(p => sight.intersectsSphere(Object.assign(ball,{center:ball.center.set(...p).applyMatrix4(tree.matrixWorld)})));
    list.sort((a,b) => seen[b]-seen[a]);
    drawn = seen.filter(Boolean).length;
    const now = list.join();
    if (now === places) return;
    places = now;
    list.forEach((from,i) => tree.setMatrixAt(i,view.makeTranslation(...points[from])));
    tree.instanceMatrix.needsUpdate = true;
  }
  tree.onBeforeRender = () => { tree.count = drawn; };
  tree.onAfterRender = () => { tree.count = points.length; };
  // Its knots, rings and hooks, whole and coarse.
  const small = [];
  near.scene.traverse(o => {
    if (!o.isMesh || !o.geometry.index) return;
    const less = smallCoarse(T,o.geometry,{cell:.07,size:2.5,least:6}) ?? o.geometry, least = distant(T,o.geometry,.08);
    small.push([o,o.geometry,less,least.index.count < less.index.count*.8 ? least : less]);
  });
  near.scene.traverse(o => { if (o.isMesh && o.geometry.index?.count > 900) lightShadow(T,o,.08); });
  // Whoever talks to the two at its foot has the post, the pennants or a lantern right before the camera.
  seeThroughAll(body);
  const glow = new T.PointLight(0xffb060,0,16,1.6);
  glow.position.set(0,2.6,0);
  group.add(glow);
  scene.add(group);

  let boatLamps = null;
  const boatAt = new T.Vector3();
  // The four points of a boat's gunwale, taken from its own mesh: the highest vertex of the outer rail near the quarter points of each side.
  function gunwale(boat) {
    boat.updateMatrixWorld(true);
    const back = new T.Matrix4().copy(boat.matrixWorld).invert(), v = new T.Vector3(), all = [];
    boat.traverse(o => {
      if (!o.isMesh) return;
      const m = new T.Matrix4().multiplyMatrices(back,o.matrixWorld), p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) all.push(v.fromBufferAttribute(p,i).applyMatrix4(m).toArray());
    });
    const range = k => [Math.min(...all.map(p => p[k])),Math.max(...all.map(p => p[k]))];
    const [x0,x1] = range(0), [z0,z1] = range(2), along = x1-x0 >= z1-z0 ? 0 : 2, across = 2-along;
    const [a0,a1] = range(along), [c0,c1] = range(across), mid = (c0+c1)/2, half = (c1-c0)/2;
    const rail = all.filter(p => Math.abs(p[across]-mid) >= half*.8);
    const out = [];
    for (const u of [.25,.75]) for (const side of [-1,1]) {
      const want = [a0+(a1-a0)*u,mid+side*half];
      const near = rail.filter(p => Math.hypot(p[along]-want[0],p[across]-want[1]) <= .4 && Math.sign(p[across]-mid) === side);
      const top = (near.length ? near : rail.filter(p => Math.sign(p[across]-mid) === side)).reduce((a,b) => b[1] > a[1] ? b : a);
      const at = [0,top[1],0];
      at[along] = top[along];
      at[across] = top[across]-side*.06;
      out.push(at);
    }
    return out;
  }
  // Lanterns on the gunwale of a boat; `spots` are in the boat's own axes and come from its mesh unless they are given.
  function hang(boat, spots = gunwale(boat)) {
    if (boatLamps) return spots;
    boatLamps = lanterns(spots);
    boat.add(boatLamps);
    return spots;
  }

  // Thin sheets of ice on the leeward shallows of the reed shore. They only lie on the water and are not ground: nothing stands on them.
  const bay = {x:[-19,-14],y:[1443,1456]}, slabs = [];
  for (let gx = bay.x[0]; gx <= bay.x[1]; gx += .9) for (let gy = bay.y[0]; gy <= bay.y[1]; gy += .9) {
    const r = Math.sin(gx*12.9898+gy*78.233)*43758.5453, j = r-Math.floor(r), h = terrain(gx,gy);
    if (h < -.5 || h > -.05 || j < .45) continue;
    slabs.push({x:gx+(j-.5)*.5,y:gy+(j*7%1-.5)*.5,r:.35+j*.45,yaw:j*6.28});
  }
  const sheets = new T.InstancedMesh(new T.CylinderGeometry(1,1,.03,6),new T.MeshStandardMaterial({color:0xcfe6f2,roughness:.28,metalness:0,emissive:0x7fa6c0,emissiveIntensity:.45,transparent:true,opacity:.72,depthWrite:false}),Math.max(1,slabs.length));
  sheets.count = slabs.length;
  sheets.frustumCulled = false;
  sheets.visible = false;
  scene.add(sheets);
  let ice = -1;
  function freeze(amount) {
    if (Math.abs(amount-ice) < .02) return;
    ice = amount;
    const m = new T.Matrix4(), q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3();
    slabs.forEach((k,i) => {
      q.setFromAxisAngle(new T.Vector3(0,1,0),k.yaw);
      m.compose(p.set(k.x,.015,-k.y),q,s.set(k.r*amount,1,k.r*amount*.8));
      sheets.setMatrixAt(i,m);
    });
    sheets.instanceMatrix.needsUpdate = true;
  }

  // The keepsake lamp is held in front of the camera while its page is open and turns with the page's choice.
  const held = lamp.scene.clone(true), heldMaterial = material.clone();
  heldMaterial.fog = false;
  held.traverse(o => { if (o.isMesh) o.material = heldMaterial; });
  const heldSize = new T.Box3().setFromObject(held).getSize(new T.Vector3()).y || .49;
  held.scale.setScalar(.3/heldSize);
  held.visible = false;
  let turned = 0;

  let want = 0;

  // `state`: player (position), camera, hours, zone, quality ('laptop', 'phone' or 'low'), time, dt.
  function update({player, camera, hours, zone, level, dt, quality = level, time, fine = false, keep = null, scale = 1}) {
    const on = open();
    group.visible = on;
    // A lantern is half a metre high: from half a kilometre off it is less than a point, and the glow on the tree is its own.
    tree.visible = on && Math.hypot(group.position.x-player.x,group.position.z-player.z) < 500;
    if (tree.visible) inPicture(camera);
    if (boatLamps) {
      boatLamps.visible = on;
      const off = boatLamps.parent.getWorldPosition(boatAt).distanceTo(player), kind = level === 'laptop' ? 'laptop' : 'phone';
      boatLamps.geometry = off > plainer[kind] ? plainest : off > coarser[kind] ? plain : whole;
    }
    const showing = on && keep !== null;
    if (showing && !held.parent) { if (!camera.parent) scene.add(camera); camera.add(held); held.position.set(.58,-.12,-.85); }
    held.visible = showing;
    if (showing) {
      turned += (keep.turn*Math.PI/2-turned)*(1-Math.exp(-dt*7));
      held.rotation.set(.18,turned+Math.sin(time*.8)*.12,0);
      heldMaterial.emissiveIntensity = .9;
    }
    const near2 = Math.hypot(player.x-bay.x[0],player.z+(bay.y[0]+bay.y[1])/2) < 140;
    sheets.visible = on && near2;
    if (sheets.visible) freeze(lit(hours) ? 1 : .35);
    if (!on) { want = 0; return; }
    const close = Math.hypot(group.position.x-player.x,group.position.z-player.z) < nearRange[level === 'laptop' ? 'laptop' : 'phone'];
    near.scene.visible = close;
    const by = level === 'laptop' ? 'laptop' : 'phone', away = Math.hypot(group.position.x-player.x,group.position.z-player.z);
    for (const [mesh,all,less,least] of small) mesh.geometry = away > plainer[by] ? least : away > coarser[by] ? less : all;
    speck.visible = away > dot[by]-(speck.visible ? 5 : 0);
    tiny.visible = !speck.visible && away > tinyFrom-(tiny.visible ? 3 : 0);
    far.scene.visible = !close && !tiny.visible && !speck.visible;
    tree.geometry = speck.visible ? point : away > outline[by] ? simple : away > plainer[by] ? plainest : away > coarser[by] ? plain : whole;
    const night = lit(hours), pulse = night ? 3.2+.35*Math.sin(time*2.1) : .25;
    material.emissiveIntensity = pulse;
    glow.intensity = night ? 9 : 0;
    // Snow falls only where the cold snap reaches, and at night more of it.
    const cold = coldZones.includes(zone);
    // How much snow the shared near-weather layer is asked for: a cold snap and its night, or fine snow in light rain.
    want = cold ? Math.min(1,(fine ? 1 : night ? 1 : .6)*scale)*(quality === 'low' ? .5 : 1) : 0;
  }
  return {group,body,tree,sheets,held,get snow() { return want; },hang,update,lantern:{geometry:bulb.geometry,material},get lit() { return material.emissiveIntensity; },dispose() { scene.remove(group,sheets); }};
}
