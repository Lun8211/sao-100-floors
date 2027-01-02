# MIT · ai_assisted: true · human_reviewed: true
"""F054 舊檔、失敗重試與兩分頁搶寫（工作包 I1）。需 Playwright 與 Chromium，僅供本機驗收。

每個情境用全新的暫存瀏覽器資料夾，重讀＝關閉瀏覽器再由同一資料夾開啟。遊戲內動作一律是鍵盤或
滑鼠事件，狀態只讀 ?diagnostics=1 的 data-metrics 與畫面文字。輸出每一行都標欄位：

    實走        正常鍵鼠操作得到的結果
    注入        用頁面腳本把存檔內容寫進隔離資料夾，或直接呼叫 journey.record 重播交易
    模擬錯誤    攔截 IndexedDB，讓一次存檔失敗（寫入與共用存檔自動再試的那一次都擋下），或讓持久儲存整個打不開
    唯讀探針    用頁面腳本讀隔離資料夾裡的 IndexedDB 與 localStorage，只讀不寫

    python -B floors/floor-054/tests/check-054-transactions.py --shots ../results/I1/shots
    python -B floors/floor-054/tests/check-054-transactions.py --only saves creel
    python -B floors/floor-054/tests/check-054-transactions.py --docs ../results/_base/docs --only dance
    python -B floors/floor-054/tests/check-054-transactions.py --gpu --only boss-walk boss-walk-six # 顯卡（ANGLE D3D11）

預設是 SwiftShader 軟體算圖（沒有顯卡的機器也能跑），--gpu 換成 D3D11。斷言與算圖方式無關。

boss-walk 與 boss-walk-six 會呼叫既有 check-demo.py 的 play() 實際打到王（顯卡約 2 分鐘，軟體算圖很久）。絕不讀取使用者真實的瀏覽器資料。
"""
import argparse
import importlib.util
import json
import sys
import time
from contextlib import contextmanager
from functools import partial
from pathlib import Path
from threading import Thread
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), HERE / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


sheet = load("check-sheet-route")
STATIC = "/demos/floor-054/style.css"     # same origin, runs no game code
GUARDS = "item-f054-hem-guards"
LIFE = "#laurel-life"
# Shuo stands at (-2, 5.42) and answers within 3.6 m. Walking south along x≈0.4 the avatar stops up to .4 m short,
# so z=2.9 only worked when a slow software frame carried it further. 3.6 is in range from either direction.
DESK = 3.6
LEDGER, PENDING = [], []
D3D11 = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]
RENDERER = """()=>{const g=document.createElement('canvas').getContext('webgl2'),e=g&&g.getExtension('WEBGL_debug_renderer_info');
  return e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):'unknown'}"""
TOLD = []

# 唯讀探針。資料庫不存在時不開啟，免得憑空建立一個空的。
SNAP = """async()=>{
  const names=(await indexedDB.databases()).map(d=>d.name).sort();
  const get=(name,store,key)=>!names.includes(name)?null:new Promise((res,rej)=>{
    const r=indexedDB.open(name);r.onerror=()=>rej(r.error);
    r.onsuccess=()=>{const db=r.result;if(!db.objectStoreNames.contains(store)){db.close();return res(null)}
      const s=db.transaction(store).objectStore(store),q=key===null?s.count():s.get(key);
      q.onsuccess=()=>{db.close();res(q.result??null)};q.onerror=()=>{db.close();rej(q.error)}}});
  return {dbs:names,save:await get('aincrad-save','saves','main'),
    creel:await get('laurel-054-fishing','creels','laurel-054-creel-v1'),
    album:await get('laurel-054-album','prints',null),local:Object.fromEntries(Object.entries(localStorage))}}"""
# 注入。只寫共用存檔的主檔，內容由 Python 端決定。
PUT = """raw=>new Promise((res,rej)=>{const r=indexedDB.open('aincrad-save',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('saves');r.onerror=()=>rej(r.error);
  r.onsuccess=()=>{const db=r.result,tx=db.transaction('saves','readwrite');tx.objectStore('saves').put(raw,'main');
    tx.oncomplete=()=>{db.close();res(true)};tx.onerror=tx.onabort=()=>rej(tx.error)}})"""
# 模擬錯誤。只擋共用存檔的寫入交易，armed 幾次就失敗幾次。
FAIL = """(()=>{window.__f054fail=0;window.__f054failed=0;const real=IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction=function(stores,mode,...rest){
    if(mode==='readwrite'&&this.name==='aincrad-save'&&window.__f054fail>0){window.__f054fail--;window.__f054failed++;
      throw new DOMException('simulated write failure','QuotaExceededError')}
    return real.call(this,stores,mode,...rest)}})()"""
# 模擬錯誤。這個分頁的持久儲存完全打不開。
NOSTORE = "IDBFactory.prototype.open=function(){throw new DOMException('simulated: storage disabled','SecurityError')}"
# 注入。在真實瀏覽器儲存上重播 journey.js 的交易，不經過戰鬥。
REPLAY = """async last=>{
  const j=await (await import('/demos/floor-054/journey.js')).journey(),steps=[];
  if(j.practice)throw Error('expected the persistent slot');
  const step=async(k,c)=>steps.push([k,await j.record(k,c),j.col]);
  const result={size:6,playerLast:last,playerDamage:12000,aiDamage:13200};
  await step('brief',{invitation:true,phase:'evening',scene:'town',checkpoint:'north'});
  await step('dance',{firstDance:'rain'});
  await step('raid',{phase:'morning'});
  await step('sample',{scene:'field',checkpoint:'rail'});
  await step(null,{visit:'boss',raidSize:6,scene:'boss',checkpoint:'entry'});
  await step('cleared',{result,scene:'boss',checkpoint:'clear',phase:'evening'});
  await step('cleared',{result,scene:'boss',checkpoint:'clear',phase:'evening'});
  await step(null,{visit:'town',reunited:true,scene:'town',checkpoint:'home'});
  const out={steps,col:j.col,cuffs:!!j.cuffs,equipped:j.equipped,exp:j.world.result?.exp};j.close();return out}"""


def ok(item, column, text):
    LEDGER.append((item, column, text))
    print(f"OK   {item} [{column}] {text}", flush=True)


