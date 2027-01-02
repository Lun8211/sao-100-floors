// MIT · ai_assisted: true · human_reviewed: true
// 居民精雕造型的 CPU 檢查：node --test floors/floor-054/tests/check-folk.mjs
// 原有測試沒有畫布，量的是原造型；這裡用 folk-probe.mjs 的畫布替身量新造型，兩邊都留著。
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {T,load,demo,triangles,skinOf,pose,faces,meshFaces,cut,crossings,gap,reach} from './folk-probe.mjs';
const {createActor}=await load('actors.js'),{selectFolk,folkSheet}=await load('folk.js');
const {seamShift}=await load('seam-shift.js'),{createPromenade}=await load('promenade.js'),{reflectedCast}=await load('reflected-cast.js');

// 每個角色一列，新角色在這裡加一列就會跑完通用檢查；角色專屬的檢查另開 check-folk-角色.mjs。
// sheet：folk.js 裡的樣板名；make：怎麼建（預設 createActor(列名)）；old：原造型面數；budget：面數範圍；
// hands：手的部位名；parts：必有的部位；carried：[拿著的部位,[不可切到的部位…]]；shawl：有半披肩可穿。
const FACE=['Face','Eyes','Lids','Lashes','Brows','Mouth','Ears'];
export const ROLES={
  hemo:{old:10674,budget:[15000,30000],hands:'Gloves',shawl:true,
    parts:['Dress','Cowl','Sleeves','Gloves','Apron','Belt','Legs','Basket','Shawl',...FACE,'Freckles','HairCap','Fringe','Back','Kerchief','Blossom'],
    carried:[['Basket',['Dress','Apron','Cowl','Legs','Belt','Shawl']],['Basket',['Sleeves']],['Basket',['Gloves']]]},
  baicen:{old:10152,budget:[15000,30000],hands:'Hands',shawl:true,
    parts:['Hands','Tunic','Scarf','Apron','Belt','Legs','Lantern','Shawl',...FACE,'HairCap','Fringe','Back','Cap'],
    carried:[['Lantern',['Tunic','Apron','Legs','Belt','Scarf','Shawl','Skin']],['Lantern',['Hands']],['Hands',['Tunic','Apron','Legs','Belt']]]},
  shuo:{old:10838,budget:[15000,30000],hands:'Hands',
    parts:['Hands','Dress','Skirt','Cowl','Sleeves','Pincushion','Apron','Shears','Belt','Legs','Book',...FACE,'HairCap','Fringe','Streak','SideLeft','SideRight','NapeLeft','NapeRight','Bun','Beret','Laurel','Glasses'],
    carried:[['Book',['Dress','Skirt','Apron','Belt','Shears','Cowl','Sleeves','Legs']],['Book',['Hands']],['Hands',['Dress','Skirt','Apron','Belt','Shears']],['Pincushion',['Dress','Skirt','Apron','Belt']]]},
  oak:{old:16988,budget:[15000,30000],hands:'Gloves',
    parts:['Skin','Gloves','Tunic','Harness','Belt','Mantle','Scarf','Knot','Legs','Scabbard','Hilt','Sword',...FACE,'HairCap','Fringe','Crown','TempleRight','TempleLeft','SideRight','SideLeft','Back','Leaf'],
    carried:[['Sword',['Tunic','Legs','Mantle','Belt','Harness','Scarf','Knot','Scabbard']],['Sword',['Gloves']],['Scabbard',['Legs','Tunic']],['Gloves',['Legs','Belt','Harness','Mantle','Scarf','Knot']]]}
};
// 路人與配角（N3）：借用別人身體的訪客，用 as 寫 createActor 的參數（沒畫布的子行程也照這個建）。
// crowd：群眾級（5,000–10,000 面）。02-MODELING.md 要 0、4 號先降到上限內，所以這一級不比「面數要多過舊造型」。
// also：除了 Folk_Skin 之外本來就另有的網格名（見習生出鞘的劍是原本的第二個網格，名稱是空字串）。
const CROWD=['Skin','Top','Sleeves','Hands','Belt','Legs',...FACE,'HairCap','Fringe'];
const LANES=[.95,1.01,.91,.865,.89,.94,.99,.84],OLD=[10214,9382,9270,9990,10022,9310,9710,9150];
const WORN=[['Cape','Skirt','Strands','Bun','Blossom'],['Cape','Skirt','Sides','Nape','Hat'],['Cape','Skirt','Freckles','Sides','Back','Hat'],['Cape','Skirt','Freckles','Sides','Back','Hat'],
  ['Cape','Skirt','Strands','Bun','Blossom'],['Cape','Skirt','Sides','Nape','Hat'],['Cape','Skirt','Braids'],['Cape','Skirt','Freckles','Sides','Nape','Tufts','Band']];
