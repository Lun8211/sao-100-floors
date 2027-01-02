// MIT · ai_assisted: true · human_reviewed: true
// Hemo, who sells osmanthus from a basket on her right arm. Pattern sheet
// after the 2027 turnaround: red kerchief tied in a bow, auburn bob, cream
// puff sleeves and bib apron over a teal dress, and a mended left glove.
import {part,loft,sweep,ball,rig,lit,tint,clip,mix,ease,at,TAU} from './folk-form.js';
import {hands,glove} from './folk-hands.js';
import {skullOf,head,dots} from './folk-head.js';
import {cap,sheaf} from './folk-hair.js';
import {hose,boots,stud,gem,pouch,halfShawl,onArm,armWeight,trunk} from './folk-wear.js';
const {sin,cos,PI,abs,max,sqrt}=Math,RAD=PI/180;

const C={cream:'#f1e0c2',teal:'#49726a',deep:'#38575a',pink:'#e98a78',red:'#c4433c',brown:'#74493b',leather:'#8f5238',
  olive:'#8c8049',amber:'#e9a84e',wicker:'#c89b58',skin:'#f6d6bd',hair:'#8f4638',glove:'#c6a57f',legging:'#3c4b50',brass:'#c99a4b'};
// Landmarks from the front view: eyes at 40% of the head, nose 28%, mouth 19%.
export const face={height:.237,chin:1.468,wide:1.13,jaw:1.1,chinWide:1.34,flat:.6,cheek:2.8,socket:1.8,ridge:.3,
  skin:C.skin,blush:'#ee9a86',scalp:C.hair,rosy:.36,lash:'#3a1d1f',
  eye:{x:40,y:93,w:18.4,up:12.8,down:7.2,tilt:.06,peak:.46,full:.7,iris:9.7,color:'#7f8a45',glow:'#e8e29a',lash:2.5,wing:.16,flick:.55,under:.5},
  brow:{inner:[18.5,113.5],arch:[39.5,118.5],tail:[60,112.5],thick:1.35,color:'#6a332f'},
  nose:{root:95,tip:66,out:6.2,wide:6,drop:6},
  mouth:{y:44,w:12,curl:1.2,color:'#d3675f',tone:.45},
  ear:{y:80}};

// Sections shared by the dress and everything that lies on it.
const bodice=[[1.10,.117,.094,0],[1.16,.12,.097,.002],[1.22,.131,.104,.006],[1.285,.144,.113,.012],[1.34,.15,.106,.006],
  [1.385,.148,.088,0],[1.415,.118,.074,-.002],[1.44,.078,.064,-.002],[1.452,.058,.056,0]];
const skirt=[[.52,.252,.205,0],[.56,.246,.2,0],[.7,.222,.18,0],[.85,.19,.152,0],[1,.152,.122,0],[1.08,.128,.103,0],[1.135,.118,.096,0]];
const onSkirt=(ys,off)=>ys.map(y=>{const r=at(skirt,y);return [y,r[1]+off,r[2]+off,r[3]]});
const skirtWeight=(p,a)=>rig.skirt(a,clip((1.135-p[1])/.615),.8);
// Front of the bodice at `x`, for what is sewn flat onto it.
const chest=(x,y,off=0)=>{const r=at(bodice,y);return r[3]+(r[2]+off)*sqrt(max(0,1-(x/(r[1]+off))**2))};
// The basket hangs from the right forearm a hand's width past the elbow, level
// and square to the arm. Its handle rests on the sleeve there, clear of the
// puff above, and the body rides outside the arm.
const J=[-.2459,1.0055,.0146];

