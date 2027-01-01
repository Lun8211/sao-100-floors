/**
 * SAO 100 Floors — Shared Plug-and-Play "LINK START!" Account Login & Full-Dive Module (MIT)
 *
 * Zero external dependencies (no Three.js / HTML / CSS boilerplate needed!).
 * Works in ANY floor demo (docs/demos/floor-XXX/index.html) and lazily acquires/releases
 * its optional WebGL warp shader context (with automatic 2D Canvas fallback).
 *
 * 9-Scene Full-Dive Sequence (21.8s total in auto mode; skippable anytime via SKIP ▸):
 *  1. 00.00–03.65s  NerveGear Curved Visor (2022/11/06 Sun 12:59:56→58) & "Link Start" burst
 *  2. 03.65–07.10s  Tapered 3D Rainbow Pillar Tunnel (165 pillars, 7-color palette)
 *  3. 07.10–10.80s  5-Sense Calibration Rings (Touch / sight / Hearing / Taste / Smell → OK → all green)
 *  4. 10.80–12.60s  Language Selection (語言 / ▶ 繁體中文 + click ripple)
 *  5. 12.60–13.90s  NerveGear "Log in_::" dialog (auto-mode typing; interactive mode prompts upfront)
 *  6. 13.90–15.80s  Character Confirmation dialog (角色登錄 / YES ripple)
 *  7. 15.80–18.80s  "Welcome to Sword Art Online !" + customizable floor title/subtitle reveal
 *  8. 18.80–20.85s  WebGL GPU Volumetric Blue Warp Tunnel + crackling lightning (2D fallback)
 *  9. 20.85–21.80s  Blinding-white eye-opening with drifting translucent crystal shards
 *
 * Quickstart (3 lines inside any docs/demos/floor-XXX/index.html):
 *   import { launchLinkStartLogin } from '../../shared/link-start-login.js';
 *   launchLinkStartLogin({ floorNumber: 41, floorTitle: '永夏海岸與白貓小鎮', onComplete: () => startWorld() });
 */

const STYLE_ID = 'sao-shared-linkstart-style';
const STAGE_W = 1280;
const STAGE_H = 720;
const DURATION = 21.8;
const LOGIN_SCENE_START = 12.6;
const CHAR_SCENE_START = 13.9;
const GL_INIT_TIME = 17.4;
const WARP_START = 18.8;
const EYE_START = 20.85;

// Exact 7-color CMYK+RGB+Mono palette for the rainbow pillar tunnel
const PILLAR_COLORS = [
  '#00c4cc', // Cyan / Turquoise
  '#cc14cc', // Pure Magenta
  '#cdd618', // Acid / Chartreuse Yellow
  '#d91e18', // Vivid Red
  '#18d824', // Neon Green
  '#6e6e6e', // Matte Neutral Grey
  '#141414', // Deep Matte Black
];

const SENSE_KEYS = ['TOUCH', 'SIGHT', 'HEARING', 'TASTE', 'SMELL'];

const WARP_VS = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const WARP_FS = `
  precision highp float;
  varying vec2 v_uv;
  uniform float u_time;
  uniform float u_intensity;
  uniform vec2 u_res;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    if (u_intensity <= 0.001) {
      gl_FragColor = vec4(0.0);
      return;
    }
    vec2 uv = (v_uv - 0.5) * vec2(u_res.x / max(u_res.y, 1.0), 1.0);
    float shake = 0.006 * u_intensity;
    uv += vec2(sin(u_time * 92.0), cos(u_time * 81.0)) * shake;

    float r = length(uv);
    float angle = atan(uv.y, uv.x);

    float speed = u_time * 6.5;
    float n1 = fbm(vec2(angle * 7.0, log(r + 0.035) * 2.2 - speed));
    float n2 = fbm(vec2(angle * 16.0 + 3.1, log(r + 0.02) * 3.5 - speed * 1.45));
    float rays = smoothstep(0.32, 0.92, n1 * 0.65 + n2 * 0.55);

    float streak = pow(max(0.0, noise(vec2(angle * 28.0, r * 1.5 - speed * 1.8))), 3.2);

    vec3 deepBlue = vec3(0.02, 0.14, 0.58);
    vec3 electricBlue = vec3(0.02, 0.55, 0.96);
    vec3 brightCyan = vec3(0.45, 0.92, 1.0);
    vec3 whiteCore = vec3(1.0);

    vec3 col = mix(deepBlue, electricBlue, smoothstep(0.85, 0.12, r));
    col = mix(col, brightCyan, rays * 0.85);
    col += whiteCore * streak * 1.35;

    float core = exp(-r * 5.2) * 1.65 + exp(-r * 16.0) * 1.5;
    col += vec3(0.82, 0.95, 1.0) * core;
    col.b += smoothstep(0.3, 0.9, r) * 0.18;

    gl_FragColor = vec4(col * u_intensity, u_intensity);
  }
`;

function injectStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .sao-ls-overlay {
      position: fixed; inset: 0; z-index: 99990;
      background: #05070a; opacity: 0; pointer-events: none;
      transition: opacity 0.42s ease;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif;
      user-select: none; overflow: hidden;
    }
    .sao-ls-overlay.active { opacity: 1; pointer-events: auto; }
    .sao-ls-layer {
      position: absolute; inset: 0; width: 100%; height: 100%; display: block;
    }
    .sao-ls-gl { z-index: 1; pointer-events: none; }
    .sao-ls-canvas { z-index: 2; }
    .sao-ls-overlay.calm .sao-ls-gl { display: none; }

    /* Non-visual lifecycle markers kept for cross-floor MutationObserver compatibility */
    .sao-ls-markers {
      position: absolute; width: 0; height: 0; overflow: hidden; pointer-events: none;
    }

    /* Interactive NerveGear "Log in_::" dialog (shown immediately when allowCustomId: true) */
    .sao-ls-login {
      position: absolute; left: 50%; top: 50%; transform: translate(-50%, -44%) scale(0.94);
      width: min(460px, 90vw); padding: 22px 26px 20px; z-index: 4; box-sizing: border-box;
      background: linear-gradient(180deg, rgba(25, 146, 212, 0.94), rgba(11, 110, 168, 0.96));
      border: 3px solid #d97706; border-radius: 20px;
      box-shadow: 0 22px 58px rgba(2, 6, 23, 0.56), inset 0 1px 0 rgba(255, 255, 255, 0.32);
      backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); color: #f8fafc;
      opacity: 0; pointer-events: none;
      transition: opacity 0.28s ease, transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .sao-ls-login.show { opacity: 1; transform: translate(-50%, -50%) scale(1); pointer-events: auto; }
    .sao-ls-login-head {
      display: flex; justify-content: space-between; align-items: baseline; gap: 12px;
      margin-bottom: 14px; padding-bottom: 8px;
      border-bottom: 1px solid rgba(224, 242, 254, 0.28);
      font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
      font-size: 11px; letter-spacing: 0.14em; color: #e0f2fe;
    }
    .sao-ls-login-head strong {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      font-size: 22px; font-weight: 500; letter-spacing: 0.02em; color: #ffffff;
    }
    .sao-ls-login-row {
      display: flex; align-items: center; gap: 10px; margin-bottom: 10px;
      font-size: 12.5px; letter-spacing: 0.08em;
    }
    .sao-ls-login-lbl {
      width: 78px; flex: 0 0 auto; color: #e0f2fe; font-weight: 600;
      font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
    }
    .sao-ls-login-val, .sao-ls-login-input {
      flex: 1; min-width: 0; padding: 7px 10px; background: #ffffff;
      border: 2px solid transparent; color: #0f172a; box-sizing: border-box;
      font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
      font-size: 14px; font-weight: 700; letter-spacing: 0.1em;
      min-height: 36px; outline: none;
    }
    .sao-ls-login-input:focus { border-color: #fef08a; }
    .sao-ls-login-btn {
      width: 100%; margin-top: 8px; padding: 10px 16px; min-height: 42px;
      border-radius: 999px; cursor: pointer;
      background: linear-gradient(180deg, #38bdf8, #0284c7);
      border: 2px solid #fef08a; color: #ffffff;
      font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
      font-size: 13px; font-weight: 700; letter-spacing: 0.2em;
      box-shadow: 0 6px 20px rgba(2, 132, 199, 0.35);
      transition: filter 0.18s ease, transform 0.12s ease;
    }
    .sao-ls-login-btn:hover { filter: brightness(1.08); transform: translateY(-1px); }
    .sao-ls-login-btn:active { transform: scale(0.98); }
    .sao-ls-login-btn:focus-visible { outline: 2px solid #fef08a; outline-offset: 2px; }
    .sao-ls-login-status {
      margin-top: 10px; font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
      font-size: 10.5px; letter-spacing: 0.14em; text-align: center;
      color: #e0f2fe; transition: color 0.2s ease;
    }
    .sao-ls-login-status.ok { color: #fef08a; font-weight: 700; }

    .sao-ls-skip {
      position: absolute; bottom: 24px; right: 28px; z-index: 6;
      font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace;
      font-size: 11px; font-weight: 600; letter-spacing: 0.16em;
      color: #e2e8f0; background: rgba(15, 23, 42, 0.68);
      border: 1px solid rgba(148, 163, 184, 0.42);
      border-radius: 999px; padding: 7px 15px;
      cursor: pointer; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
      transition: color 0.2s ease, background 0.2s ease, border-color 0.2s ease;
    }
    .sao-ls-skip:hover { color: #ffffff; border-color: #38bdf8; }
    .sao-ls-skip.light {
      color: #334155; background: rgba(255, 255, 255, 0.78);
      border-color: rgba(15, 23, 42, 0.18);
    }
    .sao-ls-skip.light:hover { color: #0f172a; border-color: #0f172a; }
    .sao-ls-skip:focus-visible { outline: 2px solid #0ea5e9; outline-offset: 2px; }
  `;
  document.head.appendChild(style);
}

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function createAudioHelper(muted) {
  let ctx = null;
  let masterBus = null;
  let reverbSend = null;
  let noiseBuffer = null;
  const timers = new Set();

  function scheduleTimer(fn, ms) {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
    return id;
  }

  function clearTimers() {
    for (const id of timers) clearTimeout(id);
    timers.clear();
  }

  function setupGraph(c) {
    try {
      const comp = c.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 4;
      comp.attack.value = 0.005;
      comp.release.value = 0.18;
      comp.connect(c.destination);
      masterBus = comp;

      const rate = c.sampleRate;
      const irLen = Math.floor(rate * 1.35);
      const irBuf = c.createBuffer(2, irLen, rate);
      for (let ch = 0; ch < 2; ch++) {
        const data = irBuf.getChannelData(ch);
        for (let i = 0; i < irLen; i++) {
          const decay = Math.pow(1 - i / irLen, 2.8);
          data[i] = (Math.random() * 2 - 1) * decay * 0.45;
        }
      }
      const convolver = c.createConvolver();
      convolver.buffer = irBuf;
      const wetGain = c.createGain();
      wetGain.gain.value = 0.34;
      convolver.connect(wetGain);
      wetGain.connect(masterBus);
      reverbSend = convolver;

      const nLen = rate * 3;
      noiseBuffer = c.createBuffer(1, nLen, rate);
      const nData = noiseBuffer.getChannelData(0);
      for (let i = 0; i < nLen; i++) nData[i] = Math.random() * 2 - 1;
    } catch {
      masterBus = c.destination;
      reverbSend = null;
      noiseBuffer = null;
    }
  }

  function ensureCtx() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioCtor) {
        try {
          ctx = new AudioCtor();
          setupGraph(ctx);
        } catch {
          ctx = null;
        }
      }
    }
    if (ctx && ctx.state === 'suspended') {
      // Skipping closes the context while resume() may still be pending; its promise then rejects, which try/catch cannot see.
      const c = ctx;
      try { c.resume()?.catch?.((error) => { if (c !== ctx) return; throw error; }); } catch {}
    }
    return ctx;
  }

  function playVisorTick() {
    const c = ensureCtx();
    if (!c || !masterBus) return;
    const now = c.currentTime;
    const osc1 = c.createOscillator();
    const osc2 = c.createOscillator();
    const g = c.createGain();
    const g2 = c.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(2400, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(4800, now);
    g2.gain.value = 0.22;

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.006);
    g.gain.setValueAtTime(0.26, now + 0.11);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.145);

    osc1.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(masterBus);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.155);
    osc2.stop(now + 0.155);
  }

  function playGlassChime(freq, dur = 0.55, vol = 0.065) {
    const c = ensureCtx();
    if (!c || !masterBus) return;
    const now = c.currentTime;
    const carrier = c.createOscillator();
    const mod = c.createOscillator();
    const modGain = c.createGain();
    const env = c.createGain();

    carrier.type = 'sine';
    carrier.frequency.setValueAtTime(freq, now);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2.0, now);

    modGain.gain.setValueAtTime(freq * 0.35, now);
    modGain.gain.exponentialRampToValueAtTime(0.01, now + dur * 0.55);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(vol, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);
    carrier.connect(env);
    env.connect(masterBus);
    if (reverbSend) env.connect(reverbSend);

    carrier.start(now);
    mod.start(now);
    carrier.stop(now + dur + 0.05);
    mod.stop(now + dur + 0.05);
  }

  function playCinematicWhoosh(dur, fStart, fEnd, subStart, subEnd, vol = 0.14) {
    const c = ensureCtx();
    if (!c || !masterBus || !noiseBuffer) return;
    const now = c.currentTime;

    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    src.loop = true;

    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(fStart, now);
    bp.frequency.exponentialRampToValueAtTime(fEnd, now + dur * 0.82);
    bp.Q.value = 1.6;

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    src.connect(bp);
    bp.connect(g);
    g.connect(masterBus);
    if (reverbSend) g.connect(reverbSend);
    src.start(now);
    src.stop(now + dur + 0.05);

    const sub = c.createOscillator();
    const sg = c.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(subStart, now);
    sub.frequency.exponentialRampToValueAtTime(subEnd, now + dur);
    sg.gain.setValueAtTime(0.0001, now);
    sg.gain.linearRampToValueAtTime(vol * 0.75, now + dur * 0.3);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    sub.connect(sg);
    sg.connect(masterBus);
    sub.start(now);
    sub.stop(now + dur + 0.05);
  }

  function playPadChord(freqs, dur = 1.6, vol = 0.045) {
    const c = ensureCtx();
    if (!c || !masterBus) return;
    const now = c.currentTime;
    freqs.forEach((f, idx) => {
      const osc = c.createOscillator();
      const lp = c.createBiquadFilter();
      const g = c.createGain();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.detune.value = (idx - 1) * 4;
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, now);
      lp.frequency.exponentialRampToValueAtTime(2200, now + dur * 0.45);
      lp.frequency.exponentialRampToValueAtTime(600, now + dur);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + dur * 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(lp);
      lp.connect(g);
      g.connect(masterBus);
      if (reverbSend) g.connect(reverbSend);
      osc.start(now);
      osc.stop(now + dur + 0.06);
    });
  }

  function playTypingBurst(count = 6) {
    if (muted) return;
    ensureCtx();
    for (let i = 0; i < count; i++) {
      scheduleTimer(() => {
        if (!ctx) return;
        playGlassChime(1400 + (i % 3) * 180, 0.055, 0.025);
      }, i * 55);
    }
  }

  return {
    muted,
    playVisorTick,
    playGlassChime,
    playCinematicWhoosh,
    playPadChord,
    playTypingBurst,
    scheduleTimer,
    clearTimers,
    close() {
      clearTimers();
      if (ctx) {
        const c = ctx;
        ctx = null;
        masterBus = null;
        reverbSend = null;
        noiseBuffer = null;
        try { c.close()?.catch?.((error) => { if (c.state !== 'closed') throw error; }); } catch {}
      }
    },
  };
}

function createSceneData() {
  const rand = mulberry32(20221106);
  const pillars = Array.from({ length: 165 }, (_, i) => {
    const angle = (i / 165) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    return {
      angle,
      color: PILLAR_COLORS[Math.floor(rand() * PILLAR_COLORS.length)],
      speed: 1.3 + rand() * 1.75,
      thickness: 12 + rand() * 34,
      radialJitter: 0.85 + rand() * 0.3,
    };
  });

  const warpRand = mulberry32(10000);
  const warpSparks = Array.from({ length: 75 }, () => ({
    angle: warpRand() * Math.PI * 2,
    speed: 1.8 + warpRand() * 2.9,
    offset: warpRand(),
    size: 1.5 + warpRand() * 3.8,
  }));

  const shardRand = mulberry32(20221107);
  const eyeShards = Array.from({ length: 42 }, () => ({
    x: (shardRand() - 0.5) * STAGE_W * 0.92,
    y: (shardRand() - 0.5) * STAGE_H * 0.78,
    vx: (shardRand() - 0.5) * 90,
    vy: -25 - shardRand() * 70,
    rot: shardRand() * Math.PI * 2,
    vrot: (shardRand() - 0.5) * 2.6,
    size: 10 + shardRand() * 28,
    sides: shardRand() > 0.4 ? 3 : 4,
    alpha: 0.28 + shardRand() * 0.42,
    tint: shardRand() > 0.45 ? '186, 230, 253' : '224, 242, 254',
  }));

  return { pillars, warpSparks, eyeShards };
}

function createGLWarp(glCanvas) {
  let gl = null;
  let program = null;
  let uniforms = {};
  let buffer = null;
  let vs = null;
  let fs = null;
  let attempted = false;
  let disposed = false;

  function init() {
    if (attempted || disposed) return;
    attempted = true;
    try {
      gl = glCanvas.getContext('webgl', { alpha: true, antialias: true });
      if (!gl) return;
      const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
      };
      vs = compile(gl.VERTEX_SHADER, WARP_VS);
      fs = compile(gl.FRAGMENT_SHADER, WARP_FS);
      if (!vs || !fs) {
        dispose();
        return;
      }
      program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        dispose();
        return;
      }
      buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(program, 'a_pos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      uniforms = {
        u_time: gl.getUniformLocation(program, 'u_time'),
        u_intensity: gl.getUniformLocation(program, 'u_intensity'),
        u_res: gl.getUniformLocation(program, 'u_res'),
      };
    } catch {
      dispose();
    }
  }

  function render(localT, intensity, vw, vh) {
    if (!gl || !program || disposed) return false;
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (intensity <= 0.001) return true;
    gl.useProgram(program);
    gl.uniform1f(uniforms.u_time, localT);
    gl.uniform1f(uniforms.u_intensity, intensity);
    gl.uniform2f(uniforms.u_res, vw, vh);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }

  function clear() {
    if (!gl || disposed) return;
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    try {
      if (gl) {
        if (buffer) gl.deleteBuffer(buffer);
        if (program) gl.deleteProgram(program);
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        gl.getExtension('WEBGL_lose_context')?.loseContext?.();
      }
    } catch {}
    gl = null;
    program = null;
    buffer = null;
    vs = null;
    fs = null;
    uniforms = {};
    glCanvas.width = 0;
    glCanvas.height = 0;
  }

  return {
    init,
    render,
    clear,
    dispose,
    get ready() { return !!program && !disposed; },
  };
}

/**
 * Launches the shared SAO "LINK START!" 9-scene opening & account login sequence.
 *
 * @param {object} [options]
 * @param {number|string} [options.floorNumber=1] Floor number (e.g. 41 -> "FLOOR 041")
 * @param {string} [options.floorTitle='第 1 層'] Localized floor title shown on the Welcome reveal
 * @param {string} [options.floorSubtitle] Optional English/custom subtitle shown under floorTitle
 * @param {string} [options.playerId] Default player ID (falls back to saved localStorage or 'KIRITO')
 * @param {string} [options.characterLabel] Optional character label shown in Scene 6 (defaults to playerId)
 * @param {boolean} [options.allowCustomId=false] If true, shows the interactive NerveGear "Log in_::" dialog upfront
 * @param {boolean} [options.showFloorReveal=true] Show floorTitle/floorSubtitle beneath "Welcome to Sword Art Online !"
 * @param {boolean} [options.muted=false] Mute synthesized Web Audio effects
 * @param {Function} [options.onComplete] Callback invoked when sequence finishes or is skipped: ({ playerId, skipped })
 * @returns {Promise<{ playerId: string, skipped: boolean }>}
 */
export function launchLinkStartLogin(options = {}) {
  injectStyles();

  const floorNum = String(options.floorNumber ?? 1).padStart(3, '0');
  const floorTitle = options.floorTitle || `第 ${Number(floorNum)} 層`;
  const floorSubtitle = options.floorSubtitle || `FLOOR ${floorNum} // ${floorTitle}`;
  const serverTag = `AINCRAD-${floorNum.slice(-2)}`;
  const allowCustomId = !!options.allowCustomId;
  const showFloorReveal = options.showFloorReveal !== false;
  let savedId = '';
  try { savedId = localStorage.getItem('sao_player_id') || ''; } catch {}
  let activePlayerId = (options.playerId || savedId || 'KIRITO').toUpperCase().slice(0, 18);
  const customCharLabel = typeof options.characterLabel === 'string' && options.characterLabel
    ? options.characterLabel
    : null;

  const audio = createAudioHelper(!!options.muted);
  const { pillars, warpSparks, eyeShards } = createSceneData();

  const overlay = document.createElement('div');
  overlay.className = 'sao-ls-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'SAO Link Start Login');

  const loginOverlayHtml = allowCustomId
    ? `
      <div class="sao-ls-login" aria-label="NerveGear Account Login">
        <div class="sao-ls-login-head">
          <strong>Log in_::</strong>
          <span>${escapeHtml(serverTag)}</span>
        </div>
        <div class="sao-ls-login-row">
          <span class="sao-ls-login-lbl">:account</span>
          <input class="sao-ls-login-input" id="sao-ls-id-input" type="text" maxlength="18" value="${escapeHtml(activePlayerId)}" autocomplete="off" spellcheck="false" aria-label="Player ID" />
        </div>
        <div class="sao-ls-login-row">
          <span class="sao-ls-login-lbl">:password</span>
          <div class="sao-ls-login-val">••••••••</div>
        </div>
        <button type="button" class="sao-ls-login-btn" id="sao-ls-submit">LINK START ▸</button>
        <div class="sao-ls-login-status" id="sao-ls-status">ENTER PLAYER ID TO CONNECT ${escapeHtml(serverTag)}</div>
      </div>
    `
    : `<div class="sao-ls-markers sao-ls-login"><div class="sao-ls-login-status" id="sao-ls-status">CONNECTING TO ${escapeHtml(serverTag)}...</div></div>`;

  overlay.innerHTML = `
    <canvas class="sao-ls-layer sao-ls-gl" aria-hidden="true"></canvas>
    <canvas class="sao-ls-layer sao-ls-canvas" aria-hidden="true"></canvas>
    <div class="sao-ls-markers" aria-hidden="true">
      <div class="sao-ls-senses">
        ${SENSE_KEYS.map((key, idx) => `<div class="sao-ls-sense-row" data-idx="${idx}">${key}</div>`).join('')}
      </div>
      <div class="sao-ls-banner">LINK START</div>
      <div class="sao-ls-welcome">WELCOME</div>
    </div>
    ${loginOverlayHtml}
    <button type="button" class="sao-ls-skip">SKIP ▸</button>
  `;

  document.body.appendChild(overlay);
  requestAnimationFrame(() => overlay.classList.add('active'));

  const glCanvas = overlay.querySelector('.sao-ls-gl');
  const canvas = overlay.querySelector('.sao-ls-canvas');
  const ctx = canvas.getContext('2d');
  const senseRows = Array.from(overlay.querySelectorAll('.sao-ls-sense-row'));
  const loginEl = overlay.querySelector('.sao-ls-login');
  const statusEl = overlay.querySelector('.sao-ls-login-status');
  const bannerEl = overlay.querySelector('.sao-ls-banner');
  const welcomeEl = overlay.querySelector('.sao-ls-welcome');
  const skipBtn = overlay.querySelector('.sao-ls-skip');

  const glWarp = createGLWarp(glCanvas);

  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let stageScale = 1;
  let stageOffX = 0;
  let stageOffY = 0;

  const resize = () => {
    vw = Math.max(1, window.innerWidth);
    vh = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(vw * dpr);
    canvas.height = Math.floor(vh * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const glScale = Math.min(1, STAGE_W / vw, STAGE_H / vh);
    glCanvas.width = Math.max(1, Math.floor(vw * glScale));
    glCanvas.height = Math.max(1, Math.floor(vh * glScale));

    stageScale = Math.min(vw / STAGE_W, vh / STAGE_H);
    stageOffX = (vw - STAGE_W * stageScale) * 0.5;
    stageOffY = (vh - STAGE_H * stageScale) * 0.5;
  };
  resize();
  window.addEventListener('resize', resize);

  // =========================================================
  // MATH & DRAWING HELPERS
  // =========================================================
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInOutCubic = (t) => {
    const c = clamp(t, 0, 1);
    return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
  };

  function roundRectPath(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function fillViewport(color) {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, vw, vh);
  }

  function drawWhiteVignette(alpha = 1, tint = '#f4f6f8', edgeOpacity = 0.36) {
    ctx.save();
    ctx.globalAlpha = alpha;
    fillViewport(tint);
    const maxDim = Math.max(vw, vh);
    const vig = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.25, vw / 2, vh / 2, maxDim * 0.72);
    vig.addColorStop(0, 'rgba(255,255,255,0)');
    vig.addColorStop(1, `rgba(100,116,139,${edgeOpacity})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, vw, vh);
    ctx.restore();
  }

  function withStage(fn) {
    ctx.save();
    ctx.translate(stageOffX, stageOffY);
    ctx.scale(stageScale, stageScale);
    fn();
    ctx.restore();
  }

  function drawClickRipple(x, y, progress) {
    if (progress <= 0 || progress >= 1) return;
    ctx.save();
    const r = lerp(10, 78, easeOutCubic(progress));
    ctx.strokeStyle = `rgba(254, 240, 138, ${(1 - progress) * 0.92})`;
    ctx.lineWidth = lerp(4, 1, progress);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // =========================================================
  // SCENE 1: 00.0s - 03.65s NerveGear Visor & "Link Start"
  // =========================================================
  function drawVisorScene(t) {
    fillViewport('#05070a');
    withStage(() => {
      const W = STAGE_W;
      const H = STAGE_H;
      const visorAlpha = t < 2.45 ? 1 : clamp(1 - (t - 2.45) / 0.3, 0, 1);

      if (visorAlpha > 0) {
        ctx.save();
        ctx.globalAlpha = visorAlpha;

        ctx.beginPath();
        ctx.moveTo(110, 128);
        ctx.quadraticCurveTo(W / 2, 16, W - 110, 128);
        ctx.quadraticCurveTo(W + 32, H / 2, W - 110, H - 128);
        ctx.quadraticCurveTo(W / 2, H - 16, 110, H - 128);
        ctx.quadraticCurveTo(-32, H / 2, 110, 128);
        ctx.closePath();

        const glassGrad = ctx.createRadialGradient(W / 2, H / 2, 110, W / 2, H / 2, W * 0.58);
        glassGrad.addColorStop(0, '#090e14');
        glassGrad.addColorStop(0.72, '#0d1720');
        glassGrad.addColorStop(0.92, '#153143');
        glassGrad.addColorStop(1, '#1e4d66');
        ctx.fillStyle = glassGrad;
        ctx.fill();

        ctx.save();
        ctx.clip();

        const leftGlow = ctx.createRadialGradient(-20, H / 2, 10, 40, H / 2, 230);
        leftGlow.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
        leftGlow.addColorStop(0.5, 'rgba(14, 165, 233, 0.14)');
        leftGlow.addColorStop(1, 'rgba(14, 165, 233, 0)');
        ctx.fillStyle = leftGlow;
        ctx.fillRect(0, 0, 270, H);

        const rightGlow = ctx.createRadialGradient(W + 20, H / 2, 10, W - 40, H / 2, 230);
        rightGlow.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
        rightGlow.addColorStop(0.5, 'rgba(14, 165, 233, 0.14)');
        rightGlow.addColorStop(1, 'rgba(14, 165, 233, 0)');
        ctx.fillStyle = rightGlow;
        ctx.fillRect(W - 270, 0, 270, H);

        const refl = ctx.createLinearGradient(W * 0.36, 40, W * 0.85, 310);
        refl.addColorStop(0, 'rgba(148, 197, 235, 0.1)');
        refl.addColorStop(0.5, 'rgba(186, 230, 253, 0.035)');
        refl.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = refl;
        ctx.beginPath();
        ctx.moveTo(W * 0.38, 36);
        ctx.lineTo(W * 0.86, 68);
        ctx.lineTo(W * 0.81, 275);
        ctx.lineTo(W * 0.33, 230);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
        for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);

        const hudPower = lerp(0.48, 1.0, clamp(t / 1.15, 0, 1));
        const secOffset = Math.min(2, Math.floor(t));
        const secStr = String(56 + secOffset).padStart(2, '0');
        ctx.save();
        ctx.translate(165, 168);
        ctx.scale(0.86, 1.05);
        ctx.fillStyle = `rgba(226, 232, 240, ${0.84 * hudPower})`;
        ctx.font = '600 19px "SFMono-Regular", Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.fillText('2022/11/06 Sun', 0, 0);

        ctx.font = '700 44px "SFMono-Regular", Consolas, monospace';
        ctx.fillStyle = `rgba(241, 245, 249, ${0.94 * hudPower})`;
        ctx.shadowColor = 'rgba(56, 189, 248, 0.28)';
        ctx.shadowBlur = 10 * hudPower;
        ctx.fillText(`12:59:${secStr}`, 0, 44);
        ctx.restore();

        const battPower = lerp(0.28, 1.0, clamp((t - 0.15) / 0.9, 0, 1));
        const bx = W - 210;
        const by = 158;
        ctx.strokeStyle = `rgba(203, 213, 225, ${0.86 * battPower})`;
        ctx.lineWidth = 2.5;
        roundRectPath(bx, by, 54, 24, 4);
        ctx.stroke();
        ctx.fillStyle = `rgba(203, 213, 225, ${0.86 * battPower})`;
        ctx.fillRect(bx + 54, by + 6, 5, 12);
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = `rgba(226, 232, 240, ${0.9 * battPower})`;
          ctx.fillRect(bx + 5 + i * 9.5, by + 5, 7, 14);
        }

        ctx.restore();
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
        ctx.stroke();
        ctx.restore();
      }

      if (t >= 1.85) {
        const textAlpha = t < 2.15 ? clamp((t - 1.85) / 0.3, 0, 1) : 1;
        ctx.save();
        ctx.translate(W / 2, H / 2);
        ctx.scale(0.88, 1.08);
        ctx.globalAlpha = textAlpha;
        ctx.font = '500 50px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        if (t > 2.55) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.fillText('Link Start', -1.5, 0);
          ctx.fillStyle = 'rgba(244, 114, 182, 0.25)';
          ctx.fillText('Link Start', 1.5, 0);
          ctx.shadowColor = 'rgba(186, 230, 253, 0.8)';
          ctx.shadowBlur = 18;
        }
        ctx.fillStyle = t > 2.55 ? '#ffffff' : 'rgba(226, 232, 240, 0.82)';
        ctx.fillText('Link Start', 0, 0);
        ctx.restore();
      }
    });

    if (t > 3.35) {
      const flash = easeInOutCubic((t - 3.35) / 0.3);
      const maxDim = Math.hypot(vw, vh) * 0.65;
      const burst = ctx.createRadialGradient(vw / 2, vh / 2, 10, vw / 2, vh / 2, lerp(60, maxDim, flash));
      burst.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, flash * 1.4)})`);
      burst.addColorStop(0.6, `rgba(255, 255, 255, ${flash})`);
      burst.addColorStop(1, `rgba(255, 255, 255, ${flash * 0.95})`);
      ctx.fillStyle = burst;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  // =========================================================
  // SCENE 2: 03.65s - 07.1s Tapered 3D Rainbow Pillar Tunnel
  // =========================================================
  function drawTaperedPillar(angle, rFar, rNear, wFar, wNear, color) {
    if (rNear <= rFar + 1) return;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const px = -sin;
    const py = cos;

    const x1 = cos * rFar;
    const y1 = sin * rFar;
    const x2 = cos * rNear;
    const y2 = sin * rNear;
    const hw1 = wFar * 0.5;
    const hw2 = wNear * 0.5;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1 + px * hw1, y1 + py * hw1);
    ctx.lineTo(x2 + px * hw2, y2 + py * hw2);
    ctx.arc(x2, y2, hw2, angle + Math.PI / 2, angle - Math.PI / 2, true);
    ctx.lineTo(x1 - px * hw1, y1 - py * hw1);
    ctx.arc(x1, y1, hw1, angle - Math.PI / 2, angle + Math.PI / 2, true);
    ctx.closePath();
    ctx.fill();
  }

  function drawRainbowTunnel(t) {
    const localT = t - 3.65;
    drawWhiteVignette(1, '#f8fafc', 0.32);
    if (localT < 0.2 || localT > 3.38) return;

    const p = clamp((localT - 0.2) / 3.15, 0, 1);
    const camZ = Math.pow(p, 1.38) * 74;
    const focal = 580;

    withStage(() => {
      ctx.save();
      ctx.translate(STAGE_W / 2, STAGE_H / 2);

      const visible = [];
      for (let i = 0; i < pillars.length; i++) {
        const pil = pillars[i];
        const zStart = 34 + (i / pillars.length) * 18 + (pil.radialJitter - 0.85) * 4.5;
        const zLen = 14 + pil.speed * 4.2;
        const zFront = zStart - camZ;
        const zBack = zFront + zLen;
        if (zBack <= 0.12 || zFront > 54) continue;

        const zNear = Math.max(0.08, zFront);
        const zFar = Math.max(zNear + 0.1, zBack);
        const ringLayer = (i % 5) / 4;
        const worldR = 0.16 + ringLayer * 0.88 + (pil.radialJitter - 0.85) * 0.25;
        const worldThick = (pil.thickness / 430) * (0.65 + ringLayer * 0.55);

        const rNear = (worldR * focal) / zNear;
        const rFar = (worldR * focal) / zFar;
        if (rFar > 1200 || rNear <= rFar + 1.5) continue;

        const wNear = clamp((worldThick * focal) / zNear, 1.8, 138);
        const wFar = clamp((worldThick * focal) / zFar, 1.2, 88);
        visible.push({ pil, rFar, rNear, wFar, wNear, depth: zFar });
      }

      visible.sort((a, b) => b.depth - a.depth);
      for (const item of visible) {
        drawTaperedPillar(item.pil.angle, item.rFar, item.rNear, item.wFar, item.wNear, item.pil.color);
      }
      ctx.restore();
    });
  }

  // =========================================================
  // SCENE 3: 07.1s - 10.8s 5-Sense Calibration Rings
  // =========================================================
  function drawTechRing(x, y, radius, rot, label, isOk, alpha = 1, okPulse = 0, allGreen = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;

    const isAllClear = allGreen > 0.01;
    const outerColor = isAllClear ? '#10b981' : '#38bdf8';
    const midColor = isAllClear ? '#34d399' : '#a78bfa';
    const innerColor = isAllClear ? '#6ee7b7' : 'rgba(134, 239, 172, 0.85)';
    const coreLineColor = isAllClear ? '#059669' : '#0ea5e9';

    if (isAllClear) {
      ctx.shadowColor = `rgba(16, 185, 129, ${0.75 * allGreen})`;
      ctx.shadowBlur = 18 * allGreen;
    }

    ctx.strokeStyle = isAllClear ? 'rgba(16, 185, 129, 0.7)' : 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = Math.max(1, radius * 0.008);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.99, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = outerColor;
    ctx.lineWidth = radius * 0.085;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.9, i * (Math.PI / 2) + 0.14, i * (Math.PI / 2) + 1.24);
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.rotate(-rot * 1.38);
    ctx.strokeStyle = midColor;
    ctx.lineWidth = radius * 0.068;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.77, i * ((Math.PI * 2) / 3) + 0.18, i * ((Math.PI * 2) / 3) + 1.55);
      ctx.stroke();
    }
    ctx.restore();

    if (radius > 65) {
      ctx.save();
      ctx.rotate(rot * 0.4);
      ctx.strokeStyle = isAllClear ? 'rgba(16, 185, 129, 0.6)' : 'rgba(14, 165, 233, 0.45)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const r1 = radius * 0.67;
        const r2 = radius * (i % 3 === 0 ? 0.725 : 0.7);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.rotate(rot * 0.72);
    ctx.strokeStyle = innerColor;
    ctx.lineWidth = radius * 0.055;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.61, 0.25, Math.PI * 1.68);
    ctx.stroke();

    ctx.strokeStyle = coreLineColor;
    ctx.lineWidth = Math.max(1.5, radius * 0.018);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < 6; i++) {
      const a = rot * 0.85 + (i * Math.PI) / 3;
      ctx.fillStyle = isAllClear ? '#a7f3d0' : (i % 2 === 0 ? '#e0f2fe' : '#c4b5fd');
      ctx.beginPath();
      ctx.arc(Math.cos(a) * radius * 0.84, Math.sin(a) * radius * 0.84, Math.max(2, radius * 0.024), 0, Math.PI * 2);
      ctx.fill();
    }

    if (okPulse > 0 && okPulse < 1) {
      ctx.strokeStyle = `rgba(110, 231, 183, ${(1 - okPulse) * 0.85})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, radius * (0.95 + okPulse * 0.28), 0, Math.PI * 2);
      ctx.stroke();
    }

    if (radius > 54) {
      const boxW = radius * 0.84;
      const boxH = radius * 0.29;
      ctx.fillStyle = isOk ? 'rgba(167, 243, 208, 0.92)' : 'rgba(240, 249, 255, 0.95)';
      ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
      ctx.strokeStyle = isOk ? 'rgba(16, 185, 129, 0.35)' : 'rgba(56, 189, 248, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-boxW / 2, -boxH / 2, boxW, boxH);

      ctx.fillStyle = isOk ? '#0f766e' : '#38bdf8';
      ctx.font = `500 ${Math.round(radius * 0.21)}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isOk ? 'O K' : label, 0, 1);
    } else {
      ctx.fillStyle = isAllClear ? '#34d399' : '#a7f3d0';
      ctx.fillRect(-radius * 0.34, -radius * 0.1, radius * 0.68, radius * 0.2);
    }
    ctx.restore();
  }

  function drawSenseCalibration(t) {
    drawWhiteVignette(1, '#f4f6f8', 0.34);
    const localT = t - 7.1;
    const W = STAGE_W;
    const H = STAGE_H;
    const senses = [
      { label: 'Touch', cx: W * 0.22, cy: H * 0.54, maxR: 410 },
      { label: 'sight', cx: W * 0.78, cy: H * 0.44, maxR: 320 },
      { label: 'Hearing', cx: W * 0.14, cy: H * 0.58, maxR: 390 },
      { label: 'Taste', cx: W * 0.48, cy: H * 0.46, maxR: 310 },
      { label: 'Smell', cx: W * 0.71, cy: H * 0.80, maxR: 230 },
    ];
    const step = 0.5;
    const allGreen = t >= 10.05 ? clamp((t - 10.05) / 0.18, 0, 1) : 0;
    const allGreenPulse = t >= 10.05 ? clamp((t - 10.05) / 0.45, 0, 1) : 0;
    const sceneAlpha = t > 10.58 ? clamp(1 - (t - 10.58) / 0.22, 0, 1) : 1;

    withStage(() => {
      for (let i = 0; i < senses.length; i++) {
        const s = senses[i];
        const start = i * step;
        if (localT < start) continue;
        const age = localT - start;
        const dockX = W - 82;
        const dockY = 82 + i * 116;

        let x, y, r, isOk, okPulse = 0;
        if (age < 0.34) {
          const p = easeOutCubic(age / 0.34);
          x = lerp(s.cx - 30, s.cx, p);
          y = s.cy;
          r = lerp(60, s.maxR, p);
          isOk = false;
        } else if (age < 0.64) {
          x = s.cx;
          y = s.cy;
          r = s.maxR;
          isOk = true;
          okPulse = clamp((age - 0.34) / 0.28, 0, 1);
        } else {
          const p = easeInOutCubic((age - 0.64) / 0.32);
          x = lerp(s.cx, dockX, p);
          y = lerp(s.cy, dockY, p);
          r = lerp(s.maxR, 52, p);
          isOk = true;
          if (allGreen > 0) okPulse = allGreenPulse;
        }

        drawTechRing(x, y, r, t * (1.25 + i * 0.14), s.label, isOk, sceneAlpha, okPulse, allGreen);
      }
    });
  }

  // =========================================================
  // SCENE 4: 10.8s - 12.6s Language Selection
  // =========================================================
  function drawLanguageScene(t) {
    drawWhiteVignette(1, '#f4f6f8', 0.34);
    const localT = t - 10.8;
    const enter = easeOutCubic(clamp(localT / 0.32, 0, 1));
    const exit = t > 12.35 ? clamp(1 - (t - 12.35) / 0.25, 0, 1) : 1;
    const alpha = enter * exit;
    const W = STAGE_W;
    const H = STAGE_H;

    withStage(() => {
      ctx.save();
      ctx.globalAlpha = alpha;

      const lx = W / 2 - 415;
      const ly = H / 2 - 145;
      const lw = 396;
      const lh = 66;
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.18)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      const grad1 = ctx.createLinearGradient(lx, ly, lx, ly + lh);
      grad1.addColorStop(0, '#2596ff');
      grad1.addColorStop(0.5, '#137de0');
      grad1.addColorStop(1, '#0b6bcb');
      roundRectPath(lx, ly, lw, lh, 16);
      ctx.fillStyle = grad1;
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 2;
      roundRectPath(lx, ly, lw, lh, 16);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '500 32px -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('語言', lx + lw / 2, ly + lh / 2 + 1);

      const slide = easeOutCubic(clamp((localT - 0.16) / 0.34, 0, 1));
      const rx = lerp(W / 2 - 110, W / 2 - 68, slide);
      const ry = H / 2 - 118;
      const rw = 396;
      const rh = 66;
      const isSelected = localT > 0.95;

      ctx.save();
      ctx.shadowColor = isSelected ? 'rgba(34, 211, 238, 0.45)' : 'rgba(15, 23, 42, 0.18)';
      ctx.shadowBlur = isSelected ? 20 : 14;
      ctx.shadowOffsetY = 5;
      const grad2 = ctx.createLinearGradient(rx, ry, rx, ry + rh);
      grad2.addColorStop(0, isSelected ? '#38e8ff' : '#00d4ff');
      grad2.addColorStop(1, isSelected ? '#0891b2' : '#00b4d8');
      roundRectPath(rx, ry, rw, rh, 16);
      ctx.fillStyle = grad2;
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = isSelected ? '#fef08a' : '#67e8f9';
      ctx.lineWidth = isSelected ? 3.5 : 2;
      roundRectPath(rx, ry, rw, rh, 16);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.fillText('▶ 繁體中文', rx + rw / 2, ry + rh / 2 + 1);

      if (localT > 0.95) {
        drawClickRipple(rx + rw / 2, ry + rh / 2, (localT - 0.95) / 0.45);
      }
      ctx.restore();
    });
  }

  // =========================================================
  // SCENE 5: 12.6s - 13.9s Log in_:: (auto mode)
  // =========================================================
  function drawLoginScene(t) {
    drawWhiteVignette(1, '#f4f6f8', 0.34);
    const localT = t - LOGIN_SCENE_START;
    const enter = easeOutCubic(clamp(localT / 0.24, 0, 1));
    const exit = t > 13.7 ? clamp(1 - (t - 13.7) / 0.2, 0, 1) : 1;

    withStage(() => {
      ctx.save();
      ctx.globalAlpha = enter * exit;

      const bw = 620;
      const bh = 220;
      const bx = (STAGE_W - bw) / 2;
      const by = (STAGE_H - bh) / 2;

      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;
      const bg = ctx.createLinearGradient(bx, by, bx, by + bh);
      bg.addColorStop(0, '#1992d4');
      bg.addColorStop(1, '#0b6ea8');
      roundRectPath(bx, by, bw, bh, 20);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3;
      roundRectPath(bx, by, bw, bh, 20);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '500 38px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('Log in_::', bx + 48, by + 68);

      const fx = bx + 275;
      ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(':account', fx, by + 56);

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(fx, by + 74, 285, 32);
      const displayId = activePlayerId;
      const accChars = Math.min(displayId.length, Math.floor(Math.max(0, localT - 0.14) * 20));
      ctx.fillStyle = '#334155';
      const idFontSize = displayId.length > 12 ? 17 : 20;
      ctx.font = `700 ${idFontSize}px "SFMono-Regular", Consolas, monospace`;
      ctx.fillText(displayId.slice(0, accChars), fx + 10, by + 91);

      ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText(':password', fx, by + 132);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(fx, by + 150, 285, 32);
      const pwChars = Math.min(8, Math.floor(Math.max(0, localT - 0.54) * 20));
      ctx.fillStyle = '#334155';
      ctx.font = '700 24px monospace';
      ctx.fillText('*'.repeat(pwChars), fx + 10, by + 171);

      ctx.restore();
    });
  }

  // =========================================================
  // SCENE 6: 13.9s - 15.8s 角色登錄
  // =========================================================
  function drawCharacterScene(t) {
    drawWhiteVignette(1, '#f4f6f8', 0.34);
    const localT = t - CHAR_SCENE_START;
    const enter = easeOutCubic(clamp(localT / 0.24, 0, 1));
    const exit = t > 15.55 ? clamp(1 - (t - 15.55) / 0.25, 0, 1) : 1;
    const W = STAGE_W;
    const label = customCharLabel || activePlayerId;

    withStage(() => {
      ctx.save();
      ctx.globalAlpha = enter * exit;

      const tw = 340;
      const th = 54;
      const tx = (W - tw) / 2;
      const ty = 138;
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.18)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;
      roundRectPath(tx, ty, tw, th, 27);
      ctx.fillStyle = '#0e7bb8';
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 2.5;
      roundRectPath(tx, ty, tw, th, 27);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '500 26px "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('角色登錄', W / 2, ty + th / 2 + 1);

      const bw = 660;
      const bh = 350;
      const bx = (W - bw) / 2;
      const by = 212;
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;
      const bg = ctx.createLinearGradient(bx, by, bx, by + bh);
      bg.addColorStop(0, '#1992d4');
      bg.addColorStop(1, '#0969a2');
      roundRectPath(bx, by, bw, bh, 22);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 3;
      roundRectPath(bx, by, bw, bh, 22);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '500 30px "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif';
      ctx.fillText('找到了已經登錄過的角色資料。', W / 2, by + 76);
      ctx.fillText('要使用這個角色嗎？', W / 2, by + 122);

      const pillW = Math.max(290, Math.min(540, label.length * 20 + 110));
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(W / 2 - pillW / 2, by + 178, pillW, 44);
      ctx.fillStyle = '#ffffff';
      ctx.font = `600 ${label.length > 14 ? 22 : 28}px "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif`;
      ctx.fillText(label, W / 2, by + 201);

      const yesActive = localT > 0.9;
      const btnY = by + 272;

      roundRectPath(W / 2 - 190, btnY, 130, 42, 21);
      ctx.fillStyle = yesActive ? '#38bdf8' : 'rgba(56, 189, 248, 0.45)';
      ctx.fill();
      if (yesActive) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 24px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.fillText('YES', W / 2 - 125, btnY + 22);

      roundRectPath(W / 2 + 60, btnY, 130, 42, 21);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.35)';
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText('NO', W / 2 + 125, btnY + 22);

      if (yesActive) {
        drawClickRipple(W / 2 - 125, btnY + 21, (localT - 0.9) / 0.45);
      }
      ctx.restore();
    });
  }

  // =========================================================
  // SCENE 7: 15.8s - 18.8s Welcome to Sword Art Online !
  // =========================================================
  function drawWelcomeScene(t) {
    const localT = t - 15.8;
    drawWhiteVignette(1, '#adb3ba', 0.48);

    if (localT >= 0.55) {
      const textT = localT - 0.55;
      const enter = easeOutCubic(clamp(textT / 0.45, 0, 1));
      const zoom = lerp(0.96, 1.07, clamp(textT / 2.45, 0, 1));

      withStage(() => {
        const W = STAGE_W;
        const H = STAGE_H;
        if (t >= 17.75) {
          const sp = clamp((t - 17.75) / 0.75, 0, 1);
          const spark = ctx.createRadialGradient(W / 2, H / 2, 1, W / 2, H / 2, lerp(6, 62, sp));
          spark.addColorStop(0, `rgba(224, 242, 254, ${sp * 0.95})`);
          spark.addColorStop(0.4, `rgba(56, 189, 248, ${sp * 0.6})`);
          spark.addColorStop(1, 'rgba(56, 189, 248, 0)');
          ctx.fillStyle = spark;
          ctx.beginPath();
          ctx.arc(W / 2, H / 2, lerp(6, 62, sp), 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.save();
        ctx.translate(W / 2, showFloorReveal ? H / 2 - 22 : H / 2);
        ctx.scale(zoom * 0.84, zoom * 1.16);
        ctx.globalAlpha = enter;
        ctx.fillStyle = '#0b0f14';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        ctx.font = '800 58px "Impact", "Arial Narrow", -apple-system, sans-serif';
        ctx.fillText('Welcome to', 0, -40);
        ctx.font = '800 72px "Impact", "Arial Narrow", -apple-system, sans-serif';
        ctx.fillText('Sword Art Online !', 0, 36);
        ctx.restore();

        if (showFloorReveal) {
          ctx.save();
          ctx.globalAlpha = enter * 0.92;
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(W / 2 - 120, H / 2 + 88);
          ctx.lineTo(W / 2 + 120, H / 2 + 88);
          ctx.stroke();

          ctx.fillStyle = '#0f172a';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = '600 26px "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif';
          ctx.fillText(floorTitle, W / 2, H / 2 + 122);

          ctx.fillStyle = '#334155';
          ctx.font = '600 15px "SFMono-Regular", Consolas, monospace';
          ctx.fillText(floorSubtitle, W / 2, H / 2 + 154);
          ctx.restore();
        }
      });
    }

    if (t > 18.48) {
      const p = (t - 18.48) / 0.32;
      ctx.fillStyle = `rgba(56, 189, 248, ${p * 0.85})`;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  // =========================================================
  // SCENE 8: 18.8s - 20.85s WebGL GPU Light-Speed Warp + Lightning
  // =========================================================
  function drawWarpOverlay(t) {
    ctx.clearRect(0, 0, vw, vh);
    const localT = t - WARP_START;
    const drewGL = glWarp.render(localT, 1.0, vw, vh);

    if (!drewGL) {
      const bg = ctx.createRadialGradient(vw / 2, vh / 2, 10, vw / 2, vh / 2, Math.max(vw, vh) * 0.74);
      bg.addColorStop(0, '#ffffff');
      bg.addColorStop(0.16, '#7dd3fc');
      bg.addColorStop(0.44, '#0284c7');
      bg.addColorStop(1, '#092478');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, vw, vh);
    }

    const shakeAmp = localT < 1.8 ? 4.5 : 0;
    const cx = vw / 2 + Math.sin(localT * 95) * shakeAmp * stageScale;
    const cy = vh / 2 + Math.cos(localT * 83) * shakeAmp * stageScale;
    const maxR = Math.hypot(vw, vh) * 0.56;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.globalCompositeOperation = 'lighter';

    ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 14;
    ctx.lineWidth = 2.4;
    const boltSeed = Math.floor(localT * 24);
    for (let b = 0; b < 6; b++) {
      const baseAngle = (boltSeed * 1.7 + b * 1.05) % (Math.PI * 2);
      ctx.beginPath();
      let r = 30 * stageScale;
      ctx.moveTo(Math.cos(baseAngle) * r, Math.sin(baseAngle) * r);
      for (let seg = 1; seg <= 7; seg++) {
        r += maxR / 7;
        const jitter = Math.sin(boltSeed * 9 + b * 5 + seg * 3.1) * 0.085;
        ctx.lineTo(Math.cos(baseAngle + jitter) * r, Math.sin(baseAngle + jitter) * r);
      }
      ctx.stroke();
    }
    ctx.shadowBlur = 0;

    ctx.fillStyle = '#ffffff';
    for (const s of warpSparks) {
      const phase = (s.offset + localT * s.speed) % 1;
      const dist = Math.pow(phase, 1.8) * maxR * 1.1;
      ctx.globalAlpha = clamp(phase * 1.4, 0, 1);
      ctx.beginPath();
      ctx.arc(Math.cos(s.angle) * dist, Math.sin(s.angle) * dist, s.size * (0.5 + phase) * Math.max(0.7, stageScale), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (t > 20.6) {
      const p = (t - 20.6) / 0.25;
      ctx.fillStyle = `rgba(255,255,255,${p})`;
      ctx.fillRect(0, 0, vw, vh);
    }
  }

  // =========================================================
  // SCENE 9: 20.85s - 21.8s Blinding-White Eye-Opening
  // =========================================================
  function drawEyeOpenScene(t) {
    glWarp.dispose();
    const localT = t - EYE_START;

    if (localT < 0.16) {
      fillViewport('#000000');
      return;
    }

    const openAmount = easeOutCubic(clamp((localT - 0.16) / 0.64, 0, 1));

    fillViewport('#ffffff');
    const glare = ctx.createRadialGradient(vw / 2, vh / 2, 10, vw / 2, vh / 2, Math.max(vw, vh) * 0.65);
    glare.addColorStop(0, 'rgba(255, 255, 255, 1)');
    glare.addColorStop(0.55, 'rgba(248, 252, 255, 0.96)');
    glare.addColorStop(1, 'rgba(224, 242, 254, 0.85)');
    ctx.fillStyle = glare;
    ctx.fillRect(0, 0, vw, vh);

    const shardT = localT - 0.16;
    const shardFade = clamp(1 - Math.max(0, shardT - 0.45) / 0.45, 0.25, 1);
    withStage(() => {
      ctx.save();
      ctx.translate(STAGE_W / 2, STAGE_H / 2);
      for (const s of eyeShards) {
        const sx = s.x + s.vx * shardT;
        const sy = s.y + s.vy * shardT;
        const rot = s.rot + s.vrot * shardT;
        const shimmer = 0.65 + 0.35 * Math.sin(shardT * 14 + s.rot * 3);

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(rot);
        ctx.beginPath();
        if (s.sides === 3) {
          ctx.moveTo(0, -s.size);
          ctx.lineTo(s.size * 0.78, s.size * 0.65);
          ctx.lineTo(-s.size * 0.55, s.size * 0.42);
        } else {
          ctx.moveTo(0, -s.size);
          ctx.lineTo(s.size * 0.58, 0);
          ctx.lineTo(0, s.size * 0.85);
          ctx.lineTo(-s.size * 0.58, 0);
        }
        ctx.closePath();

        ctx.fillStyle = `rgba(${s.tint}, ${s.alpha * shardFade * shimmer})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.88 * shardFade * shimmer})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    });

    const gap = openAmount * (vh * 0.72);
    const midY = vh / 2;
    const curve = lerp(22, 180, openAmount) * (vh / STAGE_H);
    if (openAmount < 0.995) {
      ctx.save();
      ctx.fillStyle = '#000000';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.95)';
      ctx.shadowBlur = lerp(42, 16, openAmount);

      ctx.beginPath();
      ctx.moveTo(-40, -40);
      ctx.lineTo(vw + 40, -40);
      ctx.lineTo(vw + 40, midY - gap * 0.5 + curve * 0.35);
      ctx.quadraticCurveTo(vw / 2, midY - gap - curve, -40, midY - gap * 0.5 + curve * 0.35);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-40, vh + 40);
      ctx.lineTo(vw + 40, vh + 40);
      ctx.lineTo(vw + 40, midY + gap * 0.5 - curve * 0.35);
      ctx.quadraticCurveTo(vw / 2, midY + gap + curve, -40, midY + gap * 0.5 - curve * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // =========================================================
  // TIMELINE, MARKERS & AUDIO CUES
  // =========================================================
  const firedCues = new Set();
  const lockedSenses = new Set();
  let loginAuthed = false;
  let bannerShown = false;
  let welcomeShown = false;

  function syncSkipTone(t) {
    const isLight = (t >= 3.65 && t < WARP_START) || t >= EYE_START + 0.16;
    skipBtn.classList.toggle('light', isLight);
  }

  function syncMarkersAndAudio(t) {
    const cue = (id, time, fn) => {
      if (t >= time && !firedCues.has(id)) {
        firedCues.add(id);
        fn();
      }
    };

    if (!audio.muted) {
      cue('tick1', 0.05, () => audio.playVisorTick());
      cue('tick2', 1.0, () => audio.playVisorTick());
      cue('tick3', 2.0, () => audio.playVisorTick());
      cue('link', 2.65, () => audio.playPadChord([261.63, 392.0, 523.25, 659.25], 1.25, 0.04));
      cue('tunnel', 4.6, () => audio.playCinematicWhoosh(2.2, 220, 2600, 52, 118, 0.13));
      cue('sense1', 7.2, () => audio.playGlassChime(1046.5, 0.42, 0.055));
      cue('sense2', 7.7, () => audio.playGlassChime(1174.66, 0.42, 0.055));
      cue('sense3', 8.2, () => audio.playGlassChime(1318.51, 0.42, 0.055));
      cue('sense4', 8.7, () => audio.playGlassChime(1567.98, 0.42, 0.055));
      cue('sense5', 9.2, () => audio.playGlassChime(1760.0, 0.48, 0.055));
      cue('allgreen', 10.05, () => audio.playPadChord([523.25, 659.25, 783.99, 1046.5], 0.9, 0.038));
      cue('lang', 11.75, () => {
        audio.playGlassChime(1318.51, 0.28, 0.05);
        audio.scheduleTimer(() => audio.playGlassChime(1975.53, 0.35, 0.045), 55);
      });
      if (!allowCustomId) {
        cue('login1', 12.75, () => audio.playTypingBurst(6));
        cue('login2', 13.15, () => audio.playTypingBurst(6));
      }
      cue('char', 14.8, () => {
        audio.playGlassChime(1174.66, 0.32, 0.055);
        audio.scheduleTimer(() => audio.playGlassChime(1760.0, 0.45, 0.05), 60);
      });
      cue('welcome', 16.35, () => audio.playPadChord([220.0, 329.63, 440.0, 554.37], 2.1, 0.038));
      cue('warp', 18.75, () => audio.playCinematicWhoosh(2.05, 320, 4200, 65, 160, 0.16));
      cue('eyeopen', 20.95, () => {
        audio.playGlassChime(2093.0, 1.1, 0.055);
        audio.playGlassChime(2637.02, 1.2, 0.04);
      });
    }

    // Lifecycle marker classes observed by floors (e.g. floor-093/ui/login.mjs)
    [7.2, 7.7, 8.2, 8.7, 9.2].forEach((trigT, idx) => {
      if (t >= trigT && !lockedSenses.has(idx)) {
        lockedSenses.add(idx);
        senseRows[idx]?.classList.add('locked');
      }
    });
    if (!allowCustomId && t >= 13.55 && !loginAuthed) {
      loginAuthed = true;
      statusEl?.classList.add('ok');
    }
    if (t >= 1.85 && !bannerShown) {
      bannerShown = true;
      bannerEl?.classList.add('show');
    }
    if (t >= 16.35 && !welcomeShown) {
      welcomeShown = true;
      welcomeEl?.classList.add('show');
    }
  }

  function renderFrame(t) {
    if (t >= GL_INIT_TIME && t < EYE_START) {
      glWarp.init();
    }
    if (t < WARP_START) {
      glWarp.clear();
    }

    if (t < 3.65) {
      overlay.style.background = '#05070a';
      drawVisorScene(t);
    } else if (t < 7.1) {
      overlay.style.background = '#f8fafc';
      drawRainbowTunnel(t);
    } else if (t < 10.8) {
      overlay.style.background = '#f4f6f8';
      drawSenseCalibration(t);
    } else if (t < LOGIN_SCENE_START) {
      overlay.style.background = '#f4f6f8';
      drawLanguageScene(t);
    } else if (t < CHAR_SCENE_START) {
      overlay.style.background = '#f4f6f8';
      drawLoginScene(t);
    } else if (t < 15.8) {
      overlay.style.background = '#f4f6f8';
      drawCharacterScene(t);
    } else if (t < WARP_START) {
      overlay.style.background = '#adb3ba';
      drawWelcomeScene(t);
    } else if (t < EYE_START) {
      overlay.style.background = '#000000';
      drawWarpOverlay(t);
    } else {
      overlay.style.background = t - EYE_START < 0.16 ? '#000000' : '#ffffff';
      drawEyeOpenScene(t);
    }
    syncSkipTone(t);
  }

  return new Promise((resolve) => {
    let rafId = 0;
    let finished = false;
    let phase = allowCustomId ? 'await_login' : 'sequence';
    let currentTime = 0;
    let lastFrameTime = performance.now();

    const cleanupResources = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      audio.clearTimers();
      window.removeEventListener('resize', resize);
      glWarp.dispose();
    };

    const finish = (skipped = false) => {
      if (finished) return;
      finished = true;
      cleanupResources();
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
      // Show immediately so floor callers & tests can find/polish #sao-ls-id-input synchronously
      loginEl.classList.add('show');
      const inputEl = overlay.querySelector('#sao-ls-id-input');
      const submitBtn = overlay.querySelector('#sao-ls-submit');
      let submitting = false;
      const beginDive = () => {
        if (phase !== 'await_login' || submitting || finished) return;
        submitting = true;
        activePlayerId = (inputEl.value.trim() || 'KIRITO').toUpperCase().slice(0, 18);
        try { localStorage.setItem('sao_player_id', activePlayerId); } catch {}
        if (statusEl) {
          statusEl.textContent = `AUTHENTICATED (${activePlayerId}) // FULL-DIVE ENGAGED`;
          statusEl.classList.add('ok');
        }
        if (!audio.muted) {
          audio.playGlassChime(2093.0, 0.5, 0.06);
        }
        audio.scheduleTimer(() => {
          if (finished) return;
          loginEl.classList.remove('show');
          phase = 'sequence_after_login';
          currentTime = 0;
          lastFrameTime = performance.now();
        }, 420);
      };
      submitBtn.addEventListener('click', beginDive);
      inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') return; // allow floor Escape handlers to trigger SKIP
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          beginDive();
        }
      });
      audio.scheduleTimer(() => {
        if (phase === 'await_login' && !finished) inputEl.focus();
      }, 180);
    }

    const tick = (now) => {
      if (finished) return;
      if (!overlay.isConnected) {
        finished = true;
        cleanupResources();
        audio.close();
        return;
      }

      const dt = Math.min(0.1, Math.max(0, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      if (phase === 'await_login') {
        renderFrame(0);
        rafId = requestAnimationFrame(tick);
        return;
      }

      currentTime += dt;
      // In interactive mode the player already entered their ID upfront, so skip the redundant Scene 5 typing pass
      if (phase === 'sequence_after_login' && currentTime >= LOGIN_SCENE_START && currentTime < CHAR_SCENE_START) {
        currentTime = CHAR_SCENE_START;
      }

      if (currentTime >= DURATION) {
        currentTime = DURATION;
        renderFrame(currentTime);
        finish(false);
        return;
      }

      syncMarkersAndAudio(currentTime);
      renderFrame(currentTime);
      rafId = requestAnimationFrame(tick);
    };

    renderFrame(0);
    rafId = requestAnimationFrame(tick);
  });
}
