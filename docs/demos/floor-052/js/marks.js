// 故事留在地上的東西：選過的結局，走回去看得到。只擺模型，不擋路，也不改地形。
// at 用 stories.js 的現場座標，dx、dz 往旁邊挪一點，免得疊在互動點上。走近了才蓋，同一時間最多兩三處。
import * as T from 'three';
import {Kit,mat4 as M,heapGeo,sackGeo} from './build.js';
import {lantern} from './city.js';
import {sheaf} from './street.js';
import {spots} from './stories.js';
import {regions,standY,hamlets,fromHamlet} from './land.js';
import {plots} from './hamlets.js';
import {TAU} from './util.js';
const oak='#6f5640',pale='#a08a6c',iron='#777a82',brass='#c9a24e',red='#a5382c',cream='#e6d9bd',ink='#3a2c1c';
const post=(k,w=1,h=1.25)=>{k.box('wood',.1,h,.1,M(0,h/2,0),oak);k.box('boards',w,.46,.06,M(0,h,.06),pale)};
const post2=k=>{k.box('wood',.07,.95,.07,M(-.95,.47,.25),oak);k.box('boards',.56,.3,.05,M(-.95,.9,.29),pale);for(let i=0;i<3;i++)k.box('plain',.36-i*.07,.022,.012,M(-.95,.98-i*.07,.322),ink)};
const script=(k,n,y,w=.5)=>{for(let i=0;i<n;i++)k.box('plain',w*(1-i%2*.3),.03,.012,M(0,y-i*.09,.10),ink)};
const table=k=>{k.box('boards',1.5,.07,.8,M(0,.78,0),pale);for(const a of [-.62,.62])for(const b of [-.3,.3])k.box('wood',.08,.76,.08,M(a,.38,b),oak)};
const flag=(k,c)=>{k.box('wood',.1,4.4,.1,M(0,2.2,0),oak);k.box('cloth',1.3,.82,.03,M(.72,3.85,0,0,0,-.05),c);k.box('cloth',.4,.3,.032,M(.5,3.72,0,0,0,-.05),cream)};
const on=(id,f)=>g=>{const e=g.tales.end(id);return !!e&&f(e[2],g.tales.s[id].v)};
const yet=id=>g=>!g.tales.done(id),always=()=>true;
// 故事還沒做完時，現場本來就有的東西
export const scenes=[
 {id:'s-cat',at:'cat',zone:0,dx:1.5,dz:.4,when:yet('cat'),b:k=>{k.cyl('brass',.17,.1,.09,M(0,.05,0),brass,12);for(let i=0;i<3;i++)k.box('boards',.8,.7,.7,M(1.1+i%2*.85,.35+Math.floor(i/2)*.7,-.9,0,i*.12),i%2?pale:oak);for(let i=0;i<8;i++)for(const q of [0,1])k.box('plain',.05,.008,.1,M(1.2+i*.34,.012,.5+q*.14,0,1.45),'#6b5a44')}},
 {id:'s-kittens',at:'kittens',zone:0,dx:1.2,dz:.5,when:always,b:k=>{k.add('grain',heapGeo(1,.42,3,14,5),M(0,.02,0),'#d6b066');for(let i=0;i<6;i++){const r=i?.08:.19,x=i?-.16+i*.1:.1,z=i?.34+i%2*.07:.06;k.add('plain',new T.SphereGeometry(r,9,6).scale(1.5,.8,1),M(x,.34+(i?0:.06),z,0,i*.5),['#8a8178','#c9a36a','#6b5a4c','#d8cdbb','#8a8178','#4a4038'][i]);k.add('plain',new T.SphereGeometry(r*.6,8,6),M(x+r*1.5,.38+(i?0:.08),z,0),['#8a8178','#c9a36a','#6b5a4c','#d8cdbb','#8a8178','#4a4038'][i])}}},
 {id:'s-flagN',at:'flagN',zone:1,dx:1.2,dz:.6,when:yet('twins'),b:k=>flag(k,'#d9b23c')},
 {id:'s-flagS',at:'flagS',zone:1,dx:1.2,dz:.6,when:yet('twins'),b:k=>flag(k,'#d9b23c')},
 {id:'s-jar',at:'jar',zone:2,dx:.6,dz:-.9,when:always,b:k=>{k.cyl('glass',.34,.3,.7,M(0,.55,0),'#a9bfc4',14);k.cyl('brass',.3,.27,.36,M(0,.4,0),brass,14);k.cyl('wood',.5,.5,.2,M(0,.1,0),oak,12);k.box('cloth',.2,.14,.01,M(0,.62,.345),cream)}},
 {id:'s-wall',at:'blank',zone:3,dx:0,dz:-1.5,when:always,b:k=>{for(let j=0;j<9;j++)for(let i=0;i<9;i++){const x=-2.16+i*.54+(j%2)*.27;if(j===1&&i===5)continue;k.box('brick',.5,.2,.3,M(x,.12+j*.215,0),(i*3+j)%4?'#b65e3f':'#c9805a');if((i+j)%3)k.box('plain',.24,.025,.01,M(x,.13+j*.215,.155),ink)}for(const t of [-1,1])k.box('stone',.34,2.15,.44,M(t*2.75,1.05,0),'#a1978a');k.box('boards',6.1,.1,.6,M(0,2.16,0),pale)}},
 {id:'s-slot',at:'blank',zone:3,dx:.81,dz:-1.5,when:g=>g.tales.done('brick'),b:k=>k.box('brick',.5,.2,.31,M(0,.335,0),'#cf9a78')},
 {id:'s-pipe',at:'pipe',zone:4,dx:1.4,dz:-.6,when:always,b:k=>{k.cyl('iron',.55,.55,2.6,M(0,.5,0,0,.4,Math.PI/2),'#7a6a5c',14,true);for(const t of [-1,.1])k.add('iron',new T.TorusGeometry(.56,.06,5,16),M(t,.5,-t*.42,0,.4+Math.PI/2),iron);for(let i=0;i<6;i++)k.add('stone',new T.DodecahedronGeometry(.2+i%3*.1),M(1.5+i%3*.3,.14,-.5+i*.24,i,i,0),'#8b857c');for(let i=0;i<4;i++)k.box('cloth',.3,.015,.2,M(1.1+i*.1,.03+i*.012,.5+i%2*.14,0,i*.7),cream)}},
 {id:'s-book',at:'shaftbook',zone:6,dx:.2,dz:-.9,when:always,b:k=>{k.box('wood',.14,1,.14,M(0,.5,0),oak);k.box('boards',.8,.06,.56,M(0,1.05,0,.4),pale);for(const t of [-1,1])k.box('cloth',.34,.03,.44,M(t*.18,1.1,0,.4,0,t*.05),cream);k.beam('plain',[.44,1.05,.1],[.44,.7,.16],.02,.02,red,4)}},
 {id:'s-sheaf',at:'sheaf',zone:7,dx:1.5,dz:.5,when:yet('sheaf'),b:k=>{sheaf(k,0,0,0);k.box('boards',.5,.05,.5,M(1,.46,0),pale);k.box('boards',.5,.5,.05,M(1,.72,-.23),pale);for(const a of [-.2,.2])for(const b of [-.2,.2])k.box('wood',.05,.46,.05,M(1+a,.23,b),oak)}},
 {id:'s-stones',at:'creek1',dx:0,dz:-1.4,when:always,b:k=>{for(let i=0;i<22;i++){const t=(i-11)*.55;k.add('stone',new T.SphereGeometry(.17+i%4*.06,7,5).scale(1.2,.55,1),M(t,.03,Math.sin(i*2.4)*.8,0,i),i%3?'#b0a596':'#8f887c')}}},
 {id:'s-sacks',at:'spring',dx:0,dz:-1.8,when:g=>!(g.tales.s.spring.v.way==='flow'),b:k=>{for(let i=0;i<9;i++)k.add('cloth',sackGeo(i),M(-.9+i%5*.46,.2+Math.floor(i/5)*.32,0,0,Math.PI/2+(i%3-1)*.2,0,1.2),i%2?'#8d8460':'#7f8258');for(let i=0;i<9;i++)k.beam('plain',[-1+i*.25,.4,.2],[-1+i*.25+.05,.95,.25],.025,.025,'#7f9250',4)}},
 {id:'s-spring',at:'spring',dx:0,dz:-.2,when:g=>g.tales.s.spring.v.way!=='marsh',b:k=>{for(let i=0;i<9;i++){const a=i*TAU/9;k.add('stone',new T.DodecahedronGeometry(.26),M(Math.sin(a)*.95,.1,Math.cos(a)*.95,i,i*2,0),i%2?'#a1978a':'#8d8478')}k.cyl('glass',.85,.85,.04,M(0,.1,0),'#8fb6c4',16)}}
];
export const marks=[
 // 別層來的東西只引用計畫長線帳本已經公開的節點：第 8 層的黑麥粉、第 11 層的橋頭公秤、第 49 層的燈片。不寫商隊去了哪裡
 {id:'caravan',pos:()=>{const [x,z]=fromHamlet(hamlets[6],-5.8,-8.6);return {x,z}},r:2.4,when:always,seen:'crate',
  text:['角落放著一只貨箱，箱蓋上印著一面帆。沒有上鎖，旁邊的木牌寫：「看可以，拿走要記帳。」','一袋黑麥粉，封口打了八個平結，是第 8 層磨的。一張過秤單，蓋著第 11 層橋頭公秤的章。一片青色的玻璃，是第 49 層商隊掛在燈上的，青色准運糧油。','過秤單上的數字，跟集子裡這座大秤差了一截。有人用鉛筆在旁邊寫：「哪邊準，先不吵。兩個都記。」'],
  b:k=>{k.box('boards',1.15,.72,.78,M(0,.38,0),pale);for(const s of [-.5,.5])k.box('wood',.09,.76,.82,M(s,.38,0),oak);k.box('boards',1.2,.06,.8,M(0,.98,-.52,-1.05),pale);k.add('cloth',new T.CylinderGeometry(.02,.3,.34,3),M(-.05,1.03,-.45,-1.05,0,0,1,1,.06),'#c9d6df');k.add('cloth',sackGeo(3),M(-.26,.78,0,0,.3,0,.72),'#d9c7a0');k.box('cloth',.26,.012,.34,M(.16,.77,.08,0,.2),cream);k.box('glass',.2,.24,.02,M(.4,.86,-.06,-.3),'#4fa79c');post2(k)}},
 {id:'weigh',at:'shadow',dx:-1.4,dz:-1.6,when:on('weigh',()=>true),text:'黛絲寫的小板子，最下面空一格。',b:k=>{post(k,.9,1);script(k,4,1.14)}},
 {id:'ledger-open',at:'ledgerdesk',dx:2.6,dz:1.4,when:on('ledger',e=>e.ledger==='open'),text:'攤在桌上的第十本帳，筆用線綁著。',b:k=>{table(k);for(const s of [-1,1])k.box('cloth',.36,.03,.5,M(s*.19,.84,0,0,0,s*.06),cream);for(let i=0;i<5;i++)for(const s of [-1,1])k.box('plain',.24,.008,.014,M(s*.19,.868,-.18+i*.08),ink);k.beam('wood',[.5,.84,-.2],[.72,.86,.1],.025,.025,red,5)}},
 {id:'half-true',at:'half',dx:1.5,dz:1,when:on('half',e=>e.half===true),text:'刨下來的木屑，捲成一圈一圈。',b:k=>{for(let i=0;i<14;i++)k.add('boards',new T.TorusGeometry(.07+i%3*.02,.018,4,10,4.6),M(Math.sin(i*2.4)*.45,.06,Math.cos(i*2.4)*.4,Math.PI/2+(i%3-1)*.5,i,0),i%2?'#d8c09a':'#c9ac7e')}},
 {id:'half-false',at:'half',dx:1.5,dz:1,when:on('half',e=>e.half===false),text:'木牌「本村斗準」。',b:k=>{post(k,1.1);script(k,1,1.28,.7)}},
 {id:'creek',pos:()=>{const h=hamlets[1],[x,z]=fromHamlet(h,...plots(h).c);return {x,z}},far:170,when:on('spring',(e,v)=>v.way==='flow'),text:'水尺底下有水了。紅線停在第二格，不是零。',b:k=>{k.add('stone',new T.TorusGeometry(2.5,.2,6,26),M(0,.1,0,Math.PI/2),'#a1978a');k.cyl('glass',2.45,2.45,.05,M(0,.2,0),'#8fb6c4',22);for(let i=0;i<5;i++)k.cyl('glass',.5+i*.34,.5+i*.34,.006,M(.9,.232+i*.001,.4),i%2?'#a9cbd6':'#8fb6c4',18);k.at(M(2.3,0,0,0,Math.PI/2),q=>{for(let i=0;i<4;i++){const z=.9+i*2.1,y=.55+i*.13;q.box('boards',.62,.06,2.16,M(0,y,z,-.062),pale);for(const t of [-1,1])q.box('boards',.06,.26,2.16,M(t*.31,y+.12,z,-.062),oak);q.box('glass',.52,.03,2.16,M(0,y+.1,z,-.062),'#9cc3cf');for(const t of [-1,1])q.box('wood',.08,y,.08,M(t*.26,y/2,z+.8),oak)}})}},
 {id:'marsh',at:'spring',dx:0,dz:0,when:on('spring',(e,v)=>v.way==='marsh'),text:'泉眼邊的蘆葦和蛙塘。',b:k=>{k.cyl('glass',3.1,3.1,.05,M(0,.10,0),'#5f7f78',18);for(let i=0;i<34;i++){const a=i*2.4,r=2.5+i%5*.28,x=Math.sin(a)*r,z=Math.cos(a)*r;k.beam('plain',[x,0,z],[x+.08,1.1+i%4*.2,z],.03,.03,i%2?'#7f9250':'#93a05a',4);if(i%3===0)k.cyl('plain',.045,.045,.22,M(x+.08,1.25+i%4*.2,z),'#6b4a2c',6)}for(let i=0;i<5;i++)k.add('plain',new T.SphereGeometry(.09,7,5).scale(1,.7,1.2),M(Math.sin(i*1.9)*1.9,.14,Math.cos(i*1.9)*1.9),'#6d8a3c')}},
 {id:'mule',at:'hub',dx:1.1,dz:.7,when:on('mule',()=>true),text:'掛在塚邊的一副蹄鐵，底下刻著「阿灰」。',b:k=>{post(k,.8,1.1);for(let i=0;i<4;i++)k.add('iron',new T.TorusGeometry(.09,.022,5,10,4.4),M(-.27+i*.18,.72,.1,0,0,-.65),iron);script(k,1,1.12,.3)}},
 {id:'mortar',at:'mortar',dx:1.9,dz:0,when:on('mortar',()=>true),text:'臼邊刻的圈數：三、三、三、九。',b:k=>{k.box('stone',.9,.5,.3,M(0,.25,0,0,.3),'#a1978a');for(let j=0;j<4;j++)for(let i=0;i<(j<3?3:9);i++)k.box('plain',.02,.06,.01,M(-.3+i*.07,.44-j*.1,.165,0,.3),ink)}},
 {id:'lamp8',at:'seventh',dx:-7,dz:-9,when:on('lamp8',()=>true),text:'第八盞燈，很低，罩子朝著地面。',b:k=>{k.box('wood',.1,.9,.1,M(0,.45,0),oak);lantern(k,0,.72,.18,.8);k.cyl('iron',.1,.34,.16,M(0,1,.18),iron,8);for(let i=0;i<16;i++){const a=i*2.4,r=.5+i%4*.24,x=Math.sin(a)*r,z=.2+Math.cos(a)*r;k.beam('plain',[x,0,z],[x+.03,.2+i%3*.05,z],.022,.022,'#8aa64a',4)}}},
 {id:'bell-gone',at:'shaftbook',zone:6,dx:1.9,dz:.5,when:on('bellring',e=>e.bellhome===true),text:'釘給岔道用的木板，寫著「前面空，勿進」。',b:k=>{for(const s of [-1,1])k.box('boards',1.5,.2,.05,M(0,.75,0,0,0,s*.5),pale);k.box('wood',.1,1.3,.1,M(0,.65,-.06),oak);script(k,1,.78,.4)}},
 {id:'bell-stay',at:'shaftlip',zone:6,dx:-2.4,dz:1.6,when:on('bellring',e=>e.bellhome===false),text:'掛在井口的那只鈴。',b:k=>{for(const s of [-.5,.5])k.box('wood',.1,2,.1,M(s,1,0),oak);k.box('wood',1.3,.1,.12,M(0,2,0),oak);k.cyl('brass',.08,.2,.3,M(0,1.66,0),brass,10);k.beam('plain',[0,1.5,0],[0,1.1,0],.02,.02,ink,4)}},
 {id:'bowl',at:'bowl',dx:.9,dz:.9,when:on('pawl',()=>true),text:'歐蒂留在地上的水碗。',b:k=>{k.cyl('stone',.3,.34,.24,M(0,.12,0),'#a1978a',12);k.cyl('brass',.22,.13,.12,M(0,.3,0),brass,14);k.cyl('glass',.19,.19,.01,M(0,.355,0,.02),'#8fb6c4',14)}},
 {id:'weir-open',at:'sack3k',dx:-1.8,dz:1.3,when:on('weir',e=>e.weir==='open'),text:'換進堤裡的石頭，旁邊一桌灰麵包。',b:k=>{table(k);for(let i=0;i<7;i++)k.add('plain',new T.SphereGeometry(.13,8,6).scale(1,.62,1.3),M(-.55+i%4*.34,.88,-.18+Math.floor(i/4)*.34),i%2?'#8d8578':'#7d766b');for(let i=0;i<8;i++)k.add('stone',new T.DodecahedronGeometry(.26),M(1.4+i%4*.42,.2+Math.floor(i/4)*.34,-.3+i%2*.2,i,i,0),'#a1978a')}},
 {id:'weir-keep',at:'sack3k',dx:-1.8,dz:1.3,when:on('weir',e=>e.weir==='keep'),text:'木牌「輕點走路。」。',b:k=>{post(k,1);script(k,1,1.28,.6)}},
 {id:'cat-pay',at:'cat',zone:0,dx:1.5,dz:.4,when:on('cat',e=>e.cat===true),text:'六只碗，一大五小。',b:k=>{for(let i=0;i<6;i++)k.cyl('brass',i?.1:.17,i?.06:.1,i?.06:.09,M(i?-.1+i*.26:-.4,.05,i%2*.2),brass,10)}},
 {id:'cat-share',at:'cat',zone:0,dx:1.5,dz:.4,when:on('cat',e=>e.cat===false),text:'排班表，今天輪到誰送粥。',b:k=>{post(k,1,1.3);script(k,5,1.5,.6);k.cyl('brass',.17,.1,.09,M(-.5,.05,.3),brass,10)}},
 {id:'flag-n',at:'flagN',zone:1,dx:1.2,dz:.6,when:on('twins',()=>true),text:'綠旗，水夠了。',b:k=>flag(k,'#5d8a52')},
 {id:'flag-s',at:'flagS',zone:1,dx:1.2,dz:.6,when:on('twins',()=>true),text:'綠旗，水夠了。',b:k=>flag(k,'#5d8a52')},
 {id:'toll-wheel',at:'jar',zone:2,dx:1.8,dz:.3,when:on('toll',e=>e.toll==='wheel'),text:'漆成白色的備輪，旁邊一罐酸梅。',b:k=>{k.at(M(0,.74,0,.18),q=>{q.add('wood',new T.TorusGeometry(.66,.06,6,22),null,'#efe8da');for(let i=0;i<8;i++)q.beam('wood',[0,0,0],[Math.sin(i/8*TAU)*.64,Math.cos(i/8*TAU)*.64,0],.05,.05,'#e4dcc9',5);q.cyl('iron',.1,.1,.2,M(0,0,0,Math.PI/2),iron,8)});k.cyl('glass',.16,.14,.34,M(1,.17,.3),'#a5584a',10)}},
 {id:'toll-back',at:'jar',zone:2,dx:1.8,dz:.3,when:on('toll',e=>e.toll==='back'),text:'分錢那天的名單，底下又多了幾枚。',b:k=>{post(k,1,1.3);script(k,6,1.5,.6);for(let i=0;i<9;i++)k.cyl('brass',.05,.05,.014,M(-.4+i%5*.16,.012,.35+i%3*.12),brass,8)}},
 {id:'brick',at:'blank',zone:3,dx:1.3,dz:.5,when:on('brick',()=>true),text:'牆腳的一小束花，用舊布綁著。',b:k=>{k.cyl('brick',.14,.1,.2,M(0,.1,0),'#b65e3f',9);for(let i=0;i<7;i++){const a=i*2.4;k.beam('plain',[0,.15,0],[Math.sin(a)*.16,.5+i%3*.05,Math.cos(a)*.16],.016,.016,'#8a9a52',4);k.add('plain',new T.IcosahedronGeometry(.05),M(Math.sin(a)*.16,.53+i%3*.05,Math.cos(a)*.16),i%2?cream:'#d9a441')}}},
 {id:'letters',at:'rack',dx:0,dz:-2,when:on('letters',()=>true),text:'一盞一直亮著的燈，牌子上寫「長燈村」。',b:k=>{k.cyl('wood',.12,.09,2.7,M(0,1.35,0),oak,7);k.beam('wood',[0,2.5,0],[.7,2.62,0],.07,.08,oak);lantern(k,.7,2.2,0,1.2);k.box('boards',1,.36,.05,M(0,1.5,.1),pale);k.box('plain',.6,.04,.012,M(0,1.52,.135),ink)}},
 {id:'count',at:'dusk',zone:5,dx:1,dz:.6,when:on('count',()=>true),text:'兩張坐墊，一本封面會發光的簿子。',b:k=>{for(const s of [-.5,.5])k.cyl('cloth',.34,.36,.14,M(s,.07,0),s<0?'#6f8a78':'#8a6f5a',12);k.box('glow',.24,.03,.32,M(0,.02,.5,0,.3),'#8fe8d8')}},
 {id:'shaft-seal',at:'shaftlip',zone:6,dx:2.6,dz:1.4,when:on('shaft',e=>e.shaft==='seal'),text:'填井剩下的廢石，和一支倒插的鏟子。',b:k=>{for(let i=0;i<16;i++)k.add('stone',new T.DodecahedronGeometry(.22+i%3*.07),M(Math.sin(i*2.4)*(.9-i*.04),.15+i*.05,Math.cos(i*2.4)*(.8-i*.04),i,i*2,0),i%2?'#8b857c':'#a1978a');k.beam('wood',[.5,.3,.2],[1,1.8,.3],.05,.05,oak,6)}},
 {id:'shaft-dig',at:'shaftlip',zone:6,dx:2.6,dz:1.4,when:on('shaft',e=>e.shaft==='dig'),text:'加厚支架用的粗木，還有一雙脫在旁邊的鞋。',b:k=>{for(let j=0;j<3;j++)for(let i=0;i<3-j;i++)k.cyl('wood',.2,.2,2.3,M(-.45+i*.44+j*.22,.2+j*.36,0,Math.PI/2),i%2?oak:'#7b6348',9);for(const s of [-.1,.1])k.box('cloth',.11,.1,.26,M(.95+s,.05,.6),'#5b4636')}},
 {id:'sheaf-mice',at:'sheaf',zone:7,dx:1.5,dz:.5,when:on('sheaf',e=>e.sheaf==='mice'),text:'沒有割的那一束，椅子上一小杯酒。',b:k=>{sheaf(k,0,0,0);k.box('boards',.5,.05,.5,M(1,.46,0),pale);k.box('boards',.5,.5,.05,M(1,.72,-.23),pale);for(const a of [-.2,.2])for(const b of [-.2,.2])k.box('wood',.05,.46,.05,M(1+a,.23,b),oak);k.cyl('brass',.05,.035,.09,M(1,.53,.05),brass,8)}},
 {id:'sheaf-doll',at:'steam',dx:-1.5,dz:4.4,when:on('sheaf',e=>e.sheaf==='doll'),text:'掛在公灶旁的麥稈娃娃，圍著紅布。',b:k=>{k.box('wood',.1,2.7,.1,M(0,1.35,0),oak);k.box('wood',.7,.08,.08,M(.3,2.66,0),oak);k.cyl('plain',.11,.24,.62,M(.55,2,0),'#d8b25a',8);k.add('plain',new T.SphereGeometry(.13,8,6),M(.55,2.42,0),'#e0bd6a');k.beam('plain',[.25,2.14,0],[.85,2.14,0],.06,.06,'#cfa54e',5);k.cyl('cloth',.15,.17,.1,M(.55,2.26,0),red,8)}}
];
const place=m=>{if(m.pos)return m.pos();const q=spots[m.at](),r=m.zone===undefined?null:regions[m.zone];return {x:q.x+(r?.x||0)+(m.dx||0),z:q.z+(r?.z||0)+(m.dz||0)}};
const ALL=[...scenes,...marks];
export class Marks{
 constructor(w){this.w=w;this.g=w.g;this.M=new Map()}
 // 每次換景（走二十幾公尺）看一次；做完一篇故事會叫它馬上看
 show(x,z){
  const o=this.w.o,far=this.w.low?90:150;this.now=[];
  for(const m of ALL){
   const p=m.p||=place(m),d=Math.hypot(p.x-x,p.z-z),R=m.far||far,ok=d<R&&(m.zone===undefined||this.g.crossing.i===m.zone&&this.g.place==='reach')&&m.when(this.g);let q=this.M.get(m.id);
   if(ok&&!q){const k=new Kit();m.b(k);q=k.build(this.g.W.mats,{cast:!this.w.low});q.name='mark-'+m.id;m.y=standY(p.x,p.z);this.w.props.add(q);this.M.set(m.id,q)}
   if(!q)continue;q.visible=ok;if(!ok)continue;if(m.text)this.now.push(m.id);q.position.set(p.x-o.x,m.y-o.y,p.z-o.z)
  }
 } *inters(x,z){const o=this.w.o;for(const id of this.now||[]){const m=marks.find(q=>q.id===id),p=m.p;const r=m.r||(m.pos?4.2:2.2);if(Math.hypot(p.x-x,p.z-z)<r+.4)yield {x:p.x-o.x,z:p.z-o.z,r,l:'細看',f:()=>{if(m.seen&&!this.w.seen[m.seen]){this.w.seen[m.seen]=1;this.g.save()}this.g.tales.say([null,...[].concat(m.text)])}}}}
}
