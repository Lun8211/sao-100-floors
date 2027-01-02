// dye-mode.js — F007 demo 內「染紋競技」模式（?mode=dye）。場景沿用本層地下鬥技場外殼 arena-hall.js 與鍍金材質 gilded-materials.js；
// 規則 core 為 ./dye-chess.js（deterministic，未改）。無 mode 參數時 index 不載入本模組。
import * as THREE from 'three';
import { buildArenaShell } from './arena-hall.js';
import { createGildedMaterials } from './gilded-materials.js';
import { getSmartGltfLoader } from '../../shared/models/rig-loader.js';
const CSS='\nhtml,body{margin:0;height:100%;overflow:hidden;background:#0c0508;font-family:system-ui,sans-serif;color:#efeadc}\n#c{position:fixed;inset:0;width:100vw;height:100vh;display:block;touch-action:none}\n#top{position:fixed;top:8px;left:8px;right:8px;display:flex;gap:6px;flex-wrap:wrap;pointer-events:none;font-size:13px}\n#top span{background:rgba(14,16,20,.72);border:1px solid rgba(255,40,70,.55);border-radius:8px;padding:3px 9px}\n#top b{font-size:14px}\n#panel{position:fixed;left:8px;right:8px;bottom:8px;max-height:40vh;overflow:auto;background:rgba(20,6,10,.86);border:1px solid rgba(255,40,70,.45);border-radius:12px;padding:8px 10px;font-size:13px;box-sizing:border-box;backdrop-filter:blur(4px)}\nbutton{background:#2a1216;color:#efeadc;border:1px solid #5a5f6a;border-radius:8px;padding:6px 10px;font-size:13px;cursor:pointer;text-align:left}\nbutton:disabled{opacity:.4}button.hot{border-color:#ff2a4a;box-shadow:0 0 8px rgba(255,30,60,.5)}\n.row{display:flex;gap:6px;flex-wrap:wrap;margin:5px 0}.row button{flex:1 1 140px}\nsmall{color:#b9b4a4}.msg{margin:2px 0 4px}.muted{color:#b9b4a4}\n.intel{display:grid;gap:4px;margin:4px 0}.intel div{background:rgba(40,44,52,.6);border-radius:6px;padding:4px 6px}\n.path{display:inline-flex;gap:4px;margin-right:8px}.node{padding:1px 6px;border:1px solid #444;border-radius:6px}.node.cur{border-color:#ff2a4a;color:#ff6b80}.node.done{opacity:.45}\n#tut{color:#ff6b80}\n#fx{position:fixed;top:18%;left:50%;transform:translateX(-50%);font-size:26px;font-weight:800;color:#ffdf6b;text-shadow:0 0 14px #ff1a3c,0 2px 2px #000;pointer-events:none;opacity:0;transition:opacity .15s;z-index:5;text-align:center}\n@media (min-width:900px){\n  #panel{left:auto;right:16px;top:56px;bottom:16px;width:380px;max-height:none;font-size:14px;padding:12px 14px}\n  #top{right:420px;font-size:14px}\n}\n';
const BODY='\n<canvas id="c"></canvas><div id="fx"></div>\n<div id="top"></div>\n<div id="panel"><div id="run"></div><div id="tut"></div><div id="aug"></div><div id="intel" class="intel"></div>\n<div class="row" id="actions"><button id="wait">等待一回合</button><button id="stealth">🌑 主角潛行隱蔽</button><button id="mute">🔊 音效開</button><button id="restart">重開（同 seed）</button><button id="newseed">新局（重排）</button><button id="back">回 F007 主場景</button></div>\n<div id="log" class="muted"></div></div>\n';
export async function startDyeMode(){
  await new Promise((ok,ng)=>{const sc=document.createElement('script');sc.src='./dye-chess.js';sc.onload=ok;sc.onerror=ng;document.head.appendChild(sc);});
  document.body.innerHTML=BODY;const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);document.title='F007 染紋競技（地下鬥技場）';


const C=window.ChessIntel;window.__dbg=()=>({run,s});
let seed=Number(new URLSearchParams(location.search).get('seed'))||20261231;
let s=C.newGame(seed), sel=null, tut=0;
// 接任務→路徑棋盤(區域節點)→怪物競技→祝福/事件→Boss節點→難度層
let run={phase:'quest',round:0,quest:null,clues:[],clueLeft:2,dyes:[],pendingDye:null,fragments:0,repExpose:0,repOrder:2,spot:[],spotBroken:false,vote:null,msg:'怪物廄舍入口：兩大家族內鬥，競技被動手腳。接任務夜裡潛行查染紋、解陷阱，揭發陰謀。'};
// 雙軌聲望: 揭發(查線索/拆絲線/指認正確) vs 秩序(起始2,觸發警報/碰絲線扣)。三結局只借機制,不搬家族名。
function endingText(){const e=run.repExpose||0,o=run.repOrder||0;
 if(e>=4)return '🌅 結局·真相大白: 揭發聲望'+e+'/秩序'+o+',作弊手法全曝光,競技回歸真實實力。';
 if(o>=2)return '🏛️ 結局·秩序維持: 揭發聲望'+e+'/秩序'+o+',未驚動全場,內鬥暫歇但黑幕未全揭。';
 return '🌫️ 結局·沉默收場: 揭發聲望'+e+'/秩序'+o+',警報驚動後台,證據被掩蓋,下局再查。';}
// 兩派灰色道德: 守舊派/革新派皆有私心與苦衷,NPC對話隨線索揭示,不搬家族名
const DIALOGUES=[
 {who:'廄舍老飼育員',text:'守舊派染色藏拙是作弊沒錯……可他們養了這城三代人,競技垮了,廄舍工先餓死。'},
 {who:'革新派年輕馴獸師',text:'我們揭發黑幕是真的,想接管競技收費也是真的。別把我們當正義。'},
 {who:'夜巡守衛',text:'兩派都往飼料動手腳,差別只在誰先被抓到。你查到的,未必是全部。'}];
const QUESTS=[
 {id:'escort',name:'📋 護送委託',text:'主角潛行穿越競技場，支配種護衛。標準行動點。',ap:0},
 {id:'pin',name:'📋 牽制委託',text:'支配種對撞牽制守衛開路。牽制 +1 回合。',ap:0},
 {id:'intel',name:'📋 情報委託',text:'讀穿習慣再落子。情報全免費，行動點 -2。',ap:-2}];
