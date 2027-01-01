# MIT · ai_assisted: true · human_reviewed: true
"""F054 渲染成本與回收：可重跑的異常清單。Requires Playwright and Chromium, not used in production.

門檻沿用 check-demo.py 的 shot()：一般場景每幀繪製 < 120 次、王房 < 150 次、三角面 < 1,200,000。本檔沒有新門檻。
不改遊戲檔，四組量測分開列，不可混為一談：

  fixed   固定機位（攝影測試，注入）：伺服器回傳 game.js 時在記憶體插入取景函式，隱藏主角，
          逐一站到每個重讀點（arrive 的 checkpoint）拍一幀；舞廳走獨立入口 ?scene=ball。低、高畫質各一輪。
  walk    實走（真實按鍵）：原樣呼叫 check-demo.py 的 play()，逐幀讀 #world 的 data-metrics，
          每景取最大繪製次數、最大面數、每幀毫秒中位數與第 95 百分位、切換尖峰。
  cycles  實走（真實按鍵）：合照開關、旅店進出、舞廳往返各三次，同一位置比對 WebGL 物件數、
          事件監聽器、DOM 節點與 JS 堆積；最後接兩個故障注入（舞廳載入失敗重試、WebGL context 遺失）。
  faults  故障注入：啟動資料載入失敗、舞廳捷徑素材載入失敗、沒有 WebGL，看畫面有沒有可讀訊息。

    python check-054-budget.py --out <目錄>                      # 全部，SwiftShader
    python check-054-budget.py --gpu --base <原版 docs> --out <目錄>  # 本機顯卡，並量原版做前後對照
    python check-054-budget.py --gpu --only fixed --docs <原版 docs> --overlay <現況 docs> --files mill.js  # 只換一個檔

繪製次數與面數和算圖方式無關。毫秒是這次執行的算圖方式量的（--gpu 為 ANGLE D3D11，否則 SwiftShader），
無頭瀏覽器上限 60 FPS，不代表玩家實機幀率，兩種算圖不可互比。天候由 services.almanac 測試替身固定為春季晴天 12 時。
"""
import argparse
import base64
import contextlib
import hashlib
import importlib.util
import json
import platform
import re
import shutil
import sys
import tempfile
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import unquote, urlsplit

