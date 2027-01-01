# MIT · ai_assisted: true · human_reviewed: true
"""F054「先收床單」實走路線。需 Playwright 與 Chromium，僅供本機驗收。

每一步都是鍵盤或滑鼠事件。只讀 ?diagnostics=1 公布的座標、互動目標與存檔摘要，以及
畫面上的提示、對話與字幕。不設旗標、不改存檔、不移位、不要求擊殺。
每個情境使用一個全新的瀏覽器資料夾，重讀時關閉瀏覽器再由同一資料夾開啟。

    python -B floors/floor-054/tests/check-sheet-route.py --shots ../results/Q1/shots
    python -B floors/floor-054/tests/check-sheet-route.py --only main
"""
import argparse
import json
import shutil
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

# 石凳以西的站點在第一隻花庭甲的直撲距離 5.3 m 之外。
BENCH = (-7.3, -31.6)
NET = (-6.8, -29.4)   # within 1.86 m of the net, 5.7 m from the beetle
CLEAR = -23.2  # north of the gate towers, which end at z=-22
DOOR = (4.4, 7.4)    # inn door only, the window target is 3.4 m away
SILL = (3.3, 4.4)    # street side of the south window, clear of the door prompt
# Keep the full ±.4 m walking tolerance inside the 2.2 m listening radius.
# The old southwest corner (2.2,3.8) was 2.236 m away from (3.2,5.8).
LISTEN = (2.8, 4.4)
VIEW = (1.5, 13.2)   # the street south of the inn, looking north-east and up
WEST = -3.6     # the gate's west jamb keeps the first beetle beyond 5.3 m
GPU = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]


# The two taps are .73 s apart. Record each caption change instead of polling for it.
WATCH = """window.southBeats=[];{let last='null';new MutationObserver(()=>{
  const s=document.querySelector('#south-reply'),row=s?[+s.dataset.beat,s.textContent.trim()]:null;
  if(JSON.stringify(row)!==last){last=JSON.stringify(row);window.southBeats.push(row)}
}).observe(document,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-beat']})}"""


class Quiet(SimpleHTTPRequestHandler):
    # Reuse the browser connection pool for the module graph on every reload.
    protocol_version = "HTTP/1.1"
    timeout = 15

    def log_message(self, *args):
        pass


class Server(ThreadingHTTPServer):
    # A cold start asks for about a hundred modules at once. The default backlog
    # of five refused some of them on Windows and left the page on the loading card.
    request_queue_size = 128


