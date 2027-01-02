/**
 * 第 47 層 回憶之丘與繁花之城 — 輸入與相機
 * 職責：鍵盤、滑鼠、手機搖桿（修復版）與相機
 * 來源：原單檔 index.html 第 4970–5148 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, Snd, TAU, advanceDialogue, angDiff, burst, choiceEl, clamp, closeChoices, dlgState, groundH, lerp, monsters, nearestInteract, pick, player, renderer, rr, shatterAt, spawnDmg, sstep, startGame, toast, toggleNight, updateHUD
 * 匯出（kernel 共享）：attackPose, cam, doInteract, joyVec, keys, started, swordHit, touchSprint, tryAttack, tryJump
 */

let kernel;


function bindBtn(id,fn){
  const b=kernel.$(id);
  if(window.PointerEvent)b.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();kernel.Snd.init();fn();b.blur()});
  else b.addEventListener("touchstart",e=>{e.preventDefault();e.stopPropagation();kernel.Snd.init();fn();b.blur()},{passive:false});
}

function toggleScenic(){
  kernel.cam.scenic=kernel.cam.scenic?0:1;
  if(kernel.cam.scenic)kernel.toast("觀景視角——拖曳或再按 C 回到角色","",2000);
}

function tryJump(){
  if(kernel.cineLock)return; /* Boss 演出中 */
  if(!kernel.started||kernel.dlgState||kernel.choiceEl||kernel.loreOpen||kernel.exploreOpen||kernel.sharedMenuOpen||kernel.uiPanelOpen||kernel.tradeOpen)return; /* 面板開啟禁跳 */
  if(kernel.player.sitting){kernel.player.sitting=null;return}
  if((kernel.player.rooted||0)>0)return; /* 束縛中跳躍改掙脫（boss.js 處理） */
  if(kernel.player.grounded){kernel.player.vy=7.6;kernel.player.grounded=false;kernel.player.jumps=1;kernel.Snd.noise(.01,.14,.07,500,200,.8)}
  else if(kernel.player.jumps===1){ // 二段跳：花瓣踏環
    kernel.player.jumps=2;kernel.player.vy=7.2;kernel.Snd.noise(.01,.2,.1,700,1800,1.2);kernel.Snd.tone(880,"sine",.01,.3,.07,1320);
    for(let i=0;i<22;i++){const a=i/22*kernel.TAU;
      kernel.burst(kernel.player.pos.x+Math.cos(a)*.55,kernel.player.y+.12,kernel.player.pos.z+Math.sin(a)*.55,1,i%2?0xffc4dc:0x8ad4e8,.7,.7,-.6)}
  }
  else if(kernel.player.jumps>=2&&kernel.player.dashT<=0){ // 空中往前衝刺（可連續，消耗耐力）
    if(kernel.player.stamina<30){kernel.toast("耐力不足","STAMINA",900);kernel.Snd.noise(.01,.12,.06,300,160,1);return}
    kernel.player.stamina-=30;kernel.player.dashT=.3;kernel.player.vy=1.6;kernel.updateHUD();
    kernel.player.vel.x=Math.sin(kernel.player.yaw)*17;kernel.player.vel.z=Math.cos(kernel.player.yaw)*17;
    kernel.Snd.noise(.02,.34,.22,500,3600,1.3);kernel.Snd.tone(520,"triangle",.01,.3,.07,1040);
    kernel.cam.shake=Math.min(.4,kernel.cam.shake+.12);
  }
}

function doInteract(){
  if(kernel.cineLock)return; /* Boss演出中暫停互動：跳過鍵只跳過，不同時觸發撤退等互動 */
  if(!kernel.started||kernel.loreOpen||kernel.exploreOpen||kernel.sharedMenuOpen||kernel.uiPanelOpen||kernel.tradeOpen)return;
  kernel.Snd.init();
  if(kernel.dlgState){kernel.advanceDialogue();return}
  const it=kernel.nearestInteract();
  if(it)it.fn();
}

