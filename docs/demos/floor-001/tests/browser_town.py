"""Floor 1 town in a real browser: touch controls and what must not break while walking around.

  python docs/demos/floor-001/tests/browser_town.py                      # every part, working tree
  python docs/demos/floor-001/tests/browser_town.py touch                # one part
  python docs/demos/floor-001/tests/browser_town.py --ref origin/main    # the scripts of another commit

Runs the normal and the Christmas town. The page is opened once per screen, so it takes a few minutes in all.
"""
import argparse
import functools
import pathlib
import subprocess
import sys
import threading

from playwright.sync_api import sync_playwright

from browser_boss import ROOT, Quiet, Server

SCREENS = {
    "laptop": dict(viewport=dict(width=1440, height=900)),
    "portrait": dict(viewport=dict(width=390, height=844), device_scale_factor=2, has_touch=True, is_mobile=True),
    "landscape": dict(viewport=dict(width=844, height=390), device_scale_factor=2, has_touch=True, is_mobile=True),
}
SEASONS = ("normal", "christmas")
DEMO = "docs/demos/floor-001/"
Quiet.extensions_map = {**Quiet.extensions_map, ".mjs": "text/javascript", ".js": "text/javascript"}


class Town:
    """One open town page. The world is reachable as window.game001."""

    def __init__(self, play, url, screen, season, ref=None, store='{"skip":true}', enter=True):
        self.screen, self.season, self.ref = screen, season, ref
        self.browser = play.chromium.launch(args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio",
                                                  "--autoplay-policy=no-user-gesture-required"])
        self.context = self.browser.new_context(**SCREENS[screen], locale="zh-TW")
        self.page = page = self.context.new_page()
        self.touching = self.context.new_cdp_session(page)
        self.errors = []
        page.on("pageerror", lambda e: self.errors.append(str(e)[:200]))
        page.add_init_script(f"if(!sessionStorage.tested){{sessionStorage.tested=1;localStorage.setItem('f001.journey.v1',{store!r})}}")
        page.route("**/demos/floor-001/**", self.serve)
        page.goto(f"{url}/{DEMO[5:]}index.html?season={season}", wait_until="commit")
        page.wait_for_function("window.game001 && !document.querySelector('#enter').disabled", timeout=90000)
        if enter:
            page.locator("#enter").click()
            page.wait_for_function("game001.mode === 'explore'", timeout=60000)
            page.wait_for_function("game001.playerGlbRig", timeout=60000)

    def serve(self, route):
        name = route.request.url.split("/floor-001/")[1].split("?")[0] or "index.html"
        if not name.endswith((".js", ".html", ".css")):
            return route.continue_()
        if self.ref:
            old = subprocess.run(["git", "show", f"{self.ref}:{DEMO}{name}"], cwd=ROOT, capture_output=True)
            body = old.stdout.decode("utf-8") if old.returncode == 0 else ""
        else:
            body = (ROOT / DEMO / name).read_text(encoding="utf-8")
        if name == "town-world.js":
            body = body.replace("this._loop = this._loop.bind(this);", "window.game001 = this; this._loop = this._loop.bind(this);", 1)
        if name == "boss.html":
            body = body.replace("const game = new", "const game = window.game001 = new", 1)
        kind = {"js": "text/javascript", "html": "text/html", "css": "text/css"}[name.rsplit(".", 1)[1]]
        route.fulfill(body=body, content_type=f"{kind}; charset=utf-8")

    def ask(self, js, arg=None):
        return self.page.evaluate(js, arg)

    def wait(self, ms):
        self.page.wait_for_timeout(ms)

    def finger(self, kind, *points):
        self.touching.send("Input.dispatchTouchEvent", dict(type=kind, touchPoints=[dict(x=x, y=y, id=i) for i, x, y in points]))

    def middle(self, selector):
        box = self.page.locator(selector).first.bounding_box()
        return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2

    def place(self, x, z, yaw=0):
        self.ask("([x,z,yaw]) => { const g = game001; g.player.x = x; g.player.z = z; g.player.vx = g.player.vz = 0; g.camYaw = yaw; g.arrivalCamTimer = 0; }", [x, z, yaw])

    def close(self):
        self.browser.close()


