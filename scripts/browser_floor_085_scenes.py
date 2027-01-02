"""第 85 層機關房、流水迴廊、迷宮：改動前後同鏡頭對照，並實際走一遍槽邊、石脊、橋兩頭的踏階與樹幹，量迴廊的水聲。
python scripts/browser_floor_085_scenes.py --part pictures --size laptop|portrait|landscape [--before abb67d523] [--shots DIR]
python scripts/browser_floor_085_scenes.py --part turn --size laptop|portrait|landscape [--before abb67d523]
python scripts/browser_floor_085_scenes.py --part walk --size laptop|portrait|landscape [--shots DIR]
一次一份，各約一分鐘。pictures：每個場景存 前｜後 並排圖，列出整幀的三角面、繪製次數與貼圖記憶體。
turn：同樣的站位各轉 16 個方向，下雨、每區都有菁英（最重的情況），改動前後都量，改動後要在上限內。
「改動前」的檔案直接從 git 讀，不必另外開工作目錄。"""
import argparse
import io
import math
import subprocess
import time
from functools import partial
from pathlib import Path
from threading import Thread

from PIL import Image
from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_ready
from browser_floor_085_roll import SETUP

SIZES = {"laptop": (1280, 720, "laptop"), "portrait": (390, 844, "phone"), "landscape": (844, 390, "phone")}
BUDGET = {"laptop": ("calls", 110), "phone": ("triangles", 50000)}
TEXTURE_MB = 170  # 1 MB 是一百萬位元組
# 場景：x, y, 朝向, 俯角, 鏡頭距離, 導板是否已轉對
VIEWS = {"sluice": (-110.9, 1353.2, -0.507, 0.44, 13, False), "sluice-ridge": (-110.9, 1353.2, -0.507, 0.44, 13, True), "corridor": (100, 1035, 0, 0.3, 12, False), "corridor-north": (97.28, 1132.91, 2.692, 0.35, 9, False), "maze": (-243.859, 735.406, 0.62, 0.2, 11, False)}

# 記下每張貼圖佔的顯示記憶體（位元組），__texBytes() 回傳總和
TEXTURES = """() => {
  const P = WebGL2RenderingContext.prototype, size = new Map(), bound = new WeakMap();
  const of = (gl, target) => { const cube = target >= 0x8515 && target <= 0x851A ? 0x8513 : target; return bound.get(gl)?.get(gl._unit + ':' + cube); };
  const BYTES = { 0x8229: 1, 0x822B: 2, 0x81A5: 2, 0x8D62: 2, 0x881A: 8, 0x8814: 16, 0x822F: 4, 0x822D: 2 };
  const wrap = (name, run) => { const own = P[name]; P[name] = function (...a) { const r = own.apply(this, a); run(this, a); return r; }; };
  wrap('activeTexture', (gl, [u]) => { gl._unit = u; });
  wrap('bindTexture', (gl, [t, tex]) => { let m = bound.get(gl); if (!m) bound.set(gl, m = new Map()); m.set(gl._unit + ':' + t, tex); });
  const add = (gl, target, level, fmt, w, h, d, levels) => { const tex = of(gl, target); if (!tex) return; const m = size.get(tex) || {}; for (let i = 0; i < levels; i++) m[target + ':' + (level + i)] = Math.max(1, w >> i) * Math.max(1, h >> i) * d * (BYTES[fmt] || 4) * (target === 0x8513 ? 6 : 1); size.set(tex, m); };
  wrap('texStorage2D', (gl, [t, n, f, w, h]) => add(gl, t, 0, f, w, h, 1, n));
  wrap('texStorage3D', (gl, [t, n, f, w, h, d]) => add(gl, t, 0, f, w, h, d, n));
  wrap('texImage2D', (gl, a) => { const s = a.length > 6 ? null : a[5]; add(gl, a[0], a[1], a[2], s ? s.width : a[3], s ? s.height : a[4], 1, 1); });
  wrap('deleteTexture', (gl, [tex]) => size.delete(tex));
  window.__texBytes = () => { let n = 0; for (const m of size.values()) for (const k in m) n += m[k]; return n; };
}"""

LOOK = """([x, y, yaw, pitch, dist, open]) => { const f = __f085; window.fullHp ??= f.fight.pc.hp; f.setNight(false); f.quest.s.step = 4; f.quest.s.sluice = { spied: true, plate: open }; f.story.syncSluice(true);
  f.place(x, y, yaw); f.fight.pc.hp = fullHp; const s = f.state; s.pitch = pitch; s.dist = dist; advance(40); f.place(x, y, yaw); s.pitch = pitch; s.dist = dist; advance(30); f.fight.pc.hp = fullHp; }"""
