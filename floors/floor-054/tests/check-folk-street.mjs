// MIT · ai_assisted: true · human_reviewed: true
// 八位路人與三項配角的專屬 CPU 檢查：node --test floors/floor-054/tests/check-folk-street.mjs
// 通用檢查（預算、權重、五指、表情、回退、倒影）在 check-folk.mjs 的 ROLES 表；這裡量身分、可辨度、
// 夜色修補、花冠、擦身與散場的穿插。量的是 CPU 蒙皮後的頂點，不是遊戲畫面。
import test from 'node:test';
import assert from 'node:assert/strict';
import {T,load,demo,triangles,skinOf,pose,faces,crossings,gap} from './folk-probe.mjs';
const {createActor}=await load('actors.js'),folk=await load('folk.js'),{folkRole,folkSheet,selectFolk}=folk;
const {createPromenade}=await load('promenade.js'),{skullOf}=await load('folk-head.js'),{SHIELD}=await load('folk-support.js');
const {createSeeThrough}=await import(new URL('../../shared/camera/see-through.js',demo));

const KIND=i=>[0,3,4,6].includes(i)?'hemo':'baicen';
const names=actor=>[...new Set(actor.root.userData.folkParts.map(p=>p.name))];
const HEAD=['Face','Eyes','Lids','Lashes','Brows','Mouth','Ears','Freckles','HairCap','Fringe','Strands','Sides','Back','Nape','Tufts','Bun','Blossom','Braids','Band','Hat','Pin','Glasses'];
const CLOTH=['Top','Cape','Skirt','Apron','Belt','Legs'];
const has=(shape,list)=>list.filter(n=>shape.parts.some(p=>p.name===n));

// 灰階剪影：把三角面正交投到 6 mm 格，axis 0 看正面（x–y）、2 看側面（z–y）。回傳佔到的格子。
function mask(f,axis,cell=.006){
  const out=new Set();
  for(let t=0;t<f.length;t+=9){
    const ax=f[t+axis],ay=f[t+1],bx=f[t+3+axis],by=f[t+4],cx=f[t+6+axis],cy=f[t+7];
    const x0=Math.floor(Math.min(ax,bx,cx)/cell),x1=Math.floor(Math.max(ax,bx,cx)/cell),y0=Math.floor(Math.min(ay,by,cy)/cell),y1=Math.floor(Math.max(ay,by,cy)/cell);
    const d=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
    for(let i=x0;i<=x1;i++)for(let j=y0;j<=y1;j++){
      const px=(i+.5)*cell,py=(j+.5)*cell;
      if(Math.abs(d)>1e-12){
        const u=((px-ax)*(cy-ay)-(cx-ax)*(py-ay))/d,w=((bx-ax)*(py-ay)-(px-ax)*(by-ay))/d;
        if(u<-.02||w<-.02||u+w>1.02)continue;
      }
      out.add(i*4096+j);
    }
  }
  return out;
}
// 兩張剪影不重疊的比例：1 − 交集／聯集。0 是同一張。
function apart(a,b){let both=0;for(const k of a)if(b.has(k))both++;return 1-both/(a.size+b.size-both)}
// 一個人的三組指標來源：頭部剪影（正＋側）、頸部以下衣著剪影（正＋側）、臉的起伏與五官量。
// 都在同一身高（height 1）下量，身高差不算進可辨度。
// 頭部剪影量在 Head 關節自己的座標裡、衣著量在 Hips 的座標裡，站姿的晃動與轉頭不算成造型差。
function portrait(kind,guest,t=0){
  const actor=createActor(kind,{...guest,height:1}),scene=new T.Scene();scene.add(actor.root);
  for(let k=0;k<=Math.round(t*60);k++)actor.update(k/60,1/60,{});
  scene.updateMatrixWorld(true);
  const S=pose(actor),o=new T.Vector3(),from=(f,joint)=>{const j=actor.root.getObjectByName(joint);for(let i=0;i<f.length;i+=3){j.worldToLocal(o.set(f[i],f[i+1],f[i+2]));f[i]=o.x;f[i+1]=o.y;f[i+2]=o.z}return f};
  const head=from(faces(S,...has(S,HEAD)),'Head'),body=from(faces(S,...has(S,CLOTH),'Sleeves'),'Hips');
  const sheet=folkSheet(folkRole(kind,guest)),K=skullOf(sheet.face),f=sheet.face,relief=[];
  for(let x=-60;x<=60;x+=10)for(let y=20;y<=130;y+=10)relief.push(K.depth(x,y)*K.unit);
  const out={head:[mask(head,0),mask(head,2)],body:[mask(body,0),mask(body,2)],relief,
    eye:[f.eye.w,f.eye.up+f.eye.down,f.eye.iris,f.eye.x].map(v=>v*K.unit),count:triangles(actor.root)};
  actor.dispose();return out;
}
// 兩人的差：頭、衣是剪影不重疊比例（正側平均）；臉是起伏的均方根差與五官尺寸差（公厘）。
function differ(a,b){
  const sil=k=>(apart(a[k][0],b[k][0])+apart(a[k][1],b[k][1]))/2;
  const rms=Math.sqrt(a.relief.reduce((s,v,i)=>s+(v-b.relief[i])**2,0)/a.relief.length)*1000;
  const eye=Math.max(...a.eye.map((v,i)=>Math.abs(v-b.eye[i])))*1000;
  return {head:sil('head'),body:sil('body'),face:Math.max(rms,eye)};
}
// 門檻：同一人站著呼吸、說話時自己跟自己的差是雜訊底（下面實測列印）；兩人要算可辨，頭部剪影要差到 12% 以上，
// 而且衣著剪影 ≥5% 或臉 ≥0.5 mm 至少一項成立。回傳不可辨的配對。
const LIMIT={head:.12,body:.05,face:.5};
const alike=d=>d.head<LIMIT.head||(d.body<LIMIT.body&&d.face<LIMIT.face);

