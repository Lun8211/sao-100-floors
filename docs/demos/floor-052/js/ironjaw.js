// 觀賞模式沿用實戰的秤、鏈與碰撞。另建目標與音效佇列，永不借用玩家血量或獎勵。
import {reelCue} from './score.js';
import {Boss} from './boss.js';
import {View} from './view.js';
import {smooth} from './util.js';
import * as T from 'three';
const score=[[.7,'intro'],[5.6,'scp'],[7.7,'chn'],[10.65,2],[13.9,'wgt'],[17,'stm'],[19.6,3],[22.85,'chg'],[29.7,'dead']];
const latin={'大秤房':'THE GREAT ASSAY HALL','司秤獸・鐵頷':'IRONJAW, KEEPER OF THE SCALE','頷剷':'JAW SHOVEL','秤鏈迴旋':'CHAIN GYRE','麥粉遮秤':'FLOUR ECLIPSE','千糧成衡':'A THOUSAND GRAINS, WEIGHED','落砝碼':'FALLING WEIGHTS','裂磚重踏':'BRICKBREAKER','重斗擺盪':'THE SWINGING HOPPER','引向輕側':'TOWARD THE LIGHT PAN','鏈緊，攻頸扣':'CHAIN TAUT — STRIKE THE CLASP','歸零':'BALANCE'};
export function track(g,b,t,v){
  const {name,start,end}=(g.view??=new View(g)).frame(b,t);
  if(!v)return;
  if(v.name!==name){v.label.textContent=name;v.name=name;if(v.latin)v.latin.textContent=latin[name]||''}
  const opacity=Math.max(0,Math.min(1,(t-start)*4,(Math.min(start+2.4,end)-t)*3));
  v.label.style.opacity=opacity;
  if(v.latin){
    v.latin.style.opacity=opacity;
    v.latin.style.transform=g.ui.set.calm||g.ui.set.brief?'none':'scaleX('+(.86+.14*Math.min(1,(t-start)*1.6))+')'
  }
  v.line.style.transform='scaleX('+t/35+')';
}
function stage(g,H){
  const noop=()=>{},queue=[];
  const player={p:new T.Vector3(0,0,5),v:new T.Vector3(),r:.4,hurt:noop};
  const room=Object.assign(Object.create(g),{mode:'reel',p:player,ally:{on:false},did:noop,stop:noop,shake:noop,
    after:(t,f)=>queue.push({t,f}),onBossDown:noop,ui:{set:g.ui.set,toast:noop,num:noop,barBreak:noop}});
  H.gate.position.y=0;H.chainM.visible=true;H.rig.bl.rotation.x=H.rig.br.rotation.x=0;
  const b=new Boss(room,H);
  let index=0;
  return {b,step(dt,t){
    if(index<score.length&&t>=score[index][0]){
      const action=score[index++][1];
      if(typeof action==='number'){
        b.phase=action;b.hp=b.per*(action===2?4:2);b.set('shift');
        if(action===3)b.swT=.02;
      }else{
        if(action==='scp'){b.sg=1;b.combo=0;}
        if(action==='wgt'){b.n=0;player.p.set(0,0,-3);}
        if(action==='chg'){player.p.set(16*b.light,0,17);b.flipT=12;}
        if(action==='dead'){b.alive=false;b.hp=0;H.beam.L=H.beam.R=0;g.snd.play('roar',b.p);}
        b.set(action);
      }
    }
    for(let i=queue.length-1;i>=0;i--)if((queue[i].t-=dt)<=0)queue.splice(i,1)[0].f();
    b.update(dt);if(t>32)H.gate.position.y=7.4*smooth(32,35,t);
  }};
}
export function watch(g){
  if(g.mode!=='title'||g.reel)return;
  const screen=document.querySelector('.ss'),el=document.createElement('div');
  screen.hidden=true;el.className='ironjaw';
  el.innerHTML='<div><small>FLOOR 052　 /　 HANGING GRANARIES</small><strong></strong><em></em></div><nav><button>暫停</button><button>重播</button><button>返回</button><button title="點畫面恢復介面">淨畫面</button></nav><i></i>';
  document.body.append(el);
  const [pause,replay,exit,clean]=el.querySelectorAll('button');
  clean.onclick=()=>{el.classList.add('clean');el.focus();};
  el.tabIndex=-1;
  el.onclick=e=>{if(e.target===el&&el.classList.contains('clean'))el.classList.remove('clean');};
  const v=g.reel={t:0,i:0,label:el.querySelector('strong'),latin:el.querySelector('em'),line:el.querySelector('i'),paused:false};
  const H=g.halls.king,visible=g.p.h.root.visible,ally=g.ally.h.root.visible;
  const begin=()=>{
    g.snd.score?.stop(.04);g.snd.score?.load();v.stage?.b.dispose();g.fx.clear();g.room('king');g.mode='reel';
    // 觀賞跳過一般更新，需主動隱藏高原，避免野外路標穿進王房。
    g.wild.hide();
    g.p.h.root.visible=g.ally.h.root.visible=false;
    g.view?.done();g.view=null;v.stage=stage(g,H);v.paused=false;v.t=0;v.name=null;pause.disabled=false;pause.textContent='暫停';
    g.W.sunP.set(...H.sun.p);g.W.sunT.set(0,0,0);g.r.toneMappingExposure=g.W.expo;
    track(g,v.stage.b,0,v);
  };
  function key(e){
    if(['Escape','Enter',' '].includes(e.key))e.stopPropagation();
    if(e.key==='Escape')exit.click();
  }
  window.addEventListener('keydown',key,true);
  pause.onclick=()=>{v.paused=!v.paused;if(v.paused)g.snd.score?.stop(.04);pause.textContent=v.paused?'繼續':'暫停';};
  replay.onclick=begin;
  exit.onclick=()=>{
    window.removeEventListener('keydown',key,true);
    g.snd.score?.stop();g.view?.done();g.view=null;v.stage.b.dispose();g.reel=null;g.mode='title';g.leave();g.I.clear();
    g.p.h.root.visible=visible;g.ally.h.root.visible=ally;g.titleCam(0);
    screen.hidden=false;el.remove();document.querySelector('.ss-go')?.focus();
  };
  v.tick=dt=>{
    if(v.paused){
      if(v.aspect!==g.camera.aspect){
        v.aspect=g.camera.aspect;
        g.view.frame(v.stage.b,v.t);
        H.tally.arrange(v.stage.b)
      }
      return
    }
    v.aspect=g.camera.aspect;
    v.t=Math.min(34.999,v.t+dt);g.time+=dt;
    const b=v.stage.b;v.stage.step(dt,v.t);g.fx.update(dt);track(g,b,v.t,v);
    g.W.update(dt,g.camera,b.p,true);g.snd.ear={x:b.p.x,z:b.p.z,yaw:b.yaw};g.snd.update(dt,reelCue(v.t)[0],.14,'king',v.t);
    if(v.t>=34.999){g.snd.score?.stop(.4);el.classList.remove('clean');v.paused=true;pause.disabled=true;pause.textContent='完';v.label.textContent='九批冬糧，重新過秤';v.latin.textContent='NINE SHIPMENTS WEIGHED AGAIN';v.latin.style.transform='none';v.latin.style.opacity=v.label.style.opacity=1;}
  };
  begin();pause.focus();
}
