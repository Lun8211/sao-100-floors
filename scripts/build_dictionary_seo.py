"""Generate static crawlable SEO/GEO surfaces for the SAO 100 Floors Game Dictionary.

Zero external dependencies (Python stdlib only, UTF-8). Invoked by
`python scripts/dictionary.py --build` so GitHub Pages always ships:
  - docs/dictionary/index.html (hydrated zh-Hant master page)
  - docs/dictionary/en/index.html (static English edition)
  - docs/dictionary/ja/index.html (static Japanese edition)
  - docs/dictionary/{,en/,ja/}index.md (Markdown companions for AI agents)
  - docs/dictionary/terms.jsonld (standalone DefinedTermSet knowledge graph)
  - docs/dictionary/categories/<kind>/{index.html,index.md} (all 1,226+ entities)
"""
from __future__ import annotations

from collections import Counter
import hashlib
import html
import json
import os
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import quote

BASE_URL = "https://waterdolphinkiller.github.io/sao-100-floors"
REPO_URL = "https://github.com/waterdolphinkiller/sao-100-floors"
DICT_URL = f"{BASE_URL}/dictionary"
OG_IMAGE = f"{BASE_URL}/og-image.jpg"
FLOOR_SCOPE_RE = re.compile(r"floor(?:00[1-9]|0[1-9][0-9]|100)")

