// Puts the character-space poses of moves.js on the two skeletons. Both models face +Z, so [forward, right, up] is (-right, up, forward).
import * as T from 'three';
import { elbow } from './ik.js';
import { middle, onChest } from './moves.js';
import { roll } from './gait.js';
import { lowest, measureSkin } from '../../shared/roll/skin-hull.js';

const V = (...a) => new T.Vector3(...a);
const model = ([f,r,u]) => V(-r,u,f);
const space = v => [v.z,-v.x,v.y];
const rad = Math.PI/180;
const {clamp,lerp,smoothstep} = T.MathUtils;
const unit = new T.Quaternion();

// wrist: from the wrist to the middle of the grip along the hand and into the palm. away: the free hand on the chest,
// at rest and while the right shoulder is pulled back or driven forward.
const rigs = {
  native:{
    names:{hips:'Pelvis',spine:'Spine',chest:'Chest',neck:'Neck',head:'Head',collar:'ClavicleR',upper:'ArmR',lower:'ForearmR',hand:'HandR',
      fingers:'FingersR',thumb:'ThumbR',offUpper:'ArmL',offLower:'ForearmL',offHand:'HandL',offFingers:'FingersL',offThumb:'ThumbL',
      thighR:'ThighR',calfR:'CalfR',footR:'FootR',toeR:'ToeR',thighL:'ThighL',calfL:'CalfL',footL:'FootL',toeL:'ToeL'},
    palm:[.078,.021],curl:{fingers:1.15,thumb:.5},
    away:{rest:[.16,-.33,.99],back:[.3,-.3,1.12],forward:[-.04,-.36,.93]},
    sheath:{bone:'chest',mouth:[-.143,.155,1.41],tip:[-.135,-.33,.6],out:[-1,0,0]}
  },
  generated:{
    palm:[.07,.022],curl:{fingers:1.2,tips:1.25,thumb:.45},
    away:{rest:[.02,-.34,.97],back:[.22,-.32,1.08],forward:[-.3,-.42,1.06]},
    sheath:{bone:'hips',mouth:[.06,-.185,.895],tip:[-.2,-.285,.44],out:[0,-1,0],short:true}
  }
};

// The generated skeleton puts the elbow beside the arm and has no hands or feet. Both matter once the arm holds a sword.
const joint = {shoulder:[-.165,1.255,-.003],elbow:[-.315,1.08,.035],wrist:[-.428,.957,.057],knuckle:[-.474,.893,.068],middle:[-.494,.862,.074],
  thumb:[-.443,.925,.085],ankle:[-.107,.085,.015],ball:[-.107,.02,.115]};