def fields(raw):
    """The parts of a tower save this floor can miswrite. Timestamps and revisions are left out."""
    if raw is None:
        return None
    d = json.loads(raw)
    inv = d["inventory"]
    return {"flags": sorted(k[10:] for k, v in d["world_flags"].items() if k.startswith("flag_f054_") and v),
            "col": d["player"]["col"], "exp": d["player"]["exp"], "cleared": d["progression"]["cleared_bosses"],
            "bonuses": d["progression"].get("last_attack_bonuses", []),
            "items": {i["item_id"]: i["qty"] for i in inv["items"]}, "accessory": inv["equipped"].get("accessory"),
            "world": d.get("floor054_world", {})}


def bag(snap):
    """Basket and creel counts from the local ledger."""
    if not snap["creel"]:
        return {}
    s = json.loads(snap["creel"])
    return {**s["skills"]["inventory"], "tickets": (s.get("life") or {"tickets": 4})["tickets"], "rev": s["rev"]}


class Run(sheet.Run):
    size = (960, 540)

    def __init__(self, pw, origin, name, shots, init=()):
        super().__init__(pw, origin, name, shots, False)
        self.init = list(init)

    def launch(self):
        if self.context:
            self.context.close()
        self.context = self.pw.chromium.launch_persistent_context(
            self.profile, args=self.gpu, viewport={"width": self.size[0], "height": self.size[1]})
        for script in self.init + [sheet.WATCH]:
            self.context.add_init_script(script)
        self.page = self.watch(self.context.pages[0])

    def watch(self, page):
        bad = self.problems.append
        page.on("pageerror", lambda e: bad(str(e)))
        page.on("console", lambda m: bad(m.text) if m.type == "error" else None)
        page.on("response", lambda r: bad(r.url) if r.status >= 400 else None)
        page.on("request", lambda r: bad(r.url) if urlsplit(r.url).scheme in ("http", "https")
                and urlsplit(r.url).hostname != "127.0.0.1" else None)
        page.set_default_timeout(90000)
        return page

    def url(self, query=""):
        return self.origin + "/demos/floor-054/?diagnostics=1&quality=low" + query

    def load(self, page, query="", expect="d.frame>=4"):
        """A loaded machine sometimes leaves the first try on the loading card. Try once more."""
        with self.on(page):
            for attempt in (1, 2):
                page.goto(self.url(query))
                try:
                    self.wait(expect, 150000)
                    if not TOLD:
                        name = page.evaluate(RENDERER)
                        TOLD.append(print("WebGL Renderer =", name, flush=True))
                        if "--use-angle=d3d11" in sheet.GPU and any(w in name.lower() for w in ("swiftshader", "llvmpipe", "basic render", "unknown")):
                            # --gpu 的自動檢查：拿到軟體算圖就停，不默默用 CPU 跑完
                            raise SystemExit("STOP --gpu 要求硬體算圖，但實際的 WebGL Renderer 是「" + name + "」")
                    return
                except Exception:
                    seen = page.locator("#world").get_attribute("data-metrics") if page.locator("#world").count() else None
                    if attempt == 2:
                        raise AssertionError(f"never reached {expect}: {(seen or 'no frame')[:900]}")
                    print(self.name, "first load did not reach", expect, "- loading again", flush=True)

    def open(self, query="", expect="d.frame>=4", init=None):
        if init is not None:
            self.init = list(init)
        self.launch()
        self.load(self.page, query, expect)
        return self.state()

    def blank(self):
        """The isolated profile on a page of the same origin that runs no game code."""
        self.launch()
        self.page.goto(self.origin + STATIC)
        return self.page

    def tab(self, query="", expect="d.frame>=4"):
        page = self.watch(self.context.new_page())
        self.load(page, query, expect)
        return page

    @contextmanager
    def on(self, page):
        old, self.page = self.page, page
        page.bring_to_front()
        try:
            yield page
        finally:
            self.page = old

    def wait(self, condition, timeout=90000):
        super().wait(condition, timeout)

    def snap(self):
        return self.page.evaluate(SNAP)

    def mark(self, step, column="實走"):
        d = self.state()
        row = {"step": step, "欄": column, "zone": d.get("zone"), "x": round(d.get("x", 0), 2), "z": round(d.get("z", 0), 2),
               "col": d.get("col"), "goal": d.get("goal"), "side": d.get("side"), "route": d.get("route"),
               "practice": d.get("practice"), "dance": (d.get("save") or {}).get("firstDance")}
        self.log.append(row)
        print(self.name, json.dumps(row, ensure_ascii=False), flush=True)
        if self.shots:
            self.page.screenshot(path=self.shots / f"{self.name}-{step}.jpg", quality=85)
        return d

    def note(self, step):
        """The sheet walk's own step log, with JPEG stills."""
        d = self.mark(step)
        assert d["error"] == 0 and not self.problems, self.problems
        return d

    def toast(self, text, timeout=30000):
        self.page.wait_for_function("s=>document.querySelector('#toast')?.textContent.includes(s)", arg=text, timeout=timeout)

    def speaker(self, text):
        self.page.wait_for_function(
            "s=>document.querySelector('#dialog[open] #speaker')?.textContent.includes(s)", arg=text)

    def job(self, name):
        self.page.locator(f'{LIFE} [data-job="{name}"]').click()

    def said(self, text):
        self.page.wait_for_function(
            "s=>document.querySelector('#laurel-life output')?.textContent.includes(s)", arg=text, timeout=60000)

    def stall(self, place):
        self.page.keyboard.press("b")
        self.page.wait_for_selector(f'{LIFE}[open][data-place="{place}"] main button')

    def clean(self):
        assert not self.problems, self.problems


def receipt(run):
    """The shortest quest write in town: take Shuo's two half tickets."""
    run.go(z=6.35)
    run.use("shuo")
    assert "十七號" in run.say()
    run.choose("替兩班試衣")
    run.wait("d.side==='hemo'")


def keep_photo(run, said):
    """V on the street, the first pair, then the album button once."""
    run.page.keyboard.press("v")
    run.page.locator('[data-party="partner-zhou"]').click()
    run.page.wait_for_selector(".gp-preview[data-ready]", timeout=180000)
    keep = run.page.locator(".starfin-keep")
    keep.click()
    run.page.wait_for_function("s=>document.querySelector('.starfin-keep')?.textContent.includes(s)", arg=said, timeout=60000)
    assert keep.is_disabled(), "a kept print cannot be kept twice"
    run.dismiss()