LOCALE_META = {
    "zh-Hant": {
        "path": "/",
        "rel_root": "../",
        "asset": "./",
        "home": "../",
        "og_locale": "zh_TW",
        "title": "遊戲詞典｜艾恩葛朗特百層三語術語庫・SAO 100 Floors",
        "short_title": "遊戲詞典",
        "brand": "百層觀測站",
        "heading": "遊戲詞典",
        "eyebrow": "CARDINAL LEXICON · N05",
        "description": "查詢艾恩葛朗特 100 層繁體中文、英文與日文遊戲詞條、原著錨點、Boss、NPC、道具、地點、任務與技能術語，並提出經審核的翻譯 PR 提案。",
        "intro": "查詢全塔術語、樓層資料與遊戲介面翻譯。",
        "archive_title": "完整靜態詞條索引與資料分類",
        "archive_desc": "以下詞條於建站時由倉庫原始資料預先渲染，無須 JavaScript 即可完整檢索與引用；覆蓋全塔共用介面、原著錨點及 8 大遊戲實體分類。",
        "categories_title": "遊戲實體分類總表",
        "official_title": "正式發布詞條（全塔共用與原著錨點）",
        "faq_title": "常見問題（FAQ）",
        "md_label": "Markdown 純文字索引",
        "jsonld_label": "JSON-LD 知識圖譜",
        "back_dict": "返回互動詞典",
        "view_all": "檢視全部",
        "col_id": "識別碼",
        "col_zh": "繁體中文",
        "col_en": "English",
        "col_ja": "日本語",
        "col_floor": "所屬範圍",
        "col_source": "來源",
        "col_action": "提案",
        "propose_edit": "編輯提案",
        "missing": "待譯",
        "records": "筆紀錄",
        "en_cov": "EN 覆蓋",
        "ja_cov": "JA 覆蓋",
        "filter_placeholder": "篩選名稱、識別碼或樓層…",
        "scope_common": "全塔共用",
        "scope_canon": "原著錨點",
        "scope_floor": "第 {n} 層",
        "faqs": [
            (
                "SAO 100 Floors 遊戲詞典收錄哪些詞條與資料？",
                "詞典整合全塔共用介面字串（common）、受保護的原著錨點術語（canon）與單層字典（floor-NNN），並自動索引 100 個樓層、Boss、NPC、道具／裝備、地點、任務、技能與公會來源紀錄，支援繁體中文、英文與日文查詢。",
            ),
            (
                "「全塔共用」、「原著錨點」與「樓層詞條」有什麼差別？",
                "common. 前綴供跨層選單與共用系統使用，由維護者審核；canon. 前綴為受保護的原著錨點，須附倉庫來源並禁止刪除；floorNNN. 前綴由各層層主與協作者維護，只影響該樓層內容，路徑與前綴會由 CI 自動驗證。",
            ),
            (
                "「轉移門／転移門」或「安全圈／圏内」等原著譯名如何維持一致？",
                "統一以 systems/dictionary/canon.json 為單一資料源，並搭配 glossary-rules.json 記錄常見誤譯變體（例如「傳送門」、「安全區」）。PR 提交時 CI 會執行 glossary_lint.py --warn 提示非一致寫法，不阻斷早期創作，同時幫助全塔逐步統一。",
            ),
            (
                "不會使用 Git 或命令列，怎麼補譯缺少的英文或日文？",
                "在詞典篩選「缺 EN」或「缺 JA」，點選詞條按「提出修改」或「以此來源新增詞條」，填完譯文與修改原因後即可點擊「送出 GitHub 提案（免指令）」自動預填 Issue，或按「在 GitHub 網頁編輯」直接開網頁版 PR。",
            ),
            (
                "開發新樓層的 3D 介面時，怎麼接入共用三語執行期（N05）？",
                "引入 docs/shared/i18n/i18n.mjs 並合併 docs/shared/i18n/common.mjs 與本層字典，介面節點標記 data-i18n、data-i18n-label 或使用 t('識別碼') 即可即時切換三語，並預設依 ?lang=、呼叫端偏好、本機偏好、瀏覽器語言與繁中順序解析。",
            ),
            (
                "專案早期資料一直修改、改名或刪除，詞典會不會出現過期或壞連結？",
                "不會。倉庫來源紀錄會在每次推送至 main 及每 6 小時 GitHub Pages 排程自動重掃重建，過期分類目錄也會先清空再生成；8 大分類總表避免產生大量單筆 stub 頁造成 404，而仍被程式碼靜態引用的正式詞條須先標記廢止才能移除。",
            ),
        ],
    },
    "en": {
        "path": "/en/",
        "rel_root": "../../",
        "asset": "../",
        "home": "../../en/",
        "og_locale": "en_US",
        "title": "Game Dictionary | Aincrad Trilingual Glossary · SAO 100 Floors",
        "short_title": "Game Dictionary",
        "brand": "Tower Observatory",
        "heading": "Game dictionary",
        "eyebrow": "CARDINAL LEXICON · N05",
        "description": "Search Traditional Chinese, English, and Japanese terminology, canon anchors, bosses, NPCs, items, places, quests, skills, and guilds across all 100 floors of SAO 100 Floors.",
        "intro": "Browse tower terminology, floor records, and interface translations.",
        "archive_title": "Static Glossary Index & Entity Catalogs",
        "archive_desc": "Pre-rendered at build time from repository specifications so crawlers and readers can inspect every canon anchor, shared UI key, and entity category without JavaScript.",
        "categories_title": "Entity Category Tables",
        "official_title": "Published Entries (Tower-Wide & Canon Anchors)",
        "faq_title": "Frequently Asked Questions",
        "md_label": "Markdown companion",
        "jsonld_label": "JSON-LD graph",
        "back_dict": "Back to interactive dictionary",
        "view_all": "View all",
        "col_id": "Entry ID",
        "col_zh": "繁體中文",
        "col_en": "English",
        "col_ja": "日本語",
        "col_floor": "Scope",
        "col_source": "Source",
        "col_action": "Contribute",
        "propose_edit": "Propose edit",
        "missing": "Missing",
        "records": "records",
        "en_cov": "EN coverage",
        "ja_cov": "JA coverage",
        "filter_placeholder": "Filter by name, ID, or floor…",
        "scope_common": "Tower-wide",
        "scope_canon": "Canon anchor",
        "scope_floor": "Floor {n}",
        "faqs": [
            (
                "What terms and data are included in the SAO 100 Floors Game Dictionary?",
                "It combines tower-wide UI strings (common), protected canon anchors (canon), and per-floor dictionaries with an auto-built index of 100 floors, bosses, NPCs, items, locations, quests, skills, and guilds in Traditional Chinese, English, and Japanese.",
            ),
            (
                "What is the difference between tower-wide, canon anchor, and floor entries?",
                "common. keys power shared menus and systems reviewed by maintainers; canon. keys are protected lore terms requiring a repository source citation and cannot be deleted; floorNNN. keys belong to their floor keeper and are validated automatically by CI.",
            ),
            (
                "How are canon terms like Teleport Gate or Safe Zone kept consistent across floors?",
                "systems/dictionary/canon.json acts as the single source of truth alongside variant patterns in glossary-rules.json. On pull requests, CI runs glossary_lint.py --warn to gently flag inconsistent variants without blocking early-stage writing.",
            ),
            (
                "Can I submit missing English or Japanese translations without using Git or a CLI?",
                "Yes. Filter by missing EN or JA, open an entry, add your translation and reason, then click Submit on GitHub (No CLI) to open a pre-filled Issue or Edit JSON on GitHub to create a browser-based pull request directly.",
            ),
            (
                "How do I connect a new 3D floor UI to the shared N05 trilingual runtime?",
                "Import docs/shared/i18n/i18n.mjs, merge docs/shared/i18n/common.mjs with your floor dictionary, and mark DOM nodes with data-i18n / data-i18n-label or call t('key'). Locale resolves in order: ?lang=, caller preference, localStorage, browser language, then zh-Hant.",
            ),
            (
                "Will frequent early-stage renames or deletions break the dictionary?",
                "No. Repository source records rebuild automatically on every push to main and every 6 hours on GitHub Pages, stale category folders are cleared before regeneration, and entries still referenced in code must be marked deprecated before removal.",
            ),
        ],
    },
    "ja": {
        "path": "/ja/",
        "rel_root": "../../",
        "asset": "../",
        "home": "../../ja/",
        "og_locale": "ja_JP",
        "title": "ゲーム辞典｜アインクラッド100層 多言語用語集・SAO 100 Floors",
        "short_title": "ゲーム辞典",
        "brand": "百層観測所",
        "heading": "ゲーム辞典",
        "eyebrow": "CARDINAL LEXICON · N05",
        "description": "SAO 100 Floors の全100層における繁体字中国語・英語・日本語のゲーム用語、原作準拠アンカー、ボス、NPC、アイテム、場所、クエスト、スキル、ギルドを検索・翻訳提案できる公式辞典です。",
        "intro": "全層共通の用語、各層の資料、ゲーム画面の翻訳を検索できます。",
        "archive_title": "静的用語インデックス・カテゴリ別一覧",
        "archive_desc": "ビルド時にリポジトリ資料から事前レンダリングされており、JavaScript 無効環境や検索エンジン・AIクローラーからもすべての公開項目とカテゴリ一覧を参照できます。",
        "categories_title": "ゲーム要素カテゴリ別一覧",
        "official_title": "公開済み項目（全層共通・原作準拠）",
        "faq_title": "よくある質問（FAQ）",
        "md_label": "Markdown 版",
        "jsonld_label": "JSON-LD グラフ",
        "back_dict": "インタラクティブ辞典へ戻る",
        "view_all": "一覧を見る",
        "col_id": "項目ID",
        "col_zh": "繁體中文",
        "col_en": "English",
        "col_ja": "日本語",
        "col_floor": "対象範囲",
        "col_source": "出典",
        "col_action": "提案",
        "propose_edit": "編集提案",
        "missing": "未登録",
        "records": "件",
        "en_cov": "EN 対応率",
        "ja_cov": "JA 対応率",
        "filter_placeholder": "名称・ID・階層で絞り込み…",
        "scope_common": "全層共通",
        "scope_canon": "原作準拠",
        "scope_floor": "第{n}層",
        "faqs": [
            (
                "SAO 100 Floors ゲーム辞典にはどの用語や資料が収録されていますか？",
                "全層共通の画面テキスト（common）、保護された原作準拠アンカー（canon）、各層の辞典データに加え、100層・ボス・NPC・アイテム・場所・クエスト・スキル・ギルドのリポジトリ資料を繁中・英語・日本語で自動索引化しています。",
            ),
            (
                "「全層共通」「原作準拠」「各層項目」の違いは何ですか？",
                "common. は全層共通のUI文字列（メンテナー審査）、canon. は出典必須・削除禁止の原作準拠用語、floorNNN. は各層の担当者と協力者が管理する層固有項目で、プレフィックスとパスは CI で自動検証されます。",
            ),
            (
                "「転移門」や「圏内」などの原作表記はどのように統一されていますか？",
                "systems/dictionary/canon.json を単一の基準とし、glossary-rules.json に揺れやすい表記を記録しています。PR では glossary_lint.py --warn が非ブロッキングで警告を出し、初期開発を止めずに表記統一を支援します。",
            ),
            (
                "Git やコマンドラインを使わずに不足している日本語・英語訳を提案できますか？",
                "はい。「日本語の訳が未登録」などで絞り込み、訳文と変更理由を入力して「GitHubで提案を送信（CLI不要）」から自動入力された Issue を開くか、「GitHub上でJSONを編集」からブラウザだけで PR を作成できます。",
            ),
            (
                "新しい層の 3D 画面を共通多言語ランタイム（N05）に接続する方法は？",
                "docs/shared/i18n/i18n.mjs を読み込み、common.mjs と層固有辞典を統合して data-i18n 属性や t('ID') を使うだけで3言語に即時切り替えできます。言語優先順は ?lang=、呼び出し側の設定、ローカル保存、ブラウザ言語、繁中です。",
            ),
            (
                "開発初期で資料の編集や削除が頻繁に起きても、辞典は壊れませんか？",
                "壊れません。リポジトリ資料は main への push および6時間ごとの Pages ビルドで自動再生成され、古いカテゴリフォルダも先に清掃されます。コードから参照中の公開項目は廃止マークを付けてから削除する安全設計です。",
            ),
        ],
    },
}

