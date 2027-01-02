"""The test field ?foes= with monsters, health, the way back to the stone, and nothing of it without the parameter."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
READY = "window.test24 && document.querySelector('output').textContent.includes('WASD')"


def field(page, query):
    page.goto(page.url.split("?")[0] + query)
    page.wait_for_function(READY, timeout=120000)
    page.evaluate("() => { window.foes = () => test24.fight.probe().foes; window.go = (x,z) => { test24.teleport(x,z); } }")


def apart(page, first, second):
    a, b = (page.locator(s).bounding_box() for s in (first, second))
    return a["x"] + a["width"] <= b["x"] or b["x"] + b["width"] <= a["x"] or a["y"] + a["height"] <= b["y"] or b["y"] + b["height"] <= a["y"]


def run(session):
    with session() as page:
        loaded = page.evaluate("performance.getEntriesByType('resource').map(r => r.name)")
        assert not [name for name in loaded if name.endswith(".glb") and ("/foe" in name or "/monster_" in name or "/slime" in name)], loaded
        assert page.locator("#hp").is_hidden() and not page.locator("#foes *").count()
        assert page.evaluate("test24.fight.probe().targets.some(t => t.drill)")

        field(page, "?foes=wolf,wolf,wolf")
        assert page.evaluate("foes().all.map(f => f.kind + ' ' + f.state)") == ["wolf rest"] * 3
        assert page.locator("#hp").is_visible() and page.locator("#hp b").inner_text() == "6494"
        page.evaluate("go(112,-30)")
        page.wait_for_function("document.querySelectorAll('#foes div').length === 3", timeout=20000)
        assert "Lv.38" in page.locator("#foes div").first.inner_text()
        page.wait_for_function("document.querySelector('#hp b').textContent < 6494", timeout=40000)
        assert page.evaluate("test24.fight.probe().blow") == "hit"
        # One good blow of ours lowers the bar of the nearest.
        page.evaluate("""() => { const t = setInterval(() => {
          test24.actions.dispatch({id:'combat.attack',phase:'start'}); test24.actions.dispatch({id:'combat.attack',phase:'stop'});
          if (foes().all.some(f => f.health < f.spec.health)) clearInterval(t); },200) }""")
        page.wait_for_function("foes().all.some(f => f.health < f.spec.health)", timeout=40000)

        # He kneels when his health is gone, wakes at the stone, and the monsters are as before.
        page.evaluate("() => { for (const f of foes().all) Object.defineProperty(f,'damage',{get:() => 9000,set() {}}) }")
        page.wait_for_function("test24.fight.probe().down > 0", timeout=60000)
        assert page.locator("#hp b").inner_text() == "0" and page.locator("#hp").get_attribute("class") == "low"
        page.wait_for_function("!test24.fight.probe().down && Math.hypot(test24.player.x-115.5,test24.player.z+22) < 1", timeout=20000)
        page.wait_for_function("document.querySelector('#hp b').textContent === '6494'")
        assert page.evaluate("foes().all.every(f => f.state === 'rest' && f.health === f.spec.health)")

        field(page, "?foes=crab,slime,goblin,guard,perch")
        assert page.evaluate("foes().all.length") == 5
        page.evaluate("go(112,-30)")
        page.wait_for_function("foes().all.some(f => f.state === 'warning')", timeout=30000)

    with session(has_touch=True, is_mobile=True, viewport=dict(width=390, height=844)) as page:
        field(page, "?foes=goblin")
        page.evaluate("go(114,-29)")
        page.wait_for_function("document.querySelectorAll('#foes div').length === 1", timeout=20000)
        # The quest panel steps aside on a phone while he fights.
        page.wait_for_function("!document.querySelector('aside').checkVisibility({visibilityProperty:true})", timeout=20000)
        for other in ("#minimap", "nav:not([aria-label])", "h1", "#hero"):
            assert apart(page, "#hp", other), other
        if (ROOT/"docs/shared/aincrad-hud").exists():
            field(page, "?foes=goblin&hud=shared")
            assert page.locator("#hp").is_hidden() and not page.locator(".no-hp").count(), "its own bar shows the health"
        else:
            print("  SKIPPED: health in the shared interface, docs/shared/aincrad-hud is not here yet", flush=True)
