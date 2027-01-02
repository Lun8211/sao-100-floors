// MIT · ai_assisted: true · human_reviewed: true
// 朔姨精雕造型的專屬 CPU 檢查：node --test floors/floor-054/tests/check-folk-shuo.mjs
// 通用項目（單一蒙皮、預算、五指、表情、回退、倒影）在 check-folk.mjs 的 shuo 那一列。
// 遊戲裡朔姨只站立、轉身、說話（game.js 只給 talk）；走路是強制壓力姿勢，兩種分開列。
import test from 'node:test';
import assert from 'node:assert/strict';
import {T,load,triangles,skinOf,pose,faces,crossings,gap} from './folk-probe.mjs';
const {createActor}=await load('actors.js'),{selectFolk}=await load('folk.js');
const mm=v=>+(v*1000).toFixed(1);

// 每個頂點權重最大的骨頭名。
function dominant(skin){
  const {skinIndex:j,skinWeight:w}=skin.geometry.attributes;
  return Array.from({length:j.count},(_,i)=>{
    let k=0;for(let c=1;c<4;c++)if(w.getComponent(i,c)>w.getComponent(i,k))k=c;
    return skin.skeleton.bones[j.getComponent(i,k)].name;
  });
}
// 一個部位裡，第一個角的主骨頭名符合 keep 的三角形（世界座標）。
function facesBy(S,lead,name,keep){
  const part=S.parts.find(p=>p.name===name),out=[];
  for(let f=part.start;f<part.start+part.count;f+=3)if(keep(lead[S.index[f]]))
    for(let c=0;c<3;c++){const k=3*S.index[f+c];out.push(S.P[k],S.P[k+1],S.P[k+2])}
  return new Float32Array(out);
}
// 幾個部位的頂點座標，不重複；keep 可再篩。
function points(S,names,keep=()=>true){
  const seen=new Set(),out=[];
  for(const {name,start,count} of S.parts)if(names.includes(name))for(let i=start;i<start+count;i++){
    const v=S.index[i];if(seen.has(v))continue;seen.add(v);
    const p=[S.P[3*v],S.P[3*v+1],S.P[3*v+2]];if(keep(p,v))out.push(p);
  }
  return out;
}
const flat=list=>new Float32Array(list.flat());
const mean=list=>list.reduce((s,p)=>[s[0]+p[0],s[1]+p[1],s[2]+p[2]],[0,0,0]).map(v=>v/list.length);
const stage=actor=>{const scene=new T.Scene();scene.add(actor.root);return scene};
// 以 60 Hz 推進、每 step 幀量一次。
function play(actor,scene,state,seconds,step,each,from=100){
  for(let i=0;i<seconds*60;i++){
    actor.update(from+i/60,1/60,state(i/60));
    if(i%step)continue;
    scene.updateMatrixWorld(true);
    each(pose(actor),i/60);
  }
}
// 封閉管狀部位的平均粗細：4V/A（圓管等於直徑，六角管約 1.73 倍半徑）。
function thickness(f){
  const n=f.length/9,c=[0,0,0];
  for(let i=0;i<f.length;i+=3)for(let k=0;k<3;k++)c[k]+=f[i+k]*3/f.length;
  let V=0,A=0;
  for(let t=0;t<n;t++){
    const [ax,ay,az,bx,by,bz,cx,cy,cz]=Array.from(f.subarray(9*t,9*t+9),(v,i)=>v-c[i%3]);
    V+=(ax*(by*cz-bz*cy)+ay*(bz*cx-bx*cz)+az*(bx*cy-by*cx))/6;
    A+=Math.hypot((by-ay)*(cz-az)-(bz-az)*(cy-ay),(bz-az)*(cx-ax)-(bx-ax)*(cz-az),(bx-ax)*(cy-ay)-(by-ay)*(cx-ax))/2;
  }
  return 4*Math.abs(V)/A;
}
// 過一組點的最小平方平面 z=ax+by+c。
function plane(list){
  let sx=0,sy=0,sz=0,xx=0,xy=0,yy=0,xz=0,yz=0;const n=list.length;
  for(const [x,y,z] of list){sx+=x;sy+=y;sz+=z;xx+=x*x;xy+=x*y;yy+=y*y;xz+=x*z;yz+=y*z}
  const det=(m)=>m[0]*(m[4]*m[8]-m[5]*m[7])-m[1]*(m[3]*m[8]-m[5]*m[6])+m[2]*(m[3]*m[7]-m[4]*m[6]);
  const M=[xx,xy,sx,xy,yy,sy,sx,sy,n],D=det(M),col=(k,v)=>M.map((m,i)=>i%3===k?v[i/3|0]:m),v=[xz,yz,sz];
  const [a,b,c]=[0,1,2].map(k=>det(col(k,v))/D);
  return ([x,y])=>a*x+b*y+c;
}