CATEGORY_META = {
    "floor": ("樓層總覽", "Floors", "階層一覧", "全 100 層名稱、層主與原著錨點索引"),
    "boss": ("守層首領", "Floor Bosses", "フロアボス", "各層首領名稱與來源規格"),
    "npc": ("NPC／角色", "NPCs & Characters", "NPC・キャラクター", "全塔角色與居民索引"),
    "item": ("道具／裝備", "Items & Equipment", "アイテム・装備", "武器、結晶、素材與道具索引"),
    "place": ("地點／區域", "Locations & Zones", "場所・エリア", "城鎮、迷宮區與地標清單"),
    "quest": ("任務", "Quests", "クエスト", "主線與支線任務條目"),
    "skill": ("技能／劍技", "Skills & Sword Skills", "スキル・ソードスキル", "戰鬥與生活技能條目"),
    "guild": ("公會", "Guilds", "ギルド", "登場公會與組織條目"),
}

CATEGORY_ORDER = ("floor", "boss", "npc", "item", "place", "quest", "skill", "guild")


def _safe_jsonld(data: dict) -> str:
    return (
        json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        .replace("<", "\\u003c")
        .replace(">", "\\u003e")
        .replace("\u2028", "\\u2028")
        .replace("\u2029", "\\u2029")
    )


def _md_cell(value: str) -> str:
    return re.sub(r"\r\n|\r|\n", " ", str(value)).replace("|", "\\|").replace("`", "&#96;")


def _md_code_span(value: str) -> str:
    clean = re.sub(r"\r\n|\r|\n", " ", str(value)).replace("|", "\\|")
    longest = max((len(m.group(0)) for m in re.finditer(r"`+", clean)), default=0)
    fence = "`" * (longest + 1)
    pad = " " if clean.startswith("`") or clean.endswith("`") else ""
    return f"{fence}{pad}{clean}{pad}{fence}"


def _write_text_atomic(path: Path, text: str) -> None:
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


def _replace_marker(text: str, marker: str, inner: str) -> str:
    pattern = re.compile(rf"(<!-- {re.escape(marker)}_START -->).*?(<!-- {re.escape(marker)}_END -->)", re.S)
    if not pattern.search(text):
        raise ValueError(f"Missing marker pair {marker} in docs/dictionary/index.html")
    return pattern.sub(lambda m: f"{m.group(1)}\n{inner}\n{m.group(2)}", text, count=1)


def _scope_label(scope: str, locale: str) -> str:
    meta = LOCALE_META[locale]
    if scope == "common":
        return meta["scope_common"]
    if scope == "canon":
        return meta["scope_canon"]
    if FLOOR_SCOPE_RE.fullmatch(scope):
        return meta["scope_floor"].format(n=int(scope[5:]))
    return scope


def _cat_label(kind: str, locale: str) -> str:
    row = CATEGORY_META.get(kind, (kind, kind, kind, ""))
    return row[0] if locale == "zh-Hant" else row[1] if locale == "en" else row[2]


def _entry_name(row: dict, locale: str) -> str:
    text = row.get("text") or {}
    return text.get(locale) or text.get("zh-Hant") or text.get("en") or text.get("ja") or row.get("id", "")


def _source_url(source: str) -> str:
    file_part, _, line = source.partition("#")
    encoded = "/".join(quote(seg, safe="") for seg in file_part.split("/"))
    return f"{REPO_URL}/blob/main/{encoded}" + (f"#{quote(line, safe='')}" if line else "")


def _coverage_stats(catalog: dict) -> dict:
    entries = catalog["entries"]
    sources = catalog["sources"]
    all_rows = entries + sources
    total = len(all_rows) or 1
    by_kind = Counter(row["kind"] for row in sources)
    return {
        "entries": len(entries),
        "sources": len(sources),
        "floors": len(catalog["floors"]),
        "total": len(all_rows),
        "entries_en": sum(1 for r in entries if (r.get("text") or {}).get("en")),
        "entries_ja": sum(1 for r in entries if (r.get("text") or {}).get("ja")),
        "sources_en": sum(1 for r in sources if (r.get("text") or {}).get("en")),
        "sources_ja": sum(1 for r in sources if (r.get("text") or {}).get("ja")),
        "zh_pct": round(100 * sum(1 for r in all_rows if (r.get("text") or {}).get("zh-Hant")) / total),
        "en_pct": round(100 * sum(1 for r in all_rows if (r.get("text") or {}).get("en")) / total),
        "ja_pct": round(100 * sum(1 for r in all_rows if (r.get("text") or {}).get("ja")) / total),
        "by_kind": dict(by_kind),
    }


def _existing_floor_dirs(root: Path | None) -> set[str]:
    if not root or not (root / "floors").is_dir():
        return set()
    return {
        f"floor{p.name[6:]}"
        for p in (root / "floors").iterdir()
        if p.is_dir() and re.fullmatch(r"floor-\d{3}", p.name)
    }


