# ai_assisted: true · human_reviewed: false
"""驗證第 054 層機讀資料與 The Seed 轉檔後的劇情規則，需 Python 3.11+ 與 PyYAML。"""
import json
import math
import subprocess
import sys
import tempfile
from collections import Counter, deque
from itertools import permutations, product
from pathlib import Path

import yaml

sys.dont_write_bytecode = True
FLOOR = Path(__file__).resolve().parents[1]
ROOT = FLOOR.parents[1]
SDK = ROOT / "systems/cardinal/seed"
sys.path[:0] = [str(p) for p in sorted(SDK.glob("sdk/python/*/src"))]
from theseed.fs import PackRoot
from theseed.pack import load_zone
from theseed.world import World, routine_now

if not __debug__:
    raise SystemExit("Run without -O to enable all checks.")

PREFIX = "flag_f054_"
SHUO, HEMO, BAICEN = ("npc-f054-" + id_ for id_ in ("shuo", "hemo", "baicen"))
ALL = {SHUO, HEMO, BAICEN}
PHASES = ("morning", "afternoon", "evening", "night")
ENDINGS = {"shared", "split"}
ROUTES = {"raid", "teach"}
CHOICES = (ROUTES, ENDINGS)
QUESTS = {
    "quest-f054-one-step-back": ("main_story", {"brief", "raid", "teach", "sample", "cleared"}),
    "quest-f054-one-coat": ("side_story", {"receipt", "short", "long", "shared", "split"}),
    "quest-f054-crooked-pocket": ("side_story", {"lining", "pocket"}),
    "quest-f054-two-moons": ("side_story", {"sketch", "glint", "moons"}),
    "quest-f054-last-sheet": ("side_story", {"folded", "sheet"}),
}
counts = Counter()

# 依委託設計獨立列出預期條件。逐一送入 World.commit_flags，
# 讓測試能抓出轉檔後漏掉前置、互斥、角色或時段的情形。
# 名稱 -> (必備旗標, 允許時段, 必須在場者)
STEPS = {
    "brief": (set(), PHASES, set()),
    "raid": ({"brief"}, PHASES, set()),
    "teach": ({"brief"}, PHASES, set()),
    # Seed 的 requires_flags 只能表示同時具備，沒有任一滿足的語法。
    # 「花冠門試劍前完成二選一」由 Demo 存檔交易把關，見 check-journey.mjs。
    "sample": ({"brief"}, PHASES, set()),
    "cleared": ({"sample"}, PHASES, set()),
    "receipt": (set(), PHASES, {SHUO}),
    "short": ({"receipt"}, {"morning"}, {HEMO}),
    "long": ({"receipt"}, {"afternoon"}, {BAICEN}),
    "shared": ({"short", "long"}, {"evening"}, ALL),
    "split": ({"short", "long"}, {"evening"}, ALL),
    "lining": (set(), PHASES, set()),
    "pocket": ({"lining"}, PHASES, {SHUO}),
    "folded": (set(), PHASES, set()),
    # 首舞者存在 floor054_world，Seed 只檢查是否已在北門接過邀請。
    "sketch": ({"brief"}, PHASES, set()),
    "glint": ({"sketch"}, PHASES, set()),
    "moons": ({"glint"}, PHASES, set()),
    "sheet": ({"folded"}, {"evening"}, {HEMO}),
}


def reload_world(world):
    snapshot = json.loads(json.dumps(world.snapshot()))
    copy = World(world.zone)
    copy.restore(snapshot)
    assert copy.snapshot() == world.snapshot()
    assert copy.settable_flags() == world.settable_flags()
    assert (copy.weather(), copy.temperature()) == (world.weather(), world.temperature())
    counts["restore"] += 1
    return copy


def transact(world, name, cast, error=None):
    key = PREFIX + name
    before = world.snapshot()
    expected = ([], [(key, error)]) if error else ([key], [])
    decision = world.check_flags_detail([key], cast)
    context = (name, world.phase()[0].id, cast, before["flags"])
    assert decision == expected, (context, "expected", expected, "observed", decision)
    accepted, rejected = world.commit_flags([key], cast)
    assert accepted == expected[0] and bool(rejected) == bool(error), context
    if error:
        assert world.snapshot() == before, context
    else:
        assert world.flags == set(before["flags"]) | {key}, context
    counts[error or "accepted"] += 1


def wait_for(world, phase):
    for _ in PHASES:
        current, offset, _ = world.phase()
        if current.id == phase:
            return
        world.advance(current.minutes - offset)
    raise AssertionError(f"時段未到 {phase}")


