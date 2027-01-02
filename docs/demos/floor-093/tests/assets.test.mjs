// 天空設定與音效檔（TC-17、TC-18）。由正式 Demo 的 tests/assets.test.mjs 複製。
// 2026-12-24：原本的兩條配樂測試檢查 audio/music/ 的三首合成器曲子，那三首已經換成 audio/boss-scores.mjs，所以移到 music.test.mjs，
// 規則不變：通過共用校驗、原創、沒有合唱與鐘聲、不能依序奏出完整的 B–D–E–F♯–A。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { check } from '../../../shared/audio/synth/synth.mjs';
import { validatePreset } from '../../../shared/sky/sky-core.js';
import { skyVariant, SKY_VARIANTS } from '../sky/variants.mjs';

const sky = JSON.parse(readFileSync(new URL('../sky/floor-093.json', import.meta.url), 'utf8')),
  SFX = new URL('../audio/sfx/', import.meta.url),
  sfx = readdirSync(SFX)
    .filter(f => f.endsWith('.json'))
    .map(f => [f, JSON.parse(readFileSync(new URL(f, SFX), 'utf8'))]);

test('天空設定與兩個變體都通過共用校驗', () => {
  assert.equal(sky.floor, 93);
  for (const k of SKY_VARIANTS) assert.deepEqual(validatePreset(skyVariant(sky, k)), [], k);
});
test('平常是鎖在深夜的極夜，有綠紫的細線；沒有登記星座', () => {
  const h = sky.time.lock;
  assert.ok(typeof h === 'number' ? h >= 20 || h <= 3 : ['midnight', 'night'].includes(h), '鎖定時刻 ' + h);
  assert.ok(sky.specials.aurora.intensity > 0);
  assert.ok(!('constellations' in sky));
});
test('第三條血沒有細線、幾乎沒有星光；勝利改成黎明', () => {
  const n = skyVariant(sky, 'night'),
    d = skyVariant(sky, 'dawn');
  assert.equal(n.specials.aurora, null);
  assert.ok(n.stars.brightness <= 0.2);
  assert.equal(n.time.lock, sky.time.lock);
  assert.equal(d.specials.aurora, null);
  assert.equal(d.time.lock, 'dawn');
  assert.throws(() => skyVariant(sky, 'noon'));
  assert.equal(skyVariant(sky, 'base').specials.aurora.intensity, sky.specials.aurora.intensity, '衍生時不能改到原本的設定');
});
test('音效：通過校驗，原創，id 與檔名一致', () => {
  assert.ok(sfx.length >= 8);
  for (const [f, e] of sfx) {
    assert.deepEqual(check(e), [], f);
    assert.equal(e.original, true, f);
    assert.ok(Array.isArray(e.layers) && e.layers.length, f);
    assert.equal(e.id, 'f093-' + f.replace('.json', ''), f);
  }
});
// 2026-12-25 多了四張地圖共用的 land/，以及四招連擊的 arts/（六張原圖，地裂描成多邊形存在 shards.json，不出圖），署名的張數跟著改；格式與大小的標準不變
// 2026-12-31 城裡多了三張光圖（light 開頭），是用 Blender 從自己的房子算出來的，不是 AI 畫的，所以署名的張數不變；格式與大小的標準不變
test('貼圖：團長五張、城裡四張加三張光圖、四張地圖共用八張、雲海一張、四招連擊五張，都是 WebP、每張不超過 500 KB，署名寫在遊戲裡', () => {
  for (const [where, want] of [
    ['captain', ['cloth.webp', 'face-low.webp', 'face-open.webp', 'ornament.webp', 'steel.webp']],
    ['city', ['glass.webp', 'light-dawn.webp', 'light-street.webp', 'light.webp', 'roof.webp', 'street.webp', 'wall.webp']],
    [
      'land',
      [
        'bark.webp', 'blossom.webp', 'cloud.webp', 'frost.webp', 'petals.webp', 'plate.webp', 'rime.webp', 'rock.webp',
        'slab.webp',
      ],
    ],
    ['arts', ['slash.webp', 'title-demise.webp', 'title-endgame.webp', 'title-reverie.webp', 'title-sakura.webp']],
  ]) {
    const dir = new URL(`../textures/${where}/`, import.meta.url),
      // shards.json 是裂縫的形狀，不是圖
      list = readdirSync(dir)
        .filter(f => !f.endsWith('.json'))
        .sort();
    assert.deepEqual(list, want);
    for (const f of list) {
      const b = readFileSync(new URL(f, dir));
      assert.equal(b.toString('latin1', 0, 4) + b.toString('latin1', 8, 12), 'RIFFWEBP', f);
      assert.ok(statSync(new URL(f, dir)).size <= 500 * 1024, f);
    }
  }
  const text = readFileSync(new URL('../ui/text.mjs', import.meta.url), 'utf8');
  assert.match(
    text,
    /紋飾用了五張貼圖，城裡的石牆、街石、屋瓦與暖廳的彩窗用了四張，霜地、鋼板、礦岩、櫻樹皮、櫻花、落瓣、霜花與石板細紋用了八張，四招連擊的毛筆字、劍痕與地裂用了六張，都由 AI 繪圖/,
  );
  assert.match(text, /Twenty-three textures were painted by an AI image tool/);
});

