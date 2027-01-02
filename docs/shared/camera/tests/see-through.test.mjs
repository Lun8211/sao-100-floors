import test from 'node:test';
import assert from 'node:assert/strict';
import { keptAt, easeStrength, createSeeThrough, figureKept, markThin, DEFAULTS } from '../see-through.js';

const cam = { x: 0, y: 1, z: 0 }, hero = { x: 0, y: 1, z: -6 };

test('point on the sight line is removed, far to the side stays', () => {
  assert.equal(keptAt(cam, hero, { x: 0, y: 1, z: -3 }), 0);
  assert.equal(keptAt(cam, hero, { x: 3, y: 1, z: -3 }), 1);
});

test('things behind the hero or behind the camera stay', () => {
  assert.equal(keptAt(cam, hero, { x: 0, y: 1, z: -8 }), 1);
  assert.equal(keptAt(cam, hero, { x: 0.2, y: 1, z: 4 }), 1);
});

test('anything right in front of the camera is gone', () => {
  assert.equal(keptAt(cam, hero, { x: 0.8, y: 1, z: 0.2 }), 0);
});

test('tube widens toward the hero', () => {
  const near = keptAt(cam, hero, { x: 0.45, y: 1, z: -2 }), far = keptAt(cam, hero, { x: 0.45, y: 1, z: -5 });
  assert.ok(far < near);
});

test('strength scales the effect', () => {
  assert.equal(keptAt(cam, hero, { x: 0, y: 1, z: -3 }, DEFAULTS, 0), 1);
  assert.equal(keptAt(cam, hero, { x: 0, y: 1, z: -3 }, DEFAULTS, 0.5), 0.5);
});

test('strength eases in and out with dt', () => {
  let s = 0;
  s = easeStrength(s, true, 0.075); assert.ok(Math.abs(s - 0.5) < 1e-9);
  s = easeStrength(s, true, 1); assert.equal(s, 1);
  s = easeStrength(s, false, DEFAULTS.fadeOut / 2); assert.ok(Math.abs(s - 0.5) < 1e-9);
  s = easeStrength(s, false, 5); assert.equal(s, 0);
});

test('patch injects shader chunks, keeps previous hook, and update reuses the uniform', () => {
  const st = createSeeThrough();
  let called = 0;
  const mat = { onBeforeCompile: () => { called++; }, customProgramCacheKey: () => 'base' };
  st.patch(mat, true);
  const shader = { uniforms: {}, vertexShader: 'a\n#include <fog_vertex>\n', fragmentShader: 'b\n#include <clipping_planes_fragment>\n' };
  mat.onBeforeCompile(shader, null);
  assert.equal(called, 1);
  assert.match(shader.vertexShader, /attribute float thin/);
  assert.match(shader.fragmentShader, /discard/);
  assert.match(mat.customProgramCacheKey(), /true base$/);
  const v = st.uniforms.sightHero.value;
  st.update({ x: 2, y: 0, z: 3 }, 0.016);
  assert.equal(st.uniforms.sightHero.value, v);
  assert.deepEqual(v, { x: 2, y: 1, z: 3 });
  assert.equal(shader.uniforms.sightHero, st.uniforms.sightHero);
});

test('markThin fills the attribute', () => {
  let got;
  class BA { constructor(a, n) { this.array = a; this.itemSize = n; } }
  markThin({ attributes: { position: { count: 3 } }, setAttribute: (k, a) => { got = [k, a]; } }, true, BA);
  assert.equal(got[0], 'thin');
  assert.deepEqual([...got[1].array], [1, 1, 1]);
});

test('dither threshold never drops fully kept pixels and always drops fully gone ones', () => {
  const st = createSeeThrough();
  const mat = { needsUpdate: false };
  st.patch(mat);
  const shader = { uniforms: {}, vertexShader: '#include <fog_vertex>', fragmentShader: '#include <clipping_planes_fragment>' };
  mat.onBeforeCompile(shader);
  const m = shader.fragmentShader.match(/if \(kept < (.+)\) discard;/);
  assert.ok(m, 'discard line present');
  const expr = m[1].replace(/fract\(52\.9829\*fract\(dot\(gl_FragCoord\.xy,vec2\(\.06711,\.00584\)\)\)\)/, 'h');
  const threshold = new Function('h', `return ${expr};`);
  for (const h of [0, 0.5, 0.9999]) {
    assert.ok(!(1 < threshold(h)), `kept=1 must survive at hash ${h}`);
    assert.ok(0 < threshold(h), `kept=0 must drop at hash ${h}`);
  }
});

