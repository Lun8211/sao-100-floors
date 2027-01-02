"""The reed shore: loads near the player only, is let go again, can be walked from the stone down to the mud, and keeps its budget."""
HERE = "(() => { let there = false; review24.scene.traverse(o => { if (o.name === 'Reed shore') there = true; }); return there; })()"
# Draws and triangles of a frame with and without the ground, shadows included.
COST = """async () => {
  const ground = review24.scene.getObjectByName('Reed shore');
  const frame = () => new Promise(done => {
    window.samples = [];
    (function wait() { samples.length > 2 ? done(samples.at(-1)) : requestAnimationFrame(wait); })();
  });
  const whole = await frame();
  ground.visible = false;
  const bare = await frame();
  ground.visible = true;
  return [whole[1]-bare[1],whole[2]-bare[2]];
}"""
# Is the haze drawn, and how bright is the brightest lamp within a metre of the lantern by the steps.
MOOD = """() => {
  let haze = false, lamp = 0;
  review24.scene.traverse(o => {
    if (o.name === 'Morning haze') haze = o.visible;
    if (o.isPointLight && Math.hypot(o.position.x+14.03,o.position.z+1462.35) < 1) lamp = Math.max(lamp,o.intensity);
  });
  return [haze,lamp];
}"""
KNOWN = '{"version":1,"places":["panareze","reed-shore"],"routes":[],"charts":[]}'
VIEWS = [(-13.2, 1460.8, 0), (-27.6, 1460, -.5), (-37.5, 1452.5, .55), (-37.5, 1458, 3.2), (-20, 1461, 1.2)]


def place(page, x, y, level):
    page.evaluate(f"test24.teleport({x},{-y},{level})")


def count(page):
    """Uploaded geometries and textures. The signs of the monsters' blows are left out: each is one square, uploaded when a monster first uses it and kept."""
    return page.evaluate("""() => {
  let signs = 0;
  review24.scene.traverse(o => { if (o.name === 'ground-warn' && o.geometry._listeners?.dispose) signs++; });
  return [test24.read().geometry-signs,review24.renderer.info.memory.textures];
}""")


def visit(page):
    place(page, -5, 1460, .8)
    page.wait_for_function(HERE, timeout=60000)
    page.wait_for_timeout(700)


# Left on the empty road: at the edge of the town its people and finer houses are drawn for the first time on their own schedule.
def leave(page):
    page.evaluate("test24.teleport(126.5,-335.9)")
    page.wait_for_function("!" + HERE, timeout=20000)
    page.wait_for_timeout(700)


def settled(page):
    """Counts once nothing has been loaded or let go for three seconds."""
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
    for x, y, yaw in VIEWS:
        place(page, x, y, .8 if x > -14 else .22)
        page.evaluate(f"test24.face({yaw})")
        page.wait_for_timeout(500)
        draws, triangles = page.evaluate(COST)
        print(f"  {name} {x}, {y}: {draws} draws, {triangles} triangles")
        assert draws <= 25 and triangles <= most, (draws, triangles)


def moods(page):
    """Haze in the early morning only, the lantern at night only."""
    place(page, -13, 1460.8, .8)
    for slot, haze, lit in ((46, True, False), (1, False, False), (6, False, False), (34, False, True)):
        page.evaluate(f"window.slot={slot}")
        page.wait_for_timeout(1500)
        seen, lamp = page.evaluate(MOOD)
        assert seen == haze and (lamp > 20) == lit, (slot, seen, lamp)


def run(opened):
    with opened() as page:
        page.evaluate(f"localStorage.setItem('floor-024:map','{KNOWN}')")
        page.reload()
        page.wait_for_function("window.test24", timeout=120000)
        asked = []
        page.on("request", lambda r: asked.append(r.url) if "reed.glb" in r.url else None)
        # 455 m away nothing is asked for, 395 m away it is.
        page.evaluate("test24.teleport(-16,-1006)")
        page.wait_for_timeout(1200)
        assert not asked and not page.evaluate(HERE)
        page.evaluate("test24.teleport(-16,-1066)")
        page.wait_for_function(HERE, timeout=60000)
        page.evaluate("test24.teleport(-16,-1030)")
        page.wait_for_timeout(600)
        assert page.evaluate(HERE), "let go inside 450 m"
        leave(page)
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
        # A trip from the square stays dark until the ground is there.
        place(page, 0, 0, .8)
        page.keyboard.press("m")
        page.locator("[data-place=reed-shore]").click()
        page.wait_for_function("Math.abs(test24.player.x+5) < .01 && Math.abs(test24.player.z+1460) < .01", timeout=20000)
        assert page.evaluate(HERE) and page.evaluate("test24.player.y") == .8
        page.wait_for_timeout(700)
        # On foot from the stone to the mud and back, with the keyboard.
        place(page, -8, 1460.6, .8)
        page.evaluate("test24.face(0)")
        page.wait_for_timeout(300)
        page.keyboard.down("w")
        page.wait_for_function("test24.player.x < -20", timeout=30000)
        page.keyboard.up("w")
        low = page.evaluate("test24.player.y")
        assert .1 < low < .3, low
        page.evaluate("test24.face(Math.PI)")
        page.keyboard.down("w")
        page.wait_for_function("test24.player.x > -10", timeout=30000)
        page.keyboard.up("w")
        assert page.evaluate("test24.player.y") == .8
        page.keyboard.press("m")  # the map opens here too
        page.keyboard.press("Escape")
        # The stone asks for F once the place has been walked to.
        place(page, -6.5, 1459.9, .8)
        page.wait_for_function("document.querySelector('#inspect').textContent.includes('使用路石')", timeout=10000)
    # The quality is fixed, so a slow machine cannot change it while it is measured.
    for level, most in (("laptop", 150000), ("phone", 65000)):
        with opened() as page:
            page.goto(page.url + "?quality=" + level)
            page.wait_for_function("window.test24", timeout=120000)
            page.wait_for_timeout(500)
            visit(page)
            costs(page, most, level)
            moods(page)