class Run:
    """One isolated, re-readable browser profile."""

    def __init__(self, pw, origin, name, shots, mesa):
        self.pw, self.origin, self.name, self.shots = pw, origin, name, shots
        self.gpu = (["--ignore-gpu-blocklist", "--ozone-platform=headless", "--use-gl=angle",
                     "--use-angle=gl-egl", "--enable-unsafe-swiftshader"] if mesa else GPU)
        self.profile = tempfile.mkdtemp(prefix="f054-sheet-")
        self.context = self.page = None
        self.problems, self.log = [], []

    def open(self, query="", expect="d.frame>=4"):
        """Close the browser and start it again on the same profile folder."""
        if self.context:
            self.context.close()
        self.context = self.pw.chromium.launch_persistent_context(
            self.profile, executable_path=shutil.which("chromium"), args=self.gpu,
            viewport={"width": 1200, "height": 675})
        self.context.add_init_script(WATCH)
        page = self.page = self.context.pages[0]
        bad = self.problems.append
        page.on("pageerror", lambda e: bad(str(e)))
        page.on("console", lambda m: bad(m.text) if m.type == "error" else None)
        page.on("response", lambda r: bad(r.url) if r.status >= 400 else None)
        page.on("request", lambda r: bad(r.url) if urlsplit(r.url).scheme in ("http", "https")
                and urlsplit(r.url).hostname != "127.0.0.1" else None)
        page.set_default_timeout(60000)
        page.goto(self.origin + "/demos/floor-054/?diagnostics=1&quality=low" + query)
        try:
            self.wait(expect)
        except Exception:
            raise AssertionError("re-read never reached " + expect + "  " + (page.locator("#world").get_attribute("data-metrics") or "no frame"))
        return self.state()

    def close(self):
        if self.context:
            self.context.close()
        shutil.rmtree(self.profile, ignore_errors=True)

    # --- reading -----------------------------------------------------------
    def state(self):
        return json.loads(self.page.locator("#world").get_attribute("data-metrics"))

    def wait(self, condition, timeout=60000):
        self.page.wait_for_function(
            "()=>{const d=JSON.parse(document.querySelector('#world')?.dataset.metrics||'{}');return "
            + condition + "}", timeout=timeout)

    def prompt(self):
        use = self.page.locator("#use")
        return use.inner_text().replace("\n", " ").strip() if use.is_visible() else ""

    def text(self):
        return self.page.locator("#dialog[open] #text").inner_text()

    def answers(self):
        return self.page.locator("#dialog[open] #answers button").all_inner_texts()

    def note(self, name):
        d = self.state()
        row = {"step": name, "zone": d["zone"], "x": round(d["x"], 2), "z": round(d["z"], 2),
               "col": d["col"], "hp": d["hp"], "goal": d.get("goal"), "side": d.get("side"),
               "action": d.get("action"), "prompt": self.prompt(), "laundry": bool(d["save"].get("laundry")),
               "bugs": len(d.get("bugs") or []), "practice": d["practice"]}
        self.log.append(row)
        print(self.name, json.dumps(row, ensure_ascii=False), flush=True)
        assert d["error"] == 0 and not self.problems, self.problems
        if self.shots:
            self.page.screenshot(path=self.shots / f"{self.name}-{name}.png")
        return d

    # --- acting ------------------------------------------------------------
    def hold(self, key, condition, timeout=25000):
        self.page.keyboard.down(key)
        try:
            self.wait(condition, timeout)
        except Exception:
            d = self.state()
            raise AssertionError(f"{key} never reached {condition}, stopped at {d['x']:.2f}, {d['z']:.2f}")
        finally:
            self.page.keyboard.up(key)

    def go(self, x=None, z=None, slack=.4):
        """Walk along one compass axis at a time with W, A, S and D."""
        if abs(self.state()["yaw"]) > .02:
            self.page.keyboard.press("r")
            self.wait("Math.abs(d.yaw)<.02")
        for name, target, less, more in (("z", z, "w", "s"), ("x", x, "a", "d")):
            if target is None:
                continue
            stuck = 0
            while abs((now := self.state()[name]) - target) > slack:
                key = less if now > target else more
                if abs(now - target) > 1.5 + slack:
                    # Release early. A slow software frame still carries the avatar a metre.
                    self.hold(key, f"d.{name}<={target + 1.5}" if now > target else f"d.{name}>={target - 1.5}")
                else:
                    self.page.keyboard.down(key)
                    self.page.wait_for_timeout(45)
                    self.page.keyboard.up(key)
                self.wait(f"d.frame>={self.state()['frame'] + 2}")
                stuck = stuck + 1 if abs(self.state()[name] - now) < .01 else 0
                d = self.state()
                assert stuck < 8, f"{key} blocked before {name}={target}, at {d['x']:.2f}, {d['z']:.2f}"

    def use(self, target):
        self.wait(f"d.action==='{target}'", 15000)
        self.page.keyboard.press("f")

    def say(self):
        self.page.wait_for_selector("#dialog[open]")
        return self.text()

    def choose(self, label):
        self.page.locator("#dialog[open] #answers button", has_text=label).click()

    def dismiss(self):
        self.page.keyboard.press("Escape")
        self.page.wait_for_function(
            "()=>!document.querySelector('dialog[open]') && document.activeElement.id==='world'")

    def free(self):
        """The avatar still answers the movement keys."""
        a = self.state()
        # Away from the centre line, so the step never enters a beetle's reach.
        key, test = ("a", f"d.x<={a['x'] - .4}") if a["x"] <= 0 else ("d", f"d.x>={a['x'] + .4}")
        self.hold(key, test, 6000)

    def sash(self, name):
        """Stand south of the inn and drag the camera up to the south window."""
        self.go(x=VIEW[0])
        self.go(z=VIEW[1])
        self.page.mouse.move(600, 300)
        self.page.mouse.down()
        self.page.mouse.move(600 + 206, 300 - 60, steps=4)
        self.page.mouse.up()
        self.wait(f"d.frame>={self.state()['frame'] + 6} && d.yaw<-.9")
        self.note(name)
        self.page.keyboard.press("r")
        self.wait("Math.abs(d.yaw)<.02")

    def caption(self):
        strip = self.page.locator("#south-reply")
        return (int(strip.get_attribute("data-beat")), strip.inner_text().strip()) if strip.count() else None

    def beats(self, last=2):
        """Captions since the previous call, as recorded by the passive observer."""
        self.page.wait_for_function("n=>window.southBeats.some(r=>r&&r[0]===n)", arg=last, timeout=8000)
        return [tuple(r) for r in self.page.evaluate("window.southBeats.splice(0)") if r]


