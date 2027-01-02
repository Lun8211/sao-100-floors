"""Quick travel in a real browser. Run with --shots DIR for stills of the marks, the map and each arrival."""
import argparse
from functools import partial
from io import BytesIO
import json
from pathlib import Path
from threading import Thread

from PIL import Image
from playwright.sync_api import expect, sync_playwright

from browser_floor_024 import Handler, MAIN, ROOT, Server

SPOTS = {"panareze": (0, 0, 1.31), "dawn-harbor": (-425.6, -2.2, -.29), "duel-island": (391.8, -695.6, -2.86)}
STONES = {"dawn-harbor": (-424.6, -4.3), "duel-island": (390.4, -694.2)}
ROUTES = ["panareze--dawn-harbor", "panareze--duel-island"]


def instrument(route):
    # The fixture is injected only in this browser context, never on the site.
    code = MAIN.read_text(encoding="utf8")
    for old, new in [
        ("new AincradClock()", "new AincradClock({nowMs:()=> (window.slot??0)*1800000+3000})"),
        ("prepare:id => Promise.all(", "prepare:id => window.gate ?? Promise.all("),
        ("pipeline.render(scene, camera);", """
          if (window.shotCamera) {
            camera.position.set(...shotCamera[0]); camera.lookAt(...shotCamera[1]); camera.updateMatrixWorld();
          }
          renderer.info.autoReset = false; renderer.info.reset();
          pipeline.render(scene, camera);
          if (window.trace) trace.push({dt,...travel.view(),...test24.read()});"""),
        ("frame(performance.now());", """
          window.test24 = {
            send:e => actions.dispatch(e),
            music, ambient, sound, townLife,
            teleport(x,z,yaw) { player.position.set(x,.8,z); if (yaw !== undefined) actions.face(yaw); },
            read:() => ({x:player.position.x,z:player.position.z,yaw:actions.yaw,turned:player.rotation.y,
              camera:camera.position.toArray(),radius:map.radius,nav:map.nav?.id ?? null,place:placeLabel,
              draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,
              geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,
              programs:renderer.info.programs.length,goal:quest.goal(),board:quest.view().board,ferry:ferry.position.toArray(),moving:travel.moving})
          };
          frame(performance.now());"""),
    ]:
        assert code.count(old) == 1, old
        code = code.replace(old, new)
    route.fulfill(status=200, content_type="text/javascript", body=code)


SOUND = """(() => { const set = AudioParam.prototype.setTargetAtTime;
  AudioParam.prototype.setTargetAtTime = function(value,...rest) {
    if (value < 1) window.shoreGain = value; return set.call(this,value,...rest); }; })()"""


class Game:
    def __init__(self, browser, url, *, mobile=False, query="", places=(), routes=(), size=None, script=""):
        size = size or (dict(width=390, height=844) if mobile else dict(width=1280, height=720))
        self.context = browser.new_context(has_touch=mobile, is_mobile=mobile, viewport=size)
        self.page = page = self.context.new_page()
        self.errors = []
        page.on("pageerror", lambda error: self.errors.append(str(error)))
        page.on("console", lambda msg: self.errors.append(msg.text) if msg.type == "error" else None)
        page.on("response", lambda res: self.errors.append(res.url) if res.status >= 400 else None)
        page.route("**/floor-024/main.js", instrument)
        page.add_init_script(SOUND+";"+script)
        if places:
            record = json.dumps(dict(version=1, places=list(places), routes=list(routes), charts=[]))
            page.add_init_script("if (!localStorage.getItem('floor-024:map') && !(JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:map']) localStorage.setItem('floor-024:map',"+json.dumps(record)+")")
        page.goto(url+query)
        page.wait_for_function("window.test24", timeout=90000)

    def read(self):
        return self.page.evaluate("test24.read()")

    def stand(self, x, z, *yaw):
        self.page.evaluate("p=>test24.teleport(...p)", [x, z, *yaw])
        self.page.wait_for_timeout(400)

    def arrived(self, place):
        self.page.wait_for_function("!test24.read().moving", timeout=20000)
        now, (x, z, yaw) = self.read(), SPOTS[place]
        assert abs(now["x"]-x) < .01 and abs(now["z"]-z) < .01, (place, now)
        assert abs(now["yaw"]-yaw) < 1e-6 and abs(now["turned"]-yaw) < 1e-6, (place, now)
        return now

    def close(self):
        assert not self.errors, self.errors
        self.context.close()


