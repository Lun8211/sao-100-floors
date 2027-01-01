# MIT · ai_assisted: true · human_reviewed: true
"""Repeat the unmodified i1b assertions in fresh profiles, both languages, serially.

Run under the local GPU lock, e.g. python -B check-054-i1b.py --runs 6 --out ../proof.
The first run deliberately walks behind the rod rack, inside the OLD tolerance.
It must fail only the original displacement check in BOTH languages, with the
normal SP cost and an endpoint at the rack. All deck runs must pass outright.
Each log and matrix is retained, including unsuccessful runs. No retry on failure.
"""
import argparse
import json
import math
import os
from pathlib import Path
import subprocess
import sys


FOCUS = Path(__file__).resolve().with_name("check-054-focus.py")


def verify(matrix, lane, code, renderers):
    """Check raw exit, original expectations, actual first obstacle and measured endpoint."""
    errors, samples = [], []
    control = lane == "rod"
    software = ("swiftshader", "llvmpipe", "software", "basic render", "warp", "unknown")
    if not renderers or any("D3D11" not in r or any(s in r.lower() for s in software) for r in renderers):
        errors.append("missing hardware D3D11 evidence")
    rows = [r for r in matrix["rows"] if "next_space_moved" in r]
    if [r["lang"] for r in rows] != ["zh", "en"]:
        errors.append("incomplete language pair")
    expected = []
    for r in rows:
        lang = r["lang"]
        start, end = r["before_space"], r["after_space"]
        x, z = start["x"], start["z"]
        distance = round(math.hypot(end["x"] - x, end["z"] - z), 2)
        # lakeshore.js coordinates expanded by game.js clearOf's player radius.
        stop = -.75 + .612 / 2 + .34 if control else 1 - 2.524 + .33 / 2 + .34
        gap = end["z"] - stop
        samples.append(dict(lang=lang, x=x, z=z, end_z=end["z"], gap=gap, distance=distance,
                            sp=[start["sp"], end["sp"]], frames=len(r["trace"])))
        if control:
            expected.append(f"[{lang}] 釣台: 收竿後下一次空白鍵沒有閃避 {distance} m")
            if not (8.005 < x <= 8.6 and .98 <= z <= 1.78):
                errors.append(f"{lang}: outside old start tolerance or not facing rack")
        elif x >= 8.005:
            errors.append(f"{lang}: rack is in dodge lane")
        # Motion is integrated in <=1/60 s steps at 10 m/s. A collision leaves at most one step.
        if r["lane"] != lane or not (-1e-6 <= gap <= 10 / 60 + 1e-6):
            errors.append(f"{lang}: did not stop at the expected collider")
        if distance != r["next_space_moved"] or (distance > 1.5) == control:
            errors.append(f"{lang}: wrong displacement result")
    if code != int(control) or matrix["failed"] != expected:
        errors.append(f"unexpected exit or failure list: {code}, {matrix['failed']}")
    return samples, errors


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--out", type=Path, required=True, help="new folder, existing evidence will not be overwritten")
    p.add_argument("--docs", type=Path, help="optional docs tree for both conditions")
    p.add_argument("--runs", type=int, default=6, help="independent deck runs")
    p.add_argument("--controls", type=int, default=1, help="rod-rack negative controls before deck runs")
    opt = p.parse_args()
    if opt.runs < 1 or opt.controls < 0:
        p.error("need --runs >= 1 and --controls >= 0")
    opt.out.mkdir(parents=True, exist_ok=False)
    result = []
    for lane, count in (("rod", opt.controls), ("deck", opt.runs)):
        for i in range(1, count + 1):
            tag = f"{lane}-{i:02}"
            folder = opt.out / tag
            cmd = [sys.executable, "-B", "-u", str(FOCUS), "--gpu", "--only", "i1b", "--lang", "both",
                   "--tag", tag, "--out", str(folder)]
            if lane == "rod":
                cmd.append("--i1b-rod-control")
            if opt.docs:
                cmd.extend(["--docs", str(opt.docs)])
            print("START", tag, flush=True)
            log = opt.out / (tag + ".log")
            with log.open("x", encoding="utf-8") as stream:
                print("#", json.dumps(cmd, ensure_ascii=False), file=stream, flush=True)
                proc = subprocess.run(cmd, stdout=stream, stderr=subprocess.STDOUT,
                                      env=dict(os.environ, PYTHONIOENCODING="utf-8"))
                print("# exit", proc.returncode, file=stream)
            gpu = [line for line in log.read_text(encoding="utf-8").splitlines() if line.startswith("RENDERER ")]
            try:
                data = json.loads((folder / f"matrix-i1b-{tag}.json").read_text(encoding="utf-8"))
                samples, errors = verify(data, lane, proc.returncode, gpu)
            except (OSError, ValueError, KeyError, TypeError) as e:
                samples, errors = [], [str(e)]
            entry = dict(run=tag, exit=proc.returncode, renderer=gpu, samples=samples, errors=errors)
            result.append(entry)
            (opt.out / "summary.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
            print(json.dumps(entry), flush=True)
    failed = [r["run"] for r in result if r["errors"]]
    if failed:
        raise SystemExit("FAIL " + ", ".join(failed))
    print(f"PASS {opt.controls} expected distance failures at rack, {opt.runs} clean deck runs (each zh + en)")


if __name__ == "__main__":
    main()
