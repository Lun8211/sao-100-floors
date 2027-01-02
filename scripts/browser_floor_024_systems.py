"""Systems that can be replaced, on the real page: the shared touch interface with fingers, the way back when its files
are missing, and another skill system put in by one line of systems.js."""
from pathlib import Path

from playwright.sync_api import expect

from browser_floor_024 import ROOT, instrument, ready

YARD = "window.slot=6; test24.teleport(114.7,-34); test24.face(Math.PI-.3)"
PHONE = dict(has_touch=True,is_mobile=True)
LONG = 30000


class Fingers:
    """Several touches at once. Each event names only the finger that has changed."""
    def __init__(self, page):
        self.cdp, self.down = page.context.new_cdp_session(page), {}

    def send(self, kind, finger):
        x, y = self.down[finger]
        self.cdp.send("Input.dispatchTouchEvent",dict(type=kind,touchPoints=[dict(id=finger,x=x,y=y)]))

    def press(self, finger, x, y):
        self.down[finger] = (x,y)
        self.send("touchStart",finger)

    def move(self, finger, dx, dy, steps=6):
        x, y = self.down[finger]
        for i in range(1,steps+1):
            self.down[finger] = (x+dx*i/steps,y+dy*i/steps)
            self.send("touchMove",finger)

    def lift(self, finger):
        self.send("touchEnd",finger)
        del self.down[finger]


def middle(page, selector):
    box = page.locator(selector).bounding_box()
    return box["x"]+box["width"]/2, box["y"]+box["height"]/2


def wheel(page, fingers, dx, dy):
    fingers.press(1,*middle(page,".th-wheelbtn"))
    expect(page.locator(".th-wheel")).to_have_class("th-wheel open")
    fingers.move(1,dx,dy)
    fingers.lift(1)


def cast(page, act, name):
    """Waits for the hero to be free and the skill to have cooled down, then uses it."""
    page.wait_for_function("test24.fight.probe().drawn && !test24.fight.probe().skill && test24.fight.probe().rules.view().every(s => !s.left)",timeout=LONG)
    act()
    page.wait_for_function("name => test24.fight.probe().skill === name",arg=name,timeout=LONG)


def shared(session, width, height):
    with session(**PHONE,viewport=dict(width=width,height=height)) as page:
        ready(page,page.url.split("?")[0]+"?hud=shared")
        fingers = Fingers(page)
        assert page.evaluate("document.documentElement.dataset.hud") == "shared"
        for gone in ("#stick","#combat","#inspect","#minimap"):
            expect(page.locator(gone)).to_be_hidden()
        # One thumb walks while the other looks round.
        page.evaluate("test24.teleport(0,0); test24.face(0)")
        before = page.evaluate("({x:test24.player.x,z:test24.player.z,yaw:test24.actions.yaw})")
        fingers.press(1,width*.2,height*.75)
        fingers.move(1,0,-50)
        fingers.press(2,width*.6,height*.35)
        page.evaluate("addEventListener('pointermove',e => { window.reached = Math.max(window.reached ?? 0,e.clientX); })")
        fingers.move(2,60,0)
        # A busy page takes the last touch step late, so the angle is read only once that step is in.
        page.wait_for_function("x => window.reached >= x-1",arg=width*.6+60,timeout=LONG)
        page.wait_for_function("b => Math.hypot(test24.player.x-b.x,test24.player.z-b.z) > 1",arg=before,timeout=LONG)
        assert abs(page.evaluate("test24.actions.yaw")-before["yaw"]+.48) < .02
        fingers.lift(2)
        assert page.evaluate("test24.actions.forward") == 1, "lifting the other finger stopped the walk"
        fingers.lift(1)
        assert page.evaluate("test24.actions.forward") == 0
        # The prompt, the dialogue and its button.
        page.evaluate("test24.teleport(-430,0)")
        page.locator(".th-interact button").tap(timeout=LONG)
        expect(page.locator("#clueDialog")).to_be_visible()
        page.locator("#clueClose button").tap()
        expect(page.locator("#clueDialog")).to_be_hidden()
        # A fight: an attack and all four skills.
        page.evaluate(YARD)
        page.wait_for_function("test24.fight.probe().drawn",timeout=LONG)
        swings = page.evaluate("test24.fight.probe().swings")
        page.locator(".th-attack").tap()
        page.wait_for_function("n => test24.fight.probe().swings > n",arg=swings,timeout=LONG)
        dash, main, _, burst = page.evaluate("test24.fight.probe().rules.kit.map(s => s.name)")
        cast(page,lambda: page.locator(".th-skill").first.tap(),main)
        expect(page.locator(".th-skill small").first).to_contain_text("秒")
        page.evaluate("test24.fight.probe().rules.gain(100)")
        cast(page,lambda: page.locator(".th-skill").last.tap(),burst)
        cast(page,lambda: wheel(page,fingers,60,0),dash)
        page.wait_for_function("!test24.fight.probe().skill",timeout=LONG)
        wheel(page,fingers,0,-60)
        page.wait_for_function("test24.fight.probe().guard",timeout=LONG)
        page.wait_for_function("!test24.fight.probe().guard",timeout=LONG)
        # A tap dodges, the same button held does not start a run in a fight.
        page.locator(".th-dodge").tap()
        page.wait_for_function("test24.fight.probe().mode === 'dodge'",timeout=LONG)
        # Map, book and the other hero.
        for (dx,dy), panel in (((-60,0),"#mapDialog"),((0,60),"#book")):
            wheel(page,fingers,dx,dy)
            expect(page.locator(panel)).to_be_visible()
            page.wait_for_timeout(700)  # the browser swallows a tap that comes right after a swipe
            # The map and the book are pages of the menu window now; its close button ends them.
            page.locator("#menuClose").tap()
            expect(page.locator(panel)).to_be_hidden()
        page.locator(".th-pm[data-slot='2']").tap()
        expect(page.locator(".th-pm[data-slot='2']")).to_have_class("th-btn th-pm active",timeout=60000)
        # Away from the yard the dodge button runs while it is held.
        page.evaluate("test24.teleport(0,0); test24.face(0)")
        page.wait_for_function("!test24.fight.probe().combat",timeout=LONG)
        fingers.press(1,width*.2,height*.75)
        fingers.move(1,0,-50)
        fingers.press(2,*middle(page,".th-dodge"))
        page.wait_for_function("test24.fight.probe().mode === 'run'",timeout=LONG)
        fingers.lift(2)
        page.wait_for_function("test24.fight.probe().mode === 'walk'",timeout=LONG)
        fingers.lift(1)
        print(f"  shared interface on {width}x{height}: walk and look, talk, attack, four skills, dodge, map, book, hero, run",flush=True)


