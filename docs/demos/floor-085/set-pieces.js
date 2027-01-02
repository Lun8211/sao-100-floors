// 第五階段美術：各區重點場景（廣場花圃與雕紋台階、街道路緣與花籬、石廳、石窟入口峽谷、霧林道、光束）。
// 依 art-target 各板的 P0／P1 清單；共用 dress.js 的環境套件與材質。
import * as T from '../floor-041/three.module.min.js';
import { NODES, PASSAGE, NORTH_PATH, ROUTE, heightAt, rng, routeDist, nearestNode, caveDist } from './data.js';
import { mergeGeometries } from '../floor-010/vendor/utils/BufferGeometryUtils.js';
import { Instancer, nearSpot, mergeGeos, worldMaterial } from './dress.js';
import { thinArch, thinHall } from './sight.js';
import { poolLight, Kit, G, LIFT, glowTexture, blobField, cutStone, hallDisc, onFloor } from './kit.js';
import { HALL, layDeck, layTreads, terrainAt } from './ground.js';
import { patchMaterial } from '../../shared/anime/patch-material.js';

const node = (id) => NODES.find((n) => n.id === id);
const yawTo = (fx, fy) => Math.atan2(fx, -fy);

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); if (srgb) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// 只有白色線條的畫布：顏色全白，存「有沒有畫到」與透明度兩個通道就夠，是四個通道的一半
function whiteOnly(t) {
  const { width, height } = t.image, px = t.image.getContext('2d').getImageData(0, 0, width, height).data, data = new Uint8Array(width * height * 2);
  for (let i = 0; i < width * height; i++) { data[i * 2] = px[i * 4]; data[i * 2 + 1] = px[i * 4 + 3]; }
  return Object.assign(new T.DataTexture(data, width, height, T.RGFormat), { flipY: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: t.anisotropy, needsUpdate: true });
}

// 合併花卡：pts 為 [x, y, name, scale]
function cardPatch(env, pts, mat, h0 = null) {
  const gs = [], m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), v = new T.Vector3(), s = new T.Vector3(), r = rng(pts.length + 3);
  for (const [x, y, name, sc] of pts) {
    const a = env.assets[name], g0 = a && (a.parts.card || a.parts.cardglow);
    if (!g0) continue;
    const g = g0.clone().applyMatrix4(m4.compose(v.set(x, (h0 ?? heightAt(x, y)) - 0.03, -y), q.setFromAxisAngle(up, r() * 6.28), s.setScalar(sc)));
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    gs.push(g);
  }
  const m = new T.Mesh(mergeGeos(gs), mat);
  m.receiveShadow = true;
  return m;
}

