// ai_assisted: true · human_reviewed: true
// Seconds in the stereo field reel. All sources share one decode per world.
export const SHORE = {
  gull:[.1,3.49], yard:[3.69,3.66], insects:[7.45,3.65], birds:[11.2,3.69],
  flock:[14.99,2.24], finch:[17.33,1.53], logs:[18.96,4.5], hull:[23.56,3.8],
  cups:[27.46,5.35], sweep:[32.91,.89], stones:[33.9,3.89], flume:[37.89,8.81]
};

// Location accents alternate, rather than stacking a full mix per landmark.
const profiles={
  port:['hull','gull'], village:['yard','logs'], farm:['yard','finch'],
  forest:['birds','finch'], meadow:['insects','birds'], ridge:['gull','stones'],
  mine:['drip','stones'], forge:['iron','quench'], ruin:['stones','timber'],
  market:['market','cups'], mill:['timber','cable'], camp:['logs','timber'],
  lock:['chain','pull'], salt:['grit','drip'], chapel:['finch','timber'],
  marsh:['insects','drip'], tower:['cable','gull'], basin:['flume','gull']
};
const byType={
  farm:'farm', chapel:'chapel', charcoal:'camp', ruins:'ruin', windmill:'mill',
  stones:'ridge',tower:'tower',shepherd:'farm',quarry:'mine',workshop:'forge',
  stilts:'marsh',reedhut:'marsh',orchard:'forest',apiary:'meadow',
  lighthouse:'tower',fishing:'port',graves:'chapel',camp:'camp',fort:'lock',
  hamlet:'village',sawmill:'mill',inn:'market',barrow:'mine',lookout:'ridge',
  shrine:'chapel',mine:'mine',warcamp:'camp',dock:'port',beacon:'camp',
  tidestation:'lock',cable:'mill'
};
const byId={
  market:'market',plaza:'market',saltworks:'salt',cave:'mine',pinevale:'forest',
  hunters:'forest',saltinn:'market',lakewatch:'basin',oldsluice:'lock',
  quenchyard:'forge',windgap:'mill',brinehold:'port',saltledge:'village',
  crustflat:'salt',rivet_hollow:'mine',quench_vault:'forge',fen:'marsh',
  cliffline:'ridge',anchorpost:'lock',labyrinth:'lock',west_bazaar:'market',
  nw_ruins:'ruin',reef_cove:'port',windmill_town:'mill',se_lighthouse:'tower',
  south_atolls:'port',training_grounds:'camp',disc_east:'meadow',disc_west:'forest',
  disc_gorge:'ridge',belltower:'market',smithy:'forge',cableway_w:'mill'
};
export function profile(id,type) { return byId[id] || byType[type]; }
export function doppler(velocity) {
  return 343/(343+Math.max(-28,Math.min(28,velocity)));
}
export function nearestFlows(flows,p) {
  let one,two,a=38**2,b=a;
  for(const f of flows) {
    const d=(f.x-p.x)**2+(f.y-p.y)**2+(f.z-p.z)**2;
    if(d<a) { two=one;b=a;one=f;a=d; }
    else if(d<b) { two=f;b=d; }
  }
  return [one,two];
}
export function outlets(scene) {
  if(scene.audioOutlets) return scene.audioOutlets;
  const spray=scene.spray, r=spray?.rotation.y || 0;
  const sin=Math.sin(r),cos=Math.cos(r);
  return scene.audioOutlets=scene.lib.outlets.map(({centre:[x,y,z],width},i)=>({
    x:scene.at[0]+x*cos+z*sin,y,z:scene.at[1]+z*cos-x*sin,width,i
  }));
}

export function roomFor(zone,inside,roof,depth) {
  if(depth>.14) return 'submerged';
  if(inside || zone==='disc_saltmine' || zone==='disc_ambermine') return 'cave';
  if(roof) return 'roof';
  if(zone==='disc_market'||zone==='west_bazaar'||zone==='disc_saltersrow') return 'lane';
  return 'open';
}
export const rooms={
  // early return, far return, reflection time, damping, ambient low-pass
  open:[.13,.025,.125,4800,20000], lane:[.24,.18,.061,4400,18000],
  roof:[.21,.1,.043,2900,7600], cave:[.44,.45,.145,2650,14000],
  submerged:[.08,.04,.077,950,680]
};

// Coordinates in the actor lists describe feet. Birds, pulleys and tools
// should sound above those coordinates. Water outlets already have world Y.
const heightByKey={gull:10,birds:5,finch:3,flock:4,market:1.5,cups:1,
  iron:.94,quench:.85,cable:1.8,strap:1.4,hem:1,fold:1.25,snarl:1.1};

export class Shoreline {
  constructor(space,blocked,locate,field) {
    this.field=field;
    this.space=space; this.blocked=blocked; this.locate=locate;
    this.slots=new Map();
    this.people=new WeakMap();
    this.cages=new WeakMap();
    this.cycle=0;
  }