def verify_path(zone, path):
    world = World(zone, seed=54)
    for name in path:
        _, phases, cast = STEPS[name]
        if len(phases) == 1:
            wait_for(world, next(iter(phases)))
        transact(world, name, cast)
        world = reload_world(world)
    assert world.flags == {PREFIX + name for name in path}, path
    world.advance(world.cycle_minutes())
    for options in CHOICES:
        selected = options.intersection(path)
        if not selected:
            continue
        choice, = selected
        other, = options - selected
        transact(world, other, ALL, "conditions")
        transact(world, choice, ALL, "established")
        before = world.snapshot()
        try:
            world.restore(dict(before, flags=before["flags"] + [PREFIX + other]))
        except ValueError:
            assert world.snapshot() == before
        else:
            raise AssertionError(f"衝突存檔竟被接受 {choice} + {other}")


def main_routes(zone):
    scouts = [("brief", route, "sample", "cleared") for route in sorted(ROUTES)]
    coats = [("receipt", first, second, ending) for first, second in permutations(("short", "long"))
             for ending in sorted(ENDINGS)]
    moons = ("sketch", "glint", "moons")
    for main in scouts:
        verify_path(zone, main[:1] + moons + main[1:])
        verify_path(zone, main + moons)
        verify_path(zone, main[:2] + moons[:2] + main[2:] + moons[2:])
    for path in scouts + coats:
        verify_path(zone, path)
        print("PASS 單獨完成", " → ".join(path))
    for main, side in product(scouts, coats):
        verify_path(zone, main + side)
        verify_path(zone, side + main)
        verify_path(zone, side[:2] + main[:2] + side[2:3] + main[2:] + side[3:])
    print(f"PASS 主線先、長衣先、驗完一袖出發各 {len(scouts) * len(coats)} 條，隔日重交、改選、讀入衝突存檔均拒絕")


def sweep(zone):
    # 對每種可達的旗標集合，依序走完四個時段。子狀態由實際接受的旗標建立。
    todo = deque([World(zone, seed=54)])
    seen = set()
    while todo:
        state = todo.popleft()
        done = frozenset(f.removeprefix(PREFIX) for f in state.flags)
        if done in seen:
            continue
        seen.add(done)
        for phase in PHASES:
            wait_for(state, phase)
            for name, (needs, phases, cast) in STEPS.items():
                if name in done:
                    transact(state, name, ALL, "established")
                elif not needs <= done or phase not in phases or any(name in pair and done & pair for pair in CHOICES):
                    transact(state, name, ALL, "conditions")
                else:
                    for missing in cast:
                        transact(state, name, ALL - {missing}, "cast")
                    copy = reload_world(state)
                    transact(copy, name, cast)
                    todo.append(reload_world(copy))
    # 雙月從北門集合後開放，原有四條任務進度可自由組合。Seed 允許未選隊形時寫入試劍旗標，Demo 另有交易檢查。
    scouts = [set()] + [{"brief"} | team | progress
                        for team in (set(), {"raid"}, {"teach"})
                        for progress in (set(), {"sample"}, {"sample", "cleared"})]
    coat = [set(), {"receipt"}, {"receipt", "short"}, {"receipt", "long"}]
    coat.extend({"receipt", "short", "long"} | ending for ending in (set(), {"shared"}, {"split"}))
    pocket = [set(), {"lining"}, {"lining", "pocket"}]
    sheet = [set(), {"folded"}, {"folded", "sheet"}]
    moons = [set(), {"sketch"}, {"sketch", "glint"}, {"sketch", "glint", "moons"}]
    expected = {frozenset().union(*parts) for parts in product(scouts, coat, pocket, sheet, moons)
                if not parts[-1] or "brief" in parts[0]}
    assert seen == expected, ("missing", expected - seen, "unexpected", seen - expected)
    print(f"PASS Seed {len(seen)} 個旗標組合 × {len(PHASES)} 時段 × {len(STEPS)} 旗，雙月接在北門集合後，四條支線均不擋主線")


