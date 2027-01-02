"""第 85 層從頭玩一遍：真的按鍵、滑鼠與觸控，每段約一分鐘，各段可以單獨跑。
python scripts/browser_floor_085_play.py [--part arrive,town,...] [--view laptop,portrait,landscape] [--shots DIR]"""
import argparse
import json
import math
from functools import partial
from pathlib import Path
from threading import Thread
from time import time

from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_ready
from play_floor_085 import Player

VIEWS = {"laptop": (1280, 720), "portrait": (390, 844), "landscape": (844, 390)}
FLAGS = ["route_taken", "lights_read", "flow_traced", "ridge_open", "trihead_defeated"]
STEP_FLAGS = [0, 1, 1, 2, 3, 4, 5, 5]


class Run:
    def __init__(self, context, base, view, shots):
        self.context, self.base, self.view, self.shots, self.touch = context, base, view, shots, view != "laptop"
        self.errors, self.n = [], 0
        self.part = ""

    def open(self, login=False, node=None):
        """開新的一頁；存檔沿用這個瀏覽器裡的"""
        self.p = p = self.context.new_page()
        p.on("pageerror", lambda e: self.errors.append(str(e)))
        p.on("console", lambda m: self.errors.append(m.text) if m.type == "error" else None)
        q = f"dynres=0&quality={'phone' if self.touch else 'laptop'}" + ("" if login else "&nologin") + (f"&node={node}" if node else "")
        p.goto(f"{self.base}?{q}")
        self.me = Player(p, self.touch)
        if not login:
            wait_ready(p)
            p.wait_for_function("__f085.life.ready !== undefined", timeout=60000)
            p.wait_for_timeout(1200)
        return self.me

    def at_step(self, step, node=None, side=None, items=None, did=(), studs=False):
        """從任務的第 step 步開始；side 是接了的支線，did 是支線已做完的 (支線, 步驟)，studs 是兩槽石釘都看過：把存檔準備好再載入（這一段之前的事由前面各段測過）"""
        self.open()
        self.p.evaluate("""async ([step, flags, side, items, did, studs]) => { const f = __f085, q = f.quest;
          for (const k of flags) q.set('flag_f085_' + k); q.s.step = step; q.save();
          if (studs) { q.s.studs.L = q.s.studs.R = true; q.save(); }
          for (const id of side || []) await q.log.accept(85, id);
          for (const [id, step] of did) await q.log.advance(85, id, step); // 等它寫進存檔，否則關頁時會漏掉
          for (const [id, n] of Object.entries(items || {})) f.bag.add(id, n);
          f.store.flush(); }""", [step, FLAGS[:STEP_FLAGS[step]], side, items, list(did), studs])
        self.p.close()
        return self.open(node=node)

    def shot(self, name):
        if self.shots:
            self.n += 1
            self.p.screenshot(path=str(self.shots / f"{self.view}-{self.part}-{self.n:02d}-{name}.jpg"), type="jpeg", quality=80)

    def flash(self):
        return self.p.evaluate("(() => { const t = document.getElementById('toast'); return t.classList.contains('on') ? t.textContent : ''; })()")


def arrive(r):
    """登入、到達、看說明、和禾青說話、取下巡路圖"""
    me = r.open(login=True)
    r.p.wait_for_timeout(2500)
    r.shot("link-start")
    skip = r.p.get_by_role("button", name="SKIP")
    skip.wait_for(timeout=30000)
    skip.click()
    wait_ready(r.p)
    r.p.wait_for_timeout(1500)
    r.shot("first-look")
    me.go("heqing")
    r.shot("heqing-near")
    said = me.talk(shot=lambda n: r.shot(f"heqing-{n}"))
    assert len(said) >= 3, said
    me.go("barrel")
    r.shot("barrel")
    me.talk(shot=lambda n: r.shot(f"map-{n}"))
    assert me.see()["step"] == "toLake"
    r.shot("next-goal")


