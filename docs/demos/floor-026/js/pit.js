// What a hole looks like: walls of soil, dead roots, riveted steel at the bottom, and the turf that fell in.
// All of the day's holes are one mesh, and their falling pieces another.
import * as THREE from 'three';
import { landAt, mix, smooth, hash, roll } from './land.js';
import { landUniforms, toneGLSL } from './ground.js';
import { edgeAt, MOST } from './hollows.js';

const { sin, cos, hypot, atan2, PI, min, max, sqrt } = Math;
const AROUND = 52;
class Heap {
  constructor(names) { this.a = Object.fromEntries(names.map(([n, size]) => [n, { size, list: [] }])); this.index = []; this.count = 0; }
  put(values) { for (const n in this.a) this.a[n].list.push(...values[n]); return this.count++; }
  geometry() { const g = new THREE.BufferGeometry(); for (const n in this.a) g.setAttribute(n, new THREE.Float32BufferAttribute(this.a[n].list, this.a[n].size)); g.setIndex(this.index); return g; }
}
function normals(heap, from, start) { // smooth normals for the vertices added since `from`
  const p = heap.a.position.list, n = heap.a.normal.list; for (let i = from * 3; i < n.length; i++) n[i] = 0;
  for (let i = start; i < heap.index.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => heap.index[i + k] * 3), u = [0, 1, 2].map(k => p[b + k] - p[a + k]), v = [0, 1, 2].map(k => p[c + k] - p[a + k]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) n[q + k] += m[k];
  }
  for (let i = from * 3; i < n.length; i += 3) { const l = hypot(n[i], n[i + 1], n[i + 2]) || 1; for (let k = 0; k < 3; k++) n[i + k] /= l; }
}

