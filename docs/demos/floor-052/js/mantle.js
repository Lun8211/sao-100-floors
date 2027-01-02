// 市集工作披巾。固定肩線，Verlet 積分與經緯線長度約束，背部碰撞面隨身體轉向。
import * as T from 'three';
const cols=7,rows=9,step=1/90;
export function mantle(){
 const geometry=new T.PlaneGeometry(.36,.48,cols-1,rows-1);
 const attr=geometry.attributes.position,points=[],previous=[],links=[],colors=[];
 const edge=(i,j)=>links.push([i,j,points[i].distanceTo(points[j])]);
 for(let i=0;i<attr.count;i++){
  const r=Math.floor(i/cols),c=i%cols;
  const v=new T.Vector3((c-3)*(.041+r*.002),-r*.054,-.013*Math.cos(c*2.1)-r*.011);
  points.push(v);previous.push(v.clone());
  if(r)edge(i,i-cols);
  if(c)edge(i,i-1);
  if(r&&c){edge(i,i-cols-1);edge(i-1,i-cols)}
  const band=r===7||r===0||c===0||c===6||Math.abs(c-3)+Math.abs(r-4)===1;
  colors.push(...(band?[.95,.56,.14]:[.03,.08,.12]))
 }
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}));
 mesh.name='marketMantle';mesh.frustumCulled=false;
 mesh.position.set(0,1.32,-.23);
 let acc=0,time=0;
 const delta=new T.Vector3(),left=new T.Vector3(),right=new T.Vector3();
 function dye(tint){
  const a=geometry.attributes.color,col=new T.Color(tint);
  for(let i=0;i<a.count;i++)if(colors[i*3]<.1)a.setXYZ(i,.012+.09*col.r,.022+.09*col.g,.04+.09*col.b);
  a.needsUpdate=true
 }
 // 以兩側肩關節中點為支點，跟隨轉身和踏步，不繼承骨架的縮放。
 function anchor(h){
  h.b.UpperArmL.getWorldPosition(left);h.b.UpperArmR.getWorldPosition(right);
  h.root.worldToLocal(left);h.root.worldToLocal(right);
  const a=Math.atan2(right.z-left.z,left.x-right.x);
  mesh.rotation.y=T.MathUtils.clamp(Math.atan(Math.tan(a)),-.36,.36);
  mesh.position.lerpVectors(left,right,.5);
  // 不同服裝的骨架原點各異，將肩線限制在外衣的領口。
  mesh.position.x=T.MathUtils.clamp(mesh.position.x,-.044,.044);
  mesh.position.y=T.MathUtils.clamp(mesh.position.y+.025,1.29,1.345);
  mesh.position.z=T.MathUtils.clamp(mesh.position.z,-.035,.035);
  mesh.translateZ(-.205)
 }
 function update(dt,speed,wind,turn){
  // 讀檔或切換日程的瞬間位移不代表真實風速。
  speed=T.MathUtils.clamp(speed,0,1.4);
  acc+=Math.min(.15,dt);
  while(acc>=step){
   time+=step;acc-=step;
   for(let i=cols;i<points.length;i++){
    const p=points[i],old=previous[i],u=Math.floor(i/cols)/8;
    delta.subVectors(p,old).multiplyScalar(.97);old.copy(p);
    p.add(delta);
    p.x+=step*step*u*(wind*3+Math.max(-4,Math.min(4,turn)));
    p.y-=9.81*step*step;
    p.z-=step*step*u*(1.6+speed*6+.9*Math.sin(time*6+u*4+i%cols*.4))
   }
   for(let it=0;it<4;it++){
    for(const [i,j,len] of links){
     const a=points[i],b=points[j];
     delta.subVectors(a,b);
     delta.multiplyScalar((1-len/Math.max(.0001,delta.length()))*(j<cols?1:.5));
     a.sub(delta);if(j>=cols)b.add(delta)
    }
    for(let i=cols;i<points.length;i++){
     const row=Math.floor(i/cols);
     points[i].y=Math.min(-.032*row,points[i].y);
     points[i].z=Math.min(-.018-.085*Math.sin(row*Math.PI/9),points[i].z)
    }
   }
  }
  for(let i=0;i<points.length;i++){
   const p=points[i];attr.setXYZ(i,p.x,p.y,p.z)
  }
  attr.needsUpdate=true;geometry.computeVertexNormals()
 }
 update(0,0,0,0);return {mesh,update,dye,anchor}
}
