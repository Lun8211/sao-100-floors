// MIT · ai_assisted: true · human_reviewed: false
// One shared mesh for the two lined work gloves. Each moves as a single
// object so the raised piping follows the thumb in the low-peg close-up.
import * as T from 'three';

export function workGloves(group){
  const positions=[],colors=[],normals=[];
  const sphere=new T.SphereGeometry(1,10,7).toNonIndexed();
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.83});
  const xyz=new T.Vector3(),normal=new T.Vector3(),rot=new T.Euler();
  const cuff=0x773c28,hide=0xe09854,cream=0xffedbd;
  function pad(col,x,y,z,a,b,c,angle=0){
    const p=sphere.attributes.position,n=sphere.attributes.normal,tint=new T.Color(col);
    rot.set(angle,0,0);
    for(let i=0;i<p.count;i++){
      xyz.fromBufferAttribute(p,i).set(xyz.x*a,xyz.y*b,xyz.z*c).applyEuler(rot);
      normal.fromBufferAttribute(n,i).set(normal.x/a,normal.y/b,normal.z/c).normalize().applyEuler(rot);
      positions.push(x+xyz.x,y+xyz.y,z+xyz.z);
      normals.push(normal.x,normal.y,normal.z);colors.push(tint.r,tint.g,tint.b);
    }
  }
  pad(hide,0,-.183,0,.072,.168,.136);
  for(let i=0;i<4;i++){
    const z=(i-1.5)*.061;
    pad(i%2?0xe19554:0xf0ad6b,-.005,-.332,z,.039,[.102,.12,.113,.083][i],.037,.075*(i-1));
  }
  pad(hide,-.018,-.192,-.129,.053,.112,.049,.72);
  pad(cuff,0,-.075,0,.087,.071,.149);
  pad(cream,0,-.024,.003,.095,.045,.159);
  pad(0xf7c56e,-.081,-.092,0,.019,.029,.028);
  for(let i=-1;i<=1;i++)pad(cuff,-.066,-.224,i*.049,.008,.052,.006);
  sphere.dispose();
  const shape=new T.BufferGeometry();
  for(const [key,data] of [['position',positions],['normal',normals],['color',colors]])
    shape.setAttribute(key,new T.Float32BufferAttribute(data,3));
  const glove=new T.Mesh(shape,material),mate=glove.clone();
  glove.name='低排 · 沿縫推';mate.name='高排 · 戴手套';group.add(glove,mate);
  mate.position.set(7.78,2.62,-37.33);mate.rotation.set(-.36,Math.PI,0);
  return view=>{
    // High pocket, thumb on the seam, or caught against the peg.
    const [x,y,z,tilt]=view==='upper'?[7.43,2.64,-38.12,.09]:
      view==='low'?[7.47,1.89,-36.99,-.41]:
      view==='stuck'?[7.48,2.09,-37.48,.08]:
      [7.76,2.62,-37.52,.4];
    glove.position.set(x,y,z);glove.rotation.x=tilt;
  };
}
