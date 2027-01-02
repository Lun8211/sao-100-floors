// MIT · ai_assisted: true · human_reviewed: false
// Keep the same rig and collision system. Ease out to the original field
// framing through the gate, before any combat. Vertical angles in radians.
export function streetCamera(arm,z,aspect,pitch){
  const u=Math.max(0,Math.min(1,(z+21)/9));
  const street=u*u*(3-2*u);
  const narrow=Math.max(0,Math.min(1,(.85-aspect)/.4));
  arm.setOptions({
    height:2.03-street*(.42-.04*narrow),
    distance:6.15-street*(1.17-.37*narrow)
  });
  return pitch-street*(.09-.04*narrow);
}

// Look over the right shoulder in the open street. Re-centre before
// doorways and the gate so the camera probe stays clear of their jambs.
export function streetPivot(p,yaw,aspect,garden){
  const blend=u=>u<=0?0:u>=1?1:u*u*(3-2*u);
  let shift=.45*blend((p.z+14)/7)*blend((4-Math.abs(p.x))/2.5)*(.64+.36*blend((aspect-.5)/.6));
  // Leave a sight line down the beetle's track. Blend by position, not
  // charge state: dodging or landing the hit must not snap the camera.
  if(garden&&garden!=='down'&&p.z<-22.5&&p.z>-31){
    const approach=blend((-22.5-p.z)/2.5)*blend((p.z+31)/3);
    const road=blend((3.92-Math.abs(p.x+.9))/2.23);
    const north=blend((Math.cos(yaw)-.54)/.36);
    shift=-1.84*approach*road*north*blend((aspect-.62)/.76);
  }
  if(!shift)return p;
  return {x:p.x+shift*Math.cos(yaw),y:p.y,z:p.z-shift*Math.sin(yaw)};
}
