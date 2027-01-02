// ai_assisted: true · human_reviewed: true · MIT
// L4　旅店、花徑與舞廳的提示聲。只驗觸發、優先序、清理與按鈕狀態，沒有人耳。
// F054_DOCS 可指向另一份 docs（例如動工前的基準），用同一組斷言重現原版行為。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const docs=process.env.F054_DOCS?pathToFileURL(process.env.F054_DOCS+'/'):new URL('../../../docs/',import.meta.url);
const demo=new URL('demos/floor-054/',docs);
const {soundtrack}=await import(new URL('sound.js',demo));
const {waltz}=await import(new URL('ball-music.js',demo));
const {bowlResponse}=await import(new URL('south-window.js',demo));

// ---------------------------------------------------------------- sound.js
// A recording AudioContext. The shared score and effect players run on it unchanged.
class Param {
  constructor(value=1){this.value=value;this.events=[]}
  setValueAtTime(v,t){this.events.push(['set',v,t]);this.value=v}
  linearRampToValueAtTime(v,t){this.events.push(['line',v,t])}
  exponentialRampToValueAtTime(v,t){this.events.push(['exp',v,t])}
  setTargetAtTime(v,t,k){this.events.push(['target',v,t,k]);this.value=v}
  cancelScheduledValues(t){this.events.push(['cancel',t])}
}
class Node {
  constructor(ctx,kind){this.ctx=ctx;this.kind=kind;this.to=null}
  connect(to){this.to=to;return to}
  disconnect(){this.to=null}
}
class Source extends Node {
  constructor(ctx,kind){super(ctx,kind);this.frequency=new Param(440);this.playbackRate=new Param(1);this.stops=[]}
  start(t=this.ctx.currentTime){this.at=t;this.ctx.started.push(this)}
  stop(t){this.stops.push(t)}
}
function studio(){
  const files=new WeakMap();
  class Context {
    constructor(){studio.last=this;this.currentTime=10;this.state='running';this.resumes=0;this.suspends=0;this.sampleRate=8;
      this.started=[];this.gains=[];this.destination=new Node(this,'destination')}
    createGain(){const n=new Node(this,'gain');n.gain=new Param(1);this.gains.push(n);return n}
    createOscillator(){return new Source(this,'osc')}
    createBufferSource(){return new Source(this,'buffer')}
    createBiquadFilter(){const n=new Node(this,'filter');n.frequency=new Param();return n}
    createStereoPanner(){const n=new Node(this,'pan');n.pan=new Param(0);return n}
    createBuffer(c,n){return {noise:true,getChannelData:()=>new Float32Array(n)}}
    decodeAudioData(data){return Promise.resolve({file:files.get(data)})}
    suspend(){this.suspends++;this.state='suspended';return Promise.resolve()}
    resume(){this.resumes++;this.state='running';return Promise.resolve()}
    close(){this.state='closed'}
  }
  Object.assign(globalThis,{window:{AudioContext:Context},AudioContext:Context,location:new URL('http://localhost/'),
    fetch:async url=>({ok:true,arrayBuffer:async()=>{const b=new ArrayBuffer(8);files.set(b,String(url).split('/').pop());return b}})});
  globalThis.document={hidden:false,hasFocus:()=>true};
}
async function stage(){
  studio();
  const audio=await soundtrack();
  audio.unlock();
  const ctx=studio.last;
  for(let i=0;i<4;i++)await new Promise(r=>setImmediate(r));   // the shared player fetches and decodes on unlock
  const bus=ctx.gains[0];
  const lanes=()=>ctx.gains.filter(g=>g.to===bus&&g.gain.events.every(e=>e[0]!=='line')).slice(-2);   // [effects, footsteps]
  // Shared effect files that started, by cue name. Music notes are oscillators or looping noise.
  const cues=()=>ctx.started.filter(s=>s.kind==='buffer'&&s.buffer?.file).map(s=>s.buffer.file.replace(/^(combat|footstep|sys|ui|quest|item|craft)-|(-0\d)?\.ogg$/g,''));
  // Impacts are told from music notes by their fixed, inharmonic partials.
  const impacts=()=>ctx.started.filter(s=>s.kind==='osc'&&[883,2237,3932,6271,1531,1534,2701,4123,2970,4810,6740,8294].includes(s.frequency.value));
  const tracks=()=>ctx.gains.filter(g=>g.to===bus&&g.gain.events[0]?.[0]==='set'&&g.gain.events[0][1]===0&&g.gain.events[1]?.[0]==='line');
  return {audio,ctx,bus,cues,impacts,tracks,lanes};
}
const hz=(list,f)=>list.filter(s=>s.frequency.value===f);

