"""The close-up of a chief as his fight begins, on the real page in exact steps of 1/60 s: it plays once, short after a defeat, a press
skips it without an attack, nothing is hurt and no clock runs, and the camera ends behind the hero with the chief ahead.
F024_ENTRANCE_SHOTS=<folder> keeps a film strip of each kind of screen."""
import os
from pathlib import Path

from browser_floor_024_combo import STEPS

SHOTS = os.environ.get("F024_ENTRANCE_SHOTS")
VIEWS = {"laptop": {}, "portrait": dict(viewport=dict(width=390, height=844), has_touch=True, is_mobile=True),
         "landscape": dict(viewport=dict(width=844, height=390), has_touch=True, is_mobile=True)}
MOST = {"laptop": 120000, "portrait": 50000, "landscape": 50000}
CHIEF = "test24.foes.foes?.all.find(f => f.phase !== undefined)"
STATE = """() => { const {fight,camera,player,vitals} = test24, f = """ + CHIEF + """, d = camera.getWorldDirection(camera.position.clone()), far = Math.hypot(f.x-camera.position.x,f.z-camera.position.z);
  return {entering:fight.entering,state:f.state,t:f.t,hp:vitals.now,swings:fight.probe().swings,skills:JSON.stringify(fight.view(camera)?.skills ?? null),
    share:fight.cinema?.share ?? null,name:document.querySelector('#burst-cinema .name b').textContent,shown:getComputedStyle(document.querySelector('#burst-cinema')).display,
    ahead:(d.x*(f.x-camera.position.x)+d.z*(f.z-camera.position.z))/far/Math.hypot(d.x,d.z),toHero:camera.position.distanceTo(player),turned:Math.cos(test24.scene.children.find(o => o.position === player).rotation.y-Math.atan2(f.z-player.z,player.x-f.x)),music:test24.music.playing}; }"""
# Walks in from the south stairs until the chief wakes.
MEET = """() => { test24.player.set(0,5.2,-2972.8); let n = 0; for (; n < 40 && !test24.fight.entering; n++) tick(1); return n; }"""


# The HUD during a close-up: what of it can be seen or pressed (nothing may), where the called name stands, and the skip hint.
AWAY = """() => { const own = document.querySelector('#burst-cinema'), all = [...document.body.children].filter(e => e !== own && e.tagName !== 'CANVAS' && e.getClientRects().length);
  const name = own.querySelector('.name').getBoundingClientRect();
  return {seen:all.filter(e => Number(getComputedStyle(e).opacity) > .02).map(e => e.id || e.tagName),live:[...document.querySelectorAll('button,#stick')].filter(e => e.getClientRects().length && !own.contains(e) && getComputedStyle(e).pointerEvents !== 'none').map(e => e.id || e.className),
    name:[name.left,name.right,name.top/innerHeight,name.bottom/innerHeight,innerWidth],hint:getComputedStyle(own.querySelector('.hint')).display}; }"""
# In the fight: the lines of the quest panel, whether it or the camera button lies over the chief's fixed bar. On phones both step aside.
PANEL = """() => { const box = document.querySelector('aside'), a = box.getBoundingClientRect(), there = getComputedStyle(box).visibility !== 'hidden' && getComputedStyle(box).opacity > .5;
  const over = [...document.querySelectorAll('#foes > *,.sh-boss.on')].map(e => e.getBoundingClientRect()).filter(r => r.width).some(r => there && r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top);
  const camera = [...document.querySelectorAll('.gp-phone,.gp-desk')].map(e => e.getBoundingClientRect()).filter(r => r.width);
  const named = [...document.querySelectorAll('#foes > *,#foes span,.sh-boss.on')].map(e => e.getBoundingClientRect()).filter(r => r.width);
  return {photos:camera.length,photo:!named.some(r => camera.some(a => r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top)),said:document.querySelector('#heroMessage').textContent,board:document.querySelector('#board').getClientRects().length > 0,over,bars:document.querySelectorAll('.sh-boss.on').length,classes:document.documentElement.className}; }"""


def away(page):
    page.wait_for_timeout(350)
    hud = page.evaluate(AWAY)
    assert not hud["seen"] and not hud["live"] and hud["hint"] == "block", hud
    left, right, top, bottom, width = hud["name"]
    assert left >= 0 and right <= width and top >= .75 and bottom <= 1, hud


def strip(page, name, label):
    if SHOTS:
        Path(SHOTS).mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(Path(SHOTS) / f"{name}-{label}.jpg"), type="jpeg", quality=85)


