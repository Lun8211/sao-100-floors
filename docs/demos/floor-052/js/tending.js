import * as T from 'three';
import {Kit,mat4 as M} from './build.js';
import {gardens} from './nature.js';

export const chores=[
 ['穗輪','give','把黏住的穗芒撥開，這輪子就轉得動了。','看，螢火跟著金穗繞圈呢。'],
 ['葦帆','wave','小帆轉向了，正好開閘讓清水進來。','夜風轉涼，葦塘裡的光聚到背風側了。'],
 ['木輻輪','give','借風試試新輪輻。這回沒有歪。','夜車過去之前，再看一遍轉軸。'],
 ['暖窯燈','yes','麵餅先放在燈下，等巡夜的人來拿。','燈籠還暖著，我把餅往裡挪一點。'],
 ['隘口風鈴','pull','把繩結收短些，起霧也摸得到鈴。','走夜路聽到鈴響，就知道隘口在這兒。'],
 ['月蕈提燈','give','把燈罩擦乾淨，入夜就看得見小螢了。','我把罩子掀開一點，讓牠們自己飛回來。'],
 ['藍晶吊墜','yes','轉個角度，晶面上的藍斑就看清了。','有光從晶縫飛出來，差點又記錯一筆。'],
 ['雙色種旗','wave','把兩條旗分開，紅封藍封才不會送錯。','繫牢藍旗，明天第一車要運種糧。']
];
export const period=38;
// 交班後從攤位出發。起步前先轉向，停穩後才操作裝置。
// 各驛往返走不同側，收窄近攤的轉彎。共用交班時刻與裝置落點。
const outward=[.43,.27,.16,.34,.12,.51,.22,.38];
const homeward=[-.18,-.11,-.27,-.06,-.15,-.21,-.32,-.25];
export function patrol(t,j,out={},stop=0){
 out.meeting=false;
 if(!j){
  out.x=-2.67;out.z=121.76;out.yaw=t<36.9?-Math.PI/2:0;
  out.action=t<19?4:t<23?8:t<29?9:t<34?10:4;
  return out
 }
 const u=Math.max(0,Math.min(1,(t<26?t-17:34-t)/7)),v=u*u*(3-2*u);
 // 巡園時繞過腳下石縫，朝路徑切線轉身。起訖點與交班時間維持不變。
 const bow=(t<26?outward:homeward)[stop];
 const arc=bow*Math.sin(Math.PI*v),slope=bow*Math.PI*Math.cos(Math.PI*v);
 out.x=-2.67+5.22*v+.49*arc;out.z=130.24-2.92*v+.87*arc;
 const heading=Math.atan2(5.22+.49*slope,-2.92+.87*slope);
 out.yaw=t<23.9?heading:t<26.3?2.43:t<33.95?heading-Math.PI:Math.PI;
 out.action=t<17?4:t<24?5:t<26.3?6:t<34?7:4;
 return out
}
export function ornament(w,i,parent){
 const pole=new Kit(),k=new Kit(),gold=0xedb656,dark=0x71402a,tint=gardens[i][5];
 const wheel=i===0||i===2,flag=i===1||i===7;
 pole.cyl('wood',.073,.052,2.54,M(0,1.27,0),dark);
 pole.cyl('brass',.093,.093,.11,M(0,2.51,0),gold);
 pole.box('wood',.52,.07,.08,M(-.19,2.39,0),dark);
 const stand=pole.build(w.mats,{cast:false});stand.position.set(-.88,.15,1.14);parent.add(stand);
 if(wheel){
  k.add('plain',new T.TorusGeometry(.51,.043,6,24),M(0,0,0,0,Math.PI/2,0),i?dark:gold);
  k.cyl('plain',.098,.098,.22,M(0,0,0,0,0,Math.PI/2),gold);
  for(let n=0;n<8;n++){
   const a=n*Math.PI/4;
   k.box('plain',.056,.48,i?.041:.154,M(0,.26*Math.cos(a),.26*Math.sin(a),a,0,i?0:.26),n%2?tint:gold)
  }
 }else if(flag){
  for(let n=0;n<(i===7?2:1);n++){
   const z=n?.21:-.21;
   k.box('plain',.04,1.04,.33,M(0,-.53,z),i===7?(n?0x2896bf:0xd14236):tint);
   for(const y of [-.12,-.92])k.box('plain',.053,.056,.35,M(0,y,z),gold)
  }
  k.box('plain',.067,.064,.99,M(0,0,0),dark)
 }else{
  k.cyl('plain',.022,.022,.34,M(0,-.17,0),gold);
  if(i===6)k.add('glow',new T.OctahedronGeometry(.28).scale(1,1.85,1),M(0,-.77,0),tint);
  else{
   k.cyl(i===4?'brass':'glow',.25,i===4?.09:.22,.48,M(0,-.57,0),i===4?gold:tint);
   for(const y of [-.84,-.32])k.cyl('plain',.29,.23,.08,M(0,y,0),dark);
   for(let n=0;n<6;n++)k.cyl('plain',.014,.014,.47,M(.24*Math.cos(n*1.047),-.58,.24*Math.sin(n*1.047)),gold)
  }
  k.cyl('plain',.028,.028,.35,M(0,-1,0),gold);
  k.box('plain',.05,.26,.12,M(0,-1.19,0),0xd14737)
 }
 const moving=k.build(w.mats,{cast:false});moving.name=chores[i][0];moving.position.set(-.4,wheel?1.86:2.34,0);stand.add(moving);
 return (dt,t,wind,care)=>{
  const amp=.09+.23*wind+.43*care;
  if(wheel)moving.rotation.x+=dt*(.32+amp*4);
  else{
   moving.rotation.x=amp*Math.sin(t*(flag?2.1:2.85)+i);
   moving.rotation.y=(flag?.38:.16)*Math.sin(t*1.43)+care*.68
  }
 }
}