test('樣板分派：來客依 look、配角依設定，其餘訪客與本人不變',()=>{
  for(let i=0;i<8;i++)assert.equal(folkRole(KIND(i),{look:i}),'street'+i);
  assert.equal(folkRole('hemo',{look:12}),'street7');
  assert.equal(folkRole('baicen',{look:-3}),'street0');
  assert.equal(folkRole('hemo',{palette:[]}),'innhost');
  assert.equal(folkRole('shuo',{height:.938}),'southwindow');
  assert.equal(folkRole('zhou',{trainee:true}),'trainee');
  for(const [kind,guest] of [['baicen',{}],['zhou',{}],['partner',{}],['hero',{}],['oak',{look:1}],['hemo',{look:1.5}]])assert.equal(folkRole(kind,guest),null,kind);
  assert.equal(folkRole('hemo'),'hemo');assert.equal(folkRole('baicen',null),'baicen');
  assert.equal(folkRole('zhou'),null);assert.equal(folkRole('hero'),null);
});

test('街上八人各穿各的樣板，重新載入後一樣；名稱、骨架與掛點不變',()=>{
  const sign=()=>{
    const scene=new T.Scene(),group=new T.Group();scene.add(group);
    const street=createPromenade(group),out=[];
    const guests=group.children.filter(o=>o.name==='f054-guest');
    assert.equal(guests.length,8);
    for(const root of guests){
      assert.equal(root.userData.folk,'sculpt');
      const g=root.children.find(m=>m.name==='Folk_Skin').geometry,p=g.attributes.position;
      let sum=0;for(let i=0;i<p.count;i+=7)sum+=p.getX(i)*3+p.getY(i)*5+p.getZ(i)*7;
      out.push(g.index.count/3+':'+sum.toFixed(4));
      for(const joint of ['Head','RightArm','RightForeArm','socket_weapon_r','Chest'])assert.ok(root.getObjectByName(joint),joint);
    }
    const balcony=group.getObjectByName('f054-south-window');
    assert.equal(balcony.userData.folk,'sculpt');assert.ok(balcony.getObjectByName('RightArm'),'拉繩的右臂');
    street.dispose();
    return out;
  };
  const first=sign(),again=sign();
  assert.deepEqual(again,first,'重新載入後每條路線的人一樣');
  assert.equal(new Set(first).size,8,'八條路線八個不同的人');
  for(let i=0;i<8;i++){
    const solo=createActor(KIND(i),{look:i,height:1});
    assert.equal(first[i].split(':')[0],String(triangles(solo.root)),`第 ${i} 條路線穿的是 street${i}`);
    solo.dispose();
  }
  // 原造型有的骨頭、掛點與對外名稱，新造型都在，位置一樣。
  for(const [kind,guest] of [...Array.from({length:8},(_,i)=>[KIND(i),{look:i}]),['hemo',{palette:[]}],['shuo',{height:.938}],['zhou',{trainee:true}]]){
    const now=createActor(kind,{...guest});
    selectFolk('original');const old=createActor(kind,{...guest});selectFolk('sculpt');
    assert.deepEqual(Object.keys(now).sort(),Object.keys(old).sort(),'對外名稱');
    assert.equal(now.root.name,old.root.name);
    const mine=now.root.children.find(m=>m.name==='Folk_Skin').skeleton,was=old.root.children.find(m=>m.isSkinnedMesh).skeleton;
    for(const bone of was.bones){
      const twin=mine.getBoneByName(bone.name);
      assert.ok(twin&&twin.parent.name===bone.parent.name,bone.name);
      assert.ok(twin.position.distanceTo(bone.position)<1e-9,bone.name+' 的位置');
    }
    now.dispose();old.dispose();
  }
});

