// 輸入：鍵盤滑鼠、觸控、手把，統一成同一組意圖
export class Intent {
  constructor() { this.mx = this.my = this.lx = this.ly = 0; this.run = false; this.held = {}; this.buf = {}; this.T = 0; }
  // 普攻與劍技只保留最後一個意圖，翻滾可以撤回尚未出手的一擊。
  press(n) {
    const strike = n === 'atk' || n === 's1' || n === 's2';
    if (strike || n === 'roll') this.clearStrike();
    this.buf[n] = this.T + (strike ? .12 : .30);
  }
  clearStrike() { this.buf.atk = this.buf.s1 = this.buf.s2 = 0; }
  take(n, ok) { if (!ok || !(this.buf[n] > this.T)) return false; this.buf[n] = 0; return true; }
  clear() { this.buf = {}; this.mx = this.my = 0; this.run = false; }
  poll(dt) { this.T += dt; }
}
const KEY = { Space: 'roll', KeyJ: 'atk', KeyK: 's1', Digit1: 's1', KeyL: 's2', Digit2: 's2', KeyE: 'use', Enter: 'use', KeyR: 'potion', KeyF: 'switch', Tab: 'lock', KeyT: 'lock' };
export class Input extends Intent {
  constructor(cv, ui) {
    super(); this.cv = cv; this.ui = ui; this.k = {}; this.sens = 1; this.invY = false; this.touch = matchMedia('(pointer:coarse)').matches; this.pads = {}; this.stick = null; this.lookId = null; const on = (t, e, f, o) => t.addEventListener(e, f, o);
    on(window, 'keydown', e => { if (e.target.matches?.('input,select,textarea') || e.metaKey || e.ctrlKey) return; if (this.mode('kb')) { } const c = e.code; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(c) && this.playing()) e.preventDefault(); if (e.repeat) return; this.k[c] = true; if (this.ui.key(c)) { e.preventDefault(); return; } if (!this.playing()) return; if (KEY[c]) this.press(KEY[c]); if (c === 'KeyQ') this.held.guard = true; if (c === 'KeyC') this.ui.toggleWalk(); });
    on(window, 'keyup', e => { this.k[e.code] = false; if (e.code === 'KeyQ') this.held.guard = false; }); on(window, 'blur', () => { this.k = {}; this.held = {}; this.clear(); this.drop(); });
    on(cv, 'mousedown', e => { if (this.touch && !e.isTrusted) return; if (!this.playing()) return; this.mode('kb'); this.ui.wake(); if (e.button === 0) { if (!this.locked() && !this.noLock && !this.touch) { this.want(); } else this.press('atk'); } if (e.button === 2) this.held.guard = true; if (e.button === 1) { this.press('lock'); e.preventDefault(); } this.drag = true; }); on(window, 'mouseup', e => { this.drag = false; if (e.button === 2) this.held.guard = false; }); on(cv, 'contextmenu', e => e.preventDefault());
    on(window, 'mousemove', e => { if (!this.playing()) return; if (this.locked() || this.drag) { const s = .0024 * this.sens; this.lx += e.movementX * s; this.ly += e.movementY * s * (this.invY ? -1 : 1); } }); on(cv, 'wheel', e => { e.preventDefault(); }, { passive: false });
    // 觸控：左半邊浮動搖桿，右半邊拖曳視角
    const st = this.st = ui.el('stick'), nub = this.nub = ui.el('nub'); const pt = (e, f) => { for (const t of e.changedTouches) f(t); };
    on(cv, 'touchstart', e => { e.preventDefault(); this.mode('touch'); this.ui.wake(); pt(e, t => { const L = t.clientX < innerWidth * .46 && t.clientY > innerHeight * .3; if (L && !this.stick) { this.stick = { id: t.identifier, x: t.clientX, y: t.clientY }; st.style.transform = `translate(${t.clientX}px,${t.clientY}px)`; st.classList.add('on'); } else if (this.lookId == null) { this.lookId = t.identifier; this.px = t.clientX; this.py = t.clientY; } }); }, { passive: false });
    on(cv, 'touchmove', e => { e.preventDefault(); pt(e, t => { if (this.stick && t.identifier === this.stick.id) { const dx = t.clientX - this.stick.x, dy = t.clientY - this.stick.y, d = Math.hypot(dx, dy), R = 52, k = Math.min(1, d / R); const a = d ? k / d : 0; this.sx = dx * a; this.sy = -dy * a; this.srun = d > R * 1.45; st.classList.toggle('run', this.srun); nub.style.transform = `translate(${dx * a * R}px,${dy * a * R}px)`; } else if (t.identifier === this.lookId) { const s = .0062 * this.sens; this.lx += (t.clientX - this.px) * s; this.ly += (t.clientY - this.py) * s * .75 * (this.invY ? -1 : 1); this.px = t.clientX; this.py = t.clientY; } }); }, { passive: false });
    const end = e => pt(e, t => { if (this.stick && t.identifier === this.stick.id) this.drop(); if (t.identifier === this.lookId) this.lookId = null; }); on(cv, 'touchend', end); on(cv, 'touchcancel', end);
    // 右側按鍵：按住後拖曳也能轉視角
    for (const b of ui.pads()) { const n = b.dataset.act; let last = null; on(b, 'pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.pointerType !== 'mouse') this.mode('touch'); b.setPointerCapture?.(e.pointerId); b.classList.add('dn'); last = [e.clientX, e.clientY]; if (n === 'guard') this.held.guard = true; else if (n === 'menu') this.ui.menu(); else if (n === 'walk') this.ui.toggleWalk(); else this.press(n); }); on(b, 'pointermove', e => { if (!last || n === 'menu') return; const s = .0050 * this.sens; this.lx += (e.clientX - last[0]) * s; this.ly += (e.clientY - last[1]) * s * .6; last = [e.clientX, e.clientY]; }); const up = () => { last = null; b.classList.remove('dn'); if (n === 'guard') this.held.guard = false; }; on(b, 'pointerup', up); on(b, 'pointercancel', up); on(b, 'contextmenu', e => e.preventDefault()); }
  }
  playing() { return this.ui.playing(); }
  mode(m) { if (this.cur !== m) { this.cur = m; this.ui.device(m); } }
  locked() { return document.pointerLockElement === this.cv; }
  want() { if (!this.cv.requestPointerLock) { this.noLock = true; return; } try { const p = this.cv.requestPointerLock(); p?.catch?.(() => { this.noLock = true; }); } catch { this.noLock = true; } setTimeout(() => { if (!this.locked() && this.playing()) this.noLock = true; }, 700); }
  free() { if (this.locked()) document.exitPointerLock?.(); }
  drop() { this.stick = null; this.sx = this.sy = 0; this.srun = false; this.st.classList.remove('on', 'run'); this.nub.style.transform = ''; }
  poll(dt) {
    super.poll(dt); const k = this.k; let x = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), y = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.run = !!(k.ShiftLeft || k.ShiftRight); if (this.stick) { x = this.sx || 0; y = this.sy || 0; this.run = this.srun; }
    const g = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null; if (g) { const dz = v => Math.abs(v) < .18 ? 0 : v; const gx = dz(g.axes[0]), gy = dz(g.axes[1]); if (gx || gy) { x = gx; y = -gy; this.run = g.buttons[10]?.pressed || g.buttons[4]?.pressed; } this.lx += dz(g.axes[2] || 0) * dt * 2.8 * this.sens; this.ly += dz(g.axes[3] || 0) * dt * 1.8 * this.sens; const M = { 0: 'roll', 1: 'use', 2: 'atk', 3: 's1', 5: 's2', 6: 'guard', 7: 'switch', 11: 'lock', 12: 'potion', 9: 'menu' }; for (const i in M) { const d = g.buttons[i]?.pressed; if (d && !this.pads[i]) { this.mode('pad'); if (M[i] === 'menu') this.ui.menu(); else if (M[i] !== 'guard') this.press(M[i]); } if (M[i] === 'guard' && d !== !!this.pads[i]) this.held.guard = d; this.pads[i] = d; } }
    this.mx = x; this.my = y;
  }
}
