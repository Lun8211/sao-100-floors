// ai_assisted: true · human_reviewed: true
// The drowned sluice: a round hall of clustered columns under a ribbed vault, a sea gate in the north, two stone wardens, and a tide well
// underneath. Everything Crassus can reach is built from separate stones, so what he breaks stays broken until the fight starts again.
import * as THREE from 'three';
import { TRIPLANAR } from './skin.js';
import { Bag, box, cut, dice, drum, middle, prism, shatter } from './mason.js';
import { FREE, GONE, Pieces, REST, SPRING, withPieces } from './pieces.js';

export const SIZE = Object.freeze({ walk: 38, wall: 44, spring: 21, crown: 43, eye: 8, columns: 12, ring: 32.5, gate: 9, gateHigh: 19.4, well: 30, deep: 15.5, wellWalk: 27.5 });
const TAU = Math.PI * 2, { sin, cos, hypot, atan2, max, min, PI, abs, floor } = Math;

/** Wet sea-worn masonry, salt, bronze and timber in one material. */
export function hallStone(u, { pieces = false, blocks = 1, well = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.8 }); m.name = 'hall-stone';
  m.customProgramCacheKey = () => `hall-${pieces}-${blocks}-${well}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec4 color; varying vec4 vC; varying vec3 vRest, vRestN, vAt;\n' + s.vertexShader;
    if (pieces) withPieces(s, m.userData.pieces);
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'vC = color; vRest = position; vRestN = normal; vAt = (modelMatrix * vec4(transformed, 1.)).xyz;\n#include <project_vertex>');
    s.fragmentShader = `varying vec4 vC; varying vec3 vRest, vRestN, vAt; uniform float uTime, uWater, uHallY;\n${TRIPLANAR}\n` + s.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
        vec3 rn = normalize(vRestN), tw = triW(rn); float ao = vC.r, kind = vC.b, tint = vC.a, broken = smoothstep(.71, .83, vC.g), worn = smoothstep(.35, .2, vC.g);
        vec4 d1 = tri(vRest * .16, tw), d2 = tri(vRest * .62 + .37, tw); float big = n3(vRest * .23), mid = n3(vRest * .9 + 7.), fine = n3(vRest * 3.1);
        float a = atan(vRest.x, vRest.z), r = length(vRest.xz), side = 1. - abs(rn.y), joint = 0., cell = tint;
        ${blocks ? `{ float h = 1.05, row = floor(vRest.y / h), len = 2.1 + .5 * h31(vec3(row, 3., 1.)), x = (r > 12. ? a * 44. : vRest.x + vRest.z) / len + .5 * mod(row, 2.) + h31(vec3(row)) * .3;
          vec2 f = vec2(fract(x), fract(vRest.y / h)); float e = min(min(f.x, 1. - f.x) * len, min(f.y, 1. - f.y) * h) + (mid - .5) * .05;
          joint = (1. - smoothstep(.015, .06, e)) * side * (1. - broken); cell = mix(tint, h31(vec3(floor(x), row, 9.)), side); }` : ''}
        vec3 stone = mix(vec3(.115, .118, .115), vec3(.25, .235, .205), clamp(cell * .55 + big * .5 + (d1.b - .5) * .35, 0., 1.));
        stone = mix(stone, vec3(.33, .3, .25), broken * (.35 + .4 * d2.b)); stone *= .72 + .5 * d2.b; stone = mix(stone, vec3(.36, .34, .3), worn * .5);
        float up = clamp(rn.y, 0., 1.), run = n3(vec3(a * 60., vRest.y * .12, 2.)) * side;
        float weed = smoothstep(.45, .72, big * .5 + mid * .45 + .25 * up) * smoothstep(${well ? '6., -9.' : '7., .5'}, vRest.y) * (1. - broken * .8); stone = mix(stone, vec3(.045, .058, .04) * (.6 + d2.b), weed * .55);
        float salt = smoothstep(.62, .85, run * .75 + mid * .35) * smoothstep(${well ? '-12., -3.' : '1., 6.'}, vRest.y) * (1. - broken) + smoothstep(.72, .85, mid * .6 + d1.b * .5) * up * .4; stone = mix(stone, vec3(.5, .49, .45), clamp(salt, 0., 1.) * .55);
        stone *= mix(1., .22, joint);
        float rough = .86 - .16 * d2.b, metal = 0.; vec3 base = stone; float isM = smoothstep(.5, .6, kind) * (1. - smoothstep(.72, .85, kind)), isW = smoothstep(.85, .95, kind), isS = smoothstep(.2, .3, kind) * (1. - smoothstep(.4, .5, kind));
        float green = smoothstep(.35, .7, mid * .6 + big * .5 + (.5 - d2.b) * .5); vec3 bronze = mix(vec3(.3, .165, .07), vec3(.07, .2, .165), green); base = mix(base, bronze, isM); metal = isM * (1. - green * .85) * .9; rough = mix(rough, .38 + .4 * green, isM);
        float grain = n3(vRest * vec3(9., .7, 9.)) * .6 + n3(vRest * vec3(26., 1.4, 26.)) * .4; base = mix(base, mix(vec3(.028, .02, .014), vec3(.13, .09, .055), grain), isW);
        base = mix(base, vec3(.5, .48, .43) * (.7 + .4 * d2.b), isS);
        float under = smoothstep(uWater + .55 + (mid - .5) * .9, uWater - .1, vAt.y), film = smoothstep(.35, .75, big * .6 + mid * .4 + up * .2 + ${well ? '.35' : '.0'}) * .6; float wet = max(under, film);
        base *= mix(1., .5, wet); rough = mix(rough, .16 + .22 * d2.b, wet * (.35 + .65 * smoothstep(.2, .7, d1.b + .2)));
        diffuseColor.rgb = base * mix(.35, 1., ao);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .08, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        { vec3 b = triBump(vRest * .62 + .37, rn, tw, .55 + broken * .9) + triBump(vRest * .16, rn, tw, .5) - rn; vec3 bent = normalize(b) - rn; bent += vec3(0., 1., 0.) * joint * .5;
          normal = normalize(normal + mat3(viewMatrix) * bent * faceDirection); }`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao;');
  };
  return m;
}

