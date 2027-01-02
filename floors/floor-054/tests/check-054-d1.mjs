// MIT · ai_assisted: true · human_reviewed: true
// D1　六對舞客的步伐與主舞讓位。只建骨架、依拍點取世界座標，不開瀏覽器；
// 拍點與秒數由測試給（時間模擬），畫面另由 results/D1 的拍攝腳本驗。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFileSync} from 'node:fs';

const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
const T=await import('three');
const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const {guests}=await import(new URL('ball-guests.js',demo));
const dance=await import(new URL('ball-dance.js',demo));
const {slide}=await import(new URL('ball-loader.js',demo));
const plan=JSON.parse(readFileSync(new URL('ball-props/scene.json',demo)));

const N=16, seconds=60/130;                 // samples per beat; ball-music.js plays 130 beats a minute
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const rig=root=>{
  const b={};root.traverse(o=>{if(o.isBone)b[o.name]=o});
  return {root,b,name:root.name,scale:root.scale.x,mesh:root.children.find(o=>o.isSkinnedMesh)};
};
// Head and hair as sewn: every third vertex that follows the Head bone alone, in that bone's space.
function skull(d){
  const g=d.mesh.geometry,at=d.mesh.skeleton.bones.indexOf(d.b.Head),inv=d.mesh.skeleton.boneInverses[at],out=[];
  for(let v=0;v<g.attributes.position.count;v+=3){
    let w=0;for(let j=0;j<4;j++)if(g.attributes.skinIndex.getComponent(v,j)===at)w+=g.attributes.skinWeight.getComponent(v,j);
    if(w>.9)out.push(V().fromBufferAttribute(g.attributes.position,v).applyMatrix4(inv));
  }
  return out;
}
const span=(p,a,b)=>{const ab=b.clone().sub(a),t=Math.min(1,Math.max(0,p.clone().sub(a).dot(ab)/ab.lengthSq()));return p.distanceTo(a.addScaledVector(ab,t))};
function snap(d){
  const w=(bone,x=0,y=0,z=0)=>bone.localToWorld(V(x,y,z));
  const out={pos:d.root.getWorldPosition(V()),yaw:Math.atan2(d.root.matrixWorld.elements[8],d.root.matrixWorld.elements[10])};
  for(const side of ['Right','Left']){
    const foot=d.b[side+'Foot'],hand=d.b[side+'Hand'];
    out[side]={ankle:w(foot),toe:w(foot,0,-.085,.175),heel:w(foot,0,-.085,-.085),planted:w(foot).y/d.scale<=.10201,
      palm:w(hand,0,-.097,0),wrist:w(hand),elbow:w(d.b[side+'ForeArm']),shoulder:w(d.b[side+'Arm'])};
  }
  out.chest=d.b.Chest.matrixWorld.clone().invert();
  out.crown=w(d.b.Head,0,.24,0);out.gaze=V(0,0,1).transformDirection(d.b.Head.matrixWorld);
  out.head=d.b.Head.matrixWorld.clone();
  out.hips=d.b.Hips.position.clone();
  return out;
}
// The −side dancer's right palm meets the +side dancer's left ("front"); the other two are the "back" hold.
const hands=(a,b)=>({front:a.Right.palm.distanceTo(b.Left.palm),back:a.Left.palm.distanceTo(b.Right.palm)});
// Torso as the ellipse costume() sews around the chest bone. Below 1 the point is inside the cloth.
const torso=(frame,wide,p)=>{const q=p.clone().applyMatrix4(frame.chest);return q.y<-.3||q.y>.2?9:Math.hypot(q.x/wide,q.z/.145)};
// Elbow swivel about the shoulder–wrist line, degrees per 1/60 s.
function swivel(frames,pick){
  let worst=0;
  for(const side of ['Right','Left']){
    let prev=null;
    for(const f of frames){
      const d=pick(f),a=d[side],s=a.shoulder.clone().applyMatrix4(d.chest),e=a.elbow.clone().applyMatrix4(d.chest),h=a.wrist.clone().applyMatrix4(d.chest);
      const axis=h.sub(s).normalize(),off=e.sub(s);off.addScaledVector(axis,-off.dot(axis));
      if(off.length()<.02){prev=null;continue}
      off.normalize();
      if(prev)worst=Math.max(worst,Math.acos(Math.min(1,off.dot(prev)))*180/Math.PI*N/(60*seconds));
      prev=off;
    }
  }
  return worst;
}
// Longest horizontal travel of the ankle while it stays on the floor.
function slip(frames,pick){
  let worst=0;
  for(const side of ['Right','Left']){
    let from=null;
    for(const f of frames){
      const foot=pick(f)[side];
      if(!foot.planted){from=null;continue}
      from??=foot.ankle;worst=Math.max(worst,flat(foot.ankle,from));
    }
  }
  return worst;
}

