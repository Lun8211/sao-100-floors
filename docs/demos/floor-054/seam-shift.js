// MIT · ai_assisted: true · human_reviewed: true
import * as T from 'three';
import {windAt} from './flowers.js';
import {makeCoat} from './seam-coat.js';

const {sin,cos,hypot}=Math;
const {smoothstep}=T.MathUtils;

// Solve both joints for an actual palm contact, including the offset from
// the wrist to the gripping fingers. The taller worker reaches down.
function grip(root,side){
  const arm=root.getObjectByName(side+'Arm');
  const elbow=root.getObjectByName(side+'ForeArm');
  const hand=root.getObjectByName(side+'Hand');
  const socket=hand.children.find(b=>b.name.startsWith('socket_weapon_'));
  const upper=elbow.position.clone(),lower=hand.position.clone().add(socket.position);
  const a=upper.length(),b=lower.length();
  upper.normalize();lower.normalize();
  const aim=new T.Vector3(),joint=new T.Vector3(),target=new T.Quaternion(),inverse=new T.Quaternion();
  function hold(coat,x,y,z,weight){
    if(!weight)return;
    coat.localToWorld(aim.set(x,y,z));
    arm.parent.worldToLocal(aim).sub(arm.position);
    const d=T.MathUtils.clamp(aim.length(),Math.abs(a-b)+.001,a+b-.001);
    aim.normalize();
    const along=(d*d+a*a-b*b)/(2*d);
    joint.set(side==='Right'?-.58:.58,-1,-.3);
    joint.addScaledVector(aim,-aim.dot(joint)).setLength(Math.sqrt(Math.max(0,a*a-along*along)));
    joint.addScaledVector(aim,along);
    aim.multiplyScalar(d).sub(joint);
    target.setFromUnitVectors(upper,joint.normalize());
    arm.quaternion.slerp(target,weight);
    target.setFromUnitVectors(lower,aim.normalize());
    elbow.quaternion.slerp(target.premultiply(inverse.copy(arm.quaternion).invert()),weight);
  }
  return {hold,reset(){elbow.rotation.z=0}};
}

// The game uses root.position for collisions, greetings and F targets.
// A transient parent only moves the drawing. The lamplighter keeps his
// spot during an exchange and the other posts must be outside tag range.
function worker(group,actor,side){
  const {root}=actor,offset=new T.Group(),at=new T.Vector3();
  const head=root.getObjectByName('Head'),shawl=root.getObjectByName('HalfShawl');
  const hand=grip(root,side);
  const freeArm=root.getObjectByName(side==='Right'?'LeftArm':'RightArm');
  // `grasp` closes the fingers of a sculpted hand on the collar it carries.
  function place(t,dt,yaw,speed=0,grasp=0){
    if(root.parent!==offset){group.add(offset);offset.add(root)}
    offset.rotation.y=yaw-root.rotation.y;
    offset.position.copy(root.position).applyQuaternion(offset.quaternion).negate().add(at);
    // Actor.update only sets the X/Y bends of an idle elbow.
    hand.reset();
    actor.update(t,dt,{speed,grasp});
  }
  function release(){
    if(root.parent!==offset)return;
    group.add(root);offset.removeFromParent();
    shawl.rotation.set(0,0,0);
    hand.reset();
  }
  return {actor,head,hand,freeArm,shawl,at,place,release};
}

