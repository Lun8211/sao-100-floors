// ai_assisted: true · human_reviewed: true · MIT
// Shuo's workshop and the Afterglow inn. Static joinery is batched by finish;
// the shutters, cloth rack and still-life details keep their own state.
import * as T from 'three';
import {changeRack} from "./pockets.js";
import {paperStand} from './sketch.js';
import {counterTickets} from './counter-tickets.js';

const {PI,sin,cos}=Math, tau=PI*2;
const brown=0x604030, oak=0x975633, brass=0xd5964b, gold=0xf5c35b,
  ivory=0xffe4ad, fir=0x16433f, wine=0x882f3b, iron=0x29333c;
const blooms=[0xffecbe,0xd75257,0xf7b431,0xa7b9f0,0xf88970,0xffd488];
const greens=[0x2e6946,0x98ae4b,0x326f5d,0x52753d,0x213f41];

function surface(n,paint){
  const c=document.createElement('canvas'); c.width=c.height=n;
  paint(c.getContext('2d'),n);
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}
function timber(random){
  // A tileable elongated fibre field, with value ripples round the knots.
  return surface(256,(g,n)=>{
    const b=g.createImageData(n,n);
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const u=x*tau/n,v=y*tau/n;
      const h=81*v+2.6*sin(u*2+sin(v*3))+2*sin(7*v-u)+sin(2*u+v*13);
      const f=204+13*sin(h)+8*sin(h*2)+15*sin(15*v+sin(u*3))+random()*25;
      const k=(x+n*y)*4;
      b.data[k]=f;b.data[k+1]=f;b.data[k+2]=f;b.data[k+3]=255;
    }
    g.putImageData(b,0,0);
  });
}
function carpet(inn){
  return surface(512,(g,n)=>{
    g.fillStyle=inn?'#813536':'#165552';g.fillRect(0,0,n,n);
    for(let i=0;i<n;i+=3){
      g.fillStyle='rgba(255,214,148,.06)';g.fillRect(0,i,n,1);g.fillRect(i,0,1,n);
    }
    g.strokeStyle='#ddb16c';
    for(const [b,w] of [[7,5],[15,1],[35,2],[40,4]]){g.lineWidth=w;g.strokeRect(b,b,n-2*b,n-2*b)}
    g.translate(256,256);
    for(let r=0;r<4;r++){
      g.rotate(PI/2);
      for(let j=-11;j<=11;j++){
        g.save();g.translate(20*j,231);
        g.rotate(PI/4);g.fillStyle=j%2?'#eea857':'#fff0c5';g.fillRect(-4,-4,8,8);g.restore();
      }
    }
    for(let a=0;a<12;a++){
      g.rotate(tau/12);
      g.lineWidth=2.5;g.beginPath();g.moveTo(0,198);
      g.quadraticCurveTo(53,118,0,28);g.quadraticCurveTo(-53,118,0,198);g.stroke();
      g.beginPath();g.moveTo(0,163);g.lineTo(0,60);g.stroke();
      g.fillStyle=a%3?'#d18944':'#f5e5ae';g.beginPath();
      g.ellipse(0,103,9,27,0,0,tau);g.fill();
    }
  });
}
function batch(group,mats){
  const data={},cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(1,6,4),
    tube=new T.CylinderGeometry(1,1,1,12),loop=new T.TorusGeometry(1,.058,5,32);
  const v=new T.Vector3(),normal=v.clone(),col=new T.Color(),s=v.clone(),pos=v.clone();
  const up=new T.Vector3(0,1,0),q=new T.Quaternion(),e=new T.Euler();
  function stamp(key,tint,geo,x,y,z,w,h,d,rotation){
    const b=data[key]??={p:[],n:[],c:[],i:[],uv:[]};
    const base=b.p.length/3,attrs=geo.attributes;
    pos.set(x,y,z);s.set(w,h,d);
    if(rotation?.isQuaternion)q.copy(rotation);else q.setFromEuler(e.set(...(rotation||[0,0,0])));
    col.set(tint);
    for(let i=0;i<attrs.position.count;i++){
      v.fromBufferAttribute(attrs.position,i).multiply(s).applyQuaternion(q).add(pos);
      normal.fromBufferAttribute(attrs.normal,i).divide(s).normalize().applyQuaternion(q);
      b.p.push(v.x,v.y,v.z);b.n.push(normal.x,normal.y,normal.z);
      b.c.push(col.r,col.g,col.b);
      b.uv.push(attrs.uv.getX(i),attrs.uv.getY(i));
    }
    for(const i of geo.index.array)b.i.push(base+i);
  }
  function block(k,c,...a){stamp(k,c,cube,...a)}
  function orb(k,c,...a){stamp(k,c,sphere,...a)}
  function pot(k,c,x,y,z,r,h){stamp(k,c,tube,x,y,z,r,h,r)}
  function ring(k,c,x,y,z,r,R){stamp(k,c,loop,x,y,z,r,r,r,R)}
  const diff=v.clone(),dir=new T.Quaternion();
  function bar(k,c,a,b,r){
    diff.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const h=diff.length(); if(h<.0001)return;
    dir.setFromUnitVectors(up,diff.normalize());
    stamp(k,c,cube,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,h,r,dir);
  }
  function finish(){
    for(const [k,b] of Object.entries(data)){
      const g=new T.BufferGeometry();
      for(const [key,a,n] of [['position',b.p,3],['normal',b.n,3],['color',b.c,3],['uv',b.uv,2]])
        g.setAttribute(key,new T.Float32BufferAttribute(a,n));
      g.setIndex(b.i);g.computeBoundingSphere();
      const m=new T.Mesh(g,mats[k]);m.name='054-venue-'+k;group.add(m);
    }
    for(const g of [cube,sphere,tube,loop])g.dispose();
  }
  return {block,orb,pot,ring,bar,finish};
}

