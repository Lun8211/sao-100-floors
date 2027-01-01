// 平面圖怎麼畫：小地圖與大地圖共用。畫布先設好「公尺 → 像素」的轉換，這裡一律用公尺畫；線寬寫像素，除以 k（每公尺幾像素）。
import { PLAN, TREES, contours } from '../scene/floor-plan.mjs';
import { ROAD, GORGE } from '../road/road-map.mjs';
import { PI, cos, sin, min, max } from '../core/math.mjs';

// 顏色跟著全層的配色：底是靛，路是冰青偏紫，花是櫻粉（core/look.mjs）
export const INK = {
  sky: '#070921', land: '#11153a', rim: '#5d6db4', city: '#1b2153', house: '#303a80', wall: '#8b9cdc', path: '#6679c6',
  walk: '#8fa6ee', petal: '#e9b9c6', dark: '#8d86ad', bloom: '#d9a5c4', root: '#57c9d8', hill: '#7a63b4', night: '#05071a',
  you: '#e9fbff', foe: '#ff7f72', folk: '#6fe3d2', goal: '#ffd27a',
};
const mid = (GORGE.from + GORGE.to) / 2,
  wide = i => ((GORGE.from - GORGE.to) / 2) * min(1, 0.12 + 1.3 * sin((i / 12) * PI)); // 離兩岸多遠，兩頭收尖