// 台階側面雕紋帶：石色底、上下框線、連續卷草與葉
function carvedBand() {
  return canvasTex(512, 128, (x, w, h) => {
    x.fillStyle = '#c9b493'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(${90 + Math.random() * 60},${80 + Math.random() * 50},60,0.08)`; x.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    const line = (y, c, lw) => { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); };
    line(10, '#8a765a', 4); line(13, '#e6d6b8', 1.5); line(h - 12, '#8a765a', 4); line(h - 9, '#e6d6b8', 1.5);
    const scroll = (dx, col, lw) => {
      x.strokeStyle = col; x.lineWidth = lw;
      for (let k = 0; k < 4; k++) {
        const cx = k * 128 + 64 + dx, cy = h / 2 + dx;
        x.beginPath(); x.moveTo(k * 128 + dx, cy + 18); x.bezierCurveTo(cx - 40, cy - 34, cx + 40, cy - 34, k * 128 + 128 + dx, cy + 18); x.stroke();
        x.beginPath(); x.arc(cx, cy + 4, 16, Math.PI * 0.2, Math.PI * 1.7); x.stroke();
        x.beginPath(); x.arc(cx + 4, cy + 2, 7, 0, Math.PI * 1.5); x.stroke();
        for (const s of [-1, 1]) { x.beginPath(); x.ellipse(cx + s * 34, cy - 10, 10, 4, s * 0.6, 0, 6.29); x.stroke(); }
      }
    };
    scroll(2, '#f6ead0', 3); scroll(0, '#4e4030', 4.5); // 浮雕：亮邊在上、深槽在下
    for (let k = 0; k <= 16; k++) { x.fillStyle = '#8a765a'; x.fillRect(k * 32 - 1, 14, 2, h - 28); }
  });
}

// ── 廣場：雕紋台階側面、紅黃花圃、外圈矮籬、光束 ──
export function buildPlazaDress(scene, env, lowSpec) {
  const band = carvedBand(), out = [];
  const side = new T.MeshLambertMaterial({ map: band, color: '#a89a86' }); // 目標卡 plaza P0：立面壓暗、石沿提亮
  const top = worldMaterial(env.ground.flagstone, 2.6, '#fff4e2', { vary: true }); // 目標卡 plaza P1
  { patchMaterial(top, 'plaza', (S) => { S.fragmentShader = S.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
// plaza P1 R8: dappled tree shade on the outer ring, kept off the gate-front channel
{ float rr = length(vW2.xz); float ring = smoothstep(12.0, 15.0, rr) * (1.0 - smoothstep(23.0, 23.6, rr));
  ring *= 1.0 - (1.0 - smoothstep(2.5, 5.0, abs(vW2.x))) * step(0.0, vW2.z);
  float ck = sin(vW2.x * 0.9 + sin(vW2.z * 0.55) * 2.2) * sin(vW2.z * 0.8 + sin(vW2.x * 0.6) * 2.0) + 0.4 * sin(vW2.x * 2.1 - vW2.z * 1.7);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.55, 0.58, 0.68), ring * smoothstep(0.1, 0.4, ck));
  // R17 plaza P1：鋪石低頻色差（暖黃／灰白／淺赭三群），打散重複感
  float lv = sin(vW2.x * 0.21 + sin(vW2.z * 0.17) * 1.6) * sin(vW2.z * 0.19 - vW2.x * 0.07) + 0.35 * sin(vW2.x * 0.53 + vW2.z * 0.47);
  diffuseColor.rgb *= mix(vec3(0.9, 0.9, 0.93), vec3(1.08, 1.0, 0.86), smoothstep(-0.5, 0.5, lv)) * (0.94 + 0.08 * sin(vW2.x * 1.37 - vW2.z * 1.11)); }`); }); }
  const tiers = new T.Group(); tiers.name = 'plaza';
  // 三層台階合成一個網格兩個材質群組（側面雕紋以 UV 拉長取代各自的貼圖 repeat；底蓋看不到，捨去）
  const tg = [];
  for (const [r, topH, h] of [[23.5, 0.72, 0.6], [16, 0.84, 0.3], [9.5, 0.96, 0.3]]) {
    const g = new T.CylinderGeometry(r, r + 0.15, h, lowSpec ? 48 : 72).toNonIndexed(), rep = Math.round((2 * Math.PI * r) / (h > 0.4 ? 3 : 1.6));
    const [gs, gt] = g.groups, uv = g.attributes.uv;
    for (let i = gs.start; i < gs.start + gs.count; i++) uv.setX(i, uv.getX(i) * rep);
    const keep = (gr) => { const o = new T.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) { const a = g.attributes[k]; o.setAttribute(k, new T.BufferAttribute(a.array.slice(gr.start * a.itemSize, (gr.start + gr.count) * a.itemSize), a.itemSize)); } o.translate(0, topH - h / 2, 0); return o; };
    tg.push([keep(gs), keep(gt)]);
  }
  const sideG = mergeGeometries(tg.map((x) => x[0])), topG = mergeGeometries(tg.map((x) => x[1]));
  const all = mergeGeometries([sideG, topG], true);
  band.wrapS = T.RepeatWrapping; band.needsUpdate = true;
  const tm = new T.Mesh(all, [side, top]); tm.receiveShadow = true; tiers.add(tm);
  // 各階頂緣壓頂石（外挑、較亮）與牆腳暗線，讓雕紋牆面有厚度
  const lipK = new Kit();
  for (const [r, topH, h] of [[23.5, 0.72, 0.6], [16, 0.84, 0.3], [9.5, 0.96, 0.3]]) {
    lipK.add(new T.CylinderGeometry(r + 0.28, r + 0.28, 0.12, lowSpec ? 48 : 72, 1, true), '#fff6e4', 0, topH - 0.06, 0);
    lipK.add(new T.CylinderGeometry(r + 0.17, r + 0.2, 0.07, lowSpec ? 48 : 72, 1, true), '#5a4b38', 0, topH - h + 0.035, 0);
  }
  const lips = lipK.mesh(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })); lips.name = 'plaza-lips';
  scene.add(tiers, lips); out.push(tiers, lips);
  // 同心環石板分縫（極座標畫布，三階頂面共用一張世界座標 UV）＋外緣接地陰影
  const joints = canvasTex(1024, 1024, (x, w) => {
    const c = w / 2, k = c / 23.5; x.clearRect(0, 0, w, w); x.translate(c, c); x.strokeStyle = 'rgba(70,55,35,0.55)';
    for (let r = 2.4; r < 23.5; r += 1.55) {
      x.lineWidth = 2.2; x.beginPath(); x.arc(0, 0, r * k, 0, 6.29); x.stroke();
      const n = Math.round((2 * Math.PI * r) / 1.9), off = (r * 7) % 1;
      x.lineWidth = 1.6;
      for (let i = 0; i < n; i++) { const a = ((i + off) / n) * 6.283; x.beginPath(); x.moveTo(Math.cos(a) * r * k, Math.sin(a) * r * k); x.lineTo(Math.cos(a) * (r + 1.55) * k, Math.sin(a) * (r + 1.55) * k); x.stroke(); }
    }
  });
  const jg = [];
  for (const [rr, hh2] of [[23.4, 0.725], [15.9, 0.845], [9.4, 0.965]]) {
    const g = new T.CircleGeometry(rr, lowSpec ? 48 : 72).rotateX(-Math.PI / 2); g.translate(0, hh2, 0);
    const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 47 + 0.5, -p.getZ(i) / 47 + 0.5);
    jg.push(g.toNonIndexed());
  }
  const jm = new T.Mesh(mergeGeos(jg), new T.MeshBasicMaterial({ map: joints, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  joints.image = joints.image.getContext('2d').getImageData(0, 0, 1024, 1024); // 走遠會放掉（rest.js）；直接從畫布讀回來會停頓
  jm.name = 'plaza-joints'; jm.renderOrder = 1;
  const sh = new T.Mesh(new T.RingGeometry(23.5, 26, 72).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: canvasTex(256, 8, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(20,30,10,0.28)'); g.addColorStop(1, 'rgba(20,30,10,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }), transparent: true, depthWrite: false }));
  { const p = sh.geometry.attributes.position, uv = sh.geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getZ(i)) - 23.5) / 2.5, 0.5); }
  sh.position.y = 0.66; sh.name = 'plaza-contact-shadow';
  scene.add(jm, sh); out.push(jm, sh);
  // 花圃：門後兩段弧，紅黃花卡＋深色土帶
  const r = rng(851), pts = [];
  const soilG = [];
  for (const [a0, a1] of [[1.13, 1.42], [1.58, 1.87]]) {
    const g = new T.RingGeometry(24.0, 26.0, 28, 1, a0 * Math.PI, (a1 - a0) * Math.PI); g.rotateX(-Math.PI / 2); g.translate(0, 0.66, 0); // 花圃在門後（南側）
    soilG.push(g);
    const n = Math.round((a1 - a0) * Math.PI * 25 * 2 * (lowSpec ? 3 : 6));
    for (let i = 0; i < n; i++) {
      const a = (a0 + r() * (a1 - a0)) * Math.PI, d = 24.2 + r() * 1.6, x = Math.cos(a) * d, y = Math.sin(a) * d;
      pts.push([x, y, r() < 0.5 ? 'card_flowers_red' : 'card_flowers_yellow', 1.5 + r() * 0.7]);
    }
  }
  const soil = new T.Mesh(mergeGeos(soilG.map((g) => g.toNonIndexed())), new T.MeshLambertMaterial({ color: '#5b4330' }));
  soil.name = 'plaza-soil'; soil.receiveShadow = true; scene.add(soil); out.push(soil);
  // 目標卡 plaza P1：台階外分簇的白花與黃花（併入同一批花卡，不加繪製呼叫）
  for (const a of [0.18, 0.36, 0.62, 0.8, 1.05, 1.95, 0.95, 1.5 + 0.14, 1.5 - 0.14].map((v) => v * Math.PI)) {
    const cx = Math.cos(a) * 25.6, cy = Math.sin(a) * 25.6, n = 5 + Math.floor(r() * 5), kind = r() < 0.6 ? 'card_flowers_white' : 'card_flowers_yellow';
    if (Math.abs(Math.sin(a)) > 0.985) continue; // 南北主通道留空
    for (let i = 0; i < n; i++) { const t = r() * 6.28, d = r() * 1.4; pts.push([cx + Math.cos(t) * d, cy + Math.sin(t) * d, kind, 1.2 + r() * 0.6]); }
  }
  const beds = cardPatch(env, pts, env.mats.card, 0.68); beds.name = 'plaza-beds'; scene.add(beds); out.push(beds);
  // 矮籬：沿花圃外緣；往霧林道的街口留空，人才走得出廣場
  const I = new Instancer(env);
  for (const [a0, a1] of [[1.12, 1.43], [1.57, 1.88], [0.08, 0.3], [0.7, 0.92]]) for (let a = a0; a <= a1; a += 0.022) {
    const x = Math.cos(a * Math.PI) * 27, y = Math.sin(a * Math.PI) * 27;
    if (nearSpot(x, y, 1)) continue;
    const s = 0.95 + r() * 0.2; if (routeDist(x, y) > 3.6) I.add('shrub_round', x, y, a * 9, s);
  }
  out.push(...I.build(scene, null, { shadow: false, tag: 'hedge', cell: 1000 }).meshes);
  // 門後兩段方整樹籬（花圃後緣），頂面帶亮綠
  const hk = new Kit();
  for (const [a0, a1] of [[1.13, 1.42], [1.58, 1.87]]) for (let a = a0 + 0.012; a < a1; a += 0.03) {
    const x = Math.cos(a * Math.PI) * 27.4, y = Math.sin(a * Math.PI) * 27.4, ry = -a * Math.PI + Math.PI / 2;
    hk.add(G.box, '#3c7232', x, 0.62 + 0.6, -y, 0, ry, 0, 2.7, 1.2, 1.3);
    hk.add(G.box, '#5d9a3e', x, 0.62 + 1.24, -y, 0, ry, 0, 2.6, 0.1, 1.2);
  }
  const hedges = hk.mesh(new T.MeshLambertMaterial({ vertexColors: true })); hedges.name = 'plaza-box-hedges'; hedges.receiveShadow = true; hedges.castShadow = !lowSpec;
  scene.add(hedges); out.push(hedges);
  // 目標卡 plaza P1：外圈樹影貼片，避開門前南北主通道
  const ts = [];
  for (let i = 0; i < 26; i++) {
    const a = (i / 26 + r() * 0.03) * Math.PI * 2; if (Math.abs(Math.cos(a)) < 0.2) continue;
    const d = 20 + r() * 7, sx = 4 + r() * 5;
    ts.push([Math.cos(a) * d, Math.sin(a) * d, sx, sx * (0.5 + r() * 0.3), r() * 3]);
  }
  const tsh = blobField(ts, (x, y) => (Math.hypot(x, y) < 23.4 ? 0.72 - 0.38 : heightAt(x, y)), 'plaza-tree-shadows'); tsh.material = tsh.material.clone(); tsh.material.opacity = 0.8;
  scene.add(tsh); out.push(tsh);
  return out;
}

