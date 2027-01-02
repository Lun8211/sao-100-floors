// 高地的田：一塊一塊的麥茬、犁溝和冬麥，田界種樹。地面的田格和樹的位置用同一條公式，樹才會長在田埂上。
import * as T from 'three';
import {rng,TAU,smooth} from './util.js';
import {TOWN,TOWER,FIELD,gorge,pathD} from './world.js';
import {reserved} from './freight.js';
const S=[58,37],A=.36,ca=Math.cos(A),sa=Math.sin(A);
const cell=(x,z)=>{let u=x*ca+z*sa,v=z*ca-x*sa;u+=Math.sin(v*.021)*8;v+=Math.sin(u*.017)*6;const a=u/S[0],b=v/S[1]+.5*(Math.abs(Math.floor(a))%2);return [a,b];};
export const edge=(x,z)=>{const [a,b]=cell(x,z),f=a-Math.floor(a),g=b-Math.floor(b);return Math.min(Math.min(f,1-f)*S[0],Math.min(g,1-g)*S[1]);};
// 地面著色：回傳混好的田色，m 是強度
export const QUILT=`vec3 quilt(vec2 w,vec3 turf,float m,vec4 n2,vec4 n3,float cd){vec2 p=vec2(w.x*${ca.toFixed(5)}+w.y*${sa.toFixed(5)},w.y*${ca.toFixed(5)}-w.x*${sa.toFixed(5)});p.x+=sin(p.y*.021)*8.;p.y+=sin(p.x*.017)*6.;vec2 q=p/vec2(${S[0]}.,${S[1]}.);q.y+=.5*mod(abs(floor(q.x)),2.);vec2 id=floor(q),f=fract(q);
  float e=min(min(f.x,1.-f.x)*${S[0]}.,min(f.y,1.-f.y)*${S[1]}.),h=fract(sin(dot(id,vec2(12.9,78.2)))*43758.5),h2=fract(h*17.31),far=smoothstep(90.,260.,cd);float dir=step(.5,h2),row=mix(p.x,p.y,dir);
  float furrow=sin(row*2.6)*.5+.5;furrow=mix(furrow,.5,smoothstep(40.,130.,cd));float wide=sin(row*.52)*.5+.5;wide=mix(wide,step(.5,wide),.5);
  vec3 c=h<.30?mix(vec3(.52,.33,.09),vec3(.80,.57,.19),wide*.6+furrow*.4):h<.52?mix(vec3(.13,.080,.050),vec3(.25,.165,.105),furrow):h<.72?mix(vec3(.12,.17,.05),vec3(.23,.30,.085),furrow*.6+wide*.4):h<.86?mix(vec3(.56,.46,.26),vec3(.66,.57,.35),wide):turf*1.05;
  c*=(.74+.52*n2.a)*(.84+.32*n3.a)*mix(1.,.86,far);c=mix(vec3(dot(c,vec3(.33))),c,1.+.35*far);float bank=smoothstep(2.6,1.1,e);c=mix(c,mix(vec3(.115,.115,.05),vec3(.25,.21,.09),n3.r),bank*.85);return mix(turf,c,m*mix(.80,.95,far));}`;
