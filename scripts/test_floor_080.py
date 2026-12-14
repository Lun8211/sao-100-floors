#!/usr/bin/env python3
"""
Floor 080「雲層穿破點」自動化跨檔一致與 GLB 回歸測試套件（unittest）

執行方式：
  python scripts/test_floor_080.py
  或 python -m unittest scripts/test_floor_080.py -v

檢查項目：
  1. 與 systems/progression-curve.yaml 第 VIII 幕數值對齊
  2. map.yaml 與 environment.yaml 空間幾何、暖爐弧長位置、子區域與天穹高度一致
  3. 任務世界旗標、所有 .md Frontmatter、內部相對連結與角色卡內嵌 YAML 人格卡
  4. floor-080-greybox.glb 二進位結構、13 個節點邊界、面數與檔案大小預算
  5. heightmap.png 16-bit 規格（以 repo 根目錄相對路徑讀取）、index.html importmap JSON 與 demo YAML 複本逐位元組一致

License: MIT
"""

from __future__ import annotations

import json
import math
import re
import struct
import unittest
from pathlib import Path
from typing import Any

import yaml
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
F80 = ROOT / "floors" / "floor-080"
DEMO_DIR = ROOT / "docs" / "demos" / "floor-080"
CURVE_PATH = ROOT / "systems" / "progression-curve.yaml"


def parse_frontmatter(path: Path) -> dict[str, Any]:
    text = path.read_text(encoding="utf-8")
    m = re.match(r"^---\r?\n(.*?)\r?\n---", text, re.S)
    if not m:
        raise AssertionError(f"Missing YAML frontmatter in {path.relative_to(ROOT)}")
    data = yaml.safe_load(m.group(1))
    if not isinstance(data, dict):
        raise AssertionError(f"Frontmatter is not a mapping in {path.relative_to(ROOT)}")
    return data


