"""The duel island: its rocks and plants load near the island only and are let go again, a trip there waits for them,
the bank stops a walker without closing the ring, and the island with its tree keeps its budget."""
HERE = "(() => { let there = false; review24.scene.traverse(o => { if (o.name === 'Duel isle') there = true; }); return there; })()"
# Draws and triangles of a frame with and without the island's scenery and its tree, shadows included.
COST = """async () => {
  const hidden = [review24.scene.getObjectByName('Duel isle')];
  review24.scene.traverse(o => {
    if (o.isMesh && o.material?.name === 'Furrowed bark') {
      let top = o;
      while (top.parent && top.parent !== review24.scene) top = top.parent;
      if (Math.hypot(top.position.x-400,top.position.z+698) < 1 && !hidden.includes(top)) hidden.push(top);  // its bark has a far form too
    }
  });
  const frame = () => new Promise(done => {
    window.samples = [];
    (function wait() { samples.length > 2 ? done(samples.at(-1)) : requestAnimationFrame(wait); })();
  });
  const whole = await frame();
  hidden.forEach(o => { o.visible = false; });
  const bare = await frame();
  hidden.forEach(o => { o.visible = true; });
  return [whole[1]-bare[1],whole[2]-bare[2],hidden.length];
}"""
KNOWN = '{"version":1,"places":["panareze","duel-island"],"routes":[],"charts":[]}'
# Map x, y and the heading: the sheet's view past the tree, the ring from the bank, the stone, the ring looking north.
# The last four look at the bush row and the flowers from the ring, the strip before the bank and both sides of it.
VIEWS = [(403.8, 689, -1.75), (400, 715, 1.57), (391.8, 695.6, -.6), (400, 706.5, -1.57), (400, 712.5, -1.57), (391, 708, -1.0), (409, 708, -2.1), (404, 700, -1.35)]


def place(page, x, y, level=.8):
    page.evaluate(f"test24.teleport({x},{-y},{level})")


def count(page):
    return page.evaluate("[test24.read().geometry,review24.renderer.info.memory.textures]")


def visit(page):
    place(page, 391.8, 695.6)
    page.wait_for_function(HERE, timeout=60000)
    page.wait_for_timeout(700)


# Left on the empty road 455 m from the island: in the town the finer houses, the fir and its people stream in on their
# own schedule and stay, which would change the counts without the island having anything to do with it.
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
        place(page, x, y)
        page.evaluate(f"test24.face({yaw})")
        page.wait_for_timeout(600)
        draws, triangles, parts = page.evaluate(COST)
        print(f"  {name} {x}, {y}: {draws} draws, {triangles} triangles ({parts} parts)")
        assert parts == 2 and draws <= 25 and triangles <= most, (draws, triangles, parts)


def run(opened):
    with opened() as page:
        page.evaluate(f"localStorage.setItem('floor-024:map','{KNOWN}')")
        page.reload()
        page.wait_for_function("window.test24", timeout=120000)
        asked = []
        page.on("request", lambda r: asked.append(r.url) if "isle.glb" in r.url else None)
        # On the road 455 m from the island nothing is asked for, at 396 m it is, and at 430 m it is kept.
        page.evaluate("test24.teleport(126.5,-335.9)")
        page.wait_for_timeout(1200)
        assert not asked and not page.evaluate(HERE)
        page.evaluate("test24.teleport(142.4,-399.8)")
        page.wait_for_function(HERE, timeout=60000)
        page.evaluate("test24.teleport(133.2,-362.8)")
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
        # A trip from the square stays dark until the island is there.
        place(page, 0, 0)
        page.keyboard.press("m")
        page.locator("[data-place=duel-island]").click()
        page.wait_for_function("Math.abs(test24.player.x-391.8) < .01 && Math.abs(test24.player.z+695.6) < .01", timeout=20000)
        assert page.evaluate(HERE) and page.evaluate("test24.player.y") == .8
        page.wait_for_timeout(700)
        # On foot past the tree, over the ring and up to the bank, which stops the walker on the grass.
        place(page, 394, 700)
        page.evaluate("test24.face(-Math.PI/2)")
        page.wait_for_timeout(300)
        page.keyboard.down("w")
        page.wait_for_function("test24.player.z < -712", timeout=30000)
        page.wait_for_timeout(2500)
        page.keyboard.up("w")
        north = -page.evaluate("test24.player.z")
        assert 714 < north < 718 and page.evaluate("test24.player.y") == .8, north
        print(f"  stopped by the bank at y {north:.2f}")
        # Back to the stone, which asks for F.
        place(page, 391.6, 695.4)
        page.wait_for_function("document.querySelector('#inspect').textContent.includes('使用路石')", timeout=10000)
    # The quality is fixed, so a slow machine cannot change it while it is measured.
    for level, most in (("laptop", 60000), ("phone", 20000)):
        with opened() as page:
            page.goto(page.url + "?quality=" + level)
            page.wait_for_function("window.test24", timeout=120000)
            page.wait_for_timeout(500)
            visit(page)
            costs(page, most, level)
