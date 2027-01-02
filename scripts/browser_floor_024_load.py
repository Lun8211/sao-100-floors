"""Downloads that fail, hang or crawl: what is needed is asked for again, what is not never stops the game, and nothing is asked for endlessly."""
import os
import re
from pathlib import Path

READY = "!!window.test24 && document.querySelector('output').textContent.includes('WASD')"
ASKED = "() => document.querySelector('#loadAsk').open && !document.querySelector('#loadAsk [data-load=again]').hidden"
PANEL = "(() => { const d = document.querySelector('#loadAsk'), b = n => d.querySelector(`[data-load=${n}]`); return {open:d.open, title:d.querySelector('h2').textContent, text:d.querySelector('p').textContent, again:!b('again').hidden, back:!b('back').hidden, high:Math.min(...[b('again'),b('back')].filter(x => !x.hidden).map(x => x.offsetHeight)), focus:document.activeElement?.dataset?.load ?? ''}; })()"
# The whole record but its time stamp: putting the hero on writes the same record again, as it always has.
SAVE = r"""JSON.stringify(Object.entries(localStorage).sort()).replace(/savedAt[^,]*,/g, "")"""
AGAIN = "#loadAsk [data-load=again]"
# Files the game must be able to start without.
SPARE = ["winter_", "xmas_", "crowd_", "folk_", "npc_gate_guard", "prop_guild", "bridge-knot", "fish-basket", "tree.glb", "willow.glb", "_shade", "_far.glb", "causeway-stone", "npc_qianxu", "bsc5.bin", "/sfx/"]
OUT = os.environ.get("F024_LOAD_SHOTS")


class Net:
    """Counts what a page asks for. Whatever holds a part in `stop` is refused, in `hold` never answered."""

    def __init__(self, context):
        self.asked, self.stop, self.hold, self.held, self.errors = {}, [], [], [], []
        self.page = context.new_page()
        self.page.on("pageerror", lambda e: self.errors.append(str(e)))
        self.page.route("**/*", self.answer)
        self.page.route("**/floor-024/main.js", __import__("browser_floor_024").instrument)

    def answer(self, route):
        name = route.request.url.split("?")[0].split("/demos/")[-1]
        self.asked[name] = self.asked.get(name, 0) + 1
        if any(part in name for part in self.stop):
            route.abort()
        elif any(part in name for part in self.hold):
            self.held.append(route)
        else:
            route.continue_()

    def of(self, *parts):
        return {name: n for name, n in self.asked.items() if any(part in name for part in parts)}


def shot(page, name, tag):
    if OUT:
        page.screenshot(path=str(Path(OUT) / f"{name}-{tag}.png"))


def needed(context, url, tag):
    """A map file, then a hero and the props with him, then the town that hangs: a question each time, only the missing ones again."""
    net = Net(context)
    page = net.page
    page.goto(url)
    page.wait_for_function(READY, timeout=90000)
    page.evaluate("test24.wallet.add(777)")
    page.wait_for_timeout(500)
    col = page.evaluate("test24.wallet.col")
    page.goto("about:blank")
    page.goto(url.split("/demos/")[0] + "/demos/floor-024/minigame-flag.js")  # same origin, no game
    saved = page.evaluate(SAVE)
    assert "floor-024" in saved and col >= 777, (col, saved[:300])
    net.asked = {}
    net.stop = ["world/shapes.json", "hero_kirito", "024/props"]
    net.hold = ["town.glb"]
    page.goto(url)
    page.wait_for_function(ASKED, timeout=60000)
    said = page.evaluate(PANEL)
    assert said["text"].startswith("有 1 個檔案沒有下載完") and "遊戲進度不受影響" in said["text"], said
    assert said["high"] >= 44 and said["focus"] == "again" and not said["back"], said
    for _ in range(3):
        page.keyboard.press("Escape")
    page.wait_for_timeout(300)
    assert page.evaluate(PANEL)["open"], "Escape must not leave the player with nothing"
    assert net.of("shapes.json") == {"floor-024/world/shapes.json": 2} and page.evaluate(SAVE) == saved
    page.locator(AGAIN).click()  # still gone: the same question again
    page.wait_for_function("!document.querySelector('#loadAsk').open", timeout=5000)
    page.wait_for_function(ASKED, timeout=15000)
    assert list(net.of("shapes.json").values()) == [4] and list(net.of("world/data.json").values()) == [1], net.of("world/")
    net.stop.pop(0)
    page.locator(AGAIN).click()
    page.wait_for_function(f"({ASKED})() && document.querySelector('#loadAsk p').textContent.startsWith('有 2 個')", timeout=60000)
    body = net.of("hero_kirito", "024/props")
    assert all(n == 2 for name, n in body.items() if "_shade" not in name), body
    shot(page, "load-needed", tag)
    before = dict(net.asked)
    net.stop = []
    page.locator(AGAIN).click()
    # The town hangs twice twenty seconds and then ends in the same question.
    page.wait_for_function("document.querySelector('output').textContent.includes('網路比較慢')", timeout=60000)
    page.wait_for_function(ASKED, timeout=60000)
    now = page.evaluate(SAVE)
    assert len(net.held) == 2 and not page.evaluate(READY), len(net.held)
    assert now == saved, f"the save changed while loading:\n{saved}\n{now}"
    net.hold = []
    page.locator(AGAIN).click()
    page.wait_for_function(READY, timeout=90000)
    twice = {name for name, n in net.asked.items() if name in before and n != before[name]}
    assert all("hero_kirito" in name or "024/props" in name for name in twice), twice
    assert page.evaluate("test24.wallet.col") == col, "the purse is another"
    assert not page.evaluate("document.querySelector('#loadAsk').open") and not net.errors, net.errors[:3]
    page.close()


