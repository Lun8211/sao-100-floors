// 機關面板：題目與判定來自共用解謎模組（S18），這裡只管畫面與操作。第 16、33 層共用同一份。
// 四種：cows 轉盤鎖（猜數字）、bar 時機條、echo 照順序敲、lamps 閥門板。滑鼠、觸控、鍵盤都能玩，隨時能離開，答錯不扣東西。
// ai_assisted: true，human_reviewed: false。
import { createBullsCows, createTimingBar, createSequence, createLightsOut } from '../../shared/puzzles/puzzles.js';

const el = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e; };

/** 回傳 { show(題目, 解開後要做的事), open }。題目為 { type, title, lead, win, …各類型的設定 }，文字已經是玩家的語言 */
export function createRiddle({ L, sound, onOpen, onClose }) {
  const d = el('dialog', '', document.body), head = el('h2', '', d), lead = el('p', '', d), box = el('div', '', d), note = el('p', 'note', d), row = el('div', 'row', d), leave = el('button', '', row); d.id = 'riddle'; leave.type = 'button'; note.setAttribute('role', 'status');
  let raf = 0, wait = 0, keys = null, after = null, won = false, words = '';
  const button = (text, fn, cls = '', host = box, name = '') => { const b = el('button', cls, host, text); b.type = 'button'; b.onclick = fn; if (name) b.setAttribute('aria-label', name); return b; }, tell = s => { note.textContent = s; };
  const solve = () => { won = true; keys = null; cancelAnimationFrame(raf); box.querySelectorAll('button').forEach(b => { b.disabled = true; }); tell(words); sound.play('win2'); leave.textContent = L('好了', 'Done'); leave.className = ''; leave.focus({ preventScroll: true }); };

  const KIND = {
    /** 轉盤鎖：每輪一個數字，全部不同。試五次還不開，鎖舌會鬆，直接看得出一位 */
    cows({ n = 3, code = '' }) {
      const pool = [...'0123456789']; let k = 0; const rng = code ? () => { const i = pool.indexOf(code[k++]), v = (i + .5) / pool.length; pool.splice(i, 1); return v; } : Math.random; // 有固定答案時，讓共用模組剛好抽到它
      const g = createBullsCows({ length: n, unique: true, maxTries: 0, hintAfter: 5, rng }), dial = Array.from({ length: n }, (_, i) => i + 1), wheels = el('div', 'wheels', box); let at = 0;
      const paint = () => cells.forEach((c, i) => { c.b.textContent = dial[i]; c.w.classList.toggle('at', i === at); }), spin = (i, k) => { at = i; dial[i] = (dial[i] + k + 10) % 10; sound.play('tick'); paint(); };
      const cells = dial.map((v, i) => { const w = el('div', 'wheel', wheels); button('▲', () => spin(i, 1), 'alt', w, L(`第 ${i + 1} 輪加一`, `Wheel ${i + 1} up`)); const b = el('b', '', w, v); button('▼', () => spin(i, -1), 'alt', w, L(`第 ${i + 1} 輪減一`, `Wheel ${i + 1} down`)); return { w, b }; });
      const go = () => { const r = g.input(dial.join('')); if (!r.ok) { tell(L('刻痕說每一輪的數字都不一樣', 'The marks say no two wheels share a number')); sound.play('tick'); return; }
        const li = el('li'); for (const c of dial) el('b', '', li, c); el('span', '', li, L(`${r.a} 個位置也對，${r.b} 個只是數字對`, `${r.a} in place, ${r.b} in the wrong place`)); list.prepend(li); if (r.solved) { sound.play('wood2'); solve(); return; } sound.play('wood'); const h = g.canHint() && g.hint(); tell(h?.ok ? L(`鎖舌鬆了一下：第 ${h.pos + 1} 輪是 ${h.digit}`, `The bolt gives a little: wheel ${h.pos + 1} is ${h.digit}`) : L('扳不動', 'It will not turn')); };
      button(L('扳開', 'Pull'), go, 'go'); const list = el('ol', 'tries', box); paint(); keys = c => { if (c === 'ArrowUp' || c === 'KeyW') spin(at, 1); else if (c === 'ArrowDown' || c === 'KeyS') spin(at, -1); else if (c === 'ArrowLeft' || c === 'KeyA') { at = (at + n - 1) % n; paint(); } else if (c === 'ArrowRight' || c === 'KeyD') { at = (at + 1) % n; paint(); } else if (/^(Digit|Numpad)\d$/.test(c)) { dial[at] = +c.at(-1); at = (at + 1) % n; sound.play('tick'); paint(); } else if (c === 'Enter' || c === 'Space') go(); else return false; return true; };
    },
    /** 時機條：指針進到亮處的時候按下去；越後面越快，亮處也越窄 */
    bar({ rounds = 3, speed = .5, zone = .12, hit = 'wood2' }) {
      const bar = el('div', 'tbar', box), area = el('i', 'zone', bar), ptr = el('i', 'ptr', bar), dots = el('div', 'dots', box); let n = 0, g = null; for (let i = 0; i < rounds; i++) el('i', '', dots);
      const next = () => { g = createTimingBar({ speed: speed * (1 + n * .2), zone: zone * (1 - n * .1), attempts: 1 }); area.style.left = (g.state.target - g.opts.zone) * 100 + '%'; area.style.width = g.opts.zone * 200 + '%'; }, tick = () => { ptr.style.left = g.pointer() * 100 + '%'; raf = requestAnimationFrame(tick); };
      const go = () => { if (won) return; const r = g.input(); if (!r.ok) return; if (r.solved) { dots.children[n++].className = 'on'; sound.play(hit); if (n >= rounds) { solve(); return; } tell(r.quality === 'normal' ? L('還行', 'Close enough') : L('正中', 'Clean')); } else { sound.play('wood'); tell(L('沒對上，再來', 'Missed. Again')); } next(); };
      button(L('就是現在', 'Now'), go, 'go'); bar.onpointerdown = go; next(); tick(); keys = c => (['Space', 'Enter', 'KeyE'].includes(c) ? (go(), true) : false);
    },
    /** 照順序敲：先聽一遍，再照著敲回去。敲錯就從頭聽 */
    echo({ n = 4, pads = [] }) {
      const g = createSequence({ length: n, symbols: pads.map((_, i) => String(i)), maxFails: 0 }), host = el('div', 'pads', box); let busy = false;
      const flash = i => { const b = keysOf[i]; b.classList.add('on'); sound.play(pads[i].snd || 'tick', pads[i].k); setTimeout(() => b.classList.remove('on'), 330); }, play = () => { busy = true; tell(L('先聽', 'Listen')); g.show().forEach((s, i) => { wait = setTimeout(() => flash(+s), 420 + i * 620); }); wait = setTimeout(() => { busy = false; tell(L('換你', 'Your turn')); }, 420 + n * 620); };
      const go = i => { if (busy || won) return; flash(i); const r = g.input(String(i)); if (r.solved) solve(); else if (!r.correct) { busy = true; wait = setTimeout(play, 700); tell(L('不對，再聽一次', 'Not quite. Listen again')); } else tell(`${r.step} / ${n}`); };
      const keysOf = pads.map((p, i) => button(p.name, () => go(i), 'pad', host)); button(L('再聽一次', 'Hear it again'), () => { if (!busy) { g.state.step = 0; play(); } }, 'alt'); play(); keys = c => { const k = /^(Digit|Numpad)([1-9])$/.exec(c); if (!k || !pads[k[2] - 1]) return false; go(k[2] - 1); return true; };
    },
    /** 閥門板：轉一個，上下左右也跟著動。全部關上才算數 */
    lamps({ size = 3, presses = 3, snd = 'creak' }) {
      const g = createLightsOut({ size, presses, hintAfter: 0 }), host = el('div', 'valves', box); host.style.gridTemplateColumns = `repeat(${size}, 1fr)`; let at = 0;
      const cells = Array.from({ length: size * size }, (_, i) => button('', () => go(i), 'valve', host)), paint = () => cells.forEach((b, i) => { const on = !!g.state.grid[i]; b.classList.toggle('on', on); b.classList.toggle('at', i === at); b.setAttribute('aria-label', L(`第 ${(i / size | 0) + 1} 排第 ${i % size + 1} 個，${on ? '還開著' : '已關上'}`, `Row ${(i / size | 0) + 1}, valve ${i % size + 1}, ${on ? 'open' : 'shut'}`)); });
      const go = i => { if (won) return; at = i; const r = g.input(i % size, i / size | 0); sound.play(snd); paint(); if (r.solved) solve(); else tell(L(`還有 ${g.state.grid.filter(Boolean).length} 個開著`, `${g.state.grid.filter(Boolean).length} still open`)); }; paint();
      keys = c => { const k = { ArrowUp: -size, KeyW: -size, ArrowDown: size, KeyS: size, ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 }[c]; if (k) { at = (at + k + size * size) % (size * size); paint(); return true; } if (c !== 'Space' && c !== 'Enter' && c !== 'KeyE') return false; go(at); return true; };
    },
  };
  leave.onclick = () => d.close();
  d.addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || e.code === 'Escape') return; if (e.target === leave && (e.code === 'Enter' || e.code === 'Space')) return; if (keys?.(e.code)) { e.preventDefault(); e.stopPropagation(); } });
  d.addEventListener('close', () => { if (d.open) return; cancelAnimationFrame(raf); clearTimeout(wait); keys = null; box.replaceChildren(); onClose?.(); const f = after; after = null; if (won) f?.(); });
  return { dialog: d, get open() { return d.open; }, show(q, done) { if (d.open) return; won = false; after = done; words = q.win; head.textContent = q.title; lead.textContent = q.lead || ''; box.replaceChildren(); box.className = 'box as-' + q.type; tell(''); leave.textContent = L('先不弄了', 'Leave it'); leave.className = 'alt'; onOpen?.(); d.showModal(); KIND[q.type](q); (box.querySelector('.go') || box.querySelector('button'))?.focus({ preventScroll: true }); } };
}
