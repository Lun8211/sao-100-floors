// MIT · ai_assisted: true · human_reviewed: false
import {seamShift} from './seam-shift.js';
import {createActor} from './actors.js';
import {L,$} from './hud.js';
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>(x=clamp(x),x*x*(3-2*x));

export function homecoming(group,npcs,journal,audio){
  const shift=seamShift(group,npcs,journal);
  const recruit=createActor('zhou',{trainee:true,palette:['#364e77','#172345','#d5bf76','#6c472c']});
  group.add(recruit.root);recruit.root.scale.setScalar(.85);recruit.root.visible=false;
  const rain=npcs.partner.root,zhou=npcs.zhou.root;
  const cue=document.createElement('div');cue.id='sixth';cue.hidden=true;
  document.body.append(cue);
  let time=0,opening=false;
  function show(){
    opening=true;time=0;cue.hidden=false;
    document.body.classList.add('sixth');
    cue.textContent=L('月桂城　／　北門　　　　　　　　F 略過','Laurel City  /  North Gate　　 F Skip');
  }
  function end(){
    opening=false;cue.hidden=true;document.body.classList.remove('sixth');
  }
  function stage(t,dt){
    if(!journal.complete)return;
    const walk=journal.has('raid'),a=opening?time:6;
    if(opening){
      if(a<1.16&&a+dt>=1.16)audio.play(walk?'seat':'stone');
      if(a<.72&&a+dt>=.72){
        cue.textContent=walk?L('舟「第六行，我自己寫回去。」　　F 略過','Zhou: “I’ll write my name back on line six.”    F Skip'):
          L('小雨「看我的腳。換你退一步。」　　F 略過','Rain: “Watch my feet. Your turn to step back.”    F Skip');
      }
      time+=dt;
    }
    // A shield comes down before the two fall into step. In the other
    // ending, the recruit copies Rain's diagonal retreat a beat later.
    const k=smooth((a-1.5)/2.5);
    recruit.root.visible=!walk&&journal.has('teach');
    if(walk){
      rain.position.set(1.25+.32*k,0,-17.73+2.22*k);
      zhou.position.set(3.56-.55*k,0,-18.61+2.67*k);
      rain.rotation.y=1.96*(1-k)+.21*k;zhou.rotation.y=-1.1*(1-k)-.13*k;
      const speed=k===0||k===1?0:.67;
      npcs.partner.update(t,dt,{speed,sheathed:true,talk:a>1&&a<1.4});
      npcs.zhou.update(t,dt,{speed,sheathed:true,guard:a<1.1,pack:smooth((a-1.05)/.65)});
    }else{
      const cycle=opening?Math.min(a,3.6):t%5;
      const turn=start=>smooth((cycle-start)/.85)*(1-smooth((cycle-start-2.6)/1.18));
      const lead=turn(.41),follow=turn(1.57);
      rain.position.set(1.28+1.07*lead,0,-17.26+.92*lead);
      rain.rotation.y=.53;zhou.position.set(-1.85,0,-18.28);zhou.rotation.y=1.1;
      recruit.root.position.set(1.34+1.13*follow,0,-14.74+.95*follow);
      recruit.root.rotation.y=-2.42;
      npcs.partner.update(t,dt,{speed:Math.sin(lead*Math.PI)*.7,guard:lead<.5,sheathed:true,talk:cycle<.42});
      npcs.zhou.update(t,dt,{sheathed:true});
      recruit.update(t,dt,{speed:Math.sin(follow*Math.PI)*.69,guard:follow<.42,sheathed:true});
    }
  }
  function focus(camera){
    const joint=journal.has('raid');
    camera.position.set(joint?-.36:-2.57,1.52+.24*clamp(time/4),joint?-12.12+.46*time:-12.05);
    camera.lookAt(joint?2.36:1.56,1.03,joint?-18.04+2.28*smooth(time/4):-15.51);
  }
  return {show,end,stage,focus,shift,get active(){return opening},get done(){return opening&&time>4.38},recruit,
    dispose(){shift.dispose();cue.remove();recruit.dispose()}};
}