for(let i=0;i<8;i++)ROLES['street'+i]={as:[[0,3,4,6].includes(i)?'hemo':'baicen',{look:i,height:LANES[i]}],old:OLD[i],budget:[5000,10000],crowd:true,hands:'Hands',
  parts:[...CROWD.filter(n=>i!==6||n!=='Fringe'),...WORN[i]]};
Object.assign(ROLES,{
  innhost:{as:['hemo',{palette:['#a7483f','#68273e','#f2cd74','#47333a']}],old:10214,budget:[5000,10000],crowd:true,hands:'Hands',
    parts:[...CROWD,'Skirt','Apron','Bun','Pin','Glasses','Kerchief']},
  southwindow:{as:['shuo',{palette:['#267095','#242d53','#ffae5a','#864432'],height:.938}],old:9766,budget:[5000,10000],crowd:true,hands:'Hands',
    parts:[...CROWD,'Cape','Skirt','Apron','Sides','Back','Bun','Pin','Sash']},
  trainee:{as:['zhou',{trainee:true,palette:['#364e77','#172345','#d5bf76','#6c472c']}],old:18172,budget:[5000,10000],crowd:true,also:[''],hands:'Hands',
    parts:[...CROWD,'Skirt','Sides','Nape','Tufts','Straps','Shield']}
});
const make=role=>ROLES[role].make?.()??createActor(...(ROLES[role].as?[ROLES[role].as[0],{...ROLES[role].as[1]}]:[role]));
const FINGERS=['Right','Left'].flatMap(s=>['Index','Middle','Ring','Little','Thumb'].flatMap(f=>[s+f+'1',s+f+'2']));
const MOVES={站立:()=>({}),慢走:()=>({speed:.34}),快走:()=>({speed:.7}),全速:()=>({speed:1}),說話:t=>({talk:t%3<2}),走到停:t=>({speed:t<1?1:t<2?0:.5})};

// 某個部位用到的頂點。
function vertices(actor,...names){
  const skin=skinOf(actor),ix=skin.geometry.index.array,out=new Set();
  for(const {name,start,count} of actor.root.userData.folkParts)if(names.includes(name))for(let i=start;i<start+count;i++)out.add(ix[i]);
  return out;
}
// 每個頂點權重最大的骨頭名。
function dominant(skin){
  const {skinIndex:j,skinWeight:w}=skin.geometry.attributes;
  return Array.from({length:j.count},(_,i)=>{
    let k=0;for(let c=1;c<4;c++)if(w.getComponent(i,c)>w.getComponent(i,k))k=c;
    return skin.skeleton.bones[j.getComponent(i,k)].name;
  });
}
const morph=(skin,name)=>skin.geometry.morphAttributes.position[skin.morphTargetDictionary[name]];
// 一個變形在某組頂點上的最大位移（公尺）與動到的頂點數。
function travel(skin,name,set){
  const a=morph(skin,name);let far=0,moved=0;
  for(const i of set){const d=Math.hypot(a.getX(i),a.getY(i),a.getZ(i));if(d>1e-5)moved++;far=Math.max(far,d)}
  return {far,moved};
}
// 各段動作裡 carried 各對的最壞相交面對數。
function worstCrossing(actor,role,seconds=3,fps=10){
  const scene=new T.Scene();scene.add(actor.root);
  let worst=0,where='';
  for(const [name,state] of Object.entries(MOVES))for(let i=0;i<seconds*fps;i++){
    for(let k=0;k<60/fps;k++)actor.update(100+i/fps+k/60,1/60,state(i/fps));
    scene.updateMatrixWorld(true);
    const S=pose(actor);
    for(const [a,b] of ROLES[role].carried){
      const n=crossings(faces(S,a),faces(S,...b));
      if(n>worst){worst=n;where=`${name} ${(i/fps).toFixed(1)}s ${a}×${b.join('+')}`}
    }
  }
  scene.remove(actor.root);
  return {worst,where};
}

