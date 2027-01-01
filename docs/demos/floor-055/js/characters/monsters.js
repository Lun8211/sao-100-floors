/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 怪物
 * 職責：霜狼、白狼、鑄鐵蠍等怪物建模與智能
 * 來源：原單檔 index.html 第 3317–3521 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：Part, angDiff, angLerp, burst, clamp, collide, damagePlayer, lerp, makeLabel, makeShield, makeSword, nightT, placeLabel, player, rnd, rr, scene, sfx, smooth, std, vcMatFlat
 * 匯出（kernel 共享）：glowEyes, monsters, updateMonster
 */

let kernel;


function glowEyes(parent,x,y,z,spread,color,r){
  [-1,1].forEach(function(s){
    var m=new kernel.THREE.Mesh(new kernel.THREE.SphereGeometry(r||0.035,10,8),
      kernel.std({color:color,emissive:color,emissiveIntensity:2.4,roughness:.3}));
    m.position.set(x+s*spread,y,z);parent.add(m);});
}

function makeFrozenBone(){
  var g=new kernel.THREE.Group(),hips=new kernel.THREE.Group();hips.position.y=1.02;g.add(hips);
  var B=0xd4dde4,ICE=0x8fc4de,D=0x39434e;
  var t=new kernel.Part();
  t.cyl(B,0,0.18,0,0.05,0.06,0.55);
  for(var i=0;i<5;i++){var y=0.06+i*0.115,r=0.24-Math.abs(i-2)*0.035;
    t.add(new kernel.THREE.TorusGeometry(r,0.028,6,18),B,0,y,0,{rx:Math.PI/2-0.16,sz:1});}
  t.sph(D,0,0.02,0,0.17,{sx:1.15,sy:0.7,sz:0.8});
  t.box(0x2c3642,0,0.3,-0.13,0.44,0.52,0.09,{rx:0.1});        /* rusted back plate */
  for(var k=0;k<6;k++)t.cone(ICE,kernel.rr(-.2,.2),0.2+k*0.09,-0.2,0.05,kernel.rr(.25,.5),{rx:-0.7,rz:kernel.rr(-.4,.4)});
  t.box(0x24303c,0,-0.14,-0.04,0.4,0.34,0.24);                 /* tattered skirt */
  hips.add(t.mesh());
  var head=new kernel.THREE.Group();head.position.set(0,0.62,0);hips.add(head);
  var hp=new kernel.Part();
  hp.sph(B,0,0.16,0,0.155,{sx:0.86,sy:1.05,sz:0.95});
  hp.box(B,0,0.02,0.05,0.15,0.1,0.16);
  for(var j=0;j<6;j++)hp.box(0xf0f4f6,-0.06+j*0.024,-0.035,0.13,0.018,0.06,0.02);
  hp.sph(0x10161e,-0.06,0.17,0.12,0.05,{sz:0.5});
  hp.sph(0x10161e,0.06,0.17,0.12,0.05,{sz:0.5});
  hp.cone(0x10161e,0,0.1,0.14,0.028,0.07,{rx:Math.PI});
  hp.sph(0x5a6a78,0,0.24,-0.03,0.17,{sx:0.95,sy:0.82,sz:1.0});  /* broken helm */
  hp.box(0x5a6a78,0.1,0.3,0.06,0.16,0.2,0.16,{rz:0.4});
  for(var q=0;q<4;q++)hp.cone(ICE,kernel.rr(-.14,.14),0.4,kernel.rr(-.1,.05),0.04,kernel.rr(.2,.42),{rz:kernel.rr(-.5,.5)});
  head.add(hp.mesh());
  kernel.glowEyes(head,0,0.17,0.145,0.06,0x6fd4ff,0.032);
  function limb(x,y,z,upper,lower,claw){
    var grp=new kernel.THREE.Group();grp.position.set(x,y,z);hips.add(grp);
    var p=new kernel.Part();
    p.cyl(B,0,-upper/2,0,0.035,0.045,upper);
    p.sph(B,0,0,0,0.075);p.sph(B,0,-upper,0,0.065);
    p.cyl(B,0,-upper-lower/2+0.04,0.05,0.03,0.038,lower,{rx:-0.18});
    p.cone(ICE,0.06,-upper*0.6,-0.05,0.04,0.3,{rz:-0.6});
    if(claw)for(var i=0;i<4;i++)p.cyl(B,-0.05+i*0.035,-upper-lower-0.02,0.14,0.012,0.016,0.16,{rx:0.5});
    else p.box(B,0,-upper-lower-0.02,0.07,0.1,0.06,0.28);
    grp.add(p.mesh());return grp;
  }
  var armL=limb(-0.28,0.52,0,0.36,0.34,true),armR=limb(0.28,0.52,0,0.36,0.34,true);
  var legL=limb(-0.13,-0.04,0,0.46,0.44,false),legR=limb(0.13,-0.04,0,0.46,0.44,false);
  var sword=kernel.makeSword(0x9fc4d8,0x39434e,1.15);
  sword.position.set(0,-0.72,0.12);sword.rotation.x=2.4;armR.add(sword);
  var sh=kernel.makeShield(0x39434e,0x8fc4de);sh.position.set(-0.08,-0.62,0.1);sh.rotation.y=-0.3;armL.add(sh);
  return {g:g,hips:hips,head:head,armL:armL,armR:armR,legL:legL,legR:legR,kind:"bone"};
}

