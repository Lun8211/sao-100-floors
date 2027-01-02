// MIT · ai_assisted: true · human_reviewed: true
// D4 旅店相簿與旅途合照。這裡全是時間模擬與測試資料：角色站位、時間、視窗比例都是手設，
// IndexedDB 是測試替身，不是玩家實走，也不是瀏覽器畫面。實走與原圖證據在 results/D4。
// 構圖一律用共用 group-photo-core 的 placeParty／frameShot 算，再拿真正的角色頂點量餘裕。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {createHash} from 'node:crypto';

const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
const T=await import('three');
const {createActor}=await import('../../../docs/demos/floor-054/actors.js');
const core=await import('../../../docs/shared/group-photo/group-photo-core.js');
const {venues,SAFE,stamp,composition,margins,fitStill,marksOf,spacing}=await import('../../../docs/demos/floor-054/photo.js');
const {createAlbum,after,turn}=await import('../../../docs/demos/floor-054/album.js');

const spots={
  street:{x:0,y:0,z:9.8,heading:0},
  lake:{x:6.18,y:0,z:1,heading:-Math.PI/2},
  bluff:{x:10.4,y:.032,z:-33.5,heading:-Math.PI/2},
  ball:{x:0,y:0,z:-4,heading:0}
};
const teams=[['partner','zhou'],['partner','oak'],['oak','zhou']];
const poses=['wave','heart','salute','cheer'];
const aspects=[16/9,4/3,21/9,1.25,1];
const slots=['left','center','right'];

test('D4.2 選人後依手勢與身高調整位置，四處入口都可容納，主街邊緣可退回',()=>{
  for(const [name,at] of Object.entries(spots)){
    const widths=new Set();
    for(const team of teams){
      const plan=composition(at,{team,ball:name==='ball'});
      assert.ok(plan.room&&plan.spots.every(p=>plan.free(p.x,p.z)),name);
      widths.add(plan.defaults.side);
      assert.ok(spacing(team,'wave').side>spacing(team,'heart').side);
      assert.ok(spacing(team,'salute').side<spacing(team,'cheer').side);
      assert.equal(plan.defaults.side,spacing(team,'cheer').side);
    }
    assert.equal(widths.size,3);
  }
  assert.ok(spacing(teams[0],'wave').back<spacing(teams[2],'wave').back);
  for(const team of teams)assert.equal(composition({...spots.street,venue:'street',x:2.9},{team}).room,false);
  const edge={...spots.street,x:2.56};
  assert.equal(composition(edge,{team:teams[0]}).room,true);
  assert.equal(composition(edge,{team:teams[1]}).room,false);
});

