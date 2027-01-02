/**
 * 第 56 層 帕尼村與巨樹古道 — 戰鬥動作
 * 職責：移動輸入、空中衝刺、劍技判定與傷害
 * 來源：原單檔 index.html 第 5283–5478 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, DUMMY, GATE_X, P, SFX, SNAKE_N, SWINGS, TAU, TREE, V3, advanceDialogue, angleDiff, burst, clamp, creatures, damageCreature, damageNum, dialogue, doorTarget, dummyWob, groundH, joy, keys, lulu, npcs, perfTime, rig, rng, rr, shedDashGhost, snake, snakePoint, spawnDrop, spawnShards, startDialogue, subtitle, toast
 * 匯出（kernel 共享）：DASH_COST, DASH_SPEED, DASH_STEER, DASH_TIME, STAM_DELAY, STAM_REGEN_AIR, STAM_REGEN_GROUND, applyHit, currentPrompt, doInteract, hitstop, lullabyPlayed, moveInput, night, nightT, queueAttack, queueJump, silenceShown, startAirDash, startSwing, toggleNight, updatePrompts, updateStamina
 */

let kernel;
let gateHintShown, stamRowEl, stamEl, stamFillEl, stamAria, stamLow, dashWaitShown, loreEl;

/* 考據面板開啟：鎖移動/跳躍/攻擊；一般對話：只鎖跳躍/攻擊，移動保留（走遠自動關閉不變） */
function loreOpen(){return !!(loreEl&&loreEl.classList.contains("on"))}
function actionLocked(){return loreOpen()||!!kernel.dialogue||!!kernel.uiPanelOpen||!!kernel.bossCinematicActive}

/* camera-relative movement input, shared by walking and the air dash */
function moveInput(){
  if(loreOpen()||kernel.uiPanelOpen){kernel.clickMove=null;
    return {ix:0,iz:0,mag:0,wish:new kernel.V3()};}
  let ix=0,iz=0;
  if(kernel.keys.KeyW||kernel.keys.ArrowUp)iz+=1;
  if(kernel.keys.KeyS||kernel.keys.ArrowDown)iz-=1;
  if(kernel.keys.KeyA||kernel.keys.ArrowLeft)ix-=1;
  if(kernel.keys.KeyD||kernel.keys.ArrowRight)ix+=1;
  if(kernel.joy.on){ix+=kernel.joy.x;iz-=kernel.joy.y}
  /* 移動基準 = 實際相機→玩家方向（非 camTheta 理論值）：
     室內相機被牆/家具拉近或偏位時，W 永遠是畫面遠方、D 永遠是畫面右方，
     修「室內控制方向相反」。相機貼太近時退回 camTheta。 */
  let fwd=null;
  if(kernel.camera&&kernel.P.started){
    const dx=kernel.P.pos.x-kernel.camera.position.x;
    const dz=kernel.P.pos.z-kernel.camera.position.z;
    const d=Math.hypot(dx,dz);
    if(d>.45)fwd=new kernel.V3(dx/d,0,dz/d);
  }
  if(!fwd)fwd=new kernel.V3(-Math.sin(kernel.P.camTheta),0,-Math.cos(kernel.P.camTheta));
  const right=new kernel.V3(-fwd.z,0,fwd.x);
  const wish=new kernel.V3();
  let mag=kernel.clamp(Math.hypot(ix,iz),0,1);
  if(mag>.05){
    kernel.clickMove=null;               // 手動輸入取消點擊移動
    wish.addScaledVector(fwd,iz).addScaledVector(right,ix).normalize();
  }else if(kernel.clickMove&&kernel.P.started&&!kernel.dialogue){
    const cm=kernel.clickMove;
    /* 導航改道（nav-guide）：先走向繞行 waypoint，到點後續往最終目標 */
    if(cm.wp&&Math.hypot(cm.wp.x-kernel.P.pos.x,cm.wp.z-kernel.P.pos.z)<.85)cm.wp=null;
    const dest=cm.wp||cm;
    const dx=dest.x-kernel.P.pos.x,dz=dest.z-kernel.P.pos.z;
    const d=Math.hypot(dx,dz);
    const dFinal=Math.hypot(cm.x-kernel.P.pos.x,cm.z-kernel.P.pos.z);
    if((!cm.wp&&d<.55)||dFinal<.55)kernel.clickMove=null;
    else if(performance.now()-cm.t>25000){kernel.clickMove=null;
      if(kernel.toast)kernel.toast("點擊移動逾時 · 已停止（可重新點選目標）",2.2);}
    else{wish.set(dx/d,0,dz/d);mag=kernel.clamp((cm.wp?d:dFinal)/1.4,.4,1);}
  }
  return {ix:ix,iz:iz,mag:mag,wish:wish};
}

