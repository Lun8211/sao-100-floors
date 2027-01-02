// 汲脈鎮的日常：誰在哪裡、手上做什麼，依塔鐘改變。白天盧卡守船、烏瑪攪鍋、佩塔補網、東戈扛鹽；
// 天黑以後，除了守著西棧橋的哈坎，大家都到共灶長屋圍著火塘坐。活動可以用 hold() 借走一個人，結束再 free()。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { createFloat, createLines } from './tackle.js';
import { createFolk, FOLK } from './townsfolk.js';
import { tr } from './data.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), clamp = THREE.MathUtils.clamp, Q = Math.PI / 2;
export const PEOPLE = {
  luka: { name: { zh: '盧卡', en: 'Luka' }, role: { zh: '渡船船夫', en: 'Ferryman' }, lines: [
    { zh: '水底下的根會動。去年過得去的縫，今年不一定。', en: 'The roots move down there. A gap that fit last year may not fit now.' }, { zh: '鼓聲落下那一刻下槳，船自己會走。', en: 'Dip the paddle when the drum lands. The boat does the rest.' }, { zh: '翻船就游回來。槳別丟，那是我爸削的。', en: 'If you flip, swim back. Keep the paddle. My father carved it.' }] },
  uma: { name: { zh: '烏瑪', en: 'Uma' }, role: { zh: '一鍋鮮掌勺', en: 'Stew cook' }, lines: [
    { zh: '鹽放一撮就夠，水裡本來就鹹。', en: 'One pinch of salt. The water brings the rest.' }, { zh: '泥鬚鯰要先用柴灰搓過，不然整鍋都是泥味。', en: 'Rub a mudwhisker with ash first, or the whole pot tastes of mud.' }, { zh: '晚上我把鍋搬去長屋，冷了就過來。', en: 'I take the pot to the longhouse at night. Come over if you get cold.' }] },
  hakan: { name: { zh: '哈坎', en: 'Hakan' }, role: { zh: '老漁人', en: 'Old fisher' }, lines: [
    { zh: '小抖是在試味道，整個沉下去才是咬。', en: 'A twitch is a taste. When the float goes under, that is a bite.' }, { zh: '老銅鑼我釣到過一次。竿子牠帶走了，線還在我這裡。', en: 'I hooked Old Gong once. He kept the rod. I kept the line.' }, { zh: '下雨的時候，雨鼓魚自己會靠過來。', en: 'When it rains, the raindrums come to you.' }] },
  petta: { name: { zh: '佩塔', en: 'Petta' }, role: { zh: '補網人', en: 'Net mender' }, lines: [
    { zh: '網破一個洞，要補三個結。', en: 'One hole, three knots.' }, { zh: '競舟我贏在彎道。直線？東戈那雙手，誰追得上。', en: 'I win the bends. The straights belong to Dongo and those arms.' }, { zh: '水面上有兩個不動的凸點，繞過去。那是眼睛。', en: 'Two bumps that never move? Go around. Those are eyes.' }] },
  dongo: { name: { zh: '東戈', en: 'Dongo' }, role: { zh: '扛鹽工', en: 'Salt porter' }, lines: [
    { zh: '一簍鹽跟我弟弟一樣重。吃過晚飯的那種。', en: 'One basket of salt weighs as much as my brother. After dinner.' }, { zh: '我船划得快，轉彎就看運氣。', en: 'I paddle fast. Turning is luck.' }, { zh: '下雨天不扛鹽，扛到鎮上只剩半簍。', en: 'No hauling in the rain. Half the basket is gone by the time I get here.' }] },
};