test('L4.1　入店不換曲、上戰場每次只起一條主音軌，舞廳期間城鎮曲不被叫醒',async()=>{
  const {audio,ctx,bus,cues,tracks}=await stage();
  const log=[];
  const run=(zone,seconds,what)=>{
    for(let t=0;t<seconds;t+=1/20){ctx.currentTime+=1/20;audio.update(zone,1/20)}
    log.push([what,audio.playing,tracks().length]);
  };
  run('town',3,'街上');run('town',3,'進旅店');run('town',2,'回街上');
  assert.equal(tracks().length,1,'旅店與街上是同一條城鎮曲，不重起');
  // 進舞廳：game.js 的 attend() 先 pause(true)，離席後 pause(false)。
  audio.play('ui');audio.play('quest');                           // 邀請函的按鈕聲與任務聲，和入場同一刻
  const entering=ctx.started.slice(-2);
  assert.deepEqual(entering.map(s=>s.to.to.to),[bus,bus]);
  audio.pause(true);
  assert.deepEqual(entering.map(s=>s.to.to.to),[null,null],'入場那一刻還在響的提示隨舊節點切斷，不留到回城才補完');
  const before=ctx.started.length,resumes=ctx.resumes;
  audio.play('quest');audio.play('gain');audio.unlock();          // 存檔回呼或按鍵在舞會期間抵達
  assert.equal(ctx.state,'suspended','舞會期間城鎮音訊維持暫停');
  assert.equal(ctx.resumes,resumes,'舞會期間沒有任何呼叫喚醒城鎮音訊');
  assert.equal(ctx.started.length,before,'舞會期間不排入新的聲音');
  audio.pause(false);
  assert.equal(ctx.resumes,resumes+1);assert.equal(ctx.state,'running');
  run('town',2,'離席回城');
  assert.equal(audio.playing,'town');assert.equal(tracks().length,1,'回城沿用原本那條城鎮曲');
  run('field',2,'出北門');run('tower',2,'磨坊');run('boss',2,'王房');
  assert.deepEqual(log.map(r=>r[1]),['town','town','town','town','field','tower','boss']);
  assert.deepEqual(log.map(r=>r[2]),[1,1,1,1,2,3,4],'每次換區只新增一條音軌');
  // 舊曲在新曲起音的同一刻開始淡出到 0。
  const [town,field]=tracks();
  const out=town.gain.events.at(-1),inn=field.gain.events[0];
  assert.deepEqual([out[0],out[1]],['line',0]);assert.ok(Math.abs(out[2]-inn[2]-1.25)<1e-9,'淡出 1.25 秒');
  assert.deepEqual(cues(),['button-click','update'],'整段只有入場那兩聲，換曲本身不發提示聲');
});

