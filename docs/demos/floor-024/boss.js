// The rules of the floor guardian 撞鐘背甲: asleep, the first part, the change, the second part and its death, its six moves,
// the bells, the drift logs and the water. Scene metres (x east, height, z = -map north), steps of 1/60 s. No DOM, no Three.js.
import { guardian as spec } from './combat-data.js';
import { arena, bells as hung, floor, logs as floating, toMap, waters, walls } from './chamber-plan.js';
import { inside } from './map-state.js';
import { near } from './mover.js';

const [cx,cy] = toMap([0,0]), cz = -cy, [sleepU,sleepV,sleepYaw] = arena.sleep;
const clamp = (v,low,high) => Math.min(high,Math.max(low,v));
const within = (t, span) => Boolean(span) && t >= span[0] && t < span[1];
// A value of a list of [step, ...values] at step t, in a straight line between them.
function along(list, t, k = 1) {
  if (t <= list[0][0]) return list[0][k];
  for (let i = 1; i < list.length; i++) if (t < list[i][0]) {
    const [a,b] = [list[i-1],list[i]], s = (t-a[0])/(b[0]-a[0]);
    return a[k]+(b[k]-a[k])*s;
  }
  return list.at(-1)[k];
}
const awake = ['wake','ready','strike','sweep','drift','ring','travel','flow','charge','rush','brake','staggered','crash','shift','calm'];
export const key = 'floor-024:combat';

// The record of the fight. Unreadable or of an unknown version counts as not beaten and is left as it is.
export function readRecord(store) {
  let raw = null;
  try { raw = store?.getItem(key) ?? null; } catch { return {beaten:false,kept:false,warning:'無法讀取戰鬥紀錄'}; }
  if (raw === null) return {beaten:false,kept:true,warning:''};
  try {
    const data = JSON.parse(raw);
    if (data?.version === 1) return {beaten:data.bellback === true,kept:true,warning:''};
  } catch {}
  return {beaten:false,kept:false,warning:'戰鬥紀錄的版本不明，已保留原資料'};
}
// How many times it was beaten: a record from before the count started has one win.
export function defeats(store) {
  try {
    const data = JSON.parse(store?.getItem(key) ?? 'null');
    return Number.isInteger(data?.kills) ? data.kills : data?.bellback === true ? 1 : 0;
  } catch { return 0; }
}
// Writes the win. The first one sets `bellback`; every one adds to `kills`, which the repeat rates of the rewards follow.
export function writeRecord(store, again = false) {
  const record = readRecord(store);
  if (!record.kept) return false;
  if (record.beaten && !again) return true;
  try {
    let data = {};
    const raw = store?.getItem(key) ?? null;
    if (raw !== null) {
      const saved = JSON.parse(raw);
      if (saved?.version !== 1) return false;
      data = saved;
    }
    store.setItem(key,JSON.stringify({...data,version:1,bellback:true,kills:Math.max(defeats(store),data.bellback === true ? 1 : 0)+1}));
    return true;
  } catch { return false; }
}

