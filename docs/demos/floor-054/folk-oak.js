// MIT · ai_assisted: true · human_reviewed: true
// Oak, the swordsman who teaches the relay. Pattern sheet after the 2027
// turnaround: short tousled hair that leaves the ears bare, a laurel pin on his
// left temple, a yellow neckerchief knotted on his right collarbone over a navy
// capelet, a Y harness on a broad belt, laced boots, and a sword whose scabbard
// hangs from the back of his left hip towards the right knee.
import * as T from 'three';
import {part,loft,sweep,ball,box,rig,lit,tint,clip,mix,ease,bell,at,refine,TAU} from './folk-form.js';
import {hands as gloves,glove} from './folk-hands.js';
import {skullOf,head} from './folk-head.js';
import {cap,sheaf} from './folk-hair.js';
import {hose,boots,stud,gem,onArm,armX,armZ,armWeight,trunk} from './folk-wear.js';
const {sin,cos,PI,abs,max,min,sqrt,hypot}=Math,RAD=PI/180;

const C={navy:'#34416f',deep:'#262e52',yellow:'#e2ad43',gold:'#cf9f3c',strap:'#7d4a33',leather:'#8c573b',glove:'#6c4331',
  teal:'#2f9f99',skin:'#f1cba9',hair:'#4c3025',steel:'#c6d6e0',fuller:'#6c8fae',grip:'#232a49',sole:'#2d201c'};
export const face={height:.232,chin:1.469,wide:1,jaw:1.06,chinWide:1.18,flat:.64,cheek:1.7,socket:2.4,ridge:1,lips:1.3,chinBall:2.2,
  skin:C.skin,blush:'#e09a7c',scalp:C.hair,rosy:.14,lash:'#2a1a18',
  eye:{x:35,y:99,w:16.6,up:10.2,down:5.6,tilt:.03,peak:.42,full:.85,iris:8.1,sit:.8,color:'#5b7f96',glow:'#bfe0ea',lash:1.5,wing:.06,squint:1},
  brow:{inner:[12,113.5],arch:[34,119],tail:[54,113.5],thick:2.6,color:'#3a241e'},
  nose:{root:102,tip:66,out:8.6,wide:7.4,bridge:5,drop:7,curve:1.15,wing:1.5},
  mouth:{y:45,w:14,curl:.6,color:'#c0705f',tone:.28,open:4.6,lift:2},
  ear:{y:85,tall:17,deep:10}};

const V=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const l=hypot(...a);return a.map(v=>v/l)};

const body=[[1,.146,.115,0],[1.06,.136,.107,0],[1.14,.139,.109,.002],[1.24,.156,.116,.006],[1.32,.17,.113,.004],
  [1.385,.148,.094,0],[1.42,.104,.078,-.002],[1.455,.072,.066,-.002]];
const tails=[[.79,.192,.126,0],[.86,.186,.126,0],[.95,.168,.123,0],[1.04,.142,.111,0]];
const onTails=(ys,off)=>ys.map(y=>{const r=at(tails,y);return [y,r[1]+off,r[2]+off,r[3]]});
const tailWeight=(p,a)=>rig.skirt(a,clip((1.04-p[1])/.25),.8);
const chest=(x,y,off=0)=>{const r=at(body,y);return r[3]+(r[2]+off)*sqrt(max(0,1-(x/(r[1]+off))**2))};
const sleeve=[[.905,.04,.043],[.94,.042,.045],[1.03,.046,.049],[1.104,.05,.053],[1.15,.052,.055],[1.25,.057,.06],[1.32,.061,.064],
  [1.372,.058,.062],[1.402,.045,.051],[1.414,.024,.03]];
