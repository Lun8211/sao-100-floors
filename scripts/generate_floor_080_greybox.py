#!/usr/bin/env python3
"""
Floor 080「雲層穿破點」3D 參數化鋼構灰盒產生器（Cloudbreak Point Greybox Generator）

以 floors/floor-080/map.yaml（v0.3）為單一真相來源，嚴格校驗欄位並可重現產出：
  docs/demos/floor-080/floor-080-greybox.glb  glTF 2.0 二進位灰盒模型（13 個語意節點）
  docs/demos/floor-080/heightmap.png          1024x1024 16-bit 基礎高程圖
  docs/demos/floor-080/preview-map.png        附座標與標註之 2D 俯視配置圖
  docs/demos/floor-080/map.yaml               自動複製自 floors/floor-080/map.yaml（供 Pages 獨立讀取）
  docs/demos/floor-080/environment.yaml       自動複製自 floors/floor-080/environment.yaml

座標系：
  地圖座標（map.yaml）：原點 = 樓層圓盤中心，x 向東、y 向北、z 向上（單位：公尺）。
  glTF 2.0 座標：X = x（東）、Y = z（上）、Z = -y（南，故 -Z = 北），右手座標系保向轉換。
  頂點色（COLOR_0）：一律由 sRGB 轉為線性色彩空間（Linear RGB）。

License: MIT（程式碼），產出地圖與模型資產依 repo 規則為 CC BY-SA 4.0。
"""

from __future__ import annotations

import json
import math
import shutil
import struct
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import yaml
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
FLOOR_DIR = ROOT / "floors" / "floor-080"
MAP_YAML = FLOOR_DIR / "map.yaml"
ENV_YAML = FLOOR_DIR / "environment.yaml"
DEMO_DIR = ROOT / "docs" / "demos" / "floor-080"

HM_N = 1024
HM_Z_MIN = -20.0
HM_Z_MAX = 100.0
DISC_SEGMENTS = 128


# ───────────────────────── 嚴格欄位校驗（B-7） ─────────────────────────
def req(obj: dict[str, Any], key: str, types: type | tuple[type, ...], ctx: str) -> Any:
    if not isinstance(obj, dict) or key not in obj:
        raise ValueError(f"[map.yaml 驗證失敗] {ctx} 缺少必要欄位 '{key}'")
    val = obj[key]
    if isinstance(val, bool) and types is not bool:
        raise ValueError(f"[map.yaml 驗證失敗] {ctx}.{key} 不可為 bool")
    if not isinstance(val, types):
        raise ValueError(f"[map.yaml 驗證失敗] {ctx}.{key} 型別錯誤：預期 {types}，實際 {type(val).__name__}")
    return val


