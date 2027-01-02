// Shows a roll on any humanoid skeleton whose bones are given by name. Run it after the animation of the floor: it lays the roll
// over the pose it finds, takes it back before the next frame, and gives the body back to the animation at the end.
// Cloth, hair and hands are not its business; `after` is called once the body lies as it should.
import { foldSword, rollAt, rollPose } from './roll.js';
import { lowest, measureSkin } from './skin-hull.js';

const rad = Math.PI/180;
const needed = ['hips','spine','head','upperR','lowerR','upperL','lowerL','thighR','calfR','thighL','calfL'];

// Bone names of docs/shared/models: figures with a skeleton of their own (npc_swordsman_corin, npc_blacksmith_marla), and those that
// rig-loader.js gives one.
const mirrored = keys => Object.fromEntries(Object.entries(keys).flatMap(([key,name]) => [['R',name('R','Right')],['L',name('L','Left')]].map(([s,n]) => [key+s,n])));
export const SKELETONS = {
  native:{hips:'Hips',spine:'Spine',chest:'Chest',neck:'Neck',head:'Head',...mirrored({upper:s => 'UpperArm'+s,lower:s => 'LowerArm'+s,hand:s => 'Hand'+s,thigh:s => 'UpperLeg'+s,calf:s => 'LowerLeg'+s,foot:s => 'Foot'+s})},
  auto:{hips:'Hips',spine:'Spine',head:'Head',...mirrored({upper:(_,s) => s+'Arm',lower:(_,s) => s+'ForeArm',thigh:(_,s) => s+'UpperLeg',calf:(_,s) => s+'LowerLeg'})}
};