def town(r):
    """街上的人、商店、旅店、日誌、地圖、換主角、合照、日夜"""
    me = r.at_step(1)
    p = r.p
    for who in ("child", "fisher", "vendor"):
        me.go(who)
        said = me.talk(shot=lambda n, w=who: r.shot(w))
        assert said[0][1], said
        if who != "vendor":
            assert not p.locator("#shop.on").count()
    p.wait_for_selector("#shop.on", timeout=3000)
    r.shot("shop")
    col = p.evaluate("__f085.wallet.col()")
    me.press_button('#shop [data-buy="f085_vendor_dew"] button')
    assert p.evaluate("__f085.bag.count('f085_vendor_dew')") == 1 and p.evaluate("__f085.wallet.col()") < col
    r.shot("bought")
    me.tap("#closeshop") if r.touch else me.key("Escape")
    p.wait_for_timeout(300)
    assert not p.locator("#shop.on").count()
    r.shot("shop-closed")
    me.go("heqing")
    me.talk(shot=lambda n: r.shot(f"side-{n}"))
    p.wait_for_timeout(300)
    assert "支線" in r.flash() and p.evaluate("__f085.hud.goals().filter((g) => g.side).length") == 1, "接了支線要標在地圖上"
    r.shot("side-on-map")
    me.go("inn")
    r.shot("inn")
    said = me.talk(choices=[0], shot=lambda n: r.shot(f"inn-{n}"))
    r.shot("inn-after")
    before = p.evaluate("__f085.hero.id")
    me.tap("#switch") if r.touch else me.key("Tab")
    p.wait_for_function("(id) => __f085.hero.id !== id", arg=before, timeout=15000)
    p.wait_for_timeout(500)
    r.shot("hero")
    me.tap("#openJournal") if r.touch else me.key("KeyO")
    p.wait_for_timeout(500)
    r.shot("journal")
    me.press_button('#journal [data-tab="codex"]')
    p.wait_for_timeout(300)
    r.shot("codex")
    me.press_button('#journal [data-tab="save"]')
    p.wait_for_timeout(300)
    r.shot("save")
    me.press_button("#menu .close, #menu [data-close], #menu [aria-label*=關閉]") if r.touch else me.key("Escape")
    p.wait_for_timeout(400)
    assert not p.evaluate("__f085.journal.open")
    me.tap("#openMap") if r.touch else me.key("KeyM")
    p.wait_for_timeout(400)
    r.shot("map")
    me.tap("#closemap") if r.touch else me.key("KeyM")
    me.tap("#night") if r.touch else me.key("KeyN")
    p.wait_for_timeout(1200)
    r.shot("night")


def road1(r):
    """從北門跑到霧天之陰伏森道"""
    road(r, None, ["shroud"])


def road2(r):
    """從霧天之陰伏森道跑到豐饒林道"""
    road(r, "shroud", ["bounty"])


def road3(r):
    """從豐饒林道跑到迷樹"""
    road(r, "bounty", ["maze"])


def road4(r):
    """從迷樹跑到湖畔"""
    road(r, "maze", ["lake"])


def road(r, start, stops):
    me = r.at_step(1, node=start)
    for id in stops:
        x, y = r.p.evaluate("(id) => { const n = NODE(id); return [n.x, n.y]; }".replace("NODE(id)", "__f085.nodes.find((m) => m.id === id)"), id)
        t = me.walk(x, y, near=30, limit=150, tick=lambda k: r.shot(f"to-{id}"))
        print(f"    走到 {id}：{t:.0f} 秒", flush=True)
        r.p.wait_for_timeout(500)
        r.shot(id)


def herbs(r):
    """支線「補一道白線」前半：採藥，打開地圖傳送回城"""
    me = r.at_step(1, "shroud", ["one-white-stroke"], {"wet_leaf": 1, "f085_ores_01": 1})
    me.spot("herbs", "shroud")
    r.shot("herb-spot")
    me.start_life()
    got = me.play(lambda n: r.shot(f"herbs-{n}"))
    assert got["status"] == "success" and got["item"] == "f085_herbs_01", got
    r.p.wait_for_timeout(300)
    r.shot("herb-got")
    me.travel("nidrat")
    r.shot("back-in-town")
    assert r.p.evaluate("__f085.quest.sideNext('one-white-stroke').id") == "brew"