// ── 街道：路緣石與花籬 ──
export function buildStreetDress(scene, env, lowSpec) {
  const I = new Instancer(env), r = rng(77);
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const a = ROUTE[i], b = ROUTE[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
    for (let s = 0; s < L; s += 2) {
      const x = a.x + ux * s, y = a.y + uy * s, d = Math.hypot(x, y);
      if (d < 26 || d > 125) continue;
      for (const sg of [-1, 1]) {
        const px = x - uy * 2.75 * sg, py = y + ux * 2.75 * sg;
        if (!nearSpot(px, py, 0.5)) I.add('curb_straight', px, py, Math.atan2(uy, ux) * -1, 1, heightAt(px, py) - 0.02);
      }
    }
  }
  const curbs = I.build(scene, null, { tag: 'curb', cell: lowSpec ? 24 : 1000 }).meshes;
  // 籬笆內側花帶（門前缺口不種）
  const d = { x: -200 / 297, y: 220 / 297 }, n = { x: d.y, y: -d.x }, doors = [48, 66, 84, 102], pts = [];
  const kinds = ['card_flowers_red', 'card_flowers_white', 'card_flowers_yellow', 'card_bellflower', 'card_flowers_red'];
  for (let t = 32; t < 116; t += lowSpec ? 0.6 : 0.3) for (const side of [-1, 1]) {
    if (doors.some((u) => Math.abs(u - t) < 2.5)) continue;
    const off = 8.2 + r() * 1.1, x = d.x * t + n.x * off * side, y = d.y * t + n.y * off * side;
    pts.push([x, y, kinds[(r() * kinds.length) | 0], 1.3 + r() * 0.6]);
  }
  // R16 street：土路兩側路緣石外的草叢（併入花帶同一次繪製）
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const a = ROUTE[i], b = ROUTE[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
    for (let s = 0; s < L; s += lowSpec ? 3.2 : 1.6) {
      const x = a.x + ux * s, y = a.y + uy * s, dd = Math.hypot(x, y); if (dd < 24 || dd > 120 || r() < 0.35) continue;
      const sg = r() < 0.5 ? -1 : 1, o = 3.05 + r() * 0.6, px = x - uy * o * sg, py = y + ux * o * sg;
      if (!nearSpot(px, py, 0.6)) pts.push([px, py, r() < 0.85 ? 'card_grass' : 'card_flowers_white', 0.7 + r() * 0.5]);
    }
  }
  const fl = cardPatch(env, pts, env.mats.card); fl.name = 'street-flowers'; scene.add(fl);
  // 土路：細礫與兩道車轍（沿路面的薄帶），門前整塊鋪石
  const rut = canvasTex(128, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { const g = 90 + Math.random() * 80; x.fillStyle = `rgba(${g + 30},${g + 15},${g - 10},${0.25 + Math.random() * 0.4})`; x.fillRect(Math.random() * w, Math.random() * h, 1.5 + Math.random() * 2, 1.5 + Math.random() * 2); }
    for (const cx of [w * 0.3, w * 0.7]) { const g = x.createLinearGradient(cx - 9, 0, cx + 9, 0); g.addColorStop(0, 'rgba(70,45,25,0)'); g.addColorStop(0.5, 'rgba(70,45,25,0.42)'); g.addColorStop(1, 'rgba(70,45,25,0)'); x.fillStyle = g; x.fillRect(cx - 9, 0, 18, h); }
  });
  rut.wrapT = T.RepeatWrapping;
  const rp = [], ru = [], ri = [];
  for (let t = 22; t <= 128; t += 2) {
    const x = d.x * t, y = d.y * t, k = rp.length / 3;
    for (const o of [-2.1, 2.1]) { const px = x + n.x * o, py = y + n.y * o; rp.push(px, heightAt(px, py) + 0.12, -py); ru.push(o < 0 ? 0 : 1, t / 4); }
    if (t > 22) ri.push(k - 2, k, k - 1, k - 1, k, k + 1);
  }
  const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(rp, 3)); rg.setAttribute('uv', new T.Float32BufferAttribute(ru, 2)); rg.setIndex(ri);
  const ruts = new T.Mesh(rg, new T.MeshBasicMaterial({ map: rut, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  ruts.name = 'street-ruts'; ruts.renderOrder = 1; scene.add(ruts);
  const pk = new Kit();
  for (const t of doors) for (const side of [-1, 1]) for (let o = 3.6; o < 8.4; o += 1.2) {
    const x = d.x * t + n.x * o * side, y = d.y * t + n.y * o * side;
    pk.add(G.box, '#d8d0c0', x, heightAt(x, y) + 0.06, -y, 0, Math.atan2(n.y, n.x), 0, 1.1, 0.14, 2.3);
  }
  const pave = pk.mesh(worldMaterial(env.ground.flagstone, 1.6, '#ffffff', { vertexColors: true })); pave.name = 'door-paving'; pave.receiveShadow = true; scene.add(pave);
  // 整備鋪拱廊：盾牌與鐵燈（鋪面朝 +x，正面在 x=-25.3）
  const shieldTex = canvasTex(64, 80, (x, w, h) => {
    x.clearRect(0, 0, w, h); x.beginPath(); x.moveTo(4, 4); x.lineTo(w - 4, 4); x.lineTo(w - 4, h * 0.5); x.quadraticCurveTo(w - 6, h - 8, w / 2, h - 2); x.quadraticCurveTo(6, h - 8, 4, h * 0.5); x.closePath();
    x.fillStyle = '#26407a'; x.fill(); x.lineWidth = 4; x.strokeStyle = '#d6b45a'; x.stroke();
    x.fillStyle = '#e8c860'; x.beginPath(); x.moveTo(w / 2, 18); x.lineTo(w / 2 + 8, 34); x.lineTo(w / 2, 56); x.lineTo(w / 2 - 8, 34); x.closePath(); x.fill();
  });
  const sg = [];
  for (const yy of [8.6, 11.8, 16.2, 19.4]) { const g = new T.PlaneGeometry(0.75, 0.95).rotateY(Math.PI / 2); g.translate(-25.15, 2.6, -yy); sg.push(g.toNonIndexed()); }
  const shields = new T.Mesh(mergeGeos(sg), new T.MeshLambertMaterial({ map: shieldTex, alphaTest: 0.5, side: T.DoubleSide })); shields.name = 'shop-shields';
  const lk = new Kit(), lg = new Kit();
  for (const yy of [10.2, 17.8]) {
    lk.add(G.box, '#2a2622', -24.9, 3.35, -yy, 0, 0, 0, 0.7, 0.06, 0.06);
    lk.add(G.box, '#2a2622', -24.6, 3.05, -yy, 0, 0, 0, 0.32, 0.5, 0.32);
    lg.add(G.box, '#ffd27a', -24.6, 3.05, -yy, 0, 0, 0, 0.24, 0.4, 0.24);
  }
  const lampF = lk.mesh(new T.MeshLambertMaterial({ vertexColors: true })), glass = lg.mesh(new T.MeshBasicMaterial({ color: new T.Color(3, 2.3, 1.2) }));
  lampF.name = 'shop-lamps'; glass.name = 'shop-lamp-glass';
  scene.add(shields, lampF, glass);
  return [...curbs, fl, ruts, pave, shields, lampF, glass];
}

// ── 石廳：濕石地坪、發光環紋、旗幟、崖壁、水晶點光 ──
export function buildHallDress(scene, env, lowSpec, collider) {
  const h9 = node('hall'), hh = heightAt(h9.x, h9.y), out = [];
  const floor = new T.Mesh(new T.CircleGeometry(31.6, 64).rotateX(-Math.PI / 2),
    worldMaterial(env.ground.flagstone, 2.2, '#6f7f86', { phong: true, shininess: 70, specular: '#6f8f98', vary: true })); // 目標卡 hall P1：打散濕石高光
  floor.position.set(h9.x, hh + 0.42, -h9.y); floor.receiveShadow = true; floor.name = 'hall-floor';
  // R17 hall P1：濕石高光斷開——灰階水漬遮罩，水漬處冷青反光＋細閃點，乾處略暗
  { patchMaterial(floor.material, 'hall-wet-r17', (S) => {
      S.fragmentShader = S.fragmentShader.replace('#include <opaque_fragment>', `{ vec2 p = vW2.xz;
  float wn = sin(p.x * 0.31 + sin(p.y * 0.23) * 2.1) * sin(p.y * 0.27 + sin(p.x * 0.19) * 1.9) + 0.4 * sin(p.x * 0.83 - p.y * 0.61);
  float wet = smoothstep(0.25, 0.7, wn);
  float gl = sin(p.x * 6.1 + sin(p.y * 4.3) * 2.0) * sin(p.y * 5.7 + sin(p.x * 3.9) * 2.0);
  outgoingLight = outgoingLight * mix(0.82, 1.05, wet) + wet * (vec3(0.012, 0.04, 0.05) + smoothstep(0.86, 0.97, gl) * vec3(0.1, 0.26, 0.28)); }
#include <opaque_fragment>`); }); }
  poolLight(floor.material);
  // 地上的水位刻度：一圈圈水位線與長短刻度，像石頭上的量水標；不畫像字或法陣的記號
  const glyph = canvasTex(1024, 1024, (x, w) => {
    const c = w / 2; x.translate(c, c); x.strokeStyle = '#ffffff'; x.fillStyle = '#ffffff';
    for (const [rad, lw] of [[500, 6], [470, 2], [380, 5], [350, 2], [250, 4], [228, 2], [150, 3]]) { x.lineWidth = lw; x.beginPath(); x.arc(0, 0, rad, 0, 6.29); x.stroke(); }
    for (let i = 0; i < 96; i++) { const a = (i / 96) * 6.283; x.lineWidth = i % 4 ? 2 : 4; x.beginPath(); x.moveTo(Math.cos(a) * 470, Math.sin(a) * 470); x.lineTo(Math.cos(a) * (i % 4 ? 452 : 430), Math.sin(a) * (i % 4 ? 452 : 430)); x.stroke(); }
    for (let i = 0; i < 72; i++) { const a = (i / 72) * 6.283, r = i % 6 ? 302 : 284; x.lineWidth = i % 6 ? 2 : 4; x.beginPath(); x.moveTo(Math.cos(a) * 316, Math.sin(a) * 316); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); x.stroke(); }
  }, false);
  const ring = new T.Mesh(hallDisc(22), onFloor(new T.MeshBasicMaterial({ map: whiteOnly(glyph), color: new T.Color('#3fe6ff').multiplyScalar(2.2), transparent: true, opacity: 0.75, blending: T.AdditiveBlending, toneMapped: false })));
  // 外圈兩階低台（向外下降）與金色嵌環
  const tk = new Kit();
  tk.add(new T.CylinderGeometry(33.6, 33.6, 0.5, 72), '#d9d4c8', h9.x, hh + 0.15, -h9.y);
  tk.add(new T.CylinderGeometry(35.4, 35.4, 0.3, 72), '#b9b4a8', h9.x, hh - 0.05, -h9.y);
  const tiers = tk.mesh(worldMaterial(env.ground.flagstone, 2.2, '#8a959a', { vertexColors: true }));
  tiers.name = 'hall-tiers'; tiers.receiveShadow = true;
  const gk = new Kit();
  for (const [r0, w] of [[30.2, 0.14], [24.2, 0.1], [17.2, 0.09]]) gk.add(new T.RingGeometry(r0, r0 + w, 96).rotateX(-Math.PI / 2), '#8c7a52', h9.x, hh + 0.43, -h9.y);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; gk.add(new T.PlaneGeometry(0.08, 13).rotateX(-Math.PI / 2).rotateY(-a + Math.PI / 2), '#7d6c48', h9.x + Math.cos(a) * 23.7, hh + 0.43, -(h9.y + Math.sin(a) * 23.7)); }
  const inlay = gk.mesh(new T.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: '#c8b890', emissive: '#000000', polygonOffset: true, polygonOffsetFactor: -2 }));
  inlay.name = 'hall-inlay'; scene.add(tiers, inlay); out.push(tiers, inlay);
  ring.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vMapUv).rrrg;'); };
  ring.position.set(h9.x, hh, -h9.y); ring.name = 'hall-glyph'; ring.renderOrder = 2;
  { const st = canvasTex(128, 128, (x, w, h) => { const g = x.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, '#1c1c1c'); g.addColorStop(0.5, '#3a3a3a'); g.addColorStop(0.68, '#8f8f8f'); g.addColorStop(0.86, '#ffffff'); x.fillStyle = g; x.fillRect(0, 0, w, h); }); // R19：盤身陰影改乘法混合（光照後壓暗），衰減收緊在身下，站到牠身邊的主角背後不再是全黑
    const sh = new T.Mesh(new T.CircleGeometry(12, 40).rotateX(-Math.PI / 2), onFloor(new T.MeshBasicMaterial({ map: st, transparent: true, blending: T.MultiplyBlending, premultipliedAlpha: true, fog: false }))); sh.position.set(h9.x + 1.5, hh + HALL.inner + LIFT, -(h9.y - 3)); sh.renderOrder = 3; sh.name = 'hall-coil-shadow'; scene.add(sh); out.push(sh); }
  // 旗幟：深藍底、金邊、水晶紋
  const bt = canvasTex(128, 320, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1b2c4e'); g.addColorStop(1, '#0f1a30'); x.fillStyle = g;
    x.beginPath(); x.moveTo(0, 0); x.lineTo(w, 0); x.lineTo(w, h - 40); x.lineTo(w / 2, h); x.lineTo(0, h - 40); x.closePath(); x.fill();
    x.strokeStyle = '#c9a14a'; x.lineWidth = 6; x.stroke();
    x.fillStyle = '#5fe0d0'; x.beginPath(); x.moveTo(w / 2, 90); x.lineTo(w / 2 + 22, 150); x.lineTo(w / 2, 220); x.lineTo(w / 2 - 22, 150); x.closePath(); x.fill();
    x.strokeStyle = '#c9a14a'; x.lineWidth = 3; x.beginPath(); x.arc(w / 2, 155, 44, 0, 6.29); x.stroke();
  });
  const bm = new T.MeshLambertMaterial({ map: bt, transparent: true, alphaTest: 0.5, side: T.DoubleSide, emissive: '#101820' }); thinHall(bm);
  const banners = new T.InstancedMesh(new T.PlaneGeometry(2.6, 6.5), bm, 8), m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8, x = h9.x + Math.cos(a) * 33.2, y = h9.y + Math.sin(a) * 33.2;
    banners.setMatrixAt(i, m4.compose(new T.Vector3(x, hh + 7.5, -y), q.setFromAxisAngle(up, yawTo(h9.x - x, h9.y - y)), new T.Vector3(1, 1, 1)));
  }
  banners.name = 'hall-banners';
  // 崖壁、圓頂與水晶柱改由 cliff.js 的崖壁套件提供
  // 水晶點光（冷綠）兩盞，加上偏藍的頂部補光
  // 廢墟拱廊牆：32 跨，每跨背牆＋壁柱＋暗色拱龕＋拱圈＋簷帶，牆頂高低不一（斷垣）
  const s8 = node('sluice'), door = Math.atan2(s8.y - h9.y, s8.x - h9.x), wk = new Kit(), wr = rng(3301), RW = 37.6, NB = 32;
  for (let i = 0; i < NB; i++) {
    const a = ((i + 0.5) / NB) * Math.PI * 2;
    if (Math.abs(Math.atan2(Math.sin(a - door), Math.cos(a - door))) < 0.16) continue;
    const ry = a + Math.PI / 2, P = (d, y) => [h9.x + Math.cos(a) * d, y, -(h9.y + Math.sin(a) * d)];
    const bw = (2 * Math.PI * RW) / NB + 0.3, top = i % 5 === 2 ? 9 + wr() * 2 : 14 + wr() * 4;
    wk.add(G.box, '#8d8878', ...P(RW + 0.6, hh + top / 2), 0, ry, 0, bw, top, 1.2);
    // 壁柱在跨邊
    const pa = (i / NB) * Math.PI * 2, PP = (d, y) => [h9.x + Math.cos(pa) * d, y, -(h9.y + Math.sin(pa) * d)];
    wk.add(G.box, '#a39d8c', ...PP(RW - 0.2, hh + Math.min(top, 12) / 2), 0, pa + Math.PI / 2, 0, 1.3, Math.min(top, 12), 1.4);
    collider.addBox(h9.x + Math.cos(a) * (RW + 0.45), h9.y + Math.sin(a) * (RW + 0.45), bw / 2, 0.75, ry, 'ruin'); collider.addBox(h9.x + Math.cos(pa) * (RW - 0.2), h9.y + Math.sin(pa) * (RW - 0.2), 0.65, 0.7, pa + Math.PI / 2, 'ruin');
    // 拱龕（暗）與拱圈
    wk.add(G.box, '#272a2a', ...P(RW - 0.05, hh + 3.6), 0, ry, 0, bw * 0.55, 6.2, 0.2);
    wk.add(new T.TorusGeometry(bw * 0.3, 0.32, 4, 8, Math.PI), '#b4ae9c', ...P(RW - 0.15, hh + 6.7), 0, ry, 0);
    // 簷帶
    if (top > 10) wk.add(G.box, '#9c9685', ...P(RW - 0.3, hh + 9.6), 0, ry, 0, bw, 0.55, 1.0);
    // 斷垣碎塊
    if (top < 12) { const s = 1.2 + wr(); wk.add(G.dodec, '#7f7a6c', ...P(RW - 1.6, hh + 0.5), wr(), wr(), 0, s); collider.addCircle(h9.x + Math.cos(a) * (RW - 1.6), h9.y + Math.sin(a) * (RW - 1.6), s, 'rock'); }
  }
  const ruins = wk.mesh(thinHall(worldMaterial(env.ground.flagstone, 3.2, '#c8c2b4', { vertexColors: true }))); // 主角貼牆時鏡頭退到牆後，近的這段牆變透
  ruins.name = 'hall-ruin-walls'; ruins.receiveShadow = true; scene.add(ruins); out.push(ruins);
  const lights = [];
  for (const a of [0.9, 0.9 + Math.PI]) {
    const l = new T.PointLight('#6fffe0', lowSpec ? 0 : 40, 46, 1.4);
    l.position.set(h9.x + Math.cos(a) * 18, hh + 5, -(h9.y + Math.sin(a) * 18)); lights.push(l);
  }
  if (lowSpec) lights.length = 0;
  scene.add(floor, ring, banners, ...lights);
  out.push(floor, ring, banners);
  return { meshes: out, ring, lights, center: new T.Vector3(h9.x, hh, -h9.y) };
}

