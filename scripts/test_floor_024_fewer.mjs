// Coarser forms made in the browser for things from some metres away (fewer.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../docs/demos/floor-041/three.module.min.js';
import { partsWhere, smallCoarse, wholeBars } from '../docs/demos/floor-024/fewer.js';

const triangles = g => g.index.count/3;
const boxOf = g => { g.computeBoundingBox(); const {min,max} = g.boundingBox; return [...min.toArray(),...max.toArray()].map(v => Math.round(v*1e3)); };

function joined(...list) {
  const at = [], index = [];
  for (const g of list) { index.push(...Array.from(g.index.array,i => i+at.length/3)); at.push(...g.attributes.position.array); }
  const out = new T.BufferGeometry();
  out.setAttribute('position',new T.Float32BufferAttribute(at,3));
  out.setIndex(index);
  return out;
}
const wall = () => new T.BoxGeometry(6,3,.2), plate = () => new T.CylinderGeometry(.16,.16,.03,32).translate(1,2,1);

test('only small many-sided things get coarser, the wall stays as it is', () => {
  const both = joined(wall(),plate()), out = smallCoarse(T,both);
  assert.ok(triangles(out) < triangles(both)-60, `${triangles(out)}`);
  assert.equal(triangles(partsWhere(T,out,b => b.max.x > 2)),12);
  assert.deepEqual(boxOf(partsWhere(T,out,b => b.max.x > 2)),boxOf(wall()));
  assert.equal(smallCoarse(T,wall()),null);
});

test('a rail in many pieces becomes one, with the same shape; a bent one stays', () => {
  const rail = new T.BoxGeometry(18.5,.06,.06,20,1,1), out = wholeBars(T,rail);
  assert.equal(triangles(out),12);
  assert.deepEqual(boxOf(out),boxOf(rail));
  const bent = new T.BoxGeometry(4,.06,.06,8,1,1), p = bent.attributes.position;
  for (let i=0;i<p.count;i++) p.setY(i,p.getY(i)+.2*Math.cos(p.getX(i)));
  assert.equal(wholeBars(T,bent),null);
});

test('parts are kept by their box', () => {
  assert.equal(triangles(partsWhere(T,joined(wall(),plate()),b => b.min.z > .5)),triangles(plate()));
});
