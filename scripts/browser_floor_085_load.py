"""第 85 層下載出問題時的實機檢查：必要的檔案、可以沒有的檔案、很慢的網路、程式檔（桌機與手機）。

用法：python scripts/browser_floor_085_load.py [--only laptop|phone] [--out 截圖目錄]
"""
import argparse
import re
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_ready

BOX = "(() => { const e = document.querySelector('#loading'), b = e?.querySelector('button'); return e && { title: e.querySelector('b').textContent, note: e.querySelector('small').textContent, button: !!b && !b.hidden, high: b?.offsetHeight }; })()"
SHOWN = "() => { const b = document.querySelector('#loading button'); return b && !b.hidden; }"
READY = "!!window.__f085?.ready"
SAVE = "localStorage.getItem('floor-085:save')"


class Net:
    """數每個檔案要了幾次；stop 裡的檔名片段一律擋掉"""

    def __init__(self, page):
        self.asked, self.stop, self.errors = {}, [], []
        page.on("pageerror", lambda e: self.errors.append(str(e)))
        page.on("request", lambda r: self.count(r.url))
        page.route("**/*", lambda r: r.abort() if any(s in r.request.url for s in self.stop) else r.continue_())

    def count(self, url):
        name = url.split("?")[0].split("/demos/")[-1]
        self.asked[name] = self.asked.get(name, 0) + 1

    def of(self, part):
        return {k: n for k, n in self.asked.items() if part in k}


def shot(page, out, name):
    if out:
        page.screenshot(path=str(out / f"{name}.png"))


def required(context, url, out, tag):
    # 先玩一次，留下存檔
    page = context.new_page()
    page.goto(url)
    wait_ready(page)
    page.evaluate("(__f085.wallet.add(777), __f085.store.flush())")
    page.wait_for_timeout(300)
    col, saved = page.evaluate("__f085.wallet.col()"), page.evaluate(SAVE)
    page.close()
    # 兩個必要的檔案（一個模型、一張貼圖）下載不到
    page = context.new_page()
    net = Net(page)
    net.stop = ["hall_dome", "ground_grass"]
    page.goto(url)
    page.wait_for_function(SHOWN, timeout=60000)
    page.wait_for_function("document.querySelector('#loading small').textContent.startsWith('有 2 個檔案')", timeout=30000)
    page.wait_for_timeout(3000)
    box = page.evaluate(BOX)
    done, total = map(int, re.search(r"(\d+)/(\d+)", box["title"]).groups())
    assert done == total - 2 and box["high"] >= 44 and "遊戲進度不受影響" in box["note"], box
    assert not page.evaluate(READY) and page.evaluate(SAVE) == saved, "save touched while loading failed"
    blocked = net.of("hall_dome") | net.of("ground_grass")
    assert list(blocked.values()) == [2, 2], blocked
    shot(page, out, f"load-required-{tag}")
    # 還是不行：同一段話再出現一次；網路好了：只抓失敗的兩個
    page.locator("#loading button").click()
    page.wait_for_function("document.querySelector('#loading button').hidden", timeout=5000)
    page.wait_for_function(SHOWN, timeout=30000)
    page.wait_for_timeout(1500)
    before = dict(net.asked)
    net.stop = []
    page.locator("#loading button").click()
    wait_ready(page)
    again = {k: n - before[k] for k, n in net.asked.items() if k in before and n != before[k]}
    assert set(again) == set(blocked) and set(again.values()) == {1}, again
    assert page.evaluate("__f085.wallet.col()") == col and page.evaluate("!document.querySelector('#loading')")
    page.close()
    # 主角在搭建場景時才下載，也一樣會問玩家
    page = context.new_page()
    stop = Net(page)
    stop.stop = ["hero_kirito"]
    page.goto(url)
    page.wait_for_function(SHOWN, timeout=90000)
    page.wait_for_timeout(1500)
    box = page.evaluate(BOX)
    assert box["title"].startswith("搭建場景") and "個檔案沒有下載完" in box["note"] and max(stop.asked[k] for k in stop.asked if "hero_kirito" in k) == 2, (box, stop.of("hero_"))
    stop.stop = []
    page.locator("#loading button").click()
    wait_ready(page)
    assert page.evaluate("__f085.hero.id === 'kirito' && __f085.wallet.col()") == col
    assert not net.errors and not stop.errors, (net.errors + stop.errors)[:3]
    page.close()


