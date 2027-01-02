// 守層戰才出現的介面：攻略組的血條、三個指令、背輪五條銅線的狀態、蛋殼的倒數。gauge.js 每幀呼叫。
import { fork, heat, limit, names, order, orders, party } from './crown-plan.js';

const { PI, sin, cos, ceil, max, min } = Math;
const el = (tag, id, html = '') => Object.assign(document.createElement(tag), { id, innerHTML: html });
const again = (node, cls) => {
  node.classList.remove(cls);
  void node.offsetWidth;
  node.classList.add(cls);
};
const glyphs = {
  switch: '<path d="M12 3 19 6v5c0 5-3 8-7 10-4-2-7-5-7-10V6Z"/><path d="M9 11h6m-2-2 2 2-2 2" opacity=".6"/>',
  wedge: '<path d="M8 4h8l-3 16h-2Z"/><path d="M7 8h10" opacity=".6"/>',
  rush: '<path d="M4 20 15 9m-3-4 7 7M20 20 9 9m3-4L5 12"/>',
  fifth: '<path d="M8 3v7a4 4 0 0 0 8 0V3M12 14v7"/><path d="M4 6v4m16-4v4" opacity=".6"/>',
};
// 內容沒變就不寫。每寫一次，瀏覽器都要重排再重畫。
export const put = (node, text) => {
  if (node.textContent !== String(text)) node.textContent = text;
};
const icon = (id) => `<svg viewBox="0 0 24 24" aria-hidden="true">${glyphs[id]}</svg>`;
const texts = {
  switch: ['Switch', 'Switch'],
  wedge: ['代釘', 'Wedge'],
  rush: ['總攻', 'All-out'],
  fifth: ['第五聲', 'Fifth Note'],
};
const roles = { duelist: ['劍士', 'Sword'], tank: ['主坦', 'Tank'], archer: ['游擊', 'Scout'] };
// 五條線在輪上的位置和廳裡一樣：金在最裡面，依序繞一圈。
const spoke = (i, r) => [32 + sin((i * 2 * PI) / 5) * r, 32 - cos((i * 2 * PI) / 5) * r];
const wheel = `<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="heat" cx="32" cy="32" r="29" pathLength="100"/>${order
  .map((id, i) => {
    const [a, b] = spoke(i, 6),
      [c, d] = spoke(i, 18),
      [x, y] = spoke(i, 22);
    return `<g data-line="${id}"><path d="M${a} ${b}L${c} ${d}"/><circle class="slot" cx="${x}" cy="${y}" r="3.6"/><circle class="hold" cx="${x}" cy="${y}" r="5.6" pathLength="100"/></g>`;
  })
  .join('')}</svg><p><b></b><small></small></p>`;