def to_bench(run):
    """Flower shop corner, out of the north gate, then the west verge."""
    run.go(z=-16.0)
    run.go(x=WEST)
    run.note("north-gate")
    run.go(z=CLEAR)
    run.go(x=BENCH[0])
    run.go(z=BENCH[1])


def pick_up(run, wrong_first):
    start = run.state()
    to_bench(run)
    d = run.note("bench")
    assert d.get("action") == "linen" and "拆下床單" in run.prompt(), (d.get("action"), run.prompt())
    assert d["hp"] == start["hp"] and len(d["bugs"]) == len(start["bugs"]), "bench stop must not need a fight"
    if wrong_first:
        run.page.keyboard.press("f")
        assert "第十九張" in run.say()
        run.note("before-unclip")
        run.choose("青銅方頭")
        run.page.wait_for_function("()=>document.querySelector('#speaker').textContent.includes('兜住風')")
        assert "護網" in run.text() and run.answers() == ["走到護網旁"], run.answers()
        run.note("snagged")
        run.choose("走到護網旁")
        run.page.wait_for_function("()=>!document.querySelector('dialog[open]')")
        # Still by the bench. There is only the net to use, no delivery.
        run.wait("d.action!=='linen'")
        d = run.state()
        assert not d["save"].get("laundry") and d["col"] == start["col"]
        assert "拆下床單" not in run.prompt()
        run.go(z=NET[1])
        run.go(x=NET[0], slack=.2)
        run.wait("d.action==='linenNet'", 15000)
        assert "取回床單" in run.prompt(), run.prompt()
        run.note("net")
        run.page.keyboard.press("f")
        run.page.wait_for_function("()=>document.querySelector('#toast')?.textContent.includes('重新掛好')")
        run.free()
        run.go(x=BENCH[0])
        run.go(z=BENCH[1])
        d = run.note("bench-again")
        assert d.get("action") == "linen" and not d["save"].get("laundry") and d["col"] == start["col"]
        assert d["hp"] == start["hp"], "the net and the retry stay out of reach"
    run.page.keyboard.press("f")
    assert "第十九張" in run.say()
    run.choose("紅木圓頭")
    run.wait("d.save.laundry===true")
    run.page.wait_for_function("()=>!document.querySelector('dialog[open]')")
    d = run.note("carrying")
    assert d["col"] == start["col"] and d.get("action") != "linen"
    return d


def to_town(run):
    run.go(z=CLEAR)
    run.go(x=WEST)
    run.go(z=-16.0)
    run.go(x=0)
    run.go(z=4.0)


