import {roost} from './roost.js';
import {habitat} from './habitat.js';
import {open,terrain} from './basin.js';
export {terrain};
import {bazaar} from './bazaar.js';
import {counter} from './craft.js';
import {district} from './districts.js';
import {surroundings} from './living.js';
// 八驛共用懸穀城的屋舍、葉輪與材質。場景卸載時只回收本區建立的資源。
import * as T from 'three';
import {Kit,mat4 as M} from './build.js';
import {granary,gateway,stall,barrel,sheaf,crate} from './street.js';
import {treeGeo} from './hedgerow.js';
import {mill} from './freight.js';
import {lantern} from './city.js';
import {Colliders,rng,TAU,clamp} from './util.js';
import {spur,spurGap,homeGate,southGate,charts,routes,passages,accents,radius,distance} from './routes.js';

const clay='#a74833',oak='#74432b',gold='#e5ae50',cream='#ffe7ac';
const grass=[0x997238,0x96a54c,0xc06a37,0x93634b,0x998e79,0x526e4d,0x796962,0xc49545];
const ramp=n=>clamp(n,0,1);
const lane=(i,z)=>Math.sin((z-88)*.034)*ramp((88-z)/50)*(8+2*i);
export function confine(i,p){
 const d=Math.abs(p.z);
 if(open(i,p.z)&&d>248&&Math.abs(p.x)<11){
  const edge=3.25+Math.max(0,262-d)*.48;
  p.x=clamp(p.x,-edge,edge);p.z=clamp(p.z,-301,301);return
 }
 const a=Math.hypot(p.x,p.z);if(a>radius){p.x*=radius/a;p.z*=radius/a}
}
export function road(i,x,z){
 return Math.min(spurGap(i,x,z),open(i,z)&&Math.abs(z)>157?Math.abs(x):Infinity,Math.abs(x-lane(i,z)),Math.abs(z-55-8*Math.sin(x*.06)),
  Math.abs(Math.hypot(x,z)-130),Math.abs(z+112+8*Math.sin(x*.045)));
}
function soil(i,low,root,own,clock){
 const n=low?180:256,geo=new T.PlaneGeometry(548,548,n,n).rotateX(-Math.PI/2);
 const p=geo.attributes.position,col=new Float32Array(p.count*3),base=new T.Color(grass[i]);
 const path=new T.Color('#dcb281'),tile=new T.Color([0xba915c,0x8aaca2,0x9b6042,0xbc754f,0x7d8493,0x48696c,0x716468,0xc2a77a][i]),c=new T.Color(),R=rng(80+i);
 for(let j=0;j<p.count;j++){
  const x=p.getX(j),z=p.getZ(j),y=terrain(i,x,z),v=Math.hypot(x,z-122);
  p.setY(j,y);
  const strip=Math.sin(Math.floor((x+z*.27)/23)*10+Math.floor(z/38)+i);
  c.copy(base).multiplyScalar(.65+.24*strip+.22*R()+.14*Math.sin(z*.27+x*.04));
  c.lerp(path,ramp((6.2-road(i,x,z))*.44)).lerp(tile,ramp((32-v)*.6));
  c.multiplyScalar(.85+.17*R()).toArray(col,j*3)
 }
 geo.setAttribute('color',new T.BufferAttribute(col,3));geo.computeVertexNormals();
 // 岩圈外面是整層的地，這張網格只留到那裡
 {const I=geo.index.array,out=[],far=n=>Math.hypot(p.getX(n),p.getZ(n))>273;for(let n=0;n<I.length;n+=3)if(!far(I[n])||!far(I[n+1])||!far(I[n+2]))out.push(I[n],I[n+1],I[n+2]);geo.setIndex(out)}
 const mat=own(new T.MeshStandardMaterial({vertexColors:true,roughness:1}));
 mat.onBeforeCompile=s=>{
  s.uniforms.harvestTime=clock;
  s.vertexShader='varying vec3 farm;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfarm=position;');
  s.fragmentShader=`varying vec3 farm;uniform float harvestTime;
   float chaff(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yxz+33.33);return fract((a.x+a.y)*a.z);}
   `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
    vec2 p=farm.xz;
    float fine=1.-smoothstep(.04,.45,length(fwidth(p)));
    float edge=smoothstep(29.,31.,length(p-vec2(0.,122.)));
    vec2 row=p*vec2(1.2,2.4);row.x+=floor(row.y)*.5;
    vec2 f=abs(fract(row)-.5);
    float grout=smoothstep(.44,.499,max(f.x,f.y));
    float brick=.90+.22*chaff(floor(row))-.28*grout;
    float turf=.86+.08*sin(p.x*1.5+p.y*.47+1.7*harvestTime+sin(p.y*.3));
    float wave=turf+.17*chaff(floor(p*1.7))+.08*sin(p.y*.25+p.x*4.2);
    float speck=chaff(floor(p*6.2));
    wave*=mix(1.,.65,smoothstep(.935,1.,speck));
    float track=abs(abs(p.x)-1.17);
    wave*=1.-.19*(1.-smoothstep(.04,.19,track))*smoothstep(26.,44.,p.y)*(1.-smoothstep(78.,92.,p.y));
    diffuseColor.rgb*=mix(1.,mix(brick,wave,edge)+.19*(chaff(floor(p*22.))-.5),fine);
   `)
 };
 const o=new T.Mesh(geo,mat);o.receiveShadow=true;o.name='terraces';root.add(o)
}
function inst(parent,geo,mat,array,cast=false){
 const o=new T.InstancedMesh(geo,mat,array.length);
 array.forEach(([m,c],n)=>{o.setMatrixAt(n,m);if(c!=null)o.setColorAt(n,new T.Color(c))});
 o.castShadow=cast;o.receiveShadow=true;parent.add(o);return o
}
function grove(w,i,R,free,root,own,low,clock){
 const trees=[[],[]],stones=[],grain=[];
 const basic=own(new T.MeshStandardMaterial({roughness:.9,flatShading:true}));
 for(let n=0;n<(i===5?620:285);n++){
  const a=TAU*R(),r=42+R()*212,x=r*Math.cos(a),z=r*Math.sin(a);
  if(!free(x,z,3)||road(i,x,z)<6||Math.hypot(x,z-122)<45)continue;
  const y=w.ground(x,z),h=3+R()*6;
  if(i===4||i===6||R()<.21){
   const scale=i===4||i===6?1.4:.54;
   stones.push([M(x,y-.32,z,R()*.35,a,0,h*.4,h*scale,h*.56),R()<.5?0x807975:0x695f54]);
   w.col.circle(x,z,h*.4);if(i!==6||R()>.24)continue
  }
  w.col.circle(x,z,h*.043);
  const paint=i===5?[0x436353,0x58866b,0x7eab67]:[0xae4724,0xd9842b,0xe8b744,0x948132];
  trees[R()<.42?0:1].push([M(x,y-.15,z,0,a,0,.52+.094*h),paint[Math.floor(R()*paint.length)]])
 }
 for(let n=0;n<112;n++){
  const a=n*TAU/112,r=256+R()*20;
  if(open(i,Math.cos(a))&&Math.abs(r*Math.sin(a))<38)continue;
  stones.push([M(r*Math.sin(a),5,r*Math.cos(a),.15,a,.24,19,12+24*R(),18),i===4?0x786252:0x796e5e]);
 }
 for(let n=0;n<55;n++)R(); // 遠山拿掉了，外面現在是走得到的地。亂數照樣抽，樹和麥的位置才不會變
 for(let j=0;j<2;j++)inst(root,treeGeo(j,low?48:86,i*8+j+1),w.orchardMaterial||basic,trees[j]);
 const rock=new T.IcosahedronGeometry(1,1),p=rock.attributes.position;
 for(let j=0;j<p.count;j++){
  const d=1+.13*Math.sin(p.getX(j)*8+p.getY(j)*9+p.getZ(j)*5);
  p.setXYZ(j,d*p.getX(j),d*p.getY(j),d*p.getZ(j))
 }
 rock.computeVertexNormals();inst(root,rock,basic,stones);
 // 一塊田只畫一批穗。根部固定，穗尖沿風向錯開相位。
 const verts=[],colors=[];
 for(let n=0;n<(low?35:72);n++){
  const x=R()*3.6-1.8,z=R()*3.6-1.8,h=.55+R()*.6;
  for(let j=0;j<2;j++){
   const a=R()*3.14,u=.082*Math.cos(a),v=.082*Math.sin(a);
   verts.push(x-u,0,z-v,x+u,0,z+v,x+.08,h,z);
   colors.push(.32,.21,.08,.5,.32,.09,1,.84,.31)
  }
 }
 const blades=new T.BufferGeometry();
 blades.setAttribute('position',new T.Float32BufferAttribute(verts,3));blades.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 blades.computeVertexNormals();
 const straw=own(new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}));
 straw.onBeforeCompile=s=>{
  s.uniforms.harvestTime=clock;s.uniforms.harvestWind=w.wind;
  s.vertexShader='uniform float harvestTime,harvestWind;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec3 loc=(instanceMatrix*vec4(position,1.)).xyz;
   float gust=harvestWind*smoothstep(110.,168.,loc.x)*(1.-smoothstep(66.,100.,abs(loc.z)));
   transformed.xz+=vec2(.42,.907)*position.y*position.y*gust*(.38+.1*sin(loc.x*.3-harvestTime*5.));
   transformed.x+=position.y*position.y*(.12+.21*sin(loc.x*.62+loc.z*.24+harvestTime*2.2));`)
 };
 for(let z=-170;z<193;z+=3.4)for(let x=-170;x<173;x+=3.4){
  if(Math.hypot(x,z)>209||Math.hypot(x,z-122)<34||road(i,x,z)<5||Math.sin(x*.072+i)+Math.cos(z*.09)<(i>2&&i<7?1.5:.34))continue;
  grain.push([M(x,w.ground(x,z)-.07,z,0,0,0,1,.58+R()*.57,1),i===5||i===6?0x6e8961:0xe8bd75])
 }
 const tiles=new Map();
 for(const item of grain){
  const m=item[0].elements,a=Math.floor(m[12]/56),b=Math.floor(m[14]/56),id=a*100+b;
  if(!tiles.has(id))tiles.set(id,{x:a*56+28,z:b*56+28,list:[]});
  tiles.get(id).list.push(item)
 }
 const field=[];
 for(const {x,z,list} of tiles.values()){
  const patch=inst(root,blades,straw,list);patch.name='wheat';field.push({patch,x,z})
 }
 return p=>{for(const {patch,x,z} of field)patch.visible=Math.hypot(x-p.x,z-p.z)<(low?106:166)}
}
function tower(k,x,y,z,i,h){
 k.at(M(x,y,z),()=>{
  const kiln=i===3,shaft=i===6;
  k.cyl(kiln?'brick':'stone',4.6,3.8,h+2,M(0,h*.5-1,0),kiln?clay:cream,14);
  for(let j=0;j<=4;j++)k.cyl('iron',4.76-j*.19,4.76-j*.19,.36,M(0,h*j/4,0),'#594e45',14);
  for(let j=0;j<12;j++)k.at(M(0,0,0,0,j*Math.PI/6),()=>{
   k.beam('wood',[0,0,4.42],[0,h,3.8],.25,.22,oak);
   k.box('glass',.62,2.4,.17,M(.86,h*.80,3.73),cream)
  });
  if(kiln){
   k.cyl('brick',3.8,1.7,7,M(0,h+3.5,0),clay,14);
   k.cyl('glow',1.8,1.9,.3,M(0,h+7,0),gold,14)
  }else{
   k.cyl('slate',5.25,.18,shaft?2:6,M(0,h+(shaft?1:3),0),accents[i],14);
   k.cyl('brass',.32,.08,4,M(0,h+6,0),gold)
  }
 })
}
function* buildVillage(w,i,col,root,free,g){
 const zone=new T.Group(),k=new Kit();root.add(zone);zone.name='market';
 // 一種街屋建一次，同材質的構件重複實例化。
 for(let j=0;j<3;j++){
  const house=new Kit(),list=[];
  granary(house,{floors:1+(i+j)%3,seed:52+i*3+j,pal:i+j,gable:['step','bell','plain'][j]});
  barrel(house,2.45,0,4.7);crate(house,1.7,0,4.9,.74);lantern(house,-2,2.8,4.48,1.5);
  for(const side of [-1,1])for(let n=0;n<2;n++){
   const z=101+(n*3+j)*8.8,x=side*(n===0&&j===0||n===1&&j===2?12:16);
   if(!free(x,z,6))continue;
   const a=-side*Math.PI/2;list.push([M(x,0,z,0,a)]);col.box(x,z,7.1,8.2,a)
  }
  for(const part of house.build(w.mats).children){
   inst(zone,part.geometry,part.material,list,part.castShadow).name=part.name
  }
  yield
 }
 for(const s of [-1,1]){
  k.at(M(s*6.5,0,130,0,-s*1.12),()=>stall(k,{kind:(i+(s>0?1:0))%3,c:s<0?clay:'#388480',seed:52+i}));
  col.box(s*6.5,130,3.75,2.4,-s*1.12);
  for(let n=2;n<6;n++){
   const x=s*4.2,z=136-7*n;
   k.box('wood',.16,4.1,.16,M(x,2,z),oak);
   lantern(k,x,3.8,z,2.2);
   if(n%2)continue;
   k.beam('iron',[x,3.8,z],[0,3.04,z],.045,.05,oak);
   for(let j=0;j<6;j++){
    const h=3.04+.123*j;
    k.box('cloth',.41,.61,.04,M((j+.5)*s*.69,h-.24,z,0,0,s*.16),j%2?cream:accents[i])
   }
  }
 }
 k.at(M(0,0,93),()=>gateway(k,11));for(const x of [-6.65,6.65])col.box(x,93,2.4,2.8);
 w.roost=roost(w,i,g,zone,k);
 bazaar(w,i,zone);yield;counter(w,i,zone,k);yield;w.activate=district(w,i,zone,k);yield;
 zone.add(k.build(w.mats));
 return zone
}
function works(w,i,root,free){
 const k=new Kit(),R=rng(i+521);
 const sets=[
  [[-22,75],[24,77],[36,73],[-35,72]], [[-21,68],[22,72],[-41,46],[53,26]],
  [[-24,68],[24,68]], [[-26,69],[24,65],[37,71],[-37,71]],
  [[-15,67],[15,67]], [[-21,77],[23,78]], [[-19,70],[19,70]], [[-24,75],[23,75],[-39,67],[38,69]]
 ];
 for(const [j,[x,z]] of sets[i].entries()){
  if(!free(x,z,6))continue;
  if(i===1||i===0&&j===0||i===7&&j>1)mill(w,root,k,x,z,j%2);
  else{
   tower(k,x,w.ground(x,z),z,i,12+R()*9+(i===7?10:0));w.col.circle(x,z,4.6)
  }
 }
 for(let n=0;n<10;n++){
  const a=n*TAU/10+i*.23,x=148*Math.cos(a),z=148*Math.sin(a);
  if(!free(x,z,7)||Math.hypot(x,z-122)<48)continue;
  if((n+i)%4===0)mill(w,root,k,x,z,n%2);
  else {tower(k,x,w.ground(x,z),z,i,8+9*R());w.col.circle(x,z,4.6)}
 }
 // 驛道車輪、隘口支架、螢燈拱廊、銅井絞架、高台金秤。
 for(let n=0;n<8;n++){
  const z=83-n*14,x=lane(i,z),y=w.ground(x,z);
  if(i===2){
   const X=x+(n%2?1:-1)*7.5;
   if(!free(X,z,4))continue;
   k.at(M(X,w.ground(X,z),z,0,n*.3),()=>{
    k.box('boards',2.75,.24,4.7,M(0,.99,0),oak);
    for(const s of [-1,1]){
     k.box('wood',.22,.85,4.65,M(s*1.42,1.53,0),clay);
     for(const t of [-1,1])k.at(M(s*1.61,.91,t*1.5,0,1.571),()=>{
      k.add('wood',new T.TorusGeometry(.86,.112,6,16),null,oak);
      for(let j=0;j<6;j++)k.box('wood',.092,1.7,.1,M(0,0,0,0,0,j*.524),cream)
     })
    }
    crate(k,.3,1.1,1,1.2);barrel(k,-.22,1.1,-1)
   });w.col.box(X,z,3.3,4.7,n*.3)
  }else if([4,5,6].includes(i)){
   const h=i===6?9:6;
   for(const s of [-1,1]){
    k.beam('wood',[x+6*s,y-2,z],[x+5*s,y+h,z],.47,.47,oak);
    k.beam('wood',[x+5*s,y+h-2,z],[x+3*s,y+h,z],.35,.35,oak);
    lantern(k,x+3.9*s,y+h-1.58,z,2.85)
   }
   k.box('wood',12.6,.47,.46,M(x,y+h,z),oak);
   if(i===6)k.add('brass',new T.TorusGeometry(1,.18,6,20),M(x,y+h,z),gold)
  }
 }
 for(const z of [-72, ...(i===7?[66]:[])]){
  const y=w.ground(0,z);
  for(const s of [-1,1]){
   k.cyl('stone',1.8,1.1,22,M(s*12,y+9,z),'#b08a57',10);
   w.col.circle(s*12,z,1.85);
   k.beam('brass',[s*8,y+16,z],[s*8,y+10,z],.11,.1,gold);
   k.cyl('brass',1.8,2.5,1,M(s*8,y+10,z),gold,12);
   k.box('cloth',1.45,8,.12,M(s*10,y+11,z),accents[i])
  }
  k.box('wood',27,.8,1,M(0,y+16,z),oak);
  k.add('brass',new T.TorusGeometry(3.9,.32,7,40),M(0,y+16,z),gold);
  for(let n=0;n<16;n++)k.at(M(0,y+16,z,0,0,n*TAU/16),()=>{
   k.box('brass',.16,4.8,.21,M(0,2.4,0),gold);k.add('glow',new T.OctahedronGeometry(.29),M(0,4.85,0),cream)
  })
 }
 // 留出村莊、故事點和頭目戰場的動線。
 for(const a of [-1,1])for(let n=0;n<32;n++){
  const z=87-5*n,x=lane(i,z)+a*6.1;
  if(!free(x,z,3)||n%6<2||Math.abs(z+48)<16||[4,5,6].includes(i))continue;
  const y=w.ground(x,z);
  k.cyl('wood',.115,.09,1.42,M(x,y+.56,z),oak,6);
  k.cyl('iron',.12,.12,.11,M(x,y+1.15,z),gold,7);
  if(n%6===2){lantern(k,x,y+1.64,z,2.3);continue}
  const x1=lane(i,z+5)+a*6.1;
  for(const h of [.52,1.03])k.beam('wood',[x,y+h,z],[x1,w.ground(x1,z+5)+h,z+5],.17,.12,'#99653f')
 }
 root.add(k.build(w.mats))
}
// 風哨的木架與路燈共用靜態批次。葉片以累積角度轉動，不因風勢切換跳幀。
function watchpost(w,i,root,g,own){
 const k=new Kit(),fan=new Kit(),tone=accents[i],mark=charts[i].find(m=>m.kind==='vane');
 const {x,z}=mark,y=w.ground(x,z),axis=x+4.6,h=w.ground(axis,z);
 for(let n=0;n<7;n++){
  const a=130+n*10,b=spur(i,a)+(n%2?7:-7),v=w.ground(a,b);
  if(charts[i].some(m=>Math.hypot(a-m.x,b-m.z)<3))continue;
  k.cyl('wood',.16,.11,2.2,M(a,v+.95,b),oak,6);
  k.box('cloth',.57,1,.05,M(a,v+1.35,b,.05,Math.PI/2),tone);
  lantern(k,a,v+2.35,b,1.6)
 }
 w.col.circle(axis,z,1.35);
 k.at(M(axis,h,z),()=>{
  k.cyl('stone',1.55,1.15,2,M(0,.65,0),0x977e67,8);
  k.cyl('wood',.56,.33,10,M(0,5,0),oak,8);
  for(const a of [-1,1]){
   k.beam('wood',[0,.4,a*1.15],[0,6,0],.29,.29,oak);
   k.box('cloth',.11,3,1.02,M(0,3.5,a*1.3),tone);
   lantern(k,-.36,5.2,a*1.32,2)
  }
  k.box('wood',.45,.27,4,M(0,5.1,0),oak);
  for(let j=0;j<16;j++){
   const a=j*TAU/16;
   k.add('glow',new T.OctahedronGeometry(.125),M(-.68,9+4.45*Math.cos(a),4.45*Math.sin(a)),i===5?0x96fffa:cream)
  }
  k.add('brass',new T.TorusGeometry(4.45,.085,6,40),M(-.58,9,0,0,Math.PI/2),gold);
  // 依地域使用貨垛、水槽、車輪、煙囪、岩錐、螢燈、纜盤與雙秤。
  for(const a of [-1,1])k.at(M(0,0,a*4.2),()=>{
   if(i===0){crate(k,0,0,0,1.7);sheaf(k,0,1.7,0)}
   if(i===1)for(const s of [-1,1])k.box('wood',4,.65,.18,M(0,.72,s*.6),oak);
   if(i===2)for(const r of [1.45,.42])k.add('iron',new T.TorusGeometry(r,.15,5,18),M(0,1.45,0,0,Math.PI/2),tone);
   if(i===3)k.cyl('stone',1.18,.76,6,M(0,2.8,0),clay,9);
   if(i===4)for(let n=0;n<3;n++)k.add('stone',new T.DodecahedronGeometry(1),M(0,n*1.55+.5,0,.2,n,.1,1.6-n*.3,1.12,1.42-n*.22),0x817a75);
   if(i===5){k.cyl('wood',.14,.1,6,M(0,3,0),oak);for(let j=1;j<=3;j++)lantern(k,0,j*2,0,3)}
   if(i===6)for(let j=0;j<7;j++)k.cyl('brass',1,1,.28,M(0,1,j*.3-.9,Math.PI/2),j%2?oak:gold,12);
   if(i===7){k.beam('iron',[0,8,-a*4.2],[0,4,0],.1,.1,gold);k.cyl('brass',.7,1.5,1.7,M(0,3.3,0),gold,12)}
  })
 });
 k.add('brass',new T.TorusGeometry(1.2,.08,5,26),M(x,y+.11,z,Math.PI/2),gold);
 // 風哨背後分層配置木柵與矮樹，留出路面和互動點。
 for(let j=-7;j<=7;j++){
  const a=215+Math.cos(j*.7)*3,b=z+j*3,v=w.ground(a,b);
  if(charts[i].some(m=>Math.hypot(a-m.x,b-m.z)<3.2))continue;
  k.cyl('wood',.15,.1,2,M(a,v+.75,b),oak,6);
  if(j%3===0)lantern(k,a,v+2,b,1.65);
  if(j<7)for(const dy of [.5,1.15]){
   const u=215+Math.cos((j+1)*.7)*3;
   k.beam('wood',[a,v+dy,b],[u,w.ground(u,b+3)+dy,b+3],.16,.16,oak)
  }
  const height=4+1.6*Math.cos(j*4+i);
  k.cyl('wood',.24,.1,height,M(a+4,v+height/2,b),oak,6);
  for(let n=0;n<3;n++)k.add('plain',new T.IcosahedronGeometry(1,0),M(a+4+Math.sin(n*3.7),v+height+.75*n,b+Math.cos(n*4),.2,j,.1,2.2,2,2),i===5?[0x285962,0x348177,0x549973][n]:[0x8d4429,0xba5e22,0xda9236][n])
 }
 root.add(k.build(w.mats));
 const count=[6,4,8,5,3,7,8,6][i];
 for(let j=0;j<count;j++)fan.at(M(0,0,0,0,0,j*TAU/count),()=>{
  fan.box('wood',.15,4.1,.2,M(0,2,0),oak);
  fan.box('cloth',.83,2.6,.07,M(.43,2.65,0,0,.28),j%2?cream:tone);
  fan.box('brass',.91,.12,.12,M(.4,3.92,0),gold)
 });
 fan.add('glow',new T.OctahedronGeometry(.68),M(0,0,.24),tone);
 const wheel=fan.build(w.mats);wheel.name='windWheel';root.add(wheel);
 wheel.position.set(axis-1,h+9,z);wheel.rotation.order='YXZ';wheel.rotation.y=-Math.PI/2;
 const light=own(new T.MeshBasicMaterial({color:i===5?0x85fff5:0xffdd81,toneMapped:false}));
 const dust=new T.InstancedMesh(new T.OctahedronGeometry(1),light,g.q.low?42:84);
 dust.frustumCulled=false;root.add(dust);
 const matrix=new T.Matrix4();let phase=0;
 return (t,p,dt)=>{
  const wind=g.crossing?.i===i?g.crossing.breeze||0:0;
  w.wind.value=wind;
  wheel.rotation.z-=dt*(.24+wind*2.7);
  dust.visible=distance(mark,p)<96;
  if(!dust.visible)return;
  phase+=dt*(.09+wind*.47);
  for(let n=0;n<dust.count;n++){
   const u=(phase+n*.618034)%1,r=(.024+wind*.051)*Math.sin(Math.PI*u);
   matrix.makeScale(r,r,r*2.6).setPosition(x-7+Math.sin(n*13)*8+u*10,
    y+3.9+Math.sin(n*7+t*2)*1.3+u*wind*2,z+20*u-10);
   dust.setMatrixAt(n,matrix)
  }
  dust.instanceMatrix.needsUpdate=true
 }
}
// 章節機關只讀取既有進度，重訪直接呈現完成狀態。
function station(w,i,m,g){
 const k=new Kit(),part=new Kit(),tone=accents[i],id=2*i+m.n;
 const ring=(kit,x,y,z,r,c=gold)=>kit.add('brass',new T.TorusGeometry(r,.065,6,28),M(x,y,z),c);
 const panel=(kit,x,y,z,a,b,c)=>kit.box('wood',a,b,.15,M(x,y,z),c);
 const beam=(kit,a,b)=>kit.beam('iron',a,b,.09,.09,0x534738);
 const axle=(kit,x,y,z,r)=>kit.cyl('brass',r,r,.28,M(x,y,z,Math.PI/2),gold,12);
 k.box('stone',2.6,.44,1.65,M(0,.08,0),0x796a5c);
 for(const s of [-1,1]){
  panel(k,s*1.04,1.02,-.46,.21,1.62,oak);
  k.box('brass',.29,.14,.26,M(s*1.04,1.72,-.46),gold)
 }
 panel(k,0,.68,-.45,2.3,.21,oak);
 lantern(k,-1.04,2.05,-.46,1.4);
 let pivot=[0,1.15,0],move;
 switch(id){
  case 0:case 6:{ // 麩皮或灰燼滑落，露出斗底印記
   const ash=id===6;
   k.cyl(ash?'stone':'wood',.51,.94,.74,M(0,.65,0),ash?clay:oak,10);
   k.cyl('brass',.92,.92,.06,M(0,1.03,0),gold,10);
   pivot=[0,1.1,0];
   for(let n=0;n<23;n++)part.add('plain',new T.IcosahedronGeometry(.16,0),M(.69*Math.cos(n*2.4)*Math.sqrt(n/23),.16*(1-n/23),.69*Math.sin(n*2.4)*Math.sqrt(n/23)),ash?0x554d48:0xd59747);
   move=(o,u)=>{o.position.y=1.1-.54*u;o.scale.setScalar(1-.98*u)};break
  }
  case 1:
   for(const s of [-1,1])panel(k,s*.57,1.1,0,.89,1.5,oak);
   part.box('wood',.22,1.18,.46,null,tone);panel(part,0,.6,0,.52,.13,gold);
   move=(o,u)=>{o.position.y+=u;o.rotation.z=-u*.36};break;
  case 2:case 3:case 13:{
   const drive=id===13;
   ring(part,0,0,0,.78,drive?0xbd6631:tone);axle(part,0,0,.04,.2);
   for(let j=0;j<8;j++){
    const a=j*TAU/8,x=Math.sin(a),y=Math.cos(a);
    beam(part,[0,0,0],[x*.78,y*.78,0]);
    if(drive)ring(k,x*.91,1.15+y*.91,-.11,.13)
   }
   if(id===3){beam(part,[0,0,.24],[.6,0,.24]);axle(part,.6,0,.35,.09)}
   move=(o,u)=>{o.rotation.z=-u*(id===3?4.5:7.1);o.position.z=(1-u)*(id===3?.58:.08)};break
  }
  case 4:case 5:case 12:{
   const book=id===5;
   pivot=[0,.84,-.4];
   k.box('wood',2,.25,1.32,M(0,.65,.1),oak);
   if(id===4)for(const s of [-1,1])ring(k,s*.76,.51,.69,.38,oak);
   part.box(book?'plain':'wood',1.78,.1,1.1,M(0,0,.55),book?cream:id===4?oak:0xab613a);
   for(let j=0;j<5;j++)part.box('brass',1.36,.03,.038,M(0,.065,.21+j*.17),book?oak:gold);
   if(id===12)part.add('brass',new T.TorusGeometry(.38,.065,5,8),M(0,.12,.55,Math.PI/2),tone);
   move=(o,u)=>o.rotation.x=-u*(book?.84:1.32);break
  }
  case 7:case 8:{
   for(let j=0;j<4;j++)for(let a=-1;a<=1;a++)if(j!==2||a)
    panel(k,a*.66,.5+j*.39,0,.62,.36,id===7?clay:0x665e54);
   panel(part,0,0,0,.62,.36,tone);panel(part,0,0,.09,.22,.18,gold);
   pivot=[0,1.28,0];move=(o,u)=>o.position.z=(id===7?1-u:u)*.79;break
  }
  case 9:
   ring(k,0,1.15,0,.9);for(let j=-2;j<=2;j++)panel(part,0,j*.29,0,1.47,.25,tone);
   move=(o,u)=>o.rotation.y=u*1.44;break;
  case 10:case 11:{
   if(id===10){
    lantern(k,.62,1.55,0,2);ring(part,0,.36,0,.25);
    panel(part,0,-.29,0,.11,.8,gold);panel(part,.12,-.6,0,.26,.13,gold);
    move=(o,u)=>{o.position.y+=u*.62;o.scale.setScalar(1-.97*u)}
   }else{
    crate(k,0,.3,0,1.38);pivot=[0,1.23,.75];ring(part,0,0,0,.37);panel(part,0,-.22,0,.63,.44,tone);
    move=(o,u)=>{o.rotation.z=u*1.55;o.position.x+=u*.53}
   }break
  }
  case 14:
   for(const s of [-1,1]){
    crate(k,s*.63,.31,0,1.14);panel(part,s*.63,0,.61,.22,.85,clay);axle(part,s*.63,0,.72,.15)
   }
   move=(o,u)=>{o.position.y+=.66*u;o.rotation.z=u*.16};break;
  case 15:
   panel(k,0,1.55,-.24,.23,2.55,oak);panel(k,0,2.62,0,2.34,.16,gold);
   for(const s of [-1,1]){
    beam(part,[s*.82,1.23,0],[s*.82,0,0]);
    part.cyl('brass',.22,.49,.51,M(s*.82,0,0),gold,10)
   }
   move=(o,u)=>{o.position.y=.61+.78*u;o.rotation.z=(1-u)*.18};break
 }
 const group=k.build(w.mats),o=part.build(w.mats);
 group.name='story'+id;group.add(o);o.name='mechanism';
 let t;
 function update(dt){
  const goal=Number((g.crossing?.s.step||0)>3*i+m.n);
  t=t==null?goal:clamp(t+Math.sign(goal-t)*Math.min(Math.abs(goal-t),dt/1.05),0,1);
  o.position.set(...pivot);move(o,t*t*(3-2*t));o.userData.progress=t
 }
 update(0);w.anim.push(update);return group
}
function props(w,i,root,near,g){
 const templates={},gems=[];
 for(const m of charts[i]){
  if(['npc','foe','chief','vane'].includes(m.kind))continue;
  const kind=m.kind;
  if(kind!=='story'&&!templates[kind]){
   const k=new Kit();
   if(kind==='box'){
    crate(k,0,0,0,1.28);k.box('brass',.38,.46,.15,M(0,.91,.67),gold);
    for(const x of [-.44,.44])k.box('iron',.089,1.38,1.34,M(x,.69,0),'#985135')
   }else if(kind==='ore'){
    for(let n=0;n<6;n++)k.add('brass',new T.OctahedronGeometry(1),M(Math.cos(n)*.34,.39,Math.sin(n)*.34,0,n,.28,.26,.49+.12*n,.26),n%2?gold:'#59958a')
   }else{
    const port=kind==='port';
    for(const s of port?[-1,1]:[0]){
     const x=s*3.3;
     k.cyl('stone',.63,.49,.55,M(x,.22,0),'#a7937f');
     k.box('wood',.35,3.2,.35,M(x,1.6,0),oak);
     for(let a=0;a<2;a++)k.at(M(x,2.51-a*.65,.23,0,0,a?.06:-.06),()=>{
      k.box('wood',2.58,.56,.21,null,oak);
      k.box('plain',2.43,.44,.06,M(0,0,.115),a?clay:'#27666b');
      k.box('brass',1.67,.048,.035,M(0,0,.164),cream);
      const dir=a?1:-1;
      for(const t of [-1,1]){
       k.box('brass',.28,.055,.04,M(.78*dir,t*.078,.17,0,0,-dir*t*.54),cream);
       k.add('brass',new T.OctahedronGeometry(.085),M(t*1.1,0,.16),gold)
      }
     });
     lantern(k,x,3.48,0,2.56)
    }
    if(port)k.add('brass',new T.TorusGeometry(2.5,.083,5,38),M(0,.08,0,Math.PI/2),gold)
   }
   const p=k.build(w.mats,{cast:false});p.name=kind;templates[kind]=p
  }
  const group=kind==='story'?station(w,i,m,g):templates[kind].clone();
  if(kind==='story'&&m.n===1||kind==='port'&&i===7)surroundings(w,i,m,g,group);
  group.position.set(m.x,w.ground(m.x,m.z),m.z);
  const y=kind==='story'?3.2:kind==='port'?4:kind==='box'||kind==='ore'?2:4.3;
  const gem=new T.Mesh(new T.OctahedronGeometry(.27),w.mats.glow);
  const color=new T.Color(kind==='box'?0xffc549:kind==='ore'?0x71efda:0xffe195);
  gem.geometry.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:gem.geometry.attributes.position.count},()=>color.toArray()).flat(),3));
  gem.scale.y=1.65;group.add(gem);gems.push([gem,y]);root.add(group);near.push([m,group])
 }
 return gems
}
function bridges(w,i,root){
 const k=new Kit();
 for(const {side:s,to} of passages(i)){
  const tone=accents[Math.max(i,to)];
  k.at(M(0,0,0,0,s<0?Math.PI:0),()=>{
   k.at(M(0,0,246),()=>gateway(k,10));
   for(const side of [-1,1])w.col.box(side*6.15,s*246,2.4,2.8);
   // 橋下是一道乾溝，兩岸各堆幾塊護腳石
   for(const a of [-1,1])for(let j=0;j<4;j++)for(const z of [271,298.5])
    k.add('stone',new T.DodecahedronGeometry(1),M(a*(5.5+j*3.4),-3.2-j*.5,z,.07,j,.04,2.6,3.6,2.4),j%2?0x93745e:0x79675e);
   for(let n=0;n<60;n++){
    k.box('wood',8,.32,.495,M(0,-.14,270.25+n*.5),n%4?0xae8360:0x95704e)
   }
   for(const a of [-1,1]){
    const x=a*3.85;
    for(let n=0;n<=10;n++){
     const z=270+3*n,h=n===1?10:1.55;
     {
      k.box('wood',.4,h+5,.4,M(x,(h-5)/2,z),oak);
      if(n%2||n===10)lantern(k,x,h+.28,z,2);
      if(n===1){
       k.box('cloth',1.28,4,.09,M(x+a*.92,6,z),tone);
       k.beam('wood',[x,8,z],[x+a*1.72,8,z],.18,.18,oak)
      }
     }
     if(n===10)continue;
     const sag=j=>2.6+7.4*((10-j)/9)**2;
     k.beam('iron',[x,sag(n),z],[x,sag(n+1),z+3],.12,.12,0x604136,7);
     k.beam('iron',[x,1,z],[x,sag(n),z],.05,.05,gold,6);
     for(const y of [.55,1.23])k.box('wood',.17,.19,3,M(x,y,z+1.5),oak)
    }
   }
   k.box('wood',9,.5,.5,M(0,9,273),oak);
   k.add('brass',new T.TorusGeometry(1.13,.12,6,28),M(0,8.3,273),gold);
   k.add('glow',new T.OctahedronGeometry(.52),M(0,8.3,273),tone)
  })
 }
 const g=k.build(w.mats);g.name='grainBridges';root.add(g)
}
// 南門兩側共用銅框、翼形燈與流動的金色麥粒。城內沿用原有石門。
export function grainGate(w,root,city){
 const k=new Kit(),z=city?southGate.z:homeGate.z,y=w.ground(0,z);
 if(!city){
  gateway(k,8.6);
  for(const a of [-1,1])w.col.box(a*5.45,z,2.6,2.9,0,12)
 }
 for(const a of [-1,1]){
  k.box('brass',.14,6.8,.22,M(a*4.14,3.4,-.8),gold);
  for(let j=0;j<3;j++)k.beam('brass',[0,5.6+j*.28,-1.42],[a*(3.8-j*.65),6.6,-1.42],.12,.14,gold);
  lantern(k,a*3.72,3.95,-1.35,1.8)
 }
 k.add('brass',new T.TorusGeometry(.74,.09,6,28),M(0,5.91,-1.65),gold);
 k.add('glow',new T.OctahedronGeometry(.4),M(0,5.91,-1.68),cream);
 const arch=k.build(w.mats);arch.position.set(0,y,z);root.add(arch);
 const motes=new T.InstancedMesh(new T.OctahedronGeometry(1),w.mats.glow,48);
 motes.frustumCulled=false;arch.add(motes);
 const m=new T.Matrix4();
 return (t,p,active=true)=>{
  motes.visible=active&&Math.abs(p.z-z)<42&&Math.abs(p.x)<32;
  if(!motes.visible)return;
  for(let j=0;j<48;j++){
   const u=(j*.618+t*(.13+.024*(j%4)))%1,r=.045*Math.sin(u*Math.PI);
   m.makeScale(r,2.5*r,r).setPosition(3.8*Math.sin(j*23+t*.21),.15+5.4*u,-.4+.38*Math.sin(t+j));
   motes.setMatrixAt(j,m)
  }
  motes.instanceMatrix.needsUpdate=true
 }
}
export function buildReach(g,i){
 const steps=prepareReach(g,i);
 let part;do{part=steps.next()}while(!part.done);
 return part.value
}
export function* prepareReach(g,i){

 const root=new T.Group(),near=[],clock={value:0},owned=new Set(),col=new Colliders(9);
 const floorY=(x,z)=>terrain(i,x,z);col.ground=floorY;
 const w={wind:{value:0},ground:floorY,col,orchardMaterial:g.W.orchardMaterial,mats:g.W.mats,anim:[],gust:.18};
 const marks=charts[i].concat(routes.filter(q=>q.sea===i));
 const free=(x,z,r)=>spurGap(i,x,z)>7+2*r&&!(open(i,z)&&Math.abs(z)>155&&Math.abs(x)<10+r)&&!marks.some(m=>distance({x,z},m)<r+(m.kind==='chief'?17:m.kind==='story'&&m.n===1?9:1.6));
 const env={floorY,col,net:-99,ok:()=>true,safe:(x,z)=>Math.hypot(x,z)<radius,
  bound(p){confine(i,p)},
  surf:(x,z)=>Math.abs(z)>=270?'wood':Math.hypot(x,z-122)<31?'stone':road(i,x,z)<5?'soil':'rye'};
 const own=m=>{owned.add(m);return m};
 soil(i,g.q.low,root,own,clock);
 yield;
 bridges(w,i,root);yield;
 const vane=watchpost(w,i,root,g,own);yield;
 const gate=i===0?grainGate(w,root,false):null;
 yield;
 const market=yield* buildVillage(w,i,col,root,free,g);
 yield;
 works(w,i,root,free);
 yield;
 const showFields=grove(w,i,rng(842+i),free,root,own,g.q.low,clock);
 yield;
 const nature=habitat(w,i,g,root,own,free,road);
 yield;
 const gems=props(w,i,root,near,g);
 const tones=[0xffce56,0x80d1ff,0x62ffad].map(color=>own(new T.MeshBasicMaterial({color})));
 const marker=new T.OctahedronGeometry(.126);marker.scale(1,1.76,1);
 const pins=Array.from({length:5},()=>{
  const pin=new T.Mesh(marker,tones[0]);pin.visible=false;root.add(pin);return pin
 });
 g.scene.add(root);
 function animate(t,p){
  const dt=clock.value?Math.min(.05,t-clock.value):0;
  vane(t,p,dt);gate?.(t,p);clock.value=t;showFields(p);market.visible=Math.hypot(p.x,p.z-122)<(g.q.low?112:164);
  for(const f of w.anim)f(dt,p);
  for(const [gem,y] of gems)if(gem.parent.visible){gem.position.y=y+.14*Math.sin(2.4*t);gem.rotation.y=t*1.7}
 }
 function dispose(){
  root.removeFromParent();
  const geometries=new Set();
  root.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.geometry)geometries.add(o.geometry)});
  for(const q of geometries)q.dispose();
  for(const m of owned)m.dispose()
 }
 return {root,roost:w.roost,nature,near,pins,tones,env,animate,dispose,demo:w.demo,activate:w.activate}
}
