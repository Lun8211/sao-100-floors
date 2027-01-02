// 找王的流程：穿過鐵閘進迷宮 → 打倒巡邏隊長問情報 → 推出王在哪一處 → 潛進獸道 → 王的場地。
// 規則在 hunt.js、迷宮在 maze.js，名字與配置由各層的 lairdata.js 給。第 16、33 層共用同一份。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { createHunt } from './hunt.js';

const TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, hyp = Math.hypot;
/** 路線每公尺取一點，再磨掉折角 */
function smooth(path, step = 1) {
  if (!path || path.length < 2) return path || []; let p = path; for (let n = 0; n < 2; n++) p = p.map((q, i) => { const a = p[Math.max(0, i - 2)], b = p[Math.min(p.length - 1, i + 2)]; return i && i < p.length - 1 ? [(a[0] + q[0] * 2 + b[0]) / 4, (a[1] + q[1] * 2 + b[1]) / 4] : q; });
  const out = [p[0]]; let left = step; for (let i = 1; i < p.length; i++) { let [x, z] = p[i - 1]; const [x1, z1] = p[i]; let d = hyp(x1 - x, z1 - z); while (d >= left && d > 0) { x += (x1 - x) / d * left; z += (z1 - z) / d * left; d -= left; out.push([x, z]); left = step; } left -= d; } out.push(p[p.length - 1]); return out;
}
/** 王拖行過的痕跡：水面（或地面）上一條深色的寬痕，加上停在上面、沿路往前飛的螢火蟲。各一次繪製 */
function createTrail(scene, ground, { n = 84, color = 0xd2f56e, mud = 0x0c0f08, len = 46, low = 0, lift = .035, crawl = 0 } = {}) {
  const floorAt = (x, z) => Math.max(low, ground(x, z)); // low：水面高度，痕跡浮在水上；lift：離地多高；crawl：1 為蟲子爬過的足印與尾溝，0 為整片拖痕
  const rows = len * 2 + 1, rp = new Float32Array(rows * 9), ru = new Float32Array(rows * 6), ri = [], rg = new THREE.BufferGeometry(); for (let i = 0; i < rows; i++) for (let k = 0; k < 3; k++) { ru[i * 6 + k * 2] = k - 1; ru[i * 6 + k * 2 + 1] = i * .5; if (i && k) { const a = i * 3 + k; ri.push(a - 4, a - 1, a - 3, a - 3, a - 1, a); } } rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('uv', new THREE.BufferAttribute(ru, 2)); rg.setIndex(ri); rg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const rm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { uC: { value: new THREE.Color(mud) }, uA: { value: 0 }, uO: { value: 0 }, uL: { value: len }, uK: { value: crawl } }, vertexShader: 'varying vec2 v;varying float d;void main(){v=uv;vec4 p=modelViewMatrix*vec4(position,1.);d=-p.z;gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 uC;uniform float uA,uO,uL,uK;varying vec2 v;varying float d;float h(float x){return fract(sin(x*127.1)*43758.5);}float n(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f);}void main(){float s=v.y+uO,x=v.x+(n(s*.7)-.5)*.34,w=.74+(n(s*1.3+9.)-.5)*.3,e=smoothstep(w,w-.42,abs(x)),g=.72+.28*n(x*9.+n(s*.8)*2.)*n(s*2.2+4.),c=smoothstep(uL,uL-10.,v.y)*smoothstep(0.,2.,v.y)*smoothstep(44.,20.,d);float q=abs(x),k=s*1.8+(x>0.?.5:0.)+q*.55,f=fract(k)-.5,t=smoothstep(.17,.05,q)*(.6+.4*n(s*5.));t=max(t,smoothstep(.34,.12,length(vec2((q-.52)*1.15,f*.8))));t=max(t,smoothstep(.2,.06,length(vec2((q-.82)*1.5,f*.7))));gl_FragColor=vec4(uC,mix(e*g*.66,max(t*.7,e*g*.16),uK)*c*uA);}' }), rib = new THREE.Mesh(rg, rm); rib.frustumCulled = false; rib.renderOrder = 4; rib.visible = false; rib.name = 'drag'; scene.add(rib);
  const lay = p => { for (let i = 0; i < rows; i++) { const s = Math.min(p.length - 1.001, i * .5), a = Math.floor(s), f = s - a, A = p[a], B = p[a + 1], Z = p[Math.max(0, a - 1)], Y = p[Math.min(p.length - 1, a + 2)], tx = Y[0] - Z[0], tz = Y[1] - Z[1], l = hyp(tx, tz) || 1, x = A[0] + (B[0] - A[0]) * f, z = A[1] + (B[1] - A[1]) * f; for (let k = 0; k < 3; k++) { const o = (k - 1) * 1.15, X = x - tz / l * o, Q = z + tx / l * o, j = (i * 3 + k) * 3; rp[j] = X; rp[j + 1] = floorAt(X, Q) + lift; rp[j + 2] = Q; } } rg.attributes.position.needsUpdate = true; };
  const pos = new Float32Array(n * 3), key = new Float32Array(n), g = new THREE.BufferGeometry(); for (let i = 0; i < n; i++) key[i] = (i * .618) % 1; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('key', new THREE.BufferAttribute(key, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Color(color) }, uA: { value: 0 }, uP: { value: 600 } }, vertexShader: 'attribute float key;uniform float uT,uP;varying float vA;void main(){vec4 p=modelViewMatrix*vec4(position,1.);float b=.5+.5*sin(uT*(2.+key*3.)+key*40.);vA=(.35+.65*b)*smoothstep(46.,26.,-p.z)*smoothstep(1.2,3.,-p.z);gl_PointSize=clamp(uP*(.15+.09*key)/max(.1,-p.z),3.5,38.);gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 uC;uniform float uA;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);gl_FragColor=vec4(mix(uC,vec3(1.,1.,.86),pow(a,7.))*(a*a*a*.8+pow(a,9.)*2.4)*vA*uA,1.);}' });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 6; o.visible = false; o.name = 'trail'; scene.add(o); let line = null;
  return { set(p, from = 0) { line = p; rib.visible = !!p; if (p) { lay(p); rm.uniforms.uO.value = from; } }, get on() { return o.visible; }, update(dt, T, h) {
    const u = m.uniforms; u.uA.value += ((line ? 1.5 : 0) - u.uA.value) * Math.min(1, dt * 2); rm.uniforms.uA.value = u.uA.value / 1.5; o.visible = u.uA.value > .02; if (!o.visible || !line) return; u.uT.value = T; u.uP.value = h; const L = Math.min(line.length - 1, 46);
    for (let i = 0; i < n; i++) { const s = ((i / n * 46 + T * (1 + key[i] * .7)) % 46), k = Math.min(L, s), a = Math.floor(k), f = k - a, A = line[a], B = line[Math.min(line.length - 1, a + 1)], w = key[i] * TAU, x = A[0] + (B[0] - A[0]) * f + Math.sin(T * .9 + w * 3) * .5 * (.3 + key[i]), z = A[1] + (B[1] - A[1]) * f + Math.cos(T * .7 + w * 5) * .5 * (.3 + key[(i * 7) % n]); pos[i * 3] = x; pos[i * 3 + 1] = s > L ? -20 : floorAt(x, z) + .35 + key[(i * 3) % n] * .9 + Math.sin(T * 1.7 + w) * .14; pos[i * 3 + 2] = z; }
    g.attributes.position.needsUpdate = true; } };
}

