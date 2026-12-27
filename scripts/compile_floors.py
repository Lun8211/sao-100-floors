#!/usr/bin/env python3
"""
Build-time Floor Spec Compiler (Zero third-party dependencies, Python 3.11+ stdlib).

Compiles canonical Markdown/YAML specs under `floors/floor-001/` and `systems/`
into a compact (~2-4 KB) runtime JSON artifact at `docs/data/floors/floor-001.json`,
while enforcing balance guardrails (e.g. Boss telegraph >= 0.8s, HP bars in act band).

Usage:
  python scripts/compile_floors.py           # Compile & write docs/data/floors/floor-001.json
  python scripts/compile_floors.py --check   # Verify guardrails & fail if JSON is missing/stale
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
FLOOR_DIR = ROOT / "floors" / "floor-001"
SYSTEMS_DIR = ROOT / "systems"
OUT_FILE = ROOT / "docs" / "data" / "floors" / "floor-001.json"


def extract_frontmatter(text: str) -> dict[str, str]:
    match = re.match(r"^---\r?\n(.*?)\r?\n---", text, re.DOTALL)
    if not match:
        return {}
    data: dict[str, str] = {}
    for line in match.group(1).splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or ":" not in stripped:
            continue
        key, val = stripped.split(":", 1)
        data[key.strip()] = val.strip().strip('"').strip("'")
    return data


def require_match(pattern: str, text: str, label: str, flags: int = 0) -> re.Match[str]:
    m = re.search(pattern, text, flags)
    if not m:
        raise ValueError(f"Failed to parse {label} with pattern {pattern!r}")
    return m


def parse_environment_yaml(path: Path) -> dict[str, Any]:
    text = path.read_text(encoding="utf-8")

    floor_num = int(require_match(r"^floor:\s*(\d+)", text, "floor", re.M).group(1))
    zone_id = require_match(r'^zone_id:\s*"([^"]+)"', text, "zone_id", re.M).group(1)
    zone_name = require_match(r'^zone_name:\s*"([^"]+)"', text, "zone_name", re.M).group(1)

    gravity = float(require_match(r"gravity_m_s2:\s*([\d.]+)", text, "gravity_m_s2").group(1))
    pressure = float(
        require_match(r"atmospheric_pressure_kpa:\s*([\d.]+)", text, "atmospheric_pressure_kpa").group(1)
    )
    air_density = float(require_match(r"air_density_kg_m3:\s*([\d.]+)", text, "air_density_kg_m3").group(1))

    day_temp = float(require_match(r"base_temp_c:\s*\r?\n\s*day:\s*([-\d.]+)", text, "day_temp").group(1))
    night_temp = float(
        require_match(r"base_temp_c:\s*\r?\n\s*day:\s*[-\d.]+\s*\r?\n\s*night:\s*([-\d.]+)", text, "night_temp").group(
            1
        )
    )
    humidity = int(require_match(r"humidity_percent:\s*(\d+)", text, "humidity_percent").group(1))
    wind_dir = require_match(r'dominant_direction:\s*"([^"]+)"', text, "wind.dominant_direction").group(1)
    wind_range_m = require_match(
        r"speed_m_s_range:\s*\[\s*([\d.]+)\s*,\s*([\d.]+)\s*\]", text, "wind.speed_m_s_range"
    )
    wind_speed_range = [float(wind_range_m.group(1)), float(wind_range_m.group(2))]

    ceiling_height = int(
        require_match(r"sky_dome_ceiling_height_m:\s*(\d+)", text, "sky_dome_ceiling_height_m").group(1)
    )
    noon_kelvin = int(require_match(r"sunlight_kelvin_noon:\s*(\d+)", text, "sunlight_kelvin_noon").group(1))
    sunset_kelvin = int(require_match(r"sunset_kelvin:\s*(\d+)", text, "sunset_kelvin").group(1))

    # Parse tactile_surfaces friction values (cobble & grass)
    cobble_friction = float(
        require_match(
            r'material:\s*"[^"]*青石板[^"]*"\s*\r?\n\s*friction:\s*([\d.]+)',
            text,
            "tactile_surfaces.cobble.friction",
        ).group(1)
    )
    grass_friction = float(
        require_match(
            r'material:\s*"[^"]*草地[^"]*"\s*\r?\n\s*friction:\s*([\d.]+)',
            text,
            "tactile_surfaces.grass.friction",
        ).group(1)
    )

    return {
        "floor": floor_num,
        "zoneId": zone_id,
        "zoneName": zone_name,
        "physics": {
            "gravity": gravity,
            "airDensity": air_density,
            "atmosphericPressureKpa": pressure,
            "friction": {
                "cobble": cobble_friction,
                "grass": grass_friction,
            },
        },
        "climate": {
            "windDirection": wind_dir,
            "windSpeedRange": wind_speed_range,
            "dayTempC": day_temp,
            "nightTempC": night_temp,
            "humidity": humidity,
        },
        "lighting": {
            "ceilingHeightM": ceiling_height,
            "noonKelvin": noon_kelvin,
            "sunsetKelvin": sunset_kelvin,
        },
    }


def parse_progression_curve(path: Path) -> dict[str, Any]:
    text = path.read_text(encoding="utf-8")

    # Act 1 (floors: [1, 10])
    act1_block = require_match(
        r"-\s*act:\s*1\b(.*?)(?=\r?\n\s*-\s*act:\s*2\b)", text, "act 1 block", re.S
    ).group(1)
    hp_bars_m = require_match(r"boss_hp_bars:\s*\[\s*(\d+)\s*,\s*(\d+)\s*\]", act1_block, "act1.boss_hp_bars")
    hp_bars_range = [int(hp_bars_m.group(1)), int(hp_bars_m.group(2))]

    telegraph_m = require_match(
        r"no_instant_kill_without_telegraph:\s*(true|false).*?>=\s*([\d.]+)\s*秒",
        text,
        "balance_guardrails.min_telegraph_sec",
    )
    min_telegraph_sec = float(telegraph_m.group(2))
    mandatory_switch = (
        require_match(r"mandatory_switch_window:\s*(true|false)", text, "mandatory_switch_window").group(1) == "true"
    )
    magic_allowed = require_match(r"^magic_allowed:\s*(true|false)", text, "magic_allowed", re.M).group(1) == "true"

    return {
        "act1BossHpBarsRange": hp_bars_range,
        "minTelegraphSec": min_telegraph_sec,
        "mandatorySwitchWindow": mandatory_switch,
        "magicAllowed": magic_allowed,
    }


def parse_core_mechanics_hp(path: Path, level: int = 4) -> dict[str, Any]:
    text = path.read_text(encoding="utf-8")
    # Parse HP_Max(Lv) = Math.round(250 + (Lv - 1) * 140 + Math.pow(Lv - 1, 1.52) * 5.8)
    m = require_match(
        r"HP_Max\(Lv\)\s*=\s*Math\.round\(\s*([\d.]+)\s*\+\s*\(Lv\s*-\s*1\)\s*\*\s*([\d.]+)\s*\+\s*Math\.pow\(\s*Lv\s*-\s*1\s*,\s*([\d.]+)\s*\)\s*\*\s*([\d.]+)\s*\)",
        text,
        "CORE_MECHANICS_SPEC HP_Max(Lv) formula",
    )
    base_hp = float(m.group(1))
    linear_per_lv = float(m.group(2))
    exp_pow = float(m.group(3))
    exp_mult = float(m.group(4))

    # JS Math.round() rounds half toward +infinity: floor(x + 0.5)
    raw_hp = base_hp + (level - 1) * linear_per_lv + ((level - 1) ** exp_pow) * exp_mult
    max_hp = int(math.floor(raw_hp + 0.5))

    return {
        "level": level,
        "maxHp": max_hp,
        "staminaMax": 100,
        "healingCrystals": 3,
        "hpFormula": f"round({int(base_hp)} + (Lv - 1) * {int(linear_per_lv)} + ((Lv - 1) ** {exp_pow}) * {exp_mult})",
        "showcaseScaling": {
            "enabledByDefault": False,
            "showcaseMaxHp": 1000,
            "note": (
                f"Canonical Lv.{level} HP from CORE_MECHANICS_SPEC.md is {max_hp}; "
                "showcaseMaxHp (1000) is an optional demo preset."
            ),
        },
    }


def parse_boss_md(path: Path, min_telegraph_sec: float, mandatory_switch: bool) -> dict[str, Any]:
    text = path.read_text(encoding="utf-8")
    fm = extract_frontmatter(text)

    boss_id = fm.get("boss_id") or "boss-floor-001"
    name_zh = fm.get("name_zh")
    name_en = fm.get("name_en")
    if not name_zh or not name_en:
        raise ValueError("boss.md frontmatter missing name_zh or name_en")

    hp_bars = int(fm["hp_bars"])
    recommended_raid_size = int(fm.get("recommended_raid_size", "42"))
    last_attack_bonus = fm.get("last_attack_bonus", "")

    diam_m = require_match(r"直徑約?\s*([\d.]+)\s*公尺", text, "boss arena diameter")
    arena_radius = round(float(diam_m.group(1)) / 2.0, 2)

    p2_m = require_match(r"Phase 2（HP\s*(\d+)%", text, "boss phase 2 threshold")
    phase2_threshold = round(int(p2_m.group(1)) / 100.0, 4)

    # Confirm weapon specs mentioned in boss.md
    if "骨斧" not in text:
        raise ValueError("boss.md Phase 1 expected bone axe ('骨斧')")
    if "野太刀" not in text or "Nodachi" not in text:
        raise ValueError("boss.md Phase 2 expected Nodachi ('野太刀')")

    hp_per_bar = 1000
    total_hp = hp_bars * hp_per_bar

    phases = [
        {
            "id": 1,
            "name": "骨斧＋圓盾形態",
            "weapon": "bone_axe",
            "telegraphSec": 0.92,
            "damage": 175,
            "moveSpeed": 4.3,
            "reach": 4.5,
            "recoverSec": 1.05,
        },
        {
            "id": 2,
            "name": "野太刀突變形態",
            "weapon": "nodachi",
            "telegraphSec": 0.82,
            "damage": 230,
            "moveSpeed": 6.2,
            "reach": 5.2,
            "recoverSec": 0.65,
        },
    ]

    return {
        "id": boss_id,
        "name": name_zh,
        "title": name_en,
        "arenaRadius": arena_radius,
        "hpBars": hp_bars,
        "totalHp": total_hp,
        "phase2Threshold": phase2_threshold,
        "recommendedRaidSize": recommended_raid_size,
        "lastAttackBonus": last_attack_bonus,
        "guardrails": {
            "minTelegraphSec": min_telegraph_sec,
            "mandatorySwitchWindow": mandatory_switch,
        },
        "phases": phases,
    }


def parse_audio_md(path: Path) -> dict[str, int]:
    text = path.read_text(encoding="utf-8")

    town_bpm = int(
        require_match(r"主城主題曲.*?(\d+)\s*BPM", text, "audio.townBpm", re.S).group(1)
    )
    plains_bpm = int(
        require_match(r"翡翠草原野外主題.*?(\d+)\s*BPM", text, "audio.plainsBpm", re.S).group(1)
    )
    labyrinth_bpm = int(
        require_match(r"迷宮探索\*{0,2}[：:]\s*(\d+)\s*BPM", text, "audio.labyrinthBpm").group(1)
    )
    boss_bpm = int(
        require_match(r"Boss Phase 1\*{0,2}[：:]\s*(\d+)\s*BPM", text, "audio.bossBpm").group(1)
    )

    return {
        "townBpm": town_bpm,
        "plainsBpm": plains_bpm,
        "labyrinthBpm": labyrinth_bpm,
        "bossBpm": boss_bpm,
    }


def parse_readme_md(path: Path) -> dict[str, Any]:
    text = path.read_text(encoding="utf-8")
    fm = extract_frontmatter(text)

    town_is_south = "正南方" in text
    labyrinth_is_north = "極北端" in text
    if not town_is_south or not labyrinth_is_north:
        raise ValueError("floor-001/README.md missing canonical south town / north labyrinth topology")

    return {
        "zoneNameEn": fm.get("name_en", "Floor 1: Town of Beginnings & Emerald Plains"),
        "diameterKm": float(fm.get("diameter_km", "10.0")),
        "recommendedLevel": fm.get("recommended_level", "1-10"),
        "compass": {
            "townZone": "south",
            "labyrinthZone": "north",
            "note": (
                "Canon Floor 1 layout (floors/floor-001/README.md): Town of Beginnings lies in the south, "
                "Emerald Plains stretch northward, and the Floor 1 Labyrinth Tower rises at the extreme north."
            ),
        },
    }


def validate_guardrails(spec: dict[str, Any], curve: dict[str, Any]) -> list[str]:
    errors: list[str] = []

    if curve["magicAllowed"]:
        errors.append("progression-curve.yaml guardrail violation: magic_allowed must be false in SAO Aincrad")

    min_t = curve["minTelegraphSec"]
    boss = spec["boss"]
    lo_bars, hi_bars = curve["act1BossHpBarsRange"]
    if not (lo_bars <= boss["hpBars"] <= hi_bars):
        errors.append(
            f"Boss hpBars={boss['hpBars']} outside Act 1 progression-curve band [{lo_bars}, {hi_bars}]"
        )

    for phase in boss["phases"]:
        t = phase["telegraphSec"]
        if t < min_t:
            errors.append(
                f"Boss phase {phase['id']} ({phase['weapon']}) telegraphSec={t}s violates "
                f"minTelegraphSec guardrail (>= {min_t}s)"
            )

    if spec["playerDefaults"]["maxHp"] != 701:
        errors.append(
            f"Expected canonical Lv.4 maxHp=701 from CORE_MECHANICS_SPEC.md, got {spec['playerDefaults']['maxHp']}"
        )

    return errors


def compile_floor_001() -> tuple[dict[str, Any], list[str]]:
    env_data = parse_environment_yaml(FLOOR_DIR / "environment.yaml")
    readme_data = parse_readme_md(FLOOR_DIR / "README.md")
    curve = parse_progression_curve(SYSTEMS_DIR / "progression-curve.yaml")
    player_defaults = parse_core_mechanics_hp(SYSTEMS_DIR / "CORE_MECHANICS_SPEC.md", level=4)
    boss_data = parse_boss_md(
        FLOOR_DIR / "boss.md",
        min_telegraph_sec=curve["minTelegraphSec"],
        mandatory_switch=curve["mandatorySwitchWindow"],
    )
    audio_data = parse_audio_md(FLOOR_DIR / "audio.md")

    compiled: dict[str, Any] = {
        "schemaVersion": 1,
        "floor": env_data["floor"],
        "zoneId": env_data["zoneId"],
        "zoneName": env_data["zoneName"],
        "zoneNameEn": readme_data["zoneNameEn"],
        "diameterKm": readme_data["diameterKm"],
        "recommendedLevel": readme_data["recommendedLevel"],
        "physics": env_data["physics"],
        "climate": env_data["climate"],
        "lighting": env_data["lighting"],
        "playerDefaults": player_defaults,
        "boss": boss_data,
        "audio": audio_data,
        "compass": readme_data["compass"],
    }

    errors = validate_guardrails(compiled, curve)
    return compiled, errors


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Compile canonical SAO floor specs into runtime JSON.")
    parser.add_argument(
        "--check",
        action="store_true",
        help="Re-compile in memory, enforce guardrails, and exit non-zero if output JSON is missing or stale.",
    )
    args = parser.parse_args(argv)

    try:
        compiled, errors = compile_floor_001()
    except Exception as exc:
        print(f"ERROR: Floor spec compilation failed: {exc}", file=sys.stderr)
        return 1

    if errors:
        print("GUARDRAIL CHECK FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    serialized = json.dumps(compiled, ensure_ascii=False, indent=2) + "\n"

    if args.check:
        if not OUT_FILE.exists():
            print(
                f"STALE: {OUT_FILE.relative_to(ROOT)} does not exist. Run `python scripts/compile_floors.py`.",
                file=sys.stderr,
            )
            return 1
        existing = OUT_FILE.read_text(encoding="utf-8").replace("\r\n", "\n")
        if existing != serialized:
            print(
                f"STALE: {OUT_FILE.relative_to(ROOT)} is out of sync with floor specs. "
                "Run `python scripts/compile_floors.py`.",
                file=sys.stderr,
            )
            return 1
        print(
            f"OK: {OUT_FILE.relative_to(ROOT)} is up to date ({len(serialized.encode('utf-8'))} bytes) "
            "and passed all guardrails."
        )
        return 0

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(serialized, encoding="utf-8", newline="\n")
    size_bytes = len(serialized.encode("utf-8"))
    print(f"Compiled {OUT_FILE.relative_to(ROOT)} ({size_bytes} bytes). All guardrails passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