def run(session):
    for name, options in VIEWS.items():
        with session(**options) as page:
            page.evaluate("test24.teleport(0,-2925)")
            page.wait_for_function(f"Boolean({CHIEF})", timeout=90000)
            page.evaluate(STEPS)
            page.evaluate("tick(60)")
            page.evaluate(MEET)
            first = page.evaluate(STATE)
            assert first["entering"] and first["name"] in ("", "撞鐘背甲"), first
            page.evaluate("tick(1,() => {},true)")
            strip(page, name, 0)
            worst = 0
            for i in range(1, 8):
                n = page.evaluate("() => { window.samples = []; tick(20,() => {},true); const n = Math.max(...samples.map(s => s[2])); window.samples = null; return n; }")
                worst = max(worst, n)
                strip(page, name, i)
                if i == 4:
                    held = page.evaluate(STATE)
                    away(page)
            assert held["entering"] and held["shown"] == "block" and held["name"] == "撞鐘背甲", held
            assert held["hp"] == first["hp"] and held["skills"] == first["skills"] and held["swings"] == first["swings"], (first, held)
            row = page.evaluate("() => { let n = 0; for (; n < 40 && test24.fight.entering; n++) tick(1); tick(2,() => {},true); return n; }")
            after = page.evaluate(STATE)
            page.wait_for_timeout(450)
            page.evaluate("tick(2,() => {},true)")
            strip(page, name, "after")
            panel = page.evaluate(PANEL)
            assert panel["bars"] == 1 and not panel["over"] and panel["board"] == (name == "laptop") and "burst-cinema-shown" not in panel["classes"], panel
            assert panel["photo"] and panel["photos"] == (name == "laptop") and "撞鐘背甲醒了" in panel["said"] and "提示：" not in panel["said"] and "新手教學" not in panel["said"], panel
            assert row < 10 and not after["entering"] and after["shown"] == "none" and after["state"] == "wake", (row, after)
            assert after["ahead"] > .97 and after["toHero"] < 8 and after["turned"] > .95, after
            assert after["hp"] == first["hp"], after
            print(f"  {name}: once, {worst} triangles at most in the close-up, camera back {after['toHero']:.1f} m behind him, music {after['music']}", flush=True)
            # Out and in again: it wakes again without a close-up.
            again = page.evaluate("() => { test24.player.set(0,5.2,-2941); tick(5); const s = " + CHIEF + ".state; test24.player.set(0,5.2,-2972.8); let seen = false; tick(40,() => { seen ||= test24.fight.entering; }); return [s,seen," + CHIEF + ".state]; }")
            assert again == ["sleep", False, "wake"], again
            page.evaluate("() => { test24.player.set(0,5.2,-2941); tick(5,() => {},true); }")
            assert page.evaluate(PANEL)["board"], "the quest panel is whole again outside the fight"
            # A defeat, and a short one on the next try; a real press skips it and does nothing else.
            page.evaluate("() => { test24.vitals.hurt(1e9); }")
            down = page.evaluate("() => { const foe = " + CHIEF + "; foe.t = 180; let n = 0; for (; n < 3000 && test24.fight.trouble !== 'down'; n++) { test24.player.set(foe.x+Math.sin(foe.yaw)*3.2,5.2,foe.z+Math.cos(foe.yaw)*3.2); tick(1); } return [n,test24.fight.trouble]; }")
            assert down[1] == "down", down
            for _ in range(40):
                page.evaluate("tick(60)")
                page.wait_for_timeout(200)
                if page.evaluate("!test24.travel.moving && !test24.fight.trouble"):
                    break
            else:
                raise AssertionError(page.evaluate(STATE))
            page.evaluate("() => { test24.teleport(0,-2925); tick(5); }")
            for _ in range(100):
                page.evaluate("tick(5)")
                page.wait_for_timeout(200)
                if page.evaluate(f"Boolean({CHIEF})"):
                    break
            page.evaluate("tick(60)")
            page.evaluate(MEET)
            short = page.evaluate("() => { let n = 0; for (; n < 200 && test24.fight.entering; n++) tick(1); return n; }")
            assert 30 <= short <= 37, short
            assert worst <= MOST[name], (name, worst)
        with session(**options) as page:
            page.evaluate("test24.teleport(0,-2925)")
            page.wait_for_function(f"Boolean({CHIEF})", timeout=90000)
            page.evaluate(STEPS)
            page.evaluate("tick(60)")
            if options:
                stick = page.locator("#stick").bounding_box()
                at = [stick["x"] + stick["width"] / 2, stick["y"] + stick["height"] / 2]
                touch = page.context.new_cdp_session(page)
                touch.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": at[0], "y": at[1]}]})
                touch.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": at[0], "y": at[1] - 40}]})
            else:
                page.keyboard.down("w")
            page.wait_for_timeout(100)
            walked = page.evaluate("() => { const p = test24.player; p.set(0,5.2,-2941); const x = p.x, z = p.z; tick(10); return Math.hypot(p.x-x,p.z-z); }")
            assert walked > .1, (name, walked)
            page.evaluate(MEET)
            page.evaluate("tick(30)")
            before = page.evaluate(STATE)
            assert before["entering"], before
            # A key or a stick held from before and let go meanwhile does not stay held.
            if options:
                touch.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
            else:
                page.keyboard.up("w")
            page.wait_for_timeout(100)
            x, y = page.viewport_size["width"] / 2, page.viewport_size["height"] * .45
            if options:
                page.touchscreen.tap(x, y)
            else:
                page.mouse.move(x, y)
                page.mouse.down()
                page.evaluate("tick(3)")
                page.mouse.up()
            page.wait_for_timeout(400)
            row = page.evaluate("() => { tick(2); const at = test24.fight.entering; tick(60); return [at,test24.fight.probe().swings,test24.fight.probe().skill ?? null]; }")
            assert row == [False, before["swings"], None], (name, before, row)
            walked = page.evaluate("() => { const p = test24.player, x = p.x, z = p.z; tick(20); return Math.hypot(p.x-x,p.z-z); }")
            assert walked < .02, (name, "walks on by himself", walked)
            # The next press is an attack again.
            page.evaluate("() => { test24.actions.dispatch({id:'combat.attack',phase:'start'}); test24.actions.dispatch({id:'combat.attack',phase:'stop'}); tick(40); }")
            assert page.evaluate("test24.fight.probe().swings") > before["swings"], "attacks work after a skip"
    print("  short after a defeat, skipped by a press that does not attack", flush=True)
