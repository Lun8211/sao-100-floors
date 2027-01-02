#!/usr/bin/env python3
"""Data-driven Glossary Consistency Linter for SAO 100 Floors (stdlib only, UTF-8).

Single source of truth:
  - Canonical terms are loaded dynamically from systems/dictionary/canon.json
    and shared UI/item terms from systems/dictionary/common.json.
  - Optional mistranslation / variant rules are loaded from
    systems/dictionary/glossary-rules.json (entries removed from canon.json /
    common.json are automatically skipped so early-stage edits never break CI).

Usage:
  python scripts/glossary_lint.py --warn                 # scan repo, non-blocking
  python scripts/glossary_lint.py --base HEAD^1 --warn   # PR-scoped changed files only
  python scripts/glossary_lint.py --json                 # machine-readable report
  python scripts/glossary_lint.py --strict               # exit 1 on findings
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
CANON_PATH = Path("systems/dictionary/canon.json")
COMMON_PATH = Path("systems/dictionary/common.json")
RULES_PATH = Path("systems/dictionary/glossary-rules.json")
SCAN_DIRS = ("floors", "docs/demos")
SCAN_SUFFIXES = {".md", ".yaml", ".yml", ".js", ".mjs", ".html"}
SKIP_PARTS = {"tests", "test", "vendor", "node_modules"}
FENCE_RE = re.compile(r"^\s*(`{3,}|~{3,})")


def load_rules(root: Path) -> list[dict]:
    """Load active canon and common entries joined with optional avoid-variant rules."""
    entries: list[dict] = []
    for rel_path in (CANON_PATH, COMMON_PATH):
        source_file = root / rel_path
        if source_file.is_file():
            entries.extend(json.loads(source_file.read_text(encoding="utf-8")))
    if not entries:
        return []
    rules_file = root / RULES_PATH
    extra_rules = json.loads(rules_file.read_text(encoding="utf-8")) if rules_file.is_file() else {}
    compiled = []
    for entry in entries:
        if entry.get("status") != "active":
            continue
        term_id = entry["id"]
        rule = extra_rules.get(term_id) or {}
        avoid = [v for v in rule.get("avoid", []) if isinstance(v, str) and v.strip()]
        if not avoid:
            continue
        text = entry.get("text") or {}
        preferred = " / ".join(text[k] for k in ("zh-Hant", "ja", "en") if text.get(k))
        patterns = []
        for variant in avoid:
            if variant.isascii():
                pat = re.compile(r"(?<![A-Za-z0-9_])" + re.escape(variant) + r"(?![A-Za-z0-9_])", re.I)
            else:
                pat = re.compile(re.escape(variant))
            patterns.append((variant, pat))
        compiled.append({
            "id": term_id,
            "preferred": preferred,
            "note": rule.get("note", ""),
            "patterns": patterns,
        })
    return compiled


def target_files(root: Path, base: str | None) -> list[Path]:
    if base:
        out = subprocess.check_output(
            ["git", "-c", "core.quotepath=false", "diff", "--name-only", "-z", "--diff-filter=ACMR", "--end-of-options", base, "--", *SCAN_DIRS],
            cwd=root,
        ).decode("utf-8", errors="surrogateescape")
        candidates = [root / name for name in out.split("\0") if name]
    else:
        candidates = []
        for folder in SCAN_DIRS:
            base_dir = root / folder
            if base_dir.is_dir():
                candidates.extend(sorted(base_dir.rglob("*")))
    files = []
    for path in candidates:
        if not path.is_file() or path.suffix.lower() not in SCAN_SUFFIXES:
            continue
        rel = path.relative_to(root)
        if any(part.lower() in SKIP_PARTS for part in rel.parts):
            continue
        if rel.name == "dictionary.json" or path.name.endswith(".min.js"):
            continue
        files.append(path)
    return files


def scan_file(path: Path, root: Path, rules: list[dict]) -> list[dict]:
    findings: list[dict] = []
    rel = path.relative_to(root).as_posix()
    is_md = path.suffix.lower() == ".md"
    fence_marker: str | None = None
    try:
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return findings
    for lineno, line in enumerate(lines, start=1):
        if is_md:
            m = FENCE_RE.match(line)
            if m:
                token = m.group(1)
                if fence_marker is None:
                    fence_marker = token
                elif token[0] == fence_marker[0] and len(token) >= len(fence_marker):
                    fence_marker = None
                continue
        if fence_marker is not None or len(line) > 4000:
            continue
        for rule in rules:
            for variant, pat in rule["patterns"]:
                if pat.search(line):
                    findings.append({
                        "file": rel,
                        "line": lineno,
                        "id": rule["id"],
                        "found": variant,
                        "preferred": rule["preferred"],
                        "snippet": line.strip()[:140],
                    })
                    break
    return findings


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", help="Only scan files changed relative to this git ref.")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--warn", action="store_true", help="Report findings without failing CI (default).")
    mode.add_argument("--strict", action="store_true", help="Exit 1 when any glossary warning is found.")
    parser.add_argument("--json", action="store_true", help="Emit JSON report (findings capped at 200).")
    parser.add_argument("--limit", type=int, default=30, help="Max findings printed in text mode.")
    args = parser.parse_args()

    rules = load_rules(ROOT)
    try:
        files = target_files(ROOT, args.base)
    except subprocess.CalledProcessError as error:
        print(f"Glossary Lint error: failed to diff against '{args.base}' (exit {error.returncode}).", file=sys.stderr)
        return 2
    findings: list[dict] = []
    for f in files:
        findings.extend(scan_file(f, ROOT, rules))

    if args.json:
        print(json.dumps({
            "rules": [r["id"] for r in rules],
            "files_scanned": len(files),
            "findings_count": len(findings),
            "findings": findings[:200],
        }, ensure_ascii=False, indent=2))
    else:
        print(f"Glossary Lint: {len(rules)} rule(s), {len(files)} file(s) scanned, {len(findings)} hit(s).")
        for item in findings[: args.limit]:
            print(f"  [{item['id']}] {item['file']}:{item['line']} — '{item['found']}' -> {item['preferred']}")
        if len(findings) > args.limit:
            print(f"  ... ({len(findings) - args.limit} more; use --json to inspect full list)")

    if args.strict and findings:
        return 1
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