// 三人照共用站位擺在原點、面向 +z，跑 1.2 秒把姿勢擺定，存下全部頂點與量測用的球。
// 揮手在定格後仍會左右擺（actor-gesture.js 的 sway），快門落在哪個相位不一定，所以多取幾個相位。
const clouds=new Map();
const phases=pose=>pose==='wave'?[0,.29,.58,.87,1.16,1.45]:[0];
function cloud(team,pose,phase=0){
  const key=team.join('-')+' '+pose+' '+phase;
  if(clouds.has(key))return clouds.get(key);
  const d={...core.PHOTO_DEFAULTS,...composition(spots.street,{team}).defaults};
  const {spots:at}=core.placeParty({at:[0,0],heading:0,count:3,...core.layoutFor(16/9,d)});
  const scene=new T.Scene(),ids=[team[0],'hero',team[1]];
  const cast=ids.map((id,i)=>{
    const a=createActor(id),s=at.find(p=>p.slot===slots[i]);
    if(id==='hero')a.equip({crown:'dusk',cuffs:true});
    const {side,back}=spacing(team,pose);
    scene.add(a.root);a.root.position.set((i-1)*side,0,i===1?0:-back);a.root.rotation.y=s.heading;
    return a;
  });
  for(let f=0;f<72;f++){
    const time=10+phase+f/60;
    cast.forEach((a,i)=>{
      a.update(time,1/60,{speed:0,sheathed:true});
      a.pose({id:pose},{since:f<60?f/60:Infinity,time,dt:1/60,slot:slots[i]});
      a.face({smile:1,blink:0});
    });
  }
  scene.updateMatrixWorld(true);
  const all=[],upper=[],v=new T.Vector3();
  for(const a of cast)a.root.traverse(m=>{
    if(!m.isSkinnedMesh||!m.visible)return;
    for(let k=0;k<m.geometry.attributes.position.count;k++){
      m.getVertexPosition(k,v).applyMatrix4(m.matrixWorld);
      all.push(v.x,v.y,v.z);
      if(v.y>1.2)upper.push(v.x,v.y,v.z);
    }
  });
  const marks=cast.flatMap(a=>marksOf(a.root));
  for(const a of cast)a.dispose();
  const made={team,all:Float32Array.from(all),upper:Float32Array.from(upper),marks,at};
  clouds.set(key,made);
  return made;
}
// 頂點真正離畫面四邊多遠（半寬、半高的比例，負值代表被裁掉）。
function truth(camera,points){
  camera.updateMatrixWorld();
  const tan=Math.tan(camera.fov*Math.PI/360),inverse=camera.matrixWorld.clone().invert(),v=new T.Vector3();
  let left=9,right=9,top=9,bottom=9;
  for(let k=0;k<points.length;k+=3){
    v.set(points[k],points[k+1],points[k+2]).applyMatrix4(inverse);
    const h=-v.z*tan,x=v.x/(h*camera.aspect),y=v.y/h;
    left=Math.min(left,1+x);right=Math.min(right,1-x);top=Math.min(top,1-y);bottom=Math.min(bottom,1+y);
  }
  return {left,right,top,bottom};
}
// 某地點、某比例下共用構圖給的鏡頭，放在與 cloud() 相同的原點座標。
function lensFor(name,aspect,pose,framing,shape){
  const plan=composition(spots[name],{team:shape.team,ball:name==='ball',aspect});
  const d={...core.PHOTO_DEFAULTS,...plan.defaults};
  const shot=core.frameShot({spots:shape.at,ground:0,heading:0,framing,aspect,
    landmark:framing==='full'&&plan.landmark?{at:[0,-12]}:null,raise:plan.raise(pose),d});
  const camera=new T.PerspectiveCamera(shot.fov,aspect,.075,400);
  camera.position.set(...shot.pos);camera.lookAt(...shot.look);camera.updateMatrixWorld();
  return {camera,plan,ahead:shot.pos[2]};
}

test('D4.1 四個地點各有取景邊界：站位在平地上、進場不穿欄杆與木桶、鏡頭不退出邊界',t=>{
  for(const [name,at] of Object.entries(spots)){
    const plan=composition(at,{ball:name==='ball'});
    const [x0,x1,z0,z1]=venues[name].ground;
    assert.equal(plan.name,name);
    assert.ok(plan.room,name+' 站得下三人');
    for(const s of plan.spots)assert.ok(s.x>=x0&&s.x<=x1&&s.z>=z0&&s.z<=z1,`${name} ${s.slot} 站位在平地內`);
    // 照共用 group-photo.js 的 open()：起點是 entryPoint，路上三分之一、三分之二被擋就改成原地出現。
    const walks=plan.spots.filter(s=>s.slot!=='center').map(s=>{
      const start=core.entryPoint(s,at.heading,plan.defaults.offstage);
      return [.33,.66,1].every(k=>plan.free(start.x+(s.x-start.x)*k,start.z+(s.z-start.z)*k))&&plan.free(start.x,start.z);
    });
    t.diagnostic(`${name} 進場距離 ${plan.defaults.offstage} m，兩側可走 ${plan.runs.join('／')} m，走進來 ${walks.map(w=>w?'是':'否（原地出現）').join('／')}`);
    assert.ok(walks.some(Boolean),name+' 至少一位同伴能走進來');
    // 原本一律 1.64 m 的進場起點：湖邊與白尾崖都落在欄杆外或木桶裡。
    const old=plan.spots.filter(s=>s.slot!=='center').map(s=>core.entryPoint(s,at.heading,1.64)).map(p=>plan.free(p.x,p.z));
    if(name==='lake'||name==='bluff')assert.ok(old.includes(false),name+' 的舊起點在邊界外');
    else assert.ok(old.every(Boolean),name+' 的舊起點本來就在平地上');
  }
  // 湖邊：靠木桶那一側不走進來，另一側走。白尾崖：兩側都在扶手內起步。
  const lake=composition(spots.lake),bluff=composition(spots.bluff);
  assert.ok(lake.runs[0]>=1.2&&lake.runs[1]<=.4,'湖邊只有北側有路');
  assert.ok(bluff.defaults.offstage<=1.25&&bluff.runs[0]===bluff.runs[1],'白尾崖兩側等長，起點在扶手內');
  assert.equal(composition(spots.street).defaults.offstage,1.64);
  assert.equal(composition(spots.ball,{ball:true}).defaults.offstage,1.64);
  // 視窗愈窄，共用全身構圖退得愈遠。邊界內要靠放寬視角把鏡頭留住。
  for(const [name,at] of Object.entries(spots))for(const aspect of aspects){
    const plan=composition(at,{ball:name==='ball',aspect});
    for(const framing of ['half','full'])assert.ok(plan.lens(framing)<=plan.reach+1e-6,`${name} ${framing} ${aspect.toFixed(2)} 鏡頭在 ${plan.reach} m 內`);
  }
  const square=composition(spots.street,{aspect:1});
  assert.ok(square.defaults.fullFov>core.PHOTO_DEFAULTS.fullFov,'方形視窗的主街全身照放寬了視角');
  assert.equal(composition(spots.street,{aspect:16/9}).defaults.fullFov,core.PHOTO_DEFAULTS.fullFov,'16:9 沿用共用視角');
  // 不認得的地點不設邊界，仍照呼叫端給的 free。
  const wild=composition({x:40,z:40,heading:1});
  assert.equal(wild.name,null);assert.equal(wild.reach,Infinity);assert.ok(wild.room);
});

