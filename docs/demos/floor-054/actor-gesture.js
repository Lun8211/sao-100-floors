// MIT · ai_assisted: true · human_reviewed: true
// Clip curves from S03 and expression timing from S30, retargeted to the
// original floor rig. Faces use brow, lip and lash bones in a single draw.
import * as T from 'three';
import {createExpression} from '../../shared/avatar/expression.js';
import {applyFallbackPose,FALLBACK_DURATIONS} from '../../shared/avatar/pose-fallback.js';

const {sin}=Math, {lerp, smoothstep}=T.MathUtils;
// Blink gap and length per role, so three people in a row never shut their
// eyes together. The seed replaces Math.random and repeats after a reload.
const lids={partner:[1.7,3.9,.13],zhou:[2.6,5.3,.17],oak:[3.2,6.1,.2]};
export function features({eyes,wink,mouth,brows,corners,pupils=[],kind,seed=0}) {
  let dice=(seed*2654435761+54)>>>0;
  const [least,most,shut]=lids[kind]??[2,5,.16];
  const clock=createExpression({timing:{gap:[least,most],blink:shut},
    rng:()=>(dice=(Math.imul(dice,1664525)+1013904223)>>>0)/4294967296});
  const centre=pupils.map(b=>b.position.x);
  let talking=false, lastHit=0, speech=0;
  function face({smile=0,hurt=0,blink=0}={},portrait=true) {
    const close=blink*(1-Math.max(hurt,smile));
    eyes.scale.y=(1-.92*close)*(1-.72*hurt-.16*smile);
    wink.scale.y=portrait?1-.93*blink*smile:1;
    eyes.position.y=.055+.002*smile;
    mouth.scale.y=1+speech*2.1+hurt*.71+smile*.31;
    mouth.scale.x=1+.35*smile-.15*hurt;
    for(let i=0;i<2;i++) {
      const s=i*2-1;
      brows[i].position.y=.091+smile*(i?.007:.004)-hurt*.008;
      brows[i].rotation.z=s*(.30*hurt-.105*smile);
      corners[i].position.y=.003+.0031*smile-.007*hurt-.002*speech;
    }
    return {smile,hurt,blink};
  }
  return {
    face,
    // look: -1 to 1, irises slide inside the lids. busy: a swing, guard or
    // dodge drops the greeting smile at once.
    update(t,{talk,hit,wave,look=0,busy=0}) {
      if(hit>lastHit) clock.hurt();
      if(!talking&&talk) clock.smile(kind==='partner'?2.7:1.75);
      else if(busy>.99) clock.smile(1e-6);
      talking=talk; lastHit=hit;
      speech=wave*(.42+.34*sin(t*18)+.2*sin(t*29));
      const now=clock.weights(t);
      now.smile*=1-busy;
      face(now,false);
      for(const [i,b] of pupils.entries())b.position.x=centre[i]+.0068*look;
      // Keep the expression clock's raw weights. The native eyelids have
      // already attenuated their blink and cannot recover the original cue.
      return {...now,speech,wave};
    }
  };
}

// Capture only the arm chain. F054 keeps both planted feet and the original
// scarf simulation while the 11-bone shared pose supplies arm motion.
// Rain reaches over her head and flutters, Zhou keeps the elbow in and
// opens his palm at the collar, Oak hails with a straight arm and holds it.
// [pitch, spread, curl, cross, sway, beats/s, wrist, rise from/to, hold from/to, fall from/to]
// Every wave ends inside the 1.58 s reply of game.js.
const waves={
  partner:[-2.34,.3,-.92,.2,.3,12.5,.36, 0,.2, 9,9, 1.02,1.24],
  zhou:   [-1.3,.22,-1.05,.04,.11,5.6,.1, .05,.33, 9,9, .96,1.5],
  oak:    [-2.52,.62,-.2,0,.2,4.4,.07, 0,.3, .78,1.0, 1.3,1.56],
};
export function gestures({limbs,chest,head,kind}) {
  const [right,left]=limbs;
  const bones={hips:new T.Object3D(),leftArm:new T.Object3D(),leftForeArm:new T.Object3D(),
    rightArm:new T.Object3D(),rightForeArm:new T.Object3D()};
  function clip(name,time) {
    applyFallbackPose(bones,{clipName:name,time,clipProg:(time/FALLBACK_DURATIONS[name])%1});
  }
  function lift({s,arm,elbow,hand},weight,pitch,spread,curl,cross=0,wrist=0) {
    arm.rotation.x=lerp(arm.rotation.x,pitch,weight);
    arm.rotation.y=lerp(arm.rotation.y,0,weight);
    arm.rotation.z=lerp(arm.rotation.z,s*spread,weight);
    elbow.rotation.x=lerp(elbow.rotation.x,curl,weight);
    elbow.rotation.y=lerp(elbow.rotation.y,-s*cross,weight);
    hand.rotation.z=s*weight*wrist;
  }
  // since: seconds into a street greeting. Leave it out for a held pose.
  // crowned: keep the fist outside the wreath and off the brow.
  function greet(side,time,amount,since,crowned=false){
    const role=waves[kind];
    if(!role){
      clip('Wave',time);
      lift(side,amount,bones.leftArm.rotation.x-.22,bones.leftArm.rotation.z-(crowned?.02:.34),
        bones.leftForeArm.rotation.x-(crowned?.78:1.14),crowned?.12:.32,.23*sin(time*10));
      return amount;
    }
    const [pitch,spread,curl,cross,sway,beat,wrist,r0,r1,h0,h1,f0,f1]=role;
    const held=since===undefined;
    const w=held?amount:amount*smoothstep(since,r0,r1)*(1-smoothstep(since,f0,f1));
    const still=held?0:smoothstep(since,h0,h1);
    const swing=sway*sin(time*beat)*(1-still);
    lift(side,w,pitch,spread+swing,curl-.5*swing,cross,wrist*sin(time*beat+1.1)*(1-still));
    // Rain tips her head to the hand, Zhou dips his chin, Oak lifts his chest.
    if(kind==='partner')head.rotation.z+=side.s*.13*w;
    else if(kind==='zhou')head.rotation.x+=.1*w*(held?1:1-smoothstep(since,.3,.75));
    else chest.rotation.x-=.07*w;
    return w;
  }
  function pose({id}, {since,time,slot}) {
    const w=smoothstep(since,0,.36);
    const side=slot==='left'?-1:slot==='right'?1:0;
    const main=side>0?left:right,other=main===left?right:left;
    chest.rotation.y=lerp(chest.rotation.y,-side*.16,w);
    head.rotation.y=lerp(head.rotation.y,side*.13,w);
    head.rotation.z=lerp(head.rotation.z,side*.11+.055,w);
    head.rotation.x=lerp(head.rotation.x,-.05,w);
    if(id==='wave'){
      greet(main,time,w);
      lift(other,w,.09,.15,-1.2,.78);
    }else if(id==='cheer'){
      clip('Victory',Math.min(.8,since));
      lift(main,w,bones.rightArm.rotation.x,.36,bones.rightForeArm.rotation.x);
      if(!side)lift(other,w,-2.63,.36,-.21);
      else lift(other,w,-.32,.21,-1.49,.57);
    }else if(id==='heart'){
      for(const part of limbs)lift(part,w,-.72,.11,-1.54,1.12,.75);
      head.rotation.z+=w*(side?.06:-.19);
    }else if(id==='salute'){
      lift(main,w,-1.075,.51,-1.8,1.16,-.41);
      lift(other,w,.17,.22,-.44);
      head.rotation.z*=1-w;
    }
  }
  return {pose,greet};
}
