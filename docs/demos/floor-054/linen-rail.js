// ai_assisted: true · human_reviewed: false · MIT
// The screen, hamper, clips, net and sample rail join the existing outdoor batches.
// Only the moving sheet needs a separate draw. Distances are in metres.
import * as T from 'three';
import {windAt} from './flowers.js';
import {workGloves} from './linen-gloves.js';

const {sin,cos,PI}=Math;
const oak=0x814328,wood=0xaf6233,ink=0x153048,brass=0xf4b85c,cream=0xfff4dc;
const seam=0x1b7681,selvedge=0x174657;
export const hamper=Object.freeze({x:-5.26,z:-32});
export const net=Object.freeze({x:hamper.x,z:-29.55});
export const pegs=Object.freeze({x:7.88,z:-38});

// The inn to the gate, then the broken arch. The same two turns of the hem
// run across each length, including the narrow facing sewn on the basket.
function pennon({face,strut},x,y,z,w,h,drop=1){
  const cuts=[0,.73,.79,.86,.905,1];
  const p=(u,v)=>[x+u*w-.32*v,y-v*h,z+.097*sin(6*u+3*v)+.15*v];
  strut('wood',oak,[x-.12,y,z],[x+w+.12,y,z],.074);
  for(let j=0;j<5;j++)for(let i=0;i<10;i++){
    const a=i/10,b=(i+1)/10,c=cuts[j],d=cuts[j+1];
    face('linen',[cream,seam,cream,selvedge,cream][j],[p(a,c),p(b,c),p(b,d),p(a,d)],
       null,[c*drop,c*drop,d*drop,d*drop],[.87,.97,1,.91]);
  }
}

function hamperBench(b){
  const {box,strut,face,drum,solid,groundShadow}=b;
  const {x,z}=hamper;
  // Retain the original footprint at the path edge, including the gap at x=-6.45.
  for(const s of [-1,1]){
    box('stone',0x908578,x,.23,z+s*.75,.91,.46,.39);
    box('stone',cream,x,.09,z+s*.75,1,.18,.54);
  }
  box('stone',0xe8cdaa,x,.45,z,1.05,.21,2.37);
  solid(x,z,1.01,2.37,1.13);
  groundShadow(x,z,2.32,3.4);
  const rail=z-.64;
  for(const s of [-1,1]){
    const u=x+s*.72;
    drum('wood',oak,u,1.46,rail,.14,2.84);
    solid(u,rail,.16,.16,2.9);
    for(const y of [.38,.61,2.48,2.79])drum('iron',brass,u,y,rail,.17,.062);
    drum('iron',brass,u,2.96,rail,.2,.21,'cone');
    strut('wood',wood,[u,2.12,rail],[x+s*1.28,2.62,rail],.095);
  }
  // Indigo louvres behind the white linen stay in shadow when the sky is bright.
  for(let j=-6;j<=6;j++){
    const u=x+j*.183;
    box('paint',j%2?ink:0x1b4055,u,1.73,rail-.104,.181,1.85,.068);
    box('wood',oak,u+.089,1.73,rail-.058,.013,1.85,.027);
  }
  for(const y of [.806,2.643]){
    box('wood',oak,x,y,rail,2.86,.13,.18);
    box('iron',brass,x,y+.032,rail+.1,2.79,.023,.024);
  }
  strut('paint',0xe5b872,[x-1.24,2.39,rail+.15],[x+1.24,2.39,rail+.15],.027);
  // Round red head and square bronze jaws remain distinguishable without hue.
  for(const s of [-1,1]){
    const u=x+.89*s,v=rail+.21,red=s<0;
    const colour=red?0xc8262b:0xbd8437;
    for(const d of [-1,1])box('paint',colour,u+.026*d,2.407,v+.04*d,.128,.425,.077,0,0,-s*.105);
    if(red){
      drum('paint',0x932031,u,2.571,v+.06,.283,.079,'round',PI/2);
      drum('paint',0xf34330,u,2.571,v+.108,.235,.021,'round',PI/2);
      drum('iron',cream,u,2.571,v+.125,.113,.015,'round',PI/2);
    }else{
      box('iron',0x276362,u,2.521,v+.066,.302,.321,.107);
      box('paint',0xffe79a,u,2.521,v+.126,.255,.275,.021);
      box('paint',0x10727b,u,2.521,v+.146,.154,.165,.023);
    }
    drum('iron',brass,u,2.32,v+.13,.075,.062,'round',PI/2);
  }
  // A hollow flared weave. The dark inside is visible even from a shallow angle.
  const rim=(i,h,offset=0)=>{
    const a=i*PI/16,d=.36+.119*h+offset;
    return [x+d*sin(a)*1.21,.55+h*.46,z+.19+d*cos(a)*.84];
  };
  for(let i=0;i<32;i++){
    for(let k=0;k<8;k++){
      const p=(j,l)=>rim(j,l/8,.011*((j+k)%2));
      face('paint',[0xa04f2e,0xc88243,0xe1ae64,0xeab861][(i%2+2*(k%2))],
        [p(i,k),p(i+1,k),p(i+1,k+1),p(i,k+1)]);
    }
    strut('paint',i%2?0xe69143:0xf2bd69,rim(i,1),rim(i+1,1),.055);
    if(i%2===0)strut('paint',wood,rim(i,0,.014),rim(i,1,.014),.021);
    face('paint',0x663321,[rim(i,1,-.023),rim(i,0,-.023),rim(i+1,0,-.023),rim(i+1,1,-.023)]);
  }
  drum('paint',0x682f23,x,.575,z+.19,.79,.055);
  for(const s of [-1,1]){
    const loop=i=>[x+s*(.549+.12*sin(i*.3927)),.891+.12*sin(i*.3927),z+.19+.13*cos(i*.3927)];
    for(let j=0;j<8;j++)strut('paint',brass,loop(j),loop(j+1),.033);
  }
  for(const [y,h,col] of [[.878,.21,cream],[.866,.038,seam],[.805,.023,selvedge]]){
    box('linen',col,x,y,z+.584,.396,h,.022+(col===cream?0:.013));
  }
  // A small wind ribbon is tethered to the far end of the drying rail.
  pennon(b,x-1.37,2.674,rail,.37,1.17,.45);
}

