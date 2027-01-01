# MIT · ai_assisted: true · human_reviewed: true
"""F054 一命挑戰（試驗，?onelife=1）。入口、正式存檔隔離、倒下、撤退、放棄、重讀、雙分頁、拒寫、同幀。

需 Playwright 與 Chromium，僅供本機驗收。每個情境用全新的暫存瀏覽器資料夾，只用合成存檔，絕不讀取
使用者真實的瀏覽器資料。遊戲內動作一律是鍵盤或滑鼠事件。輸出每一行都標欄位：

    實走        正常鍵鼠操作得到的結果
    注入        用頁面腳本寫入合成存檔，或攔下 one-life.js 把控制器露出來（只有 sameframe 用）
    模擬錯誤    攔截挑戰檔的寫入交易、拿掉 Web Locks，或讓挑戰檔打不開
    唯讀探針    用頁面腳本讀隔離資料夾裡的 IndexedDB 與 localStorage，只讀不寫

    python -B floors/floor-054/tests/check-054-onelife.py --gpu --shots ../out/onelife
    python -B floors/floor-054/tests/check-054-onelife.py --only gate tabs

預設是 SwiftShader 軟體算圖，--gpu 換成 D3D11。斷言與算圖方式無關。
death 站在花庭甲旁不防禦直到倒下，是簡化的測試走法，不代表平衡已驗證。
"""
import argparse
import json
import sys
import time
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import importlib.util


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), HERE / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


tx = load("check-054-transactions")
sheet = tx.sheet
DB = "laurel-054-one-life-v1"
LEDGER, PENDING = [], []
GATE, ORPHAN, BUSY, SHUT = "一命挑戰", "上一趟沒有正常結束", "另一個分頁正在挑戰中", "入口關閉"
GO, BACK = "確認出發", "回到一般遊戲"

# 唯讀探針。挑戰檔不存在時不開啟，免得憑空建立。__f054quiet 讓下面的監看略過探針自己的開啟。
BOOK = """async()=>{window.__f054quiet=1;try{
  if(!(await indexedDB.databases()).some(d=>d.name==='%s'))return null;
  return await new Promise((res,rej)=>{const r=indexedDB.open('%s');r.onerror=()=>rej(r.error);
    r.onsuccess=()=>{const db=r.result;if(!db.objectStoreNames.contains('night')){db.close();return res(null)}
      const q=db.transaction('night').objectStore('night').get('ledger');
      q.onsuccess=()=>{db.close();res(q.result??null)};q.onerror=()=>{db.close();rej(q.error)}}})
  }finally{window.__f054quiet=0}}""" % (DB, DB)
# 監看。這一頁實際開了哪些資料庫、寫了哪些 localStorage／sessionStorage、開了哪些頻道與鎖，邊跑邊交回 Python。
WATCH = """(()=>{const say=(kind,name)=>{if(!window.__f054quiet)window.__f054io?.(kind+' '+name)};
  const open=IDBFactory.prototype.open;IDBFactory.prototype.open=function(n,...r){say('idb.open',n);return open.call(this,n,...r)};
  const drop=IDBFactory.prototype.deleteDatabase;IDBFactory.prototype.deleteDatabase=function(n,...r){say('idb.delete',n);return drop.call(this,n,...r)};
  const kind=s=>s===window.localStorage?'local':'session';
  for(const m of ['setItem','removeItem','clear']){const real=Storage.prototype[m];
    Storage.prototype[m]=function(...a){say(kind(this)+'.'+m,a[0]??'');return real.apply(this,a)}}
  if(window.BroadcastChannel){const BC=window.BroadcastChannel;
    window.BroadcastChannel=class extends BC{constructor(n){say('channel',n);super(n)}}}
  if(window.LockManager){const real=LockManager.prototype.request;
    LockManager.prototype.request=function(n,...r){say('lock',n);return real.call(this,n,...r)}}
  addEventListener('storage',e=>say('storage-event',e.key))})()"""
# 模擬錯誤。只擋挑戰檔的寫入交易，armed 幾次就失敗幾次。
FAIL = """(()=>{window.__f054fail=0;window.__f054failed=0;const real=IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction=function(stores,mode,...rest){
    if(mode==='readwrite'&&this.name==='%s'&&window.__f054fail>0){window.__f054fail--;window.__f054failed++;
      throw new DOMException('simulated write failure','QuotaExceededError')}
    return real.call(this,stores,mode,...rest)}})()""" % DB
HIDE = """(()=>{const h=%s;if(h){Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});
  Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'})}
  else{delete document.hidden;delete document.visibilityState}
  document.dispatchEvent(new Event('visibilitychange'))})()"""
NOLOCKS = "Object.defineProperty(Navigator.prototype,'locks',{get:()=>undefined})"
NOBOOK = """(()=>{const open=IDBFactory.prototype.open;IDBFactory.prototype.open=function(n,...r){
  if(n==='%s')throw new DOMException('simulated: trial file blocked','SecurityError');return open.call(this,n,...r)}})()""" % DB
# 注入。直接寫一份挑戰檔（測壞檔與較新格式）。
PUTBOOK = """doc=>new Promise((res,rej)=>{const r=indexedDB.open('%s',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('night');r.onerror=()=>rej(r.error);
  r.onsuccess=()=>{const db=r.result,t=db.transaction('night','readwrite');t.objectStore('night').put(doc,'ledger');
    t.oncomplete=()=>{db.close();res(true)};t.onerror=t.onabort=()=>rej(t.error)}})""" % DB


def ok(item, column, text):
    LEDGER.append((item, column, text))
    print(f"OK   {item} [{column}] {text}", flush=True)


