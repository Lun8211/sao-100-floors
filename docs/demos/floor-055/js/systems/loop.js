/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 主迴圈
 * 職責：每幀更新、戰鬥、相機、驗收掛鉤 window.__game
 * 來源：原單檔 index.html 第 4437–4773 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, LOWPOWER, NEST, V3, airRings, angDiff, angLerp, animateChar, applyHit, applySky, burst, camDist, camPitch, camYaw, camera, clamp, collide, colliders, currentInteract, damagePlayer, dlgNPC, doInteract, dragon, dummies, dustPts, dustSeed, emberPts, emberSeed, findInteract, flagMeshes, forgeFire, gates, groundAt, ingots, joyVec, jump, keys, lerp, monsters, nightT, nightTarget, npcs, panelOpen, pc, player, playerSword, portalCore, portalGroup, portalRings, refreshHUD, renderer, rr, scene, sfx, shake, skyUni, smooth, snowPts, snowSeed, startAttack, startGame, started, sun, teleporting, toast, touchRun, trail, updateDmgNumbers, updateDragon, updateMonster, updateNPC, updateShards
 * 匯出（kernel 共享）：（無）
 */

let kernel;
let clockT, lastNow, fpsAcc, fpsN, fpsShow, zoneName;
let camFocus, camDir, camQ, camDesired;let _swordBase,_swordTip; /* 共用劍光取樣暫存 */ /* updateCamera 暫存向量，逐幀重用不配置 */


function zoneAt(x,z){
  if(kernel.player.pos.y>20&&Math.hypot(x-84,z-2)<33)return "熔爐競技場 · 守層 Boss";
  if(x<-52)return Math.hypot(x-kernel.NEST.x,z-kernel.NEST.z)<20?"西山 · 白龍巢穴":x<-74?"西山水晶柱群":"西部雪原";
  if(z>52)return Math.hypot(x-18,z-96)<20?"南松林 · 伐木營":"南松林";
  if(z<-52)return Math.hypot(x,z+108)<30?"北無名村":"北境野外";
  if(x>52)return x>88?"迷宮區 · 裂谷盡頭":"乾旱峽谷";
  if(kernel.player.pos.y>5)return "城牆巡邏道";
  if(z<-13&&Math.abs(x)<24)return "血盟騎士團總部前";
  if(x>17&&z<-3)return "訓練場";
  if(x>20&&z>8)return "軍需倉庫";
  if(x<-20&&z>9)return "鍛爐巷";
  if(x<-24&&z<-3)return "圈內生活區";
  if(z>19)return "要塞大道 · 商店街";
  if(Math.hypot(x,z-4)<16)return "鋼鐵之城 · 轉移門廣場";
  return "要塞大道";
}

