// 對話分頁的檢查。無需瀏覽器。
import assert from 'node:assert/strict';
import { pagesOf } from './talk-box.js';
import { spots, sceneOf } from './story.js';

assert.deepEqual(pagesOf('短短一句。', 64), ['短短一句。']);
assert.deepEqual(pagesOf('一二三四五。六七八九十！「甲乙丙丁。」戊己', 8), ['一二三四五。', '六七八九十！', '「甲乙丙丁。」', '戊己']);
// 沒有句尾可切時整段留著，一個字都不丟。
assert.deepEqual(pagesOf('一二三四五六七八九十', 4), ['一二三四五六七八九十']);
assert.deepEqual(pagesOf('One is 3.5 m tall. Two is not.', 20), ['One is 3.5 m tall.', 'Two is not.']);

// 第一幕每個人的每一句：切開以後接回去和原文相同，中文每頁不超過九十字。
let seen = 0;
for (const id of spots.keys())
  for (const stage of ['new', 'ready', 'done']) {
    const script = sceneOf(id, stage, []);
    for (const node of Object.values(script ?? {}))
      for (const line of node.lines ?? [])
        for (const [i, limit] of [64, 150].entries()) {
          const pages = pagesOf(line[i], limit);
          assert.equal(pages.join('').replace(/\s/g, ''), line[i].replace(/\s/g, ''), id);
          assert(pages.every((p) => p.length <= limit * 1.5), `${id} ${stage} 有一頁太長`);
          seen++;
        }
  }
assert(seen > 100);
console.log(`talk ok：${seen} 句`);
