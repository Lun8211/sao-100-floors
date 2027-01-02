import test from 'node:test';
import assert from 'node:assert/strict';
import {createBoss, readRecord, writeRecord} from '../docs/demos/floor-024/boss.js';
import {floor, platform, waters, toMap} from '../docs/demos/floor-024/chamber-plan.js';
import {guardian} from '../docs/demos/floor-024/combat-data.js';
import {drawBossEffects} from '../docs/demos/floor-024/boss-effects.js';
import {sweep} from '../docs/demos/floor-024/hit.js';

const [cx,cy] = toMap([0,0]), cz = -cy;
const memory = () => {
  const data = new Map();
  const store = {sets:0,getItem:key => data.has(key) ? data.get(key) : null,
    setItem:(key,value) => { store.sets++; data.set(key,value); }};
  return store;
};

test('save record is unread first and becomes first-win only once', () => {
  const store = memory();
  assert.equal(readRecord(store).beaten,false);
  assert.equal(writeRecord(store),true);
  assert.equal(readRecord(store).beaten,true);
  assert.equal(store.getItem('floor-024:combat'),'{"version":1,"bellback":true,"kills":1}');
  assert.equal(writeRecord(store),true);
  assert.equal(store.getItem('floor-024:combat'),'{"version":1,"bellback":true,"kills":1}');

  const bad = memory();
  bad.setItem('floor-024:combat','{"version":9,"bellback":true}');
  assert.equal(readRecord(bad).beaten,false);
  assert.equal(readRecord(bad).kept,false);
});

test('winning keeps other combat save fields such as channel', () => {
  const store = memory();
  store.setItem('floor-024:combat','{"version":1,"channel":true}');
  assert.equal(writeRecord(store),true);
  assert.deepEqual(JSON.parse(store.getItem('floor-024:combat')),{
    version:1,
    channel:true,
    bellback:true,
    kills:1
  });
});

test('boss wakes in the arena and has two phases at half health', () => {
  const rules = createBoss({random:()=>0});
  const {boss,player} = rules;
  Object.assign(player,{x:0,y:floor,z:-2990,radius:.3,down:false});

  boss.step();
  assert.equal(boss.state,'wake');
  boss.hurt(1);
  assert.equal(boss.state,'wake');

  boss.hurt(44999);
  assert.equal(boss.phase,1);
  boss.hurt(1);
  assert.equal(boss.phase,1);
  assert.equal(boss.health,45000);
  assert.equal(boss.state,'shift');
  assert.ok(boss.events.some(e => e.kind==='cue' && e.attack==='shift' && e.ms===4000));
  boss.step();
  assert.ok(boss.drainEvents().some(e=>e.kind==='cue'&&e.attack==='shift'));
  for(let i=0;i<239;i++) boss.step();
  assert.equal(boss.phase,2);
  assert.equal(boss.water,waters[1]);
});

test('retreat and explicit reset restore sleep, full health and initial water', () => {
  const rules = createBoss({random:()=>0});
  const {boss,player} = rules;
  Object.assign(player,{x:0,y:floor,z:0,radius:.3,down:false});
  boss.hurt(1);
  assert.notEqual(boss.state,'sleep');

  Object.assign(player,{x:-100,y:floor,z:-100,down:false});
  boss.step();
  assert.equal(boss.state,'sleep');
  assert.equal(boss.health,90000);
  assert.equal(boss.phase,1);
  assert.equal(boss.water,waters[0]);

  Object.assign(player,{x:cx,y:floor,z:cz,radius:.3,down:false});
  boss.hurt(1);
  player.down=true;
  boss.step();
  assert.equal(boss.state,'calm');
  player.down=false;
  rules.reset();
  assert.equal(boss.state,'sleep');
  assert.equal(boss.health,90000);
  assert.equal(boss.phase,1);
  assert.equal(boss.water,waters[0]);
  Object.assign(player,{x:cx,y:floor,z:cz,radius:.3,down:false});
  boss.step();
  assert.equal(boss.state,'wake','the reset encounter can begin again');
});

test('hurt between steps keeps won and writes the first win once', () => {
  const store = memory();
  const rules = createBoss({random:()=>0});
  const {boss,player} = rules;
  Object.assign(player,{x:0,y:floor,z:-2990,radius:.3,down:false});
  boss.step();
  assert.equal(boss.state,'wake');

  boss.hurt(90000);
  assert.equal(boss.events.filter(e => e.kind==='won').length,1);
  boss.step();
  const delivered=boss.drainEvents();
  assert.equal(delivered.filter(e=>e.kind==='won').length,1);
  for (const e of delivered) if (e.kind==='won') writeRecord(store);

  assert.equal(readRecord(store).beaten,true);
  assert.equal(store.sets,1);
  boss.step();
  assert.equal(store.sets,1);
  assert.equal(readRecord(store).beaten,true);
  const reentered = readRecord(store).beaten ? null : createBoss({random:()=>0});
  assert.equal(reentered,null,'a recorded first win keeps the guardian absent on re-entry');
});

