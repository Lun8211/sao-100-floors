// MIT · ai_assisted: true · human_reviewed: true
// 054 · 雲崖花徑的地形線索。殘柱的舊擦痕與碎石、岔路的鞋印與石面、西坡雙石的花屑、花冠門前的枯花冠。
// 只用 outside.js 傳入的 face 併進街景既有的材質批次。種子固定在本檔，
// 不取街景亂數，不加碰撞、光源、互動點，也不畫箭頭、文字或發光面。
// 接線：outside.js 在 flowerSlope(...) 之後呼叫 cliffSigns({face})。
// The garden shares +X east, -Z north, measured in metres.
import {curbs,petalHeight} from './petal-run.js';

const TAU=Math.PI*2, UP=[0,1,0];
// 地面預警、金圈與劍路都畫在 .107 以上。會被它們蓋到的地方，裝飾一律低於此值。
export const WARN=.096;
// 與 outside.js 的殘柱、charge.js 的截停點同值。half 是碰撞足跡的半寬。
export const column=Object.freeze({x:-1.2,z:-24.4,half:.55});
// 岔路口。主徑的寬石面在路心，西側窄石由路緣斜向坡腳，東側是原有的白尾崖木道。
export const fork=Object.freeze({road:2.095,main:Object.freeze([-35.1,-37.4,-40.3]),
  west:Object.freeze([[-2.7,-33.72],[-6.45,-35.1]]),steps:Object.freeze([0,.82,1.72,2.74,3.9])});
// 花冠門前的空地。walk 以內是玩家斜退與同伴穿越會用到的範圍，標記排在 line 上。
export const clearing=Object.freeze({z:-48,walk:4.2,line:4.42,south:-41.9});
// The two grass batches use different seeds. Reserve the same sight line
// from the broken column for both, including a margin for wind at the edge.
export function vergeRoot(x,z){
  if(Math.abs(x)>3.55&&Math.abs(x)<5.6&&z>-48&&z<-43.2)
    return [x+Math.sign(x)*2.1,z];
  if(x< -1.7&&x> -7.65){
    const [[ax,az],[bx,bz]]=fork.west;
    const lane=az+(bz-az)*Math.max(0,Math.min(1,(x-ax)/(bx-ax)));
    const gap=z-lane;
    if(gap>-.94&&gap<2.74)return [x,lane+2.74+(gap+.94)*.36];
  }
  return [x,z];
}
// 花團半徑，同 petal-run.js 的 radius。
const BALL=.63;

const dice=seed=>()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);

// 西坡實際畫出的面高。flowerSlope 把坡面切成格子，每格再沿西南到東北的對角分成兩片三角形，
// 所以坡肩那一行的面比 petalHeight 的值高（最多約 .12）。貼著坡面擺的東西要取這裡的高度。
// 格線與 petal-run.js 的 flowerSlope 同值，測試逐點比對它實際送出的面片。坡面以外同 petalHeight。
const SLOPE_X=[-3.05,-1.7,0,1.7,3.05].map(w=>w-7.3);
const SLOPE_Z=[-35.5,-37.4,-39.3,-41.2,-35.5-.86/.11,-46.1+.86/.33,-44.7,-46.1];
export function slopeFace(x,z){
  const j=SLOPE_X.findIndex((b,k)=>k&&x<=b), i=SLOPE_Z.findIndex((n,k)=>k&&z>=n);
  if(j<0||i<0||x<SLOPE_X[0]||z>SLOPE_Z[0])return petalHeight(x,z);
  const a=SLOPE_X[j-1], b=SLOPE_X[j], s=SLOPE_Z[i-1], n=SLOPE_Z[i], u=(x-a)/(b-a), t=(s-z)/(s-n);
  const sw=petalHeight(a,s), se=petalHeight(b,s), nw=petalHeight(a,n), ne=petalHeight(b,n);
  return u>=t?sw+u*(se-sw)+t*(ne-se):sw+t*(nw-sw)+u*(ne-nw);
}

// 依指定的朝外方向重排頂點。石材面片改用世界座標貼圖，碎片不會各貼一整張石紋。
function painter(face){
  return (type,color,pts,out=UP,shade=null)=>{
    const [a,b,c]=pts;
    const n=[(b[1]-a[1])*(c[2]-a[2])-(b[2]-a[2])*(c[1]-a[1]),
      (b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]),
      (b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])];
    if(n[0]*out[0]+n[1]*out[1]+n[2]*out[2]<0){pts=pts.slice().reverse();shade=shade&&shade.slice().reverse()}
    face(type,color,pts,type==='stone'?pts.map(([x,y,z])=>[(x+y)/2.8,(z-y)/2.8]):null,null,shade);
  };
}

