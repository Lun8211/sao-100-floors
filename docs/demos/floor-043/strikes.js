// 招式落下時有重量的東西：貼著刀刃的劍光、拖地的刮痕、會落地彈跳的碎石和碎片、火星、裂開的地面。
// 每招第幾格揚起什麼在 strikes-score.js，招式以外的事件和落點對不上時改用 strikes-plan.js。規則不在這裡，也不影響判定。
import { T } from './kit.js';
import { onStage } from './foes.js';
import { createBillows } from './billows.js';
import { TONES, boulder, flag, rock, stump } from './crater-rock.js';
import { arm as vein } from './crater-plan.js';
import { crackShape, gash, grain, scrape, wipe } from './scars.js';
import { inward } from './spire-plan.js';
import { arms, enlarge, grown, outward, recipeOf, scenes, stuffs } from './strikes-plan.js';
import { palette, score } from './strikes-score.js';

const { sin, cos, abs, min, max, hypot, exp, PI, random } = Math;
const clamp = (v) => min(1, max(0, v)),
  spread = () => random() - 0.5,
  pick = (list) => list[(random() * list.length) | 0],
  G = 9.8;
const layered = { transparent: true, depthWrite: false, side: T.DoubleSide, toneMapped: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };

// ---- 帶子：劍光和刮痕 ----
const ribbon = {
  vertexShader: 'attribute vec3 way;varying vec3 at;varying float deep;void main(){at=way;vec4 p=modelViewMatrix*vec4(position,1.);deep=-p.z;gl_Position=projectionMatrix*p;}',
  // way 是橫向幾成、多用力、何時劃過。
  fragmentShader: `varying vec3 at;varying float deep;uniform float now,life,scar;uniform vec3 edge,rim;
${grain}
void main(){float k=clamp((now-at.z)/life,0.,1.),w=n(vec2(at.x*16.,at.z*9.));
if(scar>.5){float x=abs(at.x*2.-1.),o=smoothstep(1.,.35,x+.35*w)*at.y*(1.-smoothstep(.6,1.,k)),g=smoothstep(.45,0.,x)*max(0.,1.-k*2.6)*at.y;
gl_FragColor=vec4(vec3(.05,.04,.035)*o*.8+edge*g,o*.8);return;}
float a=at.y*pow(1.-k,1.7)*smoothstep(.5,2.6,deep)*smoothstep(0.,.35,at.x);
float core=smoothstep(.8,.97,at.x)*(1.-smoothstep(.97,1.,at.x)*.4),air=pow(at.x,2.2)*(.35+.65*w);
gl_FragColor=vec4((edge*core+rim*air)*a,a*(.3*air+.55*core));}`,
};
const LONG = 72;
function createRibbon(root, scar) {
  const g = new T.BufferGeometry(),
    p = new T.BufferAttribute(new Float32Array(LONG * 6), 3).setUsage(T.DynamicDrawUsage),
    way = new T.BufferAttribute(new Float32Array(LONG * 6), 3).setUsage(T.DynamicDrawUsage),
    id = [];
  for (let i = 1; i < LONG; i++) id.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i - 1, 2 * i + 1, 2 * i);
  g.setAttribute('position', p);
  g.setAttribute('way', way);
  g.setIndex(id);
  const u = { now: { value: 0 }, life: { value: scar ? 4 : 0.24 }, scar: { value: +scar }, edge: { value: new T.Color() }, rim: { value: new T.Color() } },
    m = onStage(new T.Mesh(g, new T.ShaderMaterial({ ...ribbon, ...layered, uniforms: u, polygonOffset: scar, polygonOffsetFactor: -4 })));
  m.renderOrder = scar ? 1 : 5;
  m.visible = false;
  root.add(m);
  let rows = [],
    last = -9;
  const draw = () => {
    const from = max(0, rows.length - LONG);
    rows.slice(from).forEach(([a, b, k, t], i) => {
      p.setXYZ(2 * i, a.x, a.y, a.z);
      p.setXYZ(2 * i + 1, b.x, b.y, b.z);
      way.setXYZ(2 * i, 0, k, t);
      way.setXYZ(2 * i + 1, 1, k, t);
    });
    g.setDrawRange(0, max(0, rows.length - from - 1) * 6);
    p.needsUpdate = way.needsUpdate = true;
  };
  return {
    m,
    dress(edge, rim) {
      u.edge.value.setRGB(...edge);
      u.rim.value.setRGB(...rim);
    },
    // 兩格之間補上中間的位置，揮得再快也是一道圓弧。
    add(a, b, k, now) {
      const n = rows.length,
        [z, y] = [rows[n - 1], rows[n - 2]];
      if (z && now - z[3] < 0.1 && !scar)
        for (const s of [0.25, 0.5, 0.75]) {
          const mid = [0, 1].map((i) => {
            const v = y ? z[i].clone().sub(y[i]).multiplyScalar(0.5) : [a, b][i].clone().sub(z[i]),
              end = [a, b][i];
            // 照上一格的走向彎過去。
            return z[i].clone().lerp(end, s).addScaledVector(v.sub(end.clone().sub(z[i]).multiplyScalar(0.5)), s * (1 - s) * (1 - s));
          });
          rows.push([...mid, z[2] + (k - z[2]) * s, z[3] + (now - z[3]) * s]);
        }
      else if (z && now - z[3] >= 0.1) rows.push([z[0], z[1], 0, z[3]], [a.clone(), b.clone(), 0, now]);
      rows.push([a.clone(), b.clone(), k, now]);
      last = now;
      draw();
    },
    tick(now) {
      u.now.value = now;
      m.visible = rows.length > 1 && now - last < u.life.value;
      if (now - last >= u.life.value) rows = [];
      return m.visible;
    },
    clear: () => ((rows = []), (m.visible = false)),
  };
}

