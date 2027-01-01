// 團長戰的 HUD：沿用正式 Demo，加上極光斷與第四階段的說明列、裂口的倒數、隊友倒下
import { createHud as make } from '../ui/hud.mjs';
import { leadOf } from '../ui/lead.mjs';
import { CFG, SAFE, SWORDS, chainOf } from './rules/config.mjs';
import { rootAt } from './rules/base.mjs';
import { nameOf } from './rules/arts.mjs';
import { aheadArt, hitsOf } from './rules/last-arts.mjs';
import { createRescue, rootLeft } from './rescue.mjs';
import { createRaidHud } from './raid-hud.mjs';
const ART_ROWS = [
    ['triple', ''],
    ['spin', ''],
    ['rush', ''],
    ['stance', ''],
    ['flurry', '＊'],
    ['fall', '＊'],
    ['cross', '＊'],
  ],
  HEAVY = ['triple3', 'flurry5', 'riposte', 'fall'];
// 落櫻斬的教學：連續兩次沒閃開才開始標方向，連續閃開兩次就收掉。重打一場也記得，不用再吃兩次
const lesson = { n: 0, miss: 0, ok: 0, on: false };
export function learn(P, L = lesson) {
  if (P.length < L.n) L.n = 0;
  for (; L.n < P.length; L.n++) {
    const good = ['dodge', 'avoid'].includes(P[L.n].r);
    L.miss = good ? 0 : L.miss + 1;
    L.ok = good ? L.ok + 1 : 0;
    if (L.miss >= 2) L.on = true;
    if (L.ok >= 2) L.on = false;
  }
  return L.on;
}
// 血條旁邊那一格字，正式 Demo 的介面和這裡都會寫。以前是它先寫「可切換」、這裡再改回「睡著」，每一格兩次：
// 看起來沒變，手機卻每一格都要重新排版、重畫介面（2026-12-27 第 19 場：介面剛變過的時候，掉格多八倍）。
// 改成只有一個出口：回傳的 say(字) 蓋在它上面，say(null) 還給它；字沒有變就不碰網頁
export function oneVoice(e, real = Object.getOwnPropertyDescriptor(globalThis.Node.prototype, 'textContent')) {
  let shown = real.get.call(e),
    theirs = shown,
    mine = null;
  const show = () => {
    const s = mine ?? theirs;
    if (s !== shown) real.set.call(e, (shown = s));
  };
  Object.defineProperty(e, 'textContent', {
    configurable: true,
    get: () => shown,
    set(v) {
      theirs = String(v);
      show();
    },
  });
  return over => {
    mine = over;
    show();
  };
}

