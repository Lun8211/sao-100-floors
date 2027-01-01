// MIT · ai_assisted: true · human_reviewed: true
// 月桂城南門。正面朝 -Z，所有構件在南界外，共用街屋的材質、風場和陰影。
// 扇窗、拱腳與門板都從同一條起拱線量起。part 只供離線拆件驗收。
export const gateLamp=Object.freeze([4.055,2.929,18.064]);
export function southGate({box,drum,strut,face,groundShadow,lights,rand=()=>.5,part=()=>{}}){
  const pi=Math.PI, turn=2*pi, sides=[-1,1], {sin,cos}=Math;
  const granite=0x887d76, ash=0xc7b49d, pale=0xf3ddba, coal=0x25303a;
  const brass=0xdba15e, gold=0xffcd76, metal=0x344a55, sea=0x1c5463, oak=0x73382a;
  const line=4.54, span=3.56, shaft=6.04, axis=20.61;
  const arc=(x,y,r,a,z)=>[x+r*cos(a),y+r*sin(a),z];

  // The two edges of a moulding can sit at different depths, leaving a real bevel.
  function band(mat,c,x,y,inner,z,outer,back,n=36,end=pi){
    for(let i=0;i<n;i++){
      const a=end*i/n,b=end*(i+1)/n;
      const v=[arc(x,y,inner,a,z),arc(x,y,inner,b,z),arc(x,y,outer,b,back),arc(x,y,outer,a,back)];
      face(mat,c,v,v.map(([u,h])=>[u/2.8,h/2.8]));
    }
  }
  function boss(x,y,z,r,c){
    const mid=[x,y,z-r*.49];
    for(let i=0;i<4;i++)face('iron',c,[mid,arc(x,y,r,(i+1)*pi/2,z),arc(x,y,r,i*pi/2,z)]);
  }
  function star(x,y,z,w,h,c){
    const p=i=>[x+w*cos(i*pi/4)*(i%2?.38:1),y+h*sin(i*pi/4)*(i%2?.38:1),z];
    for(let i=0;i<8;i++)face('glow',c,[p(i),[x,y,z-.046],p(i+1)],null,null,[.68,i%2?1.84:1.1,.91]);
  }
  function step(x,y,z,w,h,d){
    box('stone',granite,x,y*.5,z,w,y,d);
    box('stone',ash,x,y+h/2,z,w+.051,h,d+.06);
  }

  part('masonry');
  groundShadow(0,19.82,16.2,6.2);
  step(0,.09,19.98,8.91,.09,3.21);
  step(0,.24,20.36,8.15,.08,2.59);
  for(const s of sides){
    const x=s*4.13;
    groundShadow(x,18.99,3.31,3.64);
    box('stone',granite,x,2.28,20.43,1.37,4.56,2.46);
    for(let j=0;j<7;j++)box('stone',j%3?ash:0xb8a594,x,.9+j*.485,19.14,1.28,.472,.38);
    for(const [y,h,w,d] of [[.26,.52,1.55,2.93],[.57,.14,1.45,2.85],[4.06,.16,1.39,2.73],[4.32,.37,1.54,2.85]]){
      box('stone',pale,x,y,20.21,w,h,d);
    }
    box('iron',metal,x,4.28,18.76,1.58,.215,.19);
    box('iron',brass,x,4.422,18.7,1.603,.057,.1);
  }
  // The old gate had 21 voussoirs and one fixed keystone. Keep its 20 colour
  // samples so the seeded cliffs and meadow beyond the city do not move.
  const stoneCount=21;
  const joints=[0xbaa58f,0xb7a493,0xd0bda8,0xc5b09a,0xc6bbaa];
  band('stone',granite,0,line,span,19.41,span,21.87);
  band('stone',granite,0,line,span,19.41,4.57,19.41);
  band('stone',ash,0,line,4.57,19.41,4.57,21.87);
  band('stone',granite,0,line,span,21.87,4.57,21.87);
  for(let i=0;i<stoneCount;i++){
    const key=i===10,a=i*pi/stoneCount+.002,b=(i+1)*pi/stoneCount-.002;
    const color=key?pale:joints[Math.floor(rand()*joints.length)];
    const z=key?18.73:19.04+.027*cos(34*i),ri=key?3.39:3.65,ro=key?4.95:4.51;
    const edge=(lo,hi,l,r,d)=>[arc(0,line,lo,l,d),arc(0,line,lo,r,d),arc(0,line,hi,r,d),arc(0,line,hi,l,d)];
    const front=edge(ri+.044,ro-.044,a+.009,b-.009,z);
    const rim=edge(ri,ro,a,b,z+.058),back=edge(ri,ro,a,b,19.45);
    face('stone',color,front,front.map(([x,y])=>[x/3.5,y/3.5]));
    for(let j=0;j<4;j++){
      const k=(j+1)%4;
      face('wall',color,[front[j],front[k],rim[k],rim[j]],null,null,[1,1,.81,.81]);
      face('stone',color,[rim[j],rim[k],back[k],back[j]],null,null,[.86,.86,.51,.51]);
    }
    if(!key && i%2===0)boss(...arc(0,line,4.08,(a+b)/2,z-.009),.104,brass);
  }

  part('leaves');
  // Inset, vertically grained panels. Each pair of straps terminates in a
  // forged spear point. Both rings hang clear of their mounting plates.
  for(const s of sides){
    const leaf=span*.5*s;
    box('wood',0x351e21,leaf,2.395,20.86,span-.009,4.23,.44);
    for(let j=0;j<8;j++){
      const x=(.246+j*.44)*s;
      // The oak tiles run along U. Map that axis to the length of the
      // plank and cut successive staves from different parts of the tile.
      const tint=[0xaf6c46,0xb1724b,0xab6b46,0xa86744][j%4];
      const u=j*.37+s*.21,edge=[[-.214,20.65],[-.214,20.51],[-.188,20.48],[.188,20.48],[.214,20.51],[.214,20.65]];
      let v=j*.18;
      for(let k=0;k<edge.length-1;k++){
        const [a,z]=edge[k],[b,Z]=edge[k+1],V=v+Math.hypot(b-a,Z-z)/1.68;
        face('wood',tint,[[x+a,.328,z],[x+a,4.45,z],[x+b,4.45,Z],[x+b,.328,Z]],
          [[u,v],[u+2.46,v],[u+2.46,V],[u,V]],null,[.68,.95,.92,.69]);
        v=V;
      }
    }
    for(const x of [.14,3.42]){
      box('wood',oak,s*x,2.41,20.44,4.18,.205,.213,0,0,pi/2);
      box('iron',brass,s*(x===.14?.044:3.47),2.39,20.32,.037,4.15,.062);
    }
    for(const y of [.545,4.204]){
      box('wood',oak,leaf,y,20.399,3.474,.41,.21);
      box('iron',metal,leaf,y,20.29,3.543,.265,.12);
      for(let j=0;j<8;j++)boss((.27+.43*j)*s,y,20.21,.062,brass);
    }
    for(const y of [1.02,2.35,3.717]){
      box('iron',coal,2.551*s,y,20.32,2.05,.146,.143);
      box('iron',brass,2.56*s,y+.021,20.239,1.99,.03,.027);
      for(const k of sides){
        const a=[2.32*s,y,20.285],b=[1.89*s,y+k*.258,20.285],c=[1.61*s,y+k*.258,20.285];
        strut('iron',metal,a,b,.081,.073);strut('iron',metal,b,c,.081,.073);
        boss(c[0],c[1],20.238,.085,brass);
      }
      for(const u of [1.703,2.56,2.96,3.376])boss(u*s,y,20.214,.059,gold);
      boss(1.514*s,y,20.249,.141,brass);
      drum('iron',coal,s*3.392,y,20.18,.18,.46);
      for(const k of sides)drum('iron',brass,s*3.392,y+k*.168,20.18,.193,.053);
    }
    const x=s*.67,y=2.37;
    box('iron',coal,x,y,20.338,.896,.896,.162,0,0,pi/4);
    box('iron',brass,x,y,20.251,.783,.783,.055,0,0,pi/4);
    box('iron',sea,x,y,20.208,.71,.71,.059,0,0,pi/4);
    for(const k of sides)boss(x+k*.402,y,20.174,.046,gold);
    drum('iron',brass,x,y+.152,20.09,.31,.398,'round',pi/2);
    drum('iron',metal,x,y+.152,19.903,.243,.071,'round',pi/2);
    boss(x,y+.152,19.852,.107,gold);
    const ring=(i,j)=>arc(x,y-.181,.307+.052*cos(j*pi/3),turn*i/20,20.029+.052*sin(j*pi/3));
    for(let i=0;i<20;i++)for(let j=0;j<6;j++)
      face('iron',gold,[ring(i,j),ring(i,j+1),ring(i+1,j+1),ring(i+1,j)],null,null,
        j===4?[1,1.9,1.9,1]:[1,1,1,1]);
  }

  part('fanlight');
  // Leaded half-rose. Each pointed petal is built from two rows of glass
  // between bent ribs. The colour runs from deep lake blue to amber.
  const count=11;
  for(let j=0;j<count;j++){
    const center=pi*(j+.5)/count;
    const glass=(r,u,d=20.114)=>arc(0,line,r,center+u*.5*pi/count,d);
    const profile=[[0,0],[1.08,.68],[1.94,.91],[2.53,.74],[2.96,.36],[3.22,0]];
    const colors=[0x33698b,0x277d91,0x5bacb5,0xb6d6bb,0xffda86];
    for(const side of sides){
      for(let k=0;k<profile.length-1;k++){
        const [r,w]=profile[k],[R,W]=profile[k+1];
        const A=glass(r,0),B=glass(R,0),C=glass(R,side*W),D=glass(r,side*w);
        const pane=(p,q,b,c,ink)=>{
          const v=[p,q];if(c[0]!==q[0]||c[1]!==q[1])v.push(c);
          if(b[0]!==p[0]||b[1]!==p[1])v.push(b);
          face('glow',ink,v,null,null,v.length===3?[.55,.96,.73]:[.79,1,.74,.46]);
        };
        pane(A,B,D,C,colors[k]);
        pane(D,C,glass(r,side),glass(R,side),k%2?0x154269:0x1d526c);
        if(k>0)strut('iron',coal,[...D.slice(0,2),20.084],[...C.slice(0,2),20.084],.035);
      }
    }
    strut('iron',brass,glass(.23,-1,20.052),glass(3.51,-1,20.052),.052);
    strut('iron',coal,glass(.36,0,20.081),glass(3.08,0,20.081),.034);
    for(const side of sides){
      const p=glass(2.63,0,20.04),q=glass(2.23,.34*side,20.04),r=glass(1.7,0,20.04);
      face('glow',side===1?0xffdd86:0xf2a04a,[p,q,r]);
    }
    star(...glass(3.36,0,20.054),.058,.086,0xffdc87);
  }
  band('glow',0x27627a,0,line,3.18,20.132,3.627,20.132);
  band('iron',coal,0,line,3.17,20.075,3.23,20.075);
  band('iron',brass,0,line,3.43,20.04,3.51,20.04);
  band('iron',coal,0,line,3.48,20.07,3.64,20.07);
  // Recessed wheel on the transom. The whale's paired flukes share the
  // silhouette on the flags, with folded facets instead of a decal.
  const cy=5.87;
  drum('iron',coal,0,cy,19.96,2.59,.29,'round',pi/2);
  band('iron',brass,0,cy,1.13,19.715,1.279,19.83,48,turn);
  band('iron',coal,0,cy,1.279,19.83,1.279,20.1,48,turn);
  band('glow',0xffc473,0,cy,1.083,19.761,1.12,19.747,48,turn);
  for(let i=0;i<48;i++){
    const at=j=>arc(0,cy,1.14,j*turn/48,19.775);
    face('glow',0x205474,[[0,cy,19.738],at(i+1),at(i)],null,null,[1.1,.28,.28]);
    if(i%4===0)boss(...arc(0,cy,1.204,i*turn/48,19.745),.051,gold);
  }
  for(const side of sides){
    const fluke=[[0,-.16,-.59],[.126,.018,-.36],[.276,.136,-.17],[.46,.207,-.079],[.68,.25,.034],[.87,.272,.272]];
    for(let i=0;i<fluke.length-1;i++){
      const [x,h,l]=fluke[i],[X,H,L]=fluke[i+1];
      const ridge=(u,a,b)=>[u*side,cy+(a+b)/2+.023,19.55+.11*u];
      const shape=(u,h)=>[u*side,cy+h,19.68];
      for(const upper of [true,false]){
        const v=[shape(x,upper?h:l),ridge(x,h,l),ridge(X,H,L),shape(X,upper?H:L)];
        face('glow',upper?0xffe9ac:0xe4a348,v,null,null,[.68,1.38,1.37,.83]);
      }
    }
    for(let i=0;i<6;i++){
      const a=-1.29+.202*i;
      const p=(r,t)=>[side*r*cos(t),cy+r*sin(t),19.699];
      face('glow',0xf8b05a,[p(.97,a+.1),p(.837,a+.077),p(.705,a-.12),p(.867,a-.023)]);
    }
  }
  star(0,cy+.506,19.59,.244,.356,0xffffc7);
  for(const s of sides)star(.4*s,cy+.466,19.625,.055,.083,0xffc76f);

  part('portal');
  // Lintel, reveal, and lead flashing over the masonry. A cut stone foot
  // supports the paired bronze ribs each side of the arch.
  box('wood',oak,0,line-.046,20.414,7.74,.246,1.04);
  for(const [y,h,c] of [[4.344,.124,metal],[4.434,.047,brass],[4.51,.081,coal],[4.59,.068,gold]])
    box('iron',c,0,y,19.85,7.52,h,.169);
  band('iron',metal,0,line,3.454,19.376,3.454,20.15);
  band('iron',metal,0,line,3.454,19.376,3.65,19.137);
  band('iron',gold,0,line,3.499,19.218,3.609,19.103);
  band('stone',pale,0,line,3.609,19.103,3.74,18.953);
  band('iron',metal,0,line,4.489,18.99,4.712,19.09);
  band('iron',brass,0,line,4.546,18.961,4.638,19.002);
  band('roof',sea,0,line,4.712,19.09,4.712,21.96);
  band('iron',metal,0,line,4.58,21.96,4.712,21.96);
  for(const s of sides){
    for(const [x,r,c] of [[3.526,.139,metal],[3.734,.194,pale],[4.45,.17,ash]]){
      drum('stone',c,s*x,2.31,18.999,2*r,3.647);
      for(const y of [.73,3.91]){
        drum('iron',metal,s*x,y,18.99,2*r+.064,.133);
        drum('iron',brass,s*x,y+.079,18.99,2*r+.102,.049);
      }
    }
    box('iron',coal,3.505*s,2.38,19.618,.112,3.52,1.36);
    box('iron',brass,s*3.469,2.33,19.065,.04,3.63,.04);
    box('iron',metal,s*3.606,4.52,19.314,.294,.172,.949);
  }
  box('iron',coal,0,8.634,18.731,.708,.708,.148,0,0,pi/4);
  boss(0,8.634,18.638,.411,brass);
  star(0,8.634,18.425,.199,.325,0xffdd86);

  // Tower profiles are revolved in metres. Horizontal UVs follow the
  // circumference, preventing stretched brickwork on the curved wall.
  const steps=16;
  const at=(x,r,y,i)=>[x+r*sin(turn*(i-.5)/steps),y,axis-r*cos(turn*(i-.5)/steps)];
  function course(x,t,c,r,y,R,Y,shade=1){
    const u=pi*(r+R)/(steps*2.8),v=Math.hypot(Y-y,R-r)/2.8;
    for(let i=0;i<steps;i++){
      const points=[at(x,r,y,i),at(x,R,Y,i),at(x,R,Y,i+1),at(x,r,y,i+1)];
      face(t,c,points,[[i*u,0],[i*u,v],[(i+1)*u,v],[(i+1)*u,0]],null,[shade,1,1,shade]);
    }
  }
  function ledge(x,t,c,y,r,h,base){
    course(x,t,c,base,y,r,y+h*.38,.53);
    course(x,t,c,r,y+h*.38,r,y+h*.86);
    course(x,t,c,r,y+h*.86,base,y+h);
  }
  // Tangent frame of one lookout. Positive depth points into the street.
  function frame(x,i){
    const a=turn*i/steps;
    return (u,y,d)=>[x+sin(a)*d+cos(a)*u,y,axis-cos(a)*d+sin(a)*u];
  }
  part('towers');
  for(const s of sides){
    const x=s*shaft;
    course(x,'stone',granite,2.12,0,2,.91,.51);
    ledge(x,'stone',ash,.54,2.158,.28,1.97);
    course(x,'stone',ash,2,.91,1.93,6.77,.73);
    for(const y of [1.09,3.15,6.35]){
      ledge(x,'iron',metal,y,2.075,.222,1.91);
      ledge(x,'iron',brass,y+.164,2.108,.059,1.93);
    }
    // Machicolations carry the overhang of the lantern storey.
    for(let i=0;i<steps;i++){
      const a=turn*i/steps,loc=frame(x,i);
      box('stone',pale,...loc(0,6.847,1.981),.355,.721,.423,.34,-a);
      box('stone',ash,...loc(0,7.151,2.076),.505,.22,.452,0,-a);
    }
    course(x,'stone',granite,1.939,6.69,2.191,7.33);
    ledge(x,'stone',pale,7.157,2.36,.29,2.09);
    ledge(x,'iron',metal,7.386,2.31,.224,2.083);
    ledge(x,'iron',gold,7.404,2.33,.055,2.14);
    course(x,'wall',0xc5ae91,2.124,7.47,2.124,10.01,.51);
    // Recessed windows on alternate facets, stone ribs on the others.
    for(let i=-4;i<=4;i++){
      const a=turn*i/steps,loc=frame(x,i);
      const bar=(t,c,u,y,d,w,h,b)=>box(t,c,...loc(u,y,d),w,h,b,0,-a);
      if(i%2){
        bar('stone',ash,0,8.73,2.158,.34,2.31,.234);
        bar('iron',brass,0,8.78,2.282,.107,1.68,.033);
        for(const y of [7.828,9.63])bar('stone',pale,0,y,2.153,.479,.275,.406);
        continue;
      }
      bar('iron',coal,0,8.423,2.105,1.016,1.51,.098);
      for(const k of sides){
        bar('stone',pale,.487*k,8.413,2.188,.144,1.56,.268);
        for(let j=0;j<3;j++){
          const bright=(i===0||s*i<0) && j!==2;
          bar('glow',bright?(j?0xffc773:0xffdd99):[0x298a97,0x58b9ad,0x32788b][j],
            .198*k,7.986+j*.424,2.162,.361,.382,.028);
        }
      }
      for(let j=0;j<9;j++){
        const p=(q,r,d)=>loc(r*cos(q*pi/9),9.087+r*sin(q*pi/9),d);
        face('glow',j%2?0xffba60:0xffdc86,[p(0,0,2.177),p(j,.443,2.177),p(j+1,.443,2.177)]);
        strut('iron',coal,p(j,0,2.2),p(j,.455,2.2),.032);
        face('stone',pale,[p(j,.423,2.299),p(j+1,.423,2.299),p(j+1,.582,2.299),p(j,.582,2.299)]);
        for(const r of [.423,.582])face('stone',ash,[p(j,r,2.299),p(j+1,r,2.299),p(j+1,r,2.068),p(j,r,2.068)]);
      }
      bar('iron',metal,0,9.073,2.206,.926,.064,.069);
      bar('stone',pale,0,7.738,2.223,1.261,.129,.433);
      bar('iron',metal,0,8.085,2.395,1.185,.062,.065);
      for(let j=-2;j<=2;j++)bar('iron',metal,j*.248,7.932,2.394,.041,.337,.04);
    }
  }

  part('lanterns');
  for(const s of sides){
    const x=gateLamp[0]*s,y=gateLamp[1]+.045,z=gateLamp[2];
    lights?.push([x,gateLamp[1],z-.225,2.22]);
    box('iron',metal,x,3.248,18.87,.233,.98,.262);
    box('iron',metal,x,3.668,18.466,.126,.11,1.006);
    strut('iron',brass,[x,3.128,18.826],[x,3.65,18.322],.093);
    drum('iron',brass,x,3.535,z,.083,.405);
    drum('iron',metal,x,y+.347,z,.661,.332,'cone');
    for(let i=0;i<8;i++){
      const glass=(k,h)=>[x+.221*sin(k*pi/4),y-.045+h,z-.221*cos(k*pi/4)];
      for(const sign of sides)face('glow',0xffdb85,
        [glass(i,0),glass(i+1,0),glass(i+1,sign*.257),glass(i,sign*.257)],null,null,[2.15,2.15,.72,.72]);
    }
    for(const u of sides)for(const v of sides)box('iron',metal,x+u*.151,y-.046,z+v*.151,.044,.54,.044);
    for(const k of sides)drum('iron',brass,x,y-.045+k*.26,z,.533,.064);
    drum('iron',metal,x,y-.41,z,.344,.182);
    drum('iron',brass,x,y-.562,z,.13,.209);
    // Fixed top hem, free lower corners. Use the shared whale pennon atlas.
    const u=4.795*s,rod=17.59;
    for(const edge of sides){
      box('iron',metal,u+edge*.427,6.468,18.604,.072,.093,2.124);
      strut('iron',brass,[u+.427*edge,6.02,19.47],[u+.427*edge,6.469,17.839],.071);
      boss(u+edge*.564,6.495,rod-.076,.116,gold);
    }
    box('iron',brass,u,6.495,rod,1.207,.085,.107);
    const cut=i=>1-.144*(1-Math.abs(i/6-1));
    const flag=(i,j)=>[u+.962*(i/12-.5),6.455-2.54*j/9*cut(i),
      rod-.057*sin(i*1.175+j*.16)-.103*(j/9)**2];
    const uv=(i,j)=>[i/12,1-j/9*cut(i)];
    for(let i=0;i<12;i++)for(let j=0;j<9;j++){
      const corners=[[i,j],[i+1,j],[i+1,j+1],[i,j+1]];
      face('banner',0xffffff,corners.map(p=>flag(...p)),corners.map(p=>uv(...p)),corners.map(([,k])=>.037*k));
    }
  }

  part('roofs');
  for(const s of sides){
    const x=shaft*s;
    ledge(x,'iron',coal,9.73,2.235,.232,2.1);
    ledge(x,'stone',ash,9.883,2.391,.242,2.11);
    ledge(x,'iron',brass,10.012,2.423,.069,2.178);
    for(let i=0;i<steps;i++){
      box('wood',oak,...frame(x,i)(0,10.193,2.24),.274,.281,.586,0,-turn*i/steps);
    }
    // A swept lower eave, two slate pitches and raised copper seams.
    course(x,'wood',oak,2.084,10.002,2.573,10.226,.48);
    course(x,'iron',coal,2.573,10.226,2.573,10.342);
    course(x,'iron',brass,2.573,10.342,2.576,10.384);
    const profile=[[2.576,10.384],[1.846,11.181],[1.25,12.218],[.18,14.815]];
    for(let row=0;row<3;row++){
      const [r,y]=profile[row],[R,Y]=profile[row+1];
      course(x,'roof',[0x366271,0x2b5a70,0x2b556a][row],r,y,R,Y,.73);
      for(let i=0;i<steps;i+=2)strut('iron',0x62828b,at(x,r,y,i),at(x,R,Y,i),.067);
    }
    ledge(x,'iron',brass,11.108,1.98,.171,1.772);
    ledge(x,'iron',brass,12.164,1.342,.089,1.228);
    drum('iron',brass,x,14.88,axis,.523,.32,'cap');
  }

  part('vanes');
  for(const s of sides){
    const x=s*shaft;
    drum('iron',brass,x,15.407,axis,.086,1.055);
    drum('iron',gold,x,15.96,axis,.171,.338,'cone');
    box('iron',brass,x,15.424,axis,1.412,.068,.066);
    for(const k of sides){
      const p=(u,h,z=0)=>[x+u,15.424+h*k,axis+z];
      face('iron',gold,[p(-.45,0),p(-.218,.232),p(-.887,.314),p(-.668,0)]);
      face('iron',gold,[p(.924,0),p(.553,.151),p(.584,0)]);
    }
  }
}
