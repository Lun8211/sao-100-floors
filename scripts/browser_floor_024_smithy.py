"""The two workshops by touch on a phone: buying, wearing, enhancing and repairing in the dialogue box, the equipment page of the menu, and the wear in a real fight."""
import os as _os, tempfile as _tempfile
from pathlib import Path as _Path
# Scratch/concept dir outside the repo; override with F024_WORK_DIR.
WORK_DIR = _Path(_os.environ.get("F024_WORK_DIR") or _Path(_tempfile.gettempdir()) / "floor-024-work")
from pathlib import Path

PHONE = dict(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True)
OPEN = "(()=>{const e=document.querySelector('#clueDialog');return Boolean(e && e.open)})()"
SHOTS = WORK_DIR / "batch32-shots"
SPOTS = {"smithy": (-114, 30.6, "回鉚鐵鋪"), "tailor": (-69, 30.6, "折帆裁縫舖")}


def stand(page, name):
    x, y, label = SPOTS[name]
    page.evaluate(f"test24.player.set({x},.8,{-y})")
    page.wait_for_function(f"document.querySelector('#inspect')?.textContent.includes('{label}')", timeout=20000)
    page.locator("#inspect").tap()
    page.wait_for_function(OPEN, timeout=5000)


def shot(page, name, cam, look):
    page.evaluate(f"window.shotCamera = [{cam}, {look}]")
    page.wait_for_timeout(700)
    page.screenshot(path=str(SHOTS / name))
    page.evaluate("window.shotCamera = null")


def tap(page, text):
    page.locator("#clueChoices button", has_text=text).first.tap()


def text(page):
    return page.locator("#clueDialog").inner_text()


