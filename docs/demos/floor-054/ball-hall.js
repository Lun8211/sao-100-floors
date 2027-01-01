// MIT · ai_assisted: true · human_reviewed: true
import {floatingLight} from './ball-light.js';
import * as T from 'three';
import {mergeGeometries} from '../floor-041/vendor/utils/BufferGeometryUtils.js';

const {sin,cos,PI}=Math, TAU=2*PI, V=(...xyz)=>new T.Vector3(...xyz);
const gold=0xd69945, gilt=0xffde85, brass=0x8c512b, jade=0x15405b, navy=0x14203e, stone=0x594665;
const linen=0xfff1dc, leaf=0x63884b, blooms=[0xffc09f,0xff5a77,0xfaf1c7,0xeda9bd];
function texture(size,paint) {
  const c=document.createElement('canvas');
  c.width=c.height=size;
  paint(c.getContext('2d'),size);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

// Marble inlay. Draw the constellations in the local plane in metres.
function mosaic(random) {
  return texture(2048,(g,s)=>{
    g.translate(s/2,s/2); g.scale(s/20,s/20);
    const wash=g.createLinearGradient(0,-10,0,10);
    ['#29213f','#6d4662','#463657','#2b2749','#121939'].forEach((c,i)=>wash.addColorStop(i/4,c));
    g.fillStyle=wash;g.fillRect(-10,-10,20,20);
    for(let y=-10;y<10;y++) for(let x=-10;x<10;x++){
      g.fillStyle='rgba(240,204,154,'+(random()*.07)+')';
      g.fillRect(x,y,.993,.993);
      g.strokeStyle='#191733';g.lineWidth=.008;g.strokeRect(x,y,1,1);
    }
    function ring(r,w,color,fill) {
      g.beginPath();g.arc(0,0,r,0,TAU);
      if(fill){g.fillStyle=fill;g.fill()}
      g.strokeStyle=color;g.lineWidth=w;g.stroke();
    }
    function star(n,r,inner,fill,stroke) {
      g.beginPath();
      for(let i=0;i<n*2;i++){
        const a=i*PI/n,h=i%2?inner:r;
        g.lineTo(h*sin(a),-h*cos(a));
      }
      g.closePath();g.fillStyle=fill;g.fill();g.strokeStyle=stroke;g.lineWidth=.012;g.stroke();
    }
    const light='#ffd790',mid='#d99757';
    ring(4.97,.025,mid);ring(4.86,.05,mid,'#131f40aa');ring(4.39,.013,light);
    ring(4.34,.048,mid,'#424569a8');ring(3.81,.025,mid,'#172449da');
    for(let i=0;i<96;i++){
      g.rotate(TAU/96);g.save();g.translate(0,4.62);
      star(4,i%4?.055:.165,.026,mid,light);g.restore();
      if(i%4===3){
        g.save();g.translate(0,-1.97);g.scale(.37,1);ring(1.79,.02,mid);g.restore();
        g.save();g.translate(0,-4.08);g.rotate(PI/4);star(4,.21,.11,'#624466',light);g.restore();
      }
    }
    ring(2.56,.018,light);ring(2.45,.04,mid);
    star(16,3.76,1.64,'#663f59',light);star(8,3.7,.92,'#d4995c',light);
    star(8,3.25,.88,'#413655',light);ring(.95,.026,mid,'#211d42');ring(.87,.01,light);
    g.beginPath();
    for(const [x,y] of [[-.5,.26],[-.62,-.37],[-.27,-.09],[0,-.55],[.27,-.09],[.62,-.37],[.5,.26]])
      g.lineTo(x,y);
    g.closePath();g.fillStyle=light;g.fill();g.fillRect(-.49,.31,.98,.064);
    const sun=g.createRadialGradient(0,-3,0,0,-3,8);
    sun.addColorStop(0,'#ff926352');sun.addColorStop(1,'#fc9a5600');
    g.fillStyle=sun;g.fillRect(-10,-10,20,20);
    for(let i=0;i<8000;i++){
      g.fillStyle='rgba(251,207,159,'+random()*.11+')';
      g.fillRect(20*random()-10,20*random()-10,random()*.093,.01);
    }
  });
}

export function createHall(scene,plan) {
  let seed=54;
  const random=()=> (seed=seed*16807%2147483647)/2147483647;
  const root=new T.Group(), batches=[[],[],[]], obstacles=[...plan.supports],lights=[];
  scene.add(root);
  const cloth=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:12,specular:0x242031});
  const metal=new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,shininess:64,specular:0xffb974});
  const lit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  function part(geo,c,x=0,y=0,z=0,batch=0) {
    if(geo.index) geo=geo.toNonIndexed();
    geo.deleteAttribute('uv');
    if(!geo.attributes.normal) geo.computeVertexNormals();
    const color=new T.Color(c), n=geo.attributes.position.count;
    const rgb=new Float32Array(n*3);
    for(let i=0;i<n;i++)color.toArray(rgb,i*3);
    geo.setAttribute('color',new T.BufferAttribute(rgb,3));
    geo.translate(x,y,z);batches[batch].push(geo);
  }
  const cylinder=(x,y,z,r,h,color,top=r,b=0,n=16)=>part(new T.CylinderGeometry(top,r,h,n),color,x,y,z,b);
  const box=(x,y,z,w,h,d,c,b)=>part(new T.BoxGeometry(w,h,d),c,x,y,z,b);
  const orb=(x,y,z,w,h,d,c,b=0)=>part(new T.SphereGeometry(1,10,6).scale(w,h,d),c,x,y,z,b);
  const hoop=(x,y,z,r,t,c,b=1)=>part(new T.TorusGeometry(r,t,6,42).rotateX(PI/2),c,x,y,z,b);
  function strand(points,r,c,b=1,steps=16){
    part(new T.TubeGeometry(new T.CatmullRomCurve3(points),steps,r,5,false),c,0,0,0,b);
  }
  function candle(x,y,z,h=.23,r=.037){
    cylinder(x,y+.015,z,r*1.7,.03,brass,r*1.2,1,10);
    cylinder(x,y+h/2,z,r,h,0xffdfb5,r,0,10);
    orb(x,y+h+.052,z,.022,.067,.022,0xffedb2,2);
    lights.push(x,y+h+.045,z);
  }
  function pendant(x,y,z,l) {
    cylinder(x,y+l/2,z,.01,l,gold,.01,1,6);
    part(new T.OctahedronGeometry(.096).scale(.78,1.95,.78),gilt,x,y,z,2);
    orb(x,y+.16,z,.042,.042,.042,gold,1);
  }
  // A laurel crown as the city wears it: a green band with eight blossoms.
  function crown(x,y,z,tilt=0,yaw=0){
    const lay=g=>g.rotateX(tilt).rotateY(yaw);
    part(lay(new T.TorusGeometry(.085,.011,5,24).rotateX(PI/2)),leaf,x,y,z);
    for(let i=0;i<8;i++){
      const a=TAU*i/8;
      part(lay(new T.SphereGeometry(.021,6,4).translate(.085*cos(a),.012,.085*sin(a))),blooms[i%4],x,y,z);
    }
  }
  // The cloth turns over the rim and hangs longest between the gilt lozenges
  // of the drum, shortest over each of them. A cord and drops finish the hem.
  function drape(x,z,top,r){
    const n=176,rows=5,positions=[],index=[],hem=[];
    for(let i=0;i<=n;i++){
      const a=TAU*i/n,fold=.5-.5*cos(22*a),drop=.13+.085*fold;
      for(let j=0;j<=rows;j++){
        const v=Math.max(0,j-1)/(rows-1);
        const out=j?r+.006+(.012+.022*fold)*sin(PI*.9*v):r-.03;
        positions.push(x+out*cos(a),j?top-.006-drop*v:top+.0015,z+out*sin(a));
        if(i<n&&j<rows){
          const k=i*(rows+1)+j;
          index.push(k,k+1,k+rows+1,k+1,k+rows+2,k+rows+1);
        }
        if(j===rows)hem.push(V(x+(out+.003)*cos(a),top-.006-drop,z+(out+.003)*sin(a)));
      }
      if(i<n&&i%8===4)part(new T.OctahedronGeometry(.013).scale(1,1.7,1),gilt,hem[i].x,hem[i].y-.024,hem[i].z,1);
    }
    const skirt=new T.BufferGeometry();
    skirt.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    skirt.setIndex(index);skirt.computeVertexNormals();
    part(skirt,0x7c2646);
    strand(hem,.006,gold,1,n);
  }
  const map=mosaic(random);
  const floor=new T.Mesh(new T.PlaneGeometry(20,20).rotateX(-PI/2),
    new T.MeshPhongMaterial({map,shininess:46,specular:0x765268}));
  root.add(floor);
  // Fluted columns, balcony, and lancet windows.
  box(0,11,0,20,.45,20,navy);
  for(const z of [-7.35,-1,5.6,9]){
    for(const x of [-8.45,8.45,...(z===-7.35||z===9?[-5.36,5.36]:[])]){
      obstacles.push({x,z,radius:.54});
      cylinder(x,5,z,.39,10,stone,.32,0,12);
      for(let j=0;j<12;j++) {
        const a=j*TAU/12;
        cylinder(x+.35*sin(a),4,z+.35*cos(a),.058,7.5,j%3?0x997678:gold,.045,1,6);
      }
      for(const [y,r,h,c] of [[.19,.58,.38,navy],[.42,.54,.085,gold],[.61,.45,.3,stone],[.8,.5,.064,gilt],
        [1,.41,.045,gold],[4.96,.4,.08,brass],[5.14,.43,.16,gold],[5.35,.58,.25,jade],[5.51,.64,.1,gilt]])
        cylinder(x,y,z,r,h,c,r,1,12);
      for(const side of [-1,1]) candle(x+side*.36,.46,z+.31,.16);
    }
  }
  function arch(x,z,r,rot=0){
    // Only the lake arch keeps a self-lit gilt line. The side arches take the room's light.
    for(const [offset,t,c,b] of [[.34,.32,navy,0],[.07,.052,gold,1],[-.07,.018,gilt,rot?1:2],[.52,.06,gold,1]]){
      part(new T.TorusGeometry(r+offset,t,8,48,PI).rotateY(rot),c,x,5.35,z,b);
    }
    for(let i=-8;i<=8;i++){
      const a=i*.17;
      pendant(x+(r-.16)*sin(a)*cos(rot),5.35+(r-.16)*cos(a)-.43-(i%2===0?.48:0),
        z-(r-.16)*sin(a)*sin(rot),1.25);
    }
  }
  for(const z of [-7.4,9]) arch(0,z,5.25);
  for(const x of [-8.45,8.45]) for(const z of [-4.2,2.3]) arch(x,z,3.15,PI/2);
  for(const side of [-1,1]){
    const x=side*9.22;
    box(x,5.2,.7,.34,10.6,17,navy);
    for(let j=0;j<8;j++){
      const z=-6.2+j*1.98;
      box(x-side*.21,3.8,z,.06,5.9,1.77,j%2?0x623354:jade);
      for(const h of [.64,1.25,6.8]) box(x-side*.26,h,z,.1,.045,2,gold,1);
      part(new T.OctahedronGeometry(.45).scale(.17,3.3,1),gold,x-side*.29,4,z,1);
      part(new T.OctahedronGeometry(.31).scale(.19,3.3,1),gilt,x-side*.33,4,z,2);
      // Sconce shelf under the candles, which used to hover clear of the ledge.
      // Triples alternate with single tapers so the wall has thick and thin light.
      box(x-side*.4,.67,z,.26,.02,j%2?.2:.62,brass,1);
      for(let i=-1;i<=1;i++) if(!(j%2)||!i) candle(x-side*.43,.68,z+i*.23,.32-.1*Math.abs(i));
    }
  }
  // Pendant chains between side columns follow a catenary-like sag.
  for(const side of [-1,1])for(const z of [-7.35,-1]){
    for(const j of [0,1]){
      const chain=Array.from({length:25},(_,k)=>{
        const u=k/24;
        return V(side*(7.37+.11*j),4.74+j*.3-(1.33-.34*j)*Math.sin(PI*u),z+u*6.42);
      });
      strand(chain,.012,gold,1,28);
      if(!j)for(const i of [3,6,9,12,15,18,21]){
        const q=chain[i];pendant(q.x,q.y-.46,q.z,.48);
      }
    }
  }
  box(0,5,9.46,19,10,.38,navy);
  for(let i=-6;i<=6;i++){
    const x=i*1.28;
    box(x,3.1,9.21,1.22,6,.1,Math.abs(i)<=1?brass:jade);
    box(x-.61,3.1,9.1,.05,6,.1,gold,1);
    part(new T.TorusGeometry(.49,.033,5,24).scale(1,3.8,1),gold,x,3.2,9.13,1);
    pendant(x,3.27,9.04,2.92);
  }
  box(0,.07,-7.36,19,.14,.4,stone);box(0,.82,-7.36,19,.065,.13,gold,1);
  for(let i=-22;i<=22;i++){
    const x=i*.4;
    cylinder(x,.47,-7.36,.029,.7,brass,.023,1,6);
    part(new T.OctahedronGeometry(.11).scale(.75,1.8,.75),gilt,x,.44,-7.36,1);
    // Paired and single candles, none in the middle where people lean out to watch the pod.
    if(i&&(i%4===0||Math.abs(i)%8===5)) candle(x,.85,-7.36,.14);
    // Crown pegs: taken off for the first whale shadow, they frame the low corners of the lake view.
    if(Math.abs(i)===2){
      cylinder(x,1.13,-7.36,.012,.56,brass,.012,1,6);
      orb(x,1.41,-7.36,.07,.03,.07,0x631e3a);
      crown(x,1.425,-7.36,.22,i*.7);
    }
  }
  // Gathered velvet with a separate cord along the scalloped hem.
  for(const side of [-1,1]) {
    for(const back of [false,true]) {
      const at=(u,v)=>V(side*(4.58+(1.08+1.52*Math.pow(Math.abs(v-.33)*2,1.6))*u-1.73*Math.pow(v,3)),
        .04+v*(10+.33*u), (back?8.66:-6.82)+.15*cos(u*TAU*9)+.13*sin(v*TAU));
      const positions=[];
      for(let j=0;j<32;j++)for(let i=0;i<72;i++){
        for(const [a,b] of [[0,0],[0,1],[1,0],[0,1],[1,1],[1,0]]) positions.push(...at((i+a)/72,(j+b)/32).toArray());
      }
      const curtain=new T.BufferGeometry();
      curtain.setAttribute('position',new T.Float32BufferAttribute(positions,3));
      part(curtain,0x891e46);
      for(const u of [.002,.027]) strand(Array.from({length:21},(_,i)=>at(u,i/20)),.029,gold,1,32);
      for(const v of [.24,.27,.018]) strand(Array.from({length:73},(_,i)=>at(i/72,v)),.036,gold,1,72);
      const fringe=at(0,.24);pendant(fringe.x,fringe.y-.58,fringe.z+.024,.6);
    }
    for(const z of [-3.54,3.54]){
      const x=side*4.39,y=4.4;
      cylinder(x,7.7,z,.036,6.3,brass);
      for(const d of [-1,1]){
        part(new T.TorusGeometry(.62,.018,6,48).rotateX(d*.61).rotateY(d*.43),gold,x,y+.45,z,1);
      }
      part(new T.TorusGeometry(.27,.028,6,32,PI*1.43).rotateZ(1.82),gilt,x,y-.41,z,2);
      pendant(x+.048,y-.41,z,.45);
      for(const r of [.51,.77]) hoop(x,y,z,r,.035,gold);
      for(let i=0;i<12;i++){
        const a=i*TAU/12,u=x+.74*cos(a),v=z+.74*sin(a);
        candle(u,y,v,.33);
        pendant(u,y-.27-(i%2)*.21,v,.42+(i%2)*.21);
        if(i%3===0)strand([V(u,y,v),V((u+x)/2,y+.28,(v+z)/2),V(x,y+1.34,z)],.018,gold);
      }
      orb(x,y+.31,z,.092,.17,.092,gilt,2);
    }
  }
  for(const {x,z,top,radius:r} of plan.supports){
    cylinder(x,.45,z,r,.9,0x113751,r*.96,0,48);
    for(const y of [.08,.12,.74,.82,.917]) hoop(x,y,z,r*(1-.039*y),y>.9?.018:.009,gold);
    cylinder(x,top-.024,z,r,.048,0x631e3a,r,0,48);
    for(const radius of [.74,.71,.55])hoop(x,top,z,radius,.003,gilt);
    for(let i=0;i<22;i++) {
      const a=TAU*i/22;
      part(new T.OctahedronGeometry(.067).scale(1,2,1),gold,x+r*.98*cos(a),.675,z+r*.98*sin(a),1);
    }
    const s=Math.sign(x),gone=s>0;
    drape(x,z,top,r);
    // West: a pair has just sat down. East: a pair has left to dance.
    // Short tapers on the outer rim: from the entry their flames stay beside the
    // near couple and below the chins of the far one, through the whole camera sway.
    for(const [o,d,h] of [[.36,-.36,.28],[.47,-.2,.22],[.56,-.04,.16]]){
      candle(x+s*o,top,z+d,gone?h-.11:h);
      if(gone){
        orb(x+s*o,top+.003,z+d,.078,.005,.07,0xffdfb5);
        orb(x+s*(o-.03),top+.05,z+d+.022,.012,.03,.012,0xffdfb5);
      }
    }
    const dish=(u,v)=>{
      cylinder(u,top+.006,v,.07,.012,0xf4ead8,.105,0,20);
      part(new T.TorusGeometry(.103,.004,4,20).rotateX(PI/2),gilt,u,top+.012,v,1);
    };
    const crumbs=(u,y,v,n)=>{
      for(let i=0;i<n;i++)part(new T.OctahedronGeometry(.006),0xfda954,u+.05*cos(i*2.4)*(1+i%3),y+.005,v+.05*sin(i*2.4)*(1+i%2));
    };
    const back=[x+s*.36,z+.36],front=[x-s*.05,z+.58];
    if(gone){
      // A half-eaten crescent, a dropped napkin, and a crown left behind for the dance.
      dish(...front);
      part(new T.TorusGeometry(.047,.022,8,10,2.1).rotateZ(.7).rotateX(-PI/2),0xfda954,front[0]-.01,top+.034,front[1]);
      crumbs(front[0]+.02,top+.012,front[1]+.01,5);
      orb(back[0]+s*.14,top+.019,back[1]-.17,.062,.019,.045,linen);
      orb(back[0]+s*.1,top+.026,back[1]-.2,.035,.026,.04,linen);
      crown(back[0],top+.011,back[1]);
    } else {
      // Two untouched places: folded napkins still standing, name cards facing the seats.
      for(const [u,v,turn] of [[...back,.5],[...front,-.4]]){
        dish(u,v);
        part(new T.CylinderGeometry(0,.05,.1,4).rotateY(turn),linen,u,top+.062,v);
        part(new T.CylinderGeometry(.02,.02,.07,3).rotateX(-PI/2).rotateY(PI/2+turn),linen,u+s*.15,top+.01,v-.01);
      }
    }
    // Crescent honey cakes on a gilt platter.
    cylinder(x-.39*s,top+.013,z-.27,.16,.024,brass,.18,1,32);
    hoop(x-.39*s,top+.031,z-.27,.165,.008,gilt);
    for(let i=0;i<(gone?1:3);i++){
      const a=i*TAU/3;
      part(new T.TorusGeometry(.047,.022,8,16,4.31).rotateZ(a).rotateX(-PI/2),0xfda954,x-.39*s+.078*sin(a),top+.046,z-.27+.078*cos(a),0);
    }
    if(gone)crumbs(x-.39*s-.03,top+.025,z-.3,6);
  }
  for(const item of plan.instances) {
    const [x,y,z]=item.position, h=plan.assets[item.asset].dimensions[1];
    const vase=item.asset.includes('vase');
    const foot=vase?.062:.035;
    orb(x+.009,y+.0007,z+.002,foot*1.4,.0006,foot*1.06,0x410f29);
    if(vase){
      for(let i=0;i<12;i++){
        const a=TAU*i/12,d=i%2?.152:.084;
        const tip=V(x+d*cos(a),y+h+.14+random()*.13-d*.4,z+d*sin(a));
        strand([V(x,y+h-.081,z),V(x+d*.19*cos(a),y+h+.012,z+d*.19*sin(a)),tip],.0032,0x63884b,0,6);
        for(let j=0;j<6;j++){
          const angle=TAU*j/6;
          part(new T.SphereGeometry(1,8,5).scale(.018,.026,.032).rotateX(-.65).rotateY(angle),
            [0xffc09f,0xff5a77,0xfaf1c7,0xeda9bd][i%4],tip.x+.023*sin(angle),tip.y,tip.z+.023*cos(angle));
        }
        orb(tip.x,tip.y+.023,tip.z,.018,.02,.018,gilt,1);
      }
    } else {
      hoop(x,y+h-.001,z,.0287,.0011,gilt);
      hoop(x,y+.003,z,.034,.001,gold);
      const wine=new T.LatheGeometry([[0,.098],[.015,.107],[.031,.123],[.037,.142],[.037,.157],[0,.157]].map(([a,b])=>new T.Vector2(a,b)),32);
      part(wine,0xad0c32,x,y,z,0);
    }
  }
  batches.forEach((list,i)=>{
    const mesh=new T.Mesh(mergeGeometries(list),[cloth,metal,lit][i]);
    mesh.receiveShadow=i!==2;
    root.add(mesh);
  });
  const wind=floatingLight(root,random);
  const glow=texture(64,(g,s)=>{
    const d=g.createRadialGradient(32,32,0,32,32,32);
    d.addColorStop(0,'#fff6d9');d.addColorStop(.14,'#ffb44799');d.addColorStop(.48,'#ff7a2829');d.addColorStop(1,'#ff713100');
    g.fillStyle=d;g.fillRect(0,0,s,s);
  });
  function sparkles(positions,size) {
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    const points=new T.Points(geometry,new T.PointsMaterial({map:glow,size,transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
    root.add(points);
    return points;
  }
  const halos=sparkles(lights,1.13);
  const fireflies=sparkles(Array.from({length:300},()=>[16*random()-8,7*random(),15*random()-7]).flat(),.12);
  const sun=new T.DirectionalLight(0xffce95,2.23);sun.position.set(4.8,13,-16);
  root.add(sun,new T.HemisphereLight(0xffe3c2,0xabb6ff,1.23));
  for(const {x,z} of plan.supports){
    const flame=new T.PointLight(0xffb779,1.57,3.9); flame.position.set(x+.46*Math.sign(x),1.36,z-.2);root.add(flame);
  }
  const fill=new T.PointLight(0xffe7ce,14,9);fill.position.set(-1.7,3.9,1.8);root.add(fill);
  const still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  return {root,obstacles,floor,sun,tables:plan.supports,update(t,beat,phase){
    wind(t,beat,phase);
    fireflies.position.y=.2*sin(t*.49);fireflies.rotation.y=.017*t;
    halos.material.opacity=still?.matches?.79:.79+.056*sin(13*t)+.05*cos(21*t);
  },dispose(){
    root.removeFromParent(); root.traverse(o=>{o.geometry?.dispose();o.material?.dispose();if(o.isInstancedMesh)o.dispose()});map.dispose();glow.dispose();
  }};
}
