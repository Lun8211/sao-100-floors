"""第 85 層的貼圖記憶體：繞整層一趟的最高值，以及很快地連續換主角之後有沒有多留貼圖。
python scripts/browser_floor_085_textures.py --part tour --size full|laptop [--from 0] [--list]
python scripts/browser_floor_085_textures.py --part heroes [--before 0e8a55fb8]
一次一份。tour：沿路線每 15 公尺停一次，各看四個方向，下雨、每區都有菁英；1920×1080 與 1280×720 都不能超過 170 MB（1 MB 是一百萬位元組）。
--from 是從第幾公尺開始，--list 另外列出最高時佔最多的貼圖。
heroes：同一幀內連選幾位、隔幾幀改選，最後回到原來的人；顯示卡上的貼圖記憶體與張數要回到原來的值。每人先上場一次，因為表情的數字表與骨架的表第一次上場才會放上去，之後一直留著。
--before：只量那一版，列出數字，不檢查。"""
import argparse
import time

from playwright.sync_api import sync_playwright

import browser_floor_085_scenes as scenes
from browser_floor_085 import Handler

scenes.SIZES["full"] = (1920, 1080, "laptop")

# 沿路線走一趟；每站先等一秒讓走遠的地方放掉
TOUR = """async ([from, detail]) => { const D = await import(new URL('./data.js', location.href).href), f = __f085, R = D.ROUTE, stops = []; let gone = 0, next = from;
  for (let i = 1; i < R.length; i++) { const a = R[i - 1], b = R[i], L = Math.hypot(b.x - a.x, b.y - a.y), yaw = Math.atan2(b.x - a.x, b.y - a.y); for (; next <= gone + L; next += 15) { const t = Math.max(0, next - gone) / L; stops.push([next, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, yaw]); } gone += L; if (i === R.length - 1) stops.push([gone, b.x, b.y, yaw]); }
  const near = (x, y) => D.NODES.map((n) => [Math.hypot(n.x - x, n.y - y), n.id]).sort((p, q) => p[0] - q[0])[0][1], out = []; let top = 0, list = [];
  for (const [s, x, y, yaw] of stops) { f.place(x, y, yaw); f.fight.pc.hp = 1e9; advance(75); let mb = 0;
    for (let k = 0; k < 4; k++) { f.place(x, y, yaw + k * Math.PI / 2); f.fight.pc.hp = 1e9; advance(6); show(); mb = Math.max(mb, __texBytes() / 1e6); if (mb > top) { top = mb; if (detail) list = held(); } }
    out.push([Math.round(s), near(x, y), +mb.toFixed(1)]); await new Promise((r) => setTimeout(r, 0)); }
  return { out, list }; }"""
# 目前在顯示卡上的貼圖，依同一張圖合併，大的在前
HELD = """() => { window.held = () => { const f = __f085, P = f.renderer.properties, seen = new Map(), add = (t, who) => { if (!t?.isTexture || !P.get(t).__webglTexture) return; const key = t.source?.uuid ?? t.uuid, o = seen.get(key) ?? { w: t.image?.width, h: t.image?.height, type: t.type, mips: t.generateMipmaps, who: new Set() }; o.who.add(who); seen.set(key, o); };
  f.scene.traverse((o) => { for (const m of [].concat(o.material || [])) { for (const [k, t] of Object.entries(m)) add(t, `${o.name || o.parent?.name || '?'}/${m.name}.${k}`); for (const [k, u] of Object.entries(P.get(m).uniforms ?? {})) add(u?.value, `${o.name || o.parent?.name || '?'}/${m.name}:${k}`); } });
  for (const k of ['background', 'environment']) add(f.scene[k], 'scene.' + k);
  return [...seen.values()].map((o) => [Math.round(o.w * o.h * (o.type === 1009 ? 4 : 8) * (o.mips ? 4 / 3 : 1) / 1e4) / 100, `${o.w}x${o.h}`, [...o.who].slice(0, 3).join(' ')]).sort((a, b) => b[0] - a[0]).slice(0, 60); }; }"""

HEROES = """async () => { const f = __f085, tick = () => new Promise((r) => setTimeout(r, 0)), run = async (n) => { for (let i = 0; i < n; i++) { advance(1); await tick(); } };
  for (const p of f.hero.party()) await f.hero.loaded(p.id); const n0 = f.hero.party().find((p) => p.active).slot, others = [1, 2, 3].filter((s) => s !== n0);
  const now = () => { show(); return { hero: f.hero.id, mb: +(__texBytes() / 1e6).toFixed(3), count: f.perf().textures, waiting: f.rest.waiting }; }, sure = async (slot) => { for (let i = 0; i < 200 && f.hero.party().find((p) => p.active).slot !== slot; i++) await run(1); await run(150); return now(); };
  for (const s of [...others, n0]) { f.switchHero(s); await sure(s); }
  const start = await sure(n0), out = { start, quick: [] };
  for (const gap of [0, 1, 2, 4, 9]) for (const order of [[...others, n0], [others[1], others[0], others[1], n0]]) { for (const s of order) { f.switchHero(s); await run(gap); } out.quick.push({ gap, ...await sure(n0) }); }
  // 真的換過去再換回來；中途改選，換成最後選的那位
  f.switchHero(others[0]); await run(1); f.switchHero(others[1]); out.other = await sure(others[1]); f.switchHero(others[0]); await sure(others[0]); f.switchHero(others[1]); out.again = await sure(others[1]); f.switchHero(n0); out.end = await sure(n0); return out; }"""


def tour(b, size, start, detail):
    page = scenes.open_page(b, scenes.serve(Handler).replace("weather=clear", "weather=rain&elites=all"), size)
    page.evaluate(HELD)
    r = page.evaluate(TOUR, [start, detail])
    for at, name, mb in r["out"]:
        print(f"{size} {at} m {name}: {mb} MB", flush=True)
    for row in r["list"]:
        print("  ", *row)
    top = max(r["out"], key=lambda q: q[2])
    print(f"{size} highest: {top[2]} MB at {top[0]} m ({top[1]}), {len(r['out'])} stops", flush=True)
    assert not page.errors, page.errors[:5]
    assert top[2] <= scenes.TEXTURE_MB, f"over {scenes.TEXTURE_MB} MB"


def heroes(b, before):
    scenes.Past.old = scenes.changed(before) if before else {}
    for size in ("laptop", "portrait"):
        page = scenes.open_page(b, scenes.serve(scenes.Past), size)
        r = page.evaluate(HEROES)
        print(size, "start", r["start"], flush=True)
        for q in r["quick"]:
            print("  ", q)
        print("   other", r["other"], "again", r["again"], "end", r["end"], flush=True)
        assert not page.errors, page.errors[:5]
        same = lambda p, q: (p["hero"], p["mb"], p["count"], p["waiting"]) == (q["hero"], q["mb"], q["count"], q["waiting"])
        assert before or all(same(q, r["start"]) for q in [*r["quick"], r["end"]]) and same(r["other"], r["again"]), size
        page.context.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--part", required=True, choices=["tour", "heroes"])
    ap.add_argument("--size", default="full", choices=list(scenes.SIZES))
    ap.add_argument("--from", dest="start", type=float, default=0)
    ap.add_argument("--before")
    ap.add_argument("--list", action="store_true")
    args = ap.parse_args()
    t0 = time.time()
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=default", "--ignore-gpu-blocklist"])
        if args.part == "tour":
            tour(b, args.size, args.start, args.list)
        else:
            heroes(b, args.before)
        b.close()
    print(f"ok {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
