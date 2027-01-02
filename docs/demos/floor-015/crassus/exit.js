// ai_assisted: true · human_reviewed: true
// The way up to floor 16: a stone ring that rises out of the well once Crassus is gone.
import * as THREE from 'three';
import { hallStone } from './hall.js';
import { Bag, box, drum } from './mason.js';

export function createExit(stage) {
  const bag = new Bag(), group = new THREE.Group(), n = 17, r = 2.75;
  for (let i = 0; i < 3; i++) bag.solid(drum(0, 0, 4.6 - i * 0.62, i * 0.34 - 0.6, i * 0.34 + 0.32, 14, { tint: 0.3 + i * 0.2 }));
  for (let i = 0; i < n; i++) { // voussoirs, each a little out of line with the next
    const a = (i + 0.5) / n * Math.PI * 1.62 - Math.PI * 0.81, s = box(0, 0, 0, 0.36, 0.47, 0.5 + (i % 3) * 0.05, 0, { tint: (i * 0.37) % 1, bevel: 0.06, kind: i % 4 === 2 ? 0.66 : 0 }), c = Math.cos(a), d = Math.sin(a);
    for (const f of s.faces) for (const p of f.pts) { const [x, y, z] = p; p[0] = x * c + (y + r) * d; p[1] = -x * d + (y + r) * c + 3.15; p[2] = z; }
    bag.solid(s);
  }
  const stone = new THREE.Mesh(bag.geometry(), hallStone(stage.uniforms, { blocks: 0 })); stone.castShadow = stone.receiveShadow = true; stone.frustumCulled = false; group.add(stone);
  const veil = new THREE.Mesh(new THREE.CircleGeometry(r - 0.35, 48), new THREE.ShaderMaterial({
    uniforms: { uTime: stage.frame.u.time, uOpen: { value: 0 }, tDetail: { value: stage.detail } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime, uOpen; uniform sampler2D tDetail; varying vec2 q; void main(){ float r = length(q), a = atan(q.y, q.x); float s = texture2D(tDetail, vec2(a * .32 + r * .9 - uTime * .05, r * .55 - uTime * .12)).b, t = texture2D(tDetail, q * .4 + uTime * .03).b; float rim = smoothstep(.72, 1., r), body = pow(s * .6 + t * .6, 3.); vec3 c = mix(vec3(.03, .16, .34), vec3(.35, 1.05, 1.6), body + rim * .8); gl_FragColor = vec4(c * (1. + rim * 2.) * uOpen, 1.); }`
  }));
  veil.position.set(0, 3.15, 0); veil.frustumCulled = false; stage.scene.add(group); stage.fx.add(veil);
  let k = 0, up = false;
  const place = () => { const y = -7 * (1 - k) ** 2; group.position.set(0, y, -13); veil.position.set(0, y + 3.15, -13); group.visible = k > 0.001; veil.visible = k > 0.7; veil.material.uniforms.uOpen.value = Math.max(0, (k - 0.7) / 0.3); };
  place();
  return {
    show() { up = true; }, hide() { up = false; k = 0; place(); },
    update(dt) { if (up && k < 1) { k = Math.min(1, k + dt / 3.2); if (Math.random() < dt * 30) stage.spray.dust((Math.random() - 0.5) * 8, 0.2, -13 + (Math.random() - 0.5) * 6, 1.4, 0.5); place(); } },
    dispose() { group.removeFromParent(); veil.removeFromParent(); stone.geometry.dispose(); stone.material.dispose(); veil.geometry.dispose(); veil.material.dispose(); }
  };
}