def mouse(town, check):
    town.place(0, 48, 3.1416)
    pointer, yaw = town.page.mouse, town.ask("game001.camYaw")
    pointer.move(900, 450)
    pointer.down()
    pointer.move(800, 450, steps=5)
    pointer.up()
    check(abs(town.ask("game001.camYaw") - yaw) > .4 and not town.ask("game001.isDragging"), "dragging with the mouse still turns")
    pointer.click(*town.middle("#system"))
    for _ in range(10):  # a busy computer needs longer than one short wait
        town.wait(400)
        if town.ask("document.querySelector('#window').open"):
            break
    check(town.ask("document.querySelector('#window').open"), "a click opens the menu")
    town.ask("document.querySelector('#window [data-action=close]').click()")


def touch(town, check):
    """Two thumbs: walk and turn together, act while walking, and stop whenever a finger is lost."""
    if town.screen == "laptop":
        return mouse(town, check)
    view = town.page.viewport_size
    left, up = (1, view["width"] * .2, view["height"] * .6), (1, view["width"] * .2, view["height"] * .6 - 52)
    right = (2, view["width"] * .75, view["height"] * .45)
    state = lambda: town.ask("({v:Math.hypot(game001.player.vx, game001.player.vz), yaw:game001.camYaw, zoom:game001.camDist, stick:game001.stickZ || 0, air:!game001.player.grounded})")
    town.place(0, 48, 3.1416)
    town.finger("touchStart", left)
    town.finger("touchMove", up)
    town.wait(700)
    first = state()
    town.finger("touchStart", up, right)
    for i in range(1, 9):
        town.finger("touchMove", up, (2, right[1] - 10 * i, right[2]))
        town.wait(25)
    then = state()
    check(first["v"] > 4 and then["v"] > 4, f"keeps walking while turning ({first['v']:.1f} -> {then['v']:.1f} m/s)")
    check(abs(then["yaw"] - first["yaw"]) > .3 and then["zoom"] == first["zoom"], f"the right thumb turns ({then['yaw'] - first['yaw']:+.2f} rad)")
    town.finger("touchEnd", (2, right[1] - 80, right[2]))
    jump = (3, *town.middle("#jump"))
    town.finger("touchStart", up, jump)
    town.wait(120)
    check(state()["air"], "jumps while walking")
    town.finger("touchEnd", jump)
    town.wait(900)
    check(state()["v"] > 4, "and walks on")
    town.ask("window.shown = 0; const old = game001.preview.bind(game001); game001.preview = id => { shown++; old(id); }; void 0")
    skill = (4, *town.middle("#skill-bar button"))
    town.finger("touchStart", up, skill)
    town.wait(60)
    town.finger("touchEnd", skill)
    town.wait(200)
    check(town.ask("shown") == 1, "uses a skill while walking")
    menu = (5, *town.middle("#system"))
    town.finger("touchStart", up, menu)
    town.wait(60)
    town.finger("touchEnd", menu)
    town.wait(400)
    check(town.ask("document.querySelector('#window').open") and state()["stick"] == 0, "opens the menu while walking and stops")
    town.finger("touchEnd")
    town.wait(100)
    town.ask("document.querySelector('#window [data-action=close]').click()")
    town.wait(500)
    check(state()["v"] < .3, "stands still after the menu")
    for how, js in (("losing the page", "dispatchEvent(new Event('blur'))"), ("a cancelled touch", None)):
        town.finger("touchStart", left)
        town.finger("touchMove", up)
        town.wait(400)
        fast = state()["v"]
        if js:
            town.ask(f"void {js}")
        else:
            town.finger("touchCancel")
        town.wait(700)
        check(fast > 4 and state()["v"] < .3, f"stops after {how}")
        if js:
            town.finger("touchEnd")


