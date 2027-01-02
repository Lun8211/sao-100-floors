import {yieldsTo} from './shifts.js';
// 糧道。永久 ID 只使用區號、種類和序號，不依賴顯示名稱。
export const radius=250;
export const seas=[
 ['懸穀城','金穗外倉','Amber Stores','多出的一斗','城裡每袋麥都少了一把。可在外倉，空斗每天都比昨日重。','清掉斗底的麩皮','斗底壓著一枚木楔，上頭有磨坊的雙翼印。','拔出木楔','斗秤歸零。一張寫著「北翼停轉」的收條從夾縫滑下來。'],
 ['磨坊','雙翼風丘','Twin Sails','逆著風的帆','南翼磨粉，北翼抽水。水槽乾了三天，磨坊的帳上卻一直有水。','聽聽軸心','木軸每轉一圈，地下就回一聲空響。有人拆走了傳動桿。','接回汲水的曲柄','水推著一束紅麻繩流向東邊。押車人用這種繩子綁種糧。'],
 ['車場','赤轍驛道','Redwheel Road','空車先行','車轍越往北越淺。老車夫說，運種糧的車在這裡卸過兩次貨。','翻起車板','板上刻著小小的屋頂。每座屋頂下都有一行人數。','對照過磅簿','少的麥都進了沒有戶牌的村子。帳末有一枚灰窯的指印。'],
 ['糧窯','煙瓦舊窯','Kiln Row','沒有戶牌的人','舊窯早該熄火了，煙囪裡卻飄出剛烤熟的麵包香。','掀起灰燼','一塊磚背寫著孩子的名字，下一塊也是。牆上還缺最後三排。','補回名磚','牆縫透進日光。一條運煤道穿過山脊，直抵碎石坡。'],
 ['北崖','落石隘口','Shale Pass','三下回聲','隘口每隔一陣就落石。石聲停了，有人在下面敲三下。','找出敲擊聲','岩層下藏著舊糧管。管壁上用炭筆寫著「夜裡看燈」。','打開糧管的風門','風穿過管道，遠處七盞燈依序亮起。最末一盞懸在林子裡。'],
 ['燈哨','螢麥林場','Firefly Grove','第八盞燈','七盞燈給運糧車指路。林裡還有一盞，燈罩朝著地面。','拾起燈下的鐵匙','匙柄纏著一束去年的麥芒。這是保種人的鑰匙。','轉開林場舊鎖','鎖裡藏著兩張提單，一張領口糧，一張領種糧。印號完全一樣。'],
 ['礦場','銅斗深井','Copper Hollow','兩張提單','秤匠承認重鑄過一枚印。他怕一報出實數，救濟糧就會被扣下。','拓下銅模','銅模背面記著一個法子。把回程空斗接到另一條鏈上，就能多運一車。','扣緊回程鏈','雙斗都升了上去。趕在日落前，還能再送一批。'],
 ['司秤塔','歸穗高台','Harvest Crown','日落前的兩車','風只夠拉動一條索。先走的車趕得上今晚，另一車得等明早。','核對兩車的封條','窯村等著分麵，山上的播種人也在等最後一場雨。哪一車先走？','掛上雙斗','兩張提單都蓋上了自己的印。此後，城裡也為窯村留一頁帳。']
];
export const streetActions=['吊起糧箱','加速雙帆','試轉車輪','鼓風旺爐','搖響隘口鐘','引起螢群','牽引礦斗','試壓金秤'];
export const accents=[0xe09942,0x65a693,0xcf5940,0xb65137,0x9d97b0,0x5accca,0x719dc9,0xf1c961];
export const chiefs=['監倉鐵臂','磨軸齧王','赤輪甲將','灰燼執錘人','碎岩角象','夜巡金尾','鑄印重衛','煙膛噬火者','失燈守望','銅脈穿山王'];
export const beasts=['guard','rat','weevil','guard','weevil','rat','guard','rat','guard','weevil'];
export const techniques=[
 ['斷斗錘','直線','錘臂拉到身後時，橫移出紅帶。',1.35,12],
 ['碾麥輪','圓形','耳朵貼背時向圈外退。',1.12,5.4],
 ['橫軸掃','扇形','繞到硬殼後面再出手。',1.21,7],
 ['爐口衝錘','直線','避開錘頭的直線，從側面切入。',1.48,14],
 ['裂坡震','圓形','留一段耐力，別退進落石的預警圈。',1.55,7.5],
 ['剪燈尾','扇形','朝肩膀外側翻滾。',.96,6.2],
 ['雙印落','圓形','金紋亮起就後退，等地面震完再靠近。',1.62,8],
 ['火線撲','直線','往側面閃開細長的火線。',1.08,13],
 ['尋燈斬','扇形','守望者高舉手臂時，繞到背後。',1.22,8.5],
 ['掘脈裂','直線','從側面接近，避開前方的角。',1.26,16]
];
const questRows=[
 '捆糧的繩 第一塊倉印 業已入庫 清掉糧蝕 封條為證',
 '補一面帆 磨坊舊記 風向急報 軸下的響動 落單的車貨',
 '車輪補釘 赤轍界碑 繞道通知 趕走追兵 失落的車隊',
 '砌灶備料 灰窯手印 邀你分餅 夜班守窯 找回煤車',
 '修好護欄 隘口殘碑 平安家書 石縫之敵 山崩後的貨',
 '燈下採料 林中界記 交接夜哨 林道巡防 失燈者的行李',
 '補鑄銅斗 井壁礦號 停工令 井底清場 礦工的包裹',
 '備用纜繩 高台銘文 開倉吉時 清空車道 第二批種子'
].map(s=>s.split(' '));
const names=['阿棠 桃枝 梨子 雁北 安德 禾夏 麥可 初霜','希亞 沐風 紡子 采雲 老曲 余鐵 秋穗 橡葉','赤沙 罌子 蜜拉 朱恩 石竹 西錘 小陶 回聲','炭兒 安吉 麵團 紅松 灰耳 洛可 齊亞 羽衣','青石 白堊 律子 武岩 望山 凌鋼 夏耘 小杏','木苔 光穗 織紗 夜生 月彌 藍星 南果 福燈','銅枝 烏米 丹梨 石澤 碧砂 金谷 雨音 霧林','露娜 明夏 麥田 凱諾 遙星 雷文 芽衣 穗子'];
export const goods=['awn','gum','ore','iron','tooth','shell'];
export const goodsName=['麥芒麻','韌木樹脂','河床銅砂','鏽秤冷鐵','倉鼠鐵齒','穀象硬殼'];
export const jobs=['採集兩份當地材料','到舊址拓下標記','把信送到西哨站','擊倒兩隻當地野獸','找回兩只封蠟貨箱'];
export const hidden=[3,5,6];
export const enemyNames=['食穗鼠 窖甲象 巡倉衛 銹齒鼠','風尾鼠 翼紋象 磨坊鐵衛 帆布象','短尾鼠 赤輪象 失轍護衛 攔路監工','焦尾鼠 燻甲象 窯火鐵衛 灰耳鼠','斷牙鼠 礫石象 隘口衛 磐甲象','夜眼鼠 螢斑象 藏林衛 迷途哨兵','盲眼鼠 銅背象 井下重衛 掘礦鼠','金耳鼠 種殼象 掛斗衛 斷索角象'].map(s=>s.split(' '));
export const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
// 東側支路從橫向驛道分岔。末端依區域偏折，避開原有礦點與封箱。
export const vaneNames=['穀倉金穗','雙帆水輪','赤轍車輪','窯火煙帽','隘口石標','螢燈林梢','銅井絞盤','高台金秤'];
export function spur(i,x){
 const t=Math.max(0,Math.min(1,(x-128)/74));
 return 63+([8,22,13,27,18,12,1,19][i]-63)*t*t*(3-2*t)+(i%2?6:-6)*Math.sin(t*Math.PI*2)
}
export const spurGap=(i,x,z)=>x<121||x>210?Infinity:Math.abs(z-spur(i,x));
export function chart(i){
 const area=seas[i], list=[];
 function add(kind,n,x,z,name){list.push({kind,n,x,z,name,id:i+'-'+kind+n})}
 add('port',0,0,149,'糧道驛牌');
 const neighbors=[[3,141],[8,118],[23,122],[6,109],[-5,101],[-7,115],[-23,122],[-5.6,145.6]];
 names[i].split(' ').forEach((name,n)=>add('npc',n,...neighbors[n],name));
 questRows[i].forEach((name,n)=>{list[1+n].job=name});
 const [sx,sz,tx,tz]=[[-50,55,56,-112],[41,58,-69,-103],[-67,51,104,-78],
  [58,54,-46,-108],[-33,70,91,-110],[103,58,-61,-107],[-74,55,34,-119],[40,65,-40,-104]][i];
 add('story',0,sx,sz,area[5]);add('story',1,tx,tz,area[7]);
 add('rune',0,136,48,'舊址拓印');add('letter',0,-133,-16,'哨站信筒');
 for(let n=0;n<23;n++){
  let a=n*2.399963+i*.7;
  const r=[64,187,101,151,210][n%5];
  // 不把物資放進村屋或其他互動點中。
  for(let t=0;t<32;t++,a+=.23){
   const p={x:r*Math.cos(a),z:r*Math.sin(a)};
   if(Math.hypot(p.x,p.z-122)>40&&list.every(q=>distance(q,p)>8))break
  }
  add(n<13?'box':'ore',n<13?n:n-13,Math.round(r*Math.cos(a)),Math.round(r*Math.sin(a)),n<13?'封蠟貨箱':goodsName[(i+n-13)%6])
 }
 for(let n=0;n<12;n++){let a=n*Math.PI/6+.23+i*.061;
  const r=n%2?178:97;
  for(let t=0;t<24;t++,a+=.094){
   const p={x:r*Math.sin(a),z:r*Math.cos(a)};
   if(Math.hypot(p.x,p.z-122)>39&&list.every(q=>distance(q,p)>8))break
  }
  add('foe',n,Math.round(r*Math.sin(a)),Math.round(r*Math.cos(a)),enemyNames[i][n%4])}
 if(i<7)add('chief',i,0,-48,chiefs[i]);
 if(hidden.includes(i))add('chief',7+hidden.indexOf(i),-88,-181,chiefs[7+hidden.indexOf(i)]);
 add('vane',0,202,spur(i,202),'風哨 · '+vaneNames[i]);
 return list
}
export const charts=seas.map((_,i)=>chart(i));
export const routes=charts.map((a,i)=>({n:seas[i][1],x:0,z:149,a:Math.PI,ok:true,sea:i}));
routes.push({n:'銅斗深井・北井口',x:0,z:-148,a:0,sea:6,ok:true});
export function fresh(s={}){
 const a={step:0,end:'',track:'',seen:{},tasks:{},kills:{},stock:{},boxes:{},marks:{},fallen:{}};
 for(const k in a){
  const x=s?.[k];
  if(x!=null&&typeof x===typeof a[k]&&!Array.isArray(x))a[k]=typeof x==='object'?{...x}:x
 }
 a.step=Math.max(0,Math.min(24,Math.floor(a.step)||0));return a
}
export const chiefHP=n=>36000+5200*n;

