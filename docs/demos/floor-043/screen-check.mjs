// 無需 GPU。大牆擋視線的判斷：判定藏住的東西，從附近任何一處看過去都必須真的被牆擋住。
import assert from 'node:assert/strict';
import * as T from '../floor-041/three.module.min.js';
import { heap, hidden, shadowOf, sift } from './screen.js';

// 材質的貼圖在載入時就畫好。這裡不看圖，給一張什麼都不做的畫布。
const nothing = new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'data' ? new Uint8ClampedArray(4) : nothing), apply: () => nothing, set: () => true });
globalThis.document ??= { createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => nothing }) };
const [{ instanceCulling, scenery }, { box }] = await Promise.all([import('./cull.js'), import('./kit.js')]);

let seed = 43;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const span = (a, b) => a + (b - a) * rand();
const { cos, sin, hypot, PI } = Math;
// 走路時重新清點的間隔，單位公尺。
const STEP = 2.5;

// 站在地面上的一面牆，可以轉任意角度。
const wall = () => {
  const [w, h, d, t, x, z] = [span(5, 24), span(4, 22), span(0.3, 9), span(0, 2 * PI), span(-30, 30), span(-30, 30)];
  return { w, h, d, t, x, z, y: h / 2, m: [cos(t) * w, 0, -sin(t) * w, 0, 0, h, 0, 0, sin(t) * d, 0, cos(t) * d, 0, x, h / 2, z, 1] };
};
// 視線有沒有穿過牆。換到牆自己的座標裡，逐軸夾出進出的位置。
const blocked = (o, a, b) => {
  const local = (p) => {
    const [x, y, z] = [p[0] - o.x, p[1] - o.y, p[2] - o.z];
    return [(cos(o.t) * x - sin(o.t) * z) / o.w, y / o.h, (sin(o.t) * x + cos(o.t) * z) / o.d];
  };
  const p = local(a),
    q = local(b);
  let near = 0,
    far = 1;
  for (let k = 0; k < 3; k++) {
    const v = q[k] - p[k];
    if (Math.abs(v) < 1e-9) {
      if (Math.abs(p[k]) > 0.5) return false;
      continue;
    }
    const [s, e] = [(-0.5 - p[k]) / v, (0.5 - p[k]) / v].sort((i, j) => i - j);
    near = Math.max(near, s);
    far = Math.min(far, e);
  }
  return near < far;
};
const onBall = (c, r) => {
  const [u, a] = [span(-1, 1), span(0, 2 * PI)],
    k = Math.sqrt(1 - u * u);
  return [c[0] + r * k * cos(a), c[1] + r * u, c[2] + r * k * sin(a)];
};

let covered = 0,
  tried = 0,
  behind = 0,
  boxes = 0;