function makeWolf(){
  var g=new kernel.THREE.Group(),body=new kernel.THREE.Group();body.position.y=0.92;g.add(body);
  var F=0x9aa6b2,W=0xe2e9f0,D=0x4a5560;
  var p=new kernel.Part();
  p.cap(F,0,0,-0.05,0.34,0.72,{rx:Math.PI/2,sx:0.88});
  p.sph(W,0,-0.1,0.05,0.32,{sx:0.82,sy:0.8,sz:1.5});
  p.sph(F,0,0.14,0.42,0.36,{sx:0.95,sy:0.95,sz:0.9});          /* mane */
  for(var i=0;i<9;i++)p.cone(D,kernel.rr(-.16,.16),0.38,0.5-i*0.13,0.09,0.3,{rx:-0.5,rz:kernel.rr(-.3,.3)});
  body.add(p.mesh(kernel.vcMatFlat));
  var head=new kernel.THREE.Group();head.position.set(0,0.22,0.72);body.add(head);
  var hp=new kernel.Part();
  hp.sph(F,0,0.05,0,0.21,{sx:0.85,sy:0.9,sz:1.0});
  hp.box(W,0,-0.03,0.26,0.2,0.17,0.34);
  hp.box(0x1c222a,0,0.03,0.44,0.11,0.09,0.08);
  hp.box(0x5a2e2e,0,-0.13,0.24,0.16,0.05,0.3);
  for(var j=0;j<6;j++)hp.cone(0xf4f6f8,-0.075+(j%3)*0.075,-0.13,0.16+Math.floor(j/3)*0.16,0.018,0.09,{rx:Math.PI});
  [-1,1].forEach(function(s){
    hp.cone(F,s*0.14,0.3,-0.05,0.09,0.3,{rz:-s*0.24});
    hp.cone(0x6a5560,s*0.14,0.28,-0.01,0.05,0.2,{rz:-s*0.24});
    hp.box(D,s*0.17,-0.02,0.02,0.08,0.3,0.16,{rz:s*0.3});});
  head.add(hp.mesh(kernel.vcMatFlat));
  kernel.glowEyes(head,0,0.12,0.18,0.1,0xffb43e,0.038);
  var legs=[];
  [[-0.2,0.42],[0.2,0.42],[-0.2,-0.52],[0.2,-0.52]].forEach(function(q,i){
    var grp=new kernel.THREE.Group();grp.position.set(q[0],-0.12,q[1]);body.add(grp);
    var lp=new kernel.Part();
    lp.cap(F,0,-0.22,0,0.105,0.24);
    lp.cap(W,0,-0.56,i<2?0.02:-0.04,0.07,0.24);
    lp.box(D,0,-0.8,0.06,0.13,0.09,0.24);
    grp.add(lp.mesh(kernel.vcMatFlat));legs.push(grp);
  });
  var tail=new kernel.THREE.Group();tail.position.set(0,0.16,-0.72);body.add(tail);
  var tp=new kernel.Part();
  tp.cap(F,0,-0.08,-0.3,0.1,0.42,{rx:Math.PI/2+0.5});
  tp.cone(W,0,-0.3,-0.62,0.11,0.34,{rx:-2.2});
  tail.add(tp.mesh(kernel.vcMatFlat));
  return {g:g,hips:body,head:head,legs:legs,tail:tail,kind:"wolf"};
}

