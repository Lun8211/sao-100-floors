// ai_assisted: true · human_reviewed: true · MIT
import {createActor} from './actors.js';
import {createFootwork,crossing} from './rescue.js';
import {L} from './hud.js';

// A crossing between the two beds. The helper needs the east-to-west lane,
// then runs north through the raised left leaf before lowering it from behind.
export function galleryRelay(g,has,ui,sfx,commit){
  const helper=createActor(has('teach')?'oak':'partner'),room=g.site;
  room.group.add(helper.root);
  const mark=createFootwork(room.group),q=helper.root.position;
  // Report the live root, never an inferred point on the route.
  const occupants=[q],empty=[];
  const lane=crossing(room.group,-3.8,'Gallery · partner lane',true);
  const rail=room.group.getObjectByName('Gallery · partner lane'),turn=helper.root.rotation;
  // Yaw first, so pitch and roll lean the runner along and across the heading.
  turn.order='YXZ';
  let stage='idle',time=0,z0=0;
  const moving=()=>stage!=='idle'&&stage!=='done';
  function reset(done){
    stage=done?'done':'idle';time=0;mark.hide();lane.hide();helper.root.visible=false;
  }
  function start(){
    if(moving())return;
    stage='yield';time=0;z0=g.p.z;
    mark.south(g.p.x,z0);lane.show(4.78);sfx.play('call');
    q.set(4.78,0,-10);helper.root.visible=true;
    ui.note(L('往南退一步，讓同伴通過（R 朝北後按 S）','Face north (R) and step back (S) to clear the lane'),2.6);
  }
  function cancel(){
    const blocked=stage==='cross'||stage==='run';
    reset(false);
    if(blocked)lane.brake();
    ui.note(blocked?L('你折回了劍路。同伴已停步，可以再喚一次。','Your partner stopped when you doubled back. Call again.'):L('起步太慢。可重試，或繞到左門自己拉閂。','Too late. Retry or loop around to the left gate.'),3);
  }
  function update(dt){
    step(dt);
    // The long tread to the hand wheel leaves the lane free while it is drawn.
    room.machines.escort?.(rail.visible);
  }
  function step(dt){
    if(!moving()){
      if(time>=.75)lane.hide();
      const p=g.p;
      const ready=stage==='idle'&&!room.machines.frames[0].wet&&p.z<1&&p.z>-13;
      helper.root.visible=ready;
      if(ready){
        time+=dt;
        q.set(4.78,0,-10);
        turn.set(0,-Math.PI/2+.16*Math.sin(time*1.4),0);
        helper.update(time,dt,{talk:p.z>-9&&time%4<1,sheathed:true});
      }
      return;
    }
    time+=dt;
    const p=g.p;
    if(stage==='yield'){
      if(p.z-z0>=.92&&p.z>-9.08){stage='cross';time=0;mark.hide()}
      else if(time>3)return cancel();
    }
    const west=stage==='cross',north=stage==='run';
    if(west){
      if(p.z<-9.38&&p.x<q.x+.45&&p.x>-4.15)return cancel();
      q.x=Math.max(-3.8,q.x-6.7*dt);lane.through((4.78-q.x)/8.58);
      if(q.x<=-3.8){stage='run';time=0;lane.clear()}
    }else if(north){
      if(time>.83)lane.hide();
      if(Math.abs(p.x-q.x)<.66&&Math.abs(p.z-q.z)<.75)return cancel();
      q.z=Math.max(-22.39,q.z-6.25*dt);
      if(q.z<=-22.39){stage='pull';time=0}
    }else if(stage==='pull'||stage==='closing'){
      // Turn behind the gate, plant a foot under it to pull, then back
      // out. The stay is driven solely by frame.contains on this actor.
      const pull=stage==='pull';
      const u=Math.min(1,Math.max(0,pull?(time-.16)/.33:(time-.27)/.42));
      const stride=u*u*(3-2*u);
      q.z=-22.39+1.14*(pull?stride:1-stride);
      if(pull&&time>.49){
        stage='closing';time=0;
        if(!commit(()=>reset(true)))return cancel();
      }
    }
    // The turn starts in the last stride before the corner and keeps the
    // same sense through the about-face at the latch. Weight goes forward at
    // the start, into the corner, then back on the heels before the pull.
    const ease=1-Math.exp(-dt*13),near=(a,b)=>Math.min(1,Math.max(0,(a-b)/.9));
    const bend=west?near(-2.9,q.x):0,halt=north?near(-21.49,q.z):0;
    const face=west||stage==='yield'?-Math.PI/2-bend*Math.PI/4:north?-Math.PI:-2*Math.PI;
    const pitch=west?.1+.2*Math.exp(-time*5):north?.12-.3*halt:stage==='pull'?-.18*Math.max(0,1-time/.2):stage==='yield'?.06:0;
    const roll=west?.2*bend:north?.3*Math.max(0,1-time/.3):0;
    turn.y+=Math.max(-9*dt,Math.min(9*dt,(face-turn.y)*ease));turn.x+=(pitch-turn.x)*ease;turn.z+=(roll-turn.z)*ease;
    const stepping=stage==='pull'?time>.16:stage==='closing'&&time>.27&&time<.69;
    helper.update(time,dt,{speed:west||north?1:stepping?.6:0,attack:stage==='pull'?time*1.45:0});
  }
  return {reset,start,update,moving,get occupants(){return helper.root.visible?occupants:empty},
    get stage(){return stage},dispose(){lane.dispose();mark.dispose();helper.dispose()}};
}
