"""第 85 層的機關（石釘、上游標記、拉桿、導板）：操作以後，站在旁邊的人不會被卡住。
python scripts/browser_floor_085_plate.py
從導板與拉桿四周每個站得住、按得到 E 的位置各操作一次，三位主角都做；動完都站得住，而且能一路走到 4 公尺外；正南方那一次用真正的按鍵走完。
其他機關與導板再從四周 16 個方向、緊貼著與隔 1 公尺各操作一次，之後都要走得出 3 公尺。"""
from functools import partial
from threading import Thread

from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_ready
from browser_floor_085_roll import SETUP

SWEEP = """([id, shift]) => {
  const f = __f085, q = f.quest, s = f.story, own = s.onShift, { x: px, y: py } = id === 'lever' ? lever : plate;
  const turn = (on) => { q.s.sluice.plate = id === 'lever' || on; if (on && id === 'lever') q.s.flags.flag_f085_ridge_open = true; else delete q.s.flags.flag_f085_ridge_open; s.syncSluice(true); };
  const free = (x, y) => !f.blocked(x, y);
  // 一步 0.2 公尺往外走，看能不能離開 4 公尺
  const leaves = (x, y) => { const seen = new Set(), todo = [[0, 0]]; while (todo.length) { const [i, j] = todo.pop(), k = i + ',' + j; if (seen.has(k)) continue; seen.add(k); const nx = x + i * .2, ny = y + j * .2; if ((i || j) && !free(nx, ny)) continue; if (Math.hypot(nx - x, ny - y) > 4) return true; todo.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); } return false; };
  let tried = 0, moved = 0, far = 0; const stuck = [];
  for (let dx = -3; dx <= 3; dx += .2) for (let dy = -3; dy <= 3; dy += .2) {
    if (Math.hypot(dx, dy) > 3) continue;
    s.onShift = null; turn(false); const x = px + dx, y = py + dy;
    if (!free(x, y) || !leaves(x, y)) continue;
    f.state.x = x; f.state.y = y; s.onShift = shift ? own : null; turn(true); tried++;
    const d = Math.hypot(f.state.x - x, f.state.y - y); if (d) moved++; far = Math.max(far, d);
    if (!free(f.state.x, f.state.y) || !leaves(f.state.x, f.state.y)) stuck.push([+dx.toFixed(1), +dy.toFixed(1)]);
  }
  s.onShift = own; turn(false); q.s.sluice.plate = false; s.syncSluice(true); return { tried, moved, far: +far.toFixed(2), stuck: stuck.length };
}"""


# 機關（會動的東西）與流水迴廊、石窟的每個互動步驟：[互動點, 任務第幾步, 事先的機關狀態, 依序選什麼]
DEVICES = [["studL", 3, {"studs": {"R": True}}, [1]], ["studR", 3, {"studs": {"L": True}}, [0, 1]], ["inlet", 3, {"studs": {"L": True, "R": True}}, []],
           ["spyLever", 4, {}, []], ["plate", 4, {"spied": True}, [1]], ["plate", 4, {"spied": True}, [0, 1]], ["lever", 4, {"spied": True, "plate": True}, []]]
# 從機關四周 16 個方向、緊貼著與隔 1 公尺各站一次，真的按鍵操作，看完話以後往八個方向走：至少一個方向要走得到 3 公尺外。
# 操作以前就走不出 3 公尺的地方玩家也走不進去，不算
DEVICE = """async ([id, step, was, picks, shift]) => { const f = __f085, s = f.state, q = f.quest, st = f.story, { SPOTS } = await import(new URL('./quest.js', location.href)), D = await import(new URL('./data.js', location.href));
  const ok = (x, y) => D.walkable(x, y) && !f.collider.blocked(x, y, .4), key = (code, type = 'keydown') => dispatchEvent(new KeyboardEvent(type, { code, bubbles: true })), press = (code) => { key(code); key(code, 'keyup'); advance(6); };
  const reset = () => { q.s.step = step; delete q.s.flags.flag_f085_ridge_open; q.s.studs = { ...was.studs }; q.s.sluice = { spied: !!was.spied, plate: !!was.plate }; st.syncSluice(true); };
  const leave = (x, y, first) => { let far = 0; for (let k = 0; k < 8 && far < 3; k++) { const w = first + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 4; f.place(x, y, w); advance(1); key('KeyW');
    for (let i = 0; i < 110 && far < 3; i++) { s.camYaw = w; f.fight.pc.hp = 1e6; f.fight.pc.status = {}; advance(1); far = Math.max(far, Math.hypot(s.x - x, s.y - y)); } key('KeyW', 'keyup'); advance(20); } return far; };
  const own = st.onShift; if (!shift) st.onShift = null;
  const p = SPOTS[id], out = { starts: 0, moved: 0, stuck: [], failed: [] };
  for (let k = 0; k < 16; k++) { const w = k * Math.PI / 8; let near = null;
    for (const gap of [0, 1]) { reset(); let d = .1; while (d < p.r && !ok(p.x + Math.sin(w) * d, p.y + Math.cos(w) * d)) d += .05; d = (near ??= d) + gap; const x = p.x + Math.sin(w) * d, y = p.y + Math.cos(w) * d;
      if (d >= p.r - .05 || !ok(x, y) || leave(x, y, w) < 3) continue;
      reset(); f.place(x, y, w + Math.PI); advance(30); if (st.near !== id) continue; out.starts++;
      const todo = [...picks]; press('KeyE'); for (let i = 0; i < 20 && st.open; i++) press(st.choice ? `Digit${(todo.shift() ?? 1) + 1}` : 'KeyE');
      advance(30); if (st.open || todo.length || (id === 'plate' && !q.s.sluice.plate) || (id === 'lever' && !q.flag('flag_f085_ridge_open'))) { out.failed.push([k, gap]); continue; }
      const at = [s.x, s.y]; if (!ok(...at)) out.moved++; const far = leave(...at, w); if (far < 3) out.stuck.push([k, gap, +far.toFixed(2)]); } }
  st.onShift = own; reset(); return out; }"""


