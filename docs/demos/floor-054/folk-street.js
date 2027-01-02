// MIT · ai_assisted: true · human_reviewed: true
// The eight visitors of the welcome street, `guest.look` 0 to 7, after the 2027
// ensemble sheets. One cutter makes every figure from a short order: face,
// hair, a top with its sleeves, a capelet, skirt tiers or trousers, boots.
// Crowd figures stay under 10,000 triangles; the flower crown is the street's
// own (welcome.js) and is never sewn into the hair.
import {part,loft,sweep,ball,rig,lit,tint,clip,mix,ease,at,TAU} from './folk-form.js';
import {hands,bare} from './folk-hands.js';
import {skullOf,head,dots} from './folk-head.js';
import {lock} from './folk-hair.js';
import {gem,onArm,armWeight,legWeight,trunk} from './folk-wear.js';
const {sin,cos,PI,abs,max,min,floor,sqrt}=Math,RAD=PI/180;

export const GOLD='#e0ae52',CREAM='#f1e3c6',BOOT='#9a5a3c',SOLE='#4a3026',JADE='#35a79c',BELT='#7a4630';
// [y, x radius, z radius, centre z] from the waist to the neck.
const TORSO={
  woman:[[1.10,.112,.09,0],[1.16,.116,.094,.002],[1.22,.128,.102,.006],[1.285,.14,.11,.011],[1.34,.147,.104,.006],
    [1.385,.146,.088,0],[1.415,.116,.074,-.002],[1.44,.078,.064,-.002],[1.452,.058,.056,0]],
  man:[[1.04,.136,.106,0],[1.1,.132,.102,0],[1.18,.136,.105,.002],[1.26,.154,.113,.005],[1.34,.166,.109,.004],
    [1.39,.16,.09,0],[1.42,.118,.075,-.002],[1.445,.078,.064,-.002],[1.455,.058,.056,0]]
};
// A soft face to start every sheet from; each order overrides what tells it apart.
const FACE={height:.238,chin:1.468,wide:1.02,jaw:1.03,chinWide:1.25,flat:.62,cheek:2.4,socket:1.9,ridge:.4,rosy:.3,columns:26,detail:8,
  blush:'#e89684',lash:'#33201f',
  eye:{x:36.5,y:93,w:18.6,up:13,down:7.2,tilt:.05,peak:.46,full:.74,iris:9.9,color:'#7a5a35',glow:'#f0d9a0',lash:2.1,wing:.14,flick:.5},
  brow:{inner:[16,112],arch:[36,116.5],tail:[55,111],thick:1.5},
  nose:{root:96,tip:66,out:6.4,wide:6.2,drop:6},
  mouth:{y:44.5,w:12.5,curl:1,color:'#cf6a60',tone:.42},
  ear:{y:82}};
export const merge=(a,b)=>{const o={...a};for(const k in b)o[k]=b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&typeof a[k]==='object'?merge(a[k],b[k]):b[k];return o};
export const faceOf=(skin,hair,over={})=>merge(merge(FACE,{skin,scalp:hair,brow:{color:tint(hair,'#2a1c1c',.35)}}),over);
// Stations for folk-hair's lock: points [heading°, height, lift] with widths and thicknesses.
export const strand=(points,widths,thick)=>points.map((p,i)=>[...p,widths[i]??widths.at(-1),thick?.[i]??(widths[i]??widths.at(-1))*.55]);
// A row of crowd locks between two strands; odd ones end `jitter` mm lower. `rise` lifts all but the buried roots over the shell.
export function locks(add,K,name,count,from,to,{color,jitter=0,floor=84,n=5,glow=1,rise=0}={}){
  const S=part(add,name);
  for(let i=0;i<count;i++){
    const t=count>1?i/(count-1):0;
    lock(S,K,from.map((a,j)=>a.map((x,k)=>mix(x,to[j][k]??x,t)-(k===1&&j===from.length-1&&i%2?jitter:0)+(k===2&&j?rise:0))),{color,n,fine:1,floor,glow});
  }
  S.done();
}
// Rings around the head's own axis, in workshop mm: [y, x radius, z radius, centre z, centre x].
export function turned(S,K,rows,{n=14,color,top=false,bottom=false,lean=0,tip=0,warp}={}){
  const l=rows.length-1,start=S.grid(n,l,(u,v,i,j)=>{
    const [y,rx,rz,cz=-9,cx=0]=rows[j],a=TAU*u,q=[cx+rx*sin(a),y,cz+rz*cos(a)];
    // `lean` rolls the piece to one side and `tip` raises its front, as a hat is worn.
    q[1]+=lean*q[0]+tip*(q[2]+9);
    const glow=warp?.(q,a,v,j)??1;
    return [K.P(...q),lit(typeof color==='function'?color(q,a,v):color,glow),'Head'];
  },true);
  for(const [on,j] of [[bottom,0],[top,l]])if(on){const [y,,,cz=-9,cx=0]=rows[j];S.cap(start+j*n,n,K.P(cx,y+lean*cx+tip*(cz+9),cz),typeof color==='function'?color([cx,y,cz],0,j/l):color,'Head')}
}
// A band lying on the skull at height `y`: headbands and hat bands.
export function band(S,K,y,{color,lift=3.5,w=5,n=20,tilt=0}){
  const path=[];
  for(let i=0;i<n;i++){const a=TAU*i/n-PI;path.push([...K.surf(a,y+tilt*cos(a),lift),w*K.unit*.45,w*K.unit])}
  path.push(path[0]);
  sweep(S,path,{n:4,color,weight:'Head',up:[0,1,0],caps:false});
}
// A small flower: a bright centre in a ring of petals, facing out from the skull.
export function flower(S,K,a,y,lift,r,petal,heart='#f6d77a'){
  const c=K.surf(a*RAD,y,lift),u=r*K.unit;
  ball(S,c,[u,u,u],{n:10,l:4,color:(p,q,v)=>lit(petal,.72+.4*abs(cos(2.5*q))),weight:'Head'});
  ball(S,K.surf(a*RAD,y,lift+r*.7),[u*.42,u*.42,u*.42],{n:5,l:2,color:heart,weight:'Head'});
}
export const leaf=(S,K,a0,y0,a1,y1,lift,color='#5f8f48')=>sweep(S,[[...K.surf(a0*RAD,y0,lift),.0015],[...K.surf((a0+a1)/2*RAD,(y0+y1)/2,lift+3),.0075,.002],
  [...K.surf(a1*RAD,y1,lift+1),.001]],{n:4,color,weight:'Head'});