test('眼鏡：鏡框、鏡樑、鏡腳有厚度，鏡腳搭在兩耳上緣並繞到耳後，眨眼時眼瞼與睫毛留在鏡片後面',t=>{
  const actor=createActor('shuo'),scene=stage(actor);
  for(const blink of [0,.5,1]){
    actor.update(100,1/60,{});actor.face({blink});scene.updateMatrixWorld(true);
    const S=pose(actor),glasses=faces(S,'Glasses');
    assert.equal(crossings(glasses,faces(S,'Face','Eyes','Lids','Lashes','Brows','Ears')),0,`眨眼 ${blink}：眼鏡切到臉、眼或耳`);
    const all=points(S,['Glasses']),front=Math.max(...all.map(p=>p[2]));
    let least=Infinity;
    for(const s of [-1,1]){
      // 這一側的鏡框圈（不含鏡樑與往後的鏡腳），鏡片當成過鏡框的平面。
      const rim=all.filter(p=>s*p[0]>.006&&p[2]>front-.01),lens=plane(rim);
      const cx=mean(rim)[0],cy=mean(rim)[1],r=Math.max(...rim.map(p=>Math.hypot(p[0]-cx,p[1]-cy)));
      const eye=points(S,['Lids','Lashes','Eyes'],p=>Math.hypot(p[0]-cx,p[1]-cy)<r);
      assert.ok(eye.length>60,'鏡片後面要有眼睛');
      for(const p of eye)least=Math.min(least,lens(p)-p[2]);
      if(!blink){
        const ear=points(S,['Ears'],p=>s*p[0]>0),top=Math.max(...ear.map(p=>p[1])),back=Math.min(...ear.map(p=>p[2]));
        const arm=all.filter(p=>s*p[0]>0&&p[2]<front-.02),near=gap(flat(arm),flat(ear));
        assert.ok(arm.length>=30,'這一側有鏡腳');
        assert.ok(near<.004,`鏡腳離耳朵 ${mm(near)} mm`);
        assert.ok(Math.min(...arm.map(p=>p[2]))<back,'鏡腳尾端繞到耳後');
        assert.ok(arm.some(p=>p[1]>top-.001&&p[2]<Math.max(...ear.map(q=>q[2]))),'鏡腳從耳朵上緣過');
        t.diagnostic(`${s<0?'右':'左'}鏡腳離耳 ${mm(near)} mm`);
      }
    }
    assert.ok(least>.0005,`眨眼 ${blink}：眼瞼或睫毛離鏡片平面 ${mm(least)} mm`);
    t.diagnostic(`眨眼 ${blink}：眼瞼、睫毛、眼珠離鏡片平面最近 ${mm(least)} mm`);
    if(!blink){
      const wide=thickness(glasses);
      assert.ok(wide>.002&&wide<.006,`鏡框粗細 ${mm(wide)} mm`);
      const bun=points(S,['Bun']),shell=points(S,['HairCap']),deep=Math.max(...bun.map(p=>p[2]))-Math.min(...bun.map(p=>p[2]));
      const out=Math.min(...shell.map(p=>p[2]))-Math.min(...bun.map(p=>p[2]));
      assert.ok(deep>.06&&out>.03,`髮髻厚 ${mm(deep)} mm、突出後腦 ${mm(out)} mm`);
      t.diagnostic(`鏡框粗細 ${mm(wide)} mm；髮髻厚 ${mm(deep)} mm、突出後腦 ${mm(out)} mm`);
    }
  }
  actor.dispose();
});