function tryAttack(n){
  kernel.moveTarget=null;
  if(kernel.cineLock)return; /* Boss 演出中 */
  if((kernel.player.rooted||0)>0){if(kernel.bossSwordHit)kernel.bossSwordHit(1);return}
  if(!kernel.started||kernel.dlgState||kernel.choiceEl||kernel.loreOpen||kernel.exploreOpen||kernel.sharedMenuOpen||kernel.uiPanelOpen||kernel.tradeOpen||kernel.player.sitting||kernel.player.guarding)return;
  kernel.Snd.init();
  /* 技能分流 A：1/2/3 直接放對應段（揮劍中排入下一段），第3段冷卻5秒；
     一般攻擊（無編號）維持依序連段，下一段是第3段但冷卻中則回第1段不卡手 */
  const sv=kernel.skillVfx;let seg;
  if(n===1||n===2||n===3){seg=n;
    if(sv&&!sv.gate.tryUse(seg)){kernel.toast("垂直斬冷卻中","還需 "+Math.ceil(sv.cooldownMs()/1000)+" 秒",1200);return}}
  else{seg=kernel.player.atk?(kernel.player.atk<3?kernel.player.atk+1:1):1;
    if(seg===3&&sv&&!sv.gate.tryUse(3))seg=1}
  if(kernel.player.atk===0){kernel.player.atk=seg;kernel.player.atkT=0;kernel.player.atkHit=false;kernel.Snd.swing(seg-1);
    if(sv)sv.begin(seg,kernel.weaponShop?kernel.weaponShop.trailColors()[0]:0x6fd4e8);
    // 自動面向最近怪物
    let best=null,bd=5*(kernel.weaponShop?kernel.weaponShop.mods(1).range:1);
    for(const m of kernel.monsters){if(m.dead>0)continue;
      const d=Math.hypot(m.pos.x-kernel.player.pos.x,m.pos.z-kernel.player.pos.z);
      if(d<bd){bd=d;best=m}}
    if(kernel.bossState&&kernel.bossState.active){
      const bd2=Math.hypot(kernel.bossState.pos.x-kernel.player.pos.x,kernel.bossState.pos.z-kernel.player.pos.z);
      if(bd2<6.5&&bd2<bd+2.5)best={pos:kernel.bossState.pos};}
    if(best)kernel.player.yaw=Math.atan2(best.pos.x-kernel.player.pos.x,best.pos.z-kernel.player.pos.z);
  }else kernel.player.atkQueue=seg; /* 佇列存段數，段末直接放該段 */
}


/* ---------- Tab 狀態面板（2026-12-29 修復 15） ---------- */
let statusTimer=null;
function refreshStatus(){
  const el=kernel.$("status47");if(!el)return;
  const p=kernel.player,q=kernel.quest||{};
  const rows=[
    ["等級","Lv.47"],["HP",Math.round(p.hp)+" / "+p.maxhp],
    ["耐力",Math.round(p.stamina)+" / 100"],["Col",p.col.toLocaleString()],
    ["花束",p.hasFlower?(p.hasFlower+(p.flowerHeld?"（手持中・可送給 NPC）":"（已收起・H 拿出）")):"—"],
    ["祝福",p.buff>0?Math.ceil(p.buff)+" 秒":"—"],
    ["任務",(kernel.$("questt")||{}).textContent||"—"],
    ["位置",kernel.playerInside?(kernel.playerInside.name||"室內"):"弗洛莉亞（室外）"],
  ];
  el.querySelector(".rows").innerHTML=rows.map(([k,v])=>
    "<div><span>"+k+"</span><b>"+v+"</b></div>").join("");
}
function toggleStatus(force){
  const el=kernel.$("status47");if(!el)return;
  kernel.statusOpen=force!==undefined?force:!kernel.statusOpen;
  el.classList.toggle("on",!!kernel.statusOpen);
  el.setAttribute("aria-hidden",kernel.statusOpen?"false":"true");
  if(statusTimer){clearInterval(statusTimer);statusTimer=null}
  if(kernel.statusOpen){refreshStatus();statusTimer=setInterval(refreshStatus,500)}
  kernel.Snd.ui();
}
/* 點擊移動落點：螢幕射線與地形/樓板高度迭代求交（室內用 floorSupport） */
function clickGroundPoint(cx,cy){
  if(!kernel.camera||!kernel.THREE)return null;
  const v=new kernel.THREE.Vector3((cx/innerWidth)*2-1,-(cy/innerHeight)*2+1,.5)
    .unproject(kernel.camera);
  const o=kernel.camera.position,d=v.sub(o).normalize();
  if(d.y>-.04)return null; // 點到天空不移動
  let t=(kernel.player.y+0.1-o.y)/d.y;
  if(t<0)return null; // 鏡頭低於角色高度：交點在鏡頭背後不移動
  for(let i=0;i<5;i++){
    const x=o.x+d.x*t,z=o.z+d.z*t;
    const gy=kernel.floorSupport?kernel.floorSupport(x,z,kernel.player.y):kernel.groundH(x,z);
    const nt=(gy+0.05-o.y)/d.y;
    if(nt<0)return null;
    if(Math.abs(nt-t)<.02){t=nt;break}
    t=nt;
  }
  const x=o.x+d.x*t,z=o.z+d.z*t;
  if(Math.hypot(x-kernel.player.pos.x,z-kernel.player.pos.z)>42)return null; // 太遠不走
  return {x,z};
}
function leftClick(cx,cy,ms,px){
  let nd=Infinity;
  for(const m of kernel.monsters||[]){if(m.dead>0)continue;
    nd=Math.min(nd,Math.hypot(m.pos.x-kernel.player.pos.x,m.pos.z-kernel.player.pos.z))}
  if(kernel.bossState&&kernel.bossState.active)
    nd=Math.min(nd,Math.hypot(kernel.bossState.pos.x-kernel.player.pos.x,
      kernel.bossState.pos.z-kernel.player.pos.z)-2.1);
  const act=kernel.ExpansionLogic.leftClickAction(
    {ms,px,nearestEnemyDist:nd,attacking:kernel.player.atk>0});
  if(act==="attack"){kernel.moveTarget=null;kernel.tryAttack();return}
  if(act!=="move")return;
  const pt=clickGroundPoint(cx,cy);
  if(pt){kernel.moveTarget={x:pt.x,z:pt.z,t:14};
    kernel.burst(pt.x,kernel.player.y+.25,pt.z,10,0xffd98a,1.1,.7,-1.2,.7);}
}