// The sheet is folded over the one section of sill which rattled. A hand-wide
// gap behind the bowl lets the breeze catch the short, pleated inner curtain.
const bowlZ=5.693;
const sillTrimZ=bowlZ-.287-.015/2;
// Let the player slide along the sill and through the middle of the doorway.
// The common shop bounds would put the player's head inside the bowl.
export const innBounds=Object.freeze([5.67,-5.62,sillTrimZ-.496]);
function innWindow(wall,mats){
  const lip=new T.Group(),spoon=new T.Group(),cloth=new T.Group();
  wall.add(lip,cloth);lip.position.set(3.29,1.426,bowlZ);lip.add(spoon);
  const b=batch(lip,mats);
  b.block('wood',oak,0,-.116,.07,2.26,.127,.707);
  b.block('metal',brass,0,-.128,-.287,2.26,.02,.015);
  // Only show the pad once Hemo’s mother has received the sheet.
  const pad=new T.Group();pad.name='南窗 · 雙摺床單';lip.add(pad);pad.visible=false;
  const folds=batch(pad,mats);
  for(let i=0;i<3;i++){
    folds.block('mat',i===2?0xfff0d1:ivory,-.18,-.045+.017*i,.077,1.707-i*.038,.019,.543);
  }
  for(const side of [-1,1]){
    for(const [u,w,col] of [[.702,.044,0x1b7681],[.765,.024,0x174657]]){
      folds.block('mat',col,-.18+side*u,-.027,.076,w,.055,.552);
    }
  }
  for(let i=-4;i<=4;i++){
    const x=.131*i-.16;
    folds.orb('mat',0xe4a440,x,.002,-.164,.021,.004,.015);
    folds.orb('mat',0x628453,x-.022,.002,-.145,.025,.004,.009,[0,.72,0]);
  }
  folds.finish();
  // Lathe profile runs under the foot, around the rolled rim and down the
  // glazed interior. Vertex colour bands make the enamel a single draw.
  const profile=[[0,0,0x103646],[.108,0,0x153045],[.11,.021,0xd1ab65],[.093,.033,0x20444f],
    [.152,.052,0x126f73],[.202,.093,0x138989],[.239,.154,0x19526a],[.249,.195,0x112c50],
    [.255,.216,0x527387],[.241,.222,0xffedc3],[.232,.2,0xffefcb],[.21,.143,0xe5c58d],
    [.172,.098,0xffe6b9],[.115,.068,0xc49975],[0,.067,0xb98757]];
  const ceramic=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),40);
  const tint=profile.map(([,,color])=>new T.Color(color)),colors=[];
  for(let i=0;i<ceramic.attributes.position.count;i++)colors.push(...tint[i%tint.length].toArray());
  ceramic.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  lip.add(new T.Mesh(ceramic,mats.mat));
  b.ring('metal',gold,0,.075,0,.187,[PI/2,0,0]);
  b.ring('metal',gold,0,.184,0,.246,[PI/2,0,0]);
  for(let i=0;i<16;i++){
    const a=tau*i/16;
    b.orb('mat',ivory,.23*sin(a),.135,.23*cos(a),.017,.028,.012,[-.51,a,0,'YXZ']);
    for(const s of [-1,1]){
      const u=a+s*.125;
      b.orb('metal',gold,.219*sin(u),.115,.219*cos(u),.026,.009,.009,[-.51,u,s*.42,'YXZ']);
    }
  }
  b.finish();
  const handle=batch(spoon,mats);
  spoon.position.set(-.236,.222,-.021);
  handle.bar('wood',brown,[.099,-.078,0],[-.249,.167,0],.025);
  handle.orb('wood',oak,.125,-.106,0,.071,.013,.051,[0,0,-.5]);
  handle.orb('metal',brass,-.246,.166,0,.034,.022,.023,[0,0,-.64]);
  handle.finish();
  const rim=new T.Mesh(new T.TorusGeometry(.25,.009,7,40),new T.MeshStandardMaterial({
    color:gold,emissive:0xffdf96,emissiveIntensity:.17,metalness:.44,roughness:.33
  }));
  lip.add(rim);rim.rotation.x=PI/2;rim.position.y=.218;
  const glint=new T.Group(),spark=batch(glint,mats);
  lip.add(glint);glint.position.set(-.204,.231,-.162);
  spark.orb('glass',0xffffdb,0,0,0,.016,.104,.016);
  spark.orb('glass',0xffebae,0,0,0,.069,.015,.015);
  spark.orb('glass',0xf9dd86,-.062,.095,0,.013,.025,.012);
  spark.finish();glint.visible=false;
  // Narrow folds with different lengths, a stitched hem and a little weight.
  cloth.position.set(4.46,3.784,5.67);
  const c=batch(cloth,mats);
  for(let i=0;i<14;i++){
    const u=(i-7)*.059,v=2.672-.39*u+.032*cos(i*1.45),z=.083*sin(i*1.51);
    const x=u+.062;
    c.block('mat',i%2?0xf1b667:0xf4cb84,x,-v/2,z,.077,v,.062,[0,.49*cos(i*1.51),0]);
    c.block('mat',wine,x,-v+.114,z,.077,.078,.075);
    c.block('mat',0xffedb4,x,-v+.21,z,.077,.023,.075);
    c.orb('metal',brass,x,-v,z,.025,.043,.025);
  }
  c.finish();
  function reply(t,strength){
    cloth.rotation.x=.045*sin(t*4.7)*Math.min(1,t);
    cloth.rotation.z=-.034*(1-cos(t*3.42));
    rim.material.emissiveIntensity=.17+strength*3;
    spoon.rotation.z=-.32*strength;
    glint.visible=strength>.005;
    glint.scale.setScalar(Math.sqrt(strength));
  }
  reply.folded=value=>{pad.visible=value;lip.position.y=value?1.426:1.374};
  return reply;
}