// kind: 0 soil and steel, 2 root, 3 turf. more: [how far out, metres below the edge, sky seen, kind]
function digOut(heap, s) {
  const at = (a, k) => { const R = s.r * edgeAt(a, s.seed) * k; return [s.x + R * cos(a), s.z + R * sin(a)]; }, rim = a => landAt(...at(a, 1));
  const from = heap.count, start = heap.index.length, id = [s.id];
  // Walls: the turf hangs over, the soil has crumbled away under it.
  const rings = [[1.05, 0, 1], [1.0, 0, 1], [.985, .16, .92], [1.0, .34, .66], [1.05, .62, .50], [1.045, .30, .42, 1], [1.0, .55, .34, 1], [.965, .80, .27, 1], [.90, 1, .24, 1]];
  rings.forEach(([k, v, sky, share], row) => {
    for (let i = 0; i <= AROUND; i++) {
      const a = i / AROUND * 2 * PI, top = rim(a), w = i === AROUND ? 0 : i, q = row > 2 ? .030 * roll(w * .9 + s.seed * 9, row * 1.7) + .018 * roll(w * 2.3 + 7, row * 3.1 + s.seed) : 0;
      const [x, z] = at(a, k + q), low = s.floor + s.bank(min(.92, k)), y = share ? mix(top - .62, low, v) : top - v - (row > 1 ? 0 : row ? -.007 : .06); // a hair above the grass at the edge, and tucked under it behind
      heap.put({ position: [x, y, z], normal: [0, 0, 0], more: [k, top - y, sky, 0], pit: id }); if (row && i) { const c = heap.count - 1, W = AROUND + 1; heap.index.push(c - W - 1, c - 1, c - W, c - W, c - 1, c); }
    }
  });
  for (const k of [.72, .5, .3, .12]) for (let i = 0; i <= AROUND; i++) { const a = i / AROUND * 2 * PI, [x, z] = at(a, k); heap.put({ position: [x, s.under ? s.floor + s.bank(k) + .05 * roll(x * 1.3, z * 1.3) : s.floor, z], normal: [0, 0, 0], more: [k, rim(a) - s.floor, mix(.40, .26, k), 0], pit: id }); if (i) { const c = heap.count - 1, W = AROUND + 1; heap.index.push(c - W - 1, c - 1, c - W, c - W, c - 1, c); } }
  const mid = heap.put({ position: [s.x, s.floor, s.z], normal: [0, 0, 0], more: [0, landAt(s.x, s.z) - s.floor, .42, 0], pit: id }); for (let i = 1; i <= AROUND; i++) { const c = mid - AROUND - 1 + i; heap.index.push(c - 1, mid, c); }
  normals(heap, from, start);
  // Grass bending over the edge.
  for (let i = 0; i < 190; i++) {
    const a = (i + hash(i, 3)) / 190 * 2 * PI, w = .010 + .009 * hash(i, 4), long = .10 + .24 * hash(i, 5), [x, z] = at(a, 1.004), top = rim(a), up = hash(i, 6) < .4, T = [-sin(a), cos(a)], [tx, tz] = at(a + .02 * (hash(i, 7) - .5), 1 - long * .55 / s.r), more = [1, 0, 1, 3], n = [-cos(a) * .3, .9, -sin(a) * .3];
    const p = heap.put({ position: [x - T[0] * w, top - .02, z - T[1] * w], normal: n, more, pit: id }), q = heap.put({ position: [x + T[0] * w, top - .02, z + T[1] * w], normal: n, more, pit: id }), r = heap.put({ position: [tx, top + (up ? long * .7 : -long * .9), tz], normal: n, more: [1, up ? 0 : .3, 1, 3], pit: id }); heap.index.push(p, q, r);
  }
  // Dead roots: thin ones hang from the edge, one thick one leads out.
  const root = (points, r0, r1, sides) => {
    const f = heap.count, st = heap.index.length, X = new THREE.Vector3(), Y = new THREE.Vector3(), T = new THREE.Vector3(), Z = new THREE.Vector3(.3, .2, .9).normalize();
    points.forEach((p, i) => { const b = points[min(points.length - 1, i + 1)], a = points[max(0, i - 1)], r = mix(r0, r1, i / (points.length - 1)) * (1 + .18 * roll(i * 1.3 + p[0], p[2])); T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); X.crossVectors(T, Z).normalize(); Y.crossVectors(T, X);
      const deep = max(0, landAt(p[0], p[2]) - p[1]); for (let j = 0; j < sides; j++) { const w = j / sides * 2 * PI; heap.put({ position: [p[0] + (X.x * cos(w) + Y.x * sin(w)) * r, p[1] + (X.y * cos(w) + Y.y * sin(w)) * r, p[2] + (X.z * cos(w) + Y.z * sin(w)) * r], normal: [0, 0, 0], more: [s.k(p[0], p[2]), deep, mix(1, .34, smooth(deep, 0, 4)), 2], pit: id }); if (i) { const c = heap.count - 1, o = f + (i - 1) * sides + j, n = f + (i - 1) * sides + (j + 1) % sides; heap.index.push(o, n, c, n, f + i * sides + (j + 1) % sides, c); } } });
    normals(heap, f, st);
  };
  for (let i = 0; i < 9; i++) {
    const a = s.rootAt + .5 + (i + .7 * hash(i, 21 + s.id)) / 9 * 5.3, long = 1.2 + 2.6 * hash(i, 22 + s.id), top = rim(a), pts = []; // from inside the wall, out and down
    for (let k = 0; k <= 6; k++) { const t = k / 6, [x, z] = at(a + .10 * sin(t * 4 + i) * t, 1.05 - (.10 + .10 * hash(i, 23)) * sin(t * 2.2) + .02 * t); pts.push([x, top - .45 - long * t ** 1.3, z]); } root(pts, .055 + .05 * hash(i, 24), .008, 4);
  }
  const way = []; for (let k = 0; k <= 16; k++) { const u = k / 16, p = s.climb(u), out = .30 + .1 * sin(u * 9), over = smooth(u, .84, 1); way.push([p.x + sin(p.facing) * out * (1 - over), p.y + mix(.25 - .55 * (1 - smooth(u, 0, .12)), .62, smooth(u, .05, .8)) * (1 - over) + .10 * over, p.z + cos(p.facing) * out * (1 - over)]); }
  for (let k = 1; k <= 4; k++) { const [x, z] = at(s.rootAt + .05 * k * sin(s.seed), 1.14 + .10 * k); way.push([x, landAt(x, z) + .10 - .07 * k, z]); }
  for (let n = 0; n < 2; n++) for (let k = 1; k < way.length - 1; k++) way[k] = way[k].map((v, j) => v * .5 + (way[k - 1][j] + way[k + 1][j]) * .25); // no sharp bends
  root(way, .17, .12, 7);
  for (let i = 0; i < 6; i++) { const b = way[3 + i * 2], side = i % 2 ? 1 : -1, T = [-sin(s.rootAt) * side, cos(s.rootAt) * side], l = .9 + .8 * hash(i, 31), pts = []; for (let k = 0; k <= 4; k++) { const t = k / 4; pts.push([b[0] + T[0] * l * t + cos(s.rootAt) * .25 * t, b[1] + .3 * sin(t * 3) - .2 * t, b[2] + T[1] * l * t + sin(s.rootAt) * .25 * t]); } root(pts, .06, .012, 4); } // rungs, more or less
}

