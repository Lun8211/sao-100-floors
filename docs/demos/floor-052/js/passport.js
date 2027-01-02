// 八驛行旅簿與秤徽共用同一組街景印記。只在開頁與轉動時繪製。
import * as T from 'three';
import {Kit,mat4 as M} from './build.js';
import {seas,streetActions,routes,accents} from './routes.js';
import {mean} from './temper.js';
export function streetMark(i){
 return {kind:'street',id:'street-'+i,x:-3.45,z:141,name:streetActions[i]}
}
export function collected(s){
 return seas.filter((_,i)=>s.marks[streetMark(i).id]===1).length
}
export function passport(ui,h){
 const g=ui.G,w=g.crossing;
 const canvas=h('canvas',{width:320,height:320,tabindex:0,'aria-label':'行旅秤徽，左右拖曳或按方向鍵旋轉'});
 const counter=collected(w.s);
 const title=h('div',{},h('small',{},'FLOOR 052　 /　 Lv. '+g.p.lv),h('strong',{},document.querySelector('#stat .who span')?.textContent||'旅人'),
  h('p',{},'裝備均值 +'+mean(g)+'　·　攻擊 '+Math.round(g.p.atk)),h('p',{},'驛印 '+counter+' / 8　·　風印 '+w.seals+' / 8'),h('small',{},'拖曳旋轉秤徽'));
 requestAnimationFrame(()=>{
  if(!canvas.isConnected||!ui.pan||canvas.closest('[hidden]'))return;
  try{
   const r=ui.dollRenderer??=new T.WebGLRenderer({alpha:true,antialias:true});
   r.setSize(320,320,false);
   const scene=new T.Scene(),cam=new T.OrthographicCamera(-1.44,1.44,1.44,-1.44,.1,12);
   cam.position.z=5;
   const k=new Kit(),gold=0xf6be60,bright=0xffeac1;
   k.cyl('crest',1.17,1.17,.2,M(0,0,0,Math.PI/2),0x1e4652,64);
   for(const s of [-1,1])k.at(M(0,0,0,0,s<0?Math.PI:0),()=>{
    for(const radius of [1.15,.89])k.add('crest',new T.TorusGeometry(radius,.04,8,64),M(0,0,.11),gold);
    for(let n=0;n<8;n++){
     const a=n*Math.PI/4,got=w.s.marks[streetMark(n).id]===1;
     k.add('crest',new T.OctahedronGeometry(.113),M(Math.sin(a)*1.02,Math.cos(a)*1.02,.126,0,0,-a),got?accents[n]:0x6a8990)
    }
    k.box('crest',.064,1.19,.1,M(0,0,.15),gold);
    k.box('crest',1.34,.068,.11,M(0,.26,.17),bright);
    k.box('crest',.64,.094,.13,M(0,-.56,.15),gold);
    k.add('crest',new T.OctahedronGeometry(.17),M(0,.5,.18),gold);
    for(const a of [-1,1]){
     for(const b of [-1,1])k.beam('crest',[a*.51,.26,.16],[a*.51+b*.23,-.2,.16],.027,.04,bright);
     k.cyl('crest',.1,.272,.18,M(a*.51,-.28,.15),gold,12)
    }
   });
   const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.46,roughness:.29});
   const emblem=k.build({crest:mat});scene.add(emblem,new T.HemisphereLight(0xfff5df,0x9acbef,2.4));
   const sun=new T.DirectionalLight(0xffedce,3.1);sun.position.set(-3,4,4);scene.add(sun);
   const ctx=canvas.getContext('2d');
   let x=null;
   function draw(turn){
    ui.crestAngle=turn;emblem.rotation.set(.09,turn,-.06);r.render(scene,cam);
    ctx.clearRect(0,0,320,320);ctx.drawImage(r.domElement,0,0)
   }
   ui.releasePortrait=()=>{emblem.traverse(o=>o.geometry?.dispose());mat.dispose();r.renderLists.dispose()};
   draw(ui.crestAngle??-.26);
   canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);x=e.clientX};
   canvas.onpointermove=e=>{if(x!=null){draw(ui.crestAngle+(e.clientX-x)*.025);x=e.clientX}};
   canvas.onlostpointercapture=()=>x=null;
   canvas.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();draw(ui.crestAngle+(e.key==='ArrowLeft'?-.28:.28))}}
  }catch{canvas.hidden=true;title.lastChild.textContent='行旅秤徽'}
 });
 return h('section',{cls:'passport'},canvas,title)
}
export function album(ui,h,btn){
 const w=ui.G.crossing;
 const cards=seas.map((row,i)=>{
  const m=streetMark(i),here=w.i===i,done=w.s.marks[m.id]===1;
  const card=h('article',{},h('small',{},String(i+1).padStart(2,'0')+'　'+(done?'已收印':w.s.seen[i]?'已抵達':'未抵達')),
   h('strong',{},row[1]),h('p',{},m.name),btn(here?'追蹤銅環':'前往'+row[1],()=>here?w.track(m):w.go({...routes[i],track:m.id})));
  card.style.setProperty('--tone','#'+accents[i].toString(16).padStart(6,'0'));
  return card
 });
 return [h('div',{cls:'routeRow'},h('strong',{},'八驛行旅簿　'+collected(w.s)+' / 8'),btn('回角色',()=>ui.open('bag'))),
  h('p',{cls:'routeTip'},'從驛牌朝北，操作左側銅環收集驛印。風印另在東支路取得。'),h('div',{cls:'routeAlbum'},cards)]
}
export function padControl(ui,h){
 const value=ui.set.padSize||100;
 const text=h('span',{},'觸控按鍵大小　'+value+'%');
 const size=h('input',{type:'range',min:'75',max:'115',step:'5',value:String(value),'aria-label':'觸控按鍵大小'});
 size.oninput=()=>{ui.set.padSize=+size.value;ui.apply();text.textContent='觸控按鍵大小　'+ui.set.padSize+'%'};
 return h('label',{cls:'routeRow padControl'},text,size)
}
