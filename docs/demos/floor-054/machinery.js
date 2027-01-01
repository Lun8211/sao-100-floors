// ai_assisted: true · human_reviewed: true
// 王街的三道哨門。北為 -Z，沿用關卡介面的 wet 表示門扉已落定。
import * as T from 'three';
const stone=0xa5999f, azure=0x17334a, jade=0x136254, gold=0xd6a462, ivory=0xf1d6a5;
const cube=new T.BoxGeometry(), gem=new T.OctahedronGeometry(.5);
// Five folded petals share a single geometry and are instanced across all beds.
function primrose(){
  const positions=[],indices=[];
  for(let i=0;i<5;i++){
    const a=i*Math.PI*2/5;
    const at=(r,y,offset)=>positions.push(r*Math.sin(a+offset),y,r*Math.cos(a+offset));
    const n=positions.length/3;
    at(0,0,0);at(.39,.15,-.61);at(.57,.22,-.22);at(.57,.22,.22);at(.39,.15,.61);at(.36,.04,0);
    for(let j=0;j<5;j++)indices.push(n+j,n+(j+1)%5,n+5);
  }
  const flower=new T.BufferGeometry();
  flower.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  flower.setIndex(indices);flower.computeVertexNormals();
  return flower;
}
const bloom=primrose();
const pose=new T.Object3D();
export function batch(parent,fn){
  const parts=new Map();
  function add(color,x,y,z,w,h,d,rz=0,rx=0,geometry=cube,ry=0){
    pose.position.set(x,y,z);pose.rotation.set(rx,ry,rz,'YXZ');pose.scale.set(w,h,d);pose.updateMatrix();
    if(!parts.has(geometry))parts.set(geometry,[]);
    parts.get(geometry).push([pose.matrix.clone(),new T.Color(color)]);
  }
  fn(add);
  for(const [shape,items] of parts){
    const mesh=new T.InstancedMesh(shape,new T.MeshStandardMaterial({roughness:shape===bloom?.81:.54,metalness:shape===bloom?0:.18,side:shape===bloom?T.DoubleSide:T.FrontSide}),items.length);
    items.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)});
    mesh.computeBoundingSphere();mesh.castShadow=mesh.receiveShadow=true;parent.add(mesh);
  }
}

// Three high points, repeated on the waystones and the gate itself.
function crest(b,x,y,z,r){
  b(azure,x,y,z,r*1.35,r*1.35,.36,Math.PI/4);
  b(gold,x,y-.34*r,z,r*1.04,.12*r,.42);
  for(const s of [-1,1]){
    b(gold,x+.42*r*s,y,z,.14*r,.7*r,.42,-s*.43);
    b(gold,x+.21*r*s,y,z,.13*r,.57*r,.42,s*.69);
    b(ivory,x+.58*r*s,y+.35*r,z,.21*r,.21*r,.43,Math.PI/4);
  }
  b(ivory,x,y+.32*r,z,.26*r,.26*r,.44,Math.PI/4);
  b(jade,x,y-.06*r,z,.18*r,.18*r,.45,Math.PI/4);
}

