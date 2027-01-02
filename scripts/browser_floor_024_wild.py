"""Monsters in the open: fetched near a ground only, fought, won and lost against, no travel meanwhile, and nothing left behind."""
import json

KNOWN = json.dumps(dict(version=1, places=["panareze", "reed-shore", "sunken-town"], routes=[], charts=[]))
# Ground, its stone, a monster to look for, how high the hero stands beside it. The browser clock starts in the morning (ecology.js): crabs and wolves on the shore, snails and goblins among the planks.
GROUNDS = [("reed-shore", (-5, 1460, .8), "wolf", .22), ("sunken-town", (1033, 1856.6, 1.4), "goblin", -.35)]
# The bodies of the passers-by are left out: each of their few forms is uploaded when chance first shows it, then kept.
COUNT = """() => {
  const {renderer,scene} = review24;
  scene.traverse(({material}) => { for (const m of [material].flat()) for (const t of Object.values(m ?? {})) if (t?.isTexture && t.image && !t.isRenderTargetTexture) renderer.initTexture(t); });
  const folk = new Set();
  scene.traverse(({isInstancedMesh,geometry}) => { if (isInstancedMesh && geometry.attributes.hairTint && geometry._listeners?.dispose?.length) folk.add(geometry); });
  return [test24.read().geometry-folk.size,renderer.info.memory.textures];
}"""
# He turns to the nearest one that is awake, goes there and strikes, as a player would.
FIGHT = """() => {
  let last = 0;
  window.driver = setInterval(() => {
    const p = test24.player, awake = foes().all.filter(f => f.fighting).sort((a,b) => Math.hypot(a.x-p.x,a.z-p.z)-Math.hypot(b.x-p.x,b.z-p.z)), [f] = awake;
    const far = f && Math.hypot(f.x-p.x,f.z-p.z);
    document.dispatchEvent(new KeyboardEvent(far > 2.1 ? 'keydown' : 'keyup',{code:'KeyW',key:'w',bubbles:true}));
    if (!f) return;
    test24.face(Math.atan2(p.x-f.x,p.z-f.z));
    if (far > 2.6 || performance.now()-last < 350) return;
    last = performance.now();
    for (const phase of ['start','stop']) test24.actions.dispatch({id:'combat.attack',phase});
  },60);
}"""
STOP = "() => { clearInterval(window.driver); document.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyW',key:'w',bubbles:true})); }"
HEALTH = "Number(document.querySelector('#hp b').textContent)"
TRAVEL = "id => test24.actions.dispatch({id:'travel.to',place:id})"


def put(page, x, y, height):
    page.evaluate(f"test24.player.set({x},{height},{-y})")


def arrive(page, stone):
    put(page, *stone)
    page.wait_for_function("foes()", timeout=90000)
    page.wait_for_timeout(700)


def beside(page, kind, height, away=3):
    """`away` metres from one of them, on the side of the stone."""
    page.evaluate("""([kind,height,away]) => { const f = foes().all.find(f => f.kind === kind && f.alive);
      for (let a = 0; a < 6.3; a += .3) { const x = f.x+away*Math.sin(a), z = f.z+away*Math.cos(a); if (f.inside(x,z) && f.stand(x,z,f.ground) !== null) { test24.player.set(x,height,z); return; } } }""", [kind, height, away])


def run(session):
    with session() as page:
        page.evaluate("record => localStorage.setItem('floor-024:map',record)", KNOWN)
        page.reload()
        page.wait_for_function("window.test24 && document.querySelector('output').dataset.ready", timeout=120000)
        page.evaluate("() => { window.foes = () => test24.fight.probe().foes; }")
        # The page loads more files than the default timing buffer holds.
        page.evaluate("() => { performance.setResourceTimingBufferSize(3000); performance.clearResourceTimings(); }")
        asked = "performance.getEntriesByType('resource').filter(r => /\\/(foe|monster_|slime)[^/]*\\.glb/.test(r.name)).length"
        assert page.evaluate(asked) == 0 and page.locator("#hp").is_hidden()
        left = {}
        # What the first visits leave behind belongs to the lake and to the fights. After that nothing may be added.
        for round in range(3):
            for place, stone, kind, height in GROUNDS:
                arrive(page, stone)
                assert page.evaluate(asked) > 0 and page.locator("#hp").is_hidden()
                assert 5 <= page.evaluate("foes().all.length") <= 6
                if round == 0:
                    attacked(page, kind, height)
                    won(page)
                    lost(page, stone, kind, height)
                # Through the stone away from here, which works at once on safe ground.
                page.wait_for_function(f"({TRAVEL})('panareze') === 'accepted'", timeout=3000)  # once the picture is bright again
                page.wait_for_function("!foes() && Math.hypot(test24.player.x,test24.player.z) < 200", timeout=30000)
                page.wait_for_timeout(900)
                counts = page.evaluate(COUNT)
                print(f"  after {place}, visit {round+1}: geometries and textures {counts}", flush=True)
                if round == 2:
                    assert counts == left[place], (place, left[place], counts)
                left[place] = counts

    with session() as page:
        help_folds(page)

    # A ground without its monsters stays open, and says so.
    with session() as page:
        page.route("**/monster_reedshade_wolf.glb", lambda route: route.fulfill(status=200, body="no model"))
        page.evaluate("window.foes = () => test24.fight.probe().foes")
        page.evaluate("console.error = () => {}")
        put(page, -5, 1460, .8)
        page.wait_for_function("document.querySelector('#heroMessage').textContent.includes('怪物載入失敗')", timeout=60000)
        assert page.evaluate("!foes()")

    with session(has_touch=True, is_mobile=True, viewport=dict(width=390, height=844)) as page:
        page.evaluate("window.foes = () => test24.fight.probe().foes")
        arrive(page, (-5, 1460, .8))
        beside(page, "wolf", .22)
        page.wait_for_function("document.querySelectorAll('#foes div').length > 0 && !document.querySelector('#hp').hidden", timeout=30000)
        fine = page.evaluate("""() => { let most = 0; review24.scene.traverse(o => { if (o.name !== 'Monster' || !o.visible) return;
          o.traverseVisible(m => { if (m.isMesh) most = Math.max(most,m.geometry.index.count/3); }); }); return most; }""")
        assert 0 < fine < 8000, fine


