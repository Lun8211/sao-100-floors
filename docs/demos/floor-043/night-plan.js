// 深夜街上的兩種人：巡夜衛兵，和水門暗巷裡一閃而過的灰袍。只有規則和路線，不碰畫面。
import { step } from './layout.js';
import { routes as walks } from './passers-plan.js';
import { lane as middle } from './city2-plan.js';

const { atan2, hypot, max, min, sin, cos } = Math;
const along = (i, r, x) => ({ x: r * sin(i * step) + x * cos(i * step), z: x * sin(i * step) - r * cos(i * step) });
const wrap = (a) => atan2(sin(a), cos(a));
const gap = (a, b) => hypot(a.x - b.x, a.z - b.z);
const models = '../../shared/models/npcs/';

// ---- 巡夜衛兵 ----
// 各走各的一圈：廣場、望塔街口、水門前、火街。路中間走去，另一側走回來。
// 街窄，貼著街心兩側走；火街的中線不在軸上。
const beat = (i, from, to, x) => ((a, b, w) => [along(i, a, middle(i, a) + w), along(i, b, middle(i, b) + w), along(i, b, middle(i, b) - w), along(i, a, middle(i, a) - w)])(from < 300 ? 98 : 750, from < 300 ? 205 : to, from < 300 ? 1.6 : x);
export const PACE = 1.25;
export const rounds = [
  { id: 'guard-0', path: walks.find((o) => o.id === 'plaza-ring').points.map(([x, z]) => ({ x, z })) },
  { id: 'guard-1', path: beat(1, 142, 322, 3.4) },
  { id: 'guard-2', path: beat(1, 668, 862, 3.4) },
  { id: 'guard-3', path: beat(3, 142, 322, 3.4) },
];
export const guards = rounds.map(({ id, path }) => ({
  id, ...path[0], yaw: 0, gone: true, model: models + 'npc_town_gate_guard.glb', height: 1.76, tune: 'npc_male', lamp: true,
  name: ['巡夜的衛兵', 'Night Guard'], prompt: ['跟巡夜的衛兵說話', 'Speak to the night guard'],
}));
// 一圈有多長，走了 d 公尺在哪裡、面向哪裡。
export function trace(path, d) {
  const legs = path.map((p, k) => gap(p, path[(k + 1) % path.length])),
    whole = legs.reduce((a, b) => a + b, 0);
  let left = ((d % whole) + whole) % whole;
  for (let k = 0; k < path.length; k++) {
    if (left > legs[k] && k < path.length - 1) {
      left -= legs[k];
      continue;
    }
    const a = path[k],
      b = path[(k + 1) % path.length],
      t = min(1, left / legs[k]);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, yaw: atan2(b.x - a.x, b.z - a.z), whole };
  }
}
// 走到人面前會停下來，等人讓開或把話說完。heed 是他正在跟誰說話。
export function createRound({ path }, start = 0) {
  let d = start,
    yaw = trace(path, d).yaw,
    pace = 0,
    phase = 0;
  return {
    step(dt, me, heed = null) {
      const p = trace(path, d),
        off = me ? hypot(me.x - p.x, me.z - p.z) : Infinity,
        ahead = me ? (me.x - p.x) * sin(p.yaw) + (me.z - p.z) * cos(p.yaw) : -1,
        stop = !!heed || (off < 1.7 && ahead > -0.2);
      pace += ((stop ? 0 : PACE) - pace) * min(1, dt * 5);
      if (pace < 0.03 && stop) pace = 0;
      d += pace * dt;
      phase += pace * dt * 4.4;
      const now = trace(path, d),
        face = heed ?? (stop ? me : null),
        want = face ? atan2(face.x - now.x, face.z - now.z) : now.yaw;
      yaw = wrap(yaw + wrap(want - yaw) * min(1, dt * 5));
      return { x: now.x, z: now.z, yaw, pace, phase };
    },
  };
}
// 衛兵說的話。跟著手上的事走，後面的先說。
const watch = [
  { when: () => true, lines: [['夜裡的五梭城有一半是我們的，另一半是貓的。', 'Half of this city is ours at night. The other half belongs to the cats.'], ['安全區裡沒有人傷得了你，不過錢袋還是看緊一點。', 'Nobody can hurt you inside the safe zone. Keep an eye on your purse all the same.']] },
  { when: () => true, lines: [['火街那邊還亮著燈的，是瑪拉。她說趕完這一爐就睡，她昨天也是這麼說的。', 'The light still burning on Forge Street is Marla’s. She says she’ll sleep after this batch. She said that yesterday too.']] },
  { when: (c) => !c.side.choice, lines: [['水門後巷最近有個穿灰袍的。一喊他就跑，轉個彎就不見了。', 'There’s someone in a grey robe in the lanes behind the Water Gate. Call out and he runs. One corner and he’s gone.'], ['隊長說先別追，記下他往哪裡去。你要是看見了，離遠一點看。', 'The captain says not to chase him yet, just note which way he goes. If you see him, keep your distance.']] },
  { when: (c) => c.side.choice === 'exposed', lines: [['水門後巷總算清靜了。隊長今晚難得準時換班。', 'It’s quiet behind the Water Gate at last. The captain went off duty on time tonight, for once.']] },
  { when: (c) => c.side.prosper, lines: [['拱廊的公益攤收攤以後，我們會幫忙看著貨。', 'We watch over the stalls in the arcade after they close.']] },
  { when: (c) => c.cleared, lines: [['今天整條街都在唱歌，我們走路都得踩著拍子。', 'The whole street was singing today. We had to walk our rounds in time.']] },
];
export function guardScript(id, c) {
  const open = watch.filter((o) => o.when(c)),
    // 四個人各說一件，最新的消息先由廣場的那一位說。
    k = max(0, open.length - 1 - (+id.at(-1) % open.length));
  return { start: { lines: open[k].lines, choices: [{ text: ['辛苦了。', 'Keep safe.'] }] } };
}