for(const [role,spec] of Object.entries(ROLES))test(`${role}：一套蒙皮、預算、權重、部位、五指`,()=>{
  for(const shawl of spec.shawl?[false,true]:[false]){
    const actor=make(role),skin=skinOf(actor),g=skin.geometry;
    if(spec.shawl)actor.equip({shawl});
    assert.equal(actor.root.userData.folk,'sculpt');
    const shown=[];actor.root.traverse(o=>{if(o.isMesh&&o.visible)shown.push(o.name)});
    assert.deepEqual(shown,['Folk_Skin',...(spec.also??[])],'只有一個看得見的網格（一次繪製）');
    const count=triangles(actor.root);
    assert.ok(count>=spec.budget[0]&&count<=spec.budget[1],`${role} ${count} 面不在 ${spec.budget}`);
    assert.ok(spec.crowd||count>spec.old,'比舊造型細');
    assert.ok(g.attributes.tone&&g.attributes.tone.count===g.attributes.position.count,'倒影用的 tone');
    assert.ok(g.attributes.position.count<65536);
    // 離開畫面時跟原身體一樣會被剔除，不多花繪製次數。
    const body=actor.root.children.find(m=>m.isSkinnedMesh&&m!==skin);
    assert.ok(skin.frustumCulled&&skin.boundingSphere&&skin.boundingSphere.equals(body.boundingSphere),'沿用原身體的包圍球');
    const {skinIndex:j,skinWeight:w}=g.attributes,bones=skin.skeleton.bones.length;
    for(let i=0;i<j.count;i++){
      let sum=0;
      for(let c=0;c<4;c++){const weight=w.getComponent(i,c);sum+=weight;assert.ok(weight>=0&&j.getComponent(i,c)<bones)}
      assert.ok(Math.abs(sum-1)<1e-4,`頂點 ${i} 權重和 ${sum}`);
    }
    const names=actor.root.userData.folkParts.map(p=>p.name);
    for(const name of spec.parts)assert.ok(names.includes(name)&&vertices(actor,name).size>3,`缺部位 ${name}`);
    for(const name of ['Blink','Smile','Wink','Gaze','Speech','Hurt'])assert.ok(name in skin.morphTargetDictionary,`缺變形 ${name}`);
    // 二十個指節各有自己的一圈皮。
    const lead=dominant(skin),hand=vertices(actor,spec.hands);
    for(const name of FINGERS){
      assert.ok(skin.skeleton.getBoneByName(name),`缺指節 ${name}`);
      assert.ok([...hand].filter(i=>lead[i]===name).length>=8,`${name} 沒有皮`);
    }
    actor.dispose();
  }
});

test('表情：眨眼只動眼瞼與睫毛，說話張嘴，笑牽動嘴角與臉頰，視線只動眼珠',()=>{
  for(const role of Object.keys(ROLES)){
    const actor=make(role),skin=skinOf(actor);
    const lids=vertices(actor,'Lids','Lashes'),mouth=vertices(actor,'Mouth'),eyes=vertices(actor,'Eyes');
    const rest=new Set([...Array(skin.geometry.attributes.position.count).keys()]);
    const blink=travel(skin,'Blink',lids);
    assert.ok(blink.far>.003&&blink.moved>=24,`${role} 眨眼位移 ${blink.far}`);
    assert.equal(travel(skin,'Blink',eyes).moved,0,'眼珠不跟著眨');
    const speech=travel(skin,'Speech',mouth);
    assert.ok(speech.far>.0015&&speech.moved>=8,`${role} 說話位移 ${speech.far}`);
    for(const i of lids)rest.delete(i);
    assert.equal(travel(skin,'Speech',lids).moved,0,'說話不動眼瞼');
    assert.ok(travel(skin,'Smile',mouth).far>.001,'笑牽動嘴角');
    assert.ok(travel(skin,'Smile',vertices(actor,'Face')).moved>0,'笑牽動臉頰');
    const gaze=travel(skin,'Gaze',eyes);
    assert.ok(gaze.far>.0005&&gaze.moved>0,'視線');
    for(const i of eyes)rest.delete(i);
    assert.equal(travel(skin,'Gaze',rest).moved,0,'視線不動其他部位');
    actor.dispose();
  }
});

