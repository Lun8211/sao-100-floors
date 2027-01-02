// The monsters as rules: what each is doing, where it stands, who may attack and what a blow does to it. No Three.js here.
//   rest, notice, approach, warning, attack, recover, staggered, return, dead, and for some block or flee
// The picture only reads clip and time from here, so what is seen and what hits is the same moment.
import { foes as kinds, flinch, harm, limits, revival, weaken } from './foe-data.js';
import { embody } from './foe-body.js';
import { createShots } from './foe-shots.js';
import { createSteps } from './foe-steps.js';
import { near } from './mover.js';
import { flankHand } from './foe-pack.js';

const clamp = (v,low,high) => Math.min(high,Math.max(low,v));
const asleep = ['rest','return','dead'], attacking = ['warning','attack'];
const within = (t, span) => Boolean(span) && t >= span[0] && t < span[1];

// places: [{kind, at:[x,z], level, yaw, inside, depth}]. inside(x, z) tells where it may go, depth how far it lies under the
// surface that is drawn. stand(x, z, y) gives the height of the ground or null, and a place may have one of its own.
// In the open a place also has `stroll`, how many metres its monster wanders, and hunts(x, z, y), where it still goes for the player.
// refuge(x, z, y) is ground where nothing touches the player. emit(name, foe, x, y, z) starts an effect.
// down(foe) is called once when a foe is killed; the player always struck last.
export function createFoes(places, {stand, random = Math.random, emit = () => {}, again = revival, refuge = () => false, down = () => {}, life}) {
  const player = {x:0,y:0,z:0,radius:.3,down:false,safe:false}, crowd = [];
  const steps = createSteps({crowd,player}), shots = createShots(stand);
  const between = ([least,most]) => Math.round(least+(most-least)*random());
  let clock = 0;

  function createFoe({kind,at,level = 0,yaw = 0,inside = () => true,depth = kinds[kind].depth ?? 0,stroll = 0,patrol = null,passive = false,hunts = kinds[kind].water ? inside : () => true,stand:footing = stand}, i) {
    const spec = kinds[kind];
    const foe = {
      id:kind+'-'+i,kind,spec,name:spec.name,level:spec.level,inside,depth,stand:footing,
      x:0,y:0,z:0,yaw:0,ground:level,px:0,py:0,pz:0,pyaw:0,speed:0,hand:i%2 ? -1 : 1,
      state:'rest',t:0,health:spec.health,clip:'',time:0,fade:0,plays:0,
      plan:null,last:'',pause:0,poise:0,calm:0,wait:0,held:0,gone:false,fled:false,dazed:false,shielded:false,
      sink:depth,rise:0,rushTo:0,hopping:0,hopWay:0,slowed:0,hurtLately:0,eager:false,goal:null,rests:0,leg:patrol ? patrol.reduce((best,[x,z],k) => Math.hypot(x-at[0],z-at[1]) < Math.hypot(patrol[best][0]-at[0],patrol[best][1]-at[1]) ? k : best,0) : 0,way:1,tilt:[0,0],sway:[0,0],
      passive,provoked:false,foot:[0,0,0],capsules:[],radius:.5,struck:new Set(),reach:0,damage:0,heavy:false,flinch:0,carry:0,

      // Starts a clip over `fade` seconds. The one that is running already goes on.
      play(clip, fade = .16, over = false) {
        if (foe.clip === clip && !over) return;
        foe.clip = clip;
        foe.time = 0;
        foe.fade = fade;
        foe.plays++;
      },
      get alive() { return foe.state !== 'dead'; },
      // Can be hit and aimed at.
      get open() { return foe.alive && foe.capsules.length > 0; },
      get fighting() { return !asleep.includes(foe.state); },
      get weak() { return foe.state === 'staggered' ? foe.dazed : foe.state === 'recover' && within(foe.t,foe.plan.weak); },
      get shielding() { return foe.state === 'block' && within(foe.t,foe.plan.shield); },
      // What part of a blow gets through, struck at this point.
      share(point) {
        const ahead = (point[0]-foe.x)*Math.sin(foe.yaw)+(point[2]-foe.z)*Math.cos(foe.yaw) > 0;
        // Only a blow on its `spot` (the snail's back) counts in full.
        let base = 1;
        if (spec.spot) {
          const {at:[l,u,f],radius,other} = spec.spot, s = Math.sin(foe.yaw), c = Math.cos(foe.yaw);
          base = Math.hypot(point[0]-(foe.x+l*c+f*s),point[1]-(foe.y+u),point[2]-(foe.z-l*s+f*c)) < radius ? 1 : other;
        }
        if (foe.weak && (!foe.plan?.front || foe.state === 'staggered' || ahead)) return base*weaken;
        if (foe.shielding && ahead) return foe.plan.lets;
        return base*(ahead && foe.plan?.shell && foe.state === 'warning' && within(foe.t,foe.plan.shell) ? foe.plan.lets : 1);
      },
      get striking() { return foe.state === 'attack' && Boolean(foe.plan.strike) && foe.t >= foe.plan.strike[0] && foe.t <= foe.plan.strike[1]; },
      get over() { return foe.state === 'attack' && within(foe.t,foe.plan.over); },
      // How far its run goes: at the player where he is now, until `lock` settles it.
      get bound() {
        const {fit,lock,rush} = foe.plan;
        return foe.t >= lock ? foe.rushTo : fit ? clamp(away()-fit[2],fit[0],fit[1]) : rush?.[2] ?? 0;
      },
      // Two glints count a blow in, as with the dummy in the yard.
      get glint() { return foe.state === 'warning' && (foe.t === 4 || foe.t === foe.plan.warn-12); },
      // Where that glint is: on the weapon, or no higher than the head before a leap.
      get sign() {
        const [at] = foe.blade(1);
        at[1] = Math.min(at[1],foe.y+spec.height*.65);
        return at;
      },
      landed() {},
      // Its blow has been turned aside.
      parried() {
        if (!foe.plan?.parry) return;
        stagger(flinch.parried,true);
      },
      // Slowed for so many steps.
      hold(count) { foe.slowed = count; },
      // Leans the way the blade goes and a little away from the attacker. Only the picture shows it.
      push(along, away, heavy) {
        const x = along.x+away.x*.45, z = along.z+away.z*.45, far = (heavy ? 1.5 : .8)/(Math.hypot(x,z) || 1);
        foe.sway[0] = x*far;
        foe.sway[1] = z*far;
      },
      hurt(value) {
        if (!foe.alive) return;
        foe.hurtLately = 90;
        foe.provoked = true;
        foe.health = Math.max(0,foe.health-value);
        if (!foe.health) { die(); return; }
        if (!foe.fighting) wake();
        if (spec.flee && !foe.fled && foe.health < spec.health*spec.flee.below && !attacking.includes(foe.state)) { flee(); return; }
        if (foe.calm || attacking.includes(foe.state) || foe.state === 'staggered') return;
        foe.poise += value;
        if (foe.poise >= spec.poise.most) { stagger(spec.poise.steps,false); foe.calm = spec.poise.calm; }
      },
      reset() {
        Object.assign(foe,{x:at[0],z:at[1],yaw,ground:footing(at[0],at[1],level) ?? level,health:spec.health,plan:null,last:'',pause:30,poise:0,calm:0,wait:0,gone:false,fled:false,hopping:0,slowed:0,sink:depth,rise:spec.hover && !foe.passive ? spec.hover : 0,speed:0,eager:false,provoked:false});
        foe.tilt.fill(0);
        foe.sway.fill(0);
        enter('rest');
        foe.play(foe.passive && spec.sun ? spec.sun : spec.rest[0],0,true);
        // Not all of a kind move as one.
        foe.time = random()*3;
        settle();
        was();
      },
      step
    };

    const {settle,blade} = embody(foe,player);
    foe.blade = blade;
    const home = () => Math.hypot(foe.x-at[0],foe.z-at[1]);
    const away = () => Math.hypot(player.x-foe.x,player.z-foe.z);
    const bearing = () => Math.atan2(player.x-foe.x,player.z-foe.z);
    const reachable = () => !player.down && !player.safe && Math.hypot(player.x-at[0],player.z-at[1]) < spec.leash && hunts(player.x,player.z,player.y) && (!foe.passive || foe.provoked);
    function enter(state) {
      foe.state = state;
      foe.t = 0;
      foe.goal = null;
    }
    function wake() {
      enter('notice');
      foe.play(spec.notice.clip,.2,true);
      if (!spec.pack) return;
      for (const other of crowd) if (other !== foe && other.kind === kind && !other.fighting && other.alive && Math.hypot(other.x-foe.x,other.z-foe.z) < spec.pack) other.join();
    }
    foe.join = () => { enter('notice'); foe.t = -Math.round(random()*30); foe.play(spec.notice.clip,.2,true); };
    function stagger(count, dazed) {
      enter('staggered');
      Object.assign(foe,{plan:null,dazed,wait:count,poise:0,hopping:0,rise:spec.hover ? foe.rise : 0,speed:0,eager:false});
      if (spec.water) foe.sink = Math.min(foe.sink,.1);
      foe.play(spec.hit[0],.06,true);
    }
    function die() {
      const keep = foe.rise;
      enter('dead');
      Object.assign(foe,{plan:null,hopping:0,speed:0,rise:keep,eager:false});
      foe.play(spec.death[0],.1,true);
      down(foe);
    }
    function flee() {
      enter('flee');
      foe.plan = null;
      foe.fled = true;
      foe.play(spec.flee.clip,.1,true);
    }

    // Only so many attack at a time, and of a pack only one.
    function turnFree() {
      let busy = 0;
      for (const other of crowd) {
        if (other === foe) continue;
        if (attacking.includes(other.state)) busy++;
        if (spec.pack && other.kind === kind && (other.eager || attacking.includes(other.state))) return false;
      }
      return busy < limits.attacking;
    }
    function allowed(attack) {
      if (attack.shield) return foe.hurtLately > 0 && !foe.shielded;
      if (foe.fled && attack.strike && away() > 2.2) return false;
      // Not the same one twice running, unless it may, or there is nothing else left to do from afar.
      if (attack.id === foe.last) return Boolean(attack.again || foe.fled);
      return !attack.after || foe.last === attack.after;
    }
    // One that fits the distance, or the one that needs the fewest steps.
    function choose(far) {
      let best = null, least = Infinity;
      for (const attack of spec.attacks) {
        if (!allowed(attack)) continue;
        const [low,high] = attack.range, off = far < low ? low-far : Math.max(0,far-high), score = off*2+random();
        if (score < least) { least = score; best = attack; }
      }
      return best;
    }
    const aimed = attack => bearing()-Math.asin(clamp(attack.side/Math.max(.3,away()),-.9,.9));
    function begin(attack) {
      foe.plan = attack;
      foe.struck.clear();
      Object.assign(foe,{reach:attack.thick ?? 0,damage:Math.round((attack.damage ?? 0)*harm),heavy:Boolean(attack.heavy),carry:attack.carry ?? 0,flinch:attack.heavy ? flinch.heavy : flinch.light,speed:0,eager:false,wait:0});
      foe.shielded = Boolean(attack.shield);
      if (!attack.shield) foe.last = attack.id;
      enter(attack.shield ? 'block' : 'warning');
      foe.play(attack.clips[0][1],.14,true);
    }

    function approach() {
      const far = away(), angle = bearing();
      if (foe.hopping) { steps.hop(foe,angle,1); return; }
      if (foe.pause) foe.pause--;
      const ready = !foe.pause && turnFree();
      if (!ready) { foe.plan = null; foe.eager = false; }
      else if (!foe.plan || ++foe.wait > 240) { foe.plan = choose(far); foe.wait = 0; }
      const {plan} = foe;
      foe.eager = Boolean(plan && spec.pack);
      if (plan) {
        // Whoever is not let go to its distance strikes from where it is.
        const [least,high] = plan.range, low = foe.wait > 60 ? 0 : least;
        if (far >= low && far <= high && Math.abs(near(aimed(plan),foe.yaw)) < .3) { begin(plan); return; }
        if (far >= low && far <= high) { steps.face(foe,aimed(plan)); return; }
      }
      const [low,high] = plan ? plan.range : spec.hold;
      ways[spec.way](far,angle,low+.1,high-.1,plan);
    }
    // Each kind's way of keeping its distance. `plan` is the attack it is on its way to, or null while it waits.
    const ways = {
      walk(far, angle, low, high) {
        if (far > high) steps.walk(foe,angle,far > high+1.2 ? spec.speed : spec.pace ?? spec.speed);
        else if (far < low) steps.back(foe,angle,(spec.gaits[0][1])*1.4);
        else steps.face(foe,angle);
      },
      // It turns round and swims off rather than going backwards.
      swim(far, angle, low, high) {
        if (far < low) steps.walk(foe,angle+Math.PI,spec.speed);
        else ways.walk(far,angle,low,high);
      },
      side(far, angle, low, high, plan) {
        // Just hit and not yet on an attack: it steps smartly aside, out of the next blow.
        if (foe.hurtLately > 0 && !plan && far <= high) { steps.sidle(foe,angle+foe.hand*Math.PI/2,spec.gaits[0][1]*1.8,angle); return; }
        if (far > high) steps.sidle(foe,angle,spec.speed);
        else if (plan) steps.face(foe,angle);
        // Waiting, it goes to and fro in front of the player.
        else steps.sidle(foe,angle+foe.hand*Math.PI/2,spec.gaits[0][1]*.9,angle);
      },
      circle(far, angle, low, high, plan) {
        if (plan) { ways.walk(far,angle,low,high); return; }
        if (far > high+1.5) { steps.walk(foe,angle,spec.speed); return; }
        // Round the player for a while, then it stops and shows its teeth.
        if (--foe.held < -80) foe.held = 70+Math.round(random()*120);
        if (foe.held === 0) foe.hand = flankHand(random() < .4 ? -foe.hand : foe.hand,crowd.slice(0,crowd.indexOf(foe)).filter(o => o.kind === kind && o.fighting && o.alive));
        if (foe.held < 0) { foe.speed = 0; if (steps.turn(foe,angle) > 1) { foe.play('walk',.18); foe.time += 1/60; } else { foe.play(spec.threat,.25); foe.time += 1/60; } return; }
        const off = clamp((far-(low+high)/2)*.8,-.7,1.3), x = foe.x, z = foe.z;
        steps.walk(foe,angle+foe.hand*(Math.PI/2-off),spec.pace);
        if (foe.x === x && foe.z === z && Math.abs(foe.speed) < .01 && foe.held%20 === 0) foe.hand = -foe.hand;
      },
      hop(far, angle, low, high, plan) {
        if (far > high) steps.hop(foe,angle,far-(low+high)/2);
        else if (far < low && !plan) steps.hop(foe,angle+Math.PI,.8);
        else steps.face(foe,angle);
      }
    };

    // An attack from its first sign to its last.
    function act() {
      const {plan} = foe, {t} = foe, float = spec.hover ?? 0, strikes = plan.strike ? plan.strike[1] : plan.shot?.at ?? 0;
      if (plan.shield) foe.state = 'block';
      else foe.state = t < plan.warn ? 'warning' : t <= strikes ? 'attack' : 'recover';
      if (t < plan.lock) steps.turn(foe,aimed(plan));
      if (t === plan.lock) {
        const [low,high,less] = plan.fit ?? [];
        foe.rushTo = plan.fit ? clamp(away()-less,low,high) : plan.rush?.[2] ?? 0;
      }
      const next = plan.clips.find(([from]) => from === t);
      if (next && t) foe.play(next[1],0,true);
      else foe.time += 1/60;
      if (within(t,plan.rush)) {
        const [from,to] = plan.rush;
        steps.shift(foe,foe.yaw,foe.rushTo/(to-from));
        const u = (t-from)/(to-from);
        foe.rise = plan.low !== undefined ? float*(1-(1-plan.low)*u) : float+(plan.rise ? 4*plan.rise*u*(1-u) : 0);
      } else foe.rise = plan.low !== undefined && plan.rush && t >= plan.rush[1] ? float*plan.low : float;
      if (depth && plan.out) {
        const goal = t < plan.out[0] || t > plan.out[1]-12 ? depth : .06;
        foe.sink += clamp(goal-foe.sink,-.012,.02);
      }
      if (plan.shot?.at === t) {
        const [l,u,f] = plan.shot.from, s = Math.sin(foe.yaw), c = Math.cos(foe.yaw);
        shots.send(foe,plan.shot,Math.round((plan.damage ?? 0)*harm),foe.x+l*c+f*s,foe.y+u,foe.z-l*s+f*c,player);
        emit('throw',foe,foe.x,foe.y,foe.z);
      }
      if (plan.strike && t === plan.strike[0]) emit('strike',foe,foe.x,foe.y,foe.z);
      if (plan.splash?.includes(t)) emit('splash',foe,foe.x,foe.ground,foe.z);
      if (within(t,plan.bubbles) && t%6 === 0) emit('bubble',foe,foe.x,foe.y,foe.z);
      if (t < plan.end) return;
      foe.pause = between(plan.pause);
      foe.plan = null;
      enter('approach');
    }

    function head([x,z], speed) {
      const angle = Math.atan2(x-foe.x,z-foe.z);
      if (spec.way === 'hop') steps.hop(foe,angle,Math.hypot(x-foe.x,z-foe.z));
      else if (spec.way === 'side') steps.sidle(foe,angle,speed);
      else steps.walk(foe,angle,speed);
    }
    // A short walk around its place, then a rest.
    function setOut() {
      if (patrol) { follow(); return; }
      const a = random()*Math.PI*2, r = stroll*Math.sqrt(random()), x = at[0]+r*Math.sin(a), z = at[1]+r*Math.cos(a);
      enter('rest');
      foe.rests = 240+Math.round(random()*600);
      if (inside(x,z) && footing(x,z,foe.ground) !== null) foe.goal = [x,z];
    }
    // A patrol goes along fixed waypoints and back. A waypoint is left only once it is reached, so a leg cut short is walked again.
    function follow() {
      enter('rest');
      foe.rests = 120+Math.round(random()*240);
      let [x,z] = patrol[foe.leg];
      if (Math.hypot(x-foe.x,z-foe.z) < .8) {
        if (foe.leg+foe.way < 0 || foe.leg+foe.way >= patrol.length) foe.way = -foe.way;
        foe.leg += foe.way;
        [x,z] = patrol[foe.leg];
      }
      if (inside(x,z) && footing(x,z,foe.ground) !== null) foe.goal = [x,z];
    }
    function wander() {
      const [x,z] = foe.goal;
      if (foe.hopping || Math.hypot(x-foe.x,z-foe.z) > .4 && foe.t < 480) { head(foe.goal,Math.min(spec.pace ?? spec.speed,1.2)); return; }
      enter('rest');
      foe.speed = 0;
      foe.play(spec.rest[0],.3);
    }

    const acts = {
      rest() {
        if (reachable() && away() < spec.sense) { wake(); return; }
        if (foe.goal) { wander(); return; }
        foe.time += 1/60;
        if (!stroll && Math.abs(near(yaw,foe.yaw)) > .02 && !spec.hop) steps.turn(foe,yaw,1);
        if (foe.t > 300 && spec.rest.length > 1 && foe.t%240 === 0) foe.play(spec.rest[random() < .6 ? 0 : 1],.3);
        if (stroll && foe.t > foe.rests) setOut();
      },
      notice() {
        foe.time += 1/60;
        if (foe.t > 0) steps.turn(foe,bearing(),spec.turn*.6);
        if (foe.t >= spec.notice.steps) enter('approach');
      },
      approach, warning:act, attack:act, recover:act, block:act,
      staggered() {
        // The clip takes as long as it is dazed.
        foe.time = Math.min(1,foe.t/foe.wait)*spec.hit[1]/60;
        if (spec.hover) foe.rise = Math.max(0,foe.rise-.05);
        if (foe.t < foe.wait) return;
        foe.dazed = false;
        foe.pause = Math.max(foe.pause,20);
        enter('approach');
      },
      flee() {
        const {turn,far,most} = spec.flee;
        if (foe.t < turn) { foe.time += 1/60; return; }
        // The clip has turned the body round on its joint. From here the creature itself is turned.
        if (foe.t === turn) { foe.yaw = near(foe.yaw+Math.PI,0); foe.play(spec.gaits.at(-1)[0],0,true); foe.speed = spec.speed; }
        steps.walk(foe,bearing()+Math.PI,spec.speed);
        if (away() < far && foe.t < turn+most && (foe.t < turn+20 || foe.speed > .5)) return;
        // The rare fish does not come back: it is gone for the day (ecology.js).
        if (spec.flee.vanish) { Object.assign(foe,{gone:true,plan:null,speed:0}); enter('dead'); foe.t = spec.death[1]+16; return; }
        foe.pause = 0;
        enter('approach');
      },
      return() {
        const far = home();
        if (foe.hopping || far > .5) {
          head(at,far > 2 ? spec.speed : spec.pace ?? spec.speed);
          if (foe.t < 900) return;
          foe.x = at[0];
          foe.z = at[1];
        }
        foe.health = spec.health;
        Object.assign(foe,{poise:0,fled:false,last:'',speed:0});
        enter('rest');
        foe.play(spec.rest[0],.3);
      },
      dead() {
        foe.time += 1/60;
        foe.rise = Math.max(0,foe.rise-.05);
        if (foe.t === spec.death[1]+15) { foe.gone = true; emit('burst',foe,foe.x,foe.ground,foe.z); }
        if (foe.gone && !spec.once && !foe.rewardPending && (foe.rewardLife || foe.t > again.after)
          && Math.hypot(player.x-at[0],player.z-at[1]) > again.away) {
          const next = life?.(kind, at);
          if (next?.wait) return;
          foe.rewardLife = next;
          foe.reset();
        }
      }
    };
    // Where it was one step ago, for the picture and the way of its weapon.
    function was() { foe.px = foe.x; foe.py = foe.y; foe.pz = foe.z; foe.pyaw = foe.yaw; }
    function step() {
      was();
      for (let k = 0; k < 2; k++) { foe.sway[k] += (-foe.tilt[k]*196-foe.sway[k]*8)/60; foe.tilt[k] = clamp(foe.tilt[k]+foe.sway[k]/60,-.12,.12); }
      if (foe.slowed && --foe.slowed%2) return;
      if (foe.calm) foe.calm--;
      if (foe.hurtLately) foe.hurtLately--;
      if (foe.poise && clock%30 === 0) foe.poise = Math.max(0,foe.poise-60);
      foe.t++;
      // The water lets go at once, the others finish what they have begun.
      if (foe.fighting && foe.state !== 'staggered' && !reachable() && !foe.hopping && (spec.water ? foe.state !== 'attack' && foe.state !== 'recover' : !foe.plan || foe.state === 'approach')) {
        foe.plan = null;
        foe.eager = false;
        foe.rise = 0;
        enter('return');
      }
      acts[foe.state]();
      // A flier is up in the air whenever no attack or blow holds it down; one that is sunning stays on the ground until it is struck.
      if (spec.hover && foe.alive && ['rest','notice','approach','return','flee'].includes(foe.state)) foe.rise += clamp((foe.passive && !foe.provoked ? 0 : spec.hover)-foe.rise,-.04,.04);
      if (foe.alive) steps.part(foe);
      settle();
    }
    crowd.push(foe);
    return foe;
  }

  function resetLife(foe, i) {
    foe.reset();
    foe.rewardLife = life?.(foe.kind, places[i].at);
    if (foe.rewardPending || foe.rewardLife?.wait) Object.assign(foe, { state: 'dead', t: again.after + 1, health: 0, gone: true });
  }
  places.slice(0,limits.alive).forEach(createFoe);
  crowd.forEach(resetLife);
  return {
    all:crowd, shots:shots.all, player,
    // Any of them after the player, and no more than 20 m away.
    // Also a live one that has not noticed the player yet, once within 8 m, so the sword is out before the first blow.
    get engaged() { return crowd.some(foe => foe.alive && Math.hypot(foe.x-player.x,foe.z-player.z) < (foe.fighting ? limits.near : 8)); },
    get left() { return crowd.some(foe => foe.alive); },
    // One step of 1/60 s. The player's place is written into `player` before.
    step() {
      clock++;
      player.safe = refuge(player.x,player.z,player.y);
      for (const foe of crowd) foe.step();
      shots.step(emit);
    },
    // How far the player has to move to be out of them: written into `out`, true when he has to.
    pushed(out) {
      for (const foe of crowd) {
        if (!foe.alive || !foe.capsules.length || foe.over) continue;
        const gap = steps.toPlayer(foe,foe.x,foe.z);
        if (gap >= -.01) continue;
        const dx = player.x-foe.x, dz = player.z-foe.z, far = Math.hypot(dx,dz) || 1, by = Math.min(-gap,.06)/far;
        out[0] = dx*by;
        out[1] = dz*by;
        return true;
      }
      return false;
    },
    reset() { crowd.forEach(resetLife); shots.clear(); }
  };
}
