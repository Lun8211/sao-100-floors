// 第 85 層世界座標貼圖材質：磚的大小不同就要有各自的著色器程式，相同的仍共用
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from '../docs/demos/floor-041/three.module.min.js';

// 頁面的 importmap 把 'three' 指到第 41 層那一份，這裡照做
const at = (path) => new URL('../docs/demos/' + path, import.meta.url).href;
registerHooks({ resolve: (name, ctx, next) => (name === 'three' ? { url: at('floor-041/three.module.min.js'), shortCircuit: true } : name.startsWith('three/addons/') ? { url: at('floor-010/vendor/' + name.slice(13)), shortCircuit: true } : next(name, ctx)) });
const { worldMaterial } = await import('../docs/demos/floor-085/dress.js');

const tex = new T.Texture(), make = (scale, opts = { vertexColors: true }) => worldMaterial(tex, scale, '#ffffff', opts);
const drawn = (m) => { const s = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>' }; m.onBeforeCompile(s, null); return s; };

test('門前鋪面、圓廳外階與殘牆的磚各有自己的大小，不共用同一支程式', () => {
  const [paving, tiers, ruins] = [1.6, 2.2, 3.2].map((s) => make(s));
  assert.equal(new Set([paving, tiers, ruins].map((m) => m.customProgramCacheKey())).size, 3);
  for (const [m, size] of [[paving, '1.6'], [tiers, '2.2'], [ruins, '3.2']]) assert.ok(drawn(m).fragmentShader.includes(`vW2.xz / ${size}`), size);
});
test('大小與選項都相同的材質仍共用一支程式；加了低頻色差的另用一支', () => {
  assert.equal(make(2.2).customProgramCacheKey(), make(2.2).customProgramCacheKey());
  assert.notEqual(make(2.2).customProgramCacheKey(), make(2.2, { vertexColors: true, vary: true }).customProgramCacheKey());
});

test('岩壁共用貼圖：底色與發光算同一類，其他用途的圖不會被蓋掉；大小不合的縮圖用完就關掉', async () => {
  const { halved, shareCliff } = await import('../docs/demos/floor-085/cliff.js');
  const pic = () => new T.Texture({ width: 64, height: 64 }), mat = (name, more) => new T.MeshPhongMaterial({ name, ...more });
  const main = mat('cliff85_main', { map: pic(), normalMap: pic() }), glow = mat('cliff85_glow', { map: pic(), emissiveMap: pic(), normalMap: pic() }), card = mat('cliff85_card', { map: pic() }), other = mat('cliff85_moss', { map: pic() }), own = other.map.source;
  shareCliff(new Map([main, glow, card, other].map((m) => [m.name, m])));
  assert.equal(glow.map.source, main.map.source); assert.equal(glow.emissiveMap.source, main.map.source); // 分開會多佔一張
  assert.equal(glow.normalMap.source, main.normalMap.source); assert.notEqual(main.normalMap.source, main.map.source); assert.notEqual(card.map.source, main.map.source); assert.equal(other.map.source, own);
  const before = globalThis.createImageBitmap; let closed = 0; const give = (width) => { globalThis.createImageBitmap = async () => ({ width, close: () => closed++ }); };
  try {
    give(64); assert.equal(await halved(other), other); assert.equal(closed, 1);
    give(32); const small = await halved(other); assert.notEqual(small, other); assert.deepEqual([small.map.image.width, closed], [32, 1]);
    globalThis.createImageBitmap = async () => { throw new Error('no'); }; assert.equal(await halved(other), other);
  } finally { globalThis.createImageBitmap = before; }
});
