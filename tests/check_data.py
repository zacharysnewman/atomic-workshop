"""Check the data files agree with themselves. This does not verify isotopes against IAEA data."""
import json
import re
from collections import Counter
from pathlib import Path

from rdkit import Chem

DATA = Path(__file__).resolve().parent.parent / "data"
elements = json.loads((DATA / "elements.json").read_text(encoding="utf-8"))["elements"]
molecules = json.loads((DATA / "molecules.json").read_text(encoding="utf-8"))["molecules"]
points = {e["symbol"]: e["connectionPoints"] for e in elements}

assert [e["protons"] for e in elements] == list(range(1, 119))
for e in elements:
    assert sum(e["shells"]) == e["protons"], e["name"]
    assert e["kind"] in ("metal", "noble gas", "nonmetal"), e["name"]
    assert re.fullmatch(r"#[0-9a-f]{6}", e["color"]), e["name"]
    if e["stableNeutrons"]:
        assert "longestLived" not in e, e["name"]
        assert e["commonNeutrons"] in e["stableNeutrons"], e["name"]
    else:
        assert e["longestLived"]["neutrons"] == e["commonNeutrons"], e["name"]
        assert e["longestLived"]["halfLifeSeconds"] > 0, e["name"]
    if e["connectionPoints"]:
        assert e.get("radius"), e["name"]

assert len(molecules) == 25
structures = set()
for m in molecules:
    mol = Chem.AddHs(Chem.MolFromSmiles(m["smiles"]))
    want = {s: int(n or 1) for s, n in re.findall(r"([A-Z][a-z]?)(\d*)", m["formula"])}
    assert dict(Counter(a.GetSymbol() for a in mol.GetAtoms())) == want, m["name"]
    for a in mol.GetAtoms():
        assert sum(b.GetBondTypeAsDouble() for b in a.GetBonds()) == points[a.GetSymbol()], m["name"]
    structures.add(Chem.MolToSmiles(mol))
assert len(structures) == 25, "two molecules have the same structure"

rules = json.loads((DATA / "rules.json").read_text(encoding="utf-8"))
c = rules["collector"]
for k in ("width", "height", "shipFromBottom", "shipRadius", "shipSpeedKeys", "shipSpeedPointer", "shotSpeed", "shotInterval",
          "invulnerable", "wavePause", "colGap", "rowGap", "top"):
    assert c[k] > 0, k
for k in ("shields", "maxShots", "cols"):
    assert isinstance(c[k], int) and c[k] >= 1, k
assert c["shipFromBottom"] > c["shipRadius"] and c["top"] < c["height"] / 2
assert (c["cols"] - 1) * c["colGap"] + 2 * max(c["radius"].values()) <= c["width"], "the formation is wider than the screen"
for part in ("proton", "neutron", "electron"):
    assert c["radius"][part] > 0 and c["diveSpeed"][part] > 0, part
assert all(v >= 0 for v in c["formation"].values())
w = rules["workspace"]
assert isinstance(w["maxAtoms"], int) and 2 <= w["maxAtoms"]
assert isinstance(w["history"], int) and w["history"] >= 1
assert w["maxBondOrder"] in (1, 2, 3)
assert w["bondLength"]["gap"] > (w["maxBondOrder"] - 1) * w["bondLength"]["shorterPerOrder"]
assert all(0 < a <= 180 for a in w["angles"].values())
a = rules["atom"]
assert 0 < a["shake"]["least"] < 1 and a["shake"]["most"] > 0 and a["shake"]["scale"] > 0, "one neutron off must shake, less than the most"
assert 0 < a["pitch"]["far"] < a["pitch"]["near"], "the pitch rises as the atom gets closer"
assert a["shells"]["outer"] > a["nucleusSize"] + a["shells"]["gap"], "the shells need room around the nucleus"
assert 0 < a["electronRadius"]["least"] <= a["electronRadius"]["most"]
assert isinstance(a["maxGhosts"], int) and a["maxGhosts"] >= 1
assert all(isinstance(v, int) and v >= 0 for v in rules["bench"].values())
assert isinstance(rules["save"]["migratedAtoms"], int) and rules["save"]["migratedAtoms"] >= 0
f = rules["fishing"]
b = f["boat"]
assert 0 < b["slowDown"] < b["speedUp"], "the boat slows down more quickly than it speeds up"
assert b["top"] > 0 and 0 <= b["turnStopped"] <= b["turn"] and 0 < b["stopped"] < b["top"]
assert 0 <= f["schoolsPerCell"]["least"] <= f["schoolsPerCell"]["most"] and f["schoolsPerCell"]["most"] >= 1, "the start needs a school"
s = f["school"]
assert 0 < s["radius"]["least"] <= s["radius"]["most"] and 1 <= s["members"]["least"] <= s["members"]["most"]
assert s["radius"]["most"] * 2 * f["schoolsPerCell"]["most"] < f["cell"], "a cell's schools must fit in it"
assert f["bite"]["openWater"] < f["bite"]["inSchool"], "schools bite more often than open water"
r = f["reel"]
assert all(0 < v < 0.5 for v in r["zone"].values()), "the gold zone must leave room to miss"
assert isinstance(r["hits"], int) and r["hits"] >= 1 and isinstance(r["misses"], int) and r["misses"] >= 1 and r["speedUp"] >= 0
for k in ("proton", "neutron", "electron"):
    assert f["kinds"][k] > 0 and f["catch"][k] >= 1 and r["speed"][k] > 0
v = f["view"]
assert 0 < v["horizon"] < v["boatAt"] < 1

print("Data checks passed")
