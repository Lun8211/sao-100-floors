// ai_assisted: true · human_reviewed: false
// The cliff packs already use meshopt's spatial index order. Keep that
// order, LOD, winding and every vertex. Build bounds before GPU upload.
import * as THREE from 'three';

export function stoneRanges(geometry, lod, transform) {
  const positions=geometry.attributes.position.array, indices=geometry.index.array;
  const point=new THREE.Vector3(), boxes=[];
  const end=lod.start/4+lod.count;
  for(let start=lod.start/4;start<end;start+=3*128) {
    const stop=Math.min(start+3*128,end);
    const box=new THREE.Box3();
    for(let i=start;i<stop;i++) {
      const at=indices[i]*4;
      point.set(positions[at],positions[at+1],positions[at+2]);
      box.expandByPoint(point);
    }
    box.min.multiplyScalar(1/65535);
    box.max.multiplyScalar(1/65535);
    box.applyMatrix4(transform).expandByScalar(.15);
    boxes.push({box,start:start*4,count:stop-start});
  }
  return boxes;
}

// Adjacent visible runs share one indirect command. The shadow list still
// uses the original continuous range, even for casters behind the camera.
export function emitStoneRanges(boxes,frustum,list,ids,id) {
  let changed=false, previous=false;
  for (const b of boxes) {
    if(!frustum.intersectsBox(b.box)) { previous=false; continue; }
    if(previous) list.counts[list.n-1]+=b.count;
    else {
      const slot=list.n++;
      list.starts[slot]=b.start;
      list.counts[slot]=b.count;
      if(ids[slot]!==id) { ids[slot]=id; changed=true; }
    }
    list.tris+=b.count/3;
    previous=true;
  }
  return changed;
}
