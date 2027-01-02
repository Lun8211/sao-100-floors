#!/usr/bin/env python3
# MIT · ai_assisted: true · human_reviewed: true
"""一命挑戰 P（01-PRESSURE.md）：帶著收穫走到王房門前的決定，以及熟練腳本每次只漏一件事的分岔。

全部是真實鍵盤與滑鼠輸入：沒有傳送、補血、直接發物、改遊戲資料或指定勝負。輸出沿用 check-054-onelife.py 的欄位：

    實走        正常鍵鼠操作得到的結果
    注入        固定出發那一筆亂數（不中獎的 0.5）、寫入合成挑戰檔、寫入合成正式存檔
    唯讀探針    讀隔離資料夾裡的挑戰檔、正式存檔、側庫與 localStorage，只讀不寫
    推算        用 combat.js 的常數算出來的值（招式全長 × 0.7），不是量到的

每條是固定腳本，只能說明「這樣按，在這一版發生什麼」，不能換算成玩家勝率，不宣稱已驗證平衡。
fall 回應第一次換手後站回金圈，不出劍、不格擋、不喝藥直到倒下；hook-quit 誘鉤後主動放棄；call-probe 先挨三次直刺把生命壓低。
都是為了走到那個情況的簡化走法。

    python -B floors/floor-054/tests/check-054-onelife-pressure.py --gpu --out DIR [--only …] [--docs 基準/docs]

--docs 指向沒有門前摘要的基準時，摘要文字只記錄不斷言，其餘斷言相同，用來做同一路線的前後對照。
門前路線（花徑有消耗）和分岔路線（北門直跑、滿血進房）分開，不合成同一組數據。

門前  empty 空手到門前撤退　carry-retreat 帶著桂花與鱗、喝一瓶藥、門前撤退　carry-fall 推門後倒下
      carry-abandon 推門後放棄　carry-clear 推門後擊倒　full 收藏已齊（注入挑戰檔）　three 已持三片鱗→成扣（注入挑戰檔）
      mixed-loss 持壓片和三片鱗後撿兩件再放棄　full-loss 滿收藏撿兩件再放棄
      carry-en 英文　sizes 390×844、844×390 直接載入，中英各一
分岔  expert 對照　miss3 只漏第三階段誘鉤 Q、照樣退出扇形、留在柱側　miss3-ring 同上但走回金圈　miss3-step 走回金圈並橫移讓直刺
      late3 有按 Q 卻留在扇形裡　nolure 整趟不誘鉤　loneq 整趟不誘鉤、在柱邊範圍外單按 Q　hook-quit 誘鉤成功後放棄
      call-probe 救援對照（rescue=call）下依序在紅區內、金圈內、柱邊、遠離同伴、冷卻中、冷卻後按 Q
"""
import argparse
import importlib.util
import json
import sys
import time
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
spec = importlib.util.spec_from_file_location("duel", HERE / "check-054-onelife-duel.py")
duel = importlib.util.module_from_spec(spec)
spec.loader.exec_module(duel)
one, tx, sheet = duel.one, duel.tx, duel.sheet
ok, MOVES, LAND, DB = one.ok, duel.MOVES, duel.LAND, one.DB

W = {
    "zh": dict(gate="一命挑戰", last="最後撤退點", push="推門迎戰 · 雙人", leave="從這裡撤退，帶回", wait="再想想", ask="安全撤退",
               confirm="確認撤退，帶回", menu="月桂城", abandon="主動放棄這一趟（不帶回）", sure="確定放棄，不帶回", gone="已放棄這一趟",
               counts="帶回才算數", moon="月痕甲", retired="安全撤退", query=""),
    "en": dict(gate="One-Life", last="Last retreat", push="Open the doors · Duo", leave="Retreat here and keep", wait="Not yet", ask="Retreat safely",
               confirm="Retreat and keep", menu="Laurel City", abandon="Abandon this run (keep nothing)", sure="Abandon, keep nothing", gone="Run abandoned",
               counts="only counts if you bring it back", moon="Moon-scaled", retired="Safe retreat", query="&lang=en"),
}
NEW = True      # 受測的 docs 有沒有門前摘要。main() 依 one-life-core.js 判斷
OUT = None
ROWS = []
FRESH = {"schema": 1, "serial": 0, "rev": 0, "stage": "idle", "shards": 0, "trophies": [], "first": {}}

# 和 duel.TRACE 相同，另外記下每一次實際落點。lastHit 是 raid.js 既有的診斷欄位：落點當幀由遊戲自己寫入
# 招式、瞄準角、鎖定對象、玩家是否在範圍內與實際扣血。這裡只讀。
TRACE = """()=>{const log=window.__f054duel={events:[],lands:[],path:0,spMin:1e9};let last=null,key='',hit=0;
const tick=()=>{const raw=document.querySelector('#world')?.dataset.metrics;
  if(raw){const d=JSON.parse(raw);
    if(d.zone==='boss'){
      if(last)log.path+=Math.hypot(d.x-last.x,d.z-last.z);
      last={x:d.x,z:d.z};log.spMin=Math.min(log.spMin,d.sp);
      const b=d.boss||{},r=b.raid||{},s=d.stance||{},h=r.lastHit;
      const now=[d.rescue,b.phase,d.hp,r.target,r.heals,b.passes,b.misses,b.caught,s.blocks,s.timed,s.broke,s.shaky,d.save?.potions].join('|');
      if(now!==key){key=now;log.events.push({wall:Date.now(),t:+d.t.toFixed(3),stage:d.rescue,phase:b.phase,hp:d.hp,sp:Math.round(d.sp),
        ratio:b.ratio,x:+d.x.toFixed(2),z:+d.z.toFixed(2),target:r.target,heals:r.heals,supply:r.supply,saves:r.saves,
        passes:b.passes,misses:b.misses,caught:b.caught,window:b.window,stance:d.stance,potions:d.save?.potions,cue:b.cue})}
      if(h&&h.serial!==hit){hit=h.serial;log.lands.push({t:+d.t.toFixed(3),phase:b.phase,move:h.move,aim:+h.aim.toFixed(3),
        lockedId:h.id,target:r.target,exposed:h.exposed,loss:h.loss,allies:h.allies,x:+d.x.toFixed(2),z:+d.z.toFixed(2),hp:d.hp})}
    }}
  requestAnimationFrame(tick)};tick()}"""
# 畫面放得下嗎：firstScreen 是不捲動時標題與每個選項整個都在對話框可見範圍內。
# inner 是說明自己在框內捲動。其餘是捲進來之後在視窗內，而且沒有被別的東西蓋住。
FITS = """()=>{const d=document.querySelector('#dialog[open]'),t=d.querySelector('#text'),
    out={w:innerWidth,h:innerHeight,scroll:d.scrollHeight>d.clientHeight+1,inner:t.scrollHeight>t.clientHeight+1,buttons:[]};
  d.scrollTop=0;const box=d.getBoundingClientRect(),whole=el=>{const r=el.getBoundingClientRect();
    return r.top>=Math.max(0,box.top)-1&&r.bottom<=Math.min(innerHeight,box.bottom)+1};
  out.firstScreen=whole(d.querySelector('#speaker'))&&[...d.querySelectorAll('#answers button')].every(whole);
  const seen=el=>{el.scrollIntoView({block:'nearest'});const r=el.getBoundingClientRect(),top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return r.width>0&&r.top>=-1&&r.left>=-1&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1&&(top===el||el.contains(top))};
  for(const b of d.querySelectorAll('#answers button'))out.buttons.push([b.textContent,seen(b)]);
  out.title=seen(d.querySelector('#speaker'));out.end=seen(d.querySelector('#text'))||d.querySelector('#text').getBoundingClientRect().height>innerHeight;
  d.scrollTop=0;return out}"""


