"""Build the Pages dictionary and validate reviewed changes. UTF-8, Python stdlib."""
import argparse
from collections import Counter
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

from build_dictionary_seo import generate_dictionary_seo
from build_site_data import parse_index, enrich_from_floor_dirs
from item_index import FRONTMATTER, KEY_LINE, scalar, build_index

ROOT = Path(__file__).resolve().parents[1]
SITE = Path("docs/dictionary")
BUNDLE = Path("docs/shared/i18n/common.mjs")
SHARED = Path("systems/dictionary")
LANGUAGES = {"zh-Hant": "繁體中文", "en": "English", "ja": "日本語"}
FIELDS = {"id", "kind", "text", "description", "note", "source", "status"}
KINDS = ("ui", "item", "place", "npc", "boss", "quest", "skill", "guild", "term")
CATEGORIES = {
    "item": ("item_id",), "npc": ("character_id", "npc_id"), "boss": ("boss_id",),
    "quest": ("quest_id",), "skill": ("skill_id",), "guild": ("guild_id",),
    "place": ("area_id", "zone_id", "location_id", "place_id"),
}
ITEM_CATEGORY_LABELS = {
    "weapon": "武器", "armor": "防具", "accessory": "飾品", "consumable": "消耗品",
    "material": "素材", "key": "關鍵道具", "key_item": "關鍵道具",
    "quest": "任務道具", "quest_item": "任務道具", "food": "料理／食材", "crystal": "結晶",
}
PLACEHOLDER_SUMMARIES = {"", "-", "—", "none", "null", "n/a", "tbd", "待填", "待補"}


def clean_summary(parts, limit=200):
    items = []
    for part in parts:
        if not isinstance(part, (str, int, float)) or isinstance(part, bool):
            continue
        text = re.sub(r"\s+", " ", str(part)).strip()
        if text.lower() in PLACEHOLDER_SUMMARIES:
            continue
        if text not in items:
            items.append(text)
    if not items:
        return ""
    joined = " · ".join(items)
    return joined[: limit - 1].rstrip() + "…" if len(joined) > limit else joined


def floor_summary(floor):
    details = []
    diameter = floor.get("diameter_km")
    if diameter:
        details.append(f"直徑 {diameter} km")
    level = floor.get("recommended_level")
    if level:
        details.append(f"建議 Lv.{level}")
    biome = re.sub(r"\s+", " ", str(floor.get("biome") or "")).strip()
    if biome and details:
        return clean_summary([f"{biome}（{'，'.join(details)}）"])
    return clean_summary([biome, "，".join(details) if details else ""])


def spec_summary(kind, fields):
    if kind == "npc":
        return clean_summary([fields.get("role"), fields.get("description")])
    if kind == "boss":
        return clean_summary([fields.get("archetype"), fields.get("description")])
    if kind == "quest":
        mins = str(fields.get("estimated_duration_min") or "").strip()
        duration = f"預估 {mins} 分鐘" if mins.isascii() and mins.isdigit() else ""
        return clean_summary([fields.get("quest_type"), duration, fields.get("summary") or fields.get("description")])
    if kind == "item":
        cat = fields.get("sub_category") or ITEM_CATEGORY_LABELS.get(str(fields.get("category") or "").lower(), fields.get("category"))
        price = str(fields.get("base_price_col") or "").strip()
        price_label = f"{price} 珂爾" if price.isascii() and price.isdigit() and int(price) > 0 else ""
        return clean_summary([cat, fields.get("rarity"), price_label, fields.get("effect") or fields.get("description")])
    if kind == "skill":
        prof = str(fields.get("required_proficiency") or "").strip()
        prof_label = f"需熟練度 {prof}" if prof.isascii() and prof.isdigit() else ""
        hits = str(fields.get("hits") or "").strip()
        hits_label = f"{hits} 段" if hits.isascii() and hits.isdigit() else ""
        return clean_summary([fields.get("category"), prof_label, hits_label, fields.get("description")])
    if kind == "guild":
        return clean_summary([fields.get("guild_type"), fields.get("member_scale"), fields.get("description")])
    return clean_summary([fields.get("description"), fields.get("summary")])
TOKEN = re.compile(r"\{(\w+)\}", re.ASCII)
KEY = re.compile(r"(?:common|canon|floor(?:00[1-9]|0[1-9][0-9]|100))\.[a-z0-9]+(?:[._-][a-z0-9]+)*")
CODE_SUFFIXES = {".html", ".js", ".mjs", ".ts", ".json", ".yaml", ".yml", ".md"}