test('左右是角色自己的：禾沫左拇指有紅補丁、花籃掛右前臂；柏岑右手提燈、帽釦在左',()=>{
  const hemo=createActor('hemo'),skin=skinOf(hemo),lead=dominant(skin),color=skin.geometry.attributes.color;
  const red=side=>[...vertices(hemo,'Gloves')].filter(i=>lead[i].startsWith(side+'Thumb')&&color.getX(i)>1.6*color.getY(i)&&color.getX(i)>1.6*color.getZ(i)).length;
  assert.ok(red('Left')>=6&&red('Right')===0,`紅補丁 左 ${red('Left')} 右 ${red('Right')}`);
  assert.equal(hemo.root.getObjectByName('Basket').parent.name,'RightForeArm');
  const baicen=createActor('baicen'),p=skinOf(baicen).geometry.attributes.position;
  assert.equal(baicen.root.getObjectByName('Lantern').parent.name,'RightHand');
  const lamp=[...vertices(baicen,'Lantern')].map(i=>p.getX(i));
  assert.ok(Math.max(...lamp)<0,'提燈在他的右手邊（−X）');
  const brass=[...vertices(baicen,'Cap')].filter(i=>{const c=skinOf(baicen).geometry.attributes.color;return c.getX(i)>.55&&c.getY(i)>.38&&c.getZ(i)<.3});
  assert.ok(brass.length>0&&brass.every(i=>p.getX(i)>0),'帽釦在他的左邊（+X）');
  hemo.dispose();baicen.dispose();
});

test('走、跑、說話、急停：花籃與提燈不切進衣物和手，披肩在身上也一樣',()=>{
  for(const [role,spec] of Object.entries(ROLES))for(const shawl of spec.shawl?[false,true]:[false]){
    if(!spec.carried?.length)continue;
    const actor=make(role);if(spec.shawl)actor.equip({shawl});
    const {worst,where}=worstCrossing(actor,role);
    assert.equal(worst,0,`${role}${shawl?'＋披肩':''} ${where}`);
    actor.dispose();
  }
});

test('反例：把花籃推進裙子、把提燈推進衣襬，量測要抓得到',()=>{
  for(const [role,joint,push] of [['hemo','Basket',.13],['baicen','Lantern',.11]]){
    const actor=createActor(role);
    actor.root.getObjectByName(joint).position.x+=push;
    const {worst,where}=worstCrossing(actor,role,1);
    assert.ok(worst>0,`${role} 的 ${joint} 推進身體 ${push} m 卻量不到相交`);
    assert.ok(where.includes(joint));
    actor.dispose();
  }
});

