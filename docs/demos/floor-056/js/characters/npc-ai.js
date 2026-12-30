/**
 * 第 56 層 帕尼村與巨樹古道 — NPC 智能
 * 職責：NPC 移動、避讓、名牌與作息
 * 來源：原單檔 index.html 第 5758–5848 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, ACTOR_OCCLUDERS, P, TAU, V3, camera, clamp, creatures, damp, dampAngle, dialogue, groundH, lineBlocked, lulu, npcs, resolveCollisions, snake
 * 匯出（kernel 共享）：angleDiff, projectPoint, steerActor, stopActor, updateLabels
 */

let kernel;
let _proj;


/* ══════════ living actors: steering, labels, dialogue, NPC routines ══════════ */
function angleDiff(a,b){return ((b-a+Math.PI*3)%kernel.TAU)-Math.PI}

function steerActor(a,tx,tz,speed,dt,opts){
  opts=opts||{};
  const dx=tx-a.pos.x,dz=tz-a.pos.z,d=Math.hypot(dx,dz);
  const oldX=a.pos.x,oldZ=a.pos.z;
  if(d>.04&&speed>0){
    let mx=dx/d,mz=dz/d;
    /* 卡地形脫困（2026-12-29）：想走卻被岩壁/陡坡/家具擋住時，
       先沿切線繞行（方向固定一側、逾時換邊），仍卡住則小幅側移
       到已驗證的空位。不靠傳送，玩家看得到 NPC 自己繞出來。 */
    const det=a._detour||(a._detour={t:0,side:1,stuck:0});
    const aheadH=kernel.groundH(a.pos.x+mx*1.1,a.pos.z+mz*1.1);
    const steep=aheadH-a.pos.y>1.05;      // 前方陡坡/岩階：視為阻擋
    if(det.t>0||steep){
      if(steep&&det.t<=0){det.t=1.1;det.side*=-1;}
      det.t-=dt;
      const px=-mz*det.side,pz=mx*det.side;
      mx=mx*.35+px*.94;mz=mz*.35+pz*.94;
      const m=Math.hypot(mx,mz)||1;mx/=m;mz/=m;
      speed*=1.12;
    }
    // do not shove through the player: slow down and slip around them
    const px=a.pos.x-kernel.P.pos.x,pz=a.pos.z-kernel.P.pos.z,pd=Math.hypot(px,pz);
    if(kernel.P.started&&pd<1.25&&Math.abs(kernel.P.pos.y-a.pos.y)<2.2&&opts.playerBlock!==false){
      const away=pd>.01?1/pd:1;
      mx+=px*away*1.5-mz*.65;mz+=pz*away*1.5+mx*.18;
      const m=Math.hypot(mx,mz)||1;mx/=m;mz/=m;
      speed*=.62;
    }
    const rate=opts.rate||5.5;
    a.vel.x=kernel.damp(a.vel.x,mx*speed,rate,dt);
    a.vel.z=kernel.damp(a.vel.z,mz*speed,rate,dt);
  }else{
    a.vel.x=kernel.damp(a.vel.x,0,8,dt);a.vel.z=kernel.damp(a.vel.z,0,8,dt);
  }
  const steps=kernel.clamp(Math.ceil(Math.hypot(a.vel.x,a.vel.z)*dt/.18),1,6),h=dt/steps;
  for(let i=0;i<steps;i++){
    a.pos.x+=a.vel.x*h;a.pos.z+=a.vel.z*h;
    a.pos.y=kernel.groundH(a.pos.x,a.pos.z);
    kernel.resolveCollisions(a.pos,opts.radius||.38,opts.height||1.8,
      {vel:a.vel,owner:opts.owner||a,palisade:opts.palisade});
  }
  a.pos.y=kernel.groundH(a.pos.x,a.pos.z);
  const moved=Math.hypot(a.pos.x-oldX,a.pos.z-oldZ);
  a.moveSpeed=dt>0?moved/dt:0;
  /* 脫困計時：有移動意圖但實際位移太小 → 啟動切線繞行；
     連續卡 >2.6s → 沿切線側移 0.9m 到無碰撞空位（逐一驗證候選點） */
  if(d>.7&&speed>0&&dt>0){
    const det=a._detour||(a._detour={t:0,side:1,stuck:0});
    if(a.moveSpeed<speed*.22){
      det.stuck+=dt;
      if(det.stuck>.55&&det.t<=0){det.t=1.25;det.side*=-1;}
      if(det.stuck>2.6){
        det.stuck=0;det.t=1.0;
        const ux=dx/d,uz=dz/d;
        for(const cand of [[-uz*det.side,ux*det.side],[uz*det.side,-ux*det.side],
                           [ux*.6-uz*det.side*.8,uz*.6+ux*det.side*.8]]){
          const nx=a.pos.x+cand[0]*.95,nz=a.pos.z+cand[1]*.95;
          if(Math.abs(kernel.groundH(nx,nz)-a.pos.y)>1.3)continue;
          let clear=true;
          for(const c of kernel.nearbyColliders(nx,nz,1.1)){
            if(c.enabled===false||c.owner===a)continue;
            if(a.pos.y>=c.y1-.04||a.pos.y+1.8<=c.y0+.04)continue;
            if(kernel.colliderPush(c,nx,nz,opts.radius||.38,a.pos.y)){clear=false;break;}
          }
          if(clear){a.pos.x=nx;a.pos.z=nz;
            a.pos.y=kernel.groundH(nx,nz);break;}
        }
      }
    }else det.stuck=0;
  }
  if(a.moveSpeed>.08){
    a.gait+=moved/(opts.stride||.72)*Math.PI;
    if(opts.face!==false)
      a.yaw=kernel.dampAngle(a.yaw,Math.atan2(a.pos.x-oldX,a.pos.z-oldZ),opts.turn||7,dt);
  }
  if(a.collider){
    a.collider.x=a.pos.x;a.collider.z=a.pos.z;
    a.collider.y0=a.pos.y-.3;
    a.collider.y1=a.pos.y+(opts.height||1.82);
  }
  return Math.hypot(tx-a.pos.x,tz-a.pos.z);
}