def spare(context, url, tag):
    """Without any decoration, townspeople, stars or sounds the game starts, says one line about it and does not keep asking."""
    net = Net(context)
    page = net.page
    net.stop = SPARE
    page.goto(url)
    page.wait_for_function(READY, timeout=90000)
    assert not page.evaluate("document.querySelector('#loadAsk').open")
    page.wait_for_function("document.querySelector('#summary').parentElement.textContent.includes('有些佈置沒有下載完')", timeout=5000)
    assert page.evaluate("document.querySelector('output').dataset.ready"), "a phone keeps the lines for the keyboard on the screen"
    page.wait_for_timeout(1500)
    shot(page, "load-spare", tag)
    before = dict(net.asked)
    page.wait_for_timeout(8000)
    many = {name: n - before.get(name, 0) for name, n in net.asked.items() if n - before.get(name, 0) > 2}
    assert not many, f"asked again and again: {many}"
    crowd = net.of("crowd_")
    assert crowd and max(crowd.values()) == 1, crowd
    assert page.evaluate("test24.winterScene.missing && !test24.solids.includes(test24.mastBlock)"), "an unseen mast must not stand in the way"
    net.stop = []
    page.wait_for_function("test24.townLife.meshes.size > 0", timeout=45000)  # they come by themselves
    assert max(net.of("crowd_").values()) == 2, net.of("crowd_")
    assert not net.errors, net.errors[:3]
    page.close()


def places(context, url, tag):
    """Grounds with a file of their own: asked for twice and then left alone, with a word and a way back for whoever stands there."""
    net = Net(context)
    page = net.page
    page.goto(url)
    page.wait_for_function(READY, timeout=90000)
    net.stop = ["chamber.glb", "chamber_far.glb", "sunken.glb", "sunken_low.glb", "reed.glb", "isle.glb", "isle_low.glb", "mist.glb", "mist_low.glb"]
    for name, place, files in (("閘室", None, ["chamber"]), ("沉沒舊城", "sunken-town", ["sunken"]), ("蘆葦淺灘", "reed-shore", ["reed.glb"]), ("霧隱群島", "mist-isles", ["mist.glb", "mist_low"])):
        page.evaluate("id => { const p = id ? test24.travel.place(id) : {arrive:[0,2963],level:6.8}; test24.teleport(p.arrive[0],-p.arrive[1],p.level ?? .8); }", place)
        page.wait_for_function(ASKED, timeout=30000)
        said = page.evaluate(PANEL)
        assert name in said["title"] and "沒有下載完" in said["text"] and said["back"] and said["high"] >= 44, said
        shot(page, "load-place-" + files[0].split(".")[0], tag)
        asked = net.of(*files)
        page.wait_for_timeout(5000)
        assert net.of(*files) == asked and max(asked.values()) <= 4, (asked, net.of(*files))
        stood = page.evaluate("test24.player.toArray()")
        page.keyboard.down("w")
        page.wait_for_timeout(400)
        page.keyboard.up("w")
        assert page.evaluate("test24.player.toArray()") == stood, "the player walks on behind the question"
        page.keyboard.press("m")
        assert not page.evaluate("document.querySelector('[id*=map] .open, dialog[open]:not(#loadAsk)')"), "the map opens behind the question"
        page.locator("#loadAsk [data-load=back]").click()
        page.wait_for_function("!document.querySelector('#loadAsk').open && !test24.travel.moving && Math.hypot(test24.player.x,test24.player.z) < 30", timeout=15000)
    # A trip there says why it does not go, and the map stays usable.
    page.evaluate("test24.travel.board('sunken-town')")
    page.wait_for_function("test24.travel.view().notice.includes('沒有下載完')", timeout=20000)
    assert page.evaluate("Math.hypot(test24.player.x,test24.player.z) < 30")
    # The duel isle has its ground without the file, so nobody is stopped there.
    for place in ("duel-island",):
        page.evaluate("id => { const p = test24.travel.place(id); test24.teleport(p.arrive[0],-p.arrive[1],p.level ?? .8); }", place)
        page.wait_for_timeout(4000)
        assert not page.evaluate("document.querySelector('#loadAsk').open"), place
        shot(page, "load-" + place, tag)
        count = dict(net.asked)
        page.wait_for_timeout(3000)
        assert not {n for n in net.of("isle.glb", "isle_low") if net.asked[n] != count.get(n)}, "asked again and again"
    # The net is back: one click and the game goes on where the player stands.
    page.evaluate("([x,z,y]) => test24.teleport(x,z,y)", [0, -2963, 6.8])
    page.wait_for_function(ASKED, timeout=30000)
    net.stop = []
    page.locator(AGAIN).click()
    page.wait_for_function("!document.querySelector('#loadAsk').open", timeout=30000)
    page.wait_for_timeout(1500)
    shot(page, "load-place-back", tag)
    assert not page.evaluate("document.querySelector('#loadAsk').open") and page.evaluate("Math.abs(test24.player.z+2963) < 5")
    assert not net.errors, net.errors[:3]
    page.close()


