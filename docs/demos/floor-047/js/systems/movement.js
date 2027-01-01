/**
 * 第 47 層 回憶之丘與繁花之城 — 玩家更新
 * 職責：移動、跳躍、空中衝刺、戰鬥
 * 來源：原單檔 index.html 第 5231–5232 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：ExpansionLogic, Snd, V3, angLerp, anim, attackPose, burst, cam, camera, choiceEl, clamp, colliderNear, damp, dlgState, groundH, joyVec, keys, lerp, monsters, npcs, player, poseChar, reduced, resolveCollisions, skyUni, started, sun, swordBase, swordHit, swordTip, touchSprint, updateHUD
 * 匯出（kernel 共享）：updatePlayer
 */

let kernel;
let stepAcc;
const _dyn=[],_dynPool=[];let _wish,_tip,_base,_trailPool,_trailI=0; /* 每幀重用：dyn 陣列/物件、wish 與劍氣軌跡暫存 V3 */


function updatePlayer(t,dt){
  const p=kernel.player;
  p.hurtT=Math.max(0,p.hurtT-dt);
  p.buff=Math.max(0,p.buff-dt);
  p.slowT=Math.max(0,(p.slowT||0)-dt);
  if(p.grounded&&p.stamina<100){p.stamina=Math.min(100,p.stamina+38*dt);
    if((t*8|0)!==((t-dt)*8|0))kernel.updateHUD()}
  let ix=0,iz=0;
  if(kernel.started&&!kernel.cineLock&&!kernel.dlgState&&!kernel.choiceEl&&!kernel.loreOpen&&!kernel.exploreOpen&&!kernel.sharedMenuOpen&&!kernel.uiPanelOpen&&!kernel.tradeOpen&&!p.sitting&&!p.lying){ /* cineLock：Boss 演出中凍結移動輸入；面板開啟凍結 */
    if(kernel.keys.KeyW||kernel.keys.ArrowUp)iz+=1;
    if(kernel.keys.KeyS||kernel.keys.ArrowDown)iz-=1;
    if(kernel.keys.KeyA||kernel.keys.ArrowLeft)ix-=1;
    if(kernel.keys.KeyD||kernel.keys.ArrowRight)ix+=1;
    ix+=kernel.joyVec.x;iz-=kernel.joyVec.y;
  }
  // 花束手持（2026-12-29b）：取消自動收起，一直拿在手上，玩家用畫面「收起」選項/H 主動收起。
  // 坐/躺時按移動鍵直接起身（修復 1，不必先找 E）
  if((p.sitting||p.lying)&&(ix||iz)&&kernel.standUp)kernel.standUp();
  // 點擊移動（修復 15）：左鍵短按設定 moveTarget；鍵盤/搖桿輸入立即取消
  const mt=kernel.moveTarget;
  if(mt){
    if(ix||iz||p.atk||p.sitting||p.lying||kernel.dlgState||kernel.choiceEl||kernel.tradeOpen)kernel.moveTarget=null;
    else{
      mt.t-=dt;
      const dx=mt.x-p.pos.x,dz=mt.z-p.pos.z,md=Math.hypot(dx,dz);
      if(md<.38||mt.t<=0)kernel.moveTarget=null;
      else{ // 轉成相機相對輸入，沿用既有速度/碰撞/動畫
        const f0={x:-Math.sin(kernel.cam.yaw),z:-Math.cos(kernel.cam.yaw)};
        const r0={x:-f0.z,z:f0.x};
        iz=(dx*f0.x+dz*f0.z)/md;ix=(dx*r0.x+dz*r0.z)/md;
        if(md<1.1){ix*=md/1.1;iz*=md/1.1} // 接近目標減速
      }
    }
  }
  const il=Math.hypot(ix,iz);
  if(il>1){ix/=il;iz/=il}
  p.sprint=!!(kernel.keys.ShiftLeft||kernel.keys.ShiftRight||kernel.touchSprint||(kernel.joyVec.m||0)>=.92);
  const f={x:-Math.sin(kernel.cam.yaw),z:-Math.cos(kernel.cam.yaw)};
  const r={x:-f.z,z:f.x};
  const wish=(_wish||(_wish=new kernel.V3())).set(f.x*iz+r.x*ix,0,f.z*iz+r.z*ix);
  const maxSp=(p.sprint?9.2:4.6)*(p.slowT>0?.45:1)*(p.atk?.22:1);
  const accel=p.grounded?11:3.2;
  if(p.dashT>0){p.dashT=Math.max(0,p.dashT-dt);
    kernel.burst(p.pos.x,p.y+1.1,p.pos.z,4,0x8ad4e8,.6,.6,0);
    kernel.burst(p.pos.x,p.y+.7,p.pos.z,2,0xffc4dc,.5,.7,0);
  }else{
    p.vel.x=kernel.damp(p.vel.x,wish.x*maxSp,accel*.62,dt);
    p.vel.z=kernel.damp(p.vel.z,wish.z*maxSp,accel*.62,dt);
  }
  if(il>.12&&!p.atk){
    const desired=Math.atan2(wish.x,wish.z);
    p.yaw=kernel.angLerp(p.yaw,desired,1-Math.exp(-13*dt));
  }
  p.pos.x+=p.vel.x*dt;p.pos.z+=p.vel.z*dt;
  _dyn.length=0;let _di=0;
  for(const n of kernel.npcs){if(n.sitting)continue;
    const e=_dynPool[_di]||(_dynPool[_di]={x:0,z:0,r:.34});_di++;e.x=n.pos.x;e.z=n.pos.z;e.r=.34;_dyn.push(e)}
  for(const m of kernel.monsters){if(m.dead>0)continue;
    const e=_dynPool[_di]||(_dynPool[_di]={x:0,z:0,r:0});_di++;e.x=m.pos.x;e.z=m.pos.z;e.r=.8*m.scale;_dyn.push(e)}
  // Boss 動態碰撞圓 r1.9（2026-12-27 修復 7）：衝刺不能穿身；近戰判定 5.0m 仍打得到核心
  if(kernel.bossDynCollider){const bc=kernel.bossDynCollider();
    if(bc){const e=_dynPool[_di]||(_dynPool[_di]={x:0,z:0,r:0});_di++;
      e.x=bc.x;e.z=bc.z;e.r=bc.r;_dyn.push(e)}}
  if(!p.sitting&&!p.lying)kernel.resolveCollisions(p.pos,.38,_dyn,p.y);
  // 卡地形脫困（修復 1）：有移動意圖卻 1.2 秒幾乎沒位移 → 往輸入方向側移找空位
  if(il>.25&&p.grounded&&!p.sitting&&!p.lying){
    p._stuckT=(p._stuckT||0)+dt;
    if(p._stuckT>1.2){
      const moved=p._stuckPos?Math.hypot(p.pos.x-p._stuckPos[0],p.pos.z-p._stuckPos[1]):9;
      if(moved<.16&&kernel.isFreeSpot){
        const wa=Math.atan2(wish.x,wish.z);
        for(const da of [.7,-.7,1.4,-1.4,2.2,-2.2])for(const r of [.75,1.1]){
          const nx=p.pos.x+Math.sin(wa+da)*r,nz=p.pos.z+Math.cos(wa+da)*r;
          if(kernel.isFreeSpot(nx,nz,.38,p.y)){p.pos.x=nx;p.pos.z=nz;kernel.moveTarget=null;break}
        }
      }
      p._stuckT=0;p._stuckPos=[p.pos.x,p.pos.z];
    }
  }else{p._stuckT=0;p._stuckPos=[p.pos.x,p.pos.z]}
  { /* 野外硬邊界：花牆環半徑內（wild-expansion WILD_BOUNDARY_R=190，留 2m 緩衝） */
    const br=(kernel.WILD_BOUNDARY_R||190)-2, bd=Math.hypot(p.pos.x,p.pos.z+10);
    if(bd>br){p.pos.x*=(br/bd);p.pos.z=-10+(p.pos.z+10)*(br/bd);
      if(!p._boundToast||performance.now()-p._boundToast>6000){p._boundToast=performance.now();
        kernel.toast("花牆擋住了去路——這是繁花之城的邊界","BOUNDARY",2200)}}
  }
  const gy=kernel.floorSupport?kernel.floorSupport(p.pos.x,p.pos.z,p.y):kernel.groundH(p.pos.x,p.pos.z); /* 樓梯/樓板/平台支撐 */
  if(p.lying){p.y=p.lying.topY;p.vy=0;p.grounded=true;p.vel.x=p.vel.z=0} /* 躺床：固定床面高度 */
  else if(p.sitting&&p.sitting.y!==undefined){p.y=p.sitting.y+(p.sitting.yOff||0);p.vy=0;p.grounded=true} /* 坐椅/坐墊高度 */
  else if(p.grounded&&gy>=p.y-.55&&gy<=p.y+.62){p.y=gy;p.vy=0} /* 上下樓梯貼合斜面 */
  else if(!p.grounded||p.y>gy+.02){
    if(!(p.dashT>0))p.vy-=21*dt;p.y+=p.vy*dt;
    if(p.y<=gy){p.y=gy;p.vy=0;p.grounded=true;p.jumps=0;p.dashT=0;
      kernel.burst(p.pos.x,gy+.15,p.pos.z,10,0xd8e8c8,1.6,.55,-2,.6);kernel.Snd.step(true)}
  }else p.y=gy;
  p.speed=Math.hypot(p.vel.x,p.vel.z);
  p.moving=p.speed>.4;
  if(p.grounded&&p.moving){
    stepAcc+=p.speed*dt;
    if(stepAcc>(p.sprint?3.4:2.3)){stepAcc=0;kernel.Snd.step(p.sprint);
      if(p.pos.z<-20)kernel.burst(p.pos.x,p.y+.2,p.pos.z,3,0xffc4dc,1,.8,-.5,1)}
  }
  // 城內緩慢回復
  if(p.pos.z>-20&&p.hp<p.maxhp){p.hp=Math.min(p.maxhp,p.hp+26*dt);if((t*2|0)!==((t-dt)*2|0))kernel.updateHUD()}
  // 攻擊時間軸
  let strike=0;
  if(p.atk){
    const dur=(p.atk===3?.62:.44)/(kernel.weaponShop?kernel.weaponShop.mods(p.atk).speed:1);
    p.atkT+=dt/dur;
    if(p.atkT>=.4&&!p.atkHit){p.atkHit=true;kernel.swordHit(p.atk);
      p.vel.x+=Math.sin(p.yaw)*(p.atk===3?4.4:2.6);
      p.vel.z+=Math.cos(p.yaw)*(p.atk===3?4.4:2.6);}
    if(p.atkT>=1){
      if(p.atkQueue){p.atk=p.atkQueue;p.atkT=0;p.atkHit=false;p.atkQueue=0;kernel.Snd.swing(p.atk-1);
        if(kernel.skillVfx)kernel.skillVfx.begin(p.atk,kernel.weaponShop?kernel.weaponShop.trailColors()[0]:0x6fd4e8);
        kernel.anim.trail.m.material.uniforms.uCol.value.set((kernel.weaponShop?kernel.weaponShop.trailColors():[0x6fd4e8,0x8ae8c8,0xffc94d])[p.atk-1]);}
      else{p.atk=0;p.atkQueue=0;if(kernel.skillVfx)kernel.skillVfx.end()}
    }
  }
  p.inspectT=Math.max(0,(p.inspectT||0)-dt);
  p.ch.root.position.set(p.pos.x,p.y,p.pos.z);
  if(p.lying){p.ch.root.rotation.order="YXZ";
    p.ch.root.rotation.set(-Math.PI/2+.07,p.yaw,0)} /* 躺臥：仰躺、頭朝床頭 */
  else{p.ch.root.rotation.order="XYZ";p.ch.root.rotation.set(0,p.yaw,0)}
  kernel.poseChar(p.ch,t,dt,{speed:(p.sitting||p.lying)?0:p.speed,
    action:p.atk?null:(p.inspectT>0?"arrange":(p.hasFlower&&p.flowerHeld&&p.speed<1?"carry":"swordIdle")),
    sit:!!p.sitting,lie:!!p.lying,air:!p.grounded&&!p.lying,
    lookYaw:p.sitting?Math.sin(t*.3)*.5:0,lookPitch:p.sitting?-.08:(p.lying?.12:0)});
  if(p.atk)strike=kernel.attackPose(p.ch,p.atk,kernel.clamp(p.atkT,0,1));
  if(p.hurtT>.35){p.ch.torso.rotation.x-=.24;p.ch.torso.rotation.z+=.16;p.ch.head.rotation.x-=.2}
  // 劍光拖尾
  const tr=kernel.anim.trail;
  p.ch.root.updateMatrixWorld(true);
  const tip=_tip||(_tip=new kernel.V3()),base=_base||(_base=new kernel.V3());
  kernel.swordTip.getWorldPosition(tip);kernel.swordBase.getWorldPosition(base);
  const sv=kernel.skillVfx;
  if(sv&&sv.ready){ /* 共用劍光取代自製緞帶（淨增 phone+1/full+2 draw calls） */
    tr.m.visible=false;
    if(p.atk)sv.sample(base,tip);
  }else{ /* 降級：自製緞帶，環狀重用軌跡點不每幀配置 */
    tr.m.visible=true;
    if(!_trailPool||_trailPool.length!==tr.N)_trailPool=Array.from({length:tr.N},()=>[new kernel.V3(),new kernel.V3()]);
    const _pair=_trailPool[_trailI++%tr.N];_pair[0].copy(tip);_pair[1].copy(base);
    tr.hist.push(_pair);
    while(tr.hist.length>tr.N)tr.hist.shift();
    const tp=tr.m.geometry.attributes.position;
    for(let i=0;i<tr.N;i++){
      const h=tr.hist[Math.min(i,tr.hist.length-1)]||[tip,base];
      tp.setXYZ(i*2,h[1].x,h[1].y,h[1].z);
      tp.setXYZ(i*2+1,h[0].x,h[0].y,h[0].z);
    }
    tp.needsUpdate=true;
    tr.m.material.uniforms.uOn.value=kernel.damp(tr.m.material.uniforms.uOn.value,p.atk?1:0,p.atk?22:7,dt);
  }
  if(sv)sv.update(dt); /* 劍光淡出＋feel，view 供下方相機套用 */
  kernel.anim.blade.material.emissiveIntensity=p.atk?1.5:.08;
  if(p.atk&&Math.random()<.75)kernel.burst(tip.x,tip.y,tip.z,2,sv?sv.segColors[p.atk-1]:0x8ad4e8,.7,.55,0);
  // 相機
  const targetFov=(p.dashT>0?68:p.sprint&&p.speed>6?63:p.atk===3?58:55)-(sv?sv.view.fov:0); /* feel FOV收縮 */
  const _nf=kernel.damp(kernel.camera.fov,targetFov,5,dt);
  if(Math.abs(_nf-kernel.camera.fov)>1e-4){kernel.camera.fov=_nf;kernel.camera.updateProjectionMatrix()} /* fov 未變不重算投影 */
  kernel.cam.shake=Math.max(0,kernel.cam.shake-dt*1.5);
  let cx,cy,cz,lx,ly,lz;
  if(kernel.cam.scenic){
    const a=t*.07;
    cx=Math.cos(a)*46;cz=-24+Math.sin(a)*46;cy=19+Math.sin(t*.13)*4;
    lx=0;ly=5;lz=-34;
    kernel.camera.position.set(cx,cy,cz);kernel.camera.lookAt(lx,ly,lz);
  }else{
    if(!kernel.started)kernel.cam.yaw=Math.sin(t*.11)*.55;
    const inside=kernel.playerInside;
    // 室內視野（修復 5）：建築擴大+牆屋頂透視後，室內可用 4.6–7.5m 距離俯瞰分區
    const d=inside?Math.max(kernel.ExpansionLogic.SMALL_INTERIOR_CAM_DIST,
        Math.min(kernel.cam.dist,7.5))
      :kernel.cam.dist*(innerWidth<640?.86:1);
    const effPitch=inside?kernel.clamp(kernel.cam.pitch,-.02,1.25):kernel.cam.pitch;
    const px=p.pos.x,py=p.y+1.72,pz=p.pos.z;
    cx=px+Math.sin(kernel.cam.yaw)*Math.cos(effPitch)*d;
    cz=pz+Math.cos(kernel.cam.yaw)*Math.cos(effPitch)*d;
    cy=py+Math.sin(effPitch)*d;
    { // 相機碰撞：沿視線檢查碰撞體，拉近避免穿樹穿牆
      let maxT=1;
      for(let i=2;i<=14;i++){const tt=i/14;
        const qx=kernel.lerp(px,cx,tt),qz=kernel.lerp(pz,cz,tt);
        let hit=false;
        for(const c of kernel.colliderNear(qx,qz)){
          if(c.r!==undefined){const dx=qx-c.x,dz=qz-c.z,R=c.r+.22;if(dx*dx+dz*dz<R*R){hit=true;break}}
          else{const dx=qx-c.x,dz=qz-c.z,lx=dx*c.cos-dz*c.sin,lz=dx*c.sin+dz*c.cos;
            if(Math.abs(lx)<c.hw+.22&&Math.abs(lz)<c.hd+.22){hit=true;break}}
        }
        if(hit){maxT=Math.max(.14,(i-1.4)/14);break}
      }
      if(maxT<1){cx=kernel.lerp(px,cx,maxT);cz=kernel.lerp(pz,cz,maxT);cy=kernel.lerp(py+ .4,cy,maxT)}
    }
    const minY=Math.max(kernel.groundH(cx,cz)+.65,inside?p.y+.95:0);
    if(cy<minY)cy=minY;
    kernel.camera.position.x=kernel.damp(kernel.camera.position.x,cx,kernel.started?14:3,dt);
    kernel.camera.position.y=kernel.damp(kernel.camera.position.y,cy,kernel.started?11:3,dt);
    kernel.camera.position.z=kernel.damp(kernel.camera.position.z,cz,kernel.started?14:3,dt);
    if(kernel.cam.shake>0&&!kernel.reduced){ /* Boss/衝刺等自製shake保留，命中shake已由feel接手 */
      kernel.camera.position.x+=(Math.random()-.5)*kernel.cam.shake*.5;
      kernel.camera.position.y+=(Math.random()-.5)*kernel.cam.shake*.4;
    }
    if(sv){kernel.camera.position.x+=sv.view.x;kernel.camera.position.y+=sv.view.y;kernel.camera.position.z+=sv.view.z}
    // 視線沿相機前方（修復 5 室內方向相反感：舊版朝玩家 yaw 偏移，轉身時畫面橫移）
    kernel.camera.lookAt(px-Math.sin(kernel.cam.yaw)*.7,py+.18,pz-Math.cos(kernel.cam.yaw)*.7);
    if(sv&&sv.view.roll)kernel.camera.rotateZ(sv.view.roll);
  }
  // 太陽陰影跟隨
  const sd=kernel.skyUni.uSunDir.value;
  const sx=Math.round(p.pos.x/4)*4,sz=Math.round(p.pos.z/4)*4;
  kernel.sun.position.set(sx+sd.x*95,sd.y*95+18,sz+sd.z*95);
  kernel.sun.target.position.set(sx,0,sz);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.updatePlayer = updatePlayer;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ---------- 玩家更新 ---------- */
stepAcc = 0;
}
