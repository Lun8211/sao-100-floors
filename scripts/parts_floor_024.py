"""Runs every browser check of floor 24 as its own short part: a new process, server and browser each.

python scripts/parts_floor_024.py [names] [--channel NAME]. All parts run, whatever fails, and a summary ends the
output. A part is repeated only when nothing but the machine's own network broke, and every repeat is printed.
Assertions, timeouts, missing files and sound errors are never repeated."""
import argparse
import re
import subprocess
import sys
import time
from ast import literal_eval
from pathlib import Path

HERE = Path(__file__).resolve().parent
CORE = "core"  # the walk with keys and thumbs and the broken storage cases, before the modules
# The computer lost or changed its connection. Refused or reset connections may be a fault of the page or its server.
NETWORK = ("ERR_NETWORK_CHANGED", "ERR_INTERNET_DISCONNECTED", "ERR_NETWORK_IO_SUSPENDED")
NAMED = re.compile(r"net::(" + "|".join(NETWORK) + r")\b")
# What a script says when its own file was lost that way. It counts only next to a named error.
FOLLOWS = re.compile(r"TypeError: Failed to fetch( dynamically imported module: \S+)?")
REPEATS = 2
LONGEST = 1800  # seconds


def parts():
    prefix = "browser_floor_024_"
    return [CORE] + sorted(path.stem.removeprefix(prefix) for path in HERE.glob(prefix + "*.py"))


def last_error(output):
    """The line that ended the part: the first unindented one after the last traceback."""
    tail = output.rpartition("Traceback (most recent call last):")[2]
    return next((line for line in tail.splitlines() if line and not line[0].isspace()), "") if tail != output else ""


def network_only(output):
    """The named network errors if they alone ended the part, otherwise nothing."""
    error = last_error(output)
    direct = re.match(r"playwright\S*Error: Page\.(goto|reload): (net::\w+)", error)
    if direct:
        return NAMED.findall(direct[2])
    lists = re.fullmatch(r"AssertionError: page not ready, waiting for \[.*?\], failed (\[.*\]), errors (\[.*\])", error) \
        or re.fullmatch(r"AssertionError: (\[.*\])", error)
    if not lists:
        return []
    try:
        said = [entry for text in lists.groups() for entry in literal_eval(text)]
    except (ValueError, SyntaxError):
        return []
    if not all(isinstance(entry, str) for entry in said):
        return []
    named = [name for entry in said for name in NAMED.findall(entry)]
    return named if all(NAMED.search(entry) or FOLLOWS.fullmatch(entry) for entry in said) else []


def start(name, extra):
    """Returns the exit code and everything the part printed."""
    try:
        done = subprocess.run([sys.executable, "-X", "utf8", str(HERE / "browser_floor_024.py"), "--only", name, *extra],
                              stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf8", errors="replace", timeout=LONGEST)
    except subprocess.TimeoutExpired as late:
        text = late.stdout or ""
        return 1, (text.decode("utf8", "replace") if isinstance(text, bytes) else text) + f"\nstopped after {LONGEST} s"
    # A part that ends well without having checked anything is no pass.
    if done.returncode == 0 and f"PASS {name}" not in done.stdout.splitlines():
        return 1, done.stdout + f"\nended without PASS {name}"
    return done.returncode, done.stdout


def run(names, extra=(), start=start, say=lambda *text: print(*text, flush=True)):
    failed, repeated = [], []
    for name in names:
        begun = time.monotonic()
        for repeat in range(REPEATS + 1):
            code, output = start(name, extra)
            lost = network_only(output) if code else []
            if not lost or repeat == REPEATS:
                break
            repeated.append(name)
            say(f"RETRY {name} ({repeat + 1} of {REPEATS}): {', '.join(sorted(set(lost)))}, {len(lost)} times")
        took = f"{time.monotonic() - begun:.0f} s"
        if code:
            failed.append(name)
            say(output.rstrip())
            say(f"FAIL {name}", took, f"exit code {code}")
        else:
            for line in output.splitlines():  # a check that was skipped says so
                if line.strip() and line != f"PASS {name}":
                    say(line)
            say(f"PASS {name}", took, *(["after a retry"] if repeat else []))
    say(f"{len(names) - len(failed)} of {len(names)} parts passed")
    say("retried for the network:", ", ".join(repeated) or "none")
    say("failed:", ", ".join(failed) or "none")
    return bool(failed)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf8", errors="replace")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("names", nargs="*", help="parts to run; all without any")
    parser.add_argument("--channel", default="msedge")
    args = parser.parse_args()
    known = parts()
    if unknown := set(args.names) - set(known):
        parser.error(f"unknown: {', '.join(sorted(unknown))}; known: {' '.join(known)}")
    raise SystemExit(run(args.names or known, ("--channel", args.channel)))