class Run(tx.Run):
    size = (1280, 720)

    def __init__(self, pw, origin, name, shots, init=()):
        super().__init__(pw, origin, name, shots, [WATCH, *init])
        self.io = []

    def launch(self):
        super().launch()
        self.context.expose_function("__f054io", lambda text: self.io.append(text))

    def watch(self, page):
        page = super().watch(page)
        page.set_default_timeout(60000)
        return page

    # --- 入口 ---------------------------------------------------------------
    def gate(self, query="", page=None, title=GATE):
        """Open the trial entrance. No game frame exists until the player confirms."""
        if page is None:
            if not self.context:
                self.launch()
            page = self.page
        page.goto(self.url("&onelife=1" + query))
        page.wait_for_function(
            "s=>document.querySelector('#dialog[open] #speaker')?.textContent.includes(s)", arg=title)
        return page

    def title(self, page=None):
        return (page or self.page).locator("#dialog[open] #speaker").inner_text()

    def buttons(self, page=None):
        return (page or self.page).locator("#dialog[open] #answers button").all_inner_texts()

    def depart(self):
        self.choose(GO)
        self.wait("d.frame>=4", 150000)
        if not tx.TOLD:
            name = self.page.evaluate(tx.RENDERER)
            tx.TOLD.append(print("WebGL Renderer =", name, flush=True))
            if "--use-angle=d3d11" in sheet.GPU and any(w in name.lower() for w in ("swiftshader", "llvmpipe", "basic render", "unknown")):
                raise SystemExit("STOP --gpu 要求硬體算圖，但實際的 WebGL Renderer 是「" + name + "」")
        return self.state()

    def begin(self, query=""):
        self.gate(query)
        return self.depart()

    def book(self, page=None):
        return (page or self.page).evaluate(BOOK)

    def snap(self):
        """The read-only probe opens the stores it compares. Keep those opens out of the page's own record."""
        self.page.evaluate("window.__f054quiet=1")
        try:
            return super().snap()
        finally:
            self.page.evaluate("window.__f054quiet=0")

    def ended(self, title, stage, rev=2):
        """The locked result dialog, the ledger row and a frozen world."""
        self.speaker(title)
        assert self.buttons() == ["回挑戰整備", BACK], self.buttons()
        assert self.page.locator("#close").is_hidden(), "a result must not be dismissible"
        book = self.book()
        assert (book["stage"], book["rev"]) == (stage, rev), book
        a = self.state()
        self.page.keyboard.press("Escape")
        self.page.keyboard.down("w")
        self.page.wait_for_timeout(600)
        self.page.keyboard.up("w")
        b = self.state()
        assert self.page.locator("#dialog[open]").count() and (a["x"], a["z"], a["hp"]) == (b["x"], b["z"], b["hp"]), (a, b)
        return book

    def retreat(self):
        """Walk back to the marked point inside the north gate and ask to retreat."""
        self.go(0, -13.6)
        self.use("trial-retreat")
        self.speaker("安全撤退")

    def quiet(self, allowed=()):
        """This page opened the trial file and its lock only. No shared save, side store, channel or web storage."""
        extra = sorted(set(e for e in self.io if e not in (f"idb.open {DB}", f"lock {DB}:live", *allowed)))
        assert not extra, extra

    def shot(self, name):
        if self.shots:
            self.page.screenshot(path=self.shots / f"{self.name}-{name}.png")


# --- 情境 ------------------------------------------------------------------
def off(new):
    """開關關閉：沒有參數、0、非精確值都走原本的遊戲，不建立挑戰檔。"""
    run = new("off")
    d = run.open()
    assert not d["practice"] and d["goal"] == "rain" and not run.page.locator("#dialog[open]").count(), d
    for query in ("&onelife=0", "&onelife=true", "&onelife=2", "&onelife=01", "&onelife=1%20", "&onelife", "&ONELIFE=1", "&onelife=0&onelife=1"):
        run.load(run.page, query)
        d = run.state()
        assert not d["practice"] and d["goal"] == "rain" and not run.page.locator("#dialog[open]").count(), (query, d)
        assert "一命" not in run.page.locator("#floor").inner_text()
    snap = run.snap()
    assert DB not in snap["dbs"] and run.book() is None, snap["dbs"]
    assert not [e for e in run.io if DB in e], run.io
    assert "idb.open aincrad-save" in run.io, "the normal game still opens the shared save"
    run.page.keyboard.press("Escape")
    run.speaker("月桂城")
    assert "另開練習" in run.buttons() and not [b for b in run.buttons() if "放棄" in b], run.buttons()
    run.clean()
    ok("T1.off", "實走", "無參數與 0、true、2、01、尾端空白、空值、大寫鍵、0 在前共 8 種寫法：照常進一般遊戲、開正式存檔、選單不變，沒有建立挑戰檔或挑戰鎖")


def gate(new):
    """入口：只有精確的 1 才出現。預設焦點在「回到一般遊戲」，Esc 關不掉，返回後是一般遊戲。"""
    for lang, size in (("", (1280, 720)), ("&lang=en", (1280, 720)), ("", (390, 844)), ("&lang=en", (390, 844))):
        run = new(f"gate-{'en' if lang else 'zh'}-{size[0]}")
        run.size = size
        page = run.gate(lang, title="One-Life" if lang else GATE)
        assert len(run.buttons()) == 3, run.buttons()
        focus = page.evaluate("document.activeElement.textContent")
        assert focus == run.buttons()[2] and (lang or focus == BACK), focus
        box = page.locator("#dialog").bounding_box()
        fit = page.evaluate("(()=>{const d=document.querySelector('#dialog');return d.scrollHeight<=d.clientHeight+1})()")
        assert box["x"] >= 0 and box["y"] >= 0 and box["x"] + box["width"] <= size[0] + 1 and box["y"] + box["height"] <= size[1] + 1, box
        for b in page.locator("#dialog[open] #answers button").all():
            r = b.bounding_box()
            assert r["x"] >= 0 and r["x"] + r["width"] <= size[0] and r["height"] >= 30, r
        run.shot("gate")
        print(run.name, "dialog", {k: round(v) for k, v in box.items()}, "no-scroll" if fit else "scrolls", flush=True)
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)
        assert run.title() and page.locator("#world").get_attribute("data-metrics") is None, "Esc must not start or dismiss"
        assert run.book() is None, "nothing is written before the player confirms"
        run.quiet()
        if not lang and size[0] == 1280:
            # 焦點在「回到一般遊戲」上按 Enter：離開入口，進一般遊戲。
            page.keyboard.press("Enter")
            page.wait_for_url(lambda u: "onelife" not in u)
            run.wait("d.frame>=4", 150000)
            d = run.state()
            assert not d["practice"] and d["goal"] == "rain" and run.book() is None, d
            assert "idb.open aincrad-save" in run.io
        run.clean()
        run.close()
    ok("T1.gate", "實走", "?onelife=1 先出現入口，中英、1280×720 與 390×844 都在畫面內。焦點預設在「回到一般遊戲」，Esc 無效，確認前不寫任何東西、不開正式存檔。按 Enter 回到一般遊戲")


def fixtures(page):
    """合成的正式存檔對照：六人隊已首勝（含護腕、Col、EXP）＋舊鍵＋魚簍。"""
    out = page.evaluate(tx.REPLAY, True)
    assert out["cuffs"] and out["col"] == 1200, out
    page.evaluate("localStorage.setItem('sao_save_state',JSON.stringify({synthetic:'legacy-mirror',col:777}))")
    page.evaluate("localStorage.setItem('laurel-054-creel-v1',JSON.stringify({rev:3,synthetic:true}))")


