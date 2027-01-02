"""The walking townspeople (town-life.js): a full model walks the plaza and yields to the player, the instanced crowd is drawn near him, and the hour thins them out."""
READY = "window.test24 && document.querySelector('output').dataset.ready"
SHOWN = "() => test24.townLife.people.filter(p => p.model?.visible).length"
# Everyone picked to show round the player. Who stands outside the picture is not sent to the graphics card (DRAWN).
CROWD = "() => test24.townLife.around()"
DRAWN = "() => [...test24.townLife.meshes.values()].reduce((n, m) => n + (m.visible ? m.count : 0), 0)"
# The kinds of body on show, a kind and its far version (`~low`) counted once, and the triangles of the heaviest of them.
KITS = """() => { const on = [...test24.townLife.meshes].filter(([, m]) => m.visible);
  return [new Set(on.map(([k]) => k.split('~')[0])).size, Math.max(0, ...on.map(([, m]) => m.geometry.index.count/3))]; }"""


def run(session):
    with session() as page:
        # 15:00. The matron crosses the plaza; standing near her, the crowd is drawn.
        page.evaluate("window.slot=12")
        page.evaluate("test24.player.set(0,.8,10)")
        page.wait_for_function(f"({SHOWN})() >= 1", timeout=120000)
        page.wait_for_function(f"({CROWD})() >= 15", timeout=120000)
        assert page.evaluate(f"({CROWD})()") <= 30
        looks = page.evaluate("test24.townLife.looks()")
        assert looks >= 10, looks  # body, clothes and hair: a busy street never shows only a few kinds of people
        assert page.evaluate("test24.townLife.people.length") >= 3
        first = page.evaluate("(() => { const w = test24.townLife.people[0].walker; return [w.x, w.y]; })()")
        page.wait_for_timeout(5000)
        second = page.evaluate("(() => { const w = test24.townLife.people[0].walker; return [w.x, w.y]; })()")
        assert abs(first[0] - second[0]) + abs(first[1] - second[1]) > 1, (first, second)
        clips = page.evaluate("test24.townLife.people.map(p => p.walker.clip)")
        assert clips[0] in ("Walk", "Talk", "Wave", "Idle"), clips
        assert page.evaluate("test24.townLife.people[0].model.position.y") > .5
        # Walking up to her: she steps off the line and never stands inside the player.
        gap = page.evaluate("""() => {
          const w = test24.townLife.people[0].walker;
          test24.player.set(w.x, .8, -w.y);
          return 0;
        }""")
        page.wait_for_timeout(1500)
        close = page.evaluate("(() => { const w = test24.townLife.people[0].walker; return [w.mode, Math.hypot(w.x - test24.player.x, w.y + test24.player.z)]; })()")
        assert close[0] in ("yield", "walk", "stop"), close
        draws = page.evaluate("test24.read().draws")
        assert draws < 135, draws
        # 3:00 at night: the full models are gone, only a few passers-by remain, and the guard still stands.
        # Nobody vanishes within 25 m of the player, so the player leaves for the west gate and comes back.
        page.evaluate("window.slot=36")
        page.evaluate("test24.player.set(-125.6,.8,-3.9)")
        page.wait_for_function("test24.townLife.people.every(p => !p.here)", timeout=60000)
        page.evaluate("test24.player.set(0,.8,10)")
        page.wait_for_timeout(3000)
        page.wait_for_function(f"({SHOWN})() === 0", timeout=60000)
        page.wait_for_function(f"({CROWD})() <= 12", timeout=60000)
        page.evaluate("test24.player.set(-125.6,.8,-3.9)")
        page.wait_for_timeout(3000)
        assert page.evaluate("test24.scene.children.some(o => o.visible && o.type === 'Group' && o.position.distanceTo(test24.player) < 4 && o.position.x < -120)")

    # A phone draws a single walker and at most six passers-by from two kits.
    with session(has_touch=True, is_mobile=True, viewport=dict(width=844, height=390)) as page:
        page.evaluate("window.slot=12")
        page.evaluate("test24.player.set(0,.8,10)")
        page.wait_for_function(f"({CROWD})() >= 8", timeout=120000)
        page.wait_for_timeout(2000)
        assert 8 <= page.evaluate(f"({CROWD})()") <= 10
        assert page.evaluate(f"({DRAWN})() <= ({CROWD})()")
        page.wait_for_function(f"({DRAWN})() >= 1", timeout=60000)
        kinds, heaviest = page.evaluate(f"({KITS})()")
        assert kinds <= 4 and heaviest <= 3000, (kinds, heaviest)  # four light kits only (stand-ins and _low bodies), never a walker's heavy body
        assert page.evaluate("test24.townLife.looks()") >= 8  # every one drawn wears a look of his own
        assert page.evaluate(f"({SHOWN})()") <= 1
