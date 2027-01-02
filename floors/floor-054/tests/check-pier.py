# MIT · ai_assisted: true · human_reviewed: true
"""Run the actual pier component on two fresh Chromium tabs, without a scene.
Uses Python Playwright and a local Chromium executable. No player save is touched.
"""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
from threading import Thread

from playwright.sync_api import sync_playwright

DOCS = Path(__file__).resolve().parents[3] / "docs"
BOOK = "laurel-054-creel-v1"
FIXTURE = """<!doctype html><meta charset="UTF-8"><link rel="icon" href="data:,">
<script type="importmap">{"imports":{"three":"../floor-041/three.module.min.js"}}</script>
<link rel="stylesheet" href="style.css"><div id="hud"></div>
<script type="module">
import {creel,cast} from './angling.js';
import {fishingPier} from './pier.js';
import {forecast} from './weather.js';
const c={season:'spring',hour:21,weather:'rain'};
window.bag=creel(false);
window.result=cast(c,54).autoComplete().outcome;
window.start=fishingPier(false,()=>c,54).bind(null,()=>{});
window.forecast=forecast;
</script>"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check(browser, origin):
    context = browser.new_context(viewport={"width": 1100, "height": 620}, service_workers="block")
    errors = []

    def route(request):
        url = request.request.url
        if not url.startswith(origin):
            errors.append(url)
            return request.abort()
        if url.endswith("test-pier.html"):
            return request.fulfill(body=FIXTURE, content_type="text/html")
        return request.continue_()

    context.route("**/*", route)
    url = origin + "demos/floor-054/test-pier.html"
    a, b = context.new_page(), context.new_page()
    for page in (a, b):
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        page.wait_for_function("!!window.bag")
    # Queue both pages behind the same real lock before releasing it.
    def race(expression):
        a.evaluate("""key=>{navigator.locks.request(key,()=>new Promise(resolve=>{
          window.unlock=resolve;
        }))}""", BOOK)
        a.wait_for_function("!!window.unlock")
        for page in (a, b):
            page.evaluate("()=>{window.request=navigator.locks.request('"+BOOK+"',{mode:'shared'},()=>"+expression+")}")
        a.wait_for_function("async()=> (await navigator.locks.query()).pending.length===2")
        a.evaluate("unlock(); delete window.unlock")
        results=[page.evaluate("window.request") for page in (a, b)]

        return results

    issued = race("bag.issue()")
    assert len(set(issued)) == 2
    for page, ticket in zip((a, b), issued):
        page.evaluate("ticket=>{window.ticket=ticket}", ticket)
    assert race("bag.land(ticket,result)") == [True, True]
    shared = a.evaluate("bag.issue()")
    for page in (a, b):
        page.evaluate("id=>{window.shared=id}", shared)
    assert sorted(race("bag.land(shared,result)")) == [False, True]
    assert a.evaluate("bag.balance()") == b.evaluate("bag.balance()") == 3
    print("PASS two concurrent issuances, 2 different casts paid, 1 shared cast paid exactly once")

    a.evaluate("""async()=>{for(let n=0;n<100;n++){
        if(!await bag.land(await bag.issue(),result))throw Error('lost new cast')
    }}""")
    b.reload()
    b.wait_for_function("!!window.bag")
    assert b.evaluate("id=>bag.land(id,result)", shared) is False
    data = json.loads(b.evaluate("key=>localStorage.getItem(key)", BOOK))
    assert len(data["recent"]) == 64 and not data["open"]
    assert data["skills"]["proficiency"]["fishing"] == 103
    assert sum(data["skills"]["inventory"].values()) == 103
    assert b.evaluate("bag.balance()") == 103
    print("PASS one cast replayed after 100 others and actual reload, ledger 103 items + XP")

    b.bring_to_front()
    b.evaluate("start()")
    rod = b.locator("#casting")
    assist = rod.locator("button").first
    b.wait_for_selector("#casting[data-phase=ready]")
    assert rod.get_attribute("data-school") == "pearl"
    b.keyboard.down("Space")
    b.wait_for_selector("#casting[data-phase=cast]")
    b.evaluate("window.dispatchEvent(new Event('blur'))")
    b.keyboard.up("Space")
    b.wait_for_selector("#casting[data-phase=ready]")
    b.keyboard.press("Space")
    b.wait_for_selector("#casting[data-phase=wait]")
    assert rod.get_attribute("data-school") == "pearl"
    b.keyboard.press("Escape")
    b.wait_for_function("key=>JSON.parse(localStorage.getItem(key)).open.length===0", arg=BOOK)
    assert b.evaluate("bag.total()") == 103
    b.evaluate("start()")
    b.keyboard.down("Space")
    b.wait_for_selector('#casting[data-phase=cast][data-school="pearl veil star gold"]')
    b.keyboard.up("Space")
    b.wait_for_selector("#casting[data-phase=wait]")
    assert float(rod.get_attribute("data-distance")) >= 12
    assert rod.get_attribute("data-school") == "pearl veil star gold"
    # Double activation during the same event loop turn must not pay twice.
    assist.evaluate("(button)=>{button.click();button.click()}")
    b.wait_for_function("bag.total()===104")
    b.keyboard.press("Escape")
    assert b.evaluate("document.querySelector('#hud').hidden") is False
    b.reload()
    b.wait_for_function("!!window.bag")
    assert b.evaluate("bag.total()") == 104
    print("PASS lost focus during charging, short cast, cancel, long cast, double assist, reload")

    # Verify the local cycle and the tower schedule separately at the same instant.
    record, tower = b.evaluate("""async()=>{
        const {composeSnapshot}=await import('/shared/almanac/compose.js');
        const t=Date.UTC(2027,1,9,8,10);
        const snapshot=composeSnapshot(t,54,{config:{mode:'tower'}});
        const local=[Date.UTC(2027,1,3,14,59,59,999),Date.UTC(2027,1,3,15),
            t,Date.UTC(2027,1,9,9,10),Date.UTC(2027,1,9,12,40)].map(ms=>forecast(ms));
        return [local,forecast(t,{almanac:{now:()=>snapshot}})];
    }""")
    assert [c["season"] for c in record] == ["winter","spring","spring","spring","spring"]
    assert [(c["kind"], c["weather"]) for c in record[2:]] == [
        ("overcast", "overcast"), ("rain", "rain"), ("clear", "clear")
    ]
    assert tower["kind"] == "storm" and tower["weather"] == "rain"
    print("PASS browser seasonal boundary, local cycle and tower storm", record[2:], tower)
    assert not errors, errors
    context.close()


if __name__ == "__main__":
    handler = partial(Quiet, directory=str(DOCS))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"))
        try:
            check(browser, f"http://127.0.0.1:{server.server_port}/")
        finally:
            browser.close()
            server.shutdown()