def verify_data(zone, output):
    world = World(zone)
    assert world.allowed_flags == {PREFIX + name for name in STEPS}, world.allowed_flags
    assert len(zone.quests) == len(QUESTS)
    assert {quest.meta["quest_id"] for quest in zone.quests} == set(QUESTS)
    for quest in zone.quests:
        qid = quest.meta["quest_id"]
        kind, names = QUESTS[qid]
        assert quest.meta["type"] == kind and not quest.meta.get("prerequisites"), quest.meta
        assert set(quest.flags) == {PREFIX + name for name in names}, (qid, quest.flags)
        for name in names:
            rule = quest.rules[PREFIX + name]
            needs, _, _ = STEPS[name]
            excludes = next((pair - {name} for pair in CHOICES if name in pair), set())
            assert set(rule.get("requires_flags", [])) == {PREFIX + key for key in needs}, (qid, name, rule)
            assert set(rule.get("excludes_flags", [])) == {PREFIX + key for key in excludes}, (qid, name, rule)
    assert {npc.id for npc in zone.npcs} == ALL
    assert tuple(p.id for p in world.phases) == PHASES
    for phase in PHASES:
        wait_for(world, phase)
        for npc in zone.npcs:
            assert routine_now(npc, world.active_phases()), (npc.id, phase)
            knowledge = npc.persona["knowledge_scope"]
            assert knowledge["knows"] and knowledge["does_not_know"]
    data = yaml.safe_load((output / "zones/floor-054/map.yaml").read_text())
    env = yaml.safe_load((FLOOR / "environment.yaml").read_text())
    places = data["places"]
    assert set(places) == set(env["sub_zones"])
    assert {p["name"] for p in places.values()} == set(world.places), world.places
    assert set(env["world_flag_effects"]) <= world.allowed_flags
    coords = data["coordinates"]
    assert coords["radius_m"] == zone.env["diameter_km"] * 500
    assert all(math.hypot(*p["point"]) < coords["radius_m"] for p in places.values())
    assert math.hypot(*places["tower"]["point"]) + coords["tower_radius_m"] <= coords["upper_floor_radius_m"]
    assert all(p["height_m"] < env["lighting"]["sky_dome_ceiling_height_m"] for p in places.values())
    assert places["press"]["point"] == places["tower"]["point"]
    gates = {}
    for route in data["routes"]:
        assert set(route["ends"]) <= set(places)
        if route.get("requires_flags"):
            gates[frozenset(route["ends"])] = set(route["requires_flags"])
    assert gates == {frozenset(("fields", "tower")): {PREFIX + "sample"},
                     frozenset(("tower", "press")): {PREFIX + "sample"},
                     frozenset(("pegs", "tower")): {PREFIX + "shared", PREFIX + "sample"}}, gates
    assert data["economy"]["discount_flag"] == PREFIX + "split"
    assert data["economy"]["inn_night_col"] == 2400
    assert data["economy"]["split_inn_night_col"] == 2100
    assert places["hall"]["name"] == "月桂城"
    assert places["lake"]["height_m"] < places["hall"]["height_m"]
    assert places["fields"]["name"] == "雲崖花徑"
    assert places["tower"]["name"] == "王冠迴廊"
    assert places["press"]["name"] == "王街盡頭"
    gates, arena = data["gates"], data["arena"]
    assert gates["field"]["flag"] == PREFIX + "sample"
    assert gates["pair"]["left_xz_m"][0] < 0 < gates["pair"]["right_xz_m"][0]
    assert gates["raise_s"] == 1.2 and gates["lower_s"] == 1.6
    assert min(arena["size_m"]) >= 40 and arena["clear_height_m"] >= 18
    swap = arena["switch"]
    assert swap["partners"] == {PREFIX + "raid": "小雨", PREFIX + "teach": "樫"}
    assert swap["ring_radius_m"] < swap["min_abs_x_m"]
    assert swap["min_side_step_m"] == swap["dash_clearance_x_m"] == 1.15
    assert swap["min_back_step_m"] == .95
    assert swap["stagger_s"] > swap["response_s"] > swap["dash_s"] > 0
    assert arena["phase_attacks"] == [["thrust"], ["thrust","hook"], ["hook","thrust","thrust"]]
    for attack in arena["attacks"].values():
        assert math.isclose(attack["duration_s"]*.7,attack["windup_s"])
    assert data["encounters"][-1]["name"] == "王街槍騎・阿斯特"
    print(f"PASS {len(world.places)} 地標、分區與便道雙門檻，3 NPC × 4 作息、知識範圍與盲區，{len(zone.quests)} 任務")


def main():
    with tempfile.TemporaryDirectory(prefix="check054-") as tmp:
        output = Path(tmp) / "world"
        cmd = [sys.executable, "-B", "systems/cardinal/convert_floors.py", "--only", "floor-054",
               "--seed-sdk", str(SDK), "--out", str(output)]
        process = subprocess.run(cmd, cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        if process.returncode or "Seed audit (strict): passed" not in process.stdout:
            raise SystemExit(process.stdout or "Seed 稽核未成功")
        print("Seed audit (strict): passed")
        with PackRoot.open(str(output)) as root:
            zone = load_zone(root, "zones/floor-054")
            verify_data(zone, output)
            main_routes(zone)
            sweep(zone)
        print("World SDK", dict(counts))
        print("範圍限旗標、世界快照與靜態資料。未測實際戰鬥、報酬入帳、遊戲存檔或 3D 場景。")


if __name__ == "__main__":
    main()