def weapon(town, check):
    """Changing the weapon hands the old hero back to the graphics card and leaves everybody else alone."""
    if town.screen == "landscape":
        return
    town.place(0, 3)
    town.wait(4000)
    town.ask("""() => {
      const G = game001; window.lost = [];
      const watch = (o, what) => o.addEventListener('dispose', () => lost.push(what));
      G.scene.traverse(o => {
        for (let p = o; p; p = p.parent) if (p === G.playerRig.root) return;
        if (!o.isMesh) return;
        watch(o.geometry, o.name || o.type);
        for (const m of [o.material].flat()) { watch(m, 'material'); for (const t of Object.values(m)) if (t?.isTexture) watch(t, 'texture'); }
      });
      window.change = async key => { G.setWeapon(key); const rig = G.playerRig; while (!rig.root.getObjectByProperty('isSkinnedMesh', true)) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 700)); };
      window.held = () => ({...G.renderer.info.memory});
    }""")
    # A model that is still on its way counts for up to 4 textures; without the hand-back six changes add 42.
    town.ask("change('sword')")
    before = town.ask("held()")
    for key in ("rapier", "curved", "sword") * 2:
        town.ask("key => change(key)", key)
    after = town.ask("held()")
    check(after["textures"] <= before["textures"] + 4 and after["geometries"] <= before["geometries"] + 8, f"six changes keep the memory level {before} -> {after}")
    check(town.ask("lost.length") == 0, f"nothing else was thrown away {town.ask('lost.slice(0, 4)')}")
    town.ask("async () => { game001.setWeapon('rapier'); game001.setWeapon('curved'); game001.setWeapon('sword'); await new Promise(r => setTimeout(r, 3500)); }")
    heroes = town.ask("(() => { let n = 0; for (const o of game001.scene.children) if (o === game001.playerRig.root) for (const c of o.children) if (c.getObjectByProperty('isSkinnedMesh', true)) n++; return n; })()")
    last = town.ask("held()")
    check(heroes == 1 and last["textures"] <= before["textures"] + 4, f"three quick changes leave one hero ({heroes}) {last}")


def ground(town, check):
    """Feet on the stone under the south gate, in front of it and on the steps of the tower."""
    if town.screen != "laptop":
        return
    town.page.wait_for_function("game001.scene.getObjectByName('env_south_gatehouse') && game001.scene.getObjectByName('Labyrinth gate')", timeout=60000)
    deep = town.ask("""async () => {
      const T = await import('three'), G = game001, ray = new T.Raycaster(), out = [];
      const stone = ['env_south_gatehouse', 'Labyrinth gate'].map(n => G.scene.getObjectByName(n));
      for (const [x, z] of [[0, 21], [0, 24], [0, 26.5], [1.5, 24], [0, 30], [0, 32], [0, 105.6], [0, 106.4], [0, 107], [1.5, 107.6]]) {
        Object.assign(G.player, {x, z, vx: 0, vz: 0}); G._updateExplore(.0001);
        ray.set(new T.Vector3(G.player.x, G.player.y + 1.2, G.player.z), new T.Vector3(0, -1, 0));
        const hit = ray.intersectObjects(stone, true)[0];
        out.push([x, z, +(hit.point.y - G.player.y).toFixed(3)]);
      }
      return out; }""")
    check(all(abs(d[2]) < .06 for d in deep), f"the stone is less than 6 cm off his soles {[d for d in deep if abs(d[2]) >= .06]}")