class Run(duel.Run):
    lang, fine = "zh", False

    def url(self, query=""):
        return self.origin + "/demos/floor-054/?diagnostics=1" + ("" if self.fine else "&quality=low") + W[self.lang]["query"] + query

    @property
    def w(self):
        return W[self.lang]


def begin(run, query="", roll=.5, page=None):
    """入口 → 確認出發。出發那一筆亂數固定（注入），其餘亂數不動。"""
    run.gate(query, page=page, title=run.w["gate"])
    run.page.evaluate(one.ROLL, roll)
    run.page.locator("#dialog[open] #answers button").first.click()
    run.wait("d.frame>=4", 150000)
    if not tx.TOLD:
        tx.TOLD.append(print("WebGL Renderer =", run.page.evaluate(tx.RENDERER), flush=True))
    book = run.book()
    assert book["stage"] == "live" and book["direct"] is (roll < .1), book
    return run.state()


def again(run, roll=.5):
    """重讀回到入口，再出發下一趟。"""
    run.page.reload()
    run.page.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent.includes(s)", arg=run.w["gate"])
    return begin(run, page=run.page, roll=roll)


def haul(run, drink=False):
    """check-054-onelife.py keep() 的實際按鍵：橫移讓開直撲、繞背擊破、撿桂花，再擊破東側月痕甲撿鱗，折回中線。"""
    page, full, before = run.page, run.state()["hp"], run.book()
    run.hold("w", "d.bugs==='wind'", 40000)
    run.hold("d", f"d.x>={run.state()['x'] + 1.8}", 8000)
    run.wait("d.bugs==='idle'||d.bugs==='stun'", 15000)
    assert run.state()["hp"] == full and not run.state().get("finds"), run.state()
    run.shot("a-sidestep")      # 躲開但還沒擊破：身上沒有東西
    peek = menu(run, "menu-sidestep") if drink else None      # 對話框開著時世界暫停，看完再走
    if peek and NEW:
        none, four = ("身上還沒有這一趟的收穫", "剩 4 瓶") if run.lang == "zh" else ("You carry nothing from this run yet", "Potions left: 4")
        assert none in peek["文字"] and four in peek["文字"], peek["文字"]
    page.keyboard.down("Shift")
    run.hold("w", "d.z<=-31.6", 15000)
    page.keyboard.up("Shift")
    run.hold("a", "d.x<=-.2", 8000)
    run.wait("d.bugs==='idle'", 15000)
    run.wait(f"d.t>={run.state()['t'] + 1.8}")
    run.hold("j", "d.bugs==='down'", 12000)
    run.wait("d.finds?.includes('beetle')", 5000)
    assert run.w["counts"] in page.locator("#toast").inner_text()
    run.shot("b-petal")
    assert run.state()["hp"] == full, "看穿直撲的路線不該受傷"
    run.hold("d", "d.x>=2.5", 8000)
    run.hold("w", "d.z<=-32.25", 12000)
    assert run.w["moon"] in page.locator("#markers").inner_text(), page.locator("#markers").inner_text()
    run.hold("w", "d.z<=-34.7", 12000)
    if drink:   # 先站著挨一次展殼再出劍，這一趟才有藥可喝
        run.wait(f"d.hp<{full}", 30000)
    run.hold("j", "d.finds?.includes('elite')", 15000)
    run.shot("c-scale")
    assert run.book() == before, "撿到不等於入帳：" + json.dumps(run.book())
    lost = full - run.state()["hp"]
    if drink:
        page.keyboard.press("h")
        run.wait("d.save.potions===3", 15000)
    run.go(x=0)
    d = run.state()
    return {"花徑失血": lost, "HP": d["hp"], "藥水": d["save"]["potions"], "攜帶": d["finds"], "躲開直撲後的選單": peek}


def to_door(run):
    """check-054-onelife.py door() 的塔廊路線，走到王房門前的第一屏。"""
    page = run.page
    page.keyboard.down("Shift")
    run.hold("w", "d.z<=-59.4", 90000)
    page.keyboard.up("Shift")
    run.use("gallery")
    run.wait("d.zone==='tower'", 30000)
    run.hold("d", "d.x>=3.2", 20000)
    run.hold("w", "d.z<=-9", 30000)
    run.hold("a", "d.x<=-3.3", 20000)
    run.hold("w", "d.z<=-17.85", 30000)
    run.hold("d", "d.x>=1.2", 20000)
    run.hold("w", "d.z<=-31.7", 40000)
    run.use("bronze")
    run.speaker(run.w["last"])


def view(run, tag):
    """目前對話框與當下狀態。這是玩家做決定時看到的東西。"""
    d = run.state()
    run.shot(tag)
    return {"畫面": tag, "標題": run.title(), "文字": run.text(), "按鈕": run.buttons(), "HP": d["hp"],
            "藥水": d["save"]["potions"], "攜帶": d.get("finds"), "挑戰檔": run.book()}


def fits(run, tag, sizes=((1280, 720), (390, 844), (844, 390), (667, 375))):
    """原地縮窗：同一個對話框在桌面、窄直窗與橫窗下，不捲動就看得到標題與每個選項，而且都按得到。"""
    page, out, old = run.page, [], run.page.viewport_size
    for w, h in sizes:
        page.set_viewport_size({"width": w, "height": h})
        page.wait_for_timeout(250)
        r = page.evaluate(FITS)
        if r["inner"]:      # 說明在框內捲動時，焦點留在選項上也要能用鍵盤讀到最後一行，再回到開頭
            at = "(()=>{const t=document.querySelector('#dialog[open] #text');return [t.scrollTop,t.scrollHeight-t.scrollTop-t.clientHeight]})()"
            page.keyboard.press("End")
            page.wait_for_timeout(150)
            end = page.evaluate(at)
            page.keyboard.press("Home")
            page.wait_for_timeout(150)
            r["keyboard"] = end[0] > 0 and end[1] <= 1 and page.evaluate(at)[0] == 0
            assert r["keyboard"], (tag, r, end)
        out.append(r)
        if run.shots:
            page.screenshot(path=run.shots / f"{run.name}-{tag}-{w}x{h}.png")
        assert r["title"] and all(b[1] for b in r["buttons"]) and r["firstScreen"], (tag, r)
    page.set_viewport_size(old)
    page.wait_for_timeout(250)
    return out


def door(run, tag="door", sized=False):
    """門前第一屏：三個選項原樣保留，摘要照實際狀態寫。回傳看到的內容。"""
    v = view(run, tag)
    w = run.w
    assert v["按鈕"] == [w["wait"], w["push"], w["leave"]], v["按鈕"]
    assert ("不能撤退" if run.lang == "zh" else "no retreat") in v["文字"].replace("No retreat", "no retreat"), v["文字"]
    assert run.page.evaluate("document.activeElement.textContent") == w["wait"], "預設焦點要在「再想想」，誤按 Enter 不會推門"
    if NEW:
        assert (f"剩 {v['藥水']} 瓶" if run.lang == "zh" else f"Potions left: {v['藥水']}") in v["文字"], v["文字"]
    if sized:
        v["視窗"] = fits(run, tag)
    return v


def menu(run, tag="menu"):
    """挑戰選單：錯過短提示後，還能在這裡確認身上未帶回的東西。看完按繼續。"""
    run.page.keyboard.press("Escape")
    run.speaker(run.w["menu"])
    v = view(run, tag)
    assert run.w["abandon"] in v["按鈕"], v["按鈕"]
    run.page.locator("#dialog[open] #answers button").first.click()
    run.page.wait_for_function("()=>!document.querySelector('#dialog[open]')")
    return v


def settle(run, title, stage, rev):
    run.speaker(title)
    v = view(run, "result")
    v["挑戰檔"] = run.ended(title, stage, rev) if run.lang == "zh" else run.book()
    assert (v["挑戰檔"]["stage"], v["挑戰檔"]["rev"]) == (stage, rev), v["挑戰檔"]
    return v


