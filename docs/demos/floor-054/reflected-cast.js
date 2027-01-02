// MIT · ai_assisted: true · human_reviewed: true
import * as T from 'three';

// Cluster in actors.js bind space, with separate cells for each dominant
// joint. Keep an actual vertex nearest the cell centre so its position,
// garment colour and skin weights still describe the same point.
function simplify(geometry, step) {
  const {position:p,skinIndex:j,skinWeight:w}=geometry.attributes;
  const cells=new Map(), source=[], distance=[], remap=new Uint32Array(p.count);
  for(let i=0;i<p.count;i++){
    // Stitched weights follow garment declaration order, not strength.
    let slot=0;
    for(let k=1;k<4;k++)if(w.getComponent(i,k)>w.getComponent(i,slot))slot=k;
    const joint=j.getComponent(i,slot);
    const x=p.getX(i)/step,y=p.getY(i)/step,z=p.getZ(i)/step;
    const u=Math.floor(x),v=Math.floor(y),t=Math.floor(z);
    // A F054 body spans fewer than 64 cells on every axis.
    const key=((joint*64+u)*64+v)*64+t;
    const d=(x-u-.5)**2+(y-v-.5)**2+(z-t-.5)**2;
    let id=cells.get(key);
    if(id===undefined){
      id=cells.size;
      cells.set(key,id);
    }
    if(distance[id]===undefined||d<distance[id]){
      source[id]=i;distance[id]=d;
    }
    remap[i]=id;
  }

  return {source,remap};
}

function compactFaces(indices,p,source,remap,base){
  const faces=[],seen=new Set(),n=source.length;
  const origin=new T.Vector3(),ab=new T.Vector3(),ac=new T.Vector3();
  for(let i=0;i<indices.length;i+=3){
    const a=remap[indices[i]],b=remap[indices[i+1]],c=remap[indices[i+2]];
    if(a===b||b===c||c===a)continue;
    // Double-sided, so opposite windings also collapse to a single face.
    const lo=Math.min(a,b,c),hi=Math.max(a,b,c);
    const key=(lo*n+hi)*n+(a+b+c-lo-hi);
    if(seen.has(key))continue;
    seen.add(key);
    origin.fromBufferAttribute(p,source[a]);
    ab.fromBufferAttribute(p,source[b]).sub(origin);
    ac.fromBufferAttribute(p,source[c]).sub(origin);
    if(ab.cross(ac).lengthSq()<1e-16)continue;
    faces.push(base+a,base+b,base+c);
  }
  return faces;
}

