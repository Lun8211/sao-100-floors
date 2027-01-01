# MIT · ai_assisted: true · human_reviewed: true
"""F054 旅店相簿：儲存失敗後照片仍可取回（工作包 G1）。需 Playwright 與 Chromium，僅供本機驗收。

每個情境用全新的暫存瀏覽器資料夾，絕不讀使用者真實的瀏覽器資料，相片都是測試當場拍的。
輸出每一行標欄位，欄位意義與 check-054-transactions.py 相同：

    實走        正常鍵鼠操作，真實 IndexedDB，沒有任何攔截
    注入        用頁面腳本把測試相片寫進隔離資料夾的相簿
    延遲注入    用額外讀取延長首筆交易，兩個分頁仍寫入真實 IndexedDB
    模擬錯誤    只攔 laurel-054-album，主存檔與魚簍照常；armed 幾次就失敗幾次
    唯讀探針    讀隔離資料夾的相簿列與 SHA-256，只讀不寫

    python -B floors/floor-054/tests/check-054-album-store.py --gpu --shots ../album
    python -B floors/floor-054/tests/check-054-album-store.py --only real faults
    python -B floors/floor-054/tests/check-054-album-store.py --mutant early     # 故意寫壞，應失敗

--mutant 只在測試伺服器送出 album.js 時改字，不動磁碟上的檔案：
    early  還沒等交易完成就回報成功，隨後交易中止
    skip   回報成功但沒有寫入
    full   任何錯誤都回報相簿已滿
全域停用儲存（自動進練習模式）由 check-054-transactions.py --only nostore 負責，這裡不重複。
舞會裡的收藏按鈕用同一段程式，這裡只走主街與旅店。
"""
import argparse
import hashlib
import json
import sys
import time
import traceback
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import importlib.util

spec = importlib.util.spec_from_file_location("transactions", HERE / "check-054-transactions.py")
tx = importlib.util.module_from_spec(spec)
spec.loader.exec_module(tx)
sheet, ok = tx.sheet, tx.ok

KEPT, FULL, RETRY, BUSY = (("已收入旅店相簿", "Kept at the inn"), ("相簿已滿，請下載", "Album full · download instead"),
                           ("無法收藏，重試", "Retry saving"), ("收藏中…", "Saving…"))
HEX = "const hex=async b=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer()))].map(x=>x.toString(16).padStart(2,'0')).join('');"
# 唯讀探針。資料庫不存在時不開啟，免得憑空建立一個空的。
PRINTS = "async()=>{" + HEX + """
  if(!(await indexedDB.databases()).some(d=>d.name==='laurel-054-album'))return null;
  const rows=await new Promise((res,rej)=>{const r=indexedDB.open('laurel-054-album');r.onerror=()=>rej(r.error);
    r.onsuccess=()=>{const db=r.result;if(!db.objectStoreNames.contains('prints')){db.close();return res([])}
      const q=db.transaction('prints').objectStore('prints').getAll();
      q.onsuccess=()=>{db.close();res(q.result)};q.onerror=()=>{db.close();rej(q.error)}}});
  return Promise.all(rows.map(async r=>({id:r.id,keys:Object.keys(r).sort().join(),title:r.title,at:r.at,hash:r.blob?await hex(r.blob):null})))}"""
SHOWN = "async s=>{" + HEX + "return hex(await (await fetch(document.querySelector(s).src)).blob())}"
# 注入。用與遊戲相同的資料表建立方式，寫進幾張當場畫的 PNG。bare 的那幾張不帶 title 與 at。
SEED = """async({count,bare})=>{
  const db=await new Promise((res,rej)=>{const r=indexedDB.open('laurel-054-album',1);
    r.onupgradeneeded=()=>r.result.createObjectStore('prints',{autoIncrement:true,keyPath:'id'});
    r.onerror=()=>rej(r.error);r.onsuccess=()=>res(r.result)});
  for(let n=0;n<count;n++){
    const c=Object.assign(document.createElement('canvas'),{width:160,height:90}),g=c.getContext('2d');
    g.fillStyle=`hsl(${n*29},60%,45%)`;g.fillRect(0,0,160,90);g.fillStyle='#fff';g.font='40px sans-serif';g.fillText(n+1,60,60);
    const blob=await new Promise(res=>c.toBlob(res,'image/png'));
    await new Promise((res,rej)=>{const t=db.transaction('prints','readwrite');
      t.objectStore('prints').add(n<bare?{blob}:{title:'測試相片 '+(n+1),blob,at:1790000000000+n*86400000});
      t.oncomplete=res;t.onabort=()=>rej(t.error)});
  }
  db.close();return true}"""