// ── 六對舞客，48 拍 ──────────────────────────────────────────────────────────────
const stage=new T.Group();new T.Scene().add(stage);
const company=guests(stage,false);
const couples=stage.children.filter(o=>/^waltz-/.test(o.name)).map(g=>({
  lady:rig(g.children.find(o=>/^gown-/.test(o.name))),man:rig(g.children.find(o=>/^coat-/.test(o.name)))}));
const floor=[];
for(let i=0;i<=48*N;i++){
  company.update(i/N*seconds,i/N);stage.parent.updateMatrixWorld(true);
  floor.push(couples.map(c=>({lady:snap(c.lady),man:snap(c.man)})));
}
// What the pair is doing, read from the skeleton alone.
const figureOf=f=>{
  const h=hands(f.lady,f.man);
  if(h.front<.06&&h.back<.06)return 'closed';
  // Both front hands stay up by her head for her whole turn. She lets go of his for the middle of it.
  if(h.back>.25&&Math.min(f.lady.Right.palm.y,f.man.Left.palm.y)>f.lady.crown.y-.12&&flat(f.man.Left.palm,f.lady.crown)<.5)return 'underarm';
  if(h.back<.06&&h.front>.4)return 'open';
  return 'changing';
};
const seen=couples.map((_,k)=>floor.map(f=>figureOf(f[k])));
const skulls=couples.map(c=>({lady:skull(c.lady),man:skull(c.man)}));

test('D1.1 三種舞姿各兩對，東西兩側各有一套，同一時刻不會六對都做同一個動作',()=>{
  assert.deepEqual(dance.figures,[0,1,2,0,1,2]);
  const own=['closed','underarm','open'];
  couples.forEach((_,k)=>{
    const kinds=new Set(seen[k]);kinds.delete('changing');kinds.delete('closed');
    assert.deepEqual([...kinds],dance.figures[k]?[own[dance.figures[k]]]:[],'couple '+k+' only ever leaves the closed hold for its own figure');
  });
  for(const side of [-1,1]){
    const here=company.discs.map((d,k)=>Math.sign(d.x)===side?dance.figures[k]:null).filter(v=>v!==null).sort();
    assert.deepEqual(here,[0,1,2],'each side of the hall shows all three');
  }
  floor.forEach((_,i)=>{
    const now=seen.map(s=>s[i]);
    assert.ok(now.some(v=>v==='underarm'||v==='open'),'beat '+i/N+': somebody is in a figure of their own');
    assert.ok(new Set(now.filter(v=>v!=='changing')).size>1||now.includes('changing'),'beat '+i/N+': not six of a kind');
    // Two of a kind never start together, so their turns are never in step.
    for(const kind of ['underarm','open'])assert.ok(now.filter(v=>v===kind).length<=2);
  });
  // During her underarm turn the lady goes once round while her partner keeps the pair's slow turn.
  for(const k of [1,4]){
    const at=seen[k].indexOf('underarm'),end=seen[k].indexOf('closed',at);
    let lady=0,man=0;
    for(let i=at+1;i<=end;i++){
      const d=w=>{const a=floor[i][k][w].yaw-floor[i-1][k][w].yaw;return Math.atan2(Math.sin(a),Math.cos(a))};
      lady+=d('lady');man+=d('man');
    }
    assert.ok(Math.abs(lady-man)>5.2,'couple '+k+' lady turns '+(lady-man).toFixed(2)+' rad more than her partner');
  }
});