def paste(r):
    """支線「補一道白線」後半：煉金、交給禾青"""
    me = r.at_step(1, None, ["one-white-stroke"], {"wet_leaf": 1, "f085_ores_01": 1, "f085_herbs_01": 1}, did=[("one-white-stroke", "herb")])
    me.spot("alchemy")
    me.start_life()
    got = me.play(lambda n: r.shot(f"brew-{n}"))
    assert got["status"] == "success" and got["item"] == "f085_alchemy_01", got
    r.p.wait_for_timeout(700)
    me.go("heqing")
    said = me.talk(shot=lambda n: r.shot(f"give-{n}"))
    got = r.p.evaluate("[__f085.quest.side('one-white-stroke'), __f085.bag.count('f085_vendor_shears')]")
    assert got == ["done", 1], (got, r.p.evaluate("__f085.quest.sideNext('one-white-stroke')?.id"), said)
    r.shot("after")


def lake(r):
    """湖畔：岑舟、三株花、倒影、坡頂、改路（先選錯一次），接「兩隻左腳鞋」，中途重新整理再接著玩"""
    me = r.at_step(2, "lake")
    r.shot("arrive")
    me.go("cenzhou")
    me.talk(shot=lambda n: r.shot(f"cenzhou-{n}"))
    for id, picks in (("flowers", ()), ("stone", ()), ("slope", (0, 1))):
        me.go(id)
        r.shot(id)
        me.talk(choices=picks, shot=lambda n, i=id: r.shot(f"{i}-{n}"))
    assert me.see()["step"] == "flow"
    r.shot("next-goal")
    me.go("cenzhou")
    me.talk(shot=lambda n: r.shot(f"shoes-{n}"))
    me.go("prints")
    me.talk()
    at = me.see()
    r.p.reload()
    wait_ready(r.p)
    r.p.wait_for_timeout(1500)
    now = me.see()
    r.shot("reloaded")
    assert now["step"] == "flow" and r.p.evaluate("__f085.quest.sideNext('two-left-shoes').id") == "shoe", now
    print(f"    重新整理前在 {at['x']:.0f},{at['y']:.0f}（{at['node']}），之後在 {now['x']:.0f},{now['y']:.0f}（{now['node']}）", flush=True)


def shoes(r):
    """支線「兩隻左腳鞋」：看鞋印、找鞋、傳送回城、交給整備鋪"""
    me = r.at_step(3, "lake", ["two-left-shoes"])
    me.go("prints")
    me.talk()
    me.go("shoe")
    r.shot("shoe")
    me.talk(shot=lambda n: r.shot(f"shoe-{n}"))
    me.travel("nidrat")
    me.go("cobbler")
    r.shot("cobbler")
    me.talk(shot=lambda n: r.shot(f"cobbler-{n}"))
    assert r.p.evaluate("__f085.quest.side('two-left-shoes')") == "done"


def fish(r):
    """支線「浮標過花」：釣一條魚交給岑舟"""
    me = r.at_step(3, "lake", ["two-left-shoes", "across-the-petals"], {"f085_vendor_bran": 2})
    me.spot("fishing", "lake")
    r.shot("fishing-spot")
    me.start_life()
    got = me.play(lambda n: r.shot(f"fish-{n}"))
    if got["status"] != "success":
        print(f"    魚跑了一次：{got}", flush=True)
        r.p.wait_for_timeout(800)
        me.start_life()
        got = me.play()
    assert got["status"] == "success" and got["item"] == "f085_fish_01", got
    r.p.wait_for_timeout(700)
    me.go("cenzhou")
    me.talk(shot=lambda n: r.shot(f"give-{n}"))
    assert r.p.evaluate("__f085.quest.side('across-the-petals')") == "done"


def passage(r):
    """流水迴廊：邵衡、兩槽石釘、選槽（先選錯一次）"""
    me = r.at_step(3, "passage")
    r.shot("arrive")
    me.go("shaoheng")
    me.talk(shot=lambda n: r.shot(f"shaoheng-{n}"))
    me.go("studL")
    r.shot("studL")
    me.talk()
    me.go("studR")
    me.talk(choices=(0, 1), shot=lambda n: r.shot(f"studR-{n}"))
    r.shot("to-inlet")
    assert "inlet" in r.p.evaluate("__f085.quest.available()")


