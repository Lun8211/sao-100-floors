// MIT · ai_assisted: true · human_reviewed: true
// 月桂城雨後。靜止的落葉、花瓣、細砂及背風處的石縫草，不加入碰撞或互動清單。
import * as T from 'three';

const {PI,cos,sin,abs,round,min,max,hypot,floor}=Math,tau=2*PI;
const lcg=s=>()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
// Signed distance to the closest of `count` evenly spaced centres starting at `first`.
const nearest=(v,first,pitch,count)=>v-first+pitch*min(count-1,max(0,round((first-v)/pitch)));

// Top of whatever outside.js lays along each gutter, from the road outwards: inlay tiles,
// an open joint, 33 shoulder stones, the flat iron channel and six bars on every third row.
export function gutterHeight(x,z){
  const d=abs(x);
  if(d>=3.3465&&d<3.95){
    if(d<3.4335)return abs(nearest(z,13.65,.52,66))<=.2515?.021:0;
    if(d<3.465)return 0;
    const row=min(32,max(0,round((13.4-z)/1.04))),u=z-13.4+1.04*row;
    if(d<3.815){
      if(abs(u)<=.505)return .022;
      if(d<3.81)return 0;
    }
    if(row%3===1&&abs(nearest(u,-.25,-.1,6))<=.0225)return .021;
    return d>=3.82&&d<3.94&&abs(u)<=.52?.012:0;
  }
  return d>=3.98&&d<=8.36&&z>=-20.5&&z<=18.5?.004:0;
}

// The street's own gusts travel north-west (flowers.js windAt), so upwind is south-east.
const upwind=Math.atan2(.6,.68);
// Stone beds, stalls, the flower cart and the two round planters: [x, z, half width, half depth].
const beds=[[-5.21,8.94,.41,1.1],[4.82,1.77,.41,1.1],[-4.82,-4.78,.41,1.1],[4.88,-12.84,.41,1.1],
  [-5.99,-.67,.66,1.44],[6.1,-3.03,.66,1.44],[-5.99,-15,.66,1.44],[-5.08,6.22,.62,1.01],
  [6.24,10.41,.36,.36],[-4.88,-10.37,.36,.36]];
// Inn lanterns, the window hand-over and where the five townsfolk stand: [x, z, radius].
const kept=[[7.73,5.774,1.2],[7.73,8.226,1.2],[4.7,4,1.3],
  [-2,5.42,.8],[3,-5,.8],[-3,-15,.8],[2,-18,.8],[3.45,-16.8,.8]];
// New deposits stay off the road with its guide tiles and roundels, the tiles' east turn,
// the green door's approach, the inn runner and every spot listed above.
export function clearOfPaths(x,z){
  if(abs(x)<3.36||(x>0&&abs(z+7)<.62)||(x<0&&abs(z-4)<1.4)||(x>0&&abs(z-7)<1.6))return false;
  return kept.every(([u,v,r])=>hypot(x-u,z-v)>r);
}

// Moss keeps to damp shade at the foot of a wall, 1 there and 0 from 1.5 m out, or within
// 0.7 m of a bed. The crowned north walk drains first, so pads shrink from z=-1 to z=-6.
export function mossGain(x,z){
  let s=z>17.5?1:1-((x<0&&abs(z-4)<3.6?7.3:x>0&&abs(z-7)<3.6?9:7.75)-abs(x))/1.5;
  for(const [u,v,w,d] of beds)s=max(s,1-hypot(max(0,abs(x-u)-w),max(0,abs(z-v)-d))/.7);
  return (.72+.43*min(1,max(0,s)))*(1-.45*min(1,max(0,(-1-z)/5)));
}