test('L4.2　同幀重疊只留一聲，預警不被截斷，腳步在預警期間退讓後復原',async()=>{
  const {audio,ctx,bus,cues,lanes}=await stage();
  const [effects,walk]=lanes();
  assert.equal(walk.to,bus,'腳步有自己的音量節點，仍接在原本的總音量上');assert.equal(effects.to,bus);
  for(let i=0;i<4;i++)audio.play('stone');
  for(let i=0;i<3;i++)audio.play('tell');
  audio.play('hit');audio.play('hit');audio.play('parry');
  assert.deepEqual(cues(),['stone','attack-tell','hit','parry-clang'],'同一刻的相同提示合併成一聲');
  audio.play('ui');
  assert.equal(ctx.started.at(-1).to.gain.value,.6,'按鈕聲（854 Hz）壓在碗聲（883 Hz）之下');
  // 密集移動：每 0.18 秒一步，中途來一次預警。
  const at=ctx.currentTime+=.5;
  for(let i=0;i<12;i++){
    ctx.currentTime=at+i*.18;audio.play('wood');
    if(i===5)audio.play('tell');
  }
  const sounded=ctx.started.filter(s=>s.buffer?.file);
  const tells=sounded.filter(s=>s.buffer.file.includes('tell')),woods=sounded.filter(s=>s.buffer.file.includes('wood'));
  assert.equal(tells.length,2);assert.equal(woods.length,12,'腳步一步不少');
  for(const s of tells){
    assert.equal(s.to.to,effects,'預警不經腳步節點');
    assert.equal(s.to.gain.value,1,'預警音量不變');
    assert.deepEqual(s.stops,[],'預警從不被停止');
  }
  for(const s of woods)assert.equal(s.to.to,walk,'腳步走腳步節點');
  const duck=walk.gain.events.filter(e=>e[0]==='target');
  const mine=duck.slice(-2),t=at+5*.18;
  assert.deepEqual(mine.map(e=>e[1]),[.4,1],'預警時腳步降到 0.4，之後回到 1');
  assert.ok(Math.abs(mine[0][2]-t)<1e-9&&Math.abs(mine[1][2]-t-.55)<1e-9,'退讓 0.55 秒，涵蓋預警本身');
  // 相隔 0.06 秒的第二次預警是新的事件，照常響。
  assert.deepEqual(effects.gain.events,[],'效果節點從不調低');
  ctx.currentTime+=.06;audio.play('tell');
  assert.equal(ctx.started.filter(s=>s.buffer?.file?.includes('tell')).length,3);
  assert.deepEqual(walk.gain.events.at(-3),['cancel',ctx.currentTime],'重疊的預警先取消上一次的復原，腳步不會提早回來');
});

test('L4.3　玻璃與瓷碗的聲尾在離開與重入時清掉，重聽仍是完整兩響，靜音只看字幕',async()=>{
  const {audio,ctx,impacts}=await stage();
  audio.chimePane();
  const first=hz(impacts(),1531);
  assert.equal(first.length,1);
  ctx.currentTime+=.3;audio.chimePane();
  assert.deepEqual(first[0].stops,[10+1.65+.01,undefined],'再響一次前先停掉上一聲，不疊加');
  assert.equal(hz(impacts(),1531)[1].stops.length,1);
  audio.pause(true);
  assert.equal(hz(impacts(),1531).every(v=>v.stops.includes(undefined)),true,'離開時玻璃聲尾全部停止');
  audio.pause(false);

  // 南窗：真實的 bowlResponse 接上真實的 sound.js。
  const captions=[];
  const cue=bowlResponse({play:()=>audio.play('porcelain'),stop:audio.stopPorcelain,caption:(where,n)=>captions.push(where&&n),motion(){}});
  const step=seconds=>{for(let t=0;t<seconds-1e-9;t+=.05){ctx.currentTime+=.05;cue.advance(.05)}};
  const taps=()=>hz(impacts(),883);
  cue.start('inn');step(1.4);
  assert.equal(taps().length,1);
  cue.cancel();                                                   // 第一響後離開
  assert.equal(taps()[0].stops.length,2);assert.equal(taps()[0].stops[1],undefined,'第一響的聲尾立即停止');
  step(2);assert.equal(taps().length,1,'離開後沒有第二響');
  cue.start('inn');step(2.4);
  const again=taps().slice(1);
  assert.equal(again.length,2,'重聽是完整的兩響');
  assert.ok(Math.abs(again[1].at-again[0].at-.73)<.051,'兩響仍相隔 0.73 秒');
  for(const v of again)assert.equal(v.stops.length,1,'重聽的兩響自然收尾，不被上一輪的清理波及');
  assert.deepEqual(captions,[0,1,null,0,1,2]);
  // 碗聲還在響時切頁或進舞廳：聲尾不留到回來。
  cue.cancel();cue.start('inn');step(1.3);
  const ringing=taps().at(-1);
  audio.pause(true);
  assert.equal(ringing.stops.at(-1),undefined,'暫停時碗聲聲尾停止');assert.equal(ringing.stops.length,2);
  audio.pause(false);captions.length=0;
  // 靜音：字幕照走，一個聲音都不排。
  cue.cancel();audio.toggle();captions.length=0;                  // 靜音
  const count=ctx.started.length;
  cue.start('inn');step(2.4);
  assert.deepEqual(captions,[0,1,2]);assert.equal(ctx.started.length,count);assert.equal(audio.muted,true);
});

