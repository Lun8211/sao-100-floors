// 夜裡的光：燈下的暖光圈、跨過街心的燈串。燈多但只有兩次繪製，不加光源。
import * as T from 'three';
const TM='\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
// 每盞燈在地面投一圈暖光。順著地面坡度貼，離地太高或太密的燈略過
export function pools(W,{gain=1}={}){
  const F=W.firm.u,L=[];for(const [x,y,z,s] of W.halo){const g=W.floorY(x,z),h=y-g;if(h<.3||h>7.5||L.some(q=>Math.hypot(q[0]-x,q[2]-z)<1.5))continue;L.push([x,g,z,Math.min(6.2,2.0+h*.85)*Math.min(1.25,.75+s*.25),h]);}
  const g=new T.CircleGeometry(1,W.q.low?14:24).rotateX(-Math.PI/2),m=new T.InstancedMesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-8,uniforms:{night:F.night,low:F.low,uT:W.su.uT,uN:{value:W.noise},gain:{value:gain}},
    vertexShader:'varying vec2 q;varying vec3 w;varying float k;void main(){q=position.xz;vec4 p=instanceMatrix*vec4(position,1.);w=p.xyz;k=fract(p.x*0.+instanceMatrix[3].x*.37+instanceMatrix[3].z*.71);gl_Position=projectionMatrix*modelViewMatrix*p;}',
    fragmentShader:`varying vec2 q;varying vec3 w;varying float k;uniform sampler2D uN;uniform float night,low,uT,gain;void main(){float r=dot(q,q);if(r>1.)discard;float n=max(night,low*.42);float a=pow(1.-r,2.2)*(.55+.45*exp(-r*7.));float t=texture2D(uN,w.xz*.9).a*.5+texture2D(uN,w.xz*.27).r*.5;a*=(.55+.9*t)*(.94+.06*sin(uT*6.+k*40.)*sin(uT*2.7+k*17.));gl_FragColor=vec4(vec3(.62,.27,.075)*a*n*gain,1.);${TM}}`}),L.length);
  const o=new T.Object3D(),n=new T.Vector3(),up=new T.Vector3(0,1,0);L.forEach(([x,y,z,r],i)=>{n.set(W.floorY(x-1,z)-W.floorY(x+1,z),2,W.floorY(x,z-1)-W.floorY(x,z+1));if(n.length()>2.6)n.set(0,2,0);n.normalize();o.position.set(x,y+.05,z);o.quaternion.setFromUnitVectors(up,n);o.scale.set(r,1,r);o.updateMatrix();m.setMatrixAt(i,o.matrix);});
  m.computeBoundingSphere();m.renderOrder=2;m.name='lightpools';m.onBeforeRender=()=>{};W.g.add(m);return m;
}
// 燈串：每條是 [x,y,z] 到 [x,y,z] 加垂度。燈泡亮度不同，風大會晃
export function festoon(W,lines,{hue=[[3.2,1.35,.38]],step=.95,size=.085}={}){
  const F=W.firm.u,P=[],B=[];for(const [a,b,sag=1.4] of lines){const L=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),n=Math.max(4,Math.round(L/step)),at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-4*sag*t*(1-t),a[2]+(b[2]-a[2])*t,4*t*(1-t)];let o=at(0);for(let i=1;i<=n;i++){const q=at(i/n);P.push(...o,...q);if(i<n)B.push(q);o=q;}}
  const lg=new T.BufferGeometry();lg.setAttribute('ropeAt',new T.Float32BufferAttribute(P,4));lg.setAttribute('position',new T.Float32BufferAttribute(P.filter((_,i)=>i%4<3),3));
  const sway='vec3 sway(vec3 p,float k){float t=uT*1.1+p.x*.13+p.z*.17;return p+vec3(sin(t),0.,cos(t*.83))*k*.10;}';
  const rope=new T.LineSegments(lg,new T.ShaderMaterial({uniforms:{uT:W.su.uT,amb:F.amb},vertexShader:'attribute vec4 ropeAt;uniform float uT;'+sway+'void main(){gl_Position=projectionMatrix*viewMatrix*vec4(sway(ropeAt.xyz,ropeAt.w),1.);}',fragmentShader:`uniform vec3 amb;void main(){gl_FragColor=vec4(amb*.05,1.);${TM}}`}));
  const bg=new T.InstancedBufferGeometry(),s=new T.SphereGeometry(size,W.q.low?6:9,W.q.low?5:7);bg.index=s.index;bg.setAttribute('position',s.attributes.position);bg.setAttribute('at',new T.InstancedBufferAttribute(new Float32Array(B.flat()),4));bg.setAttribute('hue',new T.InstancedBufferAttribute(new Float32Array(B.flatMap((_,i)=>hue[i%hue.length])),3));bg.instanceCount=B.length;
  const bulbs=new T.Mesh(bg,new T.ShaderMaterial({uniforms:{uT:W.su.uT,night:F.night,low:F.low,amb:F.amb},vertexShader:'attribute vec4 at;attribute vec3 hue;uniform float uT;varying vec3 c;varying float k;'+sway+'void main(){c=hue;k=fract(at.x*3.1+at.z*7.7);vec3 p=sway(at.xyz,at.w);p.y-=.12;float d=distance(p,cameraPosition);gl_Position=projectionMatrix*viewMatrix*vec4(p+position*(1.+d*.006),1.);}',fragmentShader:`varying vec3 c;varying float k;uniform float uT,night,low;uniform vec3 amb;void main(){float on=max(night,low*.8);gl_FragColor=vec4(mix(amb*vec3(.55,.45,.32),c*(.8+.35*k)*(.93+.07*sin(uT*3.+k*50.)),max(.05,on)),1.);${TM}}`}));
  for(const m of [rope,bulbs]){m.frustumCulled=false;m.name='festoon';W.g.add(m);}return bulbs;
}