// `omit` leaves out named new areas. Every area draws from its own generator, so the
// others come out identical with or without it.
export function traceGeometry(omit=[]){
  // Art-directed pockets with their own stable seed, independent of the town's RNG.
  let rand=lcg(541307);
  const pick=list=>list[floor(rand()*list.length)];
  const positions=[],colors=[],tint=new T.Color();
  const marks=[],blades=[],sands=[];
  let here='drift';
  const mark=name=>marks.push([name,positions.length/3]);
  function area(name,seed,build){
    if(omit.includes(name))return;
    const legacy=rand;
    rand=lcg(seed);here=name;mark(name);build();rand=legacy;here='drift';
  }
  function tri(c,a,b,d,base=1,mid=1,tip=1){
    positions.push(...a,...b,...d);
    tint.setHex(c);
    for(const k of [base,mid,tip])colors.push(tint.r*k,tint.g*k,tint.b*k);
  }
  function axis(x,z,a){
    const dx=cos(a),dz=sin(a),y=gutterHeight(x,z);
    return (l,w,h)=>[x+l*dx-w*dz,y+h,z+l*dz+w*dx];
  }
  const moss=[0x405335,0x546337,0x61753d,0x556344];
  const grit=[0x75685c,0x6a6666,0x998574,0x8d8073,0x51494b];
  const herbs=[0x6e8944,0x698035,0xa9ad47,0x426949,0x678f5b];
  const autumn=[0xc57328,0xe3a938,0xc55032,0xe7bd53,0xa95028,0xc6a55b];
  const fresh=[0xe37978,0xe3aa9a,0xdda32d,0xeae0be,0xc54861];
  const sand=[0xc4a67d,0xd5b894,0xa58c6b];
  // mossGain scales the moss of one pocket. Sizes only: the draws are unchanged.
  let gain=1;
  // Stone chips have a raised, off-centre cap. Moss spreads into low, uneven pads.
  function mound(x,z,w,d,h,plant){
    const at=axis(x,z,rand()*tau),n=plant?7:5;
    const c=pick(plant?moss:grit),cap=at(.08*w,-.07*d,h);
    const ring=[],feet=[];
    for(let j=0;j<n;j++){
      const angle=tau*j/n,r=.78+.36*rand(),u=w*cos(angle)*r,v=d*sin(angle)*r;
      feet.push(at(u,v,-.002));
      ring.push(at(u*.74,v*.74,h*(.39+.42*rand())));
    }
    for(let j=0;j<n;j++){
      const k=(j+1)%n;
      tri(c,ring[j],cap,ring[k],.68,1.16,.74);
      tri(c,feet[j],ring[j],ring[k],.39,.72,.62);
      tri(c,feet[j],ring[k],feet[k],.39,.65,.46);
    }
  }
  // Blades arch away from each tuft, narrowing above a shared shaded crown.
  function tuft(x,z,h){
    const start=tau*rand(),n=h>.12?8:5;
    h*=gain;
    for(let i=0;i<n;i++){
      const a=start+2.4*i,at=axis(x,z,a);
      const t=h*(.61+.58*rand()),bend=t*(.25+rand()*.69),w=.009+t*.048;
      const left=at(.013,-w*.53,0),right=at(.013,w*.53,0);
      const l=at(.31*bend,-w,.63*t),r=at(.31*bend,w,.63*t);
      const end=at(bend,.018*(rand()-.5),t*(1.11-.29*bend/t));
      const c=pick(herbs);
      tri(c,left,right,r,.21,.26,.74);
      tri(c,left,r,l,.21,.74,.93);
      tri(c,l,r,end,.92,.76,1.37);
    }
  }
  // Root, vein, tip and both edges must share one level, with nothing taller under the
  // blade between them. It may still bridge a joint narrower than itself.
  function level(x,z,a,len,w,edge){
    const dx=cos(a),dz=sin(a),at=(l,v)=>gutterHeight(x+l*dx-v*dz,z+l*dz+v*dx);
    const h=[at(-len*.47,0),at(0,0),at(len*.53,.05*len),at(edge,w),at(edge,-w)];
    const top=max(...h)+.0015;
    if(top-min(...h)>.003||at(-len*.235,0)>top||at(len*.265,.025*len)>top)return false;
    // halfway along the four outer edges too: a grate bar ends a centimetre past its channel
    return [-1,1].every(s=>at((edge-len*.47)/2,s*w/2)<=top&&at((edge+len*.53)/2,s*w/2+.025*len)<=top);
  }
  // A leaf across a kerb turns to lie along it and slides to the nearest place it rests flat.
  function settle(x,z,a,len,w,edge){
    if(level(x,z,a,len,w,edge))return [x,z,a];
    a=(sin(a)<0?-1:1)*PI/2+.22*sin(37*x+53*z);
    for(let r=0;r<=14;r++)for(let k=0;k<(r?8:1);k++){
      const u=x+.01*r*cos(k*PI/4),v=z+.01*r*sin(k*PI/4);
      if(level(u,v,a,len,w,edge))return [u,v,a];
    }
    return null;
  }
  // A raised vein folds each laurel leaf. A washed petal instead cups around its centre.
  // `lead` may carry the piece elsewhere after its colour and curl are drawn.
  function fallen(x,z,a,len,petal,lead){
    const c=pick(petal?fresh:autumn),curl=rand()*.016;
    let tag=here;
    if(lead){
      const led=lead(a,len);
      if(!led)return;
      [x,z,a,len,tag]=led;
    }
    const w=len*(petal?.39:.204),edge=len*(petal?.157:-.028);
    const spot=settle(x,z,a,len,w,edge);
    if(!spot)return;
    const dx=cos(spot[2]),dz=sin(spot[2]);
    // Every corner takes the height of the surface directly beneath it. Eight steps of
    // 0.15 mm, chosen by position, keep overlapping pieces in a heap from sharing a plane.
    const lift=floor(1e3*abs(spot[0]+7*spot[1]))%8*.00015;
    const at=(l,v,h)=>{
      const px=spot[0]+l*dx-v*dz,pz=spot[1]+l*dz+v*dx;
      return [px,gutterHeight(px,pz)+h+lift,pz];
    };
    blades.push([positions.length/3,petal,tag]);
    const root=at(-len*.47,0,.003),spine=at(0,0,petal?.004:.012);
    const tip=at(len*.53,.05*len,.007+curl);
    for(const s of [-1,1]){
      const rim=at(edge,w*s,petal?.012+curl*.27:.005);
      tri(c,root,rim,spine,.53,.91,1.08);
      tri(c,spine,rim,tip,1.08,.91,1.19);
    }
  }
  // Wind-combed sand. A blunt head lies against whatever stopped it, the tail feathers upwind.
  function streak(x,z,a,len,w){
    // Let sand run farther across the open paving than beside the tree beds and pots.
    if(x<4.5&&z>8.6)len*=1.34;
    const far=[x+len*cos(a),z+len*sin(a)],mid=[x+.5*len*cos(a),z+.5*len*sin(a)];
    const c=pick(sand),lean=.2+.2*rand(),skew=w*(.7+.6*rand());
    const blocked=([u,v])=>beds.some(([p,q,hw,hd])=>abs(u-p)<hw+.02&&abs(v-q)<hd+.02);
    if(!clearOfPaths(x,z)||!clearOfPaths(...far)||gutterHeight(x,z)!==.004||gutterHeight(...far)!==.004||
       blocked(mid)||blocked(far))return;
    const at=axis(x,z,a);
    sands.push(positions.length/3);
    // Each bank has a few distinct grains and a flat deposit. Use a local random
    // stream for the broken edges so the old leaves and the next bank stay put.
    const fleck=lcg(floor(1e5*x+1e6*z));
    for(let i=0;i<8;i++){
      const u=i===0?0:i===1?1:fleck()**1.55;
      const l=len*u,v=i<2?0:(fleck()+fleck()-1)*skew*(2.1+lean-u);
      const h=.0019+.0008*fleck(),r=(.003+.008*fleck())*(1.1-.47*u);
      const tone=.75+.68*fleck();
      tri(c,at(l,v,h),at(l+r*.43,v+r*.92,h),at(l+r*1.32,v+r*.17,h),tone,tone*.73,tone*1.11);
    }
    const h=.00065+.0009*fleck(),width=.052+skew;
    const section=(l,v,r)=>[-1,0,1].map(i=>at(l,v+i*r,h));
    const left=section(-.025,0,width*.72),midBand=section(len*lean,skew*(fleck()-.5),width);
    const right=section(len,.013,width*.62);
    for(const [A,B,lo,hi] of [[left,midBand,.61,1.12],[midBand,right,1.12,.55]]){
      for(let i=0;i<2;i++){
        tri(c,A[i],A[i+1],B[i],lo,lo,hi);
        tri(c,B[i],A[i+1],B[i+1],hi,lo,hi);
      }
    }
  }
  function pocket(x,z,r,h,across=false){
    gain=mossGain(x,z);
    // Roots sit in joints beside the planter walls and at the foot of the gate.
    for(let j=-1;j<=1;j++){
      const u=r*.66*j,v=(rand()-.5)*r*.36;
      const px=x+(across?u:v),pz=z+(across?v:u);
      mound(px,pz,gain*r*(.21+.24*rand()),gain*r*.31,gain*(.014+.018*rand()),true);
      tuft(px,pz,h*(.57+.57*rand()));
      if(j)tuft(px+.07*cos(u*23),pz+.063*sin(u*21),h*.48);
    }
    for(let i=0;i<4;i++){
      const w=.019+rand()*.043,a=rand()*tau;
      mound(x+cos(a)*r*.78,z+sin(a)*r,w,w*(.48+rand()*.32),w*.62,false);
    }
    gain=1;
  }
  mark('pockets');
  // Florist, stall and two stone tree beds. Leave the path to the green doors clear.
  for(const [x,z,r,h] of [
    [-6.84,.66,.41,.23],[-6.98,1.52,.28,.16],[-6.18,2.64,.17,.1],
    [-6.08,5.63,.16,.145],[-6.64,7.23,.49,.23],[-5.43,.59,.31,.16],
    [-5.28,-1.62,.32,.19],[-4.96,7.78,.19,.17],[-4.78,9.73,.42,.21],
    [-4.28,-4.18,.22,.17],[-4.69,-5.98,.26,.16],[-7.49,10.15,.48,.25],
    [-7.54,13.91,.48,.29],[4.31,2.54,.31,.22],[4.35,.95,.18,.11],
    [4.55,-.81,.16,.12],[6.54,4.3,.32,.16],[7.11,9.48,.33,.22],
    [5.38,-2.16,.27,.18],[6.01,10.57,.22,.23],[7.42,12.61,.43,.23],
    [-7.25,15.44,.3,.17],[-7.21,16.91,.43,.24]
  ])pocket(x,z,r,h);
  for(const side of [-1,1]){
    for(const [x,z,r,h] of [[3.88,19.21,.42,.29],[5.51,18.02,.49,.23],
      [6.38,18.01,.34,.33],[7.69,18.09,.49,.27],[8.4,17.89,.29,.22]]){
      pocket(x*side,z,r,h,true);
    }
    // Thin shoots along the outside edge of the brass rain channels.
    for(const row of [0,2,5,8,11,14,16]){
      const z=13.4-row*1.04+.5;
      if((side<0&&abs(z-4)<1.4)||(side>0&&abs(z-7)<1.6))continue;
      tuft(3.99*side,z,.059+rand()*.08);
      tuft(4.026*side,z+.095,.044+rand()*.04);
      mound(4.085*side,z-.072,.039,.027,.021,false);
    }
  }
  // Drifts curve into the gutter. Pink and ivory petals collect beside the flower cart.
  function drift(x,z,dx,dz,count,spread,petals=false,lead){
    for(let i=0;i<count;i++){
      const t=rand(),s=spread*(rand()+rand()-1);
      const u=x+t*dx+s+.13*sin(t*6),v=z+t*dz+spread*(rand()-.5);
      if(abs(u)<3.36)continue;
      const a=rand()*tau,len=(.078+.091*rand())*(petals?.65:1);
      fallen(u,v,a,len,petals,lead&&((a,len)=>lead(t,a,len)));
    }
  }
  // Rain carries the cart's petals to the nearest drain, the grate on the west channel at
  // z=6.12. The same pieces now lie in four stretches with bare stone between: a skirt by
  // the wheel, three dashes of a drag trail, a heap at each mouth of the grate and a few
  // torn scraps on its bars or down a slot.
  const flow=lcg(60711),sway=k=>k*(flow()-.5);
  function fromCart(t,a,len){
    const f=flow();
    let spot;
    if(t<.3)spot=[-4.31+sway(.22),5.62+1.23*f,a,len,'skirt'];
    else if(t<.55){
      // From the cart's south-east corner round to the kerb just south of the grate.
      const q=[0,.38,.78][floor(f*3)]+.2*flow(),p=1-q;
      const x=-4.44*p*p-4.12*2*p*q-3.995*q*q,z=7.42*p*p+7.25*2*p*q+6.55*q*q;
      const heading=Math.atan2(-.17*p-.7*q,.32*p+.125*q);
      spot=[x+sway(.05),z+sway(.05),heading+sway(.5),len*.9,'trail'];
    }else if(t<.88){
      const inside=flow()<.6,zc=f<.72?6.59:5.65;
      spot=[inside?-3.88+sway(.03):-4.03-.07*flow(),zc+sway(.3),PI/2+sway(.6),len*(inside?.8:1),'mouth'];
    }else{
      const bar=floor(f*6),slot=bar<5&&flow()<.25;
      spot=[-3.88+sway(.05),5.87+.1*bar+(slot?.05:0),sway(.2),.028+.012*flow(),'scrap'];
    }
    return clearOfPaths(spot[0],spot[1])?spot:null;
  }
  mark('drifts');
  drift(-4.92,5.36,.98,1.53,67,.63,true,fromCart);
  drift(-5.91,1.63,1.35,1.18,28,.39,true);
  drift(-5.52,7.91,1.92,3.07,54,.54);
  drift(4.66,.24,-1.13,3.25,57,.65);
  drift(-4.63,-5.63,.91,4.56,46,.49);
  drift(7.04,17.81,-3.61,-1.11,32,.67);
  // More petals ride the west channel towards the same grate and strand in small heaps,
  // half in the iron channel and half on its outer bank.
  area('petals',60422,()=>{
    for(const [zc,half,count] of [[7.32,.11,16],[7.85,.1,11],[8.36,.09,8],[5.6,.09,8]]){
      for(let i=0;i<count;i++){
        const inside=rand()<.55,len=(.05+.05*rand())*(inside?.85:1);
        const x=inside?-3.88+.03*(rand()-.5):-4.04-.09*rand(),z=zc+half*(rand()+rand()-1);
        const a=PI/2+.9*(rand()-.5)+(rand()<.5?PI:0);
        if(clearOfPaths(x,z))fallen(x,z,a,len,true);
      }
    }
  });
  // The inn side keeps a second pattern. Soaked laurel leaves bank lengthwise against the
  // outer foot of the east shoulder and fine sand is combed out to windward of them.
  area('inn',70254,()=>{
    for(const [zc,half,count] of [[9.22,.42,30],[10.3,.3,16],[11.42,.52,34],[12.6,.34,18],[.12,.3,12]]){
      for(let i=0;i<count;i++){
        const len=.11+.075*rand(),place=rand(),z=zc+half*(rand()+rand()-1);
        // One in six is stranded on the stone or in the channel.
        const x=place<.1?3.64+.1*(rand()-.5):place<.17?3.88:3.985+len*.204+.16*rand()*rand();
        const a=(rand()<.5?-1:1)*PI/2+.5*(rand()-.5);
        if(clearOfPaths(x,z))fallen(x,z,a,len,false);
      }
      for(let i=3+floor(count/5);i>0;i--){
        streak(4.2+.22*rand(),zc+1.3*half*(2*rand()-1),upwind+.32*(rand()-.5),.22+.28*rand(),.025+.03*rand());
      }
    }
    // The same sand against the windward faces of the tree bed, the stall and the planter.
    for(let i=0;i<5;i++)streak(5.26+.05*rand(),.85+.42*i+.2*rand(),upwind+.3*(rand()-.5),.22+.25*rand(),.025+.028*rand());
    for(let i=0;i<4;i++)streak(5.55+.3*i+.12*rand(),-1.56+.05*rand(),upwind+.3*(rand()-.5),.2+.24*rand(),.025+.028*rand());
    for(let i=0;i<4;i++){
      const b=.05+.42*i+.2*rand();
      streak(6.24+.41*cos(b),10.41+.41*sin(b),b+.2*(rand()-.5),.16+.16*rand(),.018+.02*rand());
    }
  });
  return {positions,colors,marks,blades,sands};
}

