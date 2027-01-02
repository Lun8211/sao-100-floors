// 糧道王印。每個骨節合併一次，與鐵頷共用麥穗金工著色器。
import * as T from 'three';
import {Kit,mat4} from './build.js';
import {chased} from './glaze.js';

const enamel=[0x154563,0x447788,0x126679,0x7e221b,0x274660,0x432163,0x60277b,0x172d3b,0x256586,0x6d2521];
const gold=0xd3a15f,edge=0xffdc99,steel=0x293341;
export function crown(f,id){
 const uniform={lit:{value:0},gone:{value:0},beat:{value:0}};
 const material=chased(new T.MeshStandardMaterial({vertexColors:true,metalness:.48,roughness:.29,side:T.DoubleSide}),uniform);
 const tint=enamel[id],trim=[1,4,8,9].includes(id)?0xabcdda:gold;
 const parts=[],fans=[];
 function bone(name,fn){
  const joint=f.m.getObjectByName(name);
  if(!joint)throw new Error('Missing chief joint '+name);
  const k=new Kit();
  function gem(x,y,z,w,h,d,c,rz=0,rx=0){
   k.add('coat',new T.OctahedronGeometry(1),mat4(x,y,z,rx,0,rz,w,h,d),c)
  }
  function plate(x,y,z,w,h,d,c,rz=0){
   k.add('coat',new T.DodecahedronGeometry(1),mat4(x,y,z,0,0,rz,w,h,d),c)
  }
  function crest(x,y,z,s,teeth){
   k.at(mat4(x,y,z,0,0,0,s),q=>{
    for(let n=0;n<2;n++)q.add('coat',new T.TorusGeometry(.18+n*.065,.019,5,20),null,n?trim:edge);
    for(let n=0;n<teeth;n++){
     const a=n*Math.PI*2/teeth;
     gem(.218*Math.sin(a),.218*Math.cos(a),0,.037,.072,.026,edge,-a)
    }
    gem(0,0,0,.135,.215,.09,tint);gem(0,0,.06,.075,.124,.071,edge)
   })
  }
  function tusk(x,y,z,dx,dy,dz,r){
   for(let j=0;j<6;j++){
    const u=j/6,v=(j+1)/6,at=t=>[x+dx*(t+.24*Math.sin(Math.PI*t)),y+dy*t,z+dz*t*t];
    k.beam('coat',at(u),at(v),r*(1-u),r*(1-u),j===0||j===3?trim:j<3?steel:edge,7)
   }
  }
  fn({gem,plate,crest,tusk,k});
  const mesh=k.build({coat:material}).children[0],geo=mesh.geometry;
  const bars=new Float32Array(geo.attributes.position.count*3);
  for(let j=0;j<bars.length/3;j++)bars[j*3+j%3]=1;
  geo.setAttribute('bar',new T.BufferAttribute(bars,3));
  mesh.name='王印-'+id+'-'+name;joint.add(mesh);parts.push(mesh);
  return mesh
 }
 const guard=f.base==='guard',weevil=f.base==='weevil';
 const sides=[-1,1],size=guard?1:weevil?1.08:.64;
 bone(guard?'head':weevil?'Thorax':'Head',({plate,gem,tusk,crest,k})=>{
  const y=weevil?.29:.095,z=weevil?.26:.095;
  k.at(mat4(0,y,z,0,0,0,size),()=>{
   plate(0,.05,0,.278,.165,.263,tint);
   for(const s of sides){
    gem(.158*s,.022,.19,.085,.26,.07,trim,s*-.36);
    gem(.102*s,.015,.232,.079,.024,.032,edge,s*.27);
    tusk(s*.165,.105,0,s*(id===4?.52:.30),id===3?.22:.4+id%3*.09,id===1?-.42:.08,.13);
    if(id===1||id===8)for(let n=0;n<3;n++)tusk(s*(.26+.05*n),.2+n*.09,-.03,s*.15,.18,-.16,.055)
   }
   crest(0,.169,.215,.51,6+id);
   if(id===5||id===7)k.add('coat',new T.TorusGeometry(.48,.022,6,32),mat4(0,.16,-.19),trim);
   if(id===4)for(let s of sides)tusk(.145*s,-.035,.21,.08*s,-.38,.15,.078)
  })
 });
 if(!weevil)bone(guard?'body':'Chest',({crest,gem,plate})=>{
  const y=guard?.6:.01,z=guard?.39:.22,s=guard?1:.55;
  for(let n=0;n<3;n++){
   plate(0,y-.13*s*n,z-.11*s,.52*s-n*.04*s,.18*s,.13*s,n===1?trim:tint);
   for(let a of sides)gem(a*.28*s,y-.14*s*n,z,.19*s,.055*s,.046*s,trim,a*.35)
  }
  crest(0,y-.075*s,z+.07*s,s,8+id)
 });
 for(const s of sides){
  const suffix=s>0?'L':'R';
  const wing=bone(guard?'arm'+suffix:weevil?'L1'+suffix+'a':'F'+suffix+'1',({gem,plate,crest,tusk,k})=>{
   const size=guard?1:weevil?.65:.41;
   k.at(mat4(guard?0:weevil?0:s*.145,guard?0:weevil?.04:.12,0,0,0,0,size),()=>{
    for(let n=0;n<3;n++){
     plate(s*.07,-.13*n,0,.39-.027*n,.24,.42-.017*n,tint);
     plate(s*.07,-.13*n-.036,0,.396-.027*n,.196,.425-.017*n,trim)
    }
    const count=[3,5,4,2,4,3,7,5,6,3][id];
    for(let n=0;n<count;n++){
     const a=n/(count-1),h=.32+Math.sin(a*3.14)*.31;
     gem(s*(.19+.27*a),.13+h*.28,.25-a*.56,.125,h,.115,n%2?trim:tint,-s*(.27+.59*a),-.24);
    }
    if(weevil)tusk(s*.11,.12,.2,s*.24,.18,.64,.17);
    crest(s*.084,0,.406,.66,5+id)
   })
  });fans.push([s,wing])
 }
 const motion=chiefMotion(f,id);
 let pulse=0,phase=false;
 return {parts,uniform,motion,
  update(t,dt){
   const cast=f.special?.cast,charge=cast?1-cast.left/cast.d:0;
   if(!phase&&f.hp<=f.max/2){phase=true;pulse=1}
   pulse=Math.max(0,pulse-dt*1.8);
   const glow=phase?.38:.07;
   uniform.beat.value=t;
   uniform.lit.value=T.MathUtils.damp(uniform.lit.value,glow+.04*Math.sin(t*3)+charge*1.85+pulse*1.6,14,dt);
   uniform.gone.value=f.alive?0:Math.min(1,f.t*1.35);
   for(const [s,m] of fans)m.rotation.z=s*(.025*Math.sin(t*2.7+id)+.22*charge-.17*pulse)
  },
  impact(){pulse=1;motion.impact()},
  dispose(){motion.cancel();for(const m of parts){m.removeFromParent();m.geometry.dispose()}material.dispose()}
 }
}

