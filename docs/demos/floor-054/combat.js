// MIT · ai_assisted: true · human_reviewed: true
import * as T from 'three';
import {createGroundWarn} from '../../shared/ground-warn/ground-warn.js';
import {onBluff} from './lake-landmarks.js';
import {rushLine,charge} from './charge.js';
import {createPetalRun} from './petal-run.js';
import {archBeetle,bloomRadius} from './garden-verge.js';
import {createBeetle} from './mill.js';
import {postStrike} from './post.js';
import {createLancer} from './lancer.js';
import {createActor} from './actors.js';
import {L} from './hud.js';
import {createRaid} from './raid.js';
import {yielded,createFootwork,laneBlocked,crossing,PASS_TIME} from './rescue.js';

const dist=(p,q)=>Math.hypot(q.x-p.x,q.z-p.z);
const clamp=k=>Math.max(0,Math.min(1,k));
// The rose paving and the cinnabar warning are close in value. Boost the
// live fill and trace its precise perimeter without altering hit detection.
function warn(scene){
  const w=createGroundWarn({THREE:T,scene,calm:true,lift:.096,color:'#ff2535'});
  const material=new T.MeshBasicMaterial({color:0xff6248,toneMapped:false,side:T.DoubleSide});
  const edge=new T.Mesh(new T.BufferGeometry(),material);
  scene.add(edge);edge.visible=false;
  return {
    ...w,
    show(area){
      w.show(area);
      w.mesh.material.uniforms.uOpacity.value=2.6;
      const {x,z,facing=0,radius:r,length,width,halfAngle=Math.PI}=w.area;
      const points=[];
      const bar=(a,b,c,d)=>points.push(...a,...b,...c,...c,...d,...a);
      const xy=(theta,d)=>[d*Math.sin(theta),.107,d*Math.cos(theta)];
      if(r){
        for(let i=0;i<80;i++){
          const a=halfAngle*(i/40-1),b=a+halfAngle/40;
          bar(xy(a,r-.088),xy(a,r),xy(b,r),xy(b,r-.088));
        }
        if(halfAngle<Math.PI)for(const side of [-1,1]){
          const a=side*halfAngle;
          const u=xy(a,.07),v=xy(a,r),dx=-side*.079*Math.cos(a),dz=side*.079*Math.sin(a);
          bar(u,v,[v[0]+dx,.107,v[2]+dz],[u[0]+dx,.107,u[2]+dz]);
        }
      }else{
        const rect=(a,b,c,d)=>bar([a,.107,c],[b,.107,c],[b,.107,d],[a,.107,d]);
        const h=width/2;
        rect(-h,-h+.077,0,length);rect(h-.077,h,0,length);rect(-h,h,length-.088,length);
      }
      edge.geometry.dispose();edge.geometry=new T.BufferGeometry();
      edge.geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
      edge.rotation.y=facing;edge.position.set(x,0,z);edge.visible=true;
    },
    hide(){edge.visible=false;w.hide()},
    land(){edge.visible=false;w.land()},
    dispose(){w.dispose();edge.removeFromParent();edge.geometry.dispose();material.dispose()}
  };
}
const blossomTime=.85,blossomRest=1.55;
const center={x:0,z:.35},maxHP=25200;
const attacks={
  thrust:{duration:2.4,damage:3250,area:{length:8,width:2.6}},
  hook:{duration:2.8,damage:2700,area:{radius:5.6,halfAngle:Math.PI*.46}}
};
// Phase III reverses the order and ends with a second thrust.
const sequences=[[],['thrust'],['thrust','hook'],['hook','thrust','thrust']];