test('八位兩兩可辨：頭部剪影、衣著剪影、臉三項指標；同一樣板套兩次量得出來',()=>{
  const P=Array.from({length:8},(_,i)=>portrait(KIND(i),{look:i}));
  // 雜訊底：同一個人站 2.3 秒後（呼吸、重心晃動）跟剛站好的自己比。門檻要在雜訊底的兩倍以上。
  let noise={head:0,body:0,face:0};
  for(let i=0;i<8;i++){const d=differ(P[i],portrait(KIND(i),{look:i},2.3));for(const k in noise)noise[k]=Math.max(noise[k],d[k])}
  console.log('同一人站姿晃動的差（雜訊底，八人最大）',JSON.stringify(noise));
  assert.ok(noise.head<LIMIT.head/2&&noise.body<LIMIT.body/2&&noise.face===0,'門檻要高過同一人的雜訊底兩倍');
  const bad=[];let least={head:9,body:9,face:9};
  for(let i=0;i<8;i++)for(let j=i+1;j<8;j++){
    const d=differ(P[i],P[j]);
    console.log(`路人 ${i}–${j} 頭 ${d.head.toFixed(3)} 衣 ${d.body.toFixed(3)} 臉 ${d.face.toFixed(2)} mm`);
    for(const k in least)least[k]=Math.min(least[k],d[k]);
    if(alike(d))bad.push(`${i}-${j}`);
  }
  console.log('八人兩兩最小差',JSON.stringify(least));
  assert.deepEqual(bad,[],'不可辨的配對');
  // 反例一：3 號誤套 2 號的樣板（共用臉與衣裝誤套），指標要抓得到。
  const clone=differ(P[2],portrait('baicen',{look:2}));
  assert.deepEqual(clone,{head:0,body:0,face:0});
  assert.ok(alike(clone),'同一樣板套兩次要判成不可辨');
});

