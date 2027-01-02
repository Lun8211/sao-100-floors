// 屋頂遮雨：墓室、礦坑與鹽窟裡不下雨、石板不變濕，洞外照常。
// ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listShelters, nearestShelter, roofed, keepRainOut, CAVE_ROOF } from './disc/shelter.js';
const json = (f) => JSON.parse(readFileSync(new URL(`./disc/data/${f}`, import.meta.url), 'utf8'));
const list = listShelters(json('place.json'), json('props.json')), under = (x, y, z) => list.some((h) => roofed(h, { x, y, z }));

test('墓室、礦坑、鹽窟都算屋頂下，門外與岩頂上方是露天', () => {
  assert.equal(list.length, 3);
  assert.ok(under(2950.9, 89.8, 1345.3), '古塚丘墓室'); assert.ok(!under(2949.5, 89.6, 1327), '古塚丘石門外');
  assert.ok(under(1705.5, 113.5, -2007), '鹽岩礦口坑道');
  assert.ok(under(600, 22.2, -2300), '鹽窟地面'); assert.ok(under(600, 50, -2300), '鹽窟上層棧台');
  assert.ok(!under(600, 80, -2300), '鹽窟岩頂上面照樣淋雨'); assert.ok(!under(600, 22.2, -2225), '鹽窟洞口外');
});

test('著色器只拿最近的一處，離遠了就全部露天', () => {
  assert.equal(nearestShelter(list, { x: 600, z: -2230 }).y, CAVE_ROOF.y);
  assert.equal(nearestShelter(list, { x: 0, z: 0 }), null);
});

test('雨滴材質只改一次，鏡頭水珠不動', () => {
  const mat = (v) => ({ isShaderMaterial: true, userData: {}, uniforms: {}, vertexShader: `${v}\nvoid main() { gl_Position = vec4(0.); }`, fragmentShader: 'void main() {}' });
  const rain = mat('// projectionMatrix'), lens = mat(''), group = { traverse(f) { f({}); f({ material: rain }); f({ material: lens }); } };
  assert.equal(keepRainOut(group), 1); assert.equal(keepRainOut(group), 0);
  assert.match(rain.fragmentShader, /discard/); assert.doesNotMatch(lens.fragmentShader, /discard/); assert.ok(rain.uniforms.uRoofAt);
  assert.equal(rain.vertexShader.match(/void main\(\)/g).length, 1);
});

test('共用近景天氣的著色器仍是接得上的寫法', () => {
  for (const f of ['near-weather-art.mjs', 'near-weather-mobile.mjs']) { const s = readFileSync(new URL(`../../shared/near-weather/${f}`, import.meta.url), 'utf8'); assert.match(s, /void main\(\) \{/); assert.match(s, /projectionMatrix \* vec4\(/); }
});
