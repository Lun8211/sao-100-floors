// ai_assisted: true · human_reviewed: true
// Light, fire, sea and weather of the hall, and the three looks it goes through.
import * as THREE from 'three';
import { createFrame, FIRES } from './frame.js';
import { createHall, hallStone, SIZE } from './hall.js';
import { Bag, box, drum } from './mason.js';
import { detailMap } from './skin.js';
import { createSpray, DROP, EMBER, FLAME, MIST } from './spray.js';

const { sin, cos, PI, max, min } = Math, TAU = PI * 2, rnd = (a = 1, b = 0) => b + Math.random() * (a - b);
/** The three acts: air, light and water. */
const LOOKS = {
  1: { haze: [0.016, 0.022, 0.028], thick: 0.0062, sun: [1, 0.85, 0.64], beam: 0.32, power: 15.5, hemi: 0.49, rim: 2.05, rimCol: 0x85c1eb, tone: [1.03, 1, 0.97], swell: 0.35, foam: 0, exposure: 1.32 },
  2: { haze: [0.02, 0.034, 0.042], thick: 0.008, sun: [0.78, 0.88, 0.94], beam: 0.33, power: 13, hemi: 0.54, rim: 2.8, rimCol: 0x9fd4ee, tone: [0.96, 1, 1.05], swell: 1, foam: 0.35, exposure: 1.34 },
  3: { haze: [0.012, 0.026, 0.034], thick: 0.0075, sun: [0.7, 0.88, 1], beam: 0.31, power: 14, hemi: 0.46, rim: 2.25, rimCol: 0x5fc3d8, tone: [0.93, 1.01, 1.06], swell: 1.15, foam: 0.5, exposure: 1.4 }
};

function fallCloth(uniforms) {
  return new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: 'varying vec2 q; varying vec3 at; uniform float uTime; uniform vec2 uFlows; attribute vec3 aMeta; varying vec3 vMeta; void main(){ float fl = mix(uFlows.x, uFlows.y, aMeta.z); q = uv; vMeta = vec3(aMeta.x, aMeta.y, fl); if (fl <= .01) { gl_Position = vec4(0., 0., 2., 1.); at = vec3(0.); return; } vec3 p = position; float s = aMeta.x; p += normal * (sin(uv.y * 9. - uTime * 7. + s * 9.) * .12 + sin(uv.x * 14. + uTime * 3. + s) * .1) * smoothstep(0., .4, uv.y); at = (modelMatrix * vec4(p, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); }',
    fragmentShader: `uniform float uTime; uniform vec3 uLight; varying vec2 q; varying vec3 at; varying vec3 vMeta;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float fl = vMeta.z; if (fl <= .01) discard; float s = vMeta.x, v = q.y, w = q.x * vMeta.y, t = uTime; // strands of water, tearing apart as they fall
        float a = n2(vec2(w * 7. + s * 31., v * 3. - t * 1.7)), b = n2(vec2(w * 19. + s * 17., v * 6.5 - t * 2.6)), c = n2(vec2(w * 1.6 + s * 7., v * 1.1 - t * .7)), d = n2(vec2(w * 41., v * 16. - t * 4.4));
        float body = a * .42 + b * .3 + c * .4 + d * .16 - .14, torn = mix(.3, .52, v), side = smoothstep(0., .3, q.x + (c - .5) * .34) * (1. - smoothstep(.7, 1., q.x + (a - .5) * .34));
        float k = smoothstep(torn - .16, torn + .24, body) * side * uFlow; vec3 col = mix(vec3(.05, .085, .095), vec3(.42, .5, .53), smoothstep(.42, .82, body + d * .1)) * uLight * 1.1;
        gl_FragColor = vec4(col, k * mix(.8, .62, v) * (1. - smoothstep(.9, 1., v))); }` });
}

