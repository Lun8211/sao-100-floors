// ai_assisted: true · human_reviewed: true · MIT
// The fallen column is at (-1.2, -24.4) in the cliff garden. Clamp the
// telegraph to the point of first contact, including the beetle's shell.
export function rushLine(from,to){
  const facing=Math.atan2(to.x-from.x,to.z-from.z);
  const dx=Math.sin(facing),dz=Math.cos(facing);
  const x=-1.2-from.x,z=-24.4-from.z;
  const along=x*dx+z*dz,across=x*dz-z*dx;
  const contact=along-Math.sqrt(Math.max(0,1.15**2-across**2));
  let length=Math.min(6.4,dz>0?(-21.8-from.z)/dz:Infinity);
  const wall=Math.abs(across)<1.15&&along>=0&&contact<=length;
  if(wall)length=Math.max(.05,contact);
  return {dx,dz,wall,area:{x:from.x,z:from.z,facing,length,width:1.62}};
}
export function charge(m,p,dt,fx){
  const v=m.rush;
  const old=v.age,px=v.px??p.x,pz=v.pz??p.z;
  v.age+=dt;v.px=p.x;v.pz=p.z;
  let status={};
  if(v.age<1.32){
    status={charge:v.age/1.32};
    m.w.progress(status.charge);
  }else{
    if(!v.landed){
      v.landed=true;

      m.w.land();
    }
    const d=Math.min(v.area.length,16*(v.age-1.32));
    m.pos.set(v.area.x+d*v.dx,0,v.area.z+d*v.dz);
    // Intersect the relative path of both centres, clipped to the moving
    // phase. The end of a telegraph is not evidence of contact.
    const prev=Math.max(0,(old-1.32)*16);
    if(!v.hit&&dt>0&&prev<v.area.length){
      const a=Math.max(0,(1.32-old)/dt),b=Math.min(1,(1.32+v.area.length/16-old)/dt);
      const x=px+(p.x-px)*a-(v.area.x+v.dx*prev);
      const z=pz+(p.z-pz)*a-(v.area.z+v.dz*prev);
      const dx=(p.x-px)*(b-a)-v.dx*(d-prev),dz=(p.z-pz)*(b-a)-v.dz*(d-prev);
      const u=Math.max(0,Math.min(1,-(x*dx+z*dz)/(dx*dx+dz*dz||1)));
      const along=(p.x-v.area.x)*v.dx+(p.z-v.area.z)*v.dz;
      if((!v.wall||along<=v.area.length+.55)&&Math.hypot(x+dx*u,z+dz*u)<=v.area.width*.5){
        v.hit=true;fx.hurt(1100,'charge');
      }
    }
    if(d<v.area.length)status.speed=1;
    else if(v.wall&&v.age<3.65){
      if(!v.impact){
        v.impact=true;fx.play('parry');fx.mark(m.pos,false,false);
        fx.number(m.pos,'✦','#ffe9ac');
      }
      status.stun=Math.min(1,3.65-v.age);
    }else{m.rush=null;m.cd=2.4}
  }
  return status;
}
