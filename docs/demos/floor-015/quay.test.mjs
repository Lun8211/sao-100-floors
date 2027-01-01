// ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addCollider, addWalkTriangle, deckAt, pushOut } from './disc/field.js';
import { marketDeck, oldQuaySolid, trimQuay } from './disc/market-stairs.js';
import { fittings } from './disc/harbor-fittings.js';
import { KIT_INDEX as L } from './disc/kit-layers.js';
import { dyes } from './disc/regional-craft.js';
import { groundContact, resolution, span } from './disc/ground-contact.js';

const data = name => JSON.parse(readFileSync(new URL('./disc/data/'+name+'.json', import.meta.url)));
const { scenes, sites } = data('meta');

test('contact shadows stay anchored across tile shifts and ignore elevated spans', () => {
  const p = new Uint8Array(resolution**2);
  const wall = { x:-5, z:0, x2:5, z2:0, y0:-.2, y1:5, r:.15 };
  const bridge = { ...wall, z:6, z2:6, y0:3 };
  const index = (x,z) => (resolution/2+z*resolution/span)*resolution+resolution/2+x*resolution/span;
  groundContact(p,0,0,[wall,bridge],()=>0);
  const a = p[index(0,0)];
  assert.ok(a>p[index(0,1)] && p[index(0,1)]>0);
  assert.equal(p[index(0,6)],0);
  groundContact(p,16,0,[wall,wall],()=>0);
  assert.equal(p[index(-16,0)],a);
  assert.equal(p[index(0,0)],0);
});

test('lower market stair is connected in both directions across its width', () => {
  const d = marketDeck(data('scene_market'));
  for (const w of d.w) addWalkTriangle(...w);
  for (const c of d.c) {
    if (c.k === 'seg') addCollider({ x:c.a[0], z:c.a[1], x2:c.b[0], z2:c.b[1], r:c.t, y0:c.y[0], y1:c.y[1] });
  }
  const out = [];
  for (const x of [-6.35,-5.2,-4.05]) for (const up of [true,false]) {
    let y = up ? 19.3 : 22.5;
    for (let i=0; i<=80; i++) {
      const z = up ? 16-i/10 : 8+i/10;
      assert.equal(pushOut(x,z,y,.34,out),false);
      const next = deckAt(x,z,y);
      assert.ok(Math.abs(next-y)<.1, [x,z,y,next].join(','));
      y = next;
    }
    assert.ok(Math.abs(y-(up ? 22.5 : 19.3))<.001);
  }
  for (const [x,z] of [[-3.4,16],[-4,19.3],[-7.1,11],[-3.3,11]]) {
    assert.ok(pushOut(x,z,19.3,.34,out));
  }
  // The regenerated shore removed three obsolete colliders. Check their
  // exact original shapes as well as the one still present in solid.json.
  const legacy = [
    [442.6,-706.3,442.5,-706.4,.12,19.77,19.84],
    [443.6,-706.4,444,-706.4,.1,19.84,20.05],
    [445.02,-706.79,.1,20.15,20.26],
    [444.93,-706.4,445.02,-706.79,.1,19.9,20.12]
  ];
  const obsolete = e => oldQuaySolid(scenes.market,e);
  assert.equal(legacy.filter(obsolete).length,4);
  assert.deepEqual(data('solid').at.filter(obsolete), [legacy[0]]);
  assert.ok(!d.i.some(([name,m]) => name==='barrel_side' && m[12]===-6.2 && m[14]===13.6));
});

test('quay filtering preserves adjacent cross rails, stone steps and unrelated index ranges', () => {
  const m = { i0:3, v0:1, ni:12, sc:65.535, off:[-10,0,0] };
  const P = [0,0,0,0], K = [0,0,0,0];
  for (const [layer,x,z] of [[L.rope,-5,14],[L.rope,-5,19.5],[L.dressed_stone,-5,12],[L.rubble_wall,-3,12]]) {
    for (const dx of [0,0,z===19.5 ? -1 : .01]) {
      P.push((10+x+dx)*1000,20000,z*1000,0);
      K.push(layer,0,0,0);
    }
  }
  const I = [1,2,3,0,1,2,3,4,5,6,7,8,9,10,11,5,6,7];
  trimQuay(m,[P,null,null,null,K,I]);
  assert.equal(m.ni,6);
  assert.deepEqual(I.slice(0,9),[1,2,3,3,4,5,6,7,8]);
  assert.deepEqual(I.slice(-3),[5,6,7]);
});

test('structural landing stays in all three market meshes including lite and distant views', () => {
  for (const lod of [0,1,2]) {
    const far = lod === 2;
    const m = {label:'market', cls:far?'far-kit-4096':'kit-4096', lod, sc:65.535,
      off:far?[-44.075,16.4,-.39526]:[-41,-5.4,-.29273], ext:far?[44582,11870,34470]:[42679,33670,34293]};
    const part = fittings(m,true);
    assert.ok(part.vertices.every(v=>v.normal.every(Number.isFinite)));
    assert.ok(part.vertices.some(v=>v.layer===L.rope));
    assert.ok(part.vertices.some(v=>v.normal[1]>126 && Math.abs(v.p[1]/1000+m.off[1]-19.3)<.001));
  }
});

test('every named settlement and scene has a valid packed pigment', () => {
  for (const key of [...Object.keys(sites),...Object.keys(scenes)]) {
    const n = dyes[key];
    assert.ok(Number.isInteger(n) && n>=65536 && n<=0xffffff && Math.fround(n)===n,key);
  }
});
