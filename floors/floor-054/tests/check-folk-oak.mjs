// MIT · ai_assisted: true · human_reviewed: true
// 樫（oak）精雕造型的專屬 CPU 檢查：node --test floors/floor-054/tests/check-folk-oak.mjs
// 通用項目（一套蒙皮、權重、五指、表情、回退、倒影）在 check-folk.mjs 的 oak 一列；
// 這裡量劍與鞘、領巾結、各狀態的穿模、合照前後的劍柄數，以及骨架與揮劍方向有沒有被動到。
// 全部是 CPU 量測（folk-probe.mjs 的畫布替身），不是遊戲畫面，也沒有驗證平衡。
import test from 'node:test';
import assert from 'node:assert/strict';
import {T,load,triangles,skinOf,pose,faces,crossings,gap} from './folk-probe.mjs';
const {createActor}=await load('actors.js'),{selectFolk}=await load('folk.js'),{sheath}=await load('folk-oak.js');

const dt=1/60;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],len=a=>Math.hypot(...a),unit=a=>a.map(v=>v/len(a));
const mean=ps=>ps.reduce((s,p)=>[s[0]+p[0],s[1]+p[1],s[2]+p[2]],[0,0,0]).map(v=>v/ps.length);
const mm=v=>(1000*v).toFixed(1);
function stage(...actors){const scene=new T.Scene();for(const a of actors)scene.add(a.root);return scene}
const joint=(actor,name)=>skinOf(actor).skeleton.getBoneByName(name);
// 關節在綁定姿勢的位置。
function jointAt(skeleton,name){
  const i=skeleton.bones.findIndex(b=>b.name===name);
  return new T.Vector3().setFromMatrixPosition(skeleton.boneInverses[i].clone().invert()).toArray();
}
// 部位在綁定姿勢的頂點；only 給關節名時只留完全跟那個關節的頂點。
function bind(actor,part,only){
  const skin=skinOf(actor),ix=skin.geometry.index.array,{position:p,skinIndex:j,skinWeight:w}=skin.geometry.attributes,seen=new Set(),out=[];
  const lead=only&&skin.skeleton.bones.findIndex(b=>b.name===only);
  for(const {name,start,count} of actor.root.userData.folkParts)if(name===part)for(let k=start;k<start+count;k++){
    const i=ix[k];if(seen.has(i))continue;seen.add(i);
    if(only){let share=0;for(let c=0;c<4;c++)if(j.getComponent(i,c)===lead)share+=w.getComponent(i,c);if(share<.99)continue}
    out.push([p.getX(i),p.getY(i),p.getZ(i)]);
  }
  return out;
}

// 握把段（柄頭與護手之間）每個頂點到柄軸的距離。origin 是掛點，axis 朝劍尖。
function gripRadii(points,origin,axis){
  const out=[];
  for(const p of points){const d=sub(p,origin),z=dot(d,axis);if(z>=-.05&&z<=.046)out.push(len(sub(d,axis.map(v=>v*z))))}
  return out;
}
const fitsHand=radii=>radii.length>=60&&Math.min(...radii)>=.017-5e-5&&Math.max(...radii)<=.019+5e-5;

test('握把：握在手上與收在鞘上的兩支，半徑都在 17–19 mm',t=>{
  const a=createActor('oak'),sk=skinOf(a).skeleton;
  const along=unit(sub(sheath.tip,sheath.mouth)),home=sheath.mouth.map((v,i)=>v-sheath.guard*along[i]);
  const grips={手上:gripRadii(bind(a,'Sword'),jointAt(sk,'DrawnSword'),[0,0,1]),鞘上:gripRadii(bind(a,'Hilt'),home,along)};
  for(const [name,r] of Object.entries(grips)){
    t.diagnostic(`${name}：握把 ${r.length} 個頂點，半徑 ${(1000*Math.min(...r)).toFixed(2)}–${(1000*Math.max(...r)).toFixed(2)} mm`);
    assert.ok(fitsHand(r),`${name}的握把半徑不在 17–19 mm`);
  }
  // 反例：舊手型握槽的 12 mm 細柄、握不住的 24 mm 粗柄都要判不合格。
  assert.ok(!fitsHand(grips.手上.map(r=>r*12/18)),'12 mm 的細柄沒被抓到');
  assert.ok(!fitsHand(grips.手上.map(r=>r*24/18)),'24 mm 的粗柄沒被抓到');
  a.dispose();
});

