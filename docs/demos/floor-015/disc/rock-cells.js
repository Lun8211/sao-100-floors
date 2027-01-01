// ai_assisted: true · human_reviewed: false
// Skip only instances whose shader scale is provably
// zero. Keep the shuffled density prefix and GPU hash, jitter and fade intact.
export const rockGrid = 90, spacing = 3.4;
const radius = rockGrid/2;
const reach2 = (radius*.98+1.5)**2;

// Must match fh(ivec2(cc) + 3*977) in flora.js, including unsigned overflow.
export function rockSeed(x,z) {
  const bias = 65536+3*977;
  let h = Math.imul(x+bias,374761393)+Math.imul(z+bias,668265263);
  h = Math.imul(h^(h>>>13),1274126177);
  return (h^(h>>>16))>>>0;
}

export function selectRocks(source,count,target,cx,cz,height,mask) {
  if (mask) mask.fill(0);
  let n=0;
  for (let j=0;j<2*count;j+=2) {
    const u=source[j], v=source[j+1];
    const x=u+rockGrid*Math.floor((cx-u)/rockGrid+.5);
    const z=v+rockGrid*Math.floor((cz-v)/rockGrid+.5);
    const dx=x-cx, dz=z-cz;
    // Jitter and the eye's fractional part can offset each axis by <1.
    if (dx*dx+dz*dz>reach2) continue;
    // On a wrap boundary the GPU may round the eye to the neighbouring cell.
    // Leave boundary rows to the shader.
    if (Math.abs(dx)<radius-1 && Math.abs(dz)<radius-1) {
      const seed = rockSeed(x,z), r = (seed&255)/255;
      const y = height((x+r)*spacing,(z+((seed>>>8)&255)/255)*spacing);
      // On land density <= .035 + .20 + .10. Allow for height sampling
      // rounding and the 19-21 m shore transition. Below -3.5 it is zero.
      if ((y < -3.7 && r>0) || (y>21.2 && r>.34)) continue;
    }
    if (mask) mask[j/2] = 1;
    if (target) {
      target[n] = u;
      target[n+1] = v;
    }
    n+=2;
  }
  return n/2;
}
