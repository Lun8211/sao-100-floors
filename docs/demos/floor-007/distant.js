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
//    特里布拉 NW（既有）、山路驛站 NE（既有；Lectio 主城實體在 255,-205）、沃爾普塔 SW（本層補，暫定）。
// eco：只建地面裙邊（少了它會露出霧色底盤），其餘不建。
export function buildDistant(THREE, scene, { eco = false, blockout = null } = {}) {
  // 同源：POI/樹點讀 blockout.json（由 floor-007-plan.svg 匯出），
  // 載入失敗才用內建同值後備，地圖與遠景永遠同一座標。
  const poi = (name, fx, fz) => {
    const hit = blockout?.pois?.find((q) => q.name === name);
    return hit ? [hit.x, hit.z] : [fx, fz];
  };
  const VOLPUTA = poi('沃爾普塔', -255, 205);
  const LECTIO_POS = poi('Lectio', 255, -205);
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
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true, flatShading: true, roughness: 1, fog: false,
    });
    tiers.push({ mat, haze, attr: g.attributes.color, base: Float32Array.from(C) });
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
  function ridge({ rCrest, hBase, hAmp, seedPhase, footHex, crestHex, gapsAt = [], gapFloor = 0 }) {
    const SEG = 176, rows = [ // [半徑偏移, 高度比例, 色彩混合 0=山腳 1=脊線]
      [-58, -0.04, 0], [-30, 0.42, 0.35], [0, 1, 1], [36, 0.48, 0.45], [74, -0.04, 0.08]];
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
      h *= smooth01((0.82 - sa) / 0.5); // 南向海灣開口漸降
      for (const g of gapsAt) {
        const [ga, gf, gw] = Array.isArray(g) ? g : [g, gapFloor, 0.30];
        const d = Math.abs(((a - ga + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        h *= gf + (1 - gf) * smooth01((d - 0.04) / gw);
      }
      const rc = rCrest + 26 * Math.sin(a * 2 + seedPhase) + 12 * Math.sin(a * 3 + seedPhase * 1.9);
      for (const [dr, hf, mix] of rows) {
        const r = rc + dr;
        P.push(ca * r, Math.max(-4, h * hf), sa * r);
        cc.copy(foot).lerp(crest, mix);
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
  // 地面裙邊：主地形外圈多處低於海平面，田野／山腳以外原本露出霧色底盤。
  // 內緣收到 r100 墊在主地形與廣場之下，主地形高於此面處自然蓋過；
  // 高度與舊底盤同為 -0.55，遮蔽範圍不變，只把霧色換成草地色。
  // 讓水兩處：南側海面範圍、山城海岸水域（待山城搬遷後再收）。
  function groundSkirt() {
    const SEG = eco ? 120 : 220, radii = [];
    for (let r = 100; r < 400; r += eco ? 24 : 13) radii.push(r);
    radii.push(400, 440, 486);
    const stops = [[100, 0x9aa86b], [250, 0x8fa468], [360, 0x87a07a], [486, 0x93a894]];
    const dry = new THREE.Color(0xb3ad74), lush = new THREE.Color(0x7d9a5c);
    const next = new THREE.Color(), cc = new THREE.Color();
    const P = [], C = [], idx = [];
    const step = (a, b, v) => smooth01((v - a) / (b - a));
    const groundY = (x, z) => {
      const sea = step(64, 78, z) * (1 - step(205, 225, Math.abs(x)));
      const e = Math.hypot((x - LECTIO_POS[0]) / 92, (z - LECTIO_POS[1]) / 76);
      const inland = x < 192 && z > -172; // 與山城泡沫線的陸側缺口同一條件
      const cove = inland ? 0 : 1 - step(1.3, 1.42, e);
      return -0.55 - 1.05 * sea - 2.65 * cove;
    };
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2;
      for (const r of radii) {
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        let k = 0; while (k < stops.length - 2 && r > stops[k + 1][0]) k++;
        cc.set(stops[k][1]).lerp(next.set(stops[k + 1][1]), (r - stops[k][0]) / (stops[k + 1][0] - stops[k][0]));
        // 低頻色斑：乾草與濕草交錯，不成單色平面（座標決定，無隨機）
        const n = Math.sin(x * 0.031 + Math.sin(z * 0.023) * 2.1) * Math.sin(z * 0.027 + Math.sin(x * 0.019) * 1.7);
        cc.lerp(n > 0 ? dry : lush, Math.abs(n) * 0.5);
        P.push(x, groundY(x, z), z); C.push(cc.r, cc.g, cc.b);
      }
    }
    const R = radii.length;
    for (let i = 0; i < SEG; i++) {
      if (Math.sin(((i + 0.5) / SEG) * Math.PI * 2) > 0.62) continue; // 南向留海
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
  merged([[groundSkirt(), null, M(0, 0, 0)]], 0.24).name = 'ground-skirt';
  if (eco) return finish(); // eco 只留地面，不建遠山／田野／樹

  // 遠山脊 r≈405（剪影級，南面海灣開口）
  // 天空斜切修復（P0）：遠脊原無 Lectio 缺口，r408 脊牆在 Lectio（距原點
  // 327m）視野斜切天空。與近脊同方位深缺口，東北海岸開口、脊線平滑漸降。
  merged([[ridge({ rCrest: 408, hBase: 26, hAmp: 98, seedPhase: 1.7,
    footHex: 0x3d5a6b, crestHex: 0x5f8296,
    gapsAt: [[Math.atan2(-205, 255), 0.05, 0.6]] }), null, M(0, 0, 0)]], 0.26);

  // 近山脊 r≈292（橄欖綠，POI 方位脊線漸降留視線缺口）
  const CITY2 = poi('Lectio', 255, -205); // 萊克西奧主城（東北海岸山城）（實體見 second-city.js，遠景只留脊線缺口）
  const gaps = [poi('迷宮塔', -150, -30), poi('哈林樹宮', -60, -150),
    poi('山路驛站', 128, -118), VOLPUTA].map(([x, z]) => Math.atan2(z, x));
  gaps.push([Math.atan2(CITY2[1], CITY2[0]), 0.02, 0.55]); // Lectio 實體區：脊線深缺口，不穿城
  merged([[ridge({ rCrest: 295, hBase: 15, hAmp: 60, seedPhase: 4.2,
    footHex: 0x2f5238, crestHex: 0x4f7a52, gapsAt: gaps, gapFloor: 0.25 }), null, M(0, 0, 0)]], 0.16);

  // ---- 中景田野 r190–285（色塊級，現行植被/沙色系）----
  const fields = [];
  const fieldCols = [0x8fae6d, 0x7da05f, 0xd9d2bd, 0x6f9a5e, 0xcbb98f];
  for (let i = 0; i < 64; i++) {
    const a = rnd() * Math.PI * 2;
    if (Math.sin(a) > 0.45) continue; // 南面是海
    const r = 195 + rnd() * 90, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const w = 30 + rnd() * 38;
    fields.push([new THREE.BoxGeometry(w, 0.8, w * (0.6 + rnd() * 0.7)),
      fieldCols[(rnd() * fieldCols.length) | 0], M(x, 0.2, z, rnd() * 3)]);
  }
  // 道路續段：既有 backdrop 道路終點往外淡出（不畫硬終點，霾化承接）
  for (const [px, pz] of [poi('迷宮塔', -150, -30), poi('山路驛站', 128, -118),
                          poi('特里布拉', -107, -98), poi('哈林樹宮', -60, -150),
                          poi('沃爾普塔', -255, 205)]) {
    const [x1, z1, x2, z2] = [px * 0.92, pz * 0.92, px * 1.42, pz * 1.42];
    const len = Math.hypot(x2 - x1, z2 - z1);
    fields.push([new THREE.BoxGeometry(6, 0.7, len), 0xe8dcc0,
      M((x1 + x2) / 2, 0.35, (z1 + z2) / 2, Math.atan2(x2 - x1, z2 - z1))]);
  }
  // 城鎮基座接地：沃爾普塔下墊低緩裙盤（Lectio 實體山體自帶嵌坡台地，不再墊剪影裙盤）
  for (const [tx, tz] of [VOLPUTA])
    fields.push([new THREE.CylinderGeometry(54, 62, 1.6, 28), 0xd8cdb0, M(tx, 0.1, tz, 0, 1, 1, 0.82)]);
  merged(fields, 0.22);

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
    if (Math.hypot(x, z) < 185) continue; // 不侵入既有 backdrop 層
    const s = (0.9 + rnd() * 1.2) * (0.7 + ts * 0.5);
    trees.push(M(x, 5.5 * s, z, rnd() * 3, s, s, s));
    trees2.push(M(x + 3.5, 8 * s, z + 2.5, rnd() * 3, s, s, s));
  }
  instanced(new THREE.ConeGeometry(3.4, 11, 6), 0x4d7a52, trees, 0.26);
  instanced(new THREE.ConeGeometry(2.5, 8, 6), 0x5d8a5e, trees2, 0.26);

  // ---- 沃爾普塔 SW（暫定，同地圖灰盒）：白牆＋鈷藍圓頂，同既有村鎮語彙 ----
  const houses = [], domes = [];
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 42;
    const x = VOLPUTA[0] + Math.cos(a) * r, z = VOLPUTA[1] + Math.sin(a) * r * 0.8;
    const s = 0.85 + rnd() * 0.9;
    houses.push(M(x, 3 * s, z, rnd() * 3, s, s, s));
    domes.push(M(x, 6 * s, z, 0, s, s, s));
  }
  // Lectio 已實體化（second-city.js 40 棟），遠景不再疊剪影房屋。
  // ---- 邊界過渡：山腳碎石/灌木帶＋擋土石牆＋林緣陰影帶 ----
  // 城市地面不硬切山體：近山脊內坡腳（r≈232–262）碎石與灌木漸密，
  // 北側坡腳加擋土石牆弧段（POI 道路方位留口），哈林林緣鋪陰影帶
  // 並以灌木漸密收邊，樹不貼城鎮建築牆。
  const scree = [], shrubs = [], wall = [];
  for (let i = 0; i < 520; i++) {
    const a = rnd() * Math.PI * 2;
    if (Math.sin(a) > 0.45) continue;
    if (gaps.some((g) => Math.abs(((a - g + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.07)) continue;
    const r = 232 + rnd() * 34, x = Math.cos(a) * r, z = Math.sin(a) * r;
    const s = 0.7 + rnd() * 1.5;
    (rnd() < 0.55 ? scree : shrubs).push(M(x, 1.1 * s, z, rnd() * 3, s, s * 0.72, s));
  }
  for (let i = 0; i < 260; i++) { // 林緣灌木：哈林中心 (-95,-225) 外圈漸疏
    const a = rnd() * Math.PI * 2, r = 78 + rnd() * 42;
    const x = -95 + Math.cos(a) * r, z = -225 + Math.sin(a) * r * 0.78;
    if (Math.hypot(x, z) < 185) continue;
    const s = 0.8 + rnd() * 1.3;
    shrubs.push(M(x, 1.2 * s, z, rnd() * 3, s, s * 0.8, s));
  }
  for (let a = Math.PI * 1.08; a < Math.PI * 1.92; a += 0.045) { // 北側擋土牆弧段
    if (gaps.some((g) => Math.abs(((a - g + Math.PI * 3) % (Math.PI * 2)) - Math.PI) < 0.09)) continue;
    if (rnd() < 0.22) continue; // 牆段錯落，不連成一圈硬邊
    const r = 226 + rnd() * 7;
    wall.push([new THREE.BoxGeometry(11, 2.6 + rnd() * 1.6, 2.2), 0xcabfa4,
      M(Math.cos(a) * r, 1.0, Math.sin(a) * r, -a + Math.PI / 2)]);
  }
  // 林下陰影帶：林緣地面壓暗一圈，樹冠與田野之間有過渡
  wall.push([new THREE.CylinderGeometry(104, 112, 0.5, 36), 0x5f7a52, M(-95, 0.05, -225, 0, 1, 1, 0.78)]);
  merged(wall, 0.26);
  instanced(new THREE.ConeGeometry(2.6, 2.6, 6), 0x9a8f7d, scree, 0.28);
  instanced(new THREE.SphereGeometry(2.4, 7, 5), 0x5d8a5e, shrubs, 0.28);

  instanced(new THREE.BoxGeometry(8, 6, 7), 0xf6f1e2, houses, 0.34);
  instanced(new THREE.SphereGeometry(3.6, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    0x2456a6, domes, 0.34);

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
