"""第 85 層翻滾：以固定步長（每秒 60 步）播放，逐步量三位主角的皮膚頂點。
python scripts/browser_floor_085_roll.py [--shots DIR] [--heroes kirito,asuna,yuuki] [--phone | --desk]
檢查：長 30 步、走 3.6 公尺、全程無敵、最低點貼地、頭與劍尖不入地、鏡頭不上下晃、鍵盤與觸控鈕都能用、面數與繪製次數不超過預算。
--shots 另存連續畫面：由上而下是側面、遊戲鏡頭、正前方。"""
import argparse
import base64
from functools import partial
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

from browser_floor_085 import ROOT, Handler, Server, wait_ready

# 廣場北側的石面，四個方向都沒有障礙，也沒有路人經過
SPOT = (0, -20)
WAYS = {"fwd": "KeyW", "left": "KeyA", "right": "KeyD", "back": "KeyS", "none": None}
BUDGET = {"desk": ("calls", 110), "phone": ("triangles", 50000)}

# 之後每一幀都由 advance() 推進，量測時不繪製
SETUP = """() => {
  const f = __f085, player = f.hero.current.holder.parent, V = (x = 0, y = 0, z = 0) => new player.position.constructor(x, y, z), draw = f.post.render.bind(f.post);
  let queue = new Map(), last = 0, now = performance.now();
  performance.now = () => now;
  window.requestAnimationFrame = (run) => { queue.set(++last, run); return last; };
  window.cancelAnimationFrame = (id) => { queue.delete(id); };
  window.advance = (n) => { f.post.render = () => {}; while (n--) { now += 1000 / 60; const due = queue; queue = new Map(); for (const run of due.values()) run(now); } };
  window.show = (camera = f.camera) => { draw(f.scene, camera); return { ...f.perf() }; };
  // 皮膚每個頂點主要跟著哪根骨頭；髮根同時跟著頭與幾束長髮，頭骨本身完全不跟著長髮
  const owners = new Map();
  window.skin = () => {
    const { poser, group, id = f.hero.id } = f.hero.current; let mesh; group.traverse((n) => { if (n.isSkinnedMesh) mesh ??= n; });
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes, names = mesh.skeleton.bones.map((b) => b.name);
    if (!owners.has(mesh)) owners.set(mesh, Array.from({ length: position.count }, (_, i) => { let b = 0, w = 0, mane = 0; for (let j = 0; j < 4; j++) if (/Mane|Lock/.test(names[skinIndex.getComponent(i, j)])) mane += skinWeight.getComponent(i, j); if (mane > 0.1) return mane < 0.99 ? 'Root' : 'Mane'; for (let j = 0; j < 4; j++) if (skinWeight.getComponent(i, j) > w) { w = skinWeight.getComponent(i, j); b = skinIndex.getComponent(i, j); } return names[b]; }));
    player.updateMatrixWorld(true);
    const low = { root: 9, body: 9, head: 9, coat: 9, hair: 9 }, y0 = player.position.y, p = V(), owner = owners.get(mesh);
    for (let i = 0; i < position.count; i++) {
      const n = owner[i], k = /Front|Side|Back/.test(n) ? 'coat' : /Mane|Lock|Braid/.test(n) ? 'hair' : n === 'Root' ? 'root' : n === 'Head' ? 'head' : 'body';
      low[k] = Math.min(low[k], mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).y - y0);
    }
    low.bare = id === 'kirito' ? 0 : 1 - (mesh.material.userData.cover?.value ?? 0);
    low.tip = poser.grip.localToWorld(V(0, 1, 0)).y - y0;
    const nose = poser.bone('hips').getWorldPosition(V()); low.hips = nose.y - y0;
    return low;
  };
  // 播一次翻滾。every 步畫一格，0 為不畫
  window.rollOnce = (every) => {
    const s = f.state, from = [s.x, s.y], rows = [], size = 250, lens = f.camera.clone(), cv = f.renderer.domElement, out = document.createElement('canvas'), g = out.getContext('2d');
    const a0 = s.yaw, F = [Math.sin(a0), Math.cos(a0)], R = [Math.cos(a0), -Math.sin(a0)], hp = f.fight.pc.hp;
    out.width = every ? size * Math.ceil(33 / every) : 1; out.height = size * 3;
    let to = from, unsafe = 0, path = 0, eye = f.camera.position.y; const start = eye;
    for (let i = 0; i < 33; i++) {
      advance(1);
      path += Math.abs(f.camera.position.y - eye); eye = f.camera.position.y;
      const roll = f.fight.roll;
      if (roll) { to = [s.x, s.y]; rows.push({ share: roll.share, turn: roll.turn, yaw: s.yaw, ...skin() }); if (roll.share < 0.999 && !f.fight.pc.incoming({ dmg: 1 }).dodged) unsafe++; }
      if (!every || i % every) continue;
      const p = player.position;
      [[0, 3.6, 1.1], null, [2.6, 2.8, 1.1]].forEach((at, k) => {
        if (at) { lens.position.set(p.x + F[0] * at[0] + R[0] * at[1], p.y + at[2], p.z - F[1] * at[0] - R[1] * at[1]); lens.fov = 42; lens.lookAt(p.x, p.y + 0.75, p.z); lens.updateProjectionMatrix(); lens.updateMatrixWorld(true); }
        show(at ? lens : f.camera);
        const c = Math.min(cv.width, cv.height) * (at ? 1 : 0.45);
        g.drawImage(cv, (cv.width - c) / 2, (cv.height - c) / 2, c, c, (i / every) * size, k * size, size, size);
      });
    }
    return { rows, unsafe, eye: path - Math.abs(eye - start), gone: [to[0] - from[0], to[1] - from[1]], hurt: hp - f.fight.pc.hp, end: s.yaw - a0, url: every ? out.toDataURL('image/jpeg', 0.86) : '' };
  };
  // 等接手前排定的那一幀跑完，遊戲迴圈才會排進上面的佇列
  return new Promise((done) => (function wait() { queue.size ? done() : setTimeout(wait, 20); })());
}"""


