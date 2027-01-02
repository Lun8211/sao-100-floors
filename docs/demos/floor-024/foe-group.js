// Monsters that fight together: their rules, pictures, effects and the bars over them. The training yard and the open grounds use it.
import * as T from 'three';
import { createFoes } from './foes.js';
import { createFoeView } from './foe-view.js';
import { createFoeFx } from './foe-fx.js';
import { footing } from './walk.js';
import { chiefs } from './entrance.js';

const barsWithin = 30;

// For places, again and refuge see foes.js, for sparing foe-view.js.
export async function createGroup({scene, places, ground, again, refuge, sparing, down, life}) {
  const fx = createFoeFx(scene), foes = createFoes(places,{stand:footing(ground),emit:fx.emit,again,refuge,down,life});
  const view = await createFoeView(scene,foes.all,{sparing}).catch(error => { fx.dispose(); throw error; });
  const point = new T.Vector3(), targets = [], strikers = [...foes.all,...foes.shots];
  const sort = () => {
    targets.length = 0;
    for (const foe of foes.all) if (foe.alive) targets.push(foe);
  };
  sort();
  return {
    // Those that can be aimed at, and everything that can hit.
    targets, strikers, foes,
    get engaged() { return foes.engaged; },
    get safe() { return foes.player.safe; },
    step({x,y,z}, radius, down) {
      Object.assign(foes.player,{x,y,z,radius,down});
      foes.step();
      sort();
    },
    pushed:foes.pushed,
    reset() { foes.reset(); sort(); },
    draw(dt, rest, camera, aimed, light) {
      view.draw(dt,rest,camera,aimed,light);
      const lurking = foes.all.find(foe => foe.plan?.wave && foe.state === 'warning');
      // It closes where the front of the leap comes down.
      fx.wake(lurking,lurking ? lurking.t/lurking.plan.warn : null,lurking ? lurking.bound+.8 : 0);
      fx.update(dt,foes.shots,rest);
    },
    // Name and health of those in the fight, at a share of the picture's width and height.
    // The target and those that attack are named. A chief has the fixed bar, wherever he stands.
    bars(camera, aimed) {
      const bars = [];
      for (const foe of foes.all) {
        if (!foe.fighting || foe.sink > .3 && foe.health === foe.spec.health) continue;
        const chief = chiefs.has(foe.kind), far = point.set(foe.x,foe.y+foe.spec.height+.28,foe.z).distanceTo(camera.position);
        point.project(camera);
        if (!chief && (far > barsWithin || point.z > 1)) continue;
        bars.push({id:foe.id,chief,name:foe.name,level:foe.level,share:foe.health/foe.spec.health,weak:foe.weak,named:foe === aimed || ['warning','attack'].includes(foe.state),x:point.x*.5+.5,y:Math.max(.1,.5-point.y*.5)});
      }
      return bars;
    },
    dispose() { view.dispose(); fx.dispose(); }
  };
}