// How a skirt hangs from the waist: the section at height `y`.
const hang=(top,hem,flare,depth,waist)=>y=>{const k=clip((top-y)/(top-hem))**.75;return [mix(waist[0],flare,k),mix(waist[1],flare*depth,k)]};
// Skirt or tunic tier: [top, hem, x radius at the hem, colour, options].
function tier(S,[top,hem,flare,color,{trim=GOLD,depth=.78,pleats=12,points=0,grip=.8}={}],waist){
  const span=top-hem,r=hang(top,hem,flare,depth,waist),rows=[1,.8,.55,.3,.12,0].map(t=>{const y=top-span*t;return [y,...r(y),0]});
  const weight=(p,a)=>rig.skirt(a,clip((top-p[1])/span),grip);
  const drop=(p,a,v)=>{
    const fold=cos(pleats*a),deep=(1-v)*.022;
    p[0]*=1+deep*fold;p[2]*=1+deep*fold;
    // A pointed front: the hem dips between the legs.
    if(points)p[1]-=points*(1-v)**2*max(0,cos(a))**3;
    return .87+.13*fold*(1-v)+.05*v;
  };
  loft(S,rows,{n:20,weight,color,warp:drop});
  if(trim)loft(S,[hem+.012,hem+.026].map(y=>[y,...r(y).map(v=>v+.003),0]),{n:20,weight,color:trim,warp:(p,a)=>{drop(p,a,0)}});
}
// A waist apron lying on a tier, `half` radians to either side of the front.
// The border is its own strips, so the line stays crisp.
function apron(S,[top,hem,flare,,{depth=.78,grip=.8}={}],waist,{color,trim=GOLD,half=1.05,hem:end=hem+.1}){
  const r=hang(top,hem,flare,depth,waist),weight=(p,a)=>rig.skirt(a,clip((top-p[1])/(top-hem)),grip);
  const rows=(from,off)=>[0,.12,.3,.5,.75,1].map(t=>{const y=mix(from,top,t);return [y,...r(y).map(v=>v+off),0]});
  loft(S,rows(end,.009),{n:14,arc:[-half,half],weight,color});
  if(trim){
    loft(S,[end+.022,end+.034].map(y=>[y,...r(y).map(v=>v+.011),0]),{n:14,arc:[-half+.07,half-.07],weight,color:trim});
    for(const s of [-1,1])loft(S,rows(end+.022,.011),{n:1,arc:[s*(half-.1),s*(half-.07)].sort((a,b)=>a-b),weight,color:trim});
  }
}
// Light boots and what shows of the leg above them.
function legs(S,{hose,from=.4,boot=BOOT,top=.44,cuff=.05,laces=false}){
  for(const s of [-1,1]){
    const x=s*.093,w=legWeight(s),foot=s<0?'RightFoot':'LeftFoot';
    const last=(p,a)=>{p[0]=x+(p[0]-x)*mix(.8,1,ease(-1,.25,cos(a)))};
    if(hose)loft(S,[[from,.047,.051,-.004,x],[.42,.05,.056,.008,x],[.491,.055,.058,.016,x],[.6,.06,.066,.014,x],[.74,.072,.078,.008,x],[.87,.078,.085,.002,x*.97],[.96,.066,.08,0,x*.88]]
      .filter(r=>r[0]>=from),{n:10,color:(p,a)=>lit(hose,.9+.1*cos(a)),weight:w});
    loft(S,[[.002,.047,.128,.05,x],[.02,.05,.134,.05,x]],{n:12,color:SOLE,weight:foot,bottom:true,warp:last});
    loft(S,[[.02,.05,.132,.05,x],[.05,.051,.128,.046,x],[.085,.049,.098,.028,x],[.12,.046,.066,.006,x],[.16,.047,.058,-.002,x]],
      {n:12,color:(p,a)=>lit(boot,.88+.12*cos(a)-(laces?.1*max(0,cos(a))**6:0)),weight:w,warp:(p,a)=>{
        last(p,a);const toe=ease(.15,.95,cos(a));p[1]=.02+(p[1]-.02)*(1-.52*toe*clip((.16-p[1])/.1));
      }});
    loft(S,[[.16,.047,.058,-.002,x],[.24,.053,.062,-.007,x],[.34,.059,.068,-.008,x],[top,.062,.071,-.002,x],[top-.006,.053,.061,-.002,x]],
      {n:12,color:(p,a)=>lit(boot,.86+.14*cos(a)-(laces?.12*max(0,cos(a))**8*(.5+.5*sin(p[1]*190)):0)),weight:w});
    if(cuff)loft(S,[[top-cuff,.067,.076,-.004,x],[top,.068,.077,-.002,x],[top+.006,.062,.071,-.002,x]],{n:12,color:(p,a)=>lit(tint(boot,'#ffe2b0',.16),.9+.1*cos(a)),weight:w});
    loft(S,[[.002,.043,.046,-.04,x],[.034,.045,.048,-.04,x]],{n:8,color:lit(SOLE,.85),weight:foot,bottom:true});
  }
}
// Relaxed crowd hands: the left opens when they talk.
export const ease5=({fingers,t,gesture})=>fingers({time:t,shield:false,weapon:false,left:{open:.2+.6*gesture,grip:.16*(1-gesture)},right:{open:.18,grip:.24}});

