// ai_assisted: true · human_reviewed: true · MIT
import {prepareSwordsman} from './swordsman.js';
import {prepareZhou} from './zhou.js';
import {selectRain} from './rain.js';
import {createPortrait} from './photo.js';
import {stageLight} from './ball-light.js';
import {waltz} from './ball-music.js';
import {guests} from './ball-guests.js';
import * as THREE from 'three';
import {GLTFLoader} from '../floor-041/vendor/loaders/GLTFLoader.js';
import {createInteractTargets} from '../../shared/interact/target.js';
import {controls} from './controls.js';
import {createDance,encoreBeats} from './ball-dance.js';
import {createSky} from './ball-sky.js';
import {createHall} from './ball-hall.js';
import {loadProps,slide} from './ball-loader.js';

const $=id=>document.getElementById(id);
const {clamp,smoothstep}=THREE.MathUtils;
const params=new URLSearchParams(location.search);
const diagnostic=params.has('diagnostics');

const initial=()=>({x:0,z:7.28,yaw:0,pitch:.028});
const makeButton=(key,name)=>'<button id="'+key+'">'+name+'</button>';

export async function start(visit=null){
  if(!visit){
    selectRain(params.get('rain'));
    await Promise.all([prepareSwordsman(params.get('hero')),
    await prepareZhou(params.get('zhou')||'knight').catch(() => console.warn('054: using fallback shield bearer'))]);
  }
  // A second dance belongs only to an already-cleared replay. Never
  // return a first-dance choice or issue a reward from this performance.
  const encore=visit?.replay && ['raid','teach'].includes(visit.encore)?visit.encore:null;
  const low=visit?.low??(params.get('quality')==='low');
  const canvas=$('world'),scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(52,1,.016,220);
  const renderer=new THREE.WebGLRenderer({canvas,antialias:!low,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  let props;
  try{props=await loadProps(THREE,new GLTFLoader(),scene,new URL('./ball-props/scene.json',import.meta.url))}
  catch(error){renderer.dispose();renderer.forceContextLoss();throw error}
  // The glass in USD used MDL transmission. Preserve the original geometry
  // and add a grazing-angle reflection for the lightweight alpha material.
  const glass=new Set();
  props.root.traverse(o=>{
    if(!o.isMesh||!o.material.transparent||glass.has(o.material))return;
    glass.add(o.material);
    o.material.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
        float rim=pow(1.0-abs(dot(normal,normalize(vViewPosition))),2.3);
        outgoingLight+=vec3(1.0,.83,.62)*rim;
        diffuseColor.a=mix(diffuseColor.a,.86,rim);
        #include <opaque_fragment>
      `);
    };
  });
  const stage=new THREE.Group();
  scene.add(stage);
  const sky=createSky(scene),hall=createHall(scene,props.data),dance=createDance(stage,encore);
  const company=guests(stage,innerWidth/innerHeight<.76),lighting=stageLight(renderer,scene,hall,stage,low);
  let beats=0,atEntry=0;
  const player=initial();
  let firstPartner=null,finished=false;
  let lang=visit?.lang??(params.get('lang')==='en'?'en':'zh-Hant'),time=0,age=0,mode=encore?'encore':'idle',page=0,partner='rain';
  let moved=false,active=true,last=0,phase=0,side=-1,paused=false;
  const txt=(cn,en)=>lang==='en'?en:cn;
  const abort=new AbortController();
  const on=(el,event,f)=>el.addEventListener(event,f,{signal:abort.signal});
  const story=()=>mode==='rain'||mode==='boat'||mode==='end';
  const targets=createInteractTargets({range:2.1,blocked:()=>mode!=='idle'});
  const candidates=[
    {id:'rain',x:-1.65,z:-1.15,radius:.35,prompt:()=>txt('邀小雨跳舞','Invite Rain')},
    {id:'boat',x:1.65,z:-1.15,radius:.35,prompt:()=>txt('邀舟跳舞','Invite Zhou')},
    ...props.data.supports.map(s=>({...s,prompt:()=>txt('細看宴席','At the table')})),
    {id:'sky',x:0,z:-6.8,range:2.9,prompt:()=>txt('觀賞鯨群','Watch the pod')}
  ];
  const discs=[...hall.obstacles,...company.discs,...candidates.slice(0,2)];
  document.body.insertAdjacentHTML('beforeend',`
    <div id="shade"></div>
    <header><div id="crest"><svg viewBox="0 0 64 64" fill="none" stroke="currentColor">
      <circle cx="32" cy="32" r="23"/><path d="M32 2 58 32 32 62 6 32Z"/>
      <path d="M16 31 Q32 51 48 31 A16 16 0 0 1 16 31" fill="currentColor"/>
      <path fill="currentColor" d="M32 12 34 23 42 26 34 28 32 36 30 28 22 26 30 23Z"/>
    </svg><div><small id="floor"></small><h1 id="title"></h1></div></div>
    <nav><button id="music"></button><button id="table"></button><button id="sky"></button><button id="portrait"></button><button id="recenter"></button>
    <button id="menu"></button><button id="lang"></button></nav></header>
    <div id="stick"><i></i></div><div id="help"></div>
    <section id="caption"><div id="tag"></div><p id="line" aria-live="polite"></p>
    <div id="choices"></div><button id="use" hidden></button></section>`);
  const music=waltz($('music'),txt,abort.signal,visit?.muted);
  if(encore){
    music.zone('end');
    if(navigator.userActivation?.hasBeenActive)music.onEntry();
  }
  const leave=partner=>visit.leave({lang,muted:music.inspect().muted,partner});
  const photo=createPortrait({scene,camera,renderer,ball:true,onKeep:visit?.onKeep,
    english:()=>lang==='en',
    onMetrics(data){if(diagnostic)canvas.dataset.photo=JSON.stringify({...data,error:renderer.getContext().getError()})},
    renderStill(){lighting.resize();lighting.render(camera,beats,phase,mode)},
    afterStill:()=>lighting.resize()
  });
  const input=controls(canvas,music,action,()=>paused||photo.busy);
  function portrait(){
    if(mode!=='idle'||paused||photo.busy)return;
    input.reset();targets.clear();
    photo.open({x:0,z:-4,hide:[stage],title:txt('候鯨舞會','Starfin Ball'),
      free:(x,z)=>hall.obstacles.every(d=>Math.hypot(x-d.x,z-d.z)>=d.radius+.26),
      victory:!!visit?.replay,crown:visit?.crown,cuffs:visit?.cuffs});
  }
  on($('portrait'),'click',portrait);
  function action(id,e){
    if(encore){
      if(id==='menu'||id==='use') leave(null);
      return;
    }
    if(id==='portrait')return portrait();
    if(id==='menu') back();
    if(id==='north') home();
    if(id==='use') {
      if(mode==='idle')targets.dispatch({id:'world.interact',target:targets.current?.id});
      else if(story())next();else back();
    }
    if(id==='look' && mode==='idle'){
      player.yaw-=e.dx*.005;player.pitch=clamp(player.pitch-e.dy*.0038,-1.19,1.15);
      stroll();
    }
  }
  const refocus=()=>canvas.focus({preventScroll:true});
  function setMode(key){
    input.reset();targets.clear();refocus();
    age=0;mode=key;page=0;
    atEntry=beats;music.zone(key);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      $('shade').animate([{opacity:.62,backgroundColor:'#301d39'},{opacity:1,backgroundColor:'transparent'}],{duration:440,easing:'ease-out'});
    }
    if(mode==='boat'||mode==='rain')partner=mode;
    ui();
  }
  function home(){
    moved=false;side=-1;Object.assign(player,initial());setMode('idle');
  }
  function back(){
    if(visit&&mode==='idle')return leave(finished?firstPartner:null);
    if(story()||mode==='idle')home();else setMode('idle');
  }
  function stroll(){if(!moved){moved=true;ui()}}
  function next(){
    if(!story())return;
    if(mode==='end'){
      if(age>3.25)visit?leave(firstPartner):home();
    }else if(page<2){ page++;ui() }
    else setMode('end');
  }
  function ui(){
    const idle=mode==='idle',rain=partner==='rain';
    if(mode==='end'&&age>3.25){finished=true;firstPartner??=partner}
    document.documentElement.lang=lang;music.label();
    document.body.className=mode+(idle && moved?' stroll':'');
    document.title=canvas.ariaLabel=$('title').textContent=txt('候鯨舞會','The Starfin Ball');
    $('floor').textContent=visit?.replay?txt('第 054 層   ✦   回憶','FLOOR 054   ✦   MEMORY'):txt('第 054 層   ✦   月桂城','FLOOR 054   ✦   LAUREL');
    $('table').textContent=txt('赴宴','Banquet');
    $('sky').textContent=txt('觀鯨','Whales');
    $('lang').textContent=txt('EN','中文');
    $('recenter').textContent=txt('回正','Reset');
    $('menu').textContent=idle&&visit?(visit.replay?txt('回城','City'):txt('回北門','Gate')):txt('回舞廳','Hall');
    $('help').textContent=txt('WASD 移動　拖曳環顧　F 互動','WASD move    Drag to look    F interact');
    $('menu').hidden=idle&&!visit;$('recenter').hidden=!idle||!moved;
    $('portrait').hidden=!idle;
    $('portrait').textContent=txt('合照　V','Photo  V');
    $('table').hidden=!idle;$('sky').hidden=!idle;
    $('use').hidden=true;
    let tag='',line='',act='';
    if(encore){
      const done=beats-atEntry>=encoreBeats;
      $('floor').textContent=txt('第 054 層   ✦   第二支舞','FLOOR 054   ✦   ENCORE');
      $('menu').textContent=done?txt('回城','City'):txt('跳過','Skip');
      if(done){
        tag=encore==='raid'?txt('北門 · 輪流','NORTH GATE · TAKING TURNS'):txt('最小的盾使','THE LITTLE SHIELD');
        line=encore==='raid'?txt('「下一支呢？」小雨在名單的空白處又畫了一個圈。','“And the next dance?” Rain draws another circle on the roster.'):
          txt('「明晚還來嗎？」舟蹲下來，等著領舞的人點頭。','“Tomorrow too?” Zhou stoops and waits for the little dancer to nod.');
        act=makeButton('again',txt('再跳一支','Dance again'))+makeButton('return',txt('回到城裡','Return to town'));
      }
    }else if(idle && !moved){
      tag=visit?.replay?txt('回憶 · 第一支舞','MEMORY · FIRST DANCE'):txt('第一支舞','THE FIRST DANCE');
      line=visit&&finished&&!visit.replay?txt('舟讓出了半步。回北門，或再聽一位舞伴的故事。','Zhou steps aside. Return to the gate or ask your other partner to dance.'):txt('昨夜六人進塔，六人回城。今早，舟卻劃掉了名單上的一個名字。','Six entered the tower. Six came home. By dawn, Zhou had crossed out one name.');
      act=makeButton('rain',txt('向小雨伸手','Offer Rain your hand'))+makeButton('boat',txt('邀舟跳舞','Dance with Zhou'));
    } else if(mode==='table'){
      tag=txt('月桂花宴','LAUREL SUPPER');
      line=txt('蜜月餅還冒著熱氣。兩杯野莓酒，誰也沒碰。','The honey crescents are still warm. Both cups of berry wine stand untouched.');
      const height=id=>(props.data.assets[id].dimensions[1]*100).toFixed(1);
      act='<small id="credit">NVIDIA SimReady　·　'+txt('酒杯 ','Goblet ')+height('dishware_glass_wine_a01')+' cm　/　'+txt('花瓶 ','Vase ')+height('decor_vase_a01')+' cm　·　<a href="./ball-props/CREDITS.md" target="_blank" rel="noopener">CC BY 4.0 ↗</a></small>'+
        makeButton('side',txt('到對桌','Other table'));
    } else if(mode==='sky'){
      tag=txt('星降湖','STARFALL LAKE');
      line=txt('第一道鯨影掠過湖面時，人們便摘下花冠，邀心上人跳一支舞。','When the first shadow crosses the lake, the city trades flower crowns for a dance.');
      act=makeButton('return',txt('去邀舞','Join the ball'));
    } else if(mode==='end'){
      tag=txt('北門 · 換我','NORTH GATE · SWITCH');
      line=txt('領頭的星帆鯨收起長鰭，讓白尾幼鯨第一次領頭。「換我。」小雨說。舟退了半步。她轉進他剛才站的地方。','The leader folds a fin. The white-tipped calf leads for the first time. “Switch,” Rain says. Zhou steps aside. She turns into his place.');
      if(age>3.25)act=makeButton('other',rain?txt('聽舟說','Hear Zhou'):txt('聽小雨說','Hear Rain'))+makeButton('return',visit?(visit.replay?txt('回到城裡','Return to town'):txt('回北門試劍','Rehearse at the gate')):txt('回到舞會','Return'));
    } else if(!idle){
      tag=page===2?txt('北門的名單','THE NORTH GATE'):rain?txt('小雨','RAIN'):txt('舟','ZHOU');
      line=page===2?
        txt('紙背留著筆尖壓出的「舟」字。被劃掉的是舟自己的名字。','In the lamplight a name shows through on the back. Zhou crossed off his own name.')+
          (rain?txt('小雨取回花冠，攔住正要出城的舟。「你欠我一支舞。」',' Rain takes her crown and stops him at the gate. “You owe me a dance.”'):
            txt('舟把鐵手套塞給你。「幫我拿一下。」這回，他自己走向小雨。',' Zhou hands you his gauntlet. “Hold this.” This time he walks over to Rain.')):
        (rain?[
          txt('你側退，讓小雨轉進來。她忽然停住了。「原來這麼容易啊。昨晚我在他背後喊了三次，換我。」','You step aside. Rain turns, then stops. “That easy? Last night I called Switch three times behind him.”'),
          txt('「他回了聲收到。可他又把盾往我面前挪了一寸。就那麼一寸，我的劍拔到一半，護手卡在他的盾沿。」','“He said he heard me. Then he moved his shield an inch further in front of me. My hilt caught on the rim.”')
        ]:[
          txt('「先說好，我只會拿盾。」你往前，舟也往前。靴尖撞在一起。「抱歉，又來了。」','“All I know is how to hold a shield.” You both step forward. Your boots meet. “Sorry. Did it again.”'),
          txt('「她的 HP 還在綠區，我的已經紅了。我只要退開，下一槍就會打在她身上。我知道她接得住。可我就是沒動。」','“Her bar was green. Mine was red. If I moved, she’d take the next thrust. I knew she could. I just couldn’t move.”')
        ])[page];
      act=makeButton('next',[rain?txt('舟聽見了嗎？','Did he hear you?'):txt('昨晚也這樣？','Last night too?'),
        txt('到北門看名單','Read the roster at the gate'),txt('讓他們跳一支舞','Let them dance')][page]);
    }
    $('tag').textContent=tag;$('line').textContent=line;$('choices').innerHTML=act;
  }
  function choose(id){
    if(encore){
      if(id==='again')setMode('encore');
      if(id==='return')leave(null);
      return;
    }
    if(id==='next')next();
    else if(id==='other')setMode(partner==='rain'?'boat':'rain');
    else if(id==='return')mode==='end'?next():home();
    else if(id==='side'){side*=-1;setMode('table')}
    else if(id==='east'||id==='west'){side=id==='east'?1:-1;setMode('table')}
    else setMode(id);
  }
  on($('choices'),'click',e=>{if(e.target.tagName==='BUTTON')choose(e.target.id)});
  on($('lang'),'click',()=>{lang=txt('en','zh-Hant');ui();refocus()});
  on($('table'),'click',()=>choose('table'));on($('sky'),'click',()=>choose('sky'));
  let redraw=true;
  function resize(){
    redraw=true;
    renderer.setPixelRatio(low?Math.min(.85,680/innerWidth):Math.min(devicePixelRatio,innerWidth<=720?1.25:1.55));
    renderer.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();lighting.resize();
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  function aim(){
    const narrow=clamp((1.12-camera.aspect)/.7,0,1);
    let fov=52+narrow*29;
    if(encore){
      const bar=(beats-atEntry)/3,settle=smoothstep(bar,8,11);
      const drift=reduced.matches?0:.14*Math.sin(.77*bar)*(1-settle);
      const d=4.29+.53*narrow+.45*settle;
      camera.position.set(d*Math.sin(drift),1.16+.22*settle,d*Math.cos(drift));
      camera.lookAt(0,.92-.37*settle,.17);
      fov=Math.max(45+narrow*17,Math.min(91,THREE.MathUtils.radToDeg(2*Math.atan(.373/camera.aspect))));
    }else if(mode==='idle'){
      const glide=(moved||reduced.matches)?0:Math.sin(time*.209);
      camera.position.set(player.x+.31*glide,1.6+.034*glide,player.z-.083*glide*glide);
      camera.rotation.set(player.pitch,player.yaw+.037*glide,0,'YXZ');
    } else if(mode==='table'){
      const {x,z,top}=props.data.supports.find(s=>Math.sign(s.x)===side);
      const orbit=reduced.matches?0:.125*Math.sin(age*.48);
      camera.position.set(x-side*(.68+orbit),top+.444,z+.91+narrow*.26);
      camera.lookAt(x-side*.112,top+.125,z+.014);fov=49+22*narrow;
    } else if(mode==='sky'){
      camera.position.set(reduced.matches?0:.37*Math.sin(age*.33),1.73,-5.93+narrow*3.7);camera.lookAt(.18-narrow*.72,4.18+narrow*.7,-20);fov=48+narrow*43;
    } else {
      const drift=reduced.matches?0:Math.sin(age*.33);
      const a=(mode==='end' ? .08 : .49)*drift*(partner==='rain'?1:-1);
      const d=(mode==='end'?4.75:3.8)+narrow*.47;
      const enter=reduced.matches?0:1-smoothstep(age,0,1.9);
      camera.position.set(Math.sin(a)*d,1.27+enter*.33+.14*drift,Math.cos(a)*d+enter*2.33);
      camera.lookAt(0,.74,-.13);fov=47+narrow*19;
      // Rain opens both arms in her solo. Keep at least 40° across
      // the frame on portrait phones without widening desktop shots.
      if(mode==='rain')fov=Math.max(fov,Math.min(92,THREE.MathUtils.radToDeg(2*Math.atan(.365/camera.aspect))));
    }
    if(camera.fov!==fov){
      camera.fov=fov;camera.updateProjectionMatrix();
    }
  }
  function walk(dt){
    const h=k=>+input.has(k),u=h('right')-h('left'),v=h('back')-h('forward');
    const turn=h('turnL')-h('turnR');
    if(u||v||turn)stroll();
    player.yaw+=2*dt*turn;
    const c=Math.cos(player.yaw),s=Math.sin(player.yaw);
    const step=(h('sprint')||h('run')?4:2.65)*dt/Math.max(1,Math.hypot(u,v));
    slide(player,(u*c+v*s)*step,(v*c-u*s)*step,discs);
    player.x=clamp(player.x,-7.46,7.46);player.z=clamp(player.z,-6.72,8.04);
    const target=targets.update(candidates.map(t=>({id:t.id,distance:Math.hypot(t.x-player.x,t.z-player.z),
      range:t.range,prompt:t.prompt(),use:()=>choose(t.id)})));
    $('use').hidden=!target;
    if(target && $('use').textContent!==target.prompt)$('use').textContent=target.prompt;
  }
  function frame(now){
    const dt=last?clamp((now-last)*.001,0,.45):0;last=now;
    if(!active||paused||input.inactive||document.hidden)return;
    if(photo.busy){
      beats=music.update(dt);photo.update(dt);
      if(redraw||!photo.staticView){lighting.render(camera,beats,phase,mode);redraw=false}
      return;
    }
    time+=dt;age+=dt;input.tick();
    beats=music.update(dt);
    if(mode==='idle')walk(Math.min(dt,.085));
    if(mode==='end' && age>3.25 && !$('return'))ui();
    if(encore && beats-atEntry>=encoreBeats && !$('again'))ui();
    phase=encore?smoothstep(beats-atEntry,10,18):
      mode==='end'?clamp(age/3.2,0,1):Math.max(0,phase-dt*.72);
    sky.update(time,phase);hall.update(time,beats,phase);
    company.update(time,beats);
    dance.update(time,encore??(story()?mode:'idle'),age,beats-atEntry,reduced.matches);
    aim();lighting.render(camera,beats,phase,mode);redraw=false;
    if(diagnostic)canvas.dataset.metrics=JSON.stringify({time,age,mode,page,phase,player,encore,step:beats-atEntry,
      music:music.inspect(),guests:company.discs.length*2,target:targets.current?.id,dims:Object.values(props.data.assets).map(a=>a.dimensions),instances:props.boxes.size,
      memory:renderer.info.memory,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
      error:renderer.getContext().getError()});
  }
  function dispose(){
    if(!active)return;
    active=false;renderer.setAnimationLoop(null);abort.abort();targets.clear();input.dispose();
    photo.dispose();music.destroy();lighting.dispose();company.dispose();
    props.dispose();dance.dispose();sky.dispose();hall.dispose();renderer.renderLists.dispose();renderer.dispose();
    if(visit)renderer.forceContextLoss();
    if(diagnostic)console.info('Ball disposed',JSON.stringify(renderer.info.memory));
  }
  on(window,'pagehide',e=>{if(!e.persisted)dispose()});
  on(window,'resize',resize);
  on(window,'blur',()=>{paused=true;last=0});
  on(window,'focus',()=>{paused=false;last=0});
  on(document,'visibilitychange',()=>{last=0});
  on(window,'pageshow',()=>{music.pause(document.hidden);last=0});
  resize();ui();refocus();frame(performance.now());$('loading').remove();renderer.setAnimationLoop(frame);
  return {dispose};
}
