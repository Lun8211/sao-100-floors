// The fight in the training yard: walking, dodging, the loop of four attacks, the skills and what a hit sets off.
// main.js knows only this module. skillsOf(hero) gives the rules of that hero's skills, see system-modules.md.
import { feel, hitStop } from './feel.js';
import * as T from 'three';
import { chase, dummies, heroes, reach, shielded, skillRules, yard } from './combat-data.js';
import { begin, bladeAt, lengthOf, limbAt, place, poseAt, refoot } from './moves.js';
import { createStrike, standing, standingSide, stepOf, turnsOf } from './strike.js';
import { createStrikeFx, looks } from './strike-fx.js';
import { createSkillFx } from './skill-fx.js';
import { createStrikeSound } from './strike-sound.js';
import { createStrikeDebug } from './strike-debug.js';
import { createCombo } from './combo.js';
import { createCinema, createShown } from './burst-cinema.js';
import { chiefs, createMeetings, entrances, short } from './entrance.js';
import { createDummies } from './dummies.js';
import { createGait, gaits } from './gait.js';
import { foldSword, rollPose, rollWay } from '../../shared/roll/roll.js';
import { createMover, dodge, dodgeStep, near, wish } from './mover.js';
import { sweep } from './hit.js';
import { footing, slide } from './walk.js';
import { createRollDust } from '../../shared/roll/roll-dust.js';
import { createPoser } from './poses.js';
import { loadWeapons } from './weapons.js';

const buffer = 9, reading = 120, floating = 48; // steps a dodge waits, a notice stays and a number floats
const {lerp,clamp} = T.MathUtils;
const kneeling = 90; // steps on the knee before the way back to the stone
// Stands far ahead when there is nothing left to aim at.
const nobody = {foot:[0,0,1e4],radius:.4,tilt:[0,0]}, out = [0,0];
const kneel = {hips:[-.05,-.42],lean:14,twist:-8,hand:[.42,.15,.8],blade:[.35,0,-.78]};
// The feet on the way to one knee: the right one back on its toes, the left one ahead.
const knelt = ({right,left}, k) => {
  const to = (foot, goal) => foot.map((v,i) => goal[i] === undefined ? v : v+(goal[i]-v)*k);
  return {right:to(right,[-.5,.1,,48]),left:to(left,[.24,0,,0])};
};
const shownFor = 75, resting = 45; // steps the name of a skill stays, and between two rounds of a demonstration
// A value of a move, or the one for hit i when it has a list.
const each = (value, i) => Array.isArray(value) ? value[i] : value;

