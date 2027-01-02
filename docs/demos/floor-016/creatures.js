// 沼澤鱷、鱷魚侍衛、濕地蛙兵與鱷魚王琦利克。部位由 assets/bake-creatures.py 雕塑，動作由姿勢函式每幀計算。+Z 是正前方。
import * as THREE from 'three';
import { loadParts, sculptMat, spineMesh, eyePair, limb, disposeCreature } from './sculpted.js';

const G = await loadParts(new URL('./assets/creatures.glb', import.meta.url).href);
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .55, metalness: .05, ...o });
const S = new THREE.SphereGeometry(1, 18, 12), C = new THREE.CylinderGeometry(.75, 1, 1, 9); S.userData.shared = C.userData.shared = true;
const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp;
function part(parent, geo, mat, p, s, r = [0, 0, 0]) { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.scale.set(...s); m.rotation.set(...r); m.castShadow = true; parent.add(m); return m; }
function put(parent, name, mat, p = [0, 0, 0], s = 1, r = [0, 0, 0]) { return part(parent, G[name], mat, p, [s, s, s], r); }
function bone(parent, name, mat, len, r = 1) { const m = put(parent, name, mat); m.scale.set(r, 1, r); m.userData.len = len; return m; }
const share = m => { m.userData.shared = true; return m; };
const HIDE = [0xffffff, 0xf4e2c4, 0xd2e6d2, 0xc07a4a, 0xb9c4b4].map(tint => share(sculptMat({ micro: 'scale', bump: .016, rep: 1.5, wet: .0, tint }))), KING = share(sculptMat({ micro: 'scale', bump: .016, rep: 1.3, wet: .06 })), KLEG = share(sculptMat({ micro: 'scale', bump: .016, rep: 1.3, wet: .06, tint: 0x9db59a })), FROG = [0xffffff, 0xf6e0a8, 0xbfe0c8].map(tint => share(sculptMat({ bump: .006, rep: 3, wet: .12, tint }))), GEAR = share(sculptMat({ bump: .006, rep: 2.2, metal: .5 })), GOLD = share(sculptMat({ bump: .005, rep: 3, metal: .6 })), CLOTH = share(sculptMat({ bump: .004, rep: 5, side: THREE.DoubleSide })), IRON = share(std(0x6d5a4a, { metalness: .5, roughness: .5 }));
const GULLET = share(std(0x6a2f2b, { roughness: .4 }));
const LINK = new THREE.TorusGeometry(.062, .019, 7, 14).scale(1, 1.45, 1); LINK.userData.shared = true;

/** 鱷魚頭：關節在原點，吻部朝 +Z，長度約 1.6 */
function crocHead(mat, kind) {
  const g = new THREE.Group(), king = kind === 'king', upper = put(g, kind + '_upper', mat), jaw = put(g, kind + '_jaw', mat);
  upper.add(eyePair([-1, 1].map(k => [[k * .278, .275, .243], .066, [k * .88, .12, .5]]), king ? { iris: '#ffb01e', rim: '#a02c06', glow: 1.5 } : { glow: .55 }));
  part(g, S, GULLET, [0, .0, .08], [.31, .17, .27]);
  if (king) put(upper, 'king_gold', GOLD, [0, .315, -.03], 1, [-.02, 0, .03]);
  return { group: g, set(open) { jaw.rotation.x = open * .72; upper.rotation.x = -open * .36; } };
}

