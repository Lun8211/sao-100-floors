// gilded-materials.js — 賭場與地下鬥技場共用的室內材質：黑漆描金、螺鈿虹彩、黑曜石玻璃、酒紅絲絨、重金、硃砂漆。
// 反射來自一張自製的小型暗室環境圖（幾條金色燈帶），只算一次；測試環境沒有 renderer 就略過。
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
export const GILDED = { // 色票：底、金、香檳、猩紅（只給 UI）沿用 A2 規格；其餘為本層自訂
  ink: 0x0e0608, obsidian: 0x120a10, gold: 0xd4af37, goldDeep: 0xb88a44, goldPale: 0xf0d79a, wine: 0x5a0f20, wineDeep: 0x2e0710, cinnabar: 0xa3241c, nacre: 0xd8dce6, ivory: 0xf4efe6,
};
function canvas(THREE, w, h, draw, repeat, srgb = true) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (repeat) t.repeat.set(...repeat); return t;
}
const rng = (seed) => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/** 捲草紋：主莖正弦起伏，每個波谷長出一捲渦卷與葉片。描金與螺鈿共用。 */
function acanthus(x, w, h, { stroke, leaf, y0 = h / 2, amp = h * .2, waves = 2, lw = 3 }) {
  x.lineCap = 'round'; x.strokeStyle = stroke; x.lineWidth = lw;
  const Y = (px) => y0 + Math.sin(px / w * Math.PI * 2 * waves) * amp;
  x.beginPath(); for (let px = 0; px <= w; px += 4) px ? x.lineTo(px, Y(px)) : x.moveTo(px, Y(px)); x.stroke();
  for (let i = 0; i < waves * 2; i++) { const cx = (i + .5) * w / (waves * 2), s = i % 2 ? -1 : 1, cy = Y(cx) - s * amp * 1.05, R = amp * .82;
    x.beginPath(); for (let t = 0; t <= 1; t += .03) { const a = s * (1.57 + t * 8.2), r = R * (1 - t * .86); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } x.lineWidth = lw * .85; x.stroke();
    x.fillStyle = leaf; for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283, r = R * .34; x.beginPath(); x.ellipse(cx + Math.cos(a) * r, cy + Math.sin(a) * r, R * .2, R * .09, a, 0, 7); x.fill(); }
    for (const q of [-1, 1]) { const lx = cx + q * R * 1.25; x.save(); x.translate(lx, Y(lx)); x.rotate(q * s * .9); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(R * .3, -R * .28, R * .75, 0); x.quadraticCurveTo(R * .3, R * .18, 0, 0); x.fill(); x.restore(); } }
}

