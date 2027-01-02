// 會動的角色與牲畜的腳下影。日光陰影圖每走 5.5 公尺才重烤一次，角色若烤進去，跑跳時影子會留在原地像殘影；
// 所以會動的東西一律不進快取，改在這裡每格畫一片沿日光方向拉長、越遠越淡的柔影。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
const CAP = 96;
/** 影子往背光方向拉多長：依日照仰角，最長不超過身高的 1.3 倍，日出日落時不會拖成長條 */
export function shadowReach(h, sunY) { const y = Math.max(0.05, Math.min(1, sunY)); return Math.min(h * 1.3, h * Math.sqrt(1 - y * y) / y * 0.9); }
/** 會動的物件不投影到快取陰影圖；可重複呼叫，之後才載入的模型在下一次烘焙前也會處理到 */
export function calmCasters(roots) { let n = 0; for (const r of roots) r?.traverse?.((o) => { if (o.castShadow) { o.castShadow = false; n++; } }); return n; }

export class SoftShadows {
  constructor(scene) {
    const g = this.geo = new THREE.InstancedBufferGeometry(), P = [], I = [], N = 5; // 沿長度分五段，才貼得住起伏的地面
    for (let i = 0; i <= N; i++) P.push(i / N, 0, -1, i / N, 0, 1); for (let i = 0; i < N; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.A = mk('iA'); this.B = mk('iB'); this.n = 0; this.u = { uDir: { value: new THREE.Vector2(1, 0) } };
    const m = this.mat = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: /* glsl */`attribute vec4 iA, iB; uniform vec2 uDir; varying vec2 vQ; varying vec3 vK;
        void main() { float w = iB.x * 1.35, L = iB.y, s = mix(-w, L + w, position.x), t = position.z * w; vQ = vec2(s, t); vK = vec3(iB.x, L, iB.z);
          vec2 d = uDir * s + vec2(-uDir.y, uDir.x) * t; float k = clamp(s / max(L, 0.01), 0.0, 1.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(iA.x + d.x, iA.y + iA.w * k + 0.035, iA.z + d.y, 1.0); }`,
      fragmentShader: /* glsl */`varying vec2 vQ; varying vec3 vK;
        void main() { float r = vK.x, L = max(vK.y, 0.001), k = clamp(vQ.x / L, 0.0, 1.0), d = length(vec2(vQ.x - clamp(vQ.x, 0.0, L), vQ.y)) / (r * mix(0.92, 1.3, k));
          float a = (1.0 - smoothstep(0.12 - 0.1 * k, 1.0, d)) * mix(1.0, 0.42, k) + 0.35 * (1.0 - smoothstep(0.0, 0.8, length(vQ) / r));
          gl_FragColor = vec4(0.018, 0.022, 0.034, min(0.8, a) * vK.z); }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.name = 'f015_soft_shadows'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; scene.add(this.mesh);
  }
  begin(sun) { this.n = 0; const l = Math.hypot(sun.x, sun.y, sun.z) || 1; this.sy = sun.y / l; const h = Math.hypot(sun.x, sun.z) || 1; this.u.uDir.value.set(-sun.x / h, -sun.z / h); }
  /** x,y,z 腳底地面；r 腳下半徑；h 身高；k 濃度；ground(x,z,y) 查影子末端的地面 */
  add(x, y, z, r, h, k = 1, ground = null) {
    if (this.n >= CAP || k < 0.02) return; const i = this.n++ * 4, L = shadowReach(h, this.sy), D = this.u.uDir.value; let len = L, rise = 0;
    if (ground) { rise = ground(x + D.x * L, z + D.y * L, y) - y; if (!Number.isFinite(rise) || Math.abs(rise) > L * 0.8) { rise = 0; len = Math.min(L, 0.35); } }
    const a = this.A.array, b = this.B.array; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = rise; b[i] = r; b[i + 1] = len; b[i + 2] = 0.5 * k; b[i + 3] = 0;
  }
  end() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const a of [this.A, this.B]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
