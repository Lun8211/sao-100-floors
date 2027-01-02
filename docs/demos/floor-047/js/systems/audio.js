/**
 * 第 47 層 回憶之丘與繁花之城 — 程序化音效
 * 職責：合成音效與環境聲
 * 來源：原單檔 index.html 第 4230–4230 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：nightT
 * 匯出（kernel 共享）：Snd
 */

let kernel;

/* ══ 社群共用 BGM（Discussion #340 BgmCrossfader）整合 ══
 * 音軌借用 floor-001 既有 .ogg（相對頁面路徑，不複製檔）。
 * 載入失敗／onFallback／?bgm=local → 程序化 BGM 全量 fallback（原行為不變）。
 * 共用播放中：程序化只留 pad 氛圍層（music bus ≈0.12），旋律／琶音／鼓停，避免雙打架。
 * 以下純函數抽出供邏輯測試（tests-bgm-047.mjs）。 */
export const SHARED_BGM_PATH = "../../../../shared/audio/bgm-player.js";
export const BGM_TRACKS = {
  town:   "../floor-001/audio/floor-001-town-beginnings.ogg",
  plains: "../floor-001/audio/floor-001-emerald-plains.ogg",
  combat: "../floor-001/audio/floor-001-field-combat.ogg",
  boss:   "../floor-001/audio/floor-001-boss-illfang.ogg",
};
/* 淡化（ms，建議值）：in=切入該軌 fadeIn、out=離開該軌 fadeOut */
export const BGM_FADES = {
  town:   { in: 2200, out: 1400 },
  plains: { in: 1400, out: 1800 },
  combat: { in: 900,  out: 1500 },
  boss:   { in: 1200, out: 1200 },
};
/* 城鎮判定座標（查 terrain.js／landmarks.js／config.js）：
 * 轉移門廣場圓心 (0,20) r15.5、噴泉環 r6.4、出生點 (0,30.5)；
 * 花街主道 x∈±5.25、z −24…20，店屋 x≈±13、z 13…−21；教堂 (−30,−4)、旅館 (29,−2)。
 * 取城鎮重心 (0,2) 圓判定涵蓋以上全部（教堂距 30.6、旅館 29.3、廣場南緣 33.5）；
 * 北端 z=−20.5「回憶之丘」拱門外沿花道 z≲−36 即野外（plains）。
 * 距離遲滯：入城 r<32、出城 r>38（prev=town 用 rOut），邊界不抖。 */
export const BGM_TOWN = { x: 0, z: 2, rIn: 32, rOut: 38 };
export const BGM_DEBOUNCE_MS = 1500;

/** 場景判定（優先序 boss > combat > town/plains）。 */
export function bgmSceneFor({ boss = false, combat = false, pos = null, prev = null } = {}) {
  if (boss) return "boss";
  if (combat) return "combat";
  if (!pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z))
    return (prev === "plains" || prev === "town") ? prev : "town";
  const d = Math.hypot(pos.x - BGM_TOWN.x, pos.z - BGM_TOWN.z);
  return d < (prev === "town" ? BGM_TOWN.rOut : BGM_TOWN.rIn) ? "town" : "plains";
}

/** 切換防抖：boss／combat 切入立即（淡化本身即平滑）；其餘切換（脫戰、城鎮↔野外）
 *  候選狀態須持續 ≥debounceMs 才切，避免仇恨／邊界閃爍造成 BGM 抖動。 */
export function createBgmSwitcher(debounceMs = BGM_DEBOUNCE_MS) {
  let current = null, candidate = null, since = 0;
  return {
    get current() { return current; },
    reset(track = null) { current = track; candidate = null; },
    update(desired, nowMs) {
      if (!desired || desired === current) { candidate = null; return null; }
      if (desired === "boss" || desired === "combat") {
        current = desired; candidate = null; return desired;
      }
      if (candidate !== desired) { candidate = desired; since = nowMs; return null; }
      if (nowMs - since >= debounceMs) { current = desired; candidate = null; return desired; }
      return null;
    },
  };
}

/** HUD 音量 → 共用 BGM 映射：master=clamp01(volume)，volume=0 時 muted。 */
export function bgmVolumeMap(v) {
  const master = Math.min(1, Math.max(0, Number(v) || 0));
  return { master, muted: master === 0 };
}