function queueJump(){
  if(!kernel.P.started||kernel.P.atk>=0||actionLocked())return;
  if(kernel.P.grounded){
    if(kernel.P.jumpPrep>0)return;
    kernel.P.jumpPrep=.13;                     // crouch first — anticipation
  }else kernel.startAirDash();
}

function startAirDash(){
  if(!kernel.P.started||kernel.P.atk>=0||kernel.P.grounded||kernel.P.dashT>0||actionLocked())return false;
  if(kernel.P.stamina<kernel.DASH_COST){
    stamRowEl.classList.remove("deny");void stamRowEl.offsetWidth;
    stamRowEl.classList.add("deny");
    if(kernel.P.stamWarnT<=0){kernel.P.stamWarnT=.9;kernel.SFX.dashDenied();kernel.toast("耐力不足 · 落地回復",1.4)}
    return false;
  }
  kernel.P.stamina-=kernel.DASH_COST;kernel.P.stamDelay=kernel.STAM_DELAY;
  const inp=kernel.moveInput();
  if(inp.mag>.05){
    const d=kernel.angleDiff(kernel.P.yaw,Math.atan2(inp.wish.x,inp.wish.z));
    if(Math.abs(d)<=2.35)kernel.P.yaw+=kernel.clamp(d,-kernel.DASH_STEER,kernel.DASH_STEER);
  }
  kernel.P.dashT=kernel.DASH_TIME;kernel.P.dashFxT=0;
  kernel.P.dashDir.x=Math.sin(kernel.P.yaw);kernel.P.dashDir.z=Math.cos(kernel.P.yaw);
  kernel.P.vel.x=kernel.P.dashDir.x*kernel.DASH_SPEED;kernel.P.vel.z=kernel.P.dashDir.z*kernel.DASH_SPEED;
  /* the little lift, capped: chained dashes must not compound the jump's
     launch speed into a 7m climb over the palisade */
  kernel.P.vy=kernel.clamp(kernel.P.vy,2.7,4.2);
  kernel.P.noise=Math.max(kernel.P.noise,15);
  kernel.SFX.airdash();
  kernel.burst(kernel.P.pos.clone().add(new kernel.V3(-kernel.P.dashDir.x*.4,.85,-kernel.P.dashDir.z*.4)),26,
    {cols:[0xbdf0fa,0x6fcbe8,0xeaffff],s0:1.2,s1:4.6,g:-1.5,life:.55,drag:2.4,
     vx:-kernel.P.dashDir.x*6.5,vz:-kernel.P.dashDir.z*6.5,vy:.4});
  kernel.shedDashGhost();
  return true;
}

function updateStamina(dt){
  kernel.P.stamWarnT=Math.max(0,kernel.P.stamWarnT-dt);
  if(kernel.P.grounded)kernel.P.stamDelay=0;          // feet down: recovery starts at once
  if(kernel.P.stamDelay>0)kernel.P.stamDelay-=dt;
  else if(kernel.P.stamina<kernel.P.maxStamina)
    kernel.P.stamina=Math.min(kernel.P.maxStamina,
      kernel.P.stamina+dt*(kernel.P.grounded?kernel.STAM_REGEN_GROUND:kernel.STAM_REGEN_AIR)*(kernel.armorStats?kernel.armorStats().stamRegenMul:1)); /* 防具重量拖慢回復 */
  stamFillEl.style.transform="scaleX("+kernel.clamp(kernel.P.stamina/kernel.P.maxStamina,0,1)+")";
  const rounded=Math.round(kernel.P.stamina);
  if(rounded!==stamAria){stamAria=rounded;stamEl.setAttribute("aria-valuenow",rounded)}
  const low=kernel.P.stamina<kernel.DASH_COST;
  if(low!==stamLow){stamLow=low;stamEl.classList.toggle("low",low)}
  /* touch buttons dim while a dash is running or unaffordable */
  const wait=!kernel.P.grounded&&(kernel.P.dashT>0||low);
  if(wait!==dashWaitShown){dashWaitShown=wait;
    kernel.$("bJmp").classList.toggle("dashWait",wait);
    kernel.$("bRun").classList.toggle("dashWait",wait)}
}