// 直接沿用骨架的出力幀，讓武器落地時刻對齊原有判定。
export function windup(f,d){
 const [clip,t]=f.base==='rat'?['bite',.65]:f.base==='weevil'?['pinch',.84]:
  f.special.k===0||f.special.k===3?['punch',1.28]:['slam',1.17];
 f.an(clip,.12,t/d)
}
export function shock(g,c,id){
 const tint=['#ffd27f','#96f1ff','#8edfff','#ff8855','#c3e9ff','#ceacff','#ffa9ef','#ffe0a0','#90ffe2','#ffb57f'][id];
 const {x,y,z,r,a,w,ang}=c;
 if(!w&&!ang)g.fx.ring(c,r,tint,.48);
 const count=g.q.low?22:44;
 for(let j=0;j<count;j++){
  const u=(j+.5)/count,b=a+(u-.5)*(ang?ang*2:Math.PI*2),l=w?u*r:r*(.87+.13*Math.sin(7*b));
  const X=x+(w?Math.sin(a)*l+Math.cos(a)*w*(j%2?1:-1):Math.sin(b)*l);
  const Z=z+(w?Math.cos(a)*l-Math.sin(a)*w*(j%2?1:-1):Math.cos(b)*l);
  const Y=g.env.floorY(X,Z)+.14;
  g.fx.add(1,X,Y,Z,(X-x)*.18,2+j%5,(Z-z)*.18,.32+.04*(j%4),.22,tint,.96,-8,1,.18);
  if(j%3===0)g.fx.dust(new T.Vector3(X,Y,Z),3,1.8,.6,.4)
 }
 if(Math.hypot(g.p.p.x-x,g.p.p.z-z)<r+4)g.shake(.10)
}

