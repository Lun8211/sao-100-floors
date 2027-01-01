// 殘影：反天使亮著樁時，她每一劍後面跟著一道夜色花瓣聚成的影子，慢半拍從原地撲過來再揮一次。
// 規則在 crew.mjs（g.ghosts），這裡只讀。影子用共用的替身（double.mjs 的 shadow），擺同一招的姿勢。
import * as THREE from 'three';
import { CFG } from '../rules/config.mjs';
import { captainPose } from '../poses/poses.mjs';
import { menace } from '../rules/crew.mjs';
import { sin, cos, PI, max, min, smooth } from '../../core/math.mjs';

const VIOLET = '#8f6bff',
  { delay, half } = CFG.ghost,
  AFTER = 0.55;
// 刀光照招式的樣子：傾斜多少、從哪一邊揮；lance 是突刺，除了扇形再加一道直線
const CUT = {
  refuse: { tilt: 0.16 }, salute: { tilt: -0.5, dir: -1 }, petal: { tilt: 0.4 }, echo: { tilt: -0.25, dir: -1 },
  shadow: { tilt: 0.7 }, spin: { tilt: 0.06 }, riposte: { tilt: -0.35, dir: -1 }, cross2: { tilt: 0.9 }, rush: { lance: true },
  dash: { lance: true }, triple3: { lance: true }, flurry5: { lance: true },
};

// 地上的扇形：殘影會砍到的範圍，光走到邊緣就是劍落下的時候
const omen = () =>
  new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uP: { value: 0 }, uA: { value: 0 }, uR: { value: 3 } },
      vertexShader:
        'uniform float uR; varying vec2 vP; void main(){ vP = position.xz * 1.05; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * uR * 1.05, 0., position.z * uR * 1.05, 1.); }',
      fragmentShader: `uniform float uP, uA; varying vec2 vP; void main(){ float r = length(vP), a = abs(atan(vP.x, vP.y)); if (r > 1.02 || a > ${half.toFixed(3)}) discard;
    float edge = smoothstep(.03, .005, abs(r - .985)) + smoothstep(.05, .01, (${half.toFixed(3)} - a) * r), front = smoothstep(.16, 0., abs(r - uP)), feather = pow(.5 + .5 * sin(a * 40. + sin(r * 9.)), 5.);
    gl_FragColor = vec4(vec3(.5, .34, 1.) * (edge * .7 + front * .75 + step(r, uP) * (.1 + .16 * feather) * r) * uA, 1.); }`,
    }),
  );