TURN = """([x, y, yaw]) => { const f = __f085, best = { triangles: 0, calls: 0, mb: 0 }; f.fight.pc.hp = 1e9; f.place(x, y, yaw); advance(12);
  for (let i = 0; i < 4; i++) { advance(1); const p = show(); best.triangles = Math.max(best.triangles, Math.round(p.triangles)); best.calls = Math.max(best.calls, p.calls); best.mb = Math.max(best.mb, __texBytes() / 1e6); } return best; }"""
DRAW = "() => { advance(1); const p = show(); return { triangles: p.triangles, calls: p.calls, mb: __texBytes() / 1e6 }; }"

# 走路用的小工具：go(x, y, 朝向, 幀數, 每幀做的事)；一直按著前進，回傳最後的位置
WALK = """async () => { const at = (f) => new URL(f, location.href).href;
  Object.assign(window, { Q: await import(at('./quest.js')), D: await import(at('./data.js')), C: await import(at('./channel.js')) });
  const key = (code, type = 'keydown') => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })), f = __f085, s = f.state;
  window.ok = (x, y) => D.walkable(x, y) && !f.blocked(x, y);
  window.go = (x, y, yaw, n, each = () => {}) => { f.place(x, y, yaw); s.pitch = .35; s.dist = 9; advance(2); key('KeyW'); for (let i = 0; i < n; i++) { s.camYaw = yaw; f.fight.pc.hp = 1e9; f.fight.pc.status = {}; each(i); advance(1); } key('KeyW', 'keyup'); advance(20); return [s.x, s.y]; };
  window.roll = () => { key('Space'); key('Space', 'keyup'); };
  window.across = Math.atan2(Q.SLUICE.u.x, Q.SLUICE.u.y); window.feet = () => f.hero.current.holder.parent.position.y;
  for (const k of ['flag_f085_route_taken', 'flag_f085_lights_read', 'flag_f085_flow_traced']) f.quest.set(k); f.quest.s.step = 4; f.quest.s.sluice = { spied: true, plate: false }; f.story.syncSluice(true); }"""
BANK = """(dash) => { const out = []; for (const b of [-9, -4, -1.2, 0, 1.2, 4]) { const p = C.atChannel(-7, b); if (!ok(p.x, p.y)) continue; const q = go(p.x, p.y, across, 120, (i) => { if (dash && i % 25 === 5) roll(); }), [a, c] = C.inChannel(...q); out.push([b, +a.toFixed(2), +c.toFixed(2), ok(...q)]); } return out; }"""
RIDGE = """() => { const f = __f085, s = f.state, near = C.atChannel(-4, 0); f.place(near.x, near.y, across); f.quest.s.sluice.plate = true; f.story.syncSluice(); let wait = 0; while (!ok(...Object.values(C.atChannel(0, 0))) && wait < 300) { advance(1); wait++; }
  let gap = 0, jump = 0, last = null; const top = f.story.channel.ridge.position.y, q = go(near.x, near.y, across, 180, () => { const [a, b] = C.inChannel(s.x, s.y); if (Math.abs(a) < 2.9 && last !== null) gap = Math.max(gap, Math.abs(feet() - C.CHANNEL.rim)); if (last !== null) jump = Math.max(jump, Math.abs(feet() - last)); last = feet(); }), [a] = C.inChannel(...q);
  const side = [-1, 1].map((k) => { const p = C.atChannel(0, 0), r = go(p.x, p.y, across + k * Math.PI / 2, 60); return +Math.abs(C.inChannel(...r)[1]).toFixed(2); });
  return { wait, top: +(top - C.CHANNEL.rim).toFixed(3), far: +a.toFixed(2), gap: +gap.toFixed(3), jump: +jump.toFixed(3), side }; }"""
