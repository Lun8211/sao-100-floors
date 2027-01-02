// 天氣的排程、雲雨的先後和哪裡淋得到雨。node docs/demos/floor-043/rain-check.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cover, drying, gather, kindAt, odds, open, paved, settled, spell, step, wetOf } from './rain-plan.js';

// 比例和環境檔一致，長期排出來也是這個比例。
const yaml = readFileSync(new URL('../../../floors/floor-043/environment.yaml', import.meta.url), 'utf8'),
  share = (id) => +new RegExp(`${id}[\\s\\S]*?(0\\.\\d+)`).exec(yaml.slice(yaml.indexOf('weather_cycle')))[1];
assert.deepEqual(odds.map(([, n]) => n), ['clear_sky', 'passing_clouds', 'gentle_shower'].map(share));
assert(Math.abs(odds.reduce((n, [, k]) => n + k, 0) - 1) < 1e-9);
const start = Date.UTC(2026, 0, 1),
  many = 26280,
  seen = {};
let run = 0,
  longest = 0;
for (let k = 0; k < many; k++) {
  const kind = kindAt(start + k * spell);
  seen[kind] = (seen[kind] ?? 0) + 1;
  longest = Math.max(longest, (run = kind === 'shower' ? run + 1 : 0));
}
for (const [kind, n] of odds) assert(Math.abs(seen[kind] / many - n) < 0.012, `${kind} ${seen[kind] / many}`);
assert(longest * spell <= 3 * 3600000, `連下 ${longest} 段`);
// 同一段裡不會變。
for (const k of [0, 7, 91]) assert.equal(kindAt(start + k * spell), kindAt(start + (k + 1) * spell - 1));

// 先聚雲後下雨；放晴時雨先停，地面最後才乾。
let now = settled('clear'),
  t = 0,
  firstRain = 0;
assert.deepEqual(now, { cloud: 0, rain: 0, soak: 0 });
for (; now.soak < 1 && t < 120; t += 0.1) {
  const next = step(now, 'shower', 0.1);
  assert(next.cloud >= now.cloud && next.rain >= now.rain && next.soak >= now.soak && next.soak <= next.rain + 1e-9);
  if (!firstRain && next.rain > 0) firstRain = t;
  now = next;
}
assert(firstRain > gather * 0.6 && t < gather + 20, `${firstRain} ${t}`);
let stopped = 0;
for (t = 0; now.soak > 0 && t < 200; t += 0.1) {
  now = step(now, 'clear', 0.1);
  if (!stopped && !now.rain) stopped = t;
}
assert(stopped < gather * 0.5 && t > drying * 0.8 && now.cloud === 0, `${stopped} ${t}`);
assert.equal(wetOf(cover.clouds), 0);
assert.deepEqual(settled('shower'), { cloud: 1, rain: 1, soak: 1 });

// 塔裡、圓廳、俯瞰、火境、土境和塔外的邊緣都不下。
for (const id of ['M01', 'T01', 'T02', 'T03', 'T04', 'W04', 'F04', 'W05', 'F05', 'E01']) assert(!open(id), id);
for (const id of ['C01', 'C02', 'S01', 'S03', 'S06', 'A01', 'A05', 'F01', 'F06', 'F09', 'W01', 'W02', 'W03']) assert(open(id), id);
assert(paved('shop') && paved('C01') && !paved('F06') && !paved('T02'));

// 屋裡看得到陰天、淋不到雨；聲音隔著牆。共用的雨、天空和商店都從 docs/shared 來。
const src = (f) => readFileSync(new URL(f, import.meta.url), 'utf8');
assert(/shared\/near-weather\/near-weather\.mjs/.test(src('rain.js')) && !/shared\/almanac\//.test(src('rain-plan.js').replace(/\/\/.*/g, '')));
console.log(`PASS rain: ${many} spells, ${(100 * seen.shower / many).toFixed(1)}% rain, longest ${(longest * spell) / 60000} min`);
