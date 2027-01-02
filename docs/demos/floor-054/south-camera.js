// MIT · ai_assisted: true · human_reviewed: true
// The south portal projects into the arena from z=20. Keep the eye on
// the room side of its relief without moving the player or the collision box.
export function southView(eye, target){
  const over=eye.z-17.55;
  if(over<=0)return null;
  // Ease from a unit slope to a flat limit before the carved door.
  const z=17.55+.78*(1-Math.exp(-over/.78));
  const weight=Math.min(1,(eye.z-z)/5);
  // Frame the door to the actor's left. Fade to the higher view at the
  // edges and during manual orbits, without ever reversing movement yaw.
  const centre=Math.min(1,Math.max(0,(6-Math.abs(target.x))/2.5));
  const slide=weight*centre;
  const x=eye.x+4.45*slide;
  const lateral=Math.min(1,Math.abs(x-target.x)/3);
  // Leave a forward component when an orbit cancels the lateral offset.
  // This keeps lookAt away from the vertical singularity.
  const lift=2.7+Math.max(0,target.y+1.5-eye.y);
  return {x,y:eye.y+lift*weight-1.95*slide*lateral,z,
    aimX:target.x,aimY:target.y-.8*weight,aimZ:target.z-1.1*weight};
}