def build_terms_jsonld(catalog: dict, root: Path | None = None) -> dict:
    """Standalone machine-readable DefinedTermSet knowledge graph (closed @id).

    Links dynamically to immutable floor-NNN spine hubs and creature-library only when
    those directories exist on disk, avoiding hardcoded draft IDs during early iteration.
    """
    set_id = f"{DICT_URL}/terms.jsonld#termset"
    has_creatures = bool(root and (root / "docs" / "creature-library" / "index.html").is_file())
    has_floors_enc = bool(root and (root / "floors").is_dir())
    related_nodes = []
    related_refs = []
    if has_floors_enc:
        fid = f"{BASE_URL}/floors/#collection"
        related_nodes.append({
            "@type": "CollectionPage",
            "@id": fid,
            "name": "SAO 100 Floors Encyclopedia",
            "url": f"{BASE_URL}/floors/",
        })
        related_refs.append({"@id": fid})
    if has_creatures:
        cid = f"{BASE_URL}/creature-library/#catalog"
        related_nodes.append({
            "@type": "CollectionPage",
            "@id": cid,
            "name": "ACL Aincrad Creature Library",
            "url": f"{BASE_URL}/creature-library/",
        })
        related_refs.append({"@id": cid})

    terms = []
    for entry in catalog["entries"]:
        text = entry.get("text") or {}
        desc = entry.get("description") or {}
        alt_names = []
        for code in ("zh-Hant", "en", "ja"):
            val = text.get(code)
            if val and val not in alt_names:
                alt_names.append(val)
        term_node = {
            "@type": "DefinedTerm",
            "@id": f"{DICT_URL}/terms.jsonld#term-{entry['id']}",
            "termCode": entry["id"],
            "name": text.get("zh-Hant") or entry["id"],
            "alternateName": alt_names,
            "inDefinedTermSet": {"@id": set_id},
        }
        primary_desc = desc.get("zh-Hant") or desc.get("en") or desc.get("ja")
        if primary_desc:
            term_node["description"] = primary_desc
        if entry.get("source"):
            term_node["sameAs"] = _source_url(entry["source"])
        terms.append(term_node)

    termset = {
        "@type": "DefinedTermSet",
        "@id": set_id,
        "name": "SAO 100 Floors Trilingual Game Dictionary",
        "alternateName": ["遊戲詞典", "Game Dictionary", "ゲーム辞典"],
        "description": (
            f"Trilingual (zh-Hant / en / ja) glossary covering {len(catalog['entries'])} "
            f"published UI & canon terms and {len(catalog['sources'])} repository entity records "
            f"across {len(catalog['floors'])} floors of Aincrad."
        ),
        "url": f"{DICT_URL}/",
        "inLanguage": ["zh-Hant", "en", "ja"],
        "license": "https://creativecommons.org/licenses/by-sa/4.0/",
        "hasDefinedTerm": [{"@id": t["@id"]} for t in terms],
    }
    if related_refs:
        termset["isPartOf"] = related_refs

    return {
        "@context": "https://schema.org",
        "@graph": [
            termset,
            *related_nodes,
            *terms,
        ],
    }


def _page_jsonld(catalog: dict, locale: str) -> dict:
    meta = LOCALE_META[locale]
    page_url = f"{DICT_URL}{meta['path']}"
    site_id = f"{BASE_URL}/#website"
    org_id = f"{BASE_URL}/#org"
    page_id = f"{page_url}#webpage"
    crumb_id = f"{page_url}#breadcrumb"
    set_id = f"{page_url}#termset"
    ds_id = f"{page_url}#dataset"
    faq_id = f"{page_url}#faq"

    term_nodes = []
    for entry in catalog["entries"]:
        text = entry.get("text") or {}
        desc = entry.get("description") or {}
        primary_name = text.get(locale) or text.get("zh-Hant") or entry["id"]
        alt_names = [text[c] for c in ("zh-Hant", "en", "ja") if text.get(c) and text[c] != primary_name]
        node = {
            "@type": "DefinedTerm",
            "@id": f"{page_url}#term-{entry['id']}",
            "termCode": entry["id"],
            "name": primary_name,
            "inDefinedTermSet": {"@id": set_id},
        }
        if alt_names:
            node["alternateName"] = list(dict.fromkeys(alt_names))
        d_val = desc.get(locale) or desc.get("zh-Hant") or desc.get("en") or desc.get("ja")
        if d_val:
            node["description"] = d_val
        if entry.get("source"):
            node["sameAs"] = _source_url(entry["source"])
        term_nodes.append(node)

    home_url = f"{BASE_URL}/" if locale == "zh-Hant" else f"{BASE_URL}/{locale}/"
    return {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "Organization",
                "@id": org_id,
                "name": "SAO 100 Floors",
                "url": f"{BASE_URL}/",
                "sameAs": [REPO_URL],
            },
            {
                "@type": "WebSite",
                "@id": site_id,
                "name": "SAO 100 Floors",
                "url": f"{BASE_URL}/",
                "publisher": {"@id": org_id},
                "url": page_url,
                "inLanguage": ["zh-Hant", "en", "ja"],
            },
            {
                "@type": "BreadcrumbList",
                "@id": crumb_id,
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": meta["brand"], "item": home_url},
                    {"@type": "ListItem", "position": 2, "name": meta["short_title"], "item": page_url},
                ],
            },
            {
                "@type": "DefinedTermSet",
                "@id": set_id,
                "name": meta["title"],
                "description": meta["description"],
                "url": page_url,
                "url": page_url,
                "inLanguage": ["zh-Hant", "en", "ja"],
                "license": "https://creativecommons.org/licenses/by-sa/4.0/",
                "hasDefinedTerm": [{"@id": n["@id"]} for n in term_nodes],
            },
            *term_nodes,
            {
                "@type": "Dataset",
                "@id": ds_id,
                "name": f"SAO 100 Floors Dictionary Index ({locale})",
                "description": meta["description"],
                "url": page_url,
                "url": page_url,
                "inLanguage": ["zh-Hant", "en", "ja"],
                "license": "https://creativecommons.org/licenses/by-sa/4.0/",
                "isAccessibleForFree": True,
                "creator": {"@id": org_id},
                "distribution": [
                    {
                        "@type": "DataDownload",
                        "encodingFormat": "application/json",
                        "contentUrl": f"{DICT_URL}/catalog.json",
                    },
                    {
                        "@type": "DataDownload",
                        "encodingFormat": "application/ld+json",
                        "contentUrl": f"{DICT_URL}/terms.jsonld",
                    },
                ],
            },
            {
                "@type": "FAQPage",
                "@id": faq_id,
                "inLanguage": locale,
                "mainEntity": [
                    {
                        "@type": "Question",
                        "name": q,
                        "acceptedAnswer": {"@type": "Answer", "text": a},
                    }
                    for q, a in meta["faqs"]
                ],
            },
            {
                "@type": "WebPage",
                "@id": page_id,
                "url": page_url,
                "name": meta["title"],
                "description": meta["description"],
                "inLanguage": locale,
                "isPartOf": {"@id": site_id},
                "breadcrumb": {"@id": crumb_id},
                "mainEntity": {"@id": set_id},
                "about": {"@id": ds_id},
                "hasPart": [{"@id": faq_id}],
            },
        ],
    }