const AFFIX=[{id:'light',name:'畏光',text:'聚光燈下狂暴，破燈後揭露（行動點+1）',how:'決賽破聚光燈解鎖'},
 {id:'wound',name:'暗傷',text:'舊傷未癒，對撞揭露（行動點+1）',how:'支配種對撞該守衛解鎖'},
 {id:'stim',name:'興奮劑',text:'飼料摻藥，查飼料揭露（行動點+1）',how:'夜間查飼料線索解鎖'}];
const affixOf=i=>AFFIX[(i+C.newGame(seed).identity)%3];
let affixUnlocked=new Set();
function unlockAffix(id){AFFIX.forEach((a,i)=>{});for(let i=0;i<3;i++){if(affixOf(i).id===id&&!affixUnlocked.has(i)){
  affixUnlocked.add(i);if(run.phase==='battle')s.ap+=1;else run.affixAp=(run.affixAp||0)+1;fx('🔓 隱藏詞條解鎖：守衛'+(i+1)+'「'+affixOf(i).name+'」');}}}
const CLUES=[
 {id:'wipe',name:'🧽 擦顏料',text:'擦拭毛皮驗證真身：揭露守衛1習慣＋身份線索'},
 {id:'feed',name:'🥣 查飼料',text:'查異常飼料：揭露守衛2習慣＋身份線索，牽制+1'},
 {id:'scent',name:'👂 聽聲辨氣',text:'辨氣味高頻聲：揭露守衛3習慣＋身份線索，情報全免費'}];
// 染紋池12（爪/鱗/瞳，只借構築機制）：effect 對應 core 強化
const DYES=[
 {id:'d1',slot:'爪',name:'爪·潮汐步',fx:'ap4',text:'行動點+4'},{id:'d2',slot:'爪',name:'爪·鐵索紋',fx:'pin1',text:'牽制+1回合'},
 {id:'d3',slot:'鱗',name:'鱗·提燈庇護',fx:'shield',text:'被逮抵擋一次'},{id:'d4',slot:'瞳',name:'瞳·情報網',fx:'intel',text:'情報全免費'},
 {id:'d5',slot:'鱗',name:'鱗·喚回紋',fx:'revive',text:'復活支配種'},{id:'d6',slot:'爪',name:'爪·疾行紋',fx:'ap4',text:'行動點+4'},
 {id:'d7',slot:'鱗',name:'鱗·鎖鏈紋',fx:'pin1',text:'牽制+1回合'},{id:'d8',slot:'瞳',name:'瞳·夜視紋',fx:'intel',text:'情報全免費'},
 {id:'d9',slot:'爪',name:'爪·破燈紋',fx:'ap4',text:'行動點+4（破聚光燈）'},{id:'d10',slot:'鱗',name:'鱗·潮甲紋',fx:'shield',text:'被逮抵擋一次'},
 {id:'d11',slot:'瞳',name:'瞳·讀心紋',fx:'intel',text:'情報全免費'},{id:'d12',slot:'鱗',name:'鱗·不屈紋',fx:'revive',text:'復活支配種'}];
function dyeChoices(){const r=[];let x=(seed+run.round*7919)>>>0;const pool=DYES.slice();
  for(let i=0;i<3;i++){x=(Math.imul(x,1103515245)+12345)>>>0;r.push(pool.splice(x%pool.length,1)[0].id);}return r;}
function applyFx(fx){if(fx==='ap4')s.ap+=4;else if(fx==='pin1')s.pinBonus+=1;else if(fx==='shield')s.shield=true;
  else if(fx==='intel')s.intelFree=true;else if(fx==='revive')s.ap+=2;}
function startBattle(){
  s=C.newGame(seed+run.round*10007);
  const q=QUESTS.find(x=>x.id===run.quest);s.ap+=(q?q.ap:0)+[2,0,-2][run.round]; // R1教學局較易
  if(run.quest==='pin')s.pinBonus+=1;if(run.quest==='intel')s.intelFree=true;
  run.dyes.forEach(id=>applyFx(DYES.find(d=>d.id===id).fx));s.ap+=(run.affixAp||0);run.affixAp=0;
  if(run.clues.includes('wipe')){s.enemies[0].revealed=true;}
  if(run.clues.includes('feed')){s.enemies[1].revealed=true;s.pinBonus+=1;}
  if(run.clues.includes('scent')){s.enemies[2].revealed=true;s.intelFree=true;}
  const freeClues=[3,2,1][run.round];
  for(let i=0;i<freeClues;i++)s.enemies[i].revealed=true;
  run.spot=run.round===2?[[1,3],[3,3],[4,4]]:[];run.spotBroken=false;run._alarms=0;run._wireFx=0;
  run.phase='battle';sel=null;
  run.msg=['⚔️ 第1輪：家族外圍守衛習慣全公開，主角潛行、支配種對撞。','⚔️ 第2輪：內鬥升級，守衛藏拙留破綻，陷阱開始啟動。','👑 第3輪決賽：高個體守衛＋聚光燈陷阱（黃格），支配種破燈解陷阱。'][run.round];}
function runAction(a){
  if(a==='backstable'){location.search='?from=stable';return;}
  if(a.startsWith('quest:')){run.quest=a.slice(6);run.phase='infiltrate';run.msg='🌙 調查兩大家族：潛入地下廄舍，2次行動查染紋／飼料／氣味線索，摸清誰在陷阱與怪物上做手腳。';}
  else if(a.startsWith('clue:')){const id=a.slice(5);
    if(run.clueLeft>0&&!run.clues.includes(id)){run.clues.push(id);run.clueLeft--;run.repExpose=(run.repExpose||0)+1;const dlg=DIALOGUES[Math.min(2,run.clues.length-1)];run.msg='線索入手（剩'+run.clueLeft+'次行動）。💬 '+dlg.who+'：「'+dlg.text+'」';if(id==='feed')unlockAffix('stim');}}
  else if(a==='tobuild'){run.phase='build';run.pendingDye=dyeChoices();run.msg='🎨 染紋構築：三選一裝上支配種。';}
  else if(a.startsWith('dye:')){const id=a.slice(4);const d=DYES.find(x=>x.id===id);
    const same=run.dyes.filter(x=>DYES.find(y=>y.id===x).fx===d.fx).length;
    run.dyes.push(id);run.pendingDye=null;
    run.msg=same>=1?'✨ 同類染紋合成傳說：'+d.name+'（額外行動點+2）':'已裝染紋 '+d.name;fx('🎨 染紋觸發 '+d.name);
    if(same>=1)run.dyes.push('d1');
    startBattle();}
  else if(a==='breakspot'){if(s.ap>=4&&!run.spotBroken){s.ap-=4;run.spotBroken=true;run.spot=[];run.msg='💥 解陷阱：破聚光燈！異常照明熄滅，家族手腳失效。';unlockAffix('light');fx('💥 破燈解陷阱！');}}
  else if(a.startsWith('vote:')){const v=+a.slice(5);run.vote=v;const idn=C.newGame(seed).identity;
    if(v===idn){run.phase='clear';run.col+=100;run.repExpose=(run.repExpose||0)+2;run.msg='🗳️ 白天揭發正確！守衛'+(v+1)+'是安插的作弊者，陰謀曝光、內鬥停火，圖鑑解鎖，Col+100。'+endingText();fx('🗳️ 揭發陰謀！');}
    else{run.phase='clear';run.fragments=Math.max(0,run.fragments-2);run.repExpose=Math.max(0,(run.repExpose||0)-2);run.msg='🗳️ 指認錯誤：真兇是守衛'+(idn+1)+'，陰謀未揭、競技積分-2。'+endingText();fx('🗳️ 指認錯誤');}}
  else if(a==='restart'){const keepCol=run.col||0;affixUnlocked.clear();run={col:keepCol,phase:'quest',round:0,quest:null,clues:[],clueLeft:2,dyes:[],pendingDye:null,fragments:0,repExpose:0,repOrder:2,spot:[],spotBroken:false,vote:null,msg:'怪物廄舍入口：兩大家族內鬥，競技被動手腳。接任務夜裡潛行查染紋、解陷阱，揭發陰謀。'};s=C.newGame(seed);sel=null;}
  render();}

