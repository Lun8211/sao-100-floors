# MIT · ai_assisted: true · human_reviewed: true
"""F054 整合回歸：T2 鄰店攤亭、T3 北門、F1 花徑、Q3 交班桌接進原入口之後，
入口、兩店出入、兩種長衣結局與整條主線是否仍走得通。Requires Playwright and Chromium, not used in production.

主線與各變化路線沿用 check-demo.py 的 play()：那是既有的真實鍵鼠走法，本檔在整合後的樹上
用全新隔離的瀏覽器逐條重新實跑，並加上接線的靜態核對與舊檔重讀。沒有傳送、補血或改旗標。

    python check-054-integrated.py                    # 全部，SwiftShader
    python check-054-integrated.py --gpu              # 本機有顯卡時（ANGLE D3D11）
    python check-054-integrated.py --only wiring main shared split
    python check-054-integrated.py --gpu --old-docs <基準版 docs 目錄> --only old-save
"""
import argparse
import importlib.util
import re
import shutil
import sys
import tempfile
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

HERE = Path(__file__).resolve().parent
DOCS = HERE.parents[2] / "docs"
FLOOR = "demos/floor-054"

# 模組、被接進的入口檔、import 的名稱、呼叫式。每一項都只能出現一次。
WIRING = [
    ("market-fronts.js", "outside.js", ("marketFront", "stallDisplay"), (r"\bmarketFront\(\{", r"\bstallDisplay\(\{")),
    ("north-gate.js", "outside.js", ("northGateDetails",), (r"\bnorthGateDetails\(\{",)),
    ("cliff-signs.js", "outside.js", ("cliffSigns","vergeRoot"), (r"\bcliffSigns\(\{",r"\[x,z\]=vergeRoot\(",r"\[u,v\]=vergeRoot\(")),
    ("counter-tickets.js", "venues.js", ("counterTickets",), (r"\bcounterTickets\(group,",)),
]
# 名稱 → (branch, coat_timing, route, check-demo 的旗標)
ROUTES = {
    "shops": ("none", "after", "raid", ("shops_only",)),          # 兩店出入口與旅店
    "main": ("none", "after", "raid", ()),                         # 花冠鋪 → 首舞 → 演練 → 花冠門 → 迴廊 → 阿斯特 → 回城 → 重讀
    "shared": ("shared", "before", "raid", ()),                    # 長衣輪穿結局
    "split": ("split", "after", "teach", ()),                      # 長衣短披肩結局，對調舞伴與前衛的另一條路線
    "cross-relay": ("none", "after", "raid", ("cross", "relay")),  # 離席重入、手輪與協作近路
    "bait": ("none", "after", "raid", ("bait",)),                  # 引鉤
    "encore": ("none", "after", "raid", ("encore",)),              # 第二支舞與原舞重看
    "teach": ("none", "after", "teach", ()),                       # 對調：主角領舞、小雨前衛
    "stairs": ("none", "after", "raid", ("stairs",)),
    "lake": ("none", "after", "raid", ("lake_only",)),
    "parade": ("none", "after", "raid", ("parade",)),
}
FLAGS = ("shops_only", "parade", "lake_only", "cross", "relay", "stairs", "encore", "bait", "vista", "compact")
SOFT = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
HARD = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]
STATE = "JSON.parse(document.querySelector('#world').dataset.metrics||'{}')"
RENDERER = """()=>{const c=document.createElement('canvas'),g=c.getContext('webgl2')||c.getContext('webgl');if(!g)return 'no webgl';
const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER)}"""


def require_gpu(page):
    """--gpu 時的自動檢查：實際的 WebGL Renderer 若是軟體算圖就立刻停，不默默用 CPU 跑完。"""
    name = page.evaluate(RENDERER)
    print("WebGL Renderer =", name, flush=True)
    if re.search(r"swiftshader|llvmpipe|basic render|software|no webgl", name, re.I):
        sys.exit("STOP --gpu 要求硬體算圖，但實際的 WebGL Renderer 是「" + name + "」。請先查顯卡與瀏覽器啟動參數；要軟體算圖就不要加 --gpu。")
    return name


