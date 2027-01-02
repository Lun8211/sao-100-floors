// 小遊戲的視窗：釣魚、打鐵、調藥、料理用共用的小遊戲（S24），撬鎖用共用解謎（S18）。做完把結果交回去，規則不在這裡。
import { createLockpick } from '../../shared/puzzles/puzzles.js';

const { min, max, PI } = Math;
const chest = { id: 'silver_chest', name: '密封鐵箱', item: 'silver_chest', rarity: 'common', zones: ['lake'], size: [48, 48], strength: 0.72, wait: [2, 4], nibbles: [1, 2], biteWindow: 0.95, pattern: ['rest', 'swim', 'rest', 'dart'], minCast: 0, cue: '影子方方正正，拉起來很沉，但是不會掙扎。' };
const names = {
  fishing: ['水門垂釣', 'Fishing at the Water Gate'],
  chest: ['釣起遺物箱', 'Raise the Chest'],
  smithing: ['打鐵', 'At the Anvil'],
  alchemy: ['調藥', 'At the Still'],
  cooking: ['料理', 'At the Griddle'],
  lock: ['貨棧的鎖', 'The Depot Lock'],
  watch: ['修懷錶', 'Mend a Watch'],
  knot: ['水手結', 'A Sailor’s Knot'],
  griddle: ['掌鍋', 'At the Griddle'],
};
// 聽準時機按下去的幾種。each 是每一下隔幾秒，zone 是前後容許多少秒，words 是每一下做什麼。
const beats = {
  watch: { count: 3, each: 2.6, zone: 0.24, words: [['夾出金砂', 'Pick out the gold grit'], ['對齊游絲', 'Align the hairspring'], ['合蓋上鍊', 'Close it and wind it']] },
  knot: { count: 5, each: 1, zone: 0.2, words: [['繞', 'Loop'], ['穿', 'Thread'], ['壓', 'Press'], ['翻', 'Turn'], ['拉緊', 'Pull tight']] },
  griddle: { count: 5, each: 3.4, zone: 0.34, words: [['翻面，淋蜜', 'Flip and pour the honey']] },
};
const scale = [293.66, 329.63, 440, 369.99, 587.33];
// host：en、sound(name, o)、note(hz)、close()。
export function createPastime(host) {
  const say = (zh, en) => (host.en ? en : zh),
    box = Object.assign(document.createElement('dialog'), { id: 'pastime', innerHTML: '<header><h2></h2><button type="button"></button></header><div></div>' }),
    part = (q) => box.querySelector(q);
  box.setAttribute('aria-labelledby', 'pastime-name');
  part('h2').id = 'pastime-name';
  document.body.append(box);
  let live = null,
    finish = null,
    result = null;
  part('header button').onclick = () => box.close();
  box.addEventListener('close', () => {
    live?.destroy();
    live = null;
    part('div').replaceChildren();
    host.close();
    finish?.(result);
    finish = null;
  });
  // 轉盤對準刻槽，指針走進時間窗再按下。摸得到的聲音用顏色和文字寫出來。
  function lock(home) {
    const game = createLockpick({ tier: 2, now: () => performance.now() }),
      cycle = game.opts.cycle;
    home.innerHTML = '<div class="lock"><svg viewBox="-110 -110 220 220" role="img"><circle r="96"/><circle r="70"/><path class="hole" d="M-9 34L-6 6A14 14 0 1 1 6 6L9 34Z"/><g class="pin"><path d="M0-94V-52"/><circle cy="-46" r="7"/></g></svg><p aria-live="polite"></p><label><span></span><input type="range" min="0" max="359" step="1" value="0"></label><div class="beat"><i></i><b></b></div><button type="button"></button></div>';
    const at = (q) => home.querySelector(q),
      dial = at('input'),
      word = at('p');
    at('svg').setAttribute('aria-label', say('鎖孔', 'The lock'));
    at('label span').textContent = say('轉動撬針', 'Turn the pick');
    at('.lock > button').textContent = say('壓下（F）', 'Press (F)');
    let raf = 0,
      open = false;
    const off = () => {
      const s = game.state.slots[game.state.stage];
      return s ? ((+dial.value - s.angle + 540) % 360) - 180 : 0;
    };
    const tell = (zh, en) => (word.textContent = say(zh, en));
    tell(`一共 ${game.tier.stages} 道卡榫。轉到指針變亮，再等光點走進亮區`, `${game.tier.stages} pins. Turn until the pointer brightens, then wait for the dot to enter the lit zone`);
    const show = () => {
      raf = requestAnimationFrame(show);
      const s = game.state.slots[game.state.stage],
        near = open ? 1 : max(0, 1 - Math.abs(off()) / 70);
      at('.pin').setAttribute('transform', `rotate(${dial.value})`);
      at('.pin').style.color = near > 1 - game.tier.tolerance / 70 ? '#fff0b8' : `rgb(${70 + 90 * near},${76 + 34 * near},${84 - 40 * near})`;
      if (s) (at('.beat i').style.left = (100 * s.at) / cycle + '%', at('.beat i').style.width = (100 * game.tier.window) / cycle + '%');
      at('.beat b').style.left = (100 * game.beat()) / cycle + '%';
    };
    show();
    const press = () => {
      if (open) return;
      const r = game.attempt(+dial.value);
      if (!r.ok) return;
      if (r.result === 'miss') {
        host.sound('denied');
        const [a] = r.why;
        tell({ left: '再往右轉一點', right: '再往左轉一點', early: '壓得太早', late: '壓得太晚' }[a], { left: 'Turn further right', right: 'Turn further left', early: 'Too early', late: 'Too late' }[a]);
      } else if (r.result === 'pass') (host.sound('pick'), tell(`第 ${r.stage} 道開了`, `Pin ${r.stage} is set`));
      else {
        open = true;
        host.sound('confirm');
        tell('喀的一聲，鎖開了', 'A click, and the lock gives');
        result = { ok: true };
        setTimeout(() => box.open && box.close(), 900);
      }
    };
    at('.lock > button').onclick = press;
    const key = (e) => {
      if (e.key.toLowerCase() !== 'f' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      press();
    };
    box.addEventListener('keydown', key);
    dial.focus({ preventScroll: true });
    return { destroy: () => (cancelAnimationFrame(raf), box.removeEventListener('keydown', key)), game };
  }
  // 光點走到中間的刻度時按下。每一下早了、準了、晚了都算得出來。
  function timing(kind, home, song) {
    const plan = song ? { count: 24, each: 60 / song.bpm, zone: min(0.15, 21 / song.bpm), words: [['跟著拍子', 'Keep the beat']] } : beats[kind],
      { count, each, zone, words } = plan,
      lead = song ? 4 * each : 1.4,
      marks = Array(count).fill(null);
    home.innerHTML = `<div class="lock beat-game"><div class="lane"><b></b>${'<i></i>'.repeat(song ? 6 : 3)}</div><ol>${'<li></li>'.repeat(count)}</ol><p role="status"></p><button type="button"></button></div>`;
    const at = (q) => home.querySelector(q),
      word = at('p'),
      dots = [...home.querySelectorAll('.lane i')],
      pips = [...home.querySelectorAll('li')],
      btn = at('button'),
      start = performance.now() / 1000 + 0.4;
    btn.textContent = say('按下（F）', 'Press (F)');
    let raf = 0,
      told = -1,
      over = false;
    const when = (k) => start + lead + k * each,
      now = () => performance.now() / 1000;
    const judge = (k, how) => {
      marks[k] = how;
      pips[k].className = how;
      if (how !== 'hit') host.sound(how === 'miss' ? 'denied' : 'thud', { gain: 0.3 });
      else if (song) host.note(scale[k % 5]);
      else host.sound(kind === 'griddle' ? 'pick' : 'tell', { pitch: 1.6 });
      if (marks.every(Boolean)) finishUp();
    };
    function finishUp() {
      over = true;
      const n = (how) => marks.filter((m) => m === how).length,
        hits = n('hit');
      result = { hits, early: n('early'), late: n('late') + n('miss'), share: hits / count, ok: hits >= (kind === 'knot' ? 4 : kind === 'watch' ? 2 : 1), quality: hits === count ? 'perfect' : hits >= count - 1 ? 'good' : 'normal' };
      word.textContent = say(`${hits} / ${count} 下準`, `${hits} of ${count} on time`);
      btn.textContent = say('完成', 'Done');
      btn.onclick = () => box.close();
      btn.focus({ preventScroll: true });
    }
    const press = () => {
      if (over) return box.close();
      const t = now(),
        k = marks.findIndex((m, i) => !m && t < when(i) + zone);
      if (k < 0 || t < when(k) - each * 0.62) return;
      const off = t - when(k);
      judge(k, Math.abs(off) <= zone ? 'hit' : off < 0 ? 'early' : 'late');
    };
    const show = () => {
      raf = requestAnimationFrame(show);
      if (over) return;
      const t = now(),
        next = marks.findIndex((m) => !m);
      if (next >= 0 && t > when(next) + zone) return judge(next, 'miss');
      dots.forEach((d, i) => {
        const k = next + i,
          x = (when(k) - t) / (song ? 4 * each : 1.7);
        d.style.left = 50 + 50 * x + '%';
        d.hidden = k >= count || x > 1 || !!marks[k];
      });
      if (next !== told) ((told = next), (word.textContent = say(...words[next % words.length])));
    };
    show();
    btn.onclick = press;
    const key = (e) => {
      if (!['f', ' '].includes(e.key.toLowerCase()) || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      press();
    };
    box.addEventListener('keydown', key);
    btn.focus({ preventScroll: true });
    return { destroy: () => (cancelAnimationFrame(raf), box.removeEventListener('keydown', key)), press, wait: () => { const k = marks.findIndex((m) => !m); return k < 0 ? null : when(k) - now(); } };
  }
  async function craft(kind, home) {
    const [{ createMinigame }, { mountMinigamePanel }, data] = await Promise.all([import('../../shared/minigames/index.js'), import('../../shared/minigames/panel.js'), import('../../shared/minigames/sample-data.js')]);
    if (!box.open) return null;
    const type = kind === 'chest' ? 'fishing' : kind,
      opts = { chest: { species: [chest], zone: 'lake' }, fishing: { species: data.FISH.map(({ hours, weather, ...o }) => o), zone: 'lake' }, smithing: { recipe: data.SMITH_RECIPES[0] }, alchemy: { recipe: data.BREWS[0] }, cooking: { dish: data.DISHES[0] } }[kind],
      game = createMinigame(type, opts);
    return mountMinigamePanel(home, game, {
      reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      onDone(r) {
        result = { ok: ['success', 'skipped'].includes(r.status), quality: r.quality ?? 'normal', name: r.name };
        host.sound(result.ok ? 'confirm' : 'denied');
        part('header button').textContent = say('完成', 'Done');
        part('header button').focus({ preventScroll: true });
      },
    });
  }
  return {
    get open() {
      return box.open;
    },
    // kind：lock、chest、fishing、smithing、alchemy、cooking。中途關掉傳回 null。
    // song 另外帶曲名和每分鐘幾拍。
    async play(kind, song) {
      if (box.open) return null;
      result = null;
      const [zh, en] = song?.name ?? names[kind];
      part('h2').textContent = say(zh, en);
      part('header button').textContent = say('離開', 'Leave');
      box.showModal();
      const done = new Promise((next) => (finish = next)),
        home = part('div');
      try {
        live = kind === 'lock' ? lock(home) : song || kind in beats ? timing(kind, home, song) : await craft(kind, home);
      } catch (e) {
        console.error('[floor-043] pastime', e);
        home.textContent = say('載入失敗，請關掉再試一次', 'Loading failed. Close this and try again');
      }
      return done;
    },
    get live() {
      return live;
    },
    shut: () => box.open && box.close(),
  };
}
