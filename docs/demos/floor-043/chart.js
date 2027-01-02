// 步行時右上角的小地圖。領到五境工圖以後才有。畫面上方永遠是鏡頭面向的方向。
import { zoneOf } from './walk.js';
import { gate } from './layout.js';

const { PI, hypot, cos, sin, atan2, min, max, round } = Math;
const SIZE = 154;
// 城裡看得近一些，城外看得遠一些。單位為公尺。
const reachOf = (zone) => (zone === 'city' ? 62 : 96);
const tints = { city: '#33414d', F01: '#4f7f9f', F06: '#735f9c', F07: '#8d949c', F08: '#a5703f', F09: '#9c5f7c', W01: '#6b5a34', W02: '#2a5a78', W03: '#33573f', W04: '#6d3b2a', W05: '#6e5a44', sea: '#17455f' };

export function createChart(parent) {
  const box = document.createElement('div'),
    canvas = document.createElement('canvas'),
    c = canvas.getContext('2d'),
    dpr = min(2, max(1, globalThis.devicePixelRatio || 1));
  box.id = 'chart';
  // 外圈、地名和位置由共用的圓形地圖樣式（S54）畫，這裡只畫裡面的內容。
  box.className = 'us-map us-lean-r';
  box.innerHTML = '<div class="us-map-dial" aria-hidden="true"><svg class="us-map-ring" viewBox="0 0 176 176"><circle cx="88" cy="88" r="84"/></svg></div><div class="us-zone"><i class="us-zone-dot"></i><span></span></div>';
  canvas.className = 'us-map-canvas';
  canvas.width = canvas.height = SIZE * dpr;
  box.firstChild.append(canvas);
  const label = box.querySelector('.us-zone span'),
    light = box.querySelector('.us-zone-dot');
  parent.append(box);
  // 地面的底色先畫成對齊世界的一小張，走出一段路才重畫。
  const base = document.createElement('canvas'),
    CELLS = 44;
  base.width = base.height = CELLS;
  const paint = base.getContext('2d');
  let origin = null,
    span = 0,
    reach = 0,
    wait = 0,
    seen = '';
  function ground(at) {
    origin = { x: round(at.x / 8) * 8, z: round(at.z / 8) * 8 };
    span = reach * 2.9;
    for (let j = 0; j < CELLS; j++)
      for (let i = 0; i < CELLS; i++) {
        paint.fillStyle = tints[zoneOf({ x: origin.x + ((i + 0.5) / CELLS - 0.5) * span, z: origin.z + ((j + 0.5) / CELLS - 0.5) * span }) ?? 'sea'] ?? tints.city;
        paint.fillRect(i, j, 1, 1);
      }
  }
  return {
    // data：ground（場地）、folk、foes、aim（任務目標）。facing 是人面向的角度。
    draw(dt, on, at, facing, data) {
      if (box.classList.contains('on') !== on) box.classList.toggle('on', on);
      if (!on) return;
      wait -= dt;
      const list = data(),
        now = [at.x, at.z, at.yaw, facing].map((v) => v.toFixed(2)).join() + list.foes.length;
      if (wait > 0 || (now === seen && !list.foes.length)) return;
      wait = 0.05;
      seen = now;
      // 地名和安全與否：綠色是城裡，黃色是圈外，紅色是海上和塔裡。
      if (label.textContent !== list.place.name) label.textContent = list.place.name;
      light.className = 'us-zone-dot ' + list.place.kind;
      const want = reachOf(zoneOf(at));
      if (!reach) reach = want;
      if (Math.abs(want - reach) > 0.5) {
        reach += (want - reach) * 0.12;
        origin = null;
      }
      if (!origin || hypot(at.x - origin.x, at.z - origin.z) > 12) ground(at);
      const half = SIZE / 2,
        rim = half - 1,
        k = rim / reach;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, SIZE, SIZE);
      c.save();
      c.beginPath();
      c.arc(half, half, rim, 0, 2 * PI);
      c.clip();
      // 鏡頭朝向轉到正上方。世界的 x 往東、z 往南。
      c.translate(half, half);
      c.rotate(at.yaw);
      c.scale(k, k);
      c.translate(-at.x, -at.z);
      c.imageSmoothingEnabled = true;
      c.globalAlpha = 0.92;
      c.drawImage(base, origin.x - span / 2, origin.z - span / 2, span, span);
      c.globalAlpha = 1;
      for (const o of list.ground.within(at.x, at.z, reach * 1.05)) {
        // 屋頂底下走得過去的不算牆，矮小的擺設不畫。
        if (o.hull) {
          c.fillStyle = '#c9ddcf66';
          c.beginPath();
          for (const [x, z] of o.hull) c.lineTo(x, z);
          c.fill();
          continue;
        }
        if (o.r !== undefined) {
          if (o.r < 0.5) continue;
          c.fillStyle = '#c9ddcf66';
          c.beginPath();
          c.arc(o.x, o.z, o.r, 0, 2 * PI);
          c.fill();
          continue;
        }
        if (o.top < 2.2 || o.hw * o.hd < 0.6) continue;
        c.save();
        c.transform(o.c, -o.s, o.s, o.c, o.x, o.z);
        c.fillStyle = o.base > 1.9 ? '#e6bd8038' : '#d5e4ef9c';
        c.fillRect(-o.hw, -o.hd, o.hw * 2, o.hd * 2);
        c.restore();
      }
      // 安全區的界線。
      c.strokeStyle = '#8fd0ff';
      c.lineWidth = 1.2 / k;
      c.setLineDash([5 / k, 4 / k]);
      c.beginPath();
      c.arc(0, 0, gate, 0, 2 * PI);
      c.stroke();
      c.setLineDash([]);
      c.restore();
      const spot = (p) => {
        const dx = (p.x - at.x) * k,
          dz = (p.z - at.z) * k;
        return [dx * cos(at.yaw) - dz * sin(at.yaw), dx * sin(at.yaw) + dz * cos(at.yaw)];
      };
      const dot = (p, color, r, diamond) => {
        const [u, v] = spot(p);
        if (hypot(u, v) > rim - r) return;
        c.fillStyle = color;
        c.strokeStyle = '#0b1722b0';
        c.lineWidth = 1.2;
        c.beginPath();
        if (diamond) for (const [a, b] of [[0, -r * 1.35], [r, 0], [0, r * 1.35], [-r, 0]]) c.lineTo(half + u + a, half + v + b);
        else c.arc(half + u, half + v, r, 0, 2 * PI);
        c.closePath();
        c.stroke();
        c.fill();
      };
      for (const p of list.pins ?? []) dot(p, { trade: '#ffd27a', door: '#e7a3d0', cache: '#7fc4ff', home: '#c7e58b', play: '#ffe9a8' }[p.kind], 2.4, p.kind === 'cache');
      for (const p of list.folk) dot(p, '#6fe08a', 2.8);
      for (const p of list.foes) dot(p, p.mended ? '#6fe08a' : '#ff5a4a', p.big ? 4.4 : 3, true);
      for (const p of list.stashes ?? []) dot(p, '#ffd34d', 3.4, true);
      if (list.errand) dot(list.errand, '#6fc3ff', 4.4, true);
      if (list.aim) {
        // 太遠時貼在邊上指方向。
        const [u, v] = spot(list.aim),
          far = hypot(u, v),
          edge = rim - 8;
        if (far <= edge) dot(list.aim, '#ffb02e', 4.6, true);
        else {
          c.save();
          c.translate(half + (u / far) * edge, half + (v / far) * edge);
          c.rotate(atan2(v, u));
          c.fillStyle = '#ffb02e';
          c.strokeStyle = '#0b1722b0';
          c.lineWidth = 1.2;
          c.beginPath();
          for (const [a, b] of [[6, 0], [-4, 5], [-2, 0], [-4, -5]]) c.lineTo(a, b);
          c.closePath();
          c.stroke();
          c.fill();
          c.restore();
        }
      }
      // 自己。
      c.save();
      c.translate(half, half);
      c.rotate(at.yaw + PI - facing);
      c.fillStyle = '#fff';
      c.strokeStyle = '#0b1722c0';
      c.lineWidth = 1.4;
      c.beginPath();
      for (const [a, b] of [[0, -7], [5, 5.4], [0, 2.6], [-5, 5.4]]) c.lineTo(a, b);
      c.closePath();
      c.stroke();
      c.fill();
      c.restore();
      // 北方。
      const n = -PI / 2 + at.yaw;
      c.fillStyle = '#f7f9fb';
      c.beginPath();
      c.arc(half + cos(n) * (rim - 8), half + sin(n) * (rim - 8), 7.5, 0, 2 * PI);
      c.fill();
      c.fillStyle = '#3b4249';
      c.font = '700 10px Saira,"Segoe UI",sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('N', half + cos(n) * (rim - 8), half + sin(n) * (rim - 8) + 0.4);
    },
  };
}