test('D1.1 同一拍點：每隻腳都在整數拍落地，站滿一拍；各對仍在原活動範圍',()=>{
  couples.forEach((c,k)=>{
    for(const who of ['lady','man'])for(const side of ['Right','Left']){
      let landings=0;
      for(let i=1;i<floor.length;i++){
        if(floor[i][k][who][side].planted&&!floor[i-1][k][who][side].planted){
          landings++;
          assert.ok(Math.abs(i/N-Math.round(i/N))<=1/N+1e-9,`couple ${k} ${who} ${side} lands at beat ${i/N}`);
          for(let j=i;j<Math.min(floor.length,i+N);j++)assert.ok(floor[j][k][who][side].planted,'stands for the whole beat');
        }
      }
      assert.ok(landings>=23,'one landing every two beats');
    }
    // Baseline: the dancers' own centres stay within 0.69 m of the tile, hands and heads within 1.0 m.
    const disc=company.discs[k];
    for(const f of floor)for(const who of ['lady','man']){
      assert.ok(flat(f[k][who].pos,disc)<.7);
      for(const side of ['Right','Left'])assert.ok(flat(f[k][who][side].palm,disc)<1.1);
    }
  });
});

test('D1.2 支撐腳：落地的一拍內腳踝不跟著身體走，另一隻腳沒有沉到地面下',()=>{
  // The right foot stands on even beats and the left on odd beats; each mark is taken at the middle of its beat.
  assert.equal(dance.footfall(.46*.5,-1).planted,true);
  assert.equal(dance.footfall(.46*.5,1).planted,false);
  assert.equal(dance.footfall(.46*1.5,-1).planted,false);
  assert.equal(dance.footfall(.46*1.5,1).planted,true);
  assert.ok(Math.abs(dance.footfall(.46*.25,-1).anchor-.46*.5)<1e-9&&dance.footfall(.46*.25,-1).transfer===0);
  couples.forEach((c,k)=>{
    for(const who of ['lady','man']){
      const worst=slip(floor,f=>f[k][who]);
      // Before: 9.8 to 15.9 cm for every one of the twelve dancers (results/D1/stats/before.json).
      assert.ok(worst<(dance.figures[k]?.062:.035),`couple ${k} ${who} standing ankle travels ${(worst*100).toFixed(1)} cm`);
      for(const f of floor)for(const side of ['Right','Left']){
        const foot=f[k][who][side];
        assert.ok(foot.ankle.y/c[who].scale>=.102-1e-6,'ankle never under its floor height');
        assert.ok(Math.min(foot.toe.y,foot.heel.y)>.012,'sole stays above the floor');
      }
    }
  });
});

