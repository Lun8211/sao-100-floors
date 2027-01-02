// MIT · ai_assisted: true · human_reviewed: true
// S37 runs the camera, entrance, shutter, poses, image preview and download.
// Only photo doubles move. The live actors, save and combat rig keep their state.
import * as THREE from 'three';
import {createGroupPhoto} from '../../shared/group-photo/group-photo.js';
import {PHOTO_DEFAULTS,placeParty,frameShot,layoutFor} from '../../shared/group-photo/group-photo-core.js';
import {createActor} from './actors.js';
import {portraitStyle} from './photo-style.js';

// Framing bounds of the four places a portrait opens from, in each place's own
// ground coordinates. ground: [x0,x1,z0,z1], level floor a double may stand or
// walk on, held a body's half width off rails and edges. blocks: props inside it.
// reach: metres in front of the leader where the lens has stood clear of walls.
export const venues={
  street:{x:0,z:9.8,ground:[-3.4,3.4,5.5,13.6],blocks:[],reach:4.9},
  // Pier boards between the two rails, less the barrel stacks at either side.
  lake:{x:6.18,z:1,ground:[4.2,10.3,-1.2,3.2],blocks:[[6,8.4,1.97,3.5],[8.05,10.1,-1.4,-.14]],reach:4.9},
  // The overlook deck inside its north and south handrails.
  bluff:{x:10.4,z:-33.5,ground:[8.9,12,-35.2,-31.8],blocks:[],reach:4.9},
  ball:{x:0,z:-4,ground:[-7,7,-6.5,8],blocks:[],reach:11}
};
// Faces, raised hands and wreath keep this share of half the picture's width
// (and of half its height, above them) clear: 9 % of the full width per side.
export const SAFE=.18;
// A place name longer than this is cut with an ellipsis before it is printed.
export const stamp=(text,most=28)=>{
  const glyphs=[...String(text??'')];
  return glyphs.length>most?glyphs.slice(0,most-1).join('')+'…':glyphs.join('');
};

// Reserve space for the entire pose cycle. Rain's rig is 0.96 scale,
// Zhou keeps her elbow close, Oak waves with an extended arm.
const reachByActor={partner:.06,zhou:.025,oak:.105};
export function spacing(team,pose){
  const arms=team.slice(0,2).reduce((n,id)=>n+reachByActor[id],0);
  const shorter=team.includes('partner');
  const spread=({salute:0,heart:.025,wave:.07,cheer:.095})[pose];
  return {side:.685+arms*.52+spread,back:(shorter?.125:.18)+spread*.35};
}
export function composition(at,{ball=false,aspect=16/9,team=null}={}){
  const heading=at.heading||0;
  const name=ball?'ball':at.venue||Object.keys(venues).find(k=>k!=='ball'&&Math.hypot(venues[k].x-at.x,venues[k].z-at.z)<3)||null;
  const place=name?venues[name]:null;
  const free=(x,z)=>{
    if(at.free&&at.free(x,z)===false)return false;
    if(!place)return true;
    const [x0,x1,z0,z1]=place.ground;
    return x>=x0&&x<=x1&&z>=z0&&z<=z1&&!place.blocks.some(([a,b,c,d])=>x>a&&x<b&&z>c&&z<d);
  };
  const defaults={side:.73,back:.18,inward:11,offstage:1.64,chest:1.26,halfFov:ball?52:35,fullFov:PHOTO_DEFAULTS.fullFov};
  if(team){
    const {side,back}=spacing(team,'cheer');
    Object.assign(defaults,{side,back,tallSide:side,tallBack:back});
  }
  const d=()=>({...PHOTO_DEFAULTS,...defaults});
  const landmark=ball?{at:[at.x-12*Math.sin(heading),at.z-12*Math.cos(heading)]}:null;
  const party=placeParty({at:[at.x,at.z],heading,count:3,free,...layoutFor(aspect,d())});
  const room=party.layout==='trio'&&free(at.x,at.z);
  // A companion walks in over clear floor only. The longer clear side sets the
  // walk. The shared entrance fades the other one in where its path is shut.
  const rx=-Math.cos(heading),rz=Math.sin(heading);
  const runs=party.spots.filter(spot=>spot.slot!=='center').map(spot=>{
    const s=spot.slot==='left'?1:-1;
    let far=0;
    for(let next=.1;far<1.64&&free(spot.x+s*rx*next,spot.z+s*rz*next);next=Math.min(1.64,far+.1))far=next;
    return +far.toFixed(2);
  });
  defaults.offstage=Math.min(1.64,Math.max(.5,...runs));
  // Keep the lens inside the place: a narrow window asks the shared full view
  // to stand further back, so widen its angle until it stays within reach.
  const reach=place?.reach??Infinity;
  const lens=framing=>{
    const shot=frameShot({spots:party.spots,ground:at.y||0,heading,framing,aspect,landmark:framing==='full'?landmark:null,d:d()});
    return (shot.pos[0]-at.x)*Math.sin(heading)+(shot.pos[2]-at.z)*Math.cos(heading);
  };
  if(room&&aspect>=1)for(const [framing,key] of [['half','halfFov'],['full','fullFov']]){
    while(lens(framing)>reach&&defaults[key]<72)defaults[key]+=1;
  }
  return {name,room,free,defaults,landmark,reach,runs,spots:party.spots,lens,
    raise:id=>id==='cheer'?.28:.08};
}

