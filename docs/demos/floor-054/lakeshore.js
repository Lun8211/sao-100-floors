// ai_assisted: true · human_reviewed: true · MIT
// 星降湖・觀潮廊。岸邊、廊橋和倒影與街上共用材質，時段由玩家存檔決定。
import * as T from 'three';
import {moonlight,lakeLight} from './moonlight.js';
import {lakeNight,lakeMirror,lakePane,moonUniforms} from './lake-night.js';
import {skim,CAST} from './skim.js';
import {lanternPavilion} from './lake-landmarks.js';
import {bake,atmosphere} from './outside.js';
import {skin,sail,makeWhale} from './ball-sky.js';
import {createWaterMaterial} from '../../shared/water/water-material.js';
import {fillDepth} from '../../shared/water/water-core.js';

const {sin,cos,PI,min,max}=Math, tau=2*PI;
const cream=0xf3d4a4, slate=0x465070, tile=0x1b4463, ash=0x948a84,
  bronze=0xb37144, gilt=0xedb759, wood=0xb16a43, iron=0x324451,
  amber=0xffb458, jade=0x397480, red=0xa83837;
const shore=-.68, rise=.17, run=.42, steps=14, landing=steps*rise;
// Continuous support heights through the middle of each .17 m riser.
// The character and camera need not pop up by a whole stair each frame.
function height(x,z){
  const t=max(z-6.9,-11-z);
  return max(0,min(steps,t/run))*rise;
}