def notice(town, check):
    """A notice is never behind the button for talking, and practising in the empty meadow does not start the fight music."""
    town.place(-9.7, 7.6)
    town.page.wait_for_function("document.querySelector('#interact-prompt').classList.contains('show')")
    town.ask("""() => { const n = document.querySelector('#notice'); n.textContent = '已接取　·　南門以外'; n.classList.add('visible'); }""")
    town.wait(500)
    gap = town.ask("""() => { const [a, b] = ['#notice', '#interact-prompt'].map(s => document.querySelector(s).getBoundingClientRect());
      return a.right <= b.left || b.right <= a.left ? 99 : Math.max(b.top - a.bottom, a.top - b.bottom); }""")
    check(gap >= 0, f"notice and button do not overlap ({gap:.0f} px apart)")
    town.place(0, 45, 3.14)
    town.wait(600)
    town.ask("void game001.preview(0)")
    town.wait(300)
    heard = town.ask("performance.getEntriesByType('resource').map(r => r.name.split('/').pop()).filter(n => /^(floor-001|bgm)-.*ogg$/.test(n))")
    check(not town.ask("game001.audio.inCombat") and town.ask("game001.audio.bgm.activeId") == "plains", "the meadow music goes on after a practice swing")
    theme = "bgm-christmas.ogg" if town.season == "christmas" else "floor-001-town-beginnings.ogg"
    check(sorted(set(heard)) == sorted([theme, "floor-001-emerald-plains.ogg"]), f"only the music of this visit is loaded {sorted(set(heard))}")


def cards(town, check):
    """After the boss, won or lost: the right controls are named, every button is in the picture, and one leads back to the plaza."""
    page = town.page
    for card, end in (("defeat", "G.player.invuln = 0; G.player.hp = 1; G._damagePlayer(999)"), ("victory", "G.boss.hp = 1; G._damageBoss(999)")):
        town.ask("sessionStorage.setItem('f001.return', 'gate')")
        page.goto(page.url.split("/floor-001/")[0] + "/floor-001/boss.html", wait_until="commit")
        page.wait_for_function("window.game001 && !document.querySelector('#menu-overlay').classList.contains('hidden')", timeout=60000)
        page.locator("#btn-start").click()
        town.wait(600)
        town.ask(f"(() => {{ const G = game001; {end}; }})()")
        page.wait_for_selector(f"#{card}-overlay:not(.hidden)", timeout=20000)
        town.wait(500)
        seen = town.ask("""card => [...document.querySelectorAll(`#${card}-overlay .modal-footer > *`)].map(b => { const r = b.getBoundingClientRect();
          return [b.innerText.trim(), r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight]; })""", card)
        check(len(seen) == 3 and all(ok for _, ok in seen), f"{card}: three buttons, all in the picture {[t for t, ok in seen if not ok]}")
        if card == "defeat":
            text = page.inner_text("#defeat-desc")
            phone = town.screen != "laptop"
            check(("右鍵" in text) != phone and ("彈反」" in text) == phone, f"the advice names the controls of this screen ({text[18:52]})")
        page.locator(f"#{card}-overlay a", has_text="回到起點之鎮").click()
        page.wait_for_function("window.game001 && game001.mode === 'explore'", timeout=90000)
        town.wait(300)
        spot = town.ask("[game001.player.x, game001.player.z, game001.zone]")
        check(abs(spot[1] - 2) < 1 and spot[2] == "town", f"{card}: back on the plaza without the opening {spot}")


