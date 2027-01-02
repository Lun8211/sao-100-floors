// ai_assisted: true · human_reviewed: true · MIT
// Floor 054 • The party shares one sword lane. All positions are in room metres.
import * as T from 'three';
import {L} from './hud.js';

const {sin,cos,abs,min,max,hypot,PI}=Math;
const dist=(a,b)=>hypot(a.x-b.x,a.z-b.z);
const cap=x=>min(1,max(0,x));
const sideOf=n=>n%2===0?-1:1;
const colors=[0x147f91,0xbf3948,0x6865b7,0x2e9076,0xcc6b33,0x476add];
const ink=0x182541,leather=0x482b22,gold=0xffbf55,edge=0xf6e2ae,
      metal=0x8fadc5,silver=0xd6edff,dark=0x415981;

// One instanced geometry per articulated part. Every knight has a planted
// foot, a marching foot, two separate arms and a squad-coloured half mantle.
function company(parent){
  const layer=new T.Group();layer.name='F054 · Vale Companies';parent.add(layer);
  const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.24,roughness:.53,side:T.DoubleSide});
  const parts=[],pos=[],col=[];
  function tri(c,a,b,d){
    const v=new T.Color(c);
    for(const p of [a,b,d]){pos.push(...p);col.push(v.r,v.g,v.b)}
  }
  function rings(c,rows,n=8){
    let last;
    for(const [y,w,d=w,z=0,x=0] of rows){
      const ring=Array.from({length:n},(_,i)=>[x+sin(i*2*PI/n)*w,y,z+cos(i*2*PI/n)*d]);
      if(last)for(let i=0;i<n;i++){
        const j=(i+1)%n;tri(c,last[i],last[j],ring[i]);tri(c,last[j],ring[j],ring[i]);
      }
      last=ring;
    }
  }
  function bar(c,a,b,w){
    const from=new T.Vector3(...a),to=new T.Vector3(...b);
    const axis=to.clone().sub(from).normalize();
    const s=axis.clone().cross(abs(axis.y)>.9?new T.Vector3(1,0,0):new T.Vector3(0,1,0)).setLength(w);
    const up=axis.clone().cross(s);
    const seam=i=>s.clone().multiplyScalar(cos(i*PI/2)).addScaledVector(up,sin(i*PI/2));
    for(let i=0;i<4;i++){
      const l=seam(i),r=seam(i+1);
      const u=from.clone().add(l).toArray(),v=from.clone().add(r).toArray();
      const x=to.clone().add(l).toArray(),y=to.clone().add(r).toArray();
      tri(c,u,v,x);tri(c,v,y,x);
    }
  }
  function bake(mat=material,count=34){
    const shape=new T.BufferGeometry();
    shape.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    shape.setAttribute('color',new T.Float32BufferAttribute(col,3));
    shape.computeVertexNormals();pos.length=col.length=0;
    const part=new T.InstancedMesh(shape,mat,count);
    part.frustumCulled=false;part.visible=false;layer.add(part);parts.push(part);
    part.instanceMatrix.setUsage(T.DynamicDrawUsage);return part;
  }
  // Cuirass, overlapping skirt plates, visor, brow and bright ridge.
  rings(ink,[[-.29,.28,.193],[.33,.195,.15],[.49,.157,.13]]);
  for(const y of [-.26,-.158,-.05]){
    const w=.225-y*.26;
    rings(dark,[[y,w,.204],[y+.11,w-.038,.178]]);
    rings(metal,[[y,w,.207],[y+.02,w,.207]]);
  }
  rings(leather,[[.036,.225,.18],[.111,.224,.18]]);
  rings(gold,[[.042,.054,.015,.184],[.121,.054,.015,.184]],6);
  rings(metal,[[.116,.204,.158],[.342,.258,.18],[.43,.202,.134],[.478,.11,.111]],10);
  for(const s of [-1,1]){
    bar(gold,[s*.2,.414,.078],[0,.255,.176],.016);
    bar(silver,[s*.18,.324,.131],[0,.205,.179],.009);
  }
  rings(ink,[[.429,.088,.09],[.606,.124,.137]]);
  rings(dark,[[.501,.132,.149],[.605,.145,.16],[.668,.139,.147]]);
  rings(ink,[[.58,.14,.163],[.63,.15,.171]]);
  rings(metal,[[.629,.146,.165],[.704,.139,.16],[.773,.088,.097],[.801,0,0]],10);
  rings(gold,[[.631,.151,.171],[.655,.151,.171]]);
  bar(gold,[0,.56,.169],[0,.68,.164],.011);
  bar(edge,[0,.66,.17],[0,.797,.033],.012);
  for(const s of [-1,1])bar(gold,[s*.13,.631,.052],[s*.165,.745,-.034],.026);
  const torso=bake();
  // Raglan cloak, sash and plume are the only parts tinted per party.
  rings(0xffffff,[[.394,.21,.188],[.469,.147,.154],[.484,.116,.131]]);
  for(const s of [-1,1]){
    tri(0xffffff,[s*.198,.43,-.109],[s*.315,-.42,-.262],[0,.43,-.17]);
    tri(0xc2dfeb,[0,.43,-.17],[s*.315,-.42,-.262],[0,-.544,-.317]);
    tri(0xffffff,[s*.099,.042,.179],[s*.082,-.42,.202],[0,-.283,.228]);
    bar(0xffffff,[.017*s,.786,.045],[.017*s,.872,-.099],.039);
    bar(0xe3e5ff,[.017*s,.869,-.11],[.04*s,.729,-.252],.029);
  }
  const mantle=bake();
  function arm(s){
    rings(metal,[[-.108,.106,.138],[.03,.148,.132],[.121,.058,.091],[.137,0,0]]);
    rings(gold,[[-.051,.127,.153],[-.014,.137,.148]]);
    bar(ink,[0,-.03,0],[s*.033,-.314,.062],.086);
    bar(metal,[s*.033,-.314,.062],[s*.02,-.398,.282],.085);
    rings(leather,[[-.49,.043,.045,.3],[-.414,.081,.076,.3],[-.348,.068,.065,.3]]);
    if(s<0){
      bar(leather,[0,-.53,.239],[0,-.251,.348],.031);
      bar(gold,[-.136,-.279,.336],[.136,-.279,.336],.036);
      const tip=[.023,.589,.716],ridge=[0,-.231,.392];
      tri(silver,[-.057,-.275,.32],ridge,tip);
      tri(metal,ridge,[.057,-.275,.32],tip);
      tri(ink,[-.057,-.275,.32],tip,[.057,-.275,.32]);
    }else{
      const rim=[[-.23,-.028],[0,.065],[.23,-.028],[.225,-.382],[.125,-.573],[0,-.721],[-.125,-.573],[-.225,-.382]];
      rim.forEach(([x,y],i)=>{
        const [u,v]=rim[(i+1)%rim.length];
        tri(dark,[x,y,.348],[u,v,.348],[0,-.284,.437]);
        bar(gold,[x,y,.35],[u,v,.35],.021);
      });
      bar(edge,[0,.043,.37],[0,-.285,.441],.018);
      bar(edge,[0,-.285,.441],[0,-.69,.365],.018);
      for(const sign of [-1,1])bar(gold,[sign*.145,-.151,.41],[0,-.323,.441],.022);
    }
    return bake();
  }
  const sword=arm(-1),shield=arm(1);
  rings(ink,[[-.42,.094,.086],[-.06,.103,.105],[.06,.106,.11]]);
  rings(dark,[[-.37,.092,.112,.032],[-.23,.11,.107],[-.118,.12,.114]]);
  rings(gold,[[-.39,.091,.104,.035],[-.374,.1,.119,.033]]);
  const thigh=bake(material,68);
  rings(leather,[[-.486,.118,.187,.057],[-.433,.117,.18,.053],[-.364,.083,.08],[-.02,.09,.086]]);
  rings(metal,[[-.344,.071,.079,.011],[-.158,.098,.103],[.032,.104,.107]]);
  rings(gold,[[-.071,.102,.114],[-.048,.11,.117]]);
  const shin=bake(material,68);
  const contactMat=new T.MeshBasicMaterial({color:0x18112d,transparent:true,opacity:.46,depthWrite:false,side:T.DoubleSide});
  rings(0xffffff,[[0,0,0],[0,.456,.311]],12);
  const contact=bake(contactMat);
  const markerMat=new T.MeshBasicMaterial({color:0x74f5ff,toneMapped:false,side:T.DoubleSide});
  // One marker, two outlines: the spinning diamond is the relief coming in,
  // the still downward spike is the knight the lance has locked.
  const gem=new T.OctahedronGeometry(.174),spike=new T.ConeGeometry(.23,.58,4).rotateX(PI);
  const marker=new T.Mesh(gem,markerMat);
  marker.visible=false;layer.add(marker);
  const dummy=new T.Object3D(),basis=new T.Matrix4(),segment=new T.Matrix4();
  const cloth=new T.Color(),glow=new T.Color(0xff6648);
  function place(part,x,y,z,rx=0,ry=0,rz=0,parent=basis){
    dummy.rotation.set(rx,ry,rz,'YXZ');dummy.position.set(x,y,z);dummy.updateMatrix();
    segment.multiplyMatrices(parent,dummy.matrix);part.setMatrixAt(part.count++,segment);
  }
  const legBase=new T.Matrix4();
  function render(members,t,selected,hero,low,anchor,locked,aimed){
    // Darker steel and shields leave the bright lance and its target readable.
    material.color.setScalar(locked?.63:1);
    layer.visible=true;
    const focus=members.find(m=>m.id===selected&&m.hp>0);
    marker.visible=!!focus;
    marker.userData.kind=focus?aimed?'lock':'aid':null;
    if(focus){
      marker.geometry=aimed?spike:gem;
      markerMat.color.setHex(aimed?0xffc45e:0x74f5ff);
      marker.scale.y=aimed?1:1.46;
      marker.position.set(focus.p.x,2.37+(aimed?.05*sin(9*t):.08*sin(4*t)),focus.p.z);
      marker.rotation.y=aimed?PI/4:t*2;
    }
    for(const part of parts)part.count=0;
    for(const m of members){
      if(m.primary)continue;
      const p=m.p,range=dist(p,hero);
      if(range<.8)continue;
      const age=low&&range>7?Math.floor(t*8)/8:t;
      // Read-only poses for three jobs. Falling back: shield lifted beside the
      // helm, short quick steps. Covering: shield squared, braced shuffle.
      // Tending: shield swung clear of the patient, crouched run. They ease
      // off beside the hero, and a fallen knight never keeps a stale stride.
      const near=m.down?0:cap((range-.8)/1.4);
      const back=m.retreat>0?near:0,cover=!back&&m.ward>0?near:0,tend=!back&&m.tending?near:0;
      const walk=m.down?0:m.speed,shift=sin(age*(11+3*back-3*cover)+m.id)*walk*(1-.4*back-.45*cover);
      const breath=.015*sin(age*2+m.id)+abs(shift)*.049;
      const x=p.x,z=p.z;
      // Reserve ranks lower their shields to keep the line of attack clear.
      const kneel=m.down?1:m.tending?.65-.4*walk*tend:max(m.guard?.23:locked&&m.team>2?.54:0,.3*cover,.12*back);
      const y=.927+breath-kneel*.308;
      const spin=m.strike>0?sin(cap(1-m.strike/.56)*PI):0;
      const face=m.tending?hero:anchor;
      dummy.rotation.set(0,Math.atan2(face.x-x,face.z-z),0);
      dummy.position.set(x,0,z);dummy.updateMatrix();basis.copy(dummy.matrix);
      const tilt=kneel*.42+m.hit*.2+.05*walk+.135*spin-.2*back*walk+.08*cover;
      for(const part of [torso,mantle]){
        place(part,0,y,0,tilt,spin*.377,.038*shift);
        if(part===mantle)part.setColorAt(part.count-1,cloth.setHex(colors[m.team-1]).lerp(glow,m.hit));
      }
      place(contact,0,.026,0);
      // Turn the raised shield out at the shoulder so the inner rim clears
      // the visor through both the hit recoil and the shorter retreat steps.
      // A braced arm is already forward. Do not add a second full raise
      // when the lancer locks the covering knight.
      const brace=m.guard*(1-cover);
      place(shield,.265,y+.352,.032+.10*cover+.05*cap(brace),
        -.15-.26*brace+.17*shift-.85*back-.18*cover-.2*tend,
        -.22+.42*back-.22*cover+1.25*tend,-.096+.28*back+.14*cover-.25*tend);
      place(sword,-.265,y+.352,.04,-.18+1.37*spin-.26*shift+tilt,.15+spin*.65,-.45+.24*spin);
      for(const s of [-1,1]){
        const stride=shift*s;
        const knee=.272+kneel*1.18+.6*max(0,-stride);
        place(thigh,s*.127,y-.031,0,-knee*.52-.55*stride,0,s*(.07+.2*cover));
        legBase.copy(segment);
        place(shin,0,-.399,.015,knee,0,0,legBase);
      }
    }
    for(const part of parts){
      part.visible=part.count>0;
      part.instanceMatrix.needsUpdate=true;
      if(part.instanceColor)part.instanceColor.needsUpdate=true;
    }
  }
  function dispose(){
    layer.removeFromParent();
    parts.forEach(p=>{p.geometry.dispose();p.dispose()});
    gem.dispose();spike.dispose();markerMat.dispose();material.dispose();contactMat.dispose();
  }
  // A retry starts from an empty layer: no marker outline or pose from the last attempt.
  function hide(){
    layer.visible=marker.visible=false;marker.userData.kind=null;
    for(const part of parts){part.count=0;part.visible=false}
  }
  return {render,dispose,hide};
}

