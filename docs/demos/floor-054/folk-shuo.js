// MIT · ai_assisted: true · human_reviewed: true
// Aunt Shuo, who keeps the garland shop's loan book. Pattern sheet after the
// 2027 turnaround: cream beret with a laurel sprig, dark wavy hair with grey
// at the temples drawn back to a bun, round brass spectacles, a plum dress
// with cream puff sleeves under an ochre bib apron, shears in the pocket and a
// pincushion on the left wrist. The book stays in her left hand; the right counts.
import {part,loft,sweep,ball,box,rig,lit,tint,clip,mix,ease,bell,at,TAU} from './folk-form.js';
import {hands,bare} from './folk-hands.js';
import {skullOf,head} from './folk-head.js';
import {sheaf} from './folk-hair.js';
import {hose,boots,stud,gem,pouch,onArm,armX,armZ,armWeight,trunk} from './folk-wear.js';
const {sin,cos,PI,abs,max,min,sqrt,asin,atan2,hypot}=Math,DEG=PI/180;

const C={cream:'#f3ead6',plum:'#82295a',deep:'#6b2347',ochre:'#d9a05a',tan:'#c58a4c',maroon:'#6c3034',green:'#7d8a4c',
  leather:'#7d4a36',belt:'#6b3d2f',boot:'#8a5238',gold:'#d9a73f',brass:'#b6743a',skin:'#f3cfae',hair:'#5c3b35',grey:'#c6c0c4',
  beret:'#f1e6cf',page:'#efe2c4',wood:'#dcb47c',pin:'#c2473a',hose:'#4a3a3f'};
// A round, older face. The root is 9% wider than tall, so widths are drawn narrow.
// The soft crease from each nostril to the corner of the mouth is painted.
const crease=(c,x,y)=>tint(c,'#b5705f',.22*bell(abs(x)-(15+(62-y)*.42),3)*clip((64-y)/10)*clip((y-40)/8));
export const face={height:.262,chin:1.468,wide:.96,jaw:1.3,chinWide:1.7,flat:.6,cheek:3.6,socket:1.4,ridge:.3,lips:1.5,chinBall:3.2,chinOut:1.2,
  skin:C.skin,blush:'#e88f7c',scalp:C.hair,rosy:.42,lash:'#33201f',paint:crease,
  eye:{x:39.5,y:94,w:17.5,up:10.8,down:6.4,tilt:.02,peak:.5,full:.78,iris:9.3,color:'#8a6536',glow:'#eccf90',lash:1.8,wing:.1,flick:.35,squint:1.8,under:.4},
  brow:{inner:[17,119],arch:[41,128],tail:[62,117],thick:1.35,color:'#4a3230'},
  nose:{root:96,tip:63,out:7.6,wide:7.6,drop:6},
  mouth:{y:44,w:21,curl:4.4,color:'#c9605a',tone:.4,lift:2.8,upper:4.6,lower:6,ink:.7},
  ear:{y:82}};

// Sections shared by the dress and everything that lies on it.
const WAIST=1.07,HEM=.31;
const bodice=[[1.045,.17,.146,.004],[1.10,.168,.146,.005],[1.16,.166,.147,.008],[1.22,.166,.149,.012],[1.285,.166,.146,.014],
  [1.34,.162,.128,.008],[1.385,.152,.1,0],[1.415,.122,.08,-.002],[1.44,.082,.066,-.002],[1.452,.06,.058,0]];
const skirt=[[HEM,.336,.276,0],[.35,.334,.275,0],[.52,.322,.268,0],[.70,.292,.246,0],[.87,.256,.218,.002],[.96,.23,.198,.003],
  [1.03,.196,.168,.004],[WAIST,.172,.148,.004]];
