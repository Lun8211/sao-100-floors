import * as T from 'three';
import { loadNpc, lodFile } from './npcs.js';
import { elbow, gripDrop, turnAngle } from './ik.js';

const DECK = .8;

// 澄 pulls a hand line that runs over the pulley on the board's axle.
export async function makeClerk(scene, board, prop, level = 'laptop') {
  const axle = board.position;
  const line = { x: axle.x - 1.12, z: axle.z - .105 };
  const npc = await loadNpc(lodFile('./npc_cheng.glb', level), [line.x - .29, DECK, -3.78], 0);
  scene.add(npc.model);
  prop('BoardFrame', board, [0, 0, -.03]);
  prop('Pulley', board, [-1.12, 0, 0]);
  const rope = prop('HandLine', scene, [line.x, axle.y, line.z]);
  const [upper, lower, hand] = ['UpperArmL', 'LowerArmL', 'HandL'].map(name => npc.model.getObjectByName(name));
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  const now = new T.Vector3(), aim = new T.Vector3();
  const turn = new T.Quaternion(), world = new T.Quaternion(), parent = new T.Quaternion();
  npc.model.updateMatrixWorld(true);
  const upperLength = upper.getWorldPosition(a).distanceTo(lower.getWorldPosition(b));
  const lowerLength = b.distanceTo(hand.getWorldPosition(c));

  function point(bone, from, to, weight) {
    bone.getWorldQuaternion(world);
    now.set(0, 1, 0).applyQuaternion(world);
    turn.setFromUnitVectors(now, aim.subVectors(to, from).normalize());
    world.premultiply(turn);
    world.premultiply(bone.parent.getWorldQuaternion(parent).invert());
    bone.quaternion.slerp(world, weight);
    bone.updateWorldMatrix(false, true);
  }

  let hold = 0;
  return Object.assign((progress, dt, near, talking) => {
    board.rotation.x = turnAngle(progress);
    const drop = gripDrop(progress);
    rope.scale.y = drop / .71;
    npc.update(dt, talking);
    hold = T.MathUtils.damp(hold, Number(near && progress < 1), 7, dt);
    if (hold < .001) return;
    npc.model.updateMatrixWorld(true);
    upper.getWorldPosition(a);
    const grip = [line.x, axle.y - drop, line.z];
    const bend = elbow(a.toArray(), [grip[0], grip[1] + .045, grip[2] - .055], upperLength, lowerLength, [.6, -1, -.2]);
    point(upper, a, b.fromArray(bend.joint), hold);
    lower.getWorldPosition(a);
    point(lower, a, b.fromArray(bend.end), hold);
    hand.getWorldPosition(a);
    point(hand, a, b.fromArray(grip), hold);
  }, {model: npc.model, rope});
}
