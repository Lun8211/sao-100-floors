// MIT · ai_assisted: true · human_reviewed: true
import * as T from 'three';
import {windAt} from './flowers.js';
import {clearing,fork} from './cliff-signs.js';
// Recolour the leaves, never the gold navigation tiles. Rebuild each palette
// from the same buffer to avoid bleaching on repeated seasonal changes.
export function seasons(group,lake){
  const foliage=group.getObjectByName('054-outside-canopy')?.geometry.attributes.color;
  const source=foliage?.array.slice();
  const pose=new T.Object3D(),tint=new T.Color();
  function instances(shape,count){
    const m=new T.InstancedMesh(shape,new T.MeshLambertMaterial({side:T.DoubleSide}),count);
    m.frustumCulled=false;group.add(m);return m;
  }
  const drift=instances(new T.OctahedronGeometry(1),520);
  const life=instances(new T.SphereGeometry(1,7,5),96);
  const ice=instances(new T.IcosahedronGeometry(1,0),136);
  const place=(mesh,index,x,y,z,w,h,d,rx,ry,rz,color)=>{
    pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(rx,ry,rz);pose.updateMatrix();
    mesh.setMatrixAt(index,pose.matrix);mesh.setColorAt(index,tint.setHex(color));
  };
  let key;
  return function update(t,p,{season,weather}){
    const snow=season==='winter',fall=season==='autumn',summer=season==='summer',rain=weather==='rain';
    if(key!==season){
      key=season;
      if(source){
        for(let i=0;i<source.length;i+=3){
          const a=Math.max(source[i],source[i+1],source[i+2]);
          const c=snow?[.59*a+.09,.76*a+.09,.94*a+.09]:fall?[a,.32*a,.052*a]:
            summer?[a*.24,a*.72,a*.26]:[a*.57,a*.91,a*.22];
          foliage.array.set(c,i);
        }
        foliage.needsUpdate=true;
      }
      ice.visible=snow;
      if(snow)for(let i=0;i<ice.count;i++){
        const z=lake?20-i*.31:-23-i*.28;
        const edge=lake?4.2+(i%3)*.25:(i%2?1:-1)*(2.4+i%4);
        let x=edge+.49*Math.sin(i*7);
        // Snow banks are wider than a clump of grass. Keep the whole bank
        // off the stone fork and outside both sides of the practice lane.
        if(!lake){
          if(z>clearing.z-1&&z<clearing.south)x+=Math.sign(x)*4.4;
          if(x<0&&z>fork.west[1][1]-1.2&&z<fork.west[0][1]+1.6)x-=6.6;
        }
        place(ice,i,x,lake?-.52:.1,z,.7,.16,(i%3+2)*.22,0,i,0,i%2?0xd8f4ff:0xc2d4f3);
      }
      if(snow){ice.instanceMatrix.needsUpdate=true;ice.instanceColor.needsUpdate=true}
    }
    const shower=rain&&!snow;
    drift.count=rain?520:snow?310:summer?72:170;
    for(let i=0;i<drift.count;i++){
      const u=i*2.45,v=t*(shower?8:snow?.94:.58),y=12-(i*7.491+v)%12;
      const x=p.x+(i*7.93+t*(shower?.65:1.16))%23-11.5,z=p.z+(i*11.647)%27-17;
      const r=shower?.007:summer?.018:snow?.031:fall?.093:.048;
      const c=shower?0xa0d1f5:snow?0xf4ffff:fall?(i%3?0xef7835:0xffc56b):summer?0xffefb2:i%3?0xffc7ba:0xffefd0;
      place(drift,i,x+.44*Math.sin(u+y*.46)+.3*windAt(t-.12,x,z),y,z,r,shower?.21:r*.64,r*.3,shower?0:t+u,u,shower?.08:u-t,c);
    }
    drift.instanceMatrix.needsUpdate=true;drift.instanceColor.needsUpdate=true;
    life.visible=fall||lake&&summer;
    if(!life.visible)return;
    const count=fall?(rain?3:weather==='clear'?13:7):rain?5:16;
    life.count=count*3;
    for(let i=0;i<count;i++){
      const a=i*2.47+t*.71;
      const x=fall?((t*3+i*1.35)%37)-18:6.4+Math.sin(a)*1.13+(rain?6:0);
      const z=fall?p.z-16+Math.sin(.73*i)*2:9-i*1.3+Math.cos(a)*1.82;
      const y=fall?6+Math.abs(i-6)*.23+Math.sin(a)*.37:-.59+Math.max(0,Math.cos(a*3.5)-.84)*2.3;
      const color=fall?0x50364a:i%3?0xffb667:0x77e5dc;
      place(life,i*3,x,y,z,fall?.24:.085,.08,fall?.092:.27,0,fall?0:1.57+a,0,color);
      for(let s=0;s<2;s++){
        const side=s?1:-1,f=.74*Math.sin(t*7+i);
        if(fall)place(life,i*3+1+s,x-.055,y+.301*Math.sin(f),z+side*.29*Math.cos(f),.12,.04,.36,-side*f,side*.3,0,0x97533b);
        else place(life,i*3+1+s,x-.28*Math.cos(a),y+.076*side,z+.28*Math.sin(a),.135,.028,.061,0,a,side*-.6,color);
      }
    }
    life.instanceMatrix.needsUpdate=true;life.instanceColor.needsUpdate=true;
  };
}