def gain(a, b):
    """入帳差異，只看挑戰檔前後。"""
    return {"新收藏": [t for t in b["trophies"] if t not in a["trophies"]], "少了的收藏": [t for t in a["trophies"] if t not in b["trophies"]],
            "鱗片": [a["shards"], b["shards"]]}


def reread(run, book, times=2):
    """重讀：挑戰檔一字不變，不補領、不重抽。"""
    for _ in range(times):
        run.page.reload()
        run.page.wait_for_function("s=>document.querySelector('#dialog[open] #speaker')?.textContent.includes(s)", arg=run.w["gate"])
        assert run.book() == book, (run.book(), book)
    run.shot("gate-after")
    return run.text()


def guard(run, start, cleared=False):
    """正式存檔、魚簍、相簿、localStorage 前後逐字相同。這一頁只開過挑戰檔與它的鎖。"""
    end = run.snap()
    assert end["save"] == start["save"], "the shared save changed"
    assert (end["creel"], end["album"], end["local"]) == (start["creel"], start["album"], start["local"]), (start, end)
    assert sorted(set(end["dbs"]) - set(start["dbs"])) in ([DB], []), (start["dbs"], end["dbs"])
    run.quiet()
    run.clean()
    return "合成六人首勝檔" if cleared else "空白正式檔"


def start(new, name, lang="zh", book=None, cleared=False, size=None, video=None):
    """全新的暫存設定檔。可先注入合成挑戰檔或合成的六人首勝正式檔，再記下正式資料的起始快照。"""
    run = new(name)
    run.lang, run.video = lang, video
    if size:
        run.size = size
    page = run.blank()
    if cleared:
        one.fixtures(page)
    if book:
        page.evaluate(one.PUTBOOK, book)
    snap = run.snap()
    run.io.clear()
    return run, snap


def record(name, kind, row):
    row = {"路線": name, "類別": kind, "docs": "候選" if NEW else "基準", **row}
    ROWS.append(row)
    (OUT / f"{name}.json").write_text(json.dumps(row, ensure_ascii=False, indent=1), encoding="utf8", newline="")
    return row


# --- 門前的決定 --------------------------------------------------------------
def empty(new, args):
    """空手直奔王房門前：不虛報損失。先選再想想，從選單確認，再回門前撤退。"""
    run, snap = start(new, "empty")
    begin(run)
    to_door(run)
    first = door(run, sized=True)
    if NEW:
        t = first["文字"]
        assert "身上還沒有這一趟的收穫" in t and "還沒有東西可失去" in t and "會失去" not in t and "折槍柱針只有門後拿得到" in t, t
    run.choose(run.w["wait"])
    run.page.wait_for_function("()=>!document.querySelector('#dialog[open]')")
    assert run.book()["stage"] == "live", "再想想不結束這一趟"
    m = menu(run)
    if NEW:
        assert "身上還沒有這一趟的收穫" in m["文字"] and "剩 4 瓶" in m["文字"], m["文字"]
    run.use("bronze")
    run.speaker(run.w["last"])
    run.choose(run.w["leave"])
    run.speaker(run.w["ask"])
    ask = view(run, "retreat-ask")
    assert ask["按鈕"] == [run.w["wait"], run.w["confirm"]], ask["按鈕"]
    run.choose(run.w["confirm"])
    end = settle(run, "安全撤退", "retired", 2)
    assert gain(FRESH, end["挑戰檔"]) == {"新收藏": [], "少了的收藏": [], "鱗片": [0, 0]} and "沒有帶回新的收藏" in end["文字"], end
    after = reread(run, end["挑戰檔"])
    record("empty", "門前", {"結局": "門前撤退", "門前": first, "選單": m, "撤退確認": ask, "結算": end, "入帳差異": gain(FRESH, end["挑戰檔"]),
                           "重讀後入口": after, "正式檔": guard(run, snap)})
    ok("P.empty", "實走", f"空手直奔門前（HP {first['HP']}、藥水 {first['藥水']}）。再想想後這一趟仍在進行，選單看得到同一份摘要，回門前撤退：沒有新收藏，挑戰檔 retired")


def carry_retreat(new, args):
    """帶著桂花與月痕鱗、路上喝一瓶藥，到門前撤退：兩件都入帳。"""
    run, snap = start(new, "carry-retreat")
    begin(run)
    trip = haul(run, drink=True)
    m = menu(run, "menu-walk")
    to_door(run)
    first = door(run, sized=True)
    assert first["藥水"] == 3 and first["攜帶"] == ["beetle", "elite"] and first["挑戰檔"]["trophies"] == [] and first["挑戰檔"]["shards"] == 0, first
    if NEW:
        t = first["文字"]
        assert "花庭甲殼間的桂花　帶回就成為桂花壓片" in t and "月痕鱗　帶回算一份" in t and "現有 0／3" in t and "剩 3 瓶" in t, t
        assert "倒下或放棄會失去　花庭甲殼間的桂花、月痕鱗" in t and "折槍柱針只有門後拿得到" in t, t
        assert "花庭甲殼間的桂花" in m["文字"] and "月痕鱗" in m["文字"] and "剩 3 瓶" in m["文字"], m["文字"]
    run.choose(run.w["leave"])
    run.speaker(run.w["ask"])
    ask = view(run, "retreat-ask")
    assert "花庭甲殼間的桂花" in ask["文字"] and "月痕鱗" in ask["文字"], ask["文字"]
    run.choose(run.w["confirm"])
    end = settle(run, "安全撤退", "retired", 2)
    assert "新收藏　桂花壓片" in end["文字"] and "月痕鱗　多一片（1／3）" in end["文字"], end["文字"]
    assert gain(FRESH, end["挑戰檔"]) == {"新收藏": ["pressed-petal"], "少了的收藏": [], "鱗片": [0, 1]}, end["挑戰檔"]
    assert end["挑戰檔"]["first"] == {"pressed-petal": {"serial": 1, "at": "doors"}}, end["挑戰檔"]
    after = reread(run, end["挑戰檔"])
    assert "桂花壓片 ✓" in after and "鱗 1／3" in after, after
    record("carry-retreat", "門前", {"結局": "門前撤退", "花徑": trip, "途中選單": m, "門前": first, "撤退確認": ask, "結算": end,
                                   "入帳差異": gain(FRESH, end["挑戰檔"]), "重讀後入口": after, "正式檔": guard(run, snap)})
    ok("P.carry-retreat", "實走", f"橫移讓開直撲、擊破花庭甲與月痕甲、喝一瓶藥，帶著兩件走到門前（HP {first['HP']}、藥水 3）。門前撤退後才入帳：桂花壓片、鱗 1／3，首次帶回記在王房門前。重讀兩次不變")
    ok("P.carry-retreat", "注入", "出發那一筆亂數固定為 0.5（不中獎）")


def fall(run, limit=420):
    """回應第一次換手讓戰鬥開始，之後站回金圈，不出劍、不格擋、不喝藥、不再回應。真實鍵盤，只為了走到倒下這個結局。"""
    page, kb, held, began, answered = run.page, run.page.keyboard, set(), time.time(), False
    try:
        while time.time() - began < limit:
            if page.locator("#dialog[open]").count():
                return page.locator("#dialog[open] #speaker").inner_text()
            d = run.state()
            want = set(("a" if d["x"] > 0 else "d",) if abs(d["x"]) > .35 else ("w" if d["z"] > .35 else "s",) if abs(d["z"] - .35) > .25 else ())
            if not answered and d.get("action") == "answer":
                kb.press("f")
                answered = True
            if d.get("rescue") == "yield":      # 讓出劍路，同伴才打得出第一次破甲
                want = {"s", "d"}
            for k in held - want:
                kb.up(k)
            for k in want - held:
                kb.down(k)
            held = want
            page.wait_for_timeout(16)
    finally:
        for k in held:
            kb.up(k)
    return None