def _static_head_meta(locale: str) -> str:
    meta = LOCALE_META[locale]
    page_url = f"{DICT_URL}{meta['path']}"
    md_url = f"{page_url}index.md"
    return "\n".join([
        f'  <meta name="description" content="{html.escape(meta["description"], quote=True)}">',
        '  <meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large">',
        f'  <title>{html.escape(meta["title"])}</title>',
        f'  <link rel="canonical" href="{page_url}">',
        f'  <link rel="alternate" hreflang="zh-Hant" href="{DICT_URL}/">',
        f'  <link rel="alternate" hreflang="en" href="{DICT_URL}/en/">',
        f'  <link rel="alternate" hreflang="ja" href="{DICT_URL}/ja/">',
        f'  <link rel="alternate" hreflang="x-default" href="{DICT_URL}/">',
        f'  <link rel="alternate" type="text/markdown" href="{md_url}">',
        f'  <link rel="alternate" type="application/ld+json" href="{DICT_URL}/terms.jsonld">',
        f'  <link rel="describedby" href="{BASE_URL}/llms.txt">',
        f'  <meta property="og:type" content="website">',
        f'  <meta property="og:site_name" content="SAO 100 Floors">',
        f'  <meta property="og:locale" content="{meta["og_locale"]}">',
        f'  <meta property="og:title" content="{html.escape(meta["title"], quote=True)}">',
        f'  <meta property="og:description" content="{html.escape(meta["description"], quote=True)}">',
        f'  <meta property="og:url" content="{page_url}">',
        f'  <meta property="og:image" content="{OG_IMAGE}">',
        '  <meta name="twitter:card" content="summary_large_image">',
        f'  <meta name="twitter:title" content="{html.escape(meta["title"], quote=True)}">',
        f'  <meta name="twitter:description" content="{html.escape(meta["description"], quote=True)}">',
        f'  <meta name="twitter:image" content="{OG_IMAGE}">',
    ])


def _static_archive_html(catalog: dict, locale: str) -> str:
    meta = LOCALE_META[locale]
    stats = _coverage_stats(catalog)
    cat_prefix = f"{meta['asset']}categories/"
    dict_prefix = meta["asset"]

    cat_cards = []
    for kind in CATEGORY_ORDER:
        rows = [r for r in catalog["sources"] if r["kind"] == kind]
        if not rows:
            continue
        en_n = sum(1 for r in rows if (r.get("text") or {}).get("en"))
        ja_n = sum(1 for r in rows if (r.get("text") or {}).get("ja"))
        en_p = round(100 * en_n / len(rows))
        ja_p = round(100 * ja_n / len(rows))
        cat_cards.append(
            f'<a class="seo-cat-card" href="{cat_prefix}{kind}/">'
            f'<span class="seo-cat-code">{kind.upper()}</span>'
            f'<strong>{html.escape(_cat_label(kind, locale))}</strong>'
            f'<span class="seo-cat-meta">{len(rows)} {html.escape(meta["records"])} · EN {en_p}% · JA {ja_p}%</span>'
            f'</a>'
        )

    entry_cards = []
    for entry in catalog["entries"]:
        text = entry.get("text") or {}
        desc = entry.get("description") or {}
        title = _entry_name(entry, locale)
        scope_text = _scope_label(entry["scope"], locale)
        src_html = (
            f'<a href="{html.escape(_source_url(entry["source"]), quote=True)}" target="_blank" rel="noopener">{html.escape(entry["source"])}</a>'
            if entry.get("source")
            else "—"
        )
        pairs = []
        for code, lbl in (("zh-Hant", "繁中"), ("en", "EN"), ("ja", "JA")):
            if text.get(code):
                d_txt = f' — {html.escape(desc[code])}' if desc.get(code) else ""
                pairs.append(
                    f'<dt>{lbl}</dt><dd lang="{code}"><strong>{html.escape(text[code])}</strong>{d_txt}</dd>'
                )
        entry_cards.append(
            f'<article class="seo-term" id="seo-term-{html.escape(entry["id"], quote=True)}">'
            f'<div class="seo-term-head">'
            f'<a class="seo-term-title" href="{dict_prefix}?entry={quote(entry["id"], safe="")}" lang="{locale}">{html.escape(title)}</a>'
            f'<span class="seo-term-id">{html.escape(entry["id"])}</span>'
            f'<span class="seo-term-scope">{html.escape(scope_text)}</span>'
            f'</div>'
            f'<dl>{"".join(pairs)}</dl>'
            f'<p class="seo-term-src">{html.escape(meta["col_source"])}: {src_html}</p>'
            f'</article>'
        )

    faq_items = "".join(
        f'<details><summary>{html.escape(q)}</summary><p>{html.escape(a)}</p></details>'
        for q, a in meta["faqs"]
    )
    return (
        f'<section class="seo-archive glass-panel" aria-labelledby="seo-archive-title">\n'
        f'  <div class="seo-archive-head">\n'
        f'    <div>\n'
        f'      <p class="eyebrow">STATIC INDEX · SEO &amp; GEO</p>\n'
        f'      <h2 id="seo-archive-title">{html.escape(meta["archive_title"])}</h2>\n'
        f'      <p class="muted">{html.escape(meta["archive_desc"])}</p>\n'
        f'    </div>\n'
        f'    <div class="seo-machine-links">\n'
        f'      <a href="./index.md" class="chip-link">{html.escape(meta["md_label"])}</a>\n'
        f'      <a href="{meta["asset"]}terms.jsonld" class="chip-link">{html.escape(meta["jsonld_label"])}</a>\n'
        f'      <a href="{meta["asset"]}catalog.json" class="chip-link">catalog.json</a>\n'
        f'    </div>\n'
        f'  </div>\n'
        f'  <h3 class="seo-subhead">{html.escape(meta["categories_title"])} ({stats["sources"]})</h3>\n'
        f'  <div class="seo-cat-grid">{"".join(cat_cards)}</div>\n'
        f'  <h3 class="seo-subhead">{html.escape(meta["official_title"])} ({stats["entries"]})</h3>\n'
        f'  <div class="seo-term-grid">{"".join(entry_cards)}</div>\n'
        f'  <div class="seo-faq">\n'
        f'    <h3 class="seo-subhead">{html.escape(meta["faq_title"])}</h3>\n'
        f'    <div class="seo-faq-grid">{faq_items}</div>\n'
        f'  </div>\n'
        f'</section>'
    )