test('attack warning and hit steps come from the same combat data', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(guardian.moves).map(([name,m])=>[name,{warn:m.warn,length:m.length}])),
    {
      strike:{warn:54,length:144},
      sweep:{warn:66,length:156},
      drift:{warn:96,length:180},
      ring:{warn:108,length:186},
      flow:{warn:270,length:360},
      charge:{warn:72,length:72}
    }
  );
});

function encounter(name,phase=1,side=null) {
  const rules = createBoss({random:()=>0}), {boss,player,strikers} = rules;
  Object.assign(boss,{x:cx,y:floor,z:cz,yaw:0,phase,state:name,t:0,side});
  Object.assign(player,{x:cx,y:floor,z:cz,radius:.3,down:false});
  if(name==='drift') player.z=cz-9;
  if(name==='charge') player.x=cx+10;
  const id = {strike:'bellback-hammer',sweep:'bellback-hammer',drift:'log-north',ring:'bellback-ring',flow:'bellback-flow',charge:'bellback-body'}[name];
  return {rules,boss,player,striker:strikers.find(s=>s.id===id)};
}

function contactAt(blade,reach,x,z) {
  const target = {id:'player',capsules:[{a:[x,floor+.3,z],b:[x,floor+1.6,z],radius:.3}]};
  return sweep(blade,[target],new Set(),reach).length>0;
}

function contactPoint(striker) {
  const ends = [striker.blade(0),striker.blade(1)];
  for(const blade of ends) for(let j=0;j<=8;j++) {
    const k=j/8, x=blade[0][0]+(blade[1][0]-blade[0][0])*k, z=blade[0][2]+(blade[1][2]-blade[0][2])*k;
    for(const dx of [0,-.2,.2]) for(const dz of [0,-.2,.2]) if(contactAt(striker.blade,striker.reach,x+dx,z+dz)) return [x+dx,z+dz];
  }
  return null;
}

const attackCases = [
  ['strike',1],['sweep',1],['drift',1],['ring',1],['flow',2],['charge',2]
];
for(const [name,phase] of attackCases) test(`${name}: cue, first live step, and in-range versus out-of-range hit`,()=>{
  const {boss,striker} = encounter(name,phase,name==='flow'?[1,0]:null), warn=guardian.moves[name].warn;
  let firstLive=0, hitAt=null, liveBlade=null;
  const maxSteps=name==='drift'?420:name==='ring'?420:name==='flow'?650:name==='charge'?180:guardian.moves[name].length;
  for(let i=1;i<=maxSteps;i++) {
    boss.step();
    if(boss.state===name&&boss.t<warn) {
      assert.equal(striker.live,false,`${name} became active during its warning at ${boss.t}`);
      assert.equal(boss.cue,guardian.moves[name].cue);
    }
    if(striker.live&&!firstLive) firstLive=i;
    if(striker.live&&!hitAt) {
      hitAt=contactPoint(striker);
      if(hitAt) {
        const from=striker.blade(0).map(p=>p.slice()), to=striker.blade(1).map(p=>p.slice());
        liveBlade=k=>from.map((p,i)=>p.map((v,j)=>v+(to[i][j]-v)*k));
      }
    }
  }
  assert.equal(firstLive,warn,`first active frame for ${name}`);
  assert.ok(hitAt,`${name} has a reachable hit volume`);
  assert.equal(contactAt(liveBlade,striker.reach,...hitAt),true);
  assert.equal(contactAt(liveBlade,striker.reach,hitAt[0]+40,hitAt[1]+40),false);
});

test('the charge strikes as far as its mark on the floor reaches, and no farther',()=>{
  for(const gap of [7.5,10,12]) {
    const {rules,boss,player,striker}=encounter('charge',2);
    Object.assign(boss,{z:cz-13});
    Object.assign(player,{x:cx,z:cz-13+gap});
    let mark=null, last=-Infinity, wide=0;
    const areas={lane:(...args)=>{ if(args[4]>0) mark=args; },ring() {},wall() {}};
    for(let i=0;i<400&&boss.state!=='brake';i++) {
      boss.step();
      drawBossEffects({...rules,rules,areas,fx:{wake() {}},time:0});
      if(!striker.live&&boss.state!=='brake') continue;
      for(const [,,z] of striker.blade(1)) last=Math.max(last,z+striker.reach);
      wide=striker.reach;
    }
    assert.equal(boss.state,'brake');
    const [x,,z,yaw,length,width]=mark;
    assert.ok(Math.abs(yaw)<1e-6&&x===cx);
    assert.ok(z+length>=last-1e-6&&z+length-last<.2,`gap ${gap}: mark ends at ${z+length}, the body strikes to ${last}`);
    assert.equal(width,2*wide);
  }
});

