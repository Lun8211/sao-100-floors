// ai_assisted: true · human_reviewed: true · MIT
import * as T from 'three';
import {routeFrom,createWalker,sampleInto} from '../../shared/town-life/walk.js';
import {createActor} from './actors.js';
import {welcomeStreet} from './welcome.js';

const {PI,sin,cos}=Math,{lerp,smoothstep}=T.MathUtils;
export const florist=Object.freeze({x:-2,z:5.42});
// Each flank follows its own strip between the vendors and the centre road.
// [starting x/z, stopping x/z, height, cloth/dark/accent/hair]
const lanes=[
  [-3.24,5.27,-2.36,-3.83,.95, ['#b9445e','#5e294d','#ffa759','#6a3745']],
  [-3.29,-13.74,-2.42,-10.01,1.01,['#367e8e','#18304b','#eeca64','#4a3746']],
  [3.35,5.86,1.91,-3.26,.91, ['#844080','#40224b','#f38b5c','#af643d']],
  [3.38,-11.7,4.42,-8.83,.865, ['#485fb6','#392451','#ff8073','#e5b167']],
  [-3.15,.69,-2.11,-5.52,.89, ['#4d7d71','#294352','#f16e51','#5d3432']],
  [-3.36,-10.32,-1.96,-8.53,.94,['#b04438','#6b2141','#ebbb65','#443652']],
  [3.22,.11,4.29,-3.71,.99,['#216e8d','#18284b','#ffbc52','#9b6b47']],
  [2.61,-14.22,2.14,-9.23,.84,['#dd5a35','#803851','#f6c881','#694f45']]
];
function person(i){
  const [x,z,u,v,height,palette]=lanes[i];
  // Each lane has its own headwear, hem and complexion (see `look` in actors.js).
  const skin=['#f9d1ad','#e2b08c','#cc8865','#c98f6b','#f3c9a4','#efc4a0','#b8795a','#d9a27c'][i];
  const actor=createActor([0,3,4,6].includes(i)?'hemo':'baicen',{palette,phase:i*2.38,height,look:i,skin});
  const march=routeFrom([],{id:'lake-'+i,round:1.1,
    points:[[x,-z],[x,-.54*z-.46*v],[u,-v]]});
  const road=routeFrom([],{id:'stall-'+i,points:[[x,-z],[x,-z+(z<-7?-1:1)*1.7]]});
  road.limit=.19;
  let seed=54+i;
  const walker=createWalker(road,{speed:.62+i*.02,lane:0,meander:.11,brisk:0,
    rng:()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296),
    stops:[{s:.95,face:[6*Math.sign(x),-z],clip:'Talk',time:4}]});
  const joint=name=>actor.root.getObjectByName(name);
  return {actor,march,walker,point:{},head:joint('Head'),arm:joint('RightArm'),
    elbow:joint('RightForeArm'),hand:joint('socket_weapon_r'),chest:joint('Chest')};
}

// Integrate a short ease in and ease out analytically. The same elapsed
// time locates the same resident after a reload, even halfway through a turn.
function progress(u){
  const a=.12;
  if(u<0)return 0;
  if(u<a)return u*u/(2*a*(1-a));
  if(u<1-a)return (u-a*.5)/(1-a);
  if(u<1)return 1-(1-u)*(1-u)/(2*a*(1-a));
  return 1;
}
function angle(a,b,t){return a+t*Math.atan2(sin(b-a),cos(b-a))}

