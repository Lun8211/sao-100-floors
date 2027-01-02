// 孤塔和圓廳守層戰的聲音與反饋：配重橋、鐵閘、頭目每一擊、銅楔、隊友，還有打完以後的收場。clash.js 呼叫。
import { T } from './kit.js';
import { D5, after, forms, slots } from './crown-plan.js';
import { lines } from './spire-words.js';
import { facing, spireAt } from './spire-plan.js';
import { cast as pit } from './crater-scene.js';
import { arms, draw, glance, shed } from './seraph-plan.js';
import { field, heightAt as pitAt } from './crater-plan.js';

const { min, max } = Math;
const UP = new T.Vector3(0, 1, 0);
// 尺八三聲：高音往下落，停在還沒吹完的地方。
const flute = [440, 369.99, 293.66];
// 七秒從第三聲落定算起。
const SETTLE = 1.2;
export const farewell = after.flute.at(-1) + SETTLE + after.hush;

export function createCrownCues({ duel, foes, gauge, feel, ring, halt, rumble, act, at, deed }) {
  const { arena, keep } = foes,
    raid = duel.raid,
    say = (key) => lines[key] && gauge.voice(...lines[key]),
    tower = (id) => forms.includes(id),
    // 只在牠還活著、人也站著的時候響。
    later = (ms, fn) => setTimeout(() => !duel.hero.dead && fn(), ms);
  let first = new Set(),
    end = null,
    // 等鏡頭抬頭才斷的那一道箍。
    hoop = null;
  const STONE = [[0.09, 0.09, 0.1], [0.4, 0.41, 0.42], [0.16, 0.16, 0.18]],
    GOLD = [[3, 1.9, 0.5], [2.4, 1, 0.2], [2.2, 2.4, 3.2]],
    FROST = [[0.9, 1.05, 1.15], [0.6, 0.78, 0.9], [1.2, 1.3, 1.35]],
    spread = () => (Math.random() - 0.5) * 2,
    // 某一根柱子頂上的位置。
    onCell = (k) => spireAt(field.u[k], field.v[k], 284 + pitAt(field.u[k], field.v[k])),
    cellTop = (k, up) => {
      const p = spireAt(field.u[k], field.v[k], 284 + field.base[k] + field.lift[k] + up);
      return new T.Vector3(p.x, p.y, p.z);
    };
  // 巨劍脫落一層：銅箍先繃響，斷開，劍一把把扎進岩階。時間和 seraph-scene.js 的畫面對得上。
  function unhoop(layer, run = later) {
    ring('guard', { pitch: 0.5, gain: 1.2 });
    run(shed.crack * 1000, () => (ring('broken', { pitch: 0.55, gain: 1.6 }), ring('bell', { pitch: 0.3, gain: 1.3 }), feel.emit('slam')));
    for (const a of arms.filter((o) => o.layer === layer))
      run((shed.crack + shed.gap * a.order + shed.air) * 1000, () => {
        const p = spireAt(a.rest.u, a.rest.v, 284),
          y = 284 + a.rest.y - a.long + 4.4;
        ring('thud', { pitch: 0.42 + 0.04 * a.order, gain: 1.2 });
        ring('draw', { pitch: 0.5 + 0.05 * a.i, gain: 0.6 });
        feel.emit('hurt');
        foes.shards.chips(new T.Vector3(p.x, y + 0.6, p.z), UP, 16, STONE, 5);
        for (let k = 0; k < 5; k++) foes.embers.puff(p.x + spread() * 1.6, y + 0.3, p.z + spread() * 1.6, 1.3, 2, { vy: 1, grow: 2.6, tone: 0.3 });
      });
  }
  const once = (key) => !first.has(key) && !!first.add(key);
  const show = {
    // ---- 三座橋 ----
    weigh({ id }) {
      ring('guard', { pitch: 0.7, gain: 0.9 });
      rumble.steam(0);
      gauge.hint(id === 'bridge2' ? 'weigh2' : 'weigh');
      ring('charge', { pitch: 0.5, gain: 0.8 });
    },
    rattle: ({ n }) => ring('guard', { pitch: 1.7 + 0.2 * n, gain: 0.45 }),
    sweep({ id, low }) {
      if (low < 2) (keep.thud(id), ring('thud', { pitch: 0.55, gain: 1.7 }), feel.emit('slam'));
      ring('swing', { pitch: low < 2 ? 0.42 : 0.56, gain: 1.6 });
    },
    slipped: () => gauge.word('slipped'),
    lull3: () => gauge.hint('lull'),
    reset3: () => ring('guard', { pitch: 0.6, gain: 0.5 }),
    unshield({ x, z }) {
      keep.spark({ x, z }, at().y);
      ring('broken', { pitch: 0.8, gain: 1.1 });
      gauge.word('shieldoff');
    },
    clipped: () => (ring('crack', { pitch: 1.1, gain: 1.2 }), gauge.word('clipped')),
    count({ n }) {
      ring('tell', { pitch: 0.8 + 0.12 * (3 - n), gain: 1 });
      if (n === 3) gauge.hint('count');
      gauge.count(n);
    },
    stamp: () => (ring('thud', { pitch: 1, gain: 1 }), gauge.count(0)),
    missed: () => (gauge.count(null), ring('denied'), gauge.hint('missed')),
    resonant({ tight }) {
      gauge.count(null);
      rumble.toll(293.66);
      ring('thud', { pitch: 0.7, gain: 1.5 });
      feel.emit(tight ? 'last' : 'slam');
      halt({ heavy: true, base: tight ? 6 : 3 });
      tight ? gauge.word('resonant') : gauge.hint('grille');
    },
    goldfall: () => (ring('crystal', { pitch: 0.8 }), setTimeout(() => gauge.hint('gildfall'), 1500)),
    hoist: () => (ring('guard', { pitch: 0.55, gain: 0.6 }), gauge.hint('hoist')),
    cranked: () => (ring('thud', { pitch: 0.6, gain: 1.4 }), feel.emit('slam'), gauge.hint('jammed')),
    grille: ({ open }) => (ring(open ? 'bell' : 'thud', { pitch: open ? 0.4 : 0.7, gain: 1.2 }), open || feel.emit('slam')),
    // ---- 進場、換形態 ----
    muster() {
      first = new Set();
      ring('draw', { pitch: 0.8, gain: 1.2 });
      later(1600, () => say('muster'));
    },
    molt({ id }) {
      gauge.gloom(false);
      halt({ heavy: true, base: 12 });
      feel.emit('last');
      ring('crack', { pitch: 0.6, gain: 1.5 });
      rumble.duck(0.5);
      later(520, () => (ring('shatter', { pitch: 0.7, gain: 1.2 }), ring('thud', { pitch: 0.6, gain: 1.4 })));
      later(1100, () => say(id === 'gorgon' ? 'egg1' : 'egg2'));
      hoop = id === 'gorgon' ? 0 : 1;
      // 瑟拉菲娜碎開時落下一片銀羽。
      if (id === 'seraphina') deed('feather', id);
    },
    hatch() {},
    heartbeat({ n }) {
      rumble.beat(0.7 + 0.15 * n);
      feel.emit('hurt');
    },
    chore({ kind, by }) {
      ring(kind === 'shard' ? 'bell' : kind === 'slag' ? 'crack' : 'guard', { pitch: { slag: 1.3, shard: 1.3, scour: 1.1, preset: 0.8, gilt: 1.8 }[kind], gain: 0.9 });
      if (kind === 'preset') gauge.word('half');
      if (!by) feel.emit('guard');
    },
    tend({ kind }) {
      if (kind === 'crank') {
        for (let k = 0; k < 6; k++) setTimeout(() => duel.hero.act?.task?.kind === 'crank' && (act('GroundSlam', { duration: 0.85 }), ring('guard', { pitch: 0.6 + 0.05 * k, gain: 0.7 })), k * 960);
        return;
      }
      act(kind === 'shard' ? 'UseCrystal' : 'GroundSlam', { duration: kind === 'drive' ? 0.8 : 0.9 });
      ring('pick', { pitch: 0.7 });
      // 刮渣和插翼片要好幾下。
      if (kind !== 'slag' && kind !== 'gilt') for (const ms of [700, 1400, 2100]) setTimeout(() => duel.hero.act?.kind === 'tend' && (act('GroundSlam', { duration: 0.7 }), ring('guard', { pitch: 1.3, gain: 0.6 })), ms);
    },
    // ---- 天坑 ----
    // 柱子要動以前先抖出一線塵，低頻一路升上來。
    stir({ down, up, time }) {
      ring('charge', { pitch: 0.4, gain: 1.1 });
      rumble.quake(time, 0.5);
      if (once('stir')) gauge.hint('stir');
      const list = [...down, ...up];
      for (let k = 0; k < 40; k++) {
        const c = list[(Math.random() * list.length) | 0],
          p = onCell(c);
        later(Math.random() * time * 1000, () => foes.embers.puff(p.x + spread(), p.y + 0.05, p.z + spread(), 0.35, 0.8, { vy: 0.7, grow: 2, tone: 0.2 }));
      }
    },
    terrace({ x, z, r, time }) {
      rumble.quake(time, 1);
      ring('thud', { pitch: 0.42, gain: 1.7 });
      later(time * 1000, () => (ring('thud', { pitch: 0.6, gain: 1.1 }), feel.emit('slam')));
      feel.emit('last');
      const y = at().y;
      for (let k = 0; k < 26; k++) {
        const a = Math.random() * 6.28,
          q = r * (0.5 + 0.5 * Math.random());
        foes.embers.puff(x + Math.sin(a) * q, y + 0.2, z + Math.cos(a) * q, 0.9, 1.5, { vy: 0.8, grow: 2.4, tone: 0.2 });
      }
    },
    hewn({ list, way }) {
      ring('crack', { pitch: 1.3, gain: 1.4 });
      ring('shatter', { pitch: 0.8, gain: 1 });
      halt({ heavy: true, base: 6 });
      gauge.word('hewn');
      if (once('hewn')) gauge.hint('hewn');
      const out = new T.Vector3(Math.sin(facing(way)), 0.4, Math.cos(facing(way)));
      for (const k of list) foes.shards.chips(cellTop(k, 1), out, 5, STONE, 3.4);
    },
    slide(e) {
      pit('slide', e);
      rumble.quake(1.2, 0.9);
      later(520, () => (ring('thud', { pitch: 0.5, gain: 1.8 }), feel.emit('last')));
      later(1100, () => ring('crack', { pitch: 0.5, gain: 1.1 }));
      for (const [i, k] of e.list.entries())
        later(500 + 60 * i, () => {
          const p = cellTop(k, 0.3),
            far = 1 + e.heights[i] * 0.7;
          for (let q = 0; q < 4; q++) foes.embers.puff(p.x + spread() * 2, p.y, p.z + spread() * 2, 1.1, 1.8, { vy: 0.6, grow: 2.6, tone: 0.25 });
          foes.shards.chips(p, UP, far > 3 ? 9 : 5, STONE, 3);
        });
    },
    crushed_foe({ id, n }) {
      ring('hit', { pitch: 0.55, gain: 1.6 });
      foes.shards.chips(foes.heart(id), UP, 10 + 5 * n, STONE, 3);
    },
    scatter(p) {
      ring('shatter', { pitch: 0.45, gain: 1.6 });
      rumble.quake(1.6, 0.8);
      for (let k = 0; k < 4; k++) foes.shards.chips(new T.Vector3(p.x, p.y + 1 + k * 1.3, p.z), UP, 26, STONE, 4.5);
      for (let k = 0; k < 24; k++) foes.embers.puff(p.x + spread() * 3, p.y + 3 * Math.random(), p.z + spread() * 3, 1.3, 2.2, { vy: 0.7, grow: 2.4, tone: 0.3 });
    },
    strain_organ({ id, x, y, z }) {
      ring(id === 'metal' ? 'bell' : 'shatter', { pitch: id === 'metal' ? 0.4 : 0.9, gain: 1.1 });
      foes.shards.chips(new T.Vector3(x, y + 1.6, z), UP, 18, id === 'metal' ? GOLD : FROST, 3.4);
    },
    attract({ area, time }) {
      gauge.hint('attract');
      ring('charge', { pitch: 1.6, gain: 1.3 });
      for (let k = 0; k < 7; k++) later(k * k * 48, () => ring('guard', { pitch: 1.6 + 0.12 * k, gain: 0.35 + 0.08 * k }));
      foes.ward(area, time);
    },
    thunder(e) {
      pit('thunder', e);
      rumble.duck(0.25);
      rumble.crackle();
      gauge.blink();
      gauge.word('thunderstruck');
      halt({ heavy: true, base: 12 });
      feel.emit('last');
      ring('shatter', { pitch: 0.5, gain: 1.7 });
      later(90, () => ring('thud', { pitch: 0.35, gain: 2 }));
      foes.shards.chips(new T.Vector3(e.x, e.y + 0.6, e.z), UP, 60, GOLD, 6);
      foes.embers.slam(e.x, e.z, e.area.radius, true, 0.7);
      rumble.steam(0.35);
      later(1500, () => gauge.hint('molten'));
    },
    gilded_slag: () => (rumble.steam(0), ring('bell', { pitch: 0.9, gain: 1 }), gauge.hint('gilt')),
    gilt: () => (ring('crystal', { pitch: 1.2 }), gauge.word('gilded')),
    cracked: () => (ring('shatter', { pitch: 0.55, gain: 1.5 }), rumble.steam(0.25), gauge.hint('cracked')),
    timber({ line, time }) {
      gauge.hint('timber');
      ring('crack', { pitch: 0.4, gain: 1.8 });
      rumble.quake(time, 0.8);
      later(time * 1000 - 40, () => {
        ring('thud', { pitch: 0.3, gain: 2 });
        ring('shatter', { pitch: 0.4, gain: 1.6 });
        halt({ heavy: true, base: 10 });
        feel.emit('last');
        for (const p of line) {
          foes.shards.chips(new T.Vector3(p.x, p.y + 0.8, p.z), UP, 24, FROST, 4.5);
          for (let k = 0; k < 5; k++) foes.embers.puff(p.x + spread() * 3, p.y + 0.5, p.z + spread() * 3, 1.4, 2, { vy: 0.9, grow: 2.6, tone: 0.5 });
        }
      });
    },
    flood({ x, y, z, r, time }) {
      rumble.steam(0);
      rumble.water('plunge', 2);
      gauge.hint('flood');
      for (let k = 0; k < 8; k++) later(k * time * 110, () => rumble.water('wade', 1.6));
      for (let k = 0; k < 46; k++) later(Math.random() * time * 1000, () => foes.embers.puff(x + spread() * r * 1.3, y + 0.1, z + spread() * r * 1.3, 1.1, 1.8, { vy: 0.5, grow: 2.2, tone: 0.6 }));
    },
    lidded: () => (rumble.water('freeze', 3), ring('shatter', { pitch: 1.5, gain: 0.9 }), gauge.hint('lidded')),
    icebreak({ cells }) {
      ring('shatter', { pitch: 0.75, gain: 1.6 });
      rumble.water('plunge', 1.4);
      feel.emit('slam');
      if (cells.length > 6) gauge.word('icebroken');
      for (const k of cells.slice(0, 40)) foes.shards.chips(cellTop(k, 0.5), UP, 4, FROST, 3.2);
    },
    overstep: () => (ring('dodge', { pitch: 1.3, gain: 0.8 }), gauge.word('overstep')),
    // ---- 導流 ----
    warming: () => gauge.hint('warming'),
    heated() {
      ring('charge', { pitch: 0.6, gain: 1.3 });
      rumble.steam(0.4);
      gauge.hint('heated');
    },
    cooled: () => rumble.steam(0),
    wedged({ id }) {
      ring('bell', { pitch: 0.8, gain: 1.4 });
      ring('crack', { pitch: 1.5, gain: 0.8 });
      halt({ heavy: true, base: 4 });
      feel.emit('slam');
      gauge.word('wedged');
      if (raid.form === 2) later(140, () => foes.shards.chips(foes.heart('azrael'), UP, 26, [[2.4, 1.6, 0.5], [2.2, 0.6, 0.2]], 2.6));
      deed('wedged', id);
    },
    ejected: ({ id }) => {
      const s = slots.find((o) => o.id === id);
      foes.shards.chips(new T.Vector3(s.x, at().y + 0.4, s.z), UP, 18, [[2.4, 1.6, 0.5]], 5);
      ring('broken', { pitch: 1.4 });
      gauge.word('ejected');
      gauge.hint('ejected');
    },
    unwedged: () => (ring('guard', { pitch: 1.5, gain: 0.7 }), gauge.hint('unwedged')),
    caked: () => gauge.hint('caked'),
    // ---- 翼片 ----
    shield: ({ left }) => (ring(left ? 'guard' : 'shatter', { pitch: left ? 1.9 : 0.9, gain: left ? 0.5 : 1.1 }), left || feel.emit('guard')),
    // ---- 隊友 ----
    assist: ({ id }) => later(id === 'wren' ? 420 : 340, () => ring('hit', { pitch: id === 'barton' ? 0.82 : 1.15, gain: 0.32 })),
    allyhurt: () => ring('hit', { pitch: 0.7, gain: 0.35 }),
    retreat: ({ id }) => (say('retreat_' + id), ring('warn', { gain: 0.6 })),
    rejoin: () => {},
    allydodge: () => ring('dodge', { gain: 0.25 }),
    order({ name, ok, why, who }) {
      if (!ok) return ring('denied'), gauge.hint(why);
      ring('confirm', { pitch: 1.2 });
      if (name === 'wedge') return say('kind_wedge_' + who);
      say('kind_' + name);
      gauge.word(name);
      if (name === 'switch') later(300, () => ring('guard', { pitch: 0.6, gain: 1.3 }));
    },
    // ---- 校音叉 ----
    nofork: ({ why }) => (ring('denied'), gauge.hint('nofork_' + why)),
    offkey: ({ early }) => (rumble.fork(D5 * 0.97, 0.5), gauge.hint(early ? 'early' : 'latefork')),
    fifth(e) {
      // 四十分之一秒都不留別的聲音，只有這一記。
      rumble.duck(0.4);
      rumble.fork(D5, 1);
      halt({ heavy: true, base: 10 });
      feel.emit('last');
      act('UseCrystal', { duration: 0.75 });
      gauge.gloom(false);
      gauge.word('fifth');
      later(700, () => say(e.five ? 'lucidWhole' : 'lucid'));
      deed('fifth', e.five);
    },
    tone({ hz, n }) {
      rumble.toll(hz);
      pit('toll', { n });
      rumble.quake(0.9, 0.3);
      feel.emit('hurt');
      gauge.chime(n);
      if (n === 0) gauge.hint('reversal');
    },
    // ---- 水和冰 ----
    severed: () => (ring('shatter', { pitch: 1.3 }), gauge.word('severed')),
    nodouse: ({ why }) => (ring('denied'), gauge.hint('nodouse_' + why)),
    blackice({ trap }) {
      act('GroundSlam', { duration: 0.6 });
      deed('splashed');
      rumble.water('plunge', 0.6);
      later(260, () => rumble.water('freeze', 2));
      foes.trap(trap);
    },
    iced: ({ time }) => (ring('shatter', { pitch: 1, gain: 1 }), time ? (gauge.word('skid'), feel.emit('last'), ring('thud', { pitch: 0.6, gain: 1.6 })) : null),
    ignite: () => (ring('shatter', { pitch: 0.6, gain: 1 }), feel.emit('hurt')),
    // ---- 頭目 ----
    strain: () => ring('guard', { pitch: 0.45, gain: 0.8 }),
    tremble: () => ring('charge', { pitch: 0.7, gain: 1 }),
    slice({ tone, side, flurry }) {
      ring('swing', { pitch: (side === null ? 1.35 : 1.15) * 2 ** ((flurry ? (tone * 2) % 9 : side ?? tone) / 12), gain: flurry ? 0.5 : side === null ? 0.7 : 1.1 });
    },
    foursome: () => (gauge.word('foursome'), halt({ heavy: true, base: 9 }), feel.emit('last'), ring('shatter', { pitch: 1.4 }), ring('broken', { pitch: 1.5 })),
    glide: () => ring('dodge', { pitch: 1.5, gain: 1 }),
    grit: () => (ring('crack', { pitch: 1.6, gain: 1 }), feel.emit('guard')),
    pivot: () => ring('guard', { pitch: 2, gain: 0.5 }),
    // 四聲一樣長的滴答。
    shades({ time }) {
      gauge.hint('cage');
      for (let k = 0; k < 4; k++) setTimeout(() => ring('guard', { pitch: 2.4, gain: 0.5 }), (k * time * 1000) / 4);
    },
    veil: () => (ring('dodge', { pitch: 0.6, gain: 1.4 }), gauge.hint('chorale')),
    hue: ({ n, cut }) => rumble.chime([293.66, 329.63, 369.99, 440, 493.88][n], cut ? 0.25 : 0.9),
    array: () => (ring('bell', { pitch: 0.45, gain: 1.2 }), gauge.hint('myriad')),
    wet: ({ trap }) => foes.trap(trap),
    fuseline: ({ trap }) => foes.trap(trap),
    bolts: ({ n, blocked }) => ring(blocked ? 'guard' : 'thrust', { pitch: 1.3 + 0.03 * n, gain: 0.45 }),
    siphon: () => gauge.hint('siphon'),
    brandburst: () => ring('shatter', { pitch: 1.2, gain: 1.2 }),
  };
  // 這幾件事別的頭目也有，名字相同，圓廳的三個另外處理。
  const own = {
    charge: () => ring('charge', { pitch: 0.8 }),
    leap: () => ring('dodge', { pitch: 1.1 }),
    scrape({ id }) {
      for (let k = 0; k < 8; k++) later(k * 160, () => duel.foes.find((q) => q.id === id)?.state === 'attack' && ring('guard', { pitch: 0.42 * 2 ** (k / 12), gain: 0.35 + 0.06 * k }));
    },
    soar({ id }) {
      const q = duel.foes.find((o) => o.id === id);
      ring('dodge', { pitch: 0.45, gain: 1.6 });
      feel.emit(id === 'gorgon' ? 'last' : 'slam');
      if (q.move?.plan.id !== 'cage' && q.move?.plan.id !== 'myriad') gauge.hint(q.move?.plan.id ?? 'plunge');
    },
    dive: () => (rumble.duck(0.3), ring('dodge', { pitch: 1.3, gain: 1.4 })),
    steam: () => (rumble.steam(0.4), later(1500, () => rumble.steam(0)), ring('shatter', { pitch: 0.5, gain: 0.5 })),
    blaze: ({ trap }) => foes.trap(trap),
    wave({ trap }) {
      foes.trap(trap);
      ring('dodge', { pitch: trap.look === 'silver' ? 1.1 : 0.45, gain: 1.1 });
      if (trap.look === 'five') (rumble.toll(146.83), feel.emit('last'));
    },
    crest({ trap }) {
      foes.trap(trap);
      if (trap.look === 'rend') {
        ring('swing', { pitch: { metal: 1.5, wood: 1.05, water: 0.9, fire: 0.8, earth: 0.55 }[trap.line], gain: trap.weak ? 0.5 : 1.2 });
        if (!trap.weak && trap.line === 'earth') feel.emit('slam');
        return gauge.hint('fivefold');
      }
      ring('swing', { pitch: trap.look === 'abyss' ? 0.5 : 1.2, gain: 0.9 });
      if (trap.look === 'abyss') gauge.hint('unchain');
    },
    begin({ name, last, move }) {
      if (['unchain', 'chorale', 'myriad'].includes(move)) gauge.gloom(true);
      ring('thud', { gain: last ? 1.2 : 0.4 });
      if (last || ['verdict', 'plunge', 'cage', 'fivefold', 'reversal'].includes(move)) gauge.cry({ name, look: last || move === 'reversal' ? 'red' : 'plain' });
      if (move === 'guillotine' && once('guillotine')) gauge.hint('guillotine');
    },
    smash(e) {
      foes.smash(e);
      foes.cast(e);
      if (e.quiet) return;
      const tone = 2 ** ((e.tone ?? 0) / 12),
        slam = (pitch, base, kind = 'slam') => (ring('thud', { pitch, gain: 1.7 }), ring('crack', { pitch: pitch * 1.1, gain: 1.1 }), halt({ heavy: true, base }), feel.emit(kind));
      if (e.key === 'blade') return slam(0.7, 8), ring('bell', { pitch: 0.34, gain: 1 });
      if (e.key === 'crack') return ring('shatter', { pitch: 0.55, gain: 1 }), feel.emit('slam');
      if (e.key === 'sweep') return ring('swing', { pitch: 0.45, gain: 1.7 }), halt({ heavy: true, base: 8 }), feel.emit('slam');
      if (['pit', 'rise', 'core', 'cleave'].includes(e.key)) {
        gauge.blink();
        gauge.gloom(false);
        if (e.key === 'core') rumble.toll(73.42);
        return slam(0.52, e.id === 'gorgon' ? 12 : 8, 'last');
      }
      if (e.key === 'spear') return gauge.gloom(false), gauge.blink(), slam(0.9, 6, 'last');
      if (e.key === 'melt') return ring('shatter', { pitch: 0.6, gain: 0.8 });
      if (e.key === 'spines') return ring('bell', { pitch: 0.6, gain: 1.1 }), ring('thrust', { pitch: 0.6, gain: 1.3 }), feel.emit('slam');
      if (e.key === 'cross') return ring('swing', { pitch: 0.8, gain: 1.4 }), ring('parry', { pitch: 0.7, gain: 0.5 }), halt({ heavy: true, base: e.id === 'azrael' ? 8 : 3 }), feel.emit('slam');
      if (e.key === 'lane') return ring('thrust', { pitch: 1.1 * tone, gain: 0.8 });
      ring('swing', { pitch: 0.95 * tone, gain: 1.1 });
    },
    rise({ id }) {
      const q = duel.foes.find((o) => o.id === id),
        up = (ms, fn) => later(ms, () => q.state === 'rise' && fn());
      duel.hero.lock = id;
      gauge.lord(q);
      if (id === 'gorgon') {
        for (const ms of [500, 1050, 1600]) up(ms, () => (ring('bell', { pitch: 0.8, gain: 0.9 }), ring('shatter', { pitch: 0.7, gain: 0.7 }), feel.emit('hurt')));
        up(2500, () => (ring('thud', { pitch: 0.5, gain: 1.8 }), foes.embers.slam(q.x, q.z, 4.5, true, 0.6), feel.emit('last')));
        return up(3300, () => ring('crack', { pitch: 0.6, gain: 1.5 }));
      }
      if (id === 'seraphina') {
        up(200, () => (ring('shatter', { pitch: 1.3, gain: 1.3 }), feel.emit('slam')));
        up(1300, () => ring('draw', { pitch: 1.3, gain: 1.3 }));
        return up(2200, () => say('seraphina'));
      }
      up(200, () => (ring('shatter', { pitch: 0.7, gain: 1.5 }), feel.emit('last')));
      // 五個音依次亮起，背輪接上了地上的線。
      [293.66, 329.63, 440, 369.99, 587.33].forEach((hz, k) => up(1100 + k * 420, () => (rumble.chime(hz, 0.9), arena.cast({ type: 'hue', id, line: slots[k].id, n: k, cut: false }))));
      up(3400, () => say('azrael'));
    },
  };
  const names = Object.keys(own);
  return {
    // 傳回 true 表示這件事由這裡處理完了。
    take(e) {
      const mine = own[e.type] && tower(e.trap?.from ?? e.id),
        fn = mine ? own[e.type] : show[e.type];
      if (!fn) return false;
      const near = ['siphon'].includes(e.type) ? { ...e, at: at() } : e;
      if (arena.owns(near) && e.type !== 'smash') foes.cast(near);
      fn(e);
      return true;
    },
    names,
    // 最後一擊以後：碎裂、恭喜、尺八三聲，然後整整七秒什麼聲音都沒有。
    finish(lost) {
      end = { t: 0, blown: 0, creaked: false, rung: false };
      gauge.gloom(false);
      raid.cheering = false;
      const p = foes.heart(lost.id);
      for (const k of [0, 1, 2, 3]) setTimeout(() => foes.shards.chips(p.clone().add({ x: 0, y: k * 0.8 - 0.6, z: 0 }), UP, 60, [[2.4, 2.1, 1.4], [1.9, 0.2, 0.3], [1.6, 1.9, 2.3]], 5), 200 + k * 150);
      setTimeout(() => gauge.word('slain'), 700);
      // 最後一道銅箍也斷了，門閂抽起來。人就算倒下，這一段照樣走完。
      unhoop(2, (ms, fn) => setTimeout(fn, ms));
      setTimeout(() => {
        rumble.quake(draw.to - draw.from, 1);
        rumble.creak(draw.to - draw.from);
        ring('draw', { pitch: 0.35, gain: 1.6 });
        const q = spireAt(0, -34, 284);
        for (let k = 0; k < 30; k++) setTimeout(() => foes.embers.puff(q.x + spread() * 7, q.y + 0.4, q.z + spread() * 7, 1.6, 2.4, { vy: 1.1, grow: 2.8, tone: 0.3 }), k * 90);
      }, draw.from * 1000);
    },
    get end() {
      return end;
    },
    // 通往第 44 層的門開了多少。
    get door() {
      return raid.stage !== 'over' ? 0 : end ? min(1, max(0, (end.t - after.door) / 6)) : 1;
    },
    get quiet() {
      return !!end && end.t > after.flute.at(-1) + SETTLE && end.t < farewell;
    },
    update(dt) {
      if (hoop !== null && (raid.stage !== 'egg' || raid.egg.t >= glance.snap)) {
        if (raid.stage === 'egg') unhoop(hoop);
        hoop = null;
      }
      if (!end || end.t > farewell + 14) return;
      const before = end.t;
      end.t += dt;
      const passed = (s) => before < s && end.t >= s;
      after.flute.forEach((s, k) => passed(s) && rumble.flute(flute[k], k === 2 ? 1.5 : 0.95));
      if (passed(after.door)) (ring('bell', { pitch: 0.24, gain: 0.9 }), rumble.creak(5.5));
      if (passed(farewell)) {
        rumble.pan(D5);
        raid.cheering = true;
        say('far');
      }
      if (passed(farewell + 0.7)) rumble.cheer(7);
      if (passed(farewell + 13)) raid.cheering = false;
    },
    reset() {
      first = new Set();
      end = null;
      raid.cheering = false;
      gauge.count(null);
    },
  };
}
