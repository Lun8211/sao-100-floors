// 玩家與醉狂猿人的戰鬥：輸入、判定、血量條、碎片。猿人自己的行動在 ape-brain.js，外形在 ape-model.js。
import * as THREE from 'three';
import { createFeel, browserVibrate, hitStop } from '../../shared/feel/feel.js';
import { createSwordTrail } from '../../shared/sword-trail/sword-trail.js';
import { deriveStats, staminaTick, spend } from '../../shared/stats/stats-core.js';
import { ApeGroup, APE, placeApes, distance } from './ape-brain.js';
import { createApe } from './ape-model.js';
import { mulberry32 } from './warp.js';
import { createNicholas } from './nicholas.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)),
  LEVEL = 50;
// 玩家招式。傷害是原型暫定值：一隻約 8 秒，三隻一群約半分鐘。
const MOVES = {
  slash1: {
    clip: 'Slash1',
    time: 0.42,
    hit: 0.17,
    damage: 620,
    kind: 'slash',
    cost: '',
    reach: 2.1,
    arc: 1.15,
    push: 0.7,
  },
  slash2: {
    clip: 'Slash2',
    time: 0.42,
    hit: 0.17,
    damage: 620,
    kind: 'slash',
    cost: '',
    reach: 2.1,
    arc: 1.15,
    push: 0.7,
  },
  slash3: {
    clip: 'Slash3',
    time: 0.6,
    hit: 0.27,
    damage: 980,
    kind: 'heavy',
    cost: 'heavy_attack',
    reach: 2.3,
    arc: 1.25,
    push: 0.9,
  },
  thrust: {
    clip: 'SkillThrust',
    time: 0.58,
    hit: 0.3,
    damage: 1150,
    kind: 'thrust',
    cost: 'skill',
    reach: 2.9,
    arc: 0.45,
    push: 2.8,
  },
};
const EVENT_POWER = 1.3; // 尼可拉斯是 Lv.65–72 的活動 Boss，對他的傷害以 Lv.70 計（倍率是原型暫定）
const THRUST_COOLDOWN = 4,
  POTIONS = 3,
  POTION_HEAL = 0.4;

