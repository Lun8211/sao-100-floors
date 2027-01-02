"""第 85 層穿模檢查：主角走得到的每一點，身體不可進到畫面上的岩石、牆、柱與道具裡，腳要踩在畫面上的地面。
python scripts/browser_floor_085_clip.py [--area grotto|rest] [--quality laptop,phone] [--step 0.5] [--list]
比的是實際畫出來的三角面，不是碰撞形狀。走得到的點由遊戲自己的規則（walkable 與碰撞）從各節點往外找；圓廳與機關房的主槽已退水。
身體：離中心 0.28 公尺、腳上 0.45 到 1.55 公尺。葉片、草與半透明的水不算。"""
import argparse
from functools import partial
from threading import Thread

from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_ready
from browser_floor_085_roll import SETUP

BODY, LOW, HIGH = 0.28, 0.45, 1.55
TOUCH = 0.18  # 衣角碰到岩壁這麼多公尺以內不算穿入
STEP = 0.45  # 腳邊這麼近有同高的踏面，就算站在階梯邊緣
SINK = 0.13  # 腳與畫面上的地面最多差多少公尺（石階是一格一格的，走起來是斜坡）
AREAS = {"grotto": [("grotto", 60), ("sluice", 60), ("hall", 60)], "rest": [("nidrat", 110), ("shroud", 90), ("bounty", 90), ("maze", 90), ("lake", 90), ("passage", 110)]}
SCAN = """async ([id, reach, step, BODY, LOW, HIGH, STEP, TOUCH]) => {
  const f = __f085, D = await import('/demos/floor-085/data.js'), n = D.NODES.find((q) => q.id === id), V = f.camera.position.constructor, M = f.camera.matrixWorld.constructor;
  f.quest.set('flag_f085_ridge_open'); f.fight.pc.hp = 1e9; f.travel(id);
  f.fight.setDefeated?.(); f.boss.col.off = false;
  advance(40);
  // 收集附近畫出來的三角面，放進 1 公尺的格子
  const cells = new Map(), names = [], tri = [], own = new Set();
  let q = f.hero.current.holder; while (q.parent && q.parent !== f.scene) q = q.parent; own.add(q);
  for (const o of f.foes.list) own.add(o.g);
  for (const o of f.scene.children) if (/^(npc_|folk_|sylvern|GroupPhoto)/.test(o.name)) own.add(o);
  own.delete(f.boss.g);
  const a = new V(), b = new V(), c = new V(), w = new M(), im = new M();
  const add = (mesh, world, mat) => {
    const g = mesh.geometry, p = g.attributes.position, ix = g.index, k = names.push(mesh.name || mesh.parent?.name || mat.name || `?${g.type}${g.attributes.position.count}@${mesh.matrixWorld.elements.slice(12).slice(0, 3).map(Math.round)}`) - 1;
    const at = (i, v) => (mesh.isSkinnedMesh ? mesh.getVertexPosition(i, v) : v.fromBufferAttribute(p, i)).applyMatrix4(world);
    for (let i = 0, m = ix ? ix.count : p.count; i < m; i += 3) {
      at(ix ? ix.getX(i) : i, a); at(ix ? ix.getX(i + 1) : i + 1, b); at(ix ? ix.getX(i + 2) : i + 2, c);
      const x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x), z0 = Math.min(a.z, b.z, c.z), z1 = Math.max(a.z, b.z, c.z);
      if (x1 < n.x - reach - 2 || x0 > n.x + reach + 2 || -z0 < n.y - reach - 2 || -z1 > n.y + reach + 2 || !Number.isFinite(x0 + z0)) continue;
      const t = tri.push([k, a.x, a.y, -a.z, b.x, b.y, -b.z, c.x, c.y, -c.z]) - 1;
      for (let i2 = Math.floor(Math.max(x0, n.x - reach - 2)); i2 <= Math.min(x1, n.x + reach + 2); i2++) for (let j = Math.floor(Math.max(-z1, n.y - reach - 2)); j <= Math.min(-z0, n.y + reach + 2); j++) { const key = i2 * 8192 + j; let l = cells.get(key); if (!l) cells.set(key, l = []); l.push(t); }
    }
  };
  f.scene.updateMatrixWorld(true);
  (function walk(o) {
    if (!o.visible || own.has(o)) return;
    if (o.isMesh) { const mat = [].concat(o.material)[0];
      const thin = mat.alphaTest > 0 || mat.depthWrite === false || (mat.transparent && mat.opacity < 0.95) || /lake|water|fall|life-spots|static-shadow|^tree_|foam|(lamp|fg-|lantern-|street-|plaza-)flower|:cloth/i.test(o.name + mat.name);
      if (!thin && mat.visible) { if (o.isInstancedMesh) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, im); add(o, w.multiplyMatrices(o.matrixWorld, im), mat); } else add(o, o.matrixWorld, mat); } }
    for (const k of o.children) walk(k);
  })(f.scene);
  // 地面：腳邊最高的朝上的面；身體：高度帶內離中心最近的面
  const ground = f.ground || ((x, y) => Math.max(D.heightAt(x, y), D.WATER_LEVEL - 0.6));
  const look = (x, y) => {
    const h = ground(x, y); let top = -99, topOf = 0, edge = -99, near = 9, nearOf = 0; const seen = new Set();
    for (let i = Math.floor(x - BODY); i <= Math.floor(x + BODY); i++) for (let j = Math.floor(y - BODY); j <= Math.floor(y + BODY); j++) for (const t of cells.get(i * 8192 + j) || []) {
      if (seen.has(t)) continue; seen.add(t);
      const [k, ax, ah, ay, bx, bh, by, cx, ch, cy] = tri[t];
      const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
      if (Math.abs(den) > 1e-9) { const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / den, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / den;
        if (u >= 0 && v >= 0 && u + v <= 1) { const s = u * ah + v * bh + (1 - u - v) * ch; if (s < h + 0.9 && s > h - 2 && s > top) { top = s; topOf = k; } } }
      for (const [px, py, ph] of [[ax, ay, ah], [bx, by, bh], [cx, cy, ch]].flatMap((p, i2, l) => { const q = l[(i2 + 1) % 3], ex = q[0] - p[0], ey = q[1] - p[1], L = ex * ex + ey * ey, s = L ? Math.max(0, Math.min(1, ((x - p[0]) * ex + (y - p[1]) * ey) / L)) : 0; return [[p[0] + s * ex, p[1] + s * ey, p[2] + s * (q[2] - p[2])]]; })) if (Math.hypot(px - x, py - y) < STEP && ph < h + 0.13 && ph > edge) edge = ph; // 站在階梯邊緣：腳邊有同高的面
      const lo = h + LOW, hi = h + HIGH; if (Math.max(ah, bh, ch) < lo || Math.min(ah, bh, ch) > hi) continue;
      let poly = [[ax, ay, ah], [bx, by, bh], [cx, cy, ch]];
      for (const [lim, sg] of [[lo, 1], [hi, -1]]) { const out = []; poly.forEach((p, i2) => { const r = poly[(i2 + 1) % poly.length], d0 = sg * (p[2] - lim), d1 = sg * (r[2] - lim); if (d0 >= 0) out.push(p); if (d0 * d1 < 0) { const s = d0 / (d0 - d1); out.push(p.map((e, m) => e + (r[m] - e) * s)); } }); poly = out; }
      if (!poly.length) continue;
      let d = 9, sgn = 0, inside = poly.length > 2;
      poly.forEach((p, i2) => { const r = poly[(i2 + 1) % poly.length], ex = r[0] - p[0], ey = r[1] - p[1], L = ex * ex + ey * ey, s = L ? Math.max(0, Math.min(1, ((x - p[0]) * ex + (y - p[1]) * ey) / L)) : 0; d = Math.min(d, Math.hypot(x - p[0] - s * ex, y - p[1] - s * ey)); const z = ex * (y - p[1]) - ey * (x - p[0]); if (Math.abs(z) > 1e-9) { if (sgn && Math.sign(z) !== sgn) inside = false; sgn = sgn || Math.sign(z); } });
      if (inside && sgn) d = 0;
      if (d < near) { near = d; nearOf = k; }
    }
    return [h, top < h ? Math.max(top, edge) : top, topOf, near, nearOf];
  };
  // 走得到的點
  const open = (x, y) => D.walkable(x, y) && !f.blocked(x, y), key = (i, j) => (i + 4096) * 16384 + j + 4096, seen = new Set(), todo = [];
  const climb = f.canClimb || (() => true);
  const put = (x, y, x0 = x, y0 = y) => { const i = Math.round((x - n.x) / step), j = Math.round((y - n.y) / step), k = key(i, j); if (seen.has(k) || Math.abs(i * step) > reach || Math.abs(j * step) > reach || !open(n.x + i * step, n.y + j * step) || !climb(x0, y0, n.x + i * step, n.y + j * step)) return; seen.add(k); todo.push([i, j]); };
  for (let r = 0; r < 14 && !todo.length; r += step) for (let k = 0; k < 24; k++) put(n.x + Math.cos(k / 24 * 6.283) * r, n.y + Math.sin(k / 24 * 6.283) * r);
  put(f.state.x, f.state.y);
  const body = [], feet = [];
  let spots = 0;
  while (todo.length) { const [i, j] = todo.pop(), x = n.x + i * step, y = n.y + j * step; spots++;
    for (const [p, r] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) put(x + p * step, y + r * step, x, y);
    if (D.nearestNode(x, y).node.id !== id) continue;
    const [h, top, t, near, k] = look(x, y);
    if (near < BODY - TOUCH) body.push([names[k], x, y, BODY - near]);
    if (top > -99 && h > D.WATER_LEVEL - 0.05) feet.push([names[t], x, y, top - h]); }
  const group = (rows, size) => { const out = new Map(); for (const [name, x, y, d] of rows) { const k = `${name}|${Math.round(x / size)}|${Math.round(y / size)}`, g = out.get(k); if (!g) out.set(k, { name, n: 1, d, x, y }); else { g.n++; if (Math.abs(d) > Math.abs(g.d)) Object.assign(g, { d, x, y }); } } return [...out.values()].map((g) => ({ ...g, x: +g.x.toFixed(2), y: +g.y.toFixed(2), d: +g.d.toFixed(2) })); };
  window.__clip = { look, names, tri, cells };
  return { spots, tris: tri.length, body: group(body, 6), feet: group(feet.filter((r) => Math.abs(r[3]) > SINK), 8) };
}"""