for (let n = 0; n < 700; n++) {
  const o = wall(),
    eye = [span(-60, 60), span(1.2, 6), span(-60, 60)],
    planes = shadowOf(o.m, eye, STEP);
  if (!planes) continue;
  assert(planes.length % 5 === 0 && planes.every(Number.isFinite), '平面的格式');
  for (let i = 0; i < 40; i++) {
    const far = span(1, 5),
      r = span(0.05, 3),
      c = [eye[0] + (o.x - eye[0]) * far + span(-12, 12), r + span(0, 14), eye[2] + (o.z - eye[2]) * far + span(-12, 12)],
      off = hypot(c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]),
      gone = hidden([planes], ...c, r, off);
    tried++;
    // 從原地看，中心被擋住的有多少確實省下來。
    if (blocked(o, eye, c)) behind++;
    if (!gone) continue;
    covered++;
    for (let k = 0; k < 12; k++) {
      const to = onBall(c, r),
        from = onBall(eye, STEP * rand());
      if (to[1] < 0 || from[1] < 0.3) continue;
      assert(blocked(o, from, to), `判定藏住卻看得到：${JSON.stringify({ o, from, to })}`);
    }
  }
  // 整堆的外框也守同一條規則，而且和逐件檢查不矛盾。
  const mid = [eye[0] + (o.x - eye[0]) * 2.4, 3, eye[2] + (o.z - eye[2]) * 2.4],
    half = [span(0.5, 4), 3, span(0.5, 4)],
    box = { min: { x: mid[0] - half[0], y: 0, z: mid[2] - half[2] }, max: { x: mid[0] + half[0], y: 6, z: mid[2] + half[2] } },
    some = [],
    all = sift([planes], box, eye, some);
  for (let k = 0; k < 30; k++) {
    const at = mid.map((v, j) => v + span(-1, 1) * half[j]);
    if (all) assert(blocked(o, onBall(eye, STEP * rand() * 0.99).map((v, j) => (j === 1 ? Math.max(0.3, v) : v)), at), '整堆藏住卻看得到');
    else if (!some.length) assert(!hidden([planes], ...at, 0, hypot(...at.map((v, j) => v - eye[j]))), '沒列入的牆不應擋得住其中的東西');
  }
  boxes += all;
}
assert(tried > 15000 && covered > behind * 0.35, `擋得住的太少：${covered}/${behind}/${tried}`);
assert(boxes > 40, `整堆藏住的太少：${boxes}`);
// 眼睛貼著牆或在牆裡時不猜。
{
  const o = wall();
  assert.equal(shadowOf(o.m, [o.x, o.y, o.z], STEP), null);
}

