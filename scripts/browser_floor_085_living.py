"""第 85 層從第 24 層共用過來的項目：街上的人、異常狀態、[菁英]、劍光、街坊作息。每一項用程式快轉，不等真實時間。
用法：python scripts/browser_floor_085_living.py [--view desktop|phone]
"""
import argparse
from functools import partial
from threading import Thread

from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_ready

# 主角站在四個地方各 40 秒：沒有人走進牆、道具或攤位，彼此與主角不重疊，路線都在石板廣場與土路上
CROWD = """async () => { const f = __f085, t = f.townsfolk, { routeDist } = await import('./data.js'), { avoid } = await import('./townsfolk.js'), out = { bad: [], near: 9, pair: 9, off: 0, seen: 0, routes: t.routes.map((r) => [r.id, r.limit]) };
  while (!t.meshes.size) await new Promise((r) => setTimeout(r, 100));
  for (const [x, y] of [[0, -14], [-14, 0.5], [-41, 38.4], [-60, 63]]) {
    const me = { x, y: 0, z: -y }, stand = [{ x: 5, y: 19 }, { x: -14, y: 20 }];
    for (let i = 0; i < 1500; i++) {
      t.crowd.update(1 / 30, 12, { x, y }, avoid({ x, y }, stand));
      for (const m of t.crowd.members) if (Math.hypot(m.x - x, m.y - y) > 60 && i % 30 === 0) t.crowd.recycle(m, x, y, 8, 30);
      if (i < 300 || i % 5) continue; // 先走開十秒
      const here = t.crowd.members.filter((m) => Math.hypot(m.x - x, m.y - y) < 40);
      for (const m of here) {
        out.seen++; const d = Math.hypot(m.x - x, m.y - y); out.near = Math.min(out.near, d); if (d < 0.45) out.bump = (out.bump || 0) + 1;
        if (f.collider.blocked(m.x, m.y, 0.3)) out.bad.push([m.route.id, +m.x.toFixed(1), +m.y.toFixed(1)]);
        if (Math.hypot(m.x, m.y) > 23.9 && routeDist(m.x, m.y) > 3.2) out.off++;
        for (const o of here) if (o.slot > m.slot) { const q = Math.hypot(m.x - o.x, m.y - o.y); if (q < out.pair) out.pair = q; if (q < 0.45) out.touch = (out.touch || 0) + 1; }
      }
    }
  }
  return out; }"""


def crowd(page):
    seen = bump = touch = 0
    for _ in range(2):  # 每輪的走法不同，重疊的比例看兩輪合計
        r = page.evaluate(CROWD)
        print("街上的人", r, flush=True)
        assert not r["bad"], f"走進障礙物 {r['bad'][:5]}"
        assert not r["off"], "離開街道"
        assert len(r["routes"]) == 4 and r["seen"] > 3000
        seen, bump, touch = seen + r["seen"], bump + r.get("bump", 0), touch + r.get("touch", 0)
    assert bump < 20 and touch < seen * 0.008, f"與主角或彼此重疊 {bump} {touch}/{seen}"



# 站在樹人與毒蟹旁挨一下：真的中了該種的異常，HP 旁出現圖示，沒有蓋到別的介面，也沒有超出畫面
STATUS = """async () => { const f = __f085, out = [], step = (n) => { for (let i = 0; i < n; i++) f.fight.update(1 / 30, i / 30); }, raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  for (const kind of ['treefolk', 'crab']) {
    const foe = f.foes.list.find((q) => q.kind === kind && q.st !== 'dead'), pc = f.fight.pc; pc.reset(); f.place(foe.x, foe.y - 2, 0); await raf(); await raf();
    for (let i = 0; i < 240 && !Object.keys(pc.status).length; i++) step(1);
    await raf(); await raf();
    const box = document.getElementById('fx'), chips = [...box.children], r = box.getBoundingClientRect();
    const others = ['hp', 'lv', 'quick', 'combo', 'foes', 'minimap', 'objective', 'place', 'message'].map((id) => document.getElementById(id)).filter((e) => e && e.offsetParent && !e.contains(box) && !box.contains(e)).filter((e) => { const o = e.getBoundingClientRect(); return o.width && chips.some((c) => { const q = c.getBoundingClientRect(); return q.left < o.right - 1 && q.right > o.left + 1 && q.top < o.bottom - 1 && q.bottom > o.top + 1; }); }).map((e) => e.id);
    out.push({ kind, status: Object.keys(pc.status), chips: chips.map((c) => c.className + c.textContent), box: [r.left, r.top, r.right, r.bottom].map(Math.round), inside: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.width > 0, others });
  }
  f.fight.pc.reset(); return out; }"""