def inside(run, first):
    """推門進王房，開始記錄。"""
    run.choose(run.w["push"])
    run.wait("d.zone==='boss' && d.rescue==='ready'", 30000)
    d = run.state()
    assert d["hp"] == first["HP"] and d["save"]["potions"] == first["藥水"], (d["hp"], first)
    run.page.evaluate(TRACE)
    run.shot("enter")
    return d


def carry_fall(new, args):
    """帶著兩件推門，在王房倒下：本趟收穫全失，舊進度不動。"""
    run, snap = start(new, "carry-fall")
    begin(run)
    trip = haul(run)
    to_door(run)
    first = door(run)
    d = inside(run, first)
    title = fall(run)
    log = run.page.evaluate("window.__f054duel")
    assert title and "倒下" in title, title
    end = settle(run, "倒下了", "defeated", 2)
    t = end["文字"]
    assert "最後一招　阿斯特的" in t and ("−3,250" in t or "−2,700" in t) and "失去　本趟撿到的花庭甲殼間的桂花、月痕鱗" in t and "都還在" in t, t
    assert gain(FRESH, end["挑戰檔"]) == {"新收藏": [], "少了的收藏": [], "鱗片": [0, 0]}, end["挑戰檔"]
    row = duel.digest("fall", "base", title, log, d["hp"])
    after = reread(run, end["挑戰檔"])
    assert "桂花壓片 —" in after and "鱗 0／3" in after, after
    record("carry-fall", "門前", {"結局": "推門後倒下", "花徑": trip, "門前": first, "戰鬥": {k: v for k, v in row.items() if k != "逐招"}, "實測落點": log["lands"],
                                "結算": end, "入帳差異": gain(FRESH, end["挑戰檔"]), "重讀後入口": after, "正式檔": guard(run, snap)})
    ok("P.carry-fall", "實走", f"帶著桂花與月痕鱗推門（進房 HP {d['hp']}），回應第一次換手後站回金圈，不出劍、不格擋、不喝藥直到倒下（同伴治療 {row['同伴治療次數']} 次、受傷合計 {row['受傷合計']}）。"
       "結果框寫最後一招與失去的兩件，挑戰檔 defeated、收藏與鱗片都是 0。這是簡化走法，不代表平衡")


def carry_abandon(new, args):
    """帶著兩件推門後，從選單主動放棄：不帶回。"""
    run, snap = start(new, "carry-abandon")
    begin(run)
    trip = haul(run)
    to_door(run)
    first = door(run)
    inside(run, first)
    run.page.keyboard.press("Escape")
    run.speaker(run.w["menu"])
    m = view(run, "menu-boss")
    if NEW:
        assert "花庭甲殼間的桂花" in m["文字"] and "月痕鱗" in m["文字"], m["文字"]
    run.choose(run.w["abandon"])
    run.speaker("主動放棄")
    ask = view(run, "abandon-ask")
    assert "會失去　花庭甲殼間的桂花、月痕鱗" in ask["文字"], ask["文字"]
    if NEW:
        assert "王房內不能撤退" in ask["文字"] and "北門" not in ask["文字"], ask["文字"]
    run.choose(run.w["sure"])
    end = settle(run, "已放棄這一趟", "abandoned", 2)
    assert gain(FRESH, end["挑戰檔"]) == {"新收藏": [], "少了的收藏": [], "鱗片": [0, 0]}, end["挑戰檔"]
    after = reread(run, end["挑戰檔"])
    record("carry-abandon", "門前", {"結局": "推門後放棄", "花徑": trip, "門前": first, "王房選單": m, "放棄確認": ask, "結算": end,
                                   "入帳差異": gain(FRESH, end["挑戰檔"]), "重讀後入口": after, "正式檔": guard(run, snap)})
    ok("P.carry-abandon", "實走", "帶著兩件推門後從選單主動放棄：確認框列出會失去的兩件，挑戰檔 abandoned，收藏與鱗片都是 0")


def carry_clear(new, args):
    """帶著兩件推門，照原 expert 打法擊倒阿斯特：兩件與柱針一起入帳。正式存檔用合成的六人首勝檔對照。"""
    run, snap = start(new, "carry-clear", cleared=True)
    begin(run)
    trip = haul(run)
    to_door(run)
    first = door(run)
    d = inside(run, first)
    title = duel.fight(run, "expert")
    log = run.page.evaluate("window.__f054duel")
    assert title and "擊倒" in title, title
    end = settle(run, "擊倒", "cleared", 2)
    t = end["文字"]
    assert "新收藏　桂花壓片" in t and "新收藏　折槍柱針" in t and "月痕鱗　多一片（1／3）" in t and "不會解鎖樓層" in t, t
    assert gain(FRESH, end["挑戰檔"]) == {"新收藏": ["pressed-petal", "post-pin"], "少了的收藏": [], "鱗片": [0, 1]}, end["挑戰檔"]
    assert {k: v["at"] for k, v in end["挑戰檔"]["first"].items()} == {"pressed-petal": "boss", "post-pin": "boss"}, end["挑戰檔"]
    row = duel.digest("expert", "base", title, log, d["hp"])
    after = reread(run, end["挑戰檔"])
    record("carry-clear", "門前", {"結局": "推門後擊倒", "花徑": trip, "門前": first, "戰鬥": {k: v for k, v in row.items() if k != "逐招"}, "實測落點": log["lands"],
                                 "結算": end, "入帳差異": gain(FRESH, end["挑戰檔"]), "重讀後入口": after, "正式檔": guard(run, snap, True)})
    ok("P.carry-clear", "實走", f"帶著兩件推門（進房 HP {d['hp']}），原 expert 打法擊倒（受傷合計 {row['受傷合計']}、引鉤入柱 {row['引鉤入柱']}）：桂花壓片、折槍柱針入帳，鱗 1／3")
    ok("P.carry-clear", "唯讀探針", "合成六人首勝檔（護腕、1,200 Col）前後逐字相同，這一頁只開過挑戰檔與它的鎖")
    ok("P.carry-clear", "注入", "合成的六人首勝正式存檔；出發亂數固定 0.5")


ALL = ["pressed-petal", "moon-clasp", "post-pin"]


def repeat_loss(full_set, new, args):
    """撿到桂花、月痕鱗，推門放棄。壓片已有時只列鱗片，滿收藏不得列出任何損失。"""
    name = "full-loss" if full_set else "mixed-loss"
    owned, scales = (ALL, 0) if full_set else (["pressed-petal"], 3)
    book = {**FRESH, "serial": 3, "rev": 6, "stage": "cleared", "trophies": owned, "shards": scales,
            "first": {t: {"serial": 3, "at": "boss"} for t in owned}}
    run, snap = start(new, name, book=book)
    begin(run)
    trip = haul(run)
    to_door(run)
    first = door(run)
    assert first["攜帶"] == ["beetle", "elite"], first
    inside(run, first)
    run.page.keyboard.press("Escape")
    run.speaker(run.w["menu"])
    run.choose(run.w["abandon"])
    run.speaker("主動放棄")
    ask = view(run, "abandon-ask")
    run.choose(run.w["sure"])
    end = settle(run, "已放棄這一趟", "abandoned", 8)
    assert end["挑戰檔"] == {**book, "stage": "abandoned", "serial": 4, "rev": 8}, end["挑戰檔"]
    after = reread(run, end["挑戰檔"])
    record(name, "門前", {"結局": "推門後放棄", "起始挑戰檔（注入）": book, "花徑": trip, "門前": first,
                         "放棄確認": ask, "結算": end, "重讀後入口": after, "正式檔": guard(run, snap)})
    if NEW:
        assert "王房內不能撤退" in ask["文字"] and "北門" not in ask["文字"], ask["文字"]
        if full_set:
            assert "會失去" not in first["文字"], first["文字"]
            for text in (ask["文字"], end["文字"]):
                assert "都已收藏" in text and "失去" not in text, text
        else:
            assert "倒下或放棄會失去　月痕鱗。" in first["文字"], first["文字"]
            assert "會失去　月痕鱗" in ask["文字"].splitlines(), ask["文字"]
            assert "失去　本趟撿到的月痕鱗" in end["文字"].splitlines(), end["文字"]
    ok("P." + name, "注入", "合成挑戰檔，出發亂數固定 0.5")
    ok("P." + name, "實走", "撿兩件推門後放棄，重讀後舊收藏、鱗片與第一次取得地點仍相同")