// ── 石窟入口：前景蕨叢（環境卡片） ──
export function buildGrottoFerns(scene, env, lowSpec) {
  const g7 = node('grotto'), pa = node('passage'), r = rng(1301), pts = [];
  const L = Math.hypot(g7.x - pa.x, g7.y - pa.y), ux = (g7.x - pa.x) / L, uy = (g7.y - pa.y) / L;
  for (let i = 0; i < (lowSpec ? 24 : 70); i++) {
    const s = L - 45 + r() * 42, sg = r() < 0.5 ? -1 : 1, o = sg * (3.4 + r() * 1.6);
    pts.push([pa.x + ux * s - uy * o, pa.y + uy * s + ux * o, r() < 0.8 ? 'card_fern' : 'card_flowers_white', 1.6 + r() * 1.0]);
  }
  const m = cardPatch(env, pts, env.mats.card); m.name = 'grotto-ferns'; scene.add(m);
  // R15/R16 grotto-inner P1：石窟內段（入口→機關房）兩側崖腳蕨叢與白花，路中不放。
  // 用 InstancedMesh＋實例色壓暗（洞內偏暗、冷），共用卡片材質不複製
  const inner = { card_fern: [], card_flowers_white: [] };
  { const s8 = node('sluice'), L2 = Math.hypot(s8.x - g7.x, s8.y - g7.y), vx = (s8.x - g7.x) / L2, vy = (s8.y - g7.y) / L2;
    for (let i = 0; i < (lowSpec ? 20 : 55); i++) {
      const s = 6 + r() * (L2 - 30), sg = r() < 0.5 ? -1 : 1, o = sg * (5.4 + r() * 2.6);
      const x = g7.x + vx * s - vy * o, y = g7.y + vy * s + vx * o;
      if (routeDist(x, y) < 3.8) continue;
      inner[r() < 0.7 ? 'card_fern' : 'card_flowers_white'].push([x, y, 1.2 + r() * 0.9, r() * 6.28, r()]);
    } }
  const out = [m], M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), S = new T.Vector3(), C = new T.Color();
  for (const [name, list] of Object.entries(inner)) {
    const g0 = env.assets[name] && (env.assets[name].parts.card || env.assets[name].parts.cardglow); if (!g0 || !list.length) continue;
    const g = g0.clone(); const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
    const im = new T.InstancedMesh(g, env.mats.card, list.length);
    list.forEach(([x, y, sc, ry, k], i) => {
      im.setMatrixAt(i, M.compose(V.set(x, heightAt(x, y) - 0.03, -y), Q.setFromAxisAngle(new T.Vector3(0, 1, 0), ry), S.setScalar(sc)));
      im.setColorAt(i, name === 'card_fern' ? C.setRGB(0.42 + 0.12 * k, 0.5 + 0.1 * k, 0.46) : C.setRGB(0.62, 0.64, 0.66));
    });
    im.computeBoundingSphere(); im.receiveShadow = true; im.name = 'grotto-inner-ferns'; scene.add(im); out.push(im);
  }
  return out;
}

