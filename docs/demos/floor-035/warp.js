// 迷路森林的連結規則（純邏輯，不碰畫面，可用 node 測試）。
// 原作規則：進入一區滿一分鐘，該區與相鄰區的連結隨機重組。
// 每個「北出口」配一個「南入口」、每個「東出口」配一個「西入口」，所以走過去再回頭，一定回到原本那區。

export const DIRS = ['N', 'E', 'S', 'W'];
export const OPPOSITE = { N: 'S', S: 'N', E: 'W', W: 'E' };

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class WarpGrid {
  constructor({ size = 6, seed = 1 } = {}) {
    this.size = size;
    this.count = size * size;
    this.random = mulberry32(seed);
    this.entrance = this.count - size + Math.floor((size - 1) / 2); // 最南排，南側通往密歇
    this.goal = Math.floor(size / 2); // 最北排，巨型樅樹
    // 開局照地圖整齊相連，森林外緣沒有路（-1）。只有換位會打亂。
    this.north = Array.from({ length: this.count }, (_, i) => (i >= size ? i - size : -1));
    this.east = Array.from({ length: this.count }, (_, i) => (i % size < size - 1 ? i + 1 : -1));
  }

  // 從 area 往 dir 走會到哪一區；-1 是沒有路。
  to(area, dir) {
    if (dir === 'N') return this.north[area];
    if (dir === 'S') return this.north.indexOf(area);
    if (dir === 'E') return this.east[area];
    return this.east.indexOf(area);
  }

  links(area) {
    return DIRS.map((d) => this.to(area, d));
  }

  distances(target) {
    const dist = new Array(this.count).fill(Infinity),
      queue = [target];
    dist[target] = 0;
    for (let at = 0; at < queue.length; at++) {
      for (const n of this.links(queue[at])) {
        if (n >= 0 && dist[n] === Infinity) {
          dist[n] = dist[queue[at]] + 1;
          queue.push(n);
        }
      }
    }
    return dist;
  }

  // 重組 area 的所有出口。保證每個出口都換了對象、不會接回自己、整座森林仍走得通。
  rewire(area) {
    const before = this.links(area),
      north = [...this.north],
      east = [...this.east];
    const swap = (map, a) => {
      let b;
      do b = Math.floor(this.random() * this.count);
      while (b === a || map[b] < 0);
      [map[a], map[b]] = [map[b], map[a]];
    };
    for (let attempt = 0; attempt < 400; attempt++) {
      if (this.north[area] >= 0) swap(this.north, area);
      const south = this.north.indexOf(area);
      if (south >= 0) swap(this.north, south);
      if (this.east[area] >= 0) swap(this.east, area);
      const west = this.east.indexOf(area);
      if (west >= 0) swap(this.east, west);
      const changed = this.links(area).every((n, i) => before[i] < 0 || n !== before[i]);
      const noLoops = this.north.every((n, i) => n !== i) && this.east.every((n, i) => n !== i);
      if (changed && noLoops && this.distances(this.goal).every(Number.isFinite)) return true;
      this.north = [...north];
      this.east = [...east];
    }
    return false;
  }

  label(area) {
    return 'ABCDEFGHIJ'[area % this.size] + (Math.floor(area / this.size) + 1);
  }
}

// 停留計時：進入新的一區就歸零，滿 period 秒重組一次，最後 telegraph 秒是預兆。
export class DwellClock {
  constructor(period = 60, telegraph = 3) {
    this.period = period;
    this.telegraph = telegraph;
    this.elapsed = 0;
  }
  enter() {
    this.elapsed = 0;
  }
  get left() {
    return Math.max(0, this.period - this.elapsed);
  }
  get warning() {
    return this.left <= this.telegraph;
  }
  tick(dt) {
    this.elapsed += dt;
    if (this.elapsed < this.period) return false;
    this.elapsed = 0;
    return true;
  }
}