def dump(value):
    return json.dumps(value, indent=2, ensure_ascii=False) + "\n"


def load(text):
    def unique(pairs):
        record = {}
        for key, value in pairs:
            if key in record:
                raise ValueError(f"重複 JSON 欄位：{key}")
            record[key] = value
        return record
    def reject_constant(token):
        raise ValueError(f"不支援的 JSON 常數：{token}")
    return json.loads(text, object_pairs_hook=unique, parse_constant=reject_constant)


def write_text_atomic(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".tmp-", dir=path.parent)
    tmp_path = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as stream:
            stream.write(text)
        os.replace(tmp_path, path)
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise


def path_for(scope):
    if not isinstance(scope, str):
        raise ValueError("詞條範圍必須是字串")
    if scope in {"common", "canon"}:
        return SHARED / f"{scope}.json"
    if re.fullmatch(r"floor(?:00[1-9]|0[1-9][0-9]|100)", scope):
        return Path("floors") / f"floor-{scope[-3:]}" / "dictionary.json"
    raise ValueError(f"無效的詞條範圍：{scope}")


def repo_source(source):
    if not isinstance(source, str) or not re.fullmatch(r"[a-zA-Z0-9_. /-]+(?:#L[1-9]\d*)?", source):
        return False
    path = Path(source.partition("#")[0])
    return (
        not path.is_absolute() and ".." not in path.parts
        and (ROOT / path).resolve().is_relative_to(ROOT)
        and (ROOT / path).is_file()
    )


def validate(entry, scope):
    if not isinstance(entry, dict) or set(entry) - FIELDS:
        raise ValueError("詞條包含不支援的欄位")
    key = entry.get("id", "")
    if not isinstance(key, str) or len(key) > 120 or not KEY.fullmatch(key) or key.split(".")[0] != scope:
        raise ValueError(f"{key}: 識別碼須以 {scope}. 開頭，使用小寫英數與 .-_")
    if entry.get("kind") not in KINDS or entry.get("status") not in ("active", "deprecated"):
        raise ValueError(f"{key}: 類型或狀態無效")
    for field, limit, required in (("text", 240, True), ("description", 800, False)):
        values = entry.get(field, {})
        if not isinstance(values, dict) or set(values) - set(LANGUAGES):
            raise ValueError(f"{key}: {field} 只接受 {', '.join(LANGUAGES)}")
        if required and not values.get("zh-Hant"):
            raise ValueError(f"{key}: 缺少繁體中文")
        for value in values.values():
            if not isinstance(value, str) or not value.strip() or len(value) > limit:
                raise ValueError(f"{key}: {field} 長度須在 1–{limit} 字元")
        if values:
            base_locale = "zh-Hant" if (required or "zh-Hant" in values) else next(iter(values))
            base_tokens = Counter(TOKEN.findall(values.get(base_locale, "")))
            for locale, value in values.items():
                if Counter(TOKEN.findall(value)) != base_tokens:
                    raise ValueError(f"{key}: {field}.{locale} 的插值變數須與{ '繁中' if base_locale == 'zh-Hant' else base_locale }一致")
    note = entry.get("note", "")
    if not isinstance(note, str) or len(note) > 500:
        raise ValueError(f"{key}: 維護備註過長")
    source = entry.get("source", "")
    if ("source" in entry and not isinstance(source, str)) or (scope == "canon" and not source) or (source and not repo_source(source)):
        raise ValueError(f"{key}: 請填寫有效的倉庫來源路徑")


def read_scope(scope, text=None, *, validate_sources=True):
    path = ROOT / path_for(scope)
    rows = load(text) if text is not None else load(path.read_text(encoding="utf-8")) if path.exists() else []
    if not isinstance(rows, list):
        raise ValueError(f"{path_for(scope)} 須為詞條陣列")
    entries = {}
    for entry in rows:
        if validate_sources:
            validate(entry, scope)
        key = entry["id"]
        if key in entries:
            raise ValueError(f"詞條重複：{key}")
        entries[key] = entry
    return entries


def scopes():
    return ["common", "canon", *(f"floor{n:03}" for n in range(1, 101))]


