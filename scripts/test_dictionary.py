"""Regression tests for applying proposals against the published dictionary."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import dictionary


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


if __name__ == "__main__":
    unittest.main()
