// 外圈遠景融合層：與現行第七層低模場景融合，POI/樹點讀 blockout.json 與地圖同源。
// 融合原則（見 sao-distant/report-v2-20261219.md）：
// 1. 色票只用現行場景色：白牆 0xf6f1e2／鈷藍 0x2456a6／石 0xd9d2bd／
//    植被 0x6f9a5e・0x4d8b57／陶土 0xb75d43，不引入新色相。
// 2. 霧：現行 Fog(150→420) 會把 r>300 全部吃掉（terrain 既有遠山環
//    r285–450 因此幾乎不可見）。本層 fog:false，改以材質色階手動霾化：
//    田野 22%→裙邊 24%→近山脊 16%→遠山脊 26%（山脊霾化下修保對比） 漸進，並由 applySkyTime 同步霧色，
//    黃金時刻/夜晚自動跟色，不另做一套色階。
// 3. 尺度衰減：r113 可玩 → r120–200 既有 backdrop 村鎮（細節級）→
//    r190–290 田野/森林（色塊級）→ r260–320 近山脊 → r380–460 遠山脊
//    （剪影級）。越遠越少細節、越大色塊、越淡。
// 4. 邊界：道路往 POI 延伸但在霾中淡出、不畫硬終點；遠景只給方位感，
//    與邊界提示「前面的區域，以後再來探索吧」同一敘事。
// 5. POI 方位與 900m 地圖一致：哈林森林 NW、迷宮塔 W（既有）、
//    特里布拉 NW（既有）、東側為可走的東部平原（驛站、萊克西奧、港區山城，見 east-plain.js）。沃爾普塔就是主城本身，西南不另立遠景鎮。
// eco：只建地面裙邊（少了它會露出霧色底盤），其餘不建。
import { shoreDistance, PLAIN } from './east-plain.js';
import { site } from './map-sites.js';
import { addGroundDetail } from './ground-detail.js';
import { groundTint } from './ground-tint.js';

