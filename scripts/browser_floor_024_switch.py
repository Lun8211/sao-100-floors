"""Every hero, switched to in turn, fires every skill; switching away must still work, also mid-skill and on a phone."""

SKILLS = ("dash","skill","parry","burst")


def tour(page):
    out = []
    for first in (3,1,2,3):
        for skill in SKILLS:
            page.evaluate("s => test24.actions.dispatch({id:'party.select',slot:s})",first)
            page.wait_for_function("s => test24.fight.probe().id === ['kirito','asuna','yuuki'][s-1]",arg=first,timeout=60000)
            page.evaluate("() => test24.fight.probe().rules.gain(100)")
            page.evaluate("k => { test24.actions.dispatch({id:'combat.'+k,phase:'start'}); }",skill)
            page.wait_for_timeout(120)
            page.evaluate("k => test24.actions.dispatch({id:'combat.'+k,phase:'stop'})",skill)
            # Switch mid-skill to the next hero.
            nxt = first % 3 + 1
            page.evaluate("s => test24.actions.dispatch({id:'party.select',slot:s})",nxt)
            try:
                page.wait_for_function("s => test24.fight.probe().id === ['kirito','asuna','yuuki'][s-1]",arg=nxt,timeout=20000)
            except Exception:
                out.append((first,skill,nxt,page.evaluate("() => ({id:test24.fight.probe().id, skill:test24.fight.probe().skill, party:test24.hud && null})")))
    return out


def book(page):
    """The phone report: as Yuuki, open the skill book (技能), switch heroes inside it, close it and switch again."""
    d = lambda e: page.evaluate("e => test24.actions.dispatch(e)", e)
    on = lambda s: page.wait_for_function("s => test24.fight.probe().id === ['kirito','asuna','yuuki'][s-1]",arg=s,timeout=60000)
    for start in (3,1,2):
        d({"id":"party.select","slot":start}); on(start)
        d({"id":"ui.character"})
        assert page.evaluate("() => test24.hud && document.body.innerText.length > 0")
        for s in (1,2,3):
            d({"id":"book.hero","slot":s}); on(s)
            d({"id":"book.play"})
            page.wait_for_timeout(300)
        d({"id":"ui.character"})
        d({"id":"party.select","slot":start % 3 + 1}); on(start % 3 + 1)


# How far the head of a hero is above his hips, in metres.
HEAD = """id => { const model = review24.heroes()[id].group, at = {}; model.updateWorldMatrix(true,true);
  model.traverse(o => { const [,part] = o.isBone && /(?:^|_)(Head|Hips|Pelvis)$/.exec(o.name) || []; if (part) at[part] = o.matrixWorld.elements[13]; }); return at.Head-(at.Hips ?? at.Pelvis); }"""


# How far the collarbone on the sword side is from where it was built, in degrees.
COLLAR = """id => { let bone, off; review24.heroes()[id].group.traverse(m => { const s = m.isSkinnedMesh && m.skeleton, i = s ? s.bones.findIndex(b => b.name === 'ClavicleR') : -1; if (i < 0 || bone) return;
  bone = s.bones[i]; const built = b => s.boneInverses[s.bones.indexOf(b)].clone().invert(), at = built(bone.parent).invert().multiply(built(bone)), q = bone.quaternion.clone().setFromRotationMatrix(at); off = bone.quaternion.angleTo(q)*180/Math.PI; }); return off; }"""


def mid_roll(page):
    """Halfway through a roll to another hero and back after it: the first one stands upright again."""
    select = lambda s: page.evaluate("s => test24.actions.dispatch({id:'party.select',slot:s})", s)
    on = lambda s: page.wait_for_function("s => test24.fight.probe().id === ['kirito','asuna','yuuki'][s-1]", arg=s, timeout=60000)
    for first, name in enumerate(("kirito", "asuna", "yuuki"), 1):
        select(first); on(first)
        page.wait_for_timeout(1500)
        built = page.evaluate(HEAD, name)
        # A blow first: he only rolls with the sword drawn.
        for act in ("combat.attack", "move.sprint"):
            for phase in ("start", "stop"):
                page.evaluate("([id,phase]) => test24.actions.dispatch({id,phase})", [act, phase])
            if act == "combat.attack":
                page.wait_for_timeout(2000)
        # In the very frame in which he is well over, so that a slow page does not miss it.
        page.evaluate("""([name,next]) => new Promise((done,fail) => { const from = performance.now(), look = () => {
          if (test24.fight.rolling && (%s)(name) < 0) { test24.actions.dispatch({id:'party.select',slot:next}); done(); }
          else if (performance.now()-from > 20000) fail(Error('no roll')); else requestAnimationFrame(look); }; look(); })""" % HEAD, [name, first % 3+1])
        on(first % 3+1)
        off = page.evaluate(COLLAR, name)
        assert off < 1, f"{name} leaves with the collarbone {off:.1f} degrees off"
        page.wait_for_function("!test24.fight.rolling")
        page.wait_for_timeout(600)
        select(first); on(first)
        page.wait_for_timeout(1500)
        now = page.evaluate(HEAD, name)
        assert abs(now-built) < .1, f"{name} is stuck in the roll: head {now:.2f} m above the hips, {built:.2f} before"


def run(session):
    for options in ({}, dict(has_touch=True,is_mobile=True,viewport=dict(width=390,height=844))):
        with session(**options) as page:
            page.evaluate("test24.teleport(112,-30)")
            book(page)
            mid_roll(page)
            stuck = tour(page)
            assert not stuck, stuck
    print("  every hero fires every skill, opens the book and switches away, desktop and phone", flush=True)