// 畫面碎裂與地裂的形狀（層主 2026-12-25：線條要細、要利，所以用直邊的多邊形；線條太多了，所以畫面只碎成 18 塊）
test('裂縫的形狀：每一塊都是封閉的多邊形，合起來剛好一整片；畫面的碎片少而大塊', () => {
  const { glass, ground } = JSON.parse(readFileSync(new URL('../textures/arts/shards.json', import.meta.url), 'utf8')),
    area = loop =>
      loop.reduce((s, [x, y], i) => {
        const [a, b] = loop[(i + 1) % loop.length];
        return s + (x * b - a * y) / 2;
      }, 0);
  for (const [name, shards, least, most] of [
    ['畫面', glass, 12, 24],
    ['地上', ground.shards, 60, 120],
  ]) {
    assert.ok(shards.length >= least && shards.length <= most, `${name} ${shards.length} 塊`);
    for (const [i, loop] of shards.entries()) assert.ok(loop.length >= 3 && area(loop) > 0, `${name}第 ${i} 塊`);
    const all = shards.reduce((s, loop) => s + area(loop), 0);
    assert.ok(Math.abs(all - 1) < 1e-3, `${name}面積合計 ${all}`);
  }
  // 先射出去的主裂縫要夠，也要有留到最後才接上的
  const kinds = glass.flat().map(p => p[2]);
  assert.ok(kinds.includes(1) && kinds.includes(0));
  for (const [who, ...at] of ground.twigs) assert.ok(ground.shards[who] && at.slice(0, 4).every(v => v >= 0 && v <= 1));
});
// 2026-12-25 的骨架上傳直接叫 gl 關掉「上下翻」，three.js 不知道，之後才載到的貼圖就倒著貼：團長的眼睛跑到嘴巴的位置。
// 網路慢才會發生，平常看不出來。要改就用 renderer.state 的同名函式，它會記得
test('不直接改顯示卡的設定，一律透過 three.js 的 renderer.state', () => {
  const root = new URL('../', import.meta.url),
    walk = dir =>
      readdirSync(dir, { withFileTypes: true }).flatMap(f =>
        f.isDirectory()
          ? f.name === 'tests'
            ? []
            : walk(new URL(f.name + '/', dir))
          : f.name.endsWith('.mjs')
            ? [new URL(f.name, dir)]
            : [],
      ),
    raw =
      /\bgl\.(pixelStorei|enable|disable|blendFunc\w*|blendEquation\w*|depthFunc|depthMask|colorMask|cullFace|frontFace|useProgram|bindFramebuffer|activeTexture|bindTexture|viewport|scissor)\(/,
    all = walk(root);
  assert.ok(all.length > 50, `只找到 ${all.length} 個檔`);
  assert.deepEqual(
    all.filter(f => raw.test(readFileSync(f, 'utf8'))).map(f => f.href.slice(root.href.length)),
    [],
  );
});
// 2026-12-28 查到「一直停在載入中」的原因：three.js 原本從 cdn.jsdelivr.net 抓，那裡有一個檔沒回來，整頁就一直等。改放在 vendor/three/
test('開起來要用的程式都在自己的資料夾，不靠外部網站', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8'),
    map = JSON.parse(/<script type="importmap">([\s\S]*?)<\/script>/.exec(html)[1]).imports;
  for (const [name, url] of Object.entries(map)) assert.match(url, /^\.\.?\//, `${name} 從外部抓：${url}`);
  for (const [, url] of html.matchAll(/<(?:script|link|img)[^>]*\s(?:src|href)="(https?:[^"]+)"/g)) assert.fail('外部檔：' + url);
  const core = readFileSync(new URL('../vendor/three/three.core.min.js', import.meta.url), 'utf8');
  assert.match(core.slice(0, 200), /r187，MIT 授權/);
});
