// ai_assisted: true · human_reviewed: false
// Static ambient occlusion at the foot of walls, posts and props. A single
// 64 KiB tile moves on a 16 m grid. Texel centres stay fixed in world space.
export const resolution = 256;
export const span = 128;
const step = span / resolution;

export function groundContact(data, cx, cz, colliders, height) {
  data.fill(0);
  const left = cx-span/2+step/2, top = cz-span/2+step/2;
  for (const c of colliders) {
    const x2 = c.x2 ?? c.x, z2 = c.z2 ?? c.z;
    const dx = x2-c.x, dz = z2-c.z, len2 = dx*dx+dz*dz;
    const base = height((x2+c.x)/2,(z2+c.z)/2);
    if (c.y0 > base+.26 || c.y1 < base+.12 || c.y1-c.y0 < .25) continue;
    const radius = Math.min(4,c.r), rise = Math.min(1,(c.y1-c.y0)/4);
    const soft = .56+rise*.92, extent = radius+soft;
    const x0 = Math.max(0,Math.ceil((Math.min(c.x,x2)-extent-left)/step));
    const x1 = Math.min(resolution-1,Math.floor((Math.max(c.x,x2)+extent-left)/step));
    const z0 = Math.max(0,Math.ceil((Math.min(c.z,z2)-extent-top)/step));
    const z1 = Math.min(resolution-1,Math.floor((Math.max(c.z,z2)+extent-top)/step));
    for (let j=z0; j<=z1; j++) for (let i=x0; i<=x1; i++) {
      const x = left+i*step-c.x, z = top+j*step-c.z;
      const t = len2 ? Math.max(0,Math.min(1,(x*dx+z*dz)/len2)) : 0;
      const d = Math.sqrt((x-t*dx)**2+(z-t*dz)**2);
      const s = Math.min(1, Math.max(0,(extent-d)/soft));
      // Overlapping collision primitives should never compound into solid black.
      const k = j*resolution+i;
      data[k] = Math.max(data[k],(94+rise*77)*s*s*(3-2*s));
    }
  }
}