ALL = dict(places=SPOTS, routes=ROUTES)


def keyboard(browser, url):
    game = Game(browser, url, **ALL)
    page = game.page
    game.stand(*SPOTS["dawn-harbor"])
    page.keyboard.press("m")
    expect(page.locator("#mapDialog")).to_be_visible()
    expect(page.locator("#trips button")).to_have_count(4)
    expect(page.locator("[data-place=dawn-harbor]")).to_be_disabled()
    page.evaluate("window.trace=[]")
    page.keyboard.press("Tab")
    expect(page.locator("[data-place=panareze]")).to_be_focused()
    expect(page.locator("[data-place=panareze]")).to_have_text("轉移門廣場")
    page.keyboard.press("Enter")
    page.keyboard.down("w")
    page.wait_for_function("test24.read().moving")
    expect(page.locator("#mapDialog")).to_be_hidden()
    page.wait_for_function("trace.some(f=>f.phase==='in')")
    page.keyboard.up("w")
    game.arrived("panareze")
    trace = page.evaluate("trace")
    moving = [f for f in trace if f["phase"] != "idle"]
    seconds = sum(f["dt"] for f in moving)
    assert .45 <= seconds <= .6, seconds
    change = next(i for i, f in enumerate(trace) if abs(f["x"]) < 1)
    assert trace[change-1]["dark"] == 1 and trace[change]["phase"] == "in", trace[change-1:change+1]
    still = {(f["x"], f["z"]) for f in moving}
    assert len(still) == 2, still
    # On the very first frame the camera, the place name and the trip agree with the new spot.
    first = trace[change]
    assert ((first["camera"][0]-first["x"])**2+(first["camera"][2]-first["z"])**2)**.5 < 6 and "帕納雷澤" in first["place"], first
    # Walking away from the gate and back again shows its prompt, and Escape closes the map it opens.
    game.stand(0, -2.2, 1.31)
    expect(page.locator("#inspect")).to_have_text("F · 使用轉移門")
    page.keyboard.press("f")
    expect(page.locator("#mapDialog")).to_be_visible()
    page.keyboard.press("Escape")
    expect(page.locator("#mapDialog")).to_be_hidden()
    for place, (x, z) in STONES.items():
        game.stand(x-1, z)
        expect(page.locator("#inspect")).to_have_text("F · 使用路石")
    # The logbook keeps F for itself, and an open dialog refuses a trip.
    game.stand(-430, -1.2, -1.57)
    expect(page.locator("#inspect")).to_have_text("F · 翻閱航簿")
    page.keyboard.press("f")
    expect(page.locator("#clueDialog")).to_be_visible()
    assert page.evaluate("test24.send({id:'travel.to',place:'panareze'})") == "rejected"
    page.keyboard.press("Escape")
    expect(page.locator("#clueDialog")).to_be_hidden()
    game.close()
    print(f"PASS keyboard: {seconds:.3f} s of fade over {len(moving)} frames", flush=True)


