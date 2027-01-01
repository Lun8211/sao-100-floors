/**
 * 第 56 層 帕尼村與巨樹古道 — Geocrawler 智能
 * 職責：感知、頭部追蹤、身體碰撞、前搖攻擊
 * 來源：原單檔 index.html 第 6533–6669 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：P, SFX, SNAKE_N, V3, WALL_R, burst, clamp, collide, colliderPush, damagePlayer, easeIO, groundH, inGap, lineBlocked, nearbyColliders, rr, snake, snakePoint, snakeRadius, spawnShards, subtitle
 * 匯出（kernel 共享）：cameraClearPoint, updateSnakeAI, updateSnakeColliders
 */

let kernel;
let CAMERA_BLOCKERS;
let _snakeTmp, _snakeBest; /* 模組級暫存：每幀碰撞/最近身體計算不配置 Vector3 */


function updateSnakeColliders(time){
  const on=kernel.snake.dead<=0;
  kernel.snake.colliders.forEach(o=>{
    o.c.enabled=on;if(!on)return;
    const p=kernel.snakePoint(o.t,time,_snakeTmp),r=kernel.snakeRadius(o.t)*.94;
    o.c.x=p.x;o.c.z=p.z;o.c.r=r;o.c.y0=p.y-r-.25;o.c.y1=p.y+r+.35;
  });
  kernel.snake.headCollider.enabled=on;
  if(on){
    kernel.snake.headCollider.x=kernel.snake.headPos.x;kernel.snake.headCollider.z=kernel.snake.headPos.z;
    kernel.snake.headCollider.y0=kernel.snake.headPos.y-1.05;kernel.snake.headCollider.y1=kernel.snake.headPos.y+1.25;
  }
}

function snakeNearestBody(time){
  /* 回傳的 p 是模組級暫存 _snakeBest，下次呼叫會覆寫；
     需要保留的呼叫端（slam 攻擊點）必須 clone。 */
  let bd=1e9;
  for(let i=0;i<kernel.SNAKE_N;i+=3){
    const p=kernel.snakePoint(i/(kernel.SNAKE_N-1)*.965,time,_snakeTmp);
    const d=Math.hypot(kernel.P.pos.x-p.x,kernel.P.pos.z-p.z);
    if(d<bd){bd=d;_snakeBest.copy(p)}
  }
  return {p:_snakeBest,d:bd};
}

function startSnakeAttack(type,time){
  const a={type:type,t:0,impacted:false,target:kernel.P.pos.clone(),
    head:kernel.snake.headPos.clone(),lunge:new kernel.V3(),wind:new kernel.V3(),point:null};
  if(type==="bite"){
    let dx=kernel.P.pos.x-kernel.snake.headPos.x,dz=kernel.P.pos.z-kernel.snake.headPos.z;
    const d=Math.hypot(dx,dz)||1,cap=Math.min(d,10.5);
    a.lunge.set(dx/d*cap,kernel.P.pos.y+1.0-kernel.snake.headPos.y,dz/d*cap);
    a.wind.set(-dx/d*1.9,1.55,-dz/d*1.9);
    kernel.snake.roarT=Math.max(kernel.snake.roarT,.85);kernel.SFX.roar();
  }else if(type==="sweep"){
    /* 新增招式：頭部橫掃（中距側面）——先後仰蓄力再橫掃半弧 */
    let dx=kernel.P.pos.x-kernel.snake.headPos.x,dz=kernel.P.pos.z-kernel.snake.headPos.z;
    const d=Math.hypot(dx,dz)||1;
    a.wind.set(-dz/d*3.4,1.1,dx/d*3.4);
    a.lunge.set(dz/d*6.4,-.4,-dx/d*6.4);
    kernel.snake.roarT=Math.max(kernel.snake.roarT,.8);kernel.SFX.roar();
  }else if(type==="quake"){
    /* 新增招式：盤身震地（血量<55%）——雙段衝擊波 */
    a.point=snakeNearestBody(time).p.clone();
    a.wind.set(0,2.0,0);a.lunge.set(0,-.5,0);a.second=true;
    kernel.snake.roarT=Math.max(kernel.snake.roarT,1);kernel.SFX.roar();
  }else if(type==="tail"){
    a.point=kernel.snakePoint(.045,time,new kernel.V3());
    let dx=kernel.P.pos.x-a.point.x,dz=kernel.P.pos.z-a.point.z;const d=Math.hypot(dx,dz)||1;
    a.wind.set(-dx/d*2.2,2.4,-dz/d*2.2);
    a.lunge.set(dx/d*4.8,.35,dz/d*4.8);
    kernel.snake.roarT=Math.max(kernel.snake.roarT,.65);kernel.SFX.roar();
  }else{
    a.point=snakeNearestBody(time).p.clone(); /* 保留攻擊點：暫存會被下一幀覆寫 */
    a.wind.set(0,1.25,0);a.lunge.set(0,-.25,0);
    kernel.snake.roarT=Math.max(kernel.snake.roarT,.75);kernel.SFX.roar();
  }
  kernel.snake.attack=a;kernel.snake.attackT=0;
}