test('boss FX keep drift origin fixed, end claw glints at warning end, and center the flow current',()=>{
  const record=()=>({lane:[],edge:[],current:[],ring:[],wall:[],wake:[]});
  const mockAreas=calls=>Object.fromEntries(['lane','edge','current','ring','wall'].map(name=>[
    name,(...args)=>calls[name].push(args)
  ]));
  const draw=(rules,calls)=>drawBossEffects({
    ...rules,areas:mockAreas(calls),fx:{wake:(...args)=>calls.wake.push(args)},time:0
  });

  const drift=createBoss({random:()=>0}), driftCalls=record();
  Object.assign(drift.player,{x:cx,y:floor,z:cz,down:false});
  drift.boss.state='drift';
  for(let i=1;i<=guardian.moves.drift.warn;i++) {
    drift.boss.step();
    draw(drift,driftCalls);
  }
  const origin=drift.boss.driftStart[0], lane=drift.boss.lane;
  assert.ok(driftCalls.lane.length>1);
  assert.ok(driftCalls.lane.slice(0,-1).every(args=>args[0]===origin));
  assert.equal(drift.strikers.find(s=>s.id===`log-${lane===0?'north':'south'}`).from[0][0],origin);

  const strike=createBoss({random:()=>0}), strikeCalls=record();
  Object.assign(strike.player,{x:cx,y:floor,z:cz,down:false});
  strike.boss.state='strike';
  for(let i=1;i<=guardian.moves.strike.warn;i++) {
    strike.boss.step();
    draw(strike,strikeCalls);
  }
  const glints=strikeCalls.edge.filter(args=>args[3]===guardian.moves.strike.reach);
  assert.ok(glints.some(args=>args[4]>0&&args[4]<=1));
  assert.equal(glints.at(-1)[4],0);

  const flow=createBoss({random:()=>0}), flowCalls=record();
  Object.assign(flow.player,{x:cx,y:floor,z:cz,down:false});
  flow.boss.x=cx+13;
  flow.boss.state='flow';
  flow.boss.phase=2;
  flow.boss.side=[1,0];
  for(let i=1;i<=guardian.moves.flow.warn;i++) {
    flow.boss.step();
    draw(flow,flowCalls);
  }
  assert.ok(flowCalls.current.some(args=>args[6]>0));
  assert.ok(flowCalls.current.every(args=>args[0]===cx&&args[2]===cz));
  assert.notEqual(flow.boss.x,cx,'the flow warning occurs while the guardian stands upstream');
  assert.equal(flow.strikers.at(-1).live,true);
});

test('a parried claw strike reels for the specified stagger duration',()=>{
  const {boss,striker}=encounter('strike');
  for(let i=0;i<guardian.moves.strike.warn;i++) boss.step();
  assert.equal(striker.live,true);
  striker.parried();
  assert.equal(boss.state,'staggered');
  assert.ok(boss.events.some(e=>e.kind==='reel'));
  boss.step();
  assert.equal(boss.drainEvents().filter(e=>e.kind==='reel').length,1);
  const length=guardian.staggers.parried.length;
  for(let i=0;i<length-2;i++) boss.step();
  assert.equal(boss.state,'staggered');
  boss.step();
  assert.equal(boss.state,'ready');
});

test('drift logs strike bells 1, 2, 3 before the ring begins',()=>{
  const {boss}=encounter('drift');
  const order=[];
  for(let i=0;i<600&&boss.state!=='ring';i++) {
    boss.step();
    for(const e of boss.drainEvents()) if(e.kind==='bell') order.push(e.i);
  }
  assert.deepEqual(order,[0,1,2]);
  assert.equal(boss.state,'ring');
});