const line = (p, pts) => pts.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z)));
let P = null;
function paths() {
  if (P) return P;
  const { city, streets, gates, court, trail, mine, bay, edge } = PLAN,
    make = f => {
      const p = new Path2D();
      f(p);
      return p;
    };
  P = {
    disc: make(p => p.arc(0, 0, edge, 0, PI * 2)),
    // 南側缺口：樓板在正南缺了一塊，從城牆外的平台一直缺到邊緣
    bay: make(p => {
      p.arc(bay.x, bay.z, bay.r, PI / 2 - bay.half, PI / 2 + bay.half);
      p.lineTo(bay.x - sin(bay.half) * 620, bay.z + cos(bay.half) * 620);
      p.lineTo(bay.x, bay.z + 760);
      p.lineTo(bay.x + sin(bay.half) * 620, bay.z + cos(bay.half) * 620);
      p.closePath();
    }),
    city: make(p => p.arc(city.x, city.z, city.r, 0, PI * 2)),
    streets: make(p => {
      for (const s of streets)
        if (s.r1) {
          // 南門外平台：一段弧
          p.moveTo(s.x + sin(s.half) * s.r1, s.z + cos(s.half) * s.r1);
          p.arc(s.x, s.z, s.r1, PI / 2 - s.half, PI / 2 + s.half);
          p.arc(s.x, s.z, s.r0, PI / 2 + s.half, PI / 2 - s.half, true);
          p.closePath();
        } else if (s.r) {
          p.moveTo(s.x + s.r, s.z);
          p.arc(s.x, s.z, s.r, 0, PI * 2);
        } else p.rect(s.x0, s.z0, s.x1 - s.x0, s.z1 - s.z0);
    }),
    gates: make(p => {
      for (const [x, z, a] of gates)
        line(p, [
          [x - cos(a) * 5, z - sin(a) * 5],
          [x + cos(a) * 5, z + sin(a) * 5],
        ]);
    }),
    trees: make(p => {
      for (const [x, z] of TREES) {
        p.moveTo(x + 2.6, z);
        p.arc(x, z, 2.6, 0, PI * 2);
      }
    }),
    court: make(p => p.arc(court.x, court.z, court.r, 0, PI * 2)),
    tree: make(p => p.arc(court.tree.x, court.tree.z, court.tree.r * 2.4, 0, PI * 2)),
    // 裂谷兩頭收尖，岸邊不是直的；谷底三條根線
    gorge: make(p => {
      const bank = s =>
        Array.from({ length: 13 }, (_, i) => [(-60 + i * 10) * s, mid + s * wide(i) * (1 + 0.16 * sin(i * 2.3 + s))]);
      line(p, [...bank(-1), ...bank(1)]);
      p.closePath();
    }),
    roots: make(p => {
      for (const o of [-4.5, 0.5, 5])
        line(
          p,
          Array.from({ length: 13 }, (_, i) => [-54 + i * 9, mid + o * (wide(i) / 14) + sin(i * 1.1 + o) * 1.6]),
        );
    }),
    trail: make(p => line(p, trail)),
    mine: make(p => line(p, mine)),
    hill: contours().map(r =>
      make(p => {
        line(p, r);
        p.closePath();
      }),
    ),
    portal: make(p => p.arc(0, 320, 4.4, 0, PI * 2)),
  };
  return P;
}
// 房屋的位置是場景排出來的，城建好時交過來：[x, z, 寬, 深, 轉向]
let houses = null;
export const setHouses = list => {
  houses = new Path2D();
  for (const [x, z, w, d, a] of list) {
    const [ux, uz, vx, vz] = [(cos(a) * w) / 2, (-sin(a) * w) / 2, (sin(a) * d) / 2, (cos(a) * d) / 2];
    line(houses, [
      [x - ux - vx, z - uz - vz],
      [x + ux - vx, z + uz - vz],
      [x + ux + vx, z + uz + vz],
      [x - ux + vx, z - uz + vz],
    ]);
    houses.closePath();
  }
};
// near：小地圖那種近的比例，多畫細節
export function drawFloor(c, k, near) {
  const p = paths(),
    px = n => n / k,
    stroke = (path, color, w, a = 1) => {
      c.globalAlpha = a;
      c.strokeStyle = color;
      c.lineWidth = w;
      c.stroke(path);
      c.globalAlpha = 1;
    },
    fill = (path, color, a = 1) => {
      c.globalAlpha = a;
      c.fillStyle = color;
      c.fill(path);
      c.globalAlpha = 1;
    };
  c.lineJoin = c.lineCap = 'round';
  fill(p.disc, INK.land);
  stroke(p.disc, INK.rim, px(1.5), 0.7);
  fill(p.bay, INK.sky);
  // 山：越高的一圈越亮
  c.save();
  c.clip(p.disc);
  p.hill.forEach((r, i) => {
    fill(r, INK.hill, 0.11);
    stroke(r, i % 2 ? INK.bloom : INK.hill, px(1), 0.4);
  });
  c.restore();
  stroke(p.trail, INK.path, max(6, px(2.4)), 0.95);
  c.setLineDash([px(4), px(4)]);
  stroke(p.mine, INK.walk, max(near ? 5 : 3, px(1.8)), 0.8);
  c.setLineDash([]);
  // 城：街道從房屋之間讓出來
  fill(p.city, INK.city);
  if (houses) fill(houses, INK.house, near ? 1 : 0.85);
  // 城牆外的平台也在 streets 裡，所以先畫街道，再畫牆與門
  fill(p.streets, INK.path, near ? 0.8 : 0.95);
  stroke(p.city, INK.wall, max(3.2, px(2)));
  stroke(p.gates, INK.petal, max(4.4, px(3.4)));
  // 櫻並木道
  c.fillStyle = INK.path;
  c.globalAlpha = near ? 0.28 : 0;
  c.fillRect(-ROAD.side, ROAD.to, ROAD.side * 2, ROAD.from - ROAD.to);
  c.globalAlpha = 0.95;
  const half = max(ROAD.half, px(1.5));
  c.fillRect(-half, ROAD.to - 4, half * 2, ROAD.from - ROAD.to + 4);
  c.globalAlpha = 1;
  fill(p.trees, INK.bloom, near ? 0.9 : 0.8);
  // 裂谷：谷底有發光的根線，只有橋過得去
  c.fillStyle = INK.night;
  c.fill(p.gorge);
  stroke(p.gorge, INK.rim, px(1), 0.8);
  stroke(p.roots, INK.root, px(near ? 1.6 : 1.2), 0.85);
  const span = max(GORGE.half, px(1.5));
  c.fillStyle = INK.walk;
  c.fillRect(-span, GORGE.to - 1, span * 2, GORGE.from - GORGE.to + 2);
  // 眠櫻庭
  fill(p.court, INK.path, 0.75);
  stroke(p.court, INK.petal, px(2));
  fill(p.tree, INK.petal);
  if (near) fill(p.portal, INK.root, 0.9);
}
// 五瓣的櫻花：轉移點。c 用像素座標
export function flower(c, x, y, r, color, core = '#fff') {
  c.fillStyle = color;
  for (let i = 0; i < 5; i++) {
    const a = -PI / 2 + (i / 5) * PI * 2;
    c.beginPath();
    c.ellipse(x + cos(a) * r * 0.55, y + sin(a) * r * 0.55, r * 0.52, r * 0.36, a, 0, PI * 2);
    c.fill();
  }
  c.fillStyle = core;
  c.beginPath();
  c.arc(x, y, r * 0.2, 0, PI * 2);
  c.fill();
}
export function diamond(c, x, y, r, color, hollow) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + r, y);
  c.lineTo(x, y + r);
  c.lineTo(x - r, y);
  c.closePath();
  c.lineWidth = 1.6;
  c.strokeStyle = hollow ? color : '#2a0d12';
  c.fillStyle = hollow ? 'rgba(8, 10, 32, .7)' : color;
  c.fill();
  c.stroke();
}
// 玩家：箭頭朝他面對的方向，淡淡的扇形是鏡頭看的方向。face、look 都是 0 朝北、順時針
export function you(c, x, y, r, face, look) {
  c.save();
  c.translate(x, y);
  if (look !== null) {
    const g = c.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 4.6);
    g.addColorStop(0, 'rgba(190, 236, 255, .42)');
    g.addColorStop(1, 'rgba(190, 236, 255, 0)');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, r * 4.6, look - PI / 2 - 0.5, look - PI / 2 + 0.5);
    c.fill();
  }
  c.rotate(face);
  c.beginPath();
  c.moveTo(0, -r * 1.25);
  c.lineTo(r * 0.86, r * 0.95);
  c.lineTo(0, r * 0.42);
  c.lineTo(-r * 0.86, r * 0.95);
  c.closePath();
  c.fillStyle = INK.you;
  c.strokeStyle = '#0a1030';
  c.lineWidth = min(2, r * 0.3);
  c.stroke();
  c.fill();
  c.restore();
}