export const hemo={
  face,
  level:[['Basket','RightForeArm','RightHand']],
  joints({bone,limbs}){bone(limbs[0].elbow,'Basket',-.0089,-.0985,.0146)},
  build(add){
    let S=part(add,'Skin');
    loft(S,[[1.395,.052,.052,-.004],[1.445,.046,.047,.002],[1.49,.046,.048,.006],[1.53,.043,.046,.004]],{n:12,color:lit(C.skin,.93),
      weight:p=>p[1]>1.47?rig.pair('Neck','Head',ease(1.475,1.5,p[1])):rig.pair('Chest','Neck',ease(1.4,1.44,p[1]))});
    S.done();

    S=part(add,'Dress');
    loft(S,bodice,{n:24,fine:2,color:(p,a)=>lit(C.teal,.9+.1*cos(a)),weight:trunk});
    loft(S,skirt,{n:40,fine:2,weight:skirtWeight,color:C.teal,warp:(p,a,v)=>{
      // Box pleats deepen towards the hem, more so behind.
      const fold=cos(14*a),deep=(1-v)*(.018+.014*max(0,-cos(a)));
      p[0]*=1+deep*fold;p[2]*=1+deep*fold;
      return .86+.14*fold*(1-v)+.06*v;
    }});
    for(const y of [.548,.566])loft(S,onSkirt([y,y+.008],.004),{n:40,color:C.amber,weight:skirtWeight});
    S.done();

    S=part(add,'Cowl');
    loft(S,[[1.395,.094,.084,0],[1.425,.09,.083,.004],[1.452,.075,.073,.008],[1.47,.063,.064,.01],[1.464,.052,.054,.01]],{n:20,fine:2,
      color:C.teal,weight:p=>rig.pair('Chest','Neck',ease(1.41,1.47,p[1])),
      warp:(p,a)=>{p[1]-=.02*max(0,cos(a));return 1+.09*cos(3*a+p[1]*70)}});
    S.done();

    S=part(add,'Sleeves');
    for(const s of [-1,1]){
      const w=armWeight(s);
      loft(S,onArm(s,[[1.431,.006,.008,0,-.01],[1.425,.028,.032,0,-.006],[1.408,.05,.054],[1.37,.064,.068],[1.29,.071,.075],[1.22,.066,.07],[1.16,.054,.057],[1.122,.05,.052]]),
        {n:16,fine:2,color:C.cream,weight:w,top:true,warp:(p,a,v)=>.9+.1*cos(7*a+v*5)});
      loft(S,onArm(s,[[1.124,.052,.054],[1.084,.05,.052]]),{n:16,color:C.cream,weight:w});
      for(const y of [1.093,1.109])loft(S,onArm(s,[[y,.0515,.0535],[y+.008,.0515,.0535]]),{n:16,color:C.pink,weight:w});
      loft(S,onArm(s,[[1.09,.044,.046],[1,.04,.042],[.935,.036,.038],[.9,.034,.036]]),{n:14,fine:2,color:(p,a)=>lit(C.teal,.88+.12*cos(a)),weight:w});
      loft(S,onArm(s,[[.948,.047,.049],[.94,.046,.048],[.905,.041,.043],[.872,.033,.036]]),{n:14,color:(p,a,v)=>lit(C.glove,.9+.1*v),weight:w});
    }
    S.done();
    hands(add,{tone:glove(C.glove,tint(C.glove,'#6f4d38',.5),'Left',C.red),girth:1.06,slim:.93,name:'Gloves'});

    S=part(add,'Apron');
    // Bib: a flat panel draped on the bodice, .08 m to either side.
    loft(S,[1.135,1.2,1.27,1.33].map(y=>[y,1,1]),{n:8,arc:[-1,1],weight:trunk,color:(p,a,v)=>lit(C.cream,abs(a)>.8||v>.93?.86:1),
      warp:p=>{const x=.08*p[0]/sin(1);p[2]=chest(x,p[1],.007);p[0]=x}});
    // Straps cross the shoulders and drop to the back of the waist.
    for(const s of [-1,1])sweep(S,[[s*.072,1.32,chest(.072,1.32,.009),.004,.017],[s*.08,1.385,chest(.08,1.385,.011),.004,.017],[s*.086,1.432,.022,.004,.017],
      [s*.084,1.425,-.05,.004,.017],[s*.078,1.34,-.108,.004,.017],[s*.072,1.16,-.1,.004,.017]],{n:6,fine:2,up:[1,0,0],color:C.cream,weight:trunk});
    loft(S,onSkirt([.57,.62,.72,.85,1,1.08,1.135],.008),{n:22,fine:2,arc:[-1.75,1.75],weight:skirtWeight,
      color:(p,a,v)=>lit(C.cream,abs(a)>1.62||p[1]<.6?.84:.96+.04*cos(9*a))});
    // Leather pocket and the two mends on her right.
    loft(S,onSkirt([.876,.93,.975],.012),{n:5,arc:[-.24,.44],weight:skirtWeight,color:(p,a,v)=>lit(C.brown,v>.8?.78:1)});
    loft(S,onSkirt([.68,.76],.011),{n:3,arc:[-.93,-.55],weight:skirtWeight,color:C.olive});
    loft(S,onSkirt([.615,.7],.013),{n:3,arc:[-1.1,-.72],weight:skirtWeight,color:C.red});
    S.done();

    S=part(add,'Belt');
    loft(S,[[1.112,.124,.101],[1.142,.124,.101]],{n:24,color:C.brown,weight:'Hips'});
    loft(S,[[1.124,.128,.105],[1.152,.128,.105]],{n:14,arc:[-1.75,1.75],color:C.cream,weight:'Hips'});
    for(const s of [-1,1]){
      stud(S,[s*.078,1.138,chest(.078,1.138,.014)],.011,C.brass,'Hips');
      stud(S,[s*.07,1.318,chest(.07,1.318,.013)],.01,C.brass,'Chest');
      stud(S,[s*.072,1.165,-.108],.009,C.brass,'Spine');
      const a=s*2.5;
      pouch(S,[.155*sin(a),1.055,.128*cos(a)],[.034,.04,.02],C.leather,C.brass,'Hips',a);
    }
    const ring=[];
    for(let i=0;i<=8;i++)ring.push([.021*sin(TAU*i/8),1.127+.021*cos(TAU*i/8),-.106,.004]);
    sweep(S,ring,{n:5,color:C.brass,weight:'Hips',caps:false,up:[0,0,1]});
    gem(S,[0,1.352,chest(0,1.352,.016)],[.016,.02],C.brass,'#d9622b','Chest');
    S.done();

    S=part(add,'Legs');
    hose(S,{color:C.legging});
    boots(S,{leather:C.leather,sole:'#4a3128',trim:C.brass,top:.385,fold:.06,stud:true});
    S.done();

    S=part(add,'Basket');
    const [jx,jy,jz]=J,bx=jx-.1,bz=jz-.09,rim=jy-.21,weave=(p,a,v)=>lit(C.wicker,.8+.2*sin(9*a)*sin(v*26));
    loft(S,[[rim-.125,.052,.044,bz,bx],[rim-.118,.07,.058,bz,bx],[rim-.085,.082,.068,bz,bx],[rim-.03,.088,.073,bz,bx],[rim,.09,.075,bz,bx]],
      {n:18,fine:2,color:weave,weight:'Basket',bottom:true});
    loft(S,[[rim-.006,.093,.078,bz,bx],[rim+.006,.093,.078,bz,bx],[rim+.004,.083,.069,bz,bx]],{n:18,color:lit(C.wicker,.78),weight:'Basket'});
    // The handle lies over the forearm, straddles it, and leans back to the body of the basket by her hip.
    sweep(S,[[bx-.086,rim,bz,.007],[bx-.078,rim+.1,bz+.04,.007],[jx-.07,jy-.02,jz-.008,.007],[jx-.05,jy+.055,jz,.007],[jx,jy+.078,jz,.007],
      [jx+.05,jy+.055,jz,.007],[jx+.068,jy-.02,jz-.008,.007],[bx+.088,rim+.09,bz+.045,.007],[bx+.086,rim,bz,.007]],{n:6,fine:2,color:weave,weight:'Basket',caps:false});
    // Blossom heaped to the rim, a few leaves, and the brass latch she presses with her left thumb.
    for(let i=0;i<9;i++){
      const a=TAU*i/9+.3,r=i%3?.052:.02;
      ball(S,[bx+r*sin(a),rim-.002+.006*(i%2),bz+r*.82*cos(a)],[.03,.016,.03],{n:6,l:3,color:i%3?'#f2b53a':'#f6d77a',weight:'Basket'});
    }
    for(const a of [.6,2.6,4.4])sweep(S,[[bx+.03*sin(a),rim+.006,bz+.03*cos(a),.002],[bx+.06*sin(a),rim+.02,bz+.05*cos(a),.017,.003],
      [bx+.09*sin(a),rim+.012,bz+.075*cos(a),.002]],{n:4,color:'#6f8f4f',weight:'Basket'});
    stud(S,[bx,rim-.035,bz+.075],.012,C.brass,'Basket');
    S.done();

    S=part(add,'Shawl');halfShawl(S,{turn:1});S.done();

    const K=skullOf(face);
    head(add,K);
    dots(add,K,[[-27,76,.8],[-20,72,.7],[-35,73,.7],[-23,80,.6],[22,77,.8],[29,72,.7],[37,76,.7],[17,73,.6],[-9,79,.6],[8,80,.6]],tint(C.skin,'#a9573f',.6),'Freckles');
    // The shell is the bob's inner layer: it hangs from cheek level to the jaw line.
    const line=a=>{const t=abs(a)/PI;return t<.3?170:t<.4?mix(170,130,ease(.3,.4,t)):mix(130,4,ease(.4,.48,t))};
    cap(add,K,{color:lit(C.hair,.82),line,floor:84,flare:12,n:32,l:9});
    // Parted on her right: the fringe sweeps across the brow to the left temple.
    const w5=(a,ws,ts)=>a.map((p,i)=>[...p,ws[i],ts?.[i]??ws[i]*.42]);
    sheaf(add,K,'Fringe',6,w5([[-24,214,2],[-16,194,4],[-6,168,8],[2,140,8],[6,119,6]],[8,10,11,8,.8],[2.2,2.6,3.6,3,.6]),
      w5([[-6,216,2],[20,196,4],[46,170,8.5],[60,138,8],[66,104,7]],[8,10,11,8,.8],[2.2,2.6,3.6,3,.6]),{color:tint(C.hair,'#b25c48',.22),jitter:4});
    sheaf(add,K,'FringeRight',3,w5([[-31,214,2],[-40,194,4],[-50,168,8],[-55,138,8],[-56,116,6]],[8,11,12,9,.8],[2.2,2.6,3.4,2.8,.6]),
      w5([[-36,212,2],[-58,192,4],[-72,164,8],[-77,130,8],[-78,98,7]],[7,9,10,7,.8],[2.2,2.6,3.4,2.8,.6]),{color:tint(C.hair,'#b25c48',.18),jitter:4});
    for(const s of [-1,1]){
      const m=rows=>rows.map(([a,...r])=>[s*a,...r]);
      sheaf(add,K,s<0?'SideRight':'SideLeft',6,m(w5([[66,200,3],[74,160,10],[78,110,15.5],[80,62,19],[76,22,28]],[12,16,19,17,5])),
        m(w5([[124,196,3],[124,150,10],[124,100,15.5],[124,52,19],[120,16,27]],[12,16,19,17,5])),{color:C.hair,jitter:9});
      sheaf(add,K,s<0?'TempleRight':'TempleLeft',2,m(w5([[58,172,3.5],[66,136,7],[70,100,9],[71,72,10],[69,52,9]],[6,8,7,5,.8])),
        m(w5([[64,176,3.5],[72,138,7],[76,100,10],[77,66,12],[75,40,11]],[6,8.5,8,6,.8])),{color:tint(C.hair,'#b25c48',.12)});
    }
    sheaf(add,K,'Back',7,w5([[150,190,3],[150,140,10],[150,90,15],[150,45,18],[150,14,26]],[14,18,20,18,5]),
      w5([[210,190,3],[210,140,10],[210,90,15],[210,45,18],[210,14,26]],[14,18,20,18,5]),{color:lit(C.hair,.92),jitter:9});

    // Kerchief: rolled at the brow, a point of cloth down the back, bow on top.
    S=part(add,'Kerchief');
    // The cloth lies over the hair: it clears the locks beneath it and ends at ear level behind.
    const edge=a=>{const t=abs(a)/PI;return (t<.22?196:t<.55?mix(196,122,ease(.22,.55,t)):mix(122,96,ease(.55,.85,t)))-9*Math.exp(-(((t-1)/.13)**2))};
    const over=y=>Math.max(9,7.5+19*clip((190-y)/182)**.8);
    S.grid(40,7,(u,v)=>{
      const a=(2*u-1)*PI,y=mix(edge(a),233,v**.8),puff=(6+5*clip(-cos(a)))*sin(PI*Math.min(1,v*1.25));
      return [K.surf(a,y,over(y)+puff+2.5*(1-v)**3),lit(C.red,.84+.1*sin(5*a+v*4)+.12*v),'Head'];
    });
    const roll=[];
    for(let i=0;i<=12;i++){const a=(-80+160*i/12)*RAD;roll.push([...K.surf(a,edge(a)+1,10),.0056])}
    sweep(S,roll,{n:6,color:lit(C.red,1.08),weight:'Head',up:[0,1,0]});
    ball(S,K.P(0,247,34),[.014,.012,.012],{n:8,l:5,color:lit(C.red,.9),weight:'Head'});
    for(const s of [-1,1])sweep(S,[[0,246,34,7,5],[s*34,266,36,30,9],[s*74,288,33,34,7],[s*112,306,27,3,1.6]].map(([x,y,z,w,h])=>[...K.P(x,y,z),w*K.unit,h*K.unit]),
      {n:6,fine:2,up:[0,0,1],color:(p,a,v)=>lit(C.red,.86+.2*v),weight:'Head'});
    S.done();
    // Osmanthus tucked in on her left.
    S=part(add,'Blossom');
    for(const [a,y,l,c] of [[50,176,14,'#f2b53a'],[60,166,14,'#f6d77a'],[46,162,15,'#f0a63a']])
      ball(S,K.surf(a*RAD,y,l),[.008,.008,.006],{n:5,l:3,color:c,weight:'Head'});
    for(const [a0,y0,a1,y1] of [[58,182,72,190],[42,156,50,144]]){
      const p=K.surf(a0*RAD,y0,11),q=K.surf(a1*RAD,y1,13),m=p.map((v,i)=>(v+q[i])/2);
      sweep(S,[[...p,.001],[...m,.008,.002],[...q,.001]],{n:4,color:'#6f8f4f',weight:'Head',up:[sin(a0*RAD),0,cos(a0*RAD)]});
    }
    S.done();
  },
  // Left hand open to show the mended thumb when she talks; right hand loose
  // under the handle, closing on the collar while she carries the coat.
  hands({fingers,t,gesture,walk,state,limbs}){
    const hold=state.grasp??0,{arm,elbow}=limbs[0];
    // The carrying arm swings less than the free one and keeps its resting bend,
    // so the handle stays on the sleeve below the cuff.
    arm.rotation.x=.086+.2*(arm.rotation.x-.086);
    elbow.rotation.x+=.39*walk;
    fingers({time:t,shield:false,weapon:false,left:{open:.25+.65*gesture,grip:.12*(1-gesture)},right:{open:.1*(1-hold),grip:mix(.34,.3,hold)}});
  }
};