test('L4.4　離開分頁期間要求的提示不補播，回來不喚醒靜音',async()=>{
  const {audio,ctx,bus,lanes}=await stage();
  audio.play('stone');
  const old=lanes();
  audio.pause(true);                                              // 切到別的分頁
  assert.deepEqual(old.map(n=>n.to),[null,null],'離開那一刻還在響的腳步與提示一起切斷');
  assert.deepEqual(lanes().map(n=>n.to),[bus,bus],'回來用的是新的一對節點');assert.notEqual(lanes()[0],old[0]);
  const count=ctx.started.length,resumes=ctx.resumes;
  for(let i=0;i<6;i++)audio.play('stone');
  audio.play('porcelain');audio.play('change');audio.play('tell');audio.chimePane();
  assert.equal(ctx.started.length,count,'暫停期間不排入任何提示，回來就沒有東西可以連發');
  assert.equal(ctx.resumes,resumes,'播放要求不會把背景分頁的音訊叫醒');
  audio.pause(false);
  assert.equal(ctx.started.length,count);assert.equal(ctx.resumes,resumes+1);
  audio.play('stone');
  assert.equal(ctx.started.length,count+1,'回來後的第一步照常響（暫停時時鐘不走，不能被當成同一刻的重複）');
  // 靜音後切頁再回來。
  assert.equal(audio.toggle(),false);
  audio.pause(true);audio.pause(false);audio.unlock();audio.play('stone');audio.play('porcelain');
  assert.equal(audio.muted,true,'靜音不自行解除');
  assert.equal(bus.gain.value,0);assert.equal(ctx.started.length,count+1);
  assert.equal(audio.toggle(),true);assert.equal(bus.gain.value,.46);
});

// ------------------------------------------------------------ ball-music.js
// The shared BgmCrossfader runs unchanged on a recording <audio>.
function ballroom(t){
  t.mock.timers.enable({apis:['setTimeout']});
  const made=[],frames=[],gestures=new Map();
  let clock=0;
  const hall={mode:'ok',made,focused:true,pending:[],world:0};
  class Audio {
    constructor(src){this.src=src;this.paused=true;this.volume=1;this.muted=false;this.currentTime=0;this.readyState=4;this.on={};made.push(this)}
    addEventListener(type,fn){this.on[type]=fn}
    play(){
      if(hall.mode==='deny')return Promise.reject(Object.assign(new Error('refused'),{name:'NotAllowedError'}));
      if(hall.mode==='broken'){queueMicrotask(()=>this.on.error?.({type:'error'}));return Promise.reject(Object.assign(new Error('no source'),{name:'NotSupportedError'}))}
      this.paused=false;
      if(hall.mode==='late')return new Promise((_,reject)=>hall.pending.push(reject));
      return Promise.resolve();
    }
    pause(){this.paused=true}
  }
  Object.defineProperty(globalThis,'performance',{value:{now:()=>clock},configurable:true});
  Object.assign(globalThis,{Audio,
    requestAnimationFrame:fn=>frames.push(fn),cancelAnimationFrame(){},
    window:{addEventListener:(type,fn)=>gestures.set(type,fn),removeEventListener:type=>gestures.delete(type)},
    document:{hidden:false,hasFocus:()=>hall.focused,createElement:()=>({canPlayType:type=>type.includes('ogg')?'probably':''}),
      getElementById:()=>({focus(){hall.world++}})}});
  // Finish every fade in progress.
  hall.settle=async()=>{
    for(let i=0;i<4;i++){await Promise.resolve();clock+=2000;for(const fn of frames.splice(0))fn()}
  };
  hall.gestures=gestures;
  hall.button=()=>{
    const on={},attrs={},classes=new Set();
    return {on,attrs,classes,textContent:'',disabled:false,title:'',
      addEventListener(type,fn,options){assert.ok(options?.signal,'每個按鈕監聽都跟著舞廳的 AbortSignal 一起移除');(on[type]??=[]).push(fn)},
      setAttribute(k,v){attrs[k]=v},classList:{toggle:(k,flag)=>flag?classes.add(k):classes.delete(k)},
      // A real press: the window hears it first (capture), then the button, then the click.
      press(){hall.gestures.get('pointerdown')?.();for(const fn of on.pointerdown??[])fn();hall.gestures.get('click')?.();for(const fn of on.click)fn()}};
  };
  hall.open=(quiet=false)=>{
    const button=hall.button();
    return {button,music:waltz(button,(zh)=>zh,new AbortController().signal,quiet)};
  };
  hall.key={target:{},key:'w'};
  return hall;
}
const sounding=hall=>hall.made.filter(a=>!a.paused);

