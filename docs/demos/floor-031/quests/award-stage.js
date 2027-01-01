/**
 * What one sees of award.js: the people on the sand and in the seats, the cup from hand to hand, paper in the two colours of the crests. ai_assisted: true
 */
import * as THREE from 'three';
import { handedOver, lifted, mood, PLACES } from './award.js';
import { reach } from './moves.js';
import { createTrophy } from './trophy.js';
import { createWalker } from './walker.js';

const SHEETS = 170;
/** Strips of paper that turn while they fall: silver, black and gold. Everything in the shader; one draw call. */
function createPaper() {
  const g = new THREE.InstancedBufferGeometry(); const flat = new THREE.PlaneGeometry(0.055, 0.11); g.index = flat.index; g.setAttribute('position', flat.attributes.position); g.instanceCount = SHEETS;
  const seed = new Float32Array(SHEETS * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
  const uniforms = { uTime: { value: 0 }, uShade: { value: 1 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'floor31_award_paper', uniforms, side: THREE.DoubleSide,
    vertexShader: `attribute vec4 seed; uniform float uTime; varying vec3 vTone;
      void main() {
        float t = uTime * (0.55 + seed.w * 0.35); float drop = mod(seed.y * 6.0 + t, 6.0); vec3 p = position;
        float s = uTime * (3.0 + seed.z * 4.0) + seed.x * 40.0; float w = seed.w * 6.28; p.yz = mat2(cos(s), sin(s), -sin(s), cos(s)) * p.yz; p.xz = mat2(cos(w), sin(w), -sin(w), cos(w)) * p.xz;
        p += vec3((seed.x - 0.5) * 9.0 + sin(t * 2.0 + seed.z * 9.0) * 0.25, 3.6 - drop, (seed.z - 0.5) * 7.0 + cos(t * 1.7 + seed.x * 9.0) * 0.25);
        vTone = seed.w < 0.45 ? vec3(0.86, 0.9, 0.94) : seed.w < 0.75 ? vec3(0.05, 0.055, 0.07) : vec3(0.93, 0.66, 0.2); vTone *= 0.75 + 0.25 * abs(sin(s));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `uniform float uShade; varying vec3 vTone; void main() { gl_FragColor = vec4(vTone * uShade, 1.0);
      #include <colorspace_fragment>
      }` }));
  mesh.name = 'award_paper'; mesh.frustumCulled = false; mesh.visible = false; return { mesh, uniforms };
}

/** `avatar`: the player; `guide`: Lin Mo's body; `loser`: the body of Zhou Yi from duel-stage.js. Load it while the final is fought, `dispose()` it afterwards. */
export async function createAwardStage({ avatar, guide, loser }) {
  const [lu, bai, spy] = await Promise.all(['guard', 'townswoman', 'ranger'].map((kind) => createWalker(kind, { lit: true })));
  const group = new THREE.Group(); group.name = 'floor31_award'; const trophy = createTrophy(); const paper = createPaper(); group.add(lu.group, bai.group, spy.group, trophy, paper.mesh);
  lu.fill.value = bai.fill.value = 0.1; spy.fill.value = 0.03;
  const put = (body, { x, y, z, yaw }) => { body.position.set(x, y, z); body.rotation.y = yaw; };
  const find = (name) => avatar.bones.byName.get(name);
  const mine = { left: { upper: find('ArmL'), fore: find('ForearmL'), hand: find('HandL') }, right: { upper: find('ArmR'), fore: find('ForearmR'), hand: find('HandR') } };
  const palm = new THREE.Object3D(); lu.group.updateMatrixWorld(true); palm.position.copy(lu.bones.rightForeArm.worldToLocal(lu.rightHandSocket.getWorldPosition(new THREE.Vector3()))); palm.position.x *= -1; lu.bones.leftForeArm.add(palm);   // only his right hand has a socket
  const his = { left: { upper: lu.bones.leftArm, fore: lu.bones.leftForeArm, hand: palm }, right: { upper: lu.bones.rightArm, fore: lu.bones.rightForeArm, hand: lu.rightHandSocket } };
  const swords = loser ? [...(loser.rightHandSocket?.children ?? [])] : [];   // he has put his down
  const cup = new THREE.Vector3(); const grip = new THREE.Vector3(); const out = new THREE.Vector3(); const side = new THREE.Vector3(); const ahead = new THREE.Vector3();
  /** Both hands to the sides of the cup. `yaw`: the way whoever holds it faces. */
  function hands(arms, yaw, share, wide = 0.1, low = 0.27) {
    side.set(Math.cos(yaw), 0, -Math.sin(yaw));   // his left
    for (const [name, s] of [['left', 1], ['right', -1]]) { grip.copy(cup).addScaledVector(side, s * wide); grip.y += low; out.copy(side).multiplyScalar(s * 0.8); out.y = -0.7; reach(arms[name], grip, out, share); }
  }
  let time = 0;
  return {
    group, trophy,
    /** One frame, after the player has been posed. `now`: awardAt(...). */
    update(dt, now, outcome, still) {
      time += dt; const { shot, at: t } = now; const pose = (body, more = {}) => body.updatePose({ speed: 0, walkPhase: 0, time, combatReady: false, attackType: 'none', attackProg: 0, ...more });
      put(lu.group, PLACES.lu); put(bai.group, PLACES.bai); put(spy.group, PLACES.spy); put(guide.group, PLACES.linmo); if (loser) { put(loser.group, PLACES.zhou); pose(loser); loser.bones.spine.rotation.x += 0.16; loser.bones.head.rotation.x += outcome === 'dirty' ? 0.05 : 0.2; }
      for (const body of [lu, bai, spy, guide]) pose(body);
      const given = shot.id === 'name' ? 0 : shot.id === 'cup' ? handedOver(t) : 1; const high = shot.id === 'raise' ? lifted(t) : 0; const { lu: he } = PLACES; const me = { ...PLACES.me, yaw: shot.yaw ?? PLACES.me.yaw };
      const front = ({ x, y, z, yaw }, far, tall, target) => target.set(x + Math.sin(yaw) * far, y + tall, z + Math.cos(yaw) * far);
      front(he, 0.36, 0.92, cup); front(me, 0.34, 0.9, ahead); cup.lerp(ahead, given); cup.y += Math.sin(given * Math.PI) * 0.05;
      if (high) { front(me, 0.17, 1.63, ahead); cup.lerp(ahead, high); cup.addScaledVector(side.set(Math.sin(me.yaw), 0, Math.cos(me.yaw)), Math.sin(high * Math.PI) * 0.16); }   // round the face, not through it
      trophy.position.copy(cup); trophy.rotation.y = shot.id === 'raise' ? -0.42 : 0;   // both halves to the camera
      hands(his, he.yaw, 1 - THREE.MathUtils.smoothstep(given, 0.75, 1)); hands(mine, me.yaw, shot.id === 'cup' ? THREE.MathUtils.smoothstep(t, 0.9, 1.7) : given);
      if (outcome === 'dirty') lu.bones.head.rotation.x -= 0.08; else if (shot.id === 'cup') lu.bones.head.rotation.x += 0.2 * Math.sin(Math.min(1, Math.max(0, (t - 2.7) / 0.8)) * Math.PI);   // a nod
      for (const sword of swords) sword.visible = false;
      paper.mesh.visible = mood(outcome) > 0 && !still && (shot.id === 'name' || shot.id === 'raise'); paper.uniforms.uTime.value += dt;
    },
    set shade(v) { paper.uniforms.uShade.value = v; },
    /** The loser gets his sword back. */
    end() { for (const sword of swords) sword.visible = true; },
    own: [lu.group, bai.group, spy.group, trophy, paper.mesh],
  };
}