function refine(group, b) {
  let mesh;
  group.traverse(n => { if (n.isSkinnedMesh) mesh = n; });
  const {skeleton} = mesh, {bones} = skeleton, at = Object.fromEntries(Object.entries(joint).map(([k,v]) => [k,V(...v)]));
  const held = bones.map(bone => [bone,bone.quaternion.clone(),bone.position.clone()]);
  skeleton.pose();
  const add = (parent,point,origin) => {
    const bone = new T.Bone();
    bone.position.subVectors(point,origin);
    parent.add(bone);
    bones.push(bone);
    return bone;
  };
  const mirrored = v => V(-v.x,v.y,v.z);
  const spineAt = b.spine.getWorldPosition(V()).applyMatrix4(group.matrixWorld.clone().invert());
  for (const [side,flip] of [['right',v => v.clone()],['left',mirrored]]) {
    b[side+'Arm'].position.subVectors(flip(at.shoulder),spineAt);
    b[side+'ForeArm'].position.subVectors(flip(at.elbow),flip(at.shoulder));
  }
  const hand = add(b.rightForeArm,at.wrist,at.elbow), fingers = add(hand,at.knuckle,at.wrist), tips = add(fingers,at.middle,at.knuckle);
  const thumb = add(hand,at.thumb,at.wrist), offHand = add(b.leftForeArm,mirrored(at.wrist),mirrored(at.elbow));
  const offFingers = add(offHand,mirrored(at.knuckle),mirrored(at.wrist)), offTips = add(offFingers,mirrored(at.middle),mirrored(at.knuckle));
  // The skirt hangs from the hips in six panels, like the coat of the other skeleton.
  const hipsAt = V(0,.82,0), panels = ['Front','Side','Back'].flatMap((name,k) => [['R',-1],['L',1]].map(([s,x]) =>
    ({name,s,x,bone:add(b.hips,V(x*[.1,.17,.1][k],.8,[.09,0,-.11][k]),hipsAt)})));
  const cased = new T.Line3(V(.18,.9,.06),V(.29,.42,-.21)), near = V();
  const knee = {R:V(-.1115,.4264,0),L:V(.1115,.4264,0)};
  const footR = add(b.rightLowerLeg,at.ankle,knee.R), footL = add(b.leftLowerLeg,mirrored(at.ankle),knee.L);
  const toeR = add(footR,at.ball,at.ankle), toeL = add(footL,mirrored(at.ball),mirrored(at.ankle));
  group.updateMatrixWorld(true);
  const toGroup = group.matrixWorld.clone().invert();
  skeleton.boneInverses = bones.map(bone => toGroup.clone().multiply(bone.matrixWorld).invert());
  skeleton.dispose();
  skeleton.init();

  const {position,skinIndex,skinWeight} = mesh.geometry.attributes, index = bone => bones.indexOf(bone), p = V();
  const along = (a,c) => { const d = V().subVectors(c,a); const l = d.lengthSq(); return q => V().subVectors(q,a).dot(d)/l*Math.sqrt(l); };
  const chain = [[b.rightArm,null],[b.rightForeArm,along(at.elbow,at.wrist),.035],[hand,along(at.wrist,at.knuckle),.014],
    [fingers,along(at.knuckle,at.middle),.007],[tips,along(at.middle,V(-.503,.834,.085)),.007]];
  const other = [b.leftArm,b.leftForeArm,offHand,offFingers,offTips];
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position,i);
    const set = list => {
      list.sort((x,y) => y[1]-x[1]).length = 4;
      const sum = list.reduce((s,e) => s+(e?.[1] ?? 0),0);
      for (let j = 0; j < 4; j++) { skinIndex.setComponent(i,j,list[j] ? index(list[j][0]) : 0); skinWeight.setComponent(i,j,(list[j]?.[1] ?? 0)/sum); }
    };
    const now = [0,1,2,3].map(j => [bones[skinIndex.getComponent(i,j)],skinWeight.getComponent(i,j)]).filter(e => e[1] > 0);
    const sideways = p.x < 0 ? [b.rightArm,b.rightForeArm] : [b.leftArm,b.leftForeArm];
    const arm = now.reduce((s,[bone,w]) => s+(sideways.includes(bone) ? w : 0),0);
    if (arm > 0) {
      const q = p.x < 0 ? p : mirrored(p), parts = [arm];
      const isThumb = q.z > .083 && q.distanceTo(at.thumb) < .075 && chain[2][1](q) > -.005 && V().subVectors(q,at.knuckle).dot(V(1,-.3,.5)) > .012;
      chain.slice(1,isThumb ? 3 : 5).forEach(([,measure,soft],k) => {
        const on = smoothstep(measure(q),-soft,soft)*parts[k];
        parts[k] -= on;
        parts.push(on);
      });
      const owners = p.x < 0 ? chain.map(c => c[0]) : other;
      const list = parts.map((w,k) => [owners[k],w]);
      if (isThumb && p.x < 0) list.push([thumb,list[2][1]]), list[2][1] = 0;
      set([...now.filter(([bone]) => !sideways.includes(bone)),...list].filter(e => e[1] > .001));
    } else if (p.y > .36 && p.y < .84) {
      const loose = smoothstep(Math.hypot(Math.abs(p.x)-.1115,p.z),lerp(.085,.108,(p.y-.42)/.4),lerp(.1,.13,(p.y-.42)/.4));
      if (!loose) continue;
      const stiff = 1-smoothstep(cased.closestPointToPoint(p,true,near).distanceTo(p),.05,.07);
      const fall = loose*(1-stiff)*(1-smoothstep(p.y,.68,.84)), left = smoothstep(p.x,-.012,.012);
      const front = smoothstep(p.z,.01,.1), back = smoothstep(-p.z,.01,.11);
      const share = {Front:front,Back:back,Side:1-front-back};
      const list = [...now.map(([bone,w]) => [bone,w*(1-loose)]),[b.hips,loose-fall],
        ...panels.map(({name,s,bone}) => [bone,fall*share[name]*(s === 'L' ? left : 1-left)])];
      set(list.filter(e => e[1] > .001));
    } else if (p.y < .13) {
      const on = 1-smoothstep(p.y,.055,.125), [leg,foot,toe] = p.x < 0 ? [b.rightLowerLeg,footR,toeR] : [b.leftLowerLeg,footL,toeL];
      const tip = on*smoothstep(p.z,.095,.135);
      set([[leg,1-on],[foot,on-tip],[toe,tip]].filter(e => e[1] > 0));
    }
  }
  skinIndex.needsUpdate = skinWeight.needsUpdate = true;
  for (const [bone,q,where] of held) { bone.quaternion.copy(q); if (bone === b.hips) bone.position.copy(where); }
  return {panels,hips:b.hips,spine:b.spine,chest:b.spine,head:b.head,upper:b.rightArm,lower:b.rightForeArm,hand,fingers,tips,thumb,
    offUpper:b.leftArm,offLower:b.leftForeArm,offHand,offFingers,offTips,thighR:b.rightUpperLeg,calfR:b.rightLowerLeg,footR,toeR,
    thighL:b.leftUpperLeg,calfL:b.leftLowerLeg,footL,toeL};
}

// Rotation that takes the pair (main, side) to another pair. Only the direction of side around main counts.
function frame(a, b) {
  const y = a.clone().normalize(), x = b.clone().addScaledVector(y,-b.dot(y)).normalize();
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,V().crossVectors(x,y)));
}
const turn = (from, to) => to.multiply(from.invert());