// The follow camera is free to pass behind the entrance. Hide only this
// wall's geometry on those views, keeping the back and sides in frame.
function southWall(group,mats,inn){
  const wall=new T.Group(),leaf=new T.Group();group.add(wall,leaf);
  const {block,orb,pot,ring,bar,finish}=batch(wall,mats);
  const z=6.16;
  block('mat',0xb78c63,0,3,z+.12,12.43,6,.21);
  for(let i=0;i<25;i++)
    block('wood',i%2?0x714133:0x83533d,-6+i*.5,.62,z,.49,1.24,.19);
  for(const y of [.12,1.21,4.2,5.26])block('wood',brown,0,y,z-.08,12.44,.18,.18);
  for(const s of [-1,1])for(const x of [1.29,5.12])
    block('wood',brown,x*s,2.82,z-.13,.26,5.63,.33);
  for(let i=0;i<11;i++)
    block('wood',i%2?0x895f3b:oak,.214*(i-5),1.5,z-.19,.209,3,.16);
  for(const y of [.36,2.62,3.08])block('wood',brown,0,y,z-.27,2.36,.17,.14);
  for(const s of [-1,1])for(const y of [.36,2.62]){
    block('metal',iron,.86*s,y,z-.36,.66,.1,.07);
    for(let i=0;i<3;i++)orb('metal',brass,s*(.65+i*.22),y,z-.404,.032,.032,.027);
  }
  ring('metal',gold,-.69,1.34,z-.38,.136);
  orb('metal',brass,-.69,1.47,z-.32,.1,.1,.1);
  for(const s of [-1,1]){
    const x=3.2*s;
    block('glass',0x94dcff,x,2.56,z-.025,2.95,2.45,.048);
    for(const d of [-1,1]){
      block('wood',oak,x+d*1.48,2.56,z-.16,.17,2.58,.29);
      block('wood',oak,x,2.56+d*1.24,z-.16,3.22,.17,.29);
      block('metal',brass,x+d*1.34,2.56,z-.17,.04,2.4,.1);
    }
    for(let i=-1;i<=1;i++){
      const b=i===0&&s===1&&inn?batch(leaf,mats):{block};
      const u=x+.93*i;
      b.block('glass',0xffda90,u,2.56,z-.111,.913,2.35,.025);
      for(let j=-1;j<=1;j++)b.block('wood',brown,u+.456*j,2.56,z-.158,.056,2.35,.035);
      for(let j=-1;j<=1;j++)b.block('wood',brown,u,2.56+j*.61,z-.156,.912,.056,.026);
      if(b.finish){
        b.block('metal',brass,u+.378,1.75,z-.208,.135,.136,.042);
        b.block('wood',brown,u+.326,1.75,z-.247,.24,.05,.052);
        b.finish();
      }
    }
    block('wood',oak,x,1.31,z-.31,3.31,.13,.53);
    for(const d of [-1,1])for(let j=0;j<5;j++){
      const u=x+d*(1.59+j*.07),h=2.96-.08*j;
      block('mat',j%2?0x783041:wine,u,2.53,z-.32+.041*cos(j*3),.13,h,.12);
      block('metal',gold,u,1.99,z-.35,.141,.08,.139);
    }
  }
  finish();
  const bowl=inn?innWindow(wall,mats):null;
  for(const layer of [wall,leaf])layer.traverse(m=>{
    if(!m.isMesh)return;
    const count=m.geometry.index.count;
    m.onBeforeRender=(_r,_s,camera)=>m.geometry.setDrawRange(0,camera.position.z>5.75?0:count);
  });
  return {shutter:leaf,bowl};
}

