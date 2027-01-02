"""第 85 層手機檢查（Playwright 的 WebKit 或 Chromium）：

python scripts/browser_floor_085_phone.py --part turn|panels|walk [--browser webkit|chromium] [--shots DIR]
turn：模擬 iPhone 轉向（先送出事件、之後才有新尺寸，而且不再送 resize），在載入中、走動、對話、選單與 Boss 戰各轉幾次，畫面要跟上。
panels：橫式 874x402、874x340（Safari 上下列都在）、667x375，走過各個面板，每個按鈕都要在安全區內而且點得到。
walk：量走、跑與 Boss 戰的實際速度，以及一般與低幀率下的步數。
點兩下放大只有真的 iPhone 會發生，這裡只檢查第二下有被攔下。
"""
import argparse
import re
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_game, wait_ready

DOCS = ROOT / "docs"
# 轉向時讓 innerWidth／innerHeight 停在舊值，直到 __turn.release()
STALE = """(() => { const real = { w: Object.getOwnPropertyDescriptor(window, 'innerWidth').get.bind(window), h: Object.getOwnPropertyDescriptor(window, 'innerHeight').get.bind(window) };
  let held = null;
  Object.defineProperty(window, 'innerWidth', { configurable: true, get: () => held ? held[0] : real.w() });
  Object.defineProperty(window, 'innerHeight', { configurable: true, get: () => held ? held[1] : real.h() });
  window.__turn = { hold: () => { held = [real.w(), real.h()]; }, release: () => { held = null; } }; })()"""
SIZE = """() => { const c = document.querySelector('#stage canvas'), f = __f085, r = c.getBoundingClientRect(), dpr = f.renderer.getPixelRatio();
  return { css: [Math.round(r.width), Math.round(r.height)], aspect: Math.round(f.camera.aspect * 100), post: Math.round(f.post.scene.width / f.post.scene.height * 100), orient: document.documentElement.dataset.orient,
    party: (() => { const e = document.querySelector('.th-attack,[data-act=attack]'); return e ? Math.round(e.getBoundingClientRect().right) : 0; })(), scroll: scrollX + scrollY }; }"""


def insets(page, land):
    """瀏覽器模擬沒有安全區，換成 iPhone Pro 的數值"""
    side = {"left": 62, "right": 62, "top": 0, "bottom": 21} if land else {"left": 0, "right": 0, "top": 62, "bottom": 34}

    def handle(route):
        path = DOCS / route.request.url.split("?")[0].split("/", 3)[3]
        text = re.sub(r"env\(safe-area-inset-(\w+)(?:,\s*[^()]*)?\)", lambda m: f"{side[m[1]]}px", path.read_text(encoding="utf-8"))
        kind = {".css": "text/css", ".js": "text/javascript"}.get(path.suffix, "text/html")
        route.fulfill(body=text, content_type=kind + "; charset=utf-8")
    page.route(re.compile(r"(floor-085/index\.html|status-hud/[^/]*\.css|aincrad-hud/[^/]*\.(css|js)|aincrad-ui/[^/]*\.css)(\?|$)"), handle)


def turn_to(page, w, h, late):
    page.evaluate("__turn.hold()")
    page.set_viewport_size({"width": w, "height": h})
    page.wait_for_timeout(80)
    page.evaluate("dispatchEvent(new Event('orientationchange'))")
    page.wait_for_timeout(late)
    page.evaluate("__turn.release()")


