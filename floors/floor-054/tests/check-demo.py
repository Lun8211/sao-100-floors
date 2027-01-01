# MIT · ai_assisted: true · human_reviewed: true
"""F054 local WebGL smoke test. Requires Playwright and Chromium, not used in production.
Reads only the diagnostics published by the renderer. Every in-game action is a keyboard or pointer event.
"""
import argparse
import shutil
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def play(page, origin, branch, output, route, exploit, offline, timing, options):
    problems = []
    page.on("pageerror", lambda exc: problems.append(exc.stack))
    page.on("console", lambda m: problems.append(m.text) if m.type == "error" else None)
    page.on("response", lambda r: problems.append(r.url) if r.status >= 400 else None)
    page.on("request", lambda r: problems.append(r.url) if urlsplit(r.url).scheme in ("http", "https") and urlsplit(r.url).hostname != "127.0.0.1" else None)
    page.set_default_timeout(75000)
    press, down, up = page.keyboard.press, page.keyboard.down, page.keyboard.up

    def wait(condition):
        print("Waiting for", condition, flush=True)
        page.wait_for_function(
            "()=>{const d=JSON.parse(document.querySelector('#world').dataset.metrics||'{}');"
            "return " + condition + "}", timeout=180000 if exploit else 75000
        )

    def state():
        return page.evaluate("JSON.parse(document.querySelector('#world').dataset.metrics)")

    def shot(name):
        d = state()
        print(name, d["zone"], round(d["x"], 1), round(d["z"], 1), d["hp"], d.get("track"),
              d["calls"], d["triangles"], d.get("boss"), flush=True)
        assert d["error"] == 0
        assert d["calls"] < (150 if d["zone"] == "boss" else 120) and d["triangles"] < 1200000
        if output:
            page.screenshot(path=output / f"{branch}-{name}.jpg", quality=92)

    def walk(key, condition):
        down(key)
        try:
            wait(condition)
        finally:
            up(key)

    def north(z):
        walk("w", f"d.z<={z}")

    def use(target, answers=0):
        wait(f"d.action==='{target}'")
        press("f")
        for _ in range(answers):
            page.wait_for_selector("dialog[open]")
            press("f")

    entry = origin + "/demos/floor-054/"
    if offline:
        # Supply the unmodified single-file build in memory. Network stays off.
        entry = origin + "/Floor-054.html"
        data = offline.read_bytes()
        page.context.set_offline(True)
        page.route("**/*", lambda r: r.fulfill(status=200, content_type="text/html; charset=utf-8", body=data)
                   if r.request.is_navigation_request() and r.request.url.partition("?")[0] == entry else r.abort())
    page.goto(entry + "?diagnostics=1&quality=low")
    wait("d.frame>=4 && d.goal==='rain' && !d.side && !d.brief && !d.coat && !d.clear")
    shot("town")
    initial_hp = state()["hp"]
    assert page.locator("#questTitle").inner_text() == "退後一步"

    if options.shops_only or options.parade:
        def turn(dx):
            page.mouse.move(325, 204)
            page.mouse.down()
            page.mouse.move(325 + dx, 204, steps=3)
            page.mouse.up()
            wait(f"d.frame>={state()['frame']+3}")

        def choose(index=0):
            page.locator("#dialog[open] #answers button").nth(index).click()

        assert "29" in page.locator("#quest").inner_text()
        assert page.locator(".tag.beacon").is_visible()
        north(7.86)
        turn(314)
        assert not page.locator(".tag.beacon").is_visible()
        shot("outsideInn")
        walk("w", "d.x>=4.23")
        wait("d.action==='inn'")
        shot("doorInn")
        use("inn")
        wait("d.zone==='inn'")
        shot("inn")
        north(.13)
        use("rest")
        page.wait_for_selector("#dialog[open]")
        assert "2400" in page.locator("#text").inner_text()
        choose()
        assert state()["col"] == 0
        page.reload()
        wait("d.zone==='inn' && d.frame>=4")
        walk("s", "d.z>=4.66")
        use("street")
        wait("d.zone==='outside'")

        walk("a", "d.x<=.48")
        north(4.44)
        turn(-314)
        shot("outsideFlower")
        # Walking west down the middle of the door used to run into
        # Shuo. A tiny yaw error could eventually push the avatar past.
        start = state()
        assert abs(start["z"] - 4) < .85
        walk("w", f"d.x<=-4.15 || d.t>{start['t'] + 6}")
        end = state()
        print("Crossed in", round(end["t"] - start["t"], 2), "s", flush=True)
        assert end["x"] <= -4.15 and abs(end["z"] - start["z"]) < .04
        wait("d.action==='shop'")
        shot("doorShop")
        use("shop")
        wait("d.zone==='shop' && d.track==='town'")
        shot("shop")
        north(.18)
        use("florist")
        page.wait_for_selector("#dialog[open]")
        shot("shuo")
        # The new crown activity occupies the old second slot. Follow the
        # visible dismissal action and verify focus before walking again.
        page.locator("#dialog[open] #answers button", has_text="再逛逛").click()
        page.wait_for_function("()=>!document.querySelector('dialog[open]') && document.activeElement.id==='world'")
        walk("a", "d.x<=-1.28")
        use("wreath")
        page.wait_for_selector("#dialog[open]")
        shot("wreath")
        choose()
        page.reload()
        wait("d.zone==='shop' && d.frame>=4")
        walk("s", "d.z>=4.85")
        use("street")
        wait("d.zone==='outside'")
        shot("returned")
        assert not problems, problems
        print("PASS inn, direct approach to florist, wreath, reload and both exits", flush=True)
        if not options.parade:
            return
        walk("d", "d.x>=-.2")
        north(-8)
        walk("s","d.z>=-4.0")
        shot("upstream")

    if options.lake_only:
        bead = page.locator(".tag.beacon").bounding_box()
        assert bead and bead["y"] > page.viewport_size["height"] * .30
        assert not page.locator(".tag.far").count()
        # The guide used to vanish whenever the chat button appeared.
        # Cross the overlap on foot, then take the eastern stair.
    if options.lake_only or options.parade:
        north(-5.54)
        hint = page.locator("#hint")
        assert state()["action"] == "hemo" and page.locator("#use").is_visible()
        assert hint.is_visible() and "星降湖" in hint.inner_text() and "→" in hint.inner_text()
        shot("junction")
        walk("d", "d.x>=5.65")
        wait("d.action==='shore'")
        assert hint.is_hidden() and "宮苑石階" in page.locator("#use").inner_text()
        use("shore")
        wait("d.zone==='lake' && d.y>2.3 && d.track==='town'")
        shot("lake")
        if options.parade:
            north(1.38)
            walk("d","d.x>=8.2")
            use("line")
            page.locator("#answers button",has_text="下竿").click()
            page.wait_for_selector('#casting[data-phase="ready"]')
            down("Space")
            page.wait_for_selector('#casting[data-phase="cast"]')
            up("Space")
            page.wait_for_selector('#casting[data-phase="wait"]')
            page.locator('#casting button').first.click()
            page.locator('#casting span',has_text='輔助完成').first.wait_for()
            shot("landing")
            press("Escape")
            walk("a","d.x<=.2")
            print("PASS street in both directions, both shops, lake and assisted landing",flush=True)
        page.reload()
        wait("d.zone==='lake' && d.frame>=4")
        north(-20.7)
        use("toGate")
        wait("d.zone==='outside' && d.save?.lakeCrossed")
        wait("d.action==='rain'")
        assert not page.locator(".tag.beacon").count()
        # Close range swaps the quest diamond for one named F prompt.
        assert not page.locator(".tag.main").count()
        assert page.locator("#use").is_visible() and "小雨" in page.locator("#use").inner_text()
        use("rain")
        page.wait_for_selector("dialog[open]")
        assert "五個名字" in page.locator("#text").inner_text()
        shot("north")
        assert not problems, problems
        print("PASS lake junction, conversation, stairs, reload and north gate", flush=True)
        return

    def coat(before):
        start_col = 0 if before else 1200
        north(6.35)
        use("shuo")
        page.wait_for_selector("dialog[open]")
        assert "支線" in page.locator("#eyebrow").inner_text()
        shot("ticket")
        press("f")
        wait("d.side==='hemo'")
        assert state().get("goal") == ("rain" if before else None)
        if branch == "shared":
            north(-4.3)
            use("hemo", 2)
            wait("d.side==='baicen'")
            north(-14.3)
            use("baicen", 2)
        else:
            north(-14.3)
            use("baicen", 2)
            wait("d.save.phase==='afternoon' && d.side==='hemo'")
            walk("s", "d.z>=-5.5")
            use("hemo", 2)
        wait("d.side==='shuo'")
        walk("s", "d.z>=2.9")
        use("shuo")
        page.wait_for_selector("dialog[open]")
        if branch == "split":
            press("ArrowRight")
        down("Enter")
        down("Enter")
        up("Enter")
        assert "只能選一次" in page.locator("#eyebrow").inner_text()
        assert state()["col"] == start_col
        press("f")
        wait(f"d.col==={start_col + 850} && d.coat && !d.side")
        shot("coat")
        assert "850 Col" in page.locator("#text").inner_text()
        assert "抄本" not in page.locator("#text").inner_text()
        press("f")
        page.reload()
        wait("d.frame>=4 && d.coat && !d.side")
        assert state()["clear"] == (not before)
        assert state()["col"] == start_col + 850
        if before:
            assert state()["goal"] == "rain" and not state()["brief"]
            assert page.locator(".tag", has_text="守燈小徑").count() == 0

    if branch != "none" and timing == "before":
        coat(True)
    north(-17.6)
    use("rain")
    page.wait_for_selector("dialog[open]")
    assert "五個名字" in page.locator("#text").inner_text()
    shot("roster")
    press("f")
    partner = "rain" if (route == "raid") != options.cross else "boat"
    wait("d.mode==='idle' && d.guests>=4")
    if route == "teach":
        page.locator("#menu").click()
        wait("d.brief && d.save?.invitation && !d.save.firstDance && !d.route")
        page.reload()
        wait("d.frame>=4 && d.goal==='rain' && d.save?.invitation && !d.save.firstDance")
        north(-17.6)
        use("rain")
        wait("d.mode==='idle' && d.guests>=4")
    assert not state()["error"]
    assert not problems, problems
    if output:
        page.screenshot(path=output / f"{branch}-ball.jpg", quality=92)
    if route=="raid":
        page.locator("#boat").click()
        wait("d.mode==='boat'")
        page.locator("#menu").click()
        wait("d.mode==='idle'")
    page.locator("#"+partner).click()
    wait("d.mode==='"+partner+"' && d.music?.playing && d.music.seconds>.35")
    print("First dance", partner, state()["guests"], state()["music"], flush=True)
    if output:
        page.screenshot(path=output / f"{branch}-dance.jpg", quality=92)
    page.locator("#next").click()
    assert ("盾沿" if partner=="rain" else "下一槍") in page.locator("#line").inner_text()
    if output:
        page.screenshot(path=output / f"{branch}-memory.jpg", quality=92)
    page.locator("#next").click()
    assert "舟自己的名字" in page.locator("#line").inner_text()
    assert ("你欠我一支舞" if partner=="rain" else "鐵手套") in page.locator("#line").inner_text()
    if output:
        page.screenshot(path=output / f"{branch}-name.jpg", quality=92)
    page.locator("#next").click()
    wait("d.mode==='end' && d.phase===1 && d.age>3.25")
    assert not state()["error"] and not state()["music"]["failed"]
    if output:
        page.screenshot(path=output / f"{branch}-duet.jpg", quality=92)
    if route=="teach":
        page.locator("#menu").click()
        wait("d.mode==='idle'")
        assert "舟讓出了半步" in page.locator("#line").inner_text()
        page.locator("#menu").click()
    else:
        page.locator("#return").click()
    wait("d.save?.firstDance==='"+partner+"' && !d.route")
    assert state()["col"] == (850 if branch != "none" and timing == "before" else 0)
    wait("d.brief && !document.querySelector('#plan').hidden")
    if route == "teach":
        # Pausing the rehearsal cannot skip the choice, corrupt the slot or lose the briefing.
        press("Escape")
        page.reload()
        wait("d.frame>=4 && d.brief && !d.route && d.goal==='rain'")
        north(-17.6)
        use("rain")
        page.wait_for_selector("#plan[data-step=blocked]:visible")
        press("ArrowRight")
        press("Enter")
        assert "盾沿" in page.locator("#text").inner_text()
        shot("wrong")
        press("f")
    assert page.locator("#plan").get_attribute("data-step") == "blocked"
    shot("plan")
    press("f")
    assert page.locator("#plan").get_attribute("data-step") == "safe"
    shot("safe")
    press("f")
    shot("scouts")
    if route == "teach":
        press("ArrowRight")
    press("Enter")
    wait("d.goal==='arch' && d.route==='" + route + "'")
    page.wait_for_selector("dialog[open]")
    assert "花冠門" in page.locator("#text").inner_text()
    press("f")
    page.reload()
    wait("d.goal==='arch' && d.route==='" + route + "'")
    down("Shift")
    north(-25)
    up("Shift")
    shot("field")
    alternate = branch == "none" or (route == "raid") != (branch == "shared")
    if options.vista:
        north(-33.06)
        walk("d","d.x>=9.21")
        use("vista")
        wait(f"d.t>{state()['t']+.6}")
        assert state()["vista"] > 0, "The bluff camera was interrupted by a pursuer"
        shot("vista")
        walk("a","d.x<=.25")
        north(-47)
    elif alternate:
        down("Shift")
        north(-47.0)
        up("Shift")
    else:
        north(-29)
        down("j")
        wait(f"d.t>={state()['t'] + 1.1}")
        up("j")
        north(-47.0)
    use("arch")
    wait("document.querySelector('#goal').innerText.includes('斜後')")
    shot("arch")
    down("s")
    walk("a","d.x<=-1.7")
    up("s")
    wait("d.goal==='gallery'")
    walk("d","d.x>=-.28")
    north(-59.4)
    use("gallery")
    wait("d.zone==='tower'")
    north(4)
    shot("tower")
    walk("d", "d.x>=6.45")
    down("w")
    wait(f"d.t>={state()['t'] + 1.1}")
    up("w")
    assert state()["z"] >= 1.55
    walk("s", "d.z>=3.45")
    walk("a", "d.x<=0")
    use("lift")
    wait("d.goal==='brake'")
    walk("d", "d.x>=3.2")
    north(-9.1)
    if options.relay:
        walk("a","d.x<=2")
        use("relay")
        wait("!d.goal")
        shot("call")
        wait("d.action==='relay'")
        assert not state()["save"].get("brake")
        use("relay")
        walk("s","d.z>=-8.02")
        wait("!d.goal")
        shot("partner")
        wait("d.save?.bypass && d.goal==='bronze'")
        wait(f"d.t>{state()['t']+1.22}")
        shot("open")
        page.reload()
        wait("d.zone==='tower' && d.save?.bypass && d.goal==='bronze'")
        walk("d","d.x>=3.2")
    else:
        walk("a", "d.x<=-3.3")
        north(-17.85)
        shot("gates")
        use("brake")
        wait("d.goal==='bronze'")
        walk("d", "d.x>=1.2")
    if options.relay:
        north(-27.5)
        walk("a","d.x<=1.35")
    north(-31.7)
    use("bronze", 1)
    wait("d.zone==='boss'")
    shot("boss")
    assert "護甲" in page.locator("#boss em").inner_text()
    hp = state()["hp"]
    assert "王街槍騎・阿斯特" in page.locator("#boss strong").inner_text()
    assert state()["rescue"] == "ready"

    def middle():
        if state()["x"] < -.42:
            walk("d", "d.x>=-.35")
        elif state()["x"] > .42:
            walk("a", "d.x<=.35")

    middle()
    walk("w", "d.action==='answer'")
    shot("switch")
    if route == "teach":
        use("answer")
        wait("d.rescue==='yield'")
        shot("withdraw")
        wait("d.rescue==='cancel'")
        shot("cancel")
        wait("d.rescue==='ready'")
        assert state()["hp"] == hp and state()["boss"]["ratio"] == 1 and state()["boss"]["misses"] == 1
    for phase in [1, 2, 3]:
        if phase > 1:
            # Avoid the hook by withdrawing beyond its fan. Return to the ring
            # only after the last thrust lands.
            # A long render frame may carry the player past the near edge
            # of Aster's collision circle (z = -4 + 2.62). Make space to
            # cross the room before attempting to bait the opposite post.
            if ((phase==2 and options.bait) or (phase==3 and route=='raid')) and state()['z']< -1.32:
                walk('s','d.z>=-1.28')
            if phase==2 and options.bait:
                if state()["x"]>-2.96:
                    walk("a","d.x<=-2.96")
                wait("d.action==='bait'")
                press("q")
                walk("s","d.z>=2.25")
                wait("d.boss.caught===1")
                shot("left")
            elif phase==3 and route=="raid":
                if state()["x"]<2.92:walk("d","d.x>=2.92")
                wait("d.action==='bait'")
                press("q")
                walk("s","d.z>=2.25")
                wait("d.boss.caught===" + ("2" if options.bait else "1"))
                shot("snag")
            else:
                walk("s","d.z>=2.25")
                wait("d.boss.move==='hook'")
                shot("hook"+str(phase))
            wait("d.rescue==='ready'")
            middle()
            walk("w", "d.action==='answer'")
        if phase==2:
            press("q")
        else:
            use("answer")
        wait("d.rescue==='yield'")
        if phase==1: shot("step")
        start=state()
        key="d" if phase==2 or start["x"]>=0 else "a"
        down("s")
        walk(key, f"Math.abs(d.x)>1.78 && d.z>{start['z']+1.05}")
        up("s")
        wait("d.rescue==='stun'")
        if abs(state()["x"])>3.35:
            walk("a" if state()["x"]>0 else "d","Math.abs(d.x)<3")
        north(-.87)
        assert state()["boss"]["phase"] == phase
        assert state()["boss"]["passes"] == phase
        assert "破甲" in page.locator("#boss em").inner_text()
        if phase == 3 and getattr(options, "before_final_strike", None):
            options.before_final_strike()
        # A software GPU can spend much of the opening taking a still.
        # Start the attack promptly even when --shots is enabled.
        down("l")
        try:
            shot(f"phase{phase}")
            if exploit:
                wait(f"d.t>{state()['t']+20} || !d.boss || !d.hp")
                assert state()["boss"]["ratio"] == 2/3 and state()["boss"]["phase"] == 2
                assert not problems, problems
                print("PASS stationary heavy attacks cannot reach phase 3 or clear")
                return
            if phase < 3:
                wait(f"d.boss.phase>{phase} || !d.hp")
            else:
                wait("!d.boss || !d.hp")
        finally:
            up("l")
        assert state()["hp"] > 0
        if phase < 3:
            assert state()["boss"]["armored"]
    page.wait_for_selector("dialog[open]")
    assert state()["hp"] == hp, "Expected a damage-free raid"
    shot("clear")
    assert "討伐" in page.locator("#speaker").inner_text()
    if alternate or options.stairs:
        press("ArrowRight")
        press("Enter")
        middle()
        north(-15.0)
        shot("stairway")
        use("stairs")
        page.wait_for_selector("dialog[open]")
        assert "格朗札姆" in page.locator("#text").inner_text()
        shot("stairs")
    press("f")
    wait("d.zone==='outside'")
    wait("d.clear && !d.goal")
    page.wait_for_selector("dialog[open]")
    assert ("輪流" if route=="raid" else "領舞") in page.locator("#text").inner_text()
    assert state()["col"] == (2050 if branch != "none" and timing == "before" else 1200)
    shot("ending")
    if options.encore:
        page.locator('#answers button').nth(2).click()
        wait("d.mode==='encore' && d.step>4 && d.encore==='"+route+"'")
        if output:page.screenshot(path=output/f"{branch}-lead.jpg",quality=92)
        wait("d.step>15")
        if output:page.screenshot(path=output/f"{branch}-encore.jpg",quality=92)
        assert not state()["error"] and state()["music"]["playing"]
        press("Escape")
        wait("d.clear && d.zone==='outside'")
        press("Escape")
        page.locator('#answers button',has_text='護腕').click()
        shot("preview")
        page.locator('#answers button',has_text='佩戴').click()
        wait("d.equipped")
        shot("cuffs")
    elif route=="raid" and branch=="none":
        press("ArrowRight")
        press("Enter")
        wait("d.guests>=4 && d.mode==='idle'")
        assert "回憶" in page.locator("#floor").inner_text() and page.locator("#menu").inner_text()=="回城"
        page.locator("#music").click()
        wait("d.music?.playing")
        page.locator("#music").click()
        wait("d.music?.muted")
        page.locator("#menu").click()
        wait("d.clear && d.muted && d.save?.firstDance==='"+partner+"' && d.col===1200")
        print("PASS replay returned muted with unchanged first dance and reward",flush=True)
    else:
        press("f")
    if options.encore:
        north(-15.65)
        use("rain")
        page.wait_for_selector("dialog[open]")
        page.locator('#answers button',has_text="回憶").click()
        wait("d.guests>=4 && d.mode==='idle'")
        if output:page.screenshot(path=output/f"{branch}-replay.jpg",quality=92)
        page.locator("#menu").click()
        wait("d.clear && d.save?.firstDance==='"+partner+"'")
        page.reload()
        wait("d.frame>=4 && d.clear && d.zone==='outside'")
        print("PASS original dance replay after encore",flush=True)
    if branch != "none" and timing == "after":
        coat(False)
    page.reload()
    wait("d.frame>=4 && d.clear && !d.goal && !d.side")
    if options.encore:assert state()["equipped"]
    assert state()["route"] == route and state()["save"]["firstDance"] == partner
    col = 1200 if branch == "none" else 2050
    assert state()["col"] == col and state()["coat"] == (branch != "none")
    assert "055" in page.locator("#goal").inner_text()
    assert page.locator("#questKicker").inner_text() == "QUEST COMPLETE"
    assert not problems, problems
    print("PASS",route,branch,timing,col,"Col, saved ending, no browser or request errors","HP start / boss / victory",initial_hp,hp,hp)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--branch", choices=["none", "shared", "split"], default="none")
    parser.add_argument("--coat-timing", choices=["before", "after"], default="after")
    parser.add_argument("--shots", type=Path)
    parser.add_argument("--route", choices=["raid", "teach"])
    parser.add_argument("--exploit", action="store_true")
    short = parser.add_mutually_exclusive_group()
    short.add_argument("--shops-only", action="store_true", help="Enter both stores, check the direct approach and reload")
    short.add_argument("--parade", action="store_true", help="Cross the procession both ways and visit both stores and the lake pier")
    short.add_argument("--lake-only", action="store_true", help="Stop at recruitment after the east stairs and lake reload")
    parser.add_argument("--mesa", action="store_true", help="Use Mesa ANGLE for isolated Linux software rendering")
    parser.add_argument("--offline", type=Path)
    for key in ("cross", "relay", "stairs", "encore", "bait", "vista","compact"):
        parser.add_argument("--"+key, action="store_true")
    args = parser.parse_args()
    route = args.route or ("raid" if args.branch!="split" else "teach")
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    handler = partial(QuietHandler, directory=str(Path(__file__).resolve().parents[3] / "docs"))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        gpu = (["--ignore-gpu-blocklist", "--ozone-platform=headless", "--use-gl=angle", "--use-angle=gl-egl"]
               if args.mesa else ["--use-angle=swiftshader"])
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"),
                                     args=gpu + ["--enable-unsafe-swiftshader"])
        try:
            page = browser.new_page(viewport={"width": 650, "height": 366} if args.exploit or args.compact else {"width": 865, "height": 495})
            try:
                play(page, f"http://127.0.0.1:{server.server_port}", args.branch, args.shots, route, args.exploit, args.offline, args.coat_timing, args)
            except Exception:
                print(page.evaluate("document.body?.innerText"), page.evaluate("document.querySelector('#world')?.dataset.metrics"), flush=True)
                if args.shots:
                    page.screenshot(path=args.shots / f"{args.branch}-failure.jpg")
                raise
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    main()
