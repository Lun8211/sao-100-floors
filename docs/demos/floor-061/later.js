// 先开门、再慢慢搬（2026-12-25）
//   以前：开场前把全城每一件东西都在 8×8 的小画布上画一次（顶点、贴图传给显卡），每一批还要等一格画面，要两三秒。
//   现在：开场前只传「第一眼看得到的」（画面里、湖面倒影里、影子投得进来的），其他的先藏起来（图层＝0，画面、倒影、影子都不会碰到它），开门以后每一格花几毫秒慢慢补。
//   · 还没补的东西走进画面 → 排最前面先补；一下子跳到别的地方（开地图、换时间、换视角）→ 这一格先补齐才画，不会看到缺一块
//   · 传送有转场盖着：那边看得到的都补好，转场才散开（warp.js 本来就要「画好 4 格」才散开，没补好就先不画；最久等它自己的 2.6 秒）
//   · 着色器还没编好的先跳过，下一轮再来：three 碰到没编好的会卡住整个网页等它
//   检查用：window.__later.probe()＝还剩几件；window.__laterLazy＝true 开门前只搬看得到的（考最难的情况）；.hold＝true 先别补（拍「刚开好那一刻」）；?later=0＝照以前那样全部补完才开门
import { floorFetch, floorUrl, pathOf } from './files.js';
import * as THREE from 'three';

const now = performance.now.bind(performance);   // 检查脚本会把 performance.now 停住来拍照，这里量「花了几毫秒」要用真的

// ───────── 图片：在背景解码 ─────────
//   以前用 <img>，解码是「传给显卡那一刻」才在主程式做（一张 2048² 要 25～50 毫秒，加起来 0.6 秒）；改成 ImageBitmap，解码在另外的线，主程式只剩把点搬过去
//   Safari 的 ImageBitmap 有几样设定不支援（上下会颠倒、颜色会乘错），照旧用 <img>；卵石那两张会被读回来算（pave.js），也照旧
const UA = navigator.userAgent || '', BMP = typeof createImageBitmap === 'function' && /Chrome\/|Firefox\//.test(UA) && !/iPhone|iPad/.test(UA);
{
  const P = THREE.TextureLoader.prototype, load0 = P.load, Q = THREE.ImageBitmapLoader.prototype, load1 = Q.load;
  P.load = function (url, ok, prog, no) {
    if (!BMP || !/floor-0(61|01)\/textures\/.*\.(webp|jpg)$/.test(url) || /cobble_/.test(url)) {
      if (pathOf(url) === null) return load0.call(this, url, ok, prog, no); const t = new THREE.Texture(), im = new THREE.ImageLoader(this.manager);   // Safari：先從素材庫拿到暫時的網址，再照舊用 <img>
      floorUrl(url, (u) => im.loadAsync(u)).then((q) => { t.image = q; t.needsUpdate = true; if (ok) ok(t); }, (e) => { if (no) no(e); }); return t;
    }
    const t = new THREE.Texture();
    floorFetch(url).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then((b) => createImageBitmap(b, { imageOrientation: t.flipY ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })).then((im) => {   // 上下翻在解码时就翻好（ImageBitmap 传的时候不会再翻）
      t.image = im; t.flipY = false; t.onUpdate = () => { t.onUpdate = null; if (t.image === im) { t.image = { width: im.width, height: im.height }; im.close(); } };   // 传给显卡以后这边那一份就放掉（一张 2048² 占 16 MB）
      t.needsUpdate = true; return t;
    }, (e) => { if (no) no(e); return null; }).then((q) => { if (q && ok) ok(q); });
    return t;
  };
  Q.load = function (url, ok, prog, no) { if (pathOf(url) === null) return load1.call(this, url, ok, prog, no); floorUrl(url, (u) => new Promise((yes, bad) => load1.call(this, u, yes, prog, bad))).then((b) => { if (ok) ok(b); }, (e) => { if (no) no(e); }); };   // 天空、行人、標記用的另一種
}

