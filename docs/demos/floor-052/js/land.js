// 整層的地：主城外面的黑麥高原、連接主城和八區的路、村子和路站。高度、路和地名只算在這裡，畫面、碰撞、地圖和文件都讀同一份。
// 座標用主城的遊戲座標（x 東、z 南，公尺）。計畫座標：東 = x − 800，北 = −906 − z。樓層圓心在 (800, −906)。
import {clamp,lerp,smooth,noise,fbm,hash2} from './util.js';
import {rawH,gz,gw} from './world.js';
import {terrain,gapAt} from './basin.js';
export const FLOOR_R=2450,WALK_R=2415,MID={x:798.75,z:-907.5},CORE={x:0,z:-10,r:384},REACH_R=270,RING=292;
// 八區的圓心和標高。每一區都保留自己的方向，南北兩個口接外面的路
export const regions=[[800,744,12],[1750,60,30],[2350,-950,24],[1900,-2000,34],[750,-2550,56],[-450,-2200,32],[-950,-1150,22],[150,-1000,44]].map(([x,z,y],i)=>({i,x,z,y}));
export const plan=(x,z)=>[Math.round(x-800),Math.round(-906-z)];
const byI=i=>regions[i];
export const edgeOf=(x,z)=>Math.hypot(x-CORE.x,z-CORE.z),fromMid=(x,z)=>Math.hypot(x-800,z+906);
export const outside=(x,z)=>edgeOf(x,z)>CORE.r;
const ridge=(x,z)=>{let s=0,a=.58,f=1;for(let i=0;i<5;i++){s+=a*Math.pow(1-Math.abs(2*noise(x*f+11.3*i,z*f-7.1*i)-1),1.35);f*=2.05;a*=.43}return s};
// ── 峽谷 ──  穿過主城的那條谷往兩頭延伸：往西一路到樓層邊，往東越來越淺，變成一條乾溪
export const deep=x=>1-smooth(620,1380,x);
export const RIVER=-31,SPRING=880;
export const gully=(x,z)=>Math.abs(z-gz(x))-gw(x)*lerp(.28,1,deep(x));
function cut(h,x,z){
 if(x>1480||Math.abs(z-24)>90)return h;const k=deep(x),d=gully(x,z)+(noise(x*.07+3,z*.07)-.5)*7*k;if(d>3)return h;
 const t=smooth(1.6,-6.6,d)*(1-smooth(1300,1470,x)),bot=lerp(h-4,-52+12*noise(x*.04,z*.04),k);return lerp(h,Math.min(h,bot),t)
}
// ── 高原 ──  大起伏加小起伏，田修成一階一階；北邊和落石隘口旁邊是石頭地
export const stony=(x,z)=>Math.max(smooth(820,380,Math.hypot(x-750,z+2550)),.9*smooth(640,360,Math.hypot(x+950,z+1150))*noise(x*.01,z*.01),smooth(.60,.74,fbm(x*.0016+40,z*.0016+17,3))*.85);
export function plain(x,z){
 let h=18+46*(fbm(x*.0012+3,z*.0012+8,4)-.5)+14*smooth(-1100,-2900,z);
 for(const q of regions){const d=Math.hypot(x-q.x,z-q.z);if(d<780)h=lerp(h,q.y+13,1-smooth(280,780,d))}
 const r=stony(x,z);if(r<.96){const s=h/3.4,f=s-Math.floor(s);h=lerp((Math.floor(s)+smooth(.60,1,f))*3.4,h,r*.8+.15)}
 if(r>.02)h+=r*(26*Math.pow(ridge(x*.0062+13,z*.0062+2),1.35)-6);
 return h+2.2*(fbm(x*.021+2,z*.021+5,2)-.5)
}
// ── 路 ──  兩端寫到各區的南北口，路口共用同一點
export const ways=[
 {id:'south',zh:'南倉道',en:'South Granary Road',from:'懸穀城南門',to:'金穗外倉',p:[[0,167],[-.6,173.5],[-4.6,177.7],[-8,182],[-8.6,191],[-5.5,208],[0,232],[3,300],[6,372],[24,470],[70,580],[150,710],[260,850],[420,1000],[600,1110],[730,1140],[795,1118],[800,1044]]},
 {id:'east',zh:'東倉道',en:'East Granary Road',from:'東廢倉',to:'金穗外倉',p:[[132,96],[200,106],[290,114],[380,122],[480,156],[590,230],[690,300],[780,360],[800,400],[800,444]]},
 {id:'mill',zh:'風車道',en:'Windmill Road',from:'金穗外倉',to:'雙翼風丘',p:[[780,360],[910,300],[1060,270],[1240,300],[1420,400],[1560,472],[1690,474],[1748,428],[1750,360]]},
 {id:'wheel',zh:'輪印道',en:'Wheelprint Road',from:'雙翼風丘',to:'赤轍驛道',p:[[1750,-240],[1752,-305],[1785,-400],[1900,-490],[2080,-524],[2240,-530],[2335,-570],[2350,-650]]},
 {id:'kiln',zh:'窯煙道',en:'Kilnsmoke Road',from:'赤轍驛道',to:'煙瓦舊窯',p:[[2350,-1250],[2350,-1315],[2315,-1420],[2210,-1510],[2060,-1565],[1950,-1595],[1902,-1645],[1900,-1700]]},
 {id:'rock',zh:'落石道',en:'Rockfall Road',from:'煙瓦舊窯',to:'落石隘口',p:[[1900,-2300],[1896,-2365],[1835,-2460],[1690,-2520],[1500,-2500],[1300,-2365],[1120,-2215],[950,-2135],[812,-2130],[752,-2185],[750,-2250]]},
 {id:'lamp',zh:'燈哨道',en:'Lampwatch Road',from:'落石隘口',to:'螢麥林場',p:[[750,-2850],[746,-2915],[680,-3000],[540,-3030],[330,-2972],[100,-2870],[-120,-2765],[-300,-2675],[-415,-2625],[-450,-2568],[-450,-2500]]},
 {id:'copper',zh:'銅線道',en:'Copper Line',from:'螢麥林場',to:'銅斗深井',p:[[-450,-1900],[-452,-1835],[-510,-1735],[-640,-1650],[-800,-1595],[-915,-1560],[-949,-1510],[-950,-1450]]},
 {id:'crown',zh:'歸穗道',en:'Harvest Home Road',from:'銅斗深井',to:'歸穗高台',p:[[-950,-850],[-946,-785],[-895,-690],[-760,-620],[-540,-580],[-320,-598],[-120,-625],[30,-620],[128,-645],[150,-700]]},
 {id:'north',zh:'塔背道',en:'Towerback Road',from:'司秤塔',to:'歸穗道',p:[[0,-112],[50,-128],[66,-190],[50,-262],[36,-330],[20,-400],[-30,-500],[-120,-625]]},
 {id:'west',zh:'落水道',en:'Tailwater Road',from:'風篩場',to:'歸穗道',p:[[-150,104],[-230,114],[-310,114],[-390,110],[-520,122],[-680,172],[-840,190],[-1000,160],[-1120,104],[-1182,30],[-1196,-70],[-1160,-250],[-1095,-440],[-1005,-600],[-895,-690]]},
 {id:'pivot',zh:'秤桿道',en:'Beam Road',from:'歸穗高台',to:'秤心集',p:[[30,-620],[150,-610],[290,-640],[420,-700],[560,-770],[690,-850],[800,-906]]},
 {id:'spoke',zh:'東輻道',en:'East Spoke',from:'秤心集',to:'輪印道',p:[[800,-906],[960,-880],[1140,-800],[1330,-700],[1520,-585],[1680,-470],[1785,-400]]},
 {id:'shaft',zh:'北輻道',en:'North Spoke',from:'秤心集',to:'落石道',p:[[800,-906],[830,-1060],[800,-1240],[730,-1420],[740,-1600],[820,-1780],[850,-1950],[835,-2070],[812,-2130]]},
 {id:'sunring',zh:'晒穀道',en:'Sunward Road',from:'金穗外倉',to:'風車道',p:[[730,1140],[860,1190],[1030,1180],[1220,1070],[1390,900],[1510,720],[1556,590],[1560,472]]},
 {id:'duskring',zh:'鴉巢道',en:'Crowtree Road',from:'南倉道',to:'落水道',p:[[150,710],[-20,750],[-230,750],[-430,690],[-590,560],[-680,400],[-702,280],[-680,172]]}
];
// 每一區開了哪幾個口
export const gates=i=>i===7?[1]:[-1,1];
// ── 村子 ──  路邊八個小村，各有自己的店和住戶
export const hamlets=[
 {id:'h0',x:260,z:850,zh:'半斗村',en:'Halfhopper'},
 {id:'h1',x:1060,z:270,zh:'水尺灣',en:'Gauge Bend'},
 {id:'h2',x:2210,z:-1510,zh:'空輪集',en:'Idlewheel'},
 {id:'h3',x:1500,z:-2500,zh:'石臼坪',en:'Mortar Flat'},
 {id:'h4',x:100,z:-2870,zh:'熄燈坡',en:'Lamp-Out Hill'},
 {id:'h5',x:-640,z:-1650,zh:'銅鈴寮',en:'Bell Shed'},
 {id:'h6',x:800,z:-906,zh:'秤心集',en:'The Pivot'},
 {id:'h7',x:-1000,z:160,zh:'落水口',en:'Tailwater'}
];
export const VILLAGE=46;
// ── 路站 ──  十六處歇腳的地方，各有一件只有那裡有的東西
export const stops=[
 {id:'w1',x:70,z:580,zh:'城影石',en:'The City’s Shadow',kind:'shade',gift:['awn',2],text:['石面上一條一條的刻線，是懸穀城的影子在立秋、冬至走到的地方。','最外面那條是新的。城裡又多吊了一只斗。']},
 {id:'w2',x:590,z:230,zh:'空秤亭',en:'The Empty Scale',kind:'scale',gift:['iron',2],text:['亭子中央一座秤，兩邊都沒有斗，秤桿卻是平的。','柱子上寫：路過請用手按一下。太久沒人按，它會忘記怎麼動。']},
 {id:'w3',x:1420,z:400,zh:'斷帆架',en:'Torn Sail Rack',kind:'sail',gift:['gum',2],text:['架上晾著一面補過十一次的帆。','第十二塊布已經剪好，別在角落，等風停。']},
 {id:'w4',x:1900,z:-490,zh:'輪轂塚',en:'Hub Cairn',kind:'hub',gift:['iron',3],text:['壞掉的輪轂疊成一座小塔，每只都刻著車主的名字。','最底下那只沒有名字，刻的是一頭騾子。']},
 {id:'w5',x:1835,z:-2460,zh:'晾磚場',en:'The Drying Yard',kind:'brick',gift:['ore',2],text:['還沒燒的磚排在草蓆上，有貓腳印，也有小孩的手印。','燒磚的人說印子不抹掉。哪塊是誰的，蓋好房子就找得到。']},
 {id:'w6',x:950,z:-2135,zh:'聽石台',en:'Listening Stones',kind:'listen',gift:['ore',3],text:['三塊石頭靠在一起，耳朵貼上去聽得到隘口那邊的動靜。','聽見一聲就等，聽見三聲就走。這是養路的人教的。']},
 {id:'w7',x:540,z:-3030,zh:'北緣望台',en:'North Rim Watch',kind:'watch',gift:['awn',3],text:['站在這裡，腳下的高原走到頭了，再過去是空的。','欄杆上掛著一排小秤砣，是來看過一眼的人留下的，據說掛了就不會往外飄。']},
 {id:'w8',x:-300,z:-2675,zh:'第七盞燈',en:'The Seventh Lamp',kind:'lamp',gift:['gum',3],text:['燈罩上刻著「七」。往林子裡再看，還有一點光，沒有編號。','燈油是滿的。今天有人來過。']},
 {id:'w9',x:-540,z:-580,zh:'回程斗',en:'The Return Bucket',kind:'bucket',gift:['ore',3],text:['一只礦斗倒扣在路邊，底下有人鋪了乾草當床。','斗底寫著：空的時候也要有用。']},
 {id:'w10',x:-30,z:-500,zh:'塔影田',en:'Tower-Shadow Field',kind:'field',gift:['awn',2],text:['司秤塔的影子每天掃過這塊田一次，掃過的麥比別處矮半截。','田主沒有搬。他說矮的麥稈硬，風吹不倒。']},
 {id:'w11',x:560,z:-770,zh:'棘爪石',en:'The Pawl Stone',kind:'pawl',gift:['iron',2],text:['一整塊石頭鑿成棘爪的樣子，缺口朝著秤心集。','老人說整層樓是一座秤，這塊石頭卡著，樓才沒有轉。沒有人敢去搖它。']},
 {id:'w12',x:1330,z:-700,zh:'打穀圈',en:'The Threshing Ring',kind:'ring',gift:['awn',3],text:['地上一圈圈踩出來的凹痕，是牲口拉著石滾走的。','中間留了一小塊沒踩過的草。問過的人都說：那是給看不見的那一位站的。']},
 {id:'w13',x:730,z:-1420,zh:'借糧碑',en:'The Loan Stone',kind:'loan',gift:['tooth',3],text:['碑上刻著哪一年、哪一村、借了幾斗。還清的，名字旁邊鑿一個洞。','洞裡都塞著麥子，鳥會來吃。沒還的那幾行也有人塞。']},
 {id:'w14',x:-1182,z:30,zh:'糧堤',en:'The Grain Weir',kind:'weir',gift:['gum',2],text:['糧袋裝土，一層一層疊過峽谷，底下留了涵洞給水走。','守堤的人在袋子上編號。編到三千多號，後面的字讓青苔蓋住了。']},
 {id:'w15',x:-430,z:690,zh:'鴉巢樹',en:'The Crow Tree',kind:'crow',gift:['tooth',2],text:['枯樹上十幾個巢，每個都墊著一小撮金穗。','樹下的牌子寫：牠們偷的，帳房已經記過了，不用追。']},
 {id:'w16',x:1220,z:1070,zh:'南緣晒場',en:'Sunward Floor',kind:'sun',gift:['awn',3],text:['整層樓曬得到最久太陽的地方，穀子攤開像一張毯子。','翻穀的人倒著走，才不會踩到自己翻好的那一邊。']}
];
// ── 高原上的地方 ──  離路不遠、沒有人住的十二處。不是安全圈，走近會報出名字。more 是某件事發生以後多出來的一句
export const sights=[
 {id:'s1',x:-150,z:810,zh:'一斗田',en:'One-Hopper Field',kind:'plot',text:['一塊剛好收得到一斗麥的田，四個角立著石頭。','村裡的小孩學算數都來這裡。種一年，算一次。'],more:[f=>f.half===true,'今年田角多插了一支木牌，寫著：「一斗，足。」']},
 {id:'s2',x:1530,z:790,zh:'秤砣井',en:'The Weight Well',kind:'well',text:['井邊沒有水桶，掛著一只秤砣。放下去聽聲音，就知道水有多深。','井欄被繩子磨出一排槽，最深的那道放得進一整隻手。'],more:[f=>f.spring==='flow','砣放下去，比上次早響了一拍。水高了。']},
 {id:'s3',x:1810,z:410,zh:'等風的磨坊',en:'The Becalmed Mill',kind:'mill',text:['蓋在窪地裡的小風車，葉片轉不動。蓋的人說，那一年的風是往這邊吹的。','門板上有人刻了三個字：再等等。'],more:[f=>f.gust,'風來了。葉片動了一下，又停住。']},
 {id:'s4',x:1590,z:-490,zh:'沒有河的橋墩',en:'Piers Without a River',kind:'piers',text:['兩座橋墩面對面站著，中間沒有橋，也沒有河。','車夫說，圖是先畫好的，河後來沒有來。']},
 {id:'s5',x:-990,z:-1510,zh:'鞋底坡',en:'Boot-Sole Slope',kind:'soles',text:['坡上插滿木樁，一樁釘一只磨穿的鞋底。','走滿一千趟的人，來這裡換一雙新的，舊的留下來看路。'],more:[f=>f.shaft==='seal','最旁邊多了三雙礦靴，鞋帶綁在一起。']},
 {id:'s6',x:-550,z:170,zh:'朝外的椅子',en:'Chairs Facing Out',kind:'chairs',text:['七張椅子圍成一圈，全部面朝外。','收割那幾天，累的人坐在這裡看還沒割的那邊。看一看，就站起來了。'],more:[f=>f.sheaf==='mice','有一張椅子轉了過來，面朝裡面。']},
 {id:'s7',x:1090,z:-870,zh:'校平池',en:'The Level Pool',kind:'pool',text:['秤匠拿來校水平的淺池，池邊嵌著一圈銅線。','沒有風的時候，天上的鋼骨照在裡面是直的。']},
 {id:'s8',x:2390,z:-1310,zh:'晾話繩',en:'The Talking Line',kind:'line',text:['兩根桿子拉一條繩，夾在上面的不是衣服，是木片。','不好當面講的話，寫在木片上晾著，乾了就算說過了。'],more:[f=>f.twins,'新夾上去的是一小塊黃布，上面沒有寫字。']},
 {id:'s9',x:870,z:-1170,zh:'露出來的鋼骨',en:'The Bare Rib',kind:'rib',text:['麥田中間露出一截鋼骨，鏽成跟泥土一樣的顏色。','耳朵貼上去，很遠的地方有滴答聲，跟城裡的棘爪同一個拍子。'],more:[f=>f.pawl,'滴答聲慢了一點點。你數了兩遍，是真的慢了。']},
 {id:'s10',x:270,z:-570,zh:'種子牆',en:'The Seed Wall',kind:'seeds',text:['土牆裡砌著一格一格的小抽屜，每格放一種麥。','有三格貼著封條，寫著：今年不開。'],more:[f=>f.end==='seed','三張封條都撕了。抽屜是空的，裡面放著一張收條。']},
 {id:'s11',x:-670,z:530,zh:'近路石',en:'The Shortcut Stone',kind:'fork',text:['石頭上刻著兩個箭頭，一左一右，都寫著「近路」。','往左的人說往右的繞遠了。往右的人也這麼說。']},
 {id:'s12',x:-1110,z:-510,zh:'冷灶',en:'The Cold Hearth',kind:'hearth',text:['塌了一半的屋子，只剩一口灶。灶是冷的，可是上面沒有灰塵。','路過的人都會替它擦一下。'],more:[f=>f.stove,'灶口放著一小把新柴，用麻繩綁好。沒有人點。']}
];
const cell=96,near=170,grid=new Map();let segs=[],lines=[],ready=false;
const smoothLine=P=>{const out=[];for(let i=0;i<P.length-1;i++){const a=P[i-1]||P[i],b=P[i],c=P[i+1],d=P[i+2]||c,n=Math.max(1,Math.round(Math.hypot(c[0]-b[0],c[1]-b[1])/20));for(let k=0;k<n;k++){const t=k/n,t2=t*t,t3=t2*t,f=j=>.5*(2*b[j]+(c[j]-a[j])*t+(2*a[j]-5*b[j]+4*c[j]-d[j])*t2+(3*b[j]-a[j]-3*c[j]+d[j])*t3);out.push([f(0),f(1)])}}out.push(P[P.length-1]);return out};
const gateY=(x,z)=>{for(const q of regions)if(Math.abs(x-q.x)<2&&Math.abs(Math.abs(z-q.z)-300)<2)return q.y;return null};
const cityH=(x,z)=>rawH(x,z,true);
// 路面高度：兩端接好，中間把坡度磨到走得動。路口那一點先算過的為準
export function prepare(){
 if(ready)return;ready=true;const known=new Map(),key=(x,z)=>Math.round(x)+','+Math.round(z),base=(x,z)=>{const e=edgeOf(x,z);return e<392?cityH(x,z):lerp(cityH(x,z),plain(x,z),smooth(392,600,e))};
 for(const w of ways){
  const L=smoothLine(w.p),want=L.map(([x,z])=>base(x,z)),fix=L.map(([x,z],i)=>gateY(x,z)??(edgeOf(x,z)<366?want[i]:known.get(key(x,z))??null));
  let y=want.slice();for(let n=0;n<220;n++){const q=y.slice();for(let i=0;i<y.length;i++)y[i]=fix[i]??(i===0||i===y.length-1?want[i]:(q[i-1]+q[i+1])*.49+want[i]*.02)}
  L.forEach(([x,z],i)=>{const k=key(x,z);if(!known.has(k))known.set(k,y[i])});
  const line=L.map(([x,z],i)=>[x,y[i],z]);lines.push({way:w,line});
  for(let i=0;i<line.length-1;i++){const s=[...line[i],...line[i+1],w];segs.push(s);const a=Math.floor((Math.min(s[0],s[3])-near)/cell),b=Math.floor((Math.max(s[0],s[3])+near)/cell),c=Math.floor((Math.min(s[2],s[5])-near)/cell),d=Math.floor((Math.max(s[2],s[5])+near)/cell);for(let u=a;u<=b;u++)for(let v=c;v<=d;v++){const k=(u+900)*4096+v+900;grid.has(k)?grid.get(k).push(s):grid.set(k,[s])}}
 }
 // 路站蓋在路邊，地先整平；門口永遠朝著路
 for(const s of stops){const q=road(s.x,s.z);s.y=q.y;const nx=q.az,nz=-q.ax,sd=s.side||1;s.a=Math.atan2(-nx*sd,-nz*sd);s.bx=s.x+nx*sd*11;s.bz=s.z+nz*sd*11}
 for(const h of hamlets){const q=road(h.x,h.z);h.y=q.y;h.a=Math.atan2(q.ax,q.az)}
 // 高原上的地方：地整平一小塊，正面朝著最近的路
 const at=sights.map(s=>landH(s.x,s.z));sights.forEach((s,i)=>{s.y=at[i];let b=null,d=1e9;for(const {line} of lines)for(const [x,,z] of line){const e=Math.hypot(x-s.x,z-s.z);if(e<d){d=e;b=[x,z]}}s.a=Math.atan2(b[0]-s.x,b[1]-s.z)})
}
export const fromStop=(s,x,z)=>{const c=Math.cos(s.a),n=Math.sin(s.a);return [s.bx+x*c+z*n,s.bz-x*n+z*c]};
export const fromSight=(s,x,z)=>{const c=Math.cos(s.a),n=Math.sin(s.a);return [s.x+x*c+z*n,s.z-x*n+z*c]};
export const fromHamlet=(h,x,z)=>{const c=Math.cos(h.a),n=Math.sin(h.a);return [h.x+x*c+z*n,h.z-x*n+z*c]};
export const roads=()=>{prepare();return lines};
// 離最近的路多遠、那裡的路面多高
const hit={d:1e9,y:0,way:null,x:0,z:0,ax:0,az:1};
export function road(x,z){
 prepare();hit.d=1e9;hit.way=null;const L=grid.get((Math.floor(x/cell)+900)*4096+Math.floor(z/cell)+900);if(!L)return hit;
 let b=1e18;for(const s of L){const dx=s[3]-s[0],dz=s[5]-s[2],q=dx*dx+dz*dz||1,t=clamp(((x-s[0])*dx+(z-s[2])*dz)/q),a=s[0]+dx*t-x,c=s[2]+dz*t-z,d=a*a+c*c;if(d<b){b=d;hit.y=s[1]+(s[4]-s[1])*t;hit.way=s[6];hit.x=x+a;hit.z=z+c;const l=Math.sqrt(q);hit.ax=dx/l;hit.az=dz/l}}
 hit.d=Math.sqrt(b);return hit
}
export function carve(h,x,z,soft=1){const q=road(x,z);if(q.d>near)return h;const w=13+Math.min(140,Math.abs(h-q.y)*1.05),k=(1-smooth(4.6,4.6+w,q.d))*soft;return k>0?lerp(h,q.y,k):h}
export const regionAt=(x,z,r=REACH_R)=>regions.find(q=>Math.hypot(x-q.x,z-q.z)<r)||null;
export const nearest=(x,z)=>{let b=null,d=1e9;for(const q of regions){const e=Math.hypot(x-q.x,z-q.z);if(e<d){d=e;b=q}}return {q:b,d}};
// 走得到的地面高度（主城以外）
export function landH(x,z){
 prepare();const e=edgeOf(x,z),{q,d}=nearest(x,z);if(d<REACH_R)return q.y+terrain(q.i,x-q.x,z-q.z);
 let h=cut(plain(x,z),x,z);if(e<600)h=lerp(cityH(x,z),h,smooth(392,600,e));
 if(d<340){const k=d/REACH_R;h=lerp(q.y+terrain(q.i,(x-q.x)/k,(z-q.z)/k),h,smooth(REACH_R,340,d))}
 h=carve(h,x,z,e<366?0:smooth(366,392,e));
 for(const s of stops){const dx=x-s.bx,dz=z-s.bz,t=Math.hypot(dx,dz);if(t<36)h=lerp(h,s.y,1-smooth(13,34,t))}
 for(const s of hamlets){const t=Math.hypot(x-s.x,z-s.z);if(t<VILLAGE+44)h=lerp(h,s.y,1-smooth(VILLAGE,VILLAGE+44,t))}
 for(const s of sights){if(s.y===undefined)break;const t=Math.hypot(x-s.x,z-s.z);if(t<22)h=lerp(h,s.y,1-smooth(7,22,t))}
 // 區口的橋底下是一道乾溝
 if(d<330){const u=Math.abs(x-q.x),v=Math.abs(z-q.z);if(u<84&&v>266&&gates(q.i).includes(Math.sign(z-q.z)))h-=13*smooth(270,275,v)*(1-smooth(294.5,299.5,v))*(1-smooth(46,84,u))}
 const f=fromMid(x,z);if(f>2300)h+=smooth(2330,2430,f)*(10+20*noise(x*.006,z*.006));
 return h
}
// 區口的橋面：土溝上面那一段，兩邊共用
export const deckY=(x,z)=>{for(const q of regions){const u=Math.abs(x-q.x);if(u<4.1){const v=Math.abs(z-q.z);if(v>264&&v<301.5&&gates(q.i).includes(Math.sign(z-q.z)))return q.y}}return null};
// 碰撞用跟近處地形同一張網格，腳才會踩在畫面上
export const STEP=3.75;
const C=new Map(),key=(i,j)=>(i+2048)*8192+j+2048;
const lattice=(i,j)=>{const k=key(i,j);let h=C.get(k);if(h===undefined){if(C.size>60000)C.clear();C.set(k,h=landH(i*STEP,j*STEP))}return h};
export function groundY(x,z){const u=x/STEP,v=z/STEP,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,p=lattice(i,j),q=lattice(i+1,j),r=lattice(i,j+1),s=lattice(i+1,j+1);return a+b<=1?p+(q-p)*a+(r-p)*b:s+(r-s)*(1-a)+(q-s)*(1-b)}
export const standY=(x,z)=>{const d=deckY(x,z),g=groundY(x,z);return d==null?g:Math.max(d,g)};
export const slopeAt=(x,z)=>deckY(x,z)!=null?0:Math.hypot(groundY(x+1.2,z)-groundY(x-1.2,z),groundY(x,z+1.2)-groundY(x,z-1.2))/2.4;
// 走到哪裡停下：樓層邊緣、各區的岩圈；區口的橋兩側有欄杆
export function fence(p){
 const f=fromMid(p.x,p.z);if(f>WALK_R){const k=WALK_R/f;p.x=800+(p.x-800)*k;p.z=-906+(p.z+906)*k}
 const {q,d}=nearest(p.x,p.z);if(d>304)return;const u=p.x-q.x,v=p.z-q.z,w=Math.abs(v);
 if(Math.abs(u)<12&&w>252&&gates(q.i).includes(Math.sign(v))){if(w<301){const m=3.25+Math.max(0,262-w)*.48;p.x=q.x+clamp(u,-m,m)}return}
 if(d<RING){p.x=q.x+u*RING/(d||1);p.z=q.z+v*RING/(d||1)}
}
// 麥田：跟主城同一條公式，越過城界不會斷
export function ryeL(x,z){
 if(gully(x,z)<5)return 0;const g=smooth(.50,.62,fbm(x*.014+21,z*.014+5,3)),r=road(x,z).d;if(r<4)return 0;
 for(const h of hamlets)if(Math.hypot(x-h.x,z-h.z)<VILLAGE+6)return 0;for(const s of stops)if(Math.hypot(x-s.bx,z-s.bz)<17)return 0;for(const s of sights)if(Math.hypot(x-s.x,z-s.z)<6.5)return 0;
 return g*smooth(3.5,7,r)*(1-stony(x,z))
}
// ── 散佈 ──  一格 22 公尺，樹、石頭、麥堆都由座標決定，走回來還在原地
export const CELL=22;
const clear=(x,z,m)=>!regions.some(q=>Math.hypot(x-q.x,z-q.z)<304+m)&&!stops.some(s=>Math.hypot(x-s.bx,z-s.bz)<15+m)&&!hamlets.some(h=>Math.hypot(x-h.x,z-h.z)<VILLAGE+m)&&!sights.some(s=>Math.hypot(x-s.x,z-s.z)<9+m*.4);
export function dress(i,j,out){
 const cx=(i+.5)*CELL,cz=(j+.5)*CELL;if(fromMid(cx,cz)>2405)return out;
 const wood=fbm(cx*.0046+31,cz*.0046+12,3),rough=stony(cx,cz),h=hash2(i*3+7,j*5+1),n=(h<.55?1:0)+(wood>.56?2:0)+(rough>.4?1:0);
 for(let k=0;k<n;k++){
  const x=cx+(hash2(i+k*17+500,j+503)-.5)*CELL,z=cz+(hash2(i+505,j+k*13+500)-.5)*CELL,r=road(x,z).d;
  if(edgeOf(x,z)<372||r<7.5||gully(x,z)<9||!clear(x,z,0)||slopeAt(x,z)>.8)continue;
  const t=hash2(i+k*3+91,j*7+k+40);
  if(t<rough*.8||t>.9)out.rocks.push([x,groundY(x,z),z,.5+2.4*Math.pow(hash2(i+k+4,j+9),2.2)*(rough>.5?1.5:1),hash2(j+9,i+k)*6.28]);
  else if(wood>.52||t<.34)out.trees.push([x,groundY(x,z)-.15,z,.75+.6*hash2(i+k+2,j+77),hash2(j+k,i+3)*40,hash2(i+21,j+k)]);
  else if(ryeL(x,z)>.1&&t>.62)out.ricks.push([x,groundY(x,z),z,.9+.5*hash2(i+k,j+12),hash2(j+1,i+k)*6.28])
 }
 return out
}
// 野外的怪和採集點：大格子各抽一次，路邊、村子和路站旁邊不放
export const PACK=150;
const wild=(x,z,m)=>fromMid(x,z)<2330&&edgeOf(x,z)>470&&road(x,z).d>m&&gully(x,z)>14&&clear(x,z,46)&&slopeAt(x,z)<.6;
const KINDS=[['moth','rat','straw'],['moth','snail','rope'],['straw','weevil','rope'],['toad','weevil','guard'],['toad','snail','weevil'],['moth','crow','rope'],['toad','rope','guard'],['crow','straw','moth']];
export function packAt(i,j){
 const h=hash2(i*11+303,j*7+505);if(h>.42)return null;const x=(i+.2+.6*hash2(i+60,j+31))*PACK,z=(j+.2+.6*hash2(i+31,j+60))*PACK;if(!wild(x,z,20))return null;
 const q=nearest(x,z).q.i,t=KINDS[q][Math.floor(hash2(i+77,j+78)*3)];
 return {id:'p'+i+'_'+j,x,z,n:['guard','toad','straw'].includes(t)?1+(h<.12):h<.14?3:2,t,q}
}
const ORE=[['awn','tooth'],['gum','awn'],['iron','shell'],['ore','iron'],['ore','shell'],['gum','tooth'],['ore','iron'],['awn','gum']];
export function oreAt(i,j){
 const h=hash2(i*5+141,j*3+217);if(h>.34)return null;const x=(i+.2+.6*hash2(i+9,j+90))*PACK,z=(j+.2+.6*hash2(i+90,j+9))*PACK;if(!wild(x,z,9))return null;
 return {id:'o'+i+'_'+j,x,z,m:ORE[nearest(x,z).q.i][Math.floor(h*100)%2]}
}
