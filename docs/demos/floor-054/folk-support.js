// MIT · ai_assisted: true · human_reviewed: true
// Three supporting figures after the 2027 support sheet, cut with the street
// cutter: the innkeeper (a `hemo` guest with no look), the woman at the south
// window (a `shuo` guest) and the shield trainee (a `zhou` guest). The round
// shield hangs from the `Shield` joint that actors.js already gives the trainee.
import {part,sweep,ball,lit,tint,clip,mix,TAU} from './folk-form.js';
import {glove} from './folk-hands.js';
import {stud} from './folk-wear.js';
import {figure,faceOf,strand,locks,bun,bob,putUp,cropped,updo,leaf,GOLD,CREAM} from './folk-street.js';
const {sin,cos,PI,abs}=Math,RAD=PI/180;

// A sash bow on the small of the back: two loops, a knot and two tails.
function bow(S,y,z,color,drop=.2){
  for(const s of [-1,1]){
    sweep(S,[[s*.012,y,z-.006,.01,.014],[s*.062,y+.026,z-.026,.012,.03],[s*.108,y+.004,z-.018,.012,.026],[s*.064,y-.022,z-.012,.01,.024],[s*.014,y-.004,z-.004,.008,.012]],
      {n:5,fine:2,up:[0,0,1],color:(p,a)=>lit(color,.82+.18*cos(a)),weight:'Hips'});
    sweep(S,[[s*.014,y-.008,z-.006,.008,.016],[s*.034,y-drop*.5,z-.026,.008,.02],[s*.048,y-drop,z-.044,.006,.024]],{n:4,fine:2,up:[0,0,1],color:lit(color,.9),weight:'Hips'});
  }
  ball(S,[0,y,z-.014],[.02,.018,.014],{n:8,l:4,color:lit(color,1.08),weight:'Hips'});
}
// A sprig of gold leaves pinned in the hair.
function sprig(S,K,a,y,lift,turn=1){
  for(const [da,dy] of [[0,0],[10,8],[-9,9],[20,2],[-18,3]])leaf(S,K,a,y,a+turn*da*1.6,y+18+dy,lift,GOLD);
}
// Gold braid laid on the front of the chest: a thin strip from `y0` up to `y1` at `x`.
const braid=(S,chest,x,y0,y1,weight='Chest')=>sweep(S,[y0,(y0+y1)/2,y1].map(y=>[x,y,chest(abs(x),y,.004),.005,.002]),{n:4,up:[0,0,1],color:GOLD,weight,caps:false});

// The innkeeper: maroon vest over a cream blouse, red pleated skirt, cream apron, round glasses.
const HOST={hair:'#3a2a2c',wine:'#6e2238',red:'#a8433c',skin:'#f3cba6'};
export const innhost=figure({torso:'woman',girth:1.04,top:HOST.wine,yoke:{from:1.385,color:CREAM},collar:CREAM,ruff:true,
  sleeve:{full:CREAM,cuff:HOST.wine},
  skirts:[[1.13,.3,.285,(p,a,v)=>p[1]<.38?HOST.wine:HOST.red,{pleats:16}]],
  apron:{color:CREAM,half:.92,hem:.52},
  legs:{laces:true,top:.42},
  face:faceOf(HOST.skin,HOST.hair,{hairline:updo,wide:1.04,jaw:1.04,chinWide:1.28,cheek:2.8,rosy:.32,
    eye:{color:'#6a4a2e',w:17.6,up:11.4,down:6.6,tilt:.02},brow:{inner:[17,112],arch:[37,116],tail:[56,112.5],thick:1.3},mouth:{w:13.5,curl:1.7}}),
  hair(add,K){
    putUp(add,K,HOST.hair,{part:-14,strands:1,long:60});
    let S=part(add,'Bun');
    bun(S,K,[0,104,-112],[42,38,30],HOST.hair);bun(S,K,[0,100,-138],[22,22,14],lit(HOST.hair,1.1));
    S.done();
    S=part(add,'Pin');sprig(S,K,118,128,8);S.done();
  },
  extra(add,K,{chest,waistY}){
    const E=K.f.eye;
    // Wire glasses: two rims, a bridge and temples to the ears.
    let S=part(add,'Glasses');
    const wire=(path,n=3)=>sweep(S,path.map(q=>[...q,.0011]),{n,color:'#c9a24a',weight:'Head',caps:false});
    for(const s of [-1,1]){
      const ring=[];for(let i=0;i<=12;i++){const q=TAU*i/12;ring.push(K.on(s*E.x+17*sin(q),E.y+1+15*cos(q),7))}
      wire(ring);
      wire([K.on(s*(E.x+17),E.y+2,7),K.surf(s*70*RAD,E.y+7,3),K.surf(s*92*RAD,E.y+9,3)]);
    }
    wire([K.on(-(E.x-17),E.y+3,7),K.on(0,E.y+5,8.5),K.on(E.x-17,E.y+3,7)]);
    S.done();
    // Neckerchief with a gold medal, buttons, and the sash bow behind.
    S=part(add,'Kerchief');
    for(const s of [-1,1])sweep(S,[[s*.05,1.44,.052,.012,.006],[s*.03,1.405,chest(.03,1.4,.012),.016,.006],[0,1.372,chest(0,1.385,.014),.014,.008],[-s*.022,1.318,chest(.02,1.34,.014),.017,.005],[-s*.03,1.29,chest(.03,1.285,.01),.004,.003]],
      {n:5,fine:2,up:[0,0,1],color:(p,a)=>lit(HOST.wine,.86+.14*cos(a)),weight:'Chest'});
    ball(S,[0,1.352,chest(0,1.385,.024)],[.024,.024,.006],{n:10,l:4,color:(p,a,v)=>lit(GOLD,.8+.5*v),weight:'Chest'});
    for(const y of [1.17,1.22,1.27])stud(S,[0,y,chest(0,y,.006)],.008,GOLD,'Spine');
    // Gold braid down the two front edges of the vest.
    for(const s of [-1,1]){braid(S,chest,s*.06,1.14,1.26,'Spine');braid(S,chest,s*.06,1.26,1.38)}
    bow(S,waistY+.03,-.1,HOST.wine);
    S.done();
  }});