function updatePlayer(t,dt){
  var p=kernel.player;
  p.hurtCd-=dt;p.comboWin-=dt;
  if(p.deadT>0){
    p.deadT-=dt;
    if(p.deadT<=0){
      p.pos.set(5.5,0,17.5);p.vel.set(0,0,0);p.hp=p.maxHp;kernel.pc.g.visible=true;
      p.yaw=Math.PI+0.3;kernel.camYaw=p.yaw;kernel.refreshHUD();kernel.sfx("heal");
      kernel.burst(p.pos.x,1.4,p.pos.z,44,0x9fd4f0,3,3);
      kernel.monsters.forEach(function(m){if(m.state==="chase")m.state="return"});
      if(kernel.dragon.state==="fight")kernel.dragon.state="idle";
    }
    return;
  }
  /* 家具姿勢（躺床/坐椅）：凍結位移與碰撞，移動鍵/跳躍結束姿勢 */
  if(kernel.furniturePose){
    var _mv=kernel.keys.KeyW||kernel.keys.KeyA||kernel.keys.KeyS||kernel.keys.KeyD||
      kernel.keys.ArrowUp||kernel.keys.ArrowDown||kernel.keys.ArrowLeft||kernel.keys.ArrowRight||
      kernel.keys.Space||Math.hypot(kernel.joyVec.x,kernel.joyVec.y)>0.35;
    if(_mv&&kernel.furniturePose.t>0.35){kernel.endFurniturePose();}
    else{
      if(kernel.updateFurniture)kernel.updateFurniture(dt);
      p.vel.set(0,0,0);p.speedNow=0;p.grounded=true;
      kernel.pc.mode=kernel.furniturePose.kind==="bed"?"lie":"sit";
      kernel.pc.speed=0;kernel.pc.yaw=p.yaw;
      kernel.pc.g.position.copy(p.pos);
      kernel.pc.g.rotation.x=kernel.furniturePose.kind==="bed"?-1.32:0;
      kernel.animateChar(kernel.pc,t,dt);
      return;
    }
  }
  var ix=0,iz=0;
  if(!kernel.dlgNPC&&!kernel.panelOpen){
    if(kernel.keys.KeyW||kernel.keys.ArrowUp)iz+=1;
    if(kernel.keys.KeyS||kernel.keys.ArrowDown)iz-=1;
    if(kernel.keys.KeyD||kernel.keys.ArrowRight)ix+=1;
    if(kernel.keys.KeyA||kernel.keys.ArrowLeft)ix-=1;
    ix+=kernel.joyVec.x;iz-=kernel.joyVec.y;
  }
  var mag=Math.hypot(ix,iz);
  if(mag>1){ix/=mag;iz/=mag;mag=1;}
  /* fix29 左鍵點擊移動：無手動輸入時朝 clickTarget 走；手動/對話/面板取消。
     nav-guide：朝 A* waypoint 走（被地形擋住自動繞行）；卡住先重規劃改道，
     仍失敗才停止＋提示。進度以剩餘路徑長計（繞行時直線距離可能暫時變大）。 */
  if(mag>0.12||kernel.dlgNPC||kernel.panelOpen){if(kernel.clickTarget)kernel.setClickTarget(null);}
  else if(kernel.clickTarget&&p.atkT<=0){
    var _ct=kernel.clickTarget;
    var _nav=kernel.navGuide?kernel.navGuide.steer():null;
    var _tx=_nav?_nav.x:_ct.x,_tz=_nav?_nav.z:_ct.z;
    var _dx=_tx-p.pos.x,_dz=_tz-p.pos.z,_cd=Math.hypot(_dx,_dz);
    var _finalD=Math.hypot(_ct.x-p.pos.x,_ct.z-p.pos.z);
    if(_finalD<0.45){kernel.setClickTarget(null);}
    else{
      _ct.t=(_ct.t||0)+dt;
      var _prog=(kernel.navGuide&&kernel.navGuide.remaining()!=null)?kernel.navGuide.remaining():_finalD;
      if(_ct.lastD===undefined||_prog<_ct.lastD-0.05){_ct.lastD=_prog;_ct.stuck=0;}
      else{_ct.stuck=(_ct.stuck||0)+dt;
        if(_ct.stuck>1.4){
          if(kernel.navGuide&&kernel.navGuide.replan()){_ct.stuck=0;_ct.lastD=undefined;}
          else{kernel.setClickTarget(null);kernel.toast("移動","前方被擋住了、也繞不過去，已停止移動，換個位置點點看。",2);}}}
      if(kernel.clickTarget&&_cd>0.01){
        var _fx=Math.sin(kernel.camYaw),_fz=Math.cos(kernel.camYaw);
        var _rx=-Math.cos(kernel.camYaw),_rz=Math.sin(kernel.camYaw);
        iz=(_dx/_cd)*_fx+(_dz/_cd)*_fz; ix=(_dx/_cd)*_rx+(_dz/_cd)*_rz; mag=1;
      }
    }
  }
  p.sprinting=(kernel.keys.ShiftLeft||kernel.keys.ShiftRight||kernel.touchRun)&&mag>0.15;
  var maxSp=(p.sprinting?9.2:4.6)*(p.speedMul||1); /* 擴充 Buff 移動倍率 */
  if(p.atkT>0)maxSp*=0.35;
  var fx=Math.sin(kernel.camYaw),fz=Math.cos(kernel.camYaw);
  var rx=-Math.cos(kernel.camYaw),rz=Math.sin(kernel.camYaw);
  var wx=(fx*iz+rx*ix),wz=(fz*iz+rz*ix);
  var accel=p.grounded?11:3.2;
  if(p.dashT>0){
    p.dashT-=dt;p.vel.y*=1-6*dt;
    kernel.burst(p.pos.x,p.pos.y+1.1,p.pos.z,2,0xffd9a0,0.7,0.4);
  }else{
    p.vel.x=kernel.lerp(p.vel.x,wx*maxSp,1-Math.pow(0.5,dt*accel*0.62));
    p.vel.z=kernel.lerp(p.vel.z,wz*maxSp,1-Math.pow(0.5,dt*accel*0.62));
  }
  if(mag>0.12&&p.atkT<=0){
    var targetYaw=Math.atan2(wx,wz);
    p.yaw=kernel.angLerp(p.yaw,targetYaw,1-Math.pow(0.00004,dt));
  }
  /* soft lock: face nearest enemy while attacking */
  if(p.atkT>0){
    var bestD=6,best=null;
    kernel.monsters.forEach(function(m){if(m.dead>0)return;
      var d=Math.hypot(m.x-p.pos.x,m.z-p.pos.z);if(d<bestD){bestD=d;best=m;}});
    (kernel.dummies||[]).forEach(function(dm){ /* 假人軟鎖定：只轉向不位移 */
      var d=Math.hypot(dm.x-p.pos.x,dm.z-p.pos.z);if(d<bestD){bestD=d;best=dm;}});
    if(kernel.dragon.dead<=0&&Math.hypot(kernel.dragon.x-p.pos.x,kernel.dragon.z-p.pos.z)<10)best=kernel.dragon;
    if(best)p.yaw=kernel.angLerp(p.yaw,Math.atan2(best.x-p.pos.x,best.z-p.pos.z),dt*10);
  }
  /* 子步進防穿牆（比照 56 層 movement.js）：位移切成 <=0.25m 子步，每步解碰撞，
     高速空中衝刺（17m/s）與低幀率大 dt 都不會一幀跨過薄牆。
     限制：collide 為 AABB 近似，旋轉障礙（solid 的 ry）只在近 90° 時交換寬深，
     中間角度的角落精度仍為近似；子步進保證不穿越，OBB 精確解算未做。 */
  var moveX=p.vel.x*dt,moveZ=p.vel.z*dt;
  var steps=Math.max(1,Math.min(32,Math.ceil(Math.hypot(moveX,moveZ)/0.25)));
  var stepX=moveX/steps,stepZ=moveZ/steps;
  var cp={x:p.pos.x,z:p.pos.z};
  for(var si=0;si<steps;si++){
    p.pos.x+=stepX;p.pos.z+=stepZ;
    p.pos.x=kernel.clamp(p.pos.x,-128,112);p.pos.z=kernel.clamp(p.pos.z,-140,150); /* 野外擴充：北無名村/南松林 */
    cp.x=p.pos.x;cp.z=p.pos.z;
    kernel.collide(cp,0.46,p.pos.y);
    /* NPC bodies are solid too */
    kernel.npcs.forEach(function(n){
      if(Math.abs(n.y-p.pos.y)>2.2)return;
      var dx=cp.x-n.x,dz=cp.z-n.z,d=Math.hypot(dx,dz);
      if(d<0.86&&d>0.001){cp.x=n.x+dx/d*0.86;cp.z=n.z+dz/d*0.86;}
    });
    kernel.monsters.forEach(function(m){
      if(m.dead>0)return;
      var dx=cp.x-m.x,dz=cp.z-m.z,d=Math.hypot(dx,dz),r=m.rig.kind==="wolf"?1.1:1.25;
      if(d<r&&d>0.001){cp.x=m.x+dx/d*r;cp.z=m.z+dz/d*r;}
    });
    p.pos.x=cp.x;p.pos.z=cp.z;
  }
  /* vertical */
  var g=kernel.groundAt(p.pos.x,p.pos.z,p.pos.y);
  if(!p.grounded||p.pos.y>g+0.02){
    p.vel.y-=22*dt;p.pos.y+=p.vel.y*dt;
    if(p.pos.y<=g){
      if(p.vel.y<-9){kernel.shake=Math.max(kernel.shake,0.22);kernel.sfx("slam");
        kernel.burst(p.pos.x,g+0.3,p.pos.z,14,0xc8d4de,3,1.5);
        if(p.vel.y<-17)kernel.damagePlayer(420,undefined,undefined,"墜落",true);}
      p.pos.y=g;p.vel.y=0;p.grounded=true;p.jumps=0;p.dashed=false;p.dashT=0;
    }else p.grounded=false;
  }else{p.pos.y=g;p.vel.y=0;p.grounded=true;p.jumps=0;p.dashed=false;}
  p.speedNow=Math.hypot(p.vel.x,p.vel.z);
  if(p.grounded)p.stamina=Math.min(100,p.stamina+dt*46*(p.stamMul||1));
  var _st=kernel.$("stfill");
  _st.style.width=p.stamina+"%";
  _st.style.background=p.stamina<30?"linear-gradient(180deg,#ffb09a,#c7503c)":"linear-gradient(180deg,#ffe2a0,#e8a83e 55%,#b87a1e)";
  if(p.grounded&&p.speedNow>1){
    p.stepAcc+=p.speedNow*dt;
    if(p.stepAcc>2.6){p.stepAcc=0;kernel.sfx("step");}
  }
  /* attack timeline */
  kernel.pc.armOverride=null;kernel.pc.twist=0;kernel.pc.lean=0;kernel.pc.crouch=0;
  if(p.atkT>0){
    p.atkT-=dt;
    var k=1-Math.max(0,p.atkT)/p.atkDur;      /* 0..1 */
    if(!p.hitDone&&k>0.38){p.hitDone=true;kernel.applyHit();}
    var wind=k<0.3?kernel.smooth(k/0.3):0;
    var cut=k>=0.3?Math.pow((k-0.3)/0.7,0.62):0;
    if(p.combo===0){
      kernel.pc.armOverride=[-0.5-cut*0.4,kernel.lerp(kernel.lerp(-0.4,-2.2,wind),0.55,cut),0.5,kernel.lerp(-0.9,-0.15,cut)];
      kernel.pc.twist=kernel.lerp(kernel.lerp(0,-0.55,wind),0.6,cut);kernel.pc.lean=cut*0.22;
    }else if(p.combo===1){
      kernel.pc.armOverride=[-0.9+cut*0.5,kernel.lerp(kernel.lerp(0.5,-1.2,wind),-1.9,cut),0.65,kernel.lerp(0.35,-1.05,cut)];
      kernel.pc.twist=kernel.lerp(kernel.lerp(0.5,0.7,wind),-0.65,cut);kernel.pc.lean=0.14;
    }else{
      kernel.pc.armOverride=[-0.4,kernel.lerp(kernel.lerp(-0.6,-3.0,wind),0.9,Math.pow(cut,1.5)),0.55,-0.12];
      kernel.pc.twist=kernel.lerp(kernel.lerp(0,-0.3,wind),0.2,cut);
      kernel.pc.lean=kernel.lerp(-0.12*wind,0.42,Math.pow(cut,1.5));
      kernel.pc.crouch=Math.sin(kernel.clamp(k,0,1)*Math.PI)*0.14;
    }
    kernel.playerSword.rotation.x=kernel.lerp(2.35,-0.5,kernel.clamp(k*2.4,0,1));
    /* trail arc（共用劍光就緒時隱藏自製弧光，改在animateChar後取樣劍身軌跡） */
    kernel.trail.visible=!(kernel.skillVfx&&kernel.skillVfx.ready)&&k>0.22&&k<0.92;
    kernel.trail.material.uniforms.uA.value=Math.sin(kernel.clamp((k-0.22)/0.7,0,1)*Math.PI)*0.95;
    kernel.trail.position.set(p.pos.x,p.pos.y+1.35,p.pos.z);
    if(p.combo===2){
      kernel.trail.rotation.set(0,p.yaw+Math.PI/2,kernel.lerp(1.4,-1.2,cut));
    }else{
      kernel.trail.rotation.set(-Math.PI/2+0.24,0,0);
      kernel.trail.rotateY(0);
      kernel.trail.rotation.order="YXZ";
      kernel.trail.rotation.y=p.yaw+(p.combo?kernel.lerp(-2.4,0.4,cut):kernel.lerp(0.6,-2.2,cut));
      kernel.trail.rotation.x=-Math.PI/2+0.22;
    }
    if(p.atkT<=0){kernel.trail.visible=false;
      if(p.atkQueueSeg){var _q=p.atkQueueSeg;p.atkQueueSeg=0;kernel.startAttack(_q,true);}
      else if(kernel.skillVfx)kernel.skillVfx.end();}
  }else{
    kernel.playerSword.rotation.x=kernel.lerp(kernel.playerSword.rotation.x,2.35,dt*7);
    kernel.trail.visible=false;
  }
  kernel.pc.speed=p.grounded?p.speedNow:p.speedNow*0.4;
  kernel.pc.mode=p.grounded?"idle":"idle";
  if(!p.grounded&&p.atkT<=0){
    if(p.dashT>0){kernel.pc.armOverride=[0.7,0.9,0.4,-0.35];kernel.pc.legPose=0.55;kernel.pc.lean=0.62;}
    else if(p.jumps>=2){kernel.pc.armOverride=[-1.3,-0.5,0.8,-0.5];kernel.pc.legPose=0.7;kernel.pc.lean=0.18;}
    else{kernel.pc.armOverride=[-0.7,-0.9,0.75,-0.7];kernel.pc.legPose=0.4;kernel.pc.lean=0.1;}
  }else kernel.pc.legPose=0;
  for(var ai=kernel.airRings.length-1;ai>=0;ai--){var ar=kernel.airRings[ai];ar.t-=dt;
    ar.m.scale.addScalar(dt*5.2);ar.m.material.opacity=kernel.clamp(ar.t*2.2,0,1);
    if(ar.t<=0){if(kernel.releaseAirRing)kernel.releaseAirRing(ar.m);else{kernel.scene.remove(ar.m);ar.m.material.dispose();}kernel.airRings.splice(ai,1);}}
  kernel.pc.yaw=p.yaw;
  kernel.pc.look=kernel.clamp(kernel.angDiff(p.yaw,kernel.camYaw)*0.35,-0.6,0.6);
  kernel.pc.g.position.copy(p.pos);
  kernel.animateChar(kernel.pc,t,dt);
  if(kernel.skillVfx&&kernel.skillVfx.ready&&p.atkT>0){ /* 沿劍身實際軌跡取樣（取代固定弧光） */
    if(!_swordBase){_swordBase=new kernel.V3();_swordTip=new kernel.V3();}
    kernel.pc.g.updateMatrixWorld(true);
    kernel.playerSword.localToWorld(_swordBase.set(0,0.12,0));
    kernel.playerSword.localToWorld(_swordTip.set(0,1.45,0));
    kernel.skillVfx.sample(_swordBase,_swordTip);
  }
  /* zone banner */
  var zn=zoneAt(p.pos.x,p.pos.z);
  if(zn!==zoneName){
    zoneName=zn;kernel.$("locSub").textContent=zn;
    if(kernel.started&&(zn.indexOf("雪原")>=0||zn.indexOf("峽谷")>=0||zn.indexOf("巢穴")>=0||zn.indexOf("迷宮")>=0))
      kernel.toast(zn,zn.indexOf("巢穴")>=0?"反水晶力場 · 轉移結晶無效":zn.indexOf("雪")>=0?"初夏仍積雪 · 凍骨與白狼出沒":"乾旱揚塵 · 小心腳下的鑄鐵蠍",2.8);
  }
}

