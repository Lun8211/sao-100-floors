// The floor guardian in its chamber: the rules, the model, the bells, the drift logs, the water, the effects, its bar and the
// record of the win. wilds.js brings it like a party of monsters; once beaten it stays away.
import { feel } from './feel.js';
import * as T from 'three';
import { createBoss, defeats, readRecord, writeRecord } from './boss.js';
import { createFoeView } from './foe-view.js';
import { createFoeFx } from './foe-fx.js';
import { createBossFx } from './boss-fx.js';
import { createBossSound } from './boss-sound.js';
import { drawBossEffects } from './boss-effects.js';
import { guardian as spec } from './combat-data.js';
import { floor, waters } from './chamber-plan.js';

const none = [];

export async function createGuardian({scene, chamber, store, line, won}) {
  const record = readRecord(store);
  const calm = typeof matchMedia === 'function'
    && (matchMedia('(prefers-reduced-motion:reduce)').matches || matchMedia('(pointer: coarse)').matches);
  const rules = createBoss(), {boss,strikers} = rules, sound = createBossSound(line);
  const fx = createFoeFx(scene), areas = createBossFx(scene,{calm});
  const view = await createFoeView(scene,[boss]).catch(error => { fx.dispose(); areas.dispose(); throw error; });
  const [holder] = view.holders, gills = [], targets = [boss];
  holder.name = 'Bellback';
  let glow = null, time = 0, warning = record.warning, splashed = 0;
  holder.traverse(o => {
    if (o.userData.glow) glow ??= o.userData.glow;
    if (o.material?.name === 'BellbackGill' && !gills.includes(o.material)) gills.push(o.material);
  });
  const lighting = () => {
    const keys = glow?.[boss.clip];
    if (!keys) return 0;
    const k = keys.findIndex(([at]) => at > boss.time), b = keys[k < 0 ? keys.length-1 : k], a = keys[Math.max(0,(k < 0 ? keys.length : k)-1)];
    return b[0] > a[0] ? T.MathUtils.lerp(a[1],b[1],T.MathUtils.clamp((boss.time-a[0])/(b[0]-a[0]),0,1)) : b[1];
  };
  // Only once the water stands over the floor.
  const splash = (x, z, count = 1) => { if (boss.water > floor) for (let i = 0; i < count; i++) fx.emit('splash',boss,x+(Math.random()-.5)*2.4,boss.water,z+(Math.random()-.5)*2.4); };
  function heard(e) {
    if (e.kind === 'bell') sound.bell(e.i);
    else if (e.kind === 'slam') { sound.slam(); feel.emit('slam'); splash(boss.x,boss.z,4); }
    else if (e.kind === 'flow') sound.flow();
    else if (e.kind === 'crash') { sound.slam(); feel.emit('slam'); splash(boss.x,boss.z,3); }
    else if (e.kind === 'launch') { sound.splash(); splash(boss.logs[e.i].x,boss.logs[e.i].z,3); }
    else if (e.kind === 'phase') areas.phase?.(e.x,e.y,e.z);
    else if (e.kind === 'hit') areas.hit?.(e.point[0],e.point[1],e.point[2],e.strength);
    else if (e.kind === 'won') {
      const before = defeats(store);
      if (!writeRecord(store,true)) warning = '戰鬥紀錄無法寫入，這次勝利不會保留';
      won?.({count:before,x:boss.x,y:boss.y,z:boss.z});
    }
    else if (e.kind === 'gone') for (let i = 0; i < 5; i++) fx.emit('burst',boss,boss.x+(Math.random()-.5)*3,boss.y+.4,boss.z+(Math.random()-.5)*3);
  }
  function stage() {
    const bells = chamber.bells, logs = chamber.logs;
    if (Math.abs(chamber.water-boss.water) > 1e-4) chamber.water = boss.water;
    bells.forEach((pivot,i) => {
      const b = boss.bells[i];
      if (!b) return;
      pivot.rotation.order = 'YXZ';
      pivot.rotation.x = b.swing*Math.sin(b.phase);
    });
    logs.forEach((holder,i) => {
      const l = boss.logs[i];
      holder.position.x = l.x;
      holder.position.z = l.z;
      holder.rotation.y = l.turn;
      holder.rotation.z = l.shake*.05*Math.sin(time*37+i);
    });
  }
  function effects() {
    drawBossEffects({boss,rules,strikers,areas,fx,time});
  }
  const entrance = {foe:boss,room:['Bellback chamber','Bellback'],bare:['Chamber debris','bell-1','bell-2'],tick() { if (boss.t < spec.wakes.length-1) boss.time = ++boss.t/60; sound.follow(boss); }};
  return {
    targets, strikers,
    foes:{all:[boss],rules},
    get engaged() { return rules.engaged; },
    // While it wakes; not once it has been beaten. A tick lets it go on waking while the fight waits.
    get entrance() { return boss.state === 'wake' && !defeats(store) ? entrance : null; },
    get safe() { return false; },
    get busy() { return boss.busy; },
    get notice() { return boss.notice || warning; },
    step({x,y,z}, radius, down) {
      Object.assign(rules.player,{x,y,z,radius,down});
      boss.step();
      for (const e of boss.events) heard(e);
      sound.follow(boss);
      sound.room(x,z,boss.water);
      boss.drainEvents();
      if (boss.phase === 2 && ['walk','stride','rush'].includes(boss.clip) && ++splashed%9 === 0) splash(boss.x,boss.z);
      if (!boss.alive || boss.gone) targets.length = 0;
      else if (!targets.length) targets.push(boss);
    },
    pushed:rules.pushed,
    reset() { rules.reset(); if (!boss.gone) targets.splice(0,1,boss); },
    draw(dt, rest, camera, aimed, light) {
      time += dt;
      view.draw(dt,rest,camera,aimed,light);
      const lit = lighting();
      for (const m of gills) m.emissiveIntensity = lit;
      stage();
      effects();
      areas.update?.(dt);
      fx.update(dt,none,rest);
    },
    // The name and health of the guardian while it fights, for the fixed bar.
    bars:() => !boss.fighting || boss.state === 'calm' ? none : [{id:boss.id,name:boss.name,level:boss.level,share:boss.health/spec.health,weak:boss.open,chief:true}],
    dispose() {
      chamber.water = waters[0];
      rules.reset();
      stage();
      view.dispose();
      fx.dispose();
      areas.dispose();
      sound.stop();
    }
  };
}
