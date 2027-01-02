// 主角專用：瀏海和風衣的擺動，布料／皮革／髮絲的近看細節，遠近兩份面數。模型沒有擺動骨就回傳 null，其他角色不受影響
// 用法：const av = Avatar.of(model)；每幀動作寫完後 av.update(dt)；瞬間移動後 av.reset()。wind 可換成該層的風（公尺／秒，世界座標）
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion();
const a0 = V(), a1 = V(), a2 = V(), a3 = V(), a4 = V(), s0 = V(), q0 = Q(), q1 = Q(), q2 = Q();
const STEP = 1 / 60;
export class Avatar {
  static of(model, opt) { let ok = false; model.traverse(o => { if (o.userData.sw) ok = true; }); return ok ? new Avatar(model, opt) : null; }
  static low = false; // 手機檔：建立角色前設成 true，就直接用遠版面數
  constructor(model, { low = Avatar.low } = {}) {
    this.model = model; this.bones = []; this.mesh = {}; this.wind = V(.5, 0, .22); this.air = 1; this.t = Math.random() * 20; this.acc = 0; this.low = low; const by = {};
    model.traverse(o => { by[o.name] = o; if (o.isMesh) this.mesh[o.name] = o; });
    const bind = o => { const p = V(); for (let n = o; n && n.name !== 'Human' && n !== model; n = n.parent) p.add(n.position); return p; };
    model.traverse(o => { const d = o.userData.sw; if (!d) return; const tail = V().fromArray(d.t), A = by[d.a], p = bind(o), pa = bind(A); this.bones.push({ o, A, tail, len: tail.length(), off: p.clone().add(tail).sub(pa), n: V().fromArray(d.n), slack: d.s, k: d.k, d: d.d, g: d.g, la: d.l || 1.25, cur: V(), prev: V(), R: Q(), J: V(), par: null }); });
    for (const b of this.bones) b.par = this.bones.find(e => e.o === b.o.parent) || null; this.fresh = true;
    this.shared = !!by.Human?.userData.shared; // 計畫共用的主角：只有一套大衣，材質照原檔
    this.cape = !this.mesh.Scout && !this.shared; // 短披肩的主角：沒有第二套衣服，劍背在披肩外面
    if (this.mesh.Scout || this.shared) {
      this.hip = by.Hips;
      this.legs = ['L','R'].map(s => ({ foot: by['Foot'+s], knee: by['LowerLeg'+s], swing: 0 }));
      this.hem = this.bones.filter(b => b.A === this.hip && !b.par);
      this.shortBones = this.bones.filter(b => b.A !== this.hip);
    }
    if (this.shared) { this.outfit = 'coat'; this.active = this.bones; const m = this.mesh.Body.material = this.mesh.Body.material.clone(); m.side = THREE.DoubleSide; } else { dress(this.mesh, this); this.wear('coat'); }
  }
  sheath(group) {
    this.back = group;
    group.visible = this.shared || this.outfit !== 'coat';
  }
  wear(name) {
    const { Trim, Scout } = this.mesh;
    if (!Trim || !Scout) return;
    const outfit = name === 'scout' ? 'scout' : 'coat';
    if (this.outfit === outfit) return;
    this.outfit = outfit;
    Scout.visible = outfit === 'scout';
    Trim.visible = !Scout.visible;
    if (this.back) this.back.visible = Scout.visible;
    this.active = Scout.visible ? this.shortBones : this.bones;
    this.reset();
  }
  reset() { this.fresh = true; }
  // 腳往後踢時抬起同側外衣。量測骨架在骨盆座標中的夾角，回落慢些，讓布料跟著步伐展開。
  lift(dt, sc) {
    const inv = q0.copy(this.hem[0].AQ).invert();
    const origin = s0.setFromMatrixPosition(this.hip.matrixWorld);
    for (const leg of this.legs) {
      const heel = a0.setFromMatrixPosition(leg.foot.matrixWorld).sub(origin).applyQuaternion(inv);
      const knee = a1.setFromMatrixPosition(leg.knee.matrixWorld).sub(origin).applyQuaternion(inv);
      const angle = Math.max(0, Math.atan2(-heel.z - .055*sc, Math.max(.05*sc,-heel.y)), Math.atan2(-knee.z, Math.max(.05*sc,-knee.y)));
      // 腿的碰撞下限保留空間，抬起快、回落慢。阻尼以實際秒數計算。
      const goal = Math.min(angle*1.08, 1.04);
      const gain = 1 - Math.exp(-dt*(goal>leg.swing ? 32 : 7.6));
      leg.swing = this.fresh ? goal : Math.max(goal-.09, leg.swing + (goal-leg.swing)*gain);
    }
    for (const b of this.hem) {
      const side = b.n.x > 0 ? 0 : 1;
      const back = Math.max(0,-b.n.z);
      const lift = Math.max(this.legs[side].swing, this.legs[1-side].swing*back*.91);
      const a = lift*(.61+.36*back)*.5;
      b.o.quaternion.premultiply(q1.set(Math.sin(a),0,0,Math.cos(a)));
    }
  }
  update(dt) {
    this.model.updateWorldMatrix(true, true); const sc = this.model.matrixWorld.getMaxScaleOnAxis(); let n = 1; this.t += dt; if (this.fresh) this.acc = 0; else { this.acc += Math.min(dt, .1); n = Math.floor(this.acc / STEP); this.acc -= n * STEP; n = Math.min(n, 4); }
    const w = this.wind, t = this.t;
    for (let it = 0; it < Math.max(1, n); it++) for (const b of this.active || this.bones) {
      const M = b.A.matrixWorld; if (it === 0) { M.decompose(a4, b.AQ || (b.AQ = Q()), a3); } const PQ = b.par ? b.par.R : b.AQ;
      if (b.par) b.J.copy(b.o.position).multiplyScalar(sc).applyQuaternion(PQ).add(b.par.J); else b.J.copy(b.o.position).applyMatrix4(b.o.parent.matrixWorld);
      const rd = a0.copy(b.tail).multiplyScalar(sc).applyQuaternion(PQ), L = b.len * sc, rest = a1.copy(b.J).add(rd);
      if (this.fresh || b.cur.distanceToSquared(rest) > 1.4) { b.cur.copy(rest); b.prev.copy(rest); }
      if (n) {
        const gust = (.55 + .45 * Math.sin(t * 1.3 + b.J.x * .4)) * (.7 + .3 * Math.sin(t * 3.7 + b.off.y * 9 + b.off.x * 5)) * this.air; const v = a2.copy(b.cur).sub(b.prev).multiplyScalar(1 - b.d); b.prev.copy(b.cur); b.cur.add(v).addScaledVector(a3.copy(rest).sub(b.cur), b.k);
        b.cur.y -= b.g * STEP * .06; const f = STEP * .05 * b.g * 1.7; b.cur.x += w.x * gust * f; b.cur.z += w.z * gust * f;
      }
      // 不能穿進身體：綁定姿勢時的位置再往裡一點點就擋住
      const N = a2.copy(b.n).applyQuaternion(b.AQ), lim = a3.copy(b.off).applyMatrix4(M), dp = a4.copy(b.cur).sub(lim).dot(N); if (dp < -b.slack * sc) b.cur.addScaledVector(N, -b.slack * sc - dp);
      const dir = a2.copy(b.cur).sub(b.J).normalize(); rd.divideScalar(L); const c = dir.dot(rd); if (c < Math.cos(b.la)) { s0.crossVectors(rd, dir); if (s0.lengthSq() < 1e-6) s0.set(1, 0, 0); dir.copy(rd).applyQuaternion(q0.setFromAxisAngle(s0.normalize(), b.la)); }
      b.cur.copy(b.J).addScaledVector(dir, L); b.R.copy(q1.setFromUnitVectors(rd, dir)).multiply(PQ);
    }
    for (const b of this.active || this.bones) b.o.quaternion.copy(q2.copy(b.par ? b.par.R : b.AQ).invert()).multiply(b.R);
    if (this.outfit === "coat") this.lift(dt, sc);
    this.fresh = false;
  }
}
// 近看紋理：R 布料經緯、G 皮革顆粒、B 髮絲，用綁定姿勢的位置貼，走遠自己淡掉
let grainTex = null;
function grain() {
  if (grainTex) return grainTex; const S = 128, d = new Uint8Array(S * S * 4), H = (x, y) => { x = (x % S + S) % S; y = (y % S + S) % S; let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967295; };
  const cell = 9, pts = []; for (let i = 0; i < 196; i++) pts.push([H(i, 7) * S, H(i, 91) * S]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, u = x / 8, v = y / 8, ov = (Math.floor(u) + Math.floor(v)) % 2, a = Math.abs(Math.sin(u * Math.PI)), b = Math.abs(Math.sin(v * Math.PI)); const w = (ov ? a * (.55 + .45 * b) : b * (.55 + .45 * a)) * (.86 + .14 * H(x, y));
    let m1 = 99, m2 = 99; for (const [px, py] of pts) { let dx = Math.abs(x - px), dy = Math.abs(y - py); if (dx > S / 2) dx = S - dx; if (dy > S / 2) dy = S - dy; const q = dx * dx + dy * dy; if (q < m1) { m2 = m1; m1 = q; } else if (q < m2) m2 = q; } const l = Math.min(1, (Math.sqrt(m2) - Math.sqrt(m1)) / (cell * .42));
    d[o] = w * 255; d[o + 1] = (.25 + .75 * Math.sqrt(l)) * (.94 + .06 * H(x + 3, y)) * 255; d[o + 2] = H(x, 0) * 160 + H(x >> 1, 5) * 95; d[o + 3] = 255;
  }
  const t = grainTex = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const BUMP = `vec3 avBump(vec3 at,vec3 n,float h){ vec3 sx=dFdx(at),sy=dFdy(at),r1=cross(sy,n),r2=cross(n,sx); float det=dot(sx,r1); return normalize(abs(det)*n-sign(det)*(dFdx(h)*r1+dFdy(h)*r2)+1e-9*n); }
  vec3 avTri(sampler2D t,vec3 p,vec3 n){ vec3 w=pow(abs(n),vec3(6.)); w/=w.x+w.y+w.z; return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z; }`;
function dress(M, av) {
  const tex = { value: grain() };
  // 遠近兩份面數接在同一個索引裡：前 hi 個是近版，後 lo 個是遠版。影子一律用遠版
  for (const o of Object.values(M)) { const { hi, lo } = o.userData; if (!hi) continue; const g = o.geometry, near = () => av.low ? g.setDrawRange(hi, lo) : g.setDrawRange(0, hi), far = () => g.setDrawRange(hi, lo); near(); if (o.name !== 'Hair') { o.onBeforeShadow = far; o.onAfterShadow = near; } }
  if (M.Face) M.Face.castShadow = false;
  // 頭髮的影子往光的反方向退 1.4 公分，髮束之間才不會互相投出鋸齒
  if (M.Hair) { const q = M.Hair.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); q.customProgramCacheKey = () => 'avHairDepth'; q.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('vHighPrecisionZW = gl_Position.zw;', 'gl_Position.z-=projectionMatrix[2][2]*.014; vHighPrecisionZW = gl_Position.zw;'); }; }
  const scale = o => { const e = o.skeleton.boneInverses[0].elements; return Math.hypot(e[0], e[1], e[2]); };
  const VERT = (s, o) => { s.uniforms.avK = { value: scale(o) }; s.uniforms.avT = tex; s.vertexShader = 'uniform float avK; varying vec3 avP,avN; varying vec2 avUv;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\navP=position*avK; avN=normal; avUv=uv;'); s.fragmentShader = 'varying vec3 avP,avN; varying vec2 avUv; uniform sampler2D avT;\n' + BUMP + '\n' + s.fragmentShader; };
  // 布料邊緣有一層細毛，逆光和暗處會勾出輪廓
  // 暖色燈火照在黑色上會變咖啡色：黑布、黑皮、暗鋼的受光收掉大半彩度，再往冷色偏一點
  const NOIR = `{ float dk=(avCloth+avLea+metalnessFactor*.7)*(1.-smoothstep(.10,.30,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)))); vec3 lw=vec3(.30,.58,.12),cool=vec3(.80,.97,1.30); reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,dot(reflectedLight.directDiffuse,lw)*cool,.86*dk); reflectedLight.directSpecular=mix(reflectedLight.directSpecular,dot(reflectedLight.directSpecular,lw)*cool,.72*dk); reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,dot(reflectedLight.indirectDiffuse,lw)*vec3(.92,.99,1.14),.78*dk); }`;
  const FUZZ = NOIR + `{ float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.2); vec3 amb=irradiance;\n#ifdef USE_ENVMAP\namb+=iblIrradiance;\n#endif\nreflectedLight.indirectDiffuse+=amb*RECIPROCAL_PI*fr*(avCloth*vec3(.075,.082,.10)+avLea*vec3(.030,.032,.038)); }`;
  if (M.Body) { const m = M.Body.material = M.Body.material.clone(); m.side = THREE.DoubleSide; m.customProgramCacheKey = () => 'avBody'; m.onBeforeCompile = s => { VERT(s, M.Body);
    s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
      float avCloth=smoothstep(.70,.84,roughnessFactor)*(1.-metalnessFactor),avLea=(1.-avCloth)*(1.-metalnessFactor); vec3 avG=avTri(avT,avP*vec3(40.),normalize(avN)); float avH=mix(avG.g,avG.r,avCloth)-.62; diffuseColor.rgb*=1.+avH*(avCloth*.40+avLea*.20); roughnessFactor=clamp(roughnessFactor-avH*avLea*.22,.08,1.);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=avBump(-vViewPosition,normal,avH*(avCloth*.00030+avLea*.00012));').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + FUZZ); }; }
  // 配件與皮膚：顏色在頂點，uv 存粗糙度／金屬度，頂點 alpha 0.5 是皮膚
  for (const part of [M.Trim, M.Scout]) if (part) { const m = part.material = part.material.clone(); m.vertexColors = true; m.side = THREE.DoubleSide; m.customProgramCacheKey = () => 'avTrim'; m.onBeforeCompile = s => { VERT(s, part);
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'float avSkin=1.-smoothstep(.6,.9,vColor.a); diffuseColor.rgb*=vColor.rgb;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=avUv.x;')
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor=avUv.y*(1.-avSkin); float avCloth=smoothstep(.70,.84,roughnessFactor)*(1.-metalnessFactor)*(1.-avSkin),avLea=(1.-avCloth)*(1.-metalnessFactor)*(1.-avSkin); vec3 avG=avTri(avT,avP*vec3(40.),normalize(avN)); float avH=(mix(avG.g,avG.r,avCloth)-.62)*(1.-avSkin); diffuseColor.rgb*=1.+avH*(avCloth*.40+avLea*.20); roughnessFactor=clamp(roughnessFactor-avH*avLea*.22,.08,1.);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=avBump(-vViewPosition,normal,avH*(avCloth*.00030+avLea*.00012));').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + FUZZ + `
      #if NUM_DIR_LIGHTS > 0
      { float wr=dot(normal,directionalLights[0].direction); reflectedLight.directDiffuse+=directionalLights[0].color*diffuseColor.rgb*RECIPROCAL_PI*vec3(.075,.030,.022)*smoothstep(-.5,.08,wr)*(1.-smoothstep(.05,.5,wr))*avSkin; }
      #endif
      reflectedLight.indirectDiffuse*=mix(vec3(1.),vec3(1.10,1.02,1.),avSkin);`); }; }
  if (M.Hair) hairLook(M.Hair);
}
// 髮絲：整顆頭一道柔和的反光環，加細絲紋和逆光透亮。單獨匯出，沒有擺動骨的角色也能用
let strand = null;
function strands() {
  if (strand) return strand; const S = 256, d = new Uint8Array(S * S * 4), R = (() => { let s = 77; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const lay = (n, amp) => { const k = Array.from({ length: n }, () => R()), a = new Float32Array(S); for (let x = 0; x < S; x++) { const q = x / S * n, i = Math.floor(q), t = q - i, u = t * t * (3 - 2 * t); a[x] = (k[i % n] * (1 - u) + k[(i + 1) % n] * u - .5) * amp; } return a; };
  const L = [lay(14, .9), lay(37, .8), lay(96, .6)], M = [lay(9, 1), lay(23, 1)], f = Array.from({ length: S }, () => [R() * 6.28, 1 + Math.floor(R() * 3)]);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const o = (y * S + x) * 4, sh = Math.round(3 * Math.sin(y / S * 6.283) + 2 * Math.sin(y / S * 12.566 + 1)), X = (x + sh + S) % S, w = .75 + .25 * Math.sin(y / S * 6.283 * f[X][1] + f[X][0]); const v = .5 + (L[0][X] * .34 + L[1][X] * .36 + L[2][X] * .42) * w; d[o] = Math.max(0, Math.min(255, v * 255)); d[o + 1] = Math.max(0, Math.min(255, (.5 + (M[0][X] * .6 + M[1][X] * .4)) * 255)); d[o + 2] = 0; d[o + 3] = 255; }
  const t = strand = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export function hairLook(o) {
  const g = o.geometry, P = g.attributes.position, U = g.attributes.uv, I = g.index, n = P.count, T = new Float32Array(n * 3), hi = o.userData.hi || I.count, K = g.attributes.color;
  // 深色頭髮：反光收斂一點，燈火旁不要整片變橘
  let lum = 0; if (K) for (let i = 0; i < n; i++) lum += Math.max(K.getX(i), K.getY(i), K.getZ(i)) / n; else lum = 1; const dark = { value: Math.max(0, Math.min(1, (.12 - lum) / .07)) };
  // 每個頂點的髮絲方向：由 uv 沿長度的變化推出來
  for (let t = 0; t < hi; t += 3) { const i = I.getX(t), j = I.getX(t + 1), k = I.getX(t + 2), u1 = U.getX(j) - U.getX(i), v1 = U.getY(j) - U.getY(i), u2 = U.getX(k) - U.getX(i), v2 = U.getY(k) - U.getY(i), dt = u1 * v2 - u2 * v1; if (Math.abs(dt) < 1e-9) continue; const e = [P.getX, P.getY, P.getZ].map(f => { const p = f.call(P, i); return ((f.call(P, k) - p) * u1 - (f.call(P, j) - p) * u2) / dt; }), l = Math.hypot(...e) || 1; for (const v of [i, j, k]) for (let q = 0; q < 3; q++) T[v * 3 + q] += e[q] / l; }
  for (let i = 0; i < n; i++) { const l = Math.hypot(T[i * 3], T[i * 3 + 1], T[i * 3 + 2]) || 1; for (let q = 0; q < 3; q++) T[i * 3 + q] /= l; } g.setAttribute('avTan', new THREE.BufferAttribute(T, 3));
  const m = o.material = o.material.clone(), tex = { value: strands() }; m.vertexColors = true; m.side = THREE.DoubleSide; m.roughness = .60 + .12 * dark.value; m.metalness = 0; m.customProgramCacheKey = () => 'avHair3'; m.onBeforeCompile = s => {
    s.uniforms.avT = tex; s.uniforms.avDk = dark; s.vertexShader = 'attribute vec3 avTan; varying vec3 avTv; varying vec2 avUv;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\navUv=uv;').replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\navTv=avTan;\n#ifdef USE_SKINNING\navTv=(skinMatrix*vec4(avTv,0.)).xyz;\n#endif\navTv=normalMatrix*avTv;');
    s.fragmentShader = 'varying vec3 avTv; varying vec2 avUv; uniform sampler2D avT; uniform float avDk;\n' + s.fragmentShader.replace('#include <color_fragment>', `float avIs=smoothstep(.3,.7,vColor.a); vec2 avS=texture2D(avT,vec2(avUv.x*.42,avUv.y*.30)).rg; float avL=(avS.r-.5)*avIs,avB=(avS.g-.5)*avIs; diffuseColor.rgb*=vColor.rgb*(1.+avL*.95+avB*.24);`)
      // 髮絲一律用朝外的法線，背面也是，這樣翻起來的髮尾不會突然變黑
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize(vNormal); if(dot(normal,normalize(vViewPosition))<-.35) normal=-normal; nonPerturbedNormal=normal;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 T=-normalize(avTv+1e-6),Vd=normalize(vViewPosition);
        #if NUM_DIR_LIGHTS > 0
        vec3 Ld=directionalLights[0].direction,Hh=normalize(Ld+Vd),lc=directLight.color*avIs; float nl=smoothstep(-.10,.55,dot(normal,Ld)); vec3 t1=normalize(T+normal*(-.12+avL*.42)),t2=normalize(T+normal*(.14+avL*.5)); float d1=dot(t1,Hh),d2=dot(t2,Hh),h1=pow(max(0.,1.-d1*d1),64.),h2=pow(max(0.,1.-d2*d2),14.);
        reflectedLight.directSpecular+=lc*nl*(h1*vec3(.075)*(1.-.62*avDk)*(1.+avL*1.4)+h2*diffuseColor.rgb*.20); reflectedLight.directDiffuse+=lc*diffuseColor.rgb*pow(saturate(dot(-Ld,Vd)*.5+.5),5.)*.32;
        #endif
        vec3 t3=normalize(T+normal*(.05+avL*.4)); float up=dot(t3,normalize(Vd+vec3(0.,.9,0.))); reflectedLight.indirectSpecular+=reflectedLight.indirectDiffuse*pow(max(0.,1.-up*up),24.)*.34*avIs; float fr=pow(1.-saturate(dot(normal,Vd)),3.); reflectedLight.indirectDiffuse*=1.+fr*.35*avIs;
        if(avDk>0.){ vec3 am=reflectedLight.indirectDiffuse/max(diffuseColor.rgb,vec3(.004)); float bd=pow(max(0.,1.-up*up),9.); reflectedLight.indirectSpecular+=am*vec3(.92,.99,1.12)*avDk*avIs*(1.+avL*1.6)*(bd*.030+fr*.022); vec3 lw=vec3(.30,.58,.12),cool=vec3(.86,.98,1.20); reflectedLight.directDiffuse=mix(reflectedLight.directDiffuse,dot(reflectedLight.directDiffuse,lw)*cool,.78*avDk); reflectedLight.directSpecular=mix(reflectedLight.directSpecular,dot(reflectedLight.directSpecular,lw)*cool,.70*avDk); reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,dot(reflectedLight.indirectDiffuse,lw)*vec3(.92,.99,1.14),.85*avDk); } }`); };
}