test('L4.5　播放被拒：按鈕不謊稱在播，舞步照走，再按一次是奏樂而不是靜音',async t=>{
  const hall=ballroom(t);hall.mode='deny';
  const {button,music}=hall.open();
  assert.match(button.textContent,/奏樂/);assert.equal(button.attrs['aria-pressed'],'false');
  music.unlock(hall.key);await hall.settle();
  const s=music.inspect();
  assert.deepEqual([s.started,s.playing,s.failed,s.muted],[true,false,false,false]);
  assert.equal(button.attrs['aria-pressed'],'false','被拒時按鈕不顯示播放中');
  assert.match(button.textContent,/奏樂/);assert.equal(button.classes.has('playing'),false);assert.equal(button.disabled,false);
  const beats=music.update(1);
  assert.ok(Math.abs(beats-130/60)<1e-9,'沒有聲音時拍子照 130 BPM 前進，舞步與離席不受影響');
  // 裝置放行後，玩家按「奏樂」。
  hall.mode='ok';button.press();await hall.settle();music.update(.016);
  assert.deepEqual([music.inspect().playing,music.inspect().muted],[true,false],'按奏樂得到音樂，不是靜音');
  assert.equal(button.attrs['aria-pressed'],'true');assert.match(button.textContent,/靜音/);
  assert.equal(hall.world,1,'按完焦點回到場景');
  assert.equal(sounding(hall).length,1);
  music.destroy();
  assert.equal(sounding(hall).length,0,'離席後停止');
});

test('L4.5　來源失敗：按鈕停用並說明，拍子照走，不換別的音檔',async t=>{
  const hall=ballroom(t);hall.mode='broken';
  const warn=t.mock.method(console,'warn',()=>{});
  const {button,music}=hall.open();
  music.unlock(hall.key);await hall.settle();
  assert.equal(music.inspect().failed,true);assert.equal(music.inspect().playing,false);
  assert.equal(button.disabled,true);assert.match(button.textContent,/音樂無法播放/);
  assert.equal(button.attrs['aria-pressed'],'false');assert.equal(button.classes.has('playing'),false);
  assert.ok(warn.mock.callCount()>=1);
  assert.ok(hall.made.length>=1&&hall.made.every(a=>/\/ball-waltz\.ogg$/.test(a.src)),'只嘗試原本的錄音檔');
  assert.ok(Math.abs(music.update(2)-2*130/60)<1e-9);
  music.destroy();
  // 錄音檔本身沒有被換掉。
  const sha=name=>createHash('sha256').update(readFileSync(new URL(name,demo))).digest('hex');
  assert.equal(sha('ball-waltz.ogg'),'274f700301bdc43c7ee73f70182c1f6186b2acbd115e9f8a1ff92da067a0bd14');
  assert.equal(sha('ball-waltz.mp3'),'5ddc5aa76848fe650b5399a23a78919490712664148d244fea754f41b885493e');
  assert.match(readFileSync(new URL('ball-music.js',demo),'utf8'),/const rate=130\/60;/);
});

