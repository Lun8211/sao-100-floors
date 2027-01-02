// 配水鑼與領水：鎮上的清水按人頭配。鑼一聲輪到孩子與病人，兩聲輪到住戶，三聲才輪到旅人。
// 主角第一次走進塔下廣場後開始敲；敲過三聲，就能到汲水塔的水池邊領今天的那一瓢，一天一次。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';

const CALL = [['孩子與病人先領水', 'Children and the sick draw first'], ['輪到住戶領水', 'The homes draw now'], ['輪到旅人了，水池邊可以領一瓢', 'Travellers may draw. One dipper each, at the basin']], NUM = ['一', '兩', '三'], COUNT = ['once', 'twice', 'three times'];
export const RATION = { first: 6, gap: 26, again: 420, beat: 1.05, sip: 3.1, reach: 3.85 };

/** heal 由主程式提供（回滿體力）；startle 讓鑼聲驚起附近的白鷺 */
export function createRation(C, { heal, startle }) {
  const { L, P, sound, world, save, persist, clock, toast } = C, [gx, , gz] = world.spots.gong, disc = world.spots.gongDisc, cup = new THREE.Object3D(); world.attach(world.kit.cup, cup, { near: 12, max: 40 }); cup.position.set(.01, .02, 0);
  let n = 0, t = -1, left = 0, beat = 0, swing = 0, age = 0, sip = 0, seen = false; const day = () => clock.time.aincradDay, drawn = () => (save.water === day() ? save.sips || 1 : 0), share = () => (C.perk?.('barrel') === 'homes' ? 2 : 1), near = (x, z, r) => Math.hypot(P.pos.x - x, P.pos.z - z) < r;
  const strike = () => { const d = Math.hypot(P.pos.x - gx, P.pos.z - gz); swing = 1; age = 0; if (d < 90) sound.play('gong', Math.max(.06, 1 - d / 90) ** 1.6); };
  const api = {
    get round() { return n; }, get open() { return n === 3 && drawn() < share(); }, get sipping() { return sip > 0; },
    target: () => (api.open && !sip && P.pos.y > .9 && near(0, 92, RATION.reach) ? { kind: 'ration', text: L('領一瓢水', 'Draw your dipper of water') } : null),
    /** 舀水、喝兩口；中途走開就算了，水還留著 */
    draw() { if (!api.target()) return false; sip = .001; P.yaw = Math.atan2(-P.pos.x, 92 - P.pos.z); sound.play('pour'); C.avatar?.setEmote?.('EatSnack', { fadeIn: .25 }); C.reach?.hand(-1).add(cup); return true; },
    stop() { if (!sip) return; sip = 0; cup.removeFromParent(); C.avatar?.setEmote?.(null, { fadeIn: .2 }); },
    update(dt, idle = true) {
      if (swing > .003) { age += dt; swing *= Math.exp(-dt * .55); disc.rotation.x = Math.sin(age * 5.2) * .2 * swing; }
      if (left > 0 && (beat -= dt) <= 0) { left--; beat = RATION.beat; strike(); }
      if (sip) { const was = sip; sip += dt; if (P.speed > .3 || P.dead || P.act > 0) { api.stop(); return; } for (const k of [1.25, 2.05]) if (was < k && sip >= k) sound.play('gulp'); if (sip > RATION.sip) { api.stop(); save.sips = drawn() + 1; save.water = day(); persist(); heal(); C.emit?.('ration', {}); toast(drawn() < share() ? L('清水下肚，體力全滿。今天還能再領一次', 'Clean water. HP restored. You may draw once more today') : L('清水下肚，體力全滿。今天的份領過了', 'Clean water. HP restored. That was your share for today')); } }
      if (!idle) return; if (t < 0) { if (!near(0, 97, 17)) return; t = RATION.first; }
      if ((t -= dt) > 0) return; n = n % 3 + 1; t = n < 3 ? RATION.gap : RATION.again; left = n; beat = 0; if (n === 1) startle?.(gx, gz, 30);
      if (!seen && near(0, 97, 60)) toast(L(`鑼敲${NUM[n - 1]}聲：${CALL[n - 1][0]}`, `The gong sounds ${COUNT[n - 1]}. ${CALL[n - 1][1]}`)); if (n === 3) seen = true;
    },
  };
  return api;
}