def load_and_validate_map(path: Path) -> dict[str, Any]:
    data = yaml.safe_load(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError("[map.yaml 驗證失敗] 根節點必須為 mapping")
    floor_num = req(data, "floor", int, "root")
    if floor_num != 80:
        raise ValueError(f"[map.yaml 驗證失敗] floor 必須為 80，實際 {floor_num}")

    dims = req(data, "dimensions", dict, "root")
    for k in ("diameter_m", "radius_m", "slab_bottom_z_m", "ceiling_z_m",
              "floor_81_radius_m", "floor_81_truss_bottom_z_m"):
        req(dims, k, (int, float), "dimensions")

    hm_cfg = req(data, "heightmap", dict, "root")
    req(hm_cfg, "z_min_m", (int, float), "heightmap")
    req(hm_cfg, "z_max_m", (int, float), "heightmap")
    req(hm_cfg, "size_px", list, "heightmap")

    zones_list = req(data, "zones", list, "root")
    zones_by_id: dict[str, dict[str, Any]] = {}
    for i, z in enumerate(zones_list):
        ctx = f"zones[{i}]"
        zid = req(z, "id", str, ctx)
        req(z, "sub_zone_id", str, ctx)
        req(z, "name_zh", str, ctx)
        req(z, "type", str, ctx)
        zones_by_id[zid] = z

    required_zones = [
        "helios-outpost",
        "central-load-pillars",
        "starvault-catwalk",
        "hull-rivet-blindspot",
        "outer-truss-walkway",
        "froststeel-cistern",
        "f079-service-shaft",
        "gearwork-wind-tunnel-core",
    ]
    for rz in required_zones:
        if rz not in zones_by_id:
            raise ValueError(f"[map.yaml 驗證失敗] 缺少必要區域 '{rz}'")

    # 細部必要欄位檢查
    ho = zones_by_id["helios-outpost"]
    req(ho, "center", dict, "helios-outpost")
    req(ho, "radius_m", (int, float), "helios-outpost")
    req(ho, "floor_z", (int, float), "helios-outpost")
    req(ho, "top_z", (int, float), "helios-outpost")
    req(ho, "landmarks", list, "helios-outpost")

    sc = zones_by_id["starvault-catwalk"]
    req(sc, "start", dict, "starvault-catwalk")
    req(sc, "end", dict, "starvault-catwalk")
    req(sc, "width_m", (int, float), "starvault-catwalk")

    bl = zones_by_id["hull-rivet-blindspot"]
    req(bl, "center", dict, "hull-rivet-blindspot")
    req(bl, "size_m", dict, "hull-rivet-blindspot")
    req(bl, "floor_z", (int, float), "hull-rivet-blindspot")
    req(bl, "top_z", (int, float), "hull-rivet-blindspot")
    req(bl, "south_opening_width_m", (int, float), "hull-rivet-blindspot")
    lad = req(bl, "ladder", dict, "hull-rivet-blindspot")
    req(lad, "x", (int, float), "hull-rivet-blindspot.ladder")
    req(lad, "y", (int, float), "hull-rivet-blindspot.ladder")

    ow = zones_by_id["outer-truss-walkway"]
    for k in ("arc_radius_m", "arc_length_m", "width_m", "floor_z", "top_z"):
        req(ow, k, (int, float), "outer-truss-walkway")
    req(ow, "brazier_stations", list, "outer-truss-walkway")

    gw = zones_by_id["gearwork-wind-tunnel-core"]
    req(gw, "center", dict, "gearwork-wind-tunnel-core")
    req(gw, "radius_m", (int, float), "gearwork-wind-tunnel-core")
    req(gw, "exterior_spiral_ramp", dict, "gearwork-wind-tunnel-core")
    req(gw, "boss_arena_phase1", dict, "gearwork-wind-tunnel-core")
    req(gw, "boss_arena_phase2_3", dict, "gearwork-wind-tunnel-core")
    req(gw, "floor_81_stairwell", dict, "gearwork-wind-tunnel-core")

    routes = req(data, "routes", list, "root")
    for i, r in enumerate(routes):
        rctx = f"routes[{i}]"
        req(r, "id", str, rctx)
        req(r, "width_m", (int, float), rctx)
        wps = req(r, "waypoints", list, rctx)
        if len(wps) < 2:
            raise ValueError(f"[map.yaml 驗證失敗] {rctx}.waypoints 至少需 2 個點")
        for j, pt in enumerate(wps):
            if not (isinstance(pt, list) and len(pt) == 3 and all(isinstance(v, (int, float)) for v in pt)):
                raise ValueError(f"[map.yaml 驗證失敗] {rctx}.waypoints[{j}] 必須為 [x, y, z] 數值陣列")

    warm_zones = req(data, "warm_zones", list, "root")
    if not warm_zones:
        raise ValueError("[map.yaml 驗證失敗] warm_zones 不可為空")
    for i, wz in enumerate(warm_zones):
        req(wz, "rate_per_sec", (int, float), f"warm_zones[{i}]")

    return {"raw": data, "dims": dims, "zones": zones_by_id, "routes": routes}


# ───────────────────────── 色彩與網格建構器 ─────────────────────────
def srgb_to_linear_channel(c: float) -> float:
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgb(hex_color: str) -> tuple[float, float, float]:
    h = hex_color.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    return (srgb_to_linear_channel(r), srgb_to_linear_channel(g), srgb_to_linear_channel(b))


def map_to_gltf(x: float, y: float, z: float) -> tuple[float, float, float]:
    """地圖 (x東, y北, z上) → glTF (X東, Y上, Z南；-Z北)，保向右手轉換。"""
    return (float(x), float(z), float(-y))


class MeshBuilder:
    """累積平面法線正確、CCW 外向繞向的三角網格（使用地圖座標輸入，自動轉 glTF）。"""

    def __init__(self, name: str) -> None:
        self.name = name
        self.positions: list[tuple[float, float, float]] = []
        self.normals: list[tuple[float, float, float]] = []
        self.colors: list[tuple[float, float, float]] = []
        self.indices: list[int] = []

    def add_tri(self, p0: tuple[float, float, float], p1: tuple[float, float, float],
                p2: tuple[float, float, float], color_hex: str) -> None:
        g0 = map_to_gltf(*p0)
        g1 = map_to_gltf(*p1)
        g2 = map_to_gltf(*p2)
        ux, uy, uz = g1[0] - g0[0], g1[1] - g0[1], g1[2] - g0[2]
        vx, vy, vz = g2[0] - g0[0], g2[1] - g0[1], g2[2] - g0[2]
        nx = uy * vz - uz * vy
        ny = uz * vx - ux * vz
        nz = ux * vy - uy * vx
        ln = math.sqrt(nx * nx + ny * ny + nz * nz)
        if ln < 1e-9:
            return
        n = (nx / ln, ny / ln, nz / ln)
        col = hex_to_linear_rgb(color_hex)
        base = len(self.positions)
        self.positions.extend((g0, g1, g2))
        self.normals.extend((n, n, n))
        self.colors.extend((col, col, col))
        self.indices.extend((base, base + 1, base + 2))

    def add_quad(self, p0: tuple[float, float, float], p1: tuple[float, float, float],
                 p2: tuple[float, float, float], p3: tuple[float, float, float], color_hex: str) -> None:
        """輸入四頂點須為面對外部時之逆時針（CCW）順序。"""
        self.add_tri(p0, p1, p2, color_hex)
        self.add_tri(p0, p2, p3, color_hex)

    def add_box(self, cx: float, cy: float, z0: float, sx: float, sy: float, z1: float,
                color_hex: str, top_color: str | None = None, yaw_rad: float = 0.0) -> None:
        hx, hy = sx / 2.0, sy / 2.0
        ca, sa = math.cos(yaw_rad), math.sin(yaw_rad)

        def pt(lx: float, ly: float, z: float) -> tuple[float, float, float]:
            return (cx + lx * ca - ly * sa, cy + lx * sa + ly * ca, z)

        b0 = pt(-hx, -hy, z0)
        b1 = pt(hx, -hy, z0)
        b2 = pt(hx, hy, z0)
        b3 = pt(-hx, hy, z0)
        t0 = pt(-hx, -hy, z1)
        t1 = pt(hx, -hy, z1)
        t2 = pt(hx, hy, z1)
        t3 = pt(-hx, hy, z1)

        tc = top_color or color_hex
        self.add_quad(t0, t1, t2, t3, tc)      # +z 頂面
        self.add_quad(b0, b3, b2, b1, color_hex)  # -z 底面
        self.add_quad(b0, b1, t1, t0, color_hex)  # -y 面
        self.add_quad(b1, b2, t2, t1, color_hex)  # +x 面
        self.add_quad(b2, b3, t3, t2, color_hex)  # +y 面
        self.add_quad(b3, b0, t0, t3, color_hex)  # -x 面

    def add_cylinder(self, cx: float, cy: float, z0: float, z1: float, radius: float,
                     segments: int, side_color: str, top_color: str | None = None,
                     bottom_color: str | None = None, cap_top: bool = True, cap_bottom: bool = True) -> None:
        tc = top_color or side_color
        bc = bottom_color or side_color
        angles = [2.0 * math.pi * i / segments for i in range(segments)]
        pts_b = [(cx + radius * math.cos(a), cy + radius * math.sin(a), z0) for a in angles]
        pts_t = [(cx + radius * math.cos(a), cy + radius * math.sin(a), z1) for a in angles]
        c_top = (cx, cy, z1)
        c_bot = (cx, cy, z0)
        for i in range(segments):
            j = (i + 1) % segments
            self.add_quad(pts_b[i], pts_b[j], pts_t[j], pts_t[i], side_color)
            if cap_top:
                self.add_tri(c_top, pts_t[i], pts_t[j], tc)
            if cap_bottom:
                self.add_tri(c_bot, pts_b[j], pts_b[i], bc)

    def add_hollow_ring(self, cx: float, cy: float, z0: float, z1: float,
                        r_in: float, r_out: float, segments: int,
                        color_hex: str, top_color: str | None = None,
                        start_angle: float = 0.0, end_angle: float = 2.0 * math.pi,
                        closed: bool = True) -> None:
        tc = top_color or color_hex
        n = segments
        step = (end_angle - start_angle) / n
        for i in range(n):
            a0 = start_angle + i * step
            a1 = start_angle + (i + 1) * step
            c0, s0 = math.cos(a0), math.sin(a0)
            c1, s1 = math.cos(a1), math.sin(a1)
            ob0 = (cx + r_out * c0, cy + r_out * s0, z0)
            ob1 = (cx + r_out * c1, cy + r_out * s1, z0)
            ot0 = (cx + r_out * c0, cy + r_out * s0, z1)
            ot1 = (cx + r_out * c1, cy + r_out * s1, z1)
            ib0 = (cx + r_in * c0, cy + r_in * s0, z0)
            ib1 = (cx + r_in * c1, cy + r_in * s1, z0)
            it0 = (cx + r_in * c0, cy + r_in * s0, z1)
            it1 = (cx + r_in * c1, cy + r_in * s1, z1)
            self.add_quad(ob0, ob1, ot1, ot0, color_hex)   # 外壁
            self.add_quad(ib1, ib0, it0, it1, color_hex)   # 內壁
            self.add_quad(it0, ot0, ot1, it1, tc)          # 頂面
            self.add_quad(ib1, ob1, ob0, ib0, color_hex)   # 底面
        if not closed:
            # 封閉兩端面（G-4：起點端法線朝 -θ、終點端法線朝 +θ，外向 CCW）
            for a, flip in ((start_angle, False), (end_angle, True)):
                ca, sa = math.cos(a), math.sin(a)
                ib = (cx + r_in * ca, cy + r_in * sa, z0)
                ob = (cx + r_out * ca, cy + r_out * sa, z0)
                ot = (cx + r_out * ca, cy + r_out * sa, z1)
                it = (cx + r_in * ca, cy + r_in * sa, z1)
                if flip:
                    self.add_quad(ob, ib, it, ot, color_hex)
                else:
                    self.add_quad(ib, ob, ot, it, color_hex)

    def add_beam(self, p0: tuple[float, float, float], p1: tuple[float, float, float],
                 width: float, thickness: float, color_hex: str, top_color: str | None = None) -> None:
        """建構從 p0 到 p1 的 3D 矩形鋼樑／坡道板（保留起訖端水平寬度與坡度）。"""
        dx, dy, dz = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
        horiz = math.hypot(dx, dy)
        if horiz < 1e-6:
            return
        nx, ny = -dy / horiz * (width / 2.0), dx / horiz * (width / 2.0)
        t0l = (p0[0] + nx, p0[1] + ny, p0[2])
        t0r = (p0[0] - nx, p0[1] - ny, p0[2])
        t1l = (p1[0] + nx, p1[1] + ny, p1[2])
        t1r = (p1[0] - nx, p1[1] - ny, p1[2])
        b0l = (t0l[0], t0l[1], t0l[2] - thickness)
        b0r = (t0r[0], t0r[1], t0r[2] - thickness)
        b1l = (t1l[0], t1l[1], t1l[2] - thickness)
        b1r = (t1r[0], t1r[1], t1r[2] - thickness)
        tc = top_color or color_hex
        self.add_quad(t0r, t1r, t1l, t0l, tc)          # 頂面 (+z)
        self.add_quad(b0l, b1l, b1r, b0r, color_hex)   # 底面 (-z)
        self.add_quad(b0r, b1r, t1r, t0r, color_hex)   # 右側面
        self.add_quad(b1l, b0l, t0l, t1l, color_hex)   # 左側面
        self.add_quad(b0l, b0r, t0r, t0l, color_hex)   # 起端
        self.add_quad(b1r, b1l, t1l, t1r, color_hex)   # 終端


# ───────────────────────── 10 個語意節點幾何產生 ─────────────────────────
def build_scene_meshes(cfg: dict[str, Any]) -> list[MeshBuilder]:
    dims = cfg["dims"]
    zones = cfg["zones"]
    routes = cfg["routes"]

    R = float(dims["radius_m"])
    slab_bot = float(dims["slab_bottom_z_m"])
    ceil_z = float(dims["ceiling_z_m"])
    f81_r = float(dims["floor_81_radius_m"])
    f81_bot = float(dims["floor_81_truss_bottom_z_m"])

    # 1. slab_and_rim（128 邊形主圓盤＋外緣防風護欄環）
    m_slab = MeshBuilder("slab_and_rim")
    m_slab.add_cylinder(0.0, 0.0, slab_bot, 0.0, R, DISC_SEGMENTS,
                        side_color="#343c47", top_color="#5a6675", bottom_color="#282f38")
    # 外緣 1.1 m 防風護欄（南側 -pi/2 留出 6 m 懸橋缺口）
    gap_half = math.asin(4.0 / R)
    m_slab.add_hollow_ring(0.0, 0.0, 0.0, 1.3, R - 1.2, R, DISC_SEGMENTS,
                           color_hex="#465260", top_color="#7b8896",
                           start_angle=-math.pi / 2.0 + gap_half,
                           end_angle=1.5 * math.pi - gap_half, closed=False)
    # 圓盤底板同心裝飾鋼環（微凸 0.15 m 讓灰盒底板具鋼鐵尺度感）
    for ring_r in (350.0, 700.0, 995.0):
        m_slab.add_hollow_ring(0.0, 0.0, 0.0, 0.15, ring_r - 1.5, ring_r + 1.5, 64,
                               color_hex="#475361", top_color="#677585")

    # 2. central_pillars_and_f81_truss（中央三柱＋半徑 1000 m 第 81 層外露桁架）
    m_f81 = MeshBuilder("central_pillars_and_f81_truss")
    for k in range(3):
        ang = math.pi / 2.0 + k * (2.0 * math.pi / 3.0)
        px, py = 55.0 * math.cos(ang), 55.0 * math.sin(ang)
        m_f81.add_cylinder(px, py, slab_bot, ceil_z, 16.0, 20, "#3e4a59", "#5c6a7a")
        # 柱間水平鋼連桿（每 60 m 一層）
        ang2 = math.pi / 2.0 + ((k + 1) % 3) * (2.0 * math.pi / 3.0)
        qx, qy = 55.0 * math.cos(ang2), 55.0 * math.sin(ang2)
        for bz in (60.0, 120.0, 180.0, 240.0):
            m_f81.add_beam((px, py, bz), (qx, qy, bz), 5.0, 4.0, "#4c5968", "#677688")
    # 第 81 層外露桁架環（R = 1000 m，保留外圈 1000–1050 m 直視星空）
    m_f81.add_hollow_ring(0.0, 0.0, f81_bot, ceil_z, f81_r - 22.0, f81_r, 96, "#394452", "#556475")
    m_f81.add_hollow_ring(0.0, 0.0, f81_bot + 4.0, ceil_z - 2.0, 560.0, 580.0, 64, "#404d5c", "#5c6c7d")
    for i in range(12):
        ang = i * (2.0 * math.pi / 12.0)
        x0, y0 = 60.0 * math.cos(ang), 60.0 * math.sin(ang)
        x1, y1 = (f81_r - 12.0) * math.cos(ang), (f81_r - 12.0) * math.sin(ang)
        m_f81.add_beam((x0, y0, ceil_z - 2.0), (x1, y1, ceil_z - 2.0), 10.0, 14.0, "#435060", "#627182")

    # 3. helios_outpost（主城赫利奧斯破雲站）
    m_town = MeshBuilder("helios_outpost")
    ho = zones["helios-outpost"]
    hx, hy = float(ho["center"]["x"]), float(ho["center"]["y"])
    hr = float(ho["radius_m"])
    hz = float(ho["floor_z"])
    # 主城微凸鋼石基座（+0.4 m）與防風外牆環
    m_town.add_cylinder(hx, hy, hz, hz + 0.4, hr, 48, "#6a6e75", "#7a7d82")
    m_town.add_hollow_ring(hx, hy, hz + 0.4, hz + 9.0, hr - 5.0, hr, 48, "#556272", "#707e8f",
                           start_angle=-math.pi / 2.0 + 0.12, end_angle=1.5 * math.pi - 0.12, closed=False)
    # 防風穹頂鋼骨肋條（8 條拱肋）
    for i in range(8):
        ang = i * (math.pi / 4.0)
        pts = []
        for s in range(9):
            t = s / 8.0
            rad = hr * (1.0 - t)
            arch_z = hz + 9.0 + 33.0 * math.sin(t * math.pi / 2.0)
            pts.append((hx + rad * math.cos(ang), hy + rad * math.sin(ang), arch_z))
        for s in range(len(pts) - 1):
            m_town.add_beam(pts[s], pts[s + 1], 4.0, 3.0, "#505d6d", "#6f7d8e")
    # 轉移門廣場拱門 (0, -1040)
    m_town.add_box(-7.5, -1036.0, 0.4, 2.5, 2.5, 13.0, "#8392a3")
    m_town.add_box(7.5, -1036.0, 0.4, 2.5, 2.5, 13.0, "#8392a3")
    m_town.add_box(0.0, -1036.0, 12.0, 18.0, 3.0, 15.0, "#97a6b8")
    # 餘燼亭（40, -840）與鍛造坊（-35, -530）維持既有錨點（D-7 #1）
    m_town.add_cylinder(40.0, -840.0, 0.4, 11.0, 22.0, 20, "#6c6864", "#8a7f74")
    m_town.add_cylinder(40.0, -840.0, 11.0, 13.5, 23.2, 20, "#5c4a3e", "#785e4c")  # 餘燼亭屋頂簷蓋
    m_town.add_cylinder(40.0, -840.0, 13.5, 20.0, 3.0, 12, "#464342", "#595553")  # 暖爐主煙囪
    m_town.add_box(-35.0, -530.0, 0.4, 34.0, 24.0, 10.0, "#5c6066", "#737880")
    m_town.add_box(-35.0, -530.0, 10.0, 35.6, 22.0, 12.2, "#4a4e54", "#626870")  # 鍛造坊雙坡屋頂
    m_town.add_cylinder(-44.0, -524.0, 10.0, 17.5, 1.8, 10, "#464342", "#595553")  # 加壓鍛爐煙囪
    m_town.add_box(-35.0, -542.2, 3.0, 18.0, 0.4, 6.0, "#2b3744")  # 鍛造坊窗帶
    # v0.3：主城內部 16 m 防風十字大道、轉移門廣場（y=-1040..-995）與 town_layout 街區建築
    tl = ho.get("town_layout")
    if isinstance(tl, dict):
        gp = tl["gate_plaza"]
        m_town.add_box(float(gp["center"]["x"]), float(gp["center"]["y"]), 0.4,
                       float(gp["size_m"]["x"]), float(gp["size_m"]["y"]), 0.65, "#6b7685", "#8c99a8")
        av_w = float(tl["avenue_width_m"])
        m_town.add_box(hx, hy, 0.4, av_w, hr * 1.88, 0.58, "#586370", "#768494")
        m_town.add_box(hx, hy, 0.4, hr * 1.88, av_w, 0.58, "#586370", "#768494")
        for blk in tl["blocks"]:
            bc = blk["center"]
            bh = float(blk["height_m"])
            if "radius_m" in blk:
                # 測風觀測塔（修的據點）
                m_town.add_cylinder(float(bc["x"]), float(bc["y"]), 0.4, 0.4 + bh,
                                    float(blk["radius_m"]), 16, "#5d6a78", "#8b9bad")
                m_town.add_cylinder(float(bc["x"]), float(bc["y"]), 0.4 + bh, 0.4 + bh + 4.5,
                                    2.2, 12, "#8f7138", "#b89348")  # 塔頂風向球
                m_town.add_box(float(bc["x"]), float(bc["y"]), 0.4 + bh + 3.0, 14.0, 0.8, 0.4 + bh + 3.8, "#b89348")
                m_town.add_box(float(bc["x"]), float(bc["y"]), 0.4 + bh + 3.0, 0.8, 14.0, 0.4 + bh + 3.8, "#b89348")
            else:
                bx_c, by_c = float(bc["x"]), float(bc["y"])
                bsx, bsy = float(blk["size_m"]["x"]), float(blk["size_m"]["y"])
                m_town.add_box(bx_c, by_c, 0.4, bsx, bsy, 0.4 + bh, "#666d75", "#7f868f")
                # T-27：主城建築屋頂、窗帶與煙囪外觀
                m_town.add_box(bx_c, by_c, 0.4 + bh, bsx + 1.4, bsy * 0.84, 0.4 + bh + 2.0, "#4c545e", "#636d7a")
                m_town.add_box(bx_c, by_c + bsy / 2.0 + 0.15, 3.0, bsx * 0.65, 0.3, min(0.4 + bh - 1.5, 6.2), "#273442")
                m_town.add_box(bx_c, by_c - bsy / 2.0 - 0.15, 3.0, bsx * 0.65, 0.3, min(0.4 + bh - 1.5, 6.2), "#273442")
                if blk["id"] in ("inn-cloudperch", "shop-sw-2"):
                    m_town.add_cylinder(bx_c - bsx * 0.28, by_c, 0.4 + bh + 1.5, 0.4 + bh + 5.8, 1.3, 8, "#464342", "#595553")
                if blk["id"] == "caravan-dock":
                    # 商隊碼頭雙軌吊臂
                    m_town.add_box(bx_c + 28.0, by_c - 12.0, 0.4, 4.0, 4.0, 22.0, "#4c5968")
                    m_town.add_beam((bx_c + 28.0, by_c - 12.0, 21.0),
                                    (bx_c + 50.0, by_c + 10.0, 23.0), 2.5, 2.0, "#8f7138")

    # 4. starvault_catwalk_and_blindspot（180 m 外懸懸橋＋尾端護欄＋橋下盲區＋15 m 爬梯）
    m_cat = MeshBuilder("starvault_catwalk_and_blindspot")
    sc = zones["starvault-catwalk"]
    y_start = float(sc["start"]["y"])
    y_end = float(sc["end"]["y"])
    cw = float(sc["width_m"])
    cz = float(sc["start"]["floor_z"]) + 0.15  # G-6：抬高 0.15 m 避免與 y=-1040..-1050 底板 z-fighting
    # 橋面（直接由 y=-1040 延伸至 y=-1220）
    m_cat.add_box(0.0, (y_start + y_end) / 2.0, cz - 1.2, cw, abs(y_end - y_start), cz, "#6a7684", "#8694a3")
    # 左右防風護欄＋尾端 1.1 m 護欄（G-5）
    for sx in (-cw / 2.0 + 0.25, cw / 2.0 - 0.25):
        m_cat.add_box(sx, (y_start + y_end) / 2.0, cz, 0.4, abs(y_end - y_start), cz + 1.1, "#55616e")
    m_cat.add_box(0.0, y_end + 0.25, cz, cw, 0.4, cz + 1.1, "#55616e", "#778596")
    # 雙側斜拉主塔 (y = -1042) 與斜拉鋼索
    for sx in (-4.5, 4.5):
        m_cat.add_box(sx, y_start - 2.0, cz - 15.0, 2.2, 2.2, cz + 38.0, "#4c5968")
        for target_y in (y_start - 60.0, y_start - 120.0, y_end + 8.0):
            m_cat.add_beam((sx, y_start - 2.0, cz + 36.0), (sx * 0.68, target_y, cz + 0.4), 0.5, 0.5, "#98a6b5")
    # 橋端青銅名板柱
    m_cat.add_box(0.0, y_end + 2.0, cz, 2.6, 0.8, cz + 2.2, "#9c7a4c", "#ba945e")
    # 橋下外殼鉚釘盲區（V-2：中空房間，地板 z=-15、頂板 z=-9 厚 0.5 m、北東西三面牆、南面 6 m 開口）
    bl = zones["hull-rivet-blindspot"]
    bl_x, bl_y = float(bl["center"]["x"]), float(bl["center"]["y"])
    bl_sx, bl_sy = float(bl["size_m"]["x"]), float(bl["size_m"]["y"])
    bl_z0, bl_z1 = float(bl["floor_z"]), float(bl["top_z"])
    open_w = float(bl["south_opening_width_m"])
    wt = 0.6
    # 地板（可行走面 z = bl_z0 = -15.0）與頂板（厚 0.5 m，底面 -9.5、頂面 -9.0）
    m_cat.add_box(bl_x, bl_y, bl_z0 - 0.6, bl_sx, bl_sy, bl_z0, "#45505e", "#6a7888")
    m_cat.add_box(bl_x, bl_y, bl_z1 - 0.5, bl_sx, bl_sy, bl_z1, "#45505e", "#5b6878")
    # 北、東、西三面實牆
    wall_top = bl_z1 - 0.5
    m_cat.add_box(bl_x, bl_y + bl_sy / 2.0 - wt / 2.0, bl_z0, bl_sx, wt, wall_top, "#4c5868")
    m_cat.add_box(bl_x - bl_sx / 2.0 + wt / 2.0, bl_y, bl_z0, wt, bl_sy, wall_top, "#4c5868")
    m_cat.add_box(bl_x + bl_sx / 2.0 - wt / 2.0, bl_y, bl_z0, wt, bl_sy, wall_top, "#4c5868")
    # 南面兩側半牆（中央留 open_w = 6 m 背風開口俯瞰雲海）
    side_w = (bl_sx - open_w) / 2.0
    south_y = bl_y - bl_sy / 2.0 + wt / 2.0
    m_cat.add_box(bl_x - open_w / 2.0 - side_w / 2.0, south_y, bl_z0, side_w, wt, wall_top, "#4c5868")
    m_cat.add_box(bl_x + open_w / 2.0 + side_w / 2.0, south_y, bl_z0, side_w, wt, wall_top, "#4c5868")
    # 室內北牆上的「鋼鐵結構應力座標表」金屬銘板
    m_cat.add_box(bl_x, bl_y + bl_sy / 2.0 - wt - 0.15, bl_z0 + 1.0, 4.2, 0.2, bl_z0 + 3.0, "#8f7138", "#b89348")
    # 15 m 維修爬梯（X-2：直接讀取 map.yaml 盲區 ladder 座標）
    lad_x, lad_y = float(bl["ladder"]["x"]), float(bl["ladder"]["y"])
    m_cat.add_box(lad_x, lad_y - 0.35, bl_z0, 0.2, 0.2, cz + 0.8, "#8c9aa8")
    m_cat.add_box(lad_x, lad_y + 0.35, bl_z0, 0.2, 0.2, cz + 0.8, "#8c9aa8")
    for rung_z in range(int(bl_z0) + 1, int(cz) + 1, 2):
        m_cat.add_box(lad_x, lad_y, float(rung_z), 0.15, 0.8, float(rung_z) + 0.15, "#a3b1bf")

    # 5. outer_truss_walkway（R=1035 m 圓弧高架棧道＋3 座防風鋼艙）
    m_walk = MeshBuilder("outer_truss_walkway")
    ow = zones["outer-truss-walkway"]
    ar = float(ow["arc_radius_m"])
    alen = float(ow["arc_length_m"])
    aw = float(ow["width_m"])
    az = float(ow["floor_z"])
    half_ang = (alen / 2.0) / ar
    m_walk.add_hollow_ring(0.0, 0.0, az - 1.5, az, ar - aw / 2.0, ar + aw / 2.0, 48,
                           color_hex="#4e5968", top_color="#6e7c8c",
                           start_angle=-half_ang, end_angle=half_ang, closed=False)
    # 棧道外側 0.22 m 踢腳護緣（上方由 viewer InstancedMesh 繪製開放式欄杆柱與扶手鋼索）與底部鋼柱支撐
    m_walk.add_hollow_ring(0.0, 0.0, az, az + 0.22, ar + aw / 2.0 - 0.5, ar + aw / 2.0, 48,
                           color_hex="#3f4a57", start_angle=-half_ang, end_angle=half_ang, closed=False)
    for k in range(13):
        ang = -half_ang + (2.0 * half_ang) * (k / 12.0)
        sx, sy = ar * math.cos(ang), ar * math.sin(ang)
        m_walk.add_cylinder(sx, sy, 0.0, az - 1.5, 1.8, 8, "#3a4450")

    # 6. brazier_glow_*（G-9：拆為 4 個獨立節點，讓 viewer 直接讀 GLB bounding box 放燈光，不寫死座標）
    glow_meshes: list[MeshBuilder] = []
    m_glow_town = MeshBuilder("brazier_glow_town")
    m_glow_town.add_cylinder(40.0, -840.0, 1.2, 4.2, 2.2, 12, "#ff7a29", "#ffae42")
    glow_meshes.append(m_glow_town)
    for idx_b, b in enumerate(ow["brazier_stations"], start=1):
        bx, by, bz = float(b["pos"]["x"]), float(b["pos"]["y"]), float(b["pos"]["floor_z"])
        ang = math.atan2(by, bx)
        m_walk.add_box(bx, by, bz, 8.0, 10.0, bz + 4.5, "#556272", "#707e8f", yaw_rad=ang)
        # T-27：三座鑄鐵暖爐底座、爐膛外罩與防風煙囪
        m_walk.add_cylinder(bx, by, bz, bz + 1.2, 2.5, 12, "#3d3f42", "#525559")
        m_walk.add_cylinder(bx, by, bz + 3.0, bz + 3.8, 2.6, 12, "#4a4d52", "#656970")
        m_walk.add_cylinder(bx, by, bz + 3.8, bz + 5.2, 0.6, 8, "#383a3d")
        mg = MeshBuilder(f"brazier_glow_{idx_b}")
        mg.add_cylinder(bx, by, bz + 1.2, bz + 3.2, 1.6, 12, "#ff7a29", "#ffb84d")
        glow_meshes.append(mg)

    # 7. froststeel_cistern（G-1：高出底板 z=0 之上，三階薄冰面 0.6/1.6/2.6 m，東側留入口接坡道）
    m_cis = MeshBuilder("froststeel_cistern")
    fc = zones["froststeel-cistern"]
    fx, fy = float(fc["center"]["x"]), float(fc["center"]["y"])
    fsx, fsy = float(fc["size_m"]["x"]), float(fc["size_m"]["y"])
    fz0, fz1 = float(fc["floor_z"]), float(fc["top_z"])
    wall_t = 8.0
    m_cis.add_box(fx, fy - fsy / 2.0, 0.0, fsx, wall_t, fz1, "#526070", "#6e7f91")
    m_cis.add_box(fx, fy + fsy / 2.0, 0.0, fsx, wall_t, fz1, "#526070", "#6e7f91")
    m_cis.add_box(fx - fsx / 2.0, fy, 0.0, wall_t, fsy, fz1, "#526070", "#6e7f91")
    # 東牆中央留 12 m 入口銜接 route-pillars-to-cistern 坡道
    east_x = fx + fsx / 2.0
    half_seg = (fsy - 12.0) / 2.0
    m_cis.add_box(east_x, fy - 6.0 - half_seg / 2.0, 0.0, wall_t, half_seg, fz1, "#526070", "#6e7f91")
    m_cis.add_box(east_x, fy + 6.0 + half_seg / 2.0, 0.0, wall_t, half_seg, fz1, "#526070", "#6e7f91")
    # 三階高出底板的薄冰水面（0.6 m → 1.6 m → 2.6 m，清晰可見且可步行貼地）
    m_cis.add_box(fx, fy, 0.0, fsx - wall_t * 2, fsy - wall_t * 2, fz0, "#8eb8d1", "#b8dcf0")
    m_cis.add_box(fx, fy, fz0, fsx * 0.65, fsy * 0.65, fz0 + 1.0, "#9bc4dc", "#c7e6f7")
    m_cis.add_box(fx, fy, fz0 + 1.0, fsx * 0.32, fsy * 0.32, fz0 + 2.0, "#a8d0e6", "#d8f0fc")

    # 8. f079_service_shaft（西南緣維修通風井）
    m_shaft = MeshBuilder("f079_service_shaft")
    sh = zones["f079-service-shaft"]
    shx, shy = float(sh["center"]["x"]), float(sh["center"]["y"])
    shr = float(sh["radius_m"])
    m_shaft.add_cylinder(shx, shy, 0.0, float(sh["top_z"]), shr, 24, "#4a484c", "#666368")
    m_shaft.add_hollow_ring(shx, shy, float(sh["top_z"]), float(sh["top_z"]) + 1.2,
                            shr - 1.5, shr, 24, "#5c595e")

    # 9. gearwork_core_and_boss_arena（北側迷宮圓筒＋螺旋坡道＋Boss 1/2/3＋滑道＋通往 F81 樓梯井）
    m_gw = MeshBuilder("gearwork_core_and_boss_arena")
    gw = zones["gearwork-wind-tunnel-core"]
    gx, gy = float(gw["center"]["x"]), float(gw["center"]["y"])
    gr = float(gw["radius_m"])
    g_top = float(gw["top_z"])
    # 迷宮外圓筒（中空，保留內部中庭空間）
    m_gw.add_hollow_ring(gx, gy, 0.0, g_top, gr - 12.0, gr, 48, "#454f5e", "#5e6b7d")
    # 四向黃銅配重風閘（G-3：內縮至圓筒壁內 R = gr - 10 m，絕不凸出與外壁螺旋坡道穿插）
    for ang in (0.0, math.pi / 2.0, math.pi, 1.5 * math.pi):
        bx = gx + (gr - 10.0) * math.cos(ang)
        by = gy + (gr - 10.0) * math.sin(ang)
        m_gw.add_box(bx, by, 8.0, 14.0, 24.0, g_top - 6.0, "#8f7138", "#b89348", yaw_rad=ang)
    # T-27：齒輪風道外殼上的黃銅散熱導風葉片（避開四向風閘與外壁螺旋坡道）
    for k in range(16):
        if k % 4 == 0:
            continue
        ang = k * (math.pi / 8.0)
        fx_v = gx + (gr - 1.2) * math.cos(ang)
        fy_v = gy + (gr - 1.2) * math.sin(ang)
        m_gw.add_box(fx_v, fy_v, 14.0, 6.0, 1.6, g_top - 8.0, "#8f7138", "#b89348", yaw_rad=ang + 0.32)
    # v0.3：迷宮內部 L1-L3 結構（L1 承重柱/外廊、L2 十字格柵橋＋黃銅葉輪、L3 環廊＋手動配重拉桿）
    m_gw.add_hollow_ring(gx, gy, 0.0, 0.8, 115.0, 125.0, 36, "#4c5868", "#6f7d8e")
    for k in range(4):
        ang = math.pi / 4.0 + k * (math.pi / 2.0)
        m_gw.add_cylinder(gx + 85.0 * math.cos(ang), gy + 85.0 * math.sin(ang), 0.0, 36.0, 7.0, 12, "#3f4b5a")
    # L2 (z=12 m)：十字鋼格柵橋（寬 8 m）跨越中央 18 m 黃銅葉輪井（AC-7：葉輪低於橋面、整備室偏離東西橋面）
    m_gw.add_box(gx, gy, 11.2, 230.0, 8.0, 12.0, "#5c6978", "#7d8b9c")
    m_gw.add_box(gx, gy, 11.2, 8.0, 230.0, 12.0, "#5c6978", "#7d8b9c")
    m_gw.add_cylinder(gx, gy, 7.0, 11.0, 9.0, 16, "#8f7138", "#b89348")  # 中央葉輪 hub（低於 z=12 m 橋面）
    m_gw.add_box(gx - 72.0, gy + 24.0, 12.0, 28.0, 20.0, 18.0, "#4f5c6b", "#6c7a8c")
    m_gw.add_box(gx + 72.0, gy + 24.0, 12.0, 28.0, 20.0, 18.0, "#4f5c6b", "#6c7a8c")
    # L3 (z=24 m)：環形內廊（寬 8 m）＋四座手動配重拉桿柱
    m_gw.add_hollow_ring(gx, gy, 23.0, 24.0, 92.0, 100.0, 36, "#505d6e", "#748394")
    for k in range(4):
        ang = math.pi / 4.0 + k * (math.pi / 2.0)
        lx, ly = gx + 96.0 * math.cos(ang), gy + 96.0 * math.sin(ang)
        m_gw.add_box(lx, ly, 24.0, 2.2, 2.2, 28.5, "#b89348", "#d9b462")
    # 外壁可步行螺旋坡道（B-4 / G-7 / N-1：依 map.yaml turns 盤旋而上，連結 z=0 與 z=68 m）
    sr = gw["exterior_spiral_ramp"]
    sr_z0, sr_z1 = float(sr["start_z"]), float(sr["end_z"])
    sr_w = float(sr["width_m"])
    sr_turns = float(sr["turns"])
    sr_steps = 72
    sr_rad = gr + sr_w / 2.0 + 0.5
    prev_pt = None
    for i in range(sr_steps + 1):
        t = i / sr_steps
        ang = -math.pi / 2.0 + t * sr_turns * 2.0 * math.pi
        pt = (gx + sr_rad * math.cos(ang), gy + sr_rad * math.sin(ang), sr_z0 + t * (sr_z1 - sr_z0))
        if prev_pt is not None:
            m_gw.add_beam(prev_pt, pt, sr_w, 1.2, "#5c6978", "#7e8d9e")
        prev_pt = pt
    # 螺旋坡道頂端接回 Boss 外甲板之水平連橋（頂面齊平 g_top=68 m）
    b1 = gw["boss_arena_phase1"]
    b1_r = float(b1["diameter_m"]) / 2.0
    b1_z = float(b1["floor_z"])
    hatch_r = float(b1["hatch_diameter_m"]) / 2.0
    top_ang = -math.pi / 2.0 + sr_turns * 2.0 * math.pi
    p_ramp_top = (gx + sr_rad * math.cos(top_ang), gy + sr_rad * math.sin(top_ang), g_top - 0.75)
    p_arena_edge = (gx + (b1_r - 2.0) * math.cos(top_ang), gy + (b1_r - 2.0) * math.sin(top_ang), g_top - 0.75)
    m_gw.add_beam(p_ramp_top, p_arena_edge, 8.0, 1.5, "#677688", "#8897a8")

    # Boss Phase 1 破雲外甲板（Ø96 m, z=68 m）＋ Ø24 m 中央檢修圓蓋＋5 m 外傾維修鋼網（北側開缺口）
    m_gw.add_hollow_ring(gx, gy, b1_z - 2.0, b1_z, hatch_r, b1_r, 8, "#566373", "#7d8b9c")
    m_gw.add_cylinder(gx, gy, b1_z - 0.8, b1_z, hatch_r, 12, "#9c7a3c", "#c49c4f")  # 中央黃銅檢修圓蓋
    for bx_off in (-22.0, 22.0):
        m_gw.add_cylinder(gx + bx_off, gy, b1_z, b1_z + 2.2, 1.5, 10, "#464342", "#c4682b")  # 甲板雙暖爐
    m_gw.add_hollow_ring(
        gx, gy, b1_z - 2.5, b1_z - 1.5, b1_r, b1_r + 5.0, 8, "#3c4652", "#596675",
        start_angle=math.pi / 2.0 + 0.14, end_angle=2.5 * math.pi - 0.14, closed=False,
    )  # 5 m 維修鋼網（北側開缺口避開樓梯井）
    # Boss Phase 1 → 2 檢修斜坡滑道（6 m 導流頸 z=68 → 62 → 36 m）
    b2 = gw["boss_arena_phase2_3"]
    b2_r = float(b2["diameter_m"]) / 2.0
    b2_z0 = float(b2["floor_z"])
    b2_z1 = float(b2["top_z"])
    m_gw.add_beam((gx, gy - 2.0, b1_z - 0.5), (gx, gy + 16.0, b2_z1), 8.0, 1.2, "#756547", "#9e895f")
    m_gw.add_beam((gx, gy + 16.0, b2_z1), (gx, gy - 14.0, b2_z0), 8.0, 1.2, "#756547", "#9e895f")
    # Boss Phase 2–3 齒輪風道圓筒中樞（Ø84 m, floor_z=36..top_z=62 m）
    m_gw.add_cylinder(gx, gy, b2_z0 - 2.0, b2_z0, b2_r, 24, "#3b4450", "#5b6878")
    m_gw.add_hollow_ring(gx, gy, b2_z0, b2_z1, b2_r - 2.0, b2_r, 24, "#4b5563", "#b89348")
    # 通往第 81 層之樓梯井（S-7：(0, 740), z=68 → 260 m）與 4 m 寬連接鋼橋
    st = gw["floor_81_stairwell"]
    stx, sty = float(st["center"]["x"]), float(st["center"]["y"])
    st_r = float(st["radius_m"])
    st_z0, st_z1 = float(st["floor_z"]), float(st["top_z"])
    m_gw.add_cylinder(stx, sty, st_z0, st_z1, st_r, 16, "#4f5e70", "#7b8c9e")
    m_gw.add_beam((gx, gy + b1_r - 1.5, b1_z), (stx, sty - st_r + 1.0, b1_z), 4.0, 1.2, "#677688", "#8897a8")

    # 10. connecting_routes（依 map.yaml waypoints 折線自動建構通道）
    m_routes = MeshBuilder("connecting_routes")
    print("=== Route Lengths (computed from map.yaml waypoints) ===")
    for r in routes:
        wps = r["waypoints"]
        rw = float(r["width_m"])
        total_len = 0.0
        for i in range(len(wps) - 1):
            p0 = (float(wps[i][0]), float(wps[i][1]), float(wps[i][2]))
            p1 = (float(wps[i + 1][0]), float(wps[i + 1][1]), float(wps[i + 1][2]))
            seg_len = math.sqrt((p1[0] - p0[0]) ** 2 + (p1[1] - p0[1]) ** 2 + (p1[2] - p0[2]) ** 2)
            total_len += seg_len
            # starvault-catwalk 橋面已於 m_cat 建構，不重複疊面；其餘通道抬高 +0.15 m 避免 z-fighting（G-6）
            if r["id"] != "route-town-to-catwalk":
                p0_lifted = (p0[0], p0[1], p0[2] + 0.15)
                p1_lifted = (p1[0], p1[1], p1[2] + 0.15)
                m_routes.add_beam(p0_lifted, p1_lifted, rw, 1.4, "#586473", "#6e7b8a")
                # T-29：道路雙側黃銅反光漆導輪護緣
                dx_r, dy_r = p1[0] - p0[0], p1[1] - p0[1]
                horiz_len = math.hypot(dx_r, dy_r)
                if horiz_len > 1e-3:
                    nx_r, ny_r = -dy_r / horiz_len, dx_r / horiz_len
                    off = rw / 2.0 + 0.2
                    for sgn_c in (-1.0, 1.0):
                        c0 = (p0[0] + nx_r * off * sgn_c, p0[1] + ny_r * off * sgn_c, p0[2] + 0.32)
                        c1 = (p1[0] + nx_r * off * sgn_c, p1[1] + ny_r * off * sgn_c, p1[2] + 0.32)
                        m_routes.add_beam(c0, c1, 0.38, 0.35, "#8f773d", "#b0934c")
        print(f"  {r['id']}: {total_len:.1f} m ({len(wps)} waypoints)")

    # 11. field_districts_v03（T-8：6 大高空鋼鐵野外區灰盒量體）
    m_fields = MeshBuilder("field_districts_v03")
    # F1: 風力配重吊索場 (520, -480) 380x320 — 4 座 28 m 吊臂架＋貨櫃垛（AD-3 淡銅紅灰色調，拉開與 F6 色相）
    f1 = zones["se-rigging-yard"]
    f1x, f1y = float(f1["center"]["x"]), float(f1["center"]["y"])
    m_fields.add_box(f1x, f1y, 0.0, 380.0, 320.0, 0.35, "#826255", "#b58c7a")
    for dx, dy in [(-110, -80), (110, -80), (-110, 80), (110, 80)]:
        m_fields.add_box(f1x + dx, f1y + dy, 0.35, 10.0, 10.0, 27.5, "#4c5a69", "#69798a")
        m_fields.add_beam((f1x + dx, f1y + dy, 26.0), (f1x + dx * 0.45, f1y + dy * 0.45, 27.8), 3.0, 2.5, "#8f7138", "#b89348")
    for cx, cy, cw, cd, ch in [(-55, -20, 38, 16, 8), (50, -35, 42, 18, 9), (0, 55, 56, 20, 8), (-85, 45, 32, 16, 7)]:
        m_fields.add_box(f1x + cx, f1y + cy, 0.35, cw, cd, 0.35 + ch, "#5a534c", "#736a61")

    # F2: 斜樑星鐵露天採場 (540, 440) 360x340 — 三階露天切割鋼樑梯台 (0/+4/+8 m)（T-9 淡青板岩色調）
    f2 = zones["ne-starsteel-quarry"]
    f2x, f2y = float(f2["center"]["x"]), float(f2["center"]["y"])
    m_fields.add_box(f2x, f2y, 0.0, 360.0, 340.0, 0.5, "#506a71", "#779aa3")
    m_fields.add_box(f2x + 25.0, f2y + 20.0, 0.5, 260.0, 230.0, 4.0, "#5c7a82", "#88adb6")
    m_fields.add_box(f2x + 45.0, f2y + 35.0, 4.0, 150.0, 130.0, 8.0, "#6b8d96", "#9ac0c9")
    for bx, by, ang in [(-120, -90, 0.25), (-60, -110, -0.15), (90, -85, 0.4), (110, 95, -0.35)]:
        m_fields.add_box(f2x + bx, f2y + by, 0.5, 44.0, 9.0, 7.5, "#607082", "#7e90a3", yaw_rad=ang)

    # F3: 防風冷卻百葉林 (-560, 470) 380x320 — 陣列式 14–22 m 直立散熱百葉塔群（T-9 淡灰綠松色調）
    f3 = zones["nw-louver-forest"]
    f3x, f3y = float(f3["center"]["x"]), float(f3["center"]["y"])
    m_fields.add_box(f3x, f3y, 0.0, 380.0, 320.0, 0.35, "#4f6862", "#7ca098")
    for ix in range(-3, 4):
        for iy in range(-2, 3):
            if (ix + iy) % 2 != 0:
                continue
            tx, ty = f3x + ix * 48.0, f3y + iy * 54.0
            th = 14.0 + ((abs(ix * 3 + iy * 5)) % 4) * 2.5
            m_fields.add_box(tx, ty, 0.35, 16.0, 6.0, 0.35 + th, "#4c5c6e", "#6d8094", yaw_rad=0.22)

    # F4: 舊檢修桁架廢區 (-540, -460) 340x280 — 退役鋼拱殘段與斷柱陣（T-9 淡紫灰色調）
    f4 = zones["sw-retired-truss"]
    f4x, f4y = float(f4["center"]["x"]), float(f4["center"]["y"])
    m_fields.add_box(f4x, f4y, 0.0, 340.0, 280.0, 0.3, "#665861", "#988892")
    for dx, dy, h in [(-110, -70, 14), (-40, -40, 10), (35, -80, 16), (95, -20, 12), (-90, 55, 11), (10, 60, 18), (90, 70, 9)]:
        m_fields.add_box(f4x + dx, f4y + dy, 0.3, 12.0, 12.0, h, "#4d4b52", "#67646d")
    m_fields.add_beam((f4x - 110, f4y - 70, 13.0), (f4x - 20, f4y - 20, 9.0), 6.0, 2.0, "#5c585f")
    m_fields.add_beam((f4x + 10, f4y + 60, 17.0), (f4x + 95, f4y - 20, 11.0), 6.0, 2.0, "#5c585f")

    # F5: 主軸迎風廣場 (0, 300) 260x180 — 階梯式 48 人攻略組集合鋼台（T-9 淡銀藍色調）
    f5 = zones["north-central-spine-plaza"]
    f5x, f5y = float(f5["center"]["x"]), float(f5["center"]["y"])
    m_fields.add_box(f5x, f5y, 0.0, 260.0, 180.0, 1.0, "#687a8f", "#9eb4cc")
    m_fields.add_box(f5x, f5y + 15.0, 1.0, 170.0, 110.0, 2.0, "#7c91a8", "#b3c7dc")
    # 兩側防風擋牆
    m_fields.add_box(f5x - 122.0, f5y, 1.0, 6.0, 160.0, 9.0, "#465260", "#657485")
    m_fields.add_box(f5x + 122.0, f5y, 1.0, 6.0, 160.0, 9.0, "#465260", "#657485")

    # F6: 商隊緩衝裝卸坪 (580, 0) 360x300 — 兩座弧形防風棚架與貨物區（AD-3 淡橄欖卡其色調）
    f6 = zones["mid-east-caravan-deck"]
    f6x, f6y = float(f6["center"]["x"]), float(f6["center"]["y"])
    m_fields.add_box(f6x, f6y, 0.0, 360.0, 300.0, 0.35, "#737958", "#a6ad82")
    for sy in (-70.0, 70.0):
        m_fields.add_box(f6x - 30.0, f6y + sy, 0.35, 160.0, 48.0, 9.0, "#5c6670", "#828c96")
    ow_inner_x = float(ow["arc_radius_m"]) - float(ow["width_m"]) / 2.0 + 1.0
    m_fields.add_beam((f6x + 180.0, f6y, 0.4), (ow_inner_x, f6y, float(ow["floor_z"])), 10.0, 1.5, "#5a6675", "#7a8899")

    # T-29（S-5）：區間微地標 L-01..L-10 量體模型（座標與尺寸全讀自 map.yaml）
    for lm in cfg.get("landmarks", []):
        lid = lm["id"]
        lx, ly, lz = float(lm["pos"]["x"]), float(lm["pos"]["y"]), float(lm["pos"]["floor_z"])
        sx, sy, sz = float(lm["size_m"]["x"]), float(lm["size_m"]["y"]), float(lm["size_m"]["z"])
        if lid == "L-01":
            m_fields.add_box(lx, ly, lz, sx * 0.6, sy * 0.6, lz + sz * 0.45, "#5c534a", "#786c60")
            m_fields.add_beam((lx, ly, lz + sz * 0.4), (lx + sx * 0.45, ly + sy * 0.2, lz + sz), 2.2, 1.8, "#8f7138", "#b89348")
        elif lid == "L-07":
            m_fields.add_box(lx - sx * 0.38, ly, lz, 2.4, sy * 0.6, lz + sz, "#4c5a69", "#6a798a")
            m_fields.add_box(lx + sx * 0.38, ly, lz, 2.4, sy * 0.6, lz + sz, "#4c5a69", "#6a798a")
            m_fields.add_box(lx, ly, lz + sz - 1.8, sx, sy * 0.65, lz + sz, "#5d6c7d", "#8292a3")
        elif lid == "L-05":
            m_fields.add_box(lx, ly, lz, sx, sy, lz + 0.35, "#9ec0d9", "#c8e0f2")
            m_fields.add_box(lx, ly - sy * 0.4, lz, sx, 1.4, lz + sz, "#556475", "#768699")
            m_fields.add_box(lx, ly + sy * 0.4, lz, sx, 1.4, lz + sz, "#556475", "#768699")
        elif lid == "L-04":
            m_fields.add_box(lx, ly, lz, sx, sy, lz + sz * 0.72, "#556270", "#738294")
            m_fields.add_cylinder(lx, ly, lz + sz * 0.72, lz + sz, 1.2, 8, "#8f7138", "#b89348")
        elif lid == "L-10":
            m_fields.add_box(lx, ly, lz, sx, 0.8, lz + sz, "#526070", "#8293a6")
            m_fields.add_box(lx, ly - 1.8, lz, sx, 0.8, lz + sz * 0.65, "#526070", "#738394")
        else:
            m_fields.add_box(lx, ly, lz, sx, sy, lz + sz, "#59636e", "#7a8591")

    # T-29（S-5）：區間地表視覺分區（霜斑結冰帶、斜置防風擋板陣列、退役施工機具散落區）
    for ix, iy, isx, isy, iang in [
        (-740, 235, 140, 85, 0.25), (-855, 110, 120, 75, -0.18), (-365, 220, 110, 70, 0.12),
        (-795, -175, 130, 80, -0.22), (-360, -175, 105, 65, 0.30), (-710, -290, 115, 70, 0.15),
    ]:
        m_fields.add_box(ix, iy, 0.0, isx, isy, 0.18, "#8fb2cc", "#c4ddf0", yaw_rad=iang)
    for k in range(6):
        az = math.radians(296.0 + k * 6.5)
        bx, by = 1005.0 * math.sin(az), 1005.0 * math.cos(az)
        m_fields.add_box(bx, by, 0.0, 14.0, 1.6, 3.5, "#4c5a69", "#728294", yaw_rad=-az + 0.45)
    for by in (150.0, 210.0, 270.0, 330.0):
        m_fields.add_box(-168.0, by, 0.0, 14.0, 1.8, 3.5, "#4c5a69", "#728294", yaw_rad=0.25)
    for rx, ry, rsx, rsy, rang in [
        (-310, -405, 16, 4, 0.4), (-435, -285, 18, 5, -0.5), (-585, -635, 14, 4, 0.8),
        (255, -265, 15, 4, -0.35), (295, -365, 14, 5, 0.6),
    ]:
        m_fields.add_box(rx, ry, 0.0, rsx, rsy, 0.55, "#4f4b48", "#6b6560", yaw_rad=rang)

    return [
        m_slab, m_f81, m_town, m_cat, m_walk,
        *glow_meshes, m_cis, m_shaft, m_gw, m_routes, m_fields,
    ]


# ───────────────────────── glTF 2.0 二進位 GLB 寫出 ─────────────────────────
def write_glb(meshes: list[MeshBuilder], out_path: Path) -> tuple[int, int]:
    bin_chunks: list[bytes] = []
    buffer_views: list[dict[str, Any]] = []
    accessors: list[dict[str, Any]] = []
    gltf_meshes: list[dict[str, Any]] = []
    gltf_nodes: list[dict[str, Any]] = []

    offset = 0
    total_tris = 0

    def push_data(raw: bytes, target: int) -> int:
        nonlocal offset
        pad = (4 - (len(raw) % 4)) % 4
        bv_idx = len(buffer_views)
        buffer_views.append({
            "buffer": 0,
            "byteOffset": offset,
            "byteLength": len(raw),
            "target": target,
        })
        bin_chunks.append(raw + b"\x00" * pad)
        offset += len(raw) + pad
        return bv_idx

    for m in meshes:
        if not m.indices:
            continue
        pos_arr = np.asarray(m.positions, dtype="<f4")
        nrm_arr = np.asarray(m.normals, dtype="<f4")
        col_arr = np.asarray(m.colors, dtype="<f4")
        idx_arr = np.asarray(m.indices, dtype="<u4")

        if not (np.all(np.isfinite(pos_arr)) and np.all(np.isfinite(nrm_arr)) and np.all(np.isfinite(col_arr))):
            raise ValueError(f"節點 {m.name} 含有 NaN 或 Inf 數值")

        total_tris += len(m.indices) // 3
        bv_pos = push_data(pos_arr.tobytes(), 34962)
        bv_nrm = push_data(nrm_arr.tobytes(), 34962)
        bv_col = push_data(col_arr.tobytes(), 34962)
        bv_idx = push_data(idx_arr.tobytes(), 34963)

        acc_pos = len(accessors)
        accessors.append({
            "bufferView": bv_pos,
            "componentType": 5126,
            "count": int(pos_arr.shape[0]),
            "type": "VEC3",
            "min": [float(v) for v in pos_arr.min(axis=0)],
            "max": [float(v) for v in pos_arr.max(axis=0)],
        })
        acc_nrm = len(accessors)
        accessors.append({
            "bufferView": bv_nrm,
            "componentType": 5126,
            "count": int(nrm_arr.shape[0]),
            "type": "VEC3",
        })
        acc_col = len(accessors)
        accessors.append({
            "bufferView": bv_col,
            "componentType": 5126,
            "count": int(col_arr.shape[0]),
            "type": "VEC3",
        })
        acc_idx = len(accessors)
        accessors.append({
            "bufferView": bv_idx,
            "componentType": 5125,
            "count": int(idx_arr.shape[0]),
            "type": "SCALAR",
        })

        mesh_idx = len(gltf_meshes)
        gltf_meshes.append({
            "name": m.name,
            "primitives": [{
                "attributes": {
                    "POSITION": acc_pos,
                    "NORMAL": acc_nrm,
                    "COLOR_0": acc_col,
                },
                "indices": acc_idx,
                "material": 0,
            }],
        })
        gltf_nodes.append({"name": m.name, "mesh": mesh_idx})

    bin_blob = b"".join(bin_chunks)
    gltf = {
        "asset": {"version": "2.0", "generator": "sao-100-floors/generate_floor_080_greybox.py"},
        "scene": 0,
        "scenes": [{"name": "floor-080-cloudbreak-point", "nodes": list(range(len(gltf_nodes)))}],
        "nodes": gltf_nodes,
        "meshes": gltf_meshes,
        "materials": [{
            "name": "greybox-vertex-color",
            "pbrMetallicRoughness": {"baseColorFactor": [1.0, 1.0, 1.0, 1.0], "metallicFactor": 0.25, "roughnessFactor": 0.78},
            "doubleSided": False,
        }],
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_blob)}],
    }

    json_bytes = json.dumps(gltf, separators=(",", ":"), ensure_ascii=False).encode("utf-8")
    json_pad = (4 - (len(json_bytes) % 4)) % 4
    json_bytes += b" " * json_pad

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)
    header = struct.pack("<III", 0x46546C67, 2, total_len)
    chunk0 = struct.pack("<II", len(json_bytes), 0x4E4F534A) + json_bytes
    chunk1 = struct.pack("<II", len(bin_blob), 0x004E4942) + bin_blob

    out_path.write_bytes(header + chunk0 + chunk1)
    return total_tris, total_len