FELL = """(open) => { const f = __f085, s = f.state; f.quest.s.sluice.plate = open; f.story.syncSluice(true); const out = []; for (const [a, b] of [[0, 6], [-2, -5], [2, 8], [1, 0]]) { const p = C.atChannel(a, b); if (ok(p.x, p.y)) continue; const q = go(p.x, p.y, across + Math.PI / 2, 70), [e] = C.inChannel(...q); out.push([a, b, +e.toFixed(2), ok(...q)]); } return out; }"""
# 橋兩頭的踏階，各上下一趟。只看踏階到腳下 1.6 公尺以內：rise 是最高一格往上、drop 最高一格往下，off 是腳和地面最多差多少
STEPS = """() => { const f = __f085, s = f.state, P = D.PASSAGE, along = Math.atan2(P.ux, P.uy), out = [];
  for (const [side, foot, deck, up] of [['south', P.stair, P.head, 1], ['north', P.foot, P.tail, -1]]) for (const way of ['up', 'down']) for (const o of [-1.4, 0, 1.4]) {
    const dir = way === 'up' ? up : -up, from = P.at(way === 'up' ? foot - up * 4 : deck + up * 4, o), low = f.ground(...Object.values(P.at(foot - up, 0))); let last = null, rise = 0, drop = 0, off = 0;
    const q = go(from.x, from.y, along + (dir > 0 ? 0 : Math.PI), 150, () => { const h = feet(), t = P.to(s.x, s.y)[0]; if ((t - foot) * up < -1.6) { last = null; return; } if (last !== null) { rise = Math.max(rise, h - last); drop = Math.max(drop, last - h); } last = h; off = Math.max(off, Math.abs(h - f.ground(s.x, s.y))); }), [e, c] = P.to(...q);
    out.push({ side, way, from: o, past: +((way === 'up' ? e - deck : foot - e) * up).toFixed(2), o: +c.toFixed(2), height: +(f.ground(...Object.values(P.at(deck + up, 0))) - low).toFixed(2), feet: +(feet() - f.ground(...q)).toFixed(2), rise: +rise.toFixed(3), drop: +drop.toFixed(3), off: +off.toFixed(3) }); } return out; }"""
# 沿北邊的石板路從橋上走到土路：每一點朝下一點走，回傳最後離終點多遠、離路最遠多少
NORTH = """() => { const f = __f085, s = f.state, P = D.PASSAGE, way = [P.at(P.tail - 4, 0), ...D.NORTH_PATH], key = (type) => dispatchEvent(new KeyboardEvent(type, { code: 'KeyW', bubbles: true })); f.place(way[0].x, way[0].y, 0); s.pitch = .35; s.dist = 9; advance(2); let i = 1, n = 0, off = 0; key('keydown');
  while (i < way.length && n < 900) { const p = way[i]; if (Math.hypot(p.x - s.x, p.y - s.y) < .8) { i++; continue; } s.camYaw = Math.atan2(p.x - s.x, p.y - s.y); f.fight.pc.hp = 1e9; f.fight.pc.status = {}; advance(1); n++; if (P.to(s.x, s.y)[0] > P.foot + .5) off = Math.max(off, D.northPathDist(s.x, s.y)); }
  key('keyup'); advance(20); return { reached: i - 1, of: way.length - 1, frames: n, off: +off.toFixed(2), road: +D.routeDist(s.x, s.y).toFixed(2), dirt: D.dirtShown(s.x, s.y) }; }"""
# 迴廊的水聲：用 AnalyserNode 量真的送出去的聲音。loud 是音量（RMS），gain 是目前的增益，on 是還有沒有在播
SOUND_AT = """async ([s, o, mute, n]) => { const f = __f085, x = f.sfx, q = D.PASSAGE.at(s, o); f.setNight(false); f.place(q.x, q.y, 0); f.music.setMute(mute); advance(n);
  await new Promise((r) => setTimeout(r, 2800)); advance(1); const l = x.loops.flow; let loud = 0;
  if (l) { const a = x.ctx.createAnalyser(), d = new Float32Array(a.fftSize = 8192); l.g.connect(a); await new Promise((r) => setTimeout(r, 400)); a.getFloatTimeDomainData(d); l.g.disconnect(a); loud = Math.sqrt(d.reduce((t, v) => t + v * v, 0) / d.length); }
  return { on: !!l, gain: l ? +l.g.gain.value.toFixed(4) : 0, loud: +loud.toFixed(5), state: x.ctx?.state }; }"""
# 桌機的樹人會讓人緩速，走的時間要夠長
TRUNKS = """() => { const f = __f085, out = []; for (const i of [0, 1, 4, 14]) { const t = D.MAZE_TREES[i]; let tried = 0, stuck = 0; const stop = []; for (let k = 0; k < 6; k++) { const w = k * Math.PI / 3, x = t.x - Math.sin(w) * 5, y = t.y - Math.cos(w) * 5; if (!ok(x, y)) continue; tried++; let least = 9; go(x, y, w, 200, () => { least = Math.min(least, Math.hypot(f.state.x - t.x, f.state.y - t.y)); }); stop.push(least); const q = [f.state.x, f.state.y], r = go(...q, w + Math.PI, 90); if (!ok(...q) || Math.hypot(r[0] - q[0], r[1] - q[1]) < 1) stuck++; }
    out.push([t.kind, tried, stop.length ? +Math.min(...stop).toFixed(2) : null, stop.length ? +Math.max(...stop).toFixed(2) : null, stuck]); } return out; }"""


