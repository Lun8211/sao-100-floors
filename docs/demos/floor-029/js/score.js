// 《最後一渡》每小節兩秒。保留開頭的鐘，第一章循環不重複序奏。
// 觀賞模式跟分鏡走，實戰只在轉階時換樂段。使用音訊時鐘，不用動畫格數作節拍。
const cue={boss1:[0,8,32],boss2:[32,32,64],boss3:[64,64,96],harbour:[96,0,0]};
export function chapter(b){
  return b.st==='dead'?'harbour':b.st==='sleep'?'tower':'boss'+b.phase;
}
export function reelCue(t){
  return t>=29.5?['harbour',t-29.5]:t>=19.65?['boss3',t-19.65]:
    t>=11.65?['boss2',t-11.65]:['boss1',t];
}
export class Score{
  constructor(ac,music){
    this.ac=ac;this.bus=ac.createGain();this.bus.connect(music);
    this.track=null;this.buffer=null;
  }
  async load(){
    if(this.loading)return this.loading;
    this.loading=this.read().catch(()=>false);
    return this.loading;
  }
  async read(){
    const tag=document.getElementById('f029-score');
    const url=tag?tag.textContent:new URL('../assets/last-crossing.mp3',import.meta.url).href;
    const response=await fetch(url);if(!response.ok)return false;
    const raw=await response.arrayBuffer();
    const ctx=globalThis.OfflineAudioContext?new OfflineAudioContext(2,1,32000):this.ac;
    const buffer=await ctx.decodeAudioData(raw);
    if(buffer.duration<107)return false;
    // 交叉混合循環接縫，保留下一個小節第一拍，不改節奏。
    const rate=buffer.sampleRate,n=Math.floor(.09*rate);
    for(let c=0;c<buffer.numberOfChannels;c++){
      const a=buffer.getChannelData(c);
      for(const [,start,end] of Object.values(cue)){
        if(!end)continue;
        for(let i=0;i<n;i++){
          const j=end*rate-n+i,k=.5-.5*Math.cos(Math.PI*i/n);
          a[j]=a[j]*(1-k)+a[start*rate-n+i]*k;
        }
      }
    }
    this.buffer=buffer;tag?.remove();return true;
  }
  stop(fade=.15){
    const old=this.track;if(!old)return;
    const now=this.ac.currentTime,param=old.gain.gain;
    param.cancelScheduledValues(now);param.setTargetAtTime(0,now,fade/5);
    old.source.stop(now+fade);this.track=null;
  }
  duck(){
    const param=this.bus.gain,t=this.ac.currentTime;
    param.cancelScheduledValues(t);param.setTargetAtTime(.36,t,.018);
    param.setTargetAtTime(1,t+.17,.105);
  }
  play(mode,reelTime){
    if(!this.buffer||!cue[mode]){this.stop(.48);return false;}
    const now=this.ac.currentTime,old=this.track,cinema=Number.isFinite(reelTime);
    const offset=cinema?reelCue(reelTime)[1]:0;
    if(old&&old.mode===mode&&old.cinema===cinema&&
      (!cinema||Math.abs(now-old.origin-offset)<.58))return true;
    this.stop(.24);
    const [start,lo,hi]=cue[mode],source=this.ac.createBufferSource(),gain=this.ac.createGain();
    source.buffer=this.buffer;
    if(hi){source.loop=true;source.loopStart=lo;source.loopEnd=hi;}
    source.connect(gain).connect(this.bus);
    gain.gain.setValueAtTime(0,now);
    gain.gain.linearRampToValueAtTime(cinema?1.34:1.05,now+(offset>.2 ? .10 : .026));
    source.onended=()=>{source.disconnect();gain.disconnect();};
    source.start(now,start+offset);
    this.track={mode,source,gain,cinema,origin:now-offset};
    return true;
  }
}
