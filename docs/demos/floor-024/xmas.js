// The Christmas fir on the east side of the plaza and the decorations of the city (floors/floor-024/events/winter-night.md).
// Everything loads on the first frame that the event is open, so `?winter=off` and the off-season never fetch it.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { fir, caps, placements } from './xmas-data.js';
import { lit } from './winter-data.js';
import { distant, smallCoarse } from './fewer.js';
import { onlyFacing } from './in-view.js';
import { seeThroughAll } from './see-through.js';
import { later } from './files.js';

const pieces = {wreath:'xmas_wreath',ribbon:'xmas_rail_ribbon',candle:'xmas_window_candle',icicle:'xmas_icicles',snowman:'xmas_snowman',gifts:'xmas_gifts'};
const range = {laptop:{near:14,drop:55},phone:{near:0,drop:55}};
const tints = {wave:0x6fb7ff,fish:0xff9a4a,oars:0x7fe08a};
const foot = {snowman:.6,gifts:.75};
// Metres from the player within which a laptop draws the full fir, and the one with the same tiers in fewer faces.
const firNear = 4, firMid = 60;
// Metres from which a phone draws the fir by points `cell` metres apart, and `phoneCell` from `firLess` on (about three points of the screen there); a laptop by the first ones from `firMid` on.
const firFar = 26, firLess = 28, cell = .14, phoneCell = .2;
// Metres from which it is drawn by points farther apart.
const firTiny = 120, wideCell = .35;
// From here on it is under forty lines high.
const firDot = 220, dotCell = .8, firDotPhone = 140;
// Only these are modelled finely enough to show a near model; the others draw the low one at every distance (one draw call fewer each).
// Metres from which the small pieces are drawn by points `size` metres apart.
const bare = {laptop:45,phone:28}, size = .06;
const closeup = new Set(['snowman','gifts','wreath']);

function soft() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d'), ramp = g.createRadialGradient(32,32,0,32,32,32);
  ramp.addColorStop(0,'rgba(255,255,255,1)');
  ramp.addColorStop(.3,'rgba(255,255,255,.55)');
  ramp.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle = ramp;
  g.fillRect(0,0,64,64);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

