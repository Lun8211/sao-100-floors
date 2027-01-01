// ai_assisted: true · human_reviewed: false
import { KIT_INDEX as K } from './kit-layers.js';

// The baked kits share materials, not dimensions. Work in the actual plane of
// each face: the same joints fit a sloped roof timber and a vertical pier.
// Ignore non-rectangular faces, far LODs and panels too small to hold hardware.
export function joinery(item, views, mesh) {
  const [P, N, , , Kinds, I] = views;
  const { v0, sc, i0, ni } = item;
  const point = i => [0,1,2].map(k => item.off[k]+P[4*i+k]*sc/65535);
  const minus = (a,b) => a.map((x,k) => x-b[k]);
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const pairs = new Map();
  let count = 0;
  for (let j=i0; j<i0+ni && count<96; j+=3) {
    const a = v0+I[j], layer = Kinds[4*a];
    const glass = layer===K.window_leaded || layer===K.stained_glass;
    const iron = layer===K.iron_plate || layer===K.iron_forged || layer===K.bronze;
    const block = layer===K.ashlar || layer===K.ashlar_dark || layer===K.dressed_stone;
    const plank = layer===K.planks_deck || layer===K.wood_light || layer===K.boat_paint;
    if (!glass && !iron && !block && !plank && layer!==K.timber_dark && layer!==K.wood_weathered) continue;
    if (Math.abs(N[4*a+1])>77) continue;
    const ids = [a,v0+I[j+1],v0+I[j+2]];
    const corners = ids.map(point);
    for (let k=0;k<3;k++) {
      const b = (k+1)%3, c = (k+2)%3;
      const o = corners[k], u = minus(corners[b],o), v = minus(corners[c],o);
      const w = Math.hypot(...u), h = Math.hypot(...v);
      if (Math.abs(dot(u,v)) > 0.012*w*h || Math.min(w,h)<0.115 || Math.max(w,h)>9) continue;
      const key = Math.min(ids[b],ids[c])*item.nv+Math.max(ids[b],ids[c]);
      const other = pairs.get(key);
      if (!other) { pairs.set(key,o); break; }
      if (o.some((x,i)=> Math.abs(x+u[i]+v[i]-other[i])>0.009)) break;
      const n = [0,1,2].map(i => N[a*4+i]/127);
      const at = (x,y,z) => o.map((q,i)=>q+x*u[i]/w+y*v[i]/h+z*n[i]);
      // Keep codec bounds and LOD culling valid even at the edge of a kit.
      if ([o,corners[b],corners[c],other].some(p => p.some((q,i) => {
        const local = q + n[i]*0.034 - item.off[i];
        return local<0 || local>item.ext[i]*sc/65535;
      }))) break;
      if (block && Math.min(w,h)>.53 && Math.max(w,h)<3.7) {
        // Pitched border around a recessed field of dressed stone.
        for (let i=0;i<4;i++) {
          const corner = (k,d,z) => at((k+1)%4<2 ? d : w-d,k%4<2 ? d : h-d,z);
          const row = (a,b,y,z) => mesh.face(layer,corner(i,a,y),corner(i+1,a,y),
            corner(i+1,b,z),corner(i,b,z));
          row(.018,.05,0,.027);
          row(.05,.084,.027,0);
        }
      } else if (glass && Math.min(w,h)>0.38 && Math.max(w,h)<4.5) {
        // Relief leading with a raised centre and polished bevel.
        const lead = (horizontal,length) => {
          const p = (s,d,z) => horizontal ? at(s,d+h/2,z) : at(d+w/2,s,z);
          for (const sign of [-1,1]) {
            const lo = p(0,0,0.033), hi = p(length,0,0.033);
            const row = [lo,hi,p(length,sign*0.022,0.001),p(0,sign*0.022,0.001)];
            if ((sign>0)!==horizontal) row.reverse();
            mesh.face(K.bronze,...row);
          }
        };
        lead(true,w); lead(false,h);
        // Diamond tracery with an inner bevel. Use the window plane even on
        // tilted or mirrored facades, with a gap for the existing crossbars.
        const gem = (i,s,d) => at(w*(.5+.31*s*Math.cos(i*Math.PI/2)),
          h*(.5+.31*s*Math.sin(i*Math.PI/2)),d);
        for (let j=0;j<4;j++) {
          mesh.face(K.bronze,gem(j,1,.004),gem(j+1,1,.004),gem(j+1,.94,.025),gem(j,.94,.025));
          mesh.face(K.iron_forged,gem(j,.94,.025),gem(j+1,.94,.025),gem(j+1,.87,.006),gem(j,.87,.006));
        }
      } else if (!glass && !block && Math.min(w,h)<0.66 && Math.max(w,h)>0.85) {
        const radius = Math.min(0.038,0.17*Math.min(w,h));
        for (const end of [0.12,0.88]) {
          const x = w>h ? end*w : w/2, y = w>h ? h/2 : end*h;
          const ring = (k,s,z) => at(x+Math.cos(k*Math.PI/3)*radius*s,y+Math.sin(k*Math.PI/3)*radius*s,z);
          for (let k=0;k<6;k++) {
            const metal = iron ? K.bronze : K.iron_forged;
            mesh.face(metal,ring(k,1,0),ring(k+1,1,0),ring(k+1,0.68,0.016),ring(k,0.68,0.016));
            mesh.face(metal,ring(k,0.68,0.016),ring(k+1,0.68,0.016),at(x,y,0.02));
          }
        }
      } else break;
      count++;
      break;
    }
  }
}
