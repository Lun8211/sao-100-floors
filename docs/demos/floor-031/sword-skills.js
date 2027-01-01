/**
 * What the player does with the sword: the three sword skills of the shared quick bar (floor-001/palette.js), cuts, parry and dodge.
 * Movements: docs/shared/avatar. Light of a sword skill: skill-light.js of floor 1. Trail of a plain cut: docs/shared/sword-trail. Hit points exist only in the trial of swords, quests/duel.js.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createSwordTrail } from '../../shared/sword-trail/sword-trail.js';
import { skillLight } from '../floor-001/skill-light.js?v=2';   // the same address as floor 1 uses, see palette.js

/** By palette id: [clip, seconds, stiffness afterwards]. */
const SKILLS = [['SkillHorizontal', 0.68, 0.3], ['SkillSlant', 0.58, 0.24], ['SkillVertical', 0.76, 0.36]];
/** What the rules of the trial need to know (quests/duel.js): when the blade arrives, until when one cannot do anything else, and how hard it hits. */
export const SKILL_TIMES = SKILLS.map(([, seconds, stiff]) => ({ lands: seconds * 0.45, wait: seconds + stiff, harm: 2 }));
const CUTS = ['Slash1', 'Slash2', 'Slash3'];
const LIGHT = 0.86;                    // seconds the light of a sword skill lasts, see skill-light.js
const SHEATHE = 0.58; const ON_BACK = 9 / 14;   // the movement SheatheSword, and when in it the hand lets go
const CUT = 0.46; const PARRY = 0.52; const DODGE = 0.3;
const READY = 4;                       // seconds the player stays on guard after the last move

/** The wooden training sword of the trial, one mesh; the blade points along +Y and the hand is at 0. */
export function createTrainingSword() {
  const parts = [new THREE.BoxGeometry(0.035, 0.82, 0.045).translate(0, 0.62, 0), new THREE.BoxGeometry(0.055, 0.055, 0.24).translate(0, 0.2, 0),
    new THREE.CylinderGeometry(0.018, 0.02, 0.3, 10).translate(0, 0.04, 0), new THREE.CylinderGeometry(0.035, 0.035, 0.05, 10).translate(0, -0.13, 0)].map((g) => g.toNonIndexed());
  const sword = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.62, metalness: 0.05 }));
  for (const part of parts) part.dispose();
  sword.name = 'training_sword'; return sword;
}

/** `onSkill(id | null)`: a skill starts or is over. `calm()`: does the player want little motion? */
export function createSwordPlay({ avatar, sword, camera, phone = false, onSkill, calm }) {
  const stage = new THREE.Group(); stage.name = 'sword_trail';          // goes with the player from scene to scene
  const looks = { cut: { color: '#d8ecff', inner: 0.35 } };
  const trail = createSwordTrail({ THREE, scene: stage, camera, colors: looks, level: phone ? 'phone' : 'full' });
  const light = skillLight(stage); const stand = { x: 0, y: 0, z: 0, yaw: 0 };
  const here = () => { const { position: p, rotation } = avatar.group; stand.x = p.x; stand.y = p.y; stand.z = p.z; stand.yaw = rotation.y; return stand; };
  // On the back while nobody fights, else in the hand. Both holders point the blade along +Y.
  let lettingGo = 0; let warming = 0;
  const carry = (inHand) => { lettingGo = 0; (inHand ? avatar.rightHandSocket : avatar.backSocketRight ?? avatar.rightHandSocket).add(sword); };
  carry(false);
  const hilt = new THREE.Vector3(); const tip = new THREE.Vector3();
  let now = 0; let until = 0; let heldUntil = 0; let guardUntil = 0; let glow = 0; let look = null; let current = null; let cut = 0; let parryUntil = 0;
  const free = () => now >= until;
  function play(clip, seconds, onActive = null) {
    carry(true);
    if (avatar.getState().form === 'relaxed') avatar.setForm('combat', { animate: false });
    if (look !== null) { trail.end(0); look = null; }
    avatar.playAction(clip, { duration: seconds, fadeIn: 0.06, loop: false, onCue: onActive && (({ name }) => { if (name === 'active') onActive(); else if (name === 'recovery' && look !== null) { trail.end(0); look = null; } }) });
    guardUntil = now + seconds + READY; glow = now + seconds + LIGHT;
  }
  return {
    stage,
    /** May the player walk? Not during a sword skill and the stiffness after it. */
    get held() { return now < heldUntil; },
    /** Draw the light once while the floor is still loading, or the first sword skill would stop the picture for a quarter of a second. */
    warm() { light.start(0, here(), false); glow = now + 1; warming = 2; },
    /** The sword on the back at once, for a film. */
    rest() { guardUntil = until = heldUntil = 0; avatar.setForm('relaxed', { animate: false }); carry(false); },
    /** Is the last move over? */
    get free() { return free(); },
    /** Stay on guard. */
    ready() { if (free() && avatar.getState().form === 'relaxed') { avatar.setForm('combat', { animate: false, fadeIn: 0.2 }); carry(true); } guardUntil = Math.max(guardUntil, now + 0.5); },
    get current() { return current; },
    /** Would a blow that lands now be turned aside? */
    get parrying() { return now < parryUntil; },
    skill(id) {
      if (!free() || !SKILLS[id]) return false;
      const [clip, seconds, stiff] = SKILLS[id];
      play(clip, seconds, () => light.start(id, here(), !!calm?.())); until = heldUntil = now + seconds + stiff; current = id; onSkill?.(id); return true;
    },
    cut() { if (!free()) return false; play(CUTS[cut], CUT, () => { look = 'cut'; }); cut = now < guardUntil ? (cut + 1) % CUTS.length : 0; until = now + CUT * 0.8; return true; },
    parry() { if (!free()) return false; play('ParryDeflect', PARRY); until = parryUntil = now + PARRY * 0.8; return true; },
    /** The first of two blows is turned aside: ready at once for the next. */
    readyAgain() { until = parryUntil = now; },
    dodge() { if (!free()) return false; play('DodgeForward', DODGE + 0.12); until = now + DODGE; return true; },
    update(dt, pose) {
      now += dt;
      if (lettingGo > 0 && (lettingGo -= dt) <= 0) carry(false);
      if (current !== null && free()) { current = null; onSkill?.(null); }
      if (now > guardUntil && avatar.getState().form !== 'relaxed') {
        avatar.setForm('relaxed', { animate: false, fadeIn: 0.3 });
        if (pose.speed > 0) carry(false); else { avatar.playAction('SheatheSword', { duration: SHEATHE, fadeIn: 0.1, loop: false }); lettingGo = SHEATHE * ON_BACK; }
      }
      avatar.update(dt, pose);
      stage.visible = now < glow;
      if (!stage.visible) return;
      if (look !== null) { sword.updateWorldMatrix(true, false); trail.sample(sword.localToWorld(hilt.set(0, 0.2, 0)), sword.localToWorld(tip.set(0, 1.03, 0)), look, { hand: 0 }); }
      trail.update(dt); light.update(dt, here());
      if (warming > 0 && --warming === 0) { light.clear(); glow = now; }
    },
    /** Between two scenes. */
    clear() { light.clear(); trail.end(0); trail.clear(); look = null; until = heldUntil = now; if (current !== null) { current = null; onSkill?.(null); } },
    dispose() {
      stage.removeFromParent(); trail.dispose();
      stage.traverse((part) => { part.geometry?.dispose(); part.material?.dispose(); }); avatar.dispose();
    },
  };
}