/** 四足鱷魚。king=true 是守層 Boss */
/** look：指定皮色（0–4）。0–2 為野生鱷魚，3 赤土、4 灰白留給有名字的 */
function quadruped({ king = false, look } = {}) {
  const g = new THREE.Group(), N = 30, kind = king ? 'king' : 'croc', pick = look ?? Math.random() * 3 | 0, mat = king ? KING : HIDE[pick], leg = king ? KLEG : HIDE[pick], { mesh, P, S: spine } = spineMesh(G[kind + '_body'], { micro: 'scale', bump: .016, rep: king ? 1.3 : 1.5, wet: king ? .06 : 0, tint: mat.color }); g.add(mesh);
  const head = crocHead(mat, kind); g.add(head.group);
  const legs = []; for (const k of [-1, 1]) for (const f of [1, 0]) { const r = (king ? 1.12 : 1) * (f ? .92 : 1.08), m = [bone(g, 'leg_a', leg, .52, r), bone(g, 'leg_b', leg, .42, r)], foot = put(g, 'claw_foot', leg, [0, 0, 0], king ? 1.15 : 1); legs.push({ k, f, m, foot }); }
  let chain = null, hang = null; if (king) { // 半截鐵鍊：繞頸一圈，斷端垂下
    chain = new THREE.InstancedMesh(LINK, IRON, 30); hang = new THREE.InstancedMesh(LINK, IRON, 8); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), one = v3(1, 1, 1);
    for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2; Q.setFromAxisAngle(v3(0, 0, 1), Math.atan2(Math.cos(a) * .37, -Math.sin(a) * .47) - Math.PI / 2).multiply(T.setFromAxisAngle(v3(0, 1, 0), i % 2 ? 1.35 : .2)); chain.setMatrixAt(i, M.compose(v3(Math.cos(a) * .47, Math.sin(a) * .37, Math.cos(a * 2) * .03), Q, one)); }
    for (let i = 0; i < 8; i++) hang.setMatrixAt(i, M.compose(v3(0, -i * .13, 0), Q.setFromAxisAngle(v3(0, 1, 0), i % 2 * 1.5), i === 7 ? v3(1.15, .8, 1.3) : one));
    hang.position.set(.36, -.26, 0); chain.add(hang); chain.castShadow = hang.castShadow = true; chain.frustumCulled = hang.frustumCulled = false; g.add(chain); }
  let walk = 0; const scale = king ? 2.55 : 1.15, L = 5.4 / N; spine.set(1.5, L, 0, 0); g.scale.setScalar(scale);
  const state = { mode: '', coil: 0, bite: 0, tail: 0, side: 1, stun: 0, roll: 0 }, hip = v3(), foot = v3(), kn = v3();
  return { group: g, state, height: king ? 3.4 : 1.4, scale, dispose: () => disposeCreature(g),
    pose(t, { tell = 0, strike = 0, dead = 0, speed = 0, swim = 0, dt = 1 / 60, coil = 0, tail = 0, bite = 0, stun = 0, side = 1, roll = 0, move = '', flinch = 0, look = 0, roar = 0, pitch = 0 } = {}) {
      const sweep = (move || state.mode) === 'tail', tense = Math.max(tell, coil) * (1 - Math.min(1, tail + bite)), shiver = Math.sin(t * 41) * .012 * tense * tense; // 蓄力到底會微微發抖
      const open = Math.max(tell * .85, bite > 0 ? Math.max(0, 1 - bite * 2.6) : 0, stun * .4 * (1 + Math.sin(t * 7)) / 2, dead * .3, roar, flinch * .55, king ? .07 + Math.sin(t * 1.7) * .035 : 0) * (strike > .55 ? .1 : 1), rear = Math.max(tell, coil * (tail ? 0 : 1), roar * 1.15) * .5 + flinch * .16; walk += speed * dt * (king ? 3.4 : 7);
      const lift = swim ? 0 : .02 + Math.min(1, speed) * .05, sway = .05 + Math.min(1, speed) * (swim ? .2 : .11); let x = 0, z = 1.5, y = 0, a = Math.sin(walk) * sway * .5; const curl = (tail > 0 ? lerp(-.13, .25, tail) : -coil * .13 * (sweep ? 1 : 0)) * side;
      a += (tail > 0 ? lerp(.25, -.35, tail) : coil * .25 * (sweep ? 1 : 0)) * side + flinch * .2 * side;
      for (let i = 0; i <= N; i++) { const k = i / N; if (i) { a += Math.sin(walk - k * 5.5 + .8) * sway * (.25 + k * 1.1) * .32 + (k > .36 ? curl * (1.15 - k * .5) : 0) + Math.sin(t * 1.3 - k * 4) * .006; x -= Math.sin(a) * L; z -= Math.cos(a) * L; } y = lift + (k < .4 ? (1 - k / .4) * rear * .55 : 0) - (k > .45 && !swim ? (k - .45) * .55 * (1 - Math.abs(curl) * 3) : 0) - pitch * (k - .25) * 1.7 + shiver * (1 - k) + (k > .5 ? Math.max(0, coil) * (sweep ? (k - .5) * .9 : 0) : 0); P[i].set(x, y, z, a); }
      const ox = P[7].x, spin = dead * Math.PI * .92 + roll * Math.PI * 2; for (const p of P) p.x -= ox; spine.z = spin; spine.w = Math.sin(t * 1.7) * .012;
      const h0 = P[0]; head.group.position.set(h0.x, h0.y + .53 + rear * .12, h0.z - .05 + strike * .35 + (bite > 0 ? Math.sin(Math.min(1, bite * 1.4) * Math.PI) * .75 : 0)); head.group.rotation.set(-rear * .55 - roar * .3 - pitch * .5 + shiver * 2 + (bite > .2 ? .18 : 0) + stun * .25 + (Math.min(1, speed) * Math.sin(walk * 2) * .03), h0.w * .5 + look * .55 * (1 - Math.min(1, dead * 2)) + Math.sin(t * .8) * .06 * (1 - tell) + stun * Math.sin(t * 5) * .2, spin, 'YXZ'); head.set(open);
      if (chain) { const c = P[2]; chain.position.set(c.x, c.y + .5, c.z); chain.rotation.set(-rear * .3, c.w, spin, 'YXZ'); hang.rotation.set(Math.sin(t * 1.9) * .12 + rear * .4, 0, -c.w - Math.sin(walk) * .3 * Math.min(1, speed)); }
      for (const l of legs) { const b = P[l.f ? 5 : 12], ph = walk + (l.k > 0 ? 0 : Math.PI) + (l.f ? 0 : Math.PI), sw = Math.sin(ph) * Math.min(1, speed) * .3 - tense * (l.f ? -.16 : .12), up = Math.max(0, Math.cos(ph)) * Math.min(1, speed) * .16; hip.set(b.x + l.k * .42, b.y + .46, b.z); foot.set(b.x + l.k * (.82 + (swim ? .1 : 0)), swim ? .22 : up, b.z + (l.f ? .2 : -.02) + sw - (swim ? .35 : 0)); kn.set(b.x + l.k * .86, (hip.y + foot.y) / 2 + .16, b.z - (l.f ? .12 : -.14) + sw * .5); if (dead) { foot.y = lerp(foot.y, 1.05, dead); kn.y = lerp(kn.y, .95, dead); }
        if (roll > 0) { const c = Math.cos(roll * Math.PI * 2), n = Math.sin(roll * Math.PI * 2), cy = b.y + .36; for (const q of [hip, kn, foot]) { const dx = (q.x - b.x) * (q === hip ? 1 : .82), dy = q.y - cy; q.x = b.x + dx * c - dy * n; q.y = cy + dx * n + dy * c; } }
        l.foot.position.copy(foot); l.foot.rotation.set(up * 1.6 + (swim ? .9 : 0), l.k * .35, roll * Math.PI * 2); foot.y += .13; limb(l.m[0], hip, kn); limb(l.m[1], kn, foot); }
    } };
}
export const createCroc = look => quadruped({ look });
export const createQilike = () => quadruped({ king: true });