function makeScorpion(){
  var g=new kernel.THREE.Group(),body=new kernel.THREE.Group();body.position.y=0.72;g.add(body);
  var S=0x6a4a30,D=0x3c2a1a,M=0x8a6a4a,IRON=0x5a6068;
  var p=new kernel.Part();
  for(var i=0;i<6;i++){
    var z=0.55-i*0.3,r=0.42-Math.abs(i-1.6)*0.055;
    p.sph(i%2?S:M,0,0.02-Math.abs(i-1.5)*0.02,z,r,{sx:1.12,sy:0.62,sz:0.72});
    p.box(IRON,0,0.24,z,0.3,0.09,0.2,{rx:0.1});
    p.cone(IRON,0,0.36,z-0.05,0.06,0.26,{rx:-0.4});
  }
  p.sph(D,0,0,0.82,0.3,{sx:1.1,sy:0.7,sz:0.8});
  body.add(p.mesh());
  var head=new kernel.THREE.Group();head.position.set(0,0.08,0.95);body.add(head);
  kernel.glowEyes(head,0,0.1,0.14,0.11,0xff5a2e,0.045);
  kernel.glowEyes(head,0,0.16,0.05,0.2,0xff5a2e,0.028);
  var claws=[];
  [-1,1].forEach(function(s){
    var grp=new kernel.THREE.Group();grp.position.set(s*0.36,0,0.7);body.add(grp);
    var cp=new kernel.Part();
    cp.cap(S,s*0.22,0.05,0.22,0.11,0.3,{rz:s*1.0,rx:-0.5});
    cp.sph(M,s*0.44,0.14,0.48,0.24,{sx:0.75,sy:0.7,sz:1.25});
    cp.cone(D,s*0.4,0.14,0.92,0.1,0.5,{rx:Math.PI/2});
    cp.cone(D,s*0.56,0.2,0.88,0.08,0.44,{rx:Math.PI/2,ry:-s*0.35});
    for(var i=0;i<4;i++)cp.cone(IRON,s*0.44,0.34,0.3+i*0.14,0.045,0.16,{});
    grp.add(cp.mesh());claws.push(grp);
  });
  var legs=[];
  for(var i2=0;i2<4;i2++)[-1,1].forEach(function(s){
    var grp=new kernel.THREE.Group();grp.position.set(s*0.36,-0.08,0.5-i2*0.34);body.add(grp);
    var lp=new kernel.Part();
    lp.cyl(D,s*0.3,0.14,0,0.045,0.06,0.68,{rz:s*1.15});
    lp.cyl(D,s*0.62,-0.22,0,0.02,0.045,0.8,{rz:s*0.32});
    lp.sph(S,s*0.58,0.22,0,0.09);
    grp.add(lp.mesh());legs.push(grp);
  });
  /* arched iron tail */
  var tail=new kernel.THREE.Group();tail.position.set(0,0.1,-1.05);body.add(tail);
  var tp=new kernel.Part(),px=0,py=0,pz=0;
  for(var k=0;k<7;k++){
    var a=k/6*Math.PI*0.92;
    py=Math.sin(a)*1.25;pz=-Math.cos(a)*0.85+0.1;
    tp.sph(k%2?S:IRON,0,py,pz,0.17-k*0.012,{sy:0.85});
    tp.cone(IRON,0,py+0.16,pz,0.05,0.2,{rx:-0.3});
  }
  tp.cone(0xc43a1e,0,1.28,0.98,0.11,0.55,{rx:2.5});
  tp.sph(0x8c2a14,0,1.18,0.82,0.15,{sz:1.3});
  tail.add(tp.mesh());
  return {g:g,hips:body,head:head,legs:legs,claws:claws,tail:tail,kind:"scorp"};
}

function addMonster(def){
  var rig=def.kind==="bone"?makeFrozenBone():def.kind==="wolf"?makeWolf():makeScorpion();
  rig.g.position.set(def.x,0,def.z);kernel.scene.add(rig.g);
  var m={def:def,rig:rig,x:def.x,z:def.z,home:{x:def.x,z:def.z},yaw:kernel.rnd()*6.28,
    hp:def.hp,maxHp:def.hp,state:"patrol",t:kernel.rr(0,3),tx:def.x,tz:def.z,speed:0,
    phase:kernel.rnd()*6.28,alert:0,atkCd:0,stagger:0,dead:0,windup:0,
    label:kernel.makeLabel(def.name,"Lv."+def.lv,true)};
  kernel.monsters.push(m);return m;
}


