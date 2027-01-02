// MIT · ai_assisted: true · human_reviewed: false
// One rose window has two witnesses: the rod's brass guide and the lake.
// Seconds from lifting the empty hook. The calf starts its pass at t=8.3.
import * as T from 'three';
const tau=Math.PI*2;
const {sin,cos}=Math;
const ramp=(x,a,b)=>T.MathUtils.smoothstep(x,a,b);
export const BREAK=1.81;
export const GLASS=BREAK+.53;
const arch={x:-8.65,y:11.17,z:3.7};
export const toWindow=p=>Math.atan2(p.x-arch.x,p.z-arch.z);
export const atPier=p=>Math.hypot(p.x-9,p.z-1)<=3.24;
export function seeingWindow(p,yaw,pitch){
  return atPier(p)&&cos(toWindow(p)-yaw)>cos(.4)&&pitch<=.26;
}
// A soft lift on the pier keeps the high window above the player and below
// the compass. Turning is entirely manual. Looking down disengages the lift.
export function windowLift(p,yaw,pitch){
  const aim=toWindow(p);
  const approach=ramp(cos(aim-yaw),.48,.94);
  const onPier=1-ramp(Math.hypot(p.x-9,p.z-1),2.5,6.2);
  // On the landing, tilt just enough to catch the upper window. Fade
  // the assist out when the player looks down, turns or reaches the pier.
  const landing=ramp(p.z,9,15)*ramp(cos(yaw),.8,.995);
  return (.29*approach*onPier+.144*landing)*(1-ramp(pitch,.25,.51));
}

// Executed within the existing S35 surface pass, after its clipped reflection.
// The oval lies on the water, never in screen space. Small waves shear the
// light into horizontal flecks. A moving crest then disperses it from right to left.
export const lakeLight=/* glsl */`
  if(uTrail>0. && cameraPosition.z>7.){
    // Shear along the sight line from the south landing. Keep the whole
    // glint in the channel to the right of the near lamp, even at low quality.
    vec2 ray=vWorld.xz-vec2(21.65,-13.05);
    vec2 q=vec2(ray.x+.65*ray.y,ray.y)/vec2(3.58,6.55);
    if(dot(q,q)<4.){
      float ripple=noiseW(vWorld.zx*vec2(4.,.93)+vec2(t*.67,t*.14));
      q.y+=(ripple-.5)*.19+n.x*.17;
      q.x+=n.z*.24;
      float rad=length(q);
      vec3 pane=texture2D(uRosette,.5+q*vec2(-.5,.5)).rgb;
      float flicker=.48+.93*smoothstep(.35,.77,ripple);
      c+=smoothstep(7.,14.,cameraPosition.z)*flicker*(
        pane*vec3(1.29,.87,.32)*(1.-smoothstep(.86,1.,rad))+
        vec3(.35,.112,.013)*exp(-1.25*rad*rad));
    }
  }
  if(uPass>=0.){
    vec2 spot = (vWorld.xz-vec2(17.65,1.12))/vec2(3.12,.93);
    if(max(abs(spot.x),abs(spot.y))<3.6) {
      float age=uPass-${BREAK};
      float swell=noiseW(vWorld.xz*vec2(9.,.9)-t*.71);
      spot.y += (swell-.5)*.28 + n.x*.19;
      spot.x += n.z*.38;
      float r=length(spot);
      float broken=smoothstep(-.17,.25,age+spot.y*.25);
      float lit=smoothstep(.04,.62,uPass)*(1.-smoothstep(3.2,4.8,age));
      float disc=1.-smoothstep(.79,1.06,r);
      float beads=smoothstep(.34,.89,swell)*disc;
      float halo=exp(-1.51*r*r);
      float edge=1.-smoothstep(.012,.052,abs(r-.89));
      float ring=pow(max(0.,cos(22.*(r-age*1.96))),8.);
      ring*=broken*exp(-3.*abs(r-age*1.4))*exp(-1.32*max(age,0.));
      c+=lit*(1.-broken)*(vec3(1.1,.43,.08)*halo+vec3(2.5,1.35,.22)*(disc*.55+beads*2.1+edge*.74));
      c+=lit*ring*vec3(3.4,1.88,.26);
    }
  }
`;

