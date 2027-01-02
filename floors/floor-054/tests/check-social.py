"""F054 desktop outing. Uses only visible controls and renderer diagnostics.
MIT · ai_assisted: true · human_reviewed: true
"""
import argparse
import shutil
import struct
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


class Local(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def walk_through(page, url, output, slow_welcome):
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
    page.set_default_timeout(120000)
    press = page.keyboard.press

    def wait(condition):
        page.wait_for_function("""()=>{const d=JSON.parse(document.querySelector('#world')
            ?.dataset.metrics||'{}');return """ + condition + "}")

    def walk(key, condition):
        page.keyboard.down(key)
        try:
            wait(condition)
        finally:
            page.keyboard.up(key)

    def snap(name):
        wait("d.error===0")
        assert not errors, errors
        if output:
            page.screenshot(path=output / (name + ".jpg"), quality=95)
        print("PASS", name, flush=True)

    def job(name):
        page.locator('[data-job="' + name + '"]').click()

    def note(text):
        page.wait_for_function("s=>document.querySelector('#laurel-life output')?.textContent.includes(s)", arg=text)

    def back():
        press("Escape")
        page.wait_for_function("()=>!document.querySelector('dialog[open]') && document.activeElement.id==='world'")

    if slow_welcome:
        # Delay only the scenery checkpoint. The unmodified storage and
        # interaction logic must accept exactly one key press at the inn.
        def delay_checkpoint(route):
            source = route.fetch().text()
            marker = "async record(key, changes = {}) {"
            assert source.count(marker) == 1
            source = source.replace(marker, marker + """
              if (changes.welcomeSeen && !window.delayedParade) {
                window.delayedParade = true;
                await new Promise(resolve => {window.resumeParade = resolve});
              }""")
            route.fulfill(content_type="application/javascript", body=source)
        page.route("**/journey.js", delay_checkpoint)
    page.goto(url + "?diagnostics=1&quality=low")
    wait("d.frame>=4 && d.goal==='rain'")
    if slow_welcome:
        walk("w", "d.z<7.8")
        walk("d", "d.action==='inn'")
        wait("window.resumeParade && d.action==='inn'")
        press("f")
        page.evaluate("window.resumeParade()")
        wait("d.zone==='inn' && d.save?.welcomeSeen")
        page.reload()
        wait("d.zone==='inn' && d.save?.welcomeSeen && d.frame>3")
        snap("one-key-during-parade-save")
        return
    walk("w", "d.z<7.58")
    # Stop west of Shuo's collision box (x -2 ± 0.58) at any frame rate.
    walk("a", "d.x<=-2.62")
    press("g")
    wait("d.greeting>0 && d.greeting<1.6")
    snap("greet")
    press("b")
    job("pick:dusk")
    note("暮星蘭 × 2")
    snap("picked")
    back()
    walk("w", "d.z<=4.09")
    walk("a", "d.action==='shop'")
    press("f")
    wait("d.zone==='shop'")
    press("b")
    job("weave:dusk")
    note("花冠戴好了")
    back()
    page.reload()
    wait("d.zone==='shop' && d.crown==='dusk' && d.frame>=4 && d.col===0")
    snap("worn")
    walk("s", "d.action==='street'")
    press("f")
    wait("d.zone==='outside'")
    walk("d", "d.x>=-.5")
    walk("w", "d.action==='rain'")
    press("f")
    page.wait_for_selector("#dialog[open]")
    press("f")
    wait("d.mode==='idle' && d.guests>=4 && d.age>.7")
    press("v")
    page.locator('[data-party="partner-zhou"]').click()
    page.wait_for_selector(".gp-preview[data-ready]")
    page.wait_for_function("()=>!document.querySelector('.gp-flash') && document.querySelector('.gp-card img')?.naturalWidth>900")
    data = page.evaluate("JSON.parse(document.querySelector('#world').dataset.photo)")
    assert data["error"] == 0 and data["triangles"] < 1200000, data
    snap("crowned")
    with page.expect_download() as event:
        page.locator("[data-gp=save]").click()
    png = event.value.path().read_bytes()
    assert png[:8] == b"\x89PNG\r\n\x1a\n"
    assert struct.unpack(">II", png[16:24]) == (2400, 1350)
    if output:
        (output / "crowned.png").write_bytes(png)
    page.locator(".starfin-keep").click()
    page.wait_for_function("()=>document.querySelector('.starfin-keep')?.textContent.includes('已收入')")
    back()
    page.locator("#rain").click()
    wait("d.mode==='rain' && d.music?.playing")
    snap("dance")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mesa", action="store_true")
    parser.add_argument("--shots", type=Path)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--offline", type=Path)
    mode.add_argument("--slow-welcome", action="store_true", help="Hold the parade save across a single F at the inn")
    args = parser.parse_args()
    if args.shots:
        args.shots.mkdir(exist_ok=True, parents=True)
    docs = Path(__file__).resolve().parents[3] / "docs"
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Local, directory=str(docs))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        gpu = (["--ignore-gpu-blocklist", "--ozone-platform=headless", "--use-gl=angle", "--use-angle=gl-egl"]
               if args.mesa else ["--use-angle=swiftshader"])
        browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=gpu + ["--enable-unsafe-swiftshader"])
        try:
            page = browser.new_page(viewport={"width": 1200, "height": 675})
            url = f"http://127.0.0.1:{server.server_port}/demos/floor-054/"
            if args.offline:
                data = args.offline.read_bytes()
                page.context.set_offline(True)
                page.route("**/*", lambda r: r.fulfill(content_type="text/html; charset=utf-8", body=data)
                           if r.request.is_navigation_request() and r.request.url.partition("?")[0] == url else r.abort())
            walk_through(page, url, args.shots, args.slow_welcome)
        except Exception:
            print(page.locator("body").inner_text()[:800], page.locator("#world").get_attribute("data-metrics"))
            if args.shots:
                page.screenshot(path=args.shots / "failure.jpg")
            raise
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    main()
