"""The guardian's lock chamber: loads within 300 m, is let go beyond 350 m, can be walked from the hall to the middle, takes
both water heights, keeps its budget without the guardian, and shuts the view to the outside while the hero is in it."""
HERE = "Boolean(review24.scene.getObjectByName('Bellback chamber'))"
API = "review24.scene.getObjectByName('Bellback chamber').userData.chamber"
# Draws and triangles of the chamber alone in one frame, shadows included: the frame with it less the frame without it,
# the sleeping guardian (a node of the scene, not of the chamber, since boss-group.js) left out of both.
COST = """async () => {
  const room = review24.scene.getObjectByName('Bellback chamber'), boss = review24.scene.getObjectByName('Bellback') ?? {};
  const frame = () => new Promise(done => {
    window.samples = [];
    (function wait() { samples.length > 2 ? done(samples.at(-1)) : requestAnimationFrame(wait); })();
  });
  boss.visible = false;
  const whole = await frame();
  room.visible = false;
  const bare = await frame();
  room.visible = boss.visible = true;
  return [whole[1]-bare[1],whole[2]-bare[2]];
}"""
# Map x, y, height and yaw: from the hall door, the south walkway, each platform, and the travel stone.
VIEWS = [(0, 2961, 6.8, -1.57), (0, 2978, 5.2, -1.57), (24, 2990, 6.8, 0), (-24, 2990, 6.8, 3.14), (0, 3020, 6.8, 1.57), (-12.6, 2941, 5.2, -2.16), (-3.5, 2938, 5.2, -1.64)]


def place(page, x, y, level):
    page.evaluate(f"test24.teleport({x},{-y},{level})")


def count(page):
    return page.evaluate("[test24.read().geometry,review24.renderer.info.memory.textures]")


def visit(page):
    place(page, -3.5, 2938, 5.2)
    page.wait_for_function(HERE, timeout=90000)
    page.wait_for_timeout(700)


def leave(page):
    page.evaluate("test24.teleport(0,-2500)")
    page.wait_for_function("!" + HERE, timeout=20000)
    page.wait_for_timeout(700)


def settled(page):
    """Counts once nothing has been loaded or let go for three seconds: the guardian comes and goes a little after its room."""
    last, still = None, 0
    for _ in range(60):
        now = count(page)
        still = still+1 if now == last else 0
        if still >= 6:
            return now
        last = now
        page.wait_for_timeout(500)
    raise AssertionError(f"counts never settled, last {last}")


def costs(page, most, name):
    for x, y, level, yaw in VIEWS:
        place(page, x, y, level)
        page.evaluate(f"test24.face({yaw})")
        page.wait_for_timeout(600)
        draws, triangles = page.evaluate(COST)
        print(f"  {name} {x}, {y}: {draws} draws, {triangles} triangles")
        assert draws <= 25 and triangles <= most, (draws, triangles)


def run(opened):
    with opened() as page:
        page.wait_for_function("window.test24", timeout=120000)
        asked = []
        page.on("request", lambda r: asked.append(r.url) if "chamber.glb" in r.url or "boss" in r.url else None)
        # 400 m away nothing is asked for, 290 m away it is, 330 m away it stays, 390 m away it is let go.
        page.evaluate("test24.teleport(0,-2590)")
        page.wait_for_timeout(1200)
        assert not asked and not page.evaluate(HERE)
        page.evaluate("test24.teleport(0,-2700)")
        page.wait_for_function(HERE, timeout=90000)
        page.evaluate("test24.teleport(0,-2660)")
        page.wait_for_timeout(600)
        assert page.evaluate(HERE), "let go inside 350 m"
        page.evaluate("test24.teleport(0,-2600)")
        page.wait_for_function("!" + HERE, timeout=20000)
        visit(page)
        leave(page)
        twice = settled(page)
        visit(page)
        leave(page)
        thrice = settled(page)
        visit(page)
        leave(page)
        assert thrice == twice == settled(page), (twice, thrice, count(page))
        print(f"  geometries and textures after two, three and four visits {twice}, {len(asked)} requests")
        # On foot from the hall up the steps, through the door, over the platform and down to the floor, and back.
        place(page, 0, 2930, 5.2)
        page.wait_for_function(HERE, timeout=90000)
        page.wait_for_timeout(500)
        assert page.evaluate("test24.camera.far") == 160, "the camera stops at the walls indoors"
        page.evaluate("test24.face(-Math.PI/2)")
        page.keyboard.down("w")
        page.wait_for_function("-test24.player.z > 2958", timeout=40000)
        assert abs(page.evaluate("test24.player.y") - 6.8) < .01, "on the platform behind the door"
        page.wait_for_function("-test24.player.z > 2982", timeout=40000)
        page.keyboard.up("w")
        assert page.evaluate("test24.player.y") == 5.2
        page.evaluate("test24.face(Math.PI/2)")
        page.keyboard.down("w")
        page.wait_for_function("-test24.player.z < 2945", timeout=40000)
        page.keyboard.up("w")
        assert page.evaluate("test24.player.y") == 5.2
        # The second part of the fight: the water rises 0.6 m and the floor becomes shallows the hero still walks.
        place(page, 0, 2982, 5.2)
        page.wait_for_timeout(300)
        # boss-group.js copies the fight's water into the room on every frame, so the test stands in for the fight: it closes the setter to the fight and writes through the original.
        page.evaluate(f"""(() => {{ const room = {API}, d = Object.getOwnPropertyDescriptor(room, 'water');
          window.setWater = v => d.set.call(room, v); Object.defineProperty(room, 'water', {{get: d.get, set() {{}}, configurable: true}}); }})()""")
        page.evaluate("setWater(5.55)")
        page.wait_for_timeout(300)
        lifted = page.evaluate("review24.scene.getObjectByName('Chamber water').position.y")
        deep = page.evaluate(f"{API}.depth(test24.player)")
        assert lifted == 5.55 and abs(deep - .35) < 1e-6, (lifted, deep)
        page.evaluate("test24.face(-Math.PI/2)")
        page.keyboard.down("w")
        page.wait_for_function("-test24.player.z > 2986", timeout=20000)
        page.keyboard.up("w")
        assert page.evaluate("test24.player.y") == 5.2
        page.evaluate("setWater(4.95)")
        assert page.evaluate(f"{API}.depth(test24.player)") == 0
        # The bells turn on their own pivots, the logs are free to move.
        names = page.evaluate(f"{API}.bells.map(b => b.name).concat({API}.logs.map(l => l.name))")
        assert names == ["bell-1", "bell-2", "bell-3", "bell-4", "bell-5", "log-north", "log-south"], names
        leave(page)
        assert page.evaluate("test24.camera.far") == 9000
    # The quality is fixed, so a slow machine cannot change it while it is measured.
    for level, most in (("laptop", 120000), ("phone", 50000)):
        with opened() as page:
            page.goto(page.url + "?quality=" + level)
            page.wait_for_function("window.test24", timeout=120000)
            visit(page)
            costs(page, most, level)
