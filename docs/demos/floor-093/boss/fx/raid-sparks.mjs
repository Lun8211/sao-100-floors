// 攻略組用的火花、木屑與花瓣：人多，同一秒可能有十幾處。全部一次畫完，舊的先被蓋掉。玩家與她自己的火花在 core/strike-fx.mjs、core/clash.mjs。
import * as THREE from 'three';
import { sin, cos, max } from '../../core/math.mjs';

// 飛多快、往下掉多快、活幾秒、多長、多寬、亮不亮（1 是發光的，0 是實物）
const KIND = {
  steel: { v: 5.2, g: 9, life: 0.42, long: 0.075, wide: 0.011, glow: 1, color: '#ffd9a0', n: 9 },
  cut: { v: 4, g: 7, life: 0.3, long: 0.07, wide: 0.01, glow: 1, color: '#e8f1ff', n: 6 },
  bark: { v: 3.2, g: 9, life: 0.6, long: 0.02, wide: 0.02, glow: 0, color: '#6b5247', n: 7 },
  petal: { v: 1.5, g: 0.9, life: 1.5, long: 0.012, wide: 0.034, glow: 0, color: '#f3c3d2', n: 12 },
};
export function createRaidSparks({ root, phone = false }) {
  const N = phone ? 90 : 180,
    g = new THREE.InstancedBufferGeometry(),
    attr = (name, n) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(N * n), n).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  // aP：從哪裡、第幾秒開始；aV：往哪裡、活幾秒；aL：長、寬、往下掉、發不發光；aC：顏色
  const aP = attr('aP', 4),
    aV = attr('aV', 4),
    aL = attr('aL', 4),
    aC = attr('aC', 3),
    m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { uT: { value: 0 } },
      vertexShader: `attribute vec4 aP, aV, aL; attribute vec3 aC; uniform float uT; varying vec3 vC; varying float vA, vG;
      void main(){ float t = uT - aP.w, k = t / aV.w; if (k < 0. || k > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec3 v = aV.xyz * exp(-t * 2.2), p = aP.xyz + aV.xyz * (1. - exp(-t * 2.2)) / 2.2; p.y -= .5 * aL.z * t * t; v.y -= aL.z * t; if (p.y < .02) p.y = .02;
        vec3 dir = normalize(v + vec3(0., 1e-3, 0.)), side = normalize(cross(dir, cameraPosition - p)); float s = sin(t * 9. + aP.x * 7.);
        p += dir * position.y * (aL.x * (1. + length(v) * .35)) + side * position.x * aL.y * mix(1., .35 + .65 * abs(s), 1. - aL.w);
        vC = aC; vA = 1. - smoothstep(.55, 1., k); vG = aL.w; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader:
        'varying vec3 vC; varying float vA, vG; void main(){ gl_FragColor = vec4(vC * vA * mix(.55, 1.6, vG), vA * (1. - vG)); }',
    }),
    mesh = new THREE.Mesh(g, m),
    col = new THREE.Color();
  mesh.name = 'raid-sparks';
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;
  root.add(mesh);
  let at = 0,
    until = 0;
  return {
    // f 是往哪個方向噴，spread 是左右散開多少弧度
    fire(kind, { x, y, z, f = 0, spread = 1, up = 0.6, some = 1 }) {
      const q = KIND[kind],
        now = m.uniforms.uT.value,
        n = Math.ceil(q.n * some * (phone ? 0.6 : 1));
      col.set(q.color);
      for (let i = 0; i < n; i++, at = (at + 1) % N) {
        const a = f + (Math.random() * 2 - 1) * spread,
          v = q.v * (0.35 + 0.65 * Math.random()),
          rise = up * (0.2 + Math.random());
        aP.setXYZW(at, x + (Math.random() - 0.5) * 0.14, y + (Math.random() - 0.5) * 0.2, z + (Math.random() - 0.5) * 0.14, now);
        aV.setXYZW(at, sin(a) * v, rise * q.v * 0.6, cos(a) * v, q.life * (0.7 + 0.5 * Math.random()));
        aL.setXYZW(at, q.long, q.wide, q.g, q.glow);
        aC.setXYZ(at, col.r, col.g, col.b);
      }
      for (const a of [aP, aV, aL, aC]) a.needsUpdate = true;
      until = max(until, now + q.life * 1.3);
      mesh.visible = true;
    },
    update(dt) {
      m.uniforms.uT.value += dt;
      if (mesh.visible && m.uniforms.uT.value > until) mesh.visible = false;
    },
    clear() {
      until = 0;
      mesh.visible = false;
      // 時間往前跳：還在飛的全部過期
      m.uniforms.uT.value += 9;
    },
    dispose() {
      mesh.removeFromParent();
      g.dispose();
      m.dispose();
    },
  };
}