export function rainTraces(group){
  // Plants, leaves, petals and sand share one vertex-coloured mesh and one draw.
  const {positions,colors,sands}=traceGeometry();
  // A single byte per vertex marks the density of the deposited sand. All other
  // triangles have density zero and use the normal street material unchanged.
  const density=new Uint8Array(positions.length/3);
  for(const start of sands){
    let k=start+24;
    for(const [a,b] of [[88,255],[255,44]])for(const edge of [false,true]){
      density.set(edge?[a,1,b,b,1,1]:[1,a,1,1,a,b],k);k+=6;
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('sandDensity',new T.Uint8BufferAttribute(density,1,true));
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const material=new T.MeshStandardMaterial({
    side:T.DoubleSide,vertexColors:true,roughness:.58,metalness:0
  });
  // Stable world-space grains expose the paving between flecks. No transparency
  // pass, billboard, extra texture or material, and no separate draw per bank.
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float sandDensity; varying vec3 vSand;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n vSand=vec3(position.xz,sandDensity);');
    shader.fragmentShader=`
      varying vec3 vSand;
      float sandHash(vec2 p){
        vec3 v=fract(p.xyx*vec3(.103,.113,.137));
        v+=dot(v,v.yzx+19.19);
        return fract((v.x+v.y)*v.z);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(vSand.z>0.){
        float clump=sandHash(floor(vSand.xy*52.));
        float grain=sandHash(floor(vSand.xy*245.));
        float amount=clamp(vSand.z*(1.04+.87*clump),0.,.95);
        if(grain>amount)discard;
        diffuseColor.rgb*=.63+.50*grain+.37*clump;
      }
    `);
  };
  const mesh=new T.Mesh(geometry,material);
  mesh.name='月桂城・雨後花痕';
  mesh.receiveShadow=true;
  mesh.visible=false;
  group.add(mesh);
  return {
    setVisible(visible){mesh.visible=!!visible},
    dispose(){mesh.removeFromParent();geometry.dispose();material.dispose()}
  };
}