function swordHit(combo){
  const wm=kernel.weaponShop?kernel.weaponShop.mods(combo):{dmg:1,range:1,arc:1.15,plantMul:1};
  let hitAny=kernel.bossSwordHit?kernel.bossSwordHit(combo):false;let monsterHit=false;
  for(const m of kernel.monsters){
    if(m.dead>0)continue;
    const dx=m.pos.x-kernel.player.pos.x,dz=m.pos.z-kernel.player.pos.z,d=Math.hypot(dx,dz);
    if(d>3.4*wm.range)continue;
    if(Math.abs(kernel.angDiff(kernel.player.yaw,Math.atan2(dx,dz)))>wm.arc)continue;
    hitAny=true;monsterHit=true;
    const crit=Math.random()<.2;
    const base=[260,300,430][combo-1]||300;
    const plantMul=(m.kind==="flytrap"||m.kind==="gerbera")?wm.plantMul:1; // 植物系加成只對植物怪（海葵非植物）
    const dmg=Math.round(base*wm.dmg*plantMul*kernel.rr(.88,1.14)*(crit?1.65:1)*(kernel.player.buff>0?1.25:1));
    m.hp-=dmg;m.hurtT=.42;
    if(m.state==="patrol"||m.state==="alert"){m.state="chase";m.alert=1}
    if(m.state==="windup"&&combo===3){m.state="recover";m.timer=1.3}
    const gy=kernel.groundH(m.pos.x,m.pos.z);
    kernel.spawnDmg(m.pos.x,gy+2.4*m.scale,m.pos.z,dmg+(crit?"!":""),crit?"crit":"");
    const segCol=kernel.skillVfx?kernel.skillVfx.segColors[combo-1]:0xa8e8c8; /* 命中粒子段數色 */
    kernel.burst(m.pos.x-Math.sin(kernel.player.yaw)*.4,gy+1.7*m.scale,m.pos.z-Math.cos(kernel.player.yaw)*.4,
      crit?34:20,crit?0xffd23e:segCol,4.2,.7,-5,1.5);
    kernel.shatterAt(m.pos.x,gy+1.6*m.scale,m.pos.z,crit?14:7,[segCol,0x9fe0ff,0xffffff],3.4);
    kernel.Snd.hit(crit);
    /* 共用斬痕＋feel頓幀/震屏/FOV；feel未就緒才走自製shake（不疊加） */
    if(!(kernel.skillVfx&&kernel.skillVfx.hit(m.pos.x,gy+1.6*m.scale,m.pos.z,kernel.player.yaw,combo,{crit})))
      kernel.cam.shake=Math.min(.45,kernel.cam.shake+(crit?.22:.11));
    m.pos.x+=Math.sin(kernel.player.yaw)*.34;m.pos.z+=Math.cos(kernel.player.yaw)*.34;
    if(m.hp<=0){
      m.dead=26;m.root.visible=false;m.label&&(m.label.style.display="none");
      kernel.shatterAt(m.pos.x,gy+1.6*m.scale,m.pos.z,90,[0x9fe0ff,0xd8f4ff,0xa8e8c8,0xffffff,0xffc4dc],6);
      kernel.burst(m.pos.x,gy+1.6*m.scale,m.pos.z,50,0x9fe0ff,4.6,1.3,-1,2.4);
      kernel.Snd.shatter();
      const col=140+((Math.random()*160)|0),exp=320+m.lv*4;
      kernel.player.col+=col;kernel.updateHUD();
      kernel.toast(m.name+" 討伐　EXP +"+exp+"　Col +"+col,"RESULT");
      if(kernel.trade)kernel.trade.dropFor(m); /* 素材真入庫，可到店家賣出 */
      else if(Math.random()<.65)setTimeout(()=>kernel.toast("獲得素材「"+kernel.pick(["花粉水晶","捕蠅草蜜腺","海葵觸手","非洲菊花瓣","晨露精華"])+"」","ITEM GET"),700);
    }
  }
  if(hitAny&&!monsterHit&&kernel.skillVfx) /* Boss本體命中：斬痕落在身前（Boss自有shake/hitstop不重複） */
    kernel.skillVfx.hit(kernel.player.pos.x+Math.sin(kernel.player.yaw)*2.2,kernel.player.y+1.6,
      kernel.player.pos.z+Math.cos(kernel.player.yaw)*2.2,kernel.player.yaw,combo,{});
  return hitAny;
}