PLACES = {
    "plaza": (0, 3), "fountain south": (4, 18), "fountain north": (0, 8.2), "fountain east": (4.2, 12), "Argo": (-9.7, 7.6), "behind the stall": (17, 5),
    "east footway": (16.6, -2), "east footway south": (16.6, 14), "west footway": (-16.6, -6), "west footway south": (-16.6, 14),
    "lane W1": (-22, -.8), "lane W2": (-22, 9.8), "lane E1": (22, 3.6), "lane E2": (22, -7.6), "lane E3": (22, 12.2),
    "behind the west row": (-27.8, -6), "behind the east row": (27.8, 8), "south-west corner": (-13, 22), "south-east corner": (13, 22),
    "gate north": (0, 21.5), "in the gate": (0, 24), "gate wall": (1.5, 25.5), "gate south": (0, 29), "beside the gate": (5, 30),
    "bridge": (0, -27), "bridge side": (4, -31), "palace door": (0, -36), "hall west": (-15, -45), "hall column": (-10, -50), "hall": (0, -55), "hall north": (6, -62),
    "meadow": (-3.5, 50), "hill": (20, 75), "road": (0, 90), "tower yard": (0, 103), "tower door": (0, 107.5), "beside the door": (4, 104.5), "tower side": (-10, 104),
    "moat corner": (12, -22), "tree": (14.3, 13),
}
LOOK = """async ({places, walks}) => {
  const T = await import('three'), G = game001, W = 300, H = Math.round(W * innerHeight / innerWidth);
  const target = new T.WebGLRenderTarget(W, H), pixels = new Uint8Array(W * H * 4), loop = G._loop, sample = G.budget.sample;
  G._loop = () => {}; G.budget.sample = () => {};
  const root = G.playerRig.root, red = new T.MeshBasicMaterial({color: 0xff0000, toneMapped: false, fog: false});
  const others = G.scene.children.filter(o => o !== root), old = [];
  G.mats.fireMat.visible = false;   // he shines through a flame, but no longer in pure red
  root.traverse(o => { if (o.isMesh) { old.push([o, o.material]); o.material = red; } });
  const hero = () => {
    G.renderer.setRenderTarget(target); G.renderer.render(G.scene, G.camera); G.renderer.readRenderTargetPixels(target, 0, 0, W, H, pixels); G.renderer.setRenderTarget(null);
    return Array.from({length: W * H}, (_, i) => pixels[4 * i] > 200 && pixels[4 * i + 1] < 30 && pixels[4 * i + 2] < 30);
  };
  const stand = (x, z, yaw) => { Object.assign(G.player, {x, z, vx: 0, vz: 0}); G.camYaw = yaw; G.camPitch = .11; G.arrivalCamTimer = 0; G.camDist = G.zoom = 7.8; };
  const frame = () => { G._updateExplore(1 / 60); G.gapWalls?.update(G.player, 1 / 60, G.view.through()); G.sight?.update(G.player, 1 / 60); };
  const views = [], down = () => { const p = G.camera.position; return Math.round(Math.atan2(p.y - G.player.y - 1.85, Math.hypot(p.x - G.player.x, p.z - G.player.z)) * 57.3); };
  for (const [name, [x, z]] of Object.entries(places)) for (let i = 0; i < 8; i++) {
    stand(x, z, i * Math.PI / 4); G.view?.reset();
    for (let n = 0; n < 90; n++) frame();
    G.camera.updateMatrixWorld(); G.forest.update(G.camera);
    const seen = hero(), shown = root.visible, was = others.map(o => o.visible);
    others.forEach(o => { o.visible = false; }); root.visible = true;
    const whole = hero();
    others.forEach((o, k) => { o.visible = was[k]; }); root.visible = shown;
    let a = 0, b = 0; whole.forEach((on, k) => { if (on) { b++; if (seen[k]) a++; } });
    views.push([name, i * 45, +(a / Math.max(1, b)).toFixed(2), down()]);
  }
  const shakes = [];
  for (const [name, x, z0, z1, x1 = x] of walks) for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    stand(x, z0, yaw); G.view?.reset(); for (let n = 0; n < 60; n++) frame();
    const length = Math.hypot(x1 - x, z1 - z0), steps = Math.round(length * 60 / 5);
    let last = null, way = 0, turns = 0, jump = 0; const was = new T.Vector3();
    for (let n = 0; n <= steps; n++) {
      G.player.x = x + (x1 - x) * n / steps; G.player.z = z0 + (z1 - z0) * n / steps; frame();
      const far = G.camera.position.distanceTo(new T.Vector3(G.player.x, G.player.y + 1.9, G.player.z));
      if (last !== null && Math.abs(far - last) > .06) { const now = Math.sign(far - last); if (way && now !== way) turns++; way = now; }
      if (last !== null) jump = Math.max(jump, was.distanceTo(G.camera.position));
      last = far; was.copy(G.camera.position);
    }
    shakes.push([name, Math.round(yaw * 57.3), +(Math.max(0, turns - 1) / length).toFixed(2), +jump.toFixed(2)]);
  }
  old.forEach(([o, m]) => { o.material = m; }); target.dispose(); G.mats.fireMat.visible = true; G._loop = loop; G.budget.sample = sample; requestAnimationFrame(G._loop);
  return {views, shakes};
}"""