def to_rain(run):
    run.go(x=0)
    run.go(z=-17.4)
    run.wait("d.action==='rain'", 30000)


def hall(run):
    run.wait("d.mode==='idle' && d.guests>=4", 240000)


def replay_ball(run):
    """Relive the ball from a cleared town, start a dance, walk out."""
    run.go(x=0)
    run.go(z=-15.65)
    run.use("rain")
    run.say()
    run.choose("回憶候鯨舞會")
    hall(run)
    assert "回憶" in run.page.locator("#floor").inner_text() and run.page.locator("#menu").inner_text() == "回城"
    run.page.locator("#rain").click()
    run.wait("d.mode==='rain'")
    if run.shots:
        run.page.screenshot(path=run.shots / f"{run.name}-replay.jpg", quality=85)
    run.page.locator("#menu").click()
    run.wait("d.mode==='idle'")
    run.page.locator("#menu").click()
    run.wait("d.zone==='outside' && d.clear && d.frame>=4")


# --- I1.1 ----------------------------------------------------------------
def saves(new):
    item = "I1.1"
    run = new("saves-empty")
    d = run.open()
    assert not d["practice"] and d["col"] == 0 and d["goal"] == "rain" and not d["brief"] and not d["clear"]
    first = fields(run.snap()["save"])
    assert first is None or (first["flags"], first["col"], first["cleared"], first["items"]) == ([], 0, [], {}), first
    receipt(run)
    run.mark("receipt")
    before = fields(run.snap()["save"])
    d = run.open(expect="d.frame>=4 && d.side==='hemo'")
    after = fields(run.snap()["save"])
    assert before == after and after["flags"] == ["receipt"] and after["col"] == 0 and not d["practice"], (before, after)
    run.clean()
    ok(item, "實走", "空檔：正式存檔、0 Col、未簡報。接下半票後關閉重開，旗標 ['receipt']、0 Col 不變")
    run.close()

    def inject(name, edit, status, raw=None):
        run = new("saves-" + name)
        page = run.blank()
        doc = page.evaluate("import('/shared/aincrad-save/save.js').then(m=>m.createDefault(54,'Rin'))")
        text = raw or json.dumps(edit(doc) or doc, ensure_ascii=False)
        assert page.evaluate("t=>import('/shared/aincrad-save/save.js').then(m=>m.inspect(t).status)", text) == status
        assert page.evaluate(PUT, text)
        return run, text

    def gate(doc):
        doc["world_flags"] = {"flag_f054_sample": True}
        doc["floor054_world"] = {"scene": "boss", "checkpoint": "entry", "phase": "morning", "lift": True, "brake": True}

    run, text = inject("old-gate", gate, "ok")
    d = run.open(expect="d.frame>=20")
    assert d["zone"] == "tower" and d["z"] < -30 and d["brief"] and not d["route"] and not d["practice"] and d["col"] == 0, d
    assert run.snap()["save"] == text, "loading an older save must not write the missing flags"
    run.mark("door", "注入")
    ok(item, "注入", "舊版已過門（只有 sample，場景指向王房）：改停在雙扇門外，視為已簡報，載入後主檔逐位元組相同")
    run.use("bronze")
    run.page.wait_for_selector("#plan[data-step=blocked]:visible")
    run.page.keyboard.press("f")
    run.page.wait_for_selector("#plan[data-step=safe]:visible")
    run.page.keyboard.press("f")
    run.choose("邀小雨同行")
    run.wait("d.route==='raid'")
    run.speaker("阿斯特")
    run.mark("vanguard", "注入")
    run.dismiss()
    after = fields(run.snap()["save"])
    assert after["flags"] == ["raid", "sample"] and after["col"] == 0 and after["cleared"] == [], after
    assert "invitation" not in after["world"] and "firstDance" not in after["world"], after["world"]
    d = run.open(expect="d.frame>=4 && d.route==='raid'")
    assert fields(run.snap()["save"]) == after and d["zone"] == "boss"
    run.clean()
    ok(item, "注入", "同一份舊檔在門前實際補選前衛：旗標 ['raid','sample']，沒有追寫 brief、邀請函或首舞；重開仍是 raid")
    run.close()

    def done(doc):
        doc["world_flags"] = {"flag_f054_" + k: True for k in ("raid", "sample", "cleared")}
        doc["player"]["col"] = 1200
        doc["progression"].update(cleared_bosses=[54], unlocked_floors=[1, 55])
        doc["floor054_world"] = {"scene": "town", "checkpoint": "home", "phase": "evening", "reunited": True}

    run, text = inject("old-cleared", done, "ok")
    d = run.open(expect="d.frame>=20")
    assert d["clear"] and d["col"] == 1200 and not d.get("goal") and not d["practice"] and not d["equipped"], d
    assert run.page.locator("#questKicker").inner_text() == "QUEST COMPLETE"
    run.mark("town", "注入")
    replay_ball(run)
    d = run.mark("after-replay", "注入")
    assert d["col"] == 1200 and "firstDance" not in d["save"]
    assert run.snap()["save"] == text, "a replay must not write to a cleared save"
    d = run.open(expect="d.frame>=4 && d.clear")
    assert d["col"] == 1200 and run.snap()["save"] == text
    run.clean()
    ok(item, "注入", "舊版已通關（無首舞、無戰果表）：1,200 Col、QUEST COMPLETE。重看舞會中途離場後主檔逐位元組相同，沒有第二筆報酬或補寫首舞")
    run.close()

    def newer(doc):
        doc["schema_version"] = "2.0"
        doc["player"]["col"] = 4321
        doc["future_block"] = {"keep": "me"}

    for name, edit, status, raw, label in (
            ("unreadable", None, "unusable", '{"schema_version":"1.0","player":{"handle":"Rin","col":777', "無法讀取（截斷的 JSON）"),
            ("newer", newer, "readonly", None, "較新版本（schema 2.0，4,321 Col，未知欄位）")):
        run, text = inject(name, edit, status, raw)
        d = run.open()
        assert d["practice"] and d["col"] == 0 and d["goal"] == "rain", d
        run.toast("練習模式")
        receipt(run)
        d = run.mark("practice-receipt", "注入")
        assert run.snap()["save"] == text, "a save this build cannot use must stay as it is"
        d = run.open()
        assert d["practice"] and not d.get("side") and run.snap()["save"] == text
        run.clean()
        ok(item, "注入", label + "：自動改成練習模式，實際接了半票也只在記憶體；動作後與重開後主檔逐位元組相同，沒有被覆蓋")
        run.close()


