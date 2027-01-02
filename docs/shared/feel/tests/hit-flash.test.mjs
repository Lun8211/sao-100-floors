import test from 'node:test';
import assert from 'node:assert/strict';
import { createHitFlash } from '../hit-flash.js';

class Material {
  constructor(lit = true) { if (lit) this.emissive = {}; }
  onBeforeCompile() {}
  customProgramCacheKey() { return this.onBeforeCompile.toString(); }
  clone() { return new Material('emissive' in this); }
  dispose() { this.gone = true; }
}
const model = (...materials) => ({traverse(run) { this.meshes ??= materials.map(material => ({isMesh:true,material})); run({}); this.meshes.forEach(run); }});
const compiled = m => { const shader = {uniforms:{},fragmentShader:'#include <opaque_fragment>'}; m.onBeforeCompile(shader); return shader; };
const outline = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>','edge;\n#include <opaque_fragment>'); };

test('the outline light stays, and the white lies over it', () => {
  const m = new Material(), body = model(m);
  m.onBeforeCompile = outline;
  const flash = createHitFlash(body), {fragmentShader,uniforms} = compiled(m);
  assert.match(fragmentShader,/edge;[\s\S]*hitFlash\);\n#include <opaque_fragment>/);
  flash.set(.6);
  assert.equal(uniforms.hitFlash.value,.6);
  flash.set(7);
  assert.equal(flash.value,1);
});

test('own: only the struck one flashes, shared parts stay shared within it', () => {
  const m = new Material();
  m.onBeforeCompile = outline;
  const a = model(m,m), b = model(m), flash = createHitFlash(a,{own:true});
  assert.equal(a.meshes[0].material,a.meshes[1].material);
  assert.notEqual(a.meshes[0].material,m);
  b.traverse(() => {});
  assert.equal(b.meshes[0].material,m);
  assert.equal(compiled(m).uniforms.hitFlash,undefined);
  assert.match(compiled(a.meshes[0].material).fragmentShader,/edge/);
  assert.equal(flash.materials.length,1);
  flash.dispose();
  assert.ok(a.meshes[0].material.gone && !m.gone);
});

test('materials without light and lists of materials', () => {
  const lit = new Material(), flat = new Material(false), body = model([lit,flat]);
  assert.deepEqual(createHitFlash(body).materials,[lit]);
  assert.deepEqual(body.meshes[0].material,[lit,flat]);
});

test('bodies with and without an outline light do not share a program', () => {
  const [a,b] = [new Material(),new Material()];
  a.onBeforeCompile = outline;
  createHitFlash(model(a)); createHitFlash(model(b));
  assert.notEqual(a.customProgramCacheKey(),b.customProgramCacheKey());
});