def full(new, args):
    """收藏已齊：帶著兩件到門前不說會多什麼，撤退後一件也不多。下一趟空手到門前。"""
    book = {"schema": 1, "serial": 3, "rev": 6, "stage": "cleared", "shards": 0, "trophies": ALL, "first": {t: {"serial": 3, "at": "boss"} for t in ALL}}
    run, snap = start(new, "full", book=book)
    begin(run)
    trip = haul(run)
    to_door(run)
    first = door(run, sized=True)
    if NEW:
        t = first["文字"]
        assert "桂花壓片已經有了" in t and "月痕鱗扣已經有了" in t and "三件收藏都已帶回" in t, t
        assert "會失去" not in t and "帶回就成為" not in t and "算一份" not in t and "只有門後拿得到" not in t, t
    run.choose(run.w["leave"])
    run.speaker(run.w["ask"])
    ask = view(run, "retreat-ask")
    run.choose(run.w["confirm"])
    end = settle(run, "安全撤退", "retired", 8)
    assert gain(book, end["挑戰檔"]) == {"新收藏": [], "少了的收藏": [], "鱗片": [0, 0]} and end["挑戰檔"]["first"] == book["first"], end["挑戰檔"]
    assert "新收藏" not in end["文字"] and "已經有了" in end["文字"], end["文字"]
    again(run)
    to_door(run)
    second = door(run, "door-empty")
    if NEW:
        t = second["文字"]
        assert "身上還沒有這一趟的收穫" in t and "還沒有東西可失去" in t and "三件收藏都已帶回" in t and "會失去" not in t, t
    run.choose(run.w["leave"])
    run.speaker(run.w["ask"])
    run.choose(run.w["confirm"])
    last = settle(run, "安全撤退", "retired", 10)
    assert gain(book, last["挑戰檔"]) == {"新收藏": [], "少了的收藏": [], "鱗片": [0, 0]}, last["挑戰檔"]
    record("full", "門前", {"結局": "門前撤退 × 2", "起始挑戰檔（注入）": book, "花徑": trip, "門前": first, "撤退確認": ask, "結算": end,
                          "入帳差異": gain(book, end["挑戰檔"]), "第二趟空手門前": second, "第二趟結算": last, "正式檔": guard(run, snap)})
    ok("P.full", "實走", "三件都有的挑戰檔：帶著桂花與鱗到門前，第一屏寫三件都已經有、沒有「會失去」。撤退後收藏仍是三件、首次帶回紀錄不變。下一趟空手到門前也一樣")
    ok("P.full", "注入", "起始挑戰檔是合成的（三件收藏、第 3 趟擊倒）")


def three(new, args):
    """已持三片鱗：門前寫這一片帶回必成。帶回後成扣。下一趟再撿鱗：門前寫已有扣飾、不再累積。"""
    book = {"schema": 1, "serial": 3, "rev": 6, "stage": "retired", "shards": 3, "trophies": ["pressed-petal"], "first": {"pressed-petal": {"serial": 1, "at": "gate"}}}
    run, snap = start(new, "three", book=book)
    begin(run)
    trip = haul(run)
    to_door(run)
    first = door(run)
    if NEW:
        t = first["文字"]
        assert "已有三片鱗，這一片帶回必成月痕鱗扣" in t and "桂花壓片已經有了" in t and "倒下或放棄會失去　月痕鱗。" in t and "算一份" not in t, t
    run.choose(run.w["leave"])
    run.speaker(run.w["ask"])
    run.choose(run.w["confirm"])
    end = settle(run, "安全撤退", "retired", 8)
    assert gain(book, end["挑戰檔"]) == {"新收藏": ["moon-clasp"], "少了的收藏": [], "鱗片": [3, 0]} and "新收藏　月痕鱗扣" in end["文字"], end
    again(run)
    haul(run)
    to_door(run)
    second = door(run, "door-clasp")
    if NEW:
        t = second["文字"]
        assert "月痕鱗扣已經有了，帶回也不再累積" in t and "必成" not in t and "會失去" not in t and "折槍柱針只有門後拿得到" in t, t
    run.choose(run.w["leave"])
    run.speaker(run.w["ask"])
    run.choose(run.w["confirm"])
    last = settle(run, "安全撤退", "retired", 10)
    assert gain(end["挑戰檔"], last["挑戰檔"]) == {"新收藏": [], "少了的收藏": [], "鱗片": [0, 0]}, last["挑戰檔"]
    record("three", "門前", {"結局": "門前撤退 × 2", "起始挑戰檔（注入）": book, "花徑": trip, "門前": first, "結算": end, "入帳差異": gain(book, end["挑戰檔"]),
                           "第二趟門前（已成扣飾）": second, "第二趟結算": last, "正式檔": guard(run, snap)})
    ok("P.three", "實走", "已有三片鱗的挑戰檔：門前寫「這一片帶回必成」，帶回後成月痕鱗扣、鱗片歸 0。下一趟再撿鱗，門前改寫「已經有了，不再累積」，帶回後不變")
    ok("P.three", "注入", "起始挑戰檔是合成的（桂花壓片、鱗 3／3）；兩趟出發亂數都固定 0.5")


def carry_en(new, args):
    """英文：帶著兩件到門前、進王房看選單、放棄。"""
    run, snap = start(new, "carry-en", lang="en")
    begin(run)
    trip = haul(run, drink=True)
    to_door(run)
    first = door(run, sized=True)
    if NEW:
        t = first["文字"]
        assert "the osmanthus from a beetle’s shell — brought back" in t and "a moon scale — a return counts once" in t and "you hold 0 of 3" in t, t
        assert "Falling or abandoning loses the osmanthus from a beetle’s shell, a moon scale." in t and "only won beyond these doors" in t, t
        assert not any("\u3400" <= c <= "\u9fff" for c in t), t
    inside(run, first)
    run.page.keyboard.press("Escape")
    run.speaker(run.w["menu"])
    m = view(run, "menu-boss")
    run.choose(run.w["abandon"])
    run.speaker("Abandon and keep nothing")
    ask = view(run, "abandon-ask")
    run.choose(run.w["sure"])
    run.speaker(run.w["gone"])
    end = settle(run, run.w["gone"], "abandoned", 2)
    if NEW:
        assert "no retreat inside the boss room" in ask["文字"] and "north gate" not in ask["文字"], ask["文字"]
        assert "You would lose: the osmanthus from a beetle’s shell, a moon scale" in ask["文字"], ask["文字"]
        assert "Lost from this run: the osmanthus from a beetle’s shell, a moon scale" in end["文字"], end["文字"]
        assert not any("\u3400" <= c <= "\u9fff" for c in ask["文字"] + end["文字"])
    assert gain(FRESH, end["挑戰檔"]) == {"新收藏": [], "少了的收藏": [], "鱗片": [0, 0]}, end["挑戰檔"]
    record("carry-en", "門前", {"結局": "推門後放棄（英文）", "花徑": trip, "門前": first, "王房選單": m, "放棄確認": ask, "結算": end,
                              "入帳差異": gain(FRESH, end["挑戰檔"]), "正式檔": guard(run, snap)})
    ok("P.carry-en", "實走", "英文介面走同一條路：門前摘要沒有中文字，進王房後選單看得到身上兩件，放棄後挑戰檔 abandoned")


