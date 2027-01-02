"""A trip never shows a place before its ground is there, also when the ground is ready long before the monsters of the place are: once it was let go
again while the player still stood in the square, and he arrived over open water."""
STONES = {"reed-shore": "Reed shore", "sunken-town": "Sunken town", "bellback-arena": "Chamber water"}
WATCH = """name => {
  const from = test24.player.clone(), there = () => { let on = false; test24.scene.traverse(o => { on ||= o.name === name; }); return on; };
  window.trip = {there,frames:[]};
  (function look() {
    if (test24.player.distanceTo(from) > 50) trip.frames.push(there());
    if (trip.frames.length < 60) requestAnimationFrame(look);
  })();
}"""


def run(session):
    for stone, name in STONES.items():
        with session() as page:
            held = []
            page.route("**/*-group.js", lambda route: held.append(route))
            page.goto(page.url + "?travel=all")
            page.wait_for_function("window.test24 && document.querySelector('output').textContent.includes('WASD')", timeout=90000)
            page.evaluate(WATCH,name)
            assert page.evaluate("id => test24.travel.request(id)",stone) == ""
            page.wait_for_function("trip.there()",timeout=9000)
            page.wait_for_timeout(500)
            early = page.evaluate("[trip.there(),trip.frames.length,test24.travel.view().dark]")
            assert held and early == [True,0,1], (stone,len(held),early)
            for route in held:
                route.continue_()
            page.unroute("**/*-group.js")
            page.wait_for_function("trip.frames.length === 60",timeout=20000)
            assert page.evaluate("trip.frames.every(Boolean)"), (stone,"arrived without its ground")
    print(f"  {', '.join(STONES)}: the ground waits for the player",flush=True)
