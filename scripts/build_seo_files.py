#!/usr/bin/env python3
"""
Zero-dependency CI SEO, GEO, Syndication & Structured-Data Engine for SAO 100 Floors.
Runs during GitHub Pages builds (after build_site_data.py, sync_builders.py, and
enrich_demos_seo.py) to keep every machine-readable surface strictly consistent:

  1. docs/sitemap.xml (hreflang triad, image/video extensions, creature-library,
     avatar library, near-weather, leaderboard, weekly archives, genuine git lastmod).
  2. docs/feed.xml (Atom 1.0) & docs/feed.json (JSON Feed 1.1) from real git log.
  3. docs/world-state.json (canonical machine-readable live tower snapshot).
  4. docs/llms.txt (spec-compliant v2.1 with Base URL:, no BOM) & docs/llms-full.txt.
  5. docs/index.html, docs/en/index.html, docs/ja/index.html:
     - Live static counts (title/meta/OG/Twitter/hero/KPI/filter/FAQ/archive).
     - Rebuilt unified Schema.org @graph JSON-LD (zero entity leaks, closed @id,
       same-origin VideoObject, live ItemList, Dataset, DataCatalog, VideoGame).
     - Synced SEO_DEMO_DIR & SEO_NOSCRIPT_FLOORS directories for non-JS crawlers.
  6. docs/index.md, docs/en/index.md, docs/ja/index.md live progress blocks.
  7. docs/shared/models/index.html live counts & crawlable <noscript> model catalog.
"""

from __future__ import annotations

import html
import json
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS = ROOT / "docs"
BASE_URL = "https://waterdolphinkiller.github.io/sao-100-floors"
REPO_URL = "https://github.com/waterdolphinkiller/sao-100-floors"
SEED_REPO_URL = "https://github.com/waterdolphinkiller/the-seed"
OG_IMAGE = f"{BASE_URL}/og-image.jpg"
TRAILER_URL = f"{BASE_URL}/media/sao-100-floors-trailer.mp4"
DEMOS_DIR = DOCS / "demos"
SHARED_DIR = DOCS / "shared"

PROTOTYPE_2D_FLOORS = {11}
EXCLUDED_HTML_RELS = {
    "404.html",
    "demos/floor-024/rival-review.html",
    "demos/floor-024/xi-review.html",
    "demos/floor-041/blockout.html",
    "demos/floor-074/world/tools/bake-impostors.html",
    "shared/aincrad-hud/tests/harness.html",
    "shared/sky/regress/index.html",
}

SAME_AS_URLS = [
    REPO_URL,
    SEED_REPO_URL,
    "https://discord.gg/B5aDevWKFs",
    "https://www.instagram.com/sao100floors/",
    "https://www.threads.com/@sao100floors",
    "https://www.facebook.com/sao100floors/",
    "https://x.com/sao100floors",
    "https://www.pinterest.com/sao100floors/",
    "https://www.youtube.com/@sao100floors",
]

INNOVATIONS_EN = [
    {
        "id": "neuro-symbolic-cardinal",
        "title": "Neuro-Symbolic Cardinal Engine & Live Spec Execution",
        "summary": "Deterministic world-state engine paired with json_schema enum-constrained LLM narration; Floor 049 reads boss.md and environment.yaml directly at runtime so quest flags alter boss mechanics.",
        "url": f"{BASE_URL}/tech-architecture.md#21-neuro-symbolic-data-driven-simulation-cardinal--link-start--floor-049",
    },
    {
        "id": "shared-sky-v03",
        "title": "Astronomically Transformed Shared Sky v0.3 & Near-Weather",
        "summary": "JST tower clock, Meeus sun/moon refraction (168s F001 vs 50s F100 sunset delay), JPL Horizons planets (Saturn rings), NASA 2001–2100 eclipses, rotated BSC5 star catalog, reduceFlicker guard, and near-weather precipitation.",
        "url": f"{BASE_URL}/demos/sky-lab/",
    },
    {
        "id": "vertical-labyrinth-alignment",
        "title": "Conical 3D Vertical Labyrinth Coordinate Alignment",
        "summary": "Cross-floor labyrinth tower and staircase exit coordinates across the tapering 10.0 km (F001) to 1.0 km (F100) floating castle.",
        "url": f"{REPO_URL}/blob/main/lore/world-charter.md",
    },
    {
        "id": "multi-engine-web3d",
        "title": "Multi-Engine Web3D Pipeline (WebGPU/TSL, Rapier3D, WebGL2, Meshopt PBR)",
        "summary": "One unified 1m world-spec running across Three.js WebGPU/TSL + Rapier3D (F084), native WebGL2 (F060), Cinema Contact AO (F041), Hunyuan3D Meshopt PBR + 14/14 L2 systems (F015), and SoundForge synth.",
        "url": f"{BASE_URL}/tech-architecture.md#24-multi-engine-web3d-pipeline--shared-tower-labs",
    },
    {
        "id": "ai-integration-contracts",
        "title": "AI-Native Integration Contracts & Versioned ACL Catalog",
        "summary": "Machine-verifiable shared-system S/X tables (validate_integration.py --json), The Seed world-pack.yaml portability, .sao.json cross-floor saves, and versioned ACL creature dependencies.",
        "url": f"{BASE_URL}/tech-architecture.md#25-ai-native-floor-integration-contracts--versioned-acl",
    },
    {
        "id": "git-governance",
        "title": "Git-Native 4-Tier Multi-Author Worldbuilding Governance",
        "summary": "Tier 1–4 policy with 7-day anti-stall, rumors/ parallel lore forks, and 72-hour public RFC consensus.",
        "url": f"{REPO_URL}/blob/main/lore/CONFLICT_AND_EDIT_POLICY.md",
    },
    {
        "id": "verifiable-ledger",
        "title": "Verifiable Public Contribution Ledger & Immutable Weekly Snapshots",
        "summary": "v1.1 team-first scoring archived permanently on the ledger-snapshots orphan Git branch with static prerendered HTML and Schema.org Dataset.",
        "url": f"{BASE_URL}/leaderboard/",
    },
    {
        "id": "webmcp-agent-tools",
        "title": "Cardinal WebMCP Read-Only Browser Agent Tools",
        "summary": "Zero-UI progressive-enhancement tool registration (document.modelContext / navigator.modelContext) for structured floor and playable-world queries.",
        "url": f"{BASE_URL}/cardinal-webmcp.js",
    },
]

FEATURED_DEMO_FLOORS = [1, 15, 41, 59, 76, 84]

KNOWS_ABOUT = [
    "Sword Art Online",
    "Aincrad 100 Floors",
    "Open-Source Worldbuilding",
    "Three.js",
    "WebGPU",
    "WebGL2",
    "Rapier3D",
    "GLSL",
    "PBR 3D Assets",
    "Meshopt",
    "Neuro-Symbolic AI Game Engines",
    "Structured Outputs (JSON Schema)",
    "Astronomical Sky Simulation (BSC5)",
    "WebMCP",
    "Schema.org Dataset",
]


def run_git(*args: str, timeout: int = 8) -> str:
    try:
        res = subprocess.run(
            ["git", *args],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=timeout,
            check=False,
        )
        return res.stdout.strip()
    except Exception:
        return ""


def git_lastmod(rel_path: Path | str, fallback: str) -> str:
    out = run_git("log", "-1", "--format=%cs", "--", str(rel_path))
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}", out):
        return out
    return fallback


def head_commit_info() -> tuple[str, str, str]:
    out = run_git("log", "-1", "--format=%H%x1f%cs%x1f%cI")
    parts = out.split("\x1f")
    if len(parts) == 3 and re.fullmatch(r"\d{4}-\d{2}-\d{2}", parts[1]):
        return parts[0], parts[1], parts[2]
    now = datetime.now(timezone.utc)
    return "", now.strftime("%Y-%m-%d"), now.strftime("%Y-%m-%dT%H:%M:%SZ")


def rel_to_url_path(rel_posix: str) -> str:
    if rel_posix == "index.html":
        return "/"
    if rel_posix.endswith("/index.html"):
        return "/" + rel_posix[: -len("index.html")]
    return "/" + rel_posix


def primary_demo_rel(floor_num: int, subpages: list[str] | None = None) -> str:
    """Return the canonical primary playable demo path relative to docs/."""
    pad = f"{floor_num:03d}"
    subs = subpages or []
    if floor_num == 20 and ("3d.html" in subs or (DEMOS_DIR / f"floor-{pad}" / "3d.html").is_file()):
        return f"demos/floor-{pad}/3d.html"
    if floor_num == 74 and ("world/" in subs or (DEMOS_DIR / f"floor-{pad}" / "world" / "index.html").is_file()):
        return f"demos/floor-{pad}/world/"
    return f"demos/floor-{pad}/"


def load_json_optional(path: Path) -> dict | list | None:
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def read_world_pack_version() -> str:
    wp = ROOT / "world-pack.yaml"
    if not wp.is_file():
        return "0.28.0"
    m = re.search(r'^\s*version:\s*["\']?([^"\'\r\n]+)["\']?', wp.read_text(encoding="utf-8"), re.M)
    return m.group(1).strip() if m else "0.28.0"


def read_sky_version() -> str:
    readme = DOCS / "shared" / "sky" / "README.md"
    if not readme.is_file():
        return "v0.3"
    m = re.search(r"prototype\s+(v[\d.]+)", readme.read_text(encoding="utf-8"), re.I)
    return m.group(1) if m else "v0.3"


def replace_marker(text: str, name: str, inner: str) -> str:
    pattern = re.compile(
        rf"(<!-- {re.escape(name)}_START -->).*?(<!-- {re.escape(name)}_END -->)",
        re.DOTALL,
    )
    return pattern.sub(lambda m: f"{m.group(1)}{inner}{m.group(2)}", text)


def collect_metrics(
    floors: list[dict],
    builders: list[dict],
    manifest: dict | None,
    lb_meta: dict | None,
) -> dict:
    head_sha, today, head_iso = head_commit_info()
    lit_floors = [f for f in floors if f.get("status") != "open"]
    demo_floors = [
        f for f in floors
        if f.get("has_demo") or (DEMOS_DIR / f"floor-{f['floor']:03d}" / "index.html").is_file()
    ]
    n_2d = sum(1 for f in demo_floors if f["floor"] in PROTOTYPE_2D_FLOORS)
    n_3d = len(demo_floors) - n_2d
    open_upper = sum(1 for f in floors if 76 <= f["floor"] <= 99 and f.get("status") == "open")
    floor_dirs_count = sum(
        1 for d in (ROOT / "floors").iterdir()
        if d.is_dir() and re.match(r"^floor-\d{3}$", d.name)
    )
    models_list = (manifest or {}).get("models", [])
    ext_models_count = len(models_list) if models_list else int(((manifest or {}).get("summary") or {}).get("model_count", 48))
    f001_models_dir = DEMOS_DIR / "floor-001" / "models"
    f001_models_count = len(list(f001_models_dir.rglob("*.glb"))) if f001_models_dir.is_dir() else 22
    total_models_count = ext_models_count + f001_models_count

    return {
        "head_sha": head_sha,
        "today": today,
        "head_iso": head_iso,
        "lit_count": len(lit_floors),
        "open_upper": open_upper,
        "builders_count": len(builders),
        "demo_count": len(demo_floors),
        "demo_3d": n_3d,
        "demo_2d": n_2d,
        "floor_dirs_count": floor_dirs_count,
        "ext_models_count": ext_models_count,
        "f001_models_count": f001_models_count,
        "total_models_count": total_models_count,
        "ext_models_mb": float(((manifest or {}).get("summary") or {}).get("total_glb_mb", 82.29)),
        "model_categories": (manifest or {}).get("categories") or {},
        "avatar_clips": 71,
        "world_pack_version": read_world_pack_version(),
        "sky_version": read_sky_version(),
        "merged_prs": int((lb_meta or {}).get("mergedPrs") or 0),
        "active_contributors": int((lb_meta or {}).get("activeContributors") or len(builders)),
        "total_contributors": int((lb_meta or {}).get("totalContributors") or len(builders)),
        "floors_covered": int((lb_meta or {}).get("floorsCovered") or floor_dirs_count),
        "demo_floors": demo_floors,
        "lit_floors": lit_floors,
    }


