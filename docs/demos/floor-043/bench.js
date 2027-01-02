// 瑪拉的工作台：打造、強化、修理和換武器。規則在 arms-plan.js，付帳由 systems.js 處理，這裡只負責選和顯示。
import { TOP, arms, attackOf, feeOf, fixOf, odds, priceOf, shortOf, sources } from './arms-plan.js';
import { loot } from './duel-plan.js';

const elements = { metal: ['金', 'Metal'], water: ['水', 'Water'], wood: ['木', 'Wood'], fire: ['火', 'Fire'], earth: ['土', 'Earth'] };
// host：en、rack()、col()、has(id)、realms()、smith(verb, key)、sound(name)、close()。
export function createBench(host) {
  const say = (pair) => pair[+host.en],
    box = Object.assign(document.createElement('dialog'), { id: 'bench', innerHTML: '<header><h2></h2><span><b></b> Col</span></header><ul></ul><footer><p role="status"></p><button type="button"></button></footer>' }),
    part = (q) => box.querySelector(q),
    money = (n) => n.toLocaleString('en-US') + ' Col';
  document.body.append(box);
  let busy = false;
  const make = (tag, text, name) => Object.assign(document.createElement(tag), { textContent: text, className: name ?? '' });
  function draw() {
    const { owned, worn, eased } = host.rack(),
      realms = host.realms(),
      col = host.col(),
      // 重畫以後把焦點留在同一顆按鈕上。
      last = document.activeElement?.dataset?.act;
    part('b').textContent = col.toLocaleString('en-US');
    part('ul').replaceChildren(
      ...Object.entries(arms).map(([key, a]) => {
        const gear = owned[key],
          li = document.createElement('li'),
          head = document.createElement('div'),
          acts = make('div', '', 'acts'),
          act = (verb, text, able = true) => {
            const b = make('button', text);
            b.type = 'button';
            b.dataset.act = verb + ':' + key;
            b.setAttribute('aria-disabled', !able);
            b.onclick = () => take(verb, key);
            acts.append(b);
          };
        head.append(make('strong', say(a.name) + (gear?.level ? ' +' + gear.level : '')), make('span', say(a.sort) + say(['　攻擊 ', ' · ATK ']) + attackOf(key, gear?.level ?? 0) + say(['　耐久 ', ' · DUR ']) + (gear ? gear.left + ' / ' : '') + a.wear));
        li.append(head, make('small', say(a.note)));
        li.classList.toggle('held', worn === key);
        if (gear) {
          const fee = feeOf(gear.level, realms, eased);
          act('hold', say(worn === key ? ['換回隨身佩劍', 'Unequip'] : ['拿起', 'Equip']));
          if (gear.level < TOP) act('enhance', say(['強化到 +', 'Enhance to +']) + (gear.level + 1) + say(['　', ' · ']) + (fee ? money(fee) : say(['這次免費', 'Free this once'])) + say(['　成功率 ', ' · ']) + Math.round(odds[gear.level] * 100) + '%', col >= fee);
          if (gear.left < a.wear) act('repair', say(['修理　', 'Repair · ']) + money(fixOf(key, gear.left, realms)), col >= fixOf(key, gear.left, realms));
          if (gear.left <= 0) li.append(make('small', say(['刃口全崩了，攻擊剩一半，特性也沒了。修好才會恢復。', 'The edge is gone. Half the attack and no traits until it is repaired.'])));
        } else {
          const shut = shortOf(key, realms),
            list = Object.entries(a.items).map(([id, n]) => ({ id, n, have: Math.min(n, host.has(id)) })),
            line = make('small', '');
          list.forEach(({ id, n, have }, i) => {
            if (i) line.append(say(['、', ', ']));
            const node = make(have < n ? 'i' : 'span', say([loot[id].name_zh, loot[id].name_en]) + ' ' + have + '/' + n + (have < n ? say(['（', ' (']) + say(sources[id]) + say(['）', ')']) : ''));
            line.append(node);
          });
          li.append(line);
          if (shut.length) li.append(make('small', say(['要先打通：', 'Clear first: ']) + shut.map((r) => say(elements[r])).join(say(['、', ', ']))));
          act('craft', say(['打造　', 'Forge · ']) + money(priceOf(key, realms)), !shut.length && col >= priceOf(key, realms) && list.every((o) => o.have >= o.n));
        }
        li.append(acts);
        return li;
      }),
    );
    if (last) box.querySelector(`[data-act="${last}"]`)?.focus({ preventScroll: true });
  }
  async function take(verb, key) {
    if (busy) return;
    busy = true;
    const was = host.rack(),
      r = await host.smith(verb, verb === 'hold' && was.worn === key ? '' : key).finally(() => (busy = false));
    if (!box.open) return;
    const { owned, worn } = host.rack(),
      name = say(arms[key].name),
      words = {
        craft: ['打好了：' + name, 'Forged: ' + name],
        enhance: r.success ? ['成了。' + name + ' +' + owned[key]?.level, 'It took. ' + name + ' +' + owned[key]?.level] : ['這一爐沒成。等級沒掉，耐久少了一些', 'It didn’t take. The level holds, but the edge lost some durability'],
        repair: ['修好了', 'Repaired'],
        hold: worn ? ['拿起了' + name, 'Equipped: ' + name] : ['換回隨身佩劍', 'Back to your own sword'],
      };
    part('footer p').textContent = r.ok ? say(words[verb]) : r.why;
    if (!r.ok) host.sound('denied');
    else if (verb === 'hold') host.sound('pick');
    else for (const k of [0, 1, 2]) setTimeout(() => host.sound('parry', { pitch: 0.8 + k * 0.06, gain: r.success === false && k === 2 ? 0.3 : 0.7 }), k * 230);
    draw();
  }
  part('footer button').onclick = () => box.close();
  box.addEventListener('click', (e) => e.target === box && box.close());
  box.addEventListener('close', () => host.close());
  box.addEventListener('keydown', (e) => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    const list = [...part('ul').querySelectorAll('button')],
      k = e.key.toLowerCase(),
      go = { arrowdown: 1, arrowright: 1, arrowup: -1, arrowleft: -1 }[k];
    if (go) list[(list.indexOf(document.activeElement) + go + list.length) % list.length].focus();
    else if (k === 'f' && !e.repeat) box.close();
    else return;
    e.preventDefault();
  });
  return {
    get open() {
      return box.open;
    },
    show() {
      part('h2').textContent = say(['瑪拉的工作台', 'Marla’s Workbench']);
      part('footer p').textContent = say(['方向鍵選，Enter 決定，F 離開', 'Arrows choose, Enter confirms, F leaves']);
      part('footer button').textContent = say(['離開', 'Leave']);
      draw();
      if (!box.open) box.showModal();
      part('ul button').focus({ preventScroll: true });
    },
    shut: () => box.open && box.close(),
  };
}
