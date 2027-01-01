import { Front } from './front.js';
import { T, thrift, box } from './kit.js';
import { MOST, shadowOf, extent, heap } from './screen.js';
import { select, veiled } from './district-view.js';
import { sparse, ladder, laddered } from './sparse.js';
import { proxies } from './proxy.js';

// 全場固定擺設的繪製總管。搭建時每棟樓、每個攤位各自成批，直接畫要上千道指令。
// 這裡把同形狀、同材質的實例集中到共用的池子裡，逐個檢查後只放進看得到的，一次畫完。
// 原來的批次保留完整資料供間接光取樣，自己不再上畫面。走到哪裡都是同一套規則。
// 陰影用另一組只分形狀的池子，畫到哪一圈就換上那一圈照得到的名單。
const TURN = Math.cos((6 * Math.PI) / 180),
  STRIDE = 1.5,
  PIXELS = 0.3,
  // 分攤清點時每幀最多用幾毫秒。
  SLICE = 3.5,
  EARLY = 0.6,
  // 多一次繪製大約等於多算這麼多頂點。
  CALL = 6000;

// 街坊或小動物換過網格時加一，下一幀重新挑選。
// veil 標出已換成近景店面的路段，遠景門面在那一段讓位。
// detail 只代表腳邊街區換了遠近版本，陰影可以分幾幀補畫。busy 表示還有擺設等著搭建。
// frame 每畫一次加一，同一幀裡的主畫面和陰影共用一份清點結果。
export const scenery = { revision: 0, detail: 0, frame: 0, busy: false, veil: null };
const IDENTITY = new T.Matrix4();
// 建築群只有平移和繞豎軸的轉動時，記下位置與轉角，磚縫木紋仍按原來的方向排。
// 沒帶這項資料的網格，著色器讀到的預設值是 (0,0,0,1)，正好代表原地不轉。
function frameOf(matrix) {
  const e = matrix.elements;
  const upright = Math.abs(e[5] - 1) < 1e-5 && Math.abs(e[1]) + Math.abs(e[4]) + Math.abs(e[6]) + Math.abs(e[9]) < 1e-5;
  if (!upright || Math.abs(Math.hypot(e[0], e[2]) - 1) > 1e-5 || e[0] * e[10] - e[8] * e[2] < 0) return null;
  return [e[12], e[13], e[14], 1 + Math.atan2(e[8], e[0])];
}
export function instanceCulling(scene, precise = false) {
  const books = new WeakMap(),
    pools = new Map(),
    shadePools = new Map(),
    shells = new Map(),
    root = new T.Group();
  root.name = 'floor43_pools';
  // 池內矩陣由 write 和 poolFor 直接設定，不用每幀遍歷數千個靜態節點。
  root.matrixAutoUpdate = root.matrixWorldAutoUpdate = false;
  root.updateMatrixWorld = () => {};
  scene.add(root);
  const eye = new T.PerspectiveCamera(),
    view = new T.Frustum(),
    vp = new T.Matrix4(),
    m = new T.Matrix4(),
    ball = new T.Sphere();
  const at = new T.Vector3(1e9, 0, 0),
    way = new T.Vector3(),
    apex = new T.Vector3(),
    axis = new T.Vector3(),
    look = new T.Vector3();
  let lens = '',
    revision = '',
    pace = 0,
    calls = 0,
    STEP = STRIDE,
    serial = 0,
    round = 0;
  const sides = new Float64Array(24);

  // 每一堆的外框和其中最大的半徑。
  function heapsOf(s, hull, big) {
    const { order, cells } = heap(s);
    if (cells.length < 2) return { order, cells: [{ from: 0, to: s.length / 4, box: hull, big }] };
    return {
      order,
      cells: cells.map(([from, to]) => {
        const part = new Float32Array((to - from) * 4);
        let most = 0;
        for (let j = from; j < to; j++) {
          for (let k = 0; k < 4; k++) part[(j - from) * 4 + k] = s[order[j] * 4 + k];
          most = Math.max(most, s[order[j] * 4 + 3]);
        }
        return { from, to, box: hullOf(part), big: most };
      }),
    };
  }
  function hullOf(s) {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < s.length; i += 4)
      for (let k = 0; k < 3; k++) {
        lo[k] = Math.min(lo[k], s[i + k] - s[i + 3]);
        hi[k] = Math.max(hi[k], s[i + k] + s[i + 3]);
      }
    return new T.Box3(new T.Vector3(...lo), new T.Vector3(...hi));
  }
  // 頂點資料相同就是同一個形狀，各批的外殼不同沒有關係。
  const ids = new WeakMap();
  const idOf = (o) => ids.get(o) ?? (ids.set(o, ++serial), serial);
  const shapeOf = (geo) => idOf(geo.attributes.position) + '.' + (geo.index ? idOf(geo.index) : 0);

  // 大塊的實心方塊記下來，走在街上時拿來擋視線。至少五公尺寬、四公尺高。
  function wallsOf(geo, material, world, total) {
    if (geo.attributes.position !== box.attributes.position || material.transparent || material.alphaTest > 0 || material.depthWrite === false) return null;
    const list = [];
    for (let i = 0, k = 0; i < total; i++, k += 16) {
      const [u, v, w] = [0, 4, 8].map((j) => Math.hypot(world[k + j], world[k + j + 1], world[k + j + 2])),
        broad = Math.max(u, w);
      if (v >= 4 && broad >= 5) list.push(i, v * broad);
    }
    return list.length ? { list, top: list.reduce((most, v, i) => (i % 2 && v > most ? v : most), 0) } : null;
  }
  // 這一趟用來擋視線的牆。真正會畫出來的才算數。
  function pickWalls() {
    const best = [],
      from = [at.x, at.y, at.z];
    for (const mesh of roster()) {
      const b = books.get(mesh);
      if (!b?.walls || mesh.userData.lively === true || mesh.material.visible === false || b.walls.top < 0.02 * b.hull.distanceToPoint(at) ** 2 || !touches(b.hull, 0)) continue;
      const { list } = b.walls,
        { absent, facade, span } = mesh.userData;
      for (let n = 0; n < list.length; n += 2) {
        const i = list[n],
          k = i * 4,
          x = b.spheres[k],
          y = b.spheres[k + 1],
          z = b.spheres[k + 2],
          worth = extent(list[n + 1], x, y, z, from);
        if (worth < 0.02 || (best.length === MOST && worth <= best[MOST - 1][0])) continue;
        if (absent?.[i] || !within(x, y, z, b.spheres[k + 3]) || (facade && veiled(x, z, facade, scenery.veil))) continue;
        const off = Math.sqrt((x - at.x) ** 2 + (y - at.y) ** 2 + (z - at.z) ** 2);
        if (span && (off + STEP > (span.near ?? Infinity) || off - STEP <= (span.far ?? 0))) continue;
        best.push([worth, b.world.subarray(i * 16, i * 16 + 16)]);
        best.sort((p, q) => q[0] - p[0]);
        best.length = Math.min(MOST, best.length);
      }
    }
    return best.map(([, m]) => shadowOf(m, from, STEP)).filter(Boolean);
  }
  function book(mesh) {
    if (books.has(mesh)) return books.get(mesh);
    const { geometry: geo, material } = mesh,
      { matrix, color } = mesh.userData.whole ?? { matrix: mesh.instanceMatrix.array, color: mesh.instanceColor?.array };
    // 大樹、岩壁的深度預繪與顏色共用同一批可見實例。動態物件仍自行管理。
    const layered = mesh.children.length === 1 && mesh.children[0] instanceof Front && material.userData?.local;
    const usable =
      !mesh.userData.live && mesh.frustumCulled && !mesh.morphTexture && !geo.isInstancedBufferGeometry && !Array.isArray(material) && (!mesh.children.length || layered);
    if (!usable) {
      books.set(mesh, null);
      return null;
    }
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    mesh.updateWorldMatrix(true, false);
    const total = mesh.userData.whole ? matrix.length / 16 : mesh.count,
      spheres = new Float32Array(total * 4),
      world = new Float32Array(total * 16),
      // 每個實例第二長的半邊，也就是截面有多粗。
      girth = new Float32Array(total);
    if (!geo.boundingBox) geo.computeBoundingBox();
    const half = geo.boundingBox.getSize(new T.Vector3()).toArray(),
      centered = geo.boundingBox.getCenter(new T.Vector3()).equals(geo.boundingSphere.center);
    for (let i = 0; i < total; i++) {
      m.fromArray(matrix, i * 16).premultiply(mesh.matrixWorld).toArray(world, i * 16);
      ball.copy(geo.boundingSphere).applyMatrix4(m);
      spheres[i * 4] = ball.center.x;
      spheres[i * 4 + 1] = ball.center.y;
      spheres[i * 4 + 2] = ball.center.z;
      const e = m.elements,
        [u, v, w] = [0, 4, 8].map((k, n) => (half[n] / 2) * Math.hypot(e[k], e[k + 1], e[k + 2]));
      // 長柱、屋簷按最長軸放大球體會罩住整條街。用變換後的盒角距離收緊，保留剪切項。
      let radius = ball.radius;
      if (centered) {
        const cross = (i, j) => Math.abs(e[i]*e[j] + e[i+1]*e[j+1] + e[i+2]*e[j+2]);
        const skew = half[0]*half[1]*cross(0,4) + half[0]*half[2]*cross(0,8) + half[1]*half[2]*cross(4,8);
        radius = Math.min(radius, Math.sqrt(u*u + v*v + w*w + 0.5*skew));
      }
      spheres[i * 4 + 3] = radius;
      girth[i] = u + v + w - Math.max(u, v, w) - Math.min(u, v, w);
    }
    const frame = frameOf(mesh.matrixWorld),
      // 透明物要按前後排序。紋理跟著自身座標走又沒有另外處理的材質，也留在原來的座標裡。
      merge = !material.transparent && !material.userData.local && (frame || !material.userData.framed);
    const b = {
      total,
      spheres,
      girth,
      world,
      local: merge ? null : matrix.slice(0, total * 16),
      color: color?.slice(0, total * 3),
      frame,
      id: serial + 1,
      mask: mesh.userData.span?.far ? 1 : mesh.layers.mask,
      hull: hullOf(spheres),
      big: spheres.reduce((most, v, i) => (i % 4 === 3 && v > most ? v : most), 0),
      pool: null,
      levels: [],
      cast: null,
      walls: wallsOf(geo, material, world, total),
    };
    Object.assign(b, heapsOf(spheres, b.hull, b.big));
    // 間接光取樣用寬鬆的外殼先排除遠處的整批。
    mesh.userData.hull = b.hull.clone().expandByScalar(b.big * 2.1 + 0.1);
    // 編號連續排下去，名單只存編號就能比對有沒有變。
    serial += total + 1;
    const key = [
      merge ? '' : mesh.uuid,
      material.uuid,
      !!color,
      mesh.receiveShadow,
      mesh.renderOrder,
      b.mask,
    ].join();
    b.pool = poolFor(shapeOf(geo) + '/' + key, geo, mesh, merge, !!color);
    b.pool.room += total;
    b.key = key;
    grade(b, mesh);
    // 換到池子裡以後，原來的批次不再直接上畫面。
    mesh.layers.mask = 0;
    books.set(mesh, b);
    return b;
  }
  // 遠看時換用的各級形狀。精簡面要花時間算，開場前先不等，之後由 refine 補上。
  const owed = new Map();
  let hurried = true;
  function grade(b, mesh) {
    const { geometry: geo, material } = mesh,
      tinted = b.pool.tinted;
    b.levels = [];
    if (!b.pool.merge) return;
    const plain = thrift.get(geo.attributes.position),
      leafy = plain ? [] : sparse(geo, material),
      wait = hurried && !leafy.length && !plain && !laddered(geo);
    if (wait) {
      const id = shapeOf(geo);
      if (!owed.has(id)) owed.set(id, { geo, meshes: [] });
      owed.get(id).meshes.push(mesh);
    }
    for (const { geo: far, px, thin = false } of leafy.length ? leafy : [...proxies(geo), ...(plain ? [plain] : wait ? [] : ladder(geo))]) {
      const pool = poolFor(shapeOf(far) + '/' + b.key, far, mesh, true, tinted);
      pool.room += b.total;
      b.levels.push({ pool, geo: far, px, thin });
      pool.owners.add(b.pool);
    }
    // 由細到粗排好，數量太少的一級併回較細的一級。
    b.pool.kin = [b.pool, ...b.levels.map((l) => l.pool).reverse()];
  }
  // 開場以後每次補一種形狀，每次幾毫秒。
  async function refine() {
    hurried = false;
    for (const [id, { geo, meshes }] of owed) {
      owed.delete(id);
      ladder(geo);
      for (const mesh of meshes) if (books.get(mesh)) grade(books.get(mesh), mesh);
      await new Promise((next) => setTimeout(next, 24));
    }
    lens = '';
  }
  // 畫一次要算幾個頂點。精簡面只換索引，實際用到的頂點較少，以三角面數為上限。
  const weigh = (geo) => Math.min(geo.attributes.position.count, (geo.index ?? geo.attributes.position).count);
  function poolFor(key, geo, source, merge, tinted) {
    if (pools.has(key)) return pools.get(key);
    const own = new T.BufferGeometry();
    Object.assign(own.attributes, geo.attributes);
    own.index = geo.index;
    own.boundingSphere = geo.boundingSphere;
    const mesh = new T.InstancedMesh(own, source.material, 0);
    mesh.name = source.name;
    mesh.receiveShadow = source.receiveShadow;
    mesh.renderOrder = source.renderOrder;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
    if (!merge) mesh.matrixWorld.copy(source.matrixWorld);
    // 間接光只認原件。
    mesh.userData.live = mesh.userData.lively = true;
    mesh.layers.mask = 0;
    const wide = merge && (source.material.userData.wide || source.geometry.userData.wide) && !source.material.transparent && !source.material.alphaTest;
    if (wide || source.children[0] instanceof Front) {
      const depth = new Front(mesh, wide);
      depth.matrixAutoUpdate = depth.matrixWorldAutoUpdate = false;
      depth.matrixWorld.copy(mesh.matrixWorld);
      mesh.add(depth);
    }
    root.add(mesh);
    const pool = { key, mesh, merge, tinted, framed: merge && !!source.material.userData.framed, room: 0, size: 0, shown: new Int32Array(0), have: 0, list: new Int32Array(64), n: 0, weight: weigh(geo), owners: new Set(), kin: null, order: [], used: 0 };
    pools.set(key, pool);
    return pool;
  }
  // 影子只看外形。不鏤空的東西共用一種材質，同形狀的全部併成一次繪製。
  function castFor(b, mesh, level = b) {
    if (level.cast && !level.cast.gone) return level.cast;
    const { material } = mesh,
      geo = level.geo ?? mesh.geometry,
      cut = material.alphaTest > 0,
      side = material.shadowSide ?? material.side,
      key = shapeOf(geo) + '/' + (mesh.customDepthMaterial?.uuid ?? (cut ? material.uuid : 'side' + side));
    if (!shadePools.has(key)) {
      if (!shells.has(side)) shells.set(side, new T.MeshBasicMaterial({ side }));
      const own = new T.BufferGeometry();
      Object.assign(own.attributes, geo.attributes);
      own.index = geo.index;
      const body = new T.InstancedMesh(own, cut ? material : shells.get(side), 0);
      body.name = 'shade';
      body.customDepthMaterial = mesh.customDepthMaterial;
      body.castShadow = true;
      body.frustumCulled = false;
      body.matrixAutoUpdate = body.matrixWorldAutoUpdate = false;
      body.userData.live = body.userData.lively = true;
      body.layers.mask = 0;
      root.add(body);
      shadePools.set(key, { key, mesh: body, merge: true, tinted: false, framed: false, room: 0, size: 0, shown: new Int32Array(0), have: 0, list: new Int32Array(64), n: 0, weight: weigh(geo), owners: new Set(), kin: null, order: [], used: 0 });
    }
    level.cast = shadePools.get(key);
    level.cast.room += b.total;
    return level.cast;
  }
  function grow(pool, required) {
    // 下一輪清點尚未完成時 pool.n 可能為零。容量必須以本次提交量為準。
    const { mesh } = pool,
      n = Math.max(required, Math.min(pool.room, Math.ceil(required * 1.6) + 8)),
      fresh = (size) => new T.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(T.DynamicDrawUsage);
    mesh.dispose();
    mesh.instanceMatrix = fresh(16);
    if (mesh.children[0] instanceof Front) mesh.children[0].instanceMatrix = mesh.instanceMatrix;
    if (pool.tinted) mesh.instanceColor = fresh(3);
    if (pool.framed) mesh.geometry.setAttribute('frame', fresh(4));
    pool.size = n;
  }
  function write(pool, request = pool) {
    const { mesh, shown, have } = pool;
    const { list, n, order } = request;
    mesh.layers.mask = n ? pool.mask ?? 1 : 0;
    mesh.count = n;
    // 前面沒變的不重寫，只補後半段。
    const same = Math.min(n, have);
    let first = 0;
    while (first < same && list[first] === shown[first]) first++;
    if (n) pool.used = round;
    // 兩張名單輪流用，這一張下次拿來比對。
    request.list = shown;
    pool.shown = list;
    pool.have = n;
    if (first === n) return;
    if (n > pool.size) {
      grow(pool, n);
      first = 0;
    }
    const to = mesh.instanceMatrix.array,
      hue = mesh.instanceColor?.array,
      frame = pool.framed ? mesh.geometry.attributes.frame : null;
    let end = n;
    if (n === have && first > 0)
      while (end > first && list[end - 1] === shown[end - 1]) end--;
    let b = null;
    for (let i = first, slot = 0; i < end; i++) {
      // 名單按批次排列，換批時才查一次。
      while (!b || list[i] < b.id || list[i] >= b.id + b.total) b = order[slot++];
      const from = b.local && !pool.merge ? b.local : b.world,
        j = (list[i] - b.id) * 16;
      for (let k = 0; k < 16; k++) to[i * 16 + k] = from[j + k];
      if (hue) for (let k = 0; k < 3; k++) hue[i * 3 + k] = b.color[(list[i] - b.id) * 3 + k];
      if (frame) for (let k = 0; k < 4; k++) frame.array[i * 4 + k] = b.frame[k];
    }
    for (const attr of [mesh.instanceMatrix, mesh.instanceColor, frame]) {
      if (!attr) continue;
      const begin = Math.min(first * attr.itemSize, attr.updateRanges[0]?.start ?? Infinity);
      const stop = attr.updateRanges.length ? n : end;
      attr.clearUpdateRanges();
      attr.addUpdateRange(begin, stop * attr.itemSize - begin);
      attr.needsUpdate = true;
    }
  }
  // 第一階段跨幀找出附近街區，第二階段只提交這次投影真正涵蓋的實例。
  // 工作名單與已發布名單分開，下一輪清點做到一半也不會拆掉上一幀的擺設。
  const directBatches = [], reflectedBatches = [];
  const lensVolume = new T.Frustum(), clipMatrix = new T.Matrix4(), planes = new Float64Array(40);
  const passes = [false, true].map((mirror) => ({
    origin: new T.Vector3(), planes: new Float64Array(40), valid: false, count: 0, draws: [],
    shift: mirror ? 0.2 : 0.64, turn: mirror ? 0.008 : 0.018,
  }));
  function publish(pool) {
    const packet = pool.packet ??= {
      ids: new Int32Array(0), books: [], total: 0, list: new Int32Array(0), order: [], n: 0,
    };
    [packet.ids, pool.list] = [pool.list, packet.ids];
    [packet.books, pool.order] = [pool.order, packet.books];
    packet.total = pool.n;
    packet.fixed = pool.fixed ?? 0;
    packet.edge = pool.edge ?? 0;
    if (pool.n) {
      pool.used = round;
      (pool.mask === 4 ? reflectedBatches : directBatches).push(pool);
    } else {
      pool.mesh.layers.mask = 0;
      pool.mesh.count = 0;
    }
  }
  function project(camera, reflected = false, portal = null) {
    const batches = reflected ? reflectedBatches : directBatches;
    const pass = passes[+reflected], { origin, shift, turn } = pass;
    if (!batches.length) {
      pass.draws.length = 0;
      return;
    }
    lensVolume.setFromProjectionMatrix(clipMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // 在上次鏡頭原點量平面位移，法線差乘距離是其餘位置的最大偏差。
    // 六個面都在餘量內才沿用名單，裁切後的倒影相機與轉身、縮放一樣處理。
    const count = 6 + (portal?.length ?? 0);
    let reuse = pass.valid && count === pass.count;
    for (let i = 0; i < count; i++) {
      const plane = i < 6 ? lensVolume.planes[i] : portal[i-6];
      plane.normal.toArray(planes, i * 4);
      planes[i * 4 + 3] = plane.constant;
      if (reuse) {
        const j = i * 4, prev = pass.planes;
        const dx = planes[j] - prev[j], dy = planes[j+1] - prev[j+1], dz = planes[j+2] - prev[j+2];
        reuse = dx*dx + dy*dy + dz*dz <= turn*turn &&
          Math.abs(dx*origin.x + dy*origin.y + dz*origin.z + plane.constant - prev[j+3]) <= shift;
      }
    }
    if (reuse) return;
    pass.count = count;
    pass.draws.length = 0;
    pass.valid = true;
    pass.planes.set(planes);
    origin.setFromMatrixPosition(camera.matrixWorld);
    for (const pool of batches) {
      const p = pool.packet, { order, fixed, edge, ids, books, total } = p;
      if (p.list.length < p.total) p.list = new Int32Array(p.total + 32);
      order.length = 0;
      // 背景已把常駐物件排在最前，轉頭時只重查邊界物件，沿用前段 GPU 資料。
      let slot = Math.max(0, edge-1), b = books[slot], n = fixed;
      if (fixed) {
        p.list.set(ids.subarray(0, fixed));
        for (let j = 0; j < edge; j++) order.push(books[j]);
      }
      item: for (let i = fixed; i < total; i++) {
        const id = ids[i];
        while (id < b.id || id >= b.id + b.total) b = books[++slot];
        const k = (id - b.id) * 4, s = b.spheres;
        const x = s[k], y = s[k+1], z = s[k+2];
        const distance = Math.sqrt((x-origin.x)**2 + (y-origin.y)**2 + (z-origin.z)**2);
        const radius = s[k+3] + 0.05 + shift + turn*distance;
        for (let j = 0; j < count*4; j += 4)
          if (planes[j]*x + planes[j+1]*y + planes[j+2]*z + planes[j+3] < -radius) continue item;
        if (order[order.length - 1] !== b) order.push(b);
        p.list[n++] = id;
      }
      p.n = n;
      write(pool, p);
      if (n) pass.draws.push(pool.mesh);
    }
  }
  // 同一組裡同色的管線併成一個網格。原件留著供間接光取樣。
  function weld() {
    const sets = new Map();
    scene.traverse((o) => {
      if (!o.userData.weld) return;
      const key = o.parent.uuid + o.material.uuid;
      if (!sets.has(key)) sets.set(key, []);
      sets.get(key).push(o);
    });
    for (const list of sets.values()) {
      for (const o of list) o.userData.weld = false;
      if (list.length < 2) continue;
      const names = ['position', 'normal', 'uv'],
        count = list.reduce((n, o) => n + o.geometry.attributes.position.count, 0),
        geo = new T.BufferGeometry(),
        index = [];
      for (const name of names) {
        const size = name === 'uv' ? 2 : 3,
          to = new Float32Array(count * size);
        let at = 0;
        for (const o of list) {
          o.updateMatrix();
          const from = o.geometry.attributes[name].clone();
          if (name === 'position') from.applyMatrix4(o.matrix);
          if (name === 'normal') from.applyNormalMatrix(new T.Matrix3().getNormalMatrix(o.matrix));
          to.set(from.array, at);
          at += from.array.length;
        }
        geo.setAttribute(name, new T.BufferAttribute(to, size));
      }
      let base = 0;
      for (const o of list) {
        for (const i of o.geometry.index.array) index.push(base + i);
        base += o.geometry.attributes.position.count;
      }
      geo.setIndex(index);
      const whole = new T.Mesh(geo, list[0].material);
      whole.castShadow = whole.receiveShadow = whole.userData.lively = whole.userData.privateGeo = true;
      whole.layers.mask = list[0].layers.mask;
      list[0].parent.add(whole);
      for (const o of list) {
        o.layers.mask = 0;
        o.castShadow = false;
      }
    }
  }
  // 看得見的實例批次。一幀清點一次。
  let roll = [],
    counted = -1;
  function roster() {
    if (counted === scenery.frame) return roll;
    counted = scenery.frame;
    roll = [];
    scene.traverseVisible((o) => o.isInstancedMesh && o.parent !== root && roll.push(o));
    return roll;
  }
  const contains = (frustum, { min, max }) =>
    frustum.planes.every(
      ({ normal: n, constant }) =>
        n.x * (n.x > 0 ? min.x : max.x) + n.y * (n.y > 0 ? min.y : max.y) + n.z * (n.z > 0 ? min.z : max.z) + constant >= 0,
    );
  // 六個面攤成一排數字，逐件判斷時不必經過物件。
  const touches = ({ min, max }, pad) => {
    for (let p = 0; p < 24; p += 4) {
      const a = sides[p],
        b = sides[p + 1],
        c = sides[p + 2];
      if (a * (a > 0 ? max.x + pad : min.x - pad) + b * (b > 0 ? max.y + pad : min.y - pad) + c * (c > 0 ? max.z + pad : min.z - pad) + sides[p + 3] < 0) return false;
    }
    return true;
  };
  const within = (x, y, z, r) => {
    for (let p = 0; p < 24; p += 4) if (sides[p] * x + sides[p + 1] * y + sides[p + 2] * z + sides[p + 3] < -r) return false;
    return true;
  };
  const open = (set) => {
    for (const pool of set.values()) {
      pool.n = pool.fixed = pool.edge = 0;
      pool.order.length = 0;
    }
  };
  // 久未使用的池子收掉。街坊重建後，換下來的形狀和材質不再佔記憶體。
  function sweep(set) {
    for (const [key, pool] of set) {
      if (pool.n || round - pool.used < 400) continue;
      const { mesh } = pool,
        { geometry: geo } = mesh;
      root.remove(mesh);
      mesh.dispose();
      // 頂點資料是大家共用的，先拆下來才能丟掉外殼。
      for (const name of Object.keys(geo.attributes)) if (name !== 'frame') delete geo.attributes[name];
      geo.index = null;
      geo.dispose();
      set.delete(key);
      pool.gone = true;
    }
  }
  const enter = (pool, b, id) => {
    const { order } = pool;
    if (order.length === 0 || order[order.length - 1] !== b) order.push(b);
    if (pool.n >= pool.list.length) {
      const wider = new Int32Array(Math.max(64, pool.n * 2));
      wider.set(pool.list);
      pool.list = wider;
    }
    pool.list[pool.n++] = id;
  };
  // 主畫面、倒影和陰影共用相同的輪廓誤差，差別在每個像素涵蓋的世界距離。
  function levelFor(b, i, radius, pixelSize) {
    for (const level of b.levels) {
      if ((level.thin ? b.girth[i] : radius) < pixelSize * level.px) return level;
    }
    return b;
  }
  // 分了級以後，有些級只剩幾件。多畫幾千個面比多一次繪製便宜，就併過去。
  function gather(kin) {
    for (let i = kin.length - 1; i > 0; i--) {
      const from = kin[i];
      if (!from.n || from.owners.size > 1) continue;
      let k = i - 1;
      while (k >= 0 && !kin[k].n) k--;
      if (k < 0 || kin[k].owners.size > 1 || from.n * (kin[k].weight - from.weight) > CALL) continue;
      const to = kin[k], size = to.n + from.n;
      if (size > to.list.length) {
        const grown = new Int32Array(Math.max(size, to.list.length * 2));
        grown.set(to.list);
        to.list = grown;
      }
      to.list.set(from.list.subarray(0, from.n), to.n);
      to.n = size;
      to.order.push(...from.order);
      from.n = 0;
      from.order.length = 0;
    }
  }
  // 街上看得見的擺設有好幾萬件，一口氣清點要十幾毫秒，轉頭時會頓一下。
  // 清點的範圍本來就比畫面寬一圈，所以走到或轉到六成就先開始，每幀做一點，全部數完才一起換上。
  // 轉得太快、來不及分攤，或場景有變動時，仍然當場做完。
  // 靜態幾何只在街區版本改變時重建索引。背景執行緒不持有場景物件。
  let district, worker, ticket = 0, pending = 0, answer, buffer, sent;
  let resident = new Set();
  // 不重傳相鄰街區共用的靜態陣列。缺件遮罩、遠近界線和精細等級隨版本更新。
  function changes(index) {
    if (sent === index) return null;
    const next = new Set();
    const patch = index.map((row) => {
      const { id, absent, facade, near, far, levels } = row;
      next.add(id);
      return resident.has(id) ? { id, absent, facade, near, far, levels } : row;
    });
    resident = next;
    return patch;
  }
  const WAIT = Symbol('wait');
  function disableWorker() {
    worker?.terminate();
    worker = false;
    pending = 0;
    sent = answer = buffer = null;
  }
  function request(index, job) {
    if (worker === false || pending || typeof Worker === 'undefined') return 0;
    try {
      if (!worker) {
        worker = new Worker(new URL('./district-worker.js', import.meta.url), { type: 'module' });
        worker.onerror = worker.onmessageerror = disableWorker;
        worker.onmessage = ({ data }) => {
          if (data.ticket !== pending) return;
          answer = data;
          buffer = data.out;
          pending = 0;
        };
      }
      answer = null;
      pending = ++ticket;
      worker.postMessage({ ticket, index: changes(index), job, buffer }, buffer ? [buffer.buffer] : []);
      buffer = null;
      sent = index;
      return pending;
    } catch {
      disableWorker();
      return 0;
    }
  }
  function compileDistrict(stamp, optic) {
    const rows = [], sources = [];
    for (const mesh of roster()) {
      if ((mesh.userData.lively === true && !mesh.userData.span) || mesh.material.visible === false) continue;
      let b = book(mesh);
      if (!b) continue;
      if (b.pool.gone || b.levels.some((l) => l.pool.gone)) {
        books.delete(mesh);
        mesh.layers.mask = b.mask;
        b = book(mesh);
      }
      b.pool.mask = b.mask & ~4;
      for (const { pool } of b.levels) pool.mask = b.pool.mask;
      const { spheres, hull, order, girth, cells } = b;
      const { span, absent, facade } = mesh.userData;
      rows.push({
        id: b.id, fixed: b.pool.merge, spheres, hull, order, girth, cells, absent, mirror: !!(b.mask & 4),
        near: span?.near ?? Infinity, far: span?.far ?? 0,
        facade: facade && { a: facade.a, side: facade.side },
        levels: b.levels.map(({ px, thin }) => ({ px, thin })),
      });
      sources.push({ mesh, b, levels: b.levels });
    }
    return { stamp, optic, rows, sources };
  }
  function submit(t, i, lod) {
    const { mesh, b, levels } = district.sources[t];
    const index = lod < 0 ? ~lod : lod;
    const shape = index === 0 ? b.pool : levels[index-1].pool;
    if (lod >= 0) return enter(shape, b, b.id+i);
    if (!shape.reflection || shape.reflection.gone) {
      const echo = poolFor('mirror/' + shape.key, shape.mesh.geometry, mesh, shape.merge, shape.tinted);
      echo.mask = 4;
      echo.room = shape.room;
      shape.reflection = echo;
    }
    enter(shape.reflection, b, b.id+i);
  }
  let run = null,
    spare = 0,
    turnSpare = 0;
  const finish = (until) => {
    for (;;) {
      const part = run.next(until);
      if (part.done) break;
      if (part.value === WAIT || performance.now() > until) return;
    }
    run = null;
  };
  // mirrorY 為反射面高度，沒有倒影時傳 null。
  // above 是俯瞰。鏡頭每次移動很遠，容許的誤差隨高度放大。
  function update(camera, height, mirrorY, above = false, region = '') {
    camera.getWorldDirection(look);
    const optic = [camera.fov, camera.aspect, camera.zoom, camera.far, height, mirrorY, above].join();
    calls++;
    const stamp = scenery.revision + '/' + scenery.detail + '/' + region;
    const same = lens === optic && revision === stamp,
      // 離上次清點的位置和方向有多遠。一是清點結果還能用的極限。
      drift = Math.max(at.distanceTo(camera.position) / STEP, Math.acos(Math.min(1, way.dot(look))) / Math.acos(TURN));
    // 新視野已超出正在計算的範圍，直接丟棄中間結果，避免一幀清點兩次。
    if (run && (!same || drift >= 1)) run = null;
    if (run) {
      // 還在用上一份名單，只能再走 spare 這麼遠。
      const calm = at.distanceTo(camera.position) < spare && way.dot(look) > turnSpare;
      finish(calm ? performance.now() + SLICE : Infinity);
      // 舊名單已失效時先完成手上的清點。新名單仍涵蓋目前視野就不必馬上再做一輪。
      if (calm || (same && drift < EARLY)) return;
    } else if (same && drift < EARLY) return;
    const calm = same && drift < 1;
    spare = STEP * (1 - drift);
    turnSpare = Math.cos(Math.acos(TURN) * (1 - drift));
    run = count(camera, height, mirrorY, above, optic, stamp, calm);
    finish(calm ? performance.now() + SLICE : Infinity);
  }
  function* count(camera, height, mirrorY, above, optic, stamp, calm) {
    round++;
    if (!lens) district = null;
    lens = optic;
    if (revision !== stamp) weld();
    revision = stamp;
    // 走得快時放寬容許的位移，不必每幀重新挑選。
    pace = Math.min(1, at.distanceTo(camera.position) / Math.max(1, calls));
    calls = 0;
    at.copy(camera.position);
    way.copy(look);

    STEP = above ? Math.max(STRIDE, at.y * 0.03) : Math.max(STRIDE, Math.min(7, pace * 14));
    const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) / camera.zoom);
    eye.copy(camera, false);
    eye.clearViewOffset();
    eye.zoom = 1;
    eye.fov = Math.min(150, (half * 360) / Math.PI + 16);
    eye.updateProjectionMatrix();
    eye.updateMatrixWorld();
    view.setFromProjectionMatrix(vp.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
    view.planes.forEach(({ normal: n, constant }, i) => sides.set([n.x, n.y, n.z, constant], i * 4));
    // 倒影只出現在圓台上。從水面下的倒影鏡頭看，穿不過圓台的物件不必畫。
    apex.copy(at);
    if (mirrorY !== null) apex.y = 2 * mirrorY - at.y;
    axis.set(0, mirrorY ?? 0, 0).sub(apex);
    const reach = axis.length(),
      wide = reach > 4.6 + STEP ? Math.asin((4.6 + STEP) / reach) + 0.06 : Math.PI;
    const reflect = mirrorY !== null && reach <= 42 + STEP && within(0, mirrorY, 0, 4.7 + STEP);
    axis.normalize();
    const pixel = Math.tan(half) / (height / 2),
      // 水紋已經把倒影散開，依倒影的取樣間距挑選網格。
      reflectedPixel = Math.max(pixel * 2, Math.tan(half) / 90),
      smallest = PIXELS * pixel;

    // 俯瞰時牆擋不住什麼，不必多算。
    const walls = above ? [] : pickWalls(),
      from = [at.x, at.y, at.z];
    // 舊視野仍有效時在背景篩選。越界、轉身及換區直接走相同的同步路徑，不等待舊任務。
    const inner = precise && calm && mirrorY !== null && !above ? new Float64Array(24) : null;
    if (inner) {
      lensVolume.setFromProjectionMatrix(clipMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      lensVolume.planes.forEach(({ normal: n, constant }, i) => inner.set([n.x, n.y, n.z, constant], i*4));
    }
    const job = { inner, sides, from, walls, veil: scenery.veil, step: STEP, mirrorY, reflect, pixel,
      reflectedPixel, smallest, wide, axis: axis.toArray() };
    if (!precise || mirrorY === null || district?.stamp !== stamp || district.optic !== optic) district = compileDistrict(stamp, optic);
    const task = calm && precise && mirrorY !== null && !above && request(district.rows, job);
    open(pools);
    if (task) {
      while (pending === task) {
        if ((yield WAIT) === Infinity) break;
      }
    }
    if (task && answer?.ticket === task) {
      const { out, n } = answer;
      const { split } = answer;
      for (let j = 0; j < split; j += 3) submit(out[j], out[j+1], out[j+2]);
      for (const pool of pools.values()) {
        pool.fixed = pool.n;
        pool.edge = pool.order.length;
      }
      for (let j = split; j < n; j += 3) submit(out[j], out[j+1], out[j+2]);
      answer = null;
    } else {
      job.inner = null;
      yield* select(district.rows, job, submit);
    }
    yield;
    for (const { kin } of pools.values()) if (kin) gather(kin);
    directBatches.length = reflectedBatches.length = 0;
    passes[0].valid = passes[1].valid = false;
    for (const pool of pools.values()) {
      if (precise && (pool.n || pool.packet)) publish(pool);
      else write(pool);
    }
    if (round % 120 === 0) {
      district = null;
      sent = null;
      sweep(pools);
      sweep(shadePools);
    }
  }
  // 換上這一圈陰影照得到的名單。least 是一格陰影的大小，更小的東西投不出影子。
  // 按陰影圖的一格選擇外形。鏤空和自訂深度材質沿用原件，保留剪影與動畫。
  function shade(frustum, ring, least) {
    const coarse = ring > 1;
    open(shadePools);
    for (const mesh of roster()) {
      if (mesh.material.visible === false) continue;
      const span = mesh.userData.span;
      if (!(span?.casts ?? mesh.castShadow) || mesh.userData.live) continue;
      let b = book(mesh);
      if (!b || (span && !!span.far !== coarse) || b.big < least || !frustum.intersectsBox(b.hull)) continue;
      const s = b.spheres,
        absent = mesh.userData.absent,
        facade = mesh.userData.facade,
        simplify = b.levels.length && !mesh.customDepthMaterial && !mesh.material.alphaTest,
        all = contains(frustum, b.hull);
      for (const cell of b.cells) {
        if (cell.big < least || (!all && b.cells.length > 1 && !frustum.intersectsBox(cell.box))) continue;
        for (let j = cell.from; j < cell.to; j++) {
          const i = b.order[j],
            r = s[i * 4 + 3];
          if (r < least || absent?.[i]) continue;
          ball.center.set(s[i * 4], s[i * 4 + 1], s[i * 4 + 2]);
          if (facade && veiled(ball.center.x, ball.center.z, facade, scenery.veil)) continue;
          ball.radius = r;
          if (!all && !frustum.intersectsSphere(ball)) continue;
          const level = simplify ? levelFor(b, i, r, least) : b;
          enter(castFor(b, mesh, level), b, b.id + i);
        }
      }
    }
    for (const pool of shadePools.values()) write(pool);
  }
  // 陰影畫完，影子用的池子收起來。
  function lit() {
    for (const pool of shadePools.values()) pool.mesh.layers.mask = 0;
  }
  // 開場前趁等待編譯時先清點，第一幀就不必一口氣做完。
  async function ahead(alive = () => true) {
    let since = performance.now();
    for (const mesh of roster().slice()) {
      if (mesh.material.visible === false) continue;
      const b = book(mesh);
      if (b && !mesh.userData.live && (mesh.userData.span?.casts ?? mesh.castShadow)) castFor(b, mesh);
      if (performance.now() - since < 12) continue;
      await new Promise((next) => setTimeout(next));
      if (!alive()) return;
      since = performance.now();
    }
  }
  return { update, project, shade, lit, ahead, refine, pools, shadePools, root,
    active: (reflected) => passes[+reflected].draws };
}