function animateMonster(m,t,dt){
  var r=m.rig;
  if(r.kind&&r.kind.indexOf("wild-")===0&&kernel.animateWildMonster){
    kernel.animateWildMonster(m,t,dt);return;}m.phase+=m.speed*dt*(r.kind==="wolf"?3.4:2.4);
  var ph=m.phase,walk=kernel.clamp(m.speed/3,0,1),atk=m.atkAnim||0;
  if(r.kind==="bone"){
    r.hips.position.y=1.02+Math.abs(Math.cos(ph))*0.05*walk+Math.sin(t*1.3+m.x)*0.015;
    r.hips.rotation.x=0.14+walk*0.12+(m.state==="chase"?0.12:0);
    r.hips.rotation.z=Math.sin(ph)*0.08*walk;
    r.legL.rotation.x=Math.sin(ph)*0.62*walk;
    r.legR.rotation.x=Math.sin(ph+Math.PI)*0.62*walk;
    r.armL.rotation.x=-0.5+Math.sin(ph+Math.PI)*0.3*walk;
    r.armL.rotation.z=0.35;
    if(atk>0){var k=1-atk;
      r.armR.rotation.x=k<0.45?kernel.lerp(-0.4,-2.6,kernel.smooth(k/0.45)):kernel.lerp(-2.6,0.7,Math.pow((k-0.45)/0.55,1.6));
      r.hips.rotation.y=k<0.45?kernel.lerp(0,-0.45,k/0.45):kernel.lerp(-0.45,0.5,(k-0.45)/0.55);
    }else{r.armR.rotation.x=-0.35+Math.sin(ph)*0.34*walk;r.hips.rotation.y=Math.sin(ph)*0.1*walk;}
    r.armR.rotation.z=-0.28;
    r.head.rotation.y=kernel.clamp(m.look||0,-0.9,0.9);
    r.head.rotation.x=0.12+Math.sin(t*2.1+m.z)*0.06;
    r.head.rotation.z=Math.sin(t*0.7+m.x)*0.12;
  }else if(r.kind==="wolf"){
    var run=kernel.clamp(m.speed/6,0,1);
    r.hips.position.y=0.92+Math.abs(Math.sin(ph))*(0.04*walk+0.09*run);
    r.hips.rotation.x=Math.sin(ph)*0.07*run+(atk>0?-0.3*Math.sin((1-atk)*Math.PI):0);
    r.legs.forEach(function(l,i){
      var off=(i===0||i===3)?0:Math.PI;
      l.rotation.x=Math.sin(ph+off)*(0.45*walk+0.4*run);});
    r.head.rotation.x=(m.state==="chase"?0.18:-0.02)+Math.sin(t*1.8+m.x)*0.05+(atk>0?0.4*Math.sin((1-atk)*Math.PI):0);
    r.head.rotation.y=kernel.clamp(m.look||0,-0.7,0.7);
    r.tail.rotation.y=Math.sin(t*3+m.x)*0.22;
    r.tail.rotation.x=m.state==="chase"?-0.35:0.1;
  }else{
    r.hips.position.y=0.72+Math.sin(ph*2)*0.03*walk;
    r.hips.rotation.z=Math.sin(ph)*0.05*walk;
    r.legs.forEach(function(l,i){l.rotation.y=Math.sin(ph+(i%4)*1.57)*0.3*walk;
      l.rotation.z=Math.sin(ph*2+i)*0.06*walk;});
    r.claws.forEach(function(c,i){
      c.rotation.x=-0.12+Math.sin(t*2.2+i*2.4+m.x)*0.12-(atk>0&&i===1?0.7*Math.sin((1-atk)*Math.PI):0);
      c.rotation.y=(i?1:-1)*(0.1+Math.sin(t*1.6+m.z)*0.1);});
    r.tail.rotation.x=(m.state==="chase"?-0.28:0.05)+Math.sin(t*1.9+m.x)*0.08-(atk>0?0.85*Math.sin(Math.pow(1-atk,1.4)*Math.PI):0);
    r.tail.rotation.y=Math.sin(t*1.2+m.z)*0.14;
  }
  if(m.stagger>0){
    r.hips.rotation.x-=m.stagger*0.5;
    r.g.position.x+=Math.sin(t*60)*0.02*m.stagger;
  }
  r.g.rotation.y=m.yaw;
}