def run(opened):
    SHOTS.mkdir(parents=True, exist_ok=True)
    with opened(**PHONE) as page:
        page.evaluate("window.slot = 8")
        page.evaluate("test24.wallet.add(9000)")

        # The shops stand on open ground, and the player cannot walk through them.
        assert page.evaluate("test24.city.stand(-113,34,[-113,30],()=>null)") is None, "the smithy box is solid"
        assert page.evaluate("test24.city.stand(-114,30.6,[-114,30],()=>null)") is not None, "its front is walkable"
        probe = page.evaluate("""(()=>{const s=(x,y)=>test24.city.stand(x,y,[x,30],()=>null);const out={};
          for (const [n,x0,x1,y0,y1] of [['smithy',-116.3,-109.7,31.2,37.2],['tailor',-72.6,-67.4,31.2,36.4]]) {
            out[n]=[];for(let x=x0;x<=x1;x+=.6)for(let y=y0;y<=y1;y+=.6){const edge=x<x0+.7||x>x1-.7||y<y0+.7||y>y1-.7;if(edge&&s(x,y)===null)out[n].push([+x.toFixed(1),+y.toFixed(1)])}}return out})()""")
        assert not any(abs(x+113) < 3 and y > 32.4 for x, y in probe["smithy"] if not (-115.9 < x < -110.1 and y < 36.8)), probe

        # The models and their keepers: near and far twins, one visible at a time, the keeper at the counter.
        for name, (x, y, _) in SPOTS.items():
            page.evaluate(f"test24.player.set({x},.8,{-y+6})")
            page.evaluate("test24.face(-Math.PI/2)")  # towards the shop: a keeper outside the picture is not drawn
            page.wait_for_function(f"test24.gearHouses.placed.find(s => s.id === '{name}').keeper?.model.visible && test24.gearHouses.placed.find(s => s.id === '{name}').near.visible", timeout=8000)
            info = page.evaluate(f"(()=>{{const s=test24.gearHouses.placed.find(s=>s.id==='{name}');return {{near:s.near.visible,far:s.far.visible,keeper:Boolean(s.keeper?.model.visible),kz:s.keeper.model.position.z,kx:s.keeper.model.position.x,tris:0}}}})()")
            assert info["near"] and not info["far"] and info["keeper"], info
            assert abs(info["kx"] - x) < 3.5 and 29 < -info["kz"] < 35, info
            high = name == "tailor"
            shot(page, f"{name}-front.png", f"[{x + (7 if high else 4)},{2.4 if high else 3.2},{-y + (0.5 if high else 8)}]", f"[{x - (1 if high else 0)},{1.8 if high else 2.6},{-y - 3}]")
            shot(page, f"{name}-counter.png", f"[{x+1.6},1.9,{-y+0.2}]", f"[{x},1.5,{-y-3}]")
        page.evaluate("test24.player.set(-92,.8,20)")
        page.wait_for_function("test24.gearHouses.placed.every(s => !s.near.visible && s.far.visible)", timeout=8000)
        shot(page, "shops-far.png", "[-91,3,-26]", "[-113,3,-34]")

        stand(page, "smithy")
        box = page.locator("#clueDialog").bounding_box()
        assert box["y"] >= 0 and box["y"] + box["height"] <= 391, box
        page.screenshot(path=str(SHOTS / "smithy-menu.png"))
        tap(page, "買現貨")
        assert "岸尺" in text(page)
        assert page.locator("#clueCards img.ico").count() == 6, "every stocked piece shows its picture"
        assert page.locator("#clueCards img.ico.r-rare").count() == 2
        page.screenshot(path=str(SHOTS / "smithy-buy.png"))
        tap(page, "岸尺")
        assert "買了岸尺" in text(page), text(page)
        assert page.evaluate("test24.gear.pieces().length") == 1
        tap(page, "返回")
        tap(page, "強化")
        tap(page, "岸尺")
        page.evaluate("test24.bag.add('silver',3)")
        assert page.locator("#clueCards .ccard.big img.ico").count() == 1
        page.screenshot(path=str(SHOTS / "smithy-enhance.png"))
        tap(page, "確認強化")
        assert page.evaluate("test24.gear.pieces()[0].level") == 1, "+1 never fails"
        assert page.locator("#clueCards .plus").inner_text() == "+1"
        page.screenshot(path=str(SHOTS / "smithy-enhanced.png"))
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)

        # The equipment page: wear, and the numbers change.
        page.evaluate("test24.menu.open('gear')")
        page.wait_for_selector(".mgear", timeout=5000)
        page.locator(".mgear-piece button.gput", has_text="桐人").first.tap()
        page.wait_for_function("test24.gear.worn('kirito').weapon !== null", timeout=5000)
        page.screenshot(path=str(SHOTS / "gear-page-landscape.png"))
        assert page.locator(".mgear-piece img.ico").count() == 1 and page.locator(".mgear-slot img.ico").count() == 1
        last = page.locator("#menu nav button").last.bounding_box()
        assert last["y"] + last["height"] <= 390, last
        assert page.evaluate("test24.gear.attack('kirito')") > 1.02
        page.wait_for_function("test24.fight.held() === 's1'", timeout=8000)
        assert page.evaluate("test24.fight.held()") == "s1", "the worn blade is the one in hand"
        page.evaluate("test24.menu.close()")
        page.evaluate("test24.player.set(-114,.8,-26)")
        page.wait_for_timeout(400)
        shot(page, "hero-holds-s1.png", "[-112.6,2.3,-27.8]", "[-114,1.5,-26]")
        page.evaluate("test24.menu.close()")

        # Wear in a real fight: a hit on a foe takes one point.
        before = page.evaluate("test24.gear.worn('kirito').weapon.dur")
        page.evaluate("test24.gear.hitWeapon('kirito')")
        assert page.evaluate("test24.gear.worn('kirito').weapon.dur") == before - 1

        # Locked materials stay out of the workshop and the sale.
        page.evaluate("test24.bag.add('silver',4)")
        stand(page, "smithy")
        tap(page, "壓床與輔料")
        tap(page, "鎖定任務儲備")
        for _ in range(4):
            tap(page, "湖底銀沙")
        assert page.evaluate("test24.gear.reserved('silver')") == 4
        page.screenshot(path=str(SHOTS / "smithy-lock.png"))
        assert page.evaluate("test24.gear.free('silver')") == page.evaluate("test24.bag.count('silver')") - 4
        assert page.evaluate("test24.gear.craft('s2').text").count("有鎖定") == 1
        page.evaluate("test24.gear.reserve('silver',0)")
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)

        # Damage the piece, then the repair in the shop.
        page.evaluate("for(let i=0;i<30;i++) test24.gear.hitWeapon('kirito')")
        stand(page, "smithy")
        tap(page, "修補")
        page.screenshot(path=str(SHOTS / "smithy-repair.png"))
        cost = page.evaluate("test24.gear.repairCost(test24.gear.pieces()[0].uid)")
        assert cost > 0
        col = page.evaluate("test24.wallet.col")
        tap(page, "岸尺")
        assert page.evaluate("test24.wallet.col") == col - cost
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)

        # The tailor: armour and the first-kill commission.
        stand(page, "tailor")
        assert "回聲舷扣" in text(page)
        tap(page, "買現貨")
        page.screenshot(path=str(SHOTS / "tailor-buy.png"))
        tap(page, "返回")
        tap(page, "回聲舷扣")
        assert "憑證" in text(page)
        page.evaluate("test24.bag.add('shard',1); test24.bag.add('iron',1); test24.bag.add('silver',2)")
        tap(page, "訂製回聲舷扣")
        page.screenshot(path=str(SHOTS / "tailor-echo.png"))
        assert page.evaluate("test24.gear.echoMade") is True
        page.locator("#clueSkip").tap()
        page.wait_for_function(f"!({OPEN})", timeout=5000)

        # It all survives a reload, and the portrait page still fits.
        page.evaluate("test24.gear.flush()")
        page.reload()
        page.wait_for_function("window.test24 && document.querySelector('output').textContent.includes('WASD')", timeout=90000)
        assert page.evaluate("test24.gear.pieces().length") == 2
        assert page.evaluate("test24.gear.worn('kirito').weapon.name") == "岸尺"
        page.set_viewport_size({"width": 390, "height": 844})
        page.evaluate("test24.menu.open('gear')")
        page.wait_for_selector(".mgear", timeout=5000)
        page.screenshot(path=str(SHOTS / "gear-page-portrait.png"))
