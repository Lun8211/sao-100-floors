// 瀑布：水離開崖頂後受重力加速，貼著岩面或騰空落下，越往下越寬、越白、越碎；
// 一陣一陣的水團前端厚、尾巴散，外側有薄紗與飛沫，底部起霧，兩側岩面濕黑。
// 參考：Yosemite 瀑布的「彗星」水團、馬尾型瀑布沿岩面分股、落水途中摻氣膨脹。
// ai_assisted: true · human_reviewed: false
import * as THREE from 'three';
import { applyAir } from './air.js';
import { castCliff } from './cliff.js';

const G = 9.81, START = 1.8, DRAG = 0.62; // 貼岩與空氣阻力讓加速度低於自由落體
/** 落下 drop 公尺所花的時間；速度同時由此得出 */
export const flight = (drop, v0 = START, g = G * DRAG) => (Math.sqrt(v0 * v0 + 2 * g * Math.max(0, drop)) - v0) / g;

/** x 橫向公尺、s 沿流向公尺、p 飛行時間減去目前時間。回傳 水體疏密、水團、岩面分股 */
export const FALL_GLSL = /* glsl */`
float fallHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float fallSurge(float x, float p, float size, float rate, float seed) {
  float c = x / size + seed, id = floor(c), r = fallHash(vec2(id, seed * 17.0)), ph = p * rate * (0.75 + 0.5 * r) + r * 9.0, n = floor(ph), f = ph - n, r2 = fallHash(vec2(id + 31.0, n));
  float off = (c - id - 0.5 - (r2 - 0.5) * 0.5) * mix(3.4, 2.1, f); // 尾巴收窄
  return exp(-off * off * 2.2) * f * f * (1.0 - smoothstep(0.88, 1.0, f)) * step(0.28, r2) * 1.4;
}
float fallGrain(vec2 p) { vec2 i = floor(p), f = p - i; f *= f * (3.0 - 2.0 * f); return mix(mix(fallHash(i), fallHash(i + vec2(1.0, 0.0)), f.x), mix(fallHash(i + vec2(0.0, 1.0)), fallHash(i + vec2(1.0)), f.x), f.y); }
float fallThread(float x, float p, float n, float px) { float w = 1.0 - smoothstep(0.35, 1.0, px * n); return w > 0.0 ? (fallGrain(vec2(x * n + n, p * n * 2.4)) - 0.5) * w : 0.0; }
vec3 cataract(sampler2D wv, float x, float s, float p) {
  vec4 rock = texture2D(wv, vec2(x * 0.043 + 0.17, s * 0.021 + 0.4));
  float bx = x + (rock.r - 0.5) * 1.6, px = fwidth(x); // 岩階把水推向兩旁
  float big = texture2D(wv, vec2(bx * 0.055, p * 0.17)).b, mid = texture2D(wv, vec2(bx * 0.17 + 0.2, p * 0.37 + 0.3)).b;
  // 由粗到細的拉長碎沫；遠到分不出顆粒的那幾層各自淡出，免得閃爍
  float thread = fallThread(bx, p, 1.7, px) * 0.36 + fallThread(bx, p, 4.1, px) * 0.40 + fallThread(bx, p, 9.3, px) * 0.36 + fallThread(bx, p, 22.0, px) * 0.30;
  float surge = fallSurge(bx + (mid - 0.5) * 0.9 + thread * 0.5, p, 1.7, 1.1, 0.37) + fallSurge(bx + thread * 0.5, p, 0.8, 1.9, 0.71) * 0.7;
  return vec3(0.5 + (big - 0.5) * 0.42 + (mid - 0.5) * 0.30 + thread, surge * (0.9 + thread * 1.6), rock.b);
}`;

