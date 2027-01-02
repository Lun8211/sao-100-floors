// MIT · ai_assisted: true · human_reviewed: false
// A single tail beat at the bottom of each orbit. Both the breach and the
// rings use the same local clock as the brass guide in the fishing quest.
import * as T from 'three';
import {BREAK} from './moonlight.js';

const {sin,cos,PI}=Math, {smoothstep}=T.MathUtils;
export const CAST=8.3, CONTACT=CAST+BREAK, PERIOD=10*PI;
const beat=1.6, dip=1.53, speed=3.27, scale=.653;
export const passAge=time=>(time%PERIOD)-CONTACT;
export function passWeight(age){
  return smoothstep(age,-4.2,-1.34)*(1-smoothstep(age,1.05,5.94));
}
// Follow the outermost white vertex built by fluke() in ball-sky.js,
// including its vertex-shader spine displacement, in the YZX frame.
function tip(out,angle){
  return out.set(-4.66,-1.08+.92*sin(angle-3.1),1.49+.32*cos(angle-2.6));
}
const pitch=.193,yaw=1.47,roll=.071;
const orientation=new T.Euler(roll,yaw,pitch,'YZX');
const offset=tip(new T.Vector3(),dip).applyEuler(orientation).multiplyScalar(scale);
export function skim(group,shore){
  const calf=group.getObjectByName('白尾幼鯨'),adult=group.getObjectByName('領航成鯨');
  const center=new T.Vector3(),rotation=new T.Quaternion(),euler=new T.Euler();
  const touch=new T.Vector4(17.65,shore,1.12,speed),actual=new T.Vector3();
  const spray=droplets(group);
  const uniforms={uTouch:{value:touch},uAge:{value:-CONTACT}};
  const state={time:0,skim:0,night:0,tip:actual};
  function update(time,led,night){
    const age=passAge(time),weight=passWeight(age);
    uniforms.uAge.value=age;
    state.night=night;state.time=time;
    touch.z=led?1.12:5.78;
    // The adult stays ahead in the far channel until the first dance.
    // The juvenile's first lead brings her tail right to the gold reflection.
    if(weight>0){
      if(!led){
        const rise=weight*(1-smoothstep(age,1.68,3.42));
        adult.position.z-=3.62*rise;
        adult.position.y+=1.48*rise;
      }
      center.set(touch.x+.31*age+.145*age*age,shore-.094+.28*age*age,touch.z-speed*age);
      center.sub(offset);
      calf.position.lerp(center,weight);
      euler.set(roll+.081*age,yaw-.072*age,pitch+.075*age,'YZX');
      calf.quaternion.slerp(rotation.setFromEuler(euler),weight);
    }
    tip(actual,dip+beat*(time-CONTACT)).applyQuaternion(calf.quaternion).multiplyScalar(scale).add(calf.position);
    state.skim=weight*(1-smoothstep(actual.y-shore,.06,.59));
    spray(age,touch);
  }
  return {state,update,uniforms,swim:time=>dip+beat*(time-CONTACT)};
}

// One batch. Each drop is launched once from the moving fluke, then falls
// back under gravity. No emission queue to catch up after pause or rewind.
function droplets(group){
  const count=268,obj=new T.Object3D(),color=new T.Color();
  const material=new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const drops=new T.InstancedMesh(new T.OctahedronGeometry(1,0),material,count);
  drops.name='碎銀・飛沫';drops.frustumCulled=false;drops.renderOrder=4;drops.visible=false;
  drops.instanceMatrix.setUsage(T.DynamicDrawUsage);
  group.add(drops);
  let seed=9842;
  const random=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const arcs=Array.from({length:count},(_,i)=>{
    const birth=(random()-.6)*.56;
    const vy=1.19+random()**2*2.84;
    const vx=(i%2?1:-1)*(.32+random()*2.45);
    const vz=-2.43+random()*3.14;
    const radius=(.008+random()**2*.023)*(vy>3.3?.67:1);
    drops.setColorAt(i,color.setRGB(.27+random()*.58,.79+random()*.69,1.42));
    return {birth,vy,vx,vz,radius};
  });
  return (age,at)=>{
    drops.visible=age>-.34&&age<1.06;
    if(!drops.visible)return;
    let n=0;
    for(const {birth,vy,vx,vz,radius} of arcs){
      const t=age-birth;
      if(t<0||t>vy/4.905)continue;
      obj.position.set(at.x+vx*t,at.y+t*(vy-4.905*t),at.z-birth*at.w+vz*t);
      obj.rotation.set(0,0,-Math.atan2(vx,vy-9.81*t));
      obj.scale.set(radius,radius*(1.24+Math.abs(vy-9.81*t)*.57),radius);
      obj.updateMatrix();drops.setMatrixAt(n++,obj.matrix);
    }
    drops.count=n;drops.instanceMatrix.needsUpdate=true;
  };
}
