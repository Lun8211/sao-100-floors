// ai_assisted: true · human_reviewed: false
// Shrink the relief near the foot and where two adjacent walls turn toward
// each other. Both the camera mesh and the GPU sample this same alpha channel.
export function protectEdges(H, D, size, cell) {
  const d = 2 * cell;
  // At the atlas rim there is no two-cell downhill sample. Do not
  // interpolate full-strength padding into the final strip of coastal rock.
  for (let k=0;k<size;k++) for(let j=0;j<2;j++) {
    D[4*(j*size+k)+3]=D[4*((size-1-j)*size+k)+3]=0;
    D[4*(k*size+j)+3]=D[4*(k*size+size-1-j)+3]=0;
  }
  for (let j=2;j<size-2;j++) for (let i=2;i<size-2;i++) {
    const k=j*size+i, p=4*k;
    const x=H[k+1]-H[k-1], z=H[k+size]-H[k-size], len2=x*x+z*z;
    if (len2<.36*d*d) { D[p+3]=0; continue; }
    const len=Math.sqrt(len2);
    const back=H[k]-H[k-Math.round(z/len*2)*size-Math.round(x/len*2)];
    const foot=Math.max(0,Math.min(1,(back-1.5)/10));
    const dx=Math.max(Math.abs(H[k+1]+H[k-1]-2*H[k]),Math.abs(H[k+size]+H[k-size]-2*H[k]));
    const xz=Math.abs(H[k+size+1]-H[k+size-1]-H[k-size+1]+H[k-size-1])*.25;
    const bend=Math.min(1,(dx+xz)/len);
    const rim=Math.min(1,(Math.min(i,j,size-1-i,size-1-j)-1)/3);
    D[p+3]=Math.round(D[p+3]*rim*foot*foot*(3-2*foot)/(1+8*bend*bend));
  }
}