# 模擬錯誤與時間紀錄。只認 laurel-054-album。fail 是剩餘次數，hold 是把寫入交易拉長的毫秒數。
FAULT = """(()=>{const A=window.__album={fail:0,mode:'',failed:[],adds:0,hold:0,log:[],text:null},NAME='laurel-054-album';
  const open=IDBFactory.prototype.open;
  IDBFactory.prototype.open=function(name,...rest){
    if(name===NAME&&A.fail>0&&A.mode==='disabled'){A.fail--;A.failed.push('SecurityError');
      throw new DOMException('simulated: album storage disabled','SecurityError')}
    return open.call(this,name,...rest)};
  const begin=IDBDatabase.prototype.transaction;
  IDBDatabase.prototype.transaction=function(stores,mode,...rest){
    const album=this.name===NAME&&mode==='readwrite';
    if(album&&A.fail>0&&(A.mode==='quota'||A.mode==='unknown')){A.fail--;
      const name=A.mode==='quota'?'QuotaExceededError':'UnknownError';A.failed.push(name);
      throw new DOMException('simulated album write failure',name)}
    const t=begin.call(this,stores,mode,...rest);
    if(album){A.log.push(['begin']);t.addEventListener('complete',()=>A.log.push(['complete']));
      t.addEventListener('abort',()=>A.log.push(['abort',t.error?t.error.name:null]))}
    return t};
  const add=IDBObjectStore.prototype.add;
  IDBObjectStore.prototype.add=function(value,...rest){
    if(this.transaction.db.name!==NAME)return add.call(this,value,...rest);
    A.adds++;A.log.push(['add']);
    const request=add.call(this,value,...rest),store=this;
    if(A.fail>0&&A.mode==='abort'){A.fail--;A.failed.push('abort()');this.transaction.abort()}
    else if(A.hold>0){const until=performance.now()+A.hold;A.hold=0;
      (function spin(){if(performance.now()<until)store.count().onsuccess=spin})()}
    return request};
  new MutationObserver(()=>{const k=document.querySelector('.starfin-keep'),t=k?k.textContent:null;
    if(t!==A.text){A.text=t;A.log.push(['text',t])}}).observe(document,{subtree:true,childList:true,characterData:true})})()"""
MUTANTS = {
    "early": ("if(result)shelf.add(photo);", "if(result){resolve(true);shelf.add(photo).onsuccess=()=>tx.abort()}"),
    "skip": ("if(result)shelf.add(photo);", ";"),
    "full": ("const ok=await store('add',{title,blob,at:Date.now()});",
             "const ok=await store('add',{title,blob,at:Date.now()}).catch(()=>false);"),
}


class Mutant(sheet.Quiet):
    swap = None

    def do_GET(self):
        if self.path.split("?")[0] != "/demos/floor-054/album.js":
            return super().do_GET()
        text = (Path(self.directory) / "demos/floor-054/album.js").read_text(encoding="utf-8")
        assert text.count(self.swap[0]) == 1, "mutant target not found"
        body = text.replace(*self.swap).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/javascript")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)


# --- 共用動作 --------------------------------------------------------------
def shoot(run):
    """主街按 V、選第一組同伴、等預覽。回傳收藏鈕與這張相片的雜湊。"""
    page = run.page
    page.keyboard.press("v")
    page.locator('[data-party="partner-zhou"]').click()
    page.wait_for_selector(".gp-preview[data-ready]", timeout=180000)
    return page.locator(".starfin-keep"), page.evaluate(SHOWN, "dialog.portrait54 .gp-card img")


def says(page, *texts, timeout=60000):
    page.wait_for_function("t=>t.includes(document.querySelector('.starfin-keep')?.textContent)", arg=list(texts), timeout=timeout)
    return page.locator(".starfin-keep").inner_text()


