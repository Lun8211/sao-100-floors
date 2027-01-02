// MIT · ai_assisted: true · human_reviewed: false
// 南門琥珀廊。每個窗跨從柱腳、拱石、琥珀玻璃到木挑樓分件，沿用街景的材質批次。
// 前側貼著塔身，西側再向花冠鋪轉一跨。玩家可走區的南界在 z=14。
export function southWings({box,strut,face,groundShadow}) {
  const slate=0x235663, stone=0xbdafa1, chalk=0xe6cead, grey=0x786b6a;
  const oak=0x73412f, dark=0x412c30, lead=0x26343e, gilt=0xdca258;
  const teal=0x146266, ivory=0xf0dab1, sides=[-1,1];
  // 塔身的金屬箍最前緣在 z=18.4475，窗牆往街道退開，避開拱窗兩角。
  const porch=18.39, start=5.46, pitch=2.72, span=pitch*3;
  // u 由塔向外，d 從凹進的玻璃朝街道增加。轉角窗使用同一套局部座標。
  function arcade(at,returning,count) {
    const slab=(mat,c,u,y,d,w,h,t)=>box(mat,c,...at(u,y,d),returning?t:w,h,returning?w:t);
    const rod=(mat,c,a,b,w)=>strut(mat,c,at(...a),at(...b),w);
    const length=count*pitch;
    const band=(mat,c,y,d,h,t)=>slab(mat,c,length/2,y,d,length,h,t);
    band('stone',grey,.37,.073,.74,.198);
    band('stone',chalk,.66,.17,.14,.34);
    band('stone',stone,3.62,.11,.24,.34);
    band('wood',dark,3.82,.19,.2,.44);
    band('iron',gilt,3.96,.28,.047,.39);
    band('wall',ivory,5.05,.098,2.18,.31);
    band('wood',dark,5.94,.24,.19,.29);

    // 層層出挑的柱腳和柱頭把窄窗與下一跨接起來。
    for(let j=0;j<=count;j++){
      const u=j*pitch;
      slab('stone',stone,u,1.76,.203,.51,3.52,.536);
      for(const [y,w,h,c] of [[.23,.72,.46,grey],[.524,.65,.13,chalk],
        [2.054,.628,.138,stone],[2.196,.753,.148,chalk],[3.484,.718,.156,chalk]])
        slab('stone',c,u,y,.262,w,h,w*.84);
      slab('stone',chalk,u,1.303,.455,.226,1.41,.127);
      slab('wood',oak,u,4.96,.302,.23,2.07,.24);
      rod('wood',dark,[u,5.29,.365],[u,6.08,.845],.15);
      slab('iron',gilt,u,5.36,.335,.264,.09,.26);
    }
    for(let j=0;j<count;j++){
      const u=pitch*(j+.5);
      // 西端回廊與第一對窗面向廣場，其他側窗被相鄰樓房擋住。
      if(j===0) amberWindow(u);
      else {
        slab('stone',stone,u,2.06,.047,2.28,2.86,.14);
        for(const s of sides) slab('iron',lead,u+s*.38,2.15,.128,.19,1.1,.055);
      }
      // 二層木構窗台有小型雨檐。玻璃藏在格條和木閂的後面。
      slab('wood',oak,u,4.97,.307,1.42,1.58,.176);
      for(const s of sides){
        rod('wood',dark,[u+s*1.25,4.04,.292],[u+s*.71,4.76,.292],.121);
        rod('wood',dark,[u+s*1.25,5.91,.292],[u+s*.71,5.36,.292],.121);
        slab('paint',teal,u+s*.84,4.965,.38,.268,1.39,.111);
        for(const y of [4.48,5.42])slab('iron',gilt,u+s*.84,y,.446,.261,.044,.025);
        for(const t of sides)slab('glow',t>0?0x477987:0xfcb873,
          u+s*.297,4.935+t*.334,.399,.516,.59,.025);
      }
      slab('wood',dark,u,5.771,.48,1.98,.135,.57);
      slab('stone',chalk,u,4.147,.365,1.96,.174,.6);
      slab('iron',gilt,u,4.244,.618,1.87,.047,.086);
      // 簷下以斜撐支起深色木枋，露出細銅包邊。
      slab('wood',dark,u,6.079,.488,pitch-.014,.17,.95);
      slab('iron',gilt,u,6.094,.976,pitch-.02,.055,.036);
    }
    function amberWindow(u) {
      const y=2.211, r=.837;
      const arc=(a,r,d)=>at(u+r*Math.cos(a),y+r*Math.sin(a),d);
      const pane=(c,...p)=>face('glow',c,p);
      // 深窗內的中心琥珀和兩側藍玻璃，以窄鉛條分隔。
      slab('iron',lead,u,1.443,.024,1.83,1.563,.088);
      for(let k=-2;k<=2;k++){
        for(let b=0;b<3;b++){
          const col=Math.abs(k)===2?[0x267885,0x6dafac,0x277381]:
            [0xda7039,0xffbd60,0xffdc89];
          slab('glow',col[b],u+.332*k,.966+b*.49,.075,.303,.454,.015);
        }
      }
      for(const s of sides){
        slab('stone',grey,u+s*.962,1.44,.172,.261,1.54,.33);
        slab('stone',chalk,u+s*.975,1.44,.36,.18,1.54,.11);
        slab('iron',gilt,u+s*.857,1.44,.306,.035,1.54,.069);
        slab('iron',lead,u+s*.5,1.445,.097,.064,1.533,.056);
      }
      slab('iron',dark,u,y,.125,1.72,.104,.132);
      slab('stone',chalk,u,.713,.193,1.981,.114,.391);
      // 花窗外圈為十一塊楔石，內側有實際深度和磨邊，頂部鎖石略突出。
      const n=11, step=Math.PI/n;
      for(let k=0;k<n;k++){
        const a=k*step,b=a+step,m=a+step*.5;
        const top=k===5,R=top?1.225:1.088,f=top?.464:.384;
        const c=[0xd9b68c,0xe0c59e,0xf1dbbb][k%3];
        const ring=(mat,color,ri,d,ro,D,a0=a,b0=b)=>{
          const pts=[arc(a0,ri,d),arc(b0,ri,d),arc(b0,ro,D),arc(a0,ro,D)];
          face(mat,color,pts,[[0,0],[.11,0],[.11,.118],[0,.118]]);
        };
        ring('stone',grey,r,.042,r,f-.071);
        ring('stone',chalk,r,f-.071,r+.04,f);
        ring('stone',c,r+.04,f,R,f,a+.006,b-.006);
        ring('stone',stone,R,f,R,.015);
        ring('iron',gilt,r-.041,.186,r,.203);
        ring('glow',k%2?0x24878f:0x6abdac,.609,.062,r-.038,.062);
        pane(k%2?0xf49347:0xffdb7a,at(u,y,.063),arc(a,.587,.063),arc(b,.587,.063));
        // 射線狀鉛條和鎖石上的菱形鉚釘。
        if(k>0)strut('iron',lead,arc(a,.04,.109),arc(a,r,.109),.031);
        if(top)face('iron',gilt,[arc(m,.921,f+.012),arc(m-.089,1.026,f+.012),
          arc(m,1.155,f+.012),arc(m+.089,1.026,f+.012)]);
      }
      // 護欄位於玻璃之前，與窗台和扶壁相接。
      for(const height of [.91,1.275])slab('iron',lead,u,height,.394,1.89,.059,.077);
      slab('iron',gilt,u,1.327,.394,1.919,.043,.086);
      for(let i=-3;i<=3;i++)slab('iron',lead,u+i*.251,1.104,.394,.039,.431,.049);
    }
  }

  for(const side of sides){
    const x=side*(start+span*.5);
    const ridge=porch+2.7;
    box('stone',stone,x,3.34,ridge,span,6.68,5.4);
    arcade((u,y,d)=>[side*(start+u),y,porch-d],false,3);
    groundShadow(x,18.25,span+.55,3.8);
    // 兩道坡屋瓦從簷口收向屋脊。橫端山牆靠塔樓，其餘三角牆面封口。
    for(const s of sides){
      const eave=ridge+3.762*s;
      box('roof',slate,x+side*.08,7.096,ridge+1.901*s,span+.48,.176,4.273,.469*s);
      box('wood',dark,x+side*.08,6.109,eave,span+.465,.206,.178);
      box('iron',gilt,x+side*.08,6.14,eave+.096*s,span+.497,.045,.023);
      box('wood',dark,side*(start-.151),7.09,ridge+1.901*s,.099,.219,4.281,.469*s);
      const a=x+s*span/2;
      face('stone',stone,[[a,6.68,ridge-2.7],[a,6.68,ridge+2.7],[a,8.06,ridge]],[[0,0],[1.9,0],[.95,.485]]);
    }
    box('iron',lead,x,8.069,ridge,span+.72,.201,.246);
    box('iron',gilt,x,8.177,ridge,span+.76,.04,.164);
  }
  // 西側前屋在 z=14.85 收尾，東側已達南門。用轉角廊補上西邊的空段。
  box('stone',stone,-10.82,3.175,16.67,5.8,6.35,3.71);
  for(const z of [14.815,18.525]){
    face('stone',stone,[[-7.92,6.35,z],[-13.72,6.35,z],[-13.72,7.72,z]],[[0,0],[2,0],[2,.472]]);
  }
  box('wood',dark,-13.69,6.989,16.67,.06,1.338,3.71);
  arcade((u,y,d)=>[-7.92+d,y,15.151+u],true,1);
  box('roof',slate,-10.505,6.96,16.66,7.67,.183,4.105,0,0,-.233);
  groundShadow(-7.7,16.58,2.78,3.82);
}
