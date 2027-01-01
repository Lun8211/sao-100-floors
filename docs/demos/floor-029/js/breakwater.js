import {flotilla} from './flotilla.js';
import {lanterns,topple} from './lantern.js';
import {setDawn} from './vault.js';
// 滿閘廳的吊船架、角上的霜冠與受壓冰脊。每組共用幾何，碎塊只改實例矩陣。
import * as T from 'three';
import {smooth,TAU} from './util.js';
const obj=new T.Object3D(),color=new T.Color();
const gold=0xae7743,iron=0x384454,wood=0x513727;
function batch(parent,geo,n,ice=false){
  const mat=new T.MeshStandardMaterial({roughness:ice ? .22 : .64,metalness:ice ? .08 : .27,flatShading:true});
  const m=new T.InstancedMesh(geo,mat,n);
  m.frustumCulled=false;m.count=0;parent.add(m);
  return m;
}
function put(m,c,x,y,z,w,h,d,ax=0,ay=0,az=0){
  obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.rotation.set(ax,ay,az);obj.updateMatrix();
  m.setMatrixAt(m.count,obj.matrix);m.setColorAt(m.count++,color.setHex(c));
}
function flush(m){
  m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;
}
export class Breakwater{
  constructor(b){
    this.b=b;this.group=new T.Group();b.H.g.add(this.group);
    this.fleet=flotilla(this.group,b.G.q.low);
    this.piers=batch(this.group,new T.BoxGeometry(),440);
    const stone=b.G.A.tex.cobble_d;
    if(stone?.isTexture)this.piers.material.map=stone;
    this.shards=batch(this.group,new T.OctahedronGeometry(),96,true);
    const crystal=new T.CylinderGeometry(.015,1,1,6,4),pos=crystal.attributes.position;
    const shades=[];
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i)+.5,v=.18+.82*y*y;
      pos.setZ(i,pos.getZ(i)-1.35*y*y);
      shades.push(v*.81,v*.93,v);
    }
    crystal.setAttribute('color',new T.Float32BufferAttribute(shades,3));
    crystal.computeVertexNormals();
    this.crown=batch(b.b.Head,crystal,24,true);
    this.crown.material.vertexColors=true;
    this.pieces=[];this.breaks=new Map();this.age=3;this.light=b.H.warm.map(l=>l.intensity);
    for(const w of b.H.wrecks){
      const a=Math.atan2(w.x,w.z),sn=Math.sin(a),cs=Math.cos(a);
      const add=(c,x,y,z,l,h,d,r=0)=>this.pieces.push({w,c,x:sn*(26+z)+cs*x,y,z:cs*(26+z)-sn*x,l,h,d,r,a});
      for(const s of [-1,1]){
        for(let i=0;i<5;i++){
          add(i%2?0x586777:0x657480,s*2,1.5+3*i,0,1.3,2.94,1.5);
          add(iron,s*2,2.84+3*i,0,1.49,.32,1.74);
          add(gold,s*2,2.72+3*i,-.9,.84,.14,.11);
          for(const q of [-1,1])add(iron,s*2+q*.54,1.5+3*i,-.77,.1,2.74,.12);
          add(wood,s*2,1.45+3*i,-.82,.34,2.6,.24);
        }
        add(iron,s*1.15,12,-.95,.42,4.36,.45,s*.51);
      }
      for(let i=0;i<5;i++)add(i%2?gold:iron,0,14.6+i*.37,0,6.8-i*.14,.36,2);
      add(gold,0,12.5,-.75,1.5,1.5,.34,Math.PI/4);
      add(iron,0,12.5,-1,1,1,.3,Math.PI/4);
    }
    this.wheels=lanterns(this.group,b);this.pierPose(0);
    this.piers.instanceMatrix.setUsage(T.DynamicDrawUsage);
    // 先建立顏色欄位，讓第一次卸甲及重踏沿用開場預熱的實例著色器。
    for(const m of [this.shards,this.crown])m.setColorAt(0,color.setHex(0xffffff));
  }
  pierPose(dt){
    const m=this.piers;
    // 每件木料固定一個槽。只更新正在傾倒的吊架，顏色僅載入一次。
    let first=Infinity,last=-1;
    if(!dt)m.count=0;
    for(const [w,t] of this.breaks)this.breaks.set(w,t+dt);
    this.pieces.forEach(({w,c,x,y,z,l,h,d,r,a},i)=>{
      const t=this.breaks.get(w)||0;
      if(!dt){put(m,c,x,y,z,l,h,d,0,a,r);return;}
      if(t<=0||t-dt>=4.1)return;
      first=Math.min(i,first);last=i;
      const q=topple(t,y,i);
      if(q.scale<=0){
        obj.matrix.makeScale(0,0,0);m.setMatrixAt(i,obj.matrix);return;
      }
      x+=-Math.sin(a)*q.reach+Math.cos(a)*q.side;
      z+=-Math.cos(a)*q.reach-Math.sin(a)*q.side;
      obj.position.set(x,q.y,z);obj.scale.set(l*q.scale,h*q.scale,d*q.scale);
      obj.rotation.set(-q.tilt,a+q.spin*.38,r+q.spin);obj.updateMatrix();m.setMatrixAt(i,obj.matrix);
    });
    if(!dt)flush(m);
    else if(last>=first){
      const buffer=m.instanceMatrix,prior=buffer.updateRanges[0];
      if(prior){
        first=Math.min(first,prior.start/16);
        last=Math.max(last,(prior.start+prior.count)/16-1);
        buffer.clearUpdateRanges();
      }
      buffer.addUpdateRange(first*16,(last-first+1)*16);
      m.instanceMatrix.needsUpdate=true;
    }
  }
  collapse(w){
    if(this.breaks.has(w))return;
    this.breaks.set(w,0);
    const g=this.b.G;
    g.snd.play('boom',w);g.fx.snow({x:w.x,y:4,z:w.z},28,7,2,5);
    this.wave(w,8);
  }
  wave(p,r){
    this.age=0;this.x=p.x;this.z=p.z;this.radius=r;
  }
  update(dt){
    const b=this.b,{t,st,phase,G}=b;
    for(const time of this.breaks.values())if(time<4.1){this.pierPose(dt);break;}
    const shift=st==='shift',hot=phase===3;
    if(st==='intro'&&t>.48&&b.hit('ridge'))this.wave(b.p,9);
    if(shift&&t>.35&&b.hit('snap'))G.snd.play('chain',b.p);
    if(shift&&t>1.12&&b.hit('tear')){
      G.snd.play('break',b.p);G.fx.chunk({...b.p,y:4},26,5,.48,6);
    }
    if(st==='dead'&&t>1.78&&b.hit('horn')){
      const p=b.b.Head.getWorldPosition(new T.Vector3());
      G.snd.play('crack',p);G.fx.chunk(p,25,4,.35,4);this.wave(p,8);
    }
    const pulse=shift?Math.pow(Math.sin(Math.PI*smooth(.05,2.3,t)),2):0;
    if(pulse>0||this.lit){
      this.lit=pulse>0;
      b.H.warm.forEach((l,i)=>l.intensity=this.light[i]+pulse*680);
    }
    setDawn(b.H,b.U.uHot.value,pulse);
    b.U.uRim.value.setHex(hot?0xffae50:0x83ddff);
    b.U.uRk.value=.54+pulse*3+(phase-1)*.39;
    b.U.uForm.value=phase===3?(shift?smooth(.85,2.15,t):1):0;
    b.U.uVein.value=(phase-1)*.34+pulse*1.7;
    const crest=this.crown,sz=(phase===1?0:shift&&phase===2?smooth(.6,1.55,t):1)*(st==='dead'?1-smooth(1.72,1.91,t):1);
    crest.visible=sz>0;
    if(sz>0){
      crest.count=0;
      for(const s of [-1,1])for(let i=0;i<8;i++){
        const f=i/7,k=sz*(.38+.48*Math.sin(Math.PI*f)+.24*Math.sin(i*5))*(hot?1.24:1);
        put(crest,i%3===0?0xb6e5f5:hot?0xe0ad6f:0x79c3ec,s*(.55+f*1.18),.55+.34*f+.25*k,.33+1.36*f,.17*k,1.16*k,.2*k,-.36-.18*Math.sin(i*3),.18*s,-s*(.27+f*.86));
      }
      crest.material.emissive.setHex(hot?0xab4917:0x3184ac).multiplyScalar(.24+pulse*.6);
      flush(crest);
    }
    const m=this.shards,u=this.age+=dt;
    const {u:fx,geo,n:total}=b.H.squall;
    // 實戰壓低盤面反光，讓冰況與紅色預警保持清晰。
    fx.dialLight.value+=((G.mode==='play' ? .48 : 1)-fx.dialLight.value)*(1-Math.exp(-7*dt));
    fx.clock.value+=dt;fx.center.value.copy(b.p);
    fx.impact.value.set(this.x||0,this.z||0,u,this.radius||0);
    fx.gust.value=st==='dead'?smooth(1,2,t)*(1-smooth(4,5,t)):Math.max(pulse,b.breach ? .83 : 0);
    fx.endAge.value=st==='dead'?Math.max(0,t-2.4):-1;
    fx.heat.value=b.U.uHot.value;fx.px.value=G.r.domElement.height;
    geo.setDrawRange(0,G.level>1||G.ui.set.calm?Math.floor(total*.42):total);
    if(st==='dead'&&t>2.1&&b.hit('vault')){
      for(const w of b.H.wrecks)if(!this.breaks.has(w))this.breaks.set(w,-.12*this.breaks.size);
      G.snd.play('break',b.p);G.shake(.55);
    }
    this.fleet.step(b);
    this.wheels.update(this.breaks,pulse);
    b.H.spill.step(this,dt,pulse);
    b.H.grand.step(dt,b,G.mode==='play');b.H.vessel.step(b,dt);b.H.surf.step(b,dt);b.H.shaft.step(dt,b.H.echoShake=(b.H.echoShake||0)*Math.exp(-.9*dt));
    if(st==='shift'&&t>2.2&&b.hit('rock')){b.H.rubble.fire(phase===3?1:.45);b.H.echoShake=1;}
    if(st==='stun'&&t<.2&&b.hit('rock')){b.H.rubble.fire(.55);b.H.echoShake=.7;}
    if(st==='dead'&&t>2.1&&b.hit('rock')){b.H.rubble.fire(1);b.H.echoShake=1;}
    b.H.rubble.step(dt);b.H.ruin.step(b,dt);
    b.H.windows.step(this.breaks,st==='dead'?t-2.1:-1);
    b.H.echo.step(dt,b.H.spill.u.spark29.value,b.H.spill.u.tint29.value,b.H.spill.a,b.H.windows.ages,b.U.uHot.value);
    m.visible=u<1.55;
    if(!m.visible)return;
    m.count=0;
    const n=G.q.low?48:96;
    for(let i=0;i<n;i++){
      const a=i*TAU/n,v=u-.09*(1+Math.cos(5*i)),k=Math.sin(Math.PI*smooth(0,1.34,v));
      if(k<.01)continue;
      const r=(.21+.79*smooth(0,.92,v))*this.radius*(.91+.1*Math.cos(7*i));
      const x=this.x+r*Math.sin(a),z=this.z+r*Math.cos(a);
      if(x*x+z*z>720)continue;
      put(m,i%3?0x95dcff:0xe3faff,x,-.25+.42*k,z,.27+.24*k,k*(.74+.65*Math.sin(i*29)),.34,.56,a,.33*Math.cos(i));
    }
    flush(m);
  }
  dispose(){
    this.b.H.vessel.hide();this.b.H.surf.hide();this.b.H.rubble.hide();this.b.H.ruin.reset();this.b.H.grand.fall(0);
    setDawn(this.b.H,0,0);this.b.H.squall.u.impact.value.set(0,0,4,0);this.b.H.squall.u.gust.value=0;
    this.b.H.windows.reset();this.b.H.echo.reset();this.b.H.spill.reset();this.fleet.dispose();this.wheels.dispose();this.group.removeFromParent();
    this.b.H.warm.forEach((l,i)=>l.intensity=this.light[i]);
    for(const m of [this.piers,this.shards,this.crown]){
      m.removeFromParent();m.dispose();m.geometry.dispose();m.material.dispose();
    }
  }
}