export function createVenue(group,zone){
  const inn=zone==='inn',colliders=[];
  let seed=inn?245:342;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const pick=a=>a[Math.floor(random()*a.length)];
  const lit=props=>new T.MeshStandardMaterial({vertexColors:true,roughness:.78,...props});
  const mats={
    wood:lit({map:timber(random)}),mat:lit({}),metal:lit({metalness:.48,roughness:.32}),
    glass:new T.MeshBasicMaterial({vertexColors:true}),
    tile:lit({map:carpet(inn)}),
  };
  const {block,orb,pot,ring,bar,finish}=batch(group,mats);
  const {shutter,bowl}=southWall(group,mats,inn);
  const shade=surface(64,(g,n)=>{
    const grad=g.createRadialGradient(32,32,0,32,32,32);
    grad.addColorStop(0,'rgba(24,12,26,.95)');
    grad.addColorStop(.58,'rgba(31,15,21,.68)');grad.addColorStop(1,'rgba(42,24,35,0)');
    g.fillStyle=grad;g.fillRect(0,0,n,n);
  });
  mats.ao=new T.MeshBasicMaterial({map:shade,transparent:true,depthWrite:false,vertexColors:true});
  function mark(x,z,w,d,y=.004){
    // A single decal face is enough, even in a room without dynamic shadows.
    block('ao',0xe4d4bf,x,y,z,w,.0005,d);
  }
  function solid(x,z,w,d,h){
    colliders.push({x,z,w,d,h});
    if(w<10&&d<10)mark(x,z,w*1.65,d*1.65);
  }
  // Herringbone edging surrounds the sunlit oak boards.
  block('wood',brown,0,-.107,0,12.4,.15,14);
  for(let i=0;i<44;i++){
    const z=.28*i-6;
    for(let j=-2;j<=2;j++){
      const x=3.9*j+(i%3-1)*1.26;
      block('wood',pick([0xb9784d,0x965b42,0x9c5f3a,0x99533a,0xb66d4d]),x,-.042,z,3.89,.084,.276);
    }
  }
  for(let k=0;k<3;k++)block('tile',0xeedbbd,0,.004,-3.3+3.3*k,3.3,.007,3.29);
  for(const side of [-1,1]){
    block('wood',brown,side*1.78,.004,0,.22,.006,12.4);
    block('metal',brass,side*1.78,.009,0,.029,.006,12.4);
    block('mat',0xcdb192,side*6.21,3,0,.22,6,12.5);
    solid(side*6.22,0,.24,12.5,6);
    for(let i=0;i<25;i++)
      block('wood',i%2?0x744533:0x885039,6*side,.67,-6+i*.5,.22,1.34,.49);
    for(const y of [.19,1.28,4.74])block('wood',brown,side*5.9,y,0,.24,.18,12.4);
    for(const z of [-5.8,-2.55,.55,3.5,5.9]){
      block('wood',brown,side*5.84,2.76,z,.36,5.52,.35);
      bar('wood',brown,[side*5.84,3.4,z],[side*4.23,5.14,z],.22);
      for(const y of [.24,1.43,3.57])block('metal',brass,side*5.84,y,z,.42,.083,.41);
    }
  }
  block('wood',0x533637,0,5.82,0,12.5,.3,13);
  for(let z=-5.8;z<6;z+=3)block('wood',brown,0,5.19,z,12.4,.31,.34);
  solid(0,-6.15,12.5,.28,6);
  block('mat',inn?0x514347:0x405153,0,3,-6.22,12.5,6,.24);
  for(let i=0;i<25;i++)
    block('wood',i%2?0x564035:0x603d32,-6+i*.5,.67,-6,.49,1.34,.18);
  for(const y of [.17,1.32,4.92])block('wood',brown,0,y,-5.9,12.36,.16,.2);
  function lancet(x,r,hue){
    const base=1.51, top=3.45;
    block('glass',hue,x,(top+base)*.5,-5.95,r*2,top-base,.06);
    for(let i=0;i<32;i++){
      const a=i*PI/32,b=(i+1)*PI/32;
      const p=[x+r*cos(a),top+r*sin(a),-5.84],e=[x+r*cos(b),top+r*sin(b),-5.84];
      const half=r*sin(Math.min(a,PI-b))*.5;
      block('glass',hue,(p[0]+e[0])/2,top+half,-5.95,p[0]-e[0]+.002,half*2+.01,.058);
      bar('wood',brown,p,e,.156);
      bar('metal',gold,[x+.87*r*cos(a),top+.87*r*sin(a),-5.82],[x+.87*r*cos(b),top+.87*r*sin(b),-5.82],.039);
    }
    for(const s of [-1,1]){
      block('wood',brown,x+s*r,2.44,-5.84,.19,2.17,.21);
      block('metal',brass,x+s*r*.88,2.44,-5.82,.035,2.04,.053);
    }
    for(const f of [-.54,0,.54])block('metal',iron,x+r*f,2.45,-5.88,.055,2,.04);
    for(const y of [2,2.82,top])block('metal',iron,x,y,-5.86,r*2,.063,.064);
    for(let k=0;k<12;k++){
      const a=k*PI/12;
      bar('metal',iron,[x,top,-5.84],[x+r*cos(a),top+r*sin(a),-5.84],.033);
    }
    ring('metal',brass,x,top,-5.77,r*.44);
    block('wood',oak,x,1.46,-5.7,r*2+.44,.17,.74);
  }
  for(const s of [-1,1]){
    lancet(s*2.66,.88,0xffdfa2);
    block('wood',brown,s*1.41,2.74,-5.83,.26,5.5,.39);
    bar('wood',brown,[s*1.4,3.52,-5.79],[s*.3,4.92,-5.79],.135);
    block('mat',inn?wine:fir,s*4.91,3.08,-5.92,1.17,3.7,.066);
    block('metal',brass,s*4.91,1.38,-5.86,1.17,.106,.05);
    ring('metal',gold,s*4.91,3.54,-5.79,.38);
    block('metal',gold,s*4.91,3.54,-5.8,.24,.24,.05,[0,0,.785]);
  }
  if(!inn)lancet(0,1.14,0xffedcb);
  function lamp(x,y,z,r){
    pot('metal',iron,x,(5.2+y)/2,z,.02,5.2-y);
    orb('glass',0xffda8c,x,y,z,r,r*1.54,r);
    for(const d of [-1,1])pot('metal',brass,x,y+d*r*1.28,z,r*.74,r*.35);
    for(let i=0;i<6;i++){
      const a=tau*i/6;bar('metal',iron,[x+r*.74*cos(a),y-r*1.3,z+r*.74*sin(a)],[x+r*.74*cos(a),y+r*1.3,z+r*.74*sin(a)],.024);
    }
    pot('metal',brass,x,y-r*1.82,z,r*.22,r*.76);
  }
  for(const s of [-1,1])for(const z of [-3.5,1,4.5])lamp(s*2.49,3.19,z,.23);
  function bud(x,y,z,r,c){
    for(let i=0;i<6;i++){
      const a=i*tau/6;
      orb('mat',c,x+cos(a)*r*.59,y+sin(a)*r*.59,z,r*.4,r*.53,.45*r,[0,0,a-PI/2]);
    }
    orb('mat',0xffc64c,x,y,z+r*.25,.39*r,.39*r,.37*r);
  }
  function wreath(x,y,z,r,f=1){
    ring('wood',oak,x,y,z,r);
    for(let i=0;i<34*f;i++){
      const a=tau*i/34;
      const px=x+cos(a)*r,py=y+sin(a)*r;
      for(const s of [-1,1])orb('mat',pick(greens),x+cos(a)*r*(1+s*.08),y+sin(a)*r*(1+s*.08),z+.046*r,r*.085,r*.24,r*.064,[0,0,a+s*.6]);
      if(i%2===0)bud(px,py,z+r*.11,r*.148,pick(blooms));
    }
  }
  function planter(x,y,z,r,n=12){
    pot('mat',pick([fir,wine,0x42526a,0xc46f47]),x,y+r*.73,z,r*.84,r*1.46);
    for(const u of [.16,.32,1.37])pot('metal',brass,x,y+r*u,z,r*.88,r*.083);
    pot('mat',brown,x,y+r*1.48,z,r*.78,.056);
    for(let i=0;i<n;i++){
      const a=i*2.4,h=r*(1.95+random()*1.4),u=r*(.4+random()*.74);
      const p=x+u*cos(a),q=z+u*sin(a),f=y+h;
      bar('mat',pick(greens),[x,y+r*1.14,z],[p,f,q],r*.049);
      orb('mat',pick(greens),p,f-r*.47,q,r*.17,r*.53,r*.092,[0,a,cos(a)*.95]);
      bud(p,f,q,r*(.25+random()*.16),pick(blooms));
    }
  }
  function table(x,z,w,d){
    solid(x,z,w,d,.97);
    for(const s of [-1,1])for(const k of [-1,1]){
      const u=x+s*(w/2-.16),v=z+k*(d/2-.16);
      mark(u,v,.55,.54);
      for(const [y,r,h,c] of [[.42,.074,.84,brown],[.12,.112,.12,oak],[.23,.084,.055,brass],[.66,.098,.18,oak]])
        pot('wood',c,u,y,v,r,h);
    }
    block('wood',brown,x,.81,z,w-.09,.13,d-.055);
    block('metal',brass,x,.89,z,w,.034,d);
    for(let j=0;j<5;j++)block('wood',j%2?oak:0xab734c,x,.942,z+d*(j-2)/5,w,.086,d/5-.004);
  }
  function bottle(x,y,z,r,h,c){
    pot('mat',c,x,y+.33*h,z,r,.66*h);
    orb('mat',c,x,y+.64*h,z,r,.2*h,r);
    pot('mat',c,x,y+.86*h,z,r*.42,.25*h);
    pot('wood',oak,x,y+h,z,r*.33,.1*h);
    pot('metal',gold,x,y+.85*h,z,r*.47,.042);
    block('mat',ivory,x,y+.35*h,z+r,.97*r,h*.25,.011);
  }
  for(const s of [-1,1]){
    const x=5.32*s;
    block('wood',brown,s*5.71,1.44,-3.86,.21,2.88,2.69);
    solid(x,-3.86,.82,2.77,2.92);
    for(const v of [-5.18,-2.54])block('wood',oak,x,1.45,v,.78,2.9,.1);
    for(let j=0;j<=4;j++){
      const y=.14+j*.68;
      block('wood',oak,x,y,-3.86,.82,.1,2.77);
      if(j<4)for(let k=0;k<8;k++){
        const z=-4.98+.318*k;
        if(j%2===0)bottle(x,y+.05,z,.093+random()*.045,.26+random()*.31,pick([fir,wine,0xb79769,0x8d664b]));
        else {
          const hue=pick([0x395264,0x476154,0x975139,0x922f3f]);
          pot('mat',hue,x,y+.24,z,.145,.38);
          pot('metal',gold,x,y+.44,z,.15,.05);
        }
      }
    }
    planter(2.69*s,1.545,-5.62,.25,9);
    planter(4.81*s,0,-5.45,.45,19);
    solid(4.81*s,-5.45,.89,.89,1.5);
    planter(4.82*s,0,4.48,.45,22);
    solid(4.82*s,4.48,.97,.97,1.64);
  }
  const key=new T.PointLight(0xffd07e,inn?17:36,11,2);
  key.position.set(-2.29,3.25,-3.2);
  const fill=new T.PointLight(0xffad60,15,10,2);
  fill.position.set(2.6,2.89,1);
  group.add(key,fill);
  // Hooks keep story-dependent batches small, without rebuilding the room.
  const updates=[];
  if(!inn){
    solid(1.91,-3.18,1.32,.73,2.08);
    updates.push(changeRack(group,mats,batch));
    wreath(0,3.25,-5.58,.83);
    for(const s of [-1,1]){
      wreath(4.91*s,3.54,-5.64,.41);
      for(let j=0;j<3;j++){
        // Raise the outer east wreath clear of the sightline from the
        // counter to the ticket tray when the follow camera tilts down.
        const z=-1.39+j*1.37,y=s>0&&j===2?4.16:2.59+(j%2)*.6,x=3.9*s;
        bar('metal',brass,[x,5.2,z],[x,y,z],.014);
        wreath(x,y,z,.35+.095*j,.9);
      }
      table(s*3.31,-1.15,2.8,1.34);
      block('mat',s<0?fir:wine,s*3.31,.99,-1.15,1.12,.01,1.35);
      block('mat',s<0?fir:wine,s*3.31,.73,-.47,1.12,.52,.024);
      for(const y of [.51,.56])block('metal',gold,s*3.31,y,-.45,1.12,.017,.027);
      planter(s*4.34,.985,-1.24,.26);
      for(let i=0;i<4;i++)bottle(s*(2.21+.25*i),.985,-1.61,.085,.26+random()*.34,pick([fir,wine,0x956b48]));
      for(let n=0;n<3;n++){
        const x=s*(2.43+.9*n);
        planter(x,0,2.31+sin(n*3),.29+.06*n,14);
        solid(x,2.31+sin(n*3),.74,.74,1.45);
      }
    }
    // First-dance flowers are brought in, finished and tied with a ribbon.
    const returned=new T.Group(),b=batch(returned,mats);
    for(let i=0;i<10;i++){
      const a=PI+.15+i*.288,x=-3.31+cos(a)*.323,y=1.32+sin(a)*.323;
      b.orb('mat',fir,x,y,-1.215,.064,.094,.053,[0,0,a]);
      for(let j=0;j<4;j++)b.orb('mat',ivory,x+cos(j*PI/2)*.03,y+sin(j*PI/2)*.03,-1.187,.029,.03,.025);
    }
    for(const s of [-1,1]){
      b.bar('mat',wine,[-3.31,1.006,-1.1],[-3.31+s*.17,1.006,-.52],.04);
      b.bar('mat',wine,[-3.31+s*.17,1.006,-.52],[-3.31+s*.21,.66,-.426],.04);
    }
    b.finish();group.add(returned);
    updates.push((t,world)=>{returned.visible=!!world.firstDance});
    updates.push(paperStand(group));
    updates.push(counterTickets(group,mats,batch,{block,orb}).update);
    // Twigs, the left-ear opening, unbound flowers and the two torn ticket halves.
    wreath(-3.31,1.32,-1.25,.323,.56);
    bar('wood',brown,[-3.31,.993,-1.39],[-3.31,1.47,-1.39],.032);
    for(let i=0;i<7;i++){
      const x=-3.58+i*.086;
      bar('mat',pick(greens),[x,1.012,-.61],[x+.23,1.032,-.74],.015);
      bud(x+.23,1.052,-.74,.071,pick(blooms));
    }
    for(const s of [-1,1]){
      const x=-2.43+s*.118;
      block('mat',ivory,x,.993,-.78,.22,.012,.31);
      for(let i=0;i<3;i++)block('mat',brown,x,1.001,-.88+i*.035,.14,.004,.01);
      pot('mat',wine,x,1.007,-.725,.049,.01);
      ring('metal',gold,x,1.014,-.725,.033,[PI/2,0,0]);
    }
    for(let i=0;i<5;i++){
      const x=2.28+i*.38;
      pot('wood',brown,x,1.127,-.85,.143,.284);
      pot('mat',pick([fir,wine,0x5e7291,0xf1b23b]),x,1.117,-.85,.119,.22);
      for(const y of [1.015,1.254])pot('metal',brass,x,y,-.85,.15,.049);
    }
    // Delivery rack. The joined broad coat can become two shorter capes.
    for(const s of [-1,1])pot('wood',brown,s*1.17,1.09,-4.99,.053,2.18);
    bar('metal',brass,[-1.26,2.19,-4.99],[1.26,2.19,-4.99],.064);
    solid(0,-4.99,2.6,.42,2.2);
    const rack=[];
    for(const cut of [false,true]){
      const root=new T.Group(), b=batch(root,mats);
      for(const x of cut?[-.58,.58]:[0]){
        b.ring('metal',gold,x,2.13,-4.99,.087);
        const hue=x>0?wine:fir,drop=cut?.79:1.34;
        for(let k=-7;k<=7;k++){
          const a=k*.185;
          const pt=f=>[x+sin(a)*(.335+.122*f),1.98-f*drop,-5.01+cos(a)*.23+.035*sin(k*4)];
          b.bar('mat',hue,pt(0),pt(1),.096);
          b.bar('metal',gold,pt(.9),pt(.94),.1);
        }
        b.orb('mat',ivory,x,1.96,-4.94,.32,.104,.2);
        b.orb('metal',gold,x,1.91,-4.67,.059,.059,.05);
      }
      b.finish();group.add(root);rack.push(root);
    }
    updates.push((t,world,has)=>{
      rack[1].visible=has('split');
      rack[0].visible=!rack[1].visible;
    });
  }else{
    // A stone hearth with a fan of firebrick, banked coals and a row of
    // scuff-proof andirons. The inn's fire lights the keeper from behind.
    key.color.set(0xff8037);key.position.set(0,1.22,-4.42);
    fill.color.set(0xffd494);fill.position.set(-2.55,3.25,-.55);fill.intensity=32;
    solid(0,-5.25,2.81,1.43,5.4);
    block('mat',0x321c19,0,.95,-5.59,2.32,1.92,.43);
    const masonry=[0x72574e,0x5b4c4c,0x5e4740,0x98775d];
    for(let i=0;i<13;i++){
      const w=i<4?2.54:1.86,y=1.83+i*.311;
      for(let j=0;j<4;j++)block('mat',pick(masonry),(j-1.5)*w*.25,y,-5.49,w*.25-.012,.298,1.06);
    }
    for(const s of [-1,1]){
      for(let i=0;i<6;i++)block('mat',pick(masonry),s*1.04,.17+.328*i,-5.25,.438,.32,.99);
      for(const y of [.3,1.5,1.68])block('mat',0xd2ad83,s*1.04,y,-5.18,.51,.107,1.1);
    }
    for(let i=0;i<11;i++){
      const a=PI*(i+.5)/11;
      block('mat',pick(masonry),.91*cos(a),1.23+.7*sin(a),-5.13,.35,.257,.88,[0,0,a]);
    }
    for(let i=0;i<7;i++)block('mat',pick(masonry),.404*(i-3),.12,-5.21,.398,.24,1.56);
    for(const y of [2.08,2.24]){
      block('wood',oak,0,y,-5.13,2.8,.158,1.14);
      block('metal',brass,0,y,-4.54,2.81,.046,.071);
    }
    for(const s of [-1,1]){
      bottle(s*1.02,2.32,-4.96,.12,.53,fir);
      bottle(s*.72,2.32,-4.96,.098,.34,wine);
    }
    wreath(0,3.21,-4.88,.593);
    for(let j=0;j<5;j++)bar('wood',0x452529,[-.64,.35+.06*j,-5.17+j*.07],[.64,.61-.06*j,-4.87-j*.07],.171);
    for(let j=-4;j<=4;j++)
      bar('metal',iron,[j*.187,.24,-4.75],[j*.187,.67,-4.64],.038);
    block('metal',iron,0,.49,-4.7,1.69,.054,.053);
    const flames=[];
    for(let j=-1;j<=1;j++){
      const layer=new T.Group(),b=batch(layer,mats);group.add(layer);flames.push(layer);
      layer.position.set(.43*j,.4,-5.08);
      for(let i=0;i<14;i++){
        const x=(random()-.5)*.413,h=.15+.34*random();
        const z=.27*random();
        b.orb('glass',i%2?0xff7025:0xff4519,x,h*.85,z,.085,h,.077,[0,0,.2*sin(i)]);
        b.orb('glass',i%2?0xffd449:0xff9626,x,h*.37,z+.046,.076,h*.61,.055);
      }
      b.finish();
    }
    updates.push((t,world,has)=>{
      bowl.folded(has('folded'));
      shutter.position.set(has('sheet')?-.217:0,0,-.063);
      key.intensity=16+sin(11*t)+1.44*cos(13*t-.52);
      flames.forEach((f,i)=>{
        f.scale.y=.93+.135*cos(t*(8+i*2)+i)+.11*sin(16*t+i);
        f.rotation.z=.084*sin(5*t+.55*i);
      });
    });
    // Two made beds, pillows and a saddle chest with folded linen.
    for(const [z,quilt] of [[-.82,fir],[1.97,wine]]){
      const x=4.1;
      solid(x,z,2.96,1.84,1.41);
      for(const dx of [-1,1])for(const dz of [-1,1]){
        const px=x+dx*1.42,pz=z+dz*.851,h=dx>0?1.49:1.04;
        pot('wood',brown,px,h/2,pz,.078,h);
        orb('metal',brass,px,h,pz,.118,.118,.118);
        for(const y of [.19,.68,h-.12])pot('wood',oak,px,y,pz,.096,.065);
      }
      for(const s of [-1,1]){
        block('wood',oak,x,.38,z+s*.847,2.76,.255,.096);
        block('wood',brown,x+1.42*s,s>0?.91:.562,z,.081,s>0?.89:.44,1.66);
      }
      block('mat',ivory,x,.539,z,2.8,.29,1.65);
      block('mat',quilt,x-.351,.656,z,2.055,.145,1.76);
      for(const s of [-1,1]){
        orb('mat',0xffede0,x+1,.765,z+.364*s,.359,.18,.391,[0,0,.264]);
        block('mat',quilt,x-.35,.533,z+s*.883,2.06,.396,.065);
        block('mat',ivory,x-.35,.39,z+s*.924,2.07,.031,.021);
      }
      for(const dx of [-1.15,-1.06,.425,.514])
        block('mat',gold,x+dx,.733,z,.041,.016,1.8);
      for(let i=-4;i<=4;i++)block('mat',ivory,x-.9,.734,z+i*.18,.086,.016,.086,[0,PI/4,0]);
    }
    const x=4.074,z=3.614;
    solid(x,z,1.78,.83,.94);
    block('wood',oak,x,.36,z,1.76,.72,.816);
    for(const s of [-1,1]){
      block('wood',brown,x+.64*s,.366,z,.126,.77,.869);
      block('metal',brass,x+.64*s,.349,z+.448,.139,.114,.03);
    }
    for(let i=0;i<3;i++){
      block('mat',0xffedc7,x,.797+.08*i,z,.837,.087,.68);
      block('mat',fir,x-.3,.842+.08*i,z,.044,.004,.68);
    }
    // Supper laid out for both shifts.
    table(-3.43,-.05,2.01,4.53);
    block('mat',wine,-3.43,.994,-.05,.624,.012,4.558);
    for(const d of [-1,1]){
      block('mat',wine,-3.43,.761,-.05+2.29*d,.624,.475,.025);
      block('metal',gold,-3.43,.572,-.05+2.31*d,.625,.046,.021);
      for(const k of [-1,0,1]){
        const z=k*1.37-.05,u=-3.43+1.45*d;
        solid(u,z,.649,.649,1.255);
        block('wood',oak,u,.491,z,.65,.1,.65);
        block('mat',fir,u,.579,z,.603,.093,.603);
        for(const s of [-1,1])for(const j of [-1,1]){
          const h=j===1?1.29:.5;
          block('wood',brown,u+j*.27*d,h/2,z+s*.264,.062,h,.062);
        }
        for(const y of [1.05,1.222])block('wood',oak,u+.27*d,y,z,.072,.133,.52);
        const plate=-3.43+.625*d;
        pot('mat',ivory,plate,1.012,z,.269,.044);
        pot('metal',gold,plate,1.026,z,.255,.019);
        pot('mat',ivory,plate,1.039,z,.232,.014);
        orb('mat',0xd28a49,plate,1.12,z,.14,.088,.184);
        for(const j of [-1,0,1])block('mat',ivory,plate,1.204-j*j*.014,z+.063*j,.137,.014,.021,[0,.31,0]);
        pot('mat',0xb37144,plate,1.125,z+.39,.103,.265);
        pot('metal',gold,plate,1.242,z+.39,.106,.026);
        pot('mat',0x592b23,plate,1.255,z+.39,.087,.009);
        ring('metal',brass,plate+.121*d,1.119,z+.39,.066);
      }
    }
    planter(-3.43,1.006,-.05,.2,8);
    for(const s of [-1,1]){
      bottle(-3.43,1.004,s*1.47,.134,.528,fir);
      pot('metal',brass,-3.43,1.196,s*.93,.06,.38);
      pot('mat',ivory,-3.43,1.514,s*.93,.061,.31);
      orb('glass',0xffdd9c,-3.43,1.717,s*.93,.04,.089,.04);
    }
  }
  finish();
  return {colliders,bowl,bounds:inn?innBounds:undefined,update(t,dt,p,world={},has=()=>false){
    for(const fn of updates)fn(t,world,has);
  }};
}
