/**
 * SAO 100 Floors — Floor 015 Hero Kirito Loader (Shared Library Upgrade)
 * Loads the latest CC BY-SA 4.0 `hero_kirito.glb` (46-bone rig with Blink/Smile morph targets)
 * from `../../shared/models/players/` and retargets all 71 animations from
 * `../../shared/avatar/kirito-anims.glb` using exact bind-pose quaternion & Pelvis deltas.
 * Falls back gracefully to `loadKiritoAvatar()` if assets cannot be loaded.
 */

import * as THREE from 'three';
import { finish } from './surface-finish.js';
import {
  getSmartGltfLoader,
  enhanceNativePbrMaterial
} from '../../shared/models/rig-loader.js';
import { ONE_SHOT_CLIPS } from '../../shared/avatar/clip-data.mjs';
import {
  resolveClipAlias,
  createClipCueClock
} from '../../shared/avatar/acal-compat.js';
import { loadKiritoAvatar } from '../../shared/avatar/kirito-rig.js';
import { createExpression, paintExpression } from '../../shared/avatar/expression.js';
import { CLIP_BODY, clipAt, curve } from './hero-moves.js';
import { createHeroBody } from './hero-body.js';
import { createHeroGait } from './hero-gait.js';
import { ensureAvatarSockets } from '../../shared/avatar/weapon-profiles.js';
import { loadSwordswoman } from './hero-swordswoman.js';

/** Where in each clip the right foot comes down, 0–1. */
const RUN_FOOT = 0.94, SPRINT_FOOT = 0.79;

// The finest rigged player in the project (61,682 triangles, 46 bones); the clip library was made on this very rig
const HERO_FINE_URL = new URL('../floor-001/models/player-run.glb', import.meta.url).href;
const HERO_KIRITO_URL = new URL('../../shared/models/players/hero_kirito.glb', import.meta.url).href;
const HERO_KIRITO_LOW_URL = new URL('../../shared/models/players/hero_kirito_low.glb', import.meta.url).href;
const KIRITO_ANIMS_URL = new URL('../../shared/avatar/kirito-anims.glb', import.meta.url).href;

const normBone = (name) => String(name || '').replace(/\./g, '');

// Clear front-hair self-shadow streaks across the face (matching floor-024/kirito.js)
function makeClearFaceDepthMaterial(chinY = 1.45) {
  const mat = new THREE.MeshDepthMaterial();
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vF15Built;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvF15Built = position;'
    );
    shader.fragmentShader = 'varying vec3 vF15Built;\n' + shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      `if (vF15Built.z > 0.0 && vF15Built.y > ${chinY.toFixed(3)}) discard;\n#include <clipping_planes_fragment>`
    );
  };
  return mat;
}

// Gently lift skin albedo using the roughness map red channel (matching floor-024/kirito.js)
function applyWarmSkinLift(material, lift = [1.45, 1.22, 1.20]) {
  if (!material) return;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prev === 'function') prev(shader, renderer);
    if (shader.fragmentShader.includes('texelRoughness')) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `diffuseColor.rgb *= mix(vec3(1.0), vec3(${lift.map((v) => v.toFixed(2)).join(', ')}), texelRoughness.r);\n#include <lights_physical_fragment>`
      );
    }
  };
  material.customProgramCacheKey = () => `f015-hero-kirito-skin-${lift.join('-')}`;
  material.needsUpdate = true;
}

function collectBoneRestMap(root) {
  root.updateMatrixWorld(true);
  const map = new Map();
  root.traverse((obj) => {
    if (!obj.name) return;
    const key = normBone(obj.name);
    if (map.has(key)) return;
    const worldQuat = new THREE.Quaternion();
    obj.getWorldQuaternion(worldQuat);
    const parentWorldQuat = new THREE.Quaternion();
    if (obj.parent) obj.parent.getWorldQuaternion(parentWorldQuat);
    map.set(key, {
      obj,
      name: obj.name,
      localQuat: obj.quaternion.clone(),
      worldQuat,
      parentWorldQuat,
      localPos: obj.position.clone()
    });
  });
  return map;
}

