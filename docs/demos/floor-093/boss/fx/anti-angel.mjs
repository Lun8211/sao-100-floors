// 被動「反天使」的畫面（floors/floor-093/boss.md §4）：在她面前沒有人會死。致命傷停在 1 點血，人被樹根包住睡著，外圍亮起一根黑鋼樁，她的傷害與速度各 +3%。
//   一直看得到的：十二根樁各有一條暗的細根線連到她。
//   有人睡著時：熱從胸口化成極光流向樁，樁頂亮起，再像一條光河垂向她（aurora-river.mjs），點亮光環邊上的一顆光珠，背後伸出一道冕流（corona.mjs）。救醒就散掉、熄滅；睡過頭，那根樁就一直亮著。
//   她斬斷主根之後：十二條線一起斷掉，光珠滴落，被動失效。
// 規則在 combat.mjs（fall、wake、boost），這裡只讀。光只走在細根線裡，不是光束。她的位置要保密的招（無光之影、花影齊斬）期間，線全部隱藏。
import * as THREE from 'three';
import { MIST } from '../../core/aurora.mjs';
import { CFG } from '../rules/config.mjs';
import { sin, cos, PI, min, max, atan2, smooth, clamp, ease } from '../../core/math.mjs';
import { createAscend } from './ascend.mjs';
import { LIMB, ORDER } from './corona.mjs';
import { createRiver } from './aurora-river.mjs';
import { createSleepWings } from './sleep-wings.mjs';
const N = CFG.arena.pillars,
  R = CFG.arena.pillarR,
  TOP = 8.9,
  SEG = 26,
  BODY = 6, // 一次最多幾條由人流向樁的光
  T = { chest: 0.25, climb: 1.05, cross: 1.65 }; // 秒：胸口亮起、線爬到樁頂、線走到光環
const PYLONS = Array.from({ length: N }, (_, i) => {
  const a = ((i + 0.5) / N) * PI * 2;
  return new THREE.Vector3(sin(a) * R, TOP, cos(a) * R);
});

