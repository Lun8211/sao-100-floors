// 店鋪的視窗。貨品和價錢在 wares.js，付帳由 systems.js 處理，這裡只負責選和顯示。
import { about, accepts, offerFor, priceOf, shelves } from './wares.js';

// host：en、realms()、pack()、have(id)、rations(id)、buy(who, id)、sell(who, id)、done(id)、sound(name)、close()。
export function createCounter(host) {
  const say = (pair) => pair[+host.en],
    box = Object.assign(document.createElement('dialog'), { id: 'counter', innerHTML: '<header><h2></h2><button type="button" class="beside"></button><span><b></b> Col</span></header><div class="side" role="group"><button type="button"></button><button type="button"></button></div><ul></ul><footer><p role="status"></p><button type="button"></button></footer>' }),
    part = (q) => box.querySelector(q);
  document.body.append(box);
  let who = null,
    busy = false,
    // 正在賣東西，以及等著再按一次的是哪一樣。
    selling = false,
    armed = null;
  const held = { mat_f043_silk_oil: 'tender', cons_f043_potion_high: 'high', cons_f043_potion_mid: 'mid', cons_f043_heal_crystal: 'gem', cons_f043_antidote_crystal: 'cure', cons_f043_teleport_crystal: 'home', tool_f043_beat_watch: 'watch', cons_f043_cool_salve: 'salve', mat_f043_calibration_cog: 'cog', mat_f043_canvas: 'canvas', cons_f043_pure_honey: 'honey', cons_f043_wax_earplugs: 'plugs', cons_f043_salt_pack: 'salt', cons_f043_cryo_straps: 'straps', mat_f043_silver_bell: 'bell', mat_f043_porcelain_glaze: 'glaze', cons_f043_wood_pattens: 'pattens', cons_f043_water_skin: 'water', refill: 'oil' };
  const money = () => (part('b').textContent = host.pack().col.toLocaleString('en-US'));
  // 賣的那一面。只列手上有、這間店也收的。
  const mine = () => accepts(who).filter((id) => host.have(id) > 0);
  function offers() {
    const list = mine(),
      at = [...part('ul').querySelectorAll('button')].indexOf(document.activeElement);
    if (!list.includes(armed)) armed = null;
    part('ul').replaceChildren(
      ...list.map((id, i) => {
        const n = host.have(id),
          { col, given } = offerFor(who, id, n, host.rations(id)),
          li = document.createElement('li');
        li.dataset.id = id;
        li.classList.toggle('armed', armed === id);
        li.innerHTML = `<button type="button"><kbd>${i + 1}</kbd><span><strong></strong><small></small></span><em></em></button>`;
        li.querySelector('strong').textContent = say(about[id].name);
        li.querySelector('small').textContent = say(['手上 ', 'You have ']) + n + (given ? say(['　補給箱的配給品，只收原價一成', '　Crate rations sell for only 10%']) : say(['　照原價四成收', '　Bought back at 40%']));
        li.querySelector('em').textContent = armed === id ? say(['再按一次賣出 ', 'Press again: ']) + '+' + col.toLocaleString('en-US') : '+' + col.toLocaleString('en-US') + ' Col';
        li.firstChild.onclick = () => give(id, given);
        return li;
      }),
      ...(list.length ? [] : [Object.assign(document.createElement('li'), { className: 'none', textContent: say(['身上沒有這間店收的東西', 'You have nothing this shop buys']) })]),
    );
    money();
    const rows = part('ul').querySelectorAll('button');
    if (at >= 0) (rows[Math.min(at, rows.length - 1)] ?? part('.side button:last-child')).focus({ preventScroll: true });
  }
  // 第一下只問一次，再按才賣。接著可以連賣同一樣，價錢變了就重新問。
  async function give(id, given) {
    if (busy) return;
    if (armed !== id) {
      armed = id;
      host.sound('pick');
      return offers();
    }
    busy = true;
    const r = await host.sell(who, id).finally(() => (busy = false));
    if (!box.open || !selling) return;
    part('footer p').textContent = r.ok ? say(['賣出 ', 'Sold: ']) + say(about[id].name) + '　+' + r.gain.toLocaleString('en-US') + ' Col' : r.why;
    host.sound(r.ok ? 'confirm' : 'denied');
    const n = host.have(id);
    if (!r.ok || (n && offerFor(who, id, n, host.rations(id)).given !== given)) armed = null;
    offers();
    if (r.ok) part(`[data-id="${id}"] button`)?.classList.add('done');
  }
  function turn(on) {
    if (busy || on === selling || (on && !accepts(who).length)) return;
    selling = on;
    api.show(who, on);
  }
  function stock() {
    const pack = host.pack();
    [...part('ul').children].forEach((li) => {
      const { id } = li.dataset,
        n = pack[held[id]];
      li.querySelector('small').textContent = say(about[id].note) + (id in held ? say(['　目前 ', '　You have ']) + n : '');
      li.firstChild.setAttribute('aria-disabled', priceOf(who, id, host.realms(), host.side()) > pack.col);
    });
    money();
  }
  async function take(id) {
    if (busy) return;
    busy = true;
    const r = await host.buy(who, id).finally(() => (busy = false));
    if (!box.open) return;
    const name = say(about[id].name),
      row = part(`[data-id="${id}"] button`);
    part('footer p').textContent = r.ok ? say(['買下 ', 'Bought: ']) + name : r.why;
    if (r.ok) {
      host.done(id);
      row.classList.remove('done');
      void row.offsetWidth;
      row.classList.add('done');
    }
    host.sound(r.ok ? 'pick' : 'denied');
    stock();
  }
  part('.side').onclick = (e) => {
    const k = [...part('.side').children].indexOf(e.target.closest('button'));
    if (k >= 0) turn(k === 1);
  };
  part('.beside').onclick = () => !busy && shelves[who].beside && api.show(shelves[who].beside, selling);
  part('footer button').onclick = () => box.close();
  box.addEventListener('click', (e) => e.target === box && box.close());
  box.addEventListener('close', () => host.close());
  box.addEventListener('keydown', (e) => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey) return;
    const list = [...part('ul').querySelectorAll('button')],
      k = e.key.toLowerCase();
    if (k === 'arrowdown' || k === 'arrowup') {
      const n = list.indexOf(document.activeElement) + (k === 'arrowdown' ? 1 : -1);
      list[(n + list.length) % list.length]?.focus();
    } else if (k === 'arrowleft' || k === 'arrowright') turn(k === 'arrowright');
    else if (k === '0' && !e.repeat) part('.beside').click();
    else if (/^[1-9]$/.test(k) && !e.repeat) list[k - 1]?.click();
    else if (k === 'f' && !e.repeat) box.close();
    // 按住不放不會連買連賣。
    else if (e.repeat && (k === 'enter' || k === ' '));
    else return;
    e.preventDefault();
  });
  const api = {
    get open() {
      return box.open;
    },
    show(id, sell = false) {
      who = id;
      selling = sell && accepts(id).length > 0;
      armed = null;
      const { name, list, beside } = shelves[id],
        turn = part('.beside');
      turn.hidden = !beside || selling;
      if (beside) turn.textContent = '0　' + say(shelves[beside].name);
      part('h2').textContent = say(name);
      // 只賣不收的地方沒有這兩顆鈕。
      const side = part('.side');
      side.hidden = !accepts(id).length;
      side.setAttribute('aria-label', say(['買或賣', 'Buy or sell']));
      [['買', 'Buy'], ['賣', 'Sell']].forEach((word, i) => {
        side.children[i].textContent = say(word);
        side.children[i].setAttribute('aria-pressed', selling === !!i);
      });
      part('footer p').textContent = selling ? say(['按兩下賣出一個，左右鍵換買賣', 'Press twice to sell one. Left and right switch sides']) : side.hidden ? say(['數字鍵購買，F 離開', 'Number keys buy, F leaves']) : say(['數字鍵購買，左右鍵換買賣，F 離開', 'Number keys buy, left and right switch sides, F leaves']);
      part('footer button').textContent = say(['離開', 'Leave']);
      if (selling) {
        offers();
        if (!box.open) box.showModal();
        return (part('ul button') ?? part('.side button:last-child')).focus({ preventScroll: true });
      }
      part('ul').replaceChildren(
        ...Object.keys(list).map((item, i) => {
          const price = priceOf(id, item, host.realms(), host.side()),
            li = document.createElement('li');
          li.dataset.id = item;
          li.innerHTML = `<button type="button"><kbd>${i + 1}</kbd><span><strong></strong><small></small></span><em></em></button>`;
          li.querySelector('strong').textContent = say(about[item].name);
          li.querySelector('em').textContent = price.toLocaleString('en-US') + ' Col';
          li.firstChild.onclick = () => take(item);
          return li;
        }),
      );
      stock();
      if (!box.open) box.showModal();
      part('ul button').focus({ preventScroll: true });
    },
    shut: () => box.open && box.close(),
  };
  return api;
}
