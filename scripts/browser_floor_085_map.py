"""第 85 層全層地圖：四種畫面大小下縮放、拖動、雙指、地名不重疊、關閉鈕、傳送與鍵盤，用真的滑鼠與觸控操作。

python3 scripts/browser_floor_085_map.py [--shots DIR] [--only 844x390]
"""
import argparse, sys
from functools import partial
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from browser_floor_085 import Handler, Server, wait_ready  # noqa: E402

SIZES = [(1440, 900), (844, 390), (390, 844), (360, 640)]
STATE = """() => { const m = __f085.hud.map, c = m.parts.canvas, r = c.getBoundingClientRect(), box = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
  const [x, y, span] = c.dataset.view.split(' ').map(Number), k = r.width / span, s = __f085.state;
  return { open: m.isOpen, x, y, span, page: visualViewport.scale, canvas: box(c), hero: [r.width / 2 + (s.x - x) * k, r.height / 2 - (s.y - y) * k], labels: m.labels, marks: m.marks, screen: [innerWidth, innerHeight],
    tools: Object.values(m.parts.buttons).filter((b) => !b.hidden).map((b) => box(b).map((v, i) => v - (i % 2 ? r.top : r.left))), line: m.parts.goal.textContent, focus: document.activeElement?.id || document.activeElement?.dataset?.node || '' }; }"""
WHOLE = """(sel) => { const e = document.querySelector(sel), r = e.getBoundingClientRect(), points = [[.5, .5], [.1, .15], [.9, .15], [.1, .85], [.9, .85]];
  return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && Math.min(r.width, r.height) >= 44 && points.every(([u, v]) => { const h = document.elementFromPoint(r.left + r.width * u, r.top + r.height * v); return h === e || e.contains(h); }); }"""


def apart(s, where):
    """地名都在畫面內，互不重疊，也不壓到按鈕"""
    names, w, h = s["labels"], s["canvas"][2] - s["canvas"][0], s["canvas"][3] - s["canvas"][1]
    hit = lambda a, b: a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]
    boxes = [(n["text"], (n["x0"], n["y0"], n["x1"], n["y1"])) for n in names]
    for i, (t, a) in enumerate(boxes):
        assert a[0] >= 0 and a[1] >= 0 and a[2] <= w + .5 and a[3] <= h + .5, f"{where}: {t} runs out of the map {a}"
        for u, b in boxes[i + 1:]:
            assert not hit(a, b), f"{where}: {t} lies on {u}"
        for b in s["tools"]:
            assert not hit(a, b), f"{where}: {t} lies under a button"
    return [t for t, _ in boxes]


def touch(cdp, kind, points):
    cdp.send("Input.dispatchTouchEvent", {"type": kind, "touchPoints": [{"x": x, "y": y, "id": i} for i, (x, y) in enumerate(points)]})


