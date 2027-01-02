// The picture of the monsters. Which clip and what time of it come from foes.js, nothing here has a clock of its own.
import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { near } from './mover.js';
import { dressSlime } from './slime.js';
import { lightBeast } from './people-light.js';
import { loadBodies, nearestOf, share as shareOut, triangles } from './foe-bodies.js';

const closeBy = 15, farOff = 32, flashing = 7; // metres for the fine model, metres for every picture, pictures a blow stays bright
const most = 40000; // triangles of all bodies of a group together; its shadows come on top
const up = new T.Vector3(0,1,0);

// The rules move the creature, so the clips keep it on its spot.
function still(clip) {
  for (const track of clip.tracks) if (track.name === 'root.position') for (let i = 0; i < track.values.length; i += 3) { track.values[i] = 0; track.values[i+2] = 0; }
  return clip;
}
// `sparing`, for grounds that are costly themselves, leaves the fine model to the nearest one only, and on phones the near model as well (but see `plainFar`).
export async function createFoeView(scene, crowd, {sparing = false} = {}) {
  const files = new Map(), loader = getSmartGltfLoader();
  const load = name => {
    if (!files.has(name)) files.set(name,loader.loadAsync('./'+name));
    return files.get(name);
  };
  const bodies = new Map();
  for (const {spec} of crowd) if (!bodies.has(spec.file)) bodies.set(spec.file,loadBodies(T,load,spec));
  await Promise.all(bodies.values());
  const from = ({x,z}, {position:p}) => Math.hypot(x-p.x,z-p.z);
  const nearest = nearestOf(crowd);
  let first = null;
  const views = await Promise.all(crowd.map(async foe => {
    const body = await bodies.get(foe.spec.file);
    for (const clip of body.fine.animations) still(clip);
    return createOne(scene,foe,body);
  }));
  const costs = crowd.map(() => ({away:0,full:0,near:0,fine:false,shown:false}));
  return {
    holders:views.map(v => v.holder),
    // rest is the part of a step that has not run yet, aimed the one the player faces. `light`, for phones, leaves out every
    // fine model, and all shadows but that of the nearest where a monster has no light one.
    draw(dt, rest, camera, aimed, light = false) {
      if (sparing) first = nearest(foe => from(foe,camera),dt);
      const near = [];
      if (!light) crowd.forEach((foe,i) => {
        const cost = costs[i], away = from(foe,camera);
        if (foe.gone || away > closeBy+1.5) { cost.fine = cost.shown = false; return; }
        near.push(Object.assign(cost,views[i].cost,{away,shown:cost.fine}));
      });
      shareOut(near,most);
      crowd.forEach((foe,i) => views[i].draw(dt,rest,camera,aimed,!light && costs[i].fine && (!sparing || foe === first),!light || foe === first || !sparing && views[i].light,!light || !sparing || foe === first || views[i].plainFar));
    },
    async dispose() {
      for (const view of views) view.dispose();
      const resources = new Set();
      for (const {scene:source} of await Promise.all(files.values())) source.traverse(({geometry,material}) => {
        if (!geometry) return;
        resources.add(geometry).add(material);
        for (const value of Object.values(material)) if (value?.isTexture) resources.add(value);
      });
      for (const resource of resources) resource.dispose();
    }
  };
}

