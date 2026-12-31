"""Check N03 in the real S40 town modules with an isolated browser save."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import re
from threading import Thread

from playwright.sync_api import expect, sync_playwright


class QuietHandler(SimpleHTTPRequestHandler):
    fault = {"armed": False, "hits": 0}

    def log_message(self, *_args):
        pass

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self):
        if self.fault["armed"] and self.path.split("?", 1)[0].endswith("/floor-080/floor-080-greybox.glb"):
            self.fault["armed"] = False
            self.fault["hits"] += 1
            self.send_error(503, "Test: required geometry unavailable")
            return
        super().do_GET()


def wait_town(page, floor):
    page.wait_for_function(
        """floor => window.__shell?.current?.floor === floor &&
           window.__shell.current.scene === 'town' && window.__shell.owner === 'scene'""",
        arg=floor,
        timeout=110_000,
    )
    expect(page.locator(".shell-frame")).to_have_attribute(
        "src", re.compile(f"/demos/floor-{floor:03d}/index.html")
    )


def crystal_button(page, floor):
    page.evaluate("window.__shell.openMenu()")
    page.locator("[data-action=storage]").click()
    page.locator("[data-cat=consumable]").click()
    button = page.locator("[data-action=crystal-travel]").filter(has_text=f"{floor}F")
    expect(button).to_be_enabled()
    return button


def snapshot(page):
    return page.evaluate("""async () => {
        const { idbAdapter } = await import('/shared/aincrad-save/save.js');
        const db = idbAdapter({ name: 'aincrad-shell-trial' });
        try {
            const doc = JSON.parse(await db.read());
            return { stock: doc.inventory.crystals.teleport, resume: doc.progression.resume,
                     inventory: doc.inventory.items, equipped: doc.inventory.equipped,
                     keys: doc.key_items, revision: doc.save_meta.rev };
        } finally { (await db.open()).close(); }
    }""")


def verify_position(doc, floor, safe_point, quantity):
    assert doc["resume"] == {"floor": floor, "scene": "town", "safe_point": safe_point}, doc
    assert doc["stock"] == quantity, doc


def exercise(page, url, block_startup):
    page.goto(url + "&floor=10", wait_until="domcontentloaded")
    wait_town(page, 10)
    await_seed = """async () => {
        const { openSave, idbAdapter } = await import('/shared/aincrad-save/save.js');
        const adapter = idbAdapter({ name: 'aincrad-shell-trial' });
        try {
            for (const floor of [9, 79, 80]) {
                const save = openSave({ floor, adapter, legacy: null, channel: null });
                try {
                    const result = await save.patch(w => {
                        if (floor !== 80) return w.clearBoss();
                        w.addCrystals('teleport', 3);
                        w.addItem('item-f015-hemp-cleat-boots', 1, {
                            category: 'equipment', durability: 27, durability_max: 70, crafted_by: 'fixture',
                        });
                        w.equip('boots', 'item-f015-hemp-cleat-boots');
                        w.addKeyItem({ item_id: 'item-f029-third-crossing-banner', name_zh: '第三渡隊的旗' });
                    });
                    if (!result.ok) throw new Error(JSON.stringify(result));
                } finally { save.close(); }
            }
        } finally { (await adapter.open()).close(); }
    }"""
    page.evaluate(await_seed)
    assert page.evaluate("window.__shell.travel(80, 'town')")
    wait_town(page, 80)
    assert page.evaluate("window.__shell.travel(10, 'town')")
    wait_town(page, 10)
    original = snapshot(page)
    verify_position(original, 10, "town-gate", 3)
    print("Both real towns loaded; isolated save has three crystals", flush=True)

    # The real F080 loader reports failure when its required world model cannot load.
    block_startup["armed"] = True
    crystal_button(page, 80).click()
    page.wait_for_function("window.__shell.lastTravel?.status === 'mount-failed'", timeout=50_000)
    assert block_startup["hits"] == 1, block_startup
    wait_town(page, 10)
    assert snapshot(page) == original
    print("F10 → F80 failed to load: original resume, inventory and revision preserved", flush=True)

    crystal_button(page, 80).evaluate("(button) => { for (let i = 0; i < 10; i++) button.click(); }")
    wait_town(page, 80)
    outbound = snapshot(page)
    verify_position(outbound, 80, "gate", 2)
    print("10 clicks: F80 gate became current and only one crystal was used", flush=True)
    page.reload(wait_until="domcontentloaded")
    wait_town(page, 80)
    verify_position(snapshot(page), 80, "gate", 2)

    crystal_button(page, 10).click()
    wait_town(page, 10)
    inbound = snapshot(page)
    verify_position(inbound, 10, "town-gate", 1)
    for field in ("inventory", "equipped", "keys"):
        assert original[field] == inbound[field], field
    # A URL without a floor must resolve from the actual IndexedDB save.
    page.goto(url, wait_until="domcontentloaded")
    wait_town(page, 10)
    verify_position(snapshot(page), 10, "town-gate", 1)
    print("F80 → F10; refresh and save-only startup resumed at the expected town gates; legacy inventory survived", flush=True)


def main():
    docs = Path(__file__).resolve().parents[1] / "docs"
    if not (docs / "shared/items/catalog.json").is_file():
        raise SystemExit("Run python scripts/build_item_catalog.py --build first")
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=docs)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/shared/shell/?linkstart=0&tier=minimal"
        try:
            run_browser(url)
        finally:
            server.shutdown()


def run_browser(url):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader", "--mute-audio"])
        page = browser.new_page(viewport={"width": 800, "height": 560}, ignore_https_errors=True)
        page.route(re.compile(r"\.(mp3|wav|ogg|m4a|flac|opus|aac)(\?|$)", re.I), lambda route: route.abort())
        try:
            exercise(page, url, QuietHandler.fault)
        except Exception:
            print(page.evaluate("""({ current: window.__shell?.current, travel: window.__shell?.lastTravel,
                                       screen: document.querySelector('#shell-ui')?.innerText })"""), flush=True)
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    main()