test('鞘：鞘口在他的左後腰（+X、−Z），鞘尾斜到右膝外側；劍柄朝左肩後方',t=>{
  const a=createActor('oak'),sk=skinOf(a).skeleton;
  const body=bind(a,'Scabbard','Scabbard').sort((p,q)=>q[1]-p[1]),n=Math.ceil(body.length/16);
  const mouth=mean(body.slice(0,n)),tip=mean(body.slice(-n)),knee=jointAt(sk,'RightLeg'),hips=jointAt(sk,'Hips');
  const lie=sub(tip,mouth),pommel=mean(bind(a,'Hilt').sort((p,q)=>q[1]-p[1]).slice(0,12));
  t.diagnostic(`鞘口 (${mouth.map(v=>v.toFixed(3))})，鞘尾 (${tip.map(v=>v.toFixed(3))})，長 ${mm(len(lie))} mm；右膝關節 (${knee.map(v=>v.toFixed(3))})；柄頭 (${pommel.map(v=>v.toFixed(3))})`);
  assert.ok(mouth[0]>.03&&mouth[2]<-.08,'鞘口不在左後方');
  assert.ok(mouth[1]>hips[1]&&mouth[1]<hips[1]+.12,'鞘口不在腰際');
  assert.ok(tip[0]<knee[0]-.05,'鞘尾沒有到右膝外側');
  assert.ok(Math.abs(tip[1]-knee[1])<.08,'鞘尾不在膝蓋高度');
  assert.ok(tip[2]<0,'鞘尾跑到腿前面');
  assert.ok(len(lie)>.45&&len(lie)<.6,'鞘長不在 450–600 mm');
  assert.ok(len(sub(mouth,sheath.mouth))<.02&&len(sub(tip,sheath.tip))<.03,'樣板匯出的鞘口、鞘尾和網格對不上');
  assert.ok(pommel[0]>mouth[0]&&pommel[1]>mouth[1],'劍柄沒有從鞘口往左上伸出');
  a.dispose();
});

// 正面站立，從金屬鞘尾每個頂點朝正面打射線，都應先碰到褲腿。
// 鞘仍斜到右膝外側（上面的綁定姿勢檢查），行走和側面可自然看見。
test('正面收劍站立，整個金色鞘尾藏在右膝後方',t=>{
  const a=createActor('oak'),scene=stage(a),mesh=skinOf(a),pos=mesh.geometry.attributes.position;
  const end=new T.Vector3(...sheath.tip),v=new T.Vector3(),ids=new Set();
  for(const {name,start,count} of a.root.userData.folkParts)if(name==='Scabbard'){
    for(let k=start;k<start+count;k++){
      const i=mesh.geometry.index.getX(k);
      if(v.fromBufferAttribute(pos,i).distanceTo(end)<.093)ids.add(i);
    }
  }
  assert.ok(ids.size>40,'沒有取到鞘尾');
  const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,0,1)),tri=new T.Triangle();
  const behindLeg=(P,i,legs)=>{
    ray.origin.fromArray(P,3*i);
    for(let j=0;j<legs.length;j+=9){
      tri.a.fromArray(legs,j);tri.b.fromArray(legs,j+3);tri.c.fromArray(legs,j+6);
      if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,v))return true;
    }
    return false;
  };
  let samples=0;
  for(let f=0;f<360;f++){
    a.update(100+f*dt,dt,{sheathed:true});
    if(f%15)continue;
    scene.updateMatrixWorld(true);
    const S=pose(a),legs=faces(S,'Legs');samples++;
    for(const i of ids)assert.ok(behindLeg(S.P,i,legs),`第 ${f} 幀鞘尾頂點 ${i} 露出`);
  }
  t.diagnostic(`${samples} 個站姿 × ${ids.size} 個鞘尾頂點`);
  a.dispose();
});