function safetyNet({strut,drum,solid,groundShadow}){
  const {x,z}=net;
  for(const s of [-1,1]){
    const v=z+s*1.03;
    drum('wood',oak,x,.769,v,.113,1.538);
    drum('iron',brass,x,1.535,v,.165,.139,'cap');
    drum('stone',0xf1d9bc,x,.149,v,.234,.29);
    strut('wood',wood,[x,.837+.638*s,z-1.03],[x,.837+.638*s,z+1.03],.075);
  }
  for(const sign of [-1,1])for(let i=-5;i<=5;i++){
    const a=Math.max(-1,-i/3-1),b=Math.min(1,1-i/3);
    const cut=u=>[x-.012*sign,.837+.638*(u+i/3),z+sign*1.03*u];
    if(a<b)strut('linen',i%2?0xb88752:0xe4c487,cut(a),cut(b),.021);
  }
  solid(x,z,.14,2.15,1.56);
  groundShadow(x,z,.96,2.63);
}

// Same silhouettes as the indoor change rack. The high teal pocket hangs
// square, the low red one slopes up to the right, with a raised running stitch.
function sampleRail({box,strut,face,drum}){
  const x=8.18,z=pegs.z;
  for(const low of [false,true]){
    const h=low?1.78:2.63,centre=z+(low?.59:-.59);
    box('wood',oak,x,h,z,.19,.176,3.34);
    box('iron',brass,x-.102,h+.047,z,.021,.024,3.34);
    for(let i=-2;i<=2;i++){
      box('wood',wood,x-.19,h,z+i*.59,.34,.089,.082);
      box('paint',brass,x-.362,h,z+i*.59,.073,.127,.127,PI/4);
    }
    const tint=low?0xb03543:0x127a7e,hem=low?0xff983f:0x72d9c5;
    function bag(a,v,d=0){
      const s=sin(a),c=cos(a),u=Math.sign(s)*Math.abs(s)**(low?.88:.45);
      const waist=low?.79+.22*sin(v*PI):.94+.06*sin(v*PI);
      return [x-.34-d-.157*Math.sign(c)*Math.abs(c)**.56*waist-.017*cos(7*a)*v,
        h-.179-.716*(1-v)+.14*u*u*(1-v)+(low?.181*u*v:0),centre+.47*u*waist];
    }
    for(let i=-12;i<12;i++){
      const a=i*PI/12,b=(i+1)*PI/12;
      for(const [v,w,col] of [[0,.41,tint],[.41,.86,tint],[.86,1,hem]]){
        face('paint',col,[bag(a,v),bag(b,v),bag(b,w),bag(a,w)],null,null,[.66,.72,1,.962]);
      }
      strut('linen',cream,bag(a,1),bag(b,1),.029);
      if(i>=-6&&i<6)strut('linen',cream,bag(a,.828,.014),bag(a+.127,.828,.014),.013);
    }
    for(const s of [-1,1]){
      const eye=[x-.29,h,centre+s*.59];
      strut('paint',tint,bag(s*PI/2,1),eye,.065);
    }
    if(low){
      for(let j=0;j<11;j++){
        const at=(f,d)=>bag(1.07-.56*f/11,f/11,d);
        strut('paint',hem,at(j,.036),at(j+1,.036),.063);
        strut('linen',cream,at(j,.077),at(j+.55,.077),.017);
      }
      box('wood',wood,x-.35,h-.18,centre-.082,.063,.268,.174,.24);
    }else{
      for(let i=0;i<16;i++){
        const pt=(j,r)=>[x-.533,h-.611+r*cos(j*PI/8),centre+r*sin(j*PI/8)];
        face('paint',0x287071,[pt(i,.124),pt(i+1,.124),pt(0,0)]);
        strut('linen',cream,pt(i,.127),pt(i+1,.127),.021);
      }

    }
  }
}