test('左右是朔姨自己的：借衣簿與針包在左手（+X），報數的是右手；月桂在左、灰髮束與剪刀在右、貝雷垂向右',()=>{
  const actor=createActor('shuo'),scene=stage(actor),skin=skinOf(actor),lead=dominant(skin),ix=skin.geometry.index.array;
  const owners=name=>{const s=new Set();for(const p of actor.root.userData.folkParts)if(p.name===name)for(let i=p.start;i<p.start+p.count;i++)s.add(lead[ix[i]]);return [...s]};
  assert.deepEqual(owners('Book'),['LeftHand']);
  assert.deepEqual(owners('Pincushion'),['LeftForeArm']);
  actor.update(100,1/60,{});scene.updateMatrixWorld(true);
  const S=pose(actor),x=name=>mean(points(S,[name]))[0],face=x('Face');
  assert.ok(x('Book')>0&&x('Book')>mean(points(S,['Hands'],(p,v)=>lead[v].startsWith('Right')))[0]+.08,'借衣簿在她的左手邊');
  assert.ok(x('Pincushion')>.1,'針包在左腕');
  assert.ok(x('Laurel')>face+.03,'月桂別在左邊');
  assert.ok(x('Streak')<face-.02,'灰髮束在右額');
  assert.ok(x('Shears')<-.02,'剪刀插在口袋右緣');
  assert.ok(x('Beret')<face-.004,'貝雷垂向右');
  // 說話時舉起來的是右手。
  let right=-Infinity,left=-Infinity;
  play(actor,scene,()=>({talk:true}),2,6,S=>{
    right=Math.max(right,mean(points(S,['Hands'],(p,v)=>lead[v].startsWith('Right')))[1]);
    left=Math.max(left,mean(points(S,['Hands'],(p,v)=>lead[v].startsWith('Left')))[1]);
  });
  assert.ok(right>left+.15,`說話時右手比左手高 ${mm(right-left)} mm`);
  actor.dispose();
});

test('借衣簿與報數：左手貼著封面不切書；右手從食指數到拇指再收拳；數完收回不進書頁、不穿過左手',t=>{
  const actor=createActor('shuo'),scene=stage(actor),skin=skinOf(actor),lead=dominant(skin);
  const wrist=skin.skeleton.getBoneByName('RightHand'),at=new T.Vector3(),names=['Index','Middle','Ring','Little','Thumb'];
  const reach=names.map(()=>[]),times=[];
  let cut=0,through=0,clear=Infinity,hold=0,body=0;
  // 說話 6.5 秒（兩輪報數）、停 2.5 秒收回、再說 2 秒。
  play(actor,scene,s=>({talk:s<6.5||s>=9}),11,2,(S,s)=>{
    const R=facesBy(S,lead,'Hands',n=>n.startsWith('Right')),L=facesBy(S,lead,'Hands',n=>n.startsWith('Left')),book=faces(S,'Book');
    cut=Math.max(cut,crossings(R,book));through=Math.max(through,crossings(R,L));hold=Math.max(hold,crossings(L,book));
    body=Math.max(body,crossings(faces(S,'Hands','Book','Pincushion'),faces(S,'Dress','Skirt','Apron','Belt','Shears','Cowl')));
    clear=Math.min(clear,gap(R,book));
    wrist.getWorldPosition(at);
    names.forEach((n,i)=>reach[i].push(Math.max(...points(S,['Hands'],(p,v)=>lead[v]==='Right'+n+'2').map(p=>Math.hypot(p[0]-at.x,p[1]-at.y,p[2]-at.z)))));
    times.push(s);
  });
  assert.equal(hold,0,'左手切到借衣簿');
  assert.equal(cut,0,'右手切到借衣簿');
  assert.equal(through,0,'右手穿過左手');
  assert.equal(body,0,'手、借衣簿或針包切進衣服');
  assert.ok(clear>.004,`右手離借衣簿最近 ${mm(clear)} mm`);
  // 每根手指伸直與收起差得夠遠，而且依食指、中指、無名指、小指、拇指的順序伸出。
  const span=reach.map(r=>[Math.min(...r),Math.max(...r)]),out=(i,k)=>reach[i][k]>span[i][0]+.7*(span[i][1]-span[i][0]);
  span.forEach(([a,b],i)=>assert.ok(b-a>.018,`${names[i]} 伸收只差 ${mm(b-a)} mm`));
  const counts=times.map((_,k)=>names.filter((n,i)=>out(i,k)).length),talking=k=>times[k]>.6&&times[k]<6.4;
  for(let n=0;n<=5;n++)assert.ok(counts.some((c,k)=>talking(k)&&c===n),`說話時沒有出現伸出 ${n} 根手指的時刻`);
  const fist=counts.findIndex((c,k)=>talking(k)&&c===0),first=names.map((n,i)=>times.find((s,k)=>k>fist&&out(i,k)));
  for(let i=1;i<5;i++)assert.ok(first[i]>first[i-1],`握拳之後 ${names[i]} 要在 ${names[i-1]} 之後伸出：${first}`);
  // 左手一直貼在書上。
  actor.update(200,1/60,{});scene.updateMatrixWorld(true);
  // 在左手自己的座標裡量：四指末節落在封面範圍內，指腹離封面不到 6 mm 也不陷進去。
  const S=pose(actor),hand=skin.skeleton.getBoneByName('LeftHand'),inv=hand.matrixWorld.clone().invert(),w=new T.Vector3();
  const local=p=>w.set(...p).applyMatrix4(inv).toArray(),book=points(S,['Book']).map(local);
  const cover=Math.max(...book.map(p=>p[0])),box=k=>[Math.min(...book.map(p=>p[k])),Math.max(...book.map(p=>p[k]))];
  const pads=points(S,['Hands'],(p,v)=>/^Left(Index|Middle|Ring|Little)2$/.test(lead[v])).map(local),touch=Math.min(...pads.map(p=>p[0]))-cover;
  assert.ok(touch>0&&touch<.006,`左手指腹離封面 ${mm(touch)} mm`);
  for(const k of [1,2])assert.ok(pads.every(p=>p[k]>box(k)[0]&&p[k]<box(k)[1]),'四指末節要落在封面上');
  t.diagnostic(`右手離借衣簿最近 ${mm(clear)} mm；左手指腹離封面 ${mm(touch)} mm；各指伸收差 ${span.map(([a,b])=>mm(b-a)).join('/')} mm；握拳後依序伸出於 ${first.map(s=>s.toFixed(2)).join('/')} 秒`);
  actor.dispose();
});

