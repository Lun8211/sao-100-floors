// 朝街敞開的兩家店：門前的磚拱和木廊、遠看時補上牆洞的門板，還有店面現在開著沒有。
import { box } from './kit.js';
import { scenery } from './cull.js';

// 走近、屋裡也備好了才開。其餘時候門面和別家一樣。
export const opened = new Set();
const boards = new Map();
export function setPorch(id, on) {
  if (opened.has(id) === on) return false;
  opened[on ? 'add' : 'delete'](id);
  if (boards.has(id)) boards.get(id).visible = !on;
  scenery.revision++;
  return true;
}
