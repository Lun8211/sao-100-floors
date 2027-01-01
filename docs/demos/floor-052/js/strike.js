// 鐵頷的招式特效：獠牙與秤鏈的拖影、重踏翻起的磚刺、落地與撞擊的粉浪。
// 特效本體在 vendor/vfx/burst.js（00GameDevs VFX Library，MIT）。這裡只決定何時出現、多大、什麼顏色。
// 純畫面：不影響傷害、判定與預警。範圍都收在各招原本的判定圈內。
import * as T from 'three';
import {createBaseEffect,createWeaponSmearEffect} from '../vendor/vfx/burst.js';
import {lerp,wrapA} from './util.js';
const ICE={id:'ice-shatter',variant:3,seed:146992,color:'#b8e5ff',maxParticles:768};
const DUST={id:'shockwave',variant:2,seed:137805,color:'#d6ebf7',maxParticles:512};
const burst=s=>({kind:3,duration:2.8,burst:true,renderStyle:'toon',lifecycle:{start:.28,end:1.26},quantity:s.variant===3?{default:9}:undefined,...s});
const COLD='#ffcf7a',HOT='#ff7a34',V=()=>new T.Vector3(),A=V(),B=V();
const tusk=[[1.40,-.32,1.43],[-1.40,-.32,1.43]];
// 拖影：把刀身兩端掛在一個空節點上，慢格時沿弧線補點，轉再快也不會變成折線
class Smear{
  constructor(parent){
    this.o=new T.Object3D();this.fx=createWeaponSmearEffect(T,{id:'weapon-smear',color:COLD},{speed:.42,detail:1.5,density:.9});
    parent.add(this.o,this.fx.group);this.on=false;this.root=V();this.tip=V();this.ro=V();this.to=V();
  }
  place(r,t){this.o.position.copy(r);this.o.scale.setScalar(Math.max(.01,r.distanceTo(t)));this.o.lookAt(t);}
  step(dt,c,on,hot){
    const {fx}=this;
    if(on&&!this.on){this.place(this.root,this.tip);fx.attachWeapon(this.o,{base:[0,0,0],tip:[0,0,1]});this.ro.copy(this.root);this.to.copy(this.tip);fx.setOptions({color:hot?HOT:COLD});this.fx.group.children[0].material.uniforms.uColor.value.multiplyScalar(2.6);}
    if(!on&&this.on)fx.stop();
    this.on=on;if(on)this.used=true;if(!this.used)return;
    if(!on&&fx.finished){fx.group.visible=this.used=false;return;}
    const n=on?Math.min(6,Math.max(1,Math.ceil(dt*75))):1;
    for(let i=1;i<=n;i++){if(on)this.place(arc(this.ro,this.root,c,i/n,A),arc(this.to,this.tip,c,i/n,B));fx.update(dt/n);}
    this.ro.copy(this.root);this.to.copy(this.tip);
  }
}
// 以鐵頷為圓心，在兩點之間沿弧線取點
function arc(p,q,c,k,out){
  const a=Math.atan2(p.x-c.x,p.z-c.z),b=Math.atan2(q.x-c.x,q.z-c.z),r=lerp(Math.hypot(p.x-c.x,p.z-c.z),Math.hypot(q.x-c.x,q.z-c.z),k),w=a+wrapA(b-a)*k;
  return out.set(c.x+Math.sin(w)*r,lerp(p.y,q.y,k),c.z+Math.cos(w)*r);
}
export class Strike{
  constructor(H,low){
    this.g=new T.Group();H.g.add(this.g);this.low=low;
    const make=(spec,o)=>{const fx=createBaseEffect(burst(spec),o);this.g.add(fx.group);return fx;};
    this.spikes=make(ICE,{density:low?.2:.45,detail:1});
    this.dusts=[0,1].map(()=>make(DUST,{density:low?.2:.4,detail:.8}));this.turn=0;
    this.smears=[0,1,2].map(()=>new Smear(this.g));this.live=new Set();
    this.fresh=true; // 開場彩排會畫到這一組，先把著色器編好；開打第一格才收起來
  }
  play(fx,p,scale,speed,color){
    fx.reset();fx.setOptions({speed,color});const g=fx.group;g.position.set(p.x,(p.y||0)+1.36*scale,p.z);g.scale.setScalar(scale);g.rotation.y=p.x*2+p.z;g.visible=true;this.live.add(fx);
  }
  // r 是特效在地上的半徑（公尺）
  ice(p,r,hot){this.play(this.spikes,p,r/3.2,1.45,hot?'#ffae6a':'#e8cfa4');}
  dust(p,r,hot){this.play(this.dusts[this.turn^=1],p,r/3.2,1.7,hot?'#f0c79a':'#efe0c2');}
  update(b,dt){
    if(this.fresh)this.clear();
    for(const fx of this.live){fx.update(dt);if(fx.finished){fx.group.visible=false;this.live.delete(fx);}}
    const hot=b.phase===3,m=b.b.Jaw.matrixWorld,W=.82/(hot?1.25:b.phase===2?1.08:1),swing=b.st==='scp'&&b.t>W-.06&&b.t<W+.46,run=b.st==='chg'&&b.t>1.35/(hot?1.25:b.phase===2?1.08:1);
    tusk.forEach((h,i)=>{const s=this.smears[i];s.tip.set(...h).applyMatrix4(m);s.root.set(h[0]*.35,h[1]-.2,h[2]*.35).applyMatrix4(m);s.step(dt,b.p,swing||run,hot);});
    // 秤鏈甩成一圈：外緣貼著判定圈
    const s=this.smears[2],spin=b.st==='chn'&&(b.spin||0)>.75,a=b.yaw+.5,at=(r,y,o)=>o.set(b.p.x+Math.sin(a)*r,y,b.p.z+Math.cos(a)*r);at(11.7,1.1,s.tip);at(7.2,1.5,s.root);s.step(dt,b.p,spin,hot);
    // 依王的狀態放出爆發
    const hit=k=>b.once[k]&&!this.done?.[k];if(this.st!==b.st||b.t<this.last)this.done={};this.st=b.st;this.last=b.t;const go=(k,f)=>{if(hit(k)){this.done[k]=1;f();}};
    if(b.st==='stm')go('h',()=>{const x=b.p.x+Math.sin(b.yaw)*3.6,z=b.p.z+Math.cos(b.yaw)*3.6;this.ice({x,z},6,hot);});
    if(b.st==='intro')go('st',()=>this.dust({x:b.p.x+Math.sin(b.yaw)*3.4,z:b.p.z+Math.cos(b.yaw)*3.4},6.4));
    if(b.st==='shift')go('sl',()=>{this.ice(b.p,8.4,hot);this.dust(b.p,9.6,hot);});
    if((b.st==='pin'||b.st==='stun')&&b.t<.3&&!this.done.k){this.done.k=1;this.dust(b.jaw,6,hot);}
    if(b.st==='dead'&&b.t>.9&&!this.done.k){this.done.k=1;this.dust(b.p,6,hot);}
  }
  clear(){this.fresh=false;for(const fx of [this.spikes,...this.dusts])fx.group.visible=false;this.live.clear();for(const s of this.smears){s.fx.stop();s.fx.group.visible=s.on=s.used=false;}}
}
