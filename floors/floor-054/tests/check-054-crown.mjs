// MIT · ai_assisted: true · human_reviewed: true
// node check-054-crown.mjs [GAME_ROOT] [--dense]
// Exercise the actual ballroom skin. The canvas only stands in for the atlas
// painter, since the test reads posed vertex positions, not colours.
import {register} from 'node:module';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';

const args=process.argv.slice(2), dense=args.includes('--dense');
const game=args.find(s=>s!=='--dense');
const base=game?pathToFileURL(resolve(game)+'/'):new URL('../../../',import.meta.url);
const demo=new URL('docs/demos/floor-054/',base);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx)}
`));
const ink=new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>0:ink,apply:()=>ink,set:()=>true});
globalThis.Path2D=class{};
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ink})};
const T=await import('three');
const {createDance}=await import(new URL('ball-dance.js',demo));

// Contiguous chunks keep the fine checks local to the small part of the hair
// near the glove. Refit bounds from skinned positions on every sampled frame.
function surface(mesh,indices){
  assert.ok(indices.length>0&&indices.length%3===0);
  const points=new Map(),chunks=[],box=new T.Box3();
  function vertex(id){
    if(!points.has(id))points.set(id,new T.Vector3());
    return points.get(id);
  }
  for(let i=0;i<indices.length;i+=3){
    if(i%96===0)chunks.push({triangles:[],box:new T.Box3()});
    const v=[vertex(indices[i]),vertex(indices[i+1]),vertex(indices[i+2])];
    chunks.at(-1).triangles.push({v,box:new T.Box3()});
  }
  return {points,chunks,box,pose(){
    box.makeEmpty();
    for(const [i,q] of points)mesh.getVertexPosition(i,q).applyMatrix4(mesh.matrixWorld);
    for(const c of chunks){
      c.box.makeEmpty();
      for(const t of c.triangles)c.box.union(t.box.setFromPoints(t.v));
      box.union(c.box);
    }
    assert.ok([...box.min,...box.max].every(Number.isFinite));
  }};
}

const ray=new T.Ray(),hit=new T.Vector3(),dir=new T.Vector3();
function cuts(p,q,[a,b,c]){
  const length=dir.subVectors(q,p).length();
  if(!length)return false;
  ray.set(p,dir.multiplyScalar(1/length));
  return ray.intersectTriangle(a,b,c,false,hit)!==null&&p.distanceTo(hit)<length;
}
function crosses(a,b){
  for(let i=0;i<3;i++){
    const j=(i+1)%3;
    if(cuts(a[i],a[j],b)||cuts(b[i],b[j],a))return true;
  }
  return false;
}
function crossings(hand,head){
  if(!hand.box.intersectsBox(head.box))return 0;
  let count=0;
  for(const a of hand.chunks)for(const b of head.chunks)if(a.box.intersectsBox(b.box)){
    for(const t of a.triangles)if(t.box.intersectsBox(b.box))for(const u of b.triangles){
      if(t.box.intersectsBox(u.box)&&crosses(t.v,u.v))count++;
    }
  }
  return count;
}
// A pair of close vertices gives an upper bound on the surface gap.
function gap(hand,crown){
  let best=Infinity;
  for(const p of hand.points.values()){
    if(crown.box.distanceToPoint(p)**2>=best)continue;
    for(const c of crown.chunks)if(c.box.distanceToPoint(p)**2<best){
      for(const t of c.triangles)for(const q of t.v)best=Math.min(best,p.distanceToSquared(q));
    }
  }
  return Math.sqrt(best);
}
const bone=(mesh,i)=>mesh.skeleton.bones[mesh.geometry.attributes.skinIndex.getX(i)].name;
const laurel=mesh=>surface(mesh,[...mesh.geometry.index.array].filter(i=>bone(mesh,i)==='Laurel'));

test('小雨換冠時雙手不穿髮，移交時兩手仍貼近花冠',()=>{
  const scene=new T.Scene(),dance=createDance(scene);
  try{
    const skin=scene.getObjectByName('Rain_Skin');
    const gown=skin.parent.children.find(m=>m.isSkinnedMesh&&m!==skin);
    const guest=scene.getObjectByName('ball-guest').children.find(m=>m.isSkinnedMesh);
    assert.ok(skin.visible&&skin.skeleton===gown.skeleton);
    const index=skin.geometry.index.array,count=skin.parent.userData.stitches;
    assert.equal(index.length,3*(count.hands+count.head));
    // Hands are stitched first. Include the entire head, even fixed hair
    // which is bound directly to Head instead of animated by Ponytail.
    const gloves=[...index.slice(0,3*count.hands)];
    const hands=['Left','Right'].map(side=>surface(skin,gloves.filter(i=>bone(skin,i).startsWith(side))));
    const head=surface(skin,index.slice(3*count.hands)),from=laurel(gown),to=laurel(guest);
    const phases=dense?Array.from({length:40},(_,i)=>i*1.719):[0,1.719,3.438,20.628];
    const failures=[];
    let checked=0,held=0,maxGap=0;
    for(const [k,delay] of phases.entries()){
      const sample=age=>{
        dance.update(delay+age,'rain',age,undefined,k%2===1);
        scene.updateMatrixWorld(true);
        skin.skeleton.update();guest.skeleton.update();
        head.pose();
        const rim=age<1.48?from:to,holding=age>=.79&&age<=1.48;
        if(holding){rim.pose();held++}
        const row=hands.map(hand=>{
          hand.pose();
          if(holding)maxGap=Math.max(maxGap,gap(hand,rim));
          return crossings(hand,head);
        });
        if(row[0]+row[1])failures.push({delay,frame:age*18,left:row[0],right:row[1]});
        checked++;
      };
      const fps=dense?144:72;
      for(let i=0;i<=Math.ceil(1.94*fps);i++)sample(i/fps);
      for(const age of [.79,1.48-1e-6,1.48])sample(age);
    }
    console.log({checked,held,maxVertexGapMM:maxGap*1000,failed:failures.length});
    assert.deepEqual(failures.slice(0,8),[]);
    // 6 mm is less than half the radius of a single flower centre.
    assert.ok(held>0&&maxGap<=.006,'lost contact with the crown');
  }finally{dance.dispose()}
});

// Include the whole turn. In particular, a coarsened tip used to clip the
// raised right sleeve around frame 107, well after releasing the crown.
test('小雨轉身時手套避開頭部，後髮避開舞袖',()=>{
  const scene=new T.Scene(),dance=createDance(scene);
  try{
    const skin=scene.getObjectByName('Rain_Skin');
    const gown=skin.parent.children.find(m=>m.isSkinnedMesh&&m!==skin);
    const split=skin.parent.userData.stitches.hands*3;
    const {skinIndex,skinWeight}=skin.geometry.attributes;
    const usesTail=id=>{
      for(let k=0;k<4;k++){
        if(skinWeight.getComponent(id,k)>0&&skin.skeleton.bones[skinIndex.getComponent(id,k)].name==='Ponytail')return true;
      }
      return false;
    };
    const indices=skin.geometry.index.array;
    const hair=[];
    for(let i=split;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      if(usesTail(a)||usesTail(b)||usesTail(c))hair.push(a,b,c);
    }
    const gloves=surface(skin,indices.slice(0,split)),head=surface(skin,indices.slice(split));
    const tail=surface(skin,hair),dress=surface(gown,gown.geometry.index.array);
    // Idle time affects the elbow and the head independently of the dance beat.
    for(const [delay,start,end] of [[0,0,220],[3.438,0,6],[30.942,28,32],[5.157,104,108]])for(let frame=start;frame<=end;frame++){
      const time=frame/18;
      for(let i=0;i<4;i++)dance.update(delay+time,'rain',time);
      scene.updateMatrixWorld(true);
      skin.skeleton.update();
      gloves.pose();head.pose();tail.pose();dress.pose();
      assert.equal(crossings(gloves,head),0,'hand / head at '+frame+' after '+delay);
      assert.equal(crossings(tail,dress),0,'hair / dress at '+frame+' after '+delay);
    }
  }finally{dance.dispose()}
});
