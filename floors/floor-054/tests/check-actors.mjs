// MIT · ai_assisted: true · human_reviewed: false
import {register} from 'node:module';
import assert from 'node:assert/strict';
const three = new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
const T=await import('three');
const {createActor}=await import('../../../docs/demos/floor-054/actors.js');
for (const kind of ['hero','partner','zhou','oak','hemo','baicen','shuo']) {
 const a=createActor(kind);
 const get=(name)=>a.root.getObjectByName(name);
 const eyes=get('Eyes'),lip=get('Lip1'),head=get('Head'),arm=get('RightArm'),shield=get('Shield');
 const neutral=lip.position.y;
 const body=a.root.children.find(x=>x.isSkinnedMesh);
 console.log(kind,body.geometry.index.count/3,'tris');
 a.update(.01,.01,{hit:1});
 a.update(.17,.16,{hit:.7});
 assert.ok(eyes.scale.y<.5 && lip.position.y<neutral);
 a.update(.51,.34,{hit:0});
 assert.ok(eyes.scale.y>.99);
 a.update(.52,.01,{talk:true,sheathed:true});
 a.update(.88,.36,{talk:true,sheathed:true});
 assert.ok(lip.position.y>neutral);
 if(a.blade){
  assert.ok(arm.rotation.x<-1);
  for(const id of ['wave','heart','cheer','salute']){
   a.update(.99,.11,{sheathed:true});
   a.pose({id},{since:.43,time:1.35,slot:'center'});
   a.face({smile:1,blink:1});
   assert.ok(get('Wink').scale.y<.1);
   assert.ok(!a.blade.visible);
   if(shield) assert.ok(shield.scale.y<.005);
   a.root.updateMatrixWorld();
   a.root.traverse(c=>assert.ok(c.matrixWorld.elements.every(Number.isFinite)));
   a.update(1,.06,{attack:.45});
   assert.ok(a.blade.visible);
   if(shield) assert.equal(shield.scale.x,1);
   assert.equal(get('Wink').scale.y,1);
  }
 }
 if(kind==='hero'){
  const colors=body.geometry.attributes.color, crown=get('FloralWreath');
  const meshes=a.root.children.length;
  assert.ok(crown.scale.y<.01);
  a.equip({crown:'dawn'});
  const dawn=colors.array.slice();
  a.equip({crown:'dusk'});
  assert.notDeepEqual(colors.array,dawn);
  a.equip({cuffs:true});
  assert.equal(crown.scale.y,1);
  a.equip({crown:'dawn'});
  assert.ok(colors.array.every((x,i)=>Math.abs(x-dawn[i])<.00001));
  a.equip({crown:''});assert.ok(crown.scale.y<.01);
  assert.equal(a.root.children.length,meshes);
 }
 a.dispose();
}
console.log('OK expressions, 4 posed animations, blade and shield restored, toggling colors and cuffs');
