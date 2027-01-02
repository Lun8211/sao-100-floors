import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

// The page takes three from a CDN; the repository's own copy stands in for it here.
const local = pathToFileURL(new URL('../docs/demos/floor-041/three.module.min.js',import.meta.url).pathname.replace(/^\/(\w:)/,'$1')).href;
register(`data:text/javascript,${encodeURIComponent(`export const resolve = (s, c, next) => s === 'three' ? {url:${JSON.stringify(local)},shortCircuit:true} : next(s, c);`)}`);
const T = await import('three'), { createSway } = await import('../docs/demos/floor-024/xi-sway.js');

const kind = {Mane:{count:3,hold:.002,drag:.2,fall:.003,widest:60,up:90,turn:20}};
// A chest with one strand of three links of 20 cm, which hangs straight down from the height `y`.
function strand(y) {
  const root = new T.Group(), chest = new T.Bone(), bones = [1,2,3].map(i => Object.assign(new T.Bone(),{name:'Mane'+i}));
  chest.name = 'Chest';
  chest.position.y = y;
  root.add(chest);
  bones.reduce((over,bone,i) => { over.add(bone); bone.position.set(0,i ? -.2 : 0,0); return bone; },chest);
  const sway = createSway(root,[],false,kind);
  const way = i => new T.Vector3(0,-1,0).applyQuaternion(bones[i].getWorldQuaternion(new T.Quaternion()));
  const ends = () => { root.updateMatrixWorld(true); return bones.map((bone,i) => bone.getWorldPosition(new T.Vector3()).addScaledVector(way(i),.2)); };
  return {root,bones,sway,way,ends,hang:() => bones.forEach(bone => bone.quaternion.identity())};
}

test('a strand that hangs straight down is laid upon the ground', () => {
  const {sway,ends} = strand(.25);
  sway.tumble(0);
  for (const {x,y,z} of ends()) assert.ok([x,y,z].every(Number.isFinite) && y > .0899,`${y}`);
});
test('on a slope it lies upon the slope', () => {
  const {sway,ends} = strand(.25), slope = x => .2*x;
  sway.tumble(0,slope);
  for (const {x,y} of ends()) assert.ok(y-slope(x) > .06,`${y-slope(x)}`);
});
test('a laid strand goes round to the other side by steps', () => {
  const {root,bones,sway,way,hang} = strand(.12), lean = side => { hang(); bones[0].rotation.z = side*1.2; root.updateMatrixWorld(true); sway.tumble(0); return way(0); };
  let last = lean(1), most = 0;
  assert.ok(last.x > .5);
  for (let i = 0; i < 12; i++) { const now = lean(-1); most = Math.max(most,now.angleTo(last)); last = now; }
  assert.ok(last.x < -.5,'it gets there');
  assert.ok(most < T.MathUtils.degToRad(31),`${T.MathUtils.radToDeg(most)} degrees in a step`);
});
test('upright, or clear of the ground, the strand is left as it is', () => {
  const {sway,bones} = strand(.25), high = strand(2), same = b => assert.ok(b.every(({quaternion:q}) => q.w === 1));
  sway.tumble(null); same(bones);
  high.sway.tumble(0); same(high.bones);
});
