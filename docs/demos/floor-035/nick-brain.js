// 背教者尼可拉斯的行動（純邏輯，可用 node 測試）。血量、前搖、硬直、暈眩照 floors/floor-035/boss.md「戰鬥規格」。
export const NICK = {
  bars: 4,
  bar: 20000,
  total: 80000,
  radius: 1.0,
  walk: 2.4,
  rush: 5.0,
  home: 19, // home：不離開巨樅多遠
  bell: 3,
  fall: 1.0,
  land: 1.3,
  sweep: {
    windup: 1.0,
    active: 0.28,
    recover: 1.0,
    start: 3.7,
    reach: 4.6,
    angle: 210,
    lock: 0.7,
    share: 0.22,
    knock: 2.6,
  },
  bag: { windup: 1.2, fly: 0.8, recover: 0.9, radius: 2.5, share: 0.15, knock: 1.2, mist: 6.5, mistTime: 4 },
  snow: { windup: 1.5, recover: 1.2, radius: 3.0, range: 27, share: 0.15, stun: 1.2, immune: 8 },
  // 傷害占玩家最大血量的比例、攻擊距離與走路速度，規格沒寫，是原型暫定值。
};
export const PHASE_MOVES = { 1: ['sweep'], 2: ['sweep', 'bag'], 3: ['sweep', 'bag', 'snow'] };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Nicholas {
  // tree：巨樅 {x,z,r}；move(foe) 由場景處理碰撞；emit(type, data) 給畫面與聲音。
  constructor({ tree, random = Math.random, move = () => {}, emit = () => {} }) {
    Object.assign(this, {
      tree,
      random,
      move,
      emit,
      x: 0,
      z: 0,
      y: 0,
      heading: 0,
      speed: 0,
      radius: NICK.radius,
      hp: NICK.total,
      max: NICK.total,
      state: 'wait',
      t: 0,
      windup: 1,
      order: 0,
      wait: 0,
      phaseSeen: 1,
      shells: [],
      struck: false,
      chase: 0,
      detour: 0,
      side: 1,
      immune: 0,
    });
  }
  get phase() {
    const k = this.hp / this.max;
    return k > 0.5 ? 1 : k > 0.25 ? 2 : 3;
  }
  get awake() {
    return !['wait', 'bell', 'fall', 'dead', 'gone'].includes(this.state);
  } // 鐘聲與落下時打不到
  get alive() {
    return this.state !== 'dead' && this.state !== 'gone';
  }
  set(state) {
    this.state = state;
    this.t = 0;
    this.struck = false;
    this.windup = NICK[state]?.windup ?? 1;
    this.emit(state);
  }
  // 玩家走近巨樅才敲鐘。
  call(p) {
    if (this.state !== 'wait') return;
    const a = Math.atan2(p.x - this.tree.x, p.z - this.tree.z),
      d = Math.min(12, Math.max(this.tree.r + 4, dist(p, this.tree) * 0.5)),
      off = Math.abs(dist(p, this.tree) - d) < 4 ? 0.8 : 0;
    this.x = this.tree.x + Math.sin(a + off) * d;
    this.z = this.tree.z + Math.cos(a + off) * d;
    this.move(this);
    this.heading = Math.atan2(p.x - this.x, p.z - this.z);
    this.set('bell');
  }
  hurt(damage) {
    if (!this.awake) return { dead: false, immune: true };
    this.hp = Math.max(0, this.hp - damage);
    if (!this.hp) {
      this.shells = [];
      this.speed = 0;
      this.set('dead');
      return { dead: true };
    }
    if (this.phase !== this.phaseSeen) {
      this.phaseSeen = this.phase;
      this.order = this.phase === 2 ? 1 : 2;
      this.emit('phase', this.phase);
    } // 新的一招先亮相
    return { dead: false };
  }
  next(p) {
    const list = PHASE_MOVES[this.phase];
    let m = list[this.order % list.length];
    if (m === 'snow' && dist(p, this.tree) > NICK.snow.range) m = 'bag';
    if (m === 'sweep' && p.stunned) m = list.includes('bag') ? 'bag' : null;
    return m;
  }
  step(x, z, speed, dt) {
    let dir = Math.atan2(x - this.x, z - this.z);
    this.face(dir, dt, 4.5);
    if (this.detour > 0) {
      this.detour -= dt;
      dir += this.side * 1.2;
    }
    const ox = this.x,
      oz = this.z,
      go = Math.min(speed * dt, Math.hypot(x - this.x, z - this.z));
    this.x += Math.sin(dir) * go;
    this.z += Math.cos(dir) * go;
    const h = dist(this, this.tree);
    if (h > NICK.home) {
      this.x = this.tree.x + ((this.x - this.tree.x) / h) * NICK.home;
      this.z = this.tree.z + ((this.z - this.tree.z) / h) * NICK.home;
    }
    this.move(this);
    const real = Math.hypot(this.x - ox, this.z - oz);
    if (go > 1e-4 && real < go * 0.4 && this.detour <= 0) {
      this.detour = 0.8;
      this.side = this.random() < 0.5 ? -1 : 1;
    }
    this.speed += (real / dt - this.speed) * Math.min(1, dt * 7);
  }
  face(dir, dt, rate) {
    this.heading += wrap(dir - this.heading) * Math.min(1, dt * rate);
  }
  rest(p) {
    this.order++;
    this.wait = [0, 0.9, 0.7, 0.5][this.phase] + this.random() * 0.5;
    this.chase = 0;
    this.set('walk');
  }

  // p：{ x, z, y 離地高度, alive, stunned, immune 暈眩免疫中 }
  update(dt, p) {
    this.t += dt;
    const S = this.state,
      dir = Math.atan2(p.x - this.x, p.z - this.z),
      d = dist(this, p),
      M = NICK[S];
    if (S === 'wait' || S === 'dead' || S === 'gone') return;
    if (S === 'bell') {
      if (this.t >= NICK.bell) this.set('fall');
      return;
    }
    if (S === 'fall') {
      if (this.t >= NICK.fall) this.set('land');
      return;
    } // 落地本身沒有傷害
    for (const s of this.shells) {
      s.t += dt;
      if (!s.done && s.t >= s.time) {
        s.done = true;
        const hit = p.alive && dist(s, p) < s.radius && p.y < 1.6;
        this.emit('hit', {
          shell: s,
          hit: hit
            ? {
                share: NICK[s.kind].share,
                knock: NICK[s.kind].knock ?? 0.4,
                from: s,
                stun: s.kind === 'snow' && !p.immune ? NICK.snow.stun : 0,
              }
            : null,
        });
      }
    }
    this.shells = this.shells.filter((s) => !s.done);
    if (S === 'land') {
      this.speed = 0;
      if (this.t >= NICK.land) {
        this.wait = 0.3;
        this.set('walk');
      }
      return;
    }
    if (!p.alive) {
      this.speed *= 0.9;
      return;
    }
    if (S === 'walk') {
      this.wait -= dt;
      this.chase += dt;
      const m = this.next(p);
      if (m === 'snow' && this.wait <= 0) {
        // 先走到巨樅旁邊
        const g = this.tree.r + 1.5,
          a = Math.atan2(this.x - this.tree.x, this.z - this.tree.z),
          h = dist(this, this.tree);
        if (h < g + 0.5 || this.chase > 7) {
          this.heading = Math.atan2(this.tree.x - this.x, this.tree.z - this.z);
          this.speed = 0;
          this.set('snow');
          this.drop(p);
          return;
        }
        return this.step(this.tree.x + Math.sin(a) * g, this.tree.z + Math.cos(a) * g, NICK.rush, dt);
      }
      if (d > NICK.sweep.start - 0.7) this.step(p.x, p.z, d > 7 ? NICK.rush : this.phase > 1 ? 3.2 : NICK.walk, dt);
      else {
        this.speed *= 0.85;
        this.face(dir, dt, 5);
      }
      if (this.wait > 0 || !m) return;
      if (m === 'bag' && Math.abs(wrap(dir - this.heading)) < 0.7) {
        this.speed = 0;
        return this.set('bag');
      }
      if (m === 'sweep' && d < NICK.sweep.start && Math.abs(wrap(dir - this.heading)) < 0.9) {
        this.speed = 0;
        return this.set('sweep');
      }
      return;
    }
    this.speed = 0;
    if (S === 'sweep') {
      if (this.t < M.lock) this.face(dir, dt, 4);
      if (!this.struck && this.t >= M.windup + 0.1) {
        this.struck = true;
        const hit =
          !p.stunned && d < M.reach && Math.abs(wrap(dir - this.heading)) < (M.angle * Math.PI) / 360 && p.y < 1.25;
        this.emit('strike', hit ? { share: M.share, knock: M.knock, from: this } : null);
      }
      if (this.t >= M.windup + M.active + M.recover) this.rest(p);
    } else if (S === 'bag') {
      if (this.t < M.windup) this.face(dir, dt, 5);
      if (!this.struck && this.t >= M.windup) {
        this.struck = true;
        const s = { kind: 'bag', x: p.x, z: p.z, radius: M.radius, t: 0, time: M.fly };
        this.shells.push(s);
        this.emit('throw', s);
      }
      if (this.t >= M.windup + M.recover) this.rest(p);
    } else if (S === 'snow' && this.t >= M.windup + M.recover) this.rest(p);
  }
  // 三塊積雪：一塊落在玩家站的地方，另外兩塊落在旁邊。提示圈 1.5 秒後才落下。
  drop(p) {
    const a = this.random() * 6.28;
    for (let k = 0; k < 3; k++) {
      const q = a + (k - 1) * 1.9,
        r = k ? 5.2 + this.random() * 1.5 : 0,
        s = {
          kind: 'snow',
          x: p.x + Math.sin(q) * r,
          z: p.z + Math.cos(q) * r,
          radius: NICK.snow.radius,
          t: 0,
          time: NICK.snow.windup,
        };
      this.shells.push(s);
      this.emit('ring', s);
    }
  }
}