def check(b, base, w, h, shots):
    phone, name = w != 1440, f"{w}x{h}"
    page = b.new_context(viewport={"width": w, "height": h}, has_touch=phone, is_mobile=phone, device_scale_factor=2 if phone else 1).new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(base + "?nologin&all&node=maze" + ("&quality=phone" if phone else ""))
    wait_ready(page)
    page.wait_for_timeout(1000)
    state = lambda: (page.wait_for_timeout(350), page.evaluate(STATE))[1]
    snap = lambda tag: shots and page.screenshot(path=str(shots / f"map-{name}-{tag}.jpg"), type="jpeg", quality=88)
    page.keyboard.press("KeyM") if not phone else page.locator("#minimapCanvas").tap()
    s = state()
    cx, cy = (s["canvas"][0] + s["canvas"][2]) / 2, (s["canvas"][1] + s["canvas"][3]) / 2
    cw, ch = s["canvas"][2] - s["canvas"][0], s["canvas"][3] - s["canvas"][1]
    assert s["open"] and abs(s["hero"][0] - cw / 2) < 2 and abs(s["hero"][1] - ch / 2) < 2, f"{name}: hero not in the middle {s['hero']}"
    assert " m　" in s["line"] or "km　" in s["line"], f"{name}: no distance to the goal: {s['line']}"
    assert any(t.startswith("目標") for t in apart(s, name)), f"{name}: goal not named"
    assert page.evaluate(WHOLE, "#closemap"), f"{name}: close button cut off or covered"
    snap("near")
    # 按鈕縮放：正中的點不動
    page.click(".fm-tools [aria-label=放大]")
    a = state()
    assert abs(s["span"] / a["span"] - 1.6) < .02 and abs(a["x"] - s["x"]) < 1, f"{name}: ＋ {s['span']} → {a['span']}"
    # 拖動：地圖跟著手指
    if phone:
        cdp = page.context.new_cdp_session(page)
        touch(cdp, "touchStart", [(cx, cy)])
        for i in range(1, 6):
            touch(cdp, "touchMove", [(cx + 12 * i, cy + 8 * i)])
        touch(cdp, "touchEnd", [])
    else:
        page.mouse.move(cx, cy); page.mouse.down(); page.mouse.move(cx + 60, cy + 40, steps=5); page.mouse.up()
    d = state()
    k = cw / a["span"]
    assert abs((a["x"] - d["x"]) * k - 60) < 16 and abs((d["y"] - a["y"]) * k - 40) < 16, f"{name}: drag {[(a['x'] - d['x']) * k, (d['y'] - a['y']) * k]}"
    apart(d, name + " dragged")
    # 雙指與滾輪：地圖縮放，網頁不縮放
    if phone:
        touch(cdp, "touchStart", [(cx - 80, cy), (cx + 80, cy)])
        for i in range(1, 7):
            touch(cdp, "touchMove", [(cx - 80 + 9 * i, cy), (cx + 80 - 9 * i, cy)])
        touch(cdp, "touchEnd", [])
        e = state()
        assert 2 < e["span"] / d["span"] < 4, f"{name}: pinch {d['span']} → {e['span']}"
        for where in (".fm-canvas", ".fm-head h2", ".fm-goal"):  # 連點兩下也不放大網頁
            for _ in range(2):
                page.locator(where).tap()
        assert state()["open"], f"{name}: a double tap closed the map"
    else:
        page.mouse.wheel(0, 500)
        e = state()
        assert e["span"] > d["span"] * 1.5, f"{name}: wheel {d['span']} → {e['span']}"
        page.keyboard.down("Control"); page.mouse.wheel(0, -60); page.keyboard.up("Control")
        assert state()["span"] < e["span"], f"{name}: ctrl + wheel does not zoom the map"
    assert page.evaluate("visualViewport.scale") == s["page"] == 1, f"{name}: the page itself was zoomed"
    # 全層：看得到九個節點；一路放大，每一級的地名都不重疊
    page.click(".fm-tools [aria-label=看整層]")
    f = state()
    assert len(f["marks"]) == 9, f"{name}: whole floor shows {len(f['marks'])} nodes"
    names = apart(f, name + " whole")
    assert len(names) == 10, f"{name}: only {names} are named on the whole floor"
    snap("whole")
    for i in range(10):
        page.click(".fm-tools [aria-label=放大]")
        apart(state(), f"{name} step {i}")
    near = state()["span"]
    page.click(".fm-tools [aria-label=放大]")
    assert abs(state()["span"] - near) < 1 and abs(near - 110) < 1, f"{name}: nearest zoom {near}"
    page.click(".fm-tools [aria-label=看目標]")
    assert any(t.startswith("目標") for t in apart(state(), name + " goal")), f"{name}: goal not in sight"
    snap("goal")
    # 點節點只會選起來；按清單上的名字才傳送
    page.click(".fm-tools [aria-label=看整層]")
    f = state()
    lake = next(m for m in f["marks"] if m["id"] == "lake")
    before = page.evaluate("[__f085.state.x, __f085.state.y]")
    at = (f["canvas"][0] + lake["x"], f["canvas"][1] + lake["y"])
    page.touchscreen.tap(*at) if phone else page.mouse.click(*at)
    s = state()
    assert s["open"] and s["focus"] == "lake" and page.evaluate("[__f085.state.x, __f085.state.y]") == before, f"{name}: tap on a node {s['focus']}"
    # 鍵盤：Tab 留在地圖裡，方向鍵拖動，主角不換人、不動
    if not phone:
        hero = page.evaluate("__f085.hero?.id")
        for _ in range(25):
            page.keyboard.press("Tab")
            assert page.evaluate("document.querySelector('#mapview').contains(document.activeElement)"), "Tab left the map"
        page.keyboard.press("ArrowRight")
        assert state()["x"] > s["x"] and page.evaluate("__f085.hero?.id") == hero, "arrow key or Tab reached the game"
        page.keyboard.press("Escape")
        assert not page.evaluate("__f085.hud.open"), "Escape does not close"
        page.keyboard.press("KeyM")
    # 沒走到過的節點：名字不外洩、不能按
    page.evaluate("__f085.hud.discovered.delete('hall'); __f085.hud.map.refresh()")
    assert page.locator('#travel [data-node=hall]').is_disabled() and page.locator('#travel [data-node=hall]').inner_text().endswith("尚未發現"), f"{name}: unknown node can be used"
    page.click(".fm-tools [aria-label=看整層]")
    assert "Boss 房" not in apart(state(), name), f"{name}: unknown node named"
    if phone:  # 轉向：正中的點不變，關閉鈕仍完整
        page.click(".fm-tools [aria-label=我的位置]")
        s = state()
        page.set_viewport_size({"width": h, "height": w})
        page.wait_for_timeout(500)
        t = state()
        assert abs(t["x"] - s["x"]) + abs(t["y"] - s["y"]) < 1 and page.evaluate(WHOLE, "#closemap"), f"{name}: turned"
        apart(t, name + " turned")
        page.set_viewport_size({"width": w, "height": h})
        page.wait_for_timeout(500)
    page.locator("#travel [data-node=passage]").click()
    page.wait_for_timeout(300)
    assert page.evaluate("!__f085.hud.open && Math.hypot(__f085.state.x - 100, __f085.state.y - 1120) < 20"), f"{name}: travel from the map"
    page.evaluate("__f085.hud.toggleMap(true)")
    page.wait_for_timeout(200)
    page.locator("#closemap").tap() if phone else page.locator("#closemap").click()
    assert not page.evaluate("__f085.hud.open"), f"{name}: close button"
    assert not errors, errors
    print(f"{name} ok; {len(names)} names on the whole floor", flush=True)
    page.context.close()


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--shots", type=Path)
    ap.add_argument("--only", action="append")
    ap.add_argument("--channel", default="msedge")
    args = ap.parse_args()
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    with Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "docs"))) as srv, sync_playwright() as pw:
        Thread(target=srv.serve_forever, daemon=True).start()
        b = pw.chromium.launch(channel=args.channel, args=["--use-angle=d3d11", "--enable-gpu"] if sys.platform == "win32" else [])
        for w, h in SIZES:
            if not args.only or f"{w}x{h}" in args.only:
                check(b, f"http://127.0.0.1:{srv.server_port}/demos/floor-085/", w, h, args.shots)
        b.close()
        srv.shutdown()


if __name__ == "__main__":
    main()
