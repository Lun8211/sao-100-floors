// mark.js — 点地面的标记「湖上罗盘」（2026-12-25）
//   · 一枚镶在地上的徽章：外圈金珠、金框、深蓝珐琅底上的浪花纹、罗盘星、中间一颗蓝宝石。花纹是雕好的浮雕（textures/mark.webp：斜度、凹凸、哪里有东西；雕刻程式 ctrl/mark_make.py）
//   · 光是真的：太阳（月亮）的方向和颜色、天空的反光、房子的影子都跟着场景走，换时间自己会变；外圈慢慢转，金边上的亮点跟着流动
//   · 贴着地面起伏（台阶、斜坡都贴住），跟地面比深浅时只往镜头挪几厘米 → 鞋子挡得住它，人是踩在上面；贴的是真正画出来的那层地面（路面、石板、地毯），不是算出来的高度
//   · 台阶：斜斜地架在每一级的边上，是完整的一枚（一级级折下来的话，从下面看只剩立面上的竖条纹）；人快走到时先化掉，不会盖住鞋子
//   · 出场：两道细细的光沿着外圈画过来，半秒内画完；走到了：边上微微亮一下，化成光点往上飘走
//   · 亮度（2026-12-25，调暗以后又说「可以亮一点」＝现在这个亮度）：以前整枚会烧成白金色、外面一圈接一圈的水波，最亮 230~240（满格 255，地面才 70~90）。现在平常只靠场景的光，自己几乎不发光；花纹从头到尾都看得到；水波只在点下去时淡淡散一圈。
//     再调亮度用 tools/markphase.cjs（真 3D，每个阶段停住拍）、tools/markstage.cjs（不用显卡）
import * as THREE from 'three';

const RAD = 0.6, RMAX = 1.9, RI = 20, AN = 64, FADE = 1.25;   // 徽章半径（米）、地上的光最远画到几米、贴地的网几圈几格、走到以后几秒收完

