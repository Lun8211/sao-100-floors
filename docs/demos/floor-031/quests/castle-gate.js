/**
 * Who may walk into the citadel. Two of the Order stand at its gate, the only way in on foot; the old drain is the secret one. ai_assisted: true
 * Rules after the floor's own papers: Shen Shuang's word opens the gate (README of the floor, the drawbridge), Lu Hengshan answers for it
 * (npcs/npc-lu-hengshan.md). Those of good name (karma 20 and more) and whoever brings Zhou Yi's ledger may see him: a guard takes them
 * straight to the garrison hall and back to the gate, and they go nowhere else. Outlaws (-50 and less) are turned away.
 * No DOM and no three.js; test: floors/floor-031/tools/castle-gate.test.mjs. The lines are drafts for the floor keeper.
 */
export const GATE = { z: -125.2, half: 6, low: 2, high: 8 };
export const GUARDS = [{ x: -2, z: -124.3, y: 4, yaw: 0.2 }, { x: 2, z: -124.3, y: 4, yaw: -0.2 }];
export const PASS = 'flag_f031_citadel_pass';   // Shen Shuang's leave
export const GOOD_NAME = 20; export const OUTLAW = -50;

/** Who can be asked for, and the room a guest is taken to. */
export const HOST = { name: '陸衡山', room: 'garrison-hall' };
/** Where a guest is set down again: on the bridge, before the guards. */
export const BACK = { x: 0, y: 4, z: -121 };

/** { open, guest, why }. `open`: they may walk in and go where they like; `guest`: a guard takes them to the host. `joined`: the side the player has joined ('Order', ...) or null; `invited`: the Order has asked them and they are thinking it over; `errand`: they bring Zhou Yi's ledger to Lu Hengshan. */
export function gateFor({ karma = 0, joined = null, pass = false, errand = false, invited = false } = {}) {
  if (pass) return { open: true, guest: false, why: 'pass' };
  if (karma <= OUTLAW) return { open: false, guest: false, why: 'outlaw' };
  if (joined === 'Order') return { open: true, guest: false, why: 'joined' };
  if (errand) return { open: false, guest: true, why: 'errand' };
  if (invited) return { open: false, guest: true, why: 'invited' };   // asked to join and still thinking: the offer stands, whatever became of the karma
  if (karma >= GOOD_NAME) return { open: false, guest: true, why: 'name' };
  return { open: false, guest: false, why: karma <= -20 ? 'shady' : 'stranger' };
}

export const GATE_LINES = {
  pass: '守門衛兵立正行禮：「城主有令，請進。」',
  joined: '守門衛兵：「自己人。進去吧，別在門洞裡擋路。」',
  errand: '守門衛兵看了看你手上的帳冊，臉色變了：「要交給陸執行官？在這裡等我通報，我帶你進去。」',
  invited: '守門衛兵：「陸執行官交代過，你想好了隨時可以來見他。我帶你去。」',
  name: '守門衛兵行了軍禮：「演武場的事我們聽說了。要塞裡不能隨便走動，但你想見誰，我可以帶你去。」',
  stranger: '守門衛兵橫過長槍：「止步。要塞不對外開放。想進來，得是守秩軍的人；想見人，得有好名聲（善惡值 +20）。」',
  shady: '守門衛兵橫過長槍，盯著你的手：「你在演武場幹的好事，這裡都知道。回去。」',
  outlaw: '守門衛兵拔出劍：「橘名罪犯！再往前一步，就別想走了。」',
  lead: '守門衛兵：「跟緊我，別亂看。」他帶你穿過下城，直接來到駐軍大廳。',
  back: '守門衛兵把你送回正門：「事情辦完了，請回吧。」',
};
export const visitPrompt = `求見${HOST.name}（衛兵帶路）`;

/** Does a step from z0 to `at` go in through the gate? Going out is never stopped, so nobody is shut in. */
export const goesIn = (z0, at) => z0 >= GATE.z && at.z < GATE.z && Math.abs(at.x) < GATE.half && at.y > GATE.low && at.y < GATE.high;
