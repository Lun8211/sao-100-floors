import * as T from 'three';
import { getSmartGltfLoader } from '../floor-001/glb-rig-loader.js';
import { compile, lightTownsfolk, seeThroughFigure } from './people-light.js';
import { joined } from './joined.js';
import { lighten, lodFile } from './npcs.js';
import { talking, talkingPhone } from './far-view.js';
import { chat, createTownCrowd, createWalker, crowdShare, fit, routeFrom, stopsFor } from '../../shared/town-life/index.js';
import { fir } from './xmas-data.js';
import { shadowIndex } from './fewer.js';
import { later, spare } from './files.js';
import { crowdCap, crowdEntry, crowdHair, crowdModels, crowdOutfits, crowdPool, crowdRoutes, walkers as walkerData } from './town-life-data.js';

// The crowd itself is the shared S28 town-life module; this floor passes its bodies, clothes, lighting and limits,
// and keeps here only the named walkers (full models that talk, wave and blink).

// The crowd's light, and the thinning out close to the camera. The shared crowd puts its own clothes and walk on top.
const passer = seeThroughFigure({onBeforeCompile:compile,customProgramCacheKey:() => ''}), peopleShader = shader => passer.onBeforeCompile(shader);

// Walking townspeople and the crowd between them. `ground(x,z)` is the height of the ground there (null over water),
// `free(x,y)` the same test in map metres, `shown` lets a rule from outside (a cutscene, a shop) hide them all.
// `guards` are map points of people who always stand there in their full body.
// `festive()` says whether the year-end fir stands in the plaza, so passers-by stop to look at it.
export function createTownLife({scene, data, ground, free, quality = () => 'laptop', shown = () => true, look = () => null, seen = () => true, festive = () => false, guards = []}) {
  // Besides the stalls they rest a moment by a bench now and then, and look up at the fir when it is up.
  const people = walkerData.map((d,i) => {
    const route = routeFrom(data,d.route);
    fit(route,free);
    // The fir is 8 m tall and seen from across the plaza, so it counts from farther off than a stall.
    const stops = [...stopsFor(route,data.furniture,{kinds:['cart','crates','nets','barrels','bench'],look:{bench:{time:6,chance:.3}}}),
      ...stopsFor(route,[{kind:'tree',center:fir.center}],{kinds:['tree'],reach:22,look:{tree:{time:6,when:festive}}})].sort((a,b) => a.s-b.s);
    const walker = createWalker(route,{speed:d.speed,start:d.start,lane:d.lane,stops,rank:(i+1)/(walkerData.length+1)});
    return {file:d.file,walker,here:true,blink:2+i};
  });
  let close = 0, guarded = false;
  const routes = crowdRoutes.map(spec => routeFrom(data,spec));
  for (const r of routes) fit(r,free);
  const town = createTownCrowd({
    scene, routes, shown, look, seen, quality,
    models: {laptop:crowdModels.laptop.map(crowdEntry),phone:crowdModels.phone.map(crowdEntry)},
    load: spare,
    ground: (x,z,last) => ground(x,z) ?? last ?? .8,
    detail: level => level === 'laptop' ? talking : talkingPhone+1.5,
    // On a laptop the nearest four of the crowd wear the full body, two beside the guard. On a phone it is one, and none while a walker or a guard is beside the player.
    fine: level => level === 'laptop' ? guarded ? 2 : 4 : 1-close,
    // Ten metres off a person is 50 lines high on a phone: a coarse copy of the light body, whose points lie 6 cm apart, looks the same.
    // Where people crowd together, in front of the fir, only the nearest (three and ten; one on a phone when a walker or the guard is close) keep the light body itself.
    afar: {from:level => level === 'laptop' ? 20 : 10,most:level => level === 'laptop' ? 10 : 3-2*close,index:geometry => shadowIndex(T,geometry,.06)},
    caps: crowdCap, pool: crowdPool, outfits: crowdOutfits, hair: crowdHair, shader: peopleShader
  });
  let time = 0, loading = false, level = null;
  // The walkers keep clear of each other; the crowd, which is many more, makes room for them (cheaper than the other way round).
  const walkersOnly = people.map(p => p.walker), here = [0,0];

  async function load(p) {
    loading = p.asked = true;
    try {
      const {scene:model,animations} = await getSmartGltfLoader().loadAsync(lodFile(p.file,level));
      p.mixer = new T.AnimationMixer(model);
      p.actions = Object.fromEntries(animations.map(a => [a.name,p.mixer.clipAction(a)]));
      for (const need of ['Idle','Walk','Talk']) if (!p.actions[need]) throw Error(p.file+' 缺少動作 '+need);
      p.body = joined(model);
      p.model = model;
      p.current = null;
      lightTownsfolk(model);
      lighten(p.body,lodFile(p.file,level));
      model.visible = false;
      scene.add(model);
    } finally {
      loading = false;
    }
  }

  function play(p, name) {
    const next = p.actions[name] ?? p.actions.Talk;
    if (p.current === next) return;
    next.reset().play();
    if (p.current) p.current.crossFadeTo(next,.25,false);
    p.current = next;
  }

  return {
    people,crowd:town.crowd,meshes:town.meshes,
    looks: town.looks, around: town.around,
    dispose: town.dispose,
    // Whether the player stands by the guard, who then wears the full body.
    get guarded() { return guarded; },
    update(player, hours, dt, current = quality()) {
      time += dt;
      level = current;
      const phone = level !== 'laptop', share = crowdShare(hours);
      here[0] = player.x; here[1] = -player.z;
      people.forEach((p, i) => {
        const w = p.walker, far = Math.hypot(w.x-here[0],w.y-here[1]);
        // Who is out follows the hour, but nobody appears or vanishes in front of the player.
        if (far > 25 || !p.out) p.here = w.rank <= share && (!phone || i === 0);
        w.update(dt,far < 30 ? here : null,free,walkersOnly);
        w.h = ground(w.x,-w.y) ?? w.h ?? .8;
        if (!p.asked && !loading && far < 60 && p.here) load(p).catch(error => { console.warn('居民載入失敗 '+p.file,error); later(() => { p.asked = false; }); });
        if (!p.model) return;
        p.out = p.here && shown() && far < (phone ? 30 : 45);
        p.model.visible = p.out && seen(w.x,w.h,-w.y);
        if (!p.model.visible) return;
        p.model.position.set(w.x,w.h,-w.y);
        p.model.rotation.y = w.yaw;
        p.body.castShadow = far < 16;
        play(p,w.clip);
        p.current.timeScale = w.mode === 'walk' ? w.rate : 1;
        p.mixer.update(dt);
        if (time > p.blink+.16) p.blink = time+2+3*Math.random();
        if (p.body.morphTargetInfluences) p.body.morphTargetInfluences[0] = Math.sin(Math.PI*T.MathUtils.clamp((time-p.blink)/.16,0,1));
      });
      const reach = talkingPhone+(close ? 3 : 1.5);
      guarded = guards.some(([x,y]) => Math.hypot(x-here[0],y-here[1]) < reach+4);
      close = +(guarded || people.some(p => p.model?.visible && Math.hypot(p.walker.x-here[0],p.walker.y-here[1]) < reach));
      chat(walkersOnly,Math.random);
      town.update(player,hours,dt,level,walkersOnly);
    }
  };
}