// Capelet from hem (v 0) to collar (v 1): height, half width, half depth. It
// hangs lower over the arms and lowest behind.
const mantle=refine([[0,1.275,.306,.172],[.25,1.32,.304,.162],[.5,1.366,.294,.144],[.7,1.408,.262,.124],[.85,1.439,.19,.102],[1,1.456,.092,.076]],2);
function cape(a,v,off=0){
  const [,y,rx,rz]=at(mantle,v),hang=(1-v)**1.4,fold=1+.014*cos(9*a)*hang;
  return [(rx+off)*fold*sin(a),y-(.06*sin(a)**2+.14*max(0,-cos(a))**2-.03*max(0,cos(a))**6)*hang,(rz+off)*fold*cos(a)];
}
const capeWeight=(a,v)=>{const k=(cos(a)>0?ease(.25,.66,abs(sin(a))):ease(.3,.8,abs(sin(a))))*(1-ease(.5,.9,v));const side=sin(a)>0?'Left':'Right',front=ease(-.45,.45,cos(a));
  return k<.01?'Chest':{Chest:1-k,[side+'Cape']:k*front,[side+'CapeBack']:k*(1-front)};
};

// Scabbard: mouth behind the left hip, chape outside the right knee. It lies
// flat on the tails and swings on its own joint when a leg comes back.
const M=[.07,.955,-.14],TIP=[-.162,.536,-.164],LONG=hypot(...V(TIP,M,-1)),E=unit(V(TIP,M,-1));
const THIN=unit(V([0,0,1],E,-E[2])),WIDE=cross(THIN,E);
// Hilt measured from the middle of the grip: pommel behind, guard at `GUARD`,
// and the blade out to the Point joint of the original sword.
const GUARD=.068,REACH=1.177,SOCKET=[-.261,.807,.061];
export const sheath={mouth:M,tip:TIP,guard:GUARD};
export const gripRadius=z=>mix(.017,.019,clip((z+.055)/.107));
function sword(S,O,e,u,weight,reach=0){
  const n=cross(e,u),P=(z,w,h)=>[...V(O,e,z),w,h??w];
  sweep(S,[P(-.096,.003),P(-.093,.012),P(-.086,.0195),P(-.076,.0215),P(-.066,.0195),P(-.058,.014),P(-.054,.0165)],
    {n:10,up:n,color:(p,a,v)=>lit(C.gold,.78+.34*sin(PI*v)),weight});
  sweep(S,Array.from({length:9},(_,i)=>P(-.055+.107*i/8,gripRadius(-.055+.107*i/8))),
    {n:10,up:n,color:(p,a,v)=>lit(C.grip,.8+.3*max(0,cos(7*TAU*v+a))),weight,caps:false});
  sweep(S,[P(.05,.02,.0165),P(.054,.03,.019),P(.064,.03,.019),P(GUARD,.024,.014)],{n:8,up:n,color:C.gold,weight});
  for(const s of [-1,1])sweep(S,[[...V(V(O,e,.059),u,s*.024),.0085],[...V(V(O,e,.06),u,s*.052),.0075],[...V(V(O,e,.064),u,s*.076),.006],
    [...V(V(O,e,.067),u,s*.088),.0085],[...V(V(O,e,.068),u,s*.096),.003]],{n:6,up:e,color:(p,a,v)=>lit(C.gold,.82+.24*v),weight});
  if(!reach)return;
  sweep(S,[P(GUARD,.026,.0075),P(.086,.0295,.008),P(.2,.0285,.0075),P(.85,.0225,.006),P(1.06,.017,.0045),P(1.15,.008,.003),P(reach,.0006,.0005)],
    {n:4,up:n,color:(p,a)=>lit(C.steel,.8+.2*abs(cos(a))),weight});
  sweep(S,[P(.1,.007,.0084),P(.4,.0062,.0079),P(.72,.004,.0068)],{n:4,up:n,color:C.fuller,weight});
}
// A ring of wire: belt buckle, strap rings.
function hoop(S,[x,y,z],R,r,color,weight,turn=0){
  S.grid(14,6,(u,v)=>{
    const a=TAU*u,b=TAU*v,k=R+r*cos(b),q=k*cos(a);
    return [[x+q*cos(turn)+r*sin(b)*sin(turn),y+k*sin(a),z-q*sin(turn)+r*sin(b)*cos(turn)],lit(color,.82+.26*max(0,cos(b))),weight];
  },true);
}