def main_route(run):
    d = run.open()
    d = run.note("start")
    assert d["zone"] == "outside" and d["goal"] == "rain" and not d["practice"] and d["col"] == 0
    assert run.page.locator("#questTitle").inner_text() == "退後一步"
    assert not d["save"].get("laundry")
    pick_up(run, wrong_first=True)                                           # Q1.1 Q1.2
    run.open(expect="d.frame>=4 && d.save.laundry===true")                   # Q1.6 after pick-up
    run.note("reload-carrying")
    run.sash("sash-before-delivery")
    run.go(x=0)
    run.go(z=4.0)

    # Q1.3 The front door and the inner window keep the sheet.
    run.go(x=1.5)
    run.go(z=DOOR[1])
    run.go(x=DOOR[0])
    run.use("inn")
    run.wait("d.zone==='inn'")
    run.go(x=LISTEN[0], z=LISTEN[1])
    run.use("shutters")
    assert "木框在響" in run.say() and run.answers() == ["繼續"], run.answers()
    run.note("inner-window-shut")
    assert run.caption() is None
    run.dismiss()
    run.go(x=0, z=4.7)
    run.use("street")
    run.wait("d.zone==='outside'")
    run.go(x=1.5)
    run.go(z=SILL[1])
    run.go(x=SILL[0])
    run.wait("d.action==='window'", 15000)
    d = run.note("outer-window")
    assert d["save"]["laundry"] and "送床單到南窗" in run.prompt()
    run.page.keyboard.press("f")
    assert "十八張床" in run.say() and run.answers() == ["只墊會響的木框"]
    run.choose("只墊會響的木框")
    run.page.wait_for_function("()=>document.querySelector('#toast')?.textContent.includes('木栓交給禾沫')")
    run.page.wait_for_function("()=>!document.querySelector('dialog[open]')")
    run.wait("d.action!=='window'")
    d = run.note("padded-window-still-shut")
    assert d["col"] == 0
    run.go(x=0)
    run.go(x=SILL[0])
    run.wait("d.frame>=" + str(run.state()["frame"] + 20))
    assert run.state().get("action") != "window" and "送床單" not in run.prompt()

    run.open(expect="d.frame>=4 && d.save.laundry===true")                   # Q1.6 after padding
    run.go(z=SILL[1])
    run.go(x=SILL[0])
    run.wait("d.frame>=" + str(run.state()["frame"] + 20))
    d = run.note("reload-padded")
    assert d.get("action") != "window" and d["col"] == 0
    run.go(x=1.5)
    run.sash("sash-padded")

    # Q1.5 Hand the latch back and stay with Hemo.
    run.go(x=0)
    run.go(z=-4.3)
    run.use("hemo")
    assert "留一掌寬" in run.say() and run.answers() == ["等到傍晚，交還木栓"]
    run.note("hemo-latch")
    run.choose("等到傍晚，交還木栓")
    run.wait("d.col===160")
    heard = run.beats()
    print(run.name, "street captions", heard, flush=True)
    assert [b for b, _ in heard] == [0, 1, 2] and "收工" in heard[0][1] and "叩、叩" in heard[2][1]
    run.note("latch-returned")
    run.page.wait_for_selector("#south-reply", state="detached", timeout=8000)
    run.use("hemo")
    again = run.say()
    assert "留一掌寬" not in again and "交還木栓" not in "".join(run.answers()), (again, run.answers())
    run.dismiss()
    assert run.state()["col"] == 160

    # The open sash seen from the street, then the reply inside.
    run.go(z=SILL[1])
    run.go(x=SILL[0])
    run.wait("d.frame>=" + str(run.state()["frame"] + 20))
    d = run.note("outer-window-open")
    assert d.get("action") != "window"
    run.go(x=1.5)
    run.sash("sash-open")
    run.go(x=1.5)
    run.go(z=DOOR[1])
    run.go(x=DOOR[0])
    run.use("inn")
    run.wait("d.zone==='inn'")
    run.go(x=LISTEN[0], z=LISTEN[1])
    run.use("shutters")
    assert "收工了" in run.say() and run.answers() == ["離開", "再聽一次"]
    heard = run.beats()
    print(run.name, "inn captions", heard, flush=True)
    assert [b for b, _ in heard] == [0, 1, 2] and "窗簾" in heard[0][1]
    run.note("inn-listen")
    # Muted. The same three captions carry the reply.
    run.dismiss()
    run.page.wait_for_selector("#south-reply", state="detached")
    run.page.locator("#sound").click()
    run.wait("d.muted===true")
    run.use("shutters")
    run.say()
    muted = run.beats()
    assert [b for b, _ in muted] == [0, 1, 2] and run.state()["muted"]
    run.note("inn-listen-muted")
    # Leave after the first tap. The caption goes with the dialog.
    run.choose("再聽一次")
    assert [b for b, _ in run.beats(last=1)] == [0, 1]
    run.choose("離開")
    run.page.wait_for_function("()=>!document.querySelector('dialog[open]') && !document.querySelector('#south-reply')")
    run.wait("d.frame>=" + str(run.state()["frame"] + 150))
    assert run.caption() is None and run.state()["col"] == 160
    run.wait("d.action==='shutters'")
    run.note("inn-left-after-first-tap")
    assert run.page.evaluate("window.southBeats.splice(0)") == [None], "caption removed, no second tap"
    run.page.locator("#sound").click()
    run.wait("d.muted===false")

    d = run.open(expect="d.frame>=4 && d.col===160")                         # Q1.6 after the latch
    assert d["zone"] == "inn", d["zone"]
    run.go(x=LISTEN[0], z=LISTEN[1])
    run.use("shutters")
    assert "收工了" in run.say()
    run.beats()
    run.dismiss()
    run.go(x=.84)
    run.go(z=-.5)
    run.use("rest")
    assert "南窗留了一掌寬" in run.say() and "160 Col" in run.text()
    run.dismiss()
    run.go(x=0, z=4.7)
    run.use("street")
    run.wait("d.zone==='outside'")
    run.go(x=0, z=4.0)
    run.go(z=-4.3)
    run.use("hemo")
    assert "交還木栓" not in "".join(run.answers()) and "留一掌寬" not in run.say()
    run.dismiss()
    d = run.note("reload-rewarded")
    assert d["col"] == 160, "the reward is paid once"
    print("PASS main: wrong clip, net, delivery, latch, captions, three re-reads", flush=True)