// Margins of a set of {at:Vector3,r} marks in the camera's picture, as shares
// of half its width and height (0 touches the edge, negative is cut off).
export function margins(camera,marks){
  camera.updateMatrixWorld();
  const tan=Math.tan(camera.fov*Math.PI/360),v=new THREE.Vector3(),inverse=camera.matrixWorld.clone().invert();
  let left=9,right=9,top=9,depth=0;
  for(const {at,r} of marks){
    v.copy(at).applyMatrix4(inverse);
    const far=Math.max(.05,-v.z),h=tan*far,w=h*camera.aspect;
    left=Math.min(left,1+(v.x-r)/w);right=Math.min(right,1-(v.x+r)/w);top=Math.min(top,1-(v.y+r)/h);
    depth+=far/marks.length;
  }
  return {left,right,top,depth};
}

// The still only: when a raised hand or a tall head comes nearer an edge than
// SAFE, slide the lens sideways until both sides match, then step it back, by
// at most `room` metres, until the tight side and the top are clear. With no
// floor left behind the lens, open its angle for the rest.
// A pose that already fits is left exactly as the shared camera framed it.
export function fitStill(camera,marks,{safe=SAFE,room=Infinity}={}){
  const before=margins(camera,marks);
  let pan=0,back=0,now=before;
  if(marks.length&&Math.min(before.left,before.right,before.top)<safe){
    const tan=Math.tan(camera.fov*Math.PI/360),axis=new THREE.Vector3();
    if(Math.min(before.left,before.right)<safe){
      pan=(before.left-before.right)/2*tan*before.depth*camera.aspect;
      camera.position.addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld,0),pan);
      now=margins(camera,marks);
    }
    let tight=Math.min(now.left,now.right,now.top);
    if(tight<safe){
      back=Math.max(0,Math.min(room,now.depth*((1-tight)/(1-safe)-1)));
      camera.position.addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld,2),back);
      now=margins(camera,marks);
      tight=Math.min(now.left,now.right,now.top);
    }
    if(tight<safe-1e-4){
      camera.fov=Math.atan(tan*(1-tight)/(1-safe))*360/Math.PI;
      camera.updateProjectionMatrix();
      now=margins(camera,marks);
    }
  }
  return {pan,back,fov:camera.fov,before,after:now};
}

// What must stay inside the frame, as spheres on one double: the head with
// its hair and wreath, both fists and both elbows.
export function marksOf(object){
  object.updateMatrixWorld(true);
  const tall=object.scale.y,list=[];
  // Frame the visible double. The original controller still has its own hands.
  const rig=object.getObjectByName('SwordsmanV4')?.skeleton;
  const names={Head:'Head',RightHand:'HandR',LeftHand:'HandL',RightForeArm:'ForearmR',LeftForeArm:'ForearmL'};
  const at=name=>(rig?.getBoneByName(names[name])??object.getObjectByName(name))
    .getWorldPosition(new THREE.Vector3());
  const head=at('Head');
  head.y+=.13*tall;
  list.push({at:head,r:.19*tall,head:true});
  for(const [name,r] of [['RightHand',.13],['LeftHand',.13],['RightForeArm',.08],['LeftForeArm',.08]]){
    list.push({at:at(name),r,hand:name.endsWith('Hand')});
  }
  return list;
}