// Build after the street cast has spawned. The main scene updates matrixWorld
// before the mirror pass. Only the packed GPU palette belongs to this mesh.
export function reflectedCast(scene,group){
  const actors=[],bones=[],inverses=[],positions=[],colors=[],joints=[],weights=[];
  let count=0;
  const roots=scene.children.filter(o=>o.name==='f054-hero')
    .concat(group.children.filter(o=>o.name.startsWith('f054-')));
  for(const root of roots){
    // The native body, then the stitched skin and shield of a restyled actor
    // with their painted tone. `update` leaves out whichever is hidden.
    const native=root.children.find(o=>o.name==='SwordsmanV4')??
      root.children.find(o=>o.isSkinnedMesh),first=bones.length;
    if(!native)continue;
    bones.push(...native.skeleton.bones);
    inverses.push(...native.skeleton.boneInverses);
    for(const body of root.children.filter(o=>o.isSkinnedMesh&&(o===native||o.name==='SwordsmanV4_Back'||o.geometry.attributes.tone))){
      const {position,skinIndex,skinWeight,tone}=body.geometry.attributes,color=tone??body.geometry.attributes.color;
      const base=positions.length/3;
      const {source,remap}=simplify(body.geometry,root.name==='f054-hero'?.056:.105);
      // Equipping the V4 laurel swaps the sword mount's index. Compact
      // both cuts against the same vertices, even if we start crowned.
      const compact=index=>compactFaces(index.array,position,source,remap,base);
      const options=body.userData.mirrorIndices;
      const variants=options&&new Map(options.map(index=>[index,compact(index)]));
      const faces=variants?.get(body.geometry.index)??compact(body.geometry.index);
      for(const i of source){
        positions.push(position.getX(i),position.getY(i),position.getZ(i));
        colors.push(color.getX(i),color.getY(i),color.getZ(i));
        // The mirror already has four slots. Preserve the original blend.
        for(let k=0;k<4;k++){
          joints.push(first+skinIndex.getComponent(i,k));
          weights.push(skinWeight.getComponent(i,k));
        }
      }
      actors.push({root,body,faces,variants,source,base,color,version:color.version});
      count+=variants?Math.max(...Array.from(variants.values(),v=>v.length)):faces.length;
    }
    // The V4 wreath is a rigid child of Head, not a skinned body. Convert
    // its local matrix to bind space once, retaining the tiny petal faces
    // that would collapse in the body grid. No extra draw call or bones.
    if(native.name!=='SwordsmanV4')continue;
    const head=native.skeleton.getBoneByName('Head');
    const wreath=head?.children.find(o=>o.name==='V4_Laurel');
    if(!wreath)continue;
    const joint=first+native.skeleton.bones.indexOf(head);
    const bind=inverses[joint].clone().invert().multiply(wreath.matrix);
    const {position,color}=wreath.geometry.attributes,p=new T.Vector3();
    const base=positions.length/3,faces=[];
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(bind);
      positions.push(p.x,p.y,p.z);
      colors.push(0,0,0); // Filled by update(), including pre-equipped flowers.
      joints.push(joint,0,0,0);
      weights.push(1,0,0,0);
      faces.push(base+i);
    }
    actors.push({root,body:wreath,faces,base,color});
    count+=faces.length;
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(joints,4));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  geometry.setIndex(new T.Uint16BufferAttribute(count,1));
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const mesh=new T.SkinnedMesh(geometry,material);
  mesh.name='f054-reflected-cast';
  mesh.frustumCulled=false;
  mesh.bind(new T.Skeleton(bones,inverses),new T.Matrix4());

  const dayG=.94,dayB=.91;
  function update(night=0){
    material.color.setRGB(1-.56*night,dayG-.46*night,dayB-.29*night);
    let dirty=false;
    for(const actor of actors){
      const {root,body,color,source,base}=actor;
      const visible=root.visible&&body.visible&&root.parent?.visible;
      if(actor.visible!==visible){actor.visible=visible;dirty=true}
      if(actor.variants){
        const faces=actor.variants.get(body.geometry.index);
        if(faces!==actor.faces){actor.faces=faces;dirty=true}
      }
      // Recolour the wreath only on an equipment change.
      if(color.version!==actor.version){
        const dest=geometry.attributes.color;
        if(source){
          for(let i=0;i<source.length;i++)dest.copyAt(base+i,color,source[i]);
        }else{
          // Neutralise the warm daytime tint for the colour-coded petals.
          // Preserve RGB ratios without clipping. Night still dims the cast.
          for(let i=0;i<color.count;i++)dest.setXYZ(base+i,
            color.getX(i)*dayB,color.getY(i)*dayB/dayG,color.getZ(i));
        }
        dest.needsUpdate=true;
        actor.version=color.version;
      }
    }
    if(!dirty)return;
    let end=0;
    for(const {visible,faces} of actors)if(visible){
      geometry.index.array.set(faces,end);
      end+=faces.length;
    }
    geometry.index.needsUpdate=true;
    geometry.setDrawRange(0,end);
    mesh.visible=end>0;
  }
  update();
  function dispose(){
    mesh.removeFromParent();
    mesh.skeleton.dispose();
    geometry.dispose();
    material.dispose();
  }
  return {mesh,update,dispose};
}