test('反例：把借衣簿挪到右手收回的路上、把鏡框壓進臉，量測要抓得到',()=>{
  const actor=createActor('shuo'),scene=stage(actor),skin=skinOf(actor),lead=dominant(skin);
  let worst=0;
  play(actor,scene,s=>({talk:s<1.5}),4,4,S=>{
    const R=facesBy(S,lead,'Hands',n=>n.startsWith('Right')),book=faces(S,'Book');
    // 整本書平移到右手掌心的位置。
    const a=mean(points(S,['Book'])),b=mean(points(S,['Hands'],(p,v)=>lead[v]==='RightHand'));
    for(let i=0;i<book.length;i+=3)for(let k=0;k<3;k++)book[i+k]+=b[k]-a[k];
    worst=Math.max(worst,crossings(R,book));
  });
  assert.ok(worst>20,`書放進右手卻只量到 ${worst} 對相交`);
  actor.update(100,1/60,{});actor.face({blink:1});scene.updateMatrixWorld(true);
  const S=pose(actor),glasses=faces(S,'Glasses');
  for(let i=2;i<glasses.length;i+=3)glasses[i]-=.006;
  assert.ok(crossings(glasses,faces(S,'Face','Lids','Lashes','Brows'))>10,'鏡框往臉壓 6 mm 要量到相交');
  actor.dispose();
});

// 裙襬一圈（蒙皮前最低的那排頂點），依繞身體的角度排序。
function hemRing(actor){
  const skin=skinOf(actor),p=skin.geometry.attributes.position,ix=skin.geometry.index.array,part=actor.root.userData.folkParts.find(q=>q.name==='Skirt');
  const ids=[...new Set(ix.slice(part.start,part.start+part.count))],low=Math.min(...ids.map(i=>p.getY(i)));
  return ids.filter(i=>p.getY(i)<low+.002).sort((a,b)=>Math.atan2(p.getX(a),p.getZ(a))-Math.atan2(p.getX(b),p.getZ(b)));
}
// 相鄰兩段裙襬的夾角比站姿多折了幾度。
function hemFold(S,ring,rest){
  const P=i=>[S.P[3*i],S.P[3*i+1],S.P[3*i+2]],n=ring.length,turn=[];
  for(let k=0;k<n;k++){
    const a=P(ring[(k+n-1)%n]),b=P(ring[k]),c=P(ring[(k+1)%n]),u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-b[0],c[1]-b[1],c[2]-b[2]];
    turn.push(Math.acos(Math.min(1,Math.max(-1,(u[0]*v[0]+u[1]*v[1]+u[2]*v[2])/(Math.hypot(...u)*Math.hypot(...v)))))*180/Math.PI);
  }
  return rest?Math.max(...turn.map((d,k)=>d-rest[k])):turn;
}
const MOVES={
  遊戲內:{站立:()=>({}),說話:s=>({talk:s%3<2})},
  強制壓力:{慢走:()=>({speed:.34}),快走:()=>({speed:.7}),全速大步:()=>({speed:1}),走到停:s=>({speed:s<1.5?1:s<3?0:.5})}
};
function stride(actor,scene,state,seconds=4){
  const ring=hemRing(actor);
  actor.update(50,1/60,{});scene.updateMatrixWorld(true);
  const rest=hemFold(pose(actor),ring);
  let cut=0,fold=0,low=Infinity,sole=Infinity;
  play(actor,scene,state,seconds,3,S=>{
    const legs=faces(S,'Legs');
    cut=Math.max(cut,crossings(faces(S,'Skirt','Apron'),legs));
    fold=Math.max(fold,hemFold(S,ring,rest));
    low=Math.min(low,...ring.map(i=>S.P[3*i+1]));
    for(let i=1;i<legs.length;i+=3)sole=Math.min(sole,legs[i]);
  });
  return {cut,fold,low,sole};
}