const TUT=['教學 1/4：主角潛行往綠列;橘格嗅覺半徑隱蔽無效,連續快走震動警戒,青格絲線鄰格拆解。','教學 2/4：買情報看守衛習慣，首購免費。','教學 3/4：支配種跨2格、相鄰守衛點守衛對撞-2HP擊退。','教學 4/4：三選一染紋強化，決賽後白天投票指認。'];
const $=id=>document.getElementById(id);let shake=0;function fx(txt){const e=$('fx');if(e){e.textContent=txt;e.style.opacity=1;setTimeout(()=>e.style.opacity=0,900);}shake=1;burst();}
// ---------- 程序化移動音效（WebAudio 合成，零音檔）----------
// 主角=輕腳步、支配種狼=爪步雙拍、守衛=重靴步；首次手勢解鎖（iOS），音量保守，靜音鈕可關。
let AC=null,master=null,noiseBuf=null,muted=false,sfxCount=0;
function ensureAudio(){if(AC){if(AC.state==='suspended')AC.resume();return;}
  try{AC=new (window.AudioContext||window.webkitAudioContext)();}catch(e){return;}
  master=AC.createGain();master.gain.value=.5;master.connect(AC.destination);
  noiseBuf=AC.createBuffer(1,AC.sampleRate*.5,AC.sampleRate);const d=noiseBuf.getChannelData(0);
  let last=0;for(let i=0;i<d.length;i++){const w=Math.random()*2-1;last=(last+.02*w)/1.02;d[i]=last*3.2;}} // 粉紅噪近似
addEventListener('pointerdown',ensureAudio,true);addEventListener('keydown',ensureAudio,true);
function thump(t,f0,f1,dur,vol,type){const o=AC.createOscillator(),g=AC.createGain();o.type=type||'sine';
  o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+dur);
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+.02);}
function noiseHit(t,freq,q,dur,vol){const src=AC.createBufferSource();src.buffer=noiseBuf;src.loop=true;
  const f=AC.createBiquadFilter();f.type='bandpass';f.frequency.value=freq;f.Q.value=q;
  const g=AC.createGain();g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  src.connect(f);f.connect(g);g.connect(master);src.start(t,Math.random()*.3);src.stop(t+dur+.02);}
function stepSound(kind,t,alt){if(!AC||muted)return;sfxCount++;
  if(kind==='client'){thump(t,120,55,.09,.16);noiseHit(t,700,1,.05,.05);} // 輕腳步
  else if(kind==='guard'){noiseHit(t,alt?1500:1100,2,.06,.11);thump(t,90,45,.07,.1);} // 狼爪步
  else{thump(t,85,38,.13,.3);noiseHit(t,420,.8,.07,.1);}} // 守衛重靴步
function playMoves(before,after){ensureAudio();if(!AC||muted)return;const t0=AC.currentTime+.02;let slot=0;
  const seq=(kind,b,a)=>{const dist=Math.abs(a.x-b.x)+Math.abs(a.y-b.y);if(!dist)return;
    for(let i=0;i<Math.min(3,dist);i++)stepSound(kind,t0+slot*.09+i*.15,i%2);slot++;};
  seq('client',before.client,after.client);
  before.guards.forEach((b,i)=>seq('guard',b,after.guards[i]));
  before.enemies.forEach((b,i)=>seq('enemy',b,after.enemies[i]));}
const snapPos=st=>({client:{x:st.client.x,y:st.client.y},
  guards:st.guards.map(g=>({x:g.x,y:g.y})),enemies:st.enemies.map(e=>({x:e.x,y:e.y}))});
window.__sfx=()=>({ctx:AC?AC.state:'none',muted,count:sfxCount});
function pieceAt(x,y){
  if(s.client.x===x&&s.client.y===y)return{icon:'🧳',tag:'主角',id:'client'};
  for(let i=0;i<2;i++){const g=s.guards[i];if(g.alive&&g.x===x&&g.y===y)return{icon:'🐺',tag:'支配種',id:'g'+i};}
  for(let i=0;i<3;i++){const e=s.enemies[i];if(e.alive!==false&&e.x===x&&e.y===y)return{icon:'♟',tag:'守衛'+(i+1)+(e.pinned?'·牽制'+e.pinned:''),id:'e'+i};}
  return null;
}