// The woman at the south window: blue dress, navy apron, a cream and navy shawl, grey curls.
const WIN={hair:'#a9a4a0',blue:'#4a6aa6',navy:'#2a3058',skin:'#f0c7a4',amber:'#e08a2a'};
export const southwindow=figure({torso:'woman',girth:1.06,top:WIN.blue,collar:CREAM,ruff:true,
  sleeve:{full:WIN.blue,cuff:WIN.navy},
  // Cream over her right shoulder, navy over her left; laurel along the cream edge.
  cape:{wide:.292,point:.03,gem:WIN.amber,color:CREAM,under:WIN.navy,fringe:CREAM,braid:.022},
  skirts:[[1.13,.32,.29,(p,a,v)=>abs(p[1]-.4)<.012?GOLD:WIN.blue,{pleats:14}]],
  apron:{color:WIN.navy,half:.8,hem:.47},
  legs:{laces:true,top:.42},
  face:faceOf(WIN.skin,WIN.hair,{columns:28,wide:1.05,jaw:1.06,chinWide:1.3,cheek:3,rosy:.3,socket:2.6,
    eye:{color:'#6a7686',w:16.6,up:9.8,down:6,tilt:-.03,lash:1.5,wing:.06,rest:.2},brow:{inner:[17,110.5],arch:[37,115.5],tail:[57,110],thick:1.4,color:'#8e8984'},
    nose:{out:7,wide:7},mouth:{w:14,curl:1.9,tone:.3},
    // Laugh lines, crow's feet and two lines on the brow.
    paint(c,x,y,k){
      const ax=abs(x),line=.4*clip(1-abs(ax-(15+(66-y)*.5))/2.6)*clip((y-40)/6)*clip((70-y)/6)
        +.4*clip(1-abs(y-93-(ax-52)*.45)/2.2)*clip((ax-52)/4)*clip((66-ax)/4)+.26*clip(1-abs(y-147)/2.4)*clip((34-ax)/8)+.2*clip(1-abs(y-158)/2.4)*clip((28-ax)/8);
      return k>0?tint(c,'#a5705c',clip(line)):c;
    }}),
  hair(add,K){
    bob(add,K,WIN.hair,{end:52,curl:9,part:18,flare:18,fringe:158});
    let S=part(add,'Bun');
    bun(S,K,[0,118,-116],[46,40,32],WIN.hair);
    // Amber drops.
    for(const s of [-1,1])ball(S,K.P(s*(K.row(66)[1]+3),58,-6),[.005,.009,.005],{n:6,l:4,color:(p,a,v)=>tint(WIN.amber,'#ffe9a8',.5*v),weight:'Head'});
    S.done();
    S=part(add,'Pin');sprig(S,K,74,176,21);S.done();
  },
  extra(add,K,{waistY}){
    const S=part(add,'Sash');bow(S,waistY+.03,-.102,WIN.navy,.26);S.done();
  }});

