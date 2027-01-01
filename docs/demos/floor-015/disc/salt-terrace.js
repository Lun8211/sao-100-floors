// ai_assisted: true · human_reviewed: false
// Tidal pans are level even on sloping beaches. Their baked centres don't
// account for the 9.7 x 7.7 m retaining walls. Test the whole footprint,
// keeping the rake and salt heaps in the same local frame as the basin.
export function seatPans({names, inst}, height) {
  const pans = inst.filter(row => names[row[0]] === 'pan_low');
  const neighbours = inst.filter(([k,,y]) => y < 4 && names[k] !== 'pan_low');
  for (const pan of pans) {
    const [, x, y, z, angle, original] = pan;
    const nearby = neighbours.filter(([,a,,b]) => Math.hypot(a-x,b-z)<30);
    let score = Infinity, fit;
    for (const turn of [0, Math.PI/2, Math.PI/4, -Math.PI/4]) {
      const c = Math.cos(angle+turn), s = Math.sin(angle+turn);
      const bias = turn === 0 ? 0 : 12;
      for (let radius=0; radius<=18 && radius+bias<score; radius+=1.5) {
        const count = radius ? Math.ceil(radius * 4) : 1;
        for (let i=0; i<count; i++) {
          const a = x + radius * Math.cos(i*2*Math.PI/count);
          const b = z + radius * Math.sin(i*2*Math.PI/count);
          if (pans.some(p=>p!==pan && (p[1]-a)**2+(p[3]-b)**2<13**2)) continue;
          if (nearby.some(p=>(p[1]-a)**2+(p[3]-b)**2<8**2)) continue;
          for (const size of [original, original*.83, original*.68]) {
            const penalty = bias + radius + 24*(original-size);
            if (penalty>=score) continue;
            let lo=Infinity, hi=-Infinity;
            sample: for (let u=-5; u<=5; u++) for (let v=-4; v<=4; v++) {
              const h = height(a+(u*c+v*s)*size, b+(v*c-u*s)*size);
              lo=Math.min(lo,h);
              hi=Math.max(hi,h);
              if (hi>2.635 || lo< -1.45 || hi-lo>1.96*size+.035) break sample;
            }
            const top = Math.max(.04, hi-.035);
            if (top-lo>1.96*size || top>2.6 || lo< -1.45) continue;
            const cost = penalty + 4*(top-lo) + Math.abs(y-top)*2;
            if (cost<score) { score=cost; fit=[a,top,b,angle+turn,size]; }
          }
        }
      }
    }
    if (fit) pan.splice(1,5,...fit);
  }
}

// The water is at .24 m and the floor at .12 m. Low sides are a step,
// exposed retaining walls block entry from below the raised foundation.
export function panBase() {
  const corners = [[-4.85,-3.85], [-4.85,3.85], [4.85,3.85], [4.85,-3.85]];
  const [a,b,c,d] = corners.map(([x,z])=>[x,.12,z]);
  return {
    w: [[a,b,c],[a,c,d]],
    c: corners.map((point,i)=>({k:'seg',a:point,b:corners[(i+1)%4],t:.08,y:[-2.1,.12]}))
  };
}

// Extend only the bottom course of the stone masonry, never the salt,
// surface water, or tools. Rebase the packed Y interval at every LOD.
export function deepenPan(part, positions, start) {
  const rise = Math.round(2 * 65535 / part.sc);
  const floor = Math.round((-.14 - part.off[1]) * 65535 / part.sc);
  if (floor<0 || part.ext[1]+rise>65535) return;
  for (let v=start; v<start+part.nv; v++) {
    const y = v*4+1;
    if (positions[y]>floor) positions[y]+=rise;
  }
  part.off = [part.off[0],part.off[1]-rise*part.sc/65535,part.off[2]];
  part.ext = [part.ext[0],part.ext[1]+rise,part.ext[2]];
}