export function createRaidHud({ host, say, root }) {
  const crew = el('div', 'crew', party.map((o) => `<p data-id="${o.id}"><b></b><small></small><i><s></s><u></u></i></p>`).join('')),
    calls = el('div', 'calls', ['switch', 'wedge', 'rush'].map((id, i) => `<button type="button" data-id="${id}"><kbd>${i + 1}</kbd><em>${icon(id)}</em><span></span><small></small><i></i><q>${'<u></u>'.repeat(5)}</q></button>`).join('')),
    lines = el('div', 'lines', wheel),
    shell = el('section', 'shell', '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="28"/><circle class="run" cx="32" cy="32" r="28" pathLength="100"/></svg><b></b><p><span></span><small></small></p>'),
    tick = el('div', 'tick');
  for (const n of [crew, lines, tick]) n.setAttribute('aria-hidden', 'true');
  shell.setAttribute('role', 'status');
  root.append(crew, calls, lines, shell, tick);
  const q = (n, s) => n.querySelector(s),
    late = Object.fromEntries(party.map((o) => [o.id, 1])),
    chips = Object.fromEntries([...calls.children].map((b) => [b.dataset.id, b]));
  calls.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) host.press(b.dataset.call ?? b.dataset.id);
  };
  let tongue = null,
    rung = 0;
  function label() {
    tongue = host.en;
    for (const o of party) {
      const p = q(crew, `[data-id=${o.id}]`);
      put(q(p, 'b'), say(o.name));
      put(q(p, 'small'), say(roles[o.role]));
    }
  }
  return {
    // 這一刻按第三個鍵會做什麼。
    get call() {
      return chips.rush.dataset.call ?? 'rush';
    },
    // 編鐘每敲一聲，亮起一格。第五格空著，等人敲。
    chime(n) {
      rung = n + 1;
      [...chips.rush.querySelectorAll('u')].forEach((u, i) => u.classList.toggle('on', i <= n));
      again(chips.rush, 'ring');
    },
    // 齊踩踏板的倒數。
    count(n) {
      put(tick, n === null ? '' : n || 'F');
      if (n === null) return tick.classList.remove('on');
      again(tick, 'on');
    },
    frame(dt, { raid, hero }) {
      const live = raid.stage === 'fight' || raid.stage === 'egg',
        foe = raid.lord();
      root.classList.toggle('raid', live);
      if (tongue !== host.en) label();
      shell.classList.toggle('on', raid.stage === 'egg');
      lines.classList.toggle('on', live && (raid.form === 2 || raid.lines.some((l) => l.caked || l.half)));
      if (!live) return;
      for (const a of raid.allies) {
        const p = q(crew, `[data-id=${a.id}]`);
        late[a.id] += (a.hp - late[a.id]) * (a.hp > late[a.id] ? 1 : 1 - Math.exp(-3 * dt));
        p.style.setProperty('--now', a.hp);
        p.style.setProperty('--late', late[a.id]);
        p.dataset.tone = a.hp > 0.5 ? 'fine' : a.hp > 0.2 ? 'hurt' : 'dire';
        p.classList.toggle('away', a.state === 'retreat');
        p.classList.toggle('busy', !!a.job || raid.lure?.id === a.id);
      }
      // 音叉在身上，而且牠正要敲鐘，第三個鍵就換成第五聲。
      const due = foe?.state === 'attack' && foe.move?.plan.fifth,
        fifth = hero.fork && !raid.fifth && due && foe.t < due + fork.slack;
      if (!due && rung) ((rung = 0), chips.rush.querySelectorAll('u').forEach((u) => u.classList.remove('on')));
      chips.rush.dataset.call = fifth ? 'fifth' : 'rush';
      chips.rush.classList.toggle('fifth', !!fifth);
      const face = fifth ? 'fifth' : 'rush';
      if (chips.rush.dataset.face !== face + host.en) {
        chips.rush.dataset.face = face + host.en;
        q(chips.rush, 'em').innerHTML = icon(face);
      }
      const ready = {
        switch: raid.allies.some((a) => a.role === 'tank' && a.state !== 'retreat'),
        wedge: raid.window > 0 && raid.wedged().length < limit.wedged && (hero.kit.wedge > 0 || raid.lines.some((l) => l.half)),
        rush: foe?.state === 'stagger' || (foe?.move?.plan.open && foe.t >= foe.move.plan.open[0]),
      };
      for (const id of ['switch', 'wedge', 'rush']) {
        const b = chips[id],
          left = id === 'rush' && fifth ? 0 : raid.wait[id];
        put(q(b, 'span'), say(texts[id === 'rush' && fifth ? 'fifth' : id]));
        put(q(b, 'small'), left > 0 ? ceil(left) : id === 'wedge' ? '×' + hero.kit.wedge : '');
        b.style.setProperty('--wait', left / orders[id].every);
        b.classList.toggle('ready', raid.stage === 'fight' && left <= 0 && !!(fifth && id === 'rush' ? true : ready[id]));
        b.hidden = raid.stage === 'egg' || (id === 'wedge' && raid.form < 2);
      }
      lines.classList.toggle('hot', raid.window > 0);
      q(lines, '.heat').style.strokeDashoffset = 100 * (raid.window > 0 ? 1 - raid.window / heat.open : min(1, max(0, raid.clock / (heat.every - heat.open))));
      raid.lines.forEach((l) => {
        const g = q(lines, `[data-line=${l.id}]`);
        g.dataset.state = l.left > 0 ? 'cut' : l.half ? 'half' : l.caked ? 'caked' : 'live';
        q(g, '.hold').style.strokeDashoffset = 100 * (1 - l.left / heat.hold);
      });
      put(q(lines, 'b'), raid.form < 2 ? '' : ceil(raid.window > 0 ? raid.window : max(0, raid.clock)));
      put(q(lines, 'small'), raid.form < 2 ? say(['銅槽', 'Slots']) : raid.window > 0 ? say(['釘楔', 'Drive now']) : say(['下次預熱', 'Next heat']));
      if (raid.stage !== 'egg') return;
      const e = raid.egg,
        left = e.total - e.t,
        n = raid.lines.filter((l) => l.caked).length;
      shell.classList.toggle('late', left <= 3);
      q(shell, '.run').style.strokeDashoffset = 100 * (e.t / e.total);
      put(q(shell, 'b'), ceil(left));
      put(q(shell, 'span'), say(raid.form ? ['黑白蛋', 'Two-tone shell'] : ['黑蛋', 'Black shell']));
      const jobs = raid.form
        ? [[`翼片 ${raid.shards.filter((s) => s.wear).length}/3`, `Feathers ${raid.shards.filter((s) => s.wear).length}/3`], [`半楔 ${+raid.lines.some((l) => l.half)}/1`, `Half wedge ${+raid.lines.some((l) => l.half)}/1`]]
        : [[`碎渣 ${raid.kicked.size}/3`, `Slag ${raid.kicked.size}/3`]];
      if (n || e.scoured) jobs.push([`清槽 ${e.scoured}/${min(limit.scour, n + e.scoured)}`, `Slots ${e.scoured}/${min(limit.scour, n + e.scoured)}`]);
      put(q(shell, 'small'), jobs.map(say).join(host.en ? '  ·  ' : '　'));
    },
    reset() {
      rung = 0;
      this.count(null);
      root.classList.remove('raid');
      for (const n of [shell, lines]) n.classList.remove('on');
    },
  };
}
// 走近能動手的地方時，按鍵提示上寫什麼。
export const chore = ({ kind, id, time }) =>
  ({
    gilt: ['把熔金渣抹上劍', 'Rub the molten gold along the blade'],
    slag: ['把碎渣踢進場中央', 'Kick the slag into the middle'],
    shard: ['插上白瓷翼片', 'Stand the feather in the crack'],
    scour: [`清掉${names[id]?.[0]}的熔渣`, `Scrape the slag from the ${names[id]?.[1]}`],
    preset: [`把銅楔先敲進${names[id]?.[0]}一半`, `Seat a wedge halfway in the ${names[id]?.[1]}`],
    drive: [`把銅楔釘進${names[id]?.[0]}`, `Drive a wedge into the ${names[id]?.[1]}`],
  })[kind].map((t, k) => (time > 1 ? `${t}${k ? ` (${time} s)` : `（${time} 秒）`}` : t));