// player is written before each step: {x, y, z, radius, down}.
export function createBoss({random = Math.random} = {}) {
  const player = {x:0,y:0,z:0,radius:.3,down:false};
  const {moves,body:parts,bulk} = spec;
  let clock = 0, rest = 0, driftAt = 0, flowAt = 0, chargeAt = 0, postFlowPause = 0, postFlowAction = '', next = '', lead = 0, notice = '', told = 0;
  const between = ([least,most]) => Math.round(least+(most-least)*random());
  const point = (lx, ly, lz, turn = 0) => {
    const a = boss.yaw+turn, s = Math.sin(a), c = Math.cos(a);
    return [boss.x+lx*c+lz*s,boss.y+ly,boss.z-lx*s+lz*c];
  };
  const capsule = ([[lx,ly,lz],radius], turn) => { const at = point(lx,ly,lz,turn); return {a:at,b:at,radius}; };

  const boss = {
    id:spec.id, kind:spec.id, spec, name:spec.name, level:spec.level,
    x:0,y:floor,z:0,yaw:0,px:0,py:floor,pz:0,pyaw:0,tilt:[0,0],sway:[0,0],ground:floor,
    state:'sleep',t:0,phase:1,health:spec.health,clip:'sleep',time:0,fade:0,plays:0,gone:false,
    move:null,aim:0,run:0,goal:null,side:null,
    foot:[0,floor,0],radius:1.3,capsules:[],named:[],
    water:waters[0],bells:hung.map(() => ({swing:0,phase:0})),logs:[],events:[],driftStart:null,
    get alive() { return boss.state !== 'dead' && !boss.gone; },
    get fighting() { return awake.includes(boss.state); },
    get weak() { return boss.state === 'staggered' || boss.state === 'crash'; },
    get open() { const s = spec.staggers[boss.state === 'crash' ? 'crash' : 'parried']; return boss.weak && within(boss.t,s.open); },
    // Neither winding up nor striking, and nothing it has set going within 4 m: the time the hero can strike back.
    get opening() {
      const m = moves[boss.state];
      if (!boss.fighting || ['wake','shift','rush','charge','travel'].includes(boss.state) || m && boss.t < (m.hit?.[1] ?? m.warn)) return false;
      return !areas.some(a => a.live && a.gap() < 4);
    },
    // What the hero sees before a blow.
    get cue() { const m = moves[boss.state]; return m && boss.t < m.warn ? m.cue : ''; },
    get busy() { return boss.fighting && boss.state !== 'calm' ? 'boss' : ''; },
    get notice() { return clock-told < 240 ? notice : ''; },
    play(clip, fade = .2, over = false) {
      if (boss.clip === clip && !over) return;
      boss.clip = clip;
      boss.time = 0;
      boss.fade = fade;
      boss.plays++;
    },
    // What part of a blow gets through at this point: by the part it meets, more while it reels, most on the open gills.
    share(at) {
      if (!boss.capsules.length) return 0;
      let best = Infinity, part = 'shell';
      for (let i = 0; i < boss.capsules.length; i++) {
        const {a,radius} = boss.capsules[i], gap = Math.hypot(at[0]-a[0],at[1]-a[1],at[2]-a[2])-radius;
        if (gap < best) { best = gap; part = boss.named[i]; }
      }
      return spec.parts[part.startsWith('shell') ? 'shell' : part]*(boss.weak ? spec.weak : 1);
    },
    hit(point, strength) {
      boss.events.push({kind:'hit',point:Array.from(point),strength:Math.max(0,Math.min(1,strength))});
    },
    drainEvents() { return boss.events.splice(0); },
    hurt(value) {
      if (!boss.alive || !boss.capsules.length) return;
      boss.health = Math.max(0,boss.health-value);
      if (boss.state === 'sleep') rouse();
      if (!boss.health) return die();
      if (boss.phase === 1 && boss.health <= spec.health/2) change();
    },
    push() {},
    hold() {},
    landed() {},
    reset,
    step
  };

  // ---------- what can hit the hero ----------

  // Something that hits: blade(k) is its segment at fraction k of the last step, as hit.js reads it.
  function striker(id, damage, reach, extra = {}) {
    const s = {id,damage,reach,live:false,struck:new Set(),from:[[0,0,0],[0,0,0]],to:[[0,0,0],[0,0,0]],foot:[0,0,0],
      flinch:undefined,carry:0,parry:false,guard:.5,glint:false,sign:[0,0,0],
      get striking() { return s.live; },
      blade:k => [0,1].map(e => s.from[e].map((v,i) => v+(s.to[e][i]-v)*k)),
      gap:() => Infinity,
      parried() {},
      landed() {},
      ...extra};
    return s;
  }
  function aim(s, a, b, first) {
    if (first) { s.from[0] = a; s.from[1] = b; } else { s.from[0] = s.to[0]; s.from[1] = s.to[1]; }
    s.to[0] = a;
    s.to[1] = b;
  }
  const hammer = striker('bellback-hammer',0,moves.strike.reach,{parried() { if (boss.state === 'strike') reel('parried'); }});
  const charge = striker('bellback-body',moves.charge.damage,moves.charge.reach);
  const logs = floating.map(l => striker(l.id,moves.drift.damage,moves.drift.thick/2));
  const ring = striker('bellback-ring',moves.ring.damage,moves.ring.thick/2);
  const wall = striker('bellback-flow',moves.flow.damage,moves.flow.thick/2,{carry:moves.flow.carry});
  const areas = [...logs,ring,wall];
  const strikers = [hammer,charge,...areas];
  for (const s of [hammer,charge]) s.gap = () => 0;

  // The logs rest where they float and come back to the side they were pushed to.
  const rests = floating.map(({at:[u,v],turn}) => ({u,v,turn}));
  boss.logs = rests.map(() => ({x:0,z:0,turn:0,shake:0}));
  function placeLogs() {
    rests.forEach((r,i) => Object.assign(boss.logs[i],{x:cx+r.u,z:cz-r.v,turn:r.turn,shake:0}));
  }

  // ---------- states ----------

  function enter(state) {
    boss.state = state;
    boss.t = 0;
    const m = moves[state];
    if (m?.warn) boss.events.push({kind:'cue',actor:boss.id,attack:state,ms:m.warn*1000/60});
  }
  function say(text) { notice = text; told = clock; }
  function reset() {
    Object.assign(boss,{x:cx+sleepU,z:cz-sleepV,yaw:sleepYaw,y:floor,health:spec.health,phase:1,gone:false,water:waters[0],move:null,goal:null,side:null,run:0,driftStart:null});
    floating.forEach(({at:[u,v],turn},i) => Object.assign(rests[i],{u,v,turn}));
    placeLogs();
    for (const b of boss.bells) Object.assign(b,{swing:0,phase:0});
    for (const s of strikers) s.live = false;
    clock = 0;
    rest = 0;
    driftAt = 0;
    flowAt = 0;
    chargeAt = 0;
    postFlowPause = 0;
    postFlowAction = '';
    next = '';
    lead = 0;
    notice = '';
    told = 0;
    enter('sleep');
    boss.play('sleep',0,true);
    was();
    shape();
  }
  function rouse() {
    enter('wake');
    boss.play('wake',.3,true);
    driftAt = clock+between(moves.drift.every)/2;
    chargeAt = clock;
    say('撞鐘背甲醒了');
  }
  function change() {
    boss.health = spec.health/2;
    for (const s of strikers) s.live = false;
    next = '';
    enter('shift');
    boss.events.push({kind:'cue',actor:boss.id,attack:'shift',ms:4000});
    boss.play('shift',.15,true);
    say('閘葉鬆脫，水面上升了');
  }
  function die() {
    for (const s of strikers) s.live = false;
    enter('dead');
    boss.play('death',.15,true);
    boss.events.push({kind:'won'});
    say('撞鐘背甲倒下了');
  }
  function reel(kind) {
    for (const s of [hammer,charge]) s.live = false;
    enter(kind === 'crash' ? 'crash' : 'staggered');
    boss.play(spec.staggers[kind].clip,.1,true);
    boss.events.push({kind:'reel'});
  }
  function begin(name) {
    const m = moves[name];
    enter(name);
    boss.play(m.clip,.18,true);
    if (m.path) Object.assign(hammer,{struck:new Set(),damage:m.damage,reach:m.reach,parry:Boolean(m.parry)});
    if (m.path) aim(hammer,...hammerAt(),true);
  }
  function settle() {
    enter('ready');
    rest = between(spec.rest);
  }

  // ---------- body ----------

  const sweepTurn = () => boss.state === 'sweep' ? along(moves.sweep.turn,boss.t) : 0;
  function shape() {
    const turn = sweepTurn();
    boss.capsules.length = boss.named.length = 0;
    if (boss.gone || boss.state === 'shift' || boss.state === 'dead') return;
    for (const name in parts) { boss.capsules.push(capsule(parts[name],turn)); boss.named.push(name); }
    if (boss.open) { boss.capsules.push(capsule(spec.gills,turn)); boss.named.push('gills'); }
    // The hero aims at the nearest part of the shell and steps up to it.
    let best = Infinity;
    for (let i = 0; i < 4; i++) {
      const {a} = boss.capsules[i], gap = Math.hypot(player.x-a[0],player.z-a[2]);
      if (gap < best) { best = gap; boss.foot[0] = a[0]; boss.foot[2] = a[2]; boss.radius = i ? 1.3 : .8; }
    }
    boss.foot[1] = boss.y;
  }
  function hammerAt() {
    const m = moves[boss.state], [lx,ly,lz] = [1,2,3].map(k => along(m.path,boss.t,k));
    return [point(lx*.35,1.2,lz*.35),point(lx,ly,lz)];
  }
  const local = (x, z) => [x-cx,-z-cy];
  // Where the middle of the body may stand: the round floor and the walkways, clear of every railing.
  function roomy(x, z) {
    const [u,v] = local(x,z);
    return Math.hypot(u,v) <= bulk.inner || Math.abs(u) <= bulk.lane[0] && Math.abs(v) <= bulk.lane[1];
  }
  function towards(angle, rate) {
    const turn = near(angle,boss.yaw), most = rate/60;
    boss.yaw += clamp(turn,-most,most);
    return turn;
  }
  function advance(speed, angle = boss.yaw) {
    const x = boss.x+Math.sin(angle)*speed/60, z = boss.z+Math.cos(angle)*speed/60;
    if (!roomy(x,z)) return false;
    boss.x = x;
    boss.z = z;
    return true;
  }
  const gapTo = () => Math.hypot(player.x-boss.x,player.z-boss.z);
  const bearing = () => Math.atan2(player.x-boss.x,player.z-boss.z);
  function chargePathClear() {
    if (arena.refuge.some(ring => inside([player.x,-player.z],ring))) return false;
    const m = moves.charge, target = bearing(), turnRate = spec.turn*2.5/60;
    let yaw = boss.yaw;
    for (let t=0;t<m.warn*.7;t++) yaw += clamp(near(target,yaw),-turnRate,turnRate);
    const stride = m.speed/60, distance = Math.min(m.most,gapTo()+m.past);
    for (let d=stride;d<=distance;d+=stride) {
      if (!roomy(boss.x+Math.sin(yaw)*d,boss.z+Math.cos(yaw)*d)) return false;
    }
    return true;
  }
  // In the chamber, and not up in the hall.
  function present() {
    const [u,v] = local(player.x,player.z), [u0,v0,u1,v1] = walls.chamber;
    return u > u0 && u < u1 && v > v0 && v < v1;
  }
  const onFloor = () => player.y < floor+.5;

  // ---------- the areas: logs, ring and wall ----------

  const sideOf = () => local(player.x,player.z)[1] >= 0 ? 0 : 1;
  function launchLog(i) {
    const m = moves.drift, r = rests[i], s = r.u < 0 ? 1 : -1, log = logs[i];
    Object.assign(log,{live:true,struck:new Set(),run:0,lane:r.v,way:s,from0:-s*m.span,bell:0});
    log.gap = () => Math.abs(boss.logs[i].x-boss.x)+Math.max(0,Math.abs(boss.logs[i].z-boss.z)-m.width/2);
    boss.events.push({kind:'launch',i});
  }
  function stepLog(i) {
    const m = moves.drift, log = logs[i], view = boss.logs[i], r = rests[i];
    if (!log.live) {
      // Back to where it floats, unless it is being readied.
      if (boss.state === 'drift' && boss.t <= m.warn && boss.lane === i) return;
      view.x += (cx+r.u-view.x)*.02;
      view.z += (cz-r.v-view.z)*.02;
      view.turn += near(r.turn,view.turn)*.02;
      view.shake = 0;
      return;
    }
    const u = log.from0+log.way*Math.min(log.run,2*m.span), z = cz-log.lane, y = floor+.35;
    view.x = cx+u;
    view.z = z;
    view.turn = Math.PI/2;
    aim(log,[view.x,y,z-m.width/2],[view.x,y,z+m.width/2],log.run === 0);
    log.foot = [view.x,player.y,player.z];
    log.run += m.speed/60;
    log.ticks = (log.ticks ?? 0)+1;
    while (log.bell < 3 && log.ticks >= m.bells[log.bell]) {
      boss.events.push({kind:'bell',i:log.bell});
      boss.bells[log.bell].swing = .16;
      if (++log.bell === 3) next = 'ring';
    }
    if (log.run > 2*m.span+m.speed/60) {
      log.live = false;
      log.ticks = 0;
      // It floats on beyond the floor and stays on that side.
      rests[i].u = -rests[i].u;
      rests[i].turn = Math.PI-rests[i].turn;
    }
  }
  function stepRing() {
    const m = moves.ring;
    if (!ring.live) return;
    ring.radius += m.speed/60;
    const way = Math.atan2(player.x-ring.cx,player.z-ring.cz), at = r => [ring.cx+Math.sin(way)*r,floor,ring.cz+Math.cos(way)*r];
    const a = at(ring.radius-m.speed/60), b = at(ring.radius);
    ring.from = [a,[a[0],floor+.5,a[2]]];
    ring.to = [b,[b[0],floor+.5,b[2]]];
    ring.foot = at(Math.max(0,ring.radius-2));
    ring.gap = () => Math.abs(ring.radius-Math.hypot(boss.x-ring.cx,boss.z-ring.cz));
    if (ring.radius > m.most) ring.live = false;
  }
  function stepWall() {
    const m = moves.flow;
    if (!wall.live) return;
    const {axis,way,edge} = wall, [pu,pv] = local(player.x,player.z), at = edge-way*wall.run, across = axis ? pu : pv;
    const travel = 2*(axis ? m.edges[1] : m.edges[0]), inside = Math.abs(across) <= (axis ? 18 : 20.8);
    const make = s => {
      const [u,v] = axis ? [across,s] : [s,across];
      return [cx+u,floor,cz-v];
    };
    const a = make(at+way*m.speed/60), b = make(at);
    wall.from = [a,[a[0],floor+m.high,a[2]]];
    wall.to = inside ? [b,[b[0],floor+m.high,b[2]]] : [[b[0],-99,b[2]],[b[0],-99,b[2]]];
    wall.foot = make(at+way*1.2).map((v,i) => i === 1 ? player.y : v);
    wall.at = at;
    wall.gap = () => { const [bu,bv] = local(boss.x,boss.z); return Math.abs((axis ? bv : bu)-at); };
    wall.run += m.speed/60;
    if (wall.run > travel) wall.live = false;
  }

  // ---------- acts ----------

  // Chooses what comes next, or walks and turns to the hero.
  function ready() {
    const d = gapTo(), b = bearing(), off = Math.abs(near(b,boss.yaw)), m = moves;
    const pause = postFlowPause > 0;
    if (pause) postFlowPause--;
    if (!pause && postFlowAction) {
      const action = postFlowAction;
      postFlowAction = '';
      if (action === 'travel') {
        flowAt = clock+between(m.flow.every);
        return travel();
      }
      if (action === 'charge') chargeAt = clock+300;
      return begin(action);
    }
    if (rest > 0) rest--;
    if (!postFlowAction && next === 'ring') {
      next = '';
      if (pause) postFlowAction = 'ring';
      else return begin('ring');
    }
    if (!postFlowAction && !rest && !logs.some(l => l.live)) {
      if (boss.phase === 1 && clock >= driftAt) {
        if (pause) postFlowAction = 'drift';
        else { driftAt = clock+between(m.drift.every); return begin('drift'); }
      }
      if (!postFlowAction && boss.phase === 2 && clock >= flowAt) {
        if (pause) postFlowAction = 'travel';
        else { flowAt = clock+between(m.flow.every); return travel(); }
      }
      if (!postFlowAction && boss.phase === 2 && d > m.charge.far && clock >= chargeAt && chargePathClear()) {
        if (pause) postFlowAction = 'charge';
        else { chargeAt = clock+300; return begin('charge'); }
      }
      if (!postFlowAction && off > 1.75 && d < m.sweep.range) {
        if (pause) postFlowAction = 'sweep';
        else return begin('sweep');
      }
      if (!postFlowAction && d >= m.strike.range[0] && d <= m.strike.range[1] && Math.abs(near(b-m.strike.aim,boss.yaw)) < .3) {
        if (pause) postFlowAction = 'strike';
        else return begin('strike');
      }
    }
    // Turn first when the hero is well aside, walk when he is ahead and far.
    const goal = d > spec.gap+.6 ? b : b-m.strike.aim, turn = near(goal,boss.yaw);
    if (d > spec.gap && Math.abs(turn) < .9 && off < 1.75) {
      towards(goal,spec.turn);
      advance(spec.walk);
      boss.play('walk',.25);
    } else if (Math.abs(turn) > .12 && !(off > 1.75 && d < m.sweep.range)) {
      towards(goal,spec.turn);
      boss.play(turn > 0 ? 'turnL' : 'turnR',.25);
    } else boss.play('idle',.3);
    boss.time += 1/60;
  }
  function strike() {
    const m = moves.strike;
    if (boss.t < 30) towards(bearing()-m.aim,spec.turn);
    hammer.live = within(boss.t,m.hit);
    hammer.glint = boss.t === 4 || boss.t === m.warn-12;
    if (within(boss.t,[m.path[0][0]-1,m.hit[1]+1])) aim(hammer,...hammerAt(),false);
    hammer.sign = point(-1.9,2.7,2.1);
    hammer.foot = point(-1.2,0,3.12);
    boss.time = boss.t/60;
    if (boss.t >= m.length) settle();
  }
  function sweep() {
    const m = moves.sweep;
    hammer.live = within(boss.t,m.hit);
    hammer.glint = boss.t === 4 || boss.t === m.warn-12;
    if (within(boss.t,[m.path[0][0],m.hit[1]+1])) aim(hammer,...hammerAt(),boss.t === m.path[0][0]);
    hammer.sign = point(-2.4,1.3,2.5);
    hammer.foot = [boss.x,boss.y,boss.z];
    boss.time = boss.t/60;
    if (boss.t >= m.length) {
      // The clip has turned it round: the rules take the turn over and the picture starts the next clip at once.
      boss.yaw += m.turn.at(-1)[1];
      boss.pyaw = boss.yaw;
      settle();
      boss.play('idle',0,true);
    }
  }
  function drift() {
    const m = moves.drift;
    for (let i = 0; i < 3; i++) boss.bells[i].swing = Math.max(boss.bells[i].swing,.05*Math.min(1,boss.t/m.warn));
    if (boss.t === 1) {
      boss.lane = sideOf();
      const r = rests[boss.lane], yaw = r.u < 0 ? Math.PI/2 : -Math.PI/2;
      boss.driftStart = [cx+(r.u < 0 ? -m.span : m.span),cz-r.v,yaw];
    }
    if (boss.t < m.warn) {
      const i = boss.lane, view = boss.logs[i], r = rests[i], k = boss.t/m.warn, start = cx+(r.u < 0 ? -m.span : m.span);
      // The log on the hero's side drifts to the end of its lane, turns across it and shakes.
      view.x = cx+r.u+(start-cx-r.u)*Math.min(1,k*1.3);
      view.turn = r.turn+near(Math.PI/2,r.turn)*Math.min(1,k*1.5);
      view.shake = k;
    }
    if (boss.t === m.warn) launchLog(boss.lane);
    boss.time = boss.t/60;
    if (boss.t >= m.length) settle();
  }
  function ringing() {
    const m = moves.ring;
    if (boss.t === m.warn) {
      Object.assign(ring,{live:true,struck:new Set(),radius:0,cx:boss.x,cz:boss.z});
      boss.events.push({kind:'slam'});
    }
    boss.time = boss.t/60;
    if (boss.t >= m.length) settle();
  }
  // To its place by the upstream edge, on the middle line and 4–6 m in, without standing in the hero's way.
  function travel() {
    const m = moves.flow, sides = [[1,0],[-1,0],[0,1],[0,-1]], [bu,bv] = local(boss.x,boss.z);
    const spot = ([su,sv]) => [su*(m.edges[0]-m.inset),sv*(m.edges[1]-m.inset)];
    const sorted = sides.map(s => ({s,far:Math.hypot(spot(s)[0]-bu,spot(s)[1]-bv)})).sort((a,b) => a.far-b.far);
    const {s} = sorted[Math.floor(random()*2)];
    boss.side = s;
    const [gu,gv] = spot(s);
    boss.goal = [cx+gu,cz-gv];
    enter('travel');
    boss.play('stride',.25,true);
  }
  function travelling() {
    const [gx,gz] = boss.goal, d = Math.hypot(gx-boss.x,gz-boss.z), way = Math.atan2(gx-boss.x,gz-boss.z);
    if (d > .2) {
      towards(way,4);
      const speed = Math.min(spec.stride,d*60);
      boss.x += Math.sin(boss.yaw)*Math.min(speed/60,d)*Math.max(0,Math.cos(near(way,boss.yaw)));
      boss.z += Math.cos(boss.yaw)*Math.min(speed/60,d)*Math.max(0,Math.cos(near(way,boss.yaw)));
      boss.time += 1/60;
      return;
    }
    // Faces across the floor, with the edge behind it.
    const [su,sv] = boss.side, across = Math.atan2(-su,sv);
    if (Math.abs(towards(across,2)) > .02) { boss.play('turnL',.2); boss.time += 1/60; return; }
    boss.yaw = across;
    begin('flow');
  }
  function flowing() {
    const m = moves.flow, [su,sv] = boss.side, t = boss.t;
    // The brace is drawn out over the whole warning and speeds up into the push.
    boss.time = t < m.warn ? 1.5*Math.pow(t/m.warn,1.6) : 1.5+(t-m.warn)/60;
    if (t === m.warn) {
      Object.assign(wall,{live:true,struck:new Set(),run:0,axis:su === 0,way:su || sv,edge:su ? su*m.edges[0] : sv*m.edges[1]});
      boss.events.push({kind:'flow'});
    }
    if (t >= m.length) {
      postFlowPause = 121;
      settle();
      const addedPause = Math.max(0,postFlowPause-rest);
      flowAt = Math.max(flowAt+addedPause,clock+postFlowPause);
    }
  }
  function charging() {
    const m = moves.charge;
    if (boss.t < m.warn*.7) towards(bearing(),spec.turn*2.5);
    if (boss.t === m.warn) {
      boss.run = 0;
      boss.until = Math.min(m.most,gapTo()+m.past);
      charge.struck = new Set();
      enter('rush');
      boss.play('rush',.1,true);
      return rushing();
    }
    boss.time = boss.t/60;
  }
  function body() {
    return moves.charge.body.map(at => point(...at));
  }
  function rushing() {
    const m = moves.charge;
    charge.live = true;
    aim(charge,...body(),boss.t === 0);
    charge.foot = [boss.x,boss.y,boss.z];
    if (!advance(m.speed)) { charge.live = false; boss.events.push({kind:'crash'}); return reel('crash'); }
    aim(charge,...body(),false);
    boss.run += m.speed/60;
    boss.time += 1/60;
    if (boss.run >= boss.until) { charge.live = false; enter('brake'); boss.play('brake',.1,true); }
  }
  function braking() {
    const {way,length} = spec.brake, ahead = along(way,boss.t)-along(way,boss.t-1);
    if (ahead > 0) advance(ahead*60);
    boss.time = boss.t/60;
    if (boss.t >= length) settle();
  }
  function reeling() {
    const s = spec.staggers[boss.state === 'crash' ? 'crash' : 'parried'];
    boss.time = boss.t/60;
    if (boss.t >= s.length) settle();
  }
  function shifting() {
    const s = spec.shift, [a,b] = s.rise;
    boss.time = boss.t/60;
    if (boss.t === s.slam) { boss.events.push({kind:'phase',x:boss.x,y:boss.y,z:boss.z},{kind:'slam'},{kind:'bell',i:2}); for (const bell of boss.bells) bell.swing = .2; }
    boss.water = waters[0]+(waters[1]-waters[0])*clamp((boss.t-a)/(b-a),0,1);
    if (boss.t >= s.length) {
      boss.phase = 2;
      flowAt = clock+240;
      chargeAt = clock+120;
      settle();
    }
  }
  const acts = {
    wake() { boss.time = boss.t/60; if (boss.t >= spec.wakes.length) settle(); },
    ready, strike, sweep, drift, ring:ringing, travel:travelling, flow:flowing, charge:charging, rush:rushing, brake:braking,
    staggered:reeling, crash:reeling, shift:shifting,
    calm() { boss.play('idle',.4); boss.time += 1/60; if (!player.down) settle(); },
    dead() { boss.time = boss.t/60; if (boss.t >= spec.death.length && !boss.gone) { boss.gone = true; boss.events.push({kind:'gone'}); } },
    sleep() {
      boss.time += 1/60;
      const [u,v] = local(player.x,player.z);
      if (!player.down && Math.hypot(u,v) < spec.wake && onFloor()) rouse();
    }
  };
  function was() { boss.px = boss.x; boss.py = boss.y; boss.pz = boss.z; boss.pyaw = boss.yaw; }
  function step() {
    clock++;
    was();
    hammer.glint = false;
    if (boss.gone) return;
    // Left the chamber or fallen: back to sleep and whole again, once the hero is gone.
    if (boss.fighting && !present()) return reset();
    if (boss.fighting && player.down && boss.state !== 'shift') {
      for (const s of strikers) s.live = false;
      next = '';
      if (boss.state !== 'calm') enter('calm');
    }
    boss.t++;
    acts[boss.state]();
    for (let i = 0; i < logs.length; i++) stepLog(i);
    stepRing();
    stepWall();
    for (const b of boss.bells) { b.swing *= .9975; b.phase += 1.4/60; }
    shape();
  }
  reset();
  return {boss,player,strikers,
    get engaged() { return boss.fighting && present(); },
    // How far the player has to move to be out of the body: written into `out`, true when he has to.
    pushed(out) {
      if (!boss.alive || boss.state === 'travel') return false;
      const s = Math.sin(boss.yaw), c = Math.cos(boss.yaw), least = bulk.radius+player.radius;
      for (const [lx,lz] of bulk.at) {
        const x = boss.x+lx*c+lz*s, z = boss.z-lx*s+lz*c, dx = player.x-x, dz = player.z-z, far = Math.hypot(dx,dz);
        if (far >= least-.01) continue;
        const by = Math.min(least-far,.06)/(far || 1);
        out[0] = dx*by;
        out[1] = dz*by;
        return true;
      }
      return false;
    },
    reset};
}