// F1.1 殘柱。花庭甲由北往南撞。擦痕落在東西兩側的肋條外緣，北端寬、南端細並略垂。
// 碎石只散在南面，近大遠小。北面的金屬飾件與地面留空。
function columnMarks(put,rnd){
  const {x,z}=column;
  // [高度, 半高, 跨過的肋數]。肋條在由北起算 54、90、126、162 度。
  // 三道平行的斜刮痕，每過一根肋條低 .085。每一截包住肋條，下緣一道淺色崩口。
  for(const side of [-1,1])for(const [y0,half,reach] of [[1.14,.04,4],[.99,.045,4],[.84,.035,2]]){
    for(let k=0;k<reach;k++){
      const th=(54+36*k)*Math.PI/180, f=k/(reach-.35), h=half*(1-.6*f), y=y0-.085*k;
      const out=[side*Math.sin(th),0,-Math.cos(th)], t=[side*Math.cos(th),Math.sin(th)];
      const at=(u,v)=>{
        const r=u?.469:.4895;
        return [x+r*out[0]+t[0]*u,y+v-(u+.05)*.3,z+r*out[2]+t[1]*u];
      };
      for(const [a,b] of [[-.05,0],[0,.05]]){
        put('paint',0x7d6a58,[at(a,h),at(b,h),at(b,-h),at(a,-h)],out,[.85,.85,1,1]);
        put('paint',0xf1e7d0,[at(a,-h),at(b,-h),at(b,-h-.012),at(a,-h-.012)],out);
      }
    }
  }
  const tones=[0xe6d3ad,0xc4b08c,0xcfc4b3,0xf0dfba];
  for(let i=0;i<20;i++){
    const d=.08+1.28*((i+.5)/20)**1.25+.06*rnd();
    const cx=x+(rnd()-.5)*2*(.2+.36*d), cz=z+.6+d, s=.26-.125*d+.03*rnd(), h=Math.min(.088,s*.42);
    const turn=rnd()*TAU;
    const base=[0,1,2].map(k=>{
      const b=turn+k*TAU/3+(rnd()-.5)*.7, r=s*(.6+.4*rnd());
      return [cx+r*Math.cos(b),.004,cz+r*Math.sin(b)];
    });
    const top=[cx,h,cz+s*.2];
    for(let k=0;k<3;k++){
      const p=base[k], q=base[(k+1)%3];
      put('paint',tones[(i+k)%4],[p,q,top],[(p[0]+q[0])/2-cx,.5,(p[2]+q[2])/2-cz],[.78,.78,1.05]);
    }
  }
  // 三截斷肋，長邊順著受力方向倒向南面。
  for(const [dx,dz,turn,len] of [[-.32,1,.22,.5],[.3,1.26,-.38,.4],[.04,.76,.1,.34]]){
    const c=[x+dx,z+dz], u=[Math.sin(turn),Math.cos(turn)], w=[u[1]*.07,-u[0]*.07];
    const foot=(e,s)=>[c[0]+u[0]*len/2*e+w[0]*s,.004,c[1]+u[1]*len/2*e+w[1]*s];
    const ridge=e=>[c[0]+u[0]*(len/2-.03)*e,.078,c[1]+u[1]*(len/2-.03)*e];
    for(const s of [-1,1])put('paint',s<0?0xf0dfba:0xcdbb98,[foot(-1,s),foot(1,s),ridge(1),ridge(-1)],[w[0]*s,.03,w[1]*s]);
    for(const e of [-1,1])put('paint',0xb39f7c,[foot(e,-1),foot(e,1),ridge(e)],[u[0]*e,.02,u[1]*e]);
  }
}

