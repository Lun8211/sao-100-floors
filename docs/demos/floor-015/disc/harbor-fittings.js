// ai_assisted: true · human_reviewed: true
// 近景五金與棚架支承。沿用原模型的座標、圖層與批次，遠景沿用封包內的 LOD。
import { standard } from './standards.js';
import { roofCaps, fittingsByTrade } from './metalwork.js';
import { landing, isQuay } from './market-stairs.js';
import { joinery } from './joinery.js';
import { roofEdges } from './roof-edges.js';
// 城裡的房屋在模型裡就已逐片鋪瓦，不必在載入時補屋簷
const SLATED = /^s_(clockgate|courtblock|grandinn|guildfort|guildhall|markethall|terrace|westgate)$/;
import { KIT_INDEX } from './kit-layers.js';

const iron = KIT_INDEX.iron_forged, bronze = KIT_INDEX.bronze;
const tau = Math.PI * 2;

// 上街從樓梯頂端起坡；高度場的一格比平台與台階之間的間距大，
// 因此接頭用三面擋土牆封邊，避免補地形時把階梯一起埋掉。
const street = [[-5.78,-35], [-5,-23.61], [8,-23.61], [8.25,-35]];
export const abutments = street.slice(1).map((b, i) => ({
  k: 'seg', a: street[i], b, t: 0.1, y: [31.5, 36.49]
}));
function retainingWall(mesh) {
  const top = z => 36.98 - (z + 23.6) * 1.42 / 44.4;
  for (const { a: [x,z], b: [u,v] } of abutments) {
    const row = (layer, y0, y1) => mesh.face(layer, [x,y0(z),z], [u,y0(v),v], [u,y1(v),v], [x,y1(z),z]);
    row(KIT_INDEX.ashlar_dark, () => 31.5, h => top(h) - 0.36);
    row(KIT_INDEX.carved_frieze, h => top(h) - 0.36, top);
  }
}

// 沿 Y 軸旋製，剖面由下往上。四邊形使用獨立法線，保留鍛打折角。
function turn(mesh, layer, x, y, z, profile, sides, phase = 0, aspect = 1) {
  for (let i = 0; i < sides; i++) {
    const a = phase + tau * i / sides, b = phase + tau * (i + 1) / sides;
    const point = ([r, h], angle) => [x + r * Math.cos(angle), y + h, z + aspect * r * Math.sin(angle)];
    for (let j = 1; j < profile.length; j++) {
      const lo = profile[j - 1], hi = profile[j];
      mesh.face(layer, point(lo, a), point(hi, a), point(hi, b), point(lo, b));
    }
  }
}

function pennant(mesh, x, y, z) {
  // 懸在橫桿兩端的燕尾旗，雙面布、滾邊與菱形鹽晶紋。
  const at = (s, t, lift = 0) => [x + s, y - t, z + 0.12 * t + lift];
  const cloth = KIT_INDEX.canvas;
  for (const side of [-1, 1]) {
    const a = at(0, 0), b = at(0, 0.54), c = at(side * 0.135, 0.69), d = at(side * 0.135, 0);
    mesh.face(cloth, a, b, c, d);
    mesh.face(cloth, d, c, b, a);
    const l = side < 0 ? -0.123 : 0.108;
    mesh.face(bronze, at(l, 0, 0.004), at(l, 0.64, 0.004), at(l + 0.015, 0.64, 0.004), at(l + 0.015, 0, 0.004));
  }
  const gem = (k, r) => at(Math.sin(k * Math.PI / 2) * 0.086 * r, 0.35 - Math.cos(k * Math.PI / 2) * 0.144 * r, 0.006);
  for (let k = 0; k < 4; k++) mesh.face(bronze, gem(k, 1), gem(k, 0.68), gem(k + 1, 0.68), gem(k + 1, 1));
}