// A and B alternate striking and relieving the point. C/D guard the broken
// arches, E/F keep the south stairs clear and provide field dressings.
function station(id,team,lead){
  const wing=sideOf(id),slot=Math.floor((id%6)/2);
  if(team<=2){
    if(team===lead){
      if(id<=3||team===2&&slot===0)return [wing*3.21,-4.24];
      return [wing*(3.48+.68*slot),-5.78-(slot-1)*1.6];
    }
    return [wing*(5.8+.45*slot),-6.95+1.83*slot];
  }
  const row=id%6;
  const side=team%2===0?1:-1;
  return team<=4?[side*(7.6+row%2*1.78),-2.37+Math.floor(row/2)*2.32]:
    [side*(4.77+Math.floor(row/2)*1.84),6.22+row%2*2.38];
}
function soldier(id,p,team){
  const total=id<=1?13444:8400;
  return {id,p,team,total,hp:total,primary:id===1,down:false,hit:0,speed:0,guard:0,
    strike:0,ward:0,tending:false,threat:0,damage:0,retreat:0,charges:1};
}
// A blocked diagonal must go round the post, even on the return trip.
// Visibility between the four corners is fixed, so only test at most two
// bends. The centre lane remains clear while teams rotate on their own wing.
const corners=[-1,1].map(side=>[-1,1].flatMap(i=>[-1,1].map(j=>
  ({x:side*4.65+.94*i,z:-1.08+.94*j}))));
