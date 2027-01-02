// What you see from the hill: three villages, the Hollow Tower, copses, and the
// white cloud where the floor ends. Shapes to look at from far away, not places to enter yet.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Builder } from './build.js';
import { PLACES, GRANDPARENTS_FIELD, FLOOR_RADIUS } from './map.js';
import { HOUSES, INN, chimneyTop, treeSpot } from './town-plan.js';
import { shape, randomFrom, roll, southPath, curve, distanceTo, mix, smooth } from './land.js';
import { ROADS } from './map.js';

const WOOD = [0x8a6a48, 0x77583b, 0x94775a, 0x6c5440], ROOF = [0x6d5a48, 0x7d6448, 0x5c5149, 0x846a4a], STONE = 0x9a958a, DARK = 0x2b241d, PLASTER = [0xd8ccb2, 0xc9b999];
const roads = ROADS.map(r => curve(r, { step: 20 }));

function cottage(form) {
  const b = new Builder(), w = [9, 11, 8][form], d = [6.4, 7, 6][form], h = [2.7, 3.1, 4.6][form], wall = form === 1 ? PLASTER[0] : WOOD[form];
  b.box(0, -1.5, 0, w + .5, 2.3, d + .5, STONE).box(0, .8, 0, w, h - .8, d, wall);
  b.gable(w, h, form === 2 ? 3.6 : 3.9, d, .7, ROOF[form], wall);
  b.box(w * .28, h + 1, -d * .12, 1.1, 4.1, 1.1, 0x8b857a);
  b.box(form ? -w * .1 : w * .12, .1, d / 2 + .06, 1.2, 2.1, .1, DARK);
  for (const x of [-w * .32, w * .34]) b.box(x, 1.35, d / 2 + .05, 1, .95, .1, 0x3a3f42).box(x, 1.35, -d / 2 - .05, 1, .95, .1, 0x3a3f42);
  for (const s of [1, -1]) b.box(s * (w / 2 + .05), 1.35, 0, .1, .95, 1, 0x3a3f42);
  if (form === 1) for (const x of [-w / 2 + .15, 0, w / 2 - .15]) b.box(x, .8, d / 2 + .04, .25, h - .8, .1, WOOD[1]);
  if (form === 0) b.at(-w / 2 - 1.5, 0, 0).box(0, -1, 0, 3, 2.8, d * .7, WOOD[3]).face([[-1.9, 1.7, d * .4], [1.7, 2.9, d * .4], [1.7, 2.9, -d * .4], [-1.9, 1.7, -d * .4]], ROOF[2]).at(0, 0, 0);
  return b.geometry();
}

function settle(name, count, spread, random, out) {
  const { at: [e, n], radius } = PLACES[name], cx = e, cz = -n, plaza = name === 'bellwether' ? 27 : 13;
  const lanes = [southPath, ...roads];
  for (let tries = 0; tries < 2600 && count > 0; tries++) {
    const a = random() * 6.283, r = mix(plaza + 9, radius * .97, Math.sqrt(random())), x = cx + r * Math.sin(a), z = cz + r * Math.cos(a);
    if (out.some(h => Math.hypot(h.x - x, h.z - z) < spread)) continue;
    if (lanes.some(l => distanceTo(l, x, z) < 8.5)) continue;
    // Houses look toward the square, not quite in rows.
    out.push({ x, z, turn: Math.atan2(cx - x, cz - z) + (random() - .5) * .7 + (random() < .25 ? Math.PI / 2 : 0), form: Math.floor(random() * 3), size: .9 + .3 * random(), name });
    count--;
  }
}