# --- I1.2 ----------------------------------------------------------------
def dance(new):
    item = "I1.2"
    run = new("dance")
    run.open()
    to_rain(run)
    run.use("rain")
    assert "五個名字" in run.say()
    run.choose("接下前衛空缺")
    hall(run)
    run.page.locator("#rain").click()                       # start a dance, then walk out
    run.wait("d.mode==='rain'")
    if run.shots:
        run.page.screenshot(path=run.shots / "dance-unfinished.jpg", quality=85)
    run.page.locator("#menu").click()
    run.wait("d.mode==='idle'")
    run.page.locator("#menu").click()
    run.wait("d.zone==='outside' && d.brief && d.save?.invitation && d.frame>=4")
    run.toast("邀請函留在手上")
    d = run.mark("left-early")
    assert not d["save"].get("firstDance") and not d["route"] and d["col"] == 0
    d = run.open(expect="d.frame>=4 && d.brief && d.save?.invitation")
    stored = fields(run.snap()["save"])
    assert not d["save"].get("firstDance") and d["goal"] == "rain" and stored["flags"] == ["brief"], (d["save"], stored)
    ok(item, "實走", "先舞後離席：與小雨起舞後按回城。邀請函還在、首舞未記、未選路線、0 Col；關閉重開相同，旗標只有 ['brief']")

    to_rain(run)
    run.use("rain")                                         # the invitation leads straight back in
    hall(run)
    run.page.locator("#boat").click()
    run.wait("d.mode==='boat'")
    for line in ("下一槍", "舟自己的名字"):
        run.page.locator("#next").click()
        run.page.wait_for_function("s=>document.querySelector('#line').innerText.includes(s)", arg=line)
    run.page.locator("#next").click()
    run.wait("d.mode==='end' && d.phase===1 && d.age>3.25", 180000)
    run.page.locator("#return").click()
    run.wait("d.zone==='outside' && d.save?.firstDance==='boat' && d.brief && !document.querySelector('#plan').hidden")
    d = run.mark("danced-with-zhou")
    stored = fields(run.snap()["save"])
    assert not d["route"] and d["col"] == 0 and stored["flags"] == ["brief"] and stored["world"]["firstDance"] == "boat"
    run.page.keyboard.press("Escape")
    d = run.open(expect="d.frame>=4 && d.brief && !d.route && d.save?.firstDance==='boat'")
    ok(item, "實走", "再入場與舟跳完：首舞 boat 寫進 world，路線旗標仍空（舞伴與前衛分開記）、0 Col；重開相同")

    # Two tabs reach the roster choice. The first picks Rain, the stale one picks Oak.
    other = run.tab(expect="d.frame>=4 && d.save?.firstDance==='boat'")
    for page in (run.page, other):
        with run.on(page):
            to_rain(run)
            run.use("rain")
            page.wait_for_selector("#plan[data-step=blocked]:visible")
            page.keyboard.press("f")
            page.wait_for_selector("#plan[data-step=safe]:visible")
            page.keyboard.press("f")
            page.locator("#dialog[open] #answers button", has_text="邀小雨同行").wait_for()
    run.page.bring_to_front()
    run.choose("邀小雨同行")
    run.wait("d.route==='raid' && d.goal==='arch'")
    assert "花冠門" in run.say()
    run.mark("tab-a-raid")
    with run.on(other):
        run.choose("和樫同行")
        run.wait("d.route==='raid'")
        run.toast("已同步其他分頁的進度")
        d = run.mark("tab-b-stale-teach")
        assert d["save"]["firstDance"] == "boat" and d["col"] == 0
    other.close()
    run.page.bring_to_front()
    stored = fields(run.snap()["save"])
    assert stored["flags"] == ["brief", "raid"] and stored["world"]["firstDance"] == "boat" and stored["col"] == 0, stored
    d = run.open(expect="d.frame>=4 && d.route==='raid'")
    assert d["save"]["firstDance"] == "boat" and d["goal"] == "arch" and fields(run.snap()["save"]) == stored
    run.clean()
    ok(item, "實走", "交換出擊人選：甲頁邀小雨，乙頁用舊畫面改選樫。乙頁顯示已同步，兩頁都是 raid，旗標 ['brief','raid'] 沒有 teach，首舞仍是 boat、0 Col")
    PENDING.append("I1.2 重看舞會不寫第二次報酬：實走證據在 boss-walk，注入證據在 saves 的舊版已通關")
    run.close()


# --- I1.3 ----------------------------------------------------------------
# 共用存檔遇到儲存錯誤會當場再試一次，兩次都失敗才回報給樓層。
TRIES = 2


def refuse(run, label, n):
    """Arm one refused save (the write and its one built-in retry), press the button, show nothing was written."""
    before, shown = run.snap()["save"], run.state()
    run.page.evaluate(f"window.__f054fail={TRIES}")
    run.choose(label)
    run.speaker("進度尚未寫入")
    assert run.answers() == ["重試", "重讀上次存檔"], run.answers()
    run.wait(f"d.frame>={run.state()['frame'] + 2}")        # the metrics are a frame behind the dialog on a fast GPU
    d = run.mark(f"refused-{n}", "模擬錯誤")
    assert run.page.evaluate("[window.__f054fail,window.__f054failed]") == [0, TRIES * n]
    assert run.snap()["save"] == before, "a refused write left bytes behind"
    assert (d["col"], d["coat"], d.get("side")) == (shown["col"], shown["coat"], shown.get("side")), (d, shown)
    return fields(before)


