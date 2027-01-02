"""Build a read-only index of every item_id in the tower (Issue #409).

Scans the shared item library (systems/items/) and each floor (floors/floor-NNN/),
keeps the existing item_id values and source paths, and reports:
  I001  one item_id defined as two different items (lists both source files)
  I002  an item_id is referenced but no file defines it

Nothing is moved or rewritten. By default the script prints warnings and exits 0,
so it never blocks a floor PR. --check exits 1 when I001 conflicts exist.

What counts as a definition / reference:
  - Markdown under systems/items/ or floors/*/items/ with frontmatter item_id
    -> definition.
  - YAML / JSON under floors/ or systems/items/: a mapping with item_id plus a
    name field (name_zh, name_en, name_ja, name) -> definition; item_id alone -> reference.
    An inline `la_item: {id: x, name_zh: y}` is read the same way.
    An item in the top-level items list of an items/items.yaml legacy catalog
    may use id, type, and code_id for item_id, category, and game_id.
  - Any key ending in _item_id (la_item_id, linked_item_id ...) in YAML / JSON,
    or written as `la_item_id: x` in floor Markdown -> reference.
Two definitions of one item_id are the same item when the name and category
fields they both have are equal (so a spec table repeating an item is fine).

Usage (from the repository root, stdlib only):
  python scripts/item_index.py            # Markdown summary + warnings, exit 0
  python scripts/item_index.py --json     # full index as JSON on stdout
  python scripts/item_index.py --check    # exit 1 if any I001 conflict
  python scripts/item_index.py --root DIR # scan another tree (used by tests)
"""
from __future__ import annotations

import argparse
from itertools import combinations
import json
import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NAME_KEYS = ("name_zh", "name_en", "name_ja", "name")
COMPARE_KEYS = (*NAME_KEYS, "category")
CATALOG_FIELDS = (
    "status", "key_item", "world_exclusive", "origin_floor", "rarity", "base_price_col",
    "weight_kg", "durability_max", "game_id", "crystal_kind", "legacy_crystal_slot", "description_zh",
    "description_en", "description_ja",
)
FRONTMATTER = re.compile(r"^\ufeff?---[ \t]*\r?\n(.*?)\r?\n---[ \t]*(?:\r?\n|$)", re.S)
KEY_LINE = re.compile(r"^(\s*)(-\s+)?([A-Za-z_][\w]*)\s*:\s*(.*?)\s*$")
FLOW_MAP = re.compile(r"\{([^{}]*\bitem_id\s*:[^{}]*)\}")
ITEM_FLOW = re.compile(r"\b\w*_?item\s*:\s*\{([^{}]*\bid\s*:[^{}]*)\}")  # la_item: {id: x, name_zh: y}
MD_REF = re.compile(r"`([a-z_]+_item_id)\s*:\s*([\w.-]+)`")


def scalar(raw: str) -> str:
    raw = raw.split(" #", 1)[0].strip()
    if len(raw) >= 2 and raw[0] == raw[-1] and raw[0] in "\"'":
        raw = raw[1:-1]
    return raw.strip()


def is_ref_key(key: str) -> bool:
    return key.endswith("_item_id")


class Index:
    def __init__(self) -> None:
        self.definitions: dict[str, list[dict]] = {}
        self.references: dict[str, list[dict]] = {}
        self.metadata: dict[tuple[str, str, int], dict] = {}

    def add(self, fields: dict, source: str, line: int) -> None:
        item_id = str(fields.get("item_id") or "").strip()
        if item_id:
            entry = {"source": source, "line": line,
                     **{k: str(fields[k]) for k in COMPARE_KEYS if fields.get(k) not in (None, "")}}
            if any(k in entry for k in NAME_KEYS):
                self.definitions.setdefault(item_id, []).append(entry)
                self.metadata[item_id, source, line] = {k: fields[k] for k in CATALOG_FIELDS if k in fields}
            else:
                self.references.setdefault(item_id, []).append({"source": source, "line": line})
        for key, value in fields.items():
            if is_ref_key(key) and isinstance(value, str) and value.strip():
                self.references.setdefault(value.strip(), []).append({"source": source, "line": line})


