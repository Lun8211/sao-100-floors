import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { farFile } from '../docs/demos/floor-024/far-view.js';
import { crowdEntry, crowdModels } from '../docs/demos/floor-024/town-life-data.js';
import { figure, mismatch } from './floor_024_body_view.mjs';

const at = new URL('../docs/demos/floor-024/',import.meta.url);
const people = readdirSync(at).filter(f => /^(folk_\w+|npc_\w+|crowd_[fm]\d)\.glb$/.test(f) && !/_(low|far)\.glb$/.test(f)).map(f => f.slice(0,-4));

function glb(name) {
  const bytes = readFileSync(new URL(name+'.glb',at)), size = bytes.readUInt32LE(12), g = JSON.parse(bytes.subarray(20,20+size));
  const joints = (g.skins ?? []).flatMap(s => s.joints.map(i => g.nodes[i].name));
  return {
    bytes:bytes.length, materials:g.materials.length, images:g.images.length,
    largest:Math.max(...g.images.map(i => g.bufferViews[i.bufferView].byteLength)),
    // Every place a mesh hangs in the scene counts, not every mesh in the file.
    triangles:g.nodes.filter(n => n.mesh !== undefined).reduce((sum,n) => sum+g.meshes[n.mesh].primitives.reduce((s,p) => s+g.accessors[p.indices].count/3,0),0),
    bones:joints.sort(),
    clips:Object.fromEntries((g.animations ?? []).map(a => [a.name,Math.max(...a.samplers.map(s => g.accessors[s.input].max[0]))])),
    faces:[...new Set(g.meshes.flatMap(m => m.extras?.targetNames ?? []))].sort(),
  };
}

test('all twenty-five people are measured', () => assert.equal(people.length,25,people.join(' ')));

for (const name of people) test(`${name} stays light near, on the phone and far off`, () => {
  const near = glb(name), others = [[glb(name+'_far'),999]];
  if (!name.startsWith('crowd_')) others.push([glb(name+'_low'),3000]); // the crowd's own body already suits the phone
  assert.ok(near.triangles <= (name.startsWith('crowd_') ? 3000 : 8000),`${near.triangles} near`);
  for (const [body,most] of others) {
    assert.ok(body.triangles <= most,`${body.triangles} of ${most}`);
    assert.deepEqual([body.bones,body.clips],[near.bones,near.clips]);
  }
  assert.deepEqual([others[0][0].materials,others[0][0].images],[1,1]);
  if (others[1]) assert.deepEqual(others[1][0].faces,near.faces);
  for (const body of [near,...others.map(o => o[0])]) {
    assert.ok(body.largest <= 5e5,`${body.largest} bytes in a picture`);
    assert.ok(body.bytes <= 3e6,`${body.bytes} bytes`);
  }
});

test('the light bodies keep the clips and expressions the game plays', () => {
  for (const name of people.filter(n => n !== 'npc_gate_guard')) assert.ok(glb(name).clips.Idle > 0,name);
  for (const name of people.filter(n => n.startsWith('folk_'))) assert.deepEqual(glb(name+'_low').faces,name === 'folk_mender' ? ['Blink','Stow'] : ['Blink'],name); // the mender puts his seat away to walk
  for (const name of ['npc_cheng','npc_hoen','npc_daiheng','npc_qianxu']) assert.deepEqual(glb(name+'_low').faces,['Blink','Talk'],name);
});

// An apron and the skirt under it no longer bend in the same places on a light body, so the skirt may come through in a stride.
for (const name of people.filter(n => glb(n).clips.Walk)) test(`${name} shows the same clothes on the light bodies through the whole walk`, () => {
  const body = tier => figure(fileURLToPath(new URL(name+tier+'.glb',at))), full = body('');
  for (const [tier,most] of name.startsWith('crowd_') ? [['_far',1]] : [['_low',.4],['_far',1]]) {
    const worst = Math.max(...mismatch(full,body(tier)));
    assert.ok(worst < most,`${name}${tier}: ${worst.toFixed(2)}% of the body shows another piece`);
  }
});

test('beyond talking distance people wear the far file on both levels, heroes the phone\'s', () => {
  assert.equal(farFile('./folk_baker.glb'),'./folk_baker_far.glb');
  assert.equal(farFile('./folk_baker_low.glb'),'./folk_baker_far.glb');
  assert.equal(farFile('./npc_hoen_low.glb'),'./npc_hoen_far.glb');
  assert.equal(farFile('./hero_x.glb'),'./hero_x_low.glb');
  assert.equal(farFile('./hero_x_low.glb'),null);
  for (const name of people) assert.ok(existsSync(new URL(farFile(`./${name}.glb`),at)),name);
});

test('every body of the crowd has a far twin that is there', () => {
  const names = [...new Set(Object.values(crowdModels).flat())];
  assert.ok(names.length > 3);
  for (const e of names.map(crowdEntry)) for (const file of [e.url,e.low]) assert.ok(existsSync(new URL(file,at)),file);
});