// 結在右鎖骨：頸根到右肩關節之間、鎖骨高度、身體前面。
const onRightCollar=(c,shoulder)=>c[0]<-.05&&c[0]>shoulder[0]-.06&&c[1]>shoulder[1]-.02&&c[1]<shoulder[1]+.09&&c[2]>.05;
test('左右是角色自己的：領巾結在右鎖骨（−X），兩條尾巴垂在右胸；月桂葉夾在左鬢（+X）',t=>{
  const a=createActor('oak'),knot=bind(a,'Knot'),top=Math.max(...knot.map(p=>p[1])),low=Math.min(...knot.map(p=>p[1]));
  const ball=mean(knot.filter(p=>p[1]>top-.05)),shoulder=jointAt(skinOf(a).skeleton,'RightShoulder');
  t.diagnostic(`結 (${ball.map(v=>v.toFixed(3))})，右肩關節 (${shoulder.map(v=>v.toFixed(3))})，尾巴垂到 y=${low.toFixed(3)}`);
  assert.ok(onRightCollar(ball,shoulder),'結不在右鎖骨');
  assert.ok(knot.every(p=>p[0]<0),'結或尾巴越過中線');
  assert.ok(low<ball[1]-.12,'尾巴不到 12 cm');
  assert.ok(bind(a,'Leaf').every(p=>p[0]>0),'月桂葉不在左鬢');
  // 反例：整個結鏡射到左邊，要判錯。
  assert.ok(!onRightCollar([-ball[0],ball[1],ball[2]],shoulder),'結打在左邊沒被抓到');
  a.dispose();
});

test('預算：收劍、出劍、揮擊、格擋都是同一套蒙皮，15,000–30,000 面、65,536 頂點內',t=>{
  const a=createActor('oak'),scene=stage(a),counts={};
  for(const [name,state] of Object.entries({收劍:{sheathed:true},出劍:{},重擊:{attack:.5,heavy:true},格擋:{guard:true}})){
    for(let f=0;f<30;f++)a.update(10+f*dt,dt,state);
    scene.updateMatrixWorld(true);
    counts[name]=triangles(a.root);
    assert.ok(counts[name]>=15000&&counts[name]<=30000,`${name} ${counts[name]} 面`);
    assert.deepEqual(a.root.children.filter(m=>m.isMesh&&m.visible).map(m=>m.name),['Folk_Skin'],`${name}時多畫了別的網格`);
  }
  const verts=skinOf(a).geometry.attributes.position.count;
  t.diagnostic(`${Object.entries(counts).map(([k,n])=>`${k} ${n} 面`).join('，')}；頂點 ${verts}`);
  assert.ok(verts<65536);
  a.dispose();
});