export function createStage({ renderer, scene, camera, mode = 'balanced', lite = false }) {
  const detail = detailMap(lite ? 256 : 512), fx = new THREE.Scene(), spray = createSpray({ max: lite ? 2200 : 6000 });
  const sun = new THREE.SpotLight(0xffffff, 26, 0, 0.19, 0.34, 0); sun.castShadow = true; sun.shadow.mapSize.setScalar(lite ? 1024 : 2048); sun.shadow.camera.near = 40; sun.shadow.camera.far = 135; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; scene.add(sun, sun.target);
  const frame = createFrame(renderer, camera, sun, detail, mode), F = frame.u, uniforms = { uDetail: { value: detail }, uTime: F.time, uWater: F.water, uHallY: { value: 0 } };
  const hall = createHall({ uniforms, lite }); scene.add(hall.group); fx.add(spray.mesh);
  const hemi = new THREE.HemisphereLight(0xa9c8d8, 0x2a2117, 0.4), rim = new THREE.DirectionalLight(0x86b6d6, 1.2); rim.position.set(-7, 15, -34); scene.add(hemi, rim);
  scene.fog = null; scene.background = new THREE.Color(0.02, 0.025, 0.03);
  // Outside: a storm over the open sea, seen through the lancets, the broken gate and the eye of the vault
  const sky = new THREE.Mesh(new THREE.SphereGeometry(88, 40, 24), new THREE.ShaderMaterial({ uniforms: { uTime: F.time, uStorm: { value: 0 } }, side: THREE.BackSide, toneMapped: false,
    vertexShader: 'varying vec3 d; void main(){ d = position / 88.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime, uStorm; varying vec3 d; float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      float cloud(vec2 p){ return n2(p) * .5 + n2(p * 2.1 + 5.) * .27 + n2(p * 4.6 + 9.) * .15 + n2(p * 9.7) * .08; }
      void main(){ float h = d.y - .015, a = atan(d.x, d.z); vec3 c;
        if (h > 0.) { vec2 p = d.xz / (h + .16) * 1.15 + uTime * vec2(.02, .008); float k = cloud(p), deep = cloud(p * .55 + 7.); c = mix(vec3(.09, .13, .165), vec3(.72, .8, .82), smoothstep(.34, .72, k * .7 + deep * .4)); c = mix(c, vec3(.95, .88, .72), exp(-h * 16.) * .5 * smoothstep(.35, .7, deep)); c *= .55 + 1.5 * smoothstep(.3, 1., h); }
        else { float y = -.05 / (h - .004), w = n2(vec2(a * 60. * y * .05 + 3., y * 3. + uTime * .5)) * .6 + n2(vec2(a * 190., y * 9. - uTime * .8)) * .4; c = mix(vec3(.02, .045, .055), vec3(.34, .42, .44), smoothstep(.55, .86, w) * .8); }
        gl_FragColor = vec4(c * mix(1.15, .7, uStorm), 1.); }` })); sky.position.y = 4; sky.frustumCulled = false; hall.group.add(sky);

  // What shines on wet stone: a dark hall with one bright hole in it
  { const s = new THREE.Scene(), add = (g, c, x, y, z) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(...c), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    s.add(new THREE.Mesh(new THREE.SphereGeometry(40, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.05, 0.06, 0.068), side: THREE.BackSide }))); add(new THREE.CircleGeometry(8, 20), [16, 17, 17], 0, 34, 3);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; add(new THREE.PlaneGeometry(2, 9), [1.3, 1.6, 1.8], sin(a) * 34, 6, cos(a) * 34); if (i % 2) add(new THREE.CircleGeometry(1.6, 8), [9, 4, 1.2], sin(a + 0.26) * 30, 5, cos(a + 0.26) * 30); }
    const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(s, 0.02); scene.environment = rt.texture; scene.environmentIntensity = 1; p.dispose(); s.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }

  // Fire baskets on every second column
  const irons = new Bag(), fires = []; hall.columns.forEach((c, i) => { if (i % 2) return; const l = Math.hypot(c.x, c.z), nx = -c.x / l, nz = -c.z / l, x = c.x + nx * 2.75, z = c.z + nz * 2.75; irons.solid(drum(x, z, 0.32, 4.2, 4.75, 8, { top: 0.72, kind: 0.66 })); irons.solid(drum(x, z, 0.78, 4.75, 4.87, 8, { kind: 0.66 })); irons.solid(box(x - nx * 0.9, 4.3, z - nz * 0.9, 0.09, 0.09, 0.95, Math.atan2(nx, nz), { kind: 0.66 }));
    const light = fires.length < (lite ? 2 : 4) ? new THREE.PointLight(0xff8a3a, 0, 46, 1.7) : null; if (light) { light.position.set(x + nx * 0.4, 5.9, z + nz * 0.4); hall.group.add(light); } fires.push({ c, x, y: 5.3, z, light, on: 1, seed: i * 1.7, lap: 0 }); });
  const iron = new THREE.Mesh(irons.geometry(), hallStone(uniforms, { blocks: 0 })); hall.group.add(iron);

  // The sea: a torrent through the gate, later a ring of falls into the well — merged into 1 BufferGeometry + 1 ShaderMaterial
  const flow = { uTime: F.time, tDetail: { value: detail }, uLight: spray.u.uLight };
  const seaP = [], seaUv = [], seaN = [], seaMeta = [], seaIdx = [];
  const addCloth = (rows, seed, group) => {
    const base = seaP.length / 3, h = rows.length, w = rows[0].length, wide = Math.hypot(...rows[0][0].map((v, i) => v - rows[0][w - 1][i])) / 4;
    rows.forEach((r, y) => r.forEach((q, x) => { seaP.push(...q); seaUv.push(x / (w - 1), y / (h - 1)); seaN.push(0, 0.3, 1); seaMeta.push(seed, wide, group); }));
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const a = base + y * w + x; seaIdx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
  };
  for (const k of [0, 1]) addCloth(Array.from({ length: 14 }, (_, i) => { const t = i / 13, z = -(SIZE.wall + 6) + t * 27, y = (k ? 7.4 : 5.2) * (1 - t ** (k ? 1.5 : 2.1)) + 0.3; return Array.from({ length: 9 }, (_, j) => { const x = (j / 8 - 0.5) * 2; return [x * (8.6 + t * 7.5), max(0.2, y * (1 - 0.35 * x * x) + 0.3 * sin(j * 2 + i)), z + (1 - x * x) * t * 5]; }); }), k * 3.1, 0);
  const fallAngles = [];
  for (let i = 0; i < (lite ? 7 : 13); i++) { const a = i / (lite ? 7 : 13) * TAU + 0.35 * sin(i * 5), w = 0.05 + 0.05 * (1 + sin(i * 3.7)); addCloth(Array.from({ length: 10 }, (_, y) => { const t = y / 9; return Array.from({ length: 5 }, (_, x) => { const b = a + (x / 4 - 0.5) * 2 * w * (1 + t * 0.25), r = SIZE.well + 0.4 - 1.9 * t ** 0.55; return [sin(b) * r, 0.05 - t * (SIZE.deep - 0.2), cos(b) * r]; }); }), i * 1.3, 1); fallAngles.push(a); }
  const seaGeo = new THREE.BufferGeometry();
  seaGeo.setAttribute('position', new THREE.Float32BufferAttribute(seaP, 3));
  seaGeo.setAttribute('uv', new THREE.Float32BufferAttribute(seaUv, 2));
  seaGeo.setAttribute('normal', new THREE.Float32BufferAttribute(seaN, 3));
  seaGeo.setAttribute('aMeta', new THREE.Float32BufferAttribute(seaMeta, 3));
  seaGeo.setIndex(seaIdx);
  const seaFlows = new THREE.Vector2(0, 0), seaWant = { torrent: 0, falls: 0 };
  const seaMat = fallCloth({ ...flow, uFlows: { value: seaFlows } });
  const sea = new THREE.Mesh(seaGeo, seaMat); sea.frustumCulled = false; sea.renderOrder = 2; sea.visible = false; fx.add(sea);

  // A wall of water: a curling sheet that runs across the hall
  const waveMat = new THREE.ShaderMaterial({ uniforms: { ...flow, uHazeCol: F.haze }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    vertexShader: `uniform float uTime; varying vec2 q; varying vec3 vN, at; varying float up;
      vec3 shape(float x, float t, float h){ float a = t * 3.9 - .35, curl = smoothstep(.55, 1., t); vec3 p; p.y = h * (1. - cos(min(a, 3.14159))) * .5 - h * .42 * curl * curl; p.z = h * (-1.15 + t * 1.15 + curl * .62); p.x = x; return p; }
      void main(){ q = uv; float side = 1. - pow(abs(uv.x * 2. - 1.), 3.), wob = .8 + .13 * sin(uv.x * 31. + uTime * 2.6) * sin(uv.x * 13. - uTime * 1.7) + .1 * sin(uv.x * 71. - uTime * 4.); mat4 m = modelMatrix; float h = length(m[1].xyz) * side * wob; vec3 p = shape(position.x, uv.y, max(.02, h)), d = shape(position.x, uv.y + .02, max(.02, h)) - p; up = uv.y; vN = normalize(vec3(0., d.z, -d.y)); vec3 ax = normalize(m[0].xyz), az = normalize(m[2].xyz); at = m[3].xyz + ax * p.x * length(m[0].xyz) + vec3(0., p.y, 0.) + az * p.z; vN = normalize(ax * vN.x + vec3(0., vN.y, 0.) + az * vN.z); gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); }`,
    fragmentShader: `uniform float uTime; uniform sampler2D tDetail; uniform vec3 uLight, uHazeCol; varying vec2 q; varying vec3 vN, at; varying float up;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main(){ vec3 v = normalize(cameraPosition - at), n = normalize(vN); float x = at.x * .8 + at.z * .55, y = up * 5.; vec2 e = vec2(.09, 0.); vec2 p = vec2(x * .9, y - uTime * 2.4);
        float a = n2(p) * .6 + n2(p * 2.7 + 3.) * .4, ax = n2(p + e.xy) * .6 + n2((p + e.xy) * 2.7 + 3.) * .4, ay = n2(p + e.yx) * .6 + n2((p + e.yx) * 2.7 + 3.) * .4; if (dot(n, v) < 0.) n = -n; n = normalize(n + vec3(a - ax, a - ay, (a - ax) * .6) * 3.2);
        float f = .03 + .97 * pow(1. - max(0., dot(n, v)), 5.), thin = smoothstep(.45, .95, up); vec3 body = mix(vec3(.004, .016, .018), vec3(.02, .115, .11), thin * (.5 + a)) * (1. + uLight); vec3 c = mix(body, uHazeCol * 6. + uLight * .32, f * .8);
        float vein = n2(vec2(x * 2.6, y * 1.3 - uTime * 3.1)) * .6 + n2(vec2(x * 7., y * 3.4 - uTime * 5.)) * .4, foam = smoothstep(.62, .82, vein + up * .3 - .06) * .75; foam = max(foam, smoothstep(.74, .95, up + (vein - .5) * .42)); foam = max(foam, smoothstep(.2, .0, up + (vein - .5) * .22)); c = mix(c, uLight * (.62 + .6 * vein), foam * .92);
        float side = smoothstep(0., .1, q.x + (vein - .5) * .08) * smoothstep(1., .9, q.x + (vein - .5) * .08); gl_FragColor = vec4(c, side * mix(.95, .85, foam) * smoothstep(1.02, .93, up + (1. - vein) * .1)); }` });
  const waveGeo = new THREE.PlaneGeometry(1, 1, lite ? 24 : 60, lite ? 14 : 26);
  const makeWave = (x, z, dx, dz, half = 14, high = 3.7) => {
    const m = new THREE.Mesh(waveGeo, waveMat); m.frustumCulled = false; m.renderOrder = 3; m.rotation.y = Math.atan2(dx, dz); fx.add(m); const w = { x, z, dx, dz, half, t: 0, life: 2.6, hit: false, vx: dx * 17, vz: dz * 17, step(dt) {
      w.t += dt; w.x += w.vx * dt; w.z += w.vz * dt; const rise = Math.min(1, w.t / 0.45) ** 0.6 * Math.min(1, Math.max(0, w.life - w.t) / 0.5); m.position.set(w.x, F.water.value - 0.1, w.z); m.scale.set(half * 2, Math.max(0.05, high * rise), 1);
      const a = { x: w.x - dz * half, y: high * rise * 0.95, z: w.z + dx * half }, b = { x: w.x + dz * half, y: a.y, z: w.z - dx * half }; spray.line(DROP, a, b, lite ? 5 : 16, 4, 3, 1, 0.075); spray.line(MIST, a, b, lite ? 1 : 3, 2, 2, 1.3, 1.5); if ((w.lap = (w.lap || 0) - dt) < 0) { w.lap = 0.12; frame.ring(w.x + (Math.random() - 0.5) * half, w.z, 0.7); }
      if (w.t >= w.life || Math.hypot(w.x, w.z) > hall.radius + 9 && w.x * dx + w.z * dz > 0) { w.end(); return false; } return true; }, end() { m.removeFromParent(); } }; return w; };

  let act = 1, look = LOOKS[1], blend = 0, mist = 0, drip = 0, shadowAcc = 0, lastIntact = hall.columns.length, lastLift = 0, lastGate = false, lastFallen = false; const now = JSON.parse(JSON.stringify(LOOKS[1])), aim = new THREE.Vector3(1.5, 0, 1), lean = new THREE.Vector3(0.16, 1, 0.1).normalize();
  const api = {
    hall, frame, spray, fx, scene, fires, wave: makeWave, lite, act: 1, uniforms, detail, sun,
    set(a, at = false) { act = api.act = a; look = LOOKS[a]; if (at) blend = 1e3; seaWant.torrent = a === 2 ? 1 : 0; seaWant.falls = a === 3 ? 1 : 0; if (at) seaFlows.set(seaWant.torrent, seaWant.falls); sun.shadow.needsUpdate = true; },
    dry() { seaWant.torrent = 0; seaWant.falls = 0; },
    update(dt, t, power = 1) {
      F.time.value += dt; const k = 1 - Math.exp(-dt * 1.4) + (blend ? 1 : 0), mixTo = (o, w) => { for (const n in o) if (Array.isArray(o[n])) o[n].forEach((v, i) => { o[n][i] += (w[n][i] - v) * min(1, k); }); else if (typeof o[n] === 'number' && n !== 'rimCol') o[n] += (w[n] - o[n]) * min(1, k); }; mixTo(now, look); blend = 0;
      const lift = hall.lift; sun.target.position.copy(aim); sun.position.copy(aim).addScaledVector(lean, 103); sun.position.y += lift; sun.target.position.y += 0; sun.color.setRGB(...now.sun); sun.intensity = now.power * power; frame.beam = now.beam * power;
      // Dirty-gate static hall shadow map on pillar break/collapse/lift and throttle dynamic Crassus/hero updates to 24 Hz
      let intact = 0; for (const c of hall.columns) if (c.intact) intact++;
      const gateOpen = Boolean(hall.gate.open), fallenOn = Boolean(hall.fallen.on);
      shadowAcc += dt;
      if (intact !== lastIntact || lift !== lastLift || gateOpen !== lastGate || fallenOn !== lastFallen || shadowAcc >= 1 / 24) {
        lastIntact = intact; lastLift = lift; lastGate = gateOpen; lastFallen = fallenOn; shadowAcc = 0;
        sun.shadow.needsUpdate = true;
      }
      F.sunDir.value.copy(sun.position).sub(sun.target.position).normalize(); F.sunCol.value.setRGB(...now.sun); F.haze.value.setRGB(...now.haze); F.hazeAt.value.set(now.thick, 0.05, lift * 0.0, 0); F.swell.value = now.swell; F.foam.value = now.foam; F.tone.value.set(...now.tone); F.exposure.value = now.exposure; F.murk.value.setRGB(0.006, 0.021, 0.022); F.sky.value.setRGB(0.42, 0.5, 0.54);
      hemi.intensity = now.hemi; rim.intensity = now.rim; rim.color.setHex(look.rimCol); rim.position.y = 15 + lift; spray.u.uLight.value.setRGB(0.3 + now.sun[0] * 0.1, 0.33 + now.sun[1] * 0.1, 0.35 + now.sun[2] * 0.1).multiplyScalar(0.42 + 0.26 * power);
      fires.forEach((f, i) => { if (!f.c.intact) f.on = 0; const fl = 0.82 + 0.12 * sin(t * 9 + f.seed) + 0.1 * sin(t * 23 + f.seed * 3); if (f.light) f.light.intensity = 210 * f.on * fl; const v = F.fires.value[i % FIRES]; v.set(f.x, f.y + 0.5 + lift, f.z, f.on * fl * 1.5); if (f.on && (f.lap -= dt) < 0) { f.lap = lite ? 0.12 : 0.05; spray.one(FLAME, f.x + rnd(0.35, -0.35), f.y - 0.35 + lift, f.z + rnd(0.35, -0.35), rnd(0.3, -0.3), rnd(2.4, 1.2), rnd(0.3, -0.3), rnd(0.8, 0.4), rnd(0.75, 0.4)); if (Math.random() < 0.22) spray.one(EMBER, f.x, f.y + lift, f.z, rnd(1.2, -1.2), rnd(3, 1), rnd(1.2, -1.2), rnd(4, 1.5), rnd(0.045, 0.02)); } });
      sky.material.uniforms.uStorm.value += ((act > 1 ? 1 : 0) - sky.material.uniforms.uStorm.value) * min(1, dt); sea.position.y = lift;
      const flowEase = 1 - Math.exp(-dt * 2.2);
      seaFlows.x += (seaWant.torrent - seaFlows.x) * flowEase;
      seaFlows.y += (seaWant.falls - seaFlows.y) * flowEase;
      sea.visible = seaFlows.x > 0.01 || seaFlows.y > 0.01;
      if ((mist -= dt) < 0) { mist = lite ? 0.12 : 0.045; if (seaFlows.x > 0.2) for (let i = 0; i < 3; i++) { const x = rnd(12, -12), z = rnd(-21, -30); spray.one(MIST, x, 0.6 + lift, z, x * 0.2, rnd(4, 1), rnd(5, 1), rnd(2.4, 1.2), rnd(2.4, 1)); spray.one(DROP, rnd(9, -9), rnd(6, 1) + lift, rnd(-28, -40), rnd(4, -4), rnd(7, 1), rnd(13, 5), rnd(1.4, 0.6), rnd(0.09, 0.03)); }
        if (seaFlows.y > 0.2) for (const a of fallAngles) if (Math.random() < 0.6) { const b = a + rnd(0.09, -0.09), r = SIZE.well - 1.7; spray.one(MIST, sin(b) * r, -SIZE.deep + lift + 0.6, cos(b) * r, -sin(b) * rnd(3, 0.5), rnd(3.4, 0.8), -cos(b) * rnd(3, 0.5), rnd(2.4, 1.1), rnd(2, 0.9)); } }
      if ((drip -= dt) < 0) { drip = 0.1; const a = rnd(TAU), r = rnd(9); spray.one(EMBER + 0, 0, -99, 0, 0, 0, 0, 0.01, 0.01); spray.one(DROP, sin(a) * r, 40 + lift, cos(a) * r, 0, -4, 0, 2.2, 0.02); }
      spray.update(dt, frame, camera);
    },
    setMode(m) { frame.setMode(m); sun.castShadow = true; sun.shadow.needsUpdate = true; }, render() { frame.render(scene, fx); },
    /** Prepares every material before it is needed, so that nothing stutters in the middle of the fight. */
    warm() { sun.shadow.needsUpdate = true; frame.warm(scene, fx); },
    clear() { spray.clear(); hall.reset(); for (const f of fires) f.on = 1; api.set(1, true); seaFlows.set(0, 0); sun.shadow.needsUpdate = true; },
    dispose() { sky.geometry.dispose(); sky.material.dispose(); waveGeo.dispose(); waveMat.dispose(); hall.dispose(); frame.dispose(); spray.dispose(); iron.geometry.dispose(); iron.material.dispose(); seaGeo.dispose(); seaMat.dispose(); scene.environment?.dispose?.(); detail.dispose(); sun.shadow.map?.dispose(); }
  };
  return api;
}
