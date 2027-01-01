/**
 * 第 47 層 回憶之丘與繁花之城 — 植物系怪物
 * 職責：捕蠅草、海葵、非洲菊等怪物建模
 * 來源：原單檔 index.html 第 3996–4139 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：BOX, CAP, CONE, M, MM, SPH, TAU, TOR, V3, charMat, groundH, lathe, partMesh, pick, rng, rr, scene, tube
 * 匯出（kernel 共享）：buildMonsters, monsters
 */

let kernel;


function makeFlytrap(){
  const root=new kernel.THREE.Group();
  const base=new kernel.THREE.Group();root.add(base);
  const items=[];
  for(let i=0;i<9;i++){const a=i/9*kernel.TAU; // 地面葉叢
    items.push([kernel.SPH(.62,12,8),kernel.M(Math.cos(a)*.72,.14,Math.sin(a)*.72,-a,0,.4,1.6,.18,.7),i%2?0x3f6e3a:0x4a7d42]);
    items.push([kernel.SPH(.4,10,7),kernel.M(Math.cos(a+.3)*.42,.3,Math.sin(a+.3)*.42,-a,0,.7,1.4,.16,.6),0x557f42]);}
  items.push([kernel.SPH(.52,14,10),kernel.M(0,.3,0,0,0,0,1,.8,1),0x4a6e3c]);
  for(let i=0;i<5;i++){const a=i/5*kernel.TAU+1; // 小副口
    items.push([kernel.tube([[0,.35,0],[Math.cos(a)*.5,.7,Math.sin(a)*.5],[Math.cos(a)*.78,1.05,Math.sin(a)*.78]],.045,8),kernel.M(),0x557f42]);
    items.push([kernel.SPH(.17,11,8),kernel.M(Math.cos(a)*.82,1.14,Math.sin(a)*.82,-a,0,.5,1.25,.5,.9),0x6d9a4c]);
    items.push([kernel.SPH(.13,10,8),kernel.M(Math.cos(a)*.84,1.2,Math.sin(a)*.84,-a,0,.5,1.15,.4,.8),0xc44f6a]);}
  base.add(kernel.partMesh(items,kernel.charMat));
  const neck=new kernel.THREE.Group();neck.position.y=.4;base.add(neck);
  neck.add(kernel.partMesh([
    [kernel.tube([[0,0,0],[.06,.6,-.06],[0,1.25,0]],.11,12),kernel.M(),0x557f42],
    [kernel.SPH(.3,11,8),kernel.M(-.3,.55,-.05,0,0,.7,1.5,.18,.6),0x4a7d42],
    [kernel.SPH(.26,11,8),kernel.M(.28,.85,-.02,.5,0,-.6,1.5,.18,.6),0x5d8a4c],
  ],kernel.charMat));
  const head=new kernel.THREE.Group();head.position.y=1.3;neck.add(head);
  const jaws=[];
  for(const s of [-1,1]){ // 上下顎（s=1 上）
    const j=new kernel.THREE.Group();head.add(j);
    const it=[];
    const g=kernel.SPH(.62,20,14).clone(),p=g.attributes.position;
    for(let i=0;i<p.count;i++){let px=p.getX(i),py=p.getY(i),pz=p.getZ(i);
      p.setXYZ(i,px*.92,Math.abs(py)*.34*s,pz*1.22+.18)}
    g.computeVertexNormals();
    it.push([g,kernel.M(),0x5d8a4c]);
    const g2=kernel.SPH(.55,18,12).clone(),p2=g2.attributes.position;
    for(let i=0;i<p2.count;i++){let px=p2.getX(i),py=p2.getY(i),pz=p2.getZ(i);
      p2.setXYZ(i,px*.88,Math.abs(py)*.2*s+s*.015,pz*1.16+.2)}
    g2.computeVertexNormals();
    it.push([g2,kernel.M(),0xd94f6e]); // 口腔內側鮮紅
    for(let i=0;i<15;i++){const a=(i/14-.5)*2.5; // 捕蟲齒
      const px=Math.sin(a)*.56,pz=Math.cos(a)*.72+.18;
      it.push([kernel.CONE(.028,.34,7),kernel.M(px,s*.13,pz,0,Math.cos(a)*.5*s,-Math.sin(a)*.6+(s>0?Math.PI:0)),0xe8e4c8]);}
    for(let i=0;i<7;i++)it.push([kernel.CAP(.012,.09),kernel.M(kernel.rr(-.25,.25),s*.05,kernel.rr(0,.5)),0xffb7cf]); // 感應毛
    j.add(kernel.partMesh(it,kernel.charMat));jaws.push({j,s});
  }
  head.add(kernel.partMesh([[kernel.SPH(.2,12,9),kernel.M(0,0,-.32,0,0,0,1,.9,1.2),0x4a7d42]],kernel.charMat));
  root.traverse(m=>{if(m.isMesh)m.castShadow=true});
  return {root,base,neck,head,jaws,kind:"flytrap"};
}