test('裙襬與靴：遊戲內動作（站立、說話）裙襬、圍裙不切靴也不折；強制大步（慢走、快走、全速、急停）另列，同樣零相交',t=>{
  const wrong=[];
  for(const [kind,moves] of Object.entries(MOVES))for(const [name,state] of Object.entries(moves)){
    const actor=createActor('shuo'),scene=stage(actor),{cut,fold,low,sole}=stride(actor,scene,state);
    t.diagnostic(`${kind}｜${name}：裙襬、圍裙 × 靴襪 ${cut} 對；裙襬相鄰兩段最多比站姿多折 ${fold.toFixed(1)}°；裙襬最低離地 ${mm(low)} mm；鞋底最低 ${mm(sole)} mm`);
    if(cut)wrong.push(`${kind}｜${name}：靴或腿切出裙子 ${cut} 對`);
    if(!(fold<(kind==='遊戲內'?8:35)))wrong.push(`${kind}｜${name}：裙襬折 ${fold.toFixed(1)}°`);
    if(!(low>.12))wrong.push(`${kind}｜${name}：裙襬垂到 ${mm(low)} mm`);
    actor.dispose();
  }
  assert.deepEqual(wrong,[]);
});

test('反例：把裙子改成只跟骨盆，全速大步時靴子要切出裙襬',()=>{
  const actor=createActor('shuo'),scene=stage(actor),skin=skinOf(actor),{skinIndex:j,skinWeight:w}=skin.geometry.attributes;
  const hips=skin.skeleton.bones.findIndex(b=>b.name==='Hips'),ix=skin.geometry.index.array;
  for(const p of actor.root.userData.folkParts)if(p.name==='Skirt'||p.name==='Apron')for(let i=p.start;i<p.start+p.count;i++){j.setXYZW(ix[i],hips,0,0,0);w.setXYZW(ix[i],1,0,0,0)}
  const {cut}=stride(actor,scene,MOVES.強制壓力.全速大步);
  assert.ok(cut>0,'硬裙子配大步卻沒有量到相交');
  actor.dispose();
});

test('介面與骨架照舊；南窗店主（shuo＋客人配置）不穿朔姨的樣板',()=>{
  const actor=createActor('shuo');
  for(const k of ['update','equip','pose','face','dispose'])assert.equal(typeof actor[k],'function',k);
  assert.ok(actor.root.isObject3D&&actor.root.userData.folk==='sculpt');
  const bones=a=>{const out=[];a.root.traverse(o=>{if(o.isBone)out.push(o.name)});return out};
  const now=bones(actor),place=name=>actor.root.getObjectByName(name).position.toArray().map(v=>+v.toFixed(4)).join();
  selectFolk('original');
  const plain=createActor('shuo'),old=bones(plain);
  for(const name of old){
    assert.ok(now.includes(name),`少了骨頭或掛點 ${name}`);
    assert.equal(place(name),plain.root.getObjectByName(name).position.toArray().map(v=>+v.toFixed(4)).join(),`${name} 位置變了`);
  }
  assert.ok(old.includes('socket_weapon_r')&&old.includes('socket_weapon_l')&&old.includes('Head'));
  // 南窗店主和朔姨共用 kind（shuo＋客人配置），但不是朔姨：她穿自己的樣板（N3 的 folk-support.js），不能長出朔姨的貝雷帽、眼鏡、借衣簿。
  // （N2 單獨存在時她維持原造型；N3 給了她自己的造型，這條跟著改，依據是 folk.js#guestRole。）
  const guest={palette:['#267095','#242d53','#ffae5a','#864432'],height:.938};
  selectFolk('sculpt');
  const host=createActor('shuo',guest),worn=new Set((host.root.userData.folkParts??[]).map(p=>p.name));
  for(const part of ['Beret','Glasses','Book','Laurel'])assert.ok(!worn.has(part),`南窗店主不該有朔姨的 ${part}`);
  assert.notEqual(triangles(host.root),triangles(actor.root),'南窗店主不是朔姨的模型');
  for(const a of [actor,plain,host])a.dispose();
});