// 各段動作。最後四段照 combat.js 給夥伴的值：yield 拔劍 .22 s 升到 .23、dash 衝刺 .5 s 到 .42、
// stun 揮擊 .42+t 到 1 後歸零；cancel 從衝刺途中的值在 .34 s 內放掉。
const dashing=t=>(t%=1.8)>.22&&t<.72?1:0;
const combo=t=>{t%=1.8;return t<.22?.23*t/.22:t<.72?.23+.19*(t-.22)/.5:t<1.3?.42+(t-.72):0};
const brake=t=>{t%=1.8;return t<.22?.23*t/.22:t<.55?.23+.19*(t-.22)/.5:.3554*Math.max(0,1-(t-.55)/.34)};
const MOVES={
  收劍站立:()=>({sheathed:true}),收劍慢走:()=>({sheathed:true,speed:.34}),收劍快走:()=>({sheathed:true,speed:.7}),收劍全速:()=>({sheathed:true,speed:1}),
  跑停:t=>({sheathed:true,speed:t<1?1:t<2?0:.5}),直臂揮手:t=>({sheathed:true,talk:t<2.2}),邊走邊揮手:t=>({sheathed:true,talk:t<2.2,speed:.34}),
  拔劍站立:()=>({}),拔劍全速:()=>({speed:1}),拔劍跑停:t=>({speed:t<1?1:t<2?0:.5}),收拔來回:t=>({sheathed:Math.floor(t*2)%2===0,speed:.3}),
  輕擊:t=>({attack:t%1}),重擊:t=>({attack:t%1,heavy:true}),重擊取消:t=>({attack:t%1<.35?(t%1)/.35*.3:0,heavy:true}),跑動重擊:t=>({attack:t%1,heavy:true,speed:1}),
  格擋:()=>({guard:true}),格擋移動:()=>({guard:true,speed:.6}),格擋進出:t=>({guard:Math.floor(t*2)%2===0}),受擊:t=>({hit:t%1}),閃避:t=>({dodge:t%1,speed:.5}),
  戰鬥連段:t=>({heavy:true,speed:dashing(t),attack:combo(t)}),衝刺取消:t=>({heavy:true,speed:dashing(t),attack:brake(t)})
};
const BODY=['Tunic','Legs','Mantle','Belt','Harness','Scarf','Knot'];
// 手與袖口、領巾與披肩、頭髮之間本來就相接，不列入。
const PAIRS=[
  ['手×劍',['Gloves'],['Sword']],['手×鞘上劍柄',['Gloves'],['Hilt']],['衣×鞘上劍柄',['Tunic','Mantle'],['Hilt']],
  ['鞘×腿',['Scabbard'],['Legs']],['鞘×衣襬',['Scabbard'],['Tunic']],['鞘×手',['Scabbard'],['Gloves']],
  ['劍×身',['Sword'],[...BODY,'Face','HairCap']],['劍×鞘',['Sword'],['Scabbard']],
  ['披肩×手',['Mantle'],['Gloves']],['披肩×衣袖',['Mantle'],['Tunic']],['領巾×臉',['Scarf','Knot'],['Face','Ears']],
  ['手×臉髮',['Gloves'],['Face','HairCap','Fringe','Crown']],['手×身',['Gloves'],['Legs','Belt','Harness','Scarf','Knot','Mantle']]
];
// 一段動作裡各對部位最壞的相交面對數。60 Hz 更新，每 1/fps 秒量一次。
function worst(actor,state,{seconds=3,fps=10,pairs=PAIRS,after}={}){
  const scene=stage(actor),out={};
  for(let i=0;i<seconds*fps;i++){
    for(let k=0;k<60/fps;k++)actor.update(100+i/fps+k*dt,dt,state(i/fps+k*dt));
    after?.();
    scene.updateMatrixWorld(true);
    const S=pose(actor);
    for(const [label,a,b] of pairs){
      const n=crossings(faces(S,...a),faces(S,...b));
      if(n>(out[label]?.n??0))out[label]={n,t:(i/fps).toFixed(2)};
    }
  }
  scene.remove(actor.root);
  return out;
}
const told=out=>Object.entries(out).map(([k,v])=>`${k} ${v.n} 對@${v.t}s`).join('、');

test('不穿模：收劍、拔劍、重擊取消、跑停、格擋、直臂揮手等 22 段動作，手、劍、鞘、披肩、領巾互不相交',t=>{
  const bad=[];
  for(const [name,state] of Object.entries(MOVES)){
    const a=createActor('oak'),out=worst(a,state);
    if(Object.keys(out).length)bad.push(`${name}：${told(out)}`);
    a.dispose();
  }
  t.diagnostic(`${Object.keys(MOVES).length} 段 × ${PAIRS.length} 對，每段 3 秒、每秒量 10 次`);
  assert.deepEqual(bad,[]);
});

