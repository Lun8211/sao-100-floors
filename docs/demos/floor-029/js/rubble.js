// 崩落：換階段、撞船與終場時，石塊從閘井掉下來，落地彈跳後碎掉。只有畫面，不造成傷害。
import * as T from 'three';
import {rng,TAU} from './util.js';
export function rubble(H){
  const low=H.W.q.low,n=low?70:200,r=rng(2961),base=new T.IcosahedronGeometry(1,0),p=base.attributes.position;
  const seen=new Map();for(let i=0;i<p.count;i++){const k=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(2)).join();if(!seen.has(k))seen.set(k,.62+r()*.55);const s=seen.get(k);p.setXYZ(i,p.getX(i)*s,p.getY(i)*s*.8,p.getZ(i)*s);}
  const g=new T.InstancedBufferGeometry();g.setAttribute('position',p);const a=[],b=[];for(let i=0;i<n;i++){const d=6+Math.sqrt(r())*18.5;a.push(r()*TAU,d,26+r()*22,.12+r()*r()*.75);b.push(r(),r(),r()*1.1,r());}
  g.setAttribute('a',new T.InstancedBufferAttribute(new Float32Array(a),4));g.setAttribute('b',new T.InstancedBufferAttribute(new Float32Array(b),4));g.instanceCount=n;
  const u={age:{value:-1},power:{value:1},heat:H.grand.u.heat,turn:{value:0}};
  const m=new T.Mesh(g,new T.ShaderMaterial({uniforms:u,vertexShader:`attribute vec4 a,b;uniform float age,power,turn;varying vec3 w;varying float s;
    vec3 roll(vec3 p,float x,float y){p.xz=mat2(cos(x),sin(x),-sin(x),cos(x))*p.xz;p.yz=mat2(cos(y),sin(y),-sin(y),cos(y))*p.yz;return p;}
    void main(){float t=age-b.z,ang=a.x+turn;s=b.x;float keep=step(b.w,power);float T1=sqrt(max(0.,a.z)*2./16.);float y,f=0.;
      if(t<T1)y=a.z-8.*t*t;else{f=t-T1;float v=5.2*(.5+b.y);y=v*f-8.*f*f;float t2=v/8.;if(f>t2){float q=f-t2;y=max(0.,v*.36*q-8.*q*q);}}
      float life=smoothstep(0.,.2,t)*(1.-smoothstep(1.3+b.x,2.2+b.x,f))*keep;vec3 c=vec3(sin(ang)*(a.y+f*1.2),max(0.,y)+a.w*.35,cos(ang)*(a.y+f*1.2));
      float spin=min(t,T1+.9);w=c+roll(position*a.w*life,spin*(2.+4.*b.x),spin*(1.+5.*b.y));gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(w,1.);}`,
    fragmentShader:`uniform float heat;varying vec3 w;varying float s;void main(){vec3 n=normalize(cross(dFdx(w),dFdy(w))),v=normalize(cameraPosition-w);float f=pow(1.-abs(dot(n,v)),3.);
      vec3 c=mix(vec3(.10,.13,.18),vec3(.24,.27,.32),s)*(.35+.9*max(0.,n.y)+.45*max(0.,dot(n,normalize(vec3(-w.x,2.,-w.z)))));c+=mix(vec3(.10,.26,.46),vec3(.72,.32,.10),heat)*f;gl_FragColor=vec4(c,1.);}`}));
  m.frustumCulled=false;m.renderOrder=0;H.g.add(m);
  return {mesh:m,u,fire(power=1){if(u.age.value>=0&&u.age.value<1.2)return;u.age.value=0;u.power.value=power;u.turn.value+=2.1;},hide(){u.age.value=-1;m.visible=false;},
    step(dt){if(u.age.value>=0){u.age.value+=dt;if(u.age.value>7)u.age.value=-1;}m.visible=u.age.value>=0;}};
}
