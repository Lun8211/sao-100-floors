// MIT · ai_assisted: true · human_reviewed: true
// 餘溫旅店，臨街面向西。u 沿街往南，d 由牆往主街，單位公尺。
const {PI:pi,sin,cos}=Math, tau=pi*2, sides=[-1,1];
const oak=0x8a4b32, wood=0x57322b, nut=0x3a2626, blue=0x184b5a, ink=0x182e43;
const gilt=0xe6ae61, brass=0xb67a41, milk=0xffebbf, stone=0xb79f88;
const p=(u,y,d)=>[9.1-d,y,7+u];
export const innSconce=Object.freeze([7.73,2.13,1.226]); // x, y, 距門中線
// 每片玻璃的模型和迎賓點燈使用同一組尺寸。南側凸窗另有滑扇。
export const innGlass=[];
for(const upper of [false,true]){
  for(const bay of upper?[-1,0]:[-1,1]){
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
      const centre=upper&&!bay, pitch=centre?.448:.403;
      innGlass.push({bay,upper,b,pos:p(2.22*bay+a*pitch,(upper?4.93:1.48)+b*(upper?.519:.475),upper?.634:.437),
        w:pitch-.044,h:upper?.468:.424});
    }
  }
}
// The pocket that takes the open south leaf, along the sash (t) and outward (d) in metres.
// curtain is where the neighbouring tied curtain ends, as a fraction of the middle facet.
export const sashPocket=Object.freeze({end:-.635,mouth:-.425,track:-.344,cover:-.266,curtain:.346});
export function innHouse({box,drum,strut,face,solid,groundShadow,lights,part}){
  const slab=(mat,c,u,y,d,w,h,t,rx=0)=>box(mat,c,...p(u,y,d),t,h,w,rx);
  const rod=(mat,c,a,b,w,t=w)=>strut(mat,c,p(...a),p(...b),w,t);
  const rim=(u,y,r,d,a)=>p(u+r*cos(a),y+r*sin(a),d);
  function ring(u,y,r,R,d,D,c,full=false,n=28,mat='iron'){
    const a=(full?tau:pi)/n;
    for(let i=0;i<n;i++)face(mat,c,[rim(u,y,r,d,a*i),rim(u,y,R,D,a*i),rim(u,y,R,D,a*(i+1)),rim(u,y,r,d,a*(i+1))]);
  }
  function lozenge(u,y,d,w,h,c){
    const corners=[[u,y+h],[u+w,y],[u,y-h],[u-w,y]];
    for(let i=0;i<4;i++)face('iron',i<2?c:brass,[p(...corners[i],d),p(...corners[(i+1)%4],d),p(u,y,d+.046)]);
  }
  part('body');
  slab('wall',0xffdda3,0,3.56,-2.94,7.22,7.12,5.88);
  solid(12.04,7,5.88,7.22,7.21);
  groundShadow(8.41,7,4.82,8.51);
  slab('stone',stone,0,.32,.09,7.19,.64,.25);
  // The projecting plaster skin has a reveal for the south track. Leave the main
  // wall and its collision solid untouched. The four strips fit around the opening.
  function plaster(u0,u1,y0,y1){
    slab('wall',0xffe6b1,(u0+u1)/2,(y0+y1)/2,.158,u1-u0,y1-y0,.36);
  }
  plaster(-3.595,2.25,3.405,7.235);
  plaster(3.206,3.595,3.405,7.235);
  plaster(2.25,3.206,3.405,4.57);
  plaster(2.25,3.206,5.709,7.235);
  for(const [y,t,d,c] of [[.13,.16,.19,stone],[.63,.103,.202,0xd8bca1],[3.36,.34,.267,wood],[3.59,.143,.36,oak],[6.83,.218,.414,wood],[7.1,.228,.43,nut]]){
    slab(y<1?'stone':'wood',c,0,y,d,7.23,t,.275);
  }
  for(const s of sides){
    for(let j=0;j<4;j++){
      const u=s*(1.38+.58*j);
      slab('stone',j%2?0xb9a28b:0xcbb6a0,u,.376,.241,.554,.365,.109);
    }
    for(const u of [s*1.087,s*3.452]){
      slab('wood',wood,u,1.97,.204,.231,3.19,.278);
      slab('wood',wood,u,5.16,.42,.181,3.31,.25);
      slab('stone',stone,u,.37,.224,.305,.706,.393);
      slab('stone',milk,u,.735,.224,.352,.102,.415);
      rod('wood',oak,[u,6.11,.453],[u-s*.61,6.74,.453],.136);
      slab('iron',brass,u,6.59,.562,.223,.12,.039);
    }
  }
  part('roof');
  // Three pitches sweep out into turned eaves. The soffit and its ribs project past the plaster.
  const pitch=[[0,10.63],[1.48,8.99],[2.78,7.75],[3.85,7.135]];
  const cy=8.449, rimIn=.852, rimOut=1.087; // rose window centre and its timber rim
  for(const s of sides){
    for(let j=1;j<pitch.length;j++){
      const [u,y]=pitch[j-1],[v,h]=pitch[j],a=Math.atan2(y-h,v-u);
      const L=Math.hypot(y-h,v-u);
      slab('roof',0x23505a,s*(u+v)/2,(y+h)/2,-2.556,L+.089,.164,7.67,s*a);
      const pts=[p(s*u,y,.376),p(s*v,h,.376),p(s*v,7.06,.376),p(s*u,7.06,.376)];
      face('wall',0xffe2ad,pts,pts.map(([x,h,z])=>[z/2.3,h/2.3]));
      face("wall",0xe6c593,pts.map(([,y,z])=>[14.958,y,z]),pts.map(([,y,z])=>[z/2.3,y/2.3]));
      for(const [Y,d,w,col] of [[-.118,1.232,.214,wood],[.03,1.322,.105,gilt],[-.236,1.288,.076,oak]]){
        rod(Y===.03?'iron':'wood',col,[s*u,y+Y,d],[s*v,h+Y,d],w);
      }
      for(let k=0;k<4;k++){
        const t=(k+.25)/4;
        slab('wood',oak,s*(u+(v-u)*t),y+(h-y)*t-.17,.795,.113,.18,.789,s*a);
      }
    }
    slab('wood',nut,s*3.735,7.016,-2.54,.177,.21,7.58);
    slab('iron',brass,s*3.78,7.135,-2.54,.16,.082,7.84);
    for(const [u,H] of [[1.27,9.156],[2.496,7.91]]){
      slab('wood',wood,s*u,(H+7.1)/2,.441,.137,H-7.1,.198);
      // The inner brace also stops inside the rim. The outer one is clear of the window.
      const reach=u<rimOut+.3?.85:1;
      rod('wood',oak,[s*u,7.12,.438],[s*(u-.68*reach),7.12+.76*reach,.438],.119);
    }
    rod('wood',wood,[s*1.4,8.16,.46],[s*2.21,8.16,.46],.145);
    rod('wood',wood,[0,9.55,.454],[s*.61,9.55,.454],.136);
    lozenge(s*1.826,7.744,.476,.19,.306,brass);
    for(let i=0;i<8;i++)slab('wood',i%2?oak:wood,s*(.207+i*.44),6.978,.591,.118,.174,.176);
  }
  // The king post keeps its seat under the ridge and lands inside the timber rim of the
  // rose window. Its foot is found from the window centre and the rim radii, so it never
  // hangs over the glass.
  const postW=.192, postTop=10.49;
  const postFoot=cy+Math.sqrt(((rimIn+rimOut)/2)**2-(postW/2)**2);
  slab('wood',wood,0,(postTop+postFoot)/2,.442,postW,postTop-postFoot,.22);
  slab('iron',brass,0,10.641,-2.55,.237,.252,7.89);
  drum('iron',brass,...p(0,10.91,1.28),.122,.67);
  drum('iron',gilt,...p(0,11.24,1.28),.209,.315,'cone');
  for(const [y,w,h] of [[9.538,.782,2.724],[10.97,.96,.156],[10.752,.884,.092]]){
    slab('stone',h>1?stone:milk,-1.68,y,-3.753,w,h,w*.95);
  }
  for(const m of [-1,1])slab('stone',0x875244,-1.68+m*.216,11.185,-3.75,.297,.298,.33);
  // An amber rose window. The overlaid ribs and metal bezel cast their own shadows.
  const glass=(a,r,d)=>rim(0,cy,r,d,a);
  ring(0,cy,rimIn,rimOut,.46,.46,wood,true,44,'wood');
  ring(0,cy,rimOut,1.043,.46,.643,oak,true,44,'wood');
  ring(0,cy,.845,1.043,.653,.643,wood,true,44,'wood');
  ring(0,cy,.817,.869,.614,.688,gilt,true,44);
  ring(0,cy,.981,1.004,.677,.659,brass,true,44);
  for(let i=0;i<16;i++){
    const a=i*tau/16,b=a+tau/16,m=(a+b)/2;
    face('glow',i%2?0xe97738:0xffaf49,[glass(a,.244,.493),glass(a,.837,.493),glass(b,.837,.493),glass(b,.244,.493)]);
    face('glow',0xffeabc,[glass(m,.275,.52),glass(a+.021,.632,.52),glass(m,.794,.52),glass(b-.021,.632,.52)]);
    strut('iron',ink,glass(a,.23,.563),glass(a,.846,.563),.035);
    face('glow',0xffd273,[p(0,cy,.554),glass(a,.25,.554),glass(b,.25,.554)]);
    if(i%2===0)lozenge(.938*cos(a),cy+.938*sin(a),.656,.052,.055,gilt);
  }
  ring(0,cy,.216,.268,.606,.622,ink,true);
  lozenge(0,cy,.592,.112,.203,gilt);

  part('windows');
  function fan(u,y,d,r){
    ring(u,y,r,r+.091,d+.02,d+.107,wood,false,20,'wood');
    ring(u,y,r+.09,r+.141,d+.108,d+.078,oak,false,20,'wood');
    ring(u,y,r-.014,r+.021,d+.07,d+.101,gilt,false,20);
    for(let i=0;i<10;i++){
      const a=i*pi/10,b=a+pi/10;
      face('glow',i%2?0xffcc76:0xf39742,[p(u,y,d),rim(u,y,r,d,a),rim(u,y,r,d,b)]);
      if(i>0)strut('iron',ink,p(u,y,d+.039),rim(u,y,r,d+.039,a),.029);
    }
    lozenge(u,y+.047,d+.069,.108,.138,gilt);
  }
  for(const upper of [true,false]){
    for(const s of upper?[-1,0]:sides){
      const u=s*2.22,y=upper?4.93:1.48,d=upper?.634:.437;
      const r=s===0?.664:.601, dy=upper?.778:.714;
      slab('wood',nut,u,y,d-.09,2*r+.2,dy*2+.09,.164);
      slab('stone',0xe4c49d,u,y-dy-.065,d+.018,2*r+.371,.119,.358);
      for(const k of sides){
        slab('wood',oak,u+k*(r+.055),y,d+.023,.099,2*dy+.192,.163);
        slab('wood',wood,u,y+k*dy,d+.066,2*r+.24,.079,.089);
        slab('iron',brass,u+k*r,y,d+.082,.024,2*dy,.036);
        slab('wood',wood,u+k*(r/3),y,d+.038,.042,2*dy,.06);
        slab('wood',oak,u,y+k*(dy/3),d+.028,r*2,.044,.058);
        if(s!==0||k<0){
          const a=u+k*(r+.273);
          slab('wood',blue,a,y,d-.012,.267,dy*2,.131);
          for(let i=-4;i<=4;i++)box('paint',i%2?0x417780:0x316172,...p(a,y+i*.139,d+.077),.065,.104,.224,0,0,.31);
          for(const v of [-1,0,1])slab('iron',brass,a,y+v*(dy-.066),d+.12,.273,.041,.036);
        }
      }
      fan(u,y+dy+.046,d,r);
    }
  }
  for(const {pos,w,h,b} of innGlass)box('glow',[0x984123,0xdd823a,0xffdfa1][b+1],...pos,.019,h,w);

  // Short café curtains soften the light at the two common-room tables.
  // The hem floats above the stone sill. The transoms stay clear of the lace.
  for(const s of sides){
    const u=2.22*s;
    for(const side of sides){
      const q=(t,k)=>p(u+side*(.588-t*(.202+.212*Math.abs(k-.48))),.827+k*1.302,.57+.046*cos(7*pi*t));
      for(let j=0;j<11;j++)for(let n=0;n<6;n++){
        const a=j/11,b=a+1/11,v=n/6,w=n*.002;
        const c=n===0?0xc99658:j%2?0xf7dba4:0xe6b27e;
        face('linen',c,[q(a,v),q(b,v),q(b,v+1/6),q(a,v+1/6)],null,[.011-w,.011-w,.009-w,.009-w]);
      }
      slab('iron',gilt,u+side*.496,1.448,.632,.226,.054,.028);
      slab('linen',0x953741,u+side*.403,1.336,.626,.045,.211,.032,side*.237);
    }
    slab('wood',nut,u,2.148,.543,1.408,.063,.143);
    for(let i=-2;i<=2;i++){
      const a=u+.186*i;
      const at=(n,v)=>p(a+.095*n,2.119+v,.607);
      face('linen',milk,[at(-1,0),at(0,-.087),at(1,0)]);
    }
  }

  part('balcony');
  // Walk surface level matches the feet of the innkeeper. Her hoist is at z=9.23.
  for(const [y,w,h,d,t,c] of [[3.684,6.55,.236,1.083,1.98,wood],[3.822,6.63,.036,1.117,2.015,oak],
    [3.679,6.63,.068,2.084,.046,brass],[3.5,6.39,.116,2.003,.149,oak],[3.402,6.34,.106,1.955,.129,nut]]){
    slab(c===brass?'iron':'wood',c,0,y,d,w,h,t);
  }
  for(let i=-10;i<=10;i++)slab('wood',wood,i*.302,3.54,1.042,.128,.235,1.986);
  for(const y of [3.972,4.527]){
    slab('wood',wood,0,y,1.922,6.382,.09,.116);
    slab('iron',brass,0,y+.05,1.969,6.406,.027,.054);
    for(const s of sides)slab('wood',oak,s*3.106,y,1.123,.105,.097,1.554);
  }
  for(let j=-4;j<=4;j++){
    const u=j*.774;
    slab('wood',wood,u,4.184,1.918,.115,.843,.141);
    for(const y of [4.013,4.489])slab('iron',brass,u,y,1.922,.139,.073,.168);
    drum('iron',brass,...p(u,4.612,1.923),.176,.092);
    drum('iron',gilt,...p(u,4.727,1.923),.134,.165,'cone');
    if(j===4)break;
    const a=u+.387;
    for(const s of sides){
      rod('wood',oak,[a+s*.267,4.24,1.918],[a,4.473,1.918],.066);
      rod('wood',oak,[a+s*.267,4.24,1.918],[a,4.014,1.918],.066);
    }
    slab('paint',blue,a,4.246,1.913,.221,.22,.115,pi/4);
    lozenge(a,4.246,1.981,.061,.104,gilt);
  }
  for(const s of sides){
    const u=s*3.095;
    for(let j=0;j<5;j++)slab('wood',oak,u,4.247,.613+.261*j,.081,.521,.081);
    slab('wood',nut,u,5.474,1.909,.168,3.29,.175);
    for(const y of [4.63,6.361,6.796])slab('iron',brass,u,y,1.914,.204,.092,.21);
    rod('wood',oak,[u,6.06,1.907],[u-s*.731,6.808,1.907],.135);
    rod('wood',oak,[u,6.031,1.907],[u,6.779,.658],.137);
    lozenge(u,5.879,2.009,.08,.186,gilt);
  }
  // The narrow slate rain cap tilts down over both ends of the gallery.
  slab('wood',nut,0,6.79,1.901,6.49,.167,.237);
  slab('iron',brass,0,6.814,2.034,6.55,.051,.049);
  box('roof',0x2d5969,...p(0,7.034,1.367),1.986,.117,6.844,0,0,.174);
  slab('wood',wood,0,6.861,2.33,6.881,.139,.157);
  slab('iron',brass,0,6.893,2.411,6.915,.045,.027);
  for(let i=-8;i<=8;i++){
    slab('wood',oak,i*.393,6.763,2.026,.103,.108,.719);
    slab('iron',brass,i*.393,6.749,2.398,.073,.078,.04);
  }

  part('oriel');
  // South window wraps around the corner. The sliding light on the last facet is
  // drawn by welcomeStreet so it follows the saved state without rebuilding a mesh.
  const plan=[[8.71,8.181],[8.112,8.779],[8.112,9.661],[8.71,10.259]];
  const bayPt=(i,y,k=1)=>[8.71+(plan[i][0]-8.71)*k,y,9.22+(plan[i][1]-9.22)*k];
  for(let j=0;j<3;j++){
    const span=(mat,c,y,h,k=1,K=k)=>face(mat,c,[bayPt(j,y,k),bayPt(j+1,y,k),bayPt(j+1,h,K),bayPt(j,h,K)]);
    span('wood',wood,3.842,4.473);
    span('iron',brass,4.259,4.307,1.013);
    span('wood',oak,4.371,4.508,1.028,1.103);
    span('wood',nut,4.508,4.566,1.103);
    span('iron',gilt,4.566,4.567,1.103,.99);
    span('wood',wood,6.067,6.18);
    span('iron',brass,6.18,6.24,1,1.124);
    span('roof',blue,6.24,6.777,1.124,.641);
    span('paint',ink,6.777,6.823,.641);
    const at=(t,y,k=1)=>{
      const a=bayPt(j,y,k),b=bayPt(j+1,y,k);
      return a.map((v,i)=>v+(b[i]-v)*t);
    };
    for(const y of [4.595,5.695,6.054])strut('wood',wood,at(0,y),at(1,y),.073);
    for(let i=0;i<4;i++){
      const a=i/4,b=(i+1)/4;
      face('glow',i%2?0xffc160:0xffe2a3,[at(a,5.71),at(b,5.71),at(b,6.05),at(a,6.05)]);
      strut('iron',brass,at(a,i%2?5.71:6.05,1.023),at(b,i%2?6.05:5.71,1.023),.037);
    }
    if(j===2){
      // One recessed track runs uninterrupted behind the middle facet. The return at
      // its blind end is perpendicular to travel, not to the adjoining pane of glass.
      const q=Math.SQRT1_2, sp=(t,y,d)=>[8.411+q*(t-d),y,9.96+q*(t+d)];
      const slat=(c,t,y,d,w,h,th)=>box('wood',c,...sp(t,y,d),th,h,w,0,pi/4);
      const {end,mouth,cover,track}=sashPocket;
      const lo=4.591, hi=5.683, half=.4229, deep=track-.07;
      face('paint',0x291e26,[sp(end,lo,deep),sp(half,lo,deep),sp(half,hi,deep),sp(end,hi,deep)],null,null,[.6,1.2,.7,.35]);
      for(const y of [lo,hi]){
        face('wood',nut,[sp(end,y,cover),sp(half,y,cover),sp(half,y,deep),sp(end,y,deep)],null,null,[1,1,.35,.35]);
        face('wood',oak,[sp(mouth,y,0),sp(half,y,0),sp(half,y,cover),sp(mouth,y,cover)],null,null,[1,1,.45,.45]);
      }
      slat(nut,(end+half)/2,hi+.024,(cover+deep)/2,half-end,.048,cover-deep);
      slat(wood,(end+mouth)/2,5.137,cover+.009,mouth-end,hi-lo,.018);
      slat(nut,end-.007,5.137,(cover+deep)/2,.014,hi-lo,cover-deep);
      // Jamb returns stop short of the leaf. The narrow shadow at the left marks the slot.
      slat(wood,mouth+.009,5.137,cover/2,.018,hi-lo,-cover);
      slat(wood,half-.009,5.137,deep/2,.018,hi-lo,-deep);
      slat(nut,mouth+.023,5.137,cover+.006,.01,hi-lo,.012);
      continue;
    }
    span('glow',j===0?0xf59849:0xffbe68,4.596,5.682,.985);
    strut('wood',wood,at(.5,4.6),at(.5,5.693),.043);
    strut('wood',wood,at(0,5.238),at(1,5.238),.043);
    for(const s of sides){
      // Pleats gather at the tie and stay pinned there and along the jamb. Only the loose
      // hem below the tie takes the street wind, and it lifts towards the open side.
      // The curtain beside the sash pocket stops at the pocket, behind the run of the leaf.
      const edge=j===1&&s>0?sashPocket.curtain:.498, tie=.35, rows=[0,.1,.22,tie,.52,.75,1];
      const pt=(n,v)=>at(.5+s*(edge-n*(.114+.313*Math.abs(v-tie))),
        4.65+v*1.038+.05*n*n*Math.max(0,1-v/tie),1.082+.023*cos(7*pi*n));
      const sway=(n,v)=>v<tie?.03*Math.min(1,2.5*n)*(1-v/tie)**1.4:0;
      for(let i=0;i<10;i++)for(let r=0;r<6;r++){
        const a=i/10,b=a+.1,t=rows[r],T=rows[r+1];
        face('linen',i%2?milk:0xf6bd82,[pt(a,t),pt(b,t),pt(b,T),pt(a,T)],null,[sway(a,t),sway(b,t),sway(b,T),sway(a,T)]);
      }
      strut('iron',brass,at(.5+s*(edge+.002),5.012,1.135),at(.5+s*(edge-.123),5.012,1.135),.058);
    }
  }
  for(let i=0;i<4;i++){
    strut('wood',wood,bayPt(i,3.86),bayPt(i,6.178),.102);
    strut('iron',gilt,bayPt(i,6.249,1.125),bayPt(i,6.783,.642),.056);
  }
  // A dish with a foot, curved blue glaze, gilt lip and cream lining, like the indoor bowl.
  const dish=(r,h,i)=>[8.129+r*cos(i*tau/24),4.57+h,10.057+r*sin(i*tau/24)];
  const glaze=[[.088,0],[.085,.038],[.157,.081],[.198,.17],[.201,.187],[.181,.192],[.141,.101],[.046,.067]];
  for(let i=0;i<24;i++){
    for(let j=0;j<glaze.length-1;j++){
      const at=(k,n)=>dish(...glaze[k],n);
      face(j===3?'iron':'paint',[brass,0x184757,0x167982,gilt,milk,0xffedbb,0xe7b877][j],
        [at(j,i),at(j+1,i),at(j+1,i+1),at(j,i+1)]);
    }
    face('paint',milk,[dish(.046,.067,i),dish(.046,.067,i+1),[8.129,4.637,10.057]]);
  }
  box('wood',wood,8.232,4.497,9.998,.551,.122,.932,0,pi/4);
  box('iron',brass,8.089,4.542,10.141,.184,.041,.79,0,pi/4);

  part('porch');
  // Paired oak doors, glazed arch, riveted hinge straps and a recessed foot scraper.
  slab('wood',nut,0,1.088,.301,1.948,2.176,.291);
  slab('stone',0xffd390,0,.038,.668,2.11,.076,1.417);
  for(const s of sides){
    for(let i=0;i<5;i++){
      const u=s*(i+.5)*.168,a=p(u-.082,.079,.47),b=p(u+.082,2.137,.47);
      face('wood',i%2?0x925333:0x865037,[a,[a[0],b[1],a[2]],b,[b[0],a[1],b[2]]],
        [[i*.06,0],[i*.06,.846],[(i+1)*.06,.846],[(i+1)*.06,0]]);
    }
    for(const y of [.207,1.258,2.011]){
      slab('wood',wood,s*.432,y,.51,.828,.096,.073);
      slab('iron',brass,s*.432,y+.032,.552,.793,.014,.013);
    }
    for(const y of [.562,1.684]){
      slab('iron',ink,s*.581,y,.492,.518,.066,.029);
      lozenge(s*.321,y,.512,.118,.076,gilt);
      for(const u of [.698,.518])slab('iron',gilt,s*u,y,.521,.04,.041,.034,pi/4);
    }
    slab('wood',wood,s*.048,1.137,.5,.064,2.033,.079);
    lozenge(s*.161,1.026,.507,.104,.184,brass);
    ring(s*.161,1.007,.065,.094,.625,.637,gilt,true,16);
    slab('iron',gilt,s*.161,1.092,.593,.061,.065,.091);
    slab('stone',0xd1b490,s*.958,1.084,.43,.196,2.11,.305);
    for(const y of [.173,.368,2.056,2.177])slab('stone',milk,s*.958,y,.459,.263,.115,.376);
  }
  fan(0,2.142,.483,.838);
  const arch=(i,r,d)=>rim(0,2.142,r,d,i*pi/13);
  for(let i=0;i<13;i++){
    const a=i+.024,b=i+.976,R=i===6?1.142:1.063,d=i===6?.741:.66;
    face('stone',i%2?0xeed4ac:0xc9ad8f,[arch(a,.957,d),arch(b,.957,d),arch(b,R,d),arch(a,R,d)]);
    face('stone',stone,[arch(a,R,d),arch(b,R,d),arch(b,R,.265),arch(a,R,.265)]);
    face('stone',milk,[arch(a,.957,d),arch(b,.957,d),arch(b,.957,.541),arch(a,.957,.541)]);
  }
  // A post at the inside end of each existing luggage bench keeps the central
  // passage wide. The outer edge of the roof is carried by curved timber knees.
  for(const s of sides){
    const u=s*2.914,x=s<0?7.08:7.54;
    box('stone',stone,x,.187,7+u,.311,.371,.297);
    solid(x,7+u,.311,.297,2.81);
    box('wood',wood,x,1.481,7+u,.178,2.347,.178);
    for(const [y,r,h] of [[.369,.329,.114],[.512,.246,.144],[2.394,.233,.086],[2.501,.275,.087],[2.603,.313,.102]]){
      box('wood',oak,x,y,7+u,r,h,r);
      box('iron',brass,x,y+.47*h,7+u,r+.013,.024,r+.013);
    }
    for(let k=0;k<9;k++){
      const at=j=>[x-(x-6.191)*(1-cos(j*pi/18)),1.942+.733*sin(j*pi/18),7+u];
      strut('wood',oak,at(k),at(k+1),.091,.13);
    }
    strut('wood',wood,[x,2.576,7+u],[6.013,2.65,7+u],.123);
    strut('wood',wood,[x,2.628,7+u],[8.937,2.852,7+u],.129);
    const [lx,ly,lz]=innSconce,z=7+s*lz;
    lights.push([lx,ly,z,1.034]);
    strut('iron',ink,[8.756,ly+.606,z],[lx-.097,ly+.606,z],.067);
    strut('iron',brass,[lx+.133,ly+.601,z],[8.727,ly+.211,z],.049);
    drum('iron',brass,lx,ly+.41,z,.044,.373);
    drum('glow',0xffdb89,lx,ly,z,.301,.403);
    for(const [dy,w,h,style,c] of [[.261,.461,.171,'cap',ink],[-.251,.406,.097,'cap',brass],[.21,.436,.046,'round',gilt],[-.332,.124,.084,'round',gilt]]){
      drum('iron',c,lx,ly+dy,z,w,h,style);
    }
    for(let k=0;k<6;k++)drum('iron',ink,lx+.15*cos(k*pi/3),ly,z+.15*sin(k*pi/3),.025,.413);
  }
  // Twelve scallops, stitched hems and a brass rail. Only the loose edge takes wind.
  const W=6.48/12;
  for(let j=0;j<12;j++){
    const c=j%2?0x145268:0x163452;
    const fabric=(u,t)=>p((j-6+u)*W,3.53-.748*t-.123*sin(t*pi)-.032*sin(pi*u),.37+2.756*t);
    for(let i=0;i<6;i++){
      const a=i/6,b=a+1/6;
      for(let n=0;n<5;n++){
        const t=n/5;
        face('linen',c,[fabric(a,t),fabric(b,t),fabric(b,t+.2),fabric(a,t+.2)]);
      }
      const scallop=(k,h)=>p((j-6+k)*W,2.78-.032*sin(pi*k)-h*(.116+.17*sin(pi*k)),3.126+.035*h);
      const row=(lo,hi,col)=>face('linen',col,[scallop(a,lo),scallop(b,lo),scallop(b,hi),scallop(a,hi)],null,[lo*.033,lo*.033,hi*.033,hi*.033]);
      row(0,.774,c);row(.774,.87,0xebbe76);row(.87,1,ink);
    }
    slab('glow',0xffcd69,(j-5.5)*W,2.641,3.168,.058,.093,.034,pi/4);
  }
  slab('iron',brass,0,2.786,3.147,6.637,.051,.08);
  for(const s of sides)drum('iron',gilt,...p(s*3.33,2.789,3.144),.118,.15);
  // The runner lies on the paving. Its far end is tucked under the brass sill.
  slab('linen',0x923d39,0,.025,2.411,1.637,.018,3.205);
  for(const s of sides){
    for(const [a,w,c] of [[.741,.054,0xe6ae66],[.641,.014,0xfadb89],[.682,.022,0x552e2a]]){
      slab('linen',c,a*s,.037,2.411,w,.005,3.204);
    }
    for(let i=0;i<11;i++)box('linen',0xe8aa67,...p(.545*s,.038,1.47+i*.219),.081,.007,.081,0,pi/4);
  }
  for(let j=-10;j<=10;j++)slab('linen',0xd6a15e,j*.076,.023,4.052,.043,.015,.121);
  // Wear from years of arrivals. The middle of the step is polished pale, the pile of the
  // runner is trodden flat down its centre, and boots have scuffed the lantern side.
  const tread=(u,d,y)=>p(u,y,d), stoneUV=([x,,z])=>[(x-7.7235)/2.8,(8.055-z)/2.8];
  for(const [a,b,A,B] of [[-.64,-.26,.78,1.3],[-.26,.26,1.3,1.3],[.26,.64,1.3,.78]]){
    const top=[tread(a,.6,.0795),tread(b,.6,.0795),tread(b,1.378,.0795),tread(a,1.378,.0795)];
    face('stone',0xffd390,top,top.map(stoneUV),null,[A*.9,B*.9,B,A]);
  }
  face('stone',0xffd390,[tread(-.5,1.3785,.022),tread(.5,1.3785,.022),tread(.36,1.3785,.0795),tread(-.36,1.3785,.0795)],null,null,[.78,.78,1.3,1.3]);
  for(const s of sides){
    face('paint',0x923d39,[tread(0,1.38,.0375),tread(s*.4,1.38,.0375),tread(s*.3,3.95,.0375),tread(0,3.95,.0375)],null,null,[1.12,.767,.767,.9]);
  }
  for(let k=0;k<7;k++){
    const u=(k%2?.14:-.14)+.03*sin(k*2.3), d=1.62+.34*k, turn=.12*cos(k*1.7);
    // A sole and a heel, alternately coming in and going out.
    const way=k%3?1:-1, print=(n,l,w,back)=>{
      const at=(i,r)=>{
        const a=i*tau/n, e=way*(back+r*l*cos(a)), f=r*w*sin(a);
        return tread(u+f*cos(turn)+e*sin(turn),d+e*cos(turn)-f*sin(turn),.0405);
      };
      for(let i=0;i<n;i++)face('paint',0x923d39,[at(0,0),at(i,1),at(i+1,1)],null,null,[.5,.72,.72]);
    };
    print(8,.1,.05,0);print(6,.042,.04,.165);
  }
  for(const [u,d,l,turn] of [[.58,.74,.21,.5],[.7,.93,.26,-.35],[.5,1.08,.17,1.1],[.78,1.2,.2,.15],[.62,1.27,.14,-.9]]){
    for(const half of sides){
      // Each scuff is two strokes that meet in a shallow bend.
      const bend=turn+half*.16, c=cos(bend), n=sin(bend), at=(e,w)=>tread(u+half*e*l*n/2+w*c,d+half*e*l*c/2-w*n,.0802);
      const rub=[at(0,-.017),at(1,-.007),at(1,.007),at(0,.017)];
      face('stone',0xffd390,rub,rub.map(stoneUV),null,[.3,.52,.52,.3]);
    }
  }
  for(const [u,y,l] of [[.95,.14,.09],[1.0,.33,.07]]){
    face('stone',0xffebbf,[tread(u-l,.649,y),tread(u+l,.649,y+.03),tread(u+l,.649,y+.05),tread(u-l,.649,y+.024)],null,null,[.34,.52,.52,.34]);
  }
}