function makeAnemone(){
  const root=new kernel.THREE.Group();
  const base=new kernel.THREE.Group();root.add(base);
  const items=[
    [kernel.lathe([[.95,0],[.9,.3],[.68,.75],[.58,1.15],[.66,1.45],[.52,1.6]],20),kernel.M(),0x7a5fa8],
    [kernel.lathe([[.7,.06],[.62,.4],[.46,.8]],16),kernel.M(0,0,.12),0x8a72b8],
  ];
  for(let i=0;i<10;i++){const a=i/10*kernel.TAU;
    items.push([kernel.SPH(.16,10,8),kernel.M(Math.cos(a)*.8,.32,Math.sin(a)*.8,0,0,0,1,1.3,1),0x9a82c4]);
    items.push([kernel.SPH(.07,8,6),kernel.M(Math.cos(a+.3)*.66,.85,Math.sin(a+.3)*.66),0xc4b0e8]);}
  for(let i=0;i<8;i++){const a=i/8*kernel.TAU+.4; // 底座葉
    items.push([kernel.SPH(.5,11,8),kernel.M(Math.cos(a)*.95,.1,Math.sin(a)*.95,-a,0,.35,1.5,.16,.66),0x4a6e52]);}
  base.add(kernel.partMesh(items,kernel.charMat));
  const crown=new kernel.THREE.Group();crown.position.y=1.55;base.add(crown);
  const tentacles=[];
  for(let i=0;i<15;i++){
    const a=i/15*kernel.TAU, inner=i%3===0;
    const t=new kernel.THREE.Group();
    t.position.set(Math.cos(a)*(inner?.14:.4),0,Math.sin(a)*(inner?.14:.4));
    t.rotation.y=-a+Math.PI/2;
    const len=inner?1.25:.95;
    t.add(kernel.partMesh([
      [kernel.tube([[0,0,0],[.1,len*.45,0],[.3,len*.8,0],[.52,len,0]],.062,12),kernel.M(),i%2?0xb49ae0:0x9a7fc9],
      [kernel.SPH(.11,11,9),kernel.M(.55,len+.03,0,0,0,0,1,1.25,1),0xe8a8d8],
      [kernel.SPH(.055,8,7),kernel.M(.55,len+.12,0),0xffd9f0],
    ],kernel.charMat));
    crown.add(t);tentacles.push({t,a,ph:kernel.rng()*9});
  }
  crown.add(kernel.partMesh([
    [kernel.SPH(.3,15,11),kernel.M(0,.08,0,0,0,0,1,.72,1),0x6a4f94],
    [kernel.SPH(.17,12,9),kernel.M(0,.2,0,0,0,0,1,.6,1),0x3c2c58],
    [kernel.TOR(.2,.05),kernel.M(0,.22,0,0,Math.PI/2),0xe8a8d8],
  ],kernel.charMat));
  root.traverse(m=>{if(m.isMesh)m.castShadow=true});
  return {root,base,crown,tentacles,kind:"anemone"};
}