test('交衣（新造型）：兩手握在同一件衣領、花籃與提燈全程不切到任何東西',()=>{
  const group=new T.Group();new T.Scene().add(group);
  const hemo=createActor('hemo'),baicen=createActor('baicen'),cast=[hemo,baicen];
  hemo.root.position.set(3,0,-5);baicen.root.position.set(-3,0,-15);hemo.root.rotation.y=-.45;baicen.root.rotation.y=.45;
  for(const a of cast){group.add(a.root);a.equip({shawl:false})}
  const shift=seamShift(group,{hemo,baicen},{has:k=>k==='shared'}),street=createPromenade(group),player=new T.Vector3(0,0,-13.6);
  const worst={},keep=(k,v,low)=>{if(!(k in worst)||(low?v<worst[k]:v>worst[k]))worst[k]=v},w=new T.Vector3();
  let held=0;
  for(let i=0;i<=600;i++){
    const age=i/60,beat=Math.min(age,10-age);
    street.update(age,1/60,player,cast,'welcome',12,'spring',shift,true);
    for(const a of cast)if(!shift.performing(a))a.update(age,1/60);
    if(i%4)continue;
    assert.ok(shift.performing(hemo)&&shift.performing(baicen),`第 ${i} 幀沒有在交衣`);
    group.updateMatrixWorld(true);
    const coat=group.getObjectByName('f054-coat-17'),C=meshFaces(coat),H=pose(hemo),B=pose(baicen);
    const basket=faces(H,'Basket'),lamp=faces(B,'Lantern'),hHand=faces(H,'Gloves'),bHand=faces(B,'Hands');
    keep('籃×自己衣裙',crossings(basket,faces(H,'Dress','Apron','Cowl','Legs','Belt')));
    keep('籃×自己袖',crossings(basket,faces(H,'Sleeves')));
    keep('籃×自己手',crossings(basket,hHand));
    keep('籃×長衣',crossings(basket,C));
    keep('燈×自己衣褲',crossings(lamp,faces(B,'Tunic','Apron','Legs','Belt')));
    keep('燈×自己手',crossings(lamp,bHand));
    keep('燈×長衣',crossings(lamp,C));
    keep('燈離腿',gap(lamp,faces(B,'Legs')),true);
    keep('禾沫手切到長衣面數',cut(hHand,C).struck);
    keep('柏岑手切到長衣面數',cut(bHand,C).struck);
    // 兩人都握著的那一拍：兩隻手的皮都要碰到各自的抓點。
    if(beat>=1.62&&beat<=2.54){
      held++;
      keep('禾沫手到抓點',reach(hHand,coat.localToWorld(w.set(-.145,-.035,.107)).toArray()));
      keep('柏岑手到抓點',reach(bHand,coat.localToWorld(w.set(.145,-.035,.107)).toArray()));
    }
  }
  assert.ok(held>=20,'共握的那一拍有量到');
  for(const k of ['籃×自己衣裙','籃×自己袖','籃×自己手','籃×長衣','燈×自己衣褲','燈×自己手','燈×長衣'])assert.equal(worst[k],0,k);
  assert.ok(worst['燈離腿']>.03,`提燈離腿 ${worst['燈離腿']}`);
  // 手握進衣領難免切到剛體長衣。舊造型用同一把尺（tools/probe_exchange.mjs，每 2 幀）量到禾沫 36 面、柏岑 34 面，
  // 新造型要比它少；抓點舊造型是 10.1 與 12.1 mm。
  assert.ok(worst['禾沫手切到長衣面數']<36&&worst['柏岑手切到長衣面數']<34,JSON.stringify(worst));
  assert.ok(worst['禾沫手到抓點']<.008&&worst['柏岑手到抓點']<.008,JSON.stringify(worst));
  shift.dispose();
});

