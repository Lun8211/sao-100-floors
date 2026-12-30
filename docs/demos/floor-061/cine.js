// 第 61 层 电影感的「空气」（2026-12-20）
//   ① 环境反光：把每个时间的天空渐层做成一张「四面八方的天光」图（PMREM），玻璃、石板瓦、湿石板、铁件才有东西可以反射
//      （以前场景没有环境图：再光滑的材质也只反太阳那一个点，看起来像塑料）
//   ② 阳光里的浮尘：镜头周围一箱小亮点，慢慢飘；逆光时最明显。夜里换成零星的萤火虫
//   ③ 飘落的花瓣 / 叶子：镜头周围一箱小薄片，一边转一边往下掉，风从西边来
//   ④ 飞鸟：城堡尖塔上空、湖面上空各一小群，绕圈飞、拍翅膀（远看是一串小黑点，画面才有活气）
// 全部跟着镜头走（位置在着色器里绕回来），不用每帧在 JS 里算每一粒；都在第 1 层（湖面倒影不画）。
// ?cine=0 整包关掉；FX 画质不到 2 级（手机）不开环境反光（每个像素要多查几次图）。
import { worldNow } from './clock.js';
import { RES } from './res.js';
import * as THREE from 'three';
import { CI, LODGE, at as conAt } from './conplan.js';
const HB = (() => { const [x, z] = conAt(LODGE.s + 1.6, LODGE.t - 2.6), h = LODGE.face; return { x, z, c: CI.ca * Math.cos(h) - CI.sa * Math.sin(h), s: CI.sa * Math.cos(h) + CI.ca * Math.sin(h), a: 4.75, b: 6.6, y: LODGE.y + 15 }; })();   // 大木屋的方块：中心、朝哪（往城那边）、前后左右各半长

// 每个时间：env＝环境反光多强；dust＝浮尘 [颜色, 亮度]；petal＝花瓣不透明度；birds＝鸟显不显示
const LOOK = {
  // hemiK＝开了环境反光以后半球光要乘多少（不调低的话整体变亮、变冷，白墙发白）
  day: { env: 0.26, hemiK: 0.86, dust: ['#FFF4DC', 0.4], petal: 0.95, birds: true, fly: 0 },
  dusk: { env: 0.24, hemiK: 0.88, dust: ['#FFC98A', 0.5], petal: 0.9, birds: true, fly: 0 },
  night: { env: 0.5, hemiK: 0.86, dust: ['#FFE9A8', 0.0], petal: 0.0, birds: false, fly: 1 },
};

