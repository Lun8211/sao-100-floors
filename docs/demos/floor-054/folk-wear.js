// MIT · ai_assisted: true · human_reviewed: true
// Garment pieces shared by the residents' pattern sheets. Bind pose, metres.
import {loft,sweep,ball,box,rig,lit,tint,clip,mix,ease,TAU} from './folk-form.js';
const {sin,cos,abs,max,PI}=Math;

// Centre line of the hanging arm: shoulder .212, elbow .237, wrist .258.
export const armX=(s,y)=>s*(y>1.104?mix(.237,.212,clip((y-1.104)/.273)):mix(.258,.237,clip((y-.868)/.236)));
export const armZ=y=>y<1.104?mix(.035,0,clip((y-.868)/.236)):0;
// Rows for one arm: [y, x radius, z radius] become sections on its centre line.
export const onArm=(s,rows)=>rows.map(([y,rx,rz,dz=0,dx=0])=>[y,rx,rz,armZ(y)+dz,armX(s,y)+s*dx]);
export const armWeight=s=>p=>rig.arm(s,p[1]);
export const legWeight=s=>p=>rig.leg(s,p[1]);
export const trunk=p=>rig.torso(p[1]);
// Gathered cloth: `k` ribs around the ring, deeper towards `peak`.
export const gather=(k,depth=.03,phase=0)=>(p,a,v,row,cx=0,cz=0)=>{
  const fold=cos(k*a+phase);
  p[0]=cx+(p[0]-cx)*(1+depth*fold);p[2]=cz+(p[2]-cz)*(1+depth*fold);
  return .93+.07*fold;
};