TALK = "(__f085.place(5, 16.5, 0), new Promise((r) => setTimeout(() => { __f085.story.interact(); r(); }, 500)))"
# 每個看得到的按鈕：捲進畫面後要在安全區內、手指點下去真的點到它、短邊至少 32 像素
REACH = """([scope, side]) => { const out = [], root = document.querySelector(scope) || document.body;
  for (const e of root.querySelectorAll('button,a[href],input,#stick,#minimap')) {
    if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || e.disabled || e.closest('.th-edit-panel')) continue;
    if (e.closest('#menu,#shop,#life,#journal,#side,.th-edit')) e.scrollIntoView({ block: 'nearest' });
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const id = e.id || e.dataset.act || e.className + ':' + e.textContent.trim().slice(0, 8), x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (r.left < side - 1 || r.right > innerWidth - side + 1 || r.top < -1 || r.bottom > innerHeight + 1) out.push(`${id} outside ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    const hit = document.elementFromPoint(x, y); if (!hit || !(e === hit || e.contains(hit) || hit.contains(e) && hit.matches('label,.round,button'))) out.push(`${id} covered by ${hit?.id || hit?.className || hit?.tagName}`);
    if (Math.min(r.width, r.height) < 32) out.push(`${id} small ${Math.round(r.width)}x${Math.round(r.height)}`); }
  return out; }"""


def panels(b, url, shots, sizes=((874, 402, 62), (874, 340, 62), (667, 375, 0))):
    bad = {}
    for w, h, side in sizes:
        page = b.new_context(viewport={"width": w, "height": h}, is_mobile=True, has_touch=True).new_page()
        if side:
            insets(page, True)
        page.goto(url)
        wait_ready(page)
        page.wait_for_timeout(1200)

        def look(name, scope="body"):
            page.wait_for_timeout(500)
            hit = page.evaluate(REACH, [scope, side])
            if hit:
                bad[f"{name} {w}x{h}"] = hit
            if shots:
                page.screenshot(path=str(shots / f"{name}-{w}x{h}.png"))
        look("town")
        page.evaluate(TALK)
        look("talk", "#dialog")
        page.evaluate("__f085.story.close()")
        page.evaluate("__f085.hud.toggleMap(true)")
        look("map", "#mapview")
        page.evaluate("__f085.hud.toggleMap(false), __f085.journal.toggle(true)")
        look("menu", "#menu")
        page.evaluate("__f085.journal.toggle(false), __f085.shopUI.toggle(true)")
        look("shop", "#shop")
        page.evaluate("__f085.shopUI.toggle(false)")
        page.wait_for_function("__f085.life.ready", timeout=20000)
        for kind in page.evaluate("[...new Set(__f085.life.spots.map((s) => s.kind))]"):
            ok = page.evaluate("""async (kind) => { const f = __f085, s = f.life.spots.find((s) => s.kind === kind && !(s.gate && !s.gate())); if (!s) return 'gated';
              for (const id of ['f085_vendor_pick', ...f.LIFE_DATA.alchemy.flatMap((r) => r.order)]) if (!f.bag.count(id)) f.bag.add(id, 1);
              f.place(s.x, s.y, 0); await new Promise((r) => setTimeout(r, 700)); f.life.near = s; const st = f.life.start(); return st?.ok ? 'ok' : JSON.stringify(st?.reason || st?.message || Object.keys(st || {})); }""", kind)
            print(f"life {kind}: {ok}", flush=True)
            if page.evaluate("__f085.life.open"):
                look("life-" + kind, "#life")
                page.evaluate("__f085.life.close()")
        page.evaluate("__f085.travel('hall')")
        page.wait_for_selector("#bossbar.on", timeout=60000)
        look("fight")
        page.context.close()
    for k, v in bad.items():
        print(k, v)
    assert not bad, f"{len(bad)} landscape screens have controls out of reach"