def sizes(new, args):
    """直接以窄直窗與橫窗載入（不是縮窗），中英各一：空手走到門前，第一屏與選單的標題與選項都按得到。"""
    out = []
    for lang in ("zh", "en"):
        for size in ((390, 844), (844, 390)):
            name = f"sizes-{lang}-{size[0]}x{size[1]}"
            run, snap = start(new, name, lang=lang, size=size)
            begin(run)
            to_door(run)
            first = door(run)
            first["視窗"] = fits(run, "door", (size,))
            run.choose(run.w["wait"])
            run.page.wait_for_function("()=>!document.querySelector('#dialog[open]')")
            run.page.keyboard.press("Escape")
            run.speaker(run.w["menu"])
            m = view(run, "menu")
            m["視窗"] = fits(run, "menu", (size,))
            run.choose(run.w["abandon"])
            run.choose(run.w["sure"])
            run.speaker(run.w["gone"])
            assert run.book()["stage"] == "abandoned", run.book()
            guard(run, snap)
            out.append({"語言": lang, "視窗": list(size), "門前": first, "選單": m})
            run.close()
    record("sizes", "門前", {"結局": "放棄", "各視窗": out})
    ok("P.sizes", "實走", "390×844 與 844×390 直接載入，中英各走一趟到門前：第一屏與選單的標題、每個選項捲進來後都在視窗內且沒有被遮住。"
       + "需要捲動才看得到全部選項的：" + ("、".join(f"{o['語言']} {o['視窗'][0]}×{o['視窗'][1]} {k}" for o in out for k in ("門前", "選單") if not o[k]["視窗"][0]["firstScreen"]) or "無"))


# --- 熟練腳本只漏一件事 --------------------------------------------------------
FORKS = {
    "expert": dict(說明="對照：原 expert 的按法（第二階段左柱、第三階段右柱都誘鉤）"),
    "miss3": dict(miss={3}, 說明="只漏第三階段的誘鉤 Q，照樣退出扇形，之後照原策略留在柱側"),
    "miss3-ring": dict(miss={3}, after="ring", 說明="只漏第三階段的誘鉤 Q，退出扇形，鉤落空後立刻走回金圈等換手"),
    "miss3-step": dict(miss={3}, after="step", 說明="同 miss3-ring，但每次直刺預告期間橫移到紅線外，落點後再回金圈"),
    "late3": dict(stay={3}, 說明="第三階段有按 Q，卻留在扇形裡沒退出"),
    "nolure": dict(miss={2, 3}, 說明="整趟都不誘鉤，兩次鉤都退出扇形"),
    "loneq": dict(miss={2, 3}, lone=True, 說明="整趟都不誘鉤；每次鉤退到柱邊範圍外之後單按一次 Q"),
    "hook-quit": dict(quit=True, 說明="第二階段誘鉤成功後，不擊倒阿斯特，從選單主動放棄"),
}


def fight(run, plan, ops, limit=300):
    """duel.fight 的 expert 分支，加上一次只改一件事的分岔。回傳結束時的對話框標題；quit 的分岔回傳 'QUIT'。"""
    page, kb, held = run.page, run.page.keyboard, set()
    miss, stay, after = plan.get("miss", ()), plan.get("stay", ()), plan.get("after", "post")

    def keys(*want):
        for k in held - set(want):
            kb.up(k)
        for k in set(want) - held:
            kb.down(k)
        held.clear()
        held.update(want)

    def toward(d, x=None, z=None, slack=.12):
        out = []
        if x is not None and abs(d["x"] - x) > slack:
            out.append("a" if d["x"] > x else "d")
        if z is not None and abs(d["z"] - z) > slack:
            out.append("w" if d["z"] > z else "s")
        return out

    def op(name, d, press=True):
        if press:
            kb.press("q")
        ops.append({"t": round(d["t"], 3), "操作": name, "階段": (d.get("boss") or {}).get("phase"), "招式": d.get("rescue"), "x": round(d["x"], 2), "z": round(d["z"], 2),
                    "當下提示": (d.get("boss") or {}).get("cue"), "可互動": d.get("action")})

    seen, at, origin, lured, pressed, skipped, lone, loose, began, shots = None, 0, None, False, False, False, False, False, time.time(), set()

    def once(tag, when):
        if when and tag not in shots:
            shots.add(tag)
            run.shot(tag)
    try:
        while time.time() - began < limit:
            if page.locator("#dialog[open]").count():
                keys()
                return page.locator("#dialog[open] #speaker").inner_text()
            d = run.state()
            stage, boss = d.get("rescue"), d.get("boss") or {}
            if stage != seen:
                # 鉤之後直接接直刺：鉤沒有咬住柱角，第三階段的兩次直刺沒有被截斷。
                loose = seen == "hook" and stage == "thrust"
                seen, at, pressed, lured, skipped, lone = stage, d["t"], False, False, False, False
                origin = {"x": d["x"], "z": d["z"]}
            age, phase = d["t"] - at, boss.get("phase", 1)
            once(f"forecast{phase}", stage == "guard" and age > .4)
            once(f"hook{phase}", stage == "hook" and age > 1.2)
            once(f"hook{phase}-land", stage == "hook" and age > LAND["hook"] - .05)
            once("caught", stage == "caught" and age > .3)
            once(f"stun{phase}", stage == "stun" and age > .5)
            once(f"thrust{phase}-{1 + int(age // MOVES['thrust'][0])}", stage == "thrust" and age % MOVES["thrust"][0] > 1.2)
            if plan.get("quit") and boss.get("caught", 0) >= 1 and stage == "ready":
                keys()
                return "QUIT"
            if stage == "ready":
                if d.get("action") == "answer":
                    keys()
                    if not pressed:
                        kb.press("q" if phase == 2 else "f")
                        pressed = True
                else:
                    keys(*(toward(d, x=0, slack=.35) or toward(d, z=.35, slack=.25)))
            elif stage == "yield":
                side = "d" if phase == 2 or origin["x"] >= 0 else "a"
                out = abs(d["x"]) > 1.78 and d["z"] > origin["z"] + 1.05
                keys(*([] if out else ["s", side]))
            elif stage == "stun":
                if abs(d["x"]) > 3.35:
                    keys("a" if d["x"] > 0 else "d")
                elif d["z"] > -.87:
                    keys("w")
                else:
                    keys("j")
            elif stage in ("guard", "thrust", "hook", "caught"):
                side = -1 if phase == 2 else 1
                if loose and after != "post":
                    beat = age % MOVES["thrust"][0]
                    if after == "step" and beat < LAND["thrust"] + .1:
                        keys(*([] if d["x"] >= 1.9 else ["d"]))     # 直刺線寬 2.6：預告期間站到 x ≥ 1.9
                    else:
                        keys(*(toward(d, x=0, slack=.35) or toward(d, z=.35, slack=.25)))
                elif phase == 1 or lured or skipped or boss.get("caught", 0) >= phase - 1 and stage == "caught":
                    keys(*(["s"] if (lured or skipped) and d["z"] < 2.25 and phase not in stay else []))
                    if plan.get("lone") and skipped and not lone and stage == "hook" and d["z"] >= 2.25 and d.get("action") != "bait":
                        op("單按 Q（柱邊範圍外）", d)
                        lone = True
                elif d.get("action") == "bait":
                    keys()
                    if phase in miss:
                        op("漏按誘鉤 Q", d, False)
                        skipped = True
                    else:
                        op("Q 誘鉤", d)
                        lured = True
                elif d["z"] < -1.3:
                    keys("s")
                elif side * d["x"] < 2.96:
                    keys("a" if side < 0 else "d")
                else:
                    keys()
            else:
                keys()
            page.wait_for_timeout(16)
    finally:
        for k in list(held):
            kb.up(k)
    return None