def inlet(r):
    """從流水迴廊逆流走到石窟入口，在巡路圖上標記"""
    me = r.at_step(3, "passage", studs=True)
    t = me.go("inlet")
    print(f"    走到石窟入口：{t:.0f} 秒", flush=True)
    r.shot("inlet")
    me.talk()
    assert me.see()["step"] == "ridge"
    r.shot("next-goal")


def arrows(r):
    """支線「炭筆畫不住的箭頭」：接下、兩處標記（第一處先選錯）"""
    me = r.at_step(4, "passage")
    me.go("shaoheng")
    me.talk(shot=lambda n: r.shot(f"offer-{n}"))
    for id in ("mark1", "mark2"):
        me.go(id)
        r.shot(id)
        me.talk(choices=(0, 1) if id == "mark1" else (1,), shot=lambda n, i=id: r.shot(f"{i}-{n}"))
    assert r.p.evaluate("__f085.quest.side('charcoal-arrows')") == "done"


def ore(r):
    """支線「石縫下的一盞燈」：接下、採礦、傳送回來交付"""
    me = r.at_step(4, "passage", ["charcoal-arrows"], did=[("charcoal-arrows", "mark1"), ("charcoal-arrows", "mark2")])
    me.go("shaoheng")
    me.talk(shot=lambda n: r.shot(f"ore-offer-{n}"))
    me.spot("mining", ore="f085_ores_01")
    r.shot("ore-spot")
    me.start_life()
    # 礦石隨機反轉，這種礦約一成的場次要等超過 60 秒裂縫才轉到頂端
    got = me.play(lambda n: r.shot(f"mine-{n}"), limit=180)
    assert got["status"] == "success" and got["item"] == "f085_ores_01", got
    r.p.wait_for_timeout(700)
    me.travel("passage")
    me.go("shaoheng")
    me.talk(shot=lambda n: r.shot(f"ore-give-{n}"))
    assert r.p.evaluate("__f085.quest.side('under-the-seam')") == "done"


def sluice(r):
    """機關房：認拉桿、轉導板（先轉錯）、過石脊、拉桿、希爾文，走到石廳門口"""
    me = r.at_step(4, "grotto")
    r.shot("arrive")
    t = me.go("spyLever")
    print(f"    入口到機關房：{t:.0f} 秒", flush=True)
    r.shot("spy")
    me.talk(shot=lambda n: r.shot(f"spy-{n}"))
    me.go("plate")
    r.shot("plate")
    me.talk(choices=(0, 1), shot=lambda n: r.shot(f"plate-{n}"))
    r.p.wait_for_timeout(1500)
    r.shot("ridge-open")
    me.go("lever")
    r.shot("lever")
    me.talk(shot=lambda n: r.shot(f"lever-{n}"))
    assert me.see()["step"] == "boss"
    r.p.wait_for_timeout(600)
    r.shot("next-goal")
    if "sylvernPerch" in r.p.evaluate("__f085.quest.available()"):
        me.go("sylvernPerch")
        me.talk(choices=(0,), shot=lambda n: r.shot(f"sylvern-{n}"))
    h = r.p.evaluate("(() => { const n = __f085.nodes[8], s = __f085.nodes[7], L = Math.hypot(n.x - s.x, n.y - s.y); return [n.x - (n.x - s.x) / L * 40, n.y - (n.y - s.y) / L * 40]; })()")
    me.walk(*h, near=3)
    r.p.wait_for_timeout(500)
    r.shot("hall-ahead")
    assert not r.p.evaluate("__f085.fight.tri.engaged")


def battle(r):
    """打贏一隻狂熱蕈菇"""
    me = r.at_step(1, "bounty")
    p = r.p
    for _ in range(5):  # 牠會散步：走到以後離太遠，就再往牠現在的位置走
        t = p.evaluate("(() => { const f = __f085, q = f.foes.list.filter((o) => o.kind === 'mushroom' && !o.elite && o.st !== 'dead').sort((a, b) => Math.hypot(a.x - f.state.x, a.y - f.state.y) - Math.hypot(b.x - f.state.x, b.y - f.state.y))[0]; return [q.x, q.y]; })()")
        me.walk(*t, near=7, fight=False)
        if any(math.hypot(f[0] - s["x"], f[1] - s["y"]) < 10 for s in [me.see()] for f in s["foes"] if f[3] == "mushroom"):
            break
    r.shot("foe-ahead")
    me.fight(near=11, dodge=True)
    r.shot("won")
    print("    打完第一場：", p.evaluate("[__f085.fight.kills, __f085.fight.pc.hp]"), flush=True)
    assert p.evaluate("__f085.fight.kills") and not p.evaluate("__f085.fight.pc.dead")


