// S35 接入測試：共用水面參數、水深岸邊泡沫、canal 接線與降級。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveWater, fillDepth, shoreMix } from '../../../shared/water/water-core.js';
import { CANAL } from '../canal-bridge.js';

test('grotto 預設＋水道覆寫合法', () => {
  const cfg = resolveWater('grotto', { depthFull: CANAL.waterY - CANAL.bedY, foamDepth: .06, waveScale: .35 });
  assert.ok(Math.abs(cfg.depthFull - .25) < 1e-9); assert.ok(cfg.alpha[1] > cfg.alpha[0]);
});
test('水深岸邊 0、渠心最深，泡沫只在岸邊', () => {
  const rm = (CANAL.r0 + CANAL.r1) / 2;
  const pos = new Float32Array([CANAL.r0, 0, 0, rm, 0, 0, CANAL.r1, 0, 0]);
  const d = fillDepth(pos, CANAL.waterY, (x, z) => CANAL.waterY - Math.sin(Math.PI * Math.min(1, Math.max(0, (Math.hypot(x, z) - CANAL.r0) / (CANAL.r1 - CANAL.r0)))) * (CANAL.waterY - CANAL.bedY));
  assert.ok(Math.abs(d[0]) < 1e-6 && Math.abs(d[2]) < 1e-6); assert.ok(Math.abs(d[1] - .25) < 1e-6);
  const cfg = resolveWater('grotto', { foamDepth: .06 }); assert.ok(shoreMix(0, cfg).foam > shoreMix(.25, cfg).foam);
});
test('canal 接 S35、index 每幀更新、最近更新置頂', () => {
  const canal = readFileSync(new URL('../canal-bridge.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(canal.includes("shared/water/water-material.js") && canal.includes('createWaterMaterial'));
  assert.ok(canal.includes('mat.water')); // 降級保留
  assert.ok(html.includes('canal.update(dt'));
  assert.ok(html.indexOf("['S35'") < html.indexOf("['S54'"));
});
