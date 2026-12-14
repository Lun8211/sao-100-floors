/**
 * SAO 100 Floors — Shared Plug-and-Play "LINK START!" Account Login & Full-Dive Module (MIT)
 *
 * Zero external dependencies (no Three.js / HTML / CSS boilerplate needed!).
 * Works in ANY floor demo (docs/demos/floor-XXX/index.html) without conflicting with its WebGL/WebGPU context.
 *
 * Features:
 *  1. Pure luminous white optical void (#F6F9FD) with 60fps prismatic rainbow light bars & rings.
 *  2. Five-Sense Precision Medical-Optical Calibration (TOUCH / SIGHT / HEARING / TASTE / SMELL -> OK)
 *     paired with synthesized Web Audio crystalline chimes.
 *  3. Authentic Translucent NerveGear Account Login Glass Panel:
 *     - Default (`allowCustomId: false`): Auto-types Player ID + masked password -> AUTHENTICATED -> LINK START!
 *     - Interactive (`allowCustomId: true`): Lets player type their own Player ID (persisted across floors in localStorage!)
 *       and click LINK START to dive into the floor.
 *  4. Customizable Floor Number, Title & Subtitle reveal (`WELCOME TO SWORD ART ONLINE // FLOOR XXX`).
 *
 * Quickstart (3 lines inside any docs/demos/floor-XXX/index.html):
 *   import { launchLinkStartLogin } from '../../shared/link-start-login.js';
 *   launchLinkStartLogin({ floorNumber: 41, floorTitle: '永夏海岸與白貓小鎮', onComplete: () => startWorld() });
 */

const STYLE_ID = 'sao-shared-linkstart-style';

const SENSES = [
  { key: 'TOUCH',   zh: '觸覺神經接駁', color: '#0ea5e9', freq: 1046.50 },
  { key: 'SIGHT',   zh: '視覺光學同步', color: '#10b981', freq: 1174.66 },
  { key: 'HEARING', zh: '聽覺頻段鎖定', color: '#f43f5e', freq: 1318.51 },
  { key: 'TASTE',   zh: '味覺訊號校準', color: '#f59e0b', freq: 1567.98 },
  { key: 'SMELL',   zh: '嗅覺環境載入', color: '#8b5cf6', freq: 1760.00 }
];