/* ---------------------------------------------------------------- the floor */
function layFloor(rnd, lite) {
  const bag = new Bag(), solids = [], courses = [], put = (s, info) => { s.info = info; s.tint = rnd(); bag.solid(s, solids.length); solids.push(s); };
  const edge = [0, 1.7, 3.6, 5.6]; while (edge.at(-1) < SIZE.wall - 0.4) edge.push(edge.at(-1) + (lite ? 2.9 : 1.75) + rnd() * 0.7);
  for (let k = 0; k < edge.length - 1; k++) {
    const r0 = edge[k], r1 = edge[k + 1], n = k === 0 ? 1 : k < 4 ? 8 * k : max(8, Math.round(TAU * (r0 + r1) / 2 / (lite ? 3.6 : 2.5))), shift = rnd() * TAU / n, start = solids.length, turns = [];
    for (let i = 0; i < n; i++) turns.push(shift + (i + (n > 8 && k > 3 ? (rnd() - 0.5) * 0.45 : 0)) / n * TAU);
    for (let i = 0; i < n; i++) {
      let poly; const top = (rnd() - 0.5) * (k < 4 ? 0.015 : 0.07), g = 0.012;
      if (k === 0) poly = Array.from({ length: 16 }, (_, j) => [sin(-j / 16 * TAU) * (r1 - g), cos(-j / 16 * TAU) * (r1 - g)]);
      else { const a = turns[i] + g / r1, b = (i + 1 < n ? turns[i + 1] : turns[0] + TAU) - g / r1, arc = (r, x, y) => [0, 0.5, 1].map((q) => { const w = x + (y - x) * q; return [sin(w) * r, cos(w) * r]; }); poly = [...arc(r1 - g, a, b).reverse(), ...arc(r0 + g, a, b)].reverse(); }
      const kind = k > 0 && k < 4 && (k === 2 ? i % 4 === 0 : false) || k === 0 ? 0.66 : 0, slab = prism(poly, -0.62, top, { bevel: 0.035 + rnd() * 0.05, kind });
      put(slab, { floor: true, course: k });
    }
    courses.push({ r0, r1, start, turns });
  }
  return { bag, solids, courses };
}

/* ---------------------------------------------------------------- a clustered column, already broken along lines nobody can see yet */
function columnStones(cx, cz, high, rnd, lite) {
  const out = [], yaw = atan2(cx, cz), add = (s, n, sq) => { for (const c of shatter(s, lite ? max(1, n >> 1) : n, rnd, sq)) out.push(c); };
  add(drum(cx, cz, 2.75, -0.3, 0.75, 8, { tint: 0.4 }), 3); add(drum(cx, cz, 2.45, 0.75, 1.25, 8, { top: 2.15, tint: 0.6 }), 3); add(drum(cx, cz, 2.15, 1.25, 1.7, 16, { top: 1.8, tint: 0.5 }), 2);
  for (let y = 1.7, i = 0; y < high - 2.6; i++) { const h = min(2.5, high - 2.6 - y + 0.01); add(drum(cx, cz, 1.22, y, y + h, 12, { tint: rnd() }), 5, [1, 0.7, 1]); y += h; }
  for (let i = 0; i < 8; i++) {
    const a = yaw + (i + 0.5) / 8 * TAU, x = cx + sin(a) * 1.36, z = cz + cos(a) * 1.36;
    for (let y = 1.7; y < high - 2.6;) { const h = min(1.6 + rnd() * 2.6, high - 2.6 - y); out.push(drum(x, z, 0.4, y, y + h, 8, { tint: rnd() })); y += h; if (high - 2.6 - y < 0.5) break; }
  }
  for (const y of [high * 0.36, high * 0.68]) add(drum(cx, cz, 1.95, y, y + 0.42, 16, { top: 1.95, tint: 0.7 }), 4);
  add(drum(cx, cz, 1.8, high - 2.6, high - 1.1, 12, { top: 2.6, tint: 0.55 }), 6); add(drum(cx, cz, 2.85, high - 1.1, high, 8, { top: 3.0, tint: 0.65 }), 5);
  return out;
}