// ---- 火星 ----
// 整條拋物線在著色器裡算，落地彈一下。
const streak = {
  vertexShader: `attribute vec4 seat,push,tone;uniform float now;varying vec2 at;varying vec3 c;varying float a;
void main(){float t=now-seat.w,k=t/abs(push.w);at=vec2(position.x*2.,position.y);
if(t<0.||k>1.){gl_Position=vec4(2.,2.,2.,1.);return;}
float d=exp(-1.3*t),wet=step(push.w,0.);vec3 v=push.xyz*d-vec3(0.,9.8*t,0.),p=seat.xyz+push.xyz*(1.-d)/1.3-vec3(0.,4.9*t*t,0.);
if(p.y<tone.w){p.y=tone.w+(tone.w-p.y)*.22*(1.-wet);v.y*=-.25;}
vec4 q=viewMatrix*vec4(p,1.),r=viewMatrix*vec4(p-v*.028,1.);vec2 w=normalize(q.xy-r.xy+vec2(1e-5));
vec4 o=mix(r,q,position.y);o.xy+=vec2(-w.y,w.x)*position.x*mix(.034,.075,wet)*(1.-.5*k);
a=(1.-k)*smoothstep(.6,2.2,-q.z);c=mix(mix(tone.rgb*2.4,tone.rgb*vec3(1.,.4,.18),k),tone.rgb*.9,wet);gl_Position=projectionMatrix*o;}`,
  fragmentShader: 'varying vec2 at;varying vec3 c;varying float a;void main(){float f=(1.-at.x*at.x)*smoothstep(0.,.5,at.y)*a;gl_FragColor=vec4(c*f,f*.5);}',
};
function createSparks(root, count) {
  const g = new T.InstancedBufferGeometry(),
    make = (name) => g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(T.DynamicDrawUsage)).attributes[name];
  g.setAttribute('position', new T.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3));
  g.setIndex([0, 1, 2, 1, 3, 2]);
  const [seat, push, tone] = ['seat', 'push', 'tone'].map(make);
  for (let i = 0; i < count; i++) seat.setW(i, -99);
  g.instanceCount = count;
  const m = onStage(new T.Mesh(g, new T.ShaderMaterial({ ...streak, ...layered, uniforms: { now: { value: 0 } } })));
  m.renderOrder = 4;
  root.add(m);
  let next = 0,
    last = 0;
  return {
    m,
    put(now, p, v, c, floor, long = 1, wet = false) {
      const life = long * (0.35 + 0.65 * random());
      seat.setXYZW(next, p.x, p.y, p.z, now);
      push.setXYZW(next, v.x, v.y, v.z, wet ? -life : life);
      tone.setXYZW(next, ...c, floor + 0.03);
      next = (next + 1) % count;
      seat.needsUpdate = push.needsUpdate = tone.needsUpdate = true;
      last = max(last, now + life);
    },
    tick: (now) => ((m.material.uniforms.now.value = now), (m.visible = now < last)),
    clear() {
      for (let i = 0; i < count; i++) seat.setW(i, -99);
      seat.needsUpdate = true;
      last = 0;
    },
  };
}

// ---- 碎片 ----
// 沿 y 軸的一片，outline 是半邊的 [寬, 高]，中間鼓起來一點。
const leaf = (outline, thick) => {
  const at = [];
  for (let i = 1; i < outline.length; i++)
    for (const [s, z] of [[1, thick], [-1, thick], [1, -thick], [-1, -thick]]) {
      const [[w0, y0], [w1, y1]] = [outline[i - 1], outline[i]],
        quad = [[0, y0, z], [s * w0, y0, 0], [s * w1, y1, 0], [0, y1, z]];
      at.push(...[0, 1, 2, 0, 2, 3].map((k) => quad[k]));
    }
  const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(at.flat(), 3));
  g.computeVertexNormals();
  return g;
};
const moulds = {
  rock: boulder,
  slab: flag,
  stub: stump,
  plate: () => leaf([[0.12, -0.5], [0.46, -0.16], [0.3, 0.3], [0.04, 0.52]], 0.05),
  feather: () => leaf([[0.01, -0.9], [0.12, -0.45], [0.15, 0.2], [0.02, 0.8]], 0.015),
  splinter: () => leaf([[0.05, -0.8], [0.13, -0.3], [0.09, 0.4], [0.005, 0.95]], 0.09),
  sword: () => leaf([[0.05, -1.35], [0.05, -0.95], [0.3, -0.94], [0.3, -0.86], [0.09, -0.85], [0.075, 0.9], [0.002, 1.25]], 0.03),
  gear: () => new T.CylinderGeometry(0.5, 0.5, 0.2, 9),
  link: () => new T.TorusGeometry(0.4, 0.13, 5, 9).scale(0.68, 1, 1),
  ice: () => leaf([[0.02, -0.7], [0.26, -0.2], [0.18, 0.4], [0.01, 0.8]], 0.2),
  thread: () => leaf([[0.02, -1], [0.035, 0], [0.02, 1]], 0.02),
  needle: () => leaf([[0.004, -0.9], [0.04, -0.6], [0.04, 0.6], [0.002, 1]], 0.035),
};
// 每種最多幾件、多大、多重、空氣阻力、彈多高。
const nature = {
  rock: [340, 1, 1, 0.15, 0.32],
  slab: [120, 1, 1.1, 0.12, 0.2],
  // 塔頂天坑斷掉的柱子。
  stub: [110, 1, 1.1, 0.1, 0.26],
  plate: [150, 0.32, 1, 0.5, 0.3],
  feather: [150, 0.3, 0.22, 2.4, 0],
  splinter: [150, 0.42, 1, 0.4, 0.2],
  sword: [64, 1, 1, 0.1, 0],
  gear: [80, 0.34, 1, 0.15, 0.42],
  link: [60, 0.3, 1.1, 0.1, 0.25],
  ice: [140, 0.34, 1, 0.3, 0.2],
  thread: [70, 0.42, 0.3, 2, 0],
  needle: [40, 0.34, 0.5, 0.05, 0],
};
// 三種石頭用天坑的岩石材質：有顆粒、裂紋和磨白的稜邊。剛從熔光裡崩出來的，裂縫裡還紅著，飛一陣就暗下去。
const stony = new Set(['rock', 'slab', 'stub']),
  gravel = () =>
    rock({ loose: true, rough: 0.86, bump: 1.3, scale: 3.4, wear: 0.5, wearC: 0x8d8a86, wearR: 0.05, crack: 0.75, bevel: 0, sheen: 0.7, more: 'if(vCook>.01){float cl=smoothstep(.70,.95,M.a*.6+A.a*.4);totalEmissiveRadiance+=(vec3(1.7,.26,.02)*(cl*1.5+.10*smoothstep(.5,.85,A.b))+vec3(1.2,.62,.1)*cl*cl*cl*vCook)*vCook*vCook;}' }),
  metal = { sword: 0.75, gear: 0.7, link: 0.75, needle: 0.8 },
  UP = new T.Vector3(0, 1, 0);