# 真的走一遍：三位主角朝各方向走、跑、翻滾去撞牆，每一步都量；背貼著牆時鏡頭不可在岩石裡
WALK = """async ([id, BODY, TOUCH]) => {
  const f = __f085, D = await import('/demos/floor-085/data.js'), T = await import('/demos/floor-041/three.module.min.js'), n = D.NODES.find((q) => q.id === id), s = f.state, bad = new Map(), names = __clip.names;
  const key = (type, code) => dispatchEvent(new KeyboardEvent(type, { code })), solid = []; let seed = 7, steps = 0, far = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  f.scene.traverseVisible((o) => { const m = o.isMesh && [].concat(o.material)[0]; if (m && !m.transparent && !(m.alphaTest > 0) && m.depthWrite !== false && !/static-shadow|water|fall/i.test(o.name + m.name) && /terrain|ruin|gate|Grotto|cliff/.test(o.name)) solid.push(o); });
  const note = (what, d) => { const k = bad.get(what); if (!k || Math.abs(d) > Math.abs(k[0])) bad.set(what, [+d.toFixed(2), +s.x.toFixed(2), +s.y.toFixed(2)]); };
  for (let h = 0; h < 3; h++) {
    f.hero.select(h + 1); await new Promise((r) => setTimeout(r, 60)); f.travel(id); f.fight.pc.hp = 1e9; advance(30);
    for (let leg = 0; leg < 36; leg++) {
      if (D.nearestNode(s.x, s.y).node.id !== id || Math.hypot(s.x - n.x, s.y - n.y) > 50) { f.travel(id); advance(5); }
      const from = [s.x, s.y], way = leg % 3; s.camYaw = rnd() * 6.283; if (way) key('keydown', 'ShiftLeft'); key('keydown', 'KeyW');
      for (let i = 0; i < 130; i++) {
        if (way === 2 && i % 45 === 20) { f.fight.pc.sp = 100; f.fight.dodge(s.camYaw); }
        advance(1); steps++;
        const [g, top, t, near, k] = __clip.look(s.x, s.y), y = f.hero.current.holder.parent.position.y;
        if (near < BODY - TOUCH) note('body ' + names[k], BODY - near); if (Math.abs(y - g) > 0.6) note('feet', y - g);
      }
      key('keyup', 'KeyW'); key('keyup', 'ShiftLeft'); far = Math.max(far, Math.hypot(s.x - from[0], s.y - from[1]));
      s.camYaw += Math.PI; advance(20); // 轉身背對牆
      const e = f.camera.position, p = new T.Vector3(s.x, f.ground(s.x, s.y) + 1.4, -s.y), d = e.clone().sub(p), L = d.length(), hit = new T.Raycaster(p, d.normalize(), 0, L).intersectObjects(solid, false)[0]; if (hit) note(`camera ${hit.object.name} 擊中高 ${(hit.point.y - p.y + 1.4).toFixed(1)} 鏡頭高 ${(e.y - p.y + 1.4).toFixed(1)} 距 ${Math.hypot(e.x - p.x, e.z - p.z).toFixed(1)}`, L - hit.distance);
    }
  }
  return { steps, far, bad: [...bad].map(([k, v]) => [k, ...v]) };
}"""
REACH = """async () => {
  const f = __f085, D = await import('/demos/floor-085/data.js'), Q = await import('/demos/floor-085/quest.js'), S = 0.5, W = 3680, X = -920, Y = -220, seen = new Uint8Array(W * W), todo = [], climb = f.canClimb || (() => true);
  f.quest.set('flag_f085_ridge_open'); f.story.syncSluice(true); f.fight.setDefeated?.(); f.boss.col.off = true;
  const at = (i, j) => [X + i * S, Y + j * S], put = (i, j, x0, y0) => { const k = j * W + i; if (seen[k]) return; const [x, y] = at(i, j); if (D.routeDist(x, y) > 110 && Math.hypot(x, y) > 110) return; if (!D.walkable(x, y) || f.blocked(x, y) || !climb(x0 ?? x, y0 ?? y, x, y)) return; seen[k] = 1; todo.push(k); };
  const landings = D.NODES.map((n) => { f.travel(n.id); return { id: n.id, x: f.state.x, y: f.state.y, free: !f.blocked(f.state.x, f.state.y) }; });
  const near = (x, y, r) => { for (let i = Math.ceil((x - r - X) / S); i <= (x + r - X) / S; i++) for (let j = Math.ceil((y - r - Y) / S); j <= (y + r - Y) / S; j++) if (seen[j * W + i] && Math.hypot(X + i * S - x, Y + j * S - y) <= r) return true; return false; };
  const L = landings[0]; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) put(Math.round((L.x - X) / S) + a, Math.round((L.y - Y) / S) + b);
  let count = 0; while (todo.length) { const k = todo.pop(), i = k % W, j = (k - i) / W, [x, y] = at(i, j); count++; put(i + 1, j, x, y); put(i - 1, j, x, y); put(i, j + 1, x, y); put(i, j - 1, x, y); }
  // 走得到的點都要能再走回來：從起點反向找，剩下的是下得去上不來的坑
  const back = new Uint8Array(W * W), i0 = Math.round((L.x - X) / S), j0 = Math.round((L.y - Y) / S), undo = [j0 * W + i0]; back[undo[0]] = 1;
  while (undo.length) { const k = undo.pop(), i = k % W, j = (k - i) / W, [x, y] = at(i, j); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = (j + b) * W + i + a; if (seen[m] && !back[m] && climb(X + (i + a) * S, Y + (j + b) * S, x, y)) { back[m] = 1; undo.push(m); } } }
  const pits = []; let pit = 0; for (let k = 0; k < seen.length; k++) if (seen[k] && !back[k]) { pit++; if (pits.length < 400 && pit % 25 === 1) pits.push(at(k % W, (k - k % W) / W)); }
  const lost = [];
  for (const l of landings) if (!l.free || !near(l.x, l.y, 0.8)) lost.push('landing ' + l.id);
  for (const [id, p] of Object.entries(Q.SPOTS)) if (!near(p.x, p.y, p.r - 0.5)) lost.push('spot ' + id);
  for (const s of f.life.spots) if (!near(s.x, s.y, 2)) lost.push(`life ${s.kind}${s.ore || ''} ${s.x.toFixed(0)},${s.y.toFixed(0)}`);
  for (const e of f.foes.list) if (!e.trough && !near(e.hx, e.hy, 2)) lost.push(`foe ${e.kind} ${e.hx.toFixed(0)},${e.hy.toFixed(0)}`);
  // 站得到的點四面都走不動就是卡住
  let stuck = 0; const where = [];
  for (let k = 0; k < seen.length; k++) if (seen[k]) { const i = k % W, [x, y] = at(i, (k - i) / W); let out = 0; for (let a = 0; a < 8; a++) { const nx = x + Math.cos(a * 0.7854) * 0.1, ny = y + Math.sin(a * 0.7854) * 0.1; if (D.walkable(nx, ny) && !f.blocked(nx, ny) && climb(x, y, nx, ny)) out++; } if (!out) { stuck++; if (where.length < 6) where.push([x, y]); } }
  return { count, lost, stuck, where, pit, pits: pits.slice(0, 8), colliders: f.collider.count, build: f.perf().buildMs };
}"""

