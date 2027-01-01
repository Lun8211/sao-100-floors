// 鐵頷的全身護甲：四腿的疊甲、膝甲、踝環，肩與臀的披甲，以及一路排到尾根的脊甲。
// 一整副護甲綁在王自己的骨架上，只多一次繪製。尺寸由模型的頂點量出來，所以貼著身形走。
import * as T from 'three';
import {smooth} from './util.js';
import {chased} from './glaze.js';
const BRASS=0xce8932,EDGE=0xffdb83,FILL=[0x223145,0x39455b,0x882d21],TAU=Math.PI*2;
export function regalia(b){
  let body=null;b.m?.traverse(o=>{if(o.isSkinnedMesh&&/^BossBody(_1)?$/.test(o.name))body=o;});
  if(!body)return {update(){},dispose(){}};
  const sk=body.skeleton,index={},own={};sk.bones.forEach((q,i)=>{index[q.name]=i;own[i]=[];});
  // 每塊骨頭帶著哪些頂點，換成骨頭自己的座標
  const v=new T.Vector3(),scan=m=>{const p=m.geometry.attributes.position,si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;
    for(let i=0;i<p.count;i++){let k=0;for(let j=1;j<4;j++)if(sw.getComponent(i,j)>sw.getComponent(i,k))k=j;const n=index[m.skeleton.bones[si.getComponent(i,k)].name];v.fromBufferAttribute(p,i).applyMatrix4(m.bindMatrix).applyMatrix4(sk.boneInverses[n]);own[n].push([v.x,v.y,v.z]);}};
  scan(body);
  const pos=[],col=[],bar=[],loc=[],ids=[],c=new T.Color(),inv=sk.boneInverses.map(m=>new T.Matrix4().copy(body.bindMatrix).invert().multiply(new T.Matrix4().copy(m).invert()));
  let bone=0;const tri=(p,q,r,hex)=>{c.setHex(hex);[p,q,r].forEach((a,i)=>{v.set(...a).applyMatrix4(inv[bone]);pos.push(v.x,v.y,v.z);loc.push(...a);col.push(c.r,c.g,c.b);bar.push(+(i===0),+(i===1),+(i===2));ids.push(bone);});},quad=(p,q,r,s,h)=>{tri(p,q,r,h);tri(p,r,s,h);};
  // 一片甲：沿著軸 A→B，角度 a0→a1，貼著身體往外 lift，四邊捲起金邊，中間起稜
  const X=new T.Vector3(),Y=new T.Vector3(),Z=new T.Vector3();
  function limb(name,to){bone=index[name];const e=new T.Vector3(...to),len=e.length();Y.copy(e).normalize();Z.set(0,0,1).addScaledVector(Y,-Y.z).normalize();X.crossVectors(Y,Z);
    const pts=own[bone].map(p=>{v.set(...p);const x=v.dot(X),z=v.dot(Z);return [v.dot(Y)/len,Math.atan2(x,z),Math.hypot(x,z)];});
    const rad=(t,a)=>{for(const [dt,da] of [[.10,.35],[.18,.6],[.4,1.2],[9,9]]){const q=pts.filter(p=>Math.abs(p[0]-t)<dt&&Math.abs(Math.atan2(Math.sin(p[1]-a),Math.cos(p[1]-a)))<da).map(p=>p[2]).sort((x,y)=>x-y);if(q.length>5)return q[Math.floor(q.length*.86)];}return .3;};
    const at=(t,a,r)=>[0,1,2].map(i=>Y.getComponent(i)*len*t+(X.getComponent(i)*Math.sin(a)+Z.getComponent(i)*Math.cos(a))*r);return {rad,at,len};}
  function plate(L,t0,t1,a0,a1,{lift=.05,fill=0,n=6,point=0,flare=0}={}){
    const rows=[[0,.01],[.0,.055],[.13,.055],[.16,.03],[.5,.075],[.84,.03],[.87,.055],[1,.055],[1,.0]],grid=rows.map(([u,h],j)=>Array.from({length:n+1},(_,i)=>{const k=i/n,mid=1-Math.abs(k*2-1),t=t0+(t1-t0)*u+point*mid*u,a=a0+(a1-a0)*k;const e=i===0||i===n;return L.at(t,a,L.rad(Math.min(1,Math.max(0,t0+(t1-t0)*u)),a)+lift+(e?.0:h)+flare*u+(mid>.95?.02:0));}));
    for(let j=0;j<rows.length-1;j++)for(let i=0;i<n;i++){const rim=j<3||j>4||i===0||i===n-1;quad(grid[j][i],grid[j][i+1],grid[j+1][i+1],grid[j+1][i],rim?(j===1||j===6?EDGE:BRASS):FILL[(fill+i)%FILL.length]);}}
  const stud=(p,n,r,h)=>{const N=v.set(...n).normalize().clone(),U=new T.Vector3(N.y,N.z,N.x).cross(N).normalize(),W=N.clone().cross(U),q=k=>[0,1,2].map(i=>p[i]+r*(U.getComponent(i)*Math.cos(k*TAU/6)+W.getComponent(i)*Math.sin(k*TAU/6))),top=p.map((x,i)=>x+N.getComponent(i)*h);for(let k=0;k<6;k++)tri(q(k),q(k+1),top,k%2?EDGE:BRASS);};
  const off=n=>{const p=sk.bones[index[n]];const m=new T.Matrix4().copy(sk.boneInverses[index[n]]).invert();return m;},rel=(a,z)=>{v.setFromMatrixPosition(off(z)).applyMatrix4(sk.boneInverses[index[a]]);return v.toArray();};
  for(const f of ['F','H'])for(const [q,s] of [['L',1],['R',-1]]){
    // 小腿：三片疊甲、膝甲與踝環；大腿外側兩片肩甲
    const lo=limb(f+q+2,rel(f+q+2,f+q+3)),sg=Math.sign(X.x)||1,out=s*sg*.55;
    for(let i=0;i<3;i++)plate(lo,.20+i*.23,.50+i*.23,out-1.25,out+1.25,{lift:.05-.012*i,fill:i,point:.05});
    plate(lo,.90,1.02,-3.14,3.14,{lift:.05+.03,n:12,fill:1});
    for(let i=0;i<7;i++){const a=out-1.05+i*.35,p=lo.at(.29,a,lo.rad(.29,a)+.05+.05);stud(p,[0,1,2].map(k=>X.getComponent(k)*Math.sin(a)+Z.getComponent(k)*Math.cos(a)),.035,.04);}
    {const a=0,r=lo.rad(.06,0)+.05+.02,tip=lo.at(-.02,0,r+.22),ring=[[-.20,-.0],[-.10,-.62],[.12,-.72],[.26,0],[.12,.72],[-.10,.62]].map(([t,k])=>lo.at(t,k,lo.rad(Math.max(0,t),k)+.05));for(let i=0;i<6;i++)tri(ring[i],ring[(i+1)%6],tip,i%2?FILL[0]:BRASS);}
    const up=limb(f+q+1,rel(f+q+1,f+q+2)),sx=Math.sign(X.x)||1,o2=s*sx*1.45;
    for(let i=0;i<3;i++)plate(up,-.18+i*.28,.22+i*.28,o2-.95+.08*i,o2+.95-.08*i,{lift:.10-.035*i,fill:i+1,n:8,point:.12,flare:.06});
  }
  // 背脊：一節一節的脊甲，跟著脊椎彎
  const ridge=(name,z0,z1,k,big)=>{bone=index[name];const pts=own[bone];for(let i=0;i<k;i++){const z=z0+(z1-z0)*(i+.5)/k,w=Math.abs(z1-z0)/k*.62,q=pts.filter(p=>Math.abs(p[2]-z)<w*1.3&&Math.abs(p[0])<.35).map(p=>p[1]).sort((a,b)=>a-b);if(!q.length)continue;const y=q[Math.floor(q.length*.92)]+.10,h=big*(.75+.35*Math.sin(i*1.9+1)),W=.46;
      for(const s of [-1,1]){const a=[0,y+.10,z+w],d=[s*W,y-.16,z+w*.55],e=[s*W*1.15,y-.30,z-w*.8],f=[0,y+.04,z-w*1.15],m=[s*W*.52,y+.10,z-w*.1];tri(a,d,m,BRASS);tri(d,e,m,EDGE);tri(e,f,m,BRASS);tri(f,a,m,FILL[i%FILL.length]);
        tri([s*.13,y+.06,z+w*.55],[s*.02,y+h,z-w*.85],[0,y+.05,z+w*.95],EDGE);tri([s*.13,y+.06,z+w*.55],[0,y+.03,z-w*.9],[s*.02,y+h,z-w*.85],i%2?FILL[0]:BRASS);stud([s*W*.80,y-.10,z],[s*.5,1,0],.05,.05);}}};
  ridge('Chest',.7,-1.0,4,.62);ridge('Spine',.95,-.95,4,.66);ridge('Hips',.9,-1.0,4,.52);
  const g=new T.BufferGeometry(),n=ids.length;for(const [k,a] of [['position',pos],['color',col],['bar',bar],['lc',loc]])g.setAttribute(k,new T.Float32BufferAttribute(a,3));
  g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids.flatMap(i=>[i,0,0,0]),4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(ids.flatMap(()=>[1,0,0,0]),4));g.computeVertexNormals();
  const u={lit:{value:0},gone:{value:0},beat:{value:0}},m=new T.SkinnedMesh(g,chased(new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.33,metalness:.5}),u,true));
  m.name='Regalia';m.frustumCulled=false;m.castShadow=!b.G?.q.low;m.position.copy(body.position);m.quaternion.copy(body.quaternion);m.scale.copy(body.scale);body.parent.add(m);m.bind(sk,body.bindMatrix);
  return {mesh:m,u,update(dt){const {st,phase,t}=b;u.beat.value+=dt;u.lit.value=phase===3?(st==='shift'?smooth(.85,2.15,t):1):0;u.gone.value=st==='dead'?smooth(1.0,2.1,t):0;m.visible=u.gone.value<1;},dispose(){m.removeFromParent();g.dispose();m.material.dispose();}};
}