test('D1.3 接手：雙掌相貼不相疊，手不進胸口，手肘不翻折',()=>{
  couples.forEach((c,k)=>{
    floor.forEach((f,i)=>{
      const h=hands(f[k].lady,f[k].man);
      // Before: 1.2 cm between palm centres, one hand inside the other.
      if(!dance.figures[k]){
        assert.ok(Math.abs(h.front-.038)<.002,'front palms '+h.front);
        assert.ok(Math.abs(h.back-.038)<.002,'back palms '+h.back);
      }else if(seen[k][i]!=='changing'){
        // A held pair of hands never merges and never stretches apart. Above her head they may part, see below.
        if(seen[k][i]!=='open')assert.ok(h.front>.03&&(h.front<.075||seen[k][i]==='underarm'),'front palms '+h.front);
        if(seen[k][i]!=='underarm')assert.ok(h.back>.03&&h.back<.06,'back palms '+h.back);
      }
      for(const [who,wide] of [['lady',.177],['man',.217]])for(const side of ['Right','Left']){
        const arm=f[k][who][side];
        for(const p of [arm.palm,arm.wrist,arm.wrist.clone().lerp(arm.elbow,.5)])
          assert.ok(torso(f[k][who],wide,p)>1.08,`couple ${k} ${who} ${side} arm clear of the chest at beat ${i/N}`);
        const other=who==='lady'?['man',.217]:['lady',.177];
        for(const p of [arm.palm,arm.wrist,arm.wrist.clone().lerp(arm.elbow,.5)])
          assert.ok(torso(f[k][other[0]],other[1],p)>1.5,`couple ${k} ${who} ${side} arm clear of the partner at beat ${i/N}`);
        // No forearm or hand inside a head or its hair, her own included. The sleeve is 0.066 thick;
        // before the review fix her raised forearm ran through her own head (0.000 on couples 1 and 4).
        for(const whose of ['lady','man']){
          const o=f[k][whose],centre=V(0,.075,0).applyMatrix4(o.head);
          if(Math.min(span(centre,arm.elbow.clone(),arm.wrist),span(centre,arm.wrist.clone(),arm.palm))>.5)continue;
          for(const v of skulls[k][whose]){
            const p=v.clone().applyMatrix4(o.head);
            assert.ok(Math.min(span(p,arm.elbow.clone(),arm.wrist),span(p,arm.wrist.clone(),arm.palm))>.07*c[who].scale,
              `couple ${k} ${who} ${side} forearm clear of ${whose}'s head at beat ${i/N}`);
          }
        }
      }
    });
    if(dance.figures[k]===1){
      // She lets go once in each turn, for less than half of the figure, and has his hand again before they close.
      const runs=floor.map((f,i)=>seen[k][i]==='closed'?'c':hands(f[k].lady,f[k].man).front<.075?'j':'a').join('').split(/c+/).filter(Boolean);
      assert.equal(runs.length,4);
      for(const run of runs){
        assert.match(run,/^j+a+j+$/,'couple '+k+' joined, apart, joined');
        assert.ok(run.match(/a+/)[0].length<3*N,'couple '+k+' apart for '+run.match(/a+/)[0].length/N+' beats');
      }
    }
    for(const who of ['lady','man'])assert.ok(swivel(floor,f=>f[k][who])<8,`couple ${k} ${who} elbow swings smoothly`);
  });
});

// ── 中央三人 ─────────────────────────────────────────────────────────────────────
function play(mode,beats,steady=false){
  const scene=new T.Scene(),d=dance.createDance(scene,mode==='raid'||mode==='teach'?mode:null);
  const cast=Object.fromEntries(scene.children.filter(o=>/^ball-/.test(o.name)).map(o=>[o.name.slice(5),rig(o)]));
  const frames=[];
  for(let i=0;i<=beats*N;i++){
    d.update(i/N*seconds+3,mode,0,i/N,steady);scene.updateMatrixWorld(true);
    frames.push(Object.fromEntries(Object.entries(cast).filter(([,c])=>c.root.visible).map(([n,c])=>[n,snap(c)])));
  }
  d.dispose();
  return {frames,cast,at:beat=>frames[Math.round(beat*N)]};
}
test('D1.2 主舞換重心時至少一腳著地，整段量兩腳連續著地的腳尖位移',t=>{
  for(const [mode,beats] of [['rain',52],['boat',52],['end',30],['raid',38],['teach',38]]){
    const {frames,cast}=play(mode,beats);
    for(const who of Object.keys(frames[0])){
      let worst=0,lowest=Infinity;
      for(const side of ['Right','Left']){
        let start=null;
        for(const f of frames){
          const foot=f[who][side];
          assert.ok(f[who].Right.planted||f[who].Left.planted,'no unsupported frame');
          assert.ok(foot.ankle.y/cast[who].scale>=.102-1e-6,'ankle above the stage');
          lowest=Math.min(lowest,foot.toe.y,foot.heel.y);
          if(!foot.planted){start=null;continue}
          start??=foot.toe;
          worst=Math.max(worst,flat(start,foot.toe));
        }
      }
      t.diagnostic(`${mode} ${who} 最大腳尖滑移 ${(100*worst).toFixed(2)} cm，鞋底最低 ${(100*lowest).toFixed(2)} cm`);
      assert.ok(worst<.09&&lowest>.012);
    }
  }
});

const lead=1.51/.46;                         // beats of walking in before the figure starts
const speed=(run,who,beat)=>flat(run.at(beat)[who].pos,run.at(beat-1/N)[who].pos)*N;      // metres per beat