function updateCamera(dt){
  var p=kernel.player;
  if(!camFocus){camFocus=new kernel.V3();camDir=new kernel.V3();camQ=new kernel.V3();camDesired=new kernel.V3();}
  /* 小遊戲專屬固定特寫機位（釣魚看浮標/打鐵看鐵砧，避柱與欄杆）：
     minigames 設定 kernel.xCamOverride，結束清除，平滑進出。 */
  if(kernel.xCamOverride){
    var ov=kernel.xCamOverride;
    camDesired.set(ov.pos[0],ov.pos[1],ov.pos[2]);
    if(!updateCamera.init){kernel.camera.position.copy(camDesired);updateCamera.init=true;}
    else kernel.camera.position.lerp(camDesired,1-Math.pow(0.0000015,kernel.rawDt||dt));
    kernel.camera.lookAt(ov.look[0],ov.look[1],ov.look[2]);
    return;
  }
  /* 瞭望塔頂：臂長縮到 2.6m、maxPitch 限制拉入屋簷下（不穿錐頂/柱） */
  var towerTop=p.pos.y>=9.5&&p.pos.x>-48.2&&p.pos.x<-40.8&&p.pos.z>25.2&&p.pos.z<32.8;
  var indoor=kernel.insideBuilding||null; /* fix29 室內透視+控制方向 */
  var effPitch=towerTop?Math.min(kernel.camPitch,0.22):kernel.camPitch;
  var targetDist=kernel.camDist+(p.sprinting&&p.speedNow>6?1.4:0);
  if(towerTop)targetDist=Math.min(targetDist,2.6);
  if(indoor&&!towerTop)targetDist=Math.min(Math.max(targetDist,5.2),7.2);
  var fovT=(p.sprinting&&p.speedNow>6.5?64:55)-(kernel.skillVfx?kernel.skillVfx.view.fov:0);
  if(Math.abs(kernel.camera.fov-fovT)>0.05){kernel.camera.fov=kernel.lerp(kernel.camera.fov,fovT,dt*4);kernel.camera.updateProjectionMatrix();}
  /* 暫存向量重用，逐幀零配置；碰撞體仍線性掃描（命中即 break），空間格網未做 */
  var focus=camFocus.set(p.pos.x,p.pos.y+2.05,p.pos.z);
  var dir=camDir.set(-Math.sin(kernel.camYaw)*Math.cos(effPitch),Math.sin(effPitch)+0.16,-Math.cos(kernel.camYaw)*Math.cos(effPitch)).normalize();
  var dist=targetDist;
  /* boom collision: pull in before walls（室內外殼淡出，不拉近翻側，避免控制方向相反） */
  for(var s=indoor?targetDist+1:1.2;s<=targetDist;s+=0.55){
    var q=camQ.copy(focus).addScaledVector(dir,s);
    var blocked=false;
    for(var i=0;i<kernel.colliders.length;i++){var c=kernel.colliders[i];
      if(c.off)continue;
      if(q.x>c.x1-0.25&&q.x<c.x2+0.25&&q.z>c.z1-0.25&&q.z<c.z2+0.25&&q.y<c.y1&&q.y>c.y0){blocked=true;break;}}
    if(blocked||q.y<kernel.groundAt(q.x,q.z,q.y)+0.5){dist=Math.max(1.6,s-0.7);break;}
  }
  var desired=camDesired.copy(focus).addScaledVector(dir,dist);
  if(indoor)desired.y=Math.max(desired.y,p.pos.y+1.1);
  else desired.y=Math.max(desired.y,kernel.groundAt(desired.x,desired.z,desired.y)+0.7,0.7);
  /* fix29 牆/屋頂淡出透視：玩家所在建築（或相機落入的建築）外殼淡到 0.16 */
  if(kernel.fadeShellMeshes){
    var fadeName=indoor?indoor.name:null;
    if(!fadeName&&kernel.xInteriors)for(var ii=0;ii<kernel.xInteriors.length;ii++){
      var it=kernel.xInteriors[ii];
      if(Math.abs(desired.x-it.x)<it.w/2+0.6&&Math.abs(desired.z-it.z)<it.d/2+0.6&&
         desired.y<(it.h||6)+2&&p.pos.y<(it.h||6)+2){fadeName=it.name;break;}}
    for(var fi=0;fi<kernel.fadeShellMeshes.length;fi++){
      var fm=kernel.fadeShellMeshes[fi],mt=fm.material;
      var tgt=(fm.userData.fadeShell===fadeName)?0.16:1;
      var cur=fm.userData.fadeCur===undefined?1:fm.userData.fadeCur;
      cur+=(tgt-cur)*Math.min(1,dt*7);if(Math.abs(tgt-cur)<0.01)cur=tgt;
      fm.userData.fadeCur=cur;
      if(cur<0.995){mt.transparent=true;mt.opacity=cur;mt.depthWrite=false;fm.castShadow=false;}
      else if(mt.transparent&&fm.userData.fadeMat!=="glass"){mt.transparent=false;mt.opacity=1;mt.depthWrite=true;fm.castShadow=true;}
      var srcM=kernel.MAT[fm.userData.fadeMat];
      if(srcM&&mt.emissiveIntensity!==undefined&&srcM.emissiveIntensity!==undefined)
        mt.emissiveIntensity=srcM.emissiveIntensity;
    }
    kernel.fadeShellName=fadeName;
  }
  if(towerTop)desired.y=Math.min(desired.y,13.35); /* 屋簷下限高 */
  if(!updateCamera.init){kernel.camera.position.copy(desired);updateCamera.init=true;}
  else kernel.camera.position.lerp(desired,1-Math.pow(0.0000015,dt));
  if(kernel.shake>0.003){ /* Boss/墜落等自製shake保留，命中shake由feel接手 */
    kernel.camera.position.x+=kernel.rr(-1,1)*kernel.shake*0.24;
    kernel.camera.position.y+=kernel.rr(-1,1)*kernel.shake*0.18;
    kernel.shake*=Math.pow(0.0018,dt);
  }
  if(kernel.skillVfx){var _v=kernel.skillVfx.view;
    kernel.camera.position.x+=_v.x;kernel.camera.position.y+=_v.y;kernel.camera.position.z+=_v.z;}
  kernel.camera.lookAt(focus.x+Math.sin(kernel.camYaw)*1.6,focus.y+0.25,focus.z+Math.cos(kernel.camYaw)*1.6);
  if(kernel.skillVfx&&kernel.skillVfx.view.roll)kernel.camera.rotateZ(kernel.skillVfx.view.roll);
  /* compass: 0 = north */
  var deg=((Math.atan2(Math.sin(kernel.camYaw),-Math.cos(kernel.camYaw))*180/Math.PI)+360)%360;
  kernel.$("compassInner").style.transform="translateX("+(-deg*1.6)+"px)";
}

