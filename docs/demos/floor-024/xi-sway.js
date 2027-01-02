// Braid and cape: chains of bones that hang, lag behind and settle. Steps of 1/60 s.
import * as T from 'three';

// hold pulls a bone back to its built place, drag takes speed away, fall is the weight, all per step. widest: degrees from
// the bone above, up: degrees from hanging straight down, turn: degrees in one step.
// right, ahead: how far a bone may lean over her chest, per length. quiet: for reduced motion.
const kinds = {
  Braid:{count:6,hold:.0016,drag:.2,fall:.0034,widest:24,up:46,turn:9,quiet:{drag:.7,widest:3,turn:2.5}},
  Cape:{count:4,hold:.0045,drag:.24,fall:.0028,widest:20,up:40,turn:9,right:.03,ahead:.06,quiet:{drag:.7,widest:3,turn:30}}
};

// solids: capsules as [bone, bone, radius] which no chain may enter. calm: the chains hang and follow, but do not swing.
// own: the chains of somebody else, in the same terms.
export function createSway(root, solids, calm, own = kinds) {
  const chains = Object.entries(own).map(([name,kind]) => {
    const bones = Array.from({length:kind.count},(_,i) => root.getObjectByName(name+(i+1)));
    return {...kind,...calm && kind.quiet,links:bones.map((bone,i) => {
      const axis = (bones[i+1] ?? bone).position.clone();
      return {bone,rest:bone.quaternion.clone(),size:axis.length(),axis:axis.normalize(),own:new T.Vector3(),hung:new T.Vector3(),tail:new T.Vector3(),old:new T.Vector3(),side:new T.Vector3()};
    })};
  });
  const head = new T.Vector3(), way = new T.Vector3(), next = new T.Vector3(), parent = new T.Quaternion(), swing = new T.Quaternion();
  const shift = new T.Vector3(), pushed = new T.Vector3(), limb = new T.Line3(), near = new T.Vector3(), last = new T.Vector3();
  const down = new T.Vector3(0,-1,0), up = new T.Vector3(0,1,0), still = new T.Quaternion(), aside = new T.Vector3(), chest = root.getObjectByName('Chest');
  // Her left and her front, as the chest bone sees them in the built pose.
  root.updateWorldMatrix(true,true);
  const built = chest.getWorldQuaternion(new T.Quaternion()).invert().multiply(root.getWorldQuaternion(new T.Quaternion()));
  const left = new T.Vector3(1,0,0).applyQuaternion(built), front = new T.Vector3(0,0,1).applyQuaternion(built);
  const chestward = chest.getWorldQuaternion(new T.Quaternion()).invert();
  for (const {links} of chains) for (const {bone,axis,own} of links) own.copy(axis).applyQuaternion(bone.getWorldQuaternion(swing)).applyQuaternion(chestward);
  let fresh = true, over = null, rise = () => 0;
  return {
    // Head over heels a chain keeps to its built way as far as `widest` lets it, and off the ground at this height. null: upright again.
    // slope: how much higher the ground is at a point [x, z] of the world.
    // Call it once the body has its pose: what would lie under the ground is laid upon it.
    tumble(ground, slope = () => 0) {
      over = ground;
      rise = slope;
      if (ground === null) { for (const {links} of chains) for (const {side} of links) side.set(0,0,0); return; }
      root.updateWorldMatrix(true,true);
      for (const {links} of chains) for (const {bone,size,axis,side} of links) {
        bone.parent.matrixWorld.decompose(next,parent,near);
        head.copy(bone.position).applyMatrix4(bone.parent.matrixWorld);
        way.copy(axis).applyQuaternion(swing.copy(parent).multiply(bone.quaternion));
        // A strand that hangs straight down is laid over to one side, and goes round to another by 30 degrees a frame at most.
        const free = Math.hypot(way.x,way.z), under = on => (ground+rise(head.x+on.x*size,head.z+on.z*size)+.09-head.y)/size;
        if (under(way) > way.y || side.lengthSq()) {
          next.set(way.x,0,way.z);
          if (free < .1) next.copy(axis).applyQuaternion(parent).setY(0);
          if (next.length() < 1e-3) next.set(1,0,0);
          next.normalize();
          const turn = side.lengthSq() ? Math.atan2(side.z*next.x-side.x*next.z,side.dot(next)) : 0, most = T.MathUtils.degToRad(30);
          if (Math.abs(turn) > most) next.copy(side).applyAxisAngle(up,Math.sign(turn)*most);
          side.copy(next);
          next.multiplyScalar(free).setY(way.y);
          const high = Math.min(1,under(next));
          if (high > way.y) next.copy(side).multiplyScalar(Math.sqrt(1-high*high)).setY(high);
          else if (Math.abs(turn) <= most) side.set(0,0,0);
          swing.setFromUnitVectors(way,next.normalize());
          bone.quaternion.premultiply(parent.clone().invert().multiply(swing).multiply(parent));
        }
        bone.updateMatrixWorld(true);
      }
    },
    reset() { fresh = true; },
    step() {
      root.updateWorldMatrix(true,true);
      const jump = fresh || last.distanceTo(head.setFromMatrixPosition(root.matrixWorld)) > .6;
      // Most of the air goes along with her, or a walk would blow the cape out flat.
      shift.setFromMatrixPosition(root.matrixWorld).sub(last).multiplyScalar(over === null ? .7 : 0);
      last.setFromMatrixPosition(root.matrixWorld);
      fresh = false;
      for (const {links,hold,drag,fall,widest,up,turn,right,ahead} of chains) for (const {bone,rest,size,axis,own,hung,tail,old} of links) {
        bone.parent.matrixWorld.decompose(next,parent,near);
        head.copy(bone.position).applyMatrix4(bone.parent.matrixWorld);
        way.copy(axis).applyQuaternion(swing.copy(parent).multiply(rest));
        if (jump) { tail.copy(head).addScaledVector(way,size); old.copy(tail); }
        next.copy(tail).sub(old).multiplyScalar(1-drag).addScaledVector(shift,drag).add(tail).addScaledVector(way,hold);
        next.y -= fall;
        if (over !== null) next.y = Math.max(next.y,over+rise(next.x,next.z)+.02);
        pushed.set(0,0,0);
        for (const [a,b,radius] of solids) {
          limb.start.setFromMatrixPosition(a.matrixWorld);
          limb.end.setFromMatrixPosition(b.matrixWorld);
          limb.closestPointToPoint(next,true,near);
          const deep = radius-near.distanceTo(next);
          // A little per step, and without speed, or the braid is thrown from one side of her back to the other.
          if (deep > 0) pushed.addScaledVector(near.sub(next).normalize(),-Math.min(deep,.006));
        }
        next.add(pushed).sub(head).normalize();
        const angle = way.angleTo(next), most = widest*Math.PI/180;
        swing.setFromUnitVectors(way,next);
        if (angle > most) { swing.slerp(still,1-most/angle); next.copy(way).applyQuaternion(swing); }
        const turned = hung.angleTo(next), far = turn*Math.PI/180;
        if (!jump && turned > far) {
          next.copy(hung).applyQuaternion(swing.setFromUnitVectors(hung,next).slerp(still,1-far/turned));
          swing.setFromUnitVectors(way,next);
        }
        const lifted = down.angleTo(next), high = up*Math.PI/180;
        if (over === null && lifted > high) {
          next.copy(down).applyQuaternion(swing.setFromUnitVectors(down,next).slerp(still,1-high/lifted));
          swing.setFromUnitVectors(way,next);
        }
        // The cape stays outside the line of her shoulder.
        if (over === null && right !== undefined) {
          near.copy(own).applyQuaternion(chest.getWorldQuaternion(swing));
          aside.copy(left).applyQuaternion(swing);
          next.addScaledVector(aside,Math.max(0,near.dot(aside)-right-next.dot(aside)));
          aside.copy(front).applyQuaternion(swing);
          next.addScaledVector(aside,-Math.max(0,next.dot(aside)-near.dot(aside)-ahead)).normalize();
          swing.setFromUnitVectors(way,next);
        }
        hung.copy(next);
        old.copy(tail).add(pushed);
        tail.copy(head).addScaledVector(next,size);
        bone.quaternion.copy(parent).invert().multiply(swing).multiply(parent).multiply(rest);
        bone.updateMatrixWorld(true);
      }
    }
  };
}