test('active area gaps are measured from the boss and subtract drift length along z',()=>{
  const drift=encounter('drift');
  for(let i=0;i<guardian.moves.drift.warn;i++) drift.boss.step();
  const log=drift.striker;
  assert.equal(log.live,true);
  const expectedLog=Math.abs(drift.boss.logs[0].x-drift.boss.x)
    +Math.max(0,Math.abs(drift.boss.logs[0].z-drift.boss.z)-guardian.moves.drift.width/2);
  assert.equal(log.gap(),expectedLog);
  const playerGap=log.gap();
  Object.assign(drift.player,{x:cx+20,z:cz+20});
  assert.equal(log.gap(),playerGap,'moving the hero does not change the boss clearance');

  const ring=encounter('ring');
  for(let i=0;i<guardian.moves.ring.warn;i++) ring.boss.step();
  assert.equal(ring.striker.live,true);
  assert.equal(ring.striker.gap(),Math.abs(ring.striker.radius-Math.hypot(ring.boss.x-ring.striker.cx,ring.boss.z-ring.striker.cz)));

  const flow=encounter('flow',2,[1,0]);
  for(let i=0;i<guardian.moves.flow.warn;i++) flow.boss.step();
  assert.equal(flow.striker.live,true);
  const [bu,bv]=[flow.boss.x-cx,-flow.boss.z-cy];
  assert.equal(flow.striker.gap(),Math.abs(bu-flow.striker.at));
  assert.equal(bv,0);
});

const flowSides=[[1,0],[-1,0],[0,1],[0,-1]];
for(const side of flowSides) test(`flow telegraph and wave direction ${side}`,()=>{
  const {boss,striker}=encounter('flow',2,side);
  for(let i=0;i<guardian.moves.flow.warn;i++) boss.step();
  assert.equal(striker.live,true);
  assert.equal(striker.axis,side[0]===0);
  assert.equal(striker.way,side[0]||side[1]);
  assert.equal(striker.edge,side[0]?side[0]*guardian.moves.flow.edges[0]:side[1]*guardian.moves.flow.edges[1]);
});

test('flow recoil gives 120 attack-free steps before charge can warn',()=>{
  const {boss,player}=encounter('flow',2,[1,0]);
  Object.assign(player,{x:cx+10,y:floor,z:cz,radius:.3,down:false});
  boss.t=guardian.moves.flow.length-1;
  boss.step();
  assert.equal(boss.state,'ready');
  boss.drainEvents();
  for(let i=0;i<120;i++) {
    assert.equal(boss.opening,true,`flow recoil step ${i+1} is not safe`);
    boss.step();
    assert.ok(!boss.drainEvents().some(e=>e.kind==='cue'&&e.attack==='charge'),
      `charge warning began during recoil step ${i+1}`);
  }
  assert.notEqual(boss.state,'charge','charge warning must wait for all 120 recoil steps');
});

test('flow cadence never starts the next travel before its original interval',()=>{
  for(const seed of [0,.5,.99]) {
    const rules=createBoss({random:()=>seed}),{boss,player}=rules;
    Object.assign(boss,{x:cx,y:floor,z:cz,yaw:0,phase:2,state:'shift',t:guardian.shift.length-1,
      health:guardian.health/2,water:waters[1]});
    Object.assign(player,{x:cx+10,y:floor,z:cz,radius:.3,down:false});
    const starts=[];
    let previous=boss.state;
    for(let step=1;step<=5000&&starts.length<2;step++) {
      boss.step();
      if(boss.state==='travel'&&previous!=='travel') starts.push(step);
      previous=boss.state;
    }
    assert.equal(starts.length,2,`seed ${seed}: two second-phase travel starts should occur`);
    const interval=Math.round(guardian.moves.flow.every[0]
      +(guardian.moves.flow.every[1]-guardian.moves.flow.every[0])*seed);
    assert.ok(starts[1]-starts[0]>=interval,
      `seed ${seed}: travel interval ${starts[1]-starts[0]} must preserve ${interval}`);
  }
});

test('boss does not charge a hero on refuge or rush into an immediate crash',()=>{
  const rules=createBoss({random:()=>.5}),{boss,player}=rules;
  const [u,v]=toMap([24,0]);
  Object.assign(boss,{phase:2,state:'ready'});
  Object.assign(player,{x:u,y:platform,z:-v,radius:.3,down:false});
  let charges=0,rushes=0,stationaryCrashes=0,previous=boss.state;
  for(let i=0;i<3600;i++) {
    const before=[boss.x,boss.z];
    boss.step();
    if(boss.events.some(e=>e.kind==='cue'&&e.attack==='charge')) charges++;
    if(previous!=='rush'&&boss.state==='rush') rushes++;
    if(boss.events.some(e=>e.kind==='crash')&&boss.x===before[0]&&boss.z===before[1]) stationaryCrashes++;
    boss.drainEvents();
    previous=boss.state;
  }
  assert.ok(charges<=rushes,`charge warnings (${charges}) must not outnumber rushes (${rushes})`);
  assert.equal(stationaryCrashes,0,'a blocked charge must be avoided rather than causing a stationary crash');
});