test('不穿模（逐幀）：輕擊與重擊各兩輪，手不切進劍、柄頭不切進袖口',t=>{
  const pairs=[['手×劍',['Gloves'],['Sword']],['劍×衣',['Sword'],['Tunic','Mantle']]];
  for(const [name,heavy] of [['輕擊',false],['重擊',true]]){
    const a=createActor('oak'),scene=stage(a);let low=Infinity;
    for(let f=0;f<120;f++){
      a.update(100+f*dt,dt,{attack:f*dt%1,heavy});scene.updateMatrixWorld(true);
      const S=pose(a),sword=faces(S,'Sword');
      for(const [label,x,y] of pairs)assert.equal(crossings(faces(S,...x),faces(S,...y)),0,`${name} ${(f*dt).toFixed(3)}s ${label}`);
      if(f%6===0)low=Math.min(low,gap(sword,faces(S,'Tunic')));
    }
    t.diagnostic(`${name}：劍離衣袖最近 ${mm(low)} mm`);
    a.dispose();
  }
});

// 遊戲裡真的會出現的重疊：actors.js 的 parry 以每秒 25 的速率收放（約 0.2 秒收完），attack 不平滑。
// combat.js#follow 在掩護（guard）之後切到 yield、dash、stun、cancel 時，前幾幀格擋還沒放完就開始舉劍。
const AFTER_GUARD={拔劍:t=>.23*Math.min(1,t/.22),衝刺:t=>.23+.19*t/.5,揮擊:t=>.42+t,取消:t=>.42*Math.max(0,1-t/.34)};
test('不穿模（逐幀）：掩護中切到拔劍、衝刺、揮擊、取消，格擋還沒放完的 0.4 秒',t=>{
  const bad=[];let samples=0;
  for(const [name,raise] of Object.entries(AFTER_GUARD))for(const speed of [0,1]){
    const a=createActor('oak'),scene=stage(a);
    for(let f=0;f<30;f++)a.update(100+f*dt,dt,{guard:true,heavy:true,speed});
    for(let f=0;f<24;f++){
      a.update(100.5+f*dt,dt,{heavy:true,speed,attack:raise(f*dt)});scene.updateMatrixWorld(true);
      const S=pose(a);samples++;
      for(const [label,x,y] of PAIRS){const n=crossings(faces(S,...x),faces(S,...y));if(n)bad.push(`${name} 速度 ${speed} ${(f*dt).toFixed(3)}s ${label} ${n} 對`)}
    }
    a.dispose();
  }
  t.diagnostic(`4 種切換 × 2 種速度 × 24 幀 = ${samples} 個姿勢 × ${PAIRS.length} 對`);
  assert.deepEqual(bad,[]);
});

// combat.js#follow 和 raid.js#formation 在正常出招時會放開格擋，過渡由上一項逐幀驗。
// 持續同時給兩種動作用來檢查肩膀的活動範圍，避免日後改連段又穿模。
test('不穿模：持續格擋接重擊連段，含手臂橫過胸前的極限姿勢',()=>{
  const state=t=>({heavy:true,guard:true,speed:dashing(t),attack:combo(t)});
  const a=createActor('oak'),out=worst(a,state);
  a.dispose();
  assert.equal(told(out),'');
  // 原本每秒抽 10 次會漏掉第 51 幀後片碰到軀幹，補量整段前後片與上衣。
  const pairs=[['披肩×衣袖',['Mantle'],['Tunic']]];
  for(const [name,move] of Object.entries({衝刺:state,定點:t=>({...state(t),speed:0}),取消:t=>({...state(t),attack:brake(t)})})){
    const actor=createActor('oak'),fine=worst(actor,move,{seconds:1.8,fps:60,pairs});
    actor.dispose();
    assert.equal(told(fine),'',name+' '+told(fine));
  }
});