// F1.2 殘柱後到岔路。鞋印先密後疏。主徑是橫過路心的寬石面，缺口朝北指向花冠門。
// 西側是五塊窄石，間距漸寬，碎角朝西指向坡腳。草地上的窄石色較淺，分辨仍靠寬窄與破損方向。
function forkMarks(put,rnd){
  const flat=(type,color,poly,y,shade)=>put(type,color,poly.map(([x,z])=>[x,y,z]),UP,shade);
  function print(cx,cz,dx,dz,foot,y){
    // 腳尖略朝外。前掌寬、腳尖收窄，鞋跟另一片。
    const turn=foot*.22, ux=dx*Math.cos(turn)+dz*Math.sin(turn), uz=dz*Math.cos(turn)-dx*Math.sin(turn);
    const at=(f,s)=>[cx+ux*f-uz*s-dz*foot*.085,cz+uz*f+ux*s+dx*foot*.085];
    flat('paint',0x75634f,[at(-.03,-.036),at(-.03,.036),at(.1,.055),at(.1,-.055)],y);
    flat('paint',0x75634f,[at(.1,-.055),at(.1,.055),at(.19,.022),at(.18,-.035)],y);
    flat('paint',0x66553f,[at(-.135,-.036),at(-.135,.036),at(-.06,.038),at(-.06,-.038)],y);
  }
  function trail(points,always,thin){
    let total=0, n=0;
    const legs=points.slice(1).map((p,i)=>{
      const [a,b]=[points[i],p], len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      total+=len;
      return {a,len,u:[(b[0]-a[0])/len,(b[1]-a[1])/len]};
    });
    let leg=0, start=0;
    for(let s=0;s<total;s+=.58,n++){
      while(leg<legs.length-1&&s-start>legs[leg].len){start+=legs[leg].len;leg++}
      const {a,u}=legs[leg], keep=rnd();
      if(n>=always&&keep>1-thin*s/total)continue;
      print(a[0]+u[0]*(s-start),a[1]+u[1]*(s-start),u[0],u[1],n%2?1:-1,.022);
    }
  }
  trail([[-.45,-25.45],[-.1,-27],[.95,-29.2],[1,-31.5],[.35,-33.6],[0,-35.2],[0,-37.6]],8,.97);
  trail([[.8,-32.4],[-.6,-33.45],[-1.95,-33.7]],1,.5);

  const slab=0x685c52, worn=0x807462, pale=0xe4d7bd, chalk=0xfff6df;
  fork.main.forEach((zc,k)=>{
    const wide=3-.45*k, deep=.95-.1*k, south=zc+deep/2, n=5;
    const edge=Array.from({length:n+1},(_,j)=>zc-deep/2+(j%2?.2:0)+.12*rnd());
    for(let j=0;j<n;j++){
      const a=-wide/2+wide*j/n, b=a+wide/n;
      flat('stone',j%2?worn:slab,[[a,south],[b,south],[b,edge[j+1]],[a,edge[j]]],.012);
    }
    // 兩片碎角向北脫開，越遠越小。
    for(const [j,gap,size] of [[1,.2,.26],[3,.42,.17]]){
      const cx=-wide/2+wide*j/n+.1*rnd(), cz=zc-deep/2-gap;
      flat('stone',worn,[[cx-size*.6,cz+size*.3],[cx+size*.55,cz+size*.2],[cx+.05,cz-size*.7]],.012);
    }
  });
  const [[ax,az],[bx,bz]]=fork.west, span=Math.hypot(bx-ax,bz-az), u=[(bx-ax)/span,(bz-az)/span], w=[-u[1],u[0]];
  fork.steps.forEach((s,i)=>{
    const long=.66-.03*i, wide=.48-.02*i, c=[ax+u[0]*s,az+u[1]*s], n=3;
    const at=(f,g)=>[c[0]+u[0]*f+w[0]*g,c[1]+u[1]*f+w[1]*g];
    const front=Array.from({length:n+1},(_,j)=>long/2-(j%2?.16:0)-.08*rnd());
    for(let j=0;j<n;j++){
      const a=-wide/2+wide*j/n, b=a+wide/n;
      flat('stone',j%2?chalk:pale,[at(-long/2,a),at(-long/2,b),at(front[j+1],b),at(front[j],a)],.004);
    }
    const tip=long/2+.2+.05*i;
    flat('stone',chalk,[at(tip-.1,-.09),at(tip-.08,.1),at(tip+.1,.01)],.004);
    if(i<3)print(...at(-.08,0),u[0],u[1],i%2?1:-1,.014);
    // 第三、四塊的北側各立一片風蝕殘石，朝西斜倒。在草叢上露出輪廓，不設碰撞。
    if(i===2||i===3){
      const tall=.3-.05*(i-2), base=(f,g)=>[...at(f,g-.48),-.02].map((v,k,a)=>k===1?a[2]:k===2?a[1]:v);
      const b=[base(-.17,-.04),base(.17,-.04),base(.17,.04),base(-.17,.04)];
      const top=[-.1,.2].map(f=>{const [x,z]=at(f+.1,-.48);return [x,tall-(f>0?.09:0),z]});
      put('stone',pale,[b[0],b[1],top[1],top[0]],[-w[0],.4,-w[1]]);
      put('stone',chalk,[b[3],b[2],top[1],top[0]],[w[0],.4,w[1]]);
      put('stone',slab,[b[0],b[3],top[0]],[-u[0],.2,-u[1]]);
      put('stone',slab,[b[1],b[2],top[1]],[u[0],.2,u[1]]);
    }
  });
}

