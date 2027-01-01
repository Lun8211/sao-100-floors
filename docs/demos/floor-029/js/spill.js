// 將光源看出去的第一個遮擋距離寫成一圈。冰面查表，避免每個像素重算每一根支柱。
import * as T from 'three';
import {TAU} from './util.js';
export function cover(a,x,z,ox,oz,r){
  const dx=ox-x,dz=oz-z,dist=Math.hypot(dx,dz);
  if(dist<=r)return;
  const angle=Math.atan2(dz,dx),width=Math.asin(r/dist),unit=a.length/TAU;
  for(let j=Math.floor((angle-width)*unit);j<=(angle+width)*unit;j++){
    const d=(j+.5)/unit-angle,s=dist*Math.sin(d);
    if(Math.abs(s)>r)continue;
    const k=(j+a.length)%a.length;
    a[k]=Math.min(a[k],Math.round((dist*Math.cos(d)-Math.sqrt(r*r-s*s))*4));
  }
}
export function spill(H){
  const a=new Uint8Array(H.W.q.low?128:512),map=new T.DataTexture(a,a.length,1,T.RedFormat);
  a.fill(255);map.wrapS=T.RepeatWrapping;map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
  const lamp=H.light(0,4,0,0x62ddff,0,21),src=new T.Vector4(),hue=new T.Color();
  const u={occlusion29:{value:map},spark29:{value:src},tint29:{value:hue}};
  let age=1;
  return {u,a,reset(){lamp.intensity=0;src.w=0;age=1;},
    step(s,dt,pulse){
      const b=s.b,hot=b.U.uHot.value;
      const arc=b.st==='chn'&&b.ch,hit=Math.exp(-s.age*3.7),charge=b.st==='chg'&&b.once.go;
      const power=hit*1.54+pulse*1.35+(arc ? .6 : charge ? .74 : 0)+b.flash*.4;
      src.w=power;
      if(power<.01){lamp.intensity=0;src.w=0;age=1;return;}
      const p=arc?b.anc.position:b.p;
      let x=p.x,z=p.z,y=arc?1.9:4;
      if(hit>.12){x=s.x;z=s.z;y=2.4;}
      else if(!arc){x+=Math.sin(b.yaw)*3;z+=Math.cos(b.yaw)*3;}
      hue.setRGB(.12+hot*1.24,.67-.38*hot,1.19-hot*1.12);
      if(arc)hue.setRGB(1.35,.46,.09);
      lamp.color.copy(hue);lamp.position.set(x,y,z);lamp.intensity=power*58;
      src.set(x,y,z,power);
      age+=dt;if(age<.033)return;age=0;a.fill(255);
      for(const w of H.wrecks){
        if(!w.gone)cover(a,x,z,w.x,w.z,w.r);
        if(s.breaks.has(w))continue;
        const k=Math.atan2(w.x,w.z),sn=Math.sin(k),cs=Math.cos(k);
        for(const d of [-2,2])cover(a,x,z,26*sn+d*cs,26*cs-d*sn,.86);
      }
      if(b.alive)cover(a,x,z,b.p.x,b.p.z,1.85);
      map.needsUpdate=true;
    }};
}