// ---------- 3D：沿用 F007 既有地下鬥技場（arena-hall.js 外殼＋gilded-materials.js 鍍金材質）----------
const cv=$('c');
const R=new THREE.WebGLRenderer({canvas:cv,antialias:true});R.setPixelRatio(Math.min(2,devicePixelRatio));R.shadowMap.enabled=true;R.toneMapping=THREE.ACESFilmicToneMapping;
const S=new THREE.Scene();const cam=new THREE.PerspectiveCamera(45,1,0.1,260);
const G=createGildedMaterials(THREE,R);const shell=buildArenaShell(THREE,S,G,{eco:false});
const hemi=new THREE.HemisphereLight(0xff8090,0x2a0a10,.55);S.add(hemi);
const sun=new THREE.DirectionalLight(0xffc0a0,1.1);sun.position.set(6,16,4);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14});S.add(sun);
const TS=2,OX=-(C.W-1)*TS/2,OZ=-(C.H-1)*TS/2;const pos=(x,y)=>new THREE.Vector3(OX+x*TS,.3,OZ+y*TS);
// 地下家族自動化國家機器：霓虹猩紅、黃銅齒輪、油燈、水晶吊燈、絲絨布幔（程序化，動畫只改 transform）
const M=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c},o||{}));
const brass=G.gold,wood=M(0x4a2a18,{roughness:.7}),velvet=G.velvet,neon=M(0xff1a3c,{emissive:0xff1a3c,emissiveIntensity:2.4});
const dais=new THREE.Mesh(new THREE.CylinderGeometry(9.6,10.2,.3,64),G.obsidian);dais.position.y=.15;dais.receiveShadow=true;S.add(dais);
for(const r of [9.7,15.5,20.6]){const n=new THREE.Mesh(new THREE.TorusGeometry(r,.06,6,128),neon);n.rotation.x=Math.PI/2;n.position.y=r<10?.32:.08;S.add(n);}
function gear(r,n){const g=new THREE.Group();const d=new THREE.Mesh(new THREE.CylinderGeometry(r,r,.3,32),brass);d.rotation.x=Math.PI/2;g.add(d);
  const tg=new THREE.BoxGeometry(r*.28,r*.28,.3);for(let k=0;k<n;k++){const t=new THREE.Mesh(tg,brass);const a=k/n*Math.PI*2;t.position.set(Math.cos(a)*r,Math.sin(a)*r,0);t.rotation.z=a;g.add(t);}
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(r*.25,r*.25,.5,16),wood);hub.rotation.x=Math.PI/2;g.add(hub);return g;}
const gears=[];
for(let i=0;i<8;i++){const a=i/8*Math.PI*2+Math.PI/8,r=19.6,big=i%2===0;const g=gear(big?2.6:1.6,big?20:12);g.position.set(Math.cos(a)*r,big?4:6.2,Math.sin(a)*r);g.lookAt(0,g.position.y,0);g.userData.sp=big?.6:-1;S.add(g);gears.push(g);
  const dr=new THREE.Mesh(new THREE.PlaneGeometry(3.2,7,8,1),velvet);const a2=a+Math.PI/8;dr.position.set(Math.cos(a2)*20.4,3.6,Math.sin(a2)*20.4);dr.lookAt(0,3.6,0);
  const p=dr.geometry.attributes.position;for(let k=0;k<p.count;k++)p.setZ(k,Math.sin(p.getX(k)*4)*.18);dr.geometry.computeVertexNormals();S.add(dr);}
const lampM=M(0xffb347,{emissive:0xff8a20,emissiveIntensity:2});
for(let i=0;i<12;i++){const a=(i+.5)/12*Math.PI*2,x=Math.cos(a)*15.5,z=Math.sin(a)*15.5;const p=new THREE.Mesh(new THREE.CylinderGeometry(.06,.09,1.8,6),brass);p.position.set(x,.9,z);S.add(p);
  const b=new THREE.Mesh(new THREE.SphereGeometry(.18,10,8),lampM);b.position.set(x,1.9,z);S.add(b);if(i%3===0){const L=new THREE.PointLight(0xff9a40,14,10,1.6);L.position.set(x,2,z);S.add(L);}}
const chand=new THREE.Group();const crysM=M(0xffd9e0,{emissive:0xff4060,emissiveIntensity:.6,metalness:.2,roughness:.05,transparent:true,opacity:.85});
for(const [r,y] of [[2.4,0],[1.4,.7]]){const t=new THREE.Mesh(new THREE.TorusGeometry(r,.08,8,48),brass);t.rotation.x=Math.PI/2;t.position.y=y;chand.add(t);}
for(let k=0;k<24;k++){const a=k/24*Math.PI*2,r=k%2?2.4:1.4;const c=new THREE.Mesh(new THREE.OctahedronGeometry(.2),crysM);c.scale.y=2;c.position.set(Math.cos(a)*r,k%2?-.45:.25,Math.sin(a)*r);chand.add(c);}
const chain=new THREE.Mesh(new THREE.CylinderGeometry(.05,.05,10,6),brass);chain.position.y=5.5;chand.add(chain);
const chL=new THREE.PointLight(0xff3050,40,30,1.3);chL.position.y=-.5;chand.add(chL);chand.position.y=11;S.add(chand);
S.background=new THREE.Color(0x0c0508);S.fog=new THREE.Fog(0x0c0508,40,110);
// 6x7 格
const tileG=new THREE.BoxGeometry(TS*.94,.08,TS*.94);const tiles=[];
for(let y=0;y<C.H;y++)for(let x=0;x<C.W;x++){const m=new THREE.Mesh(tileG,new THREE.MeshStandardMaterial({color:0x7a5236,roughness:.6}));m.position.copy(pos(x,y));m.position.y=.34;m.receiveShadow=true;m.userData={x,y};S.add(m);tiles.push(m);}
// 標籤 sprite
function label(t,col){const c=document.createElement('canvas');c.width=256;c.height=64;const g=c.getContext('2d');g.fillStyle='rgba(14,16,20,.75)';g.roundRect(4,8,248,48,12);g.fill();
  g.fillStyle=col||'#efeadc';g.font='bold 30px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(t,128,33);
  const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c),depthTest:false}));sp.scale.set(1.1,.28,1);sp.renderOrder=10;sp.raycast=()=>{};return sp;}
