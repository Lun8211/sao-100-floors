// 水邊的小動物：白鷺站在枯木與淺灘，人一靠近就飛到別處；烏龜趴在枯木上，船過來就滑下水；睡蓮旁有蜻蜓，遠處偶爾有魚躍出。
// 沿用本層規則「越安靜，越危險」：有鱷魚的水域、開打的時候，白鷺一隻也不停。
// 全部是裝飾：不能攻擊、不擋路，也沒有掉落。模型都掛在共用的 Batch 上，不增加繪製次數。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { ISLES } from './data.js';
import { dice } from './flora.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, TAU = Math.PI * 2, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, rnd = (a, b) => a + Math.random() * (b - a);

export function createCritters({ scene, world, player, sound, vfx, mobs, danger, busy }) {
  const { kit, spots } = world, R = dice(1688), node = (pf, o) => { const n = new THREE.Object3D(); if (pf) world.attach(pf, n, o); return n; }, away = (p, x, z) => Math.hypot(p.x - x, p.z - z), show = (n, on) => { if (on && !n.parent) scene.add(n); else if (!on && n.parent) n.removeFromParent(); };

  // ── 停棲點：半沉的枯木、碼頭的樁頂、屋脊，加上各島邊緣剛好淹過腳的淺水 ──
  const perch = spots.perch.map(({ p, sun, yaw }) => ({ x: p[0], y: p[1] - .02, z: p[2], yaw, sun, dry: true, by: null }));
  world.roofs.filter(q => q.hx > 2.4 && q.hz && !q.slope && !q.f && !q.r).forEach((q, i) => { const k = (i % 2 ? .58 : -.62) * q.hx, c = Math.cos(q.ry), s = Math.sin(q.ry); perch.push({ x: q.x + c * k, y: q.y + q.rise + .2, z: q.z - s * k, yaw: q.ry + (i % 3 - 1) * .8, dry: true, by: null }); });
  for (const [ix, iz, r] of ISLES) for (let i = 0; i < 26; i++) { const a = R() * TAU, d = r * (.7 + R() * .6), x = ix + Math.cos(a) * d, z = iz + Math.sin(a) * d, y = world.height(x, z); if (y > -.13 || y < -.3 || perch.some(p => away(p, x, z) < 5) || [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7]].some(([a, c]) => world.blocks(x + a, .5, z + c))) continue; perch.push({ x, y, z, yaw: R() * TAU, by: null }); }
  const risky = (x, z, r = 13) => mobs.some(m => !m.dead && away(m.pos, x, z) < r);

  // ── 白鷺 ──
  const birds = Array.from({ length: 8 }, (_, i) => {
    const stand = node(kit.egret, { near: 17, max: 95 }), fly = node(kit.egretfly, { near: 17, max: 150 }), wing = [1, -1].map(s => { const a = node(kit.egretwing, { near: 17, max: 150 }), b = node(kit.egrettip, { near: 17, max: 150, shadow: false }); a.position.set(s * .06, .03, .02); b.position.set(.42, .012, 0); a.add(b); fly.add(a); return { s, a, b }; });
    return { i, stand, fly, wing, at: null, to: null, t: 0, len: 1, from: v3(), mid: v3(), yaw: 0, bank: 0, wait: rnd(1, 5), peck: 0, next: rnd(3, 9), seed: i * 1.7, pos: v3() };
  });
  const free = (px, pz, lo, hi) => { const c = perch.filter(p => { const d = away(p, px, pz); return !p.by && d > lo && d < hi && !risky(p.x, p.z); }); return c.sort((a, b) => Math.abs(away(a, px, pz) - 30) - Math.abs(away(b, px, pz) - 30)); };
  const settle = (b, p) => { if (b.at) b.at.by = null; b.at = p; p.by = b; b.to = null; b.pos.set(p.x, p.y, p.z); b.yaw = p.yaw + rnd(-1, 1); b.stand.position.copy(b.pos); b.wait = rnd(.6, 1.6); b.next = rnd(2, 8); };
  const depart = b => {
    const list = free(player.pos.x, player.pos.z, 20, 85).filter(p => away(p, b.pos.x, b.pos.z) > 14).slice(0, 5), clear = p => world.sight(b.pos.x, 5, b.pos.z, p.x, 5, p.z), p = list.map(p => [p, clear(p) + Math.random() * .3]).sort((a, c) => c[1] - a[1])[0]?.[0];
    if (b.at) b.at.by = null; b.at = null; b.from.copy(b.pos); if (p) { p.by = b; b.to = p; } else { const a = Math.atan2(b.pos.x - player.pos.x, b.pos.z - player.pos.z) + rnd(-.6, .6); b.to = { x: b.pos.x + Math.sin(a) * 110, y: 34, z: b.pos.z + Math.cos(a) * 110, gone: true }; }
    const dx = b.to.x - b.from.x, dz = b.to.z - b.from.z, l = Math.hypot(dx, dz) || 1, side = rnd(-.22, .22) * l; b.len = l / 7.4; b.t = 0; b.mid.set(b.from.x + dx * .45 - dz / l * side, 0, b.from.z + dz * .45 + dx / l * side); b.top = clamp(l * .13, 3.4, 8); if (away(b.pos, player.pos.x, player.pos.z) < 26) { sound.play('egret'); sound.play('wing'); if (b.pos.y < .1) vfx.splash(b.pos.x, b.pos.z, .22); }
  };
  const path = (b, t, out) => { const u = 1 - t, T = b.to, y = lerp(b.from.y, T.y, smooth(t)) + (T.gone ? 0 : b.top * Math.sin(Math.PI * clamp(t, 0, 1)) ** .75); return out.set(u * u * b.from.x + 2 * u * t * b.mid.x + t * t * T.x, y, u * u * b.from.z + 2 * u * t * b.mid.z + t * t * T.z); };
  const A = v3();
  function bird(b, dt, T) {
    if (b.to) {
      b.t += dt / b.len; const t = Math.min(1, b.t), land = b.to.gone ? 0 : smooth((t - .82) / .18), up = 1 - smooth(t / .16); path(b, t, b.pos); path(b, Math.min(1, t + .02), A); A.sub(b.pos); const yaw = A.lengthSq() > 1e-6 ? Math.atan2(A.x, A.z) : b.yaw, turn = wrap(yaw - b.yaw); b.yaw += turn * Math.min(1, dt * 6); b.bank += (clamp(turn * -2.4, -.6, .6) - b.bank) * Math.min(1, dt * 4);
      const f = T * (17 + up * 5) + b.seed, glide = t > .55 && t < .8 && !b.to.gone ? .22 : 1, amp = (.55 + up * .22 + land * .15) * glide; b.fly.position.copy(b.pos); b.fly.position.y += .45 + Math.sin(f + 1.4) * .05 * glide; b.fly.rotation.set(-up * .5 - land * .75 + .06, b.yaw, b.bank, 'YXZ');
      for (const { s, a, b: tip } of b.wing) { const k = Math.sin(f) * amp + .12 + land * .3; a.rotation.set(0, s * -land * .25, s > 0 ? k : Math.PI - k); tip.rotation.z = (s > 0 ? 1 : -1) * (Math.sin(f - .95) * amp * .85 - .1); }
      if (b.t >= 1) { if (b.to.gone) { b.to = null; b.at = null; b.wait = rnd(14, 26); } else { const p = b.to; settle(b, p); b.yaw = Math.atan2(A.x || Math.sin(b.yaw), A.z || Math.cos(b.yaw)); if (!p.dry && away(p, player.pos.x, player.pos.z) < 40) vfx.ripple(p.x, p.z, .7, .4); } }
      show(b.fly, !!b.to); show(b.stand, false); return;
    }
    if (!b.at) { show(b.fly, false); show(b.stand, false); if ((b.wait -= dt) < 0) { b.wait = 6; if (danger() < .45) { const p = free(player.pos.x, player.pos.z, 26, 80)[0]; if (p) settle(b, p); } } return; }
    const d = Math.hypot(b.pos.x - player.pos.x, (b.pos.y - player.pos.y) * 1.6, b.pos.z - player.pos.z), speed = player.speed || 0; if ((b.wait -= dt) < 0) { b.wait = .3; if (d < (speed > 5 ? 9.5 : speed > .5 ? 6.5 : 3.6) || risky(b.pos.x, b.pos.z, 8) || (danger() > .6 && d < 60)) { depart(b); return; } if (d > 120 && !busy()) { b.at.by = null; b.at = null; b.wait = rnd(1, 4); return; } }
    if ((b.next -= dt) < 0) { b.next = rnd(3, 10); if (!b.at.dry && Math.random() < .45) { b.peck = 1; } else b.face = b.yaw + rnd(-1.2, 1.2); }
    if (b.face !== undefined) b.yaw += wrap(b.face - b.yaw) * Math.min(1, dt * 1.8); if (b.peck > 0) { const was = b.peck; b.peck = Math.max(0, b.peck - dt * 1.5); if (was > .55 && b.peck <= .55 && d < 40) vfx.ripple(b.pos.x + Math.sin(b.yaw) * .55, b.pos.z + Math.cos(b.yaw) * .55, .4, .5); }
    const k = b.peck > 0 ? Math.sin(Math.PI * clamp(b.peck, 0, 1)) ** 2 : 0; b.stand.rotation.set(k * .95 + Math.sin(T * .7 + b.seed) * .015, b.yaw, 0, 'YXZ'); show(b.stand, true);
  }

  // ── 烏龜：只待在鎮外船道旁的枯木上 ──
  const logs = perch.filter(p => p.sun).sort((a, b) => away(a, 0, 88) - away(b, 0, 88)).slice(0, 7), turtles = logs.map((p, i) => { const n = node(kit.turtle, { near: 9, max: 52 }); return { n, i, x: p.sun[0], z: p.sun[2], y: p.sun[1] + .01, yaw: p.yaw + Math.PI / 2 + (i % 3 - 1) * .5, s: .85 + i % 3 * .16, t: 0, st: 'sun' }; });
  function turtle(q, dt, T) {
    const d = away(q, player.pos.x, player.pos.z); if (d > 70) { show(q.n, false); return; }
    if (q.st === 'sun') { if (d < 5.2 || risky(q.x, q.z, 6)) { q.st = 'slip'; q.t = 0; } } else if (q.st === 'slip') { q.t += dt / .75; if (q.t >= 1) { q.st = 'gone'; q.t = rnd(24, 40); vfx.splash(q.x + Math.sin(q.yaw) * .75, q.z + Math.cos(q.yaw) * .75, .28); if (d < 24) sound.play('plop'); } } else if (q.st === 'gone') { if ((q.t -= dt) < 0 && d > 15) { q.st = 'climb'; q.t = 1; } } else { q.t -= dt / 3.2; if (q.t <= 0) { q.t = 0; q.st = 'sun'; } }
    const k = q.st === 'sun' ? 0 : clamp(q.t, 0, 1) ** 1.6; show(q.n, q.st !== 'gone'); q.n.position.set(q.x + Math.sin(q.yaw) * k * .8, q.y - k * .5, q.z + Math.cos(q.yaw) * k * .8); q.n.rotation.set(k * .85 + Math.sin(T * .5 + q.i) * .012, q.yaw, 0, 'YXZ'); q.n.scale.setScalar(q.s);
  }

  // ── 蜻蜓：在水邊懸停，忽然換位置 ──
  const flies = Array.from({ length: 6 }, (_, i) => ({ n: node(kit.dragonfly, { near: 1e9, max: 20, shadow: false }), p: v3(), q: v3(), home: null, wait: i * .4, i }));
  function fly(f, dt, T, day) {
    if (!f.home || away(f.home, player.pos.x, player.pos.z) > 17) { if ((f.wait -= dt) > 0 || !day) { show(f.n, false); return; } f.wait = rnd(.5, 1.6); const a = rnd(0, TAU), r = rnd(3, 11), x = player.pos.x + Math.cos(a) * r, z = player.pos.z + Math.sin(a) * r, y = world.height(x, z); if (y > -.2 || y < -2.6 || world.floorAt(x, z, 3) > .3) return; f.home = { x, z }; f.p.set(x, .6, z); f.q.copy(f.p); }
    if ((f.wait -= dt) < 0) { f.wait = rnd(.5, 2.4); f.q.set(f.home.x + rnd(-1.6, 1.6), rnd(.3, 1.15), f.home.z + rnd(-1.6, 1.6)); } A.subVectors(f.q, f.p); if (A.x * A.x + A.z * A.z > .02) f.yaw = Math.atan2(A.x, A.z); f.p.addScaledVector(A, Math.min(1, dt * 5.5)); f.n.position.copy(f.p); f.n.position.y += Math.sin(T * 3 + f.i) * .02; f.n.rotation.set(-.08, f.yaw || 0, Math.sin(T * 60 + f.i) * .16); show(f.n, day);
  }

  // ── 魚躍 ──
  const jump = { n: node(kit.jumpfish, { near: 1e9, max: 60, shadow: false }), t: -1, wait: 6, x: 0, z: 0, yaw: 0, h: .7, s: 1 };
  function leap(dt) {
    if (jump.t < 0) { if ((jump.wait -= dt) > 0) return; jump.wait = .4; if (danger() > .5) return; const a = rnd(0, TAU), r = rnd(9, 24), x = player.pos.x + Math.cos(a) * r, z = player.pos.z + Math.sin(a) * r; if (world.height(x, z) > -1.4 || world.floorAt(x, z, 3) > .05) return; /* 挑到淺水就很快再挑一次 */ jump.wait = rnd(9, 22); Object.assign(jump, { t: 0, x, z, yaw: rnd(0, TAU), h: rnd(.45, 1), s: rnd(.8, 1.5) }); vfx.splash(x, z, .3); if (r < 18) sound.play('plop'); }
    jump.t += dt / .72; const k = jump.t; if (k >= 1) { jump.t = -1; show(jump.n, false); const e = 1.1 * jump.s; vfx.splash(jump.x + Math.sin(jump.yaw) * e, jump.z + Math.cos(jump.yaw) * e, .42); if (away(jump, player.pos.x, player.pos.z) < 18) sound.play('plop'); return; }
    const e = k * 1.1 * jump.s; jump.n.position.set(jump.x + Math.sin(jump.yaw) * e, -.1 + 4 * jump.h * k * (1 - k), jump.z + Math.cos(jump.yaw) * e); jump.n.rotation.set((k - .5) * 2.1, jump.yaw, k * 1.4, 'YXZ'); jump.n.scale.setScalar(jump.s); show(jump.n, true);
  }

  { const near = free(player.pos.x, player.pos.z, 16, 90); birds.slice(0, 7).forEach((b, i) => { const p = near[i * 2] || near.find(q => !q.by); if (p && !p.by) settle(b, p); }); }
  return {
    birds, turtles, flies, jump, perch,
    /** 嚇飛附近的鳥（鑼聲、怒吼、落水） */
    startle(x, z, r = 20) { for (const b of birds) if (b.at && away(b.pos, x, z) < r) b.wait = Math.min(b.wait, Math.random() * .5), depart(b); },
    update(dt, T, night) { const day = night < .45; for (const b of birds) bird(b, dt, T); for (const q of turtles) turtle(q, dt, T); for (const f of flies) fly(f, dt, T, day); leap(dt); },
    dispose() { for (const o of [...birds.flatMap(b => [b.stand, b.fly]), ...turtles.map(q => q.n), ...flies.map(f => f.n), jump.n]) o.removeFromParent(); },
  };
}
