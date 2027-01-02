// ai_assisted: true · human_reviewed: true · MIT
// 餘溫旅店。招牌和門廊行李一起納入 outside.js 的靜態材質批次。
import {innHouse} from './inn-house.js';
import {guestTraces,leafMark,bossMark} from './inn-guests.js';

export const innSign=Object.freeze({x:3.65,y:3.2,z:5.33,radius:.942,depth:.5});

export function innFront({box,drum,face,strut,solid,groundShadow,lights,part=()=>{}}) {
  const pi=Math.PI, tau=pi*2, brass=0xe4a653, bronze=0x925434, oak=0x754232;
  const ink=0x183451, gold=0xffc553, ivory=0xffe7b5, leather=0x562e2b;
  const {x,y,z}=innSign,beam=4.64;
  const sides=[-1,1];

  innHouse({box,drum,face,strut,solid,groundShadow,lights,part});
  part('sign');
  // 上拉桿接二樓窗邊的木柱。下方兩條吊索分別鉚在圓框的左右肩。
  box('wood',oak,6.04,beam,z,6.12,.16,.16);
  box('iron',bronze,8.54,4.98,z,.23,1.69,.28);
  strut('iron',bronze,[3.23,beam,z],[8.54,5.72,z],.074);
  for(const u of [3.04,3.35,4.22,5.7,8.45]) {
    box('iron',brass,u,beam,z,.093,.194,.198);
    drum('iron',bronze,u,beam,z,.061,.23,'round',pi/2);
  }
  for(const s of sides) {
    strut('iron',brass,[x+s*.435,beam,z],[x+s*.51,y+.776,z],.05);
    drum('iron',brass,x+s*.51,y+.776,z,.142,.258,'round',pi/2);
  }
  const onRing=(a,r,d)=>[x+r*Math.cos(a),y+r*Math.sin(a),z+d];
  for(let i=0;i<48;i++) {
    const a=tau*i/48,b=tau*(i+1)/48;
    face('iron',bronze,[onRing(a,.942,-.1),onRing(b,.942,-.1),onRing(b,.942,.1),onRing(a,.942,.1)]);
    for(const s of sides) {
      const p=(t,r,d)=>onRing(t,r,d*s);
      face('paint',ink,[[x,y,z+s*.101],p(a,.831,.101),p(b,.831,.101)],null,null,[1.42,.67,.67]);
      // A rolled lip, recessed enamel and a fine illuminated inner line.
      const rim=(material,color,r,h,R,H)=>face(material,color,[p(a,r,h),p(b,r,h),p(b,R,H),p(a,R,H)]);
      rim('iron',brass,.942,.1,.902,.143);
      rim('iron',bronze,.902,.143,.843,.143);
      rim('glow',0xf5ba62,.843,.143,.823,.113);
      rim('iron',brass,.823,.113,.817,.1);
      if(i%3===0) drum('iron',ivory,...p(a,.871,.145),.049,.029,'round',pi/2);
    }
  }

  for(const s of sides) {
    const p=(u,v,d)=>[x+s*u,y+v,z+s*d];
    // 用同一對月尖連接內外弧。兩道斜金面交在高脊上，斜看也有厚度。
    const radius=.422, cut=.235, limit=Math.acos(cut/(2*radius));
    const moon=(i,k,d)=>{
      const a=limit+(tau-2*limit)*i/32, b=pi-limit+2*limit*i/32;
      const u=radius*Math.cos(a)*(1-k)+(cut+radius*Math.cos(b))*k;
      const v=radius*(Math.sin(a)*(1-k)+Math.sin(b)*k);
      return p(-.091+.866*u-.5*v,.246+.5*u+.866*v,d);
    };
    for(let i=0;i<32;i++) {
      for(const k of [0,1]) {
        const edge=j=>moon(j,k,.151);
        const crest=j=>moon(j,.49,.151+.083*Math.sin(pi*j/32));
        face('iron',bronze,[moon(i,k,.1),moon(i+1,k,.1),edge(i+1),edge(i)]);
        const panel=[edge(i),edge(i+1)];
        if(i!==31)panel.push(crest(i+1));
        if(i!==0)panel.push(crest(i));
        face('glow',k?0xffe6a0:gold,panel);
      }
    }
    // Small faceted stars in the hollow of the crescent.
    for(const [u,v,r] of [[.204,.35,.164],[.484,.146,.088],[-.61,.017,.069],[.412,.511,.04]]) {
      const tip=i=>p(u+r*Math.cos(pi*i/4)*(i%2?.293:.83),v+r*Math.sin(pi*i/4)*(i%2?.293:1.15),.102);
      for(let i=0;i<8;i++) face('glow',i%2?gold:ivory,[tip(i),tip(i+1),p(u,v,.191)]);
    }
    // Bedposts, raised pillow, turned-down quilt and its gold hem.
    const bed=(mat,c,u,v,d,w,h,t,angle=0)=>box(mat,c,...p(u,v,d),w,h,t,0,0,s*angle);
    bed('iron',brass,0,-.421,.153,1.03,.118,.104);
    bed('glow',gold,0,-.409,.21,1.02,.047,.016);
    for(const m of sides) {
      const top=m<0?-.075:-.224;
      bed('iron',brass,m*.487,(top-.554)/2,.169,.084,top+.554,.118);
      bed('glow',gold,m*.487,top,.188,.113,.106,.117,pi/4);
    }
    bed('glow',ivory,-.297,-.298,.153,.291,.13,.101,-.18);
    bed('paint',0x59bccc,.157,-.295,.158,.554,.164,.112);
    bed('glow',0xf9d58a,-.096,-.289,.208,.067,.182,.045);
    for(let i=0;i<3;i++)bed('glow',ivory,.046+i*.134,-.292,.218,.054,.054,.022,pi/4);
  }

  part('luggage');
  // Porters' benches. Face the brass clasps west towards the pedestrian lane.
  function bench(cx,cz,h) {
    for(const i of sides) for(const j of sides) {
      const u=cx+i*.295,v=cz+j*.66;
      box('wood',oak,u,.19,v,.104,.36,.113);
      box('iron',bronze,u,.062,v,.126,.105,.134);
    }
    for(const s of sides) {
      box('wood',leather,cx+s*.294,.245,cz,.097,.113,1.42);
      box('wood',oak,cx+s*.203,.36,cz,.398,.086,1.61);
    }
    face('ao',0xebe7df,[[cx-.95,.031,cz+1.34],[cx+.95,.031,cz+1.34],[cx+.95,.031,cz-1.34],[cx-.95,.031,cz-1.34]]);
    solid(cx,cz,.828,1.62,h);
  }
  function trunk(cx,cz,base,width,height,depth,color,mark) {
    const mid=base+height*.5,front=cx-depth*.5;
    box('paint',color,cx,mid,cz,depth,height,width);
    box('paint',leather,cx,base+height*.69,cz,depth+.012,.033,width+.013);
    for(const s of sides) {
      const u=cz+s*width*.313;
      box('paint',leather,cx,mid,u,depth+.038,height+.018,.077);
      box('iron',brass,front-.032,base+height*.69,u,.03,.115,.104);
      box('paint',leather,front-.05,base+height*.69,u,.022,.054,.067);
      mark(front-.063,base+height*.69,u,1,.045);
      for(const v of sides) {
        const a=base+height*.5+v*(height*.5-.041);
        box('iron',bronze,cx,a,cz+s*(width*.5-.049),depth+.026,.087,.107);
        box('iron',brass,front-.017,a,cz+s*(width*.5-.049),.024,.038,.041,pi/4);
      }
      box('iron',brass,front-.04,mid,cz+s*.105,.091,.064,.053);
    }
    box('paint',leather,front-.092,mid,cz,.044,.053,.258);
    // A worn paper luggage tag still dangling from the handle.
    box('linen',0xe8bd80,front-.111,mid-.061,cz+.122,.018,.156,.081,-.28);
    box('iron',bronze,front-.123,mid-.016,cz+.112,.017,.024,.024,pi/4);
  }
  function blanket(cx,cy,cz,w,r,color,mark) {
    const roll=(mat,c,u,d,len)=>drum(mat,c,cx,cy,cz+u,d,len,'round',pi/2);
    roll('linen',color,0,r*2,w);
    for(const s of sides) {
      roll('linen',0xeace98,s*(w*.5-.055),2*r+.008,.035);
      roll('paint',leather,s*w*.276,2*r+.019,.063);
      box('iron',brass,cx-r-.016,cy,cz+s*w*.276,.032,.069,.071);
      mark?.(cx-r-.034,cy,cz+s*w*.276,.8,.022);
      // One continuous raised rib, not 26 intersecting boxes at each end.
      const seam=(i,edge)=>{
        const a=tau*2*i/26,v=r*(.13+.81*i/26)+edge*.007;
        return [cx+v*Math.cos(a),cy+v*Math.sin(a),cz+s*(w*.5+(edge?.001:.009))];
      };
      for(let j=0;j<26;j++)for(const edge of sides){
        face('linen',0xe4c69f,[seam(j,0),seam(j,edge),seam(j+1,edge),seam(j+1,0)]);
      }
    }
  }
  // One sign for each party of guests, repeated on every strap and clasp they own.
  const leaf=(x,y,z,k,lay)=>leafMark(face,x,y,z,.1*k,lay);
  const boss=(x,y,z,k)=>bossMark(face,x,y,z,.056*k);
  bench(7.08,4.94,1.49);
  trunk(7.08,4.94,.404,1.29,.444,.68,0xb85f3e,leaf);
  trunk(7.05,5.04,.86,1.01,.337,.568,0x367380,leaf);
  blanket(7.05,1.352,5.04,.906,.145,0xb44540,leaf);

  bench(7.54,9.09,1.21);
  trunk(7.54,9.38,.405,.903,.417,.637,0xad6a40,boss);
  blanket(7.38,.988,9.37,.794,.155,0x3f8291,boss);
  blanket(7.7,.988,9.37,.794,.155,0xd9a16c);
  // A lit storm lantern for the last arrival.
  const lx=7.45,lz=8.606;
  drum('iron',bronze,lx,.462,lz,.394,.12,'cap');
  drum('glow',0xffbf61,lx,.693,lz,.281,.374);
  drum('iron',brass,lx,.905,lz,.395,.133,'cap');
  drum('iron',bronze,lx,.989,lz,.193,.087);
  for(const s of sides) {
    for(const t of sides)drum('iron',bronze,lx+s*.102,.691,lz+t*.106,.033,.394);
    strut('iron',brass,[lx,.963,lz+s*.095],[lx,1.16,lz],.025);
  }
  part('guests');
  guestTraces({box,drum,face,strut,solid,groundShadow});
}