// The moving leaf shares an instance batch with the other street windows.
// Its front is parallel to the southeast facet, translation along the sill.
export function southSash(add,folded,open,lit){
  const q=Math.SQRT1_2;
  function piece(c,t,y,d,w,h,l=1){
    add(c,8.411+q*(t-d),y,9.96+q*(t+d),.031,h,w,0,pi/4,l);
  }
  const centre=open?-.217:0, rail=sashPocket.track;
  for(const s of sides){
    for(const k of sides)piece(lit?(k<0?0xf7a344:0xffdf91):0x52424a,centre+s*.178,5.137+k*.253,rail+.024,.331,.465,lit?1.23:1);
    piece(0x603e2a,centre+s*.365,5.137,rail+.052,.043,1.082);
  }
  piece(0x553126,centre,5.137,rail+.052,.031,1.075);
  piece(0x60422e,centre,5.137,rail+.052,.739,.051);
  piece(0xdca459,centre+.297,4.973,rail+.082,.148,.048);
  if(folded||open){
    // Fold the sheet upright against the frame. Its double woven border must
    // read above the bowl from the street, while staying below the handle.
    for(let i=0;i<4;i++)piece(i%2?0xffedcf:0xe6be93,0,4.61+i*.086,.018,.767-i*.021,.086);
    for(const s of sides)for(const v of [.116,.185])piece(blue,s*v,4.739,.038,.033,.342);
  }
}