def _markdown_companion(catalog: dict, locale: str) -> str:
    meta = LOCALE_META[locale]
    stats = _coverage_stats(catalog)
    page_url = f"{DICT_URL}{meta['path']}"
    lines = [
        f"# {meta['title']}",
        "",
        f"> {meta['description']}",
        "",
        f"Canonical URL: {page_url}",
        f"JSON-LD Knowledge Graph: {DICT_URL}/terms.jsonld",
        f"Machine Catalog JSON: {DICT_URL}/catalog.json",
        "",
        f"- Published entries: {stats['entries']} (EN {stats['entries_en']}/{stats['entries']}, JA {stats['entries_ja']}/{stats['entries']})",
        f"- Repository source records: {stats['sources']} across {stats['floors']} floors (EN {stats['sources_en']}/{stats['sources']}, JA {stats['sources_ja']}/{stats['sources']})",
        "",
        f"## {meta['categories_title']}",
        "",
    ]
    for kind in CATEGORY_ORDER:
        count = stats["by_kind"].get(kind, 0)
        if count:
            lines.append(f"- [{_cat_label(kind, locale)} ({count})]({DICT_URL}/categories/{kind}/) · [Markdown]({DICT_URL}/categories/{kind}/index.md)")
    lines.extend([
        "",
        f"## {meta['official_title']}",
        "",
        "| ID | 繁體中文 | English | 日本語 | Scope | Source |",
        "| :--- | :--- | :--- | :--- | :--- | :--- |",
    ])
    for entry in catalog["entries"]:
        t = entry.get("text") or {}
        src = f"[{_md_cell(entry['source'])}]({_source_url(entry['source'])})" if entry.get("source") else "—"
        lines.append(
            f"| {_md_code_span(entry['id'])} | {_md_cell(t.get('zh-Hant', '—'))} | {_md_cell(t.get('en', '—'))} | {_md_cell(t.get('ja', '—'))} | {_md_cell(_scope_label(entry['scope'], locale))} | {src} |"
        )
    lines.extend(["", f"## {meta['faq_title']}", ""])
    for q, a in meta["faqs"]:
        lines.extend([f"### {q}", "", a, ""])
    return "\n".join(lines).rstrip() + "\n"


def _render_locale_page(template: str, catalog: dict, locale: str) -> str:
    meta = LOCALE_META[locale]
    out = template
    out = re.sub(
        r"<html\b[^>]*>",
        f'<html lang="{locale}" data-preview-language="{locale}" data-dict-base="{meta["asset"]}" data-site-home="{meta["home"]}">',
        out,
        count=1,
    )
    out = re.sub(r'href="(?:\./|\.\./)style\.css"', f'href="{meta["asset"]}style.css"', out)
    out = re.sub(r'src="(?:\./|\.\./)dictionary\.mjs"', f'src="{meta["asset"]}dictionary.mjs"', out)
    out = re.sub(r'src="(?:\./|\.\./)dictionary-webmcp\.js"', f'src="{meta["asset"]}dictionary-webmcp.js"', out)
    out = re.sub(r'href="[^"]*"\s+id="home"', f'href="{meta["home"]}" id="home"', out)
    out = re.sub(
        r'(<h1\b[^>]*data-i18n="dictionary"[^>]*>).*?(</h1>)',
        lambda m: f'{m.group(1)}{html.escape(meta["heading"])}{m.group(2)}',
        out,
        count=1,
        flags=re.S,
    )
    out = re.sub(
        r'(<p\b[^>]*data-i18n="intro"[^>]*>).*?(</p>)',
        lambda m: f'{m.group(1)}{html.escape(meta["intro"])}{m.group(2)}',
        out,
        count=1,
        flags=re.S,
    )
    for code in ("zh-Hant", "en", "ja"):
        href = "./" if (locale == "zh-Hant" and code == "zh-Hant") else (
            f"./{code}/" if locale == "zh-Hant" else (
                "../" if code == "zh-Hant" else ("./" if code == locale else f"../{code}/")
            )
        )
        aria = ' aria-current="true"' if code == locale else ""
        label = {"zh-Hant": "繁體中文", "en": "English", "ja": "日本語"}[code]
        out = re.sub(
            rf'<a href="[^"]*" lang="{code}" data-locale="{code}"(?: aria-current="true")?>{re.escape(label)}</a>',
            f'<a href="{href}" lang="{code}" data-locale="{code}"{aria}>{label}</a>',
            out,
        )
    out = _replace_marker(out, "DICT_HEAD_META", _static_head_meta(locale))
    out = _replace_marker(
        out,
        "DICT_JSONLD",
        f'  <script type="application/ld+json">{_safe_jsonld(_page_jsonld(catalog, locale))}</script>',
    )
    out = _replace_marker(out, "DICT_SEO", _static_archive_html(catalog, locale))
    return out