def collect_recent_commits(limit: int = 25) -> list[dict]:
    """Extract substantive recent commits from git log for Atom/JSON changelog feeds."""
    raw = run_git(
        "log",
        f"-n",
        str(limit * 3),
        "--format=%H%x1f%cI%x1f%an%x1f%s%x1e",
        "--no-merges",
    )
    items: list[dict] = []
    seen_subjects: set[str] = set()
    for chunk in raw.split("\x1e"):
        chunk = chunk.strip()
        if not chunk:
            continue
        parts = chunk.split("\x1f")
        if len(parts) != 4:
            continue
        sha, iso_date, author, subject = parts
        subj_clean = subject.strip()
        if not subj_clean or subj_clean.lower() in seen_subjects:
            continue
        # Skip noisy WIP/bot bump commits if they carry little info
        if re.match(r"^(merge |wip[: ]|chore\(deps\))", subj_clean, re.I):
            continue
        seen_subjects.add(subj_clean.lower())

        floor_m = re.search(r"floor[- ]?(\d{1,3})", subj_clean, re.I)
        link = f"{REPO_URL}/commit/{sha}"
        category = "update"
        if floor_m:
            num = int(floor_m.group(1))
            pad = f"{num:03d}"
            if (DEMOS_DIR / f"floor-{pad}" / "index.html").is_file():
                link = f"{BASE_URL}/demos/floor-{pad}/"
                category = "playable-floor"
            else:
                link = f"{REPO_URL}/tree/main/floors/floor-{pad}"
                category = "floor-spec"
        elif re.search(r"leaderboard|ledger", subj_clean, re.I):
            link = f"{BASE_URL}/leaderboard/"
            category = "leaderboard"
        elif re.search(r"avatar|model|pbr|sky|hud|weather", subj_clean, re.I):
            category = "shared-lab"

        items.append({
            "id": f"urn:sao-100-floors:commit:{sha}",
            "sha": sha,
            "date": iso_date,
            "author": author.strip(),
            "title": subj_clean,
            "url": link,
            "commit_url": f"{REPO_URL}/commit/{sha}",
            "category": category,
        })
        if len(items) >= limit:
            break
    return items


def build_sitemap(today: str, lb_meta: dict | None = None) -> int:
    entries: list[dict] = []
    seen_urls: set[str] = set()

    def add_url(loc: str, lastmod: str, freq: str, prio: str, *, hreflang: bool = False, media: bool = False) -> None:
        if loc in seen_urls:
            return
        seen_urls.add(loc)
        entries.append({
            "loc": loc,
            "lastmod": lastmod,
            "freq": freq,
            "prio": prio,
            "hreflang": hreflang,
            "media": media,
        })

    # Core multilingual observatory portals (with xhtml:link hreflang triad)
    portals = [
        ("index.html", "/", "1.0", "daily", True),
        ("en/index.html", "/en/", "0.95", "daily", False),
        ("ja/index.html", "/ja/", "0.95", "daily", False),
    ]
    for file_rel, url_path, prio, freq, has_media in portals:
        if (DOCS / file_rel).is_file():
            add_url(f"{BASE_URL}{url_path}", git_lastmod(Path("docs") / file_rel, today), freq, prio, hreflang=True, media=has_media)

    # Shared showcase, asset catalog, creature library & weather lab pages
    # (Experimental RFC-0011 shared/shell/ and standalone creature-library/preview.html
    # are intentionally omitted from the public SEO sitemap.)
    shared_pages = [
        ("shared/models/index.html", "0.85", "weekly"),
        ("creature-library/index.html", "0.85", "weekly"),
        ("shared/avatar/index.html", "0.80", "weekly"),
        ("shared/avatar/library.html", "0.80", "weekly"),
        ("demos/sky-lab/index.html", "0.80", "weekly"),
        ("shared/near-weather/index.html", "0.75", "weekly"),
        ("shared/aincrad-hud/index.html", "0.75", "weekly"),
        ("shared/aincrad-ui/index.html", "0.75", "weekly"),
        ("shared/link-start-demo.html", "0.70", "monthly"),
    ]
    for file_rel, prio, freq in shared_pages:
        if (DOCS / file_rel).is_file():
            add_url(f"{BASE_URL}{rel_to_url_path(file_rel)}", git_lastmod(Path("docs") / file_rel, today), freq, prio)

    # Contributor Leaderboard, scoring guide, and weekly snapshot archives
    lb_lastmod = (lb_meta or {}).get("contentLastMod") or today
    if (DOCS / "leaderboard" / "index.html").is_file():
        add_url(f"{BASE_URL}/leaderboard/", lb_lastmod, "weekly", "0.90")
    if (DOCS / "leaderboard" / "scoring.html").is_file():
        add_url(f"{BASE_URL}/leaderboard/scoring.html", git_lastmod("tools/ledger/scoring.html", lb_lastmod), "monthly", "0.75")
    if (DOCS / "leaderboard" / "weekly" / "index.html").is_file():
        add_url(f"{BASE_URL}/leaderboard/weekly/", lb_lastmod, "weekly", "0.70")
    for w in (lb_meta or {}).get("weeklyWeeks", []):
        week_id = w.get("week", "")
        week_date = w.get("date", lb_lastmod)
        if re.fullmatch(r"\d{4}-W\d{2}", week_id) and (DOCS / "leaderboard" / "weekly" / week_id / "index.html").is_file():
            add_url(f"{BASE_URL}/leaderboard/weekly/{week_id}/", week_date, "yearly", "0.65")

    # All playable floor demos and subpages
    if DEMOS_DIR.is_dir():
        for html_file in sorted(DEMOS_DIR.rglob("*.html")):
            rel_posix = html_file.relative_to(DOCS).as_posix()
            if rel_posix in EXCLUDED_HTML_RELS or "/tests/" in rel_posix:
                continue
            if (
                (html_file.name == "index.html" and html_file.parent.parent == DEMOS_DIR)
                or rel_posix == "demos/floor-074/world/index.html"
            ):
                prio = "0.85"
            elif (
                html_file.name in ("boss.html", "3d.html", "showcase.html", "labyrinth.html", "map.html")
                or rel_posix.endswith("/mobile/index.html")
            ):
                prio = "0.80"
            else:
                prio = "0.70"
            add_url(f"{BASE_URL}{rel_to_url_path(rel_posix)}", git_lastmod(Path("docs") / rel_posix, today), "weekly", prio)

    # Static Floor Encyclopedia (generated by build_encyclopedia_and_weekly.py)
    floors_out = DOCS / "floors"
    if (floors_out / "index.html").is_file():
        add_url(f"{BASE_URL}/floors/", today, "daily", "0.90")
        for page in sorted(floors_out.glob("floor-*/index.html")):
            folder_name = page.parent.name
            has_demo = (DEMOS_DIR / folder_name / "index.html").is_file()
            add_url(
                f"{BASE_URL}/floors/{folder_name}/",
                git_lastmod(f"floors/{folder_name}", today),
                "weekly",
                "0.80" if has_demo else "0.72",
            )

    # Static Weekly Dispatch Reports (generated by build_encyclopedia_and_weekly.py)
    weekly_out = DOCS / "weekly"
    if (weekly_out / "index.html").is_file():
        add_url(f"{BASE_URL}/weekly/", today, "weekly", "0.85")
        for page in sorted(weekly_out.glob("*/index.html"), reverse=True):
            week_id = page.parent.name
            if re.fullmatch(r"\d{4}-W\d{2}", week_id):
                add_url(f"{BASE_URL}/weekly/{week_id}/", today, "yearly", "0.70")

    # Trilingual Game Dictionary & static entity category hubs (generated by dictionary.py --build)
    dict_out = DOCS / "dictionary"
    dict_locales = [
        ("index.html", "/dictionary/", "0.90"),
        ("en/index.html", "/dictionary/en/", "0.85"),
        ("ja/index.html", "/dictionary/ja/", "0.85"),
    ]
    dict_all_ready = all((dict_out / rel).is_file() for rel, _, _ in dict_locales)
    dict_lastmod = max(
        git_lastmod("systems/dictionary", today),
        git_lastmod("docs/dictionary", today),
    )
    for rel, url_path, prio in dict_locales:
        if (dict_out / rel).is_file():
            add_url(f"{BASE_URL}{url_path}", dict_lastmod, "weekly", prio, hreflang=dict_all_ready)
            if dict_all_ready:
                entries[-1]["hreflang_group"] = "dictionary"
    for page in sorted((dict_out / "categories").glob("*/index.html")) if (dict_out / "categories").is_dir() else []:
        add_url(f"{BASE_URL}/dictionary/categories/{page.parent.name}/", dict_lastmod, "weekly", "0.78")

    # Note: dictionary locale pages get their own reciprocal hreflang triad.
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
        '        xmlns:xhtml="http://www.w3.org/1999/xhtml"',
        '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"',
        '        xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">',
    ]
    for e in entries:
        lines.append("  <url>")
        lines.append(f"    <loc>{html.escape(e['loc'])}</loc>")
        if e["hreflang"]:
            if e.get("hreflang_group") == "dictionary":
                lines.append(f'    <xhtml:link rel="alternate" hreflang="zh-Hant" href="{BASE_URL}/dictionary/" />')
                lines.append(f'    <xhtml:link rel="alternate" hreflang="en" href="{BASE_URL}/dictionary/en/" />')
                lines.append(f'    <xhtml:link rel="alternate" hreflang="ja" href="{BASE_URL}/dictionary/ja/" />')
                lines.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{BASE_URL}/dictionary/" />')
            else:
                lines.append(f'    <xhtml:link rel="alternate" hreflang="zh-Hant" href="{BASE_URL}/" />')
                lines.append(f'    <xhtml:link rel="alternate" hreflang="en" href="{BASE_URL}/en/" />')
                lines.append(f'    <xhtml:link rel="alternate" hreflang="ja" href="{BASE_URL}/ja/" />')
                lines.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{BASE_URL}/" />')
        if e["media"]:
            lines.extend([
                "    <image:image>",
                f"      <image:loc>{OG_IMAGE}</image:loc>",
                "      <image:title>SAO 100 Floors — Aincrad Open-Source 100-Floor Observatory</image:title>",
                "    </image:image>",
                "    <video:video>",
                f"      <video:thumbnail_loc>{OG_IMAGE}</video:thumbnail_loc>",
                "      <video:title>SAO 100 Floors 36-Second Official 3D Showcase Trailer</video:title>",
                "      <video:description>36-second live Web3D trailer showcasing scenery and Boss encounters across Aincrad Floors 26, 41, 43, 61, 15, and 90.</video:description>",
                f"      <video:content_loc>{TRAILER_URL}</video:content_loc>",
                "      <video:duration>36</video:duration>",
                "      <video:publication_date>2026-12-31</video:publication_date>",
                "      <video:family_friendly>yes</video:family_friendly>",
                "    </video:video>",
            ])
        lines.append(f"    <lastmod>{e['lastmod']}</lastmod>")
        lines.append(f"    <changefreq>{e['freq']}</changefreq>")
        lines.append(f"    <priority>{e['prio']}</priority>")
        lines.append("  </url>")
    lines.append("</urlset>")

    (DOCS / "sitemap.xml").write_text("\n".join(lines) + "\n", encoding="utf-8")
    return len(entries)