test('回退：指定原造型、沒有畫布、樣板壞掉、樣板檔不見都回原造型；重進三次不變也不漏',async()=>{
  selectFolk('original');
  for(const [role,{old}] of Object.entries(ROLES)){
    const actor=make(role);
    assert.equal(skinOf(actor),undefined);
    assert.equal(triangles(actor.root),old);
    assert.ok(actor.root.getObjectByName('Head').scale.x<1,'原造型的頭身比');
    actor.update(1,1/60,{speed:.5});actor.dispose();
  }
  selectFolk('sculpt');
  const warn=console.warn;
  for(const [role,{old,sheet:named}] of Object.entries(ROLES)){
    const sheet=folkSheet(named??role),build=sheet.build;let warned=0;
    sheet.build=()=>{throw Error('故意壞掉的樣板')};console.warn=()=>warned++;
    try{
      const actor=make(role);
      assert.equal(skinOf(actor),undefined);
      assert.equal(triangles(actor.root),old);
      assert.equal(warned,1);
      actor.update(1,1/60,{speed:.5,talk:true});actor.face?.({smile:1});actor.dispose();
    }finally{sheet.build=build;console.warn=warn}
    const counts=[],freed=[];
    for(let i=0;i<3;i++){
      const actor=make(role),skin=skinOf(actor);
      skin.geometry.addEventListener('dispose',()=>freed.push(i));
      actor.update(i,1/60,{});counts.push(triangles(actor.root));actor.dispose();
      assert.equal(skin.parent,null);
    }
    assert.equal(new Set(counts).size,1);
    assert.deepEqual(freed,[0,1,2]);
  }
  // 沒有畫布的行程（原有測試的條件）。
  const three=new URL('../floor-041/three.module.min.js',demo).href;
  const code=`import {register} from 'node:module';
    register('data:text/javascript,'+encodeURIComponent('export async function resolve(n,c,next){return n==="three"?{url:${JSON.stringify(three)},shortCircuit:true}:next(n,c)}'));
    const {createActor}=await import(${JSON.stringify(new URL('actors.js',demo).href)});
    for(const k of ${JSON.stringify(Object.entries(ROLES).map(([k,r])=>r.as??[k]))}){const a=createActor(...k);if(a.root.userData.folk||a.root.children.some(m=>m.name==='Folk_Skin'))process.exit(3);a.update(1,1/60,{})}`;
  const run=spawnSync(process.execPath,['--input-type=module','-e',code],{encoding:'utf8',cwd:fileURLToPath(demo)});
  assert.equal(run.status,0,run.stderr);
  // 樣板檔不見（伺服器回 404 的情形）：只有那一位回原造型，其他人照常，遊戲不停。
  const lost=Object.keys(ROLES)[0],file=(ROLES[lost].sheet??lost);
  const gone=`import {register} from 'node:module';
    register('data:text/javascript,'+encodeURIComponent('export async function resolve(n,c,next){if(n.endsWith("/folk-${file}.js"))throw Error("404");return next(n,c)}'));
    const {load}=await import(${JSON.stringify(new URL('folk-probe.mjs',import.meta.url).href)});
    const warn=console.warn;let warned=0;console.warn=()=>warned++;
    const {createActor}=await load('actors.js');console.warn=warn;
    const a=createActor(${JSON.stringify(lost)}),others=${JSON.stringify(Object.entries(ROLES).filter(([k,r])=>k!==lost&&!r.make&&(r.sheet??k)!==file).map(([k,r])=>r.as??[k]))}.map(k=>createActor(...k));
    a.update(1,1/60,{});
    process.exit(warned!==1?4:a.root.userData.folk?5:others.some(o=>o.root.userData.folk!=='sculpt')?6:0)`;
  const missing=spawnSync(process.execPath,['--input-type=module','-e',gone],{encoding:'utf8',cwd:fileURLToPath(demo)});
  assert.equal(missing.status,0,'樣板檔不見時（4 沒有警告、5 仍是新造型、6 連累其他人）：'+missing.status+' '+missing.stderr);
});

test('倒影：跟著新造型走，整組演員仍在 22,000 面與 65,536 頂點內',()=>{
  const scene=new T.Scene(),group=new T.Group(),hero=createActor('hero');
  scene.add(hero.root,group);
  const windowHost=createActor('shuo',{height:.938});windowHost.root.name='f054-south-window';
  const cast=[...Array.from({length:8},(_,i)=>createActor(i%2?'baicen':'hemo',{height:.9,look:i})),windowHost,
    ...['shuo','hemo','baicen','partner','zhou'].map(k=>createActor(k)),createActor('zhou',{trainee:true})];
  for(const a of cast)group.add(a.root);
  const {mesh}=reflectedCast(scene,group),g=mesh.geometry;
  assert.ok(g.index.count/3<22000,`倒影配置 ${g.index.count/3} 面`);
  assert.ok(g.attributes.position.count<65536);
  for(const role of Object.keys(ROLES)){
    // 倒影裡這個角色的頂點顏色來自新造型的 tone。
    const one=new T.Scene(),solo=new T.Group();one.add(solo);
    const twin=make(role);solo.add(twin.root);
    assert.equal(twin.root.children.find(o=>o.isSkinnedMesh).name,'Folk_Skin','倒影取的是新造型');
    const m=reflectedCast(one,solo).mesh.geometry,tone=skinOf(twin).geometry.attributes.tone,seen=new Set();
    for(let i=0;i<tone.count;i++)seen.add([tone.getX(i),tone.getY(i),tone.getZ(i)].map(v=>v.toFixed(3)).join());
    const c=m.attributes.color;
    for(let i=0;i<c.count;i++)assert.ok(seen.has([c.getX(i),c.getY(i),c.getZ(i)].map(v=>v.toFixed(3)).join()),'倒影顏色不在新造型的 tone 裡');
    assert.ok(m.index.count/3>400,'倒影裡有這個角色');
    assert.equal(m.drawRange.count,m.index.count,'沒有多配一份藏起來的原造型');
  }
});