const PALETTE = ['#0ea5e9', '#10b981', '#f43f5e', '#f59e0b', '#6366f1', '#ec4899', '#38bdf8', '#84cc16'];

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .sao-ls-overlay {
      position: fixed; inset: 0; z-index: 99990;
      background: #f6f9fd; opacity: 0; pointer-events: none;
      transition: opacity 0.42s ease;
      font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
      user-select: none;
    }
    .sao-ls-overlay.active { opacity: 1; pointer-events: auto; }
    .sao-ls-canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }

    .sao-ls-senses {
      position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
      width: min(380px, calc(100vw - 48px));
      display: flex; flex-direction: column; gap: 10px; z-index: 2;
      transition: opacity 0.34s ease, transform 0.34s ease;
    }
    .sao-ls-senses.fade-out { opacity: 0; transform: translate(-50%, -56%) scale(0.96); pointer-events: none; }
    .sao-ls-sense-row {
      display: flex; align-items: center; gap: 12px; padding: 9px 16px;
      background: rgba(255, 255, 255, 0.82); border: 1px solid rgba(15, 23, 42, 0.08);
      backdrop-filter: blur(12px); box-shadow: 0 4px 18px rgba(15, 23, 42, 0.05);
      opacity: 0; transform: translateY(8px);
      transition: opacity 0.24s ease, transform 0.24s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .sao-ls-sense-row.locked { opacity: 1; transform: translateY(0); }
    .sao-ls-dot { width: 7px; height: 7px; border-radius: 50%; flex: 0 0 auto; }
    .sao-ls-key { font-size: 11px; font-weight: 700; letter-spacing: 0.16em; color: #0f172a; min-width: 72px; }
    .sao-ls-zh { font-family: 'Noto Serif TC', 'Microsoft JhengHei', serif; font-size: 12px; color: #475569; flex: 1; }
    .sao-ls-ok {
      font-size: 11px; font-weight: 700; letter-spacing: 0.14em; color: #059669;
      padding: 2px 7px; border: 1px solid rgba(5, 150, 105, 0.35); background: rgba(16, 185, 129, 0.08);
    }

    .sao-ls-login {
      position: absolute; left: 50%; top: 50%; transform: translate(-50%, -44%) scale(0.94);
      width: min(376px, 88vw); padding: 22px 24px 20px; z-index: 4;
      background: rgba(255, 255, 255, 0.88);
      border: 1px solid rgba(14, 165, 233, 0.42); border-top: 2.5px solid #0ea5e9;
      box-shadow: 0 18px 54px rgba(14, 165, 233, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.94);
      backdrop-filter: blur(14px); color: #0f172a;
      opacity: 0; pointer-events: none;
      transition: opacity 0.28s ease, transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .sao-ls-login.show { opacity: 1; transform: translate(-50%, -50%) scale(1); pointer-events: auto; }
    .sao-ls-login-head {
      display: flex; justify-content: space-between; font-size: 9.5px; letter-spacing: 0.16em;
      color: #0284c7; margin-bottom: 14px; padding-bottom: 8px;
      border-bottom: 1px solid rgba(14, 165, 233, 0.22);
    }
    .sao-ls-login-row {
      display: flex; align-items: center; gap: 10px; margin-bottom: 10px;
      font-size: 12px; letter-spacing: 0.14em;
    }
    .sao-ls-login-lbl { width: 42px; color: #64748b; font-weight: 700; }
    .sao-ls-login-val, .sao-ls-login-input {
      flex: 1; padding: 6px 10px; background: rgba(241, 245, 249, 0.92);
      border: 1px solid rgba(148, 163, 184, 0.45); color: #0f172a;
      font-family: inherit; font-size: 12.5px; font-weight: 700; letter-spacing: 0.14em;
      min-height: 30px; box-sizing: border-box; outline: none;
    }
    .sao-ls-login-input:focus { border-color: #0ea5e9; background: #ffffff; }
    .sao-ls-login-btn {
      width: 100%; margin-top: 8px; padding: 9px 14px; cursor: pointer;
      background: linear-gradient(135deg, #0ea5e9, #0284c7); color: #ffffff;
      border: none; font-family: inherit; font-size: 11.5px; font-weight: 700;
      letter-spacing: 0.24em; transition: filter 0.2s, transform 0.15s;
    }
    .sao-ls-login-btn:hover { filter: brightness(1.08); transform: translateY(-1px); }
    .sao-ls-login-status {
      margin-top: 10px; font-size: 10px; letter-spacing: 0.18em; text-align: center;
      color: #64748b; transition: color 0.2s ease;
    }
    .sao-ls-login-status.ok { color: #059669; font-weight: 700; }

    .sao-ls-banner {
      position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%) scale(0.94);
      text-align: center; z-index: 3; opacity: 0; pointer-events: none;
      transition: opacity 0.32s ease, transform 0.45s cubic-bezier(0.16, 1, 0.3, 1);
    }
    .sao-ls-banner.show { opacity: 1; transform: translate(-50%, -50%) scale(1); }
    .sao-ls-link-text {
      font-family: 'Cormorant Garamond', Georgia, serif; font-size: clamp(32px, 5vw, 56px);
      font-weight: 700; letter-spacing: 0.36em; color: #0f172a;
      text-shadow: 0 0 28px rgba(255, 255, 255, 0.96); padding-left: 0.36em;
    }
    .sao-ls-link-sub { font-size: 10.5px; letter-spacing: 0.28em; color: #475569; margin-top: 8px; }

    .sao-ls-welcome {
      position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
      text-align: center; z-index: 5; opacity: 0; pointer-events: none;
      transition: opacity 0.35s ease;
    }
    .sao-ls-welcome.show { opacity: 1; }
    .sao-ls-welcome-eyebrow { font-size: 11px; letter-spacing: 0.28em; color: #b08a47; margin-bottom: 10px; }
    .sao-ls-welcome-title {
      font-family: 'Cormorant Garamond', Georgia, serif; font-size: clamp(24px, 4vw, 44px);
      font-weight: 700; letter-spacing: 0.2em; color: #0f172a; white-space: nowrap;
    }
    .sao-ls-welcome-line {
      width: 140px; height: 1px; margin: 14px auto;
      background: linear-gradient(90deg, transparent, #c9a96e, transparent);
    }
    .sao-ls-welcome-floor { font-size: 11.5px; letter-spacing: 0.22em; color: #475569; }

    .sao-ls-skip {
      position: absolute; bottom: 24px; right: 28px; z-index: 6;
      font-family: inherit; font-size: 10.5px; letter-spacing: 0.16em;
      color: #475569; background: rgba(255, 255, 255, 0.78);
      border: 1px solid rgba(15, 23, 42, 0.14); padding: 6px 14px;
      cursor: pointer; backdrop-filter: blur(8px);
      transition: color 0.2s, border-color 0.2s;
    }
    .sao-ls-skip:hover { color: #0f172a; border-color: #0f172a; }
  `;
  document.head.appendChild(style);
}

function createAudioHelper(muted) {
  let ctx = null;
  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioCtor) {
        try { ctx = new AudioCtor(); } catch { ctx = null; }
      }
    }
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume(); } catch {}
    }
    return ctx;
  }
  return {
    chime(freq) {
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      [1, 2].forEach((mult, idx) => {
        const osc = c.createOscillator();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq * mult, t);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0008, t);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.08 : 0.024, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0005, t + 0.42);
        osc.connect(g).connect(c.destination);
        osc.start(t);
        osc.stop(t + 0.45);
      });
    },
    whoosh() {
      const c = ensureCtx();
      if (!c) return;
      const t = c.currentTime;
      const dur = 1.55;
      const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource();
      src.buffer = buf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(280, t);
      bp.frequency.exponentialRampToValueAtTime(3400, t + 1.25);
      bp.Q.value = 2.5;
      const g = c.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.15, t + 1.05);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(bp).connect(g).connect(c.destination);
      src.start(t);
    },
    close() {
      if (ctx) {
        try { ctx.close(); } catch {}
        ctx = null;
      }
    }
  };
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

/**
 * Launches the shared SAO "LINK START!" Account Login & Full-Dive sequence.
 *
 * @param {object} [options]
 * @param {number|string} [options.floorNumber=1] Floor number (e.g. 41 -> "FLOOR 041")
 * @param {string} [options.floorTitle='起點之鎮'] Localized floor title shown at reveal
 * @param {string} [options.floorSubtitle] Optional English/custom subtitle
 * @param {string} [options.playerId] Default player ID (falls back to saved localStorage or 'KIRITO')
 * @param {boolean} [options.allowCustomId=false] If true, pauses on interactive login panel so player can type their ID
 * @param {boolean} [options.muted=false] Mute synthesized Web Audio chimes
 * @param {Function} [options.onComplete] Callback invoked when dive finishes or is skipped: ({ playerId, skipped })
 * @returns {Promise<{ playerId: string, skipped: boolean }>}
 */
export function launchLinkStartLogin(options = {}) {
  injectStyles();

  const floorNum = String(options.floorNumber ?? 1).padStart(3, '0');
  const floorTitle = options.floorTitle || `第 ${Number(floorNum)} 層`;
  const floorSubtitle = options.floorSubtitle || `FLOOR ${floorNum} // ${floorTitle}`;
  const serverTag = `AINCRAD-${floorNum.slice(-2)}`;
  const allowCustomId = !!options.allowCustomId;
  let savedId = '';
  try { savedId = localStorage.getItem('sao_player_id') || ''; } catch {}
  let activePlayerId = (options.playerId || savedId || 'KIRITO').toUpperCase().slice(0, 18);

  const audio = createAudioHelper(!!options.muted);

  const overlay = document.createElement('div');
  overlay.className = 'sao-ls-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'SAO Link Start Login');

  const loginBodyHtml = allowCustomId
    ? `
      <div class="sao-ls-login-row">
        <span class="sao-ls-login-lbl">ID</span>
        <input class="sao-ls-login-input" id="sao-ls-id-input" type="text" maxlength="18" value="${escapeHtml(activePlayerId)}" autocomplete="off" spellcheck="false" />
      </div>
      <div class="sao-ls-login-row">
        <span class="sao-ls-login-lbl">PW</span>
        <div class="sao-ls-login-val">••••••••</div>
      </div>
      <button type="button" class="sao-ls-login-btn" id="sao-ls-submit">LINK START ▸</button>
      <div class="sao-ls-login-status" id="sao-ls-status">ENTER PLAYER ID TO CONNECT ${escapeHtml(serverTag)}</div>
    `
    : `
      <div class="sao-ls-login-row">
        <span class="sao-ls-login-lbl">ID</span>
        <div class="sao-ls-login-val" id="sao-ls-id-val"></div>
      </div>
      <div class="sao-ls-login-row">
        <span class="sao-ls-login-lbl">PW</span>
        <div class="sao-ls-login-val" id="sao-ls-pw-val"></div>
      </div>
      <div class="sao-ls-login-status" id="sao-ls-status">CONNECTING TO ${escapeHtml(serverTag)}...</div>
    `;

  overlay.innerHTML = `
    <canvas class="sao-ls-canvas"></canvas>
    <div class="sao-ls-senses">
      ${SENSES.map((s, idx) => `
        <div class="sao-ls-sense-row" data-idx="${idx}">
          <span class="sao-ls-dot" style="background:${s.color};box-shadow:0 0 10px ${s.color};"></span>
          <span class="sao-ls-key">${s.key}</span>
          <span class="sao-ls-zh">${s.zh}</span>
          <span class="sao-ls-ok">OK</span>
        </div>
      `).join('')}
    </div>
    <div class="sao-ls-login">
      <div class="sao-ls-login-head">
        <span>NERVEGEAR OS // v2.0</span>
        <span>${escapeHtml(serverTag)}</span>
      </div>
      ${loginBodyHtml}
    </div>
    <div class="sao-ls-banner">
      <div class="sao-ls-link-text">LINK START</div>
      <div class="sao-ls-link-sub">FULL-DIVE NEURAL SYNCHRONIZATION</div>
    </div>
    <div class="sao-ls-welcome">
      <div class="sao-ls-welcome-eyebrow">WELCOME TO SWORD ART ONLINE</div>
      <div class="sao-ls-welcome-title">${escapeHtml(floorTitle)}</div>
      <div class="sao-ls-welcome-line"></div>
      <div class="sao-ls-welcome-floor">${escapeHtml(floorSubtitle)}</div>
    </div>
    <button type="button" class="sao-ls-skip">SKIP ▸</button>
  `;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('active'));

  const canvas = overlay.querySelector('.sao-ls-canvas');
  const ctx = canvas.getContext('2d');
  const sensesEl = overlay.querySelector('.sao-ls-senses');
  const loginEl = overlay.querySelector('.sao-ls-login');
  const idValEl = overlay.querySelector('#sao-ls-id-val');
  const pwValEl = overlay.querySelector('#sao-ls-pw-val');
  const statusEl = overlay.querySelector('#sao-ls-status');
  const bannerEl = overlay.querySelector('.sao-ls-banner');
  const welcomeEl = overlay.querySelector('.sao-ls-welcome');
  const skipBtn = overlay.querySelector('.sao-ls-skip');

  let w = window.innerWidth;
  let h = window.innerHeight;
  const resize = () => {
    w = window.innerWidth;
    h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  // Prismatic bars & rings in 3D perspective space
  const bars = Array.from({ length: 150 }, (_, i) => ({
    ang: Math.random() * Math.PI * 2,
    rad: 2.6 + Math.pow(Math.random(), 0.72) * 16.5,
    z: -Math.random() * 210,
    wScale: 0.7 + Math.random() * 1.8,
    speedMult: 0.85 + Math.random() * 0.45,
    hex: PALETTE[i % PALETTE.length]
  }));
  const rings = Array.from({ length: 42 }, (_, i) => ({
    z: -8 - (i / 42) * 200,
    rad: 4.5 + Math.random() * 7.5,
    ox: (Math.random() - 0.5) * 3.0,
    oy: (Math.random() - 0.5) * 2.2,
    hex: PALETTE[(i * 3) % PALETTE.length]
  }));

  return new Promise((resolve) => {
    let rafId = 0;
    let finished = false;
    let phase = allowCustomId ? 'await_login' : 'sequence';
    let seqStart = performance.now();
    let whooshPlayed = false;
    let loginShown = false;
    let authBeeped = false;
    const triggeredSenses = new Set();
    const TOTAL_MS = 4550;

    const finish = (skipped = false) => {
      if (finished) return;
      finished = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      overlay.classList.remove('active');
      setTimeout(() => {
        overlay.remove();
        audio.close();
      }, 420);
      const result = { playerId: activePlayerId, skipped };
      try { options.onComplete?.(result); } catch {}
      resolve(result);
    };

    skipBtn.addEventListener('click', () => finish(true));

    if (allowCustomId) {
      loginEl.classList.add('show');
      const inputEl = overlay.querySelector('#sao-ls-id-input');
      const submitBtn = overlay.querySelector('#sao-ls-submit');
      const beginDive = () => {
        if (phase !== 'await_login') return;
        activePlayerId = (inputEl.value.trim() || 'KIRITO').toUpperCase().slice(0, 18);
        try { localStorage.setItem('sao_player_id', activePlayerId); } catch {}
        statusEl.textContent = `AUTHENTICATED (${activePlayerId}) // FULL-DIVE ENGAGED`;
        statusEl.classList.add('ok');
        audio.chime(2093.0);
        setTimeout(() => {
          loginEl.classList.remove('show');
          phase = 'sequence_after_login';
          seqStart = performance.now();
        }, 420);
      };
      submitBtn.addEventListener('click', beginDive);
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') beginDive();
      });
      setTimeout(() => inputEl.focus(), 180);
    }

    function drawTunnel(accel, whiteOut) {
      ctx.fillStyle = '#f6f9fd';
      ctx.fillRect(0, 0, w, h);
      const cx = w * 0.5;
      const cy = h * 0.5;
      const fov = 320 + accel * 260;
      const speed = 15 + accel * 305;
      const dt = 1 / 60;

      // Translucent prismatic rings
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        r.z += speed * 0.9 * dt;
        if (r.z > 4) r.z -= 200;
        const depth = Math.max(3, -r.z);
        const rx = cx + (r.ox * fov) / depth;
        const ry = cy + (r.oy * fov) / depth;
        const pxRad = (r.rad * fov) / depth;
        ctx.strokeStyle = r.hex;
        ctx.globalAlpha = Math.min(0.42, 14 / depth);
        ctx.lineWidth = Math.max(1.2, 20 / depth);
        ctx.beginPath();
        ctx.arc(rx, ry, pxRad, 0, Math.PI * 2);
        ctx.stroke();
      }

      // High-speed streaking rainbow optical light pillars
      for (let i = 0; i < bars.length; i++) {
        const b = bars[i];
        b.z += speed * b.speedMult * dt;
        if (b.z > 4) b.z -= 210;
        const depth = Math.max(2, -b.z);
        const x1 = cx + (Math.cos(b.ang) * b.rad * fov) / depth;
        const y1 = cy + (Math.sin(b.ang) * b.rad * fov) / depth;
        const depth2 = depth + 16 + accel * 38;
        const x2 = cx + (Math.cos(b.ang) * b.rad * fov) / depth2;
        const y2 = cy + (Math.sin(b.ang) * b.rad * fov) / depth2;
        ctx.strokeStyle = b.hex;
        ctx.globalAlpha = Math.min(0.82, 22 / depth);
        ctx.lineWidth = Math.max(1.4, (26 / depth) * b.wScale);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      if (whiteOut > 0.005) {
        ctx.fillStyle = `rgba(250, 253, 255, ${Math.min(1, whiteOut)})`;
        ctx.fillRect(0, 0, w, h);
      }
    }

    function tick(now) {
      if (finished) return;
      const elapsed = (now - seqStart) / 1000;

      if (phase === 'await_login') {
        drawTunnel(0.0, 0.0);
        rafId = requestAnimationFrame(tick);
        return;
      }

      // Interactive login skips the auto-typing step (already authenticated!) so timing is tighter (3.55s)
      const isInteractive = phase === 'sequence_after_login';
      const diveStart = isInteractive ? 1.45 : 2.35;
      const totalMs = isInteractive ? 3550 : TOTAL_MS;

      // 5-Sense Calibration
      SENSES.forEach((s, idx) => {
        const trigT = 0.22 + idx * 0.21;
        if (elapsed >= trigT && !triggeredSenses.has(idx)) {
          triggeredSenses.add(idx);
          const row = sensesEl.querySelector(`[data-idx="${idx}"]`);
          if (row) row.classList.add('locked');
          audio.chime(s.freq);
        }
      });

      // Auto-typing Account Login Glass Panel (non-interactive mode)
      if (!isInteractive) {
        if (elapsed >= 1.36 && !loginShown) {
          loginShown = true;
          sensesEl.classList.add('fade-out');
          loginEl.classList.add('show');
        }
        if (loginShown && elapsed < 2.50) {
          const pwText = '••••••••';
          const idProg = Math.min(activePlayerId.length, Math.floor(Math.max(0, elapsed - 1.42) * 18));
          const pwProg = Math.min(pwText.length, Math.floor(Math.max(0, elapsed - 1.74) * 22));
          if (idValEl) idValEl.textContent = activePlayerId.slice(0, idProg);
          if (pwValEl) pwValEl.textContent = pwText.slice(0, pwProg);
          if (elapsed >= 2.12 && !authBeeped) {
            authBeeped = true;
            statusEl.textContent = 'AUTHENTICATED // FULL-DIVE ENGAGED';
            statusEl.classList.add('ok');
            audio.chime(2093.0);
          }
        }
      } else if (elapsed >= 1.35) {
        sensesEl.classList.add('fade-out');
      }

      // LINK START Hyper-Dive
      if (elapsed >= diveStart && !whooshPlayed) {
        whooshPlayed = true;
        loginEl.classList.remove('show');
        bannerEl.classList.add('show');
        audio.whoosh();
      }
      if (elapsed >= diveStart + 0.92) {
        bannerEl.classList.remove('show');
      }

      const diveT = Math.max(0, Math.min(1, (elapsed - (diveStart - 0.12)) / 1.45));
      const accel = Math.pow(diveT, 2.35);
      const whitePhase = Math.max(0, Math.min(1, (elapsed - (diveStart + 1.02)) / 0.42));

      drawTunnel(accel, whitePhase * whitePhase);

      if (elapsed >= diveStart + 1.18) {
        welcomeEl.classList.add('show');
      }

      if (elapsed * 1000 < totalMs) {
        rafId = requestAnimationFrame(tick);
      } else {
        finish(false);
      }
    }

    rafId = requestAnimationFrame(tick);
  });
}