export function standIn(scene, id, outfit, at, ball, team, plan, visitMaps=null) {
  const actor=createActor(id), object=actor.root;
  if(id==='hero')actor.equip(outfit);
  // The ballroom renderer lasts one visit. Its texture listeners must not
  // stay on the cached street atlas. Share the canvas, but keep one clone
  // per atlas alive through the last draw, including the returning dancers.
  const localMaps=visitMaps??new Map();
  if(ball)object.traverse(part=>{
    part.layers.enable(1);
    const map=part.material?.map;
    if(!map)return;
    if(!localMaps.has(map))localMaps.set(map,map.clone());
    part.material.map=localMaps.get(map);
  });
  scene.add(object);
  let gone=false;
  const drop=()=>{
    if(gone)return;
    gone=true;
    actor.dispose();
    if(!visitMaps){
      for(const map of localMaps.values())map.dispose();
      localMaps.clear();
    }
  };
  const play=(time,dt,speed=0)=>actor.update(time,dt,{speed,sheathed:true});
  return {
    id, object, where:()=>at,
    place({x,y,z,heading}){
      object.position.set(x,y,z);
      object.rotation.y=heading;
    },
    walk({time,dt,speed}){play(time,dt,speed)},
    pose(pose,step){
      // S37 places doubles at their reserved spots every frame. Ease in
      // a few cm for compact gestures, respecting the actual camera yaw.
      if(id!=='hero'){
        const target=spacing(team,pose.id);
        const pos=object.position,side=step.slot==='left'?1:-1;
        const heading=object.rotation.y-side*THREE.MathUtils.degToRad(plan.defaults.inward);
        const dx=side*(plan.defaults.side-target.side);
        const dz=plan.defaults.back-target.back;
        const t=THREE.MathUtils.smoothstep(step.since,0,.32);
        const x=pos.x+t*(Math.cos(heading)*dx+Math.sin(heading)*dz);
        const z=pos.z+t*(-Math.sin(heading)*dx+Math.cos(heading)*dz);
        if(plan.free(x,z)){pos.x=x;pos.z=z}
      }
      play(step.time,step.dt);
      actor.pose(pose,step);
    },
    face:weights=>actor.face(weights),
    opacity(value){object.visible=value>.01},
    marks:()=>marksOf(object),
    leave:drop,
    release:drop
  };
}

function element(parent,tag,className,text){
  const node=document.createElement(tag);
  node.className=className;
  if(text)node.textContent=text;
  parent.append(node);
  return node;
}