function leafMap(){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d'),r=rng(41);for(let i=0;i<330;i++){const a=r()*TAU,d=Math.pow(r(),.62)*57,s=3.2+r()*3.6,g=120+r()*135;x.save();x.translate(64+Math.cos(a)*d,64+Math.sin(a)*d);x.rotate(r()*TAU);x.fillStyle=`rgb(${g},${g},${g})`;x.beginPath();x.ellipse(0,0,s,s*.5,0,0,TAU);x.fill();x.restore();}const t=new T.CanvasTexture(c);t.anisotropy=2;return t;}
// 樹：葉片朝外，法線用整棵樹冠的球面，遠看才是圓的
export function treeGeo(kind,n,seed){const r=rng(seed),P=[],N=[],U=[],C=[],pushTri=(p,nr,u,c)=>{P.push(...p);N.push(...nr);U.push(...u);C.push(c);};
  const lobes=kind?[[0,-1.6,0,.95],[.25,.3,.1,.80],[-.1,2.2,-.15,.52]]:[[0,.1,0,.80],[1.35,-.35,.5,.58],[-1.2,-.1,.75,.60],[.2,-.3,-1.35,.58],[-.3,1.25,.1,.55]];
  const H=kind?9.4:6.6,R=kind?1.35:2.7,cy=kind?5.3:4.4,ry=kind?4.3:2.35;for(let i=0;i<6;i++){const a=i/6*TAU,b=(i+1)/6*TAU,q=(t,y,w)=>[Math.sin(t)*w,y,Math.cos(t)*w];const h=kind?3.2:3.6;for(const [t,y,w] of [[a,-.4,.26],[b,-.4,.26],[b,h,.12],[a,-.4,.26],[b,h,.12],[a,h,.12]])pushTri(q(t,y,w),[Math.sin(t),0,Math.cos(t)],[.5,.5],-1);}
  for(let i=0;i<n;i++){const t=Math.acos(1-2*(i+.5)/n),a=i*2.39996,d=.55+.45*Math.sqrt(r()),q=i%lobes.length,[lx,ly,lz,lr]=lobes[q],nx=Math.sin(t)*Math.cos(a),ny=Math.cos(t),nz=Math.sin(t)*Math.sin(a),lump=1+.16*Math.sin(a*3+seed)*Math.sin(t*4),cx=lx+nx*R*lr*d*lump,yy=cy+ly+ny*ry*lr*d*lump,cz=lz+nz*R*lr*d*lump,s=(kind?.72:.86)*(.82+r()*.6);
    const u=new T.Vector3(r()-.5,r()-.5,r()-.5).normalize(),v=new T.Vector3(nx,ny*.5,nz).normalize(),x=u.clone().cross(v).normalize().multiplyScalar(s),y=v.clone().cross(x).normalize().multiplyScalar(s),sh=(.42+.58*d*(.55+.45*ny))*(.8+.35*r());
    const at=(p,q)=>[cx+x.x*p+y.x*q,yy+x.y*p+y.y*q,cz+x.z*p+y.z*q],nr=[nx*.8+lx*.25,ny*.8+.25+ly*.12,nz*.8+lz*.25];for(const [p,q] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]])pushTri(at(p,q),nr,[p*.5+.5,q*.5+.5],sh);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.Float32BufferAttribute(N,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setAttribute('leaf',new T.Float32BufferAttribute(C,1));return g;}
export function hedgerow(W){
  const low=W.q.low,r=rng(5291),L=[],want=low?190:620,clear=(x,z,m)=>gorge(x,z)>9&&pathD(x,z)>m&&!reserved(x,z,3)&&!W.busy(x,z,4.5)&&W.slope(x,z)<.5&&W.ryeAt(x,z)<.25&&Math.hypot(x-TOWN.x,z-TOWN.z)>62&&Math.hypot(x-TOWER.x,z-TOWER.z)>47&&Math.hypot(x-FIELD.x,z-FIELD.z)>70&&Math.hypot(x,z+10)<346&&!W.onDeck(x,z);
  for(let i=0;i<40000&&L.length<want;i++){const x=-340+r()*680,z=-345+r()*660;if(edge(x,z)>1.7||!clear(x,z,6.5)||L.some(q=>Math.hypot(q[0]-x,q[1]-z)<3.6))continue;if(Math.sin(x*.031+2)*Math.sin(z*.027+1)<-.42)continue;L.push([x,z,r()]);}
  const map=leafMap(),mat=new T.MeshLambertMaterial({map,alphaTest:.42,side:T.DoubleSide});
  mat.onBeforeCompile=s=>{s.uniforms.uT=W.su.uT;s.uniforms.uG=W.wu.uG;s.uniforms.sunW=W.firm.u.sun;s.uniforms.keyC=W.firm.u.key;s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute float leaf;varying float vL;varying vec3 vP;uniform float uT,uG;').replace('#include <begin_vertex>',`#include <begin_vertex>\nvL=leaf;{vec3 b=instanceMatrix[3].xyz;float k=max(0.,position.y-1.5)*.012*(1.+uG*2.);transformed.x+=k*sin(uT*1.4+b.x*.2+position.y*.4)*2.;transformed.z+=k*cos(uT*1.1+b.z*.2+position.x)*1.6;}`).replace('#include <project_vertex>','#include <project_vertex>\nvP=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vL;varying vec3 vP;uniform vec3 sunW,keyC;').replace('#include <map_fragment>','if(vL>=0.){\n#include <map_fragment>\n diffuseColor.rgb*=vL*1.3;}else diffuseColor.rgb=vec3(.13,.10,.075);').replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);').replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\nif(vL>=0.)totalEmissiveRadiance+=diffuseColor.rgb*keyC*(.10+.55*pow(max(0.,dot(normalize(vP-cameraPosition),sunW)),4.));');};
  const o=new T.Object3D(),c=new T.Color(),geo=[treeGeo(0,low?64:136,3),treeGeo(1,low?64:136,8)],pal=['#bd862e','#a8662c','#d9a93a','#8f7a2c','#8f4322'];for(let k=0;k<2;k++)for(const sx of [-1,1])for(const sz of [-1,1]){const q=L.filter(([x,z,t])=>(t>.55?1:0)===k&&(x>0?1:-1)===sx&&(z>-10?1:-1)===sz);if(!q.length)continue;const m=new T.InstancedMesh(geo[k],mat,q.length);q.forEach(([x,z,t],i)=>{const s=.75+((t*7.3)%1)*.6;o.position.set(x,W.ground(x,z)-.15,z);o.rotation.set(0,t*40,0);o.scale.set(s,s*(.9+((t*13)%1)*.25),s);o.updateMatrix();m.setMatrixAt(i,o.matrix);m.setColorAt(i,c.set(pal[Math.floor(t*91)%5]));W.col.circle(x,z,.42*s,7);});m.computeBoundingSphere();m.castShadow=!low;m.name='hedgerow';W.g.add(m);}
  W.orchard=L;W.orchardMaterial=mat;
}
// 風裡的落葉：跟著鏡頭的一小片，只有戶外看得到
export function drift(W){
  const n=W.q.low?90:260,r=rng(5303),A=[];for(let i=0;i<n;i++)A.push(r(),r(),r(),r());const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([-1,-.45,0,1,-.45,0,1,.45,0,-1,-.45,0,1,.45,0,-1,.45,0],3));g.setAttribute('seed',new T.InstancedBufferAttribute(new Float32Array(A),4));g.instanceCount=n;
  const F=W.firm.u,m=new T.Mesh(g,new T.ShaderMaterial({side:T.DoubleSide,uniforms:{uT:W.su.uT,uG:W.wu.uG,key:F.key,amb:F.amb},vertexShader:`attribute vec4 seed;uniform float uT,uG;varying vec3 c;varying vec2 q;void main(){q=position.xy;float v=.7+seed.w*.8;vec3 box=vec3(44.,15.,44.),o=seed.xyz*box+vec3(uT*(1.6+uG*2.)*v,-uT*.75*v,uT*(.8+uG)*v)+vec3(sin(uT*1.3+seed.w*40.),0.,cos(uT*1.1+seed.x*40.))*.8;vec3 p=mod(o-cameraPosition,box)-box*.5;float a=uT*(2.+3.*seed.x)+seed.y*30.,b=uT*(1.5+2.*seed.z)+seed.w*20.;vec3 e=position*.075*(.7+seed.y*.7);e.yz=mat2(cos(a),sin(a),-sin(a),cos(a))*e.yz;e.xz=mat2(cos(b),sin(b),-sin(b),cos(b))*e.xz;c=mix(vec3(.62,.24,.06),vec3(.85,.56,.14),seed.w);float d=length(p);if(d<1.6)e*=0.;gl_Position=projectionMatrix*viewMatrix*vec4(cameraPosition+p+e,1.);}`,
    fragmentShader:`varying vec3 c;varying vec2 q;uniform vec3 key,amb;void main(){if(dot(q*vec2(1.,2.1),q*vec2(1.,2.1))>1.)discard;gl_FragColor=vec4(c*(amb*.8+key*.45),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`}));m.frustumCulled=false;m.name='leaves';W.g.add(m);
}