export function buildCine({ scene, camera, renderer, params, fxLevel, castle, plaza }) {
  const off = params.get('cine') === '0';
  const noop = { setTime() { return 1; }, gain() {}, warm() {}, update() {}, probe: () => ({ off: true }), envIntensity: () => 0 };
  if (off) return noop;
  const group = new THREE.Group(); group.name = 'cine'; scene.add(group);
  const U = { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uVH: { value: 720 } };
  let time = 'day';

  // ---------- ① 环境反光 ----------
  const pmrem = fxLevel > 1 ? new THREE.PMREMGenerator(renderer) : null;
  const envs = {}; let mixR = null, mixM = null, mixS = null, mixC = null;   // mix＝慢慢换时间时混出来的那张（见 blend）
  function envFor(name, skyTex) {
    if (!pmrem || !skyTex) return null;
    if (!envs[name]) envs[name] = pmrem.fromEquirectangular(skyTex).texture;
    return envs[name];
  }

  // ---------- ② 浮尘 / 萤火虫 ----------
  const BOX = new THREE.Vector3(46, 18, 46), HUT = `vec2 hq = (hp.xz - vec2(${HB.x.toFixed(2)}, ${HB.z.toFixed(2)})) * mat2(${HB.c.toFixed(5)}, ${HB.s.toFixed(5)}, ${(-HB.s).toFixed(5)}, ${HB.c.toFixed(5)}); if (abs(hq.x) < ${HB.a.toFixed(2)} && abs(hq.y) < ${HB.b.toFixed(2)} && hp.y < ${HB.y.toFixed(2)}) vA = 0.0;`;   // 針葉島大木屋里没有花瓣、萤火虫
  function points(n, seed, size, vsExtra) {
    const g = new THREE.BufferGeometry(), a = new Float32Array(n * 3), s = new Float32Array(n);
    let r = seed; const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < n; i++) { a[i * 3] = rnd(); a[i * 3 + 1] = rnd(); a[i * 3 + 2] = rnd(); s[i] = rnd(); }
    g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, uBox: { value: BOX }, uC: { value: new THREE.Color() }, uK: { value: 0 }, uSize: { value: size } },
      vertexShader: /* glsl */`
        uniform float uT, uVH, uSize; uniform vec3 uCam, uBox; attribute float aS; varying float vA;
        void main() {
          vec3 b = position * uBox;
          ${vsExtra}
          vec3 p = mod(b - uCam + 0.5 * uBox, uBox) - 0.5 * uBox;   // 绕回来：永远有一箱在镜头周围
          float edge = 1.0 - smoothstep(0.7, 1.0, max(abs(p.x) / (0.5 * uBox.x), max(abs(p.y) / (0.5 * uBox.y), abs(p.z) / (0.5 * uBox.z))));
          vec4 mv = viewMatrix * vec4(p + uCam, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = max(0.4, -mv.z);
          gl_PointSize = clamp(uSize * (0.5 + aS) * uVH / d, 1.0, 22.0);
          vA = edge * smoothstep(0.6, 2.5, d) * (0.45 + 0.55 * sin(uT * (0.6 + aS) + aS * 40.0) * 0.5 + 0.275);   // 贴脸的不画；一闪一闪
          ${size > 0.01 ? 'vec3 hp = p + uCam; ' + HUT : ''}
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 uC; uniform float uK; varying float vA;
        void main() {
          vec2 q = gl_PointCoord - 0.5; float r = dot(q, q) * 4.0;
          float a = exp(-r * 4.0) * vA * uK;
          if (a < 0.003) discard;
          gl_FragColor = vec4(uC * a, a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.layers.set(1); pts.renderOrder = 5; group.add(pts);
    return pts;
  }
  // 浮尘：很慢地飘、微微上下浮
  const dust = points(900, 6101, 0.007, 'b += vec3(uT * 0.22 + sin(uT * 0.3 + aS * 30.0) * 0.4, sin(uT * 0.21 + aS * 50.0) * 0.5 - uT * 0.03, uT * 0.05 + cos(uT * 0.27 + aS * 20.0) * 0.4);');
  // 萤火虫：少、大一点、绕着小圈飞（只有夜里）
  const flies = points(70, 6102, 0.03, 'b += vec3(sin(uT * 0.5 + aS * 60.0) * 1.6, sin(uT * 0.7 + aS * 33.0) * 0.8, cos(uT * 0.43 + aS * 47.0) * 1.6); b.y = b.y * 0.25;');
  flies.material.uniforms.uC.value.set('#D9FF7A');

  // ---------- ③ 花瓣 / 叶子 ----------
  const PBOX = new THREE.Vector3(40, 16, 40), NP = 260;
  const petals = (() => {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, -0.35, 0.5, 0, -0.35, 0.5, 0, 0.35, -0.5, 0, 0.35], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const sd = new Float32Array(NP * 4), col = new Float32Array(NP * 3);
    let r = 6103; const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
    // 白、淡粉、淡紫为主（跟街上的花、紫藤呼应），少量黄绿的小叶子
    const PAL = ['#FFF6F0', '#FFD9E2', '#F6B8CC', '#D9C4F2', '#FFFFFF', '#C7D97A'].map((h) => new THREE.Color(h));
    for (let i = 0; i < NP; i++) {
      sd[i * 4] = rnd(); sd[i * 4 + 1] = rnd(); sd[i * 4 + 2] = rnd(); sd[i * 4 + 3] = rnd();
      const c = PAL[Math.floor(rnd() * PAL.length)]; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd, 4)); g.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3));
    g.instanceCount = NP;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, uBox: { value: PBOX }, uK: { value: 1 }, uSun: { value: new THREE.Color('#FFF2DE') }, uAmb: { value: new THREE.Color('#9FB6D6') } },
      vertexShader: /* glsl */`
        uniform float uT; uniform vec3 uCam, uBox; attribute vec4 aSeed; attribute vec3 aCol; varying vec3 vC; varying float vA; varying vec2 vUv2; varying float vLit;
        mat3 rotY(float a) { float c = cos(a), s = sin(a); return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); }
        mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
        void main() {
          float w = aSeed.w;
          vec3 b = aSeed.xyz * uBox;
          b.y -= uT * (0.35 + w * 0.5);                                            // 往下掉
          b.x += uT * (0.9 + w * 0.7) + sin(uT * 0.9 + w * 31.0) * 0.6;            // 风从西边来（往 +x 吹）＋左右晃
          b.z += cos(uT * 0.7 + w * 17.0) * 0.5;
          vec3 p = mod(b - uCam + 0.5 * uBox, uBox) - 0.5 * uBox;
          float edge = 1.0 - smoothstep(0.75, 1.0, max(abs(p.x) / (0.5 * uBox.x), max(abs(p.y) / (0.5 * uBox.y), abs(p.z) / (0.5 * uBox.z))));
          mat3 R = rotY(uT * (1.0 + w * 2.0) + w * 6.0) * rotX(uT * (1.6 + w) + w * 9.0);   // 一边掉一边翻
          vec3 n = R * vec3(0.0, 1.0, 0.0);
          vec3 wp = p + uCam + R * (position * (0.07 + 0.05 * w));
          vec4 mv = viewMatrix * vec4(wp, 1.0);
          gl_Position = projectionMatrix * mv;
          vC = aCol; vUv2 = uv; vA = edge * smoothstep(1.3, 3.4, -mv.z) * step(w, 0.999); vec3 hp = p + uCam; ${HUT}
          vLit = 0.55 + 0.45 * abs(n.y);                                           // 翻到正面朝天时亮一下
        }`,
      fragmentShader: /* glsl */`
        uniform float uK; uniform vec3 uSun, uAmb; varying vec3 vC; varying float vA; varying vec2 vUv2; varying float vLit;
        void main() {
          float t = clamp(vUv2.x, 0.0, 1.0), c = abs(vUv2.y - 0.5), hw = 0.48 * pow(sin(3.1416 * pow(clamp(t * 0.96 + 0.02, 0.0, 1.0), 0.8)), 0.7);   // 一头尖、一头圆
          float e = min(hw - c, 1.0 - 0.13 * (1.0 - smoothstep(0.0, 0.16, c)) - t), a = smoothstep(0.0, clamp(fwidth(e) * 1.4, 0.001, 0.3), e) * vA * uK;   // 圆的那头中间有个小缺口；边缘磨平
          if (a < 0.02) discard;
          gl_FragColor = vec4(vC * mix(vec3(0.93, 0.8, 0.84), vec3(1.0), smoothstep(0.0, 0.55, t)) * (1.0 - 0.08 * (1.0 - smoothstep(0.0, 0.05, c)) * (1.0 - t)) * mix(uAmb, uSun, vLit) * 0.9, a);
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.layers.set(1); mesh.renderOrder = 4; group.add(mesh);
    return mesh;
  })();

  // ---------- ④ 飞鸟 ----------
  const birds = (() => {
    const NB = 26, g = new THREE.InstancedBufferGeometry();
    // 一只鸟＝左右两片翅膀（各一个三角）：aW＝这个点在翅膀上多靠外（翅尖 1、身体 0）
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.35, 0, 0, -0.35, -1, 0, -0.1, 0, 0, 0.35, 1, 0, -0.1, 0, 0, -0.35], 3));
    g.setAttribute('aW', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 0], 1));
    const sd = new Float32Array(NB * 4), cen = new Float32Array(NB * 3);
    let r = 6104; const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < NB; i++) {
      const atCastle = i < 15, C = atCastle ? castle : plaza;
      sd[i * 4] = rnd(); sd[i * 4 + 1] = (atCastle ? 45 : 90) + rnd() * (atCastle ? 70 : 160); sd[i * 4 + 2] = rnd() * 6.283; sd[i * 4 + 3] = rnd();
      cen[i * 3] = C[0] + (rnd() - 0.5) * 40; cen[i * 3 + 1] = C[1] + rnd() * 30; cen[i * 3 + 2] = C[2] + (rnd() - 0.5) * 40;
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(sd, 4)); g.setAttribute('aCen', new THREE.InstancedBufferAttribute(cen, 3));
    g.instanceCount = NB;
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, uC: { value: new THREE.Color('#2B303B') } },
      vertexShader: /* glsl */`
        uniform float uT; attribute float aW; attribute vec4 aSeed; attribute vec3 aCen;
        void main() {
          float sp = (0.09 + aSeed.x * 0.06) * (aSeed.w > 0.5 ? 1.0 : -1.0), a = uT * sp + aSeed.z, R = aSeed.y;
          vec3 c = aCen + vec3(cos(a) * R, sin(uT * 0.17 + aSeed.z) * 7.0, sin(a) * R * 0.8);
          vec2 t = normalize(vec2(-sin(a), cos(a) * 0.8)) * sign(sp);                     // 往哪边飞
          float flap = sin(uT * (6.0 + aSeed.x * 3.0) + aSeed.z * 5.0);
          float glide = smoothstep(0.55, 0.9, sin(uT * 0.4 + aSeed.w * 20.0));           // 偶尔不拍、滑翔
          vec3 lp = position * 0.95;
          lp.y += aW * mix(flap * 0.6, 0.12, glide);
          vec3 wp = c + vec3(t.y * lp.x + t.x * lp.z, lp.y, -t.x * lp.x + t.y * lp.z);
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
        }`,
      fragmentShader: 'uniform vec3 uC; void main() { gl_FragColor = vec4(uC, 1.0); }',
      side: THREE.DoubleSide, fog: false,
    });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.layers.set(1); group.add(mesh);
    return mesh;
  })();

  const t0 = worldNow(); let gone = false;   // gone＝拍照时不要花瓣和浮尘
  return {
    hide(v) { gone = !!v; },
    // 换时间：换环境图、各样东西的颜色和多少。skyTex＝这个时间的天空渐层（全景图）
    setTime(name, skyTex, sunColor, hemiSky) {
      time = name; const L = LOOK[name];
      const env = envFor(name, skyTex);
      if (env) { scene.environment = env; scene.environmentIntensity = L.env; }
      dust.material.uniforms.uC.value.set(L.dust[0]); dust.material.uniforms.uK.value = L.dust[1]; dust.visible = L.dust[1] > 0;
      flies.material.uniforms.uK.value = L.fly; flies.visible = L.fly > 0;
      petals.material.uniforms.uK.value = L.petal; petals.visible = L.petal > 0;
      if (sunColor) petals.material.uniforms.uSun.value.copy(sunColor);
      if (hemiSky) petals.material.uniforms.uAmb.value.copy(hemiSky);
      birds.visible = L.birds;
      birds.material.uniforms.uC.value.set(name === 'dusk' ? '#2A1A1E' : '#2B303B');
      return env ? L.hemiK : 1;   // 半球光要乘的倍数
    },
    // 慢慢换时间时（map.js fadeTime）：这个时间的浮尘、花瓣从没有慢慢出现；鸟过三成才出来。g＝1 平常
    // 环境反光：两个时间的图照比例混成一张，ka、kb＝各乘多亮；不给名字＝换完了，用回原来的。回 false＝没有环境图（省电画质），叫的人照旧自己对齐亮度
    blend(a, b, ka, kb) {
      if (!a) { if (mixR && scene.environment === mixR.texture) { scene.environment = envs[time]; scene.environmentIntensity = LOOK[time].env; } return false; }
      const A = envs[a], B = envs[b]; if (!A || !B || !A.mipmaps || !A.mipmaps.length || A.mipmaps[0].width !== B.mipmaps[0].width) return false;
      if (!mixR) {   // 跟 three 自己做的那种一模一样：六个面、每面六层（越小层越粗糙）
        mixR = new THREE.WebGLCubeRenderTarget(A.mipmaps[0].width, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false }); for (const m of A.mipmaps) mixR.texture.mipmaps.push({ width: m.width, height: m.height }); mixR.texture.name = '混合的環境反光'; mixR.texture.isPMREMTexture = true;
        mixM = new THREE.ShaderMaterial({ uniforms: { tA: { value: null }, tB: { value: null }, uK: { value: new THREE.Vector2() }, uF: { value: 0 }, uL: { value: 0 } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, fog: false, fragmentShader: `uniform samplerCube tA, tB; uniform vec2 uK; uniform float uF, uL;
void main() { vec2 s = 2.0 * gl_FragCoord.xy / vec2(textureSize(tA, int(uL))) - 1.0; vec3 d = uF < 0.5 ? vec3(1.0, -s.y, -s.x) : uF < 1.5 ? vec3(-1.0, -s.y, s.x) : uF < 2.5 ? vec3(s.x, 1.0, s.y) : uF < 3.5 ? vec3(s.x, -1.0, -s.y) : uF < 4.5 ? vec3(s.x, -s.y, 1.0) : vec3(-s.x, -s.y, -1.0);
  gl_FragColor = vec4(textureLod(tA, d, uL).rgb * uK.x + textureLod(tB, d, uL).rgb * uK.y, 1.0); }` });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); const m = new THREE.Mesh(g, mixM); m.frustumCulled = false; mixS = new THREE.Scene(); mixS.add(m); mixC = new THREE.Camera();
      }
      const u = mixM.uniforms; if (scene.environment !== mixR.texture || u.tA.value !== A || u.tB.value !== B || Math.abs(u.uK.value.x - ka) + Math.abs(u.uK.value.y - kb) > 6e-4) {   // 差不到千分之一就不重混
        u.tA.value = A; u.tB.value = B; u.uK.value.set(ka, kb); const rt = renderer.getRenderTarget(); mixR.texture.mipmaps.forEach((q, l) => { mixR.viewport.set(0, 0, q.width, q.width); u.uL.value = l; for (let f = 0; f < 6; f++) { u.uF.value = f; renderer.setRenderTarget(mixR, f, l); renderer.render(mixS, mixC); } }); renderer.setRenderTarget(rt);
      }
      scene.environment = mixR.texture; scene.environmentIntensity = 1; return true;
    },
    gain(g) { const L = LOOK[time]; dust.material.uniforms.uK.value = L.dust[1] * g; petals.material.uniforms.uK.value = L.petal * g; birds.visible = L.birds && g > 0.3; },
    // 开场预热：三个时间的环境图先做好（不然第一次切时间要现做，卡一下）
    warm(skyTexByName) { for (const [n, t] of Object.entries(skyTexByName)) envFor(n, t); },
    update(low) {
      U.uT.value = (worldNow() - t0) * 0.001; U.uCam.value.copy(camera.position); U.uVH.value = renderer.domElement.height * RES.s;
      group.visible = low && !gone;   // 只有贴地时才有（鸟瞰看不到这些小东西）
    },
    probe: () => ({ off: false, time, env: !!scene.environment, envK: scene.environmentIntensity, dust: dust.visible, petals: petals.visible, birds: birds.visible, flies: flies.visible }),
  };
}