// One figure from its order. `o.extra(add,K,h)` adds what only this person wears;
// `h` hands it the cut helpers so pieces lie on the same sections.
export function figure(o){
  const girth=o.girth??1,T0=TORSO[o.torso??'woman'].map(([y,rx,rz,cz])=>[y,rx*girth,rz*girth,cz]);
  const waistY=T0[0][0],waist=[T0[0][1]+.004,T0[0][2]+.004];
  const chest=(x,y,off=0)=>{const r=T0.reduce((b,c)=>abs(c[0]-y)<abs(b[0]-y)?c:b);return r[3]+(r[2]+off)*sqrt(max(0,1-(x/(r[1]+off))**2))};
  const face=o.face;
  return {face,hands:o.hands??ease5,joints:o.joints,
    build(add){
      let S=part(add,'Skin');
      loft(S,[[1.395,.05,.05,-.004],[1.445,.045,.046,.002],[1.49,.045,.047,.006],[1.53,.042,.045,.004]],{n:10,color:lit(face.skin,.93),
        weight:p=>p[1]>1.47?rig.pair('Neck','Head',ease(1.475,1.5,p[1])):rig.pair('Chest','Neck',ease(1.4,1.44,p[1]))});
      if(!o.gloves)for(const s of [-1,1])loft(S,onArm(s,[[.915,.026,.03],[.876,.0165,.0255]]),{n:10,color:face.skin,weight:armWeight(s)});
      S.done();

      S=part(add,'Top');
      const seam=o.yoke?T0.findIndex(r=>r[0]>=o.yoke.from):T0.length-1,cloth=c=>(p,a)=>lit(c,.9+.1*cos(a));
      loft(S,T0.slice(0,seam+1),{n:18,fine:2,color:cloth(o.top),weight:trunk});
      if(o.yoke)loft(S,T0.slice(seam),{n:18,fine:2,color:cloth(o.yoke.color),weight:trunk});
      // Stand collar, open at the throat.
      if(o.collar!==null)loft(S,[[1.425,.07,.066,0],[1.455,.062,.06,.003],[1.485,.057+(o.ruff?.012:0),.056+(o.ruff?.012:0),.006]],{n:o.ruff?20:12,arc:[.28,TAU-.28],color:o.collar??o.top,
        weight:p=>rig.pair('Chest','Neck',ease(1.41,1.47,p[1])),warp:o.ruff?(p,a,v)=>{p[1]+=.007*v*cos(10*a);return .92+.08*cos(10*a)}:undefined});
      S.done();

      S=part(add,'Sleeves');
      const sl=o.sleeve??{},crown=o.cape?[[1.414,.02,.026],[1.398,.04,.046],[1.36,.054,.059]]:[[1.424,.026,.03],[1.408,.05,.054],[1.37,.066,.068]];
      for(const s of [-1,1]){
        const w=armWeight(s);
        if(sl.puff){
          loft(S,onArm(s,[...crown,[1.3,.066,.07],[1.24,.073,.077],[1.185,.067,.071],[1.145,.055,.058],[1.122,.049,.051]]),
            {n:12,color:sl.puff,weight:w,top:true,warp:(p,a,v)=>.9+.1*cos(6*a+v*5)});
          loft(S,onArm(s,[[1.124,.051,.053],[1.1,.05,.052]]),{n:12,color:sl.trim??GOLD,weight:w});
          loft(S,onArm(s,[[1.1,.045,.047],[1,.04,.042],[.935,.036,.038],[.905,.034,.036]]),{n:10,color:(p,a)=>lit(sl.color,.88+.12*cos(a)),weight:w});
        }else if(sl.full)loft(S,onArm(s,[...crown,[1.28,.064,.068],[1.18,.067,.071],[1.08,.067,.071],[1,.064,.068],[.955,.052,.055],[.932,.041,.043]]),
          {n:12,color:sl.full,weight:w,top:true,warp:(p,a,v)=>.9+.1*cos(6*a+v*5)});
        else loft(S,onArm(s,[...crown,[1.28,.054,.057],[1.18,.05,.052],[1.08,.046,.048],[.98,.042,.044],[.925,.041,.043]]),
          {n:12,color:(p,a,v)=>lit(sl.color,.88+.12*cos(a)),weight:w,top:true});
        loft(S,onArm(s,[[.93,.043,.045],[.912,.043,.045],[.9,.036,.038]]),{n:10,color:sl.cuff??GOLD,weight:w});
        if(sl.cap){
          loft(S,onArm(s,[[1.428,.028,.032],[1.41,.054,.058],[1.37,.071,.073],[1.325,.072,.074]]),{n:12,color:sl.cap,weight:w,top:true});
          loft(S,onArm(s,[[1.325,.074,.076],[1.312,.074,.076]]),{n:12,color:sl.trim??GOLD,weight:w});
        }
      }
      S.done();
      hands(add,{tone:o.gloves??bare(face.skin),girth:o.gloves?1.06:1,slim:o.slim??.95,name:'Hands'});

      if(o.cape){
        // Capelet: lies on the shoulders over the sleeve heads and dips to a point in front.
        const c=o.cape,wide=c.wide??.285,deep=wide*.62;
        const rows=[[1.3,wide,deep,0],[1.33,wide-.003,deep-.003,0],[1.385,wide-.018,deep-.03,0],[1.421,.236,.124,0],[1.45,.13,.09,.002],[1.47,.067,.067,.005]];
        const fall=(p,a)=>{p[1]-=(c.point??.045)*max(0,cos(a))**6+.02*max(0,-cos(a))**2;return .9+.1*cos(7*a)};
        const weight=p=>{const t=.5*ease(.14,.25,abs(p[0])),arm=(p[0]<0?'Right':'Left')+'Arm';return p[1]>1.43?rig.pair('Chest','Neck',ease(1.43,1.47,p[1])):t?{Chest:1-t,[arm]:t}:'Chest'};
        S=part(add,'Cape');
        loft(S,rows,{n:c.n??24,fine:c.fine??1,color:c.color,weight,warp:fall});
        if(c.under)loft(S,rows.map(([y,rx,rz,cz],i)=>[y-(i?0:.05),rx+.006,rz+.006,cz]),{n:12,arc:[.12,PI-.12],color:c.under,weight,warp:fall});
        if(c.fringe)loft(S,[[1.27,wide+.002,deep+.002,0],[1.3,wide,deep,0]],{n:48,arc:c.under?[-PI+.2,.2]:undefined,color:c.fringe,weight,warp:(p,a,v,j)=>{fall(p,a);if(!j&&Math.round(a*48/TAU)%2)p[1]+=.02}});
        if(c.trim!==null)loft(S,[[1.298,wide+.003,deep+.003,0],[1.312,wide+.002,deep+.002,0]].map(r=>(r[0]+=c.braid??0,r)),{n:24,color:c.trim??GOLD,weight,warp:(p,a)=>{fall(p,a)}});
        const front=y=>at(rows,y)[2];
        gem(S,[0,1.388,front(1.42)+.004],[.017,.021],GOLD,c.gem??JADE,'Chest');
        // The ends of the tie hang under the clasp.
        if(c.tab)sweep(S,[[0,1.372,front(1.405)+.004,.011,.003],[0,1.32,front(1.355)+.006,.016,.003],[0,1.285,front(1.32)+.004,.003,.002]],{n:4,up:[0,0,1],color:lit(c.color,.88),weight:'Chest'});
        S.done();
      }
      if(o.skirts){
        S=part(add,'Skirt');
        // Inner tiers first, so the cloth on top is drawn over them.
        for(const t of o.skirts)tier(S,t,waist.map(r=>r+.002*o.skirts.indexOf(t)));
        S.done();
        if(o.apron){S=part(add,'Apron');apron(S,o.skirts.at(-1),waist.map(r=>r+.002*o.skirts.length),o.apron);S.done()}
      }
      S=part(add,'Belt');
      loft(S,[[waistY+.004,waist[0]+.006,waist[1]+.006],[waistY+.034,waist[0]+.006,waist[1]+.006]],{n:18,color:o.belt??BELT,weight:'Hips'});
      if(o.buckle!==null)ball(S,[0,waistY+.019,waist[1]+.01],[.02,.018,.006],{n:8,l:3,color:(p,a,v)=>lit(GOLD,.8+.5*v),weight:'Hips'});
      S.done();

      S=part(add,'Legs');
      legs(S,o.legs??{});
      // A seat under short tunics.
      if(o.seat)loft(S,[[.86,.142,.108],[.94,.148,.112],[1.02,.14,.106],[waistY,.128,.098]],{n:12,color:lit(o.seat,.9),weight:'Hips',top:true});
      S.done();

      const K=skullOf(face);
      head(add,K);
      if(o.freckles)dots(add,K,[[-27,76,.8],[-20,72,.7],[-35,73,.7],[22,77,.8],[29,72,.7],[37,76,.7],[-9,79,.6],[8,80,.6]],tint(face.skin,'#8a4a32',.55),'Freckles');
      o.hair(add,K);
      o.extra?.(add,K,{chest,waist,waistY,T0});
    }};
}

