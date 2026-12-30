// 滿閘廳的動態反射光。先取冰面與牆壁受光量，再把各塊漫反射能量投到三維格點。
// 只重算光源附近的格子。鏡面和一般材質共用同一份資料。
import * as T from 'three';
import {TAU} from './util.js';
export const volumeGLSL=`
uniform highp sampler3D echoField;
uniform float echoGain;
vec3 echoAt(vec3 p){
  vec3 uv=vec3(p.x/60.+.5,p.y/24.,p.z/60.+.5);
  return texture(echoField,clamp(uv,0.,1.)).rgb*echoGain;
}`;
export function afterlight(low){
  const n=low?12:24,h=low?5:10,data=new Uint8Array(n*n*h*4),raw=new Float32Array(data.length);
  const field=new T.Data3DTexture(data,n,h,n);
  field.format=T.RGBAFormat;field.type=T.UnsignedByteType;
  field.magFilter=field.minFilter=T.LinearFilter;field.needsUpdate=true;
  const u={echoField:{value:field},echoGain:{value:0}};
  const dx=60/n,dy=24/h;
  function bounce(x,y,z,strength,r,g,b){
    if(strength<.025)return;
    const cx=(x+30)/dx-.5,cy=y/dy-.5,cz=(z+30)/dx-.5;
    const left=Math.max(0,Math.ceil(cx-14/dx)),right=Math.min(n-1,cx+14/dx);
    const near=Math.max(0,Math.ceil(cz-14/dx)),far=Math.min(n-1,cz+14/dx);
    for(let k=near;k<=far;k++)for(let j=0;j<h;j++){
      const d=((k-cz)*dx)**2+((j-cy)*dy)**2;
      if(d>=196)continue;
      for(let i=left;i<=right;i++){
        const q=d+((i-cx)*dx)**2;if(q>=196)continue;
        const f=strength*(1-q/196)**2/(1+q*.048),a=((k*h+j)*n+i)*4;
        raw[a]+=f*r;raw[a+1]+=f*g;raw[a+2]+=f*b;
      }
    }
  }
  let age=1;
  return {u,reset(){data.fill(0);field.needsUpdate=true;u.echoGain.value=0;age=1;},
    step(dt,source,tint,cover,ages,heat){
      age+=dt;if(age<(low ? .10 : .05))return;
      const k=1-Math.exp(-age*12);age=0;raw.fill(0);
      const {x,y,z,w}=source;
      // 對每根方向射線找到第一處落點，用木材、冰與銅牆各自的反射色。
      if(w>.01){
        bounce(x,.1,z,w*2.15/(1+y*.26),tint.r*.56,tint.g*.86,tint.b);
        for(let j=0;j<12;j++){
          const angle=j*TAU/12,c=Math.cos(angle),s=Math.sin(angle),p=x*c+z*s;
          const wall=Math.sqrt(Math.max(0,p*p+27*27-x*x-z*z))-p;
          const block=cover[Math.floor(j*cover.length/12)]*.25;
          const d=Math.min(block,wall);if(d>20||d<=0)continue;
          const wood=block<wall;
          bounce(x+c*d,wood?1.8:y,z+s*d,w*1.65/(1+.047*d*d),tint.r,tint.g*.78,tint.b*(wood ? .38 : .78));
        }
      }
      for(let i=0;i<10;i++){
        const a=(i+.5)*TAU/10,t=ages[i],x=Math.sin(a)*25,z=Math.cos(a)*25;
        const glow=t<0 ? .35 : .13+1.85*Math.exp(-2.1*t);
        bounce(x,9,z,glow,.25+heat*.77,.57-.26*heat,1-.89*heat);
        if(t>=0&&t<2)bounce(x*.91,Math.max(0,8-5*t*t),z*.91,1.6*(1-t*.5),.36,.82,1);
      }
      for(let i=0;i<raw.length;i+=4)for(let j=i;j<i+3;j++){
        data[j]=Math.round(data[j]+(Math.min(255,raw[j]*112)-data[j])*k);
      }
      field.needsUpdate=true;u.echoGain.value=1.65;
    }};
}
