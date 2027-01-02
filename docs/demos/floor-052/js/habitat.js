import {ornament} from './tending.js';
import * as T from 'three';
import {Kit,mat4 as M} from './build.js';
import {rng,TAU} from './util.js';
import {gardens} from './nature.js';

// 葉面由八片三角形摺出中脈，根部深、尖端透亮。和舊八面體相同面數。
export function blade(length,width,shade,curl){
 const g=new T.BufferGeometry(),c=new T.Color(shade);
 const pos=[0,0,0],color=[c.r*.5,c.g*.5,c.b*.5];
 for(const t of [.32,.69]){
  for(let j=-1;j<=1;j++){
   pos.push(j*width*Math.sin(t*Math.PI),length*(.42*Math.sin(t*Math.PI)-curl*t*t)+(j?0:.026),t*length);
   const light=(j?.64:1.16)+.38*t;
   color.push(c.r*light,c.g*light,c.b*light)
  }
 }
 pos.push(0,-curl*length,length);color.push(c.r*1.5,c.g*1.42,c.b*1.12);
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 g.setAttribute('color',new T.Float32BufferAttribute(color,3));
 // 負 U 範圍只留給葉片，讓同一批次的花瓣與莖保留原材質。
 g.setAttribute('uv',new T.Float32BufferAttribute([-10,0,-11,.32,-10,.32,-9,.32,-11,.69,-10,.69,-9,.69,-10,1],2));
 g.setIndex([0,1,2,0,2,3,1,4,2,2,4,5,2,5,3,3,5,6,4,7,5,5,7,6]);
 g.computeVertexNormals();return g
}
// 花梗、葉和花瓣合併成一株，沿高度逐漸增加風的影響。
function plant(i,color){
 const k=new Kit(),leaf=[0x819038,0x539868,0x65733a,0x71904f,0x658181,0x369c79,0x44827c,0x819943][i];
 const stem=i===1?1.53:i===5?.7:1;
 k.cyl('p',.021,.012,stem,M(0,stem/2,0),leaf,5);
 for(let j=0;j<5;j++){
  const a=j*2.4,l=i===1?.44:.255;
  const geo=blade(1.72*l,i===1?.045:i===5?.104:.073,leaf,.28-.04*j);
  geo.rotateX(-.36-j*.075).rotateY(a);
  k.add('p',geo,M(0,.17+j*.108,0),0xffffff,true)
 }
 if(i===0||i===7||i===1){
  for(let j=0;j<8;j++)k.add('p',new T.OctahedronGeometry(1).scale(.046,.119,.045),M(.03*(j%2?1:-1),stem-.23+j*.057,0,0,0,j%2?-.39:.39),j%2?color:0xd69638)
 }else if(i===5){
  k.add('p',new T.SphereGeometry(.264,10,5,0,TAU,0,1.57).scale(1,.73,1),M(0,stem,0),0x279ca5);
  k.cyl('p',.178,.266,.056,M(0,stem-.022,0),color,10);
  for(let j=0;j<6;j++)k.add('p',new T.OctahedronGeometry(.035),M(.17*Math.sin(j*1.047),stem+.141,.17*Math.cos(j*1.047)),color)
 }else{
  const petals=i===4?10:6;
  for(let j=0;j<petals;j++){
   const a=j*TAU/petals;
   k.add('p',new T.OctahedronGeometry(1).scale(.065,.036,.111),M(.1*Math.sin(a),1,.1*Math.cos(a),0,a,0),color)
  }
  k.add('p',new T.IcosahedronGeometry(.065,0),M(0,1.034,0),0xffb43b)
 }
 return k.build({p:null}).children[0].geometry
}
function bed(w,i,root){
 const k=new Kit(),R=rng(i+707),wet=[1,5,6].includes(i);
 const stone=[0xa6844f,0x6f8581,0xab5a39,0x983b27,0x696578,0x38575b,0x42647d,0xc49653][i];
 const rock=(x,y,z,r,h,col)=>k.add('stone',new T.DodecahedronGeometry(1).scale(r,h,r*.77),M(x,y,z,0,R()*3,.18*R()),col);
 k.cyl('plain',1,1,.2,M(0,.12,0,0,0,0,1.37,1,1.93),wet?0x36a6b4:0x5b412a,28);
 for(let j=0;j<25;j++){
  const a=TAU*j/25;
  rock(Math.cos(a)*1.34,.152,Math.sin(a)*1.93,.242+R()*.085,.158+R()*.146,stone)
 }
 for(let j=-3;j<=3;j++){
  const h=.36+R()*.5;
  if(i===2||i===4||i===6){
   const a=i===6?'brass':'stone';
   k.cyl(a,.365,.274,h*2.16,M(.89,h,j*.445,.07,0,-.12),stone,6);
   if(i===6)k.add('glow',new T.OctahedronGeometry(.32).scale(.46,1.5,.46),M(.85,h*2.13,j*.445,0,0,-.24),0x7bdeff);
   if(i===4)for(let n=0;n<3;n++)rock(.87,h*2.19+n*.128,j*.445,.198-n*.035,.09,0xc5bcc7)
  }else if(i===3){
   for(let n=0;n<3+Math.round(h*3);n++)k.box('brick',.54,.21,.432,M(1,.105+n*.218,j*.444),n%2?0xde764a:stone)
  }else{
   const ht=i===5?h*2:1.08;
   k.cyl('wood',.071,.063,ht,M(1,ht*.5,j*.51),stone);
   k.cyl('brass',.081,.081,.074,M(1,ht-.08,j*.51),0xdca751)
  }
 }
 if(i===0||i===1||i===7)for(const y of [.43,.82])k.box('wood',.085,.108,3.36,M(1,y,0),stone);
 if(i===7)for(let j=0;j<3;j++){
  const z=(j-1)*1.21;
  k.cyl('wood',.045,.035,2.3,M(.63,1.15,z),0xa26435);
  k.box('cloth',.035,.38,.68,M(.63,2.04,z+.34),j===1?0x187997:0xd2452d)
 }
 if(i===1||i===5)for(let j=0;j<8;j++){
  const a=j*2.4;
  k.cyl('plain',.182,.182,.022,M(.45*Math.sin(a),.24,.85*Math.cos(a)),0x439170,10)
 }
 const o=k.build(w.mats,{cast:false});o.position.set(4.82,0,126);root.add(o);
 w.col.box(4.82,126,3.04,4.03);
 return o
}
function wings(bird){
 const v=[],colors=[];
 function tri(a,b,c,tint){
  v.push(...a,...b,...c);for(let n=0;n<3;n++)colors.push(tint,tint,tint)
 }
 for(const s of [-1,1]){
  const a=[s*.025,0,.18],b=[s*.025,0,-.16],tip=[s*.45,.03,.22];
  if(bird){
   tri(a,b,[s*.59,.095,.05],.95);tri(b,[s*.59,.095,.05],[s*.95,0,-.22],.63);
   tri([0,0,-.1],[s*.19,.06,-.51],[0,0,-.42],.67);
   tri([0,.07,.36],[s*.124,0,-.08],[0,-.09,-.26],1)
  }else{
   tri(a,b,tip,.92);tri(b,tip,[s*.38,0,-.045],.46);
   tri(b,[s*.38,0,-.045],[s*.28,0,-.26],1);
   tri(a,[s*.025,0,-.23],[0,.061,0],.13);
   tri([s*.24,.022,.112],[s*.3,.028,.153],[s*.27,.025,.074],.1)
  }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));return geo
}
function flock(root,own,n,bird,tint,time,night){
 const mat=own(new T.MeshBasicMaterial({color:tint,side:T.DoubleSide,vertexColors:true}));
 mat.onBeforeCompile=s=>{
  s.uniforms.clock33=time;s.uniforms.dark33=night;
  s.vertexShader='uniform float clock33,dark33;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   float phase=clock33*(${bird?'5.4':'20.5'})+float(gl_InstanceID)*2.47;
   float wing=${bird?'sin(phase)*.54*(.5+.5*sin(phase*.17))':'.69+.61*sin(phase)'};
   float tip=max(0.,abs(position.x)-.026);
   transformed.x-=sign(position.x)*tip*(1.-cos(wing));
   transformed.y+=tip*sin(wing);
   ${bird?'':'transformed*=mix(1.,.33,dark33);'}`)
 };
 mat.customProgramCacheKey=()=>bird?'glide33':'moth33';
 const mesh=new T.InstancedMesh(wings(bird),mat,n);
 mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 mesh.name=bird?'skyFlock':'pollinators';root.add(mesh);return mesh
}
export function habitat(w,i,g,root,own,free,road){
 const R=rng(915+i),low=g.q.low,night={value:0},time={value:0};
 const garden=bed(w,i,root),tone=gardens[i],sites=[{x:4.82,z:126,y:.2}];
 // 只在離路且沒有設施的緩坡生成野生花叢。
 for(let n=0;n<240&&sites.length<(low?14:26);n++){
  const x=R()*340-170,z=R()*340-170,y=w.ground(x,z);
  if(Math.hypot(x,z)>199||Math.hypot(x,z-122)<48||road(i,x,z)<6||!free(x,z,3))continue;
  const p={x,z};w.col.resolve(p,2,y);
  if(Math.hypot(p.x-x,p.z-z)>.01||Math.abs(y-w.ground(x+2,z+2))>.68)continue;
  sites.push({x,y,z})
 }
 const reach=low?58:88,eye={value:new T.Vector2()},limit={value:reach};
 const flora=own(new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
 flora.onBeforeCompile=s=>{
  s.uniforms.leafSun=g.W.su?.uSun||{value:new T.Vector3(0,1,0)};
  s.uniforms.leafDark=night;
  s.vertexShader='varying vec2 leafUV;\n'+s.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\nleafUV=uv;');
  s.fragmentShader='varying vec2 leafUV;uniform vec3 leafSun;uniform float leafDark;\n'+s.fragmentShader
   .replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
    float leafMask=1.-step(-8.,leafUV.x);
    float axis=leafUV.x+10.;
    float vein=leafUV.y*42.-abs(axis)*3.8;
    float relief=exp(-abs(axis)*16.)+.24*pow(max(0.,cos(vein)),5.);
    vec3 ridge=cross(dFdx(vViewPosition),normal)*dFdy(relief)+cross(normal,dFdy(vViewPosition))*dFdx(relief);
    normal=normalize(normal+leafMask*ridge*.004/max(.000001,length(cross(dFdx(vViewPosition),dFdy(vViewPosition)))));
    diffuseColor.rgb*=1.+leafMask*relief*.17;`)
   .replace('#include <opaque_fragment>',`
    vec3 lightDir=normalize(mat3(viewMatrix)*leafSun);
    float through=max(0.,-dot(normal,lightDir))*pow(max(0.,-dot(normalize(vViewPosition),lightDir)),2.);
    outgoingLight+=leafMask*(1.-leafDark)*through*diffuseColor.rgb*vec3(1.8,1.5,.45)*(1.-.5*relief);
    #include <opaque_fragment>`);
  s.uniforms.eye34=eye;s.uniforms.limit34=limit;
  s.uniforms.clock33=time;s.uniforms.wind33=w.wind;
  s.vertexShader='uniform vec2 eye34;uniform float limit34;uniform float clock33,wind33;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec3 loc=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
   float growth=1.-smoothstep(limit34-18.,limit34,distance(loc.xz,eye34));
   float sway=sin(clock33*2.14+loc.z*1.85+loc.x*.7)*.073+wind33*.14;
   transformed.xz+=vec2(.42,.9)*position.y*position.y*sway;
   transformed*=growth;`)
 };
 const count=low?9:18,n=low?28:46;
 const plants=new T.InstancedMesh(plant(i,tone[6]),flora,n+(sites.length-1)*count);plants.name='wildflowers';root.add(plants);
 const dummy=new T.Object3D();
 let k=0;
 for(const spot of sites)for(let j=0;j<(spot===sites[0]?n:count);j++){
  const a=j*2.4,r=.3+R()*.7;
  const yard=spot===sites[0],x=spot.x+Math.cos(a)*r*(yard?1.04:2.4),z=spot.z+Math.sin(a)*r*(yard?1.65:2.4);
  dummy.position.set(x,yard?.18:w.ground(x,z)-.03,z);
  dummy.rotation.set(.09*R(),R()*6,.22*R()-.11);dummy.scale.setScalar(.46+R()*.72);
  dummy.updateMatrix();plants.setMatrixAt(k++,dummy.matrix)
 }
 // 一區維持一次繪製。只在越過緩衝距離時重選花叢，保留原矩陣供折返。
 const source=plants.instanceMatrix.array.slice(),last=new T.Vector2(Infinity,Infinity);
 plants.frustumCulled=false;plants.instanceMatrix.setUsage(T.DynamicDrawUsage);
 function selectPlants(p){
  eye.value.set(p.x,p.z);
  if(last.distanceToSquared(eye.value)<36)return;
  last.copy(eye.value);
  let end=0,mask=0;
  for(let j=0;j<sites.length;j++){
   const spot=sites[j];
   if(Math.hypot(spot.x-p.x,spot.z-p.z)<reach+10)mask|=1<<j
  }
  if(mask===plants.userData.mask)return;
  plants.userData.mask=mask;
  for(let j=0;j<sites.length;j++)if(mask&(1<<j)){
   const start=j?n+(j-1)*count:0,size=j?count:n;
   plants.instanceMatrix.array.set(source.subarray(start*16,(start+size)*16),end*16);
   end+=size
  }
  plants.count=end;
  if(end){
   plants.instanceMatrix.clearUpdateRanges();
   plants.instanceMatrix.addUpdateRange(0,end*16);
   plants.instanceMatrix.needsUpdate=true
  }
 }
 const birds=flock(root,own,low?8:18,true,0xffebce,time,night);
 const bugs=flock(root,own,low?10:19,false,tone[5],time,night);
 // 夜光只用一批點精靈，與螢群共用座標和明滅節奏。
 const sparks=new T.BufferGeometry(),centers=new T.BufferAttribute(new Float32Array(bugs.count*3),3);
 centers.setUsage(T.DynamicDrawUsage);sparks.setAttribute('position',centers);
 const bloom=own(new T.PointsMaterial({color:tone[6],transparent:true,depthWrite:false,blending:T.AdditiveBlending,size:i===5?.84:.61}));
 bloom.onBeforeCompile=s=>{
  s.uniforms.clock33=time;
  s.vertexShader='uniform float clock33;varying float glimmer;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   glimmer=.48+.34*sin(float(gl_VertexID)+clock33*3.7);`);
  s.fragmentShader='varying float glimmer;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   vec2 d=gl_PointCoord-.5;diffuseColor.a*=glimmer*exp(-dot(d,d)*23.);`)
 };
 const glow=new T.Points(sparks,bloom);glow.frustumCulled=false;root.add(glow);
 const pollen=new T.BufferGeometry(),v=[];
 for(let j=0;j<(low?64:166);j++)v.push(R()*20-10,R()*5,R()*20-10);
 pollen.setAttribute('position',new T.Float32BufferAttribute(v,3));
 const motes=own(new T.PointsMaterial({transparent:true,depthWrite:false,color:tone[6],size:.051,opacity:.72}));
 motes.onBeforeCompile=s=>{
  s.uniforms.clock33=time;s.uniforms.wind33=w.wind;
  s.vertexShader='uniform float clock33,wind33;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   transformed.x=mod(position.x+10.+clock33*.46,20.)-10.;
   transformed.y+=sin(clock33*1.65+position.x)*.36;
   transformed.z+=wind33*1.6+cos(clock33*.75+position.y)*.42;`);
  s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   diffuseColor.a*=1.-smoothstep(.13,.5,length(gl_PointCoord-.5));`)
 };
 const dust=new T.Points(pollen,motes);dust.name='pollen';root.add(dust);
 const tend=ornament(w,i,garden);
 const state={working:false,care:0,sites,escape:0,focus:-1,glow,plants,bugs,birds,dust};
 w.anim.push((dt,p)=>{
  const active=g.crossing?.i===i&&Math.hypot(p.x,p.z)<260;
  plants.visible=active;garden.visible=active&&Math.hypot(p.x-4.82,p.z-126)<54;
  if(!active){birds.visible=bugs.visible=glow.visible=dust.visible=false;return}
  selectPlants(p);plants.visible=plants.count>0;
  const t=time.value+=dt;
  state.care+=((state.working?1:0)-state.care)*(1-Math.exp(-dt*(state.working?3.6:.65)));
  if(garden.visible)tend(dt,t,w.wind.value,state.care);
  night.value=g.W.night>.45?1:0;
  birds.visible=!night.value;
  if(birds.visible)for(let j=0;j<birds.count;j++){
   const a=t*(.084+.006*(j%3))+j*2.41,r=37+14*(j%6);
   dummy.position.set(Math.cos(a)*r,22+5*Math.sin(2*a+j)+j*.71,Math.sin(a)*r+52);
   dummy.rotation.set(.035,-a,-.13+.081*Math.sin(2*a));dummy.scale.setScalar(.87+RANK[j%3]);
   dummy.updateMatrix();birds.setMatrixAt(j,dummy.matrix)
  }
  if(birds.visible)birds.instanceMatrix.needsUpdate=true;
  let best=low?24:36,focus=-1;
  for(let j=0;j<sites.length;j++){
   const d=Math.hypot(p.x-sites[j].x,p.z-sites[j].z);
   if(d<best){focus=j;best=d}
  }
  dust.visible=bugs.visible=focus>=0;
  glow.visible=!!night.value&&focus>=0;
  if(focus<0){state.focus=-1;return}
  const spot=sites[focus];
  if(focus!==state.focus){state.escape=0;state.focus=focus}
  state.escape+=((best<3.24?1:0)-state.escape)*(1-Math.exp(-dt*(best<3.24?4.7:1.3)));
  dust.position.set(spot.x,spot.y,spot.z);
  bugs.material.color.setHex(night.value?0xfff88c:tone[5]);
  motes.size=night.value?.093:.051;
  const drift=w.wind.value*.47;
  const gather=focus===0?state.care*(1-state.escape):0;
  for(let j=0;j<bugs.count;j++){
   const a=t*(.42+j%4*.093)+j*2.41,r=.4+(j%5)*.134+state.escape*.79;
   const x=spot.x+Math.cos(a)*r*(i===1?.63:1),z=spot.z+Math.sin(a)*r*(i===1?1.64:1.31)+drift;
   const h=(i===1?1.08:i===5?.61:.79)+(i===4?.47:.22)*Math.sin(t*2.31+j)+.13*(j%4)+state.escape*(.68+.22*Math.sin(t+j));
   const pull=gather*(j%3===0?.2:.83);
   const px=x+pull*(3.54+.46*Math.cos(a*2)-x),pz=z+pull*(127.14+.52*Math.sin(a*2)-z);
   const py=spot.y+h+pull*(1.97+.27*Math.sin(a*3)-h);
   if(glow.visible)centers.setXYZ(j,px,py,pz);
   dummy.position.set(px,py,pz);dummy.rotation.set(.11,-a,.22*Math.cos(t+j));
   dummy.scale.setScalar(night.value?.32+.16*Math.sin(j+t*3.7):.32+.035*(j%3));
   dummy.updateMatrix();bugs.setMatrixAt(j,dummy.matrix)
  }
  if(glow.visible)centers.needsUpdate=true;
  bugs.instanceMatrix.needsUpdate=true
 });
 return state
}
const RANK=[0,.21,.39];