// 攤車正面的橫檔和包鐵。背面嵌入原木板，倒角留給側光。
function counter(mesh) {
  function strap(x, y, width, height, z, layer) {
    const l = x - width / 2, r = x + width / 2, b = y - height / 2, t = y + height / 2;
    const front = [[l,b,z],[r,b,z],[r,t,z],[l,t,z]];
    const back = [[l-0.008,b-0.008,1.055],[r+0.008,b-0.008,1.055],
      [r+0.008,t+0.008,1.055],[l-0.008,t+0.008,1.055]];
    mesh.face(layer, ...front);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      mesh.face(layer, back[i], back[j], front[j], front[i]);
    }
  }
  for (const y of [0.127, 0.755]) strap(0, y, 2.68, 0.087, 1.097, KIT_INDEX.timber_dark);
  for (const x of [-1.267, -0.54, 0.54, 1.267]) {
    strap(x, 0.44, 0.055, 0.75, 1.105, iron);
    for (const y of [0.127, 0.755]) {
      const tip = [x,y,1.124];
      const corners = [[x-0.024,y,1.104],[x,y-0.024,1.104],[x+0.024,y,1.104],[x,y+0.024,1.104]];
      for (let i = 0; i < 4; i++) mesh.face(bronze, corners[i], corners[(i+1)%4], tip);
    }
  }
  // 染布蓋住中段木板，沿櫃檯前緣折下，銅線飾紋與棚旗呼應。
  mesh.face(KIT_INDEX.canvas, [-0.37,0.825,1.106], [0.37,0.825,1.106], [0.37,0.884,1.05], [-0.37,0.884,1.05]);
  mesh.face(KIT_INDEX.canvas, [-0.37,0.39,1.136], [0.37,0.39,1.136], [0.37,0.825,1.106], [-0.37,0.825,1.106]);
  mesh.face(KIT_INDEX.canvas, [-0.37,0.39,1.136], [0,0.22,1.147], [0.37,0.39,1.136]);
  const stitch = (i, scale) => {
    const h = 0.54 + Math.cos(i * Math.PI/2) * 0.201 * scale;
    return [Math.sin(i * Math.PI/2) * 0.16 * scale, h, 1.142 - (h - 0.39) * 0.069];
  };
  for (let i = 0; i < 4; i++) mesh.face(bronze, stitch(i,1), stitch(i,0.82), stitch(i+1,0.82), stitch(i+1,1));
}

// Trace the lower hem of each baked awning. The cloth already has wind folds,
// so a straight band along the pole would cut through the canvas.
function valance(mesh, item, [P,,,,K]) {
  const hem = new Array(15).fill(null);
  const unit = item.sc/65535, front = item.off[2]+item.ext[2]*unit;
  for (let i=item.v0; i<item.v0+item.nv; i++) {
    if (K[i*4] !== KIT_INDEX.canvas) continue;
    const [x,y,z] = item.off.map((b,k)=>b+P[i*4+k]*unit);
    if (z<1.14 || y<1.8 || y>2.05) continue;
    const j = Math.round(x/.234)+7;
    if (!hem[j] || y<hem[j][1]) hem[j] = [x,y,z];
  }
  for (let j=0; j<14; j++) {
    const a = hem[j], b = hem[j+1];
    if (!a || !b) continue;
    const at = (u,t,bias=0) => {
      const [x,y,z] = a.map((v,k)=>v+u*(b[k]-v));
      return [x,y+.008-t*(u===.5 ? .11 : .05),Math.min(front-.004,z+.003+t*.017)+bias];
    };
    for (const u of [0,.5]) {
      const row = [at(u,1),at(u+.5,1),at(u+.5,0),at(u,0)];
      mesh.face(KIT_INDEX.canvas,...row);
      mesh.face(KIT_INDEX.canvas,...row.reverse());
      mesh.face(bronze,at(u,1,.003),at(u+.5,1,.003),at(u+.5,.81,.003),at(u,.81,.003));
    }
  }
}