export function createPromenade(group,sight,has){
  const street=welcomeStreet(group,sight,has);
  const people=lanes.map((_,i)=>person(i));
  for(const {actor} of people){
    group.add(actor.root);
    if(sight)actor.root.traverse(node=>{if(node.isSkinnedMesh)sight.patch(node.material)});
  }
  const innkeeper=createActor('shuo',{palette:['#267095','#242d53','#ffae5a','#864432'],height:.938});
  const balcony=innkeeper.root;
  balcony.name='f054-south-window';balcony.position.set(7.61,3.84,9.18);
  balcony.rotation.y=-1.49;
  group.add(balcony);
  const ropeArm=balcony.getObjectByName('RightArm');
  let offering=false,staged=null;
  const ink=new Uint8Array(32*32*4);
  for(let k=0;k<1024;k++){
    const r=Math.hypot((k%32)-15.5,(k>>5)-15.5)/16;
    ink.set([255,255,255,Math.round(90*Math.max(0,1-r*r)**2)],4*k);
  }
  const map=new T.DataTexture(ink,32,32);
  map.magFilter=T.LinearFilter;map.needsUpdate=true;
  const shade=new T.InstancedMesh(new T.PlaneGeometry(.95,.73).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({map,color:0x312438,transparent:true,depthWrite:false}),people.length+10);
  shade.frustumCulled=false;
  group.parent.add(shade);
  const matrix=new T.Matrix4(),player=[0,0],headPos=new T.Vector3(),palm=new T.Vector3();
  function update(t,dt,p,cast=[],phase='preparation',elapsed=t,season='spring',shift=null,available=true){
    const welcome=phase==='welcome',home=phase==='home',setup=!welcome&&!home;
    const nearTown=!p||p.z>-35;
    if(p){player[0]=p.x;player[1]=-p.z}
    let count=0;
    street.begin(t,p,phase,elapsed,season);
    balcony.visible=nearTown&&!home;
    if(balcony.visible){
      innkeeper.update(t,dt,{talk:setup&&elapsed<3.77});
      ropeArm.rotation.x-=setup?.65+.34*sin(6.4*Math.min(elapsed,3.85)):.2;
    }
    offering=false;
    for(const [i,person] of people.entries()){
      const {walker,actor,march,point,head,arm,elbow,hand,chest}=person;
      const {root}=actor;
      const [startX,startZ,endX,,height]=lanes[i];
      const side=Math.sign(startX);
      root.visible=nearTown&&(!home||i===0||i===2);
      if(!root.visible)continue;
      let x=startX,z=startZ,face=i===0?1.68:side*1.43,speed=0,talk=false,lift=0,carry=0,look=0;
      if(home){
        walker.update(dt,p?player:null);
        x=walker.x;z=-walker.y;face=walker.yaw;speed=walker.mode==='walk'?walker.v*.6:0;
      }else if(welcome){
        const e=elapsed-.12*(i%4);
        const u=(e-1.94)/Math.min(7.5,march.length/.99+.65);
        sampleInto(march,march.length*progress(u),point);
        x=point.x;z=-point.y;
        speed=.81*smoothstep(u,0,.13)*(1-smoothstep(u,.87,1));
        face=angle(face,Math.atan2(point.tx,-point.ty),smoothstep(e,1.32,2.48));
        face=angle(face,Math.atan2(8-x,-7-z),smoothstep(u,.84,1.06));
        look=smoothstep(e,.13,.78)*(1-.71*smoothstep(e,1.35,2.1))+.48*smoothstep(u,.89,1.1);
        lift=smoothstep(e,.4,1.1);
        carry=smoothstep(e,1.02,1.81);
      }else{
        // The flower runner turns from the cart to the last garland.
        if(i===0){
          talk=elapsed>.63&&elapsed<3.41;
          x-=.49*(1-smoothstep(elapsed,0,.82));
          speed=.46*(1-smoothstep(elapsed,.16,.88));
        }else talk=(i%3===1)&&elapsed<3.3;
      }
      // Step towards the curb when the player walks against the procession.
      // Never shift into a threshold or register a moving collision barrier.
      if(p){
        const proximity=1-smoothstep(Math.hypot(x-p.x,z-p.z),.32,1.42);
        const toward=p.x>=x?-1:1;
        x=side*T.MathUtils.clamp(side*(x+toward*.66*proximity),1.68,Math.max(Math.abs(startX),Math.abs(endX))+.35);
        if(Math.hypot(x-p.x,z-p.z)<.54){root.visible=false;continue}
      }
      root.position.set(x,.018,z);root.rotation.y=face;
      actor.update(t,dt,{speed,talk});
      head.rotation.x-=.49*look;
      if(season==='winter')chest.rotation.x+=.13;
      if(season==='summer')head.rotation.z-=.13*side;
      if(season==='autumn')head.rotation.y+=.21*sin(t*1.1+i);
      if(home){shade.setMatrixAt(count++,matrix.makeTranslation(x,.028,z));continue}
      // The elbow folds to the ear, then lowers. The ring travels with the
      // wrist rather than sliding along a second, independent animation.
      if(setup&&i!==0){
        // Hold the circlet at waist height, then bring it to the brow
        // just before the whale passes. Keep the florist's exchange.
        lift=1-smoothstep(elapsed,3.18+i*.065,4.61+i*.06);
        carry=lift;
        arm.rotation.x=lerp(arm.rotation.x,-.46,lift);
        elbow.rotation.x=lerp(elbow.rotation.x,-1.04,lift);
      }
      if(welcome){
        arm.rotation.x=lerp(arm.rotation.x,-1.83,lift)-.19*lift*(1-carry);
        arm.rotation.x=lerp(arm.rotation.x,-.27,carry);
        arm.rotation.z-=lift*(.21+.08*carry);
        elbow.rotation.x=lerp(elbow.rotation.x,-1.55,lift);
        elbow.rotation.x=lerp(elbow.rotation.x,-.85,carry);
      }
      head.getWorldPosition(headPos);hand.getWorldPosition(palm);
      headPos.y+=height*.115;
      if(i===0&&setup){
        offering=talk;
        const f=smoothstep(elapsed,.85,3.13);
        headPos.set(lerp(florist.x-.41,headPos.x,f),lerp(1.22,headPos.y,f)+.24*sin(PI*f),
          lerp(florist.z+.08,headPos.z,f));
      }
      headPos.lerp(palm,lift);
      headPos.y+=.105*sin(PI*lift)-.16*carry;
      street.crown(headPos.x,headPos.y,headPos.z,.194*height,1.32*carry,i%2?0xffa328:0xff7c9a);
      shade.setMatrixAt(count++,matrix.makeTranslation(x,.028,z));
    }
    street.end();
    // Give the procession first use of the lane, then place the workers
    // and draw their existing contact shadows at the animated feet.
    staged=shift;
    shift?.update(t,dt,p,people,available&&(home||welcome&&elapsed>=7.5));
    for(const n of cast){
      const {x,y,z}=shift?shift.feet(n):n.root.position;
      if(n.root.visible&&(!p||Math.abs(z-p.z)<31))shade.setMatrixAt(count++,matrix.makeTranslation(x,y+.035,z));
    }
    shade.count=count;
    shade.visible=count>0;
    shade.instanceMatrix.needsUpdate=true;
  }
  function contact(...feet){
    staged?.reset();staged=null;
    let count=0;
    for(const q of feet){
      if(!q)continue;
      const k=q.size||1;
      matrix.makeScale(k,1,k);matrix.setPosition(q.x,q.y+.039,q.z);
      shade.setMatrixAt(count++,matrix);
    }
    shade.count=count;shade.visible=count>0;shade.instanceMatrix.needsUpdate=true;
  }
  update(0,0);
  return {update,contact,get offering(){return offering},dispose(){
    people.forEach(({actor})=>actor.dispose());
    innkeeper.dispose();street.dispose();
    shade.removeFromParent();
    shade.geometry.dispose();shade.material.dispose();map.dispose();shade.dispose();
  }};
}