/* ---------------------------------------------------------------- walls, vault and well: too big for him, but not for the sea */
function buildShell(rnd, lite) {
  const b = new Bag(), R = SIZE.wall, N = SIZE.columns, seg = lite ? 6 : 10, bay = TAU / N, S = SIZE.spring;
  const shade = (q) => 0.62 + 0.38 * min(1, abs(q[1] - 2) / 9);
  const arch = (u) => Math.sqrt(max(0, 1 - u * u * 0.96)); // pointed enough once squeezed
  const ring = (a, r, y) => [sin(a) * r, y, cos(a) * r];
  for (let k = 0; k < N; k++) {
    const mid = k * bay + PI; // bay 0 holds the sea gate
    const gateBay = k === 0, a0 = mid - bay / 2, A = (u) => a0 + u * bay;
    // Wall with a deep blind arch in every bay
    const top = S + 5, half = gateBay ? 0.37 : 0.31, spr = gateBay ? 12.5 : 10.5, rise = 6.5, e0 = 0.5 - half, e1 = 0.5 + half;
    const outline = []; for (let i = 0; i <= seg * 2; i++) { const u = -1 + i / seg; outline.push([0.5 + u * half, spr + rise * (1 - abs(u) ** 1.7)]); }
    b.sheet([[0, 0], [0, top]].map(([, y]) => [0, e0 / 2, e0].map((u) => ring(A(u), R, y))).reverse(), 0, { ao: shade });
    b.sheet([[0, 0], [0, top]].map(([, y]) => [e1, (1 + e1) / 2, 1].map((u) => ring(A(u), R, y))).reverse(), 0, { ao: shade });
    b.sheet([outline.map(([u]) => ring(A(u), R, top)), outline.map(([u, y]) => ring(A(u), R, y))], 0);
    const jamb = [[e0, 0], ...outline, [e1, 0]], deep = R + (gateBay ? 14 : 2.6); b.sheet([jamb.map(([u, y]) => ring(A(u), R, y)), jamb.map(([u, y]) => ring(A(u), deep, y))], 0, { ao: (q) => hypot(q[0], q[2]) > R + 1 ? 0.35 : 0.9 });
    for (const [w, dr, dd] of [[0.35, 0.3, 0.32], [0.7, 0.62, 0.3]]) { const o = jamb.map(([u, y]) => [0.5 + (u - 0.5) * (1 + w * 0.18), y ? y + w * 0.55 : 0]); b.sheet([o.map(([u, y]) => ring(A(u), R - dr, y)), jamb.map(([u, y]) => ring(A(0.5 + (u - 0.5) * (1 + (w - 0.35) * 0.18)), R - dr, y ? y + (w - 0.35) * 0.55 : 0))], 0, { wear: 0.3 }); b.sheet([o.map(([u, y]) => ring(A(u), R, y)), o.map(([u, y]) => ring(A(u), R - dr, y))], 0); }
    // back wall of the niche with a tall slit the light comes through
    const slit = 0.036, sl = 3.2, sh = 14.2, back = (u0, u1, y0, y1) => b.sheet([[u0, u1].map((u) => ring(A(u), deep, y1)), [u0, u1].map((u) => ring(A(u), deep, y0))], 0, { ao: () => 0.42 });
    if (!gateBay) { back(0.17, 0.5 - slit, 0, 18); back(0.5 + slit, 0.83, 0, 18); back(0.5 - slit, 0.5 + slit, 0, sl); back(0.5 - slit, 0.5 + slit, sh, 18);
    for (const s of [-1, 1]) b.sheet([[ring(A(0.5 + s * slit), deep, sh), ring(A(0.5 + s * slit), deep + 1.2, sh)], [ring(A(0.5 + s * slit), deep, sl), ring(A(0.5 + s * slit), deep + 1.2, sl)]], 0, { flip: s > 0 });
      // a lancet head, a stone mullion and iron bars: nothing in this hall opens onto a bare hole
      const p = (u, y, r = deep - 0.02) => ring(A(0.5 + u * slit), r, y); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const y0 = sh - 2.4 + i * 0.48, w = (y) => Math.sqrt(max(0, 1 - ((y - sh + 2.4) / 2.4) ** 2)), q = [p(s * 1.02, y0), p(s * w(y0), y0), p(s * w(y0 + 0.48), y0 + 0.48), p(s * 1.02, y0 + 0.48)]; b.face(q, 0, { ao: 0.42 }); b.face([...q].reverse(), 0, { ao: 0.42 }); }
      const at = (r, y, sx, sy, sz, more) => b.solid(box(sin(mid) * r, y, cos(mid) * r, sx, sy, sz, mid, more)); at(deep + 0.35, (sl + sh) / 2, 0.11, (sh - sl) / 2, 0.16, { kind: 0, bevel: 0.03 }); for (let y = sl + 0.9; y < sh; y += 0.95) at(deep + 0.5, y, slit * bay * deep, 0.035, 0.035, { kind: 0.66 }); for (const s of [-0.5, 0.5]) b.solid(box(...((q) => [q[0], (sl + sh) / 2, q[2]])(p(s, 0, deep + 0.5)), 0.03, (sh - sl) / 2, 0.03, mid, { kind: 0.66 })); }
    else b.sheet([[e0 - 0.02, e1 + 0.02].map((q) => ring(A(q), R, -0.1)), [e0 - 0.02, e1 + 0.02].map((q) => ring(A(q), deep, -0.1))], 0);
    // Vault web and ribs: from the capitals up to the eye
    const steps = lite ? 7 : 12, V = (t, u) => { const w = 1 - (1 - t) ** 1.0, r = R + (SIZE.eye - R) * w, y = S + 5 + (SIZE.crown - S - 5) * sin(w * PI / 2) ** 0.92; const sag = 4 * (u - 0.5) ** 2; return ring(A(u), r, y - sag * (1 - w) * 3.4); };
    b.sheet(Array.from({ length: steps + 1 }, (_, i) => Array.from({ length: 7 }, (_, j) => V(1 - i / steps, j / 6))), 0, { ao: () => 0.6 });
    const rib = (path, w, d) => { const rows = [[-1, 0], [-1, 0.55], [-0.45, 1], [0.45, 1], [1, 0.55], [1, 0]].map(([x, h]) => path.map((q) => { const n = q.n, t = q.t; return [q.p[0] + t[0] * x * w - n[0] * h * d, q.p[1] - n[1] * h * d, q.p[2] + t[2] * x * w - n[2] * h * d]; })); b.sheet(rows, 0, { ao: () => 0.85, wear: 0.36 }); };
    const line = (f, n) => { const o = []; for (let i = 0; i <= n; i++) { const p = f(i / n), q = f(min(1, i / n + 0.02)), g = f(max(0, i / n - 0.02)), dir = [q[0] - g[0], q[1] - g[1], q[2] - g[2]], l = hypot(...dir) || 1, d = dir.map((v) => v / l), s0 = hypot(p[0], p[2]) || 1, side = [d[1] * 0 - d[2], 0, d[0]], sl2 = hypot(side[0], side[2]); const t = sl2 > 0.05 ? [side[0] / sl2, 0, side[2] / sl2] : [p[2] / s0, 0, -p[0] / s0]; let nn = [d[1] * t[2] - d[2] * t[1], d[2] * t[0] - d[0] * t[2], d[0] * t[1] - d[1] * t[0]]; if (nn[1] * 1 + nn[0] * p[0] / s0 + nn[2] * p[2] / s0 < 0) nn = nn.map((v) => -v); o.push({ p, t, n: nn }); } return o; };
    const cap = (a) => [sin(a) * SIZE.ring, S, cos(a) * SIZE.ring], blend = (a, q, t) => a.map((v, i) => v + (q[i] - v) * t);
    const n2 = lite ? 10 : 18, sweep = (a, uEnd, w, d) => rib(line((t) => { const e = ring(a + (uEnd - 0) * t, SIZE.eye + 0.6, SIZE.crown - 0.4), c = cap(a), f = blend(c, e, t); f[1] = c[1] + (e[1] - c[1]) * sin(t * PI / 2) ** 0.9; return f; }, n2), w, d);
    sweep(a0, 0, 0.55, 0.95); sweep(a0, bay / 2, 0.32, 0.55); sweep(a0, -bay / 2, 0.32, 0.55);
    // Arcade between neighbouring capitals, and the flying arch back to the wall
    const c0 = cap(a0), c1 = cap(a0 + bay); rib(line((t) => { const q = blend(c0, c1, t); q[1] += 6.4 * (1 - abs(2 * t - 1) ** 1.8); const l = hypot(q[0], q[2]); const rr = SIZE.ring * 0.985; return [q[0] / l * rr, q[1], q[2] / l * rr]; }, n2), 0.62, 0.9);
    rib(line((t) => { const e = ring(a0, R + 0.2, S + 4), q = blend(c0, e, t); q[1] = S + 4 * sin(t * PI / 2); return q; }, 8), 0.6, 0.9);
  }
  // Eye of the vault, cornices, and the walk above the arches
  const lap = lite ? 48 : 96, hoop = (prof, ao = 1) => b.sheet(prof.map(([r, y]) => Array.from({ length: lap + 1 }, (_, i) => ring(i / lap * TAU, r, y))), 0, { ao: () => ao, wear: 0.34 });
  hoop([[SIZE.eye + 1.6, SIZE.crown - 0.2], [SIZE.eye + 1.4, SIZE.crown - 1.4], [SIZE.eye, SIZE.crown - 1.6], [SIZE.eye - 0.4, SIZE.crown - 0.4], [SIZE.eye, SIZE.crown + 1.2], [SIZE.eye, SIZE.crown + 5]]);
  hoop([[R, S + 5.6], [R - 0.9, S + 5.4], [R - 1.0, S + 4.9], [R - 0.45, S + 4.5], [R, S + 4]].reverse().map(([r, y]) => [r, y]).reverse()); hoop([[R, 1.9], [R - 0.35, 1.7], [R - 0.45, -0.2]], 0.8);
  return b;
}
function buildWell(rnd, lite) {
  const b = new Bag(), D = -SIZE.deep, W = SIZE.well, lap = lite ? 36 : 72, ring = (a, r, y) => [sin(a) * r, y, cos(a) * r];
  const rows = [0.4, -1.15, -1.2, -2.2, -3.4, -7, -11, D - 0.5], out = [3.6, 3.6, 0.6, 0, 0.5, 1.1, 1.3, 1.6];
  b.sheet(rows.map((y, i) => Array.from({ length: lap + 1 }, (_, j) => { const a = j / lap * TAU; return ring(a, W + out[i] + (i === 3 || i === 0 ? sin(a * 7) * 0.8 + sin(a * 17 + 1) * 0.5 : 0) + sin(a * 5 + y) * 0.25, y); })), 0, { ao: (q) => 0.45 + 0.55 * min(1, (q[1] - D) / 7) });
  for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * TAU, s = box(sin(a) * (W + 0.6), D / 2 - 1.5, cos(a) * (W + 0.6), 1.5, -D / 2 - 0.2, 1.4, a, { bevel: 0.2 }); b.solid(s); for (const [dy, w] of [[-3.2, 2.1], [-SIZE.deep + 1.2, 2.3]]) b.solid(box(sin(a) * (W + 0.4), dy, cos(a) * (W + 0.4), w, 0.45, 1.9, a, { bevel: 0.12 })); }
  // Foundation: great rough blocks, uneven but walkable
  const step = lite ? 4.4 : 3.1; for (let x = -W; x <= W; x += step) for (let z = -W; z <= W; z += step) { const jx = x + (rnd() - 0.5) * 0.7, jz = z + (rnd() - 0.5) * 0.7; if (hypot(jx, jz) > W + 1.5) continue; const h = step / 2 + 0.12; b.solid(Object.assign(box(jx, D - 1 + rnd() * 0.1, jz, h, 1, h, rnd() * 0.12, { bevel: 0.1 }), { tint: rnd() })); }
  return b;
}