function crosses(a,b,side){
  let start=0,end=1;
  for(const axis of ['x','z']){
    const offset=a[axis]-(axis==='x'?side*4.65:-1.08);
    const delta=b[axis]-a[axis];
    if(!delta){if(abs(offset)>=.84)return false;continue}
    const lo=(-.84-offset)/delta,hi=(.84-offset)/delta;
    start=max(start,min(lo,hi));end=min(end,max(lo,hi));
    if(start>=end)return false;
  }
  return true;
}
function turn(p,goal){
  const side=p.x<0?-1:1;
  if(!crosses(p,goal,side))return goal;
  const nodes=corners[side<0?0:1];
  let length=Infinity,bend=goal;
  for(const a of nodes){
    if(crosses(p,a,side))continue;
    for(const b of nodes){
      if(a.x!==b.x&&a.z!==b.z||crosses(b,goal,side))continue;
      const d=dist(p,a)+dist(a,b)+dist(b,goal);
      if(d<length){length=d;bend=a}
    }
  }
  return bend;
}
function approach(m,x,z,dt){
  const p=m.p,d=dist(p,{x,z});
  m.speed=cap(d*1.85);
  if(!d)return;
  const goal=turn(p,{x,z}),k=min(1,dt*5.9/(dist(p,goal)||1));
  p.x+=(goal.x-p.x)*k;p.z+=(goal.z-p.z)*k;
}
const wingOf=m=>m.team<3?sideOf(m.id):-sideOf(m.team);
const postClear=(p,side)=>side*max(1.78,min(3.5,abs(p.x)+1.18));

