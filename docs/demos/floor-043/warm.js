import { T } from './kit.js';

// 著色器由瀏覽器在背景同時編譯，不逐個等待。第一幀用得到的先送出，備妥就進場。
// 鏡頭外的物件暫不繪製，進場後續編，好一個顯示一個，轉身時不會因補編而停住。
const pause = (ms = 0) => new Promise((next) => setTimeout(next, ms));
// 走動中每送一件之前最多等這麼久。
const PATIENCE = 900;

export function shaderWarmup(renderer) {
  const linear = new T.WebGLRenderTarget(1, 1);
  const checked = new WeakSet(),
    spot = new T.Vector3();
  // 逐個索取編譯紀錄要等顯示卡回覆。改在全部完成後只查連結結果。
  renderer.debug.checkShaderErrors = false;
  const one = (o) => ({ traverse: (visit) => visit(o), traverseVisible: () => {} });
  // 陰影的深度材質由渲染器內部建立。參數相同時會共用同一份程式。
  const depth = new Map();
  function depthOf(m, map) {
    const key = [m.side, m.alphaTest > 0 && m.map?.uuid, map].join();
    if (!depth.has(key)) {
      const side = m.shadowSide ?? [T.BackSide, T.FrontSide, T.DoubleSide][m.side];
      const d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side });
      if (m.alphaTest > 0) Object.assign(d, { map: m.map, alphaTest: m.alphaTest });
      else if (map) d.map = m.map;
      depth.set(key, d);
    }
    return depth.get(key);
  }
  // 替身只帶編譯要看的欄位。不可拿原物件當原型，瀏覽器會把它改成較慢的
  // 內部格式，之後每一幀都變慢。
  const stand = (o, material, tinted = true) => ({
    isMesh: !!o.isMesh,
    isPoints: !!o.isPoints,
    isLine: !!o.isLine,
    isInstancedMesh: !!o.isInstancedMesh,
    instanceMatrix: o.instanceMatrix,
    instanceColor: (tinted && o.instanceColor) || null,
    morphTexture: o.morphTexture ?? null,
    geometry: o.geometry,
    receiveShadow: o.receiveShadow,
    layers: o.layers,
    material,
  });
  function verify() {
    const gl = renderer.getContext();
    for (const it of renderer.info.programs) {
      const { program, name } = it;
      // 還在編的先跳過，現在問會整頁停下來等它。下次再查。
      if (checked.has(program) || !it.isReady()) continue;
      checked.add(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        console.error('[floor-043] shader failed: ' + name + '\n' + gl.getProgramInfoLog(program));
    }
  }
  // 每次編譯都會走遍整個場景找燈光。改用只有燈光的替身，霧和環境圖照抄。
  // 渲染器畫陰影時沿用燈光，但沒有霧和環境圖，另備一個。
  const stage = new T.Scene(),
    unlit = new T.Scene();
  function dress(scene) {
    const lights = [];
    scene.traverseVisible((o) => o.isLight && lights.push(o));
    stage.traverseVisible = (visit) => lights.forEach(visit);
    // 陰影那一輪場景裡只有太陽。燈的數目不同就是另一份程式。
    unlit.traverseVisible = (visit) => lights.forEach((o) => o.isDirectionalLight && visit(o));
    stage.fog = scene.fog;
    stage.environment = scene.environment;
    stage.environmentIntensity = scene.environmentIntensity;
    stage.environmentRotation.copy(scene.environmentRotation);
  }
  const ready = (m) => renderer.properties.get(m).currentProgram?.isReady() ?? true;

  // 與渲染器相同的可見判斷，視角略寬一點。2 是鏡頭看得到，1 是只有陰影或倒影用到。
  function inSight(scene, camera, mirrorY) {
    const wide = camera.clone(),
      view = new T.Frustum(),
      ball = new T.Sphere(),
      sun = scene.children.find((o) => o.isDirectionalLight);
    wide.fov = Math.min(150, camera.fov + 6);
    wide.updateProjectionMatrix();
    wide.updateMatrixWorld();
    view.setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(wide.projectionMatrix, wide.matrixWorldInverse),
    );
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
    sun.shadow.updateMatrices(sun);
    const lit = sun.shadow.getFrustum();
    return (o) => {
      if (!o.frustumCulled) return 2;
      const owner = o.boundingSphere !== undefined ? o : o.geometry;
      if (!owner.boundingSphere) owner.computeBoundingSphere();
      ball.copy(owner.boundingSphere).applyMatrix4(o.matrixWorld);
      if (view.intersectsSphere(ball)) return 2;
      if (o.castShadow && lit.intersectsSphere(ball)) return 1;
      if (mirrorY === null || !(o.layers.mask & 4)) return 0;
      ball.center.y = 2 * mirrorY - ball.center.y;
      return +view.intersectsSphere(ball);
    };
  }

  let hidden = new Set();
  const reveal = () => {
    for (const m of hidden) m.visible = true;
    hidden = new Set();
  };
  // 列出要編譯的材質：第一幀用得到的，以及進場後再補的。
  function gather(scene, camera, composed, root, mirrorY, all = false) {
    const whole = root === scene;
    dress(scene);
    // 分批到場時只更新這一組和祖先，避免每加入一個人就重算整座城。
    if (whole) scene.updateMatrixWorld();
    else root.updateWorldMatrix(true, true);
    const first = [],
      later = [],
      seen = new Set(),
      near = inSight(scene, camera, mirrorY);
    const list = [];
    const collect = (o) => {
      if (o.userData.ghost) return;
      if (o.material && (o.isMesh || o.isPoints || o.isLine)) list.push([o, near(o)]);
    };
    if (all) scene.traverse(collect);
    else if (whole) scene.traverseVisible(collect);
    else {
      // 晚到的整組還沒亮出來。組內本來就隱藏的不必準備。
      const shown = root.visible;
      root.visible = true;
      root.traverseVisible(collect);
      root.visible = shown;
    }
    // 會動的角色不在畫面上時先收起來，著色器仍要備妥。
    root.traverse((o) => o.userData.live && !o.visible && collect(o));
    list.sort((a, b) => b[1] - a[1]);
    for (const [o, wanted] of list) {
      const queue = wanted ? first : later;
      const kind = [!!o.isInstancedMesh, !!o.instanceColor, Object.keys(o.geometry.attributes).sort()].join();
      const add = (m, object, target, owner, world = stage) => {
        const key = m.uuid + kind;
        if (seen.has(key)) return;
        seen.add(key);
        queue.push({ m, object, target, owner, world, direct: wanted === 2, from: o });
      };
      for (const m of [o.material].flat()) {
        add(m, o, composed ? linear : null, m);
        if (!o.castShadow || !renderer.shadowMap.enabled || Array.isArray(o.material)) continue;
        // 渲染器共用一份深度材質，會沾上前一件物品的貼圖，兩種都要備妥。
        for (const map of m.map ? [false, true] : [false]) {
          const d = o.customDepthMaterial || depthOf(m, map);
          // 進了池子的影子不帶個別顏色。
          add(d, stand(o, d, !!o.userData.live || !o.frustumCulled), linear, m, unlit);
        }
      }
    }
    return { first, later };
  }
  const compile = ({ object, target, world }, camera) => {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.compile(one(object), camera, world);
    renderer.setRenderTarget(before);
  };
  async function submit(queue, camera, alive) {
    let since = performance.now();
    for (const job of queue) {
      if (!alive()) return;
      compile(job, camera);
      if (performance.now() - since > 24) {
        await pause();
        since = performance.now();
      }
    }
  }
  // 等候編譯時分批把貼圖送進顯示卡，不留到第一幀一次傳完。
  // 只傳鏡頭看得到的，避免多佔記憶體。
  async function upload(queue, alive) {
    const sent = new Set();
    let since = performance.now();
    for (const { owner } of queue.filter((q) => q.direct))
      for (const t of Object.values(owner)) {
        if (!t?.isTexture || t.isRenderTargetTexture || !t.image || !t.version || sent.has(t)) continue;
        if (!alive()) return;
        sent.add(t);
        renderer.initTexture(t);
        if (performance.now() - since > 24) {
          await pause();
          since = performance.now();
        }
      }
  }
  const warm = async (scene, camera, composed, { root = scene, mirrorY = null, alive = () => true, filled = null } = {}) => {
    const whole = root === scene;
    if (whole) reveal();
    const { first, later } = gather(scene, camera, composed, root, mirrorY);
    // 查詢進度也要等顯示卡回覆，因此隔一段才問一次。
    async function settle(queue, done = () => {}) {
      const limit = performance.now() + 30000;
      let rest = queue;
      while (rest.length && alive() && performance.now() < limit) {
        let open = true;
        rest = rest.filter((q) => {
          open &&= ready(q.m);
          return !open;
        });
        done(rest);
        if (rest.length) await pause(40);
      }
    }
    if (whole) {
      const used = new Set(first.map((q) => q.owner));
      for (const { owner } of later) if (!used.has(owner) && owner.visible) hidden.add(owner);
      for (const m of hidden) m.visible = false;
    }
    // 晚到的東西連鏡頭外的也先編譯，轉身時不會停住。貼圖仍只傳看得到的。
    if (!whole) first.push(...later.splice(0));
    await submit(first, camera, alive);
    // 編譯不看貼圖內容，可以先送。貼圖等背景填好再傳。
    await filled;
    await upload(first, alive);
    await settle(first);
    // 進場後才呼叫。changed 通知主程式重畫。
    return async (changed) => {
      try {
        await submit(later, camera, alive);
        await settle(later, (rest) => {
          const waiting = new Set(rest.map((q) => q.owner));
          let shown = false;
          for (const m of hidden)
            if (!waiting.has(m)) {
              m.visible = true;
              hidden.delete(m);
              shown = true;
            }
          if (shown && alive()) changed();
        });
        if (alive()) verify();
      } finally {
        if (alive() && hidden.size) {
          reveal();
          changed();
        }
      }
    };
  };
  return Object.assign(warm, {
    // 進場以後趁空檔，把還沒亮出來的地區也編好，走過去時不會停住。
    // 畫面照常更新，每次只送一件，等背景編完再送下一批。
    // calm 為否時表示正在走動，放慢到每隔 PATIENCE 毫秒送一件。步行時畫面一直在動，
    // 完全停手就永遠輪不到，跨出城門那一刻才一次編好幾份，畫面會停住好幾秒。
    async afar(scene, camera, composed, alive, calm, extras = []) {
      const { first, later } = gather(scene, camera, composed, scene, null, true),
        queue = [...first, ...later].filter((q) => !renderer.properties.get(q.m).currentProgram);
      // 替身有兩種：單件網格，或整組連影子一起備的。
      for (const o of extras) {
        if (!o.isGroup) queue.unshift({ m: o.material, object: o, target: composed ? linear : null, world: stage });
        else queue.push(...Object.values(gather(scene, camera, composed, o, null)).flat());
      }
      const batch = [];
      // 還有多遠才看得到那一批。先備眼前要走進去的，不照場景裡的順序排。
      const reach = ({ from: o }) => {
        const { where } = o?.userData ?? {};
        if (where) return Math.hypot(where.x - camera.position.x, where.z - camera.position.z);
        const ball = o && o.frustumCulled !== false && (o.boundingSphere ?? o.geometry.boundingSphere);
        return ball ? spot.copy(ball.center).applyMatrix4(o.matrixWorld).distanceTo(camera.position) - ball.radius * o.matrixWorld.getMaxScaleOnAxis() : 0;
      };
      while (queue.length) {
        for (const since = performance.now(); alive() && !calm() && performance.now() - since < PATIENCE; ) await pause(120);
        if (!alive()) return;
        const far = queue.map(reach),
          [job] = queue.splice(far.indexOf(Math.min(...far)), 1);
        const count = renderer.info.programs.length;
        compile(job, camera);
        // 沿用現成程式的不必等。
        if (renderer.info.programs.length > count) batch.push(job);
        while (batch.length >= 2 && alive()) {
          await pause(30);
          while (batch.length && ready(batch[0].m)) batch.shift();
        }
        await pause();
      }
      if (alive()) verify();
    },
    // 場景還缺幾件時，先送出已經在場的。之後正式準備時只需補上新的。
    async ahead(scene, camera, composed, mirrorY, alive) {
      const { first } = gather(scene, camera, composed, scene, mirrorY);
      // 貼圖先送。編譯一開始顯示卡就忙不過來，那時再送每張都要等。
      await upload(first, alive);
      await submit(first, camera, alive);
      renderer.getContext().flush();
    },
    // 搭建途中送出目前已在場的，不等候。
    eager(scene, camera, composed, mirrorY) {
      for (const job of gather(scene, camera, composed, scene, mirrorY).first) compile(job, camera);
      renderer.getContext().flush();
    },
    prime(scene, camera, meshes) {
      renderer.setRenderTarget(linear);
      for (const o of meshes) renderer.compile(one(o), camera, scene);
      renderer.setRenderTarget(null);
      renderer.getContext().flush();
    },
  });
}
