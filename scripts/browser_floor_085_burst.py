"""主角大招特寫的瀏覽器檢查：介面淡出且不能按、招式名在畫面下緣四分之一、同一場再放不停戰鬥。
用法：python scripts/browser_floor_085_burst.py [--shots 資料夾]"""
import argparse
import time
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_ready

VIEWS = {"desktop": (1280, 720, False), "landscape": (844, 390, True), "portrait": (390, 844, True)}
# 特寫中：介面還看得到的元素、文字框位置（比例）、按得到的是不是畫布
LOOK = """() => {
  const r = document.querySelector('#burst-cinema .name').getBoundingClientRect(), shown = [...document.body.children].filter(e => !e.matches('#stage,script,style') && e.getClientRects().length && +getComputedStyle(e).opacity > .02).map(e => e.id || e.className);
  return {phase: document.querySelector('#burst-cinema').className, top: r.top / innerHeight, bottom: r.bottom / innerHeight, shown};
}"""


def check(page, name, hero, shots):
    page.evaluate("(()=>{const f=__f085;f.place(0,30,.6);f.state.camYaw=.6+Math.PI-.7;f.state.dist=3.6;f.state.pitch=.12})()")
    page.clock.run_for(300)
    shot = lambda what: shots and page.screenshot(path=str(shots / f"{name}-{hero}-{what}.png"))
    page.evaluate("__f085.foes.list[0].st='chase'")  # 算在戰鬥中；牠離得很遠，下一幀會自己放棄
    page.evaluate("__f085.fight.skill('leap')")
    page.clock.run_for(620)
    time.sleep(.4)  # 介面淡出是 CSS 過場，照真實時間走，不受假時鐘控制
    look = page.evaluate(LOOK)
    shot("cut")
    assert look["phase"].startswith("cut"), look
    assert not look["shown"], f"{name} {hero}: 特寫中仍看得到 {look['shown']}"
    assert look["top"] >= .75 and look["bottom"] <= 1, look
    # 特寫中按換人與合照（真的按鍵），都不起作用
    page.keyboard.press("Tab")
    page.keyboard.press("KeyP")
    page.clock.run_for(100)
    assert page.evaluate("[__f085.hero.id, !!__f085.photo.busy, __f085.burst.cutting]") == [hero, False, True], f"{name} {hero}: 特寫中換了人或疊開合照"
    page.clock.run_for(1100)
    assert not page.evaluate("document.documentElement.classList.contains('burst-cinema-shown')")
    page.clock.run_for(600)
    assert page.evaluate(LOOK)["shown"], "特寫後介面沒有回來"
    page.evaluate("(()=>{const f=__f085,p=f.fight.pc;p.cd.leap=0;p.sp=100;p.busy=0;f.fight.swing=null})()")
    away = "(()=>{const {camera:c,state:s}=__f085;return Math.hypot(c.position.x-s.x,c.position.z+s.y)})()"
    before = page.evaluate(away)
    assert page.evaluate("__f085.fight.skill('leap')") is True
    assert page.evaluate("[__f085.burst.cutting, __f085.fight.swing?.kind]") == [False, "leap"]
    page.clock.run_for(200)
    look = page.evaluate(LOOK)
    shot("again")
    assert look["phase"] == "" and look["shown"], look
    assert page.evaluate("[...document.querySelectorAll('.pop.on')].some(e => e.textContent === __f085.hero.skillName('leap'))"), "沒有招式名小字"
    assert page.evaluate(away) > before * .6, "鏡頭靠近了"


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--shots", type=Path)
    shots = args.parse_args().shots
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
    with Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "docs"))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
        for name, (width, height, phone) in VIEWS.items():
            for hero in ("kirito", "asuna", "yuuki"):
                page = browser.new_context(viewport=dict(width=width, height=height), has_touch=phone, is_mobile=phone, device_scale_factor=2 if phone else 1).new_page()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.clock.install()
                page.goto(f"http://127.0.0.1:{server.server_port}/demos/floor-085/index.html?nologin&dynres=0&quality={'phone' if phone else 'laptop'}&hero={hero}")
                wait_ready(page)
                page.wait_for_timeout(3000)
                page.clock.pause_at(page.evaluate("Date.now()+200"))
                check(page, name, hero, shots)
                assert not errors, errors
                print("burst", name, hero, "ok", flush=True)
                page.context.close()
        browser.close()
        server.shutdown()
    print("browser_floor_085_burst: OK")


if __name__ == "__main__":
    main()
