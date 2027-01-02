// 北大街夜裡的燈：冰面上拉長的倒影、門口晶燈與亮著的窗的光暈。照在牆上和地上的光是 Blender 算好的（tools/lab/light/），不在這裡。
import * as THREE from 'three';
import { halos } from '../core/build.mjs';
import { NOISE, uN2 } from '../core/noise.mjs';
import { LAMP } from '../core/look.mjs';

export const SHINE = { value: 0.4 }; // 倒影多亮

// 倒影：每盞燈一片貼在路面的長條，只蓋住真的會亮的那一段。亮在哪裡照鏡面反射算，路面結霜的地方不反光。list：[x, 高, z, 顏色, 亮度]
// 很多片疊在一起，所以每個像素只查三次圖，45 公尺外的整片不畫（原本每格要兩毫秒，2026-12-31 量的）
export function reflections({ mats, list, name = 'lamp-shine' }) {
  const g = new THREE.InstancedBufferGeometry(),
    q = new THREE.PlaneGeometry(2, 1).translate(0, 0.5, 0),
    c = new THREE.Color();
  g.index = q.index;
  g.attributes.position = q.attributes.position;
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(([x, y, z]) => [x, y, z])), 3));
  g.setAttribute(
    'aC',
    new THREE.InstancedBufferAttribute(
      new Float32Array(list.flatMap(([, , , k, a]) => (c.set(k), [c.r * a, c.g * a, c.b * a]))),
      3,
    ),
  );
  g.instanceCount = list.length;
  const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: mats.uT, uN2, uShine: SHINE },
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: `attribute vec3 aP, aC; varying vec3 vC, vL, vW; varying vec2 vQ;
    void main(){ vec2 d = aP.xz - cameraPosition.xz; float far = max(.01, length(d)); d /= far; vL = aP; vQ = vec2(position.x, position.y);
      float at = far * cameraPosition.y / (cameraPosition.y + aP.y), s = mix(at * .42, min(far - .15, at + (far - at) * .72), position.y), wide = .2 + .05 * s; // 鏡面反射點的前後一段。近的窄、遠的寬，照角度看差不多一樣寬
      vW = vec3(cameraPosition.x + d.x * s - d.y * wide * position.x, .055, cameraPosition.z + d.y * s + d.x * wide * position.x);
      vC = aC * smoothstep(45., 28., far) * smoothstep(1.5, 5., far); gl_Position = far > 45. ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(vW, 1.); }`,
      fragmentShader:
        NOISE +
        `uniform float uShine; varying vec3 vC, vL; varying vec2 vQ;
    void main(){ vec2 p = vW.xz; float a = n2(p * 6.1), b = n2(p.yx * 6.1 + 17.), ice = 1.1 - smoothstep(.35, .75, n2(p * .42)) * .9;
      vec3 n = normalize(vec3((a - .5) * .17, 1., (b - .5) * .17)), v = normalize(cameraPosition - vW), l = normalize(vL - vW), h = normalize(v + l);
      float t = 1. / max(.001, dot(n, h)), k = exp(-(t * t - 1.) / .016), f = .06 + .94 * pow(1. - max(0., dot(v, h)), 5.), edge = smoothstep(1., .5, abs(vQ.x)) * smoothstep(0., .3, vQ.y) * smoothstep(1., .75, vQ.y) * (.55 + .9 * a * b * 2.);
      gl_FragColor = vec4(vC * k * (.25 + f) * ice * edge * uShine, 1.); }`,
    }),
    o = new THREE.Mesh(g, m);
  o.name = name;
  o.frustumCulled = false;
  return o;
}

// homes：換成細版的房子 [{ x, z, ry, d 深, tall, lamp, crystal, panes: [{ at, a, h, lit }] }]；lamps：這段街的燈架
export function streetLight({ mats, put, homes, lanterns, lamps }) {
  const out = (h, u, n) => [h.x + Math.sin(h.ry) * n + Math.cos(h.ry) * u, h.z + Math.cos(h.ry) * n - Math.sin(h.ry) * u],
    doors = homes.filter(h => h.crystal).map(h => [out(h, 0, h.d / 2 + 0.53), 2.42 * h.tall]);
  put(
    halos({
      mats,
      name: 'door-glow',
      list: [
        ...doors.map(([[x, z], y]) => [x, y, z, 1.5, LAMP.light, 0.75]),
        ...homes.flatMap(h =>
          h.panes.map(({ u, y, n, r, k }) => {
            const [x, z] = out(h, u, n + 0.1);
            return [x, y * h.tall, z, r, '#4f8dff', 0.2 * k];
          }),
        ),
      ],
    }),
  );
  put(
    reflections({
      mats,
      list: [
        ...doors.map(([[x, z], y]) => [x, y, z, LAMP.light, 1.1]),
        ...lamps.map(([x, z]) => [x, 3.9, z, LAMP.light, 2.2]),
        ...lanterns.map(([x, y, z]) => [x, y + 0.35, z, '#ff8fb8', 0.9]),
      ],
    }),
  );
}