// The shield trainee: quilted navy vest, cream sleeves, leather gloves, a round shield on the left arm.
const TR={hair:'#6b4630',navy:'#2f3b68',skin:'#f2c9a2',leather:'#7a4a30',wood:'#b07a45',brass:'#d8a53c'};
// actors.js keeps the `Shield` joint level and facing ahead whatever the arm
// does, so the plate cannot follow the forearm. Its centre is where the closed
// left fist sits in that joint's space while he guards (and close behind which
// it hangs at rest), and the hollow boss is what the fist goes into: centre of
// the rim plane, radius, boss radius.
export const SHIELD={at:[.248,.723,.195],r:.235,boss:.085};
export const trainee=figure({torso:'man',girth:.98,top:TR.navy,
  sleeve:{color:CREAM,cuff:TR.leather,cap:TR.navy},gloves:glove(TR.leather,tint(TR.leather,'#3a2418',.5)),
  skirts:[[1.07,.84,.176,TR.navy,{pleats:0}]],
  legs:{hose:'#2b3358',laces:true,top:.4,cuff:.07},seat:'#2b3358',slim:.95,
  face:faceOf(TR.skin,TR.hair,{height:.256,wide:1.03,jaw:1.06,chinWide:1.34,cheek:2.6,rosy:.26,
    eye:{color:'#c98a2a',w:18.4,up:12.4,down:7,iris:9.8,lash:1.6,wing:.06},brow:{inner:[15,112.5],arch:[36,118],tail:[57,113.5],thick:2.3},
    nose:{out:6,wide:6.2},mouth:{w:14,curl:1.8,tone:.3}}),
  hands({fingers,t,gesture,state={},limbs}){
    // The shield arm does not swing back past his side: the plate would go through the thigh.
    const arm=limbs[1].arm;arm.rotation.x=Math.min(arm.rotation.x,.06);
    fingers({time:t,shield:false,weapon:false,left:{open:0,grip:state.guard?1:.7},
      // The hilt is 19 mm thick, thicker than a full fist closes on.
      right:state.sheathed&&!state.attack&&!state.guard?{open:.18+.5*gesture,grip:.22}:{open:0,grip:.86}});
  },
  hair(add,K){
    cropped(add,K,TR.hair,{fringe:[-64,60],drop:146,side:70,nape:40,wild:6});
    locks(add,K,'Tufts',4,strand([[-110,226,4],[-120,234,13],[-132,228,24],[-142,214,30]],[11,12,9,.8]),strand([[110,226,4],[120,234,13],[132,228,24],[142,214,30]],[11,12,9,.8]),
      {color:tint(TR.hair,'#b07a4a',.2),floor:0});
  },
  extra(add,K,{chest,waistY}){
    let S=part(add,'Straps');
    // Gold braid on the front edges and the armholes, toggles, and a leather strap over each shoulder.
    for(const s of [-1,1]){braid(S,chest,s*.012,1.09,1.24,'Spine');braid(S,chest,s*.012,1.24,1.4)}
    for(const y of [1.16,1.22,1.28,1.34])sweep(S,[[-.032,y,chest(.03,y,.008),.006],[0,y,chest(0,y,.012),.007],[.032,y,chest(.03,y,.008),.006]],{n:5,color:GOLD,weight:'Chest'});
    for(const s of [-1,1])sweep(S,[[s*.088,1.2,chest(.088,1.2,.008),.003,.014],[s*.094,1.33,chest(.094,1.33,.008),.003,.014],[s*.1,1.412,.03,.003,.014],[s*.1,1.418,-.03,.003,.014],
      [s*.094,1.33,-.108,.003,.014],[s*.088,1.2,-.11,.003,.014]],{n:4,up:[1,0,0],color:TR.leather,weight:'Chest'});
    S.done();
    // Round shield: a shallow dome of planks, a bound rim, and a hollow brass boss open behind.
    S=part(add,'Shield');
    const [cx,cy,cz]=SHIELD.at,r=SHIELD.r,hub=SHIELD.boss,n=18;
    const dome=q=>q<hub?.06+.045*cos(PI/2*q/hub):.055*(1-((q-hub)/(r-hub))**2);
    const rows=[0,.3,.6,.85,1].map(t=>[hub*t,dome(hub*t-1e-6),0]).concat([[hub+.006,.05,1]],[.25,.5,.75,.93].map(t=>[mix(hub,r,t),dome(mix(hub,r,t)),1]),
      [[r-.012,.008,2],[r,.004,2],[r+.004,-.006,2],[r-.012,-.008,2]],[.8,.5,.2,0].map(t=>[mix(hub,r,t),dome(mix(hub,r,t)+1e-6)-.012,3]));
    S.grid(n,rows.length-1,(u,v,i,j)=>{
      const [q,z,kind]=rows[j],a=TAU*u,x=q*sin(a),y=q*cos(a);
      const c=kind===0?lit(TR.brass,.8+3.2*z):kind===2?lit('#8a6a3a',.9+.1*cos(8*a)):lit(TR.wood,(kind===3?.66:1)*(.86+.14*sin(x*95)));
      return [[cx+x,cy+y,cz+z],c,'Shield'];
    },true);
    S.done();
    // The grip bar across the hollow and a strap beside it. He holds the bar, so they are checked apart from the plate.
    S=part(add,'ShieldGrip');
    sweep(S,[[cx-hub,cy,cz+.034,.008],[cx,cy,cz+.03,.009],[cx+hub,cy,cz+.034,.008]],{n:6,color:TR.leather,weight:'Shield'});
    sweep(S,[[cx+.13,cy+.05,cz+.02,.003,.016],[cx+.13,cy+.025,cz-.012,.003,.016],[cx+.13,cy-.025,cz-.012,.003,.016],[cx+.13,cy-.05,cz+.02,.003,.016]],
      {n:4,fine:2,up:[1,0,0],color:TR.leather,weight:'Shield'});
    S.done();
  }});

export const support={innhost,southwindow,trainee};