// ── 流水迴廊：橋面淺色長石板、石板引道與橋頭踏階 ──
/**
 * 橋兩頭的石板路、四級踏階與兩側矮墩：合成一個網格。南邊的路對準橋心，北邊的彎回土路，兩緣一排一排進退；踏階每級同高，最上一級跟橋面齊，墩子擋住水槽的斷面。
 * 踏階的腳下高度逐級登記，跟畫出來的一樣；墩子擋路
 */
export const STAIR = { steps: 4, tread: 0.38, half: 2.2, pier: 0.7, over: 0.3 };
export function passagePath(env, collider, lowSpec, south, north) {
  const { at, road, head, stair, tail, foot, ux, uy } = PASSAGE, k = new Kit(), r = rng(1085), ry = Math.atan2(uy, ux); // Kit 的 x 軸沿橋
  const pos = [], idx = [], col = [], edge = new T.Color('#8c9a72'), mid = new T.Color('#f4efe2'), row = lowSpec ? 1.8 : 0.9;
  // line：中線的點，往北走；stairAt：哪一端接踏階，那一端兩緣收齊
  const pave = (line, stairAt) => {
    const along = [0]; line.forEach((q, i) => { if (i) along.push(along[i - 1] + Math.hypot(q.x - line[i - 1].x, q.y - line[i - 1].y)); });
    const L = along.at(-1), n = Math.round(L / row), base = pos.length / 3, spot = (d) => { let i = 1; while (i < line.length - 1 && along[i] < d) i++; const a = line[i - 1], b = line[i], t = (d - along[i - 1]) / (along[i] - along[i - 1]); return [a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t]; };
    for (let i = 0; i <= n; i++) {
      const d = L * i / n, [x, y] = spot(d), p = spot(Math.max(0, d - 0.4)), q = spot(Math.min(L, d + 0.4)), l = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l;
      const wide = Math.abs(i - (stairAt ? n : 0)) < 2 ? [STAIR.half, STAIR.half] : [1.72 + r() * 0.5, 1.72 + r() * 0.5];
      for (const [o, c] of [[-wide[0], edge], [-wide[0] + 0.4, mid], [wide[1] - 0.4, mid], [wide[1], edge]]) { const gx = x + nx * o, gy = y + ny * o; pos.push(gx, terrainAt(gx, gy) + 0.08, -gy); col.push(c.r, c.g, c.b); }
      if (i) for (let t = 0; t < 3; t++) { const a = base + (i - 1) * 4 + t; idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
    }
  };
  pave([at(road, 0), at(stair + 0.1, 0)], 1); pave([at(foot - 0.1, 0), ...NORTH_PATH.slice(1)], 0);
  const strip = new T.BufferGeometry(); strip.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); strip.setAttribute('color', new T.Float32BufferAttribute(col, 3)); strip.setIndex(idx); strip.computeVertexNormals();
  layTreads(strip, new T.Matrix4(), 0.5);
  for (const [f, deck, top] of [[stair, head, south], [foot, tail, north]]) { // f：踏階腳下，deck：橋面邊緣
    const g = at(f, 0), low = terrainAt(g.x, g.y) + 0.08, rise = (top - low) / STAIR.steps, sunk = 0.35, up = Math.sign(deck - f); // sunk：埋進地裡，斜坡上也看不到底
    for (let i = 0; i < STAIR.steps; i++) {
      const s0 = f + up * i * STAIR.tread, h = low + rise * (i + 1), len = Math.abs(deck - s0), q = at((s0 + deck) / 2, 0);
      k.add(cutStone(len, h - low + sunk, STAIR.half * 2, 0.025), i % 2 ? '#e6dfcc' : '#d9d1bc', q.x, low - sunk, -q.y, 0, ry);
      layDeck(q.x, q.y, h, len / 2, STAIR.half, ry);
    }
    for (const sg of [-1, 1]) {
      const len = Math.abs(deck - f) + 0.1, q = at((f + deck - up * 0.1) / 2, sg * (STAIR.half + STAIR.pier / 2));
      k.add(cutStone(len, top + STAIR.over - low + sunk, STAIR.pier, 0.05), '#cfc7b2', q.x, low - sunk, -q.y, 0, ry);
      k.add(cutStone(len + 0.12, 0.12, STAIR.pier + 0.12, 0.03), '#e9e3d2', q.x, top + STAIR.over, -q.y, 0, ry);
      collider?.addBox(q.x, q.y, len / 2, STAIR.pier / 2, ry, 'prop');
    }
  }
  k.parts.push(strip.toNonIndexed());
  const m = k.mesh(worldMaterial(env.ground.flagstone, 2.2, '#ffffff', { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 })); m.name = 'passage-path'; m.receiveShadow = true;
  return m;
}
export function buildPassageDress(scene, env, bridges, collider, lowSpec) {
  const lk = node('lake'), pa = node('passage'), L = Math.hypot(pa.x - lk.x, pa.y - lk.y), ux = (pa.x - lk.x) / L, uy = (pa.y - lk.y) / L, nx = -uy, ny = ux;
  const slab = canvasTex(128, 512, (x, w, h) => {
    x.fillStyle = '#e4dcc8'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(${150 + Math.random() * 60},${140 + Math.random() * 50},110,0.15)`; x.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    x.strokeStyle = 'rgba(110,95,70,0.75)'; x.lineWidth = 3;
    for (const cx of [w / 3, (2 * w) / 3]) { x.beginPath(); x.moveTo(cx, 0); x.lineTo(cx, h); x.stroke(); }
    for (let c = 0; c < 3; c++) for (let yy = (c * 57) % 128; yy < h; yy += 128) { x.beginPath(); x.moveTo((c * w) / 3, yy); x.lineTo(((c + 1) * w) / 3, yy); x.stroke(); }
  });
  slab.wrapT = T.RepeatWrapping;
  const strip = (pts, w, tex, vScale, alphaEdge) => {
    const pos = [], uv = [], idx = [];
    pts.forEach(([x, y, h, s], i) => { for (const o of [-w, w]) { pos.push(x + nx * o, h, -(y + ny * o)); uv.push(o < 0 ? 0 : 1, s / vScale); } if (i) { const k = i * 2; idx.push(k - 2, k, k - 1, k - 1, k, k + 1); } });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return new T.Mesh(g, new T.MeshLambertMaterial({ map: tex, polygonOffset: true, polygonOffsetFactor: -2 }));
  };
  // 橋面：每節橋中軸 ±4 公尺，高度取該節橋面（局部 y=0.9）
  const dp = [];
  for (const b of bridges) for (const dz of [-4, 4]) { const s = (b.y - lk.y) / uy + dz; dp.push([lk.x + ux * s, lk.y + uy * s, b.h + 0.93, s]); }
  dp.sort((a, b) => a[3] - b[3]);
  const deck = strip(dp, 2.4, slab, 9.6); deck.name = 'bridge-deck';
  // 目標卡 corridor P1：橋面按跨重複拱影（每 8 公尺一節），橋心留亮帶
  { const s0c = ((((bridges[0].y - lk.y) / uy) % 8) + 8) % 8;
    deck.material.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ float s = vMapUv.y * 9.6 - ${s0c.toFixed(3)}; float ax = abs(vMapUv.x - 0.5) * 2.0;
  float d = fract(s * 0.125 + ax * ax * 0.12); float lit = smoothstep(0.3, 0.42, d) * (1.0 - smoothstep(0.88, 0.98, d)); outgoingLight *= 0.8 * mix(vec3(0.3, 0.32, 0.4), vec3(1.0), lit); } // 拱形影帶（光照後再壓）
#include <opaque_fragment>`); }; // R11：拱影加深偏冷
    deck.material.customProgramCacheKey = () => 'deck-r11'; }
  const path = passagePath(env, collider, lowSpec, bridges[0].h + 0.9, bridges.at(-1).h + 0.9);
  // 雕花欄板：橋面兩側低欄（壓頂＋雕紋欄板），合併兩次繪製
  const band = carvedBand(); band.wrapS = T.RepeatWrapping;
  const pg = [], ck = new Kit();
  for (const b of bridges) for (const sgn of [-1, 1]) {
    const cx = b.x + nx * 2.35 * sgn, cy = b.y + ny * 2.35 * sgn, h = b.h + 0.93, yaw = Math.atan2(uy, ux);
    const g = new T.PlaneGeometry(8, 0.75); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 2.6);
    g.rotateY(yaw); g.translate(cx, h + 0.45, -cy); pg.push(g.toNonIndexed());
    ck.add(G.box, '#d8d0bc', cx, h + 0.88, -cy, 0, yaw, 0, 8, 0.14, 0.34);
    ck.add(G.box, '#cfc6b0', cx, h + 0.05, -cy, 0, yaw, 0, 8, 0.12, 0.3);
  }
  const panels = new T.Mesh(mergeGeos(pg), thinArch(new T.MeshLambertMaterial({ map: band, side: T.DoubleSide }))); panels.name = 'bridge-rail-panels';
  const cap = ck.mesh(thinArch(new T.MeshLambertMaterial({ vertexColors: true }))); cap.name = 'bridge-rail-caps';
  scene.add(deck, path, panels, cap);
  return [deck, path, panels, cap];
}