def sleeve(new):
    item = "I1.3"
    # Order A: Hemo's cuff, the latch, Baicen, then share the coat. Every write is refused once and retried.
    run = new("sleeve-hemo-first", [FAIL])
    run.open()
    receipt(run)
    sheet.pick_up(run, wrong_first=False)
    sheet.to_town(run)
    run.go(z=sheet.SILL[1])
    run.go(x=sheet.SILL[0])
    run.use("window")
    run.say()
    run.choose("只墊會響的木框")
    run.wait("d.action!=='window'")
    run.go(x=0)
    run.go(z=-4.3)
    run.clean()
    run.use("hemo")
    assert "還是來找我試衣" in run.say()
    run.choose("桂花攤試袖")
    run.choose("向外反摺兩道")
    was = refuse(run, "摺好收衣", 1)
    assert "short" not in was["flags"] and was["col"] == 0
    run.choose("重試")
    run.wait("d.side==='baicen'")
    ok(item, "模擬錯誤", "先禾沫：交衣（short）第一次寫入被拒，主檔位元組、0 Col、支線目標都沒變；按重試一次成功")
    run.use("hemo")
    assert "留一掌寬" in run.say()
    was = refuse(run, "等到傍晚，交還木栓", 2)
    assert "sheet" not in was["flags"] and was["col"] == 0
    run.choose("重試")
    run.wait("d.col===160")
    run.page.wait_for_function("()=>window.southBeats.some(r=>r&&r[0]===2)", timeout=30000)
    run.page.wait_for_selector("#south-reply", state="detached", timeout=30000)
    run.use("hemo")
    assert "留一掌寬" not in run.say() and "交還木栓" not in "".join(run.answers())
    run.dismiss()
    assert run.state()["col"] == 160
    ok(item, "模擬錯誤", "交木栓（sheet）第一次寫入被拒，仍是 0 Col；重試一次後 160 Col，再找禾沫沒有第二次交還")
    run.go(z=-14.3)
    run.use("baicen")
    run.say()
    run.choose("放下兩摺")
    run.choose("放進花冠鋪回籃")
    run.wait("d.side==='shuo'")
    run.go(z=DESK)
    run.use("shuo")
    run.speaker("交班桌")
    run.choose("輪穿 · 守燈小徑")
    was = refuse(run, "確定交票", 3)
    assert not {"shared", "split"} & set(was["flags"]) and was["col"] == 160
    run.choose("重試")
    run.wait("d.col===1010 && d.coat && !d.side")
    run.mark("shared")
    run.dismiss()
    d = run.open(expect="d.frame>=4 && d.coat")
    now = fields(run.snap()["save"])
    assert d["col"] == 1010 and "shared" in now["flags"] and "split" not in now["flags"], now
    assert now["flags"] == sorted(["receipt", "short", "long", "shared", "folded", "sheet"]), now["flags"]
    run.go(z=DESK)
    run.use("shuo")
    assert "只能選一次" not in run.page.locator("#eyebrow").inner_text() and "一整塊餅" in run.say()
    ok(item, "模擬錯誤", "交票（輪穿）第一次寫入被拒，160 Col、未完成；重試後 1,010 Col。重開後旗標有 shared 沒有 split，朔姨不再給選項")
    run.close()

    # Order B: Baicen first. A refused "share" is abandoned by reloading, then the coat is split.
    run = new("sleeve-baicen-first", [FAIL])
    run.open()
    receipt(run)
    run.go(z=-14.3)
    run.use("baicen")
    run.say()
    run.choose("放下兩摺")
    run.choose("摺好收衣")
    run.wait("d.save.phase==='afternoon' && d.side==='hemo'")
    run.go(z=-4.3)
    run.use("hemo")
    run.say()
    run.choose("向外反摺兩道")
    run.choose("放進花冠鋪回籃")
    run.wait("d.side==='shuo'")
    run.go(z=DESK)
    run.clean()
    run.use("shuo")
    run.speaker("交班桌")
    run.choose("輪穿 · 守燈小徑")
    was = refuse(run, "確定交票", 1)
    assert was["flags"] == ["long", "receipt", "short"] and was["col"] == 0
    run.choose("重讀上次存檔")
    run.wait("d.frame>=4 && d.side==='shuo' && !d.coat && d.t<30", 150000)
    assert fields(run.snap()["save"]) == was
    other = run.tab(expect="d.frame>=4 && d.side==='shuo' && !d.coat")
    for page, label in ((run.page, "剪兩領 · 旅店折價"), (other, "輪穿 · 守燈小徑")):
        with run.on(page):                                  # both tabs stop on the confirmation
            run.go(z=DESK)
            run.use("shuo")
            run.speaker("交班桌")
            run.choose(label)
            page.wait_for_function("()=>document.querySelector('#eyebrow').textContent.includes('只能選一次')")
    run.page.bring_to_front()
    run.choose("確定交票")
    run.wait("d.col===850 && d.coat && !d.side")
    run.mark("split")
    run.dismiss()
    with run.on(other):
        run.choose("確定交票")                               # the stale tab confirms the other ending
        run.toast("已同步其他分頁的進度")
        d = run.mark("stale-share")
        assert d["col"] == 850 and d["coat"]
    other.close()
    run.page.bring_to_front()
    d = run.open(expect="d.frame>=4 && d.coat")
    now = fields(run.snap()["save"])
    assert d["col"] == 850 and now["flags"] == ["long", "receipt", "short", "split"], now
    ok(item, "模擬錯誤", "先柏岑：輪穿的交票被拒後選重讀上次存檔，主檔必要欄位不變；改選剪兩領一次成功，850 Col。另一分頁用舊畫面確認輪穿：顯示已同步，仍是 850 Col，旗標只有 split 沒有 shared")
    run.close()


