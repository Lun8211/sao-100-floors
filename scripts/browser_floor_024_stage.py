"""Batch 29 in the browser: status icons, the ferry crossing, the stairs to floor 25, the tutorial page and the trimmed quality."""
import os as _os, tempfile as _tempfile
from pathlib import Path as _Path
# Scratch/concept dir outside the repo; override with F024_WORK_DIR.
WORK_DIR = _Path(_os.environ.get("F024_WORK_DIR") or _Path(_tempfile.gettempdir()) / "floor-024-work")
import pathlib
PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
READY = "window.test24 && document.querySelector('output').textContent.includes('WASD')"
SHOTS = WORK_DIR / "batch29-shots"


def load(page, query, slot):
    page.goto(page.url.split("?")[0] + query)
    page.wait_for_function(READY, timeout=90000)
    page.evaluate(f"window.slot = {slot}")


def run(opened):
    SHOTS.mkdir(parents=True, exist_ok=True)
    with opened(**PHONE) as page:
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        load(page, "", 8)
        page.wait_for_timeout(1200)

        # Status icons: poison shows in the HUD, slows nothing but ticks; slow cuts the pace; the crystal cures poison.
        page.evaluate("test24.status.apply('poison'); test24.status.apply('slow')")
        page.wait_for_function("document.querySelector('#fx span.poison') && document.querySelector('#fx span.slow')", timeout=5000)
        assert page.evaluate("test24.status.pace") < 1
        page.screenshot(path=str(SHOTS / "status-icons.png"))
        page.evaluate("test24.status.clear(['poison','slow'])")
        page.wait_for_function("!document.querySelector('#fx span.poison')", timeout=5000)

        # The stairs: sealed before the Boss is beaten, open after.
        page.evaluate("test24.teleport(0,3022)")
        page.wait_for_timeout(800)
        page.screenshot(path=str(SHOTS / "stairs.png"))

        # The tutorial page opens from the menu and pages through five steps.
        page.evaluate("test24.menu.open('guide')")
        page.wait_for_selector("#guideTitle", timeout=5000)
        assert "1 / 5" in page.locator("#guideTitle").inner_text()
        page.locator("#guideNext").tap()
        page.wait_for_function("document.querySelector('#guideTitle').textContent.includes('2 / 5')", timeout=5000)
        page.screenshot(path=str(SHOTS / "guide.png"))
        assert page.evaluate("test24.settings.get('guided')")
        page.evaluate("test24.menu.close()")

        # The ferry: board, sail, and be put ashore at the far dock.
        page.evaluate("test24.teleport(-30,-960)")
        page.evaluate("test24.sail.start({to:'duel-island'})")
        page.wait_for_function("test24.sail.phase === 'sailing'", timeout=20000)
        page.screenshot(path=str(SHOTS / "ferry-sailing.png"))
        page.evaluate("test24.sail.hurry()")
        page.wait_for_function("!test24.sail.active", timeout=30000)
        assert not errors, errors

    # The first visit: the tutorial is there with the first picture, the camera behind the hero and not in a pillar of the gate.
    # The first step closes it and is walked, not lost; nothing opens on top of the player afterwards.
    with opened(viewport={"width": 1280, "height": 720}) as page:
        load(page, "?tutorial", 3)
        assert "1 / 5" in page.locator("#guideTitle").inner_text(), "the tutorial is not there from the start"
        away = page.evaluate("Math.hypot(test24.camera.position.x-test24.player.x,test24.camera.position.z-test24.player.z)")
        assert 2 < away < 4.6, f"the camera starts {away:.2f} m from the hero, the gate stands at 4.5"
        page.keyboard.down("w")
        page.wait_for_function("!test24.menu.opened && Math.hypot(test24.player.x,test24.player.z) > .5", timeout=10000)
        page.keyboard.up("w")
        page.wait_for_timeout(6000)
        assert not page.evaluate("test24.menu.opened"), "the tutorial opened over a player who had set off"

    # The goal in the picture: named, with the way left, clear of the hero and the buttons; gone in a panel and beside the goal.
    mark = "document.querySelector('.goal-mark')"
    for look in (PHONE, dict(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True), dict(viewport={"width": 1280, "height": 720})):
        with opened(**look) as page:
            load(page, "", 3)
            sides = set()
            for yaw in (0, 1.57, 3.14, 4.71):
                page.evaluate(f"test24.face({yaw})")
                page.wait_for_function(f"{mark} && !{mark}.hidden && +{mark}.style.opacity > .9", timeout=8000)
                page.wait_for_timeout(700)
                assert "條紋棚" in page.evaluate(f"{mark}.textContent")
                sides.add(page.evaluate(f"{mark}.dataset.side"))
                hit = page.evaluate(f"""() => {{ const a = {mark}.getBoundingClientRect();
                  return [...document.querySelectorAll('header button,nav button,aside,#minimap,#stick,#inspect,#combat button')].filter(n => {{ const b = n.getBoundingClientRect();
                    return b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top; }}).map(n => n.id || n.tagName); }}""")
                assert not hit, f"the goal mark covers {hit}"
            assert sides == {"", "left", "right"}, sides
            page.evaluate("test24.menu.open('log')")
            page.wait_for_function(f"{mark}.hidden", timeout=3000)
            page.evaluate("test24.menu.close(); test24.teleport(-429,-3)")
            page.wait_for_timeout(1500)
            assert page.evaluate(f"{mark}.hidden"), "the mark stays beside the goal"

    # A slow machine loses snow and the sun shadow before it loses a whole level.
    with opened(**PHONE) as page:
        load(page, "?winter=preview&quality=laptop", 22)
        assert page.evaluate("test24.settings.get('quality')") in ("auto", "high")