  clear() {
    for(const id of this.slots.keys()) this.space.stop(id);
    this.slots.clear();
    this.kind=null;
    this.flush=null;
    this.flushAt=0;
    this.dripAt=0;
  }

  // The eight ambient slots are independent of enemy telegraphs and UI.
  // Resolve occlusion only for audible voices, at most five times per second.
  point(id,key,q,radius,volume,interval,rate=1,loop=false) {
    const {space:s,p,camera,now}=this;
    if(!q) return;
    const dx=q.x-p.x,dz=q.z-p.z,dy=(q.y??q.elev??p.y)-p.y;
    const d2=dx*dx+dz*dz+dy*dy;
    if(d2>=radius*radius) return;
    let v=s.active.get(id);
    if(v && v.key!==key && loop) { s.stop(id); s.next[id]=0; v=null; }
    if(!v) {
      if(this.slots.size>=8 && !this.slots.has(id)) return;
      v=s.play(id,key,volume,interval,true,rate,loop);
      if(!v) return;
      this.slots.set(id,v);
    }
    v.seen=this.cycle;
    if(!(now<v.nextWall)) {
      v.wall=this.blocked(p,q,s.grid);
      v.nextWall=now+.22;
    }
    const d=Math.sqrt(d2), pos=this.locate(p,q,camera,v.wall,
      id==='nearStep' || id==='hooves' ? 0 : heightByKey[key] ?? 0);
    const shade=(this.roof && !this.inside ? .35:1)*(v.wall ? .38:1);
    s.point(v,pos,shade*(1-d/radius)**1.6,v.wall?1300:18500/(1+.065*d));
    if(loop && v.rate!==rate) { v.src.playbackRate.setTargetAtTime(rate,now,.095); v.rate=rate; }
    return v;
  }
  tick(w,places,wind,rain,inside,roof) {
    const {space:s}=this, p=w.playerPos,now=s.ctx.currentTime;
    this.p=p; this.camera=w.camera; this.now=now; this.roof=roof;this.inside=inside;
    this.cycle++;
    const zone=w.currentSurface.zone||'',site=zone.startsWith('disc_') ? w.disc?.places?.get(zone.slice(5)) : null;
    const kind=profile(site?.id || zone,site?.type);
    if(kind!==this.kind) {
      s.stop('district');s.next.district=0;this.kind=kind;this.turn=0;
    }
    if(!this.falls && w.disc?.ready) this.falls=(this.field.meta?.falls||[]).map(f=>({x:f.x,y:f.y1,z:f.z}));
    const world=w.disc?.placer?.scenes, salt=world?.saltworks;
    if(salt?.lib?.outlets?.length && salt.at) {
      const [a,b]=nearestFlows(outlets(salt),p);
      if(a) this.point('poolA','flume',a,38,.66,0,.97+.031*(a.i%4),true);
      if(b) this.point('poolB','flume',b,30,.39,0,.84+.029*(b.i%4),true);
    }
    let fall,closest=65**2;
    for(const f of this.falls || []) {
      const d=(f.x-p.x)**2+(f.z-p.z)**2+(f.y-p.y)**2;
      if(d<closest) { closest=d; fall=f; }
    }
    if(fall) this.point('falls','flume',fall,65,.74,0,.76,true);
    let cage,near=56;
    for(const obj of w.animRefs?.cages||[]) {
      const q=obj.position,d=Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z);
      const last=this.cages.get(obj);
      this.cages.set(obj,{d,t:now});
      if(!last || d>=near || now<=last.t || now-last.t>.5 || w.ridingCage?.cage===obj) continue;
      const velocity=(d-last.d)/(now-last.t);
      if(Math.abs(velocity)>.65) { near=d;cage=q;this.rate=doppler(velocity); }
    }
    if(cage) this.point('pulley','cable',cage,56,.47,0,this.rate,true);
    if(kind) {
      const pair=profiles[kind],key=pair[this.turn%2];
      const origin=site||places[zone]||p;
      const q=site?.scene ? {x:site.cx,y:p.y,z:site.cz}:origin;
      const daytime=w.aincradClock?.time?.hours??12;
      const dusk=daytime<6||daytime>=19;
      const sound=dusk && (kind==='forest'||kind==='meadow')?'insects':key;
      const old=s.active.has('district');
      const v=this.point('district',sound,q,Math.max(72,(site?.r||38)*2.3),
        sound==='gull' ? .23:.36,5.8+Math.random()*5.6);
      if(!old && v) this.turn++;
      if(kind==='ridge') this.point('ridgeWire','cable',q,100,.15+wind*.005,8,.71);
      if(kind==='lock') this.point('pressure','flume',q,80,.35,0,.64,true);
      if(kind==='mine' && now>=(this.dripAt||0)) {
        this.dripAt=now+2+Math.random()*4;
        this.drop={x:p.x+10*Math.random()-5,y:p.y+1,z:p.z+10*Math.random()-5};
      }
      if(kind==='mine') this.point('drops','drip',this.drop,16,.35,2,1.1);
      if(kind==='forest' && Math.hypot(w.playerVel.x,w.playerVel.z)>7 && now>=(this.flushAt||0)) {
        this.flushAt=now+19; this.flush={x:p.x+3,y:p.y+1,z:p.z-3};
      }
      if(kind==='forest' && now<this.flushAt-16) this.point('wings','flock',this.flush,20,.4,19);
    }
    if(zone==='brinehold') {
      this.point('pier','hull',places.cableway_w,58,.28,7.8);
      this.point('cups','cups',places.west_bazaar,34,.28,9);
    }
    if(inside) this.point('stone','stones',site||places.rivet_hollow,64,.19,13,.72);
    this.actors(w);
    for(const [id,v] of this.slots) if(s.active.get(id)!==v || v.seen!==this.cycle) {
      if(s.active.get(id)===v) {
        // Let short contacts decay between footsteps instead of cutting at 10 Hz.
        if(!v.src.loop && (id==='nearStep'||id==='load'||id==='hooves'||id==='pursuit')) continue;
        s.stop(id);
      }
      this.slots.delete(id);
    }
  }
  actors(w) {
    const p=this.p;
    let nearest=19**2,who,job,jobD=14**2;
    for(const q of w.disc?.crowd?.active||[]) {
      const d=(q.wx-p.x)**2+(q.wz-p.z)**2+(q.wy-p.y)**2;
      if(q.clip==='Walk' && d<nearest) { who=q;nearest=d; }
      else if(d<jobD && q.clip!=='Idle' && q.clip!=='Walk') { job=q;jobD=d; }
    }
    if(who) {
      const q={x:who.wx,y:who.wy,z:who.wz};
      const gait=this.people.get(who) || {x:q.x,z:q.z,travel:0,t:this.now};
      const d=Math.hypot(q.x-gait.x,q.z-gait.z);
      gait.travel=this.now-gait.t>.36 || d>2 ? 0 : gait.travel+d;
      gait.x=q.x;gait.z=q.z;gait.t=this.now;
      this.people.set(who,gait);
      if(gait.travel>=.59) {
        gait.travel%=.59;
        const iron=/guard|knight|spear/.test(who.role);
        const floor=w.disc.surface?.(q.x,q.z,q.y,w.waterY,this.floor ??= {}).footing;
        const step=floor==='salt_mud'?'puddle':floor==='grass'?'hide':
          floor==='wood'?'clop':iron?'steel':'thud';
        this.point('nearStep',step,q,19,iron ? .18:.23,.23,iron ? .87:1.1);
        if(who.type==='porter') this.point('load','strap',q,14,.28,1.9);
      }
    }
    if(job) {
      const v={x:job.wx,y:job.wy,z:job.wz};
      const key=/sweep|clean/i.test(job.clip)?'sweep':/hammer|smith/i.test(job.clip)?'iron':
        /milk/i.test(job.clip)?'drip':/lift|carry|load/i.test(job.clip)?'hull':
        job.type==='smith'?'iron':job.role==='merchant'?'market':
        job.clip==='Wave'?'hem':job.clip==='Talk'?'fold':null;
      if(key) this.point('work',key,v,14,.34,2.2);
    }
    let animal,beast,ad=22**2,bd=23**2;
    for(const q of w.disc?.herd?.live||[]) {
      const d=(q.x-p.x)**2+(q.z-p.z)**2+(q.y-p.y)**2;
      if(d<ad && q.v>.2) { animal=q;ad=d; }
    }
    if(animal) {
      const shy=animal.mode==='shy';
      const phase=Math.floor(animal.ph*2),last=this.people.get(animal);
      if(last!==phase) {
        this.people.set(animal,phase);
        this.point('hooves','clop',animal,22,shy ? .45:.24,.16,animal.kind==='cow' ? .92:1.39);
      }
      if(shy) this.point('startle','grit',animal,16,.34,1.6);
    }
    for(const m of w.monsters||[]) {
      if(!m.alive || m.mesh?.visible===false || !m.pos) continue;
      const q=m.pos,d=(q.x-p.x)**2+(q.z-p.z)**2+(q.y-p.y)**2;
      if(d<bd) { beast=m;bd=d; }
    }
    if(!beast) return;
    const q=beast.pos, last=this.people.get(beast), bird=beast.def?.id==='cable_osprey';
    this.people.set(beast,{x:q.x,z:q.z,t:this.now});
    if(!beast.isWindingUp) this.point('beast',bird?'gull':'snarl',q,23,.29,6.5,.86);
    if(last && this.now-last.t<.4 && Math.hypot(last.x-q.x,last.z-q.z)>.038) {
      const rear=(q.x-p.x)*Math.sin(w.playerYaw)+(q.z-p.z)*Math.cos(w.playerYaw)<0;
      this.point('pursuit',bird?'flock':beast.def?.armored?'carapace':'thud',q,18,
        rear ? .55:.32,bird?1.65:.35,1.09);
    }
  }
}