// 區裡的座標以中央為原點。走過 IN 換成區的座標，走出 OUT 換回整層的座標，兩個數錯開才不會在線上來回跳
export const IN=266,OUT=274;
export const southGate={id:'south-out',x:0,z:175,name:'南門 · 出去是南倉道'};
export const homeGate={id:'south-home',x:0,z:232,name:'外倉南門'};
// 南北兩個口接到外面的路（land.js 的 ways）。to 是沿路走下去的第一站
const exits=[[['東倉道、風車道',1],['南倉道',-1]],[['輪印道',2],['風車道',0]],[['窯煙道',3],['輪印道',1]],[['落石道',4],['窯煙道',2]],[['燈哨道',5],['落石道',3]],[['燈哨道',4],['銅線道',6]],[['銅線道',5],['歸穗道',7]],[null,['歸穗道',6]]];
export function passages(i){
 return [-1,1].filter(s=>exits[i][s<0?0:1]).map(s=>{const [way,to]=exits[i][s<0?0:1];return {
  id:i+'-pass'+s,kind:'pass',x:0,z:s*246,side:s,to,way,
  name:(s<0?'北口':'南口')+' · 出去是'+way
 }})
}

// 五位委託人沿街巡走，補給、鍛造和旅店留在固定攤位。
export function errands(n,t){
 const [a,b]=[[141,137],[118,124],[122,117],[109,115],[101,106]][n];
 const leg=Math.abs(a-b)*1.3,period=2*leg+9;
 const phase=t%period,back=phase>=leg+4;
 const u=Math.min(1,(back?phase-leg-4:phase)/leg);
 const k=u*u*(3-2*u);
 return {z:back?b+(a-b)*k:a+(b-a)*k,speed:6*u*(1-u)/1.3,yaw:(b>a)!==back?0:Math.PI}
}

