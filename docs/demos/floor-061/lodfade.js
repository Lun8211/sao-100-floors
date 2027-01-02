// lodfade.js — 远近两份模型换的时候慢慢渐变（2026-12-27）
//   主画面每一点本来就分成四小格（抗锯齿用的）。换的那一秒里：新的那份先占一格、两格、三格……旧的刚好画剩下的那几格
//   → 不会有洞、不会叠在一起变亮，也不用改任何材质、不用重编着色器；没在换的时候一点都不多花
//   用法：show(网格或一整组, 要不要看得到)＝代替 .visible = …，回传「有没有变」；tick(镜头)＝每一格最前面叫一次
//   人一下子跳很远（传送）就直接换，不渐变；先画深度（depthfirst.js）那支看到 userData.fading 会先不画它
import * as THREE from 'three';
export const SEC = 0.9;
const live = new Set(), at = new THREE.Vector3(1e9, 0, 0); let snap = true, last = 0, after = null;
const part = (e) => Math.min(4, 1 + Math.floor(e * 4)) / 4;
function hook(m) {
  let s = m.userData.lf; if (!s) { s = m.userData.lf = { m, on: m.visible, e: 1, pre: null, post: null, raw: !Object.prototype.hasOwnProperty.call(m, 'onBeforeRender') };   /* raw＝本来没有别人挂东西：切格子的 leaf.js 还可以挂上去 */ }
  if (m.onBeforeRender !== s.pre) { const b = m.onBeforeRender; s.pre = m.onBeforeRender = function (r, ...q) { b.call(this, r, ...q); if (!m.userData.fading) return; const gl = r.getContext(); gl.enable(gl.SAMPLE_COVERAGE); gl.sampleCoverage(part(s.e), !s.on); }; }   // 别人后来又换过（切格子的 leaf.js）就再包一层
  if (m.onAfterRender !== s.post) { const a = m.onAfterRender; s.post = m.onAfterRender = function (r, ...q) { if (m.userData.fading) { const gl = r.getContext(); gl.disable(gl.SAMPLE_COVERAGE); } a.call(this, r, ...q); }; }
  return s;
}
const done = (s) => { s.e = 1; s.m.userData.fading = false; s.m.visible = s.on; live.delete(s); };
function one(m, on) {
  const s = hook(m); if (live.has(s)) { if (s.on === on) return false; done(s); } else s.on = m.visible; if (s.on === on) return false;
  s.on = on; if (snap || !m.isMesh) { done(s); return true; } m.visible = true; m.userData.fading = true; s.e = 0; live.add(s); return true;
}
export function show(o, on) { if (!o) return false; if (o.isMesh || !o.children.length) { const c = one(o, on); if (o.userData.lows) for (const k of o.userData.lows) one(k, on); return c; }   /* lows＝它的省面版（lowidx.js），跟着一起 */ let c = false; if (!o.visible) { for (const k of o.children) k.visible = false; o.visible = true; } for (const k of o.children) if (!k.userData.lfClone && !k.userData.lowOf) c = show(k, on) || c; return c; }
export const fading = () => live.size;
// 同一个网格只换「画哪一段」的（巨像、远的岩峰）：先留一份旧的在原地慢慢淡掉
export function range(m, a, n) {
  const g = m.geometry, d = g.drawRange; if (d.start === a && d.count === n) return false; if (m.userData.lows) { for (const k of m.userData.lows) range(k, 0, n === m.userData.cut ? k.userData.cut : k.userData.all); g.setDrawRange(a, n); return true; }   /* 有省面版的：换的时候人在几百米外，细的那份一格也没在画，不用渐变 */ if (snap || !m.visible || !Number.isFinite(d.count)) { g.setDrawRange(a, n); return true; }
  let o = m.userData.lfOld; if (!o) { const h = new THREE.BufferGeometry(); for (const k in g.attributes) h.setAttribute(k, g.attributes[k]); h.setIndex(g.index); h.boundingSphere = g.boundingSphere; h.boundingBox = g.boundingBox; o = m.userData.lfOld = new THREE.Mesh(h, m.material); o.name = m.name + '-旧'; o.matrixAutoUpdate = false; o.renderOrder = m.renderOrder; o.castShadow = false; o.receiveShadow = m.receiveShadow; o.frustumCulled = m.frustumCulled; o.visible = false; Object.assign(o.userData, { noMirror: true, lfClone: true }); m.parent.add(o); }
  o.matrix.copy(m.matrix); o.matrixWorldNeedsUpdate = true; const s = hook(o); if (live.has(s)) done(s); o.geometry.setDrawRange(d.start, d.count); o.visible = true; s.on = true; one(o, false); g.setDrawRange(a, n);
  const t = hook(m); if (live.has(t)) done(t); t.on = true; t.e = 0; m.userData.fading = true; live.add(t); return true;
}
export function tick(camera, dirty) {
  const n = performance.now(), dt = Math.min(0.1, (n - last) / 1000), p = camera.position; last = n; after = dirty || after; snap = p.distanceTo(at) > 30 || dt >= 0.1; at.copy(p); if (!live.size) return;
  let c = false; for (const s of [...live]) { s.e += dt / SEC; if (s.e >= 1 || snap) { if (!s.on && s.m.castShadow) c = true; done(s); } } if (c && after) after();
}
