// 隨身小包的視窗。東西和換裝的規則在 carry-plan.js，這裡只負責列出來和按下去。
import { nut, setIds, slots, wear, haveOf } from './carry-plan.js';

// host：en、pack()、bag()（花茶在這裡）、outfit()、zone()、use(id)、outfitTo(id)、refit(id, slot, have)、manual()、sound(name)、close()。
export function createSatchel(host) {
  const say = (pair) => pair[+host.en],
    box = Object.assign(document.createElement('dialog'), { id: 'satchel', innerHTML: '<header><h2></h2><span></span></header><ul></ul><h3></h3><div class="sets"></div><label><input type="checkbox"><span></span></label><footer><p role="status"></p><button type="button"></button></footer>' }),
    part = (q) => box.querySelector(q);
  document.body.append(box);
  let busy = false;
  const rows = () => {
    const pack = host.pack(),
      bag = host.bag();
    return [
      { id: 'watch', n: pack.watch, name: ['黃銅節拍懷表', 'Brass Beat Watch'], note: ['帶在身上就有用：吊橋落下時倒數八秒，雙梯對拍時提醒你踩下去。', 'Works while you carry it: counts down the bridges and marks the beat at the twin stairs.'], worn: true },
      { id: 'tea', n: bag.tea ?? 0, name: ['星芒五色花茶', 'Five-Colour Flower Tea'], note: ['十五分鐘內異常狀態抗性 +20%。', 'Ailment resistance +20% for 15 minutes.'] },
      { id: 'brew', n: bag.brew ?? 0, name: ['濃泡五色花茶', 'Long-Steeped Flower Tea'], note: ['三十分鐘內異常狀態抗性 +20%。', 'Ailment resistance +20% for 30 minutes.'] },
      { id: 'cure', n: pack.cure, key: 'Y', name: ['全解毒結晶', 'Antidote Crystal'], note: ['身上的異常立刻全部解掉。', 'Clears every ailment at once.'] },
      { id: 'home', n: pack.home, name: ['轉移結晶（五梭城）', 'Teleport Crystal (City of Five Shuttles)'], note: ['傳回轉移門廣場。圓廳裡和有敵人追著時用不了。', 'Back to the teleport plaza. Not in the Crown Hall, and not with enemies on you.'] },
      { id: 'group', n: pack.group, name: ['行會集體轉移結晶', 'Guild Group Teleport Crystal'], note: ['整隊一起撤回廣場。限制相同。', 'Takes the whole party back to the plaza. Same limits.'] },
      { id: 'nut', n: pack.nut, key: 'N', name: ['響殼空心果', 'Rattle-Shell Nut'], note: [`往前丟，附近最近的一隻小怪會過去看 ${nut.hold} 秒。`, `Throw it ahead and the nearest small foe goes to look for ${nut.hold} seconds.`] },
    ];
  };
  function draw() {
    const list = rows().filter((o) => o.n > 0),
      out = host.outfit(),
      have = Object.entries(haveOf(host.pack())).filter(([, on]) => on).map(([k]) => k),
      on = wear(haveOf(host.pack()), out, host.zone()),
      held = document.activeElement?.dataset?.act;
    part('h2').textContent = say(['隨身小包', 'Satchel']);
    part('footer button').textContent = say(['關上', 'Close']);
    part('ul').replaceChildren(
      ...(list.length ? list : [{ empty: true }]).map((o) => {
        const li = document.createElement('li');
        if (o.empty) return (li.textContent = say(['裡面還是空的。露娜賣結晶，金街的鐘錶鋪賣懷表，木街的茶葉鋪賣花茶。', 'Nothing in here yet. Luna sells crystals, the watch shop on Rivet Street sells watches, and the tea shop on Wood Avenue sells flower tea.'])), (li.className = 'none'), li;
        li.innerHTML = '<button type="button"><kbd></kbd><span><strong></strong><small></small></span><em></em></button>';
        const b = li.firstChild;
        b.dataset.act = o.id;
        b.disabled = !!o.worn;
        li.querySelector('kbd').textContent = o.key ?? '';
        li.querySelector('strong').textContent = say(o.name);
        li.querySelector('small').textContent = say(o.note);
        li.querySelector('em').textContent = o.worn ? say(['帶著', 'Carried']) : '×' + o.n;
        b.onclick = () => press(() => host.use(o.id));
        return li;
      }),
    );
    part('h3').textContent = say(['換裝', 'Outfits']);
    part('.sets').replaceChildren(
      ...setIds.map((id, i) => {
        const n = document.createElement('section'),
          pair = out[id].split('+');
        n.className = out.now === id ? 'on' : '';
        n.innerHTML = '<button type="button"><kbd></kbd><span></span></button><button type="button"></button><button type="button"></button>';
        const [use, ...spots] = n.children;
        use.firstChild.textContent = 4 + i;
        use.lastChild.textContent = say(out.now === id ? ['穿著', 'Worn'] : ['換上', 'Wear']);
        use.dataset.act = 'set-' + id;
        use.onclick = () => press(() => host.outfitTo(id));
        ['feet', 'trinket'].forEach((slot, k) => {
          const got = have.filter((o) => o in slots[slot]);
          spots[k].dataset.act = id + slot;
          spots[k].textContent = got.includes(pair[k]) ? say(slots[slot][pair[k]]) : say(got.length ? ['選一件', 'Choose'] : slot === 'feet' ? ['沒有靴子', 'No boots'] : ['沒有飾品', 'No trinket']);
          spots[k].disabled = !got.length || (got.length === 1 && got[0] === pair[k]);
          spots[k].title = say(['換下一件', 'Next piece']);
          spots[k].onclick = () => press(() => host.refit(id, slot, have));
        });
        return n;
      }),
    );
    part('label input').checked = !out.manual;
    part('label span').textContent = say(['進境域時自動換上那裡要用的裝備', 'Change into the right gear when I enter a realm']);
    const names = [on.feet && slots.feet[on.feet], on.trinket && slots.trinket[on.trinket]].filter(Boolean);
    part('header span').textContent = names.length ? say(['身上：', 'Wearing: ']) + names.map(say).join(say(['、', ', '])) : '';
    if (held) part(`[data-act="${held}"]`)?.focus({ preventScroll: true });
  }
  async function press(fn) {
    if (busy) return;
    busy = true;
    // use 傳回要說的話，或傳回 true 表示已經走開。
    const r = await Promise.resolve(fn()).finally(() => (busy = false));
    if (!box.open) return;
    if (Array.isArray(r)) part('footer p').textContent = say(r);
    host.sound(r === false || Array.isArray(r) ? 'denied' : 'confirm');
    draw();
  }
  part('label input').onchange = () => press(host.manual);
  part('footer button').onclick = () => box.close();
  box.addEventListener('click', (e) => e.target === box && box.close());
  box.addEventListener('close', () => host.close());
  box.addEventListener('keydown', (e) => {
    if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
    const k = e.key.toLowerCase();
    if (['4', '5', '6'].includes(k)) press(() => host.outfitTo(setIds[k - 4]));
    else if (k === 'i' || k === 'f') box.close();
    else return;
    e.preventDefault();
  });
  return {
    get open() {
      return box.open;
    },
    show() {
      part('footer p').textContent = say(['4、5、6 換裝，I 關上', '4, 5 and 6 change outfits, I closes']);
      draw();
      if (!box.open) box.showModal();
      (part('ul button:not(:disabled)') ?? part('footer button')).focus({ preventScroll: true });
    },
    shut: () => box.open && box.close(),
  };
}