// 分堆：每件恰好出現一次，同一堆裡維持原來的先後，每堆不會又大又散。
for (const total of [0, 1, 40, 41, 3000]) {
  const s = Float32Array.from({ length: total * 4 }, (_, i) => (i % 4 === 3 ? 0.5 : span(-200, 200) * (i % 4 === 1 ? 0.05 : 1))),
    { order, cells } = heap(s);
  assert.deepEqual([...order].sort((a, b) => a - b), Array.from({ length: total }, (_, i) => i));
  let next = 0;
  for (const [from, to] of cells) {
    assert.equal(from, next);
    next = to;
    const part = [...order.subarray(from, to)];
    assert(part.every((v, i) => !i || v > part[i - 1]), '堆裡的先後');
    const wide = Math.max(...[0, 1, 2].map((k) => Math.max(...part.map((i) => s[i * 4 + k])) - Math.min(...part.map((i) => s[i * 4 + k]))));
    assert(part.length <= 40 || wide <= 9);
  }
  assert.equal(next, total);
}
// 全部擠在同一點也分得完。
assert.equal(heap(new Float32Array(400)).cells.length, 1);
// 換地方以後不能沿用上一處的牆。先站在大牆前，再到空地，畫的東西要和直接去空地一樣多。
{
  const build = () => {
      const scene = new T.Scene(),
        put = (list, size) => {
          const mesh = new T.InstancedMesh(box, new T.MeshStandardMaterial(), list.length);
          list.forEach((p, i) => mesh.setMatrixAt(i, new T.Matrix4().compose(new T.Vector3(...p), new T.Quaternion(), new T.Vector3(...size))));
          scene.add(mesh);
        };
      put([[0, 6, 0]], [30, 12, 2]);
      // 牆後一片、空地上一片，合成同一批，才會分成很多小堆。
      put(Array.from({ length: 1200 }, (_, i) => [(i % 30) - 15, 0.5, (i < 600 ? -8 : -308) - ((i % 600) / 30 | 0)]), [0.5, 1, 0.5]);
      scene.updateMatrixWorld(true);
      return instanceCulling(scene);
    },
    camera = new T.PerspectiveCamera(60, 16 / 9, 0.1, 900),
    look = (cull, x, y, z) => {
      camera.position.set(x, y, z);
      camera.lookAt(x, y - 0.4, z - 10);
      camera.updateMatrixWorld();
      // 牆在第一次清點時登記，第二次才用得上。
      for (let i = 0; i < 2; i++) {
        scenery.frame++;
        scenery.revision++;
        cull.update(camera, 720, null, false);
      }
      return [...cull.pools.values()].reduce((n, p) => n + p.mesh.count, 0);
    };
  const walked = build(),
    near = look(walked, 0, 2, 14),
    there = look(walked, 0, 2, -290);
  assert(near >= 1 && near < 500, `牆後的六百件應該省掉：${near}`);
  assert.equal(there, look(build(), 0, 2, -290));
  assert(there >= 500, `空地上的東西不見了：${there}`);
}
// 精確提交：連續行走、反向轉身及換焦距，主畫面與水面看得到的物件都要送到 GPU。
async function exercise(background) {
  // 用真正的工作模組與可轉移緩衝區，刻意延遲部分回覆，覆蓋轉身和換區時的同步接管。
  let reply, posted = 0, reused = 0, patched = 0, resident = 0;
  if (background) {
    globalThis.self = {
      postMessage(data, transfer) {
        resident += data.split;
        reply = structuredClone(data, { transfer });
      },
    };
    await import('./district-worker.js');
    globalThis.Worker = class {
      postMessage(data, transfer) {
        posted++;
        if (!data.index) reused++;
        else if (data.index.some((r) => !r.spheres)) patched++;
        self.onmessage({ data: structuredClone(data, { transfer }) });
        const payload = reply;
        reply = () => this.onmessage({ data: payload });
      }
    };
  }
  const scene = new T.Scene(), crowd = instanceCulling(scene, true);
  const eye = new T.PerspectiveCamera(58, 16 / 9, 0.1, 800), echo = eye.clone();
  const objects = new T.InstancedMesh(box, new T.MeshStandardMaterial(), 720);
  objects.layers.enable(2);
  const points = [], m = new T.Matrix4(), q = new T.Vector3(), water = 0.642;
  for (let i = 0; i < objects.count; i++) {
    const angle = i * 2.4, r = 5 + i % 29;
    points.push(new T.Vector3(r * sin(angle), 1 + (i % 12) * 0.4, r * cos(angle)));
    objects.setMatrixAt(i, m.makeScale(0.45, 0.45, 0.45).setPosition(points[i]));
    objects.setColorAt(i, new T.Color(i, 0, 0));
  }
  scene.add(objects);
  scene.updateMatrixWorld();
  let reflections = 0;
  for (let frame = 0; frame < 126; frame++) {
    if (background && reply && (posted % 3 !== 0 || frame % 5 === 0)) {
      reply();
      reply = null;
    }
    if (frame === 56) scenery.detail++;
    eye.position.set(sin(frame * 0.07) * 3, 2.6, 14 - frame * 0.21);
    eye.rotation.y = frame < 70 ? sin(frame * 0.08) * 0.35 : PI + (frame - 70) * 0.02;
    eye.fov = frame < 45 ? 58 : 49;
    eye.updateProjectionMatrix();
    eye.updateMatrixWorld();
    echo.copy(eye, false);
    echo.position.y = 2 * water - eye.position.y;
    echo.updateMatrixWorld();
    scenery.frame++;
    crowd.update(eye, 720, water);
    for (const cam of [eye, echo]) {
      const mirror = cam === echo;
      crowd.project(cam, mirror);
      const sent = new Set();
      for (const { mesh } of crowd.pools.values()) {
        if (!(mesh.layers.mask & (mirror ? 4 : 1))) continue;
        assert(mesh.count <= mesh.instanceMatrix.count && mesh.count <= mesh.instanceColor.count);
        for (let j = 0; j < mesh.count; j++) sent.add(mesh.instanceColor.getX(j));
      }
      points.forEach((p, i) => {
        q.copy(p).project(cam);
        if (Math.max(Math.abs(q.x), Math.abs(q.y)) >= 0.99 || Math.abs(q.z) >= 1) return;
        if (mirror) {
          q.copy(cam.position).lerp(p, (water - cam.position.y) / (p.y - cam.position.y));
          if (hypot(q.x, q.z) > 4.5) return;
          reflections++;
        }
        assert(sent.has(i), `漏畫 ${i} 幀 ${frame} 倒影 ${mirror}`);
      });
    }
  }
  assert(reflections > 500);
  if (background) {
    assert(posted > 5 && reused && patched && resident, JSON.stringify({ posted, reused, patched, resident }));
  }
}
await exercise(false);
const previousWorker = globalThis.Worker, previousSelf = globalThis.self;
try {
  await exercise(true);
} finally {
  if (previousWorker === undefined) delete globalThis.Worker;
  else globalThis.Worker = previousWorker;
  if (previousSelf === undefined) delete globalThis.self;
  else globalThis.self = previousSelf;
}
// 跨材質樹的每一項輸出必須等同於完整掃描，包括遠近級、順序及倒影。
{
  const { districtTree, select } = await import('./district-view.js');
  const rows = Array.from({ length: 812 }, (_, i) => {
    const p = new T.Vector3(span(-92,92), span(-4,18), span(-92,92));
    const r = span(.2,3), hull = new T.Box3().setFromCenterAndSize(p, new T.Vector3().setScalar(2*r));
    return { hull, mirror: i%4 !== 0, spheres: [...p,r], cells: [{box:hull,from:0,to:1}], order:[0],
      fixed:true, near:150, far:0, levels:[{ thin:false, px:5 }] };
  });
  const tree = districtTree(rows), view = new T.PerspectiveCamera(62,1.7,.1,240);
  let skipped = 0;
  for (let i = 0; i < 72; i++) {
    view.position.set(10*sin(i),3,10*cos(i));
    view.rotation.set(-.21, i*.13, 0);
    view.updateMatrixWorld();
    const f = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse));
    const sides = new Float64Array(f.planes.flatMap((p) => [...p.normal,p.constant]));
    const from = view.position.toArray(), wall = new T.Matrix4().makeScale(20,18,3).setPosition(0,8,-22);
    const job = { from, sides, walls:[shadowOf(wall.elements,from,1.5)].filter(Boolean),
      step:1.5, mirrorY:.642, reflect:!!(i%2), pixel:.004, reflectedPixel:.008, smallest:.001, wide:PI, axis:[0,1,0], inner:sides };
    const run = (index) => {
      const list = [];
      for (const _ of select(rows,job,(...entry) => list.push(...entry),index)) {}
      return list;
    };
    const visible = run(tree);
    assert.deepEqual(visible,run(null));
    if (!job.reflect) skipped += tree(job,sides).filter(v=>!v).length;
  }
  assert(skipped > 1000);
}
// 動態角色、倒影及靜態實例分開提交，繪製失敗仍須還原完整樹。
{
  const { cityPasses } = await import('./city-passes.js');
  const world = new T.Scene(), group = new T.Group(), root = new T.Group(), lens = new T.PerspectiveCamera();
  const actor = new T.Mesh(), house = new T.Mesh(), pool = new T.Mesh(), mirror = new T.Mesh();
  actor.layers.set(5);
  house.layers.enable(2);
  mirror.layers.set(2);
  group.add(actor,house);
  world.add(group,root);
  root.add(pool, mirror);
  const original = world.children;
  let sent;
  const renderer = { render(s) { sent = s.children.slice(); } };
  const queue = cityPasses(renderer,world,{root, active: (reflected) => reflected ? [mirror] : [pool]},5);
  queue.begin();
  queue.draw(lens);
  assert.deepEqual(sent,[house,pool]);
  lens.layers.set(5);
  queue.draw(lens);
  assert.deepEqual(sent,[actor]);
  lens.layers.set(2);
  queue.draw(lens,true);
  assert.deepEqual(sent,[house,mirror]);
  assert.equal(world.children,original);
  group.visible = false;
  queue.begin();
  queue.draw(lens,true);
  assert.deepEqual(sent,[mirror]);
  renderer.render = () => { throw Error('interrupted'); };
  assert.throws(()=>queue.draw(lens,true),/interrupted/);
  assert.equal(world.children,original);
  assert.equal(actor.parent,group);
}
// 用可計數的背景取樣檢查靜態頁：折返重用、場景改版重算，重置釋放貼圖。
{
  // 只測街區光照，不載入整座城市及需要 DOM 的天空、選單機位。
  const { register } = await import('node:module');
  const map = `export function resolve(id,ctx,next){
    if (ctx.parentURL?.endsWith('/radiance.js')) {
      if (id==='./sky.js') return {url:'data:text/javascript,export const moonlit={value:0},gloom={value:0}',shortCircuit:true};
      if (id==='./views.js') return {url:'data:text/javascript,export const views=[]',shortCircuit:true};
    }
    return next(id,ctx);
  }`;
  register('data:text/javascript,'+encodeURIComponent(map),import.meta.url);
  const { probes } = await import('./radiance.js');
  const { ready } = await import('./light.js');
  const { W,H,D } = await import('./bounce.js');
  const world = new T.Scene(), lens = new T.PerspectiveCamera(55,1.7,.1,500);
  const lamp = new T.DirectionalLight();
  world.add(lamp);
  const atlas = probes(world), old = globalThis.Worker;
  const volume = () => new Uint8Array(W*H*D*4);
  const data = () => ({smooth:volume(), moment:volume(),daylight:volume()});
  const bake = data();
  let jobs = 0, released = 0;
  globalThis.Worker = class {
    postMessage({id}) {
      jobs++;
      queueMicrotask(() => this.onmessage({data:{id,out:data()}}));
    }
  };
  const step = (x) => {
    lens.position.set(x,2,0);
    lens.updateMatrixWorld();
    atlas.prepare(lens,'C01',true);
  };
  const load = (x) => new Promise((resolve) => {
    atlas.wake = resolve;
    step(x);
  });
  try {
    ready.set('C01-day', bake);
    world.userData.townBaked = true;
    world.userData.townLight = '1/0';
    step(0);
    assert.equal(atlas.uniforms.radianceVolume.value.image.data,bake.smooth);
    assert.equal(jobs,0);
    await load(25);
    step(25);
    const first = atlas.uniforms.radianceNext.value;
    first.addEventListener('dispose', () => released++);
    step(0);
    step(25);
    assert.equal(jobs,1);
    assert.equal(atlas.uniforms.radianceNext.value,first);
    world.userData.townLight = '2/0';
    await load(25);
    step(25);
    assert.equal(jobs,2);
    assert.notEqual(atlas.uniforms.radianceNext.value,first);
    atlas.reset();
    assert.equal(released,1);
  } finally {
    ready.delete('C01-day');
    if (old === undefined) delete globalThis.Worker;
    else globalThis.Worker = old;
  }
}
// 後到的動物不能抹掉舊組的覆蓋區。視點在遠近交界小幅擺動時，網格也要穩定。
{
  const { menagerie } = await import('./critters.js');
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(58, 16 / 9, 0.1, 800);
  const zoo = menagerie(new T.DirectionalLight(), { ground: () => 0, around: () => [] });
  const add = (x) => zoo.join(scene, 'cityPigeon', { parts: [] }, [{ x, z: 0, ry: 0 }]);
  const move = (z) => {
    camera.position.set(0, 1, z);
    zoo.write(camera, new T.Vector2(1280, 720));
    return zoo.animals[0].distant;
  };
  add(0);
  assert(move(21));
  assert.equal(zoo.patches.length, 1);
  add(1);
  assert.equal(zoo.patches.length, 1);
  assert(move(18.2));
  assert.equal(zoo.patches.length, 2);
  assert(!move(17.8));
  for (let i = 0; i < 30; i++) assert(!move(18 + 0.2 * sin(i)));
  assert(move(21));
}
console.log(`screen-check：${covered} 件判定藏住，視線逐條核對無誤（實際在牆後 ${behind} 件）`);