function arch(b,w,flowers=false){
  const r=w/2+.13, height=4.9;
  for(const s of [-1,1]){
    const a=s*r;
    b(stone,a,height/2,0,.51,height,.6);
    b(azure,a,height/2,0,.29,height,.64);
    b(gold,a,height/2,0,.051,height,.69);
    for(const y of [.19,.57,height-.4,height]){
      b(y===.19||y===height?azure:gold,a,y,0,.8,.22,.82);
    }
    b(ivory,a,1.7,0,.43,1.44,.76,0,0,gem);
    if(!flowers){
      const rail=a-s*.23;
      for(const k of [-1,1]){
        b(azure,rail,height/2,k*.3,.19,height,.071);
        for(let j=0;j<16;j++){
          b(j%2?gold:stone,rail,.737+j*.233,k*.355,.09,.148,.053,j%2?.18:-.18);
        }
      }
      // The side chains vanish into the wheel box above the raised leaf.
      b(azure,rail,height-.38,0,.629,.629,.84,Math.PI/4);
      for(let j=0;j<12;j++){
        const f=j*Math.PI/6;
        b(gold,rail+.247*Math.sin(f),height-.38+.247*Math.cos(f),0,.104,.151,.873,-f);
      }
      b(gold,rail,height-.38,0,.204,.204,.95,Math.PI/4);
      b(jade,rail,height-.38,0,.116,.116,.963,Math.PI/4);
    }
    // Gold laurel shoots fan from the capitals.
    for(let j=0;j<5;j++){
      const t=j*.33;
      b(j%2?gold:jade,a-s*t*.39,height+t+.37,0,.53,1.71,.42,s*(t-.18),0,gem);
    }
  }
  const n=24;
  for(let i=0;i<n;i++){
    const step=Math.PI/n, t=step*(i+.5), y=height+r*.55*Math.sin(t);
    const x=r*Math.cos(t), ang=Math.atan2(-.55*Math.cos(t),Math.sin(t));
    const len=Math.hypot(Math.sin(t),.55*Math.cos(t))*r*step;
    b(i%2?stone:ivory,x,y,0,len,.63,.56,ang);
    b(gold,x,y-.24,0,len*1.13,.081,.61,ang);
    b(azure,x,y+.24,0,len*1.13,.14,.61,ang);
    if(flowers){
      b(jade,x,y+.28,0,.72,.31,.83,ang,0,gem);
      for(const sign of [-1,1]){
        b(i%3?ivory:0xff8ba6,x,y+.28,sign*.4,.49,.5,.49,ang,sign*1.35,bloom);
        b(gold,x,y+.28,sign*.47,.16,.16,.16,0,0,gem);
      }
    }
  }
  crest(b,0,height+r*.55,0,.83);
}

// Tower lintels only. Each mark hangs under the keystone on both faces, clear
// of the leaf that slides up behind it and low enough for the follow camera.
// The wheel end is half a crown wheel with one tooth missing. The gate it
// drives carries two leaves rising from one stem.
function lintel(b,w,linked,drop=linked?.7:0){
  const top=4.9+(w/2+.13)*.55-drop;
  for(const face of [-.39,.39]){
    if(linked){
      b(azure,0,top-1.36,face,1.25,1.25,.1,Math.PI/4);
      b(gold,0,top-.6+drop/2,face,.1,.5+drop,.12);
      for(const s of [-1,1]){
        b(ivory,s*.42,top-1.26,face*1.2,.46,1.3,.24,-s*.4,0,gem);
        b(gold,s*.42,top-1.26,face*1.2,.08,.9,.26,-s*.4);
      }
      b(gold,0,top-1.02,face*1.2,.26,.6,.24,0,0,gem);
    }else for(let j=-3;j<=3;j++){
      const a=j*.42,at=(color,r,w,h,d)=>b(color,r*Math.sin(a),top-.85-r*Math.cos(a),face*(1+d),w,h,.1+d,a);
      at(gold,.5,.27,.12,.1);
      // The dark plate keeps the teeth legible in front of the lattice.
      if(j!==1){at(azure,.76,.44,.56,0);at(ivory,.8,.26,.44,.12)}
    }
  }
}

// From the narrow connecting aisle both keystones are overhead. Repeat
// their south reliefs on the two east-facing jambs, below the drive shaft.
function jambMark(b,x,z,w,linked){
  const top=4.9+(w/2+.13)*.55,scale=.47;
  b(azure,x+.285,2.02,z,.08,1.19,.95);
  for(const y of [1.46,2.58])b(gold,x+.34,y,z,.06,.055,.99);
  lintel((color,u,v,face,a,h,d,r,tilt,shape)=>{
    if(face<0)return;
    const tint=color===azure?color:new T.Color(color).multiplyScalar(3);
    b(tint,x+.19+face*scale,2.02+(v-top+1.25)*scale,z-u*scale,
      a*scale,h*scale,d*scale,r,tilt,shape,Math.PI/2);
  },w,linked,0);
}

