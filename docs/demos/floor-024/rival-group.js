// Yue fighting the player: the model of rival.js, the rules of duel-ai.js and the contract of a group of foes (see foe-group.js).
// wilds.js holds it for the length of one duel and puts it away; `done(result)` is called once, when the piece is over.
import { loadYue } from './rival.js';
import { light } from './rival-data.js';
import { createDuel } from './duel-ai.js';
import { createStrikeFx, looks } from './strike-fx.js';

looks.yue = light;
looks.plain = {color:'#cfdcdc',core:'#ffffff',inner:.6};
const none = [], reach = .1, stay = .75;
const each = (value, i) => Array.isArray(value) ? value[i] : value;

// ring: {x, z, r} in scene metres. stand(x, z) is the height of the ground. share() is the player's health as a share of the most.
export async function createRivalGroup({scene, ring, stand, mode = 'first', random, share = () => 1, done = () => {}}) {
  const calm = typeof matchMedia === 'function'
    && (matchMedia('(prefers-reduced-motion:reduce)').matches || matchMedia('(pointer: coarse)').matches);
  const figure = await loadYue({calm}), duel = createDuel({mode,ring,random,stand}), fx = createStrikeFx(scene,{calm});
  scene.add(figure.root);
  const body = duel.motion.body;
  const capsule = {a:[0,0,0],b:[0,0,0],radius:.32}, foot = [0,0,0], sign = [0,0,0];
  const target = {
    id:'yue',kind:'rival',name:'岳',level:39,radius:.4,foot,tilt:[0,0],carry:0,flinch:0,fighting:true,alive:true,get capsules() { return duel.result ? none : [capsule]; },get x() { return body.x; },get z() { return body.z; },get y() { return body.y; },
    hold() {}, push() {}, hit() {},
    hurt:value => duel.hurt(value),
    parried:() => duel.parried()
  };
  const targets = [target];
  const striker = {
    id:'yue-spear',foot,reach,heavy:false,
    get glint() { const act = duel.motion.act; return Boolean(act && act.raw.windup && act.t > 10 && act.t < act.raw.windup && (act.name === 'lunge' || act.name === 'whirl')); },
    get sign() { return duel.ends[1] ?? sign; },
    get striking() { return duel.striking; },
    get struck() { return duel.struck; },
    get damage() { const raw = duel.motion.act?.raw; return raw ? Math.round((each(raw.damage,duel.index) ?? raw.damage[0])*duel.hit) : 0; },
    blade:k => duel.blade(k),
    landed() {}
  };
  const strikers = [striker];
  let placed = false, finished = null, shown = false, last = {x:0,z:0};
  const place = ({x,y,z}) => { duel.put(x,z); placed = true; };
  function settle() {
    const {x,y,z} = body;
    foot[0] = x; foot[1] = y; foot[2] = z;
    capsule.a[0] = capsule.b[0] = x;
    capsule.a[2] = capsule.b[2] = z;
    capsule.a[1] = y+capsule.radius;
    capsule.b[1] = y+1.5;
  }
  function effects(dt, camera) {
    const {act} = duel.motion;
    const glowing = act?.name === 'lunge' || act?.name === 'whirl', cutting = act?.hits.some(([from,to]) => act.t >= from-1 && act.t <= to+1);
    const look = glowing ? 'yue' : 'plain', ends = duel.ends;
    if (glowing && act.t > 12 && act.t < act.raw.windup) fx.star(ends[1],.03,look);
    if (act && act.t === act.raw.flash) fx.thrust(...ends,look,act.raw.heavy);
    if (cutting) fx.trail(...ends,look);
    else if (shown) fx.cut();
    shown = Boolean(cutting);
    fx.update(dt,camera);
  }
  settle();
  return {
    targets, strikers,
    foes:{all:[target],rules:duel},
    duel,
    get engaged() { return !duel.result; },
    get safe() { return false; },
    get busy() { return finished ? '' : '決鬥中'; },
    get notice() { return ''; },
    get finished() { return finished; },
    step(player, radius, down) {
      if (!placed) place(player);
      last = {x:player.x,z:player.z};
      duel.step({x:player.x,y:player.y,z:player.z,share:share(),down});
      figure.show();
      settle();
      if (duel.result) targets.length = 0;
      if (duel.over && !finished) { finished = duel.result; done(duel.result); }
    },
    // Two bodies never stand in one another.
    pushed(out) {
      const dx = last.x-body.x, dz = last.z-body.z, far = Math.hypot(dx,dz) || 1, gap = far-stay;
      if (duel.result || gap >= -.01) return false;
      const by = Math.min(-gap,.06)/far;
      out[0] = dx*by;
      out[1] = dz*by;
      return true;
    },
    reset() {},
    draw(dt, rest, camera) {
      effects(dt,camera);
    },
    bars:() => duel.result ? none : [{id:target.id,name:target.name,level:target.level,share:duel.share,weak:false,chief:true}],
    dispose() {
      scene.remove(figure.root);
      fx.dispose?.();
    }
  };
}