def coat_route(run, latch_first):
    """Q1.4 The coat and the sheet together, in either order at Hemo's stall."""
    d = run.open()
    assert d["col"] == 0 and not d["coat"]
    run.go(z=6.35)
    run.use("shuo")
    assert "十七號" in run.say()
    run.choose("替兩班試衣")
    run.wait("d.side==='hemo'")
    pick_up(run, wrong_first=False)
    to_town(run)
    run.go(z=SILL[1])
    run.go(x=SILL[0])
    run.use("window")
    run.say()
    run.choose("只墊會響的木框")
    run.wait("d.action!=='window'")
    run.go(x=0)
    run.go(z=-4.3)
    run.use("hemo")
    assert "還是來找我試衣" in run.say() and run.answers() == ["交還木栓", "桂花攤試袖"], run.answers()
    run.note("hemo-menu")
    run.dismiss()                                    # cancel halfway, nothing is decided
    d = run.state()
    assert d["col"] == 0 and d["side"] == "hemo" and not d["coat"]
    run.free()
    run.go(x=0)

    def latch():
        run.use("hemo")
        if "還是來找我試衣" in run.say():
            run.choose("交還木栓")
            run.page.wait_for_function("()=>document.querySelector('#text').textContent.includes('留一掌寬')")
        assert run.answers() == ["等到傍晚，交還木栓"], run.answers()
        run.dismiss()                                # cancel on the second page as well
        assert run.state()["col"] == 0
        run.use("hemo")
        if "還是來找我試衣" in run.say():
            run.choose("交還木栓")
        run.choose("等到傍晚，交還木栓")
        run.wait("d.col===160")
        assert [b for b, _ in run.beats()] == [0, 1, 2]
        run.page.wait_for_selector("#south-reply", state="detached", timeout=8000)

    def cuff():
        run.use("hemo")
        if "還是來找我試衣" in run.say():
            run.choose("桂花攤試袖")
        run.page.wait_for_function("()=>document.querySelector('#text').textContent.includes('桂花染痕')")
        run.choose("只摺一次")                        # a wrong fold can be retried
        run.choose("再試一次")
        run.page.wait_for_function("()=>document.querySelector('#answers').textContent.includes('向外反摺')"
                                   "||document.querySelector('#answers').textContent.includes('桂花攤試袖')")
        if "桂花攤試袖" in "".join(run.answers()):
            run.choose("桂花攤試袖")
        run.choose("向外反摺兩道")
        run.choose("摺好收衣")
        run.wait("d.side==='baicen'")

    for step in ((latch, cuff) if latch_first else (cuff, latch)):
        step()
        d = run.note(step.__name__)
        assert not d["coat"], "the coat cannot finish at the stall"
    d = run.open(expect="d.frame>=4 && d.col===160 && d.side==='baicen'")
    assert not d["coat"] and d["goal"] == "rain"
    run.note("reload-both")
    # Finish the fittings. The ending is still the player's to choose.
    run.go(z=-14.3)
    run.use("baicen")
    run.say()
    run.choose("放下兩摺")
    run.choose("放進花冠鋪回籃")
    run.wait("d.side==='shuo'")
    run.go(z=2.9)
    run.use("shuo")
    assert "交班桌" in run.page.locator("#speaker").inner_text(), run.say()
    assert run.answers() == ["輪穿 · 守燈小徑", "剪兩領 · 旅店折價"], run.answers()
    run.note("ending-offered")
    run.dismiss()
    d = run.state()
    assert not d["coat"] and d["col"] == 160 and d["side"] == "shuo"
    print("PASS coat:", "latch first" if latch_first else "cuff first", flush=True)


