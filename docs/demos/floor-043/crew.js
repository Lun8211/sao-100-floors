// 背景計算小隊。index.html 會提早載入這個檔案，趁地圖程式下載時先開工。
// 不能使用背景執行緒，或其中一個出錯時，改由主執行緒算同一份程式。
const size = Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 2) - 1));
const hire = () => new Worker(new URL('./crew-worker.js', import.meta.url), { type: 'module' });
const inTown = /^#(C01|S01)$/.test(globalThis.location?.hash);
const members = [],
  queue = [],
  waiting = new Map();
let serial = 0,
  turn = 0,
  broken = false;

const local = async (type, input) => {
  if (type === 'bounce') return (await import('./bounce.js')).march(input);
  if (type === 'sheet') return (await import('./sheets.js')).slab(input);
  if (type === 'letter') return (await import('./lettering.js')).letter(input);
  if (type === 'forge') return (await import('./fuse.js')).craft(input.name);
  const { relief } = await import('./relief.js');
  return relief(input.i, input.field);
};
function giveUp() {
  if (broken) return;
  broken = true;
  for (const m of members) {
    m.worker?.terminate();
    m.greet?.();
  }
  const rest = [...queue.splice(0), ...waiting.values()];
  waiting.clear();
  for (const { type, input, done } of rest) done(local(type, input));
}
// 做過擺設的執行緒留著大量用不到的記憶體。整隊閒下來就解散，下次有工作再開。
// 移交的點陣圖仍掛在製作它的執行緒名下，還沒送進顯示卡就解散，貼圖會整張變黑。
// aboard 記著哪些擺設的貼圖還在路上，全部上岸才放人。
const aboard = new Set();
export const dock = { send: null };
export function landed(name) {
  aboard.delete(name);
  if (!waiting.size) rest();
}
let resting = 0;
function rest() {
  clearTimeout(resting);
  resting = setTimeout(() => {
    if (broken || !made.size || aboard.size || waiting.size || queue.length) return;
    for (const m of members) {
      m.worker?.terminate();
      m.worker = null;
    }
  }, 700);
}
function next(member) {
  // 手上多備一件。主執行緒忙著搭建時，做完一件可以直接接下一件，不必停下來等。
  // 貼圖一張不到半秒，一次多派幾張，搭建途中不會斷工。
  while (member.load < (member.reserved ? 6 : 2) && queue.length) {
    // 擺設一件就要好幾秒。留一半人手給第一幀要等的貼圖，不讓它排在擺設後面。
    const at = member.reserved ? queue.findIndex((q) => q.type !== 'forge') : 0;
    if (at < 0) return;
    hand(member, queue.splice(at, 1)[0]);
  }
}
function hand(member, job) {
  member.load++;
  if (!member.worker) enlist(member);
  waiting.set(job.id, job);
  member.worker.postMessage({ id: job.id, type: job.type, input: job.input });
}
function enlist(member) {
  member.worker = hire();
  member.worker.onmessage = ({ data }) => {
    if (data === 'ready') {
      member.greet?.();
      return;
    }
    if (data.error) {
      console.warn('[floor-043] background job', data.error);
      giveUp();
      return;
    }
    const job = waiting.get(data.id);
    waiting.delete(data.id);
    member.load--;
    job?.done(data.out);
    next(member);
    if (!waiting.size) rest();
  };
  member.worker.onerror = (e) => {
    e.preventDefault();
    giveUp();
  };
}
// 同一件只做一次。
const made = new Map();
try {
  for (let i = 0; i < size; i++) {
    const member = { worker: null, load: 0, reserved: inTown && i < size >> 1 };
    enlist(member);
    members.push(member);
  }
} catch {
  broken = true;
}
// 瀏覽器要主執行緒有空才能啟動背景執行緒。地圖程式一開跑就會忙上兩秒，
// 先讓一步，等全隊到齊再繼續。人手開工晚了才是真正的浪費。
const mustered = Promise.race([
  Promise.all(members.map((m) => new Promise((done) => (m.greet = done)))),
  new Promise((done) => setTimeout(done, broken ? 0 : 1200)),
]);
export function ask(type, input) {
  if (broken) return local(type, input);
  return new Promise((done) => {
    const job = { id: serial++, type, input, done };
    // 牆面貼圖共用一份細噪聲。固定交給兩三名人手，各備一份，一次派完，主執行緒再忙也不會斷工。
    if (type === 'sheet') {
      hand(members[turn++ % Math.min(inTown ? 3 : 2, members.length)], job);
      return;
    }
    // 第一幀要等的貼圖和間接光插到前面，擺設和動物排在後面。
    const at = type === 'forge' ? -1 : queue.findIndex((q) => q.type === 'forge');
    if (at < 0) queue.push(job);
    else queue.splice(at, 0, job);
    const able = type === 'forge' ? members.filter((m) => !m.reserved) : members;
    next(able.reduce((a, m) => (m.load < a.load ? m : a)));
  });
}
// 前五塊是花海，後五塊是五行星角。水境沒有陸地。較慢的山地先算。
let raised;
export const reliefs = () =>
  (raised ??= Promise.all(
    [5, 9, 7, 8, 0, 1, 2, 3, 4].map(async (n) => [n, await ask('relief', { i: n % 5, field: n < 5 })]),
  ).then(Object.fromEntries));
// 第一幀的貼圖已經備妥，留守的人手也去做擺設。
export function relieve() {
  for (const m of members) {
    m.reserved = false;
    if (!broken) next(m);
  }
}
// 廣場擺設和動物只有走進城區才需要。
// 擺設會擋光，間接光要等它，所以排在動物前面。各組較慢的先做。
export const forged = (name) => {
  if (!made.has(name)) {
    aboard.add(name);
    made.set(name, ask('forge', { name }));
  }
  return made.get(name);
};
export const animals = () => ['shibaDog', 'redSquirrel', 'tabbyCat', 'cityPigeon'].forEach(forged);
// 不等地圖程式，先開工。間接光有存檔的機位也先讀。
import('./light.js').then(({ fetchLight, shelf }) => {
  const id = globalThis.location?.hash.slice(1);
  for (const evening of [false, true]) if (shelf(id, evening)) fetchLight(shelf(id, evening));
});
if (!inTown) reliefs();
else {
  // 柴犬一件就要好幾秒，獨自先開工，才不會最後大家等牠。
  forged('shibaDog');
  animals();
}

// 間接光分層同時追蹤。先數出各層用掉的亂數，再讓每段從正確位置接續。
export async function bounce(input) {
  const { D, refine } = await import('./bounce.js');
  // 各段快慢不一，切細一點，先做完的執行緒可以接手。
  const bits = Math.min(D, size * 3),
    cuts = Array.from({ length: bits + 1 }, (_, i) => Math.round((D * i) / bits));
  const parts = cuts.slice(1).map((to, i) => ({ ...input, from: cuts[i], to }));
  const used = await Promise.all(parts.map((part) => ask('bounce', { ...part, tally: true })));
  let skip = 0;
  const bands = await Promise.all(
    parts.map((part, i) => {
      const job = ask('bounce', { ...part, skip });
      skip += used[i];
      return job;
    }),
  );
  const whole = {};
  for (const name of ['data', 'moment', 'daylight']) {
    whole[name] = new Uint8Array(bands.reduce((n, b) => n + b[name].length, 0));
    let at = 0;
    for (const band of bands) {
      whole[name].set(band[name], at);
      at += band[name].length;
    }
  }
  return refine(input.cells, whole);
}
// 匯入這個檔案的程式都會等到這裡，之後才開始搭建。
await mustered;