// F1.3 西坡雙石靠坡頂的一面。花團在這裡撞散，留下一片壓痕與碎花屑。
// 橫向只到石面兩側各 .1，並收在坡面平直的範圍內，高度全部取 petalHeight。
function slopeMarks(put,rnd){
  const mid=(curbs[0].x+curbs[1].x)/2;
  for(const c of curbs){
    const face=c.z-c.d/2, lo=Math.max(c.x-c.w/2-.1,mid-1.7), hi=Math.min(c.x+c.w/2+.1,mid+1.7);
    const on=(x,z,y)=>[x,petalHeight(x,z)+y,z];
    // 半月形壓痕貼著石腳，弧頂落在花團停下的圓心附近。
    const n=5, arc=j=>{const v=2*j/n-1;return face-.05-(BALL-.13)*(1-v*v)};
    for(let j=0;j<n;j++){
      const a=lo+(hi-lo)*j/n, b=lo+(hi-lo)*(j+1)/n;
      if(j===0)put('paint',0x535a2c,[on(a,face-.05,.012),on(b,face-.05,.012),on(b,arc(1),.012)]);
      else if(j===n-1)put('paint',0x535a2c,[on(a,face-.05,.012),on(b,face-.05,.012),on(a,arc(j),.012)]);
      else put('paint',j%2?0x626635:0x535a2c,[on(a,face-.05,.012),on(b,face-.05,.012),on(b,arc(j+1),.012),on(a,arc(j),.012)]);
    }
    const hues=[0xffacc0,0xffe297,0xe9879f,0xfff3d6];
    for(let i=0;i<16;i++){
      const x=lo+.085+(hi-lo-.17)*rnd(), z=face-.135-1.06*rnd()**1.7, s=.045+.035*rnd(), turn=rnd()*TAU;
      const at=(k,lift)=>on(x+s*Math.cos(turn+k*TAU/4)*(k%2?.55:1),z+s*Math.sin(turn+k*TAU/4)*(k%2?.55:1),lift);
      put('paint',hues[i%4],[at(0,.022),at(1,.03),at(2,.046),at(3,.03)]);
    }
  }
}