/** 沿流向由上往下取樣，每列都貼著實際畫出來的岩面，且不會往回縮進岩壁 */
export const isFall = (drop, run) => drop > 6 && drop > run * 0.6;
export function fallSheet(fall, cast = castCliff, cols = 13) {
  const H = fall.y0 - fall.y1, dx = fall.x1 - fall.x, dz = fall.z1 - fall.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, rows = Math.max(8, Math.min(40, Math.round(H / 1.1)));
  const from = L + 26, dir = { x: -ux, y: 0, z: -uz }, out = [];
  let prev = null;
  const row = (j) => { const h = H * (j / rows) ** 1.15; return { h, y: fall.y0 - h, half: fall.w * (1 + 0.32 * h / H) }; };
  const faces = Array.from({ length: rows + 1 }, (_, j) => Array.from({ length: cols }, (_, i) => {
    const { y, half } = row(j), q = i / (cols - 1) * 2 - 1, x = fall.x - uz * half * q, z = fall.z + ux * half * q, t = cast({ x: x + ux * from, y, z: z + uz * from }, dir, from + 14);
    return Number.isFinite(t) && t < from + 14 ? from - t + 0.35 : -Infinity;
  }));
  for (let j = 0; j <= rows; j++) {
    const { h, y, half } = row(j), reach = [];
    for (let i = 0; i < cols; i++) {
      // 連同上下左右的取樣點一起讓開，夾在兩點之間的岩階才不會戳穿水幕
      let face = -Infinity; for (let b = Math.max(0, j - 1); b <= Math.min(rows, j + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(cols - 1, i + 1); a++) face = Math.max(face, faces[b][a]);
      const arc = j ? Math.min(START * flight(h, START, G), 3.4) * 0.55 : 0;
      reach.push(Math.max(face, prev ? prev[i] : 0, arc));
    }
    const soft = reach.map((v, i) => Math.max(v, (reach[Math.max(0, i - 1)] + v * 2 + reach[Math.min(cols - 1, i + 1)]) / 4)); prev = soft;
    for (let i = 0; i < cols; i++) { const q = i / (cols - 1) * 2 - 1; out.push({ x: fall.x - uz * half * q + ux * soft[i], y, z: fall.z + ux * half * q + uz * soft[i], q, half, h, k: h / H }); }
  }
  return { points: out, rows, cols, ux, uz, H };
}

function sheetGeometry(falls) {
  const P = [], A = [], B = [], I = []; let base = 0;
  const layers = [[0, 0.12, 1.45], [1, 0.3, 1], [2, 1.0, 1.22]]; // 濕岩面、主水體、外層薄紗：[種類, 外推, 寬度]
  for (const { points, rows, cols, ux, uz } of falls) for (const [kind, push, wide] of layers) {
    let run = 0;
    points.forEach((p, n) => {
      const up = points[n - cols]; if (n % cols === 0 && up) run += Math.hypot(p.x - up.x, p.y - up.y, p.z - up.z);
      const extra = p.q * p.half * (wide - 1), o = push * (kind === 2 ? 0.25 + p.k : 1) * (kind ? 1 - 0.45 * p.q * p.q : 1);
      P.push(p.x - uz * extra + ux * o, p.y, p.z + ux * extra + uz * o); A.push(p.q, p.half * wide, flight(p.h), kind); B.push(run, p.k);
    });
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols - 1; i++) { const a = base + j * cols + i; I.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols); }
    base += points.length;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aFall', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('aRun', new THREE.Float32BufferAttribute(B, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}

function sheetMaterial(u) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide }); m.name = 'disc-cataract';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uWv: u.uWv, uTime: u.uTime }); applyAir(s, 'vP');
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aFall; attribute vec2 aRun; varying vec3 vP; varying vec4 vFall; varying vec2 vRun; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (aFall.w > 1.5) transformed.xz += vec2(sin(uTime * 0.7 + position.y * 0.16), cos(uTime * 0.53 + position.y * 0.13)) * aRun.y * aRun.y * 0.55;`) // 薄紗隨風擺
      .replace('#include <project_vertex>', 'vFall = aFall; vRun = aRun; vP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; varying vec4 vFall; varying vec2 vRun; uniform sampler2D uWv; uniform float uTime; float fWet = 0.0; ${FALL_GLSL}`)
      .replace('#include <map_fragment>', /* glsl */`{
        float kind = floor(vFall.w + 0.5), x = vFall.x * vFall.y + dot(floor(vP.xz / 97.0), vec2(3.1, 5.7)) * 0.0, side = 1.0 - abs(vFall.x), k = vRun.y;
        vec3 c = cataract(uWv, x + kind * 7.3, vRun.x, vFall.z - uTime * (kind > 1.5 ? 0.86 : 1.0));
        float rag = smoothstep(0.02, 0.44, side + (c.x - 0.5) * 0.75 + (c.z - 0.5) * 0.35), ends = smoothstep(0.0, 0.03, k) ;
        if (kind < 0.5) { // 濺濕的岩面
          fWet = 1.0; diffuseColor = vec4(vec3(0.020, 0.025, 0.026), smoothstep(0.0, 0.5, side + (c.z - 0.5) * 0.4) * 0.62 * ends);
        } else {
          float dens = c.x + c.y * 0.42 - smoothstep(0.52, 0.80, c.z) * 0.24 * smoothstep(0.05, 0.3, k) + 0.10 * (1.0 - k);
          float cover = smoothstep(0.38, 0.60, dens), white = smoothstep(0.26, 1.02, c.x * 0.95 + c.y * 0.42 + k * 0.14);
          vec3 water = mix(vec3(0.075, 0.120, 0.125), vec3(0.42, 0.47, 0.48), white);
          water = mix(vec3(0.06, 0.12, 0.115), water, smoothstep(0.0, 0.16, k + (c.x - 0.5) * 0.12)); // 崖頂還是透明的整片水
          diffuseColor.rgb = kind > 1.5 ? vec3(0.44, 0.49, 0.50) : water;
          diffuseColor.a = kind > 1.5 ? rag * smoothstep(0.44, 0.86, dens) * 0.50 * smoothstep(0.08, 0.5, k) : rag * mix(0.34, 0.97, cover) * ends;
        }
        diffuseColor.a *= 1.0 - smoothstep(0.93, 1.0, k) * 0.7; if (diffuseColor.a < 0.01) discard; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.85, 0.34, fWet);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(0.0, 0.35, 0.0, 0.0)).xyz);');
  };
  m.customProgramCacheKey = () => 'f015-disc-cataract-7'; return m;
}

/** 飛沫沿途甩出後落到底；霧在底部翻起、變大、散開。位置全由著色器推算 */
function sprayPoints(falls, u) {
  let seed = 9127; const R = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296), P = [], V = [], M = [];
  for (const { points, rows, cols, ux, uz, H } of falls) {
    const strength = Math.min(1, H / 22), foot = points.slice(-cols), at = (l) => l[Math.floor(R() * cols)];
    for (let n = 0; n < 150 + 170 * strength; n++) { // 飛沫
      const j = Math.floor(R() * rows * 0.9), p = at(points.slice(j * cols, j * cols + cols)), out = 0.6 + 2.0 * R(), slide = (R() - 0.5) * 1.6;
      P.push(p.x + ux * 0.5, p.y, p.z + uz * 0.5); V.push(ux * out - uz * slide, -Math.sqrt(START ** 2 + 2 * G * DRAG * p.h) * 0.8, uz * out + ux * slide, R()); M.push(0, 0.10 + 0.26 * R() * R(), Math.min(1.5, flight(p.y - foot[0].y, 4)));
    }
    for (let n = 0; n < 20 + 34 * strength; n++) { // 底部水霧
      const p = at(foot), a = R() * 6.283, v = 0.3 + 0.9 * R();
      P.push(p.x + ux * R() * 2, p.y + 0.3, p.z + uz * R() * 2); V.push(ux * 1.1 + Math.cos(a) * v, 0.5 + 1.3 * R() * (0.5 + strength), uz * 1.1 + Math.sin(a) * v, R()); M.push(1, (1.6 + 2.6 * R()) * (0.6 + 0.6 * strength), 2.6 + 2.2 * R());
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aVel', new THREE.Float32BufferAttribute(V, 4)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(M, 3)); g.computeBoundingSphere(); g.boundingSphere.radius += 12;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: u.uTime, uHigh: { value: 720 }, uLight: { value: new THREE.Color(0.72, 0.75, 0.76) } },
    vertexShader: /* glsl */`attribute vec4 aVel; attribute vec3 aKind; uniform float uTime, uHigh; varying float vA, vMist, vR;
      void main() { float age = fract(uTime / aKind.z + aVel.w), t = age * aKind.z; vMist = aKind.x; vR = aVel.w; vec3 p = position + aVel.xyz * t * mix(1.0, 1.0 - 0.35 * age, vMist);
        p.y -= (1.0 - vMist) * 3.0 * t * t; vec4 v = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; float d = max(0.5, -v.z);
        float size = aKind.y * mix(1.0 + age, 1.0 + 2.2 * age, vMist); gl_PointSize = clamp(uHigh * projectionMatrix[1][1] * size / d, 1.0, 300.0);
        vA = smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(0.45, 1.0, age)) * mix(0.42, 0.30, vMist) * (1.0 - smoothstep(220.0, 420.0, d)) * smoothstep(1.0, 5.0, d); }`,
    fragmentShader: /* glsl */`uniform vec3 uLight; uniform float uTime; varying float vA, vMist, vR;
      void main() { vec2 q = gl_PointCoord - 0.5; float r = dot(q, q) * 4.0; if (r > 1.0) discard; float puff = 0.72 + 0.28 * sin(q.x * 9.0 + vR * 40.0) * sin(q.y * 8.0 + vR * 23.0 + uTime * 0.6);
        float a = vA * pow(1.0 - r, mix(1.3, 1.8, vMist)) * mix(1.0, puff, vMist); gl_FragColor = vec4(uLight, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const pts = new THREE.Points(g, m); pts.name = 'disc-cataract-spray'; pts.renderOrder = 4; 
  let sun, sky; const base = m.uniforms.uLight.value.clone(), lit = m.uniforms.uLight.value, part = new THREE.Color();
  pts.onBeforeRender = (r, scene) => {
    m.uniforms.uHigh.value = r.domElement.height / 2;
    if (!sun) scene.traverse((o) => { if (o.isDirectionalLight && !(sun?.intensity > o.intensity)) sun = o; if (o.isHemisphereLight) sky ??= o; });
    if (!sun || !sky) return; // 點狀水霧不吃場景燈光，依日光與天光的強弱、顏色自己調暗
    lit.copy(sun.color).multiplyScalar(sun.intensity * 0.5).add(part.copy(sky.color).multiplyScalar(sky.intensity)).multiplyScalar(0.36); lit.r = Math.min(1, Math.max(0.22, lit.r)) * base.r; lit.g = Math.min(1, Math.max(0.25, lit.g)) * base.g; lit.b = Math.min(1, Math.max(0.30, lit.b)) * base.b;
  }; return pts;
}

export function createCataracts(falls, u) {
  const group = new THREE.Group(); group.name = 'disc-cataracts'; if (!falls.length) return group;
  const sheets = falls.map((f) => fallSheet(f)), mesh = new THREE.Mesh(sheetGeometry(sheets), sheetMaterial(u)); mesh.name = 'disc-cataract-sheets'; mesh.renderOrder = 2.8; mesh.receiveShadow = true;
  group.add(mesh, sprayPoints(sheets, u)); return group;
}