function createOne(scene, foe, bodies) {
  const {spec} = foe, {fine} = bodies, holder = Object.assign(new T.Group(),{name:'Monster'}), owned = new Set(), lit = [];
  const looping = new Set([...spec.gaits ?? [],...spec.rest.map(r => [r]),[spec.stand],[spec.threat]].map(g => g[0]));
  const eye = {material:null,bright:0,keys:null};
  // One copy of each body; where two of the three are the same file, one copy serves for both.
  const copies = new Map();
  const [detailed,plain,remote] = [bodies.full,bodies.near,bodies.far].map(source => {
    if (copies.has(source)) return copies.get(source);
    const model = clone(source), own = new Map();
    model.traverse(o => {
      if (o.userData.eye) eye.keys = o.userData.eye;
      if (!o.isMesh) return;
      // Every monster brightens on its own when it is struck.
      if (!own.has(o.material)) own.set(o.material,o.material.clone());
      o.material = own.get(o.material);
      o.receiveShadow = true;
      bodies.dress(o);
      if (o.isSkinnedMesh) o.boundingSphere = new T.Sphere(new T.Vector3(0,spec.height/2,0),spec.height+1);
    });
    const slime = foe.kind === 'slime' ? dressSlime(model) : null;
    for (const m of own.values()) {
      owned.add(m);
      lightBeast(m);
      if (m.name === 'LockguardEye') { eye.material = m; eye.bright = m.emissiveIntensity; }
      else if (m.emissive) lit.push({m,color:m.emissive.clone(),bright:m.emissiveIntensity});
    }
    const mixer = new T.AnimationMixer(model), actions = {};
    for (const clip of fine.animations) {
      const action = actions[clip.name] = mixer.clipAction(clip);
      action.play();
      action.timeScale = 0;
      action.setEffectiveWeight(0);
    }
    model.visible = false;
    holder.add(model);
    const copy = {model,mixer,actions,slime};
    copies.set(source,copy);
    return copy;
  });
  // A swarm is one creature to the rules; the picture shows `spec.swarm` of them, each with a clock of its own, circling its middle.
  const members = [];
  for (let k = 1; k < (spec.swarm ?? 1); k++) {
    const model = clone(bodies.far), mixer = new T.AnimationMixer(model), actions = {};
    model.traverse(o => { if (o.isMesh) { o.material = remote.model.getObjectByName(o.name)?.material ?? o.material; o.receiveShadow = false; if (o.isSkinnedMesh) o.boundingSphere = new T.Sphere(new T.Vector3(),spec.height+1); } });
    for (const clip of fine.animations) { const action = actions[clip.name] = mixer.clipAction(clip); action.play(); action.timeScale = 0; action.setEffectiveWeight(0); }
    model.visible = false;
    holder.add(model);
    members.push({model,mixer,actions,k,phase:k*2.1});
  }
  scene.add(holder);
  // How much of each clip is in the pose. They always add up to one, so a change in the middle of a change does not jump.
  const share = Object.fromEntries(fine.animations.map(c => [c.name,0])), times = {...share}, names = Object.keys(share);
  let plays = -1, health = foe.health, flash = 0, turn = null, shown = null, owed = 0;

  function blend(dt) {
    const {clip} = foe, fresh = foe.plays !== plays;
    if (fresh) { plays = foe.plays; if (!foe.fade) for (const n of names) share[n] = Number(n === clip); }
    const before = share[clip], now = foe.fade ? Math.min(1,before+dt/foe.fade) : 1, left = before < 1 ? (1-now)/(1-before) : 0;
    for (const n of names) if (n !== clip) share[n] *= left;
    share[clip] = now;
    times[clip] = foe.time;
  }
  function pose({mixer,actions}) {
    for (const n of names) {
      const action = actions[n], {duration} = action.getClip();
      action.setEffectiveWeight(share[n]);
      if (share[n] > 0) action.time = looping.has(n) ? (times[n]%duration+duration)%duration : Math.min(duration-1e-4,times[n]);
    }
    mixer.update(0);
  }
  // Each of the others drifts on its own path round the middle, wider and lower while the swarm is on the ground, and all fall in when it dies.
  let spin = 0;
  function circle(far) {
    spin += 1/60;
    const dead = foe.state === 'dead' && foe.t > 45, tight = foe.state === 'warning' ? .35 : 1;
    for (const m of members) {
      m.model.visible = !dead && far < farOff;
      const a = spin*(.9+m.k*.17)+m.phase, r = (.45+.12*m.k)*tight;
      m.model.position.set(Math.sin(a)*r,Math.sin(spin*1.7+m.phase)*.22+.05*m.k,Math.cos(a*1.1)*r);
      m.model.rotation.y = a+Math.PI/2;
    }
  }
  function glare() {
    const keys = eye.keys?.[foe.clip];
    if (!eye.material || !keys) return;
    const k = keys.findIndex(([at]) => at > foe.time), b = keys[k < 0 ? keys.length-1 : k], a = keys[Math.max(0,(k < 0 ? keys.length : k)-1)];
    eye.material.emissiveIntensity = eye.bright*(b[0] > a[0] ? T.MathUtils.lerp(a[1],b[1],T.MathUtils.clamp((foe.time-a[0])/(b[0]-a[0]),0,1)) : b[1]);
  }
  return {
    holder, light:bodies.light, plainFar:bodies.plainFar, cost:{full:triangles(bodies.full),near:triangles(bodies.near)},
    draw(dt, rest, camera, aimed, fineOne, shades, nearOne) {
      holder.visible = !foe.gone;
      if (foe.gone) return;
      const x = foe.px+(foe.x-foe.px)*rest, y = foe.py+(foe.y-foe.py)*rest, z = foe.pz+(foe.z-foe.pz)*rest, far = Math.hypot(camera.position.x-x,camera.position.z-z);
      holder.position.set(x,y,z);
      holder.quaternion.setFromAxisAngle(up,foe.pyaw+near(foe.yaw,foe.pyaw)*rest);
      // Leans about its feet, the way a blow pushed it.
      const [lx,lz] = foe.tilt, lean = Math.hypot(lx,lz);
      if (lean > .001) holder.quaternion.premultiply(tip.setFromAxisAngle(axis.set(lz/lean,0,-lx/lean),lean));
      const use = !nearOne || far >= closeBy+(shown === remote ? 0 : 1.5) ? remote : fineOne ? detailed : plain;
      if (use !== shown) {
        for (const {model} of copies.values()) model.visible = model === use.model;
        shown = use;
        owed = 9;
      }
      blend(dt);
      // Far away a pose lasts for more pictures.
      if (++owed >= (far < closeBy ? 1 : far < farOff ? 2 : 4)) { owed = 0; pose(use); for (const m of members) { const keep = {...times}; for (const n of names) times[n] += m.phase*.1; pose(m); Object.assign(times,keep); } }
      if (members.length) circle(far);
      const casts = shades && far < closeBy;
      if (casts !== turn) { turn = casts; holder.traverse(o => { if (o.isMesh) o.castShadow = casts && !o.userData.shadeless && o.name !== 'Glow'; }); }
      glare();
      if (foe.health < health) flash = flashing;
      health = foe.health;
      if (flash >= 0) {
        for (const {m,color,bright} of lit) { m.emissive.copy(color).lerp(pale,flash/flashing*.5); m.emissiveIntensity = flash ? Math.max(bright,.5) : bright; }
        flash--;
      }
      use.slime?.update(dt);
      use.slime?.mark(aimed === foe && foe.fighting);
    },
    dispose() {
      scene.remove(holder);
      for (const {mixer,model} of members) { mixer.stopAllAction(); mixer.uncacheRoot(model); model.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); }
      for (const {mixer,model} of copies.values()) {
        mixer.stopAllAction();
        mixer.uncacheRoot(model);
        model.traverse(o => { if (o.isMesh) o.material.dispose(); if (o.isSkinnedMesh) o.skeleton.dispose(); });
      }
      for (const m of owned) m.dispose();
    }
  };
}
const tip = new T.Quaternion(), axis = new T.Vector3(), pale = new T.Color(1,.93,.82);
