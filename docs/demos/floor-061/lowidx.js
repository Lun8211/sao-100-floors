// lowidx.js — 小岛、广场上不会动的东西，远了换省面版（2026-12-28）
//   省面版只换编号、不加点：三张比较短的编号表先在电脑上算好（bake/low_bake.mjs → data/low_a.bin），颜色、法线、花纹座标、材质全部沿用原来的
//   一样东西照 40 米一格挑（leaf.js）：60 米内照旧，60～220 米差 5 厘米的、220～750 米差 18 厘米的、750 米外差 60 厘米的——都不到一个像素（层主的窗一米外 1061 点高）
//   交界那一圈两份都在、粗的往后推，不会有缝，也不会突然跳；影子 110 米内用差 5 厘米的、外面用差 18 厘米的（影子图一格 16 厘米）；湖面倒影 300 米内用差 18 厘米的、外面用差 60 厘米的（那张图只有三分之一大，又被水波揉糊）
//   形状跟存档对不上（改过程式没重算、别家浏览器算出来差太多）→ 照旧画细的，画面一样，只是花显卡
import * as THREE from 'three';
import { loadGround } from './groundbin.js';

const DIST = [60, 220, 750], MIR = 300, SHD = 110, PTS = 24, TOL = 6;
// 认形状：几个点、几个编号、抽 24 个点的位置（公分）。点的号码一样、位置差 6 公分以内就算同一个（各家浏览器算 sin、cos 最后一位会不一样，不能要求一字不差）
export function sigOf(p, st, ni) { const n = p.length / st, q = []; for (let k = 0; k < PTS; k++) { const i = Math.floor(((k + 0.5) / PTS) * n) * st; for (let c = 0; c < 3; c++) q.push(Math.round(p[i + c] * 100)); } return { n, ni, q }; }
export function same(p, st, ni, s) { const n = p.length / st; if (n !== s.n || ni !== s.ni) return false; for (let k = 0; k < PTS; k++) { const i = Math.floor(((k + 0.5) / PTS) * n) * st; for (let c = 0; c < 3; c++) if (!(Math.abs(p[i + c] * 100 - s.q[k * 3 + c]) <= TOL)) return false; } return true; }
export function buildLows({ url, cut, pass, zoom }) {
  let T = null, P = null; const list = [], bad = [], on = !!(cut && cut.on);
  const load = () => P || (P = on ? loadGround([url]).then((r) => { T = r && r.meta && r.meta.sig ? r : null; if (!T) console.warn('省面的编号表没载到：照旧画细的'); return !!T; }).catch(() => false) : Promise.resolve(false));
  const typed = (a) => { let hi = 0; for (let i = 0; i < a.length; i++) if (a[i] > hi) hi = a[i]; return hi > 65534 ? Uint32Array.from(a) : Uint16Array.from(a); };
  // m＝网格（名字要跟存档里的一样）；at0＝它摆在哪（见 leaf.js 的 add）；from＝几米外开始省（没写＝60）。做好回 true；存档里没有、对不上回 false（那就照旧自己去切小格）
  function pair(m, { at0 = null, from = DIST[0], key = m.name } = {}) {
    const g = m.geometry, a = g && g.attributes.position; if (!on || !T || !a || a.isInterleavedBufferAttribute || !T.meta.sig[key] || m.userData.lows) return false; if (!g.index) { const n = a.count, I = n > 65535 ? new Uint32Array(n) : new Uint16Array(n); for (let i = 0; i < n; i++) I[i] = i; g.setIndex(new THREE.BufferAttribute(I, 1)); }
    if (!same(a.array, a.itemSize, g.index.count, T.meta.sig[key])) { if (!bad.includes(key)) { bad.push(key); console.warn('省面的编号表跟「' + key + '」对不上：照旧画细的'); } return false; }
    const lv = T.meta.lv[key], K = [1, 2, 3].filter((k) => lv[k - 1]); if (!K.length) return false; if (!g.boundingSphere) g.computeBoundingSphere(); const D = (k) => (k === 1 ? from : Math.max(from, DIST[k - 1])) * zoom(), cast = m.castShadow, dr = g.drawRange.count, lows = [];
    const c1 = K[0] === 1 || /-far|-wide/.test(key) ? lows : m, near = c1 === lows ? K[0] : 0, two = K.includes(2) && near !== 2;   // 影子：近的那份是谁（0＝细的）、远的要不要另外用 2
    K.forEach((k, i) => {
      const s = new THREE.BufferGeometry(); for (const n in g.attributes) s.setAttribute(n, g.attributes[n]); s.setIndex(new THREE.BufferAttribute(typed(T[key + '#' + k]), 1)); s.boundingSphere = g.boundingSphere.clone(); if (g.boundingBox) s.boundingBox = g.boundingBox.clone();
      const o = new THREE.Mesh(s, m.material), nx = K[i + 1]; o.name = m.name + '（省' + k + '）'; o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); o.matrixAutoUpdate = m.matrixAutoUpdate; o.matrix.copy(m.matrix); o.matrixWorld.copy(m.matrixWorld); o.receiveShadow = m.receiveShadow; o.castShadow = false; o.renderOrder = m.renderOrder; o.frustumCulled = m.frustumCulled; o.visible = m.visible; if (m.customDepthMaterial) o.customDepthMaterial = m.customDepthMaterial;
      Object.assign(o.userData, { lowOf: m, farLod: true, all: lv[k - 1][0], cut: lv[k - 1][1] }); if (m.userData.noMirror) o.userData.noMirror = true; if (m.userData.cut && dr === m.userData.cut) s.setDrawRange(0, o.userData.cut);
      m.parent.add(o); cut.add(o, { at0, seg: m.userData.cut ? o.userData.cut : 0, zone: { get lo() { return D(k); }, get over() { return D(k); }, get hi() { return nx ? D(nx) : 1e9; } }, shade: two ? (k === near ? { hi: SHD } : k === 2 ? { lo: SHD } : null) : null, mir: k === 2 && nx ? { hi: MIR } : k === 3 && K.includes(2) ? { lo: MIR } : null }); lows.push(o);
    });
    cut.add(m, { at0, seg: m.userData.cut || 0, zone: { get hi() { return D(K[0]); } }, shade: two && !near ? { hi: SHD } : null }); g.index.needsUpdate = true; m.userData.lows = lows;
    if (cast) { const c = near ? lows[0] : m; m.castShadow = c === m; c.castShadow = true; if (two) lows[K.indexOf(2)].castShadow = true; }
    if (!m.userData.noMirror) { const w = K.includes(2) ? lows.filter((o, i) => K[i] >= 2) : [lows[lows.length - 1]]; pass.swap('m', [m, ...lows].filter((o) => !w.includes(o))); } else pass.swap('m', lows);   // 倒影
    list.push(m); return true;
  }
  // 只有「很远版」（差 60 公分）的大东西：城墙、水门、修道院、岩峰。近的那份照旧（clump.js 一小堆一小堆挑）；main 米外、湖面倒影 mir 米外整件换成很远版。两份都一直在场，各自看这一趟该不该画
  const FAR = [], bb = new THREE.Box3();
  function far(m, { key = m.name, main = DIST[2], mir = MIR } = {}) {
    const g = m.geometry, a = g && g.attributes.position; if (!on || !T || !a || a.isInterleavedBufferAttribute || m.userData.away || !m.userData.cells) return false; const lv = T.meta.lv[key]; if (!lv || !lv[2] || lv[2][0] < 300) return false;   /* 整个比 60 公分还小的碎石：不换（换了就整个不见） */
    if (!same(a.array, a.itemSize, g.index ? g.index.count : a.count, T.meta.sig[key])) { if (!bad.includes(key)) { bad.push(key); console.warn('省面的编号表跟「' + key + '」对不上：照旧画细的'); } return false; }
    const s = new THREE.BufferGeometry(); for (const n in g.attributes) s.setAttribute(n, g.attributes[n]); s.setIndex(new THREE.BufferAttribute(typed(T[key + '#3']), 1)); if (!g.boundingSphere) g.computeBoundingSphere(); s.boundingSphere = g.boundingSphere.clone(); if (!g.boundingBox) g.computeBoundingBox(); s.boundingBox = g.boundingBox.clone();
    m.updateWorldMatrix(true, false); const o = new THREE.Mesh(s, m.material), q = { m, o, box: bb.copy(g.boundingBox).applyMatrix4(m.matrixWorld).clone(), main, mir, on: false, mi: false }, only = (k) => ({ get lo() { return q[k] ? 0 : 1e9; } }), e = m.matrixWorld.elements;
    o.name = m.name + '（很远）'; o.position.copy(m.position); o.quaternion.copy(m.quaternion); o.scale.copy(m.scale); o.matrixAutoUpdate = m.matrixAutoUpdate; o.matrix.copy(m.matrix); o.matrixWorld.copy(m.matrixWorld); o.receiveShadow = m.receiveShadow; o.castShadow = m.castShadow; o.renderOrder = m.renderOrder; o.visible = m.visible; if (m.customDepthMaterial) o.customDepthMaterial = m.customDepthMaterial;
    Object.assign(o.userData, { lowOf: m, farLod: true }); m.parent.add(o); cut.add(o, { at0: Math.abs(e[0] - 1) + Math.abs(e[5] - 1) + Math.abs(e[10] - 1) + Math.abs(e[12]) + Math.abs(e[13]) + Math.abs(e[14]) < 1e-9 ? null : e.slice(), zone: only('on'), mir: only('mi'), shade: only('on') }); if (m.userData.wrapLow) m.userData.wrapLow(o);
    m.userData.away = q; FAR.push(q); pick(q); return true;
  }
  const pick = (q) => { const d = q.box.distanceToPoint(EYE), z = zoom(); q.on = d > q.main * z * (q.on ? 0.97 : 1); q.mi = d > q.mir * z * (q.mi ? 0.97 : 1); if (q.o.visible !== q.m.visible) q.o.visible = q.m.visible; }, EYE = new THREE.Vector3(1e9, 0, 0);
  // 每一格、画之前叫一次：别的地方直接改了 m.visible（没走 lodfade 的 show）→ 省面的那几份跟着
  const tick = (cam) => { if (cam) { EYE.copy(cam.position); for (const q of FAR) pick(q); } for (const m of list) for (const o of m.userData.lows) if (o.visible !== m.visible && !m.userData.fading && !o.userData.fading) o.visible = m.visible; };
  return { load, pair, far, tick, list, bad, zoom, from: DIST[0], get ok() { return !!T; } };
}