def evidence(run, event, rows=None):
    # Record only synthetic data from the disposable profile. Do not read the
    # store on a close boundary: that would wait for an unfinished transaction.
    row = run.page.evaluate("""()=>({focus:document.activeElement?.id||document.activeElement?.className,
      button:document.querySelector('.starfin-keep')?.textContent,
      faults:window.__album?.failed,events:window.__album?.log})""")
    if event == "prints":
        row.update(count=len(rows or []), prints=rows)
    print("EVIDENCE", json.dumps(dict(route=run.name, event=event, ms=time.monotonic_ns()//1000000,
                                       **row), ensure_ascii=False), flush=True)


def prints(run):
    rows = run.page.evaluate(PRINTS)
    evidence(run, "prints", rows)
    return rows


def hashes(rows):
    return [(r["id"], r["hash"], r["keys"], r.get("title"), r.get("at")) for r in rows or []]


def download(run):
    """預覽上的下載鈕真的給出這張相片。檔案留在 Playwright 的暫存夾，不帶出來。"""
    with run.page.expect_download(timeout=30000) as got:
        run.page.locator('dialog.portrait54 [data-gp="save"]').click()
    return hashlib.sha256(Path(got.value.path()).read_bytes()).hexdigest()


def usable(run, shot):
    page = run.page
    assert page.locator("dialog.portrait54 .gp-card img").is_visible(), "preview picture is gone"
    assert page.evaluate(SHOWN, "dialog.portrait54 .gp-card img") == shot, "preview picture changed"
    assert download(run) == shot, "the download is not this picture"


def others(run):
    """相簿以外的東西：主存檔、魚簍、位置、生命、金錢。"""
    snap, d = run.snap(), run.state()
    return {"save": tx.fields(snap["save"]), "bag": tx.bag(snap), "hp": d["hp"], "col": d["col"], "zone": d["zone"]}


def leave(run):
    run.dismiss()
    # 相簿的 close 事件比焦點回到畫布晚幾毫秒，遊戲在那時才清空按鍵。等它跑完再按移動鍵，
    # 否則 Playwright 只送一次的 keydown 會被清掉（實測 Esc 後 5 毫秒按 A，五次有一次走不動）。
    run.page.wait_for_function("()=>!document.querySelector('#inn-album')")
    run.free()


def into_inn(run):
    run.go(x=1.5)
    run.go(z=sheet.DOOR[1])
    run.go(x=sheet.DOOR[0])
    run.use("inn")
    run.wait("d.zone==='inn'")


def album(run, text):
    run.page.keyboard.press("v")
    run.page.wait_for_function("s=>document.querySelector('#inn-album figcaption')?.textContent.includes(s)", arg=text)
    return run.page.locator("#inn-album figcaption").inner_text()


# --- G1.1 成功、連按、同一張再按、重開 -----------------------------------------
def real(new):
    item = "G1.1"
    run = new("real")
    run.open()
    assert prints(run) is None
    keep, shot = shoot(run)
    keep.dblclick()
    for _ in range(3):
        run.page.keyboard.press("Enter")
    assert says(run.page, KEPT[0]) == KEPT[0]
    rows = prints(run)
    assert rows and len(rows) == 1 and rows[0]["hash"] == shot, "said kept, the album disagrees: " + json.dumps(rows)
    assert keep.get_attribute("aria-disabled") == "true"
    keep.click(force=True)
    run.page.keyboard.press("Enter")
    run.page.wait_for_timeout(800)
    assert hashes(prints(run)) == hashes(rows), "the same picture was stored twice"
    run.mark("kept-once")
    leave(run)
    run.clean()
    ok(item, "實走", "主街合照後對收藏鈕連點兩下再按三次 Enter：等到「已收入旅店相簿」時相簿正好 1 張，雜湊與預覽相同；"
       "收好後再點再按 Enter 仍是 1 張")
    run.open()
    again = prints(run)
    assert hashes(again) == hashes(rows), "the print did not survive a restart"
    into_inn(run)
    caption = album(run, "1 / 1")
    assert run.page.evaluate(SHOWN, "#inn-album img") == shot, "the album shows another picture"
    run.mark("album-after-restart")
    leave(run)
    run.clean()
    ok(item, "實走", f"關閉瀏覽器再由同一資料夾開啟：相簿仍是 1 張、雜湊相同；走進旅店按 V，相簿顯示「{caption}」，圖片位元組與當初預覽相同；Esc 後可走動")
    run.close()


