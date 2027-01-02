// ai_assisted: true · human_reviewed: false
// One rule for both the practice arch and the duel. The lane is in world space.
// Saving only a start point prevents a step taken before the call from counting.
import * as T from 'three';
export function yielded(start,p){
  return Math.abs(p.x)>=1.55 && Math.abs(p.x-start.x)>=1.15 && p.z-start.z>=.95;
}
export const laneBlocked=p=>Math.abs(p.x)<1.15;
// The two crossings have the same length in time. A coloured rail alone used
// to turn green at the *start* of the dash while the centre was still unsafe.
export const PASS_TIME=.65;
export function crossing(group,start=-47.7,name='',west=false){
  const width=west?.62:1.15;
  const geo=new T.BufferGeometry();
  // Keep both sides, the moving tips, and the stop / return marks in one draw.
  const points=new T.BufferAttribute(new Float32Array(32*6*3),3);
  geo.setAttribute('position',points);
  const mat=new T.MeshBasicMaterial({side:T.DoubleSide,toneMapped:false});
  const rail=new T.Mesh(geo,mat);
  rail.name=name;rail.visible=false;rail.frustumCulled=false;
  if(west){rail.rotation.y=Math.PI/2;rail.position.set(start,.109,-10)}
  else rail.position.set(0,.11,start);
  group.add(rail);
  let length=4.14,i=0;
  function line(x,z,u,v,r=.052){
    const w=r/Math.hypot(u-x,v-z),a=(v-z)*w,b=(x-u)*w;
    points.setXYZ(i++,x-a,0,z-b);points.setXYZ(i++,x+a,0,z+b);points.setXYZ(i++,u+a,0,v+b);
    points.setXYZ(i++,u+a,0,v+b);points.setXYZ(i++,u-a,0,v-b);points.setXYZ(i++,x-a,0,z-b);
  }
  function paint(state,color){
    rail.visible=true;rail.userData.signal=state;mat.color.setHex(color);
    points.needsUpdate=true;geo.setDrawRange(0,i);i=0;
  }
  function borders(){
    const d=length/(west?12:8);
    for(const s of [-1,1])for(let j=0;j<(west?12:8);j++)
      line(s*width,j*d,s*width,(j+.67)*d);
  }
  return {
    show(end){
      length=Math.max(1,end-start);borders();paint('yield',0xffbe58);
    },
    through(progress){
      borders();
      const z=(length-.52)*(1-Math.min(1,Math.max(0,progress)));
      for(const s of [-1,1]){
        line(s*width,z,s*(width-.46),z+.45,.09);
        line(s*width,z,s*(width+.46),z+.45,.09);
      }
      paint('passing',0xffdc84);
    },
    brake(){
      borders();
      for(const n of [.27,.73])for(const s of [-1,1])
        line(-.46,n*length-s*.46,.46,n*length+s*.46,.105);
      paint('stop',0xff7147);
    },
    clear(){
      for(const n of [.32,.72])for(const s of [-1,1])for(const k of [0,.51]){
        const x=(.38+k)*s,z=n*length;
        line(x+s*.43,z-.39,x,z,.093);line(x,z,x+s*.43,z+.39,.093);
      }
      paint('return',0x70ffdf);
    },
    hide(){rail.visible=false;rail.userData.signal=null},
    dispose(){geo.dispose();mat.dispose();rail.removeFromParent()}
  };
}
export function stepLength(x,side){
  // Even from the far edge of the ring the last arrow must clear the lane.
  return Math.max(2.27,1.8-x*side);
}
export function createFootwork(group){
  const root=new T.Group();
  group.add(root);
  const material=new T.MeshBasicMaterial({color:0xffdf82,transparent:true,opacity:.85,
    depthWrite:false,side:T.DoubleSide,toneMapped:false});
  const ring=new T.Mesh(new T.RingGeometry(1.26,1.43,48),material);
  ring.rotation.x=-Math.PI/2;
  root.add(ring);
  // Paired chevrons trace the two diagonals. They appear only after the reply.
  const marks=new T.BufferGeometry();
  const points=new T.BufferAttribute(new Float32Array(36*3),3);
  marks.setAttribute('position',points);
  function trace(origin){
    let i=0;
    for(const side of [-1,1])for(const fraction of [.5,.75,1]){
      const d=stepLength(origin,side)*fraction;
      for(const [u,v] of [[0,0],[-.73,0],[-.22,-.22],[0,0],[-.22,-.22],[0,-.7]]){
        points.setXYZ(i++,side*(d+u),0,d*.84+v);
      }
    }
    points.needsUpdate=true;
    marks.setDrawRange(0,i);marks.computeBoundingSphere();
  }
  const arrows=new T.Mesh(marks,material);
  root.add(arrows);
  root.visible=false;
  return {
    show(x,z,active){
      root.position.set(x,.119,z);root.visible=true;ring.visible=!active;arrows.visible=active;
      if(active)trace(x);
      material.color.set(active?0x78ffed:0xffdc76);
    },
    south(x,z){
      root.position.set(x,.119,z);root.visible=true;ring.visible=false;arrows.visible=true;
      let i=0;
      for(const d of [.69,1.26,1.83])for(const s of [-1,1]){
        for(const [a,b] of [[0,0],[.52,-.43],[.52,-.68],[0,0],[.52,-.68],[0,-.25]])
          points.setXYZ(i++,s*a,0,d+b);
      }
      points.needsUpdate=true;marks.setDrawRange(0,i);marks.computeBoundingSphere();
      material.color.set(0x78ffed);
    },
    hide(){root.visible=false},
    dispose(){ring.geometry.dispose();marks.dispose();material.dispose();root.removeFromParent()}
  };
}
