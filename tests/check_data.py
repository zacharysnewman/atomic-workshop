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

print("Data checks passed")