function stopActor(a,dt,opts){
  return kernel.steerActor(a,a.pos.x,a.pos.z,0,dt,opts);
}

function projectPoint(x,y,z){
  _proj.set(x,y,z).project(kernel.camera);
  if(_proj.z<-1||_proj.z>1)return null;
  return {x:(_proj.x*.5+.5)*innerWidth,y:(-_proj.y*.5+.5)*innerHeight,
    behind:_proj.z>1};
}

function makeWorldLabel(hostile){
  const el=document.createElement("div");
  el.className="wlabel"+(hostile?" hostile":"");
  el.innerHTML='<div class="alert"></div><div class="nm"></div><div class="tt"></div>'+
    (hostile?'<div class="hpbar"><i></i></div>':"");
  kernel.$("labels").appendChild(el);
  return {el:el,alert:el.querySelector(".alert"),nm:el.querySelector(".nm"),
    tt:el.querySelector(".tt"),hp:el.querySelector(".hpbar i")};
}

function placeLabel(label,x,y,z,opacity){
  const p=kernel.projectPoint(x,y,z);
  if(!p||p.x<-80||p.x>innerWidth+80||p.y<-60||p.y>innerHeight+60){
    label.el.style.display="none";label._sx=null;return false;
  }
  label.el.style.display="block";
  label.el.style.opacity=opacity;
  label._sx=p.x;label._sy=p.y;
  label.el.style.transform="translate("+p.x+"px,"+p.y+"px) translate(-50%,-100%)";
  return true;
}
/* 標籤 declutter：螢幕空間重疊時，優先序高/距離近者留原位，
   其餘往上疊移（最多兩層），仍重疊則隱藏，避免村民/羊圈名牌互壓。 */
function declutterLabels(shown){
  shown.sort((a,b)=>a.pri-b.pri||a.d-b.d);
  const placed=[];
  for(const s of shown){
    let y=s.label._sy,ok=false;
    for(let lvl=0;lvl<4&&!ok;lvl++){
      ok=!placed.some(q=>Math.abs(q.x-s.label._sx)<118&&Math.abs(q.y-y)<40);
      if(!ok)y-=42;
    }
    if(!ok){s.label.el.style.display="none";continue}
    if(y!==s.label._sy)
      s.label.el.style.transform="translate("+s.label._sx+"px,"+y+"px) translate(-50%,-100%)";
    placed.push({x:s.label._sx,y:y});
  }
}

/* Gemini 二包：室內名牌過濾——玩家在室內只顯示同室內者，室外怪名牌不穿牆；
   玩家在室外則隱藏室內 NPC 名牌。buildingAt 缺席時放行（降級）。 */