/**
 * @param {object} C 主程式給的接口：L、tr、P、save、persist、world、stage、sound、vfx、toast、card、after、say、drawQuest、warp、refill、loot、spawnMob、removeMob、mobs、scene、floorAt、stop
 * @param {object} D 樓層資料，見 lairdata.js
 */
export function createLair(C, D) {
  const { L, tr, P, save, persist, world, sound, vfx, toast, card, mobs } = C, { maze, camp, gate, arena, line, text: X, dens, posts, curtains } = D, say = (k, ...a) => (a.length ? tr(X[k])(...a) : tr(X[k])), mapc = { bg: ['#20291f', '#1b221c'], way: '#d9f07c', post: '#8e2f1f', den: '#1d5870', edge: '#a4dcea', camp: '#2f6b52', glyph: [L('營', 'C'), L('哨', 'P'), L('潭', 'W')], ...D.map };
  const FX = { chip: 0x5c7a3a, cut: c => vfx.splash(c.x, c.z, 1.3), dive: () => { sound.play('splash'); vfx.splash(P.pos.x, P.pos.z, 1.6); }, fall: c => { c.node.position.y = c.y0 - c.fall * c.fall * 6.5; }, ...D.fx?.(C) };
  const hunt = createHunt({ dens, patrols: posts.map(p => p.id), get: () => save.hunt, set: h => { save.hunt = h; persist(); } }), trail = createTrail(C.scene, C.floorAt, D.trail), pack = [], den = id => dens.find(d => d.id === id), post = id => posts.find(p => p.id === id), name = q => tr(q.name);
  let inside = false, busy = false, chart = null, flow = null, way = null, wayT = 0, seeT = 0, mapT = 0, px = 0, pz = 0, hinted = false; const near = (x, z, r) => hyp(P.pos.x - x, P.pos.z - z) < r;
  const chasing = () => save.step === D.step && !save.cleared, king = () => (hunt.answer ? den(hunt.answer) : null), door = d => [d.pool[0] - d.u * 5.4, d.pool[1] - d.v * 5.4];

  // ── 轉場 ──
  function cut(mid) { if (busy) return; busy = true; C.stop(); P.inv = Math.max(P.inv, 1.5); C.stage.cut(() => { mid(); follow(); }).then(() => { busy = false; P.inv = Math.max(P.inv, 1); }); }
  /** 依主角所在位置切換場景；直接搬動主角的測試也走這裡 */
  function follow() {
    const now = P.pos.z < line; if (now === inside) return; inside = now; world.setRegion(now ? 1 : 0); px = P.pos.x; pz = P.pos.z;
    if (now) { hunt.start(); sync(); chart ||= maze.chart(3, D.chart); for (const s of [...D.squads, ...D.loners]) if (!(s.captain && (hunt.has('caps', s.pack) || save.cleared))) put(s); } else { keep(); trail.set(null); for (const m of [...pack]) if (mobs.includes(m)) C.removeMob(m); pack.length = 0; }
  }
  const put = s => { const q = s.captain && post(s.pack), m = C.spawnMob({ ...s, tag: q ? (X.rank ? tr(X.rank) : L('隊長・', 'Captain ')) + tr(q.captain) : '' }); m.see = false; m.lost = 0; m.stuck = 0; pack.push(m); if (q) { const o = new THREE.Object3D(); D.flag?.(o, m.kind); m.c.group.children[0].add(o); m.off = world.attach(world.lair.flag, o, { near: 18, max: 60 }); } return m; };
  /** 走過的地圖寫進存檔 */
  const keep = () => { const h = hunt.state; if (!h) return; const s = maze.dump(); if (s !== h.map) { h.map = s; persist(); } };
  /** 依存檔還原藤幕與地圖 */
  function sync() { maze.load(save.hunt?.map || ''); for (const c of curtains) { c.off = hunt.has('cuts', c.id); c.hp = 3; c.fall = c.off ? 1 : 0; c.node.visible = !c.off; } flow = way = null; }
  const arrive = () => C.warp(...camp.spawn), outside = () => C.warp(...gate.out);
  function enter() { cut(() => { const first = !hunt.state; hunt.start(); arrive(); C.after(.9, () => { if (first) card(say('title'), say('first'), '', 9); C.drawQuest(); }); }); }
  function dive(d) {
    const r = hunt.enter(d.id); if (r === 'early') { toast(say('early'), 4); return; } FX.dive();
    if (r === 'right') cut(() => { C.warp(...arena.in); C.drawQuest(); toast(say('right'), 3); });
    else cut(() => { const w = D.wash; C.warp(w.x, w.z, w.yaw); toast(say('wrong'), 4); for (const k of [-1, 1]) { const m = put({ kind: w.kind, x: w.x + k * 3.4, z: w.z - 2.6, temp: true, leash: 14 }); m.t = 1.2; m.state = 'rest'; m.aggro = true; m.see = true; } });
  }

  // ── 情報 ──
  const mark = id => { const p = post(id); card(say('map'), p ? say('mapPost', tr(p.name)) : say('mapDen', name(den(id))), '', 4.5); sound.play('ui'); C.drawQuest(); };
  /** 怪物倒下時由主程式呼叫 */
  function killed(m) {
    const s = m.home; if (s.captain) {
      const was = hunt.ready, c = hunt.captain(s.pack); if (!c) { toast(`${say('loot')}${L('。', '. ')}${C.loot(120)}`, 4); return; } const n = hunt.left.length; sound.play('win2'); card(say('clue'), tr(D.feats[c.f].clue[c.yes ? 0 : 1]), say('still', n), 8); C.drawQuest();
      if (!was && hunt.ready) { const d = king(); C.after(1.2, () => { sound.play('good'); card(say('solved'), say('solvedAt', name(d)), '', 8); C.drawQuest(); wayT = 0; }); } return; }
    if (s.temp) return; if (s.pack || s.lone) { const h = hunt.state; if (!h) return; h.kills++; persist(); if (h.kills % 2 === 1) { const id = hunt.note(); if (id) C.after(.7, () => mark(id)); } }
    else if ((D.scout.call ? D.scout(m) : m.kind === D.scout) && save.step >= D.step - 1 && !save.cleared && !m.summoned) { hunt.start(); const id = hunt.note('post'); if (id) C.after(.7, () => mark(id)); }
  }
  /** 迷宮裡看不看得到主角：每 0.15 秒算一次。跟丟三秒就放棄，回不了家就直接歸位 */
  function watch(m, d, dt) {
    if ((m.look0 = (m.look0 || Math.random() * .15) - dt) < 0) { m.look0 = .15; m.see = d < 30 && maze.clear(m.pos.x, m.pos.z, P.pos.x, P.pos.z); } if (m.see) { m.lost = m.stuck = 0; return; }
    m.lost += dt; if (m.lost > 3) m.aggro = false; if (!m.aggro && d > 18 && hyp(m.pos.x - m.home.x, m.pos.z - m.home.z) > 11) { if ((m.stuck += dt) > 5) { m.stuck = 0; m.pos.set(m.home.x, 0, m.home.z); } } else m.stuck = 0;
  }
  /** 倒下的地方現在看不看得到：看得到就先別讓牠回來 */
  const sees = m => maze.clear(m.home.x, m.home.z, P.pos.x, P.pos.z);
  /** 同時出手的最多兩隻，其他的繞著等 */
  const crowded = m => { let n = 0; for (const q of pack) if (q !== m && !q.dead && (q.state === 'tell' || q.state === 'strike')) n++; return n > 1; };
  /** 還沒砍開的藤幕：當成打得到、但不會自動瞄準的東西 */
  const foes = () => (inside ? curtains.filter(c => !c.off && near(c.x, c.z, 7)).map(c => ({ x: c.x, z: c.z, y: 1.6, r: 1.6, prop: true, m: c, hit() { c.hp--; c.shake = 1; sound.play('hit'); vfx.chips(c.x, C.floorAt(c.x, c.z) + 1.7, c.z, 16, FX.chip, 1.2); if (c.hp > 0) return; c.off = true; hunt.mark('cuts', c.id); flow = null; FX.cut(c); toast(say('cut')); } })) : []);

  // ── 互動 ──
  function target() {
    if (busy) return null; const T = (id, k, run) => ({ kind: 'lair', o: { id }, text: say(k), run });
    if (!inside) return save.cleared && near(...gate.side, 2.2) ? T('maze', 'again', () => cut(arrive)) : null;
    const b = camp.board; if (b && near(b.x, b.z, 2.1)) return T('board', 'board', board); if (near(...camp.supply, 1.9)) return T('supply', 'supply', () => { C.refill(); sound.play('heal'); toast(say('supplied')); });
    for (const c of D.caches) if (near(c.x, c.z, 1.9) && !hunt.has('boxes', c.id)) return T('box', 'box', () => { hunt.mark('boxes', c.id); sound.play('good'); toast(C.loot(180, 1), 3.5); const id = hunt.note(); if (id) C.after(1.2, () => mark(id)); });
    if (chasing()) for (const d of dens) if (near(...d.hole, 3.6)) return T('dive', 'dive', () => dive(d)); return null;
  }
  function board() { const q = []; if (hunt.state?.found && chasing()) q.push([say('straight'), () => cut(() => { C.warp(...arena.in); C.drawQuest(); })]); q.push([say('leave'), () => cut(outside)]); C.say({ pos: P.pos }, say('boardName'), say('boardText'), q); }

  function update(dt, T) {
    follow(); const x0 = px, z0 = pz, x = px = P.pos.x, z = pz = P.pos.z; for (const c of curtains) if (c.fall < 1 || c.shake > 0) { c.shake = Math.max(0, (c.shake || 0) - dt * 3); if (c.off) { c.fall = Math.min(1, c.fall + dt * 1.1); c.node.visible = c.fall < 1; } c.node.rotation.z = Math.sin(T * 34) * .03 * c.shake; FX.fall(c); }
    const G = world.lair.plug; if (G) G.visible = !save.cleared; trail.update(dt, T, innerHeight); if (busy || P.dead) return;
    if (!inside) { trail.set(null); if (chasing() && world.door.k > .4 && Math.abs(x - gate.x) < gate.half && hyp(x - x0, z - z0) < 4) { if (z0 > gate.south && z <= gate.south) enter(); else if (z0 < gate.north && z >= gate.north) { const d = den(hunt.state?.den) || dens[0], [a, b] = door(d); cut(() => C.warp(a, b, d.yaw + Math.PI)); } } return; }
    if (z > camp.mouth && Math.abs(x - camp.x) < 3) { cut(outside); return; }
    maze.reveal(x, z, 11); if ((mapT += dt) > 6) { mapT = 0; keep(); }
    if ((seeT -= dt) < 0) { seeT = .25; for (const d of dens) if (near(d.x, d.z, d.r + 1.5) && !hunt.has('seen', d.id) && maze.clear(x, z, d.x, d.z)) { const list = d.feats.map((f, i) => tr(D.feats[i][f ? 'yes' : 'no'])).join(L('、', ', ')); hunt.see(d.id); sound.play('ui'); card(say('found', name(d)), list, hunt.clues.length && chasing() ? say(hunt.fits(d.id) ? 'fits' : 'clash') : '', 6); }
      if (!hinted) for (const c of curtains) if (!c.off && near(c.x, c.z, 4)) { hinted = true; toast(say('veil'), 3.5); } }
    if ((wayT -= dt) < 0) { wayT = .35; const d = chasing() && king(); if (d) { flow ||= maze.flow(...door(d)); way = smooth(flow(x, z)); trail.set(way.length > 3 ? way : null, 600 - way.length); } else { way = null; trail.set(null); } }
  }
  /** 任務要指向哪裡 */
  function goal() {
    if (!inside) return hyp(P.pos.x - arena.x, P.pos.z - arena.z) < arena.r ? null : { x: gate.x, z: gate.south }; const d = king(); if (d) return { x: d.pool[0], z: d.pool[1] };
    return posts.filter(p => hunt.has('notes', p.id) && !hunt.has('caps', p.id)).sort((a, b) => hyp(a.x - P.pos.x, a.z - P.pos.z) - hyp(b.x - P.pos.x, b.z - P.pos.z))[0] || null;
  }
  const quest = () => { const h = hunt.state; if (hyp(P.pos.x - arena.x, P.pos.z - arena.z) < arena.r || h?.found) return say('toKill'); if (!h || (!inside && !h.caps.length)) return say('toGate'); return hunt.ready ? say('toDive', name(king())) : say('toFind') + say('left', hunt.left.length); };

  // ── 地圖：小地圖與日誌裡的大圖共用 ──
  function plot(g, W, k, T, wide) {
    const M = wide ? { x: maze.x, z: maze.z } : { x: P.pos.x, z: P.pos.z }, u = (x, z) => [(x - M.x) * k + W / 2, (z - M.z) * k + W / 2], c = chart.draw(), s = maze.half * 2 * k, [a, b] = u(maze.x - maze.half, maze.z - maze.half); g.fillStyle = mapc.bg[wide ? 1 : 0]; g.fillRect(0, 0, W, W); g.drawImage(c, a, b, s, s); const R = wide ? 1e9 : W / 2 - 13;
    const spot = (x, z, r, fill, edge, glyph, clampR) => { let [p, q] = u(x, z); const dx = p - W / 2, dy = q - W / 2, d = hyp(dx, dy); if (d > R) { if (!clampR) return; p = W / 2 + dx / d * R; q = W / 2 + dy / d * R; } g.beginPath(); g.arc(p, q, r, 0, TAU); g.fillStyle = fill; g.fill(); g.strokeStyle = edge; g.lineWidth = 1.4; g.stroke(); if (glyph) { g.fillStyle = '#f3ebda'; g.font = `700 ${r * 1.25}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(glyph, p, q + r * .06); } };
    if (way) { g.strokeStyle = mapc.way; g.lineWidth = wide ? 2.4 : 3; g.setLineDash([2, 6]); g.lineCap = 'round'; g.beginPath(); way.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo'](...u(x, z))); g.stroke(); g.setLineDash([]); }
    const r = wide ? 14 : 10; spot(camp.x, camp.z, r, mapc.camp, '#e8cb82', mapc.glyph[0]); for (const c of D.caches) if (!hunt.has('boxes', c.id) && maze.known(c.x, c.z)) spot(c.x, c.z, wide ? 6 : 5, '#d8a84a', '#2a2014');
    for (const p of posts) { const done = hunt.has('caps', p.id); if (done || hunt.has('notes', p.id) || maze.known(p.x, p.z)) spot(p.x, p.z, r, done ? '#4a4f48' : mapc.post, done ? '#8d917f' : '#ffb58a', mapc.glyph[1]); }
    const me = king()?.id; for (const d of dens) if (hunt.known(d.id) || d.id === me) { const off = hunt.clues.length && !hunt.fits(d.id), hot = d.id === me; if (hot) { const [p, q] = u(d.x, d.z); if (hyp(p - W / 2, q - W / 2) < R) { g.beginPath(); g.arc(p, q, r + 5 + Math.sin(T * 4) * 2, 0, TAU); g.strokeStyle = '#ffd86a'; g.lineWidth = 2; g.stroke(); } } spot(d.x, d.z, r, off ? '#3b4448' : hot ? '#9c6a10' : mapc.den, off ? '#7b8687' : mapc.edge, mapc.glyph[2], hot); }
    if (!wide) for (const m of mobs) if (!m.dead && m.pos.z < line && (m.see || m.aggro)) spot(m.pos.x, m.pos.z, 4, '#c0301c', '#fff'); C.marks?.((x, z, col) => { if (z < line) spot(x, z, wide ? 5 : 6, col, '#fff', '', !wide); });
    const [p, q] = u(P.pos.x, P.pos.z); g.save(); g.translate(p, q); g.rotate(-P.yaw + Math.PI); g.fillStyle = '#3f9be0'; g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); const q9 = wide ? 1.5 : 1; g.scale(q9, q9); g.moveTo(0, -9); g.lineTo(6.5, 7); g.lineTo(0, 4); g.lineTo(-6.5, 7); g.closePath(); g.fill(); g.stroke(); g.restore();
  }

  /** 日誌的「情報」頁 */
  function panel(root) {
    const el = (t, c, p, s) => { const e = document.createElement(t); if (c) e.className = c; if (s !== undefined) e.textContent = s; p?.append(e); return e; }, h = hunt.state; root.replaceChildren(); root.className = 'intel'; if (!h) { el('p', 'dim', root, say('before')); return; }
    if (inside) { const cv = el('canvas', '', root); cv.width = cv.height = 640; plot(cv.getContext('2d'), 640, 640 / (maze.half * 2), 0, true); } const box = el('div', '', root); el('h3', '', box, say('intel')); const list = hunt.clues;
    for (const c of list) { const e = el('p', 'clue', box), f = D.feats[c.f]; el('b', c.yes ? 'y' : 'n', e, `${tr(f.name)}　${c.yes ? L('有', 'yes') : L('沒有', 'no')}`); el('span', '', e, tr(f.clue[c.yes ? 0 : 1])); } if (!list.length) el('p', 'dim', box, say('noClue'));
    const table = el('table', '', box), hd = el('tr', '', el('thead', '', table)); for (const s of [say('den'), ...D.feats.map(f => tr(f.name)), '']) el('th', '', hd, s); const body = el('tbody', '', table);
    dens.forEach(d => { const seen = hunt.has('seen', d.id), known = hunt.known(d.id) || d.id === hunt.answer, ok = hunt.fits(d.id), r = el('tr', !known ? 'dim' : seen && list.length ? (ok ? 'ok' : 'no') : '', body); el('td', '', r, known ? name(d) : say('unknown')); d.feats.forEach(f => el('td', seen ? (f ? 'y' : 'n') : '', r, seen ? (f ? L('有', 'yes') : L('無', 'no')) : '？')); el('td', '', r, d.id === hunt.answer ? say('king') : !known ? '' : !seen ? say('unseen') : !list.length ? '' : L(ok ? '對得上' : '對不上', ok ? 'fits' : 'no match')); });
    el('h3', '', box, say('post')); const ul = el('ul', '', box); for (const p of posts) { const done = hunt.has('caps', p.id), li = el('li', done ? 'done' : '', ul), k = done || hunt.has('notes', p.id) || maze.known(p.x, p.z); el('b', '', li, k ? tr(p.name) : say('unknown')); el('span', '', li, done ? `${tr(p.captain)}　${say('beaten')}` : k ? say('marked') : ''); }
  }
  for (const c of curtains) c.y0 = c.node.position.y; sync();
  return { hunt, update, target, foes, killed, watch, sees, crowded, goal, quest, plot, panel, sync, chasing, get inside() { return inside; }, get busy() { return busy; }, get trail() { return trail; }, get way() { return way; },
    /** 還在找王的時候倒下，醒來的地方是營地 */
    get refuge() { return chasing() && (inside || hyp(P.pos.x - arena.x, P.pos.z - arena.z) < arena.r + 12) ? { at: camp.spawn, text: say('down'), ok: say('wake') } : null; },
    /** 重整隊形：主角倒下後，活著的都回原位補滿 */
    regroup() { for (const m of [...pack]) { if (m.home.temp) { if (mobs.includes(m)) C.removeMob(m); pack.splice(pack.indexOf(m), 1); } else if (!m.dead) { m.pos.set(m.home.x, 0, m.home.z); m.hp = m.def.hp; m.aggro = false; } } },
    /** 搭別人的船或車去入口 */
    ferry: () => (chasing() ? [[say('ferry'), () => cut(outside)]] : []), follow };
}