function updateWorld(t,dt){
  if(kernel.flameTick)kernel.flameTick(); /* fix29 統一火焰每幀更新 */
  /* flags in the steel-city wind */
  kernel.flagMeshes.forEach(function(f){
    if(!f.visible)return; /* 距離剔除的旗幟跳過頂點更新 */
    var pos=f.geometry.attributes.position,base=f.userData.base,ph=f.userData.phase,h=f.userData.h;
    for(var i=0;i<pos.count;i++){
      var x=base[i*3],y=base[i*3+1],k=-y/h;
      var amp=f.userData.amp||1;pos.setZ(i,(Math.sin(t*3.4+ph+x*2.6-y*1.7)*0.17*k+Math.sin(t*6.1+ph*2-y*3.4)*0.06*k)*amp);
      pos.setX(i,x+Math.sin(t*2.2+ph-y*1.2)*0.09*k*k*amp);
    }
    pos.needsUpdate=true;
  });
  /* portal */
  kernel.portalRings.forEach(function(r,i){
    r.rotation.z+=dt*r.userData.sp;
    r.rotation.x=Math.sin(t*0.5+i)*0.16+r.userData.tilt*0.3;
    r.rotation.y=Math.sin(t*0.34+i*2)*0.22;
  });
  kernel.portalCore.material.uniforms.uTime.value=t;
  kernel.portalCore.material.uniforms.uBoost.value=Math.max(0,kernel.portalCore.material.uniforms.uBoost.value-dt*0.55);
  kernel.portalCore.rotation.y=Math.atan2(kernel.camera.position.x-0,kernel.camera.position.z-4);
  kernel.portalGroup.userData.light.intensity=52+Math.sin(t*2.4)*12+kernel.portalCore.material.uniforms.uBoost.value*140;
  if(Math.random()<0.24)kernel.burst(kernel.rr(-2,2),kernel.rr(0.6,2),4+kernel.rr(-2,2),1,0x9fd4f0,0.6,2.4);
  /* gates */
  Object.keys(kernel.gates).forEach(function(k){var gt=kernel.gates[k];
    gt.open=kernel.lerp(gt.open,gt.target,dt*1.15);
    if(Math.abs(gt.open-gt.target)<0.002)gt.open=gt.target;
    gt.doors.forEach(function(d){
      d.pivot.rotation.y=-d.s*gt.side*kernel.smooth(gt.open)*1.92;
    });
    gt.col.off=gt.open>0.55;
  });
  /* dummies wobble */
  kernel.dummies.forEach(function(dm){
    if(dm.wob>0){dm.wob=Math.max(0,dm.wob-dt*1.5);
      dm.body.rotation.x=Math.sin(t*22)*0.22*dm.wob;
      dm.body.rotation.z=Math.cos(t*19)*0.13*dm.wob;
    }else{dm.body.rotation.x=0;dm.body.rotation.z=0;}
  });
  /* forge fire + embers */
  var fl=1+Math.sin(t*11)*0.12+Math.sin(t*23+1)*0.08;
  kernel.forgeFire.scale.set(fl,0.78*(2-fl)*1.02,0.6);
  kernel.forgeFire.userData.light.intensity=42*(1+Math.sin(t*2.6)*0.12); /* #FF7A29 強度2.4×17.5 呼吸±12% */
  /* ingots */
  kernel.ingots.forEach(function(ig,i){
    if(ig.taken>0){ig.taken-=dt;if(ig.taken<=0)ig.g.visible=true;return}
    ig.mesh.rotation.y=t*1.4+i*2;
    ig.g.position.y=0.55+Math.sin(t*2+i*2.2)*0.12;
  });
  /* weather particles around the player */
  var px=kernel.player.pos.x,pz=kernel.player.pos.z;
  var snowAmt=kernel.clamp((-px-6)/46,0,1)*0.9+0.12;
  kernel.snowPts.material.opacity=snowAmt*0.9*(kernel.insideBuilding?0.12:1); /* fix29 雪不穿室內 */
  var sp=kernel.snowPts.geometry.attributes.position;
  for(var i=0;i<kernel.snowSeed.length;i++){var s=kernel.snowSeed[i];
    var yy=((s[1]*26-t*(1.6+s[3]))%26+26)%26;
    sp.setXYZ(i,px+((s[0]*70+t*(2.4+s[3]*2))%70)-35,yy,pz+(s[2]*70-35)+Math.sin(t+s[0]*9)*1.4);
  }
  sp.needsUpdate=true;
  kernel.dustPts.material.opacity=kernel.clamp((px-30)/40,0,1)*0.5*(kernel.insideBuilding?0.12:1);
  if(kernel.dustPts.material.opacity<=0.001){
    kernel.dustPts.visible=false; /* 不在峽谷：早退，不更新也不上傳粒子緩衝 */
  }else{
    kernel.dustPts.visible=true;
    var dp=kernel.dustPts.geometry.attributes.position;
    for(var j=0;j<kernel.dustSeed.length;j++){var d=kernel.dustSeed[j];
      dp.setXYZ(j,px+((d[0]*80+t*(5+d[3]*5))%80)-40,0.3+d[1]*6,pz+(d[2]*70-35)+Math.sin(t*1.4+d[0]*8)*2);
    }
    dp.needsUpdate=true;
  }
  var ep=kernel.emberPts.geometry.attributes.position;
  for(var k2=0;k2<kernel.emberSeed.length;k2++){var e=kernel.emberSeed[k2];
    var src=k2<90?[-34.6,15.4]:[k2<125?-44.6:44.6,4];
    var life=((e[1]+t*0.16)%1);
    ep.setXYZ(k2,src[0]+Math.sin(e[0]*40+t*2)*0.7+life*2.4,1+life*6.5,src[1]+Math.cos(e[0]*31)*0.7);
  }
  ep.needsUpdate=true;
  kernel.emberPts.material.opacity=0.45+kernel.nightT*0.5;
  /* distance culling for animated groups */
  if((updateWorld.n=(updateWorld.n||0)+1)%20===0){
    /* 距離剔除收緊（2026-12-23）：NPC 76->45m、怪 88->55m、旗 80->55m；
       遠距降級：>26m NPC / >34m 怪關 castShadow（陰影 pass 減負） */
    var degrade=function(root,far,store){
      if(!store.list){store.list=[];root.traverse(function(o){
        if(o.isMesh&&o.castShadow)store.list.push(o)});}
      store.list.forEach(function(o){o.castShadow=!far});
    };
    kernel.npcs.forEach(function(n){var d=Math.hypot(n.x-px,n.z-pz);
      n.c.g.visible=d<45; if(n.c.g.visible)degrade(n.c.g,d>26,n);});
    kernel.monsters.forEach(function(m){if(m.dead<=0){var d=Math.hypot(m.x-px,m.z-pz);
      m.rig.g.visible=d<55; if(m.rig.g.visible)degrade(m.rig.g,d>34,m);}});
    kernel.flagMeshes.forEach(function(f){f.visible=Math.hypot(f.position.x-px,f.position.z-pz)<55});
    kernel.dragon.rig.g.visible=kernel.dragon.dead<=0&&Math.hypot(kernel.dragon.x-px,kernel.dragon.z-pz)<120;
  }
  if(kernel.teleporting>0)kernel.teleporting-=dt;
  kernel.updateShards(dt);
  /* sun shadow follows the player */
  var off=kernel.sun.userData.off||new kernel.V3(66,42,34);
  kernel.sun.position.set(px+off.x,kernel.player.pos.y+off.y,pz+off.z);
  kernel.sun.target.position.set(px,kernel.player.pos.y,pz);
  kernel.skyUni.uTime.value=t;
}