function queueAttack(n){
  if(!kernel.P.started||actionLocked())return;
  if(kernel.expState&&kernel.expState.carrying){kernel.toast("抱著箱子，騰不出手揮劍",1.6);return} /* 鎖定時不排入緩衝，解鎖後不補揮 */
  /* 技能分流 A：1/2/3 直接放對應段（揮劍中排入），第3段冷卻5秒；
     一般攻擊維持依序輪替，下一段是第3段但冷卻中則回第1段 */
  const sv=kernel.skillVfx;let seg;
  if(n===1||n===2||n===3)seg=n;
  else seg=(kernel.P.atk>=0?(kernel.P.atkIdx+1)%3:kernel.P.atkIdx%3)+1;
  if(sv&&seg===3&&!sv.gate.tryUse(3)){
    if(n===3){kernel.toast("垂直斬冷卻中，還需 "+Math.ceil(sv.cooldownMs()/1000)+" 秒",1.2);return}
    seg=1;
  }
  if(kernel.P.atk>=0){kernel.P.atkBuffered=true;kernel.P.atkQueueSeg=seg;return}
  kernel.startSwing(seg-1);
}

function startSwing(idx){
  kernel.P.atk=idx;kernel.P.atkIdx=idx;kernel.P.atkT=0;kernel.P.atkHit=false;kernel.P.atkBuffered=false;
  // soft lock: nearest living monster, dummy or serpent
  const targets=[new kernel.V3(kernel.DUMMY.x,1.4,kernel.DUMMY.z),kernel.snake.headPos]
    .concat(kernel.bossInArena&&kernel.bossState&&kernel.bossState.pos?[kernel.bossState.pos]:[])
    .concat(kernel.creatures.filter(c=>!c.tame&&c.deadT<=0).map(c=>c.pos));
  let best=null,bd=7.2;
  targets.forEach(t=>{const d=Math.hypot(t.x-kernel.P.pos.x,t.z-kernel.P.pos.z);if(d<bd){bd=d;best=t}});
  if(best)kernel.P.yaw=Math.atan2(best.x-kernel.P.pos.x,best.z-kernel.P.pos.z);
  kernel.rig.sword.userData.blade.material.emissiveIntensity=1.6;
  if(kernel.skillVfx)kernel.skillVfx.begin(idx+1,kernel.weaponTrailColor||0x53d8ec);
  const spd=kernel.weaponStats?kernel.weaponStats().speedMul:1;
  setTimeout(()=>{if(kernel.P.atk>=0)kernel.SFX.swoosh(idx)},kernel.SWINGS[idx].dur*300/spd); /* 三段揮劍音 */
}