# --- I1.4 ----------------------------------------------------------------
def creel(new):
    item = "I1.4"
    run = new("creel")
    run.open()
    keep_photo(run, "已收入旅店相簿")
    assert run.snap()["album"] == 1
    run.go(z=7.5)
    run.go(x=-2.3)
    run.stall("garden")
    run.job("pick:dawn")
    run.said("朝霞桂 × 2")
    run.dismiss()
    run.go(x=1.5)
    run.go(z=sheet.DOOR[1])
    run.go(x=sheet.DOOR[0])
    run.use("inn")
    run.wait("d.zone==='inn'")
    a, b = run.page, run.tab(expect="d.frame>=4 && d.zone==='inn'")
    for page in (a, b):
        with run.on(page):
            run.stall("inn")                                # both tabs now list two laurels, no bowls
    start = bag(run.snap())
    assert start["dawn"] == 2 and "soup" not in start, start
    seen = [start]

    def cook(page, made):
        with run.on(page):
            run.job("cook:soup")
            run.job("assist")
            run.said("朝霞花羹" if made else "花籃有變動")
            seen.append(bag(run.snap()))
            print("INV", "A" if page is a else "B", "made" if made else "stale", json.dumps(seen[-1], ensure_ascii=False), flush=True)
            return seen[-1]

    one = cook(a, True)
    assert (one["dawn"], one["soup"], one["rev"]) == (1, 1, start["rev"] + 1), one
    stale = cook(b, False)                                  # B still showed two laurels
    assert stale == one, "the stale list must not cook or consume"
    with run.on(b):
        if run.shots:
            b.screenshot(path=run.shots / "creel-b-stale.jpg", quality=85)
        assert b.locator(f'{LIFE} [data-job="cook:soup"]').is_enabled() and "× 1" in b.locator(f'{LIFE} [data-job="eat:soup"]').inner_text()
    two = cook(b, True)                                     # the refreshed list works at once
    assert (two.get("dawn", 0), two["soup"]) == (0, 2), two
    again = cook(a, False)                                  # A still showed one laurel
    assert again == two, "no negative stock, no third bowl"
    with run.on(a):
        if run.shots:
            a.screenshot(path=run.shots / "creel-a-stale.jpg", quality=85)
        assert a.locator(f'{LIFE} [data-job="cook:soup"]').is_disabled() and "× 2" in a.locator(f'{LIFE} [data-job="eat:soup"]').inner_text()
    ok(item, "實走", f"兩分頁同開廚房（朝霞桂 2）。甲煮一碗後乙用舊清單下鍋：花籃有變動，庫存仍是朝霞桂 1、花羹 1。"
       f"乙重新整理後的清單可立刻再煮（朝霞桂 0、花羹 2）；甲再用舊清單下鍋被拒，庫存不變，沒有負數或第三碗。rev {start['rev']}→{two['rev']}")
    with run.on(b):
        hp = run.state()["hp"]
        run.job("eat:soup")
        run.said("已回滿")
    with run.on(a):
        run.job("eat:soup")                                 # A still showed two bowls
        a.wait_for_function("()=>document.querySelector('#laurel-life [data-job=\"eat:soup\"]')?.textContent.includes('× 1')")
        assert "花籃有變動" in a.locator(f"{LIFE} output").inner_text()
        assert bag(run.snap())["soup"] == 1
        run.job("eat:soup")                                 # and its refreshed list can eat
        a.wait_for_function("()=>document.querySelector('#laurel-life [data-job=\"eat:soup\"]')?.textContent.includes('× 0')")
        assert "已回滿" in a.locator(f"{LIFE} output").inner_text()
    end = bag(run.snap())
    seen.append(end)
    assert not end.get("soup") and not end.get("dawn") and end["tickets"] == start["tickets"], end
    assert all(v >= 0 for row in seen for v in row.values()), seen
    for page in (a, b):
        with run.on(page):
            run.dismiss()
            run.free()
            assert run.state()["hp"] == hp
    ok(item, "實走", "兩頁搶同一碗：乙吃掉一碗後，甲的舊清單（× 2）按享用被拒並改顯示 × 1，再按一次才吃到。最後花羹 0、朝霞桂 0、花票不變，全程沒有負值；兩頁關掉對話後都能走動")

    def shown(page, text):
        page.wait_for_function("s=>document.querySelector('#inn-album figcaption')?.textContent.includes(s)", arg=text)

    for page in (a, b):
        with run.on(page):
            page.keyboard.press("v")
            shown(page, "1 / 1")
    for page in (a, b):                                     # B still shows the print A has just removed
        with run.on(page):
            page.locator('#inn-album [data-print="delete"]').click()
            page.locator('#inn-album [data-print="confirm"]').click()
            shown(page, "相簿還空著")
            assert run.snap()["album"] == 0
            if run.shots:
                page.screenshot(path=run.shots / ("creel-album-" + ("a" if page is a else "b-stale") + ".jpg"), quality=85)
            run.dismiss()
            run.go(x=0)                                     # back from the earlier side step, away from the tables
    b.close()
    run.clean()
    ok(item, "實走", "相簿：街上合照收入一張（按鈕收過即停用，相簿 1 張）。兩頁在旅店同開相簿都是 1 / 1，甲移除後乙用舊畫面再移除同一張："
       "沒有錯誤，兩頁都顯示相簿還空著，相簿 0 張，關掉後都能走動")
    run.close()


# --- I1.5 ----------------------------------------------------------------
def boss(new):
    """Transaction replay on real browser storage. Not a fight and not a balance check."""
    item = "I1.5"
    for last in (False, True):
        run = new("boss-last" if last else "boss-nolast")
        out = run.blank().evaluate(REPLAY, last)
        print(run.name, json.dumps(out, ensure_ascii=False), flush=True)
        won, repeat = out["steps"][5], out["steps"][6]
        assert won == ["cleared", True, 1200] and repeat == ["cleared", False, 1200], out["steps"]
        assert out["col"] == 1200 and out["cuffs"] == last and not out["equipped"]
        assert out["exp"] == round(2000 * 12000 / 25200 * (1.15 if last else 1))
        d = run.open(expect="d.frame>=20 && d.clear")
        stored = fields(run.snap()["save"])
        assert d["col"] == 1200 and stored["col"] == 1200 and stored["cleared"] == [54] and stored["exp"] == out["exp"], stored
        assert stored["items"] == ({GUARDS: 1} if last else {}) and stored["bonuses"] == ([GUARDS] if last else []), stored
        assert stored["accessory"] is None and not d["equipped"]
        run.page.keyboard.press("Escape")
        run.speaker("月桂城")
        assert "1200 Col" in run.text()
        gear = [a for a in run.answers() if "護腕" in a]
        assert len(gear) == (1 if last else 0), run.answers()
        run.mark("menu", "注入")
        if last:
            run.choose("檢視月桂護腕")
            run.choose("佩戴")
            run.wait("d.equipped")
            run.mark("worn", "注入")
            d = run.open(expect="d.frame>=4 && d.clear && d.equipped")
            now = fields(run.snap()["save"])
            assert d["col"] == 1200 and now["accessory"] == GUARDS and now["items"] == {GUARDS: 1} and now["col"] == 1200, now
        run.clean()
        ok(item, "注入", (f"交易重播・六人隊由玩家尾刀：首勝 +1,200 Col，第二次 cleared 回 false 仍 1,200；EXP {out['exp']}，護腕 ×1 與尾刀紀錄入檔，"
                        "選單可檢視並佩戴，重開後飾品欄是護腕、Col 不變" if last else
                        f"交易重播・六人隊由隊友尾刀：首勝 +1,200 Col，第二次 cleared 回 false 仍 1,200；EXP {out['exp']}，"
                        "物品欄空、無尾刀紀錄，選單沒有護腕按鈕"))
        run.close()
    PENDING.append("I1.5 注入欄只證明交易規則，不是戰鬥或平衡驗證；隊友尾刀的實戰證據在 boss-walk-six")