def status(page):
    r = page.evaluate(STATUS)
    print("異常狀態", r, flush=True)
    for e, chip in zip(r, ["slow緩", "poison毒"]):
        assert e["chips"] == [chip] and e["inside"] and not e["others"], e



# 每一區最多一隻；名牌走近就有；擊倒後給兩倍經驗、必有掉落，再出現時變回一般的大小與體力，也沒有描邊
ELITES = """async () => { const f = __f085, raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), out = [], all = f.foes.list.filter((q) => q.elite);
  for (const e of all) {
    const same = f.foes.list.find((q) => q.kind === e.kind && !q.elite), size = e.g.scale.x, max = e.max, line = () => { let on = false; e.g.traverse((o) => { if (o.userData.sharedOutline) on ||= o.visible; }); return on; };
    f.fight.pc.reset(); f.place(e.x, e.y - 14, 0); await raf(); await raf(); const plate = [...document.querySelectorAll('#foes .elite')].some((n) => n.innerText.includes('[菁英]')); f.place(e.x, e.y - 5, 0); await raf(); f.fight.update(0.3, 0); const edge = line();
    const exp = f.fight.exp, n = f.loot.items.length; f.fight.killFoe(e); const gain = f.fight.exp - exp, drops = f.loot.items.length - n; f.fight.killFoe(same); const usual = f.fight.exp - exp - gain;
    f.place(0, -14, 0); e.tt = 21; f.fight.update(0.3, 0); // 走遠後再出現
    out.push({ kind: e.kind, zone: e.zone, size, edge, plate, ratio: gain / usual, drops, max, back: [e.st, e.elite, e.g.scale.x, line(), e.max] });
  }
  return { out, waits: Object.keys(JSON.parse(f.store.getItem('f085.elites') || '{}')).length }; }"""


def elites(page):
    r = page.evaluate(ELITES)
    print("菁英", r, flush=True)
    assert len(r["out"]) >= 4 and len({e["zone"] for e in r["out"]}) == len(r["out"]) == r["waits"]
    for e in r["out"]:
        assert e["size"] == 1.12 and e["edge"] and e["plate"] and e["ratio"] == 2 and e["drops"] >= 1, e
        assert e["back"][1:4] == [False, 1, False] and e["back"][4] * 2 == e["max"], e



# 三位主角各出一輪：每一招都畫得出劍光，位置在主角手邊；命中有斬痕；揮完就不佔繪製次數
BLADE = """async () => { const f = __f085, raf = () => new Promise((r) => requestAnimationFrame(r)), g = f.scene.getObjectByName('blade-light'), out = [], foe = f.foes.list.find((q) => q.kind === 'treefolk' && q.st !== 'dead');
  for (const slot of [1, 2, 3]) { await f.switchHero(slot);
    for (const act of [['attack'], ['attack'], ['attack'], ['skill', 'arc'], ['skill', 'leap']]) {
      f.fight.pc.reset(); foe.hp = foe.max = 1e6; f.place(foe.x, foe.y - (act[1] === 'leap' ? 8 : 2.6), 0); f.fight[act[0]](act[1]); while (f.burst.cutting) await raf(); let lit = 0, idx = 0, marks = 0, far = 0;
      const [ribbon, lens] = g.children;
      for (let i = 0; i < 400 && (f.fight.swing || g.visible); i++) { await raf(); if (!g.visible) continue; lit++; marks = Math.max(marks, lens.count); const n = ribbon.geometry.drawRange.count; idx = Math.max(idx, n);
        const p = ribbon.geometry.attributes.position.array, ix = ribbon.geometry.index.array; for (let k = 0; k < n; k += 12) far = Math.max(far, Math.hypot(p[ix[k] * 3] - f.state.x, p[ix[k] * 3 + 2] + f.state.y)); }
      out.push({ hero: f.hero.id, act: act.join(' '), lit, idx, marks, far: +far.toFixed(2), off: !g.visible });
    } }
  await f.switchHero(1); f.fight.pc.reset(); return { out, meshes: g.children.length }; }"""