function updateSnakeAttack(dt){
  const a=kernel.snake.attack;if(!a)return;
  a.t+=dt;kernel.snake.attackT=a.t;
  const windDur=a.type==="bite"?.9:.78,hitAt=windDur+.3,end=hitAt+1.05;
  const off=a.type==="tail"?kernel.snake.tailOffset:kernel.snake.headOffset;
  if(a.type==="quake"){
    /* 震地只抬升/砸下整體蛇身 y，不覆寫游移 x/z（避免蛇身瞬移回巢） */
    const bo=kernel.snake.bodyOffset;
    if(a.t<windDur)bo.y=a.wind.y*kernel.easeIO(a.t/windDur);
    else if(a.t<hitAt)bo.y=a.wind.y+(a.lunge.y-a.wind.y)*
      kernel.easeIO((a.t-windDur)/.3);
    else bo.y=a.lunge.y*(1-kernel.easeIO(kernel.clamp((a.t-hitAt)/1.05,0,1)));
  }else if(a.t<windDur)off.copy(a.wind).multiplyScalar(kernel.easeIO(a.t/windDur));
  else if(a.t<hitAt)off.copy(a.wind).lerp(a.lunge,kernel.easeIO((a.t-windDur)/.3));
  else off.copy(a.lunge).multiplyScalar(1-kernel.easeIO(kernel.clamp((a.t-hitAt)/1.05,0,1)));
  kernel.snake.jawOpen=a.type==="bite"?(a.t<hitAt?.85:.3):.35;
  if(a.type==="quake"&&a.second&&a.t>=hitAt+.55){
    a.second=false;a.impacted=false;   // 第二段震波（同判定再觸發一次）
  }
  if(!a.impacted&&a.t>=hitAt){
    a.impacted=true;
    const p=a.type==="slam"?a.point.clone():a.target.clone();
    p.y=kernel.groundH(p.x,p.z)+.35;
    kernel.burst(p,a.type==="bite"?72:58,{cols:[0xb8a888,0x8a7a60,0xffd9a0,0x6d6252],
      s0:2,s1:10,g:10,life:1.05});
    kernel.spawnShards(p,14,[0x8a7a62,0xb8a888,0x6d6252],.8);
    kernel.P.shake=Math.max(kernel.P.shake,.5);kernel.SFX.hurt(true);
    const d=Math.hypot(kernel.P.pos.x-p.x,kernel.P.pos.z-p.z);
    const radius=a.type==="bite"?3.5:a.type==="tail"?4.4:
      a.type==="sweep"?5.6:a.type==="quake"?8.6:6.8;
    if(d<radius&&Math.abs(kernel.P.pos.y-kernel.groundH(kernel.P.pos.x,kernel.P.pos.z))<3.2)
      kernel.damagePlayer(a.type==="bite"?16:a.type==="tail"?12:
        a.type==="sweep"?14:a.type==="quake"?11:9,p,10.5);
  }
  if(a.t>=end){
    kernel.snake.attack=null;kernel.snake.attackCd=kernel.rr(2.4,3.6);kernel.snake.jawOpen=0;
    kernel.snake.headOffset.set(0,0,0);kernel.snake.tailOffset.set(0,0,0);
    if(a.type==="quake")kernel.snake.bodyOffset.y=0;
  }
}