# ───────────────────────── 16-bit 高度圖與 2D 平面圖 ─────────────────────────
def write_heightmap(cfg: dict[str, Any], out_path: Path) -> None:
    dims = cfg["dims"]
    zones = cfg["zones"]
    hm_cfg = cfg["raw"]["heightmap"]
    hm_z_min = float(hm_cfg["z_min_m"])
    hm_z_max = float(hm_cfg["z_max_m"])
    R = float(dims["radius_m"])
    xs = np.linspace(-R, R, HM_N, dtype=np.float32)
    ys = np.linspace(R, -R, HM_N, dtype=np.float32)  # 列 0 = 北 (+y)
    xx, yy = np.meshgrid(xs, ys)
    rr = np.hypot(xx, yy)

    z = np.full((HM_N, HM_N), hm_z_min, dtype=np.float32)
    inside = rr <= R
    z[inside] = 0.0

    # 霜鋼蓄水堰（G-1：高出底板的三階冰面 0.6 / 1.6 / 2.6 m）
    fc = zones["froststeel-cistern"]
    fx, fy = float(fc["center"]["x"]), float(fc["center"]["y"])
    hx, hy = float(fc["size_m"]["x"]) / 2.0, float(fc["size_m"]["y"]) / 2.0
    fz0 = float(fc["floor_z"])
    z[(np.abs(xx - fx) <= hx) & (np.abs(yy - fy) <= hy)] = fz0
    z[(np.abs(xx - fx) <= hx * 0.65) & (np.abs(yy - fy) <= hy * 0.65)] = fz0 + 1.0
    z[(np.abs(xx - fx) <= hx * 0.32) & (np.abs(yy - fy) <= hy * 0.32)] = fz0 + 2.0

    # 主城微凸 +0.4 m
    ho = zones["helios-outpost"]
    ho_mask = np.hypot(xx - float(ho["center"]["x"]), yy - float(ho["center"]["y"])) <= float(ho["radius_m"])
    z[ho_mask] = 0.4

    # 外殼桁架棧道 +6 m
    ow = zones["outer-truss-walkway"]
    ar = float(ow["arc_radius_m"])
    half_ang = (float(ow["arc_length_m"]) / 2.0) / ar
    ang = np.arctan2(yy, xx)
    ow_mask = (np.abs(rr - ar) <= float(ow["width_m"]) / 2.0) & (np.abs(ang) <= half_ang)
    z[ow_mask] = float(ow["floor_z"])

    # 迷宮圓筒（G-8：僅外牆環標示結構高度 68 m，中空內部維持中樞底板 36 m 與地面 0 m）
    gw = zones["gearwork-wind-tunnel-core"]
    gx, gy, gr = float(gw["center"]["x"]), float(gw["center"]["y"]), float(gw["radius_m"])
    g_dist = np.hypot(xx - gx, yy - gy)
    z[(g_dist <= gr) & (g_dist >= gr - 12.0)] = float(gw["top_z"])
    b2 = gw["boss_arena_phase2_3"]
    z[g_dist <= float(b2["diameter_m"]) / 2.0] = float(b2["floor_z"])

    norm = np.clip((z - hm_z_min) / (hm_z_max - hm_z_min), 0.0, 1.0)
    u16 = (norm * 65535.0).round().astype(np.uint16)
    Image.fromarray(u16).save(out_path)