let cached = null;
export function createGildedMaterials(THREE, renderer = null) {
  if (cached) { if (renderer && !cached.env) cached.attach(renderer); return cached; }
  const R = rng(7070), gold = hex(GILDED.gold), pale = hex(GILDED.goldPale);
  const lacquerTex = canvas(THREE, 512, 512, (x, w, h) => { // 黑漆描金
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#1a0c11'); g.addColorStop(.5, '#0c0507'); g.addColorStop(1, '#180a10'); x.fillStyle = g; x.fillRect(0, 0, w, h);
    acanthus(x, w, h * .5, { stroke: gold, leaf: 'rgba(240,215,154,.9)', y0: h * .25, amp: h * .1, lw: 3.4 }); acanthus(x, w, h * .5, { stroke: 'rgba(184,138,68,.8)', leaf: 'rgba(212,175,55,.75)', y0: h * .75, amp: h * .085, waves: 3, lw: 2.4 });
    x.fillStyle = gold; x.fillRect(0, 0, w, 9); x.fillRect(0, h * .5 - 4, w, 7); x.fillStyle = pale; x.fillRect(0, 14, w, 2); x.fillRect(0, h * .5 + 8, w, 2);
    for (let i = 0; i < 700; i++) { x.fillStyle = `rgba(240,215,154,${R() * .32})`; x.fillRect(R() * w, R() * h, 1.4, 1.4); } });
  const cinnabarTex = canvas(THREE, 512, 512, (x, w, h) => { // 硃砂漆：菱格開光
    x.fillStyle = '#8f1d18'; x.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${R() < .5 ? '40,4,6' : '214,70,48'},.05)`; x.beginPath(); x.ellipse(R() * w, R() * h, 30 + R() * 70, 8 + R() * 20, R() * 3, 0, 7); x.fill(); }
    x.strokeStyle = 'rgba(212,175,55,.85)'; for (const [k, lw] of [[0, 4], [11, 1.4]]) { x.lineWidth = lw; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const cx = (i + .5) * w / 2, cy = (j + .5) * h / 2, r = w / 4 - 8 - k; x.beginPath(); x.moveTo(cx, cy - r); x.quadraticCurveTo(cx + r * .32, cy - r * .32, cx + r, cy); x.quadraticCurveTo(cx + r * .32, cy + r * .32, cx, cy + r); x.quadraticCurveTo(cx - r * .32, cy + r * .32, cx - r, cy); x.quadraticCurveTo(cx - r * .32, cy - r * .32, cx, cy - r); x.stroke(); } }
    x.fillStyle = pale; for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) for (const o of [0, .5]) for (let p = 0; p < 8; p++) { const a = p / 8 * 6.283, cx = (i + o) * w / 2, cy = (j + o) * h / 2; x.beginPath(); x.ellipse(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15, 12, 4, a, 0, 7); x.fill(); } });
  const velvetTex = canvas(THREE, 256, 256, (x, w, h) => { for (let i = 0; i < w; i++) { const s = .5 + .5 * Math.sin(i / w * Math.PI * 12); x.fillStyle = `rgb(${48 + s * 84 | 0},${6 + s * 13 | 0},${15 + s * 23 | 0})`; x.fillRect(i, 0, 1, h); } for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(255,190,190,${R() * .06})`; x.fillRect(R() * w, R() * h, 1, 2); } });
  const nacreTex = canvas(THREE, 512, 512, (x, w, h) => { // 螺鈿：黑漆底上拼貼碎貝，貝片編碼成淺色，虹彩由 shader 加
    x.fillStyle = '#0b0608'; x.fillRect(0, 0, w, h); const S = 64;
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const cx = (i + .5) * S, cy = (j + .5) * S; if ((i + j) % 2) { for (let p = 0; p < 8; p++) { const a = p / 8 * 6.283; x.fillStyle = `hsl(${190 + R() * 130},${22 + R() * 20}%,${70 + R() * 18}%)`; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a - .3) * 24, cy + Math.sin(a - .3) * 24); x.lineTo(cx + Math.cos(a) * 30, cy + Math.sin(a) * 30); x.lineTo(cx + Math.cos(a + .3) * 24, cy + Math.sin(a + .3) * 24); x.fill(); } }
      else for (let k = 0; k < 4; k++) { const a = k * 1.571 + .785; x.fillStyle = `hsl(${150 + R() * 170},${20 + R() * 22}%,${66 + R() * 20}%)`; x.save(); x.translate(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15); x.rotate(a); x.fillRect(-9, -4, 18, 8); x.restore(); }
      x.strokeStyle = 'rgba(212,175,55,.6)'; x.lineWidth = 1.6; x.strokeRect(i * S + .8, j * S + .8, S - 1.6, S - 1.6); } });
  const obsidianTex = canvas(THREE, 1024, 1024, (x, w, h) => { // 黑曜石玻璃地坪：流動紅暈＋細金縫
    x.fillStyle = '#0d0609'; x.fillRect(0, 0, w, h); x.filter = 'blur(14px)'; for (let i = 0; i < 46; i++) { x.strokeStyle = `rgba(${R() < .7 ? '120,16,26' : '60,24,74'},${.12 + R() * .2})`; x.lineWidth = 8 + R() * 34; x.beginPath(); let px = R() * w, py = R() * h; x.moveTo(px, py); for (let k = 0; k < 4; k++) { px += (R() - .5) * 380; py += (R() - .5) * 380; x.quadraticCurveTo(px + (R() - .5) * 200, py + (R() - .5) * 200, px, py); } x.stroke(); } x.filter = 'none';
    const T = w / 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const cx = (i + .5) * T, cy = (j + .5) * T; if ((i + j) % 2) { x.fillStyle = 'rgba(96,12,20,.42)'; x.fillRect(i * T, j * T, T, T); } x.strokeStyle = 'rgba(212,175,55,.75)'; x.lineWidth = 3; x.strokeRect(i * T, j * T, T, T); x.lineWidth = 1.3; x.strokeRect(i * T + 12, j * T + 12, T - 24, T - 24); x.fillStyle = 'rgba(224,190,96,.85)'; for (let p = 0; p < 4; p++) { const a = p * 1.571 + .785; x.beginPath(); x.ellipse(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26, 24, 6, a, 0, 7); x.fill(); } } });

  const S = (o) => new THREE.MeshStandardMaterial(o);
  const m = {
    gold: S({ color: 0xe0b24a, metalness: .92, roughness: .26, emissive: 0x3a2406, emissiveIntensity: .35 }), goldSoft: S({ color: 0xb88a44, metalness: .85, roughness: .42, emissive: 0x2a1804, emissiveIntensity: .3 }),
    lacquer: S({ color: lacquerTex ? 0xffffff : GILDED.ink, map: lacquerTex, roughness: .14, metalness: .12 }), ink: S({ color: 0x140a0e, roughness: .1, metalness: .1 }),
    cinnabar: S({ color: cinnabarTex ? 0xffffff : GILDED.cinnabar, map: cinnabarTex, roughness: .24, metalness: .08 }), velvet: S({ color: velvetTex ? 0xffffff : GILDED.wine, map: velvetTex, roughness: .88, side: THREE.DoubleSide }),
    wine: S({ color: 0x6a1226, roughness: .82, side: THREE.DoubleSide }), obsidian: S({ color: obsidianTex ? 0xffffff : GILDED.obsidian, map: obsidianTex, roughness: .06, metalness: .22 }),
    nacre: S({ color: nacreTex ? 0xffffff : GILDED.nacre, map: nacreTex, roughness: .18, metalness: .1 }), glow: S({ color: 0xffd9a0, emissive: 0xffa94d, emissiveIntensity: 2.1, roughness: .5 }), ember: S({ color: 0x3a0c10, emissive: 0x7a1418, emissiveIntensity: .8, roughness: .9 }),
  };
  // 絲絨邊緣泛光：越側看越亮；螺鈿虹彩：視角越斜色相越轉。都是一行餘弦，成本很低。
  const patch = (mat, key, code) => { mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${code}`); }; mat.customProgramCacheKey = () => 'f007-' + key; };
  const sheen = 'totalEmissiveRadiance += vec3(.34, .05, .09) * pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 2.6) * .55;';
  patch(m.velvet, 'velvet', sheen); patch(m.wine, 'velvet', sheen);
  patch(m.nacre, 'nacre', `{ float lum = dot(diffuseColor.rgb, vec3(.33)); float vn = dot(normalize(vNormal), normalize(vViewPosition)); vec3 iri = .5 + .5 * cos(6.2832 * (vec3(0.0, .33, .67) + vn * 1.7 + diffuseColor.b * .9 ${nacreTex ? '+ vMapUv.x * .35 + vMapUv.y * .22' : ''})); float shellMask = smoothstep(.28, .55, lum); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .45 + iri * .55, shellMask); totalEmissiveRadiance += iri * shellMask * .1; }`);
  cached = { ...m, all: m, env: null, textures: { lacquerTex, cinnabarTex, velvetTex, nacreTex, obsidianTex },
    attach(r) { // 暗室環境圖：一圈金燈＋兩道長燈帶＋頂光，讓黑漆與玻璃有東西可映
      if (cached.env || !THREE.PMREMGenerator) return; const sc = new THREE.Scene(), pm = new THREE.PMREMGenerator(r), basic = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide });
      sc.background = new THREE.Color(0x090406); const add = (g, c, k, p, look) => { const o = new THREE.Mesh(g, basic(c, k)); o.position.set(...p); if (look) o.lookAt(0, 0, 0); sc.add(o); };
      for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; add(new THREE.PlaneGeometry(1.1, 5), i % 2 ? 0xffb35c : 0xc8283a, i % 2 ? 5 : 1.6, [Math.cos(a) * 14, 2.5 + (i % 3), Math.sin(a) * 14], true); }
      add(new THREE.CircleGeometry(3.4, 24), 0xffe2b0, 9, [0, 14, 0], true); add(new THREE.PlaneGeometry(18, .7), 0xffc777, 4, [0, 8, -12], true); add(new THREE.PlaneGeometry(18, .7), 0xffc777, 4, [0, 8, 12], true); add(new THREE.CircleGeometry(20, 24), 0x240a10, 1, [0, -6, 0], true);
      cached.env = pm.fromScene(sc, .02).texture; pm.dispose();
      for (const [k, v] of Object.entries({ gold: 1.5, goldSoft: 1.2, lacquer: .8, ink: .9, cinnabar: .55, obsidian: 1.0, nacre: .8 })) { m[k].envMap = cached.env; m[k].envMapIntensity = v; m[k].userData.envBase = v; m[k].userData.indoor = true; m[k].needsUpdate = true; }
    } };
  if (renderer) cached.attach(renderer);
  return cached;
}
