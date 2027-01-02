// 四座驗潮燈。每塊玻璃都有厚度，破裂時仍使用原本的正反面和鉛邊。
// 同一個網格、四個時鐘。倒影取同一組時間，重播不必重新分割。
import * as T from 'three';
import {rng,TAU,smooth} from './util.js';

export function wheel(low){
  const pos=[],hub=[],tint=[],kick=[],r=rng(29028);
  const point=(a,d)=>[Math.sin(a)*d,Math.cos(a)*d];
  function pane(points,c,depth=.064){
    const x=points.reduce((s,p)=>s+p[0],0)/points.length;
    const y=points.reduce((s,p)=>s+p[1],0)/points.length;
    const corners=points.map(([a,b])=>[(a-x)*.93,(b-y)*.93]);
    const spin=r()*2-1,speed=1+r()*4,delay=.16+.046*(y+4)+.09*r();
    const color=new T.Color(c);
    function tri(a,b,d,k){
      for(const p of [a,b,d]){
        pos.push(...p);hub.push(x,y,0);kick.push(spin,speed,delay);
        tint.push(color.r*k,color.g*k,color.b*k);
      }
    }
    for(let i=0;i<points.length;i++){
      const a=corners[i],b=corners[(i+1)%points.length];
      tri([...a,0],[...b,0],[0,0,depth*1.9],.7+r()*.48);
      tri([...b,-depth],[...a,-depth],[0,0,-depth],.68);
      if(!low){
        tri([...a,0],[...b,0],[...a,-depth],.23);
        tri([...b,0],[...b,-depth],[...a,-depth],.25);
      }
    }
  }
  const n=low?16:24;
  for(let i=0;i<n;i++){
    const a=TAU*i/n,b=TAU*(i+1)/n,m=(a+b)*.5;
    const ring=(d,e,c)=>pane([point(a,d),point(b,d),point(b,e),point(a,e)],c);
    const ray=j=>j%2?1.32:2.38;
    pane([[0,0],point(a,.55),point(b,.55)],0xffefb4);
    pane([point(a,.58),point(a,ray(i)),point(m,2.46),point(b,ray(i+1)),point(b,.58)],i%2?0xf4b353:0xffeb96);
    pane([point(a,ray(i)),point(a,2.59),point(m,2.46)],0x0a4777);
    pane([point(b,ray(i+1)),point(b,2.59),point(m,2.46)],0x1266aa);
    ring(2.62,2.74,0xffc362);
    pane([point(a,2.8),point(m,3.71),point(b,2.8),point(m,2.76)],i%3?0x26b4ec:0x7afbf1);
    pane([point(m,3.7),point(b,2.84),point(b+(b-a)/2,3.7)],0x17458a);
    ring(3.74,3.89,0xe99644);
  }
  const g=new T.BufferGeometry();
  for(const [name,a] of Object.entries({position:pos,hub,kick,tint}))g.setAttribute(name,new T.Float32BufferAttribute(a,3));
  return g;
}

export function lanterns(parent,b){
  const ages=new T.Vector4(-1,-1,-1,-1),heat={value:0},pulse={value:0};
  const mat=new T.ShaderMaterial({side:T.DoubleSide,
    uniforms:{ages:{value:ages},heat,pulse},
    vertexShader:`
    attribute vec3 hub,kick,tint;attribute vec4 slot;
    uniform vec4 ages;uniform float pulse,heat;varying vec3 rgb;
    mat2 turn(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
    void main(){
      float age=dot(ages,slot);
      float t=max(0.,age-kick.z);
      vec3 p=position;
      p.xy=turn(t*kick.x*6.)*p.xy;
      p.yz=turn(t*kick.y)*p.yz;
      p*=1.-smoothstep(2.2,3.1,t);
      vec3 ctr=hub;
      ctr.x+=kick.x*t*3.;
      ctr.z+=t*kick.y;
      float h=ctr.y+10.7,v=kick.y*.66;
      float hit=(v+sqrt(v*v+19.62*h))/9.81;
      float bounce=max(t-hit,0.);
      float fall=h+v*t-4.905*t*t;
      ctr.y=max(.08,t>hit?bounce*((9.81*hit-v)*.24-4.905*bounce):fall)-10.7;
      float flash=smoothstep(-.13,.0,age-kick.z)*exp(-5.*t);
      rgb=mix(tint,vec3(tint.b*1.1+tint.r,tint.g*.48,tint.b*.16),heat*.74)
        *(.98+.84*pulse+flash*3.)*(1.-.8*smoothstep(.24,1.7,t));
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p+ctr,1.);
    }`,
    fragmentShader:`varying vec3 rgb;void main(){gl_FragColor=vec4(rgb,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const geo=wheel(b.G.q.low),m=new T.InstancedMesh(geo,mat,4),o=new T.Object3D();
  geo.setAttribute('slot',new T.InstancedBufferAttribute(new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]),4));
  m.frustumCulled=false;parent.add(m);
  const slots=b.H.wrecks;
  slots.forEach((w,i)=>{
    const a=Math.atan2(w.x,w.z);
    o.position.set(Math.sin(a)*23.78,10.7,Math.cos(a)*23.78);
    o.rotation.y=a+Math.PI;o.updateMatrix();m.setMatrixAt(i,o.matrix);
  });
  return {
    update(breaks,p){
      pulse.value=p;heat.value=b.U.uHot.value;
      slots.forEach((w,i)=>ages.setComponent(i,breaks.get(w)??-1));
    },
    dispose(){m.dispose();geo.dispose();mat.dispose();}
  };
}

// 以每次撞擊為時間原點，先繞斷口傾倒，脫鉤後各自落冰、反彈和滑行。
export function topple(time,y,i){
  const t=Math.max(0,time-.02*y-.045*(1+Math.sin(i*3)));
  const loose=.42+.09*Math.sin(i*5),hinge=Math.min(t,loose);
  const pitch=hinge*hinge*1.52;
  const fall=t-hinge,h=y*Math.cos(pitch);
  const speed=3.04*hinge*y*Math.sin(pitch);
  const hit=(Math.sqrt(speed*speed+2*9.81*h)-speed)/9.81;
  const q=Math.max(0,fall-hit);
  const lift=q>0?q*((speed+hit*9.81)*.19-4.905*q):h-speed*fall-4.905*fall*fall;
  const drift=fall-q+(1-Math.exp(-4*q))*.25;
  // 殘鏈在四米內收緊，吊梁留在廢船旁，不會穿越玩家反擊的空間。
  const free=y*Math.sin(pitch)+drift*(1.5+.33*y+.89*Math.sin(i));
  const tether=3.55+.39*Math.sin(4*i);
  return {y:Math.max(.21,lift),reach:tether*Math.tanh(free/tether),
    side:drift*1.8*Math.cos(i*33),tilt:pitch+drift*Math.sin(i)*2,spin:drift*Math.cos(i*31),scale:1-smooth(.27,.93,q)};
}
