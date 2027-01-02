// MIT · ai_assisted: true · human_reviewed: true
import {prepareSwordsman} from './swordsman.js';
import {prepareZhou} from './zhou.js';
import {selectRain} from './rain.js';
import {starlight} from './starlight.js';
import {streetLightStudy} from './light-study.js';
import {firstStep} from './tribute.js';
import {homecoming} from './homecoming.js';
import {seasons} from './seasons.js';
import {walkFloor} from './terrain.js';
import {createPortrait} from './photo.js';
import {createAlbum} from './album.js';
import {onBluff,BLUFF} from './lake-landmarks.js';
import {createLife} from './life.js';
import {windowLift,atPier,toWindow} from './moonlight.js';
import {fishingPier} from './pier.js';
import {forecast} from './weather.js';
import {streetCamera,streetPivot} from './street-camera.js';
import {southView} from './south-camera.js';
import {createBossCue} from './boss-cue.js';
import {wayfinder} from './signpost.js';
// Vertical slice, F054
import * as T from 'three';
import {createSeeThrough} from '../../shared/camera/see-through.js';
import {createFollowCamera} from '../../shared/camera/follow-camera.js';
import {createInteractTargets} from '../../shared/interact/target.js';
import {createSwordTrail} from '../../shared/sword-trail/sword-trail.js';
import {createFeel} from '../../shared/feel/feel.js';
import {deriveStats,moveSpeed,spend,staminaTick} from '../../shared/stats/stats-core.js';
import {sunState} from '../../shared/sky/sky-core.js';
import {createAincradCinemaPipeline} from '../floor-001/aincrad-lighting.js';
import {visitHall} from './passage.js';
import {createPromenade,florist} from './promenade.js';
import {createOutside} from './outside.js';
import {routeMap} from './atlas.js';
import {createLakeshore} from './lakeshore.js';
import {createVenue} from './venues.js';
import {createSouthReply} from './south-window.js';
import {createInterior} from './mill.js';
import {createActor} from './actors.js';
import {machineRoom} from './machinery.js';
import {createBattle} from './combat.js';
import {journey} from './journey.js';
import {story} from './story.js';
import {createArchReview} from './arch-review.js';
import {soundtrack} from './sound.js';
import {controls} from './controls.js';
import {createHud,$,L} from './hud.js';
import {oneLife} from './one-life.js';

