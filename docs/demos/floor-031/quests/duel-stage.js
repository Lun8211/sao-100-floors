/**
 * What one sees of the trial of swords: the opponent with a skeleton of his own, his training sword, the white line of the ring and the dust.
 * The rules are in duel.js. ai_assisted: true. Units: metres; the middle of the arena is the origin.
 */
import * as THREE from 'three';
import { ATTACKS, RULES } from './duel.js';
import { createDuelFx } from './duel-fx.js';
import { createWalker } from './walker.js';

const DUST = 90;

/** A soft round grain; without it every grain of dust is a square. */
function grain() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 32; const ctx = canvas.getContext('2d'); const fade = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  fade.addColorStop(0, 'rgba(255,255,255,1)'); fade.addColorStop(0.5, 'rgba(255,255,255,.55)'); fade.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = fade; ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(canvas);
}

const UPRIGHT = Math.PI / 2; const FLAT = Math.PI * 0.94;   // the sword in his hand: across the forearm, or in line with it for the cuts across
const mix = (a, b, k) => a + (b - a) * k; const soft = (k) => k * k * (3 - 2 * k);
/** Bodies for the two cuts across, over what updatePose has made of him. `k`: 0 = drawn back, 1 = swung through; `side`: 1 = from his right to his left, -1 = back again. */
function swingAcross(bones, k, side, wide) {
  const turn = mix(-wide, wide * 0.9, k) * side;
  bones.hips.rotation.y += turn * 0.25; bones.spine.rotation.y = turn * 0.75; bones.head.rotation.y = -turn * 0.8;
  bones.rightArm.rotation.set(-1.25, side > 0 ? mix(-0.35, 0.5, k) : mix(0.75, -0.3, k), 0.1); bones.rightForeArm.rotation.set(-0.3, 0, 0);
  // one foot ahead, knees bent
  bones.hips.position.y -= 0.045; bones.leftUpperLeg.rotation.x = -0.42; bones.leftLowerLeg.rotation.x = 0.4; bones.rightUpperLeg.rotation.x = 0.3; bones.rightLowerLeg.rotation.x = 0.22;
}