def references(keys):
    if not keys:
        return {}
    key_pattern = re.compile(
        r"(?<![a-z0-9_.-])(?:" + "|".join(re.escape(key) for key in sorted(keys)) + r")(?![a-z0-9_.-])"
    )
    found = {key: [] for key in keys}
    for folder in ("docs/shared", "docs/demos", "floors", "systems", "lore"):
        for path in sorted((ROOT / folder).rglob("*")):
            if path.suffix not in CODE_SUFFIXES or not path.is_file():
                continue
            relative = path.relative_to(ROOT)
            if (relative == BUNDLE or relative.name == "dictionary.json" or relative.is_relative_to(SHARED)
                    or relative.is_relative_to("systems/cardinal/seed")):
                continue
            text = path.read_text(encoding="utf-8", errors="replace")
            for match in {match.group() for match in key_pattern.finditer(text)}:
                found[match].append(relative.as_posix())
    return found


def frontmatter(path):
    with path.open(encoding="utf-8-sig", errors="replace") as stream:
        match = FRONTMATTER.match(stream.read(65536))
    return top_level_fields(match[1]) if match else {}


def top_level_fields(text):
    fields = {}
    for line in text.splitlines():
        cell = KEY_LINE.match(line)
        if cell and not cell[1] and not cell[2]:
            fields[cell[3]] = scalar(cell[4])
    return fields


def inventory():
    floors = parse_index()
    enrich_from_floor_dirs(floors)
    for number, floor in sorted(floors.items()):
        directory = ROOT / "floors" / f"floor-{number:03}"
        scope = f"floor{number:03}"
        floor_row = {
            "id": f"{scope}.floor", "scope": scope, "kind": "floor",
            "text": {key: value for key, value in (
                ("zh-Hant", floor.get("name_zh") or floor.get("name")),
                ("en", floor.get("name_en")),
                ("ja", frontmatter(directory / "README.md").get("name_ja") if (directory / "README.md").exists() else None),
            ) if value},
            "source": "floors/INDEX.md", "anchor": floor["canon_anchor"],
        }
        summary = floor_summary(floor)
        if summary:
            floor_row["summary"] = summary
        yield floor_row
        if directory.exists():
            for path in sorted(directory.rglob("*.md")):
                yield from spec_entry(path, scope, floor=True)
            floor_map = directory / "map.yaml"
            if floor_map.is_file():
                yield from map_places(floor_map, scope)
            yield from area_places(directory, scope)
    for folder in ("items", "skills", "bosses", "characters", "guilds"):
        for path in sorted((ROOT / "systems" / folder).rglob("*.md")):
            yield from spec_entry(path, "common", floor=False)
    covered = {row["source"] for row in spec_items()}
    for key, definitions in sorted(build_index(ROOT).definitions.items()):
        for row in definitions:
            if row["source"] in covered:
                continue
            match = re.match(r"floors/floor-(\d{3})/", row["source"])
            scope = f"floor{match[1]}" if match else "common"
            item_row = {
                "id": key, "scope": scope, "kind": "item",
                "text": {locale: name for locale, name in (
                    ("zh-Hant", row.get("name_zh") or row.get("name")),
                    ("en", row.get("name_en")), ("ja", row.get("name_ja")),
                ) if name},
                "source": row["source"],
            }
            item_cat = ITEM_CATEGORY_LABELS.get(str(row.get("category") or "").lower(), row.get("category"))
            summary = clean_summary([item_cat])
            if summary:
                item_row["summary"] = summary
            yield item_row


def area_places(directory, scope):
    # 分區可以各自提供地名，欄位只取環境檔的最外層。
    for path in sorted(directory.glob("areas/*/environment.yaml")):
        fields = top_level_fields(path.read_text(encoding="utf-8-sig", errors="replace"))
        key = fields.get("zone_id")
        translations = {locale: value for locale, value in (
            ("zh-Hant", fields.get("zone_name") or fields.get("name_zh")),
            ("en", fields.get("zone_name_en") or fields.get("name_en")),
            ("ja", fields.get("zone_name_ja") or fields.get("name_ja")),
        ) if value}
        if key and translations:
            place_row = {"id": key, "scope": scope, "kind": "place", "text": translations,
                         "source": path.relative_to(ROOT).as_posix()}
            summary = clean_summary([fields.get("description"), fields.get("summary"), fields.get("zone_type")])
            if summary:
                place_row["summary"] = summary
            yield place_row