# --- G1.2 第 12 張、兩分頁搶最後一格、已滿再存 ------------------------------------
def preview_fit(run, name):
    page = run.page
    view = page.viewport_size
    for w, h in [(320, 460), (320, 568), (568, 320), (610, 320), (667, 375), (360, 640)]:
        page.set_viewport_size({"width": w, "height": h})
        bounds = page.evaluate("""()=>Array.from(document.querySelectorAll(
          'dialog.portrait54 .gp-preview button'), b=>{
            const {left,top,right,bottom,width,height}=b.getBoundingClientRect();
            return [b.className,left,top,right,bottom,width,height,
              b.contains(document.elementFromPoint(left+width/2,top+height/2))]})""")
        assert len(bounds)>=5 and any('gp-close' in b[0] for b in bounds)
        image = page.locator("dialog.portrait54 .gp-card img")
        assert image.evaluate("""e=>e.clientWidth>0&&e.clientHeight>0&&
                Math.abs(e.clientWidth/e.clientHeight-e.naturalWidth/e.naturalHeight)<.03"""), (w, h, "image distorted")
        if run.shots:
            page.screenshot(path=run.shots / f"{name}-{w}x{h}.png")
        for label,l,t,r,b,width,height,hit in bounds:
            assert l>=0 and t>=0 and r<=w and b<=h and width>0 and height>0 and hit, (w,h,bounds)
            if 'gp-close' in label:
                assert width>=40 and height>=40 and r<=w-4 and t>=4, (w,h,bounds)
        print("preview", name, w, h, json.dumps(bounds), flush=True)
    page.set_viewport_size(view)


def full(new):
    item = "G1.2"
    run = new("full", [FAULT])
    page = run.blank()
    assert page.evaluate(SEED, {"count": 11, "bare": 0})
    old = prints(run)
    assert len(old) == 11
    ok(item, "注入", "隔離資料夾的相簿先放 11 張當場畫的測試 PNG，逐張記下雜湊")
    run.load(page)
    a, b = page, run.tab()
    shots = {}
    for tab in (a, b):
        with run.on(tab):
            shots[tab] = shoot(run)[1]
    # Both requests must be live before the first read/write transaction
    # completes. Keep the actual IDB store and the browser's serialisation.
    a.evaluate("window.__album.hold=3000")
    a.evaluate("document.querySelector('.starfin-keep').click()")
    a.wait_for_function("window.__album.adds===1")
    b.evaluate("document.querySelector('.starfin-keep').click()")
    b.wait_for_function("window.__album.log.some(e=>e[0]==='begin')")
    assert not a.evaluate("window.__album.log.some(e=>e[0]==='complete')"), "writes did not overlap"
    for tab in (a, b):
        with run.on(tab):
            evidence(run, "both-pending")
    said = {tab: says(tab, KEPT[0], FULL[0]) for tab in (a, b)}
    assert sorted(said.values()) == sorted([KEPT[0], FULL[0]]), said.values()
    winner = a if said[a] == KEPT[0] else b
    loser = b if winner is a else a
    rows = prints(run)
    assert len(rows) == 12 and hashes(rows)[:11] == hashes(old), "an old print changed"
    assert rows[11]["hash"] == shots[winner]
    with run.on(loser):
        usable(run, shots[loser])
        run.mark("lost-the-last-slot", "延遲注入")
    ok(item, "延遲注入", f"首筆寫入延長 3 秒，兩個分頁的收藏交易同時待處理：{'甲' if winner is a else '乙'}頁「已收入旅店相簿」，另一頁「相簿已滿，請下載」。"
       "相簿 12 張，原 11 張雜湊逐張不變，第 12 張是成功那頁的相片；額滿那頁的預覽還在，下載到的檔案就是那一張")
    with run.on(winner):
        leave(run)
        keep, shot = shoot(run)
        keep.click()
        assert says(winner, KEPT[0], FULL[0], RETRY[0]) == FULL[0]
        assert hashes(prints(run)) == hashes(rows), "a thirteenth print got in or an old one changed"
        usable(run, shot)
        run.mark("thirteenth")
        leave(run)
    english = run.tab("&lang=en")
    with run.on(english):
        keep, shot = shoot(run)
        keep.click()
        assert says(english, KEPT[1], FULL[1], RETRY[1]) == FULL[1]
        usable(run, shot)
        run.mark("thirteenth-en")
        preview_fit(run, "full-en-portrait")
        english.locator('[data-gp="framing"]').click()
        english.wait_for_function("()=>document.querySelector('.gp-preview[data-ready] [data-gp=framing]')?.textContent==='Portrait'")
        keep.click()
        assert says(english, KEPT[1], FULL[1], RETRY[1]) == FULL[1]
        preview_fit(run, "full-en-wide")
        leave(run)
    assert hashes(prints(run)) == hashes(rows)
    # Make space in the other tab. The losing preview must remain reusable,
    # with no duplicate entry, even when the exact same Blob is submitted.
    with run.on(winner):
        into_inn(run)
        album(run, "1 / 12")
        assert winner.evaluate(SHOWN, "#inn-album img") == shots[winner]
        winner.locator('#inn-album [data-print="delete"]').click()
        winner.locator('#inn-album [data-print="confirm"]').click()
        winner.wait_for_function("document.querySelector('#inn-album figcaption').textContent.includes('1 / 11')")
        assert hashes(prints(run)) == hashes(old)
        leave(run)
    with run.on(loser):
        retry = loser.locator(".starfin-keep")
        assert retry.get_attribute("aria-disabled") is None, "full album permanently blocked a retry"
        retry.focus()
        loser.keyboard.press("Enter")
        assert says(loser, KEPT[0], RETRY[0]) == KEPT[0]
        recovered = prints(run)
        assert len(recovered) == 12 and hashes(recovered)[:11] == hashes(old)
        assert recovered[-1]["hash"] == shots[loser] and retry.get_attribute("aria-disabled") == "true"
        retry.click(force=True)
        assert hashes(prints(run)) == hashes(recovered)
        run.mark("recovered-same-print")
        leave(run)
    run.clean()
    ok(item, "實走", "另一頁騰出空位後，用同一張預覽重試一次成功，原 11 張相片、標題和日期均未改變。")
    ok(item, "實走", "已滿再存（中文與英文各一次）：都提示相簿已滿並請下載，相簿仍 12 張、雜湊不變，預覽與下載可用，關掉後可走動")
    run.close()


