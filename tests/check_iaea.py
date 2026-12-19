"""Check data/elements.json against the IAEA LiveChart of Nuclides.

Needs network access to nds.iaea.org, so CI does not run it. Run it after
changing element data:  python tests/check_iaea.py
"""
import csv
import io
import json
import sys
import urllib.request
from pathlib import Path

URL = "https://nds.iaea.org/relnsd/v1/data?fields=ground_states&nuclides=all"


def main() -> int:
    req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=60) as r:
        rows = list(csv.DictReader(io.StringIO(r.read().decode())))
    data = json.loads((Path(__file__).parent.parent / "data/elements.json").read_text())
    bad = 0
    for e in data["elements"]:
        rs = [r for r in rows if int(r["z"]) == e["protons"]]
        stable = sorted(int(r["n"]) for r in rs if r["half_life"] == "STABLE")
        nat = {int(r["n"]): float(r["abundance"]) for r in rs if r["abundance"]}
        common = max(nat, key=nat.get)
        symbol = rs[0]["symbol"]
        problems = []
        if symbol != e["symbol"]:
            problems.append(f"symbol {symbol}")
        if stable != e["stableNeutrons"]:
            problems.append(f"stable neutrons {stable}")
        if common != e["commonNeutrons"]:
            problems.append(f"most common neutrons {common}")
        if problems:
            bad += 1
            print(f"{e['symbol']}: IAEA says " + ", ".join(problems))
    if bad:
        return 1
    print(f"All {len(data['elements'])} elements match IAEA")
    return 0


if __name__ == "__main__":
    sys.exit(main())