// ── 霧林道：樹根、積水 ──
export function buildShroudDress(scene, trees, env, lowSpec) {
  const sh = node('shroud'), k = new Kit(), r = rng(202), out = [];
  const pine = trees.kinds.find((q) => q.near[0]?.name.startsWith('tree_pine'));
  let n = 0;
  for (const t of pine ? pine.arr : []) {
    if (Math.hypot(t.x - sh.x, t.y - sh.y) > 150 || routeDist(t.x, t.y) > 70 || n++ > (lowSpec ? 60 : 160)) continue;
    for (let i = 0; i < 4; i++) {
      const a = r() * 6.28 + i * 1.57;
      // 平躺貼地（動態檢查發現舊的直立半環在迷樹區像拱門）
      k.add(new T.TorusGeometry(1.4, 0.22, 3, 6, Math.PI * 0.4), '#4a3626', t.x, t.h + 0.08, -t.y, -Math.PI / 2 + 0.2, 0, a, t.s);
    }
  }
  // 近景大根：霧林道中段（樹人出沒處）周圍的松樹加粗大板根
  // R17：原圓弧大根（平塗深褐弧片）改由 p2-props 的分叉板根取代（目標卡 shroud P2）；這裡改在樹腳補蕨與白花（P1）
  const fp = [];
  for (const t of pine ? pine.arr : []) {
    if (Math.hypot(t.x + 152, t.y - 237) > 50) continue;
    for (let i = 0; i < (lowSpec ? 2 : 5); i++) { const a = r() * 6.28, d = 1.2 + r() * 1.8, x = t.x + Math.cos(a) * d, y = t.y + Math.sin(a) * d; if (routeDist(x, y) > 2.5) fp.push([x, y, r() < 0.75 ? 'card_fern' : 'card_flowers_white', 1.0 + r() * 0.8]); }
  }
  if (fp.length) { const fm = cardPatch(env, fp, env.mats.card); fm.name = 'shroud-tree-ferns'; scene.add(fm); out.push(fm); }
  if (k.size) { const roots = k.mesh(new T.MeshLambertMaterial({ vertexColors: true })); roots.name = 'roots'; roots.receiveShadow = true; scene.add(roots); out.push(roots); }
  // 積水：路面上的扁平橢圓，高光反射天光
  const gs = [];
  for (let i = 0; i < 40; i++) {
    const p = ROUTE[8 + Math.floor(r() * 12)]; if (!p || Math.hypot(p.x - sh.x, p.y - sh.y) > 140) continue;
    const x = p.x + (r() - 0.5) * 3, y = p.y + (r() - 0.5) * 3, g = new T.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
    g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, heightAt(x, y) + 0.13, -y), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), r() * 3), new T.Vector3(1 + r() * 1.5, 1, 0.6 + r() * 0.6)));
    gs.push(g.toNonIndexed());
  }
  if (gs.length) {
    const pud = new T.Mesh(mergeGeos(gs), new T.MeshPhongMaterial({ color: '#2c3a48', shininess: 140, specular: '#c8d8e8', transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -4 }));
    pud.name = 'puddles'; scene.add(pud); out.push(pud);
  }
  // 界樁：木樁＋白環＋尖頂，沿路兩側（合併一次繪製）
  const pk = new Kit();
  for (let i = 6; i < 22; i += 2) {
    const a = ROUTE[i], b2 = ROUTE[i + 1]; if (!a || !b2 || Math.hypot(a.x - sh.x, a.y - sh.y) > 150) continue;
    const L = Math.hypot(b2.x - a.x, b2.y - a.y) || 1, nx = -(b2.y - a.y) / L, ny = (b2.x - a.x) / L;
    for (const sg of [-1, 1]) {
      const x = a.x + nx * 4.2 * sg, y = a.y + ny * 4.2 * sg, h = heightAt(x, y);
      pk.add(new T.CylinderGeometry(0.16, 0.2, 2.2, 6), '#5a4330', x, h + 1.1, -y);
      pk.add(new T.ConeGeometry(0.17, 0.4, 6), '#4a3626', x, h + 2.4, -y);
      for (const yy of [1.55, 1.75, 1.95]) pk.add(new T.CylinderGeometry(0.175, 0.175, 0.07, 6), '#e8e4da', x, h + yy, -y);
    }
  }
  if (pk.size) { const posts = pk.mesh(new T.MeshLambertMaterial({ vertexColors: true })); posts.name = 'shroud-posts'; scene.add(posts); out.push(posts); }
  // 霧堤：低矮柔光霧團（一組 Points，一次繪製）
  const mp = [];
  for (let i = 0; i < (lowSpec ? 30 : 70); i++) { const a = r() * 6.28, d = 15 + r() * 140, x = sh.x + Math.cos(a) * d, y = sh.y + Math.sin(a) * d; mp.push(new T.Vector3(x, heightAt(x, y) + 1.2 + r() * 1.5, -y)); }
  const mist = new T.Points(new T.BufferGeometry().setFromPoints(mp), new T.PointsMaterial({ size: 26, map: glowTexture(), color: '#c9d6de', transparent: true, opacity: 0.32, depthWrite: false }));
  mist.name = 'shroud-mistbanks'; scene.add(mist); out.push(mist);
  return out;
}

