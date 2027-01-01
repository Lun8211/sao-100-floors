// MIT · ai_assisted: true · human_reviewed: true
// 054 · 迎賓街五間鄰店的輪廓記號與三座攤亭的陳列。
// 只用 outside.js 傳入的 box、drum、strut、face 併進街景既有的材質批次，
// 不取亂數、不加光源、不加碰撞，也不畫金菱形、花環或月牙床牌。
// 接線：house() 結尾呼叫 marketFront(tools,side,z)，攤位迴圈內呼叫 stallDisplay(tools,side,z)。
const TAU=Math.PI*2, RISE=2.94, PITCH=3.2/3.88, STOREY=4.7;
const dark=0x473536, oak=0x986245, bronze=0xc59152, cream=0xffe9be, ink=0x2f3a44;
const marine=0x254c5a, wine=0x493c54;

// 與 outside.js 的 house(side,z,line,h,stucco,dye) 同值。slate 是該屋原本的瓦色。
export const fronts=Object.freeze([
  {id:'dormers', side:-1,z:11.24, line:7.92,h:6.43,stucco:0xe7b07f,slate:marine},
  {id:'bouquets',side:-1,z:-3.24, line:7.92,h:7.22,stucco:0xdfa07d,slate:marine},
  {id:'sundial', side:-1,z:-10.48,line:7.96,h:6.36,stucco:0xf3dcaf,slate:wine},
  {id:'louvre',  side:1, z:14.24, line:7.95,h:6.22,stucco:0xe5c797,slate:wine},
  {id:'lattice', side:1, z:-.24,  line:9.1, h:6.45,stucco:0xe7b98e,slate:wine}
].map(Object.freeze));
// 檯面頂 1.035，半寬 .64，半長 1.435。x 與 outside.js 的攤位迴圈同值。
export const stalls=Object.freeze([
  {id:'sheaves', side:-1,z:-.67, x:-5.99},
  {id:'baskets', side:1, z:-3.03,x:6.1},
  {id:'lanterns',side:-1,z:-15,  x:-5.99}
].map(Object.freeze));
export const counter=Object.freeze({top:1.035,half:.64,reach:1.435,beam:3.165});

// 三層局部座標。u 沿街、d 由牆面朝街心。
// roof 的高度由瓦面中線起算，瓦的上表面再高 .136。storey 以二樓窗心 4.7 為零。eave 以簷高 h 為零。
export function frontFrame({side,z,line,h}){
  const pt=(u,y,d=0)=>[side*(line-d),y,z+u];
  return {
    roof:(u,rise=0,d=0)=>pt(u,h+RISE-PITCH*Math.abs(u)+rise,d),
    storey:(u,y=0,d=0)=>pt(u,STOREY+y,d),
    eave:(u,y=0,d=0)=>pt(u,h+y,d)
  };
}

