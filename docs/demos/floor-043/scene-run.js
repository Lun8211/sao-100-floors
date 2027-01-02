// 小劇場的執行。人快走到時演員先悄悄就位，走近就開演，不鎖鏡頭，走遠就停，下次再從頭演。
// 走位在 scene-plan.js，台詞在 life-words.js。
import { onNow, vignettes } from './life-words.js';
import { away, hold, inward, placeOf, range, speaker, stages, world } from './scene-plan.js';

const { atan2, max, sin, cos } = Math;
const BELLS = [293.66, 329.63, 369.99, 440, 587.33];

// host：view() 進度、folk()、zoo() 街上的動物、ground、seen(p) 那裡現在看不看得到、eye() 人在哪裡、aim() 任務要找的人、
// props(道具表) 搭道具、drop(道具)、line(誰, 句子) 出字幕、done(id) 演完、busy() 現在不能演、blink(fn) 黑一下、bell(hz)、ring(name, o)、english()。
export function createStage(host) {
  let now = null,
    nap = 0;
  const at = (s, f) => world(now.spot, s, f);

  function actors(v, c) {
    const folk = host.folk(),
      who = stages[v.id].place ? { ...stages[v.id].cast(c), [v.at]: [0, 0] } : stages[v.id].cast(c);
    return Object.entries(who).filter(([id]) => folk.spot(id));
  }
  // 任務正要找的人不借走，主角色不在城裡就不演。
  function fits(v, c) {
    const folk = host.folk(),
      lead = folk.spot(v.at);
    return !!lead && (lead.y ?? 0) < 20 && !actors(v, c).some(([id]) => id === host.aim() && id !== v.at);
  }
  function gather(v, c, rush = false) {
    const plan = stages[v.id],
      spot = placeOf(v);
    now = { v, plan, spot, c, cast: [], beasts: new Map(), props: null, playing: false, ended: false, line: -1, t: 0, queue: [], wait: 0, voice: null };
    for (const [id, [s, f]] of actors(v, c)) {
      const p = host.ground.settle(at(s, f), 3) ?? at(s, f),
        yaw = s || f ? atan2(spot.x - p.x, spot.z - p.z) : spot.yaw;
      if (host.folk().loan(id, { x: p.x, z: p.z, yaw }, rush)) now.cast.push(id);
    }
    if (plan.props) (now.props = host.props(plan.props, spot)).reset?.();
    recruit(rush);
  }
  // 動物要等牠和舞台都不在畫面裡才換地方，一次借不齊就下次再試。
  function recruit(rush) {
    const zoo = host.zoo();
    if (!zoo) return;
    for (const [name, [kind, s, f, state, y]] of Object.entries(now.plan.beasts ?? {})) {
      if (now.beasts.has(name)) continue;
      const p = at(s, f);
      if (!rush && host.seen(p)) continue;
      const o = zoo.borrow(kind, { ...p, y: y === undefined ? undefined : zoo.ground(p.x, p.z) + y, state, yaw: now.spot.yaw + (s > 0 ? -2.2 : 2.2) }, rush ? () => false : host.seen);
      if (o) now.beasts.set(name, o);
    }
  }
  const main = () => [now.v.at, ...now.cast.filter((id) => id !== now.v.at)];
  function begin() {
    Object.assign(now, { playing: true, line: -1, voice: null, lines: now.v.lines(now.c) });
    next();
  }
  function next() {
    now.line++;
    if (now.line >= now.lines.length) return end();
    const text = now.lines[now.line],
      folk = host.folk(),
      list = main();
    now.t = 0;
    now.queue = (now.plan.beats[now.line] ?? []).slice().sort((a, b) => a[0] - b[0]);
    now.long = max(hold(text, host.english()), ...now.queue.map((q) => q[0] + 1));
    now.voice = speaker(text, now.voice);
    // 聽的人看著說話的人，說話的人看著對面那一位。沒有人說話時各看各的。
    const voice = now.voice ?? (now.line ? null : list[0]);
    for (const id of list) {
      folk.voice(id, id === now.voice);
      const other = id === voice ? list.find((k) => k !== id) : voice;
      if (other) folk.gaze(id, folk.spot(other));
    }
    host.line(now.line ? null : now.v.name, text);
  }
  function hush() {
    host.line(null, null);
    for (const id of new Set([now.v.at, ...now.cast])) (host.folk().voice(id, false), host.folk().gaze(id, null));
    now.playing = false;
    now.queue = [];
  }
  function end() {
    const { id } = now.v;
    hush();
    now.ended = true;
    host.done(id);
  }
  function dismiss(rush = false) {
    if (!now) return;
    if (now.playing) hush();
    for (const id of now.cast) host.folk().restore(id, rush);
    for (const o of now.beasts.values()) host.zoo()?.give(o);
    if (now.props) host.drop(now.props);
    now = null;
  }

  // ---- 每個動作 ----
  const where = (to) => (Array.isArray(to) ? at(...to) : now.beasts.get(to) ?? host.folk().spot(to));
  const human = {
    walk: (id, s, f) => host.folk().stroll(id, host.ground.settle(at(s, f), 2) ?? at(s, f)),
    look: (id, to) => where(to) && host.folk().gaze(id, where(to)),
  };
  const beast = {
    go(o, s, f, pace, state = 'sit') {
      Object.assign(o.cue, { to: at(s, f), pace, state, off: false, y: undefined, look: null });
    },
    look: (o, to) => (o.cue.look = where(to)),
    leap: (o, high) => (o.cue.leap = { t: 0, high }),
    howl: (o) => (o.cue.howl = 3.2),
    twitch: (o) => (o.cue.twitch = 1.2),
    tap: (o) => (o.cue.tap = 0.7),
    hide: (o) => (o.cue.hidden = true),
    // 松鼠一蹦一蹦過去。
    hop(o, s, f) {
      const to = at(s, f),
        n = max(1, Math.round(away(o, to) / 0.34)),
        zoo = host.zoo();
      o.cue.hidden = false;
      o.route = Array.from({ length: n }, (_, k) => {
        const x = o.x + ((to.x - o.x) * (k + 1)) / n,
          z = o.z + ((to.z - o.z) * (k + 1)) / n;
        return { x, z, y: zoo.ground(x, z) };
      });
      o.wait = 0;
    },
    fly(o, s, f, high) {
      const to = at(s, f);
      o.air = { x0: o.x, z0: o.z, y0: o.y, x1: to.x, z1: to.z, y1: host.zoo().ground(to.x, to.z), yaw: atan2(to.x - o.x, to.z - o.z), t: 0, span: 0.9 + away(o, to) * 0.17, high };
      o.cue.state = 'peck';
    },
    // 繞著頭頂飛，直到下一次叫牠落地。
    circle(o, k) {
      const { spot } = now,
        r = 4.2 + k * 0.7;
      let a = k * 2.1;
      const leg = () => {
        a += 0.5;
        const p = { x: spot.x + r * sin(a), z: spot.z + r * cos(a) };
        return { x1: p.x, z1: p.z, y1: host.zoo().ground(p.x, p.z) + 4.2 + k * 0.5, yaw: atan2(p.x - o.x, p.z - o.z), span: (0.5 * r) / 4.4, high: 0, next: () => (now?.playing ? leg() : null) };
      };
      o.air = { x0: o.x, z0: o.z, y0: o.y, t: 0, ...leg() };
      o.air.span = 1.4;
    },
  };
  const things = {
    show: (name) => now.props.show(name),
    roll: (name, s, f) => now.props.roll(name, s, f),
    toss: (name) => now.props.toss(name),
    follow: (name, who) => (now.tow = [name, who]),
  };
  function perform([, who, verb, ...args]) {
    if (who === 'bell') return host.bell(BELLS[verb]);
    if (who === 'sound') return host.ring(...{ howl: ['tell', { pitch: 0.55, gain: 0.5 }], ting: ['pick', { pitch: 2, gain: 0.8 }] }[verb]);
    if (now.plan.props?.[who]) return things[verb](who, ...args);
    const o = now.beasts.get(who);
    if (o) return verb in beast ? beast[verb](o, ...args) : (o.cue.state = verb);
    if (now.plan.beasts?.[who]) return;
    if (who === now.v.at || now.cast.includes(who)) human[verb](who, ...args);
  }
  return {
    get id() {
      return now?.v.id ?? null;
    },
    get playing() {
      return !!now?.playing;
    },
    // 這一場要不要動物。離廣場遠的地方，牠們得跟過來。
    get herd() {
      return !!now?.plan.beasts;
    },
    // 正在演的這一場裡，某個人是不是借來的。
    has: (id) => !!now?.cast.includes(id),
    // 字幕點一下跳到下一句。
    skip: () => now?.playing && (now.queue.forEach(perform), next(), true),
    // 對話裡選了「停下來看」。還沒就位就黑一下，換好再開演。
    play(id) {
      const v = vignettes.find((o) => o.id === id);
      if (now?.v.id === id) return now.playing || begin();
      host.blink(() => {
        dismiss(true);
        gather(v, host.view(), true);
        begin();
      });
    },
    dismiss,
    update(dt) {
      const eye = host.eye();
      if (!eye) return dismiss();
      const reach = now ? away(now.spot, eye) : Infinity,
        // 換誰演不必每幀都算。
        look = (nap -= dt) <= 0;
      if (look) nap = 0.5;
      if (now && !now.playing) {
        // 演完的走開一點就讓位，免得擋住隔壁那一場。
        if (reach > (now.ended ? range.clear : range.dismiss)) dismiss();
        // 鐘點換了，或主線走到不演這一場的時候。人等看不見了才散。
        else if (look && !now.ended && !onNow((now.c = host.view())).includes(now.v)) now.ended = true;
      }
      if (!now) {
        if (!look) return;
        const c = host.view(),
          v = onNow(c)
          .filter((o) => away(placeOf(o), eye) < range.gather && fits(o, c))
          .sort((a, b) => away(placeOf(a), eye) - away(placeOf(b), eye))[0];
        if (v) gather(v, c);
        return;
      }
      now.wait += dt;
      now.props?.advance?.(dt);
      if (now.tow && now.props) {
        const o = now.beasts.get(now.tow[1]);
        if (o) {
          const [s, f] = inward(now.spot, { x: o.x + 0.1 * sin(o.yaw), z: o.z + 0.1 * cos(o.yaw) });
          now.props.move(now.tow[0], s, max(0.02, o.y - (host.zoo()?.ground(o.x, o.z) ?? 0) + 0.1), f);
        }
      }
      if (now.ended) return;
      if (!now.playing) {
        // 剛載入時動物還沒做好，多等一下。
        const herd = Object.keys(now.plan.beasts ?? {}).length;
        if (now.beasts.size < herd) recruit(false);
        if (reach < range.begin && !host.busy() && (now.wait > 6 || now.cast.every((id) => host.folk().set(id))) && (now.wait > 14 || now.beasts.size === herd)) begin();
        return;
      }
      if (reach > range.quit) return hush();
      if (host.busy()) return;
      now.t += dt;
      while (now.queue.length && now.queue[0][0] <= now.t) perform(now.queue.shift());
      if (now.t >= now.long) next();
    },
  };
}