function rack(mesh, name) {
  // 後架兩層板高 0.5 / 1.05 公尺。布攤背面掛的是布匹。
  if (!name.startsWith('stall_cloth')) {
    for (const x of [-1.19, 1.19]) for (const z of [-0.98, -0.70]) {
      turn(mesh, KIT_INDEX.timber_dark, x, 0.001, z, [[0.046,0],[0.046,1.048]], 4, Math.PI / 4);
      turn(mesh, iron, x, 0.41, z, [[0.052,0],[0.052,0.073]], 4, Math.PI / 4);
    }
  }
  turn(mesh, iron, 1.32, 1.943, 1.12, [[0.008,0],[0.008,0.26]], 4);
  if (name === 'stall_gear' || name.startsWith('stall_cloth')) {
    // 從棚後的橫桿斜吊繩圈或布匹，保持兩端都接在實體上。
    const gear = name === 'stall_gear';
    for (const x of gear ? [-1,-0.5,0,0.5,1] : [-1.2,-0.7,-0.58,-0.08,0.04,0.54,0.66,1.16]) {
      const y = gear ? 1.94 : 2.04;
      const z = gear ? -0.976 : -0.98;
      for (let i = 0; i < 4; i++) {
        const point = (j, high) => [x + Math.cos(j * Math.PI/2) * 0.01,
          high ? 2.62 : y, (high ? -1.1 : z) + Math.sin(j * Math.PI/2) * 0.01];
        mesh.face(KIT_INDEX.rope, point(i,false), point(i,true), point(i+1,true), point(i+1,false));
      }
    }
  }
}

function detail(mesh, name) {
  if (name.startsWith('stall_') || name === 'canopy' || name === 'canopy_cream') {
    const stall = name.startsWith('stall_');
    if (stall) counter(mesh);
    for (const side of [-1, 1]) pennant(mesh, side * (stall ? 1.04 : 1.56), stall ? 2.2 : 2.45, stall ? 1.12 : 1.515);
  }
  if (name === 'lamp_post') {
    // 方形鑄鐵柱靴、黃銅束邊與抱箍
    for (const [y, h] of [[0.012, 0.36], [2.28, 0.095], [2.96, 0.105]]) {
      turn(mesh, iron, 0, y, 0, [[0.116, 0], [0.138, 0.012], [0.132, h - 0.013], [0.113, h]], 4, Math.PI / 4);
      turn(mesh, bronze, 0, y, 0, [[0.135, h - 0.05], [0.135, h - 0.031]], 4, Math.PI / 4);
    }
    // 燈下的四稜墜飾
    turn(mesh, bronze, 0.52, 2.19, 0, [[0.004, -0.147], [0.046, -0.049], [0.027, -0.02], [0.06, 0.008]], 6);
  } else if (name === 'fountain') {
    // 兩圈出水口下方的銅唇與葉形承托，讓水幕之間露出金屬。
    for (const [r, y, count] of [[0.98, 2.30, 12], [0.53, 3.28, 8]]) {
      turn(mesh, bronze, 0, y, 0, [[r - 0.09, -0.098], [r + 0.012, -0.026], [r + 0.014, 0.018], [r - 0.02, 0.03]], 32);
      for (let i = 0; i < count; i++) {
        const a = tau * (i + 0.5) / count;
        const at = (d, h, t) => [d * Math.cos(a + t), y + h, d * Math.sin(a + t)];
        const low = at(r - 0.20, -0.20, 0), ridge = at(r + 0.045, -0.046, 0), top = at(r, 0.044, 0);
        mesh.face(bronze, low, at(r - 0.04, -0.08, -0.11), top, ridge);
        mesh.face(bronze, low, ridge, top, at(r - 0.04, -0.08, 0.11));
      }
    }
  } else if (/^barrel(_salt|_water)?$/.test(name)) {
    for (const t of [0.30, 0.70]) {
      const r = 0.31 * (0.8 + 0.2 * Math.sin(t * Math.PI)) + 0.009;
      for (let i = 0; i < 9; i++) {
        if (i === 2) continue; // +Z 的箍面緊貼封包邊界
        // 鉚在十八面桶箍的平面中央，避開角點與模型的量化邊界。
        const a = tau * (i + 0.25) / 9;
        const at = (d, h, w) => [d * Math.cos(a) - w * Math.sin(a), t * 0.92 + h, d * Math.sin(a) + w * Math.cos(a)];
        const tip = at(r + 0.002, 0, 0);
        const ring = [at(r - 0.006, -0.014, 0), at(r - 0.006, 0, -0.014), at(r - 0.006, 0.014, 0), at(r - 0.006, 0, 0.014)];
        for (let k = 0; k < 4; k++) mesh.face(bronze, ring[k], ring[(k + 1) % 4], tip);
      }
    }
  } else if (name === 'rail') {
    for (const x of [-0.36, 0.36]) for (let i = 0; i < 6; i++) {
      const z = i * 0.5 - 1.25;
      turn(mesh, iron, x, 0.098, z, [[0.114, 0], [0.114, 0.014], [0.048, 0.032]], 4, Math.PI / 4, 0.72);
      for (const side of [-1, 1]) turn(mesh, iron, x + side * 0.057, 0.11, z, [[0.018, 0], [0.018, 0.022], [0.001, 0.026]], 4);
    }
  }
}

