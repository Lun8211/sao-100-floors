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
            self.assertIn('href="./index.md"', html_txt)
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

    def test_seo_escapes_script_breakout_dedupes_ids_and_gates_missing_floor_links(self):
        repo_root = Path(__file__).resolve().parents[1]
        template = (repo_root / "docs/dictionary/index.html").read_text(encoding="utf-8")
        site = self.root / "docs/dictionary"
        site.mkdir(parents=True)
        (site / "index.html").write_text(template, encoding="utf-8")
        (self.root / "floors/floor-001").mkdir(parents=True)
        catalog = {
            "version": 1,
            "locales": dictionary.LANGUAGES,
            "floors": {"floor001": {"name": "第一層", "keeper": ""}, "floor099": {"name": "未建檔層", "keeper": ""}},
            "entries": [{
                "id": "common.test.escape", "scope": "common", "kind": "ui",
                "text": {"zh-Hant": "A|B `c`\n<!-- <script></script> -->", "en": "X|Y"},
                "status": "active", "references": [],
            }],
            "sources": [
                {"id": "dup-place", "scope": "floor001", "kind": "place", "text": {"zh-Hant": "A|B"}, "source": "floors/floor-001/a.md"},
                {"id": "dup-place", "scope": "floor099", "kind": "place", "text": {"zh-Hant": "<!-- <script>"}, "source": "floors/floor-099/b.md"},
            ],
        }
        build_dictionary_seo.generate_dictionary_seo(self.root, catalog)
        place_html = (site / "categories/place/index.html").read_text(encoding="utf-8")
        self.assertIn('href="../../../floors/floor-001/"', place_html)
        self.assertNotIn('href="../../../floors/floor-099/"', place_html)
        blocks = re.findall(r'<script type="application/ld\+json">(.*?)</script>', place_html, re.S)
        self.assertEqual(len(blocks), 1)
        self.assertNotIn("<!--", blocks[0])
        self.assertNotIn("<script>", blocks[0])
        graph = json.loads(blocks[0])
        term_ids = [n["@id"] for n in graph["@graph"] if n.get("@type") == "DefinedTerm"]
        self.assertEqual(len(term_ids), 2)
        self.assertEqual(len(set(term_ids)), 2)
        place_md = (site / "categories/place/index.md").read_text(encoding="utf-8")
        self.assertIn("A\\|B", place_md)
        self.assertNotIn("A|B", place_md)

    def test_validate_rejects_nonstring_source_and_allows_non_zh_description_placeholders(self):
        with self.assertRaisesRegex(ValueError, "來源"):
            dictionary.validate({**self.entry, "source": []}, self.scope)
        with self.assertRaisesRegex(ValueError, "來源"):
            dictionary.validate({**self.entry, "source": None}, self.scope)
        with self.assertRaisesRegex(ValueError, "JSON"):
            dictionary.load('{"a": NaN}')
        valid = {**self.entry, "description": {"en": "Exit {name}", "ja": "{name}の出口"}}
        dictionary.validate(valid, self.scope)
        with self.assertRaisesRegex(ValueError, "description.ja"):
            dictionary.validate({**self.entry, "description": {"en": "Exit {name}", "ja": "出口"}}, self.scope)

    def test_glossary_lint_handles_nested_fences_and_non_ascii_diff_paths(self):
        import subprocess
        sample = self.root / "floors/floor-001/地圖.md"
        sample.parent.mkdir(parents=True)
        sample.write_text("````md\n```\n傳送門\n```\n````\n傳送門\n", encoding="utf-8")
        shared = self.root / "systems/dictionary"
        shared.mkdir(parents=True)
        (shared / "canon.json").write_text(json.dumps([{
            "id": "canon.term.teleport-gate", "kind": "term",
            "text": {"zh-Hant": "轉移門", "en": "Teleport Gate", "ja": "転移門"},
            "source": "spec.md", "status": "active",
        }], ensure_ascii=False), encoding="utf-8")
        (shared / "glossary-rules.json").write_text(json.dumps({
            "canon.term.teleport-gate": {"avoid": ["傳送門"]},
        }, ensure_ascii=False), encoding="utf-8")
        rules = glossary_lint.load_rules(self.root)
        hits = glossary_lint.scan_file(sample, self.root, rules)
        self.assertEqual([h["line"] for h in hits], [6])
        with patch.object(subprocess, "check_output", return_value="floors/floor-001/地圖.md\0".encode("utf-8")):
            files = glossary_lint.target_files(self.root, "HEAD^1")
        self.assertEqual(files, [sample])

    def test_area_places_coexists_with_map_yaml_and_reads_translations(self):
        directory = self.root / "floors/floor-001"
        source = directory / "areas/w12-east-ranch/environment.yaml"
        source.parent.mkdir(parents=True)
        source.write_text(
            'zone_id: "floor-001-w12-east-ranch"\nzone_name: "東牧場"\nzone_name_en: "East Ranch"\nzone_name_ja: "東牧場"\n',
            encoding="utf-8",
        )
        (directory / "map.yaml").write_text('zones:\n  - {id: "town", name_zh: "主城"}\n', encoding="utf-8")
        floors = {1: {"name": "起點之鎮", "keeper": "", "canon_anchor": True}}
        with patch.object(dictionary, "parse_index", return_value=floors), patch.object(dictionary, "enrich_from_floor_dirs"):
            catalog = dictionary.build_catalog({})
        places = {r["id"]: r for r in catalog["sources"] if r["kind"] == "place"}
        self.assertIn("town", places)
        self.assertEqual(places["floor-001-w12-east-ranch"]["text"]["en"], "East Ranch")
        self.assertEqual(places["floor-001-w12-east-ranch"]["text"]["ja"], "東牧場")

    def test_build_seo_files_refuses_partial_dictionary_hreflang(self):
        import build_seo_files
        fake_docs = self.root / "docs"
        (fake_docs / "dictionary").mkdir(parents=True)
        (fake_docs / "dictionary/index.html").write_text("<!doctype html>", encoding="utf-8")
        # en/ and ja/ are absent (gitignored / unbuilt): sitemap must not emit broken reciprocal hreflang.
        with (
            patch.object(build_seo_files, "DOCS", fake_docs),
            patch.object(build_seo_files, "DEMOS_DIR", fake_docs / "demos"),
            patch.object(build_seo_files, "git_lastmod", return_value="2027-01-01"),
        ):
            build_seo_files.build_sitemap("2027-01-01", None)
        sitemap = (fake_docs / "sitemap.xml").read_text(encoding="utf-8")
        self.assertIn("<loc>https://waterdolphinkiller.github.io/sao-100-floors/dictionary/</loc>", sitemap)
        self.assertNotIn('hreflang="en" href="https://waterdolphinkiller.github.io/sao-100-floors/dictionary/en/"', sitemap)

    def test_glossary_lint_loads_common_item_rules_and_skips_inactive_entries(self):
        shared = self.root / "systems/dictionary"
        shared.mkdir(parents=True)
        (shared / "common.json").write_text(json.dumps([
            {
                "id": "common.item.teleport", "kind": "item",
                "text": {"zh-Hant": "轉移結晶", "en": "Teleport Crystal", "ja": "転移結晶"},
                "status": "active",
            },
            {
                "id": "common.item.old", "kind": "item",
                "text": {"zh-Hant": "舊道具"},
                "status": "deprecated",
            },
        ], ensure_ascii=False), encoding="utf-8")
        (shared / "glossary-rules.json").write_text(json.dumps({
            "common.item.teleport": {"avoid": ["傳送結晶", "轉移水晶"]},
            "common.item.old": {"avoid": ["過時道具"]},
        }, ensure_ascii=False), encoding="utf-8")
        sample = self.root / "floors/floor-001/items.md"
        sample.parent.mkdir(parents=True)
        sample.write_text("使用傳送結晶或過時道具。\n", encoding="utf-8")
        rules = glossary_lint.load_rules(self.root)
        self.assertEqual([r["id"] for r in rules], ["common.item.teleport"])
        hits = glossary_lint.scan_file(sample, self.root, rules)
        self.assertEqual([(h["id"], h["found"]) for h in hits], [("common.item.teleport", "傳送結晶")])

    def test_inventory_extracts_source_summaries_without_polluting_description(self):
        npc = self.root / "floors/floor-001/npcs/npc-soup.md"
        npc.parent.mkdir(parents=True)
        npc.write_text(
            '---\ncharacter_id: npc-f001-soup\nname_zh: "湯店常客"\nrole: "每天猜湯少了什麼"\n---\n',
            encoding="utf-8",
        )
        boss = self.root / "floors/floor-001/boss.md"
        boss.write_text(
            '---\nboss_id: boss-f001-illfang\nname_zh: "伊爾方"\narchetype: "狗頭人領主"\n---\n',
            encoding="utf-8",
        )
        quest = self.root / "floors/floor-001/quests/quest-tea.md"
        quest.parent.mkdir(parents=True)
        quest.write_text(
            '---\nquest_id: quest-f001-tea\ntitle_zh: "茶杯"\nquest_type: "支線任務"\nestimated_duration_min: 10\n---\n',
            encoding="utf-8",
        )
        floors = {1: {
            "name": "起點之鎮", "keeper": "", "canon_anchor": True,
            "biome": "草原與石砌王都", "diameter_km": 10.0, "recommended_level": "1-10",
        }}
        with patch.object(dictionary, "parse_index", return_value=floors), patch.object(dictionary, "enrich_from_floor_dirs"):
            catalog = dictionary.build_catalog({})
        by_id = {r["id"]: r for r in catalog["sources"]}
        self.assertEqual(by_id["npc-f001-soup"]["summary"], "每天猜湯少了什麼")
        self.assertEqual(by_id["boss-f001-illfang"]["summary"], "狗頭人領主")
        self.assertEqual(by_id["quest-f001-tea"]["summary"], "支線任務 · 預估 10 分鐘")
        self.assertEqual(by_id["floor001.floor"]["summary"], "草原與石砌王都（直徑 10.0 km，建議 Lv.1-10）")
        for key in ("npc-f001-soup", "boss-f001-illfang", "quest-f001-tea", "floor001.floor"):
            self.assertNotIn("description", by_id[key])


if __name__ == "__main__":
    unittest.main()