def isolation(new):
    """正式存檔全欄位前後比對。新檔與已首勝各跑一趟：出發、受傷、喝藥、撤退。"""
    for name in ("fresh", "cleared"):
        run = new("isolation-" + name)
        page = run.blank()
        if name == "cleared":
            fixtures(page)
        before = run.snap()
        run.io.clear()
        d = run.begin()
        assert d["practice"] and d["zone"] == "outside" and abs(d["z"] + 16.7) < .6 and d["hp"] == 13444 and d["save"]["potions"] == 4, d
        assert d["route"] == "raid" and d["goal"] == "gallery" and d["col"] == 0 and not d["clear"], d
        assert "一命挑戰" in page.locator("#floor").inner_text()
        run.shot("start")
        # 進花徑挨一下再喝藥：物資只動這一趟的記憶體。
        run.hold("w", "d.z<=-27", 40000)
        run.wait("d.hp<13444", 60000)
        page.keyboard.press("h")
        run.wait("d.save.potions===3", 15000)
        run.shot("field")
        page.keyboard.down("Shift")
        run.hold("s", "d.z>=-20.5", 40000)
        page.keyboard.up("Shift")
        run.retreat()
        assert run.buttons() == ["再想想", "確認撤退，帶回"], run.buttons()
        run.shot("retreat-ask")
        run.choose("確認撤退，帶回")
        book = run.ended("安全撤退", "retired")
        run.shot("retreat-done")
        after = run.snap()
        assert after["save"] == before["save"], "the shared save changed"
        assert (after["creel"], after["album"], after["local"]) == (before["creel"], before["album"], before["local"]), (before, after)
        assert sorted(set(after["dbs"]) - set(before["dbs"])) == [DB], (before["dbs"], after["dbs"])
        run.quiet()
        assert book == {"schema": 1, "serial": 1, "rev": 2, "stage": "retired", "shards": 0, "trophies": [], "first": {}}, book
        # 回一般遊戲：正式進度原樣。
        run.choose(BACK)
        page.wait_for_url(lambda u: "onelife" not in u)
        run.wait("d.frame>=4", 150000)
        d = run.state()
        if name == "cleared":
            assert d["clear"] and d["col"] == 1200 and not d["practice"] and d["save"]["raidSize"] == 6, d
        else:
            assert not d["clear"] and d["col"] == 0 and not d["practice"] and d["goal"] == "rain", d
        run.clean()
        ok("T1.isolation", "唯讀探針", f"{name}：一趟（出發、受傷、喝藥 4→3、撤退）前後，正式存檔原始字串、魚簍、相簿、localStorage 完全相同。"
           f"這一頁只開了 {DB} 與它的鎖，沒有開 aincrad-save、側庫、BroadcastChannel，也沒寫 web storage")
        run.close()
    ok("T1.isolation", "實走", "撤退後按「回到一般遊戲」：新檔仍是未簡報 0 Col；六人已首勝檔仍是已通關、1,200 Col、raidSize 6")


def death(new):
    """倒下只結束這一趟：鎖輸入、不能再戰、切分頁不算陣亡，下一趟物資與怪物重來。"""
    run = new("death")
    run.begin()
    page = run.page
    run.hold("w", "d.z<=-27", 40000)
    run.wait("d.hp<13444", 60000)
    page.keyboard.press("h")
    run.wait("d.save.potions===3", 15000)
    # 死前離開畫面：不算陣亡、不結算。真的切分頁、改寫 document.hidden、window blur 分開記。
    def still_live(where):
        book = run.book(where)
        assert (book["stage"], book["rev"]) == ("live", 1) and not page.locator("#dialog[open]").count(), book

    other = run.context.new_page()
    other.goto(run.origin + tx.STATIC)
    other.bring_to_front()
    other.wait_for_timeout(500)
    away = page.evaluate("[document.hidden,document.hasFocus()]")
    a = run.state()
    other.wait_for_timeout(2000)
    b = run.state()
    still_live(other)
    other.close()
    page.bring_to_front()
    paused = (a["hp"], a["t"]) == (b["hp"], b["t"])
    assert paused or (not away[0] and away[1]), (away, a, b)
    ok("T1.death", "實走", f"死前另開分頁並切過去 2.5 秒（原頁 hidden={away[0]}、hasFocus={away[1]}）：挑戰檔仍是進行中 rev 1，沒有結果框。"
       + (f"遊戲時鐘與 HP {a['hp']} 不動" if paused else "這台瀏覽器沒有把原分頁設成隱藏或失焦，暫停這一點沒驗到"))
    for name, leave, back in (("改寫 document.hidden 並發 visibilitychange", HIDE % "true", HIDE % "false"),
                              ("合成 window blur", "window.dispatchEvent(new Event('blur'))", "window.dispatchEvent(new Event('focus'))")):
        page.evaluate(leave)
        page.wait_for_timeout(200)
        a = run.state()
        page.wait_for_timeout(1500)
        b = run.state()
        still_live(page)
        page.evaluate(back)
        run.wait(f"d.t>{b['t']}", 15000)
        assert (a["hp"], a["t"]) == (b["hp"], b["t"]), (name, a, b)
        ok("T1.death", "模擬錯誤", f"{name} 1.5 秒：遊戲時鐘與 HP {a['hp']} 不動，挑戰檔仍是進行中 rev 1，回來後時鐘繼續")
    run.go(2.6, -37.5, 1.2)
    run.wait("d.hp===0", 240000)
    run.speaker("倒下了")
    text = run.text()
    assert "最後一招" in text and "花庭甲" in text and "失去" in text and "都還在" in text, text
    assert "再戰" not in text + "".join(run.buttons())
    run.shot("defeated")
    run.ended("倒下了", "defeated")
    run.quiet()
    ok("T1.death", "實走", "站在花庭甲旁不防禦到 HP 0：出現鎖定的結果框（最後一招、失去未帶回物、舊收藏保留），只有「回挑戰整備」「回到一般遊戲」，"
       "沒有從入口再戰。Esc 與移動鍵無效，HP 停在 0，挑戰檔 defeated")
    # 重讀後是一般入口，不是接續。下一趟是新的一趟。
    page.reload()
    page.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent.includes(s)", arg=GATE)
    assert run.title() == GATE and run.buttons() == [GO, "收藏箱", BACK], (run.title(), run.buttons())
    d = run.depart()
    book = run.book()
    assert d["hp"] == 13444 and d["save"]["potions"] == 4 and abs(d["z"] + 16.7) < .6 and (book["serial"], book["stage"], book["rev"]) == (2, "live", 3), (d, book)
    run.clean()
    ok("T1.death", "實走", "倒下後重讀回到入口。再出發是第 2 趟：HP 13,444、藥水 4 瓶、從北門開始")