export function createLakeshore(group){
  const {box,drum,strut,face,finish}=bake(group),colliders=[],lights=[];
  let seed=54865;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const choose=colors=>colors[Math.floor(rand()*colors.length)];
  const shade=(color,intensity)=>new T.Color(color).multiplyScalar(intensity);
  const solid=(x,z,w,d,h)=>colliders.push({x,z,w,d,h});
  function patch(k,c,x,y,z,w,d,tile=0){
    face(k,c,[[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2],[x-w/2,y,z-d/2]],
      tile?[[0,0],[w/tile,0],[w/tile,d/tile],[0,d/tile]]:null);
  }
  function lamp(x,y,z,r=.21){
    lights.push([x,y,z,r*7.6]);
    drum('glow',shade(amber,2.1),x,y,z,r*1.64,r*2.32);
    for(const s of [-1,1])drum('iron',bronze,x,y+s*r*1.25,z,r*2.07,r*.28);
    drum('iron',iron,x,y+r*1.83,z,r*2.1,r*.94,'cone');
    for(let j=0;j<5;j++){
      const a=j*tau/5;
      box('iron',iron,x+r*.81*cos(a),y,z+r*.81*sin(a),r*.164,r*2.51,r*.164);
    }
  }
  function flowers(x,y,z,count,w,d){
    for(let i=0;i<count;i++){
      const u=x+w*(rand()-.5),v=z+d*(rand()-.5),h=.09+rand()*.32;
      const petal=choose([0xf27756,0xfdb447,0xf8e39d,0xeee0c9,0xd54637]);
      for(let j=0;j<5;j++){
        const a=i*.4+j*tau/5, dx=cos(a),dz=sin(a),r=.061+h*.11;
        const pt=(l,m,b)=>[u+r*(dx*l-dz*m),y+h+b*r,v+r*(dz*l+dx*m)];
        face('leaf',petal,[pt(0,0,0),pt(.55,.53,.45),pt(1,0,.65),pt(.55,-.53,.36)]);
        const leaf=(l,m,b)=>[u+.2*(dx*l-dz*m),y+b*h,v+.2*(dz*l+dx*m)];
        face('leaf',choose([0x47784f,0x82a341,0x607f36,0x355841]),
          [leaf(0,0,0),leaf(.54,.21,.65),leaf(1,0,.83),leaf(.4,-.28,.49)],null,null,[.28,.86,1.16,.8]);
      }
    }
  }
  function planter(x,y,z,d){
    box('stone',ash,x,y+.2,z,.9,.4,d);
    box('stone',cream,x,y+.44,z,1,.115,d+.08);
    box('moss',0xa3a661,x,y+.52,z,.91,.092,d);
    flowers(x,y+.56,z,Math.round(d*43),.78,d);
  }
  function laurel(x,y,z,s){

    const at=(a,u,h)=>[x+cos(a)*u*s,y+h*s,z+sin(a)*u*s];
    strut('wood',0x6d4233,at(0,0,-.14),at(0,.23,2.47),.39*s);
    for(let j=0;j<10;j++){
      const a=2.4*j,h=2.57+.38*rand()+j*.211,d=1.96-j*.155;
      const q=at(a,d,h);
      strut('wood',0x6d4c37,at(0,.18,1.49+j*.107),q,.136*s);
      for(let l=0;l<3;l++){
        const q1=at(a+.43*(l-1),d+.31+.18*l,h+.46*l);
        strut('wood',0x614437,q,q1,.059*s);
        const radius=s*(.55+.47*rand());
        for(let i=0;i<143;i++){
          const angle=i*2.4,v=.74*(2*rand()-1),r=radius*Math.sqrt(1-v*v)*Math.sqrt(rand());
          const bx=q1[0]+cos(angle)*r,by=q1[1]+v*radius,bz=q1[2]+sin(angle)*r;
          const pt=(u,w,b)=>[bx+u*cos(angle)-w*sin(angle),by+b,bz+u*sin(angle)+w*cos(angle)];
          const c=choose([0x40664b,0x658239,0x859e43,0x4d8548,0x789348]);
          const leaf=v>.16?shade(c,1.24):shade(c,.71);
          const tip=.153*sin(i*1.31);
          face('canopy',leaf,[pt(-.145,0,0),pt(.034,.087,.07),pt(.224,0,tip),pt(.021,-.088,.024)],
            null,null,[.47,.91,1.17,.69]);
        }
      }
    }
    patch('shade',0xffffff,x+.87,y+.031,z+.78,6.1*s,5.1*s);
  }
  // The pier opens out of the east wall. Invisible extents exactly match
  // each change of width so collision does not vary with graphics quality.
  solid(-8,.25,5.7,20.5,1.36);
  solid(7.7,-5.79,7.64,8.44,1.15);
  solid(7.7,4.84,7.64,2.54,1.15);
  box('stone',ash,-1.5,-1.05,-2.05,11.18,2.06,17.7);
  patch('street',0xb49e83,-1.5,0,-2.05,11.12,17.7,3.73);
  for(let j=0;j<15;j++){
    const z=-10.28+1.15*j;
    for(const s of [-1,1]){
      box('stone',j%2?0xe3c192:0xb5a286,3.34*s,.011,z,.42,.05,1.133);
      box('paint',j%2?jade:bronze,3.032*s,.015,z,.095,.031,1.14);
    }
    if(z< -1.76||z>3.8)box('stone',cream,3.89,.018,z,.47,.084,1.14);
  }
  for(const side of [-1,1]){
    const base=side>0?6.9:-11, top=base+side*steps*run, edge=side>0?26:-29;
    for(const s of [-1,1]){
      const low=side>0?6:-10;
      solid(7.4*s,(low+edge)/2,7.94,Math.abs(edge-low),1.72);
    }
    // Each tread has a lighter nosing and a narrow worn brass insert.
    for(let j=0;j<steps;j++){
      const z=base+side*(j+.5)*run,h=(j+.5)*rise;
      box('stone',j%2?0xcdad86:0xdbc09a,0,(h-1.35)/2,z,7.3,h+1.35,run-.002);
      box('stone',cream,0,h-.024,z-side*.195,7.3,.052,.057);
      for(const s of [-1,1]){
        box('iron',bronze,2.97*s,h+.005,z,.091,.017,.416);
        box('stone',ash,s*3.62,h+.13,z,.586,.355,.42);
      }
    }
    const depth=Math.abs(edge-top);
    box('stone',ash,0,(landing-1.38)/2,(edge+top)*.5,7.7,landing+1.34,depth);
    patch('street',0xb9ac8e,0,landing,(edge+top)*.5,7.64,depth,3.28);
    for(const s of [-1,1]){
      const x=3.66*s;
      const pt=(z,dy)=>[x,height(x,z)+dy,z];
      for(const dz of [.32,1.045,1.186]){
        strut(dz===1.045?'iron':'stone',dz===1.045?bronze:cream,pt(base,dz),pt(top,dz),.149);
        strut('stone',cream,pt(top,dz),pt(edge,dz),.153);
      }
      for(let j=0;j<36;j++){
        const z=base+side*j*run,h=height(x,z),pillar=j%7===0;
        if(pillar){
          box('stone',ash,x,h+.69,z,.598,1.53,.57);
          for(const dy of [.23,1.38])box('stone',cream,x,h+dy,z,.66,.18,.64);
          box('iron',gilt,x,h+1.247,z,.62,.081,.61);
          if(j%14===0)lamp(x,h+1.9,z);else drum('iron',bronze,x,h+1.57,z,.41,.31,'cap');
        }else{
          drum('stone',cream,x,h+.704,z,.15,.952);
          drum('stone',cream,x,h+.618,z,.284,.429,'cap');
          drum('iron',bronze,x,h+.885,z,.17,.039);
        }
      }
    }
  }
  for(const z of [-7.74,-3.5,4.9]){
    const d=z>0?2.32:3.51;
    planter(4.22,0,z,d);
    planter(-5.36,0,z,d);
  }
  // A shaded rest bench at the foot of the landing.
  solid(-4.48,.56,1.1,3.81,1.18);
  for(const s of [-1,1]){
    box('stone',ash,-4.48,.24,.56+s*1.43,.92,.48,.33);
    box('iron',iron,-4.91,.697,.56+s*1.43,.086,1.036,.088);
  }
  for(let i=0;i<4;i++){
    box('wood',wood,-4.8+i*.22,.531,.56,.21,.09,3.72);
    box('wood',wood,-4.894,.706+i*.145,.56,.073,.129,3.72);
  }
  patch('ao',0xffffff,-4.48,.031,.56,2.3,5.42);
  // Wheel of twelve brass stars under the floating lanterns.
  const pt=(a,r)=>[r*cos(a),.024,1+r*sin(a)];
  for(let j=0;j<96;j++){
    const a=tau*j/96,b=tau*(j+.98)/96;
    for(const [r,u,c] of [[2.51,2.557,bronze],[2.334,2.487,j%2?jade:cream],[2.275,2.311,bronze],[.22,.28,bronze]])
      face('stone',c,[pt(a,r),pt(a,u),pt(b,u),pt(b,r)]);
    if(j%8===0){
      face('stone',j%24?0xb38961:jade,[pt(a,.32),pt(a+.134,.94),pt(a,2.14),pt(a-.134,.94)]);
      face('stone',0xdbbd88,[pt(a+.26,1.31),pt(a+.34,1.68),pt(a+.26,2.11),pt(a+.18,1.68)]);
    }
  }
  for(const z of [-18,-8,-2.5,5.6,14,19])laurel(-5.54,height(-5,z),z,.84+rand()*.41);
  for(const z of [-18,16.8,22])laurel(5.32,landing,z,.91+rand()*.33);

  // A long, split arch. Traversal stays open underneath both fragments.
  const gate=-9.36;
  for(const s of [-1,1]){
    const x=3.12*s;
    solid(x,gate,1.33,1.65,4.48);
    for(const [y,diam,h,c] of [[.17,1.42,.33,ash],[.375,1.55,.12,cream],[.55,1.22,.24,slate],
      [.71,1.18,.09,gilt],[.81,1.16,.15,cream],[2.3,.936,2.86,cream],[3.79,1.09,.26,ash],
      [3.936,1.28,.12,gilt],[4.12,1.41,.29,slate],[4.33,1.54,.15,cream]])
      drum('stone',c,x,y,gate,diam,h);
    for(let j=0;j<14;j++){
      const a=j*tau/14;
      drum('stone',j%3?0xdbcaaf:0x997958,x+.443*cos(a),2.28,gate+.443*sin(a),.136,2.73);
    }
    for(let j=0;j<(s>0?11:7);j++){
      const a=(j+.5)*PI/25,r=3.12;
      const at=(q,d)=>[s*q*cos(a),4.36+q*sin(a),gate+d];
      box('stone',choose([cream,0xd0ba9f,0xbdae9c]),...at(r,0),.941,.379,1.09,0,0,a*s);
      for(const k of [-1,1]){
        box('iron',bronze,...at(r-.38,k*.554),.074,.39,.05,0,0,a*s);
        box('stone',slate,...at(r+.341,k*.541),.27,.414,.114,0,0,a*s);
        box('iron',gilt,...at(r+.343,k*.608),.09,.089,.047,0,0,a*s+.79);
      }
      if(j%3===0)flowers(...at(r+.44,0),12,.52,.73);
    }
    for(let j=0;j<11;j++){
      const a=rand()*.63,p=3.56*cos(a)*s,h=4.35+3.56*sin(a);
      const n=8+Math.floor(rand()*24);
      for(let i=0;i<n;i++){
        const u=p+.12*cos(j+i*.46),v=h-.096*i;
        const leaf=(dx,dy,dz)=>[u+dx,v+dy,gate+.61+dz];
        for(const d of [-1,1])face('leaf',choose([0x447655,0x84a249,0x417e48]),
          [leaf(0,0,0),leaf(.138*d,.009,.068),leaf(.182*d,-.166,.058),leaf(.036*d,-.13,.084)]);
      }
    }
    lamp(x,2.925,gate+.889,.273);
    strut('iron',iron,[x,3.846,gate+.771],[x,3.27,gate+.89],.064);
    patch('ao',0xffffff,x,.042,gate,3.49,3.91);
    const u=x+s*.12;
    strut('iron',bronze,[u,3.878,gate],[u+s*1.47,3.878,gate],.069);
    for(let j=0;j<12;j++){
      const a=j/12,b=(j+1)/12;
      const p=(v,l)=>[u+s*(.32+1.14*v),3.826-2.33*l,gate+.07*sin(v*PI*4)+.34];
      face('banner',0xffdfbf,[p(a,0),p(b,0),p(b,1),p(a,1)],[[a,1],[b,1],[b,0],[a,0]],[0,0,.41,.41]);
    }
  }
  // Fishing deck. Wood changes to freshly replaced lighter planks near the
  // line, with a jar of bait, a live well, a reel, rod and float at the lip.
  for(let j=0;j<26;j++){
    const x=4.19+.252*j;
    box('wood',j>19?0xcc8e56:choose([wood,0xb78054,0x99573e]),x,-.089,1,.248,.169,5.22);
    for(const z of [-1.17,3.17])drum('iron',iron,x,.002,z,.048,.012);
  }
  for(const s of [-1,1]){
    const z=1+s*2.524;
    box('wood',wood,7.2,-.29,z,6.76,.33,.22);
    for(let i=0;i<=3;i++){
      const x=4.36+1.924*i;
      drum('wood',wood,x,-.62,z,.34,3.12);
      drum('iron',bronze,x,.945,z,.376,.06);
      for(const h of [.17,.53,.603,.68])drum('paint',0xc39862,x,h,z,.379,.06);
      if(i<3)for(let j=0;j<11;j++){
        const p=v=>[x+v*1.924,.559-.676*v*(1-v),z];
        strut('paint',0xbd845b,p(j/11),p((j+1)/11),.051);
      }
      if(i===3)lamp(x,1.292,z,.177);
    }
    solid(7.3,z,6.22,.33,1.19);
  }
  solid(7.19,2.697,1.784,.855,.89);
  for(const x of [6.79,7.55]){
    drum('wood',wood,x,.38,2.704,.69,.756,'cap',PI);
    for(const dy of [.15,.39,.69])drum('iron',iron,x,dy,2.704,.501+.281*dy,.055);
    drum('paint',x>7?0x28747b:0x45292e,x,.768,2.704,.595,.019);
  }
  solid(9.08,-.75,1.47,.612,.591);
  for(const x of [8.59,9.17,9.75]){
    drum('wood',choose([0x84503d,wood,0xb07141]),x,.21,-.751,.457,.434);
    for(const y of [.057,.409])drum('iron',bronze,x,y,-.751,.49,.056);
  }
  const rodP=t=>[8.63+4.41*t,.449+1.84*t-.857*t*t,-.756+.47*t];
  for(let j=0;j<12;j++){
    strut('wood',j%3===0?iron:0xba9855,rodP(j/12),rodP((j+1)/12),.054-j*.0027);
  }
  drum('iron',bronze,9.2,.512,-.573,.218,.132,'round',PI/2);
  strut('linen',0xffddd0,rodP(1),[13.04,shore,-.29],.014);
  for(let j=0;j<3;j++)drum('paint',j%2?cream:red,13.04,shore+.076*j,-.29,.114,.09);
  // Ballroom across from the fishing pier. The arch's radius and spring
  // height match the one behind the dancers. The lower sill is visible
  // from the shore and the upper tracery from the other end of the deck.
  const line=-9.44, hallZ=3.7, base=landing+.24;
  box('stone',ash,line-5,-.29,hallZ,10.01,6.14,24);
  box('moss',0x8c9a3e,-7.76,-.44,-1.9,5.82,.71,51);
  box('wall',0xe3b88d,line-5.1,base+5.27,hallZ,10.01,10.78,24);
  for(const y of [base-.3,base,base+5.33,base+10.73]){
    box('stone',cream,line+.034,y,hallZ,.557,.224,24.5);
    box('iron',gilt,line+.28,y+.151,hallZ,.064,.053,24.52);
  }
  for(const k of [-1,0,1]){
    const z=hallZ+k*9,r=k===0?5.13:2.33,h=base+5.32;
    const u=(offset,y,d)=>[line+d,y,z+offset];
    box('glow',k===0?0xffc075:0xf08443,...u(0,base+2.878,.105),.11,4.91,r*2);
    for(const s of [-1,1]){
      const x=line+.26,v=z+(r+.291)*s;
      drum('stone',cream,x,base+2.487,v,.571,5.41);
      for(const y of [.19,1.01,4.861,5.19])drum('iron',bronze,x,base+y,v,.749,.144);
      for(let j=0;j<16;j++){
        const t=j/16;
        strut('linen',j%2?0x862839:0xba2839,u(r*s*(.49+.51*t),h,.27),u(r*s*(.819+.19*t),base+1.46,.281),.192);
        strut('linen',j%2?0x862839:0xba2839,u(r*s*(.819+.19*t),base+1.46,.281),u(r*s*(.65+.35*t),base+.39,.27),.151);
      }
    }
    for(let j=-7;j<=7;j++)box('iron',bronze,...u(j*r/8,base+2.877,.214),.087,4.94,.06);
    for(const y of [1.23,3.33,5.34])box('iron',iron,...u(0,base+y,.209),.136,.082,r*2);
    for(let j=0;j<40;j++){
      const a=PI*j/40,b=PI*(j+1)/40;
      const at=(t,d,k)=>u(cos(t)*d,h+sin(t)*d,k);
      face('glow',j%10?0xffb25b:0xf78645,[u(0,h,.19),at(a,r,.19),at(b,r,.19)]);
      if(j%2===0)strut('iron',bronze,u(0,h,.253),at(a,r,.253),.062);
      for(const [dist,w,c] of [[r+.22,.42,slate],[r,.064,gilt],[r+.486,.094,bronze],[r*.62,.065,gilt]]){
        strut('paint',c,at(a,dist,.282),at(b,dist,.282),w);
      }
      if(j%2===0&&k===0){
        const p=at(a,r-.24,.566);
        lamp(p[0],p[1]-.432,p[2],.163);
        strut('iron',gilt,p,at(a,r+.13,.566),.033);
      }
    }
    if(k!==0)continue;
    const x=line+.571;
    for(let n=-12;n<=12;n++){
      const u=n*.422;
      drum('stone',cream,x,base+.495,z+u,.133,.93);
      drum('stone',cream,x,base+.422,z+u,.233,.498,'cap');
    }
    box('stone',slate,x,base+.995,z,.22,.139,10.74);
    for(let i=0;i<3;i++){
      const y=base+5.46+.52*i;
      drum('iron',gilt,line+.898,y,z,2.38-i*.68,.128);
      for(let j=0;j<10;j++){
        const a=j*tau/10;
        lamp(line+.861+.93*cos(a),y+.33,z+(.973-.233*i)*sin(a),.117);
      }
    }
  }
  box('roof',tile,line-5.24,base+11.7,hallZ,10.95,1.84,24.36);
  for(const s of [-1,1]){
    const z=hallZ+s*11.9,x=line+.34;
    drum('stone',cream,x,base+6,z,3.53,12.2);
    drum('roof',tile,x,base+15.12,z,4,6.3,'cone');
    drum('iron',gilt,x,base+18.46,z,.181,1.61);
    for(const y of [4.58,9.31,11.65])drum('iron',bronze,x,base+y,z,3.75,.21);
  }

  const beacon=(x,z,r)=>lanternPavilion({drum,strut,face,lamp,lights},x,z,r);
  beacon(32,-12,1.41);
  beacon(37,15,.79);
  for(const side of [1,-1]){
    const p=(j,h,d=0)=>[32+j*j*.44+d,h,-12+side*j*5.37];
    for(let j=0;j<7;j++){
      const a=p(j,1.11),b=p(j+1,1.11);
      strut('stone',cream,a,b,.33,.57);
      strut('stone',cream,p(j,4.14),p(j+1,4.14),.33,.57);
      strut('iron',bronze,p(j,4.34),p(j+1,4.34),.067,.49);
      strut('iron',bronze,p(j,1.62),p(j+1,1.62),.077);
      drum('stone',slate,...p(j,-.29),1.17,3.29);
      drum('stone',cream,...p(j,1.21),1.54,.39);
      lamp(...p(j,1.818),.22);
      for(let m=0;m<16;m++){
        const arc=(v,h)=>p(j+v,.903-1.62*(1-sin(v*PI))+h);
        for(const y of [0,2.91]){
          strut('stone',y===0?slate:cream,arc(m/16,y),arc((m+1)/16,y),.29,.47);
          strut('iron',bronze,arc(m/16,y+.15),arc((m+1)/16,y+.15),.087,.5);
        }
      }
      if(j>0){
        drum('stone',cream,...p(j,2.66),.68,2.95);
        drum('stone',slate,...p(j,4.12),1.12,.33);
        lamp(...p(j,4.82),.32);
      }
    }
  }

  // Hillside gables, turrets and the distant steel plate behind them.
  function spire(x,z,y,r,h){
    drum('stone',choose([0xa77465,0xb98975,0xcbab83]),x,y+h*.5,z,r*2,h);
    for(const f of [.11,.71,1])drum('stone',slate,x,y+f*h,z,r*2.12,.32);
    for(let i=0;i<10;i++){
      const a=tau*(i+.5)/10;
      for(let k=.2;k<.98;k+=.19)
        box('glow',choose([0xf5a967,0xf57a37,0xb75a49]),x+r*.96*cos(a),y+k*h,z+r*.96*sin(a),.17,h*.084,r*.22,0,-a);
    }
    drum('roof',tile,x,y+h+r*1.235,z,r*2.48,r*2.59,'cone');
    drum('iron',gilt,x,y+h+2.58*r,z,r*.09,r*.81);
  }
  for(const z of [24,-27]){
    for(const s of [-1,1]){
      spire(s*5.96,z,-1,2.68,11.11);
      spire(s*10.19,z+1,-1,2.96,15.38);
    }
    for(let i=0;i<34;i++){
      const p=j=>[4*cos(j*PI/34),6.28+4*sin(j*PI/34),z];
      strut('stone',cream,p(i),p(i+1),.81,2.38);
      strut('iron',bronze,p(i),p(i+1),.133,2.501);
    }
    box('street',cream,0,landing-.35,z*1.49,13,.69,29);
  }
  for(let j=0;j<40;j++){
    const a=j*tau/40,r=58+rand()*14,x=r*cos(a),z=r*sin(a);
    const h=2+rand()*4;
    drum('stone',slate,x,0,z,21,h,'cap');
    if(j%4===1||j%9===2)spire(x,z,h*.5,1.21+rand()*1.55,2+rand()*11);
    for(let i=0;i<3;i++){
      if(j%4===0)continue;
      const u=x+rand()*8-4,v=z+rand()*8-4;
      box('wall',choose([ash,0xc5a487,0x9c8781]),u,h*.55,v,5,4+rand()*3.8,5);
      drum('roof',slate,u,h*.55+4,v,7,3.3,'cone');
    }
    // Folded crags behind the city, each ridge broken by a saddle.
    const peak=10+rand()*9+13*Math.abs(sin(3.5*a+2.23))**3,offset=rand()*9-4.5;
    const ridge=Array.from({length:13},(_,i)=>{
      const b=tau*i/13,r=14.2+rand()*5;
      const point=(d,y,k)=>[86*cos(a)+d*r*cos(b)+offset*k,y,86*sin(a)+d*r*sin(b)-4*k];
      return [point(1,-4,0),point(.6+rand()*.22,peak*(.29+rand()*.18),.27),
        point(.19+rand()*.19,peak*(.56+rand()*.31),.72),point(.078,peak*(.87+rand()*.13),1)];
    });
    for(let i=0;i<13;i++){
      const left=ridge[i],right=ridge[(i+1)%13];
      for(let h=0;h<3;h++)face('paint',h<2?0x607990:peak>21?0xc1cfd0:0x99aabb,
        [left[h],left[h+1],right[h+1],right[h]],null,null,[.76,1.18,1.26,.85]);
      face('paint',0xdae0d7,[left[3],right[3],[86*cos(a)+offset,peak,86*sin(a)-4]]);
    }
  }
  for(const z of [-26,-15,0,18]){
    const x=-23+rand()*7;
    spire(x,z,-.7,3,20+rand()*6);
    box('wall',0xc69c75,x-6,5,z,13,16,26);
  }
  for(let i=0;i<44;i++){
    const a=i*PI/44,b=(i+1)*PI/44;
    for(const d of [-1,1]){
      const q=(t,s)=>[47*cos(t),31*sin(t)+s,d*38];
      strut('iron',iron,q(a,0),q(b,0),.53);
      strut('iron',iron,q(a,2.82),q(b,2.82),.78);
      strut('iron',iron,q(a,i%2*2.82),q(b,(1-i%2)*2.82),.311);
    }
  }
  // Shoreline irises and lily pads sit below the deck. They do not
  // follow the camera or form part of the fishing interaction.
  for(let j=0;j<213;j++){
    const z=-20+rand()*41;
    if(z> -1.94&&z<3.91)continue;
    const x=4.27+rand()**2*7.05;
    drum('leaf',choose([0x28816d,0x346148,0x818a47]),x,shore+.06,z,.21+rand()*.536,.028);
    if(j%5===0)flowers(x,shore+.08,z,1,.05,.05);
  }
  for(let i=0;i<16;i++){
    const x=5.42+rand()*12,z=rand()*38-18;
    if(Math.abs(z-1)<4)continue;
    drum('wood',wood,x,shore+.1,z,.52,.243);
    lamp(x,shore+.461,z,.144);
  }

  const wind=finish(),sun=new T.Vector3(.4,.7,-.2).normalize();
  const breeze=atmosphere(group,lights,rand,sun);
  const moons=moonlight(group),sky=lakeNight(group);
  const maps=[skin(rand),sail(rand)];
  const adult=makeWhale(group,...maps,false,false,rand);
  const calf=makeWhale(group,...maps,true,false,rand);
  const pass=shadows(group,sky.uniforms.uDark),wake=skim(group,shore);
  const water=reflection(group,sun,moons.clock,{...sky.uniforms,...wake.uniforms,...moons.guide});
  let preview=false;
  let localT=0,waiting=null;
  // Casting the line is a cut to the next pass. Only make it behind
  // the dialogue, before switching to the view over the water.
  function observe(){
    const dialog=document.getElementById('dialog');
    if(!dialog?.open)return;
    waiting=dialog;
    localT=CAST;
  }
  return {height,bounds:[10,-23,20],colliders,observe,
    get lake(){return {...wake.state,preview}},
    get preview(){return preview},
    watch(enabled){preview=enabled;if(enabled)localT=6.4},
    illuminate(c,sun,hemi,fog){sky.light(c,preview,sun,hemi,fog)},
    update(t,dt,p,world={},has,vista=0,climate){
    // Start with the shadow crossing the steps, then the broader tail and
    // white calf in front of the pavilion. The same pair trades places.
    if(!waiting?.open){waiting=null;localT+=dt}
    const phase=world.phase||'morning',led=!!world.firstDance;
    const {night}=sky.sync(climate,preview);
    wind(t);breeze(t,phase);water(dt,phase,night);
    const a=.2*localT-.98,turn=Math.atan2(13*sin(a),12.92*cos(a));
    const lead=led?4.28:-4.28;
    function fly(fn,scale,bias,y,wave){
      const x=12.32+12.92*sin(a)+bias*cos(turn),z=-3.6+13*cos(a)-bias*sin(turn);
      // Skim low in the near channel. Climb before the red dome, then
      // cross above the broken keystone on the return from the north.
      const low=T.MathUtils.smoothstep(x,12,19);
      const high=1-T.MathUtils.smoothstep(z,-12,-4);
      fn(wave,x,y+.38*sin(a*2)-3.62*low+6.4*high,z,scale,.18*sin(a+.73),turn,.12);
    }
    fly(adult,1.081,-lead,8.03+.41*Number(led),1.25*t);
    fly(calf,.653,lead,5.873,wake.swim(localT));
    wake.update(localT,led,night);
    pass();
    return moons.update(led,vista,dt,t);
  }};
}

