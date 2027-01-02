// hallset.js — 现在用哪几支模组盖这间大殿（引擎只认这一支；换零件只改这里）
//   hallcath.js＝墙、束柱、彩窗、拱顶、灯塔、大门墙、石骑士、火盆烛台吊灯、下水石阶；hallwild.js＝巨树、根、藤、苔、睡莲；hallhero.js＝星辰大钟、hallherotree.js＝抱着大钟的老树（2026-12-27：A4＋A5「那就这样」）
import * as cath from './hallcath.js';
import * as wild from './hallwild.js';
import * as hero from './hallhero.js';
import * as tree from './hallherotree.js';
import { OBS as O1, beat as b1, WINS as W1, TOPS as T1, VH, TX, L, END, GZ } from './hallplan.js';

export const beat = (x, z) => b1(x, z);   // 灯从大门口一路往最里面亮：第几拍
const AWAY = new Set(['前墙石像11962', '前墙石像-11962']), cath1 = { ...cath, jobs: (lo) => cath.jobs(lo).filter((j) => !AWAY.has(j.thing)) };   // 被小齿轮的石托压到头，不摆
export const mods = [cath1, wild, hero, tree];
// 挡人的圆 [x, z, 半径, 属于哪一件]
export const OBS = [...O1, ...wild.WILD_OBS, ...(hero.HERO_OBS || []), ...(tree.TREE_OBS || [])];
// 每一扇会透光的窗、天花板的洞（lairgeo.js 拿来算光照到哪、弹多少回来）；这个地方在不在房间里
export const LIGHTS = [...W1, ...T1].filter((w) => w.sun >= 0);
export const inRoom = (x, y, z) => { const ax = Math.abs(x), az = Math.abs(z); return y > 0 && ((ax < L && z > END && z < GZ) || (az < L && ax < TX)) && y < (VH(x, z) || 1e9); };
