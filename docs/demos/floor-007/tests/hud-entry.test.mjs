import assert from 'node:assert';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
// 進場前隱藏 HUD／賭場，登入完成或失敗才顯示
assert.match(html, /body:not\(\.f007-entered\) #topCapsule/);
assert.match(html, /body:not\(\.f007-entered\) #odds/);
assert.match(html, /classList\.add\('f007-entered'\)/);
// ID placeholder，不預填 KIRITO
assert.match(html, /lsInput\.placeholder/);
assert.match(html, /=== 'KIRITO'\) lsInput\.value = ''/);
// 免登入放大 + 明示
assert.match(html, /\.sao-ls-overlay \.sao-ls-skip\{min-height:48px/);
assert.match(html, /免登入進入 SKIP/);
// 底部提示深色底
assert.match(html, /#interactPrompt,#guideArrow\{background:rgba\(8,28,42,\.92\)\}/);
// 賠率可收合
assert.match(html, /id="oddsToggle" aria-expanded="true" aria-controls="oddsBody"/);
assert.match(html, /body\.odds-collapsed #odds \.odds-body\{display:none\}/);
// 登入失敗涵蓋：import 以外 Promise reject／overlay 缺失／未完成被移除
assert.match(html, /loginDone\?\.catch\?\.\(enterOnLoginFail\)/);
assert.match(html, /login overlay missing/);
assert.match(html, /login overlay removed before complete/);
console.log('hud-entry tests pass');