def _category_html(kind: str, rows: list[dict], catalog: dict, valid_floors: set[str] | None = None) -> str:
    label_zh, label_en, label_ja, subtitle = CATEGORY_META.get(kind, (kind, kind, kind, ""))
    page_url = f"{DICT_URL}/categories/{kind}/"
    md_url = f"{page_url}index.md"
    title = f"{label_zh} · {label_en}｜遊戲詞典・SAO 100 Floors"
    desc = f"SAO 100 Floors {label_zh}（{label_en} / {label_ja}）完整三語索引，共 {len(rows)} 筆倉庫來源紀錄，支援即時篩選與翻譯提案。"
    en_n = sum(1 for r in rows if (r.get("text") or {}).get("en"))
    ja_n = sum(1 for r in rows if (r.get("text") or {}).get("ja"))
    en_pct = round(100 * en_n / (len(rows) or 1))
    ja_pct = round(100 * ja_n / (len(rows) or 1))

    set_id = f"{page_url}#termset"
    term_refs = []
    term_nodes = []
    seen_ids: set[str] = set()
    floor_nodes: dict[str, dict] = {}
    jsonld_limit = 80
    for r in rows[:jsonld_limit]:
        t = r.get("text") or {}
        name = t.get("zh-Hant") or t.get("en") or r["id"]
        scope = r.get("scope", "")
        base_tid = f"{page_url}#item-{quote(r['id'], safe='-_.')}"
        tid = base_tid
        if tid in seen_ids:
            digest = hashlib.sha1(f"{scope}|{r.get('source', '')}|{r['id']}".encode("utf-8")).hexdigest()[:8]
            tid = f"{base_tid}-{digest}"
            if tid in seen_ids:
                continue
        seen_ids.add(tid)
        alt = [t[c] for c in ("en", "ja") if t.get(c) and t[c] != name]
        node = {
            "@type": "DefinedTerm",
            "@id": tid,
            "termCode": r["id"],
            "name": name,
            "inDefinedTermSet": {"@id": set_id},
        }
        if alt:
            node["alternateName"] = alt
        if r.get("source"):
            node["sameAs"] = _source_url(r["source"])
        if valid_floors and FLOOR_SCOPE_RE.fullmatch(scope) and scope in valid_floors:
            floor_num = scope[5:]
            floor_id = f"{BASE_URL}/floors/floor-{floor_num}/#floor"
            if floor_id not in floor_nodes:
                floor_info = catalog.get("floors", {}).get(scope, {})
                floor_nodes[floor_id] = {
                    "@type": "Place",
                    "@id": floor_id,
                    "name": f"Floor {int(floor_num)}: {floor_info.get('name', '').strip()}".strip(": "),
                    "url": f"{BASE_URL}/floors/floor-{floor_num}/",
                }
            node["subjectOf"] = {"@id": floor_id}
        term_nodes.append(node)
        term_refs.append({"@id": tid})
    termset_desc = desc + (f"（JSON-LD 節錄前 {jsonld_limit} 筆，完整 {len(rows)} 筆見頁面表格與 Markdown 伴生檔。）" if len(rows) > jsonld_limit else "")

    jsonld = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "BreadcrumbList",
                "@id": f"{page_url}#breadcrumb",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "百層觀測站", "item": f"{BASE_URL}/"},
                    {"@type": "ListItem", "position": 2, "name": "遊戲詞典", "item": f"{DICT_URL}/"},
                    {"@type": "ListItem", "position": 3, "name": f"{label_zh} ({label_en})", "item": page_url},
                ],
            },
            {
                "@type": "DefinedTermSet",
                "@id": set_id,
                "name": f"{label_zh} · {label_en}",
                "description": termset_desc,
                "url": page_url,
                "inLanguage": ["zh-Hant", "en", "ja"],
                "license": "https://creativecommons.org/licenses/by-sa/4.0/",
                "hasDefinedTerm": term_refs,
            },
            *floor_nodes.values(),
            *term_nodes,
            {
                "@type": "WebPage",
                "@id": f"{page_url}#webpage",
                "url": page_url,
                "name": title,
                "description": desc,
                "inLanguage": "zh-Hant",
                "breadcrumb": {"@id": f"{page_url}#breadcrumb"},
                "mainEntity": {"@id": set_id},
            },
        ],
    }

    nav_pills = "".join(
        f'<a class="cat-pill{" active" if k == kind else ""}" href="../{k}/">{html.escape(CATEGORY_META[k][0])}</a>'
        for k in CATEGORY_ORDER
        if any(item["kind"] == k for item in catalog["sources"])
    )

    tr_rows = []
    for r in rows:
        t = r.get("text") or {}
        zh = t.get("zh-Hant") or ""
        en = t.get("en") or ""
        ja = t.get("ja") or ""
        scope = r["scope"]
        scope_disp = _scope_label(scope, "zh-Hant")
        if valid_floors and FLOOR_SCOPE_RE.fullmatch(scope) and scope in valid_floors:
            floor_num = scope[5:]
            scope_cell = f'<a href="../../../floors/floor-{floor_num}/" class="cat-floor-chip">{html.escape(scope_disp)}</a>'
        else:
            scope_cell = f'<span class="cat-floor-chip">{html.escape(scope_disp)}</span>'
        src = r.get("source") or ""
        src_cell = (
            f'<a href="{html.escape(_source_url(src), quote=True)}" target="_blank" rel="noopener">{html.escape(src)}</a>'
            if src else "—"
        )
        propose_href = f"../../?scope={quote(scope, safe='')}&kind={quote(kind, safe='')}&q={quote(r['id'], safe='')}"
        summary = r.get("summary") or ""
        hay = html.escape(f"{r['id']} {zh} {en} {ja} {scope_disp} {src} {summary}".lower(), quote=True)
        zh_cell = html.escape(zh) if zh else '<span class="miss">待譯</span>'
        if summary:
            zh_cell += f'<div class="cat-summary">{html.escape(summary)}</div>'
        en_cell = html.escape(en) if en else '<span class="miss">Missing</span>'
        ja_cell = html.escape(ja) if ja else '<span class="miss">待譯</span>'
        tr_rows.append(
            f'<tr data-filter="{hay}">'
            f'<td><code>{html.escape(r["id"])}</code></td>'
            f'<td lang="zh-Hant">{zh_cell}</td>'
            f'<td lang="en">{en_cell}</td>'
            f'<td lang="ja">{ja_cell}</td>'
            f'<td>{scope_cell}</td>'
            f'<td class="cat-src">{src_cell}</td>'
            f'<td><a class="cat-edit" href="{propose_href}">提案</a></td>'
            f'</tr>'
        )

    return f"""<!doctype html>
<html lang="zh-Hant">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="description" content="{html.escape(desc, quote=True)}">
  <meta name="robots" content="index,follow,max-snippet:-1,max-image-preview:large">
  <title>{html.escape(title)}</title>
  <link rel="canonical" href="{page_url}">
  <link rel="alternate" type="text/markdown" href="{md_url}">
  <link rel="describedby" href="{BASE_URL}/llms.txt">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="SAO 100 Floors">
  <meta property="og:title" content="{html.escape(title, quote=True)}">
  <meta property="og:description" content="{html.escape(desc, quote=True)}">
  <meta property="og:url" content="{page_url}">
  <meta property="og:image" content="{OG_IMAGE}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="stylesheet" href="../../style.css">
  <script type="application/ld+json">{_safe_jsonld(jsonld)}</script>
</head>
<body>
<header class="top">
  <div class="top-inner">
    <a href="../../../" class="brand">
      <span class="emblem" aria-hidden="true">
        <svg viewBox="0 0 28 28" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6">
          <path d="M14 2.5 25.5 14 14 25.5 2.5 14Z"/>
          <path d="M14 8 20 14 14 20 8 14Z" fill="currentColor" opacity=".2"/>
          <circle cx="14" cy="14" r="2.2" fill="currentColor" stroke="none"/>
        </svg>
      </span>
      <span class="brand-text"><strong>百層觀測站</strong><small>CARDINAL · N05</small></span>
    </a>
    <nav class="top-nav" aria-label="詞典導覽">
      <a class="chip-link" href="../../">← 返回互動詞典</a>
      <a class="chip-link" href="./index.md">Markdown</a>
    </nav>
  </div>
</header>
<main class="shell cat-page">
  <section class="hero glass-panel">
    <div class="cat-hero-row">
      <div>
        <p class="eyebrow">ENTITY CATALOG · {kind.upper()}</p>
        <h1>{html.escape(label_zh)} <span class="cat-sub-en">{html.escape(label_en)}</span></h1>
        <p class="hero-lead">{html.escape(subtitle)}（{html.escape(label_ja)}）</p>
      </div>
      <div class="cat-kpis">
        <div class="kpi-card"><span class="kpi-label">總筆數</span><strong class="kpi-value">{len(rows)}</strong></div>
        <div class="kpi-card"><span class="kpi-label">EN 覆蓋</span><strong class="kpi-value">{en_pct}%</strong></div>
        <div class="kpi-card"><span class="kpi-label">JA 覆蓋</span><strong class="kpi-value">{ja_pct}%</strong></div>
      </div>
    </div>
  </section>
  <nav class="cat-pills" aria-label="切換分類">{nav_pills}</nav>
  <section class="glass-panel cat-table-panel">
    <div class="cat-toolbar">
      <label class="search-shell">
        <svg class="search-ico" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="m13.5 13.5 3.5 3.5"/></svg>
        <span class="sr-only">篩選此分類</span>
        <input id="cat-filter" type="search" placeholder="篩選名稱、識別碼或樓層…">
      </label>
      <output id="cat-count" aria-live="polite">{len(rows)} / {len(rows)}</output>
    </div>
    <div class="table-scroll">
      <table class="cat-table">
        <thead>
          <tr><th>識別碼</th><th>繁體中文</th><th>English</th><th>日本語</th><th>範圍</th><th>來源</th><th>提案</th></tr>
        </thead>
        <tbody id="cat-body">
          {"".join(tr_rows)}
        </tbody>
      </table>
    </div>
  </section>
</main>
<script>
const q = document.getElementById('cat-filter');
const rows = [...document.querySelectorAll('#cat-body tr')];
const out = document.getElementById('cat-count');
q?.addEventListener('input', () => {{
  const v = q.value.trim().toLowerCase();
  let n = 0;
  for (const r of rows) {{
    const show = !v || r.dataset.filter.includes(v);
    r.hidden = !show;
    if (show) n++;
  }}
  out.textContent = n + ' / ' + rows.length;
}});
</script>
</body>
</html>
"""