// An open lattice keeps the next stretch of road visible.
function leaf(parent,w){
  batch(parent,b=>{
    const n=Math.floor(w/.97);
    for(let i=-n;i<=n;i++){
      const x=i*(w-.28)/(2*n);
      b(i%2?gold:ivory,x,1.97,0,.074,3.57,.083);
      b(gold,x,.34,0,.21,.64,.19,0,0,gem);
      b(gold,x,3.86,0,.31,i%2?.71:1.26,.24,0,0,gem);
      for(const s of [-1,1])b(jade,x+s*.11,3.32,0,.16,.64,.12,-s*.55,0,gem);
    }
    for(const y of [.58,2.98]){
      b(azure,0,y,0,w,.29,.16);
      for(const s of [-1,1])b(gold,0,y+.13*s,0,w,.047,.18);
      for(let i=-n;i<=n;i+=2)b(ivory,i*(w-.28)/(2*n),y,0,.179,.179,.21,Math.PI/4);
    }
    for(const s of [-1,1]){
      b(gold,s*.72,1.78,0,.093,2.85,.134,s*.51);
      const end=s*(w*.5-.164);
      for(const y of [.58,2.98]){
        b(azure,end,y,0,.32,.43,.36);
        b(gold,end,y,0,.204,.204,.392,Math.PI/4);
        b(jade,end,y,0,.101,.101,.408,Math.PI/4);
      }
    }
    b(gold,0,1.78,0,1.54,1.54,.31,Math.PI/4);
    crest(b,0,1.78,0,1.08);
  });
}

function flowerbed(b,x,z,w,moving){
  b(azure,x,.65,z,w,1.3,2.2);
  for(const y of [.2,1.14,1.31])b(y===1.31?stone:gold,x,y,z,w,.09,2.35);
  for(let i=0;i<w;i++){
    const a=x-w/2+.5+i;
    b(i%2?stone:0xc6b59a,a,.68,z,.91,.74,2.23);
    b(azure,a,.68,z,.441,.441,2.27,Math.PI/4);
    b(gold,a,.68,z,.323,.323,2.29,Math.PI/4);
    b(moving?0x23bbab:jade,a,.68,z,.226,.226,2.31,Math.PI/4);
    if(moving)for(const s of [-1,1])b(azure,a+.31*s,.58,z,.03,.28,2.28,-s*.79);
    for(let j=-2;j<=2;j++){
      const k=i*5+j, u=a+.23*Math.sin(k*4), y=1.78+.096*Math.cos(k), v=z+j*.38;
      for(const sign of [-1,1]){
        b(k%2?0x1d604e:0x194940,a+.23*sign,1.46,v,.92,.47,.93,.36*sign,0,gem);
        b(k%2?0x458b69:0x287858,u+.19*sign,y-.18,v,.29,.71,.39,-sign*1.19,.3*k,gem);
        b(k%3?0x487851:0x79a371,u+.17*sign,y-.09,v,.11,.43,.21,-sign*1.34,.28*k,gem);
      }
      const color=[ivory,0xe37291,0xfab8ab,0xf2bf57][Math.abs(k)%4];
      b(color,u,y-.11,v,.42,.49,.42,.54*Math.cos(k),j*.38,bloom);
      b(gold,u,y-.05,v,.16,.16,.16,0,0,gem);
      if(k%2===0)b(0xfcb3ad,u+.28,y-.14,v-.14,.24,.38,.24,-.43,j*.49,bloom);
    }
  }
}

// Half of a stepped floor crest at x=3.2, split along a seam of the sinking bed.
function half(b,side,inner=1){
  const seam=-14+side*1.184;
  [1.02,.68,.34].forEach((w,i)=>b(i===1?ivory:gold,3.2,.03,seam+side*inner*(.115+i*.13),w,.03,.11));
}

