import * as T from 'three';
import {Human,swordMesh} from './rig.js';
import {mean} from './temper.js';
function brassVest(chest){
 const vest=new T.Group();chest.add(vest);
 const steel=new T.MeshStandardMaterial({color:0x27546a,metalness:.5,roughness:.38});
 const gold=new T.MeshStandardMaterial({color:0xf8b958,metalness:.42,roughness:.32});
 function part(geo,mat,x,y,z,w,h,d){
  const mesh=new T.Mesh(geo,mat);mesh.scale.set(w,h,d);mesh.position.set(x,y,z);vest.add(mesh);return mesh
 }
 const dome=new T.SphereGeometry(1,16,10),gem=new T.OctahedronGeometry();
 part(dome,steel,0,.012,0,.212,.192,.154);
 for(const sign of [-1,1]){
  for(let i=0;i<2;i++){
   const y=.147-i*.056,x=sign*(.206+i*.022);
   part(dome,gold,x,y-.012,0,.102,.071,.132);
   part(dome,steel,x,y,0,.103,.074,.134)
  }
  part(new T.BoxGeometry(),gold,sign*.063,.045,.148,.145,.014,.016).rotation.z=sign*.47;
  for(let j=0;j<3;j++)part(dome,gold,sign*(.105-.012*j),-.01-.038*j,.132,.01,.01,.01)
 }
 part(gem,gold,0,.025,.16,.043,.064,.024);
 part(gem,steel,0,.027,.177,.022,.034,.015);
 return vest
}

// 獨立骨架與姿勢，沿用展示用繪圖器，切頁後不再重繪。
async function makeDoll(hero){
 const actor=new Human(hero,{weapon:swordMesh(null,{col:'#cae7ff'})});
 actor.t=0;
 for(let n=0;n<15;n++)actor.update(1/60);
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-.85,.85,1.1,-1.1,.1,15);
 cam.position.set(0,1.19,5);cam.lookAt(0,.96,0);
 scene.add(actor.root,new T.HemisphereLight(0xfff9eb,0xb3d5fa,1.85));
 for(const [x,y,z,c,p] of [[3,5,4,0xffedda,2.15],[-3,2,-3,0x98dfff,3.4]]){
  const sun=new T.DirectionalLight(c,p);sun.position.set(x,y,z);scene.add(sun)
 }
 return {scene,cam,actor,vest:brassVest(actor.b.Chest)}
}
export function fitting(ui,h,btn){
 const g=ui.G,canvas=h('canvas',{width:408,height:528,tabindex:0,'aria-label':'主角，拖曳或按左右鍵旋轉'});
 const hint=h('small',{'aria-live':'polite'},'準備模型中…');
 const front=btn('正面',()=>draw(0)),back=btn('背面',()=>draw(Math.PI));
 const outfit=btn('試穿護胸',()=>{
  ui.tryArmor=!ui.tryArmor;draw(ui.turn)
 });
 const zoom=btn('近看',()=>{ui.closeUp=!ui.closeUp;draw(ui.turn)});
 const controls=[front,back,outfit,zoom];
 controls.forEach(b=>b.disabled=true);
 let model,renderer,x,frame;
 function draw(angle){
  if(!model||!canvas.isConnected)return;
  ui.turn=angle;
  const {scene,cam,actor}=model;
  actor.root.rotation.y=angle;
  model.vest.visible=!!ui.tryArmor;
  outfit.textContent=ui.tryArmor?'卸下護胸':'試穿護胸';
  zoom.textContent=ui.closeUp?'全身':'近看';
  cam.zoom=ui.closeUp?1.85:1;cam.position.y=ui.closeUp?1.65:1.19;cam.updateProjectionMatrix();
  renderer.render(scene,cam);
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,408,528);ctx.drawImage(renderer.domElement,0,0);
  hint.textContent=(ui.tryArmor?'鉚釘護胸':'旅行外衣')+' · 拖曳旋轉，僅供試穿';
 }
 ui.releasePortrait=()=>{cancelAnimationFrame(frame);model=null;renderer?.renderLists.dispose()};
 (ui.fittingModel??=makeDoll(g.A.glb.hero)).then(m=>{
  if(!canvas.isConnected||canvas.closest('[hidden]'))return;
  renderer=ui.dollRenderer??=new T.WebGLRenderer({alpha:true,antialias:true});
  renderer.setSize(408,528,false);model=m;draw(ui.turn??-.34);
  controls.forEach(b=>b.disabled=false);
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);x=e.clientX};
  canvas.onpointermove=e=>{
   if(x==null)return;
   ui.turn+=(e.clientX-x)*.025;x=e.clientX;
   cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>draw(ui.turn))
  };
  canvas.onlostpointercapture=()=>x=null;
  canvas.onkeydown=e=>{
   if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();draw(ui.turn+(e.key==='ArrowLeft'?-.28:.28))}
  }
 }).catch(err=>{
  ui.fittingModel=null;console.warn(err);
  if(canvas.isConnected){hint.textContent='模型無法顯示，重新開啟角色頁可重試';canvas.hidden=true;controls.forEach(b=>b.hidden=true)}
 });
 return h('section',{cls:'passport fitting'},canvas,h('div',{},
  h('small',{},'FLOOR 052　 /　 Lv. '+g.p.lv),
  h('strong',{},document.querySelector('#stat .who span')?.textContent||'旅人'),
  h('p',{},'裝備均值 +'+mean(g)+' · 攻擊 '+Math.round(g.p.atk)),
  h('small',{},'主角 · 外觀預覽'),h('div',{cls:'tryOn'},controls),hint))
}
