// 渡工、買菜的街坊和外倉的守夜人。場景角色不領任務、不占碰撞，也不寫入存檔。
import {Human} from './rig.js';
import {smooth,dampA,damp,wrapA,clamp} from './util.js';
import {districts} from './outposts.js';

export function route(W,x,z,a,length){
  const dx=Math.sin(a),dz=Math.cos(a);
  let start=0,best=0,offset=0,last;
  for(let i=0;i<=length*4;i++){
    const u=i/4,px=x+dx*u,pz=z+dz*u,p={x:px,z:pz},y=W.floorY(px,pz);
    W.col.resolve(p,.54,y);
    if(!Number.isFinite(y)||Math.hypot(p.x-px,p.z-pz)>.005||Math.abs(y-last)>.18||W.onIce(px,pz))start=u+.25;
    if(u-start>best){best=u-start;offset=start;}
    last=y;
  }
  if(best<3)return null;
  return {x:x+offset*dx,z:z+offset*dz,dx,dz,a,length:best};
}
export function passage(g){
  const W=g.W,paths=[];
  function add(...args){const p=route(W,...args);if(p)paths.push(p);}
  for(const s of [-1,1]){
    add(s*6,141,s*Math.PI*.5,17);
    add(s*7.2,109,0,24);
    add(s*16,117.6,s*Math.PI*.5,30);
    add(s*28,144,s*Math.PI*.5,22);
  }
  for(const district of districts){
    for(const [x,z,a] of district.slice(0,3)){
      const u=x+Math.sin(a)*7,v=z+Math.cos(a)*7;
      add(u-5*Math.cos(a),v+5*Math.sin(a),a+Math.PI/2,10);
    }
  }
  const pool=[];
  // 按距離派出有限的骨架，不為每一戶常駐一套角色。
  for(let i=0;i<(g.q.low?3:6);i++){
    const style=['beran','hedda','tavi'][i%3];
    const h=new Human(g.A.glb[style],{style,scale:[.94,1.07,1.04,.98,.96,1.09][i]});
    const dye=[0x8bb9cb,0xe09b76,0xb8c786,0xffbf87,0x85c2b1,0xadb0eb][i];
    h.model.traverse(o=>{
      if(!o.isMesh)return;
      if(o.name==='Body'||o.name==='Hair'){
        o.material=o.material.clone();
        o.material.color.setHex(dye).multiplyScalar(1.28);
      }
      o.castShadow=!g.q.low;
    });
    h.root.visible=false;W.g.add(h.root);
    pool.push({h,path:null,u:0,dir:i%2?1:-1,pause:0,rate:1.1+.079*i,i});
  }
  let check=0;
  function update(dt,P){
    if((check-=dt)<=0){
      check=.42;
      for(const p of paths)p.d=Math.hypot(P.x-p.x-p.dx*p.length*.5,P.z-p.z-p.dz*p.length*.5);
      paths.sort((a,b)=>a.d-b.d);
      for(const slot of pool){
        if(slot.path&&slot.path.d>54){slot.path.busy=false;slot.path=null;slot.h.root.visible=false;}
        if(slot.path)continue;
        const p=paths.find(x=>!x.busy&&x.d<(g.q.low?31:44));
        if(!p)continue;
        slot.path=p;p.busy=true;
        slot.u=p.length*(.26+.43*((slot.i*.618)%1));
        slot.h.root.visible=true;slot.pause=0;slot.first=true;
      }
    }
    for(const o of pool){
      const {h,path:p}=o;if(!p)continue;
      const root=h.root,dx=P.x-root.position.x,dz=P.z-root.position.z;
      const ahead=(dx*p.dx+dz*p.dz)*o.dir;
      const wait=!o.first&&ahead>0&&ahead<1.6&&Math.abs(dx*p.dz-dz*p.dx)<.75;
      const edge=o.dir>0?p.length-o.u:o.u;
      const speed=o.pause>0||wait?0:o.rate*(.28+.72*smooth(0,.87,edge));
      o.u=clamp(o.u+dt*speed*o.dir,0,p.length);
      const x=p.x+p.dx*o.u,z=p.z+p.dz*o.u;
      root.position.set(x,W.floorY(x,z),z);
      if(o.pause>0)o.pause-=dt;
      else if(o.u<=0||o.u>=p.length){o.dir*=-1;o.pause=2.4+o.i*.42;h.play(o.i%2?'yes':'wave');}
      const yaw=p.a+(o.dir>0?0:Math.PI);
      root.rotation.y=o.first?yaw:dampA(root.rotation.y,yaw,4,dt);
      if(o.first){h.resetMotion();o.first=false;}
      h.look=damp(h.look,Math.hypot(dx,dz)<4?clamp(wrapA(Math.atan2(dx,dz)-root.rotation.y),-.84,.84):0,5,dt);
      h.update(dt,speed);
    }
  }
  return {update,paths,pool};
}
