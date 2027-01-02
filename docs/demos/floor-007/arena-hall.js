// arena-hall.js — 地下怪物鬥技場：賭場正下方的巴洛克圓形劇院（本地座標，地坪 y=0、圓心原點）。
// 動線：賭場大廳下樓 → 低矮暗廊（北）→ 豁然開闊的穹頂 → 南廊怪物廄舍。戰鬥面、鐵盤、石柱、籠門由 index 掛進來。
// 明暗：環境光壓到最低，只留穹頂聚光、四座火盆與包廂燈；日夜與天氣都進不來。
import { createStyleKit } from './style-kit.js';
import { mergeSiblings } from './perf-batch.js';

export const ARENA = { x: 0, y: -132, z: -78, fightR: 21, wallR: 36.2, corridorHalf: 3, northZ: -47.4, southZ: 47, spawnZ: -42.5, exitZ: -45.6, seatY: [1.58, 2.83, 4.08] };
const TAU = Math.PI * 2;
/** 鬥技場碰撞（本地座標）：看台、籠門前室、廊道以外都擋；石柱與鐵盤另由呼叫端帶入。 */
export function arenaBlocked(lx, lz, pad = 0, solids = []) {
  const r = Math.hypot(lx, lz);
  if (Math.abs(lx) < ARENA.corridorHalf - pad + .3) { if (lz < ARENA.northZ + pad || lz > ARENA.southZ - pad) return true; }
  else if (r > 24.5 - pad) return true;
  if (Math.abs(lx) > 20 - pad && Math.abs(lz) < 2.9 + pad) return true; // 東西籠門前室
  return solids.some((c) => Math.hypot(lx - c.x, lz - c.z) < c.r + pad);
}

