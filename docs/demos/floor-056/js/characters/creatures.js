/**
 * 第 56 層 帕尼村與巨樹古道 — 野外生態
 * 職責：岩蜥、山羊、野犬、鐵甲幼蛇與訓練假人
 * 來源：原單檔 index.html 第 4420–4615 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：BRASS, CAP, CONE, CYL, RB, SPH, TAU, TOR, V3, beam, collide, flushBuckets, groundH, lathe, limbSeg, mulberry, put, rockGeo, rr, scene, steelC, tex, tube
 * 匯出（kernel 共享）：DUMMY, buildCreatures, buildDummy, creatures, dummy, dummyWob
 */

let kernel;
let SPECIES;


/* 位置雜湊微噪點：打破 lathe/圓柱的完美曲面（同座標位移一致不裂縫） */
function jitterGeo(geo,amp,seed){
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const h=Math.sin(x*12.9898+y*78.233+z*37.719+(seed||0)*17.17)*43758.5453;
    const n=(h-Math.floor(h)-.5)*amp,r=Math.hypot(x,z)||1;
    p.setXYZ(i,x+x/r*n,y+n*.4,z+z/r*n);
  }
  geo.computeVertexNormals();return geo;
}
/* 沿 +Z 的收分輪廓體（身體/頭）：lathe 繞 Y 後轉向，非圓球拼湊 */
function profileZ(pts,seg,amp,seed){
  const g=kernel.lathe(pts,seg||14);g.rotateX(Math.PI/2);
  return amp?jitterGeo(g,amp,seed):g;
}

function creatureLeg(root,x,y,z,o){
  const g=new kernel.THREE.Group();g.position.set(x,y,z);root.add(g);
  g.add(kernel.limbSeg(c=>{
    if(o.thigh) // 後腿大腿：倒角盒肌塊 + 收分上段
      c.put(kernel.RB(.17,.36,.27,.06),o.col,0,-.1,-.03,{rx:.22});
    c.put(kernel.CYL((o.r||.07)*.82,(o.r||.07)*1.3,o.upper||.22,9),o.col,0,-(o.upper||.22)/2-.05,0,{});
    c.put(kernel.CYL((o.r||.07)*.62,(o.r||.07)*.85,o.lower||.34,9),o.lowerCol||o.col,
      0,-(o.upper||.22)-(o.lower||.34)/2-.08,.025,{rx:o.bend||.08});
    if(o.tuft) // 膝/踝毛簇
      c.put(kernel.CONE(.075,.2,7),o.tuftCol||o.col,0,-(o.upper||.22)-.1,-.05,{rx:Math.PI-.5,sz:.6});
    if(o.splitHoof){ // 山羊分趾蹄：兩枚前傾倒角趾
      [-1,1].forEach(s=>c.put(kernel.RB(.055,.07,.17,.02),o.foot||0x2c241c,s*.035,-y+.04,.08,{ry:s*-.14,rx:.1}));
      c.put(kernel.RB(.1,.05,.08,.015),o.foot||0x2c241c,0,-y+.075,-.01,{});
    }else
      c.put(kernel.RB(.11,.075,.2,.025),o.foot||0x2c241c,0,-y+.045,.07,{});
    if(o.claws)for(let i=-1;i<=1;i++)
      c.put(kernel.CONE(.025,.16,6),0xd8cdb6,i*.055,-y+.055,.2,{rx:1.35});
  }));
  return g;
}