def camera(town, check):
    """The hero stays in the picture at every place and heading, and the camera does not swing to and fro on a walk."""
    town.page.wait_for_function("game001.scene.getObjectByName('env_south_gatehouse') && game001.scene.getObjectByName('Labyrinth gate')", timeout=60000)
    town.wait(6000)
    walks = [("east row", 16.6, -20, 20), ("west row", -16.6, -20, 20), ("lane E1", 16, 3.6, 3.6, 28), ("lane W2", -16, 9.8, 9.8, -28), ("south gate", 0, 14, 36), ("side of the gate", 0, 25.3, 25.3, 1.7)]
    seen = town.ask(LOOK, dict(places=PLACES, walks=walks))
    poor = [v for v in seen["views"] if v[2] < .4]
    check(not poor, f"{len(seen['views'])} views, hidden in {len(poor)} {poor[:8]}")
    steep = max(seen["views"], key=lambda v: v[3])
    check(steep[3] <= 52, f"never looks down too steeply, at most {steep[3]} degrees ({steep[0]}, {steep[1]})")
    jump = max(seen["shakes"], key=lambda s: s[3])
    check(jump[3] < .7, f"no jumps, the largest step in one frame is {jump[3]} m ({jump[0]}, {jump[1]})")
    wild = [s for s in seen["shakes"] if s[2] > .4]
    check(not wild, f"no swinging on {len(seen['shakes'])} walks, changes of direction per metre after the first {wild or max(s[2] for s in seen['shakes'])}")


def start(town, check):
    """Everything near him is in place when he enters, and nothing that arrives later changes the number of lights (that would compile every shader again)."""
    page = town.page
    page.reload(wait_until="commit")
    page.wait_for_function("window.game001 && !document.querySelector('#enter').disabled", timeout=90000)
    lights = "(() => { let n = 0; game001.scene.traverseVisible(o => { if (o.isPointLight) n++; }); return n; })()"
    first = town.ask(lights)
    page.locator("#enter").click()
    page.wait_for_function("game001.mode === 'explore'", timeout=60000)
    missing = town.ask("""() => ['env_fountain', 'env_south_gatehouse', 'env_blacksmith_stall', 'env_market_cart', 'env_bench_planter', 'env_gothic_brazier']
      .filter(n => !game001.scene.getObjectByName(n)).concat(game001.playerGlbRig ? [] : 'hero', game001.argoGlbRig ? [] : 'Argo')""")
    check(not missing, f"the plaza is complete on entering {missing}")
    page.wait_for_function("['env_clocktower', 'env_labyrinth_tower', 'env_black_iron_palace'].every(n => game001.scene.getObjectByName(n))", timeout=60000)
    town.wait(3000)
    check(town.ask(lights) == first, f"the number of lights stays {first} (now {town.ask(lights)})")


PARTS = {"touch": touch, "weapon": weapon, "ground": ground, "notice": notice, "cards": cards, "camera": camera, "start": start}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("parts", nargs="*", choices=[[], *PARTS])
    parser.add_argument("--ref")
    parser.add_argument("--season", choices=SEASONS)
    parser.add_argument("--screen", choices=SCREENS)
    args = parser.parse_args()
    failures = []
    server = Server(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT / "docs")))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    with sync_playwright() as play:
        for season in [args.season] if args.season else SEASONS:
            for screen in [args.screen] if args.screen else SCREENS:
                town = Town(play, f"http://127.0.0.1:{server.server_port}", screen, season, args.ref)
                for name in args.parts or PARTS:
                    def check(ok, label):
                        print(f"{'ok  ' if ok else 'FAIL'} {season} {screen} {name}: {label}", flush=True)
                        if not ok:
                            failures.append(label)
                    PARTS[name](town, check)
                if town.errors:
                    failures.append(town.errors[0])
                    print("FAIL page errors", town.errors[:3])
                town.close()
    server.shutdown()
    print(f"{len(failures)} failed" if failures else "all passed")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
