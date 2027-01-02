// Small brown birds that pick insects from the grass around the flock. They hop about, move on with
// the sheep, and flutter off if you come too close. When the ground is about to go, they all leave.
import * as THREE from 'three';
import { groundAt, clamp, mix, smooth, hash } from './land.js';

const { sin, cos, atan2, hypot, PI, max, min } = Math, COUNT = 18;
export function createBirds(scene) {
  // A body like a seed, a tail, and two wings that can fold.
  const position = [], normal = [], part = [], index = [], put = (x, y, z, n, w) => { position.push(x, y, z); normal.push(...n); part.push(w); return position.length / 3 - 1; };
  const rings = [[-.085, .012, .002], [-.05, .026, 0], [0, .034, 0], [.045, .026, .010], [.070, .020, .022], [.092, .006, .020]], S = 6;
  rings.forEach(([z, r, y], k) => { for (let i = 0; i < S; i++) { const a = i / S * 2 * PI; put(cos(a) * r, y + sin(a) * r, z, [cos(a), sin(a), 0], 0); if (k) { const p = (k - 1) * S + i, q = (k - 1) * S + (i + 1) % S; index.push(p, q, p + S, q, q + S, p + S); } } });
  { const a = put(-.012, .006, -.07, [0, 1, 0], 0), b = put(.012, .006, -.07, [0, 1, 0], 0), c = put(.018, .012, -.145, [0, 1, 0], 0), d = put(-.018, .012, -.145, [0, 1, 0], 0); index.push(a, b, c, a, c, d); }
  for (const s of [1, -1]) { const a = put(.018 * s, .018, .040, [0, 1, 0], s), b = put(.018 * s, .018, -.035, [0, 1, 0], s), c = put(.095 * s, .018, .030, [0, 1, 0], s), d = put(.085 * s, .018, -.045, [0, 1, 0], s), e = put(.165 * s, .018, -.030, [0, 1, 0], s); index.push(a, c, b, b, c, d, c, e, d); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1)); g.setIndex(index);
  const at = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4), way = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4); at.setUsage(THREE.DynamicDrawUsage); way.setUsage(THREE.DynamicDrawUsage); g.setAttribute('spot', at); g.setAttribute('way', way); g.instanceCount = COUNT;
  const material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    // way: heading, nose up, wings (0 folded, 1 open), beat
    shader.vertexShader = 'attribute float part;attribute vec4 spot,way;varying vec3 vBird;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', 'float c1=cos(way.x),s1=sin(way.x),c2=cos(way.y),s2=sin(way.y);mat3 face=mat3(c1,0.,-s1,0.,1.,0.,s1,0.,c1)*mat3(1.,0.,0.,0.,c2,s2,0.,-s2,c2);vec3 objectNormal=face*normal;')
      .replace('#include <begin_vertex>', `vec3 b=position;vBird=position;
        if(part!=0.){float open=way.z,out_=abs(b.x)-.018;b.x=part*(.018+out_*mix(.12,1.,open));b.z=mix(b.z-out_*.45,b.z,open);b.y+=out_*sin(way.w)*.95*open;}
        vec3 transformed=spot.xyz+face*b*spot.w;`);
    shader.fragmentShader = 'varying vec3 vBird;\n' + shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb=mix(vec3(.30,.235,.17),vec3(.105,.070,.045),smoothstep(-.004,.020,vBird.y)*(.65+.35*sin(vBird.z*240.)));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03),step(.082,vBird.z));');
  };
  const mesh = new THREE.Mesh(g, material); mesh.name = 'Birds'; mesh.frustumCulled = false; scene.add(mesh);
  let n = 0; const chance = () => hash(++n, 811), birds = Array.from({ length: COUNT }, (_, i) => ({ i, x: 0, y: -99, z: 0, face: 0, sheep: 6 + (i * 7) % 40, state: 'gone', wait: 0, wings: 0, beat: 0, nose: 0, size: 1.15 + .3 * hash(i, 9) }));
  const beside = (b, s) => { const a = chance() * 6.28, r = .8 + 2.4 * chance(); return { x: s.x + r * sin(a), z: s.z + r * cos(a) }; };
  function fly(b, to, high, speed) { b.state = 'fly'; b.from = { x: b.x, y: b.y, z: b.z }; b.to = { ...to, y: to.y ?? groundAt(to.x, to.z) }; b.long = max(.35, hypot(to.x - b.x, to.z - b.z) / speed); b.t = 0; b.high = high; b.gone = false; }
  let still = 0;
  /** scared: { x, z } while the birds have to leave, or null. few: a part of the flock that is close by; then the birds are with them. */
  function update(dt, { flock, camera, player, awake, scared, few }) {
    const mine = b => flock[few ? few[b.i % few.length] : b.sheep];
    if (scared) still = 55; else still = max(0, still - dt); // nobody comes back for a while
    let seen = 0;
    for (const b of birds) {
      const s = mine(b), near = hypot(s.x - camera.position.x, s.z - camera.position.z) < 130 && awake;
      if (b.state === 'gone') { if (near && !still && (b.wait -= dt) < 0) { const p = beside(b, s); Object.assign(b, p, { y: groundAt(p.x, p.z), state: 'ground', wait: chance() * 2, face: chance() * 6.28 }); if (hypot(p.x - camera.position.x, p.z - camera.position.z) < 45) { b.x += 40 * (chance() - .5); b.y += 22; b.z -= 40 * chance(); fly(b, p, 2, 9); } } }
      else if (b.state === 'ground') {
        b.wings = max(0, b.wings - dt * 6); b.nose = .5 * max(0, sin(b.wait * 9)) * (b.i % 2); b.y = groundAt(b.x, b.z);
        if (scared) { if ((b.fright = (b.fright ?? .1 + .9 * chance()) - dt) < 0) { const dx = b.x - scared.x, dz = b.z - scared.z, a = atan2(dx, dz) + 1.4 * (chance() - .5), far = 90 + 60 * chance(); fly(b, { x: b.x + sin(a) * far, z: b.z + cos(a) * far, y: b.y + 26 + 16 * chance() }, 9, 8.5 + 3 * chance()); b.gone = true; b.fright = undefined; } }
        else if (hypot(player.x - b.x, player.z - b.z) < 4.2) { const a = atan2(b.x - player.x, b.z - player.z) + chance() - .5, r = 7 + 6 * chance(); fly(b, { x: b.x + sin(a) * r, z: b.z + cos(a) * r }, 2.2, 6.5); }
        else if (!near || hypot(s.x - b.x, s.z - b.z) > 6 + b.i % 5) { if (!near) { b.state = 'gone'; b.wait = 3 * chance(); } else if ((b.wait -= dt) < 0) { fly(b, beside(b, s), 1.2 + chance(), 6); b.wait = chance() * 2; } }
        else if ((b.wait -= dt) < 0) { b.wait = .4 + 2.6 * chance(); b.face += 2.4 * (chance() - .5); const r = .12 + .3 * chance(); fly(b, { x: b.x + sin(b.face) * r, z: b.z + cos(b.face) * r }, .06, 1.1); b.hop = true; }
      } else {
        b.t += dt / b.long; const t = min(1, b.t), e = b.gone ? t : t * t * (3 - 2 * t), f = b.from, o = b.to, py = b.y, px = b.x, pz = b.z;
        b.x = mix(f.x, o.x, e); b.z = mix(f.z, o.z, e); b.y = mix(f.y, o.y, b.gone ? 1 - (1 - e) ** 2.2 : e) + b.high * 4 * e * (1 - e) * (b.gone ? .3 : 1); if (!b.gone) b.y = max(b.y, groundAt(b.x, b.z));
        const go = hypot(b.x - px, b.z - pz); if (go > .001) b.face = atan2(b.x - px, b.z - pz); b.nose = -.7 * clamp((b.y - py) / max(go, .01), -.8, 1); b.wings = b.hop ? 0 : min(1, b.wings + dt * 9); b.beat += dt * (46 - 14 * smooth(t, .2, .9));
        if (t >= 1) { b.hop = false; b.state = b.gone ? 'gone' : 'ground'; if (b.gone) b.wait = 6 * chance(); b.gone = false; b.nose = 0; }
      }
      const k = b.i * 4, size = b.state === 'gone' ? 0 : b.size * (b.gone ? 1 - smooth(b.t, .85, 1) : 1); if (size) seen++;
      at.array[k] = b.x; at.array[k + 1] = b.y + .035; at.array[k + 2] = b.z; at.array[k + 3] = size; way.array[k] = b.face; way.array[k + 1] = b.nose; way.array[k + 2] = b.wings; way.array[k + 3] = b.beat;
    }
    at.needsUpdate = way.needsUpdate = true; mesh.visible = seen > 0;
  }
  return { mesh, birds, update };
}