export function createRaid(group,g,fx,boss,partnerName){
  const crowd=company(group);
  const hero=soldier(0,g.p,1);
  let size,team,members,partner,attacker,rescuer,medic,locked,aim;
  let cooldown,red,pending,heals,saves,target,fireTime,latest,wiped;
  let lastVictims,lastHit,contact,supply,escorting;
  // Trial comparison: no automatic rescue. The player steps clear, then asks.
  const call=g.trial?.rules.call;let asked=false,told=false;
  const name=m=>m===hero?L('你','You'):m===partner?partnerName():L('第'+m.team+'隊 · '+(m.id%6+1),'Unit '+m.team+' · '+(m.id%6+1));
  function reset(n,ally){
    size=[6,36].includes(n)?n:2;
    team=1;cooldown=heals=saves=0;
    red=pending=locked=wiped=false;
    medic=attacker=rescuer=latest=null;
    fireTime=Infinity;lastVictims=[];lastHit=null;contact=0;escorting=0;supply=2+size/2;
    members=Array.from({length:size-1},(_,j)=>{
      const id=j+1,unit=1+Math.floor(id/6);
      const [x,z]=station(id,unit,team);
      return soldier(id,id===1?ally:new T.Vector3(x,0,z),unit);
    });
    partner=members[0];target=hero;aim=0;
    hero.damage=0;hero.threat=1200;
    crowd.hide();
  }
  function tally(actor,amount){
    actor.damage+=amount;actor.threat+=amount;
    latest=actor;
  }
  function priority(m){
    return m.threat+max(0,10-dist(m.p,boss))*120+(m.ward>0?22000:0);
  }
  function point(side=0){
    const ready=m=>m.team===team&&!m.primary&&!m.down&&m.retreat<=0&&m!==medic;
    return members.find(m=>ready(m)&&(!side||side===sideOf(m.id)))||members.find(ready)
      ||members.find(m=>!m.down&&m.retreat<=0&&m!==medic);
  }
  function enlist(){
    const preferred=g.p.x>.01?-1:1;
    const candidate=point(preferred);
    if(!candidate||cooldown>0||g.hp<=0)return;
    cooldown=6;rescuer=candidate;candidate.ward=4.6;
    const side=candidate.primary?preferred:wingOf(candidate);
    candidate.flank=side;
    candidate.threat+=3100;
    medic=members.find(m=>m.team>=5&&sideOf(m.team)===side&&!m.down&&m.retreat<=0)
      ||members.find(m=>!m.primary&&m!==candidate&&!m.down&&m.retreat<=0&&wingOf(m)!==side)||candidate;
    pending=true;saves++;
    fx.play('call');
    fx.note(L('換我！退到紅區外，等同伴掩護。','Switch! Step clear for cover.'),1.6);
  }
  function recover(){if(call)asked=true;else enlist()}
  function crystal(){hero.threat+=5000}
  function begin(next,phase,pillar){
    locked=false;
    if(next==='stun'){fireTime=1.72;attacker=null}
    if(next==='guard'){
      if(size===36)team=team===1?2:1;
      // During a relief change the new point makes an audible shield draw.
      const m=point();
      if(m&&size>=6&&!rescuer){
        m.threat+=6400;
        m.guard=.7;
      }
    }
    if(next!=='thrust'&&next!=='hook')return;
    locked=true;
    // Hooks always sweep the designated broken post. A rescue changes the
    // next lance target, never a telegraph that is already on the floor.
    if(next==='hook'){
      target=null;aim=Math.atan2(pillar.x,pillar.z-boss.z);
    }else{
      target=hero;
      for(const m of members){
        if(m.down||m.retreat>0)continue;
        if(priority(m)>priority(target))target=m;
      }
      // The original pair route teaches a fixed frontal lance when the
      // player holds aggro. A relieving ally can draw it to either flank.
      aim=target===hero&&size===2?0:Math.atan2(target.p.x-boss.x,target.p.z-boss.z);
      if(target!==hero){
        target.guard=1.73;target.threat*=.42;
      }
    }
    return aim;
  }
  function damageCohort(signal,damage,move,exposed=false,loss=0){
    lastVictims=[];
    lastHit={serial:++contact,move,aim,id:target?.id??-1,exposed,loss,allies:[]};
    for(const m of members){
      if(m.down||!signal.covers(m.p.x,m.p.z))continue;
      const hit=Math.min(m.hp,Math.round(damage*(m.guard>0?.62:1)));
      m.hp-=hit;m.hit=1;m.retreat=2.6;m.guard=0;
      lastVictims.push(m.id);
      lastHit.allies.push({id:m.id,loss:hit,hp:m.hp});
      if(m===target)fx.number(m.p,'−'+hit,'#ffbc93');
      if(m.hp<=0)m.down=true;
    }
    if(partner.down){
      // A living reserve takes the point under the same companion's lead.
      // Carry over its remaining HP, never add a new body or a free heal.
      const next=members.find(m=>!m.down);
      if(next){
        partner.hp=next.hp;partner.total=next.total;partner.charges=next.charges;
        partner.down=false;partner.retreat=1.9;partner.threat=0;partner.ward=0;
        next.down=true;next.hp=0;
        fx.note(L('後衛接班，劍路仍在。','The reserve holds the lane.'),1.4);
      }
    }
    if(!members.some(m=>!m.down)&&!wiped){
      wiped=true;
      if(g.hp>0)fx.wipe?.();
    }
  }
  function recoverWounded(dt){
    for(const m of members){
      if(!m.down&&m.retreat>0){
        m.retreat=max(0,m.retreat-dt);
        if(m.retreat===0&&m.charges&&m.hp<m.total*.6){
          m.charges--;m.hp=min(m.total,m.hp+1450);
        }
      }
    }
  }
  function attemptAid(signal){
    if(!pending||!medic||medic.down||!rescuer||rescuer.down||!supply)return;
    if(rescuer.ward>3.18||g.hp<=0||g.hp>=g.stats.hp_max)return;
    if(locked&&(signal.covers(g.p.x,g.p.z)||signal.covers(medic.p.x,medic.p.z)))return;
    if(dist(medic.p,g.p)>7.25)return;
    pending=false;supply--;heals++;medic.threat+=3800;
    const amount=min(g.stats.hp_max-g.hp,Math.round(g.stats.hp_max*.25));
    g.hp+=amount;fx.number(g.p,'+'+amount,'#9cfad4');fx.play('gain');
  }
  function step(t,dt,move,elapsed,signal,hitBoss){
    cooldown=max(0,cooldown-dt);
    const low=g.hp>0&&g.hp/g.stats.hp_max<.45;
    if(call){
      const exposed=locked&&signal.covers(g.p.x,g.p.z);
      if(asked&&low&&!red&&cooldown===0&&!exposed)enlist();
      else if(asked&&low&&exposed)fx.note(L('還在紅區裡。先退出去，再按 Q 求援','Still in the red zone. Step clear, then press Q for help'),1.6);
      else if(low&&!told&&!rescuer)fx.note(L('生命偏低　退出紅區後按 Q 求援','Low health. Step clear of the red zone, then press Q for help'),2.4);
      told=low;asked=false;
    }else if(low&&!red&&cooldown===0)enlist();
    red=low&&(!!rescuer||red);
    const decay=Math.exp(-dt*.195);
    hero.threat*=decay;
    recoverWounded(dt);
    if(rescuer&&(rescuer.down||rescuer.ward<=0)){
      // If the medic never reached us, allow another Q after the cooldown.
      if(call&&pending){
        red=false;
        if(low)fx.note(L('沒有接到救援。靠近同伴，冷卻後再按 Q','Missed the rescue. Move close and press Q again after cooldown.'),2);
      }
      pending=false;medic=rescuer=null;
    }
    if(move==='stun'&&size>2&&elapsed>=fireTime-.24&&!attacker){
      // A wounded frontliner may still be circling a broken post.
      // The closest available sword takes the opening on that wave.
      attacker=members.filter(m=>m.team===team&&!m.primary&&!m.down&&m.retreat<=0&&m!==medic)
        .sort((a,b)=>dist(a.p,boss)-dist(b.p,boss))[0];
      if(attacker)attacker.strike=.56;
    }
    // Rendering detail has no influence on attack decisions or collision.
    escorting=0;
    for(const m of members){
      m.threat*=decay;
      m.ward=max(0,m.ward-dt);m.hit=max(0,m.hit-dt*3.2);
      m.guard=max(0,m.guard-dt);m.strike=max(0,m.strike-dt);
      if(m.primary||m.down)continue;
      m.tending=medic===m&&pending&&medic!==rescuer&&g.hp<g.stats.hp_max;
      let [x,z]=station(m.id,m.team,team);
      if(m.retreat>0){
        x=wingOf(m)*(6.1+.29*(m.id%6));z=2.15+m.id%3;
      }else if(m.ward>0){
        x=m.flank*2.97;z=-.41;
      }else if(m.tending){
        x=postClear(g.p,wingOf(m));z=max(1.94,g.p.z+1.4);
      }else if(m===attacker){
        x=wingOf(m)*2.39;z=-3.57;
      }else if(m.team>=3&&m.team<=4){
        const escort=members.find(q=>q.retreat>0&&Math.sign(q.p.x)===Math.sign(x));
        if(escort&&m.id%6===0){
          escorting++;x=escort.p.x+Math.sign(x)*1.25;z=escort.p.z+.76;
        }
      }
      if(locked&&target===m&&!m.retreat){x=m.p.x;z=m.p.z}
      approach(m,x,z,dt);
    }
    attemptAid(signal);
    if(move==='stun'&&size>2&&elapsed>=fireTime){
      if(attacker&&!attacker.primary&&!attacker.down&&!attacker.retreat&&dist(attacker.p,boss)<4.95){
        hitBoss(305,false,attacker);
      }
      attacker=null;fireTime+=1.43;
    }
    if(move!=='stun')attacker=null;
    const aimed=locked&&target!==hero;
    crowd.render(members,t,aimed?target?.id:rescuer?.id,g.p,g.raidLow!==false,boss,locked,aimed);
  }
  function formation(state){
    if(partner.down)return {x:partner.p.x,z:partner.p.z,down:true};
    if(['yield','dash','stun','cancel'].includes(state))return null;
    if(locked&&target===partner&&!partner.retreat)return {x:partner.p.x,z:partner.p.z};
    if(partner.retreat>0)return {x:partner.p.x>0?2.56:-2.56,z:4.62};
    if(partner.ward>0)return {x:partner.flank*2.92,z:-.35};
    return null;
  }
  function outcome(){
    const playerLast=latest===hero;
    const playerDamage=hero.damage,aiDamage=members.reduce((n,m)=>n+m.damage,0);
    const base=2000*playerDamage/max(1,playerDamage+aiDamage);
    return {size,playerLast,exp:Math.round(base*(playerLast?1.15:1)),playerDamage,aiDamage,lastName:name(latest||hero)};
  }
  function hud(){
    const current=locked?target:rescuer||hero;
    const label=current?name(current):L('柱角','Post');
    return {size,alive:Number(g.hp>0)+members.filter(m=>!m.down).length,target:label,locked,rescue:!!rescuer,
      heals,team,partnerHp:Math.round(100*partner.hp/partner.total),aiDamage:outcome().aiDamage,playerDamage:hero.damage,
      aim,lockedId:locked?target?.id??-1:null,victims:lastVictims,lastHit,
      retreating:members.filter(m=>!m.down&&m.retreat>0).length,escorting,saves,supply};
  }
  return {reset,begin,step,damageCohort,formation,hud,outcome,recover,crystal,
    tally:(m,n)=>tally(m||hero,n),get ally(){return partner},
    hide:crowd.hide,dispose:crowd.dispose};
}
