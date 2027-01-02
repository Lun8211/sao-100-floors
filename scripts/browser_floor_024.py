"""Playwright smoke tests. Run with --walk for real-time keyboard and touch round trips.

Each scripts/browser_floor_024_<module>.py adds its own checks in run(session), where
session(**context options) opens a ready page with window.test24 and fails on page errors.
scripts/parts_floor_024.py runs each of them on its own, with a new browser."""
import argparse
import os
import sys
from base64 import b64decode
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
# The shared minigames before they are upstream: F024_MINIGAMES=<folder> serves it under /shared/minigames/ and turns
# minigame-flag.js on in the test pages only. Without it the flag stays as committed and the minigames module skips.
MG_DIR = os.environ.get("F024_MINIGAMES")
MAIN = ROOT / "docs/demos/floor-024/main.js"


class Server(ThreadingHTTPServer):
    request_queue_size = 128  # the default of 5 refuses some of the modules a page asks for at once

    def handle_error(self, request, client_address):
        # A page that is left drops its open downloads; that is no error, and it would bury the real one.
        if not isinstance(sys.exc_info()[1], ConnectionError):
            super().handle_error(request, client_address)


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".mjs": "text/javascript"}  # the shared modules; Windows may not know it

    def translate_path(self, path):
        p = path.split("?")[0]
        if MG_DIR and p.startswith("/shared/minigames/"):
            return os.path.join(MG_DIR, p[len("/shared/minigames/"):])
        return super().translate_path(path)

    def do_GET(self):
        # The opening of LINK START is skipped in test pages, except where ?login asks for it.
        path = self.path.split("?")[0]
        if path.rstrip("/").endswith("floor-024") or path.endswith("floor-024/index.html"):
            page = (ROOT / "docs/demos/floor-024/index.html").read_bytes().decode("utf8")
            if "login" not in self.path.split("?", 1)[-1].replace("nologin", ""):
                page = page.replace("<title>", "<script>window.floor024NoLogin = true</script><title>", 1)
            body = page.encode("utf8")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def log_message(self, *args):
        pass


def instrument(route):
    # The fixture is injected only in this browser context, never on the site.
    code = MAIN.read_text(encoding="utf8").replace(
        "new AincradClock()", "new AincradClock({nowMs:()=> (window.slot??41)*1800000+3000})"
    ).replace("frame(performance.now());", """
      window.test24 = {
        player: player.position, camera, actions, hud, solids, Raycaster: T.Raycaster, foes, vitals,
        wilds, townLife, herbs, herbalist, life, chests, rulers, pets, stand:(x,z,y)=>footing({city,land})(x,z,y), quest, progress, growth, bag, loot, scene, music, ambient, sound, wallet, shop, gear, smithy, gearHouses, city, items, menu, settings, travel, winter, status, sail, crabLead, winterScene, nearLayer, xmas, snowCover, mastBlock,
        get board(){ return dayBoard; },
        get groupPhoto(){ return groupPhoto; },
        hours(){ return clock.time.hours; },
        get fight(){ return typeof fight === 'undefined' ? null : fight; },
        // The camera goes along at once, as in the game's own travel. Left to the next step, it could draw one frame from the old
        // place with what is near the new one, and whatever that shows is uploaded and stays.
        teleport(x,z,y=.8){ player.position.set(x,y,z); follow(0); },
        face(yaw){ actions.dispatch({id:'camera.look',dx:(actions.yaw-yaw)/.008}); },
        read(){return {rain:sky.rain.visible, fog:scene.fog.density,
          flip, hand:notice.rotation.x, lights:scene.children.filter(
            o=>o.isInstancedMesh && o.material.emissiveIntensity>2).length,
          geometry:renderer.info.memory.geometries, draws:renderer.info.render.calls,
      camera:camera.position.toArray()}}
      };
      frame(performance.now());""")
    draw = "pipeline.render(scene, camera);"
    assert code.count(draw) == 1, "main.js must render the frame once through pipeline.render(scene, camera);"
    # Count every pass of a frame and allow a fixed review camera.
    # The review camera is set before the scene decides what is too far or hidden, or it would decide for the player's own camera.
    far = "lightBodies.update(player.position,"
    assert code.count(far) == 1, "main.js must call lightBodies.update(player.position, ...) once, before it draws"
    # The townspeople ask first whether they are in the picture. Without the review camera there, they answered for the game's own camera
    # in every frame with a step of the game and for this one in the others: 83,400 and 87,800 triangles in turn at one place.
    folk = "updateFolk(player.position,hours,dt);"
    assert code.count(folk) == 1, "main.js must call updateFolk(player.position,hours,dt); once a frame, before the other people"
    for first in (folk, far):
        code = code.replace(first, """
      if (window.shotCamera) {
        camera.position.set(...shotCamera[0]); camera.lookAt(...shotCamera[1]); camera.updateMatrixWorld();
      }
      """+first)
    code = code.replace(draw, """
      renderer.info.autoReset = false; renderer.info.reset();
      pipeline.render(scene, camera);
      if (window.samples) samples.push([performance.now(), renderer.info.render.calls, renderer.info.render.triangles]);
      window.review24 = {renderer, scene, heroes:hero.models};""")
    route.fulfill(status=200, content_type="text/javascript", body=code)