export function createPortrait({renderer,scene,camera,ball=false,hero,english=()=>false,
  onKeep,onMetrics,renderStill,afterStill}){
  const L=(zh,en)=>english()?en:zh;
  const teams=[
    ['partner','zhou','小雨與舟','Rain & Zhou','候鯨舞伴','Dance partners'],
    ['partner','oak','小雨與樫','Rain & Oak','花冠門的約定','Crown Gate'],
    ['oak','zhou','樫與舟','Oak & Zhou','盾與劍','Shield & sword']
  ];
  let shutterWait=0;
  let modal=null, session=null, closing=false, lens=null, showCaption=null, stage=null;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const canvas=renderer.domElement;
  const visitMaps=ball?new Map():null;

  // Whatever take() changed in the live scene goes back exactly once, on the
  // shared exit or on any failure before it: hidden actors, the fill light
  // and the doubles themselves.
  function clearStage(){
    const current=stage;
    stage=null;
    if(!current)return;
    current.fill.removeFromParent();
    current.fill.dispose();
    for(const [obj,visible] of current.saved)obj.visible=visible;
    for(const double of current.doubles)double.release();
  }
  function finish(){
    const current=session;
    session=showCaption=null;
    current?.dispose();
    clearStage();
    // The shared camera keeps its last print for tests. Its address was
    // revoked above, so drop the picture with it.
    if(current&&window.__groupPhoto)window.__groupPhoto=null;
    if(lens){
      camera.position.copy(lens.position);
      camera.quaternion.copy(lens.quaternion);
      camera.fov=lens.fov;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      lens=null;
    }
    if(!modal)return;
    modal.close();
    modal.remove();
    modal=null;
    canvas.focus({preventScroll:true});
  }
  function back(){
    if(!session)return finish();
    // The shared camera encodes the PNG asynchronously. Wait for it before
    // requesting the exit animation, otherwise a late preview can reopen.
    if(session.phase==='shoot'){if(closing)return finish();closing=true;return}
    if(session.phase!=='leave')session.close();
  }
  function label(at,team,shot){
    const text={
      wave:L('向鯨群揮手','Wave to the pod'),heart:L('雙手許願','Make a wish'),
      salute:L('撫胸禮','Hand over heart'),cheer:L('勝利歡呼','Three cheers')
    };
    return [at.title,L(team[2],team[3]),text[shot.pose]].join('  ·  ');
  }

  function captionPreview(at,team){
    const preview=modal.querySelector('.gp-preview:not([data-ready])');
    if(!preview)return;
    if(closing){back();return}
    preview.dataset.ready='true';
    preview.removeAttribute('role');
    preview.removeAttribute('aria-label');
    const card=preview.querySelector('.gp-card'),row=preview.querySelector('.gp-row');
    const shot=session.last, title=label(at,team,shot);
    const caption=element(card,'div','starfin-caption',title);
    card.insertBefore(caption,row);
    card.querySelector('img').alt=title;
    if(onKeep){
      const keep=element(row,'button','starfin-keep',L('收入旅店相簿','Keep in album'));
      keep.setAttribute('aria-live','polite');
      // One print per picture. The button keeps the keyboard while it writes
      // and afterwards, so it is marked busy or done but never disabled.
      let state='idle';
      keep.onclick=async()=>{
        if(state!=='idle')return;
        state='busy';
        keep.setAttribute('aria-disabled','true');
        keep.textContent=L('收藏中…','Saving…');
        try{
          const result=await onKeep(shot.blob,title,{receipt:true});
          keep.textContent=result?.message||result||L('已收藏','Saved');
          if(result?.saved===false){
            // A second tab can free a slot while this preview stays open.
            keep.removeAttribute('aria-disabled');
            state='idle';
          }else state='done';
        }catch{
          keep.removeAttribute('aria-disabled');
          keep.textContent=L('無法收藏，重試','Retry saving');
          state='idle';
        }
      };
    }
    row.querySelector('[data-gp=save]').focus({preventScroll:true});
  }

  // Numbers for ?diagnostics=1 only. Read while the lens is still where the
  // picture was taken from. edge: margins of faces and hands. cover: nearest
  // fist in front of a face, in face-plus-fist radii (under 1 overlaps).
  // blocked: scenery on the straight lines from the lens to the three heads.
  function inspect(doubles,fitted,plan){
    const all=doubles.flatMap(double=>double.marks()),heads=all.filter(mark=>mark.head),hands=all.filter(mark=>mark.hand);
    const eye=camera.position,round=n=>+n.toFixed(3);
    let cover=9,blocked=0;
    const v=new THREE.Vector3(),tan=Math.tan(camera.fov*Math.PI/360);
    const seen=mark=>{
      v.copy(mark.at).applyMatrix4(camera.matrixWorldInverse);
      return {x:v.x,y:v.y,far:-v.z};
    };
    for(const head of heads){
      const a=seen(head);
      for(const hand of hands){
        const b=seen(hand);
        if(b.far>a.far+.02)continue;
        cover=Math.min(cover,Math.hypot(a.x-b.x*a.far/b.far,a.y-b.y*a.far/b.far)/(head.r+.09));
      }
    }
    const mine=new Set(doubles.map(double=>double.object)),ray=new THREE.Raycaster();
    const shown=o=>{for(let n=o;n;n=n.parent){if(!n.visible||mine.has(n))return false}return true};
    for(const head of heads){
      const way=v.copy(head.at).sub(eye),far=way.length();
      ray.set(eye,way.normalize());ray.near=camera.near;ray.far=far-.35;
      if(ray.intersectObjects(scene.children,true).some(hit=>hit.object.isMesh&&shown(hit.object)))blocked++;
    }
    const {left,right,top}=fitted.after;
    return {place:plan.name,walk:plan.defaults.offstage,runs:plan.runs,fov:round(camera.fov),
      positions:doubles.map(({id,object:{position:p}})=>[id,round(p.x),round(p.z),plan.free(p.x,p.z)]),
      lens:round(Math.hypot(eye.x-doubles[0].object.position.x,eye.z-doubles[0].object.position.z)),
      edge:{left:round(left),right:round(right),top:round(top)},was:{left:round(fitted.before.left),right:round(fitted.before.right),top:round(fitted.before.top)},
      pan:round(fitted.pan),back:round(fitted.back),cover:round(cover),blocked,
      faces:heads.map(head=>{const a=seen(head);return [round(a.x/(tan*a.far*camera.aspect)),round(a.y/(tan*a.far)),round(head.r/(tan*a.far))]})};
  }

  async function take(at,team,plan){
    const saved=new Map(),doubles=[];
    for(const obj of [hero?.root,...(at.hide||[])]){
      if(obj&&!saved.has(obj)){saved.set(obj,obj.visible);obj.visible=false}
    }
    const {x,y,z,heading}=at;
    // A broader key than the standard portrait spotlight, so the outside
    // faces stay legible against the ballroom windows even at sunset.
    const fill=new THREE.PointLight(0xffead5,ball?6:4,5.8,1.5);
    fill.position.set(x+2.75*Math.sin(heading),y+2.2,z+2.75*Math.cos(heading));
    scene.add(fill);
    stage={saved,fill,doubles};
    const poses=(at.victory?['cheer','salute','heart','wave']:ball?['heart','wave','salute','cheer']:['wave','heart','salute','cheer'])
      .map(id=>({id,raise:plan.raise(id)}));
    const actor=id=>{
      const double=standIn(scene,id,{crown:at.crown||'',cuffs:!!at.cuffs},at,ball,team,plan,visitMaps);
      doubles.push(double);
      return double;
    };
    const leader=actor('hero');
    leader.place(at);
    lens=camera.clone();
    const enter=reduced.matches?.08:1.12;
    session=createGroupPhoto({
      THREE,renderer,scene,camera,leader,poses,root:modal,key:null,
      labels:{save:L('下載照片','Download PNG'),again:L('換姿勢','Next pose'),close:L('關閉','Close'),
        half:L('半身特寫','Portrait'),full:L('全身與風景','Full view')},
      companions:()=>team.slice(0,2),
      loadCompanion:async id=>actor(id),
      ground:()=>y,
      free:plan.free,
      landmarks:plan.landmark?[plan.landmark]:[],
      // A companion whose way in is shut appears in place while the other
      // one walks, so both entrances last as long as the walk.
      defaults:{...plan.defaults,enter,fade:enter,settle:reduced.matches?.025:.20,
        // Always keep at least one update in push after a reframe (max dt .16).
        push:reduced.matches?.18:.58,hold:.22},
      quality:{get pixelRatio(){return Math.min(2,2560/innerWidth,1600/innerHeight)}},
      faceLight:false,
      watermark:{title:'FLOOR 054',floor:stamp(at.title)},
      hideForShot:()=>clearStage,
      render(){
        // Fit the finished pose into the safe frame for this picture alone.
        // The shared camera returns to its own framing on the next update.
        const from=camera.position.clone(),angle=camera.fov;
        const ahead=(from.x-x)*Math.sin(heading)+(from.z-z)*Math.cos(heading);
        const fitted=fitStill(camera,doubles.filter(double=>double.object.visible).flatMap(double=>double.marks()),
          {room:Math.max(0,plan.reach-ahead)});
        camera.updateMatrixWorld();
        renderer.info.reset();
        if(renderStill)renderStill();else renderer.render(scene,camera);
        const {calls,triangles}=renderer.info.render;
        onMetrics?.({calls,triangles,get view(){return inspect(doubles,fitted,plan)}});
        camera.position.copy(from);
        if(camera.fov!==angle){camera.fov=angle;camera.updateProjectionMatrix()}
        camera.updateMatrixWorld();
      }
    });
    showCaption=()=>captionPreview(at,team);
    await session.open();
  }
  function open({x,y=0,z,heading=0,...options}){
    if(modal)return false;
    const at={x,y,z,heading,...options};
    closing=false;
    modal=element(document.body,'dialog','portrait54');
    element(modal,'style','',portraitStyle);
    modal.setAttribute('aria-label',L('紀念合照','Group photo'));
    modal.oncancel=e=>{e.preventDefault();back()};
    // Focus stays inside the native modal, including while the camera moves.
    modal.onkeydown=e=>{
      if(e.repeat&&['Enter','NumpadEnter','Space'].includes(e.code))e.preventDefault();
      if(e.key!=='Tab')return;
      const buttons=[...modal.querySelectorAll('button:enabled')];
      if(!buttons.length){e.preventDefault();return}
      const pos=buttons.indexOf(document.activeElement);
      if(pos<0||pos===(e.shiftKey?0:buttons.length-1)){
        e.preventDefault();
        buttons[e.shiftKey?buttons.length-1:0].focus();
      }
    };
    const planFor=team=>composition(at,{ball,aspect:innerWidth/Math.max(1,innerHeight),team});
    const pane=element(modal,'section','starfin-pick');
    const close=element(pane,'button','starfin-close','×');
    close.setAttribute('aria-label',L('關閉','Close'));
    close.onclick=back;
    element(pane,'div','starfin-place','054   /   '+at.title);
    if(!teams.some(team=>planFor(team).room)){
      // Nothing in the scene has changed yet. Esc, × and the button all
      // return the keyboard to the world as it was.
      pane.dataset.room='none';
      element(pane,'h2','',L('這裡站不下三個人','No room for three here'));
      element(pane,'p','starfin-why',L('兩旁沒有平地讓同伴並肩。往空曠處走幾步，再按 V。',
        'There is no level ground beside you. Step into the open and press V again.'));
      const leave=element(pane,'button','starfin-invite');
      element(leave,'span','',L('返回','Back'));
      element(leave,'small','','Esc');
      leave.onclick=back;
      modal.showModal();
      leave.focus({preventScroll:true});
      return true;
    }
    element(pane,'h2','',at.victory?L('討伐紀念合照','Victory portrait'):L('邀誰一起入鏡？','Who’s joining you?'));
    for(const team of teams){
      const invite=element(pane,'button','starfin-invite');
      invite.dataset.party=team.slice(0,2).join('-');
      element(invite,'span','',L(team[2],team[3]));
      element(invite,'small','',L(team[4],team[5]));
      invite.onclick=()=>{
        const plan=planFor(team);
        if(!plan.room){
          const tip=pane.querySelector('.starfin-tip');
          tip.setAttribute('role','alert');
          tip.textContent=L('這組同伴站不下，請換一組或按 Esc 返回。','No space for this pair. Choose another or press Esc.');
          return;
        }
        pane.remove();
        modal.classList.add('starfin-shoot');
        modal.focus({preventScroll:true});
        take(at,team,plan).catch(error=>{console.warn('F054 · portrait',error);finish()});
      };
    }
    element(pane,'div','starfin-tip',L('同伴就位後自動拍攝　·　Esc 返回','Automatic shutter  ·  Esc to return'));
    modal.showModal();
    pane.querySelector('.starfin-invite').focus({preventScroll:true});
    return true;
  }
  function update(dt){
    if(!session)return;
    const before=session.phase;
    session.update(Math.min(.16,dt));
    // The shared PNG encoder is asynchronous. Do not trap the player
    // in the shutter animation if the browser cannot allocate its canvas.
    shutterWait=session.phase==='shoot'?shutterWait+dt:0;
    if(shutterWait>12){
      console.warn('F054 · photo capture timed out');
      shutterWait=0;finish();return;
    }
    if(!session.busy)return finish();
    if(before!=='shoot'&&session.phase==='shoot')afterStill?.();
    if(session.phase==='preview')showCaption();
  }
  function dispose(){
    finish();
    if(!visitMaps)return;
    for(const map of visitMaps.values())map.dispose();
    visitMaps.clear();
  }
  return {open,update,dispose,get busy(){return !!modal},
    get staticView(){return !!modal&&(!session||session.phase==="preview")}
  };
}