function stoneWall(b, points, high = 1.15) {
  for (let i = 1; i < points.length; i++) {
    const [ax, az] = points[i - 1], [bx, bz] = points[i], l = Math.hypot(bx - ax, bz - az), y0 = shape(ax, az), y1 = shape(bx, bz), nx = (bz - az) / l * .35, nz = -(bx - ax) / l * .35;
    const c = i % 3 ? 0x958f83 : 0x857f74, p = (x, z, y, s, h) => [x + nx * s, y + h, z + nz * s];
    b.face([p(ax, az, y0, 1, -.5), p(bx, bz, y1, 1, -.5), p(bx, bz, y1, .7, high), p(ax, az, y0, .7, high)], c);
    b.face([p(bx, bz, y1, -1, -.5), p(ax, az, y0, -1, -.5), p(ax, az, y0, -.7, high), p(bx, bz, y1, -.7, high)], c);
    b.face([p(ax, az, y0, .7, high), p(bx, bz, y1, .7, high), p(bx, bz, y1, -.7, high), p(ax, az, y0, -.7, high)], 0xaaa498);
  }
}
const arc = (x, z, r, from, to, step = 5, wobble = 0) => {
  const n = Math.max(2, Math.ceil(Math.abs(to - from) * r / step));
  return Array.from({ length: n + 1 }, (_, i) => { const a = from + (to - from) * i / n, R = r + wobble * roll(a * 3 + x, r); return [x + R * Math.sin(a), z + R * Math.cos(a)]; });
};

function landmarks(houses) {
  const b = new Builder(), ground = (x, z, turn = 0) => b.at(x, shape(x, z), z, turn), random = randomFrom(9);
  // Low walls between the houses of the villages. Bellwether has its own (town.js); it still takes its turn
  // here, so that everything after it stays where it was.
  for (const h of houses) if (random() < .55) { const line = arc(h.x, h.z, 8.5 + 3 * random(), h.turn + 1.2 + random(), h.turn + 3.4 + 1.3 * random(), 3); if (h.name !== 'bellwether') stoneWall(b, line); }
  // Longfold: the round sheepfold and the long lambing shed.
  stoneWall(b, arc(-1960, 360, 21, .4, 6.4, 4), 1.4);
  ground(-1968, 318, .3).box(0, -1, 0, 24, 3.4, 8, WOOD[1]).gable(24, 2.4, 3.6, 8, .8, ROOF[1], WOOD[1]);
  // Eastfallow: the barn, the old stone hut in the first field, and its dark round patches.
  ground(1690, 545, -.3).box(0, -1.5, 0, 20, 7, 11, 0x8d6a4a).gable(20, 5.5, 5.6, 11, .9, ROOF[3], 0x8d6a4a);
  ground(GRANDPARENTS_FIELD.at[0], -GRANDPARENTS_FIELD.at[1], .2).box(0, -1, 0, 6, 3.6, 5, STONE).gable(6, 2.6, 2.4, 5, .5, ROOF[2], STONE);
  // Beamwright: a hall with only its frame up, and stacks of timber.
  ground(530, 2030, .35);
  for (let i = 0; i < 6; i++) {
    const x = -12.5 + i * 5;
    for (const z of [-6, 6]) b.box(x, 0, z, .7, 6.5, .7, 0xb48a5a);
    b.box(x, 6.2, 0, .5, .6, 12.6, 0xa87f52).box(x, 6.8, 0, .4, 4.2, .4, 0xb48a5a);
  }
  for (const [y, z] of [[6.6, -6], [6.6, 6], [11, 0]]) b.box(0, y, z, 27, .5, .5, 0xb48a5a);
  for (let i = 0; i < 9; i++) ground(500 + 60 * random(), 1970 + 40 * random(), random() * 3).box(0, 0, 0, 7, 1.4, 2.4, 0xb08a5e);
  // The top of the steel pillar beside the stairs from Floor 25.
  ground(6, -2204).prism(0, -1, 0, 3.4, 3.4, 5, 10, 0x4e5257, 0x5d6268);
  // Long pasture walls over the folds of the hills.
  b.at(0, 0, 0);
  for (let i = 0; i < 26; i++) {
    let a = random() * 6.283, r = 850 + 1900 * random(), x = r * Math.sin(a), z = r * Math.cos(a), way = random() * 6.283; const line = [];
    for (let k = 0, n = 18 + 34 * random(); k < n; k++) {
      if (Math.hypot(x, z) < 720 || Math.hypot(x, z) > 3500 || roads.some(l => distanceTo(l, x, z) < 9)) break;
      line.push([x, z]); way += (random() - .5) * .22 + (random() < .05 ? 1.2 : 0); x += 15 * Math.sin(way); z += 15 * Math.cos(way);
    }
    if (line.length > 8) stoneWall(b, line, 1.5);
  }
  return b.geometry();
}