def fork(name, new, args):
    plan = FORKS[name]
    for rule in args.rules:
        label = name if rule == "base" else f"{name}-{rule}"
        run, snap = start(new, label, video=OUT / f"video-{label}" if args.video else None)
        begin(run, duel.RULES[rule])
        duel.to_boss(run)
        d = run.state()
        run.page.evaluate(TRACE)
        run.shot("enter")
        ops = []
        title = fight(run, plan, ops)
        log = run.page.evaluate("window.__f054duel")
        for e in log["events"]:
            wall = e.pop("wall")
            if args.video:
                e["影片秒"] = round(wall / 1000 - run.began, 1)
        assert title is not None, "逾時：這條腳本沒有打完"
        finds, extra = run.state().get("finds"), {}
        if title == "QUIT":
            run.page.keyboard.press("Escape")
            run.speaker(run.w["menu"])
            extra["王房選單"] = view(run, "menu-boss")
            if NEW:
                assert "柱角崩下的槍尖　擊倒阿斯特才帶得走" in extra["王房選單"]["文字"], extra["王房選單"]["文字"]
            run.choose(run.w["abandon"])
            run.speaker("主動放棄")
            extra["放棄確認"] = view(run, "abandon-ask")
            assert "會失去　柱角崩下的槍尖" in extra["放棄確認"]["文字"], extra["放棄確認"]["文字"]
            run.choose(run.w["sure"])
            end = settle(run, "已放棄這一趟", "abandoned", 2)
        else:
            assert "擊倒" in title, title
            end = settle(run, "擊倒", "cleared", 2)
        row = duel.digest(name, rule, title, log, d["hp"])
        lands, book = log["lands"], end["挑戰檔"]
        p3 = [x for x in lands if x["phase"] == 3]
        stuns = [e for e in log["events"] if e["stage"] == "stun" and e.get("window")]
        row.update({"說明": plan["說明"], "藥水起始": d["save"]["potions"], "藥水結束": (log["events"][-1] or {}).get("potions"), "本趟見證": finds,
                    "入帳差異": gain(FRESH, book), "各階段破甲秒": {e["phase"]: round(e["window"], 2) for e in stuns},
                    "第三階段實測落點": [(x["move"], x["target"], "在範圍內" if x["exposed"] else "不在範圍內", -x["loss"]) for x in p3]})
        # 柱針只在同一趟誘鉤入柱並擊倒時才有。
        pin = "post-pin" in book["trophies"]
        assert pin == (title != "QUIT" and row["引鉤入柱"] >= 1), (pin, title, row["引鉤入柱"])
        assert ("hook" in (finds or [])) == (row["引鉤入柱"] >= 1), (finds, row["引鉤入柱"])
        if name in ("nolure", "loneq"):
            assert row["引鉤入柱"] == 0 and not pin and "折槍柱針" not in end["文字"], (row["引鉤入柱"], end["文字"])
        if name == "loneq":
            assert [o for o in ops if o["操作"].startswith("單按")], ops
        if name == "expert":
            assert row["引鉤入柱"] == 2 and row["受傷合計"] == 0 and [x["move"] for x in p3] == ["hook"], (row["引鉤入柱"], p3)
        if name.startswith("miss3") or name == "late3":
            # 第二階段已引柱，第三階段失手仍然拿得到柱針。鉤沒有咬柱，兩次直刺真的落下。
            # 對照規則下破甲較短，同一階段可能再來一輪，所以只有原版要求剛好三招。
            moves = [x["move"] for x in p3]
            assert row["引鉤入柱"] == 1 and pin and (moves if rule == "base" else moves[:3]) == ["hook", "thrust", "thrust"], (row["引鉤入柱"], p3)
        if name == "late3":
            assert p3[0]["exposed"] and p3[0]["loss"] == 2700, p3[0]
        record(label, "分岔", {"規則": rule, "戰鬥": {k: v for k, v in row.items() if k != "逐招"}, "逐招（落點秒是推算）": row["逐招"], "實測落點": lands, "操作": ops,
                             "結算": end, "事件": log["events"], "正式檔": guard(run, snap), **extra})
        ok(f"P.{label}", "實走", f"{plan['說明']}：{row['結果']}，受傷合計 {row['受傷合計']}，引鉤入柱 {row['引鉤入柱']}，破甲秒 {row['各階段破甲秒']}，"
           f"第三階段落點 {row['第三階段實測落點']}，柱針 {'有' if pin else '沒有'}")
        run.close()