# --- G1.3 只有相簿寫不進去 -----------------------------------------------------
def fail_once(run, mode, name, lang=0, narrow=False):
    """armed 一次 → 失敗一次；不改任何設定再按一次 Enter → 成功。回傳這張相片的雜湊。"""
    page = run.page
    before, world = prints(run), others(run)
    keep, shot = shoot(run)
    page.evaluate("m=>Object.assign(window.__album,{fail:1,mode:m,failed:[]})", mode)
    keep.focus()
    page.keyboard.press("Enter")
    text = says(page, KEPT[lang], FULL[lang], RETRY[lang])
    assert text == RETRY[lang], f"{mode}: the button says {text}"
    assert page.evaluate("window.__album.failed") == [name] and page.evaluate("window.__album.fail") == 0
    assert keep.get_attribute("aria-disabled") is None and page.evaluate("document.activeElement.className") == "starfin-keep"
    box = keep.bounding_box()
    view = page.viewport_size
    assert box["x"] >= 0 and box["y"] >= 0 and box["x"] + box["width"] <= view["width"] and box["y"] + box["height"] <= view["height"]
    assert keep.evaluate("e=>e.scrollWidth<=e.clientWidth+1&&e.scrollHeight<=e.clientHeight+1"), "the message is cut off"
    if narrow:
        preview_fit(run, run.name)
    assert hashes(prints(run)) == hashes(before), f"{mode}: a refused write left data behind"
    assert others(run) == world, f"{mode}: something outside the album changed"
    run.mark(f"refused-{mode}" + ("-narrow" if narrow else "") + ("-en" if lang else ""), "模擬錯誤")
    usable(run, shot)
    keep.focus()
    page.keyboard.press("Enter")                            # 同一顆鈕，只重試這一次
    assert says(page, KEPT[lang], FULL[lang], RETRY[lang]) == KEPT[lang]
    rows = prints(run)
    assert len(rows) == len(before or []) + 1 and rows[-1]["hash"] == shot and hashes(rows)[:-1] == hashes(before)
    assert others(run) == world
    return shot