export function createLife({ scene, world, pools, floorAt, player, clock }) {
  const S = world.spots, kit = world.kit, folk = {}, nodes = {}; let mode = '', cheerT = 0, busy = false, T = 0;
  const out = (x, z, yaw, sec, arms, o = {}, base = 'stand', x2 = {}) => ({ p: v3(x, floorAt(x, z, 1.7), z), yaw, sec, arms, o, base, ...x2 });
  const on = (F, a, c, yaw, sec, arms, o = {}, base = 'stand', x2 = {}) => { const p = F.at(a, 0, c); return { p: v3(...p), yaw: F.ry + yaw, sec, arms, o, base, ...x2 }; };
  const oar = { hand: { '-1': 'oar' } }, cup = { hand: { '-1': 'cup' } }, H = S.hall;
  const edge = { p: v3(-46.02, .62, 95.05), yaw: -Q, sec: 1e9, arms: 'fish', o: { seat: .02, feet: -.36, reach: .34, spread: .11, lean: .1, keep: true }, base: 'sit', hand: { '-1': 'rod' } };
  const PLAN = {
    day: {
      luka: [out(37, 96.2, 0, 14, 'hold', { at: { '-1': [-.3, .98, .12] }, keep: true }, 'stand', oar), out(42.9, 97.3, Q, 9, 'shade'), out(38.6, 97.7, .5, 7, 'belt')],
      uma: [on(S.cook, -.42, -1.02, 0, 16, 'stir', { pot: [.02, .55, .62], keep: true }, 'stand', { hand: { '-1': 'ladle' } }), on(S.cook, -.42, -1.02, 0, 5, 'shade'), on(S.cook, -.42, -1.02, 0, 7, 'hip')],
      hakan: [edge],
      petta: [on(S.net, -.45, 2.95, 0, 1e9, 'mend', { seat: .43, reach: .36, keep: true }, 'sit', { hand: { '-1': 'shuttle' } })],
      dongo: [on(S.salt, .6, 4.75, Math.PI - .2, 9, 'belt', {}, 'stand', { load: 1 }), out(-21.9, 97.4, Q, 0, 'relax', {}, 'stand', { load: 1 }), out(-11.6, 97, .9, 0, 'relax', {}, 'stand', { load: 1 }), out(-9.1, 99.8, -.45, 7, 'wipe', { top: .95 }), out(-9.6, 98.4, 1.9, 6, 'shade'), out(-11.6, 97, -Q, 0, 'relax'), out(-21.9, 97.4, -.5, 0, 'relax')],
    },
    eve: {
      luka: [on(H, 2.75, 1.15, 2.3, 1e9, 'drink', { seat: .43, top: .55, far: .3, keep: true }, 'sit', cup)],
      uma: [on(H, 4.05, -1.55, 0, 1e9, 'stir', { pot: [0, 1.26, 1.52], far: .5, up: .52, keep: true }, 'stand', { hand: { '-1': 'ladle' }, long: 1.34 })],
      hakan: [edge],
      petta: [on(H, 5.5, .15, -Q, 1e9, 'drink', { seat: .05, feet: .07, reach: .42, top: .34, far: .34, cycle: 11, keep: true }, 'sit', cup)],
      dongo: [on(H, -4.85, 1.25, Q, 1e9, 'drink', { seat: .05, feet: .07, reach: .44, spread: .2, top: .36, far: .42, cycle: 7, keep: true }, 'sit', cup)],
    },
  };
  // 手上的道具：每人每種只登記一次，要用的時候掛到手上，不用就拿掉（不在場景裡就不會畫）
  const REST = { oar: [0, .05, 0], cup: [.01, .02, 0], ladle: [0, 0, 0], rod: [0, 0, 0], shuttle: [0, .06, 0] };
  const prop = (id, n, long = 1) => { const k = id + n; let o = nodes[k]; if (!o) { o = nodes[k] = new THREE.Object3D(); o.position.set(...(REST[n] || [0, 0, 0])); world.attach(kit[n], o, { near: 12, max: 46, shadow: n === 'oar' || n === 'rod' }); } o.scale.setScalar(long); return o; };
  const give = (q, s) => { for (const k of [1, -1]) { const n = s?.hand?.[k], h = q.hands[k]; for (const c of [...h.children]) if (c.userData.life) c.removeFromParent(); if (n) { const o = prop(q.id, n, s.long); o.userData.life = true; h.add(o); } } };
  const pack = new THREE.Object3D(); pack.position.set(-.17, 1.47, -.1); pack.rotation.set(.1, 0, .16); pack.scale.setScalar(1.1); world.attach(kit.basketSalt, pack, { near: 16, max: 60 });
  { const o = S.net.at(-.45, 0, 2.95), s = new THREE.Object3D(); s.position.set(...o); scene.add(s); world.attach(kit.stump, s, { near: 16, max: 90 }); }

  for (const id of FOLK) { const q = createFolk(id), s = { x: 0, z: 0, r: .34, off: true }; Object.assign(q, { pos: q.group.position, yaw: 0, stops: [], i: 0, leg: false, wait: 0, held: false, solid: s, tell: 0 }); world.solids.push(s); scene.add(q.group); q.snap(1); folk[id] = q; }
  const load = (q, v) => { if (q.id !== 'dongo') return; if (v) { q.group.add(pack); q.arms = 'hold'; q.o = { at: { '-1': [-.27, 1.6, .06, .9, .3, .2] } }; } else pack.removeFromParent(); };
  const ease = (q, s) => { q.leg = false; q.wait = s.sec * (.75 + Math.random() * .5); q.base = s.base; q.arms = s.arms; q.o = { ...s.o }; give(q, s); if (s.sec) load(q, false); };
  const place = (q, s) => { q.pos.copy(s.p); q.yaw = s.yaw; q.group.rotation.y = q.yaw; ease(q, s); q.snap(T + 3); };
  function arrange(m) { mode = m; for (const id of FOLK) { const q = folk[id]; q.stops = PLAN[m][id]; q.i = 0; if (!q.held) place(q, q.stops[0]); } }
  const wants = () => (clock.time.hours > 6.4 && clock.time.hours < 17.4 ? 'day' : 'eve'), hidden = q => Math.hypot(q.pos.x - player.pos.x, q.pos.z - player.pos.z) > 34;
  const head = v3(), far = v3(), tip = v3(), line = createLines(scene, 1, 18), bob = createFloat(); bob.visible = false; bob.scale.setScalar(.8); scene.add(bob); if (world.water) world.water.skip(line.obj);
  const api = {
    folk, PEOPLE, get mode() { return mode; }, give, prop,
    /** 換時段：平常等玩家走遠才換位置，now 為立刻換 */
    arrange(now) { const m = wants(); if (m !== mode && (now || !mode || (!busy && Object.values(folk).every(hidden)))) arrange(m); },
    hold(id) { const q = folk[id]; q.held = true; q.leg = false; q.look = null; give(q, null); load(q, false); return q; },
    put(q, p, yaw, base, arms, o = {}) { q.pos.copy(p); q.yaw = yaw; q.group.rotation.y = yaw; q.base = base; q.arms = arms; q.o = o; q.snap(T + 3); },
    free(id) { const q = folk[id]; if (!q.held) return; q.held = false; q.joy = 0; q.look = null; q.i = 0; if (q.group.parent !== scene) scene.add(q.group); place(q, q.stops[0]); }, set busy(b) { busy = b; },
    /** 附近的人一起叫好 */
    cheer(sec = 2.4, big = false, from = player.pos, r = 18) { cheerT = sec; for (const id of FOLK) { const q = folk[id]; if (q.held || q.pos.distanceTo(from) > r) continue; if (!q.was) q.was = { arms: q.arms, o: q.o }; q.joy = 1; if (q.o.keep) continue; q.arms = big || q.seed % 2 > 1 ? 'cheer' : 'clap'; if (q.base === 'sit') q.o = { ...q.o, one: false }; } },
    /** 靠得最近、能說話的人 */
    near(max = 2.6) { let best = null, d0 = max; for (const id of FOLK) { const q = folk[id]; if (q.held) continue; const reach = id === 'uma' ? 1.5 : .3, d = Math.hypot(q.pos.x - player.pos.x, q.pos.z - player.pos.z) - reach; if (d < d0 && Math.abs(q.pos.y - player.pos.y) < 1.2) { d0 = d; best = { kind: 'folk', id, q }; } } return best; },
    say(id) { const q = folk[id], P = PEOPLE[id]; q.n = ((q.n ?? -1) + 1) % P.lines.length; q.tell = 4.6; return { q, name: tr(P.name), text: tr(P.lines[q.n]) }; },
    /** 哈坎的竿梢；釣線由 tackle.js 畫 */
    rodTip(q = folk.hakan, n = 'hakanrod') { const o = nodes[n]; if (!o || !o.parent || !q.group.visible) return null; o.updateWorldMatrix(true, false); return tip.set(0, 2.62, .12).applyMatrix4(o.matrixWorld); },
    update(t, dt, cam) {
      T = t; if ((api.tick = (api.tick || 0) - dt) < 0) { api.tick = 1.2; api.arrange(false); }
      if (cheerT > 0 && (cheerT -= dt) <= 0) for (const q of Object.values(folk)) if (q.was) { q.arms = q.was.arms; q.o = q.was.o; q.joy = 0; q.was = null; }
      for (const q of Object.values(folk)) {
        if (q.group.parent !== scene) { q.group.visible = true; q.solid.off = true; q.look = null; q.update(t, dt); continue; } // 坐在船上：位置跟著船走
        const dx = q.pos.x - cam.x, dz = q.pos.z - cam.z, d = Math.hypot(dx, dz); q.group.visible = d < 90 && !q.away; q.solid.off = !q.group.visible || q.held; q.solid.x = q.pos.x; q.solid.z = q.pos.z; if (!q.group.visible) continue;
        if (!q.held && q.stops.length) {
          const s = q.stops[q.i]; if (q.leg) { far.subVectors(s.p, q.pos).setY(0); const l = far.length(), a = Math.atan2(far.x, far.z), e = wrap(a - q.yaw); q.yaw += e * Math.min(1, dt * 5); const blocked = q.tell > 4.8 || Math.hypot(player.pos.x - q.pos.x, player.pos.z - q.pos.z) < 1 && Math.abs(wrap(Math.atan2(player.pos.x - q.pos.x, player.pos.z - q.pos.z) - q.yaw)) < 1; q.speed += ((blocked ? 0 : Math.min(q.id === 'dongo' ? 1.05 : 1.25, l * 2 + .2) * clamp(1.2 - Math.abs(e), .1, 1)) - q.speed) * Math.min(1, dt * 5); if (l < (s.sec ? .09 : .35)) { if (s.sec) ease(q, s); else q.i = (q.i + 1) % q.stops.length; } else { q.base = q.speed > .12 ? 'walk' : 'stand'; q.pos.x += Math.sin(q.yaw) * q.speed * dt; q.pos.z += Math.cos(q.yaw) * q.speed * dt; q.pos.y += (floorAt(q.pos.x, q.pos.z, q.pos.y + .3) - q.pos.y) * Math.min(1, dt * 10); } }
          else { q.yaw += wrap(s.yaw - q.yaw) * Math.min(1, dt * 5); if (q.tell <= 0 && q.stops.length > 1 && (q.wait -= dt) < 0) { q.i = (q.i + 1) % q.stops.length; const n = q.stops[q.i]; if (n.p.distanceTo(s.p) < .05) ease(q, n); else { q.leg = true; q.arms = 'relax'; q.o = {}; q.speed = 0; give(q, null); load(q, s.load); } } }
        }
        q.group.rotation.y = q.yaw; q.tell = Math.max(0, q.tell - dt); q.talk = q.tell > 1 ? 1 : 0; const pd = q.pos.distanceTo(player.pos); if (!q.held) q.look = (q.tell > 0 || (pd < 3.4 && !['fish', 'mend', 'stir'].includes(q.arms))) ? head.copy(player.pos).setY(player.pos.y + 1.62) : null;
        if (d < 30 || (q.skip = !q.skip)) q.update(t, d < 30 ? dt : dt * 2);
      }
      // 哈坎自己的釣線：浮標在水面上晃，偶爾被碰一下
      const h = folk.hakan, p = !h.held && h.group.visible && Math.hypot(h.pos.x - cam.x, h.pos.z - cam.z) < 42 ? api.rodTip() : null; if (p) { const dip = Math.max(0, Math.sin(t * .43) - .94) * 1.6; bob.position.set(h.pos.x - 5.1, -.02 + Math.sin(t * 1.9) * .012 - dip, h.pos.z - .7); bob.rotation.set(Math.sin(t * 1.3) * .08, 0, .14 + Math.sin(t * 1.7) * .06); line.set(0, p, far.copy(bob.position).setY(bob.position.y + .2), .12); } else if (bob.visible) line.set(0, null); bob.visible = !!p;
    },
  };
  api.arrange(true); return api;
}
