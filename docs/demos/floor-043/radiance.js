import { T } from './kit.js';
import { bounce } from './crew.js';
import { ready, shelf, single, fetchLight } from './light.js';
import { moonlit, gloom } from './sky.js';
import { NX, NY, NZ, W, H, D } from './bounce.js';
import { step, tower, gate as waterGate } from './layout.js';
import { views } from './views.js';

// 以實際三角面建立局部體素。每個探針追蹤天光、直射遮擋與兩次漫反射。
// 把結果存成三維貼圖，轉動相機時沿用，不依賴螢幕上是否看得到反光面。
// 場景裡哪些東西會擋光或反光，整理成背景執行緒讀得懂的資料。送過而沒有變動的只送編號。
function ledger(scene) {
  const shapes = new WeakMap(),
    known = new WeakMap(),
    gone = [];
  // present 是上一次在場的。離場的在鏡像裡已經刪去，再出現時要重送。
  let serial = 0,
    present = new Set(),
    here = new Set();
  const forget = ({ target }) => {
    target.removeEventListener('dispose', forget);
    gone.push(shapes.get(target).id);
    shapes.delete(target);
  };
  const copy = (attr) => {
    if (!attr) return null;
    let { array } = attr;
    if (attr.isInterleavedBufferAttribute) {
      array = new Float32Array(attr.count * attr.itemSize);
      for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) array[i * attr.itemSize + k] = attr.getComponent(i, k);
      return { array, size: attr.itemSize, unit: false };
    }
    return { array: array.slice(), size: attr.itemSize, unit: attr.normalized };
  };
  const zone = new T.Box3(),
    ball = new T.Sphere();
  // 明顯不在範圍內的不必送。實際取樣還會逐件再判斷，這裡把外殼放寬到不會漏掉。
  const outside = (o) => {
    const { hull } = o.userData;
    if (hull) return !zone.intersectsBox(hull);
    if (o.isInstancedMesh) return false;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    ball.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
    ball.radius *= 3;
    return !zone.intersectsSphere(ball);
  };
  return function* (toCell) {
    const news = { ids: [], shapes: [], things: [], drop: gone.splice(0), toCell: toCell.toArray() },
      list = [];
    zone.set(new T.Vector3(), new T.Vector3(NX, NY, NZ)).applyMatrix4(toCell.clone().invert());
    scene.traverseVisible((o) => list.push(o));
    let work = 0;
    for (const o of list) {
      if (++work % 60 === 0) yield;
      const ember = o.userData.thermal;
      if (o.userData.lively) continue;
      if (!ember && (!o.isMesh || o.material.transparent || o.material.isShaderMaterial || !o.material.color)) continue;
      if (outside(o)) continue;
      const { geometry: geo, material: mat } = o,
        { position, color } = geo.attributes,
        tinted = color && !o.isInstancedMesh && !ember;
      let shape = shapes.get(geo);
      if (!shape || shape.version !== position.version) {
        if (shape) gone.push(shape.id);
        else geo.addEventListener('dispose', forget);
        shapes.set(geo, (shape = { id: ++serial, version: position.version, tinted: false }));
      }
      if (!shape.sent || (tinted && !shape.tinted)) {
        shape.sent = true;
        shape.tinted = tinted;
        const { boundingBox: b, boundingSphere: s } = geo;
        news.shapes.push({
          id: shape.id,
          position: copy(position),
          color: tinted ? copy(color) : null,
          index: copy(geo.index),
          box: b && [...b.min, ...b.max],
          ball: s && [...s.center, s.radius],
        });
      }
      const at = o.matrixWorld.elements,
        rows = o.isInstancedMesh ? o.instanceMatrix : null,
        tint = mat.color ?? { r: 0, g: 0, b: 0 },
        mark = [shape.id, o.count, rows?.version, o.instanceColor?.version, tint.r, tint.g, tint.b, mat.metalness, !!mat.map, mat.alphaTest].join();
      let last = known.get(o);
      if (!last || last.mark !== mark || last.rows !== rows || last.at.some((v, i) => v !== at[i])) {
        last = { id: last?.id ?? ++serial, mark, rows, at: at.slice() };
        known.set(o, last);
        last.fresh = true;
      }
      news.ids.push(last.id);
      if (last.fresh || !last.there) {
        news.things.push({
          id: last.id,
          shape: shape.id,
          world: at.slice(),
          count: o.count,
          matrix: rows && rows.array.slice(0, o.count * 16),
          color: o.instanceColor && o.instanceColor.array.slice(0, o.count * 3),
          ember,
          leaf: mat.alphaTest > 0.1,
          mat: { tint: [tint.r, tint.g, tint.b], metalness: mat.metalness, map: !!mat.map },
        });
        last.fresh = false;
      }
      last.there = true;
      here.add(last);
    }
    for (const o of present) if (!here.has(o)) o.there = false;
    [present, here] = [here, present];
    here.clear();
    return news;
  };
}
// 取樣交給專屬的執行緒。開不起來或中途出錯，就在主執行緒的空檔算同一份程式。
function sampler(scene) {
  let collect = ledger(scene),
    worker = null,
    serial = 0,
    spare = null,
    turn = Promise.resolve();
  const waiting = new Map();
  // 帳目一次只能有一份在記，前一份送出才輪到下一份。
  const inTurn = (run) => (turn = turn.then(run, run));
  const fallback = (toCell, lit, alive) =>
    inTurn(async () => {
      const [{ mirror }, { refine, march }] = await Promise.all([import('./voxel.js'), import('./bounce.js')]);
      if (!spare) {
        collect = ledger(scene);
        spare = mirror();
      }
      const news = await gently(collect(toCell)),
        cells = await gently(spare(news), alive);
      return cells && lit ? refine(cells, march({ cells, ...lit })) : cells;
    });
  const fail = (why) => {
    if (worker === false) return;
    console.warn('[floor-043] light sampling', why);
    worker?.terminate();
    worker = false;
    for (const { retry } of waiting.values()) retry();
    waiting.clear();
  };
  const hire = () => {
    try {
      worker = new Worker(new URL('./voxel-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data: { id, out, error } }) => {
        if (error) return fail(error);
        waiting.get(id)?.done(out);
        waiting.delete(id);
      };
      worker.onerror = (e) => {
        e.preventDefault();
        fail(e.message);
      };
    } catch (e) {
      fail(e);
    }
  };
  return async (toCell, lit = null, alive = () => true) => {
    if (worker === null) hire();
    const input = worker && (await inTurn(() => gently(collect(toCell))));
    if (!worker) return fallback(toCell, lit, alive);
    return new Promise((done) => {
      const id = serial++,
        cargo = [];
      for (const { position, color, index } of input.shapes) for (const a of [position, color, index]) if (a) cargo.push(a.array.buffer);
      for (const { matrix, color } of input.things) for (const a of [matrix, color]) if (a) cargo.push(a.buffer);
      waiting.set(id, { done, retry: () => done(fallback(toCell, lit, alive)) });
      worker.postMessage({ id, input: { lit, ...input } }, cargo);
    });
  };
}
// 每次只用幾毫秒，其餘時間留給畫面。
async function gently(job, alive = () => true) {
  while (alive()) {
    const end = performance.now() + 2.5;
    do {
      const step = job.next();
      if (step.done) return step.value;
    } while (performance.now() < end);
    await new Promise((next) => setTimeout(next, 6));
  }
  return null;
}
function volumes({ smooth, moment, daylight }) {
  const volume = (buffer) => {
    const tex = new T.Data3DTexture(buffer, W, H, D);
    tex.format = T.RGBAFormat;
    tex.type = T.UnsignedByteType;
    tex.minFilter = tex.magFilter = T.LinearFilter;
    tex.needsUpdate = true;
    return tex;
  };
  return { radiance: volume(smooth), direction: volume(moment), sky: volume(daylight) };
}
export function probes(scene, footY = () => 0) {
  const cache = new Map(),
    uniforms = {
      radianceVolume: { value: null },
      skyVolume: { value: null },
      directionVolume: { value: null },
      probeSize: { value: new T.Vector3() },
      probeTransform: { value: new T.Matrix4() },
      worldInverse: { value: new T.Matrix4() },
      gloom,
      probeGain: { value: 1 },
      // 跟著鏡頭走的第二份。probeMix 從 0 到 1 時由前一份換成這一份。
      radianceNext: { value: null },
      skyNext: { value: null },
      directionNext: { value: null },
      probeSizeNext: { value: new T.Vector3(1, 1, 1) },
      probeTransformNext: { value: new T.Matrix4() },
      probeGainNext: { value: 1 },
      probeMix: { value: 0 },
    };
  const keyLight = scene.children.find((o) => o.isDirectionalLight);
  const sample = sampler(scene),
    solving = new Map(),
    failed = new Set();
  let wake = () => {},
    roaming = false;
  // 日照方向偏過約十度才重算。
  const aspect = () => {
    const d = keyLight.position.clone().sub(keyLight.target.position).normalize();
    return [d.x, d.y, d.z].map((v) => Math.round(v * 5)).join('/');
  };
  const probe = new T.Vector3(),
    inBox = ({ unit }, p) => {
      probe.copy(p).applyMatrix4(unit);
      return Math.min(probe.x, probe.y, probe.z, 1 - probe.x, 1 - probe.y, 1 - probe.z) > -0.06;
    };
  // 夜裡的光偏藍，仍歸入點燈的那一套。預先算好的只有日暮版，取用時調暗；其餘當場照月光算。
  const lampTime = () => !!moonlit.value || keyLight.color.b < 0.24;
  // 塔裡和天坑不取樣，直接用天光。天坑的地形會動，算好的也不準。
  const bare = (id) => ['T02', 'T03', 'T04'].includes(id);
  const regionKey = (id) => id + '-' + lampTime() + scene.userData.lightRegion + (moonlit.value ? '-night' : '');
  // 取出局部體素和光源。之後的追蹤不再讀取場景，可以交給背景執行緒。
  // 走到沒有專屬範圍的地方時，以鏡頭為中心取樣。站得越高，範圍越大。
  function around(camera, tile) {
    const high = Math.min(3.2, 1 + Math.max(0, camera.position.y - footY(camera.position) - 4) / 26),
      span = [66 * high, 33 * high, 66 * high],
      way = camera.getWorldDirection(new T.Vector3()).setY(0).multiplyScalar(span[0] * 0.14),
      hub = camera.position.clone().add(way);
    if (tile) hub.set(tile.x, camera.position.y, tile.z);
    hub.y = Math.max(footY(hub) - 1.5, camera.position.y - span[1] * 0.75) + span[1] / 2;
    const unit = new T.Matrix4()
      .makeScale(1 / span[0], 1 / span[1], 1 / span[2])
      .multiply(new T.Matrix4().makeTranslation(span[0] / 2 - hub.x, span[1] / 2 - hub.y, span[2] / 2 - hub.z));
    return { unit, span, hub, local: new T.Matrix4() };
  }
  function lighting(local) {
    const { x, y, z } = keyLight.position.clone().sub(keyLight.target.position).transformDirection(local),
      { r, g, b } = keyLight.color.clone().multiplyScalar(keyLight.intensity / Math.PI);
    return { sun: { x, y, z }, light: { r, g, b }, evening: lampTime() };
  }
  const cellsOf = (unit) => new T.Matrix4().makeScale(NX, NY, NZ).multiply(unit);
  function survey(camera, id, light = false) {
    const free = /^[FEW]/.test(id) || id === 'shop';
    const gate = id === 'S03' || id === 'S05',
      plaza = id === 'C01';
    const local = new T.Matrix4().makeRotationY(
      free ? 0 : plaza ? 0 : id === 'C02' ? step * 2 : step,
    );
    const range =
      id === 'W02'
        ? 186
        : id === 'F02' || id === 'F05'
          ? 125
          : id.startsWith('W')
            ? 77
            : id === 'shop'
              ? 40
              : 48;
    const span = free
      ? [range, range * 0.62, range]
      : id === 'T01'
          ? [96, 114, 88]
          : id === 'S06'
            ? [64, 29, 118]
            : id === 'C02'
              ? [44, 21, 54]
              : id === 'S02'
                ? [32, 16, 34]
                : id === 'S04'
                  ? [194, 410, 190]
                  : gate
                    ? [130, 74, 88]
                    : plaza
                      ? [58, 20, 66]
                      : [56, 19, 69];
    const anchor = camera.position
      .clone()
      .addScaledVector(camera.getWorldDirection(new T.Vector3()), range * 0.233);
    const start = free
      ? [anchor.x - range / 2, anchor.y - range * 0.23, anchor.z - range / 2]
      : id === 'T01'
          ? [-48, -4, -tower - 44]
          : id === 'S06'
            ? [-32, -2, -waterGate]
            : id === 'C02'
              ? [-22, -2, -waterGate - 12]
              : id === 'S02'
                ? [-16, -5, -waterGate - 24]
                : id === 'S04'
                  ? [-97, -12, -tower - 51]
                  : gate
                    ? [-65, -7, -tower + 30]
                    : plaza
                      ? [-29, -1, -48]
                      : [-28, -1, -177];
    const unit = new T.Matrix4()
      .makeScale(1 / span[0], 1 / span[1], 1 / span[2])
      .multiply(new T.Matrix4().makeTranslation(...start.map((q) => -q)))
      .multiply(local);
    if (light) return { unit, span };
    // 取樣可能早於第一次繪製，新加入的物件要先算好位置。
    scene.updateMatrixWorld();
    return { unit, span, local };
  }
  // alive 有給時分批取樣，畫面照常更新；中途換了時段就作罷。
  async function solve({ unit, span, local }, alive) {
    const lit = lighting(local),
      cells = await sample(cellsOf(unit), null, alive);
    return cells && (!alive || alive()) ? bounce({ cells, ...lit, span }) : null;
  }
  // 跟著鏡頭走的間接光。離開中心一段路就在背景另算一份，算好以後漸漸換過去。
  let active = null,
    coming = null,
    job = 0,
    since = 0;
  const parted = (field, p) => Math.hypot(p.x - field.hub.x, p.z - field.hub.z) > field.span[0] * 0.27 || Math.abs(p.y - field.hub.y) > field.span[1] * 0.62;
  // 固定街廓的探針在世界座標烘焙，動物和玩家不寫入體素。每頁沿用原本的密度及反射次數。
  // 頁距 16 米，體積寬 66 米，兩頁重疊 50 米。折返時可直接取回同一份資料。
  const pages = new Map();
  function blendTo(field) {
    if (field === coming) return;
    const now = performance.now();
    if (field === active) {
      if (coming) {
        // 邊界折返時反向淡入，保留此刻兩份光照的權重。
        [active, coming] = [coming, active];
        since = now - Math.max(0, 900 - (now - since));
      }
      return;
    }
    drop(coming);
    coming = field;
    since = now;
  }
  function keepPage(field) {
    pages.set(field.key, field);
    if (pages.size <= 8) return;
    for (const [key, page] of pages) {
      if (page === active || page === coming) continue;
      pages.delete(key);
      for (const tex of Object.values(page.tex)) tex.dispose();
      break;
    }
  }
  function stream(camera, mood, city) {
    const p = camera.position, latest = coming ?? active;
    const tile = city && p.y - footY(p) <= 4 ? { x: Math.round(p.x/16)*16, z: Math.round(p.z/16)*16 } : null;
    if (tile) mood += '/' + scene.userData.townLight;
    const key = tile && [mood, tile.x, tile.z].join('/');
    const covered = latest?.hub && latest.mood === mood && !parted(latest, p);
    if (covered && (!tile || latest.key === key)) return;
    // 跨過半頁先計算，走出目前覆蓋區後才切換。反向走時不套用先前的預取結果。
    if (key && pages.has(key)) {
      if (covered) return;
      const page = pages.get(key);
      pages.delete(key);
      pages.set(key, page);
      job++;
      streaming = null;
      blendTo(page);
      return;
    }
    if (streaming && streaming.mood === mood && (key ? key === streaming.key : !parted(streaming, p))) return;
    const area = Object.assign(around(camera, tile), { mood, key }), mine = ++job;
    streaming = area;
    (async () => {
      const tex = await sample(cellsOf(area.unit), { ...lighting(area.local), span: area.span }, () => mine === job);
      if (mine !== job) return;
      streaming = null;
      if (!tex) return;
      const field = { tex: volumes(tex), ...area, gain: 1, own: !key };
      if (key) keepPage(field);
      else blendTo(field);
      wake();
    })().catch((e) => {
      console.error('[floor-043] radiance', e);
      if (mine === job) streaming = null;
    });
  }
  let streaming = null;
  function drop(field) {
    if (field?.own) for (const data of Object.values(field.tex)) data.dispose();
  }
  function load(field, tail) {
    const u = (name) => uniforms[name + tail].value;
    uniforms['probeGain' + tail].value = field ? field.gain : 0;
    if (!field) return;
    u('probeTransform').copy(field.unit);
    u('probeSize').fromArray(field.span);
    const names = tail ? ['radianceNext', 'directionNext', 'skyNext'] : ['radianceVolume', 'directionVolume', 'skyVolume'];
    names.forEach((n, k) => (uniforms[n].value = [field.tex.radiance, field.tex.direction, field.tex.sky][k]));
  }
  function keep(key, tex, { unit, span }) {
    if (cache.size >= 12) {
      const oldest = cache.keys().next().value;
      for (const data of Object.values(cache.get(oldest).tex)) data.dispose();
      cache.delete(oldest);
    }
    cache.set(key, { tex: volumes(tex), unit, span });
  }
  // 這時能用哪一份存檔。花海和五境的取樣範圍跟著鏡頭，只有站在入口、場景未受擊時才適用。
  function onShelf(camera, id) {
    const name = shelf(id, keyLight.color.b < 0.24);
    if (!name || !/^[FW]/.test(id)) return name;
    if (single[id] && keyLight.color.getHex() !== single[id]) return null;
    const { eye, target } = views.find((v) => v.id === id),
      at = new T.Vector3(...eye),
      way = new T.Vector3(...target).sub(at).normalize();
    const entry =
      camera.position.distanceTo(at) < 0.001 &&
      camera.getWorldDirection(new T.Vector3()).distanceTo(way) < 0.0001;
    return entry && /^$|-0-0$/.test(scene.userData.lightRegion || '') ? name : null;
  }
  // 存檔已讀到就直接採用，不必再取樣。
  function adopt(key, camera, id) {
    const name = onShelf(camera, id);
    if (!ready.has(name)) return false;
    keep(key, ready.get(name), survey(camera, id, true));
    return true;
  }
  // 有存檔但還沒讀到就等它，讀不到才當場計算。
  async function gain(key, camera, id, alive) {
    const name = onShelf(camera, id);
    if (name) {
      const area = survey(camera, id, true);
      if (await fetchLight(name)) {
        if (!cache.has(key)) keep(key, ready.get(name), area);
        // 另一個時段也先讀好，切換日暮時不必停下來算。
        for (const evening of [false, true]) fetchLight(shelf(id, evening));
        return;
      }
    }
    const area = survey(camera, id),
      tex = await solve(area, alive);
    if (!tex) return;
    globalThis.floor43Bake?.(key, tex);
    if (!cache.has(key)) keep(key, tex, area);
  }
  return {
    uniforms,
    // 這個機位有沒有現成的間接光。日暮那份一併先讀，切換時不必停下來算。
    async baked(id) {
      const evening = lampTime();
      if (!shelf(id, evening)) return false;
      const found = await Promise.all([fetchLight(id + '-day'), fetchLight(id + '-dusk')]);
      return found.every(Boolean);
    },
    // 進入新機位時，趁著色器編譯先算好，不佔用畫面執行緒。
    ahead(camera, id) {
      const key = regionKey(id);
      if (cache.has(key) || adopt(key, camera, id)) return null;
      if (!solving.has(key)) solving.set(key, gain(key, camera, id).finally(() => solving.delete(key)));
      return solving.get(key);
    },
    // 每幀呼叫。roamed 表示鏡頭已離開選單進場的地方。回傳 true 表示還在換，要接著畫。
    prepare(camera, id, roamed = false) {
      uniforms.worldInverse.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
      const key = regionKey(id);
      // 停在入口時切換日暮或夜晚，這個機位的那一份在背景算好再換上。
      if (!roamed && !bare(id) && !cache.has(key) && !adopt(key, camera, id) && !solving.has(key) && !failed.has(key))
        solving.set(
          key,
          gain(key, camera, id, () => regionKey(id) === key)
            .catch((e) => {
              failed.add(key);
              console.error('[floor-043] radiance', e);
            })
            .finally(() => {
              solving.delete(key);
              wake();
            }),
        );
      // 廣場日間、黃昏已有高密度烘焙資料。只有在內圈且光源相符時才直接採用。
      const p = camera.position, city = id === 'C01' && roamed;
      const baked = city && scene.userData.townBaked && Math.abs(p.x) <= 16 &&
        p.z >= -35 && p.z <= 5 && p.y >= 0 && p.y < 7 && ready.has(onShelf(camera, id));
      if (baked && !cache.has(key)) adopt(key, camera, id);
      const own = (roamed && !baked) || bare(id) ? null : cache.get(key);
      let next = null;
      if (own) own.seat ??= camera.position.clone();
      if (own && (inBox(own, camera.position) || own.seat.distanceTo(camera.position) < 12)) {
        // 進場的地方有現成的一份，優先採用。
        next = own.field ??= { tex: own.tex, unit: own.unit, span: own.span };
        own.field.gain = moonlit.value && shelf(id, true) ? 0.3 : 1;
      } else if (!bare(id) && (roamed || own || failed.has(key)) && camera.position.y - footY(camera.position) < 90) stream(camera, lampTime() + '-' + moonlit.value + '-' + aspect(), city);
      if (next) {
        if (streaming && !streaming.key) {
          job++;
          streaming = null;
        }
        // 剛進場直接換上，途中走回來才漸變。
        if (!active || !roaming) {
          if (next !== coming) drop(coming);
          if (next !== active) drop(active);
          [active, coming] = [next, null];
        } else blendTo(next);
      }
      roaming = roamed || !next;
      const mix = coming ? Math.min(1, (performance.now() - since) / 900) : 0;
      if (mix >= 1) {
        drop(active);
        [active, coming] = [coming, null];
      }
      load(bare(id) ? null : active, '');
      load(coming, 'Next');
      uniforms.probeMix.value = coming ? mix : 0;
      return !!coming;
    },
    // 背景算好新的一份時通知主程式重畫。
    set wake(fn) {
      wake = fn;
    },
    // 換到另一個機位，舊的不再沿用。
    reset() {
      job++;
      streaming = null;
      drop(coming);
      drop(active);
      active = coming = null;
      roaming = false;
      for (const page of pages.values()) for (const tex of Object.values(page.tex)) tex.dispose();
      pages.clear();
    },
  };
}
export const probeShader = `
uniform highp sampler3D radianceVolume,directionVolume,skyVolume,radianceNext,directionNext,skyNext;
uniform vec3 probeSize,probeSizeNext;
uniform float probeGain,probeGainNext,probeMix,gloom;
uniform mat4 probeTransform,probeTransformNext,worldInverse;
vec3 diffuseField(vec3 color,vec3 world){
 vec3 wx=dFdx(world),wy=dFdy(world);
 // 兩份之間按雜點比例交替，前後幾幀疊起來就是平順的漸變。
 bool other=probeMix>fract(52.9829189*fract(dot(gl_FragCoord.xy+floor(probeMix*61.)*5.588,vec2(.06711056,.00583715))));
 mat4 unit=other?probeTransformNext:probeTransform;
 vec3 size=other?probeSizeNext:probeSize;
 float gain=other?probeGainNext:probeGain;
 vec3 q=(unit*vec4(world,1.)).xyz;
 vec3 edge=min(q,1.-q);
 float inside=smoothstep(0.,.13,min(edge.x,min(edge.y,edge.z)));
 vec3 n=cross(mat3(unit)*wx*size,mat3(unit)*wy*size); n*=inversesqrt(max(1.e-18,dot(n,n)));
 if(inside<=0.||gain<=0.)return color;
 #define FIELD(a,b,v) (other?textureLod(b,v,0.):textureLod(a,v,0.))
 vec3 samplePos=q+n*vec3(.017,.035,.015);
 vec4 moment=FIELD(directionVolume,directionNext,samplePos);
 // 減少牆內探針穿透背光面。
 vec3 farther=samplePos+n*vec3(.022,.046,.02);
 vec4 light=mix(FIELD(radianceVolume,radianceNext,farther),FIELD(radianceVolume,radianceNext,samplePos),moment.w);
 vec3 axis=(moment.xyz*255.-128.)/127.;
 // 陰天沒有曬熱的牆和地，回光弱一些。
 vec3 indirectDiffuse=light.rgb*.5*gain*(1.-.32*gloom)*clamp(1.+1.52*dot(axis,n),.28,1.88);
 vec3 approxAlbedo=sqrt(clamp(color*1.35,0.,1.));
 float luma=dot(color,vec3(.2126,.7152,.0722));
 vec4 sky=FIELD(skyVolume,skyNext,samplePos);
 vec3 bent=(255.*sky.rgb-128.)/127.;
 float openness=clamp(.54*sky.w+1.2*dot(bent,n),0.,1.);
 vec3 skylight=mix(vec3(.72,.675,.605),vec3(.996,1.024,1.052),openness);
 vec3 lit=color*skylight+indirectDiffuse*(.03+approxAlbedo)*1.29;
 return mix(color,lit,inside*(1.-smoothstep(.18,.77,luma)));
}`;