const cowl=[[1.352,.114,.1,.014],[1.378,.136,.122,.01],[1.412,.149,.128,.004],[1.444,.14,.118,0],[1.468,.108,.096,-.004],[1.478,.082,.078,-.004],[1.468,.064,.064,-.002]];
const onSkirt=(ys,off)=>ys.map(y=>{const r=at(skirt,y);return [y,r[1]+off,r[2]+off,r[3]]});
// The long skirt hangs from the hips in four panels that swing about a pivot
// at hip height. Cloth bound to the legs themselves creases at the hem on a
// long stride, so each leg pushes its own front and back panel instead.
const PIVOT=1,PANELS=['SkirtFrontLeft','SkirtFrontRight','SkirtBackLeft','SkirtBackRight'];
function skirtWeight(p,a){
  const k=1-ease(.8,PIVOT,p[1]),front=ease(-.35,.35,cos(a)),left=ease(-.5,.5,sin(a));
  const w={Hips:1-k,SkirtFrontLeft:k*front*left,SkirtFrontRight:k*front*(1-left),SkirtBackLeft:k*(1-front)*left,SkirtBackRight:k*(1-front)*(1-left)};
  const keep=Object.entries(w).sort((x,y)=>y[1]-x[1]).slice(0,4).filter(e=>e[1]>1e-4),sum=keep.reduce((s,e)=>s+e[1],0);
  return keep.length===1?keep[0][0]:Object.fromEntries(keep.map(([k,v])=>[k,v/sum]));
}
const apply=({elements:e},[x,y,z])=>[e[0]*x+e[4]*y+e[8]*z+e[12],e[1]*x+e[5]*y+e[9]*z+e[13],e[2]*x+e[6]*y+e[10]*z+e[14]];
// The hanging cloth in front of (0) and behind (1) a leg, seen from the pivot:
// [distance, angle from straight down] from the top of the panel to the hem.
const LEG=.11,BOOT=.1;
const drape=[1,-1].map(face=>Array.from({length:9},(_,i)=>{
  const y=mix(.82,HEM,i/8),r=at(skirt,y),z=r[2]*sqrt(1-(LEG/r[1])**2)+face*r[3],d=PIVOT-y;
  return [hypot(d,z),atan2(z,d)];
}));
// Past the hem the boot is out in the open, so the hem's own angle serves.
function hang(face,rho){
  const rows=drape[face];
  let i=1;while(i<rows.length-1&&rows[i][0]<rho)i++;
  const [a,b]=[rows[i-1],rows[i]];
  return mix(a[1],b[1],clip((rho-a[0])/(b[0]-a[0])));
}
const panels=new WeakMap();
// Swing each panel until the cloth clears that leg's thigh, knee, shin and ankle.
function swing(limbs){
  const hips=limbs[0].thigh.parent;
  let list=panels.get(hips);
  if(!list)panels.set(hips,list=PANELS.map(n=>hips.children.find(b=>b.name===n)));
  for(const {s,thigh,knee,foot} of limbs){
    thigh.updateMatrix();knee.updateMatrix();
    const top=apply(thigh.matrix,knee.position.toArray()),end=apply(thigh.matrix,apply(knee.matrix,foot.position.toArray()));
    let front=0,back=0;
    const clear=(y,z)=>{
      const d=PIVOT-.9-y;
      front=max(front,atan2(z+BOOT,d)-hang(0,hypot(d,z+BOOT)));
      back=max(back,atan2(BOOT-z,d)-hang(1,hypot(d,BOOT-z)));
    };
    clear(top[1]/2,top[2]/2);
    for(const t of [0,.25,.5,.75,1])clear(mix(top[1],end[1],t),mix(top[2],end[2],t));
    list[s>0?0:1].rotation.x=-front;list[s>0?2:3].rotation.x=back;
  }
}
// Front of the bodice at `x`, for what is sewn flat onto it.
const chest=(x,y,off=0,face=1)=>{const r=at(bodice,y);return r[3]+face*(r[2]+off)*sqrt(max(0,1-(x/(r[1]+off))**2))};
// A point on the skirt at ring angle `a`, `off` metres proud of the cloth.
const onCloth=(a,y,off)=>{const r=at(skirt,y);return [(r[1]+off)*sin(a),y,r[3]+(r[2]+off)*cos(a)]};
// The loan book in the left hand, in metres from the wrist: the fingers lie
// across its front cover and it stands up past the thumb.
export const BOOK={x:-.0155,y:-.122,z:.046,thick:.011,tall:.054,long:.085};
const H=[.258,.868,.035];

