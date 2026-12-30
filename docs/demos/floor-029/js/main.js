import {record,report as showStats} from './passage-meter.js';
import {watch} from './lodrun.js';
import { fieldPace } from './field-pace.js';
// 啟動：載入、建置、接上起始畫面、主迴圈、動態解析度
import { enabled } from '../../../shared/dynres/dynres.js';
import { createPace } from '../vendor/smooth/pace.js';
import { watchOrientation } from '../../../shared/phone/orient.js';
import { stopZoom } from '../../../shared/phone/zoom.js';
import { playWhenSilent } from '../../../shared/phone/sound.js';
import { createFpsMeter } from '../../../shared/fps-meter/fps-meter.js';
import { screen } from './start.js';
import * as THREE from 'three';
import { loadAssets } from './assets.js';
import { Game } from './game.js';
import { UI } from './ui.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
const $ = i => document.getElementById(i);
function fail(kind, e) {
  console.error(e);
  if (kind === 'gl') screen.fail('這個瀏覽器開不了 3D 畫面', ['請用最新版 Safari 或 Chrome 開啟試玩網址，並確認已啟用 WebGL 2。', '電腦請打開 Chrome 的「設定 → 系統」，找到「在可用時使用圖形加速功能」。現在是開的就關掉，是關的就打開。', '按「重新啟動」，再回到這一頁。']);
  else screen.fail('畫面沒有載入完成', ['檢查網路後重新整理這一頁。', '如果重整還是一樣，請把這行字回報給作者：' + String(e && e.message || e).slice(0, 160)]);
}
watchOrientation(); stopZoom(); playWhenSilent(); // 手機轉向、連點放大、靜音鍵：計畫共用模組 S41 原檔
async function boot(hot) {
  const cv = $('cv'), ui = new UI(), snd = new Sound({ on: true, mus: ui.set.mus, sfx: ui.set.sfx }); const coarse = matchMedia('(pointer:coarse)').matches; const low = ui.set.q === 'low' || (ui.set.q === 'auto' && (coarse || (navigator.hardwareConcurrency || 4) <= 4)); const tier = low ? 'low' : ui.set.q === 'high' ? 'high' : 'mid'; let r;
  try { r = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); if (!r.getContext()) throw new Error('no gl'); } catch (e) { return fail('gl', e); }
  r.shadowMap.enabled = true; r.shadowMap.type = low ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; const I = new Input(cv, ui); I.end = () => { }; const G = new Game({ renderer: r, ui, snd, input: I, low, tier }); ui.bind(G, I, snd); window.__G = G;
  // 一次改完繪圖緩衝，保留 CSS 和觸控座標。避免高 DPI 裝置一開始就超出預算。
  const opts = new URLSearchParams(location.search);
  const bench=opts.get("bench")==="1";
  let scale=1, dirty=true, resizePending=false;
  const size=()=>{
    const w=innerWidth, h=innerHeight;
    if(!w || !h) return;
    const maxPixels=G.q.high?4200000:low?1600000:2600000;
    const cap=Math.min(devicePixelRatio||1, G.q.high?2:low?1.5:1.75, Math.sqrt(maxPixels/(w*h)));
    // 暫停觀賞時僅重繪一次原解析度，繼續時還原自動降載比例。
    const ratio=G.reel?.paused ? cap : Math.max(Math.min(.5,cap), cap*scale);
    if(r.getPixelRatio()!==ratio || cv.width!==Math.floor(w*ratio) || cv.height!==Math.floor(h*ratio))
      r.setDrawingBufferSize(w,h,ratio);
    G.camera.aspect=w/h; G.camera.updateProjectionMatrix();
    if(G.fx) G.fx.uH.value=cv.height*.9;
    if(G.W?.snowU) G.W.snowU.uP.value=cv.height/620;
    dirty=true;
  };
  // 忙的時候先降解析度，再關接觸陰影、倒影，最後縮小影子；順了再開回來（共用做法，學第 74 層）
  let level=0;
  const on=enabled(opts.get('dynres'));
  const apply=(value,lv)=>{
    if(value!==scale){scale=value; resizePending=true;}
    if(lv!==level){level=lv; G.ease(lv);}
  };
  const pace=fieldPace(createPace({on,apply}),on,apply);
  const resize=()=>{resizePending=true;};
  addEventListener('resize',resize);
  addEventListener('orientationchange',()=>setTimeout(resize,250));
  const meter=document.createElement('output');
  meter.id='perf';meter.hidden=opts.get('fps')!=='1';document.body.append(meter);
  addEventListener('keydown',e=>{
    if(e.code==='F3'&&!e.repeat){ e.preventDefault(); meter.hidden=!meter.hidden; }
  });
  // 幀率顯示：計畫共用模組 S38 原檔；設定裡可以關
  let fpsM = null; const fpsOn = on => { if (on && !fpsM) fpsM = createFpsMeter({ search: '?fps=1', getScale: () => scale }); else if (!on && fpsM) { fpsM.dispose(); fpsM = null; } }; ui.onFps = fpsOn; fpsOn(ui.set.fps !== false);
  const frame = () => new Promise(q => { let d = 0; const f = () => { if (!d) { d = 1; q(); } }; requestAnimationFrame(f); setTimeout(f, 60); });
  let A; try { screen.progress(0, '讀取角色與貼圖'); A = await loadAssets('assets/', p => screen.progress(p * .8), low); } catch (e) { return fail('net', e); }
  try { let i = 0; for (const s of G.build(A)) { screen.progress(.8 + .2 * Math.min(1, ++i / 8), '正在搭建：' + s); await frame(); } G.mode = 'title'; G.update(.016);
    // 彩排用很小的畫面，先平行編好著色器再把每個場景畫過一次
    r.setDrawingBufferSize(96, 54, 1); for (const s of G.prepare()) { screen.progress(1, '正在預備每個房間'); if (s === 'compile' && r.compileAsync) { const tone = r.toneMapping; let wait; try { r.toneMapping = THREE.NoToneMapping; r.setRenderTarget(G.cine ? G.cine.surface : null); wait = r.compileAsync(G.scene, G.camera); } finally { r.setRenderTarget(null); r.toneMapping = tone; } await Promise.race([wait, new Promise(q => setTimeout(q, 6000))]); } await frame(); } size(); G.update(.016); G.draw(); } catch (e) { return fail('err', e); }
  let save = null; try { save = hot && hot.v === 1 ? hot : JSON.parse(localStorage.getItem('f029.save') || 'null'); if (save && save.v !== 1) save = null; } catch { } ui.has = !!save;
  // LINK START：按下去先解鎖聲音，登入和潛行跑完才開始，中間遊戲不收操作
  const vol = v => { try { snd.master?.gain.setTargetAtTime(snd.vol.on ? .9 * v : 0, snd.ac.currentTime, .25); } catch { } };
  const go = s => { I.clear(); I.k = {}; I.drop(); snd.play('quest'); if (s && s.tut) G.tut = s.tut; $('who').textContent = screen.playerId; G.start(s); if (s && !coarse && !I.locked()) ui.toast('點一下畫面，就能用滑鼠轉視角', 5); };
  screen.muted = () => !(ui.set.sfx > 0); screen.calm = () => ui.set.calm;
  screen.on('help', () => { snd.unlock(); ui.open('help'); }).on('settings', () => { snd.unlock(); ui.open('set'); }).on('info', () => ui.open('ver'))
    .on('press', () => { snd.unlock(); vol(.22); }).on('enter', ({ choice }) => { vol(1); go(choice === 'resume' ? save : null); });
  // 換新版時分頁會自動重載並帶回進度，也一樣先停在起始畫面，由玩家按 LINK START 接著玩
  screen.ready({ resume: save ? 'Lv ' + (save.lv || 43) : null });
  const reel=document.createElement('button');reel.className='watch29';reel.textContent='▷ 王房觀賞 · 35 秒';reel.onclick=()=>{snd.unlock();vol(1);watch(G);};document.querySelector('.ss').append(reel);
  try { window.claude?.hot?.snapshot(() => G.reel || G.mode === 'title' || G.mode === 'load' ? (save || {}) : { ...G.dump(), tut: G.tut }); } catch { }
  document.addEventListener('visibilitychange', () => { snd.pause(document.hidden); if (document.hidden) { G.save(); I.drop(); } last = 0; }); cv.addEventListener('webglcontextlost', e => { e.preventDefault(); G.save(); ui.toast('畫面中斷了，重新整理就能從存檔繼續', 8); });
  document.addEventListener('pointerlockchange', () => { if (!I.locked() && G.mode === 'play' && !ui.pan && I.cur !== 'touch' && I.wasL) ui.open('bag'); I.wasL = I.locked(); });
  let last=0, paused=false, elapsed=0, frames=0;
  const samples=[];
  function sample(t,ms){
    pace.sample(t,ms);
    if(ms>500){elapsed=frames=samples.length=0;return;}
    elapsed+=ms;frames++;
    if(!meter.hidden)samples.push(ms);
    if(elapsed<1000)return;
    G.fps=1000*frames/elapsed;
    if(!meter.hidden){
      samples.sort((a,b)=>a-b);
      const tail=samples[Math.floor(samples.length*.9)]||0;
      meter.textContent=Math.round(G.fps)+' FPS  ·  P90 '+tail.toFixed(1)+' ms  ·  '+cv.width+'×'+cv.height+'  ·  '+r.info.render.calls+' draws';
    }
    elapsed=frames=samples.length=0;
  }
  let still=false;
  const loop=t=>{
    requestAnimationFrame(loop);
    if(document.hidden)return;
    if(still!==!!G.reel?.paused){still=!!G.reel?.paused;resizePending=true;}
    const wait=G.mode==='menu' || screen.covered || !!G.reel?.paused, reset=!last || paused!==wait || resizePending;
    if(resizePending){resizePending=false; size();}
    if(reset){pace.reset(t);elapsed=frames=samples.length=0;}
    fpsM?.tick(t);
    const ms=reset?1000/60:Math.max(.01,t-last);
    last=t;
    try{
      // 低幀率分兩小步推進，畫面只提交一次。分頁喚醒不追算離開的時間。
      const dt=Math.min(ms/1000,.1);
      if(G.reel){
        const v=G.reel;
        if(bench&&!wait&&!paused&&v.t>0&&!reset)record(v,v.t,ms,cv);
        const elapsed=Math.min(ms/1000,.5),steps=Math.ceil(elapsed*30);
        for(let i=0;i<steps;i++)G.update(elapsed/steps);
        if(bench&&!wait&&v.paused)showStats(v.label.closest('.lodrun'),v);
      }else if(!wait && dt>.05){ G.update(dt*.5); G.update(dt*.5); }
      else G.update(dt);
      if(!wait || !paused || dirty){G.draw(); dirty=false;}
    }catch(e){
      if(!loop.err){loop.err=1;console.error(e);ui.toast('發生錯誤　'+String(e.message).slice(0,90),8);}
    }
    paused=wait;
    if(!wait && !reset)sample(t,ms);
  };
  requestAnimationFrame(loop);

}
const hot = window.claude?.hot; hot?.ready ? hot.ready(d => boot(d)) : boot(hot?.data || null);