def faults(new):
    item = "G1.3"
    run = new("faults", [FAULT])
    run.open()
    tx.receipt(run)                                         # 主存檔與魚簍先各有一筆正式資料
    run.go(z=7.5)
    run.go(x=-2.3)
    run.stall("garden")
    run.job("pick:dawn")
    run.said("朝霞桂 × 2")
    run.dismiss()
    run.go(x=0)
    run.go(z=9.8)
    start = others(run)
    assert start["save"]["flags"] == ["receipt"] and start["bag"]["dawn"] == 2 and not run.state()["practice"]
    causes = {"quota": "QuotaExceededError", "disabled": "SecurityError", "abort": "abort()", "unknown": "UnknownError"}
    for mode, name in causes.items():
        fail_once(run, mode, name)
        leave(run)
        run.go(x=0)
    assert others(run) == start
    kept = prints(run)
    run.clean()
    ok(item, "模擬錯誤", "正式存檔下只讓相簿失敗一次，四種各拍一張新相片：寫入交易拋 QuotaExceededError、相簿資料庫開啟拋 SecurityError、"
       "寫入後交易被中止、寫入交易拋 UnknownError。每次都是「無法收藏，重試」（沒有說成相簿已滿），焦點留在按鈕、按鈕未停用、"
       "預覽與下載都是同一張，相簿張數與雜湊不變，主存檔、魚簍、生命、金錢不變。不改設定再按一次 Enter 即「已收入旅店相簿」，"
       f"相簿多 1 張且就是那張。最後 {len(kept)} 張")
    run.open(init=[])
    assert hashes(prints(run)) == hashes(kept) and others(run)["save"] == start["save"]
    run.clean()
    ok(item, "實走", "移除攔截後重開：4 張相片與雜湊都在，主存檔的半票旗標仍在")
    run.close()

    for lang, query in ((0, ""), (1, "&lang=en")):
        run = new("faults-narrow-" + ("en" if lang else "zh"), [FAULT])
        run.size = (360, 640)
        run.open(query)
        fail_once(run, "unknown", "UnknownError", lang, narrow=True)
        leave(run)
        run.clean()
        run.close()
    ok(item, "模擬錯誤", "360×640 中文與英文各一次：失敗訊息完整在畫面內、沒有被截，重試一次成功")


