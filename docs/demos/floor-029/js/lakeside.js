// 湖岸的景：冰燈、在湖上繞行的冰帆船。冰帆船碰到人會先停下來。都不發光源，只有自體亮度，靠光暈和冰面倒影。
import * as T from 'three';
import {rng,TAU,smooth} from './util.js';
import {districts} from './outposts.js';
import {hullGeo} from './build.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {CAMP,LC,lakeR,lakeSD,pathD,STAKES,TOWER} from './world.js';
const TM='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
export function lakeside(W){
  const low=W.q.low,r=rng(2961),o=new T.Object3D(),glow=W.glow,F=W.firm.u;
  // ── 冰燈：鑿空的冰塊裡點一盞火，沿岸三五成群 ──
  const L=[];for(let i=0;i<4000&&L.length<(low?70:190);i++){const a=r()*TAU,R=lakeR(a)-3-r()*7,x=LC.x+Math.cos(a)*R,z=LC.z+Math.sin(a)*R;if(Math.sin(a*7+1)<-.1||lakeSD(x,z)>-1.5||pathD(x,z)<3||STAKES.some(q=>Math.hypot(q[0]-x,q[1]-z)<7)||L.some(q=>Math.hypot(q[0]-x,q[1]-z)<1.6))continue;L.push([x,z,.42+r()*.5]);}
  const shell=new T.CylinderGeometry(.36,.48,1,7,3,false),p=shell.attributes.position;for(let i=0;i<p.count;i++){const n=1+.16*Math.sin(p.getX(i)*17+p.getY(i)*9)*Math.cos(p.getZ(i)*13);p.setXYZ(i,p.getX(i)*n,p.getY(i)+.5,p.getZ(i)*n);}shell.computeVertexNormals();
  const ice=new T.InstancedMesh(shell,new T.ShaderMaterial({uniforms:{uT:W.su.uT,glow,key:F.key,amb:F.amb,night:F.night,low:F.low},vertexShader:'varying vec3 n,w,l;varying float s;void main(){l=position;vec4 p=instanceMatrix*vec4(position,1.);s=fract(instanceMatrix[3].x*3.7+instanceMatrix[3].z*1.3);n=normalize(mat3(instanceMatrix)*normal);p=modelMatrix*p;w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:`varying vec3 n,w,l;varying float s;uniform float uT,glow,night,low;uniform vec3 key,amb;void main(){vec3 N=normalize(n),v=normalize(cameraPosition-w);float f=pow(1.-abs(dot(N,v)),2.),fl=.82+.18*sin(uT*(7.+3.*s)+s*40.)*sin(uT*4.3+s*9.),lamp=clamp(max(night,low*.8),.10,1.);
      vec3 c=mix(vec3(.10,.24,.34),vec3(.62,.82,.92),f)*(amb+key*.35)*.8;float core=exp(-pow((l.y-.42)*3.4,2.))*(1.-.65*f);c+=mix(vec3(1.0,.34,.07),vec3(2.6,1.5,.55),core)*(.25+1.6*core)*fl*lamp*1.25;gl_FragColor=vec4(c,1.);${TM}}`}),L.length);
  L.forEach(([x,z,s],i)=>{o.position.set(x,-.04,z);o.rotation.set(0,r()*TAU,0);o.scale.set(s,s*(1+r()*.7),s);o.updateMatrix();ice.setMatrixAt(i,o.matrix);});ice.computeBoundingSphere();ice.name='icelamps';W.g.add(ice);
  // ── 冰帆船：船底三支冰刀，風大就快。帆用自己的顏色透光 ──
  const paint=(g,c,k=0)=>{g=g.index?g.toNonIndexed():g;g.computeVertexNormals();const n=g.attributes.position.count,q=new T.Color(c),a=new Float32Array(n*4);for(let i=0;i<n;i++)a.set([q.r,q.g,q.b,k],i*4);for(const m of Object.keys(g.attributes))if(m!=='position'&&m!=='normal')g.deleteAttribute(m);g.setAttribute('paint',new T.BufferAttribute(a,4));return g;};
  const sail=(a,b,c,col)=>{const n=8,P=[];const at=(u,v)=>{const x=a.map((q,i)=>q*(1-u)*(1-v)+b[i]*u*(1-v)+c[i]*v);x[0]+=.55*Math.sin(Math.PI*u)*(1-v)*Math.sin(Math.PI*Math.min(1,v+.35));return x;};for(let i=0;i<n;i++)for(let j=0;j<n;j++){const [u0,u1,v0,v1]=[i/n,(i+1)/n,j/n,(j+1)/n];P.push(...at(u0,v0),...at(u1,v0),...at(u1,v1),...at(u0,v0),...at(u1,v1),...at(u0,v1));}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));return paint(g,col,1);};
  const box=(w,h,d,x,y,z,c,ry=0)=>paint(new T.BoxGeometry(w,h,d).rotateY(ry).translate(x,y,z),c),parts=[paint(hullGeo(7.4,1.9,1.1,low?10:18,6,.35,3).translate(0,1.0,0),'#6b4a31'),box(6.4,.12,.16,0,.42,-.4,'#8d9aa6'),box(.10,.30,1.1,-3.1,.16,-.4,'#c9d6df'),box(.10,.30,1.1,3.1,.16,-.4,'#c9d6df'),box(.10,.30,1.0,0,.16,3.0,'#c9d6df'),paint(new T.CylinderGeometry(.07,.11,8.6,7).translate(0,5.2,.5),'#8a6a4a'),box(.09,.09,4.4,0,2.0,-1.7,'#8a6a4a'),box(.34,.44,.34,0,2.1,3.3,'#ffb45a')];
  parts.push(sail([0,2.1,.35],[0,2.1,-3.8],[0,9.2,.35],'#d8432f'),sail([0,2.0,3.5],[0,2.2,.7],[0,8.2,.6],'#f2c35a'));const boatG=mergeGeometries(parts);
  const n=low?3:5,boats=new T.InstancedMesh(boatG,new T.ShaderMaterial({side:T.DoubleSide,uniforms:{glow,key:F.key,amb:F.amb,sun:F.sun,night:F.night,low:F.low,dusk:F.dusk},vertexShader:'attribute vec4 paint;varying vec4 c;varying vec3 n,w;void main(){c=paint;vec4 p=modelMatrix*instanceMatrix*vec4(position,1.);n=mat3(instanceMatrix)*normal;w=p.xyz;float h=fract(float(gl_InstanceID)*.37);if(paint.a>.5)c.rgb=mix(c.rgb,h<.34?vec3(.10,.30,.42):h<.67?vec3(.62,.58,.50):c.rgb,step(.01,h));gl_Position=projectionMatrix*viewMatrix*p;}',
    fragmentShader:`varying vec4 c;varying vec3 n,w;uniform vec3 key,amb,sun,dusk;uniform float night,low;void main(){vec3 N=normalize(n);if(!gl_FrontFacing)N=-N;float d=max(0.,dot(N,sun)),b=max(0.,-dot(N,sun))*c.a;vec3 l=amb*(.62+.38*N.y)+key*(d+.8*b);vec3 q=c.rgb*l;float lamp=step(.95,c.r)*(1.-c.a);q=mix(q,vec3(3.2,1.7,.6)*max(.3,max(night,low)),lamp);q+=c.rgb*c.a*vec3(1.,.6,.3)*.35*max(night,low*.5);gl_FragColor=vec4(q,1.);${TM}}`}),n);boats.frustumCulled=false;boats.name='iceboats';W.g.add(boats);
  const S=Array.from({length:n},(_,i)=>({a:i/n*TAU+.4,v:1,in:22+i*9,dir:i%2?-1:1,s:.92+r()*.3,h:0})),at=(q,a)=>{const R=Math.max(30,lakeR(a)-q.in);return [LC.x+Math.cos(a)*R,LC.z+Math.sin(a)*R];};
  // focus 是玩家：靠近就收帆停下
  W.boatStep=(dt,focus)=>{S.forEach((q,i)=>{let [x,z]=at(q,q.a);const tow=Math.hypot(x-TOWER.x,z-TOWER.z),stop=focus&&Math.hypot(x-focus.x,z-focus.z)<13;q.v+=((stop?0:1)-q.v)*(1-Math.exp(-dt*(stop?3:.6)));const R=Math.max(30,Math.hypot(x-LC.x,z-LC.z));q.a+=q.dir*q.v*(5.2+i*.7)*dt/R;[x,z]=at(q,q.a);const [x2,z2]=at(q,q.a+q.dir*.02),h=Math.atan2(x2-x,z2-z);let e=h-q.h;e=Math.atan2(Math.sin(e),Math.cos(e));q.h+=e*(1-Math.exp(-dt*2));o.position.set(x,.06,z);o.rotation.set(0,q.h,.05*q.v*q.dir+.02*Math.sin(W.su.uT.value*1.3+i),'YXZ');o.scale.setScalar(tow<TOWER.r+9?0:q.s);o.updateMatrix();boats.setMatrixAt(i,o.matrix);});boats.instanceMatrix.needsUpdate=true;};W.boatStep(5,null);
}
// 繫舟鎮的燈串：從門拱頂拉到四周屋簷，第三渡隊的營地也掛一圈
export function townStrings(W){
  const f=[],y=W.ground(0,140);for(let i=0;i<12;i++){const a=(i+.5)/12*TAU,sx=Math.sin(a),sz=Math.cos(a),d=Math.min(27/Math.max(.001,Math.abs(sx)),30);f.push([[sx*.6,y+9.1,140+sz*1.2],[sx*d,y+7.6+(i%3)*.6,140+sz*d],1.8]);}
  const P=[];for(let i=0;i<6;i++){const a=i/6*TAU+.5,x=CAMP.x+Math.sin(a)*12.5,z=CAMP.z+Math.cos(a)*12.5;P.push([x,W.ground(x,z)+4.4,z]);}
  for(let i=0;i<6;i++){f.push([P[i],P[(i+1)%6],1.1]);f.push([P[i],[CAMP.x,W.ground(CAMP.x,CAMP.z)+6.2,CAMP.z],.9]);}
  // 西坡、東岸兩座村子：屋簷之間各拉幾條
  for(const D of districts.slice(0,2))for(let i=1;i<D.length;i++){const [a,b]=[D[i],D[i===1?0:i-1]],L=Math.hypot(a[0]-b[0],a[1]-b[1]);if(L<8||L>34)continue;const e=q=>{const x=q[0]+Math.sin(q[2])*4.7,z=q[1]+Math.cos(q[2])*4.7;return [x,W.ground(x,z)+5.0,z];};f.push([e(a),e(b),.9]);}
  const wood=new T.InstancedMesh(new T.CylinderGeometry(.07,.12,1,7).translate(0,.5,0),new T.MeshStandardMaterial({color:'#5d4630',roughness:.9}),6),o=new T.Object3D();P.forEach(([x,yy,z],i)=>{const g=W.ground(x,z);o.position.set(x,g-.2,z);o.scale.set(1,yy-g+.3,1);o.updateMatrix();wood.setMatrixAt(i,o.matrix);W.col.circle(x,z,.16,5);});wood.castShadow=true;wood.computeBoundingSphere();wood.name='camp poles';W.g.add(wood);
  return f;
}
