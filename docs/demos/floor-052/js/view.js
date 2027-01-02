// 王房觀賞的分鏡與打光。只在觀賞模式使用，實戰的鏡頭和燈光不受影響。
// 取景：每一格用骨架算出頭盔、下顎（全身鏡再加背、臀、腳）的位置，視角不夠就放寬，直式橫式都不會切到頭。
// halo 鏡位會挪到「秤面—王—鏡頭」同一直線上，日麥大輪剛好在牠背後。
import * as T from 'three';
import {smooth} from './util.js';
// 日麥大輪的位置：中心、半徑、往前傾的角度（場景 grandeur.js 也用這組）
export const HELM={x:0,y:15.8,z:-23.3,r:8.6,lean:.16};
const V=()=>new T.Vector3(),TAU=Math.PI*2,lerp=(a,b,k)=>a+(b-a)*k;
// 開始秒數、標題、取景（open 開場、head 頭、body 全身、end 歸零）、[角度, 距離, 機高]×2、視角、選項
// 角度以牠的正面為 0。lift 是主體在畫面中往下放多少，dark 是遠處壓暗的程度
const shots=[
 [0,'大秤房','open',[1.9,1.0,15.5],[.6,1.5,6.5],46,{dark:.45}],
 [2.3,'','body',[.10,16,3.2],[0,13.6,2.7],38,{halo:1,dark:.55,lift:.24}],
 [3.5,'司秤獸・鐵頷','head',[-.95,9.6,5.6],[-.72,8.4,4.6],38,{dark:.7}],
 [4.52,'','body',[.45,12,.8],[.62,14.5,2.4],40,{dark:.5}],
 [5.6,'頷剷','head',[.62,8.6,1.3],[.30,8.0,1.8],36,{dark:.8,rate:14}],
 [6.75,'','body',[-.30,13.5,1.2],[-.62,14.5,2.0],42,{dark:.5}],
 [7.7,'秤鏈迴旋','head',[-.72,9.0,1.7],[-.55,9.4,2.2],36,{dark:.75}],
 [8.75,'','body',[.3,7,18],[1.0,5.5,20],46,{dark:.3,rate:9}],
 [10.65,'麥粉遮秤','body',[2.4,12,1.7],[2.1,13,2.8],42,{dark:.6}],
 [12.0,'千糧成衡','body',[.06,14.5,2.6],[0,17,3.4],38,{halo:1,dark:.6,lift:.26}],
 [13.9,'落砝碼','head',[-.55,9.2,4.2],[-.38,8.6,3.6],36,{dark:.75}],
 [15.0,'','body',[.55,15,9.5],[.8,16,5.5],46,{dark:.4}],
 [17,'裂磚重踏','body',[-.72,12.5,1.0],[-.50,11.5,1.4],40,{dark:.65}],
 [18.02,'','body',[-.25,12.5,3.0],[-.05,13,11],44,{dark:.4,rate:9}],
 [19.6,'重斗擺盪','head',[.62,8.8,4.0],[.46,7.8,3.4],35,{dark:.85}],
 [20.75,'','body',[.10,16,1.7],[0,20.5,2.4],46,{halo:1,dark:.6,lift:.54,rate:14}],
 [22.85,'引向輕側','head',[-.42,8.8,1.6],[-.26,7.8,1.3],35,{dark:.8}],
 [24.1,'','body',[-.80,13.5,1.0],[-1.0,15,1.6],42,{dark:.5,rate:22}],
 [25.9,'鏈緊，攻頸扣','body',[-1.45,13,2.4],[-1.0,16,1.8],44,{dark:.4}],
 [27.9,'','body',[.95,10.5,1.5],[.62,9.6,2.1],34,{dark:.75}],
 [29.7,'歸零','body',[-.85,12.5,1.4],[-1.15,14.5,2.2],40,{dark:.6}],
 [31.7,'','end',[-1.14,14,2,2.4,1],[0,22,9,5.4,0],50,{dark:.25,glow:1.1,expose:.94}],
 [35]
];
export const cuts=shots.map(s=>s[0]);
const crest=[0,1.0,.15],muzzle=[0,-.75,1.95],tusk=[1.4,-.32,1.43],spine=[[-4.6,0,1.6],[-3.4,0,3.2],[-.2,0,4.5],[1.6,0,5.0],[-3.4,1.6,0],[2.6,1.8,0],[2.6,-1.8,0]];
const pts=Array.from({length:14},V),mid=V(),lo=V(),hi=V(),eye=V(),rose=V(),cs=V(),side=V(),inv=new T.Matrix4();
function gather(b,kind,wide){
  const s=Math.sin(b.yaw),c=Math.cos(b.yaw),at=(p,z,x,y)=>p.set(b.p.x+s*z+c*x,b.p.y+y,b.p.z+c*z-s*x);
  if(b.b?.Head&&b.b.Jaw){const h=b.b.Head.matrixWorld,j=b.b.Jaw.matrixWorld;pts[0].set(...crest).applyMatrix4(h);pts[1].set(...muzzle).applyMatrix4(j);pts[2].set(...tusk).applyMatrix4(j);pts[3].set(-tusk[0],tusk[1],tusk[2]).applyMatrix4(j);}
  else{at(pts[0],3.6,0,5);at(pts[1],5.6,0,1.2);at(pts[2],5,1.5,1.6);at(pts[3],5,-1.5,1.6);}
  if(kind==='head')return 4;
  let n=4;for(const [z,x,y] of spine)at(pts[n++],z,x,y);
  return n;
}
export class View {
  constructor(g){
    this.g=g;const H=this.H=g.halls?.king,W=g.W;this.u=g.cine?.u;
    // 觀賞開始時記住原本的燈，離開時還原
    this.lights=(H?.lights&&W?.pool||[]).slice(0,3);this.keep=this.lights.map(l=>({p:l.position.clone(),c:l.color.clone(),i:l.intensity,d:l.distance}));
    this.base=this.u&&{exposure:this.u.exposure.value,haze:this.u.haze.value,bloom:this.u.bloom.value};this.focus=V();this.reset();
  }
  reset(){this.shot=-1;this.last=0;this.lens=0;}
  done(){
    this.lights.forEach((l,i)=>{const k=this.keep[i];l.position.copy(k.p);l.color.copy(k.c);l.intensity=k.i;l.distance=k.d;});
    if(this.H?.chainVeil)this.H.chainVeil.value=0;
    if(this.u){for(const k in this.base)this.u[k].value=this.base[k];this.u.stage.value=0;}
  }
  frame(b,t){
    const g=this.g,c=g.camera,calm=!g.ui.set.shake||g.ui.set.brief,i=Math.max(0,shots.findIndex(s=>s[0]>t)-1);
    const [start,,kind,from,to,fov,o]=shots[i],end=shots[i+1][0],cut=i!==this.shot,dt=Math.max(0,t-this.last);this.last=t;
    // 標題跟著招式走，同一招的後續鏡位沿用
    let j=i;while(!shots[j][1])j--;let e=i+1;while(shots[e][1]==='')e++;const info={name:shots[j][1],start:shots[j][0],end:shots[e][0]};
    if(cut){this.shot=i;this.yaw=b.yaw;this.off=o.halo?this.halo(b,from[0]):0;}
    const k=calm&&kind!=='end'?.5:smooth(0,1,(t-start)/(end-start)),a=this.yaw+this.off+lerp(from[0],to[0],k),y=lerp(from[2],to[2],k);
    if(kind==='open'||kind==='end'){this[kind](b,k,from,to,fov,t);this.light(b,o);return info;}
    const wide=c.aspect<1?1.2*Math.max(1,.5625/c.aspect):1,d=lerp(from[1],to[1],k)*wide;
    b.root?.updateMatrixWorld(true);const n=gather(b,kind,c.aspect>1);lo.copy(pts[0]);hi.copy(pts[0]);for(let q=1;q<n;q++){lo.min(pts[q]);hi.max(pts[q]);}
    mid.addVectors(lo,hi).multiplyScalar(.5);if(kind==='head')mid.y=Math.max(1.5,mid.y);
    if(cut)this.focus.copy(mid);else this.focus.lerp(mid,1-Math.exp(-(o.rate||(kind==='head'?8:5))*dt));const f=this.focus;
    const px=kind==='body'?b.p.x:f.x,pz=kind==='body'?b.p.z:f.z;eye.set(px+Math.sin(a)*d,y,pz+Math.cos(a)*d);
    const R=23.6,r=Math.hypot(eye.x,eye.z);if(r>R){eye.x*=R/r;eye.z*=R/r;}
    // 兩側的大秤斗會擋鏡頭：靠太近就往中間推
    if(y<14)for(const s of [-1,1]){const dx=eye.x-s*17,dz=eye.z,l=Math.hypot(dx,dz);if(l<6.4){eye.x=s*17+dx/(l||1)*6.4;eye.z=dz/(l||1)*6.4;}}
    // 落地、撞擊時的震動
    const q=calm?0:Math.max(0,...[4.46,6.6,12.87,18.08,21.84,25.9,31.9].map(s=>t<s?0:Math.exp(-7*(t-s))));
    c.position.set(eye.x+.05*q*Math.sin(71*t),eye.y+.15*q*Math.sin(92*t),eye.z);
    const dist=Math.max(1,c.position.distanceTo(f)),half=Math.tan(fov*Math.PI/360),lift=(o.lift||0)*half*dist;
    c.lookAt(f.x,f.y+lift,f.z);c.updateMatrixWorld();inv.copy(c.matrixWorld).invert();
    // 需要多大的視角，才能把所有點放進安全框
    let need=half;for(let q=0;q<n;q++){cs.copy(pts[q]).applyMatrix4(inv);const z=Math.max(.8,-cs.z);need=Math.max(need,Math.abs(cs.y)/z/.86,Math.abs(cs.x)/z/.88/c.aspect);}
    if(o.halo&&c.aspect>1){cs.copy(rose).applyMatrix4(inv);need=Math.max(need,cs.y/Math.max(1,-cs.z)/.92);}
    need=Math.min(need,.95);this.lens=cut?need:Math.max(need,lerp(this.lens,need,1-Math.exp(-2.5*dt)));
    this.zoom(Math.atan(this.lens)*360/Math.PI);this.light(b,o);return info;
  }
  zoom(v){const c=this.g.camera;if(Math.abs(c.fov-v)>.001){c.fov=v;c.updateProjectionMatrix();}}
  // 開場：抬頭看糧倉井，降到日麥大輪，再落到牠身上
  open(b,k,from,to,fov){
    const c=this.g.camera,f=this.focus,u=smooth(0,.62,k),v=smooth(.62,1,k);c.position.set(lerp(from[0],to[0],k),lerp(from[1],to[1],k),lerp(from[2],to[2],k));
    f.set(HELM.x*k,lerp(lerp(62,16,u),6.4,v),lerp(lerp(-13,HELM.z,u),b.p.z,v));c.lookAt(f);this.zoom(fov*(c.aspect<1?1.16:1));c.updateMatrixWorld();this.lens=Math.tan(c.fov*Math.PI/360);
  }
  // 歸零：退到場中央，讓九枚銅印排開（tally.js 以這個鏡位計算位置）
  end(b,k,from,to,fov,t){
    const c=this.g.camera,at=j=>lerp(from[j],to[j],k),angle=at(0),d=at(1)*Math.min(1.48,Math.max(1,.8/c.aspect)),reset=smooth(32,35,t);
    const x=(b.p.x+Math.sin(b.yaw)*at(4))*(1-reset),z=(b.p.z+Math.cos(b.yaw)*at(4))*(1-reset);
    c.position.set(x+Math.sin(angle)*d,at(2),z+Math.cos(angle)*d);const r=Math.min(1,23.6/Math.hypot(c.position.x,c.position.z));c.position.x*=r;c.position.z*=r;
    const reach=Math.hypot(c.position.x-x,c.position.z-z);this.zoom(Math.min(83,Math.atan(Math.max(.404,.31/Math.max(.38,c.aspect))*Math.max(1,d/Math.max(1,reach)))*360/Math.PI));c.lookAt(x,at(3),z);c.updateMatrixWorld();
  }
  // 大輪就在正後方附近時讓它當背景，否則找離想要的角度最近的一扇彩窗；回傳要多轉幾度
  halo(b,want){
    {const a=Math.atan2(b.p.x-HELM.x,b.p.z-HELM.z)-b.yaw-want,e=Math.atan2(Math.sin(a),Math.cos(a));if(Math.abs(e)<.75){rose.set(HELM.x,HELM.y+4.5,HELM.z);return e;}}
    let best=0,diff=9;for(let i=1;i<20;i++){if(i===10)continue;const w=i*TAU/20,x=25.8*Math.sin(w),z=25.8*Math.cos(w),a=Math.atan2(b.p.x-x,b.p.z-z)-b.yaw-want,e=Math.atan2(Math.sin(a),Math.cos(a));if(Math.abs(e)<diff){diff=Math.abs(e);best=e;rose.set(x,14,z);}}
    return best;
  }
  // 現成的燈移到牠身邊：一盞在背後上方，兩盞從左後、右後勾出輪廓
  light(b,o){
    if(this.H?.chainVeil)this.H.chainVeil.value=o.halo?Math.max(8.5,this.g.camera.position.distanceTo(b.p)-6.4):8.5;
    const c=this.g.camera,hot=b.phase===3?1:0,gone=b.st==='dead'?smooth(1,3.4,b.t):0;
    if(this.lights.length){
      side.set(b.p.x-c.position.x,0,b.p.z-c.position.z).normalize();const sx=-side.z,sz=side.x,set=[[5,7,4.8,[lerp(.55,1,hot),lerp(.80,.40,hot),lerp(1,.14,hot)],lerp(120,160,hot)],[5,-7,3.6,[1,.62,.26],lerp(105,120,hot)],[6,-2.5,12,[1,.80,.52],190]];
      this.lights.forEach((l,i)=>{const [back,s,h,k,p]=set[i];l.position.set(b.p.x+side.x*back+sx*s,h,b.p.z+side.z*back+sz*s);l.color.setRGB(...k);l.intensity=p*(1-.6*gone);l.distance=40;});
    }
    if(!this.u)return;const u=this.u;u.stage.value=o.dark;u.king.value.copy(b.p);u.exposure.value=this.base.exposure*(o.expose||1.02);u.haze.value=this.base.haze*.35;u.bloom.value=this.base.bloom*(o.glow||1.7);
  }
}