class TestFloor080Consistency(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.curve = yaml.safe_load(CURVE_PATH.read_text(encoding="utf-8"))
        cls.act8 = next(b for b in cls.curve["strata_bands"] if b["act"] == 8)
        cls.env = yaml.safe_load((F80 / "environment.yaml").read_text(encoding="utf-8"))
        cls.mp = yaml.safe_load((F80 / "map.yaml").read_text(encoding="utf-8"))
        cls.readme_fm = parse_frontmatter(F80 / "README.md")
        cls.boss_fm = parse_frontmatter(F80 / "boss.md")
        cls.mon_fm = parse_frontmatter(F80 / "monsters.md")
        cls.eco_fm = parse_frontmatter(F80 / "economy.md")

    def test_progression_curve_alignment(self) -> None:
        f_min, f_max = self.act8["floors"]
        self.assertTrue(f_min <= 80 <= f_max)

        lv_lo, lv_hi = self.act8["player_level_range"]
        for label, rng in [("README", self.readme_fm["recommended_level"]),
                           ("monsters", self.mon_fm["level_range"])]:
            a, b = (int(x) for x in str(rng).split("-"))
            self.assertGreaterEqual(a, lv_lo, f"{label} min level below Act 8")
            self.assertLessEqual(b, lv_hi, f"{label} max level above Act 8")

        hp_lo, hp_hi = self.act8["boss_hp_bars"]
        self.assertTrue(hp_lo <= int(self.boss_fm["hp_bars"]) <= hp_hi)

        raid_lo, raid_hi = self.act8["recommended_raid_size"]
        self.assertTrue(raid_lo <= int(self.boss_fm["recommended_raid_size"]) <= raid_hi)

        inn_lo, inn_hi = self.act8["base_inn_night_col"]
        self.assertTrue(inn_lo <= int(self.eco_fm["base_inn_night_col"]) <= inn_hi)
        self.assertFalse(self.mon_fm["magic_allowed"])

    def test_map_and_environment_sync(self) -> None:
        R = float(self.mp["dimensions"]["radius_m"])
        self.assertAlmostEqual(R, 1050.0, places=3)
        self.assertEqual(
            int(self.mp["dimensions"]["ceiling_z_m"]),
            int(self.env["lighting"]["sky_dome_ceiling_height_m"]),
        )
        valid_subs = {z["zone_id"] for z in self.env["sub_zones"]}
        self.assertEqual(len(valid_subs), 14)

        # D-7 #1：保留既有主城地標座標不變
        helios = next(z for z in self.mp["zones"] if z["id"] == "helios-outpost")
        lm = {m["name"]: m["pos"] for m in helios["landmarks"]}
        self.assertEqual((lm["轉移門廣場（南緣防風穹頂出口）"]["x"], lm["轉移門廣場（南緣防風穹頂出口）"]["y"]), (0.0, -1040.0))
        self.assertEqual((lm["餘燼亭（雲帆商隊高空暖爐補給站）"]["x"], lm["餘燼亭（雲帆商隊高空暖爐補給站）"]["y"]), (40.0, -840.0))
        self.assertEqual((lm["壓力校準鍛造坊（卡蓮工坊）"]["x"], lm["壓力校準鍛造坊（卡蓮工坊）"]["y"]), (-35.0, -530.0))

        # AC-3：驗證 town_layout.blocks 不與十字 16 m 主大道、既有地標或彼此重疊，且位於主城半徑內
        tl = helios["town_layout"]
        hx, hy, hr = float(helios["center"]["x"]), float(helios["center"]["y"]), float(helios["radius_m"])
        av_half = float(tl["avenue_width_m"]) / 2.0
        blocks = tl["blocks"]
        def box_bounds(item: dict[str, Any]) -> tuple[float, float, float, float]:
            cx, cy = float(item["center"]["x"]), float(item["center"]["y"])
            if "radius_m" in item:
                rad = float(item["radius_m"])
                return (cx - rad, cx + rad, cy - rad, cy + rad)
            sx, sy = float(item["size_m"]["x"]) / 2.0, float(item["size_m"]["y"]) / 2.0
            return (cx - sx, cx + sx, cy - sy, cy + sy)
        for blk in blocks:
            x0, x1, y0, y1 = box_bounds(blk)
            # 不可擋到南北大道 x∈[-av_half, +av_half] 或東西大道 y∈[hy-av_half, hy+av_half]
            self.assertFalse(x0 < hx + av_half and x1 > hx - av_half, f"Town block {blk['id']} blocks N-S avenue")
            self.assertFalse(y0 < hy + av_half and y1 > hy - av_half, f"Town block {blk['id']} blocks E-W avenue")
            for cx, cy in ((x0, y0), (x0, y1), (x1, y0), (x1, y1)):
                self.assertLessEqual(math.hypot(cx - hx, cy - hy), hr, f"Town block {blk['id']} outside town rim")
        for i in range(len(blocks)):
            for j in range(i + 1, len(blocks)):
                ax0, ax1, ay0, ay1 = box_bounds(blocks[i])
                bx0, bx1, by0, by1 = box_bounds(blocks[j])
                self.assertFalse(ax0 < bx1 and ax1 > bx0 and ay0 < by1 and ay1 > by0,
                                 f"Town blocks overlap: {blocks[i]['id']} vs {blocks[j]['id']}")

        # v0.3 + AC-6：驗證迷宮走廊寬度 ≥ 3.6 m、6 大野外區四角在 R=1050 m 內且與彼此及既有區域皆不重疊
        gw = next(z for z in self.mp["zones"] if z["id"] == "gearwork-wind-tunnel-core")
        for lv in gw["labyrinth_levels"]:
            self.assertGreaterEqual(float(lv["corridor_width_m"]), 3.6)

        field_ids = [
            "se-rigging-yard", "ne-starsteel-quarry", "nw-louver-forest",
            "sw-retired-truss", "north-central-spine-plaza", "mid-east-caravan-deck",
        ]
        fzones = [z for z in self.mp["zones"] if z["id"] in field_ids]
        self.assertEqual(len(fzones), 6)
        existing_circles = [
            ("helios-outpost", 0.0, -740.0, 300.0),
            ("gearwork-wind-tunnel-core", 0.0, 680.0, 160.0),
            ("central-load-pillars", 0.0, 0.0, 85.0),
            ("f079-service-shaft", -650.5, -650.5, 20.0),
        ]
        cis = next(z for z in self.mp["zones"] if z["id"] == "froststeel-cistern")
        cx0, cx1, cy0, cy1 = box_bounds(cis)
        for z in fzones:
            x0, x1, y0, y1 = box_bounds(z)
            for px, py in ((x0, y0), (x0, y1), (x1, y0), (x1, y1)):
                self.assertLessEqual(math.hypot(px, py), R, f"Field zone {z['id']} corner exceeds rim")
            # 與既有矩形蓄水堰不重疊
            self.assertFalse(x0 < cx1 and x1 > cx0 and y0 < cy1 and y1 > cy0, f"{z['id']} overlaps cistern")
            # 與既有圓形區域不重疊
            for ename, ex, ey, er in existing_circles:
                nx = max(x0, min(ex, x1))
                ny = max(y0, min(ey, y1))
                self.assertGreaterEqual(math.hypot(ex - nx, ey - ny), er, f"{z['id']} overlaps {ename}")
        for i in range(len(fzones)):
            for j in range(i + 1, len(fzones)):
                a, b = fzones[i], fzones[j]
                ox = abs(float(a["center"]["x"]) - float(b["center"]["x"])) < (float(a["size_m"]["x"]) + float(b["size_m"]["x"])) / 2.0
                oy = abs(float(a["center"]["y"]) - float(b["center"]["y"])) < (float(a["size_m"]["y"]) + float(b["size_m"]["y"])) / 2.0
                self.assertFalse(ox and oy, f"Field zones overlap: {a['id']} vs {b['id']}")

        # T-28（S-5）：L-01..L-10 微地標與每個 zone 淨距均 ≥ 20 m；新路網點在圓盤內且不穿過迷宮圓筒
        lms = self.mp.get("landmarks", [])
        self.assertEqual(len(lms), 10)
        rect_zones = [cis] + fzones
        ow = next(z for z in self.mp["zones"] if z["id"] == "outer-truss-walkway")
        ow_r = float(ow["arc_radius_m"])
        ow_hw = float(ow["width_m"]) / 2.0
        ow_half_ang = (float(ow["arc_length_m"]) / 2.0) / ow_r
        for lm in lms:
            lx, ly = float(lm["pos"]["x"]), float(lm["pos"]["y"])
            lsx, lsy = float(lm["size_m"]["x"]) / 2.0, float(lm["size_m"]["y"]) / 2.0
            lx0, lx1, ly0, ly1 = lx - lsx, lx + lsx, ly - lsy, ly + lsy
            for px, py in ((lx0, ly0), (lx0, ly1), (lx1, ly0), (lx1, ly1)):
                self.assertLessEqual(math.hypot(px, py), R, f"Landmark {lm['id']} corner exceeds rim")
            for rz in rect_zones:
                rx0, rx1, ry0, ry1 = box_bounds(rz)
                dx = max(0.0, max(rx0 - lx1, lx0 - rx1))
                dy = max(0.0, max(ry0 - ly1, ly0 - ry1))
                self.assertGreaterEqual(math.hypot(dx, dy), 20.0, f"Landmark {lm['id']} < 20 m from {rz['id']}")
            for ename, ex, ey, er in existing_circles:
                nx = max(lx0, min(ex, lx1))
                ny = max(ly0, min(ey, ly1))
                self.assertGreaterEqual(math.hypot(ex - nx, ey - ny) - er, 20.0, f"Landmark {lm['id']} < 20 m from {ename}")
            lr = math.hypot(lx, ly)
            lang = math.atan2(ly, lx)
            if abs(lang) <= ow_half_ang:
                self.assertGreaterEqual(abs(lr - ow_r) - ow_hw - max(lsx, lsy), 20.0, f"Landmark {lm['id']} < 20 m from walkway")

        gx, gy, gr = 0.0, 680.0, 160.0
        for r in self.mp["routes"]:
            if r["id"] == "route-town-to-catwalk":
                continue
            wps = r["waypoints"]
            for wx, wy, _wz in wps:
                self.assertLessEqual(math.hypot(float(wx), float(wy)), R, f"Route {r['id']} waypoint outside rim")
            for k in range(len(wps) - 1):
                ax, ay = float(wps[k][0]), float(wps[k][1])
                bx, by = float(wps[k + 1][0]), float(wps[k + 1][1])
                vx, vy = bx - ax, by - ay
                v2 = vx * vx + vy * vy
                t = max(0.0, min(1.0, ((gx - ax) * vx + (gy - ay) * vy) / v2)) if v2 > 1e-9 else 0.0
                px, py = ax + t * vx, ay + t * vy
                self.assertGreaterEqual(math.hypot(px - gx, py - gy), gr - 0.5, f"Route {r['id']} passes through gearwork core")

        for z in self.mp["zones"]:
            self.assertIn(z["sub_zone_id"], valid_subs, f"Unknown sub_zone_id: {z['sub_zone_id']}")
            if z.get("outside_rim_allowed"):
                continue
            if "arc_radius_m" in z:
                ar = float(z["arc_radius_m"])
                aw = float(z["width_m"])
                self.assertLessEqual(ar + aw / 2.0, R)
                start_ang = math.atan2(float(z["start"]["y"]), float(z["start"]["x"]))
                for b in z["brazier_stations"]:
                    bx, by = float(b["pos"]["x"]), float(b["pos"]["y"])
                    self.assertLess(abs(math.hypot(bx, by) - ar), 1.0)
                    b_ang = math.atan2(by, bx)
                    arc_dist = (b_ang - start_ang) * ar
                    self.assertLess(abs(arc_dist - float(b["arc_offset_m"])), 1.5,
                                    f"Brazier {b['id']} arc offset mismatch: {arc_dist:.1f}")
            elif "radius_m" in z:
                dist = math.hypot(float(z["center"]["x"]), float(z["center"]["y"])) + float(z["radius_m"])
                self.assertLessEqual(dist, R, f"Zone {z['id']} exceeds rim")
            elif "size_m" in z:
                cx, cy = float(z["center"]["x"]), float(z["center"]["y"])
                hx, hy = float(z["size_m"]["x"]) / 2.0, float(z["size_m"]["y"]) / 2.0
                for sx in (-1.0, 1.0):
                    for sy in (-1.0, 1.0):
                        self.assertLessEqual(math.hypot(cx + sx * hx, cy + sy * hy), R)

        # warm_zones 必須存在且降溫率為負值
        self.assertGreaterEqual(len(self.mp["warm_zones"]), 2)
        for wz in self.mp["warm_zones"]:
            self.assertLess(float(wz["rate_per_sec"]), 0.0)

        # Z-2：盲區垂直幾何與爬梯位置檢查
        zones_by_id = {z["id"]: z for z in self.mp["zones"]}
        bl = zones_by_id["hull-rivet-blindspot"]
        sc = zones_by_id["starvault-catwalk"]
        bl_fz, bl_tz = float(bl["floor_z"]), float(bl["top_z"])
        self.assertLess(bl_fz, bl_tz, "Blindspot floor_z must be below top_z")
        self.assertLessEqual(bl_tz, 0.0, "Blindspot top_z must be at or below slab z=0")
        self.assertGreaterEqual(bl_tz - bl_fz, 3.0, "Blindspot room height must be >= 3 m")
        lad_x, lad_y = float(bl["ladder"]["x"]), float(bl["ladder"]["y"])
        cw = float(sc["width_m"])
        self.assertLessEqual(abs(lad_x), cw / 2.0 + 0.6, "Ladder x must attach along catwalk railing")
        y_lo, y_hi = min(float(sc["start"]["y"]), float(sc["end"]["y"])), max(float(sc["start"]["y"]), float(sc["end"]["y"]))
        self.assertTrue(y_lo <= lad_y <= y_hi, f"Ladder y={lad_y} outside catwalk span [{y_lo}, {y_hi}]")
        self.assertLessEqual(abs(lad_y - float(bl["center"]["y"])), float(bl["size_m"]["y"]) / 2.0,
                             "Ladder y must stay within blindspot sy/2")

        # Z-3：environment.yaml 氣象合理區間檢查
        base_t = self.env["climate"]["base_temp_c"]
        self.assertLess(float(base_t["night"]), float(base_t["day"]), "Night temp must be colder than day temp")
        for sz in self.env["sub_zones"]:
            self.assertTrue(-10.0 <= float(sz["temp_offset_c"]) <= 10.0,
                            f"{sz['zone_id']} temp_offset_c out of [-10, 10]")
            self.assertTrue(0.0 <= float(sz["wind_speed_factor"]) <= 1.5,
                            f"{sz['zone_id']} wind_speed_factor out of [0, 1.5]")
        prob_sum = sum(float(w["probability"]) for w in self.env["climate"]["weather_cycle"])
        self.assertAlmostEqual(prob_sum, 1.0, places=5)

    def test_world_flags_and_markdown_links(self) -> None:
        hooks = self.env.get("world_flag_hooks")
        self.assertIsInstance(hooks, list)
        hook_flags = {h["flag"] for h in hooks}
        hook_text = "\n".join(str(h.get("effect", "")) for h in hooks)

        for qp in sorted((F80 / "quests").glob("*.md")):
            qfm = parse_frontmatter(qp)
            for flag in qfm.get("world_flags_set", []):
                self.assertTrue(
                    flag in hook_flags or flag in hook_text,
                    f"Quest flag {flag} in {qp.name} not referenced in environment.yaml world_flag_hooks",
                )

        md_files = sorted(F80.rglob("*.md"))
        self.assertGreaterEqual(len(md_files), 15)
        for p in md_files:
            parse_frontmatter(p)
            txt = p.read_text(encoding="utf-8")
            # Z-1：先移除程式碼區塊，再檢查所有不含 ':' 的相對連結（含無 './' 前綴者）
            no_code = re.sub(r"```.*?```", "", txt, flags=re.S)
            for rel in re.findall(r"\]\(([^)#:\s]+)\)", no_code):
                target = (p.parent / rel).resolve()
                self.assertTrue(target.exists(), f"Broken link '{rel}' in {p.relative_to(ROOT)}")

    def test_npc_persona_cards_valid_yaml(self) -> None:
        npc_files = sorted((F80 / "npcs").glob("*.md"))
        self.assertEqual(len(npc_files), 3)
        for p in npc_files:
            fm = parse_frontmatter(p)
            self.assertFalse(fm["is_ai_npc"], f"{p.name} should be player character (is_ai_npc: false)")
            txt = p.read_text(encoding="utf-8")
            m = re.search(r"```yaml\r?\n(.*?)\r?\n```", txt, re.S)
            self.assertIsNotNone(m, f"Missing embedded YAML persona block in {p.name}")
            persona = yaml.safe_load(m.group(1))
            self.assertIn("persona", persona)
            self.assertIn("knowledge_scope", persona["persona"])
            self.assertIn("knowledge_boundaries", persona["persona"])

    def test_glb_structure_bounds_and_budget(self) -> None:
        glb_path = DEMO_DIR / "floor-080-greybox.glb"
        raw = glb_path.read_bytes()
        self.assertLess(len(raw), 2.5 * 1024 * 1024, "GLB exceeds 2.5 MB budget")

        magic, ver, length = struct.unpack_from("<III", raw, 0)
        self.assertEqual(magic, 0x46546C67)
        self.assertEqual(ver, 2)
        self.assertEqual(length, len(raw))

        jlen, jtype = struct.unpack_from("<II", raw, 12)
        self.assertEqual(jtype, 0x4E4F534A)
        self.assertEqual(jlen % 4, 0)
        gltf = json.loads(raw[20:20 + jlen].decode("utf-8"))

        blen, btype = struct.unpack_from("<II", raw, 20 + jlen)
        self.assertEqual(btype, 0x004E4942)
        self.assertEqual(blen % 4, 0)
        bin_off = 28 + jlen

        expected_nodes = {
            "slab_and_rim",
            "central_pillars_and_f81_truss",
            "helios_outpost",
            "starvault_catwalk_and_blindspot",
            "outer_truss_walkway",
            "brazier_glow_town",
            "brazier_glow_1",
            "brazier_glow_2",
            "brazier_glow_3",
            "froststeel_cistern",
            "f079_service_shaft",
            "gearwork_core_and_boss_arena",
            "connecting_routes",
            "field_districts_v03",
        }
        actual_nodes = {n["name"] for n in gltf["nodes"]}
        self.assertEqual(actual_nodes, expected_nodes)

        R = float(self.mp["dimensions"]["radius_m"])
        f81_r = float(self.mp["dimensions"]["floor_81_radius_m"])
        total_tris = 0
        for node in gltf["nodes"]:
            prim = gltf["meshes"][node["mesh"]]["primitives"][0]
            acc_pos = gltf["accessors"][prim["attributes"]["POSITION"]]
            acc_idx = gltf["accessors"][prim["indices"]]
            total_tris += acc_idx["count"] // 3
            bv = gltf["bufferViews"][acc_pos["bufferView"]]
            start = bin_off + bv["byteOffset"]
            max_r = 0.0
            for i in range(acc_pos["count"]):
                x, y, z = struct.unpack_from("<fff", raw, start + i * 12)
                self.assertTrue(math.isfinite(x) and math.isfinite(y) and math.isfinite(z))
                max_r = max(max_r, math.hypot(x, z))
            if node["name"] == "central_pillars_and_f81_truss":
                self.assertLessEqual(max_r, f81_r + 0.5)
            elif node["name"] != "starvault_catwalk_and_blindspot":
                self.assertLessEqual(max_r, R + 0.5, f"Node {node['name']} exceeds rim: {max_r:.2f}")

        self.assertTrue(5000 <= total_tris <= 35000, f"Unexpected tri count: {total_tris}")

    def test_heightmap_viewer_and_demo_yaml_copies(self) -> None:
        hm_cfg = self.mp["heightmap"]
        # D-4 #5：map.yaml heightmap.file 以 repo 根目錄為準
        hm_path = ROOT / hm_cfg["file"]
        with Image.open(hm_path) as img:
            self.assertEqual(list(img.size), hm_cfg["size_px"])
            self.assertIn("16", img.mode)

        # D-4 #4：demo 目錄內的 map.yaml 與 environment.yaml 必須與來源 byte 完全相同
        for name in ("map.yaml", "environment.yaml"):
            src = (F80 / name).read_bytes()
            dst = (DEMO_DIR / name).read_bytes()
            self.assertEqual(src, dst, f"Demo copy {name} differs from floors/floor-080/{name}")

        # D-4 #3：確認沒有多餘的 models/manifest.json
        self.assertFalse((DEMO_DIR / "models" / "manifest.json").exists())

        html = (DEMO_DIR / "index.html").read_text(encoding="utf-8")
        m = re.search(r'<script type="importmap">(.*?)</script>', html, re.S)
        self.assertIsNotNone(m)
        imports = json.loads(m.group(1))["imports"]
        for key in ("three", "three/addons/", "js-yaml"):
            self.assertIn(key, imports)

        # D-21 / T-21：確保步行分支將 camera.rotation.z 歸零，避免軌道視角殘留翻滾角
        walk_m = re.search(
            r'if\s*\(\s*mode\s*===\s*"walk"\s*\)\s*\{\s*camera\.position\.copy.*?(?=\n\s*const\s+mx\b)',
            html,
            re.S,
        )
        self.assertIsNotNone(walk_m, "Missing walk mode camera branch in index.html")
        self.assertRegex(
            walk_m.group(0),
            r"camera\.rotation\.z\s*=\s*0(?:\.0)?\s*;",
            "Walk mode must reset camera.rotation.z = 0 to prevent horizon roll",
        )

        # D-29 / T-26：確認 index.html 引用的共用 CC0 PBR 材質、HDRI 與 GLB 路徑皆存在於磁碟上
        for rel in re.findall(r"\.\./floor-001/textures/pbr/[A-Za-z0-9_.\-]+", html):
            self.assertTrue((DEMO_DIR / rel).is_file(), f"Missing referenced PBR asset: {rel}")
        for key in ("dark_iron", "castle_stone", "oak_wood"):
            self.assertIn(key, html, f"Missing PBR suite reference: {key}")
            for suf in ("diff", "nor", "rough"):
                p = DEMO_DIR / f"../floor-001/textures/pbr/{key}_{suf}.webp"
                self.assertTrue(p.is_file(), f"Missing PBR texture map: {p}")

    def test_s7_boss_arena_bounds_and_telegraphs(self) -> None:
        gw = next(z for z in self.mp["zones"] if z["id"] == "gearwork-wind-tunnel-core")
        gw_r = float(gw["radius_m"])
        b1 = gw["boss_arena_phase1"]
        b2 = gw["boss_arena_phase2_3"]
        st = gw["floor_81_stairwell"]
        self.assertAlmostEqual(float(b1["diameter_m"]), 96.0, places=3)
        self.assertAlmostEqual(float(b2["diameter_m"]), 84.0, places=3)
        self.assertLessEqual(float(b1["diameter_m"]) / 2.0, gw_r)
        self.assertLessEqual(float(b2["diameter_m"]) / 2.0, gw_r)

        # 樓梯井 (0, 740, R=8 m) 不與 Ø96 m 外甲板 (y <= 728 m) 或北側 5 m 鋼網缺口端點重疊
        dy_st = float(st["center"]["y"]) - float(b1["center"]["y"])
        self.assertGreater(
            dy_st - float(st["radius_m"]),
            float(b1["diameter_m"]) / 2.0,
            "floor_81_stairwell overlaps Phase 1 deck",
        )
        mesh_outer_r = float(b1["diameter_m"]) / 2.0 + 5.0
        for sgn in (-1.0, 1.0):
            mx = float(b1["center"]["x"]) + sgn * mesh_outer_r * math.sin(0.14)
            my = float(b1["center"]["y"]) + mesh_outer_r * math.cos(0.14)
            self.assertGreater(
                math.hypot(mx - float(st["center"]["x"]), my - float(st["center"]["y"])),
                float(st["radius_m"]),
                "floor_81_stairwell overlaps north safety-mesh gap edge",
            )

        # boss.md 與 monsters.md 所有技能前搖皆須 >= 0.8 秒
        for doc in ("boss.md", "monsters.md"):
            txt = (F80 / doc).read_text(encoding="utf-8")
            for val in re.findall(r"前搖\s*`?(\d+(?:\.\d+)?)\s*(?:秒|s)`?", txt):
                self.assertGreaterEqual(float(val), 0.8, f"Telegraph < 0.8s in {doc}: {val}")


if __name__ == "__main__":
    unittest.main(verbosity=2)
