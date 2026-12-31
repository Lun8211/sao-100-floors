"""Check catalog identity, editable metadata, and existing-ID protection."""
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
import unittest

from build_item_catalog import build_catalog, check_published_ids


class CatalogTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.shared = self.root / "systems/items/crystals/shared.json"
        self.local = self.root / "floors/floor-024/items.yaml"
        self.history = self.root / "systems/items/id-history.json"
        self.shared.parent.mkdir(parents=True)
        self.local.parent.mkdir(parents=True)
        self.crystal = {
            "item_id": "item-heal", "name_zh": "回復結晶", "name_ja": "回復結晶",
            "category": "crystal", "status": "active", "crystal_kind": "healing",
            "legacy_crystal_slot": True, "world_exclusive": True,
        }
        self.shared.write_text(json.dumps([self.crystal]), encoding="utf-8")

    def commit_fixture(self):
        args = ["git", "-c", "user.email=fixture@example.test", "-c", "user.name=Fixture", "-c", "commit.gpgsign=false"]
        subprocess.run([*args, "init", "-q"], cwd=self.root, check=True)
        subprocess.run([*args, "add", "."], cwd=self.root, check=True)
        subprocess.run([*args, "commit", "-qm", "published crystal"], cwd=self.root, check=True)

    def test_floor_alias_is_scoped_and_metadata_is_editable(self):
        self.local.write_text("""
items:
  - item_id: f024_ore
    game_id: ore
    name_zh: 礦石
    category: material
    status: draft
    weight_kg: 1.25
""", encoding="utf-8")
        self.history.write_text(json.dumps({"aliases": {"item-older-heal": "item-heal"}}), encoding="utf-8")
        catalog, warnings = build_catalog(self.root)
        self.assertEqual(catalog["aliases"], {"item-older-heal": "item-heal"})
        self.assertEqual(catalog["floor_game_ids"], {"024": {"ore": "f024_ore"}})
        self.assertEqual(catalog["items"]["f024_ore"]["weight_kg"], 1.25)
        self.assertEqual(catalog["items"]["f024_ore"]["status"], "draft")
        self.assertEqual(catalog["items"]["item-heal"]["name_ja"], "回復結晶")
        self.assertEqual(warnings, [])

    def test_conflict_reports_both_definitions(self):
        self.local.write_text("items:\n  - item_id: item-heal\n    name_zh: Different\n", encoding="utf-8")
        with self.assertRaisesRegex(ValueError, r"I001 item-heal: (?=.*floor-024/items.yaml)(?=.*shared.json)"):
            build_catalog(self.root)

    def test_legacy_id_alias_is_limited_to_the_top_level_item_list(self):
        legacy = self.root / "floors/floor-024/items/items.yaml"
        legacy.parent.mkdir()
        legacy.write_text("""
items:
  - id: gear_firecloak
    type: equipment
    code_id: cloak
    name_zh: 抗火披風
    rewards:
      - id: not-an-item
        name_zh: 顯示資訊
recipes:
  - id: not-an-item
    name_zh: 配方
""", encoding="utf-8")
        self.local.write_text("prices:\n  - item_id: gear_firecloak\n", encoding="utf-8")
        catalog, warnings = build_catalog(self.root)
        self.assertEqual(catalog["floor_game_ids"]["024"], {"cloak": "gear_firecloak"})
        self.assertEqual(catalog["items"]["gear_firecloak"]["category"], "equipment")
        self.assertNotIn("not-an-item", catalog["items"])
        self.assertEqual(warnings, [])

    def test_same_kind_variants_have_separate_buckets(self):
        variant = dict(self.crystal, item_id="item-heal-plus")
        self.shared.write_text(json.dumps([self.crystal, variant]), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "more than one"):
            build_catalog(self.root)
        variant["legacy_crystal_slot"] = False
        self.shared.write_text(json.dumps([self.crystal, variant]), encoding="utf-8")
        catalog, _ = build_catalog(self.root)
        self.assertFalse(catalog["items"]["item-heal-plus"]["legacy_crystal_slot"])

    def test_published_id_can_be_retired_but_not_silently_removed(self):
        self.commit_fixture()
        self.shared.unlink()
        with self.assertRaisesRegex(ValueError, "published item disappeared"):
            check_published_ids(self.root, "HEAD", build_catalog(self.root)[0])
        self.history.write_text('{"retired":["item-heal"]}', encoding="utf-8")
        check_published_ids(self.root, "HEAD", build_catalog(self.root)[0])

    def test_issued_ids_cannot_be_demoted_or_removed_from_history(self):
        self.history.write_text('{"published":["item-heal"]}', encoding="utf-8")
        self.commit_fixture()
        self.shared.write_text(json.dumps([dict(self.crystal, status="draft")]), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "cannot become draft"):
            build_catalog(self.root)
        self.shared.write_text(json.dumps([self.crystal]), encoding="utf-8")
        self.history.unlink()
        with self.assertRaisesRegex(ValueError, "preserve the published ID"):
            check_published_ids(self.root, "HEAD", build_catalog(self.root)[0])

    def test_release_id_preserves_storage_slot_and_test_id_remains_editable(self):
        self.shared.write_text(json.dumps([self.crystal, dict(self.crystal, item_id="item-test", status="draft")]), encoding="utf-8")
        self.commit_fixture()
        self.shared.write_text(json.dumps([self.crystal, dict(self.crystal, item_id="another-test", status="draft")]), encoding="utf-8")
        check_published_ids(self.root, "HEAD", build_catalog(self.root)[0])
        self.shared.write_text(json.dumps([dict(self.crystal, legacy_crystal_slot=False)]), encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "change its save slot"):
            check_published_ids(self.root, "HEAD", build_catalog(self.root)[0])

    def test_an_existing_alias_cannot_change_to_an_unrelated_item(self):
        replacement = dict(self.crystal, item_id="different-heal", legacy_crystal_slot=False)
        self.shared.write_text(json.dumps([self.crystal, replacement]), encoding="utf-8")
        self.history.write_text('{"aliases":{"old":"item-heal"}}', encoding="utf-8")
        self.commit_fixture()
        self.history.write_text('{"aliases":{"old":"different-heal"}}', encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "assigned to a different item"):
            check_published_ids(self.root, "HEAD", build_catalog(self.root)[0])

    def test_alias_loops_and_reserved_id_reuse_are_rejected(self):
        self.history.write_text('{"aliases":{"old":"older","older":"old"}}', encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "alias cycle"):
            build_catalog(self.root)
        self.history.write_text('{"retired":["item-heal"]}', encoding="utf-8")
        with self.assertRaisesRegex(ValueError, "reserved item_id reused"):
            build_catalog(self.root)


if __name__ == "__main__":
    unittest.main()