function makeQuadruped(type,seed){
  const R=kernel.mulberry(seed*97+13),root=new kernel.THREE.Group();
  const body=new kernel.THREE.Group();root.add(body);
  let head,tail,legs=[],jaw=null;
  if(type==="lizard"){
    body.position.y=.5;
    body.add(kernel.limbSeg(c=>{
      c.put(kernel.SPH(.58,18,12),0x6d6252,0,0,-.08,{sx:.82,sy:.58,sz:1.72});
      c.put(kernel.SPH(.5,16,11),0x8a7a62,0,-.1,.12,{sx:.76,sy:.48,sz:1.45});
      for(let i=0;i<9;i++){
        const z=.72-i*.2,s=1-Math.abs(i-3)*.09;
        c.put(kernel.CONE(.17*s,.48*s,6),i%2?0x4c4438:0x7d6c50,0,.38*s,z,{rx:-.28,sx:.38});
        [-1,1].forEach(sx=>c.put(kernel.SPH(.13,9,7),0x574c3e,sx*.38,.2,z+.05,{sx:.7,sy:.55,sz:1.15}));
      }
      for(let i=0;i<26;i++)c.put(kernel.SPH(.055+R()*.05,7,5),R()>.5?0x4c4438:0x9a8870,
        (R()-.5)*.72,.18+R()*.18,.75-R()*1.7,{sy:.55});
    }));
    head=new kernel.THREE.Group();head.position.set(0,.58,.98);root.add(head);
    head.add(kernel.limbSeg(c=>{
      c.put(kernel.RB(.56,.34,.72,.1),0x6d6252,0,0,0,{});
      c.put(kernel.RB(.42,.24,.52,.08),0x7d6c50,0,-.04,.48,{});
      [-1,1].forEach(s=>{
        c.put(kernel.SPH(.075,10,8),0xff9a34,s*.27,.12,.28,{sx:.65,sy:1.15});
        c.put(kernel.CONE(.07,.34,6),0x4c4438,s*.3,.28,-.08,{rz:s*-.55,rx:-.35,sx:.6});
        c.put(kernel.SPH(.045,7,5),0x2c241c,s*.13,.08,.72,{});
        for(let i=0;i<5;i++)c.put(kernel.CONE(.028,.15,6),0xe0d2b2,s*(.18-i*.012),-.18,.62-i*.16,{rx:Math.PI});
      });
    }));
    jaw=new kernel.THREE.Group();jaw.position.set(0,-.16,-.05);head.add(jaw);
    jaw.add(kernel.limbSeg(c=>{
      c.put(kernel.RB(.38,.1,.72,.04),0x8a7a62,0,-.04,.32,{});
      c.put(kernel.RB(.2,.035,.48,.012),0x8e3a42,0,.025,.38,{});
    }));
    tail=new kernel.THREE.Group();tail.position.set(0,.48,-1.0);root.add(tail);
    tail.add(kernel.limbSeg(c=>{
      c.put(kernel.tube([[0,0,0],[.08,-.05,-.7],[-.05,-.12,-1.35],[.12,-.18,-1.95]],.13,16,8),0x6d6252,0,0,0,{});
      for(let i=0;i<7;i++)c.put(kernel.CONE(.1-i*.008,.3-i*.025,6),0x4c4438,Math.sin(i)*.06,.14-i*.025,-.2-i*.26,{rx:-.35,sx:.4});
    }));
    legs=[[-.46,.62],[.46,.62],[-.48,-.68],[.48,-.68]].map(p=>{
      const g=creatureLeg(root,p[0],.42,p[1],{col:0x625642,lowerCol:0x7d6c50,r:.09,upper:.16,lower:.2,claws:true,bend:.25});
      g.rotation.z=p[0]<0?.42:-.42;return g;
    });
  }else if(type==="goat"){
    /* Gemini：非圓球拼湊——身體/頭用 lathe 輪廓體、毛用下垂錐簇、
       角用漸細分段管、腿用收分柱+分趾蹄（creatureLeg splitHoof） */
    const wool=R()>.5?0xd8d0c0:0xb8aa94,wool2=0xcabfa8,dark=R()>.5?0x5a4a3a:0x3e3830;
    body.position.y=.86;
    body.add(kernel.limbSeg(c=>{
      // 軀幹：後臀圓收、腹垂、肩隆起的輪廓（軸向 +Z 為頭側），側面壓扁
      c.put(profileZ([[.02,-.8],[.3,-.7],[.44,-.4],[.485,-.02],[.46,.32],[.38,.6],[.24,.8],[.02,.88]],15,.035,seed),
        wool,0,0,-.02,{sx:.8,sy:1.02});
      // 頸：前傾收分柱銜接頭部
      c.put(kernel.CYL(.21,.34,.66,11),wool,0,.24,.68,{rx:.62,sx:.82});
      // 背脊毛簇：沿脊下垂的扁錐，交錯兩色
      for(let i=0;i<9;i++){
        const z=.62-i*.16,s=1-Math.abs(i-4)*.06;
        c.put(kernel.CONE(.15*s,.42*s,7),i%2?wool:wool2,(R()-.5)*.14,.44-Math.abs(i-4)*.02,z,
          {rx:Math.PI-.55,rz:(R()-.5)*.5,sz:.55});
      }
      // 腹側毛裙：兩側下垂錐簇
      [-1,1].forEach(s=>{for(let i=0;i<6;i++)
        c.put(kernel.CONE(.13,.4,7),i%2?wool2:wool,s*.36,.08,.5-i*.2,
          {rx:Math.PI-.25,rz:s*.42,sz:.6})});
      // 胸前鬃毛
      c.put(kernel.CONE(.17,.5,8),wool2,0,-.12,.66,{rx:Math.PI-.3,sz:.6});
      c.put(kernel.TOR(.24,.035),0x8e3038,0,.3,.72,{rx:Math.PI/2-.5});
      c.put(kernel.CYL(.045,.07,.12,9),kernel.BRASS,0,.02,.88,{rx:.3}); // 鈴鐺
    }));
    head=new kernel.THREE.Group();head.position.set(0,1.14,.86);root.add(head);
    head.add(kernel.limbSeg(c=>{
      // 頭顱+口鼻一體輪廓：額寬、鼻樑收分、吻端圓收
      c.put(profileZ([[.02,-.32],[.17,-.24],[.215,-.04],[.185,.14],[.135,.32],[.105,.46],[.02,.54]],14,.02,seed+3),
        wool,0,0,0,{sx:.76,sy:1.06});
      // 下顎薄片 + 鼻頭 + 鼻孔
      c.put(kernel.RB(.15,.07,.4,.03),wool2,0,-.17,.26,{rx:.1});
      c.put(kernel.RB(.13,.09,.1,.035),0x4a382e,0,-.05,.5,{rx:.25});
      [-1,1].forEach(s=>c.put(kernel.RB(.035,.025,.03,.01),0x241a10,s*.04,-.03,.55,{}));
      // 額前毛簇 + 鬍鬚（三束細錐）
      c.put(kernel.CONE(.13,.3,7),wool2,0,.24,.08,{rx:-.5,sz:.6});
      [-.05,0,.05].forEach(dx=>
        c.put(kernel.CONE(.045,.36,6),dark,dx,-.38,.34,{rx:Math.PI-.18,rz:dx*2,sz:.6}));
      [-1,1].forEach(s=>{
        // 眼：橫瞳感小扁盒 + 眉骨
        c.put(kernel.RB(.03,.045,.075,.012),0x241a10,s*.155,.05,.16,{ry:s*.35});
        c.put(kernel.RB(.05,.04,.16,.015),wool2,s*.14,.13,.14,{ry:s*.3,rz:s*-.2});
        // 耳：外耳扁錐下垂 + 內耳淺色小錐
        c.put(kernel.CONE(.085,.34,8),wool,s*.27,-.02,-.04,{rz:s*-1.9,rx:.15,sz:.42});
        c.put(kernel.CONE(.045,.2,7),0xc9a08a,s*.3,-.05,.0,{rz:s*-1.9,rx:.15,sz:.35});
        // 角：弧線分段管，半徑漸細（.062→.026）帶節感
        const horn=[[s*.09,.2,-.04],[s*.2,.42,-.16],[s*.28,.46,-.36],[s*.29,.32,-.56],[s*.22,.14,-.66]];
        const hr=[.062,.052,.042,.032];
        for(let i=0;i<4;i++)
          c.put(kernel.tube([horn[i],
            [(horn[i][0]+horn[i+1][0])/2,(horn[i][1]+horn[i+1][1])/2+.02,(horn[i][2]+horn[i+1][2])/2],
            horn[i+1]],hr[i],8,7),i%2?0x6b5a44:dark,0,0,0,{});
      });
    }));
    tail=new kernel.THREE.Group();tail.position.set(0,1.04,-.8);root.add(tail);
    tail.add(kernel.limbSeg(c=>{
      c.put(kernel.CYL(.045,.075,.3,8),wool,0,.12,-.06,{rx:-.6});
      c.put(kernel.CONE(.12,.4,8),wool2,0,.34,-.14,{rx:-.85,sz:.65});
    }));
    legs=[[-.26,.46],[.26,.46],[-.27,-.54],[.27,-.54]].map((p,i)=>
      creatureLeg(root,p[0],.72,p[1],{col:dark,lowerCol:0x4a3e32,r:.058,upper:.26,lower:.34,
        foot:0x2c241c,splitHoof:true,tuft:true,tuftCol:wool,thigh:i>=2,bend:i>=2?-.12:.1}));
  }else{
    const coat=[0x5d554c,0x6d5a44,0x45484c,0x77644e][seed%4],dark=0x2e2a26;
    body.position.y=.7;
    body.add(kernel.limbSeg(c=>{
      c.put(kernel.SPH(.46,17,12),coat,0,0,-.08,{sx:.72,sy:.78,sz:1.55});
      c.put(kernel.SPH(.4,15,11),coat,0,.05,.48,{sx:.82,sy:.92,sz:.95});
      c.put(kernel.SPH(.38,14,10),dark,0,.18,-.22,{sx:.76,sy:.62,sz:1.25});
      c.put(kernel.SPH(.34,13,9),0xcabfa8,0,-.16,.25,{sx:.68,sy:.58,sz:1.15});
      for(let i=0;i<10;i++)c.put(kernel.CONE(.07,.22,7),dark,0,.38,.55-i*.13,{rx:-.35,sx:.55});
    }));
    head=new kernel.THREE.Group();head.position.set(0,.92,.82);root.add(head);
    head.add(kernel.limbSeg(c=>{
      c.put(kernel.SPH(.26,16,12),coat,0,0,0,{sx:.82,sy:.9,sz:1.05});
      c.put(kernel.RB(.22,.2,.42,.06),0x8a7a68,0,-.08,.3,{rx:.08});
      c.put(kernel.SPH(.075,9,7),0x1c1814,0,-.04,.53,{sx:1.05,sy:.8});
      [-1,1].forEach(s=>{
        c.put(kernel.SPH(.042,8,6),0xffb45e,s*.13,.07,.2,{sx:.65,sy:1.1});
        c.put(kernel.CONE(.09,.34,8),dark,s*.17,.3,-.04,{rz:s*-.22,sx:1,sz:.48});
        c.put(kernel.CONE(.032,.17,6),0xe8dcc2,s*.09,-.22,.42,{rx:Math.PI});
      });
    }));
    jaw=new kernel.THREE.Group();jaw.position.set(0,-.16,.02);head.add(jaw);
    jaw.add(kernel.limbSeg(c=>{
      c.put(kernel.RB(.18,.08,.4,.03),0x77664e,0,-.03,.22,{});
      c.put(kernel.RB(.1,.025,.26,.01),0xa85a62,0,.025,.28,{});
    }));
    tail=new kernel.THREE.Group();tail.position.set(0,.82,-.78);root.add(tail);
    tail.add(kernel.limbSeg(c=>{
      c.put(kernel.tube([[0,0,0],[.04,.12,-.35],[-.03,.08,-.68],[.05,-.08,-.92]],.075,14,7),dark,0,0,0,{});
      c.put(kernel.SPH(.1,9,7),0xcabfa8,.05,-.1,-.95,{sy:.8});
    }));
    legs=[[-.25,.52],[.25,.52],[-.26,-.58],[.26,-.58]].map(p=>
      creatureLeg(root,p[0],.62,p[1],{col:coat,lowerCol:dark,r:.065,upper:.24,lower:.3,claws:true}));
  }
  root.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true}});
  return {root:root,body:body,head:head,tail:tail,legs:legs,jaw:jaw};
}

