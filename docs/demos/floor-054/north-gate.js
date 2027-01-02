// MIT · ai_assisted: true · human_reviewed: true
// 月桂城北門的分件細部。塔身、四道拱圈、花環、門燈與徽記仍由 outside.js 建立，
// 這裡只補石工、托座與固定件，沿用街景的 stone、iron、roof、paint 批次。
// 不取亂數，不加光源、發光面或碰撞。拱心在 (0, spring, gate)，+Z 朝城內。
// 十邊塔身的稜線對著 +Z，角度自 +Z 起算、朝外側為正。part 只供離線拆件驗收。
export const northGate=Object.freeze({radius:4.44,spring:2.85,ribs:21,depth:2.27,
  tower:7.08,shaft:2.2,wall:1.105,wreath:Object.freeze([6.97,7,2.36,1.08]),lamp:Object.freeze([4.84,3.02,1.52])});

export function northGateDetails({box,drum,strut,face,gate=-19.8,part=()=>{}}){
  const {sin,cos,tan,asin,abs,PI}=Math, sides=[-1,1];
  const {radius,spring,ribs,depth,tower,shaft,wall}=northGate;
  const stone=0xb6aca0, pale=0xe9d6b0, chalk=0xd0c2ab, dusk=0x8d8b8e, mortar=0x6f6760;
  const dark=0x473536, iron=0x3b5058, bronze=0xc59152, slate=0x307782, hemp=0xcdb98c, tarred=0x7d5a36;
  const facet=PI/5, flat=shaft*cos(facet/2), step=PI/ribs;
  // 圓塔其實是十邊柱。石件依所在方向的實際塔面半徑貼上，不靠外接圓。
  const skin=a=>flat/cos(((a%facet)+facet)%facet-facet/2);
  const bear=dx=>{let a=asin(dx/shaft);for(let k=0;k<4;k++)a=asin(dx/skin(a));return a};
  const on=(s,a,y,r)=>[s*(tower+r*sin(a)),y,gate+r*cos(a)];
  // r 是石件中心離塔心的距離，u 沿塔面橫移。西塔為東塔的鏡像。
  function set(type,c,s,a,r,u,y,w,h,d){
    box(type,c,s*(tower+r*sin(a)+u*cos(a)),y,gate+r*cos(a)-u*sin(a),w,h,d,0,s*a,0);
  }
  // 露出塔面 out 公尺，背面埋進石身。
  const clad=(type,c,s,a,y,w,h,out,sink=.12)=>set(type,c,s,a,skin(a)+(out-sink)/2,0,y,w,h,out+sink);
  const quad=(type,c,p)=>face(type,c,p,p.map(([x,y,z])=>[(x+z)/2.8,y/2.8]));

  function towerDetails(s){
    // 塔基立石高低相間。第 2、7 面埋在城牆裡，不放。
    for(let k=0;k<10;k++){
      if(k===2||k===7)continue;
      const a=(k+.5)*facet, back=cos(a)<0, tall=k%2?1.2:1.36;
      clad('stone',back?dusk:chalk,s,a,tall/2-.05,1.35,tall+.1,.2);
      clad('stone',back?stone:pale,s,a,tall+.055,1.36,.12,.24);
    }
    // 靠街三道原有射窗補淡色石框。中央一道下緣讓給花環，不設窗台。
    for(const i of [-1,0,1]){
      const a=i*.785, r=shaft+.04;
      for(const u of [-.245,.245]){
        if(i)set('stone',chalk,s,a,r,u,8.43,.16,.74,.36);
        set('stone',pale,s,a,r,u,i?9.19:8.99,.16,i?.78:1.18,.36);
      }
      set('stone',pale,s,a,r+.03,0,9.66,.8,.2,.42);
      if(i)set('stone',pale,s,a,r-.02,0,7.99,.86,.16,.4);
    }
    // 背光面另開兩道較高的窄窗，暗面內縮在灰石框後。
    for(const k of [4,5]){
      const a=(k+.5)*facet;
      clad('iron',dark,s,a,8.65,.26,1.4,.05);
      for(const u of [-.2,.2]){
        set('stone',dusk,s,a,flat+.04,u,8.3,.16,.7,.32);
        set('stone',stone,s,a,flat+.04,u,9,.16,.7,.32);
      }
      clad('stone',dusk,s,a,9.47,.78,.26,.26);
      clad('stone',stone,s,a,7.89,.7,.14,.24);
    }
    // 檐下：暗帶上排承托石，石間留狹縫，托住一圈挑簷石，再上是錐頂外翻的瓦簷。
    drum('iron',dark,s*tower,10.11,gate,2*shaft+.09,.44);
    for(let k=0;k<20;k++){
      const a=(k+.5)*facet/2;
      set('stone',stone,s,a,skin(a)+.05,0,10,.24,.2,.34);
      set('stone',pale,s,a,skin(a)+.13,0,10.21,.26,.22,.5);
    }
    drum('stone',pale,s*tower,10.39,gate,5.24,.16);
    drum('roof',slate,s*tower,11.33,gate,5.44,1,'cap');
  }
  part('westTower');
  towerDetails(-1);
  part('eastTower');
  towerDetails(1);

  // 拱腹。接縫落在原 21 塊拱石的交界，只佔拱石稜線內側那一公分，不進通道。
  part('soffit');
  const lip=radius+.0012, back=gate-depth/2;
  for(let i=1;i<ribs;i++){
    const a=i*step, key=i===10||i===11;
    const h=key?1:.07, m=lip+h/2;
    box('stone',key?pale:mortar,cos(a)*m,spring+sin(a)*m,gate,key?.1:.045,h,depth+(key?.05:.03),0,0,a+PI/2);
  }
  box('stone',pale,0,spring+radius+.925,gate,.9,.1,depth+.05);
  // 城外側的拱心石向外凸出，兩側收成斜切面。
  {
    const front=back-.2, y0=spring+lip, y1=spring+radius+1.02;
    quad('stone',pale,[[-.26,y0,front],[.26,y0,front],[.37,y1,front],[-.37,y1,front]]);
    for(const s of sides)quad('stone',chalk,[[s*.26,y0,front],[s*.37,y1,front],[s*.5,y1,back],[s*.36,y0,back]]);
    quad('stone',pale,[[-.37,y1,front],[.37,y1,front],[.5,y1,back],[-.5,y1,back]]);
    quad('stone',mortar,[[-.26,y0,front],[.26,y0,front],[.36,y0,back],[-.36,y0,back]]);
  }
  // 東端整塊承座。西側旗腳隨風掃向牆，改用靠通道的窄托臂，外端才放寬。
  // 兩個拱墊頂面都咬入起拱石 1 cm。西側拱腳石沿旗背逐級挑出，接回拱緣。
  box('stone',pale,4.93,2.6,back-.15,.96,.18,.4);
  box('stone',pale,4.95,3.3,back-.14,.9,.5,.3);
  box('stone',pale,-4.456,2.6,gate-1.25,.026,.18,.36);
  box('stone',pale,-4.49,2.6,gate-1.455,.042,.18,.13);
  box('stone',chalk,-4.75,3.16,gate-1.065,.54,.22,.082);
  box('stone',pale,-4.85,3.41,gate-1.11,.72,.3,.118);
  box('stone',chalk,-4.89,3.625,gate-1.15,.78,.15,.176);

  part('cityFace');
  // 拱石正面的接縫避開中央徽記。
  for(let i=1;i<ribs;i++){
    const a=i*step, m=5.045;
    if(abs(cos(a))*m<1.7)continue;
    box('stone',mortar,cos(a)*m,spring+sin(a)*m,gate+depth/2,.04,.57,.03,0,0,a+PI/2);
  }
  for(const s of sides){
    // 花環：下有石托座和兩支銅鉤，上有兩條麻繩。
    const [wx,wy,dz,wr]=northGate.wreath, wz=gate+dz, a0=bear(wx-tower);
    set('stone',pale,s,a0,2.15,0,wy-wr-.12,.4,.12,.3);
    set('stone',chalk,s,a0,2.11,0,wy-wr-.26,.24,.16,.22);
    for(const u of [-.3,.3]){
      const x=s*(wx+u), y=wy-wr-.09;
      strut('iron',bronze,[x,y,wz-.1],[x,y,wz+.09],.04);
      strut('iron',bronze,[x,y,wz+.09],[x,y+.19,wz+.09],.04);
    }
    // 頂端一條掛在中央射窗兩框之間的銅橫栓，內側肩頭一條繫到塔面的繫繩栓。
    // 外側肩頭貼著宮廊立面，不設固定件。繩結落在原有花朵之間（花環不鏡像，所以用世界角度）。
    const a=bear(wx-tower-.95), [u,v]=s>0?[-.471,.882]:[.635,.773];
    set('iron',bronze,s,0,shaft+.16,0,8.75,.62,.06,.08);
    set('iron',iron,s,a,skin(a),0,8.8,.16,.3,.06);
    set('iron',bronze,s,a,skin(a)+.06,0,8.8,.26,.06,.12);
    for(const [knot,end] of [[[s*wx,wy+wr,wz],[s*(tower-.04),8.75,gate+shaft+.16]],
      [[s*wx+wr*u,wy+wr*v,wz],on(s,a,8.8,skin(a)+.07)]]){
      strut('paint',tarred,knot,end,.06);
      box('paint',tarred,knot[0],knot[1],wz+.03,.13,.13,.09,0,0,.785);
      for(const k of sides)strut('paint',tarred,[knot[0],knot[1],wz+.05],[knot[0]+k*.06,knot[1]-.26,wz+.06],.03);
    }
    // 門燈：外側兩枚鉸鏈和插銷，內側搭扣，燈門上下各一道銅框，燈頂由牆上的鐵臂吊住。
    const [lx,ly,ld]=northGate.lamp, lz=gate+ld, hinge=s*(lx+.137);
    for(const y of [-.11,.11])box('iron',bronze,hinge,ly+y,lz+.075,.05,.07,.05);
    strut('iron',bronze,[hinge,ly-.17,lz+.075],[hinge,ly+.17,lz+.075],.018);
    for(const y of [-.165,.165])box('iron',bronze,s*lx,ly+y,lz+.148,.27,.024,.024);
    box('iron',iron,s*(lx-.137),ly,lz+.08,.045,.06,.05);
    // 鐵臂從旗桿（y 3.97）上方跨出，吊桿垂在亞麻旗前面。
    box('iron',bronze,s*lx,4.2,gate+depth/2+.02,.16,.4,.04);
    strut('iron',iron,[s*lx,4.3,gate+depth/2+.03],[s*lx,4.3,lz],.04);
    strut('iron',iron,[s*lx,4.06,gate+depth/2+.03],[s*lx,4.3,lz-.12],.03);
    strut('iron',iron,[s*lx,4.3,lz],[s*lx,3.42,lz],.03);
  }

  // 城外面只貼著原牆厚：承座石墩、收繩槽、拱緣和檐下齒飾，不伸進野外路面。
  // 玩家圓心離碰撞箱 0.34 m，腳邊的石件凸出原牆面都小於這個數，不必另加碰撞。
  part('fieldFace');
  const out=gate-wall;
  for(const s of sides){
    // 東側直抵拱墊，西側在矮墩蓋石上立窄托臂，留下旗腳的擺動空間。
    const top=s>0?2.53:1.4, h=top-.47, mid=.47+h/2;
    box('stone',dusk,s*4.92,.21,out-.135,.9,.52,.27);
    for(const u of [-.295,.295])box('stone',u<0?stone:dusk,s*(4.92+u),mid,out-.135,.31,h,.27);
    box('iron',dark,s*4.92,mid,out-.02,.3,h,.06);
    if(s<0){
      box('stone',chalk,s*4.93,top+.05,out-.145,.96,.1,.31);
      box('stone',stone,-4.462,2,gate-1.24,.032,1.04,.32);
      box('stone',chalk,-4.495,2,gate-1.366,.034,1.04,.068);
    }
    strut('paint',hemp,[s*4.92,.6,out-.1],[s*4.92,top-.03,out-.1],.04);
    for(const y of [.82,1.2])box('iron',bronze,s*4.92,y,out-.1,.22,.045,.07);
    drum('paint',hemp,s*4.92,.69,out-.17,.21,.07,'round',PI/2);
    // 外側城牆的斜面牆腳、腰線與檐下齒飾。
    box('stone',dusk,s*11.55,.5,out-.06,5.1,1.15,.26,.2);
    box('stone',stone,s*11.55,2.87,out-.05,5.1,.2,.14);
    for(let j=0;j<8;j++)box('stone',pale,s*(9.35+j*.62),6.14,out-.02,.3,.28,.16);
  }
  for(let i=1;i<ribs-1;i++){
    if(i===10)continue;
    const a=(i+.5)*step, m=5.17;
    box('stone',i%2?pale:chalk,cos(a)*m,spring+sin(a)*m,back-.07,2*m*tan(step/2)-.035,.3,.16,0,0,a+PI/2);
  }
}
