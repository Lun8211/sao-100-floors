// ai_assisted: true · human_reviewed: false
// The heightfield is deliberately excavated under scene GLBs. A height
// query cannot describe both the floor and the overhang of a sea cave.
import { KIT_INDEX as L } from './kit-layers.js';

const cell = v => Math.floor(v / 8);
const address = (i, j, k) => (i * 1024 + j) * 1024 + k;
const rock = layer => layer === L.cliff_pale || layer === L.cliff_dark || layer === L.salt_rock ||
  layer === L.grass_turf || layer === L.dirt_path; // cliff caps in the plaza and saltworks

// Called before KitLibrary releases its upload buffers. Retain only the
// nearest available rock LOD (including lite), in scene-local coordinates.
// Buckets store indexed triangles, never references to the render buffers.
export function sceneCliffs(lib, [x, , z, yaw]) {
  const { attributes, index } = lib.geometry;
  const P = attributes.position.array, K = attributes.aKit.array, I = index.array;
  const cells = new Map(), points = [];
  const used = new Uint32Array(P.length / 4);
  let faces = 0, radius = 0;
  for (const model of lib.models.values()) for (const [name, part] of Object.entries(model)) {
    if (!name.startsWith('kit')) continue;
    const lod = part.lods.find(Boolean);
    if (!lod) continue;
    const scale = part.sc / 65535;
    function point(id) {
      if (used[id]) return used[id] - 1;
      const v = points.length;
      used[id] = v + 1;
      for (let k = 0; k < 3; k++) points.push(part.off[k] + P[id * 4 + k] * scale);
      radius = Math.max(radius, Math.abs(points[v]), Math.abs(points[v+2]));
      return v;
    }
    const start = lod.start / I.BYTES_PER_ELEMENT;
    for (let q = start; q < start + lod.count; q += 3) {
      if (!rock(K[4 * I[q]])) continue;
      const a = point(I[q]), b = point(I[q+1]), c = point(I[q+2]);
      const x0 = cell(Math.min(points[a], points[b], points[c]));
      const x1 = cell(Math.max(points[a], points[b], points[c]));
      const y0 = cell(Math.min(points[a+1], points[b+1], points[c+1]));
      const y1 = cell(Math.max(points[a+1], points[b+1], points[c+1]));
      const z0 = cell(Math.min(points[a+2], points[b+2], points[c+2]));
      const z1 = cell(Math.max(points[a+2], points[b+2], points[c+2]));
      for (let i=x0; i<=x1; i++) for (let j=y0; j<=y1; j++) for (let k=z0; k<=z1; k++) {
        const id = address(i,j,k);
        let bucket = cells.get(id);
        if (!bucket) cells.set(id, bucket = []);
        bucket.push(a,b,c);
      }
      faces++;
    }
  }
  // Bucket-local base offsets let dense sections use 16-bit indices without
  // splitting large cliffs. Vertices exactly match the decoded mesh.
  const p = Float32Array.from(points);
  let bytes = p.byteLength;
  for (const [key, ids] of cells) {
    let base = Infinity, last = 0;
    for (const id of ids) { base = Math.min(id, base); last = Math.max(id, last); }
    const Type = last - base <= 65535 ? Uint16Array : Uint32Array;
    const indices = new Type(ids.length);
    for (let i = 0; i < ids.length; i++) indices[i] = ids[i] - base;
    bytes += indices.byteLength;
    cells.set(key, {base, indices});
  }
  return { x, z, cs: Math.cos(yaw), sn: Math.sin(yaw), cells, p, bytes, faces, radius };
}

// Transform the ray once, not the triangles. Both sides block the boom:
// the open back of a cliff must not become an entrance into the mesh.
export function castSceneCliffs(shell, from, dir, far) {
  const { x, z, cs, sn, cells, p } = shell;
  if (Math.max(Math.abs(from.x-x), Math.abs(from.z-z)) > shell.radius * Math.SQRT2 + far) return Infinity;
  const ox = (from.x-x)*cs - (from.z-z)*sn, oy = from.y, oz = (from.x-x)*sn + (from.z-z)*cs;
  const dx = dir.x*cs - dir.z*sn, dy = dir.y, dz = dir.x*sn + dir.z*cs;
  const ex = ox + dx*far, ey = oy + dy*far, ez = oz + dz*far;
  let best = far;
  for (let i=cell(Math.min(ox,ex)); i<=cell(Math.max(ox,ex)); i++)
    for (let j=cell(Math.min(oy,ey)); j<=cell(Math.max(oy,ey)); j++)
      for (let k=cell(Math.min(oz,ez)); k<=cell(Math.max(oz,ez)); k++) {
        const bucket = cells.get(address(i,j,k));
        if (!bucket) continue;
        const {indices, base} = bucket;
        for (let q=0; q<indices.length; q+=3) {
          const a=base+indices[q], b=base+indices[q+1], c=base+indices[q+2];
          const ax=p[a], ay=p[a+1], az=p[a+2];
          const ux=p[b]-ax, uy=p[b+1]-ay, uz=p[b+2]-az;
          const vx=p[c]-ax, vy=p[c+1]-ay, vz=p[c+2]-az;
          const hx=dy*vz-dz*vy, hy=dz*vx-dx*vz, hz=dx*vy-dy*vx;
          const det=ux*hx+uy*hy+uz*hz;
          if (Math.abs(det)<1e-9) continue;
          const sx=ox-ax, sy=oy-ay, sz=oz-az;
          const u=(sx*hx+sy*hy+sz*hz)/det;
          if (u<0 || u>1) continue;
          const rx=sy*uz-sz*uy, ry=sz*ux-sx*uz, rz=sx*uy-sy*ux;
          const v=(dx*rx+dy*ry+dz*rz)/det;
          if (v<0 || u+v>1) continue;
          const t=(vx*rx+vy*ry+vz*rz)/det;
          if (t>0 && t<best) best=t;
        }
      }
  return best<far ? best : Infinity;
}

// A hit may be closer than the spring's minimum length or the camera shake.
// Keep the final eye clear without flipping the view or the spring's pivot.
// A very tight crevice may not fit the full margin on both sides.
export function guardEye(eye,pivot,cast,dir) {
  dir.copy(eye).sub(pivot);
  const distance=dir.length();
  if(distance<1e-6) return;
  dir.multiplyScalar(1/distance);
  const margin=.16;
  const hit=cast(pivot,dir,distance+margin);
  if(!(hit<distance+margin)) return;
  if(hit>=margin) {
    eye.copy(pivot).addScaledVector(dir,hit-margin);
    return;
  }
  // The lens looks back towards the pivot. Slide along that same line
  // past it, checking the other wall before using any of the free space.
  dir.negate();
  const reverse=cast(pivot,dir,margin*2);
  const travel=Math.min(margin-hit,Math.max(0,(reverse-hit)*.5));
  eye.copy(pivot).addScaledVector(dir,travel);
}