def fall(r):
    """站著挨打、喝藥、倒下後在原來的地點站起來"""
    me = r.at_step(1, "bounty", None, {"f085_vendor_dew": 2})
    p = r.p
    hp = lambda: p.evaluate("__f085.fight.pc.hp")
    alive = "__f085.foes.list.some((q) => q.st !== 'dead' && q.st !== 'idle' && Math.hypot(q.x - __f085.state.x, q.y - __f085.state.y) < 12)"
    drank, t0 = False, time()
    while time() - t0 < 100 and not p.evaluate("__f085.fight.pc.dead"):  # 站著挨打
        if not p.evaluate(alive):
            t = p.evaluate("(() => { const f = __f085, q = f.foes.list.filter((o) => o.st !== 'dead').sort((a, b) => Math.hypot(a.x - f.state.x, a.y - f.state.y) - Math.hypot(b.x - f.state.x, b.y - f.state.y))[0]; return [q.x, q.y]; })()")
            me.walk(*t, near=3, limit=20, fight=False)
        if not drank and hp() < 1000:
            r.shot("hurt")
            me.tap('#quick button') if r.touch else me.key("Digit1")
            p.wait_for_timeout(400)
            r.shot("potion")
            drank = p.evaluate("__f085.bag.count('f085_vendor_dew')") == 1
            assert drank, r.flash()
        p.wait_for_timeout(300)
    assert p.evaluate("__f085.fight.pc.dead"), f"站著挨打 100 秒還沒倒：{hp()}"
    print(f"    站著挨打 {time() - t0:.0f} 秒倒下", flush=True)
    r.shot("dead")
    p.wait_for_function("!__f085.fight.pc.dead", timeout=10000)
    p.wait_for_timeout(900)
    r.shot("back")
    s = me.see()
    assert s["hp"] == 1500 and s["step"] == "toLake", s


def after(r):
    """打贏之後：回城台詞、木桶上的新圖、上行出口、合照"""
    me = r.at_step(6)
    p = r.p
    r.shot("home")
    p.wait_for_timeout(2500)
    r.shot("home-talk")
    me.go("barrel")
    me.talk(shot=lambda n: r.shot(f"barrel-{n}"))
    r.shot("done")
    me.go("heqing")
    me.talk(shot=lambda n: r.shot(f"heqing-{n}"))
    me.tap(".gp-desk") if r.touch else me.key("KeyP")
    p.wait_for_timeout(6000)
    r.shot("photo")
    p.wait_for_timeout(4000)
    r.shot("photo-result")
    if p.locator(".gp-preview button").count():
        me.tap(".gp-preview button >> nth=-1")
    p.wait_for_timeout(1500)
    r.shot("photo-closed")


PARTS = {f.__name__: f for f in (arrive, town, road1, herbs, paste, road2, battle, fall, road3, road4, lake, shoes, fish, passage, inlet, arrows, ore, sluice, after)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--part")
    ap.add_argument("--view", default="laptop")
    ap.add_argument("--shots", type=Path)
    args = ap.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    server = Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "docs")))
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
            for view in args.view.split(","):
                for name in args.part.split(",") if args.part else PARTS:
                    w, h = VIEWS[view]
                    context = browser.new_context(viewport={"width": w, "height": h}, is_mobile=view != "laptop", has_touch=view != "laptop")
                    run = Run(context, f"http://127.0.0.1:{server.server_port}/demos/floor-085/index.html", view, args.shots)
                    run.part, t = name, time()
                    PARTS[name](run)
                    assert not run.errors, run.errors[:5]
                    context.close()
                    print(f"{view:9} {name:10} {time() - t:5.1f} 秒 ok", flush=True)
            browser.close()
    finally:
        server.shutdown()
    print("browser_floor_085_play: OK")


if __name__ == "__main__":
    main()
