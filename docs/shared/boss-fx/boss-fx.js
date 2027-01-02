// Water, stone and steam for the big moves of a floor guardian: wave fronts, water blades, columns, a vortex, painted splashes, steam,
// flying stones, sparks and what is left on the ground. T is the three.js of the floor. Every kind is one mesh that is drawn only while
// something of it shows; nothing is made while a fight runs. What strikes and when is up to the floor: it gives the same numbers here.
import { CELLS, COLUMNS, LEVELS, PATH, PUFFS, SLABS, WAVES, besideView, capped, cost, crest, near, splashAt } from './boss-fx-core.js';
import * as looks from './shaders.js';

export const PALETTE = Object.freeze({deep:'#0a2629',body:'#1d5250',pale:'#7ba9a0',foam:'#d3d8ca',hot:'#ffe9a8',ember:'#d8842a',
  stone:'#6a747b',moss:'#3b4a26',shell:'#33404f',bronze:'#6b4d22'});

/**
 * level: 'laptop' or 'phone'. calm: reduced motion (half the height, no hanging crest, no stones or sparks, foam that does not turn).
 * palette: colours that differ from PALETTE. base: where the three pictures are.
 */
export function createBossFx(T, scene, {level = 'laptop', calm = false, palette = {}, base = new URL('./art/',import.meta.url), random = Math.random, loader = new T.TextureLoader()} = {}) {
  const most = LEVELS[level], tones = {...PALETTE,...palette}, colour = name => new T.Color(tones[name]);
  const picture = (name, repeat) => {
    const t = loader.load(new URL(name,base).href);
    t.colorSpace = T.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  };
  const splash = picture('splash.webp'), net = picture('foam.webp',true), ground = picture('ground.webp');
  const shared = {uTime:{value:0},uLight:{value:1},uCalm:{value:calm ? 1 : 0},uNet:{value:net},uSplash:{value:splash},uGround:{value:ground},
    uHero:{value:new T.Vector3(0,-99,0)},uEye:{value:new T.Vector3()},uSlabs:{value:Array.from({length:SLABS},() => new T.Vector4())},
    uDeep:{value:colour('deep')},uBody:{value:colour('body')},uPale:{value:colour('pale')},uFoam:{value:colour('foam')},uHot:{value:colour('hot')},uEmber:{value:colour('ember')}};
  const meshes = [], owned = [splash,net,ground];

  // ---------- meshes ----------

  function material({vertex,fragment}, own = {}, options = {}) {
    const m = new T.ShaderMaterial({uniforms:{...shared,...own},vertexShader:vertex,fragmentShader:fragment,side:T.DoubleSide,toneMapped:false,...options});
    owned.push(m);
    return m;
  }
  function instanced(plain, count, names) {
    const g = new T.InstancedBufferGeometry(), rows = {};
    g.setIndex(plain.index);
    g.setAttribute('position',plain.attributes.position);
    for (const [name,size] of names) {
      const a = new T.InstancedBufferAttribute(new Float32Array(count*size),size);
      a.setUsage(T.DynamicDrawUsage);
      g.setAttribute(name,a);
      rows[name] = a;
    }
    g.instanceCount = 0;
    owned.push(g);
    return {g,rows};
  }
  // A sheet from (x0, y0) to (1, 1) with so many pieces each way.
  function sheet([across,up], x0 = 0) {
    const g = new T.PlaneGeometry(1-x0,1,across,up).translate((1+x0)/2,.5,0);
    owned.push(g);
    return g;
  }
  // A piece of a thick shell: two plates of two by two fields, y tells the side, and the broken edge round them. The shader tears and bends it.
  function splinter() {
    const at = [], index = [], rim = [[0,0],[1,0],[2,0],[2,1],[2,2],[1,2],[0,2],[0,1]];
    for (const side of [1,-1]) for (let i = 0; i < 9; i++) at.push(i%3-1,side,Math.floor(i/3)-1);
    for (let i = 0; i < 4; i++) { const a = i%2+3*(i>>1); for (const s of [0,9]) index.push(a+s,a+3+s,a+1+s,a+1+s,a+3+s,a+4+s); }
    rim.forEach(([x,z],i) => { const [u,w] = rim[(i+1)%8], a = x+3*z, b = u+3*w; index.push(a,b,a+9,b,b+9,a+9); });
    const g = new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(at),3));
    g.setIndex(index);
    owned.push(g);
    return g;
  }
  function add(name, geometry, m, order) {
    const mesh = new T.Mesh(geometry,m);
    Object.assign(mesh,{name:'Boss fx '+name,frustumCulled:false,visible:false,renderOrder:order,castShadow:false,receiveShadow:false});
    scene.add(mesh);
    meshes.push(mesh);
    return mesh;
  }
  const see = {transparent:true,depthWrite:false}, thin = {transparent:true};
  const waves = instanced(sheet(most.wave,-1),WAVES,[['aAt',4],['aRun',4],['aLook',4]]), waveMesh = add('waves',waves.g,material(looks.wave,{},thin),2);
  const strips = instanced(sheet(most.ribbon),2,[]), path = {uA:{value:Array.from({length:PATH},() => new T.Vector3())},uB:{value:Array.from({length:PATH},() => new T.Vector3())},uGone:{value:0},uWide:{value:1}};
  const strip = add('ribbon',strips.g,material(looks.ribbon,path,thin),2);
  const columns = instanced(sheet(most.column),COLUMNS,[['aAt',4],['aRun',4]]), columnMesh = add('columns',columns.g,material(looks.column,{},thin),2);
  const whirl = {uPlace:{value:new T.Vector4()},uSpin:{value:0},uDepth:{value:1},uStrength:{value:0},uInner:{value:1}};
  const vortexMesh = add('vortex',sheet(most.vortex),material(looks.vortex,whirl,thin),2);
  const quad = sheet([1,1]);
  const lie = instanced(quad,most.grounds,[['aAt',4],['aSize',4],['aState',4]]), lyingMesh = add('ground',lie.g,material(looks.lying,{},{...see,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),1);
  const cards = instanced(quad,most.cards,[['aAt',4],['aSize',4],['aCell',4],['aState',4]]), cardMesh = add('splashes',cards.g,material(looks.card,{},see),4);
  const rock = new T.OctahedronGeometry(1,0);
  if (!rock.index) rock.setIndex([...Array(rock.attributes.position.count).keys()]);
  owned.push(rock);
  const stones = instanced(rock,most.stones,[['aFrom',4],['aGo',4],['aLook',4],['aTone',3]]), stoneMesh = add('stones',stones.g,material(looks.stone),2);
  const shards = instanced(splinter(),most.shards,[['aFrom',4],['aGo',4],['aLook',4],['aTone',3]]), shardMesh = add('shards',shards.g,material(looks.shard),2);
  const needle = sheet([1,1],-1);
  const sparks = instanced(needle,most.sparks,[['aFrom',4],['aGo',4],['aLook',4]]), sparkMesh = add('sparks',sparks.g,material(looks.spark,{},{...see,blending:T.AdditiveBlending}),5);

  // ---------- what lives for a while ----------

  const blank = () => ({age:0,life:0,x:0,y:0,z:0,wide:0,high:0,kind:'',pick:0,flip:0,lean:0,rise:0,grow:1,show:1,light:1,far:0,steady:false,gone:0});
  const cardPool = Array.from({length:most.cards},blank), order = [];
  const groundPool = Array.from({length:most.grounds},() => ({age:0,life:0,x:0,y:0,z:0,yaw:0,wide:0,long:0,kind:0,seed:0,in:.2,out:1,show:1,a:0,b:0,fixed:false,grown:1}));
  const shape = [0,0,0,0], hero = {x:0,y:-99,z:0}, eye = {x:0,y:0,z:0};
  let time = 0, nextCard = 0, nextGround = 0, nextStone = 0, nextShard = 0, nextSpark = 0, stonesUntil = 0, shardsUntil = 0, sparksUntil = 0, waveCount = 0, columnCount = 0, vortexOn = false, steady = 0, fixedGrounds = 0;

  // The free place, else the one that is nearest to its end; places set every frame are taken from the other end.
  function free(pool, from) {
    let best = from, least = Infinity;
    for (let i = 0; i < pool.length; i++) {
      const j = (from+i)%pool.length, c = pool[j];
      if (c.steady || c.fixed) continue;
      if (c.age >= c.life) return j;
      if (c.life-c.age < least) { least = c.life-c.age; best = j; }
    }
    return best;
  }
  // The kinds lie on one another in this order: wet under cracks under foam.
  const layers = [0,3,4,2,6,7,5,1], kinds = ['wet','foam','crack','lane','arc','lid','trail','wake'];

  const lip = [0,0], plume = {kind:'wide',seed:0,show:1,gone:0};
  // A small picture of water for this frame that comes and goes by itself: `k` 0 to 1 is how old it is.
  function plumed(x, y, z, wide, high, kind, seed, k, show = 1) {
    plume.kind = kind; plume.seed = seed; plume.gone = .12+.8*k*k; plume.show = show;
    fx.jet(x,y,z,wide,high,plume);
  }
  // Drops that the wind tears off the crest, and the foam behind it. `along` -1 to 1 is a place on the wave.
  const share = (i, seed) => { const v = Math.sin(i*12.9898+seed*78.233)*43758.5453; return v-Math.floor(v); };
  function spray(n, high, seed, strength, place) {
    if (calm || strength < .5) return;
    for (let i = 0; i < n; i++) {
      const clock = time*1.5+share(i,seed), k = clock%1, turn = Math.floor(clock), at = place((i+share(i+turn*7,seed+1))/n*2-1);
      crest(at.turn,seed,time,Math.hypot(at.x-hero.x,at.z-hero.z),lip);
      const top = high*Math.max(.26,lip[0]), wide = high*(1+.9*share(turn+i,seed+2)), up = high*(.55+.5*share(turn+i,seed+3));
      // It starts under the lip, rises and is carried on ahead of it.
      plumed(at.x+at.ax*.25*k*high,at.y+top*(.45+.25*k),at.z+at.az*.25*k*high,wide,up*(.5+.8*Math.min(1,k*2)),i%3 ? 'wide' : 'tall',i+turn*3,k,Math.min(1,(1-k)*2.5));
    }
  }
  const spot = {x:0,y:0,z:0,ax:0,az:0,turn:0};

  const fx = {
    level, calm, meshes, limits:most,
    get time() { return time; },
    /** Once a picture, before anything is set: the seconds since the last one, the hero {x, y, z} and the camera's place. */
    begin(dt, at, camera) {
      time += dt;
      shared.uTime.value = time;
      hero.x = at.x; hero.y = at.y; hero.z = at.z;
      eye.x = camera.x; eye.y = camera.y; eye.z = camera.z;
      shared.uHero.value.set(at.x,at.y,at.z);
      shared.uEye.value.set(camera.x,camera.y,camera.z);
      waveCount = columnCount = 0;
      vortexOn = strip.visible = false;
      whirl.uStrength.value = 0;
      for (const c of cardPool) if (c.steady) { c.steady = false; c.life = 0; }
      for (const g of groundPool) if (g.fixed) { g.fixed = false; g.life = 0; }
      steady = fixedGrounds = 0;
      for (const c of cardPool) if (c.life) c.age += dt;
      for (const g of groundPool) if (g.life) g.age += dt;
    },
    /** 0 to 1: how bright the room is. */
    set light(v) { shared.uLight.value = v; },
    /** Standing slabs that break a wave: [{x, z, half, on}]. */
    slabs(list) { shared.uSlabs.value.forEach((v,i) => { const s = list[i]; if (s?.on) v.set(s.x,s.z,s.half,1); else v.w = 0; }); },

    // ---------- set anew for every picture ----------

    /** A ring of water that stands round (x, z). `thick` is how deep it strikes; `strength` fades it in and out; `toward` is where the hero is. */
    ring(x, y, z, {radius, thick, high, strength = 1, seed = 0, toward = Math.atan2(hero.x-x,hero.z-z)}) {
      if (strength <= 0 || waveCount >= WAVES) return;
      const i = waveCount++, {aAt,aRun,aLook} = waves.rows;
      aAt.setXYZW(i,x,y,z,0);
      aRun.setXYZW(i,radius,high,thick,seed);
      aLook.setXYZW(i,0,strength,toward,1);
      const long = Math.min(5,radius);
      fx.lay('trail',x,y,z,{wide:2*radius,grown:1,show:Math.min(1,radius/3)*strength,seed:1-long/radius});
      spray(level === 'phone' ? 5 : 11,high,seed+i,Math.min(strength,radius),s => {
        const a = s*Math.PI+seed, sin = Math.sin(a), cos = Math.cos(a);
        spot.x = x+sin*radius; spot.y = y; spot.z = z+cos*radius; spot.ax = sin; spot.az = cos; spot.turn = 2*a;
        return spot;
      });
    },
    /** A wall of water `wide` across that runs along `yaw`; (x, z) is the middle of what strikes. */
    front(x, y, z, {yaw, wide, thick, high, strength = 1, seed = 0}) {
      if (strength <= 0 || waveCount >= WAVES) return;
      const i = waveCount++, {aAt,aRun,aLook} = waves.rows;
      aAt.setXYZW(i,x,y,z,1);
      aRun.setXYZW(i,wide/2,high,thick,seed);
      aLook.setXYZW(i,yaw,strength,0,1);
      const sin = Math.sin(yaw), cos = Math.cos(yaw), long = Math.min(5,wide);
      fx.lay('wake',x-sin*long/2,y,z-cos*long/2,{yaw,wide,long,show:strength});
      spray(wide < 6 ? 2 : level === 'phone' ? 6 : 13,high,seed+i,strength,s => {
        spot.x = x+cos*s*wide/2; spot.y = y; spot.z = z-sin*s*wide/2; spot.ax = sin; spot.az = cos; spot.turn = s*wide*.16;
        return spot;
      });
    },
    /** A leaf of water between two edges of PATH points each, set by `edge(i, ax, ay, az, bx, by, bz)`: b is the edge that cuts. `gone` 0 to 1. */
    ribbon(edge, gone = 0, layers = 2, wide = 1) {
      if (gone >= 1) return;
      strip.visible = true;
      strips.g.instanceCount = calm ? 1 : layers;
      path.uGone.value = gone;
      path.uWide.value = wide;
      for (let i = 0; i < PATH; i++) edge(i,path.uA.value[i],path.uB.value[i]);
    },
    /** A pillar of water; `radius` is where it strikes on the ground. */
    column(x, y, z, {radius, high, strength = 1, seed = 0}) {
      if (strength <= 0 || high <= 0 || columnCount >= COLUMNS) return;
      const i = columnCount++;
      columns.rows.aAt.setXYZW(i,x,y,z,radius);
      columns.rows.aRun.setXYZW(i,high*(calm ? .6 : 1),strength,seed,0);
      if (calm || strength < .35) return;
      // It bursts at its top, drops fall round it, and its foot is torn water, no wider than it strikes.
      const crown = level === 'phone' ? 2 : 5, falling = level === 'phone' ? 1 : 3, feet = level === 'phone' ? 1 : 3;
      for (let k = 0; k < crown+falling+feet; k++) {
        const clock = time*(k < crown ? 1.9 : 1.3)+share(k,seed), age = clock%1, turn = Math.floor(clock)+k, a = (k+share(turn,seed))*2.4, sin = Math.sin(a), cos = Math.cos(a), size = .8+.4*share(turn,seed+1);
        if (k < crown) plumed(x+sin*radius*(.3+.35*age),y+high*(.64+.14*age),z+cos*radius*(.3+.35*age),radius*1.35*size,high*.32*size*(.6+.6*age),k%2 ? 'wide' : 'tall',turn,age,strength);
        else if (k < crown+falling) plumed(x+sin*radius*.8,y+high*(.6-.5*age*age),z+cos*radius*.8,radius*1.1*size,high*.34*size,'fall',turn,age*.8,strength);
        else plumed(x+sin*radius*.55,y,z+cos*radius*.55,radius*1.5*size,radius*.75*size,'wide',turn,age*.7,strength);
      }
    },
    /** Water that winds into (x, z). `inner` is the radius in which it strikes, `spin` its turns so far. */
    vortex(x, y, z, {radius, inner, strength, spin, depth = 1}) {
      vortexOn = strength > 0;
      if (!vortexOn) return;
      whirl.uPlace.value.set(x,y,z,radius);
      whirl.uInner.value = inner;
      whirl.uStrength.value = strength;
      whirl.uSpin.value = calm ? 0 : spin;
      whirl.uDepth.value = calm ? .3 : depth;
    },
    /** A spring that keeps going, for this picture only. */
    jet(x, y, z, wide, high, {kind = high > wide*.9 ? 'tall' : 'wide', seed = 0, show = 1, gone = .12} = {}) {
      if (steady >= most.cards*.72) return;
      const at = free(cardPool,most.cards-1-steady), c = cardPool[at], step = calm ? 0 : Math.floor(time*8+seed*3.7), pulse = calm ? 1 : .86+.14*Math.sin(time*11+seed*5);
      steady++;
      c.steady = true; c.age = .4; c.life = 1; c.x = x; c.y = y; c.z = z; c.wide = wide; c.high = high*pulse; c.kind = kind;
      c.pick = step%3; c.flip = (step>>1)%2; c.lean = c.rise = 0; c.show = show; c.light = seed; c.gone = gone;
    },
    /** Something on the ground for this picture only: see `ground`, and `trail` and `wake`, that a ring and a front lay by themselves. `grown` 0 to 1. */
    lay(kind, x, y, z, {yaw = 0, wide, long = wide, grown = 1, show = 1, seed = 0, a = 0, b = 0}) {
      if (show <= 0 || fixedGrounds >= most.grounds-2) return;
      const g = groundPool[free(groundPool,most.grounds-1-fixedGrounds)];
      fixedGrounds++;
      g.fixed = true; g.age = 0; g.life = 1; g.x = x; g.y = y; g.z = z; g.yaw = yaw; g.wide = wide; g.long = long;
      g.kind = kinds.indexOf(kind); g.seed = seed; g.grown = grown; g.show = show; g.a = a; g.b = b;
    },

    // ---------- set off once ----------

    /** A painted splash. kind: 'tall', 'wide' or 'low' (it falls as 'fall'). `wait` seconds until it starts. */
    splash(kind, x, y, z, wide, high, {life = .9, wait = 0, lean = 0, light = random()} = {}) {
      nextCard = free(cardPool,nextCard);
      Object.assign(cardPool[nextCard],{steady:false,age:-wait,life:calm ? life*.6 : life,x,y,z,wide,high:calm ? high*.6 : high,kind,pick:Math.floor(random()*3),flip:random() < .5 ? 0 : 1,lean,rise:0,grow:1,show:1,light});
    },
    /** A cloud. `rise` metres a second, `tone` its brightness. */
    steam(x, y, z, size, {life = 1.6, wait = 0, rise = .9, show = .6, tone = 1} = {}) {
      nextCard = free(cardPool,nextCard);
      Object.assign(cardPool[nextCard],{steady:false,age:-wait,life,x,y,z,wide:size,high:size,kind:'steam',pick:Math.floor(random()*4),flip:random() < .5 ? 0 : 1,lean:0,rise,grow:1.7,show:calm ? show*.5 : show,light:tone});
    },
    /** kind: 'wet', 'foam', 'crack', 'lane', 'arc' or 'lid'. It comes in `rise` seconds and goes in the last `fade` of `life`. */
    ground(kind, x, y, z, {yaw = random()*6.28, wide, long = wide, life = 3, wait = 0, rise = .2, fade = 1, show = 1, seed = kind === 'crack' ? Number(random() < .5) : random()*7, a = 0, b = 0}) {
      nextGround = free(groundPool,nextGround);
      Object.assign(groundPool[nextGround],{fixed:false,age:-wait,life,x,y,z,yaw,wide,long,kind:kinds.indexOf(kind),seed,in:rise,out:fade,show,a,b,grown:1});
    },
    /** `count` stones from (x, y, z). tone: a name of the palette. They fly `out` and `up` metres a second and lie on `ground`. `flat`: thick, bent splinters of a shell with a glint. */
    stones(count, x, y, z, {tone = 'stone', size = .16, up = 5, out = 3.4, spread = .5, ground:floor = y, life = 2.6, wait = 0, flat = false} = {}) {
      if (calm) return;
      const {aFrom,aGo,aLook,aTone} = (flat ? shards : stones).rows, c = shades[tone] ??= colour(tone), n = level === 'phone' ? Math.ceil(count*.35) : count;
      for (let k = 0; k < n; k++) {
        const i = flat ? nextShard : nextStone, a = random()*6.2832, r = Math.sqrt(random()), v = out*(.45+.75*random()), born = time+wait;
        if (flat) nextShard = (nextShard+1)%most.shards; else nextStone = (nextStone+1)%most.stones;
        aFrom.setXYZW(i,x+Math.sin(a)*r*spread,y+.1*random(),z+Math.cos(a)*r*spread,size*(.5+random()));
        aGo.setXYZW(i,Math.sin(a)*v,up*(.45+.75*random()),Math.cos(a)*v,(random()-.5)*16);
        aLook.setXYZW(i,born,life*(.7+.5*random()),floor,random()*6.28);
        const shade = .75+.5*random();
        aTone.setXYZ(i,c.r*shade,c.g*shade,c.b*shade);
        if (flat) shardsUntil = Math.max(shardsUntil,born+life*1.2); else stonesUntil = Math.max(stonesUntil,born+life*1.2);
      }
      for (const a of [aFrom,aGo,aLook,aTone]) a.needsUpdate = true;
    },
    /** Hot chips of metal. `way`: the side they fly to, or none for all round. */
    sparks(count, x, y, z, {up = 4, out = 5, way = null, size = .035, life = .55, wait = 0} = {}) {
      if (calm) return;
      const {aFrom,aGo,aLook} = sparks.rows, n = level === 'phone' ? Math.ceil(count*.35) : count;
      for (let k = 0; k < n; k++) {
        const i = nextSpark, a = way === null ? random()*6.2832 : way+(random()-.5)*1.5, v = out*(.35+.8*random()), born = time+wait;
        nextSpark = (nextSpark+1)%most.sparks;
        aFrom.setXYZW(i,x,y,z,size*(.6+.8*random()));
        aGo.setXYZW(i,Math.sin(a)*v,up*(.2+random()),Math.cos(a)*v,0);
        aLook.setXYZW(i,born,life*(.5+.7*random()),0,0);
        sparksUntil = Math.max(sparksUntil,born+life*1.2);
      }
      for (const a of [aFrom,aGo,aLook]) a.needsUpdate = true;
    },

    /** Once a picture, after everything is set. */
    end() {
      waves.g.instanceCount = waveCount;
      waveMesh.visible = waveCount > 0;
      if (waveCount) for (const n in waves.rows) waves.rows[n].needsUpdate = true;
      columns.g.instanceCount = columnCount;
      columnMesh.visible = columnCount > 0;
      if (columnCount) for (const n in columns.rows) columns.rows[n].needsUpdate = true;
      vortexMesh.visible = vortexOn;
      stoneMesh.visible = stonesUntil > time;
      stones.g.instanceCount = stoneMesh.visible ? most.stones : 0;
      shardMesh.visible = shardsUntil > time;
      shards.g.instanceCount = shardMesh.visible ? most.shards : 0;
      sparkMesh.visible = sparksUntil > time;
      sparks.g.instanceCount = sparkMesh.visible ? most.sparks : 0;
      drawCards();
      drawGrounds();
    },
    /** What of the last picture was drawn, in triangles, by kind and together. */
    count() {
      const shown = {waves:waveCount,ribbons:strip.visible ? strips.g.instanceCount : 0,columns:columnCount,vortex:Number(vortexOn),cards:cardMesh.visible ? cards.g.instanceCount : 0,
        stones:stoneMesh.visible ? most.stones : 0,shards:shardMesh.visible ? most.shards : 0,sparks:sparkMesh.visible ? most.sparks : 0,grounds:lyingMesh.visible ? lie.g.instanceCount : 0};
      return {...shown,draws:meshes.filter(m => m.visible).length,triangles:cost(level,shown)};
    },
    /** Everything at once, once, a little before the eye: so the first blow does not wait for its shaders. */
    warm(x, y, z) {
      fx.begin(0,{x:0,y:-99,z:0},{x,y:y+2,z:z+6});
      fx.ring(x,y,z,{radius:1,thick:.5,high:.1});
      fx.column(x,y,z,{radius:.1,high:.1});
      fx.vortex(x,y,z,{radius:1,inner:.2,strength:1,spin:0});
      fx.ribbon((i,a,b) => { a.set(x+i*.01,y,z); b.set(x+i*.01,y+.05,z); });
      fx.jet(x,y,z,.1,.1);
      fx.lay('wet',x,y,z,{wide:.1});
      fx.stones(1,x,y,z,{size:.01,life:.05});
      fx.stones(1,x,y,z,{size:.01,life:.05,flat:true});
      fx.sparks(1,x,y,z,{size:.01,life:.05});
      fx.end();
    },
    clear() {
      for (const c of cardPool) c.life = 0;
      for (const g of groundPool) g.life = 0;
      stonesUntil = shardsUntil = sparksUntil = 0;
      waveCount = columnCount = 0;
      vortexOn = false;
      for (const m of meshes) m.visible = false;
    },
    dispose() {
      for (const m of meshes) scene.remove(m);
      for (const o of owned) o.dispose();
    }
  };
  const shades = {};

  function drawCards() {
    order.length = 0;
    for (const c of cardPool) if (c.life && c.age >= 0 && c.age < c.life) {
      const dx = c.x-eye.x, dz = c.z-eye.z;
      c.far = dx*dx+dz*dz;
      // Few enough to be put in order by hand: the farthest first.
      let i = order.length;
      order.push(c);
      while (i > 0 && order[i-1].far < c.far) { order[i] = order[i-1]; i--; }
      order[i] = c;
    }
    cardMesh.visible = order.length > 0;
    cards.g.instanceCount = order.length;
    if (!order.length) return;
    const {aAt,aSize,aCell,aState} = cards.rows;
    for (let i = 0; i < order.length; i++) {
      const c = order[i], k = c.age/c.life, beside = besideView(c.x,c.z,hero,eye);
      let {wide,high,kind,y,gone,show} = c;
      let cell;
      if (kind === 'steam') {
        const grow = .55+.45*Math.min(1,k*3)+(c.grow-1)*k;
        wide *= grow; high *= grow; y += c.rise*c.age;
        gone = k;
        show *= Math.min(1,k*6)*(1-k)*Math.min(1,Math.max(.12,beside/2.2));
        cell = PUFFS[c.pick];
      } else {
        if (!c.steady) {
          splashAt(k,shape);
          wide *= shape[0]; high *= shape[1]; gone = shape[2];
          if (shape[3] && kind === 'tall') kind = 'fall';
        }
        // A splash that would hide the hero becomes a low one.
        const least = capped(high,Math.max(0,beside-wide*.15));
        if (least < high*.55 && kind !== 'low') kind = 'low';
        high = least;
        cell = CELLS[kind][c.pick];
      }
      aAt.setXYZW(i,c.x,y,c.z,0);
      aSize.setXYZW(i,wide,high,c.flip,c.lean);
      aCell.setXYZW(i,cell[0],cell[1],cell[2],cell[3]);
      aState.setXYZW(i,gone,show,kind === 'steam' ? 1 : 0,c.light);
    }
    for (const n in cards.rows) { const a = cards.rows[n]; a.clearUpdateRanges?.(); a.addUpdateRange?.(0,order.length*a.itemSize); a.needsUpdate = true; }
  }
  function drawGrounds() {
    const {aAt,aSize,aState} = lie.rows;
    let n = 0;
    for (const kind of layers) for (const g of groundPool) {
      if (g.kind !== kind || !g.life || g.age < 0 || g.age >= g.life) continue;
      const grown = g.fixed ? g.grown : Math.min(1,g.age/g.in), show = g.fixed ? g.show : g.show*Math.min(1,(g.life-g.age)/g.out);
      aAt.setXYZW(n,g.x,g.y+.012*(kind === 0 ? 1 : kind === 2 ? 2 : 3),g.z,g.yaw);
      aSize.setXYZW(n,g.wide,g.long,g.kind,g.seed);
      aState.setXYZW(n,grown,show,g.a,g.b);
      n++;
    }
    lyingMesh.visible = n > 0;
    lie.g.instanceCount = n;
    if (n) for (const name in lie.rows) lie.rows[name].needsUpdate = true;
  }
  return fx;
}
export { near, PATH };