// 預判迎面路徑，一次相遇只選一次讓路方向，避免左右反覆試探。
export function stroll(m,g,dt){
 const P=g.p.p,V=g.p.v,d=distance(m,P),moving=g.mode==='play'&&dt>0;
 const oldX=m.x,oldZ=m.z,phase=m.phase,shift=m.shift||0,prior=m.sideSpeed||0;
 m.lane??=m.x;m.shift??=0;m.heading??=0;
 if(moving){
  m.wait=d<(m.wait?5.1:4.5);
  const speed=Math.hypot(V.x,V.z),dx=m.x-P.x,dz=m.z-P.z;
  const forward=(dx*V.x+dz*V.z)/(speed||1);
  const cross=(dx*V.z-dz*V.x)/(speed||1);
  if(!m.wait)m.heading=0;
  if(!m.heading&&!m.shift&&speed>.7&&forward>0&&forward<4.5&&Math.abs(cross)<.94){
   // 南北通行時往街邊讓，橫穿時沿街退一步。
   const lateral=Math.abs(V.z)>Math.abs(V.x);
   const axis=lateral?dx:dz;
   const side=Math.abs(axis)>.16?Math.sign(axis):lateral?-Math.sign(m.lane):1;
   m.heading=side*(lateral?1:2)
  }
  const delta=(m.heading?1.15:0)-m.shift;
  // 短距側步先加速再收腳。正面避讓須在玩家抵達前讓出一個身位。
  const target=Math.min(2.65,Math.sqrt(52*Math.abs(delta)));
  m.sideSpeed=Math.min(target,prior+dt*26);
  m.shift+=Math.sign(delta)*Math.min(Math.abs(delta),dt*m.sideSpeed);
  if(!m.wait&&m.shift===0&&shift===0)m.phase+=dt
 }
 const pose=errands(m.n,m.phase);
 if(moving){
  // 收步時仍沿原方向回到路線。
  if(m.heading)m.axis=m.heading;
  const x=m.lane+(Math.abs(m.axis)===1?m.axis*m.shift:0);
  const z=pose.z+(Math.abs(m.axis)===2?m.axis*m.shift/2:0);
  const q={x,z};
  m.block.on=false;
  try{g.env.col.resolve(q,.39,g.env.floorY(x,z))}finally{m.block.on=true}
  if(!(g.crossing&&yieldsTo(g.crossing,m,x,z))&&Math.hypot(q.x-x,q.z-z)<.001&&distance(q,P)>.78&&(!g.ally.on||distance(q,g.ally.p)>.78)){
   m.x=m.block.x=x;m.z=m.block.z=z
  }else{
   m.shift=shift;m.phase=phase;m.sideSpeed=0;
  }
 }
 const speed=dt?Math.hypot(m.x-oldX,m.z-oldZ)/dt:0;
 return {speed,yaw:speed>.12?Math.atan2(m.x-oldX,m.z-oldZ):m.wait?Math.atan2(P.x-m.x,P.z-m.z):pose.yaw}
}
