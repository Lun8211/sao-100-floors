import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { folk, needed, shaded, shown } from '../docs/demos/floor-024/folk-places.js';
import { createCity } from '../docs/demos/floor-024/city-map.js';
import { createLand } from '../docs/demos/floor-024/land.js';
import { mapData } from '../docs/demos/floor-024/map-state.js';

const at = path => new URL('../docs/demos/floor-024/'+path,import.meta.url);
const read = name => JSON.parse(readFileSync(at(`world/${name}.json`)));
const town = read('city'), charted = mapData(read('data'),read('shapes'));
const sides = names => names.flatMap(n => [n+'.L',n+'.R']);
const bones = ['Root','Hips','Spine','Chest','Neck','Head',...sides(['UpperArm','LowerArm','Hand','UpperLeg','LowerLeg','Foot'])].sort();

function glb(file) {
  const bytes = readFileSync(at(file)), size = bytes.readUInt32LE(12);
  return {bytes:bytes.length,data:bytes.subarray(28+size),...JSON.parse(bytes.subarray(20,20+size))};
}

for (const {file} of folk) test(`${file} keeps to its limits and can be driven like the other figures`, () => {
  const g = glb(file), [skin] = g.skins;
  assert.ok(g.bytes <= 9e5,`${g.bytes} bytes`);
  assert.deepEqual([g.materials.length,g.images.length,g.skins.length],[1,1,1]);
  assert.deepEqual(skin.joints.map(i => g.nodes[i].name).sort(),bones);
  const triangles = Object.fromEntries(g.meshes.map(m => [m.name,m.primitives.reduce((n,p) => n+g.accessors[p.indices].count/3,0)]));
  assert.ok(triangles.Body <= 8000,`${triangles.Body}`);
  assert.ok((triangles.Basket ?? triangles.Seat ?? 0) <= 1400);
  assert.ok(g.meshes.length <= 2);
  for (const m of g.meshes) for (const {attributes} of m.primitives) assert.ok(!attributes.JOINTS_1,'at most four weights');
  const length = a => Math.max(...a.samplers.map(s => g.accessors[s.input].max[0]));
  // Idle and a walk cycle (a child steps quicker), and the short Talk and Wave where the hands are free.
  const clips = Object.fromEntries(g.animations.map(a => [a.name,Math.round(length(a)*100)/100]));
  assert.equal(clips.Idle,4);
  assert.ok(clips.Walk >= .5 && clips.Walk <= 1.4,`Walk ${clips.Walk}`);
  assert.deepEqual(Object.keys(clips).filter(n => !['Idle','Walk','Talk','Wave'].includes(n)),[]);
  assert.ok(g.meshes.every(m => m.extras.targetNames[0] === 'Blink'));
});

test('the townspeople stand on free ground, block the walker and leave a way round', () => {
  const ground = yard => {
    const city = createCity({...town,yard}), land = createLand(charted,city);
    return (x,y) => city.stand(x,y) ?? land.stand(x,y);
  };
  const objects = charted.yards[0].objects, free = ground(objects), full = ground([...objects,...folk]);
  for (const {center:[x,y],radius,file} of folk) {
    assert.equal(free(x,y),.8,file);
    assert.equal(full(x,y),null,file);
    for (let i=0;i<8;i++) {
      const a = i*Math.PI/4, r = radius+.6;
      assert.equal(full(x+r*Math.cos(a),y+r*Math.sin(a)),.8,`${file} at ${i*45}`);
    }
  }
});

test('the townspeople are out by day and in the evening, near the player only', () => {
  assert.deepEqual([5.9,6,12,21.9,22,2].map(h => shown(5,h)),[false,true,true,true,false,false]);
  assert.equal(shown(60,12),false);
  assert.deepEqual([50,70].map(needed),[true,false]);
  assert.deepEqual([10,20].map(shaded),[true,false]);
});
