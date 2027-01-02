// 配樂的譜。node docs/demos/floor-043/score-check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { HUSH, barOf, cell, choose, hertz, measure, songs, tension } from './score-plan.js';

const sum = (l) => l.reduce((a, b) => a + b, 0),
  near = (a, b, e = 0.01) => assert(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const voices = new Set([...readFileSync(new URL('./score.js', import.meta.url), 'utf8').matchAll(/^ {4}(\w+): \(b, at, hz, len, g\)/gm)].map((m) => m[1]));
const secs = (part, bars) => Array.from({ length: bars }, (_, n) => sum(barOf(part, n)) * cell(part)).reduce((a, b) => a + b, 0);
// 規格裡的長度、拍速和拍號。
near(secs(songs.market.parts[0], 32), 80);
near(secs(songs.meadow.parts[0], 32), 48);
const spec = { gengjun: [[76, 10], [108, 8]], serentis: [[150, 7], [150, 7]], canggu: [[75, 10], [90, 10]], kael: [[180, 7], [195, 8]], targon: [[66, 10], [84, 8]], gorgon: [[60, 8], [75, 12]], seraphina: [[180, 7], [180, 6]], azrael: [[150, 7], [175, 8]] };
for (const [id, parts] of Object.entries(spec)) {
  assert.equal(songs[id].parts.length, 2, id);
  parts.forEach(([bpm, cells], k) => assert.deepEqual([songs[id].parts[k].bpm, sum(barOf(songs[id].parts[k], 0))], [bpm, cells], `${id} ${k}`));
}
let notes = 0;
for (const [id, song] of Object.entries(songs))
  for (const [k, part] of song.parts.entries())
    for (const hour of [0, 1, 2])
      for (let n = 0; n < 32; n++) {
        const list = measure(song, part, n, { hour }),
          cells = sum(barOf(part, n));
        notes += list.length;
        assert(hour === 2 && song.bars ? true : list.length, `${id} ${k} bar ${n} is empty`);
        // 一小節裡同時響的聲音不會多到吃力，也不會破音。
        for (let c = 0; c < cells; c++) assert(list.filter((o) => o.at === c).length <= 14 && sum(list.filter((o) => o.at === c).map((o) => o.gain)) < 3, `${id} ${k} ${n} ${c}`);
        for (const o of list) {
          assert(voices.has(o.voice), `no voice ${o.voice}`);
          assert(o.at >= 0 && o.at < cells && o.len > 0 && o.gain > 0 && o.gain <= 0.7);
          if (o.midi !== null) assert(o.midi >= 24 && o.midi <= 92 && Number.isFinite(hertz(o.midi)), `${id} ${k} ${o.voice} ${o.midi}`);
        }
      }
// 兩個階段真的不一樣。
for (const id of Object.keys(spec)) assert.notDeepEqual(measure(songs[id], songs[id].parts[0], 0), measure(songs[id], songs[id].parts[1], 0));
// 早市只吹四聲，第五聲的位置是敲打聲。通關後才吹得到 D5。攤子旁邊有真的笛手，配樂就不吹。
const street = (n, o) => measure(songs.market, songs.market.parts[0], n, o).filter((x) => ['flute', 'knock'].includes(x.voice));
assert.deepEqual(street(2).map((o) => Math.round(hertz(o.midi))), [294, 330, 440, 370]);
assert.deepEqual(street(3).map((o) => o.voice), ['knock']);
assert.deepEqual(street(3, { whole: true }).map((o) => Math.round(hertz(o.midi))), [587]);
assert.equal(street(2, { near: true }).length, 0);
// 花田：傍晚沒有手鼓，夜裡只剩中提琴。鏡堤最後八小節沒有旋律。
const field = (song, n, hour) => new Set(measure(song, song.parts[0], n, { hour }).map((o) => o.voice));
assert(field(songs.meadow, 0, 0).has('hand') && !field(songs.meadow, 0, 1).has('hand'));
for (let n = 0; n < 32; n++) assert([...field(songs.meadow, n, 2)].every((v) => v === 'viola'));
for (let n = 24; n < 32; n++) assert(!field(songs.dike, n, 2).has('viola'));
// 什麼時候放哪一首。
const at = (o) => choose({ zone: 'city', ...o })?.id ?? null;
assert.deepEqual([at(), at({ zone: 'F03' }), at({ zone: 'W02' }), at({ zone: 'W01' }), at({ indoors: true }), at({ quiet: true }), at({ zone: null })], ['market', 'meadow', 'dike', null, null, null, null]);
const lord = (kind, share, more) => choose({ zone: 'city', indoors: true, boss: { kind, share, ...more } });
for (const id of Object.keys(spec)) assert.deepEqual([lord(id, 1).part, lord(id, 0.3).part], [0, 1]);
assert.equal(lord('azrael', 0.54).part, 1);
assert.equal(lord('gorgon', 0.54).part, 0);
assert.equal(choose({ zone: 'city', indoors: true, egg: true, boss: { kind: 'gorgon', share: 0.1 } }), null);
assert.equal(lord('kael', 0.2, {}).tone, 'full');
// 大招：先悶住，落下前一瞬間沒有聲音，落下時整個回來。
const move = { last: true, open: [3, 5] };
assert.deepEqual([0, 3 - HUSH + 0.01, 3].map((t) => tension({ move, t })), ['low', 'mute', 'full']);
assert.equal(tension({ move: { open: [3, 5] }, t: 0 }), 'full');
console.log(`PASS score: ${Object.keys(songs).length} pieces, ${voices.size} voices, ${notes} notes read`);