HERE = Path(__file__).resolve().parent
DOCS = HERE.parents[2] / "docs"
FLOOR = "demos/floor-054"
TRIANGLES = 1200000
WARM = 30        # 換頁或換景後的前 30 幀算切換／暖機，不進中位數
VIEW = {"width": 865, "height": 495}   # 與 check-demo.py 相同
SOFT = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
HARD = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]
OFFLINE = ["--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1"]   # 外網一律解析失敗，只留本機伺服器
STATE = "JSON.parse(document.querySelector('#world')?.dataset.metrics||'{}')"
RENDERER = """()=>{const c=document.createElement('canvas'),g=c.getContext('webgl2')||c.getContext('webgl');if(!g)return 'no webgl';
const e=g.getExtension('WEBGL_debug_renderer_info');return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER)}"""
ROUTES = {"shops": ("shops_only",), "lake": ("lake_only",), "main": ()}   # check-demo.py 的旗標
FLAGS = ("shops_only", "parade", "lake_only", "cross", "relay", "stairs", "encore", "bait", "vista", "compact")
NAMES = {"outside": "主街", "field": "花徑", "inn": "旅店", "shop": "花冠鋪", "lake": "星降湖", "ball": "舞廳", "tower": "迷宮", "boss": "王房"}
# 沒有 eye 的鏡位用遊戲自己的跟隨鏡頭，站在該重讀點；有 eye 的是其他工作包量到最重的機位。
LENSES = {
    "street_spawn": {"zone": "outside"},
    "street_inn_corner": {"zone": "outside", "checkpoint": "inn"},
    "street_shop_door": {"zone": "outside", "checkpoint": "shop"},
    "street_lake_junction": {"zone": "outside", "checkpoint": "pier"},
    "street_north_gate": {"zone": "outside", "checkpoint": "north"},
    "field_rail": {"zone": "outside", "checkpoint": "rail"},
    "field_gate": {"zone": "outside", "checkpoint": "gate"},
    "inn": {"zone": "inn"},
    "shop": {"zone": "shop"},
    "lake_steps": {"zone": "lake"},
    "lake_north": {"zone": "lake", "checkpoint": "north"},
    "tower_entry": {"zone": "tower"},
    "tower_door": {"zone": "tower", "checkpoint": "door"},
    "boss": {"zone": "boss"},
    "street_wide_T2": {"zone": "outside", "eye": [0, 2.2, 13.8], "focus": [0, 5.5, 2], "fov": 95},
    "street_down_T4": {"zone": "outside", "eye": [0.6, 2.3, 9.6], "focus": [0.2, 0.2, 4.6], "fov": 62, "stand": [0, 10]},
    "tower_relay_F2": {"zone": "tower", "eye": [3.6, 2.6, -6.6], "focus": [0.8, 0, -10.8], "fov": 55, "stand": [1.75, -9.2]},
    "boss_high_F4": {"zone": "boss", "eye": [0, 4.2, 9.5], "focus": [0, 1.2, -2], "fov": 50, "stand": [0, 5.2]},
}
# 取景函式：只存在於這次測試的記憶體裡。錨點與 results/tools/fixed_views.py 相同。
ANCHOR = "    if(!visiting&&!disposed)raf=requestAnimationFrame(frame);"
LENS_JS = """
    if(!visiting&&!disposed&&frames>=1){
      window.__fov??=camera.fov;
      window.__lens=v=>{
        arrive(v.zone,v.checkpoint);
        if(v.stand)p.set(v.stand[0],g.site.site.height?.(v.stand[0],v.stand[1])??0,v.stand[1]);
        t=4.53;g.vista=0;arm.reset();frame(last);frame(last);
        hero.root.visible=false;
        camera.clearViewOffset();camera.fov=v.eye?(v.fov??55):window.__fov;camera.updateProjectionMatrix();
        if(v.eye){camera.position.set(...v.eye);camera.lookAt(...v.focus);camera.updateMatrixWorld()}
        drawScene();
        const i=renderer.info.render;
        return {calls:i.calls,triangles:i.triangles,error:renderer.getContext().getError(),climate:g.climate,
          at:[p.x,p.y,p.z].map(n=>+n.toFixed(2)),eye:camera.position.toArray().map(n=>+n.toFixed(2)),image:canvas.toDataURL('image/jpeg',.9)};
      };return;
    }
"""
# 每個頁面一開始就裝上的觀測：固定天候、逐幀讀 data-metrics、數 WebGL 物件。只讀不寫遊戲狀態。
PROBE_JS = """(()=>{
window.services={almanac:{now:()=>({floor:54,ms:Date.UTC(2026,2,4,3),season:'spring',weather:{kind:'clear'}})}};
let buf=[],ticks=0;const tick=()=>{ticks++;requestAnimationFrame(tick)};requestAnimationFrame(tick);
const pack=()=>{const s=JSON.stringify({o:Math.round(performance.timeOrigin),s:buf});buf=[];return s};
window.__take=pack;
new MutationObserver(list=>{for(const m of list){let d;try{d=JSON.parse(m.target.dataset.metrics)}catch{continue}
  buf.push([+performance.now().toFixed(1),d.zone??'ball',d.calls,d.triangles,+(d.x??d.player?.x??0).toFixed(2),+(d.z??d.player?.z??0).toFixed(2),d.error||0,ticks]);ticks=0;
  if(buf.length>=30)window.__budgetSink?.(pack())}}).observe(document,{subtree:true,attributes:true,attributeFilter:['data-metrics']});
addEventListener('pagehide',()=>{if(buf.length)window.__budgetSink?.(pack())});
const kinds=['Texture','Buffer','VertexArray','Program','Framebuffer','Renderbuffer'],of=new WeakMap(),all=[];
const get=HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext=function(type,...a){const gl=get.call(this,type,...a);
  if(gl&&/webgl/.test(type)&&!of.has(gl)){const r={gl:new WeakRef(gl),canvas:new WeakRef(this),live:Object.fromEntries(kinds.map(k=>[k,0]))};of.set(gl,r);all.push(r)}
  return gl};
for(const k of kinds){const P=WebGL2RenderingContext.prototype,make=P['create'+k],drop=P['delete'+k];
  P['create'+k]=function(...a){const o=make.apply(this,a),r=of.get(this);if(o&&r)r.live[k]++;return o};
  P['delete'+k]=function(o){const r=of.get(this);if(o&&r)r.live[k]--;return drop.call(this,o)}}
window.__gl=()=>{const now=all.find(r=>{const c=r.canvas.deref();return c?.isConnected&&c.id==='world'});
  return {...(now?.live??{}),contexts:all.length,contextsAlive:all.filter(r=>{const g=r.gl.deref();return g&&!g.isContextLost()}).length}};
})()"""


class Server(ThreadingHTTPServer):
    request_queue_size = 128   # 冷啟動一次要一百多個模組
    daemon_threads = True
    docs = DOCS
    overlay = None
    swapped = frozenset()


class Handler(SimpleHTTPRequestHandler):
    # Reuse the browser connection pool for the module graph on every reload.
    protocol_version = "HTTP/1.1"
    timeout = 15

    def translate_path(self, path):
        rel = unquote(urlsplit(path).path).lstrip("/")
        self.directory = str(self.server.overlay if rel in self.server.swapped else self.server.docs)
        return super().translate_path(path)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *a):
        pass


def limit(scene):
    return 150 if scene == "boss" else 120


def scene_of(zone, z):
    return "field" if zone == "outside" and z < -21 else zone


def version(server):
    """實際被供應的 floor-054 程式檔雜湊，寫進每筆取樣，讓前後表對得上是哪一版。"""
    h = hashlib.sha256()
    for f in sorted((server.docs / FLOOR).glob("*.js")):
        rel = FLOOR + "/" + f.name
        h.update(rel.encode() + ((server.overlay if rel in server.swapped else server.docs) / rel).read_bytes())
    return h.hexdigest()[:12]