def door(new):
    """實走到王房門前：最後撤退點的提示、從門前撤退。再走一趟進王房，確認裡面沒有撤退點。"""
    run = new("door")
    run.begin()
    page = run.page

    def to_door():
        page.keyboard.down("Shift")
        run.hold("w", "d.z<=-59.4", 90000)
        page.keyboard.up("Shift")
        run.use("gallery")
        run.wait("d.zone==='tower'", 30000)
        d = run.state()
        assert d["save"]["lift"] and d["save"]["brake"] and d["goal"] == "bronze", d
        # 兩座金扉已開：右繞第一座花壇、左繞第二座，再走右門。
        run.hold("d", "d.x>=3.2", 20000)
        run.hold("w", "d.z<=-9", 30000)
        run.hold("a", "d.x<=-3.3", 20000)
        run.hold("w", "d.z<=-17.85", 30000)
        run.hold("d", "d.x>=1.2", 20000)
        run.hold("w", "d.z<=-31.7", 40000)
        run.use("bronze")
        run.speaker("最後撤退點")

    to_door()
    assert run.buttons() == ["再想想", "推門迎戰 · 雙人", "從這裡撤退，帶回"], run.buttons()
    assert "不能撤退" in run.text()
    run.shot("last-retreat")
    run.choose("從這裡撤退，帶回")
    run.speaker("安全撤退")
    run.choose("確認撤退，帶回")
    run.ended("安全撤退", "retired")
    ok("T1.door", "實走", "從北門鍵盤走到王房門前（兩座金扉已開）。門前提示「最後撤退點」，三個選項分開。從門前撤退，挑戰檔 retired")
    page.reload()
    page.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent.includes(s)", arg=GATE)
    run.depart()
    to_door()
    run.choose("推門迎戰 · 雙人")
    run.wait("d.zone==='boss' && d.rescue==='ready'", 30000)
    run.hold("s", "d.z>=15", 20000)
    page.wait_for_timeout(500)
    d = run.state()
    assert d.get("action") != "exit" and d["zone"] == "boss" and d["z"] >= 15, d
    run.shot("no-exit")
    page.keyboard.press("Escape")
    run.speaker("月桂城")
    assert "主動放棄這一趟（不帶回）" in run.buttons(), run.buttons()
    run.choose("主動放棄這一趟（不帶回）")
    run.speaker("主動放棄")
    run.choose("確定放棄，不帶回")
    run.ended("已放棄這一趟", "abandoned", 4)
    run.quiet()
    run.clean()
    ok("T1.door", "實走", "第 2 趟推門進王房：退到南門內側也沒有「退出戰鬥」。選單仍可主動放棄，挑戰檔 abandoned")


def abandon(new):
    """主動放棄與撤退是兩個不同的按鈕與結果。挑戰中不開放會動到側庫的活動。"""
    run = new("abandon")
    run.begin()
    page = run.page
    for key in "bvm":
        page.keyboard.press(key)
        run.toast("不開放")
        assert page.locator("dialog[open]").count() == 0 and not page.locator("#laurel-life").count(), key
        page.wait_for_timeout(200)
    assert page.locator("#pastime").is_hidden() and page.locator("#portrait").is_hidden()
    run.hold("s", f"d.z>={-12.05}", 20000)
    page.keyboard.down("s")
    page.wait_for_timeout(900)
    page.keyboard.up("s")
    assert run.state()["z"] <= -11.99, "the run stays north of the gate plaza"
    page.keyboard.press("Escape")
    run.speaker("月桂城")
    menu = run.buttons()
    assert "安全撤退" in run.text() and all(x not in run.text() for x in ("合照", "生活", "按 Q 求援")), run.text()
    assert "主動放棄這一趟（不帶回）" in menu and not [b for b in menu if "練習" in b or "行跡" in b], menu
    assert "不讀寫正式存檔" in run.text() and "Col" not in run.text(), run.text()
    run.shot("menu")
    run.choose("主動放棄這一趟（不帶回）")
    run.speaker("主動放棄")
    assert run.buttons() == ["繼續挑戰", "確定放棄，不帶回"], run.buttons()
    run.shot("abandon-ask")
    run.choose("繼續挑戰")
    assert run.book()["stage"] == "live"
    page.keyboard.press("Escape")
    run.speaker("月桂城")
    run.choose("主動放棄這一趟（不帶回）")
    run.choose("確定放棄，不帶回")
    run.ended("已放棄這一趟", "abandoned")
    assert "沒有帶回" in run.text(), run.text()
    run.shot("abandoned")
    run.quiet()
    run.clean()
    ok("T1.abandon", "實走", "B、V、M 在挑戰中只出提示。玩家走不出北門廣場以南。選單沒有練習與地圖，改放「主動放棄（不帶回）」，"
       "確認框與撤退不同字樣。先按繼續挑戰不結算，再確定放棄才寫入 abandoned")


def reload(new):
    """重讀、關瀏覽器重開都不會接續或生出第二份存活狀態。"""
    run = new("reload")
    run.begin()
    page = run.page
    run.hold("w", "d.z<=-19", 20000)
    page.reload()
    page.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent.includes(s)", arg=ORPHAN)
    assert run.buttons() == ["放棄未完的一趟（不帶回）", BACK], run.buttons()
    assert page.evaluate("document.activeElement.textContent") == BACK
    assert page.locator("#world").get_attribute("data-metrics") is None
    book = run.book()
    assert (book["stage"], book["serial"], book["rev"]) == ("live", 1, 1), book
    run.shot("orphan")
    ok("T1.reload", "實走", "挑戰途中按重讀：回到入口，顯示「上一趟沒有正常結束」，只能放棄或回一般遊戲，沒有接續。挑戰檔仍是第 1 趟 live，等玩家決定")
    # 關掉瀏覽器再由同一資料夾開啟。
    run.launch()
    page = run.gate(title=ORPHAN)
    run.choose("放棄未完的一趟（不帶回）")
    page.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent===s", arg=GATE)
    book = run.book()
    assert (book["stage"], book["serial"], book["rev"]) == ("abandoned", 1, 2), book
    d = run.depart()
    book = run.book()
    assert (book["stage"], book["serial"], book["rev"]) == ("live", 2, 3) and abs(d["z"] + 16.7) < .6, (book, d)
    run.quiet()
    run.clean()
    ok("T1.reload", "實走", "關閉瀏覽器重開同一資料夾：仍提示未完一趟。按放棄後寫入 abandoned，再出發是第 2 趟，從北門開始")


