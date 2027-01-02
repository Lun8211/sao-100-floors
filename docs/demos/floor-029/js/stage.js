// 王房觀賞的分鏡與打光。只在觀賞模式使用，實戰的鏡頭和燈光不受影響。
// 取景：每一格用骨架算出頭冠、嘴、雙角（全身鏡再加背、臀、腳）的位置，視角不夠就放寬，直式橫式都不會切到頭。
// 光環：標成 halo 的鏡位會挪到「彩窗—王—鏡頭」同一直線上，窗心剛好在牠背後。
import * as T from 'three';
import {smooth} from './util.js';
// 大潮舵的位置：中心、半徑、往前傾的角度（場景 grandeur.js 也用這組）
export const HELM={x:0,y:15.2,z:-22.6,r:8.6,lean:.40};
const V=()=>new T.Vector3(),TAU=Math.PI*2,lerp=(a,b,k)=>a+(b-a)*k;
// 開始秒數、標題、取景（head 頭、body 全身、hall 場景）、[角度, 距離, 機高]×2、視角、選項
// 角度以牠的正面為 0。lift 是主體在畫面中往下放多少，dark 是遠處壓暗的程度
const shots=[
 [0,'滿閘廳','open',[1.9,1.0,13.5],[.7,1.5,8.5],46,{dark:.5}],
 [2.1,'','body',[.10,15.5,3.4],[0,13.4,2.9],38,{halo:1,dark:.6,lift:.22}],
 [3.12,'負舟霜犎・洛德倫','head',[-.34,9.8,5.6],[-.16,8.8,4.9],38,{dark:.7}],
 [4.30,'','body',[.45,11.5,.7],[.62,14.5,2.6],40,{dark:.5}],
 [5.65,'沉錨迴旋','head',[-.70,8.0,1.7],[-.50,8.6,2.0],36,{dark:.8}],
 [6.90,'','body',[.3,6.5,17],[.9,5.0,19],44,{dark:.35,rate:9}],
 [9.0,'橫角掃','head',[.10,9.0,1.6],[-.05,7.6,1.4],36,{dark:.8,rate:14}],
 [10.15,'','body',[-.45,11.5,1.2],[-.80,13.5,2.0],42,{dark:.5}],
 [11.65,'船殼剝落','body',[2.45,10.5,1.6],[2.1,12,3.0],42,{dark:.6}],
 [13.15,'','body',[.08,13.4,3.0],[0,16.2,3.5],36,{halo:1,dark:.65,lift:.24}],
 [15.35,'裂冰重踏','head',[-.62,8.8,4.2],[-.46,8.2,3.4],36,{dark:.8}],
 [16.36,'','body',[-.30,11.5,2.8],[-.1,12,11],44,{dark:.4,rate:9}],
 [18.25,'最後一艘船','body',[.75,12.5,1.0],[.60,12.5,1.5],40,{dark:.6,rate:12}],
 [19.65,'','head',[.62,8.4,4.6],[.50,7.4,4.2],35,{dark:.85}],
 [20.7,'','body',[.10,16.5,1.5],[0,21,2.2],46,{halo:1,dark:.6,lift:.56,rate:14}],
 [22.82,'斷纜奔襲','head',[-.40,8.6,1.4],[-.24,7.4,1.1],35,{dark:.8}],
 [24.52,'','body',[-.72,13,1.0],[-.95,14.5,1.6],42,{dark:.5,rate:22}],
 [26.05,'繫索斷裂','body',[-1.45,13.5,2.6],[-1.05,17,1.8],46,{dark:.4}],
 [29.5,'最後一渡','body',[-.8,12.5,1.2],[-1.15,15.5,2.4],40,{dark:.65}],
 [32.4,'歸航','home',[0,6.6,1.8],[0,9.4,5.2],50,{dark:.35,glow:.75,expose:.72}],
 [35]
];
export const cuts=shots.map(s=>s[0]);
const crest=[0,1.75,.15],muzzle=[0,-.45,1.85],horn=[1.8,.05,1.35];
const pts=Array.from({length:12},V),mid=V(),lo=V(),hi=V(),eye=V(),rose=V(),cs=V(),side=V(),inv=new T.Matrix4();
function gather(b,kind,wide){
  const m=b.b.Head.matrixWorld,s=Math.sin(b.yaw),c=Math.cos(b.yaw);
  pts[0].set(...crest).applyMatrix4(m);pts[1].set(...muzzle).applyMatrix4(m);
  pts[2].set(horn[0],horn[1],horn[2]).applyMatrix4(m);pts[3].set(-horn[0],horn[1],horn[2]).applyMatrix4(m);
  if(kind==='head')return 4;
  let n=4;for(const [z,x,y] of [[-4.9,0,2.4],[-3.4,0,3.9],[-.6,0,5.1],[-3.4,1.1,0],[2.6,1.2,0],[2.6,-1.2,0]])pts[n++].set(b.p.x+s*z+c*x,b.p.y+y,b.p.z+c*z-s*x);
  return n;
}
// 觀賞開始時記住原本的燈，離開時還原
export class Stage {
  constructor(g){
    this.g=g;this.H=g.lockh;this.lights=this.H.lights.slice(0,3);
    this.keep=this.lights.map(l=>({p:l.position.clone(),c:l.color.clone(),i:l.intensity}));this.u=g.cine?.u;
    this.cone=g.lockh.coneC?.value.clone();this.base=this.u&&{exposure:this.u.exposure.value,haze:this.u.haze.value,bloom:this.u.bloom.value};this.focus=V();this.reset();
  }
  reset(){this.shot=-1;this.last=0;this.lens=0;}
  done(){
    this.lights.forEach((l,i)=>{const k=this.keep[i];l.position.copy(k.p);l.color.copy(k.c);l.intensity=k.i;});
    if(this.cone)this.g.lockh.coneC.value.copy(this.cone);
    if(this.u){for(const k in this.base)this.u[k].value=this.base[k];this.u.stage.value=0;}
  }
  frame(t){
    const g=this.g,b=g.boss,c=g.camera,calm=g.ui.set.calm,i=Math.max(0,shots.findIndex(s=>s[0]>t)-1);
    const [start,name,kind,from,to,fov,o]=shots[i],end=shots[i+1][0],cut=i!==this.shot,dt=Math.max(0,t-this.last);this.last=t;
    if(cut){this.shot=i;this.yaw=b.yaw;this.off=o.halo?this.halo(b,from[0]):0;if(kind==='hall')this.yaw=this.hallYaw??b.yaw;else this.hallYaw=b.yaw;}
    const k=calm?.5:smooth(0,1,(t-start)/(end-start)),a=this.yaw+this.off+lerp(from[0],to[0],k),y=lerp(from[2],to[2],k);let d=lerp(from[1],to[1],k);
    if(kind==='open'||kind==='home'){this.view(kind,k,from,to,fov,o,cut);this.light(t,o);return {name,start,end,label:name};}
    const wide=c.aspect<1?1.2*Math.max(1,.5625/c.aspect):1;d*=wide;
    b.root.updateMatrixWorld(true);const n=gather(b,kind,c.aspect>1);lo.copy(pts[0]);hi.copy(pts[0]);for(let j=1;j<n;j++){lo.min(pts[j]);hi.max(pts[j]);}
    mid.addVectors(lo,hi).multiplyScalar(.5);if(kind==='hall'){mid.set(b.p.x*.92,1.5,b.p.z*.92);}
    if(cut)this.focus.copy(mid);else this.focus.lerp(mid,1-Math.exp(-(o.rate||(kind==='head'?8:kind==='hall'?1.6:5))*dt));const f=this.focus;
    // 頭部鏡繞著頭轉，全身鏡繞著身體轉
    const px=kind==='body'?b.p.x:f.x,pz=kind==='body'?b.p.z:f.z;eye.set(px+Math.sin(a)*d,y,pz+Math.cos(a)*d);
    const R=24.2,r=Math.hypot(eye.x,eye.z);if(r>R){eye.x*=R/r;eye.z*=R/r;}
    // 落蹄、撞擊時的震動
    const j=calm?0:Math.max(0,...[4.33,7.7,13.85,16.42,21.85,25.87,31.3].map(s=>t<s?0:Math.exp(-7*(t-s))));
    c.position.set(eye.x+.05*j*Math.sin(71*t),eye.y+.15*j*Math.sin(92*t),eye.z);
    const dist=Math.max(1,c.position.distanceTo(f)),half=Math.tan(fov*Math.PI/360),lift=(o.lift||0)*half*dist;
    c.lookAt(f.x,f.y+lift,f.z);c.updateMatrixWorld();inv.copy(c.matrixWorld).invert();
    // 需要多大的視角，才能把所有點放進安全框
    let need=half;if(kind!=='hall')for(let q=0;q<n;q++){cs.copy(pts[q]).applyMatrix4(inv);const z=Math.max(.8,-cs.z);need=Math.max(need,Math.abs(cs.y)/z/.86,Math.abs(cs.x)/z/.88/c.aspect);}
    else need=Math.max(need,.34/c.aspect);
    if(o.halo&&c.aspect>1){cs.copy(rose).applyMatrix4(inv);need=Math.max(need,cs.y/Math.max(1,-cs.z)/.92);}
    need=Math.min(need,.95);this.lens=cut?need:Math.max(need,lerp(this.lens,need,1-Math.exp(-2.5*dt)));
    const angle=Math.atan(this.lens)*360/Math.PI;if(Math.abs(c.fov-angle)>.001){c.fov=angle;c.updateProjectionMatrix();}
    b.U.uRk.value*=1.65; // 觀賞時毛尖的輪廓光加強
    this.light(t,o);return {name,start,end,label:name};
  }
  // 看場景的鏡位：開場抬頭看大潮舵再降到牠身上；結尾燈船往舵輪的方向歸航
  view(kind,k,from,to,fov,o,cut){
    const b=this.g.boss,c=this.g.camera,at=j=>lerp(from[j],to[j],k),f=this.focus;
    if(kind==='open'){eye.set(at(0),at(1),at(2));const u=smooth(0,.62,k),v=smooth(.62,1,k);f.set(HELM.x*k,lerp(lerp(62,16,u),6.4,v),lerp(lerp(-13,HELM.z,u),b.p.z,v));}
    else{if(cut)this.port=b.p.clone();const p=this.port,x=-.22,z=1,l=Math.hypot(x,z);eye.set(p.x+x/l*at(1),at(2),p.z+z/l*at(1));const r=Math.hypot(eye.x,eye.z);if(r>23.4){eye.x*=23.4/r;eye.z*=23.4/r;}
      f.set(lerp(p.x,HELM.x,.62),lerp(4.2,7.4,k),lerp(p.z,HELM.z,.62));}
    c.position.copy(eye);c.lookAt(f);const w=fov*(c.aspect<1?1.16:1);if(Math.abs(c.fov-w)>.001){c.fov=w;c.updateProjectionMatrix();}c.updateMatrixWorld();this.lens=Math.tan(w*Math.PI/360);
  }
  // 找離想要的角度最近的一扇彩窗，回傳要多轉幾度
  halo(b,want){
    // 大潮舵就在正後方附近時，優先讓整座舵輪當背景
    {const a=Math.atan2(b.p.x-HELM.x,b.p.z-HELM.z)-b.yaw-want,e=Math.atan2(Math.sin(a),Math.cos(a));if(Math.abs(e)<.75){rose.set(HELM.x,HELM.y+4.5,HELM.z);return e;}}
    let best=0,diff=9;for(let i=1;i<20;i+=2){const w=i*TAU/20,x=26.4*Math.sin(w),z=26.4*Math.cos(w),a=Math.atan2(b.p.x-x,b.p.z-z)-b.yaw-want,e=Math.atan2(Math.sin(a),Math.cos(a));if(Math.abs(e)<diff){diff=Math.abs(e);best=e;rose.set(x,16.6,z);}}
    return best;
  }
  // 三盞現成的燈：頂燈移到牠背後上方，兩盞暖燈各自從左後、右後勾出輪廓
  light(t,o){
    const g=this.g,b=g.boss,c=g.camera,hot=b.U.uHot.value,gone=b.U.uDis.value,[top,l,r]=this.lights;
    side.set(b.p.x-c.position.x,0,b.p.z-c.position.z).normalize();const sx=-side.z,sz=side.x,put=(q,back,s,h)=>q.position.set(b.p.x+side.x*back+sx*s,h,b.p.z+side.z*back+sz*s);
    put(top,6,-2.5,13);top.color.setRGB(lerp(.62,1,hot),lerp(.82,.72,hot),lerp(1,.46,hot));top.intensity=lerp(330,250,hot)*(1-.6*gone);
    put(l,5,7,4.6);l.color.setRGB(lerp(.35,1,hot),lerp(.78,.42,hot),lerp(1,.14,hot));l.intensity=lerp(165,215,hot)*(1-.7*gone);
    put(r,5,-7,3.4);r.color.setRGB(1,lerp(.62,.55,hot),lerp(.30,.2,hot));r.intensity=lerp(120,170,hot)*(1-.5*gone);
    // 中央光柱退到背景，黑的地方才黑得下去
    if(this.cone)this.g.lockh.coneC.value.copy(this.cone).multiplyScalar(.22);
    if(!this.u)return;const u=this.u;u.stage.value=o.dark;u.exposure.value=this.base.exposure*(o.expose||1.02);u.haze.value=this.base.haze*.35;u.bloom.value=this.base.bloom*(o.glow||1.7);
  }
}