/** 鱷魚侍衛：直立、鐵胸甲、長戟與木盾 */
export function createGuard() {
  const g = new THREE.Group(), body = new THREE.Group(), hide = HIDE[Math.random() * 3 | 0]; g.add(body); put(body, 'g_torso', hide); put(body, 'g_armor', GEAR); const cloth = put(body, 'g_cloth', CLOTH);
  const tail = new THREE.Group(); tail.position.set(0, .95, -.22); body.add(tail); put(tail, 'g_tail', hide); const head = crocHead(hide, 'croc'); head.group.scale.setScalar(.82); body.add(head.group);
  const legs = [-1, 1].map(k => ({ k, m: [bone(g, 'g_thigh', hide, .6), bone(g, 'g_shin', hide, .55)], f: put(g, 'claw_foot', hide, [0, 0, 0], .95) })), arms = [-1, 1].map(() => [bone(body, 'g_arm', hide, .42), bone(body, 'g_fore', hide, .42)]);
  const hal = new THREE.Group(); body.add(hal); put(hal, 'g_halberd', GEAR); put(hal, 'fist', hide, [0, 0, 0], 1.25, [Math.PI / 2, 0, 0]); const sh = new THREE.Group(); body.add(sh); put(sh, 'g_shield', GEAR); let walk = 0; const hip = v3(), f = v3(), kn = v3(), s = v3(), e = v3(), h = v3();
  g.scale.setScalar(1.12);
  return { group: g, height: 2.9, dispose: () => disposeCreature(g), pose(t, { tell = 0, strike = 0, k = 0, move = 'chop', dead = 0, speed = 0, dt = 1 / 60, flinch = 0, look = 0, block = 0 } = {}) {
    walk += speed * dt * 8; const bob = Math.abs(Math.sin(walk)) * .05 * speed, breathe = Math.sin(t * 1.6), chop = move === 'chop' ? 1 : 0, wide = move === 'sweep' ? 1 : 0, bash = move === 'bash' ? 1 : 0, shake = Math.sin(t * 43) * .012 * tell * tell, lunge = strike * (chop * .3 + bash * .42 + wide * .12);
    const swing = wide ? lerp(-1.15 * tell, 1.25, strike) : 0, twist = chop * (-tell * .5 + strike * .55) + swing * .75 + bash * (tell * .55 - strike * .75);
    body.position.set(shake, bob - dead * .72 - tell * .09 - strike * .1 - flinch * .05 + breathe * .006, lunge * .5 - tell * .1); body.rotation.set(-tell * (.2 * chop + .06) + lunge + dead * -1.35 - flinch * .3 + Math.min(1, speed) * .07, twist + flinch * .3 + Math.sin(walk) * .07 * speed, Math.sin(walk) * .035 * speed); tail.rotation.set(tell * .25, Math.sin(t * 1.8) * .22 - twist * .75, 0); cloth.rotation.x = Math.sin(walk) * .05 * speed + lunge * -.5;
    head.group.position.set(0, 2.28 + breathe * .008, .16); head.group.rotation.set(.12 + tell * .12 - flinch * .3 - dead * .4, look * .6 - twist * .8 + Math.sin(t * .7) * .09, breathe * .02); head.set(Math.max(tell * .45, strike * .75, flinch * .6, .08 + Math.sin(t * 1.4) * .04));
    legs.forEach(l => { const ph = walk + (l.k > 0 ? 0 : Math.PI), up = Math.max(0, Math.cos(ph)) * .16 * speed, step = (l.k < 0 ? 1 : -1) * (tell * .16 + strike * .34); hip.set(l.k * .22, .98 - dead * .6 - tell * .09 - strike * .1, lunge * .4); f.set(l.k * (.27 + tell * .06), up, Math.sin(ph) * .36 * speed + dead * .7 + step); l.f.position.set(f.x, f.y, f.z + .02); l.f.rotation.set(up, l.k * .18, 0); f.y += .16; kn.set(l.k * .3, (hip.y + f.y) / 2 + .04, (hip.z + f.z) / 2 + .2); limb(l.m[0], hip, kn); limb(l.m[1], kn, f); });
    // 劈砍舉過頭頂；橫掃把戟放平，由右後繞到左前；盾擊時戟收在身後
    const hx = .56 - wide * (tell * .1 + strike * .42), hy = 1.42 + chop * (tell * .72 - strike * .5) - wide * (tell * .06 + strike * .12), hz = .42 + chop * (-tell * .3 + strike * .65) + wide * (strike * .4 - tell * .2) - bash * .2 * (tell + strike); hal.position.set(hx, hy, hz);
    hal.rotation.set(-1.05 + chop * (tell * -.62 + strike * 1.18) + wide * Math.max(tell, strike) * 1.0 + block * .25, wide * lerp(-.95 * tell, 1.15, strike) + chop * strike * .3, wide * Math.max(tell, strike) * (strike > .05 ? -1.35 : -1.1), 'YXZ');
    const sx = lerp(-.58, -.2, Math.max(block, bash * strike)), sy = 1.48 + block * .12 + bash * tell * .05, sz = .5 + block * .16 + bash * (-tell * .28 + strike * .62) - chop * strike * .3; sh.position.set(sx, sy, sz); sh.rotation.set(bash * strike * -.12, lerp(-.35, 0, Math.max(block, bash * strike)) - bash * tell * .5, block * .06);
    arms.forEach((a, i) => { const q = i ? 1 : -1; if (i) h.set(hx, hy, hz); else h.set(sx + .02, sy - .02, sz - .1); s.set(q * .5, 1.95, 0); e.copy(s).lerp(h, .5); e.x += q * .14; e.y -= .12; e.z -= .12; limb(a[0], s, e); limb(a[1], e, h); });
  } };
}