/** `options`: { camera, phone, calm }, see duel-fx.js. */
export async function createDuelStage(makeSword, floorY, options) {
  const group = new THREE.Group(); group.name = 'floor31_duel'; const sword = makeSword(); sword.rotation.x = UPRIGHT;
  const rigs = new Map(); let rig = null;
  /** `who`: a kind of villagers.js. The first is the traveller who stands by the weapon rack: Zhou Yi. */
  async function cast(who) {
    if (!rigs.has(who)) rigs.set(who, await createWalker(who));
    if (rig) rig.group.visible = false; rig = rigs.get(who); rig.group.visible = true; group.add(rig.group); rig.rightHandSocket.add(sword);
  }
  await cast('traveller');

  const line = new THREE.Mesh(new THREE.RingGeometry(RULES.ring - 0.07, RULES.ring + 0.07, 96).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe9e2cf, transparent: true, opacity: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
  line.position.y = floorY + 0.06; group.add(line);

  const spots = new Float32Array(DUST * 3).fill(-99); const speed = new Float32Array(DUST * 3); const cloud = new THREE.BufferGeometry(); cloud.setAttribute('position', new THREE.BufferAttribute(spots, 3));
  const dust = new THREE.Points(cloud, new THREE.PointsMaterial({ color: 0xc9a876, map: grain(), size: 0.26, transparent: true, opacity: 0, depthWrite: false })); dust.frustumCulled = false; group.add(dust);
  const fx = createDuelFx(group, floorY, options);
  let settling = 0; let phase = 0; let time = 0; let lean = 0; let grip = UPRIGHT;
  function throwDust(x, z, [dx, dz], count = DUST) {
    settling = 1.1;
    for (let i = 0; i < DUST; i++) {
      if (i >= count) { spots[i * 3 + 1] = -99; speed.fill(0, i * 3, i * 3 + 3); continue; }
      spots.set([x + (Math.random() - 0.5) * 0.3, floorY + 0.1 + Math.random() * 0.2, z + (Math.random() - 0.5) * 0.3], i * 3);
      const s = 1.5 + Math.random() * 3.5; speed.set([dx * s + (Math.random() - 0.5) * 1.6, 1.4 + Math.random() * 2.4, dz * s + (Math.random() - 0.5) * 1.6], i * 3);
    }
  }
  return {
    group, throwDust, cast,
    /** The body of whoever fights now. */
    get rig() { return rig; },
    /** Something that duel.js reported; `me`: where the player stands. */
    event(type, me, foe) { fx.event(type, me, foe); },
    /** Before a new trial. */
    clear() { fx.clear(); lean = 0; grip = UPRIGHT; settling = 0; dust.material.opacity = 0; },
    /** Alone in the ring, for the opening film: one cut after the other. */
    practise(dt) {
      time += dt; const beat = (time % 1.5) / 1.5;
      rig.group.position.set(0, floorY, 0); rig.group.rotation.y = -0.25;
      rig.updatePose({ speed: 0, walkPhase: 0, time, combatReady: true, attackType: beat < 0.45 ? 'attack' : 'none', attackProg: beat / 0.45 });
    },
    /** `still`: both hold for a moment because a blow has landed; its light goes on. */
    update(dt, { foe, result }, still = false) {
      const whole = dt; if (still) dt = 0;
      time += dt; phase += foe.moving * dt * 2.2;
      rig.group.position.set(foe.x, floorY, foe.z); rig.group.rotation.y = foe.yaw;
      const { mode: striking, time: seconds } = ATTACKS[foe.attack]; const strikes = foe.mode === striking; const done = 1 - Math.max(0, foe.left) / seconds;
      const [attackType, attackProg] = foe.mode === 'windup' ? ['attack', 0.02] : strikes ? ['attack', 0.25 + 0.75 * done] : foe.mode === 'guard' ? ['parry', 0] : ['none', 0];
      rig.updatePose({ speed: Math.min(1, foe.moving / 7), walkPhase: phase, time, combatReady: !result, attackType, attackProg });
      // the lunge and the first cut come from above; the second and the sweep across
      const across = (foe.mode === 'windup' || strikes) && (foe.attack === 'second' || foe.attack === 'sweep');
      grip += ((across ? FLAT : UPRIGHT) - grip) * Math.min(1, dt * 12); sword.rotation.x = grip;
      if (across) swingAcross(rig.bones, strikes ? soft(done) : 0, foe.attack === 'sweep' ? 1 : -1, foe.attack === 'sweep' ? 1.5 : 1);
      const bent = result?.win ? 0.42 : { windup: -0.2, lunge: 0.26, cut: 0.2, sweep: 0.22, stagger: -0.32, blind: 0.4, winded: 0.5 }[foe.mode] ?? 0;
      lean += (bent - lean) * Math.min(1, dt * (strikes ? 22 : 10)); rig.bones.spine.rotation.x += lean; rig.bones.head.rotation.x += lean * 0.5;
      if (foe.mode === 'blind') { rig.bones.leftArm.rotation.x = -2.3; rig.bones.leftForeArm.rotation.x = -1.5; }
      fx.update(whole, foe, sword, options.camera, !!result);
      if (settling > 0) {
        settling -= dt; dust.material.opacity = Math.max(0, settling) * 0.7;
        for (let i = 0; i < DUST; i++) { speed[i * 3 + 1] -= 6 * dt; for (let k = 0; k < 3; k++) spots[i * 3 + k] += speed[i * 3 + k] * dt; if (spots[i * 3 + 1] < floorY + 0.03 && spots[i * 3 + 1] > -50) { spots[i * 3 + 1] = floorY + 0.03; speed.fill(0, i * 3, i * 3 + 3); } }
        cloud.attributes.position.needsUpdate = true;
      }
    },
  };
}