function makeYoungSnake(){
  const root=new kernel.THREE.Group();
  const seg=kernel.lathe([[.3,-.28],[.46,-.2],[.54,0],[.48,.16],[.54,.24],[.36,.32]],14);
  seg.rotateX(Math.PI/2);
  const segs=new kernel.THREE.InstancedMesh(seg,new kernel.THREE.MeshStandardMaterial({
    map:kernel.tex(kernel.steelC),roughness:.48,metalness:.58,color:0xa7b2bd,bumpMap:kernel.tex(kernel.steelC),bumpScale:.3}),12);
  segs.castShadow=segs.receiveShadow=true;segs.frustumCulled=false;root.add(segs);
  const head=new kernel.THREE.Group();head.position.set(0,.82,.35);root.add(head);
  head.add(kernel.limbSeg(c=>{
    c.put(kernel.RB(.62,.48,.92,.14),0x5d6873,0,0,-.08,{});
    c.put(kernel.RB(.46,.32,.68,.1),0x6d7883,0,-.04,.48,{});
    c.put(kernel.RB(.72,.14,.62,.05),0x8d99a5,0,.3,0,{rx:-.12});
    c.put(new kernel.THREE.OctahedronGeometry(.14,0),0x2fd8e8,0,.42,.12,{sy:1.5,sz:.5});
    [-1,1].forEach(s=>{
      c.put(kernel.SPH(.07,10,8),0xff7a1e,s*.3,.1,.3,{sx:.6,sy:1.15});
      c.put(kernel.tube([[s*.25,.25,-.25],[s*.52,.48,-.75],[s*.58,.42,-1.25]],.065,12,7),0xcfc4ae,0,0,0,{});
      c.put(kernel.CONE(.05,.34,7),0xe8dcc2,s*.18,-.28,.72,{rx:Math.PI-.12});
      for(let i=0;i<4;i++)c.put(kernel.CONE(.028,.16,6),0xe8dcc2,s*(.2-i*.01),-.22,.58-i*.17,{rx:Math.PI});
      c.put(kernel.RB(.07,.42,.34,.02),0x8d99a5,s*.42,.08,-.42,{rz:s*.55,rx:-.3});
    });
  }));
  const jaw=new kernel.THREE.Group();jaw.position.set(0,-.2,-.12);head.add(jaw);
  jaw.add(kernel.limbSeg(c=>{
    c.put(kernel.RB(.4,.12,.86,.05),0x5d6873,0,-.05,.38,{});
    c.put(kernel.RB(.22,.04,.58,.015),0x6d2e38,0,.035,.42,{});
  }));
  root.traverse(m=>{if(m.isMesh){m.castShadow=true;m.receiveShadow=true}});
  return {root:root,body:root,head:head,tail:null,legs:[],jaw:jaw,segs:segs};
}