def tap_on_map(game, place, mobile):
    """Find the place on the chart the way a player does: zoomed out, at its drawn position."""
    # The window's opening animation moves the chart; on a busy machine it takes longer than its nominal time.
    box, last = game.page.locator("#mapCanvas canvas").bounding_box(), None
    while box != last:
        game.page.wait_for_timeout(200)
        last, box = box, game.page.locator("#mapCanvas canvas").bounding_box()
    x, z, _ = SPOTS[place]
    show = game.page.locator("#mapTools [data-to=all]")
    show.tap() if mobile else show.click()
    mx, my, span = (float(v) for v in game.page.locator("#mapCanvas canvas").get_attribute("data-view").split(","))
    metre = box["width"]/span
    point = (box["x"]+box["width"]/2+(x-mx)*metre, box["y"]+box["height"]/2-(-z-my)*metre)
    (game.page.touchscreen.tap if mobile else game.page.mouse.click)(*point)


def opening(page, mobile):
    """The map opens round the player at a scale that shows houses, says where the goal is, and its buttons fit a thumb."""
    view = lambda: [float(v) for v in page.locator("#mapCanvas canvas").get_attribute("data-view").split(",")]
    page.wait_for_function("document.querySelector('#mapCanvas canvas').clientWidth > 0 && document.querySelector('#mapCanvas canvas').dataset.view")
    page.wait_for_timeout(500)
    width = page.locator("#mapCanvas canvas").bounding_box()["width"]
    first = view()
    assert width/first[2] >= .9 and abs(first[0]) < first[2]/2, (width, first)
    expect(page.locator("#mapGoal")).to_contain_text("目標：")
    expect(page.locator("#mapLegend li")).to_have_count(7)
    for button in page.locator("#mapTools button").all():
        box = button.bounding_box()
        assert box["width"] >= 44 and box["height"] >= 43.5, box
    page.locator("#mapTools button").nth(1).click()
    assert view()[2] > first[2]*1.5
    if not mobile:
        page.locator("#mapCanvas canvas").hover()
        page.mouse.wheel(0, -400)
        page.wait_for_function("s => +document.querySelector('#mapCanvas canvas').dataset.view.split(',')[2] < s", arg=first[2]*1.55)
    page.locator("#mapTools [data-to=me]").click()
    assert view()[:2] != first[:2] or mobile
    size = page.evaluate("[innerWidth,innerHeight]")
    legend = page.locator("#mapLegend").bounding_box()
    assert legend["x"] >= 0 and legend["x"]+legend["width"] <= size[0] and legend["y"]+legend["height"] <= size[1], legend


def pointer(browser, url, mobile):
    game = Game(browser, url, mobile=mobile, **ALL)
    page = game.page
    press = (lambda s: page.locator(s).tap()) if mobile else (lambda s: page.locator(s).click())
    press("#openMap")
    opening(page, mobile)
    tap_on_map(game, "dawn-harbor", mobile)
    expect(page.locator("[data-place=dawn-harbor]")).to_be_focused()
    expect(page.locator("[data-place=dawn-harbor]")).to_have_attribute("aria-pressed", "true")
    expect(page.locator("#mapNote")).to_have_text("導航目標：晨曦漁港")
    assert not game.read()["moving"], "a tap on the map must not travel"
    for name in ["panareze", "dawn-harbor", "duel-island"]:
        box, size = page.locator(f"[data-place={name}]").bounding_box(), page.viewport_size
        assert box["height"] >= 43 and 0 <= box["x"] and box["x"]+box["width"] <= size["width"] and box["y"]+box["height"] <= size["height"], box
    press("[data-place=dawn-harbor]")
    game.arrived("dawn-harbor")
    page.wait_for_timeout(1500)
    now = game.read()
    assert now["nav"] is None and abs(now["radius"]-60) < .01 and "晨曦漁港" in now["place"], now
    expect(page.locator("#crossing")).to_contain_text("渡船")
    assert abs(page.evaluate("shoreGain")-.105) < .001, page.evaluate("shoreGain")
    press("#openMap")
    press("[data-place=duel-island]")
    game.arrived("duel-island")
    page.wait_for_timeout(500)
    assert "決鬥小島" in game.read()["place"] and abs(page.evaluate("shoreGain")-.025) < .001
    game.close()
    print("PASS", "touch" if mobile else "mouse", flush=True)


