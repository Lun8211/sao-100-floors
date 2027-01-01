// ai_assisted: true · human_reviewed: true
// Web Audio listens down -Z. Transform the source into camera space instead
// of moving the AudioContext listener shared with the rest of the game.
// Keep the ears on the hero so zoom, wall avoidance and camera shake do not
// make a nearby enemy suddenly move through the listener.
export function relative({listener,source,camera,height=0},out={}) {
  const m=camera?.matrixWorld?.elements;
  if(!m || m.length<11) return null;
  const x=source.x-listener.x, z=source.z-listener.z;
  const y=(source.y ?? source.elev ?? listener.y ?? 0)+height-(listener.y ?? 0)-1.55;
  const r=x*m[0]+y*m[1]+z*m[2];
  const u=x*m[4]+y*m[5]+z*m[6];
  const b=x*m[8]+y*m[9]+z*m[10];
  if(!Number.isFinite(r+u+b)) return null;
  // Keep coincidence in front and stable instead of crossing the singularity.
  const near=r*r+u*u+b*b<.01;
  out.x=near?0:r;
  out.y=near?0:u;
  out.z=near?-1:b;
  return out;
}

const axes=['x','y','z'];
const params=['positionX','positionY','positionZ'];

class Emitter {
  constructor(field,node) {
    this.field=field;
    this.node=node;
    this.target={};
    this.last={};
  }
  aim(anchor) {
    this.anchor=anchor;
    this.update();
  }
  update() {
    if(!this.anchor) return;
    const point=relative(this.anchor,this.target);
    if(!point) return;
    const now=this.field.ctx.currentTime;
    for(let i=0;i<3;i++) {
      const axis=axes[i],v=point[axis],prev=this.last[axis];
      if(Math.abs(prev-v)<.0005) continue;
      const a=this.node[params[i]];
      if(prev===undefined) a.value=v;
      else a.setTargetAtTime(v,now,.016);
      this.last[axis]=v;
    }
  }
  release() {
    if(!this.field.live.delete(this)) return;
    this.node.disconnect();
    this.anchor=null;
    if(!this.field.live.size) this.field.cancel();
  }
}

export class SpatialField {
  constructor(ctx) {
    this.ctx=ctx;
    this.live=new Set();
    this.frame=null;
    this.next=0;
    this.tick=()=>{
      this.frame=null;
      if(this.ctx.state==='running' && this.ctx.currentTime>=this.next) {
        this.next=this.ctx.currentTime+.03;
        for(const v of this.live) v.update();
      }
      this.schedule();
    };
  }
  // One HRTF per emitter, even when a warning contains several samples.
  // Reserve the last two slots for tells and the surf front.
  create(group,anchor) {
    const limit=group==='place'?8:group==='tell'||group==='wave'?12:10;
    if(this.disabled || !this.ctx.createPanner || this.live.size>=limit) return null;
    let node;
    try {
      node=this.ctx.createPanner();
      if(!node.positionX?.setTargetAtTime) throw new Error('No positional automation');
      node.panningModel='HRTF';
      // Per-emitter rolloff and warning floors already run in the game.
      node.rolloffFactor=0;
      node.positionZ.value=-1;
      const v=new Emitter(this,node);
      if(anchor) v.aim(anchor);
      this.live.add(v);
      this.schedule();
      return v;
    } catch {
      node?.disconnect();
      this.disabled=true;
      return null;
    }
  }
  schedule() {
    if(this.live.size && this.frame===null && typeof requestAnimationFrame==='function' && !this.ctx.startRendering)
      this.frame=requestAnimationFrame(this.tick);
  }
  cancel() {
    if(this.frame!==null) cancelAnimationFrame(this.frame);
    this.frame=null;
  }
  dispose() {
    this.cancel();
    for(const v of this.live) v.release();
    this.disabled=true;
  }
}
