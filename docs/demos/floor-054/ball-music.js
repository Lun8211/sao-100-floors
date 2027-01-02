// MIT · ai_assisted: true · human_reviewed: true
// Starfin Waltz · original instrumental · 130 quarter notes/min, 32 bars, 3/4.
import {BgmCrossfader} from '../../shared/audio/bgm-player.js';
const rate=130/60;
// play() can reject after the hall has been disposed. The crossfader then
// queues another attempt and asks to bind window listeners. Only a live
// hall owns that retry, for either codec.
class HallMixer extends BgmCrossfader {
  _bindGestureUnlock(){
    if(this.closed){this.pending=null;return}
    super._bindGestureUnlock();
  }
  destroy(){
    this.closed=true;
    super.destroy();
    this.pending=null;
  }
}
// Older WebKit can play MPEG audio but cannot decode Vorbis. The shared
// crossfader gates _ensureElement through this one codec probe.
class MpegMixer extends HallMixer {
  _detectOggSupport(){return !!document.createElement('audio').canPlayType('audio/mpeg')}
}

export function waltz(button,language,signal,quiet=false) {
  let started=false, muted=quiet, suspended=false, failed=false,disposed=false;
  let beats=0, lastSound=null, shown=false, offered=false;
  const supportsVorbis=document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"');
  const Mixer=supportsVorbis?HallMixer:MpegMixer;
  const track=supportsVorbis?new URL('./ball-waltz.ogg',import.meta.url).href
                            :new URL('./ball-waltz.mp3',import.meta.url).href;
  const mixer=new Mixer({
    tracks:{ball:track},defaultVolume:.79,fadeInMs:750,fadeOutMs:250,
    pauseWhenHidden:false,onFallback:failure
  });
  mixer.setMasterVolume(.78);
  function failure(){
    if(disposed)return;
    failed=true;
    console.warn('F054 · Starfin Waltz unavailable');
    label();
  }
  // The button states what is sounding now. A refused or unfinished start still offers “Play”.
  const live=()=>started&&!muted&&!failed&&mixer.isPlaying();
  function label(){
    shown=live();
    const name=failed?language('音樂無法播放','Audio unavailable'):
      muted?language('開啟音樂','Unmute'):!shown?language('奏樂','Play music'):language('靜音','Mute');
    button.textContent=(failed?'':muted?'♩ ':'♫ ')+name;
    button.setAttribute('aria-label',name);
    button.setAttribute('aria-pressed',String(shown));
    button.classList.toggle('playing',shown);
    button.disabled=failed;
    button.title=language('候鯨圓舞曲','Starfin Waltz');
  }
  function begin(){
    if(started||failed||suspended||disposed)return;
    started=true;
    // Registration alone does not play anything. Only call from a gesture.
    mixer.unlock();
    if(!mixer.play('ball'))failure();
    label();
  }
  // The shared mixer retries a refused start on the same press, before the click arrives.
  // Remember what the button offered when it was pressed, so “Play” never turns into “Mute”.
  for(const type of ['pointerdown','keydown'])
    button.addEventListener(type,()=>{offered=started&&!muted&&!shown},{signal});
  button.addEventListener('click',()=>{
    if(!started){muted=false;begin()}
    else if(offered){if(!mixer.isPlaying())mixer.setMuted(suspended,140)}
    else {
      muted=!muted;
      mixer.setMuted(muted||suspended,140);
    }
    offered=false;label();
    document.getElementById('world').focus({preventScroll:true});
  },{signal});
  function pause(hidden){
    const next=hidden||document.hidden||!document.hasFocus();
    if(next===suspended)return;
    suspended=next;
    if(started&&!failed)mixer.setMuted(suspended||muted,90);
    lastSound=null;
  }
  label();
  return {
    label,
    onEntry(){if(!muted)begin()},
    unlock(e){
      if(muted||e.target===button||e.key==='Tab'||e.ctrlKey||e.altKey||e.metaKey)return;
      begin();
    },
    pause,
    zone(mode){
      mixer.setIntensity(({sky:.69,table:.8,end:1.1,idle:.95})[mode]??1.04,920);
    },
    // Keep the carousel turning in silence. Correct phase smoothly when the
    // sound unlocks or loops, without resetting a turn already in progress.
    update(dt){
      const el=mixer.elements.get('ball');
      let step=dt*rate;
      if(el&&mixer.isPlaying()&&!suspended&&!failed&&el.readyState>=2){
        const cursor=el.currentTime*rate;
        if(lastSound!==null){
          const delta=cursor-lastSound;
          const advance=delta< -48?delta+96:delta;
          if(advance>0 && advance<3)step=advance;
        }
        lastSound=cursor;
        const drift=cursor-(beats+step);
        const phase=drift-Math.round(drift/3)*3;
        step+=Math.max(-.18*step,Math.min(.18*step,phase*dt*1.4));
      }else lastSound=null;
      beats+=step;
      if(live()!==shown)label();
      return beats;
    },
    inspect(){
      const el=mixer.elements.get('ball');
      return {started,muted,suspended,failed,playing:mixer.isPlaying(),seconds:el?.currentTime??0,
        volume:el?.volume??0,count:mixer.elements.size,beats};
    },
    // A start that is refused after leaving would be queued for the next key press. Leave it nothing to play.
    destroy(){disposed=true;mixer.stop({fadeMs:50});mixer.destroy();mixer.trackUrls={}}
  };
}