function makeGerbera(){
  const root=new kernel.THREE.Group();
  const base=new kernel.THREE.Group();root.add(base);
  const items=[];
  for(let i=0;i<8;i++){const a=i/8*kernel.TAU+.2;
    items.push([kernel.SPH(.58,12,8),kernel.M(Math.cos(a)*.66,.13,Math.sin(a)*.66,-a,0,.42,1.6,.17,.68),i%2?0x3f6e3a:0x527a40]);}
  items.push([kernel.SPH(.44,13,10),kernel.M(0,.26,0,0,0,0,1,.78,1),0x4a6e3c]);
  base.add(kernel.partMesh(items,kernel.charMat));
  const neck=new kernel.THREE.Group();neck.position.y=.35;base.add(neck);
  neck.add(kernel.partMesh([
    [kernel.tube([[0,0,0],[-.07,.7,0],[0,1.5,.04]],.085,12),kernel.M(),0x5d8a4c],
    [kernel.SPH(.34,11,8),kernel.M(-.36,.6,0,0,0,.65,1.55,.17,.6),0x4a7d42],
    [kernel.SPH(.3,11,8),kernel.M(.32,.95,.05,.6,0,-.6,1.55,.17,.6),0x557f42],
    [kernel.tube([[0,.5,0],[.4,.85,-.2],[.62,1.2,-.3]],.04,8),kernel.M(),0x557f42],
    [kernel.SPH(.15,10,8),kernel.M(.64,1.28,-.3,0,0,0,1,1.3,1),0xe86a3c],
  ],kernel.charMat));
  const head=new kernel.THREE.Group();head.position.set(0,1.62,.05);neck.add(head);
  const petals=[];
  for(let layer=0;layer<2;layer++){
    const n=layer?11:15, grp=new kernel.THREE.Group();head.add(grp);
    const it=[];
    for(let i=0;i<n;i++){
      const a=i/n*kernel.TAU+layer*.22, len=layer?.62:.85;
      const pm=kernel.M(0,0,0,0,0,a);
      it.push([kernel.SPH(.5,12,9),kernel.MM(pm,kernel.M(0,.3+len*.55,-.05-layer*.05,0,0,0,.34,len,.09)),layer?0xff9a3c:0xe86a3c]);
      it.push([kernel.SPH(.5,10,7),kernel.MM(pm,kernel.M(0,.3+len*.72,-.015-layer*.05,0,0,0,.2,len*.72,.05)),0xffc94d]);
    }
    grp.add(kernel.partMesh(it,kernel.charMat));
    petals.push({piv:grp,layer,ph:layer*2});
  }
  const faceItems=[
    [kernel.SPH(.36,18,14),kernel.M(0,0,0,0,0,0,1,1,.62),0x8a5a1c],
    [kernel.SPH(.3,15,11),kernel.M(0,0,.08,0,0,0,1,1,.5),0xa86e24],
  ];
  for(let i=0;i<34;i++){const a=kernel.rr(0,kernel.TAU),d=Math.sqrt(kernel.rng())*.27;
    faceItems.push([kernel.SPH(.035,7,5),kernel.M(Math.cos(a)*d,Math.sin(a)*d,.2-Math.abs(d)*.18),kernel.pick([0xffd23e,0x6a4410,0xe8a83c])]);}
  // 怒目 + 噴口
  for(const s of [-1,1]){
    faceItems.push([kernel.SPH(.075,11,9),kernel.M(s*.14,.1,.2,0,0,0,1,1.2,.6),0x241408]);
    faceItems.push([kernel.SPH(.026,8,6),kernel.M(s*.14-.02,.14,.25),0xffd23e]);
    faceItems.push([kernel.BOX(.17,.045,.04),kernel.M(s*.15,.23,.2,0,0,s*-.55),0x4a6e3c]);
  }
  faceItems.push([kernel.lathe([[.13,0],[.1,.12],[.15,.24]],14),kernel.M(0,-.13,.16,0,Math.PI/2.2),0x6a4410]);
  head.add(kernel.partMesh(faceItems,kernel.charMat));
  root.traverse(m=>{if(m.isMesh)m.castShadow=true});
  return {root,base,neck,head,petals,kind:"gerbera"};
}

function addMonster(kind,x,z,lv,opts={}){
  const makers={flytrap:makeFlytrap,anemone:makeAnemone,gerbera:makeGerbera};
  const names={flytrap:"巨型捕蠅草",anemone:"陸地海葵",gerbera:"豔麗非洲菊"};
  const m=makers[kind]();
  const s=(kind==="flytrap"?1.25:kind==="gerbera"?1.15:1.1)*(opts.scaleMul||1);
  m.root.scale.setScalar(s);
  kernel.scene.add(m.root);
  const mon={...m,name:opts.name||names[kind],lv:lv||46,pos:new kernel.V3(x,0,z),home:{x,z},yaw:kernel.rr(0,kernel.TAU),
    hp:opts.hp||(kind==="flytrap"?980:kind==="anemone"?760:640),state:"patrol",timer:kernel.rr(1,3),
    alert:0,ph:kernel.rng()*9,atkT:0,hurtT:0,dead:0,scale:s,
    range:opts.range||(kind==="gerbera"?9.5:3.1), sight:opts.sight||(kind==="gerbera"?17:14),
    dmg:opts.dmg!==undefined?opts.dmg:(kind==="flytrap"?420:kind==="anemone"?300:240),
    dropKind:opts.dropKind||kind, neutral:!!opts.neutral};
  mon.maxhp=mon.hp;
  m.root.position.set(x,kernel.groundH(x,z),z);
  kernel.monsters.push(mon);return mon;
}

function buildMonsters(){
  addMonster("flytrap",-11,-38,46);
  addMonster("flytrap",13,-56,47);
  addMonster("flytrap",-17,-72,48);
  addMonster("anemone",17,-42,46);
  addMonster("anemone",-24,-56,47);
  addMonster("anemone",24,-78,48);
  addMonster("gerbera",-6,-50,46);
  addMonster("gerbera",20,-66,47);
  addMonster("gerbera",-30,-84,48);
  addMonster("flytrap",36,-38,47);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.buildMonsters = buildMonsters;
  kernel.addMonster = addMonster;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ---------- 植物系怪物 ---------- */
kernel.monsters = [];
}