def blade(page, phone):
    r = page.evaluate(BLADE)
    print("劍光", r, flush=True)
    assert r["meshes"] == (2 if phone else 3)
    for e in r["out"]:
        assert e["lit"] and (e["idx"] or e["marks"]) and e["off"] and e["far"] < 9, e  # 音速衝擊會往前衝七公尺
        assert e["marks"], f"沒有斬痕 {e}"



# 街坊依早午晚換地方：主角在旁邊時不換；走遠後換好，新位置沒有障礙、點得到，舊位置不再擋路
FOLK = """async () => { const f = __f085, s = f.story, raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), out = [], real = s.hour;
  const { placeOf } = await import('./quest.js');
  for (const id of ['fisher', 'child', 'vendor']) { const w = s.folk.find((q) => q.def.id === id);
    for (const hour of [7, 12, 22]) { const old = { ...w.at }, to = placeOf(w.def, hour), move = to.x !== old.x || to.y !== old.y; s.hour = () => hour;
      f.place(old.x + 2, old.y, 0); await raf(); const stay = w.at.x === old.x && w.at.y === old.y;
      f.place(0, -400, 0); await raf(); const there = w.at.x === to.x && w.at.y === to.y, free = !move || w.def.path || !f.collider.blocked(old.x, old.y, 0.1);
      let clear = true; if (w.def.path) for (let a = 0; a < 6.3; a += 0.2) clear &&= !f.collider.blocked(to.x + Math.cos(a) * to.r, to.y + Math.sin(a) * to.r, 0.35); else clear = [0, 1, 2, 3].some((k) => !f.collider.blocked(to.x + [1.2, -1.2, 0, 0][k], to.y + [0, 0, 1.2, -1.2][k], 0.4));
      const p = w.g.position; f.place(p.x + 1.4, -p.z, 0); await raf(); out.push({ id, hour, stay, there, free, clear, near: s.near }); } }
  s.hour = real; return out; }"""


def folk(page):
    r = page.evaluate(FOLK)
    for e in r:
        assert e["stay"] and e["there"] and e["free"] and e["clear"] and e["near"] == e["id"], e
    print("街坊作息", len(r), "處", flush=True)


def run(view):
    phone = view == "phone"
    srv = Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "docs")))
    Thread(target=srv.serve_forever, daemon=True).start()
    errors = []
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
        page = b.new_context(viewport={"width": 844, "height": 390} if phone else {"width": 1280, "height": 720}, is_mobile=phone, has_touch=phone).new_page()
        page.on("console", lambda m: m.type == "error" and errors.append(m.text))
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://127.0.0.1:{srv.server_port}/demos/floor-085/index.html?nologin&all=1&dynres=0&elites=all&quality={'phone' if phone else 'laptop'}")
        wait_ready(page)
        try:
            crowd(page)
            status(page)
            elites(page)
            blade(page, phone)
            folk(page)
        finally:
            b.close()
            srv.shutdown()
    assert not errors, errors[:5]
    print(f"{view}: OK", flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--view", choices=["desktop", "phone"])
    a = ap.parse_args()
    for v in [a.view] if a.view else ["desktop", "phone"]:
        run(v)
