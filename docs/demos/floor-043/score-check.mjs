// 配樂的曲目和選曲規則。node docs/demos/floor-043/score-check.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { HUSH, choose, credits, lords, roles, songs, tension } from './score-plan.js';

const here = (p) => new URL(p, import.meta.url),
  borrowed = JSON.parse(readFileSync(here('../floor-061/asset-manifest.json'))).files;
// 每一首都真的有檔案，授權和清單上登記的相同，有作者可以署名。
for (const [id, o] of Object.entries(songs)) {
  assert(roles[o.role] && o.title && o.by && /^CC/.test(o.license), id);
  if (o.floor === '061') {
    const f = borrowed[o.file];
    assert(f, `${id} 不在第 61 層的清單裡`);
    assert.equal(f.license, o.license.replace(/^(CC\d?) /, '$1-').replace('CC0-1.0', 'CC0-1.0').replaceAll(' ', '-'), id);
    assert(o.by.includes(f.author) && o.link, id);
  } else assert(existsSync(here(`../floor-${o.floor}/${o.file}`)), id + ' 沒有檔案');
  // 替補要在站上，不靠資產庫。
  if (o.spare) assert(songs[o.spare] && songs[o.spare].floor !== '061' && o.spare !== id, id);
  if (o.floor === '061') assert(o.spare, id + ' 下載不到時沒有替補');
  if (o.loop) assert(o.loop.end > 30 && o.loop.tail > 0 && o.loop.tail < 5, id);
  if (o.cue) assert(o.cue[1] - o.cue[0] > 30, id);
}
assert.equal(credits().length, Object.keys(songs).length);
const at = (o) => choose({ zone: 'city', hour: 0, ...o })?.id ?? null;
assert.deepEqual([at(), at({ hour: 1 }), at({ hour: 2 })], ['day', 'dusk', 'night']);
// 五片花海和鏡堤各一首，山地、塔內和要聽清楚別的聲音時不放。
const fields = ['F01', 'F06', 'F07', 'F08', 'F09', 'W02'];
assert.deepEqual(fields.map((zone) => at({ zone })), fields);
assert.equal(new Set(fields.map((z) => songs[z].file)).size, fields.length);
assert.deepEqual([at({ zone: 'W01' }), at({ indoors: true }), at({ quiet: true }), at({ zone: null }), at({ dead: true })], [null, null, null, null, null]);
assert.deepEqual([choose({ zone: 'city', hour: 0, room: true }).tone, choose({ zone: 'city', hour: 0, near: true }).tone], ['far', 'soft']);
// 打怪，山地和塔裡也有。精英換一首。
assert.deepEqual([at({ zone: 'F06', fight: 'small' }), at({ zone: 'F06', fight: 'big' }), at({ zone: 'W01', fight: 'small' }), at({ indoors: true, fight: 'small' })], ['battle', 'elite', 'battle', 'battle']);
// 八位首領都有曲子。過半換段，阿茲拉爾是五成五。
const lord = (kind, share, more) => choose({ zone: 'city', indoors: true, fight: 'big', boss: { kind, share, ...more } });
for (const id of ['gengjun', 'serentis', 'canggu', 'kael', 'targon', 'gorgon', 'seraphina', 'azrael']) {
  assert(lords[id].every((k) => songs[k].role === 'boss'), id);
  assert.deepEqual([lord(id, 1).id, lord(id, 0.3).id], [lords[id][0], lords[id].at(-1)]);
}
assert.equal(lord('azrael', 0.54).id, 'storm');
assert.equal(lord('gorgon', 0.54).id, 'bell');
assert.equal(choose({ zone: 'city', indoors: true, egg: true, boss: { kind: 'gorgon', share: 0.1 } }), null);
// 大招：先悶住，落下前一瞬間沒有聲音，落下時整個回來。
const move = { last: true, open: [3, 5] };
assert.deepEqual([0, 3 - HUSH + 0.01, 3].map((t) => tension({ move, t })), ['low', 'mute', 'full']);
assert.equal(tension({ move: { open: [3, 5] }, t: 0 }), 'full');
assert.equal(lord('kael', 0.2, { move, t: 0 }).tone, 'low');
console.log(`PASS score: ${Object.keys(songs).length} tracks, credits and files`);
