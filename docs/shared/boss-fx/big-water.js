// Water that fills a room, on top of boss-fx.js: a floor of flowing water with a warning drawn into it, a tall ring wave whose crest breaks
// inwards or outwards, and waterspouts up to the roof. It borrows the pictures, the clock, the light, the hero, the slabs and, unless told
// otherwise, the colours of the `fx` it is given. Every part is one mesh, made once and drawn only while it is set. What strikes is up to the floor.
import { BIG, PARTS, SPOUTS, bigCost, edgeOf } from './big-water-core.js';
import * as looks from './big-water-shaders.js';

const lent = ['uTime','uLight','uCalm','uNet','uHero','uEye','uSlabs'], colours = {deep:'uDeep',body:'uBody',pale:'uPale',foam:'uFoam'};
// waist and top: shares of the radius; opens: from which share of the height; spill: the share of a strand that turns over and falls; twist: more or less winding;
// fine: 1 for thin streaks and drops of foam, 0 for the coarse foam of a small one.
export const FORM = Object.freeze({spout:Object.freeze({waist:.62,top:1.5,opens:.36,spill:0,twist:1,fine:1}),small:Object.freeze({waist:.7,top:.8,opens:.5,spill:.3,twist:.6,fine:0})});

/**
 * parts: which of 'floor', 'surge' and 'spout' to make. palette: deep, body, pale, foam (else those of `fx`), sky (light through the top of a
 * spout), void and rim (the two colours of water that swallows light). bright: its own brightness on top of fx.light. swallow: 0 to 1.
 * form: what differs from FORM, for `spout` and for `small`.
 */
