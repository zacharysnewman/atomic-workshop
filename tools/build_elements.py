"""Build data/elements.json for all 118 elements.

Isotopes come from the IAEA LiveChart of Nuclides (nds.iaea.org). Names, display colours and
electrons per shell come from the `mendeleev` package. Hand-tuned values already in elements.json
(colours, Molecule Builder radii and connection points) are kept.

    pip install mendeleev
    python tools/build_elements.py

Needs network access to nds.iaea.org. Check the result with tests/check_iaea.py and tests/check_data.py.
"""
import csv
import io
import json
import urllib.request
from pathlib import Path

from mendeleev.fetch import fetch_table
from mendeleev import element as mendeleev_element

URL = "https://nds.iaea.org/relnsd/v1/data?fields=ground_states&nuclides=all"
OUT = Path(__file__).resolve().parent.parent / "data" / "elements.json"
# IUPAC spellings, where mendeleev uses American ones.
NAMES = {"Aluminum": "Aluminium", "Cesium": "Caesium"}
NOBLE = {2, 10, 18, 36, 54, 86, 118}
# Nonmetals and metalloids. Every other element is a metal.
NONMETALS = {1, 5, 6, 7, 8, 9, 14, 15, 16, 17, 32, 33, 34, 35, 51, 52, 53, 85, 117}


def main() -> None:
    req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=120) as r:
        rows = list(csv.DictReader(io.StringIO(r.read().decode())))
    old = {e["symbol"]: e for e in json.loads(OUT.read_text())["elements"]}
    table = fetch_table("elements").set_index("atomic_number")
    out = []
    for z in range(1, 119):
        info = table.loc[z]
        sym = info["symbol"]
        rs = [r for r in rows if r["z"] and int(r["z"]) == z]
        stable = sorted(int(r["n"]) for r in rs if r["half_life"] == "STABLE")
        abundance = {int(r["n"]): float(r["abundance"]) for r in rs if r["abundance"]}
        e = {"protons": z, "symbol": sym, "name": NAMES.get(info["name"], info["name"]), "stableNeutrons": stable}
        if stable:
            e["commonNeutrons"] = max(stable, key=lambda n: abundance.get(n, 0))
        else:
            # No stable form: use the ground state that lasts longest.
            timed = [(float(r["half_life_sec"]), int(r["n"])) for r in rs if r["half_life_sec"] not in ("", None)]
            seconds, n = max(timed)
            e["commonNeutrons"] = n
            e["longestLived"] = {"neutrons": n, "halfLifeSeconds": float(f"{seconds:.3g}")}
        e["kind"] = "noble gas" if z in NOBLE else "nonmetal" if z in NONMETALS else "metal"
        e["shells"] = list(mendeleev_element(z).ec.electrons_per_shell().values())
        prev = old.get(sym, {})
        e["connectionPoints"] = prev.get("connectionPoints")
        jmol = info["jmol_color"]
        e["color"] = prev.get("color") or (jmol.lower() if isinstance(jmol, str) else "#d0d0d0")
        if "radius" in prev:
            e["radius"] = prev["radius"]
        out.append(e)
    note = (
        "Isotopes from the IAEA LiveChart of Nuclides (nds.iaea.org); names, colours and shells from the mendeleev "
        "package. Built by tools/build_elements.py and checked by tests/check_iaea.py. Elements with no stable "
        "isotope list their longest-lived one in longestLived. connectionPoints is null where an element is not "
        "used in the starter molecules. shells is for v2. radius is the size in the Molecule Builder."
    )
    lines = ",\n".join("    " + json.dumps(e, ensure_ascii=False) for e in out)
    OUT.write_text('{\n  "note": ' + json.dumps(note) + ',\n  "elements": [\n' + lines + "\n  ]\n}\n", encoding="utf-8")
    print(f"Wrote {len(out)} elements")


if __name__ == "__main__":
    main()