function createDebris(root, kind, amount, heightAt, landed) {
  const [most, base, weight, drag, bounce] = nature[kind],
    count = Math.ceil(most * amount),
    stone = stony.has(kind),
    film = stone ? gravel() : new T.MeshStandardMaterial({ flatShading: true, side: T.DoubleSide, roughness: kind === 'plate' || kind === 'ice' ? 0.25 : metal[kind] ? 0.38 : 0.9, metalness: metal[kind] ?? 0 });
  // 飛到鏡頭前的縮掉，不擋視線。
  if (!stone) film.onBeforeCompile = (s) => (s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed*=smoothstep(.9,3.4,-(modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).z);'));
  if (!stone) film.customProgramCacheKey = () => 'f043-debris';
  const mould = moulds[kind](),
    cook = stone && new T.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(T.DynamicDrawUsage);
  if (cook) mould.setAttribute('cook', cook);
  const mesh = onStage(new T.InstancedMesh(mould, film, count)),
    bits = Array.from({ length: count }, () => ({ age: 9, life: 0, p: new T.Vector3(), v: new T.Vector3(), q: new T.Quaternion(), axis: new T.Vector3(1, 0, 0), spin: 0, size: 1, floor: 0, mode: 'fly' })),
    pen = new T.Object3D(),
    turn = new T.Quaternion(),
    hue = new T.Color();
  mesh.name = 'floor43_debris_' + kind;
  mesh.receiveShadow = stone;
  mesh.setColorAt(0, hue.set(0xffffff));
  mesh.count = 0;
  root.add(mesh);
  let next = 0;
  return {
    mesh,
    film,
    put(p, v, tint, size, { q, ...more } = {}) {
      const b = bits[next];
      mesh.setColorAt(next, hue.setRGB(...tint).multiplyScalar(0.8 + 0.4 * random()));
      mesh.instanceColor.needsUpdate = true;
      next = (next + 1) % count;
      b.p.copy(p);
      b.v.copy(v);
      b.axis.set(spread(), spread(), spread()).normalize();
      b.q.setFromAxisAngle(b.axis, random() * 6);
      Object.assign(b, { age: 0, life: 1.9 + 1.3 * random(), spin: 5 + 13 * random(), size: base * size * (stone ? 0.34 + 1.35 * random() ** 3 : 0.55 + 0.9 * random() ** 2), floor: heightAt(p), mode: 'fly', tag: null, hot: 0, ...more });
      // 針、劍和落下的羽毛尖端朝前。
      if (b.mode === 'dart' || kind === 'needle') (b.q.setFromUnitVectors(UP, b.v.clone().normalize()), (b.spin = 0));
      if (q) b.q.copy(q);
      return b;
    },
    // 落招的那一刻，把浮著的碎石甩出去。
    fling(tag, from, force) {
      for (const b of bits)
        if (b.mode === 'hover' && b.tag === tag) {
          b.mode = 'fly';
          b.age = 0;
          b.life = 2;
          b.v.copy(b.p).sub(from).normalize().multiplyScalar(force * (0.6 + 0.7 * random())).add({ x: 0, y: 2 + 2 * random(), z: 0 });
        }
    },
    tick(dt) {
      let n = 0;
      for (let k = 0; k < count; k++) {
        const b = bits[k];
        if (b.age >= b.life) {
          if (k < mesh.count) mesh.setMatrixAt(k, pen.matrix.makeScale(0, 0, 0));
          continue;
        }
        n = k + 1;
        b.age += dt;
        if (b.mode === 'hover') {
          b.v.y += (b.high - (b.p.y - b.floor)) * 3.2 * dt;
          b.v.multiplyScalar(exp(-1.8 * dt));
          if (b.age > b.hold) Object.assign(b, { mode: 'fly', age: 0, life: 1.6 });
        } else if (b.mode !== 'rest') {
          b.v.multiplyScalar(exp(-drag * dt));
          b.v.y -= G * weight * dt;
        }
        if (b.mode !== 'rest') {
          b.p.addScaledVector(b.v, dt);
          if (b.spin) b.q.premultiply(turn.setFromAxisAngle(b.axis, (b.mode === 'hover' ? 0.15 : 1) * b.spin * dt));
          const low = b.floor + (b.mode === 'dart' ? 0.45 : kind === 'rock' || kind === 'stub' ? 0.26 : 0.06) * b.size;
          if (b.mode !== 'hover' && b.p.y < low && b.v.y < 0) {
            // 飛遠以後地面高低不同，碰到時再查一次。
            b.floor = heightAt(b.p);
            if (b.p.y < b.floor + (low - b.floor)) {
              const hard = -b.v.y;
              b.p.y = max(b.p.y, b.floor + 0.05);
              if (b.mode === 'dart' || !bounce || hard < 1.1) {
                b.mode === 'dart' && landed(b);
                b.mode = 'rest';
                b.spin = 0;
              } else {
                b.v.set(b.v.x * 0.62, hard * bounce, b.v.z * 0.62);
                b.spin *= 0.55;
              }
            }
          }
        }
        pen.position.copy(b.p);
        pen.quaternion.copy(b.q);
        pen.scale.setScalar(b.size * clamp((b.life - b.age) / 0.45) * clamp(b.age * 20));
        pen.updateMatrix();
        mesh.setMatrixAt(k, pen.matrix);
        if (cook) cook.array[k] = max(0, b.hot - b.age * 0.75);
      }
      if (cook) cook.needsUpdate = true;
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      return n > 0;
    },
    clear() {
      for (const b of bits) b.age = b.life;
      mesh.count = 0;
      mesh.visible = false;
    },
  };
}

// ---- 裂開的地面 ----
const rift = {
  vertexShader: 'varying vec2 at;varying float deep;void main(){at=uv*2.-1.;vec4 p=modelViewMatrix*vec4(position,1.);deep=-p.z;gl_Position=projectionMatrix*p;}',
  fragmentShader: `varying vec2 at;varying float deep;uniform float t,life,heat,seed,line;uniform vec3 hot;
${grain}
void main(){float o=0.,g=0.,thin=1.,fine=0.,grow=smoothstep(0.,.13,t);
${crackShape}
float f=1.-smoothstep(life*.65,life,t),e=heat*g*exp(-t*1.1);
gl_FragColor=vec4((vec3(.045,.035,.03)*o*.85+hot*e)*f,o*.85*f)*smoothstep(.4,1.6,deep);}`,
};
const CELLS = 12;
function createRift(root, heightAt) {
  const g = new T.PlaneGeometry(2, 2, CELLS, CELLS),
    u = { t: { value: 9 }, life: { value: 5 }, heat: { value: 0 }, seed: { value: 0 }, line: { value: 0 }, hot: { value: new T.Color(2.1, 0.7, 0.12) } },
    m = onStage(new T.Mesh(g, new T.ShaderMaterial({ ...rift, ...layered, uniforms: u, polygonOffset: true, polygonOffsetFactor: -3 })));
  m.renderOrder = 1;
  m.visible = false;
  root.add(m);
  return {
    m,
    u,
    open({ x, z, facing = 0, wide, long, line, heat, keep }) {
      const p = g.attributes.position,
        [s, c] = [sin(facing), cos(facing)],
        near = heightAt({ x, z });
      for (let i = 0; i <= CELLS; i++)
        for (let k = 0; k <= CELLS; k++) {
          const a = (k / CELLS - 0.5) * wide,
            // 平面的第一列是遠端。
            b = (line ? 1 - i / CELLS : 0.5 - i / CELLS) * long,
            q = { x: x + s * b + c * a, z: z + c * b - s * a },
            y = heightAt(q);
          p.setXYZ(i * (CELLS + 1) + k, q.x, (Math.abs(y - near) < 3 ? y : near) + 0.09, q.z);
        }
      p.needsUpdate = true;
      u.t.value = 0;
      u.heat.value = heat;
      u.line.value = +!!line;
      u.seed.value = random() * 40;
      u.life.value = 4.5 + random();
      // 天坑裡的裂紋不會癒合，火光退了以後留在岩面上。
      if (keep) gash({ x, z, facing, wide, long, line, heat, seed: u.seed.value });
      m.visible = true;
    },
  };
}

export function createStrikes({ scene, sun, embers, heightAt, admit, body, rigOf, calm = false }) {
  const root = new T.Group();
  root.name = 'floor43_strikes';
  scene.add(root);
  // 手機和減少動態效果時，數量減半。
  const amount = calm || matchMedia('(pointer: coarse)').matches || innerWidth < 790 ? 0.5 : 1,
    n = (k) => Math.ceil(k * amount),
    sparks = createSparks(root, 2000 * amount),
    billows = createBillows({ root, sun, amount }),
    trails = Array.from({ length: 8 }, () => createRibbon(root, false)),
    scars = Array.from({ length: 4 }, () => createRibbon(root, true)),
    rifts = Array.from({ length: 8 }, () => createRift(root, heightAt)),
    WARM = [2.2, 1.25, 0.5];
  const landed = (b) => {
    const p = { x: b.p.x, y: b.floor + 0.05, z: b.p.z };
    for (let k = 0; k < n(3); k++) sparks.put(now, p, { x: 4 * spread(), y: 1.5 + 2 * random(), z: 4 * spread() }, WARM, b.floor);
    embers.puff(p.x, b.floor + 0.1, p.z, 0.5, 0.6, { vy: 0.3, grow: 1.2, tone: 0.3 });
  };
  const debris = Object.fromEntries(stuffs.map((kind) => [kind, createDebris(root, kind, amount, heightAt, landed)]));
  // 著色器先編好，出招時才不會停頓。
  admit?.(root, () => {
    for (const o of root.children) o.visible = false;
  });
  let now = 0,
    later = [];
  const held = new Map(),
    base = new T.Vector3(),
    tip = new T.Vector3(),
    way = new T.Vector3();

  // 一格演出的欄位。位置和方向以怪物的腳下和正面為準。
  const kinds = ['smoke', 'fire', 'spark', 'drop', 'chunk', 'ring', 'crack', 'fissure', 'crater', 'leaf', 'crown'],
    cueOf = ([k, f, x, y, z, s, vx, vy, vz, vs, many, size, life, c, a, b]) => ({ k: kinds[k], f, x: x / 10, y: y / 10, z: z / 10, s: s / 10, vx: vx / 10, vy: vy / 10, vz: vz / 10, vs: vs / 10, many, size: size / 100, life: life / 20, c: palette[c].map((v) => 1.2 * (v / 24) ** 2), a: a / 20, b: b / 10 }),
    sheets = new Map(),
    sheetOf = (name) => {
      if (!sheets.has(name)) {
        const k = grown(name.split('.')[0]),
          root = Math.sqrt(k);
        sheets.set(name, score[name]?.map(cueOf).map((o) => {
          if (k === 1) return o;
          const m = outward(hypot(o.x, o.z), k);
          return { ...o, x: o.x * m, y: o.y * k, z: o.z * m, ...(o.k === 'spark' || o.k === 'drop' ? {} : { size: o.size * root }) };
        }) ?? null);
      }
      return sheets.get(name);
    },
    // 影片裡的碎塊編號對到這裡的形狀。
    // 天坑的地面一半黑岩一半白晶，崩起來的石頭跟著那一塊的顏色。
    native = (p, arm) => (arm.pit ? tone.setHex(pick(TONES[vein(...inward(p)) > 0 ? 'white' : 'black'])).toArray().map((v) => v * 1.25) : pick(arm.grit)),
    // 天坑裡有些碎石是一整截柱子。
    piece = (arm) => (arm.pit && random() < 0.4 ? 'stub' : 'rock'),
    heat = (arm) => (arm.pit ? arm.heat * (0.3 + 0.9 * random()) : 0),
    tone = new T.Color(),
    shapes = ['rock', 'slab', 'plate', 'splinter', 'needle', 'feather', 'sword', 'rock', 'rock', 'gear', 'gear', 'sword'],
    acting = new Map(),
    lean = new T.Quaternion(),
    ball = (k) => ({ x: k * 2 * spread(), y: k * 2 * spread(), z: k * 2 * spread() }),
    // 石頭用這裡的地面色，影片的場景光線不同。
    solid = (kind, arm, c, p) => (['rock', 'slab', 'stub'].includes(kind) ? native(p, arm).map((v) => v * (arm.pit ? 1 : 0.6)) : c.map((v) => v * 0.8)),
    // 塵土一半是影片的顏色，一半是腳下的土。場景比影片亮，跟著提亮，不然像黑煙。
    bright = (c, arm) => (c[0] < 0.12 ? c : c.map((v, i) => min(0.85, 0.55 * v + 0.8 * arm.grit[0][i] + 0.12)));
  function play(o, seat, share, arm) {
    const [sn, cs] = [sin(seat.facing), cos(seat.facing)],
      turn = (x, z) => [cs * x + sn * z, cs * z - sn * x],
      [dx, dz] = turn(o.x, o.z),
      at = { x: seat.x + dx, z: seat.z + dz },
      floor = heightAt(at),
      y = floor + max(0, o.y),
      [ax, az] = turn(o.vx, o.vz),
      some = (k) => Math.ceil(k * amount * share),
      tilt = (v, k) => {
        const b = ball(k);
        return way.set(ax + b.x, o.vy + b.y, az + b.z).normalize().multiplyScalar(v);
      };
    if (o.k === 'smoke' || o.k === 'fire') {
      const hot = o.k === 'fire',
        tint = hot ? o.c : bright(o.c, arm),
        // 天坑裡的首領招招都大，煙照原樣放會糊成一片灰，少放一些、散快一點。
        thin = arm.pit && !hot ? 0.45 : 1,
        many = some(o.many * thin),
        // 片數減了就放大一點，份量才不會變薄。
        big = max(0.12, o.size) * (o.many / many) ** 0.3;
      for (let i = 0; i < many; i++) {
        const g = ((i + random()) / many) * 2 * PI,
          b = ball(1),
          round = o.b > 0,
          r = round ? o.s * (0.5 + 0.5 * random()) : 0,
          p = round ? { x: at.x + sin(g) * r, y: y + big * 0.3, z: at.z + cos(g) * r } : { x: at.x + b.x * o.s, y: y + b.y * o.s * 0.6, z: at.z + b.z * o.s },
          v = round ? o.vs * (0.6 + 0.6 * random()) : 0,
          u = ball(o.vs);
        billows.cloud(p, big * (0.7 + 0.5 * random()), max(0.25, o.life * (0.8 + 0.5 * random()) * (0.4 + 0.6 * thin)), hot ? 0.95 : min(0.8, o.a * 1.7) * (0.45 + 0.55 * thin), round ? { x: sin(g) * v, y: v * (0.02 + 0.2 * random()), z: cos(g) * v } : { x: ax + u.x, y: o.vy + u.y * 0.6, z: az + u.z }, hot ? big * 0.8 : 0.35 + big * 0.8, tint, floor, hot ? min(1.5, o.a) : 0);
      }
    } else if (o.k === 'spark' || o.k === 'drop') {
      const wet = o.k === 'drop',
        c = wet ? o.c.map((v) => v * 0.8) : o.c.map((v) => 0.35 + v * 1.5);
      for (let i = 0, m = some(o.many * 0.8); i < m; i++) {
        const b = ball(max(0.05, o.s));
        sparks.put(now, { x: at.x + b.x, y: y + 0.04 + abs(b.y) * 0.5, z: at.z + b.z }, tilt(o.size * (0.25 + 0.95 * random()), o.a), c, floor, max(0.5, o.life * 1.3), wet);
      }
    } else if (o.k === 'chunk') {
      const plain = shapes[Math.round(o.b)] ?? 'rock',
        big = (o.size * 1.55) / nature[plain][1];
      for (let i = 0, m = some(o.many); i < m; i++) {
        const b = ball(max(0.06, o.s)),
          kind = plain === 'rock' ? piece(arm) : plain;
        debris[kind].put({ x: at.x + b.x, y: y + 0.08 + abs(b.y), z: at.z + b.z }, tilt(o.a * (0.4 + 0.8 * random()), max(0.25, o.vs)), solid(kind, arm, o.c, at), big, { hot: heat(arm) });
      }
    } else if (o.k === 'ring') {
      const up = abs(o.vy) > 0.9;
      way.set(ax, o.vy, az);
      billows.gust({ x: at.x, y: up ? y + 0.15 : y, z: at.z }, way, o.size, max(0.2, o.life), min(0.4, 0.16 + 0.15 * o.a), o.c);
    } else if (o.k === 'crack') crack({ ...at, facing: random() * 6, wide: o.size * 2, long: o.size * 2, heat: min(1, o.b), keep: arm.pit });
    else if (o.k === 'fissure') crack({ ...at, facing: Math.atan2(ax, az), wide: 0.7 + o.a * 5, long: o.size, line: true, heat: min(1, o.b), keep: arm.pit });
    else if (o.k === 'crater')
      // 落點四周的地殼一塊塊翻起來，往外斜。
      for (let ring = 0; ring < 2; ring++)
        for (let i = 0, m = some(o.many); i < m; i++) {
          const g = ((i + 0.5 * ring + 0.3 * random()) / m) * 2 * PI,
            r = o.size * (ring ? 1.05 : 0.62),
            p = { x: at.x + sin(g) * r, y: 0, z: at.z + cos(g) * r };
          p.y = heightAt(p) + 0.03;
          lean.setFromUnitVectors(UP, way.set(sin(g) * -0.6, 1, cos(g) * -0.6).normalize());
          debris.slab.put(p, { x: 0, y: 0, z: 0 }, solid('slab', arm, null, p), o.size * 0.48, { hot: heat(arm), mode: 'rest', life: 3 + random(), spin: 0, q: lean });
        }
    else if (o.k === 'leaf') for (let i = 0, m = some(o.many); i < m; i++) debris.feather.put({ x: at.x + ball(0.3).x, y: y + 0.1, z: at.z + ball(0.3).z }, tilt(o.a * (0.3 + 0.8 * random()), 0.9), o.c, max(0.3, o.size * 5));
    else if (o.k === 'crown') billows.crown({ x: at.x, y: floor, z: at.z }, o.size, o.a, max(0.4, o.life));
  }
  // 影片編好的這一格附近，落點旁邊有沒有東西。有就不必再補。
  const heavy = new Set(['crack', 'fissure', 'crater', 'chunk', 'smoke', 'crown', 'fire']);
  function covered(sheet, q, area) {
    const f = q.t * 60,
      far = area.length ? area.length * 0.5 : 0,
      [x, z] = [area.x + sin(area.facing ?? 0) * far - q.x, area.z + cos(area.facing ?? 0) * far - q.z],
      [s, c] = [sin(q.facing), cos(q.facing)],
      [lx, lz] = [c * x - s * z, s * x + c * z],
      near = max(4, (area.radius ?? 0) * 0.8, far * 0.8);
    return sheet.some((o) => heavy.has(o.k) && abs(o.f - f) < 14 && hypot(o.x - lx, o.z - lz) < near);
  }
  // 不是主動出招的幾件事，從落下的那一格開始放。
  const free = [];
  function stage(e, q) {
    const [name, from, to, aim] = scenes[`${q.kind}.${e.type}`] ?? [];
    if (!name) return;
    const cues = sheetOf(name).filter((o) => o.f >= from && o.f <= to),
      seat = { x: e.trap?.x ?? q.x, z: e.trap?.z ?? q.z, facing: q.facing },
      mid = aim && cues.find((o) => heavy.has(o.k));
    if (mid) {
      const [s, c] = [sin(seat.facing), cos(seat.facing)];
      seat.x -= c * mid.x + s * mid.z;
      seat.z -= c * mid.z - s * mid.x;
    }
    free.push({ arm: arms[q.kind], sheet: cues, f: from, next: 0, seat });
  }
  const crack = (o) => rifts.reduce((a, b) => (b.u.t.value > a.u.t.value ? b : a)).open(o);
  // 從一點迸開。side 是順著哪個方向，null 是往四周。
  function burst(p, r, arm, facing) {
    const y = heightAt(p),
      from = new T.Vector3(p.x, y + 0.15, p.z),
      throwAt = (speed, up, fan) => {
        const a = r.way === 'fore' ? facing + spread() * fan : random() * 2 * PI,
          v = speed * (0.45 + 0.65 * random()),
          tall = r.way === 'up' ? 0.75 + 0.4 * random() : up * random() + 0.12;
        return way.set(sin(a) * v * (r.way === 'up' ? 0.55 : 1), v * tall, cos(a) * v * (r.way === 'up' ? 0.55 : 1));
      },
      near = (k) => ({ x: from.x + spread() * k, y: from.y + random() * k * 0.4, z: from.z + spread() * k });
    if (r.rock) for (let k = 0; k < n(r.rock[0]); k++) debris[piece(arm)].put(near(0.9), throwAt(r.rock[1], 0.8, 1.7), native(p, arm), r.rock[2], { hot: heat(arm) });
    if (r.bits) {
      const [kind, many, speed] = r.bits,
        high = r.way === 'up' ? 0.3 : 0.9;
      for (let k = 0; k < n(many); k++) debris[kind].put({ ...near(1), y: from.y + high * (0.6 + 0.8 * random()) }, throwAt(speed, 0.6, 1.4), pick(arm.shell), 1);
    }
    if (r.spark) for (let k = 0; k < n(r.spark[0]); k++) sparks.put(now, { ...near(0.5), y: from.y + (r.way === 'up' ? 0 : 0.6 * random()) }, throwAt(r.spark[1], 0.7, 1.2), arm.wet ? [0.55, 0.8, 0.9] : arm.heat > 0.4 ? [2.2, 0.9, 0.25] : WARM, y);
    if (r.dust)
      for (let k = 0; k < n(r.dust[0]); k++) {
        const a = (k / r.dust[0]) * 2 * PI + random(),
          v = r.dust[1] * (1.4 + 1.6 * random());
        embers.puff(from.x + sin(a) * 0.4, y + 0.2, from.z + cos(a) * 0.4, r.dust[1] * (0.7 + 0.5 * random()), 0.7 + 0.7 * random(), { vx: sin(a) * v, vz: cos(a) * v, vy: 0.4 + (r.way === 'up' ? 1.6 : 0.5) * random(), grow: 1.4, tone: arm.wet ? 0 : 0.3 });
      }
    if (r.crack && !arm.wet) crack({ ...p, facing: random() * 6, wide: r.crack[0] * 2, long: r.crack[0] * 2, heat: r.crack[1], keep: arm.pit });
  }
  const ahead = (p, a, d) => ({ x: p.x + sin(a) * d, z: p.z + cos(a) * d });
  function perform(id, r, arm, area) {
    const facing = area.facing ?? 0,
      long = area.length ?? area.radius ?? 3;
    // 蓄力時碎石離地。
    if (r.lift) {
      const [many, high, hold] = r.lift;
      for (let k = 0; k < n(many); k++) {
        const p = ahead(area, random() * 2 * PI, 0.9 + random() * (1.4 + high * 0.7)),
          y = heightAt(p);
        debris.rock.put({ ...p, y: y + 0.05 }, { x: 0, y: 0.6 + random(), z: 0 }, native(p, arm), 0.12 + 0.18 * random(), { mode: 'hover', tag: id, high: high * (0.25 + 0.8 * random()), hold: hold * (0.9 + 0.2 * random()), life: hold + 9 });
      }
    } else {
      const heart = body(id);
      if (heart && r.crack !== undefined) debris.rock.fling(id, heart, 9);
    }
    if (r.rain) {
      const [kind, many, far] = r.rain;
      for (let k = 0; k < n(many); k++) {
        const p = ahead(area, random() * 2 * PI, far * (0.45 + 0.55 * random())),
          high = 6 + 6 * random();
        debris[kind].put({ x: p.x + 1.2 * spread(), y: heightAt(p) + high, z: p.z + 1.2 * spread() }, { x: spread(), y: kind === 'rock' ? -2 : -15, z: spread() }, kind === 'rock' ? native(p, arm) : pick(arm.shell), kind === 'rock' ? 0.32 : 1.1, kind === 'rock' ? { floor: heightAt(p) } : { mode: 'dart', floor: heightAt(p), life: 2.6 + random() });
      }
    }
    const slim = { ...r, crack: null, rain: null, lift: null };
    if (r.run) {
      const [steps, over] = r.run;
      if (r.line !== undefined && !arm.wet) crack({ x: area.x, z: area.z, facing, wide: 1.5, long, line: true, heat: r.line, keep: arm.pit });
      for (let k = 0; k < steps; k++) later.push({ t: now + (over * k) / steps, go: () => burst(ahead(area, facing, ((k + 0.7) / steps) * long), slim, arm, facing) });
      return;
    }
    if (r.ring) {
      const [far, over] = r.ring,
        steps = 5,
        share = (o) => o && [...(typeof o[0] === 'string' ? [o[0], o[1] / 30] : [o[0] / 30]), ...o.slice(typeof o[0] === 'string' ? 2 : 1)],
        bit = { ...slim, rock: share(r.rock), bits: share(r.bits), spark: share(r.spark), dust: null };
      if (r.crack) burst(area, { crack: r.crack, dust: r.dust }, arm, facing);
      else if (r.dust) burst(area, { dust: r.dust }, arm, facing);
      for (let k = 0; k < steps; k++)
        later.push({ t: now + (over * k) / steps, go: () => {
          for (let i = 0; i < 6; i++) burst(ahead(area, ((i + random()) / 6) * 2 * PI, (far * (k + 1)) / steps), bit, arm, facing);
        } });
      return;
    }
    // 長條和扇形落在前方，圓形落在正中。
    const fan = area.radius && (area.halfAngle ?? PI) < 3;
    burst(ahead(area, facing, area.length || fan ? long * (r.at ?? 0.6) : 0), { ...slim, crack: r.crack }, arm, facing);
  }

  // 出招的每一格照著影片放。被打斷就停在那裡。
  function act(q) {
    const m = q.state === 'attack' ? q.move : null;
    if (!m) return void acting.delete(q.id);
    let o = acting.get(q.id);
    if (o?.move !== m) acting.set(q.id, (o = { move: m, sheet: sheetOf(`${q.kind}.${m.plan.id}`), next: 0 }));
    // 分頁停過就跳過錯過的，不一次全放出來。
    for (const f = q.t * 60; o.sheet && o.next < o.sheet.length && o.sheet[o.next].f <= f; o.next++) if (f - o.sheet[o.next].f < 12) play(o.sheet[o.next], q, q.plan?.named ? 1 : 0.8, arms[q.kind]);
  }

  return {
    // e 是規則送來的事件，q 是出招的怪物。
    strike(e, q) {
      if (!q || !arms[q.kind]) return;
      stage(e, q);
      const r = recipeOf(q.kind, q.move?.plan.id ?? e.move, e);
      if (!r) return;
      // 礦脈和石刺一圈一圈往外冒，落在這一波的位置。
      const t = e.trap,
        seat = { x: q.x, z: q.z, facing: q.facing },
        area = e.type === 'ore' ? { ...ahead(e.area, e.area.facing ?? 0, 0), facing: e.area.facing ?? 0, length: (e.near + e.far) / 2 / 0.6 } : e.type === 'crest' && t ? { x: t.x, z: t.z, facing: t.facing, length: t.far } : e.type === 'slip' ? { ...seat, length: 2 } : e.area ?? (t?.x !== undefined ? { x: t.x, z: t.z, facing: t.facing ?? q.facing } : e.type === 'blow' && q.move ? q.move.area : e.x !== undefined ? { x: e.x, z: e.z, facing: q.facing } : seat);
      // 影片裡編好的招式照格子放，這裡只留浮石和從天上落下的東西。
      const sheet = q.state === 'attack' && q.move && sheetOf(`${q.kind}.${q.move.plan.id}`);
      perform(q.id, sheet && covered(sheet, q, area) ? { rain: r.rain, lift: r.lift, crack: null } : enlarge(r, grown(q.kind)), arms[q.kind], area);
    },
    act,
    // 擺好姿勢以後呼叫：沿著刀刃拉出劍光，刀尖碰地就刮出火星。
    follow(q, dt) {
      const arm = arms[q.kind],
        rig = arm && rigOf(q.id);
      if (!rig || !dt || q.state !== 'attack') return void held.delete(q.id);
      rig.root.updateWorldMatrix(true, true);
      const mine = held.get(q.id) ?? arm.blades.map(() => ({ old: null, trail: null, scar: null }));
      held.set(q.id, mine);
      arm.blades.forEach(([name, a, b], i) => {
        const bone = rig.bone[name],
          rest = rig.rest[name];
        if (!bone) return;
        base.set(a[0] - rest[0], a[1] - rest[1], a[2] - rest[2]).applyMatrix4(bone.matrixWorld);
        tip.set(b[0] - rest[0], b[1] - rest[1], b[2] - rest[2]).applyMatrix4(bone.matrixWorld);
        const o = mine[i];
        if (!o.old) return void (o.old = tip.clone());
        way.copy(tip).sub(o.old);
        const pace = way.length() / dt;
        o.old.copy(tip);
        // 閃身換位置的那一格不算揮刀。
        if (pace < 7 || pace > 260) return;
        const taken = [...held.values()].flat();
        if (!o.trail) {
          o.trail = trails.find((t) => !t.m.visible && !taken.some((v) => v.trail === t));
          o.trail?.dress(arm.edge, arm.rim);
        }
        o.trail?.add(base, tip, clamp((pace - 7) / 13), now);
        const floor = heightAt(tip),
          flat = hypot(way.x, way.z);
        if (tip.y > floor + 0.06 * rig.tall + 0.06 || flat / dt < 4 || arm.wet) return;
        if (!o.scar) {
          o.scar = scars.find((t) => !t.m.visible && !taken.some((v) => v.scar === t));
          o.scar?.dress([2.1 * arm.heat, 0.62 * arm.heat, 0.1 * arm.heat], [0, 0, 0]);
        }
        if (arm.pit) scrape(tip.clone().sub(way), tip, 0.02 * rig.tall + 0.05);
        const wide = 0.035 * rig.tall + 0.04,
          [sx, sz] = [(-way.z / flat) * wide, (way.x / flat) * wide];
        o.scar?.add(new T.Vector3(tip.x - sx, floor + 0.08, tip.z - sz), new T.Vector3(tip.x + sx, floor + 0.08, tip.z + sz), 1, now);
        way.multiplyScalar(0.35 / dt);
        for (let k = 0; k < n(4); k++) sparks.put(now, { x: tip.x, y: floor + 0.08, z: tip.z }, { x: way.x * random() + 3 * spread(), y: 1 + 3.5 * random(), z: way.z * random() + 3 * spread() }, arm.heat > 0.4 ? [2.2, 0.9, 0.25] : WARM, floor);
      });
    },
    update(dt, air) {
      now += dt;
      for (const o of free) {
        o.f += dt * 60;
        while (o.next < o.sheet.length && o.sheet[o.next].f <= o.f) play(o.sheet[o.next++], o.seat, 0.8, o.arm);
      }
      for (let i = free.length; i--; ) if (free[i].next >= free[i].sheet.length) free.splice(i, 1);
      const due = later.filter((o) => o.t <= now);
      if (due.length) later = later.filter((o) => o.t > now);
      for (const o of due) o.go();
      let astir = billows.update(now, dt, air) || later.length > 0 || free.length > 0;
      for (const o of [...trails, ...scars, sparks]) astir = o.tick(now) || astir;
      for (const kind of stuffs) astir = debris[kind].tick(dt) || astir;
      for (const { m, u } of rifts) {
        u.t.value += dt;
        m.visible = u.t.value < u.life.value;
        astir ||= m.visible;
      }
      return astir;
    },
    reset() {
      wipe();
      later = [];
      free.length = 0;
      held.clear();
      acting.clear();
      billows.clear();
      for (const o of [...trails, ...scars, sparks, ...Object.values(debris)]) o.clear();
      for (const { m, u } of rifts) ((u.t.value = 9), (m.visible = false));
    },
    dispose() {
      root.traverse((o) => (o.geometry?.dispose(), o.material?.dispose()));
      root.removeFromParent();
    },
  };
}
