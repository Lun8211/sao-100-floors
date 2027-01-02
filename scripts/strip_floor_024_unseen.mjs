// Takes the triangles out of a scenery file that nobody can ever see, whatever side one looks from: the inside of stones that were joined,
// the back of a beam on a wall. Nothing else changes: points, pictures and the visible triangles stay byte for byte.
//   node scripts/strip_floor_024_unseen.mjs            all files of PLAN, after their builders
//   node scripts/strip_floor_024_unseen.mjs --count    only says how many there are
// A triangle counts as unseen when from seven spots on it (both sides, if both are drawn) not one of 200 directions leads out of the model.
import { readFileSync, writeFileSync } from 'node:fs';
import * as T from '../docs/demos/floor-041/three.module.min.js';
import { createSolidGrid } from '../docs/demos/floor-024/solid-grid.js';

const folder = new URL('../docs/demos/floor-024/',import.meta.url);
export const PLAN = {
  'isle.glb':/^Ledge_[^-]*$/, 'isle_low.glb':/^Ledge_[^-]*$/,
  'town.glb':/^(house-\w+|inn|hall|boat-shed|market-hall|stall|gauge-tower)$/, 'props.glb':/^(Stall|Bell)$/, 'props_low.glb':/^(Stall|Bell)$/
};
const wide = {SCALAR:1,VEC3:3}, kinds = {5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array};
const ways = Array.from({length:200},(_,i) => { const y = 1-(2*i+1)/200, r = Math.sqrt(1-y*y), a = i*2.39996; return [Math.cos(a)*r,y,Math.sin(a)*r]; })
  .map((d,i) => [(i*77)%200,d]).sort((a,b) => a[0]-b[0]).map(([,d]) => d);
const spots = [[1,1,1],[8,1,1],[1,8,1],[1,1,8],[4,4,1],[1,4,4],[4,1,4]].map(w => w.map(v => v/(w[0]+w[1]+w[2])));

/** For every triangle whether it can be seen. `points` are flat numbers, in any unit. */
export function seen(points, index, both) {
  const box = new T.Box3().setFromArray(points), size = box.getSize(new T.Vector3()).length(), at = Float32Array.from(points,v => v*20/size);
  const geometry = new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(at,3)).setIndex(new T.BufferAttribute(index,1));
  const {cast} = createSolidGrid([new T.Mesh(geometry,new T.MeshBasicMaterial({side:T.DoubleSide}))],.7);
  const corner = [0,1,2].map(() => new T.Vector3()), n = new T.Vector3(), edge = new T.Vector3();
  return Array.from({length:index.length/3},(_,t) => {
    corner.forEach((v,k) => v.fromArray(at,index[t*3+k]*3));
    n.copy(corner[1]).sub(corner[0]).cross(edge.copy(corner[2]).sub(corner[0])).normalize();
    if (!(n.lengthSq() > .5)) return true;
    return spots.some(w => {
      const p = ['x','y','z'].map(axis => corner.reduce((sum,v,k) => sum+v[axis]*w[k],0));
      return (both ? [1,-1] : [1]).some(side => {
        const from = p.map((v,k) => v+n.getComponent(k)*side*.002);
        return ways.some(d => (d[0]*n.x+d[1]*n.y+d[2]*n.z)*side > .02 && cast(...from,...d,40) === Infinity);
      });
    });
  });
}

function strip(name, wanted, count) {
  const url = new URL(name,folder), file = readFileSync(url), size = file.readUInt32LE(12), json = JSON.parse(file.subarray(20,20+size)), body = file.subarray(28+size);
  const place = i => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], Kind = kinds[a.componentType]; return {a,Kind,at:(v.byteOffset ?? 0)+(a.byteOffset ?? 0),step:v.byteStride ?? Kind.BYTES_PER_ELEMENT*wide[a.type]}; };
  const read = i => {
    const {a,Kind,at,step} = place(i), n = wide[a.type], out = new Kind(a.count*n), one = Kind.BYTES_PER_ELEMENT*n;
    for (let k=0;k<a.count;k++) out.set(new Kind(new Uint8Array(body.subarray(at+k*step,at+k*step+one)).buffer),k*n);
    return out;
  };
  for (const {name:node,mesh} of json.nodes) {
    if (mesh === undefined || !wanted.test(node)) continue;
    for (const p of json.meshes[mesh].primitives) {
      const index = read(p.indices), shown = seen(read(p.attributes.POSITION),index,json.materials?.[p.material]?.doubleSided), kept = index.filter((_,i) => shown[Math.floor(i/3)]);
      console.log(`${name} ${node}: ${index.length/3} -> ${kept.length/3}`);
      const {a,at} = place(p.indices);
      // The numbers that are left move up; the bytes behind them are no longer pointed at.
      Buffer.from(kept.buffer).copy(body,at);
      a.count = kept.length;
    }
  }
  if (count) return;
  const text = Buffer.from(JSON.stringify(json)), head = Buffer.concat([text,Buffer.alloc(-text.length & 3,32)]), start = Buffer.from(file.subarray(0,20));
  start.writeUInt32LE(28+head.length+body.length,8);
  start.writeUInt32LE(head.length,12);
  writeFileSync(url,Buffer.concat([start,head,file.subarray(20+size,28+size),body]));
}

if (process.argv[1]?.endsWith('strip_floor_024_unseen.mjs')) {
  const names = process.argv.slice(2).filter(a => !a.startsWith('--'));
  for (const [name,wanted] of Object.entries(PLAN)) if (!names.length || names.includes(name)) strip(name,wanted,process.argv.includes('--count'));
}