function updateSnakeAI(dt,time){
  kernel.snake.attackCd-=dt;kernel.snake.contactCd-=dt;
  if(kernel.snake.dead>0||!kernel.P.started)return;
  if(kernel.snake.sleepT>.35){
    kernel.snake.alert=Math.max(0,kernel.snake.alert-dt*.35);kernel.snake.attack=null;kernel.snake.jawOpen=0;
    kernel.snake.headOffset.multiplyScalar(Math.max(0,1-dt*2));
    kernel.snake.tailOffset.multiplyScalar(Math.max(0,1-dt*2));
    kernel.snake.bodyOffset.multiplyScalar(Math.max(0,1-dt*.25));
    return;
  }
  const dHead=Math.hypot(kernel.P.pos.x-kernel.snake.headPos.x,kernel.P.pos.z-kernel.snake.headPos.z);
  const body=snakeNearestBody(time);
  kernel.snake.perceiveT-=dt;
  if(kernel.snake.perceiveT<=0){
    kernel.snake.perceiveT=.16;kernel.snake.stimulus=0;
    if(Math.abs(kernel.P.pos.y-kernel.groundH(kernel.P.pos.x,kernel.P.pos.z))<7){
      if(dHead<40&&!kernel.lineBlocked(kernel.snake.headPos.x,kernel.snake.headPos.y,kernel.snake.headPos.z,
          kernel.P.pos.x,kernel.P.pos.y+1.25,kernel.P.pos.z))
        kernel.snake.stimulus=1.65-(dHead/40)*1.05+(kernel.P.speed>7?.35:0);
      const hearR=Math.min(34,8+kernel.P.noise*1.15);
      if(Math.min(dHead,body.d)<hearR)
        kernel.snake.stimulus=Math.max(kernel.snake.stimulus,.5+(1-Math.min(dHead,body.d)/hearR)*.8);
      if(body.d<5)kernel.snake.stimulus=Math.max(kernel.snake.stimulus,2.4);
    }
    if(kernel.snake.stimulus>0)kernel.snake.seenT=0;
  }
  const old=kernel.snake.alert;
  if(kernel.snake.stimulus>0)kernel.snake.alert=kernel.clamp(kernel.snake.alert+kernel.snake.stimulus*dt,0,1);
  else{kernel.snake.seenT+=dt;if(kernel.snake.seenT>6)kernel.snake.alert=Math.max(0,kernel.snake.alert-dt*.08)}
  if(old<.45&&kernel.snake.alert>=.45&&!kernel.snake.roared){
    kernel.snake.roared=true;kernel.snake.roarT=1;kernel.SFX.roar();kernel.P.shake=Math.max(kernel.P.shake,.3);
    kernel.subtitle("","鐵甲大蛇抬起頭，峽谷裡的風停了一瞬。",2.8);
  }
  if(kernel.snake.alert<.12)kernel.snake.roared=false;
  if(kernel.snake.contactCd<=0&&kernel.snake.awake>.6){
    const bodies=kernel.snake.colliders.map(o=>o.c).concat([kernel.snake.headCollider]);
    for(const c of bodies){
      if(c.enabled===false)continue;
      const d=Math.hypot(kernel.P.pos.x-c.x,kernel.P.pos.z-c.z);
      if(d<c.r+.66&&kernel.P.pos.y<c.y1&&kernel.P.pos.y+1.82>c.y0){
        kernel.snake.contactCd=1.25;kernel.snake.alert=1;
        kernel.damagePlayer(6,new kernel.V3(c.x,kernel.P.pos.y,c.z),8);
        break;
      }
    }
  }
  /* 擴大移動範圍：警戒時整體蛇身朝玩家游移（上限離巢 26m、不進村牆），
     脫離警戒後緩慢回巢；平時小幅巡游。bodyOffset 由 snakePoint 全長套用。 */
  {
    const bo=kernel.snake.bodyOffset;
    let tx=0,tz=0,spd=0;
    if(kernel.snake.alert>=.85&&dHead>15&&body.d>8){
      const dx=kernel.P.pos.x-kernel.snake.headPos.x;
      const dz=kernel.P.pos.z-kernel.snake.headPos.z;
      const d=Math.hypot(dx,dz)||1;
      tx=bo.x+dx/d*14;tz=bo.z+dz/d*14;spd=2.35;
    }else if(kernel.snake.alert<.25){
      tx=Math.sin(time*.05)*7;tz=Math.cos(time*.037)*5;spd=.55; // 巡游
    }
    const dx=tx-bo.x,dz=tz-bo.z,dd=Math.hypot(dx,dz);
    if(spd>0&&dd>.05){
      const step=Math.min(dd,spd*dt);
      bo.x+=dx/dd*step;bo.z+=dz/dd*step;
      const rr2=Math.hypot(bo.x,bo.z);
      if(rr2>26){bo.x*=26/rr2;bo.z*=26/rr2;}
      /* 不進村：頭部 x 不得越過 -46（木樁牆外緩衝） */
      const headHomeX=-78.5;
      if(headHomeX+bo.x>-46)bo.x=-46-headHomeX;
      bo.y=kernel.groundH(kernel.snake.headPos.x,kernel.snake.headPos.z)-
           kernel.groundH(-78.5,3.6);
      bo.y=kernel.clamp(bo.y,-2.5,2.5);
    }
  }
  if(kernel.snake.attack)updateSnakeAttack(dt);
  else if(kernel.snake.alert>=1&&kernel.snake.attackCd<=0){
    const tail=kernel.snakePoint(.045,time,new kernel.V3());
    const dTail=Math.hypot(kernel.P.pos.x-tail.x,kernel.P.pos.z-tail.z);
    const hpFrac=kernel.snake.hp/kernel.snake.max;
    if(dTail<7.5)startSnakeAttack("tail",time);
    else if(hpFrac<.55&&body.d<10&&kernel.rng()<.4)startSnakeAttack("quake",time);
    else if(dHead>=9&&dHead<16&&kernel.rng()<.45)startSnakeAttack("sweep",time);
    else if(dHead<17.5)startSnakeAttack("bite",time);
    else if(body.d<7)startSnakeAttack("slam",time);
  }
}