test('D4.1／D4.2 四地、三組同伴、四種姿勢、半身與全身：臉、舉起的手與花冠都在安全框內',t=>{
  let worst={v:9},raw={v:9},moved=0,total=0,still=0;
  for(const name of Object.keys(spots))for(const aspect of aspects)for(const team of teams)for(const pose of poses)for(const phase of phases(pose)){
    const shape=cloud(team,pose,phase);
    for(const framing of ['half','full']){
      const {camera,plan,ahead}=lensFor(name,aspect,pose,framing,shape);
      const key=`${name} ${team.join('-')} ${pose} ${framing} ${aspect.toFixed(2)} 相位 ${phase}`;
      const points=framing==='half'?shape.upper:shape.all;
      const was=truth(camera,points),before=camera.position.clone(),shotFov=camera.fov;
      const fitted=fitStill(camera,shape.marks,{room:Math.max(0,plan.reach-ahead)});
      const now=truth(camera,points);
      total++;
      const least=m=>framing==='half'?Math.min(m.left,m.right,m.top):Math.min(m.left,m.right,m.top,m.bottom);
      if(least(was)<raw.v)raw={v:least(was),key};
      if(least(now)<worst.v)worst={v:least(now),key};
      if(fitted.pan||fitted.back||fitted.fov!==shotFov){moved++;if(pose==='heart'||pose==='salute'||framing==='full')still++}
      else assert.ok(camera.position.equals(before)&&camera.fov===shotFov,key+' 已在框內的構圖不動');
      // 量測球略大於實際輪廓，所以真實頂點的餘裕不得小於安全邊界。
      assert.ok(least(now)>=SAFE-.005,`${key} 餘裕 ${least(now).toFixed(3)}`);
      assert.ok(least(now)>=least(was)-.02,key+' 修正不會讓任何一邊更擠');
      assert.ok(camera.position.z<=plan.reach+1e-6,key+' 修正後鏡頭仍在邊界內');
      // 三張臉（含頭髮與花冠）在框內，且不落在左下角浮水印那一條。
      const faces=margins(camera,shape.marks.filter(m=>m.head));
      assert.ok(Math.min(faces.left,faces.right,faces.top)>=SAFE,key+' 三張臉在安全框內');
      for(const m of shape.marks.filter(m=>m.head)){
        const v=m.at.clone().project(camera);
        assert.ok(v.y>-.6,key+' 臉不在底部浮水印帶');
      }
    }
  }
  t.diagnostic(`共 ${total} 種構圖，${moved} 種被拉回安全框。共用構圖原本最擠 ${raw.v.toFixed(3)}（${raw.key}），修正後最擠 ${worst.v.toFixed(3)}（${worst.key}），安全邊界 ${SAFE}`);
  assert.ok(raw.v<SAFE,'D3 之後樫的直臂揮手確實會擠到邊界內（若不再成立，請重新檢查是否還需要修正）');
  assert.equal(still,0,'雙手許願、撫胸禮與所有全身照本來就在框內，不該被動到');
});