// 彈反的提示：和金色圈同樣的縮法（半徑和「離命中幾秒」成固定比例），圈貼到中間那一圈就是按的時機
const hoop = () =>
  new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
      uniforms: { uRad: { value: 1 }, uShut: { value: 0 }, uA: { value: 0 } },
      vertexShader:
        'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform float uRad, uShut, uA; varying vec2 vP; void main(){ float r = length(vP), w = mix(.032, .065, uShut), line = smoothstep(w, w * .35, abs(r - uRad)), tail = step(uRad, r) * exp(-(r - uRad) * 9.) * .3, goal = smoothstep(.02, .006, abs(r - .26)) * .5;
    gl_FragColor = vec4(vec3(.76, .6, 1.) * (line * (1.1 + uShut * 1.6) + tail + goal + uShut * exp(-r * 4.) * .7) * uA, 1.); }`,
    }),
  );

export function createGhostFx({ root, double, strikes, flash, sfx, camera }) {
  const ring = hoop();
  Object.assign(ring, { name: 'ghost-ring', visible: false, frustumCulled: false, renderOrder: 5 });
  root.add(ring);
  let rung = 0;
  // 圈跟著影子的頭。只有會砍到玩家時才出現
  const cue = g => {
    const m = menace(g),
      left = m ? m.left - CFG.guard.cue : 9;
    ring.visible = !!m && m.q.id === now?.id;
    if (!ring.visible) return;
    const u = ring.material.uniforms;
    shade.bones.Head.getWorldPosition(ring.position);
    ring.quaternion.copy(camera.quaternion);
    u.uRad.value = 0.26 + max(0, left) * 1.8;
    u.uShut.value = left <= 0 ? 1 : 0;
    u.uA.value = min(1, m.q.t / 0.07);
    if (left <= 0 && rung !== m.q.id) {
      rung = m.q.id;
      sfx('glint', { gain: 0.5, rate: 1.35 });
    }
  };
  const mark = omen(),
    shade = double.body;
  Object.assign(mark, { name: 'ghost-omen', visible: false, frustumCulled: false, renderOrder: 1 });
  root.add(mark);
  let now = null;
  const cut = q => {
    const c = CUT[now.k] ?? {},
      at = { x: q.x, z: q.z, f: q.f },
      calm = flash.calm ? 0.55 : 1;
    strikes.slash({
      ...at,
      y: 1.05, reach: q.reach,
      half,
      tilt: c.tilt ?? 0,
      dir: c.dir ?? 1,
      inner: 0.3, color: VIOLET, ink: 0.95, power: 0.9 * calm,
    });
    if (c.lance) strikes.lance({ ...at, y: 1.15, reach: q.reach + 0.6, width: 0.6, color: VIOLET, ink: 0.95, power: calm });
    strikes.chips({ ...at, y: 0.55, kind: 'dusk', size: q.reach * 0.95, spread: half, up: 0.9, color: VIOLET });
    sfx('strike', { gain: 0.55, rate: 1.35 });
    sfx('gust', { gain: 0.3, rate: 1.5 });
  };
  return {
    start(boss, id, k) {
      double.wear('shadow');
      now = { id, k, cut: false, tele: CFG.moves[k].tele, boss: { ...boss, move: k, fin: null, echo: null, veil: null } };
      shade.reset();
    },
    update(dt, g) {
      const q = now && g.ghosts.find(x => x.id === now.id),
        t = q ? q.t - delay : 0;
      if (!q || t > AFTER) {
        if (now) double.show(false);
        mark.visible = ring.visible = false;
        now = null;
        return;
      }
      if (t >= 0 && !now.cut) {
        now.cut = true;
        cut(q);
      }
      // 影子在她身側聚起來、舉劍（左右輪流，才不會被玩家擋住），再往中間撲一步揮下，之後散成花瓣
      const pose = t < 0 ? { state: 'tele', dur: now.tele, t: max(0, now.tele + t) } : { state: 'strike', dur: 0.3, t },
        step = 0.35 * smooth(q.t / delay) + (t > 0 ? 0.75 * smooth(t / 0.1) : 0),
        aside = (q.id % 2 ? 1 : -1) * 1.25 * (1 - 0.75 * smooth(t / 0.12));
      double.show(true);
      double.place(
        q.x + sin(q.f) * step + cos(q.f) * aside,
        q.z + cos(q.f) * step - sin(q.f) * aside,
        q.f - (0.35 * aside) / 1.25,
      );
      shade.pose(...captainPose({ ...now.boss, ...pose }), dt);
      shade.update(dt, { phase: 1 });
      double.set(
        t < 0 ? 0.1 + 0.8 * (1 - smooth(q.t / 0.24)) : 0.1 + 0.95 * smooth((t - 0.12) / (AFTER - 0.12)),
        t < 0 ? 0.5 * smooth(q.t / delay) : 1.4 * (1 - smooth(t / 0.3)),
      );
      const m = mark.material.uniforms;
      mark.visible = true;
      mark.position.set(q.x, 0.045, q.z);
      mark.rotation.y = q.f;
      m.uR.value = q.reach;
      m.uP.value = min(1, q.t / delay);
      m.uA.value = (t < 0 ? min(1, q.t / 0.1) : max(0, 1 - t / 0.22)) * (flash.calm ? 0.6 : 1);
      cue(g);
    },
    clear() {
      now = null;
      double.show(false);
      mark.visible = ring.visible = false;
    },
    dispose() {
      for (const m of [mark, ring]) {
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
