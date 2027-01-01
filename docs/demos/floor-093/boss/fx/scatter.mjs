// 飛散的花瓣：她的雙翼散落（夜色變回淡粉）、最後化為光片。登場（opening.mjs）也用同一個 burst。
import * as THREE from 'three';
import { PETAL_EDGE } from '../../core/petal-shape.mjs';

export function createScatter({ add, phone }) {
  // n 片花瓣，frag 決定顏色，spread 決定每一片在第 t 秒飛到哪裡（c 是相對於 uO 的位置）
  function burst(n, frag, spread, size = 1) {
    const g = new THREE.InstancedBufferGeometry(),
      q = new THREE.PlaneGeometry(0.11 * size, 0.17 * size);
    g.index = q.index;
    g.setAttribute('position', q.attributes.position);
    g.setAttribute('uv', q.attributes.uv);
    const a = new Float32Array(n * 4).map(() => Math.random());
    g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4));
    g.instanceCount = n;
    const m = add(
      new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          transparent: true, depthWrite: false, side: THREE.DoubleSide,
          uniforms: { uT: { value: 0 }, uO: { value: new THREE.Vector3() }, uF: { value: 0 } },
          // 貼近鏡頭的花瓣縮掉，不然會變成一大片白
          vertexShader: `attribute vec4 aR; uniform float uT, uF; uniform vec3 uO; varying vec2 vU; varying float vK, vR; void main(){ float t = max(0., uT - aR.z * .5), s = aR.x < .5 ? -1. : 1.; vU = uv; vR = aR.w; vK = t; ${spread}
      float w = aR.w * 40. + t * (2.5 + aR.y * 4.), k = w * .7; vec3 p = position * (.7 + .7 * aR.y) * smoothstep(.7, 1.8, distance(uO + c, cameraPosition));
      p = vec3(p.x * cos(w) - p.y * sin(w), p.x * sin(w) + p.y * cos(w), 0.); p = vec3(p.x, p.y * cos(k), p.y * sin(k)); gl_Position = projectionMatrix * viewMatrix * vec4(uO + c + p, 1.); }`,
          fragmentShader:
            PETAL_EDGE +
            'varying vec2 vU; varying float vK, vR; void main(){ float e = petalEdge(vec2(vU.x * .88 - .44, vU.y * 1.02)); if (e > 0.) discard; ' +
            frag +
            ' }',
        }),
      ),
    );
    m.userData.t = 9;
    return m;
  }

  const wings = burst(
    phone ? 130 : 300,
    // 剛離開翼面時和翼瓣一樣：根部是夜色、邊緣灰粉，飛一陣子才整片褪成淡粉
    'float k = smoothstep(.5, 2.2, vK + vR * .6), pale = smoothstep(-.6, 0., e) * .6 + smoothstep(.1, 1., vU.y) * .4; vec3 c = mix(mix(vec3(.13, .08, .16), vec3(.62, .37, .48), pale), mix(vec3(.86, .52, .63), vec3(1., .83, .88), pale), k); c += vec3(.1, .75, .6) * smoothstep(.35, .0, abs(k - .3)) * .5; gl_FragColor = vec4(c * (.75 + .25 * vU.y), smoothstep(5.2, 3.8, vK));',
    `float f = uF + 3.1416, r = .25 + aR.y * 1.35; vec3 c = vec3(cos(f) * s * r, .95 + aR.w * 1.1 + r * .25, -sin(f) * s * r) + vec3(sin(f), 0., cos(f)) * .25; c += vec3(cos(f) * s, .6, -sin(f) * s) * (1. - exp(-t * 2.4)) * (.4 + aR.x) + vec3(sin(t * 1.4 + aR.w * 30.) * .3, 0., cos(t * 1.1 + aR.x * 30.) * .3) * min(1., t); c.y = max(.03 - uO.y, c.y - .22 * t * t * (.5 + aR.y * .5));`,
  );
  const shards = burst(
    phone ? 120 : 260,
    'gl_FragColor = vec4(mix(vec3(.7, 1., .95), vec3(1., .82, .88), vR), .6 * smoothstep(0., .15, vK) * smoothstep(3.4, 1.4, vK));',
    'float a = aR.w * 6.283, r = .1 + aR.y * .3; vec3 c = vec3(sin(a) * r, .1 + aR.x * 1.5, cos(a) * r) + vec3(sin(a), 0., cos(a)) * t * .25; c.y += t * (.35 + aR.y * .9);',
  );

  const fire = (m, x, z, f = 0) => {
    m.visible = true;
    m.userData.t = 0;
    m.material.uniforms.uO.value.set(x, 0, z);
    m.material.uniforms.uF.value = f;
  };
  const update = dt => {
    for (const m of [wings, shards]) {
      if (!m.visible) continue;
      m.userData.t += dt;
      m.material.uniforms.uT.value = m.userData.t;
      m.visible = m.userData.t < 6;
    }
  };
  const clear = () => {
    wings.visible = shards.visible = false;
  };
  return { burst, wings, shards, fire, update, clear };
}
