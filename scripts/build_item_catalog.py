"""Generate the browser item catalog from the tower's existing item specifications."""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory

from item_index import ROOT, Index, build_index, find_conflicts, find_missing, scan_source, where

OUTPUT = Path("docs/shared/items/catalog.json")
HISTORY = Path("systems/items/id-history.json")
ITEM_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,127}")
STATES = {"draft", "active", "deprecated"}
CRYSTALS = {"healing", "antidote", "teleport", "corridor", "recording"}
NUMBERS = {"base_price_col", "weight_kg", "durability_max", "origin_floor"}
BOOLEAN = {"key_item", "world_exclusive", "legacy_crystal_slot"}
FLOOR = re.compile(r"floors/floor-(\d{3})/")
SCOPE = ("floors", "systems/items")


def read_history(root):
    path = root / HISTORY
    raw = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    if not isinstance(raw, dict) or set(raw) - {"aliases", "retired", "published"}:
        raise ValueError(f"{HISTORY}: expected aliases, retired and published")
    aliases = raw.get("aliases", {})
    retired = raw.get("retired", [])
    published = raw.get("published", [])
    if not isinstance(aliases, dict) or not isinstance(retired, list) or not isinstance(published, list):
        raise ValueError(f"{HISTORY}: aliases must be an object and retired/published must be lists")
    if any(not isinstance(key, str) or not ITEM_ID.fullmatch(key) for key in [*aliases, *aliases.values(), *retired, *published]):
        raise ValueError(f"{HISTORY}: invalid item_id")
    if len(set(retired)) != len(retired) or set(retired).intersection(aliases):
        raise ValueError(f"{HISTORY}: duplicate retired ID or alias")
    if len(set(published)) != len(published):
        raise ValueError(f"{HISTORY}: duplicate published ID")
    return aliases, set(retired), set(published)


def resolve_aliases(canonical, aliases, retired):
    reserved = set(aliases) | retired
    reused = reserved.intersection(canonical)
    if reused:
        raise ValueError(f"I004 reserved item_id reused: {', '.join(sorted(reused))}")
    resolved = {}
    for old, target in sorted(aliases.items()):
        seen = {old}
        while target in aliases:
            if target in seen:
                raise ValueError(f"I004 alias cycle: {old}")
            seen.add(target)
            target = aliases[target]
        if target not in canonical:
            raise ValueError(f"I004 alias target missing: {old} -> {target}")
        resolved[old] = target
    return resolved


def scalar_metadata(key, value):
    if key in BOOLEAN:
        if str(value).lower() == "true":
            return True
        if str(value).lower() == "false":
            return False
        return None
    if key in NUMBERS:
        try:
            number = float(value)
        except (ValueError, TypeError):
            return None
        if not math.isfinite(number) or number < 0 or number > 2**53 - 1:
            return None
        if key == "origin_floor" and (not number.is_integer() or number > 100):
            return None
        return int(number) if number.is_integer() else number
    return str(value).strip() or None


def build_catalog(root=ROOT):
    index = build_index(root)
    conflicts = find_conflicts(index)
    if conflicts:
        raise ValueError("\n".join(
            f"I001 {c['item_id']}: conflicting definitions at {where(c['a'])} and {where(c['b'])}"
            for c in conflicts
        ))
    raw_aliases, retired, published = read_history(root)
    aliases = resolve_aliases(index.definitions, raw_aliases, retired)
    result = {}
    floor_ids = {}
    crystal_kinds = {}
    for item_id, definitions in sorted(index.definitions.items()):
        if not ITEM_ID.fullmatch(item_id):
            raise ValueError(f"I005 invalid item_id {item_id}: {where(definitions[0])}")
        # 個別物品卡先於樓層的摘要表；缺少的欄位可從摘要補齊。
        ordered = sorted(definitions, key=lambda row: (not row["source"].endswith(".md"), row["source"], row["line"]))
        names, meta, sources = {}, {}, []
        category = None
        for entry in ordered:
            src = entry["source"]
            fields = index.metadata[item_id, src, entry["line"]]
            sources.append({"path": src, "line": entry["line"]})
            if category is None:
                category = entry.get("category")
            for key in ("name_zh", "name_en", "name_ja", "name"):
                if key in entry:
                    names.setdefault(key, entry[key])
            for key, raw in fields.items():
                value = scalar_metadata(key, raw)
                if key in {"status", "crystal_kind", "key_item", "legacy_crystal_slot"} and key in meta and value != meta[key]:
                    raise ValueError(f"I003 {item_id}: conflicting {key} at {where(ordered[0])} and {where(entry)}")
                if value is not None and key != "game_id":
                    meta.setdefault(key, value)
                if key == "game_id" and isinstance(value, str) and (match := FLOOR.match(src)):
                    floor = match[1]
                    local = floor_ids.setdefault(floor, {})
                    if value in local and local[value] != item_id:
                        raise ValueError(f"I006 F{floor} game_id {value}: {local[value]} / {item_id} at {where(entry)}")
                    local[value] = item_id
        state = meta.pop("status", "unclassified")
        kind = meta.get("crystal_kind")
        if state not in STATES | {"unclassified"}:
            raise ValueError(f"I003 {item_id}: unknown status {state} at {where(ordered[0])}")
        is_key = meta.get("key_item", False) or category in {"key", "key_item", "quest_item"}
        if kind is not None:
            if kind not in CRYSTALS or category != "crystal" or is_key or meta.get("world_exclusive") is not True:
                raise ValueError(f"I003 {item_id}: a usable shared crystal needs category=crystal, a valid crystal_kind and world_exclusive=true")
            if meta.get("legacy_crystal_slot") is True:
                if kind == "recording" or (state == "active" and kind in crystal_kinds):
                    raise ValueError(f"I003 {kind}: more than one active crystal for the legacy S06 bucket")
                if state == "active":
                    crystal_kinds[kind] = item_id
        elif meta.get("legacy_crystal_slot"):
            raise ValueError(f"I003 {item_id}: legacy crystal bucket needs a crystal kind")
        result[item_id] = {**names, **meta, "category": category, "status": state, "key_item": is_key, "sources": sources}
    for item_id in sorted(published):
        if item_id in retired:
            continue
        entry = result.get(aliases.get(item_id, item_id))
        if not entry or entry["status"] == "draft":
            raise ValueError(f"I004 {item_id}: published item needs a definition, alias or retired ID; it cannot become draft")
    catalog = {
        "version": 1, "items": result, "aliases": aliases,
        "retired": sorted(retired), "floor_game_ids": {k: dict(sorted(v.items())) for k, v in sorted(floor_ids.items())},
        "published": sorted(published),
    }
    warnings = [warning for warning in find_missing(index) if warning["item_id"] not in aliases]
    return catalog, warnings