/** 轉場參數：fadeIn 用目標軌、fadeOut 用來源軌；boss 僅切入時 restart。 */
export function bgmTransition(from, to) {
  return {
    fadeInMs: (BGM_FADES[to] || {}).in ?? 1400,
    fadeOutMs: (BGM_FADES[from] || BGM_FADES[to] || {}).out ?? 1400,
    restart: to === "boss" && from !== "boss",
  };
}


/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  if(typeof AudioSys!=="undefined")kernel.AudioSys=AudioSys;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

/* 共用音效（shared/audio/sfx-player.js＋第 1 層 global OGG，CC BY-SA 4.0）：
   戰鬥/UI/腳步換共用包；bell/bloom/pollen/talk/ambient 環境特色與 TTS 保留自製。
   未載入或載入失敗時 play() 回 false，各方法照原程序化合成 fallback。 */
const SHARED_SFX_MAP_047 = {
  ui: "ui-button-click.ogg",
  swing0: "../skill_slash_1.ogg", swing1: "../skill_slash_2.ogg", swing2: "../skill_slash_3.ogg",
  hit: "combat-hit.ogg", crit: "combat-guard-break.ogg",
  shatter: "sys-polygon-shatter.ogg", coin: "item-pickup.ogg",
  warp: "sys-teleport-gate.ogg", hurt: "combat-impact-blunt.ogg", bite: "combat-hit.ogg",
  stepStone: ["footstep-stone-01.ogg","footstep-stone-02.ogg","footstep-stone-03.ogg"],
  stepWood: ["footstep-wood-01.ogg","footstep-wood-02.ogg","footstep-wood-03.ogg"],
  stepGrass: ["footstep-grass-01.ogg","footstep-grass-02.ogg","footstep-grass-03.ogg"],
};
let sharedSfx47 = null;
function initSharedSfx47(snd) {
  if (sharedSfx47) return;
  import("../../../../shared/audio/sfx-player.js").then(({ createSharedSfx }) => {
    sharedSfx47 = createSharedSfx({
      map: SHARED_SFX_MAP_047,
      getContext: () => snd.ctx,
      getDestination: () => snd.master,
      isEnabled: () => snd.on,
      getVolume: () => 1, /* 主音量由 AudioSys master 統一控制，避免滑桿倍率套兩次 */
    });
    snd.sharedSfx = sharedSfx47;
    sharedSfx47.preload();
  }).catch(() => { /* 載入失敗：全程程序化 fallback */ });
}
const playShared47 = (name, opt) => !!(sharedSfx47 && sharedSfx47.play(name, opt));


