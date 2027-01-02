// MIT · ai_assisted: true · human_reviewed: true
// Baicen, lamplighter and porter. Pattern sheet after the 2027 turnaround:
// rust flat cap, shaggy dark hair and stubble, a red scarf pinned on his left,
// blue-grey tunic with rolled cuffs and bracers under an ochre leather apron,
// and the hand lantern on a ring in his right hand. The rig already drops his
// right shoulder, so nothing here leans.
import {part,loft,sweep,ball,box,rig,lit,tint,clip,mix,ease,bell,at,TAU} from './folk-form.js';
import {hands,bare} from './folk-hands.js';
import {skullOf,head} from './folk-head.js';
import {cap,sheaf} from './folk-hair.js';
import {hose,boots,stud,gem,pouch,halfShawl,onArm,armX,armZ,armWeight,trunk} from './folk-wear.js';
const {sin,cos,PI,abs,max,min,sqrt}=Math,RAD=PI/180;

const C={tunic:'#6e7783',cuff:'#9096a0',navy:'#383a4a',rust:'#a9503a',scarf:'#a34a39',apron:'#ab6c3a',strap:'#80533a',
  leather:'#7d4f37',brass:'#c99a4b',skin:'#e3b48e',hair:'#43332d',iron:'#4b4744',glass:'#f6e3b4',stain:'#4c3b36'};
const stubble=(c,x,y,k)=>tint(c,'#4a3530',clip(1.05*bell(x,21)*clip((38-y)/16)+1.0*bell(x,18)*bell(y-52.5,4.4)
  +.9*clip((70-y)/34)*clip(k*2)*clip((abs(x)-10)/20)));
export const face={height:.226,chin:1.47,wide:.98,jaw:1.1,chinWide:1.35,flat:.66,cheek:1.3,socket:2.8,ridge:1.5,lips:1.4,chinBall:2.6,
  skin:C.skin,blush:'#d98f72',scalp:C.hair,rosy:.16,lash:'#241a1c',paint:stubble,
  eye:{x:33,y:100,w:13.6,up:6.2,down:3.8,tilt:.02,peak:.4,full:.9,iris:5.6,sit:.78,color:'#8a5a32',glow:'#e3b36a',lash:1.25,wing:0,squint:.9},
  brow:{inner:[11,110.5],arch:[31,114.5],tail:[50,110],thick:2.5,color:'#2a1e20'},
  nose:{root:104,tip:65,out:10.2,wide:8.6,bridge:5.6,drop:7,curve:1.1,wing:1.8},
  mouth:{y:46,w:15,curl:.3,color:'#b46a58',tone:.22,open:4.4,lift:1.8},
  ear:{y:84,tall:18,deep:10.5}};

const body=[[1,.158,.122,0],[1.08,.146,.112,0],[1.16,.148,.114,.002],[1.25,.168,.122,.006],[1.33,.182,.118,.004],
  [1.385,.18,.1,0],[1.42,.14,.085,-.002],[1.45,.08,.07,-.002]];
const tails=[[.57,.212,.158,0],[.7,.204,.153,0],[.85,.192,.146,0],[.96,.18,.136,0],[1.04,.156,.12,0]];
const onTails=(ys,off)=>ys.map(y=>{const r=at(tails,y);return [y,r[1]+off,r[2]+off,r[3]]});
const tailWeight=(p,a)=>rig.skirt(a,clip((1.04-p[1])/.47),.75);
const chest=(x,y,off=0)=>{const r=at(body,y);return r[3]+(r[2]+off)*sqrt(max(0,1-(x/(r[1]+off))**2))};
// Oil on the right shoulder and the old mend on that sleeve.
const soiled=(p,base)=>tint(base,C.stain,.6*bell(p[0]+.135,.04)*bell(p[1]-1.365,.045)*(p[2]>-.02?1:.5)+.35*bell(p[0]+.06,.05)*bell(p[1]-.78,.07)*(p[2]<0?1:0));
// The ring of the lantern lies in the closed right hand, a rod across the fingers.
const L=[-.239,.788,.035];