function attackPose(ch,combo,t){
  // t 0..1：蓄勢 -> 爆發 -> 收勢
  const wind=kernel.sstep(0,.3,t), strike=kernel.sstep(.3,.52,t), rec=kernel.sstep(.62,1,t);
  const k=strike*(1-rec*.75);
  if(combo===1){ // 右橫斬
    ch.torso.rotation.y+=kernel.lerp(-.75*wind,.85,k)*(1-rec*.6);
    ch.torso.rotation.x+=.12*k;
    ch.armR.sh.rotation.set(kernel.lerp(-.5,-1.35,Math.max(wind,k)),0,kernel.lerp(1.15*wind,-.5,k)+.25);
    ch.armR.el.rotation.x=kernel.lerp(-1.5*wind,-.12,k)-.2;
    ch.armL.sh.rotation.set(-.3,0,-.7-k*.4);ch.armL.el.rotation.x=-.8;
    ch.hips.rotation.y+=kernel.lerp(-.4*wind,.45,k);
  }else if(combo===2){ // 回身逆斬
    ch.torso.rotation.y+=kernel.lerp(.85*wind,-.9,k)*(1-rec*.6);
    ch.torso.rotation.x+=.18*k;ch.torso.rotation.z+=.14*k;
    ch.armR.sh.rotation.set(kernel.lerp(-1.2,-1.55,Math.max(wind,k)),0,kernel.lerp(-.6*wind,1.25,k));
    ch.armR.el.rotation.x=kernel.lerp(-.3,-.08,k)-wind*.7*(1-k);
    ch.armL.sh.rotation.set(-.7,0,-.3);ch.armL.el.rotation.x=-1.1;
    ch.hips.rotation.y+=kernel.lerp(.45*wind,-.5,k);
    ch.legL.hp.rotation.x-=.4*k;ch.legR.hp.rotation.x+=.3*k;
  }else{ // 跳斬縱劈
    ch.torso.rotation.x+=kernel.lerp(-.3*wind,.55,k)*(1-rec*.55);
    ch.torso.rotation.y+=.2*wind*(1-k);
    ch.armR.sh.rotation.set(kernel.lerp(-2.9*wind,-.55,k)-.15,0,kernel.lerp(.4,.08,k));
    ch.armR.el.rotation.x=kernel.lerp(-.7*wind,-.06,k);
    ch.armL.sh.rotation.set(kernel.lerp(-2.4*wind,-.4,k),0,-.25);
    ch.armL.el.rotation.x=kernel.lerp(-.9*wind,-.3,k);
    ch.hips.position.y+=Math.sin(kernel.clamp(t,0,.62)/.62*Math.PI)*.34;
    ch.legL.hp.rotation.x-=.65*k+.3*wind;ch.legL.kn.rotation.x+=.5;
    ch.legR.hp.rotation.x+=.45*k;ch.legR.kn.rotation.x+=.7*k;
    ch.head.rotation.x+=.18*k;
  }
  return strike;
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.tryJump = tryJump;
  kernel.doInteract = doInteract;
  kernel.tryAttack = tryAttack;
  kernel.swordHit = swordHit;
  kernel.attackPose = attackPose;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ---------- 輸入與相機 ---------- */
kernel.cam = {yaw:0,pitch:.24,dist:8.6,shake:0,scenic:0};

kernel.keys = {};

kernel.started = false;
kernel.joyVec = {x:0,y:0,m:0};
kernel.touchSprint = false;

addEventListener("keydown",e=>{
  const _t=e.target; /* 登入框等可編輯元素打字時不觸發遊戲鍵（Space/E/Enter 不穿透） */
  if(_t&&(_t.tagName==="INPUT"||_t.tagName==="TEXTAREA"||_t.isContentEditable))return;
  if(e.repeat)return;
  kernel.keys[e.code]=true;
  if(!kernel.started){ /* 開始前任意鍵開始（修飾鍵除外）；登入遮罩期間由 shared-modules 橋接先攔 */
    if(document.querySelector(".sao-ls-overlay.active"))return; /* 橋接失效時也不在遮罩後先開始 */
    if(!/^(Shift|Control|Alt|Meta)/.test(e.code)){e.preventDefault();kernel.startGame()}return}
  if(kernel.tradeOpen&&e.code!=="Escape")return; /* 交易/武器面板開啟時鎖遊戲鍵（晝夜/花束/狀態/攻擊），Esc 交面板自身關閉 */
  if(e.code==="KeyL"&&kernel.toggleLore){kernel.toggleLore();return}
  if(kernel.loreOpen&&e.code!=="Escape")return; /* 考據面板開啟時鎖遊戲輸入 */
  if((e.code==="Space"||e.code==="Enter")&&_t&&_t.tagName==="BUTTON"&&
     !kernel.sharedMenuOpen&&!kernel.exploreOpen&&!kernel.loreOpen)
    e.preventDefault(); /* 殘留焦點按鈕不吃 Space/Enter，Space 專心跳躍 */
  if(e.code==="Tab"){e.preventDefault();
    /* 對話/選項/面板開啟時不疊開狀態面板（started 與可編輯元素已在上方攔截） */
    if(kernel.dlgState||kernel.choiceEl||kernel.exploreOpen||kernel.sharedMenuOpen||kernel.uiPanelOpen)return;
    toggleStatus();return}
  if(e.code==="KeyH"&&kernel.player.hasFlower&&kernel.setFlowerHeld)
    kernel.setFlowerHeld(!kernel.player.flowerHeld,true);
  if(e.code==="KeyE")kernel.doInteract();
  if(e.code==="KeyJ")kernel.tryAttack();
  if(e.code==="KeyN")kernel.toggleNight();
  if(e.code==="KeyC")toggleScenic();
  if(e.code==="Space"){e.preventDefault();kernel.tryJump()}
  if(e.code==="Escape"){if(kernel.statusOpen)toggleStatus(false);kernel.closeChoices();if(kernel.loreOpen&&kernel.toggleLore)kernel.toggleLore(false);
    if(kernel.dlgState)kernel.cancelDialogue()}
});

addEventListener("keyup",e=>kernel.keys[e.code]=false);

{
  const el=kernel.renderer.domElement;let drag=null;
  const cap=(n,id)=>{try{if(n.setPointerCapture)n.setPointerCapture(id)}catch(_){}};
  /* 操作（2026-12-29 修復 15）：左鍵短按=點擊移動（近敵/攻擊中=攻擊，見 leftClick）；
   * 左/右鍵長按(>=260ms)或拖曳(>7px)=旋轉視角；右鍵短按(<340ms、位移<7px)=攻擊。
   * 右鍵按下不直接 rotating，否則短按攻擊永遠進不去（PR #1111 P1）。觸控維持拖曳旋轉。 */
  function camDown(id,x,y,button,type){if(drag)return false;
    kernel.Snd.init();
    drag={x,y,sx:x,sy:y,t:performance.now(),moved:0,id,button:button||0,type:type||"mouse",
      rotating:(type!=="mouse")};return true}
  function camMove(id,x,y){
    if(!drag||id!==drag.id)return;
    const dx=x-drag.x,dy=y-drag.y;
    drag.moved+=Math.abs(dx)+Math.abs(dy);
    if(!drag.rotating&&(drag.moved>7||performance.now()-drag.t>=260))drag.rotating=true;
    if(drag.rotating){
      kernel.cam.yaw-=dx*.0052;
      kernel.cam.pitch=kernel.clamp(kernel.cam.pitch+dy*.0042,kernel.playerInside?-.02:-.12,1.25);
      kernel.cam.scenic=0;
    }
    drag.x=x;drag.y=y;
  }
  function camUp(id,type){
    if(!drag||id!==drag.id)return;
    const ms=performance.now()-drag.t;
    if(kernel.started&&type==="mouse"){
      /* 右鍵短按先判（不看 rotating：260–340ms 間微抖動已翻 rotating 也算短按攻擊，
         位移<7px 視角幾乎沒轉）；左鍵維持未旋轉才點擊移動/攻擊 */
      if(drag.button===2&&ms<340&&drag.moved<7){kernel.moveTarget=null;kernel.tryAttack()}
      else if(drag.button===0&&!drag.rotating)leftClick(drag.sx,drag.sy,ms,drag.moved);
    }
    drag=null;
  }
  el.addEventListener("wheel",e=>{kernel.cam.dist=kernel.clamp(kernel.cam.dist+e.deltaY*.01,4.2,15)},{passive:true});
  // 觸控搖桿：類比量、死區、推滿（>=.92）自動衝刺
  const joy=kernel.$("joy"),knob=kernel.$("joyk");let joyId=null;
  function joySet(x,y){
    const r=joy.getBoundingClientRect();
    let dx=(x-(r.left+r.width/2))/(r.width/2);
    let dy=(y-(r.top+r.height/2))/(r.height/2);
    let l=Math.hypot(dx,dy);
    if(l>1){dx/=l;dy/=l;l=1}
    const m=l<.1?0:Math.min(1,(l-.1)/.9); /* 死區後重新映射，輕推慢走、推滿全速 */
    const k=l>0?m/l:0;
    kernel.joyVec={x:dx*k,y:dy*k,m};
    knob.style.transform=`translate(calc(-50% + ${dx*42}px),calc(-50% + ${dy*42}px))`;
    knob.style.boxShadow=m>=.92?"0 0 0 3px rgba(255,210,62,.85),0 4px 12px rgba(0,0,0,.45)":"0 4px 12px rgba(0,0,0,.45)";
  }
  function joyDown(id,x,y){if(joyId!==null)return false;joyId=id;joySet(x,y);return true}
  function joyMove(id,x,y){if(id===joyId)joySet(x,y)}
  function joyUp(id){if(id!==joyId)return;joyId=null;kernel.joyVec={x:0,y:0,m:0};
    knob.style.transform="translate(-50%,-50%)";knob.style.boxShadow="0 4px 12px rgba(0,0,0,.45)"}
  if(window.PointerEvent){
    el.addEventListener("pointerdown",e=>{if(!camDown(e.pointerId,e.clientX,e.clientY,e.button,e.pointerType))return;cap(el,e.pointerId)});
    el.addEventListener("pointermove",e=>camMove(e.pointerId,e.clientX,e.clientY));
    el.addEventListener("pointerup",e=>camUp(e.pointerId,e.pointerType));
    el.addEventListener("pointercancel",e=>camUp(e.pointerId,"cancel"));
    joy.addEventListener("pointerdown",e=>{e.preventDefault();e.stopPropagation();if(!joyDown(e.pointerId,e.clientX,e.clientY))return;cap(joy,e.pointerId)});
    joy.addEventListener("pointermove",e=>{e.preventDefault();joyMove(e.pointerId,e.clientX,e.clientY)});
    joy.addEventListener("pointerup",e=>joyUp(e.pointerId));
    joy.addEventListener("pointercancel",e=>joyUp(e.pointerId));
  }else{ /* 舊 iOS 無 PointerEvent 的 touch 備援 */
    const each=(e,fn)=>{e.preventDefault();for(const t of e.changedTouches)fn(t.identifier,t.clientX,t.clientY)};
    el.addEventListener("touchstart",e=>each(e,camDown),{passive:false});
    el.addEventListener("touchmove",e=>each(e,camMove),{passive:false});
    el.addEventListener("touchend",e=>each(e,id=>camUp(id,"touch")),{passive:false});
    el.addEventListener("touchcancel",e=>each(e,id=>camUp(id,"cancel")),{passive:false});
    joy.addEventListener("touchstart",e=>{e.stopPropagation();each(e,joyDown)},{passive:false});
    joy.addEventListener("touchmove",e=>each(e,joyMove),{passive:false});
    joy.addEventListener("touchend",e=>each(e,joyUp),{passive:false});
    joy.addEventListener("touchcancel",e=>each(e,joyUp),{passive:false});
  }
  // 觸控裝置偵測：粗指標、或有觸控點的小螢幕；第一次真觸控也補上
  const markTouch=()=>document.body.classList.add("touch");
  if(matchMedia("(pointer: coarse)").matches||((navigator.maxTouchPoints||0)>0&&innerWidth<1024))markTouch();
  addEventListener("touchstart",markTouch,{passive:true});
  addEventListener("pointerdown",e=>{if(e.pointerType==="touch"||e.pointerType==="pen")markTouch()});
  // 擋頁面捲動 / 橡皮筋 / 雙指縮放 / 長按選單 / 雙擊縮放
  document.addEventListener("touchmove",e=>{ /* 只擋畫布/控制區，選單等可捲元素放行 */
    if(!e.cancelable)return;
    const t=e.target;
    if(t&&t.closest&&t.closest("[data-scrollable],.scrollable,select,textarea"))return;
    if(t===el||(t&&t.closest&&t.closest("#joy,.tbtn,#gl,canvas")))e.preventDefault();
  },{passive:false});
  document.addEventListener("gesturestart",e=>e.preventDefault());
  document.addEventListener("gesturechange",e=>e.preventDefault());
  document.addEventListener("contextmenu",e=>e.preventDefault());
  document.addEventListener("dblclick",e=>e.preventDefault());
  /* 失焦/切背景：清空按鍵與拖曳/搖桿，防卡鍵卡鏡 */
  const clearInputState=()=>{for(const k in kernel.keys)kernel.keys[k]=false;
    drag=null;if(joyId!==null)joyUp(joyId);kernel.joyVec={x:0,y:0,m:0};kernel.touchSprint=false;
    const br=kernel.$("btnRun");if(br)br.classList.remove("lock")};
  addEventListener("blur",clearInputState);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)clearInputState()});
  kernel.clearInputState=clearInputState;
  window.__joy=()=>kernel.joyVec; /* 驗收掛鉤 */
}