# --- G1.4 忙碌中重按、Esc、關頁的時間點 --------------------------------------------
def timing(new):
    item = "G1.4"
    run = new("timing", [FAULT])
    run.open()
    page = run.page
    world = others(run)

    def busy(ms):
        keep, shot = shoot(run)
        page.evaluate("ms=>Object.assign(window.__album,{hold:ms,log:[],adds:0})", ms)
        keep.focus()
        page.keyboard.press("Enter")
        assert says(page, BUSY[0], KEPT[0], RETRY[0]) == BUSY[0]
        return keep, shot

    keep, shot = busy(2500)
    for _ in range(3):
        page.keyboard.press("Enter")
    keep.click(force=True)
    page.wait_for_timeout(900)
    assert keep.inner_text() == BUSY[0], "success was announced while the transaction was still open"
    run.mark("still-saving", "模擬錯誤")
    assert says(page, KEPT[0], RETRY[0]) == KEPT[0]
    log = page.evaluate("window.__album.log")
    order = [row[0] if row[0] != "text" else row[1] for row in log]
    assert page.evaluate("window.__album.adds") == 1 and order.count("add") == 1, order
    assert order.index("complete") < order.index(KEPT[0]), order
    one = prints(run)
    assert len(one) == 1 and one[0]["hash"] == shot
    leave(run)
    ok(item, "模擬錯誤", "把相簿寫入交易拉長 2.5 秒（最後照常提交）：期間按鈕一直是「收藏中…」，再按三次 Enter 加一次點擊都沒有重送（寫入只有 1 次）；"
       f"事件順序 {' → '.join(order)}，交易完成後才顯示已收入；相簿 1 張且雜湊相符")

    _, escaped = busy(3000)
    page.keyboard.press("Escape")
    page.wait_for_function("()=>!document.querySelector('dialog[open]') && document.activeElement?.id==='world'", timeout=20000)
    run.free()
    page.wait_for_timeout(3500)
    two = prints(run)
    assert len(two) == 2 and two[-1]["hash"] == escaped and hashes(two)[:1] == hashes(one), two
    assert others(run) == world
    run.mark("escaped-while-saving", "模擬錯誤")
    ok(item, "模擬錯誤", "收藏中按 Esc：回到主街、焦點在畫布、可走動，生命與金錢不變；已送出的那一筆照常寫完，相簿 2 張，第 1 張不變")
    run.go(x=0)

    keep, shot = busy(6000)
    page.wait_for_timeout(700)
    assert keep.inner_text() == BUSY[0]
    evidence(run, "close-uncommitted")
    assert not page.evaluate("window.__album.log.some(e=>e[0]==='complete')")
    run.context.close()
    print("CLOSED", time.monotonic_ns()//1000000, flush=True)
    run.context = None
    run.open(init=[FAULT])
    page = run.page
    after = prints(run)
    assert hashes(after) == hashes(two), "an unfinished write left a print: " + json.dumps(after)
    ok(item, "模擬錯誤", "交易提交前（畫面仍是「收藏中…」）關閉瀏覽器再重開：相簿仍是 2 張、雜湊不變，沒有半張相片")

    keep, shot = shoot(run)
    keep.click()
    assert says(page, KEPT[0], RETRY[0]) == KEPT[0]
    evidence(run, "close-committed")
    run.context.close()
    print("CLOSED", time.monotonic_ns()//1000000, flush=True)
    run.context = None
    run.open(init=[])
    last = prints(run)
    assert len(last) == 3 and last[2]["hash"] == shot and hashes(last)[:2] == hashes(two)
    run.clean()
    ok(item, "實走", "一顯示「已收入旅店相簿」就關閉瀏覽器再重開：相簿 3 張，第 3 張雜湊與預覽相同，前 2 張不變")
    run.close()


# --- G1.5 舊相片缺少可選欄位 ------------------------------------------------------
def legacy(new):
    item = "G1.5"
    run = new("legacy")
    page = run.blank()
    assert page.evaluate(SEED, {"count": 2, "bare": 1})
    old = prints(run)
    assert [r["keys"] for r in old] == ["blob,id", "at,blob,id,title"]
    ok(item, "注入", "相簿先放 2 張測試 PNG，第 1 張只有圖片，沒有 title 與 at 欄位")
    run.load(page)
    keep, shot = shoot(run)
    keep.click()
    assert says(page, KEPT[0], FULL[0], RETRY[0]) == KEPT[0]
    rows = prints(run)
    assert len(rows) == 3 and hashes(rows)[:2] == hashes(old) and [r["keys"] for r in rows[:2]] == [r["keys"] for r in old]
    leave(run)
    into_inn(run)
    album(run, "1 / 3")
    seen = []
    for n in range(3):
        caption = page.locator("#inn-album figcaption").inner_text()
        alt = page.locator("#inn-album img").get_attribute("alt")
        seen.append((caption, alt))
        assert page.locator("#inn-album img").is_visible() and page.evaluate(SHOWN, "#inn-album img") == rows[2 - n]["hash"]
        if run.shots:
            page.screenshot(path=run.shots / f"legacy-print-{n + 1}.jpg", quality=85)
        if n == 2:                                          # 缺欄的那張：下載到的仍是它，檔名不帶 undefined
            with page.expect_download(timeout=30000) as got:
                page.locator('#inn-album [data-print="save"]').click()
            seen.append((got.value.suggested_filename, None))
            assert hashlib.sha256(Path(got.value.path()).read_bytes()).hexdigest() == rows[0]["hash"]
        page.keyboard.press("ArrowRight")
        page.wait_for_function("s=>document.querySelector('#inn-album figcaption')?.textContent.includes(s)", arg=f"{(n + 1) % 3 + 1} / 3")
    print("captions", json.dumps(seen, ensure_ascii=False), flush=True)
    junk = [(c, a) for c, a in seen if any(w in c + "｜" + str(a) for w in ("undefined", "Invalid Date", "NaN", "null"))]
    assert not junk, "an old print without title or date shows raw placeholders: " + json.dumps(junk, ensure_ascii=False)
    leave(run)
    assert hashes(prints(run)) == hashes(rows)
    run.clean()
    ok(item, "實走", "再收一張新相片：舊的兩張雜湊與欄位都沒被改寫。旅店相簿三張都看得到圖，說明文字與下載檔名沒有 undefined 或 Invalid Date，缺欄那張下載到的位元組與原檔相同")
    # Real IDB can store more than JSON. A corrupt optional field must not
    # break browsing, or make a missing timestamp look like 1970. Keep epoch 0.
    assert page.evaluate("""()=>new Promise((resolve,reject)=>{
      const r=indexedDB.open('laurel-054-album');
      r.onerror=()=>reject(r.error);
      r.onsuccess=()=>{
        const db=r.result,t=db.transaction('prints','readwrite'),s=t.objectStore('prints');
        t.oncomplete=()=>{db.close();resolve(true)};t.onabort=()=>{db.close();reject(t.error)};
        const first=s.get(1);
        first.onsuccess=()=>{for(const at of [0,false,1790000000000n,{toString:'broken'}])s.add({blob:first.result.blob,at})};
      }
    })""")
    album(run, "1 / 7")
    for i in range(4):
        cap = page.locator("#inn-album figcaption").inner_text()
        if i < 3:
            assert cap.strip() == f"{i+1} / 7", cap
        else:
            assert page.locator("#inn-album figcaption span").count() == 2, cap
        with page.expect_download(timeout=30000) as got:
            page.locator('#inn-album [data-print="save"]').click()
        assert got.value.suggested_filename == f"Laurel-054-{7-i if i<3 else 0}.png"
        assert hashlib.sha256(Path(got.value.path()).read_bytes()).hexdigest() == rows[0]["hash"]
        page.keyboard.press("ArrowRight")
    leave(run)
    run.clean()
    ok(item, "注入", "物件、BigInt、布林三種異常日期都不顯示假日期，合法的 0 保留。四張都能下載原圖。")
    run.close()


ROUTES = {"real": real, "full": full, "faults": faults, "timing": timing, "legacy": legacy}


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--only", nargs="+", choices=list(ROUTES))
    parser.add_argument("--docs", type=Path, default=HERE.parents[2] / "docs")
    parser.add_argument("--shots", type=Path)
    parser.add_argument("--gpu", action="store_true", help="ANGLE D3D11 instead of SwiftShader")
    parser.add_argument("--mutant", choices=list(MUTANTS), help="serve a deliberately broken album.js. The check must fail")
    args = parser.parse_args()
    if args.gpu:
        sheet.GPU[:] = tx.D3D11
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
    handler = partial(sheet.Quiet, directory=str(args.docs.resolve()))
    if args.mutant:
        Mutant.swap = MUTANTS[args.mutant]
        handler = partial(Mutant, directory=str(args.docs.resolve()))
    failed, times = [], {}
    with sheet.Server(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        print("serving", args.docs.resolve(), "| mutant", args.mutant, "| launch args", " ".join(sheet.GPU), flush=True)
        for name in args.only or ROUTES:
            runs, began = [], time.time()

            def new(label, init=()):
                runs.append(tx.Run(pw, origin, label, args.shots, init))
                return runs[-1]
            try:
                ROUTES[name](new)
                print("PASS", name, flush=True)
            except Exception as error:
                failed.append(name)
                run = runs[-1] if runs else None
                at = traceback.extract_tb(error.__traceback__)[-1]      # 沒有訊息的斷言也看得出是哪一行
                print("FAIL", name, type(error).__name__, str(error)[:1500], f"｜第 {at.lineno} 行 {at.line}", flush=True)
                if run and run.context and run.page and not run.page.is_closed():
                    print(json.dumps(run.log[-6:], ensure_ascii=False), run.problems, flush=True)
                    if args.shots:
                        run.page.screenshot(path=args.shots / f"{run.name}-failure.png")
            finally:
                for run in runs:
                    run.close()
                times[name] = round(time.time() - began)
        server.shutdown()
    for column in ("實走", "注入", "模擬錯誤"):
        print(f"\n== {column} ==")
        for item, col, text in tx.LEDGER:
            if col == column:
                print(f"{item}  {text}")
    print("\n耗時（秒）", json.dumps(times, ensure_ascii=False), "FAILED " + " ".join(failed) if failed else "ALL PASS")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