// Drawn, the hilt lies in the closed right hand along its Z axis at `at`
// (metres from the wrist). The fingers close on the measured 17–19 mm grip:
// [first knuckle, second knuckle] in radians, fitted by work/N2b/tools/fit-grip.mjs.
export const hold={at:[.02,-.076],Index:[.14,1.4],Middle:[.24,1.38],Ring:[.14,1.44],Little:[.02,1.44],
  Thumb:[[.095,.566,.828],[1.048,-.14,.309]]};
const FINGERS=['Index','Middle','Ring','Little','Thumb'];
const DOWN=new T.Vector3(0,-1,0),dir=new T.Vector3(),up=new T.Vector3(),across=new T.Vector3(),aim=new T.Quaternion(),frame=new T.Matrix4(),swing=new T.Quaternion(),down=new T.Vector3();
const PIVOT=new T.Vector3(M[0],M[1]-.9,M[2]),HILT=new T.Vector3(.2,.1,-.185),BACK=new T.Vector3(...unit(cross(E,[0,0,-1])));

export const oak={
  face,
  joints({bone,limbs,hips,chest}){
    bone(hips,'Scabbard',M[0],M[1]-.9,M[2]);
    for(const side of ['Right','Left'])for(const half of ['Cape','CapeBack'])bone(chest,side+half,side==='Left'?.212:-.212,.132,0);
    bone(limbs[0].hand.children.find(b=>b.name==='socket_weapon_r'),'DrawnSword',0,0,0);
  },
  build(add){
    let S=part(add,'Skin');
    loft(S,[[1.395,.054,.054,-.004],[1.45,.049,.05,.002],[1.49,.048,.05,.006],[1.53,.045,.048,.004]],{n:12,color:lit(C.skin,.92),
      weight:p=>p[1]>1.47?rig.pair('Neck','Head',ease(1.475,1.5,p[1])):rig.pair('Chest','Neck',ease(1.4,1.44,p[1]))});
    S.done();
    gloves(add,{tone:glove(C.glove,tint(C.glove,'#3b2219',.6)),girth:1.08,name:'Gloves'});

    S=part(add,'Tunic');
    loft(S,body,{n:24,fine:2,weight:trunk,color:(p,a)=>lit(C.navy,.88+.12*cos(a))});
    // Tails to the top of the thigh, open at each side, piped in gold.
    loft(S,tails,{n:32,fine:2,weight:tailWeight,color:C.navy,warp:(p,a,v)=>{
      const vent=bell(abs(a)-PI/2,.06)*(1-v)**2;
      return .9+.1*cos(8*a)*(1-v)-.5*vent;
    }});
    loft(S,onTails([.792,.806],.003),{n:32,color:C.gold,weight:tailWeight});
    for(const s of [-1,1]){
      loft(S,onTails([.806,.9,1.02],.0035),{n:1,arc:[s*.27-.02,s*.27+.02],color:C.gold,weight:tailWeight});
      loft(S,[1.075,1.16,1.25,1.31].map(y=>{const r=at(body,y);return [y,r[1]+.003,r[2]+.003,r[3]]}),{n:1,arc:[s*.17-.016,s*.17+.016],color:C.gold,weight:trunk});
    }
    // Standing collar.
    const neck=p=>rig.pair('Chest','Neck',ease(1.42,1.47,p[1]));
    loft(S,[[1.425,.074,.07,0],[1.452,.063,.063,.002],[1.476,.059,.061,.004]],{n:16,color:(p,a)=>lit(C.deep,.95+.1*cos(a)),weight:neck});
    loft(S,[[1.473,.0605,.0625,.004],[1.482,.06,.062,.004],[1.48,.054,.056,.004]],{n:16,color:C.gold,weight:neck});
    for(const s of [-1,1]){
      const lower=armWeight(s),side=s<0?'Right':'Left',r=y=>at(sleeve,y)[1];
      const w=p=>{const t=ease(1.27,1.33,p[1]);return t<=0?lower(p):{[side+'Arm']:1-t,[side+'Cape']:t/2,[side+'CapeBack']:t/2}};
      // Under the capelet the sleeve stops short on the outside, so a raised arm
      // has nothing to push through the cloth that stays on the shoulder.
      loft(S,onArm(s,sleeve),{n:14,fine:2,color:(p,a)=>lit(C.navy,.86+.14*cos(a)),weight:w,warp:(p,a)=>{p[1]=min(p[1],mix(1.34,1.27,ease(-.8,0,s*sin(a))))}});
      // Piping down the outside of the sleeve, then a cuff between two gold bands.
      sweep(S,[1.35,1.25,1.15,1.104,1.03,.985].map(y=>[armX(s,y)+s*(r(y)+.0012),y,armZ(y),.0028,.0016]),{n:4,up:[0,0,1],color:C.gold,weight:w,caps:false});
      loft(S,onArm(s,[[.906,.043,.046],[.914,.0475,.0505],[.972,.048,.051],[.98,.0445,.0475]]),{n:14,color:(p,a)=>lit(C.deep,.95+.12*cos(a)),weight:w});
      for(const y of [.92,.962])loft(S,onArm(s,[[y,.0486,.0516],[y+.008,.0486,.0516]]),{n:14,color:C.gold,weight:w});
      stud(S,[armX(s,.943)+s*.0485,.943,armZ(.943)],.0055,C.gold,s<0?'RightForeArm':'LeftForeArm');
      // The glove runs up into the cuff and bends with the wrist.
      loft(S,onArm(s,[[.872,.0172,.0252],[.886,.019,.0262],[.902,.022,.0275],[.932,.026,.03]]),{n:12,color:(p,a)=>lit(C.glove,.82+.14*cos(a)),weight:lower});
    }
    S.done();

    S=part(add,'Harness');
    // Two straps down the chest to the belt, buckled above it; behind they meet at the ring.
    const strap=(p,a,v)=>lit(C.strap,abs(sin(a))>.8?.74:.96);
    for(const s of [-1,1]){
      sweep(S,[[.094,1.34],[.086,1.3],[.074,1.22],[.062,1.14],[.053,1.08],[.05,1.05]].map(([x,y])=>[s*x,y,chest(x,y,.0065),.013,.0045]),
        {n:6,fine:2,up:[0,0,1],color:strap,weight:trunk});
      box(S,[s*.057,1.108,chest(.057,1.108,.011)],[.017,.012,.004],{color:C.gold,weight:'Spine'});
      sweep(S,[[.1,1.35],[.09,1.3],[.07,1.21],[.046,1.13],[.022,1.075],[.014,1.05]].map(([x,y])=>[s*x,y,-chest(x,y,.0065)+2*at(body,y)[3],.013,.0045]),
        {n:6,fine:2,up:[0,0,1],color:strap,weight:trunk});
    }
    S.done();

    S=part(add,'Belt');
    loft(S,[[1.018,.1525,.1215],[1.02,.1545,.1235],[1.07,.146,.1155],[1.072,.144,.1135]],{n:28,color:(p,a)=>lit(C.leather,.86+.14*cos(a)),weight:'Hips'});
    for(const y of [1.024,1.066])loft(S,[[y-.0012,.1535,.1228],[y+.0012,.153,.1222]].map(([h,rx,rz])=>[h,mix(rx,.146,(h-1.02)/.05)+.001,mix(rz,.1155,(h-1.02)/.05)+.001]),
      {n:28,color:lit(C.strap,.7),weight:'Hips'});
    hoop(S,[0,1.045,.1265],.026,.006,C.gold,'Hips');
    box(S,[0,1.045,.1255],[.004,.024,.004],{color:C.gold,weight:'Hips'});
    hoop(S,[0,1.045,-.1265],.022,.0055,C.gold,'Hips');
    for(const s of [-1,1])stud(S,[s*.092,1.045,.1195*sqrt(1-(.092/.15)**2)+.002],.006,C.gold,'Hips');
    S.done();

    S=part(add,'Mantle');
    S.grid(48,10,(u,v)=>{const a=(2*u-1)*PI;return [cape(a,v),lit(C.navy,.84+.1*cos(9*a)*(1-v)+.12*v),capeWeight(a,v)]},true);
    S.grid(48,1,(u,v)=>{const a=(2*u-1)*PI;return [cape(a,.055*v-.004,.003),C.gold,capeWeight(a,0)]},true);
    // Laurel swag between two stones in gold bezels.
    const swag=a=>.24+8*a*a;
    sweep(S,Array.from({length:9},(_,i)=>{const a=-.17+.0425*i;return [...cape(a,swag(a),.003),.0024,.0012]}),{n:4,up:[0,0,1],color:C.gold,weight:'Chest',caps:false});
    for(const s of [-1,1])for(const a of [.04,.085,.13]){
      const p=cape(s*a,swag(a),.004),q=cape(s*(a+.035),swag(a)+.1,.004),m=p.map((x,i)=>(x+q[i])/2);
      sweep(S,[[...p,.001],[...m,.0058,.0014],[...q,.001]],{n:4,up:[0,0,1],color:lit(C.gold,1.08),weight:'Chest'});
    }
    ball(S,cape(0,.13,.004),[.0075,.01,.003],{n:4,l:2,color:lit(C.gold,1.1),weight:'Chest'});
    for(const s of [-1,1])gem(S,cape(s*.245,.42,.004),[.015,.019],C.gold,C.teal,'Chest');
    S.done();

    S=part(add,'Scarf');
    // Folded wide on the shoulders, a point of cloth behind, knotted on his right.
    // The outer half lies on the capelet and rides with it, the inner half
    // rolls up to the neck.
    const rim=a=>.89-.05*max(0,-cos(a))**3-.06*max(0,cos(a))**2,roll=[[.5,1.452,.142,.09,.004],[.75,1.476,.1,.087,.008],[1,1.474,.064,.066,.008]];
    S.grid(24,8,(u,w)=>{
      const a=(2*u-1)*PI,shade=lit(C.yellow,.9+.1*cos(5*a+9*w));
      if(w<.5){const t=2*w,v=mix(rim(a),.93,t);return [cape(a,v,.004+.03*sin(PI*t)),shade,capeWeight(a,v)]}
      const [,y,rx,rz,cz]=at(roll,w);
      // Lower under the chin, which comes down when he looks along a cut.
      return [[rx*sin(a),y-.05*(w-.5)*max(0,cos(a))**2,cz+rz*cos(a)],shade,rig.pair('Chest','Neck',ease(1.44,1.5,y))];
    },true);
    S.done();

    // The knot sits on his right collarbone.
    S=part(add,'Knot');
    const KNOT=cape(-.4,.76,.016);
    ball(S,KNOT,[.027,.024,.022],{n:10,l:6,color:(p,a,v)=>lit(C.yellow,.86+.2*v),weight:'Chest'});
    // Two ends fall over the capelet, the outer one longer.
    for(const [a0,a1,v0,w,turn] of [[-.41,-.5,-.2,.033,.5],[-.37,-.38,-.06,.029,-.4]]){
      const path=[[...KNOT,.012,.007]];
      for(let i=1;i<=4;i++){const t=i/4,p=cape(mix(a0,a1,t),max(0,mix(.62,v0,t)),.009+.006*sin(PI*t));p[1]+=.25*min(0,mix(.62,v0,t));path.push([...p,i<4?w*(.6+.4*t):w*.5,.0035])}
      sweep(S,path,{n:6,fine:2,up:[sin(turn),0,cos(turn)],color:(p,a,v)=>lit(C.yellow,.82+.16*cos(a)+.1*v),weight:(p,a,v)=>capeWeight(mix(a0,a1,v),max(0,mix(.6,v0,v)))});
    }
    sweep(S,[[...KNOT,.01,.006],[KNOT[0]-.03,KNOT[1]+.016,KNOT[2]-.012,.016,.004],[KNOT[0]-.05,KNOT[1]+.006,KNOT[2]-.03,.006,.003]],
      {n:6,up:[0,0,1],color:lit(C.yellow,1.05),weight:'Chest'});
    S.done();

    S=part(add,'Legs');
    hose(S,{color:C.deep,slack:.05});
    boots(S,{leather:C.leather,sole:C.sole,trim:C.gold,top:.45,fold:.09,strap:true,girth:1.1});
    // Laced up the front of the shaft through brass eyelets.
    for(const s of [-1,1]){
      const x=s*.093,front=y=>mix(.0575,.0645,clip((y-.16)/.2)),w=s<0?'RightLeg':'LeftLeg';
      for(let i=0;i<5;i++){
        const y=.168+.037*i;
        for(const k of [-1,1])sweep(S,[[x-k*.017,y,front(y)-.004,.0022],[x,y+.0185,front(y+.0185)+.0012,.0022],[x+k*.017,y+.037,front(y+.037)-.004,.0022]],
          {n:4,color:lit(C.strap,.62),weight:w,caps:false});
        for(const k of [-1,1])ball(S,[x+k*.018,y,front(y)-.0045],[.0042,.0042,.003],{n:5,l:3,color:C.gold,weight:w});
      }
    }
    S.done();

    S=part(add,'Scabbard');
    const Q=(t,w,h)=>[...V(M,E,t),w,h];
    sweep(S,[Q(0,.0265,.0145),Q(.012,.028,.0155),Q(.05,.0275,.015),Q(.055,.0245,.0125)],{n:10,up:THIN,color:(p,a,v)=>lit(C.gold,.84+.2*v),weight:'Scabbard'});
    sweep(S,[Q(.055,.0245,.0125),Q(.2,.0235,.012),Q(LONG-.09,.02,.0105)],{n:10,fine:2,up:THIN,color:(p,a)=>lit(C.grip,1.25+.3*abs(cos(a))),weight:'Scabbard',caps:false});
    sweep(S,[Q(.16,.0246,.013),Q(.172,.0246,.013)],{n:10,up:THIN,color:C.gold,weight:'Scabbard',caps:false});
    sweep(S,[Q(LONG-.092,.0215,.0115),Q(LONG-.05,.018,.01),Q(LONG-.016,.0095,.006),Q(LONG,.0035,.003)],{n:10,fine:2,up:THIN,color:(p,a,v)=>lit(C.gold,.8+.25*v),weight:'Scabbard'});
    ball(S,V(M,E,LONG+.003),[.006,.006,.006],{n:6,l:4,color:C.gold,weight:'Scabbard'});
    // Two hangers from the belt behind: fixed above, carried by the scabbard below.
    for(const [from,t] of [[[.05,1.022,-.1145],.03],[[0,1.022,-.124],.166]]){
      const to=V(V(M,E,t),THIN,-.014),hang=(p)=>{const k=clip((from[1]-p[1])/(from[1]-to[1]));return k<.02?'Hips':k>.98?'Scabbard':{Hips:1-k,Scabbard:k}};
      sweep(S,[[...from,.009,.003],[...V(from,V(to,from,-1),.5),.009,.003],[...to,.009,.003]],{n:4,up:[0,0,1],color:lit(C.strap,.9),weight:hang});
    }
    S.done();
    // The hilt shows at the scabbard while sheathed, and in the hand when drawn.
    S=part(add,'Hilt');sword(S,V(M,E,-GUARD),E,WIDE,'SheathedGrip');S.done();
    S=part(add,'Sword');sword(S,SOCKET,[0,0,1],[0,1,0],'DrawnSword',REACH);S.done();

    const K=skullOf(face);
    head(add,K);
    const line=a=>{const t=abs(a)/PI;return t<.28?174:t<.42?mix(174,140,ease(.28,.42,t)):t<.56?mix(140,106,ease(.42,.56,t)):mix(106,38,ease(.56,.72,t))};
    cap(add,K,{color:lit(C.hair,.84),line,lift:6,n:32,l:8});
    const w5=(a,ws,ts)=>a.map((p,i)=>[...p,ws[i],ts?.[i]??ws[i]*.42]);
    const light=tint(C.hair,'#7a5138',.3);
    // Tousled: a fringe to the brows, tufts on the crown, short locks that stop above the ears.
    sheaf(add,K,'Fringe',9,w5([[-52,210,4],[-48,188,10],[-41,161,13],[-34,136,10.5],[-30,118,8]],[10,14,13,9,1],[3,4.6,4.2,3.2,.8]),
      w5([[52,210,4],[46,188,10],[34,161,13],[25,138,10.5],[19,121,8]],[10,14,13,9,1],[3,4.6,4.2,3.2,.8]),{color:light,jitter:7});
    sheaf(add,K,'Crown',9,w5([[-150,226,4],[-128,214,13],[-112,196,19],[-102,178,18]],[11,15,12,1.2],[3.2,4.6,3.8,.8]),
      w5([[150,226,4],[128,214,13],[112,196,19],[102,178,18]],[11,15,12,1.2],[3.2,4.6,3.8,.8]),{color:lit(C.hair,1.06),jitter:6});
    for(const s of [-1,1]){
      const m=rows=>rows.map(([a,...r])=>[s*a,...r]);
      sheaf(add,K,s<0?'TempleRight':'TempleLeft',2,m(w5([[58,172,3],[64,142,7],[67,114,8.5],[68,94,6.5]],[6,8,6,.8])),
        m(w5([[68,174,3],[73,144,7.5],[76,118,9],[77,101,6.5]],[6,8,6,.8])),{color:light});
      sheaf(add,K,s<0?'SideRight':'SideLeft',5,m(w5([[84,190,4],[86,160,11],[88,132,15],[90,111,18]],[11,14,12,1.2])),
        m(w5([[130,190,4],[130,152,11],[131,116,15],[133,88,19]],[11,14,12,1.2])),{color:C.hair,jitter:6});
    }
    sheaf(add,K,'Back',7,w5([[142,192,4],[142,150,10],[142,106,13],[142,70,16],[142,46,22]],[13,17,18,13,1.5]),
      w5([[218,192,4],[218,150,10],[218,106,13],[218,70,16],[218,46,22]],[13,17,18,13,1.5]),{color:lit(C.hair,.92),jitter:8});
    // Laurel pin over his left temple.
    S=part(add,'Leaf');
    for(const [a0,y0,a1,y1] of [[52,150,40,166],[56,152,52,172],[60,152,64,172],[64,150,76,166],[58,148,58,136]]){
      const p=K.surf(a0*RAD,y0,13),q=K.surf(a1*RAD,y1,15),m=p.map((v,i)=>(v+q[i])/2);
      sweep(S,[[...p,.0012],[...m,.0068,.0016],[...q,.001]],{n:4,color:(x,a,v)=>lit(C.gold,.9+.3*v),weight:'Head',up:[sin(a0*RAD),0,cos(a0*RAD)]});
    }
    stud(S,K.surf(58*RAD,150,14),.0045,C.gold,'Head');
    S.done();
  },
  // The sculpted sword stands in for the original blade mesh, which stays the
  // flag the actor sets: shown in the hand exactly while that blade is visible.
  fit({root,skeleton,skin,body}){
    const blade=root.children.find(m=>m.isSkinnedMesh&&m!==skin&&m!==body),joint=name=>skeleton.getBoneByName(name);
    const hand=joint('RightHand'),socket=joint('socket_weapon_r'),drawn=joint('DrawnSword');
    blade.removeFromParent();
    drawn.updateMatrixWorld=function(force){
      this.scale.setScalar(blade.visible?1:.00001);
      T.Bone.prototype.updateMatrixWorld.call(this,force);
    };
    // Lay the fist along the hilt and cancel the turn on the socket, so the
    // blade keeps the heading the actor gave it. Of the fists that fit, take
    // the one most in line with the forearm: the wrist then bends a right
    // angle at most. Sheathed, the socket goes home.
    hand.updateMatrixWorld=function(force){
      socket.position.set(-.003,-.061,.026);
      if(blade.visible){
        aim.copy(this.quaternion).multiply(socket.quaternion).normalize();
        dir.set(0,0,1).applyQuaternion(aim);
        if(abs(dir.y)<.9999)up.set(0,1,0).addScaledVector(dir,-dir.y).normalize();
        else up.crossVectors(dir,across.set(1,0,0).addScaledVector(dir,-dir.x).normalize());
        this.quaternion.setFromRotationMatrix(frame.makeBasis(across.crossVectors(up,dir),up,dir));
        socket.quaternion.copy(this.quaternion).invert().multiply(aim).normalize();
        socket.position.set(hold.at[0],hold.at[1],0);
      }
      T.Bone.prototype.updateMatrixWorld.call(this,force);
    };
    // The capelet and the sleeve top under it follow where the upper arm
    // points and ignore how it rolls: a rolled arm would wind the cloth up.
    // The front half stays down when the arm goes back, the back half when it
    // goes forward, as cloth lifts only where the arm pushes it.
    for(const side of ['Right','Left']){
      const shoulder=joint(side+'Shoulder'),arm=joint(side+'Arm');
      for(const [half,way] of [['Cape',1],['CapeBack',-1]])joint(side+half).updateMatrixWorld=function(force){
        aim.copy(shoulder.quaternion).multiply(arm.quaternion);
        dir.set(0,-1,0).applyQuaternion(aim);
        // Across the chest the inner rim is tethered to the collar. Lift the
        // front panel over the elbow, keeping its hem and the trailing panel
        // outside the shoulder instead of dragging them in with the fist.
        const sideSign=side==='Left'?1:-1;
        const crossBody=max(0,-sideSign*dir.x)*ease(.5,.91,dir.z);
        dir.x+=sideSign*crossBody;
        if(way>0)dir.y+=.75*crossBody;
        dir.y-=.5*max(0,-way*dir.z);dir.z=way*max(0,way*dir.z);
        this.quaternion.setFromUnitVectors(DOWN,dir.normalize());
        this.position.copy(arm.position).applyQuaternion(shoulder.quaternion).add(shoulder.position);
        T.Bone.prototype.updateMatrixWorld.call(this,force);
      };
    }
    hand.userData.oak={blade,scabbard:joint('Scabbard'),hilt:joint('SheathedGrip'),digits:FINGERS.map(n=>[joint('Right'+n+'1'),joint('Right'+n+'2')])};
  },
  // Right hand on the sword, or open to hail; the left stays open.
  hands({fingers,t,gesture,walk,state,limbs}){
    const {blade,scabbard,hilt,digits}=limbs[0].hand.userData.oak,armed=blade.visible;
    fingers({time:t,shield:false,weapon:false,left:{open:.42+.2*walk,grip:.06},right:{open:gesture,grip:.16*(1-gesture)}});
    if(armed)digits.forEach(([root,tip],i)=>{
      const h=hold[FINGERS[i]];
      if(i<4){root.rotation.set(0,0,h[0]);tip.rotation.set(0,0,h[1])}
      else{root.rotation.set(...h[0],'ZXY');tip.rotation.set(...h[1],'XZY')}
    });
    // Show the palm to whoever he hails.
    limbs[0].hand.rotation.y+=1.2*gesture;
    // A leg coming back pushes the scabbard out behind it, hilt and all.
    let push=0;
    for(const {thigh,s} of limbs)push=max(push,(s<0?1:.35)*-down.set(0,-1,0).applyQuaternion(thigh.quaternion).z);
    swing.setFromAxisAngle(BACK,.9*max(0,push));
    scabbard.quaternion.copy(swing);
    hilt.quaternion.copy(swing);
    hilt.position.copy(HILT).sub(PIVOT).applyQuaternion(swing).add(PIVOT);
  }
};