function token(kind,i){const g=new THREE.Group();let body;
  if(kind==='client'){body=new THREE.Mesh(new THREE.BoxGeometry(.5,.55,.38),new THREE.MeshStandardMaterial({color:0xe0b84a,metalness:.3,roughness:.5}));body.position.y=.35;}
  else if(kind==='guard'){body=new THREE.Mesh(new THREE.ConeGeometry(.42,1.05,6),new THREE.MeshStandardMaterial({color:0x2a7fff,emissive:0x0a2a66,emissiveIntensity:.8}));body.position.y=.6;const eye=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),neon);eye.position.set(0,.95,.3);g.add(eye);}
  else if(kind==='enemy'){body=new THREE.Mesh(new THREE.CylinderGeometry(.24,.32,.9,12),new THREE.MeshStandardMaterial({color:0xb5453a}));body.position.y=.5;
    const h=new THREE.Mesh(new THREE.SphereGeometry(.2,12,8),body.material);h.position.y=1.08;h.castShadow=true;g.add(h);}
  else{body=new THREE.Mesh(new THREE.CylinderGeometry(.12,.2,.7,8),new THREE.MeshStandardMaterial({color:0x5a4a3a}));body.position.y=.35;
    const l=new THREE.Mesh(new THREE.SphereGeometry(.18,12,8),new THREE.MeshStandardMaterial({color:0xffb347,emissive:0xff8a20,emissiveIntensity:1.5}));l.position.y=.85;g.add(l);}
  body.castShadow=true;g.add(body);const tx={client:'主角·潛行',guard:'支配種'+(i+1),enemy:'守衛'+(i+1),dealer:'情報商'}[kind];
  const lb=label(tx,kind==='enemy'?'#ffb1a6':kind==='guard'?'#a9d0ff':'#ffe29a');lb.position.y=kind==='dealer'?1.55:2.05;g.add(lb);g.userData={kind,i,lb,base:tx};if(kind==='guard')g.rotation.y=Math.PI; /* 狼模型前向+Z，預設面朝前方（敵陣/綠列，-Z） */g.scale.setScalar(kind==='dealer'?1.35:1);S.add(g);
  // 共用模型（docs/shared/models）：支配種=狼、守衛=城門守衛、主角=玩家角色；載入前以簡化棋子佔位，失敗保留佔位
  const GLB={guard:['../../shared/models/monsters/monster_reedshade_wolf_low.glb',1.55],
    enemy:['../../shared/models/monsters/monster_ancient_gargoyle.glb',1.9], // 守衛=狂暴怪物
    client:['../../shared/models/players/hero_kirito_low.glb',1.72]}[kind];
  if(GLB)getSmartGltfLoader().load(GLB[0],gltf=>{const m=gltf.scene;m.updateMatrixWorld(true);
    const box=new THREE.Box3().setFromObject(m),size=new THREE.Vector3(),cen=new THREE.Vector3();box.getSize(size);box.getCenter(cen);
    const sc=GLB[1]/Math.max(.001,size.y);m.scale.setScalar(sc);m.position.set(-cen.x*sc,-box.min.y*sc,-cen.z*sc);
    m.traverse(n=>{if(n.isMesh){n.castShadow=true;n.receiveShadow=true;n.frustumCulled=false;}});
    g.remove(body);g.add(m);g.userData.model=true;},undefined,()=>{});
  return g;}
const T={client:token('client'),g:[token('guard',0),token('guard',1)],e:[0,1,2].map(i=>token('enemy',i))}; // 情報商已拿掉（core 莊家格僅保留判定，不顯示）
// 意圖標記、選取環、聚光燈
const ringG=new THREE.RingGeometry(.45,.62,24);
const intentMk=[0,1,2].map(()=>{const m=new THREE.Mesh(ringG,new THREE.MeshBasicMaterial({color:0xff5a46,transparent:true,opacity:.9,side:2}));m.rotation.x=-Math.PI/2;m.position.y=.1;S.add(m);return m;});
const berserkMk=[0,1,2].map(()=>{const g=new THREE.Group();
  const aura=new THREE.Mesh(new THREE.TorusGeometry(.78,.06,8,36),new THREE.MeshStandardMaterial({color:0xff1a3c,emissive:0xff1a3c,emissiveIntensity:2.2}));
  aura.rotation.x=Math.PI/2;aura.position.y=.18;g.add(aura);
  const disc=new THREE.Mesh(new THREE.CircleGeometry(.8,28),new THREE.MeshBasicMaterial({color:0xff1a3c,transparent:true,opacity:.22,side:2,depthWrite:false}));
  disc.rotation.x=-Math.PI/2;disc.position.y=.05;g.add(disc);g.visible=false;S.add(g);return g;}); // 狂暴光環
const pinMk=[0,1,2].map(()=>{const g=new THREE.Group();
  for(const [r,y] of [[.62,.35],[.55,.8],[.62,1.25]]){const t=new THREE.Mesh(new THREE.TorusGeometry(r,.05,8,28),
    new THREE.MeshStandardMaterial({color:0xffc040,emissive:0xff8a00,emissiveIntensity:1.6,metalness:.7,roughness:.3}));
    t.rotation.x=Math.PI/2;t.position.y=y;g.add(t);}
  g.visible=false;S.add(g);return g;}); // 牽制鎖鏈環
const stealthMk=new THREE.Group();
{const disc=new THREE.Mesh(new THREE.CircleGeometry(.85,28),new THREE.MeshBasicMaterial({color:0x1a0a2e,transparent:true,opacity:.55,side:2,depthWrite:false}));
 disc.rotation.x=-Math.PI/2;disc.position.y=.04;stealthMk.add(disc);
 const ring=new THREE.Mesh(new THREE.TorusGeometry(.8,.045,8,36),new THREE.MeshStandardMaterial({color:0x8a5aff,emissive:0x5a2aff,emissiveIntensity:1.8}));
 ring.rotation.x=Math.PI/2;ring.position.y=.12;stealthMk.add(ring);
 const moon=label('🌑 隱蔽','#c9b0ff');moon.scale.set(1.15,.29,1);moon.position.y=2.45;stealthMk.add(moon);
 stealthMk.visible=false;S.add(stealthMk);} // 主角潛行隱蔽特效
const selMk=new THREE.Mesh(new THREE.RingGeometry(.6,.74,32),new THREE.MeshBasicMaterial({color:0xff3a5a,side:2}));selMk.rotation.x=-Math.PI/2;selMk.position.y=.11;S.add(selMk);
const spots=[0,1,2].map(()=>{const l=new THREE.SpotLight(0xff2040,0,16,.28,.4,1);l.position.set(0,7,0);S.add(l);S.add(l.target);
  const pole=new THREE.Mesh(new THREE.CylinderGeometry(.06,.06,7,6),new THREE.MeshStandardMaterial({color:0x333}));S.add(pole);
  const lamp=new THREE.Mesh(new THREE.SphereGeometry(.22,10,8),new THREE.MeshStandardMaterial({color:0xfff0a0,emissive:0xfff0a0,emissiveIntensity:2}));S.add(lamp);return {l,pole,lamp};});
const cones=[0,1,2].map(()=>{const m=new THREE.Mesh(new THREE.CircleGeometry(3.6,24,-.42,.84),new THREE.MeshBasicMaterial({color:0xff2040,transparent:true,opacity:.28,side:2,depthWrite:false}));m.rotation.x=-Math.PI/2;m.position.y=.42;S.add(m);return m;});
let burstPts=null,burstT=0;function burst(){const n=90,posArr=new Float32Array(n*3);for(let i=0;i<n;i++){posArr[i*3]=(Math.random()-.5)*3;posArr[i*3+1]=Math.random()*2+.4;posArr[i*3+2]=(Math.random()-.5)*3;}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(posArr,3));
 if(burstPts)S.remove(burstPts);burstPts=new THREE.Points(g,new THREE.PointsMaterial({color:0xffc040,size:.14,transparent:true,opacity:1}));S.add(burstPts);burstT=1;}