// 在每幀原始動畫上疊加關節偏轉。先還原再取樣，避免未打關鍵幀的骨節累積旋轉。
// 每列為骨節、轉軸、蓄力角度、擊發角度、動作延遲比例。
const tells=[
 [['body','y',-.38,.22],['armR','x',-.56,.25,.1],['armL','z',.2,-.08]],
 [['Chest','z',-.24,.22],['Neck','x',.35,-.17],['Tail1','y',.7,-.68,.08],['Tail2','y',.48,-.38,.14]],
 [['Thorax','y',-.45,.44],['Head','y',-.32,.26,.06],['L1La','z',.31,-.08],['L1Ra','z',-.21,.15]],
 [['body','x',.24,-.12],['armR','z',-.39,.16,.05],['armR','x',-.64,.34,.12],['head','x',-.19,.11]],
 [['Thorax','x',-.32,.27],['Snout','x',-.37,.21,.09],['L1La','x',-.44,.18],['L1Ra','x',-.44,.18]],
 [['Spine','y',.28,-.35],['Tail1','y',-.78,.96,.03],['Tail2','y',-.64,.72,.11],['Tail3','y',-.55,.64,.16]],
 [['body','x',-.2,.21],['armL','x',-.61,.19],['armR','x',-.61,.19],['head','x',.24,-.12,.08]],
 [['Chest','x',.27,-.17],['Neck','x',-.32,.16,.03],['Jaw','x',.41,.03,.1],['Tail1','x',-.32,.3]],
 [['body','y',.46,-.48],['armR','z',-.55,.24],['armR','x',-.47,.28,.06],['head','y',-.28,.24]],
 [['Thorax','x',.22,-.17],['Head','x',.36,-.35,.06],['Snout','x',.31,-.35,.12],['Wing','x',-.19,.08]]
];
export function chiefMotion(f,id){
 const bind=new Map();
 const tracks=tells[id].map(([name,axis,load,hit,delay=0])=>{
  const bone=f.m.getObjectByName(name);
  if(!bone)throw Error('缺少骨節 '+name);
  if(!bind.has(bone))bind.set(bone,new T.Quaternion());
  return {bone,turn:axis==='x'?'rotateX':axis==='y'?'rotateY':'rotateZ',load,hit,delay}
 });
 const smooth=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);
 let active=false,rest=0;
 function restore(){
  if(active)for(const [bone,q] of bind)bone.quaternion.copy(q);
  active=false
 }
 return {
  restore,
  cancel(){restore();rest=0},
  impact(){rest=.32},
  apply(dt){
   const cast=f.special?.cast;
   if(!cast&&!rest)return;
   const u=cast?1-cast.left/cast.d:1;
   const release=cast?1:smooth(rest,0,.32);
   for(const [bone,q] of bind)q.copy(bone.quaternion);
   active=true;
   for(const {bone,turn,load,hit,delay} of tracks){
    const pull=smooth(u,delay,.64+delay*.35);
    const drive=smooth(u,.74+delay*.5,1);
    bone[turn]((load*pull*(1-drive)+hit*drive)*release)
   }
   rest=Math.max(0,rest-dt)
  }
 }
}

// 與紅區使用相同的前向軸、半寬、半角及半徑。
export function inStrike({x,z,a,r,w,ang},p){
 const dx=p.x-x,dz=p.z-z,front=dx*Math.sin(a)+dz*Math.cos(a);
 if(w)return front>0&&front<r&&Math.abs(dx*Math.cos(a)-dz*Math.sin(a))<w;
 const d=Math.hypot(dx,dz);
 return d<r&&(!ang||front>d*Math.cos(ang))
}