function applyHit(){
  if(kernel.bossTryPlayerHit&&kernel.bossTryPlayerHit(kernel.SWINGS[kernel.P.atkIdx].heavy))return;
  const heavy=kernel.SWINGS[kernel.P.atkIdx].heavy;
  const seg=kernel.P.atkIdx+1,segCol=kernel.skillVfx?kernel.skillVfx.segColors[kernel.P.atkIdx]:0x9feaff;
  const ws=kernel.weaponStats?kernel.weaponStats():{rangeMul:1,dmgMul:1,backMul:1};
  const fwd=new kernel.V3(Math.sin(kernel.P.yaw),0,Math.cos(kernel.P.yaw));
  const reach=kernel.P.pos.clone().addScaledVector(fwd,1.7*ws.rangeMul);reach.y+=1.35;
  // wild ecology: nearest creature inside the sword arc
  let victim=null,vd=1e9;
  kernel.creatures.forEach(c=>{
    if(c.tame||c.deadT>0)return;
    const dx=c.pos.x-kernel.P.pos.x,dz=c.pos.z-kernel.P.pos.z,d=Math.hypot(dx,dz);
    const rel=Math.abs(((Math.atan2(dx,dz)-kernel.P.yaw+Math.PI*3)%kernel.TAU)-Math.PI);
    if(d<3.25*ws.rangeMul+c.sp.radius&&Math.abs(c.pos.y-kernel.P.pos.y)<2.6&&(rel<1.18||d<1.45)&&d<vd){
      victim=c;vd=d;
    }
  });
  if(victim){
    const hitP=victim.pos.clone();hitP.y+=victim.sp.height*.62*victim.scale;
    const back=(ws.backMul>1&&typeof victim.yaw==="number"&&
      Math.abs(kernel.angleDiff(victim.yaw,Math.atan2(kernel.P.pos.x-victim.pos.x,kernel.P.pos.z-victim.pos.z)))>2.2)?ws.backMul:1;
    kernel.damageCreature(victim,(heavy?36:21)*ws.dmgMul*back*(kernel.atkBuffMul?kernel.atkBuffMul():1)*kernel.rr(.88,1.14),heavy,hitP);
    return;
  }
  // training dummy
  if(Math.hypot(kernel.DUMMY.x-kernel.P.pos.x,kernel.DUMMY.z-kernel.P.pos.z)<3.1*ws.rangeMul){
    kernel.dummyWob=heavy?1.5:1;
    kernel.burst(new kernel.V3(kernel.DUMMY.x,kernel.groundH(kernel.DUMMY.x,kernel.DUMMY.z)+1.5,kernel.DUMMY.z),heavy?46:30,
      {cols:[segCol,0xb89a5e,0xffe9bb,0x8a764f],s0:2,s1:6.5,g:11,life:1.1});
    kernel.burst(reach,12,{cols:[segCol,0xffffff],s0:3,s1:8,g:2,life:.5});
    kernel.SFX.straw();
    if(!(kernel.skillVfx&&kernel.skillVfx.hit(reach.x,reach.y,reach.z,kernel.P.yaw,seg,{heavy})))
      {kernel.hitstop=heavy?.09:.055;kernel.P.shake=Math.max(kernel.P.shake,heavy?.35:.18)}
    kernel.damageNum(new kernel.V3(kernel.DUMMY.x,kernel.groundH(kernel.DUMMY.x,kernel.DUMMY.z)+2.2,kernel.DUMMY.z),
      String(Math.round(kernel.rr(820,1150)*(heavy?1.8:1)*ws.dmgMul*(kernel.atkBuffMul?kernel.atkBuffMul():1))),heavy);
    return;
  }
  // Geocrawler: head, weak point, or any armoured segment in reach
  if(kernel.snake.dead===0){
    let hitP=null,weak=false;
    /* 2026-12-27 修復第 7 項：Boss 受擊判定擴大——頭 5.2→6.4m、
       節段逐節檢查（原隔節）且距離 3.4→4.4m+節段半徑、高度容差放寬，
       近戰揮劍確實命中（蛇身碰撞體把玩家推在半徑外，判定須含半徑） */
    if(kernel.P.pos.distanceTo(kernel.snake.headPos)<6.4*Math.max(.8,ws.rangeMul)){
      hitP=kernel.snake.headPos.clone();weak=kernel.snake.sleepT>.6;
    }else{
      for(let i=4;i<kernel.SNAKE_N;i++){const t=i/(kernel.SNAKE_N-1)*.965;
        const p=kernel.snakePoint(t,kernel.perfTime,new kernel.V3());
        const rr2=4.4*ws.rangeMul+(kernel.snakeRadius?kernel.snakeRadius(t)*.8:0);
        if(Math.hypot(p.x-kernel.P.pos.x,p.z-kernel.P.pos.z)<rr2&&Math.abs(p.y-(kernel.P.pos.y+1.3))<3.4){hitP=p;break}}
    }
    if(hitP){
      const crit=weak;
      const dmg=(heavy?7.5:3.6)*ws.dmgMul*(kernel.atkBuffMul?kernel.atkBuffMul():1)*(crit?3.4:1)*kernel.rr(.88,1.14);
      kernel.snake.hp=Math.max(0,kernel.snake.hp-dmg);kernel.snake.hitT=1;kernel.snake.alert=1;kernel.snake.seenT=0;
      kernel.burst(hitP,crit?90:52,{cols:crit?[0x7df2ff,0xffffff,0xffd75e]:[segCol,0xff8a34,0xfff3d8,0x9fb4c4],
        s0:3,s1:crit?13:9.5,g:8,life:.9});
      kernel.SFX.clang(heavy||crit);
      if(!(kernel.skillVfx&&kernel.skillVfx.hit(hitP.x,hitP.y,hitP.z,kernel.P.yaw,seg,{heavy,crit})))
        {kernel.hitstop=crit?.14:heavy?.1:.065;kernel.P.shake=Math.max(kernel.P.shake,crit?.6:.34)}
      kernel.damageNum(hitP.clone().add(new kernel.V3(0,1.2,0)),
        String(Math.round(dmg*286)),crit);
      kernel.$("boss").classList.add("on");
      kernel.$("bosshpFill").style.transform="scaleX("+(kernel.snake.hp/kernel.snake.max)+")";
      if(crit&&kernel.snake.sleepT>.6&&kernel.snake.hp>0){
        kernel.snake.sleepT=.25;kernel.snake.roarT=1;kernel.SFX.roar();
        kernel.subtitle("","鐵甲大蛇在夢中驚醒——但搖籃曲還在風裡。",3.2);
      }else if(kernel.snake.awake>.6&&kernel.rng()>.55){kernel.snake.roarT=Math.max(kernel.snake.roarT,.8);kernel.SFX.roar()}
      if(kernel.snake.hp<=0){
        kernel.snake.dead=16;
        for(let i=0;i<kernel.SNAKE_N;i+=2){
          const p=kernel.snakePoint(i/(kernel.SNAKE_N-1)*.965,kernel.perfTime,new kernel.V3());
          kernel.burst(p,26,{cols:[0x7df2ff,0xbdf4ff,0xffffff,0x3fa8d8],s0:1,s1:6,g:-2.5,life:2.2,drag:.7});
        }
        if(typeof kernel.spawnShards==="function"){
          kernel.spawnShards(kernel.snake.headPos,70,[0x7df2ff,0xbdf4ff,0xaab6c2,0xffffff],1.5);
          kernel.spawnDrop(new kernel.V3(kernel.snake.headPos.x,0,kernel.snake.headPos.z),"Geocrawler 鐵甲核");
        }
        kernel.SFX.shatter();kernel.P.shake=.7;kernel.hitstop=.16;
        kernel.$("boss").classList.remove("on");
        kernel.toast("GEOCRAWLER 討伐完成 · 帕尼村無人犧牲",5);
        kernel.subtitle("守門人","門還站著。村子也還在。……謝謝你，劍士。",4.6);
      }
      return;
    }
  }
  // whiff: a breath of displaced dust
  kernel.burst(reach,5,{cols:[0x9fd8e8],s0:1,s1:3,g:0,life:.4});
}

