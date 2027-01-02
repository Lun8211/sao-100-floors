"""The sunken old town: loads on approach, carries a walker over planks, stairs and streets, and is released again."""

FIELD = "review24.scene.children.find(o => o.children[0]?.userData.shows)"
# Draws and triangles of the place alone, picture and shadow map together. The rest of the lake moves on between two counts, and a bird or
# a leaf that comes into the picture would count for or against the town: the middle one of three counts is taken.
BUDGET = """async () => { const town = %s, {parent} = town, three = [];
  const count = () => new Promise(done => { window.samples = []; setTimeout(() => { const s = samples.at(-1); window.samples = null; done(s); },400); });
  for (let i=0;i<3;i++) { const all = await count(); parent.remove(town); const rest = await count(); parent.add(town); three.push([all[1]-rest[1],all[2]-rest[2]]); }
  return [0,1].map(i => three.map(c => c[i]).sort((a,b) => a-b)[1]); }""" % FIELD


def loaded(page):
    return page.evaluate("performance.getEntriesByType('resource').some(r => r.name.includes('/sunken.glb'))")


def put(page, x, y, height, yaw):
    page.evaluate("([x,y,h,yaw]) => { test24.player.set(x,h,-y); test24.face(yaw); }", [x, y, height, yaw])


def walk(page, until, key="w"):
    page.keyboard.down(key)
    try:
        page.wait_for_function(until, timeout=30000)
    finally:
        page.keyboard.up(key)


# Head and chest of the hero in the picture, and how wide the view is.
HERO = """() => { const {camera,player} = test24, at = camera.position.clone();
  return [...[1.6,1.25].map(h => { at.set(player.x,player.y+h,player.z).project(camera); return Math.max(Math.abs(at.x),Math.abs(at.y)); }),camera.fov]; }"""


def before_walls(page):
    """With his back to a wall the hero stays in the picture, also without a fight. In the town only a fight changes the view."""
    for u, v, height, yaw in [(18, 8, 1.4, 1.57), (15, 8, 1.4, .52), (-2, 2, -.35, 1.57), (-2, 2, -.35, .52), (3, 1, -.35, 4.71), (0, -2, -.35, 4.2)]:
        put(page, 1040+u, 1866+v, height, yaw)
        page.wait_for_timeout(1500)
        head, chest, wide = page.evaluate(HERO)
        assert head < 1 and chest < 1, f"the hero is out of the picture at {u}, {v}, {yaw}: {head:.2f}, {chest:.2f}"
        assert wide < 88.1, wide
    put(page, 1061, 1868, -.35, .45)
    page.wait_for_timeout(1500)
    assert page.evaluate(HERO)[2] == 48, "in the open the view is as wide as ever"
    put(page, -84, 74, .8, 3.1416)
    page.wait_for_timeout(1500)
    assert page.evaluate("!test24.fight.engaged") and page.evaluate(HERO)[2] == 48, "the town keeps its view"


def check(session, quality, draws, triangles, **context):
    with session(**context) as page:
        assert not loaded(page), "the old town must not load in the city"
        page.goto(page.url.split("?")[0]+f"?map=review&quality={quality}")
        page.wait_for_function("window.test24 && document.querySelector('output').textContent.includes('WASD')", timeout=120000)
        # 420 metres away nothing happens yet, 390 metres away the place appears.
        put(page, 1040, 1866-420, .8, 1.57)
        page.wait_for_timeout(700)
        assert not loaded(page)
        put(page, 1040, 1866-390, .8, 1.57)
        page.wait_for_function(FIELD, timeout=60000)

        # Down the south ramp into the water, and up again backwards.
        put(page, 1042, 1856, 1.4, 1.57)
        walk(page, "test24.player.y < -.3")
        assert page.evaluate("-test24.player.z") < 1849
        page.evaluate("test24.face(-1.57)")
        walk(page, "test24.player.y > 1.39")
        # Down the stairs from the platform to the square and against the wall of the tower.
        put(page, 1048, 1857, 1.4, -1.57)
        walk(page, "test24.player.y < -.3 && -test24.player.z > 1863.5")
        page.evaluate("test24.face(0)")
        page.keyboard.down("w")
        page.wait_for_timeout(2500)
        page.keyboard.up("w")
        assert page.evaluate("test24.player.x") > 1043.9, "walked through the tower"

        worst = [0]*2
        for x, y, height, yaw in [(1061, 1868, -.35, 0), (1021, 1866, 1.4, 3.14), (1063, 1850, -.35, -.9), (1033, 1856.6, 1.4, 3.6)]:
            put(page, x, y, height, yaw)
            page.wait_for_timeout(600)
            worst = [max(a, b) for a, b in zip(worst, page.evaluate(BUDGET))]
        print(f"sunken {quality}: {worst[0]} draws and {worst[1]} triangles with shadows", flush=True)
        assert worst[0] <= draws and worst[1] <= triangles, worst

        before_walls(page)
        put(page, 1040, 1857, 1.4, 1.57)
        page.wait_for_function(FIELD, timeout=60000)
        page.wait_for_timeout(1000)
        before = page.evaluate("review24.renderer.info.memory.geometries")
        put(page, 1040, 1866-470, .8, 1.57)
        page.wait_for_function(f"!({FIELD})", timeout=10000)
        page.wait_for_timeout(400)
        assert page.evaluate("review24.renderer.info.memory.geometries") <= before-3, "geometry was not released"  # walls, leaves and bed


def run(session):
    check(session, "laptop", 6, 34000)
    check(session, "phone", 6, 12500, has_touch=True, viewport=dict(width=390, height=844))