export async function createFight({quality = () => 'laptop', player, hero, scene, pieces, field, ground, line, skillsOf, debug, foes, vitals, struck = () => {}, rolled:touch = () => {}, underfoot = () => 'stone', status = null, kit = null, edge = {attack:() => 1, guard:() => 1}, wear = () => {}, fallen, learn = {cast() {}, parried() {}}}) {
  const arms = await loadWeapons(heroes), dummiesHere = createDummies(pieces,field), targets = [...dummiesHere,...foes.targets];
  const calm = matchMedia('(prefers-reduced-motion:reduce)'), fx = createStrikeFx(scene,{calm:calm.matches}), skillFx = createSkillFx(scene,{calm:calm.matches,quality});
  const dust = createRollDust(T,scene,{calm:calm.matches}), stands = footing(ground);
  const sound = createStrikeSound(line), cinema = createCinema({calm:calm.matches}), shown = createShown(), combo = createCombo(), meetings = createMeetings(), tracing = debug ? createStrikeDebug(scene,targets) : null;
  const posers = new Map(), strikes = new Map(), rules = new Map(), kick = new T.Vector3(), mover = createMover(), screen = new T.Vector3();
  let spec, poser, gear, gait, drawing, clock = 0, drawn = 0, shares = {torso:0,arms:0,body:0};
  let strike, stop = 0, hits = 0, swings = 0, carried = null, seen = 0, numbers = [];
  let combat = false, mode = 'walk', held = false, asked = -buffer, dash = null, rested = 0, told = -reading, message = '';
  let pending = null, brisk = false; // a burst whose cut-in is over, cast at the next chance; whether the last one had none
  let down = 0, spared = 0; // steps on the knee, and steps in which nothing hurts
  let aim = targets[0] ?? nobody, skills, flinch = 0, shove = null, title = null, focus = 0, blow = null, tags = 0, since = Infinity, show = null, owed = 0, twin = 0, trails = [false,false], tumbling = false, narrow = 0, grade = 0;

  function equip() {
    const {id} = hero.party().find(h => h.active);
    arms[id].wield(kit?.worn?.(id).weapon?.code ?? null);
    if (spec?.id === id) return;
    spec = heroes[id];
    gait = createGait(gaits[id]);
    gait.reset({...body(),mode:combat ? 'combat' : 'walk'});
    if (!posers.has(id)) posers.set(id,createPoser(hero.models()[id],spec,gaits[id]));
    posers.get(id).prepare();
    if (!strikes.has(id)) {
      strikes.set(id,createStrike(spec));
      rules.set(id,skillsOf(id));
    }
    strike?.reset();
    strike = strikes.get(id);
    // Whoever leaves in the middle of a roll or a turn stands upright when he comes back.
    if (tumbling) poser?.stand();
    poser = posers.get(id);
    skills?.lower();
    skills = rules.get(id);
    title = null;
    gear = arms[id];
    drawing = begin(spec.draw,{...spec.ready,twist:0,lean:0,hand:[.1,.27,.92],blade:[.2,.1,-1]});
    if (!poser.rig.sheath.short) poser.sheath.add(gear.scabbard);
    if (gear.twin) poser.offGrip.add(gear.twin);
    twin = 0;
    // Changing hero ends the attack. The sword stays out when it was out.
    stop = 0;
    carried = null;
    cinema.clear();
    pending = null;
    carry();
    if (down) strike.follow([{at:26,...kneel}],spec.ready,true);
  }
  // Moves the sword between hand and scabbard.
  function carry() {
    const inHand = drawn > spec.draw.take;
    if (carried === inHand) return;
    carried = inHand;
    (inHand ? poser.grip : poser.sheath).add(gear.sword);
    gear.sword.position.set(0,inHand ? 0 : gear.sheathed,0);
    gear.sword.rotation.set(0,0,inHand ? 0 : Math.PI);
    gear.hide(!inHand && Boolean(poser.rig.sheath.short));
  }
  // Leaving takes a metre more than entering, so pacing along the border does not draw and sheathe in turn.
  function inRange() {
    const [x,y] = yard.center, dx = Math.abs(player.position.x-x)-yard.size[0]/2, dy = Math.abs(-player.position.z-y)-yard.size[1]/2;
    return Math.hypot(Math.max(0,dx),Math.max(0,dy)) < yard.near+(combat ? yard.leave : 0);
  }
  const ready = () => drawn >= lengthOf(spec.draw);
  const gap = ({foot}) => Math.hypot(player.position.x-foot[0],player.position.z-foot[2]);
  const bearing = ({foot} = aim) => Math.atan2(foot[2]-player.position.z,player.position.x-foot[0]);
  // The nearest target, changed only for one that is clearly nearer.
  function look() {
    const best = targets.reduce((a,b) => gap(b) < gap(a) ? b : a,targets[0] ?? nobody);
    if (!targets.includes(aim) || gap(best) < gap(aim)-.4) aim = best;
  }
  function tell(text) { message = text; told = clock; }
  const peace = '這裡不能戰鬥，遇到怪物或在訓練場木人前才能出招';
  const body = () => ({x:player.position.x,y:player.position.y,z:player.position.z,yaw:player.rotation.y});

  // The pose on the screen without the part that comes from the gait, and back.
  const lift = ({hips,lean}) => [hips[0]-spec.ready.hips[0],hips[2],hips[1]-spec.ready.hips[1],lean-spec.ready.lean];
  function shifted(pose, [f,r,u,bow], k) {
    return {...pose,hand:pose.hand.map((v,i) => v+[f,r,u][i]*k),hips:[pose.hips[0]+f*k,pose.hips[1]+u*k],lean:pose.lean+bow*k};
  }
  const ridden = pose => shifted(pose,lift(gait.pose()),1), own = pose => shifted(pose,lift(gait.pose()),-1);
  function idle() {
    const {rest} = strike;
    if (!rest) return ridden(spec.ready);
    const pose = poseAt(rest.move,rest.t), past = rest.t-lengthOf(rest.move);
    if (rest.raw?.wheel && past > 0) {
      // The sword turns in front of the body, about the way it faces.
      const [f,r,u] = pose.blade, a = past*rest.raw.wheel*Math.PI/180;
      pose.blade = [f,r*Math.cos(a)+u*Math.sin(a),u*Math.cos(a)-r*Math.sin(a)];
    }
    return ridden(pose);
  }

  // The light follows the whole blade. Hits keep to bladeLength.
  const drawnLength = () => spec.drawnLength ?? spec.bladeLength;
  const worldLimb = (t,by,hero = spec) => limbAt(hero,strike.play.move,t,by).map(p => place(player.position.toArray(),player.rotation.y,p));
  const lit = () => strike.play?.raw.light ?? spec.id;
  // Which steps a hand leaves light behind: the whole swing of a plain move, or a little more than its own hits.
  function draws(raw, hand, step) {
    const {windup,active,thrust,by,hits:windows} = raw;
    if (!by && !Array.isArray(thrust)) return !hand && !thrust && step >= windup-1 && step < windup+active+1;
    return windows.some(([start,end],i) => ({left:[1],both:[0,1],body:[],fist:[]}[each(by,i)] ?? [0]).includes(hand) && !each(thrust,i) && step >= start-2 && step < end+1);
  }
  // The body has already taken this step, so the way of the sword is read back along it.
  function swing(step) {
    const {play} = strike, {windup} = play.move, {raw} = play, {thrust,heavy,hits:windows,mark,by,area} = raw, [bx,bz] = play.moved, light = lit();
    const seen = {...spec,bladeLength:drawnLength()}, limb = (who,hero) => k => worldLimb(step+k,who,hero).map(([x,y,z]) => [x-bx*(1-k),y,z-bz*(1-k)]);
    if (step === windup && windows[0][0]-windup < 4) sound.swing(spec.id,each(heavy,0),each(thrust,0));
    for (const hand of [0,1]) {
      if (draws(raw,hand,step)) {
        const kicks = !hand && windows.some(([start,end],i) => each(by,i) === 'kick' && step >= start-2 && step < end+1);
        fx.trail(...limb(hand ? 'left' : kicks ? 'kick' : 'right',seen)(1),light,hand);
        trails[hand] = true;
      } else endTrail(hand);
    }
    // Skills with a signature light (skill-fx.js, Yuuki's through yuuki-fx.js in the same mesh) draw their figures there instead.
    const signed = skillFx.has(raw.id);
    if (signed) skillFx.step(raw,step,() => {
      const [hilt,tip] = limb(each(by,0))(1), last = windows.length-1;
      Object.assign(where,{yaw:player.rotation.y,dash:raw.dash ?? 0,end:windows[last][1],lastImpact:Math.floor((windows[last][0]+windows[last][1])/2)});
      where.hilt.fromArray(hilt);
      where.tip.fromArray(tip);
      where.at.copy(player.position);
      where.target.fromArray(figureAt(tip));
      return where;
    });
    if (raw.wake && step >= windup && step < windows[0][0] && step%3 === 0) fx.ring([player.position.x,player.position.y+1.05,player.position.z],player.rotation.y,light);
    windows.forEach(([start,end],i) => {
      if (step < start || step >= end) return;
      const blade = limb(each(by,i)), wide = each(area,i);
      if (step === Math.floor((start+end)/2)) {
        if (each(thrust,i)) fx.thrust(...blade(1),light,each(heavy,i),raw.beam);
        if (raw.linger) fx.star(blade(1)[1],(windows.at(-1)[1]-step)/60+raw.linger,light);
        // A skill with a signature light of its own draws its figure there instead.
        if (raw.line && !signed) fx.line(figureAt(blade(1)[1]),each(raw.line,i),light);
        if (mark && !signed) fx.figure(mark,figureAt(blade(1)[1],mark),i,windows.length,light);
      }
      if ((i || start-windup > 3) && step === start) sound.swing(spec.id,each(heavy,i),each(thrust,i));
      tracing?.add(blade(1),reach.player);
      if (wide) {
        if (step > start) return;
        const [x,,z] = blade(1)[1];
        fx.wave(raw.slow ? 'saw' : 'shock',[x,player.position.y+.05,z],wide,light);
        if (!show) for (const target of targets) if (gap(target) < wide+target.radius) {
          land({point:[target.foot[0],target.foot[1]+.9,target.foot[2]],target:target.id},blade,raw,i);
          if (raw.slow) target.hold(raw.slow);
        }
      } else if (!show) for (const hit of sweep(blade,targets,play.struck[i],reach.player)) land(hit,blade,raw,i);
    });
    // A swing that met nothing in a fight: once, at the point of the sword when its last window closes.
    const last = windows.length-1;
    if (!show && combat && !play.landed && !play.missed && step === windows[last][1]-1) {
      play.missed = true;
      const [x,y,z] = limb(each(by,last))(1)[1];
      numbers.push({id:++tags,point:new T.Vector3(x,y+.2,z),value:'MISS',heavy:false,miss:true,age:0});
      sound.whiff(spec.id);
    }
  }
  const where = {hilt:new T.Vector3(),tip:new T.Vector3(),at:new T.Vector3(),target:new T.Vector3(),yaw:0,dash:0,end:0,lastImpact:0};
  // A star opens at the point of the sword, the square stands around the target.
  function figureAt(tip, mark) {
    if (mark === 'star') return tip;
    const {x,y,z} = player.position, far = Math.min(1.5,gap(aim)), a = player.rotation.y;
    return [x-Math.cos(a)*far,y+1.15,z+Math.sin(a)*far];
  }
  function endTrail(hand) {
    if (trails[hand]) fx.cut(hand);
    trails[hand] = false;
  }
  function land({point,target:id}, blade, move, i) {
    const target = targets.find(t => t.id === id), {foot} = target, damage = move.damage[i], heavy = each(move.heavy,i), share = target.share?.(point) ?? (target.drill?.weak ? dummies.drill.weak : 1);
    hits++;
    since = 0;
    if (strike.play) strike.play.landed = true;
    const lastBlow = i === move.hits.length-1, bursting = move.slot === 'burst' && !show;
    const crit = share > 1, strong = Boolean(heavy), base = hitStop({base:each(move.stop,i),heavy:strong,crit,last:lastBlow,skill:Boolean(move.name)});
    stop = bursting ? cinema.stop(base) : base;
    feel.landed({heavy:strong,crit,last:lastBlow && Boolean(move.name),burst:bursting && lastBlow});
    if (bursting) { cinema.hit(lastBlow); if (lastBlow) sound.boom(); }
    // Proficiency and trials count the hits of a skill by kind of target: foes (not Yue's duel) and the wooden dummies.
    if (strike.play && !show) {
      const got = strike.play.hit ??= {foes:new Set(),dummies:new Set()};
      if (foes.targets.includes(target)) {
        if (target.kind !== 'rival') { if (!got.foes.size) worn(kit?.hitWeapon(spec.id)); got.foes.add(i); }
      } else got.dummies.add(i);
    }
    const value = Math.round(damage*combo.hit()*share*(kit?.attack(spec.id) ?? 1)*edge.attack(spec.id)), {rate,hit} = skillRules.energy;
    if (!move.fixed) skills.gain(move.name ? hit : damage*rate);
    const along = new T.Vector3(...blade(1)[1]).sub(new T.Vector3(...blade(0)[1])).normalize();
    const out = new T.Vector3(player.position.x-foot[0],0,player.position.z-foot[2]).normalize();
    const middle = new T.Vector3(foot[0],point[1],foot[2]), spot = new T.Vector3(...point).sub(middle).setY(0);
    if (spot.lengthSq() < 1e-4 || spot.dot(out) < 0) spot.copy(out);
    const outward = spot.normalize(), mark = middle.addScaledVector(outward,target.radius+.05);
    fx.sparks(mark,outward,along,heavy);
    fx.slash(mark,along,outward,lit(),heavy);
    // By what the blade meets: a foe's kind, or wood for the training dummies.
    sound.hit(heavy,foes.targets.includes(target) ? target.kind : null,crit);
    target.push(along,out.clone().negate(),heavy);
    target.hit?.(point, share/3);
    target.hurt?.(value);
    numbers.push({id:++tags,point:mark.clone().setY(mark.y+.35),value,heavy:Boolean(heavy) || share > 1,age:0});
    if (!calm.matches) kick.copy(along).setY(along.y*.5).multiplyScalar((heavy ? .07 : .022)*(bursting ? lastBlow ? 3 : 1.8 : 1));
  }
  // The gait goes on with the feet as they stand.
  function endAttack(dropped) {
    const {play} = strike, pose = poseAt(play.move,play.t);
    if (play.confirmed) gait.adopt(body(),{...pose,...play.feet});
    endTrail(0);
    endTrail(1);
    if (dropped) strike.leave(own(pose));
    else strike.finish(own(pose));
  }
  function confirm(stick) {
    const {play} = strike, far = show ? Infinity : gap(aim), step = stepOf(play.raw), {dash:leap} = play.raw;
    if (leap) {
      const [x,z] = wish(stick), way = x || z ? Math.atan2(z,-x) : bearing();
      play.close = far <= leap+chase.gap && Math.abs(near(bearing(),way)) < skillRules.aim*Math.PI/180;
      play.face = play.close ? bearing() : show ? player.rotation.y : way;
    } else {
      play.close = far <= chase.turn;
      play.face = play.close ? bearing() : player.rotation.y;
      play.stride = play.close ? Math.min(chase.most,Math.max(step,far-chase.gap))/step : 1;
    }
    play.turn = 0;
    stand(gait.pose());
    mover.stop();
    plant();
    tracing?.clear();
    swings++;
  }
  // Which foot stays on its spot from here on, and where that is.
  function stand(stance) {
    const {play} = strike, p = player.position, side = standingSide(play), {[side]:at} = stance, width = (side === 'right' ? 1 : -1)*gaits[spec.id].leg.rest;
    const [x,,z] = place(p.toArray(),player.rotation.y,[at[0],at[2]+width,0]);
    // Turning far, the foot turns along with the body.
    play.stand = {side,width,x,z,from:at[0]+poseAt(play.move,play.t).step,fixed:Math.abs(near(play.face,player.rotation.y)) < 1.2};
  }
  function plant() {
    const {play} = strike, {right,left} = poseAt(play.move,play.t), {side,width,x,z,from,fixed} = play.stand;
    if (play.raw.dash || play.raw.loose || turnsOf(play.raw)[play.turn][2]) { play.feet = {right,left}; return; }
    const gone = poseAt(play.move,play.t).step, feet = {right,left}, [,u,r,...how] = feet[side], {position:p} = player, y = player.rotation.y;
    const dx = x-p.x, dz = z-p.z, f = fixed ? -dx*Math.cos(y)+dz*Math.sin(y) : from-gone;
    const [forward,up] = standing(play,[f,u],from-gone);
    feet[side] = [forward,up,fixed ? -dx*Math.sin(y)-dz*Math.cos(y)-width : r,...how];
    play.feet = feet;
  }
  function attack(dt) {
    const {play} = strike, before = strike.advance(), {windup} = play.move;
    if (before < windup) player.rotation.y += near(play.face,player.rotation.y)/Math.max(1,windup-before);
    const {dash:leap} = play.raw, gain = (poseAt(play.move,play.t).step-poseAt(play.move,before).step)*(leap || play.turn ? 1 : play.stride);
    const p = player.position, {x,z} = p, room = gap(aim)-(leap ? chase.gap : aim.radius+spec.radius+.25);
    const go = show ? 0 : play.close ? Math.min(gain,Math.max(0,room)) : gain;
    if (leap) rush(go);
    else if (go) slide(p,-Math.cos(player.rotation.y)*go,Math.sin(player.rotation.y)*go,ground);
    if (play.move.tracks.round && play.close && !show) circle((poseAt(play.move,play.t).round-poseAt(play.move,before).round)*Math.PI/180);
    play.moved = [p.x-x,p.z-z];
    const turn = turnsOf(play.raw).findLastIndex(([at]) => at <= play.t);
    if (turn !== play.turn) {
      play.turn = turn;
      play.move = refoot(play.move,play.t,play.feet,gait.stance());
      stand(play.feet);
    }
    plant();
    swing(before);
    if (play.over) {
      if (play.raw.name && !show) learn.cast({hero:spec.id,skill:play.raw.id,foes:play.hit?.foes.size ?? 0,dummies:play.hit?.dummies.size ?? 0});
      endAttack(false);
    }
  }
  // Around the target, still facing it.
  function circle(by) {
    const p = player.position, [tx,,tz] = aim.foot, dx = p.x-tx, dz = p.z-tz, c = Math.cos(by), s = Math.sin(by);
    slide(p,dx*c+dz*s-dx,dz*c-dx*s-dz,ground);
    player.rotation.y = bearing();
  }
  // A leap goes in short pieces, so nothing thin is jumped over, and ends where it can go no farther.
  function rush(far) {
    const {play} = strike, p = player.position, n = Math.ceil(far/.15), dx = -Math.cos(player.rotation.y)*far/n, dz = Math.sin(player.rotation.y)*far/n;
    for (let i = 0; i < n && !play.halted; i++) {
      const {x,y,z} = p;
      slide(p,dx,dz,ground);
      if (Math.hypot(p.x-x-dx,p.z-z-dz) < 1e-6) continue;
      p.set(x,y,z);
      play.halted = true;
    }
  }
  function cast(raw, stick) {
    if (strike.play) endAttack(true);
    strike.cast(raw,idle(),gait.pose(),gait.stance());
    if (raw.name && raw.windup >= 12) sound.charge(spec.id);
    title = {name:raw.name,age:0};
    confirm(stick);
  }
  function note(value, point) {
    numbers.push({id:++tags,point:new T.Vector3(point[0],point[1]+.5,point[2]),value,heavy:false,age:0});
  }
  function push([x,,z], far, steps) {
    const away = new T.Vector2(player.position.x-x,player.position.z-z).setLength(far/steps);
    shove = {x:away.x,z:away.y,left:steps};
  }
  // A long or heavy weapon takes him along to where it ends, so it does not go through him.
  function shoved(target, far, steps) {
    const more = (target.carry ?? 0)-gap(target);
    push(target.foot,Math.max(far,more),more > far ? 7 : steps);
  }
  let armorAt = -1e4;
  const words = {low:'耐久剩兩成',critical:'耐久只剩一點，快修補',broken:'已經損壞，需要修補'};
  function worn(events = []) {
    for (const e of events) wear(e.name+words[e.type]);
    if (events.some(e => e.type === 'broken' && e.slot === 'weapon') && strike.play) { endAttack(true); strike.forget(); skills.forget(); }
  }
  function suffer(amount, point) {
    if (!amount) return;
    amount *= (kit?.guard(spec.id) ?? 1)*edge.guard();
    if (performance.now()-armorAt > 600) { armorAt = performance.now(); worn(kit?.hitArmor(spec.id)); }
    vitals.hurt(Math.round(amount));
    struck();
    note('−'+Math.round(amount),point);
    if (!vitals.now) fall();
  }
  // On one knee with the point of the sword on the ground, until the stone calls him back.
  function fall() {
    if (strike.play) endAttack(true);
    strike.forget();
    skills.forget();
    skills.lower();
    combo.reset();
    down = 1; // a roll under way still comes to its end
    strike.follow([{at:26,...kneel}],own(idle()),true);
  }
  function rise() {
    down = 0;
    flinch = 0;
    vitals.restore();
    foes.reset();
    strike.follow([{at:20,...spec.ready}],own(idle()));
  }
  // The arm of the drill dummy, the weapon of a monster or something it threw has reached the hero.
  function meet(target, point) {
    if (dash && dash.age >= dodge.safe[0] && dash.age <= dodge.safe[1]) { blow = 'dodge'; return; }
    if (strike.play?.raw.fixed) { blow = 'through'; spared = target.drill ? 0 : shielded; sound.hurt(); suffer(target.damage,point); feel.emit('hurt'); return; }
    let {kind,factor} = skills.meet(near(bearing(target),player.rotation.y)*180/Math.PI), {pushed} = skillRules;
    // Logs, waves and the guardian's body cannot be turned aside, only held off.
    if (kind === 'parry' && target.parry === false) [kind,factor] = ['guard',target.guard];
    const out = new T.Vector3(...target.foot).sub(player.position).setY(0).normalize(), up = new T.Vector3(0,1,0);
    blow = kind;
    since = 0;
    if (kind !== 'hit') {
      fx.sparks(new T.Vector3(...point),out,up,kind === 'parry');
      if (kind === 'parry') sound.parry(); else sound.block();
    }
    if (kind === 'parry') {
      if (target.drill) target.drill.stagger();
      else target.parried();
      learn.parried(spec.id);
      skills.gain(skillRules.energy.parry);
      skills.release();
      skills.lower();
      // A guard with a counter (Yuuki's Whirl Parry) turns on into it as soon as the stop is over.
      const counter = skills.kit[2].counter;
      if (counter) pending = counter;
      else strike.follow(spec.parried,own(idle()));
      fx.slash(new T.Vector3(...point),up,out,spec.id,true);
      feel.emit('guard');
      stop = 6;
      note('彈刀',point);
    } else if (kind === 'guard') {
      shoved(target,pushed.guard,6);
      feel.emit('guard');
      note('擋下 '+Math.round((1-factor)*100)+'%',point);
      suffer(target.damage*factor,point.map((v,i) => v-(i === 1 ? .35 : 0)));
    } else {
      if (strike.play) endAttack(true);
      strike.forget();
      skills.forget();
      strike.follow(spec.flinch,own(idle()));
      shoved(target,pushed.hit,skillRules.flinch);
      flinch = target.flinch ?? skillRules.flinch;
      spared = target.drill ? 0 : shielded;
      dash = null;
      combo.reset();
      sound.hurt();
      feel.emit('hurt');
      suffer(target.damage,point);
      if (vitals.now) status?.afflict(target.kind);
    }
    if (!calm.matches) kick.copy(out).multiplyScalar(-.05);
  }
  function enemies() {
    const {x,y,z} = player.position, body = {id:'hero',capsules:[{a:[x,y+spec.radius,z],b:[x,y+spec.height-spec.radius,z],radius:spec.radius}]};
    foes.step(player.position,spec.radius,Boolean(down));
    targets.length = dummiesHere.length;
    for (const foe of foes.targets) targets.push(foe);
    if (spared) spared--;
    for (const foe of foes.strikers) {
      if (foe.glint) fx.warn(foe.sign);
      if (!foe.striking || spared || down || foes.safe) continue;
      // A crab closes both claws: the first that meets him counts. A parry ends the attack, and with it this loop.
      for (let arm = 0; arm < (foe.plan?.arms ?? 1); arm++) for (const {point} of sweep(k => foe.blade(k,arm),[body],foe.struck,foe.reach)) {
        meet(foe,point);
        if (blow !== 'dodge') foe.landed();
      }
    }
    for (const target of targets) {
      if (!target.drill) continue;
      const strikes = target.drill.step([x,z]);
      if (target.drill.glint) fx.warn(target.drill.blade()[1]);
      if (!strikes) { target.struck = new Set(); continue; }
      for (const {point} of sweep(target.drill.swept,[body],target.struck,reach.enemy)) meet(target,point);
    }
  }
  // A chief who has just woken is shown, see entrance.js.
  function chief() {
    // A burst that has begun goes first: the two never overlap.
    if (pending || strike.play?.confirmed && strike.play.raw.slot === 'burst') return false;
    const foe = !down && foes.entrance?.foe, length = foe ? meetings.ask(foe.kind,calm.matches) : 0;
    if (!length) return false;
    if (strike.play) endAttack(true);
    strike.forget();
    skills.lower();
    pending = null;
    combat = true;
    cinema.enter(entrances[foe.kind],length,foe,length === short);
    return true;
  }
  // Two bodies never stand in one another, but a dodge goes past.
  function part() {
    if (!dash && foes.pushed(out)) slide(player.position,out[0],out[1],ground);
  }
  const flooded = () => foes.foes?.all?.some(f => f.phase === 2 && f.state !== 'dead' && Math.hypot(f.x-player.position.x,f.z-player.position.z) < 60);
  // The push off, the back on the ground and the foot that catches the roll: a sound and a little dust each.
  function contact(age, back, way) {
    const [gain,pitch,n,ahead] = {1:[.7,.9,3,-.1],[back ? 9 : 10]:[.9,.75,4,0],[back ? 24 : 23]:[.8,.95,3,.1]}[age] ?? [];
    if (!gain) return;
    const {x,y,z} = player.position;
    touch(gain,pitch);
    dust.puff([x+way[0]*ahead,y,z+way[1]*ahead],age === 1 ? way.map(v => -v) : way,n,underfoot());
  }
  // With a wall beside the way there is no room for a level sword, so it stands up beside the body and trails.
  function tight(turn) {
    const {x,y,z} = player.position, a = player.rotation.y+turn*Math.PI/180;
    return [.7,1,1.3,1.55].some(far => stands(x-Math.sin(a)*far,z-Math.cos(a)*far,y) === null);
  }
  // How steeply the ground rises the way the body looks in a roll, per metre.
  function steep(turn) {
    const {x,y,z} = player.position, a = player.rotation.y+turn*Math.PI/180;
    const [before,behind] = [.7,-.7].map(far => stands(x-Math.cos(a)*far,z+Math.sin(a)*far,y) ?? y);
    return clamp((before-behind)/1.4,-.6,.6);
  }
  // The roll with the sword as the place allows it, and a second one to the left while it is still there.
  const slopeAt = (x, z) => {
    const a = player.rotation.y+(gait.roll()?.turn ?? 0)*Math.PI/180;
    return grade*(-(x-player.position.x)*Math.cos(a)+(z-player.position.z)*Math.sin(a));
  };
  function overs(stance, sword, roll) {
    narrow = clamp(narrow+(tight(roll.turn) ? .25 : -.25),0,1);
    grade = lerp(roll.share > .1 ? grade : 0,steep(roll.turn),roll.share > .1 ? .35 : 1);
    const held = {...foldSword(roll,narrow),grade}, {hand,blade} = held, pose = rollPose(stance,sword,held,drawnLength());
    if (twin) Object.assign(pose,{off:Math.max(sword.off ?? 0,Math.min(1,twin*2)*roll.hold),offHand:[hand[0],-hand[1],hand[2]],offBlade:[blade[0],-Math.abs(blade[1]),blade[2]+.12]});
    return pose;
  }
  function startDodge(stick) {
    const [x,z] = wish(stick), far = Math.hypot(x,z), {y} = player.rotation;
    if (strike.play) endAttack(true);
    strike.forget();
    skills.lower();
    skills.forget();
    asked = -buffer;
    const way = far ? [x/far,z/far] : [Math.cos(y),-Math.sin(y)];
    dash = {age:0,way,back:rollWay(y-Math.atan2(way[1],-way[0])).back};
    rested = clock+dodge.cooldown;
    sound.roll();
  }
  // The dodge, or else walking, running and fencing steps. The gait follows the ground really covered.
  function move(stick, dt) {
    const p = player.position, {x,z} = p;
    const gone = mover.step(flinch || down || status?.stunned ? {...stick,forward:0,right:0} : stick,player.rotation.y,{combat,held,target:bearing()},dt);
    let [vx,vz] = mover.velocity.map(v => (skills.guard ? v*(skills.kit[2].pace ?? skillRules.pace) : v)*(status?.pace ?? 1));
    player.rotation.y = gone.yaw;
    mode = gone.mode;
    let rolling = null;
    if (dash) {
      [vx,vz] = dash.way.map(v => v*dodgeStep(dash.age)*(kit?.roll(spec.id) ?? 1)*(flooded() ? dodge.wading : 1)/dt);
      // The body keeps rolling the way it went, however the hero turns after his enemy meanwhile.
      const {back,way} = dash, turn = near(Math.atan2(way[1],-way[0]),player.rotation.y+(back ? Math.PI : 0));
      mode = 'dodge';
      rolling = {mode:'roll',share:++dash.age/dodge.steps,back,turn};
      contact(dash.age,back,way);
      if (dash.age >= dodge.steps) dash = null;
    }
    if (vx || vz) slide(p,vx*dt,vz*dt,ground);
    if (shove) {
      slide(p,shove.x,shove.z,ground);
      if (!--shove.left) shove = null;
    }
    gait.step({...body(),vx:(p.x-x)/dt,vz:(p.z-z)/dt,mode,top:gone.top,...rolling},dt);
  }

  // A guard skill may have its own way to hold the sword, or keep it turning in front.
  function raise(raw) {
    strike.follow((raw.block ?? spec.block).path,own(idle()),true);
    strike.rest.raw = raw;
  }
  // The second sword comes with the skills that need it, and a spinning one draws its wheel of light.
  function dress() {
    const {play,rest} = strike, {windup,active,recover} = play?.move ?? {}, held = rest?.raw;
    twin = clamp(twin+(play?.raw.dual && play.t < windup+active+recover*.6 || held?.dual ? .12 : -.08),0,1);
    if (held?.wheel && rest.t > lengthOf(rest.move)) {
      const {hand,blade} = own(idle());
      fx.trail(...[0,drawnLength()].map(far => place(player.position.toArray(),player.rotation.y,hand.map((v,i) => v+blade[i]*far))),held.light ?? spec.id);
      trails[0] = true;
    } else if (!play) endTrail(0);
  }
  // One step of the demonstration: the skill on the spot, a rest, and the same again. Nothing is hit and nothing used up.
  function rehearse() {
    dress();
    for (const part in shares) shares[part] = Math.min(1,shares[part]+.1);
    shares.body = strike.play ? shares.body : Math.max(0,shares.body-.2);
    if (drawn < lengthOf(spec.draw)) { drawn++; carry(); return; }
    if (strike.play) { attack(1/60); return; }
    strike.advance();
    if (++show.idle < resting || show.over) return;
    if (!show.skill.guard) {
      show.idle = 0;
      show.over = calm.matches;
      strike.cast(show.skill,idle(),gait.pose(),gait.stance());
      confirm({forward:0,right:0});
    } else if (show.idle === resting) raise(show.skill);
    else if (show.idle > resting+90) {
      strike.follow([{at:14,...spec.ready}],own(idle()));
      show.idle = 0;
      show.over = calm.matches;
    }
  }
  function ask(i) {
    if (cinema.deaf) { cinema.skip(); return; }
    const refusal = combat ? skills.ask(i) : peace;
    if (refusal) tell(refusal);
  }

  // The name stands to the right of the hero's head.
  function named(camera) {
    const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld,0), {x,y} = screen.copy(player.position).addScaledVector(right,.55).setY(player.position.y+1.75).project(camera);
    return {name:title.name,x:x*.5+.5,y:.5-y*.5,age:title.age/shownFor};
  }
  // The blade lights up before a skill and goes dark after it.
  function shine() {
    const {play,rest} = strike;
    // Two crossed swords shine as long as they are held up.
    if (rest?.raw?.guard && rest.raw.dual) return 1.6*twin;
    if (!play?.raw.name || ['fist','kick'].includes(play.raw.by)) return 0;
    const {windup,active,recover} = play.move;
    return 1.8*Math.min(1,play.t/(windup*.6),Math.max(0,(windup+active+recover*.6-play.t)/(recover*.6)));
  }

  equip();
  return {
    handlers:{
      'combat.attack'({phase}) {
        if (cinema.deaf) { if (phase === 'start' || phase === 'fire') cinema.skip(); return true; }
        if (!combat && phase !== 'cancel') {
          if (phase !== 'start') tell(peace);
          if (phase === 'fire') return true;
        }
        if (phase === 'start' && !combat) return true;
        if (cinema.cutting) return true; // the burst comes first; the loop waits
        const taken = strike.press(phase);
        if (phase === 'cancel' && strike.play && !strike.play.confirmed) endAttack(true);
        return taken;
      },
      'combat.dash':() => ask(0),
      'combat.skill':() => ask(1),
      'combat.burst':() => ask(3),
      'combat.parry'({phase}) { if (phase === 'start') ask(2); else skills.release(); },
      // Held it runs. In a fight only the moment of pressing counts, and it dodges.
      'move.sprint'({phase}) {
        if (cinema.deaf && phase !== 'stop' && phase !== 'cancel') { cinema.skip(); return true; }
        if (phase === 'start') held = true;
        else if (phase !== 'fire') { held = false; return true; }
        if (combat) asked = clock;
      }
    },
    // One step of 1/60 s: the rules, then the feet.
    step(stick) {
      const dt = 1/60;
      equip();
      // The close-up of a chief: nothing moves but him, and no clock runs.
      if (cinema.entering) { cinema.step(); foes.entrance?.tick(); return; }
      clock++;
      since++;
      kick.multiplyScalar(.76);
      vitals.step(foes.engaged,foes.safe);
      if (!cinema.cutting) shown.step(foes.engaged);
      combat = foes.engaged || targets.length > 0 && inRange();
      drawn = Math.min(lengthOf(spec.draw),Math.max(0,drawn+(combat || strike.play ? 1 : -1)));
      carry();
      for (const n of numbers) n.age++;
      numbers = numbers.filter(n => n.age < floating);
      if (title && ++title.age >= shownFor) title = null;
      let lowered = false;
      for (const r of rules.values()) if (r.step() && r === skills) lowered = true;
      const burst = cinema.cutting || strike.play?.raw.fixed && !(brisk && strike.play.raw.slot === 'burst') && strike.play.t < strike.play.move.windup+strike.play.move.active;
      if (!calm.matches) focus = clamp(focus+(burst ? .08 : -.05),0,1);
      if (stop > 0) { stop--; return; }
      // The cut-in of a burst: the fight waits, foes too, until the name has been called.
      if (cinema.cutting) {
        const done = cinema.step();
        if (!done) return;
        pending = done;
      } else {
        cinema.step();
        if (!pending && strike.play?.raw.slot !== 'burst') cinema.end();
      }
      combo.step();
      for (const target of dummiesHere) target.step(dt);
      if (!strike.play?.confirmed) look();
      enemies();
      if (chief()) return;
      if (stop > 0) return;
      if (down && ++down === kneeling) { for (const foe of foes.foes?.all ?? []) if (foe.fighting) meetings.lost(foe.kind); fallen(); }
      if (flinch) flinch--;
      const on = strike.play, {windup,active} = on?.move ?? {};
      const over = !on?.confirmed || !on.raw.fixed && on.t >= windup+active, loose = over || !on.raw.fixed && on.t < windup;
      const able = combat && ready() && !flinch && !down && !status?.stunned;
      if (lowered) strike.follow([{at:14,...spec.ready}],own(idle()));
      if (combat && !dash && !flinch && !down && clock-asked < buffer && clock >= rested && loose) startDodge(stick);
      if (able && !dash && over) {
        const queued = pending, raw = queued ?? skills.take();
        pending = null;
        if (raw) {
          skills.lower();
          if (!queued && raw.slot === 'burst' && !show) {
            if (strike.play) endAttack(true);
            strike.forget();
            // Once in a fight for each hero; after that it starts at once and the camera stays where it is.
            brisk = !shown.first(spec.id,foes.engaged);
            if (brisk) cast(raw,stick);
            else {
              cinema.start(raw,looks[raw.light ?? spec.id]?.color ?? looks[spec.id].color);
              sound.shout(spec.id);
            }
          } else cast(raw,stick);
        }
      }
      if (able && !dash && loose && !strike.play?.raw.name && skills.raise()) {
        if (strike.play) endAttack(true);
        raise(skills.kit[2]);
      }
      dress();
      if (strike.begin(able && !dash && !skills.guard,idle,gait.pose(),gait.stance())) confirm(stick);
      const {play} = strike;
      const goal = {torso:ready() ? 1 : drawn ? .5 : 0,arms:drawn ? 1 : 0,body:play?.confirmed || down ? 1 : 0};
      for (const part in shares) shares[part] += T.MathUtils.clamp(goal[part]-shares[part],-.1,play?.confirmed ? .25 : .1);
      if (play?.confirmed) { attack(dt); part(); return; }
      strike.advance();
      move(stick,dt);
      part();
    },
    // While a panel is open the rules wait, but a stride ends on both feet.
    settle(dt) {
      mover.stop();
      since += dt*60;
      if (show) for (owed = Math.min(6,owed+dt*60); owed >= 1; owed--) rehearse();
      if (dt && !strike.play?.confirmed) gait.step({...body(),vx:0,vz:0,mode:combat ? 'combat' : 'walk',top:1},dt);
    },
    // Plays a skill over and over while the rules wait, or with nothing stops that. With reduced motion it plays once.
    rehearse(skill, asked) {
      equip();
      if (!skill && !show) return;
      if (strike.play) endAttack(true);
      show = skill && {skill,idle:calm.matches && !asked ? -Infinity : resting-12,over:false};
      fx.clear();
      skillFx.clear();
    },
    since:() => since,
    // The poser and the sword of any loaded hero, for the group photo. A model gets one poser, shared with the fight.
    photoKit(id) {
      if (!posers.has(id)) posers.set(id,createPoser(hero.models()[id],heroes[id],gaits[id]));
      arms[id].wield(kit?.worn?.(id).weapon?.code ?? null);
      return {poser:posers.get(id),gear:arms[id],spec:heroes[id],gait:gaits[id]};
    },
    held:() => gear?.held() ?? null,
    // After hero.updatePose. rest is the part of a step that has not run yet.
    update(dt, rest, camera) {
      equip();
      const stance = gait.pose(), {torso,body:whole} = shares, {play} = strike;
      const t = play && Math.min(lengthOf(play.move),play.t+(stop || !play.confirmed && play.t >= play.move.windup-4 ? 0 : rest));
      seen = t;
      const sword = play ? poseAt(play.move,t) : ready() ? idle() : ridden(poseAt(drawing,drawn));
      // The feet belong to the step the body stands at, not to the part that is still to come.
      const feet = play?.confirmed ? play.feet : down ? knelt(stance,whole) : stance, calmer = k => k*(1-whole);
      const breath = play || strike.rest || !ready() ? 0 : Math.sin(clock/60*2.1)*.005;
      const roll = play ? null : gait.roll(), whirl = roll ?? sword;
      if (tumbling || roll || sword.turn || sword.flip || sword.rise) poser.tumble(whirl);
      tumbling = Boolean(roll || sword.turn || sword.flip || sword.rise);
      const off = sword.off && {off:sword.off,offHand:sword.offHand,offBlade:sword.offBlade,fist:(play?.raw ?? strike.rest?.raw)?.fist};
      poser.apply({...stance,...off,grasp:strike.rest?.raw?.grasp,right:feet.right,left:feet.left,hand:[sword.hand[0],sword.hand[1],sword.hand[2]+breath],blade:sword.blade,
        twist:lerp(stance.twist,sword.twist,torso),lean:lerp(stance.lean,sword.lean,torso),
        hips:[...[0,1].map(i => lerp(stance.hips[i],sword.hips[i],whole)),calmer(stance.hips[2])],
        yaw:calmer(stance.yaw),tilt:calmer(stance.tilt),bank:calmer(stance.bank),...roll && overs(stance,sword,roll)},shares.arms,stop ? 0 : dt,!play);
      hero.models()[spec.id].sway?.tumble(roll?.over > .2 ? player.position.y : null,slopeAt);
      for (const target of dummiesHere) target.draw();
      const frozen = stop || cinema.cutting;
      foes.draw(frozen && !cinema.entering ? 0 : dt,frozen ? 1 : rest,camera,aim);
      const light = (play?.raw ?? strike.rest?.raw)?.light;
      gear.glow(shine(),light && looks[light].color);
      gear.reveal(twin,shine(),light && looks[light].color);
    },
    // After the camera has moved, which the streaks of light face.
    light(dt, camera) { fx.update(stop ? 0 : dt,camera); dust.update(stop ? 0 : dt,camera); skillFx.update(stop ? 0 : dt,camera,dt); },
    // The signature light of the skills, for tests.
    get skillFx() { return skillFx.shown; },
    // Yuuki's light is in the same mesh; kept under her name for her tests.
    get yuukiFx() { return skillFx.shown; },
    // Puts every effect in front of the camera for one picture, so that the first attack finds its shaders ready.
    warm(camera) {
      const at = camera.getWorldDirection(new T.Vector3()).multiplyScalar(4).add(camera.position), up = new T.Vector3(0,1,0);
      for (const x of [0,.1]) fx.trail([at.x+x,at.y,at.z],[at.x+x,at.y+.1,at.z],spec.id);
      fx.thrust(at.toArray(),[at.x,at.y+.1,at.z],spec.id,true);
      fx.slash(at,up,up,spec.id,true);
      fx.sparks(at,up,up,true);
      for (const mark of ['square','star']) fx.figure(mark,at.toArray(),0,4,spec.id);
      dust.puff(at.toArray(),[0,0],1);
      dust.update(1/60,camera);
      fx.update(1/60,camera);
      skillFx.warm(camera,at);
    },
    clear() { fx.clear(); skillFx.clear(); },
    // Forget the way so far, after a jump to another place. He who fell gets up there.
    halt() {
      mover.stop();
      cinema.clear();
      pending = null;
      if (down) rise();
    },
    // Why the stones do not answer now, see travel.js.
    get trouble() { return down ? 'down' : foes.busy || (!foes.safe && (foes.engaged || foes.patient && !vitals.calm) ? 'combat' : ''); },
    kick,
    // How far the camera is in and the light down, 0 to 1.
    get focus() { return focus; },
    // The cut-in and the full-screen light of a burst, see burst-cinema.js; null when there is none.
    get cinema() { return cinema.view(); },
    // The close-up of a chief: while it lasts, and what a finger or button going down or up does to it.
    get entering() { return cinema.entering; },
    // While one of those with a close-up is fought.
    get chief() { return !down && Boolean(foes.engaged && foes.foes?.all.some(foe => entrances[foe.kind] && foe.fighting && foe.state !== 'calm')); },
    // What the interface makes room for: 'field' in any fight, 'chief' with the fixed bar, null when it is over.
    get fold() { return down || !foes.engaged ? null : foes.foes?.all.some(foe => chiefs.has(foe.kind) && foe.fighting && foe.state !== 'calm') ? 'chief' : 'field'; },
    press:on => cinema.press(on),
    get notice() { return clock-told < reading ? message : ''; },
    // Numbers float at a share of the picture's width and height.
    view:camera => combat || combo.count || numbers.length ? {ready:combat,skills:skills.view(),title:title && named(camera),count:combo.count,left:combo.left,numbers:numbers.map(({id,point,value,heavy,miss = false,age}) => {
      // A miss drifts up less, and not at all when motion is to be kept down.
      const {x,y} = screen.copy(point).setY(point.y+age*(miss ? calm.matches ? 0 : .004 : .008)).project(camera);
      return {id,value,heavy,miss,x:x*.5+.5,y:.5-y*.5,age:age/floating};
    }),foes:cinema.entering ? [] : foes.bars(camera,aim)} : null,
    get engaged() { return combat; },
    get rolling() { return Boolean(dash); },
    probe:() => ({id:spec.id,confirmed:Boolean(strike.play?.confirmed),move:strike.play?.index,next:strike.next,settling:Boolean(strike.rest),count:combo.count,stop,hits,swings,drawn:ready(),shares,poser,gait,mode,combat,target:aim.foot,skill:strike.play?.raw.name ?? null,guard:skills.guard,energy:skills.energy,rules:skills,blow,flinch,drill:targets.find(t => t.drill)?.drill,targets,down,foes:foes.foes,
      safe:Boolean(dash && dash.age >= dodge.safe[0] && dash.age <= dodge.safe[1]),
      t:seen,want:strike.play ? bladeAt(spec,strike.play.move,seen) : null,length:spec.bladeLength,tilt:[...aim.tilt]})
  };
}