export const bun=(S,K,at,r,color)=>ball(S,K.P(...at),r.map(v=>v*K.unit),{n:10,l:6,color:(p,a,v)=>lit(color,.78+.16*sin(7*a+v*6)+.1*v),weight:'Head'});
// folk-head's own hairline, for shells that follow it.
export const brow=a=>{const t=abs(a)/PI;return t<.42?mix(176,150,ease(.16,.42,t)):mix(150,52,ease(.42,.62,t))};
// The hairline of swept-back hair: a clear brow, tucked behind the ears.
export const updo=a=>{const t=abs(a)/PI;return t<.4?mix(172,150,ease(.14,.4,t)):mix(150,48,ease(.4,.6,t))};
// The crowd's scalp shell: folk-hair's cap with body. It leaves the hairline flat and swells to `puff` mm of hair at the
// sides and back, `fore` mm over the brow; from `under` (a hat band) up it lies flat again so the hat still fits.
export function shell(add,K,{color,line,puff=12,fore=7,under=999,n=22,l=6,streak=9,floor=0,flare=0}){
  const S=part(add,'HairCap');
  S.grid(n,l,(u,v)=>{
    const a=(2*u-1)*PI,y=mix(line(a),231.5,v**.85),body=mix(fore,puff,ease(50*RAD,100*RAD,abs(a)))*(1-ease(under-18,under-4,y));
    return [K.surf(a,y,max(3,mix(3,body,ease(0,.3,v)))+flare*clip((floor-y)/(floor||1)),floor),lit(color,.84+.1*sin(streak*a+v*3)+.08*v),'Head'];
  });
  S.done();
}
const skins=['#fbdcbc','#f3c496','#cd8a5c','#e0a26c','#f8cfa8','#f8d0aa','#c08052','#f0bd90'];
const man={eye:{w:16.4,up:10.2,down:5.8,iris:8.6,lash:1.5,wing:0,tilt:.03}};