test('with `above`, the floor under the hero stays and the wall over it goes', () => {
  const o = { ...DEFAULTS, above: .4 }, at = y => ({ x: 0, y, z: -3 });
  assert.equal(keptAt(cam, hero, at(.3), o), 1);
  assert.equal(keptAt(cam, hero, at(1), o), 0);
  const shader = s => { const m = { onBeforeCompile: null }; createSeeThrough(s).patch(m); const out = { uniforms: {}, vertexShader: '', fragmentShader: '#include <clipping_planes_fragment>' }; m.onBeforeCompile(out); return out.fragmentShader; };
  assert.match(shader({ above: .4 }), /vSight\.y > sightHero\.y\+\(-0\.6\)/);
  assert.doesNotMatch(shader({}), /vSight\.y >/);
});

test('materials with different hooks keep different programs under three.js\'s default key', () => {
  class Material { customProgramCacheKey() { return String(this.onBeforeCompile); } }
  const st = createSeeThrough(), a = new Material(), b = new Material();
  a.onBeforeCompile = () => 'a'; b.onBeforeCompile = () => 'b';
  st.patch(a); st.patch(b);
  assert.notEqual(a.customProgramCacheKey(), b.customProgramCacheKey());
});

test("geometry marked 'step': only what rises over his feet goes, a marked rail beside it goes whole", () => {
  const at = y => ({ x: 0, y, z: -3 }), feet = hero.y - DEFAULTS.heroLift;
  assert.equal(keptAt(cam, hero, at(feet + .3), DEFAULTS, 1, true), 1);
  assert.equal(keptAt(cam, hero, at(feet + 1), DEFAULTS, 1, true), 0);
  assert.equal(keptAt(cam, hero, at(feet + .5), DEFAULTS, 1, false), 0);
  class A { constructor(array) { this.array = array; } }
  const mark = value => { const g = { attributes: { position: { count: 2 } }, setAttribute(name, a) { this[name] = a; } }; markThin(g, value, A); return [...g.thin.array]; };
  assert.deepEqual([mark('step'), mark(true), mark(false)], [[2, 2], [1, 1], [0, 0]]);
});

test('a second target adds its own way through, and only when asked for', () => {
  const build = (o) => { const st = createSeeThrough(o), m = { onBeforeCompile: null }; st.patch(m); const s = { uniforms: {}, vertexShader: '#include <fog_vertex>', fragmentShader: '#include <clipping_planes_fragment>' }; m.onBeforeCompile(s); return { st, s, key: m.customProgramCacheKey() }; };
  const one = build(), two = build({ second: true });
  assert.ok(!one.s.fragmentShader.includes('sightFoe') && !one.s.uniforms.sightFoe);
  assert.ok(two.s.fragmentShader.includes('uniform vec3 sightFoe') && two.s.uniforms.sightFoe === two.st.uniforms.sightFoe);
  assert.notEqual(one.key, two.key);
  two.st.update({ x: 0, y: 0, z: 0 }, 1, true, { x: 1, y: 2, z: 3 });
  assert.deepEqual([two.st.uniforms.sightFoe.value, two.st.uniforms.sightFoeStrength.value], [{ x: 1, y: 2, z: 3 }, 1]);
  two.st.update({ x: 0, y: 0, z: 0 }, 1, true, null);
  assert.equal(two.st.uniforms.sightFoeStrength.value, 0);
});

test('a passer-by is gone beside the camera at any height of his body, whole from two metres on', () => {
  const eye = { x: 0, y: 1.4, z: 0 };
  assert.equal(figureKept(eye, { x: 0.5, y: 0, z: 0.4 }), 0);
  assert.equal(figureKept(eye, { x: 2, y: 0, z: 0 }), 1);
  const half = figureKept(eye, { x: 1.4, y: 0, z: 0 });
  assert.ok(half > 0.3 && half < 0.7);
  // Far above his head he does not stand in the way.
  assert.equal(figureKept({ x: 0, y: 5, z: 0 }, { x: 0.2, y: 0, z: 0 }), 1);
  assert.equal(figureKept(eye, { x: 0, y: 0, z: 0 }, undefined, 0), 1);
});

test('the patch of a figure keeps the hook and the key of the material', () => {
  let ran = 0;
  const mat = { onBeforeCompile() { ran++; }, customProgramCacheKey: () => 'mine' };
  createSeeThrough().patchFigure(mat);
  const shader = { uniforms: {}, vertexShader: 'a\n#include <fog_vertex>\nb', fragmentShader: 'a\n#include <clipping_planes_fragment>\nb' };
  mat.onBeforeCompile(shader, null);
  assert.equal(ran, 1);
  assert.match(mat.customProgramCacheKey(), /mine/);
  assert.match(shader.vertexShader, /vFigure = /);
  assert.match(shader.fragmentShader, /vFigure < .*discard/);
});
