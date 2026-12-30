// 全層地圖：把共用的 floor-map（S50）接上本層的底圖、節點、目標與人物。規則不變：走到過的節點才能傳送。
import { FLOOR, NODES } from './data.js';
import { createFloorMap } from '../../shared/floor-map/panel.js';
import { metres } from '../../shared/floor-map/view.js';
import { paintSheet } from './map-sheet.js';

const { center: C, radius: R } = FLOOR;
/** 人物與設施的名字，圖上放大到認得出房子時才寫 */
export const POINT_NAMES = { heqing: '禾青', cenzhou: '岑舟', shaoheng: '邵衡', sylvernPerch: '希爾文', vendor: '商販', inn: '旅店' };

/** 地圖上的標記，由遊戲目前的狀態組成。純資料，由 scripts/test_floor_085_map.mjs 測試 */
export function mapMarks({ player, yaw = 0, known, goals = [], points = [], line = '' }) {
  const main = goals.find((g) => !g.side);
  return {
    hero: { x: player.x, y: player.y, angle: yaw },
    goals: goals.map((g) => ({ x: g.x, y: g.y, side: Boolean(g.side), text: g.side ? '支線' : '目標' })),
    places: NODES.map((n) => { const found = known.has(n.id);
      return { id: n.id, n: n.n, x: n.x, y: n.y, found, can: found, name: n.short, label: found ? n.name : '尚未發現', note: found ? metres(player, n) : '', color: n.id === 'hall' ? '#8a2b4a' : undefined }; }),
    points: points.map((p) => ({ ...p, name: POINT_NAMES[p.id] ?? '', from: 1.1 })),
    line: line && `目標${main ? `　${metres(player, main)}` : ''}　${line}`,
  };
}

/** hud：Hud；world()：map-world.js 的結果，還沒載完時是 null */
export function createMap(root, hud, world) {
  const map = createFloorMap({
    root, title: '全層地圖', listTitle: '傳送到走過的節點',
    frame: { centre: C, reach: R, nearest: 110, around: 430, sides: { x: 14, y: 42 } },
    extent: [{ x: C.x - R, y: C.y }, { x: C.x + R, y: C.y }, { x: C.x, y: C.y - R }, { x: C.x, y: C.y + R }],
    base: (ctx, view, size) => paintSheet(ctx, view, size, world()),
    marks: () => mapMarks({ player: hud.player ?? { x: 0, y: 0 }, yaw: hud.yaw, known: hud.discovered, goals: hud.goals?.() ?? [], points: hud.pois?.() ?? [], line: hud.goalLine?.() ?? '' }),
    onTravel: (id) => hud.onTravel(NODES.find((n) => n.id === id)),
    legend: [{ color: '#1aa0ff', words: '你', kind: 'hero' }, { color: '#ffc23d', words: '目標', kind: 'goal' }, { color: '#58c4ff', words: '支線', kind: 'goal' }, { color: '#1f8f8c', words: '走過的節點' }, { color: '#6f7a78', words: '尚未發現', kind: 'unknown' }],
    note: '點地圖上的節點會在清單裡標出來，按清單上的名字才會傳送。',
  });
  const { canvas, list, close, side } = map.parts;
  canvas.id = 'bigmap'; list.id = 'travel'; close.id = 'closemap'; side.id = 'side';
  return map;
}