def practice_route(run):
    """Q1.6 A practice session leaves the persistent slot untouched."""
    d = run.open()
    assert not d["practice"] and not d["save"].get("laundry")
    d = run.open("&practice=1")
    assert d["practice"]
    pick_up(run, wrong_first=False)
    run.note("practice-carrying")
    d = run.open("&practice=1")
    assert d["practice"] and not d["save"].get("laundry"), "practice progress ends with the page"
    d = run.open()
    assert not d["practice"] and not d["save"].get("laundry") and d["col"] == 0
    run.note("persistent-untouched")
    print("PASS practice isolation", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--shots", type=Path)
    parser.add_argument("--mesa", action="store_true")
    parser.add_argument("--only", choices=["main", "cuff-first", "latch-first", "practice"])
    args = parser.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    routes = {"main": main_route, "cuff-first": lambda r: coat_route(r, False),
              "latch-first": lambda r: coat_route(r, True), "practice": practice_route}
    docs = Path(__file__).resolve().parents[3] / "docs"
    with Server(("127.0.0.1", 0), partial(Quiet, directory=str(docs))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        try:
            for name, route in routes.items():
                if args.only in (None, name):
                    run = Run(pw, origin, name, args.shots, args.mesa)
                    try:
                        route(run)
                    except Exception:
                        # Keep the shortest replay: every recorded step up to the failure.
                        print("FAIL", name, json.dumps(run.log, ensure_ascii=False))
                        print(run.page.locator("body").inner_text()[:600], run.page.locator("#world").get_attribute("data-metrics"))
                        if args.shots:
                            run.page.screenshot(path=args.shots / f"{name}-failure.png")
                        raise
                    finally:
                        if args.shots:
                            (args.shots / f"{name}-steps.json").write_text(
                                json.dumps(run.log, ensure_ascii=False, indent=1), encoding="utf-8")
                        run.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