// F1.4 花冠門前。兩側各一列乾枯花冠與低矮斷枝，由門柱往南排成直線，中間整片留給劍路。
function archMarks(put,rnd){
  // 西側這一列落在坡肩上，高度取實際畫出的坡面，不取 petalHeight。
  const ground=(x,z)=>slopeFace(x,z)-.02;
  function stick(color,a,b,r){
    const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]], len=Math.hypot(...d), e=d.map(v=>v/len);
    const p=Math.abs(e[1])>.9?[1,0,0]:[0,1,0];
    const u=[e[1]*p[2]-e[2]*p[1],e[2]*p[0]-e[0]*p[2],e[0]*p[1]-e[1]*p[0]], ul=Math.hypot(...u), U=u.map(v=>v/ul);
    const V=[e[1]*U[2]-e[2]*U[1],e[2]*U[0]-e[0]*U[2],e[0]*U[1]-e[1]*U[0]];
    const off=k=>{const t=k*TAU/3+.5;return U.map((v,i)=>v*Math.cos(t)+V[i]*Math.sin(t))};
    for(let k=0;k<3;k++){
      const o=off(k), q=off(k+1), out=o.map((v,i)=>v+q[i]);
      put('paint',k?color:0xb2855c,[a.map((v,i)=>v+o[i]*r),a.map((v,i)=>v+q[i]*r),
        b.map((v,i)=>v+q[i]*r*.55),b.map((v,i)=>v+o[i]*r*.55)],out);
    }
  }
  // tilt 是花冠平面與地面的夾角，北緣抬高。每個頂點各取腳下的地面高，
  // 平放的一圈跨在坡腳時順著坡面躺，不會一半埋進坡裡。平地上與整圈取圓心高度相同。
  function wreath(cx,cz,R,tilt,turn){
    const m=[0,Math.sin(tilt),-Math.cos(tilt)], n=[0,Math.cos(tilt),Math.sin(tilt)];
    const ring=Array.from({length:12},(_,i)=>[R-.021-.023*rnd(),R+.018+.02*rnd(),turn+i*TAU/12]);
    const at=(r,a,lift=0)=>{
      const relief=lift*(tilt<.2?.81:1);
      const x=cx+r*Math.cos(a), z=cz+m[2]*r*Math.sin(a)+n[2]*relief, cy=ground(x,z)+(R+.07)*Math.sin(tilt)+.035;
      return [x,cy+m[1]*r*Math.sin(a)+n[1]*relief,z];
    };
    ring.forEach(([r0,r1,a],i)=>{
      const [s0,s1,b]=ring[(i+1)%12], next=i===11?b+TAU:b;
      put('leaf',i%3?0x805236:0x97623c,[at(r0,a),at(r1,a),at(s1,next),at(s0,next)],n,[.72,1.24,1.15,.76]);
      // Narrow, folded leaves follow the vine rather than radiating like teeth.
      if(i%3!==1){
        const d=i%2?.138:.095;
        put('leaf',i%2?0xb58858:0x96804e,[at(R,a,.012),at(R+.025,a+.34,.025),
          at(R+d,a+.46,.035),at(R+.094,a+.17,.048)],n,[.74,.83,1.19,1.42]);
      }
    });
    // Bind a finer strand over the darker root, in and out of the ring.
    const twine=(k,d)=>at(R+.036*Math.sin(k*TAU/4)+d,turn+k*TAU/12,.008+.009*(1+Math.cos(k*TAU/4)));
    for(let i=0;i<12;i++)put('leaf',0xc59569,[twine(i,-.012),twine(i,.012),
      twine(i+1,.012),twine(i+1,-.012)],n,[.75,1.25,1.25,.75]);
    // Four dried flowers gather in an uneven spray. Keep the exposed vine
    // between them, with the larger curled petals beside the smaller buds.
    for(const [a,size,color] of [[.35,.088,0xd6ab79],[1.31,.111,0xc36a65],[2.03,.103,0xdcc196],[3.64,.092,0xac5851]]){
      const angle=a+turn*.23,rad=R-.01+rnd()*.025;
      const blossom=(f,r,lift)=>{
        const u=rad*Math.cos(angle)+size*r*Math.cos(f),v=rad*Math.sin(angle)+size*r*Math.sin(f);
        return at(Math.hypot(u,v),Math.atan2(v,u),lift);
      };
      for(let i=0;i<5;i++){
        const f=turn+i*TAU/5,h=.056+.025*rnd();
        put('leaf',color,[blossom(f,0,.032),blossom(f-.58,.78,h),blossom(f-.23,1.06,h+.012),
          blossom(f+.43,.87,h-.008)],n,[.49,1.06,1.39,1.21]);
      }
      put('leaf',0x995a3b,[0,1,2,3].map(i=>blossom(i*TAU/4,.33,.061)),n,[.78,1.54,1.32,.89]);
    }
  }
  for(const side of [-1,1]){
    const x=side*clearing.line;
    wreath(x+side*.24,-47.4,.27,1.12,.2+side);
    wreath(x+side*.27,-45.95,.25,.16,1.1*side);
    for(const [z,len,lean,start] of [[-46.97,.72,.37,-.07],[-45.63,.65,-.4,.49],[-44.79,.77,.53,-.08]]){
      const pt=(f,w,h)=>{
        const u=x+side*(start+lean*f+w),v=z+f*len;
        return [u,ground(u,v)+h,v];
      };
      const fork=pt(.42,.08,.14),spur=pt(.53,.26,.194),tip=pt(.85,.18,.245);
      stick(0x79513a,pt(0,0,.012),fork,.051);
      stick(0x996346,fork,pt(1,-.03,.035),.039);
      stick(0x885c3f,fork,spur,.026);
      stick(0x956949,spur,tip,.016);
      stick(0xb7845b,spur,pt(.61,.32,.14),.015);
      // Paired papery husks on different branch tips.
      for(const [bud,f,w] of [[tip,.85,.18],[spur,.53,.26]]){
        const end=pt(f-.21,w+.092,.284),a=pt(f-.14,w+.018,.25),b=pt(f-.043,w+.062,.26);
        put('paint',0xc59269,[bud,a,end],UP,[.74,.9,1.4]);
        put('paint',0xb67f5a,[bud,end,b],UP,[.74,1.4,1.1]);
      }
    }
  }
}

// F1.6 四組面片各用自己的固定種子，重建時座標逐值相同。part 是測試用的分組鉤子。
export function cliffSigns({face,part}){
  const put=painter(face);
  for(const [name,seed,build] of [['column',5401,columnMarks],['fork',5402,forkMarks],
    ['slope',5403,slopeMarks],['arch',5404,archMarks]]){
    part?.(name);
    build(put,dice(seed));
  }
}