def build_feeds(commits: list[dict], metrics: dict) -> None:
    updated = commits[0]["date"] if commits else metrics["head_iso"]
    feed_subtitle = (
        f"{metrics['lit_count']}/100 floors illuminated, {metrics['demo_count']} browser-playable worlds "
        f"({metrics['demo_3d']} 3D + {metrics['demo_2d']} 2D), {metrics['floor_dirs_count']} floor dossiers."
    )
    # Atom 1.0 (docs/feed.xml)
    atom = [
        '<?xml version="1.0" encoding="utf-8"?>',
        '<feed xmlns="http://www.w3.org/2005/Atom">',
        '  <title>SAO 100 Floors — Live Build &amp; Worldbuilding Feed</title>',
        f'  <subtitle>{html.escape(feed_subtitle)}</subtitle>',
        f'  <id>{BASE_URL}/feed.xml</id>',
        f'  <link href="{BASE_URL}/" rel="alternate" type="text/html" />',
        f'  <link href="{BASE_URL}/feed.xml" rel="self" type="application/atom+xml" />',
        f'  <updated>{html.escape(updated)}</updated>',
        '  <author><name>SAO 100 Floors Community</name></author>',
        f'  <rights>Content CC BY-SA 4.0 / Code MIT — Unofficial non-commercial fan archive</rights>',
    ]
    for c in commits:
        summary = (
            f"{c['title']} — committed by {c['author']} "
            f"(category: {c['category']}, commit: {c['sha'][:8]})."
        )
        atom.extend([
            "  <entry>",
            f"    <id>{html.escape(c['id'])}</id>",
            f"    <title>{html.escape(c['title'])}</title>",
            f'    <link href="{html.escape(c["url"])}" rel="alternate" />',
            f"    <updated>{html.escape(c['date'])}</updated>",
            f"    <author><name>{html.escape(c['author'])}</name></author>",
            f"    <category term=\"{html.escape(c['category'])}\" />",
            f"    <summary>{html.escape(summary)}</summary>",
            "  </entry>",
        ])
    atom.append("</feed>")
    (DOCS / "feed.xml").write_text("\n".join(atom) + "\n", encoding="utf-8")

    # JSON Feed 1.1 (docs/feed.json)
    jfeed = {
        "version": "https://jsonfeed.org/version/1.1",
        "title": "SAO 100 Floors — Live Build & Worldbuilding Feed",
        "description": (
            f"{metrics['lit_count']}/100 floors illuminated, {metrics['demo_count']} browser-playable worlds "
            f"({metrics['demo_3d']} 3D + {metrics['demo_2d']} 2D), {metrics['floor_dirs_count']} floor dossiers."
        ),
        "home_page_url": f"{BASE_URL}/",
        "feed_url": f"{BASE_URL}/feed.json",
        "icon": OG_IMAGE,
        "language": "zh-Hant",
        "items": [
            {
                "id": c["id"],
                "url": c["url"],
                "external_url": c["commit_url"],
                "title": c["title"],
                "content_text": f"{c['title']} (by {c['author']}, commit {c['sha'][:8]})",
                "date_published": c["date"],
                "authors": [{"name": c["author"]}],
                "tags": [c["category"]],
            }
            for c in commits
        ],
    }
    (DOCS / "feed.json").write_text(json.dumps(jfeed, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def build_shared_labs_list(metrics: dict) -> list[dict]:
    labs = [
        {
            "id": "shared-models",
            "title": f"Shared 3D PBR Model Catalog ({metrics['ext_models_count']} Cross-Floor + {metrics['f001_models_count']} F001)",
            "url": f"{BASE_URL}/shared/models/",
            "summary": f"CC BY-SA 4.0 Meshopt + 1K WebP PBR .glb library ({metrics['ext_models_mb']:.2f} MB pack).",
        },
        {
            "id": "avatar-lab",
            "title": f"Kirito Multi-Form 3D Avatar Lab v2.0.0 ({metrics['avatar_clips']} Clips)",
            "url": f"{BASE_URL}/shared/avatar/",
            "summary": "46-bone rig, 8 weapon presets, Paladin shield sockets, Hitstop/ACAL inspector.",
        },
        {
            "id": "avatar-library",
            "title": "AVATAR Unified Asset Library & AI Authoring Guide",
            "url": f"{BASE_URL}/shared/avatar/library.html",
            "summary": "Searchable animation codes, 3D preview, weapon clips, and alias mapping.",
        },
        {
            "id": "game-dictionary",
            "title": "Trilingual Game Dictionary & Glossary (N05)",
            "url": f"{BASE_URL}/dictionary/",
            "summary": "Static-prerendered zh-Hant/en/ja glossary, DefinedTermSet JSON-LD graph, category tables, and PR proposal workflow.",
        },
        {
            "id": "creature-library",
            "title": "ACL Aincrad Creature Library",
            "url": f"{BASE_URL}/creature-library/",
            "summary": "Versioned cross-floor monster specifications, previews, and integration packs.",
        },
        {
            "id": "sky-lab",
            "title": f"Sky Lab — Shared Aincrad Sky {metrics['sky_version']}",
            "url": f"{BASE_URL}/demos/sky-lab/",
            "summary": "JST tower clock, Meeus refraction, JPL Horizons planets, NASA 2001–2100 eclipses, rotated BSC5 star catalog, reduceFlicker guard.",
        },
        {
            "id": "near-weather",
            "title": "Near-Weather Shared Precipitation Module (Pineglow)",
            "url": f"{BASE_URL}/shared/near-weather/",
            "summary": "Local snow/rain/fog module synchronized with the shared sky source.",
        },
        {
            "id": "aincrad-ui",
            "title": "Shared System Menu UI (19 SVG Icons)",
            "url": f"{BASE_URL}/shared/aincrad-ui/",
            "summary": "Zero-dependency native SAO menu (menu.js + downloadable zip bundle).",
        },
        {
            "id": "aincrad-hud",
            "title": "Touch HUD Lab (RFC-0004)",
            "url": f"{BASE_URL}/shared/aincrad-hud/",
            "summary": "Dual-thumb mobile touch HUD and unified keyboard/touch action-bridge.js.",
        },
        {
            "id": "link-start-login",
            "title": "Shared LINK START Login Sequence",
            "url": f"{BASE_URL}/shared/link-start-demo.html",
            "summary": "Drop-in 3-line NerveGear calibration & player login overlay.",
        },
    ]
    return labs


def build_world_state(metrics: dict, lb_meta: dict | None, commits: list[dict]) -> None:
    playable = []
    for f in metrics["demo_floors"]:
        pad = f"{f['floor']:03d}"
        subpages = f.get("demo_subpages") or []
        primary_rel = primary_demo_rel(f["floor"], subpages)
        root_rel = f"demos/floor-{pad}/"
        extra_urls = [
            f"{BASE_URL}/demos/floor-{pad}/{s}"
            for s in subpages
            if f"demos/floor-{pad}/{s}" != primary_rel
        ]
        if primary_rel != root_rel:
            extra_urls.insert(0, f"{BASE_URL}/{root_rel}")
        playable.append({
            "floor": f["floor"],
            "name_zh": f.get("name", ""),
            "name_en": f.get("name_en", ""),
            "kind": "2d" if f["floor"] in PROTOTYPE_2D_FLOORS else "3d",
            "status": f.get("status", ""),
            "keeper": f.get("keeper") or "Community",
            "diameter_km": f.get("diameter_km"),
            "url": f"{BASE_URL}/{primary_rel}",
            "subpages": extra_urls,
        })

    state = {
        "schema": "sao-world-state-v1",
        "project": "SAO 100 Floors",
        "world_pack": {
            "id": "sao-100-floors",
            "version": metrics["world_pack_version"],
            "engine_repo": SEED_REPO_URL,
            "manifest_url": f"{REPO_URL}/blob/main/world-pack.yaml",
        },
        "updated_date": metrics["today"],
        "updated_at": metrics["head_iso"],
        "commit": metrics["head_sha"],
        "canonical_url": f"{BASE_URL}/",
        "repository": REPO_URL,
        "non_commercial": True,
        "licenses": {"content": "CC-BY-SA-4.0", "code": "MIT"},
        "stats": {
            "total_floors": 100,
            "floors_illuminated": metrics["lit_count"],
            "floor_dossiers": metrics["floor_dirs_count"],
            "open_upper_f76_f99": metrics["open_upper"],
            "playable_total": metrics["demo_count"],
            "playable_3d": metrics["demo_3d"],
            "playable_2d": metrics["demo_2d"],
            "shared_models_cross_floor": metrics["ext_models_count"],
            "shared_models_f001": metrics["f001_models_count"],
            "shared_models_total": metrics["total_models_count"],
            "avatar_motion_clips": metrics["avatar_clips"],
            "monument_builders": metrics["builders_count"],
            "ledger_merged_prs": metrics["merged_prs"],
            "ledger_active_contributors": metrics["active_contributors"],
            "ledger_floors_covered": metrics["floors_covered"],
        },
        "portals": {
            "zh-Hant": f"{BASE_URL}/",
            "en": f"{BASE_URL}/en/",
            "ja": f"{BASE_URL}/ja/",
            "encyclopedia": f"{BASE_URL}/floors/",
            "weekly_reports": f"{BASE_URL}/weekly/",
            "leaderboard": f"{BASE_URL}/leaderboard/",
            "tech_architecture": f"{BASE_URL}/tech-architecture.md",
        },
        "feeds": {
            "atom": f"{BASE_URL}/feed.xml",
            "json_feed": f"{BASE_URL}/feed.json",
            "sitemap": f"{BASE_URL}/sitemap.xml",
            "llms_txt": f"{BASE_URL}/llms.txt",
            "llms_full_txt": f"{BASE_URL}/llms-full.txt",
        },
        "datasets": {
            "floors": f"{BASE_URL}/floors-data.json",
            "builders": f"{BASE_URL}/builders.json",
            "shared_models": f"{BASE_URL}/shared/models/manifest.json",
            "leaderboard_ledger": f"{BASE_URL}/leaderboard/ledger.json" if (DOCS / "leaderboard" / "ledger.json").is_file() else None,
        },
        "innovations": INNOVATIONS_EN,
        "shared_labs": build_shared_labs_list(metrics),
        "playable_worlds": playable,
        "recent_changes": [
            {"date": c["date"], "title": c["title"], "url": c["url"], "category": c["category"]}
            for c in commits[:10]
        ],
    }
    if lb_meta:
        state["leaderboard_meta"] = {
            "algorithm": lb_meta.get("algorithm"),
            "as_of": lb_meta.get("asOf"),
            "current_week": lb_meta.get("currentWeek"),
            "top10_count": len(lb_meta.get("top10") or []),
        }
    (DOCS / "world-state.json").write_text(json.dumps(state, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def _write_llms_files(metrics: dict, builders: list[dict], lb_meta: dict | None) -> None:
    today = metrics["today"]
    llms_lines = [
        "# SAO 100 Floors — 刀劍神域 100 層開源共創計畫",
        "",
        (
            f"> An unofficial, strictly non-commercial, open-source fan worldbuilding archive "
            f"(The Seed World-Pack #001, v{metrics['world_pack_version']}) crafting all 100 floors of the "
            f"Floating Castle of Steel (Aincrad). Currently live ({today}): {metrics['lit_count']}/100 floors "
            f"illuminated, {metrics['floor_dirs_count']} floor dossiers built, {metrics['demo_count']} instant "
            f"browser-playable worlds ({metrics['demo_3d']} WebGL/WebGPU 3D + {metrics['demo_2d']} data-driven 2D), "
            f"{metrics['total_models_count']} shared 3D `.glb` assets ({metrics['ext_models_count']} cross-floor "
            f"Meshopt PBR + {metrics['f001_models_count']} Floor 001), and {metrics['builders_count']} Monument "
            f"Builders under CC BY-SA 4.0 and MIT."
        ),
        "",
        f"Base URL: {BASE_URL}/",
        "",
        "## Core Observatory & Multilingual Portals",
        "",
        f"- [SAO 100 Floors 3D Observatory (Traditional Chinese)](./): Interactive Three.js Aincrad 3D observatory, {metrics['demo_count']} playable demo showcase, 100-floor atlas, and Monument of Builders.",
        f"- [SAO 100 Floors 3D Observatory (English)](en/): Full English edition covering {metrics['demo_count']} playable worlds, architecture specs, governance, and contribution portal.",
        f"- [SAO 100 Floors 3D Observatory (Japanese / 日本語)](ja/): Japanese edition covering the uncharted Floors 76–99 frontier ({metrics['open_upper']} open) and {metrics['demo_count']} live browser builds.",
        f"- [100-Floor Text-First Encyclopedia ({metrics['floor_dirs_count']} Dossiers)](floors/): Static crawlable HTML & Markdown pages for every built floor with physics/climate specs, boss mechanics, and Play links.",
        "- [Weekly Build Dispatch Reports](weekly/): Auto-generated ISO-week HTML & Markdown summaries tracking new 3D demos, lore updates, and contributor velocity.",
        "- [Technical Architecture & Innovation Dossier](tech-architecture.md): Deep factual digest of Cardinal neuro-symbolic simulation, transformed BSC5 sky, WebGPU/Rapier3D/WebGL2 multi-engine stack, AI integration contracts, and WebMCP.",
        "- [Live World-State JSON](world-state.json): Canonical machine-readable statistics, playable worlds catalog, shared labs, innovations, and feed endpoints.",
        "- [Atom / JSON Changelog Feeds](feed.xml): Real-time commit and floor-release feeds at `feed.xml` (Atom 1.0) and `feed.json` (JSON Feed 1.1).",
        "- [Markdown Companion (ZH / EN / JA)](index.md): Text-first Markdown summaries at `index.md`, `en/index.md`, and `ja/index.md`.",
        "- [Full Single-File AI Context Pack (llms-full.txt)](llms-full.txt): Complete illuminated floor registry table, playable demo URLs, and leaderboard Top 10.",
        f"- [GitHub Repository (Primary Source)]({REPO_URL}): Open-source repository hosting all floor dossiers, templates, validators, and pull requests.",
        f"- [The Seed Companion Engine]({SEED_REPO_URL}): Decoupled open-source virtual world core powering World-Pack #001.",
        "",
        "## Key Technical Innovations",
        "",
    ]

    for inv in INNOVATIONS_EN:
        llms_lines.append(f"- [{inv['title']}]({inv['url']}): {inv['summary']}")

    llms_lines.extend([
        "",
        f"## Live Browser-Playable Worlds ({metrics['demo_count']} Floors)",
        "",
    ])

    for f in metrics["demo_floors"]:
        pad = f"{f['floor']:03d}"
        kind = "2D Data-Driven Prototype" if f["floor"] in PROTOTYPE_2D_FLOORS else "3D WebGL/WebGPU"
        raw_en = f.get("name_en") or f.get("name", "")
        en_name = re.sub(r"^Floor\s+\d+\s*[:：—\-]\s*", "", raw_en, flags=re.IGNORECASE).strip() or raw_en
        keeper = f.get("keeper") or "Community"
        biome = f.get("biome") or "Structured Aincrad floor environment & boss mechanics"
        demo_rel = primary_demo_rel(f["floor"], f.get("demo_subpages"))
        llms_lines.append(
            f"- [Floor {pad}: {en_name} ({kind})]({demo_rel}): Keeper {keeper}. {biome}"
        )

    dict_cat_count = len(list((DOCS / "dictionary" / "categories").glob("*/index.html"))) if (DOCS / "dictionary" / "categories").is_dir() else 0
    dict_cat_note = f"{dict_cat_count} entity category tables" if dict_cat_count else "entity category tables"
    llms_lines.extend([
        "",
        "## Shared Tower Labs & 3D Asset Library",
        "",
        f"- [Shared 3D PBR Model Web Catalog ({metrics['ext_models_count']} Cross-Floor + {metrics['f001_models_count']} F001 Assets)](shared/models/): Visual catalog and `.glb` downloads (`CC BY-SA 4.0`, Meshopt + 1K WebP PBR).",
        f"- [ACL Aincrad Creature Library](creature-library/): Versioned cross-floor monster catalog, previews, and trial integration packs.",
        f"- [Trilingual Game Dictionary (ZH / EN / JA)](dictionary/): Static-prerendered Glossary, `terms.jsonld` DefinedTermSet graph, {dict_cat_note}, Markdown companions (`dictionary/index.md`), and WebMCP tools.",
        f"- [Kirito Multi-Form 3D Avatar Lab v2.0.0 ({metrics['avatar_clips']} Motion Clips)](shared/avatar/): Cross-floor 46-bone rig, 8 weapons, Paladin shield, and Hitstop/ACAL inspector.",
        "- [AVATAR Unified Asset Library & AI Guide](shared/avatar/library.html): Searchable motion codes, 3D preview, weapon presets, and historical clip aliases.",
        f"- [Sky Lab — Shared Aincrad Sky {metrics['sky_version']}](demos/sky-lab/): JST tower clock, Meeus refraction, JPL Horizons planets, NASA 2001–2100 eclipses, transformed BSC5 star catalog, and reduceFlicker guard.",
        "- [Near-Weather Shared Module (Pineglow)](shared/near-weather/): Local snow/rain/fog precipitation synchronized with the shared sky source.",
        "- [Shared System Menu UI](shared/aincrad-ui/): Zero-dependency native SAO menu (`menu.js` + 19 SVG icons).",
        "- [Touch HUD Lab (RFC-0004)](shared/aincrad-hud/): Dual-thumb mobile touch HUD (`aincrad-hud`) and unified `action-bridge.js`.",
        "- [Shared LINK START Login Sequence](shared/link-start-demo.html): Drop-in 3-line NerveGear calibration & player login overlay.",
        "",
        "## Worldbuilding, Governance & AI Integration Specs",
        "",
        f"- [AI Floor Shared-System Integration Guide]({REPO_URL}/blob/main/systems/integration/README.md): Read the current S and X tables for shared modules and cross-system checks. Run `python3 scripts/validate_integration.py --json` for the catalog.",
        f"- [Aincrad Gold Standard (AAA Game Completion Spec)]({REPO_URL}/blob/main/AINCRAD_GOLD_STANDARD.md): 5-tier craft ladder and 8 engineering pillars separating Spec Complete from True Playable 3D Gold.",
        f"- [Unified 3D Art Direction & PBR Bible]({REPO_URL}/blob/main/ART_DIRECTION_BIBLE.md): Locks 1m world scale and Stylized Photorealistic Anime 3D across all 100 floors.",
        f"- [2026–2027 Web 3D Engine & VFX Manual]({REPO_URL}/blob/main/TECH_STACK_AND_ENGINE_MANUAL.md): Three.js WebGPU/TSL, Rapier3D, Contact AO, and floor streaming manual.",
        f"- [Complete Game Architecture Map]({REPO_URL}/blob/main/ARCHITECTURE.md): Separation between shared `systems/` and per-floor `floors/floor-XXX/`.",
        f"- [100-Floor Master Index]({REPO_URL}/blob/main/floors/INDEX.md): Complete tracking registry from Floor 001 (10.0 km) to Floor 100 Ruby Palace (1.0 km).",
        f"- [10 Vertical Strata Master Bible]({REPO_URL}/blob/main/lore/STRATA_BIBLE.md): 10-Act climate/steel visibility progression and 20:50:30 pacing model.",
        f"- [Global Progression & Material Curve]({REPO_URL}/blob/main/systems/progression-curve.yaml): Unified F01–F100 level bands, Boss HP bars, and Col economy.",
        f"- [Creature Spec & Versioned ACL Catalog]({REPO_URL}/blob/main/systems/creature-catalog/README.md): Versioned creature/module dependency resolution across floors.",
        f"- [World Charter & Lore Edit Policy]({REPO_URL}/blob/main/lore/CONFLICT_AND_EDIT_POLICY.md): Core magic-free laws, vertical labyrinth alignment, and 4-tier conflict governance + `rumors/`.",
        f"- [World-Pack Manifest (The Seed)]({REPO_URL}/blob/main/world-pack.yaml): Machine-readable Seed Nexus compatibility declaration.",
        f"- [Monument of Builders & Rewards]({REPO_URL}/blob/main/docs/REWARDS.md): Floor Keeper ownership, Last Attack Bonus, and SVG Player Cards.",
    ])

    if (DOCS / "leaderboard" / "index.html").is_file() or lb_meta:
        algo = (lb_meta or {}).get("algorithm", "v1.1 · 共同作品先計分")
        active_n = (lb_meta or {}).get("activeContributors", len(builders))
        merged_n = (lb_meta or {}).get("mergedPrs", 0)
        covered_n = (lb_meta or {}).get("floorsCovered", metrics["floor_dirs_count"])
        llms_lines.extend([
            "",
            "## Contributor Leaderboard & Verifiable Ledger",
            "",
            f"- [Contributor Leaderboard ({algo})](leaderboard/): Live static-prerendered contribution rankings ({active_n} active accounts, {merged_n} merged PRs, {covered_n} floors covered) with Top 10 GitHub profile links and immutable weekly snapshots.",
            "- [Leaderboard Markdown Companion](leaderboard/index.md): Lightweight Markdown table of current rankings, Top 10 builders (including ties), and weekly archive links.",
            "- [Scoring Rules & Weights (v1.1)](leaderboard/scoring.html): Exact weights, team-first delivery settlement, daily caps, repeat decay, and override review workflow.",
            "- [Weekly Contribution Snapshot Archives](leaderboard/weekly/): Immutable ISO-week snapshots tracking rank deltas and project velocity over time.",
        ])

    (DOCS / "llms.txt").write_text("\n".join(llms_lines) + "\n", encoding="utf-8")

    # Build llms-full.txt with structured floor registry & full links
    full_lines = list(llms_lines)
    full_lines.extend([
        "",
        "---",
        "",
        f"## Built & Illuminated Floors Registry ({metrics['lit_count']} Illuminated / {metrics['floor_dirs_count']} Directories)",
        "",
        "| Floor | Name | English Name | Diameter | Status | Keeper | Playable Demo |",
        "| :---: | :--- | :--- | :---: | :---: | :--- | :--- |",
    ])
    for f in metrics["lit_floors"]:
        pad = f"{f['floor']:03d}"
        name_zh = f.get("name", "").replace("|", "/")
        name_en = (f.get("name_en") or "").replace("|", "/")
        keeper = (f.get("keeper") or "Community").replace("|", "/")
        demo_link = (
            f"{BASE_URL}/{primary_demo_rel(f['floor'], f.get('demo_subpages'))}"
            if (f.get("has_demo") or (DEMOS_DIR / f"floor-{pad}" / "index.html").is_file())
            else "—"
        )
        full_lines.append(
            f"| {pad} | {name_zh} | {name_en} | {f['diameter_km']:.2f} km | {f['status']} | {keeper} | {demo_link} |"
        )

    full_lines.extend([
        "",
        f"## Monument of Builders Summary ({len(builders)} Contributors)",
        "",
        "Handles: " + ", ".join(f"@{b['handle']}" for b in builders),
    ])

    if lb_meta and lb_meta.get("top10"):
        full_lines.extend([
            "",
            f"## Leaderboard Top 10 Snapshot ({lb_meta.get('contentLastMod', today)}, {lb_meta.get('algorithm', 'v1.1')})",
            "",
            "| Rank | Account | Total | Role | GitHub |",
            "| :---: | :--- | ---: | :--- | :--- |",
        ])
        for row in lb_meta["top10"]:
            gh = row.get("githubUrl") or "—"
            full_lines.append(
                f"| #{row.get('rank')} | {row.get('name')} | {row.get('total')} | {row.get('role', '')} | {gh} |"
            )

    (DOCS / "llms-full.txt").write_text("\n".join(full_lines) + "\n", encoding="utf-8")


def build_homepage_jsonld(lang: str, metrics: dict, floors_map: dict[int, dict]) -> str:
    d = metrics["demo_count"]
    d3 = metrics["demo_3d"]
    d2 = metrics["demo_2d"]
    fd = metrics["floor_dirs_count"]
    tm = metrics["total_models_count"]
    em = metrics["ext_models_count"]
    fm = metrics["f001_models_count"]
    lit = metrics["lit_count"]
    bld = metrics["builders_count"]
    today = metrics["today"]

    if lang == "zh":
        page_url = f"{BASE_URL}/"
        in_lang = "zh-Hant"
        lang_order = ["zh-Hant", "en", "ja"]
        site_name = "SAO 100 Floors — 刀劍神域 100 層開源共創計畫"
        page_name = f"SAO 100 Floors — 艾恩葛朗特 3D 觀測站、{d} 座實機世界與百層共創圖譜"
        page_desc = f"互動式 Three.js 浮游鋼鐵之城觀測站、{d} 座免安裝瀏覽器 3D／2D 可玩樓層、1 至 100 層建設進度圖譜（已點亮 {lit}/100、{fd} 層建檔）、四級設定裁決法典與黑鐵宮建造者名錄。"
        game_name = "SAO 100 Floors — 艾恩葛朗特 3D 實機原型集"
        trailer_name = "SAO 100 Floors 36 秒實機綜合預告（F026 → 041 → 043 → 061 → 015 → 090）"
        trailer_desc = "實機錄製第 26、41、43、61、15、90 層風景與守層 Boss 招式演出的 36 秒 3D 綜合預告片。"
        itemlist_name = "精選免安裝 3D 實機樓層"
        faq_items = [
            (
                "現在就能在瀏覽器免費遊玩嗎？需要下載或安裝嗎？",
                f"可以，完全免下載安裝！目前全塔已上線 {d} 座瀏覽器實機可玩樓層（包含 {d3} 座 Three.js WebGL／WebGPU 3D 世界與 {d2} 座 2D 資料驅動機制原型），點擊首頁「實機展示牆」或「百層圖譜」任一標記樓層的 Link Start 即可進入探索與 Boss 戰。",
            ),
            (
                "SAO 100 Floors 計畫要把 index.html 做成網頁遊戲嗎？",
                "不會把首頁做成簡陋的網頁打怪遊戲。本計畫的核心理念是將世界內容、物理與五感環境規格和渲染載體解耦，並與開源底層引擎 The Seed（waterdolphinkiller/the-seed）分離；index.html 的定位是 3D 浮游鋼鐵之城建築觀測站與百層共創圖譜，讓所有結構化設定未來可直接載入 Unreal、Godot、XR 或全感官模擬引擎。",
            ),
            (
                "一般玩家或創作者如何參與建造這 100 層？",
                f"可以在 100 層圖譜中挑選尚未認領的樓層（包含原著留白的第 76 至 99 層，目前尚有 {metrics['open_upper']} 層開放），點擊開啟 GitHub Issue 認領成為層主，或直接貢獻單一劇本、NPC、Boss 機制、全感官環境參數與原創配樂，亦可直接取用全服共用的 {tm} 款 3D PBR 模型、71 動作角色庫與 Sky Lab {metrics['sky_version']}。",
            ),
            (
                "如果要修改別人的設定或發生創作衝突怎麼決定？",
                "倉庫設有四級設定修改與衝突裁決法典：無痛優化由維護者直接合併；相容擴寫需 @原作者並適用 7 天靜默防卡死原則；核心改寫預設尊重原作者否決權，同時設有酒館傳聞與異聞錄（rumors/）平行收容機制；全服憲章與路線圖調整則透過 RFC 公開討論 72 小時達成共識。",
            ),
            (
                "貢獻者會獲得什麼榮譽與回饋？",
                "合併首個 PR 即可永久刻名於黑鐵宮建造者生命之碑，並自動生成可貼在個人 GitHub 主頁的 SAO 玩家狀態卡（SVG）；建成樓層的層主享有冠名權與常駐 NPC 化身權，提交某層最後完工 PR 的玩家則獨享該層 LA 終結者（Last Attack Bonus）榮譽。",
            ),
        ]
    elif lang == "en":
        page_url = f"{BASE_URL}/en/"
        in_lang = "en"
        lang_order = ["en", "zh-Hant", "ja"]
        site_name = "SAO 100 Floors — Open-Source Aincrad Co-Creation Archive"
        page_name = f"SAO 100 Floors — Interactive 3D Floating Castle Observatory, {d} Playable Worlds & Atlas"
        page_desc = f"Interactive Three.js 3D Floating Castle of Steel observatory, {d} browser-playable 3D/2D worlds ({d3} 3D + {d2} 2D), live 100-floor progress atlas ({lit}/100 illuminated, {fd} dossiers), 4-tier lore governance, and {bld} Monument Builders."
        game_name = "SAO 100 Floors — Playable 3D Browser Prototype Suite"
        trailer_name = "SAO 100 Floors 36-Second Official 3D Showcase Trailer (F026 → 041 → 043 → 061 → 015 → 090)"
        trailer_desc = "36-second live Web3D trailer showcasing scenery and Boss encounters across Floors 26, 41, 43, 61, 15, and 90."
        itemlist_name = "Featured Instant Browser-Playable 3D Floors"
        faq_items = [
            (
                "Can I play right now in a browser without installing anything?",
                f"Yes — {d} browser-playable floors are live right now ({d3} Three.js WebGL/WebGPU 3D worlds and prototypes plus {d2} data-driven 2D mechanic prototypes). Open the Playable 3D Showcase or click any lit floor in the 100-Floor Atlas and hit Link Start to explore and fight Floor Bosses directly in your browser.",
            ),
            (
                "Is SAO 100 Floors turning index.html into a browser mini-game?",
                "No. The core philosophy of SAO 100 Floors is decoupling structured world specifications and full-sensory environment blueprints from rendering engines such as our companion core The Seed (waterdolphinkiller/the-seed). This site serves as a 3D architectural observatory and live 100-floor co-creation atlas so every floor can load into Unreal, Godot, XR, or future sensory simulation engines.",
            ),
            (
                "How can global fans and creators contribute to the 100 floors?",
                f"Pick any open floor from the 100-floor atlas — including {metrics['open_upper']} open slots in the uncharted Floors 76 through 99 — and open a Floor Claim issue on GitHub to become its Floor Keeper, or submit individual quests, AI NPC cards, boss designs, sensory YAML specs, or original audio briefs, reusing our {tm} shared 3D .glb assets and 71-clip avatar library.",
            ),
            (
                "How are lore edits and creative conflicts resolved?",
                "A transparent 4-tier Lore Edit & Conflict Policy governs every change: Tier 1 polish merges directly with author notification; Tier 2 compatible expansions ping the Floor Keeper with a 7-day anti-stall timeout; Tier 3 core rewrites respect original author veto with a parallel rumors/ archive for alternate tales; Tier 4 charter or roadmap changes go through a 72-hour public RFC.",
            ),
            (
                "What recognition do contributors receive?",
                "Every merged pull request engraves your GitHub handle onto the Monument of Builders and unlocks a NerveGear-style SVG Player Card for your GitHub profile. Floor Keepers gain permanent floor credit and resident NPC cameo rights, while the contributor who finishes a floor's final missing spec earns its unique Last Attack Bonus honor.",
            ),
        ]
    else:
        page_url = f"{BASE_URL}/ja/"
        in_lang = "ja"
        lang_order = ["ja", "zh-Hant", "en"]
        site_name = "SAO 100 Floors — アインクラッド全100層オープンソース共創プロジェクト"
        page_name = f"SAO 100 Floors — アインクラッド 3D 観測塔・{d}の実機ワールド＆100層アトラス"
        page_desc = f"インタラクティブ Three.js アインクラッド観測塔、インストール不要で遊べる{d}の実機3D／2D階層（{lit}/100点灯・{fd}階層収録）、4段階の改定裁定ルール、黒鉄宮ビルダーズ碑銘録（{bld}名）。"
        game_name = "SAO 100 Floors — ブラウザ実機 3D プロトタイプ群"
        trailer_name = "SAO 100 Floors 36秒 実機総合トレーラー（F026 → 041 → 043 → 061 → 015 → 090）"
        trailer_desc = "第26・41・43・61・15・90層の実機3D風景とボス技演出を収めた36秒総合トレーラー。"
        itemlist_name = "注目ブラウザ即プレイ可能 3D 階層"
        faq_items = [
            (
                "ダウンロード不要で今すぐブラウザから遊べますか？",
                f"はい、完全無料・インストール不要です。現在{d}のブラウザ実機プレイ可能階層（{d3}の Three.js WebGL/WebGPU 3D ワールド＆{d2}のデータ駆動2D原型）が稼働しており、上のショーケースや100層アトラスから Link Start を押すだけで探索やボス戦を体験できます。",
            ),
            (
                "SAO 100 Floors の目的は単なるブラウザゲーム制作ですか？",
                "いいえ。核心理念は「世界仕様・五感環境パラメータ」と「描画ハードウェア（および基盤エンジン The Seed）」を完全に疎結合化することです。本サイトは 3D 建築観測塔＆共創データベースであり、将来 Unreal、Godot、XR、フルダイブ模擬エンジンへそのまま読み込める構造化設計を目指しています。",
            ),
            (
                "日本語話者のプレイヤーやクリエイターも参加できますか？",
                f"大歓迎です！日本語単体での Issue 立候補・PR 投稿・翻訳協力もすべて受け付けています。原作で描かれなかった第76〜99層は現在 {metrics['open_upper']} 階層が開放中であり、共用{tm}種 3D モデルや71モーションアバターも即利用できます。",
            ),
            (
                "他人の設定を改変したり意見が衝突した場合はどうなりますか？",
                "4段階の『設定改定・衝突裁定ポリシー』により、誤字・翻訳などの微修正は即マージ、互換拡張は原著者にメンション＋7日間無応答保護、根幹改変は原著者の拒否権尊重＋酒場の噂話（rumors/）並行収録、憲章・ロードマップ変更は72時間公開 RFC で合意形成します。",
            ),
            (
                "コントリビューターへの報酬や名誉システムはありますか？",
                "最初の PR がマージされると《黒鉄宮・生命の碑》に永久銘刻され、GitHub プロフィールに貼れる NerveGear 風 SVG プレイヤーステータスカードが自動生成されます。層主は階層の永久クレジットと常駐 NPC 登場権を得られ、最終完成 PR 貢献者には唯一の Last Attack ボーナス称号が贈られます。",
            ),
        ]

    # Build featured ItemList dynamically from ground-truth floors-data.json
    list_elements = []
    for pos, num in enumerate(FEATURED_DEMO_FLOORS, start=1):
        f = floors_map.get(num, {})
        pad = f"{num:03d}"
        if lang == "en":
            fname = f.get("name_en") or f.get("name") or f"Floor {pad}"
        else:
            fname = f.get("name") or f.get("name_en") or f"Floor {pad}"
        list_elements.append({
            "@type": "ListItem",
            "position": pos,
            "name": f"Floor {pad} {fname}",
            "url": f"{BASE_URL}/demos/floor-{pad}/",
        })

    distributions = [
        {
            "@type": "DataDownload",
            "encodingFormat": "application/json",
            "contentUrl": f"{BASE_URL}/world-state.json",
            "name": "Live World-State Snapshot (JSON)",
        },
        {
            "@type": "DataDownload",
            "encodingFormat": "application/json",
            "contentUrl": f"{BASE_URL}/floors-data.json",
            "name": "100-Floor Structured Registry (JSON)",
        },
        {
            "@type": "DataDownload",
            "encodingFormat": "application/json",
            "contentUrl": f"{BASE_URL}/builders.json",
            "name": "Monument of Builders Registry (JSON)",
        },
        {
            "@type": "DataDownload",
            "encodingFormat": "application/json",
            "contentUrl": f"{BASE_URL}/shared/models/manifest.json",
            "name": "Shared 3D PBR Model Catalog Manifest (JSON)",
        },
        {
            "@type": "DataDownload",
            "encodingFormat": "text/markdown",
            "contentUrl": f"{BASE_URL}/llms-full.txt",
            "name": "Full AI Context Archive (llms-full.txt)",
        },
    ]
    if (DOCS / "leaderboard" / "ledger.json").is_file():
        distributions.append({
            "@type": "DataDownload",
            "encodingFormat": "application/json",
            "contentUrl": f"{BASE_URL}/leaderboard/ledger.json",
            "name": "Verifiable Public Contribution Ledger (JSON)",
        })

    graph = [
        {
            "@type": "WebSite",
            "@id": f"{BASE_URL}/#website",
            "url": f"{BASE_URL}/",
            "name": site_name,
            "alternateName": "Open-Source Aincrad 100-Floor Co-Creation Archive",
            "inLanguage": lang_order,
            "publisher": {"@id": f"{BASE_URL}/#org"},
        },
        {
            "@type": "Organization",
            "@id": f"{BASE_URL}/#org",
            "name": "SAO 100 Floors Community",
            "url": REPO_URL,
            "sameAs": SAME_AS_URLS,
            "knowsAbout": KNOWS_ABOUT,
        },
        {
            "@type": "WebPage",
            "@id": f"{page_url}#webpage",
            "url": page_url,
            "name": page_name,
            "description": page_desc,
            "inLanguage": in_lang,
            "isPartOf": {"@id": f"{BASE_URL}/#website"},
            "about": {"@id": f"{BASE_URL}/#dataset"},
            "mainEntity": {"@id": f"{page_url}#game"},
            "primaryImageOfPage": {
                "@type": "ImageObject",
                "url": OG_IMAGE,
                "width": 1280,
                "height": 640,
            },
            "dateModified": today,
        },
        {
            "@type": "SoftwareSourceCode",
            "@id": f"{BASE_URL}/#repo",
            "name": "sao-100-floors",
            "codeRepository": REPO_URL,
            "license": [
                "https://creativecommons.org/licenses/by-sa/4.0/",
                "https://opensource.org/licenses/MIT",
            ],
            "programmingLanguage": ["Markdown", "YAML", "Python", "JavaScript", "TypeScript", "GLSL", "WGSL"],
            "runtimePlatform": ["Web Browser (WebGL2 / WebGPU)", "Three.js", "Rapier3D", "Python 3.10+", "Node.js 22+"],
            "isBasedOn": SEED_REPO_URL,
            "version": metrics["world_pack_version"],
            "creator": {"@id": f"{BASE_URL}/#org"},
            "description": (
                f"Open-source fan-made Aincrad 100-floor worldbuilding archive (The Seed World-Pack #001) "
                f"with {d} browser-playable demos ({d3} 3D + {d2} 2D), {fd} floor dossiers, {tm} shared 3D .glb assets "
                f"({em} cross-floor Meshopt PBR + {fm} F001), neuro-symbolic Cardinal engine, transformed BSC5 Sky Lab {metrics['sky_version']}, "
                f"AI integration contracts, and WebMCP agent tools."
            ),
        },
        {
            "@type": "Dataset",
            "@id": f"{BASE_URL}/#dataset",
            "name": "SAO 100 Floors — Structured Aincrad 100-Floor Worldbuilding Archive",
            "description": (
                f"Machine-readable open-source archive covering {lit}/100 illuminated floors, {fd} structured floor dossiers, "
                f"{tm} shared 3D PBR .glb assets, {bld} Monument Builders, full-sensory environment.yaml specs, "
                f"boss mechanics, and AI NPC schedules."
            ),
            "url": f"{BASE_URL}/",
            "license": "https://creativecommons.org/licenses/by-sa/4.0/",
            "creator": {"@id": f"{BASE_URL}/#org"},
            "isAccessibleForFree": True,
            "dateModified": today,
            "keywords": KNOWS_ABOUT,
            "distribution": distributions,
        },
        {
            "@type": "DataCatalog",
            "@id": f"{BASE_URL}/#catalog",
            "name": "SAO 100 Floors Shared Labs & Asset Catalog",
            "url": f"{BASE_URL}/shared/models/",
            "publisher": {"@id": f"{BASE_URL}/#org"},
            "dataset": [{"@id": f"{BASE_URL}/#dataset"}],
            "hasPart": [
                {"@type": "WebPage", "name": "Shared 3D PBR Model Catalog", "url": f"{BASE_URL}/shared/models/"},
                {"@type": "WebPage", "name": "ACL Creature Library", "url": f"{BASE_URL}/creature-library/"},
                {"@type": "WebPage", "name": "Kirito 71-Clip Avatar Lab", "url": f"{BASE_URL}/shared/avatar/"},
                {"@type": "WebPage", "name": "Contributor Leaderboard", "url": f"{BASE_URL}/leaderboard/"},
            ],
        },
        {
            "@type": "VideoGame",
            "@id": f"{page_url}#game",
            "name": game_name,
            "url": f"{page_url}#showcase",
            "applicationCategory": "Game",
            "operatingSystem": "Web Browser (WebGL2 / WebGPU)",
            "gamePlatform": "Web Browser",
            "playMode": "SinglePlayer",
            "genre": ["Action RPG", "Open-Source Worldbuilding"],
            "isAccessibleForFree": True,
            "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
            "featureList": [
                f"{d} instant browser-playable Aincrad floors ({d3} 3D + {d2} data-driven 2D)",
                "Astronomically transformed Shared Sky v0.3 with rotated BSC5 star catalog and 35 NASA eclipses",
                "Neuro-symbolic Cardinal engine with JSON-Schema enum-locked LLM narration",
                "Multi-engine Web3D showcase: Three.js WebGPU/TSL + Rapier3D, Native WebGL2, Cinema Contact AO",
                "46-bone cross-floor Avatar Rig v2.0.0 with 71 motion clips and Meshopt PBR asset catalog",
                "Git-native 4-tier worldbuilding governance and verifiable public contribution ledger",
            ],
            "image": OG_IMAGE,
            "publisher": {"@id": f"{BASE_URL}/#org"},
        },
        {
            "@type": "VideoObject",
            "@id": f"{page_url}#trailer",
            "name": trailer_name,
            "description": trailer_desc,
            "thumbnailUrl": OG_IMAGE,
            "contentUrl": TRAILER_URL,
            "encodingFormat": "video/mp4",
            "uploadDate": "2026-12-31",
            "duration": "PT36S",
        },
        {
            "@type": "ItemList",
            "@id": f"{page_url}#featured-demos",
            "name": itemlist_name,
            "numberOfItems": len(list_elements),
            "itemListElement": list_elements,
        },
        {
            "@type": "FAQPage",
            "@id": f"{page_url}#faq",
            "mainEntity": [
                {
                    "@type": "Question",
                    "name": q,
                    "acceptedAnswer": {"@type": "Answer", "text": a},
                }
                for q, a in faq_items
            ],
        },
    ]

    payload = json.dumps({"@context": "https://schema.org", "@graph": graph}, ensure_ascii=False, indent=2)
    payload = payload.replace("</", r"<\/")
    return f'\n  <script type="application/ld+json">\n{payload}\n  </script>\n  '


def build_demo_dir_html(metrics: dict, base_rel: str, lang: str) -> str:
    items: list[str] = []
    for f in metrics["demo_floors"]:
        pad = f"{f['floor']:03d}"
        kind_tag = "2D DATA-DRIVEN" if f["floor"] in PROTOTYPE_2D_FLOORS else "3D"
        subpages = f.get("demo_subpages") or []
        if "boss.html" in subpages:
            kind_tag = "3D + BOSS"
        elif "3d.html" in subpages:
            kind_tag = "3D + 2D"
        elif "showcase.html" in subpages:
            kind_tag = "3D CINEMA"
        elif f["floor"] == 84:
            kind_tag = "WEBGPU RPG"
        elif f["floor"] == 60:
            kind_tag = "NATIVE WEBGL2"
        elif f["floor"] == 61:
            kind_tag = "3D (WIP)"

        primary_rel = primary_demo_rel(f["floor"], subpages)
        if lang == "en":
            raw = f.get("name_en") or f.get("name") or f"Floor {pad}"
            title = re.sub(r"^Floor\s+\d+\s*[:：—\-]\s*", "", raw, flags=re.IGNORECASE).strip() or raw
            sub_note = f.get("keeper") or "Community"
            if f["floor"] == 74 and primary_rel.endswith("world/"):
                sub_note += " · incl. inn prototype"
            elif f["floor"] == 20 and primary_rel.endswith("3d.html"):
                sub_note += " · incl. 2D entry"
            elif subpages:
                sub_note += f" · incl. {subpages[0]}"
        elif lang == "ja":
            title = f.get("name") or f.get("name_en") or f"Floor {pad}"
            sub_note = f.get("keeper") or "コミュニティ"
            if f["floor"] == 74 and primary_rel.endswith("world/"):
                sub_note += " · 宿屋原型併設"
            elif f["floor"] == 20 and primary_rel.endswith("3d.html"):
                sub_note += " · 2D 入口併設"
            elif subpages:
                sub_note += f" · {subpages[0]} 併設"
        else:
            title = f.get("name") or f.get("name_en") or f"Floor {pad}"
            sub_note = f.get("keeper") or "社群共維護"
            if f["floor"] == 74 and primary_rel.endswith("world/"):
                sub_note += " · 含旅舍原型"
            elif f["floor"] == 20 and primary_rel.endswith("3d.html"):
                sub_note += " · 含 2D 入口"
            elif subpages:
                sub_note += f" · 含 {subpages[0]}"

        href = f"{base_rel}{primary_rel}"
        items.append(
            f'            <a class="demo-dir-item" href="{href}">'
            f'<span>F{pad} · {html.escape(kind_tag)}</span>'
            f'<strong>{html.escape(title)}</strong>'
            f'<small>{html.escape(sub_note)}</small></a>'
        )

    # Append shared labs & tools so crawlers & users reach every lab from the homepage
    shared_labs = [
        (f"{base_rel}demos/sky-lab/", "LAB · SHARED SKY", f"Sky Lab {metrics['sky_version']}", "JST + BSC5 + NASA eclipses"),
        (f"{base_rel}shared/near-weather/", "LAB · WEATHER", "Near-Weather Pineglow", "Snow / rain / fog module"),
        (f"{base_rel}shared/avatar/", "LAB · AVATAR v2", f"Kirito {metrics['avatar_clips']} Clips Lab", "46-bone rig & 8 weapons"),
        (f"{base_rel}shared/avatar/library.html", "LAB · AVATAR LIB", "Avatar Asset Library", "3D preview & AI guide"),
        (f"{base_rel}creature-library/", "ACL · CREATURES", "Creature Library", "Versioned monster catalog"),
        (f"{base_rel}shared/models/", "LAB · 3D CATALOG", f"Shared Models ({metrics['ext_models_count']}+{metrics['f001_models_count']})", "CC BY-SA 4.0 Meshopt PBR"),
        (f"{base_rel}shared/aincrad-ui/", "LAB · SYSTEM UI", "Shared SAO Menu UI", "19 SVG icons & zip"),
        (f"{base_rel}shared/aincrad-hud/", "LAB · TOUCH HUD", "Touch HUD (RFC-0004)", "Mobile dual-thumb controls"),
        (f"{base_rel}shared/shell/", "LAB · TOWER SHELL", "RFC-0011 Shell Prototype", "Unified mount & floor switch"),
        (f"{base_rel}shared/link-start-demo.html", "LAB · LINK START", "Shared Login Overlay", "3-line drop-in intro"),
    ]
    for href, badge, title, note in shared_labs:
        items.append(
            f'            <a class="demo-dir-item" href="{href}">'
            f'<span>{html.escape(badge)}</span>'
            f'<strong>{html.escape(title)}</strong>'
            f'<small>{html.escape(note)}</small></a>'
        )
    return "\n" + "\n".join(items) + "\n            "


def sync_homepage_static_seo(
    floors: list[dict],
    metrics: dict,
    commits: list[dict] | None = None,
) -> list[str]:
    floors_map = {int(f["floor"]): f for f in floors}
    today = metrics["today"]
    lit_str = f"{metrics['lit_count']:02d} / 100"
    upper_str = str(metrics["open_upper"])
    builders_str = f"{metrics['builders_count']:02d}"
    d = str(metrics["demo_count"])
    d3 = str(metrics["demo_3d"])
    d2 = str(metrics["demo_2d"])
    fd = str(metrics["floor_dirs_count"])
    tm = str(metrics["total_models_count"])
    em = str(metrics["ext_models_count"])

    meta_by_lang = {
        "zh": {
            "desc": f"必須是真的飛上去的鋼鐵之城。SAO 100 Floors 是全球玩家與 AI 協作的開源非營利同人世界觀檔案庫（The Seed World-Pack #001）：已點亮 {metrics['lit_count']}/100 層、建檔 {fd} 層與 {d} 座免安裝瀏覽器實機世界（{d3} 座 3D WebGL／WebGPU＋{d2} 座 2D 機制原型）、{tm} 款共用 3D 模型、71 動作庫與全感官環境參數。",
            "og_title": f"SAO 100 Floors — {d} 座免安裝實機世界 × 刀劍神域 100 層開源共創計畫",
            "og_desc": f"全球玩家與 AI 聯手建成艾恩葛朗特 1 至 100 層：{d} 座瀏覽器實機 3D／2D 世界即點即玩、{fd} 層世界規格、{tm} 款共用 3D PBR 模型與全感官環境參數（CC BY-SA 4.0 + MIT）。",
            "tw_title": f"SAO 100 Floors — {d} 座實機世界 × 100 層開源共創計畫",
            "tw_desc": f"必須是真的飛上去的鋼鐵之城。互動式 3D 百層觀測站、{d} 座瀏覽器可玩世界與全球開源同人資料庫（CC BY-SA 4.0 + MIT）。",
        },
        "en": {
            "title": f"SAO 100 Floors — Open-Source Aincrad 100-Floor Floating Castle Archive & {d} Live Worlds",
            "desc": f"It has to be a real floating castle of steel. SAO 100 Floors is an open-source, non-commercial Aincrad worldbuilding archive (The Seed World-Pack #001) featuring {d} instant browser-playable worlds ({d3} 3D WebGL/WebGPU + {d2} 2D prototypes), {fd} floor dossiers, {tm} shared 3D .glb assets, and full-sensory YAML specs.",
            "og_title": f"SAO 100 Floors — {d} Browser-Playable Worlds & Aincrad Open-Source Archive",
            "og_desc": f"Explore {d} instant browser-playable 3D/2D floors, {fd} floor dossiers, {tm} shared 3D .glb models, and full-sensory YAML specs built by global fans and AI (CC BY-SA 4.0 + MIT).",
            "tw_title": f"SAO 100 Floors — {d} Playable Worlds & Open-Source Aincrad Archive",
            "tw_desc": f"Interactive Three.js 3D observatory, {d} browser-playable worlds & open-source Aincrad 100-floor archive (CC BY-SA 4.0 + MIT).",
        },
        "ja": {
            "title": f"SAO 100 Floors — アインクラッド全100層オープンソース共創プロジェクト & {d}の実機ワールド",
            "desc": f"「本当に空へ浮かぶ、鋼鉄の城でなければならない。」SAO 100 Floors は、アインクラッド第1〜100層（未踏の第76〜99層含む）のシナリオ、ボス仕様、魔法なし剣技、五感環境パラメータを構築し、{d}のブラウザ実機3D／2Dワールド（{fd}階層収録）と共用{tm}種3Dモデルを公開する非営利オープンソース企画（The Seed World-Pack #001）です。",
            "og_title": f"SAO 100 Floors — {d}の実機ワールド × アインクラッド全100層オープンソース共創",
            "og_desc": f"{d}のブラウザ実機3D／2Dワールドを今すぐプレイ。{fd}階層の五感環境YAML、ボス仕様、共用{tm}種3Dモデル、71モーションを無料公開中（CC BY-SA 4.0 + MIT）。",
            "tw_title": f"SAO 100 Floors — {d}の実機ワールド × 全100層共創プロジェクト",
            "tw_desc": f"アインクラッド全100層を世界中のプレイヤーとAIで構築する非営利オープンソースアーカイブ＆Web3D観測塔（{d}階層即プレイ可）。",
        },
    }

    updated: list[str] = []
    targets = [
        ("index.html", "./", "zh"),
        ("en/index.html", "../", "en"),
        ("ja/index.html", "../", "ja"),
    ]

    for rel_file, base_rel, lang in targets:
        path = DOCS / rel_file
        if not path.is_file():
            continue
        txt = path.read_text(encoding="utf-8")
        m = meta_by_lang[lang]

        if "title" in m:
            txt = re.sub(
                r"(<title>)(.*?)(</title>)",
                lambda mo: f"{mo.group(1)}{html.escape(m['title'])}{mo.group(3)}",
                txt,
                count=1,
                flags=re.S,
            )
        txt = re.sub(
            r'(<meta\s+name="description"\s+content=")[^"]*(")',
            lambda mo: f'{mo.group(1)}{html.escape(m["desc"], quote=True)}{mo.group(2)}',
            txt,
            count=1,
        )
        txt = re.sub(
            r'(<meta\s+property="og:title"\s+content=")[^"]*(")',
            lambda mo: f'{mo.group(1)}{html.escape(m["og_title"], quote=True)}{mo.group(2)}',
            txt,
            count=1,
        )
        txt = re.sub(
            r'(<meta\s+property="og:description"\s+content=")[^"]*(")',
            lambda mo: f'{mo.group(1)}{html.escape(m["og_desc"], quote=True)}{mo.group(2)}',
            txt,
            count=1,
        )
        txt = re.sub(
            r'(<meta\s+name="twitter:title"\s+content=")[^"]*(")',
            lambda mo: f'{mo.group(1)}{html.escape(m["tw_title"], quote=True)}{mo.group(2)}',
            txt,
            count=1,
        )
        txt = re.sub(
            r'(<meta\s+name="twitter:description"\s+content=")[^"]*(")',
            lambda mo: f'{mo.group(1)}{html.escape(m["tw_desc"], quote=True)}{mo.group(2)}',
            txt,
            count=1,
        )

        # Inline stat markers
        txt = replace_marker(txt, "SEO_STAT_LIT", lit_str)
        txt = replace_marker(txt, "SEO_STAT_UPPER", upper_str)
        txt = replace_marker(txt, "SEO_STAT_BUILDERS", builders_str)
        txt = replace_marker(txt, "SEO_STAT_DEMOS", d)
        txt = replace_marker(txt, "SEO_STAT_DEMOS_3D", d3)
        txt = replace_marker(txt, "SEO_STAT_DEMOS_2D", d2)
        txt = replace_marker(txt, "SEO_STAT_DOSSIERS", fd)
        txt = replace_marker(txt, "SEO_STAT_MODELS", tm)
        txt = replace_marker(txt, "SEO_STAT_MODELS_EXT", em)
        txt = replace_marker(txt, "SEO_SYNC_DATE", today)

        # Auto-refresh live-pulse-bar text from latest substantive git commits
        if commits and "<!-- SEO_LIVE_PULSE_START -->" in txt:
            def _clip(s: str, n: int = 58) -> str:
                s = re.sub(r"\s+", " ", s).strip()
                if len(s) <= n:
                    return s
                cut = s[:n].rsplit(" ", 1)[0]
                return (cut if len(cut) >= n // 2 else s[:n]).rstrip(" ,.;:&") + "…"
            top_titles = [html.escape(_clip(c["title"])) for c in commits[:3]]
            prefix = {"zh": "最新同步：", "en": "Latest updates: ", "ja": "最新更新："}[lang]
            pulse_tail = {
                "zh": f" · 全塔 {metrics['lit_count']}/100 層點亮 · {d} 座實機 · {tm} 款 3D .glb",
                "en": f" · {metrics['lit_count']}/100 lit · {d} playable · {tm} .glb assets",
                "ja": f" · {metrics['lit_count']}/100層点灯 · {d}階層実機 · {tm}種 3D .glb",
            }[lang]
            txt = replace_marker(txt, "SEO_LIVE_PULSE", prefix + " · ".join(top_titles) + pulse_tail)

        # Rebuild JSON-LD @graph cleanly if markers exist, else fallback dateModified update
        if "<!-- SEO_JSONLD_START -->" in txt:
            txt = replace_marker(txt, "SEO_JSONLD", build_homepage_jsonld(lang, metrics, floors_map))
        else:
            txt = re.sub(
                r'("dateModified"\s*:\s*")\d{4}-\d{2}-\d{2}(")',
                rf"\g<1>{today}\g<2>",
                txt,
            )

        # Rebuild expandable demo + shared lab directory
        if "<!-- SEO_DEMO_DIR_START -->" in txt:
            txt = replace_marker(txt, "SEO_DEMO_DIR", build_demo_dir_html(metrics, base_rel, lang))

        # Build concise <noscript> list of all illuminated floors & demos for non-JS bots
        list_items: list[str] = []
        for f in floors:
            if f.get("status") == "open":
                continue
            pad = f"{f['floor']:03d}"
            title = html.escape(f.get("name_en") or f.get("name", "")) if lang == "en" else html.escape(f.get("name", ""))
            has_demo = bool(f.get("has_demo")) or (DEMOS_DIR / f"floor-{pad}" / "index.html").is_file()
            if has_demo:
                href = f"{base_rel}{primary_demo_rel(f['floor'], f.get('demo_subpages'))}"
                tag = "3D" if f.get("demo_kind", "3d") == "3d" else "2D"
                list_items.append(f'                  <li><a href="{href}">Floor {pad} {title} ({tag})</a></li>')
            elif f.get("folder"):
                href = f"{REPO_URL}/tree/main/floors/{f['folder']}"
                list_items.append(f'                  <li><a href="{href}">Floor {pad} {title}</a></li>')

        noscript_block = "\n                <ul>\n" + "\n".join(list_items) + "\n                </ul>\n                "
        txt = replace_marker(txt, "SEO_NOSCRIPT_FLOORS", noscript_block)
        path.write_text(txt, encoding="utf-8")
        updated.append(rel_file)

    return updated


def sync_markdown_companions(metrics: dict) -> None:
    blocks = {
        "index.md": (
            f"\n- **已建檔樓層資料夾**：{metrics['floor_dirs_count']} / 100 層\n"
            f"- **已點亮進度**：{metrics['lit_count']} / 100 層（F76–F99 尚有 {metrics['open_upper']} 層開放認領）\n"
            f"- **瀏覽器免安裝實機可玩**：{metrics['demo_count']} 座（{metrics['demo_3d']} 座 Three.js WebGL／WebGPU 3D 世界與原型＋{metrics['demo_2d']} 座資料驅動 2D 原型）\n"
            f"- **跨層共用資源**：共用 3D PBR 模型 {metrics['total_models_count']} 款（含 {metrics['ext_models_count']} 款跨層 Meshopt 擴充庫＋{metrics['f001_models_count']} 款第 1 層模型）、{metrics['avatar_clips']} 動作 Kirito Avatar v2.0.0（含 `library.html`）、Sky Lab {metrics['sky_version']}、近景天氣模組、共用系統選單與雙指觸控 HUD。\n"
        ),
        "en/index.md": (
            f"\n- **Structured Floor Dossiers**: {metrics['floor_dirs_count']} / 100 floors\n"
            f"- **Tower Progress**: {metrics['lit_count']} / 100 illuminated ({metrics['open_upper']} uncharted F76–F99 floors open)\n"
            f"- **Instant Browser-Playable Worlds**: {metrics['demo_count']} floors ({metrics['demo_3d']} Three.js WebGL/WebGPU 3D worlds & prototypes + {metrics['demo_2d']} data-driven 2D mechanic prototypes)\n"
            f"- **Shared Tower Assets**: {metrics['total_models_count']} shared 3D `.glb` models ({metrics['ext_models_count']} cross-floor Meshopt PBR pack + {metrics['f001_models_count']} Floor 001 assets), {metrics['avatar_clips']}-clip Kirito Avatar Lab v2.0.0 (`library.html`), Sky Lab {metrics['sky_version']}, Near-Weather module, shared system menu & dual-thumb Touch HUD.\n"
        ),
        "ja/index.md": (
            f"\n- **構築済み階層フォルダ**：{metrics['floor_dirs_count']} / 100 層\n"
            f"- **進捗状況**：{metrics['lit_count']} / 100 層点灯済み（未踏の第76〜99層は残り {metrics['open_upper']} 層募集中）\n"
            f"- **ブラウザ即プレイ可能階層**：{metrics['demo_count']} 階層（{metrics['demo_3d']}の WebGL / WebGPU 3D ワールド＋{metrics['demo_2d']}つのデータ駆動 2D 原型）\n"
            f"- **全層共用アセット**：共用 3D `.glb` モデル {metrics['total_models_count']} 種（クロスフロア Meshopt PBR {metrics['ext_models_count']}種＋第1層 {metrics['f001_models_count']}種）、{metrics['avatar_clips']}モーション Avatar Lab v2.0.0（`library.html` 完備）、Sky Lab {metrics['sky_version']}、近景天候モジュール、共用システムメニュー＆タッチ HUD。\n"
        ),
    }
    for rel, inner in blocks.items():
        p = DOCS / rel
        if p.is_file():
            txt = p.read_text(encoding="utf-8")
            if "<!-- SEO_MD_PROGRESS_START -->" in txt:
                p.write_text(replace_marker(txt, "SEO_MD_PROGRESS", inner), encoding="utf-8")


def sync_shared_models_catalog(manifest: dict | None, metrics: dict) -> None:
    page = DOCS / "shared" / "models" / "index.html"
    if not page.is_file() or not manifest:
        return
    txt = page.read_text(encoding="utf-8")
    em = metrics["ext_models_count"]
    fm = metrics["f001_models_count"]
    tm = metrics["total_models_count"]
    cats = manifest.get("categories") or {}
    d = metrics["demo_count"]

    txt = re.sub(
        r"<title>.*?</title>",
        f"<title>共用 3D PBR 模型圖鑑（{em}+{fm} 款）| SAO 100 Floors</title>",
        txt,
        count=1,
        flags=re.S,
    )
    txt = re.sub(
        r'(<meta\s+name="description"\s+content=")[^"]*(")',
        rf'\g<1>SAO 100 Floors 全服共用 3D PBR 模型庫（CC BY-SA 4.0）：{em} 款跨樓層 NPC、魔物、經典兵器、地標建築、玩家素體與道具 Meshopt 輕量化 .glb 模型（加上第 1 層 {fm} 款共 {tm} 款），支援一鍵複製 Three.js 載入程式。\g<2>',
        txt,
        count=1,
    )
    txt = re.sub(
        r'(<meta\s+property="og:title"\s+content=")[^"]*(")',
        rf'\g<1>共用 3D PBR 模型圖鑑（{em} 款跨層模型＋{fm} 款第 1 層資產）| SAO 100 Floors\g<2>',
        txt,
        count=1,
    )
    txt = re.sub(
        r'"description"\s*:\s*"Open-source CC BY-SA 4\.0 library of \d+ cross-floor 3D PBR \.glb models[^"]*"',
        f'"description": "Open-source CC BY-SA 4.0 library of {em} cross-floor 3D PBR .glb models (plus {fm} Floor 001 assets, {tm} total) with Meshopt compression."',
        txt,
        count=1,
    )
    txt = re.sub(r">\d+ 座實機世界<", f">{d} 座實機世界<", txt)
    txt = re.sub(r"收錄 <strong>\d+ 款跨樓層", f"收錄 <strong>{em} 款跨樓層", txt)
    txt = re.sub(r"第 1 層 \d+ 款歐式建築與主角兵器，全倉庫共 <strong>\d+ 款", f"第 1 層 {fm} 款歐式建築與主角兵器，全倉庫共 <strong>{tm} 款", txt)
    txt = re.sub(r'data-cat="all">全部 \(\d+\)</button>', f'data-cat="all">全部 ({em})</button>', txt)
    if cats.get("weapons"):
        txt = re.sub(r'data-cat="weapons">武器重盾 \(\d+\)</button>', f'data-cat="weapons">武器重盾 ({cats["weapons"]})</button>', txt)

    # Ensure rel="describedby" exists
    if 'rel="describedby"' not in txt:
        txt = txt.replace(
            '<link rel="canonical" href="https://waterdolphinkiller.github.io/sao-100-floors/shared/models/" />',
            '<link rel="canonical" href="https://waterdolphinkiller.github.io/sao-100-floors/shared/models/" />\n  <link rel="describedby" href="https://waterdolphinkiller.github.io/sao-100-floors/llms.txt" type="text/markdown" />',
            1,
        )

    # Inject static crawlable <noscript> list of every .glb model in manifest.json
    ns_items = []
    for m in manifest.get("models", []):
        rel_glb = m.get("path", "").replace("docs/shared/models/", "./")
        name_zh = html.escape(m.get("name_zh", m.get("id", "")))
        name_en = html.escape(m.get("name_en", ""))
        cat = html.escape(m.get("category", ""))
        size_kb = m.get("size_kb", "")
        h = m.get("target_height_m", "")
        ns_items.append(f'<li><a href="{html.escape(rel_glb)}">{name_zh} ({name_en})</a> — {cat}, {size_kb} KB, {h}m</li>')
    ns_inner = (
        f'\n        <p>共 {em} 款跨樓層共用 .glb 模型（可啟用 JavaScript 預覽縮圖與篩選，或下載 <a href="./manifest.json" style="color:var(--brass-bright);">manifest.json</a>）：</p>\n'
        f'        <ul>\n          ' + "\n          ".join(ns_items) + "\n        </ul>\n      "
    )
    if "<!-- SEO_MODELS_NOSCRIPT_START -->" in txt:
        txt = replace_marker(txt, "SEO_MODELS_NOSCRIPT", ns_inner)
    else:
        txt = re.sub(
            r"<noscript>.*?</noscript>",
            lambda _: f"<noscript><!-- SEO_MODELS_NOSCRIPT_START -->{ns_inner}<!-- SEO_MODELS_NOSCRIPT_END --></noscript>",
            txt,
            count=1,
            flags=re.S,
        )

    page.write_text(txt, encoding="utf-8")


def build_llms_files(
    floors: list[dict] | dict,
    builders: list[dict],
    today: str | dict | None = None,
    lb_meta: dict | None = None,
) -> None:
    """Backward-compatible entry point (supports legacy (floors, builders, today, lb_meta))."""
    if isinstance(floors, dict):
        _write_llms_files(floors, builders, today if isinstance(today, dict) else lb_meta)
        return
    date_str = today if isinstance(today, str) else head_commit_info()[1]
    manifest = load_json_optional(DOCS / "shared" / "models" / "manifest.json")
    metrics = collect_metrics(floors, builders, manifest if isinstance(manifest, dict) else None, lb_meta)
    metrics["today"] = date_str
    _write_llms_files(metrics, builders, lb_meta)


def main() -> int:
    floors = json.loads((DOCS / "floors-data.json").read_text(encoding="utf-8"))
    builders = json.loads((DOCS / "builders.json").read_text(encoding="utf-8"))
    manifest = load_json_optional(DOCS / "shared" / "models" / "manifest.json")
    lb_meta = load_json_optional(DOCS / "leaderboard" / "meta.json")
    if isinstance(lb_meta, dict) and not lb_meta.get("contentLastMod"):
        lb_meta = None

    metrics = collect_metrics(floors, builders, manifest if isinstance(manifest, dict) else None, lb_meta if isinstance(lb_meta, dict) else None)
    commits = collect_recent_commits(25)

    url_count = build_sitemap(metrics["today"], lb_meta if isinstance(lb_meta, dict) else None)
    build_feeds(commits, metrics)
    build_world_state(metrics, lb_meta if isinstance(lb_meta, dict) else None, commits)
    synced_pages = sync_homepage_static_seo(floors, metrics, commits)
    sync_markdown_companions(metrics)
    sync_shared_models_catalog(manifest if isinstance(manifest, dict) else None, metrics)
    _write_llms_files(metrics, builders, lb_meta if isinstance(lb_meta, dict) else None)

    print(
        f"SEO/GEO sync complete (date={metrics['today']}): "
        f"{metrics['lit_count']}/100 lit, {metrics['floor_dirs_count']} dossiers, "
        f"{metrics['demo_count']} demos ({metrics['demo_3d']} 3D + {metrics['demo_2d']} 2D), "
        f"{metrics['total_models_count']} .glb models, {metrics['builders_count']} builders; "
        f"{url_count} sitemap URLs, {len(commits)} feed items, synced {synced_pages}."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
