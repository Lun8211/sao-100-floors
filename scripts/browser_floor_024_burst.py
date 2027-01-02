"""The burst of each hero on the real page in exact steps of 1/60 s: the first in a fight has the full cut-in, with the HUD away and the name
in the lowest quarter; the second starts at once, without a pause or a camera move. A burst and the close-up of a chief never overlap.
Set F024_BURST_SHOTS=<folder> to keep pictures of both."""
import os
from math import pi
from pathlib import Path

from browser_floor_024_combo import STEPS, spot
from browser_floor_024_entrance import CHIEF
from browser_floor_024_skills import KIT

SHOTS = os.environ.get("F024_BURST_SHOTS")
VIEWS = {"laptop": {}, "portrait": dict(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True),
         "landscape": dict(viewport=dict(width=844,height=390),has_touch=True,is_mobile=True)}
NAMES = {"kirito":"咆哮八度","asuna":"星屑飛濺","yuuki":"聖母聖詠"}
LOOK = """() => {
  const {fight,camera,player} = test24, own = document.querySelector('#burst-cinema'), b = own.querySelector('.name').getBoundingClientRect();
  const all = [...document.body.children].filter(e => e !== own && e.tagName !== 'CANVAS' && e.getClientRects().length);
  const face = player.clone().setY(player.y+1.4), at = face.clone().project(camera);
  return {phase:fight.cinema?.phase ?? null,skill:fight.probe().skill,focus:fight.focus,far:camera.position.distanceTo(face),face:.5-at.y*.5,
    display:getComputedStyle(own).display,name:own.querySelector('.name b').textContent,box:[b.left,b.right,b.top/innerHeight,b.bottom/innerHeight,innerWidth],
    seen:all.filter(e => Number(getComputedStyle(e).opacity) > .02).map(e => e.id || e.tagName),
    live:[...document.querySelectorAll('button,#stick')].filter(e => e.getClientRects().length && getComputedStyle(e).pointerEvents !== 'none').map(e => e.id || e.className)};
}"""


# The HUD fades by CSS, in real time, from the next drawn frame on, and here the game steps by itself: a busy machine drew that frame late, and
# after a fixed wait the HUD was still half there. So wait until its fades are over, and check how long they are meant to take (milliseconds).
FADED = """async () => {
  const own = document.querySelector('#burst-cinema'), hud = [...document.body.children].filter(e => e !== own && e.tagName !== 'CANVAS');
  const fades = () => document.getAnimations().filter(a => hud.includes(a.effect.target) && a.playState !== 'finished' && a.effect.getComputedTiming().endTime < Infinity);
  let longest = 0;
  for (let now = fades(); now.length; now = fades()) {
    longest = Math.max(longest,...now.map(a => a.effect.getComputedTiming().endTime));
    await Promise.all(now.map(a => a.finished.catch(() => {})));
  }
  return longest;
}"""


def shot(page, name):
    if SHOTS:
        Path(SHOTS).mkdir(parents=True,exist_ok=True)
        page.screenshot(path=str(Path(SHOTS)/f"{name}.jpg"),type="jpeg",quality=88)


def switch(page, hero):
    page.keyboard.press(str(list(NAMES).index(hero)+1))
    for _ in range(100):
        page.wait_for_timeout(200)
        page.evaluate("tick()")
        if page.evaluate("test24.fight.probe().id") == hero:
            return
    raise AssertionError(f"{hero} did not come")