// 沒有被收成一個點的劍柄。
function hilts(actor){
  const S=pose(actor);
  return ['Hilt','Sword'].filter(name=>{
    const f=faces(S,name),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
    for(let i=0;i<f.length;i++){lo[i%3]=Math.min(lo[i%3],f[i]);hi[i%3]=Math.max(hi[i%3],f[i])}
    return len(sub(hi,lo))>.05;
  });
}
test('只有一把有效的劍柄：收劍在鞘上、出劍在手上，合照後再出劍也一樣',t=>{
  const a=createActor('oak'),scene=stage(a),seen=[];
  let time=10;
  const run=(label,state,want)=>{
    for(let f=0;f<40;f++)a.update(time+=dt,dt,state);
    scene.updateMatrixWorld(true);
    const got=hilts(a);seen.push(`${label} ${got.join('+')||'無'}`);
    assert.deepEqual(got,[want],label);
    assert.equal(a.blade.visible,want==='Sword',`${label}：blade.visible 與畫面不一致`);
  };
  run('收劍',{sheathed:true},'Hilt');run('出劍',{},'Sword');run('重擊',{attack:.5,heavy:true},'Sword');run('格擋',{guard:true},'Sword');
  run('收劍說話',{sheathed:true,talk:true},'Hilt');
  // 合照：先照常更新，再擺姿勢；pose 會把手上的劍收掉。
  for(const state of [{sheathed:true},{}]){
    for(let f=0;f<20;f++){a.update(time+=dt,dt,state);a.pose({id:'wave'},{since:f*dt,time,slot:'right'})}
    scene.updateMatrixWorld(true);
    const got=hilts(a);seen.push(`合照（${state.sheathed?'收劍':'出劍'}）${got.join('+')||'無'}`);
    assert.ok(got.length<=1&&!got.includes('Sword'),'合照時手上還有劍');
  }
  run('合照後出劍',{},'Sword');run('再收劍',{sheathed:true},'Hilt');
  t.diagnostic(seen.join('；'));
  // 反例：出劍時硬把鞘上的劍柄放回原大，要數得到兩把。
  for(let f=0;f<10;f++)a.update(time+=dt,dt,{});
  joint(a,'SheathedGrip').scale.setScalar(1);scene.updateMatrixWorld(true);
  assert.deepEqual(hilts(a),['Hilt','Sword'],'兩把劍柄同時出現沒被抓到');
  a.dispose();
});

test('名稱與骨架不變：root/update/equip/pose/face/dispose、blade/base/tip、S03 關節與掛點',t=>{
  const neo=createActor('oak');selectFolk('original');
  const old=createActor('oak');selectFolk('sculpt');
  assert.equal(old.root.userData.folk,undefined,'對照組不是原造型');
  assert.deepEqual(Object.keys(neo),Object.keys(old));
  for(const k of ['root','update','equip','pose','face','dispose','blade','base','tip'])assert.ok(neo[k],`少了 ${k}`);
  assert.deepEqual([neo.base.name,neo.tip.name],[old.base.name,old.tip.name]);
  const A=old.root.children.find(m=>m.isSkinnedMesh&&m!==old.blade).skeleton,B=skinOf(neo).skeleton;
  for(const b of A.bones){
    const twin=B.getBoneByName(b.name);
    assert.ok(twin,`少了關節 ${b.name}`);
    assert.equal(twin.parent?.name,b.parent?.name,`${b.name} 換了上層`);
    assert.ok(len(sub(jointAt(A,b.name),jointAt(B,b.name)))<1e-6,`${b.name} 的綁定位置變了`);
  }
  for(const name of ['socket_weapon_r','SheathedGrip','Edge','Point'])assert.ok(A.getBoneByName(name)&&B.getBoneByName(name),`掛點 ${name}`);
  const extra=B.bones.map(b=>b.name).filter(n=>!A.getBoneByName(n)),own=extra.filter(n=>!/^(Right|Left)(Index|Middle|Ring|Little|Thumb)[12]$/.test(n));
  t.diagnostic(`原有 ${A.bones.length} 個關節都在；新增 ${extra.length} 個，其中手指 ${extra.length-own.length} 個，樫自己的：${own.join('、')}`);
  assert.deepEqual(own.sort(),['DrawnSword','LeftCape','LeftCapeBack','RightCape','RightCapeBack','Scabbard']);
  neo.dispose();old.dispose();
});