function addCreature(type,x,z,o){
  o=o||{};const sp=SPECIES[type];
  const rig=(type==="youngsnake"||type==="snakemother")?makeYoungSnake():makeQuadruped(type==="riverbeast"||type==="bat"?"dog":type==="clifflizard"?"lizard":type,o.seed||kernel.creatures.length+3);
  rig.root.position.set(x,kernel.groundH(x,z),z);
  rig.root.rotation.y=o.yaw||kernel.rr(0,kernel.TAU);
  if(o.scale)rig.root.scale.setScalar(o.scale);
  kernel.scene.add(rig.root);
  const c={
    type:type,sp:sp,rig:rig,root:rig.root,pos:rig.root.position,
    name:o.name||sp.name,level:sp.level+(o.levelOff||0),
    hp:sp.hp,max:sp.hp,home:{x:x,z:z},yaw:rig.root.rotation.y,vel:new kernel.V3(),
    state:o.tame?"graze":"patrol",alert:0,stateT:kernel.rr(0,3),wanderT:kernel.rr(0,4),
    target:{x:x,z:z},gait:kernel.rr(0,6),moveSpeed:0,hitT:0,attackCd:kernel.rr(.2,1),
    windup:0,struck:false,deadT:0,group:o.group||null,tame:!!o.tame,
    seed:o.seed||kernel.creatures.length+3,phase:kernel.rr(0,20),lastSeen:null,callCd:0,
    scale:o.scale||1,hitFlash:0,
  };
  c.collider=kernel.collide(x,z,sp.radius*c.scale,{dynamic:true,y0:c.pos.y-.3,
    y1:c.pos.y+sp.height*c.scale,kind:"monster",owner:c,los:false});
  kernel.creatures.push(c);return c;
}