def tabs(new):
    """雙分頁：另一頁不能出發、不能結束進行中的局。兩頁同時按確認只有一頁出發。"""
    run = new("tabs")
    run.begin()
    a = run.page
    b = run.watch(run.context.new_page())
    run.gate(page=b, title=BUSY)
    assert run.buttons(b) == ["重新檢查", BACK], run.buttons(b)
    if run.shots:
        b.screenshot(path=run.shots / "tabs-busy.png")
    b.locator("#dialog[open] #answers button", has_text="重新檢查").click()
    b.wait_for_timeout(600)
    assert run.title(b) == BUSY and b.locator("#world").get_attribute("data-metrics") is None
    book = run.book(b)
    assert (book["stage"], book["serial"], book["rev"]) == ("live", 1, 1), book
    a.bring_to_front()
    t = run.state()["t"]
    run.hold("w", "d.z<=-19", 20000)
    assert run.state()["t"] > t, "the owner keeps playing"
    ok("T1.tabs", "實走", "甲頁挑戰中，乙頁開入口：顯示「另一個分頁正在挑戰中」，只有重新檢查與回一般遊戲，不能出發也不能放棄甲的局。甲頁照常可玩")
    run.retreat()
    run.choose("確認撤退，帶回")
    run.ended("安全撤退", "retired")
    b.bring_to_front()
    b.locator("#dialog[open] #answers button", has_text="重新檢查").click()
    b.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent===s", arg=GATE)
    ok("T1.tabs", "實走", "甲頁撤退結算後，乙頁重新檢查才看到可出發的入口")
    # 兩頁都停在可出發的入口，先後按確認。
    a.bring_to_front()
    a.reload()
    a.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent===s", arg=GATE)
    a.locator("#dialog[open] #answers button", has_text=GO).click()
    run.wait("d.frame>=4", 150000)
    b.bring_to_front()
    b.locator("#dialog[open] #answers button", has_text=GO).click()
    b.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent.includes(s)", arg=BUSY)
    assert b.locator("#world").get_attribute("data-metrics") is None
    book = run.book(b)
    assert (book["stage"], book["serial"], book["rev"]) == ("live", 2, 3), book
    if run.shots:
        b.screenshot(path=run.shots / "tabs-late-confirm.png")
    a.bring_to_front()
    run.quiet()
    run.clean()
    ok("T1.tabs", "實走", "兩頁都停在入口，甲先確認出發，乙拿著舊畫面再按確認：乙被擋下改顯示另一頁挑戰中，沒有進遊戲。挑戰檔只有第 2 趟一筆 live")


def reject(new):
    """拒寫：出發寫不進去就不出發。結算寫不進去就保留結束鎖，只能重試同一筆或放棄。"""
    run = new("reject", [FAIL])
    page = run.gate()
    page.evaluate("window.__f054fail=1")
    run.choose(GO)
    page.wait_for_function("()=>document.querySelector('#dialog[open] #text')?.textContent.includes('沒有出發')")
    assert page.locator("#world").get_attribute("data-metrics") is None and run.book() is None
    assert page.evaluate("window.__f054failed") == 1
    run.shot("start-refused")
    ok("T1.reject", "模擬錯誤", "出發那筆寫入被拒 1 次：入口顯示「寫入失敗，沒有出發」，沒有進遊戲，挑戰檔沒有紀錄")
    run.depart()
    run.retreat()
    page.evaluate("window.__f054fail=2")
    run.choose("確認撤退，帶回")
    for attempt in (1, 2):
        run.speaker("結算尚未寫入")
        assert run.buttons() == ["重試同一筆結算", "放棄這一趟（不帶回）"], run.buttons()
        assert page.locator("#close").is_hidden()
        book, a = run.book(), run.state()
        assert (book["stage"], book["rev"]) == ("live", 1), book
        page.keyboard.press("Escape")
        page.keyboard.down("w")
        page.wait_for_timeout(500)
        page.keyboard.up("w")
        b = run.state()
        assert (a["x"], a["z"]) == (b["x"], b["z"]) and page.locator("#dialog[open]").count(), "the run stays sealed while unsaved"
        if attempt == 1:
            run.shot("settle-refused")
            run.choose("重試同一筆結算")
            page.wait_for_function("()=>window.__f054failed===3")
            page.wait_for_timeout(200)
    run.choose("重試同一筆結算")
    run.ended("安全撤退", "retired")
    ok("T1.reject", "模擬錯誤", "撤退結算連續被拒 2 次：兩次都停在「結算尚未寫入」，世界凍結、Esc 無效、挑戰檔仍 live。第三次重試成功才顯示安全撤退，只寫入一筆 retired")
    # 結算寫不進去時改選放棄：結果是放棄，不是撤退。
    page.reload()
    page.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent===s", arg=GATE)
    run.depart()
    run.retreat()
    page.evaluate("window.__f054fail=1")
    run.choose("確認撤退，帶回")
    run.speaker("結算尚未寫入")
    run.choose("放棄這一趟（不帶回）")
    run.ended("已放棄這一趟", "abandoned", 4)
    ok("T1.reject", "模擬錯誤", "撤退結算被拒後改按放棄：寫入 abandoned，沒有變成 retired")
    # 結算中斷：結果還沒寫進去就重讀。
    page.reload()
    page.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent===s", arg=GATE)
    run.depart()
    run.retreat()
    page.evaluate("window.__f054fail=1")
    run.choose("確認撤退，帶回")
    run.speaker("結算尚未寫入")
    # 另一頁此時也不能處理這一趟：結束鎖還在原頁。
    b = run.watch(run.context.new_page())
    run.gate(page=b, title=BUSY)
    b.close()
    page.bring_to_front()
    page.reload()
    page.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent.includes(s)", arg=ORPHAN)
    book = run.book()
    assert (book["stage"], book["serial"], book["rev"]) == ("live", 3, 5), book
    run.choose("放棄未完的一趟（不帶回）")
    page.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent===s", arg=GATE)
    book = run.book()
    assert (book["stage"], book["serial"], book["rev"], book["trophies"]) == ("abandoned", 3, 6, []), book
    run.quiet()
    ok("T1.reject", "模擬錯誤", "結算寫入失敗的當下另一頁仍被擋。原頁重讀（結算中斷）後只能放棄那一趟，挑戰檔 abandoned，沒有補發任何東西")


def double(new):
    """連點：確認出發與確認撤退各連按兩下，只寫一筆。"""
    run = new("double")
    page = run.gate()
    page.evaluate("s=>{const b=[...document.querySelectorAll('#answers button')].find(b=>b.textContent===s);b.click();b.click();b.click()}", GO)
    run.wait("d.frame>=4", 150000)
    page.wait_for_timeout(800)
    book = run.book()
    assert (book["stage"], book["serial"], book["rev"]) == ("live", 1, 1) and not page.locator("#dialog[open]").count(), book
    run.retreat()
    page.evaluate("s=>{const b=[...document.querySelectorAll('#answers button')].find(b=>b.textContent===s);b.click();b.click();b.click()}", "確認撤退，帶回")
    run.ended("安全撤退", "retired")
    page.wait_for_timeout(500)
    assert run.book()["rev"] == 2
    run.quiet()
    run.clean()
    ok("T1.double", "實走", "同一個事件迴圈內連點三下「確認出發」與「確認撤退，帶回」：各只寫入一筆（rev 1、rev 2），入口沒有重新跳出")