test('L4.5　觀鯨、靜音、失焦之間切換，按鈕與音量跟著實際狀態',async t=>{
  const hall=ballroom(t);
  const {button,music}=hall.open();
  music.unlock(hall.key);await hall.settle();music.update(.016);
  const el=hall.made[0],base=.79*.78;
  const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' ≠ '+b);
  near(el.volume,base);assert.equal(button.attrs['aria-pressed'],'true');
  music.zone('sky');await hall.settle();near(el.volume,base*.69);
  assert.equal(button.attrs['aria-pressed'],'true','觀鯨只降音量，仍在播放');
  button.press();await hall.settle();music.update(.016);          // 觀鯨時靜音
  assert.equal(el.paused,true);assert.equal(button.attrs['aria-pressed'],'false');assert.match(button.textContent,/開啟音樂/);
  music.zone('idle');await hall.settle();
  assert.equal(el.paused,true,'靜音時換景不會自己出聲');
  hall.focused=false;music.pause(true);await hall.settle();
  hall.focused=true;music.pause(false);await hall.settle();music.update(.016);
  assert.equal(el.paused,true,'失焦再回來，靜音不自行解除');assert.equal(music.inspect().muted,true);
  button.press();await hall.settle();music.update(.016);
  assert.equal(el.paused,false);near(el.volume,base*.95);assert.equal(button.attrs['aria-pressed'],'true');
  hall.focused=false;music.pause(true);await hall.settle();music.update(.016);
  assert.equal(el.paused,true);assert.equal(button.attrs['aria-pressed'],'false','失焦暫停時按鈕不顯示播放中');
  hall.focused=true;music.pause(false);await hall.settle();music.update(.016);
  assert.equal(el.paused,false);assert.equal(button.attrs['aria-pressed'],'true');
  assert.equal(hall.made.length,1,'整段只用一個播放器');
  music.destroy();
});

test('L4.6　兩輪往返後沒有殘留的播放器與監聽，離席後遲到的事件不會讓舞曲復活',async t=>{
  const hall=ballroom(t);
  const rounds=[];
  for(let round=0;round<2;round++){
    hall.mode='ok';
    const {button,music}=hall.open();
    music.unlock(hall.key);await hall.settle();music.zone('sky');await hall.settle();
    assert.equal(sounding(hall).length,1,'同時只有一個播放器在響');
    music.destroy();
    rounds.push({players:hall.made.length,sounding:sounding(hall).length,gestures:hall.gestures.size});
    assert.equal(hall.made.every(a=>a.paused&&a.src===''),true,'離席時每個播放器都停下並放掉來源');
    // 離席後才抵達的按鈕、按鍵、焦點與換景。
    button.press();music.unlock(hall.key);music.onEntry();music.pause(true);music.pause(false);music.zone('idle');
    await hall.settle();
    assert.equal(hall.made.length,round+1,'離席後不再建立播放器');assert.equal(sounding(hall).length,0);
  }
  assert.deepEqual(rounds,[{players:1,sounding:0,gestures:0},{players:2,sounding:0,gestures:0}]);
  // 第三次：起音還沒有結果就離席，之後才被瀏覽器拒絕，再來一次按鍵。
  hall.mode='late';
  const {music}=hall.open();
  music.unlock(hall.key);
  const before=hall.made.length;
  music.destroy();
  for(const reject of hall.pending)reject(Object.assign(new Error('refused'),{name:'NotAllowedError'}));
  await hall.settle();
  assert.equal(hall.gestures.size,0,'回城後第一次操作前，逾時的拒播不可再掛上手勢監聽');
  assert.equal(sounding(hall).length,0,'回城尚未操作時已釋放播放器');
  hall.mode='ok';
  for(const fn of [...hall.gestures.values()])fn();                // 回城後的第一次按鍵
  await hall.settle();
  assert.equal(hall.made.length,before,'遲到的拒播不會在回城後重新建立播放器');
  assert.equal(sounding(hall).length,0,'舞曲不復活');
  assert.equal(hall.gestures.size,0,'視窗上沒有留下等待手勢的監聽');
});
