"""第 85 層早按補出：在手機直立與橫放點真正的按鈕，以固定步長（每秒 60 步）播放。
python scripts/browser_floor_085_taps.py [--heroes kirito,asuna,yuuki]
檢查：每 0.5 秒點一次攻擊，12 下都出招；特寫、換人、重生、開選單、對話或合照後不補出；補出的翻滾往當時推的方向；特寫中不能翻滾，結束後馬上可以。"""
import argparse
from functools import partial
from threading import Thread

from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_ready
from browser_floor_085_roll import SETUP

VIEWS = {"portrait": (390, 844), "landscape": (844, 390)}
# 記下真正做出的動作：都要經過 pc
WATCH = """() => {
  const f = __f085, pc = f.fight.pc; window.done = []; f.post.render = () => {};
  for (const k of ['attack', 'skill', 'dodge']) { const run = pc[k].bind(pc); pc[k] = (...v) => { const r = run(...v); if (r) done.push(k); return r; }; }
  window.foe = f.foes.list.find((q) => q.kind === 'freshcrab' && q.st !== 'dead');
  // 站在魔物旁，戰鬥鈕才會出現；牠打不死主角
  window.stand = () => { f.fight.early.drop(); advance(60); f.place(foe.x, foe.y - 5, 0); f.state.camYaw = 0; Object.assign(pc, { hp: 1e6, sp: 100, busy: 0 }); pc.fx.clear(); Object.assign(pc.cd, { dodge: 0, arc: 0, leap: 0 }); f.fight.swing = f.fight.dash = null; foe.hp = foe.max = 1e6; advance(20); pc.fx.clear(); done.length = 0; };
  // 魔物都移開，才能合照
  window.away = (d) => f.foes.list.forEach((q) => { if (q.st === 'dead') return; q.st = 'idle'; q.x += d; });
}"""


def check(page):
    ev = page.evaluate
    def tap(act):
        box = page.locator(f"[data-act={act}]").bounding_box()
        page.touchscreen.tap(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    step = lambda n: ev("(n) => advance(n)", n)
    did = lambda: ev("done.splice(0)")
    held = lambda: ev("__f085.fight.early.act")
    stand = lambda: ev("stand()")

    stand()
    for _ in range(12):
        tap("attack")
        step(30)
    step(20)
    hits = did()
    assert hits == ["attack"] * 12, hits

    def early():  # 翻滾冷卻剩 0.2 秒時再點翻滾
        stand()
        ev("__f085.fight.pc.cd.dodge = .2")
        tap("dodge")
        assert held() == "dodge" and not did()

    early()
    step(20)
    assert did() == ["dodge"], "沒有補出"
    step(60)
    assert not did(), "補了兩次"

    # 按下時推前，開始翻滾時推右
    stand()
    ev("__f085.fight.pc.cd.dodge = .2")
    page.keyboard.down("KeyW")
    tap("dodge")
    page.keyboard.up("KeyW")
    page.keyboard.down("KeyD")
    step(14)
    way = ev("(() => { const d = __f085.fight.dash; return d && [Math.sin(d.a - __f085.state.camYaw), Math.cos(d.a - __f085.state.camYaw), __f085.fight.pc.cd.dodge, __f085.fight.pc.iframe]; })()")
    page.keyboard.up("KeyD")
    assert way and way[0] > .99 and abs(way[1]) < .1, way
    assert way[2] > .7 and way[3] > .4, f"冷卻或無敵時間變了 {way}"

    # 特寫前早按的翻滾作廢；特寫中點攻擊、翻滾都沒有作用，也沒有停住的翻滾姿勢
    early()
    tap("burst")
    assert ev("__f085.burst.cutting") and held() is None, "沒有特寫或早按還留著"
    for _ in range(5):
        tap("attack")
        tap("dodge")
        step(8)
        assert ev("[__f085.burst.cutting, __f085.fight.roll, __f085.fight.dash, __f085.fight.early.act]") == [True, None, None, None]
    step(40)
    assert did() == ["skill"], "特寫後補出了別的動作"
    # 特寫一結束就能翻滾
    ev("__f085.fight.pc.cd.dodge = 0")
    tap("dodge")
    step(1)
    assert did() == ["dodge"] and ev("!!__f085.fight.roll")
    step(90)
    assert not did()

    # 攻擊途中早按大招：攻擊結束後才進特寫。同一場已播過，所以先清掉紀錄
    stand()
    ev("__f085.foes.list.forEach(f => { if (f.st === 'dead') return; f.st = 'idle'; f.x += 40; f.hx += 40; })")
    step(260)
    ev("foe.x -= 40; foe.hx -= 40")  # 其他魔物留在遠處，不讓路過的把主角拖進戰鬥
    stand()
    ev("foe.st = 'chase'")
    tap("attack")
    step(14)
    tap("burst")
    late = held()
    step(20)
    cut = ev("__f085.burst.cutting")
    step(100)
    assert late == "skill" and cut and did() == ["attack", "skill"], (late, cut)

    # 對照：只移開魔物、不合照時，早按的動作照樣補出
    early()
    ev("away(60)")
    step(20)
    assert did() == ["dodge"], "移開魔物就不補了，合照的檢查不成立"
    ev("away(-60)")

    # 換人、重生、選單、對話、合照
    start = {
        "換人": "__f085.switchHero(0)",
        "重生": "(() => { const p = __f085.fight.pc; p.hp = 0; p.dead = true; })()",
        "選單": "__f085.journal.toggle(true)",
        "地圖": "__f085.hud.toggleMap(true)",
        "對話": "__f085.story.open = true",
        "合照": "away(60); __f085.photo.open()",
    }
    end = {"選單": "__f085.journal.toggle(false)", "地圖": "__f085.hud.toggleMap(false)", "對話": "__f085.story.open = false", "合照": "__f085.photo.close()"}
    for what, run in start.items():
        early()
        ev(f"() => {{ {run}; }}")
        if what == "合照":
            assert ev("__f085.photo.busy"), "沒有進入合照"
        step(1)
        assert held() is None, f"{what}後還留著早按的動作"
        step(200)
        assert not did(), f"{what}後補出"
        if what in end:
            ev(f"() => {{ {end[what]}; }}")
        page.wait_for_timeout(1500 if what == "換人" else 50)
        step(60)
        assert not did(), f"{what}結束後補出"
    page.wait_for_function("(advance(10), !__f085.photo.busy)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--heroes", default="kirito,asuna,yuuki")
    heroes = ap.parse_args().heroes.split(",")
    with Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "docs"))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
        for name, (width, height) in VIEWS.items():
            for hero in heroes:
                page = browser.new_context(viewport=dict(width=width, height=height), has_touch=True, is_mobile=True).new_page()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.goto(f"http://127.0.0.1:{server.server_port}/demos/floor-085/?nologin&dynres=0&quality=phone&hero={hero}")
                wait_ready(page)
                page.evaluate(SETUP)
                page.evaluate(WATCH)
                check(page)
                assert not errors, errors
                print("taps", name, hero, "ok", flush=True)
                page.context.close()
        browser.close()
        server.shutdown()
    print("PASS floor 085 taps")


if __name__ == "__main__":
    main()