def changed(before):
    """改動前後不同的 docs 檔案：路徑 → 改動前的內容"""
    git = lambda *a: subprocess.run(["git", *a], cwd=ROOT, capture_output=True, check=True).stdout
    old = {}
    for line in git("diff", "--name-status", "--no-renames", before, "--", "docs").decode().splitlines():
        kind, name = line.split("\t", 1)
        old["/" + name.removeprefix("docs/")] = None if kind == "A" else git("show", f"{before}:{name}")
    return old


class Past(Handler):
    """改動前的網站：改過的檔案給舊內容，新加的檔案回 404，其他照現在的"""
    old = {}

    def send_head(self):
        path = self.path.split("?")[0]
        if path not in self.old:
            return super().send_head()
        body = self.old[path]
        if body is None:
            return self.send_error(404)
        self.send_response(200)
        self.send_header("Content-Type", self.guess_type(path))
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        return io.BytesIO(body)


def serve(handler):
    srv = Server(("127.0.0.1", 0), partial(handler, directory=str(ROOT / "docs")))
    Thread(target=srv.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{srv.server_port}/demos/floor-085/?nologin&dynres=0&weather=clear"


def open_page(b, url, size):
    w, h, level = SIZES[size]
    phone = level == "phone"
    page = b.new_context(viewport={"width": w, "height": h}, is_mobile=phone, has_touch=phone).new_page()
    page.errors = []
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    page.on("console", lambda m: m.type == "error" and page.errors.append(m.text))
    page.add_init_script(f"({TEXTURES})()")
    page.goto(f"{url}&quality={level}")
    wait_ready(page)
    page.evaluate(SETUP)
    return page


def pictures(b, size, before, shots):
    level = SIZES[size][2]
    Past.old = changed(before)
    seen, over = {}, []
    for when, handler in (("before", Past), ("after", Handler)):
        page, t0 = open_page(b, serve(handler), size), time.time()
        for name, view in VIEWS.items():
            page.evaluate(LOOK, list(view))
            page.wait_for_timeout(1200)  # 貼圖上傳
            page.evaluate(DRAW)
            r = page.evaluate(DRAW)
            seen[when, name] = (r, page.screenshot(type="jpeg", quality=90) if shots else None)
        assert not page.errors, (when, page.errors[:5])
        print(f"  {when}: {time.time() - t0:.0f} s", flush=True)
        page.context.close()
    for name in VIEWS:
        (x, a), (y, c) = seen["before", name], seen["after", name]
        print(f"{size} {name}: triangles {x['triangles']:,.0f} -> {y['triangles']:,.0f}, draws {x['calls']} -> {y['calls']}, textures {x['mb']:.1f} -> {y['mb']:.1f} MB", flush=True)
        unit, most = BUDGET[level]
        if y[unit] > most:
            over.append((name, unit, y[unit], most))
        if shots:
            ims = [Image.open(io.BytesIO(q)) for q in (a, c)]
            sheet = Image.new("RGB", (ims[0].width * 2 + 8, ims[0].height))
            sheet.paste(ims[0], (0, 0))
            sheet.paste(ims[1], (ims[0].width + 8, 0))
            sheet.save(shots / f"{size}-{name}.jpg", quality=88)
    assert not over, over


def turn(b, size, before):
    unit, most = BUDGET[SIZES[size][2]]
    Past.old = changed(before)
    top = {}
    for when, handler in (("before", Past), ("after", Handler)):
        page = open_page(b, serve(handler).replace("weather=clear", "weather=rain&elites=all"), size)
        for name, view in VIEWS.items():
            page.evaluate(LOOK, list(view))
            page.wait_for_timeout(1200)
            rows = [page.evaluate(TURN, [view[0], view[1], view[2] + k * math.pi / 8]) for k in range(16)]
            top[when, name] = {k: max(q[k] for q in rows) for k in rows[0]}
            print(f"{size} {when} {name}: {unit} {[q[unit] for q in rows]}", flush=True)
        assert not page.errors, (when, page.errors[:5])
        page.context.close()
    for name in VIEWS:
        x, y = top["before", name], top["after", name]
        print(f"{size} {name} highest: triangles {x['triangles']:,} -> {y['triangles']:,}, draws {x['calls']} -> {y['calls']}, textures {x['mb']:.1f} -> {y['mb']:.1f} MB", flush=True)
    over = {n: q for (w, n), q in top.items() if w == "after" and (q[unit] > most or q["mb"] > TEXTURE_MB)}
    assert not over, f"{size} over {most} {unit} or {TEXTURE_MB} MB: {over}"


def walk(b, size, shots):
    page = open_page(b, serve(Handler), size)
    ev = page.evaluate
    snap = lambda name: shots and (ev("() => { advance(1); show(); }"), page.screenshot(path=str(shots / f"{size}-walk-{name}.jpg"), type="jpeg", quality=88))
    ev(WALK)
    for dash in (False, True):
        r = ev(BANK, dash)
        print(f"{size} channel closed{' + roll' if dash else ''}: [b, a, b after, free] {r}", flush=True)
        assert len(r) >= 5 and all(free and a <= -3.39 for _, a, _, free in r), r
        assert dash or all(a > -3.6 for b0, a, _, _ in r if abs(b0) <= 4), r  # 貼得到槽邊
    snap("bank")
    r = ev(RIDGE)
    print(f"{size} ridge: {r}", flush=True)
    assert r["wait"] < 120 and r["far"] > 3.4 and r["gap"] < 0.05 and r["jump"] < 0.1 and all(1.1 < s <= 1.21 for s in r["side"]), r
    snap("ridge")
    for is_open in (False, True):
        r = ev(FELL, is_open)
        print(f"{size} in the channel, ridge {'up' if is_open else 'down'}: [a, b, a after, free] {r}", flush=True)
        assert r and all(free and abs(a) >= 3.39 for _, _, a, free in r), r
    r = ev(STEPS)
    print(f"{size} steps: {r}", flush=True)
    assert len(r) == 12 and all(q["past"] > 1 and 0.6 < q["height"] < 0.95 and abs(q["feet"]) < 0.05 and q["off"] < 0.25 and max(q["rise"], q["drop"]) < 0.24 for q in r), r
    assert all(q["drop" if q["way"] == "up" else "rise"] < 0.03 for q in r), r
    snap("steps")
    r = ev(NORTH)
    print(f"{size} north path: {r}", flush=True)
    assert r["reached"] == r["of"] and r["off"] < 1.2 and r["road"] < 1.5, r
    snap("north")
    page.mouse.click(5, 5)  # 瀏覽器要先有一次點擊才准發聲
    mid, far = ev("() => [(D.PASSAGE.head + D.PASSAGE.tail) / 2, D.PASSAGE.head - 80]")
    r = {name: ev(SOUND_AT, a) for name, a in {"bridge": [mid, 0, False, 2], "20 m off": [mid, 26, False, 2], "leaving": [far, 0, False, 2], "far": [far, 0, False, 260], "back": [mid, 0, False, 2], "muted": [mid, 0, True, 260]}.items()}
    ev("() => __f085.music.setMute(false)")
    print(f"{size} water sound: {r}", flush=True)
    assert r["bridge"]["state"] == "running" and r["bridge"]["loud"] > 0.002 and r["back"]["loud"] > 0.002, r
    assert 0 < r["20 m off"]["gain"] < r["bridge"]["gain"] * 0.6 and r["leaving"]["gain"] < 0.001 and r["leaving"]["loud"] < 0.0002, r
    assert not r["far"]["on"] and not r["muted"]["on"], r
    r = ev(TRUNKS)
    print(f"{size} trunks: [kind, tries, nearest, farthest stop, stuck] {r}", flush=True)
    assert sum(q[1] for q in r) >= 12 and not any(q[4] for q in r), r
    snap("trunk")
    assert not page.errors, page.errors[:5]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--part", required=True, choices=["pictures", "turn", "walk"])
    ap.add_argument("--size", required=True, choices=list(SIZES))
    ap.add_argument("--before", default="abb67d523")
    ap.add_argument("--shots")
    args = ap.parse_args()
    shots = Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=default", "--ignore-gpu-blocklist"])
        if args.part == "turn":
            turn(b, args.size, args.before)
        else:
            pictures(b, args.size, args.before, shots) if args.part == "pictures" else walk(b, args.size, shots)
        b.close()
    print(f"ok {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