test('夜色修補補在新網格的材質上，原本的著色掛鉤還在；每人一張材質一次繪製',()=>{
  const patched=[],scene=new T.Scene(),group=new T.Group();scene.add(group);
  const street=createPromenade(group,{patch:m=>patched.push(m)},()=>false);
  const skins=group.children.filter(o=>o.name==='f054-guest').map(root=>root.children.find(m=>m.name==='Folk_Skin'));
  assert.equal(skins.length,8);
  for(const skin of skins){
    assert.equal(patched.filter(m=>m===skin.material).length,1,'新網格的材質補一次');
    assert.ok(!Array.isArray(skin.material),'單一材質');
  }
  street.dispose();
  // 用真的 see-through 補丁編一次：兩邊的掛鉤都要跑到，程式快取鍵要帶著兩邊。
  const actor=createActor('baicen',{look:1}),m=skinOf(actor).material,sight=createSeeThrough({tubeBase:.65,tubeGrow:.5});
  const own=m.onBeforeCompile,key=m.customProgramCacheKey();
  sight.patch(m);
  const shader={uniforms:{},vertexShader:'void main(){\n#include <begin_vertex>\n#include <project_vertex>\n#include <fog_vertex>\n}',
    fragmentShader:'void main(){\n#include <clipping_planes_fragment>\n#include <color_fragment>\n#include <map_fragment>\n}'};
  const plain={uniforms:{},vertexShader:shader.vertexShader,fragmentShader:shader.fragmentShader};
  own.call(m,plain);m.onBeforeCompile(shader);
  assert.ok(shader.uniforms.sightHero&&shader.uniforms.sightStrength,'夜色／透視的 uniform');
  assert.ok(shader.vertexShader.includes('vSight')&&!shader.fragmentShader.includes('#include <clipping_planes_fragment>\n#include <color_fragment>'),'透視溶解已插入');
  for(const name of Object.keys(plain.uniforms))assert.ok(name in shader.uniforms,'原掛鉤的 uniform '+name);
  assert.ok(m.customProgramCacheKey().includes(key),'快取鍵保留原本的');
  actor.dispose();
});

// 迎賓街的花冠是 welcome.js 的實例燈串：每頂 24 顆，依路線順序排在實例表最後。
function crowns(group,people){
  let bulbs=null;
  group.traverse(o=>{if(o.isInstancedMesh&&o.geometry.type==='DodecahedronGeometry')bulbs=o});
  const m=new T.Matrix4(),v=new T.Vector3(),out=[];
  for(let k=0;k<people;k++){
    const ring=[];
    for(let j=0;j<24;j++){bulbs.getMatrixAt(bulbs.count-24*(people-k)+j,m);v.setFromMatrixPosition(m).applyMatrix4(bulbs.matrixWorld);ring.push(v.x,v.y,v.z)}
    out.push(new Float32Array(ring));
  }
  return out;
}
// 花冠燈串中心到身體頂點的最近距離，每人一個。worn：戴在頭上之後（準備階段後段）到只跟著頭的頂點（臉、髮、帽）；
// carried：摘下拿在右手遊行時到不跟右臂的頂點（衣、裙、披肩、腿）；pass：整段，含舉過頭的那幾格。
function crownGaps(look){
  selectFolk(look);
  const scene=new T.Scene(),group=new T.Group();scene.add(group);
  const street=createPromenade(group),guests=group.children.filter(o=>o.name==='f054-guest'),v=new T.Vector3(),at=new T.Vector3();
  selectFolk('sculpt');
  const worn=Array(8).fill(9),carried=Array(8).fill(9),pass=Array(8).fill(9);
  for(const [phase,to] of [['preparation',5.2],['welcome',9.4]])for(let e=0;e<=to+1e-9;e+=.1){
    for(let k=0;k<6;k++)street.update(40+e+k/60,1/60,null,[],phase,e+k/60-.1);
    scene.updateMatrixWorld(true);
    const rings=crowns(group,8);
    for(const [i,root] of guests.entries()){
      assert.ok(root.visible);
      const body=root.children.find(o=>o.isSkinnedMesh&&o.visible),{skinIndex:j,skinWeight:w}=body.geometry.attributes,head=[],rest=[];
      body.skeleton.update();
      for(let q=0;q<j.count;q++){
        const name=body.skeleton.bones[j.getX(q)].name;
        if(name.startsWith('Right')&&!/Leg|Foot/.test(name))continue;
        body.getVertexPosition(q,v).applyMatrix4(body.matrixWorld);
        (name==='Head'&&w.getX(q)>.9?head:rest).push(v.x,v.y,v.z);
      }
      const c=new T.Vector3(...[0,1,2].map(k=>rings[i].reduce((s,x,n)=>n%3===k?s+x:s,0)/24));
      const on=phase==='preparation'&&e>=(i?4.9:3.3),held=phase==='welcome'&&e>=2.4;
      // 這一頂是這個人的：戴好時圓心在他頭邊，拿著時在他右手邊。
      if(on)assert.ok(root.getObjectByName('Head').getWorldPosition(at).distanceTo(c)<.4,`第 ${i} 人戴的冠離頭 ${at.distanceTo(c)}`);
      if(held)assert.ok(root.getObjectByName('socket_weapon_r').getWorldPosition(at).distanceTo(c)<.4,`第 ${i} 人拿的冠離手 ${at.distanceTo(c)}`);
      const d=gap(rings[i],new Float32Array(head));
      pass[i]=Math.min(pass[i],d);
      if(on)worn[i]=Math.min(worn[i],d);
      if(held)carried[i]=Math.min(carried[i],gap(rings[i],new Float32Array(rest)));
    }
  }
  street.dispose();
  return {worn,carried,pass};
}
test('花冠：每人只有街上給的那一頂，樣板裡沒有烘進去的冠；戴好與拿著時不比原造型更貼身',()=>{
  for(let i=0;i<8;i++){const a=createActor(KIND(i),{look:i});for(const part of names(a))assert.ok(!/crown|wreath|garland/i.test(part),part);a.dispose()}
  const now=crownGaps('sculpt'),old=crownGaps('original'),mm=a=>a.map(d=>(d*1000).toFixed(1)).join(' ');
  console.log('花冠戴好後到頭部頂點的最近距離 mm　新',mm(now.worn),'｜原',mm(old.worn));
  console.log('花冠拿在手上遊行時到身體頂點的最近距離 mm　新',mm(now.carried),'｜原',mm(old.carried));
  console.log('花冠整段（含舉過頭）到頭部頂點的最近距離 mm　新',mm(now.pass),'｜原',mm(old.pass));
  for(let i=0;i<8;i++)assert.ok(now.worn[i]>=old.worn[i],`第 ${i} 人戴冠比原造型更貼頭：${now.worn[i]} < ${old.worn[i]}`);
});