def records(browser, url):
    """A new player, then a reload, then the interface switched off and the review mode."""
    game = Game(browser, url)
    page = game.page
    assert page.evaluate("test24.send({id:'travel.to',place:'dawn-harbor'})") == "rejected"
    game.stand(*SPOTS["dawn-harbor"])
    expect(page.locator("#heroMessage")).to_contain_text("路石記住你了：晨曦漁港")
    page.reload()
    page.wait_for_function("window.test24")
    page.keyboard.press("m")
    expect(page.locator("#trips button")).to_have_count(3)
    expect(page.locator("[data-place=duel-island]")).to_have_count(0)
    page.locator("[data-place=dawn-harbor]").click()
    game.arrived("dawn-harbor")
    game.close()

    game = Game(browser, url, query="?hud=off", **ALL)
    assert game.page.evaluate("test24.send({id:'travel.to',place:'duel-island'})") == "accepted"
    game.arrived("duel-island")
    game.close()

    game = Game(browser, url, query="?map=review")
    page = game.page
    page.keyboard.press("m")
    # The ten places and yards of the first version, with the seven stones of travel-stops.js added since (two of them stand for planned places).
    expect(page.locator("#trips button")).to_have_count(15)
    page.locator("[data-place=bellback-arena]").click()
    page.wait_for_function("!test24.read().moving")
    assert abs(game.read()["z"]+2938) < .01
    assert page.evaluate("(JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:map']") is None
    game.close()
    print("PASS records, hud=off and review", flush=True)


CAPACITY = "() => test24.townLife.people.length + 4"


def leaks(browser, url):
    # The level is fixed: on a busy machine the automatic reduction builds shaders without shadows, which this check would count as a leak.
    game = Game(browser, url, query="?quality=laptop", **ALL)
    page = game.page
    go = "id => test24.send({id:'travel.to',place:id})"
    order = ["dawn-harbor", "duel-island", "panareze"]

    def lap(count):
        for i in range(count):
            assert page.evaluate(go, order[i % 3]) == "accepted"
            game.arrived(order[i % 3])
    lap(6)
    page.wait_for_timeout(1000)
    before = game.read()
    record = page.evaluate("(JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:map']")
    lap(50)
    page.wait_for_timeout(1000)
    after = game.read()
    print("trips", {k: (before[k], after[k]) for k in ["geometries", "textures", "programs", "draws"]}, flush=True)
    assert page.evaluate("(JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024:map']") == record
    lap(1)  # 50 trips end at the isle, so finish the round and compare the same view.
    page.wait_for_timeout(1000)
    after = game.read()
    print("after the round", {k: after[k] for k in ["geometries", "textures", "programs", "draws"]}, flush=True)
    # A walker or a crowd kit is uploaded when it is first drawn, which depends on the hour the trips ended at: a one-time cost of at most
    # two geometries or textures each and one shader program for the crowd, not a leak (a leak would grow with the 50 trips).
    lazy = 2*page.evaluate(CAPACITY)
    for k in ["geometries", "textures", "programs"]:
        assert after[k] <= before[k]+(1 if k == "programs" else lazy), (k, before[k], after[k])
    game.close()
    print("PASS 50 trips", flush=True)