def help_folds(page):
    page.evaluate("window.foes = () => test24.fight.probe().foes")
    arrive(page, (-5, 1460, .8))
    folded = "document.querySelector('output').classList.contains('folded')"
    page.evaluate("() => { for (const f of foes().all) f.damage = 0; }")
    beside(page, "wolf", .22)
    page.wait_for_function("document.querySelectorAll('#foes div').length > 1", timeout=20000)
    page.wait_for_function(folded, timeout=2000)  # as soon as the fight begins, long before the ten seconds of the straw dummies
    # A name for the target and for those that attack, a bar alone for the others.
    page.wait_for_function("""() => { const named = [...document.querySelectorAll('#foes div')].map(n => [n.classList.contains('named'),n.firstChild.checkVisibility()]);
      return named.some(n => n[0]) && named.some(n => !n[0]) && named.every(n => n[0] === n[1]); }""", timeout=20000)
    page.keyboard.press("h")
    page.wait_for_function(f"!{folded}", timeout=2000)
    page.keyboard.press("h")
    page.wait_for_function(folded, timeout=2000)
    put(page, -5, 1460, .8)
    page.wait_for_function(f"!document.querySelector('#foes div') && !{folded}", timeout=30000)


def attacked(page, kind, height):
    beside(page, kind, height)
    page.wait_for_function("foes().engaged", timeout=20000)
    assert page.locator("#hp").is_visible()
    page.wait_for_function("document.querySelectorAll('#foes div').length > 0", timeout=10000)
    page.wait_for_function(f"{HEALTH} < 6494", timeout=60000)
    answer = page.evaluate(TRAVEL, "panareze")
    assert answer == "rejected", answer
    page.evaluate("window.most = 0; window.count = setInterval(() => { most = Math.max(most,foes().all.filter(f => ['warning','attack'].includes(f.state)).length); },15)")


def won(page):
    page.evaluate("() => { for (const f of foes().all) if (f.fighting) f.health = Math.min(f.health,900); }")
    page.evaluate(FIGHT)
    page.wait_for_function("foes().all.some(f => !f.alive) && !foes().engaged", timeout=90000)
    page.evaluate(STOP)
    assert page.evaluate("(clearInterval(count),most)") <= 2
    # Quiet, but not yet for eight seconds.
    assert page.evaluate(TRAVEL, "panareze") == "rejected"
    if page.evaluate("test24.fight.trouble") == "combat":
        page.wait_for_function(f"!test24.fight.trouble || foes().engaged", timeout=15000)
    page.wait_for_function("document.querySelector('#hp').hidden || foes().engaged", timeout=15000)


def lost(page, stone, kind, height):
    alive = page.evaluate("kind => foes().all.find(f => f.alive && f.kind === kind)?.kind ?? foes().all.find(f => f.alive && !f.spec.water).kind", kind)
    page.evaluate("() => { for (const f of foes().all) Object.defineProperty(f,'damage',{get:() => 9000,set() {},configurable:true}) }")
    beside(page, alive, height, 2.4)  # a crab, the last one when both wolves are beaten, minds nobody farther off than three metres
    page.wait_for_function("test24.fight.probe().down > 0", timeout=90000)
    assert page.evaluate(TRAVEL, "panareze") == "rejected"
    page.wait_for_function(f"!test24.fight.probe().down && Math.hypot(test24.player.x-({stone[0]}),test24.player.z+{stone[1]}) < 1", timeout=20000)
    assert page.evaluate("foes().all.every(f => f.state === 'rest' && f.health === f.spec.health)")
    page.wait_for_function("document.querySelector('#hp').hidden")