def check(name, row):
    rows = row["rows"]
    assert rows, f"{name}: no roll"
    low = [min(r["body"], r["head"]) for r in rows]
    # 躺在長髮上時先碰到地面的是髮根
    touch = [min(r["body"], r["head"], r["root"]) for r in rows]
    worst = {k: round(min(r[k] for r in rows) * 100, 1) for k in ("coat", "hair", "tip", "head")}
    far = (row["gone"][0] ** 2 + row["gone"][1] ** 2) ** 0.5
    print(f"  {name}: {len(rows)} 步 {far:.2f} m，最低點 {min(low) * 100:.1f} 到 {max(touch) * 100:.1f} cm，{worst} cm", flush=True)
    assert len(rows) == 30 and abs(rows[-1]["share"] - 1) < 1e-6, f"{name}: {len(rows)} steps"
    assert abs(far - 3.6) < 0.02, f"{name}: {far} m"
    assert row["unsafe"] == 0 and row["hurt"] == 0, f"{name}: hit during the roll {row['unsafe']}"
    assert min(low) > -0.03 and max(touch) <= 0.03, f"{name}: lowest point {min(low)} to {max(touch)}"
    assert worst["head"] > -1 and worst["coat"] > -2 and worst["tip"] > 5, f"{name}: {worst}"
    assert all(r["bare"] == 0 for r in rows[1:]), f"{name}: 短褲沒有接到襪口"
    assert row["eye"] < 0.02, f"{name}: camera bobs {row['eye']}"


def play(page, way, every=0, press=None):
    """站定、按住方向再按翻滾。"""
    page.evaluate("([x, y]) => { __f085.place(x, y, 0); __f085.fight.pc.cd.dodge = 0; advance(40); }", list(SPOT))
    key = WAYS[way]
    if key:
        page.keyboard.down(key)
    press() if press else page.keyboard.press("Space")
    row = page.evaluate("(every) => rollOnce(every)", every)
    if key:
        page.keyboard.up(key)
    return row


