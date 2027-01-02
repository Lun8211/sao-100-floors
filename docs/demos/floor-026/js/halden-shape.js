// Halden's shape. Floor 1's wardrobe dresses him; here the coat is made thicker, what nobody can see is
// left out, and the parts the wardrobe doesn't have are added: very thick soles, wooden toggles, loose
// hair, and the crook. Everything is one mesh, so he is drawn in one go.
import * as THREE from 'three';
import { mix, smooth, clamp, hash } from './land.js';

const { sin, cos, exp, PI, min, max, abs, hypot } = Math;
export const SOLE = .046; // metres of leather under each boot
export const CROOK = { tall: 1.62, grip: 1.12 }; // the grip is where his hand has worn the wood thin
// What a surface is made of, read by halden-look.js. Cloth (3) and leather (4) are the wardrobe's own numbers.
export const WOOL = 3.25, CLOTH = 3, LEATHER = 4, WOOD = -1, IRON = -2, SKIN = -3, HAIR = -4, STACK = -5;

// The wardrobe gives each piece one flat colour, in this order. That is how to find them again.
const PIECES = ['face', 'eyes', 'iris', 'brow', 'skin', 'hair', 'beard', 'coat', 'collar', 'trousers', 'boots', 'skirt', 'belt', 'scarf'];
const MADE_OF = { face: SKIN, skin: SKIN, hair: HAIR, beard: HAIR, coat: WOOL, skirt: WOOL, scarf: WOOL };
const THICKER = { coat: .011, skirt: .013, collar: .004, scarf: .006, belt: .0135 };

function sort(geometry) {
  const color = geometry.attributes.color.array, runs = [];
  for (let i = 0; i < color.length; i += 3) { const last = runs.at(-1); if (last && abs(color[i] - last.c[0]) + abs(color[i + 1] - last.c[1]) + abs(color[i + 2] - last.c[2]) < 1e-6) last.to++; else runs.push({ c: [color[i], color[i + 1], color[i + 2]], from: i / 3, to: i / 3 + 1 }); }
  if (runs.length !== PIECES.length) throw new Error(`Floor 1's wardrobe has changed: ${runs.length} pieces`);
  return Object.fromEntries(runs.map((r, i) => [PIECES[i], r]));
}

