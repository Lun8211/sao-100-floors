// 黑麥高原上的六種怪：麥蛾、守田稻草偶、秤砣蝸、倉鴉、繩蛇、石磨蟾。
// 造型、骨架和動作全部在這裡用程式做，不載入檔案。招式寫成資料，actors.js 照表執行，圖鑑和文件也讀這張表。
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
// 招式：shape 圓／扇／線、r 範圍、w 線寬、ang 扇形半角、wind 出手前的時間、end 收招、k 傷害倍率、knock 推開（負數是拉近）、dash 衝刺 [起, 迄, 速度]、again 第二下、far 起手距離、st 打中扣的體力
export const WILD={
 moth:{zh:'麥蛾',en:'Rye Moth',hover:1,sp:4.6,keep:4.4,sight:14,poise:2,alert:.7,snd:'flap',home:'割過又沒收乾淨的麥田，天一暗就往燈的方向飛',diet:'露水和掉在地上的碎麥',weak:'翅膀大、身體小，正面直刺打不太到，橫掃比較準',habit:'兩三隻一群。先抖翅灑粉，再趁人揉眼睛的時候俯衝',moves:[
  {id:'dive',zh:'俯衝',en:'Dive',shape:'line',r:7,w:.8,wind:.85,end:1.7,k:1,knock:5,dash:[.85,1.35,13],far:8,hint:'翅膀收起來就往旁邊讓'},
  {id:'dust',zh:'灑粉',en:'Wing Dust',shape:'ring',r:3.9,wind:1.15,end:2,k:.5,knock:2,st:30,far:3.6,fx:'dust',hint:'原地振翅就是要灑粉，退出圈外，吸到會喘'}]},
 straw:{zh:'守田稻草偶',en:'Field Warden',sp:3.1,keep:2.6,sight:12,poise:5,alert:1,snd:'wood',home:'沒有人再回來的田，面向以前的路',diet:'不吃東西。麥稈每年秋天自己換新的',weak:'身體是一根木樁，轉身慢，繞到背後打',habit:'平常站著不動，踩進牠守的那塊田才會轉頭。離開田牠就停',moves:[
  {id:'fork',zh:'草叉橫掃',en:'Pitchfork Sweep',shape:'fan',r:3.9,ang:1.15,wind:.95,end:1.9,k:1,knock:6,far:3.9,hint:'叉子往後拉，就退到三步外'},
  {id:'thresh',zh:'打穀旋身',en:'Threshing Spin',shape:'ring',r:3.5,wind:1.2,again:1.75,end:2.7,k:.8,knock:7,far:3.3,hint:'會轉兩圈，第一圈過了先別靠近'}]},
 snail:{zh:'秤砣蝸',en:'Weight Snail',sp:1.3,keep:2.4,sight:9,poise:9,alert:1.1,snd:'clack',armor:.45,home:'溝邊、涵洞和水尺旁邊，石頭常年是濕的地方',diet:'青苔，還有鐵鏽',weak:'殼是舊秤砣，硬。收殼落地之後頭會伸出來兩秒，打頭',habit:'走得慢，爬過的地方留一道亮亮的水痕。殼上鑄的斤兩還讀得出來',moves:[
  {id:'drop',zh:'收殼落錘',en:'Shell Drop',shape:'ring',r:3.4,wind:1.35,end:3.1,k:1.35,knock:8,far:4.4,fx:'slam',open:2,hint:'整顆彈起來就往外跑，落地後打頭'},
  {id:'slick',zh:'吐水痕',en:'Slick Line',shape:'line',r:6.5,w:1.1,wind:1,end:1.9,k:.45,knock:3,st:35,far:7,fx:'slick',hint:'脖子往後縮就橫移，被濺到會喘不過氣'}]},
 crow:{zh:'倉鴉',en:'Granary Crow',hover:1.4,sp:5.4,keep:5.6,sight:16,poise:2,alert:.6,snd:'caw',home:'枯樹和糧塔頂上，巢裡墊著偷來的金穗',diet:'麥粒、蟲、別人的午飯',weak:'啄完要重新飛高，那一下最慢',habit:'會認人。被啄走的珂爾，打倒牠就拿得回來',moves:[
  {id:'peck',zh:'俯啄',en:'Snatch',shape:'line',r:8.5,w:.7,wind:.78,end:1.6,k:.8,knock:3,dash:[.78,1.3,16],far:9,steal:60,hint:'叫一聲就是要下來了，往側面閃'},
  {id:'fan',zh:'掀風',en:'Updraft',shape:'fan',r:4.6,ang:.8,wind:1,end:1.8,k:.5,knock:11,far:4.6,hint:'翅膀張到最開會把人推開，離崖邊遠一點'}]},
 rope:{zh:'繩蛇',en:'Ropeback',sp:3.7,keep:3.2,sight:10,poise:3,alert:.8,snd:'cable',home:'廢棄的吊索、車轍和晒繩底下',diet:'田鼠和鳥蛋',weak:'甩尾之後整條攤直，頭在最前面',habit:'盤起來跟一捲舊麻繩一模一樣，車夫彎腰去撿才發現',moves:[
  {id:'lash',zh:'甩鉤',en:'Hook Lash',shape:'line',r:6.2,w:.75,wind:.8,end:1.7,k:1,knock:-4,far:6.4,hint:'尾巴的鐵鉤會把人勾過去，勾到先舉盾'},
  {id:'bind',zh:'纏繞',en:'Bind',shape:'ring',r:2.7,wind:1.05,end:2.1,k:.7,knock:0,st:45,far:2.8,hint:'整條豎起來就翻滾離開，被纏到耐力掉得快'}]},
 toad:{zh:'石磨蟾',en:'Millstone Toad',sp:2.5,keep:3.2,sight:11,poise:8,alert:1.1,snd:'slam',big:1,home:'石頭地的淺水窪，背上的磨盤天黑以後會發出悶響',diet:'穀象的幼蟲，所以有牠在的田反而收得好',weak:'磨盤轉完要喘，肚子是軟的',habit:'一塊地盤只有一隻。磨盤轉得越快，越不想讓人靠近',moves:[
  {id:'grind',zh:'磨盤震',en:'Grinding Quake',shape:'ring',r:5.2,wind:1.4,end:2.6,k:1.3,knock:8,far:5,fx:'slam',hint:'磨盤開始轉，就退到圈外'},
  {id:'tongue',zh:'長舌',en:'Tongue',shape:'line',r:8.5,w:.8,wind:.9,end:1.7,k:.8,knock:-8,far:9,hint:'嘴張開就橫移，被捲到會拉到牠面前'},
  {id:'hop',zh:'壓頂',en:'Belly Drop',shape:'ring',r:3.8,wind:1.25,end:2.3,k:1.15,knock:7,dash:[.55,1.2,7],far:8,fx:'slam',hint:'跳起來會落在你站的地方，往牠身後跑'}]}
};
// ── 造型 ──
const C=new T.Color();
const paint=(g,f)=>{const q=(g.index?g.toNonIndexed():g).clone();q.deleteAttribute('uv');q.computeVertexNormals();const p=q.attributes.position,c=new Float32Array(p.count*3);for(let i=0;i<p.count;i+=3){const x=(p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,y=(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3,z=(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3;C.set(typeof f==='function'?f(x,y,z):f);for(let j=0;j<3;j++)C.toArray(c,(i+j)*3)}q.setAttribute('color',new T.BufferAttribute(c,3));return q};
const ball=(a,b,c,x=0,y=0,z=0,n=8)=>new T.SphereGeometry(1,n,Math.max(5,n-2)).scale(a,b,c).translate(x,y,z);
const tube=(r0,r1,l,x=0,y=0,z=0,rx=0,rz=0,n=7)=>new T.CylinderGeometry(r1,r0,l,n).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,0,rz)).setPosition(x,y,z));
const box=(a,b,c,x=0,y=0,z=0,rx=0,ry=0,rz=0)=>new T.BoxGeometry(a,b,c).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,rz)).setPosition(x,y,z));
const ring=(r,t,x,y,z,rx=Math.PI/2,ry=0,a=5,b=14)=>new T.TorusGeometry(r,t,a,b).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,ry,0)).setPosition(x,y,z));
const cone=(r,h,x,y,z,rx=0,rz=0,n=6)=>new T.ConeGeometry(r,h,n).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx,0,rz)).setPosition(x,y,z));
// bones：{名字:[上一節, x, y, z]}（相對上一節），parts：[[骨頭, 幾何, 顏色]]，幾何寫在骨頭自己的座標
function rig(bones,parts){
 const names=Object.keys(bones),B=names.map(n=>{const b=new T.Bone();b.name=n;const [,x,y,z]=bones[n];b.position.set(x,y,z);return b}),root=new T.Group();root.name='wild';
 names.forEach((n,i)=>{const p=bones[n][0];(p?B[names.indexOf(p)]:root).add(B[i])});root.updateMatrixWorld(true);
 const L=parts.map(([b,g,c])=>{const i=names.indexOf(b),q=paint(g,c).applyMatrix4(B[i].matrixWorld),n=q.attributes.position.count,si=new Uint16Array(n*4),sw=new Float32Array(n*4);for(let k=0;k<n;k++){si[k*4]=i;sw[k*4]=1}q.setAttribute('skinIndex',new T.BufferAttribute(si,4));q.setAttribute('skinWeight',new T.BufferAttribute(sw,4));return q});
 const m=new T.SkinnedMesh(mergeGeometries(L),new T.MeshStandardMaterial({vertexColors:true,roughness:.86,flatShading:true,side:T.DoubleSide}));m.name='hide';root.add(m);m.bind(new T.Skeleton(B));
 return {root,rest:Object.fromEntries(names.map((n,i)=>[n,B[i].position.clone()]))}
}
const Q=new T.Quaternion(),E=new T.Euler();
// 動作：{骨頭:{r:[[秒,x,y,z]…], p:[[秒,x,y,z 位移]…], s:[[秒,倍率或 x,y,z]…]}}
function clip(M,name,d,tr){
 const L=[];for(const b in tr){const {r,p,s}=tr[b];
  if(r)L.push(new T.QuaternionKeyframeTrack(b+'.quaternion',r.map(k=>k[0]),r.flatMap(([,x,y,z])=>Q.setFromEuler(E.set(x,y,z)).toArray())));
  if(p){const o=M.rest[b];L.push(new T.VectorKeyframeTrack(b+'.position',p.map(k=>k[0]),p.flatMap(([,x,y,z])=>[o.x+x,o.y+y,o.z+z])))}
  if(s)L.push(new T.VectorKeyframeTrack(b+'.scale',s.map(k=>k[0]),s.flatMap(([,x,y=x,z=x])=>[x,y,z])))}
 return new T.AnimationClip(name,d,L)
}
const wave=(d,n,f)=>Array.from({length:n+1},(_,i)=>[d*i/n,...f(i/n*Math.PI*2)]);
const pack=(M,o)=>({scene:M.root,animations:Object.entries(o).map(([n,[d,t]])=>clip(M,n,d,t))});
const MAKE={
 moth(){
  const wing=(s,hind)=>{const g=new T.PlaneGeometry(hind?.95:1.35,hind?.8:1,5,4),p=g.attributes.position;for(let i=0;i<p.count;i++){const u=p.getX(i)/(hind?.95:1.35)+.5,v=p.getY(i);p.setXYZ(i,s*(u*(hind?.95:1.35)+.1),.03*Math.sin(u*3),(v*(.35+.75*Math.sin(Math.min(1,u*1.15)*Math.PI*.62)))*(hind?1:1.05)+(hind?-.35:.22+u*.18))}return g};
  const tone=(x,y,z)=>{const e=Math.hypot(Math.abs(x)-.92,z-.36);return e<.13?'#2e211a':e<.25?'#e9b64a':Math.abs(x)>1.2?'#6d5136':(Math.floor(Math.abs(x)*9+z*4)&1)?'#c9a368':'#b58a50'};
  const M=rig({root:[null,0,1.5,0],belly:['root',0,0,-.1],head:['root',0,.05,.32],wl:['root',.08,.06,.05],wr:['root',-.08,.06,.05],leg:['root',0,-.12,.05]},[
   ['root',ball(.17,.18,.3,0,0,.05),(x,y)=>y>.05?'#e6d2a0':'#8d6b42'],['root',ring(.16,.07,0,.02,.24,0,0,4,9),'#f0e2bc'],
   ['belly',ball(.15,.15,.42,0,-.04,-.36,8),(x,y,z)=>Math.floor((z+2)*9)&1?'#7a5a36':'#c9a368'],['head',ball(.13,.12,.12,0,0,.04),'#9a7748'],['head',ball(.06,.07,.05,.09,.02,.1,6),'#1d1512'],['head',ball(.06,.07,.05,-.09,.02,.1,6),'#1d1512'],
   ...[-1,1].flatMap(s=>[['head',tube(.018,.008,.42,s*.14,.2,.16,.5,-s*.5,4),'#6d5136'],...[0,1,2].map(j=>['head',box(.14,.012,.03,s*(.12+j*.05),.12+j*.08,.1+j*.06,0,0,s*.5),'#c9a368'])]),
   ['wl',wing(1,0),tone],['wl',wing(1,1),tone],['wr',wing(-1,0),tone],['wr',wing(-1,1),tone],...[-1,1].flatMap(s=>[0,1].map(j=>['leg',tube(.014,.01,.34,s*.1,-.14,.1-j*.2,.3-j*.5,s*.4,4),'#4e3a28']))]);
  const flap=(d,n,a,o=0)=>({wl:{r:wave(d,n*8,t=>[0,0,o+a*Math.sin(t*n)])},wr:{r:wave(d,n*8,t=>[0,0,-o-a*Math.sin(t*n)])}});
  return pack(M,{idle:[1.2,{...flap(1.2,3,.55,.15),root:{p:wave(1.2,8,t=>[0,.07*Math.sin(t),0])}}],walk:[.8,{...flap(.8,3,.7,.1),root:{p:wave(.8,8,t=>[0,.06*Math.sin(t),0]),r:[[0,.12,0,0]]}}],run:[.6,{...flap(.6,3,.85),root:{r:[[0,.3,0,0]],p:wave(.6,6,t=>[0,.05*Math.sin(t),0])}}],alert:[.7,{...flap(.7,4,.9,.2),root:{p:[[0,0,0,0],[.35,0,.35,-.1],[.7,0,.1,0]],r:[[0,0,0,0],[.35,-.4,0,0],[.7,0,0,0]]}}],
   dive:[1.7,{wl:{r:[[0,0,0,.2],[.35,0,0,1.1],[.8,0,0,1.25],[.9,0,0,-.1],[1.3,0,0,-.15],[1.7,0,0,.2]]},wr:{r:[[0,0,0,-.2],[.35,0,0,-1.1],[.8,0,0,-1.25],[.9,0,0,.1],[1.3,0,0,.15],[1.7,0,0,-.2]]},root:{p:[[0,0,0,0],[.5,0,.7,-.3],[.85,0,.5,-.2],[1.05,0,-.7,.1],[1.3,0,-.5,0],[1.7,0,0,0]],r:[[0,0,0,0],[.5,-.35,0,0],[.9,.7,0,0],[1.3,.1,0,0],[1.7,0,0,0]]}}],
   dust:[2,{...flap(2,14,.8,.3),root:{p:[[0,0,0,0],[.6,0,.35,0],[1.2,0,.4,0],[2,0,0,0]],r:[[0,0,0,0],[.6,-.7,0,0],[1.3,-.6,0,0],[2,0,0,0]]}}],hit:[.5,{root:{r:[[0,0,0,0],[.12,-.5,.5,.5],[.5,0,0,0]],p:[[0,0,0,0],[.15,0,-.35,-.2],[.5,0,0,0]]},wl:{r:[[0,0,0,0],[.12,0,0,.9],[.5,0,0,0]]},wr:{r:[[0,0,0,0],[.12,0,0,-.9],[.5,0,0,0]]}}],death:[.8,{root:{p:[[0,0,0,0],[.8,0,-1.3,0]],r:[[0,0,0,0],[.8,.4,2.4,1.1]]},wl:{r:[[0,0,0,0],[.5,0,0,1.3]]},wr:{r:[[0,0,0,0],[.5,0,0,-1.3]]}}]})
 },
 straw(){
  const st=['#d3ab57','#b98f42','#e3c47c','#9c7736'],tuft=(b,x,y,z,n,l,dx,dy,dz)=>Array.from({length:n},(_,i)=>{const a=i*2.4;return [b,tube(.02,.005,l,x+dx*l/2+Math.sin(a)*.07,y+dy*l/2+Math.cos(a)*.05,z+dz*l/2+Math.sin(a*1.7)*.07,dz*1.3+Math.sin(a)*.3,-dx*1.4+Math.cos(a)*.3,3),st[i&3]]});
  const M=rig({root:[null,0,0,0],body:['root',0,1.15,0],head:['body',0,.72,.02],al:['body',.3,.45,0],ar:['body',-.3,.45,0]},[
   ['root',tube(.06,.085,1.25,0,.6,0),'#6b5138'],['root',box(.5,.08,.1,0,.1,0),'#5b452f'],['body',ball(.36,.5,.27,0,.1,0,9),(x,y)=>Math.abs(x)<.05?'#8a5a2a':y>.2?'#b59a6c':'#a88d60'],['body',ring(.3,.035,0,-.02,0),'#8a5a2a'],['body',box(1.5,.07,.07,0,.45,-.02),'#6b5138'],['body',box(.34,.3,.02,.02,.22,.27,-.12),'#a5382c'],
   ...tuft('body',0,-.36,0,10,.34,0,-1,0),['head',ball(.2,.23,.19,0,.12,0,8),'#c3aa7c'],['head',box(.07,.02,.02,.08,.16,.185,0,0,.3),'#3a2a20'],['head',box(.07,.02,.02,-.08,.16,.185,0,0,-.3),'#3a2a20'],...[-2,-1,0,1,2].map(i=>['head',box(.012,.05,.02,i*.035,.03,.19),'#3a2a20']),
   ['head',new T.CylinderGeometry(.44,.13,.3,10,1,true).rotateX(Math.PI).translate(0,.42,0),'#8d7354'],['head',ring(.44,.03,0,.28,0),'#777a82'],['head',new T.CylinderGeometry(.13,.13,.14,8).translate(0,.62,0),'#777a82'],...tuft('head',0,.0,-.1,7,.22,0,-1,-.3),
   ['al',tube(.07,.06,.62,.3,0,0,0,Math.PI/2),'#b59a6c'],['al',ball(.07,.07,.07,.62,0,0,6),'#a88d60'],...tuft('al',.62,0,0,7,.24,1,-.2,0),['ar',tube(.07,.06,.62,-.3,0,0,0,Math.PI/2),'#b59a6c'],...tuft('ar',-.62,0,0,5,.2,-1,-.2,0),
   ['ar',tube(.03,.03,2.1,-.66,.1,.3,Math.PI/2-.2),'#7b6348'],...[-1,0,1].map(i=>['ar',tube(.018,.012,.46,-.66+i*.1,.34,1.5,Math.PI/2-.2,0,4),'#9aa1ad']),['ar',box(.26,.04,.04,-.66,.29,1.28),'#9aa1ad']]);
  return pack(M,{idle:[2.4,{body:{r:wave(2.4,8,t=>[.03*Math.sin(t),.05*Math.sin(t),.02*Math.cos(t)])},head:{r:wave(2.4,8,t=>[.05,.2*Math.sin(t),.06*Math.sin(t)])}}],walk:[.9,{root:{p:wave(.9,8,t=>[0,.16*Math.abs(Math.sin(t)),0]),r:wave(.9,8,t=>[.1,0,.06*Math.sin(t)])},body:{r:wave(.9,8,t=>[.06,.1*Math.sin(t),0])},al:{r:wave(.9,8,t=>[0,0,-.5+.25*Math.sin(t)])}}],run:[.6,{root:{p:wave(.6,8,t=>[0,.24*Math.abs(Math.sin(t)),0]),r:wave(.6,8,t=>[.2,0,.07*Math.sin(t)])},al:{r:wave(.6,8,t=>[0,0,-.4+.35*Math.sin(t)])}}],alert:[1,{head:{r:[[0,0,0,0],[.3,0,1.2,0],[.55,0,-.2,0],[1,.1,0,0]]},root:{p:[[0,0,0,0],[.5,0,.22,0],[.7,0,0,0],[1,0,0,0]]}}],
   fork:[1.9,{body:{r:[[0,0,0,0],[.5,0,1.1,0],[.9,0,1.25,0],[1.08,.1,-1.1,0],[1.35,.1,-1.2,0],[1.9,0,0,0]]},ar:{r:[[0,0,0,0],[.5,-.3,-.3,-.3],[.95,-.3,-.2,-.3],[1.1,.2,.3,0],[1.9,0,0,0]]},root:{r:[[0,0,0,0],[.8,-.1,.2,0],[1.1,.22,-.2,0],[1.9,0,0,0]]}}],
   thresh:[2.7,{body:{r:[[0,0,0,0],[.6,0,.8,0],[1.05,0,1,0],[1.2,0,-.8,0],[1.35,0,-2.6,0],[1.5,0,-4.4,0],[1.62,0,-6.2,0],[1.75,0,-8,0],[1.9,0,-10,0],[2.1,0,-12,0],[2.7,0,-12.566,0]]},al:{r:[[0,0,0,0],[.6,0,0,.2],[2.1,0,0,.2],[2.7,0,0,0]]},root:{p:[[0,0,0,0],[.6,0,-.05,0],[1.2,0,.2,0],[1.5,0,0,0],[1.75,0,.2,0],[2.1,0,0,0],[2.7,0,0,0]]}}],
   hit:[.5,{root:{r:[[0,0,0,0],[.1,-.35,0,.15],[.5,0,0,0]]},head:{r:[[0,0,0,0],[.12,-.5,.4,0],[.5,0,0,0]]}}],death:[.8,{root:{r:[[0,0,0,0],[.75,-1.45,0,.2]]},head:{p:[[0,0,0,0],[.5,.1,.3,-.2]],r:[[0,0,0,0],[.6,1,1,0]]}}]})
 },
 snail(){
  const sh=(x,y,z)=>{const a=Math.atan2(y-.02,z);return y>.44?'#8d929d':(Math.floor(a*3.2+Math.hypot(y,z)*7)&3)===0?'#4e525b':x*x>.14?'#6a6f79':'#5d626c'};
  const M=rig({root:[null,0,0,0],foot:['root',0,.16,0],neck:['foot',0,.05,.45],el:['neck',.09,.28,.2],er:['neck',-.09,.28,.2],shell:['root',0,.72,-.18]},[
   ['foot',ball(.34,.17,.85,0,0,-.05,10),(x,y,z)=>y<-.05?'#c9b48a':'#8b9a6a'],['foot',cone(.16,.5,0,-.06,-.95,-Math.PI/2),'#8b9a6a'],['neck',ball(.2,.22,.3,0,.12,.12,8),'#9cab76'],['neck',ball(.17,.15,.16,0,.2,.34,7),'#a9b884'],['neck',box(.16,.02,.02,0,.13,.49),'#3f4a30'],
   ['el',tube(.03,.022,.34,0,.16,.03,.2,-.15,5),'#a9b884'],['el',ball(.05,.05,.05,-.02,.35,.07,6),'#20231c'],['er',tube(.03,.022,.34,0,.16,.03,.2,.15,5),'#a9b884'],['er',ball(.05,.05,.05,.02,.35,.07,6),'#20231c'],
   ['shell',new T.CylinderGeometry(.62,.62,.66,14).rotateZ(Math.PI/2),sh],['shell',ring(.62,.06,.33,0,0,0,Math.PI/2,5,16),'#8d929d'],['shell',ring(.62,.06,-.33,0,0,0,Math.PI/2,5,16),'#8d929d'],['shell',ring(.36,.045,.35,0,.02,0,Math.PI/2,4,14),'#9aa1ad'],['shell',ring(.36,.045,-.35,0,.02,0,Math.PI/2,4,14),'#9aa1ad'],['shell',box(.03,.28,.08,.36,0,0),'#c9a24e'],['shell',box(.03,.08,.24,.36,.04,0),'#c9a24e'],['shell',box(.03,.28,.08,-.36,0,0),'#c9a24e'],
   ['shell',box(.2,.12,.2,0,.64,0),'#6a6f79'],['shell',ring(.17,.05,0,.84,0,0,0,5,12),'#8d929d'],['shell',ball(.3,.1,.34,0,-.55,.1,7),'#6f7d56']]);
  const eye=(a,d)=>({el:{r:wave(d,8,t=>[a*Math.sin(t),0,a*Math.cos(t)])},er:{r:wave(d,8,t=>[a*Math.cos(t),0,-a*Math.sin(t)])}});
  const crawl=d=>({foot:{s:wave(d,8,t=>[1-.05*Math.sin(t),1,1+.09*Math.sin(t)])},shell:{r:wave(d,8,t=>[.04*Math.sin(t),0,.03*Math.cos(t)]),p:wave(d,8,t=>[0,.02*Math.sin(t),.03*Math.sin(t)])},...eye(.15,d)});
  return pack(M,{idle:[2.6,{...eye(.28,2.6),shell:{r:wave(2.6,8,t=>[.02*Math.sin(t),0,0])}}],walk:[1.1,crawl(1.1)],run:[.7,crawl(.7)],alert:[1.1,{neck:{r:[[0,0,0,0],[.5,-.5,0,0],[1.1,0,0,0]]},shell:{p:[[0,0,0,0],[.5,0,.12,0],[1.1,0,0,0]]}}],
   drop:[3.1,{neck:{s:[[0,1],[.4,.15],[1.5,.15],[1.9,1.25],[2.8,1.1],[3.1,1]]},foot:{s:[[0,1],[.45,.6,.5,.35],[1.45,.6,.5,.35],[1.9,1],[3.1,1]]},root:{p:[[0,0,0,0],[.5,0,-.08,0],[.8,0,0,0],[1.1,0,2.4,0],[1.35,0,0,0],[1.5,0,.1,0],[1.6,0,0,0],[3.1,0,0,0]]},shell:{r:[[0,0,0,0],[.8,-.3,0,0],[1.1,.4,0,0],[1.35,0,0,0],[3.1,0,0,0]]}}],
   slick:[1.9,{neck:{r:[[0,0,0,0],[.6,-.9,0,0],[.95,-1,0,0],[1.05,.5,0,0],[1.4,.35,0,0],[1.9,0,0,0]],s:[[0,1],[.9,1.25],[1.05,1],[1.9,1]]},shell:{r:[[0,0,0,0],[.9,-.14,0,0],[1.1,.1,0,0],[1.9,0,0,0]]}}],hit:[.5,{neck:{s:[[0,1],[.1,.3],[.5,1]]},shell:{r:[[0,0,0,0],[.1,-.2,0,.12],[.5,0,0,0]]}}],death:[.8,{neck:{s:[[0,1],[.4,.1]]},foot:{s:[[0,1],[.6,.5,.3,.3]]},shell:{r:[[0,0,0,0],[.75,0,0,1.5]],p:[[0,0,0,0],[.75,.3,-.2,0]]}}]})
 },
 crow(){
  const k=(x,y,z)=>Math.sin(x*31+z*23+y*17)>.45?'#3e4654':'#23272f',wing=s=>{const g=new T.PlaneGeometry(1.45,.62,6,2).rotateX(-Math.PI/2),p=g.attributes.position;for(let i=0;i<p.count;i++){const u=p.getX(i)/1.45+.5,v=p.getZ(i);p.setXYZ(i,s*(u*1.45+.08),.02,v*(1-.35*u)-(v<0&&u>.6?.12*(Math.round(u*6)&1):0)-u*.12)}return g};
  const M=rig({root:[null,0,1.9,0],head:['root',0,.12,.36],wl:['root',.1,.1,.05],wr:['root',-.1,.1,.05],tail:['root',0,.02,-.36],legs:['root',0,-.14,0]},[
   ['root',ball(.19,.19,.42,0,0,0,9),k],['root',ball(.13,.11,.15,0,-.05,.22,7),'#4a5160'],['head',ball(.14,.14,.16,0,.04,.05,8),k],['head',cone(.065,.3,0,.02,.3,Math.PI/2),'#15171c'],['head',ball(.028,.028,.02,.1,.08,.14,5),'#f0c060'],['head',ball(.028,.028,.02,-.1,.08,.14,5),'#f0c060'],['head',tube(.012,.006,.34,.1,.0,.34,0,1.3,4),'#e3b94c'],...[0,1,2].map(i=>['head',ball(.025,.022,.04,.2+i*.05,.035+i*.01,.34,5),'#e8c25c']),
   ['wl',wing(1),k],['wr',wing(-1),k],['tail',box(.3,.02,.44,0,0,-.2),k],['tail',box(.16,.022,.52,0,.005,-.24),'#1b1e25'],...[-1,1].map(s=>['legs',tube(.015,.012,.2,s*.07,-.08,-.02,.5,0,4),'#6b5a3a'])]);
  const flap=(d,n,a,o=.05)=>({wl:{r:wave(d,n*8,t=>[0,0,o+a*Math.sin(t*n)])},wr:{r:wave(d,n*8,t=>[0,0,-o-a*Math.sin(t*n)])}});
  return pack(M,{idle:[1,{...flap(1,2,.6),root:{p:wave(1,8,t=>[0,-.08*Math.sin(t*2),0])}}],walk:[1,{...flap(1,2,.5),root:{r:[[0,.1,0,0]],p:wave(1,8,t=>[0,-.07*Math.sin(t*2),0])}}],run:[.7,{...flap(.7,2,.7),root:{r:[[0,.2,0,0]]}}],alert:[.6,{...flap(.6,2,.9),head:{r:[[0,0,0,0],[.2,-.5,0,0],[.35,.2,0,0],[.6,0,0,0]]}}],
   peck:[1.6,{wl:{r:[[0,0,0,0],[.3,0,0,.8],[.72,0,0,.95],[.85,0,.5,-.1],[1.25,0,.5,-.1],[1.6,0,0,.3]]},wr:{r:[[0,0,0,0],[.3,0,0,-.8],[.72,0,0,-.95],[.85,0,-.5,.1],[1.25,0,-.5,.1],[1.6,0,0,-.3]]},root:{p:[[0,0,0,0],[.45,0,.8,-.3],[.78,0,.7,-.2],[1,0,-1,.1],[1.25,0,-.7,0],[1.6,0,0,0]],r:[[0,0,0,0],[.45,-.3,0,0],[.85,.9,0,0],[1.25,-.2,0,0],[1.6,0,0,0]]}}],
   fan:[1.8,{wl:{r:[[0,0,0,0],[.6,-.5,-.3,1],[.95,-.5,-.3,1.1],[1.08,.2,.6,-.3],[1.8,0,0,0]]},wr:{r:[[0,0,0,0],[.6,-.5,.3,-1],[.95,-.5,.3,-1.1],[1.08,.2,-.6,.3],[1.8,0,0,0]]},root:{r:[[0,0,0,0],[.7,-.9,0,0],[1.1,-.4,0,0],[1.8,0,0,0]],p:[[0,0,0,0],[.7,0,.3,-.2],[1.1,0,0,.1],[1.8,0,0,0]]}}],
   hit:[.5,{root:{r:[[0,0,0,0],[.1,-.4,.6,.6],[.5,0,0,0]],p:[[0,0,0,0],[.12,0,-.4,0],[.5,0,0,0]]}}],death:[.8,{root:{p:[[0,0,0,0],[.8,0,-1.75,0]],r:[[0,0,0,0],[.8,1,2,1.2]]},wl:{r:[[0,0,0,0],[.4,0,0,1.2]]},wr:{r:[[0,0,0,0],[.4,0,0,-1.2]]}}]})
 },
 rope(){
  const n=9,bones={root:[null,0,.16,.9]};for(let i=1;i<n;i++)bones['s'+i]=[i===1?'root':'s'+(i-1),0,0,-.3];bones.hook=['s'+(n-1),0,0,-.28];
  const parts=[];for(let i=0;i<n;i++){const b=i?'s'+i:'root',r=.13*(1-.045*Math.abs(i-3));for(let j=0;j<3;j++){const a=j*Math.PI*2/3+i*.9;parts.push([b,tube(r*.62,r*.62,.36,Math.sin(a)*r*.5,Math.cos(a)*r*.5,-.13,Math.PI/2+Math.cos(a+1.2)*.28,Math.sin(a+1.2)*.28,5),[['#b59a6c','#9a7f52','#c8ad7a'][j],'#8a6f46'][i%4===3?1:0]])}if(i%3===1)parts.push([b,ring(r*1.05,.03,0,0,-.13,0,0,4,10),'#777a82'])}
  parts.push(['root',ball(.14,.11,.2,0,.02,.14,8),'#8a6f46'],['root',ball(.03,.035,.02,.08,.07,.26,5),'#d65a2c'],['root',ball(.03,.035,.02,-.08,.07,.26,5),'#d65a2c'],['root',box(.16,.02,.04,0,-.03,.32),'#3a2a20'],['hook',new T.TorusGeometry(.17,.035,5,10,4.2).rotateY(Math.PI/2).translate(0,.06,-.16),'#8d929d'],['hook',cone(.05,.16,0,.22,-.1,.6),'#b9c0ca']);
  const M=rig(bones,parts),S=Array.from({length:n-1},(_,i)=>'s'+(i+1));
  const slither=(d,a,up=0)=>Object.assign({root:{r:wave(d,8,t=>[up,a*.5*Math.sin(t),0])}},...S.map((b,i)=>({[b]:{r:wave(d,8,t=>[i<2?-up*.5:0,a*Math.sin(t-i*.85),0])}})));
  const coil=(d,k)=>Object.assign({root:{r:[[0,-.3,0,0],[d/2,-.2,.1,0],[d,-.3,0,0]],p:[[0,0,.25,-.3],[d/2,0,.3,-.3],[d,0,.25,-.3]]}},...S.map((b,i)=>({[b]:{r:[[0,i<2?.34:0,k,0],[d/2,i<2?.3:0,k*1.03,0],[d,i<2?.34:0,k,0]]}})));
  return pack(M,{idle:[2.2,coil(2.2,.82)],walk:[1,slither(1,.42)],run:[.6,slither(.6,.46)],alert:[.8,Object.assign({root:{p:[[0,0,.2,-.2],[.4,0,.6,0],[.8,0,.5,0]],r:[[0,0,0,0],[.4,-.2,0,0],[.8,0,0,0]]}},...S.map((b,i)=>({[b]:{r:[[0,0,.5,0],[.4,i<3?-.35:.12,.5,0],[.8,i<3?-.3:.1,.5,0]]}})))],
   lash:[1.7,Object.assign({root:{r:[[0,0,0,0],[.5,0,1.2,0],[.78,0,1.5,0],[.95,0,Math.PI,0],[1.3,0,Math.PI,0],[1.7,0,0,0]],p:[[0,0,0,0],[.5,0,.1,-.3],[.9,0,.2,.2],[1.3,0,.1,.3],[1.7,0,0,0]]}},...S.map((b,i)=>({[b]:{r:[[0,0,.4*Math.sin(i),0],[.5,0,.55,0],[.78,0,.6,0],[.92,0,-.05,0],[1.3,0,0,0],[1.7,0,.4*Math.sin(i),0]]}})))],
   bind:[2.1,Object.assign({root:{p:[[0,0,0,0],[.6,0,1.2,-.2],[1,0,1.3,-.1],[1.12,0,.5,.3],[1.5,0,.4,.2],[2.1,0,0,0]],r:[[0,0,0,0],[.6,-.3,0,0],[1.1,.5,0,0],[2.1,0,0,0]]}},...S.map((b,i)=>({[b]:{r:[[0,0,.3,0],[.6,i<4?-.38:.3,.1,0],[1,i<4?-.4:.32,.1,0],[1.12,i<4?-.1:.1,.9,0],[1.5,-.05,.95,0],[2.1,0,.3,0]]}})))],
   hit:[.5,Object.assign({root:{p:[[0,0,0,0],[.1,0,.3,-.2],[.5,0,0,0]]}},...S.map((b,i)=>({[b]:{r:[[0,0,0,0],[.1,(i&1?-.5:.5),0,0],[.5,0,0,0]]}})))],death:[.8,Object.assign({root:{p:[[0,0,0,0],[.6,0,-.08,0]],r:[[0,0,0,0],[.5,0,0,1.4]]}},...S.map(b=>({[b]:{r:[[0,0,.3,0],[.6,0,.04,0]]}})))]})
 },
 toad(){
  const skin=(x,y,z)=>y<-.12?'#d8cba0':Math.sin(x*19+z*13)*Math.sin(y*17+x*7)>.35?'#5b5f45':'#7d805a',M=rig({root:[null,0,.62,0],jaw:['root',0,-.05,.5],tongue:['jaw',0,.05,.15],mill:['root',0,.52,-.1],fl:['root',.46,-.1,.42],fr:['root',-.46,-.1,.42],bl:['root',.56,-.12,-.4],br:['root',-.56,-.12,-.4]},[
   ['root',ball(.66,.5,.78,0,0,0,11),skin],['root',ball(.5,.32,.36,0,.14,.56,9),skin],['root',ball(.15,.17,.15,.28,.44,.52,7),'#8f935f'],['root',ball(.15,.17,.15,-.28,.44,.52,7),'#8f935f'],['root',ball(.08,.1,.05,.3,.48,.65,6),'#e8a93c'],['root',ball(.08,.1,.05,-.3,.48,.65,6),'#e8a93c'],['root',box(.03,.12,.02,.3,.48,.7),'#1c1a14'],['root',box(.03,.12,.02,-.3,.48,.7),'#1c1a14'],
   ['jaw',ball(.46,.14,.36,0,-.06,.08,9),'#d8cba0'],['jaw',box(.72,.03,.06,0,.06,.36),'#5e3a34'],['tongue',ball(.1,.05,.12,0,0,.05,6),'#b5524a'],['tongue',tube(.06,.05,.3,0,0,.1,Math.PI/2),'#b5524a'],
   ['mill',new T.CylinderGeometry(.56,.6,.24,16),(x,y,z)=>y>.1&&(Math.floor(Math.atan2(z,x)*5)&1)?'#7c766b':'#9d968a'],['mill',new T.CylinderGeometry(.14,.14,.3,8),'#4d4a44'],['mill',new T.CylinderGeometry(.66,.66,.1,16).translate(0,-.16,0),'#847d72'],['mill',tube(.05,.04,.5,.42,.28,0),'#6b5138'],['mill',ball(.2,.05,.2,0,.15,0,7),'#d8ae58'],
   ...[['fl',1],['fr',-1]].flatMap(([b,s])=>[[b,ball(.14,.3,.15,s*.05,-.18,.05,7),skin],[b,ball(.2,.06,.2,s*.06,-.46,.16,7),'#8f935f']]),...[['bl',1],['br',-1]].flatMap(([b,s])=>[[b,ball(.24,.26,.4,s*.1,0,0,8),skin],[b,ball(.14,.3,.14,s*.16,-.24,-.05,7),skin],[b,ball(.22,.06,.3,s*.18,-.44,.14,7),'#8f935f']])]);
  const spin=(d,n)=>({mill:{r:Array.from({length:n*4+1},(_,i)=>[d*i/(n*4),0,i*Math.PI/2,0])}});
  return pack(M,{idle:[2.4,{root:{s:wave(2.4,8,t=>[1+.02*Math.sin(t),1+.03*Math.sin(t),1])},jaw:{s:wave(2.4,8,t=>[1,1+.35*Math.max(0,Math.sin(t*2)),1])},...spin(2.4,1)}],walk:[.9,{root:{p:[[0,0,0,0],[.2,0,-.08,0],[.45,0,.34,0],[.7,0,0,0],[.9,0,0,0]],r:[[0,0,0,0],[.35,-.16,0,0],[.6,.1,0,0],[.9,0,0,0]]},bl:{r:[[0,0,0,0],[.35,.8,0,0],[.7,0,0,0],[.9,0,0,0]]},br:{r:[[0,0,0,0],[.35,.8,0,0],[.7,0,0,0],[.9,0,0,0]]}}],run:[.7,{root:{p:[[0,0,-.05,0],[.35,0,.5,0],[.7,0,-.05,0]],r:[[0,0,0,0],[.3,-.2,0,0],[.55,.12,0,0],[.7,0,0,0]]},bl:{r:[[0,0,0,0],[.3,1,0,0],[.7,0,0,0]]},br:{r:[[0,0,0,0],[.3,1,0,0],[.7,0,0,0]]}}],alert:[1.1,{root:{s:[[0,1],[.5,1.1,1.16,1.05],[1.1,1]],r:[[0,0,0,0],[.5,-.15,0,0],[1.1,0,0,0]]},...spin(1.1,2)}],
   grind:[2.6,{...spin(1.5,5),root:{p:[[0,0,0,0],[.5,0,-.16,0],[1.15,0,-.18,0],[1.28,0,.3,0],[1.4,0,-.14,0],[1.8,0,0,0],[2.6,0,0,0]],s:[[0,1],[1.1,1.08,.9,1.05],[1.3,.95,1.1,1],[1.45,1.12,.84,1.06],[1.9,1],[2.6,1]]}}],
   tongue:[1.7,{jaw:{r:[[0,0,0,0],[.5,.5,0,0],[1.1,.62,0,0],[1.4,0,0,0]]},root:{r:[[0,0,0,0],[.6,-.2,0,0],[.95,.12,0,0],[1.7,0,0,0]]},tongue:{s:[[0,1],[.86,1],[.94,1.3,1.3,34],[1.1,1.2,1.2,30],[1.3,1],[1.7,1]]}}],
   hop:[2.3,{root:{p:[[0,0,0,0],[.4,0,-.2,0],[.55,0,0,0],[.9,0,2.5,0],[1.25,0,-.1,0],[1.5,0,0,0],[2.3,0,0,0]],r:[[0,0,0,0],[.6,-.35,0,0],[.95,.2,0,0],[1.25,0,0,0],[2.3,0,0,0]],s:[[0,1],[.4,1.08,.85,1],[.7,.94,1.1,1],[1.25,1.18,.78,1.1],[1.6,1],[2.3,1]]},bl:{r:[[0,0,0,0],[.7,1.2,0,0],[1.2,0,0,0],[2.3,0,0,0]]},br:{r:[[0,0,0,0],[.7,1.2,0,0],[1.2,0,0,0],[2.3,0,0,0]]}}],
   hit:[.5,{root:{s:[[0,1],[.1,1.1,.85,1.05],[.5,1]],r:[[0,0,0,0],[.1,-.15,0,.08],[.5,0,0,0]]}}],death:[.8,{root:{r:[[0,0,0,0],[.75,0,0,2.7]],p:[[0,0,0,0],[.4,0,.4,0],[.8,0,-.1,0]]},jaw:{r:[[0,0,0,0],[.5,.6,0,0]]}}]})
 }
};
export const wildModels=()=>Object.fromEntries(Object.keys(MAKE).map(k=>[k,MAKE[k]()]));