def check_published_ids(root, base, catalog):
    def git(*args):
        return subprocess.check_output(["git", *args], cwd=root)

    git("rev-parse", "--verify", base + "^{commit}")
    files = git("diff", "--name-only", "--no-renames", "-z", base, "--", *SCOPE).decode("utf-8").split("\0")
    index = Index()
    previous = {}
    with TemporaryDirectory() as temp:
        for name in filter(None, files):
            if Path(name).suffix.lower() not in {".md", ".yml", ".yaml", ".json"}:
                continue
            exists = subprocess.run(["git", "cat-file", "-e", f"{base}:{name}"], cwd=root, capture_output=True)
            if exists.returncode:
                continue
            content = git("show", f"{base}:{name}")
            if name == HISTORY.as_posix():
                previous = json.loads(content)
                continue
            path = Path(temp) / Path(name).name
            path.write_bytes(content)
            scan_source(path, name, index)
    preserved = set(catalog["items"]) | set(catalog["aliases"]) | set(catalog["retired"])
    historical = set(previous.get("aliases", {})) | set(previous.get("retired", []))
    for item_id in sorted(historical):
        if item_id not in catalog["aliases"] and item_id not in catalog["retired"]:
            raise ValueError(f"I004 {item_id}: preserve the old alias or retired ID")
    old_aliases = previous.get("aliases", {})
    for old, saved_target in old_aliases.items():
        seen = {old}
        while saved_target in old_aliases:
            if saved_target in seen:
                raise ValueError(f"I004 {old}: alias cycle in base revision")
            seen.add(saved_target)
            saved_target = old_aliases[saved_target]
        new_target = catalog["aliases"].get(old)
        carried_target = catalog["aliases"].get(saved_target, saved_target)
        if new_target is not None and new_target != carried_target:
            raise ValueError(f"I004 {old}: an existing alias cannot be assigned to a different item")
    removed = set(previous.get("published", [])) - set(catalog["published"])
    if removed:
        raise ValueError(f"I004 {min(removed)}: preserve the published ID in {HISTORY}")
    for item_id, definitions in sorted(index.definitions.items()):
        if not any(
            index.metadata[item_id, row["source"], row["line"]].get("status") in {"active", "deprecated"}
            for row in definitions
        ):
            continue
        if item_id not in preserved:
            raise ValueError(f"I004 {item_id}: published item disappeared; keep it deprecated, alias it, or record a retired ID")
        if item_id in catalog["retired"]:
            continue
        resolved = catalog["items"][catalog["aliases"].get(item_id, item_id)]
        if resolved["status"] not in {"active", "deprecated"}:
            raise ValueError(f"I004 {item_id}: published item cannot lose its release status")
        for row in definitions:
            fields = index.metadata[item_id, row["source"], row["line"]]
            if fields.get("status") not in {"active", "deprecated"}:
                continue
            for key in ("crystal_kind", "legacy_crystal_slot"):
                old = scalar_metadata(key, fields[key]) if key in fields else None
                current = resolved.get(key)
                if (old or None) != (current or None):
                    raise ValueError(f"I004 {item_id}: changing {key} would change its save slot")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--base", help="compared commit for removing published IDs")
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--build", action="store_true", help=f"write {OUTPUT}")
    mode.add_argument("--check", action="store_true", help="validate source data without writing")
    args = parser.parse_args()
    try:
        catalog, warnings = build_catalog(args.root)
        if args.base:
            check_published_ids(args.root, args.base, catalog)
        if args.build:
            output = args.root / OUTPUT
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        for warning in warnings:
            print(f"I002 {warning['item_id']}: missing definition ({', '.join(map(where, warning['referenced_by']))})")
        print(f"Item catalog: {len(catalog['items'])} items, {len(catalog['aliases'])} aliases, {len(warnings)} unresolved references.")
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    main()