export function createPoser(body, hero, {sole}) {
  const {group} = body, rig = body.rig ?? rigs[body.isProceduralRig ? 'generated' : 'native'];
  const home = {parent:group.parent,q:group.quaternion.clone(),p:group.position.clone()};
  group.removeFromParent();
  group.quaternion.identity();
  group.updateMatrixWorld(true);
  const {panels,...bones} = body.isProceduralRig ? refine(group,body.bones)
    : Object.fromEntries(Object.entries(rig.names).map(([k,name]) => [k,body.model.getObjectByName(name)]));
  body.updatePose({speed:0,time:0,walkPhase:0,turnBank:0});
  group.updateMatrixWorld(true);
  const where = bone => bone.getWorldPosition(V()), facing = bone => bone.getWorldQuaternion(new T.Quaternion());
  const rest = Object.fromEntries(Object.entries(bones).map(([k,bone]) => [k,{p:where(bone),q:facing(bone),local:bone.quaternion.clone()}]));
  const size = rest.hand.p.distanceTo(rest.lower.p), upper = rest.upper.p.distanceTo(rest.lower.p);
  const offSize = rest.offHand.p.distanceTo(rest.offLower.p);
  const side = V(0,0,1);
  // Both arms by side: 1 is the right one. The left hand is the mirror image, so what turns around an axis turns the other way.
  const arm = Object.fromEntries([[1,['upper','lower','hand','fingers','tips','thumb']],[-1,['offUpper','offLower','offHand','offFingers','offTips','offThumb']]].map(([s,keys]) => {
    const along = V().subVectors(rest[keys[3]].p,rest[keys[2]].p).normalize();
    return [s,{keys,along,palm:V().crossVectors(side,along).multiplyScalar(s).normalize(),grip:new T.Object3D(),side:null,size:s > 0 ? size : offSize}];
  }));
  const coat = panels?.map(({name,s,x,bone}) => ({name,s,out:-x,bones:[bone]})) ?? ['Front','Back','Side'].flatMap(name => [['R',1],['L',-1]].map(([s,out]) => ({name,s,out,
    bones:[1,2,3].map(i => body.model.getObjectByName(name+i+s)).filter(Boolean)})));
  coat.forEach(c => { c.rest = c.bones.map(bone => bone.quaternion.clone()); });

  const {grip} = arm[1], sheath = new T.Object3D();
  for (const s of [1,-1]) {
    const hand = bones[arm[s].keys[2]];
    hand.add(arm[s].grip);
    arm[s].grip.scale.divide(hand.getWorldScale(V()));
  }
  if (rig.sheath) {
    const {bone,mouth,tip,out} = rig.sheath, y = model(mouth).sub(model(tip)).normalize(), holder = bones[bone];
    sheath.position.copy(model(mouth));
    const z = model(out).addScaledVector(y,-model(out).dot(y)).normalize();
    sheath.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(V().crossVectors(y,z),y,z));
    group.add(sheath);
    sheath.updateMatrixWorld(true);
    holder.attach(sheath);
  }
  // For a roll: the outermost points of the skin. The coat and the hair are not part of the body.
  let hulls = null, outer = [];
  function measure() {
    let mesh;
    group.traverse(n => { if (n.isSkinnedMesh) mesh ??= n; });
    // Long hair is laid on the ground by its own chains (xi-sway.js); its roots are no part of the head.
    ({hulls,outer} = measureSkin(T,mesh,{carriers:carriers.filter(key => bones[key]).map(key => bones[key]),loose:/Mane|Lock/,head:bones.head,headroom,position:mesh.geometry.userData.built}));
  }
  const cased = {q:sheath.quaternion.clone(),p:sheath.position.clone(),long:rig.sheath ? model(rig.sheath.mouth).distanceTo(model(rig.sheath.tip)) : 0};
  group.quaternion.copy(home.q);
  home.parent?.add(group);

  // Everything below works in model space: the group is treated as if it stood at the origin.
  const inverse = new T.Matrix4(), spin = new T.Quaternion();
  const point = bone => { bone.updateWorldMatrix(true,false); return where(bone).applyMatrix4(inverse); };
  const heading = bone => { bone.updateWorldMatrix(true,false); return facing(bone).premultiply(spin); };
  const aim = (bone, q) => bone.quaternion.copy(heading(bone.parent).invert().multiply(q));
  const turned = (key, by) => aim(bones[key],by.clone().multiply(rest[key].q));
  const armBones = ['collar','upper','lower','hand','fingers','tips','thumb','offUpper','offLower','offHand','offFingers','offTips','offThumb'].filter(k => bones[k]);
  const hinge = V(-1,0,0);

  // Part of the roll from one rotation to another around the bone they share. Past half a turn the short way changes
  // sides, so the bone rolls over in a few steps.
  let rolls = {};
  const paired = {};
  let turnOver = Math.PI;
  function rolled(key, start, end, axis, share) {
    const by = end.clone().multiply(start.clone().invert()), along = axis.clone().normalize();
    const angle = 2*Math.atan2(V(by.x,by.y,by.z).dot(along),by.w), short = Math.atan2(Math.sin(angle),Math.cos(angle));
    // A little past half a turn it keeps its side.
    const long = short-Math.sign(short)*2*Math.PI, last = rolls[key] ?? short*share;
    const goal = share*(Math.abs(long) < 1.35*Math.PI && Math.abs(long*share-last) < Math.abs(short*share-last) ? long : short);
    rolls[key] = last+clamp(goal-last,-turnOver,turnOver);
    return start.premultiply(new T.Quaternion().setFromAxisAngle(along,rolls[key]));
  }
  function limb(a, b, from, to, lengths, pole, share) {
    const {joint:mid} = elbow(space(from),space(to),...lengths,space(pole)), knee = model(mid);
    const u = knee.clone().sub(from), l = to.clone().sub(knee), ru = V().subVectors(rest[b].p,rest[a].p);
    const normal = V().crossVectors(u,l);
    if (normal.lengthSq() < 1e-8) normal.copy(hinge);
    const swing = new T.Quaternion().setFromUnitVectors(ru.clone().normalize(),u.clone().normalize());
    turned(a,share === 1 ? turn(frame(ru,rig.knee ?? hinge),frame(u,normal)) : rolled(a,swing,turn(frame(ru,hinge),frame(u,normal)),u,share));
    return {knee,u,l,normal};
  }
  // The blade lies in the plane of forearm and hand. The wrist bends up to 30 degrees, the grip slants in the fist for the rest.
  function hold(f, blade, s, bare, before) {
    const cross = blade.clone().addScaledVector(f,-blade.dot(f)), open = Math.atan2(cross.length(),blade.dot(f));
    const up = V(.25*s,.9,.1);
    cross.addScaledVector(up.addScaledVector(f,-up.dot(f)),.22).normalize();
    // With the blade in line with the forearm the palm has no side of its own, so it turns over a few steps.
    if (before) {
      const last = before.clone().addScaledVector(f,-before.dot(f)).normalize(), angle = last.angleTo(cross);
      if (angle > turnOver) cross.copy(last.applyAxisAngle(f,turnOver*(Math.sign(V().crossVectors(last,cross).dot(f)) || 1)));
    }
    const bend = bare ? 0 : clamp(open-65*rad,-30*rad,30*rad);
    const side = cross.clone(), main = f.clone().multiplyScalar(Math.cos(bend)).addScaledVector(cross,Math.sin(bend));
    const across = cross.multiplyScalar(Math.cos(bend)).addScaledVector(f,-Math.sin(bend));
    return {main,across,side,palm:V().crossVectors(across,main).multiplyScalar(s)};
  }
  // The ground under the feet is level zero of what the group stands in, and on stairs or a slope it goes on rising with `rise`
  // while he rolls. Heights over it, and points lifted to a height.
  const sky = V(), hung = V(), rise = V();
  const headed = by => V(0,0,1).applyQuaternion(home.q).applyAxisAngle(V(0,1,0),by*rad);
  const highOf = p => hung.copy(p).applyMatrix4(group.matrix).y-hung.dot(rise);
  function above(p, height) {
    const lack = height-highOf(p);
    return lack > 0 ? p.addScaledVector(sky.set(0,1,0).applyQuaternion(spin),lack) : p;
  }
  const carriers = ['hips','spine','chest','neck','head','collar','offCollar','upper','offUpper','thighR','calfR','footR','toeR','thighL','calfL','footL','toeL'];
  const headroom = .022;
  // Lays the body on the ground: whatever is lowest touches it. The head stays off it.
  function settle() {
    if (!hulls) measure();
    bones.hips.updateWorldMatrix(false,true);
    group.position.y -= lowest(outer,p => highOf(p.applyMatrix4(inverse)),hung);
    group.updateMatrix();
    group.updateWorldMatrix(false,false);
    inverse.copy(group.matrixWorld).invert();
  }
  // Head over heels the scabbard swings out level to the left, or its end would dig into the ground.
  function gather(share) {
    sheath.quaternion.copy(cased.q);
    sheath.position.copy(cased.p);
    if (!share) return;
    sheath.updateWorldMatrix(true,false);
    const end = V(0,-cased.long,0).applyMatrix4(sheath.matrixWorld).applyMatrix4(inverse), top = point(sheath), was = end.clone().sub(top).normalize();
    const now = was.clone().lerp(model([.12,-1,.04]).normalize(),share).normalize(), swing = new T.Quaternion().setFromUnitVectors(was,now);
    sheath.quaternion.premultiply(q0(sheath,swing));
    const least = Math.min(highOf(top),highOf(top.clone().addScaledVector(now,cased.long)));
    if (least < .03) sheath.position.copy(top.addScaledVector(sky.set(0,1,0).applyQuaternion(spin),.03-least).applyMatrix4(group.matrixWorld).applyMatrix4(sheath.parent.matrixWorld.clone().invert()));
  }
  const about = (x,y,z,degrees) => new T.Quaternion().setFromAxisAngle(V(x,y,z),degrees*rad);
  function torso({hips:[f,u,r],lean,twist,yaw,tilt,bank,nod = 0,cock = 0}) {
    const whole = about(0,0,1,bank).multiply(about(1,0,0,lean)).multiply(about(0,1,0,twist));
    const low = about(0,1,0,yaw).multiply(about(0,0,1,-tilt)), part = (k,own = 0) => unit.clone().slerp(low,own).multiply(unit.clone().slerp(whole,k));
    const hips = rest.hips.p.clone().add(model([f,r,u]));
    bones.hips.parent.updateWorldMatrix(true,false);
    bones.hips.position.copy(hips.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,bones.hips.parent.matrixWorld).invert()));
    turned('hips',part(.3,1));
    if (bones.spine !== bones.chest) turned('spine',part(.65,.5));
    turned('chest',whole);
    if (bones.neck) turned('neck',about(1,0,0,nod*.6).multiply(part(.45)));
    // cock: the head leans to one side (degrees, towards its own right positive), for a picture.
    turned('head',about(0,0,1,cock).multiply(about(1,0,0,nod)).multiply(part(.2)));
  }
  // foot: [forward, up, right] from standing, pitch with toes down positive, toes out to the right, bend of the toes.
  function leg(s, [f,u,r,pitch,toe,bend]) {
    const hip = point(bones['thigh'+s]), spin = about(0,1,0,-toe);
    const lengths = [rest['thigh'+s].p.distanceTo(rest['calf'+s].p),rest['calf'+s].p.distanceTo(rest['foot'+s].p)];
    const most = (lengths[0]+lengths[1])*.997;
    const stand = (slope,curl) => {
      const [on,rise] = roll(sole,slope,curl);
      return rest['foot'+s].p.clone().add(model([f,r,u+rise])).add(V(0,0,on).applyQuaternion(spin));
    };
    let slope = pitch, curl = bend, ankle = stand(slope,curl);
    // A leg that cannot reach its spot behind the hip rolls a little further over the toes.
    while (ankle.distanceTo(hip) > most && slope < pitch+30) {
      const next = slope+.5, bent = clamp(next,bend,sole.bend), higher = stand(next,bent);
      if (higher.distanceTo(hip) >= ankle.distanceTo(hip)) break;
      [slope,curl,ankle] = [next,bent,higher];
    }
    // The knee points ahead of the leg whichever way the leg hangs, and turns with its foot: a foot turned out or in
    // (as the hero turns on the spot) takes the knee with it, so the shin never twists against the foot.
    const aside = V(0,1,0), open = -clamp(toe,-75,75)*rad, down = ankle.clone().sub(hip).normalize().applyAxisAngle(aside,-open);
    const pole = V(s === 'R' ? -.04 : .04,down.z,-down.y).applyAxisAngle(aside,open);
    const {l,normal} = limb('thigh'+s,'calf'+s,hip,ankle,lengths,pole,1);
    turned('calf'+s,turn(frame(V().subVectors(rest['foot'+s].p,rest['calf'+s].p),hinge.clone().negate()),frame(l,normal)));
    turned('foot'+s,spin.clone().multiply(about(1,0,0,slope)));
    if (bones['toe'+s]) turned('toe'+s,spin.multiply(about(1,0,0,slope-curl)));
  }
  // An arm without a sword, swung from the shoulder.
  function freeArm(side, {swing,bend,out,curl}, twist) {
    const [a,b,c] = side > 0 ? ['upper','lower','hand'] : ['offUpper','offLower','offHand'], from = point(bones[a]);
    const hang = (angle,wide) => V(-side*Math.sin(wide*rad),-Math.cos(wide*rad)*Math.cos(angle*rad),Math.cos(wide*rad)*Math.sin(angle*rad));
    const chest = about(0,1,0,twist*.5), lengths = [rest[a].p.distanceTo(rest[b].p),rest[b].p.distanceTo(rest[c].p)];
    const u = hang(swing,out).applyQuaternion(chest), l = hang(swing+bend,out*.5-bend*.16-Math.max(0,swing)*.2).applyQuaternion(chest);
    const wrist = from.clone().addScaledVector(u,lengths[0]).addScaledVector(l,lengths[1]);
    const done = limb(a,b,from,wrist,lengths,u,.7);
    const fore = turn(frame(V().subVectors(rest[c].p,rest[b].p),hinge),frame(done.l,done.normal));
    turned(b,fore);
    closeHand(side,fore,done.l,done.normal,curl);
  }
  // Palm towards the body, fingers as far closed as the stride asks for.
  function closeHand(side, fore, along, normal, curl) {
    const keys = side > 0 ? ['hand','fingers','tips','thumb'] : ['offHand','offFingers','offTips','offThumb'];
    turned(keys[0],fore);
    const axis = V().crossVectors(along,normal).cross(along).normalize();
    keys.slice(1).forEach((key,i) => { if (bones[key]) turned(key,new T.Quaternion().setFromAxisAngle(axis,-curl*[1,1.9,.4][i]*rad).multiply(fore)); });
  }
  // `to` gives the hand and what it points. lift: how far the elbow is raised, 0 hangs down, 1 is level. A bare hand points along the forearm, closed as far as `fist` says.
  function swordArm(s, to, twist, fist, lift = 0) {
    const target = model(to.hand), blade = model(to.blade).normalize(), {keys,along,size} = arm[s], [a,b,c] = keys, bare = fist !== undefined;
    const collar = s > 0 ? 'collar' : 'offCollar';
    if (bones[collar]) {
      const reach = target.clone().sub(point(bones[a])).normalize();
      const chest = heading(bones.chest).multiply(rest.chest.q.clone().invert());
      const hang = V(-.3*s,-.95,0).normalize().applyQuaternion(chest);
      turned(collar,unit.clone().slerp(new T.Quaternion().setFromUnitVectors(hang,reach),.16).multiply(chest));
    }
    const from = point(bones[a]), raised = (target.y-from.y)/(upper+size), by = twist*rad;
    const pole = V(0,lift-.7,.9*raised-.2).applyAxisAngle(V(0,1,0),by).add(V(-.5*s,0,0).applyAxisAngle(V(0,1,0),by));
    let f = target.clone().sub(from).normalize(), grasp, wrist;
    const reach = () => { wrist = target.clone().addScaledVector(grasp.main,-rig.palm[0]).addScaledVector(grasp.palm,-rig.palm[1]); };
    // The forearm and the hand follow from each other. Each round goes half of the way, or with the blade nearly along the forearm they
    // would swing to and fro and the blade would show its flat and its edge in turn. How fast the palm may turn counts only at the end.
    for (let i = 0; i < 8; i++) {
      grasp = hold(f,blade,s,bare);
      reach();
      const {joint:mid} = elbow(space(from),space(wrist),upper,size,space(pole));
      const next = wrist.clone().sub(model(mid)).normalize();
      f = i ? f.lerp(next,.5).normalize() : next;
    }
    grasp = hold(f,blade,s,bare,arm[s].side);
    reach();
    arm[s].side = grasp.side;
    const {l,normal} = limb(a,b,from,wrist,[upper,size],pole,.6);
    const full = turn(frame(along,side),frame(grasp.main,grasp.across));
    const fore = turn(frame(V().subVectors(rest[c].p,rest[b].p),hinge),frame(l,normal));
    // Half of the hand's roll is taken by the forearm.
    const roll = turn(frame(V().subVectors(rest[c].p,rest[b].p),side),frame(l,grasp.across));
    turned(b,rolled(b,fore,roll,l,.5));
    turned(c,full);
    for (const [name,whole] of Object.entries(rig.curl)) {
      const key = keys[['fingers','tips','thumb'].indexOf(name)+3], angle = bare ? whole*fist/90 : whole;
      if (!bones[key]) continue;
      const axis = (name === 'thumb' ? grasp.main.clone().negate() : grasp.across.clone()).multiplyScalar(s);
      const base = heading(bones[key].parent), still = rest[key].q.clone().premultiply(full);
      const extra = name === 'tips' ? rig.curl.fingers*(bare ? fist/90 : 1)+angle : angle;
      bones[key].quaternion.copy(base.invert().multiply(new T.Quaternion().setFromAxisAngle(axis,extra)).multiply(still));
    }
    return grasp;
  }
  // The sword lies in the palm wherever the hand is by now, and points exactly where the pose wants it.
  function take({main}, blade, s = 1) {
    const {keys,along,palm,grip} = arm[s], key = keys[2], hand = bones[key];
    hand.updateWorldMatrix(true,false);
    const held = heading(hand).multiply(rest[key].q.clone().invert());
    const spot = along.clone().multiplyScalar(rig.palm[0]).addScaledVector(palm,rig.palm[1]).applyQuaternion(held).add(point(hand));
    grip.position.copy(spot.applyMatrix4(group.matrixWorld).applyMatrix4(hand.matrixWorld.clone().invert()));
    const x = main.clone().addScaledVector(blade,-main.dot(blade)).normalize();
    const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,blade,V().crossVectors(x,blade)));
    grip.quaternion.copy(heading(hand).invert().multiply(q));
  }
  // Where a sword points. In a roll its point stays off the ground.
  function edge(pose, blade, key) {
    const way = model(blade).normalize();
    if (!pose.roll) return way;
    const hilt = point(bones[key]), tip = hilt.clone().addScaledVector(way,pose.roll.reach+.1);
    return above(tip,.05).sub(hilt).normalize();
  }
  // freeHand: where an empty left hand is, on the chest. freeCurl: how far it is closed, in degrees.
  function leftArm(pose) {
    const k = pose.twist/42, {away} = rig, to = away[k > 0 ? 'forward' : 'back'], share = Math.min(1,Math.abs(k));
    const hand = model(onChest(hero,pose,pose.freeHand ?? away.rest.map((v,i) => lerp(v,to[i],share)))), from = point(bones.offUpper);
    if (pose.roll) {
      const {free,palm,hold} = pose.roll;
      hand.lerp(model(free),hold);
      // The palm goes to a spot on the ground itself.
      const ahead = headed(pose.roll.turn);
      const spot = V(0,.04+rise.dot(ahead)*palm[0],0).addScaledVector(ahead,palm[0]).addScaledVector(V(-ahead.z,0,ahead.x),-.16);
      hand.lerp(spot.applyMatrix4(group.matrix.clone().invert()),palm[1]*hold);
      above(hand,.04);
    }
    const length = rest.offUpper.p.distanceTo(rest.offLower.p);
    const {l,normal} = limb('offUpper','offLower',from,hand,[length,offSize],V(.5,-.3,-.75),.5);
    const ahead = frame(V().subVectors(rest.offHand.p,rest.offLower.p),hinge);
    const fore = turn(ahead,frame(l,normal));
    turned('offLower',fore);
    closeHand(-1,fore,l,normal,pose.freeCurl ?? 22);
    if (pose.roll?.palm[1]) {
      // Flat on the ground, the fingers ahead.
      const {along,palm} = arm[-1], down = V(0,-1,0).applyQuaternion(spin), ahead = headed(pose.roll.turn);
      ahead.applyQuaternion(group.quaternion.clone().invert()).applyAxisAngle(down,-.5);
      const flat = turn(frame(along,palm),frame(ahead,down)), share = pose.roll.palm[1]*pose.roll.hold;
      for (const key of ['offHand','offFingers','offTips','offThumb']) if (bones[key]) aim(bones[key],heading(bones[key]).slerp(flat.clone().multiply(rest[key].q),share));
    }
    if (!pose.off) return null;
    // A skill that uses the left arm leads it away from there.
    const bent = arm[-1].keys.filter(k => bones[k]), usual = bent.map(k => bones[k].quaternion.clone());
    const grasp = swordArm(-1,{hand:pose.offHand,blade:pose.offBlade},pose.twist,pose.fist);
    bent.forEach((k,i) => bones[k].quaternion.copy(usual[i].slerp(bones[k].quaternion,pose.off)));
    return grasp;
  }
  // Both hands on one shaft: `both` is how far along it the left hand is from the right one, and how much it holds on
  // (0 to 1), and how far its elbow is lifted. It is set last and on the shaft itself, so no limit on the turning of an arm can pull it off.
  function pairUp({both:[along,share,lift],twist}) {
    grip.updateWorldMatrix(true,false);
    const to = new T.Matrix4().multiplyMatrices(inverse,grip.matrixWorld), bent = ['offCollar',...arm[-1].keys].filter(k => bones[k]);
    const usual = bent.map(k => bones[k].quaternion.clone()), alone = rolls;
    rolls = paired;
    swordArm(-1,{hand:space(V(0,along,0).applyMatrix4(to)),blade:space(V(0,1,0).transformDirection(to))},twist,undefined,lift);
    rolls = alone;
    if (share < 1) bent.forEach((k,i) => bones[k].quaternion.copy(usual[i].slerp(bones[k].quaternion,share)));
  }
  // Lifts a panel, a hand or a finger off the ground at its hinge, and with it the bones that hang on it.
  function spread(bone, over = .012, along = [bone]) {
    for (let i = 0; i < 12; i++) {
      const from = point(bone), low = V();
      let least = over;
      for (const part of along) {
        part.updateWorldMatrix(true,false);
        for (const p of hulls.get(part) ?? []) {
          const h = highOf(hung.copy(p).applyMatrix4(part.matrixWorld).applyMatrix4(inverse));
          if (h < least) { least = h; low.copy(hung.copy(p).applyMatrix4(part.matrixWorld).applyMatrix4(inverse)); }
        }
      }
      if (least === over) return;
      const was = low.sub(from), length = was.length();
      // To the height it needs, along the way it already leans; what hangs straight down would not move otherwise.
      sky.set(0,1,0).applyQuaternion(spin);
      const down = was.dot(sky), goal = clamp(down+over-least,-length,length), side = was.clone().addScaledVector(sky,-down);
      if (side.lengthSq() < 1e-8) side.set(0,0,-1).addScaledVector(sky,sky.z);
      const now = side.setLength(Math.sqrt(Math.max(0,length*length-goal*goal))).addScaledVector(sky,goal);
      bone.quaternion.premultiply(q0(bone,new T.Quaternion().setFromUnitVectors(was.normalize(),now.normalize())));
    }
  }
  // The tails of a coat give way to the calf and the boot that a step kicks up behind. Seen from the side, a tail is the line
  // through its joints down to the hem; whatever would stand out behind that line bends it back, first at the hips, then lower down.
  // All its hinges turn about the same axis, so this is worked out on plain numbers and the bones are turned once at the end.
  let give = 0, boots = null, kicked = 0, kick = null;
  const tails = coat.filter(c => c.name === 'Back' && c.bones.length > 1);
  const shares = {2:[.45,1],3:[.3,.6,1]}, thick = .05, below = .24, seen = new T.Matrix4();
  // Points within a centimetre of one another say the same.
  const sparse = points => points.filter((p,i) => !points.slice(0,i).some(q => q.distanceTo(p) < .01));
  // Where the skin of calves and boots is: x, y, z of one point after another.
  function kicks() {
    if (!boots) {
      boots = ['calfR','footR','toeR','calfL','footL','toeL'].filter(k => bones[k]).map(k => [bones[k],sparse(hulls.get(bones[k]) ?? []).flatMap(p => p.toArray())]);
      kick = new Float64Array(boots.reduce((sum,[,at]) => sum+at.length,0));
    }
    kicked = 0;
    let above;
    for (const [bone,at] of boots) {
      bone.updateWorldMatrix(bone.parent !== above,false);
      above = bone;
      const e = seen.multiplyMatrices(inverse,bone.matrixWorld).elements;
      for (let i = 0; i < at.length; i += 3) for (let row = 0; row < 3; row++) kick[kicked++] = e[row]*at[i]+e[4+row]*at[i+1]+e[8+row]*at[i+2]+e[12+row];
    }
  }
  // The joints of a tail and its hem.
  function trace(c) {
    c.hem ??= Math.max(...hulls.get(c.bones.at(-1)).map(p => p.y));
    c.line = c.bones.map((bone,i) => { bone.updateWorldMatrix(!i,false); return where(bone).applyMatrix4(inverse); });
    c.line.push(V(0,c.hem,0).applyMatrix4(c.bones.at(-1).matrixWorld).applyMatrix4(inverse));
  }
  function push(c, i, by) {
    const {line} = c, {y,z} = line[i], cos = Math.cos(by), sin = Math.sin(by);
    for (let j = i+1; j < line.length; j++) {
      const p = line[j], u = p.y-y, v = p.z-z;
      p.y = y+u*cos-v*sin;
      p.z = z+u*sin+v*cos;
    }
    c.held[i] += by;
  }
  const away = [];
  function yieldTo(c, share) {
    const {line} = c, end = line.length-1;
    for (let i = 0; i < end; i++) {
      const from = line[i], aside = (from.x+line[end].x)/2;
      for (let j = i; j <= end; j++) away[j] = line[j].distanceTo(from);
      const far = away[end];
      let most = 0;
      for (let n = 0; n < kicked; n += 3) {
        const y = kick[n+1]-from.y, beside = Math.abs(kick[n]-aside);
        if (y > -.05 || beside > .25) continue;
        const z = kick[n+2]-from.z, long = Math.sqrt(y*y+z*z);
        if (long > far+below) continue;
        // Where the line is as far from the joint as the point.
        let k = i+1;
        while (k < end && away[k] < long) k++;
        const a = line[k-1], b = line[k], t = clamp((long-away[k-1])/(away[k]-away[k-1]),0,1), u = a.y+(b.y-a.y)*t-from.y, v = a.z+(b.z-a.z)*t-from.z;
        // Well inside the tail: most points are, and need no angle.
        const cross = u*z-v*y, dot = u*y+v*z;
        if (dot > 0 && cross < -2*thick*long) continue;
        // Free below the hem and beside the tail.
        const lack = Math.atan2(cross,dot)+thick/long;
        if (lack > most) most = Math.max(most,lack*(1-smoothstep(long,far,far+below))*(1-smoothstep(beside,.15,.25)));
      }
      if (most > 0) push(c,i,Math.min(most*shares[end][i]*share,1.2));
    }
  }
  let sway = 0, speed = 0, last = null, taken = 0, shown = [];
  function cloth(pose, dt, calm) {
    const swing = Object.fromEntries(['L','R'].map(s => {
      const thigh = point(bones['calf'+s]).sub(point(bones['thigh'+s]));
      return [s,{ahead:Math.atan2(thigh.z,-thigh.y),aside:Math.atan2(thigh.x*(s === 'R' ? -1 : 1),Math.hypot(thigh.y,thigh.z))}];
    }));
    // The coat trails behind the hips and settles on a soft spring.
    const at = pose.hips[0]*2.2+pose.twist*.006, trail = -pose.flow;
    if (dt) {
      speed += (-90*(sway-trail)-9*speed)*dt-(last === null ? 0 : (at-last)*1.6);
      sway = clamp(sway+speed*dt,-.6,.5);
      last = at;
    }
    // A skirt that is open in front (rig.open) parts as the legs part, so that no half hangs between them.
    const {roll} = pose;
    // In a roll it stays closed, and the shorts below reach down to the stockings.
    const open = (rig.open ?? 0)*Math.min(1,Math.abs(swing.L.ahead-swing.R.ahead))*(1-(roll?.hold ?? 0));
    const shorts = body.face?.material.userData.cover;
    if (shorts) shorts.value = clamp(shorts.value+(roll ? 40 : -4)*dt,0,1);
    // How far the hips have gone over, in degrees: 0 the tails hang down, 90 they trail level behind him, 180 they would stand up.
    let gone = 0, fall = 0;
    if (roll) {
      const tail = V(0,-1,0).applyQuaternion(heading(bones.hips).multiply(rest.hips.q.clone().invert())).applyQuaternion(group.quaternion);
      const ahead = headed(roll.turn);
      gone = (Math.atan2(-tail.dot(ahead),-tail.y)/rad+360)%360;
      fall = smoothstep(gone,45,80)*(1-smoothstep(gone,175,225));
    }
    for (const c of coat) {
      const {ahead:leg,aside} = swing[c.s], mean = (swing.L.ahead+swing.R.ahead)/2;
      // A leg set out to the side carries its own half of the cloth along.
      const carried = Math.max(0,aside-.05)*(c.name === 'Side' ? 1.15 : .6);
      let pitch = c.name === 'Front' ? Math.max(leg*.95,-.05) : c.name === 'Back' ? Math.min(leg*.8,.06) : mean*.5+leg*.35;
      // Head over heels the back lies against the thighs, so no skirt opens. A long coat is thrown over first.
      if (roll) pitch = lerp(pitch,c.name === 'Front' ? leg : leg*.86,roll.over);
      let owed = 0;
      c.bones.forEach((bone,i) => {
        // The wind presses the front against the leg, never through it.
        const blown = c.name === 'Front' ? Math.max(sway,0) : sway;
        // Behind a folded thigh the cloth goes round the seat first and then along the leg.
        const fold = roll && c.name === 'Back' ? lerp([.75,.2,.05][i],[.3,.62,.08][i],roll.over) : [.75,.2,.05][i];
        let bend = panels ? pitch+blown : fold*pitch+[.35,.4,.45][i]*blown;
        // Over the top coat and skirt trail behind him and droop to the hem, down to the thighs at most; they never stand on end.
        if (fall && c.name !== 'Front') {
          const hang = k => k < 0 ? 0 : clamp((gone-[100,68,42][k])*rad,0,Math.max(0,leg-.12));
          bend = lerp(bend,hang(i)-hang(i-1),fall*(c.name === 'Side' ? .85 : 1));
        }
        // The seat of folded hips stands out behind the waist: the cloth goes round it before it turns to the thighs.
        if (roll && !panels && c.name === 'Back') {
          if (i) { bend += owed; owed = 0; }
          else { owed = Math.max(0,bend)*roll.over; bend -= owed; }
        }
        const opened = i ? 0 : open*({Front:1,Side:.6}[c.name] ?? 0);
        const flare = opened+(c.name === 'Side' ? [.1,.05,0][i] : 0)+(panels ? carried : [.75,.25,.05][i]*carried);
        const q = new T.Quaternion().setFromAxisAngle(V(1,0,0),-bend).multiply(new T.Quaternion().setFromAxisAngle(V(0,0,1),-c.out*flare));
        bone.quaternion.copy(c.rest[i]).premultiply(q0(bone,q));
        if (roll) spread(bone);
      });
      // What a bone cannot reach at its own hinge the whole panel does.
      if (roll) spread(c.bones[0],.004,c.bones);
    }
    // Only for steps: standing, a move of the sword and a roll have their own cloth.
    give = roll ? 0 : clamp(give+clamp((calm && tails.length ? smoothstep(Math.abs(pose.flow ?? 0),.02,.08) : 0)-give,-8*dt,8*dt),0,1);
    if (!give) { for (const c of tails) c.held = null; return; }
    if (!hulls) measure();
    kicks();
    for (const c of tails) {
      // It falls back no faster than cloth does.
      const before = c.held ?? c.bones.map(() => 0);
      c.held = c.bones.map(() => 0);
      trace(c);
      before.forEach((by,i) => { if (by > 5*dt) push(c,i,(by-5*dt)*Math.min(1,give*4)); });
      for (let pass = 0; pass < 2; pass++) yieldTo(c,give);
      c.bones.forEach((bone,i) => { if (c.held[i]) bone.quaternion.premultiply(q0(bone,about(1,0,0,c.held[i]/rad))); });
    }
  }
  // Turns a model-space rotation into the space of the bone's parent.
  const q0 = (bone, q) => { const parent = heading(bone.parent); return parent.clone().invert().multiply(q).multiply(parent); };

  // Turns, tumbles and lifts the whole body about its middle, the way moves.js does with the points of a pose.
  function tumble({turn:by = 0,flip = 0,rise = 0}) {
    const q = about(0,1,0,by).multiply(about(0,0,1,flip)), centre = V(0,middle,0);
    group.quaternion.copy(q).multiply(home.q);
    group.position.copy(home.p).sub(centre).applyQuaternion(q).add(centre);
    group.position.y += rise;
  }

  return {
    grip,sheath,rig,tumble,
    offGrip:arm[-1].grip,
    // For a hero who leaves in the middle of a roll or a turn: upright again. Only the sword arm turns the collarbone on its side,
    // so with the sword away it would stay where the roll left it.
    stand() {
      tumble({});
      if (bones.collar) bones.collar.quaternion.copy(rest.collar.local);
      shown = [];
    },
    // pose: feet, hips and torso as given. arms says how much the sword takes the arms from the gait. Between attacks
    // (calm) the arms turn at a limited rate, so drawing and sheathing never snap.
    apply(pose, arms, dt = 0, calm = true) {
      group.updateWorldMatrix(true,false);
      inverse.copy(group.matrixWorld).invert();
      spin.setFromRotationMatrix(inverse);
      turnOver = dt*60*20*rad;
      if (pose.roll) rise.copy(headed(pose.roll.turn)).multiplyScalar((pose.roll.grade ?? 0)*pose.roll.hold);
      else rise.set(0,0,0);
      torso(pose);
      leg('R',pose.right);
      leg('L',pose.left);
      if (pose.roll) settle();
      gather(pose.roll?.over ?? 0);
      if (arms < 1 || arms < taken) {
        freeArm(1,pose.arms.right,pose.twist);
        freeArm(-1,pose.arms.left,pose.twist);
      }
      // A hand that spins its sword holds still itself.
      if (bones.offCollar) bones.offCollar.quaternion.copy(rest.offCollar.local);
      const grasp = arms >= taken && arms > 0 && swordArm(1,{hand:pose.roll ? space(above(model(pose.hand),.09)) : pose.hand,blade:pose.grasp ?? pose.blade},pose.twist,undefined,pose.wing);
      const other = grasp && leftArm(pose);
      // On the way between swinging and holding the sword the arms go from where they are. The straight mix of both
      // poses would flip over where a hand has half a turn to go.
      const left = arms >= taken ? (1-arms)/(1-taken || 1) : arms/(taken || 1), mixing = arms > 0 && arms < 1 || taken !== arms;
      armBones.forEach((k,i) => {
        const q = bones[k].quaternion, was = shown[i];
        if (was && mixing) q.slerp(was,left);
        if (was && (calm || k === 'hand' || k.startsWith('off'))) q.copy(was.rotateTowards(q,turnOver*(calm || k === 'hand' ? 1.5 : 2)));
        // In a swing the sword arm is free, but from one attack into another it must not snap either: 66 degrees a step.
        else if (was) q.copy(was.rotateTowards(q,turnOver*3.3));
        shown[i] = (was ?? new T.Quaternion()).copy(q);
      });
      if (grasp) take(grasp,edge(pose,pose.blade,'hand'));
      if (other) take(other,edge(pose,pose.offBlade,'offHand'),-1);
      if (grasp && pose.both?.[1]) pairUp(pose);
      if (pose.roll) for (const keys of [['offLower','offHand','offFingers','offTips','offThumb'],...arms < 1 ? [['lower','hand','fingers','tips','thumb']] : []]) {
        const limb = keys.map(k => bones[k]).filter(Boolean);
        for (const bone of limb) spread(bone,0);
        spread(limb[0],0,limb);
      }
      taken = arms;
      cloth(pose,dt,calm);
    },
    // Where the sword really is, in the same terms as bladeAt: [grip, tip] in character space.
    blade(length) {
      group.updateWorldMatrix(true,false);
      grip.updateWorldMatrix(true,false);
      const back = group.matrixWorld.clone().invert();
      return [V(),V(0,length,0)].map(p => space(p.applyMatrix4(grip.matrixWorld).applyMatrix4(back)));
    },
    bone:key => bones[key],
    // Looks at the skin once, so that the first roll does not have to.
    prepare() { if (!hulls) measure(); }
  };
}