def optional(context, url, out, tag):
    page = context.new_page()
    net = Net(page)
    net.stop = ["models/sylvern", "npc_heqing", "crowd_", "sky-day", "ridge-near", "portraits/"]
    page.goto(url + "&node=nidrat")
    wait_ready(page)
    page.wait_for_timeout(1500)
    assert page.evaluate("__f085.story.npcs.heqing.mixer === null && __f085.story.npcs.heqing.g.children.length === 2"), "no stand-in for the missing person"
    page.evaluate("(() => { const n = __f085.story.npcs.heqing.def; __f085.state.x = n.x; __f085.state.y = n.y - 2.2; })()")
    page.wait_for_timeout(600)
    shot(page, out, f"load-person-{tag}")
    # 走到石脊：希爾文先用簡單的外型，照樣飛過、停下、可以說話
    page.evaluate("(() => { const f = __f085; for (const k of ['route_taken', 'lights_read', 'flow_traced', 'ridge_open']) f.quest.set('flag_f085_' + k); f.quest.set('flag_f085_sylvern_seen'); f.travel('sluice'); })()")
    page.wait_for_function("__f085.sylvern.plain && __f085.sylvern.mode === 'perch'", timeout=15000)
    start = dict(net.asked)
    page.wait_for_timeout(8000)
    storm = {k: n - start.get(k, 0) for k, n in net.asked.items() if n - start.get(k, 0) > 1}
    assert not storm, f"asked again and again: {storm}"
    assert max(net.of("sylvern").values()) == 1 and page.evaluate("__f085.quest.available().includes('sylvernPerch')"), "cannot talk to the stand-in"
    shot(page, out, f"load-sylvern-{tag}")
    # 網路恢復：30 秒後自己換成正式的模型
    net.stop = []
    page.wait_for_function("!__f085.sylvern.plain && __f085.sylvern.bones.length === 3", timeout=45000)
    page.wait_for_function("!!__f085.story.npcs.heqing.mixer", timeout=45000)
    page.wait_for_timeout(1000)
    assert max(n for k, n in net.asked.items() if re.search("sylvern|npc_heqing|crowd_|sky-day|ridge-near", k)) <= 4, net.asked
    shot(page, out, f"load-sylvern-back-{tag}")
    assert not net.errors, net.errors[:3]
    page.close()


def slow(context, url, out, tag):
    page = context.new_page()
    net, inside, held = Net(page), set(), []
    # 一個檔案第一次永遠沒有回應，第二次正常
    page.route("**/bld_shop*", lambda r: held.append(r) if not held else r.continue_())
    page.on("requestfinished", lambda r: inside.add(r.url))
    cdp = context.new_cdp_session(page)
    cdp.send("Network.enable")
    cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150, "downloadThroughput": 1_500_000, "uploadThroughput": 200_000})
    page.goto(url, wait_until="commit")
    seen, last = [], (-1, -1.0)
    quiet = False
    for _ in range(1200):
        box = page.evaluate(BOX) if not page.evaluate(READY) else None
        if not box:
            break
        m, mb = re.match(r"下載模型　(\d+)/(\d+)", box["title"]), re.search(r"已收到 ([\d.]+) MB", box["note"])
        assert not box["button"], f"asked the player although the net was only slow: {box}"
        if m:
            now = (int(m[1]), float(mb[1]) if mb else 0.0)
            assert now[0] >= last[0] and now[1] >= last[1], f"went back: {last} -> {now}"
            assert int(m[1]) < int(m[2]) or len(net.of("bld_shop")) and sum(net.of("bld_shop").values()) == 2, f"claims to be done: {box}"
            if now != last:
                seen.append(now)
            last = now
            if "網路比較慢" in box["note"]:
                if not quiet:
                    shot(page, out, f"load-slow-{tag}")
                quiet = True
                assert int(m[1]) < int(m[2]), box
        page.wait_for_timeout(200)
    wait_ready(page)
    assert held and quiet and len(seen) >= 15, (len(held), quiet, len(seen))
    assert not net.errors, net.errors[:3]
    page.close()
    return len(seen), last


def script(context, url, out, tag):
    page = context.new_page()
    net = Net(page)
    net.stop = ["floor-085/world.js"]
    page.goto(url)
    page.wait_for_function(SHOWN, timeout=30000)
    box = page.evaluate(BOX)
    assert box["title"] == "第 85 層沒有載入完成" and "再試一次" in box["note"], box
    shot(page, out, f"load-script-{tag}")
    net.stop = []
    with page.expect_navigation():
        page.locator("#loading button").click()
    wait_ready(page)
    page.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out")
    ap.add_argument("--only", choices=["laptop", "phone"])
    args = ap.parse_args()
    out = Path(args.out) if args.out else None
    if out:
        out.mkdir(parents=True, exist_ok=True)
    with Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "docs"))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
            for tag in ("laptop", "phone"):
                if args.only not in (None, tag):
                    continue
                phone, url = tag == "phone", f"http://127.0.0.1:{server.server_port}/demos/floor-085/index.html?nologin&dynres=0&quality={tag}"
                for check in (required, optional, slow, script):
                    context = browser.new_context(viewport={"width": 390, "height": 844} if phone else {"width": 1280, "height": 720}, has_touch=phone, is_mobile=phone)
                    more = check(context, url, out, tag)
                    context.close()
                    print("load", tag, check.__name__, "ok", more or "", flush=True)
            browser.close()
        server.shutdown()
    print("browser_floor_085_load: OK")


if __name__ == "__main__":
    main()
