// 北岸八拱橋的冰瀑：舊水道漏下來的水在拱洞兩側結成冰柱，拱心留空，人和鹿橇照走。夜裡冰裡透出橋燈的暖光。一次繪製。
import * as T from 'three';
import {rng,TAU} from './util.js';
import {piers} from './outposts.js';
import {pathD} from './world.js';
const TM='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export function icefall(W){
  const low=W.q.low,r=rng(2977),P=[],N=[],K=[],seg=low?5:7,rows=low?9:16;
  // 一根冰柱：上粗、腰細、落地再攤開，表面有凝結的節
  const col=(x,z,top,bot,R,k)=>{const ph=r()*9,lean=(r()-.5)*.8,foot=bot<W.ground(x,z)+.6,ring=j=>{const t=j/rows,y=top+(bot-top)*t,w=R*(foot?.62+.5*Math.pow(Math.abs(t-.45)*1.8,2.2):Math.pow(1-t,.75)+.02)*(1+.16*Math.sin(t*19+ph)+.08*Math.sin(t*43+ph*2));return [x+lean*Math.sin(t*2.2),y,z,w];};
    for(let j=0;j<rows;j++){const a=ring(j),b=ring(j+1);for(let i=0;i<seg;i++){const q=[[a,i],[b,i],[b,i+1],[a,i],[b,i+1],[a,i+1]];for(const [c,n] of q){const u=n/seg*TAU+ph,f=1+.18*Math.sin(n*2.4+ph);P.push(c[0]+Math.sin(u)*c[3]*f,c[1],c[2]+Math.cos(u)*c[3]*f);N.push(Math.sin(u),0,Math.cos(u));K.push(k);}}}
    if(foot&&R>.7)W.col.circle(x,z,R*.9,9);};
  for(const [i,[x,z]] of piers.entries()){if(!i)continue;const cx=x-12,road=pathD(cx,z)<14;
    for(const side of [-1,1]){const n=low?5:8,g=r();for(let j=0;j<n;j++){const t=(j+.5)/n,u=side*(9.0-t*(road?2.0:4.6)),px=cx+u,arc=15+Math.sqrt(Math.max(0,10.4*10.4-u*u)),y=W.ground(px,z),drop=!road&&t<.62?1:.25+.5*r();for(const s of [-1,1])if(r()<.86)col(px+(r()-.5)*.5,z+s*(1.0+r()*1.3),arc+.6,drop>=1?y-.5:arc-(arc-y)*drop,(1.15-.65*t)*(.7+r()*.5),g);}}
    // 橋面兩側溢流結成的冰簾
    for(const s of [-1,1])for(let j=0;j<(low?7:15);j++){const u=(j+.5)/(low?7:15)*24-12,L=1.4+Math.pow(r(),2.2)*8.5;col(cx+u,z+s*2.75,29.9,29.9-L,.20+L*.045,r());}}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(P,3));geo.setAttribute('normal',new T.Float32BufferAttribute(N,3));geo.setAttribute('kin',new T.Float32BufferAttribute(K,1));
  const F=W.firm.u,m=new T.Mesh(geo,new T.ShaderMaterial({fog:false,uniforms:{uN:{value:W.noise},uT:W.su.uT,sun:F.sun,key:F.key,amb:F.amb,air:F.air,night:F.night,low:F.low},
    vertexShader:'attribute float kin;varying vec3 n,w;varying float k;void main(){k=kin;n=normal;w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader:`varying vec3 n,w;varying float k;uniform sampler2D uN;uniform vec3 sun,key,amb,air;uniform float uT,night,low;
    void main(){vec2 q=vec2((w.x+w.z)*.35,w.y*.045);float a=texture2D(uN,q).r,b=texture2D(uN,q*vec2(4.,2.6)).a;vec3 N=normalize(n+vec3(a-.5,(b-.5)*.8,b-.5)*1.3),v=normalize(cameraPosition-w);float f=pow(1.-max(0.,dot(N,v)),3.),d=max(0.,dot(N,sun)),thru=pow(max(0.,dot(-v,sun)),3.);
      vec3 deep=mix(vec3(.05,.20,.30),vec3(.36,.56,.64),smoothstep(.25,.75,a)),c=mix(deep,vec3(.80,.90,.94),smoothstep(.55,.85,b)*.6+f*.45)*(amb*1.05+key*(.18+.62*d));
      c+=key*vec3(.35,.75,.90)*thru*.6*(1.-f);c+=key*pow(max(0.,dot(reflect(-v,N),sun)),60.)*1.6;
      float lamp=max(night,low*.55)*(exp(-pow((w.y-2.)*.26,2.))+.40*exp(-pow((w.y-28.)*.5,2.)));c+=mix(vec3(.80,.30,.09),vec3(.10,.55,.80),smoothstep(5.,17.,w.y)*step(w.y,24.))*lamp*(.10+.75*a*a)*(.45+.55*f)*(.9+.1*sin(uT*2.+k*30.));
      float h=1.-exp(-distance(w,cameraPosition)*.0016);gl_FragColor=vec4(mix(c,air,h),1.);${TM}}`}));m.name='icefall';geo.computeBoundingSphere();W.g.add(m);
}