class Six:
    """check-demo's page with two keys rerouted, both real input: at the doors the party of six is clicked instead
    of the duo, and in the last phase the sword is held back so a teammate lands the final blow. All else passes through."""

    def __init__(self, page):
        self._page, self.keyboard, self.up = page, self, page.keyboard.up

    def __getattr__(self, name):
        return getattr(self._page, name)

    def boss(self):
        return json.loads(self._page.locator("#world").get_attribute("data-metrics")).get("boss")

    def press(self, key, **options):
        six = self._page.locator("#dialog[open] #answers button", has_text="六人小隊")
        if key == "f" and six.count():
            return six.click()
        self._page.keyboard.press(key, **options)

    def down(self, key):
        if key != "l" or (self.boss() or {}).get("phase") != 3:
            return self._page.keyboard.down(key)
        # Each phase is 8,400 HP. A light cut (J) takes 2,240 and lands .2 s after the key, a teammate's cut takes 610
        # every 1.43 s. Hold J only while neither this cut nor a teammate's landing first can leave the kill to the
        # player, then stand and watch. check-demo keeps waiting for the kill and for an unhurt player.
        held = False
        while (b := self.boss()) and b["move"] == "stun":
            left = round(b["ratio"] * 25200)
            cut = left > 2240 + 610
            print("six", left, "cut" if cut else "hold", "party", b["raid"]["aiDamage"], flush=True)
            if cut != held:
                (self._page.keyboard.down if cut else self._page.keyboard.up)("j")
                held = cut
            try:
                self._page.wait_for_function(
                    "r=>{const b=JSON.parse(document.querySelector('#world').dataset.metrics).boss;return !b||b.move!=='stun'||b.ratio<r}",
                    arg=b["ratio"], timeout=1500)
            except Exception:
                pass                                         # nothing landed yet, look again
        if held:
            self._page.keyboard.up("j")


def boss_walk(new, six=False):
    """The existing check-demo walk to a real first clear, then the stored money and gear."""
    item, last, hurt = "I1.5", not six, False
    demo = load("check-demo")
    options = argparse.Namespace(shops_only=False, parade=False, lake_only=False, cross=False, relay=False, stairs=False,
                                 encore=last, bait=False, vista=False, compact=False)
    for attempt in (1, 2):
        run = new("boss-walk-six" if six else "boss-walk")
        run.size = (865, 495)
        run.launch()
        stills = run.shots and run.shots / run.name
        if stills:
            stills.mkdir(exist_ok=True)
        try:
            demo.play(Six(run.page) if six else run.page, run.origin, "none", stills, "raid", False, None, "after", options)
            break
        except Exception as error:
            if six and str(error) == "Expected a damage-free raid":
                # check-demo sidesteps the duo's centre-line thrust. With six the thrust follows its target, so the
                # walk takes a hit. Its own claim fails, the fight is still won. Carry on from the victory card.
                hurt = True
                break
            first = "d.frame>=4 && d.goal==='rain'" in str(error) or not run.page.locator("#world").get_attribute("data-metrics")
            if attempt == 2 or not first:
                raise
            print("boss-walk stayed on the loading card, starting again", flush=True)
            run.close()
    if hurt:
        assert "討伐" in run.page.locator("#speaker").inner_text()
        card, hp = run.text(), run.state()["hp"]
        print("boss-walk-six victory card:", card.replace("\n", " / "), "| HP", hp, flush=True)
        assert "1,200 Col" in card and "最後一擊" in card and "尾刀獎勵" not in card and hp > 0, card
        if stills:
            run.page.screenshot(path=stills / "none-clear.jpg", quality=92)
        run.page.keyboard.press("f")                        # back to Laurel City, as check-demo does next
        run.wait("d.zone==='outside' && d.clear && !d.goal")
        run.page.wait_for_selector("dialog[open]")
        run.dismiss()
    d = run.state()
    stored = fields(run.snap()["save"])
    print("boss-walk stored", json.dumps(stored, ensure_ascii=False), flush=True)
    result = stored["world"]["result"]
    assert d["col"] == 1200 and stored["col"] == 1200 and stored["cleared"] == [54]
    assert stored["items"] == ({GUARDS: 1} if last else {}) and stored["bonuses"] == ([GUARDS] if last else []), stored
    assert stored["accessory"] == (GUARDS if last else None) and d["equipped"] == last
    assert stored["world"]["firstDance"] == "rain" and result["playerLast"] is last and result["size"] == (6 if six else 2)
    assert result["playerDamage"] + result["aiDamage"] == 25200 and (result["aiDamage"] > 0) == six, result
    assert stored["exp"] == result["exp"] == round(2000 * result["playerDamage"] / 25200 * (1.15 if last else 1)), stored
    assert {"brief", "raid", "sample", "cleared"} <= set(stored["flags"]) and "teach" not in stored["flags"]
    if six:
        run.page.keyboard.press("Escape")
        run.speaker("月桂城")
        assert "1200 Col" in run.text() and not [a for a in run.answers() if "護腕" in a], run.answers()
        run.mark("menu")
        run.dismiss()
        ok(item, "實走", f"check-demo 的 raid 走法改選六人小隊，第三階段收劍讓隊友收尾：1,200 Col、EXP {stored['exp']}"
           f"（玩家傷害 {result['playerDamage']}、隊友 {result['aiDamage']}）、物品欄空、無尾刀紀錄、選單沒有護腕。"
           + ("check-demo 的閃避是照雙人寫的，六人時主角中了一槍，它自己的「零傷」斷言失敗，本測試從討伐對話接手。" if hurt else "")
           + "打法是為了讓出尾刀而寫，不是平衡驗證")
    else:
        ok(item, "實走", f"check-demo 的 raid・encore 走法打到王（雙人，玩家尾刀）：1,200 Col、EXP {stored['exp']}、護腕 ×1 已佩戴、首舞 rain；"
           "回城、第二支舞、回憶舞會後仍是 1,200 Col")
    raw = run.snap()["save"]
    replay_ball(run)
    assert run.state()["col"] == 1200 and run.snap()["save"] == raw, "a replay wrote to the save"
    d = run.open(expect="d.frame>=4 && d.clear" + (" && d.equipped" if last else ""))
    assert d["col"] == 1200 and d["equipped"] == last and fields(run.snap()["save"]) == stored
    ok(item, "實走", "通關後再進舞廳起舞、中途離場：主檔逐位元組相同，沒有第二筆 1,200；關閉重開後金錢、" + ("護腕、首舞相同" if last else "空的飾品欄、首舞相同"))
    run.close()


