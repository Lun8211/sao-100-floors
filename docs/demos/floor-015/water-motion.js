// ai_assisted: true · human_reviewed: true
import { detail } from './interaction-sounds.js';

// Tidal sea level alone misses elevated salt pans. Copy only the pool faces
// before the pack releases its CPU buffers. No mesh retention or raycasts.
export function poolSampler(lib,key,[x,,z,yaw]) {
  const faces=new Map(), cos=Math.cos(yaw), sin=Math.sin(yaw);
  const models=lib.models.get(key);
  for(const cls in models) {
    if(!/^water(?!fall)/.test(cls)) continue;
    const model=models[cls], lod=model.lods[0];
    if(!lod) continue;
    const pos=lib.geometry.attributes.position.array, index=lib.geometry.index.array;
    const scale=model.sc/65535, [ox,oy,oz]=model.off;
    for(let i=lod.start/4;i<lod.start/4+lod.count;i+=3) {
      const a=index[i]*4,b=index[i+1]*4,c=index[i+2]*4;
      const ax=ox+scale*pos[a], ay=oy+scale*pos[a+1], az=oz+scale*pos[a+2];
      const bx=scale*(pos[b]-pos[a]), bz=scale*(pos[b+2]-pos[a+2]);
      const cx=scale*(pos[c]-pos[a]), cz=scale*(pos[c+2]-pos[a+2]);
      const det=bx*cz-cx*bz;
      if(Math.abs(det)<1e-6) continue;
      const face={ax,ay,az,bx,bz,cx,cz,det,by:scale*(pos[b+1]-pos[a+1]),cy:scale*(pos[c+1]-pos[a+1])};
      const x0=Math.floor((ax+Math.min(0,bx,cx))/4), x1=Math.floor((ax+Math.max(0,bx,cx))/4);
      const z0=Math.floor((az+Math.min(0,bz,cz))/4), z1=Math.floor((az+Math.max(0,bz,cz))/4);
      for(let u=x0;u<=x1;u++) for(let v=z0;v<=z1;v++) {
        const k=u*4096+v;
        if(!faces.has(k)) faces.set(k,[]);
        faces.get(k).push(face);
      }
    }
  }
  if(!faces.size) return null;
  return (p,sea)=>{
    const dx=p.x-x, dz=p.z-z;
    const u=dx*cos-dz*sin,v=dx*sin+dz*cos;
    const cell=faces.get(Math.floor(u/4)*4096+Math.floor(v/4));
    if(!cell) return sea;
    let best=sea;
    for(const f of cell) {
      const a=((u-f.ax)*f.cz-(v-f.az)*f.cx)/f.det;
      const b=((v-f.az)*f.bx-(u-f.ax)*f.bz)/f.det;
      if(a<0||b<0||a+b>1) continue;
      const y=f.ay+a*f.by+b*f.cy;
      if(y<=p.y+1.65) best=Math.max(best,y);
    }
    return best;
  };
}

export function surfaceAtFeet(e,p=e.playerPos) {
  let y=e.waterY;
  const scenes=e.disc?.placer?.scenes;
  for(const k in scenes) {
    const sample=scenes[k].poolAt;
    if(sample) y=sample(p,y);
  }
  return y;
}

// The sound follows the surface crossing, even if the floor of a flooded
// platform is reached later. A moving tide, spawn or warp is not a jump.
export class WaterMotion {
  update(audio,p,y,water,vy,speed,dt) {
    const d=water-y;
    this.quiet=Math.max(0,(this.quiet||0)-dt);
    const warp=this.y==null || Math.abs(p.x-this.x)>3 || Math.abs(p.z-this.z)>3 || Math.abs(y-this.y)>3;
    if(warp) {
      this.wet=d>.045;
      this.quiet=0;
    } else if(!this.wet && (d>.045 || (d>=0 && vy < -1.2))) {
      this.wet=true;
      if(vy < -1.2 && this.y>y) {
        const force=Math.min(1,-vy/13);
        detail(audio,'plunge',{gain:.44+.63*force,pitch:1.24-.36*force});
        this.quiet=.29;
      } else if(speed>.55) {
        this.stroke(audio,d,speed);
      }
    } else if(this.wet && d<.012 && y>=this.y) {
      this.wet=false;
      if(speed>.55 && vy<1 && this.quiet<.1) {
        detail(audio,'ashore');
        if(this.soaked) detail(audio,'drain');
      }
      this.soaked=false;
    }
    if(warp) this.soaked=false;
    if(d>.45) this.soaked=true;
    this.x=p.x; this.z=p.z; this.y=y; this.depth=d;
  }
  stroke(audio,depth,speed) {
    this.side=this.side>0?-.15 : .15;
    const swim=depth>.95;
    const power=Math.min(1,speed/8);
    detail(audio,swim?'swim':'wade',{gain:.48+.43*power+Math.min(.18,depth*.3),
      pitch:1.14-.26*Math.min(1,depth)+.08*power, pan:this.side});
    this.quiet=swim ? .41 : .17;
  }
  step(audio,speed) {
    if(!this.wet) return false;
    if(!this.quiet) this.stroke(audio,this.depth,speed);
    return true;
  }
}