function walkable(u,v) {
  return Math.hypot(u,v)<=18 || Math.abs(u)<=6&&Math.abs(v)<=24 || Math.abs(u)>=14.8&&Math.abs(u)<=18&&Math.abs(v)<=4;
}
function escapeDistances(side) {
  const cells=new Map(), key=(u,v)=>`${u},${v}`;
  for(let u=-24;u<=24;u+=.5) for(let v=-24;v<=24;v+=.5) {
    if(!walkable(u,v)) continue;
    const bossAt=side[0]?[side[0]*13,0]:[0,side[1]*16];
    if(Math.hypot(u-bossAt[0],v-bossAt[1])<2) continue;
    cells.set(key(u,v),{u,v,distance:Infinity,done:false});
  }
  const goals=[];
  for(let u=-6;u<=6;u+=.5) goals.push([u,20.5],[u,-20.5]);
  for(let v=-4;v<=4;v+=.5) goals.push([15,v],[-15,v]);
  for(const [u,v] of goals) { const g=cells.get(key(u,v)); if(g) g.distance=0; }
  for(;;) {
    let node=null;
    for(const c of cells.values()) if(!c.done&&Number.isFinite(c.distance)&&(!node||c.distance<node.distance)) node=c;
    if(!node) break;
    node.done=true;
    for(const [du,dv] of [[.5,0],[-.5,0],[0,.5],[0,-.5],[.5,.5],[.5,-.5],[-.5,.5],[-.5,-.5]]) {
      const next=cells.get(key(node.u+du,node.v+dv));
      if(next&&!next.done) next.distance=Math.min(next.distance,node.distance+Math.hypot(du,dv));
    }
  }
  return [...cells.values()];
}

test('flow escape is possible from every 0.5 m arena point in all four directions',()=>{
  const failed=[];
  for(const side of flowSides) {
    const axis=side[0]===0, way=side[0]||side[1], edge=axis?guardian.moves.flow.edges[1]:guardian.moves.flow.edges[0];
    for(const p of escapeDistances(side)) {
      const coordinate=axis?p.v:p.u;
      const deadline=guardian.moves.flow.warn/60+Math.max(0,(edge-way*coordinate)/guardian.moves.flow.speed);
      if(p.distance/2.8>deadline+1e-9) failed.push({side,u:p.u,v:p.v,need:+(p.distance/2.8).toFixed(3),have:+deadline.toFixed(3)});
    }
  }
  const summary=flowSides.map(side=>{
    const rows=failed.filter(f=>f.side===side);
    return {side,failed:rows.length,worst:rows.sort((a,b)=>(b.need-b.have)-(a.need-a.have))[0]??null};
  }).filter(r=>r.failed);
  assert.deepEqual(summary,[],'unreachable grid samples: '+JSON.stringify(summary));
});

test('every rolling ten-second window has a two-second safe attack opening',()=>{
  const failed=[];
  for(const initial of ['sleep','shift']) {
    const rules=createBoss({random:()=>0}),{boss,player}=rules;
    Object.assign(boss,{x:cx,y:floor,z:cz,yaw:0,phase:1,state:initial,t:0,
      health:initial==='shift'?guardian.health/2:guardian.health,water:waters[0]});
    Object.assign(player,{x:cx+3.4,y:floor,z:cz,radius:.3,down:false});
    if(initial==='sleep') {
      boss.step();
      for(let i=0;i<guardian.wakes.length;i++) boss.step();
      boss.phase=1;
    }
    const before=initial==='shift'?guardian.shift.length:0, samples=[];
    for(let i=0;i<before+1800;i++) {
      boss.step();
      if(i>=before) {
        const moving = boss.phase===2 && (
          boss.state==='travel'
          || ['walk','stride','turnL','turnR'].includes(boss.clip)
        );
        samples.push(moving || boss.opening);
      }
    }
    for(let start=0;start+600<=samples.length;start+=30) {
      let run=0,longest=0;
      for(const open of samples.slice(start,start+600)) { run=open?run+1:0; longest=Math.max(longest,run); }
      if(longest<120) failed.push({initial,start,longest});
    }
  }
  const summary=['sleep','shift'].map(initial=>{
    const rows=failed.filter(f=>f.initial===initial);
    return {initial,failed:rows.length,worst:rows.sort((a,b)=>a.longest-b.longest)[0]??null};
  }).filter(r=>r.failed);
  assert.deepEqual(summary,[],'unsafe ten-second windows: '+JSON.stringify(summary));
});