// The turf that falls: the round cut into uneven pieces.
function breakUp(heap, s) {
  const count = 22, seeds = Array.from({ length: count }, (_, i) => { const k = sqrt((i + .5) / count) * .94, a = i * 2.39996 + s.seed + .5 * hash(i, 41 + s.id), R = s.r * edgeAt(a, s.seed) * k; return [R * cos(a), R * sin(a)]; });
  seeds.forEach(([sx, sz], n) => {
    let shape = Array.from({ length: 40 }, (_, i) => { const a = i / 40 * 2 * PI, R = s.r * edgeAt(a, s.seed) * .998; return [R * cos(a), R * sin(a)]; });
    seeds.forEach(([ox, oz], m) => { // keep the side nearer to this piece
      if (m === n || !shape.length) return; const nx = ox - sx, nz = oz - sz, d = (ox * ox + oz * oz - sx * sx - sz * sz) / 2, out = [], side = ([x, z]) => x * nx + z * nz - d;
      shape.forEach((p, i) => { const q = shape[(i + 1) % shape.length], a = side(p), b = side(q); if (a <= 0) out.push(p); if (a * b < 0) { const t = a / (a - b); out.push([mix(p[0], q[0], t), mix(p[1], q[1], t)]); } }); shape = out;
    });
    if (shape.length < 3) return;
    const mx = shape.reduce((t, p) => t + p[0], 0) / shape.length, mz = shape.reduce((t, p) => t + p[1], 0) / shape.length, X = s.x + mx, Z = s.z + mz, my = landAt(X, Z), k = hypot(mx, mz) / s.r, thick = .5 + .5 * hash(n, 43);
    const lies = s.floor + s.bank(min(.9, k)) + thick * .55, a = atan2(mz, mx), late = .30 * hash(n, 44) + .10 * (1 - cos(a - s.from));
    const mid = [X, my, Z], turn = [hash(n, 45) - .5, .3 * (hash(n, 46) - .5), hash(n, 47) - .5, late], rest = [my - lies, .35 + .50 * hash(n, 48), k < .42 ? 1 : hash(n, 49) < .25 ? .6 : 0, s.id];
    const put = (x, y, z, nm, soil) => heap.put({ position: [x - mx, y - my, z - mz], normal: nm, mid, turn, rest, soil: [soil] }), top = (p, in_ = 1) => { const x = mx + (p[0] - mx) * in_, z = mz + (p[1] - mz) * in_; return [x, landAt(s.x + x, s.z + z), z]; };
    const c = put(mx, my, mz, [0, 1, 0], 0), ring = shape.map(p => { const [x, y, z] = top(p); return put(x, y, z, [0, 1, 0], 0); }); ring.forEach((v, i) => heap.index.push(c, ring[(i + 1) % ring.length], v));
    shape.forEach((p, i) => { const q = shape[(i + 1) % shape.length], ex = q[0] - p[0], ez = q[1] - p[1], l = hypot(ex, ez) || 1, nm = [ez / l, -.25, -ex / l]; const [x0, y0, z0] = top(p), [x1, y1, z1] = top(q), lo = (w, y) => { const [x, , z] = top(w, .72); return [x, y - thick * (.8 + .4 * hash(i, n)), z]; }, A = put(x0, y0, z0, nm, .4), B = put(x1, y1, z1, nm, .4), C = put(...lo(p, y0), nm, 1), D = put(...lo(q, y1), nm, 1), E = put(mx, my - thick * 1.25, mz, [0, -1, 0], 1); heap.index.push(A, B, C, B, D, C, C, D, E); });
    for (let i = 0; i < 22; i++) { const p = shape[i % shape.length], w = sqrt(hash(i, n + 60)) * .95, x = mix(mx, p[0], w), z = mix(mz, p[1], w), y = landAt(s.x + x, s.z + z), b = hash(i, n + 61) * 6.28, h = .10 + .16 * hash(i, n + 62); const f = put(x - .011 * cos(b), y, z - .011 * sin(b), [0, 1, 0], -1), g = put(x + .011 * cos(b), y, z + .011 * sin(b), [0, 1, 0], -1), t = put(x + .10 * sin(b), y + h, z - .10 * cos(b), [0, 1, 0], -1); heap.index.push(f, g, t); }
  });
}