export function seamShift(group,npcs,journal){
  const hemo=worker(group,npcs.hemo,'Right'),bai=worker(group,npcs.baicen,'Left');
  let active=false,age=0,coat=null;
  function clear(){
    if(!active)return;
    active=false;
    if(coat)coat.visible=false;
    hemo.release();bai.release();
  }
  function reset(){clear();age=0}
  function exchange(t,dt){
    if(!coat){
      coat=makeCoat(hemo.actor.root.children.find(n=>n.isSkinnedMesh&&n.name!=='Folk_Skin').material);
      group.add(coat);
    }
    coat.visible=true;
    const cycle=age%10,beat=cycle<5?cycle:10-cycle;
    const offer=smoothstep(beat,.25,1.65),accept=smoothstep(beat,2.53,3.92);
    const turn=offer+accept-1;
    const meet=offer-accept,look=smoothstep(beat,1.3,1.93)-smoothstep(beat,2.14,2.84);
    const carried=1-smoothstep(beat,2.54,3.26),taken=smoothstep(beat,.84,1.62);
    hemo.place(t,dt,.88+.18*offer,0,carried);
    bai.place(t,dt,-1.12+.31*accept,0,taken);
    hemo.head.rotation.y+=.082+.172*look;
    hemo.head.rotation.x+=.25*(1-look)-.17*look;
    bai.head.rotation.x+=.43-.24*look;
    bai.head.rotation.y-=.09+.164*look;
    hemo.freeArm.rotation.x-=.39*(1-accept);
    bai.freeArm.rotation.x-=.58*accept;
    coat.position.set(-3.56+.18*turn,1.169+.095*meet+.076*turn,-14.94+.057*turn+.138*accept);
    const wind=windAt(t,coat.position.x,coat.position.z);
    coat.rotation.set(-.052-.024*wind,-.17*turn,.049*wind+.067*turn);
    // Both grips are seated for a full beat. Only then does one let go.
    hemo.hand.hold(coat,-.145,-.035,.107,carried);
    bai.hand.hold(coat,.145,-.035,.107,taken);
  }
  function stroll(t,dt,u){
    const glance=smoothstep(age,.15,.62)-smoothstep(age,1.02,1.79)
      +.77*(smoothstep(age,3.1,3.8)-smoothstep(age,4.95,5.72));
    const speed=.34*4*u*(1-u);
    // Different strides, same pace. Keep the old broken-star capes and
    // let their outer corners lift as they turn towards the inn.
    function walk(worker,s){
      worker.place(t,dt,.37+s*.49*(1-smoothstep(age,.24,1.06)),speed);
      worker.head.rotation.y+=s*.64*glance;
      worker.head.rotation.z+=s*.11*glance;
      worker.head.rotation.x-=s*.15*glance;
      const wind=windAt(t,worker.at.x,worker.at.z);
      worker.shawl.rotation.set(.24*speed+.047*wind,.083*sin(3*t+s),s*.04*cos(2*t+s));
    }
    walk(hemo,1);walk(bai,-1);
  }
  function close(q,r){
    return hypot(hemo.at.x-q.x,hemo.at.z-q.z)<r||hypot(bai.at.x-q.x,bai.at.z-q.z)<r;
  }
  function update(t,dt,p,people,ready){
    const shared=journal.has('shared'),split=journal.has('split');
    if(shared===split||!p||p.z> -10.8||p.z< -22||p.x>3.5||
       journal.has('folded')&&!journal.has('sheet'))return reset();
    if(!ready)return clear();
    // Respect changes to the workers' schedules. The blocking and talk
    // anchors must still be at their ordinary posts for the borrowed pose.
    const h=hemo.actor.root.position,b=bai.actor.root.position;
    const atPost=shared?h.x===3&&h.z===-5&&b.x===-3&&b.z===-15:
      h.x===-3&&h.z===1.8&&b.x===-3&&b.z===.5;
    if(!atPost)return reset();
    const u=T.MathUtils.clamp((age-.57)/5.55,0,1);
    const path=smoothstep(u,0,1);
    if(shared){
      hemo.at.set(-4.04,0,-15.215);
      bai.at.copy(npcs.baicen.root.position);
    }else{
      hemo.at.set(-4.32+1.74*path,0,-16.61+4.52*path);
      bai.at.set(hemo.at.x+1.03,0,hemo.at.z-.401);
    }
    // No new solids. Yield a narrow lane to passers-by, including
    // someone entering from the lake arch rather than from the plaza.
    if(close(p,.72)||people.some(({actor:{root}})=>root.visible&&close(root.position,.76)))return clear();
    active=true;
    if(shared)exchange(t,dt);else stroll(t,dt,u);
    age+=dt;
  }
  function staged(actor){
    return active&&(actor===hemo.actor?hemo:actor===bai.actor?bai:null);
  }
  return {update,reset,performing:actor=>!!staged(actor),feet:actor=>staged(actor)?.at||actor.root.position,
    dispose(){reset();coat?.removeFromParent();coat?.geometry.dispose()}};
}
