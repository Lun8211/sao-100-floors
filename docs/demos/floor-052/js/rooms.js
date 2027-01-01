// 城底吊倉與雙斗糧廊的景：吊倉外面的峽谷落日與河，糧廊的麥穗彩窗、秤燈與落在石面上的彩光。純畫面，不擋路。
import * as T from 'three';
import {mat4} from './build.js';
import {rng,TAU} from './util.js';
import {brass,lampship} from './grandeur.js';
import {glass} from './assay.js';
const TM='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
function lamps(H,W,low,list){const u={heat:{value:.45},power:{value:0}},m=new T.InstancedMesh(lampship(),brass(u,low),list.length);m.frustumCulled=false;const o=new T.Object3D(),L=14;H.g.add(m);
  const pose=t=>{list.forEach(([x,y,z,s],i)=>{const w=.030*Math.sin(t*.8+i*1.7),v=.026*Math.cos(t*.7+i*2.3);o.position.set(x+Math.sin(w)*L,y+L*(1-Math.cos(w)),z+Math.sin(v)*L);o.rotation.set(-v,i,w);o.scale.setScalar(s);o.updateMatrix();m.setMatrixAt(i,o.matrix);});m.instanceMatrix.needsUpdate=true;};pose(0);return pose;}
export function underVista(H,W,low){
  Object.assign(H.sun,{c:'#ffc890',i:3.0,hc:'#8f9cc0',gc:'#6b5038',fog:'#a07c66',fd:.0026,expo:1.10,p:[24,13,-22]});
  // 外面：落日、雲與峽谷兩岸
  const sky=new T.Mesh(new T.CylinderGeometry(260,260,360,64,1,true),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{map:W.firm.u.map,uN:{value:W.noise}},vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec3 p;uniform sampler2D map,uN;void main(){float a=atan(p.x,p.z),y=p.y/260.;vec3 s=normalize(vec3(24.,7.,-22.)),r=normalize(p);float mu=max(0.,dot(normalize(vec3(r.x,0.,r.z)),normalize(vec3(s.x,0.,s.z)))),d=max(0.,dot(r,s));
      vec3 c=mix(vec3(1.05,.42,.13),vec3(.26,.20,.36),smoothstep(-.05,.55,y));c=mix(c,vec3(.55,.40,.42),(1.-mu)*.55);c+=vec3(1.5,.72,.22)*pow(d,7.)*.8+vec3(9.,6.,3.)*smoothstep(.9975,.9990,d);
      vec4 t=texture2D(map,vec2(a/6.2831853+.31,(y+.02)/.62));vec3 n=vec3(t.rg*2.-1.,0.);float l=clamp(.5+.5*(n.x*sign(sin(a-2.31))+n.y*.6),0.,1.);c=mix(c,mix(vec3(.52,.34,.36),vec3(1.8,1.05,.55),l*l)*(.7+.5*mu),t.a*step(0.,y+.02)*.92);
      // 兩岸的崖壁：一層比一層淡
      for(int i=0;i<3;i++){float k=float(i),A=a*(1.0+k*.55)+k*1.7,big=texture2D(uN,vec2(A*.32,.21+k*.23)).r,m=big*3.2,st=floor(m)+smoothstep(.35,.62,fract(m)),h=-.015-.085*k+.085*st/3.2*(1.4+.5*k)+.012*texture2D(uN,vec2(A*2.4,.7)).r;
        float gap=smoothstep(.08,.40,abs(sin(a-.83))),top=h*gap-.16*(1.-gap),e=smoothstep(top,top-.004,y);if(e<=0.)continue;
        // 岩壁起伏：用雜訊差分當法線，加上水平岩層與直向溝槽
        vec2 q=vec2(A*1.15,y*1.1+k*.37);float r0=texture2D(uN,q).r+.16*texture2D(uN,q*vec2(3.1,1.2)).a,rx=texture2D(uN,q+vec2(.016,0.)).r+.16*texture2D(uN,(q+vec2(.016,0.))*vec2(3.1,1.2)).a,ry=texture2D(uN,q+vec2(0.,.02)).r+.16*texture2D(uN,(q+vec2(0.,.02))*vec2(3.1,1.2)).a;
        float side=sin(a-2.31),lit=clamp(.30+(r0-rx)*sign(side)*5.+(r0-ry)*2.6,0.,1.),band=.80+.20*sin(y*150.+big*22.+r0*5.),deep=(k+1.)/3.;
        vec3 rock=mix(vec3(.30,.13,.075),vec3(.44,.24,.13),band-.4)*band,q2=rock*mix(vec3(.26,.26,.42),vec3(1.9,1.0,.50)*(.35+.75*mu),lit*lit);q2+=vec3(1.7,.80,.28)*smoothstep(.012,0.,top-y)*(.15+.85*mu)*.6;
        q2=mix(mix(vec3(.34,.20,.20),vec3(.72,.33,.14),mu*mu),q2,.34+.60*deep);q2=mix(q2,vec3(.24,.14,.13),smoothstep(-.02,-.32,y)*.55);c=mix(c,q2,e);}
      gl_FragColor=vec4(c,1.);${TM}}`}));sky.position.y=30;sky.renderOrder=-9;sky.frustumCulled=false;H.g.add(sky);
  // 腳下的河
  const uT=W.su.uT,riv=new T.Mesh(new T.PlaneGeometry(520,520,1,1).rotateX(-Math.PI/2),new T.ShaderMaterial({fog:false,uniforms:{uN:{value:W.noise},uT},vertexShader:'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
    fragmentShader:`varying vec3 w;uniform sampler2D uN;uniform float uT;float h(vec2 p){return texture2D(uN,p*.018+vec2(uT*.012,0.)).a*.6+texture2D(uN,p*.061+vec2(uT*.03,uT*.01)).r*.4;}
    void main(){float c=h(w.xz);vec3 n=normalize(vec3((c-h(w.xz+vec2(1.,0.)))*1.5,1.,(c-h(w.xz+vec2(0.,1.)))*1.5)),v=normalize(cameraPosition-w),r=reflect(-v,n),s=normalize(vec3(24.,9.,-22.));float f=.04+.96*pow(1.-max(0.,dot(n,v)),4.);
      vec3 q=mix(vec3(.025,.04,.055),mix(vec3(1.2,.66,.32),vec3(.44,.34,.46),smoothstep(0.,.6,r.y)),f);q+=vec3(3.2,1.7,.6)*(pow(max(0.,dot(r,s)),90.)+.14*pow(max(0.,dot(r,s)),12.));float d=length(w.xz-cameraPosition.xz);q=mix(q,vec3(.40,.22,.15),smoothstep(110.,255.,d)*.75);gl_FragColor=vec4(q,1.);${TM}}`}));riv.position.y=-52;H.g.add(riv);
  // 吊燈串：從石墩垂到平台兩側
  const n=low?28:64,bulb=new T.InstancedMesh(new T.SphereGeometry(.17,8,6),new T.MeshBasicMaterial({color:new T.Color(3.0,1.25,.32)}),n),o=new T.Object3D();for(let i=0;i<n;i++){const s=i%2?1:-1,t=((i>>1)+.5)/(n/2),z=-26+52*t,k=(t*6)%1;o.position.set(s*(10.4+1.2*Math.sin(k*Math.PI)),7.2-2.6*Math.sin(k*Math.PI),z);o.updateMatrix();bulb.setMatrixAt(i,o.matrix);}H.g.add(bulb);
  const pose=lamps(H,W,low,[[0,10.6,17.5,.62],[0,10.6,.5,.62],[0,10.6,-17.5,.62]]);W.roomAnim=(W.roomAnim||[]);W.roomAnim.push(['under',pose]);
}
export function galleryGlass(H,W,low){
  Object.assign(H.sun,{c:'#ffdcae',i:2.5,hc:'#9fa9c4',gc:'#6d5940',fog:'#73665f',fd:.0075,expo:1.12});
  const map=W.glassMap??=glass(),X=H.X,bay=[];for(const s of H.S){const L=s.z0-s.z1,n=Math.round(L/6);for(const q of [-1,1])for(let i=0;i<n;i++)bay.push([q,s.y,s.z0-(i+.5)*L/n]);}
  const pane=new T.InstancedMesh(new T.PlaneGeometry(2.0,5.6),new T.MeshBasicMaterial({map,alphaTest:.45,color:new T.Color(1.9,1.65,1.4)}),bay.length);bay.forEach(([q,y,z],i)=>pane.setMatrixAt(i,mat4(q*(X-.10),y+5.35,z,0,-q*Math.PI/2)));pane.computeBoundingSphere();H.g.add(pane);
  // 陽光從一側斜照進來，把彩窗印在石面上
  const uT=W.su.uT,east=bay.filter(b=>b[0]>0),pool=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),new T.ShaderMaterial({uniforms:{map:{value:map},uT},transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-2,
    vertexShader:'varying vec2 q;varying float k;void main(){q=uv;vec4 p=instanceMatrix*vec4(position,1.);k=p.z;gl_Position=projectionMatrix*modelViewMatrix*p;}',fragmentShader:`varying vec2 q;varying float k;uniform sampler2D map;uniform float uT;void main(){vec2 p=vec2(q.y,1.-q.x);vec4 t=texture2D(map,p);float e=smoothstep(0.,.05,q.x)*smoothstep(1.,.8,q.x);gl_FragColor=vec4(pow(t.rgb,vec3(1.3))*t.a*e*(.62+.10*sin(uT*.6+k)),1.);${TM}}`}),east.length);
  east.forEach(([q,y,z],i)=>pool.setMatrixAt(i,mat4(-.2,y+.085,z-1.2,0,Math.PI,0,8.2,1,2.5)));pool.computeBoundingSphere();pool.renderOrder=1;H.g.add(pool);
  const list=[];for(const s of H.S)for(let z=s.z0-7;z>s.z1+3;z-=12)list.push([0,s.y+8.6,z,.55]);const pose=lamps(H,W,low,list);W.roomAnim=(W.roomAnim||[]);W.roomAnim.push(['gallery',pose]);
}
