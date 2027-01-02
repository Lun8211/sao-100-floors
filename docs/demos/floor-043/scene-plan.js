// 小劇場的走位。誰站哪裡、哪一句時做什麼。台詞在 life-words.js，執行在 scene-run.js。只有資料，不碰畫面。
// 位置寫成 [右, 前]，以主角色站的地方和面向為準，單位公尺。
// 動作寫成 [這一句開始後幾秒, 誰, 做什麼, ...]。說話的人和聽的人往哪裡看不必寫，由台詞開頭的名字決定。
import { joined } from './plot-plan.js';
import { rooms, west } from './rooms-plan.js';
import { spots } from './story.js';

const { sin, cos, hypot } = Math;
// 幾公尺外開始讓演員就位，幾公尺內開演，走出幾公尺就停。
export const range = { gather: 95, begin: 8, quit: 24, dismiss: 100, clear: 40 };
export const voices = { 瑪拉: 'marla', 阿爾登: 'alden', 露娜: 'luna', 瓦爾: 'val', 柯林: 'corin', 灰雀: 'wren', 加雷斯: 'gareth', 榛婆: 'hazel', 洛安: 'rowan', 賽琳娜: 'selena', 巴頓: 'barton' };

export const stages = {
  // ---- 四場街頭動物的戲 ----
  crumbs: {
    cast: () => ({ gareth: [1.5, 1.6] }),
    beasts: { dog: ['shibaDog', 2.7, 3, 'sit'], squirrel: ['redSquirrel', -1.7, 1.1, 'alert'], cat: ['tabbyCat', -3.6, 2.6, 'lie', 0.58], bird: ['cityPigeon', 4.4, 5, 'peck'] },
    props: { crates: [-3.6, 2.6], crust: [1.2, 2.3] },
    beats: [
      [[0.3, 'gareth', 'walk', 1.1, 1.2], [1.6, 'gareth', 'look', 'hazel']],
      [[0.2, 'bird', 'fly', -2.6, 5.2, 2.3], [0.9, 'crust', 'show'], [0.9, 'gareth', 'look', 'bird']],
      [[0.1, 'dog', 'go', 1.9, 3.1, 1.75, 'idle'], [1.2, 'dog', 'leap', 0.55], [2.1, 'dog', 'sit']],
      [[0.2, 'squirrel', 'hop', 1.2, 2.2], [2.1, 'crust', 'follow', 'squirrel'], [2.3, 'squirrel', 'hop', -1.9, 1.1]],
      [[0.4, 'cat', 'groom'], [2.6, 'cat', 'lie']],
    ],
  },
  teapot: {
    cast: () => ({}),
    beasts: { cat: ['tabbyCat', -1.2, 3.9, 'lie', 1.34], squirrel: ['redSquirrel', 1.25, 5.5, 'alert'] },
    // 擺在兩根門柱中間，街上才看得見。
    props: { kiln: [-1.2, 3.9], heap: [0.1, 5.7], ball: [0.1, 5.7] },
    beats: [
      [[0.3, 'squirrel', 'hop', 0.75, 4.5], [2.4, 'squirrel', 'hop', -0.3, 4.1]],
      [[0.5, 'squirrel', 'leap', 0.5], [1.3, 'cat', 'twitch'], [2.4, 'squirrel', 'leap', 0.5], [3, 'cat', 'sit']],
      [[0.3, 'squirrel', 'leap', 0.6], [0.7, 'cat', 'tap'], [0.9, 'squirrel', 'hop', 0.1, 5.7], [1.7, 'squirrel', 'hide'], [1.8, 'ball', 'roll', 2.4, 6.4], [4, 'squirrel', 'hop', 2.7, 6.5]],
      [[0.2, 'cat', 'lie'], [0.3, 'squirrel', 'hop', 5, 7.4]],
    ],
  },
  steps: {
    cast: () => ({}),
    beasts: { dog: ['shibaDog', 0.75, 0.35, 'lie'], cat: ['tabbyCat', 1.15, -1.05, 'sit', 0.86], bird: ['cityPigeon', 2.6, 4.6, 'peck'], bird2: ['cityPigeon', 3.3, 5.3, 'peck'], bird3: ['cityPigeon', 2.1, 5.6, 'peck'] },
    props: { capstan: [1.15, -1.05] },
    beats: [
      [],
      [[0.6, 'cat', 'tap'], [1.2, 'dog', 'twitch']],
      [[0.2, 'dog', 'sit'], [0.4, 'dog', 'look', 'cat'], [0.8, 'cat', 'groom']],
      [[0.1, 'bird', 'fly', -4, 9, 3.2], [0.35, 'bird2', 'fly', -5, 10.4, 3.6], [0.55, 'bird3', 'fly', -3.2, 11, 2.9]],
      [[0.3, 'val', 'look', 'dog'], [0.6, 'dog', 'lie']],
    ],
  },
  chorus: {
    cast: () => ({}),
    beasts: { dog: ['shibaDog', 1.6, 2.6, 'sit'], cat: ['tabbyCat', -3.5, 2.2, 'sit', 0.58], squirrel: ['redSquirrel', -2.4, 3.6, 'alert'], bird: ['cityPigeon', 3.6, 5, 'peck'], bird2: ['cityPigeon', 4.4, 5.6, 'peck'], bird3: ['cityPigeon', 3, 6, 'peck'] },
    props: { crates: [-3.5, 2.2], pan: [-0.9, 2.1], shells: [-1.2, 3.4] },
    beats: [
      [[0.2, 'bell', 0], [1.1, 'bell', 1], [2, 'bell', 2], [2.9, 'bell', 3], [0.6, 'bird', 'circle', 0], [0.6, 'bird2', 'circle', 1], [0.6, 'bird3', 'circle', 2]],
      [[0.1, 'bell', 4], [0.9, 'dog', 'howl'], [0.9, 'sound', 'howl']],
      [[0.2, 'squirrel', 'leap', 0.4], [0.5, 'shells', 'toss']],
      [[0.2, 'cat', 'go', -1.3, 2.1, 1.1, 'sit'], [2.8, 'cat', 'tap'], [3.1, 'sound', 'ting']],
      [[0.1, 'bird', 'fly', 3.6, 5, 0.8], [0.1, 'bird2', 'fly', 4.4, 5.6, 0.8], [0.1, 'bird3', 'fly', 3, 6, 0.8], [0.4, 'hazel', 'look', 'cat']],
    ],
  },
  // ---- 六場人的戲 ----
  quench: {
    cast: () => ({ marla: [-1.7, 1.5] }),
    beasts: { squirrel: ['redSquirrel', -2.6, 3.2, 'nibble'] },
    beats: [[[0.2, 'marla', 'walk', -1.1, 1.2]], [], [[0.2, 'marla', 'walk', -0.8, 0.95]], [[0.4, 'squirrel', 'hop', -3.6, 4.2], [2.5, 'marla', 'walk', -1.4, 1.4]]],
  },
  straight: {
    cast: () => ({ luna: [-1.7, 1.2] }),
    beasts: { dog: ['shibaDog', 1.6, 1.5, 'lie'] },
    beats: [[[0.2, 'luna', 'walk', -0.9, 0.85]], [], [[2.5, 'luna', 'walk', -1.15, 1.2]], [[0.6, 'val', 'look', [2, 6]], [0.8, 'dog', 'sit']]],
  },
  green: {
    cast: () => ({ wren: [-1.4, 1.3], gareth: [1.5, 1.5] }),
    beats: [[], [[0.3, 'wren', 'walk', -1, 1.5]], [[0.2, 'gareth', 'walk', 1.05, 1.2]], [[0.2, 'wren', 'look', 'corin']]],
  },
  copper: {
    cast: () => ({ gareth: [1.6, 1.8] }),
    beasts: { dog: ['shibaDog', 2.6, 3.2, 'sit'], bird: ['cityPigeon', 4, 4.4, 'peck'] },
    beats: [[[0.2, 'gareth', 'walk', 0.95, 1.15]], [[1.8, 'dog', 'go', 1.9, 2.5, 1.1, 'sit']], [[1.8, 'gareth', 'walk', 1.7, 2]]],
  },
  steel: {
    cast: () => ({ rowan: [1.5, 1.7], marla: [-1.5, 1.7] }),
    beats: [[[0.1, 'rowan', 'walk', 0.9, 1.25]], [], [[0.1, 'marla', 'walk', -0.95, 1.3]]],
  },
  seven: {
    // 小禮拜堂門外，面向廣場。
    place: () => ({ x: rooms.chapel.door.x + 2.6 * sin(west.angle), z: rooms.chapel.door.z + 2.6 * cos(west.angle), yaw: west.angle }),
    cast: (c) => ({ corin: [-1.1, 1.3], barton: [1.3, 1.5], ...(joined(c.side) ? { val: [2.7, 0.5] } : {}) }),
    props: { candles: [-1.7, -0.5] },
    beats: [[], [[0.3, 'corin', 'look', 'val']], [[0.4, 'val', 'walk', 2.1, 0.9]]],
  },
};
// 站的地方。人被借走時名冊上的座標會變，主角色固定用原本的位置。
const homes = new Map([...spots.values()].map((o) => [o.id, { x: o.x, z: o.z, yaw: o.yaw }]));
export const placeOf = (v) => stages[v.id].place?.() ?? homes.get(v.at);
export const world = ({ x, z, yaw }, s, f) => ({ x: x + s * cos(yaw) + f * sin(yaw), z: z - s * sin(yaw) + f * cos(yaw) });
export const inward = ({ x, z, yaw }, p) => [(p.x - x) * cos(yaw) - (p.z - z) * sin(yaw), (p.x - x) * sin(yaw) + (p.z - z) * cos(yaw)];
// 一句話留多久。中文按字，英文按字母。
export const hold = ([zh, enText], english) => (english ? 1.6 + enText.length * 0.055 : 1.6 + zh.length * 0.17);
// 這一句是誰說的。引號開頭的接著上一個人說，沒有人說話時傳回 null。
const names = Object.keys(voices);
export const speaker = ([zh], before = null) => (/^「/.test(zh) ? before : (voices[names.find((n) => zh.startsWith(n) && /^[^。「]*：「/.test(zh))] ?? null));
export const away = (a, b) => hypot(a.x - b.x, a.z - b.z);