def map_places(path, scope):
    if not path.is_file():
        return
    # 只收邊界明確的地圖清單，避免把座標、任務條件或子物件當作地點。
    section = False
    level = None
    fields = {}
    records = []
    for line in path.read_text(encoding="utf-8-sig", errors="replace").splitlines():
        if re.match(r"^[a-zA-Z_][\w-]*:", line):
            records.append(fields)
            fields = {}
            level = None
            section = bool(re.fullmatch(r"(?:zones|areas|regions|locations|landmarks):\s*(?:#.*)?", line))
        if not section:
            continue
        row = re.match(r"^(\s*)-\s+(.+)", line)
        if row and (level is None or len(row[1]) == level):
            records.append(fields)
            fields = {}
            level = len(row[1])
            body = row[2]
            if body.startswith("{"):
                for key, value in re.findall(r"(?:\{|,)\s*(id|zone_id|area_id|name(?:_zh|_en|_ja)?|title_(?:zh|en|ja))\s*:\s*(\"(?:\\.|[^\"])*\"|'[^']*'|[^,}]+)", body):
                    fields[key] = scalar(value)
            elif match := KEY_LINE.fullmatch(body):
                fields[match[3]] = scalar(match[4])
            continue
        match = KEY_LINE.fullmatch(line)
        if match and level is not None and not match[2] and len(match[1]) == level + 2:
            fields[match[3]] = scalar(match[4])
    records.append(fields)
    for row in records:
        key = row.get("id") or row.get("zone_id") or row.get("area_id")
        translations = {locale: value for locale, value in (
            ("zh-Hant", row.get("name_zh") or row.get("title_zh") or row.get("name")),
            ("en", row.get("name_en") or row.get("title_en")),
            ("ja", row.get("name_ja") or row.get("title_ja")),
        ) if value}
        if key and translations:
            place_row = {"id": key, "scope": scope, "kind": "place", "text": translations,
                         "source": path.relative_to(ROOT).as_posix()}
            summary = clean_summary([fields.get("description"), fields.get("summary"), fields.get("zone_type")])
            if summary:
                place_row["summary"] = summary
            yield place_row


def spec_items():
    for path in sorted((ROOT / "floors").glob("floor-*/items/*.md")):
        yield from spec_entry(path, "common", floor=True)
    for path in sorted((ROOT / "systems/items").rglob("*.md")):
        yield from spec_entry(path, "common", floor=False)


def spec_entry(path, scope, *, floor):
    if floor and path.parent.name.startswith("floor-") and path.name != "boss.md":
        return
    fields = frontmatter(path)
    for kind, identifiers in CATEGORIES.items():
        key = next((fields.get(name) for name in identifiers if fields.get(name)), None)
        if not key:
            continue
        translations = {locale: name for locale, name in (
            ("zh-Hant", fields.get("name_zh") or fields.get("title_zh") or fields.get("name")),
            ("en", fields.get("name_en") or fields.get("title_en")),
            ("ja", fields.get("name_ja") or fields.get("title_ja")),
        ) if name}
        if translations:
            entry = {
                "id": key, "scope": scope, "kind": kind, "text": translations,
                "source": path.relative_to(ROOT).as_posix(),
            }
            summary = spec_summary(kind, fields)
            if summary:
                entry["summary"] = summary
            yield entry
        return


def build_catalog(official):
    refs = references(official)
    discovered = {}
    for row in inventory():
        discovered[row["scope"], row["kind"], row["id"], row["source"]] = row
    floors = parse_index()
    return {
        "version": 1,
        "locales": LANGUAGES,
        "floors": {f"floor{n:03}": {"name": floor["name"], "keeper": floor["keeper"]}
                   for n, floor in sorted(floors.items())},
        "existingDictionaryScopes": [s for s in scopes() if (ROOT / path_for(s)).is_file()],
        "entries": [
            {**entry, "scope": key.split(".")[0], "references": refs[key]}
            for key, entry in sorted(official.items())
        ],
        "sources": [discovered[key] for key in sorted(discovered)],
    }


def generated_bundle(official):
    bundles = {locale: {} for locale in LANGUAGES}
    for key, entry in sorted(official.items()):
        if key.startswith(("common.", "canon.")):
            for locale, text in entry["text"].items():
                bundles[locale][key] = text
    return (
        "// 由 scripts/dictionary.py --build 產生，來源為 systems/dictionary。\n"
        "export const COMMON_LOCALES = " + dump(LANGUAGES).rstrip() + ";\n"
        "export const COMMON_BUNDLES = " + dump(bundles).rstrip() + ";\n"
    )