export async function createFight({ scene, camera, hero, forest, sound, body, patch, ui, toast, guide, mobile }) {
  const rules = await (await fetch(new URL('../../shared/stats/stats-rules.json', import.meta.url))).json(),
    stats = deriveStats({ level: LEVEL, gear: [], statuses: [] }, rules);
  rules.stamina.regen_delay_s = 0.35; // 共用規則是 0.8 秒。試玩時連砍會讓體力見底、按不出閃避，這裡先調短（只改這一頁，不動共用檔）
  const feel = createFeel({ vibrate: mobile ? browserVibrate() : null }),
    fx = createSwordTrail({
      THREE,
      scene,
      camera,
      colors: { kirito: { color: '#5ab8ff', inner: 0.35 } },
      level: mobile ? 'phone' : 'full',
    });
  const views = [0, 1, 2].map(() => {
    const v = createApe({ bark: forest.materials.bark, patch });
    v.group.visible = false;
    scene.add(v.group);
    return v;
  });
  const V = () => new THREE.Vector3(),
    P = body.player,
    hilt = V(),
    tip = V(),
    prev = V(),
    at = V(),
    along = V(),
    out = V(),
    shove = V();
  const freshStamina = () => ({ sp: stats.sp_max, delay: 0, exhausted: false, exhausted_t: 0 });
  let map = new Map(),
    groups = new Map(),
    pending = [],
    grid = null,
    group = null,
    area = -1,
    enabled = true,
    random = Math.random,
    taught = 0,
    lesson = 0;
  const me = {
    daze: 0,
    immune: 0,
    hp: stats.hp_max,
    max: stats.hp_max,
    stamina: freshStamina(),
    potions: POTIONS,
    col: 0,
    kills: 0,
    falls: 0,
    move: null,
    t: 0,
    struck: false,
    combo: 0,
    comboT: 0,
    queued: 0,
    thrustCd: 0,
    dodge: 0,
    iframe: 0,
    stun: 0,
    drink: 0,
    down: 0,
    calmT: 0,
    freeze: 0,
    slosh: 0,
    sprinting: false,
  };

  // ── 碎片：壺破掉、猿人倒下後化成多邊形 ──
  const SHARDS = 96,
    tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.62, 0, -0.5, -0.4, 0.05, 0.55, -0.3, -0.05], 3));
  tri.computeVertexNormals();
  const shardMesh = new THREE.InstancedMesh(
      tri,
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }),
      SHARDS,
    ),
    shards = Array.from({ length: SHARDS }, () => ({ life: 0, p: V(), v: V(), r: new THREE.Euler(), s: 0, fall: 0 })),
    M = new THREE.Matrix4(),
    Q = new THREE.Quaternion(),
    S = V(),
    tint = new THREE.Color();
  let shardAt = 0;
  shardMesh.frustumCulled = false;
  for (let i = 0; i < SHARDS; i++) {
    shardMesh.setMatrixAt(i, M.makeScale(0, 0, 0));
    shardMesh.setColorAt(i, tint.set('#fff'));
  }
  scene.add(shardMesh);
  function burst(x, y, z, count, spread, color, size, fall) {
    for (let i = 0; i < count; i++) {
      const k = shardAt++ % SHARDS,
        s = shards[k];
      s.life = 0.7 + Math.random() * 0.6;
      s.p.set(
        x + (Math.random() - 0.5) * spread,
        y + (Math.random() - 0.5) * spread,
        z + (Math.random() - 0.5) * spread,
      );
      s.v.set(Math.random() - 0.5, Math.random() * 0.9, Math.random() - 0.5).multiplyScalar(fall ? 5 : 2.4);
      s.s = size * (0.5 + Math.random());
      s.fall = fall;
      s.r.set(Math.random() * 6, Math.random() * 6, 0);
      shardMesh.setColorAt(k, tint.set(color).multiplyScalar(0.7 + Math.random() * 0.6));
    }
    shardMesh.instanceColor.needsUpdate = true;
  }
  function moveShards(dt) {
    shards.forEach((s, i) => {
      if (s.life <= 0) return;
      s.life -= dt;
      s.v.y -= s.fall * dt;
      s.p.addScaledVector(s.v, dt);
      s.r.x += dt * 4;
      s.r.y += dt * 3;
      shardMesh.setMatrixAt(
        i,
        M.compose(s.p, Q.setFromEuler(s.r), S.setScalar(Math.max(0, s.s * Math.min(1, s.life * 2.5)))),
      );
    });
    shardMesh.instanceMatrix.needsUpdate = true;
  }

  // ── 畫面上的血條與數字 ──
  const bars = views.map(() => {
    const e = document.createElement('div');
    e.className = 'foe';
    e.hidden = true;
    e.innerHTML = '<span></span><i></i><em></em>';
    ui.foes.append(e);
    return e;
  });
  const numbers = Array.from({ length: 10 }, () => {
    const e = document.createElement('div');
    e.className = 'hitnum';
    ui.foes.append(e);
    return { e, life: 0, p: V() };
  });
  let numberAt = 0;
  function number(p, text, cls = '') {
    const n = numbers[numberAt++ % numbers.length];
    n.life = 0.8;
    n.p.copy(p);
    n.e.textContent = text;
    n.e.className = 'hitnum ' + cls;
  }
  const project = (p, e) => {
    out.copy(p).project(camera);
    const on = out.z < 1 && Math.abs(out.x) < 1.1;
    e.style.transform = `translate(${(((out.x + 1) / 2) * innerWidth).toFixed(1)}px,${(((1 - out.y) / 2) * innerHeight).toFixed(1)}px) translate(-50%,-100%)`;
    return on;
  };
  const pan = (a) => {
    const l = Math.hypot(a.x - P.x, a.z - P.z) || 1,
      y = body.yaw();
    return (((a.x - P.x) * Math.cos(y) - (a.z - P.z) * Math.sin(y)) / l) * 0.8;
  };
  const near = (a, far = 26) => Math.max(0, 1 - distance(a, P) / far) ** 1.4;

  // ── 猿人事件：聲音先於動作 ──
  function emit(type, a, data) {
    const g = near(a, 40),
      side = pan(a);
    if (type === 'awake') {
      sound.roar(1, side);
      if (taught < 1) {
        taught = 1;
        lesson = 16;
        guide('醉狂猿人。左鍵連砍，右鍵閃開，Z 喝藥水。牠把棒子舉高時往旁邊閃；仰頭喝酒時按 E 突刺，可以打斷牠回血。');
      }
    }
    if (type === 'slam') sound.windup(g, side);
    if (type === 'sweep') sound.scrape(g, side);
    if (type === 'roar') sound.roar(g * 0.8, side);
    if (type === 'sip') sound.slosh(g, side, 6, true);
    if (type === 'gulp') {
      sound.gulp(g, side);
      if (!a.sips) setTimeout(() => sound.empty(g, side), 2800);
    }
    if (type === 'broke') {
      views[a.id].jug.getWorldPosition(at);
      burst(at.x, at.y, at.z, 16, 0.25, '#b8733a', 0.12, 12);
      sound.shatter(1, side);
      toast('打碎葫蘆壺。牠不能再回血，但會變得更兇。', 3.5);
    }
    if (type === 'strike') {
      sound.whoosh(g, side);
      if (a.state === 'slam') {
        sound.thud(g, side);
        if (distance(a, P) < 9) feel.emit('slam');
      }
      if (data) hurtMe(a, data);
    }
    if (type === 'dead') {
      a.gone = 0;
      me.kills++;
      sound.fall(g, side);
      const pay = 260 + Math.floor(random() * 121);
      me.col += pay;
      number(at.set(a.x, forest.area.height(a.x, a.z) + 2.3, a.z), `+${pay} Col`, 'coin');
    } // 掉落 260 到 380 Col，照 monsters.md
  }
  function hurtMe(a, { share, knock, stun = 0 }) {
    if (me.iframe > 0 || me.down > 0) {
      if (me.dodge > 0) number(at.set(P.x, P.y + 2, P.z), '閃過', 'good');
      return;
    }
    const damage = Math.round(share * me.max);
    me.hp = Math.max(0, me.hp - damage);
    me.move = null;
    me.drink = 0;
    me.queued = 0;
    me.iframe = 0.7;
    me.stun = 0.42;
    feel.emit('hurt');
    sound.hurt();
    ui.hurt();
    number(at.set(P.x, P.y + 2, P.z), `-${damage.toLocaleString()}`, 'bad');
    const l = Math.hypot(P.x - a.x, P.z - a.z) || 1;
    shove.set((P.x - a.x) / l, 0, (P.z - a.z) / l).multiplyScalar(knock * 5);
    if (!me.hp) {
      me.down = 2.6;
      me.falls++;
      hero.playAction('LowHpKneel', { holdSeconds: 2 });
      toast('你倒下了。', 2.4);
    } else if (stun) {
      me.daze = me.stun = stun;
      me.immune = stun + 8;
      hero.playAction('LowHpKneel', { holdSeconds: stun * 0.6 });
      number(at.set(P.x, P.y + 2.5, P.z), '暈眩', 'bad');
    } else hero.playAction('HitStagger', { fadeIn: 0.05 });
  }

  const boss = createNicholas({ scene, forest, sound, P, me, hurtMe, near, pan, feel, burst, ui, toast, guide, patch });
  let event = false;
  const foes = () => (boss.fighting ? boss.foes : group?.alive || []),
    size = (a) => a.radius ?? APE.radius;

  // ── 場上有哪些猿人 ──
  function show(a) {
    boss.show(event && !!grid && a === grid.goal);
    group?.sleep();
    area = a;
    group = null;
    views.forEach((v) => {
      v.group.visible = false;
    });
    me.freeze = 0;
    if (!enabled || !map.has(a)) return;
    group = groups.get(a);
    if (!group) {
      const levels = map.get(a),
        around = random() * 6.28;
      group = new ApeGroup(
        levels.map((level, i) => {
          const p = V().set(
            Math.cos(around) * 7 + Math.cos(i * 2.1) * 2.6 * (levels.length > 1),
            0,
            Math.sin(around) * 7 + Math.sin(i * 2.1) * 2.6 * (levels.length > 1),
          );
          keepOut(p);
          return { x: p.x, z: p.z, level };
        }),
        { random, emit, move: keepOut },
      );
      groups.set(a, group);
    }
    group.apes.forEach((o, i) => {
      views[i].group.visible = o.state !== 'dead';
    });
  }
  // 猿人不穿樹、不踏出這一區
  function keepOut(p) {
    const lim = 27;
    p.x = Math.max(-lim, Math.min(lim, p.x));
    p.z = Math.max(-lim, Math.min(lim, p.z));
    at.set(p.x, forest.area.height(p.x, p.z), p.z);
    for (let i = 0; i < 2; i++) forest.resolve(at, APE.radius * 0.8);
    p.x = Math.max(-lim, Math.min(lim, at.x));
    p.z = Math.max(-lim, Math.min(lim, at.z));
  }

  // ── 玩家動作 ──
  const busy = () => me.move || me.dodge > 0 || me.stun > 0 || me.drink > 0 || me.down > 0;
  const threat = () => boss.busy || (!!group?.awake && group.alive.length > 0);
  const pay = (cost) => {
    if (!cost) return true;
    const r = spend(me.stamina, cost, stats, rules, { in_combat: threat() });
    if (r.ok) me.stamina = r.state;
    else toast('體力不夠，停手一下就會回。', 1.2);
    return r.ok;
  };
  function start(name) {
    const m = MOVES[name];
    if (!pay(m.cost)) return;
    hero.setForm('combat', { animate: false });
    me.calmT = 3;
    me.move = m;
    me.t = 0;
    me.struck = false;
    // 面向視角前方最近的猿人
    let best = null,
      score = 9;
    for (const a of foes()) {
      const d = distance(a, P),
        off = Math.abs(wrap(Math.atan2(a.x - P.x, a.z - P.z) - (body.yaw() + Math.PI)));
      if (d < 6 && off < 1.5 && d + off * 2 < score) {
        score = d + off * 2;
        best = a;
      }
    }
    body.heading = best ? Math.atan2(best.x - P.x, best.z - P.z) : body.yaw() + Math.PI;
    me.gap = best ? distance(best, P) - size(best) - 0.75 : 9;
    hero.playAction(m.clip, { duration: m.time, fadeIn: 0.05 });
    prev.set(0, 0, 0);
    sound.swing(m.kind !== 'slash');
  }
  function attack() {
    if (me.down > 0 || me.stun > 0 || me.dodge > 0 || me.drink > 0) return;
    if (me.move) {
      me.queued = 0.35;
      return;
    }
    if (me.comboT <= 0) me.combo = 0;
    start(['slash1', 'slash2', 'slash3'][me.combo]);
    me.combo = (me.combo + 1) % 3;
  }
  function thrust() {
    if (busy() && !me.move) return;
    if (me.thrustCd > 0) return;
    if (me.move && !me.struck) return;
    start('thrust');
    if (me.move === MOVES.thrust) {
      me.thrustCd = THRUST_COOLDOWN;
      me.combo = 0;
    }
  }
  function dodge(dir) {
    if (me.down > 0 || me.stun > 0.12 || me.dodge > 0 || !pay(dir ? 'dodge' : 'backstep')) return;
    me.move = null;
    me.queued = 0;
    me.drink = 0;
    me.dodge = 0.42;
    me.iframe = Math.max(me.iframe, stats.iframe_s);
    along.copy(dir || along.set(-Math.sin(body.heading), 0, -Math.cos(body.heading))).normalize();
    me.dash = { x: along.x, z: along.z, speed: (dir ? 10 : 7.5) * stats.roll_distance_mult };
    if (dir) body.heading = Math.atan2(dir.x, dir.z);
    hero.playAction(dir ? 'DodgeForward' : 'DodgeBackstep', { fadeIn: 0.04 });
    sound.swing(false);
  }
  function drink() {
    if (busy()) return;
    if (!me.potions) return toast('藥水喝完了。', 1.5);
    if (me.hp >= me.max) return toast('血還是滿的。', 1.5);
    me.drink = 0.83;
    hero.playAction('DrinkPotion');
    sound.potion();
  }

  function land() {
    const m = me.move;
    let hits = 0,
      big = false;
    me.struck = true;
    for (const a of foes()) {
      const d = distance(a, P) - size(a),
        off = Math.abs(wrap(Math.atan2(a.x - P.x, a.z - P.z) - body.heading));
      if (d > m.reach || (off > m.arc && d > 0.25) || P.y - forest.area.height(a.x, a.z) > 2.2) continue;
      const isBoss = a === boss.brain,
        damage = Math.round(m.damage * (0.93 + random() * 0.14) * (isBoss ? EVENT_POWER : 1)),
        r = isBoss ? boss.hurt(damage) : group.hurt(a, damage, m.kind);
      hits++;
      big ||= m.kind !== 'slash' || r.dead;
      if (!isBoss) views[a.id].hit();
      const l = Math.hypot(a.x - P.x, a.z - P.z) || 1;
      at.set(a.x - ((a.x - P.x) / l) * 0.7, P.y + 1.35, a.z - ((a.z - P.z) / l) * 0.7);
      hero.getBladeWorldSegment('right', hilt, tip);
      along.copy(tip).sub(hilt).normalize();
      fx.mark(at, along, m.kind !== 'slash', 'kirito', out.set((P.x - a.x) / l, 0.2, (P.z - a.z) / l));
      number(at.setY(at.y + 0.6), damage.toLocaleString(), m.kind === 'slash' ? '' : 'big');
      if (r.interrupted) number(at.setY(at.y + 0.5), r.broke ? '壺碎了' : '打斷', 'good');
    }
    if (m.kind === 'thrust' && hero.getBladeWorldSegment('right', hilt, tip)) fx.thrust(hilt, tip, 'kirito', false);
    if (hits) {
      sound.hit(big);
      feel.landed({ heavy: big });
      const f = hitStop({ base: 3, heavy: big }) / 60;
      me.freeze = f;
    }
  }

  return {
    me,
    boss,
    setEvent(on) {
      event = on;
    },
    feel,
    attack,
    thrust,
    dodge,
    drink,
    threat,
    stats,
    get group() {
      return group;
    },
    get map() {
      return map;
    },
    views,
    // 這一幀玩家還能自由走多快（0 到 1），以及能不能快跑、跳
    get control() {
      return me.down > 0 || me.stun > 0 || me.dodge > 0 ? 0 : me.move ? 0.12 : me.drink > 0 ? 0.4 : 1;
    },
    get turning() {
      return !me.move && !me.dodge;
    },
    get canSprint() {
      return !me.stamina.exhausted;
    },
    jump() {
      return !busy() && (!threat() || pay('jump'));
    },
    reset(g, seed, on) {
      grid = g;
      boss.reset();
      me.daze = me.immune = 0;
      random = mulberry32(seed ^ 0x35a9e);
      map = placeApes(g, random);
      groups = new Map();
      pending = [];
      enabled = on;
      area = -1;
      group = null;
      lesson = 0;
      Object.assign(me, {
        hp: me.max,
        stamina: freshStamina(),
        potions: POTIONS,
        col: 0,
        kills: 0,
        falls: 0,
        move: null,
        dodge: 0,
        iframe: 0,
        stun: 0,
        drink: 0,
        down: 0,
        thrustCd: 0,
        calmT: 0,
        freeze: 0,
        combo: 0,
      });
      shove.set(0, 0, 0);
      hero.setForm('relaxed', { animate: false });
      views.forEach((v) => {
        v.group.visible = false;
      });
      fx.clear();
    },
    skipLesson() {
      boss.skipHint();
      if (lesson > 0) {
        lesson = 0;
        guide('');
      }
    },
    show,
    // 回傳 true 表示倒下時間到，要送回入口。
    update(dt, { sprinting, resolve }) {
      if (me.freeze > 0) {
        me.freeze -= dt;
        dt *= 0.06;
      }
      for (const k of ['daze', 'immune', 'stun', 'iframe', 'dodge', 'comboT', 'thrustCd', 'queued', 'calmT'])
        me[k] = Math.max(0, me[k] - dt);
      if (lesson > 0) {
        lesson -= dt;
        if (lesson <= 0 || (group && !group.alive.length)) {
          lesson = 0;
          guide('');
        }
      }
      me.stamina = staminaTick(me.stamina, dt, { sprinting, in_combat: threat() }, stats, rules);
      if (me.dodge > 0) {
        const k = me.dash.speed * Math.min(1, me.dodge * 5) * dt;
        P.x += me.dash.x * k;
        P.z += me.dash.z * k;
      }
      if (shove.lengthSq() > 0.01) {
        P.addScaledVector(shove, dt);
        shove.multiplyScalar(Math.exp(-dt * 6));
        P.x = Math.max(-29, Math.min(29, P.x));
        P.z = Math.max(-29, Math.min(29, P.z));
      } // 被打飛也不會飛出這一區
      if (me.move) {
        const m = me.move;
        me.t += dt;
        if (me.t < m.hit) {
          const go = Math.min((m.push / m.hit) * dt, Math.max(0, me.gap));
          me.gap -= go;
          P.x += Math.sin(body.heading) * go;
          P.z += Math.cos(body.heading) * go;
        }
        if (!me.struck && me.t >= m.hit) land();
        if (me.t >= m.time) {
          me.move = null;
          me.comboT = 0.5;
          if (me.queued > 0) {
            me.queued = 0;
            attack();
          }
        }
      }
      if (me.drink > 0) {
        me.drink -= dt;
        if (me.drink <= 0) {
          me.potions--;
          const h = Math.round(Math.min(me.max - me.hp, me.max * POTION_HEAL));
          me.hp += h;
          number(at.set(P.x, P.y + 2, P.z), `+${h.toLocaleString()}`, 'good');
        }
      }
      boss.update(dt);
      for (const a of boss.foes) {
        const d = distance(a, P),
          gap = a.radius + 0.4;
        if (d < gap && d > 1e-3) {
          P.x += ((P.x - a.x) / d) * (gap - d);
          P.z += ((P.z - a.z) / d) * (gap - d);
        }
      }
      if (group) {
        group.update(dt, { x: P.x, z: P.z, y: P.y - forest.area.height(P.x, P.z), alive: me.down <= 0 });
        for (const a of group.alive) {
          const d = distance(a, P),
            gap = APE.radius + 0.4;
          if (d < gap && d > 1e-3) {
            P.x += ((P.x - a.x) / d) * (gap - d);
            P.z += ((P.z - a.z) / d) * (gap - d);
          }
        }
        // 壺聲先於身影：越近越大聲、越密
        me.slosh -= dt;
        if (me.slosh <= 0 && group.alive.length) {
          const a = group.alive.reduce((x, y) => (distance(x, P) < distance(y, P) ? x : y)),
            d = distance(a, P);
          if (a.gourd) sound.slosh(0.12 + near(a, 45) * 0.9, pan(a), 2);
          me.slosh = 0.5 + d * 0.055 + Math.random() * 0.4;
        }
        group.apes.forEach((a, i) => {
          const v = views[i];
          if (!v.group.visible) return;
          v.group.position.set(a.x, forest.area.height(a.x, a.z), a.z);
          v.group.rotation.y = a.heading;
          v.animate(dt, a);
          if (a.state === 'dead') {
            a.gone += dt;
            if (a.gone > 1.5) {
              v.group.visible = false;
              const y = v.group.position.y + 0.6;
              burst(a.x + Math.sin(a.heading), y, a.z + Math.cos(a.heading), 34, 1.9, '#a9dcff', 0.2, -1.2);
              sound.shatter(0.5, 0);
            }
          }
        });
        if (!group.alive.length && map.has(area)) {
          pending.push({ time: 480 + random() * 240, levels: map.get(area) });
          map.delete(area);
          groups.delete(area);
          ui.cleared(pending.at(-1).levels.length);
        }
      }
      for (const p of pending) p.time -= dt;
      if (pending[0]?.time <= 0) {
        const free = Array.from({ length: grid.count }, (_, a) => a).filter(
          (a) =>
            a !== area && !map.has(a) && a !== grid.entrance && a !== grid.goal && !grid.links(grid.goal).includes(a),
        );
        map.set(free[Math.floor(random() * free.length)], pending.shift().levels);
      } // 8 到 12 分鐘後在別區重生
      if (me.move || me.dodge > 0 || shove.lengthSq() > 0.01) resolve();
      if (threat()) me.calmT = 3;
      const form = hero.getState().form;
      if (me.calmT > 0 && form === 'relaxed' && !busy()) hero.setForm('combat');
      else if (me.calmT <= 0 && form === 'combat' && !busy()) hero.setForm('relaxed');
      if (me.down > 0) {
        me.down -= dt;
        if (me.down <= 0) {
          me.down = 0;
          me.hp = me.max;
          me.stamina = freshStamina();
          me.calmT = 0;
          hero.setForm('relaxed', { animate: false });
          return true;
        }
      }
      return false;
    },
    // 角色姿勢更新之後才取劍的位置
    draw(dt) {
      const m = me.move;
      if (m && me.t > m.hit - 0.12 && me.t < m.hit + 0.14 && hero.getBladeWorldSegment('right', hilt, tip))
        fx.sample(hilt, tip, 'kirito', { hand: 0 });
      else fx.end(0);
      fx.update(me.freeze > 0 ? dt * 0.2 : dt);
      moveShards(dt);
      boss.draw(me.freeze > 0 ? dt * 0.06 : dt);
      const v = feel.step(dt, false);
      camera.position.x += v.x;
      camera.position.y += v.y;
      camera.position.z += v.z;
      camera.rotation.z += v.roll;
      camera.updateMatrixWorld();
      bars.forEach((e, i) => {
        const a = group?.apes[i],
          on =
            a &&
            group.awake &&
            a.state !== 'dead' &&
            distance(a, P) < 24 &&
            project(at.set(a.x, forest.area.height(a.x, a.z) + 2.95, a.z), e);
        e.hidden = !on;
        if (!on) return;
        e.children[0].textContent = `醉狂猿人 Drunk Ape　Lv.${a.level}`;
        e.children[1].style.setProperty('--hp', a.hp / a.max);
        e.children[2].textContent = a.state === 'sip' ? '喝酒回血中' : !a.gourd ? '壺碎了・狂暴' : '';
      });
      for (const n of numbers) {
        n.life -= dt;
        n.p.y += dt * 0.9;
        n.e.style.opacity = n.life > 0 && project(n.p, n.e) ? Math.min(1, n.life * 3) : 0;
      }
      ui.vitals(me, stats);
    },
  };
}