function updateMonster(m,t,dt){
  var def=m.def;
  if(m.dead>0){
    m.dead-=dt;m.label.el.style.display="none";m.label.bubble.style.display="none";
    if(m.dead<=0){m.hp=m.maxHp;m.x=m.home.x;m.z=m.home.z;m.state="patrol";m.rig.g.visible=true;
      kernel.burst(m.x,1.4,m.z,26,0x8fc4e8,3,2);}
    return;
  }
  var dx=kernel.player.pos.x-m.x,dz=kernel.player.pos.z-m.z,dist=Math.hypot(dx,dz);
  var playerInCity=Math.abs(kernel.player.pos.x)<47&&Math.abs(kernel.player.pos.z)<35;
  var toPlayer=Math.atan2(dx,dz);
  var seen=false,heard=false;
  if(!playerInCity&&kernel.player.hp>0){
    var sight=kernel.nightT>0.5?15:21;
    if(dist<sight&&Math.abs(kernel.angDiff(m.yaw,toPlayer))<1.15)seen=true;
    if(dist<5.5)seen=true;
    var hearR=4+kernel.player.speedNow*1.7+(kernel.player.sprinting?5:0);
    if(dist<hearR&&kernel.player.speedNow>1.2)heard=true;
  }
  m.atkCd-=dt;m.stagger=Math.max(0,m.stagger-dt*2.4);
  if(m.atkAnim>0)m.atkAnim=Math.max(0,m.atkAnim-dt*1.7);
  m.speed=0;m.look=0;
  var moveTo=function(tx,tz,sp,stop){
    var vx=tx-m.x,vz=tz-m.z,d=Math.hypot(vx,vz);
    if(d<(stop||0.4))return d;
    vx/=d;vz/=d;
    kernel.monsters.forEach(function(o){if(o!==m&&o.dead<=0){
      var ox=m.x-o.x,oz=m.z-o.z,od=Math.hypot(ox,oz);
      if(od<2.4&&od>0.01){vx+=ox/od*0.8;vz+=oz/od*0.8;}}});
    var vl=Math.hypot(vx,vz);vx/=vl;vz/=vl;
    m.x+=vx*sp*dt;m.z+=vz*sp*dt;
    var p={x:m.x,z:m.z};kernel.collide(p,0.75,0);m.x=p.x;m.z=p.z;
    m.speed=sp;
    m.yaw=kernel.angLerp(m.yaw,Math.atan2(vx,vz),1-Math.pow(0.004,dt));
    return d;
  };
  if(m.state==="patrol"){
    m.t-=dt;
    if(moveTo(m.tx,m.tz,def.spd*0.32,0.8)<1.0||m.t<-6){
      if(m.t<=0){m.t=kernel.rr(2,6);
        m.tx=m.home.x+kernel.rr(-11,11);m.tz=m.home.z+kernel.rr(-9,9);
        if(Math.abs(m.tx)<53)m.tx=m.home.x;}
    }
    if(seen||heard){m.state="alert";m.t=heard&&!seen?1.5:0.55;m.alertX=kernel.player.pos.x;m.alertZ=kernel.player.pos.z;
      kernel.sfx("alert");}
  }else if(m.state==="alert"){
    m.t-=dt;
    m.yaw=kernel.angLerp(m.yaw,Math.atan2(m.alertX-m.x,m.alertZ-m.z),dt*4);
    m.look=Math.sin(t*5.5)*0.5;
    if(seen)m.t-=dt*1.6;
    if(m.t<=0){
      if(seen||dist<9){m.state="chase";kernel.sfx(m.rig.kind==="wolf"?"howl":"roar");
        if(def.pack)kernel.monsters.forEach(function(o){
          if(o.def.pack===def.pack&&o!==m&&o.state!=="chase"&&o.dead<=0){o.state="chase";}});}
      else m.state="patrol";
    }
  }else if(m.state==="chase"){
    if(playerInCity||dist>46||kernel.player.hp<=0){m.state="return";}
    else if(m.stagger>0.25){m.yaw=kernel.angLerp(m.yaw,toPlayer,dt*3);}
    else{
      var flank=def.pack?Math.sin(t*0.7+m.home.x)*2.6:0;
      var tx=kernel.player.pos.x+Math.cos(toPlayer)*flank*(dist>5?1:0.15);
      var tz=kernel.player.pos.z-Math.sin(toPlayer)*flank*(dist>5?1:0.15);
      if(dist>def.range)moveTo(tx,tz,def.spd*(dist>14?1.12:1),0.2);
      else{
        m.yaw=kernel.angLerp(m.yaw,toPlayer,dt*6);
        if(m.atkCd<=0){
          m.atkCd=kernel.rr(1.15,1.7);m.atkAnim=1;m.windup=0.34;
          kernel.sfx(m.rig.kind==="scorp"?"sting":"swingE");
        }
      }
    }
    if(m.windup>0){m.windup-=dt;
      if(m.windup<=0&&dist<def.range+0.9&&Math.abs(kernel.player.pos.y)<2.6)
        kernel.damagePlayer(def.dmg*kernel.rr(0.82,1.18),m.x,m.z,def.name);}
  }else if(m.state==="return"){
    if(moveTo(m.home.x,m.home.z,def.spd*0.7,1.2)<1.6){m.state="patrol";m.hp=Math.min(m.maxHp,m.hp+m.maxHp*0.4);}
    if(seen&&dist<11)m.state="chase";
  }
  m.rig.g.position.set(m.x,0,m.z);
  animateMonster(m,t,dt);
  m.label.mark.textContent=m.state==="alert"?"?":m.state==="chase"?"!":"";
  m.label.mark.className="mark"+(m.state==="chase"?" red":"");
  if(m.label.fill)m.label.fill.style.width=kernel.clamp(m.hp/m.maxHp*100,0,100)+"%";
  if(m.label.bar)m.label.bar.style.display=m.hp<m.maxHp||m.state==="chase"?"block":"none";
  m.label.bubbleT-=dt;
  kernel.placeLabel(m.label,m.x,m.rig.kind==="bone"?2.55:m.rig.kind==="wolf"?1.95:2.5,m.z,46);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.glowEyes = glowEyes;
  kernel.updateMonster = updateMonster;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ monsters ============ */
kernel.monsters = [];

addMonster({kind:"bone",name:"凍骨 Frozen Bone",lv:74,x:-68,z:-12,hp:5200,dmg:640,spd:3.4,range:2.3,xp:"凍骨碎片"});

addMonster({kind:"bone",name:"凍骨 Frozen Bone",lv:75,x:-80,z:14,hp:5600,dmg:680,spd:3.5,range:2.3,xp:"凍骨碎片"});

addMonster({kind:"bone",name:"凍骨衛士",lv:76,x:-86,z:-30,hp:6400,dmg:740,spd:3.3,range:2.4,xp:"霜紋鋼片"});

addMonster({kind:"wolf",name:"雪原白狼",lv:73,x:-64,z:22,hp:3800,dmg:520,spd:6.2,range:2.0,pack:"wolf",xp:"白狼毛皮"});

addMonster({kind:"wolf",name:"雪原白狼",lv:73,x:-72,z:28,hp:3800,dmg:520,spd:6.4,range:2.0,pack:"wolf",xp:"白狼毛皮"});

addMonster({kind:"wolf",name:"雪原狼王",lv:76,x:-78,z:34,hp:6800,dmg:780,spd:6.0,range:2.2,pack:"wolf",xp:"狼王獠牙"});

addMonster({kind:"scorp",name:"鑄鐵蠍",lv:74,x:68,z:-8,hp:5800,dmg:700,spd:3.8,range:2.6,xp:"鑄鐵甲殼"});

addMonster({kind:"scorp",name:"鑄鐵蠍",lv:75,x:80,z:16,hp:6200,dmg:740,spd:3.9,range:2.6,xp:"鑄鐵甲殼"});

addMonster({kind:"scorp",name:"裂谷蠍衛",lv:77,x:92,z:-2,hp:7800,dmg:860,spd:3.7,range:2.8,xp:"蠍尾毒囊"});

addMonster({kind:"bone",name:"峽谷遺骸",lv:74,x:74,z:30,hp:5000,dmg:620,spd:3.4,range:2.3,xp:"風化骨片"});
}
