// MIT · ai_assisted: true · human_reviewed: true
// 054 outer deck, native metre scale. The short-range streets keep their own maps.
import * as T from 'three';
import {coast,portico,beacon,gallery,kerbMark,waymark,newel} from './causeway.js';
import {makeWhale,skin,sail} from './ball-sky.js';
import {links,places,radius,pose,clamp} from './country.js';
const {abs,min,max,floor,sin,cos,PI,hypot,sqrt}=Math, tau=2*PI;
const gold=0xe7ac4d,iron=0x23435a,navy=0x1d5169,red=0xa82e37,ivory=0xe4c795,umber=0x613737;
const palette={
 spring:[0x69a553,0xc2cf68,0xf69ca2,0xffcf72,0x307954],
 summer:[0x327962,0x9fb951,0x3b944c,0xceec72,0x247465],
 autumn:[0xae8845,0xf4c377,0xce4227,0xf5992d,0x8b4b32],
 winter:[0xd6dfee,0xbddbe1,0xe7f1ff,0xc8deea,0x4e7a86]
};
function rng(seed){return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)}
function texture(paint,n=512){
 const c=document.createElement('canvas'); c.width=c.height=n;
 paint(c.getContext('2d'),n,rng(54));
 const map=new T.CanvasTexture(c);map.wrapS=map.wrapT=T.RepeatWrapping;
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
}
function cobble(c,n,r){
 c.fillStyle='#4f4648';c.fillRect(0,0,n,n);
 for(let j=0;j<12;j++)for(let i=-1;i<8;i++){
  const x=(i+.5*(j%2))*64,y=j*n/12;
  c.fillStyle=['#ae9d8e','#9a908a','#c4b29c','#a9a1a1','#94837d'][floor(r()*5)];
  c.beginPath();c.roundRect(x+1,y+1,62,40.4,5);c.fill();
  c.fillStyle='#ffe4c67a';c.fillRect(x+5,y+2,54,2);
  c.fillStyle='#50363555';c.fillRect(x+5,y+38,54,3);
 }
 for(let i=0;i<31000;i++){c.fillStyle=r()<.45?'#2b2a3c2c':'#fff4d827';c.fillRect(r()*n,r()*n,1+r()*2,r()*3)}
}
function buffer(pos,col,uv,idx){
 const a=new T.BufferGeometry();
 a.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 a.setAttribute('color',new T.Float32BufferAttribute(col,3));
 if(uv)a.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 if(idx)a.setIndex(idx);
 a.computeVertexNormals();a.computeBoundingSphere();return a;
}
function batch(parent,forms,mat){
 const shapes=new Map(),obj=new T.Object3D();
 function put(kind,c,x,y,z,w,h,d,yaw=0,tilt=0,lean=0){
  let array=shapes.get(kind);if(!array){array=[];shapes.set(kind,array)}
  obj.position.set(x,y,z);obj.rotation.set(tilt,yaw,lean,'YXZ');obj.scale.set(w,h,d);
  obj.updateMatrix();array.push([obj.matrix.clone(),c]);
 }
 function flush(){
  const tint=new T.Color();
  for(const [key,rows] of shapes){
   const m=new T.InstancedMesh(forms[key],mat,rows.length);
   rows.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,tint.set(c))});
   m.computeBoundingSphere();
   parent.add(m);
  }
  shapes.clear();
 }
 return {put,flush};
}
// Both materials are batched across the nine roads. Nearby building, tree and
// steel sets load separately in 80 m sections with a 43 m overlap on return.
function roads(parent,routes,mat,soil,colors){
 const bins=[mat,soil].map(material=>({material,pos:[],col:[],uv:[],idx:[]}));
 for(const r of routes){
  const w=r.spiral?3:4.15;
  function strip(l,h,dy,k,color,drop=0){
   const {pos,col,uv,idx}=bins[k],tint=new T.Color();
   for(let i=0;i<r.ps.length;i++){
    const a=r.ps[i],j=pos.length/3;
    for(const side of [0,1]){
     const u=side?h:l;
     pos.push(a.x+u*cos(a.yaw),a.y+dy-drop*side-.075*clamp((12-min(a.d,r.length-a.d))*.4,0,1),a.z-u*sin(a.yaw));
     uv.push(u/4,a.d/4);
     tint.set(color).multiplyScalar(.90+.07*sin(a.d*.31));
     col.push(tint.r,tint.g,tint.b);
    }
    if(i)idx.push(j-2,j,j-1,j,j+1,j-1);
   }
  }
  strip(-w,w,0,0,r.spiral?0xb2d1ea:0xfff4da);
  for(const s of [-1,1]){
   strip(s*(w-.42),s*(w-.35),.014,1,gold);
   strip(s*(w-.32),s*w,.01,1,0x716565);
   strip(s*w,s*w,.008,1,0x75574c,1.09);
   if(!r.spiral&&r.b!=='shed'&&r.a!=='lake'&&r.b!=='lake'&&(r.a!=='pegs'||r.b==='fields')){
    strip(s*w,s*7,-.065,1,colors[0]);
    strip(s*7,s*12,-.065,1,colors[0],4);
   }
  }
 }
 for(const {pos,col,uv,idx,material} of bins)parent.add(new T.Mesh(buffer(pos,col,uv,idx),material));
}
function terrain(parent,colors,mat,put,rand){
 const grid=new Map(),size=64;
 const key=(x,z)=>floor(x/size)*151+floor(z/size);
 for(const r of links)if(!r.spiral)for(let i=0;i<r.ps.length;i+=2){
  const p=r.ps[i],k=key(p.x,p.z);
  if(!grid.has(k))grid.set(k,[]);
  grid.get(k).push(p);
 }
 function surface(x,z){
  const k=key(x,z);
  let d=140*140,py=0;
  for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
   const row=grid.get(k+a*151+b);if(!row)continue;
   for(const q of row){const dist=(x-q.x)**2+(z-q.z)**2;if(dist<d){d=dist;py=q.y}}
  }
  d=sqrt(d);
  const lake=hypot((x-278)*.75,z-630);
  // Lower the western foreshore at the gap in the windbreak. The path
  // remains on piers. Keep the raised headland at the return bend.
  const west=hypot((x+328)*.73,z-656);
  const far=32-.025*z+sin(.009*x+.002*z)*42+cos(z*.013)*22+sin(.026*x+z*.017)*17
    +12*sin(z*.009)*sin(x*.04)+max(0,(hypot(x,z)-1360)*.112);
  const height=min(far,-34+max(0,lake-311)*.8,-32+max(0,west-235)*.82);
  if(hypot(x-1170,z+1280)<109)return [min(height,48),0];
  return [min(py-3.1,height)+(height-min(py-3.1,height))*T.MathUtils.smoothstep(d,34,139),d];
 }
 const pos=[],col=[],id=[],n=236,tint=new T.Color();
 for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
  // Elliptical square-to-disc map keeps all four edges on the rim.
  const u=2*i/n-1,v=2*j/n-1;
  const x=u*radius*sqrt(1-v*v*.5),z=v*radius*sqrt(1-u*u*.5),c=hypot(x,z);
  const [y,d]=surface(x,z),l=pos.length/3;
  pos.push(x,y,z);
  tint.set(y>145?0xb8c2cf:y>88?0x637777:y<-13?0x337681:colors[0]).multiplyScalar(.52+rand()*.47);
  col.push(tint.r,tint.g,tint.b);
  if(i&&j)id.push(l-n-2,l-1,l,l,l-n-1,l-n-2);
  if(c<radius-9&&d>39&&y>-8&&i%3===1&&rand()<.59){
   const w=rand()*19+5;
   if(y>80)put('rock',0x6e7381,x,y-10,z,w*2,w*2,w*1.24,rand()*3);
   else {
    const c=rand()<.25?colors[2]:colors[4],spin=rand()*3;
    // Three open skirts under a shared crown, with a shaded knuckle
    // below each sill. Sink the lowest skirt into the steepest snowbank.
    put('cedar',c,x,y+w*.33,z,w*.78,w*1.64,w*.73,spin);
   }
  }
 }
 parent.add(new T.Mesh(buffer(pos,col,null,id),mat));
}
// The profile changes continuously in azimuth rather than using the
// same straight cone for both towers and the forest on the far slope.
function cedar(){
 const a=[],b=[],c=[];
 for(let j=0;j<3;j++)for(let i=0;i<8;i++){
  const p=i*PI/4+j*.51,k=p+PI/4;
  const height=j*.185-.5,r=.49-.123*j;
  a.push([r*cos(p),height+(i%2?.091:0),r*sin(p)]);
  b.push([0,height+.609-.02*j,0]);
  c.push([r*cos(k),height+(i%2?0:.091),r*sin(k)]);
 }
 const pos=[],tint=[];
 for(let j=0;j<a.length;j++)for(const [p,v] of [[a[j],.6],[b[j],1],[c[j],.6]]){
  pos.push(...p);tint.push(v,v,v);
 }
 const g=buffer(pos,tint,null,null);return g;
}
function keep(put,x,y,z,h,d,roof=navy){
 put('shaft',0xbda993,x,y+h*.38,z,d,h*1.24,d);
 for(let t of [.5,.89,1])put('shaft',t===1?gold:ivory,x,y+h*t,z,d*1.12,h*.042,d*1.12);
 put('spire',roof,x,y+1.25*h,z,d*1.38,.53*h,d*1.38);
 put('sphere',gold,x,y+h*1.532,z,.09*d,.086*h,.09*d);
 for(let i=0;i<8;i++){
  const a=tau*i/8;put('box',iron,x+sin(a)*d*.503,y+h*.77,z+cos(a)*d*.503,d*.144,h*.22,.15,a);
  put('box',0xffcd72,x+sin(a)*d*.528,y+h*.76,z+cos(a)*d*.528,d*.083,h*.17,.14,a);
 }
}
function farFromRoad(x,z,d,low=-1e3,high=1e3){
 for(const r of links)for(const p of r.ps)if(p.y>low-5&&p.y<high+1&&
  abs(p.x-x)<d&&abs(p.z-z)<d&&(p.x-x)**2+(p.z-z)**2<d*d)return false;
 return true;
}
// Gold compass mosaic at each fork. Keep a clear approach for all roads.
// The plinth and mosaic stay in the far batch. Troughs and lamps on the rim
// are too small to read from the next plaza and stream with the road sections.
function agora(put,colors,name,rim){
 const [x,y,z]=places[name];
 if(!rim){
  put('shaft',0xaa8464,x,y-24,z,22.5,47,22.5);
  for(let j=0;j<4;j++)put('shaft',[iron,gold,ivory,0x68838a][j],x,y-.82+.227*j,z,25-j*.74,.26,25-j*.74);
 }
 for(let i=0;i<32;i++){
  const a=tau*i/32,s=sin(a),c=cos(a);
  function add(k,color,r,h,w,b,d,yaw=0,lean=0){
   put(k,color,x+s*r,y+h,z+c*r,w,b,d,a+yaw,0,lean);
  }
  if(!rim){
   add('box',i%2?0x445e70:0x5e7882,8.22,-.038,1.36,.084,4.62);
   add('box',i%2?iron:navy,6.31,.006,1.11,.016,1.21);
   add('box',i%2?gold:ivory,6.31,.022,.36,.014,.36,.785);
   for(let r of [3,5.6,9.7])add('box',gold,r,.007,r*.198,.035,.085);
   if(i%2===0){
    for(const s of [-1,1]){
     add('box',iron,4.22,.006,.21,.044,1.85,s*.28);
     add('box',gold,4.22,.034,.089,.015,1.89,s*.28);
    }
    add('box',ivory,5.15,.019,.19,.026,.19,.785);
   }
   add('box',i%4?0xffd485:0xf2bd72,4.38,.013,.29,.026,.29,.785);
   if(i%2===0)add('box',ivory,2,.018,.13,.028,i%8?1.86:2.61);
   continue;
  }
  if(!farFromRoad(x+s*11,z+c*11,6.5,y,y+16)||name==='lake'&&i>5&&i<12)continue;
  add('box',iron,11,.32,2.34,.8,.72);
  add('box',gold,11,.77,2.34,.09,.81);
  // Leave the sightline to the rose pavilion and crown plinth clear.
  const approach=name==='shed'&&i===3||name==='press'&&i===24;
  if(i%3||approach){
   // A narrow laurel trough with blossom tips and a brass edging.
   add('box',umber,11,.91,2.23,.32,.78);
   for(const d of [10.61,11.39])add('box',gold,d,1.08,2.29,.072,.065);
   for(let j=0;j<13;j++){
    const q=10.97+sin(j*9.1)*.26,dx=.154*(j-6),h=y+1.21+.11*sin(j*1.6);
    put('rock',colors[4],x+q*s+dx*c,h,z+q*c-dx*s,.42,.48,.38,j*1.54,.17*j);
    put('rock',j%3?colors[2]:0xffc165,x+q*s+dx*c,h+.17,z+q*c-dx*s,.18,.18,.17);
   }
  }else{
   beacon((k,c,u,h,v,...shape)=>put(k,c,x+s*11+u,y+h,z+11*cos(a)+v,...shape),0,0,.78);
  }
 }
}
function foundations(parent,forms,mat,colors,rand){
 const {put,flush}=batch(parent,forms,mat);
 terrain(parent,colors,new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide}),put,rand);
 for(const name in places)agora(put,colors,name,false);
 coast(put);
 for(let j=0;j<48;j++){
  const q=tau*j/48,x=-920+sin(q)*219,z=734+cos(q)*173;
  if(farFromRoad(x,z,26))keep(put,x,-8,z,rand()*65+25,14+rand()*17,j%5?navy:red);
 }
 for(let i=0;i<7;i++)keep(put,305+i*32,-18,953+45*sin(i),51+rand()*90,24);
 // Open gallery with a central light well. Base and summit share the same XZ.
 for(let i=0;i<22;i++){
  const a=i*PI/11,x=1170+87*cos(a),z=-1280+87*sin(a);
  if(farFromRoad(x,z,20))keep(put,x,36,z,147+56*(i%3),12);
 }
 for(let i=0;i<18;i++){
  const a=i*PI/9,x=1170+36*cos(a),z=-1280+36*sin(a);
  if(!i||!farFromRoad(x,z,9))continue;
  put('shaft',ivory,x,143,z,5,289,5);
  for(let j=1;j<9;j++){
   put('shaft',j%2?navy:gold,x,51+j*26,z,8,1.2,8);
   const b=a+PI/18;
   if(i<17)put('box',iron,1170+36*cos(b),51+j*26,-1280+36*sin(b),13,1,2,PI/2-b);
  }
  gallery(put,x,z,a);
 }
 for(const road of links){
  for(let d=22;d<road.length-16;d+=21){
   const q=pose(road,d),height=road.spiral?80:95;
   if(!road.spiral||farFromRoad(q.x,q.z,7,q.y-height,q.y-6)){
    put('shaft',0x968073,q.x,q.y-height*.5-.91,q.z,3.7,height,3.7);
    put('shaft',0x775751,q.x,q.y-1.63,q.z,5.72,.49,5.72);
   }
  }
 }
 for(let j=0;j<15;j++){
  put('shaft',j%4?iron:gold,1170,90+j*12,-1280,j%4?30:34,12,30);
 }
 // Pierced upper floor silhouette and visible steel reinforcement.
 for(let i=0;i<40;i++){
  const q=i*PI/20;
  for(const y of [318,334]){
   put('box',iron,1760*sin(q),y,1760*cos(q),281,4,12,q);
   put('box',0x4e6577,900*sin(q),y,900*cos(q),6,5,1750,q);
  }
  for(let j=0;j<7;j++){
   const r=1750-j*251;
   put('box',iron,r*sin(q),326,r*cos(q),5.4,2.5,42,q,j%2?.41:-.41);
  }
 }
 flush();
}
// One facade unit, spaced like the arcade on the street below.
function shop(add,s,h,t,roof,colors){
 const base=10.75*s;
 add('box',0xd2a879,base,h*.48-2,0,7,h+4,11.96);
 for(let j=0;j<2;j++){
  add('box',0x855237,base-3.53*s,j?4.12:.39,0,.2,.28,12);
  add('box',0xffda7b,base-3.57*s,j?4.27:.53,0,.28,.06,12);
  add('box',roof,base+(j?1:-1)*1.98,h+.93,0,5.6,.44,12,0,0,j?-.63:.63);
 }
 for(let z=-5.9;z<6;z+=3){
  add('box',0x663f36,7.15*s,h*.49,z,.43,h,.44);
  if(z>5)continue;
  for(let j=0;j<(h>6?2:1);j++){
   const y=2.07+3.47*j;
   add('box',iron,s*7.14,y,z+1.5,.27,2.56,2.03);
   add('box',0xffb45c,s*7.03,y,z+1.5,.21,2.19,1.73);
   add('box',umber,s*6.89,y,z+1.5,.12,2.33,.093);
   add('box',umber,s*6.89,y+.32,z+1.5,.12,.08,1.85);
   for(const a of [-1,1])add('box',0x885137,s*6.9,y+.71,z+1.5+a*.41,.13,.082,1.15,0,a*.8);
   add('box',ivory,s*6.9,y-1.17,z+1.5,.66,.19,2.27);
  }
 }
 if(t%36===0){
  for(let j=0;j<16;j++)add('box',j%2?roof:ivory,6.33*s,3.32,(j-7.5)*.42,2.36,.15,.423,0,0,s*.39);
  add('box',umber,5.85*s,.55,0,1.35,1.15,6.5);
  for(let j=0;j<13;j++)add('sphere',j%2?colors[2]:gold,5.8*s,1.28,(j-6)*.45,.59,.42,.58);
 }
}
function grove(add,x,colors,rand,high){
 const height=5.12+rand()*2.58,drift=rand()*.28-.14;
 add('shaft',0x674030,x,height*.39-1,0,.61,height+2,.65,0,0,drift*.36);
 for(let i=0;i<5;i++){
  const a=i*tau/5,b=1.74+.6*rand(),z=sin(a)*b,dx=cos(a)*b;
  const branch=height*.85;
  add('shaft',0x5b3531,x+.6*dx,branch-.29,z*.57,.24,b*2.0,.23,-a,0,-.78);
  for(let j=0;j<3;j++){
   const d=2.1+rand()*1.6+high*.5;
   add('rock',colors[2+(i+j)%3],x+dx+.48*j,height+rand()*1.36+j*.21+high,z+.48*(j-1),
    d*.96,d*.74,d*.94,a,j*.6,.24);
   for(let k=0;k<3;k++){
    const l=a+j*2.87+.68*k;
    add('rock',colors[2+(k+i)%3],x+dx+.48*j+1.25*sin(l),height+.18*j+high+.33*sin(k),z+.48*(j-1)+1.14*cos(l),
      1.56,.96,1.42,l,j*.48,.28);
   }
  }
 }
}
function hedge(add,s,w,colors,rand,low){
 const h=low?.33:.74;
 add('box',0x4f655d,s*(w+.81),h*.43,0,1.4,h*.91,4.13);
 for(const y of [.09,h*.86])add('box',y>.1?gold:iron,s*(w+.13),y,0,.16,.079,4.085);
 for(let j=0;j<16;j++){
  const x=s*(w+.29+.46*rand()),z=j*.25-1.9,y=h+.21*rand();
  add('rock',j%3?colors[2]:0xffdd97,x,y+.18,z,.29,.21,.25,.2*j,j);
  add('rock',j%2?0x55865e:0x28524f,x+s*.16,y-.03,z,.37,.51,.41,j,.2,j*.5);
 }
}
function ridge(put,r,from,to,colors,seed,rims=[]){
 const rand=rng(seed),w=r.spiral?3:4.15;
 function patch(d){
  const q=pose(r,d),nx=cos(q.yaw),nz=-sin(q.yaw);
  return function(k,c,x,y,z,a,b,h,yaw=0,tilt=0,lean=0){
   put(k,c,q.x+x*nx-z*nz,q.y+y,q.z+x*nz+z*nx,a,b,h,q.yaw+yaw,tilt,lean);
  };
 }
 for(let d=from;d<to;d+=4){
  if(d<16||d>r.length-16)continue;
  const add=patch(d),q=pose(r,d);
  const field=r.b==='fields'||r.b==='shed'||r.b==='tower';
  const bridge=r.spiral||q.x>-365&&q.x<750&&q.z>163||r.b==='shed'||r.a==='lake'||r.a==='pegs'&&r.b==='tower';
  const town=(r.a==='landing'||r.a==='hall'&&r.b==='pegs'||r.b==='lake'&&d<127)&&d>40&&d<r.length-52;
  for(const s of [-1,1]){
   const x=s*(w-.15);
   const shore=r.b==='lake',cove=shore&&d>=221&&d<472;
   if(bridge||cove&&s<0){
    add('box',r.spiral?iron:ivory,x,.31,0,.45,1.52,.54);
    add('box',umber,x,1.04,0,.53,.14,.59);
    add('sphere',gold,x,1.23,0,.27,.38,.27);
    // A four-metre tangent cuts into the inner curb on both spiral bends.
    // Connect the actual post centres, including the slope and turn.
    const a=pose(r,d,x),b=pose(r,d+4,x),dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z;
    for(let j=0;j<2;j++)put('box',j?gold:iron,(a.x+b.x)/2,(a.y+b.y)/2+.5+j*.36,(a.z+b.z)/2,
      .12,.081,hypot(dx,dy,dz)+.034,Math.atan2(dx,dz),-Math.atan2(dy,hypot(dx,dz)));
    if(d+4>r.length-16)newel(patch(d+4),x,r.spiral?iron:ivory);
    if(d%16===0&&!r.spiral){
     add('box',0xa3877c,x,-32,0,1.64,63.9,1.8);
     for(let dir of [-1,1])add('box',0xa3877c,s*(w+.09),-3.32,4*dir,.79,.87,9.27,0,-.49*dir);
    }
    if(field&&d%8===0)hedge(add,s,w,colors,rand,true);
   }else if(town&&d%36===0){
    shop(add,s,7+rand()*2,d,d%72?navy:red,colors);
   }else{
    const tx=(6.2+rand()*2)*s;
    // Same random draws, but no crown in front of the south gate towers
    // or between the north road and the two shop fronts.
    const bare=r.a==='landing'&&d>r.length-52||r.a==='hall'&&d<52;
    if(d%12===0&&d>28&&d<r.length-28&&(!field||d%36===0)&&(!town||s<0||d%24===0)&&(!shore||d>104&&d%24===0))grove(bare?()=>{}:add,tx,colors,rand,field?1:0);
    hedge(add,s,w,colors,rand,field);
    if(field){
     for(let j=0;j<8;j++)add('spire',j%3?colors[4]:colors[3],s*(5.5+rand()*2),.41,rand()*4-2,.21,1.7*rand(),.31,0,.24,-.18);
     if(d%28===0&&d>38&&d<r.length-38){
      const h=4+rand()*5,z=rand()*4-2;
      add('rock',0x676e72,s*10,-5,z,7.4,16,7.72,s*.33,.3);
      for(let k=0;k<9;k++){
       const dx=sin(2.11*k),dz=cos(2.11*k),size=h*.77-k*.23;
       add('rock',k%2?0x637071:0x808384,s*(10+1.51*dx),-1.5,z+2.57*dz,size*.8,size,size,.7*k);
       add('rock',colors[0],s*(10+1.51*dx),size*.295-1.41,z+2.57*dz,size*.64,size*.45,size*.72,.7*k);
      }
     }
    }
   }
   if(shore){
    if(kerbMark(d,r.length,s<0))waymark(add,x,s<0,!(bridge||cove&&s<0));
    if(d<=84&&d%24===16){
     for(let j=-4;j<=4;j++){
      add('box',j%2===0?0x0f7180:ivory,s*6.13,3.33,.53*j,3.45,.13,.535,0,0,s*.352);
      add('box',j%2===0?0x0f7180:ivory,s*4.52,2.61,.53*j,.12,.36,.535);
     }
     for(const k of [-2.27,2.27])add('shaft',umber,s*4.84,1.44,k,.14,3.33,.14);
    }
    if(d%32===(s<0?12:0)&&(!cove||s>0)&&d>24)beacon(add,x);
    if(cove&&s>0&&d%36===0){
     add('shaft',iron,4.22,3.56,0,.18,7.56,.18);
     add('sphere',gold,4.22,7.35,0,.38,.52,.38);
     add('box',gold,3.62,7.01,0,1.66,.088,.088);
     add('box',0x186779,3.46,5.6,0,1.08,2.71,.07);
     add('box',gold,3.46,5.97,0,.55,.55,.089,0,0,.785);
    }
   }else if(d%36===(s<0?12:0)&&d>32&&d<r.length-33)beacon(add,x);
  }
 }
 portico(put,r,from,to);
 for(const name of rims)agora(put,colors,name,true);
}
// A single NW gust moves banner cloth, leaf tips and airborne fragments.
function currents(scene,forms,mat,season){
 const rand=rng(9173),clock={value:0},gust={value:0},glow={value:0};
 mat.onBeforeCompile=s=>{
  s.uniforms.ridgeTime=clock;s.uniforms.ridgeWind=gust;s.uniforms.lampGlow=glow;
  // Only the amber panes and lantern glass use this range of instance tints.
  s.fragmentShader='uniform float lampGlow; varying vec3 vWorldP;\n'+s.fragmentShader.replace('#include <color_fragment>', `
   #include <color_fragment>
   vec2 section=vec2(vWorldP.x+vWorldP.z,vWorldP.y);
   vec2 block=section*vec2(.98,2.48);
   block.x+=step(1.,mod(floor(block.y),2.))*.5;
   vec2 edge=abs(fract(block)-.5);
   vec2 grad=max(fwidth(block),vec2(.003));
   float seams=max(smoothstep(.458,.484,edge.y),smoothstep(.475,.499,edge.x));
   float grain=fract(sin(dot(floor(block),vec2(25.34,1.873)))*723.529);
   float tone=mix(.965,.77+.27*grain-.21*seams,1.-smoothstep(.12,.46,max(grad.x,grad.y)));
   if(diffuseColor.g>.22&&diffuseColor.b>.149&&diffuseColor.r>.25)diffuseColor.rgb*=tone;
   vec2 stone=vWorldP.xz;
   vec2 brick=stone*vec2(1.33,1.86);
   brick.x+=.5*mod(floor(brick.y),2.);
   vec2 halfBrick=abs(fract(brick)-.5);
   float joint=smoothstep(.45,.485,max(halfBrick.x,halfBrick.y));
   float relief=.71+.28*fract(sin(dot(floor(brick),vec2(9.21,17.22)))*2415.27);
   if(diffuseColor.b>.19&&diffuseColor.r<.2&&diffuseColor.g>.145)
    diffuseColor.rgb*=mix(1.,relief*(1.-.31*joint),1.-smoothstep(.05,.28,length(fwidth(brick))));
   diffuseColor.rgb*=1.-.08*smoothstep(-.2,.6,sin(stone.x*1.87+stone.y)*.64+sin(vWorldP.y*2.31+stone.x)*.35);
  `).replace('#include <opaque_fragment>',`
   if(diffuseColor.r>.975&&diffuseColor.b<.177&&diffuseColor.g>.36&&diffuseColor.g<.67)
     outgoingLight+=lampGlow*vec3(2.1,.86,.24);
   #include <opaque_fragment>
  `);
  s.vertexShader='uniform float ridgeTime,ridgeWind; varying vec3 vWorldP;\n'+s.vertexShader.replace('#include <project_vertex>',`
   vec3 centre=instanceMatrix[3].xyz;
   float phase=dot(centre.xz,vec2(.68,.72))*.31-ridgeTime*2.7;
   float h=length(instanceMatrix[1].xyz);
   bool cloth=abs(h-2.71)<.001;
   float w=length(instanceMatrix[0].xyz);
   float d=length(instanceMatrix[2].xyz);
   // Restrict bending to hedge blossoms and grass blades. Nearby railings,
   // lamp ribs and tesserae can share their thickness along a single axis.
   bool tip=(abs(w-.29)<.001&&abs(h-.21)<.001&&abs(d-.25)<.001)
         ||(abs(w-.21)<.001&&abs(d-.31)<.001);
   vec4 mvPosition=instanceMatrix*vec4(transformed,1.);
   if(cloth||tip){
     float k=cloth?.18*(.5-position.y):.085*(.6+position.y);
     mvPosition.xz+=vec2(.68,.72)*k*(.71+.36*sin(phase+position.y*3.+(tip?.91:0.)))*ridgeWind;
   }
   vWorldP=mvPosition.xyz;
   mvPosition=modelViewMatrix*mvPosition;
   gl_Position=projectionMatrix*mvPosition;
  `);
 };
 const dummy=new T.Object3D(),color=new T.Color();
 function cloud(geometry,material,n){
  const m=new T.InstancedMesh(geometry,material,n);m.frustumCulled=false;
  m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(m);return m;
 }
 function put(m,i,x,y,z,w,h,d,ry=0,rz=0,rx=0){
  dummy.position.set(x,y,z);dummy.rotation.set(rx,ry,rz,'YXZ');dummy.scale.set(w,h,d);
  dummy.updateMatrix();m.setMatrixAt(i,dummy.matrix);
 }
 const spring=season==='spring',autumn=season==='autumn',summer=season==='summer',winter=season==='winter';
 const flakes=cloud(forms.rock,new T.MeshBasicMaterial(),176);
 const rain=cloud(forms.box,new T.MeshBasicMaterial({color:0xb8ddee,transparent:true,opacity:.59,depthWrite:false}),216);
 const seeds=Array.from({length:216},(_,i)=>{
  if(i<176)flakes.setColorAt(i,color.set(winter?0xfafeff:autumn?i%2?0xf85817:0xffb441:i%2?0xffdd79:0xffe1eb));
  return [rand()*52,rand()*15,rand()*52,rand()*tau];
 });
 const bird=cloud(forms.rock,new T.MeshBasicMaterial({color:0x253952}),48);
 const fish=cloud(forms.rock,new T.MeshBasicMaterial({color:0xffbb49}),20);
 const rings=cloud(new T.RingGeometry(.91,1,28),new T.MeshBasicMaterial({side:T.DoubleSide,color:0xc8ffff}),10);
 const wrap=(x,d)=>x-d*floor(x/d)-d/2;
 function update(t,p,c){
  clock.value=t;glow.value=.18+1.35*clamp(abs((c.hour??11)-12)-4.28,0,1);
  const wet=c.weather==='rain',dim=c.weather==='overcast';
  const wind=gust.value=(wet?1.42:dim?1.16:.88)+.23*sin(t*1.43);
  const petals=flakes.count=summer?0:winter||autumn?176:spring?104:0;
  rain.count=wet?216:0;
  for(let i=0;i<max(petals,rain.count);i++){
   const [a,b,d,h]=seeds[i];
   if(i<petals){
    const x=wrap(a+t*2.8-p.x,52);
    const y=wrap(b-t*(winter?1.62:1.1),15),z=wrap(d+t*1.9-p.z,52);
    // Never send a flake through the orbital camera, 5.92 m from the hero.
    const px=x+sin(t+h)*.31,k=T.MathUtils.smoothstep(abs(hypot(px,z)-5.92),.31,1.36);
    put(flakes,i,p.x+px,p.y+y+5,p.z+z,(winter?.068:.21)*k,.045*k,.096*k,t*wind+h,t*1.2+h);
   }
   if(wet)put(rain,i,p.x+wrap(a+t*5-p.x,31),p.y+wrap(b-t*26,15)+5,p.z+wrap(d+t*5-p.z,31),.013,.55,.013,0,.18,-.18);
  }
  flakes.instanceMatrix.needsUpdate=rain.instanceMatrix.needsUpdate=true;
  // The flock circles below the cloud shelf and roosts when the rain starts.
  bird.visible=autumn&&!wet;
  if(bird.visible)for(let i=0;i<16;i++){
   const a=.12*t+(i%4)*PI*.5+(floor(i/4)-1.5)*.091;
   const x=p.x+sin(a)*41,z=p.z+cos(a)*41,y=p.y+(dim?5:8)+sin(i)*1.4;
   const yaw=a-.48;
   put(bird,i*3,x,y,z,.32,.25,.98,yaw);
   for(let k=0;k<2;k++){
    const q=k?1:-1,flap=sin(t*5.32+i)*.69;
    put(bird,i*3+1+k,x+q*.57*cos(yaw),y+.47*flap,z-q*.57*sin(yaw),1.57,.13,.45,yaw-.15*q,flap*q);
   }
  }
  bird.instanceMatrix.needsUpdate=true;
  fish.visible=rings.visible=summer&&hypot(30-p.x,420-p.z)<155;
  if(fish.visible)for(let i=0;i<10;i++){
   const phase=(t*(wet?.56:.39)+.71*i)%1,r=(wet?25:dim?21:15)+(i%3)*2;
   const a=i*.14-.73,x=30+cos(a)*r,z=420+sin(a)*r,height=1.31-7.2*(phase-.5)**2;
   put(fish,2*i,x,-14+height,z+phase*2,.34,.41,.93,0,0,phase*2.84-1.42);
   put(fish,2*i+1,x,-14+height-.45*cos(3.14*phase),z+phase*2-.32,.13,.56,.43,0,0,phase*2.84-1.42);
   put(rings,i,x,-13.968,z,phase*1.54,phase*1.54,.03,0,0,-PI*.5);
  }
  fish.instanceMatrix.needsUpdate=rings.instanceMatrix.needsUpdate=true;
 }
 return update;
}
function air(scene){
 const uniforms={night:{value:0},dusk:{value:0},wet:{value:0},clock:{value:0},low:{value:0}};

 const sky=new T.Mesh(new T.SphereGeometry(2310,42,24),new T.ShaderMaterial({uniforms,side:T.BackSide,depthWrite:false,
 vertexShader:'varying vec3 ray; void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 ray; uniform float night,dusk,wet,clock,low;
 float hash(vec2 v){return fract(sin(dot(v,vec2(127.1,311.7)))*43758.546);}
 float noise(vec2 v){
  vec2 i=floor(v),f=fract(v);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);
 }
 void main(){
  vec3 d=normalize(ray);
  vec2 p=d.xz/max(.04,d.y)+vec2(.011,.007)*clock;
  float n=noise(p*1.96)+.44*noise(p*4.7)+.21*noise(p*9.5);
  float daylight=pow(max(dot(d,normalize(vec3(1.,.4,.3))),0.),12.);
  vec3 c=mix(vec3(.87,.9,1.),vec3(.086,.39,.73),smoothstep(.0,.56,d.y));
  c+=daylight*vec3(1.1,.6,.28);
  c=mix(c,vec3(1.,.91,.8),smoothstep(.88,1.15,n)*smoothstep(-.04,.15,d.y)*.71);
  c=mix(c,vec3(.22,.28,.38)+vec3(.31,.32,.34)*n,wet*.81);
  c=mix(c,mix(vec3(1.,.41,.17),vec3(.24,.15,.34),smoothstep(.0,.43,d.y)),.86*dusk);
  float star=step(.9987,hash(floor(d.xz*416.+d.y*173.)))*step(.035,d.y);
  c=mix(c,vec3(.014,.036,.115)+vec3(.061,.061,.11)*n+vec3(star),night);
  float shelf=smoothstep(.74,1.28,n+.24)*(1.-smoothstep(.014,.095,abs(d.y-.05)));
  c=mix(c,vec3(.86,.89,.98)*(1.-.8*night),shelf*low);
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`}));
 scene.add(sky);
 return (t,p,night,dusk,wet,winter)=>{
  sky.position.copy(p);uniforms.clock.value=t;
  uniforms.night.value=night;uniforms.dusk.value=dusk;uniforms.wet.value=wet;uniforms.low.value=winter?1:.13;
 };
}
function pond(parent){
 const uniforms={time:{value:0},ice:{value:0},night:{value:0},wet:{value:0}};
 const surface=new T.Mesh(new T.CircleGeometry(430,72),new T.ShaderMaterial({
 uniforms,side:T.DoubleSide,
 vertexShader:'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec2 p;uniform float time,ice,night,wet;
 void main(){
  vec2 q=p+vec2(sin(.47*p.y+time*.54),cos(.31*p.x-time*.4));
  q+=.6*vec2(cos(.31*p.x+.7*p.y-time),sin(.32*p.y+.71*p.x+time*.36));
  float w=sin(2.*q.y+sin(1.3*q.x+time)+time*1.6)+cos(.62*q.x+.73*q.y-time*.61);
  w+=.39*cos(7.*q.x+2.75*q.y-time)+.19*sin(1.9*q.x+time*2.);
  float fleck=smoothstep(.3,.8,sin(q.x*1.79+q.y)*.48+.37*cos(.92*q.x-time));
  w*=.82+.11*wet;
  float rim=smoothstep(1.55,1.96,w);
  float core=smoothstep(210.,465.,length(p));
  vec3 rgb=mix(vec3(.027,.25,.39),vec3(.037,.56,.54),core);
  rgb+=.024*w+rim*vec3(.41,.49,.56)*(.21+.8*fleck);
  rgb=mix(rgb,vec3(.31,.38,.43),wet*.48);
  rgb=mix(rgb,vec3(.36,.62,.72)+.046*w,ice*(.22+.49*smoothstep(.12,.72,core)));
  rgb+=vec3(1.,.95,.7)*.79*pow(max(0.,.36*w),6.)*smoothstep(-30.,190.,p.x);
  rgb*=1.-.81*night;
  gl_FragColor=vec4(rgb,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`
 }));
 surface.rotation.x=-PI*.5;surface.scale.set(1.87,1.12,1);surface.position.set(100,-14,630);parent.add(surface);
 return (t,night,wet,winter)=>{
  uniforms.time.value=t;uniforms.ice.value=winter?1:0;uniforms.night.value=night;uniforms.wet.value=wet
 };
}
export function landscape(scene,climate,legOnly,lead){
 const rand=rng(10544),colors=palette[climate.season]||palette.spring;
 const forms={cedar:cedar(),box:new T.BoxGeometry(),rock:new T.IcosahedronGeometry(.5),sphere:new T.SphereGeometry(.5,8,6),
  spire:new T.ConeGeometry(.5,1,9),shaft:new T.CylinderGeometry(.5,.5,1,10)};
 const mat=new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.68,metalness:.12});
 const roadMat=new T.MeshStandardMaterial({vertexColors:true,map:texture(cobble),side:T.DoubleSide,roughness:.72});
 roadMat.bumpMap=roadMat.map;roadMat.bumpScale=.045;
 const sideMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 roadMat.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec2 road=vMapUv;
   float crown=smoothstep(.35,.98,abs(road.x));
   float gap=.5+.24*sin(road.y*2.0+1.36*road.x)+.25*sin(road.y*8.05-4.4*road.x);
   float mottled=.8+.13*sin(road.y*3.62+road.x*4.21)+.06*cos(road.y*6.2-road.x*2.);
   float raked=smoothstep(.69,.91,sin((road.y+road.x*.57)*.782));
   float sweep=sin(road.y*1.18+.38*road.x)+.52*sin(road.x*3.77-road.y*3.47)+.21*cos(18.*road.x+11.*road.y);
   float canopy=smoothstep(.24,1.22,sweep)*smoothstep(.18,.98,abs(road.x));
   diffuseColor.rgb*=mottled*(1.-(.18+.41*gap)*crown)*(1.-.4*raked)*(1.-.5*canopy);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.23,.53,.58),.75*smoothstep(.774,.79,abs(road.x))*(1.-smoothstep(.836,.84,abs(road.x))));
  `);
 };
 const sky=air(scene),water=pond(scene),weather=currents(scene,forms,mat,climate.season);
 const winter=climate.season==='winter';
 const hemi=new T.HemisphereLight(0xe4f5ff,0xc59786,1.72),sun=new T.DirectionalLight(0xffe9bb,2);
 sun.position.set(-36,54,28);scene.add(sun,hemi);
 scene.fog=new T.FogExp2(0xb5deed,.00225);
 const routeSet=legOnly?links.slice(0,1):links;
 foundations(scene,forms,mat,colors,rand);
 roads(scene,routeSet,roadMat,sideMat,colors);
 const chunks=[];
 for(const r of routeSet){
  for(let d=0;d<r.length;d+=80)chunks.push({r,d,p:pose(r,min(d+40,r.length)),seed:chunks.length*7831+3981});
 }
 // Each plaza rim rides in the section of one road that meets it.
 for(const name in places){
  const c=chunks.find(c=>!c.d&&c.r.a===name)||chunks.findLast(c=>c.r.b===name);
  if(c)(c.rims??=[]).push(name);
 }
 // Keep 80 m streaming and its hysteresis independent of draw calls.
 // Adjacent sections share one instance buffer per shape in a 160 m
 // sector. Rebuild only a changed sector, preserving each section's seed.
 const sectors=new Map();
 for(const c of chunks){
  const k=links.indexOf(c.r)+'/'+floor(c.d/160);
  if(!sectors.has(k))sectors.set(k,{sections:[],group:null});
  const sector=sectors.get(k);
  sector.sections.push(c);
  c.sector=sector;c.loaded=false;
 }
 const maps=[skin(rand),sail(rand)];
 const adult=makeWhale(scene,...maps,false,false,rand);
 const calf=climate.season==='spring'||lead?makeWhale(scene,...maps,true,false,rand):null;
 const a=new T.Vector3();
 let lastX=1e5,lastZ=1e5,lastY=1e5;
 function rebuild(sector){
  const old=sector.group;
  if(old){
   old.removeFromParent();
   old.traverse(o=>{if(o.isInstancedMesh)o.dispose()});
   sector.group=null;
  }
  if(!sector.sections.some(v=>v.loaded))return;
  const group=sector.group=new T.Group(),{put,flush}=batch(group,forms,mat);
  for(const v of sector.sections)if(v.loaded){
   ridge(put,v.r,v.d,min(v.r.length,v.d+80),colors,v.seed,v.rims);
  }
  flush();scene.add(group);
 }
 function update(t,p,env=climate){
  const wet=env.weather==='rain',over=env.weather==='overcast',shade=wet?1:over?.61:0;
  const h=env.hour??11,night=clamp((abs(h-12)-5.92)*.7,0,1),dusk=max(0,1-abs(abs(h-12)-5.7)*.77);
  sky(t,p,night,dusk,shade,winter);water(t,night,shade,winter);weather(t,p,env);
  scene.fog.density=(wet?.0036:over?.0028:.00195)+(winter?.00059:0);
  scene.fog.color.set(night>.5?0x28385d:dusk>.49?0xedb78b:shade?0xadbcc7:0xb9dcef);
  sun.color.set(night>.5?0xa7b7ea:dusk>.49?0xffaf64:0xffeacd);
  sun.intensity=(2.38-shade*1.21)*(1-.72*night);
  hemi.color.set(shade?0xd6e4eb:0xe4f5ff);hemi.intensity=1.62-.77*night;
  sun.position.set(66*sin((h-12)*.24),53,22);
  if(hypot(lastX-p.x,lastY-p.y,lastZ-p.z)>12){
   lastX=p.x;lastY=p.y;lastZ=p.z;
   const changed=new Set();
   for(const v of chunks){
    const dist=a.copy(v.p).distanceTo(p);
    const loaded=v.loaded?dist<=238:dist<195;
    if(loaded!==v.loaded){v.loaded=loaded;changed.add(v.sector)}
   }
   for(const sector of changed)rebuild(sector);
  }
  const angle=t*.075+.52,centerX=legOnly?-610:184;
  const pass=lead?-1:1;
  adult(t,centerX+98*cos(angle)+pass*18,28+7*cos(t*.37),353+81*sin(angle),5.82,.14,angle-.4,.14);
  calf?.(t+.67,centerX+98*cos(angle)-pass*18,24+5*sin(t*.32),339+81*sin(angle),3.7,.1,angle-.23,.17);
 }
 const shade=new T.Mesh(new T.CircleGeometry(.55,30),new T.MeshBasicMaterial({color:0x4a3541,transparent:true,opacity:.45,depthWrite:false}));
 shade.rotation.x=-PI/2;scene.add(shade);
 return {
  update(t,p,env){update(t,p,env);shade.position.copy(p);shade.position.y+=.033},
  get loaded(){return chunks.filter(c=>c.loaded).length},
  dispose(){
   const used=new Set([...maps,...Object.values(forms),mat,roadMat,roadMat.map,sideMat]);
   scene.traverse(o=>{
    if(o.geometry)used.add(o.geometry);
    if(o.isInstancedMesh)used.add(o);
    if(o.material){used.add(o.material);for(const m of Object.values(o.material))if(m?.isTexture)used.add(m)}
   });
   used.forEach(m=>m.dispose());scene.clear();
  }
 };
}