# 圓廳地面的光紋、漩渦、預兆圈與捲浪要鋪在鞋底下：每個頂點離地不超過 5 公分，而且有深度測試
MARKS = """async () => {
  const f = __f085, T = await import('/demos/floor-041/three.module.min.js'), D = await import('/demos/floor-085/data.js'), n = D.NODES.find((q) => q.id === 'hall'), F = f.fight, high = {}, v = new T.Vector3(); let count = 0;
  f.travel('hall'); advance(20);
  const check = (name, o) => { f.scene.updateMatrixWorld(true); o.traverse((m) => { if (!m.isMesh) return; if (!m.material.depthTest) high[name] = 'depthTest'; const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); const r = Math.hypot(v.x - n.x, -v.z - n.y); if (r > 31.5 || Math.abs(r - 14.02) < 0.9) continue; count++; const d = v.y - f.ground(v.x, -v.z); if (d < 0 || d > 0.05) high[name] = d; } }); };
  for (const k of ['hall-glyph', 'hall-pool', 'whirlpool']) check(k, f.scene.getObjectByName(k));
  for (const r of [8, 12, 14.5, 17, 24, 29]) { F.bossEvent({ type: 'telegraph', head: 'L', tele: 1, target: { x: n.x + r, y: n.y } }); advance(30); check(`bite ${r}`, F.biteRings.L.g); F.bossEvent({ type: 'impact', head: 'L', target: { x: n.x + 60, y: n.y } }); }
  F.waveT = 0; F.waveG.visible = true; for (let i = 0; i < 8; i++) { advance(20); check('wave', F.waveG); } F.waveG.visible = false;
  return { count, high };
}"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--area", default="grotto", choices=AREAS)
    ap.add_argument("--node")
    ap.add_argument("--quality", default="laptop,phone")
    ap.add_argument("--step", type=float, default=0.5)
    ap.add_argument("--places", type=int, default=3, help="每種東西列出最深的幾處")
    ap.add_argument("--list", action="store_true", help="只列出，不算失敗")
    ap.add_argument("--root", default=str(ROOT), help="另一份工作目錄，用來比較修改前後")
    args = ap.parse_args()
    bad = []
    with Server(("127.0.0.1", 0), partial(Handler, directory=args.root + "/docs")) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
        for level in args.quality.split(","):
            page = browser.new_context(viewport=dict(width=320, height=240), is_mobile=level == "phone", has_touch=level == "phone").new_page()
            page.goto(f"http://127.0.0.1:{server.server_port}/demos/floor-085/?nologin&all=1&dynres=0&quality={level}")
            wait_ready(page)
            page.evaluate("Promise.all(['kirito', 'asuna', 'yuuki'].map((id) => __f085.hero.loaded(id)))")
            page.evaluate(SETUP)
            got = page.evaluate(REACH)
            print(f"{level} 走得到 {got['count']} 點；碰撞 {got['colliders']} 個；到不了：{got['lost'] or '無'}；卡住 {got['stuck']} 點 {got['where']}；下得去上不來 {got['pit']} 點 {got['pits']}；載入 {got['build']} ms", flush=True)
            if got["lost"] or got["stuck"] or got["pit"]:
                bad.append((level, "reach", got["lost"], got["where"]))
            for node, reach in AREAS[args.area]:
                if args.node and args.node != node:
                    continue
                got = page.evaluate(SCAN.replace("SINK", str(SINK)), [node, reach, args.step, BODY, LOW, HIGH, STEP, TOUCH])
                assert got["spots"] > 500 and got["tris"] > 500, got
                print(f"{level} {node}: {got['spots']} 點，{got['tris']} 面；身體穿入 {sum(r['n'] for r in got['body'])} 點，腳不貼地 {sum(r['n'] for r in got['feet'])} 點", flush=True)
                if args.area == "grotto" and args.root == str(ROOT):
                    walk = page.evaluate(WALK, [node, BODY, TOUCH])
                    print(f"   三位主角走、跑、翻滾 {walk['steps']} 步：{walk['bad'] or '沒有穿入'}", flush=True)
                    assert walk["far"] > 5, walk
                    if walk["bad"]:
                        bad.append((level, node, "walk", walk["bad"]))
                if node == "hall" and args.root == str(ROOT):
                    marks = page.evaluate(MARKS)
                    print(f"   地面標示 {marks['count']} 個頂點：{marks['high'] or '都在鞋底下'}", flush=True)
                    if marks["high"] or marks["count"] < 500:
                        bad.append((level, node, "marks", marks))
                for what in ("body", "feet"):
                    kinds = {}
                    for r in got[what]:
                        kinds.setdefault(r["name"], []).append(r)
                    for name, rows in sorted(kinds.items(), key=lambda k: -sum(r["n"] for r in k[1])):
                        rows.sort(key=lambda r: -abs(r["d"]))
                        places = "、".join(f"{r['d']:+.2f} 在 ({r['x']}, {r['y']})" for r in rows[: args.places])
                        print(f"   {what} {name:<26} {sum(r['n'] for r in rows):>6} 點 {len(rows):>3} 處：{places}")
                        if args.area == "grotto" or sum(r["n"] for r in rows) > 30:  # 其他區十萬點裡零星幾點的小石頭、花箱邊緣不算
                            bad.append((level, node, what, name))
            page.context.close()
        browser.close()
        server.shutdown()
    assert args.list or not bad, bad[:6]
    print("PASS floor 085 clip")


if __name__ == "__main__":
    main()