const build={
  // 西側南屋。兩坡各立一扇面街的窄老虎窗，牆腳沿瓦面中線收進主屋面，小脊與主脊平行。
  dormers({box,drum,strut,face},{eave},{stucco,slate}){
    const u1=1.6, u2=2.5, um=2.05, front=.9, top=RISE-.75, apex=RISE-.25, on=u=>RISE-PITCH*u;
    for(const s of [-1,1]){
      const E=(u,y,d)=>eave(s*u,y,d);
      // 背面也封起來，從照相模式或高處回望時不露空。
      for(const d of [front,-front]){
        face('wall',stucco,[E(u1,on(u1),d),E(u2,on(u2),d),E(u2,top,d),E(u1,top,d)]);
        face('wall',stucco,[E(u1,top,d),E(u2,top,d),E(um,apex-.02,d)]);
      }
      for(const u of [u1,u2])face('wall',stucco,[E(u,on(u),front),E(u,on(u),-front),E(u,top,-front),E(u,top,front)]);
      for(const k of [-1,1]){
        box('roof',slate,...E(um+k*.265,apex-.265,0),2,.09,.792,s*k*.838);
        strut('wood',dark,E(um+k*.56,top-.07,front+.07),E(um,apex+.02,front+.07),.07);
      }
      box('iron',bronze,...E(um,apex+.06,0),2.04,.08,.1);
      drum('iron',bronze,...E(um,apex+.25,front+.05),.1,.3,'cone');
      box('wood',dark,...E(um,RISE-.97,front+.02),.07,.9,.44);
      for(const i of [0,1])box('glow',i?0x516768:0x3c5560,...E(um,RISE-1.165+i*.39,front+.065),.03,.36,.32);
      box('stone',cream,...E(um,RISE-1.45,front+.06),.14,.06,.56);
    }
  },
  // 東側南屋。屋脊前端一座低矮的通風百葉，上覆兩層瓦帽。
  louvre({box,face},{eave},{side,slate}){
    const top=(u,y,d)=>eave(u,RISE+y,d), dc=-.56, len=2.7, tilt=.243;
    // 山牆面在 d=.29，再往外的屋面底下露空。箱體只做到山牆面內側，出挑處改用牆腳沿瓦片中線的面，
    // 正面百葉片也只留中線以上的兩段，屋簷底不露箱底。
    const back=dc-len/2, inner=.27, front=dc+len/2, half=.78;
    box('wood',dark,...top(0,-.1,(back+inner)/2),inner-back,1.2,2*half);
    for(const s of [-1,1]){
      face('wood',dark,[top(0,0,front),top(s*half,-PITCH*half,front),top(s*half,.5,front),top(0,.5,front)]);
      face('wood',dark,[top(s*half,-PITCH*half,inner),top(s*half,-PITCH*half,front),top(s*half,.5,front),top(s*half,.5,inner)]);
    }
    for(const y of [-.3,-.1,.1,.3]){
      const cut=Math.max(0,(.07-y)/PITCH);
      for(const s of [-1,1]){
        box('wood',oak,...top(s*(.75+cut)/2,y,.81),.05,.13,.75-cut,0,0,-side*.5);
        box('wood',oak,...top(s*.8,y,dc),len-.1,.13,.05,-s*.5);
      }
    }
    box('wood',dark,...top(0,.77,dc),2.1,.36,.84);
    box('wood',oak,...top(0,.78,dc+1.07),.04,.1,.8,0,0,-side*.5);
    for(const s of [-1,1]){
      box('roof',slate,...top(s*.525,.575,dc-.02),3.1,.09,1.082,s*tilt);
      box('roof',slate,...top(s*.36,.995,dc),2.5,.09,.742,s*tilt);
    }
    box('iron',bronze,...top(0,1.1,dc),2.6,.1,.16);
  },
  // 西街 z=-3.24。三支挑臂加斜撐托住橫桿，乾花束倒掛，窗心留空。
  bouquets({box,drum,strut,face},{storey:S}){
    const rail=1.2, out=1.36;
    const hues=[0xc9a45c,0xb5696a,0x8573a3,0xd8b36a,0xa8552f,0x8a9562];
    strut('wood',oak,S(-3.52,rail,out),S(1.08,rail,out),.09);
    for(const u of [-3.44,-1.03,1.03]){
      strut('wood',dark,S(u,rail,.3),S(u,rail,out+.1),.08);
      strut('wood',dark,S(u,.3,.42),S(u,rail-.04,1.18),.08);
      box('iron',bronze,...S(u,.3,.44),.06,.2,.14);
    }
    bouquetSpots.forEach(([u,drop,wide,size],i)=>{
      const top=rail-.05-drop, base=top-.12-size;
      box('iron',bronze,...S(u,rail,out),.14,.14,.06);
      strut('linen',0xd8c7a2,S(u,rail-.05,out),S(u,top-.04,out),.03);
      drum('leaf',0x8d7848,...S(u,top-.1,out),.09,.2);
      drum('leaf',hues[i%6],...S(u,base+size/2,out),wide,size,'cone');
      const [x,y,z]=S(u,base,out), r=wide*.5;
      for(let k=0;k<7;k++){
        const a=k*TAU/7+i, c=Math.cos, n=Math.sin;
        face('leaf',hues[(i+k+2)%6],[[x+r*c(a-.42),y+.02,z+r*n(a-.42)],[x+r*c(a+.42),y+.02,z+r*n(a+.42)],
          [x+r*.6*c(a),y-.1,z+r*.6*n(a)]]);
      }
    });
  },
  // 西街 z=-10.48 的山牆。半圓日晷盤、十三道長短刻度與斜出的晷針。
  sundial({box,strut,face},{eave:E}){
    const cy=1.75, R=1, chalk=0xe8dcc3;
    const arc=(i,r,d)=>E(r*Math.cos(Math.PI+i*Math.PI/12),cy+r*Math.sin(Math.PI+i*Math.PI/12),d);
    for(let i=0;i<12;i++){
      face('stone',chalk,[E(0,cy,.56),arc(i,R,.56),arc(i+1,R,.56)],[[.5,1],[i/12,0],[(i+1)/12,0]]);
      strut('wood',dark,arc(i,R,.45),arc(i+1,R,.45),.3,.08);
    }
    box('wood',dark,...E(0,cy+.04,.45),.3,.1,2*R+.16);
    for(let i=0;i<=12;i++){
      const major=i%3===0;
      strut('iron',ink,arc(i,major?.38:.72,.585),arc(i,.93,.585),.03,major?.05:.03);
    }
    box('iron',ink,...E(0,cy-.06,.6),.1,.12,.12);
    face('iron',ink,[E(0,cy-.04,.57),E(0,cy-.55,.57),E(0,cy-.55,1)]);
    strut('iron',ink,E(0,cy-.04,.57),E(0,cy-.55,1),.04);
  },
  // 東街 z=-.24。四片直橫木格窗板蓋住原色窗板，上緣高低錯落。
  lattice({box},{storey}){
    const at=(u,y,d)=>storey(u,y-STOREY,d);
    for(const [uc,w,y0,y1] of latticePanels){
      const H=y1-y0, mid=(y0+y1)/2, inner=w-.12;
      box('wood',0x33282b,...at(uc,mid,.775),.04,H,w);
      for(const k of [-1,1]){
        box('wood',oak,...at(uc+k*(w/2-.03),mid,.83),.05,H,.06);
        box('wood',oak,...at(uc,mid+k*(H/2-.03),.83),.05,.06,inner);
      }
      const cols=Math.round(inner/.125)-1, rows=Math.round((H-.12)/.2)-1;
      for(let i=1;i<=cols;i++)box('wood',oak,...at(uc-inner/2+i*inner/(cols+1),mid,.822),.03,H-.12,.028);
      for(let j=1;j<=rows;j++)box('wood',oak,...at(uc,y0+.06+j*(H-.12)/(rows+1),.835),.04,.028,inner);
    }
  },

  // 桂花攤。花盆後排三桶、街角一桶包紙花束，南角平放一束，都低於花環下緣。
  sheaves({box,drum,strut,face},p){
    const y0=counter.top;
    [[-.42,-1,0xfff1d6],[-.42,-.5,0xa98bc9],[-.42,0,0xf2b53a],[.42,-1.25,0xe9765a]].forEach(([a,v,col],i)=>{
      drum('iron',0x76858a,...p(a,y0+.15,v),.26,.3,'cap',Math.PI);
      drum('linen',0xd8c6a0,...p(a,y0+.5,v),.3,.5,'cone',Math.PI);
      drum('paint',0x8e2d47,...p(a,y0+.44,v),.14,.04);
      const [x,y,z]=p(a,y0+.74,v);
      for(let k=0;k<8;k++){
        const t=k*TAU/8+i, c=Math.cos, n=Math.sin, lift=.1+.05*(k%2);
        face('leaf',k%4===3?0x5d8747:col,[[x+.09*c(t-.5),y,z+.09*n(t-.5)],[x+.09*c(t+.5),y,z+.09*n(t+.5)],
          [x+.15*c(t),y+lift,z+.15*n(t)]]);
      }
    });
    box('linen',0xd8c6a0,...p(.36,y0+.045,1.27),.24,.07,.16);
    for(const k of [-1,0,1]){
      strut('leaf',0x4f7a45,p(.18,y0+.04,1.27+k*.04),p(.55,y0+.04,1.27+k*.06),.02);
      box('paint',k?0xfff1d6:0xf2b53a,...p(.565,y0+.05,1.27+k*.065),.07,.06,.06);
    }
  },
  // 東側低攤。街側兩角與後排各放分層提籃，提把順著攤長。
  baskets({drum,strut},p){
    const y0=counter.top;
    for(const [a,v,tiers] of [[.42,-1.25,2],[.42,1.25,3],[-.42,-.69,3],[-.42,.23,2]]){
      for(let t=0;t<tiers;t++){
        drum('paint',t%2?0xa87644:0xbd9159,...p(a,y0+.065+t*.13,v),.28,.13);
        drum('wood',0x6b4a2f,...p(a,y0+.125+t*.13,v),.3,.026);
      }
      const lid=y0+tiers*.13;
      drum('paint',0xcba468,...p(a,lid+.025,v),.27,.05,'cap');
      const arch=[[-.15,-.2],[-.135,.1],[0,.22],[.135,.1],[.15,-.2]];
      for(let i=0;i<4;i++)strut('wood',0x6b4a2f,p(a,lid+arch[i][1],v+arch[i][0]),p(a,lid+arch[i+1][1],v+arch[i+1][0]),.025);
    }
  },
  // 掛燈亭。沿用五個燈位，各加吊鉤與護框。檯面南半放兩疊未掛的摺疊燈罩，北半留空。
  lanterns({box,drum,strut},p){
    const y0=counter.top;
    for(const [v,y] of lanternSpots){
      // Four fine brass ribs follow the jewel from collar to equator and back.
      // Keeping the widest points on the axes removes the old diagonal box corners.
      const waist=i=>p([.219,0,-.219,0][i],y,v+[0,.189,0,-.189][i]);
      const collar=(i,dy)=>p([.095,0,-.095,0][i],y+dy,v+[0,.092,0,-.092][i]);
      for(let i=0;i<4;i++){
        for(const dy of [-.433,.433])strut('iron',bronze,waist(i),collar(i,dy),.006);
        strut('iron',bronze,collar(i,-.433),collar((i+1)%4,-.433),.009);
        strut('iron',bronze,collar(i,.433),p(0,y+.57,v),.008);
      }
      drum('iron',bronze,...p(0,y+.57,v),.06,.05);
      box('iron',bronze,...p(0,counter.beam,v),.1,.05,.1);
      const hook=[[-.045,counter.beam-.02],[-.045,3.04],[0,2.995],[.045,3.04]];
      for(let i=0;i<3;i++)strut('iron',ink,p(0,hook[i][1],v+hook[i][0]),p(0,hook[i+1][1],v+hook[i+1][0]),.022);
    }
    for(const [a,v,folds,wide] of [[.05,.62,5,.42],[-.22,1.08,3,.36]]){
      for(let k=0;k<folds;k++)drum('linen',k%2?0xc9884a:0xe6c88f,...p(a,y0+.018+k*.036,v),k%2?wide-.08:wide,.036);
      drum('iron',bronze,...p(a,y0+folds*.036+.012,v),.16,.024);
    }
  }
};
// 乾花束的 [沿街位置, 吊繩長, 束寬, 束高]。避開三扇窗的玻璃中段與桂花攤上方。
// outside.js 西側彩旗在 u=-1.39、高約 5.05 處由橫桿下方斜穿過去，旗尖隨風沿街擺 ±.2。
// u 在 -1.8 到 -.9 之間只放一束短的，下緣留在繩上方。
export const bouquetSpots=Object.freeze([[-3.22,.08,.5,.78],[-2.88,.3,.4,.6],[-1.62,.02,.38,.42],
  [-.68,.26,.5,.8],[.68,.1,.5,.74],[.94,.3,.32,.5]]);