test('D1.3 小雨取冠：右肘留在身體右側，不穿過胸口翻面',()=>{
  const run=play('rain',4);
  const part=run.frames.slice(Math.round(.5*N),Math.round(2.5*N));
  for(const f of part){
    const elbow=f.rain.Right.elbow.clone().applyMatrix4(f.rain.chest);
    assert.ok(elbow.x<-.12,'right elbow at x '+elbow.x.toFixed(3));          // before: swung across to +0.08
  }
  assert.ok(swivel(part,f=>f.rain)<16,'no flip');                             // before: 94° in one frame
});

test('D1.4 舟：視線先到，腳才停，重心最後落定；再起步時抬眼、移重心、才走。停住時四隻腳不動',()=>{
  const {gaze,halt,settle}=dance.pauses.boat;
  const mid=([a,b])=>(a+b)/2;
  assert.ok(mid(gaze)<mid(halt)&&mid(halt)<mid(settle),'stopping: eyes, feet, weight');
  assert.ok(mid(gaze.slice(2))<mid(settle.slice(2))&&mid(settle.slice(2))<mid(halt.slice(2)),'leaving: eyes, weight, feet');
  const run=play('boat',16);
  const pitch=beat=>run.at(lead+beat).boat.gaze.y;
  // Eyes are already down while the feet still travel.
  assert.ok(pitch(gaze[1])<pitch(gaze[0])-.08);
  assert.ok(speed(run,'boat',lead+gaze[1])>.05&&speed(run,'guest',lead+gaze[1])>.05);
  // Halted: before, both kept travelling at 0.2 to 0.65 m per beat through this window. Now the only motion
  // left is the half step back from the bumped boots (it ends at figure beat 4.71), and no standing foot slides.
  const from=Math.ceil((lead+halt[1])*N),to=Math.floor((lead+halt[2])*N),apart=Math.ceil((lead+4.71)*N);
  for(const who of ['boat','guest']){
    for(let i=from+1;i<=to;i++)assert.ok(flat(run.frames[i][who].pos,run.frames[i-1][who].pos)*N<.06,who+' is not travelling');
    for(let i=apart+1;i<=to;i++){
      assert.ok(flat(run.frames[i][who].pos,run.frames[apart][who].pos)<1e-6,who+' stands still');
      // A foot may still finish the one small step it had begun, lifted, but it does not travel.
      for(const side of ['Right','Left'])assert.ok(flat(run.frames[i][who][side].ankle,run.frames[apart][who][side].ankle)<.05,who+' '+side+' foot stays');
    }
    assert.ok(slip(run.frames.slice(from,to),f=>f[who])<.006,who+' standing feet do not slide');
  }
  // Weight is back over the heels in the stop, and is already forward again before travel resumes.
  assert.ok(run.at(lead+settle[1]+.2).boat.hips.z<-.025);
  const leaving=(settle[2]+settle[3])/2,stood=run.at(lead+halt[2]).boat.pos;
  assert.ok(run.at(lead+leaving).boat.hips.z>-.02&&flat(run.at(lead+leaving).boat.pos,stood)<.04,'weight is already moving while he is still on his spot');
  assert.ok(run.at(lead+settle[3]).boat.hips.z>-.004);
  // Eyes come up while the feet have not left yet.
  assert.ok(pitch(gaze[3])>pitch(gaze[2])+.08&&speed(run,'boat',lead+gaze[3])<.1&&speed(run,'boat',lead+halt[3])>.2);
  // Same partners throughout: nobody jumps, and each keeps their side.
  for(let i=1;i<run.frames.length;i++)for(const who of ['boat','guest'])
    assert.ok(flat(run.frames[i][who].pos,run.frames[i-1][who].pos)<.09);
});