function resize(){
  kernel.renderer.setSize(window.innerWidth,window.innerHeight);
  kernel.camera.aspect=window.innerWidth/window.innerHeight;
  kernel.camera.updateProjectionMatrix();
  if(kernel.camera.aspect<0.8)kernel.camDist=Math.max(kernel.camDist,11);
}


function frame(){
  requestAnimationFrame(frame);
  var now=performance.now();
  var dt=kernel.clamp((now-lastNow)/1000,0.001,0.05);lastNow=now;
  kernel.rawDt=dt; /* 演出計時用真實時間 */
  if(kernel.hitstopT>0){kernel.hitstopT-=dt;dt*=0.08;} /* hitstop：命中頓幀 */
  if(kernel.bossTimeScale&&kernel.bossTimeScale!==1)dt*=kernel.bossTimeScale; /* 擊殺慢動作 */
  var frameStart=now;
  clockT+=dt;var t=clockT;
  try{
    if(Math.abs(kernel.nightT-kernel.nightTarget)>0.0005){
      kernel.nightT=kernel.clamp(kernel.nightT+(kernel.nightTarget?dt*0.16:-dt*0.16),0,1);kernel.applySky();
    }
    /* 天空系統每幀推導 nightT 時，夜燈/亮窗也要跟著觸發（與 HUD 時間一致） */
    if(Math.abs((kernel.nightT||0)-(frame.appliedNight==null?-1:frame.appliedNight))>0.01){
      frame.appliedNight=kernel.nightT||0;kernel.applySky();
    }
    var lampOn=!!(kernel.lampBuffActive55&&kernel.lampBuffActive55());
    if(frame.lampOn!==lampOn){frame.lampOn=lampOn;kernel.applySky();} /* 燈油到期亮度回復 */
    if(kernel.started)updatePlayer(t,dt);
    else{ /* idle cinematic drift behind the title */
      kernel.camYaw=Math.PI+0.32+Math.sin(t*0.07)*0.16;
      kernel.pc.g.position.copy(kernel.player.pos);kernel.pc.yaw=kernel.player.yaw;kernel.pc.speed=0;
      kernel.animateChar(kernel.pc,t,dt);
    }
    kernel.npcs.forEach(function(n){kernel.updateNPC(n,t,dt)});
    kernel.monsters.forEach(function(m){kernel.updateMonster(m,t,dt)});
    kernel.updateDragon(t,dt);
    if(kernel.updateBoss)kernel.updateBoss(t,dt);
    updateWorld(t,dt);
    if(kernel.updateExpansion)kernel.updateExpansion(t,dt); /* 世界擴充 */
    if(kernel.updateWild)kernel.updateWild(t,dt); /* 野外擴充 */
    if(kernel.skillVfx)kernel.skillVfx.update(dt);
    if(kernel.navGuide)kernel.navGuide.update(dt,t); /* 導航引導線/標記/邊緣指示 */
    updateCamera(dt);
    kernel.updateDmgNumbers(dt);
    /* interaction prompt */
    if(kernel.started&&!kernel.dlgNPC&&!kernel.panelOpen){
      kernel.currentInteract=kernel.findInteract();
      var pr=kernel.$("prompt");
      if(kernel.currentInteract){pr.style.display="flex";kernel.$("promptText").textContent=kernel.currentInteract.label;}
      else pr.style.display="none";
    }else{kernel.currentInteract=null;kernel.$("prompt").style.display="none";}
    if((frame.n=(frame.n||0)+1)%3===1)kernel.renderer.shadowMap.needsUpdate=true;
    kernel.renderFrame();
    /* 依實際幀耗時自適應降級（不節流輸入/物理/互動）：慢→降解析度/關陰影，快→逐步回復 */
    var cost=performance.now()-frameStart;
    frame.costEMA=frame.costEMA===undefined?cost:frame.costEMA*.92+cost*.08;
    if((frame.qn=(frame.qn||0)+1)>=45){
      frame.qn=0;
      var lvl=frame.qlvl===undefined?(kernel.LOWPOWER?2:0):frame.qlvl;
      if(frame.costEMA>26&&lvl<2)lvl++;
      else if(frame.costEMA<11&&lvl>0)lvl--;
      if(lvl!==frame.qlvl){
        frame.qlvl=lvl;
        kernel.renderer.setPixelRatio(lvl===0?Math.min(window.devicePixelRatio||1,1.5):lvl===1?1:0.6);
        kernel.renderer.shadowMap.enabled=lvl<2;
        if(kernel.scene)kernel.scene.traverse(function(o){if(o.material)o.material.needsUpdate=true});
        resize();
      }
    }
    fpsAcc+=dt;fpsN++;
    if(fpsAcc>0.5){fpsShow=Math.round(fpsN/fpsAcc);fpsAcc=0;fpsN=0;
      if(kernel.$("stats").style.display==="block")
        kernel.$("stats").innerHTML="FPS "+fpsShow+"<br>Draw Calls "+kernel.renderer.info.render.calls+
          "<br>Triangles "+kernel.renderer.info.render.triangles.toLocaleString("en-US")+
          "<br>位置 "+kernel.player.pos.x.toFixed(1)+", "+kernel.player.pos.y.toFixed(1)+", "+kernel.player.pos.z.toFixed(1);
    }
  }catch(err){
    var d=kernel.$("err");d.style.display="block";d.textContent="發生錯誤："+(err&&err.stack||err);
  }
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ main loop ============ */
clockT = 0;
lastNow = performance.now();
fpsAcc = 0;
fpsN = 0;
fpsShow = 0;

zoneName = "";

window.addEventListener("resize",resize);
resize();

kernel.refreshHUD();
kernel.applySky();

frame();

kernel.$("startBtn").textContent="進入鋼鐵之城";


/* verification hooks */
window.__game={scene:kernel.scene,keys:kernel.keys,jump:kernel.jump,colliders:kernel.colliders,player:kernel.player,npcs:kernel.npcs,monsters:kernel.monsters,dragon:kernel.dragon,renderer:kernel.renderer,
  tp:function(x,z,yaw,y){kernel.player.pos.set(x,y||0,z);kernel.player.vel.set(0,0,0);
    if(yaw!==undefined){kernel.player.yaw=yaw;kernel.camYaw=yaw;}updateCamera.init=false;},
  night:function(v){kernel.nightTarget=v?1:0;kernel.nightT=v?1:0;
    /* 夜間截圖同步：天空時鐘、HUD 時間、燈光觸發同一時刻，不被 sky RAF 覆寫 */
    if(kernel.SkyShared&&kernel.SkyShared.clock)kernel.SkyShared.clock.setHours(v?21.35:9.7);
    else if(kernel.SkySystem)kernel.SkySystem.setHour(v?21.35:9.7);
    kernel.applySky();
    kernel.$("btnNight").textContent=v?"迎接黎明":"夜幕降臨";},
  start:kernel.startGame,attack:kernel.startAttack,interact:kernel.doInteract,
  cam:function(yaw,pitch,dist){kernel.camYaw=yaw;if(pitch!==undefined)kernel.camPitch=pitch;
    if(dist)kernel.camDist=dist;updateCamera.init=false;},
  info:function(){return {calls:kernel.renderer.info.render.calls,
    tris:kernel.renderer.info.render.triangles,fps:fpsShow,
    pos:[kernel.player.pos.x,kernel.player.pos.y,kernel.player.pos.z],night:kernel.nightT,t:clockT}}};
}