// Hair put up: a parted fringe swept to both temples, a strand before each ear.
export function putUp(add,K,hair,{part:split=0,strands=2,long=34}){
  const each=Array.isArray(strands)?strands:[strands,strands];
  shell(add,K,{color:lit(hair,.92),line:updo,puff:9,fore:6});
  for(const s of [-1,1]){
    const from=split+s*3;
    locks(add,K,'Fringe',4,strand([[from,212,3],[from+s*18,192,6],[s*44,162,8],[s*58,130,7]],[10,13,12,1]),
      strand([[from+s*2,214,3],[s*40,198,5],[s*64,170,7],[s*74,136,6]],[9,12,11,1]),{color:tint(hair,'#c06048',s<0?.2:.12),floor:0,rise:3});
    if(each[s<0?0:1])locks(add,K,'Strands',each[s<0?0:1],strand([[s*64,158,4],[s*71,118,7],[s*70,76,9],[s*65,long,7]],[6,7.5,6.5,.8]),
      strand([[s*72,162,4],[s*79,120,7],[s*78,74,10],[s*73,long-8,8]],[5,7,6,.8]),{color:hair,floor:70,rise:2});
  }
}
// 0 · red bodice, gold capelet, maroon skirt over red; auburn hair in a high bun with flowers.
const H0='#9c4740';
const look0=figure({torso:'woman',top:'#b5303c',sleeve:{puff:CREAM,color:'#b5303c'},cape:{color:'#e9a93c'},
  skirts:[[1.13,.34,.27,'#c23a3f'],[1.135,.47,.258,'#6b2036']],legs:{},
  face:faceOf(skins[0],H0,{hairline:updo,eye:{color:'#8a6a35',w:19,up:13.4},mouth:{w:13,curl:1.6}}),
  hair(add,K){
    putUp(add,K,H0,{part:-10,long:2});
    const S=part(add,'Bun');
    bun(S,K,[0,258,-32],[72,54,66],H0);bun(S,K,[0,304,-36],[38,22,36],lit(H0,1.08));
    S.done();
    const F=part(add,'Blossom');
    flower(F,K,62,208,14,22,'#c8353a');flower(F,K,88,186,14,25,'#f6efe2');flower(F,K,58,176,13,17,'#c8353a');
    flower(F,K,-62,210,14,20,'#c8353a');flower(F,K,-84,190,14,18,'#f6efe2');
    leaf(F,K,74,228,100,244,16,GOLD);leaf(F,K,-72,230,-98,246,16,GOLD);leaf(F,K,30,222,52,232,14,GOLD);leaf(F,K,-30,222,-52,232,14,GOLD);
    F.done();
  }});

// A brimmed hat: a crown over a brim. `curl` turns the edge up; `dome` rounds the top.
function brimmed(add,K,{felt,ribbon=GOLD,rise=60,brim=[170,186],at:y0=186,lean=0,tip=0,curl=0,dome=false,feather}){
  const S=part(add,'Hat'),o={lean,tip},[bx,bz]=brim;
  turned(S,K,dome?[[y0,87,103],[y0+rise*.5,86,101],[y0+rise*.82,74,88],[y0+rise*.96,50,60],[y0+rise,22,28]]:[[y0,87,103],[y0+rise*.55,84,99],[y0+rise,79,94]],
    {n:16,color:(p,a,v)=>lit(felt,.82+.14*v+.06*cos(a)),top:true,...o});
  turned(S,K,[[y0+3,89,105],[y0+17,88,104]],{n:16,color:ribbon,...o});
  turned(S,K,[[y0+2,89,105],[y0,(87+bx)/2,(103+bz)/2],[y0+2+curl,bx,bz],[y0-3+curl,bx-2,bz-2],[y0-5,89,105]],
    {n:20,color:(p,a,v)=>lit(felt,v>.55?.62:.9+.08*cos(a)),...o,warp:curl?undefined:(q,a)=>{q[1]-=6*cos(2*a)*clip((Math.hypot(q[0],q[2]+9)-87)/(bx-87))}});
  if(feather)sweep(S,[[feather*90,y0+12,-2,3,1.5],[feather*104,y0+46,-22,14,2.4],[feather*100,y0+84,-48,17,2.2],[feather*84,y0+114,-72,9,1.5],[feather*72,y0+128,-88,1,1]]
    .map(([x,y,z,w,h])=>[...K.P(x,y+lean*x+tip*(z+9),z),w*K.unit,h*K.unit]),{n:5,fine:2,up:[0,0,1],color:(p,a,v)=>tint('#f4e8cf','#d9b98a',.5*abs(cos(a))+.2*v),weight:'Head'});
  S.done();
}
// Short hair that shows under a hat: a jagged fringe, tufts at the ears and the nape.
export function cropped(add,K,hair,{fringe=[-56,52],drop=138,side=72,nape=40,wild=0,puff=12,under}){
  shell(add,K,{color:lit(hair,.9),line:brow,puff,under});
  locks(add,K,'Fringe',6,strand([[fringe[0],200,3],[fringe[0]-4,180,6],[fringe[0]-2,drop+18,7+wild],[fringe[0]+3,drop,5]],[9,11,9,.8]),
    strand([[fringe[1],200,3],[fringe[1]+4,180,6],[fringe[1]+2,drop+16,7+wild],[fringe[1]-3,drop-4,5]],[9,11,9,.8]),{color:tint(hair,'#8a6a5a',.14),jitter:10,floor:0,rise:4});
  for(const s of [-1,1])locks(add,K,'Sides',3,strand([[s*70,186,3],[s*78,150,8],[s*82,112,12+wild],[s*84,side,15+2*wild]],[14,17,15,1],[9,12,11,1]),
    strand([[s*118,186,3],[s*120,150,8],[s*122,110,12+wild],[s*124,side-12,16+2*wild]],[14,17,15,1],[9,12,11,1]),{color:hair,jitter:8,rise:puff-5});
  locks(add,K,'Nape',4,strand([[150,170,3],[150,120,8],[150,76,12],[150,nape,15+2*wild]],[16,19,16,1],[9,12,11,1]),
    strand([[210,170,3],[210,120,8],[210,76,12],[210,nape,15+2*wild]],[16,19,16,1],[9,12,11,1]),{color:lit(hair,.92),jitter:9,rise:puff-5});
}

