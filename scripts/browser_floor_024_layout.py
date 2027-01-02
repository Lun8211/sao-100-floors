"""Phone layouts: the quest box never covers the minimap, and a notch pushes the corner controls inward, and there is one photo button, in our own and in the shared interface."""

SIZES = ((844,390),(915,412),(932,430),(780,360),(390,844),(360,640),(360,740),(360,800))
HEROES = ("桐人","亞絲娜","有紀")
RECT = """s => { const e = document.querySelector(s); if (!e || e.hidden || !e.offsetWidth) return null;
  const r = e.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom]; }"""
LONG = "出北橋門 → 東北步橋 → 蘆葦淺灘 → 沉沒舊城 → 水閘石階 · 找禾恩 · 向裁判桌取得路線圖 · "*3
CORNERS = (("header","left"),("nav:not([aria-label])","right"),("#stick","left"),("#minimap","right"))


def touches(a, b):
    return a and b and a[0] < b[2] and b[0] < a[2] and a[1] < b[3] and b[1] < a[3]


def run(session):
    for width, height in SIZES:
        with session(viewport=dict(width=width,height=height),has_touch=True,is_mobile=True) as page:
            page.evaluate("document.querySelector('#board').textContent = arguments[0]".replace("arguments[0]",repr(LONG)))
            page.wait_for_timeout(300)
            box = page.evaluate(RECT,"aside")
            assert box and box[2] - box[0] > 100, f"{width}x{height}: the quest box is missing"
            assert not touches(box,page.evaluate(RECT,"#minimap")), f"{width}x{height}: the quest box covers the minimap {box}"
            assert box[0] >= 0 and box[2] <= width and box[3] <= height, f"{width}x{height}: the quest box leaves the screen {box}"
            assert not touches(box,page.evaluate(RECT,".gp-phone")) or height > width, f"{width}x{height}: the photo button covers the quest box {box}"
            shown = page.evaluate("[...document.querySelectorAll('.gp-desk,.gp-phone')].filter(e => e.offsetWidth).map(e => e.className)")
            assert len(shown) == 1 and "gp-phone" in shown[0], f"{width}x{height}: a touch screen shows one photo button, the round one, not {shown}"
            camera = page.evaluate(RECT,".gp-phone")
            for selector in ("header","nav:not([aria-label])","#minimap","#stick","#hero",*(f"#combat [data-act={a}]" for a in ("attack","dodge","dash","main","guard","burst"))):
                assert not touches(camera,page.evaluate(RECT,selector)), f"{width}x{height}: the photo button covers {selector}"
            # The names of the monsters ahead of the hero stand in the middle, the longest 130px wide, from under the top row down to him.
            names = [width/2-65,60,width/2+65,height*.7]
            assert not touches(camera,names), f"{width}x{height}: the photo button {camera} stands among the names of the monsters"
            for name in HEROES:
                hero, row = page.evaluate("""name => { const h = document.querySelector('#hero'), was = h.textContent; h.textContent = name;
                  const box = e => { const r = e.getBoundingClientRect(); return [r.left,r.top,r.right,r.bottom]; };
                  const got = [box(h),box(document.querySelector('nav'))]; if (h.scrollWidth > h.clientWidth) got[0][2] = 9999;
                  h.textContent = was; return got; }""",name)
                assert not touches(hero,row), f"{width}x{height}: the top row covers the name {name}, {hero} and {row}"
            if height < width:
                # The page writes its own lines again on every frame, so the long text goes in a line of its own for a moment.
                left, row = page.evaluate("""text => { const a = document.querySelector('aside'), more = a.appendChild(document.createElement('div')), s = getComputedStyle(a);
                  more.textContent = text;
                  const size = [a.clientHeight-parseFloat(s.paddingTop)-parseFloat(s.paddingBottom),parseFloat(s.lineHeight)];
                  more.remove();
                  return size; }""",LONG*3)
                lines = left/row
                assert abs(lines-round(lines)) < .05 and lines >= (7 if height >= 390 else 6), f"{width}x{height}: the quest box cuts a line, {lines:.2f} lines"
            for name, size in (("--sl",47),("--sr",47),("--st",21),("--sb",21)):
                page.evaluate("([n,v]) => document.documentElement.style.setProperty(n,v+'px')",[name,size])
            page.wait_for_timeout(100)
            for selector, side in CORNERS:
                rect = page.evaluate(RECT,selector)
                if not rect:
                    continue
                edge = rect[0] if side == "left" else width - rect[2]
                assert edge >= 46 or edge > 100, f"{width}x{height}: {selector} is {edge:.0f}px from the {side} edge, inside the notch"
            for selector in ("header","nav:not([aria-label])","#minimap"):
                rect = page.evaluate(RECT,selector)
                assert not rect or rect[1] >= 21 - 1, f"{width}x{height}: {selector} is {rect[1]:.0f}px from the top, inside the notch"
            assert page.evaluate(RECT,"aside")[3] <= height - 21 + 1, f"{width}x{height}: the quest box reaches the home bar"
    for width, height, touch in ((360,740,True),(780,360,True),(1600,900,False)):
        with session(viewport=dict(width=width,height=height),has_touch=touch,is_mobile=touch) as page:
            page.goto(page.url.split("?")[0]+"?hud=shared")
            page.wait_for_function("window.test24 && document.querySelector('output').textContent.includes('WASD')",timeout=90000)
            page.wait_for_timeout(300)
            shown = page.evaluate("[...document.querySelectorAll('.gp-desk,.gp-phone')].filter(e => e.offsetWidth).map(e => e.className)")
            assert len(shown) == 1 and ("gp-phone" if touch else "gp-desk") in shown[0], f"shared {width}x{height}: one photo button, not {shown}"
            parts = {s:page.evaluate(RECT,s) for s in ("aside","h1","#lv","#sound","#openMenu",".gp-phone" if touch else ".gp-desk",".th-minimap",".th-hp",".th-party button",".th-wheelbtn",".th-attack",".th-stick")}
            names = [n for n, r in parts.items() if r]
            for i, a in enumerate(names):
                for b in names[i+1:]:
                    assert not touches(parts[a],parts[b]), f"shared {width}x{height}: {a} {parts[a]} covers {b} {parts[b]}"
            page.locator("#openMenu").click()
            page.wait_for_function("document.querySelector('#menu').open",timeout=20000)
    with session(viewport=dict(width=1600,height=900)) as page:
        shown = page.evaluate("[...document.querySelectorAll('.gp-desk,.gp-phone')].filter(e => e.offsetWidth).map(e => e.className)")
        assert len(shown) == 1 and "gp-desk" in shown[0], f"with a mouse the one photo button is in the top row, not {shown}"