// ───────── 着色器：先送去编 ─────────
// 环境反光图用的三支（three 自己的）：平常是第一次拍的时候才编、当场等（0.3 秒）。借一个假的画家跑一遍，「画」全部换成「送去编」。回一个「用完了」的函式
export function soonEnv(renderer, w = 1024) {
  const fake = Object.create(renderer); fake.render = (s, c) => renderer.compile(s, c);
  const old = renderer.getRenderTarget(), pm = new THREE.PMREMGenerator(fake), t = new THREE.DataTexture(null, w, w / 2); t.mapping = THREE.EquirectangularReflectionMapping; let rt = null;
  try { rt = pm.fromEquirectangular(t); } catch (e) { console.warn('环境反光的着色器没有先编：' + e.message); } renderer.setRenderTarget(old);
  return () => { if (rt) rt.dispose(); pm.dispose(); };
}

// 编好的着色器，「第一次拿来画」的时候显卡驱动还要再做一次功课（全新的浏览器一支 50～200 毫秒，这段时间画面整个停住）。
//   所以盖城的时候就先拿每一支编好的画一个看不见的三角形：程式照样盖下一区，功课是显卡那边自己在做。顺便把它有哪些设定问好（three 第一次用也要问，那时候显卡正忙，一问就要等）
export function prime(renderer) {
  const gl = renderer.getContext(), done = new WeakSet(), T = { 0x8b5e: gl.TEXTURE_2D, 0x8b60: gl.TEXTURE_CUBE_MAP, 0x8b5f: gl.TEXTURE_3D, 0x8dc1: gl.TEXTURE_2D_ARRAY }, kinds = [0x8b5e, 0x8b60, 0x8b5f, 0x8dc1, 0x8b62, 0x8dd2], st = { n: 0, ms: 0, skip: 0 }; let rt = null, vao = null, dt = null, ut = null, tick = 0, fence = null, fr = -1;
  if (!gl.getExtension || !gl.getExtension('KHR_parallel_shader_compile') || !gl.createVertexArray) return { run() {}, stop() {}, st };
  const each = (seq, f) => { for (const u of seq) if (u.seq) each(u.seq, f); else f(u); };
  // 显卡闲着没有（还有事没做完就先别问，一问就要等它做完，量到过一次等 0.2 秒）：从上次到现在又画过东西 → 先请它做完说一声，下次再来
  const ask = () => { if (fence) gl.deleteSync(fence); fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); };
  const idle = () => { const f = renderer.info.render.frame; if (f !== fr || !fence) { fr = f; ask(); return false; } return gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED; };
  function one(p) {
    const U = p.getUniforms(); let used = false; each(U.seq, (u) => { if (u.cache && u.cache.length) used = true; }); if (used) { st.skip++; return; }   // three 已经用过了：别动它记着的号码
    const slot = (on) => each(U.seq, (u) => { const k = kinds.indexOf(u.type); if (k < 0) return; if (u.size > 1) gl.uniform1iv(u.addr, new Int32Array(u.size).fill(on ? 10 + k : 0)); else gl.uniform1i(u.addr, on ? 10 + k : 0); });
    renderer.state.useProgram(p.program); slot(true); gl.drawArrays(gl.TRIANGLES, 0, 3); slot(false); st.n++;   // 不同种类的贴图不能挤在同一格，不然显卡不画；画完改回原来的样子
  }
  function run(ms = 10) {
    const t0 = now(), P = renderer.info.programs, L = []; for (const p of P) if (!done.has(p) && p.isReady()) L.push(p); if (!L.length || !idle()) return;
    if (!rt) { rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType }); vao = gl.createVertexArray(); dt = gl.createTexture(); renderer.state.bindTexture(gl.TEXTURE_2D, dt, gl.TEXTURE14); gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT16, 1, 1, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_SHORT, null); for (const [k, v] of [[gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      ut = gl.createTexture(); renderer.state.bindTexture(gl.TEXTURE_2D, ut, gl.TEXTURE15); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32UI, 1, 1, 0, gl.RED_INTEGER, gl.UNSIGNED_INT, null); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); }   // 影子那种、整数那种（屋顶合批用）要给真的图，不然显卡不画
    const old = renderer.getRenderTarget(), v0 = gl.getParameter(gl.VERTEX_ARRAY_BINDING); renderer.setRenderTarget(rt); gl.bindVertexArray(vao); kinds.forEach((k, i) => (k === 0x8b62 || k === 0x8dd2 ? renderer.state.bindTexture(gl.TEXTURE_2D, k === 0x8b62 ? dt : ut, gl.TEXTURE0 + 10 + i) : renderer.state.bindTexture(T[k], null, gl.TEXTURE0 + 10 + i)));
    const go = []; for (const p of L) { done.add(p); try { p.getUniforms(); go.push(p); } catch (e) { /* 做不了就照旧：第一次画的时候才做 */ } if (now() - t0 > ms) break; }   // 先全部问好，再一起画：画了才问的话，每问一次都要等上一支做完
    for (const p of go) try { one(p); } catch (e) { /* 同上 */ }
    gl.bindVertexArray(v0); for (const u of [gl.TEXTURE14, gl.TEXTURE15]) renderer.state.bindTexture(gl.TEXTURE_2D, null, u); renderer.setRenderTarget(old); ask(); st.ms += now() - t0;
  }
  tick = setInterval(run, 25);   // 盖城每一段中间喘气的时候会轮到它
  return (window.__prime = { run, st, stop() { clearInterval(tick); if (fence) gl.deleteSync(fence); fence = null; if (rt) { rt.dispose(); gl.deleteVertexArray(vao); gl.deleteTexture(dt); gl.deleteTexture(ut); } rt = null; } });
}

