/**
 * 第 55 層 — 火焰特效（fix29，Jimmy 2026-12-29 實玩：火盆黃錐+透明方塊改粒子/貼圖火焰）
 * 職責：全層火焰統一走此模組——交叉面 shader 火焰（程序淚滴形 alpha、
 *       外焰橙/內焰黃白、頂端搖曳）InstancedMesh 合批 1 draw call，
 *       加餘燼粒子 Points 1 draw call。取代各處 ConeGeometry 黃錐、
 *       lampGlow 方塊/球體假火。無新增 PointLight（既有爐火/篝火燈保留）。
 * 用法：kernel.registerFlame(x,y,z,scale) 回傳 id；
 *       kernel.flameSet(id,scale,visible) 動態開關/縮放（篝火、Boss 餘燼點）。
 * 依賴：THREE, scene（每幀 tick 由 loop.js updateWorld 呼叫 kernel.flameTick）
 */
let kernel;
const MAX = 96, EMBERS_PER = 7;
let mesh, embers, emberPos, flames = [], uni = { uTime: { value: 0 } };

function flameGeometry(T) {
  /* 兩片交叉面（十字），底邊 y=0、頂 y=1、寬 1；uv.y 0底1頂 */
  const pos = [], uv = [], idx = [];
  [[1, 0], [0, 1]].forEach((axis, q) => {
    const b = q * 4;
    [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]].forEach(([u, v]) => {
      pos.push(axis[0] * u, v, axis[1] * u); uv.push(u + 0.5, v);
    });
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function registerFlame(x, y, z, scale) {
  if (!mesh || flames.length >= MAX) return -1;
  const id = flames.length;
  flames.push({ x, y, z, s: scale || 1, on: true, ph: id * 1.618 });
  mesh.count = flames.length;
  writeMatrix(id);
  return id;
}
function flameSet(id, scale, visible) {
  const f = flames[id]; if (!f) return;
  if (scale !== undefined) f.s = scale;
  if (visible !== undefined) f.on = !!visible;
  writeMatrix(id);
}
const _m4 = () => new kernel.THREE.Matrix4();
let m4, q0, v0, s0;
function writeMatrix(id) {
  const f = flames[id], sc = f.on ? f.s : 0.0001;
  m4.compose(v0.set(f.x, f.y, f.z), q0, s0.set(sc, sc * 1.35, sc));
  mesh.setMatrixAt(id, m4);
  mesh.instanceMatrix.needsUpdate = true;
}

export function register(context) {
  kernel = context;
  kernel.registerFlame = registerFlame;
  kernel.flameSet = flameSet;
  kernel.flameCount = () => flames.length;
}

export async function init(context) {
  kernel = context;
  const T = kernel.THREE;
  m4 = _m4(); q0 = new T.Quaternion(); v0 = new T.Vector3(); s0 = new T.Vector3();
  const mat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    blending: T.AdditiveBlending, uniforms: uni,
    vertexShader: `
      varying vec2 vUv; varying float vPh;
      uniform float uTime;
      void main(){
        vUv = uv;
        vec3 p = position;
        float sway = uv.y * uv.y;
        float ph = instanceMatrix[3][0] * 1.37 + instanceMatrix[3][2] * 2.11;
        vPh = ph;
        p.x += sin(uTime*7.0 + ph + uv.y*4.5) * 0.10 * sway;
        p.z += cos(uTime*6.1 + ph*1.7 + uv.y*3.8) * 0.08 * sway;
        p.y *= 1.0 + sin(uTime*9.0 + ph*2.3) * 0.07;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p,1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv; varying float vPh;
      uniform float uTime;
      void main(){
        float x = abs(vUv.x - 0.5) * 2.0;          // 0 中心 1 邊緣
        float y = vUv.y;
        float flick = sin(uTime*11.0 + vPh*3.0 + y*6.0)*0.5
                    + sin(uTime*23.0 + vPh + y*11.0)*0.5;
        float width = (1.0 - y*0.82) * (0.92 + flick*0.10);  // 淚滴收尖
        float body = smoothstep(width, width*0.25, x);
        float base = smoothstep(0.0, 0.12, y);
        float tip = smoothstep(1.0, 0.72, y + flick*0.05);
        float a = body * base * tip;
        if (a < 0.012) discard;
        vec3 outer = vec3(0.98, 0.42, 0.08);
        vec3 mid   = vec3(1.00, 0.72, 0.22);
        vec3 core  = vec3(1.00, 0.95, 0.78);
        vec3 col = mix(outer, mid, body);
        col = mix(col, core, pow(body, 3.0) * smoothstep(0.65, 0.05, y));
        gl_FragColor = vec4(col * (1.25 + flick*0.18), a * 0.92);
      }`,
  });
  mesh = new T.InstancedMesh(flameGeometry(T), mat, MAX);
  mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = false;
  mesh.name = "fix29:flames";
  kernel.scene.add(mesh);

  /* 餘燼粒子：每朵火 7 顆，上升+漂移+淡出（CPU 更新，≤672 顆） */
  emberPos = new Float32Array(MAX * EMBERS_PER * 3);
  const eg = new T.BufferGeometry();
  eg.setAttribute("position", new T.BufferAttribute(emberPos, 3));
  const ec = document.createElement("canvas"); ec.width = ec.height = 64;
  const g2 = ec.getContext("2d");
  const gr = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,240,200,1)");
  gr.addColorStop(0.4, "rgba(255,170,70,.8)");
  gr.addColorStop(1, "rgba(255,110,30,0)");
  g2.fillStyle = gr; g2.fillRect(0, 0, 64, 64);
  const etex = new T.CanvasTexture(ec);
  embers = new T.Points(eg, new T.PointsMaterial({
    map: etex, color: 0xffc46a, size: 0.16, transparent: true, opacity: 0.85,
    depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true,
  }));
  embers.frustumCulled = false; embers.name = "fix29:embers";
  kernel.scene.add(embers);

  function tick() {
    const t = performance.now() / 1000;
    uni.uTime.value = t;
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      for (let j = 0; j < EMBERS_PER; j++) {
        const k = (i * EMBERS_PER + j) * 3;
        if (!f.on) { emberPos[k + 1] = -50; continue; }
        const life = (t * 0.55 + j / EMBERS_PER + f.ph * 0.37) % 1;
        emberPos[k] = f.x + Math.sin(t * 2.1 + j * 2.4 + f.ph) * 0.16 * f.s + life * 0.35 * f.s;
        emberPos[k + 1] = f.y + (0.25 + life * 1.5) * f.s;
        emberPos[k + 2] = f.z + Math.cos(t * 1.8 + j * 1.9 + f.ph) * 0.16 * f.s;
      }
    }
    embers.geometry.attributes.position.needsUpdate = true;
    embers.geometry.setDrawRange(0, flames.length * EMBERS_PER);
  }
  tick();
  /* 只掛 flameTick 由 loop 每幀呼叫一次；不再鏈 applySky（晝夜轉換幀會與
     loop 重複跑同一 tick，且覆寫會丟失 applySky 原參數）— PR #1111 P2 */
  kernel.flameTick = tick;
}