export const baicen={
  face,
  level:[['Lantern']],
  steady:['RightHand'],
  joints({bone,limbs}){bone(limbs[0].hand,'Lantern',.019,-.08,0)},
  build(add){
    let S=part(add,'Skin');
    loft(S,[[1.395,.058,.058,-.004],[1.45,.053,.054,.002],[1.49,.052,.054,.006],[1.53,.047,.05,.004]],{n:12,color:lit(C.skin,.9),
      weight:p=>p[1]>1.47?rig.pair('Neck','Head',ease(1.475,1.5,p[1])):rig.pair('Chest','Neck',ease(1.4,1.44,p[1]))});
    for(const s of [-1,1])loft(S,onArm(s,[[.9,.032,.035],[.868,.029,.032]]),{n:12,color:C.skin,weight:armWeight(s)});
    S.done();
    hands(add,{tone:bare(C.skin),girth:1.08,name:'Hands'});

    S=part(add,'Tunic');
    loft(S,body,{n:24,fine:2,weight:trunk,color:(p,a)=>soiled(p,lit(C.tunic,.9+.1*cos(a)))});
    loft(S,tails,{n:32,fine:2,weight:tailWeight,color:(p,a)=>soiled(p,C.tunic),warp:(p,a,v)=>{
      // The tails open in a vent at each side and behind.
      const vent=max(bell(abs(a)-PI/2,.07),bell(abs(a)-PI,.07))*(1-v)**2;
      p[0]*=1+.03*cos(10*a)*(1-v);p[2]*=1+.03*cos(10*a)*(1-v);
      return .9+.1*cos(10*a)*(1-v)-.45*vent;
    }});
    loft(S,onTails([.572,.584],.003),{n:32,color:C.brass,weight:tailWeight});
    for(const s of [-1,1]){
      const w=armWeight(s),tone=(p,a)=>{const c=lit(C.tunic,.88+.12*cos(a));return s<0?tint(c,C.stain,.55*bell(p[1]-1.375,.05)*clip(.4+cos(a))):c};
      loft(S,onArm(s,[[1.401,.006,.008,0,-.012],[1.396,.026,.032,0,-.009],[1.386,.045,.051,0,-.006],[1.362,.058,.062,0,-.002],[1.32,.063,.066],[1.25,.06,.063],[1.15,.056,.059],[1.104,.054,.057],[1.03,.05,.053],[.985,.049,.052]]),
        {n:14,fine:2,color:tone,weight:w,top:true});
      // Cuff rolled twice, then the bracer.
      loft(S,onArm(s,[[1.0,.054,.057],[.996,.058,.061],[.958,.058,.061],[.952,.052,.055]]),{n:14,color:(p,a,v)=>lit(C.cuff,.9+.12*v),weight:w});
      loft(S,onArm(s,[[.992,.059,.062],[.984,.059,.062]]),{n:14,color:C.brass,weight:w});
      loft(S,onArm(s,[[.958,.043,.046],[.95,.045,.048],[.905,.041,.044],[.893,.038,.041],[.888,.034,.037]]),{n:14,color:(p,a,v)=>lit(C.leather,.8+.25*v),weight:w});
      stud(S,[armX(s,.925)+s*.043,.925,armZ(.925)],.006,C.brass,s<0?'RightForeArm':'LeftForeArm');
    }
    // Stitches of the mend run down the outside of the right sleeve.
    for(let i=0;i<6;i++){
      const y=1.29-.022*i,x=armX(-1,y)-.0605;
      box(S,[x,y,.022+.004*(i%2)],[.002,.0035,.011],{color:'#c9a468',weight:armWeight(-1)([0,y,0]),turn:.5*(i%2?1:-1)});
    }
    sweep(S,[[armX(-1,1.3)-.061,1.3,.024,.0016],[armX(-1,1.17)-.058,1.17,.024,.0016]],{n:4,color:'#4a3b35',weight:p=>armWeight(-1)(p)});
    S.done();

    S=part(add,'Scarf');
    // Wound loosely: a wide fold on the shoulders, a second about the neck, a point of cloth behind.
    const fold=(k,d)=>(p,a)=>{const f=cos(k*a+p[1]*40);p[0]*=1+d*f;p[2]*=1+d*f;return .9+.1*f};
    loft(S,[[1.345,.15,.118,.006],[1.372,.172,.13,.006],[1.405,.162,.128,.006],[1.43,.128,.112,.008],[1.45,.1,.096,.01]],{n:24,fine:2,color:C.scarf,
      weight:p=>rig.pair('Chest','Neck',ease(1.4,1.47,p[1])),warp:(p,a,v)=>{p[1]-=.03*max(0,cos(a))+.095*max(0,-cos(a))**4*(1-v);return fold(5,.03)(p,a)}});
    loft(S,[[1.425,.108,.098,.008],[1.45,.1,.096,.01],[1.475,.08,.082,.012],[1.482,.066,.07,.012],[1.476,.056,.06,.012]],{n:20,fine:2,color:lit(C.scarf,1.08),
      weight:p=>rig.pair('Chest','Neck',ease(1.41,1.48,p[1])),warp:(p,a)=>{p[1]-=.03*max(0,cos(a));return fold(4,.035)(p,a)}});
    gem(S,[.095,1.352,chest(.095,1.352,.03)],[.015,.018],C.brass,'#e07a24','Chest');
    S.done();

    S=part(add,'Apron');
    // Bib, then the skirt of the apron: one hide, narrower than the tunic.
    const edgeTone=(c,a,v,lim)=>lit(c,abs(a)>lim||v<.04?.72:.94+.06*cos(7*a+v*9));
    loft(S,[1.05,1.12,1.2,1.3].map(y=>[y,1,1]),{n:8,arc:[-1,1],weight:trunk,color:(p,a,v)=>lit(C.apron,abs(a)>.85||v>.95?.72:1),
      warp:p=>{const x=mix(.1,.074,clip((p[1]-1.05)/.25))*p[0]/sin(1);p[2]=chest(x,p[1],.008);p[0]=x}});
    loft(S,onTails([.62,.7,.85,.96,1.04],.01),{n:16,fine:2,arc:[-1.2,1.2],weight:tailWeight,color:(p,a,v)=>tint(edgeTone(C.apron,a,v,1.1),C.stain,.4*bell(a-.3,.3)*bell(p[1]-.8,.06))});
    loft(S,onTails([.925,.957],.014),{n:6,arc:[-.5,.62],weight:tailWeight,color:C.strap});
    loft(S,onTails([.86,.925],.0135),{n:2,arc:[-.36,-.24],weight:tailWeight,color:lit(C.strap,.85)});
    loft(S,onTails([.665,.745],.013),{n:3,arc:[-.93,-.55],weight:tailWeight,color:'#9c3a35'});
    stud(S,[0,1.03,chest(0,1.03,.018)],.014,C.brass,'Hips');
    // Straps: buckled on the chest, meeting behind at the belt.
    for(const s of [-1,1]){
      sweep(S,[[s*.07,1.29,chest(.07,1.29,.011),.004,.015],[s*.082,1.36,chest(.082,1.36,.013),.004,.015],[s*.09,1.412,.02,.004,.015],
        [s*.086,1.4,-.06,.004,.015],[s*.066,1.3,-.124,.004,.015],[s*.012,1.075,-.128,.004,.013]],{n:6,fine:2,up:[1,0,0],color:C.strap,weight:trunk});
      box(S,[s*.074,1.318,chest(.074,1.318,.016)],[.019,.014,.004],{color:C.brass,weight:'Chest'});
      box(S,[s*.055,1.255,-.128],[.017,.012,.004],{color:C.brass,weight:'Chest',turn:PI});
    }
    S.done();

    S=part(add,'Belt');
    loft(S,[[1.028,.161,.125],[1.064,.156,.121]],{n:24,color:C.leather,weight:'Hips'});
    box(S,[0,1.046,-.127],[.026,.024,.005],{color:C.brass,weight:'Hips',turn:PI});
    for(const s of [-1,1]){const a=s*2.55;pouch(S,[.192*sin(a),.985,.152*cos(a)],[.04,.045,.022],C.leather,C.brass,'Hips',a)}
    pouch(S,[-.186,.97,.03],[.028,.05,.018],lit(C.leather,.9),C.brass,'Hips',-1.45);
    S.done();

    S=part(add,'Legs');
    hose(S,{color:C.navy,slack:.1});
    boots(S,{leather:C.leather,sole:'#3a2a25',trim:C.brass,top:.412,fold:.07,strap:true,girth:1.08});
    S.done();

    S=part(add,'Lantern');
    const [lx,ly,lz]=L,top=ly-.078,iron=(p,a,v)=>lit(C.iron,.8+.3*v);
    // Bail: the bar lies in the channel of his closed fingers and turns with the
    // hand; its two arms run outside the fist down to the lamp, which hangs level.
    const held=p=>p[1]>ly-.01?'RightHand':'Lantern';
    sweep(S,[[lx,ly,lz-.06,.003],[lx,ly,lz+.06,.003]],{n:6,fine:2,color:C.iron,weight:'RightHand',up:[1,0,0]});
    for(const s of [-1,1])sweep(S,[[lx,ly,lz+s*.06,.003],[lx,top-.012,lz+s*.045,.003]],{n:5,color:C.iron,weight:held,up:[1,0,0]});
    loft(S,[[top+.012,.006,.006,lz,lx],[top+.008,.016,.016,lz,lx],[top-.006,.03,.03,lz,lx],[top-.02,.046,.046,lz,lx],[top-.027,.048,.048,lz,lx]],{n:10,color:iron,weight:'Lantern',top:true});
    loft(S,[[top-.027,.04,.04,lz,lx],[top-.118,.04,.04,lz,lx]],{n:10,color:(p,a,v)=>tint(C.glass,'#ffb44a',.35*(1-abs(2*v-1))),weight:'Lantern'});
    loft(S,[[top-.118,.048,.048,lz,lx],[top-.132,.046,.046,lz,lx],[top-.14,.034,.034,lz,lx]],{n:10,color:iron,weight:'Lantern',bottom:true});
    for(let i=0;i<4;i++){const a=TAU*(i+.5)/4;sweep(S,[[lx+.043*sin(a),top-.027,lz+.043*cos(a),.0035],[lx+.043*sin(a),top-.118,lz+.043*cos(a),.0035]],{n:4,color:C.iron,weight:'Lantern',caps:false})}
    S.done();

    S=part(add,'Shawl');halfShawl(S,{turn:-1});S.done();

    const K=skullOf(face);
    head(add,K);
    const line=a=>{const t=abs(a)/PI;return t<.3?172:t<.4?mix(172,134,ease(.3,.4,t)):mix(134,58,ease(.4,.52,t))};
    cap(add,K,{color:lit(C.hair,.85),line,floor:84,flare:7,n:28,l:8});
    const w5=(a,ws,ts)=>a.map((p,i)=>[...p,ws[i],ts?.[i]??ws[i]*.42]);
    // Shaggy under the cap: a ragged fringe, locks over the ears, and a nape that kicks out.
    sheaf(add,K,'Fringe',6,w5([[-42,180,3],[-38,160,7],[-33,138,8.5],[-30,121,7]],[7,10,8,.8],[2.4,3.4,3,.6]),
      w5([[40,180,3],[36,160,7],[28,140,8.5],[22,124,7]],[7,10,8,.8],[2.4,3.4,3,.6]),{color:tint(C.hair,'#5a4648',.25),jitter:7});
    for(const s of [-1,1]){
      const m=rows=>rows.map(([a,...r])=>[s*a,...r]);
      sheaf(add,K,s<0?'SideRight':'SideLeft',5,m(w5([[70,174,2],[75,142,9],[80,114,12],[86,94,17],[94,82,25]],[10,13,14,10,1.5])),
        m(w5([[122,172,2],[123,138,9],[125,106,12],[128,80,17],[133,62,26]],[10,13,14,10,1.5])),{color:C.hair,jitter:10});
      sheaf(add,K,s<0?'BurnRight':'BurnLeft',1,m(w5([[66,150,3],[70,120,6],[72,92,7],[73,70,6]],[5,6,4.5,.8])),m(w5([[66,150,3],[70,120,6],[72,92,7],[73,70,6]],[5,6,4.5,.8])),{color:tint(C.hair,'#5a4648',.2)});
    }
    sheaf(add,K,'Back',7,w5([[148,160,2],[148,122,9],[148,88,12],[148,62,17],[148,44,27]],[12,15,16,12,1.5]),
      w5([[212,160,2],[212,122,9],[212,88,12],[212,62,17],[212,44,27]],[12,15,16,12,1.5]),{color:lit(C.hair,.9),jitter:9});

    // Flat cap: a soft crown pushed forward over a short peak, button on his left.
    S=part(add,'Cap');
    const band=a=>mix(174,142,clip(abs(a)/PI*1.15)**1.4);
    S.grid(28,6,(u,v)=>{
      const a=(2*u-1)*PI,y=mix(band(a),238,v**.75),puff=sin(PI*min(1,v*1.2));
      const p=K.surf(a,y,12+17*puff+9*max(0,cos(a))*puff+11*sin(a)**2*puff);
      return [p,lit(C.rust,.8+.1*cos(8*a)*puff+.16*v),'Head'];
    });
    S.grid(10,3,(u,v)=>{
      const a=(2*u-1)*64*RAD,p=K.surf(a,band(a)-1,10),reach=(.02+.034*cos(a*1.4))*v;
      return [[p[0]+reach*sin(a)*.8,p[1]-.012*v*v-.002,p[2]+reach*cos(a)],lit(C.rust,.72+.2*v),'Head'];
    });
    const rim=[];
    for(let i=0;i<=14;i++){const a=(-180+360*i/14)*RAD;rim.push([...K.surf(a,band(a),10.5),.0045])}
    sweep(S,rim,{n:5,color:lit(C.rust,.78),weight:'Head',up:[0,1,0],caps:false});
    stud(S,K.surf(78*RAD,band(78*RAD)+16,27),.0085,C.brass,'Head');
    S.done();
  },
  // The right hand stays closed on the ring; the left is open, and closes on the collar of the coat.
  hands({fingers,t,gesture,walk,state,limbs}){
    const hold=state.grasp??0,{arm,elbow}=limbs[0];
    // He carries the lantern steadily and a little off his side, clear of the swinging tails.
    arm.rotation.x=.09+.3*(arm.rotation.x-.09);
    arm.rotation.z-=.035;
    elbow.rotation.x+=.4*walk;
    fingers({time:t,shield:false,weapon:true,grip:1,left:{open:(.3+.6*gesture)*(1-hold),grip:mix(.1*(1-gesture),.3,hold)}});
  }
};