async function start(){
  const params=new URLSearchParams(location.search);
  // Experiment, only ?onelife=1. The gate resolves after the player confirms,
  // before any save connection. From here on the shared save is never opened.
  const trial=params.get('onelife')==='1'?await oneLife():null;
  selectRain(params.get('rain'));
  await Promise.all([prepareSwordsman(params.get('hero')),
    prepareZhou(params.get('zhou')||'knight').catch(() => console.warn('054: using fallback shield bearer'))]);
  const [journal,audio,rules]=await Promise.all([journey(!!trial),soundtrack(),
    fetch('../../shared/stats/stats-rules.json').then(r=>{
      if(!r.ok)throw new Error('stats-rules.json HTTP '+r.status);
      return r.json();
    })]);
  const canvas=$('#world'),scene=new T.Scene();
  const renderer=new T.WebGLRenderer({canvas,antialias:params.get('quality')!=='low',powerPreference:'high-performance'});
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.info.autoReset=false;
  const camera=new T.PerspectiveCamera(51,1,.075,175);
  const arm=createFollowCamera({height:2.13,distance:5.5,follow:17,wallGap:.22});
  const hemi=new T.HemisphereLight(0xd3eeff,0xbc8262,1.55);
  const sun=new T.DirectionalLight(0xffefd9,2.4);
  scene.add(sun,sun.target,hemi);sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-19,right:19,top:22,bottom:-22,far:78});
  sun.shadow.mapSize.set(1536,1536);sun.shadow.normalBias=.033;sun.shadow.bias=-.00012;
  const warm=[-12,12].map(x=>{
    const l=new T.PointLight(0xff9654,84,24);l.position.set(x,7,0);scene.add(l);return l;
  });
  let redraw=true;
  let pipeline=null,quality=params.get('quality')==='low'?0:1;
  function resize(){
    redraw=true;
    renderer.setPixelRatio(quality===0?.72:Math.min(devicePixelRatio,innerWidth<800?1.25:1.55));
    renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();
    pipeline?.dispose();pipeline=quality===2?createAincradCinemaPipeline(renderer,camera):null;
    renderer.shadowMap.enabled=quality>0;renderer.shadowMap.autoUpdate=quality>0;renderer.shadowMap.needsUpdate=true;
  }
  resize();addEventListener('resize',resize);
  let mood='';
  function lights(){
    const outside=g.zone==='outside'||g.zone==='lake',phase=journal.world.phase||(journal.complete?'evening':'morning');
    const c=g.climate;
    const look=study.select(g,photo.busy||life.busy||album.busy||ui.open);
    const stamp=look+g.zone+!!g.site.site.preview+phase+c.weather+c.season+Math.floor(c.ms/60000);
    if(mood!==stamp){
      mood=stamp;
      const dir=sunState(c.ms).dir,night=outside&&dir[1]<0;
      const dusk=outside&&dir[1]<.22,dim=c.weather!=='clear';
      scene.background=new T.Color(!outside?0x334b60:dusk?0xffb178:0x79c7ed);
      scene.fog=new T.Fog(!outside?0x48708c:dusk?0xffcb9b:0xb7dcf1,22,outside?110:83);
      sun.color.set(dusk?0xffb065:0xffefd9);sun.intensity=g.site.host?.65:dusk?2.05:outside?2.32:2.12;
      hemi.intensity=g.site.host?.83:dusk?1.18:outside?1.23:1.29;
      sun.castShadow=!g.site.host;
      if(outside){
        const clouds=c.weather==='rain'?.52:dim?.74:1;
        sun.intensity*=night?.46:clouds;
        if(night)sun.color.set(0x99baff);
        if(night||dim){
          scene.fog.color.set(night?0x37496c:0x98b4c5);scene.fog.far=night?80:90;
          hemi.color.set(night?0xa4c1ff:0xc9e3ff);
        }else hemi.color.set(0xd3eeff);
        const uniforms=g.site.group.getObjectByName('天光・薄暮')?.material.uniforms;
        if(uniforms){uniforms.clouds.value=clouds;uniforms.night.value=night?1:0}
      }else hemi.color.set(0xd3eeff);
      sun.target.position.z=0;
      sun.position.set(outside?dir[0]*25:10,outside?Math.max(16,dir[1]*32):19,outside?dir[2]*20:8);
      if(g.zone==='lake')g.site.site.illuminate(c,sun,hemi,scene.fog);
      else if(look!=='A')study.light();
      glow.light(g,c,sun,hemi,scene.fog,study.state,!!pipeline&&!dusk);
      warm.forEach(l=>l.visible=g.zone==='boss');
      pipeline?.setMood(dusk?'dusk':'afternoon');renderer.shadowMap.needsUpdate=true;
    }
    const z=Math.round((g.p.z-5)/3)*3;
    if(z!==sun.target.position.z){
      sun.position.z+=z-sun.target.position.z;sun.target.position.z=z;
      renderer.shadowMap.needsUpdate=true;
    }
  }
  let sign;
  const sites={};
  const sight=createSeeThrough({tubeBase:.65,tubeGrow:.5});
  for(const zone of ['outside','tower','boss','shop','inn','lake']){
    const group=new T.Group();scene.add(group);
    const indoor=zone==='shop'||zone==='inn';
    const site=zone==='lake'?createLakeshore(group):indoor?createVenue(group,zone):zone==='outside'?createOutside(group,journal):createInterior(group,zone);
    const machines=indoor||zone==='lake'?{frames:[],walls:[],update:()=>[]}:machineRoom(group,zone);
    group.traverse(o=>{
      if(o.isInstancedMesh||['054-outside-stone','054-outside-glow','054-outside-iron','054-outside-paint','054-outside-linen','054-drying-sheet','054-outside-leaf','054-outside-wood','054-outside-canopy','054-outside-banner'].includes(o.name))sight.patch(o.material);
    });
    if(zone==="outside")sign=wayfinder(group);
    const solids=site.colliders||[];
    const boxes=[...solids,...machines.walls].filter(b=>b.h>1.9).map(({x,z,w,d,h})=>({
      min:[x-w/2,0,z-d/2],max:[x+w/2,h,z+d/2]}));
    const host=indoor?(zone==='shop'?createActor('shuo'):createActor('hemo',{palette:['#a7483f','#68273e','#f2cd74','#47333a']})):null;
    if(host){group.add(host.root);host.root.position.set(.84,0,-2.8)}
    sites[zone]={group,site,machines,solids,boxes,host,
      ecology:['lake','outside'].includes(zone)?seasons(group,zone==='lake'):null};
  }
  const glow=starlight(sites);
  const study=streetLightStudy({renderer,scene,camera,canvas,group:sites.outside.group,sun,hemi,params});
  const tribute=firstStep(sites.boss.group);
  const promenade=createPromenade(sites.outside.group,sight,journal.has);
  const hero=createActor('hero'),npcs={};
  scene.add(hero.root);
  for(const [name,x,z] of [['shuo',florist.x,florist.z],['hemo',3,-5],['baicen',-3,-15],['partner',2,-18],['zhou',3.45,-16.8]]){
    const n=npcs[name]=createActor(name);sites.outside.group.add(n.root);
    n.root.position.set(x,0,z);n.root.rotation.y=-Math.sign(x)*.45;
  }
  const reunion=homecoming(sites.outside.group,npcs,journal,audio);
  let streetTime=journal.world.welcomeSeen||journal.briefed?18:0;
  const stats=deriveStats({level:73},rules),p=hero.root.position;
  const g={hero,p,npcs,stats,raidSize:journal.world.raidSize??2,explored:new Set(),energy:{sp:stats.sp_max,delay:0,exhausted:false,exhausted_t:0},
    yaw:0,pitch:.155,hp:stats.hp_max,hit:0,cool:0,trial,stance:trial&&{shaky:false,blocks:0,timed:0,broke:0}};
  const trail=createSwordTrail({THREE:T,scene,camera});
  const feel=createFeel({reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches});
  let pan=0, greeting=0, speechOffset=0;
  let listener=null;
  // A greeting never displaces a quest action. Choose a listener once,
  // then stop the exchange when movement or a modal takes priority.
  function wave(){
    if(!safe()||attack||guard||dodge||greeting>0)return;
    const locals=g.site.host?[g.site.host]:g.zone==='outside'?Object.values(npcs):[];
    listener=locals.filter(a=>a.root.visible&&a.root.position.distanceTo(p)<4.6)
      .sort((a,b)=>a.root.position.distanceToSquared(p)-b.root.position.distanceToSquared(p))[0];
    if(listener){
      const at=listener.root.position;
      hero.root.rotation.y=Math.atan2(at.x-p.x,at.z-p.z);
    }
    greeting=2.25;
  }
  let visiting=false,disposed=false,busy=false,input,t=0,lock=false,attack=0,heavy=false,dodge=0,guard=false,step=0,direction=0,speed=0;
  const ui=createHud(journal,audio,()=>input?.reset(),()=>{
    // A dialog opened by the next key can pause the frame before it repaints the HUD.
    if(!visiting&&!disposed&&g.site)refreshHud(0);
  });
  const album=createAlbum(journal.practice);
  function meters(data){
    if(params.has('diagnostics'))canvas.dataset.photo=JSON.stringify({...data,error:renderer.getContext().getError()});
  }
  const photo=createPortrait({camera,scene,hero,renderer,onMetrics:meters,
    onKeep:album.keep,english:()=>document.documentElement.lang==='en'});
  const cameraButton=document.createElement('button');
  cameraButton.id='portrait';cameraButton.hidden=true;
  cameraButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 6h5l2-3h6l2 3h5v14H2Z"/><circle cx="12" cy="13" r="4.5"/><path d="M18 9h2"/></svg>';
  $('#sound').before(cameraButton);
  const climate=()=>forecast(Date.now(),globalThis.services);
  const life=createLife({
    practice:journal.practice,
    onCrown:crown=>{if(!disposed)hero.equip({crown})},
    onMeal(){
      if(disposed)return;
      g.hp=stats.hp_max;
      Object.assign(g.energy,{sp:stats.sp_max,delay:0,exhausted:false,exhausted_t:0});
      audio.play('gain');
    }
  });
  const fish=fishingPier(journal.practice,climate,params.has('diagnostics')?54:undefined,life.bag);
  g.cast=()=>{
    if(visiting||busy||g.fishing||g.zone!=='lake')return;
    input.reset();pick.clear();g.vista=0;g.fishing=true;
    fish(()=>{g.fishing=false;input.reset();arm.reset();canvas.focus()});
  };
  // Foreground writes pause the world. A key release must still reach the bridge.
  const blocked=kind=>trial?.sealed||photo.busy||album.busy||life.busy||g.fishing||visiting||(busy&&kind!=='direction')||ui.open||document.hidden||input?.inactive;
  const pick=createInteractTargets({blocked,margin:.22});
  const south=createSouthReply(audio,L,sites.inn.site.bowl);
  g.south=south.start;
  const main=story(g,journal,ui,audio,save,visit,attend);
  g.archReview=createArchReview(params,ui,canvas,blocked);   // experiment, only ?archreview=1
  async function attend(onReturn,replay=false,encore=null){
    if(visiting||busy||!safe()||disposed)return;
    visiting=true;
    cancelAnimationFrame(raf);
    input.reset();input.dispose();pick.clear();audio.pause(true);
    const options={lang:document.documentElement.lang,muted:audio.muted,low:quality===0,replay,encore,onKeep:album.keep,crown:life.crown,cuffs:journal.equipped};
    let result;
    try{
      result=await visitHall(options);
    }catch(error){
      console.warn('F054 · hall',error);
    }
    if(disposed)return;
    visiting=false;
    ui.restore(result?.lang??options.lang,result?.muted??options.muted);
    input=controls(canvas,audio,action,blocked,suspendCombat);
    audio.pause(document.hidden||!document.hasFocus());
    last=performance.now();raf=requestAnimationFrame(frame);
    if(!result){
      ui.say(L('舞廳載入失敗','Ballroom unavailable'),L('邀請函還在。可重試，或留在北門。','Your invitation is safe. Retry or stay at the gate.'),
        [[L('重試','Retry'),()=>attend(onReturn,replay,encore)],[L('留在北門','Stay here')]]);
    }else if(!replay && result.partner){
      save('dance',{firstDance:result.partner},onReturn);
    }else if(!replay)ui.note(L('邀請函留在手上。找小雨或舟再入場。','Keep the invitation. Speak to Rain or Zhou to re-enter.'),4);
  }
  const battle=g.battle=createBattle(g,sites,journal,{hurt,mark,note:ui.note,play:audio.play,win,
    wipe(){
      if(ui.open||g.hp===0)return;
      g.hp=0;
      if(trial)return trial.propose('defeat',{move:'wipe'});
      ui.say(L('隊形潰散','Party down'),L('接手者已撤退。回到入口重整隊伍。','No relief available. Regroup at the entrance.'),
        [[L('重新出擊','Regroup'),()=>arrive('boss','entry')]],'RETRY',true);
    },number:ui.number,
    soften(root){
      // The pauldrons can sit between the camera and a flanking player.
      const materials=new Set();
      root.traverse(o=>{if(o.isMesh&&!o.material.transparent&&!o.userData.weapon)materials.add(o.material)});
      materials.forEach(m=>sight.patch(m));
    }
  });
  const clamp=T.MathUtils.clamp;
  const field=()=>g.zone==='outside'&&p.z<-21;
  const safe=()=>g.zone==='lake'||!!g.site.host||g.zone==='outside'&&p.z>=-21;
  // Keep the side activity separate from the F target, even when a
  // tailor and the handcart share the same stretch of pavement.
  const pastime=$('#pastime'), activityName=$('#pastime span');
  const activities={
    garden:['採花','Pick'],shop:['編花冠','Weave'],market:['桂花攤','Trade'],
    inn:['下廚','Cook'],guide:['散步','Stroll']
  };
  function nearby(){
    if(g.site.host)return g.zone;
    if(g.zone==='lake'){
      if(Math.min(Math.abs(p.x-4.22),Math.abs(p.x+5.36))<3.3&&
        [4.9,-3.5,-7.74].some(z=>Math.abs(z-p.z)<3.2))return 'garden';
    }else if(g.zone==='outside'){
      if(Math.hypot(p.x+5.08,p.z-6.22)<3.6)return 'garden';
      if(Math.hypot(p.x-3,p.z+5)<3.85)return 'market';
    }
    return 'guide';
  }
  function openActivity(place=nearby()){
    if(trial||blocked()||!safe()||reunion.active||g.vista)return;
    if(place==='guide'){
      ui.say(L('沿花香散步','A walk in bloom'),L(
        '靠近以下地點按 B，或點右上角花朵。\n\n花冠鋪前的花車、湖邊花圃　／　採花\n花冠鋪內　／　編花冠、試戴\n主街東側桂花攤　／　買鮮魚、換花票\n餘溫旅店內　／　熬花羹、煮魚湯\n\n站定按 G 向附近的人揮手。花籃和魚簍存於此瀏覽器。',
        'Press B near each stop or click the flower.\n\nCart by the florist or lake planters · Pick blooms\nInside the florist · Weave or wear a crown\nFlower stall on the east · Trade or buy fish\nAfterglow Inn · Cook nectar or chowder\n\nStand still and press G to wave. Basket and fish are local to this browser.'
      ),[],'LAUREL   /   054');return;
    }
    input.reset();pick.clear();audio.play('ui');
    life.open(place,()=>{input.reset();canvas.focus({preventScroll:true})});
  }
  g.pastime=openActivity;
  pastime.onclick=()=>{canvas.focus();openActivity()};
  // The camera cuts to a level patch in the current scene. Never
  // teleport the actual party or freeze a battle outside a safe zone.
  function canPose(){
    return !trial&&!g.vista&&!g.fishing&&!reunion.active&&(g.zone==='lake'||g.zone==='inn'||
      (g.zone==='outside'&&(safe()||onBluff(p))));
  }
  function openAlbum(){
    if(blocked()||g.zone!=='inn')return;
    input.reset();pick.clear();album.show(L,()=>{input.reset();canvas.focus({preventScroll:true})});
  }
  g.album=openAlbum;
  function portrait(){
    if(blocked())return;
    if(!canPose())return ui.note(L('到月桂城主街、星降湖或白尾崖木台合照。','Visit the main street, lake or bluff deck to take a photo.'));
    if(g.zone==='inn')return openAlbum();
    input.reset();pick.clear();greeting=0;
    const shore=g.zone==='lake', cliff=!shore&&onBluff(p);
    const at=shore?{x:6.18,z:1,heading:-Math.PI/2,title:L('星降湖','Starfall Lake')}:
      cliff?{x:BLUFF.x,y:.032,z:BLUFF.z,heading:-Math.PI/2,title:L('白尾崖','Whitetail Bluff')}:
      {x:0,z:9.8,title:L('月桂城','Laurel City')};
    if(cliff)g.site.site.overlook(camera,t,3.5,journal.world.firstDance);
    // On the street's portrait apron respect the player's chosen spot.
    // The pier and overlook keep their fixed scenic marks.
    if(!shore&&!cliff&&Math.abs(p.x)<=3.4&&Math.abs(p.z-at.z)<1.25)at.x=p.x;
    photo.open({...at,venue:shore?'lake':cliff?'bluff':'street',
      free:(x,z)=>clearOf(g.site.solids,x,z),
      crown:life.crown,cuffs:journal.equipped,victory:journal.complete,
      hide:[...Object.values(npcs).map(n=>n.root),reunion.recruit.root,sites.outside.group.getObjectByName('f054-coat-17')]});
  }
  cameraButton.onclick=()=>{canvas.focus();portrait()};
  const hudAction=()=>pick.dispatch({id:'world.interact',target:pick.getInteractTarget()});
  function arrange(){
    hero.equip({cuffs:journal.equipped});
    for(const key of ['hemo','baicen'])npcs[key].equip({shawl:journal.has('split')});
    if(journal.has('split')){
      npcs.hemo.root.position.set(-3,0,1.8);
      npcs.baicen.root.position.set(-3,0,.5);
      npcs.hemo.root.rotation.y=2.8;npcs.baicen.root.rotation.y=.34;
    }
    if(journal.complete)reunion.stage(t,0);
  }
  function arrive(zone,checkpoint){
    south.cancel();
    greeting=0;listener=null;g.vista=0;g.site=sites[zone];g.zone=zone;
    for(const site of Object.values(sites))site.group.visible=site===g.site;
    const [x,z]=zone==='outside'?({pier:[6,-7],shop:[-4.55,4],inn:[4.35,7],north:[0,-16.7],rail:[0,-44],gate:[0,-59],home:[0,7]}[checkpoint]||[0,10]):
      zone==='lake'?[0,checkpoint==='north'?-20.4:17.5]:g.site.host?[0,3.5]:zone==='tower'?[0,checkpoint==='door'?-31:9]:[0,11];
    p.set(x,g.site.site.height?.(x,z)??0,z);g.yaw=zone==='lake'&&checkpoint==='north'?Math.PI:0;g.pitch=g.site.host?.21:zone==='boss'?.24:zone==='tower'?.26:.155;
    hero.root.rotation.y=g.yaw+Math.PI;
    arm.setOptions({boxes:g.site.boxes,height:g.site.host?1.43:zone==='outside'?2.03:1.97,distance:g.site.host?3.76:zone==='boss'?7.25:zone==='outside'?6.15:5.65});
    input?.reset();arm.reset();pan=0;feel.clear();pick.clear();lock=false;
    attack=dodge=speed=g.hit=0;guard=g.heavyDelay=false;trail.end();trail.update(1);
    arrange();main.reset();battle.reset();
    if(g.hp<=0){g.hp=stats.hp_max;g.energy.sp=stats.sp_max}
  }
  // The parade is scenery. Its checkpoint can land between a door prompt
  // and F. Keep the target live, but serialize any subsequent player save
  // behind this write, including the existing recovery path on failure.
  let welcomeWrite=null, retryWelcome=false;
  function rememberParade(){
    if(welcomeWrite||journal.world.welcomeSeen)return;
    welcomeWrite=journal.record(null,{welcomeSeen:true,discovered:[...g.explored]})
      .catch(e=>{
        if(e.message==='replaced'){
          if(!disposed)ui.note(L('存檔已變更，請重讀最新進度。','The save has changed. Reload the latest progress.'));
          return;
        }
        retryWelcome=true;
        if(!disposed)ui.note(L('迎鯨紀錄待下次存檔時重試。','The procession will be saved at your next checkpoint.'));
      })
      .finally(()=>{welcomeWrite=null});
  }
  async function save(key,changes,done){
    if(busy)return;
    const fighting=g.zone==='boss'&&!journal.complete;
    busy=true;pick.clear();
    let first;
    try{
      if(welcomeWrite)await welcomeWrite;
      if(disposed)return;
      if(retryWelcome)changes={...changes,welcomeSeen:true};
      first=await journal.record(key,{...changes,discovered:[...g.explored]});
      if(journal.world.welcomeSeen)retryWelcome=false;
    }
    catch(e){
      busy=false;
      if(e.message==='replaced'){
        ui.say(L('存檔已變更','Save changed'),L('這個分頁的進度已過期。請重讀最新存檔，再繼續遊戲。','Progress on this tab is out of date. Reload the latest save to continue.'),
          [[L('重讀上次存檔','Reload last save'),()=>location.reload()]],'SAVE',true);return;
      }
      ui.say(L('進度尚未寫入','Progress not saved'),L('保留現場，請重試。','Your action is pending. Retry to save.')+'\n'+e.message,
        [[L('重試','Retry'),()=>save(key,changes,done)],[L('重讀上次存檔','Reload last save'),()=>location.reload()]],'SAVE',true);return;
    }
    busy=false;
    arrange();
    if(key==='pocket'){if(first)audio.play('change')}
    else if(key&&key!=='sheet'&&key!=='glint'&&key!=='drink'&&key!=='rest')audio.play('quest');
    if(!first){
      if(journal.complete&&((key===null&&changes.scene)||(fighting&&key!=='cleared'))){
        // Another page won during this visit. Sync the view without
        // overwriting the completed checkpoint on entry or retreat.
        g.raidSize=journal.world.raidSize??2;
        if(journal.world.scene==='boss')arrive('boss','clear');
        else arrive('outside','home');
      }
      if(key==='dance'&&!journal.has('raid')&&!journal.has('teach')&&!journal.complete){done?.();return}
      if(key==='brief'||key==='raid'||key==='teach')arrive('outside',journal.has('cleared')?'home':'entry');
      if(key==='cleared'||key==='shared'||key==='split')arrive('outside','home');
      ui.note(L('已同步其他分頁的進度','Synced progress from another tab'));return;
    }
    done?.();
  }
  function visit(zone,checkpoint){
    const returning=g.zone==='boss'&&zone==='outside'&&checkpoint==='home';
    const reveal=returning&&!journal.world.reunited&&(journal.has('raid')||journal.has('teach'));
    const entry=zone==='outside'?(checkpoint==='north'?'north':checkpoint==='gate'?'field':'town'):zone;
    const crossed=g.zone==='lake'&&((checkpoint==='pier')===(journal.world.checkpoint==='north'));
    save(null,{visit:entry,...(returning?{reunited:true}:{}),...(zone==='boss'&&checkpoint==='entry'?{raidSize:g.raidSize}:{}),...(crossed?{lakeCrossed:true}:{}),scene:zone==='outside'?(checkpoint==='gate'?'field':'town'):zone,checkpoint},()=>{
      arrive(zone,checkpoint);
      if(returning){
        if(reveal)reunion.show();else main.epilogue();
      }
    });
  }
  function win(result){
    // A trial win is a ledger entry only. No flag, Col, EXP, unlock or cuffs.
    if(trial)return trial.propose('clear');
    save('cleared',{result,scene:'boss',checkpoint:'clear',phase:'evening'},()=>{
      audio.play('win');
      ui.say(L('王街槍騎・阿斯特　討伐完成','Aster defeated'),
        (journal.has('raid')?L('小雨「我來殿後。」舟這回先答了「收到」。','Rain “I’ll cover the rear.” Zhou answers at once. “Copy.”'):
          L('樫把花冠交回來。「帶給老師。跟她說，我們一個都沒少。」','Oak gives you the crown. “Tell my teacher everyone made it back.”'))+'\n'+
        L('舟點到第六個名字。你聽見自己答了聲「在」。\n第 055 層已解鎖','Zhou calls the sixth name. You answer, “Here.”\nFloor 055 unlocked')+
        (result.playerLast?L('　／　尾刀獎勵・月桂護腕',' · Last hit · Laurel Cuffs'):L('　／　最後一擊・',' · Final blow · ')+result.lastName)+
        '\n＋1,200 Col　　＋'+journal.world.result.exp.toLocaleString('en')+' EXP',
        [[L('回月桂城','Return to town'),()=>visit('outside','home')],[L('查看梯口','Inspect the stairs')],...gearButton()],'FLOOR   054   /   CLEARED');
    });
  }
  let inspect=false;
  function gearButton(){
    if(!journal.complete||!journal.cuffs)return [];
    return [[L('檢視月桂護腕','Laurel Cuffs'),inspectCuffs]];
  }
  function inspectCuffs(){
    const item=journal.cuffs,slot=journal.accessory,wearing=journal.equipped;
    const action=wearing?L('取下','Remove'):slot?L('替換原飾品並佩戴','Replace accessory'):L('佩戴','Equip');
    const effect=L('飾品　負重上限 +2 kg　耐久 ','Accessory   Capacity +2 kg   Durability ')+item.durability+' / '+item.durability_max;
    ui.say(L('月桂護腕','Laurel Cuffs'),effect+'\n'+
      (slot&&!wearing?L('原飾品會留在背包。','Your current accessory stays in your bag.'):L('左右各半頂花冠。合起來時，葉尖正好相接。','Two halves of a wreath. Bring the leaves together and the tips just touch.')),
      [[action,()=>save(wearing?'remove':'wear',{expected:slot},()=>ui.note(wearing?L('已取下','Removed'):L('已佩戴月桂護腕','Cuffs equipped')))],
       [L('收起','Close')]],L('尾刀獎勵　／　試戴','LAST HIT   /   PREVIEW'));
    inspect=true;hero.equip({cuffs:true});
  }
  let shakeOn=!feel.reducedMotion;
  const canExplore=()=>g.zone==='lake'||g.zone==='outside'&&safe()||g.zone==='tower'&&!g.site.machines.frames.some(f=>f.busy)&&!main.relayActive;
  async function excursion(){
    if(visiting||busy||!canExplore()||disposed)return;
    visiting=true;cancelAnimationFrame(raf);
    input.reset();input.dispose();pick.clear();audio.pause(true);
    let result;
    try{result=await walkFloor({renderer,canvas,g,journal,climate,legOnly:false})}
    catch(error){console.warn(error);ui.note(L('道路暫時無法通行','Trail unavailable'))}
    if(disposed)return;
    visiting=false;resize();arm.reset();mood='';
    input=controls(canvas,audio,action,blocked,suspendCombat);
    canvas.focus();audio.pause(document.hidden||!document.hasFocus());
    if(result)visit(...result);
    last=performance.now();raf=requestAnimationFrame(frame);
  }
  function showMap(){
    routeMap(g,journal,ui,main.objective(),canExplore()?excursion:null);
  }
  function menu(){
    const qp=[L('省電','Low'),L('標準','Standard'),L('電影','Cinema')];
    ui.say(L('第 054 層　月桂城','Floor 054 · Laurel City'),
      (trial?L('WASD 移動，拖曳轉向，R 朝北，Tab 或 C 鎖定，Shift 跑步。F 或 E 互動。\nJ 輕斬，L 重斬，K 格擋，空白鍵閃避，Q 換手或誘鉤，H 喝藥。觸控用左搖桿，長按劍鍵重斬。\n北門內或王房門前可安全撤退。進王房後只能戰到底或放棄。\n',
        'WASD Move · Drag to look · R North · Tab / C Lock on · Shift Run · F / E Interact\nJ Slash · L Heavy · K Guard · Space Dodge · Q Switch or lure · H Potion. On touch, use the stick and hold the sword for a heavy strike.\nRetreat at the north gate or the boss doors. Once inside, fight to the end or abandon the run.\n')+
        (trial.rules.call?L('生命偏低時，先退出紅區再按 Q 求援。換手和誘鉤優先。\n','At low health, leave the red zone and press Q for help. Switching and luring take priority.\n'):''):
      L('WASD 移動，拖曳轉視角，R 朝北，Tab 或 C 鎖定。\nV 合照或翻旅店相簿，B 生活，G 揮手，F 或 E 互動，方向鍵選答，Enter 確認。\n點左鍵輕斬、按住半秒蓄力、J 連斬、L 重斬、K 格擋、空白鍵閃避，長按 Shift 跑步。Q 叫同伴換手，H 喝藥。\n觸控用左搖桿移動，右側按住劍鍵可重斬。\n',
        'WASD Move · Drag to look · R North · Tab / C Lock on\nV Photo / inn album · B Activities · G Wave · F or E Interact · Arrows select · Enter confirm\nClick / hold to charge · J Slash · L Heavy · K Guard · Space Dodge · Hold Shift to run · Q Switch · H Potion\nTouch: move with the stick, hold the sword to strike hard.\n'))+
      (trial?trial.outlook('menu')+'\n'+L('一命挑戰 · 不讀寫正式存檔','One-life trial · Your normal save is untouched'):(journal.practice?L('練習模式，關閉後進度不保留','Practice · Progress is temporary'):L('共用存檔 · 自動記錄任務與入口','Shared save · Quest and zone checkpoints'))+'    '+journal.col+' Col'),
      [[L('繼續','Resume')],[L('畫質 · ','Quality · ')+qp[quality],()=>{quality=(quality+1)%3;resize();mood='';menu()}],
       ...gearButton(),
       trial?[L('主動放棄這一趟（不帶回）','Abandon this run (keep nothing)'),()=>trial.abandon(g.zone==='boss')]:[L('行跡與委託　M','Map & errands  M'),showMap],
       [shakeOn?L('鏡頭震動 · 開','Shake · On'):L('鏡頭震動 · 關','Shake · Off'),()=>{
         shakeOn=!shakeOn;feel.setReducedMotion(!shakeOn);feel.clear();menu();
       }],
       ...(trial?[]:[[journal.practice?L('回到存檔','Resume save'):L('另開練習','Practice'),()=>{
         const url=new URL(location.href);url.searchParams.delete('dev');
         if(journal.practice)url.searchParams.delete('practice');else url.searchParams.set('practice','1');
         location.href=url.href;
       }]])],'MENU   /   '+(trial?'ONE LIFE':journal.practice?'PRACTICE':'LOCAL'));
  }
  function pay(kind,data={}){
    const r=spend(g.energy,kind,stats,rules,data);g.energy=r.state;return r.ok;
  }
  function hurt(damage,move){
    if(dodge>0||safe()||g.hp<=0)return false;
    // combat.js names no move: the boss reports its own, the field beetles bloom.
    move||=battle.stage||'bloom';
    if(move==='charge')g.struck=true;
    const s=g.stance,timely=guard&&raised<=.3;
    // Trial rule A: a guard raised within .3 s of the impact steadies the stance.
    // A held guard takes one hook and wavers. Held again while wavering, it breaks.
    let broke=false;
    if(s&&guard&&trial.rules.timed){
      if(timely)s.shaky=false;
      else if(move==='hook'){broke=s.shaky;s.shaky=!s.shaky}
    }
    const defended=guard&&!broke&&pay('guard',{raw_damage:damage});
    if(defended){
      if(s){s.blocks++;s.timed+=timely}
      audio.play('parry');feel.emit('guard');
      ui.number(p,s?.shaky?L('架勢不穩','Unsteady'):L('格擋','Guard'),s?.shaky?'#ffce79':'#91eafa');return true;
    }
    if(broke){s.broke++;ui.note(L('破防　先放開格擋，等落點前一瞬再舉盾','Guard broken. Release it, then raise it just before impact'),2.2)}
    g.hp=Math.max(0,g.hp-damage);g.hit=1;audio.play('hurt');feel.emit('hurt');ui.number(p,'−'+damage,'#ff9686');
    // One life: no retry dialog. The frame finishes, then the run is settled once.
    if(g.hp===0&&trial)trial.propose('defeat',{move,damage});
    else if(g.hp===0)ui.say(L('倒下了','Defeated'),L('保留任務進度。喝過的藥水不會補回。','Your quest progress stays. Used potions stay spent.'),
      [[L('從入口再戰','Retry from entrance'),()=>arrive(g.zone,journal.world.checkpoint)]],'RETRY',true);
    return false;
  }
  function mark(point,strong,last){
    const at=new T.Vector3(point.x,1.05,point.z);
    trail.mark(at,[1,.6,.15],strong,'blue',[0,1,0]);audio.play('hit');feel.landed({heavy:strong,last});
  }
  let charged=false,raised=9,pressed=false;
  function suspendCombat(){
    // A background tab can stop rendering before the next frame observes blur.
    bossCue?.(0,camera,null);
    // The stamina cost stays spent. Never queue a strike across a tab switch.
    guard=false;
    if(attack>0&&attack<.42){
      attack=0;heavy=charged=false;trail.end();
    }
  }
  function slash(strong,charge=false){
    if(attack||dodge||guard||!pay(strong?'heavy_attack':'attack',{weapon_kg:1.2}))return;
    attack=.001;heavy=strong;charged=charge;audio.play('cut');
    const to=battle.closest();if(to)hero.root.rotation.y=Math.atan2(to.x-p.x,to.z-p.z);
  }
  function vector(){
    const dx=Number(input.has('right'))-Number(input.has('left')),dz=Number(input.has('back'))-Number(input.has('forward'));
    return dx||dz?Math.atan2(dx,dz)+g.yaw:null;
  }
  function finishReunion(){
    reunion.end();arm.reset();input.reset();main.epilogue();
  }
  function action(id,e){
    if(reunion.active){
      if(id==='use'||id==='menu')finishReunion();
      return;
    }
    if(g.zone==='boss'&&!journal.has('cleared')&&!battle.alive())return;
    if(trial&&['portrait','pastime','map'].includes(id))return ui.note(L('一命挑戰中不開放合照、生活與地圖。','Photos, activities and the map are closed during the trial.'));
    if(id!=='portrait')g.vista=0;
    if(id==='photo'){$('#hud').hidden=!$('#hud').hidden;return}
    if(id!=='look')$('#hud').hidden=false;
    switch(id){
      case 'look':pan=0;g.yaw-=e.dx*.005;g.pitch=clamp(g.pitch+e.dy*.004,-.08,1.05);lock=false;break;
      case 'lock':{
        if(g.zone==='lake'&&(g.heardPane||journal.has('glint'))&&atPier(p)){
          ui.note('',0);lock=false;pan=0;g.pitch=.14;g.yaw=hero.root.rotation.y=toWindow(p);break;
        }
        const target=battle.closest();
        lock=!!target&&!lock;
        ui.note(!target?L('附近沒有敵人','No enemy nearby'):lock?L('目標鎖定','Target locked'):L('解除鎖定','Lock released'),1.2);break;
      }
      case 'north':lock=false;g.yaw=0;g.pitch=g.zone==='boss'?.24:.16;break;
      case 'portrait':portrait();break;
      case 'pastime':openActivity();break;
      case 'greet':wave();break;
      case 'menu':menu();break;
      case 'map':showMap();break;
      case 'use':hudAction();break;
      case 'switch':battle.swap(trial?.rules.call===true);break;
      case 'dodge':
        if(!dodge&&!g.heavyDelay&&pay('dodge')){dodge=.001;attack=0;guard=false;direction=vector()??g.yaw+Math.PI;audio.play('dodge')}
        break;
      case 'charged':slash(true,true);break;
      case 'attack':case 'heavy':slash(id==='heavy');break;
      case 'heal':
        if(g.hp>=stats.hp_max)return ui.note(L('生命已滿','Health full'));
        if((journal.world.potions??4)===0)return ui.note(L('藥水已用完','Out of potions'));
        save('drink',{},()=>{const n=Math.min(stats.hp_max-g.hp,5700);g.hp+=n;ui.number(p,'+'+n,'#a5ffc3');audio.play('gain')});break;
    }
  }
  function clearOf(blocks,x,z){
    return !blocks.some(b=>Math.abs(x-b.x)<b.w*.5+.34&&Math.abs(z-b.z)<b.d*.5+.34);
  }
  function translate(dx,dz,blocks){
    const [w,min,max]=g.site.site.bounds??(g.site.host?[5.67,-5.62,5.7]:g.zone==='outside'?[11.7,-62.9,trial?-12:14]:g.zone==='tower'?[6.7,-34.1,11.7]:[18.5,-17.9,18]);
    function free(x,z){
      if(!clearOf(blocks,x,z))return false;
      if(battle.alive()){
        const k=battle.closest();
        if(Math.hypot(x-k.x,z-k.z)<2.62&&Math.hypot(x-k.x,z-k.z)<Math.hypot(p.x-k.x,p.z-k.z))return false;
      }
      return true;
    }
    const x=clamp(p.x+dx,-w,w),z=clamp(p.z+dz,min,max);
    if(free(x,p.z))p.x=x;if(free(p.x,z))p.z=z;
  }
  function simulate(dt){
    t+=dt;g.hit=Math.max(0,g.hit-dt*3);g.cool=Math.max(0,g.cool-dt);
    g.yaw+=((+input.has('turnL'))-(+input.has('turnR')))*dt*2;
    const look=battle.closest();
    if(look&&lock)g.yaw=Math.atan2(p.x-look.x,p.z-look.z);
    if(reunion.active)return;
    if(g.zone==='outside'){
      const prev=streetTime;
      streetTime+=dt;
      if(!journal.complete&&!journal.briefed&&prev<5.2&&streetTime>=5.2){
        audio.play('gain');
        rememberParade();
      }
    }
    main.update(dt);
    const blocks=g.site.machines.update(dt,p,main.gateOccupants).concat(g.site.solids);
    if(g.zone==='boss'&&journal.complete)blocks.push(tribute.block);
    if(g.site.host)blocks.push({...g.site.host.root.position,w:.5,d:.5});
    if(g.zone==='outside'&&reunion.recruit.root.visible)blocks.push({...reunion.recruit.root.position,w:.42,d:.42});
    if(g.zone==='outside')for(const n of Object.values(npcs))blocks.push({...n.root.position,w:.48,d:.48});
    const dir=vector();
    if(dir!==null||look||input.has('turnL')||input.has('turnR'))g.vista=0;
    guard=input.has('guard')&&!dodge&&!attack&&!g.energy.exhausted;
    // Only a fresh press counts as raising the guard. controls.js already drops key auto-repeat.
    if(trial){const k=input.has('guard');raised=k&&!pressed?0:raised+dt;pressed=k}
    g.energy=staminaTick(g.energy,dt,{sprinting:!attack&&!guard&&dir!==null&&(input.has('sprint')||input.has('run')),guarding:guard,in_combat:!!look},stats,rules);
    const run=moveSpeed(g.energy.sprinting?'sprint':'run',stats,rules);
    if(input.has('attack')||input.has('heavy'))slash(input.has('heavy')||input.has('touchHeavy'));
    const prev=p.clone();
    if(!g.heavyDelay&&(dir!==null||dodge)){
      const a=dodge?direction:dir,d=dt*(dodge?10:attack?run*.42:guard?run*.35:run);
      translate(Math.sin(a)*d,Math.cos(a)*d,blocks);
      if(!attack)hero.root.rotation.y=a;
    }
    if(g.site.site.height)p.y=g.site.site.height(p.x,p.z);
    if(g.zone==='outside'&&p.z<-11)g.explored.add(p.z<-21?'field':'north');
    const stride=p.distanceTo(prev);speed=clamp(stride/dt/5,0,1);step+=stride;
    if(step>1.62){step=0;audio.play(safe()?'stone':field()?'wood':'metal')}
    if(attack){
      const old=attack;attack+=dt/(heavy?.85:.48);
      if(old<.42&&attack>=.42)battle.strike(heavy);
      if(attack>=1)attack=0;
    }
    if(dodge&&(dodge+=dt/.38)>=1)dodge=0;
    if(charged&&!g.heavyDelay&&attack>=.68&&!trial?.rules.call)battle.recover?.();
    g.heavyDelay=heavy&&attack>=.68;
    battle.update(t,dt);
    if(trial&&g.zone==='outside')trackCharge();
  }
  const bossCue=createBossCue($('#hud'),params);   // experiment, only ?bosscue=1
  input=controls(canvas,audio,action,blocked,suspendCombat);
  const loaded=journal.world;
  const zone=loaded.scene==='lake'||sites[loaded.scene]?.host?loaded.scene:journal.has('sample')&&['tower','boss'].includes(loaded.scene)?loaded.scene:'outside';
  // Older saves may point straight at the boss. Resume just outside the
  // doors so the player can make the new choice without losing either lift.
  if(zone==='boss'&&!journal.has('cleared')&&!journal.has('raid')&&!journal.has('teach'))arrive('tower','door');
  else arrive(zone,loaded.checkpoint);
  const v1=new T.Vector3(),v2=new T.Vector3();
  let last=performance.now(),raf,frames=0,meetingClock=0;
  function renderView(){
    if(study.active)study.render(t);
    else if(pipeline)pipeline.render(scene,camera);else renderer.render(scene,camera);
  }
  function drawScene(){
    renderer.info.reset();
    if(study.framing)study.preview(hero.root,renderView);
    else renderView();
    redraw=false;
  }
  // One-life finds, watched from outside combat.js. Nothing is owned until the run is settled.
  let rush='',read=false,moonAlive=false;
  const glint=trial&&new T.Mesh(new T.TorusGeometry(.2,.045,6,16,4.2),new T.MeshBasicMaterial({color:0xa9ecff}));
  if(glint){glint.rotation.z=2.6;glint.visible=false;scene.add(glint)}
  const found=(kind,zh,en)=>{if(trial.note(kind))ui.note(L(zh,en),3.2)};
  // At 30 Hz the charge can finish and the beetle die before the next HUD
  // refresh. Observe every simulation step, including the instant it ends.
  function trackCharge(){
    const now=battle.garden;
    if(now!==rush){
      if(now==='wind')g.struck=false;
      // A charge that ran out, or hit the fallen column, without touching the player was read.
      else if(rush==='dash'&&now!=='down'&&!g.struck)read=true;
      if(now==='down'&&read)found('beetle','花庭甲的殼間夾著一朵桂花　帶回才算數','An osmanthus bloom was caught in the beetle’s shell. It only counts if you bring it back');
      rush=now;
    }
  }
  function scout(points){
    // The east bloom beetle is the marked elite. It leaves the list only when defeated.
    const moon=g.zone==='outside'&&points.find(q=>q.id==='bug1');
    if(moon){moonAlive=true;moon.tag='☾ '+L('月痕甲','Moon-scaled')+'　'+moon.tag.replace(L('花庭甲','Garden beetle')+'　','');glint.position.set(moon.x,2.45,moon.z)}
    else if(g.zone==='outside'&&moonAlive){moonAlive=false;found('elite','撿到一片月痕鱗　帶回才算數','You picked up a moon scale. It only counts if you bring it back')}
    glint.visible=!!moon;
    if(battle.hud?.caught)found('hook','槍尖在柱角崩下一片　擊倒阿斯特才帶得走','A chip broke off the spear at the post. Defeat Aster to carry it out');
  }
  function refreshHud(dt){
    const points=main.points().concat(battle.points()),q=main.objective();
    if(trial)scout(points);
    const current=blocked()?null:pick.update(points);
    const info=battle.hud;
    ui.update(g,camera,dt,points,q,current,info,main.area());
    cameraButton.hidden=!canPose();
    const label=g.zone==='inn'?L('旅店相簿','Inn album'):L('紀念合照','Group photo');
    if(cameraButton.title!==label+'  V'){
      cameraButton.title=label+'  V';cameraButton.setAttribute('aria-label',label);
    }
    pastime.hidden=!!trial||!safe()||!!g.vista||!!g.fishing||reunion.active;
    if(!pastime.hidden){
      const title=L(...activities[nearby()]);
      if(activityName.textContent!==title){
        activityName.textContent=title;
        pastime.title=title+'  B';pastime.setAttribute('aria-label',title);
      }
    }
    return {q,current,info};
  }
  function frame(now){
    if(visiting||disposed)return;
    if(photo.busy||life.busy||album.busy)south.cancel();
    if(photo.busy){
      const elapsed=clamp((now-last)*.001,0,.16);last=now;
      if(!document.hidden&&!input.inactive){
        photo.update(elapsed);
        if(redraw||!photo.staticView){renderer.info.reset();renderer.render(scene,camera);redraw=false}
      }
      raf=requestAnimationFrame(frame);return;
    }
    if(life.busy||album.busy){
      if(redraw){drawScene();redraw=false}
      last=now;raf=requestAnimationFrame(frame);return;
    }
    const previousFrame=last;
    const dt=blocked()?0:clamp((now-last)*.001,0,.15);last=now;
    input.tick();
    if(visiting)return;
    for(let d=dt;d>.000001&&!blocked();d-=1/60)simulate(Math.min(1/60,d));
    trial?.settle();
    if(inspect&&!ui.open){inspect=false;hero.equip({cuffs:journal.equipped})}
    const host=g.site.host;
    const conversation=ui.open&&document.hasFocus()&&safe();
    const speechStep=conversation?clamp((now-previousFrame)/1000,0,.1):0;
    const listening=g.zone==='inn'&&ui.open&&$('#speaker').textContent===L('南窗','South window');
    south.tick(g.zone,dt+speechStep,listening,g.zone==='outside'&&p.distanceToSquared(npcs.hemo.root.position)>25);
    speechOffset+=speechStep;
    const localTime=t+speechOffset;
    greeting=blocked()||speed>.12||attack||dodge||guard||!safe()?0:Math.max(0,greeting-dt);
    if(!greeting)listener=null;
    const reply=a=>listener===a&&greeting<1.77&&greeting>.19;
    g.climate=climate();
    g.site.ecology?.(t,p,g.climate);
    const skyPhase=study.enabled(g)?'evening':g.climate.hour<6||g.climate.hour>=17?'evening':g.climate.hour>=13?'afternoon':'morning';
    if(g.zone==='lake'){
      const chime=g.site.site.update(t,dt,p,{...journal.world,phase:skyPhase},journal.has,g.vista,g.climate);
      if(chime){
        audio.chimePane();
        g.heardPane=true;
        g.paneDelay=1.42;
        ui.note(L('叮。身後傳來一聲輕響。','A glass chime rings behind you.'),1.28);
        if(journal.has('sketch')&&!journal.has('glint'))save('glint',{});
      }
      if(g.paneDelay>0){
        if(!atPier(p)||!g.vista)g.paneDelay=0;
        else if(!blocked()&&(g.paneDelay-=dt)<=0)
          ui.note(L('↶ 按 C 回頭，或按住 ← 或 →','Tap C or hold ← or → to turn.'),3.2);
      }
    }
    else if(host){
      g.site.site.update(t,dt,p,journal.world,journal.has);
      host.root.rotation.y=Math.atan2(p.x-.84,p.z+2.8);
      host.update(localTime,dt+speechStep,{talk:ui.open||reply(host),sheathed:true});
    }else g.site.site.update(t,dt,p,g.zone==='outside'?skyPhase:journal.world.phase||'morning',!!journal.world.firstDance,battle.chargeAge,battle.chargePath);
    if(journal.complete&&!tribute.root.visible){
      tribute.root.visible=true;
      // A finishing blow against the back wall must not trap the player.
      if(g.zone==='boss'&&Math.abs(p.x)<2.81&&p.z< -16.23)p.z=-16.23;
    }
    if(g.zone==="outside")sign(camera.aspect);
    if(g.zone==='outside'){
      reunion.stage(t,dt);
      if(reunion.done)finishReunion();
      const phase=journal.complete?'home':journal.briefed||streetTime>=5.2?'welcome':'preparation';
      const elapsed=phase==='welcome'?(journal.briefed?12:streetTime-5.2):streetTime;
      if(g.festival?.phase==='welcome'&&phase==='welcome'&&elapsed<11&&
         Math.floor(elapsed/.74)!==Math.floor(g.festival.elapsed/.74)&&elapsed>2&&Math.abs(p.z+6)<14)audio.play('stone');
      g.festival={phase,elapsed};
      promenade.update(t,dt,p,[hero,...Object.values(npcs),reunion.recruit],phase,elapsed,g.climate.season,reunion.shift,!ui.open&&!greeting&&!reunion.active);
    }
    else if(battle.alive())promenade.contact(p,battle.ally,{...battle.closest(),size:3.3});
    else promenade.contact(p,host?.root.position);
    // Play the handoff while the game clock, combat and progress stay paused.
    if(!ui.open||g.zone!=='outside'||journal.briefed)g.introduction=false;
    const meeting=!!g.introduction;
    if(!meeting)meetingClock=0;
    const talkStep=meeting?speechStep:0;
    meetingClock+=talkStep;
    if(g.zone==='outside')for(const n of Object.values(npcs)){
      if(reunion.shift?.performing(n))continue;
      if(meeting&&(n===npcs.partner||n===npcs.zhou)){
        const look=T.MathUtils.smoothstep(meetingClock,.04,.74),zhou=n===npcs.zhou;
        n.root.rotation.y=zhou?-.54+.24*look:.09+.65*look;
        n.update(localTime,talkStep,{meeting:true,guard:zhou&&meetingClock<.58,
          talk:zhou?meetingClock>.48&&meetingClock<2.5:meetingClock>2.35&&meetingClock<5.6,sheathed:true});
        continue;
      }
      if(journal.complete&&(n===npcs.partner||n===npcs.zhou)&&!reply(n))continue;
      const q=n.root.position,near=q.distanceTo(p)<3.8;
      const gift=n===npcs.shuo&&promenade.offering&&!near;
      if(gift)n.root.rotation.y=-1.68;
      else if(near||reply(n))n.root.rotation.y=Math.atan2(p.x-q.x,p.z-q.z);
      n.update(localTime,dt+speechStep,{talk:gift||reply(n)||near&&ui.open,sheathed:true});
    }
    hero.update(t,dt,{talk:greeting>.62,speed,attack,heavy,dodge,guard,hit:g.hit,sheathed:safe()&&!guard&&!dodge&&!attack});
    const boss= battle.alive()?battle.closest():null;
    arm.setOptions({capsules:boss?[{a:[boss.x,.7,boss.z],b:[boss.x,3.5,boss.z],radius:2.17}]:[]});
    const pitch=g.zone==='outside'?streetCamera(arm,p.z,camera.aspect,g.pitch):g.pitch;
    const pivot=g.zone==='outside'?streetPivot(p,g.yaw,camera.aspect,battle.garden):p;
    if(g.zone==='outside'&&['draw','dash','cut'].includes(main.rehearsal)){
      arm.setOptions({distance:7.7,height:2.36});arm.update(pivot,g.yaw,Math.max(pitch,.36),dt);
    }else arm.update(pivot,g.yaw,pitch,dt);arm.apply(camera,hero.root);
    const gateView=g.zone==='boss'&&southView(camera.position,arm.state.lookAt);
    if(gateView){
      camera.position.set(gateView.x,gateView.y,gateView.z);
      camera.lookAt(gateView.aimX,gateView.aimY,gateView.aimZ);
    }
    // Lead the eye towards the knight. Keep the arm, controls and
    // compass aligned to the player's heading, even during a side change.
    let lead=0;
    if(boss&&!lock&&Math.abs(g.pitch-.24)<.4){
      const x=boss.x-p.x,z=boss.z-p.z,c=Math.cos(g.yaw),s=Math.sin(g.yaw);
      const depth=arm.state.arm-x*s-z*c;
      if(depth>1){
        const limit=Math.min(.41,camera.aspect*.24);
        lead=clamp(-.47*Math.atan2(x*c-z*s,depth),-limit,limit);
      }
    }
    pan=clamp(pan+(lead-pan)*(1-Math.exp(-6*dt)),-.41,.41);
    if(Math.abs(pan)>.001)camera.rotateY(pan);
    if(g.zone==='lake'&&journal.world.firstDance&&!g.vista&&!g.fishing)camera.rotateX(windowLift(p,g.yaw,pitch));
    if(g.vista>0||g.fishing){
      g.vista=Math.max(0,g.vista-dt);
      if(g.zone==='lake'){
        camera.position.set(g.fishing?12.2:7.47,2.15,1);camera.lookAt(23,.66,1);hero.root.visible=false;
      }else g.site.site.overlook(camera,t,g.vista,journal.world.firstDance);
    }
    if(inspect){
      const yaw=hero.root.rotation.y+.46;
      camera.position.set(p.x+1.56*Math.sin(yaw),p.y+1.02,p.z+1.56*Math.cos(yaw));
      camera.lookAt(p.x,p.y+.68,p.z);hero.root.visible=true;
    }
    if(reunion.active)reunion.focus(camera);
    if(!ui.open||g.zone!=='boss')g.tribute=false;
    if(g.tribute){
      camera.position.set(.76,1.53,-14.27);
      camera.lookAt(1.39,.45,-16.65);
    }
    const dialog=$('#dialog');
    if(!ui.open||g.zone!=='outside')g.linenView=null;
    dialog.classList.toggle('linen',!!g.linenView);
    if(!ui.open||g.zone!=='shop')g.workbench=false;
    const counter=host&&ui.open&&$('#speaker').textContent===(g.zone==='shop'?L('朔姨','Shuo'):L('餘溫旅店','Afterglow Inn'));
    dialog.classList.toggle('meeting',!!(meeting||counter||listening));
    if(meeting){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      const back=clamp(5.3/(w/h),2.92,4.8);
      camera.position.set(3.18,1.43,-17.04+back);
      camera.lookAt(2.76,1.05,-17.28);
      camera.setViewOffset(w,h,w*.239,0,w,h);
      hero.root.visible=false;
    }else if(g.linenView){
      g.site.site.linen.focus(camera,canvas,g.linenView);
      hero.root.visible=false;
    }else if(listening){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      camera.position.set(3.86,1.93,5.78-Math.max(1.69,2.2*h/w));
      camera.lookAt(3.39,1.73,5.78);
      camera.setViewOffset(w,h,w*.196,0,w,h);
      hero.root.visible=false;
    }else if(g.workbench){
      camera.position.set(-3.14,1.97,.44);
      camera.lookAt(-3.21,.83,-1.01);
      hero.root.visible=false;
    }else if(counter){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      const at=host.root.position;
      camera.position.set(at.x-.41,1.51,at.z+Math.max(1.64,2.06*h/w));
      camera.lookAt(at.x,1.31,at.z);
      camera.setViewOffset(w,h,w*.246,0,w,h);
      hero.root.visible=false;
    }else if(camera.view?.enabled){
      camera.clearViewOffset();hero.root.visible=true;
    }
    const shake=feel.step(dt);
    camera.position.x+=shake.x;camera.position.y+=shake.y;camera.position.z+=shake.z;camera.rotateZ(shake.roll);
    camera.fov=(camera.aspect<.85?66:51)+Math.abs(pan)*23-shake.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld();
    if(attack>.17&&attack<.81)trail.sample(hero.base.getWorldPosition(v1),hero.tip.getWorldPosition(v2),'blue');
    else trail.end();
    // Hide the gate only when it blocks the camera. Keep collision active.
    sight.update(p,g.linenView ? .36 : dt,!g.linenView);
    for(const f of g.site.machines.frames){
      const cam=camera.position;
      const u=(f.z-cam.z)/(p.z-cam.z);
      const between=u>=0&&u<=1&&Math.abs(cam.x+(p.x-cam.x)*u-f.x)<f.w/2+.6;
      const above=!f.wet&&Math.abs(p.z-f.z)<3.5&&Math.abs(p.x-f.x)<f.w/2+.6;
      f.lift.visible=!between&&!above;
    }
    trail.update(dt);lights();glow.update(g,t,document.body.classList.contains('still'));
    // The matrices above are final. Dialogs, pauses and lost focus clear the cue at once.
    bossCue?.(dt,camera,blocked()?null:boss);
    const {q,current,info}=refreshHud(dt);
    const track=safe()?'town':field()?'field':battle.alive()?'boss':'tower';
    audio.update(track,dt);
    drawScene();
    if(params.has('diagnostics')){
      const data={lake:g.site.site.lake,light:study.state,vista:g.vista,reunion:reunion.active,festival:g.festival,climate:g.climate,error:renderer.getContext().getError(),muted:audio.muted,practice:journal.practice,rehearsal:main.rehearsal,stopped:main.stopped,meeting,greeting,crown:life.crown,lock,attack,frame:++frames,t,x:p.x,y:p.y,z:p.z,shakeOn,zone:g.zone,goal:q.id,side:q.side?.id,clear:journal.complete,coat:journal.coatComplete,brief:journal.briefed,action:current?.id,hp:g.hp,sp:g.energy.sp,
        bugs:battle.garden,boss:info,stance:g.stance||undefined,rules:trial?.rules,finds:trial?.finds,rescue:battle.stage,route:journal.has('raid')?'raid':journal.has('teach')?'teach':'',track:audio.playing,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
        music:track,equipped:journal.equipped,save:journal.world,col:journal.col,yaw:g.yaw};
      if(g.zone==='boss')data.eye=camera.position.toArray();
      canvas.dataset.metrics=JSON.stringify(data);
    }
    if(!visiting&&!disposed)raf=requestAnimationFrame(frame);
  }
  canvas.focus();frame(last);$('#loading').hidden=true;
  trial?.attach({ui,reset:()=>{input.reset();pick.clear()},potions:()=>journal.world.potions??4,calm:()=>!battle.closest()&&(g.zone==='tower'||g.zone==='outside'&&safe())});
  if(trial){
    // 挑戰中的對話框：說明太長時只捲說明，選項留在畫面上。焦點在選項上時，翻頁鍵照樣捲得到說明。
    const box=$('#dialog'),copy=$('#text'),page={PageDown:.8,PageUp:-.8,End:99,Home:-99};
    box.classList.add('trial-run');
    box.addEventListener('keydown',e=>{if(page[e.code])copy.scrollBy(0,page[e.code]*copy.clientHeight)});
  }
  if(trial)ui.note(L('一命挑戰 · 倒下就結束這一趟。北門內可安全撤退。','One life · Defeat ends the run. Retreat safely inside the north gate.'),6);
  else if(journal.practice)ui.note(L('練習模式 · 進度僅保留到關閉頁面','Practice · Progress is temporary'),5);
  window.addEventListener('pagehide',e=>{
    if(e.persisted)return;
    disposed=true;cancelAnimationFrame(raf);removeEventListener('resize',resize);input.dispose();
    study.dispose();south.dispose();photo.dispose();album.dispose();life.destroy();audio.close();journal.close();reunion.dispose();promenade.dispose();main.dispose();battle.dispose();trail.dispose();pipeline?.dispose();
    const used=new Set();
    scene.traverse(o=>{
      if(o.geometry)used.add(o.geometry);
      if(o.isInstancedMesh)used.add(o);
      for(const m of [o.material].flat().filter(Boolean)){
        used.add(m);for(const v of Object.values(m))if(v?.isTexture)used.add(v);
      }
    });
    [hero,...Object.values(npcs),sites.shop.host,sites.inn.host].forEach(n=>n.dispose?.());
    used.forEach(o=>o.dispose());sun.shadow.dispose();renderer.dispose();
    if(params.has('diagnostics'))console.info('F054 disposed',JSON.stringify(renderer.info.memory));
  });
}
// Let the same entry point handle module fetch and initialization failures.
await start();
