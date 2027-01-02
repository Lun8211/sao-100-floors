// 完整彩窗與崩落時使用同一套面與 UV。內部節點錯位，讓相鄰碎片共享完全吻合的邊。
// 每座吊架牽動最近的兩面窗，終場餘震再傳到剩下的窗格。
import * as T from 'three';
import {rng,TAU,wrapA} from './util.js';
export function cutWindow(low){
  const random=rng(2929),nx=low?5:9,ny=2*nx;
  const pts=[],p=[],uv=[],axis=[];
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const u=(i+(i>0&&i<nx?(random()-.5)*.72:0))/nx;
    const v=(j+(j>0&&j<ny?(random()-.5)*.72:0))/ny;
    pts.push([u,v]);
  }
  function triangle(a,b,c){
    const tri=[pts[a],pts[b],pts[c]];
    const x=7.8*((tri[0][0]+tri[1][0]+tri[2][0])/3-.5);
    const y=15.6*((tri[0][1]+tri[1][1]+tri[2][1])/3-.5),q=random();
    for(const [u,v] of tri){p.push(7.8*(u-.5),15.6*(v-.5),0);uv.push(u,v);axis.push(x,y,q);}
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
    const a=j*(nx+1)+i,b=a+1,c=a+nx+1,d=c+1;
    if(random()>.5){triangle(a,b,d);triangle(a,d,c);}
    else{triangle(a,b,c);triangle(b,d,c);}
  }
  const g=new T.BufferGeometry();
  for(const [key,values,size] of [['position',p,3],['uv',uv,2],['hinge29',axis,3]])
    g.setAttribute(key,new T.Float32BufferAttribute(values,size));
  g.computeVertexNormals();return g;
}
export function windows(H,glass){
  const geo=cutWindow(H.W.q.low);
  const age=new T.InstancedBufferAttribute(new Float32Array(10).fill(-1),1);
  geo.setAttribute('age29',age);
  const pane=new T.InstancedMesh(geo,glass,10);
  pane.frustumCulled=false;
  // 沿著圓牆向左右傳播，主衝擊最早到達。停留在原先切割面直至波前通過。
  const prior=glass.onBeforeCompile;
  glass.onBeforeCompile=s=>{
    prior(s);
    s.vertexShader='attribute vec3 hinge29;attribute float age29;varying float flash29;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      vec3 transformed=position;
      float seed=hinge29.z;
      float t=max(0.,age29-.046*(hinge29.y+7.8)-abs(hinge29.x)*.048-.15*seed);
      flash29=smoothstep(.0,.045,t)*(1.-smoothstep(.05,.58,t));
      if(t>0.){
        vec3 q=position-vec3(hinge29.xy,0.);
        float a=t*(seed-.5)*13.,b=t*(2.+seed*4.);
        q.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*q.xz;
        q.yz=mat2(cos(b),sin(b),-sin(b),cos(b))*q.yz;
        float h=11.2+hinge29.y,v=.6+seed*1.65;
        float hit=(v+sqrt(v*v+19.62*h))/9.81;
        float tail=max(0.,t-hit);
        float py=t<hit?h+v*t-4.905*t*t:max(.08,tail*((9.81*hit-v)*.17-4.905*tail*tail));
        float flight=t-tail+.22*(1.-exp(-tail*4.55));
        transformed=vec3(hinge29.x+(seed-.5)*4.*flight,py-11.2,(1.2+2.1*seed)*flight)
          +q*(1.-smoothstep(.0,.7,tail));
      }`);
    s.fragmentShader='varying float flash29;\n'+s.fragmentShader.replace('#include <opaque_fragment>',
      'outgoingLight+=vec3(.7,1.8,2.9)*flash29;\n#include <opaque_fragment>');
  };
  const distances=H.wrecks.map(w=>Array.from({length:10},(_,i)=>Math.abs(wrapA((i+.5)*TAU/10-Math.atan2(w.x,w.z)))));
  // 一座吊架只有兩條繫索。正對窗心時左右窗角度幾乎相同，依原窗序打破平手。
  const reach=distances.map(row=>row.map((d,i)=>({d,i})).sort((a,b)=>a.d-b.d||a.i-b.i).slice(0,2));
  H.windows={ages:age.array,reset(){age.array.fill(-1);age.needsUpdate=true;},
    step(breaks,end){
      if(!breaks.size&&end<0)return;
      for(let i=0;i<10;i++){
        let t=end-.065*i;
        H.wrecks.forEach((w,j)=>{
          const d=distances[j][i];
          if(breaks.has(w)&&reach[j].some(q=>q.i===i))t=Math.max(t,breaks.get(w)-d*.78);
        });
        age.array[i]=t<0?-1:Math.min(4.5,t);
      }
      age.needsUpdate=true;
    }};
  return pane;
}