function toggleNight(){
  kernel.nightT=kernel.nightT>.5?0:1;
  kernel.$("nightLab").textContent=kernel.nightT?"天亮":"入夜";
  kernel.SFX.ui();
  if(kernel.nightT)kernel.toast("入夜 — 井邊有人在唱歌",3.4);
}

function doInteract(){
  if(kernel.telescopeActive){kernel.stopTelescope();return}
  if(kernel.bossCinematicActive)return;
  if(!kernel.P.started)return;
  if(typeof kernel.dialogue!=="undefined"&&kernel.dialogue){kernel.advanceDialogue();return}
  const p=kernel.currentPrompt;
  if(p){
    /* 防卡死：提示已過期（玩家已離開範圍）不執行；fn 例外不鎖死互動 */
    if(p.target&&!p.quiet&&
       Math.hypot(kernel.P.pos.x-p.target.x,kernel.P.pos.z-p.target.z)>5.2&&
       !kernel.furniturePose){kernel.currentPrompt=null;return;}
    try{p.fn()}catch(err){console.warn("[interact]",err);
      kernel.currentPrompt=null;
      if(kernel.toast)kernel.toast("互動暫時無法使用，已重置",2);}
    return;
  }
  /* 抱箱時無提示按 E = 放下箱子（原只能送達點放下，卡住無法脫身） */
  if(kernel.expState&&kernel.expState.carrying&&kernel.dropCrate)kernel.dropCrate();
}