// 1 · teal tunic with pointed tails under a navy overskirt; navy wide hat with a feather.
const H1='#4a2f2c';
const look1=figure({torso:'man',top:'#2c8784',sleeve:{color:'#2c8784'},cape:{color:'#e9c45c'},
  skirts:[[1.07,.62,.205,'#2c8784',{points:.11,pleats:8}],[1.075,.8,.188,'#27355b',{points:.04,pleats:8}]],
  legs:{hose:'#27355b'},seat:'#27355b',slim:1,
  face:faceOf(skins[1],H1,merge(man,{height:.24,wide:.99,jaw:1.1,chinWide:1.42,cheek:1.6,ridge:1.3,rosy:.14,lash:'#2a1c1c',
    eye:{color:'#6b4a2a',w:16,up:9.4,down:5.4,iris:8.2},brow:{inner:[12,109],arch:[32,113.5],tail:[52,110],thick:2.4},
    nose:{root:102,tip:65,out:9,wide:7.6,drop:7},mouth:{y:45.5,w:14.5,curl:.5,tone:.25}})),
  hair(add,K){
    cropped(add,K,H1,{fringe:[-50,46],drop:132,side:70,nape:40,wild:3,under:188});
    brimmed(add,K,{felt:'#27325a',rise:58,brim:[164,176],at:188,lean:-.05,tip:.16,feather:1});
  }});

// A beret: a soft dome wider than its band, slid to one side and back.
function beret(add,K,{felt,edge,side=1,at:y0=182,puff=1,back=0,tip=.1}){
  const S=part(add,'Hat'),cx=side*18,o={lean:-side*.1,tip};
  turned(S,K,[[y0,80,96,-9,0],[y0+10,100*puff,114*puff,-12-back*.5,cx*.5],[y0+28,108*puff,122*puff,-16-back,cx],[y0+46,92*puff,104*puff,-18-back,cx],
    [y0+58,58*puff,66*puff,-18-back,cx],[y0+63,22,26,-18-back,cx]],{n:16,color:(p,a,v)=>lit(felt,.78+.18*v+.06*cos(3*a)),top:true,...o});
  turned(S,K,[[y0-4,82,98],[y0+5,84,100]],{n:16,color:edge??lit(felt,.7),...o});
  S.done();
}
// A bob: the shell hangs to the jaw and full locks curve in at their ends.
export function bob(add,K,hair,{end=20,curl=0,part:split=-20,flare=22,fringe=150,under,puff=13}){
  shell(add,K,{color:lit(hair,.9),puff,under,floor:84,flare,line:a=>{const t=abs(a)/PI;return t<.2?176:mix(176,end+10,ease(.2,.31,t))}});
  for(const s of [-1,1]){
    const from=split+s*4,tone=tint(hair,'#fff0c0',s<0?.16:.1);
    locks(add,K,'Fringe',5,strand([[from,212,3],[from+s*16,194,6],[from+s*28,172,8],[from+s*34,fringe,7]],[10,13,12,1]),
      strand([[from+s*4,212,3],[s*46,196,6],[s*64,174,8],[s*72,fringe-8,7]],[10,13,12,1]),{color:tone,jitter:5,floor:0,rise:4});
    locks(add,K,'Sides',4,strand([[s*66,196,3],[s*74,150,8],[s*78,96,flare*.6],[s*(76-curl),end+6,flare+3+curl]],[16,22,25,8],[9,12,13,5]),
      strand([[s*124,194,3],[s*124,146,8],[s*124,92,flare*.6],[s*(122-curl),end,flare+3+curl]],[16,22,25,8],[9,12,13,5]),{color:hair,jitter:6,glow:1.06,rise:puff-7});
  }
  locks(add,K,'Back',5,strand([[150,188,3],[150,136,8],[150,84,flare*.6],[150,end-2,flare+3+curl]],[18,24,27,8],[9,12,13,5]),
    strand([[210,188,3],[210,136,8],[210,84,flare*.6],[210,end-2,flare+3+curl]],[18,24,27,8],[9,12,13,5]),{color:lit(hair,.96),jitter:6,rise:puff-7});
}