/* ---------- 程序化音效 ---------- */
kernel.Snd = {ctx:null,on:true,
  init(){if(this.ctx){if(this.ctx.state==="suspended")this.ctx.resume();return}
    try{this.ctx=new (window.AudioContext||window.webkitAudioContext)();
      this.master=this.ctx.createGain();this.master.gain.value=.8;
      const comp=this.ctx.createDynamicsCompressor();
      this.master.connect(comp);comp.connect(this.ctx.destination);
      // 殘響
      const len=this.ctx.sampleRate*2.4,buf=this.ctx.createBuffer(2,len,this.ctx.sampleRate);
      for(let c=0;c<2;c++){const d=buf.getChannelData(c);
        for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6)}
      this.verb=this.ctx.createConvolver();this.verb.buffer=buf;
      this.wet=this.ctx.createGain();this.wet.gain.value=.4;
      this.verb.connect(this.wet);this.wet.connect(this.master);
      this.ambient(); initSharedSfx47(this); if(kernel.AudioSys)kernel.AudioSys.unlock(this.ctx,this.master);
    }catch(e){}},
  env(g,t,a,d,peak){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+a);
    g.gain.exponentialRampToValueAtTime(.0001,t+a+d)},
  tone(f,type,a,d,peak,slide,verb){if(!this.ctx||!this.on)return;
    const t=this.ctx.currentTime,o=this.ctx.createOscillator(),g=this.ctx.createGain();
    o.type=type||"sine";o.frequency.setValueAtTime(f,t);
    if(slide)o.frequency.exponentialRampToValueAtTime(Math.max(20,slide),t+a+d);
    this.env(g,t,a,d,peak);o.connect(g);g.connect(this.master);
    if(verb!==false)g.connect(this.verb);
    o.start(t);o.stop(t+a+d+.1)},
  noise(a,d,peak,f0,f1,q){if(!this.ctx||!this.on)return;
    const t=this.ctx.currentTime,len=this.ctx.sampleRate*(a+d+.1);
    const buf=this.ctx.createBuffer(1,len,this.ctx.sampleRate),ch=buf.getChannelData(0);
    for(let i=0;i<len;i++)ch[i]=Math.random()*2-1;
    const src=this.ctx.createBufferSource();src.buffer=buf;
    const fl=this.ctx.createBiquadFilter();fl.type="bandpass";fl.Q.value=q||1;
    fl.frequency.setValueAtTime(f0,t);fl.frequency.exponentialRampToValueAtTime(f1,t+a+d);
    const g=this.ctx.createGain();this.env(g,t,a,d,peak);
    src.connect(fl);fl.connect(g);g.connect(this.master);g.connect(this.verb);
    src.start(t)},
  ambient(){ // 風 + 遠處鳥鳴 + 花田蟲鳴
    const ctx=this.ctx,len=ctx.sampleRate*4,buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);
    let last=0;for(let i=0;i<len;i++){last=(last+.02*(Math.random()*2-1))/1.02;d[i]=last*3.2}
    const src=ctx.createBufferSource();src.buffer=buf;src.loop=true;
    const fl=ctx.createBiquadFilter();fl.type="lowpass";fl.frequency.value=420;
    this.windG=ctx.createGain();this.windG.gain.value=.12;
    src.connect(fl);fl.connect(this.windG);this.windG.connect(this.master);src.start();
    const lfo=ctx.createOscillator(),lg=ctx.createGain();
    lfo.frequency.value=.07;lg.gain.value=.06;lfo.connect(lg);lg.connect(this.windG.gain);lfo.start();
    const chirp=()=>{if(!this.on||kernel.nightT>.5){setTimeout(chirp,3000);return}
      const n=2+(Math.random()*4|0),base=2400+Math.random()*1600;
      for(let i=0;i<n;i++)setTimeout(()=>this.tone(base+Math.random()*700,"sine",.012,.14,.045,base*1.3),i*130+Math.random()*60);
      setTimeout(chirp,1800+Math.random()*5200)};
    setTimeout(chirp,900);
  },
  ui(){if(playShared47("ui"))return;this.tone(1320,"sine",.005,.16,.12,1760)},
  talk(){this.tone(880+Math.random()*220,"sine",.004,.07,.035)},
  swing(n){if(kernel.AudioSys)kernel.AudioSys.grunt("attack");if(playShared47("swing"+(((n|0)%3+3)%3)))return;this.noise(.02,.2,.34,900+n*300,3400+n*700,1.4);this.tone(220+n*90,"triangle",.01,.18,.06,90)},
  hit(crit){if(playShared47(crit?"crit":"hit"))return;this.noise(.004,.14,.4,2400,700,.8);this.tone(crit?1560:980,"triangle",.004,.22,.16,420);
    if(crit)this.tone(2340,"sine",.004,.4,.12)},
  shatter(){if(playShared47("shatter"))return;for(let i=0;i<9;i++)setTimeout(()=>this.tone(1800+Math.random()*2600,"sine",.003,.5,.09),i*36);
    this.noise(.005,.5,.2,5200,1400,.6)},
  bell(){const f=196;
    [[1,.5,4.5],[2.02,.3,3.4],[2.74,.2,2.6],[3.76,.13,1.8],[5.4,.07,1.1],[8.9,.035,.6]].forEach(([m,p,d])=>
      this.tone(f*m,"sine",.004,d,p));
    this.noise(.003,.12,.1,3800,1200,2)},
  coin(){if(kernel.AudioSys)kernel.AudioSys.jingle();if(playShared47("coin"))return;this.tone(2093,"sine",.004,.5,.14);setTimeout(()=>this.tone(2637,"sine",.004,.7,.1),70);
    setTimeout(()=>this.noise(.01,.3,.08,3000,900,1),240)},
  bloom(){[523.25,659.25,783.99,1046.5,1318.5,1568].forEach((f,i)=>
      setTimeout(()=>this.tone(f,"sine",.02,2.4,.13),i*190));
    this.noise(.4,2.2,.05,6000,9000,.5)},
  warp(){if(playShared47("warp"))return;this.noise(.08,.7,.2,400,5200,1.2);this.tone(440,"sine",.05,.8,.1,1320)},
  hurt(){if(kernel.AudioSys)kernel.AudioSys.grunt("hurt");if(playShared47("hurt"))return;this.tone(160,"sawtooth",.005,.2,.12,80);this.noise(.004,.12,.18,700,240,1)},
  bite(){if(playShared47("bite",{pitch:.8}))return;this.noise(.004,.1,.34,1500,300,1);this.tone(120,"triangle",.004,.16,.2,60)},
  pollen(){this.noise(.02,.3,.14,900,2600,1)},
  step(run,surface){if(playShared47(surface==="stone"?"stepStone":surface==="wood"?"stepWood":"stepGrass",{gain:run?.9:.65}))return;const f=surface==="stone"?900:surface==="wood"?520:340;this.noise(.004,.07,run?.075:.045,f,f*.45,.7)},
};
}

