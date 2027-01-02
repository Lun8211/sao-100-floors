// 深夜的街：衛兵提著燈巡邏，瑪拉還在趕工，水門暗巷偶爾有灰袍閃過。
import { cloak, createCloak, createRound, prowls, rounds } from './night-plan.js';

const { hypot, max } = Math;

// host：folk()、height(p)、view() 進度、forge 瑪拉的工坊在哪裡、ring(name, o)、glimpsed() 灰袍被撞見後跑掉了。
export function createNight(host) {
  const men = rounds.map((o, k) => ({ id: o.id, round: createRound(o, k * 37), now: null })),
    prowler = createCloak();
  let grey = null,
    bolted = false,
    beat = 0,
    tied = null;
  const put = (p) => p && { ...p, y: host.height(p) ?? 0 };
  function tie() {
    const folk = host.folk();
    if (tied === folk) return;
    tied = folk;
    for (const m of men) folk.seat(m.id, () => m.now);
    folk.seat(cloak.id, () => grey);
  }
  return {
    // 現在走在街上的衛兵，對話和提示要知道他們在哪裡。
    get men() {
      return men.filter((m) => m.now).map((m) => ({ id: m.id, x: m.now.x, z: m.now.z }));
    },
    get grey() {
      return grey;
    },
    // me 是人在街上的位置，不在城裡或在屋裡就傳 null。
    update(dt, me) {
      const folk = host.folk(),
        c = host.view(),
        out = !!me && c.hour === 2;
      tie();
      for (const m of men) {
        m.now = out ? put(m.round.step(dt, me, folk.heeding(m.id))) : null;
        folk.appear(m.id, out);
      }
      const on = !!me && prowls(c) && !host.lurking();
      const was = grey;
      grey = put(prowler.step(dt, me, on));
      folk.appear(cloak.id, on);
      if (grey?.fled) bolted = true;
      if (was && !grey) {
        if (bolted && on) host.glimpsed();
        bolted = false;
      }
      // 趕工的錘聲，三輕一重，離工坊越近越清楚。
      if (!out) return;
      const off = hypot(me.x - host.forge.x, me.z - host.forge.z);
      if (off > 46) return;
      const old = beat;
      beat = (beat + dt) % 5.2;
      for (const [k, t] of [0.4, 1.0, 1.6, 2.4].entries()) if (old < t && beat >= t) host.ring('parry', { pitch: k === 3 ? 0.92 : 1.22, gain: 0.42 * max(0.05, 1 - off / 46) ** 1.6 });
    },
  };
}