// ── 豐饒林道：落葉（地面小卡片，一次繪製） ──
// 粗網格地形的實際表面高度（與 nature.js 三角化相同：a-b-d、b-e-d），落葉等貼地小片需貼這個而非 heightAt
export function meshH(terrain, x, y) {
  const st = terrain.userData.step, [ox, oy] = terrain.userData.origin;
  const i = Math.floor((x - ox) / st), j = Math.floor((y - oy) / st), u = (x - ox) / st - i, v = (y - oy) / st - j;
  const H = (a, b) => heightAt(ox + (i + a) * st, oy + (j + b) * st);
  return u + v <= 1 ? H(0, 0) + (H(1, 0) - H(0, 0)) * u + (H(0, 1) - H(0, 0)) * v
    : H(1, 1) + (H(0, 1) - H(1, 1)) * (1 - u) + (H(1, 0) - H(1, 1)) * (1 - v);
}
export function buildBountyDress(scene, lowSpec, terrain) {
  // 先前落葉看不見：以 heightAt 擺放，但 14 公尺粗網格的面高於平滑高度，整片落葉埋在地面下
  const b = node('bounty'), r = rng(303), n = lowSpec ? 500 : 1100; // 動態檢查：2600 張在路旁鋪成整片橘毯，減量
  // 每張卡是一小片散落葉（約 14 片），比單片更有覆蓋率
  const tex = canvasTex(256, 256, (x) => {
    x.clearRect(0, 0, 256, 256);
    const cols = ['#e07a18', '#b8400e', '#f0b020', '#8c2e0a', '#d65a12'], rr = rng(11);
    for (let i = 0; i < 14; i++) {
      x.save(); x.translate(30 + rr() * 196, 30 + rr() * 196); x.rotate(rr() * 6.28);
      x.fillStyle = cols[i % cols.length]; x.beginPath(); x.ellipse(0, 0, 16 + rr() * 6, 8 + rr() * 3, 0, 0, 6.29); x.fill();
      x.strokeStyle = 'rgba(50,20,5,.9)'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(-18, 0); x.lineTo(18, 0); x.stroke(); x.restore();
    }
  });
  const g = new T.PlaneGeometry(2.2, 2.2).rotateX(-Math.PI / 2);
  const im = new T.InstancedMesh(g, new T.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: T.DoubleSide }), n);
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), sc = new T.Vector3();
  for (let i = 0; i < n; i++) {
    // 一半集中在路旁 10 公尺內（鏡頭常看的位置）
    let x, y;
    if (i % 4 === 0) { const p = ROUTE[(r() * ROUTE.length) | 0]; x = p.x + (r() - 0.5) * 20; y = p.y + (r() - 0.5) * 20; if (Math.hypot(x - b.x, y - b.y) > 160) { x = b.x + (r() - 0.5) * 30; y = b.y + (r() - 0.5) * 30; } }
    else { const a = r() * 6.28, d = Math.sqrt(r()) * 140; x = b.x + Math.cos(a) * d; y = b.y + Math.sin(a) * d; }
    im.setMatrixAt(i, m4.compose(v.set(x, meshH(terrain, x, y) + 0.1, -y), q.setFromEuler(e.set((r() - 0.5) * 0.3, r() * 6.28, 0)), sc.setScalar(0.8 + r() * 1.2)));
    // 每片只取貼圖四分之一：用實例色深淺變化
    im.setColorAt(i, new T.Color().setScalar(0.85 + r() * 0.3));
  }
  im.receiveShadow = true; im.name = 'bounty-leaves'; scene.add(im);
  return [im];
}

// ── 光束：加色漸層交叉片（白天；廣場、豐饒林道、石廳） ──
export function buildGodRays(scene) {
  const tex = canvasTex(64, 256, (x, w, h) => {
    const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,244,210,0.0)'); g.addColorStop(0.15, 'rgba(255,244,210,0.9)'); g.addColorStop(1, 'rgba(255,244,210,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    const s = x.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(0,0,0,1)'); s.addColorStop(0.5, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,1)');
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = s; x.fillRect(0, 0, w, h);
  });
  const mat = new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.22, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false });
  const r = rng(5), gs = [];
  const tilt = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0.6).normalize(), 0.45);
  const sets = [[-14, 12, 4, 8], [-450, 490, 7, 22], [-160, 1440, 4, 6]];
  for (const [cx, cy, n, spread] of sets) for (let i = 0; i < n; i++) {
    const x = cx + (r() - 0.5) * spread * 2, y = cy + (r() - 0.5) * spread * 2, w = 2 + r() * 3, len = 40;
    if (cx === -14 && Math.abs(x) < 6) continue; // 目標卡 plaza R9：光束避開門心（pick.py：門心白光來自 god-rays 疊加）
    for (const rot of [0, Math.PI / 2]) {
      const g = new T.PlaneGeometry(w, len).translate(0, -len / 2, 0);
      g.applyMatrix4(new T.Matrix4().makeRotationY(rot + r()));
      g.applyQuaternion(tilt);
      g.translate(x, heightAt(cx, cy) + len * 0.85, -y);
      gs.push(g.toNonIndexed());
    }
  }
  const m = new T.Mesh(mergeGeos(gs), mat); m.name = 'god-rays'; m.renderOrder = 3; m.frustumCulled = false;
  scene.add(m);
  return m;
}