// 2 · magenta tunic and short plum tiers, purple leggings; orange bob under a purple beret.
const H2='#e67f38';
const look2=figure({torso:'woman',girth:1.13,top:'#9c3f8c',sleeve:{color:'#9c3f8c'},cape:{color:'#f0945a',wide:.3},freckles:true,
  skirts:[[1.13,.6,.262,'#a8489a',{pleats:10,points:.03}],[1.135,.76,.24,'#4a2245',{pleats:10}]],legs:{hose:'#5b2a66'},seat:'#5b2a66',
  face:faceOf(skins[2],H2,{wide:1.09,jaw:1.16,chinWide:1.5,cheek:3.4,flat:.56,rosy:.4,blush:'#d9735c',
    eye:{color:'#b57a2a',x:38},brow:{inner:[17,113],arch:[37,118.5],tail:[57,114],thick:1.9},nose:{out:5.6,wide:7.2},mouth:{w:14,curl:1.6,color:'#c65a4c'}}),
  hair(add,K){bob(add,K,H2,{end:30,curl:6,part:16,flare:30,fringe:150,under:182,puff:18});beret(add,K,{felt:'#5a2a5c',edge:'#e9a04a',side:-1,puff:1.04})}});

// 3 · blue bodice with cream puff sleeves, plum skirt over indigo; straight blond bob, coral beret.
const H3='#f6d688';
const look3=figure({torso:'woman',top:'#3f5bb5',sleeve:{puff:CREAM,color:'#3f5bb5'},cape:{color:'#f3917c',wide:.29},freckles:true,
  skirts:[[1.13,.44,.262,'#3f5bb5',{pleats:14}],[1.135,.6,.246,'#4a2145',{pleats:14}]],legs:{hose:'#2c2440'},
  face:faceOf(skins[3],H3,{wide:1,jaw:.98,chinWide:1.15,cheek:2,blush:'#d97a62',
    eye:{color:'#8a5f33',w:18.2,up:12.6,tilt:.08,x:36},brow:{inner:[16,112.5],arch:[35,117],tail:[54,113],thick:1.3,color:'#a8823c'},mouth:{w:12,curl:1.2,color:'#c96b5a'}}),
  hair(add,K){bob(add,K,H3,{end:-4,curl:-3,part:-24,flare:18,fringe:138,under:186});beret(add,K,{felt:'#ee8272',side:1,at:186,puff:1.02,back:14,tip:.2})}});

// 4 · green bodice, orange capelet, charcoal skirt over green; brown hair in a bun with orange flowers.
const H4='#74453a';
const look4=figure({torso:'woman',top:'#3f6b4a',sleeve:{puff:CREAM,color:'#3f6b4a'},cape:{color:'#e07a3a',tab:true},
  skirts:[[1.13,.33,.275,'#4a7a50'],[1.135,.46,.262,'#2b323c']],legs:{},
  face:faceOf(skins[4],H4,{hairline:updo,wide:1.03,jaw:1,chinWide:1.2,eye:{color:'#7a6a3a',w:18,up:12.2,tilt:.02},mouth:{w:12.5,curl:1.4},
    brow:{inner:[17,113],arch:[37,116.5],tail:[56,113],thick:1.3}}),
  hair(add,K){
    putUp(add,K,H4,{part:12,strands:[1,0],long:64});
    const S=part(add,'Bun');
    bun(S,K,[0,202,-112],[68,58,52],H4);bun(S,K,[0,176,-142],[36,34,24],lit(H4,1.06));
    S.done();
    const F=part(add,'Blossom');
    flower(F,K,52,200,14,28,'#ee8a3a','#f6e2a0');flower(F,K,78,178,14,20,'#f6efe2');flower(F,K,-50,208,14,23,'#ee8a3a','#f6e2a0');flower(F,K,-74,190,14,17,'#f6efe2');
    leaf(F,K,66,214,96,226,26);leaf(F,K,70,198,104,196,24);leaf(F,K,50,194,36,180,9);leaf(F,K,-62,220,-92,232,24);leaf(F,K,-66,204,-100,200,22);
    F.done();
  }});