test('D4.2 站不下三個人時回報沒有位置；修正被邊界擋住時不硬退',()=>{
  // 兩旁被擋：共用 placeParty 給不出並肩站位。
  const tight=composition({...spots.street,free:(x,z)=>Math.abs(x)<.5});
  assert.equal(tight.room,false);
  const open=composition({...spots.street,free:()=>true});
  assert.equal(open.room,true);
  // 修正量有上限：沒有退路時只平移，不後退。
  const shape=cloud(['partner','oak'],'wave');
  const {camera}=lensFor('street',16/9,'wave','half',shape);
  const z=camera.position.z;
  const fitted=fitStill(camera,shape.marks,{room:0});
  assert.equal(fitted.back,0);assert.equal(camera.position.z,z);
  assert.ok(Math.abs(fitted.after.left-fitted.after.right)<.02,'平移後左右餘裕相等');
  assert.ok(fitted.pan!==0);
  // 退不了的部分改用放寬視角補足。
  assert.ok(Math.min(fitted.after.left,fitted.after.right,fitted.after.top)>=SAFE-1e-3);
  assert.ok(fitted.fov>=35&&fitted.fov<45,'放寬的視角仍是半身照的範圍：'+fitted.fov.toFixed(1));
});

test('D4.3 地名印進相片前先限長，中英文四個地名都原樣保留',()=>{
  const names=['月桂城','Laurel City','星降湖','Starfall Lake','白尾崖','Whitetail Bluff','候鯨舞會','Starfin Ball'];
  for(const name of names)assert.equal(stamp(name),name);
  const long=stamp('The Whitetail Bluff Overlook above Starfall Lake');
  assert.equal([...long].length,28);assert.ok(long.endsWith('…'));
  assert.equal(stamp('月'.repeat(40)).length,28);
  assert.equal(stamp(undefined),'');
  // 共用浮水印文字：FLOOR 054 · 地名 · 日期，最長的英文地名也在 44 字以內。
  for(const name of names){
    const text=core.watermarkText({title:'FLOOR 054',floor:stamp(name),date:true},new Date(2026,11,30));
    assert.ok(text.length<=44&&text.endsWith('2026-12-30'),text);
  }
});

test('D4.4 翻頁與移除後的索引：中間一張留在原位，最後一張退到新的最後一張',()=>{
  assert.equal(after(2,4),2);   // 五張移掉第三張，現在看的是原本的第四張
  assert.equal(after(4,4),3);   // 移掉最後一張，退到新的最後一張
  assert.equal(after(0,0),0);   // 移掉唯一一張，相簿空了
  assert.equal(turn(0,-1,12),11);assert.equal(turn(11,1,12),0);assert.equal(turn(5,1,12),6);
  assert.equal(turn(3,-3,12),0);assert.equal(turn(3,8,12),11);assert.equal(turn(0,1,0),0);
});