// ---- 灰袍 ----
// 從兩排屋子的縫裡出來，沿著後巷快步走，拐過另一頭的牆角就不見。r 是離城心多遠，x 是離街心多遠。
const lane = [[851.4, -60], [851.4, -47.6], [875.5, -47.6], [876.5, -62]].map(([r, x]) => along(1, r, x));
export const haunt = { ...along(1, 863, -47.6), near: 44, shy: 9, calm: 3, flee: 6.2, rest: [50, 110] };
export const cloak = {
  id: 'cloak', ...lane[0], yaw: 0, gone: true, model: models + 'npc_intel_ranger.glb', height: 1.74, tune: 'npc_male', grey: true,
  name: ['灰袍人影', 'Figure in Grey'], prompt: ['', ''],
};
// 什麼時候會有這個人。聯絡人站在門口、或斷梭客已經落網，就沒有。
export const prowls = (c) => c.hour === 2 && c.side.choice !== 'exposed' && !c.cleared;
export function createCloak(random = Math.random) {
  let run = null,
    wait = 2;
  return {
    get out() {
      return !!run;
    },
    // 傳回他現在在哪裡，不在就傳回 null。fled 表示這一次是被人撞見才跑的。
    step(dt, me, on) {
      const away = me ? gap(haunt, me) : Infinity;
      if (!on || away > haunt.near + 20) return (run = null);
      if (!run) {
        wait -= dt;
        if (wait > 0 || away > haunt.near) return null;
        // 從離人遠的那一頭出來，才看得到他走過去。人已經堵在巷子裡就先不出來。
        const path = gap(me, lane[0]) >= gap(me, lane[3]) ? lane : [...lane].reverse();
        if (gap(me, path[1]) < haunt.shy + 3) return null;
        run = { path, leg: 0, x: path[0].x, z: path[0].z, yaw: atan2(path[1].x - path[0].x, path[1].z - path[0].z), pace: haunt.calm, phase: 0, fled: false };
      }
      const seen = gap(run, me) < haunt.shy;
      if (seen && !run.fled) {
        run.fled = true;
        // 迎面撞上就掉頭。
        const to = run.path[run.leg + 1];
        if ((me.x - run.x) * (to.x - run.x) + (me.z - run.z) * (to.z - run.z) > 0) {
          run.path = [...run.path].reverse();
          run.leg = run.path.length - 2 - run.leg;
        }
      }
      run.pace += ((run.fled ? haunt.flee : haunt.calm) - run.pace) * min(1, dt * 4);
      let left = run.pace * dt;
      run.phase += left * 3.2;
      while (left > 0) {
        const to = run.path[run.leg + 1],
          d = gap(run, to);
        if (d > left) {
          run.x += ((to.x - run.x) / d) * left;
          run.z += ((to.z - run.z) / d) * left;
          break;
        }
        Object.assign(run, { x: to.x, z: to.z });
        left -= d;
        if (++run.leg >= run.path.length - 1) {
          run = null;
          wait = haunt.rest[0] + random() * (haunt.rest[1] - haunt.rest[0]);
          return null;
        }
      }
      const to = run.path[run.leg + 1];
      run.yaw = wrap(run.yaw + wrap(atan2(to.x - run.x, to.z - run.z) - run.yaw) * min(1, dt * 9));
      return run;
    },
  };
}