def write_preview_map(cfg: dict[str, Any], out_path: Path) -> None:
    dims = cfg["dims"]
    zones = cfg["zones"]
    routes = cfg["routes"]
    R = float(dims["radius_m"])
    f81_r = float(dims["floor_81_radius_m"])

    fig, ax = plt.subplots(figsize=(10, 10), dpi=150)
    fig.patch.set_facecolor("#0f1724")
    ax.set_facecolor("#0f1724")

    # 1.05 km 圓盤與 1.00 km 第 81 層投影虛線
    th = np.linspace(0, 2 * np.pi, 256)
    ax.fill(R * np.cos(th), R * np.sin(th), color="#273242", alpha=0.95, zorder=1)
    ax.plot(R * np.cos(th), R * np.sin(th), color="#9ab0c7", lw=2.0, label="Floor 80 Rim (R=1050 m)", zorder=2)
    ax.plot(f81_r * np.cos(th), f81_r * np.sin(th), color="#6a829c", lw=1.2, ls="--", label="Floor 81 Rim (R=1000 m)", zorder=2)

    # 6 大擴展野外區（v0.3 / T-9 與 3D 灰盒淡色調對齊）
    for fid, col, label in [
        ("se-rigging-yard", "#b58c7a", "F1 Rigging Yard"),
        ("ne-starsteel-quarry", "#779aa3", "F2 Starsteel Quarry"),
        ("nw-louver-forest", "#7ca098", "F3 Louver Forest"),
        ("sw-retired-truss", "#988892", "F4 Retired Truss"),
        ("north-central-spine-plaza", "#9eb4cc", "F5 Spine Plaza"),
        ("mid-east-caravan-deck", "#a6ad82", "F6 Caravan Deck"),
    ]:
        fz = zones[fid]
        fx, fy = float(fz["center"]["x"]), float(fz["center"]["y"])
        fsx, fsy = float(fz["size_m"]["x"]), float(fz["size_m"]["y"])
        ax.add_patch(plt.Rectangle((fx - fsx / 2, fy - fsy / 2), fsx, fsy,
                                   color=col, ec="#9db4cc", lw=1.0, alpha=0.72, zorder=2))
        ax.text(fx, fy, label, color="#eef5fc", ha="center", va="center", fontsize=7.5, fontweight="bold", zorder=6)

    # 區域繪製
    ho = zones["helios-outpost"]
    ax.add_patch(plt.Circle((ho["center"]["x"], ho["center"]["y"]), ho["radius_m"],
                            color="#53687e", ec="#c8d8e8", lw=1.5, alpha=0.85, zorder=3))
    ax.text(ho["center"]["x"], ho["center"]["y"], "Helios Outpost\n(Main Town)", color="#fff",
            ha="center", va="center", fontsize=9, fontweight="bold", zorder=6)

    fc = zones["froststeel-cistern"]
    ax.add_patch(plt.Rectangle((fc["center"]["x"] - fc["size_m"]["x"] / 2, fc["center"]["y"] - fc["size_m"]["y"] / 2),
                               fc["size_m"]["x"], fc["size_m"]["y"], color="#6fa3c2", ec="#d0ecfa", lw=1.2, alpha=0.8, zorder=3))
    ax.text(fc["center"]["x"], fc["center"]["y"], "Froststeel Cistern\n(Ice μ=0.12)", color="#0b1b26",
            ha="center", va="center", fontsize=8, fontweight="bold", zorder=6)

    gw = zones["gearwork-wind-tunnel-core"]
    ax.add_patch(plt.Circle((gw["center"]["x"], gw["center"]["y"]), gw["radius_m"],
                            color="#5b4d38", ec="#e0b868", lw=1.6, alpha=0.88, zorder=3))
    # N-4：補畫外壁螺旋坡道（依 map.yaml turns 與半徑）
    sr = gw["exterior_spiral_ramp"]
    sr_r = float(gw["radius_m"]) + float(sr["width_m"]) / 2.0 + 0.5
    sr_a = np.linspace(-math.pi / 2.0, -math.pi / 2.0 + float(sr["turns"]) * 2.0 * math.pi, 96)
    ax.plot(gw["center"]["x"] + sr_r * np.cos(sr_a), gw["center"]["y"] + sr_r * np.sin(sr_a),
            color="#f0c878", lw=2.4, ls="--", zorder=5, label=f"Spiral Ramp ({sr['turns']} turns)")
    ax.text(gw["center"]["x"], gw["center"]["y"], "Gearwork Core\n& Boss Deck (z=68m)", color="#fff3d6",
            ha="center", va="center", fontsize=8.5, fontweight="bold", zorder=6)

    # 中央三柱
    for k in range(3):
        ang = math.pi / 2 + k * 2 * math.pi / 3
        ax.add_patch(plt.Circle((55 * math.cos(ang), 55 * math.sin(ang)), 16, color="#8a9db0", zorder=4))
    ax.text(0, -110, "Central Pillars", color="#cbd7e3", ha="center", fontsize=8, zorder=6)

    # F079 通風井
    sh = zones["f079-service-shaft"]
    ax.add_patch(plt.Circle((sh["center"]["x"], sh["center"]["y"]), sh["radius_m"],
                            color="#6b6470", ec="#b9b0c2", lw=1.2, zorder=4))
    ax.text(sh["center"]["x"], sh["center"]["y"] - 45, "F079 Shaft", color="#d2cad9", ha="center", fontsize=7.5, zorder=6)

    # 外殼桁架棧道 R=1035 m 圓弧 + 3 暖爐
    ow = zones["outer-truss-walkway"]
    ar = float(ow["arc_radius_m"])
    half_ang = (float(ow["arc_length_m"]) / 2.0) / ar
    a_arc = np.linspace(-half_ang, half_ang, 80)
    ax.plot(ar * np.cos(a_arc), ar * np.sin(a_arc), color="#c8d6e5", lw=4.5, zorder=4, label="Outer Truss Walkway (R=1035 m)")
    for b in ow["brazier_stations"]:
        ax.scatter([b["pos"]["x"]], [b["pos"]["y"]], c="#ff8c2b", edgecolors="#fff", s=55, zorder=7)
    ax.text(920, -210, "Outer Truss\n& 3 Braziers", color="#ffd09b", ha="right", va="center", fontsize=8, zorder=6)

    # 星穹懸橋與橋下盲區（N-4）
    sc = zones["starvault-catwalk"]
    ax.plot([sc["start"]["x"], sc["end"]["x"]], [sc["start"]["y"], sc["end"]["y"]],
            color="#a3d5ff", lw=4.0, zorder=5)
    bl = zones["hull-rivet-blindspot"]
    ax.add_patch(plt.Rectangle((bl["center"]["x"] - bl["size_m"]["x"] / 2, bl["center"]["y"] - bl["size_m"]["y"] / 2),
                               bl["size_m"]["x"], bl["size_m"]["y"], color="#8fa3b8", ec="#ffffff", lw=1.0, zorder=6))
    ax.text(-30, bl["center"]["y"] - 5, "Hull Blindspot (z=-15m)", color="#c7d8e8", ha="right", va="center", fontsize=7.5, zorder=6)
    ax.text(25, -1140, "Starvault Catwalk (180m overhang)", color="#a3d5ff", ha="left", fontsize=8, zorder=6)

    # 通道折線
    for r in routes:
        if r["id"] == "route-town-to-catwalk":
            continue
        xs = [p[0] for p in r["waypoints"]]
        ys = [p[1] for p in r["waypoints"]]
        ax.plot(xs, ys, color="#9fb3c8", lw=2.2, ls="-", alpha=0.85, zorder=3)

    ax.set_xlim(-1280, 1280)
    ax.set_ylim(-1300, 1250)
    ax.set_aspect("equal")
    ax.grid(True, color="#243347", ls=":", lw=0.7)
    ax.tick_params(colors="#8ea3b8", labelsize=8)
    ax.set_xlabel("East (+X, meters)", color="#b5c7d9")
    ax.set_ylabel("North (+Y, meters)", color="#b5c7d9")
    ax.set_title("Floor 080: Cloudbreak Point — Spatial Greybox Map (Diameter 2.1 km)",
                 color="#eef5fc", fontsize=12, fontweight="bold", pad=12)
    ax.legend(loc="upper right", facecolor="#162233", edgecolor="#3b4f68", labelcolor="#dbe7f3", fontsize=8)
    fig.tight_layout()
    fig.savefig(out_path, dpi=150)
    plt.close(fig)


def main() -> int:
    DEMO_DIR.mkdir(parents=True, exist_ok=True)
    cfg = load_and_validate_map(MAP_YAML)
    meshes = build_scene_meshes(cfg)

    glb_path = DEMO_DIR / "floor-080-greybox.glb"
    hm_path = DEMO_DIR / "heightmap.png"
    prev_path = DEMO_DIR / "preview-map.png"

    tris, size_bytes = write_glb(meshes, glb_path)
    write_heightmap(cfg, hm_path)
    write_preview_map(cfg, prev_path)

    # D-4 #4：自動將來源 map.yaml / environment.yaml 原樣複製至 demo 目錄，供 Pages 獨立讀取
    for src in (MAP_YAML, ENV_YAML):
        shutil.copyfile(src, DEMO_DIR / src.name)

    print(f"GLB generated: {glb_path.relative_to(ROOT)} ({tris:,} tris, {size_bytes / 1024:.1f} KB, {len(meshes)} nodes)")
    print(f"Heightmap generated: {hm_path.relative_to(ROOT)}")
    print(f"Preview map generated: {prev_path.relative_to(ROOT)}")
    print(f"Copied YAML specs to: {DEMO_DIR.relative_to(ROOT)}/{{map.yaml, environment.yaml}}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