// Twelve leaded panes echo the hanging lamps around the ballroom's fan.
function rosette(){
  const image=document.createElement('canvas');image.width=image.height=384;
  const c=image.getContext('2d');c.translate(192,192);
  function circle(r,fill,y=0){c.beginPath();c.arc(0,y,r,0,tau);c.fillStyle=fill;c.fill()}
  circle(190,'#633a20');circle(185,'#ffda81');circle(179,'#613822');circle(174,'#195867');
  circle(157,'#85d8cf');circle(152,'#71411a');circle(145,'#e48529');
  for(let j=0;j<12;j++){
    c.rotate(tau/12);
    circle(8,'#fff1ad',-165);
    c.beginPath();c.moveTo(0,-138);c.bezierCurveTo(40,-105,25,-80,0,-45);
    c.bezierCurveTo(-25,-80,-40,-105,0,-138);c.lineWidth=6;c.strokeStyle='#6b3c23';c.stroke();
    c.fillStyle=j%2?'#ffe299':'#ffbb43';c.fill();
    c.beginPath();c.ellipse(0,-100,7.5,19,0,0,tau);c.fillStyle='#fff9d8';c.fill();
  }
  // The chipped top pane survives the reflection and the child's sketch.
  c.beginPath();c.moveTo(-23,-149);c.lineTo(0,-81);c.lineTo(23,-149);
  c.strokeStyle='#ffe6a7';c.lineWidth=5;c.stroke();c.fillStyle='#172b49';c.fill();
  circle(71,'#5c3023');circle(64,'#fcca55');circle(58,'#fff9dc');
  const tex=new T.CanvasTexture(image);tex.colorSpace=T.SRGBColorSpace;
  return tex;
}
function glass(group,map,r,x,y,z,side){
  const mount=new T.Group(),finish=new T.MeshBasicMaterial({map,toneMapped:false});
  group.add(mount);mount.position.set(x,y,z);mount.rotation.y=side*Math.PI/2;
  mount.add(new T.Mesh(new T.CircleGeometry(r,60),finish),
    new T.Mesh(new T.TorusGeometry(r,.046*r,6,64),
      new T.MeshStandardMaterial({color:0xf9be56,metalness:.48,roughness:.26})));
  return {mount,finish};
}

export function moonlight(group){
  const map=rosette();
  const window=glass(group,map,1.39,arch.x,arch.y,arch.z,1);
  const eye=glass(group,map,.211,11.75,1.135,-.423,-1);
  const clock={value:-1};
  const count=116,shape=new T.OctahedronGeometry(1);
  const seeds=new T.InstancedMesh(shape,new T.MeshBasicMaterial({toneMapped:false}),count);
  const o=new T.Object3D(),color=new T.Color();
  seeds.frustumCulled=false;seeds.visible=false;group.add(seeds);
  for(let j=0;j<count;j++)seeds.setColorAt(j,color.set([0xffdf63,0xfffac9,0xffb52b,0xfff3d2][j%4]));
  function sparks(age){
    for(let j=0;j<count;j++){
      const a=j*2.399963,r=Math.sqrt((j+.5)/count),k=(j*73%113)/113;
      const x=r*cos(a),z=r*sin(a);
      const life=age+.25*z-k*.1;
      const u=ramp(life,0,2.2+k*.84);
      const carry=j%4===0;
      const wind=carry?ramp(life,0,1.53):u*.24;
      const outward=Math.min(1,Math.max(0,life)*1.76);
      o.position.set(17.65+3.04*x+(k-.52)*2*outward,-.55+sin(Math.PI*u)*(.48+1.62*k),1.12+.88*z+(z*1.53-.82)*outward);
      if(carry)o.position.y+=sin(Math.PI*wind)*1.49;
      o.position.lerp(eye.mount.position,wind);
      const size=(.024+k*.034)*ramp(life,-.11,.12)*(1-ramp(u,.35,.97))*(1-ramp(wind,.77,1))*(1+.32*sin(14*life+j));
      o.scale.set(size*.75,size*1.55,size*.47);o.rotation.set(a+2*life,2*a+life,j+life*3);
      o.updateMatrix();seeds.setMatrixAt(j,o.matrix);
    }
    seeds.instanceMatrix.needsUpdate=true;
  }
  const guide={uRosette:{value:map},uTrail:{value:0}};
  return {clock,guide,update(led,vista,dt,t){
    guide.uTrail.value=led&&!(vista>0)?1:0;
    const previous=clock.value;
    if(!dt&&vista>0)return false;
    const elapsed=clock.value=led&&vista>0?7-vista+dt:-1;
    const age=elapsed-BREAK;
    const flash=ramp(age,.08,.58)*(1-ramp(age,2.35,4.75));
    window.mount.visible=eye.mount.visible=led;
    eye.finish.color.setScalar(.39+flash*(1.01+.22*sin(t*7)));
    window.finish.color.setScalar(.87+.12*sin(t*1.7)+flash*.17);
    seeds.visible=age>-.25&&age<3.35;
    if(seeds.visible)sparks(age);
    return dt>0&&previous>=0&&previous<GLASS&&elapsed>=GLASS;
  }};
}
