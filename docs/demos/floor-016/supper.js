// 《一鍋鮮》：帶三尾魚給烏瑪，坐在攤子前喝完一碗。沒有輸贏，是釣完魚以後的一段晚飯時間。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { draw, PAL } from './stage.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const SAY = [['今天這幾尾不錯，湯頭會甜。', 'Good fish today. The broth will be sweet.'], ['慢點喝，燙。', 'Slowly. It is hot.'], ['骨頭放桌上，等等拿去給鷺鷥。', 'Leave the bones on the counter. The egrets get those.'], ['下次帶尾根縫鱧來，我燉給你看。', 'Bring me a snakehead next time. I will show you a real stew.']];

/** names 為下鍋的魚；done 在喝完時呼叫（回血與飽足感由主程式處理） */
export function createSupper(C, { names = [], done } = {}) {
  const { L, stage, world, scene, P, sound, vfx } = C, uma = C.life.folk.uma, K = world.spots.cook, H = world.spots.hall, eve = Math.hypot(uma.pos.x - H.at(4.05, 0, -1.55)[0], uma.pos.z - H.at(4.05, 0, -1.55)[2]) < 2.5;
  // 白天坐攤子前的樹墩，天黑後坐長屋火塘邊；eye／aim 是鏡頭位置與注視點
  const F = eve ? H : K, S = eve ? { seat: [2.8, -1.2], face: [4.05, 0], eye: [5, 2.05, 2.65], aim: [3.38, .9, -.56], fov: 43 } : { seat: [.75, 1.75], face: [-.2, 0], eye: [-1.95, 1.5, 2.6], aim: [.22, .96, .5], fov: 42 }, at = q => v3(...F.at(q[0], q[1], q[2]));
  const seat = { p: at([S.seat[0], 0, S.seat[1]]), h: .43 }, look = at([S.face[0], 0, S.face[1]]), eye = at(S.eye), aim = at(S.aim), view = { p: v3().copy(eye), l: v3().copy(aim), fov: S.fov, ease: 2 }, bowl = new THREE.Object3D(), pos = v3(), head = v3();
  let t = 0, sips = 0, off, bone = null, ended = false, line = SAY[Math.floor(Math.random() * SAY.length)], steam = 0; const LEN = 10.5, SIP = [2.6, 5, 7.4];
  return {
    id: 'supper', view, mood: 'town', eve, get t() { return t; }, get seat() { return seat; },
    begin() { stage.open(this, L('一鍋鮮', 'One-Pot Stew')); P.pos.copy(seat.p); P.yaw = Math.atan2(look.x - seat.p.x, look.z - seat.p.z); P.sink = seat.h - .46; C.avatar.setEmote?.('SitBench', { fadeIn: .05 }); scene.add(bowl); off = world.attach(world.kit.bowl, bowl, { near: 30, max: 60 }); sound.play('pour'); stage.tip(names.join(L('、', ', '))); },
    update(dt) {
      t += dt; const y = P.yaw, fx = Math.sin(y), fz = Math.cos(y), lx = Math.cos(y), lz = -Math.sin(y); bone ||= C.avatar.group.getObjectByName('Head'); if (bone) bone.getWorldPosition(head); else head.copy(P.pos).setY(P.pos.y + 1.1); let k = 0; for (const s of SIP) k = Math.max(k, smooth(s - .7, s, t) * (1 - smooth(s + .75, s + 1.4, t))); if (sips < SIP.length && t > SIP[sips]) { sips++; sound.play('gulp', .7); if (sips === 2) stage.big(L('暖起來了', 'Warm again'), '', 1.4, 'good'); }
      pos.set(P.pos.x + fx * .37, P.pos.y + .72 + Math.sin(t * 1.4) * .004, P.pos.z + fz * .37); pos.lerp(v3(head.x + fx * .15, head.y - .015, head.z + fz * .15), k); bowl.position.lerp(pos, t < .1 ? 1 : Math.min(1, dt * 14)); bowl.rotation.set(-k * .62, y, 0, 'YXZ');
      for (const s of [1, -1]) C.reach.to(s, v3(bowl.position.x + lx * s * .078, bowl.position.y - .01, bowl.position.z + lz * s * .078), v3(fx * .8 - lx * s * .55, .12, fz * .8 - lz * s * .55), v3(lx * s * .35, 1, lz * s * .35), v3(s * .75, -.75, -.1), .5); C.reach.look(.22 * (1 - k) - .12 * k, 0, .04 + k * .05); view.p.lerpVectors(eye, aim, t * .011);
      if ((steam -= dt) < 0) { steam = .3; vfx.dust(bowl.position.x, bowl.position.y + .12, bowl.position.z, .13, 0xe8ece6); } if (t > LEN && !ended) { ended = true; done?.(); C.quit(); }
    },
    press() { if (t > 1.5 && !ended) { ended = true; done?.(); C.quit(); } }, release() {},
    hud(g, w, h) { const q = C.project(uma.pos, 1.98); if (t > .8 && t < 6 && q) { const s = L(line[0], line[1]); g.font = '600 16px "Noto Sans TC",sans-serif'; const n = Math.min(w - 30, g.measureText(s).width + 28), x = clamp(q[0], n / 2 + 10, w - n / 2 - 10), y = clamp(q[1], 92, h - 90); draw.plate(g, x - n / 2, y - 17, n, 34, 6); draw.text(g, s, x, y + 1, 16, PAL.ivory); } },
    leave() { this.press(); if (!ended) { ended = true; C.quit(); } },
    end() { off(); bowl.removeFromParent(); C.reach.free(); C.avatar.setEmote?.(null, { fadeIn: .05 }); P.sink = 0; const y = P.yaw; P.pos.set(P.pos.x - Math.sin(y) * .6, P.pos.y, P.pos.z - Math.cos(y) * .6); },
  };
}