def validate_removals(official, base):
    old = {}
    files = subprocess.check_output(["git", "ls-tree", "-r", "--name-only", base, "--", "floors", SHARED.as_posix()], cwd=ROOT)
    paths = set(files.decode("utf-8").splitlines())
    for scope in scopes():
        path = path_for(scope).as_posix()
        if path in paths:
            text = subprocess.check_output(["git", "show", f"{base}:{path}"], cwd=ROOT)
            old.update(read_scope(scope, text.decode("utf-8"), validate_sources=False))
    removed = set(old) - set(official)
    for key, paths in references(removed).items():
        if key.startswith("canon.") or paths:
            raise ValueError(f"{key}: 已受保護或仍被引用，請標記廢止。引用：{', '.join(paths)}")


def apply_proposal(document):
    if not isinstance(document, dict) or document.get("version") != 1:
        raise ValueError("不支援的提案格式")
    change = document.get("change")
    if (not isinstance(change, dict) or not isinstance(change.get("reason"), str)
            or not change["reason"].strip() or len(change["reason"]) > 500
            or "before" not in change or "after" not in change):
        raise ValueError("提案須包含修改原因")
    scope = document.get("scope", "")
    path = ROOT / path_for(scope)
    if scope.startswith("floor") and not path.parent.is_dir():
        raise ValueError("請先建立並認領樓層規格目錄")
    entries = read_scope(scope)
    before, after = change.get("before"), change.get("after")
    for row in (before, after):
        if row is not None:
            validate(row, scope)
    if before == after or (before and after and before["id"] != after["id"]):
        raise ValueError("請保留已發布的識別碼並提供實際變更")
    key = (before or after)["id"]
    if entries.get(key) != before:
        raise ValueError(f"{key}: 已發布內容有變更，請重新載入後比對")
    if after is None:
        if scope == "canon" or references({key})[key]:
            raise ValueError(f"{key}: 已受保護或仍被引用，請標記廢止")
        del entries[key]
    else:
        entries[key] = after
    if path.is_symlink() or not path.resolve().is_relative_to(ROOT.resolve()):
        raise ValueError(f"拒絕寫入符號連結或倉庫外路徑：{path}")
    write_text_atomic(path, dump([entries[key] for key in sorted(entries)]))
    print(f"Updated {path.relative_to(ROOT).as_posix()}. Review the diff before submitting a PR.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    operation = parser.add_mutually_exclusive_group(required=True)
    operation.add_argument("--build", action="store_true")
    operation.add_argument("--check", action="store_true")
    operation.add_argument("--apply", type=Path, metavar="PROPOSAL")
    parser.add_argument("--base", help="核對刪除及受保護詞條的基準提交")
    args = parser.parse_args()
    if args.apply:
        apply_proposal(load(args.apply.read_text(encoding="utf-8-sig")))
        return
    official = {key: entry for scope in scopes() for key, entry in read_scope(scope).items()}
    if args.base:
        subprocess.run(["git", "rev-parse", "--verify", args.base + "^{commit}"], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
        validate_removals(official, args.base)
    catalog = build_catalog(official)
    bundle = generated_bundle(official)
    if args.build:
        write_text_atomic(ROOT / SITE / "catalog.json", json.dumps(catalog, ensure_ascii=False, separators=(",", ":")) + "\n")
        write_text_atomic(ROOT / BUNDLE, bundle)
        if (ROOT / SITE / "index.html").is_file():
            seo_stats = generate_dictionary_seo(ROOT, catalog)
            print(f"SEO/GEO: {seo_stats['locales']} locales, {seo_stats['categories']} category catalogs, terms.jsonld, Markdown companions.")
    else:
        bundle_path = ROOT / BUNDLE
        if not bundle_path.is_file():
            raise ValueError(f"找不到 {BUNDLE}，請先執行 python scripts/dictionary.py --build")
        if bundle_path.read_text(encoding="utf-8") != bundle:
            raise ValueError(f"{BUNDLE} 已落後，請執行 python scripts/dictionary.py --build")
    print(f"Dictionary: {len(catalog['floors'])} floors, {len(official)} entries, {len(catalog['sources'])} source records.")
    for kind, count in sorted(Counter(row["kind"] for row in catalog["sources"]).items()):
        print(f"  {kind}: {count}")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