// 5 · red tunic with two short tiers, maroon hose; dark violet hair over one eye, a round red hat.
const H5='#3b2b52';
const look5=figure({torso:'man',girth:.94,top:'#c8463c',sleeve:{color:'#c8463c'},cape:{color:'#eec560',tab:true},
  skirts:[[1.07,.72,.195,'#d6573d',{pleats:8,points:.05}],[1.075,.85,.184,'#bf3f30',{pleats:8}]],legs:{hose:'#7a2038'},seat:'#7a2038',slim:.97,
  face:faceOf(skins[5],H5,merge(man,{height:.236,wide:.97,jaw:1,chinWide:1.1,cheek:1.6,rosy:.16,
    eye:{color:'#6a4f8a',w:16.8,up:10.4,down:5.8,iris:8.8,lash:1.8,wing:.1,tilt:.1},brow:{inner:[13,110],arch:[33,114],tail:[53,112],thick:1.5},
    nose:{root:100,tip:66,out:7.6,wide:6.4},mouth:{y:45,w:12.5,curl:1,tone:.3}})),
  hair(add,K){
    shell(add,K,{color:lit(H5,.9),line:brow,puff:11,under:190});
    // A long fringe falls across his right eye.
    locks(add,K,'Fringe',5,strand([[26,204,3],[6,186,6],[-16,156,9],[-30,118,8],[-34,92,5]],[9,12,12,9,.8]),strand([[8,204,3],[-22,188,6],[-44,160,8],[-56,124,8],[-60,98,5]],[9,12,12,9,.8]),
      {color:tint(H5,'#7a5a9a',.18),jitter:8,floor:0,rise:4});
    locks(add,K,'Fringe',3,strand([[30,204,3],[44,186,5],[56,162,7],[62,138,5]],[8,10,8,.8]),strand([[36,204,3],[58,190,5],[70,168,6.5],[76,146,5]],[8,10,8,.8]),{color:H5,floor:0,rise:4});
    for(const s of [-1,1])locks(add,K,'Sides',3,strand([[s*72,186,3],[s*80,148,8],[s*84,106,12],[s*82,62,13]],[14,17,15,1],[9,12,11,1]),
      strand([[s*118,186,3],[s*120,148,8],[s*122,104,12],[s*120,52,14]],[14,17,15,1],[9,12,11,1]),{color:H5,jitter:8,rise:6});
    locks(add,K,'Nape',4,strand([[150,170,3],[150,120,8],[150,72,12],[150,34,13]],[16,19,16,1],[9,12,11,1]),strand([[210,170,3],[210,120,8],[210,72,12],[210,34,13]],[16,19,16,1],[9,12,11,1]),
      {color:lit(H5,.92),jitter:8,rise:6});
    brimmed(add,K,{felt:'#9a2436',rise:62,brim:[128,144],at:190,lean:.07,tip:.12,curl:9,dome:true});
  }});

// 6 · teal bodice with cream puff sleeves, navy skirt over teal; honey braids held by a teal band.
const H6='#d39a4a';
const look6=figure({torso:'woman',girth:1.05,top:'#1f6f86',sleeve:{puff:CREAM,color:'#1f6f86'},cape:{color:'#eec04e',wide:.295,tab:true},
  skirts:[[1.13,.36,.278,'#24808f'],[1.135,.52,.262,'#1f2a52']],legs:{},
  face:faceOf(skins[6],H6,{height:.24,wide:1.02,jaw:1.08,chinWide:1.32,cheek:2,lips:2.6,blush:'#b5624c',rosy:.24,shadow:tint(skins[6],'#5a2a2a',.45),
    eye:{color:'#b08a3a',w:18.2,up:12.2,down:6.8,tilt:.04,white:'#f4ece2'},brow:{inner:[15,111],arch:[35,115.5],tail:[55,111.5],thick:1.9,color:'#7a5a2a'},
    nose:{out:6.8,wide:8.4,wing:2},mouth:{w:14.5,curl:1.1,color:'#a8504a',tone:.5,upper:7,lower:8.5}}),
  hair(add,K){
    shell(add,K,{color:lit(H6,.9),line:brow,puff:11,streak:22});
    // Braids: each a rope of knots, light and dark by turns, hanging to the shoulders and down the back.
    const S=part(add,'Braids'),N=8;
    const rope=(a,end,r=11)=>{
      const path=[];
      for(let j=0;j<=N;j++){const k=j/N;path.push([...K.surf(a*(1+.05*k)*RAD,mix(206,end,k**.9),mix(9,24,ease(0,.6,k)),70),(j===N?.12:j%2?1.14:.84)*r*K.unit])}
      sweep(S,path,{n:5,fine:1,weight:'Head',color:(p,q,v)=>lit(H6,.76+.3*(Math.round(v*N)%2)+.06*cos(q))});
    };
    for(const s of [-1,1]){rope(s*60,-46);rope(s*82,-42,12);rope(s*106,-40);rope(s*132,-62,12);rope(s*160,-74)}
    band(S,K,180,{color:'#2f8a86',lift:14,w:9,n:20,tilt:-8});
    S.done();
  }});

// 7 · the boy: orange tunic with red tiers and hose, cream capelet; tousled hair and a gold band.
const H7='#925c3c';
const look7=figure({torso:'man',girth:.9,top:'#e8762e',sleeve:{color:'#e8762e'},cape:{color:'#f3e3c0',wide:.265,tab:true},freckles:true,
  skirts:[[1.07,.74,.186,'#e8762e',{pleats:8,points:.04}],[1.075,.86,.176,'#c63a35',{pleats:8}]],legs:{hose:'#b8303a'},seat:'#b8303a',slim:.9,
  face:faceOf(skins[7],H7,{height:.25,wide:1.05,jaw:1.08,chinWide:1.42,cheek:3,flat:.58,rosy:.34,
    eye:{color:'#8a5a2a',w:19,up:13,down:7.2,iris:10,x:38,lash:1.6,wing:.06},brow:{inner:[16,114],arch:[37,119],tail:[58,114],thick:2.2},
    nose:{out:5.4,wide:6},mouth:{w:13.5,curl:1.7,tone:.3}}),
  hair(add,K){
    cropped(add,K,H7,{fringe:[-62,58],drop:150,side:84,nape:56,wild:5,puff:18});
    // Cowlicks on the crown.
    locks(add,K,'Tufts',7,strand([[-100,226,4],[-112,232,12],[-124,224,22],[-132,210,26]],[12,14,10,1]),strand([[100,226,4],[112,232,12],[124,224,22],[132,210,26]],[12,14,10,1]),{color:tint(H7,'#b07a4a',.2),floor:0,rise:6});
    const S=part(add,'Band');band(S,K,170,{color:GOLD,lift:22,w:7,n:20,tilt:-6});S.done();
  }});

export const street=[look0,look1,look2,look3,look4,look5,look6,look7];