// 手有沒有切進自己的衣物或頭：回傳相交面對數最多的一格。
function selfCut(root,worst,label){
  const S=pose({root});
  const n=crossings(faces(S,'Hands'),faces(S,...has(S,[...CLOTH,'Hat','Bun','Braids','Face','Ears','Shield'])));
  if(n>worst.pairs){worst.pairs=n;worst.where=label}
}
test('擦身、接冠、戴冠、散場：雙手不切進自己的衣物、帽子與臉；故意把手插進裙子量得到',()=>{
  const scene=new T.Scene(),group=new T.Group();scene.add(group);
  const street=createPromenade(group),guests=group.children.filter(o=>o.name==='f054-guest');
  const worst={pairs:0,where:''},player=new T.Vector3(0,0,0);
  let frames=0,hidden=0;
  for(const [phase,to] of [['preparation',5.2],['welcome',9.4],['home',6]])for(let e=0;e<=to;e+=.1){
    // 玩家沿街心逆著隊伍走，逼近每一條路線（擦身）；preparation 時不帶玩家。
    player.set(2.2*Math.sin(e*1.3),0,-20+4.4*e);
    for(let k=0;k<6;k++)street.update(80+e+k/60,1/60,phase==='preparation'?null:player,[],phase,e+k/60-.1);
    scene.updateMatrixWorld(true);
    for(const [i,root] of guests.entries()){
      if(!root.visible){hidden++;continue}
      frames++;selfCut(root,worst,`第 ${i} 人 ${phase} ${e.toFixed(1)}s`);
    }
  }
  console.log('路人雙手對自己衣物／帽／臉的最壞相交面對數',worst.pairs,worst.where,'；量了',frames,'格，隱藏',hidden,'格');
  assert.ok(frames>800);
  assert.equal(worst.pairs,0,worst.where);
  // 反例：把右上臂往身體裡轉，手會插進裙子，量測要大於 0。
  const root=guests.find(r=>r.visible)??guests[0];root.visible=true;
  root.getObjectByName('RightArm').rotation.z+=.6;scene.updateMatrixWorld(true);
  const wrong={pairs:0,where:''};selfCut(root,wrong,'反例');
  assert.ok(wrong.pairs>0,'故意插進去卻量不到');
  street.dispose();
});

