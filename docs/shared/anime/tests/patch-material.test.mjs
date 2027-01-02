import test from 'node:test';
import assert from 'node:assert/strict';
import { patchMaterial, cloneMaterial } from '../patch-material.js';

// The two rules of three.js that matter here: the default key is the text of the hook, and clone() copies neither.
class Material {
  onBeforeCompile() {}
  customProgramCacheKey() { return this.onBeforeCompile.toString(); }
  clone() { return new Material(); }
}
const run = (m, fragmentShader = 'x') => { const shader = {fragmentShader,uniforms:{}}; m.onBeforeCompile(shader,null); return shader.fragmentShader; };
const add = word => shader => { shader.fragmentShader += word; };

test('the change comes after what was there', () => {
  const m = new Material();
  m.onBeforeCompile = add(' old');
  assert.equal(run(patchMaterial(m,'new',add(' new'))),'x old new');
  assert.equal(m.needsUpdate,true);
  assert.equal(run(patchMaterial(patchMaterial(new Material(),'a',add(' a')),'b',add(' b'))),'x a b');
});

test('materials with different older hooks do not share a program, equal ones do', () => {
  const [plain,one,two] = [new Material(),new Material(),new Material()];
  one.onBeforeCompile = shader => { shader.fragmentShader += ' lit'; };
  two.onBeforeCompile = one.onBeforeCompile;
  for (const m of [plain,one,two]) patchMaterial(m,'snow',add(' snow'));
  assert.notEqual(plain.customProgramCacheKey(),one.customProgramCacheKey());
  assert.equal(one.customProgramCacheKey(),two.customProgramCacheKey());
});

test('the tag tells values apart that the text of the hook does not show', () => {
  const tiles = scale => patchMaterial(new Material(),`tiles ${scale}`,add(` /${scale}`));
  assert.notEqual(tiles(1.6).customProgramCacheKey(),tiles(2.2).customProgramCacheKey());
});

test('a key of its own is asked each time', () => {
  const m = new Material(); let bell = 1;
  m.customProgramCacheKey = () => 'bell '+bell;
  patchMaterial(m,'t',() => {});
  assert.equal(m.customProgramCacheKey(),'bell 1|t');
  bell = 2;
  assert.equal(m.customProgramCacheKey(),'bell 2|t');
});

test('a clone keeps the hooks of its own', () => {
  const m = new Material();
  m.onBeforeCompile = add(' lit');
  const copy = cloneMaterial(m);
  assert.equal(run(copy),'x lit');
  assert.equal(copy.customProgramCacheKey(),m.customProgramCacheKey());
  assert.equal(Object.hasOwn(cloneMaterial(new Material()),'onBeforeCompile'),false);
});