// A small, clipped planar reflection keeps whales, the opposite bank and
// the lanterns in the shared water's ripples. Only selected lake geometry
// and the existing lights are visible to the reflected camera.
function reflection(group,sun,passTime,uniforms){
  const water=createWaterMaterial(T,{preset:'harbor',waveScale:.337,waveHeight:.047,
    deep:[.006,.097,.171],shallow:[.052,.38,.422],waveSpeed:.71,ripple:.074,
    fresnel:.71,glint:232,alpha:[.89,.981]});
  const lake=new T.PlaneGeometry(108,164,135,82).rotateX(-PI/2);
  const depth=fillDepth(lake.attributes.position.array,shore,(x,z)=>
    shore-max(.01,min(7,(x+54-3.9)*.55,Math.hypot(x+54-32,z+12)-2.75)));
  lake.setAttribute('depth',new T.BufferAttribute(depth,1));
  const surface=new T.Mesh(lake,water.material);
  surface.position.set(54,shore,0);surface.name='星降湖・鯨影';group.add(surface);
  const reflected=new T.PerspectiveCamera(),target=new T.WebGLRenderTarget(768,432);
  // The low setting keeps the one mirror at the same share of its smaller
  // frame, and samples a single octave of chop.
  const coarse={value:0};
  const vp=new T.Matrix4(),dir=new T.Vector3(),focal=new T.Vector3();
  const plane=new T.Plane(),up=new T.Vector3(0,1,0),clip=new T.Vector4(),q=new T.Vector4();
  water.material.customProgramCacheKey=()=>'054-water-mirror';
  water.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.uniforms.uPass=passTime;
    shader.uniforms.reflectedView={value:vp};
    shader.uniforms.lagoon={value:target.texture};
    shader.uniforms.uCoarse=coarse;
    shader.fragmentShader=moonUniforms+'uniform sampler2D uRosette; uniform float uTrail; uniform float uAge; uniform vec4 uTouch; uniform float uPass; uniform float uCoarse; uniform sampler2D lagoon; uniform mat4 reflectedView;\n'+shader.fragmentShader
      .replace('float t = uTime;',`
        p += vec2(noiseW(p*.24+uTime*.47),noiseW(p.yx*.21-uTime*.26))*4.2;
        float t = uTime;
      `)
      .replace('float scum =',`
        ${lakeMirror}
        vec3 natural=c;
        ${lakeLight}
        ${lakePane}
        // Let the tail stay white as the gold disc breaks into pieces.
        c=mix(natural,c,1.-.57*smoothstep(1.46,1.82,uPass));
        float scum =`);
  };
  const foreground=new Set(['054-outside-stone','054-outside-paint','054-outside-wall',
    '054-outside-roof','054-outside-iron','054-outside-glow','天光・薄暮']);
  const channel=9;
  reflected.layers.set(channel);
  let ready=false;
  surface.onBeforeRender=(renderer,scene,camera)=>{
    if(camera===reflected||camera.position.y<shore+.08)return;
    if(!ready){
      for(const node of group.children){
        if(foreground.has(node.name)||node.name.includes('鯨')&&node!==surface)
          node.traverse(o=>o.layers.enable(channel));
      }
      for(const node of scene.children)if(node.isLight)node.layers.enable(channel);
      ready=true;
    }
    const low=renderer.getPixelRatio()<.9?1:0;
    if(low!==coarse.value){
      coarse.value=low;
      target.setSize(low?576:768,low?324:432);
    }
    reflected.position.copy(camera.position);
    reflected.position.y=2*shore-camera.position.y;
    camera.getWorldDirection(dir);dir.y=-dir.y;
    reflected.up.set(0,1,0).applyQuaternion(camera.quaternion);
    reflected.up.y=-reflected.up.y;
    reflected.lookAt(focal.copy(reflected.position).add(dir));
    reflected.updateMatrixWorld();
    reflected.projectionMatrix.copy(camera.projectionMatrix);
    vp.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse);
    // Oblique near-plane clipping removes the underside of the stone quay.
    plane.set(up,-shore).applyMatrix4(reflected.matrixWorldInverse);
    clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    const m=reflected.projectionMatrix.elements;
    q.set((Math.sign(clip.x)+m[8])/m[0],(Math.sign(clip.y)+m[9])/m[5],-1,(1+m[10])/m[14]);
    clip.multiplyScalar(2/clip.dot(q));
    m[2]=clip.x;m[6]=clip.y;m[10]=clip.z+1;m[14]=clip.w;
    reflected.projectionMatrixInverse.copy(reflected.projectionMatrix).invert();
    const previous=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate=false;
    try{
      renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,reflected);
    }finally{
      renderer.setRenderTarget(previous);renderer.shadowMap.autoUpdate=auto;
    }
  };
  surface.geometry.addEventListener('dispose',()=>target.dispose());
  const day={sun,sky:new T.Color(.14,.396,.64)},dusk={sun,sky:new T.Color(.74,.31,.26)};
  return (dt,phase,night)=>{
    const light=phase==='evening'?dusk:day;
    light.night=night;
    water.update(dt,light);
  };
}

