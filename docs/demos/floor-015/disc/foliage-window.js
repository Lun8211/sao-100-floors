// ai_assisted: true · human_reviewed: false
// The GPU places each tuft in a toroidal grid. Cull whole groups before
// upload, keeping the exact shuffled prefix for each density setting.
// Use the terrain height pyramid, including its bilinear border, so a tall
// cliff can't hide grass on a ledge. No terrain reads or hashing per tuft.
import { DISC_R } from './field.js';

const width = 8;
export class FoliageWindow {
  constructor(geometry, step, n, outer = false) {
    this.geometry = geometry;
    this.step = step;
    this.n = n;
    this.outer = outer;
    this.attr = geometry.attributes.iC;
    this.source = this.attr.array.slice();
    this.size = this.attr.itemSize;
    this.count = this.source.length/this.size;
    this.blocks = [];
    const map = new Map();
    for (let i=0; i<this.source.length; i+=this.size) {
      const x = Math.floor(this.source[i]/width)*width;
      const z = Math.floor(this.source[i+1]/width)*width;
      const key = x*1024+z;
      let block = map.get(key);
      if (!block) {
        block = {x,z,offsets:[],visible:false};
        map.set(key,block);
        this.blocks.push(block);
      }
      block.offsets.push(i);
    }
    for (const b of this.blocks) b.offsets = Uint32Array.from(b.offsets);
    this.level = step>=20 ? 5 : step>=8 ? 7 : 9;
  }

  // A static eligibility mask can change when crossing a rock grid line
  // even though the same visibility blocks still intersect the view.
  setMask(mask) {
    this.mask = mask;
    this.limit = undefined;
  }

  update(eye, frustum, levels, density=1) {
    const {n,step,source,attr,size,outer,level} = this;
    const cx = Math.floor(Math.fround(eye.x)/Math.fround(step));
    const cz = Math.floor(Math.fround(eye.z)/Math.fround(step));
    const limit = Math.floor(this.count * Math.min(1,density))*size;
    const side = 1<<level, unit = side/(2*DISC_R);
    const {lo,hi} = levels[level];
    const pad = size===3 ? 32 : 7;
    const reach = n*.5+2;
    let changed = limit !== this.limit;
    for (const b of this.blocks) {
      const x = outer ? cx+b.x : b.x+n*Math.floor((cx-b.x)/n+.5);
      const z = outer ? cz+b.z : b.z+n*Math.floor((cz-b.z)/n+.5);
      // Keep unsplit blocks straddling a wrap. Their cells can land on
      // opposite sides of the camera, especially at negative coordinates.
      const wrap = !outer && (x+width-cx>=n/2 || z+width-cz>=n/2 ||
        x-cx<=1-n/2 || z-cz<=1-n/2);
      const dx = Math.max(0,x-cx,cx-x-width);
      const dz = Math.max(0,z-cz,cz-z-width);
      let visible = wrap;
      if (!wrap && dx*dx+dz*dz<=reach*reach) {
        const x0=x*step, x1=(x+width)*step, z0=z*step, z1=(z+width)*step;
        const left = Math.max(0,Math.floor((x0+DISC_R-.1)*unit));
        const right = Math.min(side-1,Math.floor((x1+DISC_R+.1)*unit));
        const top = Math.max(0,Math.floor((z0+DISC_R-.1)*unit));
        const bottom = Math.min(side-1,Math.floor((z1+DISC_R+.1)*unit));
        let low=Infinity, high=-Infinity;
        for(let j=top; j<=bottom; j++) for(let i=left; i<=right; i++) {
          low=Math.min(low,lo[j*side+i]);
          high=Math.max(high,hi[j*side+i]);
        }
        if (low<=high) {
          visible=true;
          for(const plane of frustum.planes) {
            const v=plane.normal;
            const dp=v.x*(v.x>0?x1:x0)+v.z*(v.z>0?z1:z0)+v.y*(v.y>0?high:low);
            if (dp+plane.constant < -pad) { visible=false; break; }
          }
        }
      }
      if (visible!==b.visible) { changed=true; b.visible=visible; }
    }
    if (!changed) return;
    this.limit=limit;
    let k=0;
    for(const b of this.blocks) if (b.visible) {
      for(const i of b.offsets) {
        if(i>=limit) break;
        if(this.mask && !this.mask[i/size]) continue;
        attr.array[k++]=source[i];
        attr.array[k++]=source[i+1];
        if(size===3) attr.array[k++]=source[i+2];
      }
    }
    this.geometry.instanceCount=k/size;
    attr.clearUpdateRanges();
    if(k) { attr.addUpdateRange(0,k); attr.needsUpdate=true; }
  }
}