// 木格窗板的 [中心 u, 寬, 下緣, 上緣]，高度為世界座標。
export const latticePanels=Object.freeze([[-3.106,.46,3.9,5.9],[-1.11,.8,3.9,6.25],[1.11,.8,3.9,5.62],[3.106,.46,3.9,6.05]]);
// 與 outside.js 掛燈亭迴圈相同的五個燈位 [沿攤偏移, 燈心高]。
export const lanternSpots=Object.freeze([-2,-1,0,1,2].map(j=>[j*.46,2.12+(j%2)*.32]));

// 命中五間鄰店之一時畫出該店的記號並回傳 true。花冠鋪、旅店與其他座標回傳 false。
export function marketFront(tools,side,z){
  const c=fronts.find(f=>f.side===side&&f.z===z);
  if(!c)return false;
  tools.part?.(c.id);
  build[c.id](tools,frontFrame(c),c);
  return true;
}
// 命中三座攤亭之一時畫出陳列並回傳 true。局部座標 a 朝街心、v 沿街，全部落在檯面範圍內。
export function stallDisplay(tools,side,z){
  const c=stalls.find(s=>s.side===side&&s.z===z);
  if(!c)return false;
  tools.part?.(c.id);
  build[c.id](tools,(a,y,v)=>[c.x-side*a,y,c.z+v]);
  return true;
}