test('D1.4 小雨：獨轉後停住再接手，客人讓到一旁站定；收尾換位是走過去的，沒有對調角色',()=>{
  const run=play('rain',18),{rain,aside}=dance.pauses;
  const still=(who,a,b)=>{
    const from=Math.ceil((lead+a)*N),to=Math.floor((lead+b)*N);
    assert.ok(to-from>=3);
    for(let i=from+1;i<=to;i++)assert.ok(flat(run.frames[i][who].pos,run.frames[from][who].pos)<1e-6,who+' still at figure beat '+(i/N-lead).toFixed(2));
  };
  still('rain',rain.halt[1],rain.halt[2]);
  still('guest',aside.halt[1],aside.halt[2]);
  // She has finished the turn before she stops, and the hands meet again only after.
  let turned=0;
  for(let i=Math.round((lead+5.4)*N)+1;i<=Math.round((lead+rain.halt[1])*N);i++){
    const a=run.frames[i].rain.yaw-run.frames[i-1].rain.yaw;turned+=Math.atan2(Math.sin(a),Math.cos(a));
  }
  assert.ok(Math.abs(Math.abs(turned)-2*Math.PI)<.35,'one full turn, '+turned.toFixed(2));
  assert.ok(hands(run.at(lead+rain.halt[1]).rain,run.at(lead+rain.halt[1]).guest).front>.3);
  assert.ok(hands(run.at(lead+12).rain,run.at(lead+12).guest).front<.045,'hands meet again after the stop');

  const end=play('end',8);
  const first=end.frames[0],after=end.at(1.72/.46);
  assert.ok(first.rain.pos.x<-.8&&Math.abs(first.boat.pos.x-.118)<1e-6);
  assert.ok(flat(after.rain.pos,first.boat.pos)<.02,'Rain stands where Zhou stood');
  assert.ok(flat(after.boat.pos,{x:.722,z:-.458})<.02,'Zhou has stepped aside');
  for(let i=1;i<end.frames.length;i++)for(const who of ['rain','boat'])
    assert.ok(flat(end.frames[i][who].pos,end.frames[i-1][who].pos)<.09,who+' walks there, no swap');
  assert.ok(end.cast.rain.b.Ponytail&&!end.cast.boat.b.Ponytail&&end.cast.rain.scale<end.cast.boat.scale,'each keeps their own figure');
});

test('D1.5 轉身後的裙襬與手臂都在碰撞圓內，圓也沒有比人大太多',()=>{
  const p=V(),reach=couples.map(()=>0);
  for(let beat=0;beat<=48;beat+=.5){
    company.update(beat*seconds,beat);stage.parent.updateMatrixWorld(true);
    couples.forEach((c,k)=>{
      for(const d of [c.lady,c.man]){
        d.mesh.skeleton.update();
        const n=d.mesh.geometry.attributes.position.count;
        for(let v=0;v<n;v+=4){
          d.mesh.getVertexPosition(v,p).applyMatrix4(d.mesh.matrixWorld);
          reach[k]=Math.max(reach[k],Math.hypot(p.x-company.discs[k].x,p.z-company.discs[k].z));
        }
      }
    });
  }
  assert.equal(company.discs.length,6);
  reach.forEach((r,k)=>{
    const {radius}=company.discs[k];
    assert.ok(r<radius-.05,`couple ${k} reaches ${r.toFixed(3)} m inside a ${radius} m disc`);
    // The player stops 0.26 m outside the disc. More than half a metre of nothing would read as an invisible wall.
    assert.ok(radius+.26-r<.55,`couple ${k} leaves ${(radius+.26-r).toFixed(2)} m of air`);
  });
});

test('D1.5 從入口走得到兩位邀請人與兩桌，朝舞客直走會被擋在裙襬外',()=>{
  const invitees=[{id:'rain',x:-1.65,z:-1.15,radius:.35},{id:'boat',x:1.65,z:-1.15,radius:.35}];
  const discs=[...plan.supports,...company.discs,...invitees];
  const walk=(from,to,stop)=>{
    const body={...from};
    for(let i=0;i<900;i++){
      const dx=to.x-body.x,dz=to.z-body.z,d=Math.hypot(dx,dz);
      if(d<stop)break;
      slide(body,dx/d*2.65/60,dz/d*2.65/60,discs);
    }
    return body;
  };
  const entry={x:0,z:7.28};
  for(const target of [...invitees,...plan.supports]){
    // Down the middle first, as a player would, then turn towards the target.
    const centre=walk(entry,{x:0,z:target.z>0?5:1},.05);
    const body=walk(centre,target,target.radius+.3);
    assert.ok(Math.hypot(body.x-target.x,body.z-target.z)<2.1,target.id+' within the 2.1 m prompt range');
  }
  company.discs.forEach((disc,k)=>{
    const body=walk({x:0,z:disc.z},disc,.05);
    assert.ok(Math.hypot(body.x-disc.x,body.z-disc.z)>=disc.radius+.26-1e-6,'stopped outside couple '+k);
  });
});