const shared = { uFallen: { value: new Float32Array(MOST).fill(-1) }, uRider: { value: Array.from({ length: MOST }, () => new THREE.Vector3()) }, // where you stood, if you went down with it
  uSunWay: { value: new THREE.Vector3(0, 1, 0) } };
const pitLight = /* glsl */ `
  uniform vec3 uSunWay;uniform vec4 uPits[${MOST}];
  // Sunlight reaches the bottom only where it comes in over the edge.
  float sunInPit(vec3 at,float deep,int which){vec2 out_=(at.xz-uPits[which].xy+uSunWay.xz/max(uSunWay.y,.02)*deep)/uPits[which].z;return 1.-smoothstep(.90,1.04,length(out_));}`;

export function createPits(scene) {
  const wall = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide }), lump = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide });
  wall.customProgramCacheKey = () => 'f026-pit'; lump.customProgramCacheKey = () => 'f026-lump';
  wall.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, landUniforms, shared);
    shader.vertexShader = `attribute vec4 more;attribute float pit;uniform float uFallen[${MOST}];varying vec4 vMore;varying vec3 vAt;flat varying int vPit;\n` + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMore=more;vAt=position;vPit=int(pit+.5);')
      .replace('#include <project_vertex>', '#include <project_vertex>\nif(uFallen[vPit]<0.)gl_Position=vec4(2.,2.,2.,1.);');
    shader.fragmentShader = `varying vec4 vMore;varying vec3 vAt;flat varying int vPit;${toneGLSL}${pitLight}
      float steelShare;\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `
        vec3 q=vAt;float kind=vMore.w,round_=atan(q.z-uPits[vPit].y,q.x-uPits[vPit].x)*uPits[vPit].z;vec2 u=vMore.x>.86&&kind<.5?vec2(round_,q.y*1.15):q.xz+q.y*.4; // walls are read along the wall
        float grain=turfNoise(u*2.3)*.40+turfNoise(u*7.1+3.)*.32+turfNoise(u*19.+7.)*.28;
        steelShare=0.;vec3 tone;
        if(kind>2.5)tone=turfTone(q.xz,0.)*(1.1-.5*vMore.y);
        else if(kind>1.5)tone=mix(vec3(.105,.082,.060),vec3(.27,.235,.19),grain)*(.75+.5*turfNoise(vec2(q.y*11.,q.x*3.+q.z*3.)));
        else{
          // Dark topsoil full of fine roots, then paler earth in uneven bands, with stones in it.
          float band=turfNoise(vec2(q.y*2.2+turfNoise(q.xz*.6)*1.4,3.));
          tone=mix(mix(vec3(.150,.110,.072),vec3(.235,.185,.128),band),vec3(.060,.044,.030),1.-smoothstep(.25,.85,vMore.y+.3*(grain-.5)))*(.45+1.05*grain);
          float stone=turfNoise(u*vec2(2.1,2.9)+11.);tone*=1.-.45*smoothstep(.78,.84,stone);tone=mix(tone,vec3(.205,.180,.145)*(.55+.8*grain),smoothstep(.83,.855,stone)*step(.9,vMore.y));
          // The bottom: riveted plates, with soil spilled over them.
          steelShare=(1.-smoothstep(.34,.60,vMore.x+.34*(turfNoise(q.xz*1.1+4.)-.5)))*step(vMore.x,.72);
          vec2 g=q.xz/vec2(2.4,1.5);g.x+=.5*mod(floor(g.y),2.);vec2 e=abs(fract(g)-.5)*vec2(2.4,1.5),gap=vec2(1.2,.75)-e;float seam=min(gap.x,gap.y);
          vec2 cell=fract(q.xz/.20)-.5;float rivet=(1.-smoothstep(.13,.19,length(cell)))*step(.05,seam)*(1.-step(.17,seam));
          float rust=smoothstep(.45,.75,turfNoise(q.xz*2.3)*.6+grain*.4);
          vec3 steel=mix(vec3(.105,.115,.125),vec3(.150,.075,.040),rust)*(.7+.5*grain);steel=mix(steel,steel*1.7+.02,rivet);steel*=1.-.85*(1.-smoothstep(.008,.022,seam));
          tone=mix(tone,steel,steelShare);
        }
        diffuseColor.rgb=tone;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(1.,.46,steelShare);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=.55*steelShare;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {float sun=vMore.y<.02?1.:sunInPit(vAt,vMore.y,vPit),sky=mix(.62,1.,vMore.z*vMore.z);
        reflectedLight.directDiffuse*=sun;reflectedLight.directSpecular*=sun;reflectedLight.indirectDiffuse*=sky*mix(vec3(1.75,1.42,1.08),vec3(1.),step(vMore.y,.02)*step(vMore.w,1.));reflectedLight.indirectSpecular*=sky;}`); // light thrown from one wall to another turns warm
  };
  lump.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, landUniforms, shared);
    shader.vertexShader = `attribute vec3 mid;attribute vec4 turn,rest;attribute float soil;uniform float uFallen[${MOST}];uniform vec3 uRider[${MOST}];varying float vSoil,vDeep;varying vec3 vWas,vNow;flat varying int vPit;
      mat3 about(vec3 a,float w){float c=cos(w),s=sin(w),t=1.-c;return mat3(t*a.x*a.x+c,t*a.x*a.y+s*a.z,t*a.x*a.z-s*a.y,t*a.x*a.y-s*a.z,t*a.y*a.y+c,t*a.y*a.z+s*a.x,t*a.x*a.z+s*a.y,t*a.y*a.z-s*a.x,t*a.z*a.z+c);}\n` + shader.vertexShader
      .replace('#include <beginnormal_vertex>', `
        vPit=int(rest.w+.5);float time=uFallen[vPit],ride=uRider[vPit].z,under_=ride*(1.-smoothstep(1.6,2.6,distance(mid.xz,uRider[vPit].xy))),since=max(0.,time-turn.w*(1.-ride)),lands=sqrt(rest.x/4.905),share=min(1.,since/lands);
        mat3 spin=about(normalize(turn.xyz+vec3(.01,0.,.01)),rest.y*mix(share*(1.6-.6*share),share*share*share,ride)*(1.+.10*sin(share*9.))*(1.-.92*under_)); // the piece somebody rides stays nearly level
        vec3 objectNormal=spin*normal;`)
      .replace('#include <begin_vertex>', `
        float crumbled=1.-max(rest.z,under_)*smoothstep(-.12*under_,.35-.20*under_,since-lands); // what you land on goes to pieces
        vec3 transformed=mid+spin*(position*mix(1.,.86,share)*crumbled)-vec3(0.,min(rest.x,4.905*since*since)+.35*(1.-crumbled)+.16*ride*smoothstep(0.,.3,since)*(1.-share),0.);
        vSoil=soil;vWas=mid+position;vNow=transformed;vDeep=min(rest.x,4.905*since*since);`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nif(time<0.||crumbled<.02)gl_Position=vec4(2.,2.,2.,1.);');
    shader.fragmentShader = `varying float vSoil,vDeep;varying vec3 vWas,vNow;flat varying int vPit;${toneGLSL}${pitLight}\n` + shader.fragmentShader
      .replace('#include <color_fragment>', `
        float grain=turfNoise(vWas.xz*5.3)*.4+turfNoise(vWas.xz*17.+vWas.y*13.)*.6;
        vec3 turf=turfTone(vWas.xz,0.)*(.34+.62*grain)*cloudShade(vWas.xz),earth=mix(vec3(.060,.042,.026),vec3(.185,.130,.078),smoothstep(.35,1.,vSoil))*(.45+1.05*grain);
        diffuseColor.rgb=vSoil<-.5?turfTone(vWas.xz,0.)*.95:mix(turf,earth,smoothstep(.02,.25,vSoil));`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        {float sun=vDeep<.2?1.:sunInPit(vNow,vDeep,vPit),sky=mix(1.,.95,smoothstep(0.,4.5,vDeep));
        reflectedLight.directDiffuse*=sun;reflectedLight.directSpecular*=sun;reflectedLight.indirectDiffuse*=sky*mix(vec3(1.),vec3(1.6,1.36,1.10),smoothstep(0.,3.,vDeep));reflectedLight.indirectSpecular*=sky;}`);
  };
  const holes = new THREE.Mesh(new THREE.BufferGeometry(), wall), lumps = new THREE.Mesh(new THREE.BufferGeometry(), lump); holes.name = 'Holes'; lumps.name = 'Fallen turf';
  for (const m of [holes, lumps]) { m.frustumCulled = false; m.receiveShadow = true; m.visible = false; scene.add(m); }

  // Dust, thrown up when the soil hits the steel.
  const PUFFS = 64, puff = new THREE.InstancedBufferGeometry(), seat = new Float32Array(PUFFS * 4).map((_, i) => hash(i, 71));
  puff.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); puff.setIndex([0, 1, 2, 0, 2, 3]); puff.setAttribute('seat', new THREE.InstancedBufferAttribute(seat, 4)); puff.instanceCount = PUFFS;
  const dust = new THREE.Mesh(puff, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uAt: { value: new THREE.Vector4() }, uTop: { value: 0 }, uLight: { value: new THREE.Color() } }, vertexShader: `
    attribute vec4 seat;uniform float uT,uTop;uniform vec4 uAt;varying vec2 vUv;varying float vMuch;
    void main(){float t=max(0.,uT-.75-.5*seat.w),life=3.2+3.4*seat.z,k=t/life,a=seat.x*6.2832,r=sqrt(seat.y)*uAt.z*(.75+.45*k);
      vec3 c=vec3(uAt.x+r*cos(a)+1.3*t*.35,mix(uAt.w+.6,uTop+1.6+2.6*seat.z,1.-exp(-t*(1.1+.8*seat.w))),uAt.y+r*sin(a)+.8*t*.35);
      vMuch=smoothstep(0.,.12,k)*(1.-smoothstep(.25,1.,k))*step(.001,t);vUv=position.xy;float size=(.8+1.5*seat.w)*(1.+1.5*k);
      vec4 v=viewMatrix*vec4(c,1.);v.xy+=position.xy*size;gl_Position=vMuch>0.?projectionMatrix*v:vec4(2.,2.,2.,1.);}`, fragmentShader: `
    uniform vec3 uLight;varying vec2 vUv;varying float vMuch;void main(){float d=1.-smoothstep(.1,1.,length(vUv));gl_FragColor=vec4(uLight*vec3(.34,.265,.185),d*d*vMuch*.27);}` }));
  dust.name = 'Dust'; dust.frustumCulled = false; dust.visible = false; dust.renderOrder = 3; scene.add(dust);
  let list = [];
  return {
    holes, lumps, dust,
    build(spots) {
      list = spots; const a = new Heap([['position', 3], ['normal', 3], ['more', 4], ['pit', 1]]), b = new Heap([['position', 3], ['normal', 3], ['mid', 3], ['turn', 4], ['rest', 4], ['soil', 1]]);
      for (const s of spots) { digOut(a, s); breakUp(b, s); }
      holes.geometry.dispose(); lumps.geometry.dispose(); holes.geometry = a.geometry(); lumps.geometry = b.geometry();
    },
    update(light) {
      let any = false, recent = null; list.forEach((s, i) => { const t = s.t !== null && s.t >= 0 ? s.t : -1; shared.uFallen.value[i] = t; shared.uRider.value[i].set(s.rider?.x ?? 0, s.rider?.z ?? 0, s.rider ? 1 : 0); if (t >= 0) any = true; if (t >= 0 && t < 8) recent = s; });
      shared.uSunWay.value.copy(light.keyDir); holes.visible = lumps.visible = any; dust.visible = !!recent; if (!recent) return;
      const u = dust.material.uniforms, sky = light.hemiSky; u.uT.value = recent.t; u.uAt.value.set(recent.x, recent.z, recent.r, recent.floor); u.uTop.value = landAt(recent.x, recent.z);
      u.uLight.value.copy(light.keyColor).multiplyScalar(light.keyIntensity * .30); u.uLight.value.r += sky.r * light.hemiIntensity * .5; u.uLight.value.g += sky.g * light.hemiIntensity * .5; u.uLight.value.b += sky.b * light.hemiIntensity * .5;
    },
  };
}
