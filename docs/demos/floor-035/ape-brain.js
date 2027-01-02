// 醉狂猿人的行動（純邏輯，可用 node 測試）。數值與節奏照 floors/floor-035/monsters.md。
export const APE = {
  hp: { 48: 9400, 49: 10000, 50: 10600 },
  slam: { windup: 0.9, lock: 0.62, recover: 0.6, reach: 3.7, half: 0.95, share: { 48: 0.2, 49: 0.21, 50: 0.22 } },
  sweep: { windup: 1.0, lock: 0.75, recover: 0.6, reach: 3.7, angle: 120, share: 0.15, knock: 4 }, // 橫掃傷害規格沒寫，15% 是原型暫定
  roar: 0.8,
  sipWindup: 1.0,
  sipTime: 3,
  sipHeal: 0.25,
  sips: 2,
  stagger: 1.2,
  swapBelow: 0.5,
  rage: 1.15,
  frontMax: 2,
  pace: 2.1,
  walk: 2.4,
  run: 9.6,
  notice: 15,
  back: 8,
  radius: 0.85,
};
const angleTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class ApeGroup {
  // apes: [{x,z,level}]；move(ape) 由場景處理樹木碰撞；emit(type, ape, data) 給畫面與聲音。
  constructor(apes, { random = Math.random, move = () => {}, emit = () => {} } = {}) {
    Object.assign(this, { random, move, emit, awake: false, turn: 0.6 });
    this.apes = apes.map((a, i) => ({
      id: i,
      x: a.x,
      y: 0,
      z: a.z,
      homeX: a.x,
      homeZ: a.z,
      level: a.level,
      heading: random() * 6.28,
      max: APE.hp[a.level],
      hp: APE.hp[a.level],
      sips: APE.sips,
      gourd: true,
      front: false,
      state: 'idle',
      t: 0,
      wait: 0.4 + random(),
      speed: 0,
      detour: 0,
    }));
  }
  get alive() {
    return this.apes.filter((a) => a.state !== 'dead');
  }
  set(a, state) {
    a.state = state;
    a.t = 0;
    a.struck = false;
    this.emit(state, a);
  }
  wake() {
    if (this.awake || !this.alive.length) return;
    this.awake = true;
    this.emit('awake', this.alive[0]);
    this.alive.forEach((a, i) => {
      a.front = i < Math.min(APE.frontMax, this.alive.length);
      this.set(a, a.front ? 'chase' : 'hold');
    });
  }
  // 玩家離開這一區：猿人不追，回到原位。
  sleep() {
    this.awake = false;
    for (const a of this.alive) {
      Object.assign(a, { x: a.homeX, z: a.homeZ, front: false, speed: 0 });
      this.set(a, 'idle');
    }
  }

  // kind：slash／heavy／thrust。回傳 { dead, broke, interrupted }。
  hurt(a, damage, kind) {
    const r = { dead: false, broke: false, interrupted: false };
    if (a.state === 'dead') return r;
    this.wake();
    a.hp = Math.max(0, a.hp - damage);
    if (!a.hp) {
      r.dead = true;
      this.set(a, 'dead');
      this.fill();
      return r;
    }
    if (a.state === 'sip' && kind !== 'slash') {
      r.interrupted = true;
      if (kind === 'thrust' && a.gourd) {
        r.broke = true;
        a.gourd = false;
        a.sips = 0;
        this.emit('broke', a);
      }
      this.set(a, 'stagger');
    }
    return r;
  }
  // 前排有空位時，後排狀態最好的一隻上前接手。
  fill() {
    const want = Math.min(APE.frontMax, this.alive.length);
    while (this.alive.filter((a) => a.front).length < want) {
      const next = this.alive.filter((a) => !a.front).sort((p, q) => q.hp / q.max - p.hp / p.max)[0];
      if (!next) break;
      next.front = true;
      if (!['sip', 'stagger'].includes(next.state)) this.set(next, 'roar');
    }
  }
  swap(a) {
    if (a.hp / a.max >= APE.swapBelow || !a.gourd || a.sips < 1) return false;
    const next = this.alive
      .filter((b) => !b.front && b.state === 'hold' && b.hp / b.max > a.hp / a.max)
      .sort((p, q) => q.hp - p.hp)[0];
    if (!next) return false;
    a.front = false;
    this.set(a, 'retreat');
    next.front = true;
    this.set(next, 'roar');
    this.emit('swap', next);
    return true;
  }
  step(a, dx, dz, speed, dt, face = true) {
    const l = Math.hypot(dx, dz);
    if (l < 1e-3) {
      a.speed = 0;
      return;
    }
    let dir = Math.atan2(dx, dz);
    if (a.detour > 0) {
      a.detour -= dt;
      dir += a.side * 1.15;
    }
    const x = a.x,
      z = a.z,
      go = Math.min(speed * dt, l);
    a.x += Math.sin(dir) * go;
    a.z += Math.cos(dir) * go;
    this.move(a);
    const real = Math.hypot(a.x - x, a.z - z);
    if (real < go * 0.45 && a.detour <= 0) {
      a.detour = 0.55;
      a.side = this.random() < 0.5 ? -1 : 1;
    } // 被樹擋住就繞
    a.speed += (real / dt - a.speed) * Math.min(1, dt * 8);
    if (face) this.face(a, dir, dt, 9);
  }
  face(a, dir, dt, rate) {
    a.heading += wrap(dir - a.heading) * Math.min(1, dt * rate);
  }

  // player：{x,z,y,alive}；y 是離地高度。
  update(dt, player) {
    if (!this.awake) {
      for (const a of this.apes) if (a.state === 'idle') a.t += dt;
      if (player.alive && this.alive.some((a) => distance(a, player) < APE.notice)) this.wake();
      return;
    }
    if (!player.alive) return;
    this.turn -= dt;
    for (const a of this.apes) {
      a.t += dt;
      a.wait -= dt;
      const d = distance(a, player),
        rate = a.gourd ? 1 : APE.rage,
        dir = angleTo(a, player),
        move = APE[a.state];
      if (a.state === 'chase') {
        if (this.swap(a)) continue;
        if (d > 2.7) this.step(a, player.x - a.x, player.z - a.z, d > 6 ? APE.run : 4.2, dt);
        else {
          a.speed *= 0.8;
          this.face(a, dir, dt, 7);
        }
        if (d < 3.2 && a.wait <= 0 && this.turn <= 0 && Math.abs(wrap(dir - a.heading)) < 0.6) {
          this.turn = APE.pace / rate;
          this.set(a, this.random() < 0.6 ? 'slam' : 'sweep');
        }
      } else if (a.state === 'slam' || a.state === 'sweep') {
        a.speed = 0;
        if (a.t * rate < move.lock) this.face(a, dir, dt, 5);
        if (!a.struck && a.t * rate >= move.windup) {
          a.struck = true;
          this.emit('strike', a, this.reaches(a, player));
        }
        if (a.t * rate >= move.windup + move.recover) {
          a.wait = (1.1 + this.random() * 1.2) / rate;
          this.set(a, a.front ? 'chase' : 'hold');
        }
      } else if (a.state === 'roar') {
        a.speed = 0;
        this.face(a, dir, dt, 6);
        if (a.t >= APE.roar) this.set(a, 'chase');
      } else if (a.state === 'retreat') {
        this.step(a, a.x - player.x, a.z - player.z, 5.2, dt, false);
        this.face(a, dir, dt, 6);
        if (d >= APE.back - 1 || a.t > 2.6) this.set(a, a.sips > 0 && a.gourd && a.hp < a.max ? 'sip' : 'hold');
      } else if (a.state === 'sip') {
        a.speed = 0;
        this.face(a, dir, dt, 3);
        if (a.t >= APE.sipWindup) {
          if (!a.struck) {
            a.struck = true;
            a.sips--;
            this.emit('gulp', a);
          }
          a.hp = Math.min(a.max, a.hp + ((a.max * APE.sipHeal) / APE.sipTime) * dt);
        }
        if (a.t >= APE.sipWindup + APE.sipTime) this.set(a, a.front ? 'chase' : 'hold');
      } else if (a.state === 'stagger') {
        a.speed = 0;
        if (a.t >= APE.stagger) this.set(a, a.front ? 'chase' : 'hold');
      } else if (a.state === 'hold') {
        if (!a.gourd) {
          a.front = true;
          this.set(a, 'chase');
          continue;
        } // 壺破後狂暴，不再後撤
        this.face(a, dir, dt, 4);
        if (d < 6) this.step(a, a.x - player.x, a.z - player.z, APE.walk, dt, false);
        else if (d > 10) this.step(a, player.x - a.x, player.z - a.z, d > 14 ? APE.run : 4, dt);
        else a.speed *= 0.85;
      }
    }
    const live = this.alive;
    for (let i = 0; i < live.length; i++)
      for (let k = i + 1; k < live.length; k++) {
        // 不疊在一起
        const a = live[i],
          b = live[k],
          d = distance(a, b),
          gap = APE.radius * 2.2;
        if (d < gap && d > 1e-3) {
          const p = (gap - d) / 2 / d;
          a.x += (a.x - b.x) * p;
          a.z += (a.z - b.z) * p;
          b.x -= (a.x - b.x) * p;
          b.z -= (a.z - b.z) * p;
          this.move(a);
          this.move(b);
        }
      }
  }
  // 這一擊打不打得到；打到回傳 { share, knock }。跳起來可以躲過橫掃。
  reaches(a, p) {
    const d = distance(a, p),
      off = wrap(angleTo(a, p) - a.heading);
    if (a.state === 'slam') {
      const m = APE.slam,
        ahead = Math.cos(off) * d,
        side = Math.abs(Math.sin(off) * d);
      return ahead > -0.2 && ahead < m.reach && side < m.half ? { share: m.share[a.level], knock: 0.8 } : null;
    }
    const m = APE.sweep;
    return d < m.reach && Math.abs(off) < (m.angle * Math.PI) / 360 && p.y < 0.9
      ? { share: m.share, knock: m.knock }
      : null;
  }
}

// 每 4 區約 1 群；深處 3 隻，南邊外圍 1 隻。入口與巨樅周邊不出現。入口北邊第一區固定一群，讓玩家一出門就賺得到錢；另有一群在往巨樅的半路。
export function placeApes(grid, random) {
  const n = grid.size,
    out = new Map(),
    row = (a) => Math.floor(a / n),
    quiet = new Set([grid.entrance, grid.goal, ...grid.links(grid.goal)]);
  const pool = Array.from({ length: grid.count }, (_, a) => a).filter((a) => !quiet.has(a));
  for (let i = pool.length - 1; i > 0; i--) {
    const k = Math.floor(random() * (i + 1));
    [pool[i], pool[k]] = [pool[k], pool[i]];
  }
  const onWay = pool.filter((a) => row(a) >= 2 && row(a) <= n - 3 && [2, 3].includes(a % n)).slice(0, 1);
  for (const a of [grid.entrance - n, ...onWay, ...pool]) {
    if (out.size >= Math.round(grid.count / 4)) break;
    if (!out.has(a)) out.set(a, row(a) >= n - 2 ? [48] : [49, 50, 49]);
  }
  return out;
}
