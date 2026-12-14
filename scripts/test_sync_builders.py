#!/usr/bin/env python3
"""Offline tests for scripts/sync_builders.py author discovery (no files are written)."""

import os
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sync_builders as sb  # noqa: E402


class MergedAuthorTests(unittest.TestCase):
    def test_order_dedup_and_bots(self):
        env = {"MERGED_PR_AUTHORS": "alice,Bob,alice,dependabot[bot],,@carol", "MERGED_PR_AUTHOR": "bob"}
        with mock.patch.dict(os.environ, env, clear=True):
            self.assertEqual(sb.merged_pr_authors(), ["alice", "Bob", "carol"])

    def test_no_env_adds_nothing(self):
        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertEqual(sb.merged_pr_authors(), [])

    def test_beater_only_for_first_50_and_keepers_untouched(self):
        keeper = {"handle": "keeper", "titles": ["Beater", "Floor 001 Keeper"], "floors": [1]}
        by_handle = {"keeper": keeper}
        authors = ["keeper"] + [f"user{i}" for i in range(60)]
        sb.add_pr_authors(by_handle, authors)
        self.assertIs(by_handle["keeper"], keeper)
        self.assertIn("Beater", by_handle["user48"]["titles"])      # rank 49
        self.assertNotIn("Beater", by_handle["user49"]["titles"])   # rank 50
        self.assertEqual(len(by_handle), 61)


if __name__ == "__main__":
    unittest.main()