function updatePrompts(){
  /* 面板狀態看門狗：uiPanelOpen 殘留但實際無面板開啟 → 自動解除鎖移動 */
  if(kernel.uiPanelOpen&&!kernel.sharedMenuOpen&&
     !(kernel.expUI&&kernel.expUI.panelOpen&&kernel.expUI.panelOpen())&&
     !(kernel.tradeUI&&((kernel.tradeUI.panelOpen&&kernel.tradeUI.panelOpen())||
       (kernel.tradeUI.choiceOpen&&kernel.tradeUI.choiceOpen())))&&
     !(kernel.extUI&&kernel.extUI.panelOpen&&kernel.extUI.panelOpen()))
    kernel.uiPanelOpen=false;
  const dist=(x,z)=>Math.hypot(kernel.P.pos.x-x,kernel.P.pos.z-z);
  // 互動高度門檻與 expansionPrompt 一致 |Δy|<1.8（閣樓/井底不觸發地面點）
  const dyMax=kernel.INTERACT_DY||1.8;
  const nearGround=Math.abs(kernel.P.pos.y-kernel.groundH(kernel.P.pos.x,kernel.P.pos.z))<dyMax;
  const lookout=window.__treeLookout;
  if(kernel.P.supportKind==="lookout"&&!kernel.P.lookoutSeen){
    kernel.P.lookoutSeen=true;
    kernel.toast("巨樹瞭望台 · 帕尼村、聖龍要塞與迷宮塔同在鉛灰天幕下",4.6);
    kernel.subtitle("","從這裡看，木門很小；可整層人的選擇，都卡在那扇門上。",4.4);
  }
  let p=null;
  if(typeof kernel.dialogue!=="undefined"&&kernel.dialogue){
    p={txt:"繼續對話",target:kernel.dialogue.npc.pos.clone().add(new kernel.V3(0,1.5,0)),
      fn:kernel.advanceDialogue,quiet:true};
  }
  const expP=typeof kernel.expansionPrompt==="function"?kernel.expansionPrompt():null;
  if(!p&&expP&&expP.dist<2.15)p=expP;
  if(!p){
    let nearest=null,nd=3.85;
    kernel.npcs.forEach(n=>{
      const d=Math.hypot(kernel.P.pos.x-n.pos.x,kernel.P.pos.z-n.pos.z);
      if(d<nd&&Math.abs(kernel.P.pos.y-n.pos.y)<dyMax){nearest=n;nd=d}
    });
    if(nearest){
      const n=nearest;
      p={txt:n===kernel.lulu&&kernel.night>.55?"靜靜聽露露唱搖籃曲":"和"+n.name+"說話",
        target:n.pos.clone().add(new kernel.V3(0,n===kernel.lulu?1.05:1.55,0)),
        fn(){kernel.startDialogue(n)}};
    }
  }
  if(!p&&expP)p=expP;
  if(!p&&kernel.P.supportKind==="lookout"){
    p={txt:"用望遠鏡看整層",target:new kernel.V3(kernel.TREE.x,30,kernel.TREE.z-20),fn(){
      const lo=window.__treeLookout;
      const sg=kernel.lookoutSpyglass;
      if(sg&&kernel.startTelescope)kernel.startTelescope(sg.x,sg.y,sg.z,sg.yaw,"巨樹瞭望台望遠鏡");
      kernel.subtitle("瞭望台","南邊是帕尼村與木門，東邊聖龍聯合要塞，北邊古道盡頭就是迷宮塔。",4.8);
    }};
  }
  if(!p&&dist(kernel.GATE_X+1.5,1.2)<6.2&&nearGround){
    p={txt:kernel.doorTarget>.5?"閂上木門":"推開木門",target:new kernel.V3(kernel.GATE_X,3.4,0),fn(){
      kernel.doorTarget=kernel.doorTarget>.5?0:1;kernel.SFX.creak();
      if(!gateHintShown){gateHintShown=true;
        setTimeout(()=>kernel.subtitle("","不可破壞的木門。村莊與峽谷之間，只差這一扇。",3.6),700)}
    }};
  }
  if(!p&&dist(5.2,11.2)<4.6&&nearGround){
    p={txt:"看攻略組會議地圖",target:new kernel.V3(5.2,1.2,11.2),fn(){
      kernel.subtitle("攻略組會議","兩條路釘在地圖上：引 Geocrawler 入村速攻，或先取得村民信任、學會搖籃曲。",5);
      kernel.SFX.ui();
    }};
  }
  if(!p&&dist(-2,10.5)<3.4&&nearGround){
    p={txt:"讀帕尼村公告與樓層誌",target:new kernel.V3(-2,1.8,10.5),fn(){
      kernel.P.atkBuffered=false;kernel.P.jumpPrep=0;
      kernel.$("lore").classList.add("on");kernel.SFX.ui();
    }};
  }
  if(!p&&dist(47,10.5)<6.5&&nearGround){
    p={txt:"看雲帆商隊護衛委託",target:new kernel.V3(47,2.2,10.5),fn(){
      kernel.subtitle("雲帆驛站","五十五層上來的貨要去五十七層。委託只寫一句：人和貨，一起回來。",4.8);
      kernel.SFX.ui();
    }};
  }
  if(!p&&dist(-30,-123.5)<6.5&&nearGround){
    p={txt:"解封封印門 · 挑戰守門巨像",target:new kernel.V3(-30,15,-130),fn(){
      if(kernel.enterBossArena)kernel.enterBossArena();
      else kernel.subtitle("迷宮塔","守門巨像的石眼還閉著。",5);
    }};
  }
  if(!p&&lookout&&dist(lookout.entry.x,lookout.entry.z)<6.5&&Math.abs(kernel.P.pos.y-lookout.entry.y)<dyMax){
    p={txt:"仰望巨樹螺旋棧道",target:new kernel.V3(kernel.TREE.x,28,kernel.TREE.z),fn(){
      kernel.subtitle("巨樹古道","階梯與欄杆都是真的。沿著樹幹走，就能到瞭望台；古道再往北通迷宮塔。",4.6);
    }};
  }
  if(!p&&dist(80.5,-16)<6&&nearGround){
    p={txt:"看聖龍聯合要塞吊閘",target:new kernel.V3(84,16,-16),fn(){
      kernel.subtitle("聖龍聯合要塞","故意把總部搬到血盟騎士團高一層。吊閘落著，攻略會議有結論前不開。",4.8);
    }};
  }
  kernel.currentPrompt=p;
  const el=kernel.$("prompt");
  if(p&&!p.quiet){el.style.display="flex";kernel.$("promptTxt").textContent=p.txt;
    kernel.$("promptKey").textContent=document.body.classList.contains("touch")?"互動":"E";}
  else el.style.display="none";
  return p?p.target:null;
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.moveInput = moveInput;
  kernel.queueJump = queueJump;
  kernel.startAirDash = startAirDash;
  kernel.updateStamina = updateStamina;
  kernel.queueAttack = queueAttack;
  kernel.startSwing = startSwing;
  kernel.applyHit = applyHit;
  kernel.toggleNight = toggleNight;
  kernel.doInteract = doInteract;
  kernel.updatePrompts = updatePrompts;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ══════════ actions ══════════ */
kernel.hitstop = 0;
kernel.night = 0;
kernel.nightT = 0;
kernel.lullabyPlayed = false;
gateHintShown = false;
kernel.silenceShown = false;

/* Air dash, repeatable for as long as the player stays airborne: every
   fresh press (Space or Shift, touch 跳躍 or 衝刺) dashes again, but only
   once the previous dash has fully finished — a press that lands mid-dash
   is discarded outright, never buffered or stacked, so mashing cannot
   chain faster than the 0.27s action itself. Each dash spends one notch
   of stamina (20 of 100, five from full); too little stamina and the
   press is refused with a flash on the bar. Landing refills quickly,
   time alone refills slowly after a short delay, so a long fall can earn
   one more dash but chained dashes never pay for themselves.
   Direction is the facing, trimmed by held movement input: up to 60° at
   the trigger, then a gentle steer through the dash; backward input is
   ignored rather than reversing it. The dash checks the fall, lifts a
   little, hangs under reduced gravity, then hands the momentum back to
   normal air control. Collision is untouched — the same substepped
   capsule runs, so walls and rocks still stop it (a head-on hit ends the
   dash early, which also frees the next press). Ground sprint is free;
   stamina gates the air dash only. */
kernel.DASH_SPEED = 17.5;
kernel.DASH_TIME = .27;
kernel.DASH_COST = 20;
kernel.DASH_STEER = 1.05;

kernel.STAM_REGEN_GROUND = 38;
kernel.STAM_REGEN_AIR = 7;
kernel.STAM_DELAY = kernel.DASH_TIME+.55;

loreEl = kernel.$("lore");
stamRowEl = kernel.$("stamRow");
stamEl = kernel.$("stam");
stamFillEl = kernel.$("stamFill");

stamAria = -1;
stamLow = null;
dashWaitShown = null;

kernel.currentPrompt = null;
}