export function machineRoom(parent,which){
  const frames=[],walls=[];
  let bypass=null,mechanism=null,escort=false;
  function group(x,y,z){
    const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
  }
  function frame(x,z,w,wet,sign){
    const lift=group(x,0,z);
    batch(group(x,0,z),b=>{arch(b,w,which==='outside');sign?.(b,w)});
    leaf(lift,w);
    for(const s of [-1,1])walls.push({x:x+s*(w/2+.13),z,w:.51,d:.68,h:5});
    const f={x,z,w,lift,wet,amount:+wet,waiting:false,busy:false,
      contains(p){return Math.abs(p.z-z)<.69&&Math.abs(p.x-x)<w/2+.35},
      start(value,done){
        if(this.busy||this.wet===value)return false;
        this.busy=true;this.target=value;this.finish=done;this.duration=value?1.6:1.2;this.elapsed=0;
        return true;
      },
      reset(v){
        this.amount=+v;this.wet=v;this.busy=this.waiting=false;this.finish=null;
        this.paint();
      },
      paint(){
        lift.position.y=(1-this.amount)*4.05;
        if(this.north)this.north.position.y=this.amount*4.05;
      },
      update(dt,p,others=[]){
        if(!this.busy)return;
        this.waiting=this.target&&(this.contains(p)||others.some(q=>this.contains(q)));
        if(this.waiting)return;
        this.elapsed+=dt;
        const u=this.elapsed+1e-8>=this.duration?1:this.elapsed/this.duration, s=u*u*(3-2*u);
        this.amount=this.target?s:1-s;
        this.paint();
        if(u===1){this.wet=this.target;this.busy=false;this.finish?.()}
      },
      get barrier(){return {x,z,w,d:.48,h:3.9}},
      get blocked(){return lift.position.y<2.08}
    };
    f.paint();frames.push(f);return f;
  }

  if(which==='outside'){
    const archGate=frame(0,-48,8,false);
    // Two brass tongues snap apart on the first part of the lift.
    const tongues=[-1,1].map(s=>{
      const latch=new T.Group();archGate.lift.add(latch);
      latch.position.set(s*.64,1.22,.37);
      batch(latch,b=>{
        b(azure,0,0,0,.24,.24,.16,Math.PI/4);
        b(gold,-s*.31,0,.06,.62,.135,.14);
        b(ivory,-s*.55,.08,.115,.12,.25,.09);
        b(0x50efdc,0,0,.16,.13,.13,.06,Math.PI/4);
      });
      return latch;
    });
    mechanism=()=>tongues.forEach((l,i)=>l.rotation.z=(i?1:-1)*T.MathUtils.smoothstep(1-archGate.amount,0,.08)*1.45);
  }else if(which==='tower'){
    frame(0,1,13.4,true);
    const trial=frame(-3.8,-21,5,false,lintel);
    trial.north=group(2.75,0,-24);
    batch(group(2.75,0,-24),b=>{arch(b,8.5);lintel(b,8.5,true)});
    walls.push({x:-1.63,z:-24,w:.51,d:.68,h:5});
    leaf(trial.north,8.5);
    // The left ratchet winds the same chain that lifts the right leaf.
    const wheel=group(-5.72,1.84,-20.38),ratchet=group(-1.51,3.3,-23.38);
    for(const shaft of [wheel,ratchet])batch(shaft,b=>{
      for(let j=0;j<16;j++){
        const a=j*Math.PI/8;
        b(j%2?0x914923:gold,.73*Math.cos(a),.73*Math.sin(a),0,.18,.32,.27,a);
        if(j%4===0)b(ivory,0,0,0,1.44,.074,.12,a);
      }
      b(azure,0,0,0,.48,.48,.46,.785);
      b(0xffc675,.54,0,.36,.16,.16,.62);
      b(0xff7840,.54,0,.71,.25,.25,.32,.785);
    });
    // One continuous shaft connects the visible drum to the right-hand leaf.
    const shaft=group(-3.61,4.19,-20.33);
    batch(shaft,b=>{
      b(azure,0,0,0,4.38,.21,.20);
      for(let n=-7;n<=7;n++)b(n%2?gold:ivory,n*.29,0,0,.11,.28,.29,0,n*.34);
    });
    batch(parent,b=>{
      jambMark(b,-1.17,-21,5,false);
      jambMark(b,-1.63,-24,8.5,true);
      b(azure,-1.51,4.19,-21.85,.23,.23,3.38);
      for(let n=0;n<10;n++)b(gold,-1.51,4.19,-20.33-n*.34,.29,.29,.125);
      for(let n=0;n<18;n++)b(n%2?gold:ivory,-1.51,3.3+n*.05,-23.41,.09,.12,.17,n*.25);
      for(const x of [-5.72,-1.51])crest(b,x,4.2,-20.36,.325);
      // Fixed scale at both ends of the drum: the left end reads the left
      // leaf, the right end the leaf it lifts. Long ticks are the two stops.
      for(const s of [-1,1]){
        b(azure,-3.61+s*1.36,4.19,-20.2,.07,1.3,.3);
        for(const k of [-1,0,1])b(k?ivory:gold,-3.61+s*1.27,4.19+k*.46,-20.07,k?.34:.2,.07,.07);
      }
      // Sleeve of the wooden stay on the south face of the right jamb.
      b(azure,-1.17,2.25,-20.55,.62,.2,.14);
      for(const s of [-1,1])b(gold,-1.17+s*.25,2.25,-20.585,.07,.25,.22);
    });
    // The beam copies both leaves: its left tip sinks as the left leaf falls.
    const needle=group(-3.61,4.19,-20);
    needle.name='王冠迴廊・捲軸指針';
    batch(needle,b=>{
      b(0xff7840,0,0,0,2.3,.1,.05);
      b(gold,0,0,-.12,.13,.13,.3,Math.PI/4);
      b(gold,0,0,.01,.23,.23,.07,Math.PI/4);
      for(const s of [-1,1])b(ivory,s*1.13,0,.01,.21,.21,.07,Math.PI/4);
    });
    // It slides out below a leaf that is held up by someone on the threshold.
    const stay=group(-.87,2.25,-20.55);
    stay.name='王冠迴廊・木擋桿';
    batch(stay,b=>{
      b(0x945526,0,0,0,1.7,.16,.12);
      b(0xde9c58,0,.03,0,1.7,.045,.14);
      for(const x of [-.61,.82])b(gold,x,0,0,.08,.19,.16);
      b(ivory,-.82,0,0,.1,.38,.18);
    });
    let reach=0;
    const chain=group(-5.69,1.77,-20.83);
    batch(chain,b=>{
      for(let k=0;k<16;k++)b(k%2?gold:azure,0,k*.18,0,.12,.26,.13,k%2?.46:-.46);
    });
    mechanism=()=>{
      shaft.rotation.x=trial.amount*12.56;
      wheel.rotation.z=trial.amount*4.71;
      ratchet.rotation.z=-trial.amount*5.43;
      chain.position.y=1.77+.36*(trial.amount*8%1);
      needle.rotation.z=(2*trial.amount-1)*.42;
    };
    const guides=group(0,0,0);
    guides.name='王冠迴廊・地面足印';
    batch(guides,b=>{
      // Paired turquoise treads run east-west. The longer brass inlay
      // continues round the first bed all the way to the hand crank.
      // The partner's lane is always a pair of short treads, the way to
      // the hand wheel one long strip that turns left beyond the lane.
      [4.2,3.35,1.75,.95,.05,-.8,-1.65,-2.5,-3.35].forEach((x,i)=>{
        for(const s of [-1,1])b(i%2?0x67e6d5:0xc9fff6,x,.05,-10+s*.21,.36,.03,.11);
      });
      for(const [x,z,w,d] of [[2.57,-8.715,.13,1.13],[2.57,-11.2875,.13,1.135],[-.5825,-11.92,6.435,.13]]){
        b(gold,x,.043,z,w,.03,d);
        b(ivory,x,.05,z,Math.max(.04,w-.09),.03,Math.max(.04,d-.09));
      }
      for(let i=0;i<19;i++){
        const a=i<8?2.57:-4.1, z=i<8?-1-i*.948:-10-(i-8)*.9;
        for(const s of [-1,1])b(i%2?0xfbc473:0xffebaa,a+.155*s,.043,z,.129,.052,.341,0,0,gem);
      }
      for(let k=0;k<30;k++){
        if(k===4||k===11)continue;
        const a=k*Math.PI/15;
        b(0x35d6c8,1.75+1.12*Math.sin(a),.048,-10+1.12*Math.cos(a),.164,.054,.14,0,0,gem);
      }
      for(const s of [-1,1]){
        b(azure,1.75+s*1.24,.072,-10,.24,.08,.43);
        b(0x97ffed,1.75+s*1.24,.13,-10,.16,.083,.26,0,0,gem);
      }
    });
    // The piece of the long strip that lies in the lane lifts out for the run.
    const bridge=group(0,0,0);
    bridge.name='王冠迴廊・手輪踏片過道';
    batch(bridge,b=>{
      b(gold,2.57,.043,-10,.13,.03,1.44);
      b(ivory,2.57,.05,-10,.04,.03,1.35);
    });
    for(const m of [...guides.children,...bridge.children])m.material.emissive.setHex(0x73512a);
    bridge.children[0].castShadow=false;
    const light=new T.PointLight(0x70fff3,17,5.4);
    light.position.set(1.75,1.75,-10);parent.add(light);
    const lantern=new T.PointLight(0xffb457,22,5.3);
    lantern.position.set(-5.1,2.38,-19.18);parent.add(lantern);
    const animate=mechanism;
    mechanism=dt=>{
      animate();light.intensity=trial.wet?0:17;guides.visible=!trial.wet;
      bridge.visible=guides.visible&&!escort;
      reach=T.MathUtils.clamp(reach+(trial.waiting?1:-1)*Math.max(0,dt||0)/.22,0,1);
      stay.position.x=-.87-1.3*reach*reach*(3-2*reach);
    };
    // Two static flowerbeds share an instance batch. The middle bed and all its trim
    // descend below the paving together when the partner releases the latch.
    batch(parent,b=>{
      for(const [x,z,w] of [[-3,-6,9],[-4.5,-24,6]]){
        walls.push({x,z,w,d:2.4,h:1.8});
        flowerbed(b,x,z,w,false);
      }
      for(const side of [-1,1]){
        b(azure,3,.012,-14+side*1.184,9,.027,.09);
        b(gold,3,.031,-14+side*1.184,9,.012,.027);
        // The outer half of each crest stays on the paving beside the seam.
        half(b,side);
        b(gold,-1.545,.03,-14+side*1.184,.2,.2,.03,Math.PI/4,Math.PI/2);
      }
      b(azure,-1.545,.012,-14,.09,.027,2.28);
      b(gold,-1.545,.031,-14,.027,.012,2.28);
    });
    const deck=group(0,0,0);
    deck.name='王冠迴廊・連動花壇';
    batch(deck,b=>flowerbed(b,3,-14,9,true));
    // The inner halves and the treads between them lie where the bed stood.
    const seal=group(0,0,0);
    seal.name='王冠迴廊・近路路標';seal.visible=false;
    batch(seal,b=>{
      for(const side of [-1,1])half(b,side,-1);
      for(const z of [-13.65,-14.1,-14.55])for(const s of [-1,1])b(z===-14.1?ivory:gold,3.2+s*.17,.03,z+.17,.56,.12,.03,s*Math.PI/4,Math.PI/2);
    });
    seal.children[0].material.emissive.setHex(0x73512a);seal.children[0].castShadow=false;
    bypass={deck,seal,barrier:{x:3,z:-14,w:9,d:2.4,h:1.8},target:0,depth:0};
  }

  function paintBypass(){
    const {deck,seal,depth}=bypass;
    deck.position.y=-2.69*depth*depth*(3-2*depth);
    deck.visible=depth<1;
    seal.visible=depth===1;
  }
  function openBypass(open,instant=false){
    if(!bypass)return;
    bypass.target=open?1:0;
    if(instant&&open){
      bypass.depth=1;
      paintBypass();
    }
  }
  function updateBypass(dt,p,others,boxes){
    const {barrier,target,depth}=bypass;
    const occupied=q=>q&&Math.abs(q.x-barrier.x)<barrier.w*.5+.45&&Math.abs(q.z-barrier.z)<barrier.d*.5+.45;
    // A returning player or a partner standing in the new passage can always step off.
    if(target<depth&&(occupied(p)||others.some(occupied)))return;
    if(target!==depth){
      const step=Math.max(0,dt)/1.16;
      bypass.depth=target?Math.min(1,depth+step):Math.max(0,depth-step);
      paintBypass();
    }
    if(bypass.depth<1)boxes.push(barrier);
  }
  return {frames,walls,openBypass,
    // The relay reports when its lane is drawn on the floor.
    escort(on){escort=!!on},
    get bypassOpen(){return bypass?.depth===1},
    update(dt,p,others=[]){
      const boxes=walls.slice();
      if(bypass)updateBypass(dt,p,others,boxes);
      for(const f of frames){
        f.update(dt,p,others);
        if(f.north&&f.north.position.y<2.08)boxes.push({x:2.75,z:-24,w:8.5,d:.48,h:3.9});
        // An occupant may leave a waiting gate, newcomers may not enter it.
        if(f.blocked&&!f.waiting||f.waiting&&!f.contains(p))boxes.push(f.barrier);
      }
      mechanism?.(dt);
      return boxes;
    }
  };
}