def _category_md(kind: str, rows: list[dict]) -> str:
    label_zh, label_en, label_ja, subtitle = CATEGORY_META.get(kind, (kind, kind, kind, ""))
    page_url = f"{DICT_URL}/categories/{kind}/"
    lines = [
        f"# {label_zh} · {label_en} ({label_ja})",
        "",
        f"> {subtitle}. {len(rows)} repository records indexed.",
        "",
        f"Canonical URL: {page_url}",
        f"Interactive Dictionary: {DICT_URL}/?kind={kind}",
        "",
        "| ID | 繁體中文 | English | 日本語 | Scope | Source | Summary |",
        "| :--- | :--- | :--- | :--- | :--- | :--- | :--- |",
    ]
    for r in rows:
        t = r.get("text") or {}
        src = f"[{_md_cell(r['source'])}]({_source_url(r['source'])})" if r.get("source") else "—"
        summary = _md_cell(r.get("summary") or "—")
        lines.append(
            f"| {_md_code_span(r['id'])} | {_md_cell(t.get('zh-Hant', '—'))} | {_md_cell(t.get('en', '—'))} | {_md_cell(t.get('ja', '—'))} | {_md_cell(_scope_label(r['scope'], 'zh-Hant'))} | {src} | {summary} |"
        )
    return "\n".join(lines) + "\n"


def generate_dictionary_seo(root: Path, catalog: dict) -> dict[str, int]:
    """Write hydrated HTML, multi-locale static pages, Markdown companions, JSON-LD graph, and category hubs."""
    site = root / "docs" / "dictionary"
    template_path = site / "index.html"
    template = template_path.read_text(encoding="utf-8")

    # 1. Standalone DefinedTermSet JSON-LD graph (auto-links existing floor/creature hubs)
    _write_text_atomic(
        site / "terms.jsonld",
        json.dumps(build_terms_jsonld(catalog, root), ensure_ascii=False, indent=2) + "\n",
    )

    # 2. Multi-locale HTML + Markdown companions (zh-Hant in-place, en/ and ja/ generated)
    for locale in ("zh-Hant", "en", "ja"):
        out_dir = site if locale == "zh-Hant" else site / locale
        _write_text_atomic(out_dir / "index.html", _render_locale_page(template, catalog, locale))
        _write_text_atomic(out_dir / "index.md", _markdown_companion(catalog, locale))

    # 3. Category hub pages covering all 1,226+ source records without thin stubs.
    # Always wipe generated categories/ first so deleted categories never leave stale pages.
    valid_floors = _existing_floor_dirs(root)
    categories_root = site / "categories"
    if categories_root.is_symlink():
        raise ValueError(f"Refusing to remove symlinked directory: {categories_root}")
    if categories_root.exists():
        if not categories_root.resolve().is_relative_to(site.resolve()):
            raise ValueError(f"Unexpected categories path outside site root: {categories_root}")
        shutil.rmtree(categories_root)
    cat_count = 0
    for kind in CATEGORY_ORDER:
        rows = [r for r in catalog["sources"] if r["kind"] == kind]
        if not rows:
            continue
        out_dir = categories_root / kind
        _write_text_atomic(out_dir / "index.html", _category_html(kind, rows, catalog, valid_floors))
        _write_text_atomic(out_dir / "index.md", _category_md(kind, rows))
        cat_count += 1

    return {"locales": 3, "categories": cat_count}
