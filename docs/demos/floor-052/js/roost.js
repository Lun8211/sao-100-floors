// 燈柱旁的餵食盤。日間下來啄食，受驚或入夜回到橫木。整群只用兩批網格。
import * as T from 'three';
import {Kit,mat4 as M} from './build.js';
import {gardens} from './nature.js';
const smooth=x=>x*x*(3-2*x);
export function flight(b,dt,near,night,feed){
 if(near)b.wait=1.45+b.id*.28;
 else b.wait=Math.max(0,b.wait-dt);
 const target=near||night||b.wait>0?1:0;
 const rate=target?1.32:feed?1.08:.58;
 b.u=Math.min(1,Math.max(0,b.u+(target?rate:-rate)*dt));
 return smooth(b.u)
}
// 右手撒穀，放手後不再跟著手骨移動。每粒的落點均在盤緣之內。
export function toss(out,start,n,age){
 const t=Math.min(1,Math.max(0,(age-n*.018)/.44));
 out.set(start.x+(-3.66+.33*Math.cos(n*2.4)-start.x)*t,
  start.y+(.975-start.y)*t+.95*t*(1-t),
  start.z+(122.11+.17*Math.sin(n*1.72)-start.z)*t);
 return t
}
export function peck(u,night,feed,phase){
 if(night||u>=.15)return 0;
 return (1-smooth(u/.15))*Math.pow(Math.max(0,Math.sin(phase*(feed?6:2.7))),6)
}
export function roost(w,i,g,root,k){
 const x=-4.2,z=122,oak=0x80482a,trim=0xeab35a;
 k.box('wood',1.3,.084,.12,M(x,4.06,z),oak);
 k.box('wood',.86,.074,.55,M(x+.54,.91,z+.11),oak);
 k.beam('wood',[x,.39,z],[x+.82,.88,z],.061,.069,oak);
 for(const s of [-1,1]){
  k.box('plain',.88,.082,.037,M(x+.54,.97,z+.11+s*.26),trim);
  k.box('plain',.035,.082,.52,M(x+.54+.42*s,.97,z+.11),trim)
 }
 for(let n=0;n<28;n++)k.add('grain',new T.OctahedronGeometry(.025),M(x+.54+Math.cos(2.4*n)*.31,.966,z+.1+Math.sin(n*1.72)*.161),n%2?0xffcb50:0xffefab);
 const bird=new Kit(),wing=new Kit(),feather=gardens[i][5];
 const oval=(x,y,z,a,b,c,color)=>bird.add('plain',new T.SphereGeometry(1,8,6),M(x,y,z,0,0,0,a,b,c),color);
 oval(0,0,0,.092,.092,.152,0xba7640);
 oval(0,-.025,.029,.082,.072,.122,0xffdfac);
 oval(0,.064,.103,.078,.076,.078,0x604033);
 for(const s of [-1,1]){
  oval(s*.063,.077,.14,.013,.014,.013,0x10141c);
  bird.box('plain',.014,.065,.014,M(s*.039,-.101,0),trim);
  bird.box('plain',.043,.018,.16,M(s*.029,.027,-.164,.29,s*.11),0x644136)
 }
 bird.add('plain',new T.ConeGeometry(.03,.079,6),M(0,.054,.195,Math.PI/2),trim);
 for(let n=0;n<4;n++)wing.add('plain',new T.OctahedronGeometry(1),M(.132,.008,.068-n*.049,0,.15+n*.14,0,.161-n*.012,.021,.044),n===1?feather:0x704539);
 const count=g.q.low?2:3;
 const batch=(kit,n)=>{
  const geom=kit.build(w.mats,{cast:false}).children[0].geometry;
  const mesh=new T.InstancedMesh(geom,w.mats.plain,n);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;
  mesh.visible=false;root.add(mesh);return mesh
 };
 const bodies=batch(bird,count),wings=batch(wing,count*2);
 bodies.name='sparrows';wings.name='sparrowWings';
 const seeds=new T.InstancedMesh(new T.OctahedronGeometry(.035),new T.MeshBasicMaterial({color:0xffdf85}),g.q.low?9:15);
 seeds.name='scatteredGrain';seeds.frustumCulled=false;seeds.visible=false;root.add(seeds);
 const start=new T.Vector3(),grain=new T.Vector3();
 let released=false,elapsed=0;
 const flock=Array.from({length:count},(_,id)=>({id,u:1,wait:id*.41}));
 const pose=new T.Object3D(),joint=new T.Object3D(),matrix=new T.Matrix4();
 let time=i;
 w.anim.push((dt,p)=>{
  const c=g.crossing,d=Math.hypot(p.x-x-.54,p.z-z);
  bodies.visible=wings.visible=c?.i===i&&d<(g.q.low?17:25);
  seeds.visible=false;
  const age=c?.marketTime-19.35;
  if(!(age>=0&&age<.78))released=false;
  if(!bodies.visible)return;
  const night=g.W.night>.45,a=g.ally,feed=c.marketTime>=19&&c.marketTime<29;
  const near=d<1.84||(a?.on&&Math.hypot(a.p.x-x-.54,a.p.z-z)<1.7);
  const hand=c.walkers?.[0]?.h.b.HandR;
  if(!night&&hand&&age>=0&&age<.78){
   if(!released){hand.getWorldPosition(start);released=true;elapsed=age}
   else elapsed+=dt;
   let visible=0;
   for(let n=0;n<seeds.instanceMatrix.count;n++){
    const t=toss(grain,start,n,elapsed);
    if(t>0&&t<1)seeds.setMatrixAt(visible++,matrix.makeTranslation(grain.x,grain.y,grain.z))
   }
   seeds.count=visible;seeds.visible=visible>0;seeds.instanceMatrix.needsUpdate=true
  }
  time+=dt;
  for(const b of flock){
   const n=b.id,u=flight(b,dt,near,night,feed),air=4*u*(1-u),phase=time+n*2.3;
   const seat=n===0?-.49:n===1?.47:-.18;
   const perch=.23+n*.295;
   const dip=feed&&age<.78&&(!released||elapsed<.44)?0:peck(u,night,feed,phase);
   const bob=night?.005:.01;
   pose.position.set(x+perch+(seat-perch)*u+.52*air,1.085+3.14*u+bob*Math.sin(phase*4),z+.14*(1-u)+(.84+n*.26)*air);
   pose.rotation.set(.49*dip-.32*air,1.24+n*1.9+.17*Math.sin(phase*2)+u*1.36,0);
   pose.updateMatrix();bodies.setMatrixAt(n,pose.matrix);
   for(let side=0;side<2;side++){
    const sign=side?1:-1;
    joint.position.set(.062*sign,.024,0);
    joint.rotation.set(0,sign*1.21*(1-air),sign*(-.24+air*(.43+Math.sin(phase*36)*.97)));
    // 使用正縮放，避免實例網格反面剔除。
    joint.rotation.x=side?0:Math.PI;
    joint.rotation.order='ZYX';
    if(!side)joint.rotation.y=Math.PI+joint.rotation.y;
    joint.updateMatrix();wings.setMatrixAt(2*n+side,matrix.multiplyMatrices(pose.matrix,joint.matrix))
   }
  }
  bodies.instanceMatrix.needsUpdate=wings.instanceMatrix.needsUpdate=true
 });
 return {flock,bodies,wings,seeds}
}
