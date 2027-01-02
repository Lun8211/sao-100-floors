/**
 * 第 47 層 — 野外新怪（2026-12-30，沿用既有 rig 換皮＋新行為，不新增高面數模型）
 * 花田蜂群（群體呼叫/遠程）、藤蔓潛伏者（伏擊：感知短、傷害高）、
 * 晨露鹿（中立逃跑）、精英巨型捕蠅草王（競技場外定點巡邏）。
 * 掉落素材對應 trade-config DROPS → 素材庫存 → 店家收購閉環。
 */
let kernel;
const TINTS = { bee: 0xffd23e, lurker: 0x4a6a3e, deer: 0xf2d3dc, king: 0xc44f5e };
function tint(mon, hex) {
  const c = new kernel.THREE.Color(hex);
  mon.root.traverse(o => { if (o.isMesh && o.material?.color) {
    o.material = o.material.clone();
    o.material.color.lerp(c, .45);
  }});
}
function spawn() {
  const add = kernel.addMonster;
  // 東花田蜂群：gerbera rig 縮小金黃、遠程花粉彈、群體呼叫（既有 alert 連鎖）
  for (const [x, z] of [[104, -20], [110, -30], [98, -36], [118, -24]])
    tint(add('gerbera', x, z, 47, { name: '花田蜂', dropKind: 'bee', scaleMul: .62,
      hp: 420, dmg: 170, range: 10.5, sight: 18 }), TINTS.bee);
  // 西花田藤蔓潛伏者：flytrap rig 深綠、感知短（伏擊）、單發高
  for (const [x, z] of [[-104, -22], [-116, -36], [-98, -42]])
    tint(add('flytrap', x, z, 48, { name: '藤蔓潛伏者', dropKind: 'lurker', scaleMul: 1.05,
      hp: 1150, dmg: 560, range: 3.4, sight: 7.5 }), TINTS.lurker);
  // 南晨露草原晨露鹿：anemone rig 粉白、中立逃跑（monster-ai neutral）
  for (const [x, z] of [[-14, 112], [16, 128], [4, 142]])
    tint(add('anemone', x, z, 46, { name: '晨露鹿', dropKind: 'deer', scaleMul: .95,
      hp: 520, dmg: 0, neutral: true, sight: 11 }), TINTS.deer);
  // 南/東西補充既有怪（填滿新區）
  add('gerbera', -8, 104, 47); add('flytrap', 22, 116, 47);
  add('anemone', 122, -40, 48); add('gerbera', -124, -18, 47);
  // 精英：巨型捕蠅草王（丘北競技場外巡邏）
  tint(add('flytrap', 30, -108, 50, { name: '巨型捕蠅草王', dropKind: 'king', scaleMul: 1.9,
    hp: 3600, dmg: 640, range: 4.6, sight: 17 }), TINTS.king);
}
export function register(context) { kernel = context; kernel.spawnWildMonsters = spawn; }
export async function init(context) { kernel = context; spawn(); kernel._mark?.('wild-monsters'); }
