// MIT · ai_assisted: true · human_reviewed: true
// L3 全境步道：路段檢視表、遠處南門、兩間店的左右、路緣造型、護欄收頭與路口負載。
// 在 Node 建出真實的串流環境。不涵蓋著色器、霧、遮蔽與實際幀率。
import {register} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
 export function resolve(id,ctx,next){
  return id==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(id,ctx);
 }
`));
const noop=()=>{};
globalThis.Path2D=class {constructor(){return new Proxy({},{get:()=>noop})}};
const image=(w,h)=>({data:new Uint8ClampedArray(w*h*4)});
const gradient=()=>({addColorStop:noop});
globalThis.document={createElement(){
 const canvas={};
 const c=new Proxy({canvas,createImageData:image,getImageData:(x,y,w,h)=>image(w,h),
  createLinearGradient:gradient,createRadialGradient:gradient},{get:(obj,key)=>obj[key]??noop});
 canvas.getContext=()=>c;
 return canvas;
}};
const T=await import('three');
const {landscape}=await import(new URL('landscape.js',demo));
const {survey,kerbMark}=await import(new URL('causeway.js',demo));
const {links,places,radius,pose,canWalk,door}=await import(new URL('country.js',demo));

const world=new T.Scene();
const env=landscape(world,{weather:'clear',season:'spring',hour:11},false,false);
test.after(()=>env.dispose());
const far=new Set();world.traverse(o=>far.add(o));
const away=new T.Vector3(0,9000,0);
const stand=p=>{env.update(6,away);env.update(6,new T.Vector3(p.x,p.y,p.z))};
const triangles=o=>{
 const g=o.geometry;
 return (g.index?g.index.count:g.attributes.position.count)/3*(o.isInstancedMesh?o.count:1);
};
// Every placed primitive as its unit shape, matrix, colour and world box half extents.
function pieces(streamed){
 const rows=[],m=new T.Matrix4(),c=new T.Color();
 world.traverse(o=>{
  if(!o.isInstancedMesh||o.instanceMatrix.usage!==T.StaticDrawUsage||far.has(o)===streamed)return;
  for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,m);o.getColorAt(i,c);
   const e=m.elements;
   rows.push({type:o.geometry.type,m:m.clone(),hex:c.getHex(),x:e[12],y:e[13],z:e[14],
    sx:Math.hypot(e[0],e[1],e[2]),sy:Math.hypot(e[4],e[5],e[6]),
    dy:(Math.abs(e[1])+Math.abs(e[5])+Math.abs(e[9]))/2,tris:triangles(o)/o.count});
  }
 });
 return rows;
}
// Left of the outbound walker is +u, ahead is +w, as in causeway.js.
function frame(q){
 const c=Math.cos(q.yaw),s=Math.sin(q.yaw);
 return {
  local:p=>({u:(p.x-q.x)*c-(p.z-q.z)*s,v:p.y-q.y,w:(p.x-q.x)*s+(p.z-q.z)*c}),
  world:(u,v,w)=>new T.Vector3(q.x+u*c+w*s,q.y+v,q.z-u*s+w*c)
 };
}
function holds(piece,point){
 const v=point.clone().applyMatrix4(piece.inverse??=piece.m.clone().invert());
 if(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))>=.5)return false;
 if(piece.type==='CylinderGeometry')return Math.hypot(v.x,v.z)<.5;
 if(piece.type==='ConeGeometry')return Math.hypot(v.x,v.z)<(.5-v.y)*.5;
 if(['IcosahedronGeometry','SphereGeometry'].includes(piece.type))return v.length()<.5;
 return true;
}
const near=(a,b,d)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<d;
const south=links[1],gateAt=pose(south,south.length-28);
const hall={x:places.hall[0],y:places.hall[1],z:places.hall[2],yaw:pose(links[3],0).yaw};

test('L3.1 路段檢視表：八地九路都有雙向定位，未解鎖的路另列',t=>{
 const rows=survey(),none={has:()=>false,world:{}},full={has:()=>true,world:{lift:true,brake:true}};
 assert.equal(rows.length,9);
 assert.deepEqual([...new Set(rows.flatMap(r=>[r.a,r.b]))].sort(),Object.keys(places).sort());
 for(const r of rows){
  for(const dir of ['forward','reverse']){
   const [first,second]=r[dir];
   assert.ok(first.d<=30&&second.d>first.d,`road ${r.id} ${dir}`);
   for(const mark of r[dir]){
    assert.ok([mark.x,mark.y,mark.z,mark.d].every(Number.isFinite));
    assert.ok(Math.hypot(mark.x,mark.z)<radius&&mark.d<r.length);
   }
  }
  assert.ok(canWalk(r.id,full));
  const name=k=>places[k][3];
  t.diagnostic([r.id,name(r.a)+'→'+name(r.b),r.length.toFixed(1)+' m',
   '正向 '+r.forward.map(m=>m.kind+'@'+m.d.toFixed(0)).join(' '),
   '反向 '+r.reverse.map(m=>m.kind+'@'+m.d.toFixed(0)).join(' '),
   canWalk(r.id,none)?'開放':'未解鎖'].join('　'));
 }
 assert.deepEqual(rows.filter(r=>!canWalk(r.id,none)).map(r=>r.id),[6,7,8]);
 assert.equal(rows[1].reverse[0].kind,'cityGate');
 // The lake road has ramparts, lighthouses and bridge gates. The name in the
 // table has to be the thing that stands at that distance.
 const shore=pieces(false),[rampart,bridge]=[rows[0].forward[1],rows[0].reverse[1]];
 const beam=m=>shore.some(p=>p.type==='BoxGeometry'&&Math.abs(p.sx-10.1)<1e-6&&near(p,{...m,y:m.y+9.5},.05));
 const footing=m=>shore.some(p=>p.type==='CylinderGeometry'&&Math.abs(p.sy-31)<1e-6&&near(p,{...m,y:m.y-15},12));
 assert.deepEqual([rampart.kind,bridge.kind],['rampart','bridgeGate']);
 assert.ok(footing(rampart)&&!beam(rampart),'rampart towers at '+rampart.d);
 assert.ok(beam(bridge)&&!footing(bridge),'bridge gate at '+bridge.d);
 const {forward,reverse}=rows[0].kerb;
 assert.ok(forward.d<=24&&reverse.d<=24,'a finial before each mouth arch');
});

test('L3.2 遠處南門：雙塔燈室等高、尖頂高差 2.6 m，門洞淨空，鯨徽高出胸牆，沒有新入口',t=>{
 const {local,world:at}=frame(gateAt);
 const gate=pieces(false).map(p=>({...p,...local(p)})).filter(p=>Math.abs(p.u)<19&&Math.abs(p.w)<3.2&&p.v>-6);
 const top=(lo,hi,side)=>Math.max(...gate.filter(p=>p.u*side>lo&&p.u*side<hi).map(p=>p.v+p.dy));
 const towers=[1,-1].map(s=>top(5.7,11.05,s)),wings=[1,-1].map(s=>top(11.1,18,s));
 const rims=[1,-1].map(s=>gate.find(p=>p.type==='CylinderGeometry'&&Math.abs(p.u-s*8.2)<.01&&Math.abs(p.sx-6.2)<.001));
 assert.ok(rims.every(p=>p&&Math.abs(p.v-13.2)<.001)&&Math.abs(rims[0].v-rims[1].v)<1e-6);
 assert.ok(Math.abs(towers[0]-towers[1]-2.6)<.001,'distinct spires above the paired lantern rooms');
 assert.ok(towers.every(h=>h>19)&&wings.every(h=>h>6&&h<8.2));
 const parapet=Math.max(...gate.filter(p=>p.type==='BoxGeometry'&&Math.abs(p.u)<7).map(p=>p.v+p.dy));
 const wheel=gate.filter(p=>p.type==='CylinderGeometry'&&Math.abs(p.u)<.01&&Math.abs(p.w)<.01&&p.v>10);
 assert.equal(wheel.length,3);
 assert.ok(wheel[0].sx>3.99&&wheel[0].v+wheel[0].sx/2>parapet+1.5&&parapet<towers[0]-5);
 // Flukes on both faces, lit with the lamps.
 for(const side of [-1,1])assert.ok(gate.filter(p=>p.type==='IcosahedronGeometry'&&p.w*side>1.8&&p.v>12).length>=4);
 // The full carriageway under the arch, to well above a walker and a rider.
 stand(gateAt);
 const all=[...pieces(false),...pieces(true)].filter(p=>near(p,gateAt,40));
 for(let u=-4.1;u<=4.11;u+=.41)for(const v of [.3,1,1.8,3,4.5,5.5])for(const w of [-1.6,0,1.6]){
  const hit=all.find(p=>holds(p,at(u,v,w)));
  assert.ok(!hit,`${hit?.type} in the gateway at ${u.toFixed(2)}, ${v}, ${w}`);
 }
 for(const v of [7,9,10.3])assert.ok(!all.some(p=>holds(p,at(0,v,0))),'open to the crown');
 // The streamed arch no longer stands inside the gate.
 const arch=pieces(true).map(p=>({...p,...local(p)})).filter(p=>Math.abs(p.u)<6&&Math.abs(p.w)<1.2&&p.v>6.5);
 assert.equal(arch.length,0);
 assert.deepEqual(door('hall',{has:()=>false,world:{}}),['outside','home']);
 assert.deepEqual(Object.keys(env).sort(),['dispose','loaded','update']);
 t.diagnostic(`towers ${towers.map(v=>v.toFixed(1)).join('/')} m, wings ${wings[0].toFixed(1)} m, parapet ${parapet.toFixed(1)} m, wheel top ${(wheel[0].v+wheel[0].sx/2).toFixed(1)} m, ${gate.reduce((n,p)=>n+p.tris,0)} triangles within 19 m`);
});

test('L3.3 兩間店：面朝北門時綠門在左、圓窗與藍棚在右，兩條進城路線一致，面數遠低於近景',t=>{
 const jade=0x196355,canopy=0x2d5969,glass=0xffbc69;
 const hex=n=>new T.Color(n).getHex(),parts=pieces(false).filter(p=>near(p,hall,34));
 for(const q of [hall,pose(south,south.length)]){
  const {local}=frame(q),rows=parts.map(p=>({...p,...local(p)}));
  const doors=rows.filter(p=>p.hex===hex(jade)),tents=rows.filter(p=>p.hex===hex(canopy));
  assert.ok(doors.length>=3&&doors.every(p=>p.u>14&&p.u<26),'green door on the left');
  assert.ok(tents.length>=1&&tents.every(p=>p.u<-14&&p.u>-26),'blue canopy on the right');
  const round=rows.filter(p=>p.type==='CylinderGeometry'&&p.hex===hex(glass)&&Math.abs(p.sx-2.1)<1e-6);
  // The inn has one in each gable, the florist a fanlight over the door.
  assert.deepEqual(round.map(p=>[Math.sign(p.u),Math.round(p.v*10)/10]).sort(),[[-1,8.7],[-1,8.7],[1,3]]);
 }
 for(const side of [1,-1]){
  const centre=frame(hall).world(side*21,0,0);
  const count=parts.filter(p=>Math.hypot(p.x-centre.x,p.z-centre.z)<7.5).reduce((n,p)=>n+p.tris,0);
  assert.ok(count>200&&count<1500,`${count} triangles`);
  t.diagnostic(`${side>0?'花冠鋪':'旅店'}縮影 ${count} 面（check-inn.mjs 的近景上限為 24,000）`);
  // The lawn is three metres below the threshold. Paving has to lie under
  // the door, across the front and all the way to the compass.
  const {world:at}=frame({x:centre.x,y:hall.y,z:centre.z,yaw:hall.yaw-side*Math.PI/4});
  const paved=(u,w)=>parts.some(p=>holds(p,at(u,-.1,w)));
  for(const u of [-4,-2,0,2,4])for(const w of [3.7,5,6.3])assert.ok(paved(u,w),`no terrace at ${u}, ${w}, side ${side}`);
  for(let k=0;k<=1;k+=.05)assert.ok(paved(-side*(4+k*10.85),5+k*9.85),`gap on the way to the compass, side ${side}, ${k.toFixed(2)}`);
 }
});

test('L3.4 路緣造型：往湖與回城各在行進方向右側，兩端岔口前各兩座，避開路燈、旗桿與攤棚',()=>{
 const road=links[0],L=road.length,ds=[];
 for(let d=16;d<=L-16;d+=4)ds.push(d);
 const lake=ds.filter(d=>kerbMark(d,L,true)),city=ds.filter(d=>kerbMark(d,L,false));
 assert.deepEqual(lake.slice(0,2),[20,36]);
 assert.ok(city.slice(-2).every(d=>L-d<40)&&L-city.at(-1)<24);
 for(const set of [lake,city])for(let i=1;i<set.length;i++)assert.ok(set[i]-set[i-1]<=48);
 assert.ok(lake.every(d=>d%32!==12)&&city.every(d=>d%32!==0&&d%36!==0));
 assert.ok([...lake,...city].every(d=>d>84||d%24!==16));
 assert.ok(!lake.some(d=>city.includes(d)));
 // 4.0 m from the centre line. check-landscape.mjs probes the 3.47 m walkable half width.
 for(const [d,side,type,size] of [[lake[0],-1,'IcosahedronGeometry',.95],[city.at(-1),1,'CylinderGeometry',1.15]]){
  stand(pose(road,d));
  const finial=p=>p.type===type&&Math.abs(p.sx-size)<1e-6;
  const here=x=>pieces(true).filter(p=>finial(p)&&near(p,{...pose(road,d,x),y:pose(road,d).y+4.85},.5)).length;
  assert.ok(here(side*4)>=1,'finial at '+d);
  assert.equal(here(-side*4),0);
  const post=pieces(true).filter(p=>p.type==='CylinderGeometry'&&near(p,{...pose(road,d,side*4),y:pose(road,d).y+2.6},.05));
  assert.equal(post.length,1);
 }
});

test('L3.5 護欄收頭：橋面欄杆在廣場前以收頭柱結束',()=>{
 for(const [id,d] of [[0,856],[2,568]]){
  const road=links[id];
  assert.ok(d-4<=road.length-16&&d>road.length-16);
  stand(pose(road,d));
  for(const side of [-1,1]){
   const q=pose(road,d,side*4);
   const post=pieces(true).filter(p=>p.type==='BoxGeometry'&&Math.abs(p.sy-1.8)<1e-6&&near(p,{...q,y:pose(road,d).y+.45},.05));
   assert.equal(post.length,1,`road ${id} side ${side}`);
  }
 }
});

test('L3.6 路口負載：八個路口都低於門檻，常駐遠景批次不回升',t=>{
 const base=[...far].filter(o=>o.isMesh).reduce((n,o)=>n+triangles(o),0);
 // 649,534 before the plaza rims moved into the streamed sections.
 assert.ok(base<600000,base+' triangles always drawn');
 let worst=['',0];
 for(const [name,[x,y,z]] of Object.entries(places)){
  stand({x,y,z});
  let count=0,meshes=0;
  world.traverse(o=>{if(o.isMesh){count+=triangles(o);meshes++}});
  // Whole scene with no culling, before the hero and the interface. Budget 1.2 M and 120 calls.
  assert.ok(count<1000000&&meshes<100,`${name} ${count} ${meshes}`);
  // Same landmarks and polygon counts, fewer draw batches than the
  // original one-mesh-per-80m-section implementation.
  const previous={lake:[51,624672],fields:[62,888832],hall:[57,808290],tower:[90,823450]};
  if(previous[name]){
   const [batches,faces]=previous[name];
   assert.ok(meshes<batches,`${name} must still share batches across sections`);
   assert.equal(count,faces,`${name} geometry was lost or duplicated`);
  }
  if(count>worst[1])worst=[name,count];
  t.diagnostic(`${places[name][3]} ${env.loaded} 區段 ${meshes} 批次 ${count} 面`);
 }
 assert.equal(worst[0],'fields');
 t.diagnostic(`常駐 ${base} 面，最高負載路口 ${places[worst[0]][3]} ${worst[1]} 面`);
});