function labelIndoorVisible(ax,az,ay){
  if(typeof kernel.buildingAt!=="function")return true;
  const pb=kernel.buildingAt(kernel.P.pos.x,kernel.P.pos.z,kernel.P.pos.y);
  const ab=kernel.buildingAt(ax,az,ay);
  if(pb)return ab===pb;
  return !ab;
}
function updateLabels(){
  if(!kernel.P.started){
    kernel.npcs.forEach(n=>n.label.el.style.display="none");
    kernel.creatures.forEach(c=>c.label.el.style.display="none");
    kernel.snake.label.el.style.display="none";return;
  }
  const shown=[];
  kernel.npcs.forEach(n=>{
    const d=Math.hypot(kernel.P.pos.x-n.pos.x,kernel.P.pos.z-n.pos.z);
    if(d>21||!labelIndoorVisible(n.pos.x,n.pos.z,n.pos.y)||(kernel.dialogue&&kernel.dialogue.npc===n)||(d>6&&kernel.lineBlocked(kernel.P.pos.x,kernel.P.pos.y+1.5,kernel.P.pos.z,
        n.pos.x,n.pos.y+1.3,n.pos.z,kernel.ACTOR_OCCLUDERS))){n.label.el.style.display="none";return}
    n.label.alert.textContent=kernel.dialogue&&kernel.dialogue.npc===n?"":"";
    if(placeLabel(n.label,n.pos.x,n.pos.y+n.labelY,n.pos.z,kernel.clamp((21-d)/5,0,1)))
      shown.push({label:n.label,d:d,pri:n===kernel.lulu?0:1});
  });
  kernel.creatures.forEach(c=>{
    const d=Math.hypot(kernel.P.pos.x-c.pos.x,kernel.P.pos.z-c.pos.z);
    if(c.deadT>0||d>34||!labelIndoorVisible(c.pos.x,c.pos.z,c.pos.y)||Math.abs(kernel.P.pos.y-c.pos.y)>12||kernel.lineBlocked(kernel.P.pos.x,kernel.P.pos.y+1.4,kernel.P.pos.z,
        c.pos.x,c.pos.y+1.0,c.pos.z)){c.label.el.style.display="none";return}
    c.label.alert.textContent=c.alert>=1?"!":c.alert>.18?"?":"";
    c.label.alert.classList.toggle("hot",c.alert>=1);
    if(c.label.hp)c.label.hp.style.transform="scaleX("+kernel.clamp(c.hp/c.max,0,1)+")";
    if(placeLabel(c.label,c.pos.x,c.pos.y+c.sp.labelY*c.scale,c.pos.z,
      c.alert>.18?1:kernel.clamp((34-d)/7,0,1)))
      shown.push({label:c.label,d:d,pri:c.tame?3:2});
  });
  const ds=kernel.P.pos.distanceTo(kernel.snake.headPos);
  /* Gemini：村內安全區（牆內 WALL_R）隱藏 Geocrawler 名牌/血條；
     距離近（<26m）、仇恨（alert>.18）或戰鬥中（attack/受擊）才顯示 */
  const inVillage=Math.hypot(kernel.P.pos.x,kernel.P.pos.z)<(kernel.WALL_R||36);
  const inCombat=!!kernel.snake.attack||kernel.snake.hitT>0;
  const showSnake=kernel.snake.dead<=0&&ds<=48&&labelIndoorVisible(kernel.snake.headPos.x,kernel.snake.headPos.z,kernel.snake.headPos.y)&&
    (inCombat||(!inVillage&&(ds<26||kernel.snake.alert>.18)));
  if(!showSnake)kernel.snake.label.el.style.display="none";
  else{
    kernel.snake.label.alert.textContent=kernel.snake.alert>=1?"!":kernel.snake.alert>.18?"?":"";
    kernel.snake.label.alert.classList.toggle("hot",kernel.snake.alert>=1);
    kernel.snake.label.hp.style.transform="scaleX("+kernel.clamp(kernel.snake.hp/kernel.snake.max,0,1)+")";
    if(placeLabel(kernel.snake.label,kernel.snake.headPos.x,kernel.snake.headPos.y+2.2,kernel.snake.headPos.z,
      inCombat||kernel.snake.alert>=1?1:kernel.clamp((48-ds)/9,0,1)))
      shown.push({label:kernel.snake.label,d:ds,pri:0});
  }
  declutterLabels(shown);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.angleDiff = angleDiff;
  kernel.steerActor = steerActor;
  kernel.stopActor = stopActor;
  kernel.projectPoint = projectPoint;
  kernel.updateLabels = updateLabels;
  kernel.labelIndoorVisible = labelIndoorVisible;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

_proj = new kernel.V3();

kernel.npcs.forEach(n=>{
  // shadow budget: torso and head carry the silhouette, limbs do not need passes
  n.root.traverse(o=>{if(o.isMesh)o.castShadow=false});
  [n.hips,n.chest,n.head].forEach(g=>g.children.forEach(o=>{if(o.isMesh)o.castShadow=true}));
  n.label=makeWorldLabel(false);
  n.label.nm.textContent=n.name;n.label.tt.textContent=n.title;
  n.labelY=n===kernel.lulu?1.44:1.97;n.moveW=0;n.targetYaw=n.yaw;
});

kernel.creatures.forEach(c=>{
  c.root.traverse(o=>{if(o.isMesh)o.castShadow=false});
  if(c.rig.segs)c.rig.segs.castShadow=true;
  [c.rig.body,c.rig.head].forEach(g=>{if(g&&g!==c.root)g.children.forEach(o=>{if(o.isMesh)o.castShadow=true})});
  c.label=makeWorldLabel(!c.tame);
  c.label.nm.textContent=c.name;
  c.label.tt.textContent=c.tame?"帕尼村羊圈":"Lv."+c.level+(c.sp.elite?" · 菁英":"");
});

kernel.snake.label=makeWorldLabel(true);

kernel.snake.label.nm.textContent="GEOCRAWLER";

kernel.snake.label.tt.textContent="Lv.77 · 野外 BOSS";
}
