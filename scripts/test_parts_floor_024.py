"""python scripts/test_parts_floor_024.py: only a break of the network itself repeats a part, and never in silence."""
import unittest

from parts_floor_024 import CORE, network_only, parts, run

TRACE = "noise\nTraceback (most recent call last):\n  File \"x.py\", line 1, in run\n    assert x\n"
LOST = "Failed to load resource: net::ERR_NETWORK_CHANGED"
FILE = "http://127.0.0.1:1/demos/floor-024/"


def not_ready(failed, errors):
    return TRACE + f"AssertionError: page not ready, waiting for ['{FILE}a.js'], failed {failed}, errors {errors}\n"


BROKEN = not_ready([FILE + "hit.js net::ERR_NETWORK_CHANGED"], [LOST, f"TypeError: Failed to fetch dynamically imported module: {FILE}main.js"])
REAL = [
    TRACE + "AssertionError: no word about fighting here\n",
    TRACE + "AssertionError\n",
    TRACE + "AssertionError: []\n",
    TRACE + f"AssertionError: the page wrote {LOST}\n",
    TRACE + "playwright._impl._errors.TimeoutError: Page.wait_for_function: Timeout 90000ms exceeded.\n",
    TRACE + "playwright._impl._errors.Error: Page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1\n",
    TRACE + "AssertionError: ['The AudioContext encountered an error from the audio device or the WebAudio renderer.']\n",
    TRACE + f"AssertionError: ['{LOST}', 'TypeError: x is undefined']\n",
    not_ready([], []),
    not_ready([], [f"TypeError: Failed to fetch dynamically imported module: {FILE}main.js"]),
    not_ready([FILE + "a.js net::ERR_NETWORK_CHANGED"], [LOST, "Failed to load resource: the server responded with a status of 404"]),
    not_ready([FILE + "a.js net::ERR_NETWORK_CHANGED", FILE + "b.js net::ERR_ABORTED"], [LOST]),
    not_ready([FILE + "a.js net::ERR_NETWORK_CHANGED", "page crashed"], [LOST]),
    BROKEN + TRACE + "AssertionError: movement continued after resume\n",
    LOST,
]


def play(*results):
    """Runs one part that ends in turn with these results; the last one stays."""
    said, left = [], list(results)
    def start(name, extra):
        return left.pop(0) if len(left) > 1 else left[0]
    return run(["gait"], start=start, say=lambda *text: said.append(" ".join(text))), said


class Parts(unittest.TestCase):
    def test_what_counts_as_network(self):
        self.assertTrue(network_only(BROKEN))
        self.assertTrue(network_only(TRACE + f"AssertionError: ['{LOST}']\n"))
        self.assertTrue(network_only(TRACE + "playwright._impl._errors.Error: Page.goto: net::ERR_INTERNET_DISCONNECTED at http://127.0.0.1\nCall log:\n"))
        for output in REAL:
            self.assertEqual(network_only(output), [], output)

    def test_a_real_failure_runs_once(self):
        for output in REAL:
            failed, said = play((1, output), (0, ""))
            self.assertTrue(failed)
            self.assertFalse([line for line in said if line.startswith("RETRY")])
            self.assertIn("failed: gait", said)

    def test_a_retry_is_reported(self):
        failed, said = play((1, BROKEN), (0, "PASS gait"))
        self.assertFalse(failed)
        self.assertTrue(said[0].startswith("RETRY gait (1 of 2): ERR_NETWORK_CHANGED"))
        self.assertTrue(said[1].endswith("after a retry"))
        self.assertIn("retried for the network: gait", said)

    def test_a_retry_does_not_hide_what_follows(self):
        failed, said = play((1, BROKEN), (1, REAL[0]))
        self.assertTrue(failed)
        self.assertTrue(any("no word about fighting here" in line for line in said))

    def test_a_network_that_stays_broken_fails(self):
        failed, said = play((1, BROKEN))
        self.assertTrue(failed)
        self.assertEqual(sum(line.startswith("RETRY") for line in said), 2)

    def test_a_skipped_check_is_shown(self):
        self.assertIn("SKIP no minigames", play((0, "SKIP no minigames\nPASS gait"))[1])

    def test_every_module_is_a_part(self):
        names = parts()
        self.assertEqual(names[0], CORE)
        self.assertTrue({"gait", "systems", "travel"} <= set(names))


if __name__ == "__main__":
    unittest.main()
