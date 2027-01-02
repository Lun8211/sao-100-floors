// MIT · ai_assisted: true · human_reviewed: false
// 054 · 朔姨的花冠鋪。局部 X 向街北、Y 朝上、Z 面向街心，原點在門檻。
const P=(x,y,z)=>[z-7.36,y,4-x];
// The same three rows back the static glass and the festival lights. Keep the
// replacement faces in the gap between the glass and the projecting muntins.
function opening(x,y,z,r,h,upper){
  const panes=Array.from({length:3},(_,i)=>{
    const centre=y+h*(i+.5)/3, height=h/3-.016;
    return {centre,height,light:[...P(x,centre,z+.065),.006,height,2*r]};
  });
  return {x,y,z,r,h,upper,panes};
}
const upstairs=[-2.22,0,2.22].map(x=>opening(x,4.037,.444,.563,1.296,true));
const storefront=[-2.22,2.22].map(x=>opening(x,.835,.205,.786,1.354,false));
export const floristWindows=[...upstairs,...storefront];

// Parts are logical units for export. At runtime all of them share the street's material batches.
export function floristHouse({box,drum,strut,face,solid,groundShadow,lights,part=()=>{}},sign){
  const {sin,cos,PI,sqrt,abs}=Math, tau=2*PI, sides=[-1,1];
  const dark=0x442d2e,oak=0x855034,walnut=0x61342c,shadow=0x2b272e,
    jade=0x196355,sage=0x40856b,cream=0xfbe4b9,ivory=0xffebc4,limestone=0xd6ba94,
    honey=0xe6ae5e,gold=0xffd689,bronze=0xad6334,blue=0x254a57;
  const slab=(t,c,x,y,z,w,h,d,tilt=0)=>box(t,c,...P(x,y,z),w,h,d,0,PI/2,tilt);
  const rod=(t,c,a,b,w,d=w)=>strut(t,c,P(...a),P(...b),w,d);
  const wood=(a,b,w,c=dark)=>rod('wood',c,a,b,w);
  const panel=(t,c,v,uv=null,s=null)=>face(t,c,v.map(p=>P(...p)),uv,null,s);
  const pot=(t,c,x,y,z,r,h,form='round',rx=0)=>drum(t,c,...P(x,y,z),2*r,h,form,rx);
  const polar=(x,y,z,r,a)=>[x+r*cos(a),y+r*sin(a),z];
  const pattern=(palette,i)=>palette[Math.abs(i)%palette.length];
  let seed=17054;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  // Plane-faced bands with a bevel. t0 and t1 are the ends of the sweep.
  function band(t,c,x,y,z,r0,r1,depth=0,t0=0,t1=tau,n=24){
    for(let i=0;i<n;i++){
      const a=t0+(t1-t0)*i/n,b=t0+(t1-t0)*(i+1)/n;
      const get=(r,a,d)=>polar(x,y,d,r,a);
      panel(t,c,[get(r0,a,z),get(r1,a,z),get(r1,b,z),get(r0,b,z)]);
      if(depth){
        panel(t,c,[get(r1,a,z),get(r1,a,z-depth),get(r1,b,z-depth),get(r1,b,z)]);
        panel(t,c,[get(r0,a,z),get(r0,b,z),get(r0,b,z-depth),get(r0,a,z-depth)]);
      }
    }
  }
  function fan(t,c,x,y,z,r,start=0,end=tau,n=24){
    for(let i=0;i<n;i++){
      const a=start+(end-start)*i/n,b=start+(end-start)*(i+1)/n;
      panel(t,Array.isArray(c)?c[i%c.length]:c,[[x,y,z],polar(x,y,z,r,a),polar(x,y,z,r,b)]);
    }
  }
  function head(x,y,z,r,w,d,col){
    band('paint',col,x,y,z,r,r+w,d,0,PI,18);
    band('iron',honey,x,y,z+.015,r+.012,r+.036,0,0,PI,18);
    slab('iron',honey,x,y+r+w*.54,z+.015,w*.84,w*1.14,d*.55,PI/4);
  }

  part('wall');
  // Plinth, recessed ground floor and projecting upper floor.
  slab('wall',0xf4d7a2,0,1.68,-2.94,7.2,3.36,5.88);
  slab('wall',0xfce4b6,0,4.92,-2.83,7.21,3.16,6.23);
  solid(-10.3,4,5.88,7.22,6.22);
  groundShadow(-6.67,4,4.82,8.51);
  const ridge=10.02,eave=6.42,span=3.86;
  // A steeper upper pitch and a kicked eave leave a recess for carved verge boards.
  function roofY(u){const q=abs(u)/span;return ridge-4.75*q+1.15*q*q;}
  const pitch=Array.from({length:7},(_,i)=>i*span/6);
  for(const rear of [false,true]){
    const z=rear?-5.945:.302;
    for(const s of sides){
      for(let i=0;i<6;i++){
        const a=pitch[i],b=pitch[i+1];
        if(!i)panel('wall',cream,[[0,6.4,z],[s*b,6.4,z],[s*b,roofY(b),z],[0,ridge,z]]);
        else panel('wall',cream,[[s*a,6.4,z],[s*b,6.4,z],[s*b,roofY(b),z],[s*a,roofY(a),z]]);
      }
    }
    if(rear)slab('wall',0xebce9c,0,1.7,-5.91,7.21,3.4,.08);
  }
  for(const s of sides){
    slab('stone',limestone,s*2.25,.33,.05,2.73,.66,.27);
    slab('stone',cream,s*2.25,.67,.17,2.78,.11,.32);
    slab('stone',0xa3937b,s*3.54,.32,-2.94,.2,.64,5.89);
    slab('stone',cream,s*3.57,.64,-2.91,.19,.1,5.94);
    for(let k=0;k<7;k++){
      slab('stone',k%2?0xc9ad87:0xe2c89d,s*3.48,k*.414+.208,.11,k%2?.43:.29,.385,.32);
      slab('stone',k%2?0xe1c09a:0xc7aa85,s*3.54,k*.414+.208,-.18,.245,.38,k%2?.63:.43);
    }
    for(let j=0;j<2;j++)for(let i=0;i<5;i++)
      slab('stone',pattern([0xb29a7e,0xd7ba90,0xcda987],i+j),s*(1.18+i*.46),.16+j*.31,.188,.43,.28,.087);
  }
  slab('stone',limestone,0,.3,-5.97,7.1,.6,.2);
  // Existing merchants and the cart own the pavement in front of the flower boxes.
  for(const s of sides)solid(-6.4,4+s*2.15,.5,1.54,.91);

  part('timber');
  for(const z of [.375,-6.03]){
    const f=z>0?1:-1;
    for(const [y,h,w,c] of [[3.18,.26,.39,dark],[3.38,.21,.47,oak],[3.59,.087,.52,bronze],[6.36,.24,.3,dark]])
      slab('wood',c,0,y,z,7.34,h,w);
    for(const s of sides){
      for(const b of [1.06,3.42]){
        slab('wood',dark,s*b,f>0?1.69:1.86,f>0?z-.23:z+.031,.21,f>0?3.32:2.51,.3);
        slab('wood',dark,s*b,4.97,z,.195,2.78,.21);
        slab('wood',oak,s*b,4.93,z+f*.104,.076,2.55,.038);
        for(const h of [3.73,6.14])slab('wood',oak,s*b,h,z,.286,.18,.28);
        wood([s*b,2.66,z-f*.172],[s*b,3.24,z+f*.317],.14,walnut);
      }
      wood([s*3.41,5.44,z],[s*2.83,6.34,z],.145);
      wood([s*1.08,5.83,z],[s*1.65,6.34,z],.119);
      wood([s*2,6.36,z],[s*2,roofY(2),z],.155);
      wood([s*1.97,6.37,z],[s*.97,7.2,z],.14);
      wood([s*1.99,6.39,z],[s*2.50,roofY(2.50),z],.13);
      wood([s*(f>0?.2:.041),8.42,z],[s*.94,roofY(.94),z],.12);
    }
    slab('wood',dark,0,9.14,z,.21,1.76,.22);
    if(z<0){
      for(const i of [-2,0,2])slab('wood',walnut,i,1.86,z,.175,2.6,.22);
      slab('wood',dark,0,.654,z,7.16,.126,.208);
      for(const s of sides){
        wood([s*3.405,.683,z],[s*2.03,1.94,z],.135);
        wood([s*3.405,3.03,z],[s*2.03,1.94,z],.135);
        const u=s*1.513;
        slab('wood',dark,u,1.92,z,.724,1.19,.141);
        for(const a of sides)for(const k of sides)
          slab('glow',k>0?0x526d70:0xc08a63,u+.157*a,1.92+.259*k,z-.08,.263,.462,.049);
        slab('stone',limestone,u,1.313,z-.087,.863,.095,.284);
      }
      wood([0,6.37,z],[0,8.55,z],.17);
      for(const s of sides)wood([s*.06,6.44,z],[s*1.63,roofY(1.63),z],.135);
    }
  }
  for(const s of sides){
    for(const h of [3.26,3.53,6.32])slab('wood',h===3.53?oak:dark,s*3.59,h,-2.84,.155,.18,6.61);
    for(let i=0;i<4;i++){
      const v=-.19-i*1.883;
      slab('wood',dark,s*3.565,3.4,v,.165,5.92,.19);
      if(i<3){
        for(const h of [.77,3.7]){
          wood([3.58*s,h,v],[3.58*s,h+2.47,v-1.86],.124);
          wood([3.58*s,h+2.47,v],[3.58*s,h,v-1.86],.124);
        }
      }
    }
  }

  part('roof');
  const front=1.04,back=-6.38;
  const shades=[0x376376,0x3b6677,0x386171,0x396475,0x3f6876];
  for(const s of sides){
    // Continuous underlay plus courses of overlapping slate, no flat silhouette.
    for(let i=0;i<6;i++){
      const a=pitch[i],b=pitch[i+1];
      panel('wood',dark,[[s*a,roofY(a),front],[s*b,roofY(b),front],[s*b,roofY(b),back],[s*a,roofY(a),back]],
        [[0,0],[.55,0],[.55,4],[0,4]]);
      for(const z of [front,back]){
        const offset=z>0?1:-1;
        for(const [h,w,col] of [[-.063,.229,dark],[.037,.087,honey],[-.14,.054,bronze]]){
          const d=z+(h===-.063?0:.117)*offset;
          wood([s*a,roofY(a)+h,d],[s*b,roofY(b)+h,d],w,col);
        }
      }
    }
    for(let i=0;i<14;i++){
      const a=i*span/14,b=(i+1)*span/14+.04;
      // The U coordinate runs along the eave, V along the curved roof slope.
      for(let j=0;j<18;j++){
        const d0=back+(front-back)*j/18,d1=d0+(front-back)/18;
        const v0=1-i/8,v1=v0-.138;
        const col=pattern(shades,Math.floor(rand()*5));
        panel('roof',col,[[s*a,roofY(a)+.048,d0],[s*b,roofY(b)+.122,d0],[s*b,roofY(b)+.122,d1],[s*a,roofY(a)+.048,d1]],
          [[j/7,v0],[j/7,v1],[(j+1)/7,v1],[(j+1)/7,v0]]);
        if(i===13||j%2===i%2)
          panel('paint',blue,[[s*b,roofY(b)+.122,d0],[s*b,roofY(b)+.027,d0],[s*b,roofY(b)+.027,d1],[s*b,roofY(b)+.122,d1]]);
      }
    }
    slab('wood',dark,s*3.85,eave-.08,-2.67,.21,.26,7.49);
    slab('iron',bronze,s*3.97,eave+.008,-2.67,.077,.109,7.5);
    for(let i=0;i<6;i++){
      const a=pitch[i]+.25;
      wood([s*a,roofY(a)-.142,.254],[s*a,roofY(a)-.142,1.055],.125,walnut);
    }
  }
  slab('iron',bronze,0,ridge+.083,-2.67,.209,.148,7.6);
  for(const z of [front-.084,back+.085]){
    pot('iron',bronze,0,10.28,z,.096,.49);
    pot('iron',gold,0,10.65,z,.142,.495,'cone');
    pot('iron',honey,0,10.16,z,.19,.108);
  }
  // One double flue, stepped coping and flashing.
  slab('stone',0xc6906d,1.91,8.34,-4.13,.68,2.62,.95);
  for(const [y,c,w] of [[8.49,blue,.77],[9.27,limestone,.73],[9.54,cream,.85]])
    slab('stone',c,1.91,y,-4.13,w,.151,w+.32);
  for(const z of [-4.36,-3.9]){
    pot('paint',0xb5694d,1.91,9.86,z,.155,.49,'cap',PI);
    pot('paint',0xda8860,1.91,10.09,z,.208,.12);
    pot('paint',shadow,1.91,10.153,z,.135,.012);
  }

  part('windows');
  // Pointed petals are folded about the centre rib so the enamel catches side light.
  function rosette(point,r,glass){
    for(let i=0;i<8;i++){
      const a=tau*i/8,c=glass?(i%2?0xffab72:0xffe9af):(i%2?ivory:gold);
      const at=(u,k,h)=>point(a+u,r*k,h);
      const root=at(0,.175,.02),tip=at(0,.94,.055),mid=at(0,.6,.108);
      for(const side of sides){
        panel(glass?'glow':'paint',c,[root,at(.378*side,.435,.038),at(.302*side,.706,.043),mid],null,[.64,.9,1,1]);
        panel(glass?'glow':'paint',c,[mid,at(.302*side,.706,.043),tip]);
      }
    }
  }
  const roseY=7.57;
  fan('paint',0x143f4b,0,roseY,.451,.889);
  band('wood',dark,0,roseY,.605,.899,1.043,.32);
  band('paint',jade,0,roseY,.624,.811,.94,.235);
  for(const r of [.815,.928])band('iron',honey,0,roseY,.635,r,r+.027);
  rosette((a,r,h)=>polar(0,roseY,.478+h,r,a),.81,true);
  for(let i=0;i<8;i++){
    const a=tau*(i+.5)/8;
    slab('glow',0x89ceb4,...polar(0,roseY,.545,.681,a),.105,.105,.075,a-PI/4);
  }
  band('iron',honey,0,roseY,.602,.137,.195,.108,0,tau,16);
  fan('glow',0xe46a52,0,roseY,.583,.137);
  // Arched casements. Warm panes below, cooler daylight reflected upstairs.
  function casement({x,y,z,r,h,upper,panes}){
    const yc=y+h;
    slab('wood',dark,x,y+h/2,z-.081,2*r+.19,h+.044,.211);
    const glass=upper?[0xa06749,0xdda566,0x547778]:[0xc96249,0xffad66,0xffdf99];
    for(let i=0;i<3;i++)
      slab('glow',glass[i],x,panes[i].centre,z+.038,2*r,panes[i].height,.045);
    fan('glow',upper?[0x638c8d,0x486774]:[0xf8af66,0xffdf9e],x,yc,z+.057,r,0,PI,12);
    head(x,yc,z+.148,r,.112,.204,dark);
    for(let i=0;i<7;i++)
      rod('paint',jade,[x,yc,z+.087],polar(x,yc,z+.087,r+.009,i*PI/6),.037,.031);
    fan('iron',honey,x,yc,z+.129,r*.28,0,PI,10);
    for(const s of sides){
      slab('wood',jade,x+s*(r+.046),y+h/2,z+.073,.103,h,.152);
      slab('paint',dark,x+s*r*.51,y+h/2,z+.082,.038,h,.049);
    }
    slab('wood',jade,x,y+h/2,z+.105,.075,h,.095);
    for(let k=1;k<=3;k++)slab('wood',k===3?jade:dark,x,y+h*k/3,z+.102,2*r+.09,k===3?.093:.043,.061);
    slab('stone',cream,x,y-.055,z+.07,r*2+.47,.12,.47);
    if(upper)for(const s of sides){
      const a=x+s*(r+.271);
      slab('wood',jade,a,y+.62,z,.303,1.286,.127);
      for(let k=0;k<9;k++)slab('paint',k%2?sage:0x37755d,a,y+.091+k*.133,z+.076,.246,.106,.031);
      for(const k of [.106,1.13])slab('iron',bronze,a,y+k,z+.091,.328,.046,.036);
    }
  }
  for(const window of upstairs){
    const {x}=window;
    casement(window);
    for(const s of sides){
      slab('wood',dark,x+s*.316,4.77,-6.058,.63,1.58,.21);
      for(let k=0;k<3;k++)slab('glow',k?0x466372:0x9b805c,x+s*.313,4.77+(k-1)*.47,-6.187,.524,.42,.061);
    }
    slab('stone',limestone,x,3.96,-6.192,1.58,.124,.372);
  }

  part('shop');
  for(const window of storefront)casement(window);
  // Stone voussoirs around a recessed transom and two separately framed door leaves.
  slab('paint',shadow,0,1.034,.064,1.96,2.07,.143);
  slab('stone',limestone,0,.032,.515,2.116,.064,1.055);
  for(let k=0;k<3;k++)slab('wood',oak,0,.065,.419+k*.232,1.88,.021,.213);
  slab('iron',honey,0,.081,.97,2.017,.034,.064);
  head(0,2.076,.385,.777,.184,.341,jade);
  fan('glow',[0xf38554,0xffcd80],0,2.076,.212,.778,0,PI,16);
  for(let j=0;j<=8;j++)
    rod('paint',jade,[0,2.076,.279],polar(0,2.076,.279,.796,j*PI/8),.041);
  band('iron',gold,0,2.076,.308,.383,.412,.054,0,PI,16);
  for(let j=0;j<13;j++){
    const a=j*PI/13;
    band('paint',j===6?gold:(j%2?cream:limestone),0,2.076,.498+(j===6?.048:0),.935,j===6?1.13:1.094,.38,a+.01,a+PI/13-.01,2);
  }
  for(const s of sides){
    slab('wood',dark,s*.877,1.058,.203,.18,2.078,.356);
    for(let i=0;i<6;i++)slab('stone',i%2?limestone:cream,s*1.005,.182+.34*i,.396,.189,.333,.218);
    slab('stone',ivory,s*.99,2.042,.395,.318,.162,.313);
    const x=s*.411;
    slab('paint',0x174c47,x,1.056,.18,.807,1.96,.11);
    for(const [y,h] of [[.497,.514],[1.377,.947]]){
      slab('paint',0x247964,x,y,.256,.55,h,.061);
      for(const t of sides){
        slab('paint',sage,x+t*.307,y,.29,.048,h+.092,.071);
        slab('paint',sage,x,y+t*(h/2+.019),.292,.606,.041,.061);
      }
    }
    slab('iron',honey,x,1.547,.307,.211,.211,.052,PI/4);
    slab('paint',jade,x,1.547,.349,.122,.122,.049,PI/4);
    slab('iron',bronze,s*.194,1.027,.345,.113,.225,.085);
    band('iron',gold,s*.194,.982,.435,.075,.096,.044,0,tau,12);
    for(const y of [.22,1.863])slab('iron',bronze,s*.691,y,.334,.251,.056,.065);
    const u=s*1.243;
    wood([u,2.394,.327],[u,2.394,.881],.078);
    pot('iron',dark,u,2.318,.786,.026,.173);
    pot('iron',bronze,u,2.178,.786,.177,.135,'cone');
    pot('glow',0xffda88,u,1.952,.786,.123,.344);
    pot('iron',bronze,u,1.755,.786,.137,.081,'cap',PI);
    for(const k of sides)slab('iron',dark,u+k*.125,1.921,.786,.028,.384,.038);
    lights.push([...P(u,1.97,.786),1.28]);
  }
  slab('wood',jade,0,2.038,.321,1.714,.145,.163);
  slab('iron',honey,0,2.054,.411,1.709,.036,.036);

  part('awning');
  // Two bowed cloth canopies, split so the whole central arch is visible.
  for(const s of sides){
    const edge=2.294,drop=2.658;
    const hem=(k,t,h=0)=>[s*(1.167+k*.33),3.522-.864*t-.177*sin(t*PI)-h,.51+t*(edge-.51)];
    for(let i=0;i<7;i++){
      const dye=i%2?0xffdfbc:0xb63053;
      for(let j=0;j<6;j++){
        const a=j/6,b=(j+1)/6;
        panel('linen',dye,[hem(i,a),hem(i,b),hem(i+1,b),hem(i+1,a)],null,[.97,.92,.92,.97]);
        if(i%2===0)for(const k of [i+.084,i+.895]){
          const stitch=(k,t)=>{const p=hem(k,t);p[1]+=.006;return p;};
          panel('paint',0xf19d69,[stitch(k,a),stitch(k,b),stitch(k+.028,b),stitch(k+.028,a)]);
        }
      }
      const edgeAt=(k,h=0)=>hem(i+k/6,1,.118+.133*sin(k*PI/6)+h);
      for(let k=0;k<6;k++){
        panel('linen',dye,[hem(i+k/6,1),hem(i+(k+1)/6,1),edgeAt(k+1),edgeAt(k)],null,[1,1,.79,.79]);
        panel('paint',honey,[edgeAt(k),edgeAt(k+1),edgeAt(k+1,.025),edgeAt(k,.025)]);
      }
    }
    wood([s*1.126,drop,edge-.05],[s*3.518,drop,edge-.05],.107);
    for(const x of [1.167,3.45]){
      rod('iron',bronze,[s*x,drop,.428],[s*x,drop,edge-.062],.074);
      wood([s*x,1.996,.403],[s*x,drop,edge-.284],.069);
      pot('iron',honey,s*x,drop-.156,edge,.039,.346);
      pot('iron',honey,s*x,drop-.365,edge,.089,.145,'cap');
    }
  }

  part('garden');
  // Alternate the two sides of each folded leaf and tilt the flower cups outwards.
  const greens=[0x38613a,0x648535,0x33815a,0x8da946,0x195643];
  const flowers=[0xeda23c,0xc53b58,0xffaa8c,0xffedd2,0xef5675,0xffedd2];
  function leaf(x,y,z,a,r){
    const p=(t,d,h)=>[x+r*(t*cos(a)-d*sin(a)),y+r*(t*sin(a)+d*cos(a)),z+h*r];
    const c=pattern(greens,Math.floor(rand()*5));
    for(const s of sides)panel('leaf',c,[p(0,0,0),p(.53,.32*s,.143),p(1,0,.43),p(.43,0,.34)],null,[.37,.91,1.26,.84]);
  }
  function rose(x,y,z,r,c){
    const f=rand()*PI;
    const p=(a,d,h)=>[x+cos(a)*d*r,y+sin(a)*d*r*.91+h*r*.41,z+h*r*.91-sin(a)*d*r*.41];
    for(let j=0;j<5;j++){
      const a=f+j*tau/5;
      panel('leaf',c,[p(a,0,0),p(a-.69,.701,.28),p(a,1,.47),p(a+.69,.701,.28)],null,[.36,.9,1.25,.81]);
    }
    panel('glow',0xffc452,[0,1,2,3].map(i=>p(i*PI/2,.313,.29)));
  }
  function spray(x,y,z,r,offset){
    for(let j=0;j<6;j++)leaf(x,y,z,j*tau/6+rand()*.59,(1.19+rand()*.81)*r);
    rose(x,y,z+r*.5,r,pattern(flowers,offset));
  }
  for(const {x} of upstairs){
    slab('wood',walnut,x,3.928,.811,1.63,.318,.406);
    slab('wood',oak,x,4.077,.811,1.684,.076,.466);
    for(const s of sides){
      slab('iron',bronze,x+s*.616,3.95,1.023,.065,.318,.057);
      wood([x+s*.616,3.518,.487],[x+s*.616,3.87,.937],.087);
    }
    for(let k=0;k<10;k++)
      spray(x-.743+k*.163,4.098+.115*rand(),.952+rand()*.088,.103+rand()*.038,k+Math.round(x));
    for(const s of sides){
      for(let i=0;i<4;i++)spray(x+s*(.692+.09*sin(i)),4.12-.145*i,1.099,.101-i*.011,i+3);
    }
  }
  for(const s of sides){
    const x=s*2.15;
    for(const k of [-1,0,1]){
      const u=x+k*.497,h=k===0?.85:.702;
      pot('wood',oak,u,h*.5,.955,.25,h,'cap',PI);
      for(const y of [.105,h-.054])pot('iron',bronze,u,y,.955,y>.4?.266:.194,.062);
      for(let j=0;j<11;j++){
        const a=j*2.4,r=.078*sqrt(j);
        const root=[u,h-.081,.955],top=[u+r*cos(a),h+.432-r+.116*rand(),.955+r*sin(a)];
        rod('leaf',0x356335,root,top,.022);
        spray(...top,.117+.021*rand(),k*2+j%3+2);
      }
    }
    for(let j=0;j<11;j++){
      const a=.122+j*.131;
      spray(s*1.049*cos(a),2.076+1.041*sin(a),.56+.04*rand(),.101+rand()*.045,j+3);
    }
    for(let i=0;i<19;i++){
      const t=i/18;
      const p=[s*(.162+3.21*t),6.35-.447*sin(t*PI),.648+.047*sin(PI*t*3)];
      spray(...p,.097+rand()*.034,i);
    }
    for(let i=0;i<10;i++)spray(s*(3.402+.069*cos(i)),6.31-.174*i,.61,.139-i*.007,i);
  }

  part('sign');
  // Shared centre and envelope are also used by the street's camera occlusion checks.
  const sx=4-sign.z,sy=sign.y,sz=7.36+sign.x;
  slab('wood',walnut,sx,4.866,(sz+.864)/2,.125,.148,sz+.142);
  rod('iron',bronze,[sx,5.541,.437],[sx,4.913,sz+.014],.078);
  for(let j=0;j<13;j++){
    const at=k=>[sx,4.842-.66*cos(PI*k/26),.489+.66*sin(PI*k/26)];
    rod('iron',bronze,at(j),at(j+1),.052);
  }
  for(const s of sides){
    rod('iron',bronze,[sx,4.899,sz+s*.408],[sx,sy+.781,sz+s*.399],.047);
    pot('iron',honey,sx,4.875,sz+s*.403,.077,.182);
  }
  pot('iron',gold,sx,sy,sz,.919,.165,'round',PI/2);
  pot('paint',0x125049,sx,sy,sz,.856,.192,'round',PI/2);
  for(const s of sides){
    const at=(a,r,h)=>[sx+s*(.101+h),sy+sin(a)*r,sz+cos(a)*r];
    rosette(at,.736,false);
    for(let i=0;i<24;i++){
      const a=i*tau/24;
      panel('iron',honey,[at(a,.708,.011),at(a+.038,.751,.034),at(a,.803,.021),at(a-.041,.755,.021)]);
    }
    pot('iron',bronze,sx+s*.184,sy,sz,.19,.072,'round',PI/2);
    pot('glow',0xffbb54,sx+s*.224,sy,sz,.146,.04,'round',PI/2);
  }
}
