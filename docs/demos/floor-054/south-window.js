// ai_assisted: true · human_reviewed: true · MIT
// One clock for caption, porcelain and light. Frame time is already capped by
// the game, so the two taps remain separate even on a slow renderer.
export function bowlResponse({play,stop,caption,motion}){
  let where=null,age=0,count=0;
  const beats=[1.24,1.97];
  function cancel(){
    if(!where)return;
    where=null;
    stop();motion(0,0);caption(null,0);
  }
  function start(place){
    cancel();age=count=0;where=place;caption(where,0);
  }
  function advance(dt){
    if(!where||dt<=0)return;
    age+=Math.min(dt,.15);
    if(count<2&&age>=beats[count]){
      play();caption(where,++count);
    }
    if(where==='inn'){
      const elapsed=count?age-beats[count-1]:1;
      motion(age,Math.max(0,1-elapsed/.48)**2);
    }else if(age>3.68)cancel();
  }
  return {start,advance,cancel,get place(){return where}};
}

export function createSouthReply(audio,L,motion){
  const dialog=document.getElementById('dialog');
  const strip=document.createElement('div'),words=document.createElement('span');
  strip.id='south-reply';strip.setAttribute('role','status');strip.setAttribute('aria-atomic','true');
  for(let i=0;i<2;i++){
    const spark=document.createElement('i');spark.setAttribute('aria-hidden','true');strip.append(spark);
  }
  strip.append(words);
  function caption(where,beat){
    if(!where){strip.remove();return}
    if(!beat){
      if(where==='inn')document.getElementById('answers').before(strip);
      else document.getElementById('controls').prepend(strip);
    }
    strip.dataset.beat=beat;
    words.textContent=beat===0?(where==='inn'?L('一陣風掀起窗簾。','The curtain stirs.'):L('禾沫仰頭喊「娘，收工了！」','Hemo calls up, “Mother, I’m off work!”')):
      beat===1?L('叩。碗沿輕輕響了一聲。','Tap. A spoon touches the rim.'):
      L('叩、叩。這是娘的回答。','Tap, tap. Mother’s answer.');
  }
  const cue=bowlResponse({play:()=>audio.play('porcelain'),stop:audio.stopPorcelain,caption,motion});
  const close=()=>{if(!dialog.open&&cue.place==='inn')cue.cancel()};
  dialog.addEventListener('close',close);
  window.addEventListener('blur',cue.cancel);
  document.addEventListener('visibilitychange',cue.cancel);
  return {
    start:cue.start,cancel:cue.cancel,
    tick(zone,dt,looking,moved){
      if(!cue.place)return;
      if(document.hidden||zone!==cue.place||(zone==='inn'?!looking:dialog.open||moved))cue.cancel();
      else cue.advance(dt);
    },
    dispose(){
      cue.cancel();dialog.removeEventListener('close',close);
      window.removeEventListener('blur',cue.cancel);
      document.removeEventListener('visibilitychange',cue.cancel);
    }
  };
}