const safeLb=label('🟢 安全區','#8affb0');safeLb.scale.set(3.4,.85,1);safeLb.position.set(0,1.5,OZ-TS*.95);S.add(safeLb);
const safeBar=new THREE.Mesh(new THREE.BoxGeometry(C.W*TS,.1,.16),new THREE.MeshStandardMaterial({color:0x2fae5f,emissive:0x1a7a3a,emissiveIntensity:1.2}));
safeBar.position.set(0,.42,OZ-TS*.55);S.add(safeBar);
// 潛行氛圍：R1 昏暗→R2 更暗→決賽最暗（聚光燈異常照明主導）
const ROUNDPAL=[{bg:new THREE.Color(0x0a0407),hemi:.42,sun:.75},{bg:new THREE.Color(0x07030a),hemi:.28,sun:.45},{bg:new THREE.Color(0x030108),hemi:.16,sun:.22}];
const day=ROUNDPAL[0],night=ROUNDPAL[2];
let targets=new Map();
function sync3d(){
  const night3=run.phase==='battle'&&run.round===2;const P=ROUNDPAL[Math.min(2,run.round)];
  S.background.copy(P.bg);S.fog.color.copy(P.bg);hemi.intensity=P.hemi;sun.intensity=P.sun;chL.intensity=[26,34,46][Math.min(2,run.round)];
  const inBattle=['battle','clear','end'].includes(run.phase);
  const its=C.intents(s);
  tiles.forEach(t=>{const {x,y}=t.userData;let col=y===0?0x2fae5f:((x+y)%2?0x5a3a26:0x7a5236);
    if(run.spot.some(p=>p[0]===x&&p[1]===y))col=0xf2c94c;
    if(inBattle&&s.enemies.some(e=>e.alive!==false&&Math.abs(e.x-x)+Math.abs(e.y-y)<=1))col=0x8a4a1a; // 嗅覺半徑
    if((s.wires||[]).some(w=>w.active&&w.x===x&&w.y===y))col=0x1a6a7a; // 感應絲線
    if(sel&&inBattle){const me=sel==='client'?s.client:s.guards[+sel[1]];if(me&&Math.abs(x-me.x)+Math.abs(y-me.y)<=(sel==='client'?1:2)&&Math.abs(x-me.x)+Math.abs(y-me.y)>=1&&!pieceAt(x,y)&&!(s.dealer&&s.dealer.x===x&&s.dealer.y===y))col=0x9fd88a;}
    t.material.color.setHex(col);t.material.emissive=new THREE.Color(run.spot.some(p=>p[0]===x&&p[1]===y)?0x403000:y===0?0x0d4a22:0);});
  const put=(g,p,vis)=>{g.visible=vis;targets.set(g,pos(p.x,p.y));};
  put(T.client,s.client,inBattle);
  stealthMk.visible=inBattle&&s.stealth>0;
  if(stealthMk.visible){const v=pos(s.client.x,s.client.y);stealthMk.position.set(v.x,.38,v.z);}
  if(T.client.userData.stealthApplied!==(s.stealth>0)){T.client.userData.stealthApplied=s.stealth>0;
    T.client.traverse(n=>{if(n.isMesh&&n.material&&'opacity' in n.material){n.material.transparent=s.stealth>0;n.material.opacity=s.stealth>0?.38:1;n.material.depthWrite=s.stealth<=0;}});
    T.client.scale.y=s.stealth>0?.9:1;}T.g.forEach((g,i)=>put(g,s.guards[i],inBattle&&s.guards[i].alive));
  T.e.forEach((g,i)=>{const e=s.enemies[i];put(g,e,inBattle&&e.alive!==false);const tx=g.userData.base+'·狂暴 HP'+Math.max(0,e.hp===undefined?3:e.hp)+(e.alive===false?' 擊破':e.pinned?' 牽制'+e.pinned:'')+(e.revealed?' ·'+C.HABITS[e.habit].name:'');
    if(g.userData.cur!==tx){g.remove(g.userData.lb);g.userData.lb=label(tx,'#ffb1a6');g.userData.lb.scale.set(1.6,.32,1);g.userData.lb.position.y=2.05;g.add(g.userData.lb);g.userData.cur=tx;}});
  cones.forEach((m,i)=>{const e=s.enemies[i];m.visible=inBattle&&e.alive!==false&&s.status==='playing';if(m.visible){const v=pos(e.x,e.y),cv2=pos(s.client.x,s.client.y);m.position.set(v.x,.42,v.z);m.rotation.z=Math.atan2(-(cv2.z-v.z),cv2.x-v.x);}});
  berserkMk.forEach((m,i)=>{const e=s.enemies[i];m.visible=inBattle&&e.alive!==false;
    if(m.visible){const v=pos(e.x,e.y);m.position.set(v.x,.38,v.z);}});
  pinMk.forEach((m,i)=>{const e=s.enemies[i];m.visible=inBattle&&e.pinned>0&&e.alive!==false;
    if(m.visible){const v=pos(e.x,e.y);m.position.set(v.x,.3,v.z);}});
  intentMk.forEach((m,i)=>{const show=inBattle&&s.status==='playing'&&s.enemies[i].revealed&&!its[i].pinned;m.visible=show;if(show)m.position.set(pos(its[i].x,its[i].y).x,.1,pos(its[i].x,its[i].y).z);});
  const sp=sel==='client'?s.client:sel?s.guards[+sel[1]]:null;selMk.visible=!!sp&&inBattle;if(sp){const v=pos(sp.x,sp.y);selMk.position.set(v.x,.11,v.z);}
  spots.forEach((o,i)=>{const p=run.spot[i];const on=!!p&&night3;o.l.intensity=on?60:0;o.pole.visible=o.lamp.visible=night3&&!run.spotBroken;
    const v=p?pos(p[0],p[1]):pos(i*2,3);o.l.position.set(v.x*1.4,6.5,v.z*1.4+(i-1));o.l.target.position.copy(v);
    o.pole.position.set(o.l.position.x,3.25,o.l.position.z);o.lamp.position.copy(o.l.position);});
}
let zoom=1,yaw=0,pitch=.72;function fit(){const w=innerWidth,h=innerHeight;R.setSize(w,h,false);cam.aspect=w/h;
  const desk=w>=900;cam.setViewOffset(w,h,desk?200:0,desk?0:h*0.17,w,h);
  const d=(desk?24:(w/h<.7?36:24))*zoom;cam.position.set(Math.sin(yaw)*Math.cos(pitch)*d,Math.sin(pitch)*d+.5,Math.cos(yaw)*Math.cos(pitch)*d);cam.lookAt(0,0,.4);cam.updateProjectionMatrix();}