def ready(page, url):
    """Opens the page and waits until it can be played. If it never can, the message says what was missing."""
    waiting, broken, errors = [], [], []

    def lost(r):
        # Leaving the page before cancels its downloads; only what this load asked for counts.
        if r.url in waiting:
            waiting.remove(r.url)
            broken.append(f"{r.url} {r.failure}")

    seen = dict(request=lambda r: waiting.append(r.url), requestfinished=lambda r: waiting.remove(r.url) if r.url in waiting else None,
                requestfailed=lost, crash=lambda _: broken.append("page crashed"), pageerror=lambda error: errors.append(str(error)),
                console=lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    for event, note in seen.items():
        page.on(event,note)
    try:
        page.goto(url)
        page.wait_for_function("window.test24 && document.querySelector('output').textContent.includes('WASD')",timeout=90000)
    except Exception as error:
        raise AssertionError(f"page not ready, waiting for {waiting}, failed {broken}, errors {errors}") from error
    for event, note in seen.items():
        page.remove_listener(event,note)


@contextmanager
def opened(browser, url, **options):
    ctx = browser.new_context(**(options if "no_viewport" in options else {"viewport":dict(width=1280,height=720),**options}))
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.route("**/floor-024/main.js", instrument)
    if MG_DIR:
        page.route("**/floor-024/minigame-flag.js", lambda route: route.fulfill(status=200, content_type="text/javascript", body="export const minigames = true;"))
    ready(page,url)
    yield page
    assert not errors, errors
    ctx.close()


def run_modules(browser, url, only):
    names = []
    for path in sorted(Path(__file__).parent.glob("browser_floor_024_*.py")):
        name = path.stem.removeprefix("browser_floor_024_")
        if only and name != only:
            continue
        names.append(name)
        spec = spec_from_file_location(path.stem,path)
        module = module_from_spec(spec)
        spec.loader.exec_module(module)
        module.run(partial(opened,browser,url))
        print("PASS",name,flush=True)
    assert names or not only, f"no scripts/browser_floor_024_{only}.py"


def check(browser, url, mobile, long_walk):
    ctx = browser.new_context(has_touch=mobile, is_mobile=mobile,
                              viewport=dict(width=390,height=844) if mobile else dict(width=1280,height=720))
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("response", lambda response: errors.append(response.url) if response.status >= 400 else None)
    page.route("**/floor-024/main.js", instrument)
    ready(page,url)
    # A phone gets the short line; the reasons stand on the board at the harbour.
    expect(page.locator("#board")).to_contain_text("湖霧 · 渡船停航" if mobile else "強風、湖霧")
    assert page.evaluate("test24.read().lights > 0")
    page.evaluate("window.slot=1")
    page.wait_for_function("test24.read().rain")
    page.evaluate("window.slot=0")
    page.wait_for_function("!test24.read().rain && !test24.read().lights")
    page.evaluate("window.slot=41")
    if mobile:
        page.locator("#sound").tap()
        expect(page.locator("#sound")).to_have_text("音效關")
    cdp = ctx.new_cdp_session(page)
    stick = page.locator("#stick").bounding_box()

    def travel(direction, until):
        if mobile:
            point = dict(x=stick["x"]+61,y=stick["y"]+(16 if direction=="w" else 106))
            cdp.send("Input.dispatchTouchEvent", dict(type="touchStart",touchPoints=[point]))
        else:
            page.keyboard.down(direction)
        try:
            page.wait_for_function(until, timeout=240000 if long_walk else 8000)
        finally:
            if mobile:
                cdp.send("Input.dispatchTouchEvent",dict(type="touchEnd",touchPoints=[]))
            else:
                page.keyboard.up(direction)

    page.evaluate("test24.face(0)")
    travel("w","test24.player.x < -429.5" if long_walk else "test24.player.x < -1")
    if not mobile:
        # Page.setWebLifecycleState does not fire events in headless Edge (document.hidden
        # stays false in headless mode).  Dispatch synthetic visibilitychange to verify
        # that the game's reset() and resetTime() handlers work correctly.
        page.evaluate("""() => {
          window.transitions=[];
          for (const type of ['visibilitychange','freeze','resume']) {
            document.addEventListener(type,()=>transitions.push(type+':'+document.visibilityState));
          }
        }""")
        page.keyboard.down("w")
        # First event simulates tab-away: reset() clears keys, resetTime() zeros timer.
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        page.wait_for_timeout(250)
        # Second event simulates return: resetTime() fires again, carried reset to 0.
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        trans = page.evaluate("window.transitions")
        print("lifecycle",trans,flush=True)
        assert len(trans) >= 2, "visibilitychange handlers not called: " + str(trans)
        after = page.evaluate("test24.player.x")
        page.wait_for_timeout(300)
        # keys Set was cleared by reset() on first event; player should not have moved.
        assert abs(page.evaluate("test24.player.x")-after) < .1, "movement continued after resume"
        page.keyboard.up("w")
    if not long_walk:
        page.evaluate("test24.teleport(-430,0)")
    page.wait_for_function("test24.read().flip===1 && test24.read().hand===0")
    if long_walk:
        travel("s","test24.player.x >= 0")
        print("round trip passed",mobile,flush=True)
    order = ["logbook","buoy"]
    if mobile:
        order.reverse()
    for i,id_ in enumerate(order):
        page.evaluate("([x,z])=>test24.teleport(x,z)",[-430,0] if id_=="logbook" else [-434,6])
        action = page.locator("#inspect")
        expect(action).to_be_visible()
        if mobile:
            action.tap()
        else:
            page.keyboard.press("f")
        expect(page.locator("#clueDialog")).to_be_visible()
        expect(page.locator("#clueClose button")).to_be_focused()
        if i:
            expect(page.locator("#clueDialog svg")).to_be_visible()
        else:
            expect(page.locator("#clueDialog svg")).to_be_hidden()
        page.keyboard.press("Escape")
        expect(page.locator("#clueDialog")).to_be_hidden()
        ready(page,url)
        assert page.evaluate("JSON.parse((JSON.parse(localStorage.getItem('floor-024:save')||'{}').data||{})['floor-024.bells']).found") == order[:i+1]
    expect(page.locator("#summary")).to_contain_text("東北步橋")
    assert not errors, errors
    print("PASS", "touch" if mobile else "keyboard", order,flush=True)
    ctx.close()


def failures(browser,url):
    page = browser.new_page()
    page.route("**/floor-024/main.js",instrument)
    page.add_init_script("Storage.prototype.setItem=()=>{throw new DOMException('quota')}")
    ready(page,url)
    for point in [[-430,0],[-434,6]]:
        page.evaluate("([x,z])=>test24.teleport(x,z)",point)
        page.locator("#inspect").click()
        page.keyboard.press("Escape")
    expect(page.locator("#summary")).to_contain_text("本次進度未保存")
    expect(page.locator("#summary")).to_contain_text("東北步橋")
    page.route("**/world/data.json", lambda route: route.fulfill(status=503,body="unavailable"))
    page.goto(url)
    # A server error is a file that did not arrive: the player is asked and can try again (more in browser_floor_024_load.py).
    expect(page.locator("#loadAsk")).to_contain_text("有 1 個檔案沒有下載完",timeout=90000)  # a whole page load, as in ready()
    page.unroute("**/world/data.json")
    page.locator("#loadAsk [data-load=again]").click()
    page.wait_for_function("window.test24 && document.querySelector('output').textContent.includes('WASD')",timeout=90000)
    page.close()
    print("PASS quota and HTTP 503",flush=True)


def perf(browser, url, width, height, label):
    """Measure frame intervals at the harbor: 10 s warmup then 60 s sample."""
    ctx = browser.new_context(viewport=dict(width=width, height=height))
    page = ctx.new_page()
    page.route("**/floor-024/main.js", instrument)
    ready(page, url)
    page.evaluate("test24.teleport(-430,0)")
    page.wait_for_function("test24.read().flip===1")
    # Inject frame-interval + draw-call collector (reads renderer.info BEFORE autoReset)
    page.evaluate("""() => {
        window._frames = [];
        window._drawSamples = [];
        window._geoSamples = [];
        const orig = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = function(cb) {
            return orig(ts => {
                cb(ts);
                // read after pipeline.render(), before next frame resets stats
                const r = test24.read();
                window._frames.push(ts);
                window._drawSamples.push(r.draws);
                window._geoSamples.push(r.geometry);
            });
        };
    }""")
    page.wait_for_timeout(10000)   # warmup
    page.evaluate("window._frames=[]; window._drawSamples=[]; window._geoSamples=[]")
    page.wait_for_timeout(60000)   # 60 s sample
    stats = page.evaluate("""() => {
        const f = window._frames;
        if (f.length < 2) return null;
        const dt = [];
        for (let i = 1; i < f.length; i++) dt.push(f[i] - f[i-1]);
        dt.sort((a,b) => a-b);
        const med = dt[Math.floor(dt.length/2)];
        const p95 = dt[Math.floor(dt.length*0.95)];
        const draws = window._drawSamples;
        const geos = window._geoSamples;
        const medDraws = draws.slice().sort((a,b)=>a-b)[Math.floor(draws.length/2)]||0;
        return {frames: f.length, med: +med.toFixed(2), p95: +p95.toFixed(2),
                draws: medDraws, geoMin: Math.min(...geos), geoMax: Math.max(...geos)};
    }""")
    geo_stable = stats['geoMax'] == stats['geoMin']
    print(f"PERF {label} {width}x{height}: frames={stats['frames']} "
          f"med={stats['med']}ms p95={stats['p95']}ms "
          f"draws={stats['draws']} geo={stats['geoMin']}-{stats['geoMax']}"
          f"{'(stable)' if geo_stable else '(LEAK!)'}",flush=True)
    assert geo_stable, f"geometry count not stable: {stats['geoMin']}-{stats['geoMax']}"
    ctx.close()
    return stats


# name, player x/z, camera position and target. None keeps the follow camera.
SHOTS = [
    ("plaza", 3, 0, [[9,3.6,6.5],[0,2.4,-3]]),
    ("canal", -44, 0, [[-54,3.2,19],[-53,3.6,0]]),
    ("market", -97, -36, [[-109,3.4,-30],[-91,2.6,-19]]),
    ("dock", -98, 40, [[-97,3.6,28],[-111,3,54]]),
    ("gate", -124, 1, [[-118,2.6,.5],[-131,4.6,0]]),
    ("grocery", -121.55, -2.3, [[-116.5,2.8,1.6],[-120.2,2.2,-5.9]]),
    ("smithy", -114, -30.6, [[-109,3.2,-22.6],[-113,2.6,-33.6]]),
    ("tailor", -69, -30.6, [[-63,2.4,-30.1],[-71,1.8,-33.6]]),
    ("xmas", 0, 12, [[0,4.5,14],[0,4,-14]]),
    ("xmas-harbor", -12, 18, [[-12,3.5,18],[-14,1.5,36]]),
    ("xmas-bridge", 97, -50, [[97,3.6,-50],[97.5,2,-66]]),
    ("north", 0, -40, [[12,2.2,-50],[0,1.4,-50]]),
    ("road", -165, 0, None),
    ("harbor", -426, 1, [[-421,3.4,3.6],[-430,1.9,-3]]),
    ("lake", -429, 3, [[-426.5,2.8,3],[-434,.5,9.5]]),
    ("fork", 0, -140, [[-1.5,3.6,-137],[4,1.6,-155]]),
    ("walkway", 147, -418, [[144,3.8,-412],[143,1.4,-438]]),
    ("lookout", 314, -703, [[309.5,3.2,-704],[400,5,-699]]),
    ("isle", 394, -699, [[388,3.4,-694],[400,3,-700]]),
    ("ring", 400, -709, [[391,6.5,-721],[401,2.4,-705]]),
    ("hero", -165, 0, [[-167.6,2.1,1.5],[-165,1.75,0]]),
]
# The budget of the whole frame, the same as in browser_floor_024_frame.py. The frame time is the laptop's.
LIMITS = {"laptop": dict(p95=16.7, calls=120, triangles=120_000, textures=170), "phone": dict(calls=120, triangles=50_000, textures=170)}
SCREENS = {"laptop": dict(viewport=dict(width=1920,height=1080)),
           "phone": dict(viewport=dict(width=844,height=390),device_scale_factor=2,has_touch=True,is_mobile=True)}
HEADINGS = [k*.785 for k in range(8)]
# Includes the hero standing by, and textures that only a compiled shader refers to.
TEXTURES = """() => {
  const {renderer,scene,heroes} = review24, seen = new Set();
  const add = v => { if (v?.isTexture && !v.isRenderTargetTexture && !v.isDepthTexture) seen.add(v.source); };
  for (const root of [scene,...Object.values(heroes()).map(h => h.group)]) root.traverse(o => {
    for (const m of [o.material].flat()) {
      if (!m) continue;
      Object.values(m).forEach(add);
      for (const u of Object.values(renderer.properties.get(m).uniforms ?? {})) [u?.value].flat().forEach(add);
    }
  });
  let bytes = 0;
  for (const {data} of seen) if (data?.width) bytes += data.width*data.height*4*4/3;
  return bytes/1048576;
}"""


def load_both_heroes(page):
    for key, name in (("2","亞絲娜"),("1","桐人")):
        page.keyboard.press(key)
        expect(page.locator("#hero")).to_have_text(name,timeout=60000)


GAPS = "()=>samples.slice(1).map((s,i)=>s[0]-samples[i][0])"


def review(browser, url, folder):
    """Day and night stills from fixed cameras, then the frame budget at each place."""
    folder.mkdir(parents=True,exist_ok=True)
    page = browser.new_page(viewport=dict(width=1920,height=1080))
    errors, over = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("response", lambda res: errors.append(res.url) if res.status >= 400 else None)
    page.route("**/floor-024/main.js", instrument)
    page.add_init_script("window.slot = 0")
    ready(page,url + "?winter=preview")  # the fir and the city decorations are part of the budget
    for light, slot in (("day",0),("night",24)):
        page.evaluate(f"window.slot={slot}")
        for name, x, z, camera in SHOTS:
            page.evaluate("([x,z,c])=>{test24.teleport(x,z);window.shotCamera=c}",[x,z,camera])
            page.wait_for_timeout(2500)
            page.screenshot(path=folder/f"{name}-{light}.jpg",type="jpeg",quality=88)
    page.close()
    for level, screen in SCREENS.items():
        page = browser.new_page(**screen)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/floor-024/main.js", instrument)
        page.add_init_script("window.slot = 0")
        ready(page,url + f"?winter=preview&quality={level}")
        load_both_heroes(page)
        for name, x, z, _ in SHOTS[:-1]:
            page.evaluate("([x,z])=>test24.teleport(x,z)",[x,z])
            page.wait_for_timeout(4000)  # the place's own scenery arrives
            worst, turned, gaps = None, 0, []
            for yaw in HEADINGS:  # look every way: the view decides how much is drawn
                page.evaluate("yaw=>{window.samples=[];test24.face(yaw)}",yaw)
                page.wait_for_timeout(2000)
                # Just after a turn, what the houses hide is still drawn for a moment. The budget is for the camera that stands still.
                gaps += page.evaluate(GAPS)
                turned = max(turned,page.evaluate("()=>{const most=Math.max(...samples.map(s=>s[2]));window.samples=[];return most}"))
                page.wait_for_timeout(1000)
                gaps += page.evaluate(GAPS)
                got = page.evaluate("()=>({calls:Math.max(...samples.map(s=>s[1])),triangles:Math.max(...samples.map(s=>s[2]))})")
                worst = {key:max(got[key],worst[key]) for key in got} if worst else got
            # Of all headings together, turns included: in one second of one heading three slow frames decide, and any program can cause those.
            worst["p95"] = sorted(gaps)[int(len(gaps)*.95)]
            worst["textures"] = page.evaluate(TEXTURES)
            limits = LIMITS[level]
            over += [f"{level} {name} {key} {worst[key]:.0f} > {limits[key]}" for key in limits if worst[key] > limits[key]]
            print(f"BUDGET {level} {name}: p95={worst['p95']:.1f}ms calls={worst['calls']} triangles={worst['triangles']:,} (turning {turned:,}) textures={worst['textures']:.0f}MB",flush=True)
        page.close()
    assert not errors, errors
    assert not over, over
    print("PASS budget",flush=True)


# Records this tab, so the interface and the sound are in the picture. Needs a visible window.
RECORD = """async () => {
  // A faster screen would draw pictures that are never recorded and starve the encoder.
  const next = requestAnimationFrame.bind(window);
  let due = 0;
  window.requestAnimationFrame = run => next(function tick(now) {
    if (now < due) return next(tick);
    due = Math.max(due+1000/60,now);
    run(now);
  });
  const stream = await navigator.mediaDevices.getDisplayMedia({preferCurrentTab:true,audio:true,
    video:{width:1920,height:1080,frameRate:60}});
  const type = 'video/webm;codecs=vp8,opus', chunks = [];
  const recorder = window.recorder = new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:16e6});
  recorder.ondataavailable = e => chunks.push(e.data);
  window.finish = () => new Promise(done => {
    recorder.onstop = () => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result.split('base64,')[1]);
      reader.readAsDataURL(new Blob(chunks));
      stream.getTracks().forEach(t => t.stop());
    };
    recorder.stop();
  });
}"""


CLIP_WINDOW = ["--auto-accept-this-tab-capture","--force-device-scale-factor=1"]


def video_times(data):
    """Milliseconds of every picture stored in a WebM file."""
    def number(at, marker):
        size = 9-data[at].bit_length()
        value = int.from_bytes(data[at:at+size],"big")
        return (value if marker else value & (1 << 7*size)-1), at+size

    at = base = track = video = 0
    times = []
    while at < len(data):
        name, at = number(at,True)
        size, at = number(at,False)
        if name in (0x18538067,0x1F43B675,0x1654AE6B,0xAE,0xA0):  # containers: look inside
            continue
        body = data[at:at+size]
        if name == 0xE7:
            base = int.from_bytes(body,"big")
        elif name == 0xD7:
            track = body[0]
        elif name == 0x83 and body[0] == 1:
            video = track
        elif name in (0xA3,0xA1) and body[0] & 127 == video:
            times.append(base+int.from_bytes(body[1:3],"big",signed=True))
        at += size
    return times


def clip(browser, url, path):
    """A few seconds of walking and turning on the plaza, to see whether recording keeps up with 60 FPS."""
    lead, length = 5, 8  # the encoder stutters while it starts
    with opened(browser,url,no_viewport=True) as page:
        page.evaluate("window.slot=0; test24.teleport(8,3)")
        page.wait_for_timeout(3000)
        page.evaluate(RECORD)
        page.wait_for_timeout(1000)
        # The recording covers the window, so give the page a true 1920x1080 below the bar that Edge has just added.
        cdp = page.context.new_cdp_session(page)
        window = cdp.send("Browser.getWindowForTarget")["windowId"]
        frame = page.evaluate("[outerWidth-innerWidth,outerHeight-innerHeight]")
        cdp.send("Browser.setWindowBounds",dict(windowId=window,
            bounds=dict(left=0,top=0,width=1920+frame[0],height=1080+frame[1])))
        page.wait_for_function("innerWidth === 1920 && innerHeight === 1080")
        page.evaluate("recorder.start()")
        page.wait_for_timeout(lead*1000)
        page.evaluate("window.samples=[]")
        page.keyboard.down("w")
        page.keyboard.down("ArrowRight")
        page.wait_for_timeout(length*1000)
        page.keyboard.up("w")
        page.keyboard.up("ArrowRight")
        drawn = page.evaluate("(samples.length-1)/(samples.at(-1)[0]-samples[0][0])*1000")
        path.write_bytes(b64decode(page.evaluate("finish()")))
    times = video_times(path.read_bytes())
    kept = [t for t in times if t >= times[-1]-length*1000]
    rate = (len(kept)-1)/(kept[-1]-kept[0])*1000
    print(f"CLIP {path}: page {drawn:.1f} FPS, file {rate:.1f} FPS over the last {length} s",flush=True)
    assert rate >= 55, "below 55 FPS"


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--walk",action="store_true")
    parser.add_argument("--perf",action="store_true")
    parser.add_argument("--review",type=Path,metavar="DIR",help="write fixed day and night stills to DIR and check the frame budget")
    parser.add_argument("--only",metavar="MODULE",help="run just scripts/browser_floor_024_MODULE.py, or core for the checks before the modules")
    parser.add_argument("--clip",type=Path,metavar="FILE",help="record a short WebM in a visible window and report its frame rate")
    parser.add_argument("--channel",default="msedge")
    parser.add_argument("--headed",action="store_true",help="run with visible browser window (vsync on)")
    args = parser.parse_args()
    with Server(("127.0.0.1",0),partial(Handler,directory=str(ROOT/"docs"))) as server:
        Thread(target=server.serve_forever,daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/demos/floor-024/"
        try:
            with sync_playwright() as pw:
                browser = pw.chromium.launch(channel=args.channel,headless=not (args.headed or args.clip),
                                             args=CLIP_WINDOW if args.clip else [])
                if args.clip:
                    clip(browser,url,args.clip)
                    browser.close()
                    raise SystemExit(0)
                if args.review:
                    review(browser,url,args.review)
                    browser.close()
                    raise SystemExit(0)
                if args.perf:
                    perf(browser, url, 1280, 720, "desktop")
                    perf(browser, url, 720, 1280, "mobile")
                    browser.close()
                    server.shutdown()
                    raise SystemExit(0)
                if args.only in (None,"core"):
                    for mobile in [False,True]:
                        check(browser,url,mobile,args.walk)
                    failures(browser,url)
                if args.only == "core":
                    print("PASS core",flush=True)
                else:
                    run_modules(browser,url,args.only)
                browser.close()
        finally:
            server.shutdown()