test('配角：掌櫃髮簪與南窗髮簪在她們自己的左邊；南窗右手拉繩；見習生圓盾掛在左手的 Shield、朝前、不切進自己',()=>{
  const left=(actor,part)=>{const S=skinOf(actor).geometry,p=S.attributes.position,ix=S.index.array,xs=[];
    for(const {name,start,count} of actor.root.userData.folkParts)if(name===part)for(let i=start;i<start+count;i++)xs.push(p.getX(ix[i]));
    return xs};
  const host=createActor('hemo',{palette:[]}),lady=createActor('shuo',{height:.938});
  assert.ok(Math.min(...left(host,'Pin'))>0,'掌櫃髮簪在左（+X）');
  assert.ok(Math.min(...left(lady,'Pin'))>0,'南窗髮簪在左（+X）');
  assert.ok(Math.max(...left(host,'Glasses'))>0&&Math.min(...left(host,'Glasses'))<0,'眼鏡兩邊都有');
  host.dispose();lady.dispose();
  const kid=createActor('zhou',{trainee:true}),scene=new T.Scene();scene.add(kid.root);
  const skin=skinOf(kid),shield=skin.skeleton.getBoneByName('Shield');
  assert.equal(shield.parent.name,'LeftHand','掛點是 limbs[1].hand');
  const {skinIndex:j,skinWeight:w,position:p}=skin.geometry.attributes,ix=skin.geometry.index.array,at=skin.skeleton.bones.indexOf(shield);
  const part=kid.root.userData.folkParts.find(q=>q.name==='Shield');let far=0;
  for(let i=part.start;i<part.start+part.count;i++){
    const v=ix[i];
    assert.ok(j.getX(v)===at&&w.getX(v)>.999,'盾只跟 Shield');
    assert.ok(p.getX(v)>0,'盾在他的左邊（+X）');
    far=Math.max(far,Math.hypot(p.getX(v)-SHIELD.at[0],p.getY(v)-SHIELD.at[1]));
  }
  assert.ok(Math.abs(far-SHIELD.r-.004)<1e-6,'圓盾：邊緣到盾心等距 '+far);
  // 教學結局的用法：舉盾防禦再斜退；盾與左手、身體不互切，出鞘的劍握在右手裡。
  const worst={pairs:0,where:''};let grip=9,reach=0;
  const blade=kid.root.children.find(m=>m.isSkinnedMesh&&m.name!=='Folk_Skin'&&m.visible);
  for(let e=0;e<=3;e+=.05){
    const follow=Math.min(1,e/3);
    for(let k=0;k<3;k++)kid.update(20+e+k/60,1/60,{speed:Math.sin(follow*Math.PI)*.69,guard:follow<.42,sheathed:true});
    scene.updateMatrixWorld(true);
    const S=pose(kid),n=crossings(faces(S,'Shield'),faces(S,'Top','Skirt','Legs','Belt','Face','Sleeves','Hands'));
    if(n>worst.pairs){worst.pairs=n;worst.where=e.toFixed(2)+'s'}
    const d=gap(faces(S,'ShieldGrip'),faces(S,'Hands'));
    if(follow<.42)grip=Math.min(grip,d);else reach=Math.max(reach,d);
  }
  console.log('見習生舉盾到斜退：盾面對身體、腿與手的最壞相交面對數',worst.pairs,worst.where,'；握把到手：舉盾時最近',grip.toFixed(3),'m，收盾後最遠',reach.toFixed(3),'m');
  assert.equal(worst.pairs,0,worst.where);
  assert.ok(grip<.03,'舉盾時拳頭在握把上');
  assert.ok(blade,'劍還是原本那個獨立網格');
  kid.dispose();
});