# --- I1.6 ----------------------------------------------------------------
def nostore(new):
    item = "I1.6"
    run = new("nostore")
    run.open()
    receipt(run)
    run.go(z=7.5)
    run.go(x=-2.3)
    run.stall("garden")
    run.job("pick:dawn")
    run.said("朝霞桂 × 2")
    run.dismiss()
    run.clean()
    formal = run.snap()
    assert fields(formal["save"])["flags"] == ["receipt"] and bag(formal)["dawn"] == 2 and formal["album"] is None

    def shop(label, column):
        d = run.state()
        assert d["practice"] and not d.get("side") and d["col"] == 0, d
        keep_photo(run, "僅本次練習保留")
        run.go(x=.5)
        run.go(z=-4.2)
        run.stall("market")
        text = run.page.locator(f"{LIFE} main").inner_text()
        assert "花票 × 4" in text, text                    # a new purse, not the formal basket
        run.job("buy:fish")
        run.said("鮮魚 +1")
        assert "花票 × 1" in run.page.locator(f"{LIFE} main").inner_text()
        run.mark(label, column)
        run.dismiss()
        run.free()
        run.page.keyboard.press("Escape")
        run.speaker("月桂城")
        assert "PRACTICE" in run.page.locator("#eyebrow").inner_text() and "練習模式" in run.text()
        run.choose("回到存檔")

    run.open("&practice=1")
    run.toast("練習模式")
    shop("practice-stall", "實走")
    run.wait("d.frame>=4 && d.practice===false && d.side==='hemo' && d.t<30", 150000)
    assert run.snap() == formal, "practice wrote to the formal profile"
    run.clean()
    ok(item, "實走", "練習模式：合照只留本次練習；桂花攤從 4 張花票買鮮魚剩 1 張，看不到正式花籃；關掉對話可走動，選單按回到存檔回到正式檔（半票仍在）。"
       "正式檔的主檔、花籃、相簿、localStorage 逐項相同")

    run.open(init=[NOSTORE])
    run.toast("練習模式")
    shop("nostore-stall", "模擬錯誤")
    run.wait("d.frame>=4 && d.practice===true && d.t<30", 150000)    # still no storage, still playable
    run.free()
    print(run.name, "messages while storage was unavailable:", run.problems, flush=True)
    run.problems.clear()
    d = run.open(init=[], expect="d.frame>=4 && d.side==='hemo'")
    assert not d["practice"] and run.snap() == formal, "the session without storage changed the formal profile"
    run.clean()
    ok(item, "模擬錯誤", "IndexedDB 打不開：自動進練習模式，合照只留本次、桂花攤照樣買賣並能回到遊戲；按回到存檔仍是可玩的練習。"
       "恢復儲存後重開，正式檔逐項相同、半票與朝霞桂 2 都在")
    run.close()


ROUTES = {"saves": saves, "dance": dance, "sleeve": sleeve, "creel": creel, "boss": boss, "nostore": nostore,
          "boss-walk": boss_walk, "boss-walk-six": partial(boss_walk, six=True)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", nargs="+", choices=list(ROUTES))
    parser.add_argument("--docs", type=Path, default=HERE.parents[2] / "docs", help="served tree, e.g. the untouched baseline")
    parser.add_argument("--shots", type=Path)
    parser.add_argument("--gpu", action="store_true", help="ANGLE D3D11 instead of SwiftShader")
    args = parser.parse_args()
    if args.gpu:
        sheet.GPU[:] = D3D11                     # every Run reads this list when it launches
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    failed, times = [], {}
    with sheet.Server(("127.0.0.1", 0), partial(sheet.Quiet, directory=str(args.docs.resolve()))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        print("serving", args.docs.resolve(), "| launch args", " ".join(sheet.GPU), flush=True)
        try:
            for name in args.only or ROUTES:
                runs, began = [], time.time()

                def new(label, init=()):
                    runs.append(Run(pw, origin, label, args.shots, init))
                    return runs[-1]
                try:
                    ROUTES[name](new)
                    print("PASS", name, flush=True)
                except Exception as error:
                    failed.append(name)
                    run = runs[-1] if runs else None
                    print("FAIL", name, type(error).__name__, str(error)[:1500], flush=True)
                    if run and run.page and not run.page.is_closed():
                        print(json.dumps(run.log[-12:], ensure_ascii=False))
                        print(run.page.locator("body").inner_text()[:500], run.page.locator("#world").get_attribute("data-metrics"), run.problems)
                        if args.shots:
                            run.page.screenshot(path=args.shots / f"{run.name}-failure.png")
                    if name.startswith("boss-walk"):
                        print("待驗  I1.5 實走到王未完成，以上是停住的位置", flush=True)
                finally:
                    for run in runs:
                        run.close()
                    times[name] = round(time.time() - began)
        finally:
            server.shutdown()
    for column in ("實走", "注入", "模擬錯誤"):
        print(f"\n== {column} ==")
        for item, col, text in LEDGER:
            if col == column:
                print(f"{item}  {text}")
    print("\n== 未涵蓋 ==")
    for text in PENDING:
        print(text)
    print("\n耗時（秒）", json.dumps(times, ensure_ascii=False), "FAILED " + " ".join(failed) if failed else "ALL PASS")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