// ── pass 12：廣場前景岩、街道繡球與攀爬玫瑰、豐饒林道土徑（桌機優先；土徑兩端都做） ──
export function buildPass12Dress(scene, env, lowSpec, terrain) {
  const out = [], r = rng(1212);
  // 豐饒林道：蜿蜒土徑穿過蘑菇鏡頭（貼粗網格高度）
  const dirt = canvasTex(128, 256, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    const g = x.createLinearGradient(0, 0, w, 0); g.addColorStop(0, 'rgba(120,86,50,0)'); g.addColorStop(0.18, 'rgba(132,96,58,0.85)'); g.addColorStop(0.5, 'rgba(150,112,70,0.95)'); g.addColorStop(0.82, 'rgba(132,96,58,0.85)'); g.addColorStop(1, 'rgba(120,86,50,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) { const c = 80 + Math.random() * 90; x.fillStyle = `rgba(${c + 30},${c + 10},${c - 20},${0.2 + Math.random() * 0.4})`; x.fillRect(w * 0.15 + Math.random() * w * 0.7, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); }
  });
  dirt.wrapT = T.RepeatWrapping;
  const path = [[-412, 462], [-409.5, 476], [-404, 489], [-398, 502], [-396, 516], [-400, 530], [-394, 546], [-388, 562]]; // 林窗下穿過蘑菇鏡頭
  const pp = [], pu = [], pi = []; let acc = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i], [bx, by] = path[i + 1], L = Math.hypot(bx - ax, by - ay);
    for (let s = 0; s < L; s += 1.5) {
      const t = s / L, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, nx = -(by - ay) / L, ny = (bx - ax) / L, w = 1.5 + Math.sin(acc * 0.3) * 0.3, k = pp.length / 3;
      for (const o of [-w, w]) { const px = x + nx * o, py = y + ny * o; pp.push(px, meshH(terrain, px, py) + 0.08, -py); pu.push(o < 0 ? 0 : 1, acc / 5); }
      if (k > 0) pi.push(k - 2, k, k - 1, k - 1, k, k + 1);
      acc += 1.5;
    }
  }
  const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(pp, 3)); pg.setAttribute('uv', new T.Float32BufferAttribute(pu, 2)); pg.setIndex(pi); pg.computeVertexNormals();
  const trail = new T.Mesh(pg, new T.MeshLambertMaterial({ map: dirt, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  // 林道光斑：樹蔭下明暗斑駁，路緣壓暗
  trail.material.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTW;').replace('#include <project_vertex>', '#include <project_vertex>\nvTW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTW;').replace('#include <map_fragment>', '#include <map_fragment>\n{ float d = sin(vTW.x * 0.37 + sin(vTW.y * 0.23)) * sin(vTW.y * 0.31 + sin(vTW.x * 0.19)) + 0.5 * sin(vTW.x * 0.9 + vTW.y * 0.7);\n  float e = smoothstep(0.0, 0.25, vMapUv.x) * smoothstep(1.0, 0.75, vMapUv.x);\n  diffuseColor.rgb *= mix(0.55, 1.3, smoothstep(0.1, 0.5, d)) * mix(0.7, 1.0, e); }');
  };
  trail.material.customProgramCacheKey = () => 'bounty-trail-dapple';
  trail.name = 'bounty-trail'; trail.renderOrder = 1; trail.receiveShadow = true; scene.add(trail);
  if (lowSpec) return { bounty: [trail], town: out };
  // 廣場：鏡頭前景兩側苔岩（廣場外緣、花圃之外）
  const I = new Instancer(env);
  for (const [x, y, s] of [[-13.6, 23.2, 1.6], [-13.5, 24.5, 1.0], [12.5, 22.5, 2.2], [10, 25, 1.1], [15, 20.5, 0.9]]) if (!nearSpot(x, y, 1)) I.add('rock_mossy', x, y, r() * 6.28, s);
  out.push(...I.build(scene, null, { shadow: ['rock_mossy'], tag: 'plaza-rock', cell: 1000 }).meshes);
  // 街道：籬笆內側繡球花叢、籬笆上的攀爬玫瑰（合併一次繪製）
  const d = { x: -200 / 297, y: 220 / 297 }, n = { x: d.y, y: -d.x }, doors = [48, 66, 84, 102], k = new Kit();
  const hyd = ['#7f9be8', '#a9b8f0', '#f1f1f6', '#e6a3c6', '#8fa8ee'];
  for (let t = 34; t < 114; t += 3.4) for (const side of [-1, 1]) {
    if (doors.some((u) => Math.abs(u - t) < 3)) continue;
    const off = 10.1 + r() * 0.5, x = d.x * t + n.x * off * side, y = d.y * t + n.y * off * side, h = heightAt(x, y);
    if (r() < 0.55) {
      k.add(G.ico, '#3f6e34', x, h + 0.6, -y, 0, 0, 0, 1.1, 0.8, 1.1);
      const c = hyd[(r() * hyd.length) | 0];
      for (let i = 0; i < 5; i++) { const a = i * 1.26 + r(), rr = 0.5 + r() * 0.35; k.add(G.ico, c, x + Math.cos(a) * rr, h + 1.05 + r() * 0.3, -(y + Math.sin(a) * rr), 0, 0, 0, 0.42 + r() * 0.12); }
    } else {
      // 攀爬玫瑰：沿籬笆一段葉牆＋點點花
      for (let j = 0; j < 4; j++) {
        const u = (j - 1.5) * 0.7, px = x + d.x * u, py = y + d.y * u;
        k.add(G.ico, j % 2 ? '#356a2e' : '#447a36', px, h + 0.7 + r() * 0.5, -py, 0, 0, 0, 0.6, 0.9, 0.4);
        for (let i = 0; i < 3; i++) k.add(G.ico, r() < 0.6 ? '#c8283c' : '#ee88a8', px + (r() - 0.5) * 0.6, h + 0.5 + r() * 1.2, -(py + (r() - 0.5) * 0.5), 0, 0, 0, 0.18 + r() * 0.06);
      }
    }
  }
  // 鏡頭近處左右兩側再補幾叢（街口 t 26–46，貼花帶內緣）
  for (let t = 26; t < 46; t += 2.6) for (const side of [-1, 1]) {
    if (doors.some((u) => Math.abs(u - t) < 3)) continue;
    const off = 7.4 + r() * 0.4, x = d.x * t + n.x * off * side, y = d.y * t + n.y * off * side, h = heightAt(x, y);
    k.add(G.ico, '#3f6e34', x, h + 0.6, -y, 0, 0, 0, 1.0, 0.75, 1.0);
    const c = hyd[(r() * hyd.length) | 0];
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + r(), rr = 0.45 + r() * 0.3; k.add(G.ico, c, x + Math.cos(a) * rr, h + 1.0 + r() * 0.3, -(y + Math.sin(a) * rr), 0, 0, 0, 0.4 + r() * 0.1); }
  }
  const bushes = k.mesh(new T.MeshLambertMaterial({ vertexColors: true, color: '#b4bccb' })); bushes.name = 'street-bushes'; // 目標卡 street R9：籬邊繡球／玫瑰壓暗偏冷（pick.py 確認此網格） bushes.name = 'street-hydrangea-roses'; bushes.castShadow = true; bushes.receiveShadow = true;
  scene.add(bushes); out.push(bushes);
  return { bounty: [trail], town: out };
}
