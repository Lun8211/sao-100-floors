// MIT · ai_assisted: true · human_reviewed: false
// Optional desktop look-dev controls. Gameplay and the common almanac keep their own time.
import {streetCycle} from './street-cycle.js';
import * as T from 'three';
import {rainTraces} from './rain-traces.js';
import {lanternPass} from './dusk-pass.js';

export function streetLightStudy({renderer,scene,camera,canvas,group,sun,hemi,params}){
  const root=document.documentElement;
  // Only mount the comparison controls for a requested study. The normal
  // game always starts in automatic mode without an extra HUD.
  const requested=params.get('look')||root.dataset.look;
  const names=['A','B','C','auto'],labels=['原版','夕照','雨後','隨天候'];
  const lab=names.includes(requested);
  let choice=lab?requested:'auto',live={active:false},frozen=false,pass;
  const sample=streetCycle();
  const quiet=matchMedia('(prefers-reduced-motion: reduce)');
  const buttonBar=document.createElement('div');
  buttonBar.id='study';buttonBar.setAttribute('role','group');buttonBar.setAttribute('aria-label','月桂城光影比較');

  const buttons=labels.map((label,i)=>{
    const b=document.createElement('button');
    b.type='button';b.innerHTML=(i<3?'<b>'+names[i]+'</b>':'')+label;b.title=(i===3?'F10':'F'+(6+i))+'　'+label;
    b.addEventListener('click',()=>{switchTo(i);canvas.focus({preventScroll:true})});
    buttonBar.append(b);return b;
  });
  // Compare the same five angles while the real street keeps moving.
  // Only the render step borrows the camera. Input and navigation still
  // refer to the player, and a movement key cancels the view immediately.
  const townStops=[
    ['南門',[0,2.04,1.6],[0,5.92,19.45],54],
    ['花冠鋪',[1,1.87,-2.08],[-6.28,4.20,4.54],61],
    ['拱窗',[-1.19,.99,-.55],[.37,2.18,20.2],60],
    ['石板路',[2.33,1.1,-1.44],[-4.16,1.51,6.85],58],
    ['迎賓街',[.3,1.47,-5.6],[1,3.49,17.1],57]
  ];
  const shoreStops=[
    ['星降湖',[9.3,1.58,1.3],[23,2.35,1.1],56],
    ['白尾',[10.5,.94,3.12],[21,1.93,3.23],55],
    ['廊橋',[4.23,2.95,7.21],[22,2.5,.83],63]
  ];
  let angle=-1,stops=townStops,lake=null;
  const hud=document.getElementById('hud'),saved=camera.clone();
  const view=document.createElement('button'),back=document.createElement('button');
  view.type=back.type='button';view.className='study-view';
  view.title='F9　切換取景位置';back.textContent='回遊戲';back.title='Esc　回到角色';
  function frameAt(i){
    angle=i;
    hud.classList.toggle('framing',i>=0);
    back.hidden=i<0;
    view.textContent=i<0?'看'+stops[0][0]:stops[i][0]+'　›';
    view.setAttribute('aria-label',i<0?'看'+stops[0][0]:stops[i][0]+'，換下一景');
  }
  const nextView=()=>frameAt((angle+1)%stops.length);
  view.onclick=()=>{nextView();canvas.focus({preventScroll:true})};
  back.onclick=()=>{release();canvas.focus({preventScroll:true})};
  buttonBar.append(view,back);
  if(lab)hud.append(buttonBar);
  frameAt(-1);
  function release(){
    if(angle>=0)frameAt(-1);
    if(lake?.preview)switchTo(3);
  }
  canvas.addEventListener('pointerdown',release);
  function preview(avatar,draw){
    saved.copy(camera);
    const [,eye,focus,fov]=stops[angle],visible=avatar.visible;
    try{
      camera.position.set(...eye);camera.lookAt(...focus);camera.fov=fov;
      camera.clearViewOffset();camera.updateProjectionMatrix();camera.updateMatrixWorld();
      avatar.visible=false;draw();
    }finally{
      camera.copy(saved);avatar.visible=visible;
    }
  }
  function switchTo(i){
    if(lake){
      if(i<2)return;
      lake.watch(i===2);
      frameAt(i===2?0:-1);
    }else{
      choice=names[i];if(lab)root.dataset.look=choice;
    }
    buttons.forEach((b,n)=>b.setAttribute('aria-pressed',n===i?'true':'false'));
  }
  switchTo(names.indexOf(choice));
  function key(e){
    const i=['F6','F7','F8','F10'].indexOf(e.code);
    if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||buttonBar.hidden||frozen||
       (e.target!==canvas&&!buttonBar.contains(e.target)))return;
    if(i>=0||e.code==='F9'){
      e.preventDefault();
      if(e.repeat)return;
      if(i>=0)switchTo(i);else nextView();
      canvas.focus({preventScroll:true});
    }else if(angle>=0){
      if(e.code==='Escape')e.preventDefault();
      else if(e.target!==canvas||e.code==='Tab')return;
      release();
    }
  }
  if(lab)window.addEventListener('keydown',key,true);
  let traces;
  const sky=group.getObjectByName('天光・薄暮').material.uniforms;
  const baseCamera={left:-19,right:19,top:22,bottom:-22,far:78};
  const inTown=g=>g.zone==='outside'&&g.p.z>=-21;
  const enabled=g=>inTown(g)&&(choice==='B'||choice==='C');
  function select(g,blocked){
    frozen=blocked;
    const shore=lab&&g.zone==='lake'?g.site.site:null;
    if(shore!==lake){
      release();lake=shore;
      stops=lake?shoreStops:townStops;
      buttons[0].hidden=buttons[1].hidden=!!lake;
      buttons[2].innerHTML=lake?'<b>F8</b>月下觀鯨':'<b>C</b>雨後';
      buttons[2].title=lake?'F8　重看近滿月掠水，不改世界時間':'F8　雨後';
      switchTo(lake?3:names.indexOf(choice));frameAt(-1);
    }
    buttonBar.hidden=blocked||(!inTown(g)&&!lake)||!!g.fishing||g.vista>0;
    if(buttonBar.hidden)release();
    const next=sample(g.climate,choice,inTown(g));
    if(next.wet>0)traces??=rainTraces(group);
    traces?.setVisible(next.wet>0);
    if(next.active!==live.active){
      const frustum=sun.shadow.camera;
      Object.assign(frustum,!next.active?baseCamera:{left:-14,right:14,top:11,bottom:-9,far:78});
      frustum.updateProjectionMatrix();
    }
    live=next;
    if(lab){
      const text=live.rain?'雨中':live.wet?'雨後':live.night>.5?'夜色':live.dusk>.2?'暮光':'天光';
      const label=lake?'隨天候':choice==='auto'?'自動・'+text:'隨天候';
      if(buttons[3].textContent!==label)buttons[3].textContent=label;
    }
    // The existing light rig updates per minute. Only a changing wetness
    // amount goes to the shader on every frame.
    return live.active?choice:'A';
  }
  const tint=new T.Color();
  function light(){
    const {manual,night,dusk,cloud,dir}=live;
    if(manual){
      sun.position.set(3.75,12.5,42);
      sun.color.set(0xffbf7e);sun.intensity=4.18;
      hemi.color.set(0xe1e2ff);hemi.intensity=1.26;
      scene.fog=new T.Fog(0xb993a0,15,live.wet?121:139);
      sky.clouds.value=.99;sky.night.value=0;
      return;
    }
    // The fanlight key belongs exclusively to the two art previews. In the
    // world, the sun always follows the common east/west direction.
    const day=1-night;
    sun.position.set(dir[0],Math.max(.13,dir[1]),dir[2]).normalize().multiplyScalar(39);
    sun.color.set(0xffefd9).lerp(tint.set(0xffb370),dusk).lerp(tint.set(0x9abfff),night);
    sun.intensity=(2.48+1.4*dusk)*(1-.68*cloud)*day+.16*night;
    hemi.color.set(0xd3eeff).lerp(tint.set(0xebdbff),dusk).lerp(tint.set(0xa7caff),night);
    hemi.intensity=(1.32-.17*cloud)*day+.55*night;
    scene.fog.color.set(0x9cb3c8).lerp(tint.set(0xc79290),dusk).lerp(tint.set(0x27355d),night);
    scene.fog.near=14;scene.fog.far=133-32*cloud;
    sky.clouds.value=1-.475*cloud;
    sky.night.value=night;
  }
  function render(t){
    pass??=lanternPass(renderer,scene,camera,group,sun);
    if(!live.manual)sky.dusk.value=.12+.88*live.dusk;
    pass.render(live,t,quiet.matches||document.body.classList.contains('still'));
  }
  return {
    enabled,select,light,preview,render,
    get state(){return live},get castCount(){return pass?.castCount??0},
    get framing(){return angle>=0},get active(){return live.active},
    dispose(){
      window.removeEventListener('keydown',key,true);
      canvas.removeEventListener('pointerdown',release);release();
      buttonBar.remove();traces?.dispose();pass?.dispose();
    }
  };
}