test('揮劍方向不變：Edge→Point 的方向與長度和原造型逐幀相同；位置因握把移到掌心而平移',t=>{
  const neo=createActor('oak');selectFolk('original');
  const old=createActor('oak');selectFolk('sculpt');
  const scene=stage(neo,old),at=(a,n)=>a.root.getObjectByName(n).getWorldPosition(new T.Vector3());
  const seen=[];
  for(const [name,state] of Object.entries({輕擊:t=>({attack:t%1}),重擊:t=>({attack:t%1,heavy:true}),格擋:()=>({guard:true}),拔劍跑:()=>({speed:1}),拔劍站:()=>({}),受擊:t=>({hit:t%1})})){
    let turn=0,shift=0,stretch=0;
    for(let f=0;f<120;f++){
      const s=state(f*dt);neo.update(50+f*dt,dt,s);old.update(50+f*dt,dt,s);scene.updateMatrixWorld(true);
      const a=at(old,'Point').sub(at(old,'Edge')),b=at(neo,'Point').sub(at(neo,'Edge'));
      turn=Math.max(turn,a.angleTo(b));stretch=Math.max(stretch,Math.abs(a.length()-b.length()));
      shift=Math.max(shift,at(old,'Edge').distanceTo(at(neo,'Edge')),at(old,'Point').distanceTo(at(neo,'Point')));
    }
    seen.push(`${name} 平移 ${mm(shift)} mm`);
    assert.ok(turn<1e-4,`${name}：劍身方向差 ${turn} rad`);
    assert.ok(stretch<1e-6,`${name}：Edge 到 Point 的長度變了`);
    // 量到的上限是輕擊 118 mm：手腕轉去順著握柄，掛點跟著拳頭繞腕關節走。這是回歸線，不是驗收標準。
    assert.ok(shift<.13,`${name}：劍的位置平移 ${mm(shift)} mm`);
  }
  t.diagnostic(`方向差 < 0.0001 rad；${seen.join('，')}`);
  neo.dispose();old.dispose();
});

test('反例：鞘不跟著腿擺就切進大腿；用細柄的握法握這支劍，手指就切進握把',t=>{
  // 全速跑：正常 0 對；每幀把鞘的擺動歸零，量測要抓得到。
  const run=t=>({sheathed:true,speed:1}),legs=[['鞘×腿',['Scabbard'],['Legs']]];
  let a=createActor('oak');
  const swinging=worst(a,run,{pairs:legs});a.dispose();
  a=createActor('oak');
  const still=worst(a,run,{pairs:legs,after:()=>joint(a,'Scabbard').quaternion.identity()});a.dispose();
  t.diagnostic(`全速跑 鞘×腿：跟著擺 ${swinging['鞘×腿']?.n??0} 對，不擺 ${still['鞘×腿']?.n??0} 對`);
  assert.equal(swinging['鞘×腿'],undefined);
  assert.ok(still['鞘×腿']?.n>0,'鞘切進腿沒被抓到');
  // 出劍站立：正常 0 對；把四指收成握 12 mm 細柄的緊拳，量測要抓得到。
  const grip=[['手×劍',['Gloves'],['Sword']]];
  a=createActor('oak');
  const fitted=worst(a,()=>({}),{seconds:1,pairs:grip});a.dispose();
  a=createActor('oak');
  const tight=worst(a,()=>({}),{seconds:1,pairs:grip,after:()=>{for(const f of ['Index','Middle','Ring','Little']){joint(a,'Right'+f+'1').rotation.z=.9;joint(a,'Right'+f+'2').rotation.z=1.6}}});a.dispose();
  t.diagnostic(`出劍站立 手×劍：合手 ${fitted['手×劍']?.n??0} 對，緊拳 ${tight['手×劍']?.n??0} 對`);
  assert.equal(fitted['手×劍'],undefined);
  assert.ok(tight['手×劍']?.n>0,'手指切進握把沒被抓到');
});