def sameframe(new):
    """同幀先判死亡。現行規則下王只在破甲時受傷、破甲時不出招，實玩走不到同幀，所以用注入。"""
    run = new("sameframe")
    run.launch()

    expose(run)
    page = run.page
    rev = 0
    for order, stage, title in ((["clear", "defeat"], "defeated", "倒下了"), (["defeat", "clear"], "defeated", "倒下了"),
                                (["clear"], "cleared", "擊倒"), (["defeat", "defeat", "clear", "clear"], "defeated", "倒下了")):
        run.gate()
        d = run.depart()
        page.evaluate("order=>{for(const type of order)window.__f054trial.propose(type,type==='defeat'?{move:'thrust',damage:3250}:undefined)}", order)
        rev += 2
        run.ended(title, stage, rev)
        # 結算後再塞任何終局都無效。
        page.evaluate("()=>{window.__f054trial.propose('clear');window.__f054trial.propose('defeat',{});window.__f054trial.settle()}")
        page.wait_for_timeout(500)
        book = run.book()
        assert (book["stage"], book["rev"], book["trophies"]) == (stage, rev, []), book
        d = run.state()
        assert not d["clear"] and d["col"] == 0 and "cleared" not in json.dumps(d["save"]), d
        if stage == "cleared":
            text = run.text()
            assert "不會解鎖樓層" in text and "1,200" not in text and "055" not in text, text
            run.shot("cleared")
        ok("T1.sameframe", "注入", f"同一幀內依序提出 {'、'.join(order)}：幀末只送一筆終局 {stage}（rev {rev}），之後再提出或再結算都不改帳")
    snap = run.snap()
    assert "aincrad-save" not in snap["dbs"], snap["dbs"]
    run.quiet()
    run.clean()
    ok("T1.sameframe", "注入", "挑戰勝利只寫挑戰檔：結果框沒有 Col、EXP、第 055 層或護腕，遊戲內沒有 cleared 旗標，四趟下來瀏覽器裡仍沒有 aincrad-save")


def closed(new):
    """鎖不可用、挑戰檔打不開、看不懂的挑戰檔：入口關閉，一般遊戲照常，不覆寫。"""
    for name, init in (("nolocks", NOLOCKS), ("nobook", NOBOOK)):
        run = new("closed-" + name, [init])
        page = run.gate(title=SHUT)
        assert run.buttons() == [BACK], run.buttons()
        run.shot("closed")
        run.choose(BACK)
        page.wait_for_url(lambda u: "onelife" not in u)
        run.wait("d.frame>=4", 150000)
        d = run.state()
        assert not d["practice"] and d["goal"] == "rain", d
        assert name == "nobook" or run.book() is None
        run.clean()
        run.close()
        ok("T1.closed", "模擬錯誤", f"{name}：入口顯示關閉，只剩「回到一般遊戲」，按下後一般遊戲照常用正式存檔")
    for name, doc in (("newer", {"schema": 2, "serial": 5, "rev": 9, "stage": "retired", "shards": 1, "trophies": ["moon-clasp"], "future": True}),
                      ("broken", {"schema": 1, "serial": 1, "rev": 2, "stage": "retired", "shards": 9, "trophies": ["moon-clasp", "moon-clasp"]})):
        run = new("closed-" + name)
        page = run.blank()
        assert page.evaluate(PUTBOOK, doc)
        page = run.gate(title=SHUT)
        assert run.buttons() == [BACK] and "unknown-or-corrupt" in run.text(), (run.buttons(), run.text())
        assert run.book() == doc, "an unreadable trial file must be left as it is"
        run.shot("closed")
        run.close()
        ok("T1.closed", "注入", f"{name}：看不懂的挑戰檔（{'較新格式' if name == 'newer' else '數值超界與重複收藏'}）讓入口關閉，檔案內容原樣保留")


# --- T3 收藏 ----------------------------------------------------------------
# 注入：下一次 Math.random 回傳指定值後立刻還原。入口按下確認時第一個用到亂數的就是出發那一筆。
ROLL = "r=>{const real=Math.random;Math.random=()=>{Math.random=real;return r}}"
SHELF = "[...document.querySelectorAll('#trophies figure')].map(f=>[f.className,f.querySelector('b').textContent,f.querySelector('small').textContent])"


def expose(run):
    """注入用：讓測試拿得到這一頁的挑戰控制器。只改這個瀏覽器收到的 one-life.js，不改磁碟。"""
    def swap(route):
        body = route.fetch().text()
        assert body.count("resolve(controller(ledger,live,rules))") == 1
        route.fulfill(status=200, content_type="text/javascript", body=body.replace(
            "resolve(controller(ledger,live,rules))", "resolve(window.__f054trial=controller(ledger,live,rules))"))
    run.context.route("**/demos/floor-054/one-life.js", swap)


def depart(run, roll):
    run.page.evaluate(ROLL, roll)
    d = run.depart()
    book = run.book()
    assert book["stage"] == "live" and book["direct"] is (roll < .1), book
    return d


