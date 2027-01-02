import {pen} from './lang.js';
import * as T from 'three';
import {seals,bins,nodes,jobs,stations,wait,goal} from './ledger.js';
const places=[['懸穀城',0,124,132],['風篩場',-150,103,120],['斷橋',-205,9,142],['跨谷索道',17,-15,216],['東廢倉',132,96,112],['北崖瞭望台',-65,-21,90],['雙斗糧廊',-92,-78,106],['司秤塔',0,-171,173],['舊秤場',118,-86,114]];
const N=960,angle=.70,cs=Math.cos(angle),sn=Math.sin(angle),limit=(n,a,b)=>Math.min(b,Math.max(a,n));
// 獨立正交鏡頭。只在視野改變時取景，主鏡頭、場景位置和玩家狀態不變。
function lens(g){
  const size=g.q.low?768:1152,r=g.r,W=g.W;
  const rt=new T.WebGLRenderTarget(size,size,{colorSpace:T.SRGBColorSpace});
  const cam=new T.OrthographicCamera(-1,1,1,-1,.1,1250);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),frame=ctx.createImageData(size,size),pixels=new Uint8Array(frame.data.buffer);
  return ({x,z,s,side})=>{
    const dist=Math.max(115,s*.89);
    cam.position.set(x,cs*dist, z+side*sn*dist);
    cam.lookAt(x,0,z);cam.zoom=2/s;cam.updateProjectionMatrix();cam.updateMatrixWorld();
    const changes=[],prev=r.getRenderTarget();
    const set=(o,k,v)=>{if(o){changes.push([o,k,o[k]]);o[k]=v;}};
    try{
      for(const o of [g.beacon,W.snow,W.skyO?.group,g.fx?.g])set(o,'visible',false);
      set(W.su.uC,'value',cam.position);set(g.scene.fog,'density',.00076);
      set(r.shadowMap,'autoUpdate',false);set(r.shadowMap,'needsUpdate',false);
      set(g.scene,'background',new T.Color('#594632'));
      r.setRenderTarget(rt);r.clear();r.render(g.scene,cam);
      r.readRenderTargetPixels(rt,0,0,size,size,pixels);
    }finally{
      r.setRenderTarget(prev);
      for(const [o,k,v] of changes)o[k]=v;
    }
    ctx.putImageData(frame,0,0);return canvas;
  };
}
export function atlas(ui,h){
  const G=ui.G,W=G.W,field=G.place==='field',p=field?G.p.p:{x:0,z:128};
  if(!ui.mbase)ui.base(G);
  const c=h('canvas',{id:'big',width:N,height:N,'aria-label':'糧路地圖，可拖曳、雙指縮放與點選圖示'}),ctx=pen(c.getContext('2d'));
  const btn=(t,fn)=>h('button',{on:fn},t);
  const v={x:p.x,z:p.z-10,s:166,side:1};
  let live=field,scenic=false,mode=0,cache=null,hit=[],selected=null,drag=false,timer;
  const action=h('div',{cls:'waybar'}),touches=new Map();
  const pick=h('select',{'aria-label':'前往景點'},h('option',{value:''},'選擇景點'),...places.map(([n],i)=>h('option',{value:String(i)},n)));
  pick.onchange=()=>{if(pick.value!==''){const [,x,z,s]=places[Number(pick.value)];pick.value='';move(x,z,s);}};
  const toggle=btn('平面圖',()=>{live=!live;draw();});
  toggle.disabled=!field;
  const focus=btn('賞景',()=>{scenic=!scenic;live=field;root.classList.toggle('wide',scenic);focus.textContent=scenic?'返回地圖':'賞景';draw();});
  focus.disabled=!field;
  const flip=btn('反向看',()=>{v.side*=-1;cache=null;draw();});
  const filters=h('div',{cls:'waybar'});
  ['地標','拓印','材料','委託'].forEach((n,i)=>filters.append(btn(n,()=>{mode=i;info(null);draw();})));
  function info(q){
    selected=q;
    const guide=field?goal(G):null;
    const label=q?q.name+' · '+Math.round(Math.hypot(q.x-p.x,q.z-p.z))+' m'+(q.mat&&wait(G,q)?' · '+wait(G,q)+' 秒補貨':''):field?guide?'追蹤 '+guide.name:'點選圖示可追蹤':'室內請看小地圖，回到戶外可賞景';
    action.replaceChildren(h('span',{},label),btn(q?'追蹤':'主線',()=>{
      if(q)G.solo?.('book');G.book.track=q?q.id:'';ui.quest(G);ui.close();G.save();
    }));
  }
  const root=h('div',{cls:'survey52'},h('div',{cls:'window52'},c),
    h('div',{cls:'control52'},h('div',{cls:'waybar lens52'},pick,focus,flip),
      h('div',{cls:'waybar scale52'},btn('－',()=>move(v.x,v.z,v.s*1.45)),btn('＋',()=>move(v.x,v.z,v.s/1.45)),btn('定位',()=>move(p.x,p.z,94)),btn('全景',()=>move(0,-10,760))),
      filters,h('div',{cls:'waybar'},toggle,field&&G.target()?btn('看目標',()=>{const q=G.target();if(q)move(q.x,q.z,110)}):null,btn('鍛鏈坊',()=>{G.solo?.('book');G.book.track='forge';ui.quest(G);ui.close();})),action));
  function move(x,z,s){Object.assign(v,{x:limit(x,-360,360),z:limit(z,-390,370),s:limit(s,42,780)});draw();}
  function draw(){
    const {x,z,s}=v,k=N/s;
    if(live&&(!cache||cache.x!==x||cache.z!==z||cache.s!==s)){
      if(touches.size&&cache){
        clearTimeout(timer);timer=setTimeout(()=>{if(c.isConnected){cache=null;draw();}},180);
      }else try{cache={...v,image:(ui.lens52 ||= lens(G))(v)};}
      catch(e){console.warn('無法取景',e);live=false;}
    }
    toggle.textContent=live?'平面圖':field?'實景圖':'室內';
    flip.disabled=!live;
    [...filters.children].forEach((b,i)=>b.classList.toggle('chosen',i===mode));
    const side=live?v.side:1;
    const P=(a,b)=>[N/2+side*(a-x)*k,N/2+(side*(b-z)*(live?cs:1)-(live?sn*W.floorY(a,b):0))*k];
    ctx.fillStyle='#27232a';ctx.fillRect(0,0,N,N);
    if(live){
      const d=cache.s*k;ctx.save();ctx.translate(N/2+(cache.x-x)*side*k,N/2+(cache.z-z)*side*cs*k);
      ctx.scale(1,-1);ctx.drawImage(cache.image,-d/2,-d/2,d,d);ctx.restore();
    }else ctx.drawImage(ui.mbase,...P(ui.mb.x,ui.mb.z),ui.mb.s*k,ui.mb.s*k);
    hit=[];if(scenic)return;
    const label=(t,a,b,color='#fff4da')=>{
      ctx.textAlign='center';ctx.font='bold 32px system-ui';ctx.lineWidth=8;ctx.lineJoin='round';ctx.strokeStyle='#201f29';ctx.strokeText(t,a,b);ctx.fillStyle=color;ctx.fillText(t,a,b);
    };
    if(mode===0)for(const [t,a,b] of ui.marks(G)){
      if(s>510&&['吊籠','瞭望台'].includes(t))continue;
      const [u,w]=P(a,b);if(u<0||w<0||u>N||w>N)continue;
      label(t,limit(u,100,860),limit(w-32,42,915));
    }
    const points=mode===1?seals.filter(q=>!G.book.book.includes(q.id)):mode===2?[...bins,...nodes]:mode===3?jobs.flatMap(j=>{const q=j.steps[G.book.step[j.id]];return q?[{...stations[q[0]],id:'job-'+j.id,job:1,name:j.name+' · '+stations[q[0]].name}]:[];}):[];
    for(const q of points){
      const [u,w]=P(q.x,q.z);
      if(u<0||w<0||u>N||w>N)continue;
      hit.push({q,u,w});
      ctx.beginPath();ctx.arc(u,w,selected===q?31:25,0,7);
      ctx.fillStyle='#152534';ctx.fill();ctx.lineWidth=4;ctx.strokeStyle=q.mat?'#81eadb':'#ffc872';ctx.stroke();
      label(q.job?'託':q.mat?wait(G,q)?'待':q.wild?'採':'料':'印',u,w+11,ctx.strokeStyle);
    }
    const target=field?G.target():null;
    if(target)label('◆',...P(target.x,target.z),'#ff983b');
    if(field)ui.arrow(ctx,...P(p.x,p.z),G.p.yaw+(side<0?Math.PI:0),22);
    label(side===1?'↑ 北':'↓ 北',888,59);label(Math.round(s)+' m',96,917);
  }
  const pos=e=>{const r=c.getBoundingClientRect();return [(e.clientX-r.left)*N/r.width,(e.clientY-r.top)*N/r.height];};
  const gap=()=>{const [a,b]=touches.values();return Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]));};
  c.onpointerdown=e=>{if(touches.size>=2)return;c.setPointerCapture(e.pointerId);touches.set(e.pointerId,pos(e));drag=touches.size>1;};
  c.onpointermove=e=>{
    const old=touches.get(e.pointerId);if(!old)return;
    const t=pos(e),a=old[0]-t[0],b=old[1]-t[1],d=touches.size===2?gap():0;
    if(!drag&&Math.hypot(a,b)<12)return;
    drag=true;touches.set(e.pointerId,t);
    const m=v.s/N*(live?v.side:1);
    if(d)move(v.x,v.z,v.s*d/gap());else move(v.x+a*m,v.z+b*m/(live?cs:1),v.s);
  };
  c.onpointerup=c.onpointercancel=e=>{
    if(!touches.delete(e.pointerId)||touches.size)return;
    clearTimeout(timer);
    if(!drag&&!scenic&&e.type==='pointerup'){
      const [a,b]=pos(e),dist=t=>Math.hypot(a-t.u,b-t.w);
      const q=hit.sort((u,w)=>dist(u)-dist(w))[0];
      info(q&&dist(q)<62?q.q:null);
    }
    draw();
  };
  c.onwheel=e=>{e.preventDefault();move(v.x,v.z,v.s*(e.deltaY>0?1.2:.83));};
  info(null);draw();return [root];
}