/** outfit: from dress(). Returns a new outfit with one more bone, 'Crook'. fine: seen from close by. */
export function tailor(outfit, wardrobe, { fine = true } = {}) {
  const old = outfit.geometry, piece = sort(old), P = old.attributes.position.array, N = old.attributes.normal.array, F = old.attributes.fabric.array;
  const inside = (r, i) => i >= r.from && i < r.to;
  for (const [name, stuff] of Object.entries(MADE_OF)) F.fill(stuff, piece[name].from, piece[name].to);
  for (const [name, much] of Object.entries(THICKER)) for (let i = piece[name].from; i < piece[name].to; i++) { const k0 = name === 'skirt' ? much * smooth(P[i * 3 + 1], 1.02, .93) : much; for (let k = 0; k < 3; k++) P[i * 3 + k] += N[i * 3 + k] * k0; }

  // The wardrobe's shoes are drawn on white and its boot legs on grey: bring the two together.
  const [sx0, sy0, sw, sh] = wardrobe.cells.shoes, UV = old.attributes.uv.array, C = old.attributes.color.array;
  for (let i = piece.boots.from; i < piece.boots.to; i++) if (UV[i * 2] >= sx0 && UV[i * 2] <= sx0 + sw && UV[i * 2 + 1] >= sy0 && UV[i * 2 + 1] <= sy0 + sh) for (let k = 0; k < 3; k++) C[i * 3 + k] *= .62;

  // Skin and trousers under the coat are never seen.
  const hidden = i => inside(piece.skin, i) ? abs(P[i * 3]) < .575 && (P[i * 3 + 1] < 1.425 || abs(P[i * 3]) > .13) : inside(piece.trousers, i) && P[i * 3 + 1] > .84;
  const index = []; for (let i = 0, I = old.index.array; i < I.length; i += 3) if (!(hidden(I[i]) && hidden(I[i + 1]) && hidden(I[i + 2]))) index.push(I[i], I[i + 1], I[i + 2]);

  // ---- Adding parts ----
  const count = P.length / 3, [cx, cy, cw, ch] = wardrobe.cells.plain, plain = [cx + cw / 2, cy + ch / 2], crookBone = outfit.bones.length, headBone = outfit.index.get('J_Bip_C_Head');
  const more = { position: [], normal: [], uv: [], color: [], fabric: [], skinIndex: [], skinWeight: [] }, like = old.attributes, tint = new THREE.Color();
  const next = () => count + more.fabric.length, copyBones = i => { for (let k = 0; k < 4; k++) { more.skinIndex.push(like.skinIndex.array[i * 4 + k]); more.skinWeight.push(like.skinWeight.array[i * 4 + k]); } };
  const point = (p, n, c, stuff, bones) => { more.position.push(...p); more.normal.push(...n); more.uv.push(...plain); more.color.push(...c); more.fabric.push(stuff); if (typeof bones === 'number') copyBones(bones); else { more.skinIndex.push(bones[0], 0, 0, 0); more.skinWeight.push(1, 0, 0, 0); } };
  const dye = (hex, k = 1) => { tint.set(hex).multiplyScalar(k); return [tint.r, tint.g, tint.b]; };
  /** A tube through rings { p, r: [across, along], c: colour }. bones: a vertex to copy from, or [one bone]. */
  function tube(rings, sides, stuff, bones, closed = true) {
    const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), O = new THREE.Vector3(), first = next();
    rings.forEach((ring, i) => {
      const a = rings[max(0, i - 1)].p, b = rings[min(rings.length - 1, i + 1)].p; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (i) A.addScaledVector(T, -A.dot(T)).normalize(); else A.set(abs(T.x) > .8 ? 0 : 1, 0, abs(T.x) > .8 ? 1 : 0).addScaledVector(T, -(abs(T.x) > .8 ? T.z : T.x)).normalize();
      B.crossVectors(T, A);
      for (let j = 0; j < sides; j++) { const w = j / sides * 2 * PI, u = cos(w), v = sin(w), [rx, rz] = ring.r; O.copy(A).multiplyScalar(u / rx).addScaledVector(B, v / rz).normalize(); point([0, 1, 2].map(k => ring.p[k] + A.getComponent(k) * u * rx + B.getComponent(k) * v * rz), O.toArray(), ring.c, ring.stuff ?? stuff, bones); }
      if (i) for (let j = 0; j < sides; j++) { const a = first + (i - 1) * sides + j, b = first + (i - 1) * sides + (j + 1) % sides; index.push(a, b, a + sides, b, b + sides, a + sides); }
    });
    if (closed) for (const [i, turn] of [[0, 0], [rings.length - 1, 1]]) { const s = first + i * sides; for (let j = 1; j < sides - 1; j++) index.push(s, s + (turn ? j : j + 1), s + (turn ? j + 1 : j)); }
  }

  // The soles: the outline of each boot, cut thick, with a gap in front of the heel.
  const shoe = []; for (let i = piece.boots.from; i < piece.boots.to; i++) if (P[i * 3 + 1] < .06) shoe.push(i);
  for (const s of [1, -1]) {
    const mine = shoe.filter(i => P[i * 3] * s > 0), zs = mine.map(i => P[i * 3 + 2]), back = min(...zs), front = max(...zs), n = fine ? 15 : 7, sides = [[], []];
    for (let k = 0; k <= n; k++) { const t = .5 - .5 * cos(PI * k / n), z = mix(back, front, t), close = mine.filter(i => abs(P[i * 3 + 2] - z) < .020).map(i => P[i * 3] * s); sides[0].push([max(...close), z]); sides[1].push([min(...close), z]); }
    const loop = [...sides[0], ...sides[1].reverse().slice(1, -1)], mid = [loop.reduce((a, p) => a + p[0], 0) / loop.length, (back + front) / 2], arch = z => .015 * smooth(z, -.034, -.022) * smooth(z, .040, .012);
    const bone = loop.map(([x, z]) => mine.reduce((best, i) => { const d = hypot(P[i * 3] * s - x, P[i * 3 + 2] - z, P[i * 3 + 1]); return d < best.d ? { d, i } : best; }, { d: 9, i: mine[0] }).i);
    const levels = [[.022, -.003, '#5b4531'], [.013, .0065, '#8a6b4a'], [.006, .0070, '#7a5d40'], [.004, .0035, '#3d2d20'], [-SOLE * .5, .0050, '#6d5239'], [-SOLE + .004, .0060, '#4b382a'], [-SOLE, .0030, '#33261c']], first = next();
    levels.forEach(([y, out, hex], l) => loop.forEach(([x, z], j) => { const dx = x - mid[0], dz = z - mid[1], d = hypot(dx * 1.6, dz) || 1, nx = dx * 1.6 / d, nz = dz / d, up = l > 3 ? arch(z) * smooth(y, 0, -SOLE) : 0; point([(x + nx * out) * s, y + up, z + nz * out], [nx * s, l === levels.length - 1 ? -.8 : 0, nz], dye(hex), STACK, bone[j]); }));
    const m = loop.length; for (let l = 1; l < levels.length; l++) for (let j = 0; j < m; j++) { const a = first + (l - 1) * m + j, b = first + (l - 1) * m + (j + 1) % m, q = [a, b, a + m, b, b + m, a + m]; index.push(...(s > 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]])); }
    const low = first + (levels.length - 1) * m; for (let j = 1; j < m - 1; j++) index.push(low, low + (s > 0 ? j : j + 1), low + (s > 0 ? j + 1 : j));
  }

  // Where the front of the coat is at (x, y): used to sit the toggles on it.
  const I = old.index.array; function onCoat(x, y) {
    let best = { z: -9, i: piece.coat.from };
    for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t], I[t + 1], I[t + 2]]; if (!inside(piece.coat, a) && !inside(piece.skirt, a)) continue;
      const [ax, ay, bx, by, qx, qy] = [P[a * 3], P[a * 3 + 1], P[b * 3], P[b * 3 + 1], P[c * 3], P[c * 3 + 1]], d = (by - qy) * (ax - qx) + (qx - bx) * (ay - qy); if (abs(d) < 1e-9) continue;
      const u = ((by - qy) * (x - qx) + (qx - bx) * (y - qy)) / d, v = ((qy - ay) * (x - qx) + (ax - qx) * (y - qy)) / d, w = 1 - u - v; if (u < -.01 || v < -.01 || w < -.01) continue;
      const z = u * P[a * 3 + 2] + v * P[b * 3 + 2] + w * P[c * 3 + 2]; if (z > best.z) best = { z, i: u > v && u > w ? a : v > w ? b : c }; }
    return best;
  }
  if (fine) for (const y of [1.352, 1.238, 1.130, .935]) {
    const { z, i } = onCoat(.010, y), tilt = (hash(y * 1000 | 0, 3) - .5) * .010, peg = dye('#b08d5e'), dark = dye('#5a3f28');
    tube([-1, -.86, -.4, 0, .4, .86, 1].map(k => ({ p: [.012 + k * .021, y + tilt * k, z + .009], r: Array(2).fill(abs(k) === 1 ? .0025 : k ? .0064 : .0050), c: peg })), 7, WOOD, i);
    for (const s of [-1, 1]) tube([[-.044, .0010], [-.026, .0035], [-.004, .0060], [.010, .0140], [.019, .0085]].map(([x, up]) => { const at = onCoat(x, y); return { p: [x, y + s * (x < 0 ? .0045 : .0045 * (1 - (x + .004) / .03)), at.z + up], r: [.0019, .0019], c: dark }; }), 5, LEATHER, i, false);
  }

  // Hair the wind has got hold of.
  if (fine) for (let k = 0; k < 30; k++) {
    const r = j => hash(k, 50 + j), a = mix(-1.35, 1.35, r(0)), b = mix(-.25, 1.15, r(1)), n = new THREE.Vector3(sin(a) * cos(b * .7), cos(a) * .9 + .1, -sin(b) * .9).normalize(), root = [n.x * .106, 1.640 + n.y * .112, -.018 + n.z * .106], long = mix(.035, .070, r(2)), wide = mix(.0030, .0058, r(3)), c = dye('#cbc6bb', mix(.70, 1.12, r(4))), first = next();
    const blow = new THREE.Vector3(.35 + .5 * r(5), -.35 + .3 * r(6), -.9); blow.addScaledVector(n, -blow.dot(n)).normalize(); const across = new THREE.Vector3().crossVectors(blow, n).normalize(), up = .010 + .016 * r(7) ** 2;
    for (let j = 0; j <= 4; j++) { const t = j / 4, w = wide * (1 - t ** 1.8) + .0002, p = [0, 1, 2].map(q => root[q] + blow.getComponent(q) * long * t + n.getComponent(q) * (.004 + up * sin(t * 1.9) - long * long * 4.2 * t * t)); for (const s of [-1, 1]) point(p.map((v, q) => v + across.getComponent(q) * w * s), n.toArray(), c, HAIR, [headBone]); if (j) { const a = first + j * 2; index.push(a - 2, a - 1, a, a - 1, a + 1, a); } }
  }

  // The crook: hazel, bent round at the top, with an iron tip. Decades of the same hand have worn a hollow.
  {
    const top = CROOK.tall - .165, line = [], n = fine ? 30 : 9, turns = fine ? 20 : 8;
    for (let i = 0; i <= n; i++) { const y = top * i / n; line.push([.006 * sin(y * 4.1), y, .005 * sin(y * 5.3 + 2) - .005 * sin(2)]); }
    const [sx, , sz] = line.at(-1); for (let i = 1; i <= turns; i++) { const a = i / turns * 4.3, r = mix(.080, .060, i / turns); line.push([sx + .010 * sin(a), top + .030 * min(1, a) + r * 1.12 * sin(a), sz + .080 - r * cos(a)]); }
    const bark = new THREE.Color('#5c4530'), bare = new THREE.Color('#bd9565'), c = new THREE.Color();
    tube(line.map(([x, y, z], i) => {
      const shaft = i <= n, worn = shaft ? exp(-(((y - CROOK.grip) / .088) ** 4)) : 0, soft = shaft ? exp(-(((y - CROOK.grip) / .150) ** 4)) : .30, tip = y < .045 && shaft, r = tip ? .0165 : mix(.0168, .0135, i / line.length) - .0064 * worn + (shaft ? .0009 * sin(y * 31) * (1 - worn) : 0);
      c.copy(bark).lerp(bare, soft * .85).multiplyScalar(tip ? 1 : .92 + .16 * hash(i, 9)); // the palm side is worn deeper than the back of it
      return { p: [x + .0030 * worn, y, z], r: [r, r + .0022 * worn], c: tip ? dye('#4a4a4c') : [c.r, c.g, c.b], stuff: tip ? IRON : WOOD };
    }).concat([{ p: line.at(-1).map((v, k) => v + (v - line.at(-2)[k]) * .5), r: [.006, .006], c: [bare.r, bare.g, bare.b] }]), fine ? 10 : 6, WOOD, [crookBone]);
  }

  const g = new THREE.BufferGeometry(), join = (name, size, Type = Float32Array) => { const a = like[name].array, out = new Type(a.length + more[name].length); out.set(a); out.set(more[name], a.length); g.setAttribute(name, new THREE.BufferAttribute(out, size)); };
  join('position', 3); join('normal', 3); join('uv', 2); join('color', 3); join('fabric', 1); join('skinIndex', 4, Uint16Array); join('skinWeight', 4); g.setIndex(index);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .9, 0), 1.6); old.dispose();
  // The crook has a bone of its own, not fastened to any other: his hand goes to it, not the other way round.
  const upright = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(-1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1)).invert();
  return { ...outfit, geometry: g, bones: [...outfit.bones, { n: 'Crook', p: -1 }], rest: [...outfit.rest, new THREE.Vector3()], turn: [...outfit.turn, upright], index: new Map([...outfit.index, ['Crook', crookBone]]) };
}
