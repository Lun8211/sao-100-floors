// MIT · ai_assisted: true · human_reviewed: true
// Bind coordinates are in mm from the wrist; +x points to the back of the
// left hand. The formal rig uses a narrower wrist. Its palm IK stays intact.
import * as T from 'three';
import {rainGloves} from './rain-gloves.js';
const {sin,cos,PI}=Math;
const {lerp,smoothstep,clamp}=T.MathUtils;
// Finger clearance is measured around the Z axis of this cylinder.
// Its front end is the hinge, not its midpoint.
export const gripSpecs=Object.freeze({x:-.019,y:-.080,half:.064,radius:.012});
export const shieldCentre=[gripSpecs.x,gripSpecs.y,gripSpecs.half];
//      name       x   down   z   proximal   distal    radius  fan
const chart=[
  ['Index',       10,   61,  30,     43,       43,      10, -.142],
  ['Middle',      11,   63,  10,     43,       46,      10, -.037],
  ['Ring',         9,   63, -10,     41,       43,     9.7,  .086],
  ['Little',       6,   64, -29,     36,       36,     8.7,  .224],
  ['Thumb',      -12,   26,  32,     36,       34,    13.4,     0]
];
function layout(ball) {
  return chart.map(([name,x,y,z,a,b,r,fan],i)=>{
    const k=ball?.91:1;
    return {name,x:x*k,y:y+(ball?12:0),z:z*k,a:a*k,b:b*k,r:r*k,fan,i};
  });
}
const prefix=s=>s>0?'Left':'Right';
export function articulate(limbs,bone,ball=false,rain=false){
  const digits=layout(ball);
  const hands=limbs.map(({s,hand})=>({s,links:digits.map(d=>{
    const id=prefix(s)+d.name,x=d.x*s;
    const root=bone(hand,id+'1',x/1000,-d.y/1000,d.z/1000);
    const tip=bone(root,id+'2',0,-d.a/1000,0);
    return {root,tip,d};
  })}));
  // Local wrist pitch and the spread at the first knuckle are independent
  // from the second joint. Delay the little finger a little on a release.
  return function fingers({open=0,grip=0,time=0,shield=!ball,weapon=false,left=null,right=null}={}){
    for(const {links,s} of hands){
      const hold=s===1?shield:weapon;
      const override=s===1?left:right;
      const spread=hold?0:clamp(override?.open??open,0,1);
      const close=hold?1:clamp(override?.grip??grip,0,1);
      const tension=hold?clamp(grip,0,1):close;
      for(const {root,tip,d} of links){
        const {i,fan}=d;
        const air=sin(time*2.25-.55*i+.28*s);
        const lift=smoothstep(spread,Math.min(.19,i*.043),.85+i*.037);
        if(i===4){
          // Opposition moves the thumb across the index, off the finger plane.
          const tuck=hold?0:smoothstep(close,.74,1);
          const abduction=lerp(rain?.44+.24*lift:.51+.29*lift,.31,close)-.034*tension-0.41*tuck;
          const across=lerp(rain?.45-.09*lift:.58-.17*lift,hold?.956:0.997,close);
          root.rotation.set(-abduction,-s*lerp(.21,hold?.7:0.668,close),-s*across,'ZXY');
          tip.rotation.set(lerp(rain?.34-.26*lift:.57-.49*lift,hold?.99:0.98,close),s*.14,-s*(.19-.21*lift-(hold?.64:-0.15)*close+.04*tension),'XZY');
          continue;
        }
        // The D mesh already has a small permanent distal curl.
        if(rain&&hold){
          // Shape a ring around the hilt. The distal surface takes over
          // the last bend so the finger pads reach the far side.
          const pull=.005*(tension-.81);
          root.rotation.set(0,0,-s*([.37,.418,.37,.29][i]+pull));
          tip.rotation.set(0,0,-s*([1.221,1.242,1.221,1.158][i]+pull));
          continue;
        }
        const idle=(rain?[.084,.125,.16,.21]:[.16,.225,.35,.49])[i]+.025*air;
        const press=hold?[.118,.154,.122,.043][i]+.016*tension:0.52+.021*i;
        const flex=lerp(lerp(idle,-.052+.015*i,lift),press,close);
        const end=lerp(lerp((rain?[.17,.23,.30,.39]:[.45,.63,.84,1.01])[i]+.055*air,.035+.018*i+.028*air,lift),
          hold?[1.465,1.5,1.48,1.425][i]+.034*tension:1.98+.023*i,close);
        const fanAngle=fan*(.17+.83*lift)*(1-close)+lift*.015*air;
        root.rotation.set(fanAngle,0,-s*flex,'ZXY');
        tip.rotation.set(fanAngle*.06,0,-s*end);
      }
    }
  };
}
// Build one continuous surface per hand. The palm ends in four joined
// octagons and the thumb grows from an opening on the palm side.
export function gloves(add,ball=false,rain=false){
  if(rain)return rainGloves(add,ball);
  const pos=[],color=[],idx=[],weights=[];
  const pigment=new T.Color();
  const dye=ball?[0xbf6045,0xde825c,0xf59d72,0xffb987]:[0x301b20,0x4a2926,0x693d2c,0x915b3c];
  const digits=layout(ball);
  for(const s of [-1,1]){
    const side=prefix(s),wrist=side+'Hand',scale=ball?.91:1;
    function emit(x,y,z,c,t,w=wrist){
      pos.push(s*(x+(ball?190:258))*.001,((ball?847:868)-y)*.001,((ball?0:35)+z)*.001);
      color.push(...pigment.set(c).multiplyScalar(t).toArray());
      return weights.push(w)-1;
    }
    function face(a,b,c){
      if(s===1)idx.push(a,b,c);else idx.push(a,c,b);
    }
    function join(from,to,thumbHole=false,webbing=false){
      for(let i=0;i<to.length;i++){
        if(thumbHole&&i>=18)continue;
        const j=(i+1)%to.length;
        if(webbing&&i%4===0){
          face(from[i],from[j],to[j]);face(from[i],to[j],to[i]);continue;
        }
        face(from[i],from[j],to[i]);
        face(to[i],from[j],to[j]);
      }
    }
    // y, centre x, thickness radius, width radius. The rolled gold
    // border, bevel and silver boss share the back of the glove.
    const palm=[
      [-13,0,31,36],[7,0,30,35],[11,-1,29,35],[13,-1,30,35],
      [16,-1,30,36],[19,-1,29,36],[35,0,26,40],[47,1,24,42],
      [50,1,23,42],[53,1,22,42],[57,2,20,42]
    ];
    const bands=[];
    for(const [j,[y,x,w,b]] of palm.entries()){
      const ring=[];
      for(let k=0;k<20;k++){
        if(j===6&&k===19){ring.push(null);continue;} // Inside the thumb opening.
        const dorsal=k>0&&k<10;
        const i=k<=10?k:20-k;
        const f=(dorsal?[1,.94,.83,.74,.42,0,-.42,-.74,-.83,-.94,-1]:[1,.84,.52,.29,.14,0,-.24,-.48,-.71,-.91,-1])[i];
        const l=Math.sqrt(1-f*f)*(dorsal?1:-1);
        const rim=Math.min(i-1,9-i,j-2,9-j);
        const plate=!ball&&dorsal&&rim>0;
        const rise=plate?(rim===1?4:6):0;
        const point=dorsal&&!ball?smoothstep(j,5,8)*(1-Math.abs(f))*7:0;
        const thenar=i<=2&&!dorsal&&j>=5&&j<=7;
        const lift=thenar?[3,-4,-6][j-5]:0;
        const c=plate?(rim===1?0xe4a250:[0x937560,0xc2a690,0xffe4c0,0xb8a093,0x776054][i-3])
          :dye[ball?2:dorsal&&rim===0?0:j<2?1:2];
        const shade=(.83+.19*l+.12*f)*(plate&&j===7?.8:1);
        ring.push(emit((x+w*l)*scale+rise-(thenar&&j===7?3:0),y+(ball?12:point)+lift,b*f*scale,c,shade));
      }
      if(j)join(bands[j-1],ring,j===6||j===7);
      bands.push(ring);
    }
    const thumbRoot=[bands[5][19],bands[5][0],bands[6][0],bands[7][0],
      bands[7][19],bands[7][18],bands[6][18],bands[5][18]];
    // A shared web between neighbouring knuckles. Its centre stays
    // almost still while each ridge follows its own proximal phalanx.
    const edge=[],web=[];
    for(let k=0;k<20;k++){
      const i=k<=10?k:20-k;
      const h=clamp(Math.floor((i-1)/2),0,3),d=digits[h];
      const peak=i%2===0&&i>0&&i<10;
      const z=peak?d.z:[39,38,0,20,0,0,0,-20,0,-36,-38][i]*scale;
      const width=i===0||i===10?0:peak?13:i===1||i===9?7:10;
      const x=d.x+(k<10?width:-width)*scale;
      const w=peak?{[wrist]:.64,[side+d.name+'1']:.36}:wrist;
      edge.push(emit(x,d.y+(peak?4:5),z,dye[peak?2:1],k<10?1:.82,w));
    }
    join(bands[10],edge);
    for(let i=1;i<=3;i++){
      const d=digits[i];
      web.push(emit(d.x,d.y+6,(30-i*20)*scale,dye[1],.66));
    }
    web.unshift(edge[0]);web.push(edge[10]);
    for(const d of digits){
      const {a,b,i}=d,id=side+d.name,thumb=i===4;
      const k=2*i+2;
      let ring=thumb?thumbRoot:[web[i],edge[k-1],edge[k],edge[k+1],
        web[i+1],edge[19-k],edge[20-k],edge[21-k]];
      // Down the centre line, thickness, distal influence, leather tone.
      // Extra dorsal fullness at the knuckle compensates for skinning
      // compression. A rounded pad closes each gently curved fingertip.
      const rows=[
        [thumb?22:14,1,0,.91],[a-10,.89,0,1.07],[a-5,.94,.1,1.16],
        [a,1,.5,.87],[a+6,.93,.94,1.1],[a+.43*b,.84,1,.92],
        [a+.64*b,.83,1,1.05],[a+b-6,.76,1,1.13],[a+b-2,.53,1,.93]
      ];
      for(const [y,r,v,light] of rows){
        const next=[];
        const fold=clamp((y-a-b*.29)/(.71*b),0,1);
        const bend=thumb?-.16:.47;
        for(let n=0;n<8;n++){
          const l=sin(n*PI/4),f=cos(n*PI/4);
          const knuckle=Math.max(0,1-Math.abs(y-a)/9);
          const height=d.r*r*(l+.29*knuckle*l*l);
          const x=d.x+height*cos(fold*bend)-b*bend*.35*fold*fold;
          const z=d.z+d.r*r*f*.968;
          const shade=light*(.69+.41*l*l+.17*l+.09*f);
          // Spread inner crease weights over both bones to avoid a folded seam.
          const mix=lerp(v,clamp(.5+(y-a)/(d.r*3.6),0,1),thumb?1:Math.max(0,-l));
          next.push(emit(x,d.y+y+height*sin(fold*bend),z,dye[2],shade,
            {[wrist]:0,[id+'1']:1-mix,[id+'2']:mix}));
        }
        join(ring,next,false,!thumb&&y===14);ring=next;
      }
      const tip=emit(d.x-b*(thumb?-.16:.47)*.35,d.y+a+b,d.z,dye[2],.74,
        {[wrist]:0,[id+'1']:0,[id+'2']:1});
      for(let n=0;n<8;n++)face(ring[n],ring[(n+1)%8],tip);
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('color',new T.Float32BufferAttribute(color,3));
  g.setIndex(idx);
  add(g,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}),(_x,_y,_z,i)=>weights[i],'Hands');
}
