// 聖誕活動 Boss「背教者尼可拉斯」：把行動（nick-brain）、外形（nick-model）、雪霧、提示圈、聲音接在一起。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Nicholas, NICK } from './nick-brain.js';
import { createNicholasModel } from './nick-model.js';

const V = () => new THREE.Vector3(),
  clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const MOVE = { sweep: '巨斧橫掃 Axe Sweep', bag: '禮物袋投擲 Sack Throw', snow: '樅樹震落積雪 Falling Snow' };
export const TREE = { x: 0, z: -6, r: 2.6 };

export function createNicholas({
  scene,
  forest,
  sound,
  P,
  me,
  hurtMe,
  near,
  pan,
  feel,
  burst,
  ui,
  toast,
  guide,
  patch,
}) {
  const view = createNicholasModel({ patch, oak: forest.materials.oak }),
    tip = V(),
    hand = V(),
    at = V();
  view.group.visible = false;
  scene.add(view.group);
  let brain = null,
    won = false,
    ten = 0,
    tenAt = 0,
    mist = 0,
    hint = 0,
    dragT = 0;
  // 雪地網格是 1.36 公尺一格，貼地的東西要照網格取高度，不然會埋進去。
  const CELL = 150 / 110,
    ground = (x, z) => {
      const u = (x + 75) / CELL,
        v = (z + 75) / CELL,
        i = Math.floor(u),
        j = Math.floor(v),
        f = u - i,
        g = v - j,
        h = (a, b) => forest.area.height(a * CELL - 75, b * CELL - 75);
      return (
        h(i, j) * (1 - f) * (1 - g) + h(i + 1, j) * f * (1 - g) + h(i, j + 1) * (1 - f) * g + h(i + 1, j + 1) * f * g
      );
    };

  // ── 雪沫與雪霧 ──
  const MAX = 420,
    sprite = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      for (let k = 0; k < 26; k++) {
        const a = Math.random() * 6.28,
          d = Math.random() * 30,
          x = 64 + Math.cos(a) * d,
          y = 64 + Math.sin(a) * d,
          r = 12 + Math.random() * 22,
          q = g.createRadialGradient(x, y, 0, x, y, r);
        q.addColorStop(0, 'rgba(255,255,255,.2)');
        q.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = q;
        g.fillRect(0, 0, 128, 128);
      }
      return new THREE.CanvasTexture(c);
    })();
  const pgeo = new THREE.BufferGeometry(),
    ppos = new Float32Array(MAX * 3),
    pdat = new Float32Array(MAX * 3);
  pgeo.setAttribute('position', new THREE.BufferAttribute(ppos, 3).setUsage(THREE.DynamicDrawUsage));
  pgeo.setAttribute('info', new THREE.BufferAttribute(pdat, 3).setUsage(THREE.DynamicDrawUsage));
  const puffMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { map: { value: sprite }, tint: { value: new THREE.Color('#aebccb') }, high: { value: 900 } },
    vertexShader:
      'attribute vec3 info; varying vec2 vI; uniform float high; void main(){ vI = info.yz; vec4 m = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * m; gl_PointSize = min(700., info.x * high * projectionMatrix[1][1] / max(.4,-m.z)); if (info.y <= 0.) gl_Position = vec4(2.,2.,2.,1.); }',
    fragmentShader:
      'uniform sampler2D map; uniform vec3 tint; varying vec2 vI; void main(){ vec2 p = gl_PointCoord - .5; float c = cos(vI.y), s = sin(vI.y); p = mat2(c,-s,s,c) * p + .5; float a = texture2D(map, p).a * vI.x; if (a < .004 || p.x < 0. || p.y < 0. || p.x > 1. || p.y > 1.) discard; gl_FragColor = vec4(tint, a);\n#include <colorspace_fragment>\n }',
  });
  const cloud = new THREE.Points(pgeo, puffMat);
  cloud.frustumCulled = false;
  cloud.renderOrder = 5;
  scene.add(cloud);
  const puffs = Array.from({ length: MAX }, () => ({
    life: 0,
    max: 1,
    v: V(),
    size: 1,
    grow: 0,
    a: 1,
    fall: 0,
    drag: 1,
    spin: 0,
  }));
  let next = 0;
  function puff(x, y, z, vx, vy, vz, { life = 1, size = 0.6, grow = 1, a = 0.6, fall = 2, drag = 1.5 } = {}) {
    const i = next++ % MAX,
      p = puffs[i];
    ppos.set([x, y, z], i * 3);
    p.v.set(vx, vy, vz);
    Object.assign(p, { life, max: life, size, grow, a, fall, drag, spin: Math.random() * 6 });
  }
  function ringPuff(x, z, n, speed, up, o) {
    const y = ground(x, z) + 0.15;
    for (let k = 0; k < n; k++) {
      const a = ((k + Math.random()) / n) * 6.283,
        s = speed * (0.6 + Math.random() * 0.6);
      puff(
        x + Math.cos(a) * 0.6,
        y,
        z + Math.sin(a) * 0.6,
        Math.cos(a) * s,
        up * (0.3 + Math.random()),
        Math.sin(a) * s,
        o,
      );
    }
  }
  function movePuffs(dt) {
    puffs.forEach((p, i) => {
      if (p.life > 0) {
        p.life -= dt;
        p.v.y -= p.fall * dt;
        p.v.multiplyScalar(Math.exp(-p.drag * dt));
        for (let q = 0; q < 3; q++) ppos[i * 3 + q] += p.v.getComponent(q) * dt;
        const t = 1 - p.life / p.max;
        pdat[i * 3] = p.size + p.grow * t;
        pdat[i * 3 + 1] = p.life > 0 ? p.a * Math.min(1, t * 10) * Math.min(1, (1 - t) * 1.8) : 0;
        pdat[i * 3 + 2] = p.spin;
      } else pdat[i * 3 + 1] = 0;
    });
    pgeo.attributes.position.needsUpdate = pgeo.attributes.info.needsUpdate = true;
  }
  const fogs = [];

  // ── 地面提示圈（HUD）：外圈固定，裡面填滿時就落下 ──
  const rings = [0, 1, 2, 3].map(() => {
    const g = new THREE.CircleGeometry(1, 48, 0).rotateX(-Math.PI / 2),
      full = new THREE.RingGeometry(0.001, 1, 48, 8).rotateX(-Math.PI / 2);
    g.dispose();
    const m = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4,
        uniforms: { k: { value: 0 }, tint: { value: new THREE.Color('#ff5a36') } },
        vertexShader:
          'varying float r; void main(){ r = length(uv - .5) * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
        fragmentShader:
          'varying float r; uniform float k; uniform vec3 tint; void main(){ float a = smoothstep(.93,.955,r) * .95 + (r < k ? .34 : .1); gl_FragColor = vec4(tint, a);\n#include <colorspace_fragment>\n }',
      }),
      o = new THREE.Mesh(full, m);
    o.visible = false;
    o.frustumCulled = false;
    o.userData.flat = Float32Array.from(full.attributes.position.array);
    scene.add(o);
    return { o, m, shell: null };
  });
  function mark(shell) {
    const r = rings.find((q) => !q.shell) || rings[0],
      p = r.o.geometry.attributes.position,
      f = r.o.userData.flat;
    r.shell = shell;
    for (let i = 0; i < p.count; i++) {
      const x = shell.x + f[i * 3] * shell.radius,
        z = shell.z + f[i * 3 + 2] * shell.radius;
      p.setXYZ(i, x, ground(x, z) + 0.06, z);
    }
    p.needsUpdate = true;
    r.m.uniforms.tint.value.set(shell.kind === 'snow' ? '#ff5a36' : '#ffb347');
    r.o.visible = true;
  }

  // ── 斧刃在雪上拖出的溝 ──
  const TRAIL = 150,
    tg = new THREE.BufferGeometry(),
    tp = new Float32Array(TRAIL * 12),
    ti = [];
  for (let i = 0; i < TRAIL; i++) ti.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage));
  tg.setIndex(ti);
  const groove = new THREE.Mesh(
    tg,
    new THREE.MeshBasicMaterial({
      color: '#8fa1b8',
      blending: THREE.MultiplyBlending,
      transparent: true,
      fog: false,
      toneMapped: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  groove.frustumCulled = false;
  scene.add(groove);
  let cut = 0;
  const from = V();
  let cutting = false;
  function drag() {
    view.tip(tip);
    const h = ground(tip.x, tip.z);
    if (tip.y - h > 0.35) {
      cutting = false;
      return;
    }
    if (!cutting) {
      from.copy(tip);
      cutting = true;
      return;
    }
    const dx = tip.x - from.x,
      dz = tip.z - from.z,
      l = Math.hypot(dx, dz);
    if (l < 0.16) return;
    if (l < 2) {
      const w = 0.085 / l,
        i = (cut++ % TRAIL) * 12;
      [
        [from, 1],
        [from, -1],
        [tip, 1],
        [tip, -1],
      ].forEach(([p, s], k) => {
        const x = p.x - dz * w * s,
          z = p.z + dx * w * s;
        tp.set([x, ground(x, z) + 0.035, z], i + k * 3);
      });
      tg.attributes.position.needsUpdate = true;
    }
    from.copy(tip);
  }

  // ── 丟出來的凍硬禮物 ──
  const gift = new THREE.Group(),
    wrapMat = new THREE.MeshStandardMaterial({ color: '#5b6f63', roughness: 0.6 }),
    cord = new THREE.MeshStandardMaterial({ color: '#8c7350', roughness: 0.9 });
  {
    const b = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.5, 0.62, 3, 0.07), wrapMat);
    b.castShadow = true;
    gift.add(b);
    for (const r of [0, Math.PI / 2]) {
      const c = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.54, 0.07, 2, 0.02), cord);
      c.rotation.y = r;
      gift.add(c);
    }
    const frost = new THREE.Mesh(
      new RoundedBoxGeometry(0.6, 0.12, 0.6, 3, 0.05),
      new THREE.MeshStandardMaterial({ color: '#d5dfe6', roughness: 0.8 }),
    );
    frost.position.y = 0.24;
    gift.add(frost);
  }
  gift.visible = false;
  scene.add(gift);
  let flying = null;

  const say = (text, s) => {
    guide(text);
    hint = s;
  };
  function emit(type, data) {
    const g = brain ? near(brain, 45) : 1,
      side = brain ? pan(brain) : 0;
    if (type === 'bell') {
      sound.bell();
      toast('聖誕鐘聲響起。', 3);
    }
    if (type === 'fall') {
      view.group.visible = true;
      sound.music('fight', 0.25);
    }
    if (type === 'land') {
      sound.thud(1, side);
      sound.snowfall(0.9, side);
      feel.emit('slam');
      ringPuff(brain.x, brain.z, 46, 9, 2.2, { life: 1.7, size: 1.2, grow: 2.6, a: 0.75, fall: 0.6, drag: 2.4 });
      shake(26);
      ui.boss(brain);
      say('背教者尼可拉斯。他把斧頭往後拖、聽到刮雪聲，就往後退。揮完會停一下，趁那時候砍。', 11);
    }
    if (type === 'phase') {
      sound.music('fight', data === 2 ? 0.6 : 1);
      shake(14);
      if (data === 2)
        say('第 3 條血。他會伸手進袋子丟東西，看到橘色的圈就離開。落地會起雪霧，看不清楚時聽斧頭的聲音。', 10);
      else say('最後一條血。地上出現紅圈就快離開，被積雪砸到會暈。', 9);
      sound.roar(0.8, side);
    }
    if (type === 'sweep') {
      sound.drag(g, side);
    }
    if (type === 'bag') sound.rustle(g, side);
    if (type === 'snow') {
      for (let k = 0; k < 2; k++)
        setTimeout(
          () => {
            if (brain?.state !== 'snow') return;
            sound.thud(g * 0.8, side);
            shake(16);
          },
          560 + k * 750,
        );
    }
    if (type === 'strike') {
      sound.whoosh(1.2 * g, side);
      view.tip(tip);
      if (data) {
        feel.emit('slam');
        hurtMe(data.from, data);
      }
    }
    if (type === 'throw') {
      view.hand(hand, 'L');
      flying = { shell: data, from: hand.clone() };
      gift.visible = true;
      mark(data);
      sound.whoosh(g * 0.7, side);
    }
    if (type === 'ring') mark(data);
    if (type === 'hit') {
      const s = data.shell,
        r = rings.find((q) => q.shell === s);
      if (r) {
        r.shell = null;
        r.o.visible = false;
      }
      const d = near(s, 30),
        p = pan(s);
      if (s.kind === 'bag') {
        gift.visible = false;
        flying = null;
        sound.burstSnow(d, p);
        fogs.push({ x: s.x, z: s.z, t: 0 });
        burst(s.x, ground(s.x, s.z) + 0.6, s.z, 14, 0.8, '#6d8274', 0.16, 12);
        ringPuff(s.x, s.z, 30, 7, 2.4, { life: 4.3, size: 2.2, grow: 3.6, a: 0.6, fall: 0.05, drag: 1.9 });
        for (let k = 0; k < 24; k++)
          puff(
            s.x + (Math.random() - 0.5) * 7,
            ground(s.x, s.z) + 0.5 + Math.random() * 2.2,
            s.z + (Math.random() - 0.5) * 7,
            (Math.random() - 0.5) * 0.6,
            0.1,
            (Math.random() - 0.5) * 0.6,
            { life: 4.2, size: 3.0, grow: 2, a: 0.26, fall: 0, drag: 0.4 },
          );
      } else {
        sound.snowfall(0.35 + d * 0.6, p);
        if (d > 0.6) feel.emit('slam');
        ringPuff(s.x, s.z, 16, 6, 2.6, { life: 1.2, size: 1.0, grow: 2, a: 0.75, fall: 2, drag: 2.5 });
        burst(s.x, ground(s.x, s.z) + 0.5, s.z, 12, 2.6, '#cfdbe4', 0.24, 11);
      }
      if (data.hit) hurtMe(s, data.hit);
    }
    if (type === 'dead') {
      sound.fall(1, side);
      sound.music('');
      ui.boss(null);
      guide('');
      hint = 0;
      rings.forEach((r) => {
        r.shell = null;
        r.o.visible = false;
      });
      gift.visible = false;
      flying = null;
    }
  }
  // 巨樅抖落的細雪
  function shake(n) {
    for (let k = 0; k < n * 3; k++) {
      const a = Math.random() * 6.28,
        d = 2 + Math.random() * 7;
      puff(TREE.x + Math.cos(a) * d, 7 + Math.random() * 7, TREE.z + Math.sin(a) * d, 0, -2 - Math.random() * 3, 0, {
        life: 2.2,
        size: 0.1 + Math.random() * 0.2,
        grow: 0.25,
        a: 0.8,
        fall: 4,
        drag: 0.3,
      });
    }
  }
  const stand = (o) => {
    at.set(o.x, forest.area.height(o.x, o.z), o.z);
    for (let k = 0; k < 2; k++) forest.resolve(at, 0.75);
    o.x = at.x;
    o.z = at.z;
  };

  function clear() {
    brain = null;
    view.group.visible = false;
    rings.forEach((r) => {
      r.shell = null;
      r.o.visible = false;
    });
    gift.visible = false;
    flying = null;
    fogs.length = 0;
    mist = 0;
    puffs.forEach((p) => {
      p.life = 0;
    });
    tp.fill(0);
    tg.attributes.position.needsUpdate = true;
    cutting = false;
    ui.boss(null);
    if (hint > 0) {
      hint = 0;
      guide('');
    }
  }
  return {
    view,
    NICK,
    get brain() {
      return brain;
    },
    get foes() {
      return brain?.awake ? [brain] : [];
    },
    get fighting() {
      return !!brain?.awake;
    },
    get busy() {
      return !!brain && !['wait', 'gone', 'dead'].includes(brain.state);
    },
    get mist() {
      return mist;
    },
    get won() {
      return won;
    },
    hurt(damage) {
      const r = brain.hurt(damage);
      view.hit();
      return r;
    },
    skipHint() {
      if (hint > 0) {
        hint = 0;
        guide('');
      }
    },
    reset() {
      won = false;
      ten = 0;
      ui.ten(null);
      clear();
      sound.music('');
    },
    // 進出巨樅區時呼叫。離開就算脫離戰鬥，回來從頭打。
    show(on) {
      const was = !!brain && brain.awake && me.down <= 0;
      clear();
      if (on && !won) {
        brain = new Nicholas({ tree: TREE, move: stand, emit });
        sound.music('wait');
      } else if (ten <= 0) sound.music('');
      if (was && !on) toast('你離開了巨樅。尼可拉斯沒有追來，回去要從頭打。', 4);
    },
    update(dt) {
      if (hint > 0 && (hint -= dt) <= 0) guide('');
      if (ten > 0) {
        ten -= dt;
        const s = Math.ceil(ten);
        if (s !== tenAt) {
          tenAt = s;
          ui.ten(Math.max(0, s));
        }
        if (ten <= 0) {
          sound.music('');
          ui.ten(null);
          ui.won();
        }
      }
      if (!brain) return;
      const b = brain;
      if (b.state === 'wait' && me.down <= 0 && Math.hypot(P.x - TREE.x, P.z - TREE.z) < 17) b.call(P);
      b.update(dt, {
        x: P.x,
        z: P.z,
        y: P.y - forest.area.height(P.x, P.z),
        alive: me.down <= 0,
        stunned: me.daze > 0,
        immune: me.immune > 0,
      });
      if (b.state === 'dead' && b.t > 3.4) {
        const y = ground(b.x, b.z) + 0.6;
        for (let k = 0; k < 3; k++)
          burst(
            b.x + Math.sin(b.heading) * (k + 0.4),
            y,
            b.z + Math.cos(b.heading) * (k + 0.4),
            30,
            1.9,
            '#a9dcff',
            0.3,
            -1.3,
          );
        sound.shatter(0.8, 0);
        view.group.visible = false;
        b.set('gone');
        won = true;
        ten = 10;
        tenAt = -1;
        sound.music('ten');
      }
    },
    draw(dt) {
      movePuffs(dt);
      mist = 0;
      for (const f of fogs) {
        f.t += dt;
        const k = clamp(f.t * 3) * clamp((NICK.bag.mistTime - f.t) * 1.6);
        mist = Math.max(mist, k * clamp((NICK.bag.mist - Math.hypot(P.x - f.x, P.z - f.z)) / 2.2));
      }
      while (fogs[0]?.t > NICK.bag.mistTime) fogs.shift();
      for (const r of rings)
        if (r.shell) {
          r.m.uniforms.k.value = r.shell.t / r.shell.time;
          if (r.shell.kind === 'snow' && r.shell.time - r.shell.t < 0.5)
            for (let k = 0; k < 2; k++)
              puff(
                r.shell.x + (Math.random() - 0.5) * 4,
                6 + Math.random() * 3,
                r.shell.z + (Math.random() - 0.5) * 4,
                0,
                -15,
                0,
                { life: 0.5, size: 1.3, grow: 0.4, a: 0.8, fall: 10, drag: 0 },
              );
        }
      if (flying) {
        const s = flying.shell,
          t = clamp(s.t / s.time);
        gift.position.lerpVectors(flying.from, at.set(s.x, ground(s.x, s.z) + 0.3, s.z), t);
        gift.position.y += Math.sin(t * Math.PI) * 3;
        gift.rotation.set(t * 7, t * 4, 0);
      }
      const b = brain;
      if (!b || b.state === 'gone' || b.state === 'wait' || b.state === 'bell') return;
      const y = forest.area.height(b.x, b.z) + (b.state === 'fall' ? 27 * (1 - (b.t / NICK.fall) ** 2) : 0);
      view.group.position.set(b.x, y, b.z);
      view.group.rotation.y = b.heading;
      view.animate(Math.min(dt, 0.05), b, ground);
      if (b.state === 'walk' || (b.state === 'sweep' && b.t < NICK.sweep.windup)) drag();
      else cutting = false;
      if (b.state === 'walk' && b.speed > 0.6) {
        dragT -= dt * b.speed;
        if (dragT <= 0) {
          dragT = 2.2;
          sound.scuff(near(b, 40), pan(b));
        }
      }
      if (b.state === 'sweep') {
        view.tip(tip);
        const low = tip.y - ground(tip.x, tip.z) < 0.6,
          swing = b.t > NICK.sweep.windup && b.t < NICK.sweep.windup + 0.3;
        if ((low && b.t > 0.2 && b.t < NICK.sweep.windup) || swing)
          for (let k = 0; k < (swing ? 3 : 1); k++)
            puff(
              tip.x,
              Math.max(tip.y - 0.2, ground(tip.x, tip.z) + 0.1),
              tip.z,
              (Math.random() - 0.5) * 2,
              0.8 + Math.random() * 1.6,
              (Math.random() - 0.5) * 2,
              { life: 0.7, size: 0.35, grow: 1, a: 0.7, fall: 4, drag: 1 },
            );
      }
      if (b.alive) ui.boss(b, MOVE[b.state] && b.t < b.windup ? MOVE[b.state] : '');
    },
  };
}