def bursts(page, name, hero):
    page.evaluate("([x,z]) => { put(x,z); ready(); put(x,z); }",spot(1.8,pi))
    before = page.evaluate(LOOK)
    assert page.evaluate("send('burst')") == "accepted"
    page.evaluate("tick(40,() => {},true)")
    away = page.evaluate(FADED)
    cut = page.evaluate(LOOK)
    what = f"{name} {hero}: {cut}"
    shot(page,f"{name}-{hero}-1-cut")
    assert cut["phase"] == "cut" and cut["display"] == "block" and cut["skill"] is None and cut["name"] == NAMES[hero], what
    assert cut["far"] < 2.2 and .2 < cut["face"] < .7, what
    assert not cut["seen"] and not cut["live"] and away <= 350, (away,what)
    left, right, top, bottom, width = cut["box"]
    assert left >= 0 and right <= width and top >= .75 and bottom <= 1, what
    row = page.evaluate("""() => {
      const {fight} = test24, before = fight.probe().hits;
      let flash = 0, n = 0;
      for (; n < 120 && !fight.probe().skill; n++) tick(1);
      for (let i = 0; i < 400 && fight.probe().skill; i++) {
        tick(1,() => {},true);
        const c = fight.cinema;
        if (c?.phase === 'burst') flash = Math.max(flash,c.flash*c.peak);
        if (c?.last) break;
      }
      return {waited:n,flash,hits:fight.probe().hits-before};
    }""")
    assert 20 <= row["waited"] <= 45 and row["flash"] >= .3 and row["hits"] >= 1, (what,row)
    shot(page,f"{name}-{hero}-1-blow")
    page.evaluate("() => { for (let k = 0; k < 400 && test24.fight.probe().skill; k++) tick(1); tick(120,() => {},true); ready(); tick(2,() => {},true); }")
    back = page.evaluate(FADED)
    rest = page.evaluate(LOOK)
    assert rest["phase"] is None and rest["display"] == "none" and rest["seen"] and back <= 450, (back,rest)
    assert page.evaluate("send('burst')") == "accepted"
    page.evaluate("tick(2,() => {},true)")
    again = page.evaluate(LOOK)
    assert again["phase"] is None and again["skill"] == NAMES[hero] and again["seen"], again
    page.evaluate("tick(28,() => {},true)")
    again = page.evaluate(LOOK)
    shot(page,f"{name}-{hero}-2")
    assert again["phase"] is None and again["focus"] == 0 and again["seen"] and again["live"], again
    assert abs(again["far"]-rest["far"]) < .8, (rest,again)
    assert page.locator("#skillName").text_content() == NAMES[hero]
    page.evaluate("() => { for (let k = 0; k < 400 && test24.fight.probe().skill; k++) tick(1); tick(120); }")


def apart(page):
    """A burst and the guardian's close-up never overlap. A burst needs a fight and he sleeps outside one, so the hero is moved from the
    straw dummies to his room as it begins: the burst is played to its end, then he is shown, and a press then starts no burst."""
    page.evaluate("test24.teleport(0,-2925)")
    for _ in range(300):
        page.wait_for_timeout(200)
        page.evaluate("tick()")
        if page.evaluate(f"Boolean({CHIEF})"):
            break
    page.evaluate("([x,z]) => { put(x,z); ready(); put(x,z); }",spot(1.8,pi))
    assert page.evaluate("send('burst')") == "accepted"
    page.evaluate("() => { tick(2); test24.player.set(0,5.2,-2972.8); }")
    row = dict(cut=0,burst=0,both=0,shown=0)
    for _ in range(600):
        page.wait_for_timeout(30)
        now = page.evaluate("() => { tick(1); const {fight} = test24; return [fight.cinema?.phase === 'cut' && !fight.cinema.foe,Boolean(fight.probe().skill),fight.entering]; }")
        for key, on in zip(("cut","burst","shown"),now):
            row[key] += on
        row["both"] += now[2] and (now[0] or now[1])
        if now[2] and row["shown"] == 20:
            page.evaluate("() => { test24.fight.probe().rules.gain(100); send('burst'); }")
        if row["shown"] and not now[2]:
            break
    row["next"] = page.evaluate("() => { tick(20); return [test24.fight.cinema?.phase ?? null,test24.fight.probe().skill ?? null]; }")
    assert row["burst"] > 40 and row["shown"] and not row["both"] and row["next"] == [None,None], row
    print(f"  burst and guardian: {row['burst']} steps of the burst, then his close-up; never both",flush=True)


def run(session):
    for name, options in VIEWS.items():
        with session(**options) as page:
            page.evaluate(STEPS)
            page.evaluate(KIT)
            for hero in NAMES:
                switch(page,hero)
                bursts(page,name,hero)
            print(f"  {name}: first burst with the cut-in, HUD away, name at the foot; the second at once; three heroes",flush=True)
            if name == "laptop":
                apart(page)
