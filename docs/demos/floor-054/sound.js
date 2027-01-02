// ai_assisted: true · human_reviewed: true · MIT
import {scores} from './scores.js';
import {createSceneMusic} from '../../shared/audio/synth/scene-music.mjs';
import {createSharedSfx} from '../../shared/audio/sfx-player.js';

export async function soundtrack(){
  // held: the page is hidden or unfocused, or the hall or the trail owns the sound.
  let ctx, bus, cues, walk, lane, enabled=true, held=false;
  const music=createSceneMusic(()=>ctx,scores,{out:()=>bus,trackOf:(_,s)=>s.zone,defaultFade:1.25});
  const map={
    // The button click sits at 854 Hz, beside the 883 Hz bowl. Keep it under the two taps it can precede.
    ui:{file:'ui-button-click.ogg',gain:.6},quest:'quest-update.ogg',gain:'item-pickup.ogg',
    cut:'combat-slash-steel.ogg',hit:'combat-hit.ogg',parry:'combat-parry-clang.ogg',
    dodge:'combat-dodge.ogg',call:'combat-switch-dash.ogg',tell:'combat-attack-tell.ogg',
    hurt:'combat-impact-blunt.ogg',wheel:'craft-quench-steam.ogg',win:'sys-level-up.ogg',
    seat:'craft-anvil-strike.ogg',shatter:'sys-polygon-shatter.ogg'
  };
  const steps=['stone','wood','metal'];
  let heard={};
  for(const k of steps) map[k]={files:[1,2,3].map(i=>'footstep-'+k+'-0'+i+'.ogg'),gain:.28};
  const sfx=createSharedSfx({map,getContext:()=>ctx,getDestination:()=>lane,isEnabled:()=>enabled});
  // Dry, inharmonic brass and glazed porcelain impacts. Keep these in the existing audio graph,
  // so the same user gesture, mute switch and visibility rules apply.
  const porcelain=new Set(),glass=new Set();
  function stop(active){
    for(const voice of active)voice.stop();
    active.clear();
  }
  const stopPorcelain=()=>stop(porcelain);
  // Fresh lanes for effects and for footsteps. A cue still sounding on the old pair goes with them,
  // or the suspended context would finish it in the next scene.
  function hush(){
    stop(porcelain);stop(glass);heard={};
    cues?.disconnect();walk?.disconnect();
    cues=ctx.createGain();walk=ctx.createGain();cues.connect(bus);walk.connect(bus);
  }
  function impact(modes,active){
    const now=ctx.currentTime;
    for(const [hz,peak,tail] of modes){
      const ring=ctx.createOscillator(),env=ctx.createGain();
      ring.frequency.value=hz;
      env.gain.setValueAtTime(.0001,now);
      env.gain.exponentialRampToValueAtTime(peak,now+.003);
      env.gain.exponentialRampToValueAtTime(.0001,now+tail);
      ring.connect(env);env.connect(bus);
      active?.add(ring);
      ring.onended=()=>{active?.delete(ring);ring.disconnect();env.disconnect()};
      ring.start(now);ring.stop(now+tail+.01);
    }
  }
  function unlock(){
    if(!window.AudioContext)return;
    if(!ctx) {
      ctx=new AudioContext();bus=ctx.createGain();bus.gain.value=.46;bus.connect(ctx.destination);
      hush();sfx.preload();music.start();
    }
    if(ctx.state==='suspended'&&enabled&&!held&&!document.hidden)ctx.resume().catch(()=>{});
  }
  // A suspended context keeps every start it is given and plays them together on resume,
  // and the shared player resumes it. Nothing asked for while away is owed afterwards.
  const live=()=>ctx&&enabled&&!held;
  // Glass and porcelain share the same short impact envelope and mixer.
  function chimePane(){
    if(!live())return;
    stop(glass);
    impact([[1531,.11,1.65],[1534,.055,1.21],[2701,.03,.6],[4123,.018,.18]],glass);
  }
  return {unlock,chimePane,stopPorcelain, get muted(){return !enabled},
    toggle(){enabled=!enabled;unlock();if(ctx)bus.gain.setTargetAtTime(enabled?.46:0,ctx.currentTime,.04);return enabled},
    play(k){
      if(!live())return;
      if(k==='change')return impact([[2970,.065,.205],[4810,.05,.129],[6740,.034,.075],[8294,.025,.04]]);
      if(k==='porcelain')return impact([[883,.102,.382],[2237,.084,.243],[3932,.044,.087],[6271,.019,.035]],porcelain);
      // One voice for copies of a cue inside the same few frames: N copies would add N times the level.
      const now=ctx.currentTime;
      if(now-heard[k]<.05)return;
      heard[k]=now;
      if(k==='tell'||k==='call'){
        // Footsteps step back 8 dB for the length of a warning. The warning itself is never cut.
        walk.gain.cancelScheduledValues(now);
        walk.gain.setTargetAtTime(.4,now,.015);walk.gain.setTargetAtTime(1,now+.55,.12);
      }
      lane=steps.includes(k)?walk:cues;
      sfx.play(k);
    },
    update(zone,dt){if(ctx)music.update({zone,boss:zone==='boss'?1:0,inTown:zone==='town'},dt)},
    get playing(){return music.playing},
    pause(value){
      held=!!value;
      if(!ctx)return;
      if(held){hush();ctx.suspend().catch(()=>{})}
      else unlock();
    },
    close(){if(ctx){music.stop(0);ctx.close()}}
  };
}
