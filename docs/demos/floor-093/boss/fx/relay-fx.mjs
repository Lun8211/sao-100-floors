// Switch「接力」的演出（規則在 boss/rules/relay.mjs，這裡只讀）。
//   交棒：停格一瞬、喊一聲，隊友拖著流光從玩家身邊衝過去，落劍時整個炸開。
//   亮圈：隊友彈開她，兩把劍相碰的地方亮起一圈。光沿著圈繞掉，剩多少就是還有多少時間可以接回來。
//   接棒：玩家拖著流光衝回她面前。第四次兩個人一起斬，花和震波一起炸開。
import * as THREE from 'three';
import { CFG } from '../rules/config.mjs';
import { sin, cos, min, max, hypot, atan2, clamp } from '../../core/math.mjs';

const LIFE = 0.24, // 流光留多久
  SEG = 12,
  TINT = { player: '#a9c8ff', ally: '#ffe6c8', ally2: '#ffc794', wall: '#d6e4ff' };

// 一道流光：跟著衝刺的人，一條一條橫的光，越後面越淡
function streak(color) {
  const g = new THREE.BufferGeometry(),
    P = new Float32Array((SEG + 1) * 6),
    U = new Float32Array((SEG + 1) * 4),
    I = [];
  for (let i = 0; i < SEG; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(I);
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uC: { value: new THREE.Color(color) }, uA: { value: 1 } },
      vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 uC; uniform float uA; varying vec2 v;
        float h(float n){ return fract(sin(n * 91.7) * 4375.5); }
        void main(){ float y = v.y * 17., i = floor(y), f = fract(y) - .5, line = exp(-f * f * 22.) * step(.35, h(i)) * (.4 + .6 * h(i + 7.)), reach = smoothstep(h(i + 3.) * .55, 1., v.x), soft = exp(-pow((v.y - .5) * 2.6, 2.)) * .3;
          gl_FragColor = vec4(mix(uC, vec3(1.), .35 * reach) * (line * reach + soft * v.x * v.x) * smoothstep(0., .12, v.y) * smoothstep(1., .85, v.y) * uA, 1.); }`,
    }),
  );
  m.name = 'relay-streak';
  m.frustumCulled = false;
  m.visible = false;
  m.renderOrder = 3;
  let pts = [];
  return {
    mesh: m,
    start() {
      pts = [];
    },
    // on：還在衝；at：人現在在哪裡
    step(dt, on, at, calm) {
      for (const q of pts) q.t += dt;
      while (pts.length && pts[0].t > LIFE) pts.shift();
      if (on) pts.push({ x: at.x, z: at.z, t: 0 });
      m.visible = pts.length > 1;
      if (!m.visible) return;
      const n = pts.length - 1;
      for (let i = 0; i <= SEG; i++) {
        const k = (i / SEG) * n,
          a = pts[Math.floor(k)],
          b = pts[min(n, Math.floor(k) + 1)],
          s = k - Math.floor(k),
          x = a.x + (b.x - a.x) * s,
          z = a.z + (b.z - a.z) * s;
        P.set([x, 0.25, z, x, 1.7, z], i * 6);
        U.set([i / SEG, 0, i / SEG, 1], i * 4);
      }
      g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = true;
      m.material.uniforms.uA.value = (calm ? 0.5 : 1.1) * (on ? 1 : max(0, 1 - pts.at(-1).t / LIFE));
    },
    clear() {
      pts = [];
      m.visible = false;
    },
  };
}

export function createRelayFx({ root, camera, game, strikes, roll, bloom, gust, sfx, S, flash, hud, say, t, touch, jolt }) {
  const trails = { player: streak(TINT.player), ally: streak(TINT.ally), ally2: streak(TINT.ally2), wall: streak(TINT.wall) },
    ring = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
        uniforms: { uLeft: { value: 0 }, uAge: { value: 0 }, uA: { value: 0 } },
        vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform float uLeft, uAge, uA; varying vec2 v; float bell(float x, float w){ x /= w; return exp(-x * x); }
          void main(){ float r = length(v), a = fract(atan(v.x, v.y) / 6.28318 + 1.), on = smoothstep(uLeft + .012, uLeft - .012, a), line = bell(r - .7, .03), glow = bell(r - .7, .12) * .35, tip = bell(r - .7, .07) * exp(-pow((a - uLeft) * 26., 2.)) * 1.2;
            float I = (line * 1.4 + glow) * mix(.14, 1., on) + tip + bell(r - .7 - uAge * 1.6, .1) * max(0., 1. - uAge * 1.6) * .8; gl_FragColor = vec4(mix(vec3(.58, .78, 1.), vec3(1.), line * on * .7 + tip * .5) * I * uA * smoothstep(1.7, 1.3, r), 1.); }`,
      }),
    );
  Object.assign(ring, { name: 'relay-ring', visible: false, frustumCulled: false, renderOrder: 5 });
  root.add(ring, ...Object.values(trails).map(q => q.mesh));
  const gone = { t: 9 }, // 圈收掉的那一下
    slow = s => (S.slow = max(S.slow, flash.calm ? 0 : s)),
    quake = k => (S.quake = max(S.quake, flash.calm ? 0 : k)),
    told = () => S.relayed ?? (S.relayed = { out: false, cue: false }),
    // 掛著的說明收起來：喊的那一聲浮在頭上，不必再寫一次
    hush = () => document.querySelector('#msg')?.classList.add('off');
  // 衝過去的路上：花瓣往兩旁讓開，腳下揚起霜塵
  const rush = (e, a, f) => {
    strikes.dust({ x: a.x, z: a.z, size: 2.2, power: 0.9 });
    gust.blow({ x: a.x, z: a.z, f, half: 0.9, reach: 5.5, power: 1.1 });
    sfx('rush', { gain: 0.75, rate: 1.18 });
  };
  const ON = {
    relayOut: e => {
      const g = game(),
        a = g[e.who],
        p = g.player;
      trails[e.who].start();
      S.rush = 0.7; // 彈反的慢動作不等了（boss/court.mjs）
      slow(0.07);
      quake(0.4);
      rush(e, a, atan2(p.x - a.x, p.z - a.z));
      // 錯身的那一下：兩個人中間的花瓣被捲起來
      strikes.chips({ x: e.x + cos(e.f) * e.side * 0.6, z: e.z - sin(e.f) * e.side * 0.6, y: 0.9, f: e.f, kind: 'petal', size: 2.6, up: 0.8, color: '#f6cfda', delay: 0.12 });
      if (e.just) sfx('glint', { gain: 0.5, rate: 1.3 });
      if (!told().out) {
        S.relayed.out = true;
        say(t('relay.out'), t('relay.outSub'), 2.6);
      } else hush();
    },
    relayHit: e => {
      const b = game().boss,
        big = e.both ? 1.5 : 1;
      if (!e.hit) return;
      strikes.lance({ x: e.x, z: e.z, f: e.f, y: 1.2, reach: 3.6 * big, width: 0.7, color: TINT[e.who], ink: 0.5, power: flash.calm ? 0.6 : 1.1 });
      strikes.chips({ x: b.x, z: b.z, y: 1.1, f: e.f, kind: 'petal', size: 3 * big, spread: 1.4, up: 1, color: '#ffe0c0' });
      sfx('finisher', { gain: 0.75 * min(1.25, big), rate: 1.12 });
      jolt(e.who, 1.4, 0.4, 0.5);
      quake(0.7 * big);
      S.kick = max(S.kick, 0.7);
      slow(e.both ? 0.3 : 0.05);
      if (!e.both) return;
      roll.roll({ x: b.x, z: b.z, from: 0.6, reach: 10, speed: 22, tall: 1.4, color: '#ffe3c2', power: 0.9 });
      bloom.burst({ x: b.x, z: b.z, size: 0.55 });
      sfx('burst', { gain: 0.8, rate: 0.85 });
      hud.num(t('relay.n', { n: CFG.relay.most }), b.x, 2.75, b.z, '#ffd58a', true);
    },
    relayCue: e => {
      ring.position.set(e.x, 1.3, e.z);
      sfx('glint', { gain: 0.8, rate: 1.05 });
      sfx('salute', { gain: 0.45, rate: 1.35 });
      if (!told().cue) {
        S.relayed.cue = true;
        say(t('relay.cue'), t(touch ? 'relay.cueTouch' : 'relay.cueSub'), 2.4, true);
      }
    },
    relayIn: e => {
      const { player: p, boss: b } = game();
      trails.player.start();
      S.rush = 0.7;
      slow(0.06);
      quake(0.45);
      gone.t = 0;
      hush();
      if (!e.both) hud.num(t('relay.n', { n: e.n }), b.x, 2.75, b.z, '#ffd58a', true);
      sfx('switch', { gain: 0.7, rate: 1.15 });
      rush(e, p, atan2(b.x - p.x, b.z - p.z));
    },
    relayMiss: () => {
      gone.t = 0;
    },
  };
  let age = 0,
    again = null;
  // 只按 Switch 會用哪一招：那一格填上顏色，Switch 的提示下面也寫出名字（手機由 mobile/touch.js 照著亮）
  const pick = id => {
    if (id === again) return;
    again = id;
    const k = Object.keys(CFG.skills);
    document.querySelectorAll('#skills > div').forEach((e, i) => e.classList.toggle('again', k[i] === id));
    document.querySelector('#sw')?.style.setProperty('--again', id ? JSON.stringify(t('skill.' + id)) : '""');
  };
  return {
    ON,
    // 喊出來的那一聲：每一種換手都喊，也包括十三劍的空檔與主根浮起時。往隊友的另一邊偏一點，不和「彈反」疊在一起
    shout() {
      const { player: p, boss: b, relay } = game(),
        f = atan2(p.x - b.x, p.z - b.z),
        s = game()[relay.last]?.side ?? 1;
      hud.num(t('relay.call'), p.x - cos(f) * s * 0.9, 2, p.z + sin(f) * s * 0.9, '#fff0d2', true);
    },
    // 接棒的短招一下很重（CFG.relay.in.heft）：劍光拉長、停格久一點，和四方斬一劍一劍打的感覺分得開
    blow(e) {
      const { player: p, boss: b } = game(),
        k = (p.gain ?? 1) / 3;
      if (e.who !== 'player' || !e.skill || e.kind === 'block' || k < 0.5) return;
      const f = atan2(b.x - p.x, b.z - p.z);
      strikes.lance({ x: p.x, z: p.z, f, y: 1.2, reach: 3.2 + k, width: 0.55 + 0.3 * k, color: TINT.player, ink: 0.55, power: flash.calm ? 0.6 : 0.7 + 0.5 * k });
      strikes.chips({ x: b.x, z: b.z, y: 1.1, f, kind: 'petal', size: 2.2 + 1.4 * k, spread: 1.4, up: 1, color: '#f6cfda' });
      sfx('finisher', { gain: 0.45 + 0.4 * k, rate: 1.2 - 0.18 * k });
      jolt('player', 1.4, 0.4, 0.5);
      quake(0.35 + 0.45 * k);
      S.kick = max(S.kick, 0.35 + 0.4 * k);
      slow(0.04 + 0.05 * k);
    },
    update(dt, g) {
      for (const [who, q] of Object.entries(trails)) {
        const a = g[who];
        // 盾衛只有眠櫻庭開了攻略組才有
        if (a) q.step(dt, !!a.dash && a.dash.t >= 0, a, flash.calm);
      }
      const q = g.relay,
        on = q.cue > 0,
        U = ring.material.uniforms;
      if (on && !ring.visible) age = 0;
      age += dt;
      gone.t += dt;
      ring.visible = on || gone.t < 0.18;
      document.body.classList.toggle('relay', on);
      pick(on ? (g.lastSkill ?? CFG.relay.in.plain) : null);
      if (!ring.visible) return;
      const { boss: b } = g,
        d = hypot(camera.position.x - b.x, camera.position.z - b.z);
      ring.quaternion.copy(camera.quaternion);
      ring.scale.setScalar(clamp(d / 9, 0.75, 1.5) * (on ? 1 : 1 + gone.t * 3));
      U.uAge.value = age;
      if (on) U.uLeft.value = clamp(q.cue / CFG.relay.cue);
      U.uA.value = on ? min(1, age / 0.06) : max(0, 1 - gone.t / 0.18);
    },
    clear() {
      for (const q of Object.values(trails)) q.clear();
      ring.visible = false;
      gone.t = 9;
      document.body.classList.remove('relay');
      pick(null);
    },
    dispose() {
      document.body.classList.remove('relay');
      for (const m of [ring, ...Object.values(trails).map(q => q.mesh)]) {
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