addEventListener('resize',fit);fit();
cv.addEventListener('wheel',e=>{e.preventDefault();zoom=Math.min(2.4,Math.max(.45,zoom*(e.deltaY>0?1.08:.93)));fit();},{passive:false});
const pts=new Map();let pd0=0,drag=null;cv.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId))return;if(pts.size===1&&drag){yaw-=(e.clientX-drag[0])*.006;pitch=Math.min(1.35,Math.max(.18,pitch+(e.clientY-drag[1])*.004));drag=[e.clientX,e.clientY];fit();}pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size===2){const [p,q]=[...pts.values()];const d=Math.hypot(p[0]-q[0],p[1]-q[1]);if(pd0)zoom=Math.min(2.4,Math.max(.45,zoom*pd0/d));pd0=d;fit();}});
addEventListener('pointerup',e=>{pts.delete(e.pointerId);pd0=0;drag=null;});
window.__proj=(x,y)=>{const v=pos(x,y);v.y=.38;v.project(cam);return [(v.x+1)/2*innerWidth,(1-v.y)/2*innerHeight];};
const rc=new THREE.Raycaster(),mv=new THREE.Vector2();
cv.addEventListener('pointerdown',ev=>{pts.set(ev.pointerId,[ev.clientX,ev.clientY]);if(pts.size>1)return;mv.set(ev.clientX/innerWidth*2-1,-ev.clientY/innerHeight*2+1);rc.setFromCamera(mv,cam);
  const hit=rc.intersectObjects([...tiles,T.client,...T.g,...T.e],true)[0];if(!hit){drag=[ev.clientX,ev.clientY];return;}
  let o=hit.object;while(o&&!o.userData.kind&&o.userData.x===undefined)o=o.parent;if(!o)return;
  if(o.userData.x!==undefined)return tap(o.userData.x,o.userData.y);
  const k=o.userData.kind,p=k==='client'?s.client:k==='guard'?s.guards[o.userData.i]:s.enemies[o.userData.i];tap(p.x,p.y);});
const clk=new THREE.Clock();
R.setAnimationLoop(()=>{const t=clk.getElapsedTime();targets.forEach((v,g)=>{const dx=v.x-g.position.x,dz=v.z-g.position.z;g.position.lerp(v,.18);
  if(g.userData.kind==='guard'&&Math.hypot(dx,dz)>.05){const want=Math.atan2(dx,dz);let d=want-g.rotation.y;d=Math.atan2(Math.sin(d),Math.cos(d));g.rotation.y+=d*.25;}}); // 支配種看向移動前方
  intentMk.forEach(m=>m.scale.setScalar(1+.12*Math.sin(t*5)));
  pinMk.forEach((m,i)=>{if(m.visible){m.rotation.y=t*2.2+i;m.scale.setScalar(1+.07*Math.sin(t*7+i*2));}});
  if(stealthMk.visible){stealthMk.rotation.y=-t*1.4;stealthMk.scale.setScalar(1+.06*Math.sin(t*4));}
  berserkMk.forEach((m,i)=>{if(m.visible){m.rotation.y=t*3+i*2;m.scale.setScalar(1+.1*Math.sin(t*9+i*2.4));}});
  if(shake>0){cam.position.x+=(Math.random()-.5)*.35*shake;cam.position.y+=(Math.random()-.5)*.25*shake;shake=Math.max(0,shake-.06);}if(burstPts&&burstT>0){burstT-=.03;burstPts.material.opacity=Math.max(0,burstT);burstPts.position.y+=.03;}
  gears.forEach(g=>{g.rotateZ(.004*g.userData.sp);});chand.position.y=11+.5*Math.sin(t*.25);chand.rotation.y=t*.1;shell.update&&shell.update(t);R.render(S,cam);});