def crawl(context, url, tag):
    """A line of 200 kB/s is slow and no fault: the size only grows, nobody is asked and nothing is given up."""
    net = Net(context)
    page = net.page
    cdp = context.new_cdp_session(page)
    cdp.send("Network.enable")
    cdp.send("Network.emulateNetworkConditions", {"offline": False, "latency": 150, "downloadThroughput": 200_000, "uploadThroughput": 200_000})
    page.goto(url, wait_until="commit")
    seen = [0]
    for _ in range(2400):
        text = page.evaluate("document.querySelector('output')?.textContent ?? ''")
        if "WASD" in text:
            break
        assert not page.evaluate("document.querySelector('#loadAsk')?.open"), page.evaluate(PANEL)
        found = re.search(r"已收到 (\d+) MB", text)
        if found and int(found[1]) != seen[-1]:
            assert int(found[1]) > seen[-1], (seen, text)
            seen.append(int(found[1]))
            if len(seen) == 8:
                shot(page, "load-slow", tag)
        page.wait_for_timeout(150)
    again = {name: n for name, n in net.asked.items() if n > 1 and name.endswith((".glb", ".json", ".bin"))}
    assert "WASD" in text and len(seen) > 8 and not again and "佈置" not in text, (text, seen, again)
    assert not net.errors, net.errors[:3]
    page.close()
    return f"{seen[-1]} MB"


def script(context, url, tag):
    """A script that does not arrive: the same window, and its button opens the page anew."""
    net = Net(context)
    page = net.page
    for part in ("floor-024/water.js", "steady-load.js", "login-gate.js"):
        net.stop = [part]
        page.goto(url)
        page.wait_for_function(ASKED, timeout=30000)
        said = page.evaluate(PANEL)
        assert said["title"] == "第 24 層沒有載入完成" and "再試一次" in said["text"] and not said["back"] and said["high"] >= 44, said
    shot(page, "load-script", tag)
    net.stop = []
    with page.expect_navigation():
        page.locator(AGAIN).click()
    page.wait_for_function(READY, timeout=90000)
    page.close()


def run(session):
    only, names = os.environ.get("F024_LOAD_ONLY", "").split(), {"needed", "spare", "places", "crawl", "script"}
    for tag, options in (("laptop", {}), ("phone", dict(viewport=dict(width=390, height=844), has_touch=True, is_mobile=True))):
        for check in (needed, spare, places, crawl, script):
            if only and not (tag in only or not {'laptop', 'phone'} & set(only)) or set(only) & names and check.__name__ not in only:
                continue
            with session(**options) as page:
                more = check(page.context, page.url.split("?")[0], tag)
            print("load", tag, check.__name__, "ok", more or "", flush=True)