const SPRING_A = Math.atan2(site('spring').z, site('spring').x) + Math.PI * 2; // 水口方位
const PLAIN_EDGE = 22; // 平原面片往內多少公尺後，裙邊完全讓位
export function buildDistant(THREE, scene, { eco = false, ridges = !eco, blockout = null, heightAt = () => -.55 } = {}) {
  // 可走平原與海面不放遠景物件；其餘物件的 y 都從真實地面算起
  const onPlain = (x, z, pad = 0) => x > PLAIN.x0 - pad && x < PLAIN.x1 + pad && z > PLAIN.z0 - pad;
  const openLand = (x, z) => !onPlain(x, z, 8) && shoreDistance(x, z) > 8;
  const gy = (x, z) => Math.max(-.4, heightAt(x, z));
  // 同源：POI/樹點讀 blockout.json（由 floor-007-plan.svg 匯出），
  // 載入失敗才用內建同值後備，地圖與遠景永遠同一座標。
  const poi = (name, fx, fz) => {
    const hit = blockout?.pois?.find((q) => q.name === name);
    return hit ? [hit.x, hit.z] : [fx, fz];
  };
  const group = new THREE.Group(); group.name = 'distant';
  const tiers = []; // { mat, haze } 供天空時間同步霾色
  const stats = { calls: 0, tris: 0 };
  if (new URLSearchParams(location.search).has('nodistant')) {
    return { group, stats, setHaze() {} };
  }
  scene.add(group);
  let seed = 20261219;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const M = (x, y, z, ry = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
    new THREE.Vector3(sx, sy, sz));
  // 合併幾何（頂點色）成單一 mesh；haze = 混霧色比例（材質色乘算近似）
  function merged(parts, haze) {
    const P = [], N = [], C = [], col = new THREE.Color();
    for (const [geo, hex, m] of parts) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      g.applyMatrix4(m);
      const p = g.attributes.position, n = g.attributes.normal;
      const gc = hex === null ? g.attributes.color : null;
      if (!gc) col.set(hex);
      for (let i = 0; i < p.count; i++) {
        P.push(p.getX(i), p.getY(i), p.getZ(i));
        N.push(n.getX(i), n.getY(i), n.getZ(i));
        if (gc) C.push(gc.getX(i), gc.getY(i), gc.getZ(i));
        else C.push(col.r, col.g, col.b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const ground = haze === null; // 貼地色塊：和裙邊同一種材質與霧，不另外混霾色，邊緣才接得起來
    const mat = ground ? addGroundDetail(THREE, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96 }))
      : new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, fog: false });
    if (!ground) tiers.push({ mat, haze, attr: g.attributes.color, base: Float32Array.from(C) });
    const mesh = new THREE.Mesh(g, mat);
    mesh.castShadow = mesh.receiveShadow = false;
    group.add(mesh);
    stats.calls++; stats.tris += P.length / 9;
    return mesh;
  }
  const instanced = (geo, hex, spots, haze) => {
    const mat = new THREE.MeshStandardMaterial({
      color: hex, flatShading: true, roughness: 1, fog: false,
    });
    tiers.push({ mat, haze, base: new THREE.Color(hex) });
    const im = new THREE.InstancedMesh(geo, mat, spots.length);
    spots.forEach((s, i) => im.setMatrixAt(i, s));
    im.castShadow = im.receiveShadow = false;
    group.add(im);
    const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    stats.calls++; stats.tris += tris * spots.length;
    return im;
  };

  // ---- 山脊實體環帶：連續脊線幾何取代單顆壓扁錐體 ----
  // 舊版 5 邊錐體逐顆隨機高度/旋轉疊放，天際線是斷開的平面三角片、
  // 錐體間露出背景。改為一條閉合環帶：內坡→脊線→外坡五排頂點，
  // 脊高以低頻正弦剖面連續變化，南向海灣與 POI 缺口以平滑係數
  // 漸降收尾（不硬切），頂點色由山腳植被色漸層到脊線石色。
  const smooth01 = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  function ridge({ rCrest, hBase, hAmp, seedPhase, footHex, crestHex, gapsAt = [], gapFloor = 0, east = 0 }) {
    const SEG = 300, rows = [ // [半徑偏移, 高度比例, 色彩混合 0=山腳 1=脊線]
      [-58, -0.04, 0], [-44, 0.16, 0.12], [-29, 0.40, 0.34], [-14, 0.70, 0.66], [0, 1, 1], [36, 0.48, 0.45], [74, -0.04, 0.08]];
    const saw = (t) => 1 - Math.abs(2 * (t - Math.floor(t)) - 1); // 稜脊波：尖峰、V 形谷
    const P = [], C = [], idx = [];
    const foot = new THREE.Color(footHex), crest = new THREE.Color(crestHex), cc = new THREE.Color();
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      // 連續脊高剖面：三個低頻正弦疊加，相鄰段高度差有界
      // 山塊間距：只用 2–3 個低頻波，pow 拉寬鞍部低谷，
      // 山體大小錯落、峰與峰之間留天空，不排密齒。
      const massif = Math.min(1, Math.max(0, 0.5 + 0.34 * Math.sin(a * 2 + seedPhase)
        + 0.20 * Math.sin(a * 3 + seedPhase * 2.1) + 0.08 * Math.sin(a * 5 + seedPhase * 4.3)));
      let h = hBase + hAmp * Math.pow(massif, 1.7);
      for (const g of gapsAt) {
        const [ga, gf, gw] = Array.isArray(g) ? g : [g, gapFloor, 0.30];
        const d = Math.abs(((a - ga + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        h *= gf + (1 - gf) * smooth01((d - 0.04) / gw);
      }
      let rc = rCrest + 26 * Math.sin(a * 2 + seedPhase) + 12 * Math.sin(a * 3 + seedPhase * 1.9);
      if (east) rc = Math.max(rc, (east + 74) * smooth01((ca - .3) / .35)); // 東面山牆退到平原之外
      if (east) { const da = Math.abs(((a - SPRING_A + Math.PI * 3) % (Math.PI * 2)) - Math.PI); rc = Math.max(rc, 540 * smooth01((.62 - da) / .22)); } // 水口岩壁前後讓開
      const rx = ca * rc, rz = sa * rc;
      h *= smooth01((shoreDistance(rx, rz) + 10) / 70); // 山只長在陸上，向海漸降
      if (!east) h *= 1 - smooth01((Math.min(rx - PLAIN.x0 + 70, rz - PLAIN.z0 + 46)) / 60); // 近山脊不壓到東部平原
      const peak = .70 + .34 * saw(a * 5.3 + seedPhase) * saw(a * 2.1 + seedPhase * .7) + .16 * saw(a * 13.7 + seedPhase * 3);
      for (const [dr, hf, mix] of rows) {
        const spur = saw(a * 17.3 + seedPhase * 2 + dr * .004), r = rc + dr * (.8 + .42 * spur); // 山腳支稜與溪谷交替
        P.push(ca * r, h < .6 ? -12 : Math.max(-4, h * hf * (hf > .05 && hf < .99 ? peak * (.78 + .4 * spur) : peak)), sa * r);
        cc.copy(foot).lerp(crest, mix).multiplyScalar(.88 + .2 * spur);
        C.push(cc.r, cc.g, cc.b);
      }
    }
    for (let i = 0; i < SEG; i++) for (let j = 0; j < rows.length - 1; j++) {
      const a0 = i * rows.length + j, b0 = a0 + rows.length;
      idx.push(a0, b0, a0 + 1, b0, b0 + 1, a0 + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  // 地面裙邊：可走面片之外的遠方陸地與海床，高度讀 world-height 同一個函式；
  // 被主島、平原面片蓋住的範圍沉到下面，不再有第二個「大概在 -0.55」的地面。
  function groundSkirt() {
    const SEG = eco ? 120 : 220, radii = [];
    for (let r = 118; r < 400; r += eco ? 20 : 12) radii.push(r);
    radii.push(400, 430, 470, 520, 580);
    const cc = new THREE.Color(), far = new THREE.Color(0x93a894), tint = groundTint(THREE);
    const P = [], C = [], idx = [];
    const groundY = (x, z) => {
      const main = 176 - Math.max(Math.abs(x), Math.abs(z)), plain = Math.min(x - PLAIN.x0, PLAIN.x1 - x, z - PLAIN.z0, PLAIN.z1 - z);
      return heightAt(x, z) - .35 - 14 * smooth01((Math.max(main, plain) - PLAIN_EDGE) / 20);
    };
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      for (const r of radii) {
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const y = groundY(x, z); tint(cc, x, z, y).lerp(far, .55 * smooth01((r - 300) / 180)); // 近處與平原同色，遠處退成霾色
        P.push(x, y, z); C.push(cc.r, cc.g, cc.b);
      }
    }
    const R = radii.length;
    for (let i = 0; i < SEG; i++) {
      for (let j = 0; j < R - 1; j++) {
        const p = i * R + j, q = p + R;
        idx.push(p, q, p + 1, q, q + 1, p + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  {
    const skirt = new THREE.Mesh(groundSkirt(), addGroundDetail(THREE, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .96 })));
    skirt.receiveShadow = true; skirt.name = 'ground-skirt'; group.add(skirt); stats.calls++; stats.tris += skirt.geometry.index.count / 3;
  }
  if (eco && !ridges) return finish(); // eco 只留地面，不建遠山／田野／樹

  // 遠山脊 r≈405（剪影級）：東面退到平原之外當作本層外牆，向海漸降，不再切過平原與山城
  merged([[ridge({ rCrest: 408, hBase: 22, hAmp: 74, seedPhase: 1.7, east: 520,
    footHex: 0x7d9180, crestHex: 0xc9ccc4 }), null, M(0, 0, 0)]], 0.46);

  // 近山脊 r≈292（坡腳橄欖綠、脊線白石灰岩）：只留在北、西兩面，POI 方位留視線缺口
  const gaps = [poi('迷宮塔', -150, -30), poi('哈林樹宮', -60, -150)].map(([x, z]) => Math.atan2(z, x));
  merged([[ridge({ rCrest: 295, hBase: 15, hAmp: 60, seedPhase: 4.2,
    footHex: 0x5d7a50, crestHex: 0xbdb9a4, gapsAt: gaps, gapFloor: 0.25 }), null, M(0, 0, 0)]], 0.16);

  // 貼地色塊：逐點讀地面高度、邊緣漸融回底色（原為整塊平板，斜坡上會懸空露出板邊）
  const patchTint = groundTint(THREE), patchFar = new THREE.Color(0x93a894);
  function patch(w, d, hex, x, z, ry, { round = false, lift = .22, step = 6 } = {}) {
    const nx = Math.max(2, Math.ceil(w / step)), nz = Math.max(2, Math.ceil(d / step)), co = Math.cos(ry), si = Math.sin(ry);
    const P = [], C = [], idx = [], c = new THREE.Color(), under = new THREE.Color();
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      let u = i / nx * 2 - 1, v = j / nz * 2 - 1;
      if (round) { const a = u * Math.sqrt(1 - v * v / 2), b = v * Math.sqrt(1 - u * u / 2); u = a; v = b; }
      const px = x + (u * w * co + v * d * si) / 2, pz = z + (v * d * co - u * w * si) / 2, y = gy(px, pz);
      const rim = round ? Math.hypot(u, v) : Math.max(Math.abs(u), Math.abs(v));
      patchTint(under, px, pz, y).lerp(patchFar, .55 * smooth01((Math.hypot(px, pz) - 300) / 180)); c.set(hex).lerp(under, smooth01((rim - .7) / .3));
      P.push(px, y + lift - (rim > .99 ? .5 : 0), pz); C.push(c.r, c.g, c.b);
      if (i < nx && j < nz) { const q = j * (nx + 1) + i; idx.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return [g, null, M(0, 0, 0)];
  }

  // ---- 中景田野 r190–285（色塊級，現行植被/沙色系）----
  const fields = [];
  const fieldCols = [0x8fae6d, 0x7da05f, 0xd9d2bd, 0x6f9a5e, 0xcbb98f];
  for (let i = 0; i < 64; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 195 + rnd() * 90, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const w = 30 + rnd() * 38;
    const d = w * (0.6 + rnd() * 0.7), hex = fieldCols[(rnd() * fieldCols.length) | 0], ry = rnd() * 3;
    if (!eco && openLand(x, z) && openLand(x + w * .5, z) && openLand(x, z + d * .5)) fields.push(patch(w, d, hex, x, z, ry));
  }
  // 道路續段：既有 backdrop 道路終點往外淡出（不畫硬終點，霾化承接）
  for (const [px, pz] of [poi('迷宮塔', -150, -30), poi('特里布拉', -107, -98), poi('哈林樹宮', -60, -150)]) {
    const [x1, z1, x2, z2] = [px * 0.92, pz * 0.92, px * 1.42, pz * 1.42];
    const len = Math.hypot(x2 - x1, z2 - z1);
    if (!eco) fields.push(patch(7, len, 0xe8dcc0, (x1 + x2) / 2, (z1 + z2) / 2, Math.atan2(x2 - x1, z2 - z1), { lift: .4 }));
  }

  // ---- 哈林森林 NW：樹宮（-60,-150）後方林帶延伸 ----
  const trees = [], trees2 = [];
  // 樹點同源：blockout.trees 取哈林 NW 象限（z<-140），每點種子抖動成簇；
  // 無 blockout 時退回程序化林帶（同中心同密度）。
  const spots = [];
  const srcTrees = (blockout?.trees || []).filter(([x, z]) => z < -140 && x < 20);
  if (srcTrees.length) {
    for (const [tx, tz, ts] of srcTrees)
      for (let k = 0; k < 4; k++)
        spots.push([tx + (rnd() - 0.5) * 22, tz + (rnd() - 0.5) * 22, ts]);
  } else {
    for (let i = 0; i < 380; i++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 95;
      spots.push([-95 + Math.cos(a) * r, -225 + Math.sin(a) * r * 0.78, 1]);
    }
  }
  for (const [x, z, ts] of spots) {
    if (Math.hypot(x, z) < 185 || !openLand(x, z)) continue; // 不侵入既有 backdrop 層與可走平原
    const s = (0.9 + rnd() * 1.2) * (0.7 + ts * 0.5);
    trees.push(M(x, gy(x, z) + 5.5 * s, z, rnd() * 3, s, s, s));
    trees2.push(M(x + 3.5, gy(x, z) + 8 * s, z + 2.5, rnd() * 3, s, s, s));
  }
  instanced(new THREE.ConeGeometry(3.4, 11, 6), 0x4d7a52, trees, 0.26);
  instanced(new THREE.ConeGeometry(2.5, 8, 6), 0x5d8a5e, trees2, 0.26);
  if (eco) return finish(); // 手機幾何檔到此為止：地面、兩道山脊、樹宮後方林帶；田野色塊與碎石灌木帶不建

  // ---- 邊界過渡：山腳碎石/灌木帶＋擋土石牆＋林緣陰影帶 ----
  // 城市地面不硬切山體：近山脊內坡腳（r≈232–262）碎石與灌木漸密，
  // 北側坡腳加擋土石牆弧段（POI 道路方位留口），哈林林緣鋪陰影帶
  // 並以灌木漸密收邊，樹不貼城鎮建築牆。
  const scree = [], shrubs = [], wall = [];
  for (let i = 0; i < 520; i++) {
    const a = rnd() * Math.PI * 2;
    if (gaps.some((g) => Math.abs(((a - g + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.07)) continue;
    const r = 232 + rnd() * 34, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const s = 0.7 + rnd() * 1.5;
    const list = rnd() < 0.55 ? scree : shrubs, ry = rnd() * 3;
    if (openLand(x, z)) list.push(M(x, gy(x, z) + 1.1 * s, z, ry, s, s * 0.72, s));
  }
  for (let i = 0; i < 260; i++) { // 林緣灌木：哈林中心 (-95,-225) 外圈漸疏
    const a = rnd() * Math.PI * 2, r = 78 + rnd() * 42;
    const x = -95 + Math.cos(a) * r, z = -225 + Math.sin(a) * r * 0.78;
    if (Math.hypot(x, z) < 185 || !openLand(x, z)) continue;
    const s = 0.8 + rnd() * 1.3;
    shrubs.push(M(x, gy(x, z) + 1.2 * s, z, rnd() * 3, s, s * 0.8, s));
  }
  for (let a = Math.PI * 1.08; a < Math.PI * 1.92; a += 0.045) { // 北側擋土牆弧段
    if (gaps.some((g) => Math.abs(((a - g + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.09)) continue;
    if (rnd() < 0.22) continue; // 牆段錯落，不連成一圈硬邊
    const r = 226 + rnd() * 7, h = 2.6 + rnd() * 1.6, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (openLand(x, z)) wall.push([new THREE.BoxGeometry(11, h, 2.2), 0xcabfa4, M(x, gy(x, z) + 1.0, z, -a + Math.PI / 2)]);
  }
  // 林下陰影帶：林緣地面壓暗一圈，樹冠與田野之間有過渡
  fields.push(patch(224, 175, 0x5f7a52, -95, -225, 0, { round: true, lift: .3, step: 9 }));
  merged(fields, null).name = 'ground-patches'; merged(wall, 0.26);
  instanced(new THREE.ConeGeometry(2.6, 2.6, 6), 0x9a8f7d, scree, 0.28);
  instanced(new THREE.SphereGeometry(2.4, 7, 5), 0x5d8a5e, shrubs, 0.28);

  return finish();

  function finish() {
  group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });

  // 天空時間同步：霧色混入各層材質（乘算近似霾化，夜晚自動壓暗偏藍）
  const tmp = new THREE.Color();
  function setHaze(fogColor) {
    for (const t of tiers) {
      if (t.attr) { // 頂點色真混合向霧色（乘算只壓暗、色相不退）
        const a = t.attr.array, b = t.base;
        for (let i = 0; i < a.length; i += 3) {
          tmp.setRGB(b[i], b[i + 1], b[i + 2]).lerp(fogColor, t.haze);
          a[i] = tmp.r; a[i + 1] = tmp.g; a[i + 2] = tmp.b;
        }
        t.attr.needsUpdate = true;
      } else if (t.base) t.mat.color.copy(t.base).lerp(fogColor, t.haze);
    }
  }
  setHaze(scene.fog ? scene.fog.color : new THREE.Color(0xc4e2ea));
  return { group, stats, setHaze };
  }
}