def by_foe(page, hero):
    """手機的戰鬥鈕在魔物附近才出現。點「翻滾」離開魔物，起身時面向牠。"""
    page.evaluate("""() => { const f = __f085, o = window.foe = f.foes.list.find((q) => q.kind === 'freshcrab' && q.st !== 'dead'); f.place(o.x, o.y - 5, 0.6); f.fight.pc.cd.dodge = 0; f.fight.pc.hp = 1e6; advance(20); }""")
    button = page.locator("[data-act=dodge]")
    assert button.inner_text().startswith("翻滾"), button.inner_text()
    box = button.bounding_box()
    page.touchscreen.tap(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    row = page.evaluate("""() => { const f = __f085, s = f.state, from = Math.hypot(foe.x - s.x, foe.y - s.y), aim = f.fight.softLock(), hp = f.fight.pc.hp; let steps = 0;
      for (let i = 0; i < 30; i++) { advance(1); if (f.fight.roll) steps++; }
      return { steps, away: Math.hypot(foe.x - s.x, foe.y - s.y) - from, off: Math.abs(Math.atan2(Math.sin(s.yaw - aim), Math.cos(s.yaw - aim))), hurt: hp - f.fight.pc.hp }; }""")
    print(f"  phone {hero} 觸控鈕：{row}", flush=True)
    assert row["steps"] == 30 and row["away"] > 1.5 and row["off"] < 0.02 and row["hurt"] <= 0, row


# 翻滾到一半換人，滾完再換回來：頭髮要在原位，手臂和換人前一樣（第 24 層審查時發現的同類問題）
SWITCH = """async ([from, to]) => {
  const f = __f085, ids = ['kirito', 'asuna', 'yuuki'], pick = async (id) => { f.hero.select(ids.indexOf(id) + 1); while (f.hero.id !== id) await new Promise((r) => setTimeout(r, 10)); };
  const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))), arms = () => ['ArmL', 'ArmR', 'ForearmL', 'ForearmR'].map((n) => f.hero.current.group.getObjectByName(n)?.quaternion.clone()).filter(Boolean);
  await Promise.all(ids.map((id) => f.hero.loaded(id))); f.place(0, -20, 0);
  await pick(from); advance(150); const was = arms();
  f.fight.dodge(0); advance(12); const rolling = !!f.fight.roll; await pick(to); advance(90); await pick(from); advance(1);
  const hair = Math.max(0, ...(f.hero.current.hair?.chains || []).map(({ bone, rest }) => angle(bone.quaternion, rest)));
  advance(60);
  return { rolling, hair, arm: Math.max(...arms().map((q, i) => angle(q, was[i]))), n: was.length };
}"""


def switch_midway(page):
    for pair in (["kirito", "asuna"], ["asuna", "yuuki"], ["yuuki", "asuna"], ["yuuki", "kirito"]):
        got = page.evaluate(SWITCH, pair)
        print(f"  翻滾中 {pair[0]} 換 {pair[1]} 再換回：頭髮 {got['hair']:.2f}、手臂 {got['arm']:.2f}", flush=True)
        assert got["rolling"] and got["n"] >= 2, got
        assert got["hair"] < 0.05 and got["arm"] < 0.35, got


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--shots")
    ap.add_argument("--heroes", default="kirito,asuna,yuuki")
    ap.add_argument("--ways", default="fwd,left,right,back,none")
    ap.add_argument("--phone", action="store_true")
    ap.add_argument("--desk", action="store_true")
    args = ap.parse_args()
    out = Path(args.shots) if args.shots else None
    if out:
        out.mkdir(parents=True, exist_ok=True)
    srv = Server(("127.0.0.1", 0), partial(Handler, directory=str(ROOT / "docs")))
    Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{srv.server_port}/demos/floor-085/?nologin"
    errors = []
    kinds = ["phone"] if args.phone else ["desk"] if args.desk else ["desk", "phone"]
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge", args=["--use-angle=d3d11", "--enable-gpu"])
        for kind in kinds:
            size = {"viewport": {"width": 720, "height": 480}}
            ctx = b.new_context(**size, is_mobile=True, has_touch=True) if kind == "phone" else b.new_context(**size)
            page = ctx.new_page()
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: m.type == "error" and errors.append(m.text))
            for hero in args.heroes.split(","):
                page.goto(f"{base}&hero={hero}")
                wait_ready(page)
                assert page.evaluate("__f085.hero.id") == hero
                page.evaluate(SETUP)
                for way in args.ways.split(","):
                    row = play(page, way, 3 if out else 0)
                    if out:
                        (out / f"f085_{hero}_{way}{'_phone' if kind == 'phone' else ''}.jpg").write_bytes(base64.b64decode(row["url"].split(",")[1]))
                    check(f"{kind} {hero} {way}", row)
                    if way == "none":
                        assert row["gone"][1] < -3.5, "without a direction the roll goes backwards"
                if hero == "kirito" and kind == "desk":
                    switch_midway(page)
                if kind == "phone":
                    by_foe(page, hero)
                # 翻滾中段（塵土最多）的繪製量
                page.evaluate("([x, y]) => { __f085.place(x, y, 0); advance(60); __f085.fight.dodge(0); advance(12); }", list(SPOT))
                perf, (what, most) = page.evaluate("show()"), BUDGET[kind]
                print(f"  {kind} {hero}: {perf['calls']} 次繪製，{perf['triangles']} 面", flush=True)
                assert perf[what] <= most, f"{kind} {hero} {what} {perf[what]} > {most}"
            ctx.close()
        b.close()
    srv.shutdown()
    assert not errors, errors[:5]
    print("PASS floor 085 roll")


if __name__ == "__main__":
    main()