// gain(n)、lose(n, who)：第 n 根樁的光走到她身上、who 醒來所以樁熄了一根（畫面以外的反應由外面接：訊息、慢動作、震動）
export function createAntiAngel({
  root,
  cap,
  camera,
  phone = false,
  flash,
  sfx = () => {},
  me,
  mate,
  kin = null,
  crowd = null,
  gain = () => {},
  lose = () => {},
}) {
  const ascend = createAscend({ root, cap, phone, flash });
  const bodyFor = who => (who === 'player' ? me : who === 'ally2' ? kin : mate);
  // 攻略組的人（fx/raid-view.mjs）：who 是 'r' 加上第幾個。他們沒有自己的骨架，胸口在哪裡要問人群
  const extra = who => crowd?.find(who) ?? null;
  const V = () => new THREE.Vector3(),
    slots = Array.from({ length: N }, () => null),
    S = { on: false, reveal: -1, dead: 0, wave: 9, pop: 0, shown: 0, hush: 0 },
    tmp = V(),
    tmp2 = V(),
    crownAt = V();
  let clock = 0;

  /* ---------- 細根線：一次繪製。每條有起點、終點與狀態 ---------- */
  const COUNT = N + BODY,
    geo = new THREE.InstancedBufferGeometry(),
    sp = [],
    ix = [];
  for (let i = 0; i <= SEG; i++) sp.push(i / SEG, -1, 0, i / SEG, 1, 0);
  for (let i = 0; i < SEG; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  geo.setIndex(ix);
  const attr = (n, name) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * n), n).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    },
    aA = attr(3, 'aA'),
    aB = attr(3, 'aB'),
    aS = attr(4, 'aS'),
    aK = attr(2, 'aK');
  geo.instanceCount = COUNT; // aS：底色亮度、流動亮度、走到哪裡（0～1）、斷開多少；aK：垂多低、顏色偏紫
  const threads = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uPx: { value: 1 / 900 } },
      vertexShader: `attribute vec3 aA, aB; attribute vec4 aS; attribute vec2 aK; uniform float uT, uPx; varying float vK, vX, vL, vId, vN; varying vec4 vS; varying vec2 vC;
    vec3 P(float k){ vec3 m = mix(aA, aB, .5); m.y -= aK.x; vec3 p = mix(mix(aA, m, k), mix(m, aB, k), k); float w = k * (1. - k) * 4.; p += vec3(sin(k * 17. + uT * 1.3 + aA.x), sin(k * 23. + uT * 1.7 + aA.z) * .6, cos(k * 19. + uT * 1.1 + aA.z)) * .05 * w; float gap = aS.w * w; p.y -= gap * gap * 1.6; return p; }
    void main(){ float k = position.x; vec3 p = P(k), d = P(min(1., k + .03)) - P(max(0., k - .03)), n = normalize(cross(d, p - cameraPosition)); float far = distance(p, cameraPosition); vK = k; vX = position.y; vS = aS; vC = aK; vL = distance(aA, aB); vId = float(gl_InstanceID); vN = smoothstep(2.5, 9., far);
      gl_Position = projectionMatrix * viewMatrix * vec4(p + n * position.y * max(.012, far * uPx * .8), 1.); }`,
      fragmentShader: `varying float vK, vX, vL, vId, vN; varying vec4 vS; varying vec2 vC;
    void main(){ if (vK > vS.z || abs(vK - .5) < vS.w * .5) discard; float e = 1. - vX * vX, strand = .6 + .4 * sin(vK * vL * 3. + vX * 2.6 + vId), ends = smoothstep(0., .04, vK) * smoothstep(1., .985, vK);
      gl_FragColor = vec4(mix(vec3(.3, .92, .8), vec3(.66, .5, .98), vC.y) * e * vS.x * strand * (.35 + .65 * abs(vK - .5) * 2.) * ends * vN, 1.); }`,
    }),
  );
  threads.frustumCulled = false;
  threads.renderOrder = 2;
  threads.name = 'anti-threads';
  root.add(threads);
  const river = createRiver({ root, flows: COUNT, phone });

  /* ---------- 光環邊緣的十二顆光珠：亮一根樁就亮一顆，像日蝕邊緣漏出來的光。斬斷主根時全部滴落 ---------- */
  const crown = new THREE.InstancedMesh(new THREE.SphereGeometry(0.017, phone ? 8 : 12, phone ? 6 : 8), new THREE.MeshBasicMaterial({ toneMapped: false }), N),
    o3 = new THREE.Object3D(),
    DARK = new THREE.Color('#3f6f70'),
    LIT = new THREE.Color('#c9fff4'),
    GONE = new THREE.Color('#a98cff'),
    col = new THREE.Color();
  crown.name = 'anti-crown';
  crown.frustumCulled = false;
  cap.root.add(crown);
  for (let i = 0; i < N; i++) crown.setColorAt(i, DARK);
  const fallen = Array.from({ length: N }, () => ({ y: 0, v: 0 }));

  /* ---------- 樁頂與胸口的光、她腳下的環 ---------- */
  const glow = (frag, name) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uA: { value: 0 }, uP: { value: 0 }, uC: { value: new THREE.Color('#8ff2e2') } },
        vertexShader:
          'varying vec2 v; void main(){ v = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'uniform float uA, uP; uniform vec3 uC; varying vec2 v; ' +
          (frag.includes('void main')
            ? frag
            : 'void main(){ float r = length(v), a = atan(v.y, v.x); if (r > 1.) discard; ' + frag + ' }'),
      }),
    );
    m.visible = false;
    m.frustumCulled = false;
    m.name = name;
    m.renderOrder = 3;
    root.add(m);
    return m;
  };
  // 一團亮起來再散開的光，沒有十字星芒
  const STAR =
    'float w = .14 + .2 * uP, q = (r - uP * .8) / w, k = (exp(-r * r * 14.) * 1.3 * (1. - uP) + exp(-q * q) * .32 * (1. - uP)) * smoothstep(1., .6, r); gl_FragColor = vec4(mix(uC, vec3(1.), exp(-r * r * 40.)) * k * uA, 1.);';
  const flares = [glow(STAR, 'anti-flare'), glow(STAR, 'anti-flare-2')],
    heart = glow(
      'float q = (r - uP) / .22; gl_FragColor = vec4(uC * (exp(-r * r * 9.) + exp(-q * q) * .3 * (1. - uP)) * smoothstep(1., .55, r) * uA, 1.);',
      'anti-heart',
    ),
    ring = glow(
      MIST +
        'void main(){ float r = length(v), a = atan(v.y, v.x); if (r > 1.) discard; vec2 d = v / max(r, .001); float n = mn(d * 1.7 + 5. + uP) * .6 + mn(d * 3.9 + 20. - uP) * .4, q = (r - uP * .86 - (n - .5) * .16) / .17, k = exp(-q * q) * (.35 + .9 * n) + exp(-pow(max(0., uP * .86 - r) / .45, 2.)) * smoothstep(uP * .86 + .1, uP * .86 - .25, r) * .1 * n; gl_FragColor = vec4(mix(uC, vec3(.42, .3, .95), smoothstep(.35, .8, n) * .7) * k * smoothstep(1., .8, r) * uA, 1.); }',
      'anti-ring',
    );
  ring.rotation.x = -PI / 2;
  ring.renderOrder = 0;
  let gems = null;
  const findGems = () => {
    root.traverse(o => {
      if (!gems && o.isInstancedMesh && o.count === N && /Octa/.test(o.geometry.type)) gems = o;
    });
  };

  // 睡著的那一刻：花瓣聚成一雙翼，合攏成花苞把人蓋住，散去之後就是樹根的繭
  const cloak = createSleepWings({ phone });
  root.add(cloak.mesh);

  // 挑一根畫面裡看得到、又不會被她擋住的樁
  function pick(who) {
    camera.getWorldDirection(tmp);
    const f = atan2(tmp.x, tmp.z);
    let best = -1,
      cost = 99;
    PYLONS.forEach((p, i) => {
      if (slots[i]) return;
      const a = Math.abs(
          atan2(
            sin(atan2(p.x - camera.position.x, p.z - camera.position.z) - f),
            cos(atan2(p.x - camera.position.x, p.z - camera.position.z) - f),
          ),
        ),
        c = Math.abs(a - (camera.aspect < 1 ? 0.16 : 0.34));
      if (c < cost) {
        cost = c;
        best = i;
      }
    });
    return best < 0 ? 0 : best;
  }
  const flare = (m, at, size, sec = 1) => {
    m.visible = true;
    m.position.copy(at);
    m.userData = { t: 0, size, sec };
  };
  const count = () => slots.filter(s => s && !s.off).length;
  const api = {
    ascend,
    slots,
    get count() {
      return S.dead ? 0 : count();
    },
    get lit() {
      return S.dead ? 0 : slots.filter(s => s && !s.off && s.t > T.cross).length;
    },
    get state() {
      return S.dead ? 'broken' : S.on ? 'on' : 'off';
    },
    pop: () => S.pop,
    get hush() {
      return S.hush;
    },
    slotOf: who => slots.find(s => s?.who === who && !s.off),
    // 遊戲事件（g.felt）
    on(e, g) {
      if (S.dead) return;
      const body = bodyFor;
      if (e.type === 'sleep') {
        const i = pick(e.who),
          a = g[e.who],
          some = extra(e.who);
        // 前一批還沒走到樁上，後面的稍微晚一點，一根一根亮
        slots[i] = { i, who: e.who, t: -(e.wait ?? 0), cut: 0, off: false, gone: false, beat: 0, some };
        S.pop = 1;
        if (some) return sfx('shadow', { gain: 0.32, rate: 0.95 });
        body(e.who).root.updateWorldMatrix(true, true);
        cloak.start(e.who, a.f);
        sfx('shadow', { gain: 0.7, rate: 0.8 });
      }
      if (e.type === 'wake') {
        const s = slots.find(q => q?.who === e.who && !q.off);
        if (s) {
          const was = s.t > T.cross;
          s.off = true;
          s.cut = 0.001;
          sfx('cut', { gain: s.some ? 0.3 : 0.6, rate: 1.3 });
          if (was) lose(count(), e.who);
        }
      }
      if (e.type === 'gone') {
        const s = slots.find(q => q?.who === e.who && !q.off);
        if (s) {
          s.gone = true;
          s.goneT = 0;
        }
      }
    },
    // 開戰那一刻：十二根樁依序亮一次，線從樁走到她身上，再暗下去
    reveal() {
      S.on = true;
      S.reveal = 0;
      S.beat = -1;
    },
    break() {
      if (S.dead) return;
      S.dead = 0.001;
      sfx('unbind', { gain: 0.8 });
      for (const f of fallen) {
        f.y = 0;
        f.v = 0.4 + Math.random() * 0.8;
      }
      // 小一點、短一點：鏡頭這時在她背後，太亮會蓋掉割斷的那一下
      flare(flares[0], crownAt, 1.15, 0.55);
    },
    clear() {
      slots.fill(null);
      Object.assign(S, { on: false, reveal: -1, dead: 0, wave: 9, pop: 0, hush: 0 });
      for (const m of [...flares, heart, ring]) m.visible = false;
      cloak.clear();
      for (const f of fallen) f.y = f.v = 0;
      ascend.clear();
    },
    // 每格在她與玩家都擺好之後呼叫
    update(dt, g) {
      clock += dt;
      threads.material.uniforms.uT.value = clock;
      threads.material.uniforms.uPx.value = ((Math.tan((camera.fov * PI) / 360) * 2) / innerHeight) * 0.75;
      const b = g.boss;
      S.pop = max(0, S.pop - dt * 0.7);
      if (!gems) findGems();
      if (!S.on && !S.dead && b.state !== 'intro' && b.bar < 3 && !g.over) api.reveal();
      if (b.released && !S.dead && S.on) api.break();
      if (S.reveal >= 0) {
        S.reveal += dt;
        const n = Math.floor(S.reveal / 0.07);
        if (n !== S.beat && n < N && n % 3 === 0) {
          S.beat = n;
          sfx('beat', { gain: 0.35, rate: 1.5 + n * 0.05 });
        }
        if (S.reveal > 2.6) S.reveal = -1;
      }
      if (S.dead) S.dead += dt;
      cap.root.updateWorldMatrix(true, false);
      cap.halo.updateWorldMatrix(true, false);
      crownAt.setFromMatrixPosition(cap.halo.matrixWorld);
      const secret = ['shadow', 'echo'].includes(b.move) && ['tele', 'strike'].includes(b.state),
        film = b.state === 'intro' || !cap.root.visible;
      S.hush += ((secret || film ? 1 : 0) - S.hush) * ease(secret ? 24 : 5, dt);
      if (!cap.root.visible) S.hush = 1;
      const show = 1 - S.hush;
      // 十二條：樁頂 → 光環
      for (let i = 0; i < N; i++) {
        const s = slots[i],
          p = PYLONS[i],
          rv = S.reveal >= 0 ? S.reveal - i * 0.07 : -1,
          open = S.reveal >= 0 ? clamp(rv / 0.7) : S.on ? 1 : 0,
          wink = rv >= 0 ? smooth(rv / 0.2) * (1 - smooth((rv - 0.8) / 0.9)) : 0,
          a = Math.atan2(crownAt.x - p.x, crownAt.z - p.z);
        let base = S.on ? 0.1 : 0,
          live = wink * 0.55,
          reach = open,
          cut = 0;
        if (s) {
          s.t += dt;
          if (s.gone) s.goneT += dt;
          const on = smooth((s.t - T.climb) / (T.cross - T.climb));
          if (s.off) {
            s.cut = min(1, s.cut + dt / 0.55);
            live = 1 * (1 - s.cut);
            cut = 0;
            if (s.cut >= 1) slots[i] = null;
          } else if (s.t > T.climb) {
            live = max(live, s.t < T.cross ? 1.6 : 1.15 + 0.3 * sin(clock * 3 + i));
            reach = max(on, s.t > T.cross ? 1 : 0);
            base = 0.1;
          }
          if (!s.off && s.t > T.climb && !s.beat) {
            s.beat = 1;
            flare(flares[0], p, s.some ? 3 : 4.6, 1.1);
            sfx('glint', { gain: s.some ? 0.4 : 0.8, rate: 0.62 });
          }
          if (!s.off && s.t > T.cross && s.beat === 1) {
            s.beat = 2;
            S.pop = 1;
            // 攻略組的人倒下比較頻繁：只亮光環，不放那一圈波、也不停下來
            if (s.some) {
              flare(flares[1], crownAt, 1.7, 0.6);
              sfx('embrace', { gain: 0.35, rate: 0.8 });
            } else {
              flare(flares[1], crownAt, 2.6, 0.8);
              S.wave = 0;
              sfx('embrace', { gain: 0.8, rate: 0.7 });
              sfx('wing', { gain: 0.7, rate: 0.75 });
              ascend.gain();
            }
            gain(count(), s.who);
          }
        }
        if (S.dead) {
          cut = min(1, S.dead / 0.5);
          base = 0.5 * (1 - cut);
          live = (1 - cut) * 0.8;
        }
        aA.setXYZ(i, p.x, p.y, p.z);
        aB.setXYZ(i, crownAt.x - sin(a) * 0.3, crownAt.y + 0.06, crownAt.z - cos(a) * 0.3);
        aS.setXYZW(i, base * show * (flash.calm ? 0.8 : 1), 0, reach, cut);
        tmp2.set(crownAt.x - sin(a) * 0.3, crownAt.y, crownAt.z - cos(a) * 0.3);
        river.set(i, p, tmp2, {
          // 攻略組的人點亮的樁：淡一點，好幾根一起亮時才不會把站在底下的人洗白
          live: live * show * (flash.calm ? 0.7 : 1) * (s?.some ? 0.3 : 1),
          reach,
          cut: s?.off ? s.cut : cut,
          violet: s?.gone ? 1 : 0,
          thin: !s,
        });
        aK.setXY(i, 2.6 + (i % 3) * 0.5, s?.gone ? 1 : 0);
        if (gems) {
          col.set(s && !s.off && s.t > T.climb ? (s.gone ? '#a98cff' : '#a9fff0') : '#2b3a46').lerp(LIT, S.dead ? 0 : wink * 0.8);
          gems.setColorAt(i, col);
        }
      }
      if (gems) gems.instanceColor.needsUpdate = true;
      // 兩條：睡著的人的胸口 → 樁頂
      let j = 0;
      heart.visible = false;
      for (const s of slots)
        if (s && j < BODY && (!s.gone || s.goneT < 1.2)) {
          const k = N + j++,
            a = g[s.who];
          if (s.some) crowd.chest(s.some, tmp);
          else bodyFor(s.who).bones.Chest.getWorldPosition(tmp);
          const rest = s.some ? g.raid?.men[s.some.m.i] : null,
            left = rest ? max(0, rest.left) / CFG.sleep.time : a?.state === 'sleep' ? a.sleepT / CFG.sleep.time : 0,
            up = clamp((s.t - T.chest) / (T.climb - T.chest)),
            p = PYLONS[s.i],
            go = s.gone ? s.goneT / 1.2 : 0;
          aA.setXYZ(k, tmp.x, tmp.y, tmp.z);
          aB.setXYZ(k, p.x, p.y, p.z);
          aS.setXYZW(k, 0.08 * (1 - s.cut), 0, smooth(up), s.off ? s.cut : 0);
          // 攻略組的人一次可能睡著好幾個：只在流過去的那一下亮，之後剩一條細線，不然整個畫面都是青的
          river.set(k, tmp, p, {
            live: (s.gone ? 1 - go : 0.5 + 0.6 * left) * (flash.calm ? 0.7 : 1) * (s.some ? 0.16 * max(0.2, 1 - max(0, s.t - 0.9) / 0.9) : 1),
            reach: smooth(up), cut: s.cut, violet: 1 - left, kind: 1, thin: !!s.some,
          });
          aK.setXY(k, 1.2, 1 - left);
          if (s.t < 1.3 || s.off) {
            heart.visible = true;
            heart.position.copy(tmp);
            heart.quaternion.copy(camera.quaternion);
            const u = heart.material.uniforms;
            u.uP.value = s.off ? s.cut : 1 - smooth(s.t / T.chest);
            u.uA.value = s.off ? (1 - s.cut) * 1.2 : smooth(s.t / 0.2) * (1 - smooth((s.t - 0.7) / 0.6)) * 1.5;
            heart.scale.setScalar(0.9);
          }
        }
      for (; j < BODY; j++) {
        aS.setXYZW(N + j, 0, 0, 0, 1);
        river.set(N + j, tmp, tmp, {});
      }
      river.flush(clock);
      for (const a of [aA, aB, aS, aK]) a.needsUpdate = true;
      threads.visible = show > 0.01 || slots.some(Boolean);
      // 光珠：貼在光環的內圈上。沒亮的藏起來；斬斷主根時十二顆都掉下去
      crown.visible = (cap.halo.visible && (S.on || S.reveal >= 0)) || (S.dead > 0 && S.dead < 2.2);
      crown.position.copy(cap.halo.position);
      crown.rotation.copy(cap.halo.rotation);
      let nth = 0;
      for (let i = 0; i < N; i++) {
        const s = slots[i],
          on = s && !s.off && s.t > T.cross ? 1 : 0,
          a = ((on ? ORDER[nth++] : i) / N) * PI * 2, // 和它那一道冕流同一個方位
          rv = S.reveal >= 0 ? S.reveal - i * 0.07 : -1,
          wink = rv >= 0 ? smooth((rv - 0.5) / 0.2) * (1 - smooth((rv - 1.1) / 0.8)) : 0,
          f = fallen[i];
        if (S.dead) {
          f.v -= dt * 7;
          f.y += f.v * dt;
        }
        const r = LIMB * cap.halo.scale.x + 0.004 + (S.dead ? min(0.3, S.dead * 0.4) : 0),
          size = S.dead ? 0.8 * (S.dead > 1.6 ? max(0, 1 - (S.dead - 1.6) / 0.5) : 1) : max(on * (1 + 0.14 * sin(clock * 3 + i)), wink * 0.9);
        o3.position.set(sin(a) * r, max(-crownAt.y + 0.03, cos(a) * r + f.y), 0.012);
        o3.rotation.set(0, 0, 0);
        o3.scale.set(max(0.001, size), max(0.001, size) * (S.dead ? 1 + min(1, -f.v * 0.12) : 1), max(0.001, size));
        o3.updateMatrix();
        crown.setMatrixAt(i, o3.matrix);
        col.copy(DARK).lerp(s?.gone ? GONE : LIT, S.dead ? 1 - smooth((S.dead - 0.8) / 1.2) : max(on, wink));
        crown.setColorAt(i, col);
      }
      crown.instanceMatrix.needsUpdate = crown.instanceColor.needsUpdate = true;
      for (const m of flares)
        if (m.visible) {
          const q = m.userData;
          q.t += dt;
          const k = q.t / q.sec;
          m.quaternion.copy(camera.quaternion);
          m.scale.setScalar(q.size);
          m.material.uniforms.uP.value = min(0.95, k * 1.1);
          m.material.uniforms.uA.value = max(0, 1 - k) ** 1.5 * (flash.calm ? 0.7 : 1.5);
          m.visible = k < 1;
        }
      S.wave += dt;
      ring.visible = S.wave < 1;
      if (ring.visible) {
        ring.position.set(b.x, 0.05, b.z);
        ring.scale.setScalar(8);
        ring.material.uniforms.uP.value = 1 - (1 - S.wave) ** 2.2;
        ring.material.uniforms.uA.value = (1 - S.wave) * 0.75;
      }
      cloak.update(dt, who => bodyFor(who).root.position);
      // 樁越亮，她的劍與光環越盛
      const n = api.lit,
        w = cap.sword.aura?.uniforms.uA;
      if (n && w && b.bar < 3) w.value *= 1 + 0.5 * n;
      if (n && cap.halo.visible) cap.halo.material.uniforms.uLen.value *= 1 + 0.16 * n;
      ascend.update(dt, g, {
        slots,
        lit: n,
        show,
        dead: S.dead > 0,
        at: T.cross,
        wink: i =>
          S.reveal < 0 ? 0 : smooth((S.reveal - i * 0.07 - 0.5) / 0.2) * (1 - smooth((S.reveal - i * 0.07 - 1.3) / 0.8)),
      });
    },
    dispose() {
      for (const m of [threads, crown, ring, heart, cloak.mesh, ...flares]) {
        m.removeFromParent();
        m.geometry.dispose();
        m.material.dispose();
      }
      river.dispose();
      ascend.dispose();
    },
  };
  return api;
}
