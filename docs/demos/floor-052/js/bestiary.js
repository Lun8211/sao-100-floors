import {pen} from './lang.js';
import {warden} from './warden.js';
import * as T from 'three';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {BOSS} from './data.js';
import {chiefHP,charts,chiefs,beasts,seas,hidden} from './routes.js';
import {crown} from './crests.js';


const stories=[
 '司秤塔的重鏈牽著牠的下顎。把牠引向較輕的一側，鏈子繃緊時就有破綻。',
 '最後一位監倉人離去前，命令牠守住多出來的那斗麥。',
 '牠咬斷北翼的木軸，用嵌進門牙的銅片磨出火花。',
 '車隊把牠的蛻殼磨成紅粉，畫在繞過隘口的路牌上。',
 '爐火熄了以後，牠的臂錘還在重複敲打同一塊磚。',
 '角尖朝向山壁時，別站在坡下。第一聲巨響只是前兆。',
 '夜裡跟著金色尾光走的人，總在天亮時回到原地。',
 '秤匠離開那天，把最後一枚印藏進了守衛的胸甲。',
 '守窯人把牠的足跡當成火星。直到第四箱的封蠟融開。',
 '牠在找一盞沒有掛上樹的燈。肩甲上的燈芯已燃了十年。',
 '井下有座倒著長的銅山。每天少一塊的地方，隔天便會多出一道角痕。'
];
export function entries(g){
 const w=g.crossing;
 return [{name:BOSS.name,type:'boss',group:'守層首領',area:'司秤塔・大秤房',hp:BOSS.per*BOSS.bars,done:g.Q.i>=14,condition:'循主線進入大秤房，四件裝備平均 +10 可破銅甲。'},...chiefs.map((name,n)=>{
  const isHidden=n>=7,i=isHidden?hidden[n-7]:n,done=!!w.s.fallen[n],count=isHidden?Math.min(4,w.boxes(i)):4;
  const mark=charts[i].find(m=>m.kind==='chief'&&m.n===n);
  return {name,type:beasts[n],group:isHidden?'隱藏首領':'野外首領',area:seas[i][1],hp:chiefHP(n),done,
   condition:isHidden?'當地封蠟貨箱 '+count+' / 4　'+(count<4?'集滿後前往西北方。':'西北方已開放。'):'從驛站往北，沿中央道路穿過拱門。',
   target:!done&&count===4&&w.i===i?mark:null}
 })]
}

// 圖鑑只渲染模型副本，不建立戰鬥實體，也不寫入討伐進度。
function model(ui,c,id,type){
 if(!c.isConnected||!ui.pan)return;
 const r=ui.dollRenderer??=new T.WebGLRenderer({alpha:true,antialias:true});
 r.setSize(c.width,c.height,false);
 const scene=new T.Scene(),body=clone(ui.G.A.glb[type].scene),pivot=new T.Group();
 const bones={};
 if(!id)body.traverse(o=>{if(o.isBone)bones[o.name]=o});
 const armor=id?crown({m:body,base:type},id-1):warden({m:body,b:bones,H:{g:new T.Group()}});
 ui.releasePortrait=()=>{armor?.dispose();body.traverse(o=>o.skeleton?.dispose());r.renderLists.dispose()};
 body.updateMatrixWorld(true);
 body.traverse(o=>{if(o.isMesh)o.frustumCulled=false;if(o.isSkinnedMesh)o.skeleton.update()});
 const bounds=new T.Box3().setFromObject(body,true),size=bounds.getSize(new T.Vector3());
 body.position.sub(bounds.getCenter(new T.Vector3()));pivot.add(body);scene.add(pivot);
 const half=Math.max(size.y*.63,Math.hypot(size.x,size.z)*.33),w=half*c.width/c.height;
 const camera=new T.OrthographicCamera(-w,w,half,-half,.01,half*30);
 camera.position.set(0,half*.86,half*9);camera.lookAt(0,0,0);
 const key=new T.DirectionalLight(0xffdfb2,2.45),rim=new T.DirectionalLight(0xa8edff,3);
 key.position.set(3,5,4);rim.position.set(-3,2,-4);scene.add(key,rim,new T.HemisphereLight(0xfffaff,0xacc9ef,1.97));
 const ctx=pen(c.getContext('2d'));
 function draw(){r.render(scene,camera);ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(r.domElement,0,0)}
 pivot.rotation.y=type==='boss'?.72:type==='rat'?-.87:-.42;draw();
 let last=null;
 c.onpointerdown=e=>{last=e.clientX;c.setPointerCapture(e.pointerId)};
 c.onpointermove=e=>{if(last!==null){pivot.rotation.y+=(e.clientX-last)*.026;last=e.clientX;draw()}};
 c.onlostpointercapture=()=>last=null;
 c.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();pivot.rotation.y+=e.key==='ArrowLeft'?-.35:.35;draw()}}
}
export function bestiary(ui,h,pick){
 const data=entries(ui.G),view=h('section',{cls:'bossGuide'}),info=h('div'),total=data.filter(q=>q.done).length;
 function step(d){pick.selectedIndex=((pick.selectedIndex<data.length?pick.selectedIndex:0)+d+data.length)%data.length;pick.onchange()}
 const head=h('div',{cls:'routeRow'},h('strong',{},'首領圖鑑　'+total+' / '+data.length+' 已討伐'),h('div',{},
  ...[-1,1].map(d=>h('button',{cls:'chip','aria-label':d<0?'上一位首領':'下一位首領',on:()=>step(d)},d<0?'‹':'›'))));
 function update(id){
  ui.releasePortrait?.();ui.releasePortrait=null;
  const q=data[id];view.hidden=!q;view.replaceChildren();info.replaceChildren();
  if(!q){info.append(h('button',{cls:'chip',on:()=>step(0)},'返回首領圖鑑'));return}
  const c=h('canvas',{width:640,height:320,tabindex:0,'aria-label':q.name+'，拖曳或用方向鍵旋轉'});
  const hint=h('small',{},'↔ 拖曳旋轉');
  view.append(c,h('b',{},String(id+1).padStart(2,'0')+'　'+q.group),h('i',{},q.done?'已討伐':'未討伐'),hint);
  info.append(h('div',{cls:'routeRow'},h('strong',{},q.area),h('b',{},'HP '+q.hp.toLocaleString('en-US'))),h('small',{},q.condition),
   h('details',{},h('summary',{},'押運手記'),h('p',{},stories[id])));
  if(q.target)info.append(h('button',{cls:'chip',on:()=>ui.G.crossing.track(q.target)},'追蹤這位首領'));
  requestAnimationFrame(()=>{try{model(ui,c,id,q.type)}catch(e){hint.textContent='模型暫時無法顯示';console.warn(e)}})
 }
 return {head,view,info,update}
}