/* ══════════ 完整音訊系統（原創程序化 BGM／環境／語音，2026-12-15）══════════
* BGM 為原創和弦進行即時合成，無外部音檔、無版權問題。
* 適應式分層：探索 pad+旋律、夜間稀疏、戰鬥加鼓與緊張層（小節邊界切換）。
* NPC 語音：speechSynthesis zh-TW 優先，無可用語音降級程序化咕噥音。
*/
const AudioSys = (() => {
const CFG = {floor:"047",stepDur:.34,padType:"triangle",leadType:"sine",
 chords:[[53,57,60],[50,53,57],[46,50,53],[48,52,55]],
 melody:[69,0,72,0,76,74,72,0,69,0,67,0,69,0,0,0,65,0,69,0,72,70,69,0,67,0,64,0,65,0,0,0],
 night:k=>k.nightT||0, monsters:k=>k.monsters, playerPos:k=>k.player&&k.player.pos,
 extraCombat:k=>!!(k.bossState&&k.bossState.active),
 emitters:[{x:0,z:0,vol:.10,freq:900,type:"bandpass",range:40,rate:.7},
           {x:0,z:-60,vol:.06,freq:2400,type:"highpass",range:60,rate:1.4}]};
let ctx=null, master=null, bus={}, verb=null, noiseBuf=null;
let started=false, step=0, nextT=0, timer=null, intensity=0, targetI=0, nightF=0;
let voiceOn=true, volume=0.9, lastGrunt=0, speaking=false;
/* 共用 BGM 狀態：mode local（?bgm=local／未載入）| loading | shared | fallback */
let bgm=null, bgmMode="local", sharedActive=false, bgmTrack=null, bgmTried=false, lastBgmPoll=0;
const bgmSwitcher=createBgmSwitcher();
try{ const s=JSON.parse(localStorage.getItem("sao_f47_v2_save_audio")||localStorage.getItem("sao-audio-"+CFG.floor)||"{}");
if(typeof s.voiceOn==="boolean")voiceOn=s.voiceOn;
if(typeof s.volume==="number")volume=Math.min(1,Math.max(0,s.volume));}catch(e){}
const save=()=>{ try{localStorage.setItem("sao_f47_v2_save_audio",JSON.stringify({voiceOn,volume}))}catch(e){}};
const mf=m=>440*Math.pow(2,(m-69)/12);
function makeIR(sec,decay){ const len=Math.floor(ctx.sampleRate*sec),buf=ctx.createBuffer(2,len,ctx.sampleRate);
for(let c=0;c<2;c++){const d=buf.getChannelData(c);let last=0;
for(let i=0;i<len;i++){const w=Math.random()*2-1;last=last*.72+w*.28;d[i]=last*Math.pow(1-i/len,decay)}}
return buf;}
function unlock(existingCtx, existingMaster){
if(ctx){ if(ctx.state==="suspended")ctx.resume(); startMusic(); initSharedBgm(); return ctx;}
try{
ctx = existingCtx || new (window.AudioContext||window.webkitAudioContext)({latencyHint:"interactive"});
if(ctx.state==="suspended")ctx.resume();
master = ctx.createGain(); master.gain.value=volume;
const lim=ctx.createDynamicsCompressor();
lim.threshold.value=-12; lim.ratio.value=12; lim.attack.value=.002; lim.release.value=.2;
master.connect(lim); lim.connect(ctx.destination);
if(existingMaster){ try{existingMaster.disconnect()}catch(e){} existingMaster.connect(master);}
for(const n of ["music","sfx","ambient","voice"]){ bus[n]=ctx.createGain();
bus[n].gain.value=n==="music"?.5:n==="ambient"?.6:1; bus[n].connect(master);}
verb=ctx.createConvolver(); verb.buffer=makeIR(2.4,2.6);
const vg=ctx.createGain(); vg.gain.value=.35; verb.connect(vg); vg.connect(master);
const len=ctx.sampleRate*2; noiseBuf=ctx.createBuffer(1,len,ctx.sampleRate);
const d=noiseBuf.getChannelData(0); for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
startAmbient(); startMusic(); buildPanel(); updateStatus(); initSharedBgm();
}catch(e){ ctx=null;}
return ctx;
}
function env(g,t,a,peak,dur){ g.gain.setValueAtTime(0,t);
g.gain.linearRampToValueAtTime(peak,t+a);
g.gain.exponentialRampToValueAtTime(.0001,t+dur);}
function note(midi,t,dur,peak,type,busName,verbSend,glide){
if(!ctx)return; const o=ctx.createOscillator(),g=ctx.createGain();
o.type=type||"sine"; o.frequency.setValueAtTime(mf(midi),t);
if(glide)o.frequency.exponentialRampToValueAtTime(mf(glide),t+dur);
env(g,t,.015,peak,dur); o.connect(g); g.connect(bus[busName||"music"]);
if(verbSend){const s=ctx.createGain();s.gain.value=verbSend;g.connect(s);s.connect(verb);}
o.start(t); o.stop(t+dur+.1);
}
function noise(t,dur,peak,fType,f0,f1,busName,q){
if(!ctx)return; const s=ctx.createBufferSource(); s.buffer=noiseBuf; s.loop=true;
const f=ctx.createBiquadFilter(); f.type=fType||"bandpass"; f.Q.value=q||1;
f.frequency.setValueAtTime(f0,t);
if(f1)f.frequency.exponentialRampToValueAtTime(Math.max(30,f1),t+dur);
const g=ctx.createGain(); env(g,t,.008,peak,dur);
s.connect(f); f.connect(g); g.connect(bus[busName||"sfx"]);
s.start(t,Math.random()*1.5); s.stop(t+dur+.1);
}
/* ── 社群共用 BGM：載入／場景切換／fallback ── */
function applySharedMix(){ // 共用播放中程序化只留 pad 氛圍層；fallback 恢復全量
if(bus.music&&ctx)bus.music.gain.setTargetAtTime(sharedActive?.12:.5,ctx.currentTime,.6);
}
function bgmFallback(){ // 載入失敗／onFallback → 程序化 BGM 全量（原行為）
sharedActive=false; if(bgmMode!=="local")bgmMode="fallback"; applySharedMix();
}
function playBgmTrack(id){
if(!bgm)return;
try{ bgm.play(id,bgmTransition(bgmTrack,id)); }catch(e){ bgmFallback(); return; }
bgmTrack=id;
}
function initSharedBgm(){ // unlock（開始手勢）時動態載入，僅一次
if(bgmTried)return; bgmTried=true;
try{ if(typeof location!=="undefined"&&/[?&]bgm=local\b/.test(location.search))return; }catch(e){}
bgmMode="loading";
const timeout=new Promise((_,rej)=>setTimeout(()=>rej(new Error("shared bgm timeout")),6000));
Promise.race([import(SHARED_BGM_PATH),timeout]).then(mod=>{
if(bgmMode!=="loading")return;
const BgmCrossfader=mod&&(mod.BgmCrossfader||mod.default);
if(!BgmCrossfader)throw new Error("BgmCrossfader export missing");
bgm=new BgmCrossfader({tracks:BGM_TRACKS,defaultVolume:volume,
onFallback:()=>{ console.info("[bgm] shared fallback to procedural"); bgmFallback(); }});
bgm.unlock();
const m=bgmVolumeMap(volume); bgm.setMasterVolume(m.master); bgm.setMuted(m.muted);
sharedActive=true; bgmMode="shared"; applySharedMix();
bgmSwitcher.reset("town"); playBgmTrack("town"); // fadeIn 2200（BGM_FADES.town.in）
console.info("[bgm] shared BGM active (floor-001 tracks)");
}).catch(e=>{ console.info("[bgm] shared BGM unavailable, procedural fallback:",e&&e.message); bgmFallback(); });
}
function pollBgm(nowMs){ // 場景判定（pollState 擴充）：boss>combat>城鎮範圍>野外，防抖後切軌
if(!sharedActive||!bgm)return;
const now=typeof nowMs==="number"?nowMs:performance.now();
if(now-lastBgmPoll<200)return; lastBgmPoll=now;
let desired;
try{
const ms=CFG.monsters(kernel)||[];
desired=bgmSceneFor({
boss:!!(CFG.extraCombat&&CFG.extraCombat(kernel)),
combat:ms.some(m=>m&&(m.state==="chase"||m.state==="attack"||(m.alert>0&&m.dead===0))),
pos:CFG.playerPos(kernel),prev:bgmTrack});
}catch(e){ return; }
const next=bgmSwitcher.update(desired,now);
if(next)playBgmTrack(next);
}
/* ── BGM 排程：lookahead，每小節 8 步（八分音符）── */
function pollState(){
try{
nightF = CFG.night(kernel);
const ms = CFG.monsters(kernel)||[];
targetI = ms.some(m=>m&&(m.state==="chase"||m.state==="attack"||(m.alert>0&&m.dead===0)))? 1: 0;
if(CFG.extraCombat && CFG.extraCombat(kernel)) targetI=1;
}catch(e){}
intensity += (targetI-intensity)*.25;
pollBgm();
}
function scheduleStep(s,t){
const bar=(s/8|0)%CFG.chords.length, beat=s%8;
const chord=CFG.chords[bar], root=chord[0];
const night=nightF>.5, combat=intensity>.45;
if(beat===0){ // pad 和弦（夜間更弱更長）
chord.forEach(m=>note(m+12,t,CFG.stepDur*8*(night?1.4:1),night?.028:.04,CFG.padType,"music",.5));
note(root,t,CFG.stepDur*8,.07,"triangle","music",.2); // bass
}
// 旋律：原創動機，夜間隔步（共用 BGM 播放中停，只留上方 pad 氛圍層）
const mel=CFG.melody[s%CFG.melody.length];
if(!sharedActive && mel &&!(night && beat%2===1))
note(mel+12,t,CFG.stepDur*1.8,night?.05:.075,CFG.leadType,"music",.6);
// 琶音層（探索）
if(!sharedActive && !combat && beat%2===0)
note(chord[(s>>1)%chord.length]+24,t,CFG.stepDur,.028,"sine","music",.7);
// 戰鬥層：鼓 + 緊張低音
if(!sharedActive && combat){
if(beat%2===0)noise(t,.09,.16,"lowpass",220,60,"music",.7); // kick
if(beat===2||beat===6)noise(t,.07,.07,"bandpass",1800,900,"music",1); // snare
if(beat%2===1)noise(t,.03,.03,"highpass",6000,null,"music",1); // hat
if(beat===0||beat===4)note(root-12,t,CFG.stepDur*2,.09,"sawtooth","music",.1);
if(beat===7)note(root+6,t,CFG.stepDur,.05,"sawtooth","music",.3); // 增四度緊張
}
}
function startMusic(){
if(!ctx||started)return; started=true;
nextT=ctx.currentTime+.1; step=0;
timer=setInterval(()=>{ if(!ctx)return;
pollBgm(); // 內部節流 200ms，場景切換比小節輪詢（2.72s）即時
if(step%8===0)pollState();
while(nextT<ctx.currentTime+.18){ scheduleStep(step,nextT); nextT+=CFG.stepDur; step++;}
},40);
}
/* ── 環境音源：依距離衰減＋聲像 ── */
const emitters=[];
function startAmbient(){
CFG.emitters.forEach(e=>{
const s=ctx.createBufferSource(); s.buffer=noiseBuf; s.loop=true; s.playbackRate.value=e.rate||1;
const f=ctx.createBiquadFilter(); f.type=e.type; f.frequency.value=e.freq; f.Q.value=e.q||.8;
const g=ctx.createGain(); g.gain.value=0;
let out=g;
if(ctx.createStereoPanner){ const p=ctx.createStereoPanner(); g.connect(p); p.connect(bus.ambient); out=p; emitters.push({...e,gain:g,pan:p});}
else { g.connect(bus.ambient); emitters.push({...e,gain:g,pan:null});}
s.connect(f); f.connect(g); s.start(Math.random());
});
setInterval(()=>{ if(!ctx)return; const p=CFG.playerPos(kernel); if(!p)return;
emitters.forEach(e=>{ const dx=e.x-p.x,dz=e.z-p.z,dist=Math.hypot(dx,dz);
const v=e.vol*Math.max(0,1-dist/(e.range||45));
e.gain.gain.setTargetAtTime(v,ctx.currentTime,.4);
if(e.pan)e.pan.pan.setTargetAtTime(Math.max(-.8,Math.min(.8,dx/30)),ctx.currentTime,.4);
});
// 偶發環境事件：鍛造敲擊／市集鈴／水滴（依層）
if(CFG.ambientEvent && Math.random()<.3)CFG.ambientEvent(api,kernel);
},700);
}
/* ── NPC 語音 ── */
function voiceParams(name,title){
const s=(name||"")+(title||"");
if(/露露|少女|女孩|玲音|琉璃|小/.test(s))return{pitch:1.5,rate:1.05};
if(/婆|奶奶|老婦/.test(s))return{pitch:.9,rate:.88};
if(/爺|長老|老|石匠|鐵匠|布洛克/.test(s))return{pitch:.65,rate:.9};
if(/守衛|騎士|隊長|門衛|士兵/.test(s))return{pitch:.8,rate:.95};
if(/商|販|奧黛特|嘉蓮/.test(s))return{pitch:1.15,rate:1.02};
return{pitch:1.0,rate:1.0};
}
function pickVoice(){
try{ const vs=speechSynthesis.getVoices()||[];
return vs.find(v=>/zh[-_]TW/i.test(v.lang))||vs.find(v=>/^zh/i.test(v.lang))||null;
}catch(e){ return null;}
}
function mumble(text,params){ // 無 TTS 語音降級：formant 咕噥
if(!ctx)return; const n=Math.min(14,Math.max(3,Math.ceil(text.length/3)));
const base=140*params.pitch;
for(let i=0;i<n;i++){ const t=ctx.currentTime+i*.13;
const o=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();
o.type="sawtooth"; o.frequency.setValueAtTime(base*(0.92+Math.random()*.16),t);
f.type="bandpass"; f.frequency.value=500+Math.random()*700; f.Q.value=6;
env(g,t,.02,.05,.11); o.connect(f); f.connect(g); g.connect(bus.voice);
o.start(t); o.stop(t+.14);}
}
function speak(text,name,title){
if(!voiceOn||!text)return;
const clean=String(text).replace(/[「」『』（）()]/g,"").trim();
if(!clean)return;
const params=voiceParams(name,title);
stopVoice();
const v=pickVoice();
if(v && window.speechSynthesis){
try{ const u=new SpeechSynthesisUtterance(clean);
u.voice=v; u.lang=v.lang; u.pitch=params.pitch; u.rate=params.rate; u.volume=Math.min(1,volume+.1);
speaking=true; u.onend=u.onerror=()=>{speaking=false};
speechSynthesis.speak(u); return;
}catch(e){}
}
speaking=true; mumble(clean,params);
setTimeout(()=>{speaking=false},Math.min(4000,clean.length*160));
}
function stopVoice(){ try{ if(window.speechSynthesis)speechSynthesis.cancel();}catch(e){} speaking=false;}
/* ── 主角短喝聲（克制、節流）── */
function grunt(kind){
if(!ctx)return; const now=performance.now();
if(now-lastGrunt<700)return; lastGrunt=now;
const t=ctx.currentTime;
const base=kind==="hurt"?150:kind==="jump"?210:185;
const o=ctx.createOscillator(),f=ctx.createBiquadFilter(),g=ctx.createGain();
o.type="sawtooth";
o.frequency.setValueAtTime(base,t);
o.frequency.exponentialRampToValueAtTime(base*(kind==="hurt"?.7:1.25),t+.14);
f.type="bandpass"; f.frequency.value=700; f.Q.value=4;
env(g,t,.015,.045,.15); o.connect(f); f.connect(g); g.connect(bus.voice);
o.start(t); o.stop(t+.18);
}
function jingle(){ if(!ctx)return; const t=ctx.currentTime;
[72,76,79,84].forEach((m,i)=>note(m,t+i*.11,.5,.07,"triangle","sfx",.6));}
function setVolume(v){ volume=Math.min(1,Math.max(0,v)); save();
if(master)master.gain.setTargetAtTime(volume,ctx.currentTime,.05);
if(bgm&&bgmMode==="shared"){ try{const m=bgmVolumeMap(volume);
bgm.setMasterVolume(m.master); bgm.setMuted(m.muted);}catch(e){} }
updateStatus();}
function setVoiceOn(on){ voiceOn=!!on; if(!voiceOn)stopVoice(); save(); updateStatus();}
/* ── HUD 音訊面板：音量＋語音開關＋狀態 ── */
let panel=null,statusEl=null;
function buildPanel(){
if(panel||typeof document==="undefined")return;
panel=document.createElement("div");panel.id="saoAudioPanel";
panel.style.cssText="position:fixed;right:10px;bottom:10px;z-index:60;display:flex;gap:8px;align-items:center;background:var(--us-sheet,rgba(10,16,28,.72));color:var(--us-ink,#e8f2ff);border:1px solid var(--us-rule,transparent);padding:6px 10px;border-radius:10px;font:12px system-ui;backdrop-filter:blur(4px)";
panel.innerHTML='<span id="saoAudStatus">🔊</span>'+
'<label>音量 <input id="saoAudVol" type="range" min="0" max="100" value="'+Math.round(volume*100)+'" style="width:70px;vertical-align:middle"></label>'+
'<button id="saoAudVoice" style="background:var(--us-inset,none);border:1px solid var(--us-rule,#5b7aa6);color:var(--us-ink,#e8f2ff);border-radius:6px;padding:2px 8px;cursor:pointer"></button>';
document.body.appendChild(panel);
statusEl=panel.querySelector("#saoAudStatus");
panel.querySelector("#saoAudVol").addEventListener("input",e=>setVolume(e.target.value/100));
panel.querySelector("#saoAudVoice").addEventListener("click",e=>{setVoiceOn(!voiceOn);e.currentTarget.blur();});
updateStatus();
}
function setPanelHidden(h){ if(panel)panel.style.display=h?"none":"flex"; }
function updateStatus(){
if(!panel)return;
if(statusEl)statusEl.textContent=volume===0?"🔇":"🔊 BGM";
const b=panel.querySelector("#saoAudVoice");
if(b)b.textContent="語音："+(voiceOn?"開":"關");
}
const api={unlock,speak,stopVoice,grunt,jingle,setVolume,setVoiceOn,setPanelHidden,
get ctx(){return ctx},get started(){return started},get voiceOn(){return voiceOn},
get volume(){return volume},get intensity(){return intensity},note,noise,
get bgmState(){return{mode:bgmMode,track:bgmTrack,sharedActive}},
_test:{scheduleStep,pollState,pollBgm,bgmFallback,voiceParams,pickVoice,
setSharedBgmForTest(mock,track){ bgm=mock; bgmMode=mock?"shared":"local";
sharedActive=!!mock; bgmTrack=track||null; bgmSwitcher.reset(bgmTrack);
lastBgmPoll=0; applySharedMix(); }}};
return api;
})();
if(kernel)kernel.AudioSys=AudioSys;