bindBtn("btnAtk",()=>kernel.tryAttack());
{const chip=kernel.$("flowerchip"),putBtn=kernel.$("flowerput");
 const toggleFlower=()=>{if(kernel.player.hasFlower&&kernel.setFlowerHeld)
   kernel.setFlowerHeld(!kernel.player.flowerHeld,true);};
 if(chip){chip.style.cursor="pointer";chip.title="點擊收起/拿出花束（H）";
   chip.addEventListener("click",e=>{e.stopPropagation();toggleFlower();});}
 if(putBtn)putBtn.addEventListener("click",e=>{e.stopPropagation();toggleFlower();});}

bindBtn("btnJump",()=>kernel.tryJump());

bindBtn("btnAct",()=>kernel.doInteract());

bindBtn("btnRun",()=>{kernel.touchSprint=!kernel.touchSprint;kernel.$("btnRun").classList.toggle("lock",kernel.touchSprint)});

kernel.$("btnDay").addEventListener("click",e=>{kernel.Snd.init();kernel.toggleNight();e.currentTarget.blur()});

kernel.$("btnCam").addEventListener("click",e=>{toggleScenic();e.currentTarget.blur()});

kernel.$("btnSound").addEventListener("click",e=>{
  kernel.Snd.init();kernel.Snd.on=!kernel.Snd.on;
  if(kernel.Snd.master)kernel.Snd.master.gain.value=kernel.Snd.on?.8:0;
  e.currentTarget.style.opacity=kernel.Snd.on?1:.45;
  kernel.toast(kernel.Snd.on?"聲音開啟":"聲音關閉","",1300);
  e.currentTarget.blur();
});
}