// root: what stands on the ground, facing +Z, metres high once its scale is applied. bones: names by key: those above, and chest,
// neck, handR, handL, footR, footL if there are any. Call it while the body stands upright, before the first animation.
// middle: the height it tumbles about. loose: a pattern for the names of bones that carry hair or cloth. girth: how many metres from its
// bone skin still counts as body; a coat, a cape or a scabbard farther out does not keep the body off the ground.
// sword: {object, length}, blade along its own +Y.
export function createRollBody(T, {root, bones:names, middle, loose = null, headroom = .02, girth = .17, sword = null, after = () => {}}) {
  const V = (...a) => new T.Vector3(...a), model = ([f,r,u]) => V(-r,u,f);
  const bones = Object.fromEntries(Object.entries(names).map(([key,name]) => [key,root.getObjectByName(name)]).filter(([,bone]) => bone));
  const lacking = needed.filter(key => !bones[key]);
  if (lacking.length) throw new Error('roll: no bone for '+lacking.join(', '));
  const inverse = new T.Matrix4(), unspin = new T.Quaternion(), work = V();
  const ground = () => {
    root.updateWorldMatrix(true,true);
    inverse.copy(root.matrixWorld).invert();
    root.getWorldQuaternion(unspin).invert();
  };
  // Metres over the ground root stands on, along its own axes. A scaled root keeps its scale out of the numbers.
  const size = root.getWorldScale(V()).y;
  const inside = p => p.applyMatrix4(inverse).multiplyScalar(size);
  const point = bone => { bone.updateWorldMatrix(true,false); return inside(bone.getWorldPosition(V())); };
  const heading = bone => { bone.updateWorldMatrix(true,false); return bone.getWorldQuaternion(new T.Quaternion()).premultiply(unspin); };
  ground();
  const rest = Object.fromEntries(Object.entries(bones).map(([key,bone]) => [key,{p:point(bone),q:heading(bone)}]));
  const far = (a,b) => a.distanceTo(b), between = (a,b) => V().subVectors(b,a);
  // Without a foot or a hand of its own a limb ends as far from its middle joint as that is from the first, or a little over the ground.
  for (const s of ['R','L']) {
    const thigh = rest['thigh'+s].p, calf = rest['calf'+s].p, upper = rest['upper'+s].p, lower = rest['lower'+s].p;
    rest['foot'+s] ??= {p:V(calf.x,Math.max(calf.y-far(thigh,calf),calf.y*.12),calf.z)};
    rest['hand'+s] ??= {p:lower.clone().add(between(upper,lower).setLength(far(upper,lower)*.9))};
  }
  const leg = {upper:far(rest.thighR.p,rest.calfR.p),lower:far(rest.calfR.p,rest.footR.p),rest:Math.abs(rest.footR.p.x)};
  const turnedAbout = middle ?? rest.hips.p.y*1.12;
  const meshes = [];
  root.traverse(n => { if (n.isSkinnedMesh) meshes.push(n); });
  const trunk = ['hips','spine','chest','neck','head','upperR','upperL','thighR','calfR','footR','thighL','calfL','footL'].map(key => bones[key]).filter(Boolean);
  // From each bone to the next ones, in its own space. Head, hands and feet are all body.
  const next = {hips:['spine','thighR','thighL'],spine:['chest','neck','head'],chest:['neck','head'],neck:['head'],upperR:['lowerR'],upperL:['lowerL'],lowerR:['handR'],lowerL:['handL'],thighR:['calfR'],thighL:['calfL'],calfR:['footR'],calfL:['footL']};
  const spans = new Map(Object.entries(next).filter(([key]) => bones[key]).map(([key,ends]) => {
    const end = ends.find(e => bones[e]) ?? ends[0], all = key === 'hips' ? ends : [end], bone = bones[key];
    // Without a foot or a hand of its own the last bone has it on its end.
    const tip = {calf:V(0,-.04,.2),lower:between(rest['lower'+key.at(-1)]?.p ?? V(),rest[end]?.p ?? V()).setLength(.15)}[key.slice(0,-1)];
    const own = p => bone.worldToLocal(root.localToWorld(p.clone().divideScalar(size)));
    return [bone,{reach:girth/bone.getWorldScale(V()).y,lines:[...all.map(e => new T.Line3(own(rest[key].p),own(rest[e].p))),...tip && !bones[end] ? [new T.Line3(own(rest[end].p),own(rest[end].p.clone().add(tip)))] : []]}];
  }));
  const fits = (bone, p) => { const span = spans.get(bone); return !span || span.lines.some(line => line.closestPointToPoint(p,true,work).distanceTo(p) < span.reach); };
  const skins = meshes.map(mesh => measureSkin(T,mesh,{carriers:trunk,loose,head:bones.head,headroom,fits}));
  const outer = skins.flatMap(skin => skin.outer), hull = bone => skins.flatMap(skin => skin.hulls.get(bone) ?? []);
  const limbs = ['R','L'].map(s => ['upper'+s,'lower'+s,'hand'+s].map(key => bones[key]).filter(Boolean).map(bone => ({bone,points:hull(bone)})));

  // From upright to head over heels: the whole body turned and tumbled about its middle.
  const over = new T.Quaternion(), lie = p => p.sub(work.set(0,turnedAbout,0)).applyQuaternion(over).add(work);
  const about = (x,y,z,degrees) => new T.Quaternion().setFromAxisAngle(V(x,y,z),degrees*rad);
  const aim = (bone, q) => { bone.quaternion.copy(heading(bone.parent).invert().multiply(q)); };
  const turned = (key, by) => aim(bones[key],over.clone().multiply(by).multiply(rest[key].q));
  // Rotation that takes (main, side) to another pair; only the direction of side around main counts.
  const frame = (a, b) => {
    const y = a.clone().normalize(), x = b.clone().addScaledVector(y,-b.dot(y)).normalize();
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,V().crossVectors(x,y)));
  };
  const upright = p => p.sub(work.set(0,turnedAbout,0)).applyQuaternion(over.clone().invert()).add(work);
  // Both bones of a limb, so that it ends at a point (told upright) and its joint stands out towards the pole.
  function limb(a, b, c, to, pole, hinge) {
    const from = upright(point(bones[a])), l1 = far(rest[a].p,rest[b].p), l2 = far(rest[b].p,rest[c].p);
    const way = between(from,to), reach = Math.min(Math.max(way.length(),Math.abs(l1-l2)+.01),(l1+l2)*.998);
    way.normalize();
    const along = (l1*l1-l2*l2+reach*reach)/(2*reach), out = pole.clone().addScaledVector(way,-pole.dot(way)).normalize();
    const joint = way.clone().multiplyScalar(along).addScaledVector(out,Math.sqrt(Math.max(0,l1*l1-along*along)));
    const lower = way.clone().multiplyScalar(reach).sub(joint), axis = V().crossVectors(out,way).multiplyScalar(-1);
    const old = V().crossVectors(hinge,between(rest[a].p,rest[c].p)).multiplyScalar(-1);
    for (const [key,next,built] of [[a,joint,between(rest[a].p,rest[b].p)],[b,lower,between(rest[b].p,rest[c].p)]])
      turned(key,frame(next,axis).multiply(frame(built,old).invert()));
  }
  function body(pose) {
    const {hips:[f,u],lean,twist,bank,nod,roll} = pose;
    const whole = about(0,0,1,bank).multiply(about(1,0,0,lean)).multiply(about(0,1,0,twist)), part = k => new T.Quaternion().slerp(whole,k);
    const at = lie(rest.hips.p.clone().add(V(0,u,f))).divideScalar(size).applyMatrix4(root.matrixWorld);
    bones.hips.position.copy(bones.hips.parent.worldToLocal(at));
    turned('hips',part(.3));
    turned('spine',bones.chest ? part(.65) : whole);
    if (bones.chest) turned('chest',whole);
    if (bones.neck) turned('neck',about(1,0,0,nod*.6).multiply(part(.45)));
    turned('head',about(1,0,0,nod).multiply(part(.2)));
    for (const [s,[ahead,up,right,pitch,toe]] of [['R',pose.right],['L',pose.left]]) {
      const ankle = rest['foot'+s].p.clone().add(model([ahead,right,up])), down = between(rest.hips.p,ankle);
      limb('thigh'+s,'calf'+s,'foot'+s,ankle,V(0,Math.max(0,down.z)+.05,1),V(0,0,1));
      if (bones['foot'+s]) turned('foot'+s,about(0,1,0,-toe).multiply(about(1,0,0,pitch)));
    }
    const {free,palm} = roll, left = model(free);
    // The left palm goes to a spot on the ground itself.
    left.lerp(upright(V(.16,.05,palm[0]).applyQuaternion(about(0,1,0,roll.turn))),palm[1]);
    limb('upperR','lowerR','handR',model(pose.hand),V(-.5,-.3,-.75),V(0,0,-1));
    limb('upperL','lowerL','handL',left,V(.5,-.3,-.75),V(0,0,-1));
  }
  function aimSword(pose) {
    if (sword) {
      const hilt = point(sword.object), way = model(pose.blade).normalize().applyQuaternion(over), low = hilt.y+way.y*sword.length;
      if (low < .05) way.multiplyScalar(sword.length).setY(.05-hilt.y).normalize();
      const now = V(0,1,0).applyQuaternion(heading(sword.object));
      aim(sword.object,new T.Quaternion().setFromUnitVectors(now,way).multiply(heading(sword.object)));
    }
  }
  // Heights over the ground, which rises along `ahead`.
  const ahead = V(), high = p => inside(p).y-p.dot(ahead);
  const lowestNow = () => { root.updateWorldMatrix(true,true); return lowest(outer,high,work); };
  function lift(by) {
    if (!Number.isFinite(by)) return; // no skin to measure (plain meshes on the bones): the height of the roll itself has to do
    bones.hips.position.copy(bones.hips.parent.worldToLocal(root.localToWorld(point(bones.hips).add(work.set(0,by,0)).divideScalar(size))));
    root.updateWorldMatrix(false,true);
  }
  // Turns a bone at its joint until what hangs on it is off the ground.
  function raise(parts) {
    const {bone} = parts[0], from = point(bone), low = V(), p = V();
    for (let i = 0; i < 12; i++) {
      let least = .005;
      for (const part of parts) for (const at of part.points) {
        const h = high(p.copy(at).applyMatrix4(part.bone.matrixWorld));
        if (h < least) { least = h; low.copy(p); }
      }
      if (least === .005) return;
      const was = between(from,low), long = was.length(), up = T.MathUtils.clamp(was.y+.005-least,-long,long), now = was.clone().setY(0);
      if (now.lengthSq() < 1e-8) now.set(0,0,1);
      now.setLength(Math.sqrt(Math.max(0,long*long-up*up))).setY(up);
      aim(bone,new T.Quaternion().setFromUnitVectors(was.normalize(),now.normalize()).multiply(heading(bone)));
      bone.updateWorldMatrix(false,true);
    }
  }
  // Soles that are modelled a little under the ground stay there.
  const standing = lowestNow();
  const moved = [...Object.values(bones),...sword ? [sword.object] : []];
  let kept = null;
  function release() {
    if (!kept) return;
    kept.forEach(([bone,q,p]) => { bone.quaternion.copy(q); bone.position.copy(p); });
    kept = null;
  }
  const still = {right:[0,0,0,0,0,0],left:[0,0,0,0,0,0],hips:[0,0,0]};
  return {
    bones,
    // Call it in every frame before the animation of the floor runs (mixer.update). apply() begins with it too, but by then it would
    // put the pose of the last frame over the one the animation has just set.
    release,
    // roll: {share, back, turn} of createRoll().step(), or null when there is none. grade: how much the ground rises per metre the
    // way the body looks. narrow: 0 to 1, how much the sword has to stand up beside a wall.
    apply(roll, {grade = 0, narrow = 0} = {}) {
      release();
      if (!roll) return null;
      ground();
      const held = foldSword(rollAt(roll.share,{spec:{leg},back:roll.back,turn:roll.turn},still,still),narrow);
      const pose = rollPose(still,{hand:held.hand,blade:held.blade,lean:0,twist:0},{...held,grade},sword?.length ?? 0), {hold,own} = held;
      kept = moved.map(bone => [bone,bone.quaternion.clone(),bone.position.clone()]);
      over.copy(about(0,1,0,held.turn)).multiply(about(1,0,0,held.flip));
      ahead.set(0,0,1).applyAxisAngle(V(0,1,0),held.turn*rad).multiplyScalar(grade);
      body(pose);
      // Whatever is lowest lies on the ground.
      lift(standing-lowestNow());
      for (const parts of limbs) for (let i = parts.length-1; i >= 0; i--) raise(parts.slice(i));
      aimSword(pose);
      // In the first and the last part the pose of the animation goes over into the roll and back.
      const share = Math.min(hold,own);
      if (share < 1) {
        for (const [bone,q,p] of kept) { bone.quaternion.slerpQuaternions(q,bone.quaternion.clone(),share); bone.position.lerpVectors(p,bone.position.clone(),share); }
        ahead.multiplyScalar(share);
        lift(Math.max(0,standing-lowestNow()));
      }
      after({...pose,share:roll.share,back:roll.back});
      return pose;
    }
  };
}