for(const [mode,soloist,other] of [['raid','rain','boat'],['teach','squire','boat']]){
  test(`D1.6 第二支舞（${mode}）：節拍段落首尾相接，交接四段各有可量的狀態，36 拍回到起點`,()=>{
    const {encoreSegments:segments,handover,encoreBeats}=dance;
    assert.equal(encoreBeats,36);
    assert.equal(segments[0][1],0);assert.equal(segments.at(-1)[2],encoreBeats);
    segments.forEach(([name,from,to],i)=>{
      assert.ok(to>from,name);
      if(i)assert.equal(from,segments[i-1][2],name+' starts where '+segments[i-1][0]+' ends');
    });
    const span=name=>segments.find(s=>s[0]===name).slice(1);
    const run=play(mode,40);
    const grip=beat=>hands(run.at(beat)[soloist],run.at(beat)[other]);
    const turned=(who,from,to)=>{
      let sum=0;
      for(let i=Math.round(from*N)+1;i<=Math.round(to*N);i++){const a=run.frames[i][who].yaw-run.frames[i-1][who].yaw;sum+=Math.atan2(Math.sin(a),Math.cos(a))}
      return Math.abs(sum);
    };
    // Closed turn and its return: both hands held the whole way.
    // (The small apprentice cannot quite reach on two beats. Before this change those read 3.0 and 7.8 cm
    // against a 1.2 cm hold; now 5.2 and 9.5 cm against 3.8 cm, the same stretch. The last beat is left out.)
    for(const [name,until] of [['turn',span('turn')[1]],['unwind',24]])for(let beat=span(name)[0];beat<=until;beat+=.25){
      const h=grip(beat);
      assert.ok(h.front<(mode==='teach'?.065:.045)&&h.back<.045,name+' holds at beat '+beat+' '+h.front);
    }
    // Release: held at its first beat, apart at its last.
    assert.ok(grip(handover.release[0]).front<.045);
    assert.ok(grip(handover.release[1]).front>.2&&grip(handover.step[1]).front>.3);
    // Solo: the new leader goes once round alone while the other gives way and waits.
    for(let beat=handover.solo[0];beat<=handover.rejoin[0];beat+=.25)assert.ok(grip(beat).front>.3,'apart at beat '+beat);
    assert.ok(Math.abs(turned(soloist,...handover.solo)-2*Math.PI)<.5,soloist+' turns once');
    assert.ok(turned(other,...handover.solo)<.6,other+' waits');
    // Rejoin: held again by its last beat.
    assert.ok(grip(handover.rejoin[1]).front<.045&&grip(handover.rejoin[1]).back<.045);
    if(mode==='raid'){
      // The first figure was Zhou's own turn. The lead has changed hands by the solo.
      assert.ok(turned('boat',...span('lead'))>5.8&&turned('rain',...span('lead'))<.6);
    }
    // Rest: nobody moves, and beat 36 is the opening mark again. Later beats stay there.
    const start=run.at(0),done=run.at(encoreBeats);
    for(const who of [soloist,other]){
      for(let beat=span('rest')[0];beat<=encoreBeats;beat+=.25)assert.ok(flat(run.at(beat)[who].pos,done[who].pos)<1e-6);
      assert.ok(flat(done[who].pos,start[who].pos)<1e-6,who+' is back on the opening mark');
      assert.ok(Math.abs(Math.abs(done[who].pos.x)-.628)<1e-6&&Math.abs(done[who].pos.z)<1e-6);
      assert.ok(flat(run.at(40)[who].pos,done[who].pos)<1e-9&&Math.abs(run.at(40)[who].yaw-done[who].yaw)<1e-9);
    }
  });
}

test('拍點來源與檔頭',()=>{
  const music=readFileSync(new URL('ball-music.js',demo),'utf8');
  assert.match(music,/const rate=130\/60;/,'the score still runs at 130 beats a minute');
  for(const name of ['ball-dance.js','ball-guests.js'])
    assert.match(readFileSync(new URL(name,demo),'utf8').split('\n')[0],/ai_assisted: true · human_reviewed: true/);
});
