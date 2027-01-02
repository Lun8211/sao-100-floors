import {fieldPace} from './field-pace.js';
import {watch} from './ironjaw.js';
// 啟動：載入、建置、彩排、標題、主迴圈
// 忙的時候先降解析度，再關遮蔽、倒影，最後縮小影子（vendor/smooth/pace.js）
import * as THREE from 'three';
import { loadAssets } from './assets.js';
import { fromStairs } from './link5x.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { screen, flag, spoken } from './start.js';
import { lang } from './lang.js';
import { VER } from './data.js';
import { createPace } from '../../floor-029/vendor/smooth/pace.js';
import { createFpsMeter } from '../../../shared/fps-meter/fps-meter.js';
import { watchOrientation } from '../../../shared/phone/orient.js';
import { stopZoom } from '../../../shared/phone/zoom.js';
const $ = i => document.getElementById(i);
function fail(kind, e) { console.error(e); screen.fail(...(kind === 'gl' ? ['這個瀏覽器開不了 3D 畫面', ['請用最新版 Safari 或 Chrome 開啟試玩網址，並確認已啟用 WebGL 2。', '電腦請打開 Chrome 的「設定 → 系統」，找到「在可用時使用圖形加速功能」。現在是開的就關掉，是關的就打開。', '按「重新啟動」，再回到這一頁。']] : ['畫面沒有載入完成', ['檢查網路後重新整理這一頁。', '如果重整還是一樣，請把這行字回報給作者：' + String(e && e.message || e).slice(0, 160)]])); }
async function boot(hot) {
  const cv = $('cv'), ui = new UI(), snd = new Sound({ on: true, mus: ui.set.mus, sfx: ui.set.sfx }); const coarse = matchMedia('(pointer:coarse)').matches; const low = ui.set.q === 'low' || (ui.set.q === 'auto' && (coarse || (navigator.hardwareConcurrency || 4) <= 4)); const tier = low ? 'low' : ui.set.q === 'high' ? 'high' : 'mid'; let r;
  try { r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); if (!r.getContext()) throw new Error('no gl'); } catch (e) { return fail('gl', e); }
  r.shadowMap.enabled = true; r.shadowMap.type = low ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; const I = new Input(cv, ui); I.end = () => { }; const G = new Game({ renderer: r, ui, snd, input: I, low, tier }); ui.bind(G, I, snd); window.__G = G;
  // 限制超高像素螢幕的初始負載。只重建一次繪圖緩衝，不縮放介面文字。
  const pixels = low ? 1280 * 800 : tier === 'high' ? 3840 * 2160 : 2560 * 1440;
  let scale = 1, level = 0;
  // 畫布大小只跟視窗走。解析度由 cine 在固定的緩衝裡縮放，不用重建；沒有 cine 的退回畫面才改畫布
  let still=false,dirty=true;
  const size = () => {
    dirty=true;const detail=still?1:scale;
    const w = innerWidth, h = innerHeight; if (!w || !h) return; const cap = Math.min(devicePixelRatio || 1, tier === 'high' ? 2 : low ? 1.5 : 1.6, Math.sqrt(pixels / (w * h))), ratio = G.cine ? cap : cap * detail;
    if (r.getPixelRatio() !== ratio || cv.width !== Math.floor(w * ratio) || cv.height !== Math.floor(h * ratio)) r.setDrawingBufferSize(w, h, ratio);
    const k = G.cine ? detail : 1; if (G.cine) { G.cine.scale = detail; G.cine.u.aoOn.value = level < 1 ? 1 : 0; G.cine.u.ssrOn.value = level < 2 ? 1 : 0; }
    G.camera.aspect = w / h; G.camera.updateProjectionMatrix(); if (G.fx) G.fx.uH.value = cv.height * .9 * k; if (G.W) { G.W.snowU.uP.value = cv.height * k / 620; const sh = G.W.sun.shadow, want = level > 2 ? 512 : full; if (sh.mapSize.x !== want) { sh.mapSize.setScalar(want); sh.map?.dispose(); sh.map = null; G.shade?.resize(); } }
  };
  let full = low ? 1024 : tier === 'high' ? 4096 : 2048;
  const on = new URLSearchParams(location.search).get('dynres') !== '0';
  const apply = (a,b) => { scale=a;level=b;size() };
  const pace = fieldPace(createPace({on,apply}),on,apply);
  let sampling=false;
  let meter = null; ui.onFps = on => { if (on && !meter) meter = createFpsMeter({ search: '?fps=1', getScale: () => scale, position: 'top' }); else if (!on && meter) { meter.dispose(); meter = null; } }; ui.onFps(ui.set.fps || new URLSearchParams(location.search).get('fps') === '1');
  watchOrientation(); stopZoom();
  addEventListener('resize', () => { size();sampling=false;pace.reset(performance.now()) });
  let pr = 0; const msg = t => screen.progress(pr, t), bar = v => screen.progress(pr = v); const frame = () => new Promise(q => { let d = 0; const f = () => { if (!d) { d = 1; q(); } }; requestAnimationFrame(f); setTimeout(f, 60); });
  let A; try { msg('讀取角色與貼圖'); A = await loadAssets('assets/', p => bar(p * .7), low); } catch (e) { return fail('net', e); }
  try {
    let i = 0; for (const s of G.build(A)) { msg('正在搭建：' + s); bar(.7 + .2 * Math.min(1, ++i / 8)); await frame(); } size(); G.mode = 'title'; G.update(.016);
    // 彩排：先平行編好著色器，再把每個房間都畫過一次，開始玩之後就不用臨時準備
    i = 0; for (const s of G.prepare()) { msg('正在預備每個房間'); bar(.9 + .1 * Math.min(1, ++i / 5)); if (s === 'compile' && r.compileAsync) { const tone = r.toneMapping; let wait; try { r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(G.cine ? G.cine.surface : null); wait = r.compileAsync(G.scene, G.camera); } finally { r.setRenderTarget(null); r.toneMapping = tone; } if (r.extensions.has('KHR_parallel_shader_compile')) await Promise.race([wait, new Promise(q => setTimeout(q, 8000))]); else wait.catch(() => { }); } await frame(); } G.update(.016); G.draw();
  } catch (e) { return fail('err', e); }
  // 玩到一半頁面換成新版：進度當存檔留著，一樣從起始畫面按 LINK START 接回原本的位置
  const live = !!(hot && hot._go && hot.v === 1);
  let save = null; try { save = hot && hot.v === 1 ? hot : JSON.parse(localStorage.getItem('f052.save') || 'null'); if (save && save.v !== 1) save = null; if (live) localStorage.setItem('f052.save', JSON.stringify({ ...save, _go: undefined, tut: undefined })); } catch { } ui.has = !!save;
  fromStairs().then(v => { G.up51 = v; });
  // 按 LINK START、跑完進場動畫之後才開始遊戲。滑鼠等玩家點畫面再鎖
  const go = s => { if (s && s.tut) G.tut = s.tut; ui.who(screen.playerId); G.start(s); I.clear(); };
  ui.onLang = flag; spoken.then(v => { ui.set.lang = v; });
  screen.muted = () => !snd.vol.on || !snd.vol.sfx; screen.calm = () => !!ui.set.brief;
  screen.on('help', () => { snd.unlock(); ui.open('help'); }).on('settings', () => { snd.unlock(); ui.open('set'); }).on('info', () => ui.open('ver'))
    .on('lang', () => { ui.set.lang = lang() === 'en' ? 'zh' : 'en'; ui.apply(); ui.speak(); });
  screen.on('press', () => { snd.unlock(); snd.play('quest'); });
  screen.on('enter', ({ choice }) => { go(choice === 'resume' ? save : null); /* 趁白色畫面還沒退掉，先把第一格算好 */ G.update(.016); G.draw(); });
  const reel=document.createElement('button');
  reel.className='watch52';reel.textContent='▷ 王房觀賞 · 35 秒';
  reel.onclick=()=>{snd.unlock();watch(G);};document.querySelector('.ss').append(reel);
  screen.ready({ resume: save ? 'Lv ' + save.lv : null }); if (live) ui.toast(`更新到 ${VER} 了，進度還在。按 LINK START 接著玩`, 7);
  try { window.claude?.hot?.snapshot(() => G.reel || G.mode === 'title' || G.mode === 'load' ? (save || {}) : { ...G.dump(), tut: G.tut, _go: 1 }); } catch { }
  document.addEventListener('visibilitychange', () => { snd.pause(document.hidden); if (document.hidden) { G.save(); I.drop(); I.clear(); I.lx = I.ly = 0; } last = 0; pace.reset(performance.now()); }); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); G.save(); ui.toast('畫面中斷了，重新整理就能從存檔繼續', 8); });
  addEventListener('pointerdown', () => { if (G.cut && G.cut.skip === false && G.cut.t > .8) G.cut.skip = true; });
  document.addEventListener('pointerlockchange', () => { if (!I.locked() && G.mode === 'play' && !ui.pan && I.cur !== 'touch' && I.wasL) ui.open('bag'); I.wasL = I.locked(); });
  let last = 0, seen = false;
  const loop = t => {
    requestAnimationFrame(loop);
    if (document.hidden) return;
    const dt = last ? (t - last) / 1000 : .016;
    last = t;
    if (screen.covered) { seen = true; return; } // 進場動畫蓋滿時不算 3D，讓動畫跑得順
    if (seen) { seen = false; pace.reset(t); meter?.reset(); } meter?.tick(t);
    try {
      // 動作與碰撞每步最多 50ms。短暫掉幀補第二步，長停頓不追趕整段時間。
      if(still!==!!G.reel?.paused){still=!!G.reel?.paused;size();pace.reset(t);}
      if(still&&!dirty)return;
      const elapsed=Math.min(G.reel?.5:.1,dt),steps=G.reel?Math.max(1,Math.ceil(elapsed*30)):elapsed>.05?2:1;
      for (let i = 0; i < steps; i++) G.update(elapsed / steps);
      G.draw();dirty=false;
      const playing = !still && G.mode === 'play' && !G.reel;
      if(playing !== sampling){sampling=playing;pace.reset(t)}
      else if(playing)pace.sample(t,dt*1000);
    } catch (e) {
      if (!loop.err) {
        loop.err = 1;
        console.error(e);
        ui.toast('發生錯誤：' + String(e.message).slice(0, 90), 8);
      }
    }
  };
  requestAnimationFrame(loop);
}
const hot = window.claude?.hot; hot?.ready ? hot.ready(d => boot(d)) : boot(hot?.data || null);