const digits=new WeakMap();
const fingersOf=hand=>{
  let list=digits.get(hand);
  if(!list)digits.set(hand,list=['Index','Middle','Ring','Little','Thumb'].map(n=>{
    const a=hand.children.find(b=>b.name.endsWith(n+'1'));
    return [a,a.children.find(b=>b.name.endsWith(n+'2'))];
  }));
  return list;
};
// How far each finger is out while she counts: a closed hand, index first, thumb last, then all fold again.
export const counted=t=>{const beat=(t*2.1)%7;return [0,1,2,3,4].map(i=>ease(i+1,i+1.4,beat)*(1-ease(6.45,6.9,beat)))};

export const shuo={
  face,
  joints({bone,hips}){for(const name of PANELS)bone(hips,name,0,PIVOT-.9,0)},
  build(add){
    let S=part(add,'Skin');
    loft(S,[[1.395,.056,.056,-.004],[1.445,.05,.051,.002],[1.49,.05,.052,.006],[1.53,.046,.049,.004]],{n:12,color:lit(C.skin,.92),
      weight:p=>p[1]>1.47?rig.pair('Neck','Head',ease(1.475,1.5,p[1])):rig.pair('Chest','Neck',ease(1.4,1.44,p[1]))});
    for(const s of [-1,1])loft(S,onArm(s,[[.9,.031,.034],[.868,.028,.031]]),{n:12,color:C.skin,weight:armWeight(s)});
    S.done();
    hands(add,{tone:bare(C.skin),girth:1.06,name:'Hands'});

    S=part(add,'Dress');
    loft(S,bodice,{n:24,fine:2,color:(p,a)=>lit(C.plum,.9+.1*cos(a)),weight:trunk});
    S.done();
    S=part(add,'Skirt');
    // Box pleats deepen towards the hem, more so behind.
    const pleat=(p,a,v)=>{const fold=cos(16*a),deep=(1-v)*(.014+.012*max(0,-cos(a)));p[0]*=1+deep*fold;p[2]*=1+deep*fold;return fold};
    loft(S,skirt,{n:48,fine:3,weight:skirtWeight,color:C.plum,warp:(p,a,v)=>{const fold=pleat(p,a,v);return .84+.16*fold*(1-v)+.08*v}});
    // One gold ribbon above the hem, a paler line along its top edge; it follows the pleats.
    loft(S,onSkirt([.336,.347,.3475,.352],.004),{n:48,color:p=>p[1]>.3472?tint(C.gold,C.cream,.4):C.gold,weight:skirtWeight,warp:(p,a)=>{pleat(p,a,(p[1]-HEM)/.28)}});
    S.done();

    // A deep cowl, rolled high behind the neck and pinned with amber in front.
    S=part(add,'Cowl');
    loft(S,cowl,{n:26,fine:2,color:C.plum,weight:p=>rig.pair('Chest','Neck',ease(1.42,1.49,p[1])),
      warp:(p,a,v)=>{p[1]-=.034*max(0,cos(a))**2*ease(.25,1,v);return .9+.12*cos(3*a+p[1]*70)}});
    loft(S,[1.262,1.3,1.345,1.39,1.43].map(y=>[y,1,1]),{n:10,arc:[-1,1],weight:trunk,color:(p,a,v)=>lit(C.plum,.8+.12*v+.06*cos(5*a)),
      warp:p=>{const x=mix(.03,.118,ease(1.262,1.4,p[1])**.6)*p[0]/sin(1);p[2]=chest(x,p[1],.014,-1);p[0]=x}});
    gem(S,[0,1.362,at(cowl,1.372)[3]+at(cowl,1.372)[2]+.004],[.024,.03],C.brass,'#c65a1f','Chest');
    S.done();

    S=part(add,'Sleeves');
    for(const s of [-1,1]){
      const w=armWeight(s);
      loft(S,onArm(s,[[1.426,.03,.034],[1.41,.058,.062],[1.37,.076,.08],[1.29,.086,.09],[1.2,.09,.094],[1.12,.086,.09],[1.05,.07,.074],[1.012,.05,.053]]),
        {n:18,fine:2,color:C.cream,weight:w,top:true,warp:(p,a,v)=>.9+.1*cos(8*a+v*5)});
      loft(S,onArm(s,[[1.014,.05,.053],[.998,.045,.048]]),{n:18,color:lit(C.cream,.9),weight:w});
      // Plum cuff with gold piping and two buttons on the back of the wrist.
      loft(S,onArm(s,[[1.0,.046,.049],[.95,.043,.046],[.905,.039,.042],[.886,.037,.04]]),{n:14,fine:2,color:(p,a)=>lit(C.plum,.88+.12*cos(a)),weight:w});
      for(const [y,r] of [[.986,.0475],[.888,.0395]])loft(S,onArm(s,[[y,r,r+.003],[y+.009,r,r+.003]]),{n:14,color:C.gold,weight:w});
      for(const y of [.962,.928])stud(S,[armX(s,y)+s*.044,y,armZ(y)],.0075,C.gold,s<0?'RightForeArm':'LeftForeArm');
    }
    S.done();

    // Pincushion strapped to the left wrist, pins outwards.
    S=part(add,'Pincushion');
    loft(S,onArm(1,[[.9,.0415,.0445],[.922,.0425,.0455]]),{n:14,color:C.leather,weight:'LeftForeArm'});
    ball(S,[armX(1,.911)+.049,.911,armZ(.911)],[.014,.019,.021],{n:10,l:6,color:(p,a,v)=>lit(C.pin,.8+.3*v),weight:'LeftForeArm'});
    for(const [y,z] of [[.919,-.006],[.906,.008],[.913,.001]])ball(S,[armX(1,.911)+.065,y,armZ(.911)+z],[.0035,.0035,.0035],{n:5,l:3,color:C.gold,weight:'LeftForeArm'});
    S.done();

    S=part(add,'Apron');
    // Bib: a flat panel draped on the bodice, a stitched border all round.
    const stitch=(edge,along)=>edge?(sin(along)>0?.72:.96):1;
    loft(S,[1.084,1.14,1.2,1.26,1.31,1.352].map(y=>[y,1,1]),{n:10,arc:[-1,1],weight:trunk,
      color:(p,a,v)=>lit(C.ochre,stitch(abs(a)>.78||v>.9,abs(a)>.78?p[1]*260:a*40)),
      warp:p=>{const x=mix(.13,.114,ease(1.07,1.35,p[1]))*p[0]/sin(1);p[2]=chest(x,p[1],.009);p[0]=x}});
    for(const s of [-1,1]){
      // Straps: over the shoulder from the bib corner, buckled to the back of the dress.
      sweep(S,[[s*.096,1.34,chest(.096,1.34,.011),.004,.019],[s*.1,1.39,chest(.1,1.39,.013),.004,.019],[s*.1,1.44,.03,.004,.019],
        [s*.097,1.436,-.05,.004,.019],[s*.09,1.36,-.118,.004,.019],[s*.088,1.25,-.134,.004,.019]],{n:6,fine:2,up:[1,0,0],color:C.tan,weight:trunk});
      box(S,[s*.096,1.335,chest(.096,1.335,.017)],[.016,.012,.003],{color:C.brass,weight:'Chest'});
      box(S,[s*.088,1.262,-.139],[.016,.013,.003],{color:C.brass,weight:'Chest'});
    }
    loft(S,onSkirt([.455,.5,.62,.76,.9,1.0,WAIST],.01),{n:20,fine:2,arc:[-.72,.72],weight:skirtWeight,
      color:(p,a,v)=>lit(C.ochre,stitch(abs(a)>.655||p[1]<.48,abs(a)>.655?p[1]*200:a*70)*(.95+.05*cos(9*a)))});
    // Pocket with the brass shears at its edge, and two mends low on her left.
    loft(S,onSkirt([.775,.84,.905],.017),{n:8,arc:[-.34,.44],weight:skirtWeight,color:(p,a,v)=>lit(C.maroon,v>.78?.74:1)});
    loft(S,onSkirt([.495,.503,.567,.575],.015),{n:8,arc:[.16,.42],weight:skirtWeight,color:(p,a,v)=>tint(C.green,C.cream,p[1]<.499||p[1]>.571||a<.17||a>.41?.55:0)});
    loft(S,onSkirt([.54,.548,.617,.625],.019),{n:8,arc:[.33,.61],weight:skirtWeight,color:(p,a,v)=>tint(C.deep,C.cream,p[1]<.544||p[1]>.621||a<.34||a>.6?.55:0)});
    S.done();

    S=part(add,'Shears');
    for(const s of [-1,1]){
      const a0=-.27+s*.045,loop=[];
      for(let i=0;i<=10;i++){const t=TAU*i/10;loop.push([...onCloth(a0+.055*sin(t),.965+.024*cos(t),.024),.0042])}
      sweep(S,loop,{n:5,color:C.gold,weight:p=>skirtWeight(p,a0),caps:false,up:[0,0,1]});
      sweep(S,[[...onCloth(a0,.942,.024),.0045],[...onCloth(-.27-s*.03,.87,.024),.0052]],{n:5,color:C.brass,weight:p=>skirtWeight(p,a0)});
    }
    S.done();

    S=part(add,'Belt');
    const girth=y=>{const r=at(y>WAIST?bodice:skirt,y);return [y,r[1]+.015,r[2]+.015,r[3]]};
    loft(S,[girth(1.045),girth(1.066),girth(1.088)],{n:26,color:(p,a)=>lit(C.belt,.9+.1*cos(3*a)),weight:'Hips'});
    for(const z of [1,-1]){
      const ring=[],r=girth(1.066);
      for(let i=0;i<=10;i++){const t=TAU*i/10;ring.push([.028*sin(t),1.066+.023*cos(t),r[3]+z*(r[2]+.005),.0046])}
      sweep(S,ring,{n:5,color:C.gold,weight:'Hips',caps:false,up:[0,0,1]});
    }
    for(const s of [-1,1]){
      const a=s*2.45,r=at(skirt,1.0);
      pouch(S,[(r[1]+.024)*sin(a),.995,(r[2]+.024)*cos(a)],[.048,.05,.024],C.leather,C.gold,'Hips',a);
    }
    S.done();

    S=part(add,'Legs');
    hose(S,{color:C.hose});
    boots(S,{leather:C.boot,sole:'#3a2620',trim:C.gold,top:.34,fold:.03,girth:1.28});
    // A full round toe cap, as on her worn work boots.
    for(const s of [-1,1])ball(S,[s*.093,.05,.122],[.057,.04,.06],{n:12,l:6,color:(p,a,v)=>lit(C.boot,.86+.2*v),weight:s<0?'RightFoot':'LeftFoot'});
    S.done();

    // Loan book: two boards, the page block, a cord round the middle and two
    // wooden tickets standing out of the top.
    S=part(add,'Book');
    const bx=H[0]+BOOK.x,by=H[1]+BOOK.y,bz=H[2]+BOOK.z,{thick,tall,long}=BOOK;
    for(const s of [-1,1])box(S,[bx+s*(thick-.0015),by,bz],[.0015,tall,long],{color:C.maroon,weight:'LeftHand'});
    box(S,[bx,by+.002,bz],[thick-.003,tall-.004,long-.004],{color:C.page,weight:'LeftHand'});
    box(S,[bx,by-tall+.002,bz],[thick,.002,long],{color:lit(C.maroon,.8),weight:'LeftHand'});
    box(S,[bx,by,bz+.012],[thick+.0012,tall+.0012,.004],{color:C.tan,weight:'LeftHand'});
    for(const [y,l] of [[.022,.024],[-.014,.016]])box(S,[bx,by+y,bz+long+l*.5],[.002,.014,l*.5+.006],{color:C.wood,weight:'LeftHand'});
    S.done();

    const K=skullOf(face),E=face.eye,u=K.unit;
    head(add,K);
    // Hairline: across the brow, over the ears, then down behind them to the nape.
    const line=a=>{const d=abs(a)/DEG;return d<60?mix(172,150,ease(12,60,d)):d<78?mix(150,103,ease(60,78,d)):d<106?103:mix(103,32,ease(106,124,d))};
    // Her hair stands off the skull over the temples and most behind the ears.
    const full=(a,y)=>4+(15*ease(40,80,abs(a)/DEG)+33*ease(100,126,abs(a)/DEG))*sin(PI*clip((172-y)/152))**.8;
    S=part(add,'HairCap');
    S.grid(36,10,(q,v)=>{
      const a=(2*q-1)*PI,y=mix(line(a),231.5,v**.85);
      return [v?K.surf(a,y,full(a,y),84):K.surf(a,y,.5),lit(C.hair,.76+.12*sin(11*a+v*3)+.1*v),'Head'];
    });
    S.done();
    // Stations that ride the shell: [heading°, height, extra lift], then widths.
    const flow=(pts,ws,side=1)=>pts.map(([a,y,e=0],i)=>[side*a,y,full(a*DEG,y)+2+e,ws[i],ws[i]*.4]);
    const laid=(pts,ws,side=1)=>pts.map(([a,y,l],i)=>[side*a,y,l,ws[i],ws[i]*.4]);
    // Parted over her right brow: dark waves to the left temple, grey to the right.
    sheaf(add,K,'Fringe',4,flow([[-12,186],[4,172,2],[24,160,3],[44,148,3],[58,132,1]],[7,10,11,8,1]),
      flow([[-8,190],[10,180,1],[32,170,2],[54,158,2],[70,140,1]],[7,10,11,8,1]),{color:tint(C.hair,'#7a4a40',.25),jitter:3});
    sheaf(add,K,'Streak',3,flow([[-16,186],[-28,172,2],[-44,158,3],[-58,142,3],[-68,122,1]],[6,9,9,7,1]),
      flow([[-20,184],[-36,168,2],[-54,152,3],[-68,134,3],[-76,112,1]],[6,9,9,7,1]),{color:C.grey,jitter:3});
    sheaf(add,K,'StreakLeft',1,flow([[50,168],[66,150,3],[84,130,3],[100,112,3],[114,96,1]],[3,4.5,4.5,3.5,.8]),
      flow([[50,168],[66,150,3],[84,130,3],[100,112,3],[114,96,1]],[3,4.5,4.5,3.5,.8]),{color:C.grey});
    for(const s of [-1,1]){
      const R=s<0?'Right':'Left';
      // Wisps in front of the ear.
      sheaf(add,K,'Wisp'+R,2,laid([[64,150,3],[72,124,4],[76,98,5],[75,76,6],[71,58,5]],[4,5,5,4,.8],s),
        laid([[70,148,3],[79,122,4],[83,96,5],[82,72,6],[78,52,5]],[4,5,5,4,.8],s),{color:lit(C.hair,1.1)});
      // Waves swept back over the ear to the nape.
      sheaf(add,K,'Side'+R,5,flow([[60,166],[82,140,1],[104,112,3],[122,80,5],[130,50,9]],[9,13,14,12,3],s),
        flow([[96,178],[118,150,1],[134,116,3],[144,82,4],[148,48,7]],[9,13,14,12,3],s),{color:C.hair,jitter:5});
      // Drawn up from the nape into the bun.
      sheaf(add,K,'Nape'+R,4,flow([[134,44],[144,82,2],[156,120,2],[166,150,1]],[5,12,13,9],s),
        flow([[176,40],[177,80,2],[178,120,2],[179,150,1]],[5,12,13,9],s),{color:lit(C.hair,.92),floor:0});
    }
    // Bun: a coil with some depth to it, high on the back of the head.
    S=part(add,'Bun');
    ball(S,K.P(0,174,-148),[54*u,58*u,52*u],{n:18,l:10,weight:'Head',color:(p,a,v)=>lit(C.hair,.7+.22*sin(5*a+v*9)**2+.12*v)});
    const coil=[];
    for(let i=0;i<=26;i++){const t=TAU*i/26*2,r=42-28*i/26;coil.push([...K.P(r*sin(t),174+r*cos(t)*1.1,-148-52*sqrt(max(0,1-(r/54)**2))-1.5),3.2*u])}
    sweep(S,coil,{n:5,color:lit(C.hair,1.14),weight:'Head',up:[0,0,1]});
    S.done();

    // Beret: a soft felt cushion wider than her head, slouched to her right and back.
    // Its underside runs in from the rim to a band that sits on the hair.
    const B=[-12,190,-24],BR=[124,66,126],round=x=>Math.sign(x)*abs(x)**.9;
    const onBeret=(a,b,lift=0)=>{
      const x=(BR[0]+lift)*sin(a)*round(cos(b)),y=(BR[1]+lift)*round(sin(b)),z=(BR[2]+lift)*cos(a)*round(cos(b));
      return K.P(B[0]+x-.16*y,B[1]+y+.16*x+.08*z,B[2]+z-.08*y);
    };
    S=part(add,'Beret');
    S.grid(32,12,(q,v)=>{
      const a=TAU*q,puff=3*cos(3*a+1)+2*sin(5*a);
      if(v<.26){
        const yb=163+12*sin(a)+6*cos(a),band=K.surf(a,yb,full(a,yb)+4,84),rim=onBeret(a,-.42,0),t=ease(0,.26,v)**.8;
        return [band.map((c,i)=>mix(c,rim[i],t)),lit(C.beret,.66+.1*t),'Head'];
      }
      const b=mix(-.42,PI/2,(v-.26)/.74);
      return [onBeret(a,b,puff*max(0,cos(b))),lit(C.beret,.8+.16*v+.05*cos(7*a)*sin(PI*v)),'Head'];
    },true);
    S.done();
    // Laurel sprig pinned at her left: four leaves fanned round two brass berries.
    S=part(add,'Laurel');
    for(const [a1,b1] of [[42,.42],[58,.5],[76,.38],[84,.12]]){
      const p=onBeret(62*DEG,-.02,1),q=onBeret(a1*DEG,b1,2),m=onBeret((62+a1)/2*DEG,b1/2,4.5),n=onBeret(62*DEG,.2,30);
      sweep(S,[[...p,.0012,.0008],[...m,.011,.0024],[...q,.001,.0006]],{n:6,fine:2,color:(r,g,v)=>lit(C.green,.8+.35*v),weight:'Head',
        up:[n[0]-p[0],n[1]-p[1],n[2]-p[2]]});
    }
    for(const [a,b] of [[60,-.04],[66,.02]])ball(S,onBeret(a*DEG,b,4),[.0068,.0068,.0068],{n:7,l:4,color:(p,g,v)=>lit(C.gold,.8+.4*v),weight:'Head'});
    S.done();

    // Spectacles: round rims that stand off the face, a bridge over the nose
    // and a temple arm to the top of each ear, hooked behind it.
    S=part(add,'Glasses');
    const gx=E.x+2,gy=E.y-7,R=29,rx=27.5,wire=1.5*u,ear=face.ear.y+16.5;
    const plane=max(...Array.from({length:24},(_,i)=>K.depth(gx+rx*sin(TAU*i/24),gy+R*cos(TAU*i/24))))+2.8;
    const lens=(x,y)=>max(K.depth(x,y)+2.6,plane-.24*max(0,abs(x)-gx));
    for(const s of [-1,1]){
      const rim=[];
      for(let i=0;i<=24;i++){const t=TAU*i/24,x=s*(gx+rx*sin(t)),y=gy+R*cos(t);rim.push([...K.P(x,y,lens(x,y)),wire])}
      sweep(S,rim,{n:6,color:(p,a)=>lit(C.brass,.9+.3*max(0,cos(a))),weight:'Head',caps:false,up:[0,0,1]});
      const x0=gx+rx,a0=asin(min(.98,(x0+1)/K.row(gy+4)[1])),arm=[[...K.P(s*x0,gy+4,lens(x0,gy+4)),wire]];
      for(let i=1;i<=5;i++){const t=i/5;arm.push([...K.surf(s*mix(a0,93*DEG,t),mix(gy+4,ear+2.4,t),mix(4.4,2.6,t)),wire*.95])}
      arm.push([...K.surf(s*99*DEG,ear+2.4,2.5),wire*.95],[...K.surf(s*105*DEG,ear+1.6,2.4),wire*.9],[...K.surf(s*109.5*DEG,ear-5.5,2.2),wire*.85],[...K.surf(s*111*DEG,ear-15,2.2),wire*.6]);
      sweep(S,arm,{n:5,fine:2,color:C.brass,weight:'Head',up:[0,1,0]});
    }
    const bridge=[];
    for(let i=0;i<=6;i++){const x=mix(-(gx-rx),gx-rx,i/6),y=gy+6+2.4*(1-(2*i/6-1)**2);bridge.push([...K.P(x,y,max(lens(x,y),K.depth(x,y)+2.8)),wire])}
    sweep(S,bridge,{n:5,color:C.brass,weight:'Head',caps:false,up:[0,1,0]});
    S.done();
  },
  // The left hand lays its fingers across the loan book's cover. The right one
  // counts off on its fingers while she talks and rests half open otherwise.
  hands({fingers,t,gesture,walk,limbs}){
    const list=fingersOf(limbs[0].hand),hold=fingersOf(limbs[1].hand);
    if(!list.open){
      fingers({time:0,shield:false,weapon:false,right:{open:1,grip:0}});
      list.open=list.map(([a,b])=>[a.quaternion.clone(),b.quaternion.clone()]);
    }
    fingers({time:t,shield:false,weapon:false,right:{open:.18*(1-gesture),grip:mix(.22,.94,gesture)}});
    const out=counted(t);
    list.forEach(([a,b],i)=>{a.quaternion.slerp(list.open[i][0],gesture*out[i]);b.quaternion.slerp(list.open[i][1],gesture*out[i])});
    // Four fingers flat on the cover, the thumb along the top edge of the book.
    hold.forEach(([a,b],i)=>{
      if(i<4){a.rotation.set(0,0,.025);b.rotation.set(0,0,0)}
      else{a.rotation.set(-1.15,-.2,-.15,'ZXY');b.rotation.set(.05,.14,0,'XZY')}
    });
    // Her arms reach round a fuller apron than the shared rest pose allows for, further still on a stride.
    for(const {arm} of limbs)arm.rotation.x-=.14+.2*walk;
    swing(limbs);
  }
};