def devices(page):
    """每個機關從四周各操作一次；導板再關掉「當下讓開」跑一次，只靠走路時的保險也要走得開"""
    page.evaluate(SETUP)
    for d in [[*d, True] for d in DEVICES] + [[*DEVICES[4], False]]:
        r = page.evaluate(DEVICE, d)
        note = "（先選錯）" if d[3][:1] == [0] else "" if d[4] else "（只靠走路時的保險）"
        print(f"  {d[0]}{note}：從 {r['starts']} 個位置操作，操作完站在東西裡 {r['moved']} 次，走不出 3 公尺 {len(r['stuck'])} 次", flush=True)
        assert r["starts"] >= 8 and not r["stuck"] and not r["failed"], (d, r)
        assert not (d[4] and r["moved"]), (d, r)


def main():
    srv = Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "docs")))
    Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=default", "--ignore-gpu-blocklist"])
        page = b.new_page(viewport={"width": 960, "height": 600})
        page.goto(f"http://127.0.0.1:{srv.server_port}/demos/floor-085/?nologin&dynres=0")
        wait_ready(page)
        ev = page.evaluate
        ev("import('./quest.js').then((m) => { window.plate = m.SPOTS.plate; window.lever = m.SPOTS.lever; })")
        ev("""() => { const f = __f085, q = f.quest; for (const k of ['flag_f085_route_taken', 'flag_f085_lights_read', 'flag_f085_flow_traced']) q.set(k); q.s.step = 4; q.s.sluice.spied = true; }""")
        assert ev("__f085.quest.step.id") == "ridge", ev("__f085.quest.step.id")
        # 按鍵：從正南方直走到導板前，按 E 選旁槽，再走開
        ev("() => { const f = __f085, s = plate; f.place(s.x, s.y - 3, 0); f.state.camYaw = 0; }")
        page.keyboard.down("KeyW")
        page.wait_for_timeout(1500)
        page.keyboard.up("KeyW")
        near = ev("Math.hypot(__f085.state.x - plate.x, __f085.state.y - plate.y)")
        page.keyboard.press("KeyE")
        for _ in range(8):
            if page.locator("[data-choice='1']").count():
                break
            page.keyboard.press("KeyE")
            page.wait_for_timeout(150)
        page.locator("[data-choice='1']").click()
        assert ev("__f085.quest.s.sluice.plate"), "導板沒有轉"
        for _ in range(6):
            if not ev("__f085.story.open"):
                break
            page.keyboard.press("KeyE")
            page.wait_for_timeout(150)
        x, y = ev("[__f085.state.x, __f085.state.y]")
        page.keyboard.down("KeyS")
        page.wait_for_timeout(1500)
        page.keyboard.up("KeyS")
        gone = ev("([x, y]) => Math.hypot(__f085.state.x - x, __f085.state.y - y)", [x, y])
        print({"stop before plate": round(near, 2), "walked away": round(gone, 2)})
        assert gone > 2, gone
        for slot in (1, 2, 3):
            ev("(n) => __f085.switchHero(n)", slot)
            for what in ("plate", "lever"):
                old, new = ev(SWEEP, [what, False]), ev(SWEEP, [what, True])
                print(f"  主角 {slot}：{what}", {"without": old, "with": new}, flush=True)
                assert old["stuck"], "不讓開時應該會卡住，否則這項檢查沒有意義"
                assert not new["stuck"] and new["far"] < 1.2, new
        devices(page)
        b.close()
    srv.shutdown()


if __name__ == "__main__":
    main()