class Session:
    """一個全新的暫存瀏覽器資料夾。外網解析一律失敗，並記下任何對外請求、失敗請求與未處理例外。"""

    def __init__(self, pw, gpu, extra_init=None):
        self.dir = tempfile.mkdtemp(prefix="f054-budget-")
        self.ctx = pw.chromium.launch_persistent_context(self.dir, executable_path=shutil.which("chromium"),
                                                         args=(HARD if gpu else SOFT) + OFFLINE, viewport=VIEW)
        self.rows, self.problems = [], []
        self.page = self.ctx.pages[0] if self.ctx.pages else self.ctx.new_page()
        self.renderer = self.page.evaluate(RENDERER)   # 先看算圖方式，再裝觀測與故障注入
        if gpu and re.search(r"swiftshader|llvmpipe|basic render|software|no webgl", self.renderer, re.I):
            self.close()
            sys.exit("STOP --gpu 要求硬體算圖，但實際的 WebGL Renderer 是「" + self.renderer + "」。請先查顯卡與瀏覽器啟動參數；要軟體算圖就不要加 --gpu。")
        self.ctx.expose_binding("__budgetSink", lambda source, text: self.add(text))
        self.ctx.add_init_script(PROBE_JS)
        if extra_init:
            self.ctx.add_init_script(extra_init)
        page, note = self.page, self.problems.append
        page.on("pageerror", lambda e: note("pageerror " + str(e)[:300]))
        page.on("console", lambda m: note("console " + m.text[:300]) if m.type == "error" else None)
        page.on("response", lambda r: note(f"http {r.status} {r.url}") if r.status >= 400 else None)
        page.on("request", lambda r: note("external " + r.url[:200]) if urlsplit(r.url).scheme in ("http", "https") and urlsplit(r.url).hostname != "127.0.0.1" else None)
        page.on("requestfailed", lambda r: note(f"failed {r.failure} {r.url}") if "ERR_ABORTED" not in str(r.failure) else None)

    def add(self, text):
        batch = json.loads(text)
        self.rows += [[batch["o"], *s] for s in batch["s"]]

    def take(self):
        with contextlib.suppress(Exception):
            self.add(self.page.evaluate("window.__take()"))
        rows, self.rows = self.rows, []
        return rows

    def close(self):
        with contextlib.suppress(Exception):
            self.ctx.close()
        shutil.rmtree(self.dir, ignore_errors=True)