function buildCreatures(){
  [[-52,8.5],[-60,-5.5],[-72,10.5],[-90,-6.5],[-104,7.5],[-44,27]].forEach((p,i)=>
    addCreature("lizard",p[0],p[1],{seed:10+i,scale:kernel.rr(.92,1.18),levelOff:i%3-1}));
  addCreature("youngsnake",-86.5,-1.5,{seed:31,scale:1.05,yaw:1.2});
  addCreature("youngsnake",-99,11.5,{seed:32,scale:.95,yaw:-.7});
  [[-6,-52],[2,-47],[10,-54],[18,-45],[26,-50],[14,-39]].forEach((p,i)=>
    addCreature("goat",p[0],p[1],{seed:40+i,group:"goats",scale:kernel.rr(.9,1.12),levelOff:i%2}));
  [[62,23],[68,18.5],[74,24],[58,29],[80,18]].forEach((p,i)=>
    addCreature("dog",p[0],p[1],{seed:50+i,group:"dogs",scale:kernel.rr(.94,1.1),levelOff:i%3-1}));
  [[-23,10.3],[-19.3,13.8],[-17.2,11.2]].forEach((p,i)=>
    addCreature("goat",p[0],p[1],{seed:70+i,group:"pen",tame:true,name:"帕尼山羊",scale:.92+i*.06}));
  /* 2026-12-30 野外擴充怪群：南溪谷/對角三區/要塞巡邏野獸（沿用 rig 換皮） */
  [[16,62],[44,78],[18,108],[46,132]].forEach((p,i)=>
    addCreature("riverbeast",p[0],p[1],{seed:210+i,group:"valley",scale:kernel.rr(.95,1.12),levelOff:i%2}));
  [[38,96],[24,146]].forEach((p,i)=>
    addCreature("dog",p[0],p[1],{seed:220+i,group:"valley-dogs",levelOff:i}));
  addCreature("snakemother",22,160,{seed:230,scale:1.55,yaw:2.6});
  [[88,-72],[106,-94]].forEach((p,i)=>
    addCreature("clifflizard",p[0],p[1],{seed:240+i,group:"ne",levelOff:i}));
  addCreature("dog",84,-64,{seed:242,group:"ne"});
  [[96,74],[114,96]].forEach((p,i)=>
    addCreature("clifflizard",p[0],p[1],{seed:250+i,group:"se",levelOff:i}));
  addCreature("youngsnake",112,72,{seed:252,scale:.9,yaw:-.5});
  [[-88,96],[-106,74],[-92,70]].forEach((p,i)=>
    addCreature("bat",p[0],p[1],{seed:260+i,group:"sw-bats",scale:.62,levelOff:i%2}));
  addCreature("dog",-84,92,{seed:263,group:"sw"});
  /* 要塞周邊巡邏野獸（敵對化微調：哨兵警告/推離見 trade.js，野獸負責實戰壓力） */
  [[66,-26],[78,4]].forEach((p,i)=>
    addCreature("dog",p[0],p[1],{seed:270+i,group:"fort-patrol",levelOff:1+i}));
}