/** 濕地蛙兵：蹲伏跳躍，手持魚叉與荷葉盾 */
export function createFrog() {
  const g = new THREE.Group(), body = new THREE.Group(), sk = FROG[Math.random() * 3 | 0]; g.add(body); put(body, 'f_body', sk); const throat = part(body, S, std(0xb5aa7c, { roughness: .35 }), [0, .91, .3], [.24, .16, .2]);
  body.add(eyePair([-1, 1].map(k => [[k * .272, 1.315, .25], .104, [k * .6, .08, .9]]), { iris: '#e8a92c', rim: '#6a3c0c', flat: true, glow: .25 }));
  const legs = [-1, 1].map(k => ({ k, m: [bone(g, 'f_thigh', sk, .5), bone(g, 'f_shin', sk, .55)], f: put(g, 'f_foot', sk) })), arms = [-1, 1].map(() => [bone(body, 'f_arm', sk, .3), bone(body, 'f_fore', sk, .3)]);
  const fork = new THREE.Group(); body.add(fork); put(fork, 'f_trident', GEAR); put(fork, 'f_fist', sk, [0, 0, 0], .95, [Math.PI / 2, 0, 0]); const pad = put(body, 'f_pad', CLOTH), hip = v3(), f = v3(), kn = v3(), s = v3(), m = v3(), h = v3(), e = v3(); let walk = 0; g.scale.setScalar(1.2);
  const tongue = new THREE.Group(), tm = std(0xb4525a, { roughness: .28 }), rope = part(tongue, C, tm, [0, 0, 0], [1, 1, 1]), tip = part(tongue, S, tm, [0, 0, 0], [.085, .06, .11]); tongue.visible = false; body.add(tongue); const mouth = v3(0, 1.02, .5), end = v3(), up = v3(0, 1, 0), dd = v3();
  return { group: g, height: 1.9, dispose: () => disposeCreature(g), pose(t, { tell = 0, strike = 0, k = 0, move = 'thrust', dead = 0, speed = 0, dt = 1 / 60, flinch = 0, look = 0, air = 0, vert = 0 } = {}) {
    walk += speed * dt * 7; const slam = move === 'slam' ? 1 : 0, lick = move === 'lash' ? 1 : 0, thrust = 1 - slam - lick, hop = Math.abs(Math.sin(walk)) * .4 * speed + Math.sin(Math.min(1, strike) * Math.PI / 2) * .5 * thrust, crouch = tell * (.26 + slam * .1), shake = Math.sin(t * 47) * .012 * tell * tell, kick = Math.max(hop, air * .75);
    body.position.set(shake, hop - crouch - dead * .4 - flinch * .06, 0); body.rotation.set(-tell * (.2 + lick * .12) + strike * (.4 * thrust + .3 * lick) - flinch * .35 + slam * (air > .02 ? -vert * .55 : strike * .35), flinch * .3 + look * .25, dead * 2.8); body.scale.set(1 + tell * .05, 1 - tell * .07 + air * .06, 1 + tell * .05); // 蹲低時壓扁，騰空時拉長
    throat.scale.setScalar(.21 + Math.max(0, Math.sin(t * 5)) * .035 + tell * (.09 + lick * .07));
    legs.forEach(l => { hip.set(l.k * .3, .55 + hop - crouch, -.1); f.set(l.k * (.48 + tell * .05), .02 + (hop - air * .45) * .7 + air * .05, .12 - kick * .8); kn.set(l.k * (.68 - kick * .3), .62 + hop * .55 - crouch * .3 - air * .2, .3 - kick * .7); l.f.position.copy(f); l.f.rotation.set(kick, l.k * .4, 0); f.y += .1; limb(l.m[0], hip, kn); limb(l.m[1], kn, f); });
    // 躍擊：雙手把叉舉過頭再往下插；彈舌：叉收在身側
    h.set(.5, .86 + tell * (.28 + slam * .55) + air * .35 * slam, .28 - tell * .35 + strike * .75 * thrust + slam * strike * .35); fork.position.copy(h); fork.rotation.set(-.5 + tell * (.35 * thrust - .55 * slam) + strike * .32 * thrust + slam * (air > .02 ? lerp(-.3, 1.25, (1 - vert) / 2) : strike * 1.5), 0, 0); pad.position.set(-.5, .8 + tell * .1, .5 - strike * .15); pad.rotation.set(-.15, -.35 - tell * .3, 0);
    arms.forEach((a, i) => { const q = i ? 1 : -1; if (i) e.copy(h); else e.set(-.48, .8 + tell * .1, .42 - strike * .15); s.set(q * .36, .88, .1); m.copy(s).lerp(e, .5); m.x += q * .12; m.y -= .1; m.z -= .04; limb(a[0], s, m); limb(a[1], m, e); });
    const reach = lick * (k > 0 ? Math.sin(Math.min(1, k) * Math.PI) ** .7 : 0) * 5.4; tongue.visible = reach > .05; if (tongue.visible) { end.set(Math.sin(t * 30) * .04, mouth.y - .1 - reach * .03, mouth.z + reach); dd.subVectors(end, mouth); const len = dd.length(); rope.position.copy(mouth).lerp(end, .5); rope.scale.set(.042, len, .042); rope.quaternion.setFromUnitVectors(up, dd.divideScalar(len)); tip.position.copy(end); }
  } };
}
