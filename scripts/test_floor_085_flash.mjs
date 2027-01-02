// 第 85 層魔物受擊白閃：加在材質原有的著色之後，夜晚的亮邊不會因為被打過一下就消失
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from '../docs/demos/floor-041/three.module.min.js';
import { lightBeast } from '../docs/shared/anime/people-light.js';

// 頁面的 importmap 把 'three' 指到第 41 層那一份，這裡照做
const at = (path) => new URL('../docs/demos/' + path, import.meta.url).href;
registerHooks({ resolve: (name, ctx, next) => (name === 'three' ? { url: at('floor-041/three.module.min.js'), shortCircuit: true } : name.startsWith('three/addons/') ? { url: at('floor-010/vendor/' + name.slice(13)), shortCircuit: true } : next(name, ctx)) });
const { Fight } = await import('../docs/demos/floor-085/fight.js');

const shader = () => ({ uniforms: {}, vertexShader: '', fragmentShader: 'void main(){\n#include <opaque_fragment>\n}' });
function hit(material) {
  const g = new T.Group(), foe = { g, kind: 'treefolk', trough: true, x: 0, y: 0 }; g.add(new T.Mesh(new T.BoxGeometry(), material));
  Fight.prototype.feedback.call(Object.create(Fight.prototype), foe, 0, 1, 1); return foe;
}
test('白閃之後，夜間輪廓光的著色與數值都還在；同種魔物共用的材質不受影響', () => {
  const shared = new T.MeshStandardMaterial(); lightBeast(shared);
  const own = hit(shared).g.children[0].material, sh = shader(); own.onBeforeCompile(sh, null);
  assert.ok(sh.uniforms.peopleEvening, '夜間輪廓光不見了'); assert.match(sh.fragmentShader, /ember/);
  assert.ok(sh.uniforms.hitFlash); assert.match(sh.fragmentShader, /mix\(outgoingLight,vec3\(1\.\),hitFlash\)/);
  assert.ok(sh.fragmentShader.indexOf('ember') < sh.fragmentShader.indexOf('hitFlash);'), '白閃蓋在輪廓光之後');
  assert.notEqual(own, shared); const clean = shader(); shared.onBeforeCompile(clean, null); assert.ok(!clean.uniforms.hitFlash);
});
test('著色不同的材質不會共用同一份程式', () => {
  const beast = new T.MeshStandardMaterial(), plain = new T.MeshStandardMaterial(); lightBeast(beast);
  const [a, b] = [beast, plain].map((m) => hit(m).g.children[0].material.customProgramCacheKey());
  assert.notEqual(a, b);
  const again = new T.MeshStandardMaterial(); lightBeast(again); assert.equal(hit(again).g.children[0].material.customProgramCacheKey(), a, '同種的仍共用');
});