// `data` is the city's map data and `ground` a walkable city; `height(x, z)` the ground of the scene; `open()` tells whether the event is on.
export function placeXmas(scene, {data, ground, height, open, hung, lantern, wall = null, placed = () => {}}) {
  const all = placements(data,ground,{phone:false}), root = new T.Group(), parts = {};
  root.visible = false;
  scene.add(root);
  const glow = [], base = new WeakMap();
  let loading = false, built = false, phone = true, hooked = null, tree = null, glints = null, pool = null;
  // The fir's lamp is in the scene from the start, dark until the tree is up at night: a light that appears later changes the
  // light count of every lit shader, and all of them are built again in the frames that first draw them.
  const light = new T.PointLight(0xffa850,0,18,1.3);
  light.position.set(fir.center[0],(height(fir.center[0],-fir.center[1]) ?? .8)+3.4,-fir.center[1]+2.4);
  scene.add(light);

  const loader = getSmartGltfLoader();
  const load = name => loader.loadAsync(`./${name}.glb`).then(g => { g.scene.updateMatrixWorld(true); return g.scene; }).catch(() => null);
  // At night the lanterns, glass floats and ribbon bulbs glow harder (`glow`), the paint of the fir shows its palette a little (`lift`).
  const lift = [];
  function remember(model) {
    model.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = false;
      for (const m of [].concat(o.material)) {
        if (/Glow/.test(m.name) && !base.has(m)) { base.set(m,m.emissiveIntensity); glow.push(m); }
        if (/Glass/.test(m.name) && !base.has(m)) { base.set(m,0); m.emissive = new T.Color(0xffc880); m.emissiveMap = m.map; glow.push(m); m.userData.glass = true; }
        if (/Paint|Needles/.test(m.name) && m.map && !lift.includes(m)) { m.emissive = new T.Color(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = 0; lift.push(m); }
      }
    });
  }
  // The small pieces draw as one mesh each: every opaque primitive in float attributes, in the node's place, with one shared paint material.
  let shared = null;
  const floats = geometry => {
    const g = new T.BufferGeometry();
    const count = geometry.getAttribute('position').count;
    // Every geometry of the batch has the same four attributes; a missing one is filled (white colour, zero uv).
    for (const [name,size] of [['position',3],['normal',3],['uv',2],['color',3]]) {
      const a = geometry.getAttribute(name), out = new Float32Array(count*size).fill(name === 'color' ? 1 : 0);
      if (a) for (let i = 0; i < count; i++) for (let k = 0; k < Math.min(size,a.itemSize); k++) out[i*size+k] = [a.getX,a.getY,a.getZ,a.getW][k].call(a,i);
      g.setAttribute(name,new T.BufferAttribute(out,size));
    }
    g.setIndex(geometry.index ? Array.from(geometry.index.array) : Array.from({length:count},(_,i) => i));
    return g;
  };
  // The tree's primitives share one palette: paint, brass and needles fuse into one mesh, so it draws in three calls (paint, glass, glow).
  function fuse(model) {
    const groups = { paint:[], glass:[], glow:[] };
    model.traverse(o => { if (o.isMesh) groups[/Glass/.test(o.material.name) ? 'glass' : /Glow/.test(o.material.name) ? 'glow' : 'paint'].push(o); });
    for (const list of Object.values(groups)) {
      if (list.length < 2) continue;
      const first = list[0], material = first.material;
      if (list.some(o => o.material !== material)) { material.side = T.DoubleSide; }
      const geometry = mergeGeometries(list.map(o => floats(o.geometry).applyMatrix4(o.matrixWorld)));
      if (!geometry) continue;
      for (const o of list) o.parent.remove(o);
      const mesh = new T.Mesh(geometry,material);
      mesh.castShadow = false;
      model.add(mesh);
    }
  }
  function meshes(model) {
    const parts = [];
    let paint = null;
    model.traverse(o => {
      if (!o.isMesh) return;
      const m = [].concat(o.material)[0];
      if (m.transparent || m.blending === T.NormalBlending && m.opacity < 1) return;
      if (/Paint/.test(m.name)) paint ??= m;
      parts.push(floats(o.geometry).applyMatrix4(o.matrixWorld));
    });
    if (!parts.length) return [];
    if (!shared && paint) {
      shared = paint.clone();
      shared.vertexColors = true;
      shared.emissive = new T.Color(0xffd9a0);
      shared.emissiveMap = paint.map;
      shared.emissiveIntensity = 0;
    }
    const geometry = mergeGeometries(parts);
    return geometry ? [{geometry,material:shared ?? paint,local:new T.Matrix4()}] : [];
  }

  // All the small pieces are one batched mesh, so the whole set is one draw call. Each place holds an instance of its low model and,
  // for the pieces that have one, of its near model; the refresh only switches which of them shows.
  let batch = null;
  function decor(jobs) {
    const lists = Object.keys(pieces);
    const total = lists.reduce((n,key) => n+all[key].length*(closeup.has(key) ? 3 : 2),0);
    let vertices = 0, indices = 0;
    for (const {geometry} of jobs.values()) { vertices += geometry.getAttribute('position').count; indices += geometry.index.count; }
    if (!total || !jobs.size || !shared) return;
    batch = new T.BatchedMesh(total,vertices,indices,shared);
    batch.frustumCulled = false;
    batch.castShadow = false;
    batch.sortObjects = false;
    root.add(batch);
    const q = new T.Quaternion(), up = new T.Vector3(0,1,0), one = new T.Vector3(1,1,1), m = new T.Matrix4(), ids = new Map();
    for (const [name,{geometry}] of jobs) ids.set(name,batch.addGeometry(geometry));
    for (const key of lists) {
      const spots = [];
      for (const e of all[key]) {
        const x = e.at[0], z = -e.at[1];
        m.compose(new T.Vector3(x,e.y,z),q.setFromAxisAngle(up,e.yaw),one);
        const make = lod => {
          if (!ids.has(key+':'+lod)) return -1;
          const id = batch.addInstance(ids.get(key+':'+lod));
          batch.setMatrixAt(id,m);
          batch.setVisibleAt(id,false);
          return id;
        };
        spots.push({x,y:e.y,z,yaw:e.yaw,low:make('low'),near:closeup.has(key) ? make('near') : -1,far:make('far')});
      }
      parts[key] = {spots};
    }
  }

  async function build() {
    loading = true;
    const names = ['xmas_fir_low',...Object.values(pieces).map(n => n+'_low')];
    const laptop = !phone;
    if (laptop) names.push('xmas_fir','xmas_fir_mid',...Object.values(pieces));
    const models = Object.fromEntries(await Promise.all(names.map(async n => [n,await load(n)])));
    if (!models.xmas_fir_low) { later(() => { loading = false; }); return; }
    const x = fir.center[0], z = -fir.center[1];
    tree = new T.Group();
    tree.position.set(x,height(x,z) ?? .8,z);
    // Everything but the glints, whose drawing also keeps the small pieces up to date.
    const body = new T.Group();
    tree.add(body);
    // The middle fir wears the materials of the full one: no picture of its own on the card.
    if (models.xmas_fir && models.xmas_fir_mid) {
      const own = {};
      models.xmas_fir.traverse(o => { if (o.isMesh) own[o.material.name] = o.material; });
      models.xmas_fir_mid.traverse(o => { if (o.isMesh) o.material = own[o.material.name] ?? o.material; });
    }
    // From 15 m on its baubles are round enough with their points 4 cm apart.
    models.xmas_fir_mid?.traverse(o => { if (o.isMesh && /Glass/.test(o.material.name)) o.geometry = smallCoarse(T,o.geometry,{cell:.045/o.matrixWorld.getMaxScaleOnAxis(),size:1,least:8}) ?? o.geometry; });
    for (const n of ['xmas_fir','xmas_fir_mid','xmas_fir_low']) if (models[n]) { remember(models[n]); fuse(models[n]); body.add(models[n]); }
    const [far,less,tiny,speck] = [cell,phoneCell,wideCell,dotCell].map(room => {
      const model = models.xmas_fir_low.clone(true);
      model.traverse(o => { if (o.isMesh) o.geometry = distant(T,o.geometry,(/Glow/.test(o.material.name) ? room*.7 : room)/o.matrixWorld.getMaxScaleOnAxis()); });
      body.add(model);
      return model;
    });
    // Its floats, bulbs and ring are thinner than half a line there and are left out; the light of the sprites stays.
    speck.traverse(o => { if (o.isMesh && /Glass|Glow/.test(o.material.name)) o.visible = false; });
    // From 17 m on the lights and the star of the phone's fir have their points 5 cm apart.
    const little = [];
    models.xmas_fir_low.traverse(o => { if (o.isMesh && /Glow/.test(o.material.name)) little.push([o,o.geometry,distant(T,o.geometry,.05/o.matrixWorld.getMaxScaleOnAxis())]); });
    Object.assign(tree.userData,{far,less,tiny,speck,little});
    // Nobody sees the back of the tiers. The barrel and the gifts under them stay whole, and so does the open star on top (the glowing parts).
    for (const model of [models.xmas_fir,models.xmas_fir_mid,models.xmas_fir_low,far,less,tiny,speck]) if (model) {
      const cut = [];
      model.traverse(o => { if (o.isMesh && !/Glow/.test(o.material.name) && o.geometry.index?.count > 900) cut.push(o); });
      for (const o of cut) {
        const at = new T.Vector3(0,1.15,0).applyMatrix4(o.matrixWorld.clone().invert()), below = onlyFacing(T,o,{foot:at.y,axis:[at.x,at.z]});
        if (below) o.parent.add(below);
      }
    }
    tree.userData.near = models.xmas_fir ?? null;
    tree.userData.mid = models.xmas_fir_mid ?? null;
    tree.userData.low = models.xmas_fir_low;
    let info = null;
    models.xmas_fir_low.traverse(o => { if (o.userData.xmas_fir) info = o.userData.xmas_fir; });
    const spots = info?.lights ?? [], hook = info?.hook ?? fir.hook;
    // The compass on the crown glows with the lanterns, in the same sprites.
    const crown = info?.star ?? [0,fir.height-.5,0], pos = new Float32Array((spots.length+1)*3);
    [...spots,crown].forEach((p,i) => pos.set(p,i*3));
    const geo = new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(pos,3));
    const dot = soft();
    glints = new T.Points(geo,new T.PointsMaterial({map:dot,color:0xffa840,size:2.6,transparent:true,opacity:0,depthWrite:false,depthTest:false,blending:T.AdditiveBlending,sizeAttenuation:true}));
    // The ground in the lantern light: one warm ring under the tree, on the phone too.
    pool = new T.Mesh(new T.CircleGeometry(4.6,40).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:dot,color:0xffa850,transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending}));
    pool.position.y = .06;
    pool.renderOrder = 2;
    // Not in the body: so wide a ring would keep the whole fir in the picture where only the ground beside it is in sight.
    pool.visible = false;
    tree.add(pool);
    glints.frustumCulled = false;
    // The pieces are placed from the camera that draws them, about ten times a second.
    glints.onBeforeRender = (renderer, from, cam) => {
      if (!cam.isPerspectiveCamera) return;
      // Up close the halos shrink and almost vanish so the ribbons and ornaments stay readable.
      const s = Math.min(1,Math.max(0,(cam.position.distanceTo(tree.position)-15)/15));
      fade = .1+.9*s*s*(3-2*s);
      glints.material.size = 1.2+1.4*s;
      glints.material.opacity = halo*fade;
      const now = performance.now();
      if (now-last < 100) return;
      last = now;
      refresh(cam,view);
    };
    tree.add(glints);
    if (lantern) {
      hooked = new T.Mesh(lantern.geometry,lantern.material.clone());
      hooked.material.emissive = hooked.material.emissive?.clone() ?? new T.Color(0xffb35a);
      hooked.position.set(hook[0],hook[1]-.25,hook[2]);
      hooked.visible = false;
      body.add(hooked);
    }
    seeThroughAll(body);
    root.add(tree);
    placed(body);
    const jobs = new Map();
    for (const key of Object.keys(pieces)) {
      for (const [lod,name] of [['near',pieces[key]],['low',pieces[key]+'_low']]) {
        if (!models[name]) continue;
        const [part] = meshes(models[name]);
        if (part && (lod === 'low' || closeup.has(key))) {
          jobs.set(key+':'+lod,part);
          if (lod === 'low') jobs.set(key+':far',{...part,geometry:distant(T,part.geometry,size)});
        }
      }
    }
    decor(jobs);
    built = true;
    loading = false;
  }

  const centre = new T.Vector3(), frustum = new T.Frustum(), screen = new T.Matrix4(), mix = new T.Matrix4(), sphere = new T.Sphere();
  let last = 0, view = 'phone', rung = -9, fade = 1, halo = 0;
  // Whether houses, its own too, hide a piece: from half a metre before it and a step to either side.
  const covered = (s, c) => wall && [0,1.2,-1.2].every(k => wall(c,[s.x+.5*Math.sin(s.yaw)+k*Math.cos(s.yaw),s.y+.3,s.z+.5*Math.cos(s.yaw)-k*Math.sin(s.yaw)]));
  function refresh(camera, level) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(screen.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    const r = range[level === 'laptop' ? 'laptop' : 'phone'], c = camera.position;
    for (const [key,{spots}] of Object.entries(parts)) {
      const limit = Math.min(spots.length,caps[key][level === 'laptop' ? 'laptop' : 'phone']);
      let shown = 0;
      spots.forEach((s,i) => {
        const d = Math.hypot(s.x-c.x,s.z-c.z), seen = i < limit && d <= r.drop && frustum.intersectsSphere(sphere.set(centre.set(s.x,s.y+1,s.z),4)) && !(d > 6 && covered(s,c));
        const fine = seen && level === 'laptop' && d < r.near && s.near >= 0;
        if (!batch) return;
        if (s.near >= 0) batch.setVisibleAt(s.near,fine);
        s.bare = s.far >= 0 && d > bare[level === 'laptop' ? 'laptop' : 'phone']-(s.bare ? 2 : 0);
        if (s.low >= 0) batch.setVisibleAt(s.low,seen && !fine && !s.bare);
        if (s.far >= 0) batch.setVisibleAt(s.far,seen && !fine && s.bare);
        if (seen) shown++;
      });
      parts[key].shown = shown;
    }
  }

  function update({player, camera, hours, level, dt, time}) {
    const on = open();
    root.visible = on && built;
    if (!on || !built) light.intensity = 0;
    if (!on) return;
    phone = level !== 'laptop';
    if (!built) { if (!loading) build(); return; }
    const night = lit(hours);
    for (const m of glow) m.emissiveIntensity = m.userData.glass ? (night ? 1.5 : .05) : (base.get(m) ?? 1)*(night ? 2.1 : .2);
    for (const m of lift) m.emissiveIntensity = night ? (/Needles/.test(m.name) ? .3 : .22) : 0;
    if (shared) shared.emissiveIntensity = night ? .3 : 0;
    const k = Math.min(1,dt*3), pulse = 1+.08*Math.sin(time*2.3);
    halo += ((night ? .9*pulse : 0)-halo)*k;
    glints.material.opacity = halo*fade;
    pool.material.opacity += ((night ? .45 : 0)-pool.material.opacity)*k;
    pool.visible = pool.material.opacity > .004;
    light.intensity = night && !phone ? 10 : 0;
    const {near,mid,low,far,less,tiny,speck,little} = tree.userData, away = Math.hypot(tree.position.x-player.x,tree.position.z-player.z);
    const fine = Boolean(near) && !phone && away < (mid ? firNear+(near.visible ? 1.5 : 0) : firMid), middle = Boolean(mid) && !phone && !fine && away < firMid;
    if (near) near.visible = fine;
    if (mid) mid.visible = middle;
    speck.visible = away > (phone ? firDotPhone : firDot)-(speck.visible ? 5 : 0);
    tiny.visible = !speck.visible && away > firTiny-(tiny.visible ? 2 : 0);
    const apart = !speck.visible && !tiny.visible && !fine && !middle && away > (phone ? firFar : firMid)-(far.visible || less.visible ? 2 : 0);
    less.visible = apart && phone && away > firLess-(less.visible ? 2 : 0);
    far.visible = apart && !less.visible;
    low.visible = !speck.visible && !tiny.visible && !fine && !middle && !apart;
    for (const [mesh,all,few] of little) mesh.geometry = away > 17 ? few : all;
    if (hooked) {
      const mark = hung(), tint = tints[mark];
      hooked.visible = Boolean(tint);
      if (tint) {
        hooked.material.emissive.setHex(tint);
        hooked.material.emissiveIntensity = night ? 1.6+.2*Math.sin(time*2.1) : .35;
        hooked.rotation.y = Math.sin(time*.9)*.25;
      }
    }
    view = level;
  }

  // Gusts come and go on two slow waves; in each one the bells touch once. `play(gain, pitch)` makes the sound, quieter with distance (silent beyond 40 m).
  function chime(player, time, play) {
    if (!open() || !built) return;
    const gust = Math.sin(time*.43)+Math.sin(time*1.07+1.3);
    if (gust < 1.45 || time-rung < 6) return;
    const away = Math.hypot(player.x-tree.position.x,player.z-tree.position.z);
    if (away >= 40) return;
    rung = time;
    play(Math.pow(1-away/40,1.5),.94+.12*((time*7)%1));
  }

  const live = key => all[key].slice(0,caps[key][phone ? 'phone' : 'laptop']);
  return {
    group:root,
    update,
    chime,
    get built() { return built; },
    get phone() { return phone; },
    get hooked() { return hooked?.visible ?? false; },
    get glints() { return glints; },
    get light() { return light; },
    get tree() { return tree; },
    planned:live,
    shown:() => Object.fromEntries(Object.keys(parts).map(k => [k,parts[k].shown ?? 0])),
    // Whether a point of the map is on the fir or on a snowman or a pile of gifts.
    solid(x, y) {
      if (!open()) return false;
      if (Math.hypot(x-fir.center[0],y-fir.center[1]) < fir.solid) return true;
      return ['snowman','gifts'].some(k => live(k).some(e => Math.hypot(x-e.at[0],y-e.at[1]) < foot[k]));
    },
    dispose() { scene.remove(root,light); }
  };
}
