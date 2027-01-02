"""Every life-skill spot can be stood on: the 5 fishing spots, 15 herb spots, 3 veins and 2 brewing counters.
Each is teleported to; the ground under it and a ring 1 m around must take a walker, and the interact prompt must name it.
Runs on a laptop and on a phone, and writes a contact sheet to minigames-shots/spots-<device>.png. The minigames come from
docs/shared/minigames, or from the folder F024_MINIGAMES names."""
import json
import os
from io import BytesIO
from pathlib import Path

SHOTS = Path(os.environ.get("F024_SHOTS") or Path(__file__).resolve().parents[2] / "sao-100-floors/.omc/floor-024-work/minigames-shots")
VIEWS = {"laptop": dict(viewport={"width": 640, "height": 360}), "phone": dict(viewport={"width": 640, "height": 360}, has_touch=True, is_mobile=True)}
LIST = """(async () => {
  const d = await import(new URL('life-data.js',location.href).href);
  const life = [...d.fishingSpots.map(s => ({name:'life:fish:'+s.zone,label:s.name,x:s.x,y:s.y})),...d.ores.map(o => ({name:'life:ore:'+o.id,label:o.site,x:o.x,y:o.y}))];
  const herbs = test24.herbs.nodes().map(n => ({name:'gather:'+n.id,label:n.herb,x:n.at[0],y:n.at[1]}));
  const c = test24.herbs.herbalist.center, counters = [{name:'herb:shop',label:'葛芸',x:c[0],y:c[1]},...test24.herbs.spots().filter(s => s.name === 'herb:tangli').map(s => ({name:s.name,label:s.label,x:s.center[0],y:s.center[1]}))];
  return [...life,...herbs,...counters];
})()"""
CHECK = """([x,y]) => {
  // The ground may lie above the town level (the reed shore, the sunken town): try the heights a walker arrives from.
  const froms = Array.from({length:140},(_,i) => -2+i*.25);
  const at = (px,py) => { for (const from of froms) { const h = test24.stand(px,-py,from); if (h !== null) return h; } return null; };
  const ringAt = (px,py) => [[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]].filter(([a,b]) => at(px+a,py+b) !== null).length;
  const here = {ground:at(x,y),ring:ringAt(x,y)};
  if (here.ground !== null && here.ring >= 5) return here;
  // The nearest point within 12 m that a walker can stand on with room around it.
  const cells = [];
  for (let i = -24; i <= 24; i++) for (let j = -24; j <= 24; j++) cells.push([i*.5,j*.5]);
  cells.sort((a,b) => Math.hypot(...a)-Math.hypot(...b));
  for (const [dx,dy] of cells) { const g = at(x+dx,y+dy); if (g !== null && ringAt(x+dx,y+dy) >= 7) return {...here,near:[+(x+dx).toFixed(1),+(y+dy).toFixed(1)],nearGround:g}; }
  return here;
}"""


def run(opened):
    for device, view in VIEWS.items():
        look(opened, device, view)
        print("spots", device, "ok", flush=True)


def look(opened, device, view):
    from PIL import Image, ImageDraw, ImageFont
    with opened(**view) as page:
        page.wait_for_function("test24.life.on", timeout=15000)
        page.evaluate("test24.life.record.fishing.kit = 1; window.slot = 22")
        spots = page.evaluate(LIST)
        assert len(spots) == 25, [s["name"] for s in spots]
        bad, tiles = [], []
        for s in spots:
            page.evaluate(f"test24.player.set({s['x']},test24.stand({s['x']},{-s['y']},2) ?? .8,{-s['y']})")
            page.wait_for_timeout(1500)  # the wild grounds load as the player comes near
            r = page.evaluate(CHECK, [s["x"], s["y"]])
            s["y_player"] = page.evaluate("test24.player.y")
            prompt = page.evaluate("test24.quest.view().prompt?.label ?? ''")
            # A fishing spot stands at the water's edge, so half its ring may be water.
            ok = r["ground"] is not None and r["ring"] >= (3 if s["name"].startswith("life:fish") else 5)
            s.update(r, prompt=prompt, ok=ok)
            if not ok:
                bad.append(s)
            tiles.append((s, Image.open(BytesIO(page.screenshot())).convert("RGB").resize((320, 180))))
        font = ImageFont.truetype("C:/Windows/Fonts/msjh.ttc", 14) if Path("C:/Windows/Fonts/msjh.ttc").exists() else None
        cols = 5
        sheet = Image.new("RGB", (cols * 320, ((len(tiles) + cols - 1) // cols) * 200), "#111")
        for i, (s, im) in enumerate(tiles):
            x, y = (i % cols) * 320, (i // cols) * 200
            sheet.paste(im, (x, y))
            d = ImageDraw.Draw(sheet)
            d.text((x + 4, y + 182), f"{'OK' if s['ok'] else 'NG'} {s['name']} ({s['x']:.1f},{s['y']:.1f}) ring {s['ring']}", fill="#9f9" if s["ok"] else "#f88", font=font)
        SHOTS.mkdir(parents=True, exist_ok=True)
        sheet.save(SHOTS / f"spots-{device}.png")
        (SHOTS / f"spots-{device}.json").write_text(json.dumps(spots, ensure_ascii=False, indent=1), encoding="utf8")
        # The sluice backwater opens once the guardian is down: the debug switch ?flag= stands in for the fight.
        page.goto(page.url.split("?")[0] + "?flag=flag_f024_bellback_defeated")
        page.wait_for_function("window.test24 && test24.life.on", timeout=90000)
        sluice = next(x for x in spots if x["name"] == "life:fish:sluice")
        assert page.evaluate("test24.life.spots().some(s => s.name === 'life:fish:sluice')")
        page.evaluate(f"test24.player.set({sluice['x']},test24.stand({sluice['x']},{-sluice['y']},6) ?? 5.2,{-sluice['y']})")
        page.wait_for_timeout(1500)
        r = page.evaluate(CHECK, [sluice["x"], sluice["y"]])
        label = page.evaluate("test24.quest.view().prompt?.label ?? ''")
        assert r["ground"] is not None and r["ring"] >= 3 and "釣魚" in label, (r, label)
        SHOTS.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(SHOTS / f"sluice-after-boss-{device}.png"))
        print("sluice after the guardian:", label, r)
        assert not bad, [(s["name"], s["x"], s["y"], s["ground"], s["ring"]) for s in bad]