def blackout(browser, url):
    """The whole picture is black while the player is moved, and the cover costs one draw."""
    game = Game(browser, url, query="?hud=off", **ALL)
    page = game.page
    page.evaluate("() => { window.gate = new Promise(go => { window.open24 = go; }); }")
    # Townsfolk who walk in and out of view would move the count of draws, so they stand still for this measurement.
    page.evaluate("() => { const {crowd,people} = test24.townLife; crowd.update = () => {}; crowd.recycle = () => false; for (const p of people) p.walker.update = () => {}; }")
    # People and their light bodies arrive one by one after the page is ready: wait until the count has stood still for two seconds.
    last, still = None, 0
    for _ in range(150):
        page.wait_for_timeout(200)
        now = game.read()["draws"]
        last, still = now, still+1 if now == last else 0
        if still >= 10:
            break
    plain = 0
    for _ in range(6):
        plain = max(plain, game.read()["draws"])
        page.wait_for_timeout(200)
    page.evaluate("test24.send({id:'travel.to',place:'dawn-harbor'})")
    page.wait_for_timeout(1200)
    image = Image.open(BytesIO(page.screenshot())).convert("RGB")
    # The shared grading lifts pure black to one dark navy, so check that nothing of the scene shows.
    brightest = max(high for _, high in image.getextrema())
    spread = max(high-low for low, high in image.getextrema())
    extra = game.read()["draws"]-plain
    assert brightest <= 14 and spread <= 3, (brightest, spread)
    assert extra <= 1, extra
    page.evaluate("open24()")
    game.arrived("dawn-harbor")
    game.close()
    print(f"PASS black: brightest channel {brightest} of 255, spread {spread}, {extra} extra draw", flush=True)


def shots(browser, url, folder):
    folder.mkdir(parents=True, exist_ok=True)
    game = Game(browser, url, size=dict(width=1600, height=900), **ALL)
    page = game.page
    marks = {"gate": [[-3.2, 3.4, 4.2], [0, 2.4, -4.5]],
             "mark-harbor": [[-421.4, 2.9, -.6], [-424.6, .8, -4.3]], "mark-isle": [[387.2, 2.9, -691.8], [390.4, .8, -694.2]]}
    for light, slot in (("day", 0), ("night", 24)):
        page.evaluate(f"window.slot={slot}")
        for (name, camera), place in zip(marks.items(), SPOTS):
            page.evaluate("id => test24.send({id:'travel.to',place:id})", place)
            page.wait_for_function("!test24.read().moving")
            page.wait_for_timeout(2500)
            page.screenshot(path=folder/f"arrive-{place}-{light}.jpg", type="jpeg", quality=88)
            page.evaluate("c=>{window.shotCamera=c}", camera)
            page.wait_for_timeout(300)
            page.screenshot(path=folder/f"{name}-{light}.jpg", type="jpeg", quality=88)
            page.evaluate("window.shotCamera=null")
    game.close()

    def map_still(name, pick=None, **options):
        game = Game(browser, url, **options)
        game.page.evaluate("test24.send({id:'ui.map'})")
        game.page.wait_for_timeout(500)
        if pick:
            tap_on_map(game, pick, options.get("mobile"))
            game.page.wait_for_timeout(300)
        game.page.screenshot(path=folder/f"map-{name}.png")
        game.close()
    map_still("all", "dawn-harbor", **ALL)
    map_still("new-player")
    map_still("harbor-only", places=["panareze", "dawn-harbor"], routes=ROUTES)
    map_still("review", query="?map=review")
    map_still("phone", "duel-island", mobile=True, **ALL)
    map_still("phone-wide", mobile=True, size=dict(width=844, height=390), **ALL)
    print("PASS stills in", folder, flush=True)


def check(browser, url):
    keyboard(browser, url)
    for mobile in [False, True]:
        pointer(browser, url, mobile)
    records(browser, url)
    blackout(browser, url)
    leaks(browser, url)


def run(session):
    """Entry point for browser_floor_024.py. These checks need their own fixture, so they open their own pages."""
    check(*session.args)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--shots", type=Path, metavar="DIR")
    parser.add_argument("--channel", default="msedge")
    args = parser.parse_args()
    with Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT/"docs"))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/demos/floor-024/"
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel=args.channel)
            if args.shots:
                shots(browser, url, args.shots)
            else:
                check(browser, url)
            browser.close()
        server.shutdown()
