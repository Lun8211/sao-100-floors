"""Regression tests for applying proposals against the published dictionary."""
import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import build_dictionary_seo
import dictionary
import glossary_lint


class DictionaryTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.addCleanup(patch.stopall)
        patch.object(dictionary, "ROOT", self.root).start()
        self.scope = "floor010"
        self.path = self.root / dictionary.path_for(self.scope)
        self.path.parent.mkdir(parents=True)
        self.entry = {"id": "floor010.ui.exit", "kind": "ui", "text": {"zh-Hant": "出口", "en": "Exit"}, "status": "active"}

    def propose(self, before, after, scope=None):
        dictionary.apply_proposal({"version": 1, "scope": scope or self.scope, "change": {
            "before": before, "after": after, "reason": "補齊詞條",
        }})

    def test_apply_edit_conflict_and_reference_protection(self):
        self.propose(None, self.entry)
        revised = {**self.entry, "text": {"zh-Hant": "出口", "en": "Leave"}}
        self.propose(self.entry, revised)
        with self.assertRaisesRegex(ValueError, "內容有變更"):
            self.propose(self.entry, None)
        consumer = self.root / "docs/demos/floor-011/main.mjs"
        consumer.parent.mkdir(parents=True)
        consumer.write_text("t('floor010.ui.exit');", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "仍被引用"):
            self.propose(revised, None)
        deprecated = {**revised, "status": "deprecated"}
        self.propose(revised, deprecated)
        self.assertEqual(dictionary.read_scope(self.scope)[self.entry["id"]], deprecated)
        consumer.unlink()
        self.propose(deprecated, None)
        self.assertEqual(dictionary.read_scope(self.scope), {})

    def test_scope_and_placeholders_are_validated(self):
        with self.assertRaisesRegex(ValueError, "識別碼"):
            self.propose(None, {**self.entry, "id": "canon.ui.exit"})
        with self.assertRaisesRegex(ValueError, "插值"):
            self.propose(None, {**self.entry, "text": {"zh-Hant": "出口 {name}", "en": "Exit"}})
        self.assertFalse(self.path.exists())

    def test_catalog_indexes_area_environment_without_a_floor_map(self):
        directory = self.root / "floors/floor-001"
        source = directory / "areas/w12-east-ranch/environment.yaml"
        source.parent.mkdir(parents=True)
        source.write_text(
            'zone_id: "floor-001-w12-east-ranch"\nzone_name: "東牧場"\n'
            'nested:\n  zone_id: ignored\n  zone_name: ignored\n',
            encoding="utf-8",
        )
        self.assertFalse((directory / "map.yaml").exists())
        floors = {1: {"name": "起點之鎮", "keeper": "", "canon_anchor": True}}
        with patch.object(dictionary, "parse_index", return_value=floors), patch.object(dictionary, "enrich_from_floor_dirs"):
            catalog = dictionary.build_catalog({})

        self.assertEqual([row for row in catalog["sources"] if row["kind"] == "place"], [{
            "id": "floor-001-w12-east-ranch",
            "scope": "floor001",
            "kind": "place",
            "text": {"zh-Hant": "東牧場"},
            "source": "floors/floor-001/areas/w12-east-ranch/environment.yaml",
        }])
        self.assertEqual(catalog["entries"], [])

    def test_canon_requires_source_and_cannot_be_deleted(self):
        entry = {**self.entry, "id": "canon.term.bridge", "kind": "term"}
        with self.assertRaisesRegex(ValueError, "來源"):
            self.propose(None, entry, "canon")
        source = self.root / "source.md"
        source.write_text("Source", encoding="utf-8")
        entry["source"] = "source.md"
        self.propose(None, entry, "canon")
        with self.assertRaisesRegex(ValueError, "受保護"):
            self.propose(entry, None, "canon")

    def test_japanese_names_descriptions_and_placeholders_survive_proposal(self):
        original = {**self.entry, "text": {"zh-Hant": "{name}的出口", "en": "{name}'s exit"}}
        self.propose(None, original)
        translated = {
            **original, "text": {**original["text"], "ja": "{name}の出口"},
            "description": {"ja": "北門への通路。"},
        }
        self.propose(original, translated)
        self.assertEqual(dictionary.read_scope(self.scope)[original["id"]], translated)
        invalid = {**translated, "text": {**translated["text"], "ja": "出口はこちら"}}
        with self.assertRaisesRegex(ValueError, "text.ja"):
            self.propose(translated, invalid)
        self.assertEqual(dictionary.read_scope(self.scope)[original["id"]], translated)

    def test_seo_geo_outputs_have_closed_jsonld_hreflang_and_idempotency(self):
        repo_root = Path(__file__).resolve().parents[1]
        template = (repo_root / "docs/dictionary/index.html").read_text(encoding="utf-8")
        site = self.root / "docs/dictionary"
        site.mkdir(parents=True)
        (site / "index.html").write_text(template, encoding="utf-8")
        catalog = {
            "version": 1,
            "locales": dictionary.LANGUAGES,
            "floors": {"floor001": {"name": "起點之鎮（Town of Beginnings）", "keeper": "社群"}},
            "entries": [{
                "id": "canon.term.teleport-gate",
                "scope": "canon",
                "kind": "term",
                "text": {"zh-Hant": "轉移門", "en": "Teleport Gate", "ja": "転移門"},
                "description": {"zh-Hant": "跨層傳送。", "en": "Travel gate.", "ja": "転移施設。"},
                "source": "systems/CORE_MECHANICS_SPEC.md#L92",
                "status": "active",
                "references": [],
            }],
            "sources": [{
                "id": "boss-floor-001",
                "scope": "floor001",
                "kind": "boss",
                "text": {"zh-Hant": "伊爾方", "en": "Illfang"},
                "source": "floors/floor-001/boss.md",
            }],
        }
        # Run twice to confirm full idempotency
        stats1 = build_dictionary_seo.generate_dictionary_seo(self.root, catalog)
        first_zh = (site / "index.html").read_text(encoding="utf-8")
        stats2 = build_dictionary_seo.generate_dictionary_seo(self.root, catalog)
        second_zh = (site / "index.html").read_text(encoding="utf-8")
        self.assertEqual(stats1, {"locales": 3, "categories": 1})
        self.assertEqual(stats1, stats2)
        self.assertEqual(first_zh, second_zh)
        for rel, expected_lang in (("index.html", "zh-Hant"), ("en/index.html", "en"), ("ja/index.html", "ja")):
            html_txt = (site / rel).read_text(encoding="utf-8")
            self.assertIn(f'lang="{expected_lang}"', html_txt)
            self.assertIn('hreflang="zh-Hant"', html_txt)
            self.assertIn('hreflang="en"', html_txt)
            self.assertIn('hreflang="ja"', html_txt)
            self.assertIn('rel="alternate" type="text/markdown"', html_txt)
            self.assertIn("轉移門", html_txt)
            self.assertIn("FAQPage", html_txt)
            self.assertNotIn("可以被 Google 與 AI 搜尋引擎收錄嗎", html_txt)
            self.assertNotIn("crawlable by Google and AI search engines", html_txt)
            self.assertNotIn("Google や AI 検索エンジンに正しくインデックス", html_txt)
            blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', html_txt, re.S)
            self.assertEqual(len(blocks), 1)
            self.assertNotIn("&amp;", blocks[0])
            data = json.loads(blocks[0])
            nodes = data["@graph"]
            ids = {n["@id"] for n in nodes if isinstance(n, dict) and "@id" in n}
            refs = set(re.findall(r'"@id"\s*:\s*"([^"]+)"', blocks[0]))
            self.assertEqual(refs - ids, set())
        self.assertTrue((site / "terms.jsonld").is_file())
        self.assertTrue((site / "categories/boss/index.html").is_file())
        self.assertTrue((site / "categories/boss/index.md").is_file())
        # Deleting a source category must purge stale generated category directory on rebuild
        empty_catalog = {**catalog, "sources": []}
        build_dictionary_seo.generate_dictionary_seo(self.root, empty_catalog)
        self.assertFalse((site / "categories/boss").exists())

    def test_glossary_lint_reads_canon_dynamically_and_ignores_deleted_rules(self):
        shared = self.root / "systems/dictionary"
        shared.mkdir(parents=True)
        (shared / "canon.json").write_text(json.dumps([{
            "id": "canon.term.teleport-gate",
            "kind": "term",
            "text": {"zh-Hant": "轉移門", "en": "Teleport Gate", "ja": "転移門"},
            "source": "spec.md",
            "status": "active",
        }], ensure_ascii=False), encoding="utf-8")
        (shared / "glossary-rules.json").write_text(json.dumps({
            "canon.term.teleport-gate": {"avoid": ["傳送門", "Warp Gate"]},
            "canon.term.deleted-term": {"avoid": ["舊詞"]},
        }, ensure_ascii=False), encoding="utf-8")
        sample = self.root / "floors/floor-001/guide.md"
        sample.parent.mkdir(parents=True)
        sample.write_text("前往傳送門\n```\n傳送門\n```\n舊詞\n", encoding="utf-8")
        rules = glossary_lint.load_rules(self.root)
        self.assertEqual([r["id"] for r in rules], ["canon.term.teleport-gate"])
        hits = glossary_lint.scan_file(sample, self.root, rules)
        self.assertEqual(len(hits), 1)
        self.assertEqual(hits[0]["found"], "傳送門")
        self.assertEqual(hits[0]["line"], 1)

    def test_entity_graph_auto_links_existing_floor_and_creature_hubs(self):
        repo_root = Path(__file__).resolve().parents[1]
        template = (repo_root / "docs/dictionary/index.html").read_text(encoding="utf-8")
        site = self.root / "docs/dictionary"
        site.mkdir(parents=True)
        (site / "index.html").write_text(template, encoding="utf-8")
        (self.root / "floors/floor-001").mkdir(parents=True)
        (self.root / "docs/creature-library").mkdir(parents=True)
        (self.root / "docs/creature-library/index.html").write_text("<!doctype html>", encoding="utf-8")
        catalog = {
            "version": 1,
            "locales": dictionary.LANGUAGES,
            "floors": {"floor001": {"name": "起點之鎮", "keeper": "社群"}},
            "entries": [{
                "id": "canon.term.safe-zone", "scope": "canon", "kind": "term",
                "text": {"zh-Hant": "安全圈", "en": "Safe Zone", "ja": "圏内"},
                "status": "active", "references": [],
            }],
            "sources": [{
                "id": "boss-floor-001", "scope": "floor001", "kind": "boss",
                "text": {"zh-Hant": "伊爾方"}, "source": "floors/floor-001/boss.md",
            }],
        }
        build_dictionary_seo.generate_dictionary_seo(self.root, catalog)
        graph = json.loads((site / "terms.jsonld").read_text(encoding="utf-8"))
        ids = {n["@id"] for n in graph["@graph"]}
        self.assertIn("https://waterdolphinkiller.github.io/sao-100-floors/floors/#collection", ids)
        self.assertIn("https://waterdolphinkiller.github.io/sao-100-floors/creature-library/#catalog", ids)
        boss_html = (site / "categories/boss/index.html").read_text(encoding="utf-8")
        blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', boss_html, re.S)
        boss_graph = json.loads(blocks[0])
        b_ids = {n["@id"] for n in boss_graph["@graph"] if "@id" in n}
        b_refs = set(re.findall(r'"@id"\s*:\s*"([^"]+)"', blocks[0]))
        self.assertEqual(b_refs - b_ids, set())
        self.assertIn("https://waterdolphinkiller.github.io/sao-100-floors/floors/floor-001/#floor", b_ids)


if __name__ == "__main__":
    unittest.main()