/* ---------------------------------------------------------------- everything together */
export function createHall({ uniforms, statue = null, lite = false } = {}) {
  const u = uniforms, rnd = dice(1507), group = new THREE.Group(), fallen = { on: false };
  const floorKit = layFloor(rnd, lite);
  // Columns, gate leaves and spare rubble share one mesh; the floor has its own, because it answers other questions
  const bag = new Bag(), solids = [], put = (s, info) => { s.info = info; bag.solid(s, solids.length); solids.push(s); return solids.length - 1; };
  const columns = []; for (let i = 0; i < SIZE.columns; i++) { const a = i / SIZE.columns * TAU + PI + PI / SIZE.columns, x = sin(a) * SIZE.ring, z = cos(a) * SIZE.ring, from = solids.length; for (const s of columnStones(x, z, SIZE.spring, rnd, lite)) put(s, { column: i }); columns.push({ i, x, z, r: 2.5, intact: true, from, to: solids.length }); }
  const gate = { from: solids.length, z: -(SIZE.wall + 1.1) };
  for (const s of [-1, 1]) { // two leaves of oak and bronze, taller than any ship
    const w = SIZE.gate / 2, cx = s * w, planks = 9;
    for (let p = 0; p < planks; p++) { const x = cx + ((p + 0.5) / planks - 0.5) * SIZE.gate; for (const c of shatter(box(x, SIZE.gateHigh / 2, gate.z, SIZE.gate / planks / 2 - 0.02, SIZE.gateHigh / 2, 0.2, 0, { kind: 1, tint: rnd(), bevel: 0.04 }), lite ? 4 : 9, rnd, [0.2, 1, 0.2])) put(c, { gate: s }); }
    for (let k = 0; k < 6; k++) for (const c of shatter(box(cx, 1.4 + k * 3.25, gate.z + 0.5, w - 0.05, 0.42, 0.16, 0, { kind: 0.66, tint: 0.5, bevel: 0.05 }), 3, rnd, [1, 0.1, 0.1])) put(c, { gate: s, band: true });
    for (let k = 0; k < 6; k++) for (let j = 0; j < 4; j++) put(drum(cx + (j / 3 - 0.5) * (SIZE.gate - 1.2), gate.z + 0.72, 0.17, 1.4 + k * 3.25 - 0.17, 1.4 + k * 3.25 + 0.17, 6, { top: 0.1, kind: 0.66 }), { gate: s, band: true });
  }
  gate.to = solids.length;
  const spare = { from: solids.length, next: 0 }; for (let i = 0; i < (lite ? 140 : 420); i++) { const s = i % 9 === 0 ? 0.62 : i % 3 === 0 ? 0.3 : 0.13, h = s * (0.5 + rnd() * 0.5); let c = box(0, 0, 0, s * (0.6 + rnd() * 0.6), h, s * (0.6 + rnd() * 0.6), 0, { tint: rnd() }); for (let k = 0; k < 4; k++) { const a = rnd() * TAU, e = (rnd() - 0.5) * 2; c = cut(c, [sin(a) * cos(e), sin(e), cos(a) * cos(e)], s * (0.35 + rnd() * 0.35)) || c; } for (const f of c.faces) f.wear = 0.8; put(c, { spare: true }); }
  spare.to = solids.length;

  const bottom = (x, z) => hypot(x, z) < SIZE.well ? -SIZE.deep : 0;
  const height = (x, z) => fallen.on ? bottom(x, z) : heightAt(x, z);
  const floorMat = hallStone(u, { pieces: true, blocks: 0 }), stoneMat = hallStone(u, { pieces: true, blocks: 0 });
  const slabs = new Pieces(floorKit.bag, floorKit.solids, floorMat, { ground: bottom, wall: SIZE.wall }); slabs.mesh.castShadow = false;
  const stones = new Pieces(bag, solids, stoneMat, { ground: height, wall: SIZE.wall - 0.4 });
  const shell = new THREE.Mesh(buildShell(rnd, lite).geometry(), hallStone(u)); shell.receiveShadow = true; shell.material.side = THREE.DoubleSide;
  const well = new THREE.Mesh(buildWell(rnd, lite).geometry(), hallStone(u, { well: true })); well.receiveShadow = true; well.visible = false;
  group.add(slabs.mesh, stones.mesh, shell, well);

  /** The two wardens beside the gate come from a sculpted file, one mesh per lump. */
  function raise(parts) {
    const names = Object.keys(parts).filter((n) => /^w\d+$/.test(n)); if (!names.length || api.statues.length) return;
    for (const side of [-1, 1]) {
      const a = PI + side * TAU / 12, x = sin(a) * 40.2, z = cos(a) * 40.2, turn = new THREE.Matrix4().makeRotationY(a + PI).setPosition(x, 0, z), b = new Bag(), solids = [];
      names.forEach((n, i) => { const g = parts[n].clone().applyMatrix4(turn), at = b.p.length / 3; g.computeBoundingBox(); const { min: lo, max: hi } = g.boundingBox, c = g.attributes.color, N = g.attributes.position.count;
        for (let k = 0; k < N; k++) { b.p.push(g.attributes.position.getX(k), g.attributes.position.getY(k), g.attributes.position.getZ(k)); b.n.push(g.attributes.normal.getX(k), g.attributes.normal.getY(k), g.attributes.normal.getZ(k)); b.c.push(c.getX(k), c.getY(k), c.getZ(k), c.getW(k)); b.id.push(i); }
        for (const q of g.index.array) b.i.push(q + at); solids.push(box((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, (lo.z + hi.z) / 2, (hi.x - lo.x) / 2.3, (hi.y - lo.y) / 2.3, (hi.z - lo.z) / 2.3)); g.dispose(); });
      const pieces = new Pieces(b, solids, hallStone(u, { pieces: true, blocks: 0 }), { ground: height, wall: SIZE.wall + 6 }); group.add(pieces.mesh); api.statues.push({ x, z, r: 3.6, side, pieces, down: false });
    }
  }
  function slabAt(x, z) {
    const r = hypot(x, z), k = floorKit.courses.findIndex((c) => r < c.r1); if (k < 0) return null; const c = floorKit.courses[k]; if (k === 0) return slabs.list[0];
    let a = (atan2(x, z) - c.turns[0]) % TAU; if (a < 0) a += TAU; let i = c.turns.length - 1; while (i > 0 && c.turns[i] - c.turns[0] > a) i--; return slabs.list[c.start + i];
  }
  function heightAt(x, z) { const p = slabAt(x, z); if (!p || p.mode === FREE || p.mode >= GONE) return 0; return max(-1, p.at.y - p.home.y - p.bend.z * (x - p.home.x) + p.bend.x * (z - p.home.z)); }
  /** Height underfoot, softened so that a hero crosses a broken floor without jerking. */
  const walkAt = (x, z) => fallen.on ? 0 : (heightAt(x, z) * 2 + heightAt(x + 0.7, z) + heightAt(x - 0.7, z) + heightAt(x, z + 0.7) + heightAt(x, z - 0.7)) / 6;
  const near = (x, z, r, f) => { for (const p of slabs.list) { const dx = p.home.x - x, dz = p.home.z - z, d = hypot(dx, dz); if (d < r) f(p, d, dx / (d || 1), dz / (d || 1)); } };

  const api = {
    group, raise, slabs, stones, columns, gate, uniforms: u, fallen, statues: [], walkAt, heightAt, lift: 0, onImpact: null, scars: [],
    get radius() { return fallen.on ? SIZE.wellWalk : SIZE.walk; },
    /** Loose stones thrown up from a place. */
    chips(x, y, z, n, speed, { dx = 0, dz = 0, size = 1 } = {}) {
      const yy = y - api.lift; for (let i = 0; i < n; i++) { const p = stones.list[spare.from + spare.next++ % (spare.to - spare.from)], a = Math.random() * TAU, s = speed * (0.25 + Math.random() * 0.75); p.mode = REST; p.size = min(size * (0.6 + Math.random() * 0.8), 0.46 * size / p.r); p.at.set(x + sin(a) * 0.8, yy + 0.2, z + cos(a) * 0.8); stones.free(p, sin(a) * s * 0.55 + dx * speed, s * (0.75 + Math.random() * 0.6), cos(a) * s * 0.55 + dz * speed, 14); }
    },
    /** A blow into the floor: a crater with a raised lip. It stays. */
    smash(x, z, r, deep = 0.5) {
      if (r > 3 && !fallen.on) { api.scars.push([+x.toFixed(1), +z.toFixed(1), +r.toFixed(1), deep]); if (api.scars.length > 48) api.scars.shift(); }
      if (fallen.on) { api.chips(x, 0.1, z, lite ? 8 : 22, 6 + r); return; }
      near(x, z, r * 1.75, (p, d, nx, nz) => {
        if (p.mode === FREE || p.mode >= GONE) return; const k = d / r;
        if (k < 1) { const y = -deep * (1 - k * k) * (0.7 + Math.random() * 0.5), t = 0.1 + 0.26 * k * Math.random(); slabs.press(p, max(-0.95, min(p.aim, y)), nz * t, -nx * t, -4 * (1 - k)); }
        else { const e = 1 - (k - 1) / 0.75, y = deep * 0.42 * e * Math.random(); slabs.press(p, p.aim + min(0.24, y), -nz * 0.22 * e * Math.random(), nx * 0.22 * e * Math.random(), 3 * e); }
      });
      api.chips(x, 0.1, z, lite ? 10 : 28, 7 + r * 0.8);
    },
    /** A furrow torn along a line. */
    furrow(x, z, dx, dz, len, wide = 1.8, deep = 0.55) {
      if (fallen.on) return; for (const p of slabs.list) { const px = p.home.x - x, pz = p.home.z - z, along = px * dx + pz * dz, off = px * dz - pz * dx; if (along < -1 || along > len || abs(off) > wide * 1.6 || p.mode === FREE) continue; const k = abs(off) / wide, s = Math.sign(off); if (k < 0.8) slabs.press(p, min(p.aim, -deep * (0.6 + Math.random() * 0.5)), 0.15 * (Math.random() - 0.5), 0.15 * (Math.random() - 0.5), -2); else slabs.press(p, p.aim + 0.2 * Math.random(), -dx * s * 0.25, -dz * s * 0.25, 3); }
    },
    /** The floor heaves as a ring of force passes under it. */
    ripple(x, z, r0, r1, v = 2.2) { if (!fallen.on) near(x, z, r1, (p, d) => { if (d >= r0) slabs.kick(p, v * (0.6 + Math.random() * 0.7)); }); },
    breakColumn(i, dx, dz, onLand) {
      const c = columns[i]; if (!c?.intact) return false; c.intact = false; c.dx = dx; c.dz = dz;
      const list = stones.list.slice(c.from, c.to), foot = []; const rest = list.filter((p) => { if (p.home.y < 2.6) { foot.push(p); return false; } return true; });
      for (const p of foot) if (p.home.y > 1.2 && Math.random() < 0.7) stones.free(p, dx * 5 + (Math.random() - 0.5) * 6, 2 + Math.random() * 3, dz * 5 + (Math.random() - 0.5) * 6, 8);
      for (const p of rest) if (p.home.y > SIZE.spring - 1.2 || (p.home.y < 6 && Math.random() < 0.22)) stones.free(p, dx * 3 + (Math.random() - 0.5) * 5, Math.random() * 2, dz * 3 + (Math.random() - 0.5) * 5, 6);
      stones.topple(rest, [c.x, 2.2, c.z], dx, dz, { push: 0.42, high: 16, onLand }); api.chips(c.x, 3, c.z, lite ? 10 : 34, 9, { dx: dx * 0.4, dz: dz * 0.4 }); return true;
    },
    /** The sea comes in: k 0–1 bulges the leaves, burst() blows them out. */
    bulge(k) { for (const p of stones.list.slice(gate.from, gate.to)) if (p.mode === REST) { const o = 1 - (p.home.x / SIZE.gate) ** 2, h = sin(min(1, p.home.y / SIZE.gateHigh) * PI); p.at.z = p.home.z + k * o * h * 1.5 + (Math.random() - 0.5) * 0.05 * k; stones.write(p); } },
    burst() { gate.open = true; for (const p of stones.list.slice(gate.from, gate.to)) { const o = 1 - abs(p.home.x) / SIZE.gate; stones.free(p, p.home.x * (0.3 + Math.random() * 0.5) + (Math.random() - 0.5) * 5, 2 + Math.random() * 6, 9 + o * 13 + Math.random() * 9, 7); } },
    toppleStatue(i, dx, dz, onLand) { const s = api.statues[i]; if (!s || s.down) return; s.down = true; s.pieces.topple(s.pieces.list.filter((p) => p.home.y > 1.5), [s.x, 1.5, s.z], dx, dz, { push: 0.3, high: 15, onLand }); },
    /** The floor lets go. Returns nothing: from here on the hall is lifted by the fight while everybody falls. */
    collapse() {
      well.visible = true; fallen.on = true;
      for (const p of slabs.list) { const d = hypot(p.home.x, p.home.z); if (d > SIZE.well + 1.2 + Math.random() * 1.6) continue; p.flush = Math.random() * 0.42 - 0.12; slabs.free(p, (Math.random() - 0.5) * 2.4, -Math.random() * 3.5 - max(0, 1 - d / 14) * 2.5, (Math.random() - 0.5) * 2.4, 1.6); }
      for (const p of stones.list) if (p.mode > GONE && hypot(p.at.x, p.at.z) < SIZE.well + 1) { p.flush = 0.25 + Math.random() * 0.5; stones.free(p, 0, 0, 0, 1.5); }
      for (const s of api.statues) for (const p of s.pieces.list) if (p.mode > GONE && hypot(p.at.x, p.at.z) < SIZE.well + 1) { p.flush = 0.25 + Math.random() * 0.5; s.pieces.free(p, 0, 0, 0, 1.5); }
    },
    update(dt) {
      slabs.step(dt); stones.step(dt); group.position.y = api.lift; u.uHallY.value = api.lift;
      for (const hit of stones.impacts) api.onImpact?.(hit); if (slabs.impacts.length && api.onImpact) for (let i = 0; i < min(3, slabs.impacts.length); i++) api.onImpact(slabs.impacts[i]);
      for (const s of api.statues) { s.pieces.step(dt); for (const hit of s.pieces.impacts) api.onImpact?.(hit); }
    },
    reset() { api.scars.length = 0; fallen.on = false; well.visible = false; gate.open = false; api.lift = 0; slabs.reset(); stones.reset(); for (const c of columns) c.intact = true; for (const s of api.statues) { s.down = false; s.pieces.reset(); } api.update(1e-5); },
    dispose() { slabs.dispose(); stones.dispose(); for (const m of [shell, well]) { m.geometry.dispose(); m.material.dispose(); } for (const s of api.statues) s.pieces.dispose(); }
  };
  return api;
}