// Leggings or trousers with a seat. `slack` loosens the cut.
export function hose(S,{color,slack=0,seat=1,top=.96}){
  for(const s of [-1,1]){
    const x=s*.093,k=1+slack;
    loft(S,[[.3,.048*k,.052*k,-.004,x],[.42,.05*k,.056*k,.008,x],[.491,.055*k,.058*k,.016,x],[.56,.058*k,.064*k,.016,x],
      [.72,.071*k,.077*k,.008,x],[.86,.078*k,.085*k,.002,x*.97],[.93,.074*k,.086*k,0,x*.9],[top,.062*k,.078*k,0,x*.85]],
      {n:14,fine:2,color:(p,a)=>lit(color,.9+.1*cos(a)-(slack?.06*max(0,cos(5*a+p[1]*40)):0)),weight:legWeight(s)});
  }
  if(seat)loft(S,[[.86,.142*seat,.108],[.93,.15*seat,.114],[1,.145*seat,.108],[1.05,.13*seat,.1]],{n:18,color:lit(color,.9),weight:'Hips',top:true});
}
// Boots from the sole up. `top` is the height of the shaft, `fold` the depth
// of a turned cuff. The toe stays inside the footprint the walk solver plants.
export function boots(S,{leather,sole,trim,top=.38,fold=.05,strap=false,stud=false,girth=1}){
  for(const s of [-1,1]){
    const x=s*.093,w=legWeight(s),g=girth;
    // Narrow heel, rounder toe.
    const last=(p,a,v,j,h=.0)=>{p[0]=x+(p[0]-x)*mix(.8,1,ease(-1,.25,cos(a)))};
    loft(S,[[.002,.047*g,.128,.05,x],[.02,.05*g,.134,.05,x]],{n:16,color:sole,weight:s<0?'RightFoot':'LeftFoot',bottom:true,warp:last});
    // The vamp falls from the instep to a low toe.
    loft(S,[[.02,.05*g,.132,.05,x],[.045,.051*g,.13,.048,x],[.075,.05*g,.108,.034,x],[.1,.047*g,.08,.016,x],[.125,.046*g,.064,.004,x],[.16,.047*g,.058,-.002,x]],
      {n:16,fine:2,color:(p,a)=>lit(leather,.88+.12*cos(a)),weight:w,warp:(p,a)=>{
        last(p,a);const toe=ease(.15,.95,cos(a));p[1]=.02+(p[1]-.02)*(1-.52*toe*clip((.16-p[1])/.1));
      }});
    loft(S,[[.16,.047*g,.058,-.002,x],[.22,.051*g,.06,-.006,x],[.3,.057*g,.066,-.008,x],[top-.02,.06*g,.069,-.006,x],[top,.061*g,.07,-.004,x],[top-.006,.052*g,.06,-.004,x]],
      {n:16,fine:2,color:(p,a)=>lit(leather,.86+.14*cos(a)+.05*sin(p[1]*70)),weight:w});
    if(fold)loft(S,[[top-fold,.066*g,.075,-.005,x],[top-fold+.006,.068*g,.077,-.005,x],[top,.066*g,.075,-.004,x],[top+.006,.061*g,.07,-.004,x]],
      {n:16,color:(p,a)=>lit(tint(leather,'#ffe2b0',.16),.9+.1*cos(a)),weight:w});
    loft(S,[[.002,.043*g,.046,-.04,x],[.034,.045*g,.048,-.04,x]],{n:10,color:lit(sole,.85),weight:s<0?'RightFoot':'LeftFoot',bottom:true});
    if(strap){
      loft(S,[[.118,.05*g,.07,.006,x],[.14,.05*g,.066,.002,x]],{n:14,color:lit(leather,.72),weight:w});
      ball(S,[x+s*.05*g,.13,.012],[.006,.012,.012],{n:6,l:4,color:trim,weight:s<0?'RightFoot':'LeftFoot'});
    }
    if(stud)ball(S,[x+s*.064*g,top-fold*.45,.004],[.006,.011,.011],{n:6,l:4,color:trim,weight:s<0?'RightLeg':'LeftLeg'});
  }
}
// A domed button or rivet.
export const stud=(S,at,r,color,weight)=>ball(S,at,[r,r,r*.6],{n:8,l:4,color:(p,a,v)=>lit(color,.8+.5*v),weight});
// An oval cabochon in a bezel, facing +Z.
export function gem(S,[x,y,z],[w,h],bezel,stone,weight){
  ball(S,[x,y,z],[w,h,.006],{n:12,l:4,color:bezel,weight});
  ball(S,[x,y,z+.004],[w*.68,h*.7,.008],{n:12,l:5,color:(p,a,v)=>tint(stone,'#fff2c4',.7*max(0,sin(a+.6))*v*v),weight});
}
// A belt pouch with a flap and a stud. `turn` faces it away from +Z.
export function pouch(S,[x,y,z],[w,h,d],leather,trim,weight,turn=0){
  const c=cos(turn),s=sin(turn);
  box(S,[x,y,z],[w,h,d],{color:leather,weight,turn});
  box(S,[x+s*d*.9,y+h*.45,z+c*d*.9],[w*1.04,h*.5,d*.35],{color:lit(leather,.8),weight,turn});
  stud(S,[x+s*d*1.5,y+h*.05,z+c*d*1.5],.008,trim,weight);
}
// Half of the shared cape that Hemo and Baicen each keep, with the broken
// star at its edge. It collapses on the HalfShawl joint when not worn.
export function halfShawl(S,{cloth='#743556',gold='#e0ae52',ivory='#f4dfb3',turn=1}){
  const drop=(p,a)=>{p[1]-=.132*max(0,cos(a))**4+.034*sin(7*a);return .88+.12*cos(9*a)};
  loft(S,[[1.268,.331,.222],[1.31,.328,.216],[1.358,.32,.207],[1.427,.213,.173],[1.474,.108,.106]],{n:40,fine:2,color:cloth,weight:'HalfShawl',warp:drop});
  loft(S,[[1.27,.334,.225],[1.282,.334,.225]],{n:40,color:gold,weight:'HalfShawl',warp:drop});
  for(const side of [-1,1])sweep(S,[[0,1.265,.228,.004],[.076*turn,1.26+.065*side,.214,.019,.007],[.14*turn,1.274+.04*side,.2,.002]],{n:6,color:ivory,weight:'HalfShawl'});
  ball(S,[0,1.322,.212],[.028,.034,.015],{n:10,l:5,color:gold,weight:'HalfShawl'});
}
export {PI,TAU,abs};
