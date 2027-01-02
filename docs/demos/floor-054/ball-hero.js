// MIT · ai_assisted: true · human_reviewed: true
// Ballroom adapter for the V4 portrait. The model keeps its own asset credits.
import * as T from 'three';
import {swordsmanSource} from './swordsman.js';

const hair=new Set(['hair-cap','fringe','crown','nape']);
const scale=1.05, eyeLevel=1.530;

// Work from the unposed V4 mesh, leaving the street rig and its atlas intact.
// Only the ballroom skeleton animates the result. The neck belongs to the suit.
export function createGuestHead({head,eyes,mouth}){
  const source=swordsmanSource();
  if(!source)return null;
  const {body,parts}=source, g=body.geometry;
  const {position:p,normal,color,uv}=g.attributes;
  if(!g.index||!p||!normal||!color||!uv||!body.material.map||!Array.isArray(parts))return null;
  const remap=new Int32Array(p.count).fill(-1), vertices=[],joints=[],indices=[];
  let first=0;
  for(const [part,count] of parts){
    const end=first+count;
    if(end>p.count)return null;
    // V4 has two skin surfaces, the face and the throat. The "eyes" group
    // also contains ears, brows, the nose and two short lip contours.
    if(hair.has(part)||part==='iris'||part==='eyes'||(part==='skin'&&p.getY(first)>1.4)){
      for(let i=first;i<end;i++){
        const lip=part==='eyes'&&p.getY(i)<1.48&&p.getZ(i)>.07;
        const joint=part==='iris'?eyes:lip?mouth:head;
        remap[i]=vertices.length;
        vertices.push(i);
        joints.push(joint.index,0,0,0);
      }
    }
    first=end;
  }
  if(first!==p.count||!vertices.length)return null;
  for(let i=0;i<g.index.count;i+=3){
    const a=remap[g.index.getX(i)],b=remap[g.index.getX(i+1)],c=remap[g.index.getX(i+2)];
    if(a>=0&&b>=0&&c>=0)indices.push(a,b,c);
  }
  if(!indices.length)return null;

  const geometry=new T.BufferGeometry(), n=vertices.length;
  for(const [key,attr] of Object.entries({position:p,normal,color,uv})){
    const copy=new T.BufferAttribute(new Float32Array(n*attr.itemSize),attr.itemSize);
    for(let i=0;i<n;i++)copy.copyAt(i,attr,vertices[i]);
    geometry.setAttribute(key,copy);
  }
  const weights=new Float32Array(4*n);
  for(let i=0;i<n;i++)weights[i*4]=1;
  geometry.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  geometry.setIndex(indices);
  // Seat the hair below the passing wreath. Set both expression pivots
  // before the costume captures the inverse bind matrices.
  eyes.position.y-=.014;
  const pivot=eyes.getWorldPosition(new T.Vector3()).y;
  geometry.scale(scale,scale,scale);
  geometry.translate(0,pivot-eyeLevel*scale,.008);
  mouth.position.y=eyes.position.y+(1.466-eyeLevel)*scale;

  // This renderer lasts one visit. Its disposal must not affect the street.
  const material=body.material.clone();
  material.map=body.material.map.clone();
  const mesh=new T.SkinnedMesh(geometry,material);
  mesh.name='SwordsmanV4_BallHead';
  mesh.boundingSphere=new T.Sphere(new T.Vector3(0,1.56,0),.85);
  mesh.castShadow=mesh.receiveShadow=true;
  return mesh;
}
