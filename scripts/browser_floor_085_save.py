"""第 85 層存檔的實機檢查：重新載入後進度還在、Boss 戰中不寫入、兩個分頁、存檔毀損、存檔分頁（桌機與手機）。

用法：python scripts/browser_floor_085_save.py [--out 截圖目錄]
"""
import argparse
import json
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_ready

KEY = "floor-085:save"


def data(page):
    return json.loads(page.evaluate(f"localStorage.getItem('{KEY}')") or '{"data":{}}')["data"]


def load(page, url):
    page.goto(url)
    wait_ready(page)
    page.wait_for_timeout(700)


def run(context, url, out, phone):
    errors = []
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    # 改版前的進度
    page.goto(url.split("demos/")[0] + "demos/floor-085/audio.js")
    page.evaluate("localStorage.setItem('f085.col', '2000'); localStorage.setItem('f085.bag', '{\"wet_leaf\":4}')")
    load(page, url)
    assert page.evaluate("[__f085.wallet.col(), __f085.bag.count('wet_leaf')]") == [2000, 4], "old keys not read"
    assert page.evaluate("localStorage.getItem('f085.col')") is None and data(page)["f085.col"] == "2000"
    # 真的打倒一隻魔物、換主角、切到夜晚、花錢，然後立刻重新載入
    page.evaluate("(() => { const f = __f085; f.fight.killFoe(f.foes.list[0]); f.wallet.add(-300); f.quest.interact('barrel'); return f.switchHero(2); })()")
    page.wait_for_function("__f085.hero.id === 'asuna'", timeout=60000)
    page.locator("#nightbtn").evaluate("(b) => b.click()")
    page.wait_for_timeout(200)
    want = page.evaluate("[__f085.fight.exp, __f085.wallet.col(), __f085.quest.step.id, __f085.hero.id, __f085.state.night]")
    assert want[0] > 0 and want[1:] == [1700, "toLake", "asuna", True], want
    load(page, url)
    got = page.evaluate("[__f085.fight.exp, __f085.wallet.col(), __f085.quest.step.id, __f085.hero.id, __f085.state.night]")
    assert got == want, f"lost on reload: {want} -> {got}"
    # Boss 戰：中途離開等於沒打
    page.evaluate("(() => { const f = __f085; f.travel('hall'); f.fight.pc.hp = 1e9; })()")
    page.wait_for_function("__f085.fight.bossBusy", timeout=30000)
    page.evaluate("(() => { const f = __f085; f.wallet.add(-100); f.fight.exp += 7; })()")
    page.wait_for_timeout(900)
    assert data(page)["f085.col"] == "1700" and json.loads(data(page)["f085.growth"])["exp"] == want[0], "saved during the boss fight"
    load(page, url)
    assert page.evaluate("[__f085.fight.exp, __f085.wallet.col()]") == want[:2]
    # 戰敗後重試：沒有獎勵
    page.evaluate("(() => { const f = __f085; f.travel('hall'); f.fight.pc.hp = 1e9; })()")
    page.wait_for_function("__f085.fight.bossBusy", timeout=30000)
    page.evaluate("__f085.fight.pc.hurt(2e9)")
    page.wait_for_function("!__f085.fight.pc.dead && !__f085.fight.bossBusy", timeout=60000)
    assert page.evaluate("__f085.wallet.col()") == 1700, "paid without a win"
    # 打贏：旗標、經驗值與 8,500 Col 一起寫入，只付一次
    page.evaluate("(() => { const f = __f085; f.travel('hall'); f.fight.pc.hp = 1e9; })()")
    page.wait_for_function("__f085.fight.bossBusy", timeout=30000)
    page.evaluate("(() => { const f = __f085.fight; f.tri.dead = true; f.bossDeath(); })()")
    page.wait_for_function("__f085.fight.defeatedShown", timeout=90000)
    page.wait_for_timeout(900)
    saved = data(page)
    assert "trihead_defeated" in saved["f085.quest"] and json.loads(saved["f085.growth"])["exp"] > want[0], "win not saved"
    assert saved["f085.col"] == "10200" and "8,500" in page.locator("#result-body").inner_text(), saved["f085.col"]
    load(page, url)
    assert page.evaluate("[__f085.wallet.col(), __f085.boss.dead]") == [10200, True], "reward lost or boss back after a reload"
    page.evaluate("__f085.fight.showResult()")
    assert page.evaluate("__f085.wallet.col()") == 10200 and "8,500" not in page.locator("#result-body").inner_text(), "paid twice"
    page.evaluate("document.getElementById('result').classList.remove('on'); __f085.travel('nidrat')")
    # 存檔分頁
    page.evaluate("(() => { const j = __f085.journal; j.tab = 'save'; j.toggle(true); })()")
    page.wait_for_timeout(500)
    assert "上次保存" in page.locator("#journal .save").inner_text()
    page.locator('#journal [data-save="export"]').click()
    text = page.locator("#journal .save textarea").input_value()
    assert json.loads(text)["format"] == "floor-085-save"
    if out:
        page.screenshot(path=str(out / f"save-{'phone' if phone else 'desktop'}.png"))
    page.locator("#journal .save textarea").press_sequentially("onm")  # 打字不會觸發日誌、日夜、地圖的快捷鍵
    assert page.evaluate("__f085.journal.open && !__f085.hud.open && __f085.state.night"), "typing reached the game keys"
    page.locator('#journal [data-save="reset"]').click()
    assert "再按一次" in page.locator("#journal .save").inner_text()
    page.evaluate("__f085.journal.toggle(false)")
    # 兩個分頁：第二頁存檔後，第一頁不再寫入
    if not phone:
        other = context.new_page()
        load(other, url)
        other.evaluate("(__f085.wallet.add(5000), __f085.store.flush())")
        new = data(other)["f085.col"]
        page.wait_for_function("__f085.store.problem().includes('另一個分頁')", timeout=10000)
        page.evaluate("(__f085.wallet.add(-1), __f085.store.flush())")
        assert data(page)["f085.col"] == new, "old tab overwrote the new one"
        page.evaluate("(() => { const j = __f085.journal; j.tab = 'save'; j.toggle(true); })()")
        page.locator("#journal .save textarea").fill(text)
        page.locator('#journal [data-save="import"]').click()  # 會蓋掉較新的進度，先再問一次
        assert "另一個分頁有較新的進度" in page.locator("#journal .save [role=status]").inner_text() and data(page)["f085.col"] == new, "import did not ask"
        assert page.locator('#journal [data-save="import"]').inner_text() == "確定匯入"
        page.close()
        assert data(other)["f085.col"] == new
        page = other
        page.on("pageerror", lambda e: errors.append(str(e)))
    # 存檔毀損：遊戲照玩、原文不動；重新開始後恢復正常
    page.evaluate("__f085.store.reset()")
    page.evaluate(f"localStorage.setItem('{KEY}', '{{broken')")
    load(page, url)
    page.evaluate("(__f085.wallet.add(1), __f085.store.flush())")
    assert page.evaluate(f"localStorage.getItem('{KEY}')") == "{broken" and "存檔內容毀損" in page.evaluate("__f085.store.problem()")
    page.evaluate("(() => { const j = __f085.journal; j.tab = 'save'; j.toggle(true); })()")
    page.locator('#journal [data-save="reset"]').click()
    with page.expect_navigation():
        page.locator('#journal [data-save="reset"]').click()
    wait_ready(page)
    assert page.evaluate("[__f085.store.problem(), __f085.wallet.col()]") == ["", 1620]
    assert not errors, errors[:5]
    page.close()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out")
    args = ap.parse_args()
    out = Path(args.out) if args.out else None
    if out:
        out.mkdir(parents=True, exist_ok=True)
    with Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "docs"))) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
            for phone in (False, True):
                size = {"width": 390, "height": 844} if phone else {"width": 1280, "height": 720}
                context = browser.new_context(viewport=size, has_touch=phone, is_mobile=phone)
                run(context, f"http://127.0.0.1:{server.server_port}/demos/floor-085/index.html?nologin&dynres=0&quality={'phone' if phone else 'laptop'}", out, phone)
                context.close()
                print("save", "phone" if phone else "desktop", "ok", flush=True)
            browser.close()
        server.shutdown()
    print("browser_floor_085_save: OK")


if __name__ == "__main__":
    main()
