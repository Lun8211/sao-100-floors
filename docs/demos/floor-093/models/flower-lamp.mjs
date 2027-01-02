// 花燈：結霜的圓玻璃罩，裡面一把會亮的花瓣。窗台上的、露米娜桿子上的、玩家隨身的都用這一份。
// 沒有火，花瓣吸過極光才會亮（npcs/npc-lamp-bearer.md）。
import * as THREE from 'three';
import { Soup, T, RX, RY, RZ, put, prim, lathe, dim, lin, blend, rr, reseed, material } from './armour-kit.mjs';

const { sin, cos, PI } = Math;
const BRASS = lin('#6d6558');
// 一片花瓣：兩個三角形，中間凹一點
const petal = (r, tone, k) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -r * 0.42, r * 0.62, r * 0.12, r * 0.42, r * 0.62, r * 0.12, 0, r, r * 0.02], 3));
  g.setIndex([0, 2, 1, 1, 2, 3]);
  g.computeVertexNormals();
  return prim(g, tone, k);
};
// 蓋子、底座與提環。R 是玻璃罩的半徑
export function lampMetal(S, R = 0.062) {
  S.add(
    put(
      lathe([[-0.034, 0.02], [-0.03, R * 0.62], [-0.02, R * 0.66], [-0.012, R * 0.5]], () => dim(BRASS, 0.9), [0.9, 0, 0], 14),
      T(0, -R * 0.86, 0),
    ),
  );
  S.add(
    put(
      lathe([[-0.012, R * 0.5], [-0.004, R * 0.6], [0.008, R * 0.58], [0.012, R * 0.36], [0.03, 0.012]], () => BRASS, [0.9, 0, 0], 14),
      T(0, R * 0.9, 0),
    ),
  );
  S.add(put(prim(new THREE.TorusGeometry(0.0125, 0.0022, 5, 14), BRASS, [0.9, 0, 0]), T(0, R * 0.9 + 0.04, 0)));
}
// 罩子裡的花瓣。n 是幾片；亮不亮由 uGlow 決定（下面的 petalMat）
export function petals(S, R = 0.062, n = 26) {
  for (let i = 0; i < n; i++) {
    const a = rr(0, PI * 2),
      q = Math.sqrt(rr(0, 1)) * R * 0.62,
      y = -R * 0.5 + (1 - q / R) * rr(0, R * 0.75);
    S.add(
      put(petal(rr(0.017, 0.025), blend(lin('#ff9dbb'), lin('#fff2f5'), rr(0.1, 0.8)), [0, 0, 0]), T(sin(a) * q, y, cos(a) * q), RY(rr(0, 6)), RX(rr(-1.2, 1.2)), RZ(rr(-1, 1))),
    );
  }
}
const petalMat = glow =>
  new THREE.ShaderMaterial({
    uniforms: { uGlow: glow, uT: { value: 0 } },
    side: THREE.DoubleSide,
    vertexShader: `attribute vec3 color; varying vec3 vC; varying float vS; void main(){ vC = color; vec4 p = modelViewMatrix * vec4(position, 1.); vS = .72 + .28 * abs(normalize(normalMatrix * normal).z); gl_Position = projectionMatrix * p; }`,
    // 暗掉的花瓣是灰粉色；亮的時候往白裡透
    fragmentShader: `uniform float uGlow; varying vec3 vC; varying float vS; void main(){ vec3 dead = vec3(.16, .12, .15) * (.6 + vC.r * .4); gl_FragColor = vec4(mix(dead, vC * 1.35, uGlow) * vS, 1.);\n#include <colorspace_fragment>\n}`,
  });
const glassMat = (env, glow) => {
  const m = new THREE.MeshStandardMaterial({
    color: '#dfe9f4', transparent: true, opacity: 0.3, roughness: 0.16, metalness: 0, envMap: env, envMapIntensity: 1.1, depthWrite: false,
  });
  // 越靠邊越白：結了霜。裡面亮起來時，罩子也映一點粉
  m.onBeforeCompile = s => {
    s.uniforms.uGlow = glow;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uGlow;')
      .replace(
        '#include <opaque_fragment>',
        'float edge = pow(1. - abs(dot(normalize(vViewPosition), normal)), 1.8); diffuseColor.a = mix(.1, .82, edge); outgoingLight += vec3(1., .56, .7) * uGlow * (.1 + .3 * edge);\n#include <opaque_fragment>',
      );
  };
  return m;
};
// 一整排燈，全部併在一起，三次就畫完（露米娜家的窗台）。spots：每一盞底座的位置 [x, y, z]
export function buildLamps({ env, spots, R = 0.075, n = 20 }) {
  const S = new Soup(),
    P = new Soup(),
    glow = { value: 1 },
    g = new THREE.Group(),
    U = { uT: { value: 0 }, uLife: { value: 0 }, uFrost: { value: 0.1 }, uLift: { value: 0.1 }, uRim: { value: 0.3 }, uFlat: { value: 0 }, uHue: { value: 0 }, uCool: { value: 0.3 } },
    balls = new THREE.InstancedMesh(new THREE.SphereGeometry(R, 16, 12), glassMat(env, glow), spots.length);
  reseed(717);
  for (const [i, [x, y, z]] of spots.entries()) {
    const M = T(x, y + R * 0.86 + 0.034, z);
    for (const [to, make] of [[S, lampMetal], [P, q => petals(q, R, n)]]) {
      const one = new Soup();
      make(one, R);
      for (const [q] of one.list) to.add(q.applyMatrix4(M));
    }
    balls.setMatrixAt(i, M);
  }
  g.add(new THREE.Mesh(S.merge(), material(env, U)), new THREE.Mesh(P.merge(), petalMat(glow)), balls);
  balls.renderOrder = 3;
  g.name = 'lamp-row';
  return {
    root: g,
    set glow(v) {
      glow.value = v;
    },
  };
}
// 一盞做好的燈：group 的原點在提環。glow(0～1) 是亮度
export function buildLamp({ env, R = 0.062, n = 26, seed = 3, metal = null }) {
  const S = new Soup(),
    P = new Soup(),
    glow = { value: 1 },
    g = new THREE.Group(),
    U = { uT: { value: 0 }, uLife: { value: 0 }, uFrost: { value: 0.1 }, uLift: { value: 0.1 }, uRim: { value: 0.3 }, uFlat: { value: 0 }, uHue: { value: 0 }, uCool: { value: 0.3 } };
  reseed(500 + seed);
  lampMetal(S, R);
  petals(P, R, n);
  const down = -(R * 0.9 + 0.052),
    body = new THREE.Mesh(S.merge(), metal ?? material(env, U)),
    inside = new THREE.Mesh(P.merge(), petalMat(glow)),
    glass = new THREE.Mesh(new THREE.SphereGeometry(R, 22, 16), glassMat(env, glow));
  for (const m of [body, inside, glass]) {
    m.position.y = down;
    g.add(m);
  }
  glass.renderOrder = 3;
  body.name = 'lamp.metal';
  inside.name = 'lamp.petals';
  glass.name = 'lamp.glass';
  return {
    root: g,
    get glow() {
      return glow.value;
    },
    set glow(v) {
      glow.value = v;
    },
    // 太遠看不到：不畫。root 的顯示留給用的人（換燈時會拿下來）
    far(on) {
      for (const m of [body, inside, glass]) m.visible = !on;
    },
    dispose() {
      for (const m of [body, inside, glass]) {
        m.geometry.dispose();
        if (m !== body || !metal) m.material.dispose();
      }
    },
  };
}