// --- 相簿：測試用的 IndexedDB 替身，只做 album.js 用到的部分，交易失敗會還原 ---
function fakeIndexedDB(){
  const rows=new Map(),fail={add:false,remove:false,tx:false};
  let next=1,opens=0,made=false;
  return {rows,fail,get opens(){return opens},
    open(){
      opens++;
      const request={};
      setTimeout(()=>{
        request.result={
          createObjectStore(){made=true},close(){},
          transaction(){
            if(fail.tx||!made)throw Object.assign(Error('store missing'),{name:'NotFoundError'});
            const snapshot=new Map(rows),tx={error:null};
            let open=0,done=false;
            const settle=()=>{if(!open&&!done){done=true;setTimeout(()=>tx.oncomplete?.())}};
            const abort=error=>{
              if(done)return;
              done=true;rows.clear();for(const [k,v] of snapshot)rows.set(k,v);
              tx.error=error;setTimeout(()=>tx.onabort?.());
            };
            const ask=work=>{
              const req={};open++;
              setTimeout(()=>{
                if(done)return;
                try{req.result=work();req.onsuccess?.()}catch(error){return abort(error)}
                open--;settle();
              });
              return req;
            };
            tx.objectStore=()=>({
              count:()=>ask(()=>rows.size),
              add:row=>ask(()=>{
                if(fail.add)throw Object.assign(Error('quota'),{name:'QuotaExceededError'});
                const id=next++;rows.set(id,{...row,id});return id;
              }),
              delete:id=>ask(()=>{if(fail.remove)throw Error('refused');rows.delete(id)}),
              getAll:()=>ask(()=>[...rows.values()])
            });
            setTimeout(settle);
            return tx;
          }
        };
        if(!made)request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    }};
}
const print=n=>new Blob([Uint8Array.from({length:64+n},(_,i)=>(i*7+n*13)%251)],{type:'image/png'});
const hash=async blob=>createHash('sha256').update(Buffer.from(await blob.arrayBuffer())).digest('hex');
const hashes=async db=>Promise.all([...db.rows.values()].map(async row=>row.id+':'+await hash(row.blob)));
const soon=promise=>Promise.race([promise.then(v=>['ok',v],e=>['no',e]),new Promise(r=>setTimeout(()=>r(['pending']),400))]);
globalThis.document={documentElement:{lang:'zh-Hant'}};

test('D4.5 滿十二張後第十三張不蓋舊照；連按只收一張；拒絕與失敗後原檔雜湊不變',async()=>{
  const db=globalThis.indexedDB=fakeIndexedDB(),album=createAlbum(false);
  // 連按：同一張相片在寫入中再按兩次，只多一列。
  const first=print(1);
  const answers=await Promise.all([album.keep(first,'連按'),album.keep(first,'連按'),album.keep(first,'連按')]);
  assert.deepEqual(answers,['已收入旅店相簿','已收入旅店相簿','已收入旅店相簿']);
  assert.equal(db.rows.size,1);
  assert.equal(await album.keep(first,'收好之後再按'),'已收入旅店相簿');
  assert.equal(db.rows.size,1,'收好之後再按也不重複');
  // 儲存被拒絕（容量不足）：回報失敗、相簿不變，之後可以重試。
  const refused=print(2),before=await hashes(db);
  db.fail.add=true;
  await assert.rejects(album.keep(refused,'被拒絕'));
  assert.deepEqual(await hashes(db),before,'失敗後原檔雜湊不變');
  db.fail.add=false;
  assert.equal(await album.keep(refused,'重試'),'已收入旅店相簿');
  assert.equal(db.rows.size,2);
  // 交易開不起來：以前會一直停在「收藏中…」，現在要立刻回報失敗。
  db.fail.tx=true;
  const stuck=await soon(album.keep(print(3),'開不了交易'));
  assert.equal(stuck[0],'no','交易被拒時要回報，不能懸著');
  db.fail.tx=false;
  for(let n=4;db.rows.size<12;n++)assert.equal(await album.keep(print(n),'第 '+n+' 張'),'已收入旅店相簿');
  const full=await hashes(db);
  assert.equal(full.length,12);
  assert.equal(await album.keep(print(99),'第十三張'),'相簿已滿，請下載');
  assert.deepEqual(await hashes(db),full,'第十三張沒有蓋掉任何舊照');
  document.documentElement.lang='en';
  assert.equal(await album.keep(print(98),'thirteenth'),'Album full · download instead');
  document.documentElement.lang='zh-Hant';
  assert.deepEqual(await hashes(db),full);
  await assert.rejects(album.keep(new Blob([]),'空白'));
  await assert.rejects(album.keep(null,'沒有相片'));
  delete globalThis.indexedDB;
});

test('D4.6 練習模式的相片只留在記憶體，不碰瀏覽器的相簿',async()=>{
  const db=globalThis.indexedDB=fakeIndexedDB();
  const formal=createAlbum(false);
  assert.equal(await formal.keep(print(1),'正式'),'已收入旅店相簿');
  const opens=db.opens,kept=await hashes(db);
  const practice=createAlbum(true);
  for(let n=0;n<12;n++)assert.equal(await practice.keep(print(20+n),'練習 '+n),'僅本次練習保留');
  assert.equal(await practice.keep(print(40),'練習第十三張'),'相簿已滿，請下載');
  assert.equal(db.opens,opens,'練習模式沒有開啟 IndexedDB');
  assert.deepEqual(await hashes(db),kept,'正式相簿沒有混入練習照');
  practice.dispose();
  assert.equal(await practice.keep(print(41),'清掉之後'),'僅本次練習保留','關閉後練習照不留');
  delete globalThis.indexedDB;
});