def summarize(rows):
    """逐幀取樣 → 每景的最大繪製次數、最大面數、每幀毫秒。列為 [origin, t, zone, calls, triangles, x, z, error, ticks]。
    ticks 是兩次診斷之間瀏覽器自己出了幾幀：同一景裡超過 2 表示遊戲停在介面（合照、相簿等不發布診斷），算暫停，不算慢幀。"""
    rows.sort(key=lambda r: (r[0], r[1]))
    out, prev, since = {}, None, 0
    for r in rows:
        name = scene_of(r[2], r[6])
        s = out.setdefault(name, {"frames": 0, "calls": 0, "triangles": 0, "error": 0, "paused": 0, "steady": [], "switch": []})
        s["frames"] += 1
        if r[3] > s["calls"]:
            s["calls"], s["calls_at"] = r[3], [r[5], r[6]]
        if r[4] > s["triangles"]:
            s["triangles"], s["triangles_at"] = r[4], [r[5], r[6]]
        s["error"] = max(s["error"], r[7])
        if prev is None or prev[0] != r[0] or prev[2] != r[2]:
            since = 0
        if prev is not None and prev[0] == r[0]:
            if since and r[8] > 2:
                s["paused"] += 1
            else:
                s["steady" if since >= WARM else "switch"].append((round(r[1] - prev[1], 1), r[5], r[6]))
        since += 1
        prev = r
    for s in out.values():
        steady, switch = sorted(s.pop("steady")), s.pop("switch")
        if steady:
            mid = steady[len(steady) // 2][0]
            slow = [x for x in steady if x[0] > max(2 * mid, 34)]   # 低於這一景自己中位數的一半速度，且低於 30 FPS
            s.update(ms_p50=mid, ms_p95=steady[int(.95 * (len(steady) - 1))][0], ms_max=steady[-1][0],
                     slow_frames=len(slow), slow_worst=[list(x) for x in slow[-3:]])
        if switch:
            s["switch_ms_max"] = max(x[0] for x in switch)
    return out


def fixed(pw, origin, floor, args, shots):
    """固定機位（攝影測試，注入取景函式，隱藏主角）。"""
    out = {}
    source = (floor / "game.js").read_text(encoding="utf-8")
    assert source.count(ANCHOR) == 1, "game.js 的幀尾錨點變了，取景函式插不進去"
    body = source.replace(ANCHOR, LENS_JS + ANCHOR).replace("    drawScene();\n    if(params.has", "    \n    if(params.has")
    for quality in ("low", "high"):
        tail, got = "&quality=low" if quality == "low" else "", {}
        run = Session(pw, args.gpu, "addEventListener('unhandledrejection',e=>{window.__dead=String(e.reason)})")
        try:
            page = run.page
            page.set_default_timeout(300000)
            page.route("**/" + FLOOR + "/game.js", lambda r: r.fulfill(content_type="text/javascript", body=body))
            page.goto(origin + "/" + FLOOR + "/?practice=1&diagnostics=1" + tail, wait_until="domcontentloaded")
            page.wait_for_function("()=>!!window.__lens || !!window.__dead || /無法/.test(document.querySelector('#loading')?.textContent)")
            assert page.evaluate("!!window.__lens"), "遊戲沒有啟動（換入的檔案可能互相對不上）：" + str(run.problems[:3])
            page.wait_for_load_state("networkidle")
            for name, lens in LENSES.items():
                page.evaluate("v=>window.__lens(v)", lens)   # 第一張丟棄：貼圖與陰影還沒上傳
                m = page.evaluate("v=>window.__lens(v)", lens)
                image = m.pop("image")
                if shots:
                    (shots / f"{name}-{quality}.jpg").write_bytes(base64.b64decode(image.split(",")[1]))
                m["scene"] = scene_of(lens["zone"], m["at"][2])
                got[name] = m
                print("fixed", quality, name, m["calls"], m["triangles"], m["error"], flush=True)
            # 舞廳獨立入口：鏡頭由場景自己決定，沒有可走動的主角。入口與邀舞後各取一段的最大值。
            page.unroute("**/" + FLOOR + "/game.js")
            page.goto(origin + "/" + FLOOR + "/?scene=ball&diagnostics=1" + tail)
            page.wait_for_function("()=>{const d=" + STATE + ";return d.mode==='idle' && d.guests>=4 && d.age>1.5}")
            run.take()
            for name, click, ready in (("ball_entry", None, "d.mode==='idle'"),
                                       ("ball_dance", "#rain", "d.mode==='rain' && d.music?.playing && d.music.seconds>.35")):
                if click:
                    page.locator(click).click()
                page.wait_for_function("()=>{const d=" + STATE + ";return " + ready + "}")
                run.take()
                start = page.evaluate(STATE)["time"]
                page.wait_for_function("t=>" + STATE + ".time>=t+2", arg=start)
                s = summarize(run.take())["ball"]
                got[name] = {"scene": "ball", "calls": s["calls"], "triangles": s["triangles"], "error": s["error"], "frames": s["frames"],
                             "memory": page.evaluate(STATE).get("memory")}
                print("fixed", quality, name, s["calls"], s["triangles"], s["error"], flush=True)
            got["problems"] = run.problems
            out[quality] = got
        finally:
            run.close()
    return out


def walk(pw, origin, args, name, play, log):
    """實走：原樣呼叫 check-demo.py 的 play()（真實按鍵、低畫質、一般存檔），旁邊逐幀取樣。"""
    run, start, error = Session(pw, args.gpu), time.perf_counter(), None
    try:
        with (open(log, "w", encoding="utf-8") if log else contextlib.nullcontext(sys.stdout)) as sink, contextlib.redirect_stdout(sink):
            try:
                play(run.page, origin, "none", None, "raid", False, None, "after",
                     argparse.Namespace(**{k: k in ROUTES[name] for k in FLAGS}))
            except Exception as exc:
                error = repr(exc)[:600]
                print("LAST", run.page.evaluate("document.querySelector('#world')?.dataset.metrics"), flush=True)
        rows = run.take()
        return {"ok": error is None, "error": error, "seconds": round(time.perf_counter() - start, 1), "renderer": run.renderer,
                "problems": run.problems, "scenes": summarize(rows)}, rows
    finally:
        run.close()


def cycles(pw, origin, args, shots):
    """實走：合照、旅店、舞廳各三次進出，同一位置數資源；最後兩個故障注入。"""
    run = Session(pw, args.gpu)
    out, injected, rows = {"census": []}, [], []
    try:
        page, K = run.page, run.page.keyboard
        page.set_default_timeout(180000)
        cdp = run.ctx.new_cdp_session(page)
        cdp.send("Performance.enable")

        def wait(cond, arg=None):
            page.wait_for_function("a=>{const d=" + STATE + ";return " + cond + "}", arg=arg)

        def state():
            return page.evaluate(STATE)

        def hold(key, cond):
            K.down(key)
            try:
                wait(cond)
            finally:
                K.up(key)

        def census(series, step):
            d = state()
            wait("d.frame>=a" if "frame" in d else "d.time>=a", d["frame"] + 30 if "frame" in d else d["time"] + .5)
            cdp.send("HeapProfiler.collectGarbage")
            m = {x["name"]: x["value"] for x in cdp.send("Performance.getMetrics")["metrics"]}
            d = state()
            row = {"series": series, "step": step, "zone": d.get("zone", "ball"), "x": round(d.get("x", 0), 2), "z": round(d.get("z", 0), 2),
                   "calls": d["calls"], "triangles": d["triangles"], "listeners": int(m["JSEventListeners"]), "nodes": int(m["Nodes"]),
                   "heapMB": round(m["JSHeapUsedSize"] / 1e6, 1), **page.evaluate("window.__gl()")}
            row["bodyTextNodes"] = page.evaluate("()=>[...document.body.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE).length")
            if "memory" in d:
                row["three"] = d["memory"]
            out["census"].append(row)
            print("census", json.dumps(row, ensure_ascii=False), flush=True)

        def tap(selector):
            # 真實滑鼠點擊，但不經 Playwright 的元素定位：定位過的節點會被測試留在記憶體裡，數節點時會誤判成沒回收
            page.mouse.click(*page.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}", selector))

        def calm():
            page.wait_for_function("()=>!document.querySelector('dialog[open]') && document.activeElement?.id==='world'")

        disposed = []
        page.on("console", lambda m: disposed.append(m.text) if "disposed" in m.text else None)
        page.goto(origin + "/" + FLOOR + "/?diagnostics=1&quality=low")
        wait("d.frame>=4 && d.goal==='rain'")
        # 1. 合照：出生點按 V、選同伴、等預覽完成、Esc 收起。
        census("photo", 0)
        for i in (1, 2, 3):
            K.press("v")
            page.wait_for_function("()=>document.activeElement?.matches('.starfin-invite')")
            K.press("Enter")   # 焦點預設在第一組同伴；不用元素控制代碼，免得測試自己把已移除的節點留住
            page.wait_for_function("()=>!!document.querySelector('.gp-preview[data-ready]')")
            K.press("Escape")
            calm()
            census("photo", i)
        # 2. 旅店：走到門口按 F 進店，退到門邊按 F 出店。出店後都落在同一個重讀點。
        hold("w", "d.z<7.8")
        for i in (1, 2, 3):
            hold("d", "d.action==='inn'")
            K.press("f")
            wait("d.zone==='inn' && d.frame>=4")
            page.wait_for_function("f=>document.querySelector('dialog[open]') || " + STATE + ".frame>=f+20", arg=state()["frame"])
            if page.evaluate("!!document.querySelector('dialog[open]')"):
                K.press("Escape")
                calm()
            census("inn-inside", i)
            hold("s", "d.action==='street'")
            K.press("f")
            wait("d.zone==='outside'")
            census("inn-outside", i)
        # 3. 舞廳：走到北門找小雨進場，不邀舞，按右上角離場回北門。
        hold("a", "d.x<=.15")
        hold("w", "d.z<=-17.6")
        wait("d.action==='rain'")
        census("ball-gate", 0)

        def enter():
            K.press("f")
            page.wait_for_function("()=>document.querySelector('dialog[open]') || " + STATE + ".mode==='idle'")
            if page.evaluate("!!document.querySelector('dialog[open]')"):
                K.press("f")

        for i in (1, 2, 3):
            enter()
            wait("d.mode==='idle' && d.guests>=4 && d.age>.7")
            census("ball-inside", i)
            tap("#menu")
            wait("d.zone==='outside' && d.action==='rain'")
            census("ball-gate", i)
        out["disposed"] = disposed[:]
        rows = run.take()   # 正常流程到此為止；之後故障注入的幀不進成本與毫秒統計
        # 4. 故障注入：舞廳素材清單載入失敗 → 應出現可重試的對話；恢復後重試要能進場並回到北門。
        fault = {"name": "遊戲中進舞廳時素材清單載入失敗", "inject": "攔截 ball-props/scene.json"}
        page.route("**/ball-props/scene.json", lambda r: r.abort())
        mark = len(run.problems)
        K.press("f")
        page.wait_for_function("()=>document.querySelector('dialog[open]')")
        if "舞廳載入失敗" not in page.evaluate("document.querySelector('#dialog').innerText"):
            K.press("f")
        try:
            page.wait_for_function("()=>document.querySelector('#dialog[open]')?.innerText.includes('舞廳載入失敗')", timeout=60000)
            fault["message"] = page.evaluate("document.querySelector('#dialog').innerText").replace("\n", " ／ ")[:160]
            if shots:
                page.screenshot(path=shots / "fault-hall.jpg", quality=90)
            page.unroute("**/ball-props/scene.json")
            tap("#dialog[open] #answers button")
            wait("d.mode==='idle' && d.guests>=4 && d.age>.7")
            tap("#menu")
            wait("d.zone==='outside' && d.action==='rain'")
            census("ball-gate", "重試後")
            fault["recovered"] = True
        except Exception as exc:
            fault.update(recovered=False, error=repr(exc)[:300])
        fault["expected_errors"] = run.problems[mark:]
        injected += run.problems[mark:]
        out["faults"] = [fault]
        # 5. 故障注入：WebGL context 遺失後還原。遊戲沒有自己的處理，這一項只記錄，不設門檻。
        fault = {"name": "WebGL context 遺失一秒後還原", "inject": "WEBGL_lose_context", "gate": False}
        mark, before = len(run.problems), state()
        try:
            page.evaluate("window.__lost=document.querySelector('#world').getContext('webgl2').getExtension('WEBGL_lose_context');window.__lost.loseContext()")
            wait("d.frame>=a", before["frame"] + 60)
            fault["lost"] = page.evaluate("document.querySelector('#world').getContext('webgl2').isContextLost()")
            page.evaluate("window.__lost.restoreContext()")
            wait("d.frame>=a", state()["frame"] + 120)
            after = state()
            fault.update(recovered=fault["lost"] and after["error"] == 0 and after["calls"] > 0 and not run.problems[mark:], before=[before["calls"], before["triangles"]],
                         after=[after["calls"], after["triangles"]], gl_error=after["error"])
            if shots:
                page.screenshot(path=shots / "fault-context.jpg", quality=90)
        except Exception as exc:
            fault.update(recovered=False, error=repr(exc)[:300])
        fault["expected_errors"] = run.problems[mark:]
        injected += run.problems[mark:]
        out["faults"].append(fault)
    except Exception as exc:
        out["error"] = repr(exc)[:600]
        with contextlib.suppress(Exception):
            print("LAST cycles", page.evaluate("document.querySelector('#world')?.dataset.metrics"), flush=True)
            if shots:
                page.screenshot(path=shots / "cycles-failure.jpg", quality=90)
    finally:
        rows = rows or run.take()
        run.close()
    out.update(ok="error" not in out, renderer=run.renderer, scenes=summarize(rows),
               problems=[p for p in run.problems if p not in injected])
    # 同一位置連續三次都變多才列為成長（單次起伏多半是貼圖第一次進鏡頭）。
    grow = []
    for series in ("photo", "inn-inside", "inn-outside", "ball-gate", "ball-inside"):
        c = [r for r in out["census"] if r["series"] == series and r["step"] in (1, 2, 3)]
        for key in ("Texture", "Buffer", "VertexArray", "Program", "Framebuffer", "Renderbuffer", "listeners", "nodes", "contextsAlive"):
            v = [r.get(key) for r in c]
            if len(v) == 3 and None not in v and v[0] < v[1] < v[2]:
                grow.append(f"{series} 的 {key} 三次進出連續增加：{v[0]} → {v[1]} → {v[2]}")
        v = [r["heapMB"] for r in c]
        if len(v) == 3 and v[1] - v[0] > 1 and v[2] - v[1] > 1:
            grow.append(f"{series} 的 JS 堆積三次進出每次多 1 MB 以上：{v[0]} → {v[1]} → {v[2]} MB")
    out["growth"] = grow
    gates = [r["bodyTextNodes"] for r in out["census"] if r["series"] == "ball-gate"]
    if len(set(gates)) > 1:
        out["problems"].append(f"舞廳往返後 body 文字節點未復原 {gates}")
    return out, rows


def faults(pw, origin, args, shots):
    """故障注入：三種啟動失敗。看畫面有沒有留下可讀的訊息（#loading 可見且有文字）。"""
    cases = [
        ("主入口啟動資料載入失敗", "攔截 shared/stats/stats-rules.json", "", "**/stats-rules.json", None, "無法啟動"),
        ("舞廳捷徑素材清單載入失敗", "攔截 ball-props/scene.json", "?scene=ball", "**/ball-props/scene.json", None, "無法開啟舞會"),
        ("瀏覽器沒有 WebGL", "getContext('webgl*') 回傳 null", "", None,
         "{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a){return /webgl/.test(t)?null:g.call(this,t,...a)}}", "無法啟動"),
    ]
    out = []
    for name, inject, query, block, init, expect in cases:
        run = Session(pw, args.gpu, init)
        fault = {"name": name, "inject": inject}
        try:
            if block:
                run.page.route(block, lambda r: r.abort())
            run.page.goto(origin + "/" + FLOOR + "/" + query)
            try:
                run.page.wait_for_function("s=>{const e=document.querySelector('#loading');return e && !e.hidden && e.textContent.includes(s)}", arg=expect, timeout=60000)
                fault["recovered"] = True
            except Exception as exc:
                fault.update(recovered=False, error=repr(exc)[:200])
            fault["message"] = run.page.evaluate("document.querySelector('#loading')?.textContent||''")[:200]
            if shots:
                run.page.screenshot(path=shots / f"fault-{len(out)}.jpg", quality=90)
        finally:
            run.close()
        fault["expected_errors"] = run.problems
        out.append(fault)
        print("fault", json.dumps(fault, ensure_ascii=False), flush=True)
    return out


def measure(pw, docs, args, label, groups, play):
    Server.docs = docs.resolve()
    use = label == "now" and args.overlay
    Server.overlay = args.overlay.resolve() if use else None
    Server.swapped = frozenset(FLOOR + "/" + f for f in args.files) if use else frozenset()
    shots = raw = None
    if args.out:
        shots, raw = args.out / "shots" / label, args.out / "raw"
        shots.mkdir(parents=True, exist_ok=True)
        raw.mkdir(parents=True, exist_ok=True)
    with Server(("127.0.0.1", 0), Handler) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        tree = {"docs": str(docs), "version": version(server), "swapped": sorted(Server.swapped), "seconds": {}}
        for group in groups:
            start = time.perf_counter()
            if group == "fixed":
                tree["fixed"] = fixed(pw, origin, Server.docs / FLOOR, args, shots)
            elif group == "walk":
                tree["walk"] = {}
                for name in args.routes:
                    tree["walk"][name], rows = walk(pw, origin, args, name, play, raw / f"{label}-walk-{name}.log" if raw else None)
                    if raw:
                        (raw / f"{label}-walk-{name}.json").write_text(json.dumps(rows, separators=(",", ":")), encoding="utf-8", newline="\n")
                    w = tree["walk"][name]
                    print("walk", label, name, "PASS" if w["ok"] else "FAIL " + w["error"], w["seconds"], "s", flush=True)
            elif group == "cycles":
                tree["cycles"], rows = cycles(pw, origin, args, shots)
                if raw:
                    (raw / f"{label}-cycles.json").write_text(json.dumps(rows, separators=(",", ":")), encoding="utf-8", newline="\n")
            elif group == "faults":
                tree["faults"] = faults(pw, origin, args, shots)
            tree["seconds"][group] = round(time.perf_counter() - start, 1)
        server.shutdown()
    return tree


def points(tree):
    """每個取樣點一列：組別、名稱、畫質、場景、繪製次數、面數。"""
    out = []
    for quality, lenses in tree.get("fixed", {}).items():
        out += [("固定機位", name, quality, m["scene"], m["calls"], m["triangles"]) for name, m in lenses.items() if name != "problems"]
    for name, w in list(tree.get("walk", {}).items()) + ([("cycles", tree["cycles"])] if "cycles" in tree else []):
        out += [("實走", f"{name}/{scene}", "low", scene, s["calls"], s["triangles"]) for scene, s in w["scenes"].items()]
    return out


def anomalies(tree):
    """硬性異常（決定結束碼）與只列不擋的提醒。"""
    bad, warn = [], []
    for group, name, quality, scene, calls, triangles in points(tree):
        if calls >= limit(scene):
            bad.append(f"{group} {name}（{quality}）繪製 {calls} 次，門檻 < {limit(scene)}，超出 {calls - limit(scene) + 1}")
        if triangles >= TRIANGLES:
            bad.append(f"{group} {name}（{quality}）{triangles:,} 面，門檻 < {TRIANGLES:,}，超出 {triangles - TRIANGLES + 1:,}")
    for quality, lenses in tree.get("fixed", {}).items():
        bad += [f"固定機位 {name}（{quality}）WebGL 錯誤碼 {m['error']}" for name, m in lenses.items() if name != "problems" and m["error"]]
        bad += [f"固定機位（{quality}）{p}" for p in lenses["problems"]]
    for name, w in list(tree.get("walk", {}).items()) + ([("cycles", tree["cycles"])] if "cycles" in tree else []):
        if not w["ok"]:
            bad.append(f"實走 {name} 沒有走完：{w['error']}")
        bad += [f"實走 {name} {p}" for p in w["problems"]]
        bad += [f"實走 {name}/{scene} WebGL 錯誤碼 {s['error']}" for scene, s in w["scenes"].items() if s["error"]]
    for f in tree.get("faults", []) + tree.get("cycles", {}).get("faults", []):
        if not f["recovered"]:
            (bad if f.get("gate", True) else warn).append(f"故障注入「{f['name']}」沒有復原或沒有訊息：{f.get('error') or f.get('expected_errors')}")
    warn += tree.get("cycles", {}).get("growth", [])
    return bad, warn


def markdown(result):
    meta, trees = result["meta"], result["trees"]
    now, base = trees["now"], trees.get("base")
    L = ["# F054 渲染成本與回收", "",
         f"- 時間 {meta['time']}　算圖 **{meta['renderer']}**（{'顯卡 ANGLE D3D11' if meta['gpu'] else '軟體 SwiftShader'}，無頭，上限 60 FPS）",
         f"- 視窗 {VIEW['width']}×{VIEW['height']}　天候固定春季晴天 12 時（services.almanac 測試替身）　{meta['platform']}　Chromium {meta['chromium']}",
         f"- 現況 `{now['docs']}` 版本 `{now['version']}`" + (f"　換入 {now['swapped']}" if now["swapped"] else "")]
    if base:
        L.append(f"- 原版 `{base['docs']}` 版本 `{base['version']}`")
    L += ["- 繪製次數與面數和算圖方式無關。毫秒只代表這台機器這次執行，不是玩家實機幀率；軟體與顯卡不可互比。", "",
          "## 繪製次數與面數（門檻：一般 < 120 次、王房 < 150 次、< 1,200,000 面）", "",
          "| 組別 | 取樣點 | 畫質 | 場景 | 繪製" + ("（原版 → 現在）" if base else "") + " | 面數" + ("（原版 → 現在）" if base else "") + " | 用掉門檻 |", "|---|---|---|---|---|---|---|"]
    old = {p[:3]: p for p in points(base)} if base else {}
    rows = points(now)
    for p in rows:
        o = old.get(p[:3])
        calls = (f"{o[4]} → " if o else "— → " if base else "") + f"{p[4]}"
        tris = (f"{o[5]:,} → " if o else "— → " if base else "") + f"{p[5]:,}"
        L.append(f"| {p[0]} | {p[1]} | {p[2]} | {NAMES.get(p[3], p[3])} | {calls} | {tris} | {max(p[4] / limit(p[3]), p[5] / TRIANGLES):.0%} |")
    L += ["", "### 最接近門檻的取樣點", ""]
    for p in sorted(rows, key=lambda p: -max(p[4] / limit(p[3]), p[5] / TRIANGLES))[:5]:
        L.append(f"- {p[0]} {p[1]}（{p[2]}）：{p[4]} 次（門檻 {limit(p[3])}）、{p[5]:,} 面，用掉 {max(p[4] / limit(p[3]), p[5] / TRIANGLES):.0%}")
    for label, tree in (("現況", now), ("原版", base)):
        if not tree:
            continue
        bad, warn = anomalies(tree)
        L += ["", f"## 異常清單（{label}）", ""] + ([f"- **異常** {x}" for x in bad] or ["- 沒有超過門檻、WebGL 錯誤、對外請求、失敗請求或未處理例外。"]) + [f"- 提醒 {x}" for x in warn]
    walks = list(now.get("walk", {}).items()) + ([("cycles", now["cycles"])] if "cycles" in now else [])
    if walks:
        L += ["", f"## 每幀毫秒（實走，{'顯卡' if meta['gpu'] else '軟體算圖'}量測，低畫質）", "",
              "換頁或換景後的前 30 幀算「切換」，其餘算持續。掉幀＝持續段裡超過該景中位數兩倍且超過 34 ms 的幀。介面暫停（合照等畫面停住不發布診斷）另計，不算掉幀。", "",
              "| 路線／場景 | 幀數 | 中位數" + ("（原版 → 現在）" if base else "") + " | 第 95 百分位" + ("（原版 → 現在）" if base else "") + " | 持續段最長 | 切換尖峰 | 掉幀數 | 最慢三幀 [ms, x, z] | 介面暫停次數 |", "|---|---|---|---|---|---|---|---|---|"]
        for name, w in walks:
            for scene, s in w["scenes"].items():
                o = (base or {}).get("walk", {}).get(name, {}).get("scenes", {}).get(scene, {})
                pre = lambda k: (f"{o.get(k, '—')} → " if base else "") + f"{s.get(k, '—')}"
                L.append(f"| {name}/{NAMES.get(scene, scene)} | {s['frames']} | {pre('ms_p50')} | {pre('ms_p95')} | {s.get('ms_max', '—')} | {s.get('switch_ms_max', '—')} | {s.get('slow_frames', '—')} | {s.get('slow_worst', '')} | {s['paused']} |")
    c = now.get("cycles")
    if c:
        L += ["", "## 三次進出的資源數（實走，同一位置）", "",
              "WebGL 物件數是目前畫面那個 context 的「建立減刪除」（測試在頁面載入前包住 create／delete 來數）；監聽器、節點、堆積來自 Chromium 的 Performance.getMetrics（先強制回收）。", "",
              "| 項目 | 次 | 位置 | 繪製 | 面數 | 貼圖 | 緩衝 | VAO | 程式 | FBO | 監聽器 | DOM 節點 | JS 堆積 MB | 存活 context |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|"]
        for r in c["census"]:
            L.append(f"| {r['series']} | {r['step']} | {r['zone']} ({r['x']}, {r['z']}) | {r['calls']} | {r['triangles']:,} | {r.get('Texture')} | {r.get('Buffer')} | {r.get('VertexArray')} | {r.get('Program')} | {r.get('Framebuffer')} | {r['listeners']} | {r['nodes']} | {r['heapMB']} | {r['contextsAlive']}／{r['contexts']} |")
        L += ["", "舞廳離場時遊戲自己印的訊息：" + ("；".join(c.get("disposed", [])) or "（沒有）")]
        if "error" in c:
            L.append(f"\n**這一組沒有走完：** {c['error']}")
    fs = now.get("faults", []) + (c or {}).get("faults", [])
    if fs:
        L += ["", "## 故障注入（另列，不屬於正常流程）", "", "| 情境 | 注入方式 | 結果 | 畫面訊息或讀數 | 注入造成的錯誤訊息數 |", "|---|---|---|---|---|"]
        for f in fs:
            L.append(f"| {f['name']} | {f['inject']} | {'復原／有訊息' if f['recovered'] else '**沒有復原**'} | {f.get('message') or f.get('after') or f.get('error', '')} | {len(f.get('expected_errors', []))} |")
    L += ["", "## 耗時（秒）", ""] + [f"- {label}：{tree['seconds']}" for label, tree in trees.items()]
    return "\n".join(L) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--gpu", action="store_true", help="ANGLE D3D11 instead of SwiftShader；實際是軟體算圖就立刻停")
    parser.add_argument("--docs", type=Path, default=DOCS, help="要量的 docs 目錄，預設是這棵樹")
    parser.add_argument("--base", type=Path, help="原版 docs 目錄；有給就同條件再量一次 fixed 與 walk 做前後對照")
    parser.add_argument("--overlay", type=Path, help="搭配 --files：這些 floor-054 檔改由這個 docs 目錄供應，用來單獨看一個工作包的影響")
    parser.add_argument("--files", nargs="+", default=[])
    parser.add_argument("--only", nargs="+", choices=["fixed", "walk", "cycles", "faults"], default=["fixed", "walk", "cycles", "faults"])
    parser.add_argument("--routes", nargs="+", choices=list(ROUTES), default=list(ROUTES))
    parser.add_argument("--out", type=Path, help="寫 budget.json、budget.md、shots/、raw/")
    args = parser.parse_args()
    assert bool(args.overlay) == bool(args.files), "--overlay 與 --files 要一起給"
    from playwright.sync_api import sync_playwright
    spec = importlib.util.spec_from_file_location("check_demo", HERE / "check-demo.py")
    demo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(demo)
    if args.out:
        args.out.mkdir(parents=True, exist_ok=True)
    trees = {}
    with sync_playwright() as pw:
        probe = Session(pw, args.gpu)   # --gpu 的檢查在這裡：第一個頁面開好就看實際的 WebGL Renderer
        meta = {"time": time.strftime("%Y-%m-%d %H:%M:%S"), "gpu": args.gpu, "renderer": probe.renderer, "viewport": VIEW,
                "chromium": probe.page.evaluate("navigator.userAgent.match(/Chrome\\/([\\d.]+)/)?.[1]"),
                "platform": platform.platform(), "python": platform.python_version(), "argv": sys.argv[1:]}
        probe.close()
        print("renderer", meta["renderer"], flush=True)
        if args.base:
            trees["base"] = measure(pw, args.base, args, "base", [g for g in args.only if g in ("fixed", "walk")], demo.play)
        trees["now"] = measure(pw, args.docs, args, "now", args.only, demo.play)
    result = {"meta": meta, "trees": trees}
    text = markdown(result)
    if args.out:
        (args.out / "budget.json").write_text(json.dumps(result, indent=1, ensure_ascii=False), encoding="utf-8", newline="\n")
        (args.out / "budget.md").write_text(text, encoding="utf-8", newline="\n")
    print(text, flush=True)
    bad, warn = anomalies(trees["now"])
    if bad:
        sys.exit(f"FAIL budget：{len(bad)} 項異常，見上表")
    print("PASS budget", " ".join(args.only), f"（提醒 {len(warn)} 項）", flush=True)


if __name__ == "__main__":
    main()