// The labyrinth: old timber around steel, wrapped in dead roots, up to a meadow under the ceiling.
function hollowTower() {
  const b = new Builder(), [e, n] = PLACES.hollowTower.at, foot = PLACES.hollowTower.level, random = randomFrom(4);
  b.at(e, foot, -n);
  let y = -6, r = 32;
  for (let k = 0; k < 22; k++) {
    const h = 16, r1 = r - .22, planks = Array.from({ length: 7 }, () => new THREE.Color(0x7c6750).multiplyScalar(.7 + .45 * random()));
    b.prism(0, y, 0, r, r1, h - 1.6, 26, planks).prism(0, y + h - 1.6, 0, r1 + 1.1, r1 + 1.1, 1.6, 26, k % 3 ? 0x5d5044 : 0x43474b);
    y += h; r = r1;
  }
  for (let i = 0; i < 9; i++) { const a = i * 2 * Math.PI / 9; b.at(e + 31.5 * Math.sin(a), foot, -n + 31.5 * Math.cos(a), a).box(0, -4, 0, 2.2, 346, 2.4, 0x3f4448); }
  for (let i = 0; i < 5; i++) for (let k = 0; k < 60; k++) { // roots climbing the steel
    const a = i * 1.3 + k * .045 + .25 * Math.sin(k * .3 + i), s = 1 - k / 66;
    b.at(e + (32.5 - k * .06) * Math.sin(a), foot + k * 4.6 - 3, -n + (32.5 - k * .06) * Math.cos(a), a).box(0, 0, 0, 3.4 * s + .7, 5.6, 2.8 * s + .6, 0x54463a);
  }
  b.at(e, foot, -n).prism(0, 346, 0, 28.5, 27, 1.6, 26, 0x55694a, 0x6f8d3f);
  return b.geometry();
}

// One tree seen from far away: a lumpy crown on a short trunk. Lone trees get three lobes.
function farTree(lobes) {
  const position = [], color = [], v = new THREE.Vector3();
  for (const [ox, oy, oz, size] of lobes) {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const lump = 1 + .22 * roll(v.x * 2.1 + v.y + ox * 3, v.z * 2.1 - v.y) + .10 * roll(v.x * 5 + 3, v.z * 5 + v.y * 4), s = .50 + .50 * smooth(v.y * size + oy - 1.45, -.9, .8);
      position.push(ox + v.x * lump * size, oy + v.y * lump * size * (v.y > 0 ? 1.08 : .80), oz + v.z * lump * size); color.push(s, s, s * .96);
    }
  }
  const crown = position.length, turn = i => i * 2 * Math.PI / 5;
  for (let i = 0; i < 5; i++) {
    const [a, b] = [turn(i), turn(i + 1)], low = .15, high = .09, foot = t => [low * Math.sin(t), -.25, low * Math.cos(t)], top = t => [high * Math.sin(t), 1, high * Math.cos(t)];
    for (const q of [foot(a), foot(b), top(b), foot(a), top(b), top(a)]) { position.push(...q); color.push(1, .48, 1.5); }
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g = mergeVertices(g, 1e-3); g.computeVertexNormals();
  return g;
}

const cloudGLSL = `
  float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
  float puff(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+17.;a*=.5;}return s;}`;