export function createHud(o) {
  const hud = make(o),
    { t, camera } = o,
    $ = s => document.querySelector(s),
    V = new camera.position.constructor(),
    esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]),
    paint = hud.paint,
    update = hud.update;
  hud.paint = () => {
    paint();
    $('#moveRows').insertAdjacentHTML(
      'beforeend',
      [
        ...ART_ROWS,
        ['reverie', '＊'],
        ['aurora', '＊＊'],
        ['endgame', '＊＊'],
        ['finale', '＊＊＊'],
        ['sakura', '＊＊＊'],
        ['demise', '＊＊＊'],
        ['chop', '＊＊＊'],
        ['sweep', '＊＊＊'],
        ['thrust', '＊＊＊'],
        ['wild', '＊＊＊'],
      ]
        .map(
          ([k, n]) => `<tr><th>${esc(t('move.' + k))}${n}</th><td>${esc(t('tell.' + k))}</td><td>${esc(t('how.' + k))}</td></tr>`,
        )
        .join(''),
    );
  };
  hud.paint();
  // 血條下方兩列：被動「反天使」的十二格（一格對一根樁），與她正在出的那一招（名稱、連斬到第幾劍、前兩次附一句提示）
  const box = $('#boss');
  box.querySelector('#anti')?.remove();
  box.querySelector('#cast')?.remove();
  box.insertAdjacentHTML(
    'beforeend',
    `<div id="anti"><b></b>${'<i></i>'.repeat(CFG.arena.pillars)}<em></em></div><div id="cast"><strong></strong><span></span><em></em></div>`,
  );
  const anti = $('#anti'),
    cells = [...anti.querySelectorAll('i')],
    cast = $('#cast'),
    seen = {},
    C = { key: '', id: -1, anti: '' },
    set = (e, s) => {
      if (e._t !== s) {
        e._t = s;
        e.textContent = s;
      }
    };
  // 第二名隊友的血條、道具、單挑的倒數
  $('#team .two')?.remove();
  $('#team .ally').insertAdjacentHTML(
    'afterend',
    '<div class="unit ally two"><span class="who" data-i18n="hud.ally2"></span><div class="bar" id="bBar"><i></i></div><span class="info" id="bState"></span></div>',
  );
  $('#items')?.remove();
  $('#duel')?.remove();
  $('#hud').insertAdjacentHTML(
    'beforeend',
    '<div id="items" class="hud"><span><kbd>E</kbd><b data-i18n="item.potion"></b> <i></i></span><span><kbd>F</kbd><b data-i18n="item.crystal"></b> <i></i></span></div><div id="duel" class="hud" hidden><b></b><span></span></div>',
  );
  const roster = createRaidHud(o),
    pFill = $('#pBar i'),
    pSay = oneVoice($('#pState')),
    aFill = $('#aBar i'),
    aSay = oneVoice($('#aState')),
    rescue = createRescue(o),
    bBar = $('#bBar'),
    bFill = bBar.querySelector('i'),
    bState = $('#bState'),
    bSay = oneVoice(bState),
    stock = [...document.querySelectorAll('#items i')],
    duelBox = $('#duel'),
    labels = [...document.querySelectorAll('#team .two [data-i18n], #items [data-i18n]')],
    mark = $('#mark'),
    span = mark.querySelector('span'),
    bar = mark.querySelector('i'),
    msg = $('#msg');
  // 隊友與道具的字只有換語言才會變，看第一個就知道
  let shown = '';
  const name = () => {
    const now = t(labels[0].dataset.i18n);
    if (now === shown) return;
    shown = now;
    for (const e of labels) set(e, t(e.dataset.i18n));
  };
  function trio(g, on) {
    name();
    const a = g.ally2,
      k = Math.max(0, a.hp / a.max);
    bFill.style.transform = `scaleX(${k.toFixed(3)})`;
    bFill.style.background = k >= 0.5 ? '#8fdc5a' : k >= 0.2 ? '#f5c02e' : '#ee4438';
    set(
      bState,
      a.dead
        ? t('b4.fallen')
        : a.state === 'gone'
          ? t('hud.gone')
          : a.sealed
            ? t('hud.sealed')
            : a.state === 'sleep'
              ? t('hud.asleep')
              : a.state === 'bound'
                ? t('hud.bound')
                : a.tank
                  ? t('hud.tank')
                  : '',
    );
    // 睡著或被纏住：血條換成樹根剩多少，文字也寫出來
    for (const [who, fill, say] of [
      [g.player, pFill, pSay],
      [g.ally, aFill, aSay],
      [a, bFill, bSay],
    ]) {
      const left = rootLeft(who),
        box = fill.closest('.unit');
      box.classList.toggle('roots', left !== null);
      say(
        who === g.ally && who.dead
          ? t('b4.fallen')
          : left !== null
            ? t('hud.rootLeft', { what: t(who.state === 'sleep' ? 'hud.asleep' : 'hud.bound'), n: Math.ceil(left * 100) })
            : who === g.ally && who.sealed
              ? t('hud.sealed')
              : null,
      );
      if (left === null) continue;
      fill.style.transform = `scaleX(${left.toFixed(3)})`;
      fill._c = {};
    }
    set(stock[0], '×' + g.items.potion);
    set(stock[1], '×' + g.items.crystal);
    stock.forEach((e, i) => e.parentNode.classList.toggle('none', !g.items[i ? 'crystal' : 'potion']));
    const d = g.duel,
      show = !!d && on && !g.over && g.boss.state !== 'claim';
    if (duelBox.hidden === show) duelBox.hidden = !show;
    if (show) {
      set(duelBox.firstChild, t('duel.panel', { s: Math.ceil(CFG.duel.time - d.t) }));
      const key = 'd' + d.open;
      if (duelBox.lastChild._k !== key) {
        duelBox.lastChild._k = key;
        duelBox.lastChild.innerHTML = Array.from(
          { length: CFG.duel.need },
          (_, i) => `<i class="${i < d.open ? 'on' : ''}"></i>`,
        ).join('');
      }
    }
    rescue.update(g, on);
    roster.update(g, on);
    if (!mark.hidden && !['root', 'crack'].includes(g.boss.state)) mark.hidden = true; // 原本那一塊只留給她的主根與裂口
  }
  const lead = leadOf({ t, camera });
  function teach(g, on) {
    const b = g.boss,
      p = g.player,
      show =
        learn(g.stats.petals) &&
        on &&
        !g.over &&
        b.state === 'tele' &&
        b.move === 'petal' &&
        b.target === 'player' &&
        !(p.dodge && p.dodge.at >= b.teleAt);
    if (show) lead.show(p, SAFE[b.petal.k]);
    else lead.hide();
  }
  // 第四階段：反天使失效，同一列換成反英雄，一格一層
  function lone(g) {
    const n = g.hero?.n ?? 0,
      key = 'hero' + n + t('hero.name');
    if (key === C.anti) return;
    const more = C.anti.startsWith('hero') && n > +C.anti[4];
    C.anti = key;
    anti.hidden = false;
    anti.className = 'hero' + (n ? ' lit' : '') + (more ? ' pop' : '');
    set(anti.querySelector('b'), t('hero.name'));
    set(anti.querySelector('em'), n ? t('hero.power', { n: Math.round(CFG.hero.dmg * n * 100) }) : '');
    cells.forEach((e, i) => (e.className = i >= CFG.hero.most ? 'none' : i < n ? 'on' : ''));
  }
  function passive(g) {
    if (g.boss.bar === 3) return lone(g);
    const A = g.anti,
      lit = A?.lit ?? 0,
      gone = A ? A.slots.filter(s => s?.gone).length : 0,
      st = A?.state ?? 'off',
      key = [lit, gone, st, t('anti.name')].join();
    if (key === C.anti) return;
    const more = lit > +(C.anti.split(',')[0] || 0);
    C.anti = key;
    anti.hidden = st === 'off';
    anti.className = (st === 'broken' ? 'broken' : lit ? 'lit' : '') + (more ? ' pop' : '');
    set(anti.querySelector('b'), t('anti.name'));
    set(
      anti.querySelector('em'),
      st === 'broken' ? t('anti.broken') : lit ? t('anti.power', { n: lit * Math.round(CFG.sleep.power * 100) }) : '',
    );
    cells.forEach((e, i) => (e.className = i < gone ? 'gone' : i < lit ? 'on' : ''));
  }
  // 十三劍：從蓄力開始就寫出這一劍的名字，後面一排十三格（每組第四劍與第十三劍較大）
  function thirteen(g) {
    const f = g.boss.fin,
      at = f.phase === 'raise' ? 12 : ['caught', 'sheathe'].includes(f.phase) ? 13 : f.n,
      live = ['swords', 'raise'].includes(f.phase),
      key = 'xiii' + at + f.phase + t('b4.heavy');
    if (key === C.key) return;
    C.key = key;
    cast.classList.toggle('on', f.phase !== 'still');
    cast.classList.toggle('heavy', live && at < 12 && at % 4 === 3);
    set(cast.firstChild, live ? o.tr(SWORDS[at]) : t('move.finale'));
    set(cast.lastChild, live && at < 12 && at % 4 === 3 ? t('b4.heavy') : '');
    cast.children[1].innerHTML = SWORDS.map(
      (_, i) => `<i class="${(i < at ? 'done' : i === at && live ? 'now' : '') + (i % 4 === 3 || i === 12 ? ' big' : '')}"></i>`,
    ).join('');
  }
  // 連擊：名字、一排劍數（每一串的第一劍與最後一擊比較大），前兩次附一句提示
  function barrage(b) {
    const q = b.art,
      [ring] = aheadArt(b, 1);
    // 櫻滅打到空中，而且輪到最後一刀了，提示才換成「彈不開」：第二串還彈得開
    const shut = ring ? ring.shut : C.shut,
      key = 'art' + q.id + ':' + q.n + shut + t('move.' + q.k);
    if (key === C.key) return;
    C.key = key;
    C.shut = shut;
    if (C.id !== q.id) {
      C.id = q.id;
      seen[q.k] = (seen[q.k] || 0) + 1;
    }
    const list = hitsOf(q.k);
    cast.classList.add('on');
    cast.classList.toggle('heavy', q.n === list.length - 1);
    set(cast.firstChild, t('move.' + q.k));
    set(cast.lastChild, shut ? t('tip.shut') : seen[q.k] <= 2 ? t('tip.' + q.k) : '');
    cast.children[1].innerHTML = list
      .map((h, i) => `<i class="${(i < q.n ? 'done' : i === q.n ? 'now' : '') + (h.last || h.lead ? ' big' : '')}"></i>`)
      .join('');
  }
  function casting(g, on) {
    const xiii = on && !g.over && g.boss.state === 'finale' && !!g.boss.fin;
    if (xiii !== C.xiii) {
      C.xiii = xiii;
      document.body.classList.toggle('xiii', xiii);
    }
    if (xiii) return thirteen(g);
    const b = g.boss,
      k = b.move;
    if (on && !g.over && b.art) return barrage(b);
    const busy = on && !g.over && ['tele', 'strike'].includes(b.state) && !!CFG.moves[k]?.name,
      name = busy ? nameOf(k) : '',
      key = busy ? k + b.teleId + t('move.' + name) : '';
    if (key === C.key) return;
    C.key = key;
    cast.classList.toggle('on', busy);
    if (!busy) return;
    if (k === name && C.id !== b.teleId) {
      C.id = b.teleId;
      seen[k] = (seen[k] || 0) + 1;
    }
    const list = chainOf(name),
      at = list.indexOf(k),
      tip = t('tip.' + (k === 'riposte' ? k : name));
    cast.classList.toggle('heavy', HEAVY.includes(k));
    set(cast.firstChild, t('move.' + name));
    set(cast.lastChild, seen[name] <= 2 && !tip.startsWith('tip.') ? tip : '');
    cast.children[1].innerHTML =
      list.length > 1
        ? list
            .map((q, i) => `<i class="${(i < at ? 'done' : i === at ? 'now' : '') + (HEAVY.includes(q) ? ' big' : '')}"></i>`)
            .join('')
        : '';
  }
  // 離開庭院：蓋上去的字拿掉，別張地圖的介面用同一格
  hud.release = () => [pSay, aSay, bSay].forEach(say => say(null));
  hud.update = (dt, g, on) => {
    update(dt, g, on);
    passive(g);
    casting(g, on);
    teach(g, on);
    trio(g, on);
    const b = g.boss;
    if (b.air > 0.6) msg.classList.add('off'); // 她在空中時就在畫面上緣，訊息先讓開
    if (b.state === 'crack' && !g.over) {
      mark.hidden = false;
      const w = rootAt(b); // 裂口在她背後那截主根上
      V.set(w.x, 2.5, w.z).project(camera);
      span.textContent = t('hud.secs', { what: t('b4.strike'), s: Math.ceil(b.dur - b.t) });
      span._c = {};
      bar.style.transform = `scaleX(${(1 - b.t / b.dur).toFixed(3)})`;
      bar._c = {};
      // 放在裂口的右上方，不擋住光
      const x = Math.min(innerWidth - 80, Math.max(80, (V.x * 0.5 + 0.5) * innerWidth + mark.offsetWidth * 0.5 + 30)),
        // 訊息框還在的時候，標記排在它下面，不要疊在一起
        box = msg,
        top = box.classList.contains('off') ? 110 : box.getBoundingClientRect().bottom + mark.offsetHeight + 10,
        y = Math.min(innerHeight - 110, Math.max(top, (-V.y * 0.5 + 0.5) * innerHeight));
      mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  };
  return hud;
}