def scan_markdown_item(path: Path, rel: str, index: Index) -> None:
    text = path.read_text(encoding="utf-8")
    m = FRONTMATTER.match(text)
    if not m:
        return
    fields = {}
    for ln in m.group(1).splitlines():
        km = KEY_LINE.match(ln)
        if km and not km.group(1) and not km.group(2):
            fields[km.group(3)] = scalar(km.group(4))
    index.add(fields, rel, 1)


def scan_markdown_refs(path: Path, rel: str, index: Index) -> None:
    for no, ln in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        for key, value in MD_REF.findall(ln):
            index.add({key: value}, rel, no)


def yaml_blocks(lines: list[str]):
    """Yield (fields, line_no) for each mapping that holds an item id key (block or flow style)."""
    for no, ln in enumerate(lines, 1):
        bodies = FLOW_MAP.findall(ln) or ITEM_FLOW.findall(ln)
        for body in bodies:
            fields = {}
            for part in re.split(r",(?=\s*[A-Za-z_]\w*\s*:)", body):
                if ":" in part:
                    k, v = part.split(":", 1)
                    fields[k.strip()] = scalar(v)
            if "item_id" not in fields and fields.get("id"):
                fields["item_id"] = fields["id"]
            yield fields, no
    for i, ln in enumerate(lines):
        km = KEY_LINE.match(ln)
        if not km or km.group(4).startswith("{"):
            continue
        key = km.group(3)
        if key != "item_id" and not is_ref_key(key):
            continue
        indent = len(km.group(1)) + (len(km.group(2)) if km.group(2) else 0)
        start = i
        if not km.group(2):  # walk up to the list marker or block start
            j = i - 1
            while j >= 0:
                up = KEY_LINE.match(lines[j])
                if not lines[j].strip() or lines[j].lstrip().startswith("#"):
                    j -= 1
                    continue
                if not up:
                    break
                up_indent = len(up.group(1)) + (len(up.group(2)) if up.group(2) else 0)
                if up_indent != indent:
                    break
                start = j
                if up.group(2):
                    break
                j -= 1
        # emit each block once, from its first id key
        fields = {}
        j = start
        while j < len(lines):
            cur = KEY_LINE.match(lines[j])
            if not lines[j].strip() or lines[j].lstrip().startswith("#"):
                j += 1
                continue
            if not cur:
                break
            cur_indent = len(cur.group(1)) + (len(cur.group(2)) if cur.group(2) else 0)
            if cur_indent != indent or (j > start and cur.group(2)):
                if cur_indent > indent:
                    j += 1
                    continue
                break
            if not cur.group(4).startswith(("{", "[")) or cur.group(3) == "item_id":
                fields.setdefault(cur.group(3), scalar(cur.group(4)))
            j += 1
        id_keys = [k for k in fields if k == "item_id" or is_ref_key(k)]
        if id_keys and id_keys[0] == key:
            yield fields, start + 1


def scan_yaml(path: Path, rel: str, index: Index) -> None:
    lines = path.read_text(encoding="utf-8").splitlines()
    legacy_rows = set()
    if Path(rel).parent.name == "items" and path.stem == "items":
        in_items = False
        for i, line in enumerate(lines):
            if re.match(r"^[a-zA-Z_][\w-]*:", line):
                in_items = bool(re.fullmatch(r"items:\s*(?:#.*)?", line))
            if in_items and re.match(r"^  -\s+id\s*:", line):
                lines[i] = re.sub(r"^(  -\s+)id(\s*:)", r"\1item_id\2", line, count=1)
                legacy_rows.add(i + 1)
    for fields, no in yaml_blocks(lines):
        if no in legacy_rows:
            for old, new in (("type", "category"), ("code_id", "game_id")):
                if old in fields:
                    fields.setdefault(new, fields[old])
        index.add(fields, rel, no)


