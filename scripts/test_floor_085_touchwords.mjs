// 第 85 層：觸控裝置的按鈕名稱不寫鍵盤按鍵，有鍵盤時照寫
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const at = (path) => new URL('../docs/demos/' + path, import.meta.url).href;
registerHooks({ resolve: (name, ctx, next) => (name === 'three' ? { url: at('floor-041/three.module.min.js'), shortCircuit: true } : name.startsWith('three/addons/') ? { url: at('floor-010/vendor/' + name.slice(13)), shortCircuit: true } : next(name, ctx)) });
async function labels(coarse) {
  globalThis.matchMedia = (query) => ({ matches: coarse && query === '(pointer:coarse)', addEventListener() {} });
  const { frame } = await import(at('floor-085/hud-frame.js') + '?touch=' + coarse);
  return Object.fromEntries(frame.buttons.map((b) => [b.id, b.label]));
}
test('按鈕名稱', async () => {
  const touch = await labels(true), desk = await labels(false);
  for (const [id, label] of Object.entries(touch)) assert.doesNotMatch(label, /[（(A-Z]/, id);
  assert.equal(touch.openMap, '開啟全層地圖'); assert.equal(desk.openMap, '開啟全層地圖（M）'); assert.equal(desk.switch, '切換主角（Tab）');
});