function buildDummy(){
  kernel.dummy=new kernel.THREE.Group();kernel.dummy.position.set(kernel.DUMMY.x,kernel.groundH(kernel.DUMMY.x,kernel.DUMMY.z),kernel.DUMMY.z);
  kernel.dummy.rotation.y=2.2;
  kernel.put("log",kernel.CYL(.09,.13,2.6,10),0,1.3,0,{uvy:1.6,uv:1});
  [-1,1].forEach(s=>{kernel.beam("log",[0,.9,0],[s*.85,0,.5],.07);kernel.beam("log",[0,.9,0],[s*.85,0,-.5],.07)});
  kernel.put("rope",kernel.lathe([[.1,.55],[.34,.7],[.42,1.15],[.4,1.6],[.3,1.95],[.12,2.05]],15),0,0,0,{sz:.78,uv:2});
  for(let i=0;i<6;i++)kernel.put("rope",kernel.TOR(.4-Math.abs(i-2.5)*.035,.028),0,.85+i*.2,0,{rx:Math.PI/2,sz:.78});
  kernel.put("wood",kernel.RB(.62,.5,.07,.02),0,1.45,.3,{rx:-.1});                      // target board
  kernel.put("iron",kernel.CYL(.2,.2,.04,16),0,1.45,.35,{rx:Math.PI/2});
  kernel.put("brass",kernel.CYL(.11,.11,.05,14),0,1.45,.36,{rx:Math.PI/2});
  kernel.put("rope",kernel.SPH(.2,12,9),0,2.3,0,{sy:1.15});
  kernel.put("iron",kernel.SPH(.22,13,9),0,2.42,-.02,{sy:.8});                         // old helm
  kernel.put("log",kernel.CYL(.05,.05,1.7,8),0,1.92,0,{rz:Math.PI/2+.08});
  [-1,1].forEach(s=>kernel.put("rope",kernel.CAP(.09,.3),s*.82,1.78,0,{rz:s*.5}));
  kernel.flushBuckets(kernel.dummy,true);
  kernel.scene.add(kernel.dummy);kernel.collide(kernel.DUMMY.x,kernel.DUMMY.z,.7);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.buildCreatures = buildCreatures;
  kernel.buildDummy = buildDummy;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ══════════ wild ecology: lizards, goats, dogs and young iron serpents ══════════ */
SPECIES = {
  lizard:{name:"峽谷岩蜥",level:74,hp:72,speed:1.5,chase:5.4,radius:.74,height:1.05,
    sight:25,hear:16,damage:7,range:2.15,loot:"岩蜥鱗片",labelY:1.55},
  goat:{name:"高空山羊",level:73,hp:54,speed:1.25,chase:6.2,radius:.52,height:1.35,
    sight:28,hear:18,damage:5,range:1.8,loot:"山羊絨毛",labelY:1.95,neutral:true},
  dog:{name:"峽谷野犬",level:75,hp:64,speed:1.8,chase:7.0,radius:.5,height:1.15,
    sight:30,hear:21,damage:6,range:1.95,loot:"野犬獠牙",labelY:1.75},
  youngsnake:{name:"鐵甲幼蛇",level:77,hp:128,speed:1.35,chase:5.8,radius:.82,height:1.35,
    sight:27,hear:19,damage:11,range:2.55,loot:"鐵甲碎片",labelY:2.05,elite:true},
  /* 2026-12-30 野外擴充新種（沿用 rig，行為參數區分） */
  riverbeast:{name:"溪谷苔背獸",level:76,hp:88,speed:1.6,chase:6.4,radius:.58,height:1.2,
    sight:26,hear:20,damage:8,range:2.05,loot:"溪谷苔晶",labelY:1.8},
  clifflizard:{name:"岩壁攀爬蜥",level:77,hp:96,speed:1.7,chase:6.0,radius:.78,height:1.1,
    sight:28,hear:15,damage:9,range:2.3,loot:"岩蜥鱗片",labelY:1.65},
  bat:{name:"夜行蝙蝠",level:75,hp:42,speed:2.3,chase:8.2,radius:.4,height:.8,
    sight:32,hear:24,damage:5,range:1.7,loot:"夜行蝠翼",labelY:1.45},
  snakemother:{name:"鐵甲蛇母",level:79,hp:340,speed:1.25,chase:5.4,radius:1.15,height:1.9,
    sight:29,hear:20,damage:15,range:3.1,loot:"鐵甲蛇母鱗",labelY:2.7,elite:true},
};

kernel.creatures = [];


/* training dummy (wobbles when struck) */
kernel.dummyWob = 0;
kernel.DUMMY = {x:-22,z:11.5};
}