def scan_json(path: Path, rel: str, index: Index) -> None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (ValueError, UnicodeDecodeError):
        return

    def walk(node) -> None:
        if isinstance(node, dict):
            if "item_id" in node or any(is_ref_key(k) for k in node):
                index.add({k: v for k, v in node.items() if isinstance(v, (str, int, float))}, rel, 0)
            for v in node.values():
                walk(v)
        elif isinstance(node, list):
            for v in node:
                walk(v)

    walk(data)


def scan_source(path: Path, rel: str, index: Index) -> None:
    suffix = path.suffix.lower()
    if suffix == ".md":
        if "items" in Path(rel).parts[:-1] and path.name.lower() != "readme.md":
            scan_markdown_item(path, rel, index)
        scan_markdown_refs(path, rel, index)
    elif suffix in (".yaml", ".yml"):
        scan_yaml(path, rel, index)
    elif suffix == ".json":
        scan_json(path, rel, index)


def build_index(root: Path) -> Index:
    index = Index()
    roots = [root / "systems" / "items", root / "floors"]
    for base in roots:
        if not base.is_dir():
            continue
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = sorted(d for d in dirnames if not d.startswith(".") and d != "node_modules")
            for name in sorted(filenames):
                path = Path(dirpath) / name
                scan_source(path, path.relative_to(root).as_posix(), index)
    return index


def same_item(a: dict, b: dict) -> bool:
    shared = [k for k in COMPARE_KEYS if k in a and k in b]
    return all(a[k].strip().casefold() == b[k].strip().casefold() for k in shared)


def find_conflicts(index: Index) -> list[dict]:
    out = []
    for item_id, defs in sorted(index.definitions.items()):
        # 比較所有組合，避免資訊不全的定義同時匹配兩件不同的物品。
        conflict = next(((a, b) for a, b in combinations(defs, 2) if not same_item(a, b)), None)
        if conflict:
            a, b = conflict
            out.append({"item_id": item_id, "a": a, "b": b})
    return out


def find_missing(index: Index) -> list[dict]:
    return [{"item_id": k, "referenced_by": v}
            for k, v in sorted(index.references.items()) if k not in index.definitions]


def report(index: Index) -> dict:
    return {
        "items": {k: v for k, v in sorted(index.definitions.items())},
        "conflicts": find_conflicts(index),
        "missing": find_missing(index),
    }


def where(entry: dict) -> str:
    return f"{entry['source']}:{entry['line']}" if entry.get("line") else entry["source"]


def print_markdown(rep: dict) -> None:
    gh = os.environ.get("GITHUB_ACTIONS") == "true"
    items = rep["items"]
    print(f"# 物品索引\n\n共 {len(items)} 個 item_id，撞 ID {len(rep['conflicts'])} 組，缺定義 {len(rep['missing'])} 個。\n")
    print("| item_id | 名稱 | 來源 |\n|---|---|---|")
    for item_id, defs in items.items():
        name = defs[0].get("name_zh") or defs[0].get("name_en") or defs[0].get("name", "")
        print(f"| `{item_id}` | {name} | {'<br>'.join(where(d) for d in defs)} |")
    for c in rep["conflicts"]:
        msg = f"I001 {c['item_id']}: {where(c['a'])} 與 {where(c['b'])} 是不同物品"
        print(f"::warning::{msg}" if gh else f"\nWARNING {msg}")
    for m in rep["missing"]:
        refs = "、".join(where(r) for r in m["referenced_by"])
        msg = f"I002 {m['item_id']}: 被 {refs} 引用，但沒有定義"
        print(f"::warning::{msg}" if gh else f"WARNING {msg}")


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--root", type=Path, default=ROOT)
    ap.add_argument("--json", action="store_true", help="print the full index as JSON")
    ap.add_argument("--check", action="store_true", help="exit 1 if one item_id names two different items")
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    rep = report(build_index(args.root))
    if args.json:
        print(json.dumps(rep, ensure_ascii=False, indent=2))
    else:
        print_markdown(rep)
    return 1 if args.check and rep["conflicts"] else 0


if __name__ == "__main__":
    sys.exit(main())