/**
 * Exact bind-pose quaternion & Pelvis height/space retargeting from `kirito-anims.glb`
 * onto `hero_kirito.glb` (handles Root Y<->Z swap, bone-name dot stripping, and rest-pose deltas).
 */
function retargetKiritoClips(srcRoot, dstRoot, rawClips) {
  const srcRest = collectBoneRestMap(srcRoot);
  const dstRest = collectBoneRestMap(dstRoot);
  const srcRootInfo = srcRest.get('Root');
  const srcRootWorldQuat = srcRootInfo ? srcRootInfo.worldQuat.clone() : new THREE.Quaternion();
  const srcPelvisRest = srcRest.get('Pelvis');
  const dstPelvisRest = dstRest.get('Pelvis');
  const pelvisScale = (srcPelvisRest && dstPelvisRest)
    ? (dstPelvisRest.localPos.y / Math.max(0.1, srcPelvisRest.localPos.length()))
    : 1.0;

  const qSrc = new THREE.Quaternion();
  const qPrev = new THREE.Quaternion();
  const qDelta = new THREE.Quaternion();
  const qTmp = new THREE.Quaternion();
  const vPos = new THREE.Vector3();

  const outClips = [];
  for (const clip of rawClips) {
    const newTracks = [];
    for (const track of clip.tracks) {
      const dotIdx = track.name.lastIndexOf('.');
      if (dotIdx <= 0) continue;
      const rawNode = track.name.slice(0, dotIdx);
      const prop = track.name.slice(dotIdx + 1);
      const key = normBone(rawNode);

      // Keep hero_kirito's Root at identity and skip scale tracks / unmapped helper bones
      if (key === 'Root' || key === 'V4' || prop === 'scale') continue;
      const sInfo = srcRest.get(key);
      const dInfo = dstRest.get(key);
      if (!sInfo || !dInfo) continue;

      if (prop === 'position') {
        if (key !== 'Pelvis') continue;
        const times = track.times;
        const values = track.values;
        const out = new Float32Array(values.length);
        for (let i = 0; i < times.length; i++) {
          vPos.set(values[i * 3], values[i * 3 + 1], values[i * 3 + 2]);
          vPos.sub(sInfo.localPos).applyQuaternion(srcRootWorldQuat).multiplyScalar(pelvisScale).add(dInfo.localPos);
          out[i * 3] = vPos.x;
          out[i * 3 + 1] = vPos.y;
          out[i * 3 + 2] = vPos.z;
        }
        newTracks.push(new THREE.VectorKeyframeTrack(`${dInfo.name}.position`, times, out));
      } else if (prop === 'quaternion') {
        // C = dstParentWorldQuat^-1 * srcParentWorldQuat
        const C = dInfo.parentWorldQuat.clone().invert().multiply(sInfo.parentWorldQuat);
        const Cinv = C.clone().invert();
        const srcRestInv = sInfo.localQuat.clone().invert();

        const times = track.times;
        const values = track.values;
        const out = new Float32Array(values.length);
        let hasPrev = false;
        for (let i = 0; i < times.length; i++) {
          qSrc.set(values[i * 4], values[i * 4 + 1], values[i * 4 + 2], values[i * 4 + 3]).normalize();
          // qDst = C * (qSrc * srcRestInv) * Cinv * dstLocalQuat
          qDelta.copy(qSrc).multiply(srcRestInv);
          qTmp.copy(C).multiply(qDelta).multiply(Cinv).multiply(dInfo.localQuat).normalize();
          if (hasPrev && qPrev.dot(qTmp) < 0) {
            qTmp.set(-qTmp.x, -qTmp.y, -qTmp.z, -qTmp.w);
          }
          qPrev.copy(qTmp);
          hasPrev = true;
          out[i * 4] = qTmp.x;
          out[i * 4 + 1] = qTmp.y;
          out[i * 4 + 2] = qTmp.z;
          out[i * 4 + 3] = qTmp.w;
        }
        newTracks.push(new THREE.QuaternionKeyframeTrack(`${dInfo.name}.quaternion`, times, out));
      }
    }
    outClips.push(new THREE.AnimationClip(clip.name, clip.duration, newTracks));
  }
  return outClips;
}