function cameraClearPoint(target,want,ignoreKinds){
  const dir=want.clone().sub(target),len=dir.length();
  if(len<.1)return want;
  let clear=1;
  /* Gemini：相機碰撞安全距離加強——取樣步距 .065→.045、安全邊距 .17→.55m、
     退讓 .09→.14，避免鏡頭貼岩遮蔽大半畫面 */
  for(let t=.14;t<=1.001;t+=.045){
    const p=target.clone().addScaledVector(dir,t);
    const r=Math.hypot(p.x,p.z);
    let blocked=Math.abs(r-kernel.WALL_R)<.72&&p.y<kernel.groundH(p.x,p.z)+6.3&&!kernel.inGap(Math.atan2(p.z,p.x));
    if(!blocked)for(const c of kernel.nearbyColliders(p.x,p.z,.9)){
      if((c.dynamic&&c.kind!=="door"&&c.kind!=="secretdoor")||!CAMERA_BLOCKERS.has(c.kind)||(ignoreKinds&&ignoreKinds.has(c.kind))||p.y<=c.y0+.15||p.y>=c.y1-.05)continue;
      if(kernel.colliderPush(c,p.x,p.z,.55,p.y-1.2)){blocked=true;break}
    }
    if(blocked){clear=Math.max(.2,t-.14);break}
  }
  return target.clone().addScaledVector(dir,clear);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.updateSnakeColliders = updateSnakeColliders;
  kernel.updateSnakeAI = updateSnakeAI;
  kernel.cameraClearPoint = cameraClearPoint;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* Geocrawler: perception, head tracking, body collision and telegraphed attacks */
_snakeTmp = new kernel.V3();
_snakeBest = new kernel.V3();
Object.assign(kernel.snake,{alert:0,attack:null,attackT:0,attackCd:2.2,contactCd:0,
  headOffset:new kernel.V3(),tailOffset:new kernel.V3(),bodyOffset:new kernel.V3(),
  target:new kernel.V3(),roared:false,
  perceiveT:0,stimulus:0,seenT:99,jawOpen:0,colliders:[]});

for(let i=0;i<kernel.SNAKE_N;i+=2){
  const t=i/(kernel.SNAKE_N-1)*.965;
  kernel.snake.colliders.push({t:t,c:kernel.collide(-90,0,1,{dynamic:true,kind:"geocrawler",
    owner:kernel.snake,los:false})});
}

kernel.snake.headCollider=kernel.collide(-78,4,1.08,{dynamic:true,kind:"geocrawler",owner:kernel.snake,los:false});

CAMERA_BLOCKERS = new Set(["house","houserock","fortwall","portcullis","keep",
  "tower","labyrinth","gianttree","canyonrock","crag","archrock","steelcolumn","stable",
  "slab","boulder","furniture","fireplace","crate","barrel","sack","door","secretdoor"]); // Gemini：峽谷落石/散石也擋鏡頭，避免貼岩遮蔽
}