def call_probe(new, args):
    """救援對照（rescue=call）下 Q 的先後順序。換手與誘鉤優先；求援只在生命低於 45%、不在紅區、同伴夠近、冷卻結束時生效。

    為了壓低生命，先回應一次換手但不出劍，站在金圈挨三次直刺。這是簡化走法，不代表平衡。"""
    run, snap = start(new, "call-probe")
    begin(run, duel.RULES["C"])
    duel.to_boss(run)
    page, kb, full, notes = run.page, run.page.keyboard, run.state()["hp"], []
    page.evaluate(TRACE)

    def q(step):
        d = run.state()
        b = d.get("boss") or {}
        kb.press("q")
        page.wait_for_timeout(300)
        e = run.state()
        c = e.get("boss") or {}
        row = {"步驟": step, "t": round(d["t"], 2), "HP": d["hp"], "HP比例": round(d["hp"] / full, 2), "招式": d.get("rescue"), "位置": [round(d["x"], 2), round(d["z"], 2)],
               "可互動": d.get("action"), "按後招式": e.get("rescue"), "求援次數": [b["raid"]["saves"], c["raid"]["saves"]], "治療次數": [b["raid"]["heals"], c["raid"]["heals"]],
               "換手": [b.get("passes"), c.get("passes")], "引鉤": [b.get("caught"), c.get("caught")], "畫面上最後一則短提示": page.locator("#toast").inner_text()}
        notes.append(row)
        run.shot(f"q{len(notes)}")
        print("call-probe", json.dumps(row, ensure_ascii=False), flush=True)
        return row

    def ring():
        run.go(x=0, z=.35, slack=.25)
        run.wait("d.action==='answer'", 15000)

    def back_off():
        kb.down("s")
        run.hold("d", "d.rescue!=='yield'", 6000)
        kb.up("s")

    # 先回應一次換手（F），讓出劍路，破甲時不出劍。站回金圈挨三次直刺，生命降到 45% 以下。
    ring()
    kb.press("f")
    run.wait("d.rescue==='yield'", 5000)
    back_off()
    run.wait("d.rescue==='stun'", 8000)
    run.go(x=0, z=.35, slack=.25)
    run.wait(f"d.hp<={full - 3 * 3250}", 90000)
    assert run.state()["hp"] == full - 3 * 3250 and run.state()["boss"]["raid"]["heals"] == 0, run.state()["hp"]
    # 1 第四次直刺的預告期間，人還在紅線上按 Q。
    run.wait("d.rescue==='ready'", 15000)
    run.wait("d.rescue==='thrust'", 15000)
    page.wait_for_timeout(300)
    a = q("紅區內按 Q")
    run.hold("d", "d.x>=1.9", 3000)
    assert a["求援次數"][0] == a["求援次數"][1] and a["治療次數"] == [0, 0] and "紅區" in a["畫面上最後一則短提示"], a
    run.wait("d.rescue==='ready'", 15000)
    assert run.state()["hp"] == full - 3 * 3250, "橫移讓開第四次直刺"
    # 2 生命仍低，站進金圈按 Q：應該是回應換手，不是求援。
    ring()
    b = q("金圈內按 Q（同時符合換手與求援的生命條件）")
    assert b["按後招式"] == "yield" and b["求援次數"][0] == b["求援次數"][1], b
    back_off()
    run.wait("d.rescue==='stun'", 8000)
    began, held = time.time(), None
    while (d := run.state())["boss"]["phase"] == 1 and time.time() - began < 12:
        key = ("a" if d["x"] > 0 else "d") if abs(d["x"]) > 3.35 else "w" if d["z"] > -.87 else "j"
        if key != held:
            if held:
                kb.up(held)
            kb.down(key)
            held = key
        page.wait_for_timeout(16)
    kb.up(held)
    assert run.state()["boss"]["phase"] == 2, run.state()["boss"]
    # 3 第二階段左柱：生命仍低，在柱邊按 Q：應該是誘鉤，不是求援。
    run.hold("a", "d.x<=-2.96", 6000)
    run.wait("d.action==='bait'", 20000)
    c = q("柱邊按 Q（同時符合誘鉤與求援的生命條件）")
    run.hold("s", "d.z>=2.25", 4000)
    run.wait("d.rescue==='caught'", 6000)
    d = run.state()
    assert d["boss"]["caught"] == 1 and c["求援次數"][0] == c["求援次數"][1] and d["hp"] == full - 3 * 3250 and d["finds"] == ["hook"], (c, d["boss"])
    # 4 跑到離同伴很遠的南側按 Q，冷卻中再按一次，然後等結果。
    run.wait("d.rescue==='ready'", 6000)
    kb.down("Shift")
    run.hold("s", "d.z>=12.5", 8000)
    kb.up("Shift")
    far = q("遠離同伴按 Q")
    page.wait_for_timeout(700)
    cool = q("冷卻中再按 Q")
    page.wait_for_timeout(4600)
    d = run.state()
    late = {"步驟": "遠離同伴：等 5.9 秒後", "HP": d["hp"], "求援次數": d["boss"]["raid"]["saves"], "治療次數": d["boss"]["raid"]["heals"], "畫面上最後一則短提示": page.locator("#toast").inner_text()}
    notes.append(late)
    run.shot("q-far-result")
    print("call-probe", json.dumps(late, ensure_ascii=False), flush=True)
    assert far["求援次數"][1] == far["求援次數"][0] + 1 and cool["求援次數"][0] == cool["求援次數"][1], (far, cool)
    # 5 冷卻結束後回到同伴附近、紅區外再按。
    kb.down("Shift")
    run.hold("w", "d.z<=2.6", 8000)
    kb.up("Shift")
    run.go(x=1.9, slack=.3)
    page.wait_for_timeout(1500)
    near = q("冷卻後、靠近同伴、紅區外按 Q")
    before = near["治療次數"][0]
    run.wait(f"d.boss.raid.heals>{before}", 8000)
    d = run.state()
    healed = {"步驟": "冷卻後：同伴治療", "HP": d["hp"], "求援次數": d["boss"]["raid"]["saves"], "治療次數": d["boss"]["raid"]["heals"]}
    notes.append(healed)
    run.shot("q-near-result")
    assert near["求援次數"][1] == near["求援次數"][0] + 1, near
    log = page.evaluate("window.__f054duel")
    page.keyboard.press("Escape")
    run.speaker(run.w["menu"])
    run.choose(run.w["abandon"])
    run.speaker("主動放棄")
    run.choose(run.w["sure"])
    end = settle(run, "已放棄這一趟", "abandoned", 2)
    assert gain(FRESH, end["挑戰檔"]) == {"新收藏": [], "少了的收藏": [], "鱗片": [0, 0]}, end["挑戰檔"]
    record("call-probe", "分岔", {"規則": "C", "說明": call_probe.__doc__.split("\n")[0], "逐次按 Q": notes, "實測落點": log["lands"], "結算": end, "正式檔": guard(run, snap)})
    ok("P.call-probe", "實走", "救援對照下依序按 Q：紅區內（只提示、不求援）→ 金圈內（回應換手）→ 柱邊（誘鉤入柱）→ 遠離同伴（求援送出，"
       f"5.9 秒後治療次數 {late['治療次數']}、提示「{late['畫面上最後一則短提示']}」）→ 冷卻中（不再送出）→ 冷卻後靠近同伴（治療 {healed['治療次數']} 次、HP {healed['HP']}）。最後主動放棄，柱針沒有入帳")


ROUTES = {"empty": empty, "carry-retreat": carry_retreat, "carry-fall": carry_fall, "carry-abandon": carry_abandon, "carry-clear": carry_clear,
          "mixed-loss": partial(repeat_loss, False), "full-loss": partial(repeat_loss, True),
          "full": full, "three": three, "carry-en": carry_en, "sizes": sizes, **{k: partial(fork, k) for k in FORKS}, "call-probe": call_probe}


def main():
    global NEW, OUT
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--only", nargs="+", choices=list(ROUTES))
    parser.add_argument("--rules", nargs="+", choices=list(duel.RULES), default=["base"], help="分岔路線用的對照規則，預設只跑原版")
    parser.add_argument("--docs", type=Path, default=HERE.parents[2] / "docs")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--video", action="store_true", help="分岔路線每一趟錄成 OUT/video-路線/*.webm")
    parser.add_argument("--fine", action="store_true", help="標準畫質（預設和其他挑戰測試一樣是低畫質）")
    parser.add_argument("--still", action="store_true", help="模擬系統的「減少動態」")
    parser.add_argument("--gpu", action="store_true", help="ANGLE D3D11 instead of SwiftShader")
    args = parser.parse_args()
    if args.gpu:
        sheet.GPU[:] = tx.D3D11
    OUT = args.out
    OUT.mkdir(parents=True, exist_ok=True)
    NEW = "export function outlook" in (args.docs / "demos/floor-054/one-life-core.js").read_text(encoding="utf8")
    failed, times = [], {}
    with sheet.Server(("127.0.0.1", 0), partial(sheet.Quiet, directory=str(args.docs.resolve()))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        print("serving", args.docs.resolve(), "| 門前摘要", "有（候選）" if NEW else "沒有（基準，只記錄）", "| launch args", " ".join(sheet.GPU), flush=True)
        try:
            for name in args.only or ROUTES:
                runs, began = [], time.time()

                def new(label):
                    run = Run(pw, origin, label, OUT)
                    run.fine = args.fine
                    if args.still:
                        launch = run.launch
                        run.launch = lambda: (launch(), run.page.emulate_media(reduced_motion="reduce"))
                    runs.append(run)
                    return run
                try:
                    ROUTES[name](new, args)
                    print("PASS", name, flush=True)
                except Exception as error:
                    failed.append(name)
                    run = runs[-1] if runs else None
                    print("FAIL", name, type(error).__name__, str(error)[:1500], flush=True)
                    if run and run.page and not run.page.is_closed():
                        print(run.page.evaluate("[document.body?.innerText.slice(0,600),document.querySelector('#world')?.dataset.metrics]"), run.problems, run.io[-12:])
                        run.page.screenshot(path=OUT / f"{run.name}-failure.png")
                finally:
                    for run in runs:
                        run.close()
                    times[name] = round(time.time() - began)
        finally:
            server.shutdown()
    for column in ("實走", "注入", "唯讀探針"):
        print(f"\n== {column} ==")
        for item, col, text in one.LEDGER:
            if col == column:
                print(f"{item}  {text}")
    (OUT / "summary.json").write_text(json.dumps([{k: v for k, v in r.items() if k != "事件"} for r in ROWS], ensure_ascii=False, indent=1), encoding="utf8", newline="")
    print("\n耗時（秒）", json.dumps(times, ensure_ascii=False), "FAILED " + " ".join(failed) if failed else "ALL PASS")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