function buildCalibratedSockets(model, targetHeight) {
  model.updateMatrixWorld(true);
  const byName = new Map();
  model.traverse((o) => {
    if (o.name && !byName.has(o.name)) byName.set(o.name, o);
  });
  const handR = byName.get('HandR') || null;
  const handL = byName.get('HandL') || null;
  const forearmL = byName.get('ForearmL') || null;
  const chest = byName.get('Chest') || byName.get('Spine') || null;
  const scale = targetHeight / 1.74;

  // Calibrate palm grip sockets in hero_kirito's local bone frame:
  // In rest pose, HandR local +Y runs from wrist toward fingertips; +Z points forward (cutting edge).
  const rightHandSocket = new THREE.Group();
  rightHandSocket.name = 'HeroKiritoRightPalmSocket';
  if (handR) {
    rightHandSocket.position.set(0.0, 0.055, 0.015);
    // Align socket +Y along forward palm axis so mountWeaponOnRig's Rx(+0.46π) points blade cleanly forward-outward
    rightHandSocket.rotation.set(0.0, 0.0, 0.0);
    handR.add(rightHandSocket);
  }

  const leftHandSocket = new THREE.Group();
  leftHandSocket.name = 'HeroKiritoLeftPalmSocket';
  if (handL) {
    leftHandSocket.position.set(0.0, 0.055, 0.015);
    leftHandSocket.rotation.set(0.0, 0.0, 0.0);
    handL.add(leftHandSocket);
  }

  const leftForeArmSocket = new THREE.Group();
  leftForeArmSocket.name = 'HeroKiritoLeftForeArmSocket';
  if (forearmL) {
    leftForeArmSocket.position.set(0.04, 0.14, 0.02);
    leftForeArmSocket.rotation.set(0, Math.PI * 0.5, 0);
    forearmL.add(leftForeArmSocket);
  }

  const backSocketRight = new THREE.Group();
  backSocketRight.name = 'HeroKiritoBackSocketR';
  if (chest) {
    backSocketRight.position.set(-0.18 * scale, 0.18 * scale, -0.115 * scale);
    backSocketRight.rotation.set(0.06, 0.08, -2.62);
    chest.add(backSocketRight);
  }

  const backSocketLeft = new THREE.Group();
  backSocketLeft.name = 'HeroKiritoBackSocketL';
  if (chest) {
    backSocketLeft.position.set(0.18 * scale, 0.18 * scale, -0.132 * scale);
    backSocketLeft.rotation.set(0.08, -0.08, 2.62);
    chest.add(backSocketLeft);
  }

  return {
    bones: { byName, rightHand: handR, leftHand: handL, leftForeArm: forearmL, chest, is46Bone: true },
    rightHandSocket: handR ? rightHandSocket : null,
    leftHandSocket: handL ? leftHandSocket : null,
    leftForeArmSocket: forearmL ? leftForeArmSocket : null,
    backSocketRight: chest ? backSocketRight : null,
    backSocketLeft: chest ? backSocketLeft : null
  };
}