export function createFar(scene) {
  const random = randomFrom(260), houses = [];
  settle('bellwether', 58, 13.5, random, houses);
  settle('longfold', 15, 18, random, houses); settle('eastfallow', 16, 18, random, houses); settle('beamwright', 14, 17, random, houses);
  HOUSES.forEach((h, i) => Object.assign(houses[i], h)); // Bellwether's real plan. It was laid out here too, so that the villages and woods stay where they were
  const solid = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: THREE.DoubleSide }), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), t = new THREE.Vector3();
  for (let form = 0; form < 3; form++) {
    const mine = houses.filter(h => h.form === form), mesh = new THREE.InstancedMesh(cottage(form), solid, mine.length);
    let n = 0; for (const h of mine) {
      const tone = .82 + .3 * random(); if (h.name === 'bellwether') continue;
      mesh.setMatrixAt(n, m.compose(t.set(h.x, shape(h.x, h.z), h.z), q.setFromAxisAngle(up, h.turn), s.setScalar(h.size)));
      mesh.setColorAt(n++, new THREE.Color().setScalar(tone));
    }
    mesh.count = n; mesh.name = 'Cottages ' + form; mesh.computeBoundingSphere(); scene.add(mesh);
  }
  for (const [name, geometry] of [['Landmarks', landmarks(houses)], ['Hollow Tower', hollowTower()]]) { const mesh = new THREE.Mesh(geometry, solid); mesh.name = name; scene.add(mesh); }

  // Copses in the folds. None on the great hill: its tree stands alone.
  const trees = [], lone = [], garden = [], flats = Object.values(PLACES);
  const open = (x, z) => {
    const r = Math.hypot(x, z);
    return r > 720 && r < 3620 && z > -3050 && Math.hypot(x - 1640, z - 480) > 430
      && flats.every(p => Math.hypot(x - p.at[0], z + p.at[1]) > p.radius * 1.3)
      && [southPath, ...roads].every(l => distanceTo(l, x, z) > 14);
  };
  // Real woods with an inside and an edge, and a few old trees standing by themselves.
  for (let w = 0; w < 96; w++) {
    const a = random() * 6.283, r = 860 + 2650 * Math.sqrt(random()), cx = r * Math.sin(a), cz = r * Math.cos(a), long = 34 + 95 * random() ** 1.6, wide = long * (.35 + .4 * random()), turn = random() * 3.14;
    for (let i = 0, n = long * wide / 105; i < n; i++) {
      const b = random() * 6.283, d = Math.sqrt(random()), u = long * d * Math.cos(b), v = wide * d * Math.sin(b), x = cx + u * Math.cos(turn) - v * Math.sin(turn), z = cz + u * Math.sin(turn) + v * Math.cos(turn);
      if (open(x, z)) trees.push([x, z, (4.6 + 3.2 * random()) * (1.12 - .35 * d * d)]);
    }
  }
  for (let i = 0; i < 170; i++) { const a = random() * 6.283, r = 780 + 2700 * Math.sqrt(random()), x = r * Math.sin(a), z = r * Math.cos(a); if (open(x, z)) lone.push([x, z, 4 + 2.6 * random()]); }
  for (const h of houses) if (random() < .3) { const a = h.turn + 2 + 2 * random(), [x, z] = h.name === 'bellwether' ? treeSpot(h, a) ?? [h.x, h.z] : [h.x + 11 * Math.sin(a), h.z + 11 * Math.cos(a)], tree = [x, z, 2.4 + 1.3 * random()]; lone.push(tree); if (h.name === 'bellwether') garden.push(tree); }
  const leaves = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), tint = new THREE.Color();
  const plant = (name, list, lobes) => {
    if (!list.length) return;
    const wood = new THREE.InstancedMesh(farTree(lobes), leaves, list.length);
    list.forEach(([x, z, size], i) => {
      wood.setMatrixAt(i, m.compose(t.set(x, shape(x, z), z), q.setFromAxisAngle(up, i * 2.4), s.set(size * (.85 + .3 * random()), size * (.85 + .3 * random()), size)));
      wood.setColorAt(i, tint.setRGB(.085 + .055 * random(), .140 + .055 * random(), .036));
    });
    wood.name = name; wood.computeBoundingSphere(); scene.add(wood); return wood;
  };
  // Woods are grouped by direction, so the ones behind you cost nothing.
  for (let k = 0; k < 8; k++) plant('Woods ' + k, trees.filter(([x, z]) => Math.floor((Math.atan2(x, z) / Math.PI + 1) * 4) % 8 === k), [[0, 1.45, 0, 1]]);
  const loneTrees = plant('Lone trees', lone, [[.05, 1.62, 0, .82], [-.55, 1.22, .22, .62], [.52, 1.12, -.25, .60]]);

  // Smoke from the chimneys. Each puff leaves the chimney narrow, rises, leans with the wind and thins out. From
  // far off a few threads show over each place; in the town more chimneys smoke, seen only from close by.
  const puffs = 24, seats = [], ways = [], smokes = ([x, y, z], more) => { for (let k = 0; k < puffs; k++) { seats.push(x, y, z, k / puffs + random() * .02); ways.push(more); } };
  houses.forEach((h, i) => { if (h.name === 'bellwether') { if (i % 6 && i % 2) return; const [x, up, z] = chimneyTop(h); smokes([x, shape(h.x, h.z) + up, z], i % 6 ? 1 : 0); } else if (i % 5 === 0) smokes([h.x, shape(h.x, h.z) + 7.4 * h.size, h.z], 0); });
  { const [x, up, z] = chimneyTop(INN); smokes([x, shape(INN.x, INN.z) + up, z], 0); }
  const smoke = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1));
  smoke.setAttribute('seat', new THREE.InstancedBufferAttribute(new Float32Array(seats), 4)); smoke.setAttribute('more', new THREE.InstancedBufferAttribute(new Float32Array(ways), 1)); smoke.instanceCount = seats.length / 4;
  const haze = { uTime: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) }, uFog: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color() }, uDensity: { value: .0002 } };
  const smokeMesh = new THREE.Mesh(smoke, new THREE.ShaderMaterial({ uniforms: haze, transparent: true, depthWrite: false, vertexShader: `
    attribute vec4 seat;attribute float more;uniform float uTime;varying vec2 vUv;varying float vAge;varying float vSeed;varying float vFar;varying float vThere;
    void main(){vUv=uv-.5;float age=fract(seat.w+uTime*.017);vAge=age;vSeed=seat.x+seat.w*30.;
      vThere=mix(1.,.8*(1.-smoothstep(90.,170.,distance(seat.xyz,cameraPosition))),more);
      vec3 c=seat.xyz+vec3(age*age*30.+sin(age*7.+seat.x)*1.3*min(1.,age*6.),52.*pow(age,1.65),age*age*17.); // slow at first, so the puffs overlap
      vec4 v=viewMatrix*vec4(c,1.);v.xy+=position.xy*(.75+age*12.5);vFar=-v.z;gl_Position=vThere<.01?vec4(2.,2.,2.,1.):projectionMatrix*v;}`, fragmentShader: `
    varying vec2 vUv;varying float vAge;varying float vSeed;varying float vFar;varying float vThere;uniform vec3 uLight,uFog;uniform float uDensity;${cloudGLSL}
    void main(){float r=length(vUv)*2.,a=(1.-smoothstep(.1,1.,r))*(.45+.9*puff(vUv*3.+vSeed));
      a*=vThere*.22*smoothstep(0.,.02,vAge)*(1.-smoothstep(.35,1.,vAge));gl_FragColor=vec4(mix(uFog,uLight*.8,exp(-pow(vFar*uDensity,2.))),a);}` }));
  smokeMesh.name = 'Smoke'; smokeMesh.frustumCulled = false; smokeMesh.renderOrder = 3; scene.add(smokeMesh);

  // Where the floor ends there is only white cloud. It also covers the low strip of sky that
  // still follows real time, just above the horizon.
  const R = FLOOR_RADIUS - 8, bank = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1, 96, 1, true), new THREE.ShaderMaterial({ uniforms: haze, transparent: true, depthWrite: false, side: THREE.BackSide, vertexShader: `
    varying vec3 vAt;void main(){vAt=vec3(position.x,mix(-260.,1150.,uv.y),position.z);gl_Position=projectionMatrix*viewMatrix*vec4(vAt,1.);}`, fragmentShader: `
    varying vec3 vAt;uniform float uTime;uniform vec3 uLight,uFog,uSun,uSunColor;${cloudGLSL}
    float heap(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){float v=n(p);s+=a*(1.-abs(2.*v-1.));p=p*2.07+vec2(17.,9.);a*=.52;}return s;}
    vec2 bank(vec2 p){return vec2(puff(vec2(p.x*.85+3.,1.)),puff(p*3.1)*.55+heap(p*2.3)*.45);}
    void main(){
      float lift=(vAt.y-cameraPosition.y)/length(vAt.xz-cameraPosition.xz);
      float around=atan(vAt.x,vAt.z);vec2 p=vec2(around*4.2+uTime*.0011,lift*4.);
      vec2 shape=bank(p);
      // Due north the ring closes. Both ends fade into each other there, so no seam shows.
      float seam=.5*smoothstep(2.85,3.1416,abs(around));if(seam>0.)shape=mix(shape,bank(p-vec2(sign(around)*26.3894,0.)),seam);
      float broad=shape.x,lump=shape.y;
      // The shared sky's own dome ends 360 m up, near the rim. Everything below that line must be cloud.
      float least=(396.-cameraPosition.y)/length(vAt.xz-cameraPosition.xz);
      float top=least+.105*smoothstep(.30,.72,broad)*(.55+.45*lump)+.024*lump,edge=top-lift;
      float cover=smoothstep(-.004,.013+.02*n(p*5.),edge);
      // Relief: the side of each heap that faces the sun is bright, the foot of the bank melts into haze.
      vec3 dir=normalize(vAt-cameraPosition),side=normalize(vec3(-dir.z,0.,dir.x));
      vec2 toward=normalize(vec2(dot(uSun,side),uSun.y*1.2+.2))*.07;
      float beside=bank(p+toward).y;if(seam>0.)beside=mix(beside,bank(p+toward-vec2(sign(around)*26.3894,0.)).y,seam);
      float relief=clamp(.55+2.4*(lump-beside),0.,1.),high=smoothstep(.0,.13,lift);
      vec3 shade=mix(uFog*.95,uFog*.80+uLight*.12,high),bright=uLight*1.12;
      vec3 cloud=mix(shade,bright,(.22+.68*relief)*(.35+.65*high));
      // A low sun shines through the bank: a bright heart, and a wide glow around it.
      float toSun=max(0.,dot(dir,uSun)),lowSun=1.-smoothstep(.10,.30,uSun.y);
      cloud+=uSunColor*(pow(toSun,6.)*(.05+.10*lowSun)+lowSun*(pow(toSun,60.)*.34+pow(toSun,900.)*1.6)*(.55+.45*relief));
      gl_FragColor=vec4(cloud,cover);}` }));
  bank.name = 'Cloud at the rim'; bank.frustumCulled = false; bank.renderOrder = 1; scene.add(bank);
  return {
    houses: [...houses, INN], trees, garden, lumps: { mesh: loneTrees, first: garden.map(t => lone.indexOf(t)), matrices: garden.map(t => { const m4 = new THREE.Matrix4(); loneTrees.getMatrixAt(lone.indexOf(t), m4); return m4; }) }, // the trees by the houses (garden.js)
    update(time, light, fog) {
      haze.uTime.value = time; haze.uFog.value.copy(fog.color); haze.uDensity.value = fog.density;
      haze.uSun.value.copy(light.sunDir); haze.uSunColor.value.copy(light.keyColor).multiplyScalar(light.isMoon ? 0 : light.keyIntensity);
      haze.uLight.value.copy(light.keyColor).multiplyScalar(light.keyIntensity * (light.isMoon ? .15 : .26)).add(haze.uFog.value.clone().multiplyScalar(.6));
    },
  };
}
