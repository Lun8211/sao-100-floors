// 四首錄音：懸穀城、黑麥高原、歇秤、司秤塔。走到哪裡才載入哪一首，還沒載好或載不到就由 audio.js 即時合成頂著。
// 一首放完停幾秒，聽得到風聲，再從頭放；換地方時舊的慢慢收掉，回來接著放。
const file={town:'town',wild:'wild',warm:'night',tower:'tower'},next={title:['town'],town:['wild'],wild:['town'],warm:['wild'],tower:[]},REST=5;
export class Band{
 constructor(ac,music,lite=()=>false){this.ac=ac;this.lite=lite;this.bus=ac.createGain();this.bus.gain.value=.95;this.bus.connect(music);this.B=new Map();this.at={};this.now=null}
 want(m){
  const k=file[m];if(!k||this.B.has(k))return;const q={k,buf:null,dead:false,used:0};this.B.set(k,q);
  (async()=>{const r=await fetch(new URL('../assets/music/'+k+'.mp3',import.meta.url).href);if(!r.ok)throw 0;const raw=await r.arrayBuffer(),rate=this.lite()?22050:32000,ctx=globalThis.OfflineAudioContext?new OfflineAudioContext(2,1,rate):this.ac;q.buf=await ctx.decodeAudioData(raw);this.trim()})().catch(()=>{q.dead=true});
 }
 // 手機記憶體有限，最多留兩首
 trim(){const L=[...this.B.values()].filter(q=>q.buf&&q!==this.now?.q).sort((a,b)=>a.used-b.used);while(L.length>(this.now?1:2)){const q=L.shift();this.B.delete(q.k)}}
 stop(fade=2.4){const n=this.now;if(!n)return;const t=this.ac.currentTime;this.at[n.q.k]=Math.max(0,t-n.t0);n.g.gain.cancelScheduledValues(t);n.g.gain.setTargetAtTime(0,t,fade/4);try{n.s.stop(Math.max(t,n.t0)+fade)}catch{}this.now=null}
 play(mode){
  const k=file[mode];if(!k){for(const m of next[mode]||[])this.want(m);this.stop(/boss|fight/.test(mode)?1.1:2.4);return false}
  this.want(mode);const q=this.B.get(k),t=this.ac.currentTime;if(this.now&&this.now.q!==q)this.stop();if(!q?.buf)return false;q.used=t;
  if(!this.now||t>this.now.t0+q.buf.duration+REST){
   const s=this.ac.createBufferSource(),g=this.ac.createGain(),again=!!this.now;let from=again?0:this.at[k]||0;if(from>q.buf.duration-8)from=0;s.buffer=q.buf;s.connect(g).connect(this.bus);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+(from?1.8:.05));s.onended=()=>{s.disconnect();g.disconnect()};s.start(t,from);this.now={q,s,g,t0:t-from};
   for(const m of next[mode]||[])this.want(m)}
  return true
 }
}