export function buildMark({ scene, camera, w }) {
  const geo = (() => {
    const g = new THREE.BufferGeometry(), id = [], n = RI * AN + 1; for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    for (let j = 0; j < AN; j++) { const k = (j + 1) % AN; id.push(0, 1 + k, 1 + j); for (let i = 0; i < RI - 1; i++) { const a = 1 + i * AN + j, b = 1 + i * AN + k; id.push(a, b, a + AN, b, b + AN, a + AN); } } g.setIndex(id); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), RMAX + 2); return g;
  })();
  // 往镜头挪几厘米再跟地面比深浅（四种东西共用）
  const PULL = (a) => `{ float L = length(mv.xyz), b = min(${a} + L * 0.003, 0.3 * L); vec4 k = projectionMatrix * vec4(mv.xyz * (1.0 - b / L), 1.0); gl_Position.z = k.z / k.w * gl_Position.w; }`;
  const U = { tM: { value: null }, uTex: { value: 0 }, uT: { value: 0 }, uIn: { value: 0 }, uOut: { value: 0 }, uS: { value: 1 }, uK: { value: 1 }, uRoom: { value: 0 }, uC: { value: new THREE.Color(1, 0.79, 0.43) }, uDim: { value: 0 }, uPx: { value: 500 }, uG: { value: new THREE.Vector4() }, uGy: { value: 0 }, uN: { value: new THREE.Vector3(0, 1, 0) } };   // uG＝台阶往哪边上去（x、z）、cos−1、sin；uGy＝架在台阶上时中心比脚踩的地方高多少；uN＝徽章朝哪
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide, fog: false, lights: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...U },
    vertexShader: /* glsl */`
      #include <common>
      #include <shadowmap_pars_vertex>
      uniform vec4 uG; uniform float uGy; varying vec2 vP; varying vec3 vW, vG, vL;
      void main() {
        vec3 transformed = position, objectNormal = normal;
        #include <defaultnormal_vertex>
        vec4 worldPosition = modelMatrix * vec4(transformed, 1.0); vL = position; vP = position.xz + uG.xy * (dot(position.xz, uG.xy) * uG.z + (position.y - uGy) * uG.w); vW = worldPosition.xyz; vG = normal; vec4 mv = viewMatrix * worldPosition; gl_Position = projectionMatrix * mv;
        ${PULL('0.05')}
        ${THREE.ShaderChunk.shadowmap_vertex.split('shadowNormalBias').join('shadowNormalBias * 0.12')}
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <packing>
      #include <bsdfs>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      uniform sampler2D tM; uniform float uTex, uT, uIn, uOut, uS, uK, uRoom, uDim; uniform vec3 uC, uN; varying vec2 vP; varying vec3 vW, vG, vL;
      mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
      float hs(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1.0, 0.0)), f.x), mix(hs(i + vec2(0.0, 1.0)), hs(i + 1.0), f.x), f.y); }
      vec3 SC, SD, HS, HG; float SH;
      // 金属照到的天地：头顶深、地平线亮、脚下暗，太阳那一头暖、另一头冷（有明有暗，金才像金）
      vec3 sky(vec3 R) {
        vec2 b = normalize(SD.xz + 1e-5); float t = 0.5 + 0.5 * dot(normalize(R.xz + 1e-5), b); vec3 hz = HS * 0.46 + SC * mix(0.02, 0.13, t * t);
        vec3 c = R.y > 0.0 ? mix(hz, HS * 0.12 + SC * 0.012, pow(R.y, 0.42)) : mix(hz * 0.30, HG * 0.03, min(1.0, -R.y * 6.0));
        c += SC * (0.10 + 0.34 * SH) * pow(max(dot(R, normalize(vec3(b.x, 0.85, b.y))), 0.0), 9.0); return c + HS * 0.42 * pow(max(dot(R, normalize(vec3(-b.x, 0.40, -b.y))), 0.0), 8.0);
      }
      void main() {
        vec2 p = vP / uS; float r = length(p), e = 1.0 - pow(1.0 - uIn, 4.0), o = uOut, sc = mix(1.3, 1.0, e) * (1.0 + 0.06 * o);
        vec2 q = p / (${RAD.toFixed(2)} * sc), gx = dFdx(q) * 0.5, gy = dFdy(q) * 0.5; float rq = length(q), an = atan(q.y, q.x), ou = step(0.69, rq), px = max(fwidth(r), 1e-4);
        mat2 Mo = rot(uT * 0.12 + (1.0 - e) * 2.4), Mi = rot(-uT * 0.05 - (1.0 - e) * 1.2);   // 外圈、里面的星往相反方向慢慢转
        vec4 To = textureGrad(tM, Mo * q * 0.5 + 0.5, Mo * gx, Mo * gy), Ti = textureGrad(tM, Mi * q * 0.5 + 0.5, Mi * gx, Mi * gy), T = mix(Ti, To, ou); vec2 n2 = mix((Ti.xy * 2.0 - 1.0) * Mi, (To.xy * 2.0 - 1.0) * Mo, ou);
        SC = vec3(0.0); SD = vec3(0.3, 0.8, 0.5); HS = HG = vec3(0.0);
        #if NUM_DIR_LIGHTS > 0
          SC = directionalLights[0].color; SD = inverseTransformDirection(directionalLights[0].direction, viewMatrix);
        #endif
        #if NUM_HEMI_LIGHTS > 0
          HS = hemisphereLights[0].skyColor; HG = hemisphereLights[0].groundColor;
        #endif
        SH = getShadowMask(); if (uRoom > 0.5) { SC = vec3(1.45, 1.1, 0.72); SD = normalize(vec3(0.42, 0.78, 0.46)); HS = vec3(0.52, 0.45, 0.36); HG = vec3(0.36, 0.25, 0.16); SH = 1.0; }
        vec3 G = normalize(vG), Tx = normalize(vec3(1.0, 0.0, 0.0) - G * G.x), Tz = normalize(vec3(0.0, 0.0, 1.0) - G * G.z), N = normalize(G * sqrt(max(0.05, 1.0 - dot(n2, n2))) + Tx * n2.x + Tz * n2.y), V = normalize(cameraPosition - vW), R = reflect(-V, N);
        float NV = max(dot(N, V), 0.001), NL = max(dot(N, SD), 0.0), RS = max(dot(R, SD), 0.0), cv = clamp((T.b - 0.55) / 0.45, 0.0, 1.0), ev = clamp(T.b / 0.42, 0.0, 1.0), me = smoothstep(0.46, 0.56, T.b); vec3 E = sky(R), sp = SC * SH * (0.30 * pow(RS, 18.0) + 1.5 * pow(RS, 220.0)), glow = uC * uK;
        // 金
        vec3 F0 = mix(vec3(1.0, 0.66, 0.24), vec3(0.62, 0.72, 0.86), uDim), F = F0 + (1.0 - F0) * pow(1.0 - NV, 5.0); float sw = pow(0.5 + 0.5 * cos(an - uT * 1.5), 48.0) * ou;   // sw＝沿着外圈跑的一点亮光
        vec3 gold = E * F * mix(0.22, 1.2, cv) * 1.0 + sp * F + F0 * (HS * 0.035 + SC * SH * NL * 0.05 + uC * (0.095 + 0.165 * cv * cv) + glow * 0.55 * sw * cv);   // uC 那一项＝金色固定的一点底光，不跟着时间变（跟着变的话夜里金会变成黑的）
        // 珐琅：深蓝玻璃，里面透一点光
        float pu = 0.5 + 0.5 * sin(uT * 2.1 - rq * 5.0); vec3 lap = mix(vec3(0.003, 0.010, 0.042), vec3(0.010, 0.050, 0.20), ev), en = lap * (HS * 0.8 + SC * SH * NL * 0.9) + E * (0.035 + 0.96 * pow(1.0 - NV, 5.0)) + sp * 0.05 + vec3(0.02, 0.12, 0.42) * uK * (0.035 + 0.05 * pu) * ev;
        // 宝石：光从对面透出来
        float gm = 1.0 - smoothstep(0.086, 0.091, rq), gl = clamp(0.5 - dot(n2, normalize(SD.xz + 1e-5)) * 0.9, 0.0, 1.0), ga = atan(q.y, q.x) * 3.0; vec3 gem = mix(vec3(0.004, 0.06, 0.14), vec3(0.12, 0.75, 1.0), gl * gl) * (0.22 + 0.34 * uK) + vec3(0.5, 0.9, 1.0) * pow(abs(cos(ga)), 40.0) * exp(-rq * 26.0) * 0.5 * uK + sp * 0.6 + E * 0.05; en = mix(en, gem, gm);
        vec3 body = mix(en, gold, me);
        // 出场：两道光从后面沿着外圈画过来；走到了：微微亮一下，化成光点。hot＝盖上去的亮金色占几成（留一大半给金属本身，花纹才看得到）
        float wp = e * 1.06 - abs(an) / 3.14159, rv = mix(smoothstep(0.0, 0.10, uIn * 1.5 - rq), smoothstep(0.0, 0.04, wp), ou), head = ou * exp(-abs(wp) * 26.0) * (1.0 - e), hot = clamp(0.54 * exp(-max(uT - 0.12, 0.0) * 4.6) + head * 1.5 + 0.46 * smoothstep(0.0, 0.32, o), 0.0, 1.0);
        body = mix(body, glow * mix(0.15, 0.92, me * (0.4 + 0.6 * cv)), hot * 0.82);
        float dn = 0.55 * vn(q * 7.0 + 3.1) + 0.45 * vn(q * 19.0 + 7.7), k = smoothstep(0.30, 1.0, o) * 1.3, al = smoothstep(k - 0.26, k - 0.06, dn + 0.12 * (1.0 - rq)), eg = al * (1.0 - al) * 4.0; body += glow * eg * 0.8;
        float wall = smoothstep(0.45, 0.75, abs(dot(normalize(cross(dFdx(vL), dFdy(vL))), uN)));   // 路边石、墙脚那种立起来的面：花纹会被拉成直条，淡掉
        float A = T.a * step(rq, 1.0) * uTex * rv * al * wall, vis = wall * smoothstep(0.0, 0.35, uIn) * (1.0 - smoothstep(0.55, 1.0, o));
        // 底下：徽章压在石头上的影子、星星后面一层淡淡的深色玻璃
        vec2 of = SD.xz * 0.016; float cs = (rq < 0.95 ? textureLod(tM, (ou > 0.5 ? Mo : Mi) * (q + of) * 0.5 + 0.5, 3.6).a : 1.0 - smoothstep(0.95, 1.075, length(q + of))) * uTex, gs = (1.0 - smoothstep(0.62, 0.70, rq)) * 0.34 * uTex * rv, un = 1.0 - (1.0 - 0.62 * cs * rv) * (1.0 - gs); un *= vis;
        // 地上的光：外圈旁边很淡的柔光、点下去时散开的一圈水波
        float L = 0.042 * exp(-abs(rq - 0.95) * 7.0) * (0.8 + 0.2 * sin(uT * 2.1)) + 0.085 * smoothstep(0.0, 0.25, o) * exp(-abs(rq - 0.95) * 5.5); float t = uT / 3.0; if (t < 1.0) { float h = t, f = 0.095, R0 = mix(0.58, 1.74, 1.0 - pow(1.0 - h, 2.2)), d = R0 - r, w = max(0.010, px); L += f * (d > 0.0 ? exp(-d / (0.022 + 0.10 * h)) : exp(-d * d / (w * w))) * pow(1.0 - h, 1.7) * smoothstep(0.0, 0.05, h) * smoothstep(0.56, 0.64, r); }   // 水波：只在刚点下去那一下散一圈（以前一圈接一圈一直散，太亮、太吵）
        float ed = 1.0 - smoothstep(1.62, 1.88, r); vec3 c = body * A + vec3(0.004, 0.010, 0.030) * gs * vis * (1.0 - A) + glow * L * vis * ed * (1.0 - 0.8 * A);
        gl_FragColor = vec4(c, 1.0 - (1.0 - A) * (1.0 - un * 0.9));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mark = new THREE.Mesh(geo, mat); mark.name = 'clickgo'; mark.visible = false; mark.renderOrder = 6; mark.receiveShadow = true; scene.add(mark);

  // 光点：从金边上慢慢往上飘的细小光尘；走到了一起升起来
  const NM = 46, mg = new THREE.BufferGeometry(), sd = new Float32Array(NM * 4); { let s = 61; const rn = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < NM * 4; i++) sd[i] = rn(); } mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NM * 3), 3)); mg.setAttribute('aS', new THREE.BufferAttribute(sd, 4)); mg.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.6, 0), 2.6);
  const mm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: U,
    vertexShader: /* glsl */`attribute vec4 aS; uniform float uT, uIn, uOut, uS, uPx, uGy; uniform vec4 uG; varying float vA;
      void main() {
        float up = smoothstep(0.05, 1.0, uOut), ph = fract(aS.z + uT * (0.16 + 0.12 * aS.w)), a = aS.x * 6.2832 + uT * 0.12 + (aS.w - 0.5) * ph * 1.6, r = ${RAD.toFixed(2)} * (aS.y < 0.55 ? 0.90 + 0.10 * aS.y : 0.25 + 0.7 * aS.w) * (1.0 + 0.12 * ph);
        vec3 q = vec3(cos(a) * r * uS, 0.03 + ph * (0.22 + 0.42 * aS.w) + up * (0.35 + 0.75 * aS.y), sin(a) * r * uS); q.y += uGy + dot(q.xz, uG.xy) * uG.w / (uG.z + 1.0); vec4 mv = modelViewMatrix * vec4(q, 1.0); gl_Position = projectionMatrix * mv;
        vA = smoothstep(0.0, 0.14, ph) * (1.0 - smoothstep(0.35, 1.0, ph)) * smoothstep(0.15, 0.9, uIn) * (0.22 + 0.62 * up) * (1.0 - smoothstep(0.62, 1.0, uOut)); float s = uPx * projectionMatrix[1][1] * (0.0070 + 0.013 * aS.w * aS.w * aS.w) * uS / max(0.1, -mv.z); vA *= min(1.0, s / 2.2); gl_PointSize = max(2.2, s * 2.2);
      }`,
    fragmentShader: /* glsl */`uniform vec3 uC; uniform float uK; varying float vA; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = dot(p, p); if (d > 1.0) discard; float g = exp(-d * 7.0) * 1.5 + 0.22 * (1.0 - d) * (1.0 - d); gl_FragColor = vec4(uC * uK * g * vA, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const dust = new THREE.Points(mg, mm); dust.name = 'clickgo-dust'; dust.renderOrder = 8; mark.add(dust);

  // 贴图：开网页时不抢，晚一点在背景载；还没到以前只有地上的光
  let asked = false;
  function load() {
    if (asked) return; asked = true; const L = new THREE.ImageBitmapLoader(); L.setOptions({ premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...(w.half ? { resizeWidth: 512, resizeHeight: 512, resizeQuality: 'high' } : {}) });
    L.load(new URL('./textures/mark.webp', import.meta.url).href, (b) => { const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; U.tM.value = t; U.uTex.value = 1; if (w.up) w.up(t); }, undefined, () => { asked = false; console.warn('标记的贴图载不到'); });
  }
  setTimeout(load, w.wait ?? 6000);

  // 真正画出来的地面（2026-12-25）：脚踩的高度是算出来的，画出来的路面、石板、地毯会比它高几厘米，标记就被盖住了
  //   → 点下去时把附近的三角形找出来（几毫秒），标记贴在它们上面。只往上贴、最多 9 厘米（再高的是路边石、台阶、东西，不是地面）
  const RG = RMAX + 0.12, BN = 14, CELL = (RG * 2) / BN, bins = Array.from({ length: BN * BN }, () => []), bb = new THREE.Box3(), T = new Float64Array(9); let code = new Uint8Array(0), ox = 0, oz = 0;
  function gather(x, z, y) {
    const x0 = (ox = x - RG), x1 = x + RG, z0 = (oz = z - RG), z1 = z + RG; for (const b of bins) b.length = 0;
    const one = (o) => {
      if (o.isSkinnedMesh || o.isInstancedMesh || o === mark || !o.layers.test(camera.layers)) return; const m = Array.isArray(o.material) ? o.material[0] : o.material, g = o.geometry, P = g.attributes.position, I = g.index;
      if (!m || !P || m.transparent || m.visible === false || !m.colorWrite || !m.depthWrite) return; const iv = P.isInterleavedBufferAttribute, A = iv ? P.data.array : P.array, S = iv ? P.data.stride : P.itemSize, O = iv ? P.offset : 0, J = I ? I.array : null; if (!A || !A.length || (I && !J)) return;
      if (!g.boundingBox) g.computeBoundingBox(); bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld); if (bb.min.x > x1 || bb.max.x < x0 || bb.min.z > z1 || bb.max.z < z0 || bb.min.y > y + 1.1 || bb.max.y < y - 1.1) return;
      const e = o.matrixWorld.elements, n = P.count, q = !P.normalized ? 1 : A instanceof Int16Array ? 1 / 32767 : A instanceof Uint16Array ? 1 / 65535 : A instanceof Int8Array ? 1 / 127 : 1 / 255; if (code.length < n) code = new Uint8Array(n);
      for (let i = 0, k = O; i < n; i++, k += S) { const a = A[k] * q, b = A[k + 1] * q, c = A[k + 2] * q, X = e[0] * a + e[4] * b + e[8] * c + e[12], Z = e[2] * a + e[6] * b + e[10] * c + e[14]; code[i] = (X < x0 ? 1 : X > x1 ? 2 : 0) | (Z < z0 ? 4 : Z > z1 ? 8 : 0); }   // 每个点在这一小块的哪一边：三个点都在同一边外面的三角形马上跳过
      const W = (i, k) => { const p = O + i * S, a = A[p] * q, b = A[p + 1] * q, c = A[p + 2] * q; T[k] = e[0] * a + e[4] * b + e[8] * c + e[12]; T[k + 1] = e[1] * a + e[5] * b + e[9] * c + e[13]; T[k + 2] = e[2] * a + e[6] * b + e[10] * c + e[14]; };
      for (let s = Math.max(0, g.drawRange.start), N = Math.min(J ? I.count : n, s + g.drawRange.count); s + 2 < N; s += 3) {
        const a = J ? J[s] : s, b = J ? J[s + 1] : s + 1, c = J ? J[s + 2] : s + 2; if (code[a] & code[b] & code[c]) continue; W(a, 0); W(b, 3); W(c, 6);
        if (Math.min(T[1], T[4], T[7]) > y + 1.1 || Math.max(T[1], T[4], T[7]) < y - 1.1) continue; const ux = T[3] - T[0], uy = T[4] - T[1], uz = T[5] - T[2], vx = T[6] - T[0], vy = T[7] - T[1], vz = T[8] - T[2], d = ux * vz - uz * vx;
        if (Math.abs(d) < 1e-9 || Math.abs(d) < 0.5 * Math.hypot(uy * vz - uz * vy, d, ux * vy - uy * vx)) continue;   // 太陡的是墙面、石头侧面
        const t = [T[0], T[2], ux, uz, vx, vz, 1 / d, T[1], uy, vy], F = (v, o0) => Math.max(0, Math.min(BN - 1, Math.floor((v - o0) / CELL))), i1 = F(Math.max(T[0], T[3], T[6]), ox), j1 = F(Math.max(T[2], T[5], T[8]), oz); for (let j = F(Math.min(T[2], T[5], T[8]), oz); j <= j1; j++) for (let i = F(Math.min(T[0], T[3], T[6]), ox); i <= i1; i++) bins[j * BN + i].push(t);
      }
    };
    const walk = (o) => { if (!o.visible || o.name === 'hero') return; if (o.isMesh) one(o); for (const c of o.children) walk(c); }; walk(scene);   // 主角身上的剑、鞘不算地面
  }
  const drawn = (a, b, g) => { const i = Math.floor((a - ox) / CELL), j = Math.floor((b - oz) / CELL); let y = g; if (i >= 0 && j >= 0 && i < BN && j < BN) for (const t of bins[j * BN + i]) { const p = a - t[0], q = b - t[1], u = (p * t[5] - q * t[4]) * t[6], v = (q * t[2] - p * t[3]) * t[6]; if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue; const h = t[7] + u * t[8] + v * t[9]; if (h > y && h < g + 0.09) y = h; } return y; };   // g＝脚踩的高度

  // 是不是台阶：先用一圈点量出往哪边上去，再沿着走，看每一级的边在哪（一级超过 4.5 厘米；连着两下算同一级；碰到往下的就停）
  //   前后 0.9 米里有两级以上＝台阶；一级很深的（迷宮區快一米一级）看前后 1.86 米，连着三级、间隔差不多才算。回传架在每一级边上的那个斜面；单独一道路边石不算
  function stair(G, x, z, y) {
    let bx = 0, bz = 0, n = 0; for (const r of [0.3, 0.6, 0.9]) for (let j = 0; j < 16; j++) { const a = (j / 16) * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r, h = G(x + c, z + s) - y; if (Math.abs(h) > 1.3) return null; bx += c * h; bz += s * h; n += r * r / 2; }
    const L = Math.hypot(bx, bz) || 1; if (L / n < 0.12) return null; const ux = bx / L, uz = bz / L, E = []; let last = G(x - ux * 1.89, z - uz * 1.89);
    for (let t = -1.86; t < 1.87; t += 0.03) { const h = G(x + ux * t, z + uz * t), d = h - last, q = E[E.length - 1]; last = h; if (d > 0.045) { if (q && t - q[0] < 0.1) { q[0] = t; q[1] = h - y; } else E.push([t, h - y]); } else if (d < -0.045) { if (t > 0) break; E.length = 0; } }
    let S = E.filter((q) => Math.abs(q[0]) < 0.9); if (S.length < 2) { if (!S.length || E.length < 3) return null; const g = E.slice(1).map((q, i) => q[0] - E[i][0]); if (Math.max(...g) > 1.6 * Math.min(...g)) return null; S = E; }
    const a = S[0], b = S[S.length - 1], k = (b[1] - a[1]) / (b[0] - a[0]); if (k > 1.2) return null; let c = -1e9; for (const q of S) c = Math.max(c, q[1] - k * q[0]); return { ux, uz, k, c: c + 0.015 };
  }
  // 放标记：分三格画面做（找附近的地面 → 里面十圈 → 外面十圈），每格几毫秒；一口气做要 16 毫秒，跟找路挤在同一格画面会顿一下（2026-12-25）。还没做完以前看不见（uIn＝0）
  let mk = { t: 0, end: -1, no: false, st: null, d0: 9 }, job = null;
  function place(x, z, no = false) {
    load(); const rm = w.room(), g0 = rm ? (rm.top ? rm.top(x, z) : rm.y) : w.ground(x, z), p0 = w.pos(); mark.position.set(x, g0, z); job = { x, z, rm, g0, k: 0 };
    U.uC.value.set(no ? 0xa9bfe0 : 0xffd592); U.uDim.value = no ? 0.85 : 0; U.uRoom.value = rm ? 1 : 0; U.uIn.value = 0; mk = { t: 0, end: -1, no, st: null, d0: Math.hypot(p0[0] - x, p0[1] - z) }; mark.visible = true;
  }
  function work() {
    const { x, z, rm, g0 } = job, P = geo.attributes.position.array, h = 0.05; if (job.k++ === 0) { gather(x, z, g0); return; }
    if (job.k === 2) {
      const G = (a, b) => drawn(a, b, rm ? rm.y : w.ground(a, b)), y = G(x, z), st = rm ? null : stair(G, x, z, y), lim = (v) => Math.max(-0.9, Math.min(0.9, v)); mark.position.y = y; mk.st = st;
      job.at = st ? (a, b) => { const g = G(a, b), p = st.c + st.k * ((a - x) * st.ux + (b - z) * st.uz); return lim(Math.max(g - y, Math.min(p, Math.max(g, G(a + st.ux * 0.4, b + st.uz * 0.4), G(a + st.ux * 0.8, b + st.uz * 0.8), G(a + st.ux * 1.2, b + st.uz * 1.2)) - y))); }   // 斜面；上到平台、下到平地以后就贴着平的
        : (a, b) => lim(Math.max(G(a, b), G(a + h, b), G(a - h, b), G(a, b + h), G(a, b - h)) - y);   // 往四周 5 厘米取最高：台阶的角才不会从徽章里戳出来
      P[0] = P[2] = 0; P[1] = job.at(x, z);
    }
    for (let i = job.k === 2 ? 0 : RI / 2; i < (job.k === 2 ? RI / 2 : RI); i++) { const r = RMAX * Math.pow((i + 1) / RI, 1.35); for (let j = 0; j < AN; j++) { const a = (j / AN) * Math.PI * 2, dx = Math.cos(a) * r, dz = Math.sin(a) * r, o = (1 + i * AN + j) * 3; P[o] = dx; P[o + 1] = job.at(x + dx, z + dz); P[o + 2] = dz; } }
    if (job.k === 2) return; const st = mk.st, q = st ? Math.hypot(1, st.k) : 1; job = null;
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); { const n = geo.attributes.normal.array; if (n[1] < 0) for (let i = 0; i < n.length; i++) n[i] = -n[i]; } geo.attributes.normal.needsUpdate = true;
    if (st) { U.uG.value.set(st.ux, st.uz, 1 / q - 1, st.k / q); U.uN.value.set((-st.k * st.ux) / q, 1 / q, (-st.k * st.uz) / q); } else { U.uG.value.set(0, 0, 0, 0); U.uN.value.set(0, 1, 0); } U.uGy.value = st ? st.c : 0;
  }
  const finish = () => { while (job) work(); };   // 检查用：马上做完
  function paint(dt) {
    if (!mark.visible) return; if (job) { if (dt > 0.09) finish(); else work(); if (job) return; } mk.t += dt; if (mk.end >= 0) mk.end += dt; const out = mk.end >= 0 ? Math.min(1, Math.max(0, mk.end - 0.35) / (FADE - 0.35)) : 0; if (out >= 1) { mark.visible = false; return; }
    let near = 0; if (mk.st) { const p = w.pos(); near = 1 - Math.min(1, Math.max(0, (Math.hypot(p[0] - mark.position.x, p[1] - mark.position.z) - 0.3) / Math.max(0.2, Math.min(1.3, mk.d0 * 0.6)))); }   // 台阶上：人快到了就先化掉
    U.uT.value = mk.t; U.uIn.value = Math.min(1, mk.t / 0.55); U.uOut.value = Math.max(out, near); U.uS.value = Math.min(1.9, Math.max(1, camera.position.distanceTo(mark.position) / 16)); U.uK.value = (w.bright ? w.bright() : 1.4) * (mk.no ? 0.6 : 1); U.uPx.value = (w.pixels ? w.pixels() : 1000) * 0.5;
  }
  return { place, paint, done() { if (mk.end < 0) mk.end = 0; }, U, FADE, get stair() { finish(); return !!mk.st; }, get at() { finish(); return mark.visible ? [mark.position.x, mark.position.y, mark.position.z] : null; }, get ready() { return U.uTex.value > 0; } };
}