export function buildArenaShell(THREE, root, G, { eco = false } = {}) {
  const group = new THREE.Group(); group.name = 'arena-shell'; root.add(group);
  const iron = new THREE.MeshStandardMaterial({ color: 0x2a2224, roughness: .36, metalness: .8, envMap: G.env, envMapIntensity: .7 });
  const K = createStyleKit(THREE, group, { ...G.all, iron }, { eco }), O = { x: 0, y: 0, z: 0, ry: 0 };
  const solid = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.receiveShadow = true; m.castShadow = false; group.add(m); return m; };
  const uvScale = (g, u, v) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); return g; };
  const on = (r, a, y = 0) => ({ x: Math.cos(a) * r, y, z: Math.sin(a) * r, ry: Math.atan2(-Math.cos(a), -Math.sin(a)) }); // 正面朝圓心

  // ── 地坪：場外黑曜石玻璃環、水溝（液態黑曜石）、南北廊 ──
  const flat = (g, m, y) => { const o = solid(g, m, 0, y, 0); o.rotation.x = -Math.PI / 2; return o; };
  const planar = (g, k) => { const p = g.attributes.position, a = g.attributes.uv; for (let i = 0; i < p.count; i++) a.setXY(i, p.getX(i) * k, p.getY(i) * k); return g; };
  flat(planar(new THREE.RingGeometry(23.2, 25.4, 72), .09), G.obsidian, .03);
  const ditchMat = new THREE.MeshStandardMaterial({ color: 0x2a0a10, roughness: .04, metalness: .35, envMap: G.env, envMapIntensity: 1.5, emissive: 0x30060a, emissiveIntensity: .5 });
  flat(new THREE.RingGeometry(21, 23.2, 72), ditchMat, .06);
  for (const s of [-1, 1]) { const f = flat(planar(new THREE.PlaneGeometry(7.4, 27), .09), G.obsidian, .05); f.position.z = s * 37.4; K.put('box', 'goldSoft', O, [0, .16, s * 22.1], [5.4, .22, 3.2]); K.put('box', 'velvet', O, [0, .29, s * 22.1], [3.4, .06, 3.3]); }
  K.put('ring', 'gold', O, [0, .1, 0], [21, 1.6, 21]); K.put('ring', 'gold', O, [0, .1, 0], [23.25, 1.6, 23.25]);

  // ── 看台：黑漆描金立面、酒紅絲絨踏面、金線收邊 ──
  const GAP = .14, len = Math.PI - GAP * 2;
  for (let q = 0; q < 2; q++) { const a0 = q * Math.PI + GAP;
    for (let t = 0; t < 3; t++) { const r = 25 + t * 3.4, y1 = ARENA.seatY[t], y0 = t ? ARENA.seatY[t - 1] : 0;
      solid(uvScale(new THREE.CylinderGeometry(r, r, y1 - y0, 40, 1, true, a0, len), 14, t ? .5 : 1), t ? G.lacquer : G.nacre, 0, (y0 + y1) / 2, 0).material.side = THREE.DoubleSide;
      const tr = flat(uvScale(new THREE.RingGeometry(r, r + 3.4, 40, 1, a0 - Math.PI / 2, len), 1, 1), G.wine, y1); tr.receiveShadow = true;
      solid(new THREE.TorusGeometry(r, .07, 5, 48, len).rotateX(Math.PI / 2).rotateY(a0 + len - Math.PI / 2), G.gold, 0, y1, 0);
    }
    for (const a of [a0, a0 + len]) { const c = Math.sin(a), s = Math.cos(a), B = { x: c * 30.4, y: 0, z: s * 30.4, ry: Math.atan2(c, s) }; for (let t = 0; t < 3; t++) K.put('box', 'cinnabar', B, [0, ARENA.seatY[t] / 2, -3.7 + t * 3.4], [.34, ARENA.seatY[t], 3.4]); K.put('box', 'gold', B, [0, 4.12, 3.1], [.42, .1, 3.5]); K.put('column', 'goldSoft', B, [0, 0, -5.6], [.6, 3.1, .6]); K.put('urn', 'gold', B, [0, 3.1, -5.6], [.8, 1.1, .8]); }
  }
  for (let i = 0; i < 88; i++) { const a = (i + .5) / 88 * TAU, b = on(25.25, a, 1.58); if (Math.abs(b.x) < 4.1 || Math.abs(b.z) < 2.9) continue; K.put('baluster', 'gold', b, [0, 0, 0], [.26, .74, .26]); if (i % 4 === 0) K.put('box', 'lacquer', b, [0, .4, 0], [.42, .84, .42]); }
  for (let i = 0; i < 44; i++) { const a = (i + .5) / 44 * TAU, b = on(25.25, a, 2.36); if (Math.abs(b.x) < 4.2 || Math.abs(b.z) < 2.6) continue; K.put('box', 'gold', b, [0, 0, 0], [3.62, .12, .4]); }

  // ── 包廂牆：40 格兩層拱廊，格內酒紅布幔與燈 ──
  const N = 40, bay = TAU * ARENA.wallR / N + .04;
  const levels = eco ? [[4.08, 6.1]] : [[4.08, 6.1], [10.5, 5.2]];
  for (let i = 0; i < N; i++) { const a = (i + .5) / N * TAU, east = Math.cos(a) > .955;
    levels.forEach(([y, h], L) => { const b = on(ARENA.wallR, a, y);
      if (east && L === 0) return; // 貴賓席另做
      if (L === 0 && Math.abs(Math.cos(a)) < .12) { const o = Math.sign(Math.cos(a)), zz = Math.sign(Math.sin(a)); // 南北廊口：兩格打通，只留門垛與門楣
        K.put('box', 'lacquer', O, [o * 4.75, y / 2 + h / 2 - 1, zz * ARENA.wallR], [2.1, y + h - 2, .8]); K.put('column', 'gold', O, [o * 3.62, 0, zz * (ARENA.wallR - .5)], [.62, 5.4, .62]); K.put('box', 'cinnabar', O, [o * 1.9, 7.9, zz * ARENA.wallR], [3.8, 4.6, .8]); K.put('box', 'gold', O, [o * 1.9, 5.55, zz * (ARENA.wallR - .1)], [3.8, .2, 1.1]); K.put('drape', 'wine', O, [o * 3, 5.4, zz * (ARENA.wallR + .3)], [1, 4.6, 1.6]); if (o > 0) K.put('broken', 'gold', { x: 0, y: 5.7, z: zz * (ARENA.wallR - .5), ry: zz > 0 ? Math.PI : 0 }, [0, 0, 0], [3, 1.9, .5]); return; }
      K.put('arcade', 'lacquer', b, [0, 0, 0], [bay, h, .7]); K.put('box', i % 2 ? 'ember' : 'cinnabar', b, [0, h * .45, -1.5], [bay, h * .9, .1]);
      for (const s of [-1, 1]) K.put('drape', 'wine', b, [s * bay * .27, h * .82, -.3], [bay * .24, h * .62, 1.4], 0xffffff, 0, 0, s * .1);
      K.put('swag', 'wine', b, [0, h * .82, .1], [bay * .72, 1.5, 1.6]);
      K.put('box', L ? 'lacquer' : 'nacre', b, [0, .5, .62], [bay * .78, 1, .16]); K.put('box', 'gold', b, [0, 1.04, .62], [bay * .8, .12, .34]); K.put('box', 'gold', b, [0, .04, .62], [bay * .8, .1, .34]);
      if (!eco) K.put('bombe', 'gold', b, [0, .06, .72], [bay * .74, .96, .8]);
      K.put('shell', 'gold', b, [0, h * .87, .42], [.72, .72, .9]); K.put('ball', 'glow', b, [0, h * .52, -.9], [.17, .24, .17]);
      const c = on(ARENA.wallR - .5, i / N * TAU, y); K.put('column', 'goldSoft', c, [0, 0, 0], [.62, h * .9, .62]); K.put('box', 'gold', c, [0, h * .94, 0], [.86, h * .1, .8]); if (!eco && L === 0) K.put('ball', 'glow', c, [0, h * .55, .5], [.12, .2, .12]);
    });
  }
  const topY = levels.at(-1)[0] + levels.at(-1)[1];
  for (const [dy, h, r, m] of [[0, .5, 36.1, 'gold'], [.5, 1.3, 36.4, 'lacquer'], [1.8, .34, 35.7, 'gold'], [-.02 - levels.at(-1)[1], .3, 35.9, 'gold']]) solid(uvScale(new THREE.CylinderGeometry(r, r + .2, h, 72, 1, true), 36, 1), G[m], 0, topY + dy + h / 2, 0).material.side = THREE.DoubleSide;
  // 牆背封板：拱洞後面不露空
  for (const a0 of [0, Math.PI]) { // 外圈背牆：南北廊口各留 8.8m 寬、5.6m 高的洞，否則從廊道看進來是一整片紅牆
    solid(new THREE.CylinderGeometry(38, 38, topY + 2, 24, 1, true, a0 + .116, Math.PI - .232), G.ember, 0, (topY + 2) / 2, 0).material.side = THREE.DoubleSide;
    solid(new THREE.CylinderGeometry(38, 38, topY - 3.6, 3, 1, true, a0 - .116, .232), G.ember, 0, 5.6 + (topY - 3.6) / 2, 0);
  }

  // ── 穹頂：硃砂底、24 道金肋、三圈金環，中央收成聚光天眼 ──
  const base = topY + 2.1, prof = Array.from({ length: 13 }, (_, i) => { const t = i / 12, a = t * 1.32; return [6 + 30.2 * Math.cos(a) ** 1.05 * (1 - t * .02), base + 11.5 * Math.sin(a)]; });
  const dome = solid(uvScale(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 72), 24, 3), new THREE.MeshStandardMaterial({ map: G.textures.cinnabarTex, color: 0x9c5a52, roughness: .4, metalness: .1, side: THREE.DoubleSide, envMap: G.env, envMapIntensity: .35 }));
  dome.name = 'arena-dome';
  for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; for (let k = 1; k < prof.length; k++) { const [r0, y0] = prof[k - 1], [r1, y1] = prof[k], b = on((r0 + r1) / 2 - .12, a, (y0 + y1) / 2); K.put('box', 'gold', b, [0, 0, 0], [.34 - k * .012, Math.hypot(r1 - r0, y1 - y0) + .06, .2], 0xffffff, 0, Math.atan2(r0 - r1, y1 - y0)); } }
  for (const k of [3, 6, 9]) K.put('ring', 'gold', O, [0, prof[k][1], 0], [prof[k][0] - .1, 3, prof[k][0] - .1]);
  const [er, ey] = prof.at(-1); K.put('ring', 'gold', O, [0, ey, 0], [er, 5, er]); flat(new THREE.CircleGeometry(er, 32), new THREE.MeshBasicMaterial({ color: 0xffe0a8, side: THREE.DoubleSide, fog: false }), ey + .5);
  // 吊燈：三圈燈環
  for (const [y, r, n] of [[base + 3.2, 5.2, 24], [base + 4.6, 3.6, 16], [base + 5.8, 2, 10]]) { K.put('ring', 'gold', O, [0, y, 0], [r, 1.6, r]); for (let i = 0; i < n; i++) { const b = on(r, i / n * TAU, y); K.put('ball', 'glow', b, [0, .34, 0], [.13, .24, .13]); K.put('finial', 'gold', b, [0, -.05, 0], [.3, -.8, .3]); } }
  K.put('cyl', 'gold', O, [0, base + 2.4, 0], [.12, ey - base - 2.4, .12]); K.put('finial', 'gold', O, [0, base + 3, 0], [2.4, -2.6, 2.4]);
  // 光束：只做聚光的可見錐，不另開光源
  const beam = solid(new THREE.CylinderGeometry(4.2, 14.5, ey, 40, 1, true).translate(0, ey / 2, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { h: { value: ey } },
    vertexShader: 'varying float vY; varying vec3 vN, vV; void main(){ vY=position.y; vec4 p=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-p.xyz; gl_Position=projectionMatrix*p; }',
    fragmentShader: 'uniform float h; varying float vY; varying vec3 vN, vV; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),1.6); gl_FragColor=vec4(vec3(1.,.78,.46)*f*(.03+.13*smoothstep(0.,h,vY)),1.); }' }));
  beam.renderOrder = 5; beam.name = 'arena-beam';

  // ── 東側貴賓席：正對西側主籠門 ──
  { const b = { x: 32.6, y: 4.08, z: 0, ry: -Math.PI / 2 };
    K.put('box', 'lacquer', b, [0, .7, -1.4], [12.2, 1.6, 5]); K.put('box', 'nacre', b, [0, 1, 1.16], [11.2, 1.2, .12]); K.put('box', 'gold', b, [0, 1.62, 1.1], [12.4, .16, .5]); K.put('box', 'gold', b, [0, .22, 1.12], [12.4, .2, .4]);
    for (let i = 0; i < 7; i++) K.put('bombe', 'gold', b, [-4.8 + i * 1.6, .4, 1.24], [1.5, 1.2, 1]);
    for (const x of [-5.4, -3.2, 3.2, 5.4]) { K.put('column', x * x < 16 ? 'cinnabar' : 'gold', b, [x, 1.7, .3], [.9, 6.4, .9]); K.put('box', 'gold', b, [x, 8.2, .3], [1.2, .5, 1.2]); }
    K.put('box', 'cinnabar', b, [0, 4.4, -3.4], [12, 7.4, .3]); K.put('box', 'lacquer', b, [0, 8.9, .1], [12.6, 1, 1.5]); K.put('box', 'gold', b, [0, 9.5, .1], [13, .22, 1.9]);
    K.put('broken', 'gold', b, [0, 9.6, .5], [5.6, 4.6, 1]); K.put('shell', 'nacre', b, [0, 10.3, .7], [1.5, 1.6, 2]); for (const s of [-1, 1]) { K.put('statue', 'gold', b, [s * 5.4, 9.6, .3], [3, 3.2, 3]); K.put('drape', 'wine', b, [s * 2.1, 8.3, -.2], [2, 5.6, 2], 0xffffff, 0, 0, s * .16); }
    for (let i = 0; i < 3; i++) K.put('swag', 'velvet', b, [-3 + i * 3, 8.4, .5], [3.1, 2.2, 2]); for (const x of [-1.4, 1.4]) { K.put('box', 'velvet', b, [x, 2.1, -1.4], [1.4, .9, 1.3]); K.put('box', 'gold', b, [x, 3.3, -2.1], [1.5, 2.6, .24]); K.put('rocaille', 'gold', b, [x, 4.6, -2], [.9, .9, .5]); }
    for (let i = 0; i < 5; i++) K.put('ball', 'glow', b, [-4 + i * 2, 7.6, -2.6], [.15, .24, .15]);
  }
  // ── 東西籠門前室：黑洞洞的隧道口、鐵柵側牆 ──
  for (const s of [-1, 1]) { const b = { x: s * 24.7, y: 0, z: 0, ry: -s * Math.PI / 2 };
    K.put('box', 'ink', b, [0, 2.5, .1], [5.2, 5, .3], 0x000000); for (const x of [-2.9, 2.9]) { K.put('box', 'lacquer', b, [x, 2.5, .3], [.9, 5, 1.1]); K.put('box', 'gold', b, [x, 5.1, .3], [1.2, .3, 1.4]); K.put('volute', 'gold', b, [x + Math.sign(x) * .8, 0, .3], [Math.sign(x) * -1.7, 3, .5]); }
    K.put('arch', 'gold', b, [0, 3.6, .7], [2.6, 2.1, .5]); K.put('box', 'lacquer', b, [0, 5.9, .3], [7, 1.3, 1.1]); K.put('broken', 'gold', b, [0, 6.5, .5], [3.1, 2.4, .8]); K.put('shell', 'gold', b, [0, 6.8, .8], [.9, .9, 1.2]);
    for (const z of [-2.7, 2.7]) { for (let k = 0; k < 7; k++) K.put('cyl', 'iron', O, [s * (20.6 + k * .6), 0, z], [.06, 3.4, .06]); for (const y of [.4, 3.3]) K.put('box', 'iron', O, [s * 22.4, y, z], [4.2, .14, .14]); }
  }

  // ── 北廊（往賭場的樓梯）與南廊（怪物廄舍）：矮、暗、窄 ──
  for (const s of [-1, 1]) { const zc = s * 42.6, L = 12.4, hh = s < 0 ? 3.5 : 4.1, B = { x: 0, y: 0, z: zc, ry: 0 };
    K.put('box', s < 0 ? 'lacquer' : 'ink', B, [0, hh + .25, 0], [7.6, .5, L]); for (const x of [-3.6, 3.6]) K.put('box', s < 0 ? 'cinnabar' : 'ink', B, [x, hh / 2, 0], [.3, hh, L]);
    for (const x of [-4.4, 4.4]) K.put('box', 'lacquer', O, [x, 2.1, s * 35.9], [1.9, 4.2, .8]); K.put('box', 'lacquer', O, [0, 3.85, s * 35.9], [8, .8, .8]); K.put('arch', 'gold', O, [0, 1.75, s * 35.4], [3.5, 1.8, .3]); K.put('box', 'gold', O, [0, 4.16, s * 35.5], [10.4, .2, .5]);
    for (let i = 0; i < 4; i++) for (const x of [-3.42, 3.42]) { const z = -4.6 + i * 3; if (s < 0) { K.put('box', 'gold', B, [x, hh / 2, z], [.12, hh, .3]); K.put('ball', 'glow', B, [x * .96, 2.1, z], [.1, .17, .1]); K.put('finial', 'gold', B, [x * .96, 1.95, z], [.3, -.5, .3]); }
      else { const F = { x: 0, y: 0, z: zc + z + .6, ry: 0 }; K.put('box', 'ember', F, [x * 1.02, 1.5, 0], [.06, 2.7, 2.2]); for (let k = 0; k < 6; k++) K.put('cyl', 'iron', F, [x * .97, .1, -1 + k * .4], [.05, 2.9, .05]); K.put('box', 'iron', F, [x * .97, 3, 0], [.12, .16, 2.5]); for (const e of [-.14, .14]) K.put('ball', 'glow', F, [x * 1.005, 1.1 + i * .12, e + .3], [.03, .05, .05]); K.put('box', 'iron', F, [x * .9, .22, 1.4], [.5, .4, .34]); } }
    if (s < 0) { for (let i = 0; i < 9; i++) K.put('box', i % 2 ? 'ink' : 'obsidian', B, [0, .17 * (i + 1) - .1, -3.3 - i * .34], [6.8, .34 * (i + 1) * .5 + .2, .36]); K.put('box', 'velvet', B, [0, .9, -4.6], [2.4, .06, 3.2], 0xffffff, 0, .46); K.put('box', 'glow', B, [0, 2.6, -6.3], [3.2, 2.1, .1], 0x8a5a30); K.put('arch', 'gold', B, [0, 2.6, -6.1], [1.9, .9, .3]); }
    else { K.put('box', 'iron', B, [0, 2, 5.4], [6.8, 4, .3]); for (const x of [-1.5, 1.5]) for (const y of [.8, 2, 3.2]) K.put('box', 'goldSoft', B, [x, y, 5.2], [2.4, .16, .1]); for (let i = 0; i < 5; i++) K.put('box', 'goldSoft', B, [2.6 - (i % 2) * .7, .3, 3.6 - i * .5], [.6, .5, .5], 0x7a5a38); }
  }
  // 石柱披金：四座火盆柱加描金柱身與絲絨旗
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, b = on(13, a); K.put('column', 'lacquer', b, [0, 0, 0], [2, 3.5, 2]); K.put('ring', 'gold', b, [0, .3, 0], [1.05, 1.6, 1.05]); K.put('ring', 'gold', b, [0, 3.1, 0], [.95, 1.6, .95]); }
  K.flush({ noShadow: ['pane', 'baluster', 'bombe', 'swag', 'drape', 'arcade', 'ring', 'ball', 'shell', 'finial', 'box'], cast: !eco });
  mergeSiblings(THREE, group);

  // ── 光：低環境光＋聚光＋東側貴賓席餘光（火盆四盞由 index 掛上）──
  group.add(new THREE.HemisphereLight(0x8a4038, 0x1c060a, .5));
  const vip = new THREE.PointLight(0xffa050, 160, 22, 1.7); vip.position.set(28, 10.5, 0); group.add(vip);
  group.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } });
  return { group, ditchMat, beam, topY, update(t) { ditchMat.emissiveIntensity = .42 + Math.sin(t * .8) * .1; } };
}