def keep(new):
    """實走：看穿直撲並擊破花庭甲、擊破月痕甲，走回北門帶回。畫面在寫入成功後才說獲得。"""
    run = new("keep")
    page = run.gate()
    assert run.buttons() == [GO, "收藏箱", BACK] and "桂花壓片 —" in run.text() and "鱗 0／3" in run.text(), run.text()
    run.choose("收藏箱")
    run.speaker("挑戰收藏箱")
    shelf = page.evaluate(SHELF)
    assert [s[0] for s in shelf] == ["locked"] * 3 and all("未取得" in s[1] for s in shelf) and "鱗片 0／3" in shelf[1][2], shelf
    assert run.book() is None, "opening the box writes nothing"
    run.shot("box-empty")
    run.choose("回挑戰整備")
    run.speaker(GATE)
    d = depart(run, .5)
    full = d["hp"]
    # 花庭甲：往北走到牠抬前足，馬上橫移讓開整條紅線，等牠衝完。
    run.hold("w", "d.bugs==='wind'", 40000)
    run.hold("d", f"d.x>={run.state()['x'] + 1.8}", 8000)
    run.shot("charge-sidestep")
    run.wait("d.bugs==='idle'||d.bugs==='stun'", 15000)
    assert run.state()["hp"] == full and not run.state().get("finds"), run.state()
    # 繞到牠北側（牠只撲南邊的人），等牠走回原位再出劍。擊破範圍 3.1 公尺。
    page.keyboard.down("Shift")
    run.hold("w", "d.z<=-31.6", 15000)
    page.keyboard.up("Shift")
    run.hold("a", "d.x<=-.2", 8000)
    run.wait("d.bugs==='idle'", 15000)
    run.wait(f"d.t>={run.state()['t'] + 1.8}")
    run.hold("j", "d.bugs==='down'", 12000)
    run.wait("d.finds?.includes('beetle')", 5000)
    assert "帶回才算數" in page.locator("#toast").inner_text()
    run.shot("petal-found")
    assert run.state()["hp"] == full, "看穿直撲的路線不該受傷"
    book = run.book()
    assert (book["stage"], book["rev"], book["trophies"], book["shards"]) == ("live", 1, [], 0), "撿到不等於入帳：" + json.dumps(book)
    # 月痕甲：東側那一隻，頭上有月痕記號。先在牠的警戒範圍外看清楚，再上前出劍。
    run.hold("d", "d.x>=2.5", 8000)
    run.hold("w", "d.z<=-32.25", 12000)
    run.shot("moon-beetle")
    assert "月痕甲" in page.locator("#markers").inner_text(), page.locator("#markers").inner_text()
    run.hold("w", "d.z<=-34.7", 12000)
    run.hold("j", "d.finds?.includes('elite')", 15000)
    run.shot("scale-found")
    lost = full - run.state()["hp"]
    print("keep: moon beetle cost", lost, "hp", flush=True)
    assert run.book()["shards"] == 0
    # 走回北門內的撤退點。
    run.go(x=0)
    run.go(z=-13.6)
    run.use("trial-retreat")
    run.speaker("安全撤退")
    assert "花庭甲殼間的桂花" in run.text() and "月痕鱗" in run.text(), run.text()
    run.shot("retreat-carrying")
    run.choose("確認撤退，帶回")
    book = run.ended("安全撤退", "retired")
    text = run.text()
    assert "新收藏　桂花壓片" in text and "月痕鱗　多一片（1／3）" in text, text
    assert (book["trophies"], book["shards"], book["first"]) == (["pressed-petal"], 1, {"pressed-petal": {"serial": 1, "at": "gate"}}) and "direct" not in book, book
    run.shot("kept")
    ok("T3.keep", "實走", f"橫移讓開花庭甲直撲（沒有受傷）再擊破、擊破東側月痕甲（這一段失血 {lost}），途中只提示「帶回才算數」、挑戰檔不變。走回北門撤退後才入帳：桂花壓片、月痕鱗 1／3，首次帶回記在第 1 趟北門內")
    ok("T3.keep", "注入", "出發那一筆的亂數固定為 0.5（不中獎），其餘亂數不動")
    # 重讀：不補領、不重抽。收藏箱看得到。
    for _ in range(2):
        page.reload()
        page.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent.includes(s)", arg=GATE)
        assert run.book() == book
    assert "桂花壓片 ✓" in run.text() and "鱗 1／3" in run.text(), run.text()
    run.shot("gate-summary")
    run.choose("收藏箱")
    shelf = page.evaluate(SHELF)
    assert [s[0] for s in shelf] == ["owned", "locked", "locked"] and "第 1 趟，在北門內帶回" in shelf[0][2] and "鱗片 1／3" in shelf[1][2], shelf
    run.shot("box-one")
    run.choose("回挑戰整備")
    # 下一趟主動放棄：之前的收藏與鱗片都還在。
    depart(run, .5)
    page.keyboard.press("Escape")
    run.choose("主動放棄這一趟（不帶回）")
    run.choose("確定放棄，不帶回")
    after = run.ended("已放棄這一趟", "abandoned", 4)
    assert (after["trophies"], after["shards"], after["first"]) == (book["trophies"], 1, book["first"]), after
    run.quiet()
    run.clean()
    ok("T3.keep", "實走", "重讀兩次挑戰檔一字不變。入口與收藏箱顯示已帶回的壓片與鱗片進度。下一趟主動放棄，收藏與進度不變")


def roll(new):
    """0.09999 與 0.10 的邊界、第四次保底、上一趟倒下、寫入失敗。擊破月痕甲這件事用注入代替實走。"""
    def trip(run, value, end="retire"):
        depart(run, value)
        assert run.page.evaluate("window.__f054trial.note('elite')") is True
        assert run.page.evaluate("window.__f054trial.note('elite')") is False, "同一趟只記一次"
        if end == "defeat":
            run.page.evaluate("window.__f054trial.propose('defeat',{move:'bloom',damage:950})")
            return
        run.retreat()
        run.choose("確認撤退，帶回")

    def again(run):
        run.page.reload()
        run.page.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent.includes(s)", arg=GATE)

    a = new("roll-hit")
    a.launch()
    expose(a)
    a.gate()
    trip(a, .09999)
    book = a.ended("安全撤退", "retired")
    assert (book["trophies"], book["shards"]) == (["moon-clasp"], 0) and "新收藏　月痕鱗扣" in a.text(), (book, a.text())
    a.shot("direct")
    a.clean()
    ok("T3.roll", "注入", "出發亂數 0.09999：這一趟擊破月痕甲並帶回，直接得到月痕鱗扣，鱗片 0")

    b = new("roll-miss", [FAIL])
    b.launch()
    expose(b)
    page = b.gate()
    trip(b, .1)
    book = b.ended("安全撤退", "retired")
    assert (book["trophies"], book["shards"]) == ([], 1) and "月痕鱗　多一片（1／3）" in b.text(), (book, b.text())
    ok("T3.roll", "注入", "出發亂數 0.10：同樣帶回，沒有成品，留一片鱗（1／3）")
    again(b)
    trip(b, .5)
    assert b.ended("安全撤退", "retired", 4)["shards"] == 2
    again(b)
    trip(b, .5, "defeat")
    book = b.ended("倒下了", "defeated", 6)
    assert (book["trophies"], book["shards"]) == ([], 2) and "失去　本趟撿到的月痕鱗" in b.text(), (book, b.text())
    b.shot("defeat-keeps-progress")
    ok("T3.roll", "注入", "帶著月痕鱗倒下：結果框列出失去的鱗，鱗片進度仍是 2／3，不加也不扣")
    again(b)
    trip(b, .5)
    book = b.ended("安全撤退", "retired", 8)
    assert book["shards"] == 3 and "下一次帶回必成" in b.text(), (book, b.text())
    again(b)
    assert "鱗 3／3" in b.text()
    # 第四次符合條件，而且這一筆寫入先失敗一次。
    depart(b, .5)
    page.evaluate("window.__f054trial.note('elite')")
    b.retreat()
    page.evaluate("window.__f054fail=1")
    b.choose("確認撤退，帶回")
    b.speaker("結算尚未寫入")
    book = b.book()
    assert (book["stage"], book["rev"], book["trophies"], book["shards"]) == ("live", 9, [], 3), book
    assert "新收藏" not in b.text() and "月痕鱗扣" not in b.text(), "寫入前不能顯示獲得：" + b.text()
    b.shot("guarantee-pending")
    b.choose("重試同一筆結算")
    book = b.ended("安全撤退", "retired", 10)
    assert (book["trophies"], book["shards"], book["first"]) == (["moon-clasp"], 0, {"moon-clasp": {"serial": 5, "at": "gate"}}), book
    assert "新收藏　月痕鱗扣" in b.text(), b.text()
    b.shot("guarantee")
    page.evaluate("()=>{const t=window.__f054trial;t.note('beetle');t.propose('clear');t.settle();t.retreat('gate')}")
    page.wait_for_timeout(400)
    assert b.book() == book, "結算後不能再補送"
    ok("T3.roll", "模擬錯誤", "第四次符合條件的帶回先被拒寫 1 次：畫面只說「結算尚未寫入」，沒有顯示獲得，挑戰檔仍是進行中、鱗片 3。重試同一筆後才入帳：月痕鱗扣 1 件、鱗片歸 0")
    ok("T3.roll", "注入", "鱗片 1→2→（倒下仍 2）→3→第四次必成。結算後再提出見證、勝利或撤退都不改帳")
    again(b)
    trip(b, .01)
    book = b.ended("安全撤退", "retired", 12)
    assert (book["trophies"], book["shards"]) == (["moon-clasp"], 0) and "已經有了" in b.text(), (book, b.text())
    again(b)
    b.choose("收藏箱")
    shelf = page.evaluate(SHELF)
    assert [s[0] for s in shelf] == ["locked", "owned", "locked"] and "第 5 趟，在北門內帶回" in shelf[1][2], shelf
    b.shot("box-clasp")
    b.clean()
    ok("T3.roll", "注入", "已有扣飾後再中獎（0.01）並帶回：仍只有一件，不再堆鱗片。收藏箱記著第 5 趟北門內帶回")