// ---------- HUD ----------
function render(){
  const bracket='<span class="path">'+[0,1,2].map(i=>`<span class="node${i===run.round&&run.phase==='battle'?' cur':i<run.round?' done':''}">${['R1','R2','決賽'][i]}</span>`).join('')+'</span>';
  $('top').innerHTML=`<span><b>染紋競技</b></span><span>${{quest:'🐺怪物廄舍',infiltrate:'🌙夜間潛行',build:'染紋構築',battle:'⚔️戰棋第'+(run.round+1)+'/3輪',vote:'☀️白天投票',clear:'奪冠',end:'落敗'}[run.phase]}</span><span>行動點 ${s.ap}</span><span>回合 ${s.turn}</span><span>競技積分 ${run.fragments}</span><span>Col ${run.col}</span><span>染紋 ${run.dyes.length}</span><span>線索 ${run.clues.length}/3</span><span>seed ${seed}</span><span>連鎖x${s.chain||0}</span>`;
  let h=`<div class="msg">${bracket}${run.msg}</div>`;
  if(run.phase==='quest')h+='<div class="row">'+QUESTS.map(q=>`<button data-run="quest:${q.id}">${q.name}<br><small>${q.text}</small></button>`).join('')+'</div>';
  else if(run.phase==='infiltrate')h+='<div class="row">'+CLUES.map(c=>`<button data-run="clue:${c.id}" ${run.clues.includes(c.id)||run.clueLeft<=0?'disabled':''}>${c.name}<br><small>${c.text}</small></button>`).join('')+'</div><div class="row"><button class="hot" data-run="tobuild">進構築 →</button></div>';
  else if(run.phase==='build')h+='<div class="row">'+run.pendingDye.map(id=>{const d=DYES.find(x=>x.id===id);return `<button data-run="dye:${id}">🎨 ${d.name}<br><small>${d.slot}槽：${d.text}</small></button>`;}).join('')+'</div>';
  else if(run.phase==='battle'&&run.round===2&&!run.spotBroken)h+=`<div class="row"><button class="hot" data-run="breakspot" ${s.ap<4?'disabled':''}>💥 破聚光燈（4 行動點）</button></div>`;
  else if(run.phase==='vote')h+='<div class="muted">💬 守舊派：「秩序垮了誰養怪物？」革新派：「黑幕不揭競技永遠是假的。」兩派皆灰,指認只看證據。</div>';
  if(run.phase==='vote')h+='<div class="row">'+[0,1,2].map(i=>`<button class="hot" data-run="vote:${i}">🗳️ 指認守衛${i+1}<br><small>習慣：${s.enemies[i].revealed?C.HABITS[s.enemies[i].habit].name:'未揭露'}</small></button>`).join('')+'</div>';
  else if(run.phase==='clear')h+='<div>🏆 奪冠兼揭發陰謀！兩大家族內鬥真相曝光，圖鑑解鎖。</div><div class="row"><button data-run="restart">結算回怪物廄舍</button></div>';
  else if(run.phase==='end')h+='<div class="row"><button data-run="restart">回怪物廄舍重接任務</button></div>';
  h+='<div class="row"><button data-run="backstable">⬅️ 回 F007 主場景（怪物廄舍）</button></div>';
  $('run').innerHTML=h;document.querySelectorAll('[data-run]').forEach(b=>b.onclick=()=>runAction(b.dataset.run));
  const battle=run.phase==='battle';
  $('tut').innerHTML=battle&&tut<TUT.length?TUT[tut]+' <button id="tutnext">下一步</button> <button id="tutskip">跳過教學</button>':'';
  if(battle&&tut<TUT.length){$('tutnext').onclick=()=>{tut++;render();};$('tutskip').onclick=()=>{tut=99;render();};}
  $('aug').innerHTML=s.pendingAugment&&battle?'<b>三選一強化</b><div class="row">'+s.pendingAugment.map(id=>{const a=C.AUGMENTS.find(x=>x.id===id);return `<button class="hot" data-aug="${id}">${a.name}<br><small>${a.text}</small></button>`;}).join('')+'</div>':'';
  document.querySelectorAll('[data-aug]').forEach(b=>b.onclick=()=>act({type:'augment',id:b.dataset.aug}));
  const its=C.intents(s);
  $('intel').innerHTML=battle?s.enemies.map((e,i)=>{const hb=C.HABITS[e.habit];
    return `<div>👹 守衛${i+1}·狂暴：${e.revealed?`「${hb.name}」${hb.text} 下一步→紅圈(${its[i].x},${its[i].y})`:'習慣未揭露 '+`<button data-intel="${i}" ${s.status!=='playing'?'disabled':''}>買情報（${C.intelPrice(s)} 行動點）</button>`}<br><small>隱藏詞條：${affixUnlocked.has(i)?'🔓「'+affixOf(i).name+'」'+affixOf(i).text:'???（'+affixOf(i).how+'）'}</small></div>`;}).join('')+'<div class="muted">主角潛行1格、支配種（狼）跨2格；選支配種點相鄰守衛＝對撞-2HP擊退牽制連鎖。🟢 綠列＝安全區'+(s.gateLocked>0?'（🚪 已鎖門'+s.gateLocked+'回合）':'')+'。👃 橘格=嗅覺半徑(隱蔽無效,警戒'+(s.scent||0)+'/2,警報'+(s.alarms||0)+'/2);連續移動近守衛震動警戒,等待放慢消退。🕸️ 青格=感應絲線,碰觸鎖門換怪物,鄰格點絲線拆解。聲望 揭發'+(run.repExpose||0)+'/秩序'+(run.repOrder||0)+'。</div>':'';
  document.querySelectorAll('[data-intel]').forEach(b=>b.onclick=()=>act({type:'intel',enemy:+b.dataset.intel}));
  $('actions').style.display=battle?'flex':'none';$('wait').disabled=s.status!=='playing';
  $('log').textContent=battle?s.log.slice(-3).join('　'):'';
  sync3d();
}
function act(a){if(run.phase!=='battle')return;const before=snapPos(s);const r=C.applyAction(s,a);if(r.ok){s=r.state;sel=null;playMoves(before,snapPos(s));if(a.type==='pin'){fx('💥 支配種對撞 -2HP 連鎖x'+(s.chain||1));unlockAffix('wound');}if(a.type==='stealth')fx('🌑 主角潛行隱蔽');
    if(a.type==='disarm'){run.repExpose=(run.repExpose||0)+1;fx('🔍 拆解絲線 揭發聲望+1');}
    const lg=s.log.join(' ');const wireHits=s.log.filter(x=>x.includes('碰觸感應絲線')).length;if(wireHits>(run._wireFx||0)){run._wireFx=wireHits;run.repOrder=Math.max(0,(run.repOrder||0)-1);fx('🕸️ 絲線觸發 鎖門換怪物');}
    if((s.alarms||0)>(run._alarms||0)){run._alarms=s.alarms;run.repOrder=Math.max(0,(run.repOrder||0)-1);fx('🚨 全場警報 隱蔽解除');}
    else if(lg.includes('警戒+'))fx('👃 嗅覺震動警戒上升');
  if(s.status==='won'){run.fragments+=[2,3,0][run.round];
    if(run.round>=2){run.phase='vote';run.msg='☀️ 白天公開揭發：夜間線索 '+run.clues.length+'/3，誰是家族安插的作弊者？'+(run.clues.length>=2?'線索足夠：真兇是守衛'+(C.newGame(seed).identity+1)+'。':run.clues.length===1?'線索排除守衛'+(((C.newGame(seed).identity+1)%3)+1)+'。':'無線索，憑習慣推理。');fx('☀️ 白天投票');}
    else{run.round++;run.phase='build';run.pendingDye=dyeChoices();run.msg='🏆 第'+run.round+'輪勝利，競技積分+'+[2,3,0][run.round-1]+'。染紋三選一進下一輪。';}}
  else if(s.status==='lost'){run.phase='end';run.fragments=0;run.msg='✖ 競技落敗，競技積分清零。回怪物廄舍重接。';}}render();}

function tap(x,y){
  if(run.phase!=='battle'||s.status!=='playing'||s.pendingAugment)return;
  const p=pieceAt(x,y);
  if((s.wires||[]).some(w=>w.active&&w.x===x&&w.y===y)){act({type:'disarm',x,y});return;}
  if(sel&&sel[0]==='g'&&p&&p.id[0]==='e'){act({type:'pin',guard:Number(sel[1]),enemy:Number(p.id[1])});return;}
  if(p&&(p.id==='client'||p.id[0]==='g')){sel=p.id;render();return;}
  if(sel)act({type:'move',piece:sel,x,y});
}
$('wait').onclick=()=>act({type:'wait'});$('stealth').onclick=()=>act({type:'stealth'});
$('mute').onclick=()=>{muted=!muted;$('mute').textContent=muted?'🔇 音效關':'🔊 音效開';if(!muted){ensureAudio();stepSound('client',AC?AC.currentTime+.02:0,0);}};
$('restart').onclick=()=>runAction('restart');
$('back').onclick=()=>{location.search='?from=stable';};$('newseed').onclick=()=>{seed=(seed*1103515245+12345)%2147483648;runAction('restart');};
render();

}