export function createBigWater(T, scene, fx, {parts = PARTS, palette = {}, bright = 1, swallow = 0, form = {}} = {}) {
  const from = fx.meshes[0].material.uniforms, size = BIG[fx.level], own = value => ({value}), meshes = [], owned = [];
  const shared = Object.fromEntries(lent.map(name => [name,from[name]]));
  for (const [name,uniform] of Object.entries(colours)) shared[uniform] = palette[name] ? own(new T.Color(palette[name])) : from[uniform];
  Object.assign(shared,{uBright:own(bright),uSwallow:own(swallow),uVoid:own(new T.Color(palette.void ?? '#020207')),uRim:own(new T.Color(palette.rim ?? '#8b7fb0')),uSky:own(new T.Color(palette.sky ?? '#000000'))});
  const shown = {floor:0,surge:0,spout:0,small:0}, all = {};

  // A sheet from (0, 0) to (1, 1), drawn `count` times.
  function sheet([across,up], count) {
    const plain = new T.PlaneGeometry(1,1,across,up).translate(.5,.5,0), g = new T.InstancedBufferGeometry();
    g.setIndex(plain.index);
    g.setAttribute('position',plain.attributes.position);
    g.instanceCount = count;
    owned.push(plain,g);
    return g;
  }
  function add(name, geometry, look, uniforms, order, options = {}) {
    const m = new T.ShaderMaterial({uniforms:{...shared,...uniforms},vertexShader:look.vertex,fragmentShader:look.fragment,side:T.DoubleSide,toneMapped:false,transparent:true,...options});
    const mesh = new T.Mesh(geometry,m);
    Object.assign(mesh,{name:'Boss fx big '+name,frustumCulled:false,visible:false,renderOrder:order,castShadow:false,receiveShadow:false});
    scene.add(mesh);
    meshes.push(mesh);
    owned.push(m);
    all[name] = {mesh,u:uniforms,g:geometry};
  }
  const four = () => own(Array.from({length:SPOUTS},() => new T.Vector4()));
  // Under every mark that lies on the ground, so that a warning of boss-fx.js is never covered.
  if (parts.includes('floor')) add('floor',sheet(size.floor,1),looks.floor,{uPlace:own(new T.Vector4()),uHole:own(.01),uShow:own(0),uTurn:own(0),uFade:own(1.4),uWarn:own(new T.Vector4())},.9,{depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  if (parts.includes('surge')) add('surge',sheet(size.surge,1),looks.surge,{uPlace:own(new T.Vector4()),uEdge:own(1),uHigh:own(0),uWay:own(1),uToward:own(0),uSeed:own(0),uEnd:own(1e3),uStrength:own(1)},2);
  if (parts.includes('spout')) for (const [name,count] of [['spout',1],['small',SPOUTS]]) {
    const [pieces,strands] = size[name], {waist,top,opens,spill,twist,fine} = {...FORM[name],...form[name]};
    add(name,sheet([pieces,1],count*strands),looks.spout,{uAt:four(),uRun:four(),uForm:own(new T.Vector4(waist,top,opens,spill)),uTwist:own(twist),uFine:own(fine),uGround:own(0),uStrands:own(strands),uThin:own(0),uSee:own(new T.Vector4())},3);
  }

  const hero = from.uHero.value;
  const water = {
    meshes,
    /** Its brightness on top of `fx.light`. */
    set bright(v) { shared.uBright.value = v; },
    /** 0: plain water. 1: it takes the light in, only its torn edges are seen. May change from picture to picture. */
    set swallow(v) { shared.uSwallow.value = v; },
    /** Once a picture, after fx.begin: what is not set again is not drawn. */
    begin() { for (const name in all) all[name].mesh.visible = false; for (const name in shown) shown[name] = 0; },
    /**
     * The room's floor from `hole` to `radius` metres round (x, z). `turn`: radians the water has turned. `warn`: {show, reach, passed} marks
     * the ground up to `reach` that a ring wave will strike; the wedges behind the slabs of `fx` and all that is `passed` stay dark.
     */
    floor(x, y, z, {radius, hole = .01, show = 1, turn = 0, fade = 1.4, warn = null}) {
      if (!all.floor || show <= 0) return;
      const {mesh,u} = all.floor;
      mesh.visible = true; shown.floor = 1;
      u.uPlace.value.set(x,y,z,radius); u.uHole.value = hole; u.uShow.value = show; u.uTurn.value = fx.calm ? 0 : turn; u.uFade.value = fade;
      if (warn) u.uWarn.value.set(warn.show,warn.reach,warn.passed ?? 0,0); else u.uWarn.value.set(0,0,0,0);
    },
    /** One ring wave; the numbers are those that strike, as for fx.ring. way: 1 runs and breaks outwards, -1 inwards. `end`: no water farther out. */
    surge(x, y, z, {radius, thick, high, way = 1, strength = 1, seed = 0, end = 1e3, toward = Math.atan2(hero.x-x,hero.z-z)}) {
      if (!all.surge || strength <= 0 || high <= .03) return;
      const {mesh,u} = all.surge;
      mesh.visible = true; shown.surge = 1;
      u.uPlace.value.set(x,y,z,radius); u.uEdge.value = Math.min(end,edgeOf(radius,thick,way)); u.uHigh.value = high; u.uWay.value = way;
      u.uStrength.value = strength; u.uSeed.value = seed; u.uToward.value = toward; u.uEnd.value = end;
    },
    /**
     * A waterspout; `radius` is where it strikes, `grow` 0 to 1 how far it has risen, `fall` 0 to 1 how far it has come down. One tall one, or
     * up to four with `small`. `thin` 0 to 1: how far its strands have grown thin. `see` {x, y, z, show}: what stands before this point is torn
     * away. These are only the winding strands: `fx.column` in their middle gives them a heart of water and a crown of spray.
     */
    spout(x, y, z, {radius, high, grow = 1, fall = 0, turn = 0, seed = 0, thin = 0, see = null, small = false}) {
      const part = small ? 'small' : 'spout', i = shown[part];
      if (!all[part] || grow <= .02 || fall >= 1 || i >= (small ? SPOUTS : 1)) return;
      const {mesh,u,g} = all[part];
      mesh.visible = true; shown[part] = i+1;
      g.instanceCount = (i+1)*u.uStrands.value; u.uThin.value = thin;
      if (see) u.uSee.value.set(see.x,see.y,see.z,see.show); else u.uSee.value.set(0,0,0,0);
      u.uAt.value[i].set(x,z,radius,high); u.uRun.value[i].set(grow,fall,fx.calm ? 0 : turn,seed); u.uGround.value = y;
    },
    /** What was set for this picture, with its triangles and draws. */
    count() { return {...shown,draws:meshes.filter(m => m.visible).length,triangles:bigCost(fx.level,shown)}; },
    /** Everything at once, once, under the ground: so the first blow does not wait for its shaders. */
    warm(x, y, z) {
      water.begin();
      water.floor(x,y,z,{radius:.2,fade:.1});
      water.surge(x,y,z,{radius:.2,thick:.1,high:.05});
      water.spout(x,y,z,{radius:.1,high:.1});
      water.spout(x,y,z,{radius:.1,high:.1,small:true});
    },
    clear() { water.begin(); },
    dispose() { for (const m of meshes) scene.remove(m); for (const o of owned) o.dispose(); }
  };
  return water;
}
export { BIG, PARTS, SPOUTS, bigCost, edgeOf };