export function createBattle(g,sites,journal,fx){
  const {hurt,mark,note,play,win,number}=fx;
  const pit=sites.boss,king=createLancer(),pos=king.root.position;
  const partners=[createActor('partner'),createActor('oak')];
  const chips=postStrike(pit.group);
  const signal=warn(pit.group),steps=createFootwork(pit.group);
  const lane=crossing(pit.group,-1.76,'Aster · sword lane');
  fx.soften?.(king.root);
  pit.group.add(king.root,...partners.map(a=>a.root));
  const bugs=[{x:-.9,z:-30},{x:2.6,z:-39},archBeetle].map(({x,z},index)=>{
    const b=createBeetle(false,index===0);sites.outside.group.add(b.root);b.root.position.set(x,0,z);
    return {b,x,z,index,pos:b.root.position,hp:2250,hit:0,t:0,cd:0,w:warn(sites.outside.group)};
  });
  const roller=createPetalRun(sites.outside,g.p,fx);
  let hp,phase,move,time,duration,hit,partner,ally,origin,order,landed,misses,passes;
  let lured,caught,bonus,aim=0,brakePose=0;
  // Trial comparison B only: a 3.2 s opening, and a hook lured into the post adds 2.4 s.
  const brisk=g.trial?.rules.short;
  const then=()=>{
    const rest=sequences[phase].slice(order);
    return brisk&&rest.length?L('　→ 接 ','   → then ')+rest.map(m=>m==='thrust'?L('直刺','thrust'):phase===2?L('左鉤','left hook'):L('右鉤','right hook')).join(L('、',', ')):'';
  };
  const pillar=()=>({x:phase===2?-4.65:4.65,z:-1.08});
  const nearPost=()=>move==='hook'&&!landed&&!lured&&dist(g.p,pillar())<=2.4&&signal.covers(g.p.x,g.p.z);
  const alive=()=>g.zone==='boss'&&hp>0&&!journal.has('cleared');
  const limit=()=>maxHP/3*(3-phase);
  const who=()=>journal.has('teach')?L('樫','Oak'):L('小雨','Rain');
  const raid=createRaid(pit.group,g,fx,pos,who);
  function enter(next,seconds){
    move=next;time=0;duration=seconds;landed=false;
    steps.hide();
    aim=raid.begin(next,phase,pillar())??0;
    if(next==='yield')lane.show(origin.z+1.75);
    else if(next==='dash')lane.through(0);
    else if(next==='stun')lane.clear();
    else if(next==='cancel')lane.brake();
    else lane.hide();
    if(next==='ready')steps.show(center.x,center.z,false);
    if(next==='yield')steps.show(origin.x,origin.z,true);
    if(attacks[next]){
      lured=false;
      const facing=aim;
      signal.show({x:pos.x,z:pos.z,facing,...attacks[next].area});
      play('tell');
    }
  }
  function reset(){
    roller.reset(g.hp<=0);
    signal.hide();chips(pillar(),null,0,king);
    for(const m of bugs){
      m.w.hide();m.t=m.cd=0;m.rush=null;m.brush=0;m.pos.set(m.x,0,m.z);
      m.b.root.rotation.y=m.index===2?-1.15:0;
      m.hit=0;
      if(g.hp<=0){m.hp=2250;m.b.root.visible=true}
    }
    hp=journal.has('cleared')?0:maxHP;
    partner=partners[journal.has('teach')?1:0];ally=partner.root.position;
    for(const a of partners)a.root.visible=a===partner&&hp>0;
    king.root.visible=hp>0;
    pos.set(0,0,-4);ally.set(-.92,0,3.6);
    king.root.rotation.y=0;lured=false;caught=bonus=0;
    phase=1;hit=order=misses=passes=0;
    raid.reset(g.raidSize??journal.world?.raidSize,ally);
    enter('ready',Infinity);
  }
  function nextAttack(){
    const type=sequences[phase][order++];
    if(!type)return enter('ready',8);
    enter(type,attacks[type].duration);
  }
  function cancel(){
    misses++;
    brakePose=move==='dash'?.23+.19*clamp(time/duration):.23;
    play('cut');
    const hint=move==='dash'?L('「別急著回來！等我出劍。」',' “Wait for the cut before returning!”'):
      g.p.z-origin.z<.95?L('「再往後一步，斜著退！」',' “A step farther back, diagonally!”'):
      L('「還在劍路上，再往旁邊一步！」',' “Still in my path. Step farther sideways!”');
    note(who()+hint,2);
    enter('cancel',1.45);
  }
  function swap(requestAid=false){
    if(!alive())return note(L('進入王房後可換手','Switch in the boss room'));
    if(nearPost()){
      lured=true;play('call');
      note(who()+L('「退！」離開扇形，讓鉤咬住柱角！',' “Back!” Draw the hook into the post!'),1.25);
      return;
    }
    // On Q an available switch or lure takes precedence. F only interacts.
    if(move!=='ready'||dist(center,g.p)>1.43||raid.ally.down){
      if(requestAid===true&&g.trial?.rules.call&&g.hp>0&&g.hp<g.stats.hp_max*.45)return raid.recover();
      if(move!=='ready'||dist(center,g.p)>1.43)return note(cue(),1);
    }
    if(raid.ally.down)return note(L('同伴撤下了，等後衛接應','Wait for relief'),1);
    origin={x:g.p.x,z:g.p.z};play('call');
    enter('yield',2.6);
  }
  function hitBoss(amount,heavy,attacker){
    if(move!=='stun'){
      number(pos,L('護甲','Armored'),'#ffce79');
      return;
    }
    const damage=Math.min(amount*2,hp-limit());
    hp-=damage;hit=1;
    raid.tally(attacker,damage);
    const at=pos.clone().lerp(attacker?.p||g.p,.55);
    mark(at,heavy,hp===0);number(at,damage,'#94ffea');
    if(!hp){enter('dead',1.72);play('shatter')}
    else if(hp===limit()){
      phase++;order=0;enter('guard',1.5);
      note(L('槍騎重新架槍 · 看地面紅區','Watch the red attack zone'),1.4);
    }
  }
  function follow(t,dt){
    const draw=move==='yield',dash=move==='dash',swing=move==='stun'&&time<.58;
    const assist=raid.formation(move);
    // Ready the sword on the open shoulder. Cross the lane only after the
    // player steps out. If they cut back in, plant both feet before retreating.
    const braking=move==='cancel'&&time<.23;
    if(dash)lane.through(time/duration);
    if(move==='cancel'&&time>=.48||move==='stun'&&time>.83)lane.hide();
    const x=braking?ally.x:assist?.x??(dash||swing?0:draw?Math.min(-1,origin.x-1):-1.66);
    const z=braking?ally.z:assist?.z??(dash||swing?-1.76:draw?origin.z+1.75:3.45);
    const distance=Math.hypot(x-ally.x,z-ally.z);
    const step=clamp((dash?14:6)*dt/(distance||1));
    ally.x+=(x-ally.x)*step;ally.z+=(z-ally.z)*step;
    const fold=move==='cancel'?Math.sin(Math.PI*clamp(time/.53)):0;
    partner.root.rotation.y=Math.atan2(pos.x-ally.x,pos.z-ally.z)-.58*fold;
    const raise=draw?.23*clamp(time/.22):dash?.23+.19*time/duration:
      swing?.42+time:move==='cancel'?brakePose*(1-clamp(time/.34)):0;
    partner.root.visible=!raid.ally.down;
    partner.update(t,dt,{speed:clamp(distance),attack:raise,heavy:true,guard:!!assist,hit:raid.ally.hit});
  }
  function bossTick(t,dt){
    if(!king.root.visible)return;
    hit=Math.max(0,hit-4*dt);time+=dt;signal.update(dt);
    const skill=attacks[move];
    if(skill){
      signal.progress(clamp(time/(duration*.7)));
      if(!landed&&time>=duration*.7){
        landed=true;play('hit');
        const exposed=signal.covers(g.p.x,g.p.z);
        const hpBefore=g.hp;
        if(exposed)hurt(skill.damage);
        raid.damageCohort(signal,skill.damage,move,exposed,hpBefore-g.hp);
        signal.land();
        if(!exposed&&move==='hook'&&lured){
          // A clean retreat pins the hook and cancels follow-up thrusts.
          // The armor remains locked until a real sword handoff.
          caught++;if(brisk)bonus=2.4;else if(phase===2)bonus=1;play('parry');mark(pillar(),true,false);
          enter('caught',phase===2?1.65:1.12);
        }
      }
      if(time>=duration)nextAttack();
    }else if(move==='yield'){
      if(yielded(origin,g.p))enter('dash',PASS_TIME);
      else if(time>=duration)cancel();
    }else if(move==='dash'){
      // Closing the lane before the swing also interrupts the partner.
      if(laneBlocked(g.p))cancel();
      else if(time>=duration){
        passes++;mark(pos,true,false);play('parry');hit=1;enter('stun',(brisk?3.2:5.6)+bonus);bonus=0;
      }
    }else if(time>=duration){
      if(move==='dead'){
        king.root.visible=partner.root.visible=false;raid.hide();win(raid.outcome());return;
      }
      if(move==='cancel'||move==='caught')enter('ready',8);
      else{order=0;nextAttack()}
    }
    if(move!=='dead')raid.step(t,dt,move,time,signal,hitBoss);
    const pose=['ready','yield','dash','cancel'].includes(move)?'guard':move==='guard'?'idle':move;
    const pin=move==='caught';
    const target=pin?Math.atan2(pillar().x,pillar().z-pos.z):aim;
    const turn=target-king.root.rotation.y;
    king.root.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-12*dt));
    const progress=pin?.7+.3*clamp(1-(duration-time)/.32):clamp(time/duration);
    const tether=pin?clamp(time/.29)*clamp((duration-time)/.32):0;
    const watch=move==='yield'||move==='dash'||move==='stun'?Math.atan2(ally.x-pos.x,ally.z-pos.z):0;
    king.update(t,dt,{move:pin?'hook':pose,phase,hit,progress,watch,tether});
    chips(pillar(),move,time,king,attacks.hook);
    follow(t,dt);
  }
  function cue(){
    const seconds=Math.max(0,duration-time).toFixed(1);
    switch(move){
      case 'ready':return dist(center,g.p)>1.43?
        L('短鉤收回 · 站進金圈','Hook stowed · Enter the gold ring'):
        who()+L('「換我！」 F 或 Q 回應',' “Switch!” F or Q');
      case 'yield':return L('斜退 ↙ 或 ↘ 讓出劍路　','Step back ↙ or ↘   ')+seconds+' s';
      case 'dash':return L('留在側面 · 箭頭向內再攻','Wait for inward arrows');
      case 'cancel':return L('劍路受阻 · 攻勢取消','Blocked · Attack cancelled');
      case 'thrust':return L('貫街直刺 · 避開紅線','Long thrust · Sidestep')+then();
      case 'hook':return lured?L('退到紅區外！','Leave the red zone!'):
        nearPost()?(phase===2?L('Q 誘左鉤 · 延長破甲','Q · Left hook extends break'):brisk?L('Q 誘右鉤 · 截斷連刺並延長破甲','Q · Right hook stops thrusts, extends break'):L('Q 誘右鉤 · 截斷連刺','Q · Right hook stops thrusts')):
        (phase===2?L('左鉤 · 退開，或在左柱喊退','Hook · Dodge or bait at left post'):
          L('右鉤 · 退開，或在右柱喊退','Hook · Dodge or bait at right post'))+then();
      case 'caught':return brisk?(phase===2?L('鉤住左柱','Left post'):L('鉤住右柱 · 連刺中斷','Right post · Twin thrusts stopped'))+L(' · 下次破甲多 2.4 秒',' · Next break +2.4 s'):
        bonus?L('鉤住左柱 · 下次破甲多 1 秒','Left post · Next break +1 s'):L('鉤住右柱 · 連刺中斷','Right post · Twin thrusts stopped');
      case 'guard':return L('槍尖抬起 · 準備閃避','Spear ready · Get clear')+then();
      case 'stun':return (brisk?duration>3.3?L('誘鉤 +2.4 秒　','Hook +2.4 s   '):'':duration>6?L('誘鉤 +1 秒　','Hook +1 s   '):'')+(dist(pos,g.p)>4.95?L('衝上前，靠近槍騎　','Close in   '):L('出劍！J 連斬 / L 重斬　','Strike! J / L   '))+seconds+' s';
      default:return '';
    }
  }
  function beetleTick(m,t,dt){
    if(m.hp<=0)return;
    const p=g.p,r=dist(m.pos,p),active=p.z<-21.4&&r<6.4&&!onBluff(p)&&Math.abs(p.z-m.z)<7;
    m.cd-=dt;m.hit=Math.max(0,m.hit-dt*4);m.w.update(dt);
    let speed=0;
    if(m===bugs[0]){
      // The edge of the flowerbed is inside awareness range but outside
      // attack range. A passing player can still turn back before the tell.
      m.brush=active&&!m.rush&&m.cd<=0&&p.z>m.z-1?clamp((6.4-r)/1.1):0;
      if(!m.rush&&m.cd<=0&&active&&r<5.3&&p.z>m.z-1){
        m.rush={...rushLine(m.pos,p),age:0};
        m.w.show(m.rush.area);m.b.root.rotation.y=m.rush.area.facing;
        play('tell');
      }
      if(m.rush){
        const pose=charge(m,p,dt,fx);
        if(pose.charge!=null)pose.charge=.27+.73*pose.charge;
        m.b.update(t,dt,{hit:m.hit,...pose});
        return;
      }
      const back=dist(m.pos,m);
      if(back>.06){
        const a=Math.atan2(m.x-m.pos.x,m.z-m.pos.z);
        m.b.root.rotation.y=a;
        m.pos.x+=Math.sin(a)*dt*3;m.pos.z+=Math.cos(a)*dt*3;speed=.9;
      }
      m.b.update(t,dt,{speed,charge:Math.max(0,(m.brush-.33)*.40),hit:m.hit});return;
    }
    if(m.t>0){
      m.t+=dt;m.w.progress(m.t/blossomTime);
      if(m.t>=blossomTime){
        if(m.w.covers(p.x,p.z)&&active)hurt(950);
        m.w.land();m.cd=blossomRest;m.t=0;
      }
    } else if(active&&r<1.85&&m.cd<=0){
      m.w.show({x:m.pos.x,z:m.pos.z,radius:bloomRadius});m.t=.001;play('tell');
    }else{
      const q=active?p:m;
      if(dist(m.pos,q)>(active?1.35:.1)){
        const a=Math.atan2(q.x-m.pos.x,q.z-m.pos.z);
        if(m.index!==2)m.b.root.rotation.y=a;
        m.pos.x+=Math.sin(a)*dt*2.1;m.pos.z+=Math.cos(a)*dt*2.1;speed=.85;
      }
    }
    // Start the recoil on the same tick that lands the existing warning.
    const impact=clamp(1-(blossomRest-m.cd)/.38);
    // On the north bend the beetle braces across the road, facing the
    // western flowerbed through recoil. The whole circle still lands.
    if(m.index===2){
      const turn=m.t||impact||!active?-1.15:Math.atan2(p.x-m.pos.x,p.z-m.pos.z);
      const d=turn-m.b.root.rotation.y;
      m.b.root.rotation.y+=Math.atan2(Math.sin(d),Math.cos(d))*(1-Math.exp(-10*dt));
    }
    m.b.update(t,dt,{speed,attack:clamp(m.t/blossomTime),impact,hit:m.hit});
  }
  function closest(){
    if(alive())return pos;
    if(g.zone!=='outside'||g.p.z>=-21||onBluff(g.p))return null;
    if(roller.target)return roller.target;
    const m=bugs.filter(m=>m.hp>0).sort((a,b)=>dist(a.pos,g.p)-dist(b.pos,g.p))[0];
    return m&&dist(g.p,m.pos)<7?m.pos:null;
  }
  function strike(heavy){
    const power=heavy?2080:1120;
    if(alive()){
      if(dist(pos,g.p)>4.95)return;
      hitBoss(power,heavy);
    }else if(g.zone==='outside'&&g.p.z<-21&&!onBluff(g.p)){
      roller.strike(power,heavy);
      for(const m of bugs){
        if(m.hp<=0||dist(m.pos,g.p)>3.1)continue;
        m.hp-=power;m.hit=1;mark(m.pos,heavy,m.hp<=0);number(m.pos,power);
        if(m.hp<=0){m.w.hide();m.b.root.visible=false;play('shatter')}
      }
    }
  }
  return {
    reset,closest,strike,alive,swap,
    recover(){if(alive())raid.recover()},
    crystal(){if(alive())raid.crystal()},
    get ally(){return ally},
    get chargePath(){
      const m=bugs[0];
      if(m.hp<=0||g.zone!=='outside')return null;
      return m.rush||(m.brush?rushLine(m.pos,g.p):null);
    },
    get chargeAge(){return bugs[0].hp<=0?undefined:bugs[0].rush?bugs[0].rush.age+.21:bugs[0].brush*.21},
    get garden(){
      const m=bugs[0],v=m.rush;
      return m.hp<=0?'down':!v?'idle':v.impact?'stun':v.landed?'dash':'wind';
    },
    get stage(){return alive()?move:''},
    update(t,dt){
      if(g.zone==='boss')bossTick(t,dt);
      if(g.zone==='outside'){
        for(const m of bugs)beetleTick(m,t,dt);
        roller.update(t,dt);
      }
    },
    points(){
      if(alive()&&nearPost())return [{...pillar(),id:'bait',distance:dist(g.p,pillar()),range:2.4,
        y:1.9,tag:'',prompt:L('喊退，誘鉤入柱','Call retreat'),use:swap,available:true}];
      if(alive()&&move==='ready')return [{...center,id:'answer',distance:dist(center,g.p),range:1.43,
        y:.42,tag:L('劍路','Front'),prompt:L('回應換手','Answer'),use:swap,available:true}];
      if(g.zone!=='outside')return [];
      return bugs.filter(m=>m.hp>0).map(m=>{
        const cue=m.rush?.impact?L('撞暈','Dazed'):m.rush?L('直撲 · 橫移','Charge · Sidestep'):
          !m.t?L('花庭甲','Garden beetle'):m.index===2?L('退開或出圈繞背','Retreat or flank outside'):
          L('展殼 · 退開','Bloom · Back away');
        return {x:m.pos.x,z:m.pos.z,id:'bug'+m.index,distance:dist(g.p,m.pos),rangeTag:7,
          y:m.t?1.95:1.44,style:'enemy',available:false,tag:cue+'　│ HP '+Math.ceil(m.hp/22.5)+'%'};
      }).concat(roller.points());
    },
    get hud(){
      if(!alive())return null;
      return {raid:raid.hud(),phase,bonus,window:move==='stun'?duration:0,ratio:hp/maxHP,cue:cue(),move,armored:move!=='stun',passes,misses,caught};
    },
    dispose(){
      raid.dispose();chips.dispose();lane.dispose();
      for(const s of [signal,...bugs.map(m=>m.w)])s.dispose();
      for(const a of [...partners,king,steps])a.dispose?.();
    }
  };
}
