/**
 * What makes the blows of the trial readable: the ground a blow will hit, the glint before it, the light of the blade, and the flash where it lands.
 * ai_assisted: true. The ideas (an outline that fills up, a slash that bursts, a guard that rings, a ring of dust) come from the effects
 * "Red Rectangle Spell Indicator", "Crimson Slash Hit", "Prismatic Crystal Block" and "Dust-Raising Shockwave" of 00gamedevs.com; the code is our own.
 * Colours: orange = he attacks, crimson = an attack that goes through a parry, gold = turned aside, white = blocked. No blood, see systems/combat/README.md. Units: metres, seconds.
 */
import * as THREE from 'three';
import { createSwordTrail } from '../../../shared/sword-trail/sword-trail.js';
import { ATTACKS } from './duel.js';

const GLINT = 0; const HURT = 1; const PARRIED = 2; const BLOCKED = 3; const DUST = 4;
const LIFE = [0.3, 0.36, 0.42, 0.18, 0.75]; const SIZE = [0.75, 2.2, 1.6, 0.8, 4.2];
const FLASHES = 8;
const PREMULTIPLIED = { transparent: true, depthWrite: false, toneMapped: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

/** All flashes in one draw call: a square each that faces the camera, the ring of dust lies on the ground. */
function createFlashes() {
  const square = new THREE.PlaneGeometry(1, 1); const shape = new THREE.InstancedBufferGeometry(); shape.index = square.index; shape.setAttribute('position', square.attributes.position); shape.setAttribute('uv', square.attributes.uv);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(FLASHES * 3), 3); const what = new THREE.InstancedBufferAttribute(new Float32Array(FLASHES * 4).fill(1), 4);   // what: age 0 to 1, kind, turn, size
  shape.setAttribute('at', at); shape.setAttribute('what', what); shape.instanceCount = FLASHES;
  const mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({
    ...PREMULTIPLIED, name: 'floor31_duel_flash',
    vertexShader: `attribute vec3 at; attribute vec4 what; varying vec2 vAt; varying vec3 vWhat;
      void main() {
        vAt = position.xy * 2.0; vWhat = what.xyz;
        float size = what.x < 1.0 ? what.w : 0.0; float turn = what.y < 0.5 ? 0.0 : what.z; float c = cos(turn); float s = sin(turn);
        if (what.y > 3.5) { gl_Position = projectionMatrix * viewMatrix * vec4(at + vec3(position.x, 0.0, position.y) * size, 1.0); return; }
        vec4 eye = viewMatrix * vec4(at, 1.0); eye.xy += mat2(c, s, -s, c) * position.xy * size; eye.z += 0.45;   // in front of the body it hits
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: `varying vec2 vAt; varying vec3 vWhat;
      float hash(float n) { return fract(sin(n * 91.7) * 4375.5); }
      float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); float n = i.x + i.y * 57.0;
        return mix(mix(hash(n), hash(n + 1.0), f.x), mix(hash(n + 57.0), hash(n + 58.0), f.x), f.y); }
      // Rays of different length round the middle.
      float rays(vec2 p, float count, float thin, float grow) {
        float turn = atan(p.y, p.x) / 6.28318 * count; float id = mod(floor(turn), count); float r = length(p); float far = (0.4 + 0.6 * hash(id + vWhat.z)) * grow;
        return smoothstep(thin * (1.0 - r / far), 0.0, abs(fract(turn) - 0.5)) * step(r, far); }
      float streak(vec2 p, float along, float across) { return max(0.0, 1.0 - abs(p.x) / along - abs(p.y) / across); }
      void main() {
        float age = vWhat.x; float kind = vWhat.y; float r = length(vAt); float left = 1.0 - age; vec3 light = vec3(0.0); float cover = 0.0;
        if (age >= 1.0) discard;
        if (kind < 0.5) {            // a star on the tip of his sword
          float open = sin(min(1.0, age * 1.4) * 3.1416 * 0.75 + 0.35); float star = streak(vAt, open, 0.09) + streak(vAt.yx, open * 0.75, 0.08) + 0.7 * smoothstep(0.32 * open, 0.0, r);
          light = mix(vWhat.z > 0.5 ? vec3(1.0, 0.02, 0.06) : vec3(1.0, 0.42, 0.12), vec3(1.0, 0.95, 0.85), min(1.0, star * (vWhat.z > 0.5 ? 0.6 : 1.0))) * star * 1.5 * left;   // for the star the turn only means: crimson
        } else if (kind < 1.5) {     // a cut that bursts
          float grow = 1.0 - pow(left, 4.0); float cut = streak(vAt, 0.35 + 0.65 * grow, 0.12 * left + 0.015); float burst = rays(vAt, 13.0, 0.4 * left, 0.85 * grow + 0.05); float heart = smoothstep(0.34 * left + 0.02, 0.0, r);
          light = vec3(1.0, 0.95, 0.82) * (cut * 2.0 + heart * 1.3) + mix(vec3(1.0, 0.62, 0.16), vec3(0.95, 0.12, 0.08), min(1.0, r * 1.5)) * burst * 1.4; light *= smoothstep(0.0, 0.45, left);
        } else if (kind < 2.5) {     // a ring and thin rays: turned aside
          float grow = 1.0 - pow(left, 3.0); float side = cos(3.14159 / 6.0) / cos(mod(atan(vAt.y, vAt.x) + 0.2, 3.14159 / 3.0) - 3.14159 / 6.0);   // the ring has six sides
          float ring = smoothstep(0.07 * left + 0.012, 0.0, abs(r / side - 0.72 * grow)); float burst = rays(vAt, 9.0, 0.2 * left, grow); float heart = smoothstep(0.3 * left, 0.0, r);
          light = vec3(1.0, 0.8, 0.36) * (ring * 1.1 + burst) + vec3(1.0, 0.97, 0.88) * heart * 1.5; light *= smoothstep(0.0, 0.5, left);
        } else if (kind < 3.5) {     // wood on wood
          light = vec3(1.0, 0.96, 0.88) * (rays(vAt, 7.0, 0.35 * left, 0.9) + smoothstep(0.3 * left, 0.0, r)) * left;
        } else {                     // dust driven outward along the ground
          float edge = 0.25 + 0.65 * (1.0 - left * left); float cloud = noise(vAt * 7.0 + vWhat.z) * 0.65 + noise(vAt * 17.0) * 0.35;
          cover = smoothstep(0.3, 0.0, abs(r - edge)) * smoothstep(0.3, 0.75, cloud) * left * 0.6; light = vec3(0.62, 0.47, 0.29) * cover;
        }
        gl_FragColor = vec4(light, cover);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.name = 'duel_flashes'; mesh.frustumCulled = false; mesh.renderOrder = 6;
  let next = 0; let alive = 0;
  return {
    mesh,
    add(kind, x, y, z, turn = 0, scale = 1) { at.setXYZ(next, x, y, z); what.setXYZW(next, 0, kind, turn, SIZE[kind] * scale); next = (next + 1) % FLASHES; alive = Math.max(alive, LIFE[kind]); at.needsUpdate = what.needsUpdate = true; mesh.visible = true; },
    update(dt) { if (alive <= 0) { mesh.visible = false; return; } alive -= dt; for (let i = 0; i < FLASHES; i++) what.setX(i, Math.min(1, what.getX(i) + dt / LIFE[what.getY(i)])); what.needsUpdate = true; },
  };
}

/** Exactly the ground where his next blow hits, see ATTACKS and inArea in duel.js: a lane for the lunge, a fan for the cuts. It fills up until he goes. */
function createArea() {
  const uniforms = { uFull: { value: 0 }, uShow: { value: 0 }, uSet: { value: 0 }, uLength: { value: 0 }, uReach: { value: 1 }, uHalf: { value: 0 }, uHeavy: { value: 0 } };
  const most = Math.max(...Object.values(ATTACKS).map(({ length = 0, reach }) => length + reach)) + 0.05;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(most * 2, most * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    ...PREMULTIPLIED, name: 'floor31_duel_area', uniforms, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5,
    vertexShader: 'varying vec2 vAt; void main() { vAt = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uFull, uShow, uSet, uLength, uReach, uHalf, uHeavy; varying vec2 vAt;
      void main() {
        float inside; float front; float ahead = 1.0;
        if (uLength > 0.0) {   // a lane; nothing is drawn behind him, where nobody stands when he leaps
          inside = uReach - length(vec2(vAt.x, vAt.y - clamp(vAt.y, 0.0, uLength))); front = mix(-0.2, uLength + uReach, uFull) - vAt.y; ahead = smoothstep(-0.5, 0.9, vAt.y);
        } else {
          float r = length(vAt); float apart = uHalf - abs(atan(vAt.x, vAt.y)); inside = min(uReach - r, apart < 1.5708 ? r * sin(apart) : r); front = uReach * uFull - r;
        }
        if (inside < 0.0) discard;
        float line = smoothstep(0.07, 0.03, inside); float full = step(0.0, front); float edge = smoothstep(0.35, 0.0, front) * full;
        float bars = uHeavy * smoothstep(0.35, 0.5, abs(fract((vAt.x + vAt.y) * 2.2) - 0.5)) * 0.22;   // crimson and hatched: colour alone does not tell everybody
        float cover = (line * 0.85 + 0.07 + full * 0.15 + edge * 0.3 + uSet * 0.12 + bars) * ahead * uShow;
        vec3 dark = mix(vec3(1.0, 0.1, 0.02), vec3(0.75, 0.0, 0.05), uHeavy); vec3 bright = mix(vec3(1.0, 0.42, 0.12), vec3(1.0, 0.1, 0.12), uHeavy);
        gl_FragColor = vec4(mix(dark, bright, clamp(line * 0.5 + edge * 0.4, 0.0, 1.0)) * cover, cover);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.name = 'duel_area'; mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.visible = false;
  let whole = 1; let show = 0;
  return {
    mesh,
    begin(foe) { const { length = 0, reach, half = 0, heavy } = ATTACKS[foe.attack]; whole = foe.left; uniforms.uLength.value = length; uniforms.uReach.value = reach; uniforms.uHalf.value = half; uniforms.uHeavy.value = heavy ? 1 : 0; },
    update(dt, foe, y, on) {
      show += ((on ? 1 : 0) - show) * Math.min(1, dt * (on ? 16 : 11)); mesh.visible = show > 0.02; if (!mesh.visible) return;
      if (on) { mesh.position.set(foe.x, y, foe.z); mesh.rotation.y = Math.atan2(foe.dir[0], foe.dir[1]); uniforms.uFull.value = 1 - Math.max(0, foe.left) / whole; }
      uniforms.uShow.value = show; uniforms.uSet.value = on && foe.left <= ATTACKS[foe.attack].set ? 1 : 0;
    },
  };
}

/** `calm()`: the player wants little motion: no bursts, only the area, the blade and the dust. */
export function createDuelFx(group, floorY, { phone = false, calm } = {}) {
  const flashes = createFlashes(); const area = createArea(); group.add(flashes.mesh, area.mesh);
  const trail = createSwordTrail({ THREE, scene: group, colors: { foe: { color: '#ff6a2a', inner: 0.25 }, heavy: { color: '#ff1f35', inner: 0.15 }, gold: { color: '#ffd277', inner: 0.3 }, me: { color: '#bfe2ff', inner: 0.3 } }, level: phone ? 'phone' : 'full' });
  const hilt = new THREE.Vector3(); const tip = new THREE.Vector3(); const spot = new THREE.Vector3(); const along = new THREE.Vector3(); const out = new THREE.Vector3();
  let mode = 'wait'; let cutting = false;
  const blade = (sword) => { sword.updateWorldMatrix(true, false); sword.localToWorld(hilt.set(0, 0.2, 0)); sword.localToWorld(tip.set(0, 1.03, 0)); };
  return {
    /** What duel.js reports. `me`: where the player stands; the blow lands between the two, nearer to the one who is hit. */
    event(type, me, foe) {
      const dx = me.x - foe.x; const dz = me.z - foe.z; const d = Math.hypot(dx, dz) || 1; out.set(dx / d, 0.25, dz / d); along.set(-dz / d * 0.8, -0.6, dx / d * 0.8);
      const near = (share, height) => spot.set(foe.x + dx * share, floorY + height, foe.z + dz * share);
      const still = !!calm?.();
      if (type === 'hurt') { near(0.85, 1.2); trail.mark(spot, along, true, 'foe', out); if (!still) flashes.add(HURT, spot.x, spot.y, spot.z, -0.55); }
      else if (type === 'parried') { near(0.6, 1.3); trail.mark(spot, along, true, 'gold', out.negate()); if (!still) flashes.add(PARRIED, spot.x, spot.y, spot.z); }
      else if (type === 'turned') { near(0.6, 1.3); trail.mark(spot, along, false, 'gold', out.negate()); if (!still) flashes.add(PARRIED, spot.x, spot.y, spot.z, 0, 0.6); }
      else if (type === 'blocked') { near(0.4, 1.25); trail.mark(spot, along, false, 'gold', out); if (!still) flashes.add(BLOCKED, spot.x, spot.y, spot.z); }
      else if (type === 'hit') { near(0.15, 1.2); trail.mark(spot, along, false, 'me', out.negate()); }
      else if (type === 'missed') flashes.add(DUST, foe.x, floorY + 0.09, foe.z, 3, 0.7);
    },
    update(dt, foe, sword, camera, over) {
      if (foe.mode !== mode) {
        mode = foe.mode; blade(sword);
        if (mode === 'windup' && !over) { area.begin(foe); flashes.add(GLINT, tip.x, tip.y, tip.z, ATTACKS[foe.attack].heavy ? 1 : 0); }
        if (mode === 'lunge' || mode === 'sweep') flashes.add(DUST, foe.x, floorY + 0.09, foe.z, 0, 0.8);
      }
      const { mode: striking, heavy } = ATTACKS[foe.attack]; const cuts = mode === striking && !over;
      if (cuts) { blade(sword); trail.sample(hilt, tip, heavy ? 'heavy' : 'foe', { hand: 0 }); } else if (cutting) trail.end(0);
      cutting = cuts;
      area.update(dt, foe, floorY + 0.075, mode === 'windup' && !over);
      flashes.update(dt); trail.update(dt, camera);
    },
    clear() { trail.end(0); trail.clear(); mode = 'wait'; cutting = false; },
  };
}