def missing(session):
    """Without its files our own interface comes instead and says so."""
    with session(**PHONE,viewport=dict(width=390,height=844)) as first:
        page, errors = first.context.new_page(), []
        page.on("pageerror",lambda error: errors.append(str(error)))
        page.route("**/floor-024/main.js",instrument)
        page.route("**/shared/aincrad-hud/**",lambda route: route.fulfill(status=404,body=""))
        ready(page,first.url.split("?")[0]+"?hud=shared")
        expect(page.locator("#heroMessage")).to_contain_text("共用介面沒有載入")
        expect(page.locator("#stick")).to_be_visible()
        page.locator("#openMap").tap()
        expect(page.locator("#mapDialog")).to_be_visible()
        page.locator("#menuClose").tap()
        assert not errors, errors
        page.close()
        print("  without the shared files: our own interface, with a note",flush=True)


def other_skills(session):
    """The small provider of the Node tests in the place of ours."""
    code = (Path(__file__).parent/"test_floor_024_systems.mjs").read_text(encoding="utf8")
    tiny = code[code.index("function createTinySkills"):]
    tiny = tiny[:tiny.index("\n}\n")+3]
    systems = (ROOT/"docs/demos/floor-024/systems.js").read_text(encoding="utf8")
    assert systems.count("skills:createSkillSystem") == 1
    with session() as page:
        page.route("**/floor-024/systems.js",lambda route: route.fulfill(status=200,content_type="text/javascript",
            body=systems.replace("skills:createSkillSystem","skills:createTinySkills")+tiny))
        ready(page,page.url)
        page.evaluate(YARD)
        page.wait_for_function("test24.fight.probe().drawn",timeout=LONG)
        dash, main = page.evaluate("test24.fight.probe().rules.kit.map(s => s.name)")
        for act in ("guard","burst"):
            expect(page.locator(f"[data-act={act}]")).to_be_hidden()
        cast(page,lambda: page.keyboard.press("e"),main)
        cast(page,lambda: page.keyboard.press("q"),dash)
        for key in "rt":
            page.keyboard.press(key)
            expect(page.locator("#heroMessage")).to_contain_text("沒有這個技能")
        page.keyboard.press("c")
        expect(page.locator("#book")).to_be_hidden()
        print("  another skill system by one line: two skills used, the other two refused",flush=True)


def run(session):
    missing(session)
    other_skills(session)
    with session() as page:
        there = page.evaluate("fetch('../../shared/aincrad-hud/hud.js').then(r => r.ok)") if (ROOT/"docs/shared/aincrad-hud").exists() else False
    if not there:
        print("  SKIPPED: docs/shared/aincrad-hud is not here yet",flush=True)
        return
    for width, height in ((844,390),(390,844)):
        shared(session,width,height)