export function fittings(item, lite = false, views = null) {
  const streetMesh = item.label === 'plaza' && item.cls === 'kit-3';
  const quay = isQuay(item), flag = item.cls === 'standard';
  if (!flag && !quay && (item.lod > 1 || (!streetMesh && item.cls !== 'kit'))) return null;
  const dress = views && !lite && item.lod === 0 && item.cls === 'kit' &&
    !/^(goat|chicken|sheep|donkey|gull)/.test(item.label);
  if (!flag && !quay && !streetMesh && !dress && !/^(stall_|canopy$|canopy_cream$|lamp_post$|fountain$|barrel(_salt|_water)?$|rail$)/.test(item.label)) return null;
  const dye = flag ? [32, 29, 25, 235] : /fish|cloth|cream|produce_b/.test(item.label) ? [9, 43, 54, 226] : [63, 9, 6, 226];
  const vertices = [], indices = [];
  const mesh = {
    face(layer, a, b, c, d) {
      const u = b.map((v, i) => v - a[i]), v = c.map((n, i) => n - b[i]);
      const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
      const len = Math.hypot(...n), normal = n.map(t => Math.round(t * 127 / len));
      const start = vertices.length, w = Math.hypot(...u), h = Math.hypot(...v);
      const scale = quay ? (layer === KIT_INDEX.rope ? 0.24 : layer === KIT_INDEX.planks_deck ? 2.4 : 2) : layer === KIT_INDEX.carved_frieze ? 2 : layer === KIT_INDEX.ashlar_dark ? 3.2 : 1;
      const tint = mesh.tint ?? (layer === KIT_INDEX.canvas ? dye : layer === bronze ? [245, 207, 148, 242] : [145, 140, 132, 222]);
      for (const [p, s, t] of [[a,0,0],[b,w,0],[c,w,h],[d,0,h]]) {
        if (p) vertices.push({ p, normal, layer, s: s / scale, t: t / scale, tint });
      }
      indices.push(start, start + 1, start + 2);
      if (d) indices.push(start, start + 2, start + 3);
    }
  };
  if (flag) standard(mesh,item.label.slice(9),item.lod);
  if (quay) landing(mesh, item.lod);
  if (streetMesh) retainingWall(mesh);
  if (item.label.startsWith('stall_')) rack(mesh, item.label);
  if (!lite && item.lod === 0) detail(mesh, item.label);
  if (dress && item.label.startsWith('stall_')) valance(mesh, item, views);
  if (dress) {
    joinery(item, views, mesh);
    fittingsByTrade(item.label,mesh);
    if (/^s_/.test(item.label) && !SLATED.test(item.label)) roofEdges(item, views, mesh);
    if (/^(s_|house_|cottage_|barn|tavern|shrine|watchtower)/.test(item.label)) roofCaps(item,views,mesh);
  }
  if (!vertices.length) return null;
  // 若未來替換了素材且尺寸不符，不讓無號整數座標繞回遠處。
  for (const v of vertices) {
    v.p = v.p.map((x, k) => Math.round((x - item.off[k]) * 65535 / item.sc));
    if (v.p.some((x, k) => x < 0 || x > item.ext[k])) return null;
  }
  return { vertices, indices };
}