function woven(){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=384;
  const c=canvas.getContext('2d');
  c.fillStyle='#fffeee';c.fillRect(0,0,512,384);
  for(let j=0;j<512;j+=3){
    c.fillStyle='rgba(145,106,64,.09)';
    c.fillRect(j,0,1,384);c.fillRect(0,j,512,1);
  }
  for(const side of [0,1]){
    c.save();
    if(side){c.translate(512,0);c.scale(-1,1)}
    for(const [x,w,col] of [[0,37,'#efe5cb'],[8,6,'#194555'],[22,13,'#237481'],[43,2,'#be9657']]){
      c.fillStyle=col;c.fillRect(x,0,w,384);
    }
    c.fillStyle='#fcf2be';
    for(let y=0;y<384;y+=8)c.fillRect(27,y,2,4);
    c.restore();
  }
  for(const y of [14,366]){
    c.fillStyle='#c89953';c.fillRect(45,y,422,2);
    c.fillStyle='#227984';c.fillRect(45,y+4,422,3);
  }
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  return tex;
}

export function createLinen(group,b,journal){
  hamperBench(b);safetyNet(b);sampleRail(b);
  pennon(b,4.89,4.565,5.47,.734,1.49,.31);
  pennon(b,-5.18,3.97,-18.46,.82,2.29,.59);
  pennon(b,-5.18,3.97,-21.26,.82,2.29,.59);
  const gloves=workGloves(group);
  const geo=new T.PlaneGeometry(1,1,36,18);
  const {position:p,uv}=geo.attributes;
  p.setUsage(T.DynamicDrawUsage);
  const sheet=new T.Mesh(geo,new T.MeshStandardMaterial({side:T.DoubleSide,map:woven(),roughness:.95}));
  sheet.name='054-drying-sheet';sheet.receiveShadow=true;group.add(sheet);
  geo.boundingSphere=new T.Sphere(new T.Vector3(),1.97);
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  let caught=false,start=0;
  let lastPose;
  pose('idle');
  function pose(view){
    if(lastPose===view)return;
    lastPose=view;gloves(view);
  }
  function update(t){
    if(!document.getElementById('dialog')?.open)pose('idle');
    sheet.visible=!journal?.world?.laundry;
    if(!sheet.visible)return;
    const still=reduced?.matches||document.body?.classList.contains('still');
    const flight=caught?(still?1:T.MathUtils.smoothstep((performance.now()-start)/720,0,1)):0;
    const swell=sin(flight*PI);
    const gust=still?0:windAt(t,hamper.x,hamper.z);
    sheet.position.set(hamper.x-.156*flight,1.71-1.02*flight+.54*swell,
      T.MathUtils.lerp(hamper.z-.455,net.z,flight));
    sheet.rotation.y=-flight*PI/2;
    for(let i=0;i<p.count;i++){
      const u=uv.getX(i),v=1-uv.getY(i),wave=sin(u*17-5*v+gust*2);
      // Keep the bronze corner under tension. The loose red end curls up
      // and away from the frame even if the player has reduced motion on.
      const free=(1-u)*v,fold=free*(1-flight);
      const pinch=flight*(.18+.17*v);
      const x=1.78*(u-.5)*(1-pinch)-v*(.08+.27*fold+.11*gust)*(1-flight);
      const y=.68-v*1.285-.145*sin(PI*u)*(1-v)+fold*(.36+.149*wave+.071*gust)
        +flight*(.51*(u-.5)+.36*v-.085*(1-v));
      const bow=sin(PI*u)*sin(PI*v);
      const z=.04*sin(23*u+2*v)+v*(.139+.104*gust+.23*free)*(1-flight)
        +.129*fold*wave+bow*(.119+swell*.69+.25*flight);
      p.setXYZ(i,x,y,z);
    }
    p.needsUpdate=true;geo.computeVertexNormals();
  }
  // Reframe without moving the party or changing the player's yaw. Use
  // the actual top of the keyboard dialog to leave both hems in sight.
  function focus(camera,canvas,view){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const top=document.getElementById('dialog').getBoundingClientRect().top;
    const space=Math.max(.26,Math.min(.72,top/h));
    const span=Math.max(3.19/(w/h),2.59/space)/(.95+(w/h<.85?.35:0));
    if(['upper','low','stuck'].includes(view)){
      pose(view);
      camera.position.set(pegs.x-span,2.42,pegs.z-.3);camera.lookAt(pegs.x,1.985,pegs.z);
    }else if(view==='net'){
      camera.position.set(net.x-span,1.72,net.z+.51);camera.lookAt(net.x,.94,net.z);
    }else{
      camera.position.set(hamper.x-1.91,2.38,hamper.z+.93*span);
      camera.lookAt(hamper.x,1.63,hamper.z-.31);
    }
    camera.setViewOffset(w,h,0,h*(1-space)*.5,w,h);
  }
  return {focus,update,get snagged(){return caught},set snagged(v){caught=v;start=performance.now()}};
}
