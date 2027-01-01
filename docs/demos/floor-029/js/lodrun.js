import {reelCue} from './score.js';
// 以王戰本身的狀態機演出。觀賞時不更新角色、傷害、任務、獎勵或遊戲時數。
import {smooth} from './util.js';
import {Stage} from './stage.js';
const score=[[.65,'intro'],[5.65,'chn'],[9,'swp'],[11.65,2],[15.35,'stm'],[18.25,'hop'],[19.65,3],[22.82,'chg'],[29.5,'dead']];
// 實戰進場的過場用這組鏡位（觀賞用 stage.js）。每個鏡位用一條軌道，同時插值角度、距離、機位、視線高度及前移量。
const shots=[
 [0,'滿閘廳',[-.85,21,10,3,1],[-.42,10,2,2.9,3]],
 [2.62,'負舟霜犎・洛德倫',[1.03,15,5.5,5.4,1],[.33,14,2.3,3.3,2]],
 [5.65,'沉錨迴旋',[.54,14,3.8,2.6,0],[1.66,17,11,1,0]],
 [9,'橫角掃',[.72,15,2.9,2.8,1.6],[-.26,15,4.2,2.5,1.6]],
 [11.65,'船殼剝落',[1.91,18,6,5,0],[.4,15,2.3,4.1,1]],
 [15.35,'裂冰重踏',[-1.09,14,2,3.8,2],[-.28,17,11,1.1,2]],
 [18.25,'最後一艘船',[.08,16,1.4,3.7,2],[1.36,19,6.3,5.2,0]],
 [22.82,'斷纜奔襲',[-.37,11,1.9,2.6,3],[-.88,14,1.1,2.2,2]],
 [24.62,'',[-1.86,18,4,2.8,3],[-2.26,16,6,3,2]],
 [26.3,'繫索斷裂',[-2.62,21,3.8,3.45,2],[-1.53,16,1.65,2.25,1.6]],
 [29.5,'最後一渡',[-1.26,12,1.5,2,2],[-2.46,20.85,9.3,3.45,.35]],
 [33.52,'歸航',[-2.46,20.85,9.3,3.45,.35],[-2.71,23,11,3.8,0]],
 [35]
];
export function camera(g,t){
  const b=g.boss,c=g.camera,i=shots.findIndex(s=>s[0]>t)-1;
  const [start,name,from,to]=shots[i],end=shots[i+1][0],calm=g.ui.set.calm;
  const k=smooth(start,end,t),lerp=j=>from[j]+(to[j]-from[j])*k;
  const yaw=Math.atan2(20,29)*smooth(22.82,24.49,t);
  const a=yaw+(calm?(from[0]+to[0])*.5:lerp(0));
  const d=lerp(1)*Math.min(1.32,Math.max(1,.69/c.aspect));
  const y=lerp(2),h=lerp(3),f=lerp(4);
  const drift=1-.31*smooth(32.25,35,t);
  const x=b.p.x*drift+Math.sin(yaw)*f,z=b.p.z*drift+Math.cos(yaw)*f;
  const j=calm?0:Math.max(0,...[4.33,7.7,13.85,16.42,21.85,25.87,31.3].map(s=>t<s?0:Math.exp(-8*(t-s))));
  c.position.set(x+Math.sin(a)*d,y+.17*j*Math.sin(92*t),z+Math.cos(a)*d);
  const m=Math.min(1,24/Math.hypot(c.position.x,c.position.z));
  c.position.x*=m;c.position.z*=m;
  // 鏡位受外牆限制時，按實際前後距離補償視角，直式以水平視野取景。
  const reach=Math.hypot(c.position.x-x,c.position.z-z);
  const lens=Math.max(.395,.315/Math.max(.38,c.aspect));
  const fov=Math.min(82,Math.atan(lens*Math.max(1,d/Math.max(1,reach)))*360/Math.PI);if(c.fov!==fov){c.fov=fov;c.updateProjectionMatrix();}c.lookAt(x,h,z);
}
const latin={'滿閘廳':'THE FULL LOCK','負舟霜犎・洛德倫':'LODRUN, THE HULLBEARER','沉錨迴旋':'ANCHOR GYRE','橫角掃':'REAVING HORNS','船殼剝落':'HULL SUNDERED','裂冰重踏':'ICEBREAKER','最後一艘船':'THE LAST VESSEL','斷纜奔襲':'SEVERED HAWSER','繫索斷裂':'MOORINGS BREAK','最後一渡':'THE LAST CROSSING','歸航':'HOMEBOUND'};
function show(g,t){
  const v=g.reel,{name,start,end}=v.stage.frame(t);
  if(name&&v.name!==name){v.name=name;v.named=start;v.label.textContent=name;v.latin.textContent=latin[name]||'';}
  v.label.style.opacity=Math.max(0,Math.min(1,(t-v.named)*4,(v.named+2.4-t)*3));
  v.latin.style.opacity=v.label.style.opacity;v.latin.style.transform='scaleX('+(.86+.14*Math.min(1,(t-v.named)*1.6))+')';
  v.line.style.transform='scaleX('+t/35+')';
}
export function watch(g){
  if(g.mode!=='title'||g.reel)return;
  const screen=document.querySelector('.ss'),el=document.createElement('div');
  screen.hidden=true;el.className='lodrun';
  el.innerHTML='<div><small>FLOOR 029　 /　 THIN ICE LAKE</small><strong></strong><em></em></div><nav><button>暫停</button><button>重播</button><button>返回</button><button title="點畫面恢復介面">淨畫面</button></nav><i></i>';
  document.body.append(el);
  const [pause,replay,exit,clean]=el.querySelectorAll('button');
  clean.onclick=()=>{el.classList.add('clean');el.focus();};
  el.tabIndex=-1;
  el.onclick=e=>{if(e.target===el&&el.classList.contains('clean'))el.classList.remove('clean');};
  const v=g.reel={t:0,i:0,label:el.querySelector('strong'),latin:el.querySelector('em'),line:el.querySelector('i'),paused:false};
  const visible=g.p.h.root.visible;
  const begin=()=>{
    g.snd.score?.stop(.045);g.startBoss(true);g.cut=null;g.mode='reel';g.ui.hud(false);g.ui.boss(null);
    v.stage?.done();v.stage=new Stage(g);v.named=0;
    g.boss.set('sleep');g.p.h.root.visible=false;
    el.querySelector('.log29')?.remove();v.measure=null;
    v.t=v.i=0;v.paused=false;v.name=null;pause.textContent='暫停';pause.disabled=false;
    g.hs=0;show(g,0);
  };
  pause.onclick=()=>{v.paused=!v.paused;if(v.paused)g.snd.score?.stop(.045);pause.textContent=v.paused?'繼續':'暫停';};
  replay.onclick=begin;
  exit.onclick=()=>{
    window.removeEventListener('keydown',key,true);
    v.stage.done();g.snd.score?.stop();g.mode='title';g.leave();g.p.h.root.visible=visible;g.reel=null;
    g.hs=0;g.p.v.set(0,0,0);g.I.clear();g.titleCam(0);
    el.remove();screen.hidden=false;document.querySelector('.ss-go').focus();
  };
  function key(e){
    if(e.key==='Escape'){e.preventDefault();exit.click();}
    if(e.key==='Enter'||e.key==='Escape'||e.key===' ')e.stopPropagation();
  }
  window.addEventListener('keydown',key,true);
  begin();pause.focus();
  v.tick=dt=>{
    if(v.paused)return;
    const b=g.boss;
    v.t=Math.min(34.999,v.t+dt);
    const t=v.t;
    if(v.i<score.length&&t>=score[v.i][0]){
      const [,s]=score[v.i++];
      if(s===2||s===3){b.phase=s;b.hp=s===2?b.max*.61:b.max*.26;b.set('shift');}
      else{
        if(s==='swp'){b.sg=1;b.combo=0;}
        if(s==='chg'){
          const w=b.H.wrecks[2];g.p.p.set(w.x,0,w.z);
        }
        if(s==='dead'){b.alive=false;b.hp=0;}
        if(s==='chg')b.breachRun();else b.set(s);
      }
    }
    g.time+=dt;b.update(dt);g.fx.update(dt);b.H.ice.update(dt,.034);
    const u=b.H.iceMat.userData.t;if(u)u.value+=dt;
    show(g,t);
    g.W.update(dt,g.camera,b.p,true);
    g.snd.ear={x:b.p.x,z:b.p.z,yaw:b.yaw};
    g.snd.update(dt,reelCue(t)[0],.15,t);
    if(t>=34.999){g.snd.score?.stop(.48);el.classList.remove('clean');v.paused=true;pause.disabled=true;pause.textContent='完';v.label.textContent='二十九盞燈，全部歸航';v.latin.textContent='ALL TWENTY-NINE LAMPS, HOME';v.latin.style.opacity=1;v.latin.style.transform='none';v.label.style.opacity=1;}
  };
}