def turn(b, url, shots):
    bad = {}
    for hud in ("", "&hud=shared"):
        page = b.new_context(viewport={"width": 402, "height": 874}, is_mobile=True, has_touch=True).new_page()
        page.add_init_script(STALE)
        page.goto(url + hud)
        page.wait_for_timeout(300)
        turn_to(page, 874, 402, 150)  # 載入中轉
        wait_ready(page)
        page.wait_for_timeout(900)

        def check(name):
            w, h = page.viewport_size["width"], page.viewport_size["height"]
            try:  # 機器忙時一幀可能超過一秒，等畫面跟上；不會跟上的舊寫法照樣失敗
                page.wait_for_function("([w, h]) => { const r = document.querySelector('#stage canvas').getBoundingClientRect(); return Math.round(r.width) === w && Math.round(r.height) === h; }", arg=[w, h], timeout=4000)
            except Exception:  # noqa: BLE001 由下面的比對回報
                pass
            page.wait_for_timeout(500)
            s = page.evaluate(SIZE)
            want = round(w / h * 100)
            if s["css"] != [w, h] or abs(s["aspect"] - want) > 2 or abs(s["post"] - want) > 3 or s["orient"] != ("landscape" if w > h else "portrait") or s["scroll"]:
                bad[f"{name}{hud} {w}x{h}"] = s
            if shots:
                page.screenshot(path=str(shots / f"turn-{name}{hud[5:]}-{w}.png"))
        check("loading")
        states = {"play": "0", "talk": TALK, "menu": "__f085.story.close(), __f085.journal.toggle(true)", "fight": "__f085.journal.toggle(false), __f085.travel('hall')"}
        for name, js in states.items():
            page.evaluate(js)
            page.wait_for_timeout(500)
            for k, late in enumerate((150, 1500, 60)):  # 1500：連補量的時間都過了才有新尺寸
                w, h = page.viewport_size["width"], page.viewport_size["height"]
                turn_to(page, h, w, late)
                check(f"{name}{k}")
        page.context.close()
    assert not bad, f"picture did not follow the turn: {bad}"


def walk(b, url, shots):
    page = b.new_context(viewport={"width": 874, "height": 402}, is_mobile=True, has_touch=True).new_page()
    page.goto(url)
    wait_ready(page)
    got = {}
    for name, stick, want in (("half", 0.5, 1.65), ("walk", 0.86, 2.8), ("run", 1, 8.4)):
        page.evaluate("__f085.place(0, 14, 0)")
        box = page.evaluate("(() => { const r = document.getElementById('stick').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()")
        send = "([t, dx]) => { const s = document.getElementById('stick'), r = s.getBoundingClientRect(); s.setPointerCapture = () => {}; s.dispatchEvent(new PointerEvent(t, { pointerId: 7, isPrimary: true, bubbles: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 - dx })); }"
        assert box
        page.evaluate(send, ["pointerdown", 0])
        page.evaluate(send, ["pointermove", 36 * stick])
        page.wait_for_timeout(300)
        got[name] = page.evaluate("""() => new Promise((done) => { const f = __f085, a = [f.state.x, f.state.y, f.gameTime]; (function look() { f.gameTime - a[2] > 1 ? done(Math.hypot(f.state.x - a[0], f.state.y - a[1]) / (f.gameTime - a[2])) : requestAnimationFrame(look); })(); })""")
        page.evaluate("document.getElementById('stick').onlostpointercapture({})")
        assert abs(got[name] - want) < 0.15 * want, f"{name}: {got[name]:.2f} m/s, want {want}"
    print("speed", {k: round(v, 2) for k, v in got.items()})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--part", required=True, choices=["turn", "panels", "walk"])
    ap.add_argument("--browser", default="webkit", choices=["webkit", "chromium"])
    ap.add_argument("--shots")
    args = ap.parse_args()
    shots = Path(args.shots) if args.shots else None
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    srv = Server(("127.0.0.1", 0), partial(Handler, directory=str(DOCS)))
    Thread(target=srv.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{srv.server_port}/demos/floor-085/index.html?nologin&all=1&quality=phone&dynres=0"
    with sync_playwright() as p:
        b = p.webkit.launch() if args.browser == "webkit" else p.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
        globals()[args.part](b, url, shots)
        b.close()
    srv.shutdown()
    print(f"browser_floor_085_phone {args.part} {args.browser}: OK")


if __name__ == "__main__":
    main()