function shadows(group,night){
  // A soft, moving footprint projects the same silhouette on the deck and
  // each step without a shadow map. No floating decal over the stairs.
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=168;
  const c=canvas.getContext('2d');c.translate(128,84);
  c.filter='blur(4px)';c.fillStyle='#fff';
  c.beginPath();c.ellipse(16,0,74,19,0,0,tau);c.fill();
  for(const s of [-1,1]){
    c.save();c.scale(1,s);
    c.beginPath();c.moveTo(38,5);c.bezierCurveTo(30,30,10,66,-61,72);
    c.quadraticCurveTo(-20,46,-19,11);c.fill();
    c.beginPath();c.moveTo(-46,6);c.lineTo(-76,7);c.quadraticCurveTo(-103,33,-117,38);
    c.lineTo(-102,0);c.lineTo(-47,-5);c.fill();c.restore();
  }
  const tex=new T.CanvasTexture(canvas);
  group.getObjectByName('054-outside-street').geometry.addEventListener('dispose',()=>tex.dispose());
  const marks=['領航成鯨','白尾幼鯨'].map(name=>group.getObjectByName(name));
  const data=[new T.Vector4(),new T.Vector4()];
  // Tide mark. Masonry and piles stay soaked where they stand in the lake.
  // The band belongs to the stone, not the water: dark to above the highest
  // swell (.047 m over the still surface) and gone below the pier's lowest
  // dry timber (.225 m). Only faces east of the quay or beyond the two
  // landings have water at their foot.
  const tide=/* glsl */`
        float soak=1.-smoothstep(${(shore+.08).toFixed(3)},${(shore+.2).toFixed(3)},
          localPoint.y+.02*sin(localPoint.x*9.+localPoint.z*7.));
        if(localPoint.x>3.6||localPoint.x>0.&&abs(localPoint.z+1.5)>29.)outgoingLight*=mix(vec3(1.),vec3(.3,.38,.4),soak);`;
  for(const name of ['street','stone','wood','paint']){
    const material=group.getObjectByName('054-outside-'+name).material;
    const old=material.onBeforeCompile,key=material.customProgramCacheKey();
    const wet=name==='stone'||name==='wood';
    material.customProgramCacheKey=()=>key+'-054-shadow'+(wet?'-tide':'');
    material.onBeforeCompile=(shader,renderer)=>{
      old.call(material,shader,renderer);
      shader.uniforms.towerNight=night;
      shader.uniforms.whaleShade={value:tex};shader.uniforms.flock={value:data};
      shader.vertexShader='varying vec3 localPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n localPoint=position;');
      shader.fragmentShader=`
        uniform float towerNight;
        uniform sampler2D whaleShade;
        uniform vec4 flock[2];
        varying vec3 localPoint;
        float swimShadow(vec4 a){
          vec2 p=localPoint.xz-a.xy;
          vec2 q=mat2(a.z,a.w,-a.w,a.z)*p;
          return texture2D(whaleShade,vec2(.5)+q/vec2(13.,8.4)).a;
        }
      `+shader.fragmentShader.replace('#include <opaque_fragment>',`
        // Repeat the existing bridge lamps along the curved arcade.
        // A soft pool on the masonry needs no extra light or shadow map.
        if(towerNight>0. && localPoint.x>27. && localPoint.x<52.){
          float pier=clamp(floor((localPoint.z+12.)/5.37+.5),-6.,6.);
          vec3 lamp=vec3(32.+pier*pier*.44,4.82,-12.+pier*5.37);
          float warm=exp(-.71*length(localPoint-lamp));
          vec2 tower=vec2(length(localPoint-vec3(32.,5.05,-12.)),length(localPoint-vec3(37.,2.83,15.)));
          warm+=dot(exp(-tower*vec2(.68,.84)),vec2(2.1,1.34));
          outgoingLight+=diffuseColor.rgb*vec3(1.85,.79,.31)*warm*towerNight;
        }${wet?tide:''}
        outgoingLight*=1.-.47*max(swimShadow(flock[0]),swimShadow(flock[1]));
        #include <opaque_fragment>
      `);
    };
  }
  return ()=>marks.forEach((m,i)=>{
    const a=m.rotation.y;
    data[i].set(m.position.x-1.2,m.position.z-.6,cos(a)/m.scale.x,sin(a)/m.scale.x);
  });
}