export async function loadFloor15Kirito({
  form = 'combat',
  targetHeight = 1.74,
  weaponPreset = 'elucidator',
  character = 'kirito'
} = {}) {
  try {
    const loader = getSmartGltfLoader();
    const isCoarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')?.matches;
    const heroUrl = isCoarse ? HERO_KIRITO_LOW_URL : HERO_KIRITO_URL;

    let fine = true;
    const lady = character === 'swordswoman' ? await loader.loadAsync(KIRITO_ANIMS_URL).then((g) => loadSwordswoman(g.animations)) : null;
    const [heroGltf, animsGltf] = lady ? [{ scene: lady.model }, { scene: lady.model, animations: lady.animations }] : await Promise.all([
      loader.loadAsync(HERO_FINE_URL).catch(() => { fine = false; return loader.loadAsync(heroUrl); }),
      loader.loadAsync(KIRITO_ANIMS_URL)
    ]);

    if (!heroGltf?.scene || !animsGltf?.scene || !animsGltf.animations?.length) {
      throw new Error('Missing hero_kirito or kirito-anims scene/clips');
    }

    const model = heroGltf.scene;
    model.updateMatrixWorld(true);
    const box = lady ? new THREE.Box3(new THREE.Vector3(), new THREE.Vector3(0, lady.height, 0)) : new THREE.Box3().setFromObject(model);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    let faceMesh = null;
    model.traverse((n) => {
      if (n.isSkinnedMesh) {
        n.frustumCulled = false;
        if (!fine) n.customDepthMaterial = makeClearFaceDepthMaterial(1.45);
        if (!faceMesh && n.morphTargetDictionary && 'Blink' in n.morphTargetDictionary) {
          faceMesh = n;
        }
      }
      if (n.isMesh) {
        n.castShadow = true;
        n.receiveShadow = true;
        if (lady) return; // her materials are her own
        const mats = Array.isArray(n.material) ? n.material : [n.material];
        mats.forEach((m) => {
          if (!m) return;
          enhanceNativePbrMaterial(m, 'player');
          if (!fine) applyWarmSkinLift(m, [1.45, 1.22, 1.20]); // reads a skin mask only the lighter model carries
          finish(m);
        });
      }
    });

    const scaleFactor = lady ? targetHeight / 1.74 : size.y > 0.001 ? targetHeight / size.y : 1.0; // she is 1.68 m beside his 1.74 m
    model.scale.setScalar(scaleFactor);
    model.position.set(-center.x * scaleFactor, -box.min.y * scaleFactor, -center.z * scaleFactor);

    const group = new THREE.Group();
    group.name = 'f15_hero_kirito_46';
    const pivot = new THREE.Group(); // turns and hops inside a move, without touching where the player stands
    pivot.add(model);
    group.add(pivot);

    const sockets = ensureAvatarSockets(model, targetHeight, {
      rightHandSocket: null,
      leftHandSocket: null,
      leftForeArmSocket: null,
      backSocket: null
    });
    if (sockets?.bones) sockets.bones.is46Bone = true;
    if (!fine && sockets.rightHandSocket) { // the shared palm socket is fitted to the finer hand; this one is the lighter model's
      sockets.rightHandSocket.position.set(0, 0.055, 0.015);
      sockets.rightHandSocket.rotation.set(Math.PI * 0.46, 0, 0);
    }
    if (lady && sockets.rightHandSocket) lady.seat(sockets.rightHandSocket);
    /** Puts a weapon in the fist: `weapon` stands on its pommel along +Y, `grip` metres up is where the hand closes. */
    function holdWeapon(weapon, grip = 0.13) {
      weapon.rotation.set(0, 0, 0);
      weapon.position.set(0, -grip, 0);
      sockets.rightHandSocket.add(weapon);
    }
    const retargetedClips = fine ? animsGltf.animations : retargetKiritoClips(animsGltf.scene, model, animsGltf.animations);
    const mixer = new THREE.AnimationMixer(model);
    const actions = new Map();
    const clipByName = new Map();
    for (const clip of retargetedClips) {
      clipByName.set(clip.name, clip);
      actions.set(clip.name, mixer.clipAction(clip));
    }

    const state = {
      form: form === 'dual' || form === 'combat' ? form : 'relaxed',
      activeAction: null,
      activeActionTime: 0,
      activeActionDuration: 0,
      activeActionFadeOut: 0.14,
      activeActionComplete: null,
      activeActionOnCue: null,
      activeActionClock: null,
      activeActionLoop: false,
      speed: 0,
      walkPhase: 0,
      time: 0,
      wade: 0,
      grounded: true,
      turnBank: 0
    };

    const face = createExpression(); // S30: blinks by itself, winces and smiles on request

    const coatBackBones = [];
    for (const n of ['Back1L', 'Back2L', 'Back3L', 'Back1R', 'Back2R', 'Back3R']) {
      const b = sockets.bones.byName.get(n);
      if (b) coatBackBones.push(b);
    }
    const coatRestQuats = coatBackBones.map((b) => b.quaternion.clone());

    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const motion = lady?.controls(still);
    const gait = createHeroGait({ pivot, still, bone: (n) => sockets.bones.byName.get(n) });
    const body = createHeroBody({ pivot, model, build: lady ? 1.02 : fine ? 1.25 : 1, bone: (n) => sockets.bones.byName.get(n), still });
    if (sockets.rightHandSocket) { // until a page measures its own weapon, assume a blade of ordinary length in the fist
      const point = new THREE.Object3D();
      point.position.y = 1.07;
      sockets.rightHandSocket.add(point);
      body.fitBlade(point);
      point.removeFromParent();
    }
    const strands = lady?.strands(still);
    const twins = new Map(); // a second player per clip, so a clip can follow itself without a jump
    let playing = null; // { move, t, dur, part, action, done }
    let wasFast = 0, airTime = 0, light = false; // `light`: a settling clip that movement may cut short

    let currentMainAction = null;
    let currentMainName = null;

    function resolveFormIdleClip() {
      if (state.form === 'dual') return clipByName.has('DualIdle') ? 'DualIdle' : 'Idle';
      if (state.form === 'combat') return clipByName.has('CombatIdle') ? 'CombatIdle' : 'Idle';
      return 'Idle';
    }

    function resolveLocomotionClip() {
      if (!state.grounded && clipByName.has('Jump')) return 'Jump';
      if (state.wade > 0.18 && state.speed > 0.08 && clipByName.has('Wade')) return 'Wade';
      if (state.speed >= 0.96 && clipByName.has('Sprint')) return 'Sprint';
      if (state.speed >= 0.48 && clipByName.has('Run')) return 'Run';
      if (state.speed >= 0.06 && clipByName.has('Walk')) return 'Walk';
      return resolveFormIdleClip();
    }

    function fadeToClip(name, { fadeIn = 0.16, loop = true, timeScale = 1.0, clampEnd = false } = {}) {
      const next = actions.get(name);
      if (!next) return null;
      if (currentMainAction === next && next.isRunning() && loop) {
        next.timeScale = timeScale;
        return next;
      }
      next.reset();
      next.enabled = true;
      next.setEffectiveTimeScale(timeScale);
      next.setEffectiveWeight(1.0);
      next.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
      next.clampWhenFinished = clampEnd || !loop;
      next.play();
      if (currentMainAction && currentMainAction !== next) {
        currentMainAction.crossFadeTo(next, Math.max(0.02, fadeIn), false);
      } else if (fadeIn > 0) {
        next.fadeIn(fadeIn);
      }
      currentMainAction = next;
      currentMainName = name;
      return next;
    }

    function showPart(move, part, fadeIn) {
      const [name] = part;
      const clip = clipByName.get(name) || clipByName.get('Slash1');
      let action = actions.get(clip.name);
      if (action === currentMainAction) {
        if (!twins.has(clip.name)) twins.set(clip.name, mixer.clipAction(clip.clone()));
        action = twins.get(clip.name);
      }
      action.reset();
      action.enabled = true;
      action.setLoop(THREE.LoopOnce, 1);
      action.clampWhenFinished = true;
      action.setEffectiveWeight(1).setEffectiveTimeScale(1);
      action.play();
      if (currentMainAction && currentMainAction !== action) currentMainAction.crossFadeTo(action, fadeIn, false);
      currentMainAction = action;
      currentMainName = clip.name;
      return { action, length: clip.duration };
    }

    /** Plays a move from hero-moves.js: its clips, its timing and its footwork. `duration` replaces the move's own. */
    function playMove(move, { duration = move.dur, fadeIn = 0.07, onComplete = null } = {}) {
      light = false;
      state.activeActionClock = null;
      state.activeActionLoop = false;
      state.activeAction = move.clip || move.clips[0][1];
      state.activeActionTime = 0;
      state.activeActionDuration = duration;
      body.begin(move);
      const part = clipAt(move, 0);
      playing = { move, t: 0, dur: duration, part, ...showPart(move, part, fadeIn), done: onComplete };
      return state.activeAction;
    }

    function stepMove(dt) {
      const p = playing;
      p.t = Math.min(p.dur, p.t + dt);
      state.activeActionTime = p.t;
      const k = p.dur > 0 ? p.t / p.dur : 1, part = clipAt(p.move, k);
      if (part[4] !== p.part[4]) { p.part = part; Object.assign(p, showPart(p.move, part, 0.06)); }
      const inside = (k - part[1]) / Math.max(1e-4, part[2] - part[1]);
      p.action.time = Math.min(p.length - 1e-3, curve(part[3], Math.min(1, inside)) * p.length);
      p.action.timeScale = 0; // the move's own clock moves it, not the mixer
      body.at(k);
      if (k < 1) return;
      playing = null;
      state.activeAction = null;
      body.end();
      fadeToClip(resolveLocomotionClip(), { fadeIn: 0.16, loop: true });
      p.done?.();
    }

    /** Holds a charge: one clip looping with one body pose, until the next move. */
    function holdPose({ clip, body: pose }) {
      playAction(clip, { fadeIn: 0.1, duration: 30, loop: true });
      body.hold(pose);
    }

    function stopMove() {
      if (!playing && !state.activeAction) return;
      playing = null;
      state.activeAction = null;
      state.activeActionClock = null;
      body.end();
      fadeToClip(resolveLocomotionClip(), { fadeIn: 0.12, loop: true });
    }

    function playAction(clipOrAcalId, {
      fadeIn = 0.10,
      fadeOut = 0.14,
      timeScale = 1.0,
      duration = null,
      holdSeconds = 0,
      holdFrame = null,
      loop = undefined,
      onCue = null,
      onComplete = null
    } = {}) {
      const requested = resolveClipAlias(clipOrAcalId);
      const resolvedName = clipByName.has(requested) ? requested : resolveFormIdleClip();
      const rawDuration = clipByName.get(resolvedName)?.duration || 0.6;
      const isOneShot = ONE_SHOT_CLIPS.has(resolvedName);
      const shouldLoop = loop !== undefined ? !!loop : !isOneShot;
      const own = CLIP_BODY[resolvedName];
      if (own && !shouldLoop && !onCue && !holdSeconds && holdFrame === null) {
        return playMove({ ...own, clip: resolvedName }, { duration: duration || rawDuration / Math.max(0.1, timeScale), fadeIn, onComplete });
      }
      playing = null;
      body.end();

      const effDuration = duration || (rawDuration / Math.max(0.1, timeScale));
      light = false;
      state.activeAction = resolvedName;
      state.activeActionTime = 0;
      state.activeActionDuration = effDuration + Math.max(0, holdSeconds);
      state.activeActionFadeOut = fadeOut;
      state.activeActionComplete = onComplete;
      state.activeActionOnCue = onCue;
      state.activeActionClock = createClipCueClock(resolvedName, { duration: effDuration, holdSeconds, holdFrame });
      state.activeActionLoop = shouldLoop;

      const playbackScale = duration ? (rawDuration / Math.max(0.05, duration)) : timeScale;
      fadeToClip(resolvedName, { fadeIn, loop: shouldLoop, timeScale: playbackScale, clampEnd: !shouldLoop });
      return resolvedName;
    }

    function setForm(nextForm, { animate = false } = {}) {
      state.form = nextForm === 'dual' || nextForm === 'combat' ? nextForm : 'relaxed';
      if (!animate) {
        playing = null;
        body.end();
        state.activeAction = null;
        state.activeActionClock = null;
        fadeToClip(resolveLocomotionClip(), { fadeIn: 0.16, loop: true });
      }
    }

    function update(dt = 1 / 60, {
      speed = state.speed,
      walkPhase = state.walkPhase,
      time = state.time + dt,
      wade = state.wade,
      grounded = state.grounded,
      turnBank = state.turnBank,
      target = null
    } = {}) {
      const safeDt = Math.min(0.1, Math.max(0, dt));
      state.speed = speed;
      state.walkPhase = walkPhase;
      state.time = time;
      state.wade = wade;
      state.grounded = grounded;
      state.turnBank = turnBank;

      // Heels in when a run ends at once; knees give when a long fall does
      const brake = wasFast > 0.12 && speed < 0.12 && grounded, landed = grounded && airTime > 0.62;
      wasFast = speed > 0.7 && grounded ? Math.min(0.3, wasFast + safeDt) : speed > 0.35 ? wasFast : Math.max(0, wasFast - safeDt * 3);
      if (!state.activeAction && speed < 0.35 && (landed || brake)) { playAction(landed ? 'LandHard' : 'StopBrake', { fadeIn: 0.07, duration: landed ? 0.46 : 0.36, loop: false }); light = true; wasFast = 0; }
      airTime = grounded ? 0 : airTime + safeDt;
      if (!state.activeAction) light = false;
      else if (light && speed > 0.3) { stopMove(); light = false; }

      const jumping = state.activeAction === 'Jump';
      gait.advance(safeDt, { grounded, wade, free: !playing && (!state.activeAction || light || jumping) });

      let isFrozen = false;
      if (playing) {
        stepMove(safeDt);
      } else if (state.activeAction) {
        const stepRes = state.activeActionClock
          ? state.activeActionClock.advance(safeDt)
          : { prog: 1, cues: [], frozen: false };
        isFrozen = !!stepRes.frozen;
        if (!isFrozen) state.activeActionTime += safeDt;
        if (stepRes.cues?.length && typeof state.activeActionOnCue === 'function') {
          for (const c of stepRes.cues) state.activeActionOnCue(c);
        }
        const prog = stepRes.prog ?? (state.activeActionDuration > 0 ? Math.min(1, state.activeActionTime / state.activeActionDuration) : 1);
        if (!state.activeActionLoop && prog >= 0.999) {
          const doneCb = state.activeActionComplete;
          const fadeOut = state.activeActionFadeOut;
          state.activeAction = null;
          state.activeActionClock = null;
          state.activeActionComplete = null;
          state.activeActionOnCue = null;
          fadeToClip(resolveLocomotionClip(), { fadeIn: fadeOut, loop: true });
          if (typeof doneCb === 'function') doneCb();
        }
      } else {
        const targetClip = resolveLocomotionClip();
        if (targetClip !== currentMainName) {
          fadeToClip(targetClip, { fadeIn: 0.16, loop: true });
        }
        if (currentMainAction && (targetClip === 'Walk' || targetClip === 'Run' || targetClip === 'Sprint')) {
          const ref = targetClip === 'Sprint' ? 1.15 : targetClip === 'Run' ? 0.72 : 0.35;
          currentMainAction.setEffectiveTimeScale(THREE.MathUtils.clamp(speed / ref, 0.72, 1.35));
          // the clip keeps the shoulders and coat; its steps follow the gait's
          if (targetClip !== 'Walk') { currentMainAction.time = ((gait.phase + (targetClip === 'Run' ? RUN_FOOT : SPRINT_FOOT)) % 1) * currentMainAction.getClip().duration; currentMainAction.timeScale = 0; }
        }
      }

      // The mixer skips a bone whose clip value did not change since the last frame. What the body adds on top would then
      // pile up frame after frame (the head turned full circles while standing still), so go back to the clip's own pose first.
      for (const p of clipPose) { p.bone.position.copy(p.pos); p.bone.quaternion.copy(p.quat); }
      mixer.update(isFrozen ? 0 : safeDt);
      for (const p of clipPose) { p.pos.copy(p.bone.position); p.quat.copy(p.bone.quaternion); }

      // Subtle wind flutter on the coat tails
      const windOsc = Math.sin(state.time * 3.1) * (state.speed > 0.1 ? 0.025 : 0.010);
      for (let i = 0; i < coatBackBones.length; i++) {
        coatBackBones[i].rotation.x += windOsc * ((i % 3) * 0.25 + 0.35);
      }
      const poseDt = isFrozen ? 0 : safeDt;
      motion?.pose(poseDt, playing, state, currentMainAction);
      lady?.clench(poseDt, sockets.rightHandSocket?.children.some((c) => c.visible), motion);
      if (!playing) gait.pose({ armed: sockets.rightHandSocket?.children.some((c) => c.visible) });
      body.step(poseDt, { grounded, motion, target, busy: !!state.activeAction && !light });
      strands?.step(safeDt, { floor: grounded ? pivot.parent.matrixWorld.elements[13] : -Infinity }); lady?.feel();

      if (faceMesh) paintExpression(faceMesh, face.weights(state.time));
    }

    function dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      const res = new Set();
      group.traverse((n) => {
        if (n.geometry) res.add(n.geometry);
        if (n.skeleton) res.add(n.skeleton);
        if (n.customDepthMaterial) res.add(n.customDepthMaterial);
        for (const m of [n.material].flat().filter(Boolean)) {
          res.add(m);
          for (const v of Object.values(m)) {
            if (v?.isTexture) res.add(v);
          }
        }
      });
      res.forEach((r) => r.dispose?.());
      lady?.dispose();
    }

    fadeToClip(resolveFormIdleClip(), { fadeIn: 0.01, loop: true });
    mixer.update(0);
    const clipPose = [];
    model.traverse((b) => { if (b.isBone && !b.name.startsWith('YorinDrive_')) clipPose.push({ bone: b, pos: b.position.clone(), quat: b.quaternion.clone() }); });

    return {
      group,
      model,
      rigMode: 'hero-kirito-46',
      character: lady ? 'swordswoman' : 'kirito',
      ownWeapon: lady ? { mesh: lady.weapon, grip: lady.grip, length: lady.length, sheathe: lady.sheathe } : null,
      sockets,
      rightHandSocket: sockets.rightHandSocket,
      rightHandBone: sockets.bones.rightHand,
      leftHandSocket: sockets.leftHandSocket,
      leftHandBone: sockets.bones.leftHand,
      animations: retargetedClips,
      getClipNames: () => Array.from(clipByName.keys()),
      getState: () => ({ ...state, coatRestCount: coatRestQuats.length }),
      playAction,
      playMove,
      holdPose,
      stopMove,
      holdWeapon,
      fitBlade: (tip) => body.fitBlade(tip),
      setBlade: (len) => body.setBlade(len),
      setForm,
      hurt: face.hurt,
      smile: face.smile,
      update,
      dispose
    };
  } catch (err) {
    if (character !== 'kirito') { // no second hero without her files: the first one takes the field
      console.warn('[Floor015] swordswoman load failed, back to kirito:', err);
      return loadFloor15Kirito({ form, targetHeight, weaponPreset });
    }
    console.warn('[Floor015] hero_kirito.glb load/retarget failed, falling back to loadKiritoAvatar:', err);
    return loadKiritoAvatar({ form, targetHeight, weaponPreset });
  }
}
