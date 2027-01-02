import { survey, tilt } from './survey.js';
import { PATHS, STAKES } from './world.js';
import { ICE } from './ice.js';
import { pins } from './journal.js';

const tint={quest:'#d9c6ff',stamp:'#ffd276',seam:'#61eee0',forge:'#ffa887'};
const N=1000, bound=(n,a,b)=>Math.max(a,Math.min(n,b));
// 湖面每次打開重讀即時承重，其餘地形沿用初次繪製的高程、坡向和等高線。
function terrain(ui) {
  const W=ui.G.W, S=720, off=document.createElement('canvas');
  off.width=off.height=S;
  const ctx=off.getContext('2d'), im=ctx.createImageData(S,S), d=im.data, lake=[];
  const heights=new Float32Array(S*S);
  for(let j=0;j<S;j++)for(let i=0;i<S;i++){
    const x=i-360,z=j-420,k=j*S+i;
    const y=heights[k]=W.ground(x,z);
    if(W.onIce(x,z)) { lake.push(k); continue; }
    if(Math.hypot(x,z+60)>394) {d.set([24,46,60,255],4*k);continue;}
    const dx=i?heights[k-1]-y:0, dz=j?heights[k-S]-y:0;
    const v=bound(195+(dx+dz)*38+y*.95-(Math.floor((y+dz)/4)!==Math.floor(y/4)?22:0),102,247);
    d.set([v*.83,v*.94,v,255],4*k);
  }
  return ()=>{
    for(const k of lake){
      const x=k%S-360,z=Math.floor(k/S)-420;
      const t=W.ice.at(x,z);
      const v=6*Math.sin(z*.75+x*.35)+12*t;
      d.set(t<ICE.GREY?[40+v,55+v,69+v,255]:t<ICE.BLUE?[204+v,225+v,232+v,255]:[45+v,122+v,153+v,255],4*k);
    }
    ctx.putImageData(im,0,0);
    return off;
  };
}
export function atlas(ui,h){
  const G=ui.G,W=G.W,V=G.voyage,c=h('canvas',{id:'big',width:N,height:N,'aria-label':'薄冰湖地圖，可拖曳、縮放並點選圖示'}),x=c.getContext('2d');
  const btn=(t,fn)=>h('button',{on:fn},t);
  const desc=h('div',{cls:'plotInfo'});
  const list=pins(G);
  const filter=h('div',{cls:'filters'});
  const target=G.place==='field'?G.target():null;
  const hero=G.place==='field'?G.p.p:W.towerGate;
  const state=Math.abs(hero.x)<68 && Math.abs(hero.z-127)<80?{x:0,z:127,s:160}:{x:0,z:-82,s:692};
  state.side=1;
  let scenic=false, bird=true, last=null, timer, fresh=true;
  const cos=Math.cos(tilt), sin=Math.sin(tilt);
  const views=h('div',{cls:'views'});
  const display=btn('冰況圖',()=>{bird=!bird;redraw();});
  views.append(display,btn('繫舟鎮',()=>change(0,127,160)),btn('升船塔',()=>change(0,-173,152)));
  const focus=btn('賞景',()=>{
    last=null;scenic=true;bird=true;
    sheet.classList.add('scenic');
    change(state.x,state.z,Math.min(state.s,128));
  });
  const exit=btn('返回地圖',()=>{
    state.side=1;last=null;scenic=false;sheet.classList.remove('scenic');redraw();
  });
  const tour=h('select',{'aria-label':'賞景地點'},[
    ['更多景點'],['西坡風車',-113,149,104],['東岸船村',132,133,112],['霜針林',-268,-44,106],
    ['沉舟灣',219,-25,125],['北岸八拱橋',-88,-326,151],['繫船柱',70,-382,127]
  ].map(([t,...point])=>h('option',{value:point.join(',')},t)));
  tour.onchange=()=>{
    if(tour.value){
      state.side=tour.selectedIndex<=2?-1:1;
      last=null;change(...tour.value.split(',').map(Number));
    }
    tour.selectedIndex=0;
  };
  const flip=btn('反向看',()=>{state.side*=-1;last=null;redraw();});
  flip.className='flip';
  function townView(x,z,s){
    state.side=1;last=null;change(x,z,s);
  }
  const sheet=h('div',{cls:'sheet'},c,tour,flip,h('div',{cls:'lookout'},
    exit,btn('鐘樓',()=>townView(0,108,74)),btn('渡口',()=>townView(0,85,64)),
    btn('升船塔',()=>townView(0,-171,190)),
    btn('－',()=>change(state.x,state.z,state.s*1.45)),btn('＋',()=>change(state.x,state.z,state.s/1.45))));
  views.append(focus);
  const base=(ui.land ||= terrain(ui))();
  let mode='quest',hit=[],picked=null;
  function redraw(){
    const {s}=state, k=N/s;
    if(bird && (!last || last.s!==s || last.x!==state.x || last.z!==state.z)){
      if(touches.size && last){
        clearTimeout(timer);
        timer=setTimeout(()=>{if(c.isConnected){last=null;redraw();}},110);
      }else{
        try{
          const image=(ui.survey ||= survey(G,base))(state,fresh,scenic);
          last={...state,image};fresh=false;
        }catch(e){console.warn('鳥瞰圖暫時無法使用',e);bird=false;}
      }
    }
    display.textContent=bird?'看冰況':'3D 鳥瞰';
    const P=(a,b)=>[500+(a-state.x)*k,500+(bird?(b-state.z)*cos-W.floorY(a,b)*sin:b-state.z)*k];
    const line=(l,col,w,dash=[])=>{
      x.beginPath(); x.strokeStyle=col; x.lineWidth=w; x.setLineDash(dash);
      for(const p of l)x.lineTo(...P(...p));
      x.stroke(); x.setLineDash([]);
    };
    const dot=(u,v,r,fill,edge,width=2)=>{
      x.beginPath();x.arc(u,v,r,0,7);x.fillStyle=fill;x.fill();
      if(edge){x.strokeStyle=edge;x.lineWidth=width;x.stroke();}
    };
    const label=(t,u,v,f=27)=>{
      x.font='700 '+f+'px system-ui,sans-serif';x.textAlign='center';
      x.strokeStyle='#102638'; x.lineWidth=7; x.strokeText(t,u,v);
      x.fillStyle='#f5fafb';x.fillText(t,u,v);
    };
    x.fillStyle='#19364a';x.fillRect(0,0,N,N);x.lineJoin=x.lineCap='round';
    if(bird){
      const size=last.s*k;
      x.save();x.translate(500+(last.x-state.x)*state.side*k,500+(last.z-state.z)*state.side*cos*k);
      x.scale(1,-1);x.drawImage(last.image,-size/2,-size/2,size,size);x.restore();
    }else{
      x.drawImage(base,...P(-360,-420),720*k,720*k);
      for(const path of PATHS){line(path,'#887361',6*k);line(path,'#f1dfb4',3.9*k);}
      x.fillStyle='#35635dc2';
      for(const [a,b] of W.trees) {
        const [u,v]=P(a,b); if(u<0||v<0||u>N||v>N)continue;
        x.beginPath();x.moveTo(u,v-2*k);x.lineTo(u-1.45*k,v+1.6*k);x.lineTo(u+1.45*k,v+1.6*k);x.fill();
      }
      for(const [a,b,r,w,d] of W.lots){
        x.save();x.translate(...P(a,b));x.rotate(-r);
        x.fillStyle='#82504a';x.fillRect(-w*k/2,-d*k/2,w*k,d*k);
        x.fillStyle='#bc7561';x.fillRect(-w*k/2,-d*k/2,w*k,d*k*.45);x.restore();
      }
      if(s<340) {
        for(const deck of W.decks) {
          if(!Number.isFinite(deck.w+deck.d))continue;
          x.save();x.translate(...P(deck.x,deck.z));x.rotate(-Math.atan2(deck.s,deck.c));
          x.fillStyle='#85634b';x.fillRect(-deck.w*k,-deck.d*k,deck.w*k*2,deck.d*k*2);
          x.fillStyle='#c29969';x.fillRect(-deck.w*k+1,-deck.d*k+1,deck.w*k*2-2,deck.d*k*2-2);x.restore();
        }
        for(const [a,b] of [[20,132],[-19,134],[-7,145],[10,124],[-119,126],[127,112]]) {
          const [u,v]=P(a,b);x.fillStyle='#264959';x.fillRect(u-2*k,v-k,4*k,2*k);
          x.fillStyle='#de9952';x.fillRect(u-2*k,v-1,4*k,2);
        }
      }
      for(const [a,b,r] of [[0,-150,33],[70,-372,17],[0,140,5]]) {
        dot(...P(a,b),r*k,'#465565','#233b49',3);
        dot(...P(a,b),r*k*.72,'#71838a','#e4c98e',3);
      }
    }
    if(scenic)return;
    if(G.Q.i>=4) {
      line([[0,72],...STAKES,[0,-116]],'#c74832',4,[9,8]);
      STAKES.forEach(([a,b],i)=>dot(...P(a,b),8,G.Q.i>5||i<G.Q.n?'#ffbe58':'#152531','white'));
    }
    const landmarks=[['八拱橋',-88,-310],['西坡風車',-108,149],['東岸船村',132,132]];
    for(const [t,a,b] of [...ui.marks(G),...landmarks]){
      if(s>470 && (t==='渡線堂'||t==='霧燈塔'))continue;
      if(s<210 && t==='繫舟鎮')continue;
      const [u,v]=P(a,b);
      if(u<0||u>N||v<0||v>N||(u>812&&v<143))continue;
      label(t,bound(u,92,908),bound(t==='繫舟鎮'?v+72:v-28,42,958),s<300?36:32);
    }
    hit=[];
    for(const p of list){
      if(p.kind!==mode && !(mode==='quest'&&p.kind==='forge'))continue;
      const [u,v]=P(p.x,p.z);
      if(u<0||u>N||v<0||v>N)continue;
      hit.push({p,u,v});
      dot(u,v,p===picked?24:19,'#142938',tint[p.kind],4);
      x.fillStyle=tint[p.kind];x.font='bold 24px system-ui';x.textAlign='center';
      x.fillText(({quest:'!',stamp:'印',seam:'◆',forge:'鍛'})[p.kind],u,v+8);
    }
    if(target){
      x.save();x.translate(...P(target.x,target.z));x.rotate(.7854);x.fillStyle='#da3725';x.strokeStyle='white';x.lineWidth=3;
      x.fillRect(-12,-12,24,24);x.strokeRect(-12,-12,24,24);x.restore();
    }
    if(G.place==='field')ui.arrow(x,...P(hero.x,hero.z),G.p.yaw,21);
    if(picked) {
      const [u,v]=P(picked.x,picked.z);
      if(u>0&&v>0&&u<N&&v<N)label(picked.name_zh.split(' · ')[0],bound(u,119,881),bound(v-37,45,945),30);
    }
    x.fillStyle='#102638dd';x.fillRect(22,920,192,59);
    const meters=s>420?100:s>210?50:s>105?25:10;
    x.fillStyle='#ffd58a';x.fillRect(36,964,meters*k,4);label(meters+' m',116,954,26);
    dot(944,61,34,'#102638dd','#ffdfaa');label('北',944,72,30);
  }
  function change(a,b,s){
    state.s=bound(s,scenic?32:56,scenic?220:720);state.x=bound(a,-354,354);state.z=bound(b,-415,290);redraw();
  }
  function info(p){
    picked=p;
    desc.replaceChildren(p?h('span',{},p.name_zh+'　'+Math.round(Math.hypot(hero.x-p.x,hero.z-p.z))+' m'):'拖曳移動，點標記可追蹤',
      p?btn('追蹤',()=>V.follow(p.id)):btn('主線',()=>V.follow('')));
  }
  for(const [id,n] of [['quest','委託與鍛造'],['stamp','郵戳'],['seam','採集']]) {
    const b=btn(n,()=>{mode=id;info(null); for(const e of filter.children)e.classList.toggle('sel',e===b);redraw();});
    filter.append(b); b.classList.toggle('sel',mode===id);
  }
  const pos=e=>{const r=c.getBoundingClientRect();return [(e.clientX-r.left)*N/r.width,(e.clientY-r.top)*N/r.height]};
  const touches=new Map(); let moved=false,start;
  const gap=()=>{const [a,b]=touches.values();return Math.max(1,Math.hypot(a[0]-b[0],a[1]-b[1]));};
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);start=pos(e);touches.set(e.pointerId,start);moved=touches.size>1;};
  c.onpointermove=e=>{
    const q=touches.get(e.pointerId); if(!q)return;
    const [a,b]=pos(e), two=touches.size>1, d=two?gap():0;
    if(!moved && Math.hypot(a-start[0],b-start[1])<12)return;
    moved=true; touches.set(e.pointerId,[a,b]);
    if(two)change(state.x,state.z,state.s*d/gap());
    else change(state.x+(q[0]-a)*state.side*state.s/N,state.z+(q[1]-b)*state.side*state.s/N/(bird?cos:1),state.s);
  };
  function release(e){
    touches.delete(e.pointerId);
    if(!touches.size && moved){clearTimeout(timer);redraw();}
  }
  c.onpointercancel=release;
  c.onpointerup=e=>{
    release(e);if(moved||scenic)return;
    const [a,b]=pos(e),dist=t=>Math.hypot(a-t.u,b-t.v),closest=hit.sort((x,y)=>dist(x)-dist(y))[0];
    const p=closest && dist(closest)<54?closest.p:null;
    info(p); if(p&&state.s>250)change(p.x,p.z,168);else redraw();
  };
  c.onwheel=e=>{e.preventDefault();change(state.x,state.z,state.s*(e.deltaY>0?1.2:.8));};
  info(null);redraw();
  return [h('div',{cls:'atlas'},sheet,h('div',{cls:'maptools'},views,filter,
    h('div',{cls:'zooms'},btn('－',()=>change(state.x,state.z,state.s*1.6)),btn('＋',()=>change(state.x,state.z,state.s/1.6)),btn('定位',()=>change(hero.x,hero.z,112)),btn('全景',()=>change(0,-82,692))),desc,
    h('div',{cls:'lg'},[['#4f9dbb','藍冰'],['#dbe6ec','白冰'],['#2c3a45','灰冰'],['#e0402f','目標']].map(([k,n])=>h('span',{},h('i',{style:'background:'+k}),n))),
    h('p',{},G.place==='field'?'目前追蹤　'+V.guide()[1]:'塔內請看小地圖，出塔後繼續追蹤。')))];
}
