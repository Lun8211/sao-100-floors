// Xi at the end of the pier: loads her for her hours, brings her out of the mist, lets her notice the player and talk.
import * as T from 'three';
import { loadXi } from './xi.js';
import { ownDepth } from './fewer.js';
import { release } from './heroes.js';
import { lightTownsfolk } from './people-light.js';
import { createOutline } from './outline.js';
import { level } from './land.js';
import { spot, meeting, mainLineDone, nextState, notices, hears } from './xi-evening.js';

const step = 1/60, rise = 3.2, drawn = 45, shaded = 16;
const at = new T.Vector3(spot.center[0],level,-spot.center[1]);
const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));

// Soft wisps around her while she comes and goes.
function createMist(scene) {
  const size = 64, pixels = new Uint8Array(size*size*4).fill(255);
  for (let i = 0; i < size*size; i++) {
    const r = Math.hypot(i%size-31.5,Math.floor(i/size)-31.5)/31.5;
    pixels[i*4+3] = 255*Math.max(0,1-r*r)**2;
  }
  const map = new T.DataTexture(pixels,size,size);
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const material = new T.SpriteMaterial({map,color:0x46535f,transparent:true,opacity:0,depthWrite:false});
  const group = new T.Group(), wisps = [[-.5,.5,.2,2.3],[.3,.9,-.3,2],[-.2,1.5,.3,1.7],[.6,.4,.4,2.1],[-.7,1.1,-.4,1.8],[.1,.2,0,2.7]];
  for (const [x,y,z,wide] of wisps) {
    const wisp = new T.Sprite(material);
    wisp.position.set(x,y,z);
    wisp.scale.set(wide,wide*.62,1);
    group.add(wisp);
  }
  group.position.copy(at);
  scene.add(group);
  return {
    // viewer: where the player stands, seen from her. Wisps on that side veil her, the others are drawn before her.
    show(thick, time, viewer) {
      group.visible = thick > .003;
      material.opacity = .5*thick;
      group.children.forEach((wisp,i) => {
        wisp.position.x = wisps[i][0]+.3*Math.sin(time*.5+i*2);
        wisp.renderOrder = wisp.position.x*viewer.x+wisp.position.z*viewer.z > 0 ? 3 : .5;
      });
    },
    dispose() {
      group.removeFromParent();
      material.dispose();
      map.dispose();
    }
  };
}

async function arrive(scene) {
  const figure = await loadXi({calm:matchMedia('(prefers-reduced-motion:reduce)').matches}), {motion,root,face} = figure;
  motion.body.y = level;
  motion.put(at.x,at.z,spot.yaw);
  // She only stands here, so the bounds of her first pose hold.
  face.frustumCulled = true;
  const parts = [], depth = ownDepth(T);
  root.traverse(o => { if (o.isMesh) { parts.push(o); o.customDepthMaterial = depth; } });
  // While she fades, a copy that writes depth only hides what lies inside her. Both come after the water.
  const veils = parts.map(part => {
    const veil = part.clone(false);
    part.material.transparent = true;
    part.renderOrder = 2;
    veil.material = part.material.clone();
    veil.material.colorWrite = false;
    veil.castShadow = false;
    veil.renderOrder = 1;
    veil.matrixAutoUpdate = false;
    veil.matrix.identity();
    part.add(veil);
    return veil;
  });
  lightTownsfolk(root);
  root.visible = false;
  scene.add(root);
  return {...figure,parts,veils,depth,mist:createMist(scene),outline:createOutline({xi:[figure.sword]})};
}

// Joins her to the quest, so that main.js needs no second prompt, dialogue or pause.
export function meetXi({scene,player,land,clock}, quest) {
  let state = 'away', figure = null, busy = false, failed = false, talking = false;
  let seen = 0, carried = 0, time = 0, gaze = 0, glance = 0, next = 6;

  function leave() {
    land.solids.splice(land.solids.indexOf(spot),Number(land.solids.includes(spot)));
    if (!figure) return;
    figure.mist.dispose();
    figure.outline.dispose();
    figure.depth.dispose();
    release({group:figure.root});
    figure = null;
  }
  async function load() {
    if (busy) return;
    busy = true;
    try {
      figure = await arrive(scene);
      // She may have missed her hour, or the player has gone.
      if (state === 'loading') { state = 'waiting'; seen = 0; } else leave();
    } catch (error) {
      failed = true;
      state = 'away';
      console.error(error);
    } finally { busy = false; }
  }
  function pose(distance) {
    const {motion} = figure, {body} = motion, sees = state === 'here' && notices(distance);
    const toPlayer = Math.atan2(player.z-at.z,at.x-player.x);
    const aim = sees ? toPlayer : spot.yaw, turn = wrap(aim-body.yaw);
    time += step;
    if (time > next) {
      glance = glance ? 0 : (Math.random() < .5 ? -1 : 1)*(.5+.3*Math.random());
      next = time+(glance ? 3.5 : 7+6*Math.random());
    }
    // The head goes first and the body follows.
    gaze += ((sees ? T.MathUtils.clamp(turn,-.9,.9) : glance)-gaze)*(1-Math.exp(-step*(sees ? 5 : 1.6)));
    motion.step({yaw:body.yaw+T.MathUtils.clamp(turn*.05,-.03,.03)});
    figure.show(gaze);
  }
  function update(dt) {
    const distance = Math.hypot(player.x-at.x,player.z-at.z), before = state;
    if (!failed) state = nextState(state,{done:mainLineDone(quest),hours:clock.time.hours,distance,talking});
    if (state !== before) {
      if (state === 'loading') load();
      if (state === 'here') land.solids.push(spot);
      if (state === 'away') leave();
    }
    if (!figure) return;
    if (distance < drawn || !seen) carried += dt;
    for (; carried >= step; carried -= step) pose(distance);
    seen = T.MathUtils.clamp(seen+(state === 'here' ? dt : state === 'leaving' ? -dt : 0)/rise,0,1);
    const {root,parts,veils,mist,outline} = figure, k = T.MathUtils.smoothstep(seen,.25,1);
    root.visible = k > 0;
    for (const part of parts) { part.material.opacity = k; part.castShadow = k > .6 && distance < shaded; }
    for (const veil of veils) veil.visible = k < 1;
    mist.show(Math.sin(Math.PI*seen),time,{x:player.x-at.x,z:player.z-at.z});
    outline.update(target() === 'xi' ? 'xi' : null,dt,talking);
    if (state === 'leaving' && !seen) { state = 'away'; leave(); }
  }
  const target = () => quest.target() ?? (state === 'here' && seen > .8 && hears(Math.hypot(player.x-at.x,player.z-at.z)) ? 'xi' : null);
  return {
    ...quest,target,
    update(dt) { const trip = quest.update(); update(dt); return trip; },
    inspect() {
      if (target() !== 'xi') return quest.inspect();
      if (talking) return false;
      talking = true;
    },
    close() {
      if (!talking) return quest.close();
      talking = false;
    },
    paused:() => talking || quest.paused(),
    view() {
      const view = quest.view();
      return {...view,prompt:view.prompt ?? (target() === 'xi' ? {target:'xi',label:'和她說話'} : null),dialog:talking ? meeting : view.dialog};
    }
  };
}