export function buildLater({ renderer, scene, camera, sun, ready, late = null, warp, key, off = false, mark = () => {}, say = () => {} }) {
  const rt8 = new THREE.WebGLRenderTarget(8, 8), NOKIDS = [], Z = () => {}, log = [], lights = [], chores = []; let items = [], boot = true, open = false, all = false, tail = 0, more = 0, lastKey = '', spent = 0, order = 0, seen = false, born = 0;
  const cp = new THREE.Vector3(1e9, 0, 0), cq = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Sphere(), SC = new THREE.OrthographicCamera(), M = new THREE.Matrix4(), MIR = new THREE.Matrix4().makeScale(1, -1, 1);
  const F = new THREE.Frustum(), FM = new THREE.Frustum(), FS = new THREE.Frustum(), mats = (o) => (Array.isArray(o.material) ? o.material : [o.material]);
  const bytes = (o) => { let b = 0; const g = o.geometry; if (g) { for (const k in g.attributes) { const a = g.attributes[k]; b += (a.data ? a.data.array : a.array).byteLength / (a.data ? 4 : 1); } if (g.index) b += g.index.array.byteLength; } if (o.instanceMatrix) b += o.instanceMatrix.array.byteLength; return b; };

  // 影子用的「只画深度」那几支：平常第一次画影子才编、当场等。照全城会投影子的东西分种类，一种送一支去编
  const depthM = [];   // 留着不能丢：丢了 three 会把编好的那几支也删掉，第一次开地图（影子盖整座岛）又要现场编
  function soonDepth() {
    const seen = new Set(), old = renderer.getRenderTarget(), side = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide }, fog = scene.fog; renderer.setRenderTarget(sun.shadow.map); scene.fog = null;   // 画影子那一趟没有雾，这样才是同一支
    scene.traverse((o) => {
      if (!o.castShadow || !(o.isMesh || o.isPoints || o.isLine) || !o.material) return;
      for (const m of mats(o)) {
        const c = o.customDepthMaterial, at = m.alphaToCoverage === true ? 0.5 : m.alphaTest, a = at > 0, A = o.geometry.attributes, sd = m.shadowSide ?? side[m.side];
        const k = [c ? c.uuid : '', o.isInstancedMesh ? (o.instanceColor ? 'I' : 'i') : o.isBatchedMesh ? 'b' : o.isSkinnedMesh ? 's' : '', a && m.map ? 'm' : '', a && m.alphaMap ? 'a' : '', a, sd, !!A.normal, !!A.uv, !!A.color, !!o.geometry.morphAttributes.position].join(); if (seen.has(k)) continue; seen.add(k);
        const d = Object.assign(c || new THREE.MeshDepthMaterial(), { side: sd, map: m.map, alphaMap: m.alphaMap, alphaTest: at }); if (!c) depthM.push(d);   // 这几样 three 画影子时也会照原来的材质改，先改好才是同一支
        const keep = [o.material, o.children]; o.material = d; o.children = NOKIDS; try { renderer.compile(o, camera, scene); } catch (e) { /* 编不了就照旧：第一次画影子时才编 */ } [o.material, o.children] = keep;
      }
    });
    renderer.setRenderTarget(old); scene.fog = fog;
  }

  // 全部先藏起来（图层 0）。extra＝不在场景里、但也要先传给显卡的（水面近处的网格）
  function hide(extra = []) {
    born = now(); scene.updateMatrixWorld(); const byPos = new Map(), deep = [];
    scene.traverse((o) => {
      if (o.isLight) { lights.push(o); return; } if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return; const m0 = o.layers.mask || (late ? late.take(o) : 0); if (!m0) return;
      const it = { o, mask: m0, b: bytes(o), d: 0, t: 0, done: false, dep: null }, p = o.geometry && o.geometry.attributes.position; items.push(it);
      if (o.userData.depthOnly) deep.push(it); else if (p) { const L = byPos.get(p); if (L) L.push(it); else byPos.set(p, [it]); }
      o.layers.mask = 0;
    });
    for (const it of deep) it.dep = byPos.get(it.o.geometry.attributes.position) || [];   // 先画深度的那一份：原来那件补好了才能放（不然那里会是一个看得到底色的洞）
    for (const o of extra) items.push({ o, mask: 1, b: bytes(o), d: 1e6, t: 0, done: false, dep: null, ghost: true });
  }

  // 好了没：着色器送去编了、而且编好了。没好的 0.1 秒后才再问一次
  function ok(it) {
    if (it.dep && it.dep.some((q) => !q.done)) return false; const t = now(); if (t < it.t) return false; let r = true;
    for (const m of mats(it.o)) { const P = m && renderer.properties.get(m).programs; if (m && (!P || !P.size)) { if (late && late.queued(m)) { r = false; break; } send(it.o); log.push([Math.round(t), 0, '没先送去编：' + (it.o.name || it.o.type) + ' ' + m.type, 0]); r = false; break; } } r = r && ready(it.o); if (!r) it.t = t + 100; return r || (boot && born > 0 && t - born > 60000);   // 开场最多等一分钟（以前也是），再不好就硬画
  }
  const used = new Set(), prog = (m) => renderer.properties.get(m).currentProgram, fresh = (it) => mats(it.o).some((m) => m && !used.has(prog(m)));
  function send(o) { const old = renderer.getRenderTarget(), k = o.children; o.children = NOKIDS; renderer.setRenderTarget(rt8); renderer.compile(o, camera, scene); renderer.setRenderTarget(old); o.children = k; }

  // 把这几件画进 8×8 的小图（＝顶点、贴图传给显卡），然后放出来。用真的场景（灯、雾、环境图都一样），只是孩子换成这几件：着色器才会是同一支
  function put(L) {
    const K = [scene.children, scene.matrixWorldAutoUpdate, scene.background, scene.onBeforeRender, scene.onAfterRender, camera.layers.mask], rt = renderer.getRenderTarget(), nu = renderer.shadowMap.needsUpdate;
    const s = L.map((it) => { const o = it.o, v = [o.visible, o.frustumCulled, o.children]; o.visible = true; o.frustumCulled = false; o.children = NOKIDS; o.layers.mask = it.mask; return v; });
    scene.children = [...lights, ...L.map((it) => it.o)]; scene.matrixWorldAutoUpdate = false; scene.background = null; scene.onBeforeRender = scene.onAfterRender = Z; camera.layers.mask = -1; renderer.shadowMap.needsUpdate = false;
    try { renderer.setRenderTarget(rt8); renderer.render(scene, camera); } finally {
      renderer.setRenderTarget(rt); renderer.shadowMap.needsUpdate = nu; [scene.children, scene.matrixWorldAutoUpdate, scene.background, scene.onBeforeRender, scene.onAfterRender, camera.layers.mask] = K;
      L.forEach((it, i) => { [it.o.visible, it.o.frustumCulled, it.o.children] = s[i]; it.done = true; for (const m of mats(it.o)) if (m) used.add(prog(m)); });
    }
  }

  // 现在看得到吗（wide＝多算一圈：走近、转头以前先补好）
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  function sphere(o) {
    if (o.isSprite) return null; const g = o.geometry; let s; if (o.boundingSphere !== undefined) { if (o.boundingSphere === null) o.computeBoundingSphere(); s = o.boundingSphere; } else { if (g.boundingSphere === null) g.computeBoundingSphere(); s = g.boundingSphere; }
    return s ? S.copy(s).applyMatrix4(o.matrixWorld) : null;
  }
  function look() {
    camera.updateMatrixWorld(); camera.getWorldPosition(V); M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); F.setFromProjectionMatrix(M); FM.setFromProjectionMatrix(M.multiply(MIR));   // FM＝湖面倒影里看得到的（把世界上下翻过来看）
    SC.copy(sun.shadow.camera, false); SC.position.copy(sun.position); SC.lookAt(sun.target.position); SC.updateMatrixWorld(); SC.updateProjectionMatrix(); FS.setFromProjectionMatrix(M.multiplyMatrices(SC.projectionMatrix, SC.matrixWorldInverse));   // 自己摆一台，不去动真的影子镜头
  }
  const away = (it) => { const s = sphere(it.o); return (it.d = s ? Math.max(0, s.center.distanceTo(V) - s.radius) : 0), s; };
  function inView(it, wide) {
    const o = it.o; if (it.ghost || it.dep || !shown(o) || (late && boot && mats(o).some((m) => m && late.queued(m)))) return false; const s = away(it); if (!o.frustumCulled || !s) return true;
    if (o.castShadow && renderer.shadowMap.enabled && FS.intersectsSphere(s)) return true; if (wide) s.radius = Math.max(0, s.radius) + it.d * 0.3 + 12; return F.intersectsSphere(s) || FM.intersectsSphere(s);
  }
  // 镜头是不是一下子跳到别处（开地图、换视角、换时间……没有转场盖着的那些）
  function jumped() { const k = key(), p = camera.position, j = k !== lastKey || cp.distanceToSquared(p) > 3600 || Math.abs(cq.dot(camera.quaternion)) < 0.9; lastKey = k; cp.copy(p); cq.copy(camera.quaternion); return j; }

  // 每一格、真的画之前叫一次。回 true＝这一格先别画（开场画面、转场还盖着，看得到的还没补齐）
  function frame() {
    if (all || api.hold) return false; const t0 = now(), cover = boot || warp(), cut = jumped(); if (off && boot) return whole(t0);
    if (items.length) {
      if (cover || cut) scene.updateMatrixWorld(); look();
      const L = items.filter((it) => inView(it, !cover && !cut)).sort((a, b) => a.d - b.d), lim = boot ? 40 : cover ? 20 : cut ? 1e9 : 9, big = cover || cut; let left = L.length, i = 0, shade = false;
      while (i < L.length && now() - t0 < lim) { const q = []; let b = 0; while (i < L.length && q.length < (big ? 10 : 2) && b < 4e6) { const it = L[i++]; if (ok(it)) { q.push(it); b += it.b; if (it.o.castShadow) shade = true; } } if (q.length) { put(q); left -= q.length; } }
      if (shade) renderer.shadowMap.needsUpdate = true;   // 影子图里要有它们
      if (L.length) items = items.filter((it) => !it.done); more = left; if (cover && left) { if (boot) { idle(t0); say(left); } spent += now() - t0; return true; } if (boot && !seen) { seen = true; say(0); mark('第一眼看得到的都搬好了'); }
    }
    if (open && !cover) rest(t0, cut); spent += now() - t0; return false;
  }
  // 开门前在等着色器的空档：先搬别的。第一次用到的着色器最花时间（显卡驱动那时候才真的做好它），所以每一支先挑最小的一件画过；开好以后补的时候就不会一顿一顿
  function idle(t0) {
    if (now() - t0 > 12 || window.__laterLazy) return; const L = items.filter((it) => !it.dep && !it.ghost).sort((a, b) => a.b - b.b); let hit = null;
    for (const it of L) if (fresh(it) && ok(it)) { hit = it; break; } if (!hit) for (const it of L) if (ok(it)) { hit = it; break; } if (hit) { put([hit]); items = items.filter((it) => !it.done); } else chore(t0);
  }
  // 这件东西有没有还没传给显卡的贴图：有就先单独传（一格传一张，不跟顶点挤在一起）
  function pic(it) {
    for (const m of mats(it.o)) { const U = m && renderer.properties.get(m).uniforms; if (U) for (const k in U) { const t = U[k] && U[k].value; if (t && t.isTexture && !t.isRenderTargetTexture && t.version > 0 && t.image && renderer.properties.get(t).__version !== t.version && !tried.has(t)) { tried.add(t); return t; } } } return null;
  }
  const tried = new WeakSet();
  // 其他的：由近到远，一格最多 4 毫秒、大约 3 MB；这一格没有东西好补才轮到杂事（别的时间的天空、反光图……一格做一样）
  //   显卡还没画完上一格就先不补（这时候传东西，主程式会停下来等它，量到过 0.1 秒）；最多连着让 8 格，不然慢的显卡永远补不完
  const gl = renderer.getContext(), isGL2 = !!gl.fenceSync; let fence = null, wait = 0, pace = 1, forced = false;
  //   pace＝显卡还在忙的时候让几格才硬补一次：硬补真的卡到（超过 14 毫秒）就多让几格，没卡就少让。以前固定让 8 格，大屏幕上显卡每一格都忙，补了一分多钟（2026-12-25）
  const free = () => { forced = false; if (!fence || gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED) { wait = 0; return true; } if (++wait > pace) { wait = 0; return (forced = true); } return false; };
  function rest(t0, cut) { if (cut || now() - t0 > 3 || !free()) return; const t1 = now(); fill(t0); if (forced) pace = now() - t1 > 14 ? Math.min(8, pace + 3) : Math.max(0, pace - 1); }
  function fill(t0) {
    if (items.length) {
      if (now() - order > 500) { order = now(); for (const it of items) if (!it.ghost) { away(it); if (it.dep) it.d = 0; } items.sort((a, c) => a.d - c.d); }
      let b = 0, did = 0; for (const it of items) { if (now() - t0 > 4 || b > 3e6) break; if ((did && b + it.b > 3e6) || !ok(it)) continue; const q0 = now(), x = pic(it); if (x) { if (did) break; renderer.initTexture(x); note(t0, q0, '贴图 ' + (it.o.name || it.o.type), 0); return; } put([it]); note(t0, q0, it.o.name || it.o.type, it.b); b += it.b; did++; }
      if (did) { items = items.filter((it) => !it.done); return; }
    }
    while (chore(t0) && now() - t0 < 4);   // 小事一格可以做好几样
  }
  function chore(t0) {
    const k = chores.findIndex((c) => !c.when || c.when()); if (k < 0) return false; const [c] = chores.splice(k, 1), q0 = now(); try { c.fn(); } catch (e) { console.warn('开好以后补的「' + c.name + '」没做成：' + e.message); } note(t0, q0, c.name, 0); return true;
  }
  const note = (t0, q0, name, b) => { const q = now() - q0; if (q > 12) log.push([Math.round(t0), Math.round(q), name, Math.round(b / 1024)]); };
  // ?later=0：照以前那样，全部补完才开门（着色器也全部等）
  function whole(t0) {
    while (now() - t0 < 40 && items.length) { const q = []; for (const it of items) if (q.length < 24 && ok(it)) q.push(it); if (!q.length) break; put(q); items = items.filter((it) => !it.done); }
    more = items.length; if (more) return true; const c = chores.shift(); if (c) { c.fn(); return true; } renderer.shadowMap.needsUpdate = true; return false;
  }
  // 开好以后才到的东西（迷宫区的大门）：一样先藏起来，背后一件一件传好、在小图上画过一次才露面；现在就看得到的，下一格先补它
  //   （2026-12-26 warm_check 抓到：以前第一次转头看到门，那一格才传 15 份顶点资料、显卡才准备，会顿一下）
  let told = false;
  function add(root) { root.updateMatrixWorld(true); root.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isLine) || !o.material || !o.layers.mask) return; send(o); items.push({ o, mask: o.layers.mask, b: bytes(o), d: 0, t: 0, done: false, dep: null }); o.layers.mask = 0; }); all = false; tail = 0; order = 0; }
  // 每一格画完叫一次：开门、全部补完各通知一次
  function after(onOpen, onAll) {
    if (all || api.hold) return; if (isGL2) { if (fence) gl.deleteSync(fence); fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); }
    if (boot) { if (++tail < 3) return; boot = false; open = true; tail = 0; window.__openAt = performance.now(); onOpen(); return; }   // 真的画过 3 格才开门
    if (items.length || chores.length) { tail = 0; return; } if (++tail < 6) return; all = true; rt8.dispose(); if (!told) { told = true; onAll(); }
  }
  const api = (window.__later = {
    hold: false, hide, add, soonDepth, frame, after, lights, chore: (name, fn, when) => { if (all) fn(); else chores.push({ name, fn, when }); }, get left() { return more; }, get boot() { return boot; }, items: () => items,
    probe: () => ({ boot, all, left: items.length, chores: chores.map((c) => c.name), view: more, mb: Math.round(items.reduce((a, it) => a + it.b, 0) / 1048576), ms: Math.round(spent), pace, wait: items.filter((it) => it.t > 0).length }),
  }); window.__laterLog = log;
  return api;
}
