// ai_assisted: true · human_reviewed: true
// One mesh. Roots stay planted. The flowerheads react to a travelling gust
// and to the poised shell, independently from the combat telegraph.
import * as T from 'three';
import {vergeRoot} from './cliff-signs.js';
export const windAt=(t,x,z)=>Math.sin(t*2.6+x*.68+z*.6)*(.58+.21*Math.sin(t*.9)+.11*Math.cos(t*2.1));
// Seen from the path, the beds just north of these two garden beetles sit
// behind their shells. Colour only: the clumps there stay put but fade toward
// the stem green, so the shell and its tell are not lost among pale blooms.
const calm=[[-.9,-30],[2.6,-39]],hush=new T.Color(0x2f6449);
const step=(v,a,b)=>T.MathUtils.smoothstep(v,a,b);
const quiet=(x,z)=>Math.max(...calm.map(([cx,cz])=>step(cz-z,-.3,.5)*(1-step(cz-z,2.8,4))*(1-step(Math.abs(x-cx),1.5,2.5))));
export function meadow(group){
  const pos=[],rgb=[],bends=[];
  let seed=48;
  const rand=()=>((seed=48271*seed%2147483647)/2147483647);
  for(let i=0;i<990;i++){
    const front=i<138,side=rand()<.5?-1:1;
    // Sparse low stems continue along the verge. The line ends at the
    // pillar, even when the creature picked a diagonal through the beds.
    const verge=i>=840;
    const [x,z]=vergeRoot(
      verge?-.9+side*(.39+rand()*.85):front?-.9+side*(.58+rand()*.9):side*(1.7+rand()*2.48),
      verge?-29+rand()*5.25:front?-30+(rand()-.45)*2.5:-23-rand()*24);
    const y=.042,h=verge?.14+rand()*.19:.26+rand()*.38,d=.07+rand()*.07;
    const a=rand()*6.28,still=.72*quiet(x,z);
    const add=(u,v,w,c)=>{
      const color=new T.Color(c).lerp(hush,still);
      if(v>0)bends.push([pos.length,x+u,z+w,v/h,x,z]);
      rgb.push(color.r,color.g,color.b);pos.push(x+u,y+v,z+w);
    };
    for(let j=0;j<3;j++){
      const dx=Math.cos(a+j*2.09),dz=Math.sin(a+j*2.09);
      add(-dz*.037,0,dx*.037,0x3f805a);add(dz*.037,0,-dx*.037,0x53864a);
      add(dx*.17,h*(j?.73:1),dz*.17,0xc5db69);
    }
    if(i%3)continue;
    const hue=[0xffc449,0xffefbc,0xfb9a77,0xfce4ff][i%4];
    for(let j=0;j<5;j++){
      const dx=Math.cos(a+j*1.2566),dz=Math.sin(a+j*1.2566);
      add(.17*Math.cos(a),h,Math.sin(a)*.17,0xe88a14);
      for(const s of [-1,1])add(.17*Math.cos(a)+(dx+s*.53*dz)*d,h+d*.59,.17*Math.sin(a)+(dz-s*.53*dx)*d,hue);
    }
  }
  const geo=new T.BufferGeometry(),a=new T.Float32BufferAttribute(pos,3);
  geo.setAttribute('position',a);geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));
  mesh.name='雲崖花徑 · 風向';group.add(mesh);
  return (t,age,z,path)=>{
    mesh.visible=z<-9;
    if(!mesh.visible)return;
    const {dx,dz,area}=path||{};
    const fade=path?T.MathUtils.smoothstep(2.06-age,0,.4):0;
    for(const [i,x,v,k,u,w] of bends){
      const gust=windAt(t,x,v);
      let bend=0;
      if(fade){
        const along=(u-area.x)*dx+(w-area.z)*dz;
        const across=(u-area.x)*dz-(w-area.z)*dx;
        if(along>=-1&&along<=area.length&&Math.abs(across)<1.67){
          const wave=T.MathUtils.smoothstep(age-.074*Math.max(0,along),0,.18);
          bend=Math.sign(across)*wave*fade*(1.04-.52*Math.abs(across));
        }
      }
      a.array[i]=x+k*(.1*gust+(bend?bend*dz:0));
      a.array[i+1]=pos[i+1]-k*Math.abs(bend)*.16;
      a.array[i+2]=v+k*(gust*.173-(bend?bend*dx:0));
    }
    a.needsUpdate=true;
  };
}