class Server(ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = True
    docs = DOCS


class Handler(SimpleHTTPRequestHandler):
    # Reuse the browser connection pool for the module graph on every reload.
    protocol_version = "HTTP/1.1"
    timeout = 15

    def translate_path(self, path):
        # Old-save switches trees on the same origin. Resolve the root per request,
        # even when the client reuses a connection opened against the old tree.
        self.directory = str(self.server.docs)
        return super().translate_path(path)

    def end_headers(self):
        # 舊檔重讀會在同一個來源先後供應兩版程式，不能讓瀏覽器拿快取的舊模組。
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass


def wiring(docs):
    """靜態核對：每個新模組只被 import 一次、呼叫一次，檔案存在，而且不碰存檔。"""
    floor = docs / FLOOR
    for module, entry, names, calls in WIRING:
        assert (floor / module).is_file(), f"{module} 不存在，{entry} 的 import 會失效"
        source = (floor / entry).read_text(encoding="utf-8")
        line = "import {" + ",".join(names) + "} from './" + module + "';"
        assert source.count(line) == 1, f"{entry} 應該恰好有一行 {line}"
        assert source.count("'./" + module + "'") == 1, f"{entry} 重複引用 {module}"
        for call in calls:
            assert len(re.findall(call, source)) == 1, f"{entry} 裡 {call} 應該恰好呼叫一次"
        body = (floor / module).read_text(encoding="utf-8")
        for word in ("localStorage", "sessionStorage", "indexedDB", "fetch(", "XMLHttpRequest", "journey.js", "creel-store.js", "album.js"):
            assert word not in body, f"{module} 不該出現 {word}：接進來的造景模組只讀不寫"
        assert "human_reviewed: true" in body[:400], f"{module} 檔頭應與本次作者審校確認一致（human_reviewed: true）"
    # 兩種長衣結局與互斥規則仍由 journey.js 決定；接線沒有另寫一份。
    journey = (floor / "journey.js").read_text(encoding="utf-8")
    for flag in ("shared", "split", "receipt"):
        assert re.search(r"\b" + flag + r"\b", journey), f"journey.js 少了 {flag}"
    print("PASS wiring", len(WIRING), "modules imported once, called once, read-only", flush=True)


def load_play():
    spec = importlib.util.spec_from_file_location("check_demo", HERE / "check-demo.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.play


def options(flags):
    return argparse.Namespace(**{k: k in flags for k in FLAGS})


def describe(page):
    try:
        d = page.evaluate(STATE)
        return {k: d.get(k) for k in ("zone", "x", "z", "goal", "side", "action", "hp", "col", "clear", "route", "boss", "calls", "triangles", "error")}
    except Exception as exc:  # 頁面已關或還沒有診斷資料
        return repr(exc)[:120]


def run_route(pw, play, origin, name, gpu, shots):
    branch, timing, route, flags = ROUTES[name]
    out = None
    if shots:
        out = shots / name
        out.mkdir(parents=True, exist_ok=True)
    browser = pw.chromium.launch(executable_path=shutil.which("chromium"), args=HARD if gpu else SOFT)
    try:
        page = browser.new_page(viewport={"width": 865, "height": 495})
        if gpu:
            require_gpu(page)
        try:
            play(page, origin, branch, out, route, False, None, timing, options(flags))
        except Exception:
            print("LAST", name, describe(page), flush=True)
            if out:
                page.screenshot(path=out / "failure.jpg")
            raise
    finally:
        browser.close()


def old_save(pw, play, origin, old_docs, gpu, shots):
    """用基準版打完主線留下的存檔，換成現在的程式重開同一個瀏覽器資料夾。"""
    profile = Path(tempfile.mkdtemp(prefix="f054-old-save-"))
    keys = ("clear", "col", "route", "coat", "equipped", "hp")
    args = HARD if gpu else SOFT
    try:
        Server.docs = old_docs
        context = pw.chromium.launch_persistent_context(str(profile), executable_path=shutil.which("chromium"), args=args,
                                                        viewport={"width": 865, "height": 495})
        try:
            page = context.pages[0] if context.pages else context.new_page()
            if gpu:
                require_gpu(page)
            play(page, origin, "none", None, "raid", False, None, "after", options(()))
            before = page.evaluate(STATE)
        finally:
            context.close()
        Server.docs = DOCS
        context = pw.chromium.launch_persistent_context(str(profile), executable_path=shutil.which("chromium"), args=args,
                                                        viewport={"width": 865, "height": 495})
        try:
            page = context.pages[0] if context.pages else context.new_page()
            if gpu:
                require_gpu(page)
            problems = []
            page.on("pageerror", lambda exc: problems.append(str(exc)))
            page.on("console", lambda m: problems.append(m.text) if m.type == "error" else None)
            page.on("response", lambda r: problems.append(r.url) if r.status >= 400 else None)
            page.goto(origin + "/" + FLOOR + "/?diagnostics=1&quality=low")
            page.wait_for_function("()=>{const d=" + STATE + ";return d.frame>=4 && d.clear && !d.goal}", timeout=180000)
            after = page.evaluate(STATE)
            for key in keys:
                assert after.get(key) == before.get(key), (key, before.get(key), after.get(key))
            assert after["save"]["firstDance"] == before["save"]["firstDance"], (before["save"], after["save"])
            assert after["col"] == 1200 and after["error"] == 0
            assert page.locator("#questKicker").inner_text() == "QUEST COMPLETE"
            # 新版的地圖與入口在舊檔上能開能關，走得動。
            page.keyboard.press("m")
            page.wait_for_selector("#atlas")
            page.keyboard.press("Escape")
            page.wait_for_function("()=>document.activeElement && document.activeElement.id==='world'")
            z = after["z"]
            page.keyboard.down("w")
            try:
                page.wait_for_function("z=>{const d=" + STATE + ";return Math.abs(d.z-z)>.4}", arg=z, timeout=60000)
            finally:
                page.keyboard.up("w")
            page.reload()
            page.wait_for_function("()=>{const d=" + STATE + ";return d.frame>=4 && d.clear}", timeout=180000)
            again = page.evaluate(STATE)
            assert again["col"] == 1200 and again["save"]["firstDance"] == before["save"]["firstDance"]
            if shots:
                (shots / "old-save").mkdir(parents=True, exist_ok=True)
                page.screenshot(path=shots / "old-save" / "reloaded.jpg", quality=92)
            assert not problems, problems
            print("PASS old-save", {k: after.get(k) for k in keys}, "firstDance", after["save"]["firstDance"], flush=True)
        finally:
            context.close()
    finally:
        Server.docs = DOCS
        shutil.rmtree(profile, ignore_errors=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", nargs="+", choices=["wiring", "old-save", *ROUTES])
    parser.add_argument("--gpu", action="store_true", help="ANGLE D3D11 instead of SwiftShader")
    parser.add_argument("--shots", type=Path)
    parser.add_argument("--old-docs", type=Path, help="基準版的 docs 目錄；有給才跑舊檔重讀")
    args = parser.parse_args()
    names = args.only or ["wiring", "shops", "main", "shared", "split", "cross-relay", "bait", "encore", "teach"] + (["old-save"] if args.old_docs else [])
    failed, rows = [], []
    if "wiring" in names:
        wiring(DOCS)
    browsed = [n for n in names if n != "wiring"]
    if browsed:
        from playwright.sync_api import sync_playwright
        play = load_play()
        with Server(("127.0.0.1", 0), Handler) as server, sync_playwright() as pw:
            Thread(target=server.serve_forever, daemon=True).start()
            origin = f"http://127.0.0.1:{server.server_port}"
            for name in browsed:
                start = time.perf_counter()
                try:
                    if name == "old-save":
                        assert args.old_docs and (args.old_docs / FLOOR).is_dir(), "--old-docs 要指到基準版的 docs 目錄"
                        old_save(pw, play, origin, args.old_docs.resolve(), args.gpu, args.shots)
                    else:
                        run_route(pw, play, origin, name, args.gpu, args.shots)
                    rows.append((name, "PASS", time.perf_counter() - start))
                except Exception as exc:
                    failed.append(name)
                    rows.append((name, "FAIL", time.perf_counter() - start))
                    print("FAIL", name, repr(exc)[:600], flush=True)
            server.shutdown()
    print("renderer", "d3d11" if args.gpu else "swiftshader", flush=True)
    for name, result, seconds in rows:
        print(f"{result} {name} {seconds:.0f}s", flush=True)
    if failed:
        sys.exit("FAILED " + " ".join(failed))
    print("PASS integrated", " ".join(names), flush=True)


if __name__ == "__main__":
    main()