def rules(new):
    """對照規則只認完全相符的值，而且只在挑戰內生效。"""
    run = new("rules")
    page = run.gate("&guard=timed&counter=short&rescue=call")
    text = run.text()
    assert text.count("對照規則") == 3 and "格擋時機" in text and "3.2 秒" in text and "按 Q 求援" in text, text
    fit = page.evaluate("(()=>{const d=document.querySelector('#dialog');return d.scrollHeight<=d.clientHeight+1})()")
    run.shot("gate-all-rules")
    print("rules gate", "no-scroll" if fit else "scrolls", flush=True)
    assert fit and page.evaluate("""() => ['speaker','answers'].every(id => {
        const r = document.getElementById(id).getBoundingClientRect();
        return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth
    })"""), "gate title and controls must remain on screen"
    # 從無需捲動的桌面原地縮到窄窗，檢查實際 Tab 順序與 End 鍵。
    start_size = page.viewport_size
    page.set_viewport_size({"width": 1600, "height": 1000})
    page.wait_for_function("() => document.querySelector('#trial-body').tabIndex === -1")
    page.set_viewport_size({"width": 360, "height": 640})
    page.wait_for_function("""() => {
        const b = document.querySelector('#trial-body')
        return b.scrollHeight > b.clientHeight + 1 && b.tabIndex === 0 && b.dataset.more === 'yes'
    }""")
    assert page.evaluate("document.activeElement === document.querySelector('#answers').lastElementChild")
    for _ in range(3):
        page.keyboard.press("Shift+Tab")
    assert page.evaluate("document.activeElement.id === 'trial-body'")
    page.keyboard.press("End")
    page.wait_for_function("""() => {
        const b = document.querySelector('#trial-body')
        return b.scrollHeight - b.scrollTop <= b.clientHeight + 1 && b.dataset.more === 'no'
    }""")
    run.shot("gate-rules-end")
    page.set_viewport_size(start_size)
    d = run.depart()
    assert d["rules"] == {"timed": True, "short": True, "call": True} and d["stance"] == {"shaky": False, "blocks": 0, "timed": 0, "broke": 0}, d
    page.keyboard.press("Escape")
    run.speaker("月桂城")
    assert "按 Q 求援" in run.text() and "合照" not in run.text(), run.text()
    run.choose("主動放棄這一趟（不帶回）")
    run.choose("確定放棄，不帶回")
    run.ended("已放棄這一趟", "abandoned")
    run.gate("&guard=1&counter=SHORT&rescue=")
    assert "對照規則" not in run.text(), run.text()
    d = run.depart()
    assert d["rules"] == {"timed": False, "short": False, "call": False}, d["rules"]
    run.clean()
    ok("T2.rules", "實走", "三個參數值完全相符時入口各列一條對照規則，出發後三條都開。值不相符（guard=1、counter=SHORT、rescue= 空）時入口不列，三條都是原版")
    plain = new("rules-normal")
    plain.launch()
    plain.page.goto(plain.url("&guard=timed&counter=short&rescue=call"))
    plain.wait("d.frame>=4", 150000)
    d = plain.state()
    assert plain.page.locator("#dialog[open]").count() == 0 and d.get("rules") is None and d.get("stance") is None and not d["practice"], d
    assert plain.book() is None
    plain.clean()
    ok("T2.rules", "實走", "沒有 onelife=1 時帶同樣三個參數：沒有入口、沒有對照規則、不是練習模式，也沒有建立挑戰檔")


ROUTES = {"off": off, "gate": gate, "isolation": isolation, "abandon": abandon, "reload": reload, "tabs": tabs,
          "reject": reject, "double": double, "sameframe": sameframe, "closed": closed, "death": death, "door": door,
          "keep": keep, "roll": roll, "rules": rules}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", nargs="+", choices=list(ROUTES))
    parser.add_argument("--docs", type=Path, default=HERE.parents[2] / "docs")
    parser.add_argument("--shots", type=Path)
    parser.add_argument("--gpu", action="store_true", help="ANGLE D3D11 instead of SwiftShader")
    args = parser.parse_args()
    if args.gpu:
        sheet.GPU[:] = tx.D3D11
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
                        print(run.page.evaluate("[document.body?.innerText.slice(0,600),document.querySelector('#world')?.dataset.metrics]"), run.problems, run.io[-12:])
                        if args.shots:
                            run.page.screenshot(path=args.shots / f"{run.name}-failure.png")
                finally:
                    for run in runs:
                        run.close()
                    times[name] = round(time.time() - began)
        finally:
            server.shutdown()
    for column in ("實走", "注入", "模擬錯誤", "唯讀探針"):
        print(f"\n== {column} ==")
        for item, col, text in LEDGER:
            if col == column:
                print(f"{item}  {text}")
    print("\n耗時（秒）", json.dumps(times, ensure_ascii=False), "FAILED " + " ".join(failed) if failed else "ALL PASS")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
